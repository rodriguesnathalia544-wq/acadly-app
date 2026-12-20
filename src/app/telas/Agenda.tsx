// Agenda: calendário do mês com dois tipos de evento.
//  - Faculdade: provas, entregas, prazos e eventos do calendário oficial (só consulta).
//  - Seus compromissos: acadêmicos ou pessoais, criados, editados e apagados por você.
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Landmark, Pencil, Plus, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { hojeISO, horaMin } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Botao, Campo, Card, Carregando, cx, ErroCaixa, Janela, Selecao, Vazio } from "../ui";

type Evento = {
  chave: string; id: number; origem: "institucional" | "pessoal"; titulo: string; tipo: string;
  inicio: string; fim: string | null; local: string | null; turma_id: number | null; sigla: string | null; editavel: boolean;
};
type DadosAgenda = { mes: string; hoje: string; eventos: Evento[]; proximos: Evento[] };

const estiloTipo: Record<string, string> = {
  prova: "border-l-red-500 bg-red-50 text-red-900",
  entrega: "border-l-violet-500 bg-violet-50 text-violet-900",
  financeiro: "border-l-amber-500 bg-amber-50 text-amber-900",
  evento: "border-l-blue-500 bg-blue-50 text-blue-900",
  feriado: "border-l-slate-500 bg-slate-100 text-slate-900",
  academico: "border-l-emerald-600 bg-emerald-50 text-emerald-900",
  pessoal: "border-l-teal-500 bg-teal-50 text-teal-900",
};
const rotuloTipo: Record<string, string> = {
  prova: "Prova", entrega: "Entrega", financeiro: "Financeiro", evento: "Evento", feriado: "Feriado", academico: "Acadêmico", pessoal: "Pessoal",
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const diaLocal = (instante: string) => {
  const d = new Date(instante);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const temHora = (instante: string) => {
  const d = new Date(instante);
  return !(d.getHours() === 0 && d.getMinutes() === 0);
};

export default function Agenda({ eu }: { eu: Eu }) {
  const [mes, setMes] = useState(hojeISO().slice(0, 7));
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null);
  const [editando, setEditando] = useState<Evento | "novo" | null>(null);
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
    if (!window.confirm(`Apagar "${e.titulo}" da sua agenda?`)) return;
    try {
      await api.del(`/agenda/${e.chave}`);
      toast.success("Compromisso apagado.");
      recarregar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_1fr] gap-5 items-start">
      <div className="space-y-3">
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
          <Botao className="w-full mt-4" variante="secundario" onClick={() => setEditando("novo")}><Plus size={14} /> Novo compromisso</Botao>
        </Card>
        <Card className="p-3 text-xs text-slate-700 space-y-1.5">
          <p className="flex items-center gap-2"><Origem origem="institucional" /> Calendário oficial da faculdade. Só consulta: mudanças são feitas pela própria faculdade.</p>
          <p className="flex items-center gap-2"><Origem origem="pessoal" /> Seus compromissos acadêmicos ou pessoais. Só você vê, edita e apaga.</p>
        </Card>
      </div>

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
            return (
              <div key={ev.chave} className={cx("rounded-2xl p-3 border-l-4 flex gap-3 items-start", estiloTipo[ev.tipo] ?? estiloTipo.evento)}>
                <div className="text-center flex-shrink-0 pt-0.5 w-9">
                  <p className="font-bold text-xl leading-none">{d.getDate()}</p>
                  <p className="text-[11px] uppercase font-bold opacity-80">{MESES[d.getMonth()].slice(0, 3)}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{ev.titulo}</p>
                  <p className="text-xs opacity-80 mt-0.5">
                    {temHora(ev.inicio) ? `⏰ ${horaMin(ev.inicio)}${ev.fim ? `–${horaMin(ev.fim)}` : ""}` : "Dia todo"}
                    {ev.local ? ` · ${ev.local}` : ""}{ev.sigla ? ` · ${ev.sigla}` : ""}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <Origem origem={ev.origem} />
                    <span className="text-[10px] uppercase font-bold opacity-80 tracking-wide">{rotuloTipo[ev.tipo] ?? ev.tipo}</span>
                  </div>
                </div>
                {ev.editavel && (
                  <div className="flex flex-shrink-0">
                    <button onClick={() => setEditando(ev)} aria-label={`Editar ${ev.titulo}`} className="p-1.5 opacity-70 hover:opacity-100"><Pencil size={14} /></button>
                    <button onClick={() => apagar(ev)} aria-label={`Apagar ${ev.titulo}`} className="p-1.5 opacity-70 hover:opacity-100"><Trash2 size={14} /></button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <FormularioCompromisso key={editando === "novo" ? `novo-${diaEscolhido ?? hoje}` : editando?.chave ?? "fechado"}
        evento={editando} aoFechar={() => setEditando(null)} diaInicial={diaEscolhido ?? hoje} aoSalvar={recarregar} eu={eu} />
    </div>
  );
}

function Origem({ origem }: { origem: Evento["origem"] }) {
  return origem === "institucional" ? (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide bg-white/80 text-slate-800 border border-slate-300 rounded-full px-1.5 py-0.5 flex-shrink-0">
      <Landmark size={10} /> Faculdade
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide bg-white/80 text-emerald-900 border border-emerald-300 rounded-full px-1.5 py-0.5 flex-shrink-0">
      <User size={10} /> Seu
    </span>
  );
}

function FormularioCompromisso({ evento, aoFechar, diaInicial, aoSalvar, eu }: {
  evento: Evento | "novo" | null; aoFechar: () => void; diaInicial: string; aoSalvar: () => void; eu: Eu;
}) {
  const existente = evento && evento !== "novo" ? evento : null;
  const [titulo, setTitulo] = useState(existente?.titulo ?? "");
  const [tipo, setTipo] = useState(existente?.tipo ?? (eu.papel === "estudante" ? "academico" : "pessoal"));
  const [data, setData] = useState(existente ? diaLocal(existente.inicio) : diaInicial);
  const [hora, setHora] = useState(existente && temHora(existente.inicio) ? horaMin(existente.inicio) : "");
  const [horaFim, setHoraFim] = useState(existente?.fim ? horaMin(existente.fim) : "");
  const [local, setLocal] = useState(existente?.local ?? "");
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      const corpo = { titulo, tipo, data, hora: hora || null, hora_fim: hora && horaFim ? horaFim : null, local: local || null };
      if (existente) await api.patch(`/agenda/${existente.chave}`, corpo);
      else await api.post("/agenda", corpo);
      toast.success(existente ? "Compromisso atualizado." : "Compromisso salvo na sua agenda.");
      aoSalvar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela aberta={evento !== null} aoFechar={aoFechar} titulo={existente ? "Editar compromisso" : "Novo compromisso"}>
      <form onSubmit={salvar} className="space-y-3">
        <Campo rotulo="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} />
        <Selecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}
          opcoes={[{ valor: "academico", texto: "Acadêmico (estudo, grupo, monitoria…)" }, { valor: "pessoal", texto: "Pessoal" }]} />
        <Campo rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Início (opcional)" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          <Campo rotulo="Término (opcional)" type="time" value={horaFim} onChange={(e) => setHoraFim(e.target.value)} disabled={!hora} />
        </div>
        <Campo rotulo="Local (opcional)" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={120} />
        <p className="text-xs text-slate-600">Só você vê este compromisso. Provas e prazos oficiais já aparecem na agenda pelo calendário da faculdade.</p>
        <Botao type="submit" className="w-full" carregando={salvando}>Salvar</Botao>
      </form>
    </Janela>
  );
}
