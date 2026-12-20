// Aplica os arquivos db/NNN_*.sql em ordem, uma única vez cada.
//
// Se o banco foi criado por uma versão anterior do esquema (arquivos que não
// existem mais em db/), a API não sobe: com RECRIAR_BANCO_DEMO=sim ela apaga as
// tabelas do Acadly e recria tudo (só para o banco de demonstração).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Banco, Consulta } from "./banco";

const pastaDb = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "db");

// Tudo o que as versões do Acadly criam fora dos schemas app e inst.
const TABELAS_DO_ACADLY = [
  // versão atual
  "usuario", "evento_pessoal", "tarefa", "sessao_estudo", "aviso", "leitura_aviso", "notificacao", "material",
  "arquivo_material", "trecho_material", "base_conhecimento", "interacao_assistente", "solicitacao_reserva",
  "modelo_preditivo", "predicao_risco", "solicitacao_lgpd", "log_auditoria",
  "auth_user", "auth_session", "auth_account", "auth_verification",
  // versão de 16/12 (antes da separação do banco institucional)
  "instituicao", "curso", "periodo_letivo", "disciplina", "turma", "matricula", "horario_aula", "avaliacao",
  "nota", "falta", "evento", "categoria_atividade", "atividade_complementar", "espaco", "reserva", "interacao_ia",
  "contato_institucional",
  "migracao",
];

export class BancoDesatualizado extends Error {}

async function apagarTudo(q: Consulta) {
  await q.script(`
    drop view if exists public.vw_variaveis_modelo cascade;
    drop schema if exists app cascade;
    drop schema if exists inst cascade;
    ${TABELAS_DO_ACADLY.map((t) => `drop table if exists public.${t} cascade;`).join("\n")}
  `);
}

export async function migrar(banco: Banco): Promise<string[]> {
  const arquivos = fs.readdirSync(pastaDb).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  return banco.sistema(async (q) => {
    const existe = (await q.query<{ ok: boolean }>("select to_regclass('public.migracao') is not null as ok")).rows[0].ok;
    if (existe) {
      const feitas = (await q.query<{ arquivo: string }>("select arquivo from migracao")).rows.map((r) => r.arquivo);
      const antigas = feitas.filter((f) => !arquivos.includes(f));
      if (antigas.length) {
        if (process.env.RECRIAR_BANCO_DEMO !== "sim") {
          throw new BancoDesatualizado(
            `O banco foi criado por uma versão anterior do Acadly (${antigas.join(", ")}). ` +
            "No computador, rode `npm run db:reset`. Na hospedagem, defina RECRIAR_BANCO_DEMO=sim para recriar o banco " +
            "de demonstração (isso apaga os dados que estão nele).");
        }
        console.warn(`[banco] versão anterior do esquema encontrada (${antigas.join(", ")}); recriando o banco de demonstração.`);
        await q.query("begin");
        try {
          await apagarTudo(q);
          await q.query("commit");
        } catch (e) {
          await q.query("rollback");
          throw e;
        }
      }
    }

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
