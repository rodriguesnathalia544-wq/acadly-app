// Horas complementares (consulta), pedidos de reserva de espaços (professores)
// e guia de contatos.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, todos, um } from "./comum";
import { data, falha, hojeLocal, hora, inteiro, textoOpcional } from "../util";

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const DURACAO_RESERVA_MIN = 120;
const PEDIDOS_FUTUROS_MAX = 5;
const DIAS_ANTECEDENCIA_MAX = 14;

/** Texto do pop-up depois do pedido (definido no checklist do grupo). */
export const MENSAGEM_SOLICITACAO =
  "Sua solicitação será analisada pela instituição. A confirmação será comunicada pelo e-mail institucional oficial.";

export const rotasRecursos: Rotas = (r, { banco }) => {
  // ── Horas complementares: homologadas pela faculdade, só consulta ─────────
  r.get("/horas", exigirPapel("estudante"), emNomeDoUsuario(banco, async (q) => {
    const categorias = await todos(q, `
      select c.id, c.nome, c.meta_horas::float8 as exigido, c.cor, coalesce(sum(a.horas), 0)::float8 as cumprido
      from inst.categoria_atividade c
      left join inst.atividade_complementar a on a.categoria_id = c.id and a.aluno_id = app.aluno_atual()
      group by c.id order by c.id`);
    const atividades = await todos(q, `
      select a.id, a.categoria_id, c.nome as categoria, c.cor, a.descricao, a.horas::float8 as horas, a.data::text as data
      from inst.atividade_complementar a join inst.categoria_atividade c on c.id = a.categoria_id
      where a.aluno_id = app.aluno_atual() order by a.data desc, a.id desc`);
    const curso = await um(q, `
      select c.nome as curso, c.horas_complementares_exigidas::float8 as exigidas
      from inst.aluno al join inst.curso c on c.id = al.curso_id where al.id = app.aluno_atual()`);
    const cumprido = categorias.reduce((a, c) => a + c.cumprido, 0);
    const exigido = curso?.exigidas ?? 200;
    return {
      curso: curso?.curso ?? null,
      exigido,
      cumprido,
      restante: Math.max(0, exigido - cumprido),
      categorias: categorias.map((c) => ({ ...c, restante: Math.max(0, c.exigido - c.cumprido) })),
      atividades,
    };
  }));

  // ── Espaços e pedidos de reserva (só professores) ─────────────────────────
  // Horários de 2 h de cada espaço no dia. "ocupado" vem da agenda oficial da
  // faculdade; "solicitado" é um pedido seu ainda sem resposta.
  r.get("/espacos", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) => {
    const dia = typeof req.query.dia === "string" && req.query.dia ? data(req.query.dia, "O dia") : hojeLocal();
    const linhas = await todos(q, `
      with horarios as (
          select e.id as espaco_id, s.inicio, s.inicio + interval '2 hours' as fim
          from inst.espaco e,
               generate_series(($1::date + e.abre)::timestamptz, ($1::date + e.fecha)::timestamptz - interval '2 hours',
                               interval '2 hours') as s(inicio)
          where e.ativo)
      select e.id, e.nome, e.tipo, e.capacidade, e.bloco, to_char(e.abre, 'HH24:MI') as abre, to_char(e.fecha, 'HH24:MI') as fecha,
             json_agg(json_build_object(
               'inicio', to_char(h.inicio, 'HH24:MI'),
               'fim', to_char(h.fim, 'HH24:MI'),
               'estado', case
                 when exists (select 1 from inst.reserva_espaco o where o.espaco_id = e.id
                                and tstzrange(o.inicio, o.fim) && tstzrange(h.inicio, h.fim)) then 'ocupado'
                 when exists (select 1 from solicitacao_reserva s where s.espaco_id = e.id
                                and tstzrange(s.inicio, s.fim) && tstzrange(h.inicio, h.fim)) then 'solicitado'
                 when h.inicio <= now() then 'passado'
                 else 'livre' end)
               order by h.inicio) as horarios
      from inst.espaco e join horarios h on h.espaco_id = e.id
      where e.ativo
      group by e.id order by e.nome`, [dia]);
    return {
      dia,
      espacos: linhas.map((e) => ({ ...e, livres: e.horarios.filter((h: any) => h.estado === "livre").length })),
    };
  }));

  r.get("/reservas", exigirPapel("professor"), emNomeDoUsuario(banco, (q) => todos(q, `
    select s.id, e.nome as espaco, e.bloco, s.inicio, s.fim, s.motivo, s.criada_em
    from solicitacao_reserva s join inst.espaco e on e.id = s.espaco_id
    where s.solicitante_id = app.usuario_atual() and s.fim > now() - interval '30 days'
    order by s.inicio`)));

  // O Acadly só registra o pedido. A decisão e a ocupação oficial (inst.reserva_espaco)
  // ficam com a faculdade; não há cancelamento nem confirmação por aqui.
  r.post("/reservas", exigirPapel("professor"), emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const espacoId = inteiro(b.espaco_id, "Espaço", 1);
    const dia = data(b.dia, "O dia");
    const inicio = hora(b.hora, "O horário");
    const hoje = hojeLocal();
    if (dia < hoje) falha(400, "Esse dia já passou.");
    const limite = new Date(Date.parse(hoje) + DIAS_ANTECEDENCIA_MAX * 86_400_000).toISOString().slice(0, 10);
    if (dia > limite) falha(400, `Peça com no máximo ${DIAS_ANTECEDENCIA_MAX} dias de antecedência.`);

    const espaco = achou(await um(q, `
      select id, nome, to_char(abre, 'HH24:MI') as abre, to_char(fecha, 'HH24:MI') as fecha,
             ($2::date + $3::time)::timestamptz > now() as futuro
      from inst.espaco where id = $1 and ativo`, [espacoId, dia, inicio]), "Espaço não encontrado.");
    const ini = minutos(inicio), abre = minutos(espaco.abre), fecha = minutos(espaco.fecha);
    if (ini < abre || ini + DURACAO_RESERVA_MIN > fecha || (ini - abre) % DURACAO_RESERVA_MIN !== 0) {
      falha(400, `Escolha um dos horários de 2 h entre ${espaco.abre} e ${espaco.fecha}.`);
    }
    if (!espaco.futuro) falha(400, "Esse horário já começou.");
    const ocupado = await um(q, `
      select 1 from inst.reserva_espaco
      where espaco_id = $1 and tstzrange(inicio, fim) && tstzrange(($2::date + $3::time)::timestamptz,
                                                                  ($2::date + $3::time)::timestamptz + interval '2 hours')`,
      [espacoId, dia, inicio]);
    if (ocupado) falha(409, "Esse horário já está ocupado na agenda da faculdade. Escolha outro.");
    const repetido = await um(q, `
      select 1 from solicitacao_reserva
      where espaco_id = $1 and tstzrange(inicio, fim) && tstzrange(($2::date + $3::time)::timestamptz,
                                                                  ($2::date + $3::time)::timestamptz + interval '2 hours')`,
      [espacoId, dia, inicio]);
    if (repetido) falha(409, "Você já pediu esse horário. Aguarde a resposta da instituição pelo e-mail institucional.");
    const abertos = await um(q, "select count(*)::int as n from solicitacao_reserva where fim > now()");
    if ((abertos?.n ?? 0) >= PEDIDOS_FUTUROS_MAX) {
      falha(409, `Você já tem ${PEDIDOS_FUTUROS_MAX} pedidos para os próximos dias. Aguarde as respostas da instituição.`);
    }
    const nova = await um(q, `
      insert into solicitacao_reserva (solicitante_id, espaco_id, inicio, fim, motivo)
      values (app.usuario_atual(), $1, ($2::date + $3::time)::timestamptz,
              ($2::date + $3::time)::timestamptz + interval '2 hours', $4)
      returning id, inicio, fim`,
      [espacoId, dia, inicio, textoOpcional(b.motivo, "O motivo", 200)]);
    return { ok: true, mensagem: MENSAGEM_SOLICITACAO, solicitacao: { ...nova, espaco: espaco.nome } };
  }));

  // ── Contatos dos setores (cadastro da faculdade) ──────────────────────────
  r.get("/contatos", exigirPapel("estudante", "professor"), emNomeDoUsuario(banco, (q) => todos(q, `
    select id, nome, setor, telefone, ramal, email, horario
    from inst.contato where ativo order by setor, nome`)));
};
