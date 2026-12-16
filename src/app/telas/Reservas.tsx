// Reserva de espaços em horários de 2 h. O banco recusa dois agendamentos no
// mesmo horário; quando isso acontece a grade é recarregada na hora (CT020).
import { useState } from "react";
import { CalendarX, CheckCircle, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { api, ErroApi, mensagemDeErro } from "@/lib/api";
import { dataHora, hojeISO, horaMin } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Botao, Card, Carregando, cx, ErroCaixa, Secao, Vazio } from "../ui";

type Horario = { inicio: string; fim: string; estado: "livre" | "ocupado" | "minha" | "passado" };
type Espaco = { id: number; nome: string; tipo: string; capacidade: number; bloco: string | null; livres: number; horarios: Horario[] };
type MinhaReserva = { id: number; espaco: string; bloco: string | null; inicio: string; fim: string };

const TIPOS: Record<string, string> = { laboratorio: "Laboratório", sala_estudo: "Sala de estudos", sala_reuniao: "Sala de reuniões" };
const estiloHorario = {
  livre: "bg-white text-slate-800 border-slate-300 hover:border-blue-500",
  ocupado: "bg-slate-100 text-slate-500 border-slate-200 line-through cursor-not-allowed",
  minha: "bg-emerald-100 text-emerald-900 border-emerald-300 cursor-default",
  passado: "bg-slate-50 text-slate-400 border-slate-100 cursor-not-allowed",
};

export default function Reservas() {
  const [dia, setDia] = useState(hojeISO());
  const grade = useDados<{ dia: string; espacos: Espaco[] }>(`/espacos?dia=${dia}`);
  const minhas = useDados<MinhaReserva[]>("/reservas");
  const [aberto, setAberto] = useState<number | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const reservar = async (espaco: Espaco) => {
    if (!escolhido) return;
    setEnviando(true);
    try {
      await api.post("/reservas", { espaco_id: espaco.id, dia, hora: escolhido });
      toast.success(`Reserva confirmada: ${espaco.nome}, ${escolhido}.`);
      setEscolhido(null);
      setAberto(null);
    } catch (e) {
      toast.error(mensagemDeErro(e));
      if (e instanceof ErroApi && e.status === 409) setEscolhido(null);
    } finally {
      setEnviando(false);
      grade.recarregar();
      minhas.recarregar();
    }
  };
  const cancelar = async (r: MinhaReserva) => {
    if (!window.confirm(`Cancelar a reserva de ${r.espaco}?`)) return;
    try {
      await api.del(`/reservas/${r.id}`);
      toast.success("Reserva cancelada. O horário voltou a ficar livre.");
      grade.recarregar();
      minhas.recarregar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };

  const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const iso = hojeISO(n);
    const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
    return { iso, rotulo: n === 0 ? "Hoje" : n === 1 ? "Amanhã" : d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }) };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,340px)] gap-5 items-start">
      <div className="space-y-3">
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
                  <p className="text-slate-600 text-xs flex items-center gap-1"><Users size={11} /> {e.capacidade} pessoas · {TIPOS[e.tipo] ?? e.tipo}{e.bloco ? ` · Bloco ${e.bloco}` : ""}</p>
                </div>
                <span className={cx("text-[11px] px-2 py-1 rounded-full font-bold flex-shrink-0", e.livres ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800")}>
                  {e.livres ? `${e.livres} livre${e.livres > 1 ? "s" : ""}` : "lotado"}
                </span>
              </button>
              {expandido && (
                <div className="px-3 pb-3 border-t border-slate-100">
                  <p className="text-slate-700 text-xs mt-2 mb-2 font-medium">Escolha o horário (2 h):</p>
                  <div className="flex flex-wrap gap-2">
                    {e.horarios.map((h) => (
                      <button key={h.inicio} disabled={h.estado !== "livre"} onClick={() => setEscolhido(h.inicio)}
                        title={h.estado === "minha" ? "Sua reserva" : h.estado === "ocupado" ? "Já reservado" : h.estado === "passado" ? "Horário já passou" : undefined}
                        className={cx("text-xs px-3 py-1.5 rounded-full border font-semibold transition-colors",
                          escolhido === h.inicio ? "bg-blue-600 text-white border-blue-600" : estiloHorario[h.estado])}>
                        {h.inicio}{h.estado === "minha" ? " ✓" : ""}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3 mt-2 text-[11px] text-slate-600">
                    <span>✓ = sua reserva</span><span className="line-through">riscado</span><span>= reservado por outra pessoa</span>
                  </div>
                  <Botao className="mt-3 w-full" disabled={!escolhido} carregando={enviando} onClick={() => reservar(e)}>
                    {escolhido ? `Confirmar reserva · ${escolhido}` : "Selecione um horário"}
                  </Botao>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Secao titulo="Minhas reservas">
        <Card className="divide-y divide-slate-100">
          {minhas.dados?.length === 0 && <Vazio titulo="Nenhuma reserva marcada" icone={CalendarX} texto="Você pode ter até 3 reservas futuras." />}
          {minhas.dados?.map((r) => (
            <div key={r.id} className="p-3 flex items-center gap-3">
              <CheckCircle size={18} className="text-emerald-600 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800">{r.espaco}</p>
                <p className="text-xs text-slate-600">{dataHora(r.inicio)} – {horaMin(r.fim)}</p>
              </div>
              <Botao tamanho="sm" variante="secundario" onClick={() => cancelar(r)}>Cancelar</Botao>
            </div>
          ))}
        </Card>
      </Secao>
    </div>
  );
}
