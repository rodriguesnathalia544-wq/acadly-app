-- =============================================================================
-- Acadly · Controle de acesso no banco (permissões + RLS)
--
-- A API conecta com o usuário dono do banco e, a cada requisição, executa
-- SET LOCAL ROLE acadly_app. A partir daí:
--   * no banco institucional (schema inst) o Acadly só tem permissão de LEITURA,
--     e cada pessoa só enxerga os registros dos próprios vínculos;
--   * no banco do Acadly (schema public) as políticas de RLS decidem o que cada
--     um lê e grava.
-- Assim, nem uma tela nem uma chamada direta à API consegue alterar nota, falta,
-- matrícula, horas complementares ou qualquer outro registro oficial.
-- =============================================================================

do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'acadly_app') then
        create role acadly_app nologin;
    end if;
end $$;

grant acadly_app to current_user;

grant usage on schema public, app, inst to acadly_app;

-- Banco institucional: somente leitura.
grant select on all tables in schema inst to acadly_app;

-- Banco do Acadly: leitura e escrita, filtradas pelas políticas abaixo.
grant select, insert, update, delete on all tables in schema public to acadly_app;
grant usage, select on all sequences in schema public to acadly_app;
grant execute on all functions in schema app to acadly_app;

revoke insert, update, delete on log_auditoria from acadly_app;     -- o log só é escrito pelo gatilho
revoke insert, update, delete on modelo_preditivo from acadly_app;  -- o modelo é registrado pelo sistema
revoke all on migracao from acadly_app;                             -- controle interno das migrações

-- -----------------------------------------------------------------------------
-- Liga a RLS em todas as tabelas dos dois domínios
-- -----------------------------------------------------------------------------
do $$
declare
    t text;
begin
    foreach t in array array[
        'inst.instituicao', 'inst.curso', 'inst.periodo_letivo', 'inst.aluno', 'inst.docente', 'inst.disciplina',
        'inst.turma', 'inst.matricula', 'inst.horario_aula', 'inst.avaliacao', 'inst.nota', 'inst.falta',
        'inst.categoria_atividade', 'inst.atividade_complementar', 'inst.evento', 'inst.espaco',
        'inst.reserva_espaco', 'inst.contato',
        'public.usuario', 'public.evento_pessoal', 'public.tarefa', 'public.sessao_estudo', 'public.aviso',
        'public.leitura_aviso', 'public.notificacao', 'public.material', 'public.arquivo_material',
        'public.trecho_material', 'public.base_conhecimento', 'public.interacao_assistente',
        'public.solicitacao_reserva', 'public.modelo_preditivo', 'public.predicao_risco',
        'public.solicitacao_lgpd', 'public.log_auditoria'
    ] loop
        execute format('alter table %s enable row level security', t);
    end loop;
end $$;

-- =============================================================================
-- Banco institucional: só políticas de leitura (não existe política de escrita)
-- =============================================================================
create policy leitura on inst.instituicao          for select to acadly_app using (true);
create policy leitura on inst.curso                for select to acadly_app using (true);
create policy leitura on inst.periodo_letivo       for select to acadly_app using (true);
create policy leitura on inst.disciplina           for select to acadly_app using (true);
create policy leitura on inst.categoria_atividade  for select to acadly_app using (true);
create policy leitura on inst.contato              for select to acadly_app using (ativo);

-- Cada pessoa vê só o próprio cadastro.
create policy proprio on inst.aluno   for select to acadly_app using (id = app.aluno_atual());
create policy proprio on inst.docente for select to acadly_app using (id = app.docente_atual());

-- Turmas, horários, avaliações e calendário: só das turmas em que a pessoa estuda ou leciona.
create policy vinculo on inst.turma        for select to acadly_app using (id in (select app.turmas_visiveis()));
create policy vinculo on inst.horario_aula for select to acadly_app using (turma_id in (select app.turmas_visiveis()));
create policy vinculo on inst.avaliacao    for select to acadly_app using (turma_id in (select app.turmas_visiveis()));
create policy vinculo on inst.evento       for select to acadly_app
    using (turma_id is null or turma_id in (select app.turmas_visiveis()));

-- Matrículas, notas, faltas e horas: só do próprio estudante. O professor vê
-- apenas números agregados, pela função app.agregados_turma.
create policy proprio on inst.matricula              for select to acadly_app using (aluno_id = app.aluno_atual());
create policy proprio on inst.nota                   for select to acadly_app using (matricula_id in (select app.matriculas_proprias()));
create policy proprio on inst.falta                  for select to acadly_app using (matricula_id in (select app.matriculas_proprias()));
create policy proprio on inst.atividade_complementar for select to acadly_app using (aluno_id = app.aluno_atual());

-- Espaços e ocupação oficial: só professores consultam (a reserva é recurso docente).
create policy docente on inst.espaco         for select to acadly_app using (ativo and app.papel_atual() = 'professor');
create policy docente on inst.reserva_espaco for select to acadly_app using (app.papel_atual() = 'professor');

-- =============================================================================
-- Banco do Acadly
-- =============================================================================

-- Contas: cada um lê a própria; o administrador lista, ativa/desativa e exclui contas do Acadly.
create policy leitura on usuario for select to acadly_app
    using (id = app.usuario_atual() or app.eh_admin());
create policy gestao_admin on usuario for update to acadly_app
    using (app.eh_admin()) with check (app.eh_admin());
create policy exclusao_admin on usuario for delete to acadly_app
    using (app.eh_admin() and id <> app.usuario_atual());

-- Organização pessoal: só o dono.
create policy proprio on evento_pessoal for all to acadly_app
    using (dono_id = app.usuario_atual())
    with check (dono_id = app.usuario_atual());

create policy proprio on tarefa for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual()
                and (turma_id is null or turma_id in (select app.turmas_matriculadas())));

create policy proprio on sessao_estudo for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual()
                and (turma_id is null or turma_id in (select app.turmas_matriculadas())));

-- Avisos: a turma lê; só o professor da turma publica, altera ou apaga os próprios.
create policy leitura on aviso for select to acadly_app
    using (turma_id in (select app.turmas_visiveis()));
create policy insercao on aviso for insert to acadly_app
    with check (autor_id = app.usuario_atual() and app.pode_ensinar(turma_id));
create policy alteracao on aviso for update to acadly_app
    using (autor_id = app.usuario_atual())
    with check (autor_id = app.usuario_atual() and app.pode_ensinar(turma_id));
create policy remocao on aviso for delete to acadly_app
    using (autor_id = app.usuario_atual());

create policy propria on leitura_aviso for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual() and aviso_id in (select id from aviso));

create policy propria on notificacao for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual());
-- O administrador avisa o usuário de uma decisão (ex.: solicitação LGPD atendida).
create policy aviso_admin on notificacao for insert to acadly_app
    with check (app.eh_admin());

-- Materiais: a turma lê; só o professor da turma publica e apaga os próprios.
create policy leitura on material for select to acadly_app
    using (turma_id in (select app.turmas_visiveis()));
create policy insercao on material for insert to acadly_app
    with check (autor_id = app.usuario_atual() and app.pode_ensinar(turma_id));
create policy alteracao on material for update to acadly_app
    using (autor_id = app.usuario_atual())
    with check (autor_id = app.usuario_atual() and app.pode_ensinar(turma_id));
create policy remocao on material for delete to acadly_app
    using (autor_id = app.usuario_atual());

create policy leitura on arquivo_material for select to acadly_app
    using (material_id in (select id from material));
create policy escrita on arquivo_material for insert to acadly_app
    with check (material_id in (select id from material where autor_id = app.usuario_atual()));

create policy leitura on trecho_material for select to acadly_app
    using (material_id in (select id from material));
create policy escrita on trecho_material for all to acadly_app
    using (material_id in (select id from material where autor_id = app.usuario_atual()))
    with check (material_id in (select id from material where autor_id = app.usuario_atual()));

-- Base de conhecimento do assistente: todos leem as ativas; o administrador mantém.
create policy leitura on base_conhecimento for select to acadly_app
    using (ativo or app.eh_admin());
create policy escrita_admin on base_conhecimento for all to acadly_app
    using (app.eh_admin()) with check (app.eh_admin());

create policy propria on interacao_assistente for all to acadly_app
    using (usuario_id = app.usuario_atual())
    with check (usuario_id = app.usuario_atual());

-- Pedidos de reserva: só professores pedem; cada um vê os próprios. Não há
-- alteração nem cancelamento pelo Acadly: a decisão é da faculdade.
create policy leitura on solicitacao_reserva for select to acadly_app
    using (solicitante_id = app.usuario_atual());
create policy insercao on solicitacao_reserva for insert to acadly_app
    with check (solicitante_id = app.usuario_atual() and app.papel_atual() = 'professor');

-- Modelo e predições.
create policy leitura on modelo_preditivo for select to acadly_app using (true);
create policy leitura on predicao_risco for select to acadly_app
    using (usuario_id = app.usuario_atual());
create policy insercao on predicao_risco for insert to acadly_app
    with check (usuario_id = app.usuario_atual() and matricula_id in (select app.matriculas_proprias()));

-- LGPD: estudantes e professores pedem acesso aos dados ou exclusão da conta;
-- o administrador também pode pedir correção e portabilidade, e atende os pedidos.
create policy propria on solicitacao_lgpd for select to acadly_app
    using (usuario_id = app.usuario_atual() or app.eh_admin());
create policy abertura on solicitacao_lgpd for insert to acadly_app
    with check (usuario_id = app.usuario_atual() and (app.eh_admin() or tipo in ('acesso', 'exclusao')));
create policy atendimento on solicitacao_lgpd for update to acadly_app
    using (app.eh_admin()) with check (app.eh_admin());

create policy leitura_admin on log_auditoria for select to acadly_app using (app.eh_admin());

-- -----------------------------------------------------------------------------
-- Nem o administrador muda e-mail, papel ou vínculo institucional de uma conta:
-- esses dados vêm da faculdade. Pela API só se altera "ativo".
-- -----------------------------------------------------------------------------
create or replace function app.proteger_usuario() returns trigger
language plpgsql set search_path = public, inst, extensions as $$
begin
    if current_user = 'acadly_app' and (
        new.papel is distinct from old.papel
        or new.aluno_id is distinct from old.aluno_id
        or new.docente_id is distinct from old.docente_id
        or new.email is distinct from old.email
        or new.nome is distinct from old.nome
        or new.auth_id is distinct from old.auth_id
    ) then
        raise exception 'Sem permissão: e-mail, papel e vínculo vêm do cadastro da faculdade.' using errcode = '42501';
    end if;
    return new;
end $$;

create trigger proteger_usuario before update on usuario
    for each row execute function app.proteger_usuario();
