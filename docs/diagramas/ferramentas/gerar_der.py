"""Gera os arquivos do DER (03_*.puml) a partir do SQL real em db/ (ver esquema.py)."""
from pathlib import Path
from esquema import ler_tudo

PASTA = Path(__file__).resolve().parents[1]

INST = ["inst.instituicao", "inst.curso", "inst.periodo_letivo", "inst.aluno", "inst.docente", "inst.disciplina",
        "inst.turma", "inst.matricula", "inst.horario_aula", "inst.avaliacao", "inst.nota", "inst.falta",
        "inst.categoria_atividade", "inst.atividade_complementar", "inst.evento", "inst.espaco",
        "inst.reserva_espaco", "inst.contato"]

GRUPOS = {
    "03a_der_institucional": ("DER (parte 1) – Banco institucional representado (schema inst, só leitura para o Acadly)", INST),
    "03b_der_organizacao_comunicacao_estudos": ("DER (parte 2) – Acadly: contas, organização, comunicação e estudos (schema public)",
                                                ["usuario", "evento_pessoal", "tarefa", "sessao_estudo", "aviso", "leitura_aviso",
                                                 "notificacao", "material", "arquivo_material", "trecho_material",
                                                 "base_conhecimento", "interacao_assistente"]),
    "03c_der_reservas_modelo_lgpd_auditoria": ("DER (parte 3) – Acadly: pedidos de reserva, modelo preditivo, LGPD e auditoria (schema public)",
                                               ["solicitacao_reserva", "modelo_preditivo", "predicao_risco", "solicitacao_lgpd",
                                                "log_auditoria"]),
    "03d_der_autenticacao_migracao": ("DER (parte 4) – Autenticação (Better Auth) e controle de migrações (schema public)",
                                      ["auth_user", "auth_session", "auth_account", "auth_verification", "migracao"]),
}


def cabecalho(arquivos):
    return f"""@startuml
' GERADO por docs/diagramas/ferramentas/gerar_der.py: não edite à mão.
' Fonte: db/{', db/'.join(arquivos)} e server/migracoes.ts (tabela migracao).
' Notação: Engenharia da Informação (pé de galinha). '*' (exibido como ●) = NOT NULL
skinparam shadowing false
skinparam dpi 150
skinparam defaultFontName Arial
skinparam defaultFontSize 12
skinparam linetype ortho
skinparam roundcorner 6
skinparam class {{
  BackgroundColor #FFFFFF
  BorderColor #4F46E5
  ArrowColor #475569
}}
skinparam package {{
  BackgroundColor<<inst>> #FFF7ED
  BorderColor<<inst>> #C2410C
  BackgroundColor<<public>> #EEF2FF
  BorderColor<<public>> #4F46E5
}}
hide circle
hide empty members
hide stereotype
"""


LEGENDA = """legend right
  <b>Legenda</b>
  PK = chave primária · FK = chave estrangeira
  UK = valor único · ● = NOT NULL
  gerada = coluna calculada pelo banco
  ||  exatamente um · |o  zero ou um
  }o  zero ou muitos
  Tabelas inst.*: banco institucional representado
  (o Acadly só tem SELECT; quem grava é a faculdade,
  nesta demonstração o script server/seed.ts)
  Entidades cinza: detalhadas em outra parte
endlegend
"""


def alias(n: str) -> str:
    return n.replace(".", "_")


def linha_coluna(c):
    marcas = []
    if c["pk"]:
        marcas.append("PK")
    if c["fk"]:
        marcas.append("FK")
    if c["unique"]:
        marcas.append("UK")
    if c["gerada"]:
        marcas.append("gerada")
    estrela = "* " if c["notnull"] else "  "
    m = f" <<{', '.join(marcas)}>>" if marcas else ""
    return f"  {estrela}{c['nome']} : {c['tipo']}{m}"


def entidade(t, completa=True):
    cor = "" if completa else " #EEEEEE"
    linhas = [f'entity "{t["nome"]}" as {alias(t["nome"])}{cor} {{']
    pks = [c for c in t["colunas"] if c["pk"]]
    outras = [c for c in t["colunas"] if not c["pk"]]
    for c in pks:
        linhas.append(linha_coluna(c))
    if completa:
        linhas.append("  --")
        for c in outras:
            linhas.append(linha_coluna(c))
        extras = [f"  UK ({', '.join(u)})" for u in t["uks"]]
        for r in t["restricoes"]:
            if " exclude " in f" {r} ":
                nome = r.split()[1] if r.startswith("constraint ") else "exclude"
                extras.append(f"  EXCLUDE {nome}")
                extras.append("  (espaco_id =, tstzrange(inicio, fim) &&)")
        if t["nome"] == "modelo_preditivo":
            extras.append("  UK parcial (nome) where ativo")
        if extras:
            linhas.append("  ..")
            linhas += extras
    linhas.append("}")
    return "\n".join(linhas)


def relacoes(tabelas, nomes, foco=None):
    out = []
    for t in tabelas.values():
        for c in t["colunas"]:
            if not c["fk"]:
                continue
            pai, filho = c["fk"][0], t["nome"]
            if filho not in nomes or pai not in nomes:
                continue
            if foco is not None and filho not in foco and pai not in foco:
                continue  # ligação entre duas entidades de referência
            lado_pai = "||" if c["notnull"] else "|o"
            lado_filho = "o|" if c["unique"] or c["pk"] else "o{"
            out.append(f'{alias(pai)} {lado_pai}--{lado_filho} {alias(filho)} : {c["nome"]}')
    return out


def externas(tabelas, foco):
    """Entidades de outras partes que se ligam às da parte (pais e filhos)."""
    ext = []
    for n in foco:
        for c in tabelas[n]["colunas"]:
            if c["fk"] and c["fk"][0] not in foco and c["fk"][0] not in ext:
                ext.append(c["fk"][0])
    for t in tabelas.values():
        if t["nome"] in foco or t["nome"] in ext:
            continue
        if any(c["fk"] and c["fk"][0] in foco for c in t["colunas"]) and t["schema"] == "public" and foco[0].startswith("auth_"):
            ext.append(t["nome"])
    return ext


NOTAS = {
    "03a_der_institucional": [
        'note top of inst_reserva_espaco\n  Ocupação oficial dos espaços.\n  A restrição reserva_sem_conflito impede\n  duas reservas no mesmo espaço e horário.\n  O Acadly só consulta.\nend note',
        'note bottom of inst_aluno\n  O e-mail institucional liga a conta\n  do Acadly (usuario.aluno_id) ao cadastro.\nend note',
    ],
    "03b_der_organizacao_comunicacao_estudos": [
        'note bottom of usuario\n  papel: estudante (aluno_id preenchido),\n  professor (docente_id preenchido) ou\n  administrador (sem vínculo acadêmico).\nend note',
        'note bottom of arquivo_material\n  Arquivo original enviado (PDF, .pptx ou .docx,\n  até 10 MB), separado da lista de materiais.\nend note',
    ],
    "03c_der_reservas_modelo_lgpd_auditoria": [
        'note bottom of solicitacao_reserva\n  Só o pedido do professor. A decisão e a\n  ocupação oficial (inst.reserva_espaco)\n  ficam com a faculdade.\nend note',
        'note bottom of log_auditoria\n  Escrito só pelo gatilho app.auditar\n  (o papel acadly_app não insere).\nend note',
    ],
    "03d_der_autenticacao_migracao": [
        'note bottom of migracao\n  Criada por server/migracoes.ts:\n  registra cada arquivo db/NNN_*.sql aplicado.\nend note',
        'note right of auth_account\n  password = hash scrypt (provider_id = "credential").\n  O papel acadly_app não tem acesso a auth_*.\nend note',
    ],
}


def escrever(nome, titulo, tabelas, foco, arquivos):
    ext = externas(tabelas, foco)
    partes = [cabecalho(arquivos), f"title {titulo}\n"]
    for n in foco:
        partes.append(entidade(tabelas[n]))
    for n in ext:
        partes.append(entidade(tabelas[n], completa=False))
    partes.append("\n".join(relacoes(tabelas, set(foco) | set(ext), set(foco))))
    partes += NOTAS.get(nome, [])
    partes.append(LEGENDA)
    partes.append("@enduml\n")
    (PASTA / f"{nome}.puml").write_text("\n".join(partes), encoding="utf-8")


def main():
    tudo = ler_tudo()
    tabelas, arquivos = tudo["tabelas"], tudo["arquivos"]
    todos = []
    for nome, (titulo, foco) in GRUPOS.items():
        escrever(nome, titulo, tabelas, foco, arquivos)
        todos += foco
    assert sorted(todos) == sorted(tabelas), set(tabelas) ^ set(todos)

    # DER completo, separado por schema
    partes = [cabecalho(arquivos), "title Modelo lógico de dados do Acadly (DER completo – PostgreSQL, schemas inst e public)\n"]
    partes.append('package "Banco institucional representado (schema inst) – só leitura para o Acadly" <<inst>> {')
    for n in GRUPOS["03a_der_institucional"][1]:
        partes.append(entidade(tabelas[n]))
    partes.append("}")
    partes.append('package "Banco do Acadly (schema public)" <<public>> {')
    subpacotes = {"Contas, organização, comunicação e estudos": GRUPOS["03b_der_organizacao_comunicacao_estudos"][1],
                  "Pedidos de reserva, modelo preditivo, LGPD e auditoria": GRUPOS["03c_der_reservas_modelo_lgpd_auditoria"][1],
                  "Autenticação e migrações": GRUPOS["03d_der_autenticacao_migracao"][1]}
    for titulo, foco in subpacotes.items():
        partes.append(f'package "{titulo}" <<public>> {{')
        for n in foco:
            partes.append(entidade(tabelas[n]))
        partes.append("}")
    partes.append("}")
    partes.append("\n".join(relacoes(tabelas, set(tabelas))))
    partes.append(LEGENDA.replace("  Entidades cinza: detalhadas em outra parte\n", ""))
    partes.append("@enduml\n")
    (PASTA / "03_der.puml").write_text("\n".join(partes), encoding="utf-8")

    n_fk = sum(1 for t in tabelas.values() for c in t["colunas"] if c["fk"])
    por_schema = {s: sum(1 for t in tabelas.values() if t["schema"] == s) for s in ("inst", "public")}
    entre = sum(1 for t in tabelas.values() for c in t["colunas"]
                if c["fk"] and tabelas[c["fk"][0]]["schema"] != t["schema"])
    print("tabelas", len(tabelas), por_schema, "relacionamentos (FK)", n_fk, "entre schemas", entre)


if __name__ == "__main__":
    main()
