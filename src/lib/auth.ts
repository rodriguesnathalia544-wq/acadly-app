// Cliente da biblioteca de login (Better Auth). Fala com /api/auth na mesma origem.
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

// Mensagens da biblioteca em português.
const TRADUCOES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail. Use a aba Entrar.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail. Use a aba Entrar.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha pode ter no máximo 72 caracteres.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  INVALID_PASSWORD: "Senha incorreta.",
};

export function mensagemDeLogin(erro: { code?: string; message?: string; status?: number } | null | undefined): string {
  if (!erro) return "Não foi possível entrar. Tente de novo.";
  if (erro.status === 429) return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  if (erro.code && TRADUCOES[erro.code]) return TRADUCOES[erro.code];
  return erro.message || "Não foi possível entrar. Tente de novo.";
}
