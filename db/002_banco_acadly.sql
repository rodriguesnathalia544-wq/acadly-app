-- =============================================================================
-- Acadly · Banco próprio da plataforma (schema public)
--
-- Guarda só o que é do Acadly: contas, compromissos pessoais, tarefas, sessões
-- de estudo, avisos e materiais publicados pelos professores, pedidos de
-- reserva, perguntas ao assistente, predições de risco, solicitações LGPD e
-- registros de auditoria. Os dados acadêmicos oficiais ficam no schema inst
-- (001_banco_institucional.sql) e são apenas consultados.
-- =============================================================================

create schema if not exists app;             -- funções de apoio (segurança, regras)

-- -----------------------------------------------------------------------------
-- Contas do Acadly. Estudantes e professores ficam ligados ao cadastro da
-- faculdade (inst.aluno / inst.docente) pelo e-mail institucional; o
-- administrador é da equipe da plataforma e não tem vínculo acadêmico.
-- -----------------------------------------------------------------------------
create table usuario (
    id          uuid primary key default gen_random_uuid(),
    email       text not null unique check (email = lower(email)),
    nome        text not null,                       -- nome de exibição (para estudantes e professores, o da faculdade)
    papel       text not null check (papel in ('estudante', 'professor', 'administrador')),
    aluno_id    integer unique references inst.aluno (id),
    docente_id  integer unique references inst.docente (id),
    ativo       boolean not null default true,
    auth_id     text unique,                         -- conta de login (auth_user, em 005_autenticacao.sql)
    criado_em   timestamptz not null default now(),
    check ((papel = 'estudante') = (aluno_id is not null)),
    check ((papel = 'professor') = (docente_id is not null))
);

-- -----------------------------------------------------------------------------
-- Organização pessoal
-- -----------------------------------------------------------------------------
create table evento_pessoal (
    id             integer generated always as identity primary key,
    dono_id        uuid not null references usuario (id) on delete cascade,
    titulo         text not null check (length(titulo) between 1 and 120),
    tipo           text not null default 'pessoal' check (tipo in ('academico', 'pessoal')),
    inicio         timestamptz not null,
    fim            timestamptz,
    local          text,
    criado_em      timestamptz not null default now(),
    atualizado_em  timestamptz not null default now(),
    check (fim is null or fim > inicio)
);

create table tarefa (
    id                integer generated always as identity primary key,
    usuario_id        uuid not null references usuario (id) on delete cascade,
    turma_id          integer references inst.turma (id) on delete set null,
    titulo            text not null check (length(titulo) between 1 and 200),
    disciplina_texto  text,                          -- quando não é uma turma (ex.: Estágio)
    prazo             date,
    prioridade        text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
    concluida         boolean not null default false,
    criada_em         timestamptz not null default now(),
    concluida_em      timestamptz
);

create table sessao_estudo (
    id           integer generated always as identity primary key,
    usuario_id   uuid not null references usuario (id) on delete cascade,
    turma_id     integer references inst.turma (id) on delete set null,
    inicio       timestamptz not null,
    duracao_min  smallint not null check (duracao_min between 1 and 600),
    origem       text not null default 'pomodoro' check (origem in ('pomodoro', 'manual'))
);

-- -----------------------------------------------------------------------------
-- Comunicação: avisos dos professores para as próprias turmas e notificações
-- -----------------------------------------------------------------------------
create table aviso (
    id            integer generated always as identity primary key,
    turma_id      integer not null references inst.turma (id) on delete cascade,
    autor_id      uuid references usuario (id) on delete set null,   -- nulo = conta excluída (LGPD)
    titulo        text not null check (length(titulo) between 1 and 120),
    mensagem      text not null check (length(mensagem) between 1 and 2000),
    tipo          text not null default 'aviso' check (tipo in ('urgente', 'aviso', 'info')),
    origem        text,                              -- ex.: Professor, Coordenação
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
-- Materiais publicados pelos professores (arquivo enviado + texto extraído)
-- -----------------------------------------------------------------------------
create table material (
    id               integer generated always as identity primary key,
    turma_id         integer not null references inst.turma (id) on delete cascade,
    autor_id         uuid references usuario (id) on delete set null,
    titulo           text not null check (length(titulo) between 1 and 120),
    arquivo_nome     text,
    arquivo_tipo     text check (arquivo_tipo in ('pdf', 'pptx', 'docx')),
    arquivo_tamanho  integer check (arquivo_tamanho > 0),
    publicado_em     timestamptz not null default now()
);

-- O arquivo original fica numa tabela à parte para a lista de materiais não carregar os bytes.
create table arquivo_material (
    material_id  integer primary key references material (id) on delete cascade,
    conteudo     bytea not null,
    sha256       text not null
);

create table trecho_material (
    id           integer generated always as identity primary key,
    material_id  integer not null references material (id) on delete cascade,
    numero       smallint not null,                  -- página ou slide de origem
    titulo       text not null,
    texto        text not null,
    ponto_prova  boolean not null default false,
    pergunta     text,
    resposta     text,
    unique (material_id, numero)
);

-- -----------------------------------------------------------------------------
-- Assistente: base de conhecimento da plataforma e perguntas feitas
-- -----------------------------------------------------------------------------
create table base_conhecimento (
    id              integer generated always as identity primary key,
    categoria       text not null,
    palavras_chave  text[] not null,
    resposta        text not null,
    ativo           boolean not null default true,
    atualizado_por  uuid references usuario (id) on delete set null,
    atualizado_em   timestamptz not null default now()
);

create table interacao_assistente (
    id          bigint generated always as identity primary key,
    usuario_id  uuid not null references usuario (id) on delete cascade,
    canal       text not null check (canal in ('chatbot', 'dashboard')),
    pergunta    text not null,
    resposta    text not null,
    fontes      jsonb not null default '[]',
    turma_id    integer references inst.turma (id) on delete set null,
    criada_em   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Pedidos de reserva feitos por professores. O Acadly só registra o pedido; a
-- decisão e a ocupação oficial ficam com a faculdade (inst.reserva_espaco).
-- -----------------------------------------------------------------------------
create table solicitacao_reserva (
    id              integer generated always as identity primary key,
    solicitante_id  uuid not null references usuario (id) on delete cascade,
    espaco_id       smallint not null references inst.espaco (id),
    inicio          timestamptz not null,
    fim             timestamptz not null,
    motivo          text,
    criada_em       timestamptz not null default now(),
    check (fim > inicio),
    unique (solicitante_id, espaco_id, inicio)
);

-- -----------------------------------------------------------------------------
-- Ciência de dados: modelo preditivo e predições de risco (dados derivados)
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
    usuario_id     uuid not null references usuario (id) on delete cascade,
    matricula_id   integer not null references inst.matricula (id) on delete cascade,
    modelo_id      smallint not null references modelo_preditivo (id),
    variante       text not null check (variante in ('A', 'B')),     -- A = sem nota; B = com a nota da P1
    probabilidade  numeric(5, 4) not null check (probabilidade between 0 and 1),
    nivel          text not null check (nivel in ('baixo', 'medio', 'alto')),
    entradas       jsonb not null,
    fatores        jsonb not null,
    calculada_em   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Privacidade (LGPD) e auditoria das operações da plataforma
-- -----------------------------------------------------------------------------
create table solicitacao_lgpd (
    id             integer generated always as identity primary key,
    usuario_id     uuid references usuario (id) on delete set null,   -- nulo depois que a conta é excluída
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
-- Índices
-- -----------------------------------------------------------------------------
create index on evento_pessoal (dono_id, inicio);
create index on tarefa (usuario_id, concluida, prazo);
create index on sessao_estudo (usuario_id, inicio);
create index on aviso (turma_id, publicado_em desc);
create index on notificacao (usuario_id, criada_em desc);
create index on material (turma_id);
create index on trecho_material (material_id);
create index on interacao_assistente (usuario_id, criada_em desc);
create index on interacao_assistente (turma_id);
create index on solicitacao_reserva (solicitante_id, inicio);
create index on solicitacao_reserva (espaco_id, inicio);
create index on predicao_risco (matricula_id, calculada_em desc);
create index on predicao_risco (usuario_id);
create index on log_auditoria (criado_em desc);
