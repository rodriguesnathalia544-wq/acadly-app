-- =============================================================================
-- Acadly · Funções, views e gatilhos
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Contexto do usuário. A API abre uma transação por requisição, define
-- app.usuario_id e troca para o papel acadly_app; as políticas de RLS leem
-- o usuário atual por estas funções.
-- -----------------------------------------------------------------------------
create or replace function app.usuario_atual() returns uuid
language sql stable as $$
    select nullif(current_setting('app.usuario_id', true), '')::uuid
$$;

create or replace function app.papel_atual() returns text
language sql stable security definer set search_path = public, extensions as $$
    select papel from usuario where id = app.usuario_atual() and ativo
$$;

create or replace function app.eh_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $$
    select coalesce(app.papel_atual() = 'administrador', false)
$$;

create or replace function app.turmas_matriculadas() returns setof integer
language sql stable security definer set search_path = public, extensions as $$
    select turma_id from matricula where aluno_id = app.usuario_atual()
$$;

create or replace function app.turmas_lecionadas() returns setof integer
language sql stable security definer set search_path = public, extensions as $$
    select t.id from turma t where t.professor_id = app.usuario_atual()
$$;

create or replace function app.turmas_visiveis() returns setof integer
language sql stable security definer set search_path = public, extensions as $$
    select app.turmas_matriculadas()
    union
    select app.turmas_lecionadas()
$$;

create or replace function app.eh_representante(p_turma integer) returns boolean
language sql stable security definer set search_path = public, extensions as $$
    select exists (
        select 1 from matricula
        where turma_id = p_turma and aluno_id = app.usuario_atual() and representante
    )
$$;

-- Professor validado pelo administrador e responsável pela turma.
create or replace function app.pode_ensinar(p_turma integer) returns boolean
language sql stable security definer set search_path = public, extensions as $$
    select app.eh_admin() or exists (
        select 1 from turma t join usuario u on u.id = t.professor_id
        where t.id = p_turma and u.id = app.usuario_atual() and u.professor_validado and u.ativo
    )
$$;

-- Quem pode publicar aviso, evento ou avaliação para a turma.
create or replace function app.pode_publicar_na_turma(p_turma integer) returns boolean
language sql stable security definer set search_path = public, extensions as $$
    select app.pode_ensinar(p_turma) or app.eh_representante(p_turma)
$$;

-- Nome de exibição sem expor e-mail ou RA (ex.: autor de um aviso).
create or replace function app.nome_usuario(p_id uuid) returns text
language sql stable security definer set search_path = public, extensions as $$
    select nome from usuario where id = p_id
$$;

-- -----------------------------------------------------------------------------
-- Período letivo vigente e semana atual
-- -----------------------------------------------------------------------------
-- Período vigente = o mais recente que já começou (nas férias, continua o último).
create or replace function app.periodo_atual() returns smallint
language sql stable as $$
    select id from periodo_letivo
    where inicio <= current_date
    order by inicio desc limit 1
$$;

create or replace function app.semana_do_periodo(p_periodo smallint, p_data date) returns integer
language sql stable as $$
    select least(p.semanas, greatest(1, ((p_data - p.inicio) / 7) + 1))::integer
    from periodo_letivo p where p.id = p_periodo
$$;

-- -----------------------------------------------------------------------------
-- Entrada do estudante na turma pelo código de convite
-- -----------------------------------------------------------------------------
create or replace function app.entrar_na_turma(p_codigo text) returns integer
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
    v_turma integer;
begin
    if app.papel_atual() is distinct from 'estudante' then
        raise exception 'Só estudantes entram em turmas pelo código.' using errcode = '42501';
    end if;
    select id into v_turma from turma where codigo_convite = upper(trim(p_codigo));
    if v_turma is null then
        raise exception 'Código de turma inválido.' using errcode = 'P0002';
    end if;
    insert into matricula (aluno_id, turma_id) values (app.usuario_atual(), v_turma)
    on conflict (aluno_id, turma_id) do nothing;
    return v_turma;
end $$;

-- -----------------------------------------------------------------------------
-- Pedido de perfil de professor. Todo cadastro começa como estudante; quem é
-- professor pede a troca aqui e só publica depois que o administrador validar.
-- -----------------------------------------------------------------------------
create or replace function app.solicitar_perfil_professor() returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
    if app.papel_atual() is distinct from 'estudante' then
        raise exception 'Só uma conta de estudante pode pedir o perfil de professor.' using errcode = '42501';
    end if;
    if exists (select 1 from matricula where aluno_id = app.usuario_atual()) then
        raise exception 'Sem permissão: esta conta já está matriculada em turmas. Peça a troca ao administrador.' using errcode = '42501';
    end if;
    update usuario set papel = 'professor', professor_validado = false where id = app.usuario_atual();
end $$;

-- O estudante sai de uma turma do período (apaga a matrícula e, junto, as faltas dela).
create or replace function app.sair_da_turma(p_turma integer) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
    delete from matricula
    where turma_id = p_turma and aluno_id = app.usuario_atual() and situacao = 'cursando';
    if not found then
        raise exception 'Você não está cursando essa turma.' using errcode = 'P0002';
    end if;
end $$;

-- -----------------------------------------------------------------------------
-- Números da plataforma para o administrador, só totais (ele não lê notas,
-- faltas, perguntas ou predições de ninguém, pela RLS).
-- -----------------------------------------------------------------------------
create or replace function app.resumo_plataforma() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
    if not app.eh_admin() then
        raise exception 'Só o administrador vê os números da plataforma.' using errcode = '42501';
    end if;
    return (
        with ultima as (
            select distinct on (pr.matricula_id) pr.nivel
            from predicao_risco pr
            join matricula m on m.id = pr.matricula_id
            join turma t on t.id = m.turma_id
            where t.periodo_id = app.periodo_atual() and m.situacao = 'cursando'
            order by pr.matricula_id, pr.calculada_em desc, pr.id desc
        )
        select jsonb_build_object(
            'perguntas_7d', (select count(*) from interacao_ia where criada_em > now() - interval '7 days'),
            'risco', jsonb_build_object(
                'baixo', (select count(*) from ultima where nivel = 'baixo'),
                'medio', (select count(*) from ultima where nivel = 'medio'),
                'alto',  (select count(*) from ultima where nivel = 'alto')
            )
        )
    );
end $$;

-- -----------------------------------------------------------------------------
-- Ocupação dos espaços em um dia, sem revelar quem reservou
-- -----------------------------------------------------------------------------
create or replace function app.ocupacao_espacos(p_dia date)
returns table (espaco_id smallint, inicio timestamptz, fim timestamptz, minha boolean)
language sql stable security definer set search_path = public, extensions as $$
    select r.espaco_id, r.inicio, r.fim, r.usuario_id = app.usuario_atual()
    from reserva r
    where r.status = 'confirmada'
      and r.inicio < (p_dia + 1)::timestamptz
      and r.fim > p_dia::timestamptz
$$;

-- -----------------------------------------------------------------------------
-- Leituras de um aviso (para quem publicou ou ensina na turma)
-- -----------------------------------------------------------------------------
create or replace function app.leituras_aviso(p_aviso integer) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
    v_aviso aviso%rowtype;
begin
    select * into v_aviso from aviso where id = p_aviso;
    if not found then
        return null;
    end if;
    if not (v_aviso.autor_id = app.usuario_atual()
            or app.eh_admin()
            or (v_aviso.turma_id is not null and app.pode_publicar_na_turma(v_aviso.turma_id))) then
        raise exception 'Sem permissão para ver as leituras deste aviso.' using errcode = '42501';
    end if;
    return jsonb_build_object(
        'lidas', (select count(*) from leitura_aviso where aviso_id = p_aviso),
        'total', case
                     when v_aviso.turma_id is null then (select count(*) from usuario where papel = 'estudante' and ativo)
                     else (select count(*) from matricula where turma_id = v_aviso.turma_id and situacao = 'cursando')
                 end
    );
end $$;

-- -----------------------------------------------------------------------------
-- Variáveis do modelo preditivo, uma linha por matrícula do período vigente.
-- Usa só dados que o próprio estudante registra no Acadly (minimização, LGPD).
-- security_invoker: a view respeita a RLS de quem consulta.
-- -----------------------------------------------------------------------------
create or replace view vw_variaveis_modelo with (security_invoker = true) as
select
    m.id                                            as matricula_id,
    m.aluno_id,
    t.id                                            as turma_id,
    d.nome                                          as disciplina,
    d.sigla,
    d.limite_faltas,
    coalesce((
        select sum(f.quantidade) from falta f where f.matricula_id = m.id
    ), 0)::integer                                  as faltas,
    round(coalesce((
        select sum(s.duracao_min) from sessao_estudo s
        where s.aluno_id = m.aluno_id
          and s.turma_id = t.id
          and s.inicio::date between p.inicio and least(p.fim, current_date)
    ), 0) / 60.0 / app.semana_do_periodo(p.id, current_date), 2)::float8
                                                    as horas_estudo_semana,
    (
        select count(*) from matricula m2
        join turma t2 on t2.id = m2.turma_id
        join periodo_letivo p2 on p2.id = t2.periodo_id
        where m2.aluno_id = m.aluno_id
          and m2.situacao = 'reprovado'
          and p2.inicio < p.inicio
    )::integer                                      as reprovacoes_anteriores,
    (
        -- "P1" = a primeira prova da turma pela data, qualquer que seja o nome
        -- (P1, NP1, Prova 1...). Sem nota registrada nela, o modelo usa a variante A.
        select n.valor::float8
        from avaliacao a
        left join nota n on n.avaliacao_id = a.id and n.aluno_id = m.aluno_id
        where a.turma_id = t.id and a.tipo = 'prova'
        order by a.data nulls last, a.id
        limit 1
    )                                               as nota_p1
from matricula m
join turma t on t.id = m.turma_id
join disciplina d on d.id = t.disciplina_id
join periodo_letivo p on p.id = t.periodo_id
where p.id = app.periodo_atual()
  and m.situacao = 'cursando';

-- -----------------------------------------------------------------------------
-- Agregados da turma para o professor. Nenhum dado individual; turmas com menos
-- de 5 estudantes não mostram números (evita identificar alguém).
-- -----------------------------------------------------------------------------
create or replace function app.agregados_turma(p_turma integer) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
    v_n       integer;
    v_limite  integer;
    v_result  jsonb;
begin
    if not app.pode_ensinar(p_turma) then
        raise exception 'Só o professor validado da turma vê os agregados.' using errcode = '42501';
    end if;

    select count(*) into v_n from matricula where turma_id = p_turma and situacao = 'cursando';
    select d.limite_faltas into v_limite from turma t join disciplina d on d.id = t.disciplina_id where t.id = p_turma;

    if v_n < 5 then
        return jsonb_build_object('alunos', v_n, 'suficiente', false);
    end if;

    with ultima as (
        select distinct on (pr.matricula_id) pr.matricula_id, pr.nivel, pr.probabilidade
        from predicao_risco pr
        join matricula m on m.id = pr.matricula_id
        where m.turma_id = p_turma and m.situacao = 'cursando'
        order by pr.matricula_id, pr.calculada_em desc
    ),
    faltas as (
        select m.id, coalesce(sum(f.quantidade), 0) as total
        from matricula m left join falta f on f.matricula_id = m.id
        where m.turma_id = p_turma and m.situacao = 'cursando'
        group by m.id
    )
    select jsonb_build_object(
        'alunos', v_n,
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
            select jsonb_agg(jsonb_build_object('avaliacao', a.titulo, 'media', x.media, 'registradas', x.n) order by a.data nulls last, a.titulo)
            from avaliacao a
            join lateral (
                select round(avg(n.valor), 1) as media, count(*) as n from nota n where n.avaliacao_id = a.id
            ) x on x.n >= 5
            where a.turma_id = p_turma
        ), '[]'::jsonb),
        'duvidas_frequentes', coalesce((
            select jsonb_agg(jsonb_build_object('termo', termo, 'vezes', vezes) order by vezes desc)
            from (
                select termo, count(*) as vezes
                from interacao_ia i,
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
-- Auditoria das alterações feitas por usuários (o seed não é auditado)
-- -----------------------------------------------------------------------------
create or replace function app.auditar() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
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
            'status', v_linha ->> 'status'
        ))
    );
    return null;
end $$;

create trigger auditoria after insert or update or delete on nota        for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on falta       for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on reserva     for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on aviso       for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on material    for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on matricula   for each row execute function app.auditar();
create trigger auditoria after update on usuario                          for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on base_conhecimento for each row execute function app.auditar();
create trigger auditoria after insert or update or delete on solicitacao_lgpd  for each row execute function app.auditar();
