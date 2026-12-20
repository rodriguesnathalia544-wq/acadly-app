// npm run db:reset
// Apaga o banco local (server/data/pg) e recria tudo com os dados de demonstração.
// As datas do seed são relativas ao dia de hoje: rode perto da apresentação.
// Pare o `npm run dev` antes, porque o banco local fica aberto enquanto a API roda.
import fs from "node:fs";
import path from "node:path";
import { PASTA_DADOS, abrirBanco } from "./banco";
import { migrar } from "./migracoes";
import { criarAuth } from "./auth";
import { CONTAS_DEMO, EMAILS_CADASTRO_TESTE, SENHA_DEMO, semear } from "./seed";
import { carregarModelo, recalcularTodos } from "./risco";

async function resetar() {
  if (process.env.DATABASE_URL) {
    console.error("db:reset só apaga o banco local (PGlite). Com DATABASE_URL definido, nada foi feito.");
    process.exit(1);
  }
  const pasta = path.join(PASTA_DADOS, "pg");
  try {
    fs.rmSync(pasta, { recursive: true, force: true });
  } catch (e) {
    console.error("Não consegui apagar server/data/pg. O `npm run dev` ainda está aberto? Feche e tente de novo.");
    throw e;
  }
  const banco = await abrirBanco();
  await migrar(banco);
  const auth = criarAuth(banco, { urlPublica: "http://127.0.0.1:8443", producao: false });
  await carregarModelo(banco);
  await semear(banco, auth);
  const n = await recalcularTodos(banco);
  await banco.fechar();
  console.log(`Banco recriado em server/data/pg (${n} matrículas com risco calculado).`);
  console.log(`Contas de demonstração: ${CONTAS_DEMO.map((c) => c.email).join(", ")}. Senha de todas: ${process.env.SENHA_DEMO ? "a definida em SENHA_DEMO" : SENHA_DEMO}`);
  console.log(`Para testar o cadastro (e-mails da faculdade ainda sem conta): ${EMAILS_CADASTRO_TESTE.join(", ")}`);
}

resetar().catch((e) => {
  console.error(e);
  process.exit(1);
});
