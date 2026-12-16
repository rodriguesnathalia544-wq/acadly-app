# Acadly

Aplicativo web para estudantes organizarem o semestre: aulas, tarefas e Pomodoro, agenda, avisos da turma, horas complementares, reserva de espaços e um Dashboard que estima o risco de reprovação por disciplina com um modelo treinado em dados reais.

TCC de Sistemas de Informação (UNIP, 2026): Bianca Leal Herrador, Leticia Vital Gomes e Nathalia Bolognese Rodrigues. Orientador: Prof. Ricardo Rodrigues.

## Como rodar no computador

1. Instale o Node.js 20 ou 22: https://nodejs.org
2. Na pasta do projeto: `npm install`
3. Suba tudo: `npm run dev` e abra http://127.0.0.1:8443

Na primeira vez, o banco é criado em `server/data/pg` com os dados de demonstração. Não precisa instalar PostgreSQL: o projeto usa o PGlite, que é o próprio PostgreSQL rodando dentro do Node.

### Contas de demonstração (senha de todas: `acadly2026`)

| Conta | Papel |
|---|---|
| lucas.silva@example.com | Estudante (4º semestre, SI) |
| marina.costa@example.com | Estudante e representante da turma SI4N |
| ricardo.rodrigues@example.com | Professor validado (Engenharia de Software) |
| paulo.mendes@example.com | Professor aguardando validação |
| admin@example.com | Administrador da plataforma |

A tela de login lista essas contas; é só clicar para preencher. Qualquer pessoa também pode criar conta com nome, e-mail e senha (vira estudante).

### Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | API em 127.0.0.1:3001 e telas em 127.0.0.1:8443 |
| `npm run db:reset` | Apaga o banco local e recria os dados de demonstração. Pare o `npm run dev` antes. As datas do seed são relativas ao dia em que ele roda (a semana atual é sempre a 13ª), então rode perto da apresentação. |
| `npm test` | Testes automáticos (CT007, CT009, CT020, RLS, contraste e paridade do modelo) |
| `npm run typecheck` | Confere os tipos do front-end e da API |
| `npm run build` e depois `npm start` | Versão de produção: telas e API juntas em 127.0.0.1:3000 |

## Como o sistema está organizado

| Pasta | Conteúdo |
|---|---|
| `src/app/` | Telas (React + Tailwind, a partir do protótipo do Figma Make), agora responsivas: no celular, abas embaixo; no tablet e no computador, menu lateral |
| `server/` | API (Express 5). `rotas/` tem um arquivo por área: perfil, organização, desempenho, estudos, recursos, professor e administrador |
| `db/` | Banco em SQL: tabelas (`001`), funções e view do modelo (`002`), segurança por linha (`003`) e tabelas de login (`004`) |
| `ml/` | Notebook do modelo de risco (CRISP-DM), métricas, figuras e o relatório para o capítulo de ciência de dados |
| `src/shared/modeloRisco.ts` | O modelo exportado pelo notebook; roda igual na API e no navegador |
| `docs/` | Diagramas em PlantUML (abrem no draw.io), imagens prontas e dicionário de dados |
| `tests/` | Testes automáticos |

### Pontos que respondem à banca

- **SGBD real com persistência**: PostgreSQL (PGlite no computador; um PostgreSQL gerenciado em produção, pela variável `DATABASE_URL`).
- **Segurança no próprio banco**: cada requisição roda como o usuário logado e as políticas de RLS decidem o que ele vê. O estudante só vê os próprios dados; o professor vê só números agregados e só em turmas com 5 ou mais estudantes; o administrador gerencia a plataforma. Alterações importantes ficam na tabela `log_auditoria` por gatilho.
- **Ciência de dados**: regressão logística treinada no conjunto UCI Student Performance, comparada com árvore, random forest e gradient boosting em validação cruzada agrupada por estudante. Detalhes em `ml/RELATORIO.md`.
- **Login de verdade**: biblioteca Better Auth, senha guardada só como hash (scrypt) e sessão em cookie httpOnly. Não é um login escrito do zero.
- **Assistente**: responde com os dados do próprio estudante, os avisos da turma, a base de conhecimento mantida pelo administrador e os trechos dos slides dos professores, sempre mostrando a fonte. Ele não usa IA generativa; no texto do TCC, chamem de assistente baseado em regras e busca.
- **Testes que estavam pendentes**: CT007 e CT009 (cálculos do Dashboard conferidos contra um cálculo independente) e CT020 (a reserva aparece na disponibilidade; duas reservas no mesmo horário viram erro 409) estão em `tests/api.test.ts`. RNF005 (contraste) está em `tests/contraste.test.ts`.

## Publicar (link para qualquer pessoa)

O caminho grátis usa o GitHub (guarda o código) e o Render (roda o app e o banco). O arquivo `render.yaml` já descreve tudo: o Render cria o banco PostgreSQL e o app de uma vez, com as configurações certas.

1. **Código no GitHub.** Instale o GitHub Desktop (https://desktop.github.com) e entre com a conta do GitHub. Em *File > Add local repository*, escolha a pasta `acadly-app`; quando ele disser que a pasta ainda não é um repositório, clique em *create a repository* e depois em *Create repository*. Em seguida, *Publish repository*, deixando marcado *Keep this code private*.
2. **Render.** Crie a conta em https://dashboard.render.com entrando com o GitHub e autorize o acesso ao repositório `acadly-app`.
3. **Blueprint.** No Render, clique em *New > Blueprint*, escolha o repositório e confirme. Ele pede o valor de `SENHA_DEMO`: escolha a senha (8 ou mais caracteres) que vocês vão passar para quem deve entrar nas contas de demonstração.
4. Espere o primeiro deploy (uns 5 a 10 minutos). O endereço aparece no topo do serviço `acadly`, no formato `https://acadly-xxxx.onrender.com`.

Para atualizar depois: faça a mudança no projeto, clique em *Commit to main* e *Push origin* no GitHub Desktop; o Render publica sozinho.

Limites do plano grátis:
- O app "dorme" depois de 15 minutos sem acesso e leva cerca de 1 minuto para acordar. Abram o link um pouco antes de mostrar.
- O banco grátis do Render é apagado 30 dias depois de criado. Se precisarem do link por mais tempo, troquem para um banco do Neon (grátis e sem prazo): criem o projeto no Neon e coloquem a URL de conexão dele em `DATABASE_URL`, apagando a variável `DATABASE_SSL`.
- Os dados de demonstração são criados no dia do primeiro deploy. Para a apresentação ao vivo, o mais garantido é rodar no notebook com `npm run db:reset`.

Com o link público, qualquer pessoa consegue criar conta de estudante. As contas de demonstração aparecem na tela de login sem a senha, que só vocês passam.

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
| `MOSTRAR_CONTAS_DEMO` | `1`: lista as contas de demonstração na tela de login |
| `SENHA_DEMO` | Senha das contas de demonstração (8 ou mais caracteres) |
| `URL_PUBLICA` | Endereço público do site. No Render não precisa: ele usa `RENDER_EXTERNAL_URL` |
| `ORIGENS_CONFIAVEIS` | Opcional: outros endereços do site, separados por vírgula |
| `APP_FUSO` | Opcional (padrão `America/Sao_Paulo`) |
| `MEDIA_MINIMA` | Opcional (padrão `6`): média usada em "quanto falta para fechar" |

## Observações

- Use npm. O `pnpm-workspace.yaml` veio do Make e limita os binários a Linux.
- Os servidores locais escutam só em 127.0.0.1, então ninguém da rede acessa o app enquanto vocês desenvolvem.
- `src/imports/` guarda o PDF do TCC que foi enviado ao Make. O app não usa esse arquivo; tirem antes de publicar o repositório se ele for público.
- `npm audit` ainda aponta alertas no vitest (só roda nos testes) e no `tar` usado pelo Tailwind durante o build. Nenhum dos dois vai para o site publicado; a correção do vitest exige trocar de versão principal.
- O protótipo original do Figma Make está em `acadly-figma-make-code.zip`, na pasta acima desta.
