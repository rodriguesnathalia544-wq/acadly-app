"""Lê db/NNN_*.sql e extrai tabelas, colunas, chaves, índices, funções, gatilhos, permissões e políticas de RLS.

Arquivos lidos (em ordem): 001_banco_institucional.sql (schema inst), 002_banco_acadly.sql (schema public),
003_funcoes.sql, 004_seguranca.sql e 005_autenticacao.sql. A tabela `migracao` é criada por
server/migracoes.ts e é acrescentada aqui à mão, igual ao código.

Nomes: tabelas do schema inst ficam qualificadas ("inst.turma"); as do schema public ficam sem
prefixo ("usuario"), como estão escritas no SQL.
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
DB = RAIZ / "db"
ARQUIVOS = sorted(DB.glob("[0-9][0-9][0-9]_*.sql"))

NOME = r"(?:\w+\.)?\w+"            # tabela com ou sem schema (inst.turma, usuario)


def sem_comentarios(sql: str) -> str:
    return "\n".join(re.sub(r"--.*$", "", l) for l in sql.splitlines())


def normalizar_nome(n: str) -> str:
    """public.usuario -> usuario; inst.turma continua inst.turma."""
    return n[len("public."):] if n.startswith("public.") else n


def schema_de(n: str) -> str:
    if n.startswith("inst."):
        return "inst"
    return "public"


def dividir_topo(corpo: str):
    itens, prof, atual = [], 0, ""
    for c in corpo:
        if c == "(":
            prof += 1
        elif c == ")":
            prof -= 1
        if c == "," and prof == 0:
            itens.append(atual.strip())
            atual = ""
        else:
            atual += c
    if atual.strip():
        itens.append(atual.strip())
    return [re.sub(r"\s+", " ", i) for i in itens]


def bloco_parenteses(s: str, ini: int) -> str:
    """Retorna o conteúdo entre o '(' em s[ini] e o ')' correspondente."""
    prof = 0
    for j in range(ini, len(s)):
        if s[j] == "(":
            prof += 1
        elif s[j] == ")":
            prof -= 1
            if prof == 0:
                return s[ini + 1:j]
    raise ValueError(s[ini:ini + 80])


PALAVRAS_FIM = (" not null", " null", " unique", " primary key", " references", " check", " generated", " default")


def extrair_default(resto: str):
    m = re.search(r"\bdefault\s", resto)
    if not m:
        return None
    i = m.end()
    prof, j = 0, i
    while j < len(resto):
        c = resto[j]
        if c == "(":
            prof += 1
        elif c == ")":
            prof -= 1
        if prof == 0 and any(resto[j:].startswith(p) for p in PALAVRAS_FIM):
            break
        j += 1
    return resto[i:j].strip()


def coluna_vazia(nome, tipo, **kw):
    c = {"nome": nome, "tipo": tipo, "pk": False, "unique": False, "notnull": False, "default": None, "fk": None,
         "on_delete": None, "check": None, "identity": False, "gerada": None}
    c.update(kw)
    return c


def ler_tabelas(sqls):
    tabelas, indices = {}, []
    for arq, sql in sqls.items():
        for m in re.finditer(rf"create table ({NOME}) \(", sql):
            nome = normalizar_nome(m.group(1))
            corpo = bloco_parenteses(sql, m.end() - 1)
            cols, restr = [], []
            for item in dividir_topo(corpo):
                low = item.lower()
                if re.match(r"^(check|unique|primary key|constraint|exclude)\b", low):
                    restr.append(item)
                    continue
                mm = re.match(r"^(\w+)\s+(numeric\(\d+, ?\d+\)|text\[\]|\w+)(.*)$", item)
                nomecol, tipo, resto = mm.group(1), mm.group(2), mm.group(3)
                col = coluna_vazia(nomecol, tipo.replace(" ", ""), pk=" primary key" in resto, unique=" unique" in resto,
                                   notnull=" not null" in resto or " primary key" in resto,
                                   default=extrair_default(resto),
                                   identity="generated always as identity" in resto)
                g = re.search(r"generated always as \(", resto)
                if g:
                    col["gerada"] = bloco_parenteses(resto, g.end() - 1)
                    col["notnull"] = False
                r = re.search(rf"references ({NOME}) \((\w+)\)(?: on delete (cascade|set null))?", resto)
                if r:
                    col["fk"] = (normalizar_nome(r.group(1)), r.group(2))
                    col["on_delete"] = r.group(3)
                c = re.search(r"\bcheck \(", resto)
                if c:
                    col["check"] = bloco_parenteses(resto, c.end() - 1)
                cols.append(col)
            pk_comp, uks = [], []
            for rr in restr:
                p = re.match(r"primary key \((.+)\)$", rr)
                if p:
                    pk_comp = [x.strip() for x in p.group(1).split(",")]
                u = re.match(r"unique \((.+)\)$", rr)
                if u:
                    uks.append([x.strip() for x in u.group(1).split(",")])
            for col in cols:
                if col["nome"] in pk_comp:
                    col["pk"] = True
                    col["notnull"] = True
            tabelas[nome] = {"nome": nome, "schema": schema_de(nome), "arquivo": arq, "colunas": cols,
                             "restricoes": restr, "uks": uks, "pk_comp": pk_comp}
        for m in re.finditer(rf"create (unique )?index (\w+ )?on ({NOME}) \(([^)]*)\)( where \w+)?", sql):
            indices.append({"tabela": normalizar_nome(m.group(3)), "colunas": m.group(4), "unico": bool(m.group(1)),
                            "nome": (m.group(2) or "").strip(), "where": (m.group(5) or "").strip()})
        for m in re.finditer(rf"alter table ({NOME})\s+add constraint (\w+) foreign key \((\w+)\) references ({NOME}) \((\w+)\)"
                             r"(?: on delete (cascade|set null))?", sql):
            t, _, c, rt, rc, od = m.groups()
            for col in tabelas[normalizar_nome(t)]["colunas"]:
                if col["nome"] == c:
                    col["fk"] = (normalizar_nome(rt), rc)
                    col["on_delete"] = od
    # Tabela de controle criada por server/migracoes.ts (fora dos arquivos SQL).
    tabelas["migracao"] = {"nome": "migracao", "schema": "public", "arquivo": "server/migracoes.ts", "restricoes": [],
                           "uks": [], "pk_comp": [],
                           "colunas": [coluna_vazia("arquivo", "text", pk=True, notnull=True),
                                       coluna_vazia("aplicada_em", "timestamptz", notnull=True, default="now()")]}
    return tabelas, indices


def ler_rls(sqls):
    """Tabelas com RLS ligada (alter table ... enable row level security e o laço do 004)."""
    ligadas = set()
    for sql in sqls.values():
        for m in re.finditer(rf"alter table ({NOME}) enable row level security", sql):
            ligadas.add(normalizar_nome(m.group(1)))
        for m in re.finditer(r"foreach t in array array\[(.*?)\]", sql, re.S):
            for n in re.findall(r"'([^']+)'", m.group(1)):
                ligadas.add(normalizar_nome(n))
    return ligadas


def ler_politicas(sqls):
    pols = []
    for arq, sql in sqls.items():
        for m in re.finditer(rf"create policy (\w+) on ({NOME})\s+for (\w+) to (\w+)(.*?);", sql, re.S):
            nome, tabela, cmd, papel, resto = m.groups()
            resto = re.sub(r"\s+", " ", resto).strip()
            using = check = None
            u = re.search(r"\busing \(", resto)
            if u:
                using = bloco_parenteses(resto, u.end() - 1)
            w = re.search(r"\bwith check \(", resto)
            if w:
                check = bloco_parenteses(resto, w.end() - 1)
            pols.append({"nome": nome, "tabela": normalizar_nome(tabela), "comando": cmd, "papel": papel,
                         "using": using, "check": check, "arquivo": arq})
    return pols


def ler_permissoes(sqls):
    """Linhas de grant/revoke, como estão no SQL."""
    out = []
    for arq, sql in sqls.items():
        for m in re.finditer(r"^\s*((?:grant|revoke)\b[^;]*;)", sql, re.M):
            out.append((arq, re.sub(r"\s+", " ", m.group(1)).strip()))
    return out


def ler_funcoes(sqls):
    funcs = []
    for arq, sql in sqls.items():
        for m in re.finditer(r"create or replace function (app\.\w+)\(([^)]*)\) returns ([\w ]+?)\s*\n?\s*language (\w+)([^$]*)\$\$",
                             sql):
            nome, args, ret, lang, extra = m.groups()
            funcs.append({"nome": nome, "args": args.strip(), "retorno": ret.strip(), "linguagem": lang,
                          "security_definer": "security definer" in extra, "arquivo": arq})
    return funcs


def ler_gatilhos(sqls):
    out = []
    for arq, sql in sqls.items():
        for m in re.finditer(rf"create trigger (\w+) (before|after) ([\w ]+?) on ({NOME})\s+for each row execute function ([\w.]+)\(\)",
                             sql):
            nome, quando, eventos, tabela, funcao = m.groups()
            out.append({"nome": nome, "quando": quando, "eventos": eventos.strip(), "tabela": normalizar_nome(tabela),
                        "funcao": funcao, "arquivo": arq})
    return out


def ler_views(sqls):
    out = []
    for arq, sql in sqls.items():
        for m in re.finditer(r"create or replace view (\w+) with \((\w+) = (\w+)\) as", sql):
            out.append({"nome": m.group(1), "opcao": f"{m.group(2)} = {m.group(3)}", "arquivo": arq})
    return out


def ler_tudo():
    sqls = {f.name: sem_comentarios(f.read_text(encoding="utf-8")) for f in ARQUIVOS}
    tabelas, indices = ler_tabelas(sqls)
    return {"arquivos": [f.name for f in ARQUIVOS], "tabelas": tabelas, "indices": indices,
            "rls": ler_rls(sqls), "politicas": ler_politicas(sqls), "permissoes": ler_permissoes(sqls),
            "funcoes": ler_funcoes(sqls), "gatilhos": ler_gatilhos(sqls), "views": ler_views(sqls)}


def ler():
    """Compatível com a versão anterior: (tabelas, índices)."""
    t = ler_tudo()
    return t["tabelas"], t["indices"]


if __name__ == "__main__":
    tudo = ler_tudo()
    t = tudo["tabelas"]
    for nome, tb in t.items():
        print(nome, tb["schema"], tb["arquivo"], "uks=", tb["uks"], "pk=", tb["pk_comp"])
        for c in tb["colunas"]:
            print("   ", c["nome"], c["tipo"], "PK" if c["pk"] else "", "UK" if c["unique"] else "",
                  "NN" if c["notnull"] else "null", "def=" + str(c["default"]), "fk=" + str(c["fk"]), c["on_delete"] or "",
                  "chk=" + str(c["check"]), "ident" if c["identity"] else "", "ger=" + str(c["gerada"]))
        for r in tb["restricoes"]:
            print("    R:", r)
    print(len(t), "tabelas;", sum(1 for x in t.values() for c in x["colunas"] if c["fk"]), "FKs")
    print("arquivos:", tudo["arquivos"])
    print("RLS ligada em", len(tudo["rls"]), "tabelas; sem RLS:", sorted(set(t) - tudo["rls"]))
    print(len(tudo["politicas"]), "políticas;", len(tudo["funcoes"]), "funções;", len(tudo["gatilhos"]), "gatilhos;",
          len(tudo["views"]), "views;", len(tudo["permissoes"]), "grant/revoke;", len(tudo["indices"]), "índices")
    for f in tudo["funcoes"]:
        print("  F", f["nome"], f["args"], "->", f["retorno"], f["linguagem"], "SD" if f["security_definer"] else "")
    for g in tudo["gatilhos"]:
        print("  G", g)
    for p in tudo["permissoes"]:
        print("  P", p)
