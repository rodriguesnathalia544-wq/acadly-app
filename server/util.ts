// Erros e validação de entrada da API.
import type { NextFunction, Request, Response } from "express";

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

export const falha = (status: number, mensagem: string): never => {
  throw new ErroApi(status, mensagem);
};

// Traduz erros do PostgreSQL para respostas HTTP compreensíveis.
export function tratarErro(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ErroApi) return res.status(err.status).json({ erro: err.message });
  const codigo: string | undefined = err?.code;
  const mapa: Record<string, [number, string]> = {
    "42501": [403, "Você não tem permissão para esta ação."],
    "23P01": [409, "Esse horário já está ocupado."],
    "23505": [409, "Esse registro já existe."],
    "23503": [400, "Referência inválida."],
    "23514": [400, "Algum valor está fora do permitido."],
    "22P02": [400, "Formato de dado inválido."],
    "22007": [400, "Data inválida."],
    "22008": [400, "Data inválida."],
    P0002: [404, err?.message ?? "Não encontrado."],
  };
  if (codigo && mapa[codigo]) {
    const [status, msg] = mapa[codigo];
    const detalhe = codigo === "42501" && /^Só |^Sem permissão/.test(err?.message ?? "") ? err.message : msg;
    return res.status(status).json({ erro: detalhe });
  }
  if (err?.type === "entity.parse.failed") return res.status(400).json({ erro: "JSON inválido." });
  if (err?.type === "entity.too.large") return res.status(413).json({ erro: "O envio passou do tamanho máximo permitido." });
  console.error("[api] erro inesperado:", err);
  return res.status(500).json({ erro: "Erro interno. Tente de novo." });
}

// ─── Validação ────────────────────────────────────────────────────────────────

export const texto = (v: unknown, campo: string, max = 500, min = 1): string => {
  if (typeof v !== "string") falha(400, `Informe ${campo}.`);
  const s = (v as string).trim();
  if (s.length < min) falha(400, `Informe ${campo}.`);
  if (s.length > max) falha(400, `${campo} pode ter no máximo ${max} caracteres.`);
  return s;
};

export const textoOpcional = (v: unknown, campo: string, max = 500): string | null =>
  v === undefined || v === null || v === "" ? null : texto(v, campo, max);

export const inteiro = (v: unknown, campo: string, min = -2147483648, max = 2147483647): number => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) falha(400, `${campo} inválido.`);
  return n as number;
};

export const inteiroOpcional = (v: unknown, campo: string, min?: number, max?: number): number | null =>
  v === undefined || v === null || v === "" ? null : inteiro(v, campo, min, max);

export const numero = (v: unknown, campo: string, min: number, max: number): number => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) falha(400, `${campo} deve estar entre ${min} e ${max}.`);
  return n as number;
};

export const data = (v: unknown, campo: string): string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) falha(400, `${campo} inválida (use AAAA-MM-DD).`);
  return v as string;
};

export const dataOpcional = (v: unknown, campo: string): string | null =>
  v === undefined || v === null || v === "" ? null : data(v, campo);

export const hora = (v: unknown, campo: string): string => {
  if (typeof v !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) falha(400, `${campo} inválida (use HH:MM).`);
  return v as string;
};

export const opcao = <T extends string>(v: unknown, campo: string, opcoes: readonly T[]): T => {
  if (typeof v !== "string" || !opcoes.includes(v as T)) falha(400, `${campo} deve ser: ${opcoes.join(", ")}.`);
  return v as T;
};

export const booleano = (v: unknown, padrao = false): boolean => (typeof v === "boolean" ? v : padrao);

/** Data de hoje no fuso da instituição (AAAA-MM-DD). */
export function hojeLocal(): string {
  const fuso = process.env.APP_FUSO ?? "America/Sao_Paulo";
  return new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
