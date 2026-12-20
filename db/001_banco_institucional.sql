-- =============================================================================
-- Acadly · Banco institucional representado (schema "inst")
--
-- Representa o sistema acadêmico da faculdade com registros FICTÍCIOS: alunos,
-- docentes, turmas, matrículas, notas, faltas, horas complementares, calendário,
-- espaços e contatos. Não é uma conexão com a UNIP real.
--
-- O Acadly só CONSULTA estes dados (permissão de leitura, ver 004_seguranca.sql).
-- Quem grava aqui é a própria "instituição": nesta demonstração, o script de
-- dados (server/seed.ts). O banco próprio do Acadly fica no schema public
-- (002_banco_acadly.sql). Os dois domínios estão no mesmo PostgreSQL, mas
-- separados por schema e por permissões.
-- =============================================================================

create extension if not exists btree_gist;   -- regra de não sobreposição nas reservas oficiais
create extension if not exists pg_trgm;      -- similaridade de texto (assistente)
create extension if not exists unaccent;     -- busca sem acento
-- No Supabase as extensões costumam ficar no schema "extensions"; as funções do
-- Acadly procuram em public e extensions (search_path), então funcionam nos dois casos.

create schema if not exists inst;
comment on schema inst is 'Banco institucional representado: dados acadêmicos oficiais fictícios. Somente leitura para o Acadly.';

-- -----------------------------------------------------------------------------
-- Estrutura acadêmica
-- -----------------------------------------------------------------------------
create table inst.instituicao (
    id    smallint generated always as identity primary key,
    nome  text not null,
    sigla text not null unique
);

create table inst.curso (
    id                             smallint generated always as identity primary key,
    instituicao_id                 smallint not null references inst.instituicao (id),
    nome                           text not null,
    sigla                          text not null,
    total_semestres                smallint not null default 8,
    horas_complementares_exigidas  smallint not null default 200,
    unique (instituicao_id, sigla)
);

create table inst.periodo_letivo (
    id      smallint generated always as identity primary key,
    codigo  text not null unique,                    -- ex.: 2026/2
    inicio  date not null,
    fim     date not null,
    semanas smallint not null default 20,
    check (fim > inicio)
);

-- -----------------------------------------------------------------------------
-- Pessoas com vínculo institucional. O e-mail institucional é o que liga a
-- conta do Acadly ao cadastro da faculdade.
-- -----------------------------------------------------------------------------
create table inst.aluno (
    id                   integer generated always as identity primary key,
    ra                   text not null unique,
    nome                 text not null,
    email_institucional  text not null unique check (email_institucional = lower(email_institucional)),
    curso_id             smallint not null references inst.curso (id),
    semestre_atual       smallint check (semestre_atual between 1 and 12),
    situacao             text not null default 'ativo' check (situacao in ('ativo', 'trancado', 'formado'))
);

create table inst.docente (
    id                   integer generated always as identity primary key,
    registro             text not null unique,       -- matrícula funcional
    nome                 text not null,
    email_institucional  text not null unique check (email_institucional = lower(email_institucional)),
    ativo                boolean not null default true
);

create table inst.disciplina (
    id                 smallint generated always as identity primary key,
    curso_id           smallint not null references inst.curso (id),
    codigo             text not null unique,
    nome               text not null,
    sigla              text not null,
    semestre_sugerido  smallint,
    total_aulas        smallint not null default 40 check (total_aulas > 0),
    limite_faltas      smallint generated always as ((total_aulas / 4)::smallint) stored,  -- 25% das aulas
    anterior_id        smallint references inst.disciplina (id)   -- disciplina da mesma trilha no semestre anterior
);

create table inst.turma (
    id             integer generated always as identity primary key,
    disciplina_id  smallint not null references inst.disciplina (id),
    periodo_id     smallint not null references inst.periodo_letivo (id),
    codigo         text not null,                    -- ex.: SI4N
    turno          text not null default 'noturno' check (turno in ('matutino', 'vespertino', 'noturno')),
    docente_id     integer references inst.docente (id),
    unique (disciplina_id, periodo_id, codigo)
);

create table inst.matricula (
    id           integer generated always as identity primary key,
    aluno_id     integer not null references inst.aluno (id) on delete cascade,
    turma_id     integer not null references inst.turma (id) on delete cascade,
    situacao     text not null default 'cursando' check (situacao in ('cursando', 'aprovado', 'reprovado', 'trancado')),
    media_final  numeric(4, 2) check (media_final between 0 and 10),
    unique (aluno_id, turma_id)
);

create table inst.horario_aula (
    id          integer generated always as identity primary key,
    turma_id    integer not null references inst.turma (id) on delete cascade,
    dia_semana  smallint not null check (dia_semana between 1 and 7),   -- 1 = segunda-feira (ISO)
    inicio      time not null,
    fim         time not null,
    sala        text not null,
    check (fim > inicio)
);

-- -----------------------------------------------------------------------------
-- Desempenho oficial: avaliações, notas e faltas lançadas pela faculdade
-- -----------------------------------------------------------------------------
create table inst.avaliacao (
    id        integer generated always as identity primary key,
    turma_id  integer not null references inst.turma (id) on delete cascade,
    titulo    text not null,                         -- P1, P2, Trabalho...
    tipo      text not null check (tipo in ('prova', 'trabalho', 'atividade')),
    data      date,
    peso      numeric(4, 2) not null default 1 check (peso > 0),
    sala      text,
    unique (turma_id, titulo)
);

create table inst.nota (
    id            integer generated always as identity primary key,
    avaliacao_id  integer not null references inst.avaliacao (id) on delete cascade,
    matricula_id  integer not null references inst.matricula (id) on delete cascade,
    valor         numeric(4, 2) not null check (valor between 0 and 10),
    lancada_em    timestamptz not null default now(),
    unique (avaliacao_id, matricula_id)
);

create table inst.falta (
    id            integer generated always as identity primary key,
    matricula_id  integer not null references inst.matricula (id) on delete cascade,
    data          date not null,
    quantidade    smallint not null default 1 check (quantidade between 1 and 4),   -- aulas perdidas no dia
    justificada   boolean not null default false,
    lancada_em    timestamptz not null default now(),
    unique (matricula_id, data)
);

-- -----------------------------------------------------------------------------
-- Horas complementares homologadas pela faculdade
-- -----------------------------------------------------------------------------
create table inst.categoria_atividade (
    id          smallint generated always as identity primary key,
    nome        text not null unique,
    meta_horas  smallint not null check (meta_horas > 0),
    cor         text not null default '#4F46E5'
);

create table inst.atividade_complementar (
    id            integer generated always as identity primary key,
    aluno_id      integer not null references inst.aluno (id) on delete cascade,
    categoria_id  smallint not null references inst.categoria_atividade (id),
    descricao     text not null check (length(descricao) between 1 and 200),
    horas         numeric(5, 1) not null check (horas > 0 and horas <= 200),
    data          date not null
);

-- -----------------------------------------------------------------------------
-- Calendário acadêmico (provas, entregas, eventos e prazos da faculdade)
-- -----------------------------------------------------------------------------
create table inst.evento (
    id            integer generated always as identity primary key,
    titulo        text not null,
    tipo          text not null check (tipo in ('prova', 'entrega', 'financeiro', 'evento', 'feriado')),
    inicio        timestamptz not null,
    fim           timestamptz,
    local         text,
    turma_id      integer references inst.turma (id) on delete cascade,        -- nulo = evento de toda a faculdade
    avaliacao_id  integer references inst.avaliacao (id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- Espaços e ocupação oficial (sistema de reservas da faculdade)
-- -----------------------------------------------------------------------------
create table inst.espaco (
    id          smallint generated always as identity primary key,
    nome        text not null unique,
    tipo        text not null check (tipo in ('laboratorio', 'sala_estudo', 'sala_reuniao', 'auditorio')),
    capacidade  smallint not null check (capacidade > 0),
    bloco       text,
    abre        time not null default '08:00',
    fecha       time not null default '22:00',
    ativo       boolean not null default true,
    check (fecha > abre)
);

create table inst.reserva_espaco (
    id          integer generated always as identity primary key,
    espaco_id   smallint not null references inst.espaco (id),
    inicio      timestamptz not null,
    fim         timestamptz not null,
    finalidade  text,
    check (fim > inicio),
    -- A faculdade não registra duas reservas no mesmo espaço e horário.
    constraint reserva_sem_conflito exclude using gist (
        espaco_id with =,
        tstzrange(inicio, fim) with &&
    )
);

-- -----------------------------------------------------------------------------
-- Guia de contatos dos setores
-- -----------------------------------------------------------------------------
create table inst.contato (
    id        smallint generated always as identity primary key,
    nome      text not null,
    setor     text not null,
    telefone  text,
    ramal     text,
    email     text,
    horario   text,
    ativo     boolean not null default true
);

-- -----------------------------------------------------------------------------
-- Índices das consultas mais frequentes
-- -----------------------------------------------------------------------------
create index on inst.turma (docente_id);
create index on inst.turma (periodo_id);
create index on inst.matricula (turma_id);
create index on inst.horario_aula (turma_id);
create index on inst.avaliacao (turma_id);
create index on inst.nota (matricula_id);
create index on inst.falta (matricula_id, data);
create index on inst.atividade_complementar (aluno_id);
create index on inst.evento (turma_id, inicio);
create index on inst.evento (inicio);
create index on inst.reserva_espaco (espaco_id, inicio);
