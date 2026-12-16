# Dicionário de dados do Acadly

Gerado a partir dos scripts `db/001_esquema.sql`, `db/002_funcoes.sql`, `db/003_seguranca.sql` e `db/004_autenticacao.sql` e de `server/migracoes.ts` (tabela `migracao`). Banco: PostgreSQL 15 ou superior (PGlite no ambiente local; PostgreSQL gerenciado em produção).

Convenções: **PK** chave primária; **UK** valor único; **FK** chave estrangeira; **identity** número gerado pelo banco (`generated always as identity`); "Nulo = não" significa NOT NULL. Tipos: `text` (texto), `smallint`/`integer`/`bigint` (inteiros), `numeric(p,s)` (decimal), `boolean`, `date`, `time`, `timestamptz` (data e hora com fuso), `uuid`, `jsonb` (JSON), `text[]` (lista de textos).

Extensões: `btree_gist` (restrição de exclusão das reservas), `pg_trgm` (similaridade de texto no assistente) e `unaccent` (busca sem acento). As funções de apoio ficam no schema `app`.

## Sumário

- **Núcleo acadêmico**: [`instituicao`](#instituicao), [`curso`](#curso), [`periodo_letivo`](#periodo_letivo), [`usuario`](#usuario), [`disciplina`](#disciplina), [`turma`](#turma), [`matricula`](#matricula), [`horario_aula`](#horario_aula)
- **Desempenho**: [`avaliacao`](#avaliacao), [`nota`](#nota), [`falta`](#falta)
- **Organização e comunicação**: [`tarefa`](#tarefa), [`evento`](#evento), [`aviso`](#aviso), [`leitura_aviso`](#leitura_aviso), [`notificacao`](#notificacao)
- **Estudos e assistente**: [`sessao_estudo`](#sessao_estudo), [`material`](#material), [`trecho_material`](#trecho_material), [`base_conhecimento`](#base_conhecimento), [`interacao_ia`](#interacao_ia)
- **Recursos complementares**: [`categoria_atividade`](#categoria_atividade), [`atividade_complementar`](#atividade_complementar), [`espaco`](#espaco), [`reserva`](#reserva), [`contato_institucional`](#contato_institucional)
- **Ciência de dados**: [`modelo_preditivo`](#modelo_preditivo), [`predicao_risco`](#predicao_risco)
- **LGPD e auditoria**: [`solicitacao_lgpd`](#solicitacao_lgpd), [`log_auditoria`](#log_auditoria)
- **Autenticação (Better Auth)**: [`auth_user`](#auth_user), [`auth_session`](#auth_session), [`auth_account`](#auth_account), [`auth_verification`](#auth_verification)
- **Controle de migrações**: [`migracao`](#migracao)
- [View `vw_variaveis_modelo`](#view-vw_variaveis_modelo)
- [Funções do schema `app`](#funções-do-schema-app)
- [Controle de acesso (RLS)](#controle-de-acesso-rls)

## Núcleo acadêmico

<a id="instituicao"></a>
### `instituicao`

**Finalidade:** Instituição de ensino à qual os cursos pertencem (ex.: UNIP).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  |  | Nome da instituição. |
| `sigla` | `text` | não |  | UK | Sigla (ex.: UNIP). |

**Acesso (RLS):** Todos leem; só o administrador altera.

<a id="curso"></a>
### `curso`

**Finalidade:** Curso de graduação; define a quantidade de semestres e as horas complementares exigidas.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `instituicao_id` | `smallint` | não |  | FK → instituicao.id | Instituição que oferece o curso. |
| `nome` | `text` | não |  |  | Nome do curso. |
| `sigla` | `text` | não |  |  | Sigla do curso (única na instituição). |
| `total_semestres` | `smallint` | não | `8` |  | Duração do curso em semestres. |
| `horas_complementares_exigidas` | `smallint` | não | `200` |  | Horas complementares exigidas para formar. |

**Restrições e índices da tabela:** `unique (instituicao_id, sigla)`.

**Acesso (RLS):** Todos leem; só o administrador altera.

<a id="periodo_letivo"></a>
### `periodo_letivo`

**Finalidade:** Semestre letivo (ex.: 2026/2). O período vigente é o mais recente que já começou (`app.periodo_atual()`).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `codigo` | `text` | não |  | UK | Código do período (ex.: 2026/2). |
| `inicio` | `date` | não |  |  | Primeiro dia do período. |
| `fim` | `date` | não |  |  | Último dia do período. |
| `semanas` | `smallint` | não | `16` |  | Número de semanas letivas (usado nas horas de estudo por semana). |

**Restrições e índices da tabela:** `check (fim > inicio)`.

**Acesso (RLS):** Todos leem; só o administrador altera.

<a id="usuario"></a>
### `usuario`

**Finalidade:** Perfil de cada pessoa no Acadly (estudante, professor ou administrador), ligado à conta de login em `auth_user`.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `uuid` | não | `gen_random_uuid()` | PK | Identificador do usuário (UUID); é o valor de `app.usuario_id` nas requisições. |
| `nome` | `text` | não |  |  | Nome de exibição. |
| `email` | `text` | não |  | UK | E-mail (em minúsculas), igual ao da conta de login. |
| `papel` | `text` | não |  | CHECK (papel in ('estudante', 'professor', 'administrador')) | Papel: estudante, professor ou administrador. Representante é um estudante marcado na matrícula. |
| `ra` | `text` | sim |  | UK | Registro acadêmico (opcional). Depois de preenchido, só o administrador altera. |
| `curso_id` | `smallint` | sim |  | FK → curso.id | Curso do estudante (para horas complementares exigidas). |
| `semestre_atual` | `smallint` | sim |  | CHECK (semestre_atual between 1 and 12) | Semestre em que o estudante está (1 a 12). |
| `professor_validado` | `boolean` | não | `false` |  | Verdadeiro quando o administrador validou o perfil de professor. |
| `ativo` | `boolean` | não | `true` |  | Falso quando a conta foi desativada pelo administrador. |
| `auth_id` | `text` | sim |  | UK; FK → auth_user.id, on delete set null | Conta de login correspondente em `auth_user`. |
| `criado_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Gatilhos:** auditoria (só update) e proteger_usuario (before update).

**Acesso (RLS):** Cada um lê o próprio cadastro; perfis de professor são visíveis; o administrador lê todos. O próprio usuário atualiza o cadastro, mas o gatilho `proteger_usuario` impede que um não administrador mude papel, validação, status, e-mail, auth_id ou um RA já preenchido. Inserção e exclusão só pelo administrador (o cadastro cria o perfil com permissão de sistema).

<a id="disciplina"></a>
### `disciplina`

**Finalidade:** Disciplina do curso, com o total de aulas e o limite de faltas calculado (25%).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `curso_id` | `smallint` | não |  | FK → curso.id | Curso ao qual a disciplina pertence. |
| `codigo` | `text` | não |  | UK | Código da disciplina. |
| `nome` | `text` | não |  |  | Nome da disciplina. |
| `sigla` | `text` | não |  |  | Sigla curta (ex.: BD2). |
| `semestre_sugerido` | `smallint` | sim |  |  | Semestre sugerido na grade. |
| `total_aulas` | `smallint` | não | `40` | CHECK (total_aulas > 0) | Total de aulas no semestre. |
| `limite_faltas` | `smallint` | sim | gerada: `(total_aulas / 4)::smallint` |  | Limite de faltas = total_aulas / 4 (coluna gerada). |
| `anterior_id` | `smallint` | sim |  | FK → disciplina.id | Disciplina da mesma trilha no semestre anterior. |

**Acesso (RLS):** Todos leem; só o administrador altera.

<a id="turma"></a>
### `turma`

**Finalidade:** Oferta de uma disciplina em um período, com professor responsável e código de convite para os estudantes entrarem.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `disciplina_id` | `smallint` | não |  | FK → disciplina.id | Disciplina ofertada. |
| `periodo_id` | `smallint` | não |  | FK → periodo_letivo.id | Período letivo da oferta. |
| `codigo` | `text` | não |  |  | Código da turma (ex.: SI4N). |
| `turno` | `text` | não | `'noturno'` | CHECK (turno in ('matutino', 'vespertino', 'noturno')) | Turno: matutino, vespertino ou noturno. |
| `professor_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Professor responsável (atribuído pelo administrador). |
| `codigo_convite` | `text` | não | `upper(substr(md5(gen_random_uuid()::text), 1, 6))` | UK | Código de 6 caracteres que o estudante usa para entrar na turma. |

**Restrições e índices da tabela:** `unique (disciplina_id, periodo_id, codigo)`; índice em (professor_id).

**Acesso (RLS):** Leitura das turmas em que a pessoa estuda ou leciona (`app.turmas_visiveis()`); escrita só do administrador. Entrada do estudante pela função `app.entrar_na_turma(codigo)`.

<a id="matricula"></a>
### `matricula`

**Finalidade:** Vínculo do estudante com a turma. Marca o representante de turma e guarda a situação final.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `aluno_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante matriculado. |
| `turma_id` | `integer` | não |  | FK → turma.id, on delete cascade | Turma. |
| `representante` | `boolean` | não | `false` |  | Verdadeiro se o estudante é representante da turma. |
| `situacao` | `text` | não | `'cursando'` | CHECK (situacao in ('cursando', 'aprovado', 'reprovado', 'trancado')) | cursando, aprovado, reprovado ou trancado. Reprovações anteriores alimentam o modelo. |
| `media_final` | `numeric(4,2)` | sim |  | CHECK (media_final between 0 and 10) | Média final (0 a 10), quando encerrada. |

**Restrições e índices da tabela:** `unique (aluno_id, turma_id)`; índice em (turma_id).

**Gatilhos:** auditoria.

**Acesso (RLS):** O estudante lê as próprias matrículas; o administrador lê todas e é o único que altera (representante, situação), insere ou exclui. O estudante entra pela função `app.entrar_na_turma(codigo)` e sai por `app.sair_da_turma(turma)`.

<a id="horario_aula"></a>
### `horario_aula`

**Finalidade:** Dias, horários e sala das aulas de cada turma.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → turma.id, on delete cascade | Turma. |
| `dia_semana` | `smallint` | não |  | CHECK (dia_semana between 1 and 7) | Dia da semana ISO (1 = segunda ... 7 = domingo). |
| `inicio` | `time` | não |  |  | Hora de início. |
| `fim` | `time` | não |  |  | Hora de término. |
| `sala` | `text` | não |  |  | Sala. |

**Restrições e índices da tabela:** `check (fim > inicio)`; índice em (turma_id).

**Acesso (RLS):** Leitura nas turmas visíveis; escrita por quem `app.pode_ensinar(turma)`.

## Desempenho

<a id="avaliacao"></a>
### `avaliacao`

**Finalidade:** Prova, trabalho ou atividade de uma turma, publicada pelo professor validado ou pelo representante.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → turma.id, on delete cascade | Turma. |
| `titulo` | `text` | não |  |  | Nome da avaliação (P1, P2, Trabalho...). A P1 é usada pela variante B do modelo. |
| `tipo` | `text` | não |  | CHECK (tipo in ('prova', 'trabalho', 'atividade')) | prova, trabalho ou atividade. |
| `data` | `date` | sim |  |  | Data da avaliação. |
| `peso` | `numeric(4,2)` | não | `1` | CHECK (peso > 0) | Peso na média. |
| `sala` | `text` | sim |  |  | Sala da avaliação. |
| `criado_por` | `uuid` | sim |  | FK → usuario.id, on delete set null | Quem publicou (professor ou representante). |

**Restrições e índices da tabela:** `unique (turma_id, titulo)`; índice em (turma_id).

**Acesso (RLS):** Leitura nas turmas visíveis. Publicação por quem `app.pode_publicar_na_turma(turma)` (professor validado da turma, representante ou administrador). Alteração e exclusão pelo professor da turma ou pelo representante só nas avaliações que ele criou, porque apagar uma avaliação apaga as notas dela.

<a id="nota"></a>
### `nota`

**Finalidade:** Nota que o próprio estudante registra para uma avaliação.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `avaliacao_id` | `integer` | não |  | FK → avaliacao.id, on delete cascade | Avaliação. |
| `aluno_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante dono da nota. |
| `valor` | `numeric(4,2)` | não |  | CHECK (valor between 0 and 10) | Nota de 0 a 10. |
| `registrada_em` | `timestamptz` | não | `now()` |  | Quando foi registrada ou alterada. |

**Restrições e índices da tabela:** `unique (avaliacao_id, aluno_id)`; índice em (aluno_id).

**Gatilhos:** auditoria.

**Acesso (RLS):** Só o próprio estudante; nem o professor nem o administrador leem notas individuais. Inserção só em avaliações das turmas em que está matriculado.

<a id="falta"></a>
### `falta`

**Finalidade:** Faltas que o próprio estudante registra, uma linha por dia de aula.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `matricula_id` | `integer` | não |  | FK → matricula.id, on delete cascade | Matrícula (estudante + turma). |
| `data` | `date` | não |  |  | Dia da falta. |
| `quantidade` | `smallint` | não | `1` | CHECK (quantidade between 1 and 4) | Aulas perdidas no dia (1 a 4). |
| `justificada` | `boolean` | não | `false` |  | Se a falta foi justificada. |
| `registrada_em` | `timestamptz` | não | `now()` |  | Quando foi registrada. |

**Restrições e índices da tabela:** `unique (matricula_id, data)`; índice em (matricula_id, data).

**Gatilhos:** auditoria.

**Acesso (RLS):** Só faltas das próprias matrículas; nem o professor nem o administrador leem faltas individuais.

## Organização e comunicação

<a id="tarefa"></a>
### `tarefa`

**Finalidade:** Lista de tarefas pessoal do estudante, opcionalmente ligada a uma turma.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `aluno_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Dono da tarefa. |
| `turma_id` | `integer` | sim |  | FK → turma.id, on delete set null | Turma relacionada (opcional). |
| `titulo` | `text` | não |  | CHECK (length(titulo) between 1 and 200) | Descrição curta (1 a 200 caracteres). |
| `disciplina_texto` | `text` | sim |  |  | Disciplina digitada quando não é uma turma do Acadly (ex.: Estágio). |
| `prazo` | `date` | sim |  |  | Data limite. |
| `prioridade` | `text` | não | `'media'` | CHECK (prioridade in ('alta', 'media', 'baixa')) | alta, media ou baixa. |
| `concluida` | `boolean` | não | `false` |  | Se foi concluída. |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `concluida_em` | `timestamptz` | sim |  |  | Quando foi concluída. |

**Restrições e índices da tabela:** índice em (aluno_id, concluida, prazo).

**Acesso (RLS):** Só o dono; a turma, se informada, precisa ser uma em que ele está matriculado.

<a id="evento"></a>
### `evento`

**Finalidade:** Itens da agenda: evento da turma, compromisso pessoal ou evento institucional.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `titulo` | `text` | não |  |  | Título. |
| `tipo` | `text` | não |  | CHECK (tipo in ('prova', 'entrega', 'financeiro', 'evento', 'pessoal')) | prova, entrega, financeiro, evento ou pessoal. |
| `inicio` | `timestamptz` | não |  |  | Início. |
| `fim` | `timestamptz` | sim |  |  | Término (opcional). |
| `local` | `text` | sim |  |  | Local. |
| `turma_id` | `integer` | sim |  | FK → turma.id, on delete cascade | Turma (evento da turma). |
| `dono_id` | `uuid` | sim |  | FK → usuario.id, on delete cascade | Dono (compromisso pessoal). |
| `avaliacao_id` | `integer` | sim |  | FK → avaliacao.id, on delete cascade | Avaliação que gerou o evento. |
| `criado_por` | `uuid` | sim |  | FK → usuario.id, on delete set null | Quem criou. |
| `criado_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Restrições e índices da tabela:** `check (not (turma_id is not null and dono_id is not null))`; índice em (turma_id, inicio); índice em (dono_id, inicio).

**Acesso (RLS):** Leitura de eventos institucionais, pessoais do próprio usuário e das turmas visíveis. Inserção de compromisso pessoal pelo dono, de evento da turma por quem pode publicar nela e de evento institucional pelo administrador. Alteração e exclusão por quem criou ou pelo administrador.

<a id="aviso"></a>
### `aviso`

**Finalidade:** Comunicado publicado para uma turma (professor ou representante) ou para todos (administrador).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | sim |  | FK → turma.id, on delete cascade | Turma; nulo = aviso institucional. |
| `autor_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Quem publicou. |
| `titulo` | `text` | não |  | CHECK (length(titulo) between 1 and 120) | Título (1 a 120). |
| `mensagem` | `text` | não |  | CHECK (length(mensagem) between 1 and 2000) | Texto (1 a 2000). |
| `tipo` | `text` | não | `'info'` | CHECK (tipo in ('urgente', 'aviso', 'info')) | urgente, aviso ou info. |
| `origem` | `text` | sim |  |  | Origem informada (ex.: Teams, Portal, Professor). |
| `publicado_em` | `timestamptz` | não | `now()` |  | Data de publicação. |
| `expira_em` | `timestamptz` | sim |  |  | Data em que deixa de valer (opcional). |

**Restrições e índices da tabela:** índice em (turma_id, publicado_em desc).

**Gatilhos:** auditoria.

**Acesso (RLS):** Leitura de avisos institucionais e das turmas visíveis. Inserção na turma por quem pode publicar nela; aviso institucional só pelo administrador. Alteração e exclusão pelo autor ou administrador. A função `app.leituras_aviso` mostra "lidas/total" a quem publicou.

<a id="leitura_aviso"></a>
### `leitura_aviso`

**Finalidade:** Registro de que um usuário leu um aviso (para "lido por X de Y").

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `aviso_id` | `integer` | não |  | PK; FK → aviso.id, on delete cascade | Aviso lido. |
| `usuario_id` | `uuid` | não |  | PK; FK → usuario.id, on delete cascade | Quem leu. |
| `lido_em` | `timestamptz` | não | `now()` |  | Quando leu. |

**Restrições e índices da tabela:** `primary key (aviso_id, usuario_id)`.

**Acesso (RLS):** Cada usuário só vê e grava as próprias leituras, e só de avisos que ele consegue ver.

<a id="notificacao"></a>
### `notificacao`

**Finalidade:** Alerta individual gerado pelo sistema (ex.: risco alto, perfil de professor validado, prazo).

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

**Acesso (RLS):** Cada usuário só vê as próprias; o administrador pode inserir notificações para outros (ex.: perfil validado).

## Estudos e assistente

<a id="sessao_estudo"></a>
### `sessao_estudo`

**Finalidade:** Sessão de estudo registrada pelo Pomodoro ou manualmente; alimenta as horas de estudo por semana do modelo.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `aluno_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante. |
| `turma_id` | `integer` | sim |  | FK → turma.id, on delete set null | Turma estudada (opcional). |
| `inicio` | `timestamptz` | não |  |  | Início da sessão. |
| `duracao_min` | `smallint` | não |  | CHECK (duracao_min between 1 and 600) | Duração em minutos (1 a 600). |
| `origem` | `text` | não | `'pomodoro'` | CHECK (origem in ('pomodoro', 'manual')) | pomodoro ou manual. |

**Restrições e índices da tabela:** índice em (aluno_id, inicio).

**Acesso (RLS):** Só o dono; turma, se informada, precisa ser uma em que ele está matriculado.

<a id="material"></a>
### `material`

**Finalidade:** Material de aula publicado pelo professor para uma turma.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `turma_id` | `integer` | não |  | FK → turma.id, on delete cascade | Turma. |
| `autor_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Professor que publicou. |
| `titulo` | `text` | não |  |  | Título da aula. |
| `arquivo_nome` | `text` | sim |  |  | Nome do arquivo original (só o nome; o arquivo não é armazenado). |
| `publicado_em` | `timestamptz` | não | `now()` |  | Data de publicação. |
| `status` | `text` | não | `'pronto'` | CHECK (status in ('processando', 'pronto')) | processando ou pronto (só materiais prontos aparecem ao estudante). |

**Restrições e índices da tabela:** índice em (turma_id).

**Gatilhos:** auditoria.

**Acesso (RLS):** Leitura nas turmas visíveis. Inserção só pelo autor quando `app.pode_ensinar(turma)` (professor validado da turma ou administrador). Alteração e exclusão pelo autor ou administrador.

<a id="trecho_material"></a>
### `trecho_material`

**Finalidade:** Trecho (slide ou página) de um material, base da busca, do resumo, dos pontos de prova e dos flashcards.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `material_id` | `integer` | não |  | FK → material.id, on delete cascade | Material. |
| `numero` | `smallint` | não |  |  | Número do slide ou da página. |
| `titulo` | `text` | não |  |  | Título do trecho. |
| `texto` | `text` | não |  |  | Conteúdo do trecho. |
| `ponto_prova` | `boolean` | não | `false` |  | Marca o trecho como ponto de prova. |
| `pergunta` | `text` | sim |  |  | Pergunta do flashcard (junto com a resposta). |
| `resposta` | `text` | sim |  |  | Resposta do flashcard. |

**Restrições e índices da tabela:** `unique (material_id, numero)`; índice em (material_id).

**Acesso (RLS):** Leitura dos trechos de materiais visíveis; escrita pelo autor do material ou administrador.

<a id="base_conhecimento"></a>
### `base_conhecimento`

**Finalidade:** Respostas institucionais mantidas pelo administrador e usadas pelo assistente por palavras-chave.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `categoria` | `text` | não |  |  | Assunto (ex.: Frequência, Secretaria). |
| `palavras_chave` | `text[]` | não |  |  | Palavras normalizadas que disparam a resposta. |
| `resposta` | `text` | não |  |  | Texto da resposta. |
| `ativo` | `boolean` | não | `true` |  | Se está em uso. |
| `atualizado_por` | `uuid` | sim |  | FK → usuario.id, on delete set null | Administrador que alterou. |
| `atualizado_em` | `timestamptz` | não | `now()` |  | Data da alteração. |

**Gatilhos:** auditoria.

**Acesso (RLS):** Todos leem as respostas ativas; o administrador lê todas e altera.

<a id="interacao_ia"></a>
### `interacao_ia`

**Finalidade:** Histórico de perguntas ao assistente, com a resposta e as fontes usadas.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Quem perguntou. |
| `canal` | `text` | não |  | CHECK (canal in ('chatbot', 'dashboard')) | chatbot ou dashboard. |
| `pergunta` | `text` | não |  |  | Pergunta. |
| `resposta` | `text` | não |  |  | Resposta dada. |
| `fontes` | `jsonb` | não | `'[]'` |  | Lista JSON de fontes {tipo: dados \| aviso \| base \| material, titulo, detalhe}. |
| `turma_id` | `integer` | sim |  | FK → turma.id, on delete set null | Turma citada na pergunta (opcional). |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Restrições e índices da tabela:** índice em (usuario_id, criada_em desc).

**Acesso (RLS):** Cada usuário vê e grava só as próprias perguntas. O administrador vê apenas o total pela função `app.resumo_plataforma()`. Os agregados do professor só usam termos citados por 3 ou mais estudantes.

## Recursos complementares

<a id="categoria_atividade"></a>
### `categoria_atividade`

**Finalidade:** Categoria de horas complementares com a meta de horas.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  | UK | Nome da categoria. |
| `meta_horas` | `smallint` | não |  | CHECK (meta_horas > 0) | Meta de horas da categoria. |
| `cor` | `text` | não | `'#4F46E5'` |  | Cor no gráfico (hexadecimal). |

**Acesso (RLS):** Todos leem; só o administrador altera.

<a id="atividade_complementar"></a>
### `atividade_complementar`

**Finalidade:** Atividade complementar registrada pelo estudante.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `aluno_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Estudante. |
| `categoria_id` | `smallint` | não |  | FK → categoria_atividade.id | Categoria. |
| `descricao` | `text` | não |  | CHECK (length(descricao) between 1 and 200) | Descrição (1 a 200). |
| `horas` | `numeric(5,1)` | não |  | CHECK (horas > 0 and horas <= 200) | Horas (maior que 0 e até 200). |
| `data` | `date` | não |  |  | Data da atividade. |
| `comprovante` | `text` | sim |  |  | Referência ao comprovante (texto). |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Restrições e índices da tabela:** índice em (aluno_id).

**Acesso (RLS):** Só o dono.

<a id="espaco"></a>
### `espaco`

**Finalidade:** Laboratório, sala de estudo ou sala de reunião que pode ser reservado.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  | UK | Nome do espaço. |
| `tipo` | `text` | não |  | CHECK (tipo in ('laboratorio', 'sala_estudo', 'sala_reuniao')) | laboratorio, sala_estudo ou sala_reuniao. |
| `capacidade` | `smallint` | não |  | CHECK (capacidade > 0) | Capacidade de pessoas. |
| `bloco` | `text` | sim |  |  | Bloco ou prédio. |
| `abre` | `time` | não | `'08:00'` |  | Abertura (início da grade de 2 h). |
| `fecha` | `time` | não | `'22:00'` |  | Fechamento. |
| `ativo` | `boolean` | não | `true` |  | Se pode ser reservado. |

**Restrições e índices da tabela:** `check (fecha > abre)`.

**Acesso (RLS):** Todos leem os espaços ativos; o administrador lê todos e altera.

<a id="reserva"></a>
### `reserva`

**Finalidade:** Reserva de um espaço em um intervalo de 2 h; o banco impede sobreposição de reservas confirmadas.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `espaco_id` | `smallint` | não |  | FK → espaco.id | Espaço. |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Quem reservou. |
| `inicio` | `timestamptz` | não |  |  | Início. |
| `fim` | `timestamptz` | não |  |  | Fim (início + 2 h). |
| `status` | `text` | não | `'confirmada'` | CHECK (status in ('confirmada', 'cancelada')) | confirmada ou cancelada (o cancelamento não apaga a linha). |
| `motivo` | `text` | sim |  |  | Motivo (opcional). |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |

**Restrições e índices da tabela:** `check (fim > inicio)`; `constraint reserva_sem_conflito exclude using gist ( espaco_id with =, tstzrange(inicio, fim) with && ) where (status = 'confirmada')`; índice em (usuario_id, inicio).

**Gatilhos:** auditoria.

**Acesso (RLS):** Cada usuário lê e cria as próprias reservas; atualização (cancelamento) pelo dono ou administrador. Não há política de exclusão. A ocupação de todos sai pela função `app.ocupacao_espacos(dia)`, sem identificar quem reservou.

<a id="contato_institucional"></a>
### `contato_institucional`

**Finalidade:** Guia de contatos dos setores da instituição.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  |  | Nome do contato ou do setor. |
| `setor` | `text` | não |  |  | Setor. |
| `telefone` | `text` | sim |  |  | Telefone. |
| `ramal` | `text` | sim |  |  | Ramal. |
| `email` | `text` | sim |  |  | E-mail. |
| `horario` | `text` | sim |  |  | Horário de atendimento. |
| `ativo` | `boolean` | não | `true` |  | Se aparece no guia. |

**Acesso (RLS):** Todos leem os contatos ativos; o administrador lê todos e altera.

## Ciência de dados

<a id="modelo_preditivo"></a>
### `modelo_preditivo`

**Finalidade:** Versões do modelo de risco treinado no notebook (metadados, coeficientes e métricas). Só uma versão ativa por nome.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `smallint` | não |  | PK; identity | Identificador (chave primária). |
| `nome` | `text` | não |  |  | Nome do modelo. |
| `versao` | `text` | não |  |  | Versão. |
| `algoritmo` | `text` | não |  |  | Algoritmo (regressão logística). |
| `variaveis` | `jsonb` | não |  |  | Variáveis de entrada (JSON). |
| `parametros` | `jsonb` | não |  |  | Coeficientes e limiares das variantes A e B (JSON). |
| `metricas` | `jsonb` | não |  |  | Métricas de avaliação do treino (JSON). |
| `base_treino` | `text` | não |  |  | Base usada no treino (UCI Student Performance). |
| `treinado_em` | `timestamptz` | não |  |  | Data do treino. |
| `ativo` | `boolean` | não | `false` |  | Versão em uso pela API. |

**Restrições e índices da tabela:** `unique (nome, versao)`; índice único `modelo_preditivo_um_ativo` em (nome) where ativo.

**Acesso (RLS):** Todos leem; só o administrador altera pela API (a carga da versão ativa roda com permissão de dono na inicialização).

<a id="predicao_risco"></a>
### `predicao_risco`

**Finalidade:** Histórico das predições de risco por matrícula; uma linha nova só quando as entradas ou o modelo mudam.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `matricula_id` | `integer` | não |  | FK → matricula.id, on delete cascade | Matrícula avaliada. |
| `modelo_id` | `smallint` | não |  | FK → modelo_preditivo.id | Versão do modelo usada. |
| `variante` | `text` | não |  | CHECK (variante in ('A', 'B')) | A = sem nota; B = com a nota da P1. |
| `probabilidade` | `numeric(5,4)` | não |  | CHECK (probabilidade between 0 and 1) | Probabilidade de reprovação (0 a 1). |
| `nivel` | `text` | não |  | CHECK (nivel in ('baixo', 'medio', 'alto')) | baixo, medio ou alto. |
| `entradas` | `jsonb` | não |  |  | Valores de entrada usados (JSON). |
| `fatores` | `jsonb` | não |  |  | Contribuição de cada variável (JSON). |
| `calculada_em` | `timestamptz` | não | `now()` |  | Quando foi calculada. |

**Restrições e índices da tabela:** índice em (matricula_id, calculada_em desc).

**Acesso (RLS):** O estudante lê as predições das próprias matrículas e a API acrescenta novas; ninguém altera nem apaga o histórico. O administrador vê só a distribuição por nível (`app.resumo_plataforma()`). O professor só vê números agregados por `app.agregados_turma` (turmas com 5 ou mais estudantes).

## LGPD e auditoria

<a id="solicitacao_lgpd"></a>
### `solicitacao_lgpd`

**Finalidade:** Pedidos do titular dos dados (acesso, correção, exclusão, portabilidade) e o atendimento pelo administrador.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `integer` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | não |  | FK → usuario.id, on delete cascade | Titular que pediu. |
| `tipo` | `text` | não |  | CHECK (tipo in ('acesso', 'correcao', 'exclusao', 'portabilidade')) | acesso, correcao, exclusao ou portabilidade. |
| `detalhes` | `text` | sim |  |  | Texto do pedido. |
| `status` | `text` | não | `'aberta'` | CHECK (status in ('aberta', 'atendida', 'recusada')) | aberta, atendida ou recusada. |
| `criada_em` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `resolvida_em` | `timestamptz` | sim |  |  | Quando foi resolvida. |
| `resolvida_por` | `uuid` | sim |  | FK → usuario.id, on delete set null | Administrador que resolveu. |

**Gatilhos:** auditoria.

**Acesso (RLS):** O titular lê e abre os próprios pedidos; o administrador lê todos e atende (update).

<a id="log_auditoria"></a>
### `log_auditoria`

**Finalidade:** Registro das alterações feitas por usuários nas tabelas sensíveis (preenchido por gatilho).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `bigint` | não |  | PK; identity | Identificador (chave primária). |
| `usuario_id` | `uuid` | sim |  | FK → usuario.id, on delete set null | Quem fez a alteração. |
| `acao` | `text` | não |  |  | insert, update ou delete. |
| `entidade` | `text` | não |  |  | Tabela alterada. |
| `entidade_id` | `text` | sim |  |  | Id da linha alterada. |
| `detalhes` | `jsonb` | não | `'{}'` |  | Resumo (turma_id e status, quando existirem). |
| `criado_em` | `timestamptz` | não | `now()` |  | Quando ocorreu. |

**Restrições e índices da tabela:** índice em (criado_em desc).

**Acesso (RLS):** Só o administrador lê. O papel `acadly_app` não tem insert/update/delete; quem grava é o gatilho `app.auditar()` (security definer).

## Autenticação (Better Auth)

<a id="auth_user"></a>
### `auth_user`

**Finalidade:** Conta de login da biblioteca Better Auth.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador gerado pela Better Auth. |
| `name` | `text` | não |  |  | Nome informado no cadastro. |
| `email` | `text` | não |  | UK | E-mail de login. |
| `email_verified` | `boolean` | não | `false` |  | Se o e-mail foi verificado. |
| `image` | `text` | sim |  |  | Imagem do perfil (não usada). |
| `created_at` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `updated_at` | `timestamptz` | não | `now()` |  | Data e hora da última alteração. |

**Acesso (RLS):** RLS ligada sem políticas e sem permissões para `acadly_app`: só a camada de autenticação (dono do banco) acessa.

<a id="auth_session"></a>
### `auth_session`

**Finalidade:** Sessões de login ativas; o token vai no cookie httpOnly.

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

**Acesso (RLS):** Igual a `auth_user`.

<a id="auth_account"></a>
### `auth_account`

**Finalidade:** Credenciais da conta; para login com e-mail e senha, `provider_id = 'credential'` e `password` guarda o hash scrypt.

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador. |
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

**Acesso (RLS):** Igual a `auth_user`.

<a id="auth_verification"></a>
### `auth_verification`

**Finalidade:** Tokens temporários da Better Auth (ex.: verificação de e-mail, redefinição de senha).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `id` | `text` | não |  | PK | Identificador. |
| `identifier` | `text` | não |  |  | A quem o token se refere (ex.: e-mail). |
| `value` | `text` | não |  |  | Valor do token. |
| `expires_at` | `timestamptz` | não |  |  | Expiração. |
| `created_at` | `timestamptz` | não | `now()` |  | Data e hora de criação. |
| `updated_at` | `timestamptz` | não | `now()` |  | Data e hora da última alteração. |

**Restrições e índices da tabela:** índice em (identifier).

**Acesso (RLS):** Igual a `auth_user`.

## Controle de migrações

<a id="migracao"></a>
### `migracao`

**Finalidade:** Controle das migrações: cada arquivo `db/NNN_*.sql` aplicado (criada por `server/migracoes.ts`, fora dos arquivos SQL).

| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |
|---|---|---|---|---|---|
| `arquivo` | `text` | não |  | PK | Nome do arquivo de migração aplicado. |
| `aplicada_em` | `timestamptz` | não | `now()` |  | Quando foi aplicado. |

**Acesso (RLS):** Sem RLS; usada só pelo processo de migração (dono do banco).

## View `vw_variaveis_modelo`

Criada em `db/002_funcoes.sql` com `security_invoker = true`, ou seja, respeita a RLS de quem consulta: um estudante só vê as próprias linhas. Uma linha por matrícula com situação `cursando` no período vigente (`app.periodo_atual()`). Usa apenas dados que o próprio estudante registra no Acadly (minimização de dados, LGPD).

| Coluna | Tipo | Origem |
|---|---|---|
| `matricula_id` | `integer` | `matricula.id` |
| `aluno_id` | `uuid` | `matricula.aluno_id` |
| `turma_id` | `integer` | `turma.id` |
| `disciplina` | `text` | `disciplina.nome` |
| `sigla` | `text` | `disciplina.sigla` |
| `limite_faltas` | `smallint` | `disciplina.limite_faltas` |
| `faltas` | `integer` | soma de `falta.quantidade` da matrícula |
| `horas_estudo_semana` | `float8` | soma de `sessao_estudo.duracao_min` da turma no período, até hoje, ÷ 60 ÷ semana atual do período |
| `reprovacoes_anteriores` | `integer` | matrículas do estudante com situação `reprovado` em períodos anteriores |
| `nota_p1` | `float8` | nota do estudante na avaliação de título `P1` da turma (nula se não houver) |

Usada por `server/risco.ts` (cálculo do risco) e pelo assistente (pergunta sobre faltas).

## Funções do schema `app`

| Função | Retorno | O que faz |
|---|---|---|
| `usuario_atual()` | `uuid` | Lê `app.usuario_id`, definido pela API no início de cada transação. |
| `papel_atual()` | `text` | Papel do usuário atual, se ativo. |
| `eh_admin()` | `boolean` | Verdadeiro para administrador ativo. |
| `turmas_matriculadas()` | `setof integer` | Turmas em que o usuário está matriculado. |
| `turmas_lecionadas()` | `setof integer` | Turmas em que o usuário é o professor. |
| `turmas_visiveis()` | `setof integer` | União das duas anteriores. |
| `eh_representante(turma)` | `boolean` | Se o usuário é representante da turma. |
| `pode_ensinar(turma)` | `boolean` | Administrador, ou professor validado, ativo e responsável pela turma. |
| `pode_publicar_na_turma(turma)` | `boolean` | `pode_ensinar` ou representante da turma (avisos, eventos e avaliações). |
| `nome_usuario(id)` | `text` | Nome de exibição sem expor e-mail ou RA. |
| `periodo_atual()` | `smallint` | Período mais recente que já começou. |
| `semana_do_periodo(periodo, data)` | `integer` | Semana atual dentro do período (de 1 ao total de semanas). |
| `entrar_na_turma(codigo)` | `integer` | Só para estudantes: matricula o usuário na turma do código de convite (erro P0002 se o código não existe). |
| `solicitar_perfil_professor()` | `void` | Estudante sem matrículas passa a `papel = professor` com `professor_validado = false`. |
| `sair_da_turma(turma)` | `void` | O estudante apaga a própria matrícula em curso na turma (as faltas dela vão junto). |
| `resumo_plataforma()` | `jsonb` | Só para o administrador: total de perguntas ao assistente em 7 dias e distribuição do risco por nível, sem identificar ninguém. |
| `ocupacao_espacos(dia)` | tabela | Reservas confirmadas do dia (espaço, início, fim, se é minha), sem dizer quem reservou. |
| `leituras_aviso(aviso)` | `jsonb` | `{lidas, total}` para quem publicou ou pode publicar na turma. |
| `agregados_turma(turma)` | `jsonb` | Só para quem `pode_ensinar`: número de alunos, distribuição do risco, média de faltas, quantos estão perto do limite (75%), média por avaliação (com 5 ou mais notas) e dúvidas frequentes (termos de 3 ou mais estudantes). Turmas com menos de 5 estudantes retornam só `{alunos, suficiente: false}`. |
| `auditar()` | gatilho | Grava em `log_auditoria` cada insert/update/delete feito por um usuário (o seed não é auditado). |
| `proteger_usuario()` | gatilho | Impede que um usuário comum altere papel, validação, status, e-mail, auth_id ou um RA já preenchido. |

## Controle de acesso (RLS)

- A API conecta como dono do banco e, em cada requisição autenticada, abre uma transação, executa `set_config('app.usuario_id', <id>, true)` e `SET LOCAL ROLE acadly_app` (`server/banco.ts`). A partir daí o PostgreSQL só devolve e aceita as linhas permitidas pelas políticas de cada tabela (resumidas acima, em "Acesso (RLS)").
- O papel `acadly_app` tem select/insert/update/delete nas tabelas do schema `public`, exceto escrita em `log_auditoria`, e nenhuma permissão nas tabelas `auth_*`.
- Operações de sistema (migrações, seed, criação do perfil no cadastro, apagar sessões de conta desativada, carga do modelo) rodam sem trocar de papel (`banco.sistema()`).
- Erros do banco viram respostas HTTP em `server/util.ts`: 42501 → 403, 23P01 → 409 (conflito de reserva), 23505 → 409, 23503 → 400, 23514 → 400, P0002 → 404.
