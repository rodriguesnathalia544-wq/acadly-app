-- =============================================================================
-- Acadly · Funções, view do modelo e auditoria
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Contexto do usuário. A API abre uma transação por requisição, define
-- app.usuario_id e troca para o papel acadly_app; as políticas de RLS leem
-- o usuário atual e o vínculo institucional por estas funções.
-- -----------------------------------------------------------------------------
create or replace function app.usuario_atual() returns uuid
language sql stable as $$
    select nullif(current_setting('app.usuario_id', true), '')::uuid
$$;

create or replace function app.papel_atual() returns text
language sql stable security definer set search_path = public, inst, extensions as $$
    select papel from usuario where id = app.usuario_atual() and ativo
$$;

create or replace function app.eh_admin() returns boolean
language sql stable security definer set search_path = public, inst, extensions as $$
    select coalesce(app.papel_atual() = 'administrador', false)
$$;

-- Vínculo institucional da conta logada (aluno ou docente da faculdade).
create or replace function app.aluno_atual() returns integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select aluno_id from usuario where id = app.usuario_atual() and ativo
$$;

create or replace function app.docente_atual() returns integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select u.docente_id from usuario u join inst.docente d on d.id = u.docente_id
    where u.id = app.usuario_atual() and u.ativo and d.ativo
$$;

create or replace function app.matriculas_proprias() returns setof integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select id from inst.matricula where aluno_id = app.aluno_atual()
$$;

create or replace function app.turmas_matriculadas() returns setof integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select turma_id from inst.matricula where aluno_id = app.aluno_atual()
$$;

create or replace function app.turmas_lecionadas() returns setof integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select id from inst.turma where docente_id = app.docente_atual()
$$;

create or replace function app.turmas_visiveis() returns setof integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select app.turmas_matriculadas()
    union
    select app.turmas_lecionadas()
$$;

-- Professor responsável pela turma no cadastro da faculdade.
create or replace function app.pode_ensinar(p_turma integer) returns boolean
language sql stable security definer set search_path = public, inst, extensions as $$
    select exists (
        select 1 from inst.turma t
        where t.id = p_turma and t.docente_id = app.docente_atual()
    )
$$;

-- Nomes de exibição sem expor e-mail, RA ou registro.
create or replace function app.nome_usuario(p_id uuid) returns text
language sql stable security definer set search_path = public, inst, extensions as $$
    select coalesce(a.nome, d.nome, u.nome)
    from usuario u
    left join inst.aluno a on a.id = u.aluno_id
    left join inst.docente d on d.id = u.docente_id
    where u.id = p_id
$$;

create or replace function app.nome_docente(p_docente integer) returns text
language sql stable security definer set search_path = public, inst, extensions as $$
    select nome from inst.docente where id = p_docente
$$;

-- -----------------------------------------------------------------------------
-- Período letivo vigente e semana atual
-- -----------------------------------------------------------------------------
-- Período vigente = o mais recente que já começou (nas férias, continua o último).
create or replace function app.periodo_atual() returns smallint
language sql stable security definer set search_path = public, inst, extensions as $$
    select id from inst.periodo_letivo
    where inicio <= current_date
    order by inicio desc limit 1
$$;

create or replace function app.semana_do_periodo(p_periodo smallint, p_data date) returns integer
language sql stable security definer set search_path = public, inst, extensions as $$
    select least(p.semanas, greatest(1, ((p_data - p.inicio) / 7) + 1))::integer
    from inst.periodo_letivo p where p.id = p_periodo
$$;

-- -----------------------------------------------------------------------------
-- Leituras de um aviso (para o professor que publicou)
-- -----------------------------------------------------------------------------
create or replace function app.leituras_aviso(p_aviso integer) returns jsonb
language plpgsql stable security definer set search_path = public, inst, extensions as $$
declare
    v_aviso aviso%rowtype;
begin
    select * into v_aviso from aviso where id = p_aviso;
    if not found then
        return null;
    end if;
    if not (v_aviso.autor_id = app.usuario_atual() or app.pode_ensinar(v_aviso.turma_id)) then
        raise exception 'Sem permissão para ver as leituras deste aviso.' using errcode = '42501';
    end if;
    return jsonb_build_object(
        'lidas', (select count(*) from leitura_aviso where aviso_id = p_aviso),
        'total', (select count(*) from inst.matricula where turma_id = v_aviso.turma_id and situacao = 'cursando')
    );
end $$;

-- -----------------------------------------------------------------------------
-- Variáveis do modelo preditivo, uma linha por matrícula em curso de quem usa
-- o Acadly. Faltas, reprovações e a nota da P1 vêm do banco institucional; as
-- horas de estudo vêm das sessões registradas no próprio Acadly (Pomodoro).
-- security_invoker: a view respeita a RLS de quem consulta.
-- -----------------------------------------------------------------------------
create or replace view vw_variaveis_modelo with (security_invoker = true) as
select
    m.id                                            as matricula_id,
    u.id                                            as usuario_id,
    t.id                                            as turma_id,
    d.nome                                          as disciplina,
    d.sigla,
    d.limite_faltas,
    coalesce((
        select sum(f.quantidade) from inst.falta f where f.matricula_id = m.id
    ), 0)::integer                                  as faltas,
    round(coalesce((
        select sum(s.duracao_min) from sessao_estudo s
        where s.usuario_id = u.id
          and s.turma_id = t.id
          and s.inicio::date between p.inicio and least(p.fim, current_date)
    ), 0) / 60.0 / app.semana_do_periodo(p.id, current_date), 2)::float8
                                                    as horas_estudo_semana,
    (
        select count(*) from inst.matricula m2
        join inst.turma t2 on t2.id = m2.turma_id
        join inst.periodo_letivo p2 on p2.id = t2.periodo_id
        where m2.aluno_id = m.aluno_id
          and m2.situacao = 'reprovado'
          and p2.inicio < p.inicio
    )::integer                                      as reprovacoes_anteriores,
    (
        -- "P1" = a primeira prova da turma pela data, qualquer que seja o nome.
        -- Sem nota lançada nela, o modelo usa a variante A.
        select n.valor::float8
        from inst.avaliacao a
        left join inst.nota n on n.avaliacao_id = a.id and n.matricula_id = m.id
        where a.turma_id = t.id and a.tipo = 'prova'
        order by a.data nulls last, a.id
        limit 1
    )                                               as nota_p1
from inst.matricula m
join usuario u on u.aluno_id = m.aluno_id and u.ativo
join inst.turma t on t.id = m.turma_id
join inst.disciplina d on d.id = t.disciplina_id
join inst.periodo_letivo p on p.id = t.periodo_id
where p.id = app.periodo_atual()
  and m.situacao = 'cursando';

-- -----------------------------------------------------------------------------
-- Agregados da turma para o professor. Nenhum dado individual; turmas com menos
-- de 5 estudantes não mostram números (evita identificar alguém).
-- -----------------------------------------------------------------------------
create or replace function app.agregados_turma(p_turma integer) returns jsonb
language plpgsql stable security definer set search_path = public, inst, extensions as $$
declare
    v_n       integer;
    v_limite  integer;
    v_result  jsonb;
begin
    if not app.pode_ensinar(p_turma) then
        raise exception 'Só o professor da turma vê os agregados.' using errcode = '42501';
    end if;

    select count(*) into v_n from inst.matricula where turma_id = p_turma and situacao = 'cursando';
    select d.limite_faltas into v_limite from inst.turma t join inst.disciplina d on d.id = t.disciplina_id where t.id = p_turma;

    if v_n < 5 then
        return jsonb_build_object('alunos', v_n, 'suficiente', false);
    end if;

    with ultima as (
        select distinct on (pr.matricula_id) pr.matricula_id, pr.nivel, pr.probabilidade
        from predicao_risco pr
        join inst.matricula m on m.id = pr.matricula_id
        where m.turma_id = p_turma and m.situacao = 'cursando'
        order by pr.matricula_id, pr.calculada_em desc, pr.id desc
    ),
    faltas as (
        select m.id, coalesce(sum(f.quantidade), 0) as total
        from inst.matricula m left join inst.falta f on f.matricula_id = m.id
        where m.turma_id = p_turma and m.situacao = 'cursando'
        group by m.id
    )
    select jsonb_build_object(
        'alunos', v_n,
        'usam_acadly', (select count(*) from inst.matricula m join usuario u on u.aluno_id = m.aluno_id and u.ativo
                        where m.turma_id = p_turma and m.situacao = 'cursando'),
        'suficiente', true,
        'limite_faltas', v_limite,
        'risco', jsonb_build_object(
            'baixo', (select count(*) from ultima where nivel = 'baixo'),
            'medio', (select count(*) from ultima where nivel = 'medio'),
            'alto',  (select count(*) from ultima where nivel = 'alto'),
            'sem_dados', v_n - (select count(*) from ultima),
            'probabilidade_media', (select round(avg(probabilidade), 3) from ultima)
        ),
        'faltas', jsonb_build_object(
            'media', (select round(avg(total), 1) from faltas),
            'perto_do_limite', (select count(*) from faltas where total >= v_limite * 0.75)
        ),
        'notas', coalesce((
            select jsonb_agg(jsonb_build_object('avaliacao', a.titulo, 'media', x.media, 'lancadas', x.n) order by a.data nulls last, a.titulo)
            from inst.avaliacao a
            join lateral (
                select round(avg(n.valor), 1) as media, count(*) as n from inst.nota n where n.avaliacao_id = a.id
            ) x on x.n >= 5
            where a.turma_id = p_turma
        ), '[]'::jsonb),
        'duvidas_frequentes', coalesce((
            select jsonb_agg(jsonb_build_object('termo', termo, 'vezes', vezes) order by vezes desc)
            from (
                select termo, count(*) as vezes
                from interacao_assistente i,
                     lateral regexp_split_to_table(lower(unaccent(i.pergunta)), '[^a-z0-9]+') as termo
                where i.turma_id = p_turma
                  and length(termo) > 4
                  and termo not in ('quando', 'sobre', 'quais', 'minha', 'minhas', 'tenho', 'preciso', 'qual')
                group by termo
                having count(distinct i.usuario_id) >= 3
                order by vezes desc
                limit 6
            ) termos
        ), '[]'::jsonb)
    ) into v_result;

    return v_result;
end $$;

-- -----------------------------------------------------------------------------
-- Auditoria das operações da plataforma feitas por usuários (o seed não entra).
-- Registra quem fez o quê, sem copiar o conteúdo.
-- -----------------------------------------------------------------------------
create or replace function app.auditar() returns trigger
language plpgsql security definer set search_path = public, inst, extensions as $$
declare
    v_usuario uuid := app.usuario_atual();
    v_linha   jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
    if v_usuario is null then
        return null;
    end if;
    insert into log_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
    values (
        v_usuario,
        lower(tg_op),
        tg_table_name,
        coalesce(v_linha ->> 'id', ''),
        jsonb_strip_nulls(jsonb_build_object(
            'turma_id', v_linha ->> 'turma_id',
            'espaco_id', v_linha ->> 'espaco_id',
            'tipo', case when tg_table_name in ('solicitacao_lgpd', 'aviso', 'material') then v_linha ->> case when tg_table_name = 'material' then 'arquivo_tipo' else 'tipo' end end,
            'status', v_linha ->> 'status',
            'ativo', case when tg_table_name = 'usuario' then v_linha ->> 'ativo' end
        ))
    );
    return null;
end $$;

create trigger auditoria after insert or update or delete on aviso               for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on material            for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on solicitacao_reserva for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on solicitacao_lgpd    for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on base_conhecimento   for each row execute function app.auditar();
create trigger auditoria after update or delete on usuario                       for each row execute function app.auditar();
