// Agenda: calendário do mês (com navegação) e eventos da turma, institucionais e pessoais.
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { hojeISO, horaMin } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Botao, Campo, Card, Carregando, cx, ErroCaixa, Janela, Selecao, Vazio } from "../ui";

type Evento = { id: number; titulo: string; tipo: string; inicio: string; fim: string | null; local: string | null; turma_id: number | null; sigla: string | null; pessoal: boolean; meu: boolean };
type DadosAgenda = { mes: string; hoje: string; eventos: Evento[]; proximos: Evento[] };

const estiloTipo: Record<string, string> = {
  prova: "border-l-red-500 bg-red-50 text-red-900",
  entrega: "border-l-violet-500 bg-violet-50 text-violet-900",
  financeiro: "border-l-amber-500 bg-amber-50 text-amber-900",
  evento: "border-l-blue-500 bg-blue-50 text-blue-900",
  pessoal: "border-l-emerald-500 bg-emerald-50 text-emerald-900",
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const diaLocal = (instante: string) => {
  const d = new Date(instante);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function Agenda({ eu }: { eu: Eu }) {
  const [mes, setMes] = useState(hojeISO().slice(0, 7));
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const { dados, erro, carregando, recarregar } = useDados<DadosAgenda>(`/agenda?mes=${mes}`);

  const [ano, m] = mes.split("-").map(Number);
  const primeiro = new Date(ano, m - 1, 1).getDay(); // 0 = domingo
  const diasNoMes = new Date(ano, m, 0).getDate();
  const hoje = hojeISO();
  const porDia = useMemo(() => {
    const mapa = new Map<string, Evento[]>();
    for (const e of dados?.eventos ?? []) mapa.set(diaLocal(e.inicio), [...(mapa.get(diaLocal(e.inicio)) ?? []), e]);
    return mapa;
  }, [dados]);

  const mudarMes = (delta: number) => {
    const d = new Date(ano, m - 1 + delta, 1);
    setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    setDiaEscolhido(null);
  };

  const lista = diaEscolhido ? porDia.get(diaEscolhido) ?? [] : dados?.proximos ?? [];

  const apagar = async (e: Evento) => {
    if (!window.confirm(`Apagar "${e.titulo}" da agenda?`)) return;
    try {
      await api.del(`/agenda/${e.id}`);
      recarregar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_1fr] gap-5 items-start">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => mudarMes(-1)} aria-label="Mês anterior" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><ChevronLeft size={18} /></button>
          <p className="font-bold text-slate-800 text-sm capitalize">{MESES[m - 1]} {ano}</p>
          <button onClick={() => mudarMes(1)} aria-label="Próximo mês" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><ChevronRight size={18} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center mb-2" aria-hidden>
          {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className="text-[11px] font-bold text-slate-600">{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: primeiro }).map((_, i) => <div key={`v${i}`} />)}
          {Array.from({ length: diasNoMes }).map((_, i) => {
            const dia = `${mes}-${String(i + 1).padStart(2, "0")}`;
            const temEvento = porDia.has(dia);
            const ehHoje = dia === hoje;
            const escolhido = dia === diaEscolhido;
            return (
              <button key={dia} onClick={() => setDiaEscolhido(escolhido ? null : dia)} aria-label={`Dia ${i + 1}${temEvento ? ", com eventos" : ""}`}
                className={cx("w-9 h-9 mx-auto rounded-full flex items-center justify-center text-xs font-medium relative transition-colors",
                  escolhido ? "bg-violet-600 text-white font-bold" : ehHoje ? "bg-indigo-600 text-white font-bold" : temEvento ? "text-indigo-700 font-bold hover:bg-indigo-50" : "text-slate-700 hover:bg-slate-100")}>
                {i + 1}
                {temEvento && !ehHoje && !escolhido && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-indigo-500 rounded-full" />}
              </button>
            );
          })}
        </div>
        <Botao className="w-full mt-4" variante="secundario" onClick={() => setNovo(true)}><Plus size={14} /> Novo evento</Botao>
      </Card>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-slate-800 text-sm">
            {diaEscolhido ? `Eventos de ${diaEscolhido.slice(8, 10)}/${diaEscolhido.slice(5, 7)}` : "Próximos eventos"}
          </h3>
          {diaEscolhido && <button onClick={() => setDiaEscolhido(null)} className="text-xs font-semibold text-indigo-700">Ver próximos</button>}
        </div>
        {carregando && !dados && <Carregando />}
        {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
        {dados && lista.length === 0 && <Card><Vazio titulo="Nada marcado" texto={diaEscolhido ? "Nenhum evento neste dia." : "Sem eventos nos próximos dias."} /></Card>}
        <div className="space-y-2">
          {lista.map((ev) => {
            const d = new Date(ev.inicio);
            const temHora = !(d.getHours() === 0 && d.getMinutes() === 0);
            return (
              <div key={ev.id} className={cx("rounded-2xl p-3 border-l-4 flex gap-3 items-start", estiloTipo[ev.tipo] ?? estiloTipo.evento)}>
                <div className="text-center flex-shrink-0 pt-0.5 w-9">
                  <p className="font-bold text-xl leading-none">{d.getDate()}</p>
                  <p className="text-[11px] uppercase font-bold opacity-80">{MESES[d.getMonth()].slice(0, 3)}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{ev.titulo}</p>
                  <p className="text-xs opacity-80 mt-0.5">
                    {temHora ? `⏰ ${horaMin(ev.inicio)}` : "Dia todo"}{ev.local ? ` · ${ev.local}` : ""}{ev.sigla ? ` · ${ev.sigla}` : ""}
                  </p>
                </div>
                <span className="text-[10px] uppercase font-bold opacity-80 flex-shrink-0 pt-0.5 tracking-wide">{ev.pessoal ? "pessoal" : ev.tipo}</span>
                {ev.meu && <button onClick={() => apagar(ev)} aria-label="Apagar evento" className="p-1 opacity-70 hover:opacity-100"><Trash2 size={14} /></button>}
              </div>
            );
          })}
        </div>
      </div>
      <NovoEvento key={diaEscolhido ?? hoje} aberto={novo} aoFechar={() => setNovo(false)} eu={eu} diaInicial={diaEscolhido ?? hoje} aoCriar={recarregar} />
    </div>
  );
}

function NovoEvento({ aberto, aoFechar, eu, diaInicial, aoCriar }: { aberto: boolean; aoFechar: () => void; eu: Eu; diaInicial: string; aoCriar: () => void }) {
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState(diaInicial);
  const [hora, setHora] = useState("");
  const [local, setLocal] = useState("");
  const [destino, setDestino] = useState("");
  const [tipo, setTipo] = useState("evento");
  const [salvando, setSalvando] = useState(false);
  const turmas = eu.pode_publicar_em;

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/agenda", {
        titulo, data, hora: hora || null, local: local || null,
        turma_id: destino ? Number(destino) : null, tipo: destino ? tipo : "pessoal",
      });
      toast.success(destino ? "Evento publicado na agenda da turma." : "Evento salvo na sua agenda.");
      setTitulo(""); setHora(""); setLocal("");
      aoCriar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela aberta={aberto} aoFechar={aoFechar} titulo="Novo evento">
      <form onSubmit={salvar} className="space-y-3">
        <Campo rotulo="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          <Campo rotulo="Hora (opcional)" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
        </div>
        <Campo rotulo="Local (opcional)" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={120} />
        {turmas.length > 0 && (
          <>
            <Selecao rotulo="Quem vê" value={destino} onChange={(e) => setDestino(e.target.value)}
              opcoes={[{ valor: "", texto: "Só eu (evento pessoal)" }, ...turmas.map((t) => ({ valor: t.id, texto: `Turma ${t.codigo} · ${t.disciplina}` }))]} />
            {destino && (
              <Selecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}
                opcoes={[{ valor: "evento", texto: "Evento" }, { valor: "entrega", texto: "Entrega" }, { valor: "prova", texto: "Prova" }]} />
            )}
          </>
        )}
        <Botao type="submit" className="w-full" carregando={salvando}>Salvar</Botao>
      </form>
    </Janela>
  );
}
