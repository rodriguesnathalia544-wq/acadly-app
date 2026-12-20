// Gera um PDF simples (uma página por slide, texto em Helvetica) sem dependências.
// Usado nos materiais de demonstração e nos testes de upload.

export type PaginaPdf = { titulo: string; texto: string; rodape?: string };

// Unicode -> Windows-1252 (a codificação da fonte padrão do PDF).
const CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
const TROCAS: Record<string, string> = { "→": "->", "≥": ">=", "≤": "<=", "θ": "theta", "Δ": "Delta", "∬": "integral dupla de", "∫": "integral de" };

function paraCp1252(texto: string): number[] {
  const bytes: number[] = [];
  for (const ch of texto) {
    const troca = TROCAS[ch];
    if (troca) {
      bytes.push(...[...troca].map((c) => c.charCodeAt(0)));
      continue;
    }
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff)) bytes.push(cp);
    else if (CP1252[cp]) bytes.push(CP1252[cp]);
    else bytes.push(0x3f); // "?"
  }
  return bytes;
}

// Texto entre parênteses do PDF, com escape de \ ( ).
function literal(texto: string): number[] {
  const saida: number[] = [0x28];
  for (const b of paraCp1252(texto)) {
    if (b === 0x5c || b === 0x28 || b === 0x29) saida.push(0x5c);
    saida.push(b);
  }
  saida.push(0x29);
  return saida;
}

function quebrar(texto: string, largura: number): string[] {
  const linhas: string[] = [];
  for (const paragrafo of texto.split(/\n+/)) {
    let atual = "";
    for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
      if ((atual + " " + palavra).trim().length > largura) {
        if (atual) linhas.push(atual);
        atual = palavra;
      } else {
        atual = (atual + " " + palavra).trim();
      }
    }
    if (atual) linhas.push(atual);
  }
  return linhas;
}

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export function gerarPdf(paginas: PaginaPdf[]): Buffer {
  const L = 842, A = 595;   // A4 deitado, como um slide
  const objetos: number[][] = [];
  const n = paginas.length;
  // 1 catálogo, 2 páginas, 3 fonte normal, 4 fonte negrito, depois página/conteúdo intercalados
  objetos.push(ascii("<< /Type /Catalog /Pages 2 0 R >>"));
  const kids = paginas.map((_, i) => `${5 + i * 2} 0 R`).join(" ");
  objetos.push(ascii(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  objetos.push(ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  objetos.push(ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  paginas.forEach((p, i) => {
    const conteudo: number[] = [];
    const escrever = (s: string) => conteudo.push(...ascii(s));
    escrever("BT /F2 22 Tf 56 520 Td ");
    conteudo.push(...literal(p.titulo));
    escrever(" Tj ET\n");
    let y = 470;
    for (const linha of quebrar(p.texto, 88)) {
      escrever(`BT /F1 13 Tf 56 ${y} Td `);
      conteudo.push(...literal(linha));
      escrever(" Tj ET\n");
      y -= 20;
      if (y < 70) break;
    }
    if (p.rodape) {
      escrever("BT /F1 10 Tf 56 36 Td ");
      conteudo.push(...literal(p.rodape));
      escrever(" Tj ET\n");
    }
    objetos.push(ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${A}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`));
    objetos.push([...ascii(`<< /Length ${conteudo.length} >>\nstream\n`), ...conteudo, ...ascii("\nendstream")]);
  });

  const bytes: number[] = [...ascii("%PDF-1.4\n"), 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a];
  const posicoes: number[] = [];
  objetos.forEach((obj, i) => {
    posicoes.push(bytes.length);
    bytes.push(...ascii(`${i + 1} 0 obj\n`), ...obj, ...ascii("\nendobj\n"));
  });
  const inicioXref = bytes.length;
  bytes.push(...ascii(`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`));
  for (const pos of posicoes) bytes.push(...ascii(`${String(pos).padStart(10, "0")} 00000 n \n`));
  bytes.push(...ascii(`trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`));
  return Buffer.from(bytes);
}
