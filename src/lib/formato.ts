// Formatação de datas e números em pt-BR.

/** Data de hoje no fuso do navegador, AAAA-MM-DD. */
export const hojeISO = (deslocamentoDias = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + deslocamentoDias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** "2026-12-16" -> "16/12" (sem passar por fuso horário). */
export const diaMes = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "–");

/** "2026-12-16" -> Date local à meia-noite. */
export const dataLocal = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

export const horaMin = (instante: string | Date) =>
  new Date(instante).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export const dataHora = (instante: string | Date) =>
  new Date(instante).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const dataExtenso = (d = new Date()) =>
  d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

/** "Agora", "há 15 min", "há 3 h", "Ontem", "12/12". */
export function relativo(instante: string | Date) {
  const d = new Date(instante);
  const seg = (Date.now() - d.getTime()) / 1000;
  if (seg < 60) return "Agora";
  if (seg < 3600) return `há ${Math.floor(seg / 60)} min`;
  const hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return `há ${Math.floor(seg / 3600)} h`;
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/** Prazo em dias a partir de hoje ("Hoje", "Amanhã", "em 3 dias", "atrasada"). */
export function prazoRelativo(iso: string | null) {
  if (!iso) return "Sem prazo";
  const dias = Math.round((dataLocal(iso).getTime() - dataLocal(hojeISO()).getTime()) / 86_400_000);
  if (dias < 0) return `Atrasada ${diaMes(iso)}`;
  if (dias === 0) return "Hoje";
  if (dias === 1) return "Amanhã";
  return `${diaMes(iso)} · em ${dias} dias`;
}

export const num = (n: number | null | undefined, casas = 1) =>
  n === null || n === undefined || Number.isNaN(n) ? "–" : n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const pct = (p: number | null | undefined) =>
  p === null || p === undefined ? "–" : p > 0 && p < 0.005 ? "<1%" : `${Math.round(p * 100)}%`;

export const primeiroNome = (nome: string) => nome.split(" ")[0];

export const iniciais = (nome: string) =>
  nome.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

export const DIAS_SEMANA = ["", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
export const DIAS_CURTOS = ["", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
