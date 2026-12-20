// Compatibilidade com o Node 20 para a leitura de PDF (pdf.js, via unpdf).
// O pdf.js atual usa recursos que só existem a partir do Node 22 (o global
// Iterator e seus métodos, Promise.withResolvers). Na hospedagem (Node 22)
// nada aqui é definido; no computador com Node 20, estas versões simples
// completam o que falta. Cada item só é criado se ainda não existir.
const global = globalThis as any;

if (typeof global.Iterator === "undefined") {
  const prototipo = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  const Iterator = function Iterator() {} as unknown as { prototype: object };
  Iterator.prototype = prototipo;
  Object.defineProperty(prototipo, "constructor", { value: Iterator, configurable: true, writable: true });
  global.Iterator = Iterator;
}

const prototipo = global.Iterator.prototype;
const definir = (nome: string, fn: (this: Iterator<unknown>, ...args: any[]) => unknown) => {
  if (typeof prototipo[nome] !== "function") Object.defineProperty(prototipo, nome, { value: fn, configurable: true, writable: true });
};
const iteravel = (it: Iterator<unknown>): Iterable<unknown> => ({ [Symbol.iterator]: () => it });

definir("map", function* (f: (x: unknown, i: number) => unknown) { let i = 0; for (const x of iteravel(this)) yield f(x, i++); });
definir("filter", function* (f: (x: unknown, i: number) => unknown) { let i = 0; for (const x of iteravel(this)) if (f(x, i++)) yield x; });
definir("toArray", function () { return [...iteravel(this)]; });
definir("forEach", function (f: (x: unknown, i: number) => void) { let i = 0; for (const x of iteravel(this)) f(x, i++); });
definir("some", function (f: (x: unknown, i: number) => unknown) { let i = 0; for (const x of iteravel(this)) if (f(x, i++)) return true; return false; });
definir("every", function (f: (x: unknown, i: number) => unknown) { let i = 0; for (const x of iteravel(this)) if (!f(x, i++)) return false; return true; });
definir("find", function (f: (x: unknown, i: number) => unknown) { let i = 0; for (const x of iteravel(this)) if (f(x, i++)) return x; return undefined; });

if (typeof (Promise as any).withResolvers !== "function") {
  (Promise as any).withResolvers = function withResolvers() {
    let resolve!: (v: unknown) => void, reject!: (e: unknown) => void;
    const promise = new Promise((ok, erro) => { resolve = ok; reject = erro; });
    return { promise, resolve, reject };
  };
}
if (typeof (Promise as any).try !== "function") {
  (Promise as any).try = function tentar(f: (...a: unknown[]) => unknown, ...args: unknown[]) {
    return new Promise((ok) => ok(f(...args)));
  };
}

export {};
