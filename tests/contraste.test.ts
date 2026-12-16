// RNF005 · contraste WCAG 2.1 (critério 1.4.3, nível AA): 4,5:1 para texto comum.
// Confere as combinações de cor de texto e fundo usadas nas telas.
import { describe, expect, it } from "vitest";

const luminancia = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contraste = (a: string, b: string) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

// Cores do Tailwind usadas no Acadly.
const FUNDO_APP = "#F5F3FF";
const BRANCO = "#FFFFFF";
const combinacoes: [string, string, string][] = [
  ["texto secundário (slate-600) no fundo do app", "#475569", FUNDO_APP],
  ["texto secundário (slate-600) no cartão branco", "#475569", BRANCO],
  ["texto de rótulo (slate-700) no fundo do app", "#334155", FUNDO_APP],
  ["texto principal (slate-800) no cartão branco", "#1E293B", BRANCO],
  ["botão primário: branco sobre indigo-600", BRANCO, "#4F46E5"],
  ["link (indigo-700) no cartão branco", "#4338CA", BRANCO],
  ["selo indigo: indigo-800 sobre indigo-100", "#3730A3", "#E0E7FF"],
  ["selo âmbar: amber-800 sobre amber-100", "#92400E", "#FEF3C7"],
  ["selo verde: emerald-800 sobre emerald-100", "#065F46", "#D1FAE5"],
  ["selo vermelho: rose-800 sobre rose-100", "#9F1239", "#FFE4E6"],
  // Cabeçalhos: o texto branco fica sobre o tom mais claro do degradê no pior caso.
  ["cabeçalho de Início e Tarefas: branco sobre indigo-600", BRANCO, "#4F46E5"],
  ["cabeçalho de Alertas: branco sobre rose-600", BRANCO, "#E11D48"],
  ["cabeçalho de Reservas: branco sobre blue-600", BRANCO, "#2563EB"],
  ["cabeçalho do Assistente: branco sobre violet-600", BRANCO, "#7C3AED"],
  ["cabeçalho de Horas e pausa do Pomodoro: branco sobre emerald-700", BRANCO, "#047857"],
  ["cabeçalho de Contatos: branco sobre orange-700", BRANCO, "#C2410C"],
  ["cabeçalho do professor: branco sobre teal-700", BRANCO, "#0F766E"],
  ["cabeçalho de Agenda e Perfil: branco sobre slate-600", BRANCO, "#475569"],
];

describe("RNF005 · contraste mínimo de 4,5:1", () => {
  it.each(combinacoes)("%s", (_nome, texto, fundo) => {
    expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
  });

  it("a cor que a avaliação reprovou (#687992 sobre #F5F3FF) fica abaixo de 4,5:1 e não é mais usada", () => {
    expect(contraste("#687992", FUNDO_APP)).toBeLessThan(4.5);
  });
});
