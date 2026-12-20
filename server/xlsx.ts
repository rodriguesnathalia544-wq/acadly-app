// Escreve uma planilha Excel (.xlsx) simples: várias abas, cabeçalho em negrito,
// textos e números. Um .xlsx é um zip de arquivos XML (padrão Office Open XML).
import { strToU8, zipSync } from "fflate";

export type Celula = string | number | boolean | null | undefined | Date;
export type Aba = { nome: string; colunas: string[]; linhas: Celula[][] };

const xml = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const coluna = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

const dataHora = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: process.env.APP_FUSO || "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

function celula(valor: Celula, ref: string, estilo = 0): string {
  const s = estilo ? ` s="${estilo}"` : "";
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number" && Number.isFinite(valor)) return `<c r="${ref}"${s}><v>${valor}</v></c>`;
  const texto = valor instanceof Date ? dataHora(valor) : typeof valor === "boolean" ? (valor ? "sim" : "não") : String(valor);
  // Texto que começa com = + - @ não vira fórmula: vai sempre como texto.
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xml(texto.slice(0, 32000))}</t></is></c>`;
}

function planilha(aba: Aba): string {
  const linhas = [aba.colunas, ...aba.linhas].map((linha, i) =>
    `<row r="${i + 1}">${linha.map((v, j) => celula(v, `${coluna(j)}${i + 1}`, i === 0 ? 1 : 0)).join("")}</row>`);
  const larguras = aba.colunas.map((c, j) => {
    const maior = Math.max(c.length, ...aba.linhas.slice(0, 200).map((l) => String(l[j] ?? "").length));
    return `<col min="${j + 1}" max="${j + 1}" width="${Math.min(60, Math.max(10, maior + 2))}" customWidth="1"/>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${larguras.join("")}</cols>
<sheetData>${linhas.join("")}</sheetData>
</worksheet>`;
}

/** Nome de aba válido no Excel: até 31 caracteres, sem : \ / ? * [ ] e sem repetir. */
function nomesDeAba(abas: Aba[]): string[] {
  const usados = new Set<string>();
  return abas.map((a) => {
    let nome = a.nome.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31) || "Aba";
    for (let k = 2; usados.has(nome.toLowerCase()); k++) nome = `${nome.slice(0, 28)} ${k}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

export function gerarXlsx(abas: Aba[]): Buffer {
  const nomes = nomesDeAba(abas);
  const arquivos: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n")}
</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${nomes.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>
</workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("\n")}
<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
</styleSheet>`),
  };
  abas.forEach((aba, i) => { arquivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(planilha(aba)); });
  return Buffer.from(zipSync(arquivos, { level: 6 }));
}
