"""Gera os diagramas de classes (02_*.puml) a partir do SQL real em db/ (ver esquema.py).

Regras da conversão:
- cada tabela vira uma classe; a coluna de chave primária aparece com {id};
- colunas de chave estrangeira não viram atributo: viram associação, com a multiplicidade tirada
  do NOT NULL / UNIQUE da coluna (pai 1 ou 0..1; filho * ou 0..1);
- colunas com CHECK (col in (...)) viram atributo do tipo enumeração (02f);
- colunas que aceitam nulo aparecem com [0..1].
"""
import re
from pathlib import Path
from esquema import ler_tudo

PASTA = Path(__file__).resolve().parents[1]

CLASSE = {
    "inst.instituicao": "Instituicao", "inst.curso": "Curso", "inst.periodo_letivo": "PeriodoLetivo", "inst.aluno": "Aluno",
    "inst.docente": "Docente", "inst.disciplina": "Disciplina", "inst.turma": "Turma", "inst.matricula": "Matricula",
    "inst.horario_aula": "HorarioAula", "inst.avaliacao": "Avaliacao", "inst.nota": "Nota", "inst.falta": "Falta",
    "inst.categoria_atividade": "CategoriaAtividade", "inst.atividade_complementar": "AtividadeComplementar",
    "inst.evento": "EventoInstitucional", "inst.espaco": "Espaco", "inst.reserva_espaco": "ReservaEspaco", "inst.contato": "Contato",
    "usuario": "Usuario", "evento_pessoal": "EventoPessoal", "tarefa": "Tarefa", "sessao_estudo": "SessaoEstudo", "aviso": "Aviso",
    "leitura_aviso": "LeituraAviso", "notificacao": "Notificacao", "material": "Material", "arquivo_material": "ArquivoMaterial",
    "trecho_material": "TrechoMaterial", "base_conhecimento": "BaseConhecimento", "interacao_assistente": "InteracaoAssistente",
    "solicitacao_reserva": "SolicitacaoReserva", "modelo_preditivo": "ModeloPreditivo", "predicao_risco": "PredicaoRisco",
    "solicitacao_lgpd": "SolicitacaoLgpd", "log_auditoria": "LogAuditoria", "auth_user": "AuthUser", "auth_session": "AuthSession",
    "auth_account": "AuthAccount", "auth_verification": "AuthVerification", "migracao": "Migracao",
}

# (tabela, coluna) -> enumeração. Os valores são lidos do CHECK no SQL.
ENUM = {
    ("inst.aluno", "situacao"): "SituacaoAluno", ("inst.turma", "turno"): "Turno",
    ("inst.matricula", "situacao"): "SituacaoMatricula", ("inst.avaliacao", "tipo"): "TipoAvaliacao",
    ("inst.evento", "tipo"): "TipoEventoInstitucional", ("inst.espaco", "tipo"): "TipoEspaco",
    ("usuario", "papel"): "Papel", ("evento_pessoal", "tipo"): "TipoEventoPessoal", ("tarefa", "prioridade"): "Prioridade",
    ("sessao_estudo", "origem"): "OrigemSessao", ("aviso", "tipo"): "TipoAviso", ("notificacao", "tipo"): "TipoAviso",
    ("notificacao", "origem"): "OrigemNotificacao", ("material", "arquivo_tipo"): "TipoArquivo",
    ("interacao_assistente", "canal"): "CanalAssistente", ("predicao_risco", "variante"): "VarianteModelo",
    ("predicao_risco", "nivel"): "NivelRisco", ("solicitacao_lgpd", "tipo"): "TipoSolicitacaoLgpd",
    ("solicitacao_lgpd", "status"): "StatusSolicitacaoLgpd",
}

PARTES = {
    "02a_classes_inst_estrutura": ("Classes (parte 1) – Banco institucional (inst): estrutura acadêmica e pessoas",
                                   ["inst.instituicao", "inst.curso", "inst.periodo_letivo", "inst.aluno", "inst.docente",
                                    "inst.disciplina", "inst.turma", "inst.matricula", "inst.horario_aula"]),
    "02b_classes_inst_desempenho_recursos": ("Classes (parte 2) – Banco institucional (inst): desempenho, horas, calendário, espaços e contatos",
                                             ["inst.avaliacao", "inst.nota", "inst.falta", "inst.categoria_atividade",
                                              "inst.atividade_complementar", "inst.evento", "inst.espaco", "inst.reserva_espaco",
                                              "inst.contato"]),
    "02c_classes_acadly_organizacao_comunicacao": ("Classes (parte 3) – Acadly (public): contas, organização e comunicação",
                                                   ["usuario", "evento_pessoal", "tarefa", "sessao_estudo", "aviso",
                                                    "leitura_aviso", "notificacao"]),
    "02d_classes_acadly_materiais_assistente": ("Classes (parte 4) – Acadly (public): materiais e assistente",
                                                ["material", "arquivo_material", "trecho_material", "base_conhecimento",
                                                 "interacao_assistente"]),
    "02e_classes_acadly_reservas_modelo_lgpd_auth": ("Classes (parte 5) – Acadly (public): pedidos de reserva, modelo, LGPD, auditoria e autenticação",
                                                     ["solicitacao_reserva", "modelo_preditivo", "predicao_risco",
                                                      "solicitacao_lgpd", "log_auditoria", "auth_user", "auth_session",
                                                      "auth_account", "auth_verification", "migracao"]),
}

PACOTE_INST = "Banco institucional (inst) – só leitura para o Acadly"
PACOTE_PUBLIC = "Acadly (public)"


def cabecalho(arquivos, dpi=150):
    return f"""@startuml
' GERADO por docs/diagramas/ferramentas/gerar_classes.py: não edite à mão.
' Fonte: db/{', db/'.join(arquivos)} e server/migracoes.ts.
skinparam shadowing false
skinparam dpi {dpi}
skinparam defaultFontName Arial
skinparam defaultFontSize 12
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 35
skinparam ranksep 45
skinparam class {{
  BackgroundColor #FFFFFF
  BorderColor #4F46E5
  ArrowColor #475569
  BackgroundColor<<inst>> #FFF7ED
  BorderColor<<inst>> #C2410C
}}
skinparam package {{
  BackgroundColor<<inst>> #FFFBF5
  BorderColor<<inst>> #C2410C
  BackgroundColor<<public>> #F8FAFF
  BorderColor<<public>> #4F46E5
}}
hide empty members
hide <<public>> stereotype
"""


LEGENDA = """legend right
  <b>Leitura</b>
  {id} = chave primária · [0..1] = aceita nulo
  Chaves estrangeiras aparecem como associações
  (multiplicidade igual ao NOT NULL / UNIQUE do SQL)
  <<inst>> = banco institucional representado:
  o Acadly só consulta (SELECT); quem grava é a faculdade
  Classes cinza: detalhadas em outra parte
endlegend
"""


def valores_enum(check):
    m = re.match(r"^\w+ in \((.*)\)$", (check or "").strip())
    return re.findall(r"'([^']*)'", m.group(1)) if m else None


def atributo(t, c):
    tipo = ENUM.get((t["nome"], c["nome"]), c["tipo"])
    mult = "" if c["notnull"] or c["pk"] else " [0..1]"
    extras = []
    if c["pk"]:
        extras.append("id")
    if c["unique"]:
        extras.append("unique")
    if c["gerada"]:
        extras.append(f"= {c['gerada']}")
    elif c["default"] and c["default"] not in ("now()", "gen_random_uuid()"):
        extras.append(f"default {c['default']}")
    sufixo = f" {{{', '.join(extras)}}}" if extras else ""
    return f"  + {c['nome']} : {tipo}{mult}{sufixo}"


def classe(t, completa=True):
    nome = CLASSE[t["nome"]]
    est = " <<inst>>" if t["schema"] == "inst" else " <<public>>"
    cor = " #EEEEEE" if not completa else ""
    linhas = [f'class {nome}{est}{cor} {{']
    if completa:
        for c in t["colunas"]:
            if c["fk"] and not c["pk"]:
                continue
            if c["fk"] and c["pk"] and t["pk_comp"]:
                continue  # leitura_aviso: chave composta pelas duas associações
            linhas.append(atributo(t, c))
        regras = []
        for u in t["uks"]:
            regras.append(f"unique ({', '.join(u)})")
        if t["pk_comp"]:
            regras.append(f"id = ({', '.join(t['pk_comp'])})")
        for r in t["restricoes"]:
            if r.startswith("constraint ") and " exclude " in r:
                regras.append(f"{r.split()[1]}: sem sobreposição por espaço")
        if t["nome"] == "modelo_preditivo":
            regras.append("um ativo por nome")
        if regras:
            linhas.append("  ..")
            linhas += [f"  {{{r}}}" for r in regras]
    linhas.append("}")
    return "\n".join(linhas)


def associacoes(tabelas, nomes, foco=None):
    out = []
    for t in tabelas.values():
        for c in t["colunas"]:
            if not c["fk"]:
                continue
            pai, filho = c["fk"][0], t["nome"]
            if pai not in nomes or filho not in nomes:
                continue
            if foco is not None and pai not in foco and filho not in foco:
                continue
            m_pai = "1" if c["notnull"] else "0..1"
            m_filho = "0..1" if c["unique"] or (c["pk"] and not t["pk_comp"]) else "*"
            papel = c["nome"][:-3] if c["nome"].endswith("_id") else c["nome"]
            out.append(f'{CLASSE[pai]} "{m_pai}" -- "{m_filho}" {CLASSE[filho]} : {papel} >')
    return out


def externas(tabelas, foco):
    ext = []
    for n in foco:
        for c in tabelas[n]["colunas"]:
            if c["fk"] and c["fk"][0] not in foco and c["fk"][0] not in ext:
                ext.append(c["fk"][0])
    return ext


NOTAS = {
    "02a_classes_inst_estrutura": [
        "note bottom of Turma\n  docente: professor responsável no cadastro\n  da faculdade. É o que define em quais turmas\n  o professor publica avisos e materiais\n  (app.pode_ensinar).\nend note",
    ],
    "02b_classes_inst_desempenho_recursos": [
        "note bottom of ReservaEspaco\n  Ocupação oficial. O Acadly só consulta;\n  o professor envia um pedido (SolicitacaoReserva).\nend note",
    ],
    "02c_classes_acadly_organizacao_comunicacao": [
        "note bottom of Usuario\n  aluno preenchido ⇔ papel = estudante;\n  docente preenchido ⇔ papel = professor.\n  E-mail, nome, papel e vínculo vêm da faculdade\n  e não mudam pela API (gatilho proteger_usuario).\nend note",
    ],
    "02e_classes_acadly_reservas_modelo_lgpd_auth": [
        "note bottom of PredicaoRisco\n  Estimativa, não certeza. Nova linha só quando\n  as entradas (ou a versão do modelo) mudam.\nend note",
    ],
}


def escrever_parte(nome, titulo, tabelas, foco, arquivos):
    ext = externas(tabelas, foco)
    partes = [cabecalho(arquivos), f"title {titulo}\n"]
    inst = [n for n in foco if tabelas[n]["schema"] == "inst"]
    pub = [n for n in foco if tabelas[n]["schema"] == "public"]
    if inst:
        partes.append(f'package "{PACOTE_INST}" <<inst>> {{')
        partes += [classe(tabelas[n]) for n in inst]
        partes.append("}")
    if pub:
        partes.append(f'package "{PACOTE_PUBLIC}" <<public>> {{')
        partes += [classe(tabelas[n]) for n in pub]
        partes.append("}")
    partes += [classe(tabelas[n], completa=False) for n in ext]
    partes.append("\n".join(associacoes(tabelas, set(foco) | set(ext), set(foco))))
    partes += NOTAS.get(nome, [])
    partes.append(LEGENDA)
    partes.append("@enduml\n")
    (PASTA / f"{nome}.puml").write_text("\n".join(partes), encoding="utf-8")


def enumeracoes(tabelas):
    enums = {}
    for (t, c), e in ENUM.items():
        col = next(x for x in tabelas[t]["colunas"] if x["nome"] == c)
        vals = valores_enum(col["check"])
        assert vals, (t, c, col["check"])
        if e in enums:
            assert enums[e]["valores"] == vals, (e, vals)
            enums[e]["usos"].append(f"{t}.{c}")
        else:
            enums[e] = {"valores": vals, "usos": [f"{t}.{c}"], "schema": tabelas[t]["schema"]}
    # toda coluna com CHECK "in (...)" precisa estar mapeada
    for t in tabelas.values():
        for c in t["colunas"]:
            if valores_enum(c["check"]) and (t["nome"], c["nome"]) not in ENUM:
                raise SystemExit(f"enumeração sem nome: {t['nome']}.{c['nome']}")
    return enums


def bloco_enum(nome, e):
    est = " <<inst>>" if e["schema"] == "inst" else ""
    linhas = [f"enum {nome}{est} {{"] + [f"  {v}" for v in e["valores"]]
    linhas.append("  ..")
    linhas += [f"  usado em {u}" for u in e["usos"]]
    linhas.append("}")
    return "\n".join(linhas)


def main():
    tudo = ler_tudo()
    tabelas, arquivos = tudo["tabelas"], tudo["arquivos"]
    assert set(CLASSE) == set(tabelas), set(CLASSE) ^ set(tabelas)
    todos = []
    for nome, (titulo, foco) in PARTES.items():
        escrever_parte(nome, titulo, tabelas, foco, arquivos)
        todos += foco
    assert sorted(todos) == sorted(tabelas), set(tabelas) ^ set(todos)

    enums = enumeracoes(tabelas)
    p = [cabecalho(arquivos), "title Classes (parte 6) – Enumerações (valores aceitos pelos CHECK do banco)\n"]
    p.append(f'package "{PACOTE_INST}" <<inst>> {{')
    p += [bloco_enum(n, e) for n, e in enums.items() if e["schema"] == "inst"]
    p.append("}")
    p.append(f'package "{PACOTE_PUBLIC}" <<public>> {{')
    p += [bloco_enum(n, e) for n, e in enums.items() if e["schema"] == "public"]
    p.append("}")
    p.append("@enduml\n")
    (PASTA / "02f_classes_enumeracoes.puml").write_text("\n".join(p), encoding="utf-8")

    # Modelo completo
    p = [cabecalho(arquivos, dpi=110), "title Modelo de classes do Acadly (completo) – banco institucional (inst) e banco do Acadly (public)\n"]
    p.append(f'package "{PACOTE_INST}" <<inst>> {{')
    p += [classe(t) for t in tabelas.values() if t["schema"] == "inst"]
    p += [bloco_enum(n, e) for n, e in enums.items() if e["schema"] == "inst"]
    p.append("}")
    p.append(f'package "{PACOTE_PUBLIC}" <<public>> {{')
    p += [classe(t) for t in tabelas.values() if t["schema"] == "public"]
    p += [bloco_enum(n, e) for n, e in enums.items() if e["schema"] == "public"]
    p.append("}")
    p.append("\n".join(associacoes(tabelas, set(tabelas))))
    p.append(LEGENDA.replace("  Classes cinza: detalhadas em outra parte\n", ""))
    p.append("@enduml\n")
    (PASTA / "02_classes.puml").write_text("\n".join(p), encoding="utf-8")
    n_assoc = len(associacoes(tabelas, set(tabelas)))
    print("classes", len(tabelas), "associações", n_assoc, "enumerações", len(enums))


if __name__ == "__main__":
    main()
