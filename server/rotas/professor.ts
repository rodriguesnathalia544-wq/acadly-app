// Área do professor: turmas que leciona no cadastro da faculdade, números
// agregados da turma (nunca dados individuais) e materiais enviados como
// arquivo (PDF, PowerPoint ou Word). Avisos ficam em rotas/organizacao.ts.
// O professor não lança notas, faltas nem avaliações pelo Acadly: isso é da faculdade.
import crypto from "node:crypto";
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, idDaUrl, limitePorUsuario, todos, um } from "./comum";
import { falha, inteiro, texto } from "../util";
import { TAMANHO_MAXIMO, extrairTrechos, identificarArquivo } from "../extracao";

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export const rotasProfessor: Rotas = (r, { banco }) => {
  r.get("/professor/turmas", exigirPapel("professor"), emNomeDoUsuario(banco, async (q) => {
    const turmas = await todos(q, `
      select t.id, d.nome as disciplina, d.sigla, t.codigo, t.turno, p.codigo as periodo,
             coalesce((select json_agg(json_build_object('dia', h.dia_semana, 'inicio', to_char(h.inicio, 'HH24:MI'),
                                                         'fim', to_char(h.fim, 'HH24:MI'), 'sala', h.sala)
                                       order by h.dia_semana)
                       from inst.horario_aula h where h.turma_id = t.id), '[]'::json) as horarios,
             (select count(*) from material mt where mt.turma_id = t.id)::int as materiais,
             (select count(*) from aviso av where av.turma_id = t.id)::int as avisos
      from inst.turma t join inst.disciplina d on d.id = t.disciplina_id join inst.periodo_letivo p on p.id = t.periodo_id
      where t.id in (select app.turmas_lecionadas()) and t.periodo_id = app.periodo_atual()
      order by d.nome`);
    for (const t of turmas) t.agregados = (await um(q, "select app.agregados_turma($1) as a", [t.id]))?.a ?? null;
    return { turmas };
  }));

  r.get("/professor/turmas/:id/agregados", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) =>
    (await um(q, "select app.agregados_turma($1) as a", [idDaUrl(req)]))?.a));

  // ── Materiais ─────────────────────────────────────────────────────────────
  r.get("/professor/materiais", exigirPapel("professor"), emNomeDoUsuario(banco, (q) => todos(q, `
    select m.id, m.titulo, m.arquivo_nome, m.arquivo_tipo, m.arquivo_tamanho, m.publicado_em, m.turma_id, d.sigla,
           d.nome as disciplina, exists (select 1 from arquivo_material a where a.material_id = m.id) as tem_arquivo,
           (select count(*) from trecho_material tr where tr.material_id = m.id)::int as trechos
    from material m join inst.turma t on t.id = m.turma_id join inst.disciplina d on d.id = t.disciplina_id
    where m.autor_id = app.usuario_atual()
    order by m.publicado_em desc`)));

  // Envio do arquivo (JSON com o conteúdo em base64; o limite de tamanho desta
  // rota é maior, veja server/app.ts). O servidor confere o vínculo docente, a
  // extensão, o tipo, a assinatura e o tamanho antes de gravar.
  r.post("/professor/materiais", exigirPapel("professor"),
    limitePorUsuario(10, 60_000, "Muitos envios seguidos. Espere um minuto e tente de novo."),
    async (req, res) => {
      const b = req.body ?? {};
      const turma = inteiro(b.turma_id, "Turma", 1);
      const titulo = texto(b.titulo, "o título do material", 120);
      const arquivo = b.arquivo ?? {};
      const nome = texto(arquivo.nome, "o nome do arquivo", 200);
      const mime = typeof arquivo.tipo === "string" ? arquivo.tipo.slice(0, 200) : "";
      const conteudo = typeof arquivo.conteudo === "string" ? arquivo.conteudo.replace(/^data:[^,]*;base64,/, "") : "";
      if (!conteudo) falha(400, "Escolha o arquivo do material.");
      if (conteudo.length > Math.ceil(TAMANHO_MAXIMO / 3) * 4 + 8) falha(413, "O arquivo passa de 10 MB.");
      if (!BASE64.test(conteudo)) falha(400, "O arquivo chegou corrompido. Tente enviar de novo.");

      const usuario = req.usuario!.id;
      const leciona = await banco.comoUsuario(usuario, (q) => um(q, "select app.pode_ensinar($1) as ok", [turma]));
      if (!leciona?.ok) falha(403, "Você só envia materiais para as turmas em que é o professor no cadastro da faculdade.");

      const bytes = Buffer.from(conteudo, "base64");
      const tipo = identificarArquivo(nome, mime, bytes);
      const trechos = await extrairTrechos(tipo, bytes);
      const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");

      // A política de RLS confere de novo que quem grava é o professor da turma.
      const id = await banco.comoUsuario(usuario, async (q) => {
        const material = await um(q, `
          insert into material (turma_id, autor_id, titulo, arquivo_nome, arquivo_tipo, arquivo_tamanho)
          values ($1, app.usuario_atual(), $2, $3, $4, $5) returning id`,
          [turma, titulo, nome.replace(/[\\/]/g, "_").slice(0, 200), tipo, bytes.length]);
        await q.query("insert into arquivo_material (material_id, conteudo, sha256) values ($1, decode($2, 'base64'), $3)",
          [material!.id, bytes.toString("base64"), sha256]);
        for (const t of trechos) {
          await q.query(`
            insert into trecho_material (material_id, numero, titulo, texto, ponto_prova, pergunta, resposta)
            values ($1, $2, $3, $4, false, $5, $6)`, [material!.id, t.numero, t.titulo, t.texto, t.pergunta, t.resposta]);
        }
        await q.query(`
          insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem)
          values ($1, app.usuario_atual(), $2, $3, 'info', 'Professor')`,
          [turma, `Material publicado: ${titulo}`.slice(0, 120),
           trechos.length
             ? "O arquivo já está em Meu Dashboard → Slides & resumos, com busca no conteúdo."
             : "O arquivo já está em Meu Dashboard → Slides & resumos, para baixar."]);
        return material!.id as number;
      });
      res.json({
        ok: true, id, tipo, tamanho: bytes.length, trechos: trechos.length,
        aviso: trechos.length ? null : "Não encontramos texto no arquivo (pode ser escaneado). Os estudantes conseguem baixar, mas a busca e o resumo não vão achar o conteúdo.",
      });
    });

  r.delete("/professor/materiais/:id", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from material where id = $1 and autor_id = app.usuario_atual() returning id", [idDaUrl(req)]),
      "Material não encontrado entre os seus.");
    return { ok: true };
  }));
};
