"""Gera docs/dicionario_de_dados.md a partir do SQL real (ver esquema.py) + as descrições abaixo.

Colunas, tipos, restrições, índices, políticas de RLS, permissões (GRANT/REVOKE), funções e gatilhos
são lidos dos arquivos db/NNN_*.sql. Só os textos de finalidade e descrição são escritos aqui.
"""
from pathlib import Path
from esquema import ler_tudo

SAIDA = Path(__file__).resolve().parents[2] / "dicionario_de_dados.md"

GRUPOS = [
    ("Banco institucional (schema inst): estrutura acadêmica e pessoas",
     ["inst.instituicao", "inst.curso", "inst.periodo_letivo", "inst.aluno", "inst.docente", "inst.disciplina",
      "inst.turma", "inst.matricula", "inst.horario_aula"]),
    ("Banco institucional (schema inst): desempenho oficial", ["inst.avaliacao", "inst.nota", "inst.falta"]),
    ("Banco institucional (schema inst): horas complementares, calendário, espaços e contatos",
     ["inst.categoria_atividade", "inst.atividade_complementar", "inst.evento", "inst.espaco", "inst.reserva_espaco",
      "inst.contato"]),
    ("Acadly (schema public): contas e organização pessoal", ["usuario", "evento_pessoal", "tarefa", "sessao_estudo"]),
    ("Acadly (schema public): comunicação", ["aviso", "leitura_aviso", "notificacao"]),
    ("Acadly (schema public): materiais e assistente",
     ["material", "arquivo_material", "trecho_material", "base_conhecimento", "interacao_assistente"]),
    ("Acadly (schema public): pedidos de reserva", ["solicitacao_reserva"]),
    ("Acadly (schema public): ciência de dados", ["modelo_preditivo", "predicao_risco"]),
    ("Acadly (schema public): LGPD e auditoria", ["solicitacao_lgpd", "log_auditoria"]),
    ("Acadly (schema public): autenticação (Better Auth)", ["auth_user", "auth_session", "auth_account", "auth_verification"]),
    ("Acadly (schema public): controle de migrações", ["migracao"]),
]

SO_LEITURA = ("**Só leitura para o Acadly.** O papel `acadly_app` tem apenas `SELECT` no schema `inst` e não existe "
              "política de escrita; quem grava é a faculdade (nesta demonstração, o script `server/seed.ts`, que roda "
              "com permissão de dono do banco).")

FINALIDADE = {
    "inst.instituicao": "Instituição de ensino (fictícia) à qual os cursos pertencem.",
    "inst.curso": "Curso de graduação; define a quantidade de semestres e as horas complementares exigidas.",
    "inst.periodo_letivo": "Semestre letivo (ex.: 2026/2). O período vigente é o mais recente que já começou (`app.periodo_atual()`).",
    "inst.aluno": "Cadastro de alunos da faculdade. O e-mail institucional de um aluno ativo é o que permite o cadastro como estudante no Acadly.",
    "inst.docente": "Cadastro de docentes da faculdade. O e-mail institucional de um docente ativo é o que permite o cadastro como professor no Acadly.",
    "inst.disciplina": "Disciplina do curso, com o total de aulas e o limite de faltas calculado (25% das aulas).",
    "inst.turma": "Oferta de uma disciplina em um período, com o docente responsável. O professor só publica avisos e materiais nas turmas em que é o `docente_id`.",
    "inst.matricula": "Vínculo do aluno com a turma e a situação final. Reprovações em períodos anteriores alimentam o modelo de risco.",
    "inst.horario_aula": "Dias, horários e sala das aulas de cada turma.",
    "inst.avaliacao": "Prova, trabalho ou atividade de uma turma, com peso e data. A primeira prova pela data é a \"P1\" da variante B do modelo.",
    "inst.nota": "Nota lançada pela faculdade para uma matrícula em uma avaliação.",
    "inst.falta": "Faltas lançadas pela faculdade, uma linha por matrícula e dia.",
    "inst.categoria_atividade": "Categoria de horas complementares com a meta de horas.",
    "inst.atividade_complementar": "Atividade complementar homologada pela faculdade para um aluno.",
    "inst.evento": "Calendário acadêmico: provas, entregas, prazos financeiros, eventos e feriados (da turma ou de toda a faculdade). Na agenda do Acadly aparece com `origem = institucional` e `editavel = false`.",
    "inst.espaco": "Laboratório, sala de estudo, sala de reunião ou auditório, com capacidade e horário de funcionamento.",
    "inst.reserva_espaco": "Ocupação oficial dos espaços no sistema de reservas da faculdade. A restrição `reserva_sem_conflito` impede duas reservas sobrepostas no mesmo espaço.",
    "inst.contato": "Guia de contatos dos setores da faculdade.",
    "usuario": "Conta de cada pessoa no Acadly (estudante, professor ou administrador), ligada ao login em `auth_user` e, para estudantes e professores, ao cadastro da faculdade (`inst.aluno` ou `inst.docente`).",
    "evento_pessoal": "Compromisso criado pela própria pessoa na agenda (acadêmico ou pessoal). Só o dono vê e altera; na agenda aparece com a chave `pes-<id>`.",
    "tarefa": "Lista de tarefas pessoal, opcionalmente ligada a uma turma em que o estudante está matriculado.",
    "sessao_estudo": "Sessão de estudo registrada pelo Pomodoro ou manualmente; alimenta as horas de estudo por semana da variante A do modelo.",
    "aviso": "Comunicado de um professor para uma turma que ele leciona. Também é criado automaticamente quando o professor envia um material.",
    "leitura_aviso": "Registro de que um usuário leu um aviso (para mostrar \"lido por X de Y\" ao professor).",
    "notificacao": "Alerta individual gerado pelo sistema (ex.: risco que passou a alto, solicitação LGPD resolvida).",
    "material": "Material de aula enviado pelo professor como arquivo (PDF, PowerPoint .pptx ou Word .docx, até 10 MB) para uma turma que ele leciona.",
    "arquivo_material": "Bytes do arquivo original do material, em tabela separada para a lista de materiais não carregar o conteúdo. Guarda o SHA-256.",
    "trecho_material": "Texto extraído do arquivo: uma página do PDF, um slide do PowerPoint ou uma parte do Word. Base da busca, do resumo, dos pontos de prova, dos flashcards e do assistente.",
    "base_conhecimento": "Respostas da plataforma mantidas pelo administrador e usadas pelo assistente por palavras-chave.",
    "interacao_assistente": "Histórico de perguntas ao assistente (por regras e busca, sem IA generativa), com a resposta e as fontes usadas.",
    "solicitacao_reserva": "Pedido de reserva de espaço feito por um professor. O Acadly só registra o pedido; a decisão e a ocupação oficial (`inst.reserva_espaco`) ficam com a faculdade, que responde pelo e-mail institucional (sem integração nesta demonstração).",
    "modelo_preditivo": "Versões do modelo de risco treinado no notebook (metadados, coeficientes, limiares e métricas). Só uma versão ativa por nome.",
    "predicao_risco": "Histórico das estimativas de risco por matrícula do estudante; uma linha nova só quando as entradas ou a versão do modelo mudam.",
    "solicitacao_lgpd": "Pedidos do titular dos dados e o atendimento pelo administrador. Estudante e professor pedem acesso ou exclusão; o administrador pode pedir os quatro tipos.",
    "log_auditoria": "Registro das operações feitas por usuários nas tabelas auditadas (preenchido só pelo gatilho `app.auditar`).",
    "auth_user": "Conta de login da biblioteca Better Auth.",
    "auth_session": "Sessões de login ativas; o token vai no cookie httpOnly.",
    "auth_account": "Credenciais da conta; para login com e-mail e senha, `provider_id = 'credential'` e `password` guarda o hash scrypt.",
    "auth_verification": "Tokens temporários da Better Auth (não usados nos fluxos atuais do Acadly).",
    "migracao": "Controle das migrações: cada arquivo `db/NNN_*.sql` aplicado. Criada por `server/migracoes.ts`, fora dos arquivos SQL.",
}

D = {
    "*.id": "Identificador (chave primária).",
    "*.criado_em": "Data e hora de criação.", "*.criada_em": "Data e hora de criação.",
    "*.created_at": "Data e hora de criação.", "*.updated_at": "Data e hora da última alteração.",
    # inst
    "inst.instituicao.nome": "Nome da instituição.", "inst.instituicao.sigla": "Sigla.",
    "inst.curso.instituicao_id": "Instituição que oferece o curso.", "inst.curso.nome": "Nome do curso.",
    "inst.curso.sigla": "Sigla do curso (única na instituição).", "inst.curso.total_semestres": "Duração do curso em semestres.",
    "inst.curso.horas_complementares_exigidas": "Horas complementares exigidas para formar.",
    "inst.periodo_letivo.codigo": "Código do período (ex.: 2026/2).", "inst.periodo_letivo.inicio": "Primeiro dia do período.",
    "inst.periodo_letivo.fim": "Último dia do período.", "inst.periodo_letivo.semanas": "Número de semanas letivas (usado nas horas de estudo por semana).",
    "inst.aluno.ra": "Registro acadêmico.", "inst.aluno.nome": "Nome do aluno (é o nome de exibição no Acadly).",
    "inst.aluno.email_institucional": "E-mail institucional (minúsculas). Liga o aluno à conta do Acadly.",
    "inst.aluno.curso_id": "Curso do aluno.", "inst.aluno.semestre_atual": "Semestre em que o aluno está (1 a 12).",
    "inst.aluno.situacao": "ativo, trancado ou formado. Só aluno ativo se cadastra no Acadly.",
    "inst.docente.registro": "Matrícula funcional.", "inst.docente.nome": "Nome do docente (é o nome de exibição no Acadly).",
    "inst.docente.email_institucional": "E-mail institucional (minúsculas). Liga o docente à conta do Acadly.",
    "inst.docente.ativo": "Só docente ativo se cadastra e é reconhecido como professor (`app.docente_atual()`).",
    "inst.disciplina.curso_id": "Curso ao qual a disciplina pertence.", "inst.disciplina.codigo": "Código da disciplina.",
    "inst.disciplina.nome": "Nome da disciplina.", "inst.disciplina.sigla": "Sigla curta (ex.: BD2).",
    "inst.disciplina.semestre_sugerido": "Semestre sugerido na grade.", "inst.disciplina.total_aulas": "Total de aulas no semestre.",
    "inst.disciplina.limite_faltas": "Limite de faltas = total_aulas / 4 (coluna gerada).",
    "inst.disciplina.anterior_id": "Disciplina da mesma trilha no semestre anterior (comparação no Dashboard).",
    "inst.turma.disciplina_id": "Disciplina ofertada.", "inst.turma.periodo_id": "Período letivo da oferta.",
    "inst.turma.codigo": "Código da turma (ex.: SI4N).", "inst.turma.turno": "matutino, vespertino ou noturno.",
    "inst.turma.docente_id": "Docente responsável. Define as turmas que o professor vê e onde publica (`app.pode_ensinar`).",
    "inst.matricula.aluno_id": "Aluno matriculado.", "inst.matricula.turma_id": "Turma.",
    "inst.matricula.situacao": "cursando, aprovado, reprovado ou trancado.", "inst.matricula.media_final": "Média final (0 a 10), quando encerrada.",
    "inst.horario_aula.turma_id": "Turma.", "inst.horario_aula.dia_semana": "Dia da semana ISO (1 = segunda ... 7 = domingo).",
    "inst.horario_aula.inicio": "Hora de início.", "inst.horario_aula.fim": "Hora de término.", "inst.horario_aula.sala": "Sala.",
    "inst.avaliacao.turma_id": "Turma.", "inst.avaliacao.titulo": "Nome da avaliação (P1, P2, Trabalho...).",
    "inst.avaliacao.tipo": "prova, trabalho ou atividade.", "inst.avaliacao.data": "Data da avaliação.",
    "inst.avaliacao.peso": "Peso na média ponderada.", "inst.avaliacao.sala": "Sala da avaliação.",
    "inst.nota.avaliacao_id": "Avaliação.", "inst.nota.matricula_id": "Matrícula (aluno + turma).", "inst.nota.valor": "Nota de 0 a 10.",
    "inst.nota.lancada_em": "Quando a faculdade lançou a nota.",
    "inst.falta.matricula_id": "Matrícula (aluno + turma).", "inst.falta.data": "Dia da falta.",
    "inst.falta.quantidade": "Aulas perdidas no dia (1 a 4).", "inst.falta.justificada": "Se a falta foi justificada.",
    "inst.falta.lancada_em": "Quando a faculdade lançou a falta.",
    "inst.categoria_atividade.nome": "Nome da categoria.", "inst.categoria_atividade.meta_horas": "Meta de horas da categoria.",
    "inst.categoria_atividade.cor": "Cor no gráfico (hexadecimal).",
    "inst.atividade_complementar.aluno_id": "Aluno.", "inst.atividade_complementar.categoria_id": "Categoria.",
    "inst.atividade_complementar.descricao": "Descrição (1 a 200 caracteres).", "inst.atividade_complementar.horas": "Horas homologadas (maior que 0 e até 200).",
    "inst.atividade_complementar.data": "Data da atividade.",
    "inst.evento.titulo": "Título.", "inst.evento.tipo": "prova, entrega, financeiro, evento ou feriado.", "inst.evento.inicio": "Início.",
    "inst.evento.fim": "Término (opcional).", "inst.evento.local": "Local.",
    "inst.evento.turma_id": "Turma do evento; nulo = evento de toda a faculdade.", "inst.evento.avaliacao_id": "Avaliação ligada ao evento (opcional).",
    "inst.espaco.nome": "Nome do espaço.", "inst.espaco.tipo": "laboratorio, sala_estudo, sala_reuniao ou auditorio.",
    "inst.espaco.capacidade": "Capacidade de pessoas.", "inst.espaco.bloco": "Bloco ou prédio.",
    "inst.espaco.abre": "Abertura (início da grade de horários de 2 h no Acadly).", "inst.espaco.fecha": "Fechamento.",
    "inst.espaco.ativo": "Se o espaço aparece para os professores.",
    "inst.reserva_espaco.espaco_id": "Espaço.", "inst.reserva_espaco.inicio": "Início da ocupação.", "inst.reserva_espaco.fim": "Fim da ocupação.",
    "inst.reserva_espaco.finalidade": "Finalidade registrada pela faculdade.",
    "inst.contato.nome": "Nome do contato ou do setor.", "inst.contato.setor": "Setor.", "inst.contato.telefone": "Telefone.",
    "inst.contato.ramal": "Ramal.", "inst.contato.email": "E-mail.", "inst.contato.horario": "Horário de atendimento.",
    "inst.contato.ativo": "Se aparece no guia (a política de leitura só mostra os ativos).",
    # public
    "usuario.id": "Identificador da conta (UUID); é o valor de `app.usuario_id` em cada requisição.",
    "usuario.email": "E-mail (minúsculas), igual ao institucional e ao da conta de login.",
    "usuario.nome": "Nome de exibição; para estudantes e professores, copiado do cadastro da faculdade no cadastro.",
    "usuario.papel": "estudante, professor ou administrador. Vem do cadastro da faculdade (aluno → estudante; docente → professor); o administrador tem conta preparada.",
    "usuario.aluno_id": "Aluno da faculdade (preenchido se, e somente se, papel = estudante).",
    "usuario.docente_id": "Docente da faculdade (preenchido se, e somente se, papel = professor).",
    "usuario.ativo": "Falso quando o administrador desativa a conta (as sessões abertas são apagadas).",
    "usuario.auth_id": "Conta de login em `auth_user` (FK criada em 005_autenticacao.sql).",
    "evento_pessoal.dono_id": "Dono do compromisso.", "evento_pessoal.titulo": "Título (1 a 120).",
    "evento_pessoal.tipo": "academico ou pessoal.", "evento_pessoal.inicio": "Início.", "evento_pessoal.fim": "Término (opcional, depois do início).",
    "evento_pessoal.local": "Local.", "evento_pessoal.atualizado_em": "Data da última alteração.",
    "tarefa.usuario_id": "Dono da tarefa.", "tarefa.turma_id": "Turma relacionada (opcional; precisa ser uma turma matriculada).",
    "tarefa.titulo": "Descrição curta (1 a 200 caracteres).", "tarefa.disciplina_texto": "Disciplina digitada quando não é uma turma (ex.: Estágio).",
    "tarefa.prazo": "Data limite.", "tarefa.prioridade": "alta, media ou baixa.", "tarefa.concluida": "Se foi concluída.",
    "tarefa.concluida_em": "Quando foi concluída.",
    "sessao_estudo.usuario_id": "Estudante.", "sessao_estudo.turma_id": "Turma estudada (opcional).", "sessao_estudo.inicio": "Início da sessão.",
    "sessao_estudo.duracao_min": "Duração em minutos (1 a 600).", "sessao_estudo.origem": "pomodoro ou manual.",
    "aviso.turma_id": "Turma (do cadastro da faculdade).", "aviso.autor_id": "Professor que publicou; nulo depois que a conta é excluída.",
    "aviso.titulo": "Título (1 a 120).", "aviso.mensagem": "Texto (1 a 2000).", "aviso.tipo": "urgente, aviso ou info.",
    "aviso.origem": "Origem exibida (a API grava 'Professor').", "aviso.publicado_em": "Data de publicação.",
    "aviso.expira_em": "Data em que deixa de valer (opcional).",
    "leitura_aviso.aviso_id": "Aviso lido.", "leitura_aviso.usuario_id": "Quem leu.", "leitura_aviso.lido_em": "Quando leu.",
    "notificacao.usuario_id": "Destinatário.", "notificacao.tipo": "urgente, aviso ou info.", "notificacao.titulo": "Título.",
    "notificacao.mensagem": "Texto.", "notificacao.origem": "prazo, risco ou sistema.",
    "notificacao.referencia_id": "Id relacionado, sem chave estrangeira (no risco, a turma).", "notificacao.lida_em": "Quando foi lida.",
    "material.turma_id": "Turma que o professor leciona.", "material.autor_id": "Professor que enviou; nulo depois que a conta é excluída.",
    "material.titulo": "Título da aula (1 a 120).", "material.arquivo_nome": "Nome do arquivo enviado (barras trocadas por _).",
    "material.arquivo_tipo": "pdf, pptx ou docx (conferido pela extensão, tipo MIME e assinatura dos bytes).",
    "material.arquivo_tamanho": "Tamanho em bytes (até 10 MB, conferido pela API).", "material.publicado_em": "Data de envio.",
    "arquivo_material.material_id": "Material (chave primária e estrangeira).", "arquivo_material.conteudo": "Bytes do arquivo original.",
    "arquivo_material.sha256": "Hash SHA-256 do conteúdo.",
    "trecho_material.material_id": "Material.", "trecho_material.numero": "Número da página, do slide ou da parte de origem.",
    "trecho_material.titulo": "Título do trecho (título do slide, primeira linha da página ou título da parte).",
    "trecho_material.texto": "Texto extraído (até 4.000 caracteres por trecho).", "trecho_material.ponto_prova": "Marca o trecho como ponto de prova (o envio grava falso).",
    "trecho_material.pergunta": "Frente do flashcard, montada por regra (título do trecho).", "trecho_material.resposta": "Verso do flashcard (primeira frase do texto).",
    "base_conhecimento.categoria": "Assunto (ex.: Frequência, Secretaria).", "base_conhecimento.palavras_chave": "Palavras normalizadas que disparam a resposta.",
    "base_conhecimento.resposta": "Texto da resposta.", "base_conhecimento.ativo": "Se está em uso.",
    "base_conhecimento.atualizado_por": "Administrador que alterou.", "base_conhecimento.atualizado_em": "Data da alteração.",
    "interacao_assistente.usuario_id": "Estudante que perguntou.", "interacao_assistente.canal": "chatbot ou dashboard.",
    "interacao_assistente.pergunta": "Pergunta.", "interacao_assistente.resposta": "Resposta dada.",
    "interacao_assistente.fontes": "Lista JSON de fontes {tipo: dados | aviso | base | material, titulo, detalhe}.",
    "interacao_assistente.turma_id": "Turma citada na pergunta (opcional; alimenta as dúvidas frequentes agregadas do professor).",
    "solicitacao_reserva.solicitante_id": "Professor que pediu.", "solicitacao_reserva.espaco_id": "Espaço do cadastro da faculdade.",
    "solicitacao_reserva.inicio": "Início do horário pedido (grade de 2 h).", "solicitacao_reserva.fim": "Fim (início + 2 h).",
    "solicitacao_reserva.motivo": "Motivo (opcional, até 200).", "solicitacao_reserva.criada_em": "Quando o pedido foi enviado.",
    "modelo_preditivo.nome": "Nome do modelo (risco_reprovacao).", "modelo_preditivo.versao": "Versão (ex.: 2026.12.2).",
    "modelo_preditivo.algoritmo": "Algoritmo (regressão logística).", "modelo_preditivo.variaveis": "Variáveis de entrada (JSON).",
    "modelo_preditivo.parametros": "Coeficientes, padronização e limiares das variantes A e B (JSON).",
    "modelo_preditivo.metricas": "Métricas de validação cruzada (JSON).",
    "modelo_preditivo.base_treino": "Base usada no treino (UCI Student Performance: 991 matrículas de 647 estudantes).",
    "modelo_preditivo.treinado_em": "Data do treino.", "modelo_preditivo.ativo": "Versão em uso pela API.",
    "predicao_risco.usuario_id": "Estudante (conta do Acadly).", "predicao_risco.matricula_id": "Matrícula avaliada (`inst.matricula`).",
    "predicao_risco.modelo_id": "Versão do modelo usada.",
    "predicao_risco.variante": "A = antes da P1 (faltas, horas de estudo/semana, reprovações anteriores); B = depois da P1 (faltas, reprovações anteriores, nota da P1).",
    "predicao_risco.probabilidade": "Probabilidade estimada de reprovação (0 a 1). É uma estimativa, não uma certeza.",
    "predicao_risco.nivel": "baixo, medio ou alto (pelos limiares da variante).", "predicao_risco.entradas": "Valores de entrada usados (JSON).",
    "predicao_risco.fatores": "Contribuição de cada variável (JSON).", "predicao_risco.calculada_em": "Quando foi calculada.",
    "solicitacao_lgpd.usuario_id": "Titular que pediu; nulo depois que a conta é excluída.",
    "solicitacao_lgpd.tipo": "acesso, correcao, exclusao ou portabilidade (estudante e professor: só acesso e exclusao).",
    "solicitacao_lgpd.detalhes": "Texto do pedido.", "solicitacao_lgpd.status": "aberta, atendida ou recusada.",
    "solicitacao_lgpd.resolvida_em": "Quando foi resolvida.", "solicitacao_lgpd.resolvida_por": "Administrador que resolveu.",
    "log_auditoria.usuario_id": "Quem fez a operação.", "log_auditoria.acao": "insert, update ou delete.", "log_auditoria.entidade": "Tabela alterada.",
    "log_auditoria.entidade_id": "Id da linha alterada.",
    "log_auditoria.detalhes": "Resumo sem copiar o conteúdo: turma_id, espaco_id, tipo (ou arquivo_tipo no material), status e ativo (no usuario), quando existirem.",
    "log_auditoria.criado_em": "Quando ocorreu.",
    "auth_user.id": "Identificador gerado pela Better Auth.", "auth_user.name": "Nome (substituído pelo nome do cadastro da faculdade no cadastro).",
    "auth_user.email": "E-mail de login (o institucional).", "auth_user.email_verified": "Se o e-mail foi verificado (não usado).",
    "auth_user.image": "Imagem do perfil (não usada).",
    "auth_session.id": "Identificador da sessão.", "auth_session.expires_at": "Expiração (7 dias, renovada a cada dia de uso).",
    "auth_session.token": "Token da sessão enviado no cookie.", "auth_session.ip_address": "IP do acesso.", "auth_session.user_agent": "Navegador.",
    "auth_session.user_id": "Conta de login.",
    "auth_account.account_id": "Id da conta no provedor.", "auth_account.provider_id": "Provedor ('credential' para e-mail e senha).",
    "auth_account.user_id": "Conta de login.", "auth_account.access_token": "Token de provedor externo (não usado).",
    "auth_account.refresh_token": "Token de provedor externo (não usado).", "auth_account.id_token": "Token de provedor externo (não usado).",
    "auth_account.access_token_expires_at": "Expiração do access_token.", "auth_account.refresh_token_expires_at": "Expiração do refresh_token.",
    "auth_account.scope": "Escopo do provedor externo.", "auth_account.password": "Hash scrypt da senha.",
    "auth_verification.identifier": "A quem o token se refere (ex.: e-mail).", "auth_verification.value": "Valor do token.",
    "auth_verification.expires_at": "Expiração.",
    "migracao.arquivo": "Nome do arquivo de migração aplicado.", "migracao.aplicada_em": "Quando foi aplicado.",
}

# Resumo em português das regras de acesso; as políticas exatas são listadas logo abaixo, lidas do SQL.
ACESSO = {
    "inst.instituicao": "Todos os usuários logados leem.", "inst.curso": "Todos os usuários logados leem.",
    "inst.periodo_letivo": "Todos os usuários logados leem.", "inst.disciplina": "Todos os usuários logados leem.",
    "inst.categoria_atividade": "Todos os usuários logados leem.", "inst.contato": "Todos os usuários logados leem os contatos ativos.",
    "inst.aluno": "Cada aluno lê só o próprio cadastro. Professor e administrador não leem.",
    "inst.docente": "Cada docente lê só o próprio cadastro.",
    "inst.turma": "Só as turmas em que a pessoa estuda ou leciona (`app.turmas_visiveis()`).",
    "inst.horario_aula": "Só das turmas visíveis.", "inst.avaliacao": "Só das turmas visíveis.",
    "inst.evento": "Eventos de toda a faculdade (turma nula) e os das turmas visíveis.",
    "inst.matricula": "Só as matrículas do próprio aluno. O professor vê apenas números agregados, pela função `app.agregados_turma`.",
    "inst.nota": "Só as notas das próprias matrículas.", "inst.falta": "Só as faltas das próprias matrículas.",
    "inst.atividade_complementar": "Só as atividades do próprio aluno.",
    "inst.espaco": "Só professores leem, e só os espaços ativos.", "inst.reserva_espaco": "Só professores leem a ocupação oficial.",
    "usuario": "Cada um lê a própria conta; o administrador lê todas, atualiza (só `ativo`, pela API) e exclui contas que não sejam a dele. O gatilho `proteger_usuario` recusa mudança de e-mail, nome, papel, vínculo ou auth_id feita pelo papel `acadly_app`, inclusive pelo administrador. A conta é criada no cadastro com permissão de sistema (`vincularConta`).",
    "evento_pessoal": "Só o dono lê e escreve.",
    "tarefa": "Só o dono; a turma, se informada, precisa ser uma em que ele está matriculado.",
    "sessao_estudo": "Só o dono; a turma, se informada, precisa ser uma em que ele está matriculado.",
    "aviso": "A turma lê (turmas visíveis). Só o professor da turma (`app.pode_ensinar`) publica; só o autor altera e apaga. A função `app.leituras_aviso` mostra \"lidas/total\" ao autor.",
    "leitura_aviso": "Cada usuário só vê e grava as próprias leituras, e só de avisos que ele consegue ver.",
    "notificacao": "Cada usuário vê e marca as próprias. O administrador pode inserir notificação para outra pessoa (resposta de solicitação LGPD).",
    "material": "A turma lê (turmas visíveis). Só o professor da turma insere; só o autor altera e apaga.",
    "arquivo_material": "Lê quem vê o material; só o autor do material insere.",
    "trecho_material": "Lê quem vê o material; só o autor do material escreve.",
    "base_conhecimento": "Todos leem as respostas ativas; o administrador lê todas e mantém (insert/update/delete).",
    "interacao_assistente": "Cada usuário vê e grava só as próprias perguntas. O professor vê só termos frequentes agregados (3 ou mais estudantes) em `app.agregados_turma`.",
    "solicitacao_reserva": "Cada professor lê os próprios pedidos e só professores inserem. Não há política de alteração nem de exclusão: o Acadly não confirma nem cancela pedidos.",
    "modelo_preditivo": "Todos leem. O papel `acadly_app` não insere, altera nem apaga; a versão ativa é registrada pela API na inicialização, com permissão de dono.",
    "predicao_risco": "O estudante lê as próprias predições e a API insere novas para as matrículas dele; ninguém altera nem apaga o histórico pelo papel `acadly_app`.",
    "solicitacao_lgpd": "O titular lê e abre os próprios pedidos (estudante e professor: só acesso e exclusao; administrador: os quatro tipos). O administrador lê todos e atende ou recusa (update).",
    "log_auditoria": "Só o administrador lê. O papel `acadly_app` não tem insert/update/delete; quem grava é o gatilho `app.auditar()` (security definer).",
    "auth_user": "RLS ligada sem políticas e `revoke all` para `acadly_app`: só a camada de autenticação (dono do banco) acessa.",
    "auth_session": "Igual a `auth_user`. A API apaga as sessões de uma conta desativada com permissão de sistema.",
    "auth_account": "Igual a `auth_user`.", "auth_verification": "Igual a `auth_user`.",
    "migracao": "Sem RLS e `revoke all` para `acadly_app`; usada só pelo processo de migração (dono do banco).",
}

FUNCOES = {
    "app.usuario_atual": "Lê `app.usuario_id`, definido pela API no início de cada transação.",
    "app.papel_atual": "Papel da conta atual, se ativa.",
    "app.eh_admin": "Verdadeiro para administrador ativo.",
    "app.aluno_atual": "Id do aluno da faculdade ligado à conta atual (`usuario.aluno_id`).",
    "app.docente_atual": "Id do docente ligado à conta atual, se a conta e o docente estão ativos.",
    "app.matriculas_proprias": "Matrículas (`inst.matricula`) do aluno atual.",
    "app.turmas_matriculadas": "Turmas em que o aluno atual está matriculado.",
    "app.turmas_lecionadas": "Turmas em que o docente atual é o responsável (`inst.turma.docente_id`).",
    "app.turmas_visiveis": "União das duas anteriores.",
    "app.pode_ensinar": "Se o docente atual é o responsável pela turma no cadastro da faculdade.",
    "app.nome_usuario": "Nome de exibição (do aluno, do docente ou da conta) sem expor e-mail, RA ou registro.",
    "app.nome_docente": "Nome do docente.",
    "app.periodo_atual": "Período mais recente que já começou (nas férias, continua o último).",
    "app.semana_do_periodo": "Semana dentro do período (de 1 ao total de semanas).",
    "app.leituras_aviso": "`{lidas, total}` para o autor do aviso ou o professor da turma; total = matrículas cursando. Erro 42501 para os demais.",
    "app.agregados_turma": "Só para o professor da turma (`pode_ensinar`): número de alunos, quantos usam o Acadly, distribuição do risco (última predição por matrícula), média de faltas, quantos estão perto do limite (75%), média por avaliação (com 5 ou mais notas) e dúvidas frequentes (termos citados por 3 ou mais estudantes). Turmas com menos de 5 estudantes retornam só `{alunos, suficiente: false}`.",
    "app.auditar": "Gatilho: grava em `log_auditoria` cada operação feita por um usuário (se `app.usuario_atual()` é nulo, como no seed, não grava).",
    "app.proteger_usuario": "Gatilho: quando o papel atual é `acadly_app`, recusa (42501) mudar papel, aluno_id, docente_id, e-mail, nome ou auth_id.",
}


def desc(t, c):
    return D.get(f"{t}.{c}") or D.get(f"*.{c}") or ""


def restricoes_coluna(c):
    r = []
    if c["pk"]:
        r.append("PK")
    if c["unique"]:
        r.append("UK")
    if c["fk"]:
        od = f", on delete {c['on_delete']}" if c["on_delete"] else ""
        r.append(f"FK → {c['fk'][0]}.{c['fk'][1]}{od}")
    if c["check"]:
        r.append(f"CHECK ({c['check']})")
    if c["identity"]:
        r.append("identity")
    return "; ".join(r)


def esc(s):
    return (s or "").replace("|", "\\|")


def ancora(n):
    return n.replace(".", "-")


def main():
    tudo = ler_tudo()
    tabelas, indices = tudo["tabelas"], tudo["indices"]
    assert sorted(n for _, l in GRUPOS for n in l) == sorted(tabelas), set(tabelas) ^ {n for _, l in GRUPOS for n in l}
    faltando = [f"{n}.{c['nome']}" for n, t in tabelas.items() for c in t["colunas"] if not desc(n, c["nome"])]
    assert not faltando, faltando
    assert set(FINALIDADE) == set(tabelas) and set(ACESSO) == set(tabelas)
    assert {f["nome"] for f in tudo["funcoes"]} == set(FUNCOES), {f["nome"] for f in tudo["funcoes"]} ^ set(FUNCOES)
    n_inst = sum(1 for t in tabelas.values() if t["schema"] == "inst")
    n_fk = sum(1 for t in tabelas.values() for c in t["colunas"] if c["fk"])
    arqs = ", ".join(f"`db/{a}`" for a in tudo["arquivos"])
    out = ["# Dicionário de dados do Acadly", "",
           "> Gerado por `docs/diagramas/ferramentas/gerar_dicionario.py` a partir de " + arqs +
           " e de `server/migracoes.ts` (tabela `migracao`). Não edite à mão: mude as descrições no script e gere de novo.", "",
           f"O banco é um PostgreSQL (PGlite no computador; Render PostgreSQL na hospedagem) com **{len(tabelas)} tabelas** "
           f"e **{n_fk} chaves estrangeiras**, em dois domínios separados por schema e por permissões:", "",
           f"- **Banco institucional representado (schema `inst`, {n_inst} tabelas):** dados acadêmicos **fictícios** da faculdade "
           "(alunos, docentes, turmas, matrículas, notas, faltas, horas complementares, calendário, espaços e contatos). "
           "Não é uma conexão com o sistema real da faculdade. O Acadly só **lê** estes dados; quem grava é a faculdade "
           "(nesta demonstração, o script `server/seed.ts`).",
           f"- **Banco do Acadly (schema `public`, {len(tabelas) - n_inst} tabelas):** contas, compromissos pessoais, tarefas, sessões de estudo, "
           "avisos, materiais, pedidos de reserva, perguntas ao assistente, predições de risco, LGPD, auditoria, login (Better Auth) e o controle de migrações.",
           "- **Schema `app`:** funções de apoio às regras de acesso (não guarda dados).", "",
           "Convenções: **PK** chave primária; **UK** valor único; **FK** chave estrangeira; **identity** número gerado pelo banco "
           "(`generated always as identity`); \"Nulo = não\" significa NOT NULL. Tipos: `text` (texto), `smallint`/`integer`/`bigint` (inteiros), "
           "`numeric(p,s)` (decimal), `boolean`, `date`, `time`, `timestamptz` (data e hora com fuso), `uuid`, `jsonb` (JSON), `bytea` (bytes), `text[]` (lista de textos).", "",
           "Extensões: `btree_gist` (restrição de exclusão `reserva_sem_conflito`), `pg_trgm` (similaridade de texto) e `unaccent` (busca sem acento).", "",
           "## Sumário", ""]
    for g, lst in GRUPOS:
        out.append(f"- **{g}**: " + ", ".join(f"[`{n}`](#{ancora(n)})" for n in lst))
    out += ["- [View `vw_variaveis_modelo`](#view-vw_variaveis_modelo)", "- [Funções do schema `app`](#funções-do-schema-app)",
            "- [Gatilhos](#gatilhos)", "- [Permissões (GRANT/REVOKE)](#permissões-grantrevoke)",
            "- [Controle de acesso: como funciona](#controle-de-acesso-como-funciona)", ""]
    politicas = tudo["politicas"]
    for g, lst in GRUPOS:
        out += [f"## {g}", ""]
        for n in lst:
            t = tabelas[n]
            out += [f'<a id="{ancora(n)}"></a>', f"### `{n}`", ""]
            if t["schema"] == "inst":
                out += [SO_LEITURA, ""]
            out += [f"**Finalidade:** {FINALIDADE[n]}", "", f"**Criada em:** `{'db/' if t['arquivo'].endswith('.sql') else ''}{t['arquivo']}`.", "",
                    "| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |", "|---|---|---|---|---|---|"]
            for c in t["colunas"]:
                padrao = f"`{c['default']}`" if c["default"] else (f"gerada: `{c['gerada']}`" if c["gerada"] else "")
                nulo = "não" if c["notnull"] else "sim"
                out.append(f"| `{c['nome']}` | `{c['tipo']}` | {nulo} | {esc(padrao)} | {esc(restricoes_coluna(c))} | {esc(desc(n, c['nome']))} |")
            extras = [f"`{r}`" for r in t["restricoes"]]
            for i in indices:
                if i["tabela"] == n:
                    nome = f" `{i['nome']}`" if i["nome"] else ""
                    extras.append(f"índice{' único' if i['unico'] else ''}{nome} em ({i['colunas']}){' ' + i['where'] if i['where'] else ''}")
            out.append("")
            if extras:
                out += ["**Restrições e índices da tabela:** " + "; ".join(extras) + ".", ""]
            gats = [g2 for g2 in tudo["gatilhos"] if g2["tabela"] == n]
            if gats:
                out += ["**Gatilhos:** " + "; ".join(f"`{x['nome']}` ({x['quando']} {x['eventos']}, `{x['funcao']}()`)" for x in gats) + ".", ""]
            rls = "ligada" if n in tudo["rls"] else "desligada"
            out += [f"**Acesso:** {ACESSO[n]} (RLS {rls}.)", ""]
            pols = [p for p in politicas if p["tabela"] == n]
            if pols:
                out += ["| Política | Comando | Papel | using | with check |", "|---|---|---|---|---|"]
                for p in pols:
                    out.append(f"| `{p['nome']}` | {p['comando']} | `{p['papel']}` | {esc('`' + p['using'] + '`' if p['using'] else '—')} | "
                               f"{esc('`' + p['check'] + '`' if p['check'] else '—')} |")
                out.append("")
            elif n in tudo["rls"]:
                out += ["Nenhuma política: com a RLS ligada, o papel `acadly_app` não lê nem grava nada nesta tabela.", ""]

    out += VIEW.splitlines()
    out += ["", "## Funções do schema `app`", "", "Todas em `db/003_funcoes.sql`, exceto `proteger_usuario` (`db/004_seguranca.sql`). "
            "\"security definer\" = roda com a permissão do dono do banco, para as políticas consultarem o vínculo sem abrir as tabelas.", "",
            "| Função | Argumentos | Retorno | Linguagem | security definer | O que faz |", "|---|---|---|---|---|---|"]
    for f in tudo["funcoes"]:
        out.append(f"| `{f['nome']}` | {esc(f['args']) or '—'} | `{f['retorno']}` | {f['linguagem']} | {'sim' if f['security_definer'] else 'não'} | {esc(FUNCOES[f['nome']])} |")
    out += ["", "## Gatilhos", "", "| Gatilho | Tabela | Quando | Função | Arquivo |", "|---|---|---|---|---|"]
    for g2 in tudo["gatilhos"]:
        out.append(f"| `{g2['nome']}` | `{g2['tabela']}` | {g2['quando']} {g2['eventos']} | `{g2['funcao']}()` | `db/{g2['arquivo']}` |")
    out += ["", "A auditoria cobre `aviso`, `material`, `solicitacao_reserva`, `solicitacao_lgpd` e `base_conhecimento` (insert, update e delete) "
            "e `usuario` (update e delete). Só entram operações feitas por usuários: o seed roda sem `app.usuario_id` e não é auditado.", "",
            "## Permissões (GRANT/REVOKE)", "", "Como estão no SQL:", "", "| Arquivo | Comando |", "|---|---|"]
    for arq, cmd in tudo["permissoes"]:
        out.append(f"| `db/{arq}` | `{esc(cmd)}` |")
    out += [""] + COMO_FUNCIONA.splitlines()
    SAIDA.write_text("\n".join(out) + "\n", encoding="utf-8")
    print("ok", len(out), "linhas;", len(tabelas), "tabelas;", len(politicas), "políticas")


VIEW = """## View `vw_variaveis_modelo`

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

Usada por `server/risco.ts` (cálculo do risco), pelo Dashboard (`GET /api/dashboard`, horas de estudo) e pelo assistente (pergunta sobre faltas)."""

COMO_FUNCIONA = """## Controle de acesso: como funciona

- A API conecta como dono do banco e, em cada requisição autenticada, abre uma transação, executa `set_config('app.usuario_id', <id>, true)` e `SET LOCAL ROLE acadly_app` (`server/banco.ts`, `comoUsuario`). A partir daí o PostgreSQL só devolve e aceita as linhas permitidas pelas políticas de cada tabela.
- **Schema `inst`:** o papel `acadly_app` só tem `SELECT` e só existem políticas `for select`. Nenhuma tela nem chamada direta à API altera nota, falta, matrícula, horas complementares, calendário, espaços ou contatos (teste de aceite \"o banco recusa escrever no banco institucional, mesmo com SQL direto\", em `tests/api.test.ts`). Nem o administrador lê registros individuais de lá.
- **Schema `public`:** `acadly_app` tem select/insert/update/delete, menos escrita em `log_auditoria` e `modelo_preditivo`, e nenhuma permissão em `auth_*` e `migracao`.
- Operações de sistema rodam sem trocar de papel (`banco.sistema()`): migrações, seed, criação da conta no cadastro (`vincularConta`), apagar sessões e login de conta desativada ou excluída, e o registro da versão do modelo.
- Erros do banco viram respostas HTTP em `server/util.ts`: 42501 → 403, 23P01 → 409, 23505 → 409, 23503 → 400, 23514 → 400, 22P02/22007/22008 → 400, P0002 → 404."""

if __name__ == "__main__":
    main()
