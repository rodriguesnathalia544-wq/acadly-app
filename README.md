# Acadly

Aplicativo web que organiza o semestre de estudantes e professores: aulas, tarefas e Pomodoro, agenda com o calendário da faculdade, avisos e materiais das turmas, horas complementares, pedidos de reserva de espaços e um Dashboard que estima o risco de reprovação por disciplina com um modelo treinado em dados reais.

TCC de Sistemas de Informação (UNIP, 2026): Bianca Leal Herrador, Leticia Vital Gomes e Nathalia Bolognese Rodrigues. Orientador: Prof. Ricardo Rodrigues.

## Como rodar no computador

1. Instale o Node.js 22 (o 20 também funciona): https://nodejs.org
2. Na pasta do projeto: `npm install`
3. Suba tudo: `npm run dev` e abra http://127.0.0.1:8443

Na primeira vez, o banco é criado em `server/data/pg` com os dados de demonstração. Não precisa instalar PostgreSQL: o projeto usa o PGlite, que é o próprio PostgreSQL rodando dentro do Node.

Se o banco local foi criado por uma versão anterior (antes de 18/12), a API avisa e não sobe. Rode `npm run db:reset` uma vez.

### Contas de demonstração (senha de todas: `acadly2026`)

| Conta | Papel |
|---|---|
| lucas.silva@example.com | Estudante (4º semestre de SI) |
| marina.costa@example.com | Outra estudante da mesma turma |
| ricardo.rodrigues@example.com | Professor de Engenharia de Software |
| admin@example.com | Administrador do Acadly (equipe da plataforma) |

A tela de login lista essas contas; é só clicar para preencher.

O cadastro só aceita e-mail institucional: o e-mail precisa estar no cadastro (fictício) da faculdade, e o papel e o nome vêm de lá. Para testar, use `novo.aluno1@example.com`, `novo.aluno2@example.com` ou `novo.aluno3@example.com` (alunos da faculdade que ainda não têm conta). Um e-mail fora do cadastro é recusado.

### Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | API em 127.0.0.1:3001 e telas em 127.0.0.1:8443 |
| `npm run db:reset` | Apaga o banco local e recria os dados de demonstração. Pare o `npm run dev` antes. As datas são relativas ao dia em que ele roda (a semana atual é sempre a 13ª), então rode perto da apresentação. |
| `npm test` | Testes automáticos: testes de aceite do checklist, CT007, CT009, CT020, upload de arquivos, contraste e paridade do modelo |
| `npm run typecheck` | Confere os tipos do front-end e da API |
| `npm run build` e depois `npm start` | Versão de produção: telas e API juntas em 127.0.0.1:3000 |

## Os dois domínios de dados

O Acadly separa o que é da faculdade do que é dele, no mesmo PostgreSQL:

- **Banco institucional representado** (schema `inst`): alunos, docentes, cursos, turmas, matrículas, horários, avaliações, notas, faltas, horas complementares, calendário, espaços com a ocupação oficial e contatos. Os dados são **fictícios** e representam o sistema acadêmico da faculdade; não é uma conexão com a UNIP real. O Acadly só tem permissão de **leitura** nesse schema, e cada pessoa só lê os registros do próprio vínculo. Quem grava ali é o script de dados (`server/seed.ts`), que faz o papel da faculdade.
- **Banco do Acadly** (schema `public`): contas, compromissos pessoais, tarefas, sessões de estudo, avisos e materiais dos professores, pedidos de reserva, perguntas ao assistente, predições de risco, solicitações LGPD e auditoria.

Por isso nenhuma tela nem chamada direta à API altera nota, falta, matrícula, turma ou hora complementar: o banco recusa a escrita (erro de permissão), e os testes conferem isso.

## Perfis

| Perfil | O que faz no Acadly |
|---|---|
| Estudante | Consulta notas, faltas, turmas e horas lançadas pela faculdade; vê o risco estimado e simula "e se eu…"; organiza tarefas, Pomodoro e compromissos pessoais; lê avisos; baixa e pesquisa os materiais; usa o assistente; exporta os próprios dados (.xlsx); pede acesso aos dados ou exclusão da conta. Não acessa reservas. |
| Professor | Vê as turmas que leciona e só números agregados (turmas com 5 ou mais estudantes); envia materiais em PDF, PowerPoint ou Word; publica avisos nas próprias turmas; pede reserva de espaços; agenda, alertas e contatos; exporta os próprios dados; pede acesso ou exclusão. |
| Administrador do Acadly | Usuários (lista, ativa/desativa e exclui contas do Acadly), LGPD, Auditoria e Base do assistente. Não vê nem altera registros acadêmicos. |

Não existe mais representante de turma nem "professor aguardando validação": o papel vem do cadastro da faculdade.

## Como o sistema está organizado

| Pasta | Conteúdo |
|---|---|
| `src/app/` | Telas (React + Tailwind, a partir do protótipo do Figma Make), responsivas: no celular, abas embaixo; no tablet e no computador, menu lateral |
| `server/` | API (Express 5). `rotas/` tem um arquivo por área: perfil, organização, desempenho, estudos, recursos, professor e administrador. `extracao.ts` confere e lê os arquivos enviados; `xlsx.ts` e `exportacao.ts` montam a planilha da LGPD |
| `db/` | Banco em SQL: banco institucional (`001`), banco do Acadly (`002`), funções e view do modelo (`003`), permissões e RLS (`004`) e tabelas de login (`005`) |
| `ml/` | Notebook do modelo de risco (CRISP-DM), métricas, figuras e o relatório para o capítulo de ciência de dados |
| `src/shared/modeloRisco.ts` | O modelo exportado pelo notebook; roda igual na API e no navegador |
| `docs/` | Diagramas em PlantUML, imagens prontas e dicionário de dados |
| `tests/` | Testes automáticos |

### Pontos que respondem à banca e ao checklist

- **SGBD real com persistência**: PostgreSQL (PGlite no computador; PostgreSQL gerenciado em produção, pela variável `DATABASE_URL`).
- **Dados institucionais só para consulta**: o papel do banco usado pela API tem só `SELECT` no schema `inst`. As políticas de RLS filtram pelo vínculo (o estudante lê as próprias matrículas; o professor, as turmas que leciona; o administrador, nenhum registro individual).
- **Agenda com origem**: cada evento diz se veio do calendário da faculdade (só consulta) ou se é um compromisso seu (acadêmico ou pessoal, editável).
- **Materiais em arquivo**: o professor envia PDF, PowerPoint (.pptx) ou Word (.docx) de até 10 MB. O servidor confere o vínculo com a turma, a extensão, o tipo, a assinatura do arquivo e o tamanho, e extrai o texto de cada página, slide ou parte para a busca, o resumo e os flashcards (montados por regra, com a fonte).
- **Reserva como solicitação**: o professor consulta espaços, capacidade, horários e a ocupação oficial e envia um pedido. A tela mostra: "Sua solicitação será analisada pela instituição. A confirmação será comunicada pelo e-mail institucional oficial." O Acadly não confirma, não cancela e não muda a agenda oficial dos espaços. É uma demonstração: não há envio de e-mail.
- **LGPD**: exportação dos próprios dados em planilha `.xlsx` (só dados da pessoa, conferido nos testes), pedidos de acesso e de exclusão da conta, e a exclusão apaga só os dados do Acadly. Operações relevantes ficam em `log_auditoria`, gravado por gatilho.
- **Ciência de dados**: regressão logística treinada com dados reais e públicos (UCI Student Performance), comparada com árvore, random forest e gradient boosting em validação cruzada agrupada por estudante; o modelo foi validado e está documentado em `ml/RELATORIO.md`. A base fictícia da faculdade só alimenta a demonstração. A tela explica o risco em linguagem simples, sempre como estimativa.
- **Login de verdade**: biblioteca Better Auth, senha guardada só como hash (scrypt) e sessão em cookie httpOnly. Não é um login escrito do zero.
- **Assistente**: responde com os dados do próprio estudante, os avisos da turma, a base de conhecimento mantida pelo administrador e os materiais dos professores, sempre mostrando a fonte. Funciona por regras e busca, sem IA generativa.
- **Testes**: os testes mínimos de aceite do checklist, CT007 (a faculdade lança uma falta ou nota e o Dashboard e o risco mudam), CT009 (indicadores conferidos com um cálculo independente) e CT020 (reserva continua sendo solicitação) estão em `tests/api.test.ts`. A conferência dos arquivos enviados está em `tests/extracao.test.ts`, e RNF005 (contraste) em `tests/contraste.test.ts`.

### Trabalhos futuros

- IA generativa no assistente (exige escolher provedor, custo e cuidados de LGPD com o envio de dados para terceiros).
- Integração com o sistema acadêmico real da faculdade, no lugar da base fictícia.
- Envio de e-mail institucional nos pedidos de reserva.

## Publicar (link para qualquer pessoa)

O caminho grátis usa o GitHub (guarda o código) e o Render (roda o app e o banco). O arquivo `render.yaml` já descreve tudo: o Render cria o banco PostgreSQL e o app de uma vez, com as configurações certas.

1. **Código no GitHub.** Instale o GitHub Desktop (https://desktop.github.com) e entre com a conta do GitHub. Em *File > Add local repository*, escolha a pasta `acadly-app`; quando ele disser que a pasta ainda não é um repositório, clique em *create a repository* e depois em *Create repository*. Em seguida, *Publish repository*, deixando marcado *Keep this code private*.
2. **Render.** Crie a conta em https://dashboard.render.com entrando com o GitHub e autorize o acesso ao repositório `acadly-app`.
3. **Blueprint.** No Render, clique em *New > Blueprint*, escolha o repositório e confirme. Ele pede o valor de `SENHA_DEMO`: escolha a senha (8 ou mais caracteres) que vocês vão passar para quem deve entrar nas contas de demonstração.
4. Espere o primeiro deploy (uns 5 a 10 minutos). O endereço aparece no topo do serviço `acadly`, no formato `https://acadly-xxxx.onrender.com`.

Para atualizar depois: faça a mudança no projeto, clique em *Commit to main* e *Push origin* no GitHub Desktop; o Render publica sozinho. Na primeira publicação desta versão, o Render recria o banco de demonstração uma vez (variável `RECRIAR_BANCO_DEMO=sim`), porque o esquema mudou.

Limites do plano grátis:
- O app "dorme" depois de 15 minutos sem acesso e leva cerca de 1 minuto para acordar. Abram o link um pouco antes de mostrar.
- O banco grátis do Render é apagado 30 dias depois de criado. Se precisarem do link por mais tempo, troquem para um banco do Neon (grátis e sem prazo): criem o projeto no Neon e coloquem a URL de conexão dele em `DATABASE_URL`, apagando a variável `DATABASE_SSL`.
- Os dados de demonstração são criados no dia do primeiro início do banco. Para a apresentação ao vivo, o mais garantido é rodar no notebook com `npm run db:reset`.

No link público, só e-mails que estão no cadastro fictício da faculdade criam conta. As contas de demonstração aparecem na tela de login sem a senha, que só vocês passam.

Variáveis que o `render.yaml` define (para outra hospedagem, configure as mesmas):

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | URL do PostgreSQL |
| `DATABASE_SSL` | vazio = TLS conferindo o certificado (padrão); `0` = sem TLS, só em rede interna; `sem-verificacao` = TLS sem conferir o certificado |
| `BETTER_AUTH_SECRET` | Texto aleatório com 32 caracteres ou mais |
| `HOST` | `0.0.0.0` (só na plataforma: ela recebe o tráfego e repassa para o app) |
| `PORT` | A plataforma define sozinha |
| `TZ` | `America/Sao_Paulo` |
| `SEMEAR_DEMO` | `1`: cria os dados de demonstração no primeiro início |
| `RECRIAR_BANCO_DEMO` | `sim`: se o banco foi criado por uma versão antiga do esquema, apaga e recria o banco de demonstração. Com o esquema atual, não faz nada |
| `MOSTRAR_CONTAS_DEMO` | `1`: lista as contas de demonstração e os e-mails de teste do cadastro na tela de login |
| `SENHA_DEMO` | Senha das contas de demonstração (8 ou mais caracteres) |
| `URL_PUBLICA` | Endereço público do site. No Render não precisa: ele usa `RENDER_EXTERNAL_URL` |
| `ORIGENS_CONFIAVEIS` | Opcional: outros endereços do site, separados por vírgula |
| `APP_FUSO` | Opcional (padrão `America/Sao_Paulo`) |
| `MEDIA_MINIMA` | Opcional (padrão `6`): média usada em "quanto falta para fechar" |

## Observações

- Use npm. O `pnpm-workspace.yaml` veio do Make e limita os binários a Linux.
- Os servidores locais escutam só em 127.0.0.1, então ninguém da rede acessa o app enquanto vocês desenvolvem.
- `src/imports/` guarda o PDF do TCC que foi enviado ao Make. O app não usa esse arquivo e ele não vai para o GitHub (está no `.gitignore`).
- `npm audit` ainda aponta alertas no vitest (só roda nos testes) e no `tar` usado pelo Tailwind durante o build. Nenhum dos dois vai para o site publicado; a correção do vitest exige trocar de versão principal.
- O protótipo original do Figma Make está em `acadly-figma-make-code.zip`, na pasta acima desta.
