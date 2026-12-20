// Peças usadas por todas as rotas da API.
import type { Request, RequestHandler, Response, Router } from "express";
import type { Banco, Consulta } from "../banco";
import { falha, inteiro } from "../util";

export type Papel = "estudante" | "professor" | "administrador";

export type UsuarioSessao = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  auth_id: string | null;
  aluno_id: number | null;
  docente_id: number | null;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioSessao;
    }
  }
}

export type Contexto = { banco: Banco };
export type Rotas = (r: Router, ctx: Contexto) => void;

type Manipulador = (q: Consulta, req: Request, res: Response) => Promise<unknown>;

/**
 * Roda o manipulador numa transação em nome do usuário logado (RLS ativa) e
 * responde em JSON. Dentro dele, use só `q`: no PGlite, chamar banco.sistema
 * no meio da transação travaria a conexão única.
 */
export const emNomeDoUsuario = (banco: Banco, fn: Manipulador): RequestHandler => async (req, res) => {
  const resultado = await banco.comoUsuario(req.usuario!.id, (q) => fn(q, req, res));
  if (!res.headersSent) res.json(resultado ?? { ok: true });
};

/** Bloqueia a rota para quem não tem um dos papéis. */
export const exigirPapel = (...papeis: Papel[]): RequestHandler => (req, _res, next) => {
  if (!req.usuario || !papeis.includes(req.usuario.papel)) falha(403, "Esta área não está disponível para o seu perfil.");
  next();
};

/** Identificador numérico vindo da URL (ex.: /tarefas/12). */
export const idDaUrl = (req: Request, nome = "id") => inteiro(req.params[nome], "Identificador", 1);

export const um = async <T = any>(q: Consulta, sql: string, p: unknown[] = []) =>
  (await q.query<any>(sql, p)).rows[0] as T | undefined;

export const todos = async <T = any>(q: Consulta, sql: string, p: unknown[] = []) =>
  (await q.query<any>(sql, p)).rows as T[];

/** Confere que um UPDATE/DELETE com "returning" achou a linha (a RLS esconde o que não é seu). */
export const achou = <T>(linha: T, mensagem = "Registro não encontrado."): NonNullable<T> => {
  if (!linha) falha(404, mensagem);
  return linha as NonNullable<T>;
};

/** Limite simples de chamadas por usuário, em memória (ex.: assistente, upload). */
export function limitePorUsuario(maximo: number, janelaMs: number, mensagem = "Muitas tentativas seguidas. Espere um minuto e tente de novo."): RequestHandler {
  const chamadas = new Map<string, number[]>();
  return (req, _res, next) => {
    const chave = req.usuario?.id ?? req.ip ?? "anonimo";
    const agora = Date.now();
    const recentes = (chamadas.get(chave) ?? []).filter((t) => agora - t < janelaMs);
    if (recentes.length >= maximo) falha(429, mensagem);
    recentes.push(agora);
    chamadas.set(chave, recentes);
    next();
  };
}
