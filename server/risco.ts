// Risco de reprovação por disciplina, calculado com o modelo treinado em ml/.
// O modelo é uma regressão logística exportada para TypeScript (src/shared/modeloRisco.ts).
import type { Banco, Consulta } from "./banco";

export type Entrada = { faltas: number; horasEstudoSemana: number; reprovacoesAnteriores: number; notaP1?: number | null };
export type Resultado = {
  modelo: "A" | "B";
  probabilidade: number;
  nivel: "baixo" | "medio" | "alto";
  fatores: { variavel: string; rotulo: string; contribuicao: number }[];
  versao: string;
};
type ModuloModelo = { preverRisco: (e: Entrada) => Resultado; MODELO: any };

let modulo: ModuloModelo | null = null;
let modeloId: number | null = null;

export const modeloDisponivel = () => modulo !== null && modeloId !== null;

/** Carrega o modelo exportado pelo notebook e registra a versão no banco. */
export async function carregarModelo(banco: Banco): Promise<string | null> {
  try {
    modulo = (await import("../src/shared/modeloRisco")) as ModuloModelo;
  } catch {
    modulo = null;
    return null;
  }
  const m = modulo.MODELO;
  modeloId = await banco.sistema(async (q) => {
    const existente = (await q.query<{ id: number }>("select id from modelo_preditivo where nome = $1 and versao = $2", [m.nome, m.versao])).rows[0];
    if (existente) {
      await q.query("update modelo_preditivo set ativo = (id = $1) where nome = $2", [existente.id, m.nome]);
      return existente.id;
    }
    await q.query("update modelo_preditivo set ativo = false where nome = $1", [m.nome]);
    const r = await q.query<{ id: number }>(
      `insert into modelo_preditivo (nome, versao, algoritmo, variaveis, parametros, metricas, base_treino, treinado_em, ativo)
       values ($1, $2, $3, $4, $5, $6, $7, $8, true) returning id`,
      [m.nome, m.versao, m.algoritmo, JSON.stringify(m.variaveis), JSON.stringify(m.variantes), JSON.stringify(m.metricas), m.base_treino, m.treinado_em]);
    return r.rows[0].id;
  });
  return `${m.nome} ${m.versao}`;
}

// Uma linha da view vw_variaveis_modelo: faltas, reprovações e P1 vêm do banco
// institucional; as horas de estudo vêm das sessões registradas no Acadly.
type LinhaVariaveis = {
  matricula_id: number; usuario_id: string; turma_id: number; disciplina: string; sigla: string; limite_faltas: number;
  faltas: number; horas_estudo_semana: number; reprovacoes_anteriores: number; nota_p1: number | null;
};

const entradaDe = (l: LinhaVariaveis): Entrada => ({
  faltas: Number(l.faltas),
  horasEstudoSemana: Number(l.horas_estudo_semana),
  reprovacoesAnteriores: Number(l.reprovacoes_anteriores),
  notaP1: l.nota_p1 === null ? null : Number(l.nota_p1),
});

// Compara campo a campo: o jsonb reordena as chaves, então comparar o texto não serve.
const mesmaEntrada = (a: any, b: Entrada) =>
  !!a && Number(a.faltas) === b.faltas && Number(a.horasEstudoSemana) === b.horasEstudoSemana &&
  Number(a.reprovacoesAnteriores) === b.reprovacoesAnteriores && (a.notaP1 ?? null) === (b.notaP1 ?? null);

/** Dados do modelo ativo para mostrar na tela ("como o modelo foi treinado"). */
export function infoModelo() {
  if (!modulo) return null;
  const m = modulo.MODELO;
  return { nome: m.nome, versao: m.versao, algoritmo: m.algoritmo, variaveis: m.variaveis, metricas: m.metricas, base_treino: m.base_treino, treinado_em: m.treinado_em,
    limiares: Object.fromEntries(Object.entries(m.variantes ?? {}).map(([k, v]: [string, any]) => [k, { medio: v.limiar_medio, alto: v.limiar_alto }])) };
}

/**
 * Calcula o risco das matrículas visíveis para quem consulta (o próprio estudante, pela RLS;
 * ou todas, no contexto do sistema). Só grava uma nova predição quando as entradas mudaram.
 */
export async function calcularRiscos(q: Consulta, opcoes: { notificar: boolean }) {
  if (!modulo || modeloId === null) return { disponivel: false as const, itens: [] };
  const linhas = (await q.query<LinhaVariaveis>("select * from vw_variaveis_modelo order by disciplina")).rows;
  const itens = [];
  for (const l of linhas) {
    const entrada = entradaDe(l);
    const r = modulo.preverRisco(entrada);
    const ultima = (await q.query<{ entradas: any; nivel: string; modelo_id: number }>(
      "select entradas, nivel, modelo_id from predicao_risco where matricula_id = $1 order by calculada_em desc, id desc limit 1", [l.matricula_id])).rows[0];
    const mudou = !ultima || ultima.modelo_id !== modeloId || !mesmaEntrada(ultima.entradas, entrada);
    if (mudou) {
      await q.query(
        `insert into predicao_risco (usuario_id, matricula_id, modelo_id, variante, probabilidade, nivel, entradas, fatores)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [l.usuario_id, l.matricula_id, modeloId, r.modelo, r.probabilidade.toFixed(4), r.nivel, JSON.stringify(entrada), JSON.stringify(r.fatores)]);
      if (opcoes.notificar && r.nivel === "alto" && ultima?.nivel !== "alto") {
        await q.query(
          `insert into notificacao (usuario_id, tipo, titulo, mensagem, origem, referencia_id)
           values ($1, 'urgente', $2, $3, 'risco', $4)`,
          [l.usuario_id, `Risco alto em ${l.disciplina}`,
           `Pela estimativa do modelo, a chance de reprovação está em torno de ${Math.round(r.probabilidade * 100)}%. ` +
           "É um alerta, não uma certeza: veja no Dashboard o que mais pesa e o que ainda dá para mudar.",
           l.turma_id]);
      }
    }
    itens.push({
      turma_id: l.turma_id, disciplina: l.disciplina, sigla: l.sigla, limite_faltas: l.limite_faltas,
      entrada, ...r,
    });
  }
  return { disponivel: true as const, modelo: infoModelo(), itens };
}

/** Recalcula o risco de todas as matrículas (usado no seed e na inicialização). */
export async function recalcularTodos(banco: Banco) {
  if (!modeloDisponivel()) return 0;
  return banco.sistema(async (q) => (await calcularRiscos(q, { notificar: false })).itens.length);
}

/** Simulação "e se eu...": não grava nada. */
export function simular(entrada: Entrada): Resultado | null {
  return modulo ? modulo.preverRisco(entrada) : null;
}
