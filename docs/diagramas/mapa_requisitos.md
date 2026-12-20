# Mapa entre casos de uso e requisitos

Este mapa liga cada caso de uso dos diagramas `01a`, `01b` e `01c` aos requisitos do TCC (Tabela 5 – RF001 a RF022; Tabela 6 – RNF001 a RNF010), à implementação (rotas em `server/rotas/*.ts` e tabelas em `db/*.sql`) e aos testes de aceite (`tests/api.test.ts` e `tests/extracao.test.ts`). Quando o caso de uso não tem requisito no texto, aparece como **NOVO**; os códigos RF023 em diante e RNF011 em diante são uma **proposta de numeração**, que o grupo pode ajustar.

Os testes citados são os títulos dos blocos `describe`/`it` de `tests/api.test.ts` (a menos que outro arquivo seja indicado).

## 1. Estudante (`01a` e `01b`)

| Caso de uso | Requisito | Implementação | Teste de aceite | Situação |
|---|---|---|---|---|
| Cadastrar-se com e-mail institucional (inclui Conferir e-mail no cadastro da faculdade) | — | `POST /api/auth/sign-up/email`; hook `databaseHooks.user.create.before/after` em `server/auth.ts`; `inst.aluno`, `inst.docente` (leitura), `auth_user`, `auth_account`, `usuario` | "só e-mail institucional se cadastra; papel e nome vêm do cadastro da faculdade"; "e-mail fora do cadastro da faculdade é recusado, e o mesmo e-mail não se cadastra duas vezes" | **NOVO** → RF023 |
| Entrar (login) / Sair | RNF008 | `POST /api/auth/sign-in/email`, `/sign-out`, `GET /api/auth/get-session`; `auth_session` | "rotas de dados exigem sessão"; "pedidos vindos de outro site são recusados" | **NOVO** → RF023 |
| Consultar painel inicial | RF001, RF016 | `GET /api/inicio`; `inst.horario_aula`, `inst.evento`, `tarefa`, `aviso`, `notificacao` | — | Existente |
| Consultar minhas turmas (matrículas da faculdade) | — | `GET /api/turmas`; `inst.turma`, `inst.matricula` (RLS) | "não existem rotas para lançar notas, faltas, horas nem para entrar ou sair de turmas" | **NOVO** → RF024 |
| Gerenciar tarefas | RF002 | `GET/POST/PATCH/DELETE /api/tarefas`; `tarefa` | — | Existente (persistido) |
| Consultar agenda (calendário da faculdade + compromissos) | RF003 | `GET /api/agenda`; `inst.evento` (`origem = institucional`, `editavel = false`) + `evento_pessoal` | "eventos da faculdade vêm marcados como institucionais e não podem ser alterados" | Existente |
| Gerenciar compromissos pessoais | RF018 (Futuro) | `POST /api/agenda`, `PATCH/DELETE /api/agenda/pes-<id>` (`inst-<id>` → 403); `evento_pessoal` | "compromisso pessoal é editável só pelo dono e continua lá depois de sair e entrar" | Mudar RF018 de "Futuro" para implementado |
| Receber avisos e notificações / Marcar como lido | RF004 | `GET /api/alertas`, `POST /api/avisos/:id/lido`, `POST /api/notificacoes/:id/lida`, `POST /api/alertas/ler-tudo`; `aviso`, `leitura_aviso`, `notificacao` | "aviso do professor chega à turma e continua lá depois de novo login" | Existente; agora com alerta automático de risco |
| Consultar notas e faltas (lançadas pela faculdade) | RF006 | `GET /api/notas`, `GET /api/faltas`; `inst.avaliacao`, `inst.nota`, `inst.falta` (só leitura) | "notas e faltas mostradas são as lançadas pela faculdade"; "enxerga só os próprios registros na base institucional"; "o banco recusa escrever no banco institucional, mesmo com SQL direto" | Existente; dados vêm do banco institucional |
| Consultar dashboard | RF006, RF007, RF008 | `GET /api/dashboard` | CT009 "faltas por semana, por dia e médias de cada período"; CT007 "nota lançada pela faculdade recalcula a média ponderada da disciplina" | Existente (dados do banco) |
| Ver risco de reprovação (inclui Calcular risco) / Ver como o modelo foi treinado | — | `GET /api/risco`, `GET /api/modelo`; `vw_variaveis_modelo`, `predicao_risco`, `modelo_preditivo`, `notificacao` | CT007 "falta lançada pela faculdade muda faltas, frequência e risco no Dashboard"; "a predição de risco só é gravada de novo quando as entradas mudam" | **NOVO** → RF025 |
| Simular risco ("e se eu...") | — | `POST /api/risco/simular` (não grava) | — | **NOVO** → RF025 |
| Consultar materiais / Baixar o arquivo / Buscar no texto | RF009 | `GET /api/materiais`, `GET /api/materiais/:id/arquivo`, `GET /api/materiais/busca`; `material`, `arquivo_material`, `trecho_material` | "o professor envia um PDF; a turma vê, busca no texto e baixa o mesmo arquivo" | Existente (baixar volta a existir: o arquivo original fica guardado) |
| Montar resumo, pontos de prova ou flashcards | RF010 | `POST /api/materiais/gerar` (por regra, com citação) | — | Existente (montado dos trechos reais) |
| Perguntar ao assistente / Consultar histórico | RF011, RF012 | `POST /api/assistente`, `GET /api/assistente/historico`; `interacao_assistente`, `base_conhecimento` | — | Existente; por regras e busca, sem IA generativa, sempre com fonte |
| Usar Pomodoro (inclui Registrar sessão de estudo) | RF005 | `POST /api/estudo`, `GET /api/estudo/hoje`; `sessao_estudo` | — | Existente; as horas alimentam a variante A do modelo |
| Consultar horas complementares | RF013 | `GET /api/horas`; `inst.categoria_atividade`, `inst.atividade_complementar` (só leitura) | "não existem rotas para lançar notas, faltas, horas..." | Existente (só consulta; homologadas pela faculdade) |
| Consultar guia de contatos | RF015 | `GET /api/contatos`; `inst.contato` | — | Existente |
| Consultar perfil (dados da faculdade) | — | `GET /api/eu` (sem edição) | — | **NOVO** → RF024 |
| Exportar meus dados (.xlsx) | RNF007 (Futuro) | `GET /api/eu/dados`; `server/exportacao.ts` + `server/xlsx.ts` (consultas sob RLS) | "a planilha .xlsx do estudante tem os dados dele e de mais ninguém" | **NOVO** → RF026 |
| Solicitar acesso aos dados ou exclusão da conta | RNF007 (Futuro) | `GET/POST /api/eu/solicitacoes`; `solicitacao_lgpd` (estudante: só `acesso` e `exclusao`) | "LGPD: o estudante pede só acesso aos dados ou exclusão da conta" | **NOVO** → RF026 |
| (não há) Reservar espaço | RF014 | `GET /api/espacos` e `POST /api/reservas` recusam o estudante (403); RLS de `inst.espaco` só para professor | "não chega à reserva de espaços (nem pela API nem pelo banco)" | RF014 passa a ser do professor (seção 2) |

## 2. Professor e Administrador (`01c`)

| Caso de uso | Ator | Requisito | Implementação | Teste de aceite | Situação |
|---|---|---|---|---|---|
| Cadastrar-se com e-mail institucional / Entrar | Professor | — | igual ao estudante; papel professor quando o e-mail é de `inst.docente` ativo | "só e-mail institucional se cadastra; papel e nome vêm do cadastro da faculdade" | **NOVO** → RF023 |
| Consultar turmas que leciono | Professor | — | `GET /api/professor/turmas`; `inst.turma.docente_id`, `app.turmas_lecionadas` | "vê as turmas que leciona e só números agregados, nunca dados individuais" | **NOVO** → RF027 |
| Ver números agregados da turma | Professor | — | `GET /api/professor/turmas/:id/agregados`; `app.agregados_turma` (mínimo 5 estudantes) | "não vê agregados nem publica aviso ou material em turma de outro professor"; "turmas com menos de 5 estudantes não mostram números" | **NOVO** → RF028 |
| Enviar material como arquivo (inclui Validar arquivo e Extrair texto em trechos) | Professor | RF020 (Futuro, era upload pelo estudante) | `POST /api/professor/materiais` (JSON base64, 15 MB só nessa rota); `server/extracao.ts` (unpdf; fflate + XML); `material`, `arquivo_material`, `trecho_material`, `aviso` | "o professor envia um PDF; a turma vê, busca no texto e baixa o mesmo arquivo"; "arquivo que não é PDF, PowerPoint ou Word é recusado pelo servidor"; `tests/extracao.test.ts` (conferência do arquivo e extração por página, slide e parte) | **NOVO** → RF027 (RF020 continua Futuro para o estudante) |
| Listar, baixar e apagar meus materiais | Professor | — | `GET /api/professor/materiais`, `GET /api/materiais/:id/arquivo`, `DELETE /api/professor/materiais/:id` | "o professor apaga só o próprio material" | **NOVO** → RF027 |
| Publicar aviso nas minhas turmas / Acompanhar leituras e apagar | Professor | RF004 (complemento) | `POST /api/avisos`, `GET /api/avisos/meus`, `GET /api/avisos/:id/leituras`, `DELETE /api/avisos/:id`; `app.pode_ensinar`, `app.leituras_aviso` | "aviso do professor chega à turma..."; "o estudante não publica aviso nem envia material" | **NOVO** → RF027 |
| Consultar agenda, alertas e contatos | Professor | RF003, RF004, RF015 | mesmas rotas do estudante | — | Existente |
| Consultar espaços, capacidade, horário e ocupação oficial | Professor | RF014 | `GET /api/espacos?dia=`; `inst.espaco`, `inst.reserva_espaco` (só leitura), `solicitacao_reserva` | — | Muda: recurso do professor |
| Solicitar reserva de espaço (inclui Conferir ocupação oficial e pedidos) | Professor | RF014, RF021 (Futuro) | `GET/POST /api/reservas`; `solicitacao_reserva` | CT020 "o pedido fica registrado, mostra o texto do pop-up e a agenda oficial não muda"; "horário já ocupado na agenda oficial da faculdade não pode ser pedido" | Muda: é só uma solicitação. RF021 (cancelamento) continua Futuro: o Acadly não confirma nem cancela |
| Exportar meus dados / Abrir solicitação LGPD | Professor, Administrador | RNF007 | `GET /api/eu/dados`, `POST /api/eu/solicitacoes` (professor: acesso e exclusão; administrador: os quatro tipos) | "a planilha do professor não traz dados individuais de estudantes" | **NOVO** → RF026 |
| Gerenciar contas do Acadly (listar, ativar/desativar) | Administrador | RNF008 | `GET/PATCH /api/admin/usuarios` (só `ativo`; desativar apaga as sessões) | "o administrador desativa a conta e o acesso é cortado na hora"; "só o administrador acessa a administração, e as abas antigas não existem mais" | **NOVO** → RF029 |
| Excluir conta do Acadly | Administrador | RNF007 | `DELETE /api/admin/usuarios/:id` (encerra a solicitação de exclusão aberta) | "excluir a conta (LGPD) apaga os dados do Acadly e mantém o cadastro da faculdade" | **NOVO** → RF030 |
| Atender ou recusar solicitações LGPD | Administrador | RNF007 | `GET/PATCH /api/admin/lgpd` (exclusão é atendida pelo "Excluir conta"); notificação ao titular | — | **NOVO** → RF030 |
| Consultar auditoria | Administrador | RNF009 | `GET /api/admin/auditoria`; `log_auditoria` (escrito só pelo gatilho `app.auditar`) | "as operações relevantes ficam registradas com quem fez" | **NOVO** → RF030 |
| Manter base do assistente | Administrador | RF012 (indiretamente) | `GET/POST/PATCH/DELETE /api/admin/base`; `base_conhecimento` | — | **NOVO** → RF031 |
| (limite) Não lê nem altera registros oficiais | Administrador | RNF008 | RLS do `inst` filtra pelo vínculo; sem GRANT de escrita; gatilho `app.proteger_usuario` | "não lê nem altera registros acadêmicos oficiais" | **NOVO** → RNF013 |

## 3. Requisitos funcionais novos (proposta)

| Código | Nome | Descrição sugerida |
|---|---|---|
| RF023 | Cadastro com e-mail institucional e login | Cadastro só para e-mails que existem no cadastro da faculdade (aluno ativo ou docente ativo) ou para a conta preparada do administrador; o papel e o nome vêm desse cadastro. Senha de 8 a 72 caracteres guardada como hash scrypt, sessão em cookie httpOnly de 7 dias e saída. |
| RF024 | Consulta do vínculo acadêmico | O estudante consulta perfil (RA, curso, semestre) e turmas do período como estão no cadastro da faculdade, sem edição nem entrada/saída de turma. |
| RF025 | Risco de reprovação | Estimar a probabilidade de reprovação por disciplina com a regressão logística v2026.12.2 (variante A antes da P1; B depois da P1), mostrar os fatores como estimativa, permitir simulação e avisar quando o nível passa a alto. |
| RF026 | Direitos do titular (LGPD) | Exportar os próprios dados em planilha .xlsx e abrir solicitações (estudante e professor: acesso e exclusão; administrador: acesso, correção, exclusão e portabilidade). |
| RF027 | Área do professor | O professor vê as turmas que leciona no cadastro da faculdade, envia materiais como arquivo (PDF, .pptx, .docx até 10 MB, conferidos no servidor e com o texto extraído para busca) e publica avisos só nessas turmas. |
| RF028 | Dados agregados da turma | O professor vê apenas números agregados (risco, faltas, médias, dúvidas frequentes) e só em turmas com 5 ou mais estudantes. |
| RF029 | Controle de contas | O administrador lista contas e ativa ou desativa o acesso; e-mail, papel e vínculo não mudam. |
| RF030 | Atendimento LGPD e auditoria | O administrador atende ou recusa solicitações LGPD, exclui a conta do Acadly (o cadastro da faculdade não muda) e consulta o registro de auditoria. |
| RF031 | Base do assistente | O administrador mantém as respostas da base de conhecimento usadas pelo assistente. |
| RF014 (nova redação) | Solicitação de reserva de espaços | O professor consulta espaços, capacidade, horário de funcionamento e ocupação oficial e envia uma solicitação; o Acadly recusa horário ocupado ou já pedido e informa que a confirmação virá pelo e-mail institucional oficial. |

## 4. Requisitos não funcionais: o que muda

| Código | Situação no TCC | Situação no código atual |
|---|---|---|
| RNF001–RNF006 | Protótipo | Continuam válidos; precisam ser verificados de novo na nova interface. |
| RNF007 Privacidade dos Dados | Implementação futura | Aplicável: dados oficiais só consultados, cada pessoa vê só os próprios registros, exportação .xlsx dos próprios dados, solicitações LGPD, agregados só com 5 ou mais estudantes. |
| RNF008 Controle de Acesso | Implementação futura | Aplicável: login, três papéis (estudante, professor, administrador) definidos pelo cadastro da faculdade, RLS no PostgreSQL. |
| RNF009 Integridade das Informações | Implementação futura | Aplicável: chaves estrangeiras, CHECK/UNIQUE, restrição `reserva_sem_conflito` na ocupação oficial, transação por requisição e auditoria. |
| RNF010 Interoperabilidade | Implementação futura | Parcial: API HTTP/JSON e PostgreSQL padrão. O banco institucional é representado (dados fictícios) num schema separado, que pode ser movido para outro banco depois; não há integração com o sistema real nem envio de e-mail. |
| **RNF011 Persistência em SGBD** (NOVO) | — | PostgreSQL (PGlite local; Render PostgreSQL em produção), migrações versionadas (`db/001` a `005`); banco de versão anterior é recusado (`BancoDesatualizado`) a menos que `RECRIAR_BANCO_DEMO=sim`. |
| **RNF012 Segurança da autenticação** (NOVO) | — | Hash scrypt, cookie httpOnly/SameSite (Secure em HTTPS), limite de tentativas (8 logins e 5 cadastros por minuto), checagem de origem e JSON nas requisições que alteram dados. |
| **RNF013 Separação dos domínios de dados** (NOVO) | — | Schema `inst` só com `SELECT` e políticas de leitura para `acadly_app`; nenhuma rota grava nota, falta, matrícula ou horas. |
| **RNF014 Autorização no banco (RLS)** (NOVO) | — | Cada requisição roda com `SET LOCAL ROLE acadly_app` e `app.usuario_id`; as políticas decidem o que cada pessoa vê e grava. |
| **RNF015 Auditoria** (NOVO) | — | Operações de usuários em `aviso`, `material`, `solicitacao_reserva`, `solicitacao_lgpd`, `base_conhecimento` (insert, update, delete) e `usuario` (update, delete) ficam em `log_auditoria`. |
| **RNF016 Segurança do envio de arquivos** (NOVO) | — | Sessão e papel conferidos antes de ler o corpo; extensão, MIME, assinatura e tamanho (10 MB) conferidos no servidor; download com `attachment` e CSP `sandbox`. |
| **RNF017 Transparência do modelo** (NOVO) | — | Modelo treinado offline com base pública (UCI, 991 matrículas de 647 estudantes), versionado em `modelo_preditivo`; cada predição guarda entradas, fatores e versão; textos sempre como estimativa. |

## 5. Requisitos antigos sem caso de uso nos diagramas

| Código | Motivo |
|---|---|
| RF007 Atualização de Indicadores | Comportamento interno (cálculo a partir dos dados da faculdade), dentro de "Consultar dashboard". |
| RF008 Navegação Analítica, RF016 Navegação entre Módulos | Navegação da interface; ficam dentro de "Consultar dashboard" e "Consultar painel inicial". |
| RF017 Mapa do Campus, RF019 Tour Virtual, RF020 Upload pelo estudante, RF021 Cancelamento de reserva, RF022 Visualização interna do arquivo | Continuam "Futuro": não há código para eles. |
| Assistente com IA generativa | Trabalho futuro; o assistente atual é por regras e busca. |

## 6. Checklist do novo desenho

| Item | Onde está no código | Onde está na documentação | Teste |
|---|---|---|---|
| Só três perfis (Estudante, Professor, Administrador); menu do administrador só com Administração e Perfil e privacidade | `CHECK` de `usuario.papel`; `src/app/Shell.tsx` | `01a`–`01c`, `02f`, dicionário (`usuario`) | "só o administrador acessa a administração, e as abas antigas não existem mais" |
| Cadastro só com e-mail institucional; papel e nome vindos da faculdade | `server/auth.ts` (`localizarVinculo`, hook `user.create.before`) | `04`, `10`, `01a`, `01c` | "só e-mail institucional se cadastra..."; "e-mail fora do cadastro da faculdade é recusado..." |
| Dois domínios no mesmo PostgreSQL (schemas `inst` e `public`) | `db/001`, `db/002` | `02_classes`, `03_der`, `12`, `13`, dicionário | — |
| `inst` só leitura para o Acadly (GRANT select; políticas só de leitura filtradas pelo vínculo) | `db/004_seguranca.sql` | `03a`, dicionário (cada tabela `inst`), `13` | "o banco recusa escrever no banco institucional, mesmo com SQL direto"; "enxerga só os próprios registros na base institucional" |
| Notas, faltas, turmas e horas só consulta | `server/rotas/desempenho.ts`, `recursos.ts`, `perfil.ts` | `01a`, `01b`, `05`, `09` | "não existem rotas para lançar notas, faltas, horas nem para entrar ou sair de turmas"; CT007 |
| Agenda com origem (`institucional` só leitura; `pes-`/`inst-`) | `server/rotas/organizacao.ts` | `01a` | "eventos da faculdade vêm marcados como institucionais..."; "compromisso pessoal é editável só pelo dono..." |
| Professor só nas próprias turmas e só agregados | `app.pode_ensinar`, `app.agregados_turma` | `01c`, `02a` (nota da Turma) | "vê as turmas que leciona..."; "não vê agregados..."; "turmas com menos de 5 estudantes..." |
| Upload de material como arquivo, validado e com texto extraído | `server/app.ts`, `server/rotas/professor.ts`, `server/extracao.ts`, `server/compat.ts` | `07`, `13`, `02d`, `03b` | "o professor envia um PDF..."; "arquivo que não é PDF, PowerPoint ou Word é recusado..."; `tests/extracao.test.ts` |
| Reserva como solicitação (409; pop-up; ocupação oficial não muda; sem confirmar/cancelar) | `server/rotas/recursos.ts`, `src/app/telas/Reservas.tsx`, políticas de `solicitacao_reserva` | `08`, `11`, `01c` | CT020 "o pedido fica registrado..."; "horário já ocupado na agenda oficial..."; "não chega à reserva de espaços..." |
| Exportação .xlsx só com os dados da pessoa | `server/exportacao.ts`, `server/xlsx.ts` | `01b`, `01c`, `13` | "a planilha .xlsx do estudante..."; "a planilha do professor não traz dados individuais de estudantes" |
| LGPD (acesso/exclusão para estudante e professor; quatro tipos para o administrador; exclusão pelo "Excluir conta") | `server/rotas/perfil.ts`, `admin.ts`, política `abertura` | `01b`, `01c`, dicionário (`solicitacao_lgpd`) | "LGPD: o estudante pede só acesso..."; "excluir a conta (LGPD) apaga os dados do Acadly e mantém o cadastro da faculdade" |
| Assistente sem IA generativa, sempre com fonte (`interacao_assistente`) | `server/assistente.ts` | `06`, `01b`, `13` | — |
| Modelo v2026.12.2 (variantes A e B; nova predição só se as entradas mudam) | `src/shared/modeloRisco.ts`, `server/risco.ts` | `05`, `09`, `12` | "a predição de risco só é gravada de novo quando as entradas mudam" |
| Auditoria por gatilho | `app.auditar` em `db/003_funcoes.sql` | `03c`, dicionário (Gatilhos) | "as operações relevantes ficam registradas com quem fez" |
| Implantação local (Vite + API + PGlite) e Render (web service + PostgreSQL) | `server/index.ts`, `server/banco.ts`, `render.yaml` | `12` | — |
