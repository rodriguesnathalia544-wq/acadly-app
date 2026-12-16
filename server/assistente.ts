// Assistente acadêmico: responde com os dados do próprio estudante (consultas no banco),
// com a base de conhecimento mantida pelo administrador e com busca nos materiais
// publicados pelos professores. Cada resposta indica as fontes e fica registrada.
import type { Consulta } from "./banco";

type Fonte = { tipo: "dados" | "base" | "material" | "aviso"; titulo: string; detalhe?: string };
type Resposta = { resposta: string; fontes: Fonte[]; turma_id: number | null };

const PARADAS = new Set(["que", "qual", "quais", "como", "para", "com", "uma", "dos", "das", "por", "sobre", "quando", "onde",
  "meu", "minha", "meus", "minhas", "sao", "significa", "tenho", "esta", "estou", "tem", "isso", "essa", "esse", "voce", "pode"]);

export const normalizar = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Trecho de SQL que testa o termo `w` no começo de uma palavra (prefixo: "integra"
 * acha "integrais"). Termos curtos precisam ser a palavra inteira, para "cor" não
 * achar "corpo". Os termos só têm letras e números (veja `termos`).
 */
export const PADRAO_TERMO = `('\\m' || w || case when length(w) <= 4 then '\\M' else '' end)`;
export const termos = (s: string) => normalizar(s).split(/[^a-z0-9²]+/).filter((w) => w.length > 2 && !PARADAS.has(w));

// Datas sem hora chegam como texto AAAA-MM-DD (sem passar por fuso); instantes, como Date.
const fmtData = (d: string | Date) =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? `${d.slice(8, 10)}/${d.slice(5, 7)}`
    : new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: process.env.APP_FUSO || "America/Sao_Paulo" });
const diasSemana = ["", "segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export async function responder(q: Consulta, pergunta: string): Promise<Resposta> {
  const p = normalizar(pergunta);
  const tem = (...padroes: RegExp[]) => padroes.some((r) => r.test(p));
  const turmaCitada = await disciplinaCitada(q, p);

  // 1) Perguntas sobre os próprios dados
  if (tem(/\b(sala|salas|ensalamento|aula|aulas)\b/) && !tem(/\b(o que|explique|resumo)\b/)) {
    const r = await q.query(
      `select d.nome, h.dia_semana, to_char(h.inicio, 'HH24:MI') as inicio, h.sala,
              (h.dia_semana - extract(isodow from current_date)::int + 7) % 7 as faltam
       from horario_aula h join turma t on t.id = h.turma_id join disciplina d on d.id = t.disciplina_id
       where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_visiveis())
       order by faltam, h.inicio`);
    if (!r.rows.length) return dados("Você ainda não está em nenhuma turma. Entre com o código que o professor passar.");
    const hoje = r.rows.filter((x) => x.faltam === 0);
    const lista = (hoje.length ? hoje : r.rows.filter((x) => x.faltam === r.rows[0].faltam));
    const quando = hoje.length ? "Hoje você tem" : `Sua próxima aula é na ${diasSemana[lista[0].dia_semana]}:`;
    return dados(`${quando}\n` + lista.map((x) => `• ${x.nome} às ${x.inicio} – Sala ${x.sala}`).join("\n"), "Horário das turmas");
  }

  if (tem(/\b(prova|provas|avaliacao|avaliacoes|p1|p2|teste)\b/) && !tem(/\bo que (cai|e)\b/)) {
    const r = await q.query(
      `select a.titulo, d.nome, a.data::text as data, a.sala from avaliacao a
       join turma t on t.id = a.turma_id join disciplina d on d.id = t.disciplina_id
       where a.data >= current_date and t.periodo_id = app.periodo_atual() ${turmaCitada ? "and t.id = $1" : ""}
       order by a.data limit 4`, turmaCitada ? [turmaCitada.id] : []);
    if (!r.rows.length) return dados("Não há provas marcadas a partir de hoje nas suas turmas.");
    return dados("Próximas avaliações:\n" + r.rows.map((x) => `• ${x.titulo} de ${x.nome} – ${fmtData(x.data)}${x.sala ? `, Sala ${x.sala}` : ""}`).join("\n"),
      "Avaliações das turmas", turmaCitada?.id);
  }

  if (tem(/\b(falta|faltas|frequencia|presenca|faltei)\b/) && !tem(/\b(minima|regra|limite de)\b/)) {
    const r = await q.query(
      `select disciplina, faltas, limite_faltas from vw_variaveis_modelo order by faltas desc`);
    if (!r.rows.length) return dados("Ainda não há faltas registradas porque você não está em nenhuma turma.");
    const total = r.rows.reduce((a, x) => a + Number(x.faltas), 0);
    const pior = r.rows[0];
    return dados(`Você tem ${total} faltas registradas neste período.\n` +
      r.rows.map((x) => `• ${x.disciplina}: ${x.faltas}/${x.limite_faltas}`).join("\n") +
      (pior.faltas > 0 ? `\n\nA mais perto do limite é ${pior.disciplina}: restam ${pior.limite_faltas - pior.faltas} faltas.` : ""),
      "Faltas registradas");
  }

  if (tem(/\b(nota|notas|media|medias|desempenho|rendimento)\b/)) {
    const r = await q.query(
      `select d.nome, round(sum(n.valor * a.peso) / sum(a.peso), 1)::float8 as media, count(*) as avaliacoes
       from nota n join avaliacao a on a.id = n.avaliacao_id join turma t on t.id = a.turma_id join disciplina d on d.id = t.disciplina_id
       where n.aluno_id = app.usuario_atual() and t.periodo_id = app.periodo_atual()
       group by d.nome order by media`);
    if (!r.rows.length) return dados("Você ainda não registrou notas neste período. Registre em Meu Dashboard → Notas.");
    const geral = r.rows.reduce((a, x) => a + x.media, 0) / r.rows.length;
    return dados(`Sua média parcial é ${geral.toFixed(1).replace(".", ",")}.\n` +
      r.rows.map((x) => `• ${x.nome}: ${String(x.media).replace(".", ",")}`).join("\n"), "Notas registradas");
  }

  if (tem(/\b(complementar|complementares|extensao)\b/) && !tem(/\b(regra|como registrar|comprovante)\b/)) {
    const r = await q.query(
      `select coalesce(sum(a.horas), 0)::float8 as feitas,
              (select c.horas_complementares_exigidas from usuario u join curso c on c.id = u.curso_id where u.id = app.usuario_atual()) as exigidas
       from atividade_complementar a where a.aluno_id = app.usuario_atual()`);
    const { feitas, exigidas } = r.rows[0];
    if (!exigidas) return dados("Informe seu curso no perfil para eu calcular as horas que faltam.");
    return dados(`Você acumulou ${feitas} h de atividades complementares. Faltam ${Math.max(0, exigidas - feitas)} h das ${exigidas} h exigidas.`,
      "Atividades registradas");
  }

  if (tem(/\b(risco|reprovar|reprovacao|perigo)\b/)) {
    const r = await q.query(
      `select distinct on (pr.matricula_id) d.nome, pr.nivel, pr.probabilidade::float8 as p
       from predicao_risco pr join matricula m on m.id = pr.matricula_id
       join turma t on t.id = m.turma_id join disciplina d on d.id = t.disciplina_id
       where m.aluno_id = app.usuario_atual() and t.periodo_id = app.periodo_atual()
       order by pr.matricula_id, pr.calculada_em desc`);
    if (!r.rows.length) return dados("Abra o Meu Dashboard para o modelo calcular seu risco por disciplina.");
    const ordenado = r.rows.sort((a, b) => b.p - a.p);
    const nivel: Record<string, string> = { baixo: "baixo", medio: "médio", alto: "alto" };
    return dados("Risco estimado pelo modelo (regressão logística):\n" +
      ordenado.map((x) => `• ${x.nome}: ${x.p < 0.005 ? "menos de 1" : Math.round(x.p * 100)}% (${nivel[x.nivel] ?? x.nivel})`).join("\n") +
      "\n\nNo Dashboard você vê o que mais pesa e simula o efeito de estudar mais.", "Modelo de risco");
  }

  if (tem(/\b(tarefa|tarefas|pendente|pendentes|entregar)\b/)) {
    const r = await q.query(`select titulo, prazo::text as prazo from tarefa where not concluida order by prazo nulls last limit 5`);
    if (!r.rows.length) return dados("Você não tem tarefas pendentes. 🎉");
    return dados("Suas tarefas pendentes:\n" + r.rows.map((x) => `• ${x.titulo}${x.prazo ? ` – até ${fmtData(x.prazo)}` : ""}`).join("\n"), "Suas tarefas");
  }

  // 2) Avisos da turma (ex.: "vai ter a jornada hoje?")
  const ts = termos(pergunta);
  if (ts.length) {
    const av = await q.query(
      `select a.titulo, a.mensagem, a.publicado_em, a.origem, d.sigla,
              greatest(similarity(unaccent(lower(a.titulo)), $1), word_similarity($1, unaccent(lower(a.titulo || ' ' || a.mensagem)))) as score
       from aviso a left join turma t on t.id = a.turma_id left join disciplina d on d.id = t.disciplina_id
       where a.publicado_em > now() - interval '30 days'
       order by score desc limit 1`, [ts.join(" ")]);
    const a = av.rows[0];
    if (a && a.score >= 0.45) {
      return {
        resposta: `Sim, há um aviso sobre isso${a.sigla ? ` na turma de ${a.sigla}` : ""} (${fmtData(a.publicado_em)}):\n\n“${a.titulo}”\n${a.mensagem}`,
        fontes: [{ tipo: "aviso", titulo: a.titulo, detalhe: a.origem ?? undefined }],
        turma_id: turmaCitada?.id ?? null,
      };
    }
  }

  // 3) Base de conhecimento institucional (palavra-chave inteira: "oi" não casa com "foi")
  const base = await q.query(
    `select categoria, resposta,
            (select count(*) from unnest(palavras_chave) k where $1 ~ ('\\m' || k || '\\M'))::int as acertos
     from base_conhecimento where ativo order by acertos desc, categoria limit 1`, [p]);
  if (base.rows[0]?.acertos > 0) {
    return { resposta: base.rows[0].resposta, fontes: [{ tipo: "base", titulo: base.rows[0].categoria }], turma_id: null };
  }

  // 4) Busca nos materiais dos professores
  if (ts.length) {
    const r = await q.query(
      `select tr.titulo, tr.texto, tr.numero, m.titulo as aula, app.nome_usuario(m.autor_id) as professor, m.turma_id,
              (select count(*) from unnest($1::text[]) w where unaccent(lower(tr.titulo || ' ' || tr.texto)) ~ ${PADRAO_TERMO})::int
              + 2 * (select count(*) from unnest($1::text[]) w where unaccent(lower(tr.titulo)) ~ ${PADRAO_TERMO})::int as score
       from trecho_material tr join material m on m.id = tr.material_id
       join turma t on t.id = m.turma_id
       where t.periodo_id = app.periodo_atual() ${turmaCitada ? "and t.id = $2" : ""}
       order by score desc limit 2`, turmaCitada ? [ts, turmaCitada.id] : [ts]);
    const hits = r.rows.filter((x) => x.score > 0);
    if (hits.length) {
      return {
        resposta: "Encontrei nos materiais dos professores:\n\n" +
          hits.map((h) => `• ${h.titulo} — ${h.texto}\n   (${h.aula.split(" · ")[0]}, slide ${h.numero}, Prof. ${String(h.professor).split(" ")[0]})`).join("\n\n"),
        fontes: hits.map((h) => ({ tipo: "material" as const, titulo: h.aula, detalhe: `slide ${h.numero}` })),
        turma_id: hits[0].turma_id,
      };
    }
  }

  return {
    resposta: "Não encontrei isso nos seus dados, nos avisos nem nos materiais.\nTente perguntar sobre aulas, provas, faltas, notas, risco, tarefas, horas complementares ou um tema das aulas (ex.: “o que é deadlock?”).",
    fontes: [],
    turma_id: turmaCitada?.id ?? null,
  };

  function dados(texto: string, fonte?: string, turma?: number): Resposta {
    return { resposta: texto, fontes: fonte ? [{ tipo: "dados", titulo: fonte }] : [], turma_id: turma ?? turmaCitada?.id ?? null };
  }
}

async function disciplinaCitada(q: Consulta, p: string): Promise<{ id: number } | null> {
  const r = await q.query<{ id: number; nome: string; sigla: string }>(
    `select t.id, d.nome, d.sigla from turma t join disciplina d on d.id = t.disciplina_id
     where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_visiveis())`);
  // Palavra inteira: a sigla "ES" não pode casar com "complementares".
  const temPalavra = (alvo: string) =>
    new RegExp(`(^|[^a-z0-9])${alvo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(p);
  for (const t of r.rows) {
    const nome = normalizar(t.nome);
    const chave = nome.split(" ")[0];
    if (temPalavra(nome) || (chave.length > 4 && temPalavra(chave)) || temPalavra(normalizar(t.sigla))) return { id: t.id };
  }
  return null;
}
