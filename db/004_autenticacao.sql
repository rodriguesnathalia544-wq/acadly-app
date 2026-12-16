-- =============================================================================
-- Acadly · Contas de acesso (login com e-mail e senha)
-- Tabelas usadas pela biblioteca Better Auth: a senha fica só como hash (scrypt)
-- e a sessão é um token em cookie httpOnly. O papel acadly_app não lê estas
-- tabelas; quem as acessa é a camada de autenticação da API.
-- =============================================================================

create table auth_user (
    id              text primary key,
    name            text not null,
    email           text not null unique,
    email_verified  boolean not null default false,
    image           text,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create table auth_session (
    id          text primary key,
    expires_at  timestamptz not null,
    token       text not null unique,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    ip_address  text,
    user_agent  text,
    user_id     text not null references auth_user (id) on delete cascade
);
create index on auth_session (user_id);

create table auth_account (
    id                        text primary key,
    account_id                text not null,
    provider_id               text not null,
    user_id                   text not null references auth_user (id) on delete cascade,
    access_token              text,
    refresh_token             text,
    id_token                  text,
    access_token_expires_at   timestamptz,
    refresh_token_expires_at  timestamptz,
    scope                     text,
    password                  text,
    created_at                timestamptz not null default now(),
    updated_at                timestamptz not null default now()
);
create index on auth_account (user_id);

create table auth_verification (
    id          text primary key,
    identifier  text not null,
    value       text not null,
    expires_at  timestamptz not null,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);
create index on auth_verification (identifier);

-- Fecha as tabelas para qualquer papel do banco que não seja o dono
-- (importante em provedores que expõem o schema public por API, como o Supabase).
alter table auth_user enable row level security;
alter table auth_session enable row level security;
alter table auth_account enable row level security;
alter table auth_verification enable row level security;
revoke all on auth_user, auth_session, auth_account, auth_verification from acadly_app;

alter table usuario
    add constraint usuario_auth_fk foreign key (auth_id) references auth_user (id) on delete set null;
