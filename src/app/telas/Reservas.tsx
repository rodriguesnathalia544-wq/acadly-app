// Reserva de espaços (só professores). O Acadly mostra a capacidade, o horário
// de funcionamento e a ocupação oficial de cada espaço (vindos da faculdade) e
// registra um PEDIDO de reserva. Quem decide é a instituição, que responde pelo
// e-mail institucional oficial. Nada aqui confirma, cancela ou muda a agenda
// oficial dos espaços.
import { useState } from "react";
import { Clock, Info, MailCheck, MapPin, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { api, ErroApi, mensagemDeErro } from "@/lib/api";
import { dataHora, hojeISO, horaMin } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { AreaTexto, Botao, Card, Carregando, cx, ErroCaixa, Janela, Secao, Selo, Vazio } from "../ui";

type Horario = { inicio: string; fim: string; estado: "livre" | "ocupado" | "solicitado" | "passado" };
type Espaco = { id: number; nome: string; tipo: string; capacidade: number; bloco: string | null; abre: string; fecha: string; livres: number; horarios: Horario[] };
type Pedido = { id: number; espaco: string; bloco: string | null; inicio: string; fim: string; motivo: string | null; criada_em: string };

const TIPOS: Record<string, string> = { laboratorio: "Laboratório", sala_estudo: "Sala de estudos", sala_reuniao: "Sala de reuniões", auditorio: "Auditório" };
const estiloHorario = {
  livre: "bg-white text-slate-800 border-slate-300 hover:border-blue-500",
  ocupado: "bg-slate-100 text-slate-500 border-slate-200 line-through cursor-not-allowed",
  solicitado: "bg-amber-50 text-amber-900 border-amber-300 cursor-default",
  passado: "bg-slate-50 text-slate-400 border-slate-100 cursor-not-allowed",
};
const TEXTO_PADRAO = "Sua solicitação será analisada pela instituição. A confirmação será comunicada pelo e-mail institucional oficial.";

export default function Reservas() {
  const [dia, setDia] = useState(hojeISO());
  const grade = useDados<{ dia: string; espacos: Espaco[] }>(`/espacos?dia=${dia}`);
  const pedidos = useDados<Pedido[]>("/reservas");
  const [aberto, setAberto] = useState<number | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<Espaco | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmacao, setConfirmacao] = useState<string | null>(null);

  const solicitar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formulario || !escolhido) return;
    setEnviando(true);
    try {
      const r = await api.post<{ mensagem: string }>("/reservas", { espaco_id: formulario.id, dia, hora: escolhido, motivo: motivo || null });
      setFormulario(null);
      setEscolhido(null);
      setMotivo("");
      setConfirmacao(r.mensagem || TEXTO_PADRAO);
    } catch (err) {
      toast.error(mensagemDeErro(err));
      if (err instanceof ErroApi && err.status === 409) {
        setFormulario(null);
        setEscolhido(null);
      }
    } finally {
      setEnviando(false);
      grade.recarregar();
      pedidos.recarregar();
    }
  };

  const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const iso = hojeISO(n);
    const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
    return { iso, rotulo: n === 0 ? "Hoje" : n === 1 ? "Amanhã" : d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }) };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,360px)] gap-5 items-start">
      <div className="space-y-3">
        <div className="flex gap-2 bg-blue-50 border border-blue-200 rounded-2xl p-3 text-xs text-blue-950">
          <Info size={16} className="flex-shrink-0 mt-0.5 text-blue-700" />
          <p>Escolha o espaço e o horário e envie o pedido. A ocupação mostrada vem da agenda oficial da faculdade. O pedido não reserva o espaço:
            quem confirma é a instituição, pelo e-mail institucional oficial.</p>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          {dias.map((d) => (
            <button key={d.iso} onClick={() => { setDia(d.iso); setEscolhido(null); }}
              className={cx("flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-full border capitalize", dia === d.iso ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-300")}>
              {d.rotulo}
            </button>
          ))}
        </div>
        {grade.carregando && !grade.dados && <Carregando />}
        {grade.erro && <ErroCaixa erro={grade.erro} tentar={grade.recarregar} />}
        {grade.dados?.espacos.map((e) => {
          const expandido = aberto === e.id;
          return (
            <Card key={e.id} className={cx("overflow-hidden", expandido && "border-blue-300")}>
              <button className="w-full p-3 flex items-center gap-3 text-left" onClick={() => { setAberto(expandido ? null : e.id); setEscolhido(null); }} aria-expanded={expandido}>
                <div className={cx("w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0", e.livres ? "bg-blue-100" : "bg-slate-100")}>
                  <MapPin size={18} className={e.livres ? "text-blue-700" : "text-slate-500"} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-slate-800">{e.nome}</p>
                  <p className="text-slate-600 text-xs flex items-center gap-1 flex-wrap">
                    <Users size={11} /> {e.capacidade} pessoas · {TIPOS[e.tipo] ?? e.tipo}{e.bloco ? ` · Bloco ${e.bloco}` : ""}
                    <span className="inline-flex items-center gap-0.5"> · <Clock size={11} /> {e.abre}–{e.fecha}</span>
                  </p>
                </div>
                <span className={cx("text-[11px] px-2 py-1 rounded-full font-bold flex-shrink-0", e.livres ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800")}>
                  {e.livres ? `${e.livres} livre${e.livres > 1 ? "s" : ""}` : "sem horário"}
                </span>
              </button>
              {expandido && (
                <div className="px-3 pb-3 border-t border-slate-100">
                  <p className="text-slate-700 text-xs mt-2 mb-2 font-medium">Escolha o horário (2 h):</p>
                  <div className="flex flex-wrap gap-2">
                    {e.horarios.map((h) => (
                      <button key={h.inicio} disabled={h.estado !== "livre"} onClick={() => setEscolhido(h.inicio)}
                        title={h.estado === "solicitado" ? "Você já pediu este horário" : h.estado === "ocupado" ? "Ocupado na agenda da faculdade" : h.estado === "passado" ? "Horário já passou" : undefined}
                        className={cx("text-xs px-3 py-1.5 rounded-full border font-semibold transition-colors",
                          escolhido === h.inicio ? "bg-blue-600 text-white border-blue-600" : estiloHorario[h.estado])}>
                        {h.inicio}{h.estado === "solicitado" ? " · pedido" : ""}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-600">
                    <span><span className="line-through">riscado</span> = ocupado na agenda da faculdade</span>
                    <span>"pedido" = você já enviou uma solicitação</span>
                  </div>
                  <Botao className="mt-3 w-full" disabled={!escolhido} onClick={() => setFormulario(e)}>
                    <Send size={14} /> {escolhido ? `Solicitar ${escolhido}` : "Selecione um horário"}
                  </Botao>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Secao titulo="Minhas solicitações">
        <Card className="divide-y divide-slate-100">
          {pedidos.dados?.length === 0 && <Vazio titulo="Nenhuma solicitação" icone={MailCheck} texto="Os pedidos que você enviar aparecem aqui." />}
          {pedidos.dados?.map((p) => (
            <div key={p.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">{p.espaco}</p>
                <Selo cor="ambar">Enviada à instituição</Selo>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">{dataHora(p.inicio)} – {horaMin(p.fim)}{p.motivo ? ` · ${p.motivo}` : ""}</p>
            </div>
          ))}
        </Card>
        <p className="text-xs text-slate-600 mt-2 leading-relaxed">
          O Acadly não confirma nem cancela reservas. A resposta chega pelo e-mail institucional oficial; para desistir de um pedido, fale com a instituição.
          Nesta versão de demonstração não há envio de e-mail: o pedido fica registrado no Acadly.
        </p>
      </Secao>

      <Janela aberta={formulario !== null} aoFechar={() => setFormulario(null)} titulo="Solicitar reserva">
        {formulario && (
          <form onSubmit={solicitar} className="space-y-3">
            <div className="text-sm text-slate-700">
              <p className="font-semibold text-slate-800">{formulario.nome}</p>
              <p className="text-xs text-slate-600">{dia.split("-").reverse().join("/")} · {escolhido} (2 h) · até {formulario.capacidade} pessoas</p>
            </div>
            <AreaTexto rotulo="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200}
              placeholder="Ex.: aula prática de testes automatizados" />
            <Botao type="submit" className="w-full" carregando={enviando}><Send size={14} /> Enviar solicitação</Botao>
          </form>
        )}
      </Janela>

      <Janela aberta={confirmacao !== null} aoFechar={() => setConfirmacao(null)} titulo="Solicitação enviada">
        <div className="space-y-4">
          <div className="flex gap-3 items-start">
            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0"><MailCheck size={18} className="text-emerald-700" /></div>
            <p className="text-sm text-slate-800 leading-relaxed">{confirmacao}</p>
          </div>
          <Botao className="w-full" onClick={() => setConfirmacao(null)}>Entendi</Botao>
        </div>
      </Janela>
    </div>
  );
}
