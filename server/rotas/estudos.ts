// Materiais dos professores (busca e geração de resumo, pontos de prova e
// flashcards a partir dos trechos) e o assistente acadêmico.
import type { Rotas } from "./comum";
import { emNomeDoUsuario, exigirPapel, limitePorUsuario, todos } from "./comum";
import { falha, opcao, texto } from "../util";
import { PADRAO_TERMO, responder, termos } from "../assistente";

const primeiraFrase = (x: string) => x.split(". ")[0].replace(/\.$/, "") + ".";
const professorCurto = (nome: string | null) => (nome ?? "").split(" ").slice(0, 2).join(" ");
const citacao = (aula: string, numero: number, professor: string | null) =>
  `${aula.split(" · ")[0]} · slide ${numero} · Prof. ${professorCurto(professor)}`;

export const rotasEstudos: Rotas = (r, { banco }) => {
  r.get("/materiais", emNomeDoUsuario(banco, (q) => todos(q, `
    select m.id, m.turma_id, d.nome as disciplina, d.sigla, m.titulo, m.arquivo_nome, m.publicado_em,
           app.nome_usuario(m.autor_id) as professor, (m.publicado_em > now() - interval '3 days') as novo,
           coalesce((select json_agg(json_build_object('numero', tr.numero, 'titulo', tr.titulo, 'texto', tr.texto,
                                                       'ponto_prova', tr.ponto_prova, 'pergunta', tr.pergunta, 'resposta', tr.resposta)
                                     order by tr.numero)
                     from trecho_material tr where tr.material_id = m.id), '[]'::json) as trechos
    from material m join turma t on t.id = m.turma_id join disciplina d on d.id = t.disciplina_id
    where t.periodo_id = app.periodo_atual() and m.status = 'pronto'
    order by d.nome, m.publicado_em desc`)));

  // Busca sem acento nos trechos de todos os materiais visíveis.
  r.get("/materiais/busca", emNomeDoUsuario(banco, async (q, req) => {
    const busca = typeof req.query.q === "string" ? req.query.q.slice(0, 200) : "";
    const palavras = termos(busca).slice(0, 8);
    if (!palavras.length) return { termos: [], resultados: [] };
    const linhas = await todos(q, `
      select tr.numero, tr.titulo, tr.texto, tr.ponto_prova, m.id as material_id, m.titulo as aula,
             d.sigla, app.nome_usuario(m.autor_id) as professor,
             ((select count(*) from unnest($1::text[]) w where unaccent(lower(tr.titulo || ' ' || tr.texto)) ~ ${PADRAO_TERMO})
              + 2 * (select count(*) from unnest($1::text[]) w where unaccent(lower(tr.titulo)) ~ ${PADRAO_TERMO}))::int as pontos
      from trecho_material tr join material m on m.id = tr.material_id
      join turma t on t.id = m.turma_id join disciplina d on d.id = t.disciplina_id
      where t.periodo_id = app.periodo_atual()
      order by pontos desc, m.publicado_em desc limit 8`, [palavras]);
    return {
      termos: palavras,
      resultados: linhas.filter((l) => l.pontos > 0).map((l) => ({ ...l, citacao: citacao(l.aula, l.numero, l.professor) })),
    };
  }));

  // Monta resumo, pontos de prova ou flashcards a partir dos trechos escolhidos, sempre com a fonte.
  r.post("/materiais/gerar", emNomeDoUsuario(banco, async (q, req) => {
    const ids = Array.isArray(req.body?.materiais) ? req.body.materiais.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 20) : [];
    if (!ids.length) falha(400, "Escolha ao menos um material.");
    const formato = opcao(req.body?.formato, "O formato", ["resumo", "prova", "cards"] as const);
    const trechos = await todos(q, `
      select tr.numero, tr.titulo, tr.texto, tr.ponto_prova, tr.pergunta, tr.resposta, m.id as material_id,
             m.titulo as aula, app.nome_usuario(m.autor_id) as professor
      from trecho_material tr join material m on m.id = tr.material_id
      where m.id = any($1::int[])
      order by m.publicado_em, tr.numero`, [ids]);
    if (!trechos.length) falha(404, "Esses materiais não estão disponíveis para você.");
    const escolhidos = formato === "prova" ? trechos.filter((t) => t.ponto_prova)
      : formato === "cards" ? trechos.filter((t) => t.pergunta && t.resposta) : trechos;
    const titulo = formato === "prova" ? "Pontos mais cobrados" : formato === "cards" ? "Flashcards" : "Resumo dos slides";
    const arquivos = new Set(trechos.map((t) => t.material_id)).size;
    return {
      titulo,
      formato,
      meta: `${trechos.length} trechos · ${arquivos} arquivo${arquivos > 1 ? "s" : ""}`,
      itens: escolhidos.map((t) => ({
        texto: formato === "cards" ? `P: ${t.pergunta}  →  R: ${t.resposta}`
          : formato === "prova" ? `${t.titulo} — ${primeiraFrase(t.texto)}` : `${t.titulo}: ${primeiraFrase(t.texto)}`,
        cite: citacao(t.aula, t.numero, t.professor),
        q: t.pergunta ?? undefined,
        a: t.resposta ?? undefined,
      })),
    };
  }));

  // Assistente: responde com os dados do próprio estudante, avisos, base de
  // conhecimento e materiais; registra a pergunta e as fontes usadas.
  r.post("/assistente", exigirPapel("estudante"), limitePorUsuario(20, 60_000), emNomeDoUsuario(banco, async (q, req) => {
    const pergunta = texto(req.body?.pergunta, "a pergunta", 500);
    const canal = req.body?.canal === "dashboard" ? "dashboard" : "chatbot";
    const resposta = await responder(q, pergunta);
    await q.query(`
      insert into interacao_ia (usuario_id, canal, pergunta, resposta, fontes, turma_id)
      values (app.usuario_atual(), $1, $2, $3, $4, $5)`,
      [canal, pergunta, resposta.resposta, JSON.stringify(resposta.fontes), resposta.turma_id]);
    return resposta;
  }));

  r.get("/assistente/historico", exigirPapel("estudante"), emNomeDoUsuario(banco, async (q) =>
    (await todos(q, `select pergunta, resposta, fontes, criada_em from interacao_ia
                     where usuario_id = app.usuario_atual() and canal = 'chatbot'
                     order by criada_em desc limit 10`)).reverse()));
};
