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

/** Turma em que o professor publica avisos e materiais (as que leciona no cadastro da faculdade). */
export type TurmaPublicavel = { id: number; disciplina: string; sigla: string; codigo: string };

export type TipoLgpd = "acesso" | "correcao" | "exclusao" | "portabilidade";

/** Conta logada. Nome, RA, curso, semestre e registro vêm do cadastro da faculdade (sem edição no Acadly). */
export type Eu = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  criado_em: string;
  ra: string | null;
  curso: string | null;
  semestre_atual: number | null;
  registro: string | null;
  periodo: string | null;
  semana: number | null;
  semanas: number | null;
  pode_publicar_em: TurmaPublicavel[];
  tipos_lgpd: TipoLgpd[];
};

/** Turma do período vigente, como está no cadastro da faculdade. */
export type Turma = {
  id: number;
  disciplina: string;
  sigla: string;
  codigo: string;
  turno: string;
  limite_faltas: number;
  total_aulas: number;
  professor: string | null;
  materiais: number;
  avisos: number;
  horarios: { dia: number; inicio: string; fim: string; sala: string }[];
};

/** Baixa um arquivo da API (ex.: planilha de dados, material da aula). */
export async function baixarArquivo(caminho: string, nomePadrao: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`/api${caminho}`, { credentials: "same-origin" });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Confira se o Acadly está rodando.");
  }
  if (!resposta.ok) {
    if (resposta.status === 401) window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
    const dados = await resposta.json().catch(() => null);
    throw new ErroApi(resposta.status, dados?.erro ?? "Não foi possível baixar o arquivo.");
  }
  const nome = /filename\*=UTF-8''([^;]+)/.exec(resposta.headers.get("content-disposition") ?? "")?.[1];
  const url = URL.createObjectURL(await resposta.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = nome ? decodeURIComponent(nome) : nomePadrao;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
