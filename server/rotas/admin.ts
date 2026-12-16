// Área do administrador (equipe da plataforma): validar professores, ligar
// professor e representante às turmas, manter a base de conhecimento, espaços
// e contatos, atender solicitações LGPD, ler a auditoria e ver o modelo ativo.
import type { RequestHandler } from "express";
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, idDaUrl, todos, um } from "./comum";
import { falha, hora, inteiro, inteiroOpcional, opcao, texto, textoOpcional } from "../util";
import { normalizar } from "../assistente";

const PAPEIS = ["estudante", "professor", "administrador"] as const;
const TIPOS_ESPACO = ["laboratorio", "sala_estudo", "sala_reuniao"] as const;

export const rotasAdmin: Rotas = (r, { banco }) => {
  r.use("/admin", exigirPapel("administrador"));

  r.get("/admin/resumo", emNomeDoUsuario(banco, async (q) => {
    const numeros = await um(q, `
      select (select count(*) from usuario where papel = 'estudante' and ativo)::int as estudantes,
             (select count(*) from usuario where papel = 'professor' and ativo)::int as professores,
             (select count(*) from usuario where papel = 'professor' and not professor_validado and ativo)::int as professores_pendentes,
             (select count(*) from turma where periodo_id = app.periodo_atual())::int as turmas,
             (select count(*) from reserva where status = 'confirmada' and inicio::date = current_date)::int as reservas_hoje,
             (select count(*) from solicitacao_lgpd where status = 'aberta')::int as lgpd_abertas,
             (select count(*) from material)::int as materiais`);
    // Perguntas e risco só como totais: a RLS não deixa o administrador ler os registros de ninguém.
    const totais = (await um(q, "select app.resumo_plataforma() as r"))?.r ?? {};
    const modelo = await um(q, `
      select nome, versao, algoritmo, base_treino, treinado_em, metricas from modelo_preditivo where ativo order by id desc limit 1`);
    return { ...numeros, perguntas_7d: Number(totais.perguntas_7d ?? 0), risco: totais.risco ?? { baixo: 0, medio: 0, alto: 0 }, modelo: modelo ?? null };
  }));

  // ── Usuários ──────────────────────────────────────────────────────────────
  r.get("/admin/usuarios", emNomeDoUsuario(banco, (q, req) => {
    const papel = typeof req.query.papel === "string" && (PAPEIS as readonly string[]).includes(req.query.papel) ? req.query.papel : null;
    const busca = typeof req.query.busca === "string" ? req.query.busca.trim().slice(0, 80) : "";
    return todos(q, `
      select id, nome, email, papel, ra, professor_validado, ativo, criado_em, (auth_id is not null) as tem_login
      from usuario
      where ($1::text is null or papel = $1)
        and ($2 = '' or unaccent(lower(nome)) like '%' || unaccent(lower($2)) || '%' or lower(email) like '%' || lower($2) || '%')
      order by (papel = 'professor' and not professor_validado) desc, papel, nome
      limit 300`, [papel, busca]);
  }));

  // Quem é desativado perde as sessões abertas. As tabelas de login ficam fora
  // do papel acadly_app, então esse passo roda depois da transação do usuário.
  const atualizarUsuario: RequestHandler = async (req, res) => {
    const id = String(req.params.id);
    if (!/^[0-9a-f-]{36}$/i.test(id)) falha(400, "Identificador inválido.");
    const b = req.body ?? {};
    if (id === req.usuario!.id && ((b.papel && b.papel !== "administrador") || b.ativo === false)) {
      falha(400, "Você não pode tirar o próprio acesso de administrador.");
    }
    const resultado = await banco.comoUsuario(req.usuario!.id, async (q) => {
      const campos: string[] = [];
      const valores: unknown[] = [id];
      if (b.papel !== undefined) { valores.push(opcao(b.papel, "O papel", PAPEIS)); campos.push(`papel = $${valores.length}`); }
      if (b.professor_validado !== undefined) { valores.push(b.professor_validado === true); campos.push(`professor_validado = $${valores.length}`); }
      if (b.ativo !== undefined) { valores.push(b.ativo === true); campos.push(`ativo = $${valores.length}`); }
      if (!campos.length) falha(400, "Nada para atualizar.");
      const antes = achou(await um(q, "select papel, professor_validado from usuario where id = $1", [id]), "Usuário não encontrado.");
      const depois = await um(q, `update usuario set ${campos.join(", ")} where id = $1
                                  returning id, auth_id, ativo, papel, professor_validado`, valores);
      if (depois.papel === "professor" && depois.professor_validado && !(antes.papel === "professor" && antes.professor_validado)) {
        await q.query(`insert into notificacao (usuario_id, tipo, titulo, mensagem, origem)
                       values ($1, 'info', 'Perfil de professor validado', $2, 'sistema')`,
          [id, "Agora você publica materiais, avaliações e avisos nas suas turmas e vê os dados agregados delas."]);
      }
      return depois;
    });
    if (resultado.ativo === false && resultado.auth_id) {
      await banco.sistema((q) => q.query("delete from auth_session where user_id = $1", [resultado.auth_id]));
    }
    res.json({ ok: true });
  };
  r.patch("/admin/usuarios/:id", atualizarUsuario);

  // Exclusão da conta (pedido LGPD). Apaga o perfil e, em cascata, os dados da pessoa.
  r.delete("/admin/usuarios/:id", async (req, res) => {
    const id = String(req.params.id);
    if (!/^[0-9a-f-]{36}$/i.test(id)) falha(400, "Identificador inválido.");
    if (id === req.usuario!.id) falha(400, "Você não pode excluir a própria conta por aqui.");
    let authId: string | null = null;
    try {
      authId = await banco.comoUsuario(req.usuario!.id, async (q) => {
        await q.query(`update solicitacao_lgpd set status = 'atendida', resolvida_em = now(), resolvida_por = app.usuario_atual()
                       where usuario_id = $1 and tipo = 'exclusao' and status = 'aberta'`, [id]);
        return achou(await um(q, "delete from usuario where id = $1 returning auth_id", [id]), "Usuário não encontrado.").auth_id;
      });
    } catch (e: any) {
      if (e?.code === "23503") falha(409, "Essa conta publicou avisos, materiais ou turmas. Transfira ou apague esses registros antes.");
      throw e;
    }
    if (authId) await banco.sistema((q) => q.query("delete from auth_user where id = $1", [authId]));
    res.json({ ok: true });
  });

  // ── Turmas: professor responsável e representantes ────────────────────────
  r.get("/admin/turmas", emNomeDoUsuario(banco, (q) => todos(q, `
    select t.id, d.nome as disciplina, d.sigla, t.codigo, t.codigo_convite, t.professor_id,
           app.nome_usuario(t.professor_id) as professor,
           (select count(*) from matricula m where m.turma_id = t.id and m.situacao = 'cursando')::int as alunos,
           coalesce((select json_agg(u.nome order by u.nome) from matricula m join usuario u on u.id = m.aluno_id
                     where m.turma_id = t.id and m.representante), '[]'::json) as representantes
    from turma t join disciplina d on d.id = t.disciplina_id
    where t.periodo_id = app.periodo_atual()
    order by t.codigo, d.nome`)));

  r.patch("/admin/turmas/:id", emNomeDoUsuario(banco, async (q, req) => {
    const professor = req.body?.professor_id ? String(req.body.professor_id) : null;
    if (professor) {
      achou(await um(q, "select id from usuario where id = $1::uuid and papel = 'professor' and ativo", [professor]),
        "Escolha um professor ativo.");
    }
    achou(await um(q, "update turma set professor_id = $2 where id = $1 returning id", [idDaUrl(req), professor]), "Turma não encontrada.");
    return { ok: true };
  }));

  r.get("/admin/turmas/:id/alunos", emNomeDoUsuario(banco, (q, req) => todos(q, `
    select m.id as matricula_id, u.nome, u.ra, m.representante, m.situacao
    from matricula m join usuario u on u.id = m.aluno_id
    where m.turma_id = $1 order by u.nome`, [idDaUrl(req)])));

  r.patch("/admin/matriculas/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "update matricula set representante = $2 where id = $1 returning id",
      [idDaUrl(req), req.body?.representante === true]), "Matrícula não encontrada.");
    return { ok: true };
  }));

  // ── Base de conhecimento do assistente ────────────────────────────────────
  const palavrasChave = (v: unknown) => {
    const lista = (Array.isArray(v) ? v : String(v ?? "").split(","))
      .map((k) => normalizar(String(k)).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim())
      .filter((k) => k.length >= 2).slice(0, 20);
    if (!lista.length) falha(400, "Informe ao menos uma palavra-chave.");
    return [...new Set(lista)];
  };

  r.get("/admin/base", emNomeDoUsuario(banco, (q) => todos(q, `
    select b.id, b.categoria, b.palavras_chave, b.resposta, b.ativo, b.atualizado_em, app.nome_usuario(b.atualizado_por) as atualizado_por
    from base_conhecimento b order by b.categoria`)));

  r.post("/admin/base", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    return um(q, `insert into base_conhecimento (categoria, palavras_chave, resposta, ativo, atualizado_por)
                  values ($1, $2, $3, $4, app.usuario_atual()) returning id`,
      [texto(b.categoria, "a categoria", 60), palavrasChave(b.palavras_chave), texto(b.resposta, "a resposta", 1500), b.ativo !== false]);
  }));

  r.patch("/admin/base/:id", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const atual = achou(await um(q, "select categoria, palavras_chave, resposta, ativo from base_conhecimento where id = $1", [idDaUrl(req)]),
      "Resposta não encontrada.");
    await q.query(`update base_conhecimento set categoria = $2, palavras_chave = $3, resposta = $4, ativo = $5,
                   atualizado_por = app.usuario_atual(), atualizado_em = now() where id = $1`,
      [idDaUrl(req), b.categoria !== undefined ? texto(b.categoria, "a categoria", 60) : atual.categoria,
       b.palavras_chave !== undefined ? palavrasChave(b.palavras_chave) : atual.palavras_chave,
       b.resposta !== undefined ? texto(b.resposta, "a resposta", 1500) : atual.resposta,
       b.ativo !== undefined ? b.ativo === true : atual.ativo]);
    return { ok: true };
  }));

  r.delete("/admin/base/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from base_conhecimento where id = $1 returning id", [idDaUrl(req)]), "Resposta não encontrada.");
    return { ok: true };
  }));

  // ── Espaços ───────────────────────────────────────────────────────────────
  r.get("/admin/espacos", emNomeDoUsuario(banco, (q) => todos(q, `
    select id, nome, tipo, capacidade, bloco, to_char(abre, 'HH24:MI') as abre, to_char(fecha, 'HH24:MI') as fecha, ativo,
           (select count(*) from reserva r where r.espaco_id = e.id and r.status = 'confirmada' and r.fim > now())::int as reservas_futuras
    from espaco e order by nome`)));

  r.post("/admin/espacos", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    return um(q, `insert into espaco (nome, tipo, capacidade, bloco, abre, fecha) values ($1, $2, $3, $4, $5, $6) returning id`,
      [texto(b.nome, "o nome", 80), opcao(b.tipo, "O tipo", TIPOS_ESPACO), inteiro(b.capacidade, "A capacidade", 1, 500),
       textoOpcional(b.bloco, "O bloco", 10), b.abre ? hora(b.abre, "Abertura") : "08:00", b.fecha ? hora(b.fecha, "Fechamento") : "22:00"]);
  }));

  r.patch("/admin/espacos/:id", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const atual = achou(await um(q, `select nome, tipo, capacidade, bloco, to_char(abre, 'HH24:MI') as abre,
                                     to_char(fecha, 'HH24:MI') as fecha, ativo from espaco where id = $1`, [idDaUrl(req)]),
      "Espaço não encontrado.");
    await q.query(`update espaco set nome = $2, tipo = $3, capacidade = $4, bloco = $5, abre = $6, fecha = $7, ativo = $8 where id = $1`,
      [idDaUrl(req), b.nome !== undefined ? texto(b.nome, "o nome", 80) : atual.nome,
       b.tipo !== undefined ? opcao(b.tipo, "O tipo", TIPOS_ESPACO) : atual.tipo,
       b.capacidade !== undefined ? inteiro(b.capacidade, "A capacidade", 1, 500) : atual.capacidade,
       b.bloco !== undefined ? textoOpcional(b.bloco, "O bloco", 10) : atual.bloco,
       b.abre !== undefined ? hora(b.abre, "Abertura") : atual.abre,
       b.fecha !== undefined ? hora(b.fecha, "Fechamento") : atual.fecha,
       b.ativo !== undefined ? b.ativo === true : atual.ativo]);
    return { ok: true };
  }));

  // ── Contatos ──────────────────────────────────────────────────────────────
  r.get("/admin/contatos", emNomeDoUsuario(banco, (q) => todos(q,
    "select id, nome, setor, telefone, ramal, email, horario, ativo from contato_institucional order by setor, nome")));

  const dadosContato = (b: any) => [texto(b.nome, "o nome", 100), texto(b.setor, "o setor", 60),
    textoOpcional(b.telefone, "O telefone", 30), textoOpcional(b.ramal, "O ramal", 10),
    textoOpcional(b.email, "O e-mail", 120), textoOpcional(b.horario, "O horário", 60)];

  r.post("/admin/contatos", emNomeDoUsuario(banco, (q, req) => um(q, `
    insert into contato_institucional (nome, setor, telefone, ramal, email, horario) values ($1, $2, $3, $4, $5, $6) returning id`,
    dadosContato(req.body ?? {}))));

  r.patch("/admin/contatos/:id", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    if (Object.keys(b).length === 1 && b.ativo !== undefined) {
      achou(await um(q, "update contato_institucional set ativo = $2 where id = $1 returning id", [idDaUrl(req), b.ativo === true]),
        "Contato não encontrado.");
      return { ok: true };
    }
    achou(await um(q, `update contato_institucional set nome = $2, setor = $3, telefone = $4, ramal = $5, email = $6, horario = $7
                       where id = $1 returning id`, [idDaUrl(req), ...dadosContato(b)]), "Contato não encontrado.");
    return { ok: true };
  }));

  // ── LGPD ──────────────────────────────────────────────────────────────────
  r.get("/admin/lgpd", emNomeDoUsuario(banco, (q) => todos(q, `
    select s.id, s.usuario_id, u.nome, u.email, s.tipo, s.detalhes, s.status, s.criada_em, s.resolvida_em,
           app.nome_usuario(s.resolvida_por) as resolvida_por
    from solicitacao_lgpd s join usuario u on u.id = s.usuario_id
    order by (s.status = 'aberta') desc, s.criada_em desc limit 100`)));

  r.patch("/admin/lgpd/:id", emNomeDoUsuario(banco, async (q, req) => {
    const status = opcao(req.body?.status, "O status", ["atendida", "recusada"] as const);
    const s = achou(await um(q, `update solicitacao_lgpd set status = $2, resolvida_em = now(), resolvida_por = app.usuario_atual()
                                 where id = $1 and status = 'aberta' returning usuario_id, tipo`, [idDaUrl(req), status]),
      "Solicitação não encontrada ou já resolvida.");
    await q.query(`insert into notificacao (usuario_id, tipo, titulo, mensagem, origem) values ($1, 'info', $2, $3, 'sistema')`,
      [s.usuario_id, `Sua solicitação de ${s.tipo} foi ${status}`,
       status === "atendida" ? "Veja em Perfil e privacidade. Para baixar seus dados, use Exportar meus dados."
         : "Fale com o administrador do Acadly se quiser mais detalhes."]);
    return { ok: true };
  }));

  // ── Auditoria e modelos ───────────────────────────────────────────────────
  r.get("/admin/auditoria", emNomeDoUsuario(banco, (q, req) => todos(q, `
    select l.id, l.criado_em, app.nome_usuario(l.usuario_id) as usuario, l.acao, l.entidade, l.entidade_id, l.detalhes
    from log_auditoria l
    where ($1::text is null or l.entidade = $1)
    order by l.criado_em desc, l.id desc limit $2`,
    [typeof req.query.entidade === "string" && req.query.entidade ? req.query.entidade.slice(0, 40) : null,
     inteiroOpcional(req.query.limite, "Limite", 1, 500) ?? 100])));

  r.get("/admin/modelos", emNomeDoUsuario(banco, (q) => todos(q, `
    select m.id, m.nome, m.versao, m.algoritmo, m.variaveis, m.metricas, m.base_treino, m.treinado_em, m.ativo,
           (select count(*) from predicao_risco p where p.modelo_id = m.id)::int as predicoes
    from modelo_preditivo m order by m.treinado_em desc`)));
};
