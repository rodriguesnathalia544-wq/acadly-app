// Tarefas e Pomodoro. Cada sessão de foco concluída vira horas de estudo da
// disciplina, que entram no Dashboard e no modelo de risco.
import { useEffect, useRef, useState } from "react";
import { CheckCircle, Coffee, Pause, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Turma } from "@/lib/api";
import { prazoRelativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Botao, Campo, Card, Carregando, cx, ErroCaixa, Janela, Selecao, Vazio } from "../ui";

type Tarefa = { id: number; titulo: string; turma_id: number | null; disciplina: string; sigla: string | null; prazo: string | null; prioridade: "alta" | "media" | "baixa"; concluida: boolean };

const FOCO = 25 * 60;
const PAUSA = 5 * 60;
const R = 66;
const CIRC = 2 * Math.PI * R;
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const corPrioridade = { alta: "bg-red-100 text-red-800", media: "bg-amber-100 text-amber-800", baixa: "bg-green-100 text-green-800" };

export default function Tarefas() {
  const tarefas = useDados<Tarefa[]>("/tarefas");
  const turmas = useDados<Turma[]>("/turmas");
  const hoje = useDados<{ sessoes: number; minutos: number }>("/estudo/hoje");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_1fr] gap-5 items-start">
      <Pomodoro turmas={turmas.dados ?? []} hoje={hoje.dados} aoRegistrar={hoje.recarregar} />
      <ListaTarefas estado={tarefas} turmas={turmas.dados ?? []} />
    </div>
  );
}

function Pomodoro({ turmas, hoje, aoRegistrar }: { turmas: Turma[]; hoje: { sessoes: number; minutos: number } | null; aoRegistrar: () => void }) {
  const [modo, setModo] = useState<"foco" | "pausa">("foco");
  const [restante, setRestante] = useState(FOCO);
  const [rodando, setRodando] = useState(false);
  const [turma, setTurma] = useState<string>("");
  const [manual, setManual] = useState(false);
  const fim = useRef<number | null>(null);

  // O relógio usa a hora de término, então não atrasa se a aba ficar em segundo plano.
  useEffect(() => {
    if (!rodando) return;
    const id = setInterval(() => {
      if (fim.current === null) return;
      const s = Math.max(0, Math.round((fim.current - Date.now()) / 1000));
      setRestante(s);
      if (s === 0) concluir();
    }, 500);
    return () => clearInterval(id);
  }, [rodando]); // eslint-disable-line react-hooks/exhaustive-deps

  const concluir = async () => {
    setRodando(false);
    fim.current = null;
    if (modo === "foco") {
      try {
        await api.post("/estudo", { duracao_min: FOCO / 60, origem: "pomodoro", turma_id: turma ? Number(turma) : null });
        const nome = turmas.find((t) => String(t.id) === turma)?.sigla;
        toast.success(`Sessão de 25 min registrada${nome ? ` em ${nome}` : ""}. Hora da pausa!`);
        aoRegistrar();
      } catch (e) {
        toast.error(mensagemDeErro(e));
      }
      setModo("pausa");
      setRestante(PAUSA);
    } else {
      toast("Pausa encerrada. Bora para mais uma sessão?");
      setModo("foco");
      setRestante(FOCO);
    }
  };

  const alternar = () => {
    if (rodando) {
      setRodando(false);
      fim.current = null;
    } else {
      fim.current = Date.now() + restante * 1000;
      setRodando(true);
    }
  };
  const reiniciar = () => { setRodando(false); fim.current = null; setRestante(modo === "foco" ? FOCO : PAUSA); };
  const trocarModo = () => { const m = modo === "foco" ? "pausa" : "foco"; setModo(m); setRodando(false); fim.current = null; setRestante(m === "foco" ? FOCO : PAUSA); };
  const total = modo === "foco" ? FOCO : PAUSA;
  const progresso = (1 - restante / total) * CIRC;
  const sessoes = hoje?.sessoes ?? 0;

  return (
    <div className={cx("rounded-3xl px-5 pt-5 pb-6 bg-gradient-to-b text-white", modo === "foco" ? "from-indigo-700 to-indigo-600" : "from-emerald-800 to-emerald-700")}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-white/85 text-xs font-semibold uppercase tracking-wider">{modo === "foco" ? "Sessão de foco" : "Pausa ativa ☕"}</p>
          <p className="text-white/80 text-xs">Hoje: {sessoes} sessão{sessoes === 1 ? "" : "ões"} · {hoje?.minutos ?? 0} min de estudo</p>
        </div>
        <div className="flex gap-1" aria-hidden>{[0, 1, 2, 3].map((i) => <div key={i} className={cx("w-2 h-2 rounded-full", i < sessoes % 4 ? "bg-white" : "bg-white/30")} />)}</div>
      </div>

      <label className="block text-xs text-white/85 mb-3">
        Estudando
        <select value={turma} onChange={(e) => setTurma(e.target.value)} disabled={rodando}
          className="mt-1 w-full rounded-xl bg-white/15 border border-white/30 px-3 py-2 text-sm text-white outline-none [&>option]:text-slate-800">
          <option value="">Sem disciplina específica</option>
          {turmas.map((t) => <option key={t.id} value={t.id}>{t.disciplina}</option>)}
        </select>
      </label>

      <div className="flex flex-col items-center">
        <div className="relative">
          <svg width={160} height={160} className="-rotate-90" aria-hidden>
            <circle cx={80} cy={80} r={R} stroke="rgba(255,255,255,0.25)" strokeWidth={8} fill="none" />
            <circle cx={80} cy={80} r={R} stroke="white" strokeWidth={8} fill="none" strokeDasharray={CIRC} strokeDashoffset={CIRC - progresso}
              strokeLinecap="round" style={{ transition: rodando ? "stroke-dashoffset 0.5s linear" : "none" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-bold text-[32px] leading-none tabular-nums" role="timer" aria-live="off">{fmt(restante)}</span>
            <span className="text-white/80 text-xs mt-1 font-medium">{modo === "foco" ? "minutos de foco" : "pausa"}</span>
          </div>
        </div>
        <div className="flex items-center gap-4 mt-4">
          <button onClick={reiniciar} aria-label="Reiniciar" className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><RotateCcw size={16} /></button>
          <button onClick={alternar} aria-label={rodando ? "Pausar" : "Começar"} className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg hover:scale-105 transition-transform">
            {rodando ? <Pause size={24} className={modo === "foco" ? "text-indigo-600" : "text-emerald-600"} /> : <Play size={24} className={cx("ml-1", modo === "foco" ? "text-indigo-600" : "text-emerald-600")} />}
          </button>
          <button onClick={trocarModo} aria-label={modo === "foco" ? "Ir para a pausa" : "Voltar ao foco"} className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><Coffee size={16} /></button>
        </div>
        <button onClick={() => setManual(true)} className="mt-4 text-xs font-semibold text-white/90 underline underline-offset-2">Estudei fora do Pomodoro? Registrar tempo</button>
      </div>
      <RegistroManual aberto={manual} aoFechar={() => setManual(false)} turmas={turmas} aoSalvar={aoRegistrar} />
    </div>
  );
}

function RegistroManual({ aberto, aoFechar, turmas, aoSalvar }: { aberto: boolean; aoFechar: () => void; turmas: Turma[]; aoSalvar: () => void }) {
  const [minutos, setMinutos] = useState("60");
  const [turma, setTurma] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/estudo", { duracao_min: Number(minutos), origem: "manual", turma_id: turma ? Number(turma) : null });
      toast.success("Tempo de estudo registrado.");
      aoSalvar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Janela aberta={aberto} aoFechar={aoFechar} titulo="Registrar tempo de estudo">
      <form onSubmit={salvar} className="space-y-3 text-slate-800">
        <Selecao rotulo="Disciplina" value={turma} onChange={(e) => setTurma(e.target.value)}
          opcoes={[{ valor: "", texto: "Sem disciplina específica" }, ...turmas.map((t) => ({ valor: t.id, texto: t.disciplina }))]} />
        <Campo rotulo="Minutos de estudo (hoje)" type="number" min={5} max={600} value={minutos} onChange={(e) => setMinutos(e.target.value)} required />
        <Botao type="submit" className="w-full" carregando={salvando}>Registrar</Botao>
      </form>
    </Janela>
  );
}

function ListaTarefas({ estado, turmas }: { estado: ReturnType<typeof useDados<Tarefa[]>>; turmas: Turma[] }) {
  const { dados, erro, carregando, recarregar, setDados } = estado;
  const [novaAberta, setNovaAberta] = useState(false);

  const alternar = async (t: Tarefa) => {
    setDados((lista) => lista?.map((x) => (x.id === t.id ? { ...x, concluida: !x.concluida } : x)) ?? null);
    try {
      await api.patch(`/tarefas/${t.id}`, { concluida: !t.concluida });
    } catch (e) {
      toast.error(mensagemDeErro(e));
      recarregar();
    }
  };
  const apagar = async (t: Tarefa) => {
    if (!window.confirm(`Apagar a tarefa "${t.titulo}"?`)) return;
    try {
      await api.del(`/tarefas/${t.id}`);
      setDados((lista) => lista?.filter((x) => x.id !== t.id) ?? null);
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-800">Minhas tarefas</h3>
        <Botao tamanho="sm" onClick={() => setNovaAberta(true)}><Plus size={13} /> Nova</Botao>
      </div>
      {carregando && !dados && <Carregando />}
      {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
      {dados && dados.length === 0 && <Card><Vazio titulo="Nenhuma tarefa" texto="Crie a primeira para acompanhar prazos." /></Card>}
      {dados?.map((t) => (
        <Card key={t.id} className={cx("p-3 flex items-center gap-3", t.concluida && "opacity-60")}>
          <button onClick={() => alternar(t)} aria-label={t.concluida ? "Marcar como pendente" : "Marcar como concluída"}
            className={cx("w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors",
              t.concluida ? "bg-indigo-600 border-indigo-600" : "border-slate-400 hover:border-indigo-500")}>
            {t.concluida && <CheckCircle size={13} className="text-white" />}
          </button>
          <div className="flex-1 min-w-0">
            <p className={cx("font-medium text-sm", t.concluida ? "line-through text-slate-600" : "text-slate-800")}>{t.titulo}</p>
            <p className="text-slate-600 text-xs">{t.disciplina} · {t.concluida ? "concluída" : prazoRelativo(t.prazo)}</p>
          </div>
          <span className={cx("text-[11px] px-2 py-0.5 rounded-full font-bold flex-shrink-0", corPrioridade[t.prioridade])}>{t.prioridade === "media" ? "média" : t.prioridade}</span>
          <button onClick={() => apagar(t)} aria-label="Apagar tarefa" className="p-1.5 text-slate-500 hover:text-rose-600"><Trash2 size={15} /></button>
        </Card>
      ))}
      <NovaTarefa aberta={novaAberta} aoFechar={() => setNovaAberta(false)} turmas={turmas} aoCriar={recarregar} />
    </div>
  );
}

function NovaTarefa({ aberta, aoFechar, turmas, aoCriar }: { aberta: boolean; aoFechar: () => void; turmas: Turma[]; aoCriar: () => void }) {
  const [titulo, setTitulo] = useState("");
  const [turma, setTurma] = useState("");
  const [outra, setOutra] = useState("");
  const [prazo, setPrazo] = useState("");
  const [prioridade, setPrioridade] = useState("media");
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/tarefas", {
        titulo, prioridade, prazo: prazo || null,
        turma_id: turma && turma !== "outra" ? Number(turma) : null,
        disciplina_texto: turma === "outra" ? outra : null,
      });
      setTitulo(""); setPrazo(""); setOutra("");
      aoCriar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Nova tarefa">
      <form onSubmit={salvar} className="space-y-3">
        <Campo rotulo="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={200} placeholder="Ex.: Lista 5 de integrais" />
        <Selecao rotulo="Disciplina" value={turma} onChange={(e) => setTurma(e.target.value)}
          opcoes={[{ valor: "", texto: "Geral" }, ...turmas.map((t) => ({ valor: t.id, texto: t.disciplina })), { valor: "outra", texto: "Outra (ex.: Estágio)" }]} />
        {turma === "outra" && <Campo rotulo="Qual?" value={outra} onChange={(e) => setOutra(e.target.value)} maxLength={80} />}
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Prazo" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          <Selecao rotulo="Prioridade" value={prioridade} onChange={(e) => setPrioridade(e.target.value)}
            opcoes={[{ valor: "alta", texto: "Alta" }, { valor: "media", texto: "Média" }, { valor: "baixa", texto: "Baixa" }]} />
        </div>
        <Botao type="submit" className="w-full" carregando={salvando}>Adicionar</Botao>
      </form>
    </Janela>
  );
}
