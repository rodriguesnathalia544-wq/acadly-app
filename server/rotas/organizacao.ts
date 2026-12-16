// Início, tarefas, sessões de estudo (Pomodoro), agenda, avisos e notificações.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, idDaUrl, todos, um } from "./comum";
import { booleano, data, dataOpcional, falha, hojeLocal, hora, inteiro, inteiroOpcional, opcao, texto, textoOpcional } from "../util";

const PRIORIDADES = ["alta", "media", "baixa"] as const;
const TIPOS_EVENTO = ["prova", "entrega", "financeiro", "evento", "pessoal"] as const;
const TIPOS_AVISO = ["urgente", "aviso", "info"] as const;

export const rotasOrganizacao: Rotas = (r, { banco }) => {
  // ── Início ────────────────────────────────────────────────────────────────
  r.get("/inicio", emNomeDoUsuario(banco, async (q) => {
    const aulas = await todos(q, `
      select d.nome as disciplina, d.sigla, t.codigo as turma, to_char(h.inicio, 'HH24:MI') as inicio,
             to_char(h.fim, 'HH24:MI') as fim, h.sala, app.nome_usuario(t.professor_id) as professor, t.turno
      from horario_aula h join turma t on t.id = h.turma_id join disciplina d on d.id = t.disciplina_id
      where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_visiveis())
        and h.dia_semana = extract(isodow from current_date)
      order by h.inicio`);
    const tarefas = await todos(q, `
      select ta.id, ta.titulo, coalesce(d.sigla, ta.disciplina_texto, 'Geral') as disciplina, ta.prazo::text as prazo, ta.prioridade
      from tarefa ta left join turma t on t.id = ta.turma_id left join disciplina d on d.id = t.disciplina_id
      where ta.aluno_id = app.usuario_atual() and not ta.concluida
      order by ta.prazo nulls last, ta.id limit 3`);
    const contagens = await um(q, `
      select (select count(*) from tarefa where aluno_id = app.usuario_atual() and not concluida)::int as tarefas,
             (select count(*) from evento e where e.inicio::date = current_date
                and (e.dono_id is null or e.dono_id = app.usuario_atual()))::int as eventos_hoje,
             (select count(*) from aviso a
               where a.publicado_em > now() - interval '30 days' and (a.expira_em is null or a.expira_em > now())
                 and a.autor_id is distinct from app.usuario_atual()
                 and not exists (select 1 from leitura_aviso l where l.aviso_id = a.id and l.usuario_id = app.usuario_atual()))::int
             + (select count(*) from notificacao where usuario_id = app.usuario_atual() and lida_em is null)::int as alertas`);
    const destaque = await um(q, `
      select titulo, inicio, local from evento
      where turma_id is null and dono_id is null and inicio >= date_trunc('day', now())
      order by inicio limit 1`);
    return { aulas, tarefas, contagens: { ...contagens, compromissos: aulas.length + (contagens?.eventos_hoje ?? 0) }, destaque: destaque ?? null };
  }));

  // ── Tarefas ───────────────────────────────────────────────────────────────
  r.get("/tarefas", emNomeDoUsuario(banco, (q) => todos(q, `
    select ta.id, ta.titulo, ta.turma_id, coalesce(d.nome, ta.disciplina_texto, 'Geral') as disciplina, d.sigla,
           ta.prazo::text as prazo, ta.prioridade, ta.concluida, ta.concluida_em
    from tarefa ta left join turma t on t.id = ta.turma_id left join disciplina d on d.id = t.disciplina_id
    where ta.aluno_id = app.usuario_atual() and (not ta.concluida or ta.concluida_em > now() - interval '14 days')
    order by ta.concluida, ta.prazo nulls last, ta.id`)));

  r.post("/tarefas", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiroOpcional(b.turma_id, "Turma", 1);
    return um(q, `
      insert into tarefa (aluno_id, turma_id, titulo, disciplina_texto, prazo, prioridade)
      values (app.usuario_atual(), $1, $2, $3, $4, $5) returning id`,
      [turma, texto(b.titulo, "o título", 200), turma ? null : textoOpcional(b.disciplina_texto, "A disciplina", 80),
       dataOpcional(b.prazo, "Data do prazo"), b.prioridade ? opcao(b.prioridade, "A prioridade", PRIORIDADES) : "media"]);
  }));

  r.patch("/tarefas/:id", emNomeDoUsuario(banco, async (q, req) => {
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

  r.delete("/tarefas/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from tarefa where id = $1 returning id", [idDaUrl(req)]), "Tarefa não encontrada.");
    return { ok: true };
  }));

  // ── Sessões de estudo (Pomodoro ou registro manual) ───────────────────────
  r.post("/estudo", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const minutos = inteiro(b.duracao_min, "Duração", 1, 600);
    return um(q, `
      insert into sessao_estudo (aluno_id, turma_id, inicio, duracao_min, origem)
      values (app.usuario_atual(), $1, now() - make_interval(mins => $2), $2, $3) returning id`,
      [inteiroOpcional(b.turma_id, "Turma", 1), minutos, b.origem === "manual" ? "manual" : "pomodoro"]);
  }));

  r.get("/estudo/hoje", emNomeDoUsuario(banco, (q) => um(q, `
    select count(*)::int as sessoes, coalesce(sum(duracao_min), 0)::int as minutos
    from sessao_estudo where aluno_id = app.usuario_atual() and inicio::date = current_date`)));

  // ── Agenda ────────────────────────────────────────────────────────────────
  r.get("/agenda", emNomeDoUsuario(banco, async (q, req) => {
    const mes = typeof req.query.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.mes) ? req.query.mes : hojeLocal().slice(0, 7);
    const colunas = `e.id, e.titulo, e.tipo, e.inicio, e.fim, e.local, e.turma_id, d.sigla,
                     (e.dono_id is not null) as pessoal, (e.criado_por = app.usuario_atual()) as meu`;
    const base = `from evento e left join turma t on t.id = e.turma_id left join disciplina d on d.id = t.disciplina_id
                  where (e.dono_id is null or e.dono_id = app.usuario_atual())`;
    const eventos = await todos(q, `select ${colunas} ${base}
      and e.inicio >= $1::date and e.inicio < ($1::date + interval '1 month') order by e.inicio`, [`${mes}-01`]);
    const proximos = await todos(q, `select ${colunas} ${base} and e.inicio >= date_trunc('day', now()) order by e.inicio limit 8`);
    return { mes, hoje: hojeLocal(), eventos, proximos };
  }));

  r.post("/agenda", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiroOpcional(b.turma_id, "Turma", 1);
    const dia = data(b.data, "Data");
    const horario = b.hora ? hora(b.hora, "Hora") : null;
    const tipo = b.tipo ? opcao(b.tipo, "O tipo", TIPOS_EVENTO) : turma ? "evento" : "pessoal";
    return um(q, `
      insert into evento (titulo, tipo, inicio, local, turma_id, dono_id, criado_por)
      values ($1, $2, ($3::date + coalesce($4::time, '00:00'))::timestamptz, $5, $6,
              case when $6::int is null then app.usuario_atual() end, app.usuario_atual())
      returning id`,
      [texto(b.titulo, "o título", 120), tipo, dia, horario, textoOpcional(b.local, "O local", 120), turma]);
  }));

  r.delete("/agenda/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from evento where id = $1 and criado_por = app.usuario_atual() returning id", [idDaUrl(req)]),
      "Evento não encontrado (só quem criou pode apagar).");
    return { ok: true };
  }));

  // ── Avisos e notificações ─────────────────────────────────────────────────
  r.get("/alertas", emNomeDoUsuario(banco, async (q) => {
    const avisos = await todos(q, `
      select a.id, a.titulo, a.mensagem, a.tipo, a.origem, a.publicado_em, a.turma_id, d.sigla,
             app.nome_usuario(a.autor_id) as autor, coalesce(a.autor_id = app.usuario_atual(), false) as meu,
             (coalesce(a.autor_id = app.usuario_atual(), false)
              or exists (select 1 from leitura_aviso l where l.aviso_id = a.id and l.usuario_id = app.usuario_atual())) as lido
      from aviso a left join turma t on t.id = a.turma_id left join disciplina d on d.id = t.disciplina_id
      where a.publicado_em > now() - interval '30 days' and (a.expira_em is null or a.expira_em > now())
      order by a.publicado_em desc limit 50`);
    const notificacoes = await todos(q, `
      select id, tipo, titulo, mensagem, origem, criada_em, (lida_em is not null) as lida
      from notificacao where usuario_id = app.usuario_atual() order by criada_em desc limit 30`);
    const naoLidos = avisos.filter((a) => !a.lido).length + notificacoes.filter((n) => !n.lida).length;
    return { avisos, notificacoes, nao_lidos: naoLidos };
  }));

  // Número do sininho (avisos dos últimos 30 dias + notificações sem leitura).
  r.get("/alertas/contagem", emNomeDoUsuario(banco, (q) => um(q, `
    select ((select count(*) from aviso a
              where a.publicado_em > now() - interval '30 days' and (a.expira_em is null or a.expira_em > now())
                and a.autor_id is distinct from app.usuario_atual()
                and not exists (select 1 from leitura_aviso l where l.aviso_id = a.id and l.usuario_id = app.usuario_atual()))
          + (select count(*) from notificacao where usuario_id = app.usuario_atual() and lida_em is null))::int as nao_lidos`)));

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
      select a.id, app.usuario_atual() from aviso a where a.publicado_em > now() - interval '60 days'
      on conflict do nothing`);
    await q.query("update notificacao set lida_em = now() where usuario_id = app.usuario_atual() and lida_em is null");
    return { ok: true };
  }));

  // Publicar aviso: representante (na turma dele), professor validado (nas turmas dele)
  // ou administrador (também avisos para todos). Quem decide é a política de RLS.
  r.post("/avisos", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const turma = inteiroOpcional(b.turma_id, "Turma", 1);
    if (!turma && req.usuario!.papel !== "administrador") falha(400, "Escolha a turma do aviso.");
    const origem = textoOpcional(b.origem, "A origem", 60) ??
      (req.usuario!.papel === "administrador" ? "Coordenação" : req.usuario!.papel === "professor" ? "Professor" : "Representante");
    return um(q, `
      insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem, expira_em)
      values ($1, app.usuario_atual(), $2, $3, $4, $5, $6) returning id`,
      [turma, texto(b.titulo, "o título", 120), texto(b.mensagem, "a mensagem", 2000),
       b.tipo ? opcao(b.tipo, "O tipo", TIPOS_AVISO) : "aviso", origem, dataOpcional(b.expira_em, "Data de expiração")]);
  }));

  r.get("/avisos/meus", emNomeDoUsuario(banco, (q) => todos(q, `
    select a.id, a.titulo, a.mensagem, a.tipo, a.publicado_em, a.turma_id, d.sigla, app.leituras_aviso(a.id) as leituras
    from aviso a left join turma t on t.id = a.turma_id left join disciplina d on d.id = t.disciplina_id
    where a.autor_id = app.usuario_atual()
    order by a.publicado_em desc limit 30`)));

  r.get("/avisos/:id/leituras", emNomeDoUsuario(banco, async (q, req) =>
    achou(await um(q, "select app.leituras_aviso($1) as leituras", [idDaUrl(req)]), "Aviso não encontrado")));

  r.delete("/avisos/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from aviso where id = $1 returning id", [idDaUrl(req)]), "Aviso não encontrado.");
    return { ok: true };
  }));
};
