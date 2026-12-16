// @vitest-environment node
// Teste de paridade: a fórmula em TypeScript precisa reproduzir o predict_proba do
// scikit-learn para todos os casos gerados por ml/modelo_risco.ipynb (ml/paridade.json).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODELO, preverRisco, type EntradaRisco } from "../src/shared/modeloRisco";

type Caso = {
  id: number;
  entrada: EntradaRisco;
  modelo: "A" | "B";
  probabilidade: number;
  nivel: "baixo" | "medio" | "alto";
};

const paridade = JSON.parse(readFileSync(new URL("../ml/paridade.json", import.meta.url), "utf-8")) as {
  versao: string;
  tolerancia: number;
  casos: Caso[];
};

describe("paridade do modelo de risco com o scikit-learn", () => {
  it("usa a mesma versão do modelo e tem casos suficientes", () => {
    expect(paridade.versao).toBe(MODELO.versao);
    expect(paridade.casos.length).toBeGreaterThanOrEqual(200);
    expect(paridade.casos.some((c) => c.modelo === "A")).toBe(true);
    expect(paridade.casos.some((c) => c.modelo === "B")).toBe(true);
  });

  it("reproduz probabilidade (|diferença| < 1e-9), variante e nível em todos os casos", () => {
    const falhas: string[] = [];
    for (const caso of paridade.casos) {
      const r = preverRisco(caso.entrada);
      const diferenca = Math.abs(r.probabilidade - caso.probabilidade);
      if (!(diferenca < 1e-9) || r.nivel !== caso.nivel || r.modelo !== caso.modelo) {
        falhas.push(`caso ${caso.id}: TS ${r.modelo}/${r.probabilidade}/${r.nivel} x Python ${caso.modelo}/${caso.probabilidade}/${caso.nivel}`);
      }
    }
    expect(falhas).toEqual([]);
  });

  it("devolve um fator por variável, ordenado por |contribuição|, que soma ao log-odds", () => {
    for (const caso of paridade.casos) {
      const r = preverRisco(caso.entrada);
      const v = MODELO.variantes[r.modelo];
      expect(r.fatores.map((f) => f.variavel).sort()).toEqual([...v.variaveis].sort());
      for (let i = 1; i < r.fatores.length; i++) {
        expect(Math.abs(r.fatores[i - 1].contribuicao)).toBeGreaterThanOrEqual(Math.abs(r.fatores[i].contribuicao));
      }
      const z = v.intercepto + r.fatores.reduce((s, f) => s + f.contribuicao, 0);
      expect(Math.abs(1 / (1 + Math.exp(-z)) - r.probabilidade)).toBeLessThan(1e-12);
      expect(r.versao).toBe(MODELO.versao);
    }
  });

  it("descreve o alvo e só usa variáveis conhecidas em cada variante", () => {
    expect(typeof MODELO.alvo).toBe("string");
    expect(MODELO.alvo.length).toBeGreaterThan(0);
    const conhecidas = new Set(MODELO.variaveis.map((v) => v.nome));
    for (const nome of ["A", "B"] as const) {
      const v = MODELO.variantes[nome];
      expect(v.variaveis).toContain("faltas");
      for (const variavel of v.variaveis) {
        expect(conhecidas.has(variavel)).toBe(true);
        expect(Object.keys(v.coeficientes)).toContain(variavel);
      }
      expect(Object.keys(v.coeficientes).sort()).toEqual([...v.variaveis].sort());
    }
    expect(MODELO.variantes.B.variaveis).toContain("notaP1");
  });

  it("MODELO é serializável em JSON sem perda (coluna jsonb)", () => {
    expect(JSON.parse(JSON.stringify(MODELO))).toEqual(MODELO);
  });

  it("notaP1 nula ou não finita usa a variante A", () => {
    const base = { faltas: 4, horasEstudoSemana: 2, reprovacoesAnteriores: 0 };
    const a = preverRisco(base);
    expect(a.modelo).toBe("A");
    expect(preverRisco({ ...base, notaP1: null }).probabilidade).toBe(a.probabilidade);
    expect(preverRisco({ ...base, notaP1: Number.NaN }).modelo).toBe("A");
    expect(preverRisco({ ...base, notaP1: Number.POSITIVE_INFINITY }).modelo).toBe("A");
    expect(preverRisco({ ...base, notaP1: 6 }).modelo).toBe("B");
  });
});
