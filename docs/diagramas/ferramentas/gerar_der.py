"""Gera os arquivos do DER (03_*.puml) a partir do SQL real em db/."""
from pathlib import Path
from esquema import ler

PASTA = Path(__file__).resolve().parents[1]

GRUPOS = {
    "03a_der_academico": ("DER (parte 1) – Núcleo acadêmico e desempenho",
                          ["instituicao", "curso", "periodo_letivo", "usuario", "disciplina", "turma", "matricula",
                           "horario_aula", "avaliacao", "nota", "falta"]),
    "03b_der_organizacao_estudos": ("DER (parte 2) – Organização, comunicação e estudos",
                                    ["tarefa", "evento", "aviso", "leitura_aviso", "notificacao", "sessao_estudo",
                                     "material", "trecho_material", "base_conhecimento", "interacao_ia"]),
    "03c_der_recursos_dados_lgpd": ("DER (parte 3) – Recursos complementares, modelo preditivo, LGPD e auditoria",
                                    ["categoria_atividade", "atividade_complementar", "espaco", "reserva",
                                     "contato_institucional", "modelo_preditivo", "predicao_risco",
                                     "solicitacao_lgpd", "log_auditoria"]),
    "03d_der_autenticacao": ("DER (parte 4) – Autenticação (Better Auth) e controle de migrações",
                             ["auth_user", "auth_session", "auth_account", "auth_verification", "migracao"]),
}

CABECALHO = """@startuml
' Gerado a partir de db/001_esquema.sql ... db/004_autenticacao.sql e server/migracoes.ts.
' Notação: Engenharia da Informação (pé de galinha). '*' (exibido como ●) = NOT NULL
skinparam shadowing false
skinparam dpi 150
skinparam defaultFontName Arial
skinparam defaultFontSize 12
skinparam linetype ortho
skinparam roundcorner 6
skinparam class {
  BackgroundColor #FFFFFF
  BorderColor #4F46E5
  ArrowColor #475569
}
hide circle
hide empty members
"""

LEGENDA = """legend right
  <b>Legenda</b>
  PK = chave primária · FK = chave estrangeira
  UK = valor único · ● = NOT NULL
  gerada = coluna calculada pelo banco
  ||  exatamente um · |o  zero ou um
  }o  zero ou muitos
  Entidades cinza: detalhadas em outra parte
endlegend
"""


def linha_coluna(c, uk_comp):
    marcas = []
    if c["pk"]:
        marcas.append("PK")
    if c["fk"]:
        marcas.append("FK")
    if c["unique"]:
        marcas.append("UK")
    if c["gerada"]:
        marcas.append("gerada")
    tipo = c["tipo"]
    estrela = "* " if c["notnull"] else "  "
    m = f" <<{', '.join(marcas)}>>" if marcas else ""
    return f"  {estrela}{c['nome']} : {tipo}{m}"


def entidade(t, completa=True):
    linhas = [f'entity "{t["nome"]}" as {t["nome"]}' + ("" if completa else " #EEEEEE") + " {"]
    pks = [c for c in t["colunas"] if c["pk"]]
    outras = [c for c in t["colunas"] if not c["pk"]]
    for c in pks:
        linhas.append(linha_coluna(c, t["uks"]))
    if completa:
        linhas.append("  --")
        for c in outras:
            linhas.append(linha_coluna(c, t["uks"]))
        extras = [f"  UK ({', '.join(u)})" for u in t["uks"]]
        for r in t["restricoes"]:
            if r.startswith("constraint reserva_sem_conflito"):
                extras.append("  EXCLUDE reserva_sem_conflito")
                extras.append("  (espaco_id =, tstzrange(inicio, fim) &&)")
                extras.append("  where status = 'confirmada'")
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
            pai = c["fk"][0]
            filho = t["nome"]
            if filho not in nomes or pai not in nomes:
                continue
            if foco is not None and filho not in foco and pai not in foco:
                continue  # ligação entre duas entidades de referência
            lado_pai = "||" if c["notnull"] else "|o"
            lado_filho = "o|" if (c["unique"]) else "o{"
            out.append(f'{pai} {lado_pai}--{lado_filho} {filho} : {c["nome"]}')
    return out


def escrever(nome, titulo, tabelas, foco):
    # entidades externas referenciadas
    ext = []
    for n in foco:
        for c in tabelas[n]["colunas"]:
            if c["fk"] and c["fk"][0] not in foco and c["fk"][0] not in ext:
                ext.append(c["fk"][0])
    for t in tabelas.values():
        if t["nome"] in foco:
            continue
        for c in t["colunas"]:
            if c["fk"] and c["fk"][0] in foco and t["nome"] not in ext and nome == "03d_der_autenticacao":
                ext.append(t["nome"])
    partes = [CABECALHO, f"title {titulo}\n"]
    for n in foco:
        partes.append(entidade(tabelas[n]))
    for n in ext:
        partes.append(entidade(tabelas[n], completa=False))
    partes.append("\n".join(relacoes(tabelas, set(foco) | set(ext), set(foco))))
    if nome == "03d_der_autenticacao":
        partes.append('note bottom of migracao\n  Criada por server/migracoes.ts:\n  registra cada arquivo db/NNN_*.sql aplicado.\nend note')
        partes.append('note right of auth_account\n  password = hash scrypt (provider_id = "credential").\n  O papel acadly_app não tem acesso a auth_*.\nend note')
    partes.append(LEGENDA)
    partes.append("@enduml\n")
    (PASTA / f"{nome}.puml").write_text("\n".join(partes), encoding="utf-8")


def main():
    tabelas, _ = ler()
    PASTA.mkdir(parents=True, exist_ok=True)
    todos = []
    for nome, (titulo, foco) in GRUPOS.items():
        escrever(nome, titulo, tabelas, foco)
        todos += foco
    assert sorted(todos) == sorted(tabelas), set(tabelas) ^ set(todos)
    # DER completo
    partes = [CABECALHO, "title Modelo lógico de dados do Acadly (DER completo – PostgreSQL)\n"]
    pacotes = {"Núcleo acadêmico e desempenho": GRUPOS["03a_der_academico"][1],
               "Organização, comunicação e estudos": GRUPOS["03b_der_organizacao_estudos"][1],
               "Recursos, modelo preditivo, LGPD e auditoria": GRUPOS["03c_der_recursos_dados_lgpd"][1],
               "Autenticação e migrações": GRUPOS["03d_der_autenticacao"][1]}
    for titulo, foco in pacotes.items():
        partes.append(f'package "{titulo}" {{')
        for n in foco:
            partes.append(entidade(tabelas[n]))
        partes.append("}")
    partes.append("\n".join(relacoes(tabelas, set(tabelas))))
    partes.append(LEGENDA.replace("  Entidades cinza: detalhadas em outra parte\n", ""))
    partes.append("@enduml\n")
    (PASTA / "03_der.puml").write_text("\n".join(partes), encoding="utf-8")
    n_fk = sum(1 for t in tabelas.values() for c in t["colunas"] if c["fk"])
    print("tabelas", len(tabelas), "fks", n_fk)


if __name__ == "__main__":
    main()
