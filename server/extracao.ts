// Arquivos enviados pelos professores (PDF, PowerPoint .pptx e Word .docx).
//
// 1) Confere o arquivo no servidor: extensão, tipo informado pelo navegador,
//    assinatura dos primeiros bytes e tamanho. Um .exe renomeado para .pdf não passa.
// 2) Extrai o texto em trechos (página do PDF, slide do PowerPoint ou parte do
//    Word) para a busca, o resumo e o assistente. Não usa IA: os flashcards
//    saem por regra (título do trecho → primeira frase do texto).
import "./compat";
import { strFromU8, unzipSync, type UnzipFileInfo } from "fflate";
import { extractText } from "unpdf";
import { falha } from "./util";

export type TipoArquivo = "pdf" | "pptx" | "docx";
export type Trecho = { numero: number; titulo: string; texto: string; pergunta: string | null; resposta: string | null };

export const TAMANHO_MAXIMO = 10 * 1024 * 1024;   // 10 MB por arquivo

export const MIME: Record<TipoArquivo, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

// Alguns navegadores mandam o tipo vazio ou genérico para .pptx/.docx; a assinatura decide.
const MIME_GENERICOS = new Set(["", "application/octet-stream"]);
const MAX_TRECHOS = 300;
const MAX_TEXTO_TRECHO = 4000;
const MAX_XML = 25 * 1024 * 1024;                  // tamanho descompactado de cada XML lido

const comeca = (b: Uint8Array, assinatura: number[]) => assinatura.every((x, i) => b[i] === x);
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];        // %PDF-
const ZIP = [0x50, 0x4b, 0x03, 0x04];              // PK\x03\x04 (pptx e docx são pacotes zip)

/** Valida o arquivo e devolve o tipo. Lança erro 400/415 com uma mensagem para o professor. */
export function identificarArquivo(nome: string, mime: string, bytes: Uint8Array): TipoArquivo {
  const ext = /\.([a-z0-9]+)$/i.exec(nome)?.[1]?.toLowerCase() ?? "";
  if (ext === "ppt" || ext === "doc") falha(415, `Arquivos .${ext} antigos não são aceitos. Salve como .${ext}x e envie de novo.`);
  if (ext !== "pdf" && ext !== "pptx" && ext !== "docx") falha(415, "Envie um arquivo PDF, PowerPoint (.pptx) ou Word (.docx).");
  const tipo = ext as TipoArquivo;
  const mimeInformado = mime.trim().toLowerCase();
  if (!MIME_GENERICOS.has(mimeInformado) && mimeInformado !== MIME[tipo]) {
    falha(415, "O tipo do arquivo não confere com a extensão. Envie um PDF, .pptx ou .docx original.");
  }
  if (bytes.length === 0) falha(400, "O arquivo está vazio.");
  if (bytes.length > TAMANHO_MAXIMO) falha(413, "O arquivo passa de 10 MB. Diminua o tamanho (por exemplo, exportando o PDF com imagens comprimidas).");

  if (tipo === "pdf") {
    if (!comeca(bytes, PDF)) falha(415, "O conteúdo não é de um PDF. Envie o arquivo original.");
    return tipo;
  }
  if (!comeca(bytes, ZIP)) falha(415, `O conteúdo não é de um arquivo .${tipo}. Envie o arquivo original.`);
  const esperado = tipo === "pptx" ? "ppt/presentation.xml" : "word/document.xml";
  let nomes: string[] = [];
  try {
    // Só lista as entradas (nada é descompactado aqui).
    unzipSync(bytes, { filter: (f) => { nomes.push(f.name); return false; } });
  } catch {
    nomes = [];
  }
  if (!nomes.includes("[Content_Types].xml") || !nomes.includes(esperado)) {
    falha(415, `O conteúdo não é de um arquivo .${tipo} válido. Envie o arquivo original.`);
  }
  return tipo;
}

/** Extrai os trechos de texto do arquivo já validado. */
export async function extrairTrechos(tipo: TipoArquivo, bytes: Uint8Array): Promise<Trecho[]> {
  const brutos = tipo === "pdf" ? await trechosPdf(bytes) : tipo === "pptx" ? trechosPptx(bytes) : trechosDocx(bytes);
  return brutos
    .map((t) => ({ ...t, titulo: limpar(t.titulo).slice(0, 120), texto: limpar(t.texto).slice(0, MAX_TEXTO_TRECHO) }))
    .filter((t) => t.titulo || t.texto)
    .slice(0, MAX_TRECHOS)
    .map((t) => {
      const titulo = t.titulo || `${tipo === "pptx" ? "Slide" : tipo === "docx" ? "Parte" : "Página"} ${t.numero}`;
      const texto = t.texto || t.titulo;
      return { numero: t.numero, titulo, texto, ...flashcard(titulo, texto) };
    });
}

// ─── PDF ──────────────────────────────────────────────────────────────────────

async function trechosPdf(bytes: Uint8Array) {
  let paginas: string[] = [];
  try {
    // Cópia: a biblioteca toma posse do buffer recebido (e fecha o documento no fim).
    paginas = (await extractText(new Uint8Array(bytes), { mergePages: false })).text as string[];
  } catch (e: any) {
    if (e?.name === "PasswordException") falha(400, "O PDF está protegido por senha. Envie uma versão sem senha.");
    falha(400, "Não consegui ler este PDF. Confira se ele abre normalmente e envie de novo.");
  }
  return paginas.map((texto, i) => {
    const linhas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
    return { numero: i + 1, titulo: linhas[0] ?? "", texto: linhas.slice(1).join(" ") };
  });
}

// ─── PowerPoint (.pptx) ───────────────────────────────────────────────────────

function lerZip(bytes: Uint8Array, aceitar: (nome: string) => boolean): Record<string, string> {
  let arquivos: Record<string, Uint8Array> = {};
  try {
    arquivos = unzipSync(bytes, {
      filter: (f: UnzipFileInfo) => {
        if (!aceitar(f.name)) return false;
        if (f.originalSize > MAX_XML) falha(413, "O arquivo tem uma parte grande demais para ler.");
        return true;
      },
    });
  } catch (e) {
    if ((e as any)?.status) throw e;
    falha(400, "Não consegui abrir este arquivo. Confira se ele abre normalmente e envie de novo.");
  }
  return Object.fromEntries(Object.entries(arquivos).map(([nome, dados]) => [nome, strFromU8(dados)]));
}

function trechosPptx(bytes: Uint8Array) {
  const xml = lerZip(bytes, (n) => n === "ppt/presentation.xml" || n === "ppt/_rels/presentation.xml.rels" || /^ppt\/slides\/slide\d+\.xml$/.test(n));
  // Ordem de exibição dos slides: presentation.xml (sldIdLst) + relações.
  const rels = new Map<string, string>();
  for (const m of (xml["ppt/_rels/presentation.xml.rels"] ?? "").matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
    const alvo = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (id && alvo) rels.set(id, `ppt/${alvo.replace(/^\/?ppt\//, "").replace(/^\.\//, "")}`);
  }
  let ordem = [...(xml["ppt/presentation.xml"] ?? "").matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)]
    .map((m) => rels.get(m[1]))
    .filter((n): n is string => !!n && n in xml);
  if (!ordem.length) {
    ordem = Object.keys(xml).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)![1]) - Number(/(\d+)\.xml$/.exec(b)![1]));
  }
  return ordem.map((nome, i) => {
    const slide = xml[nome];
    // Título = a caixa marcada como título do slide; sem ela, o primeiro parágrafo.
    const formaTitulo = [...slide.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>/g)].map((m) => m[0])
      .find((f) => /<p:ph\b[^>]*\btype="(title|ctrTitle)"/.test(f));
    const titulo = formaTitulo ? paragrafos(formaTitulo, "a").join(" ") : "";
    const resto = paragrafos(formaTitulo ? slide.replace(formaTitulo, "") : slide, "a");
    return titulo
      ? { numero: i + 1, titulo, texto: resto.join(" ") }
      : { numero: i + 1, titulo: resto[0] ?? "", texto: resto.slice(1).join(" ") };
  });
}

// ─── Word (.docx) ─────────────────────────────────────────────────────────────

function trechosDocx(bytes: Uint8Array) {
  const documento = lerZip(bytes, (n) => n === "word/document.xml")["word/document.xml"] ?? "";
  type Paragrafo = { texto: string; titulo: boolean };
  const lista: Paragrafo[] = [];
  for (const m of documento.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const corpo = m[1];
    const texto = limpar(textoDasTags(corpo, "w"));
    if (!texto) continue;
    const estilo = /<w:pStyle\s+w:val="([^"]+)"/.exec(corpo)?.[1] ?? "";
    lista.push({ texto, titulo: /^(heading|ttulo|titulo|title)/i.test(estilo) && texto.length <= 150 });
  }
  // Cada título abre uma parte; sem títulos, partes de ~1.200 caracteres.
  const partes: { titulo: string; textos: string[] }[] = [];
  for (const p of lista) {
    const atual = partes[partes.length - 1];
    const tamanho = atual ? atual.textos.reduce((s, t) => s + t.length, 0) : 0;
    if (p.titulo || !atual || tamanho > 1200) partes.push({ titulo: p.titulo ? p.texto : "", textos: p.titulo ? [] : [p.texto] });
    else atual.textos.push(p.texto);
  }
  return partes.map((p, i) => {
    const titulo = p.titulo || (p.textos[0] ?? "").slice(0, 90);
    return { numero: i + 1, titulo, texto: p.textos.join(" ") };
  });
}

// ─── Texto ────────────────────────────────────────────────────────────────────

const ENTIDADES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: "\"", apos: "'" };
const decodificar = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e: string) => {
  if (e[0] !== "#") return ENTIDADES[e.toLowerCase()];
  const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
});

// Texto das tags <a:t>/<w:t> de um trecho de XML; quebras e tabulações viram espaço.
function textoDasTags(xml: string, prefixo: "a" | "w") {
  const re = new RegExp(`<${prefixo}:t(?:\\s[^>]*)?>([^<]*)</${prefixo}:t>|<${prefixo}:(?:br|tab)\\b[^>]*/>`, "g");
  let saida = "";
  for (const m of xml.matchAll(re)) saida += m[1] !== undefined ? decodificar(m[1]) : " ";
  return saida;
}

function paragrafos(xml: string, prefixo: "a" | "w") {
  return [...xml.matchAll(new RegExp(`<${prefixo}:p(?:\\s[^>]*)?>([\\s\\S]*?)</${prefixo}:p>`, "g"))]
    .map((m) => limpar(textoDasTags(m[1], prefixo)))
    .filter(Boolean);
}

// eslint-disable-next-line no-control-regex
const limpar = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();

const GENERICO = /^(p[áa]gina|slide|parte)\s+\d+$/i;

// Flashcard por regra: frente = título do trecho; verso = primeira frase do texto.
function flashcard(titulo: string, texto: string): { pergunta: string | null; resposta: string | null } {
  if (GENERICO.test(titulo) || titulo.length < 3 || titulo.length > 90 || texto === titulo) return { pergunta: null, resposta: null };
  const frase = (/^[\s\S]*?[.!?](\s|$)/.exec(texto)?.[0] ?? texto).trim();
  if (frase.length < 25) return { pergunta: null, resposta: null };
  return { pergunta: titulo, resposta: frase.length > 220 ? `${frase.slice(0, 217).replace(/\s+\S*$/, "")}…` : frase };
}
