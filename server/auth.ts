// Login e cadastro com e-mail, nome e senha (biblioteca Better Auth).
// A senha é guardada só como hash (scrypt) e a sessão vai num cookie httpOnly.
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Banco } from "./banco";
import { PASTA_DADOS } from "./banco";

export type Auth = ReturnType<typeof criarAuth>;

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
    // Cada conta de login ganha um perfil no Acadly (tabela usuario), sempre como estudante.
    // O perfil de professor é pedido depois e validado pelo administrador.
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const nome = String(user.name ?? "").trim();
            if (nome.length < 2 || nome.length > 100) {
              throw new APIError("BAD_REQUEST", { message: "Informe seu nome (de 2 a 100 letras)." });
            }
            const jaExiste = await banco.sistema((q) =>
              q.query("select 1 from usuario where email = lower($1)", [user.email]));
            if (jaExiste.rows.length) {
              throw new APIError("UNPROCESSABLE_ENTITY", { message: "Este e-mail já está cadastrado no Acadly." });
            }
            return { data: { ...user, name: nome } };
          },
          after: async (user) => {
            await banco.sistema((q) => q.query(
              `insert into usuario (nome, email, papel, auth_id) values ($1, lower($2), 'estudante', $3)
               on conflict do nothing`,
              [user.name, user.email, user.id]));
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
