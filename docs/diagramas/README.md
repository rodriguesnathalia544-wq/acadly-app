# Diagramas UML e modelo de dados do Acadly

Os diagramas estão em PlantUML (texto, UTF-8), um por arquivo, e foram feitos a partir do código e do banco reais: `db/001_esquema.sql` a `db/004_autenticacao.sql`, `server/*.ts` e `server/rotas/*.ts`. As imagens em [`imagens/`](imagens/) (`.svg` e `.png`) foram geradas a partir destes mesmos arquivos `.puml`; se você editar um `.puml`, gere a imagem de novo.

## Lista de diagramas

| Arquivo | Tipo | O que mostra |
|---|---|---|
| `01a_casos_de_uso_estudante_organizacao.puml` | Casos de uso | Estudante e Representante: cadastro/login, turma por código, tarefas, agenda, avisos, notas, faltas, dashboard e risco; publicações do representante. |
| `01b_casos_de_uso_estudante_estudos_recursos.puml` | Casos de uso | Estudante: materiais, resumo/pontos de prova/flashcards, assistente, Pomodoro, horas complementares, reservas, contatos, LGPD e pedido de perfil de professor. |
| `01c_casos_de_uso_professor_administrador.puml` | Casos de uso | Professor (materiais, avaliações, avisos, agregados) e Administrador (validação, atribuições, cadastros, LGPD, auditoria, modelo). |
| `02_classes.puml` | Classes | Modelo de domínio completo (todas as classes, atributos, multiplicidades e enumerações). Grande: use como anexo ou abra o SVG. |
| `02a_classes_academico.puml` | Classes | Parte 1: instituição, curso, período, usuário, disciplina, turma, matrícula, horário, avaliação, nota, falta. |
| `02b_classes_organizacao_comunicacao.puml` | Classes | Parte 2: tarefa, evento, aviso, leitura do aviso, notificação. |
| `02c_classes_estudos_assistente.puml` | Classes | Parte 3: sessão de estudo, material, trecho, base de conhecimento, interação com o assistente. |
| `02d_classes_recursos_modelo.puml` | Classes | Parte 4: horas complementares, espaços, reservas, contatos, modelo preditivo e predição de risco. |
| `02e_classes_lgpd_auditoria_auth.puml` | Classes | Parte 5: solicitação LGPD, log de auditoria e as classes de autenticação (Better Auth). |
| `02f_classes_enumeracoes.puml` | Classes | Parte 6: as enumerações (valores aceitos pelos CHECK do banco). |
| `03_der.puml` | DER | Modelo lógico completo: as 35 tabelas com todas as colunas, PK/FK/UK e os 46 relacionamentos (notação pé de galinha). Grande: use como anexo ou abra o SVG. |
| `03a_der_academico.puml` | DER | Parte 1: núcleo acadêmico e desempenho. |
| `03b_der_organizacao_estudos.puml` | DER | Parte 2: organização, comunicação e estudos. |
| `03c_der_recursos_dados_lgpd.puml` | DER | Parte 3: recursos complementares, modelo preditivo, LGPD e auditoria. |
| `03d_der_autenticacao.puml` | DER | Parte 4: tabelas `auth_*` da Better Auth e a tabela `migracao`. |
| `04_seq_login_cadastro.puml` | Sequência | Cadastro, login, requisição autenticada (sessão → perfil → RLS) e saída. |
| `05_seq_risco.puml` | Sequência | Dashboard → API → `vw_variaveis_modelo` sob RLS → `preverRisco` → grava `predicao_risco` só se as entradas mudaram → notificação quando o risco fica alto; simulação. |
| `06_seq_assistente.puml` | Sequência | Assistente: dados do próprio estudante → avisos por similaridade → base de conhecimento → trechos de material → registro em `interacao_ia` com as fontes. |
| `07_seq_publicar_material.puml` | Sequência | Professor publica material e trechos (política RLS com `app.pode_ensinar`); estudantes buscam e geram resumo, pontos de prova ou flashcards. |
| `08_seq_reserva.puml` | Sequência | Reserva com duas pessoas no mesmo horário: o banco recusa a segunda (23P01), a API responde 409 e a tela atualiza a grade. |
| `09_atv_registro_falta_alerta.puml` | Atividades | Registro de falta, validações e alerta de risco alto. |
| `10_atv_validacao_professor.puml` | Atividades | Pedido do perfil de professor, validação pelo administrador e atribuição às turmas. |
| `11_atv_reserva.puml` | Atividades | Reserva de espaço, conflitos e cancelamento. |
| `12_implantacao.puml` | Implantação | Ambiente local (Vite + API + PGlite), produção (Node + PostgreSQL gerenciado) e treinamento offline do modelo. |
| `13_componentes.puml` | Componentes | Módulos do front-end, grupos de rotas da API, autenticação, modelo de risco, assistente e banco com RLS. |

Os diagramas de casos de uso, classes e DER foram divididos em partes para ficarem legíveis numa página do TCC. Os arquivos `02_classes.puml` e `03_der.puml` têm o conteúdo completo, para anexo. `13_componentes.puml` e `02_classes.puml` ficam melhores em página na horizontal.

Documentos ligados aos diagramas:

- [`mapa_requisitos.md`](mapa_requisitos.md): cada caso de uso com os códigos RF/RNF do TCC e os requisitos novos que precisam entrar no texto.
- [`../dicionario_de_dados.md`](../dicionario_de_dados.md): dicionário de dados de todas as tabelas, da view e das funções, com as regras de acesso (RLS).

## Como abrir e editar

### No draw.io (diagrams.net)

1. Abra o draw.io (app.diagrams.net ou o aplicativo).
2. Menu **Organizar → Inserir → Avançado → PlantUML** (em inglês: *Arrange → Insert → Advanced → PlantUML*).
3. Apague o exemplo, cole todo o texto do arquivo `.puml` (de `@startuml` até `@enduml`) e clique em **Inserir**.
4. Para editar depois, dê dois cliques no diagrama: o draw.io reabre o texto PlantUML.

O draw.io desenha o PlantUML pelo servidor do plantuml.com, então precisa de internet. O resultado vira uma imagem dentro do draw.io; para mudar caixas ou textos, edite o texto PlantUML, não a imagem.

### Outras opções

- **Site do PlantUML**: em https://www.plantuml.com/plantuml/uml/ cole o texto e baixe PNG ou SVG.
- **VS Code**: instale a extensão *PlantUML* (jebbs.plantuml). Abra o `.puml` e use `Alt+D` para a pré-visualização; para exportar, *PlantUML: Export Current Diagram*. A extensão pode usar o servidor do plantuml.com (configuração `plantuml.render = PlantUMLServer`) ou o Java local com Graphviz.
- **Linha de comando** (precisa de Java e Graphviz): `java -jar plantuml.jar -charset UTF-8 -tpng -o imagens *.puml`.

## Como as imagens foram geradas

As imagens de `imagens/` foram geradas com o PlantUML 1.2026.10 (jar oficial do Maven Central) e o Graphviz 16.1.3, em SVG e PNG (150 dpi; 110 dpi no `02_classes`). Todos os arquivos foram processados sem erro de sintaxe. O plantuml.com usa o mesmo PlantUML, então o draw.io e o site devem mostrar o mesmo desenho (pode haver pequenas diferenças de posição conforme a versão).

## Quando o banco mudar

O DER (`03_*.puml`) e o dicionário de dados são gerados a partir dos arquivos `db/*.sql` pelos scripts em [`ferramentas/`](ferramentas/) (Python 3, sem bibliotecas extras):

```
python docs/diagramas/ferramentas/gerar_der.py
python docs/diagramas/ferramentas/gerar_dicionario.py
```

Depois gere as imagens de novo. Colunas novas aparecem no dicionário com a descrição vazia: complete o texto em `ferramentas/gerar_dicionario.py`. Os diagramas de classes, casos de uso, sequência, atividades, implantação e componentes são editados à mão.
