// Componentes visuais usados em todas as telas (mesmo visual do protótipo do Figma Make).
import { useEffect, useId, useRef, type ReactNode } from "react";
import { AlertCircle, Inbox, Loader2, X } from "lucide-react";

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={cx("bg-white rounded-2xl border border-slate-200/80 shadow-sm", className)}>{children}</div>;
}

export function Secao({ titulo, acao, children, className = "" }: { titulo: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="flex items-center justify-between mb-2 gap-2">
        <h3 className="font-bold text-slate-800 text-sm">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-slate-600 text-sm" role="status">
      <Loader2 size={18} className="animate-spin text-indigo-600" /> {texto}
    </div>
  );
}

export function ErroCaixa({ erro, tentar }: { erro: string; tentar?: () => void }) {
  return (
    <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex gap-3 items-start" role="alert">
      <AlertCircle size={18} className="text-rose-600 flex-shrink-0 mt-0.5" />
      <div className="flex-1 text-sm text-rose-800">
        <p>{erro}</p>
        {tentar && <button onClick={tentar} className="mt-2 font-semibold underline underline-offset-2">Tentar de novo</button>}
      </div>
    </div>
  );
}

export function Vazio({ titulo, texto, icone: Icone = Inbox, acao }: { titulo: string; texto?: string; icone?: React.ElementType; acao?: ReactNode }) {
  return (
    <div className="text-center py-8 px-4">
      <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto mb-3">
        <Icone size={22} className="text-indigo-600" />
      </div>
      <p className="font-semibold text-slate-800 text-sm">{titulo}</p>
      {texto && <p className="text-slate-600 text-xs mt-1 max-w-sm mx-auto">{texto}</p>}
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  );
}

type BotaoProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: "primario" | "secundario" | "perigo" | "fantasma";
  tamanho?: "sm" | "md";
  carregando?: boolean;
};

export function Botao({ variante = "primario", tamanho = "md", carregando, className = "", children, disabled, ...props }: BotaoProps) {
  const estilos = {
    primario: "bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-300",
    secundario: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:text-slate-400",
    perigo: "bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300",
    fantasma: "text-indigo-700 hover:bg-indigo-50 disabled:text-slate-400",
  }[variante];
  const tamanhos = tamanho === "sm" ? "text-xs px-3 py-1.5 rounded-full" : "text-sm px-4 py-2.5 rounded-xl";
  return (
    <button
      {...props}
      disabled={disabled || carregando}
      className={cx("inline-flex items-center justify-center gap-1.5 font-semibold transition-colors disabled:cursor-not-allowed", estilos, tamanhos, className)}
    >
      {carregando && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

const estiloCampo = "w-full text-sm bg-slate-50 rounded-xl px-3 py-2.5 text-slate-800 outline-none border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 placeholder:text-slate-500";

type CampoProps = React.InputHTMLAttributes<HTMLInputElement> & { rotulo: string; dica?: string };

export function Campo({ rotulo, dica, className = "", ...props }: CampoProps) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx("block", className)}>
      <span className="block text-xs font-semibold text-slate-700 mb-1">{rotulo}</span>
      <input id={id} {...props} className={estiloCampo} />
      {dica && <span className="block text-[11px] text-slate-600 mt-1">{dica}</span>}
    </label>
  );
}

type AreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { rotulo: string; dica?: string };

export function AreaTexto({ rotulo, dica, className = "", ...props }: AreaProps) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx("block", className)}>
      <span className="block text-xs font-semibold text-slate-700 mb-1">{rotulo}</span>
      <textarea id={id} {...props} className={cx(estiloCampo, "min-h-[90px]")} />
      {dica && <span className="block text-[11px] text-slate-600 mt-1">{dica}</span>}
    </label>
  );
}

type SelecaoProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  rotulo: string;
  opcoes: { valor: string | number; texto: string }[];
};

export function Selecao({ rotulo, opcoes, className = "", ...props }: SelecaoProps) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx("block", className)}>
      <span className="block text-xs font-semibold text-slate-700 mb-1">{rotulo}</span>
      <select id={id} {...props} className={estiloCampo}>
        {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
      </select>
    </label>
  );
}

export function Selo({ children, cor = "slate" }: { children: ReactNode; cor?: "slate" | "indigo" | "verde" | "ambar" | "vermelho" | "violeta" | "azul" }) {
  const cores = {
    slate: "bg-slate-100 text-slate-700",
    indigo: "bg-indigo-100 text-indigo-800",
    verde: "bg-emerald-100 text-emerald-800",
    ambar: "bg-amber-100 text-amber-800",
    vermelho: "bg-rose-100 text-rose-800",
    violeta: "bg-violet-100 text-violet-800",
    azul: "bg-blue-100 text-blue-800",
  }[cor];
  return <span className={cx("inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap", cores)}>{children}</span>;
}

/** Abas que rolam na horizontal no celular. */
export function Abas<T extends string>({ abas, atual, aoMudar }: { abas: { id: T; rotulo: string }[]; atual: T; aoMudar: (id: T) => void }) {
  return (
    <div className="flex gap-1 bg-white rounded-xl p-1 border border-slate-200 shadow-sm overflow-x-auto" role="tablist" style={{ scrollbarWidth: "none" }}>
      {abas.map((a) => (
        <button
          key={a.id}
          role="tab"
          aria-selected={atual === a.id}
          onClick={() => aoMudar(a.id)}
          className={cx("flex-1 min-w-fit whitespace-nowrap text-xs font-bold py-2 px-3 rounded-lg transition-all",
            atual === a.id ? "bg-indigo-600 text-white shadow" : "text-slate-600 hover:text-indigo-700")}
        >
          {a.rotulo}
        </button>
      ))}
    </div>
  );
}

/** Janela sobreposta simples (fecha com Esc ou clicando fora). */
export function Janela({ aberta, aoFechar, titulo, children, largura = "max-w-lg" }: {
  aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; largura?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", tecla);
    ref.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
    return () => window.removeEventListener("keydown", tecla);
  }, [aberta, aoFechar]);
  if (!aberta) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 p-0 md:p-6" onMouseDown={aoFechar}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onMouseDown={(e) => e.stopPropagation()}
        className={cx("bg-white w-full rounded-t-3xl md:rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto", largura)}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2 sticky top-0 bg-white">
          <h2 className="font-bold text-slate-800">{titulo}</h2>
          <button onClick={aoFechar} aria-label="Fechar" className="p-1.5 rounded-full hover:bg-slate-100 text-slate-600"><X size={18} /></button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

/** Barra de progresso horizontal. */
export function Barra({ valor, max = 100, cor = "bg-indigo-500", altura = "h-2" }: { valor: number; max?: number; cor?: string; altura?: string }) {
  const p = Math.max(0, Math.min(100, (valor / (max || 1)) * 100));
  return (
    <div className={cx("bg-slate-100 rounded-full overflow-hidden", altura)} role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx("h-full rounded-full transition-all", cor)} style={{ width: `${p}%` }} />
    </div>
  );
}

export const corNivel = { baixo: "verde", medio: "ambar", alto: "vermelho" } as const;
export const rotuloNivel = { baixo: "Risco baixo", medio: "Risco médio", alto: "Risco alto" } as const;
