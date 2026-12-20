// Monta a API (Express 5). Toda rota de dados exige login; cada consulta roda
// em nome do usuário logado e as políticas de RLS do banco decidem o que ele vê.
import express, { type RequestHandler } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Banco } from "./banco";
import { origensConfiaveis, vincularConta, type Auth } from "./auth";
import { falha, tratarErro } from "./util";
import { CONTAS_DEMO, EMAILS_CADASTRO_TESTE, SENHA_DEMO } from "./seed";
import { modeloDisponivel } from "./risco";
import { exigirPapel, type UsuarioSessao } from "./rotas/comum";
import { rotasPerfil } from "./rotas/perfil";
import { rotasOrganizacao } from "./rotas/organizacao";
import { rotasDesempenho } from "./rotas/desempenho";
import { rotasEstudos } from "./rotas/estudos";
import { rotasRecursos } from "./rotas/recursos";
import { rotasProfessor } from "./rotas/professor";
import { rotasAdmin } from "./rotas/admin";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COLUNAS_USUARIO = "id, nome, email, papel, ativo, auth_id, aluno_id, docente_id";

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

  // Pedidos que mudam dados só são aceitos vindos do próprio site e em JSON
  // (camada extra contra CSRF, além do cookie SameSite=Lax).
  const origens = new Set(origensConfiaveis(o.urlPublica));
  const verificarOrigem: RequestHandler = (req, _res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origem = req.get("origin");
    if (origem && !origens.has(origem)) falha(403, "Origem não permitida.");
    if (Number(req.get("content-length") ?? 0) > 0 && !req.is("application/json")) falha(415, "Envie os dados em JSON.");
    next();
  };

  // Sessão válida → conta do Acadly. Um login sem conta (ex.: cadastro
  // interrompido) é ligado agora, se o e-mail estiver no cadastro da faculdade.
  const carregarUsuario: RequestHandler = async (req, _res, next) => {
    if (req.usuario) return next();
    const sessao = await o.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!sessao) falha(401, "Faça login para continuar.");
    const authId = sessao!.user.id;
    const buscar = async () => (await o.banco.sistema((q) =>
      q.query<UsuarioSessao>(`select ${COLUNAS_USUARIO} from usuario where auth_id = $1`, [authId]))).rows[0];
    let usuario = await buscar();
    if (!usuario && await o.banco.sistema((q) => vincularConta(q, String(sessao!.user.email).toLowerCase(), authId))) {
      usuario = await buscar();
    }
    if (!usuario) falha(403, "Este login não está ligado a um estudante ou professor da faculdade. Fale com o administrador do Acadly.");
    if (!usuario.ativo) falha(403, "Sua conta está desativada. Fale com o administrador do Acadly.");
    req.usuario = usuario;
    next();
  };

  // Envio de material pelo professor: o arquivo vem em base64 no JSON, então o
  // limite desta rota é maior. O corpo só é lido depois de conferir origem,
  // sessão e perfil, para ninguém sem login mandar 15 MB à API.
  app.post("/api/professor/materiais", verificarOrigem, carregarUsuario, exigirPapel("professor"),
    express.json({ limit: "15mb" }));

  app.use("/api", express.json({ limit: "300kb" }));
  app.use("/api", verificarOrigem);

  app.get("/api/saude", async (_req, res) => {
    const ok = await o.banco.sistema((q) => q.query("select 1")).then(() => true, () => false);
    res.status(ok ? 200 : 503).json({ ok, banco: o.banco.tipo, modelo: modeloDisponivel() });
  });

  // Contas de demonstração na tela de login. Com uma SENHA_DEMO própria (link público),
  // a lista aparece sem a senha, que o grupo passa só para quem deve entrar.
  // Os e-mails de cadastro são alunos fictícios da faculdade que ainda não têm conta.
  app.get("/api/demo", (_req, res) => {
    if (!o.mostrarContasDemo) return res.json({ contas: [], cadastro_teste: [] });
    res.json({
      senha: process.env.SENHA_DEMO ? undefined : SENHA_DEMO,
      contas: CONTAS_DEMO.map(({ email, nome, descricao }) => ({ email, nome, descricao })),
      cadastro_teste: EMAILS_CADASTRO_TESTE,
    });
  });

  // A partir daqui, só com sessão válida.
  app.use("/api", carregarUsuario);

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
