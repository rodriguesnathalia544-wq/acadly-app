-- =============================================================================
-- Acadly · Esquema do banco de dados (PostgreSQL 15 ou superior)
-- Roda igual no PGlite (ambiente local) e em um PostgreSQL gerenciado (ex.: Supabase).
-- =============================================================================

create extension if not exists btree_gist;   -- restrição de exclusão nas reservas
create extension if not exists pg_trgm;      -- similaridade de texto (assistente)
create extension if not exists unaccent;     -- busca sem acento
-- No Supabase as extensões costumam ficar no schema "extensions"; as funções do
-- Acadly procuram em public e extensions (search_path), então funcionam nos dois casos.

create schema if not exists app;             -- funções de apoio (segurança, regras)

-- -----------------------------------------------------------------------------
-- Instituição, curso e período letivo
-- -----------------------------------------------------------------------------
create table instituicao (
    id    smallint generated always as identity primary key,
    nome  text not null,
    sigla text not null unique
);

create table curso (
    id                             smallint generated always as identity primary key,
    instituicao_id                 smallint not null references instituicao (id),
    nome                           text not null,
    sigla                          text not null,
    total_semestres                smallint not null default 8,
    horas_complementares_exigidas  smallint not null default 200,
    unique (instituicao_id, sigla)
);

create table periodo_letivo (
    id      smallint generated always as identity primary key,
    codigo  text not null unique,                    -- ex.: 2026/2
    inicio  date not null,
    fim     date not null,
    semanas smallint not null default 16,
    check (fim > inicio)
);

-- -----------------------------------------------------------------------------
-- Usuários: estudante, professor e administrador.
-- O representante de turma é um estudante com a marcação na matrícula.
-- -----------------------------------------------------------------------------
create table usuario (
    id                  uuid primary key default gen_random_uuid(),
    nome                text not null,
    email               text not null unique,
    papel               text not null check (papel in ('estudante', 'professor', 'administrador')),
    ra                  text unique,
    curso_id            smallint references curso (id),
    semestre_atual      smallint check (semestre_atual between 1 and 12),
    professor_validado  boolean not null default false,
    ativo               boolean not null default true,
    auth_id             text unique,                 -- conta de login (tabela auth_user, criada em 004_autenticacao.sql)
    criado_em           timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Disciplinas, turmas, matrículas e horários
-- -----------------------------------------------------------------------------
create table disciplina (
    id                 smallint generated always as identity primary key,
    curso_id           smallint not null references curso (id),
    codigo             text not null unique,
    nome               text not null,
    sigla              text not null,
    semestre_sugerido  smallint,
    total_aulas        smallint not null default 40 check (total_aulas > 0),
    limite_faltas      smallint generated always as ((total_aulas / 4)::smallint) stored,  -- 25% das aulas
    anterior_id        smallint references disciplina (id)   -- disciplina da mesma trilha no semestre anterior
);

create table turma (
    id              integer generated always as identity primary key,
    disciplina_id   smallint not null references disciplina (id),
    periodo_id      smallint not null references periodo_letivo (id),
    codigo          text not null,                   -- ex.: SI4N
    turno           text not null default 'noturno' check (turno in ('matutino', 'vespertino', 'noturno')),
    professor_id    uuid references usuario (id) on delete set null,
    codigo_convite  text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
    unique (disciplina_id, periodo_id, codigo)
);

create table matricula (
    id             integer generated always as identity primary key,
    aluno_id       uuid not null references usuario (id) on delete cascade,
    turma_id       integer not null references turma (id) on delete cascade,
    representante  boolean not null default false,
    situacao       text not null default 'cursando' check (situacao in ('cursando', 'aprovado', 'reprovado', 'trancado')),
    media_final    numeric(4, 2) check (media_final between 0 and 10),
    unique (aluno_id, turma_id)
);

create table horario_aula (
    id          integer generated always as identity primary key,
    turma_id    integer not null references turma (id) on delete cascade,
    dia_semana  smallint not null check (dia_semana between 1 and 7),   -- 1 = segunda-feira (ISO)
    inicio      time not null,
    fim         time not null,
    sala        text not null,
    check (fim > inicio)
);

-- -----------------------------------------------------------------------------
-- Desempenho: avaliações, notas e faltas (registradas pelo próprio estudante)
-- -----------------------------------------------------------------------------
create table avaliacao (
    id          integer generated always as identity primary key,
    turma_id    integer not null references turma (id) on delete cascade,
    titulo      text not null,                       -- P1, P2, Trabalho...
    tipo        text not null check (tipo in ('prova', 'trabalho', 'atividade')),
    data        date,
    peso        numeric(4, 2) not null default 1 check (peso > 0),
    sala        text,
    criado_por  uuid references usuario (id) on delete set null,
    unique (turma_id, titulo)
);

create table nota (
    id             integer generated always as identity primary key,
    avaliacao_id   integer not null references avaliacao (id) on delete cascade,
    aluno_id       uuid not null references usuario (id) on delete cascade,
    valor          numeric(4, 2) not null check (valor between 0 and 10),
    registrada_em  timestamptz not null default now(),
    unique (avaliacao_id, aluno_id)
);

create table falta (
    id             integer generated always as identity primary key,
    matricula_id   integer not null references matricula (id) on delete cascade,
    data           date not null,
    quantidade     smallint not null default 1 check (quantidade between 1 and 4),   -- aulas perdidas no dia
    justificada    boolean not null default false,
    registrada_em  timestamptz not null default now(),
    unique (matricula_id, data)
);

-- -----------------------------------------------------------------------------
-- Organização: tarefas, eventos, avisos e notificações
-- -----------------------------------------------------------------------------
create table tarefa (
    id                integer generated always as identity primary key,
    aluno_id          uuid not null references usuario (id) on delete cascade,
    turma_id          integer references turma (id) on delete set null,
    titulo            text not null check (length(titulo) between 1 and 200),
    disciplina_texto  text,                          -- quando não é uma turma do Acadly (ex.: Estágio)
    prazo             date,
    prioridade        text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
    concluida         boolean not null default false,
    criada_em         timestamptz not null default now(),
    concluida_em      timestamptz
);

create table evento (
    id            integer generated always as identity primary key,
    titulo        text not null,
    tipo          text not null check (tipo in ('prova', 'entrega', 'financeiro', 'evento', 'pessoal')),
    inicio        timestamptz not null,
    fim           timestamptz,
    local         text,
    turma_id      integer references turma (id) on delete cascade,      -- evento da turma
    dono_id       uuid references usuario (id) on delete cascade,       -- evento pessoal
    avaliacao_id  integer references avaliacao (id) on delete cascade,
    criado_por    uuid references usuario (id) on delete set null,
    criado_em     timestamptz not null default now(),
    check (not (turma_id is not null and dono_id is not null))
    -- turma_id e dono_id nulos = evento institucional
);

create table aviso (
    id            integer generated always as identity primary key,
    turma_id      integer references turma (id) on delete cascade,      -- nulo = aviso institucional
    autor_id      uuid references usuario (id) on delete set null,   -- nulo = conta excluída (LGPD)
    titulo        text not null check (length(titulo) between 1 and 120),
    mensagem      text not null check (length(mensagem) between 1 and 2000),
    tipo          text not null default 'info' check (tipo in ('urgente', 'aviso', 'info')),
    origem        text,                              -- ex.: Teams, Portal, Coordenação
    publicado_em  timestamptz not null default now(),
    expira_em     timestamptz
);

create table leitura_aviso (
    aviso_id    integer not null references aviso (id) on delete cascade,
    usuario_id  uuid not null references usuario (id) on delete cascade,
    lido_em     timestamptz not null default now(),
    primary key (aviso_id, usuario_id)
);

create table notificacao (
    id             bigint generated always as identity primary key,
    usuario_id     uuid not null references usuario (id) on delete cascade,
    tipo           text not null check (tipo in ('urgente', 'aviso', 'info')),
    titulo         text not null,
    mensagem       text not null,
    origem         text not null check (origem in ('prazo', 'risco', 'sistema')),
    referencia_id  integer,
    criada_em      timestamptz not null default now(),
    lida_em        timestamptz
);

-- -----------------------------------------------------------------------------
-- Estudos: sessões de estudo, materiais, trechos e interações com o assistente
-- -----------------------------------------------------------------------------
create table sessao_estudo (
    id           integer generated always as identity primary key,
    aluno_id     uuid not null references usuario (id) on delete cascade,
    turma_id     integer references turma (id) on delete set null,
    inicio       timestamptz not null,
    duracao_min  smallint not null check (duracao_min between 1 and 600),
    origem       text not null default 'pomodoro' check (origem in ('pomodoro', 'manual'))
);

create table material (
    id            integer generated always as identity primary key,
    turma_id      integer not null references turma (id) on delete cascade,
    autor_id      uuid references usuario (id) on delete set null,   -- nulo = conta excluída (LGPD)
    titulo        text not null,
    arquivo_nome  text,
    publicado_em  timestamptz not null default now(),
    status        text not null default 'pronto' check (status in ('processando', 'pronto'))
);

create table trecho_material (
    id           integer generated always as identity primary key,
    material_id  integer not null references material (id) on delete cascade,
    numero       smallint not null,                  -- número do slide ou da página
    titulo       text not null,
    texto        text not null,
    ponto_prova  boolean not null default false,
    pergunta     text,
    resposta     text,
    unique (material_id, numero)
);

create table base_conhecimento (
    id              integer generated always as identity primary key,
    categoria       text not null,
    palavras_chave  text[] not null,
    resposta        text not null,
    ativo           boolean not null default true,
    atualizado_por  uuid references usuario (id) on delete set null,
    atualizado_em   timestamptz not null default now()
);

create table interacao_ia (
    id          bigint generated always as identity primary key,
    usuario_id  uuid not null references usuario (id) on delete cascade,
    canal       text not null check (canal in ('chatbot', 'dashboard')),
    pergunta    text not null,
    resposta    text not null,
    fontes      jsonb not null default '[]',
    turma_id    integer references turma (id) on delete set null,
    criada_em   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Recursos complementares: horas complementares, espaços, reservas e contatos
-- -----------------------------------------------------------------------------
create table categoria_atividade (
    id          smallint generated always as identity primary key,
    nome        text not null unique,
    meta_horas  smallint not null check (meta_horas > 0),
    cor         text not null default '#4F46E5'
);

create table atividade_complementar (
    id            integer generated always as identity primary key,
    aluno_id      uuid not null references usuario (id) on delete cascade,
    categoria_id  smallint not null references categoria_atividade (id),
    descricao     text not null check (length(descricao) between 1 and 200),
    horas         numeric(5, 1) not null check (horas > 0 and horas <= 200),
    data          date not null,
    comprovante   text,
    criada_em     timestamptz not null default now()
);

create table espaco (
    id          smallint generated always as identity primary key,
    nome        text not null unique,
    tipo        text not null check (tipo in ('laboratorio', 'sala_estudo', 'sala_reuniao')),
    capacidade  smallint not null check (capacidade > 0),
    bloco       text,
    abre        time not null default '08:00',
    fecha       time not null default '22:00',
    ativo       boolean not null default true,
    check (fecha > abre)
);

create table reserva (
    id          integer generated always as identity primary key,
    espaco_id   smallint not null references espaco (id),
    usuario_id  uuid not null references usuario (id) on delete cascade,
    inicio      timestamptz not null,
    fim         timestamptz not null,
    status      text not null default 'confirmada' check (status in ('confirmada', 'cancelada')),
    motivo      text,
    criada_em   timestamptz not null default now(),
    check (fim > inicio),
    -- Dois agendamentos confirmados não podem ocupar o mesmo espaço no mesmo intervalo.
    constraint reserva_sem_conflito exclude using gist (
        espaco_id with =,
        tstzrange(inicio, fim) with &&
    ) where (status = 'confirmada')
);

create table contato_institucional (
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
-- Ciência de dados: modelo preditivo e predições de risco
-- -----------------------------------------------------------------------------
create table modelo_preditivo (
    id           smallint generated always as identity primary key,
    nome         text not null,
    versao       text not null,
    algoritmo    text not null,
    variaveis    jsonb not null,
    parametros   jsonb not null,
    metricas     jsonb not null,
    base_treino  text not null,
    treinado_em  timestamptz not null,
    ativo        boolean not null default false,
    unique (nome, versao)
);
create unique index modelo_preditivo_um_ativo on modelo_preditivo (nome) where ativo;

create table predicao_risco (
    id             bigint generated always as identity primary key,
    matricula_id   integer not null references matricula (id) on delete cascade,
    modelo_id      smallint not null references modelo_preditivo (id),
    variante       text not null check (variante in ('A', 'B')),     -- A = sem nota; B = com a nota da P1
    probabilidade  numeric(5, 4) not null check (probabilidade between 0 and 1),
    nivel          text not null check (nivel in ('baixo', 'medio', 'alto')),
    entradas       jsonb not null,
    fatores        jsonb not null,
    calculada_em   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Administração, LGPD e sessões da API
-- -----------------------------------------------------------------------------
create table solicitacao_lgpd (
    id             integer generated always as identity primary key,
    usuario_id     uuid not null references usuario (id) on delete cascade,
    tipo           text not null check (tipo in ('acesso', 'correcao', 'exclusao', 'portabilidade')),
    detalhes       text,
    status         text not null default 'aberta' check (status in ('aberta', 'atendida', 'recusada')),
    criada_em      timestamptz not null default now(),
    resolvida_em   timestamptz,
    resolvida_por  uuid references usuario (id) on delete set null
);

create table log_auditoria (
    id           bigint generated always as identity primary key,
    usuario_id   uuid references usuario (id) on delete set null,
    acao         text not null,
    entidade     text not null,
    entidade_id  text,
    detalhes     jsonb not null default '{}',
    criado_em    timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Índices das consultas mais frequentes
-- -----------------------------------------------------------------------------
create index on turma (professor_id);
create index on matricula (turma_id);
create index on horario_aula (turma_id);
create index on avaliacao (turma_id);
create index on nota (aluno_id);
create index on falta (matricula_id, data);
create index on tarefa (aluno_id, concluida, prazo);
create index on evento (turma_id, inicio);
create index on evento (dono_id, inicio);
create index on aviso (turma_id, publicado_em desc);
create index on notificacao (usuario_id, criada_em desc);
create index on sessao_estudo (aluno_id, inicio);
create index on material (turma_id);
create index on trecho_material (material_id);
create index on interacao_ia (usuario_id, criada_em desc);
create index on atividade_complementar (aluno_id);
create index on reserva (usuario_id, inicio);
create index on predicao_risco (matricula_id, calculada_em desc);
create index on log_auditoria (criado_em desc);
