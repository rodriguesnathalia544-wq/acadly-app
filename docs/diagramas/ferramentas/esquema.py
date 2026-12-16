"""Lê db/*.sql e extrai tabelas, colunas, chaves e índices."""
import re
from pathlib import Path

DB = Path(__file__).resolve().parents[3] / "db"


def sem_comentarios(sql: str) -> str:
    return "\n".join(re.sub(r"--.*$", "", l) for l in sql.splitlines())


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
    raise ValueError(s)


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


def ler():
    sqls = {f.name: sem_comentarios(f.read_text(encoding="utf-8")) for f in sorted(DB.glob("*.sql"))}
    tabelas = {}
    indices = []
    for arq, sql in sqls.items():
        for m in re.finditer(r"create table (\w+) \(", sql):
            nome = m.group(1)
            corpo = bloco_parenteses(sql, m.end() - 1)
            cols, restr = [], []
            for item in dividir_topo(corpo):
                low = item.lower()
                if re.match(r"^(check|unique|primary key|constraint|exclude)\b", low):
                    restr.append(item)
                    continue
                mm = re.match(r"^(\w+)\s+(numeric\(\d+, ?\d+\)|text\[\]|\w+)(.*)$", item)
                nomecol, tipo, resto = mm.group(1), mm.group(2), mm.group(3)
                col = {"nome": nomecol, "tipo": tipo.replace(" ", ""), "pk": " primary key" in resto,
                       "unique": " unique" in resto, "notnull": " not null" in resto or " primary key" in resto,
                       "default": extrair_default(resto), "fk": None, "on_delete": None, "check": None,
                       "identity": "generated always as identity" in resto, "gerada": None}
                g = re.search(r"generated always as \(", resto)
                if g:
                    col["gerada"] = bloco_parenteses(resto, g.end() - 1)
                    col["notnull"] = False
                r = re.search(r"references (\w+) \((\w+)\)(?: on delete (cascade|set null))?", resto)
                if r:
                    col["fk"] = (r.group(1), r.group(2))
                    col["on_delete"] = r.group(3)
                c = re.search(r"\bcheck \(", resto)
                if c:
                    col["check"] = bloco_parenteses(resto, c.end() - 1)
                cols.append(col)
            # restrições de tabela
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
            tabelas[nome] = {"nome": nome, "arquivo": arq, "colunas": cols, "restricoes": restr,
                             "uks": uks, "pk_comp": pk_comp}
        for m in re.finditer(r"create (unique )?index (\w+ )?on (\w+) \(([^)]*)\)( where \w+)?", sql):
            indices.append({"tabela": m.group(3), "colunas": m.group(4), "unico": bool(m.group(1)),
                            "nome": (m.group(2) or "").strip(), "where": (m.group(5) or "").strip()})
        for m in re.finditer(r"alter table (\w+)\s+add constraint (\w+) foreign key \((\w+)\) references (\w+) \((\w+)\)(?: on delete (cascade|set null))?", sql):
            t, _, c, rt, rc, od = m.groups()
            for col in tabelas[t]["colunas"]:
                if col["nome"] == c:
                    col["fk"] = (rt, rc)
                    col["on_delete"] = od
    # tabela de controle criada por server/migracoes.ts
    tabelas["migracao"] = {"nome": "migracao", "arquivo": "server/migracoes.ts", "restricoes": [], "uks": [], "pk_comp": [],
                           "colunas": [
                               {"nome": "arquivo", "tipo": "text", "pk": True, "unique": False, "notnull": True, "default": None,
                                "fk": None, "on_delete": None, "check": None, "identity": False, "gerada": None},
                               {"nome": "aplicada_em", "tipo": "timestamptz", "pk": False, "unique": False, "notnull": True,
                                "default": "now()", "fk": None, "on_delete": None, "check": None, "identity": False, "gerada": None}]}
    return tabelas, indices


if __name__ == "__main__":
    t, i = ler()
    for nome, tb in t.items():
        print(nome, tb["arquivo"], "uks=", tb["uks"], "pk=", tb["pk_comp"])
        for c in tb["colunas"]:
            print("   ", c["nome"], c["tipo"], "PK" if c["pk"] else "", "UK" if c["unique"] else "",
                  "NN" if c["notnull"] else "null", "def=" + str(c["default"]), "fk=" + str(c["fk"]), c["on_delete"] or "",
                  "chk=" + str(c["check"]), "ident" if c["identity"] else "", "ger=" + str(c["gerada"]))
        for r in tb["restricoes"]:
            print("    R:", r)
    print(len(t), "tabelas")
    for x in i:
        print(x)
