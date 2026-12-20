// Acesso ao PostgreSQL.
// Local: PGlite (o PostgreSQL compilado para WebAssembly, gravando em server/data/pg).
// Produção: um PostgreSQL de verdade pela variável DATABASE_URL (ex.: o banco do Render ou o Neon).
// Toda consulta de usuário roda numa transação com SET LOCAL ROLE acadly_app,
// para que as políticas de RLS do banco decidam o que cada pessoa vê.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import pg from "pg";
import {
  Kysely, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler,
  type CompiledQuery, type DatabaseConnection, type Dialect, type Driver, type QueryResult,
} from "kysely";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type Linha = Record<string, any>;
export interface Consulta {
  query<T extends Linha = Linha>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Executa um script com vários comandos (migrações). */
  script(sql: string): Promise<void>;
}

export interface Banco {
  tipo: "pglite" | "postgres";
  /** Consulta com permissões de dono (migrações, seed, autenticação). */
  sistema<T>(fn: (q: Consulta) => Promise<T>): Promise<T>;
  /** Consulta como o usuário logado: RLS ativa. */
  comoUsuario<T>(usuarioId: string, fn: (q: Consulta) => Promise<T>): Promise<T>;
  /** Kysely usado pela biblioteca de autenticação. */
  kysely: Kysely<any>;
  fechar(): Promise<void>;
}

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PASTA_DADOS = path.join(raiz, "server", "data");

// Fuso da instituição: define o que é "hoje" nas consultas (current_date, agenda, reservas).
const FUSO = /^[A-Za-z_]+(\/[A-Za-z_+\-]+)*$/.test(process.env.APP_FUSO ?? "") ? process.env.APP_FUSO! : "America/Sao_Paulo";

export async function abrirBanco(opcoes: { memoria?: boolean } = {}): Promise<Banco> {
  const url = process.env.DATABASE_URL;
  if (url && !opcoes.memoria) return abrirPostgres(url);
  return abrirPGlite(opcoes.memoria ? undefined : path.join(PASTA_DADOS, "pg"));
}

// ─── PGlite (local) ───────────────────────────────────────────────────────────

async function abrirPGlite(dataDir?: string): Promise<Banco> {
  if (dataDir) fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  const db = await PGlite.create({ dataDir, extensions: { btree_gist, pg_trgm, unaccent } });
  await db.exec(`set time zone '${FUSO}'`);

  const consulta = (alvo: { query: PGlite["query"]; exec: PGlite["exec"] }): Consulta => ({
    query: async (sql, params) => {
      const r = await alvo.query(sql, params as any[]);
      return { rows: r.rows as any[] };
    },
    script: async (sql) => {
      await alvo.exec(sql);
    },
  });

  return {
    tipo: "pglite",
    sistema: (fn) => fn(consulta(db)),
    comoUsuario: (usuarioId, fn) =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('app.usuario_id', $1, true)", [usuarioId]);
        await tx.exec("set local role acadly_app");
        return fn(consulta(tx as any));
      }),
    kysely: new Kysely({ dialect: dialetoPGlite(db) }),
    fechar: () => db.close(),
  };
}

// Dialeto mínimo do Kysely sobre o PGlite. Cada consulta vai direto ao PGlite,
// que já serializa o acesso à conexão única.
function dialetoPGlite(db: PGlite): Dialect {
  const conexao: DatabaseConnection = {
    async executeQuery<R>(q: CompiledQuery): Promise<QueryResult<R>> {
      const r = await db.query<R>(q.sql, q.parameters as any[]);
      return {
        rows: r.rows,
        numAffectedRows: r.affectedRows !== undefined ? BigInt(r.affectedRows) : undefined,
      };
    },
    streamQuery() {
      throw new Error("Streaming não é suportado no PGlite.");
    },
  };
  const driver: Driver = {
    async init() {},
    async acquireConnection() { return conexao; },
    async beginTransaction() { throw new Error("Use transaction: false com o PGlite."); },
    async commitTransaction() {},
    async rollbackTransaction() {},
    async releaseConnection() {},
    async destroy() {},
  };
  return {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => driver,
    createIntrospector: (k) => new PostgresIntrospector(k),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  };
}

// ─── PostgreSQL (produção) ────────────────────────────────────────────────────

async function abrirPostgres(url: string): Promise<Banco> {
  // DATABASE_SSL: vazio = TLS com verificação do certificado (padrão);
  // "0" = sem TLS (rede interna do provedor, como a URL interna do Render);
  // "sem-verificacao" = TLS sem conferir o certificado (provedor com autoridade própria).
  const modoSsl = process.env.DATABASE_SSL ?? "";
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX || 10),
    ssl: modoSsl === "0" ? false : { rejectUnauthorized: modoSsl !== "sem-verificacao" },
  });
  pool.on("connect", (c) => {
    c.query(`set time zone '${FUSO}'`).catch(() => {});
  });
  const consulta = (c: pg.PoolClient): Consulta => ({
    query: async (sql, params) => {
      const r = await c.query(sql, params as any[]);
      return { rows: r.rows };
    },
    script: async (sql) => {
      await c.query(sql);
    },
  });
  const { PostgresDialect } = await import("kysely");
  return {
    tipo: "postgres",
    sistema: async (fn) => {
      const c = await pool.connect();
      try {
        return await fn(consulta(c));
      } finally {
        c.release();
      }
    },
    comoUsuario: async (usuarioId, fn) => {
      const c = await pool.connect();
      try {
        await c.query("begin");
        await c.query("select set_config('app.usuario_id', $1, true), set_config('timezone', $2, true)", [usuarioId, FUSO]);
        await c.query("set local role acadly_app");
        const r = await fn(consulta(c));
        await c.query("commit");
        return r;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    kysely: new Kysely({ dialect: new PostgresDialect({ pool }) }),
    fechar: () => pool.end(),
  };
}
