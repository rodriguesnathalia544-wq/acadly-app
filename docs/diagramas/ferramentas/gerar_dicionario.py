"""Gera docs/dicionario_de_dados.md a partir do SQL real (colunas, tipos, restrições) + descrições."""
from pathlib import Path
from esquema import ler

SAIDA = Path(__file__).resolve().parents[2] / "dicionario_de_dados.md"

GRUPOS = [
    ("Núcleo acadêmico", ["instituicao", "curso", "periodo_letivo", "usuario", "disciplina", "turma", "matricula", "horario_aula"]),
    ("Desempenho", ["avaliacao", "nota", "falta"]),
    ("Organização e comunicação", ["tarefa", "evento", "aviso", "leitura_aviso", "notificacao"]),
    ("Estudos e assistente", ["sessao_estudo", "material", "trecho_material", "base_conhecimento", "interacao_ia"]),
    ("Recursos complementares", ["categoria_atividade", "atividade_complementar", "espaco", "reserva", "contato_institucional"]),
    ("Ciência de dados", ["modelo_preditivo", "predicao_risco"]),
    ("LGPD e auditoria", ["solicitacao_lgpd", "log_auditoria"]),
    ("Autenticação (Better Auth)", ["auth_user", "auth_session", "auth_account", "auth_verification"]),
    ("Controle de migrações", ["migracao"]),
]

FINALIDADE = {
    "instituicao": "Instituição de ensino à qual os cursos pertencem (ex.: UNIP).",
    "curso": "Curso de graduação; define a quantidade de semestres e as horas complementares exigidas.",
    "periodo_letivo": "Semestre letivo (ex.: 2026/2). O período vigente é o mais recente que já começou (`app.periodo_atual()`).",
    "usuario": "Perfil de cada pessoa no Acadly (estudante, professor ou administrador), ligado à conta de login em `auth_user`.",
    "disciplina": "Disciplina do curso, com o total de aulas e o limite de faltas calculado (25%).",
    "turma": "Oferta de uma disciplina em um período, com professor responsável e código de convite para os estudantes entrarem.",
    "matricula": "Vínculo do estudante com a turma. Marca o representante de turma e guarda a situação final.",
    "horario_aula": "Dias, horários e sala das aulas de cada turma.",
    "avaliacao": "Prova, trabalho ou atividade de uma turma, publicada pelo professor validado ou pelo representante.",
    "nota": "Nota que o próprio estudante registra para uma avaliação.",
    "falta": "Faltas que o próprio estudante registra, uma linha por dia de aula.",
    "tarefa": "Lista de tarefas pessoal do estudante, opcionalmente ligada a uma turma.",
    "evento": "Itens da agenda: evento da turma, compromisso pessoal ou evento institucional.",
    "aviso": "Comunicado publicado para uma turma (professor ou representante) ou para todos (administrador).",
    "leitura_aviso": "Registro de que um usuário leu um aviso (para \"lido por X de Y\").",
    "notificacao": "Alerta individual gerado pelo sistema (ex.: risco alto, perfil de professor validado, prazo).",
    "sessao_estudo": "Sessão de estudo registrada pelo Pomodoro ou manualmente; alimenta as horas de estudo por semana do modelo.",
    "material": "Material de aula publicado pelo professor para uma turma.",
    "trecho_material": "Trecho (slide ou página) de um material, base da busca, do resumo, dos pontos de prova e dos flashcards.",
    "base_conhecimento": "Respostas institucionais mantidas pelo administrador e usadas pelo assistente por palavras-chave.",
    "interacao_ia": "Histórico de perguntas ao assistente, com a resposta e as fontes usadas.",
    "categoria_atividade": "Categoria de horas complementares com a meta de horas.",
    "atividade_complementar": "Atividade complementar registrada pelo estudante.",
    "espaco": "Laboratório, sala de estudo ou sala de reunião que pode ser reservado.",
    "reserva": "Reserva de um espaço em um intervalo de 2 h; o banco impede sobreposição de reservas confirmadas.",
    "contato_institucional": "Guia de contatos dos setores da instituição.",
    "modelo_preditivo": "Versões do modelo de risco treinado no notebook (metadados, coeficientes e métricas). Só uma versão ativa por nome.",
    "predicao_risco": "Histórico das predições de risco por matrícula; uma linha nova só quando as entradas ou o modelo mudam.",
    "solicitacao_lgpd": "Pedidos do titular dos dados (acesso, correção, exclusão, portabilidade) e o atendimento pelo administrador.",
    "log_auditoria": "Registro das alterações feitas por usuários nas tabelas sensíveis (preenchido por gatilho).",
    "auth_user": "Conta de login da biblioteca Better Auth.",
    "auth_session": "Sessões de login ativas; o token vai no cookie httpOnly.",
    "auth_account": "Credenciais da conta; para login com e-mail e senha, `provider_id = 'credential'` e `password` guarda o hash scrypt.",
    "auth_verification": "Tokens temporários da Better Auth (ex.: verificação de e-mail, redefinição de senha).",
    "migracao": "Controle das migrações: cada arquivo `db/NNN_*.sql` aplicado (criada por `server/migracoes.ts`, fora dos arquivos SQL).",
}

D = {
    # genéricas
    "*.id": "Identificador (chave primária).",
    "*.criado_em": "Data e hora de criação.", "*.criada_em": "Data e hora de criação.",
    "*.created_at": "Data e hora de criação.", "*.updated_at": "Data e hora da última alteração.",
    "instituicao.nome": "Nome da instituição.", "instituicao.sigla": "Sigla (ex.: UNIP).",
    "curso.instituicao_id": "Instituição que oferece o curso.", "curso.nome": "Nome do curso.", "curso.sigla": "Sigla do curso (única na instituição).",
    "curso.total_semestres": "Duração do curso em semestres.", "curso.horas_complementares_exigidas": "Horas complementares exigidas para formar.",
    "periodo_letivo.codigo": "Código do período (ex.: 2026/2).", "periodo_letivo.inicio": "Primeiro dia do período.",
    "periodo_letivo.fim": "Último dia do período.", "periodo_letivo.semanas": "Número de semanas letivas (usado nas horas de estudo por semana).",
    "usuario.id": "Identificador do usuário (UUID); é o valor de `app.usuario_id` nas requisições.",
    "usuario.nome": "Nome de exibição.", "usuario.email": "E-mail (em minúsculas), igual ao da conta de login.",
    "usuario.papel": "Papel: estudante, professor ou administrador. Representante é um estudante marcado na matrícula.",
    "usuario.ra": "Registro acadêmico (opcional). Depois de preenchido, só o administrador altera.",
    "usuario.curso_id": "Curso do estudante (para horas complementares exigidas).", "usuario.semestre_atual": "Semestre em que o estudante está (1 a 12).",
    "usuario.professor_validado": "Verdadeiro quando o administrador validou o perfil de professor.",
    "usuario.ativo": "Falso quando a conta foi desativada pelo administrador.", "usuario.auth_id": "Conta de login correspondente em `auth_user`.",
    "disciplina.curso_id": "Curso ao qual a disciplina pertence.", "disciplina.codigo": "Código da disciplina.", "disciplina.nome": "Nome da disciplina.",
    "disciplina.sigla": "Sigla curta (ex.: BD2).", "disciplina.semestre_sugerido": "Semestre sugerido na grade.",
    "disciplina.total_aulas": "Total de aulas no semestre.", "disciplina.limite_faltas": "Limite de faltas = total_aulas / 4 (coluna gerada).",
    "disciplina.anterior_id": "Disciplina da mesma trilha no semestre anterior.",
    "turma.disciplina_id": "Disciplina ofertada.", "turma.periodo_id": "Período letivo da oferta.", "turma.codigo": "Código da turma (ex.: SI4N).",
    "turma.turno": "Turno: matutino, vespertino ou noturno.", "turma.professor_id": "Professor responsável (atribuído pelo administrador).",
    "turma.codigo_convite": "Código de 6 caracteres que o estudante usa para entrar na turma.",
    "matricula.aluno_id": "Estudante matriculado.", "matricula.turma_id": "Turma.", "matricula.representante": "Verdadeiro se o estudante é representante da turma.",
    "matricula.situacao": "cursando, aprovado, reprovado ou trancado. Reprovações anteriores alimentam o modelo.",
    "matricula.media_final": "Média final (0 a 10), quando encerrada.",
    "horario_aula.turma_id": "Turma.", "horario_aula.dia_semana": "Dia da semana ISO (1 = segunda ... 7 = domingo).",
    "horario_aula.inicio": "Hora de início.", "horario_aula.fim": "Hora de término.", "horario_aula.sala": "Sala.",
    "avaliacao.turma_id": "Turma.", "avaliacao.titulo": "Nome da avaliação (P1, P2, Trabalho...). A P1 é usada pela variante B do modelo.",
    "avaliacao.tipo": "prova, trabalho ou atividade.", "avaliacao.data": "Data da avaliação.", "avaliacao.peso": "Peso na média.",
    "avaliacao.sala": "Sala da avaliação.", "avaliacao.criado_por": "Quem publicou (professor ou representante).",
    "nota.avaliacao_id": "Avaliação.", "nota.aluno_id": "Estudante dono da nota.", "nota.valor": "Nota de 0 a 10.", "nota.registrada_em": "Quando foi registrada ou alterada.",
    "falta.matricula_id": "Matrícula (estudante + turma).", "falta.data": "Dia da falta.", "falta.quantidade": "Aulas perdidas no dia (1 a 4).",
    "falta.justificada": "Se a falta foi justificada.", "falta.registrada_em": "Quando foi registrada.",
    "tarefa.aluno_id": "Dono da tarefa.", "tarefa.turma_id": "Turma relacionada (opcional).", "tarefa.titulo": "Descrição curta (1 a 200 caracteres).",
    "tarefa.disciplina_texto": "Disciplina digitada quando não é uma turma do Acadly (ex.: Estágio).", "tarefa.prazo": "Data limite.",
    "tarefa.prioridade": "alta, media ou baixa.", "tarefa.concluida": "Se foi concluída.", "tarefa.concluida_em": "Quando foi concluída.",
    "evento.titulo": "Título.", "evento.tipo": "prova, entrega, financeiro, evento ou pessoal.", "evento.inicio": "Início.", "evento.fim": "Término (opcional).",
    "evento.local": "Local.", "evento.turma_id": "Turma (evento da turma).", "evento.dono_id": "Dono (compromisso pessoal).",
    "evento.avaliacao_id": "Avaliação que gerou o evento.", "evento.criado_por": "Quem criou.",
    "aviso.turma_id": "Turma; nulo = aviso institucional.", "aviso.autor_id": "Quem publicou.", "aviso.titulo": "Título (1 a 120).",
    "aviso.mensagem": "Texto (1 a 2000).", "aviso.tipo": "urgente, aviso ou info.", "aviso.origem": "Origem informada (ex.: Teams, Portal, Professor).",
    "aviso.publicado_em": "Data de publicação.", "aviso.expira_em": "Data em que deixa de valer (opcional).",
    "leitura_aviso.aviso_id": "Aviso lido.", "leitura_aviso.usuario_id": "Quem leu.", "leitura_aviso.lido_em": "Quando leu.",
    "notificacao.usuario_id": "Destinatário.", "notificacao.tipo": "urgente, aviso ou info.", "notificacao.titulo": "Título.", "notificacao.mensagem": "Texto.",
    "notificacao.origem": "prazo, risco ou sistema.", "notificacao.referencia_id": "Id relacionado, sem chave estrangeira (no risco, a turma).",
    "notificacao.lida_em": "Quando foi lida.",
    "sessao_estudo.aluno_id": "Estudante.", "sessao_estudo.turma_id": "Turma estudada (opcional).", "sessao_estudo.inicio": "Início da sessão.",
    "sessao_estudo.duracao_min": "Duração em minutos (1 a 600).", "sessao_estudo.origem": "pomodoro ou manual.",
    "material.turma_id": "Turma.", "material.autor_id": "Professor que publicou.", "material.titulo": "Título da aula.",
    "material.arquivo_nome": "Nome do arquivo original (só o nome; o arquivo não é armazenado).", "material.publicado_em": "Data de publicação.",
    "material.status": "processando ou pronto (só materiais prontos aparecem ao estudante).",
    "trecho_material.material_id": "Material.", "trecho_material.numero": "Número do slide ou da página.", "trecho_material.titulo": "Título do trecho.",
    "trecho_material.texto": "Conteúdo do trecho.", "trecho_material.ponto_prova": "Marca o trecho como ponto de prova.",
    "trecho_material.pergunta": "Pergunta do flashcard (junto com a resposta).", "trecho_material.resposta": "Resposta do flashcard.",
    "base_conhecimento.categoria": "Assunto (ex.: Frequência, Secretaria).", "base_conhecimento.palavras_chave": "Palavras normalizadas que disparam a resposta.",
    "base_conhecimento.resposta": "Texto da resposta.", "base_conhecimento.ativo": "Se está em uso.", "base_conhecimento.atualizado_por": "Administrador que alterou.",
    "base_conhecimento.atualizado_em": "Data da alteração.",
    "interacao_ia.usuario_id": "Quem perguntou.", "interacao_ia.canal": "chatbot ou dashboard.", "interacao_ia.pergunta": "Pergunta.", "interacao_ia.resposta": "Resposta dada.",
    "interacao_ia.fontes": "Lista JSON de fontes {tipo: dados | aviso | base | material, titulo, detalhe}.", "interacao_ia.turma_id": "Turma citada na pergunta (opcional).",
    "categoria_atividade.nome": "Nome da categoria.", "categoria_atividade.meta_horas": "Meta de horas da categoria.", "categoria_atividade.cor": "Cor no gráfico (hexadecimal).",
    "atividade_complementar.aluno_id": "Estudante.", "atividade_complementar.categoria_id": "Categoria.", "atividade_complementar.descricao": "Descrição (1 a 200).",
    "atividade_complementar.horas": "Horas (maior que 0 e até 200).", "atividade_complementar.data": "Data da atividade.",
    "atividade_complementar.comprovante": "Referência ao comprovante (texto).",
    "espaco.nome": "Nome do espaço.", "espaco.tipo": "laboratorio, sala_estudo ou sala_reuniao.", "espaco.capacidade": "Capacidade de pessoas.",
    "espaco.bloco": "Bloco ou prédio.", "espaco.abre": "Abertura (início da grade de 2 h).", "espaco.fecha": "Fechamento.", "espaco.ativo": "Se pode ser reservado.",
    "reserva.espaco_id": "Espaço.", "reserva.usuario_id": "Quem reservou.", "reserva.inicio": "Início.", "reserva.fim": "Fim (início + 2 h).",
    "reserva.status": "confirmada ou cancelada (o cancelamento não apaga a linha).", "reserva.motivo": "Motivo (opcional).",
    "contato_institucional.nome": "Nome do contato ou do setor.", "contato_institucional.setor": "Setor.", "contato_institucional.telefone": "Telefone.",
    "contato_institucional.ramal": "Ramal.", "contato_institucional.email": "E-mail.", "contato_institucional.horario": "Horário de atendimento.",
    "contato_institucional.ativo": "Se aparece no guia.",
    "modelo_preditivo.nome": "Nome do modelo.", "modelo_preditivo.versao": "Versão.", "modelo_preditivo.algoritmo": "Algoritmo (regressão logística).",
    "modelo_preditivo.variaveis": "Variáveis de entrada (JSON).", "modelo_preditivo.parametros": "Coeficientes e limiares das variantes A e B (JSON).",
    "modelo_preditivo.metricas": "Métricas de avaliação do treino (JSON).", "modelo_preditivo.base_treino": "Base usada no treino (UCI Student Performance).",
    "modelo_preditivo.treinado_em": "Data do treino.", "modelo_preditivo.ativo": "Versão em uso pela API.",
    "predicao_risco.matricula_id": "Matrícula avaliada.", "predicao_risco.modelo_id": "Versão do modelo usada.",
    "predicao_risco.variante": "A = sem nota; B = com a nota da P1.", "predicao_risco.probabilidade": "Probabilidade de reprovação (0 a 1).",
    "predicao_risco.nivel": "baixo, medio ou alto.", "predicao_risco.entradas": "Valores de entrada usados (JSON).",
    "predicao_risco.fatores": "Contribuição de cada variável (JSON).", "predicao_risco.calculada_em": "Quando foi calculada.",
    "solicitacao_lgpd.usuario_id": "Titular que pediu.", "solicitacao_lgpd.tipo": "acesso, correcao, exclusao ou portabilidade.",
    "solicitacao_lgpd.detalhes": "Texto do pedido.", "solicitacao_lgpd.status": "aberta, atendida ou recusada.",
    "solicitacao_lgpd.resolvida_em": "Quando foi resolvida.", "solicitacao_lgpd.resolvida_por": "Administrador que resolveu.",
    "log_auditoria.usuario_id": "Quem fez a alteração.", "log_auditoria.acao": "insert, update ou delete.", "log_auditoria.entidade": "Tabela alterada.",
    "log_auditoria.entidade_id": "Id da linha alterada.", "log_auditoria.detalhes": "Resumo (turma_id e status, quando existirem).",
    "log_auditoria.criado_em": "Quando ocorreu.",
    "auth_user.id": "Identificador gerado pela Better Auth.", "auth_user.name": "Nome informado no cadastro.", "auth_user.email": "E-mail de login.",
    "auth_user.email_verified": "Se o e-mail foi verificado.", "auth_user.image": "Imagem do perfil (não usada).",
    "auth_session.id": "Identificador da sessão.", "auth_session.expires_at": "Expiração (7 dias, renovada a cada dia de uso).",
    "auth_session.token": "Token da sessão enviado no cookie.", "auth_session.ip_address": "IP do acesso.", "auth_session.user_agent": "Navegador.",
    "auth_session.user_id": "Conta de login.",
    "auth_account.id": "Identificador.", "auth_account.account_id": "Id da conta no provedor.", "auth_account.provider_id": "Provedor ('credential' para e-mail e senha).",
    "auth_account.user_id": "Conta de login.", "auth_account.access_token": "Token de provedor externo (não usado).",
    "auth_account.refresh_token": "Token de provedor externo (não usado).", "auth_account.id_token": "Token de provedor externo (não usado).",
    "auth_account.access_token_expires_at": "Expiração do access_token.", "auth_account.refresh_token_expires_at": "Expiração do refresh_token.",
    "auth_account.scope": "Escopo do provedor externo.", "auth_account.password": "Hash scrypt da senha.",
    "auth_verification.id": "Identificador.", "auth_verification.identifier": "A quem o token se refere (ex.: e-mail).",
    "auth_verification.value": "Valor do token.", "auth_verification.expires_at": "Expiração.",
    "migracao.arquivo": "Nome do arquivo de migração aplicado.", "migracao.aplicada_em": "Quando foi aplicado.",
}

RLS = {
    "instituicao": "Todos leem; só o administrador altera.",
    "curso": "Todos leem; só o administrador altera.",
    "periodo_letivo": "Todos leem; só o administrador altera.",
    "disciplina": "Todos leem; só o administrador altera.",
    "categoria_atividade": "Todos leem; só o administrador altera.",
    "modelo_preditivo": "Todos leem; só o administrador altera pela API (a carga da versão ativa roda com permissão de dono na inicialização).",
    "usuario": "Cada um lê o próprio cadastro; perfis de professor são visíveis; o administrador lê todos. O próprio usuário atualiza o cadastro, mas o gatilho `proteger_usuario` impede que um não administrador mude papel, validação, status, e-mail, auth_id ou um RA já preenchido. Inserção e exclusão só pelo administrador (o cadastro cria o perfil com permissão de sistema).",
    "turma": "Leitura das turmas em que a pessoa estuda ou leciona (`app.turmas_visiveis()`); escrita só do administrador. Entrada do estudante pela função `app.entrar_na_turma(codigo)`.",
    "matricula": "O estudante lê as próprias matrículas; o administrador lê todas e é o único que altera (representante, situação), insere ou exclui. O estudante entra pela função `app.entrar_na_turma(codigo)` e sai por `app.sair_da_turma(turma)`.",
    "horario_aula": "Leitura nas turmas visíveis; escrita por quem `app.pode_ensinar(turma)`.",
    "avaliacao": "Leitura nas turmas visíveis. Publicação por quem `app.pode_publicar_na_turma(turma)` (professor validado da turma, representante ou administrador). Alteração e exclusão pelo professor da turma ou pelo representante só nas avaliações que ele criou, porque apagar uma avaliação apaga as notas dela.",
    "nota": "Só o próprio estudante; nem o professor nem o administrador leem notas individuais. Inserção só em avaliações das turmas em que está matriculado.",
    "falta": "Só faltas das próprias matrículas; nem o professor nem o administrador leem faltas individuais.",
    "tarefa": "Só o dono; a turma, se informada, precisa ser uma em que ele está matriculado.",
    "evento": "Leitura de eventos institucionais, pessoais do próprio usuário e das turmas visíveis. Inserção de compromisso pessoal pelo dono, de evento da turma por quem pode publicar nela e de evento institucional pelo administrador. Alteração e exclusão por quem criou ou pelo administrador.",
    "aviso": "Leitura de avisos institucionais e das turmas visíveis. Inserção na turma por quem pode publicar nela; aviso institucional só pelo administrador. Alteração e exclusão pelo autor ou administrador. A função `app.leituras_aviso` mostra \"lidas/total\" a quem publicou.",
    "leitura_aviso": "Cada usuário só vê e grava as próprias leituras, e só de avisos que ele consegue ver.",
    "notificacao": "Cada usuário só vê as próprias; o administrador pode inserir notificações para outros (ex.: perfil validado).",
    "sessao_estudo": "Só o dono; turma, se informada, precisa ser uma em que ele está matriculado.",
    "material": "Leitura nas turmas visíveis. Inserção só pelo autor quando `app.pode_ensinar(turma)` (professor validado da turma ou administrador). Alteração e exclusão pelo autor ou administrador.",
    "trecho_material": "Leitura dos trechos de materiais visíveis; escrita pelo autor do material ou administrador.",
    "base_conhecimento": "Todos leem as respostas ativas; o administrador lê todas e altera.",
    "interacao_ia": "Cada usuário vê e grava só as próprias perguntas. O administrador vê apenas o total pela função `app.resumo_plataforma()`. Os agregados do professor só usam termos citados por 3 ou mais estudantes.",
    "atividade_complementar": "Só o dono.",
    "espaco": "Todos leem os espaços ativos; o administrador lê todos e altera.",
    "reserva": "Cada usuário lê e cria as próprias reservas; atualização (cancelamento) pelo dono ou administrador. Não há política de exclusão. A ocupação de todos sai pela função `app.ocupacao_espacos(dia)`, sem identificar quem reservou.",
    "contato_institucional": "Todos leem os contatos ativos; o administrador lê todos e altera.",
    "predicao_risco": "O estudante lê as predições das próprias matrículas e a API acrescenta novas; ninguém altera nem apaga o histórico. O administrador vê só a distribuição por nível (`app.resumo_plataforma()`). O professor só vê números agregados por `app.agregados_turma` (turmas com 5 ou mais estudantes).",
    "solicitacao_lgpd": "O titular lê e abre os próprios pedidos; o administrador lê todos e atende (update).",
    "log_auditoria": "Só o administrador lê. O papel `acadly_app` não tem insert/update/delete; quem grava é o gatilho `app.auditar()` (security definer).",
    "auth_user": "RLS ligada sem políticas e sem permissões para `acadly_app`: só a camada de autenticação (dono do banco) acessa.",
    "auth_session": "Igual a `auth_user`.", "auth_account": "Igual a `auth_user`.", "auth_verification": "Igual a `auth_user`.",
    "migracao": "Sem RLS; usada só pelo processo de migração (dono do banco).",
}

GATILHOS = {
    "nota": "auditoria", "falta": "auditoria", "reserva": "auditoria", "aviso": "auditoria", "material": "auditoria",
    "matricula": "auditoria", "base_conhecimento": "auditoria", "solicitacao_lgpd": "auditoria",
    "usuario": "auditoria (só update) e proteger_usuario (before update)",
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


def main():
    tabelas, indices = ler()
    assert sorted(n for _, l in GRUPOS for n in l) == sorted(tabelas)
    out = ["# Dicionário de dados do Acadly", "",
           "Gerado a partir dos scripts `db/001_esquema.sql`, `db/002_funcoes.sql`, `db/003_seguranca.sql` e `db/004_autenticacao.sql` "
           "e de `server/migracoes.ts` (tabela `migracao`). Banco: PostgreSQL 15 ou superior (PGlite no ambiente local; PostgreSQL gerenciado em produção).", "",
           "Convenções: **PK** chave primária; **UK** valor único; **FK** chave estrangeira; **identity** número gerado pelo banco "
           "(`generated always as identity`); \"Nulo = não\" significa NOT NULL. Tipos: `text` (texto), `smallint`/`integer`/`bigint` (inteiros), "
           "`numeric(p,s)` (decimal), `boolean`, `date`, `time`, `timestamptz` (data e hora com fuso), `uuid`, `jsonb` (JSON), `text[]` (lista de textos).", "",
           "Extensões: `btree_gist` (restrição de exclusão das reservas), `pg_trgm` (similaridade de texto no assistente) e `unaccent` (busca sem acento). "
           "As funções de apoio ficam no schema `app`.", "",
           "## Sumário", ""]
    for g, lst in GRUPOS:
        out.append(f"- **{g}**: " + ", ".join(f"[`{n}`](#{n})" for n in lst))
    out += ["- [View `vw_variaveis_modelo`](#view-vw_variaveis_modelo)", "- [Funções do schema `app`](#funções-do-schema-app)",
            "- [Controle de acesso (RLS)](#controle-de-acesso-rls)", ""]
    for g, lst in GRUPOS:
        out += [f"## {g}", ""]
        for n in lst:
            t = tabelas[n]
            out += [f'<a id="{n}"></a>', f"### `{n}`", "", f"**Finalidade:** {FINALIDADE[n]}", "",
                    "| Coluna | Tipo | Nulo | Padrão | Restrições | Descrição |", "|---|---|---|---|---|---|"]
            for c in t["colunas"]:
                padrao = c["default"] or (f"gerada: `{c['gerada']}`" if c["gerada"] else "")
                if c["default"]:
                    padrao = f"`{c['default']}`"
                nulo = "não" if c["notnull"] else "sim"
                out.append(f"| `{c['nome']}` | `{c['tipo']}` | {nulo} | {esc(padrao)} | {esc(restricoes_coluna(c))} | {esc(desc(n, c['nome']))} |")
            extras = []
            for r in t["restricoes"]:
                extras.append(f"`{r}`")
            for i in indices:
                if i["tabela"] == n:
                    nome = f" `{i['nome']}`" if i["nome"] else ""
                    extras.append(f"índice{' único' if i['unico'] else ''}{nome} em ({i['colunas']}){' ' + i['where'] if i['where'] else ''}")
            out.append("")
            if extras:
                out.append("**Restrições e índices da tabela:** " + "; ".join(extras) + ".")
                out.append("")
            if n in GATILHOS:
                out.append(f"**Gatilhos:** {GATILHOS[n]}.")
                out.append("")
            out.append(f"**Acesso (RLS):** {RLS[n]}")
            out.append("")
    out += VIEW_E_FUNCOES.splitlines()
    SAIDA.write_text("\n".join(out) + "\n", encoding="utf-8")
    print("ok", len(out))


VIEW_E_FUNCOES = """## View `vw_variaveis_modelo`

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
"""

if __name__ == "__main__":
    main()
