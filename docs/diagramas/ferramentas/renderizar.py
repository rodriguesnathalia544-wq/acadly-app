"""Gera imagens/*.svg e imagens/*.png de todos os .puml de docs/diagramas, localmente.

Precisa de Java, do jar do PlantUML e do Graphviz (dot). Informe os caminhos por variáveis de ambiente:

    PLANTUML_JAR = caminho do plantuml-<versão>.jar
    JAVA         = caminho do java (opcional; padrão: "java" do PATH)
    GRAPHVIZ_DOT = caminho do dot (dot.exe no Windows)

Depois de gerar, confere cada SVG (sem "Syntax Error" nem mensagem de erro do PlantUML) e apaga
as imagens que não têm mais .puml correspondente. Sai com código 1 se algo falhar.
"""
import os
import subprocess
import sys
from pathlib import Path

PASTA = Path(__file__).resolve().parents[1]
IMAGENS = PASTA / "imagens"
ERROS = ("Syntax Error", "An error has occured", "Cannot find Graphviz", "Dot executable", "java.lang.", "Exception")


def main():
    jar = os.environ.get("PLANTUML_JAR")
    java = os.environ.get("JAVA", "java")
    dot = os.environ.get("GRAPHVIZ_DOT")
    if not jar or not dot:
        sys.exit("Defina PLANTUML_JAR e GRAPHVIZ_DOT (veja o início deste arquivo).")
    IMAGENS.mkdir(exist_ok=True)
    pumls = sorted(PASTA.glob("*.puml"))
    falhas = []
    for formato in ("svg", "png"):
        cmd = [java, "-DPLANTUML_LIMIT_SIZE=16384", "-Djava.awt.headless=true", "-jar", jar, "-charset", "UTF-8",
               "-graphvizdot", dot, f"-t{formato}", "-o", str(IMAGENS)] + [str(p) for p in pumls]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        saida = (r.stdout + r.stderr).replace("Picked up JAVA_TOOL_OPTIONS: -Dlog4j2.formatMsgNoLookups=true", "").strip()
        if r.returncode != 0 or saida:
            falhas.append(f"[{formato}] código {r.returncode}: {saida[:2000]}")
    esperadas = {p.stem for p in pumls}
    apagadas = []
    for img in sorted(IMAGENS.iterdir()):
        if img.suffix in (".svg", ".png") and img.stem not in esperadas:
            img.unlink()
            apagadas.append(img.name)
    for p in pumls:
        svg, png = IMAGENS / f"{p.stem}.svg", IMAGENS / f"{p.stem}.png"
        if not svg.exists() or not png.exists() or png.stat().st_size == 0:
            falhas.append(f"{p.name}: imagem não gerada")
            continue
        texto = svg.read_text(encoding="utf-8", errors="replace")
        achados = [e for e in ERROS if e in texto]
        if achados:
            falhas.append(f"{p.name}: SVG contém {achados}")
    pares = sum(1 for p in pumls if (IMAGENS / f"{p.stem}.svg").exists() and (IMAGENS / f"{p.stem}.png").exists())
    print(f".puml: {len(pumls)} · pares svg/png: {pares} · imagens apagadas (sem .puml): {len(apagadas)} · erros: {len(falhas)}")
    for a in apagadas:
        print("  apagada:", a)
    for f in falhas:
        print("  ERRO:", f)
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
