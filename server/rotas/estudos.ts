// Materiais dos professores (download do arquivo, busca e montagem de resumo,
// pontos de prova e flashcards a partir dos trechos) e o assistente acadêmico.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, idDaUrl, limitePorUsuario, todos, um } from "./comum";
import { falha, opcao, texto } from "../util";
import { normalizar, PADRAO_TERMO, responder, rotuloTrecho, termos } from "../assistente";
import { MIME, type TipoArquivo } from "../extracao";

const primeiraFrase = (x: string) => {
  const frase = (/^[\s\S]*?[.!?](\s|$)/.exec(x)?.[0] ?? x).trim();
  return frase.length > 260 ? `${frase.slice(0, 257).replace(/\s+\S*$/, "")}…` : /[.!?…]$/.test(frase) ? frase : `${frase}.`;
};
const professorCurto = (nome: string | null) => (nome ?? "").split(" ").slice(0, 2).join(" ");
const citacao = (aula: string, tipo: string | null, numero: number, professor: string | null) =>
  `${aula.split(" · ")[0]} · ${rotuloTrecho(tipo, numero)}${professor ? ` · Prof. ${professorCurto(professor)}` : ""}`;

/** Pedaço do texto (cerca de 320 letras) em volta da primeira palavra buscada. */
function trechoComTermo(texto: string, palavras: string[], tamanho = 320) {
  if (texto.length <= tamanho) return texto;
  const base = normalizar(texto);
  const posicoes = palavras.map((p) => base.indexOf(p)).filter((i) => i >= 0);
  const achou = posicoes.length ? Math.min(...posicoes) : 0;
  let inicio = Math.max(0, Math.min(achou - 100, texto.length - tamanho));
  if (inicio > 0) inicio = texto.indexOf(" ", inicio) + 1 || inicio;
  let fim = Math.min(texto.length, inicio + tamanho);
  if (fim < texto.length) fim = texto.lastIndexOf(" ", fim) > inicio ? texto.lastIndexOf(" ", fim) : fim;
  return `${inicio > 0 ? "…" : ""}${texto.slice(inicio, fim).trim()}${fim < texto.length ? "…" : ""}`;
}

/** Nome de arquivo seguro para o cabeçalho de download. */
export function cabecalhoDownload(nome: string, tipo: TipoArquivo) {
  const base = nome.replace(/\.[a-z0-9]+$/i, "").replace(/[^\p{L}\p{N} ._()-]+/gu, "_").slice(0, 80).trim() || "material";
  const completo = `${base}.${tipo}`;
  const ascii = completo.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "_") || `material.${tipo}`;
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(completo)}`;
}

export const rotasEstudos: Rotas = (r, { banco }) => {
  r.get("/materiais", emNomeDoUsuario(banco, (q) => todos(q, `
    select m.id, m.turma_id, d.nome as disciplina, d.sigla, m.titulo, m.arquivo_nome, m.arquivo_tipo, m.arquivo_tamanho,
           m.publicado_em, app.nome_usuario(m.autor_id) as professor, (m.publicado_em > now() - interval '3 days') as novo,
           exists (select 1 from arquivo_material a where a.material_id = m.id) as tem_arquivo,
           coalesce((select json_agg(json_build_object('numero', tr.numero, 'titulo', tr.titulo, 'texto', tr.texto,
                                                       'ponto_prova', tr.ponto_prova, 'pergunta', tr.pergunta, 'resposta', tr.resposta)
                                     order by tr.numero)
                     from trecho_material tr where tr.material_id = m.id), '[]'::json) as trechos
    from material m join inst.turma t on t.id = m.turma_id join inst.disciplina d on d.id = t.disciplina_id
    where t.periodo_id = app.periodo_atual()
    order by d.nome, m.publicado_em desc`)));

  // Download do arquivo original (só para quem é da turma, pela RLS).
  r.get("/materiais/:id/arquivo", async (req, res) => {
    const id = idDaUrl(req);
    const arq = await banco.comoUsuario(req.usuario!.id, (q) => um(q, `
      select m.arquivo_nome, m.arquivo_tipo, encode(a.conteudo, 'base64') as conteudo
      from material m join arquivo_material a on a.material_id = m.id where m.id = $1`, [id]));
    achou(arq, "Arquivo não encontrado.");
    const tipo = (arq.arquivo_tipo ?? "pdf") as TipoArquivo;
    res.setHeader("Content-Type", MIME[tipo]);
    res.setHeader("Content-Disposition", cabecalhoDownload(arq.arquivo_nome ?? "material", tipo));
    res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(arq.conteudo, "base64"));
  });

  // Busca sem acento nos trechos de todos os materiais visíveis.
  r.get("/materiais/busca", emNomeDoUsuario(banco, async (q, req) => {
    const busca = typeof req.query.q === "string" ? req.query.q.slice(0, 200) : "";
    const palavras = termos(busca).slice(0, 8);
    if (!palavras.length) return { termos: [], resultados: [] };
    const linhas = await todos(q, `
      select tr.numero, tr.titulo, tr.texto, tr.ponto_prova, m.id as material_id, m.titulo as aula, m.arquivo_tipo,
             d.sigla, app.nome_usuario(m.autor_id) as professor,
             ((select count(*) from unnest($1::text[]) w where unaccent(lower(tr.titulo || ' ' || tr.texto)) ~ ${PADRAO_TERMO})
              + 2 * (select count(*) from unnest($1::text[]) w where unaccent(lower(tr.titulo)) ~ ${PADRAO_TERMO}))::int as pontos
      from trecho_material tr join material m on m.id = tr.material_id
      join inst.turma t on t.id = m.turma_id join inst.disciplina d on d.id = t.disciplina_id
      where t.periodo_id = app.periodo_atual()
      order by pontos desc, m.publicado_em desc limit 8`, [palavras]);
    return {
      termos: palavras,
      resultados: linhas.filter((l) => l.pontos > 0).map((l) => ({
        ...l, texto: trechoComTermo(l.texto, palavras), citacao: citacao(l.aula, l.arquivo_tipo, l.numero, l.professor),
      })),
    };
  }));

  // Monta resumo, pontos de prova ou flashcards a partir dos trechos escolhidos, sempre com a fonte.
  // É montagem por regra (primeira frase de cada trecho), não texto gerado por IA.
  r.post("/materiais/gerar", emNomeDoUsuario(banco, async (q, req) => {
    const ids = Array.isArray(req.body?.materiais) ? req.body.materiais.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 20) : [];
    if (!ids.length) falha(400, "Escolha ao menos um material.");
    const formato = opcao(req.body?.formato, "O formato", ["resumo", "prova", "cards"] as const);
    const trechos = await todos(q, `
      select tr.numero, tr.titulo, tr.texto, tr.ponto_prova, tr.pergunta, tr.resposta, m.id as material_id,
             m.titulo as aula, m.arquivo_tipo, app.nome_usuario(m.autor_id) as professor
      from trecho_material tr join material m on m.id = tr.material_id
      where m.id = any($1::int[])
      order by m.publicado_em, tr.numero`, [ids]);
    if (!trechos.length) falha(404, "Esses materiais não estão disponíveis para você ou não têm texto pesquisável.");
    const escolhidos = formato === "prova" ? trechos.filter((t) => t.ponto_prova)
      : formato === "cards" ? trechos.filter((t) => t.pergunta && t.resposta) : trechos;
    const titulo = formato === "prova" ? "Pontos mais cobrados" : formato === "cards" ? "Flashcards" : "Resumo dos materiais";
    const arquivos = new Set(trechos.map((t) => t.material_id)).size;
    return {
      titulo,
      formato,
      meta: `${trechos.length} trechos · ${arquivos} arquivo${arquivos > 1 ? "s" : ""}`,
      aviso: escolhidos.length ? null
        : formato === "prova" ? "O professor não marcou pontos de prova nesses materiais. Use o resumo."
        : "Esses materiais não têm trechos com título e explicação para virar flashcard. Use o resumo.",
      itens: escolhidos.map((t) => ({
        texto: formato === "cards" ? `P: ${t.pergunta}  →  R: ${t.resposta}`
          : formato === "prova" ? `${t.titulo} — ${primeiraFrase(t.texto)}` : `${t.titulo}: ${primeiraFrase(t.texto)}`,
        cite: citacao(t.aula, t.arquivo_tipo, t.numero, t.professor),
        q: t.pergunta ?? undefined,
        a: t.resposta ?? undefined,
      })),
    };
  }));

  // Assistente (regras + busca): responde com os dados do próprio estudante,
  // avisos, base de conhecimento e materiais; registra a pergunta e as fontes.
  r.post("/assistente", exigirPapel("estudante"), limitePorUsuario(20, 60_000), emNomeDoUsuario(banco, async (q, req) => {
    const pergunta = texto(req.body?.pergunta, "a pergunta", 500);
    const canal = req.body?.canal === "dashboard" ? "dashboard" : "chatbot";
    const resposta = await responder(q, pergunta);
    await q.query(`
      insert into interacao_assistente (usuario_id, canal, pergunta, resposta, fontes, turma_id)
      values (app.usuario_atual(), $1, $2, $3, $4, $5)`,
      [canal, pergunta, resposta.resposta, JSON.stringify(resposta.fontes), resposta.turma_id]);
    return resposta;
  }));

  r.get("/assistente/historico", exigirPapel("estudante"), emNomeDoUsuario(banco, async (q) =>
    (await todos(q, `select pergunta, resposta, fontes, criada_em from interacao_assistente
                     where usuario_id = app.usuario_atual() and canal = 'chatbot'
                     order by criada_em desc limit 10`)).reverse()));
};
