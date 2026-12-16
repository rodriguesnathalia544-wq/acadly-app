// Chamadas à API do Acadly (mesma origem; o cookie de sessão vai junto).

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

/** Disparado quando a sessão expira, para o App voltar à tela de login. */
export const EVENTO_SESSAO_EXPIRADA = "acadly:sessao-expirada";

async function chamar<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      credentials: "same-origin",
      headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Confira se o Acadly está rodando.");
  }
  const texto = await resposta.text();
  let dados: any = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = null;
  }
  if (!resposta.ok) {
    if (resposta.status === 401 && !caminho.startsWith("/auth")) window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
    throw new ErroApi(resposta.status, dados?.erro ?? dados?.message ?? "Não foi possível concluir. Tente de novo.");
  }
  return dados as T;
}

export const api = {
  get: <T = any>(caminho: string) => chamar<T>("GET", caminho),
  post: <T = any>(caminho: string, corpo: unknown = {}) => chamar<T>("POST", caminho, corpo),
  put: <T = any>(caminho: string, corpo: unknown = {}) => chamar<T>("PUT", caminho, corpo),
  patch: <T = any>(caminho: string, corpo: unknown = {}) => chamar<T>("PATCH", caminho, corpo),
  del: <T = any>(caminho: string) => chamar<T>("DELETE", caminho),
};

export const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");

// ─── Tipos principais ─────────────────────────────────────────────────────────

export type Papel = "estudante" | "professor" | "administrador";

export type TurmaPublicavel = { id: number; disciplina: string; sigla: string; codigo: string; representante: boolean };

export type Eu = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ra: string | null;
  curso_id: number | null;
  curso: string | null;
  semestre_atual: number | null;
  professor_validado: boolean;
  periodo: string | null;
  semana: number | null;
  semanas: number | null;
  pode_publicar_em: TurmaPublicavel[];
  representante: boolean;
};

export type Turma = {
  id: number;
  disciplina: string;
  sigla: string;
  codigo: string;
  turno: string;
  limite_faltas: number;
  total_aulas: number;
  professor: string | null;
  representante: boolean;
  codigo_convite: string | null;
  horarios: { dia: number; inicio: string; fim: string; sala: string }[];
};
