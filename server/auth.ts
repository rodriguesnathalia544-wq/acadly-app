// Login e cadastro com e-mail, nome e senha (biblioteca Better Auth).
// A senha é guardada só como hash (scrypt) e a sessão vai num cookie httpOnly.
//
// O cadastro só é aceito para e-mails que existem no cadastro da faculdade
// (banco institucional representado): o papel vem de lá. Estudante = e-mail de
// um aluno ativo; professor = e-mail de um docente ativo. O Acadly não tem fluxo
// próprio de validação de professores. O administrador é da equipe da
// plataforma e tem a conta preparada antes (sem vínculo acadêmico).
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Banco, Consulta } from "./banco";
import { PASTA_DADOS } from "./banco";

export type Auth = ReturnType<typeof criarAuth>;

type Vinculo =
  | { tipo: "preparada"; usuarioId: string; nome: string }
  | { tipo: "aluno"; id: number; nome: string }
  | { tipo: "docente"; id: number; nome: string };

/** Procura o vínculo institucional (ou a conta preparada) de um e-mail ainda sem login. */
export async function localizarVinculo(q: Consulta, email: string): Promise<Vinculo | "ja_tem_conta" | null> {
  const conta = (await q.query<{ id: string; nome: string; auth_id: string | null }>(
    "select id, nome, auth_id from usuario where email = $1", [email])).rows[0];
  if (conta) return conta.auth_id ? "ja_tem_conta" : { tipo: "preparada", usuarioId: conta.id, nome: conta.nome };
  const aluno = (await q.query<{ id: number; nome: string }>(
    "select id, nome from inst.aluno where email_institucional = $1 and situacao = 'ativo'", [email])).rows[0];
  if (aluno) return { tipo: "aluno", id: aluno.id, nome: aluno.nome };
  const docente = (await q.query<{ id: number; nome: string }>(
    "select id, nome from inst.docente where email_institucional = $1 and ativo", [email])).rows[0];
  if (docente) return { tipo: "docente", id: docente.id, nome: docente.nome };
  return null;
}

/** Cria (ou completa) a conta do Acadly ligada ao login recém-criado. */
export async function vincularConta(q: Consulta, email: string, authId: string): Promise<boolean> {
  const v = await localizarVinculo(q, email);
  if (!v || v === "ja_tem_conta") return false;
  if (v.tipo === "preparada") {
    await q.query("update usuario set auth_id = $2 where id = $1 and auth_id is null", [v.usuarioId, authId]);
  } else {
    await q.query(
      `insert into usuario (email, nome, papel, aluno_id, docente_id, auth_id) values ($1, $2, $3, $4, $5, $6)
       on conflict do nothing`,
      [email, v.nome, v.tipo === "aluno" ? "estudante" : "professor", v.tipo === "aluno" ? v.id : null,
       v.tipo === "docente" ? v.id : null, authId]);
  }
  return true;
}

export function criarAuth(banco: Banco, opcoes: { urlPublica: string; producao: boolean }) {
  return betterAuth({
    appName: "Acadly",
    secret: segredo(opcoes.producao),
    baseURL: opcoes.urlPublica,
    basePath: "/api/auth",
    trustedOrigins: origensConfiaveis(opcoes.urlPublica),
    database: { db: banco.kysely, type: "postgres", transaction: false } as any,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 72,
      autoSignIn: true,
    },
    // Cada login ganha uma conta no Acadly (tabela usuario) ligada ao cadastro da faculdade.
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const nome = String(user.name ?? "").trim();
            if (nome.length < 2 || nome.length > 100) {
              throw new APIError("BAD_REQUEST", { message: "Informe seu nome (de 2 a 100 letras)." });
            }
            const email = String(user.email ?? "").trim().toLowerCase();
            const vinculo = await banco.sistema((q) => localizarVinculo(q, email));
            if (vinculo === "ja_tem_conta") {
              throw new APIError("UNPROCESSABLE_ENTITY", { message: "Este e-mail já tem conta no Acadly. Use a aba Entrar." });
            }
            if (!vinculo) {
              throw new APIError("FORBIDDEN", {
                message: "Use o seu e-mail institucional. Este e-mail não está no cadastro de estudantes e professores da faculdade.",
              });
            }
            // O nome de exibição é o do cadastro da faculdade.
            return { data: { ...user, email, name: vinculo.nome } };
          },
          after: async (user) => {
            await banco.sistema((q) => vincularConta(q, String(user.email).toLowerCase(), user.id));
          },
        },
      },
    },
    session: {
      modelName: "auth_session",
      expiresIn: 60 * 60 * 24 * 7,      // 7 dias
      updateAge: 60 * 60 * 24,          // renova uma vez por dia de uso
      fields: {
        expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at",
        ipAddress: "ip_address", userAgent: "user_agent", userId: "user_id",
      },
    },
    user: {
      modelName: "auth_user",
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
    },
    account: {
      modelName: "auth_account",
      fields: {
        accountId: "account_id", providerId: "provider_id", userId: "user_id",
        accessToken: "access_token", refreshToken: "refresh_token", idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at", refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at", updatedAt: "updated_at",
      },
    },
    verification: {
      modelName: "auth_verification",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 8 },
        "/sign-up/email": { window: 60, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: opcoes.urlPublica.startsWith("https://"),
      cookiePrefix: "acadly",
      // Preenchido pela API com o IP do cliente (server/app.ts), para o limite de tentativas.
      ipAddress: { ipAddressHeaders: ["x-acadly-ip"] },
    },
  });
}

// Origens que podem chamar a API com o cookie de sessão.
export function origensConfiaveis(urlPublica: string): string[] {
  const extras = (process.env.ORIGENS_CONFIAVEIS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [...new Set([urlPublica, "http://127.0.0.1:8443", "http://localhost:8443", ...extras])];
}

// Segredo que assina os cookies. Em produção vem da variável BETTER_AUTH_SECRET;
// no computador local é gerado uma vez e guardado em server/data/.segredo.
function segredo(producao: boolean): string {
  const doAmbiente = process.env.BETTER_AUTH_SECRET;
  if (doAmbiente && doAmbiente.length >= 32) return doAmbiente;
  if (producao) {
    throw new Error("Defina BETTER_AUTH_SECRET (32+ caracteres) para rodar em produção.");
  }
  const arquivo = path.join(PASTA_DADOS, ".segredo");
  if (fs.existsSync(arquivo)) return fs.readFileSync(arquivo, "utf8").trim();
  fs.mkdirSync(PASTA_DADOS, { recursive: true });
  const novo = crypto.randomBytes(32).toString("base64url");
  fs.writeFileSync(arquivo, novo, { mode: 0o600 });
  return novo;
}
