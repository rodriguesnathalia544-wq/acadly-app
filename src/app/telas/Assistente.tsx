// Assistente acadêmico (regras e busca, sem IA generativa): responde com os dados
// do próprio estudante no sistema da faculdade, os avisos da turma, a base de
// conhecimento da plataforma e os materiais dos professores. Cada resposta
// mostra de onde veio a informação.
import { useEffect, useRef, useState } from "react";
import { BookMarked, Database, Megaphone, MessageSquare, Send } from "lucide-react";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { primeiroNome } from "@/lib/formato";
import { cx } from "../ui";

export type Fonte = { tipo: "dados" | "base" | "material" | "aviso"; titulo: string; detalhe?: string };
export type Mensagem = { autor: "eu" | "bot"; texto: string; fontes?: Fonte[] };

const SUGESTOES = ["Quais minhas aulas hoje?", "Próximas provas", "Quantas faltas eu tenho?", "Estou em risco?", "Horas complementares", "O que é deadlock?", "Como pago o boleto?"];

const iconeFonte = { dados: Database, base: BookMarked, material: BookMarked, aviso: Megaphone };
const rotuloFonte = { dados: "Seus dados", base: "Base da plataforma", material: "Material", aviso: "Aviso da turma" };

export function ChipsFontes({ fontes }: { fontes?: Fonte[] }) {
  if (!fontes?.length) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1.5">
      {fontes.map((f, i) => {
        const I = iconeFonte[f.tipo] ?? Database;
        return (
          <span key={i} className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-800 bg-violet-50 border border-violet-200 rounded-full px-2 py-0.5">
            <I size={10} /> {rotuloFonte[f.tipo]}: {f.titulo}{f.detalhe ? ` · ${f.detalhe}` : ""}
          </span>
        );
      })}
    </div>
  );
}

/** Conversa reaproveitada no Dashboard (aba Pergunte). */
export function Conversa({ canal, inicial, altura = "h-[calc(100dvh-330px)] md:h-[calc(100dvh-300px)]", sugestoes = SUGESTOES }: {
  canal: "chatbot" | "dashboard"; inicial: Mensagem[]; altura?: string; sugestoes?: string[];
}) {
  const [mensagens, setMensagens] = useState<Mensagem[]>(inicial);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMensagens(inicial);
  }, [inicial]);
  // Chaves de propósito: no Chrome novo, scrollIntoView devolve uma Promise, e o React não aceita isso como limpeza.
  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [mensagens, pensando]);

  const enviar = async (pergunta: string) => {
    const p = pergunta.trim();
    if (!p || pensando) return;
    setMensagens((m) => [...m, { autor: "eu", texto: p }]);
    setTexto("");
    setPensando(true);
    try {
      const r = await api.post<{ resposta: string; fontes: Fonte[] }>("/assistente", { pergunta: p, canal });
      setMensagens((m) => [...m, { autor: "bot", texto: r.resposta, fontes: r.fontes }]);
    } catch (e) {
      setMensagens((m) => [...m, { autor: "bot", texto: mensagemDeErro(e) }]);
    } finally {
      setPensando(false);
    }
  };

  return (
    <div className="flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className={cx("overflow-y-auto p-4 space-y-3", altura)} aria-live="polite">
        {mensagens.map((m, i) => (
          <div key={i} className={cx("flex", m.autor === "eu" ? "justify-end" : "justify-start")}>
            {m.autor === "bot" && (
              <div className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center mr-2 flex-shrink-0 mt-auto"><MessageSquare size={12} className="text-violet-700" /></div>
            )}
            <div className="max-w-[85%] md:max-w-[70%]">
              <div className={cx("rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line",
                m.autor === "eu" ? "bg-violet-600 text-white rounded-tr-sm" : "bg-slate-50 text-slate-800 rounded-tl-sm border border-slate-200")}>
                {m.texto}
              </div>
              <ChipsFontes fontes={m.fontes} />
            </div>
          </div>
        ))}
        {pensando && <p className="text-xs text-slate-600 pl-9">Procurando nos seus dados…</p>}
        <div ref={fim} />
      </div>
      <div className="px-3 pt-2 flex gap-2 overflow-x-auto border-t border-slate-100" style={{ scrollbarWidth: "none" }}>
        {sugestoes.map((s) => (
          <button key={s} onClick={() => enviar(s)} className="flex-shrink-0 bg-violet-50 border border-violet-200 text-violet-800 text-xs px-3 py-1.5 rounded-full font-medium hover:bg-violet-100">{s}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); enviar(texto); }} className="p-3 flex gap-2">
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} aria-label="Sua pergunta"
          className="flex-1 bg-slate-100 rounded-full px-4 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-violet-200"
          placeholder="Pergunte sobre aulas, provas, faltas, notas ou um tema das aulas…" />
        <button type="submit" disabled={pensando || !texto.trim()} aria-label="Enviar"
          className="w-10 h-10 bg-violet-600 disabled:bg-violet-300 rounded-full flex items-center justify-center flex-shrink-0 hover:bg-violet-700"><Send size={15} className="text-white" /></button>
      </form>
    </div>
  );
}

export default function Assistente({ eu }: { eu: Eu }) {
  const [inicial, setInicial] = useState<Mensagem[]>([]);
  useEffect(() => {
    const saudacao: Mensagem = { autor: "bot", texto: `👋 Olá, ${primeiroNome(eu.nome)}! Respondo com os seus dados da faculdade, os avisos da turma, a base da plataforma e os materiais dos professores. Sempre digo de onde veio a resposta.` };
    api.get<{ pergunta: string; resposta: string; fontes: Fonte[] }[]>("/assistente/historico")
      .then((h) => setInicial([saudacao, ...h.flatMap((x) => [{ autor: "eu", texto: x.pergunta } as Mensagem, { autor: "bot", texto: x.resposta, fontes: x.fontes } as Mensagem])]))
      .catch(() => setInicial([saudacao]));
  }, [eu.nome]);
  return (
    <div className="max-w-3xl mx-auto">
      <Conversa canal="chatbot" inicial={inicial} />
      <p className="text-[11px] text-slate-600 mt-2 text-center">O assistente não usa IA generativa: ele busca a resposta nos seus dados da faculdade e nos conteúdos publicados no Acadly.</p>
    </div>
  );
}
