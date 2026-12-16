-- =============================================================================
-- Acadly · Controle de acesso no banco (RLS)
-- A API conecta com um usuário administrativo do banco e, a cada requisição,
-- executa SET LOCAL ROLE acadly_app. A partir daí o PostgreSQL só devolve as
-- linhas que as políticas abaixo permitem para o usuário logado.
-- =============================================================================

do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'acadly_app') then
        create role acadly_app nologin;
    end if;
end $$;

grant acadly_app to current_user;

grant usage on schema public, app to acadly_app;
grant select, insert, update, delete on all tables in schema public to acadly_app;
grant usage, select on all sequences in schema public to acadly_app;
grant execute on all functions in schema app to acadly_app;

revoke insert, update, delete on log_auditoria from acadly_app;

-- -----------------------------------------------------------------------------
-- Liga a RLS em todas as tabelas
-- -----------------------------------------------------------------------------
do $$
declare
    t text;
begin
    foreach t in array array[
        'instituicao', 'curso', 'periodo_letivo', 'usuario', 'disciplina', 'turma', 'matricula',
        'horario_aula', 'avaliacao', 'nota', 'falta', 'tarefa', 'evento', 'aviso', 'leitura_aviso',
        'notificacao', 'sessao_estudo', 'material', 'trecho_material', 'base_conhecimento',
        'interacao_ia', 'categoria_atividade', 'atividade_complementar', 'espaco', 'reserva',
        'contato_institucional', 'modelo_preditivo', 'predicao_risco', 'solicitacao_lgpd',
        'log_auditoria'
    ] loop
        execute format('alter table %I enable row level security', t);
    end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Cadastros de referência: todos leem, só o administrador altera
-- -----------------------------------------------------------------------------
do $$
declare
    t text;
begin
    foreach t in array array[
        'instituicao', 'curso', 'periodo_letivo', 'disciplina', 'categoria_atividade', 'modelo_preditivo'
    ] loop
        execute format('create policy leitura on %I for select to acadly_app using (true)', t);
        execute format('create policy escrita_admin on %I for all to acadly_app using (app.eh_admin()) with check (app.eh_admin())', t);
    end loop;
end $$;

create policy leitura on espaco for select to acadly_app using (ativo or app.eh_admin());
create policy escrita_admin on espaco for all to acadly_app using (app.eh_admin()) with check (app.eh_admin());

create policy leitura on contato_institucional for select to acadly_app using (ativo or app.eh_admin());
create policy escrita_admin on contato_institucional for all to acadly_app using (app.eh_admin()) with check (app.eh_admin());

create policy leitura on base_conhecimento for select to acadly_app using (ativo or app.eh_admin());
create policy escrita_admin on base_conhecimento for all to acadly_app using (app.eh_admin()) with check (app.eh_admin());

-- -----------------------------------------------------------------------------
-- Usuários: cada um vê o próprio cadastro; nomes de professores são públicos
-- -----------------------------------------------------------------------------
create policy leitura on usuario for select to acadly_app
    using (id = app.usuario_atual() or papel = 'professor' or app.eh_admin());
create policy atualiza_proprio on usuario for update to acadly_app
    using (id = app.usuario_atual() or app.eh_admin())
    with check (id = app.usuario_atual() or app.eh_admin());
create policy gestao_admin on usuario for insert to acadly_app with check (app.eh_admin());
create policy remocao_admin on usuario for delete to acadly_app using (app.eh_admin());

-- -----------------------------------------------------------------------------
-- Turmas, matrículas e horários
-- -----------------------------------------------------------------------------
create policy leitura on turma for select to acadly_app
    using (id in (select app.turmas_visiveis()) or app.eh_admin());
create policy escrita_admin on turma for all to acadly_app
    using (app.eh_admin()) with check (app.eh_admin());

create policy leitura on matricula for select to acadly_app
    using (aluno_id = app.usuario_atual() or app.eh_admin());
-- Representante e situação da matrícula: só o administrador altera.
create policy gestao on matricula for update to acadly_app
    using (app.eh_admin()) with check (app.eh_admin());
create policy insercao_admin on matricula for insert to acadly_app with check (app.eh_admin());
create policy remocao_admin on matricula for delete to acadly_app using (app.eh_admin());

create policy leitura on horario_aula for select to acadly_app
    using (turma_id in (select app.turmas_visiveis()) or app.eh_admin());
create policy escrita on horario_aula for all to acadly_app
    using (app.pode_ensinar(turma_id)) with check (app.pode_ensinar(turma_id));

-- -----------------------------------------------------------------------------
-- Desempenho: avaliações da turma; notas e faltas só do próprio estudante
-- -----------------------------------------------------------------------------
create policy leitura on avaliacao for select to acadly_app
    using (turma_id in (select app.turmas_visiveis()) or app.eh_admin());
-- Publica: professor validado ou representante. Altera ou apaga: o professor da
-- turma, ou o representante só nas avaliações que ele mesmo criou (apagar uma
-- avaliação apaga as notas dela, então o representante não mexe nas do professor).
create policy insercao on avaliacao for insert to acadly_app
    with check (criado_por = app.usuario_atual() and app.pode_publicar_na_turma(turma_id));
create policy alteracao on avaliacao for update to acadly_app
    using (app.pode_ensinar(turma_id) or (criado_por = app.usuario_atual() and app.eh_representante(turma_id)))
    with check (app.pode_ensinar(turma_id) or (criado_por = app.usuario_atual() and app.eh_representante(turma_id)));
create policy remocao on avaliacao for delete to acadly_app
    using (app.pode_ensinar(turma_id) or (criado_por = app.usuario_atual() and app.eh_representante(turma_id)));

-- Notas, faltas e o histórico de risco são do estudante: nem o professor nem o
-- administrador leem esses registros individuais (veem só agregados, por funções).
create policy propria on nota for all to acadly_app
    using (aluno_id = app.usuario_atual())
    with check (
        aluno_id = app.usuario_atual()
        and avaliacao_id in (select a.id from avaliacao a where a.turma_id in (select app.turmas_matriculadas()))
    );

create policy propria on falta for all to acadly_app
    using (matricula_id in (select id from matricula where aluno_id = app.usuario_atual()))
    with check (matricula_id in (select id from matricula where aluno_id = app.usuario_atual()));

-- -----------------------------------------------------------------------------
-- Organização
-- -----------------------------------------------------------------------------
create policy propria on tarefa for all to acadly_app
    using (aluno_id = app.usuario_atual())
    with check (aluno_id = app.usuario_atual()
                and (turma_id is null or turma_id in (select app.turmas_matriculadas())));

create policy leitura on evento for select to acadly_app
    using ((turma_id is null and dono_id is null)
           or dono_id = app.usuario_atual()
           or turma_id in (select app.turmas_visiveis())
           or app.eh_admin());
create policy insercao on evento for insert to acadly_app
    with check (criado_por = app.usuario_atual() and (
        (dono_id = app.usuario_atual() and turma_id is null)
        or (turma_id is not null and app.pode_publicar_na_turma(turma_id))
        or (turma_id is null and dono_id is null and app.eh_admin())
    ));
create policy alteracao on evento for update to acadly_app
    using (criado_por = app.usuario_atual() or app.eh_admin())
    with check (criado_por = app.usuario_atual() or app.eh_admin());
create policy remocao on evento for delete to acadly_app
    using (criado_por = app.usuario_atual() or app.eh_admin());

create policy leitura on aviso for select to acadly_app
    using (turma_id is null or turma_id in (select app.turmas_visiveis()) or app.eh_admin());
create policy insercao on aviso for insert to acadly_app
    with check (autor_id = app.usuario_atual() and (
        (turma_id is not null and app.pode_publicar_na_turma(turma_id))
        or (turma_id is null and app.eh_admin())
    ));
create policy alteracao on aviso for update to acadly_app
    using (autor_id = app.usuario_atual() or app.eh_admin())
    with check (autor_id = app.usuario_atual() or app.eh_admin());
create policy remocao on aviso for delete to acadly_app
    using (autor_id = app.usuario_atual() or app.eh_admin());

create policy propria on leitura_aviso for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual() and aviso_id in (select id from aviso));

create policy propria on notificacao for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual());
-- O administrador avisa o usuário de uma decisão (ex.: perfil de professor validado).
create policy aviso_admin on notificacao for insert to acadly_app
    with check (app.eh_admin());

-- -----------------------------------------------------------------------------
-- Estudos
-- -----------------------------------------------------------------------------
create policy propria on sessao_estudo for all to acadly_app
    using (aluno_id = app.usuario_atual())
    with check (aluno_id = app.usuario_atual()
                and (turma_id is null or turma_id in (select app.turmas_matriculadas())));

create policy leitura on material for select to acadly_app
    using (turma_id in (select app.turmas_visiveis()) or app.eh_admin());
create policy insercao on material for insert to acadly_app
    with check (autor_id = app.usuario_atual() and app.pode_ensinar(turma_id));
create policy alteracao on material for update to acadly_app
    using (autor_id = app.usuario_atual() or app.eh_admin())
    with check (autor_id = app.usuario_atual() or app.eh_admin());
create policy remocao on material for delete to acadly_app
    using (autor_id = app.usuario_atual() or app.eh_admin());

create policy leitura on trecho_material for select to acadly_app
    using (material_id in (select id from material));
create policy escrita on trecho_material for all to acadly_app
    using (material_id in (select id from material where autor_id = app.usuario_atual()) or app.eh_admin())
    with check (material_id in (select id from material where autor_id = app.usuario_atual()) or app.eh_admin());

create policy propria on interacao_ia for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual());

-- -----------------------------------------------------------------------------
-- Recursos complementares
-- -----------------------------------------------------------------------------
create policy propria on atividade_complementar for all to acadly_app
    using (aluno_id = app.usuario_atual())
    with check (aluno_id = app.usuario_atual());

create policy leitura on reserva for select to acadly_app
    using (usuario_id = app.usuario_atual() or app.eh_admin());
create policy insercao on reserva for insert to acadly_app
    with check (usuario_id = app.usuario_atual());
create policy alteracao on reserva for update to acadly_app
    using (usuario_id = app.usuario_atual() or app.eh_admin())
    with check (usuario_id = app.usuario_atual() or app.eh_admin());

-- -----------------------------------------------------------------------------
-- Ciência de dados, LGPD e auditoria
-- -----------------------------------------------------------------------------
-- Histórico de predições: o estudante lê e a API acrescenta novas; ninguém altera nem apaga.
create policy leitura on predicao_risco for select to acadly_app
    using (matricula_id in (select id from matricula where aluno_id = app.usuario_atual()));
create policy insercao on predicao_risco for insert to acadly_app
    with check (matricula_id in (select id from matricula where aluno_id = app.usuario_atual()));

create policy propria on solicitacao_lgpd for select to acadly_app
    using (usuario_id = app.usuario_atual() or app.eh_admin());
create policy abertura on solicitacao_lgpd for insert to acadly_app
    with check (usuario_id = app.usuario_atual());
create policy atendimento on solicitacao_lgpd for update to acadly_app
    using (app.eh_admin()) with check (app.eh_admin());

create policy leitura_admin on log_auditoria for select to acadly_app using (app.eh_admin());

-- -----------------------------------------------------------------------------
-- O próprio usuário edita o cadastro, mas não promove o próprio papel.
-- -----------------------------------------------------------------------------
-- Vale para alterações feitas pela API em nome do usuário logado (papel acadly_app).
-- Funções do próprio banco que rodam como dono (security definer, ex.: pedido de
-- perfil de professor) e o seed não passam por esta trava.
create or replace function app.proteger_usuario() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
    if current_user = 'acadly_app' and not app.eh_admin() and (
        new.papel is distinct from old.papel
        or new.professor_validado is distinct from old.professor_validado
        or new.ativo is distinct from old.ativo
        or (old.ra is not null and new.ra is distinct from old.ra)
        or new.email is distinct from old.email
        or new.auth_id is distinct from old.auth_id
    ) then
        raise exception 'Só o administrador altera papel, validação, RA já cadastrado, e-mail ou status.' using errcode = '42501';
    end if;
    return new;
end $$;

create trigger proteger_usuario before update on usuario
    for each row execute function app.proteger_usuario();
