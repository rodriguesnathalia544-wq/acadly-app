// Ponto de entrada da API do Acadly.
//
// Desenvolvimento (npm run dev): esta API escuta em 127.0.0.1:3001 e o Vite em
// 127.0.0.1:8443, que repassa /api para cá. Abra http://127.0.0.1:8443.
//
// Produção ou teste local do build (npm start): o front-end compilado (dist/) e a
// API saem pela mesma porta (PORT, padrão 3000). O endereço padrão continua sendo
// 127.0.0.1; numa plataforma de hospedagem defina HOST=0.0.0.0 (veja o README).
import { abrirBanco } from "./banco";
import { BancoDesatualizado, migrar } from "./migracoes";
import { criarAuth } from "./auth";
import { precisaSemear, semear } from "./seed";
import { carregarModelo, recalcularTodos } from "./risco";
import { criarApp } from "./app";

const dev = process.argv.includes("--dev");
const producao = process.env.NODE_ENV === "production";
const host = process.env.HOST || "127.0.0.1";
const porta = Number(dev ? process.env.API_PORT || 3001 : process.env.PORT || 3000);
const hostDaUrl = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
// No Render, RENDER_EXTERNAL_URL já traz o endereço público (ex.: https://acadly.onrender.com).
const urlPublica = (process.env.URL_PUBLICA || process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL ||
  (dev ? `http://127.0.0.1:${process.env.PORT || 8443}` : `http://${hostDaUrl}:${porta}`)).replace(/\/$/, "");

async function iniciar() {
  const banco = await abrirBanco();
  const aplicadas = await migrar(banco);
  if (aplicadas.length) console.log(`[banco] migrações aplicadas: ${aplicadas.join(", ")}`);

  const auth = criarAuth(banco, { urlPublica, producao });
  const modelo = await carregarModelo(banco);
  console.log(modelo ? `[modelo] ${modelo} carregado` : "[modelo] src/shared/modeloRisco.ts não encontrado: rode o notebook em ml/");

  let demo = false;
  if (process.env.SENHA_DEMO && process.env.SENHA_DEMO.length < 8) {
    throw new Error("SENHA_DEMO precisa ter pelo menos 8 caracteres (é a senha das contas de demonstração).");
  }
  if (await precisaSemear(banco)) {
    if (producao && process.env.SEMEAR_DEMO !== "1") {
      console.log("[banco] banco vazio. Para criar os dados de demonstração em produção, defina SEMEAR_DEMO=1.");
    } else {
      console.log("[banco] criando os dados de demonstração...");
      await semear(banco, auth);
      demo = true;
    }
  }
  const n = await recalcularTodos(banco);
  if (n) console.log(`[modelo] risco calculado para ${n} matrículas`);

  const app = criarApp({
    banco, auth, producao, urlPublica,
    servirFront: !dev,
    mostrarContasDemo: !producao || process.env.MOSTRAR_CONTAS_DEMO === "1",
  });
  const servidor = app.listen(porta, host, () => {
    console.log(`[api] Acadly ouvindo em http://${host}:${porta}${dev ? " (abra http://127.0.0.1:8443)" : ""}`);
    // A senha própria (SENHA_DEMO) nunca vai para o log, que fica visível no painel da hospedagem.
    if (demo) console.log(process.env.SENHA_DEMO
      ? "[api] contas de demonstração criadas com a senha definida em SENHA_DEMO"
      : "[api] contas de demonstração criadas; senha de todas: acadly2026");
  });

  let encerrando = false;
  const encerrar = async () => {
    if (encerrando) return;
    encerrando = true;
    servidor.close();
    await banco.fechar().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", encerrar);
  process.on("SIGTERM", encerrar);
}

iniciar().catch((e) => {
  if (e instanceof BancoDesatualizado) console.error(`[banco] ${e.message}`);
  else console.error("[api] não foi possível iniciar:", e);
  process.exit(1);
});
