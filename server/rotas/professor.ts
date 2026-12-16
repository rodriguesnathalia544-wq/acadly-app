// Área do professor: turmas que leciona, dados agregados da turma (nunca
// individuais), publicação de materiais e de avaliações. Avaliações também
// podem ser publicadas pelo representante da turma.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, idDaUrl, todos, um } from "./comum";
import { booleano, data, falha, inteiro, numero, opcao, texto, textoOpcional } from "../util";

const fmtData = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export const rotasProfessor: Rotas = (r, { banco }) => {
  r.get("/professor/turmas", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) => {
    const validado = req.usuario!.professor_validado;
    const turmas = await todos(q, `
      select t.id, d.nome as disciplina, d.sigla, t.codigo, t.codigo_convite, p.codigo as periodo,
             coalesce((select json_agg(json_build_object('dia', h.dia_semana, 'inicio', to_char(h.inicio, 'HH24:MI'),
                                                         'fim', to_char(h.fim, 'HH24:MI'), 'sala', h.sala)
                                       order by h.dia_semana)
                       from horario_aula h where h.turma_id = t.id), '[]'::json) as horarios,
             (select count(*) from material mt where mt.turma_id = t.id)::int as materiais,
             (select count(*) from avaliacao a where a.turma_id = t.id)::int as avaliacoes
      from turma t join disciplina d on d.id = t.disciplina_id join periodo_letivo p on p.id = t.periodo_id
      where t.professor_id = app.usuario_atual() and t.periodo_id = app.periodo_atual()
      order by d.nome`);
    if (validado) {
      for (const t of turmas) t.agregados = (await um(q, "select app.agregados_turma($1) as a", [t.id]))?.a ?? null;
    }
    return { validado, turmas };
  }));

  r.get("/professor/turmas/:id/agregados", exigirPapel("professor", "administrador"), emNomeDoUsuario(banco, async (q, req) =>
    (await um(q, "select app.agregados_turma($1) as a", [idDaUrl(req)]))?.a));

  // ── Materiais ─────────────────────────────────────────────────────────────
  r.get("/professor/materiais", exigirPapel("professor", "administrador"), emNomeDoUsuario(banco, (q) => todos(q, `
    select m.id, m.titulo, m.arquivo_nome, m.publicado_em, m.turma_id, d.sigla, d.nome as disciplina,
           (select count(*) from trecho_material tr where tr.material_id = m.id)::int as trechos
    from material m join turma t on t.id = m.turma_id join disciplina d on d.id = t.disciplina_id
    where m.autor_id = app.usuario_atual()
    order by m.publicado_em desc`)));

  r.post("/professor/materiais", exigirPapel("professor", "administrador"), emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiro(b.turma_id, "Turma", 1);
    const titulo = texto(b.titulo, "o título da aula", 120);
    const lista = Array.isArray(b.trechos) ? b.trechos : [];
    if (!lista.length || lista.length > 60) falha(400, "Inclua de 1 a 60 trechos (um por slide ou página).");
    const numeros = new Set<number>();
    const trechos = lista.map((t: any, i: number) => {
      const n = inteiro(t?.numero ?? i + 1, `Número do trecho ${i + 1}`, 1, 999);
      if (numeros.has(n)) falha(400, `O slide ${n} aparece duas vezes.`);
      numeros.add(n);
      const pergunta = textoOpcional(t?.pergunta, `Pergunta do slide ${n}`, 300);
      const resposta = textoOpcional(t?.resposta, `Resposta do slide ${n}`, 300);
      if (!!pergunta !== !!resposta) falha(400, `No slide ${n}, preencha pergunta e resposta juntas (ou nenhuma).`);
      return { n, titulo: texto(t?.titulo, `o título do slide ${n}`, 120), texto: texto(t?.texto, `o texto do slide ${n}`, 1500),
        prova: booleano(t?.ponto_prova), pergunta, resposta };
    });
    // A política de RLS só deixa inserir quem é o professor validado da turma.
    const material = await um(q, `
      insert into material (turma_id, autor_id, titulo, arquivo_nome) values ($1, app.usuario_atual(), $2, $3)
      returning id`, [turma, titulo, textoOpcional(b.arquivo_nome, "O nome do arquivo", 120)]);
    for (const t of trechos) {
      await q.query(`
        insert into trecho_material (material_id, numero, titulo, texto, ponto_prova, pergunta, resposta)
        values ($1, $2, $3, $4, $5, $6, $7)`, [material!.id, t.n, t.titulo, t.texto, t.prova, t.pergunta, t.resposta]);
    }
    await q.query(`
      insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem)
      values ($1, app.usuario_atual(), $2, $3, 'info', 'Professor')`,
      [turma, `Material publicado: ${titulo}`.slice(0, 120),
       `Os slides já estão em Meu Dashboard → Slides & resumos, com busca${trechos.some((t: any) => t.pergunta) ? " e flashcards" : ""}.`]);
    return { ok: true, id: material!.id, trechos: trechos.length };
  }));

  r.delete("/professor/materiais/:id", exigirPapel("professor", "administrador"), emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from material where id = $1 returning id", [idDaUrl(req)]), "Material não encontrado.");
    return { ok: true };
  }));

  // ── Avaliações (professor validado ou representante da turma) ─────────────
  r.post("/avaliacoes", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiro(b.turma_id, "Turma", 1);
    const titulo = texto(b.titulo, "o nome da avaliação (ex.: P2)", 40);
    const tipo = opcao(b.tipo ?? "prova", "O tipo", ["prova", "trabalho", "atividade"] as const);
    const dia = data(b.data, "A data");
    const peso = numero(b.peso ?? 1, "O peso", 0.5, 10);
    const sala = textoOpcional(b.sala, "A sala", 20);
    const existe = await um(q, "select 1 from avaliacao where turma_id = $1 and lower(titulo) = lower($2)", [turma, titulo]);
    if (existe) falha(409, `Já existe uma avaliação "${titulo}" nessa turma.`);
    const nova = await um(q, `
      insert into avaliacao (turma_id, titulo, tipo, data, peso, sala, criado_por)
      values ($1, $2, $3, $4, $5, $6, app.usuario_atual()) returning id`, [turma, titulo, tipo, dia, peso, sala]);
    // Entra na agenda da turma no horário da aula daquele dia (ou às 19h).
    const aula = await um(q, `
      select d.nome as disciplina, to_char(h.inicio, 'HH24:MI') as inicio, to_char(h.fim, 'HH24:MI') as fim, h.sala
      from turma t join disciplina d on d.id = t.disciplina_id
      left join horario_aula h on h.turma_id = t.id and h.dia_semana = extract(isodow from $2::date)
      where t.id = $1 limit 1`, [turma, dia]);
    const local = sala ? `Sala ${sala}` : aula?.sala ? `Sala ${aula.sala}` : null;
    await q.query(`
      insert into evento (titulo, tipo, inicio, fim, local, turma_id, avaliacao_id, criado_por)
      values ($1, $2, ($3::date + $4::time)::timestamptz, ($3::date + $5::time)::timestamptz, $6, $7, $8, app.usuario_atual())`,
      [`${titulo} de ${aula?.disciplina ?? "turma"}`, tipo === "prova" ? "prova" : "entrega", dia,
       aula?.inicio ?? "19:00", aula?.fim ?? "20:40", local, turma, nova!.id]);
    await q.query(`
      insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem)
      values ($1, app.usuario_atual(), $2, $3, 'aviso', $4)`,
      [turma, `${titulo} de ${aula?.disciplina ?? "turma"} marcada para ${fmtData(dia)}`.slice(0, 120),
       `${tipo === "prova" ? "Prova" : tipo === "trabalho" ? "Entrega do trabalho" : "Atividade"} em ${fmtData(dia)}${local ? `, ${local}` : ""}. ` +
       "Depois, registre sua nota em Meu Dashboard para acompanhar sua média.",
       req.usuario!.papel === "professor" ? "Professor" : "Representante"]);
    return { ok: true, id: nova!.id };
  }));
};
