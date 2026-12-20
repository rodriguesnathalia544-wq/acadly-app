// LGPD: "Exportar meus dados" numa planilha Excel. Só entram os dados da própria
// pessoa (as consultas rodam em nome dela, com a RLS do banco), nunca de terceiros.
// As abas marcadas "faculdade" são cópias do que o Acadly consulta no cadastro
// da faculdade; pedidos sobre esses registros vão para a Secretaria.
import type { Consulta } from "./banco";
import type { Papel } from "./rotas/comum";
import { gerarXlsx, type Aba, type Celula } from "./xlsx";

type Definicao = { nome: string; colunas: string[]; sql: string };

const linhas = async (q: Consulta, sql: string): Promise<Celula[][]> =>
  (await q.query<any>(sql)).rows.map((r) => Object.values(r).map((v) => (v instanceof Date ? v : (v as Celula))));

const COMUNS: Definicao[] = [
  { nome: "Agenda pessoal", colunas: ["Título", "Tipo", "Início", "Fim", "Local", "Criado em"],
    sql: `select titulo, tipo, inicio, fim, local, criado_em from evento_pessoal where dono_id = app.usuario_atual() order by inicio` },
  { nome: "Notificações", colunas: ["Título", "Mensagem", "Recebida em", "Lida em"],
    sql: `select titulo, mensagem, criada_em, lida_em from notificacao where usuario_id = app.usuario_atual() order by criada_em` },
  { nome: "Solicitações LGPD", colunas: ["Tipo", "Detalhes", "Situação", "Aberta em", "Resolvida em"],
    sql: `select tipo, detalhes, status, criada_em, resolvida_em from solicitacao_lgpd where usuario_id = app.usuario_atual() order by criada_em` },
];

const ESTUDANTE: Definicao[] = [
  { nome: "Turmas (faculdade)", colunas: ["Disciplina", "Turma", "Período", "Situação", "Média final"],
    sql: `select d.nome, t.codigo, p.codigo, m.situacao, m.media_final::float8
          from inst.matricula m join inst.turma t on t.id = m.turma_id join inst.disciplina d on d.id = t.disciplina_id
          join inst.periodo_letivo p on p.id = t.periodo_id where m.aluno_id = app.aluno_atual() order by p.inicio, d.nome` },
  { nome: "Notas (faculdade)", colunas: ["Disciplina", "Avaliação", "Nota", "Lançada em"],
    sql: `select d.nome, a.titulo, n.valor::float8, n.lancada_em
          from inst.nota n join inst.matricula m on m.id = n.matricula_id join inst.avaliacao a on a.id = n.avaliacao_id
          join inst.turma t on t.id = a.turma_id join inst.disciplina d on d.id = t.disciplina_id
          where m.aluno_id = app.aluno_atual() order by a.data, d.nome` },
  { nome: "Faltas (faculdade)", colunas: ["Disciplina", "Data", "Aulas", "Justificada"],
    sql: `select d.nome, to_char(f.data, 'DD/MM/YYYY'), f.quantidade, f.justificada
          from inst.falta f join inst.matricula m on m.id = f.matricula_id join inst.turma t on t.id = m.turma_id
          join inst.disciplina d on d.id = t.disciplina_id where m.aluno_id = app.aluno_atual() order by f.data` },
  { nome: "Horas compl. (faculdade)", colunas: ["Categoria", "Atividade", "Horas", "Data"],
    sql: `select c.nome, a.descricao, a.horas::float8, to_char(a.data, 'DD/MM/YYYY')
          from inst.atividade_complementar a join inst.categoria_atividade c on c.id = a.categoria_id
          where a.aluno_id = app.aluno_atual() order by a.data` },
  { nome: "Tarefas", colunas: ["Título", "Disciplina", "Prazo", "Prioridade", "Concluída", "Criada em"],
    sql: `select ta.titulo, coalesce(d.nome, ta.disciplina_texto), to_char(ta.prazo, 'DD/MM/YYYY'), ta.prioridade, ta.concluida, ta.criada_em
          from tarefa ta left join inst.turma t on t.id = ta.turma_id left join inst.disciplina d on d.id = t.disciplina_id
          where ta.usuario_id = app.usuario_atual() order by ta.criada_em` },
  { nome: "Sessões de estudo", colunas: ["Início", "Minutos", "Origem", "Disciplina"],
    sql: `select s.inicio, s.duracao_min, s.origem, d.nome
          from sessao_estudo s left join inst.turma t on t.id = s.turma_id left join inst.disciplina d on d.id = t.disciplina_id
          where s.usuario_id = app.usuario_atual() order by s.inicio` },
  { nome: "Perguntas ao assistente", colunas: ["Canal", "Pergunta", "Resposta", "Data"],
    sql: `select canal, pergunta, resposta, criada_em from interacao_assistente where usuario_id = app.usuario_atual() order by criada_em` },
  { nome: "Risco (estimativas)", colunas: ["Disciplina", "Variante", "Probabilidade estimada", "Nível", "Calculada em"],
    sql: `select d.nome, pr.variante, pr.probabilidade::float8, pr.nivel, pr.calculada_em
          from predicao_risco pr join inst.matricula m on m.id = pr.matricula_id join inst.turma t on t.id = m.turma_id
          join inst.disciplina d on d.id = t.disciplina_id where pr.usuario_id = app.usuario_atual() order by pr.calculada_em` },
];

const PROFESSOR: Definicao[] = [
  { nome: "Turmas lecionadas (faculdade)", colunas: ["Disciplina", "Turma", "Período"],
    sql: `select d.nome, t.codigo, p.codigo from inst.turma t join inst.disciplina d on d.id = t.disciplina_id
          join inst.periodo_letivo p on p.id = t.periodo_id where t.id in (select app.turmas_lecionadas()) order by p.inicio, d.nome` },
  { nome: "Avisos publicados", colunas: ["Título", "Turma", "Tipo", "Publicado em"],
    sql: `select a.titulo, d.sigla || ' ' || t.codigo, a.tipo, a.publicado_em
          from aviso a join inst.turma t on t.id = a.turma_id join inst.disciplina d on d.id = t.disciplina_id
          where a.autor_id = app.usuario_atual() order by a.publicado_em` },
  { nome: "Materiais publicados", colunas: ["Título", "Turma", "Arquivo", "Publicado em"],
    sql: `select m.titulo, d.sigla || ' ' || t.codigo, m.arquivo_nome, m.publicado_em
          from material m join inst.turma t on t.id = m.turma_id join inst.disciplina d on d.id = t.disciplina_id
          where m.autor_id = app.usuario_atual() order by m.publicado_em` },
  { nome: "Pedidos de reserva", colunas: ["Espaço", "Início", "Fim", "Motivo", "Enviado em"],
    sql: `select e.nome, s.inicio, s.fim, s.motivo, s.criada_em from solicitacao_reserva s join inst.espaco e on e.id = s.espaco_id
          where s.solicitante_id = app.usuario_atual() order by s.inicio` },
];

const ADMINISTRADOR: Definicao[] = [
  { nome: "Ações registradas", colunas: ["Quando", "Ação", "Tabela", "Registro"],
    sql: `select criado_em, acao, entidade, entidade_id from log_auditoria where usuario_id = app.usuario_atual() order by criado_em` },
];

export async function planilhaDosDados(q: Consulta, papel: Papel): Promise<{ nome: string; arquivo: Buffer }> {
  const perfil = (await q.query<any>(`
    select app.nome_usuario(u.id) as nome, u.email, u.papel, a.ra, c.nome as curso, a.semestre_atual, d.registro, u.criado_em
    from usuario u left join inst.aluno a on a.id = u.aluno_id left join inst.curso c on c.id = a.curso_id
    left join inst.docente d on d.id = u.docente_id where u.id = app.usuario_atual()`)).rows[0];
  const abas: Aba[] = [
    {
      nome: "Sobre esta exportação",
      colunas: ["Item", "Valor"],
      linhas: [
        ["Exportado em", new Date()],
        ["Nome", perfil?.nome], ["E-mail", perfil?.email], ["Perfil", perfil?.papel],
        ...(perfil?.ra ? [["RA", perfil.ra], ["Curso", perfil.curso], ["Semestre", perfil.semestre_atual]] as Celula[][] : []),
        ...(perfil?.registro ? [["Registro docente", perfil.registro]] as Celula[][] : []),
        ["Conta no Acadly desde", perfil?.criado_em],
        ["Observação", "Abas com \"(faculdade)\" são cópias do cadastro da faculdade. Para corrigir esses dados, procure a Secretaria Acadêmica."],
      ],
    },
  ];
  const definicoes = [...(papel === "estudante" ? ESTUDANTE : papel === "professor" ? PROFESSOR : ADMINISTRADOR), ...COMUNS];
  for (const d of definicoes) abas.push({ nome: d.nome, colunas: d.colunas, linhas: await linhas(q, d.sql) });
  return { nome: "acadly-meus-dados.xlsx", arquivo: gerarXlsx(abas) };
}
