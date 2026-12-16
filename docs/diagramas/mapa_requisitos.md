# Mapa entre casos de uso e requisitos

Este mapa liga cada caso de uso dos novos diagramas (`01a`, `01b` e `01c`) aos requisitos do TCC atual (Tabela 5 – RF001 a RF022; Tabela 6 – RNF001 a RNF010) e aos casos de uso antigos (Tabelas 9 a 12 – UC001 a UC056). Quando o caso de uso não tem requisito correspondente no texto, ele aparece como **NOVO** e o requisito sugerido precisa ser acrescentado ao TCC. Os códigos RF023 em diante e RNF011 em diante são uma **proposta de numeração**; o grupo pode ajustá-la.

Coluna "Implementação": rota da API e tabelas do banco que realizam o caso de uso (código em `server/rotas/*.ts` e `db/*.sql`).

## 1. Casos de uso do Estudante e do Representante (`01a` e `01b`)

| Caso de uso | Ator | Requisito no TCC | UC antigos | Implementação | Situação |
|---|---|---|---|---|---|
| Cadastrar-se | Estudante | — | — | `POST /api/auth/sign-up/email`; `auth_user`, `auth_account`, `usuario` | **NOVO** → RF023 |
| Entrar (login) / Sair | Todos | — (RNF008 citava controle de acesso como futuro) | — | `POST /api/auth/sign-in/email`, `/sign-out`, `GET /api/auth/get-session`; `auth_session` | **NOVO** → RF023 |
| Manter meu perfil | Estudante | — | — | `GET/PATCH /api/eu`, `GET /api/cursos`; `usuario` | **NOVO** → RF024 |
| Entrar na turma por código de convite | Estudante | — | — | `POST /api/turmas/entrar`; `app.entrar_na_turma`, `matricula` | **NOVO** → RF025 |
| Consultar painel inicial | Estudante | RF001, RF016 | UC001–UC005 | `GET /api/inicio`, `GET /api/turmas` | Existente (deixa de ser "Simulado") |
| Gerenciar tarefas | Estudante | RF002 | UC006–UC008 | `GET/POST/PATCH/DELETE /api/tarefas`; `tarefa` | Existente (agora persistido) |
| Consultar agenda | Estudante | RF003 | UC009, UC010 | `GET /api/agenda`; `evento` | Existente (deixa de ser "Simulado") |
| Registrar compromisso pessoal | Estudante | RF018 (Futuro) | — | `POST/DELETE /api/agenda`; `evento.dono_id` | Existente; mudar RF018 de "Futuro" para implementado |
| Receber avisos e notificações | Estudante | RF004 | UC011 | `GET /api/alertas`; `aviso`, `notificacao` | Existente; agora com notificação automática de risco → complementar RF004 |
| Marcar aviso como lido | Estudante | RF004 | — | `POST /api/avisos/:id/lido`, `POST /api/notificacoes/:id/lida`, `POST /api/alertas/ler-tudo`; `leitura_aviso` | **NOVO** (detalhe de RF004) |
| Registrar falta | Estudante | — (RF006 só exibia faltas fictícias) | — | `GET/POST/DELETE /api/faltas`; `falta` | **NOVO** → RF026 |
| Registrar nota | Estudante | — (RF006 só exibia notas fictícias) | — | `GET /api/notas`, `PUT/DELETE /api/notas/:id`; `nota` | **NOVO** → RF026 |
| Consultar dashboard | Estudante | RF006, RF007, RF008 | UC012–UC022 | `GET /api/dashboard` | Existente (dados reais do banco, não mais fictícios) |
| Ver risco de reprovação (inclui Calcular risco) | Estudante | — | — | `GET /api/risco`; `vw_variaveis_modelo`, `predicao_risco`, `modelo_preditivo`, `notificacao` | **NOVO** → RF027 |
| Simular risco ("e se eu...") | Estudante | — | — | `POST /api/risco/simular` | **NOVO** → RF027 |
| Consultar materiais da turma / Buscar nos materiais | Estudante | RF009 | UC023, UC025, UC029 | `GET /api/materiais`, `GET /api/materiais/busca`; `material`, `trecho_material` | Existente; o "baixar materiais" (UC025) não existe mais: o material é publicado como trechos |
| Gerar resumo, pontos de prova ou flashcards | Estudante | RF010 | UC026–UC028 | `POST /api/materiais/gerar` | Existente (sai de "Simulado": montado dos trechos reais, com citação) |
| Perguntar ao assistente | Estudante | RF011, RF012 | UC024, UC030, UC031, UC039–UC042 | `POST /api/assistente`, `GET /api/assistente/historico`; `interacao_ia`, `base_conhecimento` | Existente; RF011 e RF012 viraram um único assistente (canal `chatbot` ou `dashboard`) |
| Usar Pomodoro (inclui Registrar sessão de estudo) | Estudante | RF005 | UC034–UC038 | `POST /api/estudo`, `GET /api/estudo/hoje`; `sessao_estudo` | Existente; agora grava as sessões, que alimentam o modelo de risco |
| Registrar horas complementares / Consultar horas por categoria | Estudante | RF013 | UC043–UC046 | `GET/POST/DELETE /api/horas`; `atividade_complementar`, `categoria_atividade` | Existente; "Registrar" é **NOVO** (RF013 só consultava) |
| Reservar espaço (inclui Verificar conflito) | Estudante | RF014 | UC047–UC051 | `GET /api/espacos?dia=`, `POST /api/reservas`; `reserva` (`reserva_sem_conflito`) | Existente (sai de "Simulado": a disponibilidade é real e o banco impede conflito) |
| Cancelar reserva | Estudante | RF021 (Futuro) | — | `GET /api/reservas`, `DELETE /api/reservas/:id` | Existente; mudar RF021 de "Futuro" para implementado |
| Consultar contatos institucionais | Estudante | RF015 | UC052–UC056 | `GET /api/contatos`; `contato_institucional` | Existente |
| Exportar meus dados | Estudante | RNF007 (Futuro) | — | `GET /api/eu/dados` | **NOVO** → RF028 |
| Solicitar atendimento LGPD | Estudante | RNF007 (Futuro) | — | `GET/POST /api/eu/solicitacoes`; `solicitacao_lgpd` | **NOVO** → RF028 |
| Solicitar perfil de professor | Estudante | — | — | `POST /api/eu/perfil-professor`; `app.solicitar_perfil_professor` | **NOVO** → RF029 |
| Publicar aviso da turma | Representante | — | — | `POST /api/avisos`, `GET /api/avisos/meus`, `DELETE /api/avisos/:id`; `aviso` | **NOVO** → RF030 |
| Publicar evento da turma | Representante | — | — | `POST /api/agenda` (com turma); `evento` | **NOVO** → RF030 |
| Publicar avaliação da turma | Representante | — | — | `POST /api/avaliacoes`; `avaliacao` (+ `evento` e `aviso` automáticos) | **NOVO** → RF030 |
| Acompanhar leituras do aviso | Representante, Professor | — | — | `GET /api/avisos/:id/leituras`; `app.leituras_aviso` | **NOVO** → RF030 |

## 2. Casos de uso do Professor e do Administrador (`01c`)

| Caso de uso | Ator | Requisito no TCC | Implementação | Situação |
|---|---|---|---|---|
| Consultar minhas turmas | Professor | — | `GET /api/professor/turmas` | **NOVO** → RF031 |
| Publicar material (com trechos) | Professor | RF020 (Futuro, era upload pelo estudante) | `GET/POST/DELETE /api/professor/materiais`; `material`, `trecho_material` | **NOVO** → RF031 (RF020 continua Futuro) |
| Publicar avaliação | Professor | — | `POST /api/avaliacoes` | **NOVO** → RF030 |
| Publicar aviso | Professor, Administrador | — | `POST /api/avisos` | **NOVO** → RF030 |
| Ver agregados da turma | Professor | — | `GET /api/professor/turmas/:id/agregados`; `app.agregados_turma` | **NOVO** → RF032 |
| Verificar professor validado da turma (incluído) | — | RNF008 (Futuro) | política RLS com `app.pode_ensinar` | **NOVO** → RNF008 passa a aplicável |
| Consultar resumo da plataforma | Administrador | — | `GET /api/admin/resumo` | **NOVO** → RF033 |
| Validar professor | Administrador | — | `PATCH /api/admin/usuarios/:id` (`professor_validado`) | **NOVO** → RF033 |
| Gerenciar usuários (ativar/desativar) | Administrador | — | `GET/PATCH /api/admin/usuarios`, `DELETE /api/admin/usuarios/:id` | **NOVO** → RF033 |
| Atribuir professor e representante | Administrador | — | `GET/PATCH /api/admin/turmas`, `GET /api/admin/turmas/:id/alunos`, `PATCH /api/admin/matriculas/:id` | **NOVO** → RF033 |
| Manter base de conhecimento | Administrador | RF012 (indiretamente) | `GET/POST/PATCH/DELETE /api/admin/base`; `base_conhecimento` | **NOVO** → RF034 |
| Manter espaços e contatos | Administrador | RF014, RF015 (indiretamente) | `/api/admin/espacos`, `/api/admin/contatos`; `espaco`, `contato_institucional` | **NOVO** → RF034 |
| Atender solicitações LGPD | Administrador | RNF007 (Futuro) | `GET/PATCH /api/admin/lgpd`, `DELETE /api/admin/usuarios/:id` (exclusão) | **NOVO** → RF035 |
| Consultar auditoria | Administrador | RNF009 (Futuro) | `GET /api/admin/auditoria`; `log_auditoria` | **NOVO** → RF035 |
| Consultar modelo ativo | Administrador (e qualquer usuário logado em `GET /api/modelo`) | — | `GET /api/admin/modelos`, `GET /api/modelo`; `modelo_preditivo` | **NOVO** → RF027 |

## 3. Requisitos funcionais novos (proposta)

| Código | Nome | Descrição sugerida |
|---|---|---|
| RF023 | Cadastro e login | Cadastro com nome, e-mail e senha (8 a 72 caracteres, hash scrypt), login, sessão em cookie httpOnly de 7 dias e saída. Todo cadastro novo é Estudante. |
| RF024 | Perfil do usuário | Consultar e editar nome, RA, curso e semestre. |
| RF025 | Entrada na turma por código | O estudante entra na turma informando o código de convite de 6 caracteres. |
| RF026 | Registro de notas e faltas | O estudante registra as próprias notas por avaliação e as faltas por dia (1 a 4 aulas), com limite de 25% das aulas por disciplina. |
| RF027 | Risco de reprovação | Calcular a probabilidade de reprovação por disciplina com o modelo de regressão logística (variante A sem nota; B com a nota da P1), mostrar os fatores, permitir simulação e avisar quando o risco fica alto. Consultar a versão ativa do modelo. |
| RF028 | Direitos do titular (LGPD) | Exportar os próprios dados e abrir solicitações de acesso, correção, exclusão ou portabilidade. |
| RF029 | Pedido de perfil de professor | Um estudante sem matrículas pede o perfil de professor, que fica pendente até a validação. |
| RF030 | Publicações da turma | Professor validado e representante publicam avisos, eventos e avaliações da turma; o autor acompanha quantos leram o aviso. |
| RF031 | Área do professor | O professor validado vê as turmas que leciona e publica materiais em trechos (slide, texto, ponto de prova, flashcard). |
| RF032 | Dados agregados da turma | O professor vê apenas números agregados (risco, faltas, médias, dúvidas frequentes) e só em turmas com 5 ou mais estudantes. |
| RF033 | Gestão de usuários e turmas | O administrador valida professores, ativa ou desativa contas, atribui professor à turma e marca representantes. |
| RF034 | Manutenção de cadastros | O administrador mantém a base de conhecimento do assistente, os espaços reserváveis e os contatos institucionais. |
| RF035 | Atendimento LGPD e auditoria | O administrador atende as solicitações LGPD (inclusive exclusão da conta) e consulta o registro de auditoria. |

## 4. Requisitos não funcionais: o que muda

| Código | Situação no TCC | Situação no código atual |
|---|---|---|
| RNF001–RNF006 | Protótipo | Continuam válidos; precisam ser verificados de novo na nova interface (RNF003 Responsividade estava "Não atendido"). |
| RNF007 Privacidade dos Dados | Implementação futura | Aplicável: minimização (o modelo usa só dados registrados pelo estudante), exportação dos dados, solicitações LGPD, agregados só com 5 ou mais estudantes. |
| RNF008 Controle de Acesso | Implementação futura | Aplicável: login, papéis (estudante, representante, professor, administrador) e RLS no PostgreSQL. |
| RNF009 Integridade das Informações | Implementação futura | Aplicável: chaves estrangeiras, restrições CHECK/UNIQUE, restrição de exclusão nas reservas, transação por requisição e auditoria. |
| RNF010 Interoperabilidade | Implementação futura | Parcial: API HTTP/JSON e PostgreSQL padrão; sem integração com sistemas da instituição. |
| **RNF011 Persistência em SGBD** (NOVO) | — | Dados em PostgreSQL (PGlite local; PostgreSQL gerenciado em produção) com migrações versionadas (`db/NNN_*.sql`). |
| **RNF012 Segurança da autenticação** (NOVO) | — | Senha só como hash scrypt, cookie httpOnly/SameSite (Secure em HTTPS), limite de tentativas (8 logins e 5 cadastros por minuto), checagem de origem nas requisições que alteram dados. |
| **RNF013 Autorização no banco (RLS)** (NOVO) | — | Cada requisição roda com `SET LOCAL ROLE acadly_app` e `app.usuario_id`; as políticas decidem o que cada pessoa vê e altera. |
| **RNF014 Auditoria** (NOVO) | — | Alterações em notas, faltas, reservas, avisos, materiais, matrículas, usuários, base de conhecimento e solicitações LGPD ficam em `log_auditoria`. |
| **RNF015 Concorrência nas reservas** (NOVO) | — | O banco recusa reservas sobrepostas (SQLSTATE 23P01) e a API responde 409. |
| **RNF016 Transparência do modelo** (NOVO) | — | O modelo é treinado offline em notebook, versionado em `modelo_preditivo` e cada predição guarda entradas, fatores e versão. |

## 5. Requisitos antigos sem caso de uso nos novos diagramas

| Código | Motivo |
|---|---|
| RF007 Atualização de Indicadores | Comportamento interno (cálculo no banco), como já dizia o TCC. |
| RF008 Navegação Analítica, RF016 Navegação entre Módulos | Navegação da interface; ficam dentro de "Consultar dashboard" e "Consultar painel inicial". |
| RF017 Mapa do Campus, RF019 Tour Virtual, RF020 Upload pelo estudante, RF022 Visualização interna do arquivo | Continuam "Futuro": não há código nem tabela para eles. |
