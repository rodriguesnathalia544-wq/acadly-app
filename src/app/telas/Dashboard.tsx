// Meu Dashboard: ciência de dados só para o estudante. Compara este período com
// o anterior, mostra o risco de reprovação estimado pelo modelo treinado (ml/),
// simula "e se eu..." e gera resumos a partir dos slides dos professores.
import { useEffect, useMemo, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, BookMarked, Brain, Check, CheckCircle2, Clock, Download, FileStack, FileText, Flame,
  Info, Layers, Plus, Search, ShieldCheck, Sparkles, Target, Trash2, TrendingDown, TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { diaMes, hojeISO, iniciais, num, pct } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { MODELO, preverRisco, type ResultadoRisco } from "@/shared/modeloRisco";
import { Conversa, type Mensagem } from "./Assistente";
import { Abas, Barra, Botao, Campo, Card, Carregando, corNivel, cx, ErroCaixa, Janela, rotuloNivel, Selecao, Selo, Vazio } from "../ui";

// ─── Tipos da API ─────────────────────────────────────────────────────────────

type Disciplina = {
  turma_id: number; nome: string; sigla: string; limite_faltas: number; total_aulas: number; faltas: number; faltas_ant: number;
  media: number | null; media_ant: number | null; horas_semana: number; nota_necessaria: number | null;
};
type DadosDashboard = {
  vazio?: boolean; hoje: string; media_minima: number;
  periodo: { codigo: string; semana: number; semanas: number };
  periodo_anterior: { codigo: string; semanas: number } | null;
  disciplinas: Disciplina[];
  kpis: { media_geral: number | null; media_geral_ant: number | null; frequencia: number | null; faltas: number; faltas_ant_mesmo_ponto: number | null;
    faltas_ant_total: number | null; projecao_faltas: number; estudo_semana: number; estudo_variacao: number | null };
  faltas_semanas: { semana: number; atual: number | null; anterior: number | null; projecao: number | null }[];
  faltas_dias: { dia: number; nome: string; atual: number; anterior: number }[];
  estudo_semanas: { semana: number; horas: number }[];
  insight: string;
};
type ItemRisco = ResultadoRisco & { turma_id: number; disciplina: string; sigla: string; limite_faltas: number; entrada: { faltas: number; horasEstudoSemana: number; reprovacoesAnteriores: number; notaP1: number | null } };
type DadosRisco = { disponivel: boolean; itens: ItemRisco[] };

type Aba = "geral" | "freq" | "risco" | "slides" | "ia";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "geral", rotulo: "Visão geral" },
  { id: "freq", rotulo: "Frequência" },
  { id: "risco", rotulo: "Risco (modelo)" },
  { id: "slides", rotulo: "Slides & resumos" },
  { id: "ia", rotulo: "Pergunte" },
];
const dica = { fontSize: 12, borderRadius: 10, border: "1px solid #e2e8f0", padding: "4px 8px" };

export default function Dashboard({ eu }: { eu: Eu }) {
  const [aba, setAba] = useState<Aba>("geral");
  const painel = useDados<DadosDashboard>("/dashboard");
  const risco = useDados<DadosRisco>("/risco");
  const recarregarTudo = () => { painel.recarregar(); risco.recarregar(); };

  if (painel.carregando && !painel.dados) return <Carregando texto="Calculando seus números…" />;
  if (painel.erro || !painel.dados) return <ErroCaixa erro={painel.erro ?? "Sem dados."} tentar={painel.recarregar} />;
  const d = painel.dados;
  if (d.vazio || d.disciplinas.length === 0) {
    return <Card><Vazio titulo="Ainda não há dados para o seu painel" texto="Entre numa turma em Minhas turmas e registre suas faltas e notas para o Dashboard começar a comparar." /></Card>;
  }

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-950 via-indigo-800 to-violet-700 p-4 md:p-5 text-white">
        <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-white/15 border border-white/30 flex items-center justify-center font-extrabold">{iniciais(eu.nome)}</div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-white/80">Painel individual{eu.ra ? ` · RA ${eu.ra}` : ""}</p>
            <p className="font-bold text-base leading-tight">{eu.nome}</p>
            <p className="text-xs text-white/80">{[eu.curso, eu.semestre_atual ? `${eu.semestre_atual}º sem` : null, d.periodo.codigo, `semana ${d.periodo.semana} de ${d.periodo.semanas}`].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="relative mt-3 flex items-start gap-2 bg-white/10 rounded-xl p-2.5">
          <Sparkles size={14} className="text-amber-300 mt-0.5 flex-shrink-0" />
          <p className="text-sm leading-snug text-white/95">{d.insight}</p>
        </div>
      </div>

      <Abas abas={ABAS} atual={aba} aoMudar={setAba} />

      {aba === "geral" && <VisaoGeral d={d} aoMudar={recarregarTudo} />}
      {aba === "freq" && <Frequencia d={d} aoMudar={recarregarTudo} />}
      {aba === "risco" && <Risco estado={risco} d={d} />}
      {aba === "slides" && <Slides />}
      {aba === "ia" && <Pergunte nome={eu.nome} />}

      <p className="text-[11px] text-slate-600 text-center flex items-center justify-center gap-1">
        <Clock size={11} /> Dados que você registrou no Acadly · atualizado agora
      </p>
    </div>
  );
}

// ─── Visão geral ──────────────────────────────────────────────────────────────

function Kpi({ rotulo, valor, delta, bom, icone: Icone }: { rotulo: string; valor: string; delta: string; bom: boolean | null; icone: React.ElementType }) {
  return (
    <Card className="p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-600">{rotulo}</span>
        <Icone size={14} className="text-indigo-600" />
      </div>
      <p className="text-2xl font-extrabold text-slate-900 leading-none tabular-nums">{valor}</p>
      <p className={cx("text-xs font-semibold mt-1.5 flex items-center gap-1", bom === null ? "text-slate-600" : bom ? "text-emerald-700" : "text-rose-700")}>
        {bom !== null && (bom ? <TrendingUp size={12} /> : <TrendingDown size={12} />)}{delta}
      </p>
    </Card>
  );
}

function VisaoGeral({ d, aoMudar }: { d: DadosDashboard; aoMudar: () => void }) {
  const [notas, setNotas] = useState(false);
  const k = d.kpis;
  const ant = d.periodo_anterior?.codigo ?? "anterior";
  const difMedia = k.media_geral !== null && k.media_geral_ant !== null ? k.media_geral - k.media_geral_ant : null;
  const difFaltas = k.faltas_ant_mesmo_ponto === null ? null : k.faltas - k.faltas_ant_mesmo_ponto;
  const estudo = d.estudo_semanas.slice(-8).map((s) => ({ s: `S${s.semana}`, h: s.horas }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi rotulo="Média geral" valor={num(k.media_geral)} icone={Target} bom={difMedia === null ? null : difMedia >= 0}
          delta={difMedia === null ? "sem comparação" : `${difMedia >= 0 ? "+" : ""}${num(difMedia)} vs ${ant}`} />
        <Kpi rotulo="Frequência" valor={k.frequencia === null ? "–" : `${k.frequencia}%`} icone={CheckCircle2} bom={(k.frequencia ?? 100) >= 75} delta="mínimo exigido 75%" />
        <Kpi rotulo={`Faltas (sem. ${d.periodo.semana})`} valor={String(k.faltas)} icone={AlertTriangle} bom={difFaltas === null ? null : difFaltas <= 0}
          delta={difFaltas === null ? "sem comparação" : `${difFaltas > 0 ? "+" : ""}${difFaltas} vs ${ant}`} />
        <Kpi rotulo="Estudo nesta semana" valor={`${num(k.estudo_semana)}h`} icone={Flame} bom={k.estudo_variacao === null ? null : k.estudo_variacao >= 0}
          delta={k.estudo_variacao === null ? "Pomodoro + manual" : `${k.estudo_variacao >= 0 ? "+" : ""}${k.estudo_variacao}% em 6 semanas`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-slate-800 text-sm">Horas de estudo por semana</h3>
            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full">Pomodoro + manual</span>
          </div>
          <div className="h-40 -ml-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={estudo} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gEst" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#eef2ff" />
                <XAxis dataKey="s" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} width={34} />
                <Tooltip contentStyle={dica} formatter={(v: number) => [`${num(v)} h`, "Estudo"]} />
                <Area isAnimationActive={false} type="monotone" dataKey="h" stroke="#4f46e5" strokeWidth={2.5} fill="url(#gEst)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-800 text-sm">Média por disciplina</h3>
            <Botao tamanho="sm" variante="secundario" onClick={() => setNotas(true)}><Plus size={12} /> Registrar nota</Botao>
          </div>
          <div className="space-y-3">
            {d.disciplinas.map((x) => {
              const dif = x.media !== null && x.media_ant !== null ? x.media - x.media_ant : null;
              return (
                <div key={x.turma_id}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">{x.nome}</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {num(x.media)}{" "}
                      {dif !== null && <span className={cx("text-[11px]", dif >= 0 ? "text-emerald-700" : "text-rose-700")}>{dif >= 0 ? "▲" : "▼"} {num(Math.abs(dif))}</span>}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 relative overflow-hidden">
                    {x.media_ant !== null && <div className="absolute inset-y-0 left-0 bg-slate-300 rounded-full" style={{ width: `${x.media_ant * 10}%` }} />}
                    {x.media !== null && <div className={cx("absolute inset-y-0 left-0 rounded-full opacity-90", x.media >= 7 ? "bg-indigo-500" : "bg-amber-500")} style={{ width: `${x.media * 10}%` }} />}
                  </div>
                  {x.nota_necessaria !== null && (
                    <p className="text-[11px] text-slate-600 mt-1">
                      {x.nota_necessaria <= 0.1 ? `Média ${num(d.media_minima)} garantida` : x.nota_necessaria > 10 ? `Não dá mais para fechar ${num(d.media_minima)} só com as provas que faltam` : `Precisa de ${num(x.nota_necessaria)} nas avaliações que faltam para fechar ${num(d.media_minima)}`}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-600 mt-3">Barra cinza = {ant} · colorida = {d.periodo.codigo} · amarelo = abaixo de 7,0</p>
        </Card>
      </div>
      <RegistrarNotas aberta={notas} aoFechar={() => setNotas(false)} aoSalvar={aoMudar} />
    </div>
  );
}

type Avaliacao = { id: number; turma_id: number; disciplina: string; sigla: string; titulo: string; tipo: string; data: string | null; peso: number; nota: number | null };

function RegistrarNotas({ aberta, aoFechar, aoSalvar }: { aberta: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const { dados, carregando, recarregar } = useDados<Avaliacao[]>(aberta ? "/notas" : null);
  const [valores, setValores] = useState<Record<number, string>>({});
  useEffect(() => {
    if (dados) setValores(Object.fromEntries(dados.map((a) => [a.id, a.nota === null ? "" : String(a.nota).replace(".", ",")])));
  }, [dados]);
  const salvar = async (a: Avaliacao) => {
    const texto = (valores[a.id] ?? "").trim();
    try {
      if (!texto) await api.del(`/notas/${a.id}`);
      else await api.put(`/notas/${a.id}`, { valor: Number(texto.replace(",", ".")) });
      toast.success(texto ? `Nota de ${a.titulo} (${a.sigla}) salva.` : `Nota de ${a.titulo} apagada.`);
      recarregar();
      aoSalvar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };
  const porDisciplina = useMemo(() => {
    const m = new Map<string, Avaliacao[]>();
    for (const a of dados ?? []) m.set(a.disciplina, [...(m.get(a.disciplina) ?? []), a]);
    return [...m.entries()];
  }, [dados]);
  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Registrar notas">
      <p className="text-xs text-slate-600 mb-3">As avaliações são publicadas pelo professor ou pelo representante. Você registra só a sua nota, que ninguém mais vê.</p>
      {carregando && !dados && <Carregando />}
      {dados?.length === 0 && <Vazio titulo="Nenhuma avaliação publicada ainda" />}
      <div className="space-y-4">
        {porDisciplina.map(([disc, lista]) => (
          <div key={disc}>
            <p className="text-xs font-bold text-slate-800 mb-1.5">{disc}</p>
            <div className="space-y-1.5">
              {lista.map((a) => (
                <form key={a.id} onSubmit={(e) => { e.preventDefault(); salvar(a); }} className="flex items-center gap-2">
                  <span className="flex-1 text-sm text-slate-700">{a.titulo} <span className="text-xs text-slate-600">· peso {num(a.peso, 0)}{a.data ? ` · ${diaMes(a.data)}` : ""}</span></span>
                  <input aria-label={`Nota de ${a.titulo}`} inputMode="decimal" value={valores[a.id] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [a.id]: e.target.value }))}
                    placeholder="–" className="w-16 text-center text-sm bg-slate-50 rounded-lg px-2 py-1.5 border border-slate-300 focus:border-indigo-500 outline-none" />
                  <Botao type="submit" tamanho="sm" variante="secundario">Salvar</Botao>
                </form>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Janela>
  );
}

// ─── Frequência ───────────────────────────────────────────────────────────────

function Frequencia({ d, aoMudar }: { d: DadosDashboard; aoMudar: () => void }) {
  const [ver, setVer] = useState<"ambos" | "ant" | "atual">("ambos");
  const [registrar, setRegistrar] = useState(false);
  const faltas = useDados<{ id: number; turma_id: number; disciplina: string; sigla: string; data: string; quantidade: number }[]>("/faltas");
  const ant = d.periodo_anterior?.codigo ?? "anterior";
  const mostrarAnt = ver !== "atual" && !!d.periodo_anterior;
  const mostrarAtual = ver !== "ant";
  const dados = d.faltas_semanas.filter((s) => s.semana <= d.periodo.semanas);
  const critica = [...d.disciplinas].sort((a, b) => b.faltas / b.limite_faltas - a.faltas / a.limite_faltas)[0];

  const apagar = async (id: number) => {
    try {
      await api.del(`/faltas/${id}`);
      faltas.recarregar();
      aoMudar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        {([["ambos", "Comparar"], ["ant", ant], ["atual", d.periodo.codigo]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setVer(k)} className={cx("text-xs font-bold px-3 py-1.5 rounded-full border", ver === k ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 border-slate-300")}>{l}</button>
        ))}
        <Botao tamanho="sm" className="ml-auto" onClick={() => setRegistrar(true)}><Plus size={12} /> Registrar falta</Botao>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="font-bold text-slate-800 text-sm">Faltas acumuladas por semana</h3>
          <p className="text-xs text-slate-600 mb-2">Linha tracejada = projeção até a semana {d.periodo.semanas}, no ritmo atual</p>
          <div className="h-48 -ml-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dados} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eef2ff" />
                <XAxis dataKey="semana" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} width={34} allowDecimals={false} />
                <Tooltip contentStyle={dica} labelFormatter={(l) => `Semana ${l}`} />
                <ReferenceLine x={d.periodo.semana} stroke="#a5b4fc" strokeDasharray="2 3" label={{ value: "hoje", fontSize: 11, fill: "#4338ca", position: "top" }} />
                {mostrarAnt && <Line isAnimationActive={false} type="monotone" dataKey="anterior" name={ant} stroke="#94a3b8" strokeWidth={2.5} dot={false} />}
                {mostrarAtual && <Line isAnimationActive={false} type="monotone" dataKey="atual" name={d.periodo.codigo} stroke="#4f46e5" strokeWidth={2.5} dot={false} connectNulls={false} />}
                {mostrarAtual && <Line isAnimationActive={false} type="monotone" dataKey="projecao" name="Projeção" stroke="#4f46e5" strokeWidth={2} strokeDasharray="4 4" dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3 text-center">
            <div className="bg-slate-50 rounded-xl py-2"><p className="text-[11px] text-slate-600">{ant} no total</p><p className="font-extrabold text-slate-800">{d.kpis.faltas_ant_total ?? "–"}</p></div>
            <div className="bg-indigo-50 rounded-xl py-2"><p className="text-[11px] text-indigo-800">{d.periodo.codigo} hoje</p><p className="font-extrabold text-indigo-800">{d.kpis.faltas}</p></div>
            <div className="bg-amber-50 rounded-xl py-2"><p className="text-[11px] text-amber-800">Projeção</p><p className="font-extrabold text-amber-800">~{d.kpis.projecao_faltas}</p></div>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-bold text-slate-800 text-sm mb-1">Faltas por dia da semana</h3>
          <div className="h-44 -ml-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.faltas_dias.map((x) => ({ ...x, d: x.nome.slice(0, 3).replace(/^./, (c) => c.toUpperCase()) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={3}>
                <CartesianGrid vertical={false} stroke="#eef2ff" />
                <XAxis dataKey="d" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} width={34} allowDecimals={false} />
                <Tooltip contentStyle={dica} cursor={{ fill: "#f5f3ff" }} />
                {mostrarAnt && <Bar isAnimationActive={false} dataKey="anterior" name={ant} fill="#cbd5e1" radius={[4, 4, 0, 0]} />}
                {mostrarAtual && (
                  <Bar isAnimationActive={false} dataKey="atual" name={d.periodo.codigo} radius={[4, 4, 0, 0]}>
                    {d.faltas_dias.map((x) => <Cell key={x.dia} fill={x.atual >= 4 ? "#e11d48" : "#6366f1"} />)}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="font-bold text-slate-800 text-sm mb-3">Limite de faltas por disciplina</h3>
          <div className="space-y-3">
            {d.disciplinas.map((x) => {
              const perto = x.faltas >= x.limite_faltas * 0.6;
              return (
                <div key={x.turma_id}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">{x.nome}</span>
                    <span className="tabular-nums text-slate-600"><b className={perto ? "text-rose-700" : "text-slate-900"}>{x.faltas}</b> / {x.limite_faltas}<span> · antes {x.faltas_ant}</span></span>
                  </div>
                  <Barra valor={x.faltas} max={x.limite_faltas} cor={perto ? "bg-rose-500" : x.faltas >= x.limite_faltas * 0.4 ? "bg-amber-400" : "bg-emerald-500"} />
                </div>
              );
            })}
          </div>
          {critica && critica.faltas > 0 && (
            <div className="mt-4 flex gap-2 bg-rose-50 border border-rose-200 rounded-xl p-3">
              <AlertTriangle size={15} className="text-rose-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-rose-900 leading-snug">{critica.nome} tem só <b>{Math.max(0, critica.limite_faltas - critica.faltas)} faltas</b> restantes até o limite.</p>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="font-bold text-slate-800 text-sm mb-2">Faltas registradas</h3>
          {faltas.dados?.length === 0 && <Vazio titulo="Nenhuma falta registrada" />}
          <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {faltas.dados?.map((f) => (
              <li key={f.id} className="py-2 flex items-center gap-2 text-sm">
                <span className="w-12 text-xs font-bold text-slate-600 tabular-nums">{diaMes(f.data)}</span>
                <span className="flex-1 text-slate-800">{f.disciplina}</span>
                <span className="text-xs text-slate-600">{f.quantidade} aula{f.quantidade > 1 ? "s" : ""}</span>
                <button onClick={() => apagar(f.id)} aria-label="Apagar falta" className="p-1.5 text-slate-500 hover:text-rose-600"><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <RegistrarFalta aberta={registrar} aoFechar={() => setRegistrar(false)} disciplinas={d.disciplinas} aoSalvar={() => { faltas.recarregar(); aoMudar(); }} />
    </div>
  );
}

function RegistrarFalta({ aberta, aoFechar, disciplinas, aoSalvar }: { aberta: boolean; aoFechar: () => void; disciplinas: Disciplina[]; aoSalvar: () => void }) {
  const [turma, setTurma] = useState(String(disciplinas[0]?.turma_id ?? ""));
  const [data, setData] = useState(hojeISO());
  const [quantidade, setQuantidade] = useState("2");
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/faltas", { turma_id: Number(turma), data, quantidade: Number(quantidade) });
      toast.success("Falta registrada. O risco da disciplina foi recalculado.");
      aoSalvar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Registrar falta">
      <form onSubmit={salvar} className="space-y-3">
        <Selecao rotulo="Disciplina" value={turma} onChange={(e) => setTurma(e.target.value)} opcoes={disciplinas.map((x) => ({ valor: x.turma_id, texto: x.nome }))} />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Dia" type="date" value={data} max={hojeISO()} onChange={(e) => setData(e.target.value)} required />
          <Selecao rotulo="Aulas perdidas" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} opcoes={[1, 2, 3, 4].map((n) => ({ valor: n, texto: String(n) }))} />
        </div>
        <Botao type="submit" className="w-full" carregando={salvando}>Registrar</Botao>
      </form>
    </Janela>
  );
}

// ─── Risco (modelo preditivo) ─────────────────────────────────────────────────

const valorMetrica = (m: any): number | null => (typeof m === "number" ? m : typeof m?.media === "number" ? m.media : null);
const corBarra = { baixo: "bg-emerald-500", medio: "bg-amber-500", alto: "bg-rose-600" };

function Fatores({ r }: { r: ResultadoRisco }) {
  const relevantes = r.fatores.filter((f) => Math.abs(f.contribuicao) >= 0.05);
  const maior = Math.max(...relevantes.map((f) => Math.abs(f.contribuicao)), 0.01);
  if (!relevantes.length) return <p className="text-xs text-slate-600">Nenhum fator se destaca: você está perto da média da base de treino.</p>;
  return (
    <ul className="space-y-1.5">
      {relevantes.map((f) => (
        <li key={f.variavel} className="flex items-center gap-2 text-xs">
          {f.contribuicao > 0 ? <ArrowUpRight size={13} className="text-rose-600 flex-shrink-0" /> : <ArrowDownRight size={13} className="text-emerald-600 flex-shrink-0" />}
          <span className="w-40 text-slate-700">{f.rotulo}</span>
          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className={cx("h-full rounded-full", f.contribuicao > 0 ? "bg-rose-400" : "bg-emerald-400")} style={{ width: `${(Math.abs(f.contribuicao) / maior) * 100}%` }} />
          </div>
          <span className={cx("w-20 text-right font-semibold", f.contribuicao > 0 ? "text-rose-700" : "text-emerald-700")}>{f.contribuicao > 0 ? "aumenta" : "reduz"}</span>
        </li>
      ))}
    </ul>
  );
}

function Risco({ estado, d }: { estado: ReturnType<typeof useDados<DadosRisco>>; d: DadosDashboard }) {
  const { dados, erro, carregando, recarregar } = estado;
  const [alvo, setAlvo] = useState<number | null>(null);
  const itens = dados?.itens ?? [];
  const atual = itens.find((i) => i.turma_id === alvo) ?? [...itens].sort((a, b) => b.probabilidade - a.probabilidade)[0];

  if (carregando && !dados) return <Carregando texto="Rodando o modelo…" />;
  if (erro) return <ErroCaixa erro={erro} tentar={recarregar} />;
  if (!dados?.disponivel) return <Card><Vazio titulo="Modelo ainda não gerado" texto="Rode o notebook em ml/ para exportar o modelo." /></Card>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {itens.map((i) => {
          const disc = d.disciplinas.find((x) => x.turma_id === i.turma_id);
          return (
            <button key={i.turma_id} onClick={() => setAlvo(i.turma_id)}
              className={cx("text-left bg-white rounded-2xl border shadow-sm p-3.5 transition-colors", atual?.turma_id === i.turma_id ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200 hover:border-indigo-300")}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold text-sm text-slate-800 leading-tight">{i.disciplina}</p>
                <Selo cor={corNivel[i.nivel]}>{rotuloNivel[i.nivel]}</Selo>
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">{pct(i.probabilidade)}</p>
              <p className="text-xs text-slate-600">chance estimada de reprovar</p>
              <div className="mt-2"><Barra valor={i.probabilidade * 100} cor={corBarra[i.nivel]} /></div>
              <p className="text-[11px] text-slate-600 mt-2">
                {i.entrada.faltas}/{i.limite_faltas} faltas · {num(i.entrada.horasEstudoSemana)} h/sem{i.entrada.notaP1 !== null ? ` · P1 ${num(i.entrada.notaP1)}` : " · sem P1"}
                {disc?.nota_necessaria !== null && disc?.nota_necessaria !== undefined && disc.nota_necessaria <= 10 && disc.nota_necessaria > 0.1 ? ` · precisa de ${num(disc.nota_necessaria)}` : ""}
              </p>
            </button>
          );
        })}
      </div>

      {atual && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4">
            <h3 className="font-bold text-slate-800 text-sm">O que mais pesa em {atual.disciplina}</h3>
            <p className="text-xs text-slate-600 mb-3">Comparado com um estudante médio da base de treino. Modelo {atual.modelo === "B" ? "B (com a nota da P1)" : "A (antes da P1)"}.</p>
            <Fatores r={atual} />
          </Card>
          <Simulador item={atual} />
        </div>
      )}

      <SobreModelo />
    </div>
  );
}

function Simulador({ item }: { item: ItemRisco }) {
  const [faltas, setFaltas] = useState(item.entrada.faltas);
  const [horas, setHoras] = useState(item.entrada.horasEstudoSemana);
  const [p1, setP1] = useState<number | null>(item.entrada.notaP1);
  useEffect(() => {
    setFaltas(item.entrada.faltas);
    setHoras(Math.round(item.entrada.horasEstudoSemana * 2) / 2);
    setP1(item.entrada.notaP1);
  }, [item]);
  const simulado = preverRisco({ faltas, horasEstudoSemana: horas, reprovacoesAnteriores: item.entrada.reprovacoesAnteriores, notaP1: p1 });
  const usaHoras = (MODELO.variantes[simulado.modelo]?.variaveis ?? []).includes("horasEstudoSemana");
  const diferenca = simulado.probabilidade - item.probabilidade;

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-xl bg-violet-100 flex items-center justify-center"><Brain size={16} className="text-violet-700" /></div>
        <div>
          <h3 className="font-bold text-slate-800 text-sm leading-tight">E se eu…?</h3>
          <p className="text-xs text-slate-600">Mude os valores e veja o risco na hora. Nada é salvo.</p>
        </div>
      </div>
      <div className="space-y-3">
        <Deslizante rotulo="Faltas na disciplina" valor={faltas} min={0} max={Math.max(16, item.limite_faltas + 4)} passo={1} aoMudar={setFaltas} formato={(v) => `${v}`} />
        <Deslizante rotulo="Horas de estudo por semana" valor={horas} min={0} max={12} passo={0.5} aoMudar={setHoras} formato={(v) => `${num(v)} h`}
          dica={usaHoras ? undefined : "Depois da P1, o modelo não usa as horas de estudo: a nota explica muito mais."} />
        <div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={p1 !== null} onChange={(e) => setP1(e.target.checked ? item.entrada.notaP1 ?? 6 : null)} className="accent-indigo-600" />
            Já tenho a nota da P1
          </label>
          {p1 !== null && <Deslizante rotulo="Nota da P1" valor={p1} min={0} max={10} passo={0.1} aoMudar={setP1} formato={(v) => num(v)} />}
        </div>
      </div>
      <div className={cx("mt-4 rounded-xl p-3 flex items-center gap-3", simulado.nivel === "alto" ? "bg-rose-50" : simulado.nivel === "medio" ? "bg-amber-50" : "bg-emerald-50")}>
        <p className="text-3xl font-extrabold tabular-nums text-slate-900">{pct(simulado.probabilidade)}</p>
        <div className="text-xs text-slate-700">
          <Selo cor={corNivel[simulado.nivel]}>{rotuloNivel[simulado.nivel]}</Selo>
          <p className="mt-1">{Math.abs(diferenca) < 0.005 ? "Igual ao seu risco atual." : `${diferenca > 0 ? "+" : "−"}${Math.round(Math.abs(diferenca) * 100)} pontos em relação ao atual (${pct(item.probabilidade)}).`}</p>
        </div>
      </div>
    </Card>
  );
}

function Deslizante({ rotulo, valor, min, max, passo, aoMudar, formato, dica: textoDica }: {
  rotulo: string; valor: number; min: number; max: number; passo: number; aoMudar: (v: number) => void; formato: (v: number) => string; dica?: string;
}) {
  return (
    <label className="block mt-2">
      <span className="flex justify-between text-xs font-semibold text-slate-700 mb-1"><span>{rotulo}</span><span className="tabular-nums text-indigo-800">{formato(valor)}</span></span>
      <input type="range" min={min} max={max} step={passo} value={valor} onChange={(e) => aoMudar(Number(e.target.value))} className="w-full accent-indigo-600" />
      {textoDica && <span className="block text-[11px] text-slate-600">{textoDica}</span>}
    </label>
  );
}

function SobreModelo() {
  const [aberto, setAberto] = useState(false);
  const m: any = MODELO;
  const linhas = (["A", "B"] as const).map((v) => ({
    v, variaveis: (m.variantes?.[v]?.variaveis ?? []).map((x: string) => m.variaveis?.find((y: any) => y.nome === x)?.rotulo ?? x).join(", "),
    auc: valorMetrica(m.metricas?.[v]?.roc_auc), recall: valorMetrica(m.metricas?.[v]?.recall), precisao: valorMetrica(m.metricas?.[v]?.precision),
    limiares: m.variantes?.[v] ? `médio ≥ ${pct(m.variantes[v].limiar_medio)} · alto ≥ ${pct(m.variantes[v].limiar_alto)}` : "",
  }));
  return (
    <Card className="p-4">
      <button onClick={() => setAberto((a) => !a)} className="w-full flex items-center gap-2 text-left" aria-expanded={aberto}>
        <Info size={16} className="text-indigo-600" />
        <span className="flex-1 font-bold text-slate-800 text-sm">Como este risco é calculado</span>
        <span className="text-xs font-semibold text-indigo-700">{aberto ? "Fechar" : "Ver detalhes"}</span>
      </button>
      {aberto && (
        <div className="mt-3 space-y-3 text-sm text-slate-700">
          <p>{m.algoritmo}, treinada em Python com {m.base_treino}. A cada mudança nas suas faltas, notas ou horas de estudo, a API recalcula o risco e guarda a predição no banco.</p>
          {m.alvo && <p><b>O que o modelo prevê:</b> {m.alvo}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="text-left text-slate-600"><th className="py-1 pr-2">Modelo</th><th className="pr-2">Usa</th><th className="pr-2">ROC-AUC</th><th className="pr-2">Recall</th><th className="pr-2">Precisão</th><th>Faixas</th></tr></thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.v} className="border-t border-slate-100 align-top">
                    <td className="py-1.5 pr-2 font-bold">{l.v}</td><td className="pr-2">{l.variaveis}</td><td className="pr-2 tabular-nums">{num(l.auc, 2)}</td>
                    <td className="pr-2 tabular-nums">{pct(l.recall)}</td><td className="pr-2 tabular-nums">{pct(l.precisao)}</td><td>{l.limiares}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-600">Métricas em validação cruzada estratificada de 5 partes, agrupada por estudante. O modelo B entra quando você registra a nota da P1.</p>
          <p className="flex gap-2 text-xs text-slate-700 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
            <ShieldCheck size={14} className="text-emerald-700 flex-shrink-0 mt-0.5" />
            É uma estimativa para você se organizar, não uma decisão. Só você vê o seu risco; o professor vê apenas totais da turma, e só em turmas com 5 ou mais estudantes.
          </p>
        </div>
      )}
    </Card>
  );
}

// ─── Slides & resumos ─────────────────────────────────────────────────────────

type Trecho = { numero: number; titulo: string; texto: string; ponto_prova: boolean; pergunta: string | null; resposta: string | null };
type Material = { id: number; turma_id: number; disciplina: string; sigla: string; titulo: string; publicado_em: string; professor: string | null; novo: boolean; trechos: Trecho[] };
type Gerado = { titulo: string; meta: string; itens: { texto: string; cite: string; q?: string; a?: string }[] };
type Formato = "resumo" | "prova" | "cards";

function baixar(nome: string, conteudo: string, mime = "text/plain") {
  const blob = new Blob(["\ufeff" + conteudo], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const csv = (linhas: string[][]) => linhas.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n");
type OpcaoExportar = { rotulo: string; ext: string; mime?: string; montar: () => string };

function Exportar({ nome, opcoes, compacto = false }: { nome: string; opcoes: OpcaoExportar[]; compacto?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [ok, setOk] = useState(false);
  const ir = (o: OpcaoExportar) => {
    baixar(`${slug(nome)}.${o.ext}`, o.montar(), o.mime);
    setOk(true);
    setAberto(false);
    setTimeout(() => setOk(false), 2000);
  };
  return (
    <div className="relative inline-block">
      <button onClick={() => setAberto((a) => !a)} aria-label="Exportar"
        className={cx("flex items-center gap-1 font-bold rounded-full border", ok ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-white border-slate-300 text-indigo-700 hover:bg-indigo-50", compacto ? "p-1.5" : "text-xs px-3 py-1.5")}>
        {ok ? <Check size={12} /> : <Download size={12} />}{!compacto && (ok ? "Baixado" : "Exportar")}
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setAberto(false)} />
          <div className="absolute right-0 top-full mt-1.5 z-20 w-48 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            {opcoes.map((o) => (
              <button key={o.ext + o.rotulo} onClick={() => ir(o)} className="w-full flex items-center justify-between px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-indigo-50 border-b last:border-0 border-slate-100">
                {o.rotulo}<span className="text-[11px] font-bold text-slate-500 uppercase">.{o.ext}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const materialMd = (m: Material) =>
  `# ${m.titulo}\nProf. ${m.professor ?? ""} · ${m.disciplina}\n\n` +
  m.trechos.map((t) => `## Slide ${t.numero} — ${t.titulo}\n${t.texto}\n${t.ponto_prova ? "\n> ⭐ Ponto de prova\n" : ""}${t.pergunta ? `\n**P:** ${t.pergunta}\n**R:** ${t.resposta}\n` : ""}`).join("\n");

function Destaque({ texto, termos }: { texto: string; termos: string[] }) {
  if (!termos.length) return <>{texto}</>;
  const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const base = semAcento(texto);
  const marcas: [number, number][] = [];
  for (const t of termos) {
    let i = base.indexOf(t);
    while (i >= 0) { marcas.push([i, i + t.length]); i = base.indexOf(t, i + t.length); }
  }
  marcas.sort((a, b) => a[0] - b[0]);
  const partes: React.ReactNode[] = [];
  let pos = 0;
  for (const [ini, fim] of marcas) {
    if (ini < pos) continue;
    partes.push(texto.slice(pos, ini), <mark key={ini} className="bg-amber-200 text-slate-900 rounded px-0.5">{texto.slice(ini, fim)}</mark>);
    pos = fim;
  }
  partes.push(texto.slice(pos));
  return <>{partes}</>;
}

function Slides() {
  const { dados, erro, carregando, recarregar } = useDados<Material[]>("/materiais");
  const disciplinas = useMemo(() => [...new Map((dados ?? []).map((m) => [m.turma_id, m.sigla])).entries()], [dados]);
  const [turma, setTurma] = useState<number | null>(null);
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [formato, setFormato] = useState<Formato>("resumo");
  const [gerando, setGerando] = useState(false);
  const [gerado, setGerado] = useState<Gerado | null>(null);
  const [busca, setBusca] = useState("");
  const [resultado, setResultado] = useState<{ termos: string[]; resultados: (Trecho & { aula: string; citacao: string })[] } | null>(null);

  useEffect(() => {
    if (dados && turma === null && dados.length) {
      setTurma(dados[0].turma_id);
      setSelecionados(dados.filter((m) => m.turma_id === dados[0].turma_id).map((m) => m.id));
    }
  }, [dados, turma]);
  useEffect(() => {
    if (!busca.trim()) return setResultado(null);
    const id = setTimeout(() => api.get(`/materiais/busca?q=${encodeURIComponent(busca)}`).then(setResultado).catch(() => {}), 250);
    return () => clearTimeout(id);
  }, [busca]);

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  if (!dados.length) return <Card><Vazio titulo="Nenhum material publicado" texto="Quando os professores publicarem os slides das suas turmas, eles aparecem aqui prontos para pesquisar e resumir." icone={FileStack} /></Card>;

  const daTurma = dados.filter((m) => m.turma_id === turma);
  const escolherTurma = (t: number) => { setTurma(t); setSelecionados(dados.filter((m) => m.turma_id === t).map((m) => m.id)); setGerado(null); };
  const alternar = (id: number) => setSelecionados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const gerar = async () => {
    setGerando(true);
    setGerado(null);
    try {
      setGerado(await api.post<Gerado>("/materiais/gerar", { materiais: selecionados, formato }));
    } catch (e) {
      toast.error(mensagemDeErro(e));
    } finally {
      setGerando(false);
    }
  };
  const siglaAtual = disciplinas.find(([t]) => t === turma)?.[1] ?? "";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <div className="space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 flex items-center justify-center"><FileStack size={16} className="text-indigo-700" /></div>
            <div className="flex-1">
              <h3 className="font-bold text-slate-800 text-sm leading-tight">Slides dos professores</h3>
              <p className="text-xs text-slate-600">{dados.length} arquivos publicados nas suas turmas</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {disciplinas.map(([t, sigla]) => (
              <button key={t} onClick={() => escolherTurma(t)} className={cx("text-xs font-semibold px-3 py-1.5 rounded-full border", turma === t ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 border-slate-300")}>{sigla}</button>
            ))}
          </div>
          <div className="space-y-2">
            {daTurma.map((m) => {
              const marcado = selecionados.includes(m.id);
              return (
                <div key={m.id} className={cx("flex items-center gap-2 rounded-xl border p-2.5", marcado ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-white")}>
                  <button onClick={() => alternar(m.id)} className="flex-1 min-w-0 flex items-center gap-3 text-left" aria-pressed={marcado}>
                    <span className={cx("w-4 h-4 rounded flex-shrink-0 border flex items-center justify-center", marcado ? "bg-indigo-600 border-indigo-600" : "border-slate-400")}>{marcado && <CheckCircle2 size={11} className="text-white" />}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-xs font-bold text-slate-800 truncate">{m.titulo}</span>
                      <span className="block text-[11px] text-slate-600 truncate">Prof. {m.professor} · {m.trechos.length} slides-chave</span>
                    </span>
                    {m.novo && <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">Novo</span>}
                  </button>
                  <Exportar compacto nome={m.titulo} opcoes={[
                    { rotulo: "Markdown", ext: "md", montar: () => materialMd(m) },
                    { rotulo: "Texto simples", ext: "txt", montar: () => materialMd(m).replace(/^#+ /gm, "").replace(/\*\*/g, "").replace(/^> /gm, "") },
                    ...(m.trechos.some((t) => t.pergunta) ? [{ rotulo: "Flashcards (Anki)", ext: "csv", mime: "text/csv", montar: () => csv(m.trechos.filter((t) => t.pergunta).map((t) => [t.pergunta!, t.resposta!, `${m.titulo.split(" · ")[0]} slide ${t.numero}`])) }] : []),
                  ]} />
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-violet-100 flex items-center justify-center"><Brain size={16} className="text-violet-700" /></div>
            <div>
              <h3 className="font-bold text-slate-800 text-sm leading-tight">Gerar a partir dos slides</h3>
              <p className="text-xs text-slate-600">{selecionados.length ? `${selecionados.length} arquivo(s) selecionado(s)` : "Selecione ao menos um arquivo"}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([["resumo", "Resumo", FileText], ["prova", "Pontos de prova", Target], ["cards", "Flashcards", Layers]] as const).map(([k, l, I]) => (
              <button key={k} onClick={() => setFormato(k)} className={cx("flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-bold", formato === k ? "bg-violet-50 border-violet-400 text-violet-800" : "bg-white border-slate-300 text-slate-600")}>
                <I size={16} />{l}
              </button>
            ))}
          </div>
          <Botao className="w-full bg-gradient-to-r from-indigo-600 to-violet-600" onClick={gerar} carregando={gerando} disabled={!selecionados.length}>
            <Sparkles size={14} /> Gerar agora
          </Botao>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="p-4">
          <div className="flex items-center gap-2 bg-slate-100 rounded-full px-3 py-2">
            <Search size={14} className="text-slate-500" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar em todos os slides… (ex.: deadlock)" aria-label="Pesquisar nos slides"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-500" />
          </div>
          {resultado && (
            <div className="mt-3 space-y-2.5">
              {resultado.resultados.length === 0 && <p className="text-sm text-slate-600 text-center py-2">Nada encontrado nos slides.</p>}
              {resultado.resultados.map((r, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-bold text-slate-800"><Destaque texto={r.titulo} termos={resultado.termos} /></p>
                  <p className="text-sm text-slate-700 leading-relaxed mt-0.5"><Destaque texto={r.texto} termos={resultado.termos} /></p>
                  <p className="text-[11px] font-semibold text-indigo-700 mt-1.5 flex items-center gap-1"><BookMarked size={11} />{r.citacao}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {gerado && (
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="font-bold text-indigo-800 text-sm">{gerado.titulo}</h4>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">{gerado.meta}</span>
                <Exportar nome={`${gerado.titulo}-${siglaAtual}`} opcoes={[
                  { rotulo: "Markdown", ext: "md", montar: () => `# ${gerado.titulo} — ${siglaAtual}\n_${gerado.meta}_\n\n` + gerado.itens.map((it, i) => `${i + 1}. ${it.texto}\n   _Fonte: ${it.cite}_`).join("\n\n") },
                  { rotulo: "Texto simples", ext: "txt", montar: () => `${gerado.titulo}\n${gerado.meta}\n\n` + gerado.itens.map((it, i) => `${i + 1}. ${it.texto}\n   Fonte: ${it.cite}`).join("\n\n") },
                  ...(gerado.itens.some((i) => i.q) ? [{ rotulo: "Flashcards (Anki)", ext: "csv", mime: "text/csv", montar: () => csv(gerado.itens.filter((i) => i.q).map((i) => [i.q!, i.a!, i.cite])) }] : []),
                ]} />
              </div>
            </div>
            {gerado.itens.length === 0 && <p className="text-sm text-slate-600">Esses slides não têm itens desse tipo. Tente outro formato.</p>}
            <ol className="space-y-3">
              {gerado.itens.map((it, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                  <div>
                    <p className="text-sm leading-relaxed text-slate-800">{it.texto}</p>
                    <p className="text-[11px] font-semibold text-indigo-700 mt-0.5 flex items-center gap-1"><BookMarked size={10} />{it.cite}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-[11px] text-slate-600 mt-3">Montado com os trechos que o professor marcou em cada slide, sempre com a fonte.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

// ─── Pergunte ─────────────────────────────────────────────────────────────────

function Pergunte({ nome }: { nome: string }) {
  const inicial = useMemo<Mensagem[]>(() => [{ autor: "bot", texto: `Olá, ${nome.split(" ")[0]}! Pergunte sobre suas faltas, notas, risco ou um tema das aulas.` }], [nome]);
  return (
    <div className="max-w-3xl">
      <Conversa canal="dashboard" inicial={inicial} altura="h-80"
        sugestoes={["Quantas faltas eu tenho?", "Estou em risco?", "Minhas notas", "O que é deadlock?", "Quando é a prova de cálculo?"]} />
    </div>
  );
}
