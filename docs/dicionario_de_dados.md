# Dicionário de dados do Acadly

> Gerado por `docs/diagramas/ferramentas/gerar_dicionario.py` a partir de `db/001_banco_institucional.sql`, `db/002_banco_acadly.sql`, `db/003_funcoes.sql`, `db/004_seguranca.sql`, `db/005_autenticacao.sql` e de `server/migracoes.ts` (tabela `migracao`). Não edite à mão: mude as descrições no script e gere de novo.

O banco é um PostgreSQL (PGlite no computador; Render PostgreSQL na hospedagem) com **40 tabelas** e **49 chaves estrangeiras**, em dois domínios separados por schema e por permissões:

- **Banco institucional representado (schema `inst`, 18 tabelas):** dados acadêmicos **fictícios** da faculdade (alunos, docentes, turmas, matrículas, notas, faltas, horas complementares, calendário, espaços e contatos). Não é uma conexão com o sistema real da faculdade. O Acadly só **lê** estes dados; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`).
- **Banco do Acadly (schema `public`, 22 tabelas):** contas, compromissos pessoais, tarefas, sessões de estudo, avisos, materiais, pedidos de reserva, perguntas ao assistente, predições de risco, LGPD, auditoria, login (Better Auth) e o controle de migrações.
- **Schema `app`:** funções de apoio às regras de acesso (não guarda dados).

Convenções: **PK** chave primária; **UK** valor único; **FK** chave estrangeira; **identity** número gerado pelo banco (`generated always as identity`); "Nulo = não" significa NOT NULL. Tipos: `text` (texto), `smallint`/`integer`/`bigint` (inteiros), `numeric(p,s)` (decimal), `boolean`, `date`, `time`, `timestamptz` (data e hora com fuso), `uuid`, `jsonb` (JSON), `bytea` (bytes), `text[]` (lista de textos).

Extensões: `btree_gist` (restrição de exclusão `reserva_sem_conflito`), `pg_trgm` (similaridade de texto) e `unaccent` (busca sem acento).

## Sumário

- **Banco institucional (schema inst): estrutura acadêmica e pessoas**: [`inst.instituicao`](#inst-instituicao), [`inst.curso`](#inst-curso), [`inst.periodo_letivo`](#inst-periodo_letivo), [`inst.aluno`](#inst-aluno), [`inst.docente`](#inst-docente), [`inst.disciplina`](#inst-disciplina), [`inst.turma`](#inst-turma), [`inst.matricula`](#inst-matricula), [`inst.horario_aula`](#inst-horario_aula)
- **Banco institucional (schema inst): desempenho oficial**: [`inst.avaliacao`](#inst-avaliacao), [`inst.nota`](#inst-nota), [`inst.falta`](#inst-falta)
- **Banco institucional (schema inst): horas complementares, calendário, espaços e contatos**: [`inst.categoria_atividade`](#inst-categoria_atividade), [`inst.atividade_complementar`](#inst-atividade_complementar), [`inst.evento`](#inst-evento), [`inst.espaco`](#inst-espaco), [`inst.reserva_espaco`](#inst-reserva_espaco), [`inst.contato`](#inst-contato)
- **Acadly (schema public): contas e organização pessoal**: [`usuario`](#usuario), [`evento_pessoal`](#evento_pessoal), [`tarefa`](#tarefa), [`sessao_estudo`](#sessao_estudo)
- **Acadly (schema public): comunicação**: [`aviso`](#aviso), [`leitura_aviso`](#leitura_aviso), [`notificacao`](#notificacao)
- **Acadly (schema public): materiais e assistente**: [`material`](#material), [`arquivo_material`](#arquivo_material), [`trecho_material`](#trecho_material), [`base_conhecimento`](#base_conhecimento), [`interacao_assistente`](#interacao_assistente)
- **Acadly (schema public): pedidos de reserva**: [`solicitacao_reserva`](#solicitacao_reserva)
- **Acadly (schema public): ciência de dados**: [`modelo_preditivo`](#modelo_preditivo), [`predicao_risco`](#predicao_risco)
- **Acadly (schema public): LGPD e auditoria**: [`solicitacao_lgpd`](#solicitacao_lgpd), [`log_auditoria`](#log_auditoria)
- **Acadly (schema public): autenticação (Better Auth)**: [`auth_user`](#auth_user), [`auth_session`](#auth_session), [`auth_account`](#auth_account), [`auth_verification`](#auth_verification)
- **Acadly (schema public): controle de migrações**: [`migracao`](#migracao)
- [View `vw_variaveis_modelo`](#view-vw_variaveis_modelo)
- [Funções do schema `app`](#funções-do-schema-app)
- [Gatilhos](#gatilhos)
- [Permissões (GRANT/REVOKE)](#permissões-grantrevoke)
- [Controle de acesso: como funciona](#controle-de-acesso-como-funciona)

## Banco institucional (schema inst): estrutura acadêmica e pessoas

<a id="inst-instituicao"></a>
### `inst.instituicao`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Instituição de ensino (fictícia) à qual os cursos pertencem.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  |  | Nome da instituição. |
| `sigla` | `text` | não |  | UK | Sigla. |

**Acesso:** Todos os usuários logados leem. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `true` | — |

<a id="inst-curso"></a>
### `inst.curso`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Curso de graduação; define a quantidade de semestres e as horas complementares exigidas.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `instituicao_id` | `smallint` | não |  | FK → inst.instituicao.id | Instituição que oferece o curso. |
| `nome` | `text` | não |  |  | Nome do curso. |
| `sigla` | `text` | não |  |  | Sigla do curso (única na instituição). |
| `total_semestres` | `smallint` | não | `8` |  | Duração do curso em semestres. |
| `horas_complementares_exigidas` | `smallint` | não | `200` |  | Horas complementares exigidas para formar. |

**Restrições e índices da tabela:** `unique (instituicao_id, sigla)`.

**Acesso:** Todos os usuários logados leem. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `true` | — |

<a id="inst-periodo_letivo"></a>
### `inst.periodo_letivo`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Semestre letivo (ex.: 2026/2). O período vigente é o mais recente que já começou (`app.periodo_atual()`).

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `codigo` | `text` | não |  | UK | Código do período (ex.: 2026/2). |
| `inicio` | `date` | não |  |  | Primeiro dia do período. |
| `fim` | `date` | não |  |  | Último dia do período. |
| `semanas` | `smallint` | não | `20` |  | Número de semanas letivas (usado nas horas de estudo por semana). |

**Restrições e índices da tabela:** `check (fim > inicio)`.

**Acesso:** Todos os usuários logados leem. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `true` | — |

<a id="inst-aluno"></a>
### `inst.aluno`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Cadastro de alunos da faculdade. O e-mail institucional de um aluno ativo é o que permite o cadastro como estudante no Acadly.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `ra` | `text` | não |  | UK | Registro acadêmico. |
| `nome` | `text` | não |  |  | Nome do aluno (é o nome de exibição no Acadly). |
| `email_institucional` | `text` | não |  | UK; CHECK (email_institucional = lower(email_institucional)) | E-mail institucional (minúsculas). Liga o aluno à conta do Acadly. |
| `curso_id` | `smallint` | não |  | FK → inst.curso.id | Curso do aluno. |
| `semestre_atual` | `smallint` | sim |  | CHECK (semestre_atual between 1 and 12) | Semestre em que o aluno está (1 a 12). |
| `situacao` | `text` | não | `'ativo'` | CHECK (situacao in ('ativo', 'trancado', 'formado')) | ativo, trancado ou formado. Só aluno ativo se cadastra no Acadly. |

**Acesso:** Cada aluno lê só o próprio cadastro. Professor e administrador não leem. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | select | `acadly_app` | `id = app.aluno_atual()` | — |

<a id="inst-docente"></a>
### `inst.docente`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Cadastro de docentes da faculdade. O e-mail institucional de um docente ativo é o que permite o cadastro como professor no Acadly.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `registro` | `text` | não |  | UK | Matrícula funcional. |
| `nome` | `text` | não |  |  | Nome do docente (é o nome de exibição no Acadly). |
| `email_institucional` | `text` | não |  | UK; CHECK (email_institucional = lower(email_institucional)) | E-mail institucional (minúsculas). Liga o docente à conta do Acadly. |
| `ativo` | `boolean` | não | `true` |  | Só docente ativo se cadastra e é reconhecido como professor (`app.docente_atual()`). |

**Acesso:** Cada docente lê só o próprio cadastro. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | select | `acadly_app` | `id = app.docente_atual()` | — |

<a id="inst-disciplina"></a>
### `inst.disciplina`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Disciplina do curso, com o total de aulas e o limite de faltas calculado (25% das aulas).

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `curso_id` | `smallint` | não |  | FK → inst.curso.id | Curso ao qual a disciplina pertence. |
| `codigo` | `text` | não |  | UK | Código da disciplina. |
| `nome` | `text` | não |  |  | Nome da disciplina. |
| `sigla` | `text` | não |  |  | Sigla curta (ex.: BD2). |
| `semestre_sugerido` | `smallint` | sim |  |  | Semestre sugerido na grade. |
| `total_aulas` | `smallint` | não | `40` | CHECK (total_aulas > 0) | Total de aulas no semestre. |
| `limite_faltas` | `smallint` | sim | gerada: `(total_aulas / 4)::smallint` |  | Limite de faltas = total_aulas / 4 (coluna gerada). |
| `anterior_id` | `smallint` | sim |  | FK → inst.disciplina.id | Disciplina da mesma trilha no semestre anterior (comparação no Dashboard). |

**Acesso:** Todos os usuários logados leem. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `true` | — |

<a id="inst-turma"></a>
### `inst.turma`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Oferta de uma disciplina em um período, com o docente responsável. O professor só publica avisos e materiais nas turmas em que é o `docente_id`.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `disciplina_id` | `smallint` | não |  | FK → inst.disciplina.id | Disciplina ofertada. |
| `periodo_id` | `smallint` | não |  | FK → inst.periodo_letivo.id | Período letivo da oferta. |
| `codigo` | `text` | não |  |  | Código da turma (ex.: SI4N). |
| `turno` | `text` | não | `'noturno'` | CHECK (turno in ('matutino', 'vespertino', 'noturno')) | matutino, vespertino ou noturno. |
| `docente_id` | `integer` | sim |  | FK → inst.docente.id | Docente responsável. Define as turmas que o professor vê e onde publica (`app.pode_ensinar`). |

**Restrições e índices da tabela:** `unique (disciplina_id, periodo_id, codigo)`; índice em (docente_id); índice em (periodo_id).

**Acesso:** Só as turmas em que a pessoa estuda ou leciona (`app.turmas_visiveis()`). (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `vinculo` | select | `acadly_app` | `id in (select app.turmas_visiveis())` | — |

<a id="inst-matricula"></a>
### `inst.matricula`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Vínculo do aluno com a turma e a situação final. Reprovações em períodos anteriores alimentam o modelo de risco.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `aluno_id` | `integer` | não |  | FK → inst.aluno.id, on delete cascade | Aluno matriculado. |
| `turma_id` | `integer` | não |  | FK → inst.turma.id, on delete cascade | Turma. |
| `situacao` | `text` | não | `'cursando'` | CHECK (situacao in ('cursando', 'aprovado', 'reprovado', 'trancado')) | cursando, aprovado, reprovado ou trancado. |
| `media_final` | `numeric(4,2)` | sim |  | CHECK (media_final between 0 and 10) | Média final (0 a 10), quando encerrada. |

**Restrições e índices da tabela:** `unique (aluno_id, turma_id)`; índice em (turma_id).

**Acesso:** Só as matrículas do próprio aluno. O professor vê apenas números agregados, pela função `app.agregados_turma`. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | select | `acadly_app` | `aluno_id = app.aluno_atual()` | — |

<a id="inst-horario_aula"></a>
### `inst.horario_aula`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Dias, horários e sala das aulas de cada turma.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → inst.turma.id, on delete cascade | Turma. |
| `dia_semana` | `smallint` | não |  | CHECK (dia_semana between 1 and 7) | Dia da semana ISO (1 = segunda ... 7 = domingo). |
| `inicio` | `time` | não |  |  | Hora de início. |
| `fim` | `time` | não |  |  | Hora de término. |
| `sala` | `text` | não |  |  | Sala. |

**Restrições e índices da tabela:** `check (fim > inicio)`; índice em (turma_id).

**Acesso:** Só das turmas visíveis. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `vinculo` | select | `acadly_app` | `turma_id in (select app.turmas_visiveis())` | — |

## Banco institucional (schema inst): desempenho oficial

<a id="inst-avaliacao"></a>
### `inst.avaliacao`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Prova, trabalho ou atividade de uma turma, com peso e data. A primeira prova pela data é a "P1" da variante B do modelo.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → inst.turma.id, on delete cascade | Turma. |
| `titulo` | `text` | não |  |  | Nome da avaliação (P1, P2, Trabalho...). |
| `tipo` | `text` | não |  | CHECK (tipo in ('prova', 'trabalho', 'atividade')) | prova, trabalho ou atividade. |
| `data` | `date` | sim |  |  | Data da avaliação. |
| `peso` | `numeric(4,2)` | não | `1` | CHECK (peso > 0) | Peso na média ponderada. |
| `sala` | `text` | sim |  |  | Sala da avaliação. |

**Restrições e índices da tabela:** `unique (turma_id, titulo)`; índice em (turma_id).

**Acesso:** Só das turmas visíveis. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `vinculo` | select | `acadly_app` | `turma_id in (select app.turmas_visiveis())` | — |

<a id="inst-nota"></a>
### `inst.nota`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Nota lançada pela faculdade para uma matrícula em uma avaliação.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `avaliacao_id` | `integer` | não |  | FK → inst.avaliacao.id, on delete cascade | Avaliação. |
| `matricula_id` | `integer` | não |  | FK → inst.matricula.id, on delete cascade | Matrícula (aluno + turma). |
| `valor` | `numeric(4,2)` | não |  | CHECK (valor between 0 and 10) | Nota de 0 a 10. |
| `lancada_em` | `timestamptz` | não | `now()` |  | Quando a faculdade lançou a nota. |

**Restrições e índices da tabela:** `unique (avaliacao_id, matricula_id)`; índice em (matricula_id).

**Acesso:** Só as notas das próprias matrículas. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | select | `acadly_app` | `matricula_id in (select app.matriculas_proprias())` | — |

<a id="inst-falta"></a>
### `inst.falta`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Faltas lançadas pela faculdade, uma linha por matrícula e dia.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `matricula_id` | `integer` | não |  | FK → inst.matricula.id, on delete cascade | Matrícula (aluno + turma). |
| `data` | `date` | não |  |  | Dia da falta. |
| `quantidade` | `smallint` | não | `1` | CHECK (quantidade between 1 and 4) | Aulas perdidas no dia (1 a 4). |
| `justificada` | `boolean` | não | `false` |  | Se a falta foi justificada. |
| `lancada_em` | `timestamptz` | não | `now()` |  | Quando a faculdade lançou a falta. |

**Restrições e índices da tabela:** `unique (matricula_id, data)`; índice em (matricula_id, data).

**Acesso:** Só as faltas das próprias matrículas. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | select | `acadly_app` | `matricula_id in (select app.matriculas_proprias())` | — |

## Banco institucional (schema inst): horas complementares, calendário, espaços e contatos

<a id="inst-categoria_atividade"></a>
### `inst.categoria_atividade`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Categoria de horas complementares com a meta de horas.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  | UK | Nome da categoria. |
| `meta_horas` | `smallint` | não |  | CHECK (meta_horas > 0) | Meta de horas da categoria. |
| `cor` | `text` | não | `'#4F46E5'` |  | Cor no gráfico (hexadecimal). |

**Acesso:** Todos os usuários logados leem. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `true` | — |

<a id="inst-atividade_complementar"></a>
### `inst.atividade_complementar`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Atividade complementar homologada pela faculdade para um aluno.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `aluno_id` | `integer` | não |  | FK → inst.aluno.id, on delete cascade | Aluno. |
| `categoria_id` | `smallint` | não |  | FK → inst.categoria_atividade.id | Categoria. |
| `descricao` | `text` | não |  | CHECK (length(descricao) between 1 and 200) | Descrição (1 a 200 caracteres). |
| `horas` | `numeric(5,1)` | não |  | CHECK (horas > 0 and horas <= 200) | Horas homologadas (maior que 0 e até 200). |
| `data` | `date` | não |  |  | Data da atividade. |

**Restrições e índices da tabela:** índice em (aluno_id).

**Acesso:** Só as atividades do próprio aluno. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | select | `acadly_app` | `aluno_id = app.aluno_atual()` | — |

<a id="inst-evento"></a>
### `inst.evento`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Calendário acadêmico: provas, entregas, prazos financeiros, eventos e feriados (da turma ou de toda a faculdade). Na agenda do Acadly aparece com `origem = institucional` e `editavel = false`.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `titulo` | `text` | não |  |  | Título. |
| `tipo` | `text` | não |  | CHECK (tipo in ('prova', 'entrega', 'financeiro', 'evento', 'feriado')) | prova, entrega, financeiro, evento ou feriado. |
| `inicio` | `timestamptz` | não |  |  | Início. |
| `fim` | `timestamptz` | sim |  |  | Término (opcional). |
| `local` | `text` | sim |  |  | Local. |
| `turma_id` | `integer` | sim |  | FK → inst.turma.id, on delete cascade | Turma do evento; nulo = evento de toda a faculdade. |
| `avaliacao_id` | `integer` | sim |  | FK → inst.avaliacao.id, on delete cascade | Avaliação ligada ao evento (opcional). |

**Restrições e índices da tabela:** índice em (turma_id, inicio); índice em (inicio).

**Acesso:** Eventos de toda a faculdade (turma nula) e os das turmas visíveis. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `vinculo` | select | `acadly_app` | `turma_id is null or turma_id in (select app.turmas_visiveis())` | — |

<a id="inst-espaco"></a>
### `inst.espaco`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Laboratório, sala de estudo, sala de reunião ou auditório, com capacidade e horário de funcionamento.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  | UK | Nome do espaço. |
| `tipo` | `text` | não |  | CHECK (tipo in ('laboratorio', 'sala_estudo', 'sala_reuniao', 'auditorio')) | laboratorio, sala_estudo, sala_reuniao ou auditorio. |
| `capacidade` | `smallint` | não |  | CHECK (capacidade > 0) | Capacidade de pessoas. |
| `bloco` | `text` | sim |  |  | Bloco ou prédio. |
| `abre` | `time` | não | `'08:00'` |  | Abertura (início da grade de horários de 2 h no Acadly). |
| `fecha` | `time` | não | `'22:00'` |  | Fechamento. |
| `ativo` | `boolean` | não | `true` |  | Se o espaço aparece para os professores. |

**Restrições e índices da tabela:** `check (fecha > abre)`.

**Acesso:** Só professores leem, e só os espaços ativos. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `docente` | select | `acadly_app` | `ativo and app.papel_atual() = 'professor'` | — |

<a id="inst-reserva_espaco"></a>
### `inst.reserva_espaco`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Ocupação oficial dos espaços no sistema de reservas da faculdade. A restrição `reserva_sem_conflito` impede duas reservas sobrepostas no mesmo espaço.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `espaco_id` | `smallint` | não |  | FK → inst.espaco.id | Espaço. |
| `inicio` | `timestamptz` | não |  |  | Início da ocupação. |
| `fim` | `timestamptz` | não |  |  | Fim da ocupação. |
| `finalidade` | `text` | sim |  |  | Finalidade registrada pela faculdade. |

**Restrições e índices da tabela:** `check (fim > inicio)`; `constraint reserva_sem_conflito exclude using gist ( espaco_id with =, tstzrange(inicio, fim) with && )`; índice em (espaco_id, inicio).

**Acesso:** Só professores leem a ocupação oficial. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `docente` | select | `acadly_app` | `app.papel_atual() = 'professor'` | — |

<a id="inst-contato"></a>
### `inst.contato`

**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda com permissão de dono do banco).

**Finalidade:** Guia de contatos dos setores da faculdade.

**Criada em:** `db/001_banco_institucional.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  |  | Nome do contato ou do setor. |
| `setor` | `text` | não |  |  | Setor. |
| `telefone` | `text` | sim |  |  | Telefone. |
| `ramal` | `text` | sim |  |  | Ramal. |
| `email` | `text` | sim |  |  | E-mail. |
| `horario` | `text` | sim |  |  | Horário de atendimento. |
| `ativo` | `boolean` | não | `true` |  | Se aparece no guia (a política de leitura só mostra os ativos). |

**Acesso:** Todos os usuários logados leem os contatos ativos. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `ativo` | — |

## Acadly (schema public): contas e organização pessoal

<a id="usuario"></a>
### `usuario`

**Finalidade:** Conta de cada pessoa no Acadly (estudante, professor ou administrador), ligada ao login em `auth_user` e, para estudantes e professores, ao cadastro da faculdade (`inst.aluno` ou `inst.docente`).

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `uuid` | não | `gen_random_uuid()` | PK | Identificador da conta (UUID); é o valor de `app.usuario_id` em cada requisição. |
| `email` | `text` | não |  | UK; CHECK (email = lower(email)) | E-mail (minúsculas), igual ao institucional e ao da conta de login. |
| `nome` | `text` | não |  |  | Nome de exibição; para estudantes e professores, copiado do cadastro da faculdade no cadastro. |
| `papel` | `text` | não |  | CHECK (papel in ('estudante', 'professor', 'administrador')) | estudante, professor ou administrador. Vem do cadastro da faculdade (aluno → estudante; docente → professor); o administrador tem conta preparada. |
| `aluno_id` | `integer` | sim |  | UK; FK → inst.aluno.id | Aluno da faculdade (preenchido se, e somente se, papel = estudante). |
| `docente_id` | `integer` | sim |  | UK; FK → inst.docente.id | Docente da faculdade (preenchido se, e somente se, papel = professor). |
| `ativo` | `boolean` | não | `true` |  | Falso quando o administrador desativa a conta (as sessões abertas são apagadas). |
| `auth_id` | `text` | sim |  | UK; FK → auth_user.id, on delete set null | Conta de login em `auth_user` (FK criada em 005_autenticacao.sql). |
| `criado_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Restrições e índices da tabela:** `check ((papel = 'estudante') = (aluno_id is not null))`; `check ((papel = 'professor') = (docente_id is not null))`.

**Gatilhos:** `auditoria` (after update or delete, `app.auditar()`); `proteger_usuario` (before update, `app.proteger_usuario()`).

**Acesso:** Cada um lê a própria conta; o administrador lê todas, atualiza (só `ativo`, pela API) e exclui contas que não sejam a dele. O gatilho `proteger_usuario` recusa mudança de e-mail, nome, papel, vínculo ou auth_id feita pelo papel `acadly_app`, inclusive pelo administrador. A conta é criada no cadastro com permissão de sistema (`vincularConta`). (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `id = app.usuario_atual() or app.eh_admin()` | — |
| `gestao_admin` | update | `acadly_app` | `app.eh_admin()` | `app.eh_admin()` |
| `exclusao_admin` | delete | `acadly_app` | `app.eh_admin() and id <> app.usuario_atual()` | — |

<a id="evento_pessoal"></a>
### `evento_pessoal`

**Finalidade:** Compromisso criado pela própria pessoa na agenda (acadêmico ou pessoal). Só o dono vê e altera; na agenda aparece com a chave `pes-<id>`.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `dono_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Dono do compromisso. |
| `titulo` | `text` | não |  | CHECK (length(titulo) between 1 and 120) | Título (1 a 120). |
| `tipo` | `text` | não | `'pessoal'` | CHECK (tipo in ('academico', 'pessoal')) | academico ou pessoal. |
| `inicio` | `timestamptz` | não |  |  | Início. |
| `fim` | `timestamptz` | sim |  |  | Término (opcional, depois do início). |
| `local` | `text` | sim |  |  | Local. |
| `criado_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `atualizado_em` | `timestamptz` | não | `now()` |  | Data da última alteração. |

**Restrições e índices da tabela:** `check (fim is null or fim > inicio)`; índice em (dono_id, inicio).

**Acesso:** Só o dono lê e escreve. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | all | `acadly_app` | `dono_id = app.usuario_atual()` | `dono_id = app.usuario_atual()` |

<a id="tarefa"></a>
### `tarefa`

**Finalidade:** Lista de tarefas pessoal, opcionalmente ligada a uma turma em que o estudante está matriculado.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Dono da tarefa. |
| `turma_id` | `integer` | sim |  | FK → inst.turma.id, on delete set null | Turma relacionada (opcional; precisa ser uma turma matriculada). |
| `titulo` | `text` | não |  | CHECK (length(titulo) between 1 and 200) | Descrição curta (1 a 200 caracteres). |
| `disciplina_texto` | `text` | sim |  |  | Disciplina digitada quando não é uma turma (ex.: Estágio). |
| `prazo` | `date` | sim |  |  | Data limite. |
| `prioridade` | `text` | não | `'media'` | CHECK (prioridade in ('alta', 'media', 'baixa')) | alta, media ou baixa. |
| `concluida` | `boolean` | não | `false` |  | Se foi concluída. |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `concluida_em` | `timestamptz` | sim |  |  | Quando foi concluída. |

**Restrições e índices da tabela:** índice em (usuario_id, concluida, prazo).

**Acesso:** Só o dono; a turma, se informada, precisa ser uma em que ele está matriculado. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | all | `acadly_app` | `usuario_id = app.usuario_atual()` | `usuario_id = app.usuario_atual() and (turma_id is null or turma_id in (select app.turmas_matriculadas()))` |

<a id="sessao_estudo"></a>
### `sessao_estudo`

**Finalidade:** Sessão de estudo registrada pelo Pomodoro ou manualmente; alimenta as horas de estudo por semana da variante A do modelo.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante. |
| `turma_id` | `integer` | sim |  | FK → inst.turma.id, on delete set null | Turma estudada (opcional). |
| `inicio` | `timestamptz` | não |  |  | Início da sessão. |
| `duracao_min` | `smallint` | não |  | CHECK (duracao_min between 1 and 600) | Duração em minutos (1 a 600). |
| `origem` | `text` | não | `'pomodoro'` | CHECK (origem in ('pomodoro', 'manual')) | pomodoro ou manual. |

**Restrições e índices da tabela:** índice em (usuario_id, inicio).

**Acesso:** Só o dono; a turma, se informada, precisa ser uma em que ele está matriculado. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `proprio` | all | `acadly_app` | `usuario_id = app.usuario_atual()` | `usuario_id = app.usuario_atual() and (turma_id is null or turma_id in (select app.turmas_matriculadas()))` |

## Acadly (schema public): comunicação

<a id="aviso"></a>
### `aviso`

**Finalidade:** Comunicado de um professor para uma turma que ele leciona. Também é criado automaticamente quando o professor envia um material.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → inst.turma.id, on delete cascade | Turma (do cadastro da faculdade). |
| `autor_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Professor que publicou; nulo depois que a conta é excluída. |
| `titulo` | `text` | não |  | CHECK (length(titulo) between 1 and 120) | Título (1 a 120). |
| `mensagem` | `text` | não |  | CHECK (length(mensagem) between 1 and 2000) | Texto (1 a 2000). |
| `tipo` | `text` | não | `'aviso'` | CHECK (tipo in ('urgente', 'aviso', 'info')) | urgente, aviso ou info. |
| `origem` | `text` | sim |  |  | Origem exibida (a API grava 'Professor'). |
| `publicado_em` | `timestamptz` | não | `now()` |  | Data de publicação. |
| `expira_em` | `timestamptz` | sim |  |  | Data em que deixa de valer (opcional). |

**Restrições e índices da tabela:** índice em (turma_id, publicado_em desc).

**Gatilhos:** `auditoria` (after insert or update or delete, `app.auditar()`).

**Acesso:** A turma lê (turmas visíveis). Só o professor da turma (`app.pode_ensinar`) publica; só o autor altera e apaga. A função `app.leituras_aviso` mostra "lidas/total" ao autor. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `turma_id in (select app.turmas_visiveis())` | — |
| `insercao` | insert | `acadly_app` | — | `autor_id = app.usuario_atual() and app.pode_ensinar(turma_id)` |
| `alteracao` | update | `acadly_app` | `autor_id = app.usuario_atual()` | `autor_id = app.usuario_atual() and app.pode_ensinar(turma_id)` |
| `remocao` | delete | `acadly_app` | `autor_id = app.usuario_atual()` | — |

<a id="leitura_aviso"></a>
### `leitura_aviso`

**Finalidade:** Registro de que um usuário leu um aviso (para mostrar "lido por X de Y" ao professor).

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `aviso_id` | `integer` | não |  | PK; FK → aviso.id, on delete cascade | Aviso lido. |
| `usuario_id` | `uuid` | não |  | PK; FK → usuario.id, on delete cascade | Quem leu. |
| `lido_em` | `timestamptz` | não | `now()` |  | Quando leu. |

**Restrições e índices da tabela:** `primary key (aviso_id, usuario_id)`.

**Acesso:** Cada usuário só vê e grava as próprias leituras, e só de avisos que ele consegue ver. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `propria` | all | `acadly_app` | `usuario_id = app.usuario_atual()` | `usuario_id = app.usuario_atual() and aviso_id in (select id from aviso)` |

<a id="notificacao"></a>
### `notificacao`

**Finalidade:** Alerta individual gerado pelo sistema (ex.: risco que passou a alto, solicitação LGPD resolvida).

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Destinatário. |
| `tipo` | `text` | não |  | CHECK (tipo in ('urgente', 'aviso', 'info')) | urgente, aviso ou info. |
| `titulo` | `text` | não |  |  | Título. |
| `mensagem` | `text` | não |  |  | Texto. |
| `origem` | `text` | não |  | CHECK (origem in ('prazo', 'risco', 'sistema')) | prazo, risco ou sistema. |
| `referencia_id` | `integer` | sim |  |  | Id relacionado, sem chave estrangeira (no risco, a turma). |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `lida_em` | `timestamptz` | sim |  |  | Quando foi lida. |

**Restrições e índices da tabela:** índice em (usuario_id, criada_em desc).

**Acesso:** Cada usuário vê e marca as próprias. O administrador pode inserir notificação para outra pessoa (resposta de solicitação LGPD). (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `propria` | all | `acadly_app` | `usuario_id = app.usuario_atual()` | `usuario_id = app.usuario_atual()` |
| `aviso_admin` | insert | `acadly_app` | — | `app.eh_admin()` |

## Acadly (schema public): materiais e assistente

<a id="material"></a>
### `material`

**Finalidade:** Material de aula enviado pelo professor como arquivo (PDF, PowerPoint .pptx ou Word .docx, até 10 MB) para uma turma que ele leciona.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → inst.turma.id, on delete cascade | Turma que o professor leciona. |
| `autor_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Professor que enviou; nulo depois que a conta é excluída. |
| `titulo` | `text` | não |  | CHECK (length(titulo) between 1 and 120) | Título da aula (1 a 120). |
| `arquivo_nome` | `text` | sim |  |  | Nome do arquivo enviado (barras trocadas por _). |
| `arquivo_tipo` | `text` | sim |  | CHECK (arquivo_tipo in ('pdf', 'pptx', 'docx')) | pdf, pptx ou docx (conferido pela extensão, tipo MIME e assinatura dos bytes). |
| `arquivo_tamanho` | `integer` | sim |  | CHECK (arquivo_tamanho > 0) | Tamanho em bytes (até 10 MB, conferido pela API). |
| `publicado_em` | `timestamptz` | não | `now()` |  | Data de envio. |

**Restrições e índices da tabela:** índice em (turma_id).

**Gatilhos:** `auditoria` (after insert or update or delete, `app.auditar()`).

**Acesso:** A turma lê (turmas visíveis). Só o professor da turma insere; só o autor altera e apaga. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `turma_id in (select app.turmas_visiveis())` | — |
| `insercao` | insert | `acadly_app` | — | `autor_id = app.usuario_atual() and app.pode_ensinar(turma_id)` |
| `alteracao` | update | `acadly_app` | `autor_id = app.usuario_atual()` | `autor_id = app.usuario_atual() and app.pode_ensinar(turma_id)` |
| `remocao` | delete | `acadly_app` | `autor_id = app.usuario_atual()` | — |

<a id="arquivo_material"></a>
### `arquivo_material`

**Finalidade:** Bytes do arquivo original do material, em tabela separada para a lista de materiais não carregar o conteúdo. Guarda o SHA-256.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `material_id` | `integer` | não |  | PK; FK → material.id, on delete cascade | Material (chave primária e estrangeira). |
| `conteudo` | `bytea` | não |  |  | Bytes do arquivo original. |
| `sha256` | `text` | não |  |  | Hash SHA-256 do conteúdo. |

**Acesso:** Lê quem vê o material; só o autor do material insere. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `material_id in (select id from material)` | — |
| `escrita` | insert | `acadly_app` | — | `material_id in (select id from material where autor_id = app.usuario_atual())` |

<a id="trecho_material"></a>
### `trecho_material`

**Finalidade:** Texto extraído do arquivo: uma página do PDF, um slide do PowerPoint ou uma parte do Word. Base da busca, do resumo, dos pontos de prova, dos flashcards e do assistente.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `material_id` | `integer` | não |  | FK → material.id, on delete cascade | Material. |
| `numero` | `smallint` | não |  |  | Número da página, do slide ou da parte de origem. |
| `titulo` | `text` | não |  |  | Título do trecho (título do slide, primeira linha da página ou título da parte). |
| `texto` | `text` | não |  |  | Texto extraído (até 4.000 caracteres por trecho). |
| `ponto_prova` | `boolean` | não | `false` |  | Marca o trecho como ponto de prova (o envio grava falso). |
| `pergunta` | `text` | sim |  |  | Frente do flashcard, montada por regra (título do trecho). |
| `resposta` | `text` | sim |  |  | Verso do flashcard (primeira frase do texto). |

**Restrições e índices da tabela:** `unique (material_id, numero)`; índice em (material_id).

**Acesso:** Lê quem vê o material; só o autor do material escreve. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `material_id in (select id from material)` | — |
| `escrita` | all | `acadly_app` | `material_id in (select id from material where autor_id = app.usuario_atual())` | `material_id in (select id from material where autor_id = app.usuario_atual())` |

<a id="base_conhecimento"></a>
### `base_conhecimento`

**Finalidade:** Respostas da plataforma mantidas pelo administrador e usadas pelo assistente por palavras-chave.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `categoria` | `text` | não |  |  | Assunto (ex.: Frequência, Secretaria). |
| `palavras_chave` | `text[]` | não |  |  | Palavras normalizadas que disparam a resposta. |
| `resposta` | `text` | não |  |  | Texto da resposta. |
| `ativo` | `boolean` | não | `true` |  | Se está em uso. |
| `atualizado_por` | `uuid` | sim |  | FK → usuario.id, on delete set null | Administrador que alterou. |
| `atualizado_em` | `timestamptz` | não | `now()` |  | Data da alteração. |

**Gatilhos:** `auditoria` (after insert or update or delete, `app.auditar()`).

**Acesso:** Todos leem as respostas ativas; o administrador lê todas e mantém (insert/update/delete). (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `ativo or app.eh_admin()` | — |
| `escrita_admin` | all | `acadly_app` | `app.eh_admin()` | `app.eh_admin()` |

<a id="interacao_assistente"></a>
### `interacao_assistente`

**Finalidade:** Histórico de perguntas ao assistente (por regras e busca, sem IA generativa), com a resposta e as fontes usadas.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante que perguntou. |
| `canal` | `text` | não |  | CHECK (canal in ('chatbot', 'dashboard')) | chatbot ou dashboard. |
| `pergunta` | `text` | não |  |  | Pergunta. |
| `resposta` | `text` | não |  |  | Resposta dada. |
| `fontes` | `jsonb` | não | `'[]'` |  | Lista JSON de fontes {tipo: dados \| aviso \| base \| material, titulo, detalhe}. |
| `turma_id` | `integer` | sim |  | FK → inst.turma.id, on delete set null | Turma citada na pergunta (opcional; alimenta as dúvidas frequentes agregadas do professor). |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Restrições e índices da tabela:** índice em (usuario_id, criada_em desc); índice em (turma_id).

**Acesso:** Cada usuário vê e grava só as próprias perguntas. O professor vê só termos frequentes agregados (3 ou mais estudantes) em `app.agregados_turma`. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `propria` | all | `acadly_app` | `usuario_id = app.usuario_atual()` | `usuario_id = app.usuario_atual()` |

## Acadly (schema public): pedidos de reserva

<a id="solicitacao_reserva"></a>
### `solicitacao_reserva`

**Finalidade:** Pedido de reserva de espaço feito por um professor. O Acadly só registra o pedido; a decisão e a ocupação oficial (`inst.reserva_espaco`) ficam com a faculdade, que responde pelo e-mail institucional (sem integração nesta demonstração).

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `solicitante_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Professor que pediu. |
| `espaco_id` | `smallint` | não |  | FK → inst.espaco.id | Espaço do cadastro da faculdade. |
| `inicio` | `timestamptz` | não |  |  | Início do horário pedido (grade de 2 h). |
| `fim` | `timestamptz` | não |  |  | Fim (início + 2 h). |
| `motivo` | `text` | sim |  |  | Motivo (opcional, até 200). |
| `criada_em` | `timestamptz` | não | `now()` |  | Quando o pedido foi enviado. |

**Restrições e índices da tabela:** `check (fim > inicio)`; `unique (solicitante_id, espaco_id, inicio)`; índice em (solicitante_id, inicio); índice em (espaco_id, inicio).

**Gatilhos:** `auditoria` (after insert or update or delete, `app.auditar()`).

**Acesso:** Cada professor lê os próprios pedidos e só professores inserem. Não há política de alteração nem de exclusão: o Acadly não confirma nem cancela pedidos. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `solicitante_id = app.usuario_atual()` | — |
| `insercao` | insert | `acadly_app` | — | `solicitante_id = app.usuario_atual() and app.papel_atual() = 'professor'` |

## Acadly (schema public): ciência de dados

<a id="modelo_preditivo"></a>
### `modelo_preditivo`

**Finalidade:** Versões do modelo de risco treinado no notebook (metadados, coeficientes, limiares e métricas). Só uma versão ativa por nome.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  |  | Nome do modelo (risco_reprovacao). |
| `versao` | `text` | não |  |  | Versão (ex.: 2026.12.2). |
| `algoritmo` | `text` | não |  |  | Algoritmo (regressão logística). |
| `variaveis` | `jsonb` | não |  |  | Variáveis de entrada (JSON). |
| `parametros` | `jsonb` | não |  |  | Coeficientes, padronização e limiares das variantes A e B (JSON). |
| `metricas` | `jsonb` | não |  |  | Métricas de validação cruzada (JSON). |
| `base_treino` | `text` | não |  |  | Base usada no treino (UCI Student Performance: 991 matrículas de 647 estudantes). |
| `treinado_em` | `timestamptz` | não |  |  | Data do treino. |
| `ativo` | `boolean` | não | `false` |  | Versão em uso pela API. |

**Restrições e índices da tabela:** `unique (nome, versao)`; índice único `modelo_preditivo_um_ativo` em (nome) where ativo.

**Acesso:** Todos leem. O papel `acadly_app` não insere, altera nem apaga; a versão ativa é registrada pela API na inicialização, com permissão de dono. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `true` | — |

<a id="predicao_risco"></a>
### `predicao_risco`

**Finalidade:** Histórico das estimativas de risco por matrícula do estudante; uma linha nova só quando as entradas ou a versão do modelo mudam.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante (conta do Acadly). |
| `matricula_id` | `integer` | não |  | FK → inst.matricula.id, on delete cascade | Matrícula avaliada (`inst.matricula`). |
| `modelo_id` | `smallint` | não |  | FK → modelo_preditivo.id | Versão do modelo usada. |
| `variante` | `text` | não |  | CHECK (variante in ('A', 'B')) | A = antes da P1 (faltas, horas de estudo/semana, reprovações anteriores); B = depois da P1 (faltas, reprovações anteriores, nota da P1). |
| `probabilidade` | `numeric(5,4)` | não |  | CHECK (probabilidade between 0 and 1) | Probabilidade estimada de reprovação (0 a 1). É uma estimativa, não uma certeza. |
| `nivel` | `text` | não |  | CHECK (nivel in ('baixo', 'medio', 'alto')) | baixo, medio ou alto (pelos limiares da variante). |
| `entradas` | `jsonb` | não |  |  | Valores de entrada usados (JSON). |
| `fatores` | `jsonb` | não |  |  | Contribuição de cada variável (JSON). |
| `calculada_em` | `timestamptz` | não | `now()` |  | Quando foi calculada. |

**Restrições e índices da tabela:** índice em (matricula_id, calculada_em desc); índice em (usuario_id).

**Acesso:** O estudante lê as próprias predições e a API insere novas para as matrículas dele; ninguém altera nem apaga o histórico pelo papel `acadly_app`. (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura` | select | `acadly_app` | `usuario_id = app.usuario_atual()` | — |
| `insercao` | insert | `acadly_app` | — | `usuario_id = app.usuario_atual() and matricula_id in (select app.matriculas_proprias())` |

## Acadly (schema public): LGPD e auditoria

<a id="solicitacao_lgpd"></a>
### `solicitacao_lgpd`

**Finalidade:** Pedidos do titular dos dados e o atendimento pelo administrador. Estudante e professor pedem acesso ou exclusão; o administrador pode pedir os quatro tipos.

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Titular que pediu; nulo depois que a conta é excluída. |
| `tipo` | `text` | não |  | CHECK (tipo in ('acesso', 'correcao', 'exclusao', 'portabilidade')) | acesso, correcao, exclusao ou portabilidade (estudante e professor: só acesso e exclusao). |
| `detalhes` | `text` | sim |  |  | Texto do pedido. |
| `status` | `text` | não | `'aberta'` | CHECK (status in ('aberta', 'atendida', 'recusada')) | aberta, atendida ou recusada. |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `resolvida_em` | `timestamptz` | sim |  |  | Quando foi resolvida. |
| `resolvida_por` | `uuid` | sim |  | FK → usuario.id, on delete set null | Administrador que resolveu. |

**Gatilhos:** `auditoria` (after insert or update or delete, `app.auditar()`).

**Acesso:** O titular lê e abre os próprios pedidos (estudante e professor: só acesso e exclusao; administrador: os quatro tipos). O administrador lê todos e atende ou recusa (update). (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `propria` | select | `acadly_app` | `usuario_id = app.usuario_atual() or app.eh_admin()` | — |
| `abertura` | insert | `acadly_app` | — | `usuario_id = app.usuario_atual() and (app.eh_admin() or tipo in ('acesso', 'exclusao'))` |
| `atendimento` | update | `acadly_app` | `app.eh_admin()` | `app.eh_admin()` |

<a id="log_auditoria"></a>
### `log_auditoria`

**Finalidade:** Registro das operações feitas por usuários nas tabelas auditadas (preenchido só pelo gatilho `app.auditar`).

**Criada em:** `db/002_banco_acadly.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Quem fez a operação. |
| `acao` | `text` | não |  |  | insert, update ou delete. |
| `entidade` | `text` | não |  |  | Tabela alterada. |
| `entidade_id` | `text` | sim |  |  | Id da linha alterada. |
| `detalhes` | `jsonb` | não | `'{}'` |  | Resumo sem copiar o conteúdo: turma_id, espaco_id, tipo (ou arquivo_tipo no material), status e ativo (no usuario), quando existirem. |
| `criado_em` | `timestamptz` | não | `now()` |  | Quando ocorreu. |

**Restrições e índices da tabela:** índice em (criado_em desc).

**Acesso:** Só o administrador lê. O papel `acadly_app` não tem insert/update/delete; quem grava é o gatilho `app.auditar()` (security definer). (RLS ligada.)

| Política | Comando | Papel | using | with check |
|---|---|---|---|---|
| `leitura_admin` | select | `acadly_app` | `app.eh_admin()` | — |

## Acadly (schema public): autenticação (Better Auth)

<a id="auth_user"></a>
### `auth_user`

**Finalidade:** Conta de login da biblioteca Better Auth.

**Criada em:** `db/005_autenticacao.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador gerado pela Better Auth. |
| `name` | `text` | não |  |  | Nome (substituído pelo nome do cadastro da faculdade no cadastro). |
| `email` | `text` | não |  | UK | E-mail de login (o institucional). |
| `email_verified` | `boolean` | não | `false` |  | Se o e-mail foi verificado (não usado). |
| `image` | `text` | sim |  |  | Imagem do perfil (não usada). |
| `created_at` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `updated_at` | `timestamptz` | não | `now()` |  | Data e hora da última alteração. |

**Acesso:** RLS ligada sem políticas e `revoke all` para `acadly_app`: só a camada de autenticação (dono do banco) acessa. (RLS ligada.)

Nenhuma política: com a RLS ligada, o papel `acadly_app` não lê nem grava nada nesta tabela.

<a id="auth_session"></a>
### `auth_session`

**Finalidade:** Sessões de login ativas; o token vai no cookie httpOnly.

**Criada em:** `db/005_autenticacao.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador da sessão. |
| `expires_at` | `timestamptz` | não |  |  | Expiração (7 dias, renovada a cada dia de uso). |
| `token` | `text` | não |  | UK | Token da sessão enviado no cookie. |
| `created_at` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `updated_at` | `timestamptz` | não | `now()` |  | Data e hora da última alteração. |
| `ip_address` | `text` | sim |  |  | IP do acesso. |
| `user_agent` | `text` | sim |  |  | Navegador. |
| `user_id` | `text` | não |  | FK → auth_user.id, on delete cascade | Conta de login. |

**Restrições e índices da tabela:** índice em (user_id).

**Acesso:** Igual a `auth_user`. A API apaga as sessões de uma conta desativada com permissão de sistema. (RLS ligada.)

Nenhuma política: com a RLS ligada, o papel `acadly_app` não lê nem grava nada nesta tabela.

<a id="auth_account"></a>
### `auth_account`

**Finalidade:** Credenciais da conta; para login com e-mail e senha, `provider_id = 'credential'` e `password` guarda o hash scrypt.

**Criada em:** `db/005_autenticacao.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador (chave primária). |
| `account_id` | `text` | não |  |  | Id da conta no provedor. |
| `provider_id` | `text` | não |  |  | Provedor ('credential' para e-mail e senha). |
| `user_id` | `text` | não |  | FK → auth_user.id, on delete cascade | Conta de login. |
| `access_token` | `text` | sim |  |  | Token de provedor externo (não usado). |
| `refresh_token` | `text` | sim |  |  | Token de provedor externo (não usado). |
| `id_token` | `text` | sim |  |  | Token de provedor externo (não usado). |
| `access_token_expires_at` | `timestamptz` | sim |  |  | Expiração do access_token. |
| `refresh_token_expires_at` | `timestamptz` | sim |  |  | Expiração do refresh_token. |
| `scope` | `text` | sim |  |  | Escopo do provedor externo. |
| `password` | `text` | sim |  |  | Hash scrypt da senha. |
| `created_at` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `updated_at` | `timestamptz` | não | `now()` |  | Data e hora da última alteração. |

**Restrições e índices da tabela:** índice em (user_id).

**Acesso:** Igual a `auth_user`. (RLS ligada.)

Nenhuma política: com a RLS ligada, o papel `acadly_app` não lê nem grava nada nesta tabela.

<a id="auth_verification"></a>
### `auth_verification`

**Finalidade:** Tokens temporários da Better Auth (não usados nos fluxos atuais do Acadly).

**Criada em:** `db/005_autenticacao.sql`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador (chave primária). |
| `identifier` | `text` | não |  |  | A quem o token se refere (ex.: e-mail). |
| `value` | `text` | não |  |  | Valor do token. |
| `expires_at` | `timestamptz` | não |  |  | Expiração. |
| `created_at` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `updated_at` | `timestamptz` | não | `now()` |  | Data e hora da última alteração. |

**Restrições e índices da tabela:** índice em (identifier).

**Acesso:** Igual a `auth_user`. (RLS ligada.)

Nenhuma política: com a RLS ligada, o papel `acadly_app` não lê nem grava nada nesta tabela.

## Acadly (schema public): controle de migrações

<a id="migracao"></a>
### `migracao`

**Finalidade:** Controle das migrações: cada arquivo `db/NNN_*.sql` aplicado. Criada por `server/migracoes.ts`, fora dos arquivos SQL.

**Criada em:** `server/migracoes.ts`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `arquivo` | `text` | não |  | PK | Nome do arquivo de migração aplicado. |
| `aplicada_em` | `timestamptz` | não | `now()` |  | Quando foi aplicado. |

**Acesso:** Sem RLS e `revoke all` para `acadly_app`; usada só pelo processo de migração (dono do banco). (RLS desligada.)

## View `vw_variaveis_modelo`

Criada em `db/003_funcoes.sql` com `security_invoker = true`: respeita a RLS de quem consulta, então um estudante só vê as próprias linhas. Uma linha por matrícula com situação `cursando` no período vigente (`app.periodo_atual()`), só de alunos que têm conta ativa no Acadly. Faltas, reprovações e a nota da P1 vêm do banco institucional (só leitura); as horas de estudo vêm das sessões registradas no Acadly (Pomodoro).

| Coluna | Tipo | Origem |
|---|---|---|
| `matricula_id` | `integer` | `inst.matricula.id` |
| `usuario_id` | `uuid` | `usuario.id` (conta ligada pelo `aluno_id`) |
| `turma_id` | `integer` | `inst.turma.id` |
| `disciplina` | `text` | `inst.disciplina.nome` |
| `sigla` | `text` | `inst.disciplina.sigla` |
| `limite_faltas` | `smallint` | `inst.disciplina.limite_faltas` |
| `faltas` | `integer` | soma de `inst.falta.quantidade` da matrícula |
| `horas_estudo_semana` | `float8` | soma de `sessao_estudo.duracao_min` da turma no período, até hoje, ÷ 60 ÷ semana atual do período |
| `reprovacoes_anteriores` | `integer` | matrículas do aluno com situação `reprovado` em períodos que começaram antes |
| `nota_p1` | `float8` | nota do aluno na primeira prova da turma pela data (`inst.avaliacao.tipo = 'prova'`); nula sem nota lançada (o modelo usa a variante A) |

Usada por `server/risco.ts` (cálculo do risco), pelo Dashboard (`GET /api/dashboard`, horas de estudo) e pelo assistente (pergunta sobre faltas).

## Funções do schema `app`

Todas em `db/003_funcoes.sql`, exceto `proteger_usuario` (`db/004_seguranca.sql`). "security definer" = roda com a permissão do dono do banco, para as políticas consultarem o vínculo sem abrir as tabelas.

| Função | Argumentos | Retorno | Linguagem | security definer | O que faz |
|---|---|---|---|---|---|
| `app.usuario_atual` | — | `uuid` | sql | não | Lê `app.usuario_id`, definido pela API no início de cada transação. |
| `app.papel_atual` | — | `text` | sql | sim | Papel da conta atual, se ativa. |
| `app.eh_admin` | — | `boolean` | sql | sim | Verdadeiro para administrador ativo. |
| `app.aluno_atual` | — | `integer` | sql | sim | Id do aluno da faculdade ligado à conta atual (`usuario.aluno_id`). |
| `app.docente_atual` | — | `integer` | sql | sim | Id do docente ligado à conta atual, se a conta e o docente estão ativos. |
| `app.matriculas_proprias` | — | `setof integer` | sql | sim | Matrículas (`inst.matricula`) do aluno atual. |
| `app.turmas_matriculadas` | — | `setof integer` | sql | sim | Turmas em que o aluno atual está matriculado. |
| `app.turmas_lecionadas` | — | `setof integer` | sql | sim | Turmas em que o docente atual é o responsável (`inst.turma.docente_id`). |
| `app.turmas_visiveis` | — | `setof integer` | sql | sim | União das duas anteriores. |
| `app.pode_ensinar` | p_turma integer | `boolean` | sql | sim | Se o docente atual é o responsável pela turma no cadastro da faculdade. |
| `app.nome_usuario` | p_id uuid | `text` | sql | sim | Nome de exibição (do aluno, do docente ou da conta) sem expor e-mail, RA ou registro. |
| `app.nome_docente` | p_docente integer | `text` | sql | sim | Nome do docente. |
| `app.periodo_atual` | — | `smallint` | sql | sim | Período mais recente que já começou (nas férias, continua o último). |
| `app.semana_do_periodo` | p_periodo smallint, p_data date | `integer` | sql | sim | Semana dentro do período (de 1 ao total de semanas). |
| `app.leituras_aviso` | p_aviso integer | `jsonb` | plpgsql | sim | `{lidas, total}` para o autor do aviso ou o professor da turma; total = matrículas cursando. Erro 42501 para os demais. |
| `app.agregados_turma` | p_turma integer | `jsonb` | plpgsql | sim | Só para o professor da turma (`pode_ensinar`): número de alunos, quantos usam o Acadly, distribuição do risco (última predição por matrícula), média de faltas, quantos estão perto do limite (75%), média por avaliação (com 5 ou mais notas) e dúvidas frequentes (termos citados por 3 ou mais estudantes). Turmas com menos de 5 estudantes retornam só `{alunos, suficiente: false}`. |
| `app.auditar` | — | `trigger` | plpgsql | sim | Gatilho: grava em `log_auditoria` cada operação feita por um usuário (se `app.usuario_atual()` é nulo, como no seed, não grava). |
| `app.proteger_usuario` | — | `trigger` | plpgsql | não | Gatilho: quando o papel atual é `acadly_app`, recusa (42501) mudar papel, aluno_id, docente_id, e-mail, nome ou auth_id. |

## Gatilhos

| Gatilho | Tabela | Quando | Função | Arquivo |
|---|---|---|---|---|
| `auditoria` | `aviso` | after insert or update or delete | `app.auditar()` | `db/003_funcoes.sql` |
| `auditoria` | `material` | after insert or update or delete | `app.auditar()` | `db/003_funcoes.sql` |
| `auditoria` | `solicitacao_reserva` | after insert or update or delete | `app.auditar()` | `db/003_funcoes.sql` |
| `auditoria` | `solicitacao_lgpd` | after insert or update or delete | `app.auditar()` | `db/003_funcoes.sql` |
| `auditoria` | `base_conhecimento` | after insert or update or delete | `app.auditar()` | `db/003_funcoes.sql` |
| `auditoria` | `usuario` | after update or delete | `app.auditar()` | `db/003_funcoes.sql` |
| `proteger_usuario` | `usuario` | before update | `app.proteger_usuario()` | `db/004_seguranca.sql` |

A auditoria cobre `aviso`, `material`, `solicitacao_reserva`, `solicitacao_lgpd` e `base_conhecimento` (insert, update e delete) e `usuario` (update e delete). Só entram operações feitas por usuários: o seed roda sem `app.usuario_id` e não é auditado.

## Permissões (GRANT/REVOKE)

Como estão no SQL:

| Arquivo | Comando |
|---|---|
| `db/004_seguranca.sql` | `grant acadly_app to current_user;` |
| `db/004_seguranca.sql` | `grant usage on schema public, app, inst to acadly_app;` |
| `db/004_seguranca.sql` | `grant select on all tables in schema inst to acadly_app;` |
| `db/004_seguranca.sql` | `grant select, insert, update, delete on all tables in schema public to acadly_app;` |
| `db/004_seguranca.sql` | `grant usage, select on all sequences in schema public to acadly_app;` |
| `db/004_seguranca.sql` | `grant execute on all functions in schema app to acadly_app;` |
| `db/004_seguranca.sql` | `revoke insert, update, delete on log_auditoria from acadly_app;` |
| `db/004_seguranca.sql` | `revoke insert, update, delete on modelo_preditivo from acadly_app;` |
| `db/004_seguranca.sql` | `revoke all on migracao from acadly_app;` |
| `db/005_autenticacao.sql` | `revoke all on auth_user, auth_session, auth_account, auth_verification from acadly_app;` |

## Controle de acesso: como funciona

- A API conecta como dono do banco e, em cada requisição autenticada, abre uma transação, executa `set_config('app.usuario_id', <id>, true)` e `SET LOCAL ROLE acadly_app` (`server/banco.ts`, `comoUsuario`). A partir daí o PostgreSQL só devolve e aceita as linhas permitidas pelas políticas de cada tabela.
- **Schema `inst`:** o papel `acadly_app` só tem `SELECT` e só existem políticas `for select`. Nenhuma tela nem chamada direta à API altera nota, falta, matrícula, horas complementares, calendário, espaços ou contatos (teste de aceite "o banco recusa escrever no banco institucional, mesmo com SQL direto", em `tests/api.test.ts`). Nem o administrador lê registros individuais de lá.
- **Schema `public`:** `acadly_app` tem select/insert/update/delete, menos escrita em `log_auditoria` e `modelo_preditivo`, e nenhuma permissão em `auth_*` e `migracao`.
- Operações de sistema rodam sem trocar de papel (`banco.sistema()`): migrações, seed, criação da conta no cadastro (`vincularConta`), apagar sessões e login de conta desativada ou excluída, e o registro da versão do modelo.
- Erros do banco viram respostas HTTP em `server/util.ts`: 42501 → 403, 23P01 → 409, 23505 → 409, 23503 → 400, 23514 → 400, 22P02/22007/22008 → 400, P0002 → 404.
