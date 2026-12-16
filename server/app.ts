// Monta a API (Express 5). Toda rota de dados exige login; cada consulta roda
// em nome do usuário logado e as políticas de RLS do banco decidem o que ele vê.
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Banco } from "./banco";
import { origensConfiaveis, type Auth } from "./auth";
import { falha, tratarErro } from "./util";
import { CONTAS_DEMO, SENHA_DEMO } from "./seed";
import { modeloDisponivel } from "./risco";
import type { UsuarioSessao } from "./rotas/comum";
import { rotasPerfil } from "./rotas/perfil";
import { rotasOrganizacao } from "./rotas/organizacao";
import { rotasDesempenho } from "./rotas/desempenho";
import { rotasEstudos } from "./rotas/estudos";
import { rotasRecursos } from "./rotas/recursos";
import { rotasProfessor } from "./rotas/professor";
import { rotasAdmin } from "./rotas/admin";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type Opcoes = {
  banco: Banco;
  auth: Auth;
  producao: boolean;
  /** Servir o front-end compilado (dist/) pela mesma porta. */
  servirFront: boolean;
  /** Mostrar as contas de demonstração na tela de login. */
  mostrarContasDemo: boolean;
  urlPublica: string;
};

export function criarApp(o: Opcoes) {
  const app = express();
  app.disable("x-powered-by");
  // Atrás do proxy da plataforma de hospedagem, o IP real vem no X-Forwarded-For.
  if (o.producao) app.set("trust proxy", 1);

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    next();
  });

  // Login, cadastro e sessão (Better Auth). Fica antes do express.json porque a biblioteca lê o corpo sozinha.
  // O limite de tentativas usa o IP que o Express calculou (o cabeçalho é sempre sobrescrito aqui).
  app.use("/api/auth", (req, _res, next) => {
    req.headers["x-acadly-ip"] = req.ip ?? req.socket.remoteAddress ?? "";
    next();
  });
  app.all("/api/auth/*splat", toNodeHandler(o.auth));

  app.use("/api", express.json({ limit: "300kb" }));

  // Pedidos que mudam dados só são aceitos vindos do próprio site e em JSON
  // (camada extra contra CSRF, além do cookie SameSite=Lax).
  const origens = new Set(origensConfiaveis(o.urlPublica));
  app.use("/api", (req, _res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origem = req.get("origin");
    if (origem && !origens.has(origem)) falha(403, "Origem não permitida.");
    if (Number(req.get("content-length") ?? 0) > 0 && !req.is("application/json")) falha(415, "Envie os dados em JSON.");
    next();
  });

  app.get("/api/saude", async (_req, res) => {
    const ok = await o.banco.sistema((q) => q.query("select 1")).then(() => true, () => false);
    res.status(ok ? 200 : 503).json({ ok, banco: o.banco.tipo, modelo: modeloDisponivel() });
  });

  // Contas de demonstração na tela de login. Com uma SENHA_DEMO própria (link público),
  // a lista aparece sem a senha, que o grupo passa só para quem deve entrar.
  app.get("/api/demo", (_req, res) => {
    if (!o.mostrarContasDemo) return res.json({ contas: [] });
    res.json({
      senha: process.env.SENHA_DEMO ? undefined : SENHA_DEMO,
      contas: CONTAS_DEMO.map(({ email, nome, descricao }) => ({ email, nome, descricao })),
    });
  });

  // A partir daqui, só com sessão válida.
  app.use("/api", async (req, _res, next) => {
    const sessao = await o.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!sessao) falha(401, "Faça login para continuar.");
    const colunas = "id, nome, email, papel, professor_validado, ativo, auth_id";
    let usuario = (await o.banco.sistema((q) =>
      q.query<UsuarioSessao>(`select ${colunas} from usuario where auth_id = $1`, [sessao!.user.id]))).rows[0];
    if (!usuario) {
      // Conta criada antes do perfil existir: cria agora como estudante.
      usuario = (await o.banco.sistema((q) => q.query<UsuarioSessao>(
        `insert into usuario (nome, email, papel, auth_id) values ($1, lower($2), 'estudante', $3)
         on conflict do nothing returning ${colunas}`, [sessao!.user.name, sessao!.user.email, sessao!.user.id]))).rows[0];
      if (!usuario) falha(409, "Este e-mail já tem um perfil no Acadly ligado a outra conta. Fale com o administrador.");
    }
    if (!usuario.ativo) falha(403, "Sua conta está desativada. Fale com o administrador do Acadly.");
    req.usuario = usuario;
    next();
  });

  const rotas = express.Router();
  const ctx = { banco: o.banco };
  for (const registrar of [rotasPerfil, rotasOrganizacao, rotasDesempenho, rotasEstudos, rotasRecursos, rotasProfessor, rotasAdmin]) {
    registrar(rotas, ctx);
  }
  app.use("/api", rotas);
  app.use("/api", (_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });

  // Front-end compilado (npm start). No desenvolvimento quem serve as telas é o Vite.
  if (o.servirFront) {
    const dist = path.join(raiz, "dist");
    if (fs.existsSync(path.join(dist, "index.html"))) {
      app.use(express.static(dist, { index: false, maxAge: "1h" }));
      app.get("/{*caminho}", (_req, res) => {
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(path.join(dist, "index.html"));
      });
    } else {
      console.warn("[api] dist/ não encontrado: rode `npm run build` para servir as telas por aqui.");
    }
  }

  app.use(tratarErro);
  return app;
}
