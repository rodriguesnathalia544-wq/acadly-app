// Horas complementares, reserva de espaços e guia de contatos.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, idDaUrl, todos, um } from "./comum";
import { data, falha, hojeLocal, hora, inteiro, numero, texto, textoOpcional } from "../util";

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const DURACAO_RESERVA_MIN = 120;
const RESERVAS_FUTURAS_MAX = 3;
const DIAS_ANTECEDENCIA_MAX = 14;

export const rotasRecursos: Rotas = (r, { banco }) => {
  // ── Horas complementares ──────────────────────────────────────────────────
  r.get("/horas", emNomeDoUsuario(banco, async (q) => {
    const categorias = await todos(q, `
      select c.id, c.nome, c.meta_horas as meta, c.cor, coalesce(sum(a.horas), 0)::float8 as horas
      from categoria_atividade c
      left join atividade_complementar a on a.categoria_id = c.id and a.aluno_id = app.usuario_atual()
      group by c.id order by c.id`);
    const atividades = await todos(q, `
      select a.id, a.categoria_id, c.nome as categoria, c.cor, a.descricao, a.horas::float8 as horas,
             a.data::text as data, a.comprovante
      from atividade_complementar a join categoria_atividade c on c.id = a.categoria_id
      where a.aluno_id = app.usuario_atual() order by a.data desc, a.id desc`);
    const curso = await um(q, `
      select c.horas_complementares_exigidas as exigidas from usuario u join curso c on c.id = u.curso_id
      where u.id = app.usuario_atual()`);
    const total = categorias.reduce((a, c) => a + c.horas, 0);
    return { exigidas: curso?.exigidas ?? 200, total, categorias, atividades };
  }));

  r.post("/horas", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const dia = data(b.data, "A data");
    if (dia > hojeLocal()) falha(400, "Registre só atividades que já aconteceram.");
    return um(q, `
      insert into atividade_complementar (aluno_id, categoria_id, descricao, horas, data, comprovante)
      values (app.usuario_atual(), $1, $2, $3, $4, $5) returning id`,
      [inteiro(b.categoria_id, "Categoria", 1), texto(b.descricao, "a descrição", 200),
       Math.round(numero(b.horas, "As horas", 0.5, 200) * 2) / 2, dia, textoOpcional(b.comprovante, "O comprovante", 300)]);
  }));

  r.delete("/horas/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from atividade_complementar where id = $1 and aluno_id = app.usuario_atual() returning id",
      [idDaUrl(req)]), "Atividade não encontrada.");
    return { ok: true };
  }));

  // ── Espaços e reservas ────────────────────────────────────────────────────
  // Horários de 2 h de cada espaço no dia, com o estado de cada um.
  // A ocupação vem de uma função que não revela quem reservou.
  r.get("/espacos", emNomeDoUsuario(banco, async (q, req) => {
    const dia = typeof req.query.dia === "string" && req.query.dia ? data(req.query.dia, "O dia") : hojeLocal();
    const linhas = await todos(q, `
      with ocupacao as (select * from app.ocupacao_espacos($1::date)),
      horarios as (
          select e.id as espaco_id, s.inicio, s.inicio + interval '2 hours' as fim
          from espaco e,
               generate_series(($1::date + e.abre)::timestamptz, ($1::date + e.fecha)::timestamptz - interval '2 hours',
                               interval '2 hours') as s(inicio)
          where e.ativo)
      select e.id, e.nome, e.tipo, e.capacidade, e.bloco,
             json_agg(json_build_object(
               'inicio', to_char(h.inicio, 'HH24:MI'),
               'fim', to_char(h.fim, 'HH24:MI'),
               'estado', case
                 when exists (select 1 from ocupacao o where o.espaco_id = e.id and o.minha
                                and tstzrange(o.inicio, o.fim) && tstzrange(h.inicio, h.fim)) then 'minha'
                 when exists (select 1 from ocupacao o where o.espaco_id = e.id
                                and tstzrange(o.inicio, o.fim) && tstzrange(h.inicio, h.fim)) then 'ocupado'
                 when h.inicio <= now() then 'passado'
                 else 'livre' end)
               order by h.inicio) as horarios
      from espaco e join horarios h on h.espaco_id = e.id
      where e.ativo
      group by e.id order by e.nome`, [dia]);
    return {
      dia,
      espacos: linhas.map((e) => ({ ...e, livres: e.horarios.filter((h: any) => h.estado === "livre").length })),
    };
  }));

  r.get("/reservas", emNomeDoUsuario(banco, (q) => todos(q, `
    select r.id, e.nome as espaco, e.bloco, r.inicio, r.fim, r.motivo
    from reserva r join espaco e on e.id = r.espaco_id
    where r.usuario_id = app.usuario_atual() and r.status = 'confirmada' and r.fim > now()
    order by r.inicio`)));

  // A restrição reserva_sem_conflito do banco recusa dois agendamentos no mesmo
  // horário (erro 23P01), e a API devolve 409 para a tela atualizar a grade.
  r.post("/reservas", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const espacoId = inteiro(b.espaco_id, "Espaço", 1);
    const dia = data(b.dia, "O dia");
    const inicio = hora(b.hora, "O horário");
    const hoje = hojeLocal();
    if (dia < hoje) falha(400, "Esse dia já passou.");
    const limite = new Date(Date.parse(hoje) + DIAS_ANTECEDENCIA_MAX * 86_400_000).toISOString().slice(0, 10);
    if (dia > limite) falha(400, `Reserve com no máximo ${DIAS_ANTECEDENCIA_MAX} dias de antecedência.`);

    const espaco = achou(await um(q, `
      select id, nome, to_char(abre, 'HH24:MI') as abre, to_char(fecha, 'HH24:MI') as fecha,
             ($2::date + $3::time)::timestamptz > now() as futuro
      from espaco where id = $1 and ativo`, [espacoId, dia, inicio]), "Espaço não encontrado.");
    const ini = minutos(inicio), abre = minutos(espaco.abre), fecha = minutos(espaco.fecha);
    if (ini < abre || ini + DURACAO_RESERVA_MIN > fecha || (ini - abre) % DURACAO_RESERVA_MIN !== 0) {
      falha(400, `Escolha um dos horários de 2 h entre ${espaco.abre} e ${espaco.fecha}.`);
    }
    if (!espaco.futuro) falha(400, "Esse horário já começou.");
    const ativas = await um(q, `
      select count(*)::int as n from reserva
      where usuario_id = app.usuario_atual() and status = 'confirmada' and fim > now()`);
    if ((ativas?.n ?? 0) >= RESERVAS_FUTURAS_MAX) {
      falha(409, `Você já tem ${RESERVAS_FUTURAS_MAX} reservas marcadas. Cancele uma para reservar outra.`);
    }
    const nova = await um(q, `
      insert into reserva (espaco_id, usuario_id, inicio, fim, motivo)
      values ($1, app.usuario_atual(), ($2::date + $3::time)::timestamptz,
              ($2::date + $3::time)::timestamptz + interval '2 hours', $4)
      returning id, inicio, fim`,
      [espacoId, dia, inicio, textoOpcional(b.motivo, "O motivo", 120)]);
    return { ok: true, reserva: { ...nova, espaco: espaco.nome } };
  }));

  r.delete("/reservas/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, `
      update reserva set status = 'cancelada'
      where id = $1 and usuario_id = app.usuario_atual() and status = 'confirmada' and inicio > now()
      returning id`, [idDaUrl(req)]), "Reserva não encontrada ou já começou.");
    return { ok: true };
  }));

  // ── Contatos ──────────────────────────────────────────────────────────────
  r.get("/contatos", emNomeDoUsuario(banco, (q) => todos(q, `
    select id, nome, setor, telefone, ramal, email, horario
    from contato_institucional where ativo order by setor, nome`)));
};
