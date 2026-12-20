// Início, tarefas, sessões de estudo (Pomodoro), agenda, avisos e notificações.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, idDaUrl, todos, um } from "./comum";
import { booleano, data, dataOpcional, falha, hojeLocal, hora, inteiro, inteiroOpcional, opcao, texto, textoOpcional } from "../util";

const PRIORIDADES = ["alta", "media", "baixa"] as const;
const TIPOS_PESSOAL = ["academico", "pessoal"] as const;
const TIPOS_AVISO = ["urgente", "aviso", "info"] as const;

// Avisos dos últimos 30 dias ainda não lidos + notificações não lidas.
const NAO_LIDOS = `
  ((select count(*) from aviso a
     where a.publicado_em > now() - interval '30 days' and (a.expira_em is null or a.expira_em > now())
       and a.autor_id is distinct from app.usuario_atual()
       and not exists (select 1 from leitura_aviso l where l.aviso_id = a.id and l.usuario_id = app.usuario_atual()))
   + (select count(*) from notificacao where usuario_id = app.usuario_atual() and lida_em is null))::int`;

export const rotasOrganizacao: Rotas = (r, { banco }) => {
  // ── Início (estudante) ────────────────────────────────────────────────────
  // Telas do estudante (Início, Tarefas e Pomodoro) e a agenda de estudante e
  // professor. O administrador do Acadly não usa estas telas.
  const ESTUDANTE = exigirPapel("estudante");
  const COM_VINCULO = exigirPapel("estudante", "professor");

  r.get("/inicio", ESTUDANTE, emNomeDoUsuario(banco, async (q) => {
    const aulas = await todos(q, `
      select d.nome as disciplina, d.sigla, t.codigo as turma, to_char(h.inicio, 'HH24:MI') as inicio,
             to_char(h.fim, 'HH24:MI') as fim, h.sala, app.nome_docente(t.docente_id) as professor, t.turno
      from inst.horario_aula h join inst.turma t on t.id = h.turma_id join inst.disciplina d on d.id = t.disciplina_id
      where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_visiveis())
        and h.dia_semana = extract(isodow from current_date)
      order by h.inicio`);
    const tarefas = await todos(q, `
      select ta.id, ta.titulo, coalesce(d.sigla, ta.disciplina_texto, 'Geral') as disciplina, ta.prazo::text as prazo, ta.prioridade
      from tarefa ta left join inst.turma t on t.id = ta.turma_id left join inst.disciplina d on d.id = t.disciplina_id
      where ta.usuario_id = app.usuario_atual() and not ta.concluida
      order by ta.prazo nulls last, ta.id limit 3`);
    const contagens = await um(q, `
      select (select count(*) from tarefa where usuario_id = app.usuario_atual() and not concluida)::int as tarefas,
             ((select count(*) from inst.evento e where e.inicio::date = current_date)
              + (select count(*) from evento_pessoal p where p.dono_id = app.usuario_atual() and p.inicio::date = current_date))::int as eventos_hoje,
             ${NAO_LIDOS} as alertas`);
    const destaque = await um(q, `
      select titulo, inicio, local from inst.evento
      where turma_id is null and inicio >= date_trunc('day', now())
      order by inicio limit 1`);
    return { aulas, tarefas, contagens: { ...contagens, compromissos: aulas.length + (contagens?.eventos_hoje ?? 0) }, destaque: destaque ?? null };
  }));

  // ── Tarefas (dados do próprio Acadly) ─────────────────────────────────────
  r.get("/tarefas", ESTUDANTE, emNomeDoUsuario(banco, (q) => todos(q, `
    select ta.id, ta.titulo, ta.turma_id, coalesce(d.nome, ta.disciplina_texto, 'Geral') as disciplina, d.sigla,
           ta.prazo::text as prazo, ta.prioridade, ta.concluida, ta.concluida_em
    from tarefa ta left join inst.turma t on t.id = ta.turma_id left join inst.disciplina d on d.id = t.disciplina_id
    where ta.usuario_id = app.usuario_atual() and (not ta.concluida or ta.concluida_em > now() - interval '14 days')
    order by ta.concluida, ta.prazo nulls last, ta.id`)));

  r.post("/tarefas", ESTUDANTE, emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiroOpcional(b.turma_id, "Turma", 1);
    return um(q, `
      insert into tarefa (usuario_id, turma_id, titulo, disciplina_texto, prazo, prioridade)
      values (app.usuario_atual(), $1, $2, $3, $4, $5) returning id`,
      [turma, texto(b.titulo, "o título", 200), turma ? null : textoOpcional(b.disciplina_texto, "A disciplina", 80),
       dataOpcional(b.prazo, "Data do prazo"), b.prioridade ? opcao(b.prioridade, "A prioridade", PRIORIDADES) : "media"]);
  }));

  r.patch("/tarefas/:id", ESTUDANTE, emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const campos: string[] = [];
    const valores: unknown[] = [idDaUrl(req)];
    const definir = (sql: string, valor: unknown) => {
      valores.push(valor);
      campos.push(sql.replace("?", `$${valores.length}`));
    };
    if (b.concluida !== undefined) {
      definir("concluida = ?", booleano(b.concluida));
      campos.push(`concluida_em = case when $${valores.length}::boolean then now() end`);
    }
    if (b.titulo !== undefined) definir("titulo = ?", texto(b.titulo, "o título", 200));
    if (b.prazo !== undefined) definir("prazo = ?", dataOpcional(b.prazo, "Data do prazo"));
    if (b.prioridade !== undefined) definir("prioridade = ?", opcao(b.prioridade, "A prioridade", PRIORIDADES));
    if (!campos.length) falha(400, "Nada para atualizar.");
    achou(await um(q, `update tarefa set ${campos.join(", ")} where id = $1 returning id`, valores), "Tarefa não encontrada.");
    return { ok: true };
  }));

  r.delete("/tarefas/:id", ESTUDANTE, emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from tarefa where id = $1 returning id", [idDaUrl(req)]), "Tarefa não encontrada.");
    return { ok: true };
  }));

  // ── Sessões de estudo (Pomodoro ou registro manual) ───────────────────────
  r.post("/estudo", ESTUDANTE, emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const minutos = inteiro(b.duracao_min, "Duração", 1, 600);
    return um(q, `
      insert into sessao_estudo (usuario_id, turma_id, inicio, duracao_min, origem)
      values (app.usuario_atual(), $1, now() - make_interval(mins => $2), $2, $3) returning id`,
      [inteiroOpcional(b.turma_id, "Turma", 1), minutos, b.origem === "manual" ? "manual" : "pomodoro"]);
  }));

  r.get("/estudo/hoje", ESTUDANTE, emNomeDoUsuario(banco, (q) => um(q, `
    select count(*)::int as sessoes, coalesce(sum(duracao_min), 0)::int as minutos
    from sessao_estudo where usuario_id = app.usuario_atual() and inicio::date = current_date`)));

  // ── Agenda: eventos da faculdade (só consulta) + compromissos pessoais ────
  // Cada evento diz de onde veio; só os pessoais podem ser alterados.
  const AGENDA = `
    select * from (
      select 'inst-' || e.id as chave, e.id, 'institucional' as origem, e.titulo, e.tipo, e.inicio, e.fim, e.local,
             e.turma_id, d.sigla, false as editavel
      from inst.evento e left join inst.turma t on t.id = e.turma_id left join inst.disciplina d on d.id = t.disciplina_id
      union all
      select 'pes-' || p.id, p.id, 'pessoal', p.titulo, p.tipo, p.inicio, p.fim, p.local, null, null, true
      from evento_pessoal p where p.dono_id = app.usuario_atual()
    ) eventos`;

  r.get("/agenda", COM_VINCULO, emNomeDoUsuario(banco, async (q, req) => {
    const mes = typeof req.query.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.mes) ? req.query.mes : hojeLocal().slice(0, 7);
    const eventos = await todos(q, `${AGENDA}
      where inicio >= $1::date and inicio < ($1::date + interval '1 month') order by inicio`, [`${mes}-01`]);
    const proximos = await todos(q, `${AGENDA} where inicio >= date_trunc('day', now()) order by inicio limit 10`);
    return { mes, hoje: hojeLocal(), eventos, proximos };
  }));

  const dadosPessoal = (b: any) => {
    const dia = data(b.data, "Data");
    const inicio = b.hora ? hora(b.hora, "Hora") : null;
    const fim = b.hora_fim ? hora(b.hora_fim, "Hora de término") : null;
    if (fim && !inicio) falha(400, "Informe a hora de início.");
    if (fim && inicio && fim <= inicio) falha(400, "A hora de término precisa ser depois do início.");
    return [texto(b.titulo, "o título", 120), b.tipo ? opcao(b.tipo, "O tipo", TIPOS_PESSOAL) : "pessoal", dia, inicio, fim,
      textoOpcional(b.local, "O local", 120)];
  };

  r.post("/agenda", COM_VINCULO, emNomeDoUsuario(banco, async (q, req) => um(q, `
    insert into evento_pessoal (dono_id, titulo, tipo, inicio, fim, local)
    values (app.usuario_atual(), $1, $2, ($3::date + coalesce($4::time, '00:00'))::timestamptz,
            case when $5::time is null then null else ($3::date + $5::time)::timestamptz end, $6)
    returning id, 'pes-' || id as chave`, dadosPessoal(req.body ?? {}))));

  // A URL usa a chave do evento ("pes-12" = compromisso pessoal; "inst-7" = calendário da faculdade).
  const pessoalDaUrl = (chave: unknown) => {
    const m = /^(inst|pes)-(\d{1,9})$/.exec(String(chave));
    if (!m) falha(400, "Identificador de evento inválido.");
    if (m![1] === "inst") falha(403, "Eventos do calendário da faculdade não podem ser alterados pelo Acadly.");
    return Number(m![2]);
  };

  r.patch("/agenda/:chave", COM_VINCULO, emNomeDoUsuario(banco, async (q, req) => {
    const id = pessoalDaUrl(req.params.chave);
    achou(await um(q, `
      update evento_pessoal set titulo = $2, tipo = $3, inicio = ($4::date + coalesce($5::time, '00:00'))::timestamptz,
             fim = case when $6::time is null then null else ($4::date + $6::time)::timestamptz end, local = $7, atualizado_em = now()
      where id = $1 returning id`, [id, ...dadosPessoal(req.body ?? {})]),
      "Compromisso não encontrado.");
    return { ok: true };
  }));

  r.delete("/agenda/:chave", COM_VINCULO, emNomeDoUsuario(banco, async (q, req) => {
    const id = pessoalDaUrl(req.params.chave);
    achou(await um(q, "delete from evento_pessoal where id = $1 returning id", [id]), "Compromisso não encontrado.");
    return { ok: true };
  }));

  // ── Avisos e notificações ─────────────────────────────────────────────────
  r.get("/alertas", emNomeDoUsuario(banco, async (q) => {
    const avisos = await todos(q, `
      select a.id, a.titulo, a.mensagem, a.tipo, a.origem, a.publicado_em, a.turma_id, d.sigla,
             app.nome_usuario(a.autor_id) as autor, coalesce(a.autor_id = app.usuario_atual(), false) as meu,
             (coalesce(a.autor_id = app.usuario_atual(), false)
              or exists (select 1 from leitura_aviso l where l.aviso_id = a.id and l.usuario_id = app.usuario_atual())) as lido
      from aviso a join inst.turma t on t.id = a.turma_id join inst.disciplina d on d.id = t.disciplina_id
      where a.publicado_em > now() - interval '30 days' and (a.expira_em is null or a.expira_em > now())
      order by a.publicado_em desc limit 50`);
    const notificacoes = await todos(q, `
      select id, tipo, titulo, mensagem, origem, criada_em, (lida_em is not null) as lida
      from notificacao where usuario_id = app.usuario_atual() order by criada_em desc limit 30`);
    const naoLidos = avisos.filter((a) => !a.lido).length + notificacoes.filter((n) => !n.lida).length;
    return { avisos, notificacoes, nao_lidos: naoLidos };
  }));

  r.get("/alertas/contagem", emNomeDoUsuario(banco, (q) => um(q, `select ${NAO_LIDOS} as nao_lidos`)));

  r.post("/avisos/:id/lido", emNomeDoUsuario(banco, async (q, req) => {
    const id = idDaUrl(req);
    achou(await um(q, "select id from aviso where id = $1", [id]), "Aviso não encontrado.");
    await q.query("insert into leitura_aviso (aviso_id, usuario_id) values ($1, app.usuario_atual()) on conflict do nothing", [id]);
    return { ok: true };
  }));

  r.post("/notificacoes/:id/lida", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "update notificacao set lida_em = coalesce(lida_em, now()) where id = $1 returning id", [idDaUrl(req)]),
      "Notificação não encontrada.");
    return { ok: true };
  }));

  r.post("/alertas/ler-tudo", emNomeDoUsuario(banco, async (q) => {
    await q.query(`
      insert into leitura_aviso (aviso_id, usuario_id)
      select a.id, app.usuario_atual() from aviso a where a.publicado_em > now() - interval '30 days'
      on conflict do nothing`);
    await q.query("update notificacao set lida_em = now() where usuario_id = app.usuario_atual() and lida_em is null");
    return { ok: true };
  }));

  // Publicar aviso: só o professor da turma (a política de RLS confere o vínculo docente).
  r.post("/avisos", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiro(b.turma_id, "Turma", 1);
    const leciona = await um(q, "select app.pode_ensinar($1) as ok", [turma]);
    if (!leciona?.ok) falha(403, "Você só publica avisos nas turmas em que é o professor no cadastro da faculdade.");
    return um(q, `
      insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem, expira_em)
      values ($1, app.usuario_atual(), $2, $3, $4, 'Professor', $5) returning id`,
      [turma, texto(b.titulo, "o título", 120), texto(b.mensagem, "a mensagem", 2000),
       b.tipo ? opcao(b.tipo, "O tipo", TIPOS_AVISO) : "aviso", dataOpcional(b.expira_em, "Data de expiração")]);
  }));

  r.get("/avisos/meus", exigirPapel("professor"), emNomeDoUsuario(banco, (q) => todos(q, `
    select a.id, a.titulo, a.mensagem, a.tipo, a.publicado_em, a.turma_id, d.sigla, app.leituras_aviso(a.id) as leituras
    from aviso a join inst.turma t on t.id = a.turma_id join inst.disciplina d on d.id = t.disciplina_id
    where a.autor_id = app.usuario_atual()
    order by a.publicado_em desc limit 30`)));

  r.get("/avisos/:id/leituras", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) =>
    ({ leituras: achou((await um(q, "select app.leituras_aviso($1) as leituras", [idDaUrl(req)]))?.leituras, "Aviso não encontrado.") })));

  r.delete("/avisos/:id", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from aviso where id = $1 returning id", [idDaUrl(req)]), "Aviso não encontrado.");
    return { ok: true };
  }));
};
