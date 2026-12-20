# Diagramas UML e modelo de dados do Acadly

Os diagramas estão em PlantUML (texto, UTF-8), um por arquivo, e foram feitos a partir do código e do banco reais:

- banco: `db/001_banco_institucional.sql` (schema `inst`), `db/002_banco_acadly.sql` (schemas `public` e `app`), `db/003_funcoes.sql` (funções `app.*`, view `vw_variaveis_modelo`, `app.agregados_turma`, gatilho `app.auditar`), `db/004_seguranca.sql` (papel `acadly_app`, GRANTs, RLS, `app.proteger_usuario`), `db/005_autenticacao.sql` (tabelas `auth_*`) e `server/migracoes.ts` (tabela `migracao`);
- API: `server/*.ts` e `server/rotas/*.ts`;
- telas: `src/app/Shell.tsx`, `src/app/Entrar.tsx` e `src/app/telas/*.tsx`;
- testes de aceite: `tests/api.test.ts` e `tests/extracao.test.ts`.

As imagens em [`imagens/`](imagens/) (`.svg` e `.png`) foram geradas a partir destes mesmos arquivos `.puml`; se você editar um `.puml`, gere a imagem de novo.

## O desenho em poucas linhas

- **Dois domínios de dados no mesmo PostgreSQL**, separados por schema e por permissões: `inst` = banco institucional representado (dados acadêmicos **fictícios** da faculdade, 18 tabelas) e `public` = banco do Acadly (22 tabelas, contando as 4 `auth_*` e a `migracao`). O schema `app` guarda só funções.
- **O Acadly só lê o `inst`** (o papel `acadly_app` tem apenas `SELECT` e as políticas são só de leitura, filtradas pelo vínculo). Quem grava lá é a faculdade; nesta demonstração, o script `server/seed.ts`. Notas, faltas, turmas, matrículas e horas complementares são só consulta.
- **Perfis:** Estudante, Professor e Administrador do Acadly. O cadastro só aceita e-mail institucional (aluno ativo em `inst.aluno`, docente ativo em `inst.docente` ou a conta preparada do administrador); o papel e o nome vêm do cadastro da faculdade.
- **Professor:** vê só as turmas que leciona e só números agregados; envia material como arquivo (PDF, .pptx ou .docx, até 10 MB); publica avisos nas próprias turmas; solicita reserva de espaço (só um pedido: a confirmação vem da instituição pelo e-mail institucional, sem integração nesta demonstração).
- **Assistente** por regras e busca, sem IA generativa, sempre com a fonte (`interacao_assistente`). IA generativa fica como trabalho futuro.
- **Implantação:** local com Vite (127.0.0.1:8443), API (127.0.0.1:3001) e PGlite (`server/data/pg`); produção no Render (web service Node, plano free) com Render PostgreSQL.

## Lista de diagramas

| Arquivo | Tipo | O que mostra |
|---|---|---|
| `01a_casos_de_uso_estudante_organizacao.puml` | Casos de uso | Estudante: cadastro com e-mail institucional, login, painel inicial, minhas turmas, tarefas, agenda (calendário da faculdade + compromissos pessoais), avisos e notificações, notas e faltas (consulta), dashboard, risco e simulação. Ator externo Faculdade (sistema acadêmico). |
| `01b_casos_de_uso_estudante_estudos_recursos.puml` | Casos de uso | Estudante: materiais (consultar, baixar, buscar, resumo/pontos de prova/flashcards), assistente, Pomodoro, horas complementares (consulta), contatos, perfil, exportar dados (.xlsx) e LGPD (acesso ou exclusão). |
| `01c_casos_de_uso_professor_administrador.puml` | Casos de uso | Professor (turmas que leciona, agregados, envio de material como arquivo, avisos, espaços e solicitação de reserva, LGPD) e Administrador (contas, exclusão de conta, LGPD, auditoria, base do assistente). |
| `02_classes.puml` | Classes | Modelo completo: as 40 classes, separadas nos pacotes "Banco institucional (inst) – só leitura" e "Acadly (public)", com 49 associações e 18 enumerações. Grande: use como anexo ou abra o SVG. |
| `02a_classes_inst_estrutura.puml` | Classes | Parte 1 (inst): instituição, curso, período letivo, aluno, docente, disciplina, turma, matrícula, horário de aula. |
| `02b_classes_inst_desempenho_recursos.puml` | Classes | Parte 2 (inst): avaliação, nota, falta, categoria e atividade complementar, evento institucional, espaço, reserva oficial, contato. |
| `02c_classes_acadly_organizacao_comunicacao.puml` | Classes | Parte 3 (public): usuário, compromisso pessoal, tarefa, sessão de estudo, aviso, leitura do aviso, notificação. |
| `02d_classes_acadly_materiais_assistente.puml` | Classes | Parte 4 (public): material, arquivo do material, trecho, base de conhecimento, interação com o assistente. |
| `02e_classes_acadly_reservas_modelo_lgpd_auth.puml` | Classes | Parte 5 (public): solicitação de reserva, modelo preditivo, predição de risco, solicitação LGPD, log de auditoria, classes da Better Auth e migração. |
| `02f_classes_enumeracoes.puml` | Classes | Parte 6: as 18 enumerações (valores dos CHECK do banco) e onde cada uma é usada. |
| `03_der.puml` | DER | Modelo lógico completo: as 40 tabelas (18 no `inst`, 22 no `public`) com todas as colunas, PK/FK/UK e os 49 relacionamentos (9 deles entre os dois schemas), notação pé de galinha. Grande: use como anexo ou abra o SVG. |
| `03a_der_institucional.puml` | DER | Parte 1: as 18 tabelas do banco institucional representado (`inst.*`). |
| `03b_der_organizacao_comunicacao_estudos.puml` | DER | Parte 2: contas, organização, comunicação, materiais e assistente (12 tabelas). |
| `03c_der_reservas_modelo_lgpd_auditoria.puml` | DER | Parte 3: pedidos de reserva, modelo preditivo, predições, LGPD e auditoria (5 tabelas). |
| `03d_der_autenticacao_migracao.puml` | DER | Parte 4: tabelas `auth_*` da Better Auth e a tabela `migracao`. |
| `04_seq_login_cadastro.puml` | Sequência | Cadastro com e-mail institucional (hook `user.create.before`: 403 fora do cadastro da faculdade), login e requisição autenticada (sessão → conta → `SET LOCAL ROLE acadly_app` → RLS) e saída. |
| `05_seq_risco.puml` | Sequência | CT007: a faculdade lança falta ou nota → Dashboard → `vw_variaveis_modelo` sob RLS → `preverRisco` (variante A ou B) → `predicao_risco` só se as entradas mudaram → notificação quando o nível passa a alto; simulação. |
| `06_seq_assistente.puml` | Sequência | Assistente por regras e busca: dados do próprio estudante → avisos → base de conhecimento → trechos de material → registro em `interacao_assistente` com as fontes. |
| `07_seq_enviar_material.puml` | Sequência | Envio de material como arquivo: sessão e papel conferidos antes de ler o corpo (15 MB só nessa rota), `app.pode_ensinar`, extensão, MIME, assinatura e tamanho; extração (unpdf; fflate + XML); gravação de `material`, `arquivo_material`, `trecho_material` e aviso; busca e download pela turma. |
| `08_seq_solicitacao_reserva.puml` | Sequência | CT020: professor consulta espaços e ocupação oficial e envia a solicitação; 409 para horário ocupado ou já pedido; pop-up com o texto exato; a ocupação oficial não muda. |
| `09_atv_falta_lancada_alerta.puml` | Atividades | A faculdade lança a falta → risco recalculado no Dashboard → alerta quando o nível passa a alto. |
| `10_atv_cadastro_email_institucional.puml` | Atividades | Cadastro com e-mail institucional: limites, conta existente, conta preparada, consulta a `inst.aluno`/`inst.docente`, papel e nome vindos da faculdade. |
| `11_atv_solicitacao_reserva.puml` | Atividades | Solicitação de reserva: grade de 2 h, validações, 409, gravação do pedido, pop-up e resposta da instituição fora do Acadly. |
| `12_implantacao.puml` | Implantação | Local (Vite + API + PGlite), produção no Render (web service Node 22 + Render PostgreSQL com os schemas `inst`, `public` e `app`) e treinamento offline do modelo. |
| `13_componentes.puml` | Componentes | Telas por papel, grupos de rotas, `extracao.ts` (unpdf, fflate), `compat.ts`, `exportacao.ts` + `xlsx.ts`, risco, assistente, migrações, seed e o banco com os dois domínios. |

Os diagramas de casos de uso, classes e DER foram divididos em partes para ficarem legíveis numa página do TCC. Os arquivos `02_classes.puml` e `03_der.puml` têm o conteúdo completo, para anexo. `13_componentes.puml`, `02_classes.puml` e `03_der.puml` ficam melhores em página na horizontal.

Documentos ligados aos diagramas:

- [`mapa_requisitos.md`](mapa_requisitos.md): cada caso de uso com os requisitos, a implementação, os testes de aceite e o checklist do novo desenho.
- [`../dicionario_de_dados.md`](../dicionario_de_dados.md): dicionário de dados de todas as tabelas dos dois schemas, da view, das funções e dos gatilhos, com as permissões e as políticas de RLS como estão no SQL.

## Como abrir e editar

### No draw.io (diagrams.net)

1. Abra o draw.io (app.diagrams.net ou o aplicativo).
2. Menu **Organizar → Inserir → Avançado → PlantUML** (em inglês: *Arrange → Insert → Advanced → PlantUML*).
3. Apague o exemplo, cole todo o texto do arquivo `.puml` (de `@startuml` até `@enduml`) e clique em **Inserir**.
4. Para editar depois, dê dois cliques no diagrama: o draw.io reabre o texto PlantUML.

O draw.io desenha o PlantUML pelo servidor do plantuml.com, então precisa de internet. Para mudar caixas ou textos, edite o texto PlantUML, não a imagem.

### Outras opções

- **VS Code**: extensão *PlantUML* (jebbs.plantuml), com Java e Graphviz locais ou o servidor do plantuml.com.
- **Linha de comando**: veja "Como gerar as imagens" abaixo.

## Gerados a partir do SQL (não edite à mão)

O DER (`03_*.puml`), os diagramas de classes (`02_*.puml`) e o dicionário de dados são gerados a partir dos arquivos `db/*.sql` pelos scripts em [`ferramentas/`](ferramentas/) (Python 3, sem bibliotecas extras). `esquema.py` lê os cinco arquivos (nomes qualificados como `inst.turma` e referências `references inst.turma (id)`), as políticas, permissões, funções e gatilhos.

```
python docs/diagramas/ferramentas/gerar_der.py
python docs/diagramas/ferramentas/gerar_classes.py
python docs/diagramas/ferramentas/gerar_dicionario.py
```

Coluna nova sem descrição faz o `gerar_dicionario.py` parar com a lista do que falta: complete o texto no script. Coluna nova com `CHECK (col in (...))` precisa de um nome de enumeração em `gerar_classes.py`. Os diagramas de casos de uso, sequência, atividades, implantação e componentes são editados à mão.

## Como gerar as imagens

Renderização local (o servidor plantuml.com pode não estar acessível na rede): `ferramentas/renderizar.py` gera `imagens/*.svg` e `imagens/*.png` de todos os `.puml`, confere se algum SVG traz "Syntax Error" ou mensagem de erro do PlantUML e apaga imagens de `.puml` que não existem mais.

```
set PLANTUML_JAR=C:\caminho\plantuml-1.2026.10.jar
set JAVA=C:\caminho\java.exe
set GRAPHVIZ_DOT=C:\caminho\Graphviz-16.1.3-win64\bin\dot.exe
python docs/diagramas/ferramentas/renderizar.py
```

As imagens atuais foram geradas com o PlantUML 1.2026.10 (jar oficial do Maven Central), Java 25.0.5.1 (Temurin, pelo pacote `jdk4py` do pip) e Graphviz 16.1.3 (zip win64 do GitLab do Graphviz), em SVG e PNG (150 dpi; 110 dpi no `02_classes`). Os 25 arquivos foram processados sem erro.
