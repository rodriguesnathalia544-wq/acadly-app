// Upload de materiais: conferência do arquivo no servidor e extração do texto
// de PDF, PowerPoint (.pptx) e Word (.docx).
import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { extrairTrechos, identificarArquivo, MIME, TAMANHO_MAXIMO } from "../server/extracao";
import { gerarPdf } from "../server/pdfSimples";

const pptx = () => zipSync({
  "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
  // A ordem de exibição vem do sldIdLst: o slide2.xml aparece primeiro.
  "ppt/presentation.xml": strToU8('<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="257" r:id="rId3"/><p:sldId id="256" r:id="rId2"/></p:sldIdLst></p:presentation>'),
  "ppt/_rels/presentation.xml.rels": strToU8('<Relationships><Relationship Id="rId2" Type="slide" Target="slides/slide1.xml"/><Relationship Id="rId3" Type="slide" Target="slides/slide2.xml"/></Relationships>'),
  "ppt/slides/slide1.xml": strToU8(
    '<p:sld><p:cSld><p:spTree>' +
    '<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Diagrama de sequência</a:t></a:r></a:p></p:txBody></p:sp>' +
    '<p:sp><p:txBody><a:p><a:r><a:t>Mostra a troca de mensagens entre objetos ao longo do tempo.</a:t></a:r></a:p>' +
    '<a:p><a:r><a:t>Detalha um caso de uso &amp; seus fluxos.</a:t></a:r></a:p></p:txBody></p:sp>' +
    '</p:spTree></p:cSld></p:sld>'),
  "ppt/slides/slide2.xml": strToU8(
    '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Agenda da aula</a:t></a:r></a:p>' +
    '<a:p><a:r><a:t>Revisão de UML</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'),
});

const docx = () => zipSync({
  "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types/>'),
  "word/document.xml": strToU8(
    '<w:document><w:body>' +
    '<w:p><w:pPr><w:pStyle w:val="Ttulo1"/></w:pPr><w:r><w:t>Normalização</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t xml:space="preserve">A 3FN remove dependências </w:t></w:r><w:r><w:t>transitivas entre atributos.</w:t></w:r></w:p>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Índices</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>Aceleram consultas em colunas muito filtradas.</w:t></w:r></w:p>' +
    '</w:body></w:document>'),
});

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e: any) {
    return e.status;
  }
  return 200;
};

describe("conferência do arquivo enviado", () => {
  const pdf = new Uint8Array(gerarPdf([{ titulo: "Teste", texto: "Texto." }]));

  it("aceita PDF, PowerPoint e Word verdadeiros", () => {
    expect(identificarArquivo("aula.pdf", MIME.pdf, pdf)).toBe("pdf");
    expect(identificarArquivo("Aula 3.PPTX", "", pptx())).toBe("pptx");
    expect(identificarArquivo("texto.docx", "application/octet-stream", docx())).toBe("docx");
  });

  it("recusa extensão errada, tipo errado, conteúdo falso e arquivo grande", () => {
    expect(status(() => identificarArquivo("programa.exe", "application/x-msdownload", pdf))).toBe(415);
    expect(status(() => identificarArquivo("slides.ppt", "", pdf))).toBe(415);
    expect(status(() => identificarArquivo("aula.pdf", "application/x-msdownload", pdf))).toBe(415);
    expect(status(() => identificarArquivo("virus.pdf", MIME.pdf, strToU8("MZ\x90\x00 não sou um PDF")))).toBe(415);
    expect(status(() => identificarArquivo("aula.pptx", MIME.pptx, docx()))).toBe(415);
    expect(status(() => identificarArquivo("aula.docx", MIME.docx, zipSync({ "a.txt": strToU8("oi") })))).toBe(415);
    expect(status(() => identificarArquivo("vazio.pdf", MIME.pdf, new Uint8Array()))).toBe(400);
    const grande = new Uint8Array(TAMANHO_MAXIMO + 1);
    grande.set(strToU8("%PDF-1.4"));
    expect(status(() => identificarArquivo("grande.pdf", MIME.pdf, grande))).toBe(413);
  });
});

describe("extração do texto em trechos", () => {
  it("PDF: um trecho por página, com o título da página", async () => {
    const pdf = gerarPdf([
      { titulo: "Modelo cascata", texto: "Fases sequenciais: requisitos, projeto, implementação e testes. Indicado com requisitos estáveis." },
      { titulo: "Scrum", texto: "Sprints de 1 a 4 semanas com um incremento utilizável no fim." },
    ]);
    const trechos = await extrairTrechos("pdf", pdf);
    expect(trechos.map((t) => [t.numero, t.titulo])).toEqual([[1, "Modelo cascata"], [2, "Scrum"]]);
    expect(trechos[0].texto).toContain("Fases sequenciais");
    expect(trechos[0].pergunta).toBe("Modelo cascata");
    expect(trechos[0].resposta).toMatch(/^Fases sequenciais.*testes\.$/);
  });

  it("PowerPoint: um trecho por slide, na ordem de exibição, com o título do slide", async () => {
    const trechos = await extrairTrechos("pptx", pptx());
    expect(trechos.map((t) => [t.numero, t.titulo])).toEqual([[1, "Agenda da aula"], [2, "Diagrama de sequência"]]);
    expect(trechos[1].texto).toBe("Mostra a troca de mensagens entre objetos ao longo do tempo. Detalha um caso de uso & seus fluxos.");
    expect(trechos[1].resposta).toBe("Mostra a troca de mensagens entre objetos ao longo do tempo.");
  });

  it("Word: uma parte por título", async () => {
    const trechos = await extrairTrechos("docx", docx());
    expect(trechos.map((t) => [t.titulo, t.texto])).toEqual([
      ["Normalização", "A 3FN remove dependências transitivas entre atributos."],
      ["Índices", "Aceleram consultas em colunas muito filtradas."],
    ]);
  });

  it("PDF corrompido vira erro 400 com mensagem", async () => {
    await expect(extrairTrechos("pdf", strToU8("%PDF-1.4 lixo"))).rejects.toMatchObject({ status: 400 });
  });
});
