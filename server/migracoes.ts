// Aplica os arquivos db/NNN_*.sql em ordem, uma única vez cada.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Banco } from "./banco";

const pastaDb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "db");

export async function migrar(banco: Banco): Promise<string[]> {
  const arquivos = fs.readdirSync(pastaDb).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  return banco.sistema(async (q) => {
    await q.query(`create table if not exists migracao (
      arquivo text primary key,
      aplicada_em timestamptz not null default now()
    )`);
    const feitas = new Set((await q.query<{ arquivo: string }>("select arquivo from migracao")).rows.map((r) => r.arquivo));
    const aplicadas: string[] = [];
    for (const arquivo of arquivos) {
      if (feitas.has(arquivo)) continue;
      const sql = fs.readFileSync(path.join(pastaDb, arquivo), "utf8");
      await q.query("begin");
      try {
        await q.script(sql);
        await q.query("insert into migracao (arquivo) values ($1)", [arquivo]);
        await q.query("commit");
        aplicadas.push(arquivo);
      } catch (e) {
        await q.query("rollback");
        throw new Error(`Falha ao aplicar ${arquivo}: ${(e as Error).message}`);
      }
    }
    return aplicadas;
  });
}
