// Início do estudante: aulas de hoje, próximas tarefas, alerta de risco e atalhos.
import { Link } from "react-router";
import { AlertTriangle, BarChart3, BookOpen, Calendar, ChevronRight, GraduationCap, MessageSquare, Star, Timer } from "lucide-react";
import type { Eu } from "@/lib/api";
import { dataHora, prazoRelativo, primeiroNome } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Card, Carregando, cx, ErroCaixa, Secao, Vazio } from "../ui";

type DadosInicio = {
  aulas: { disciplina: string; sigla: string; turma: string; inicio: string; fim: string; sala: string; professor: string | null; turno: string }[];
  tarefas: { id: number; titulo: string; disciplina: string; prazo: string | null; prioridade: "alta" | "media" | "baixa" }[];
  contagens: { tarefas: number; compromissos: number; alertas: number };
  destaque: { titulo: string; inicio: string; local: string | null } | null;
};

export default function Inicio({ eu }: { eu: Eu }) {
  const { dados, erro, carregando, recarregar } = useDados<DadosInicio>("/inicio");
  const risco = useDados<{ disponivel: boolean; itens: { sigla: string; disciplina: string; nivel: string; probabilidade: number }[] }>("/risco");

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;

  const atencao = (risco.dados?.itens ?? []).filter((i) => i.nivel !== "baixo").sort((a, b) => b.probabilidade - a.probabilidade);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-slate-600 text-sm">Bem-vindo de volta,</p>
        <h2 className="text-slate-900 font-bold text-xl">{primeiroNome(eu.nome)} 👋</h2>
      </div>

      <div className="grid grid-cols-3 gap-2 md:gap-4">
        {[
          { rotulo: "Tarefas pendentes", valor: dados.contagens.tarefas, fundo: "bg-indigo-50", texto: "text-indigo-700", rota: "/tarefas" },
          { rotulo: "Compromissos hoje", valor: dados.contagens.compromissos, fundo: "bg-amber-50", texto: "text-amber-700", rota: "/agenda" },
          { rotulo: "Alertas", valor: dados.contagens.alertas, fundo: "bg-rose-50", texto: "text-rose-700", rota: "/alertas" },
        ].map((s) => (
          <Link key={s.rotulo} to={s.rota} className={cx(s.fundo, "rounded-2xl p-3 md:p-4 text-center hover:brightness-95 transition")}>
            <p className={cx("font-bold text-2xl md:text-3xl", s.texto)}>{s.valor}</p>
            <p className="text-slate-700 text-[11px] md:text-xs mt-0.5 font-medium">{s.rotulo}</p>
          </Link>
        ))}
      </div>

      {atencao.length > 0 && (
        <Link to="/dashboard" className="flex gap-3 items-center rounded-2xl border border-amber-300 bg-amber-50 p-3.5 hover:bg-amber-100 transition-colors">
          <AlertTriangle size={20} className="text-amber-700 flex-shrink-0" />
          <div className="flex-1 text-sm text-amber-900">
            <p className="font-bold">Atenção em {atencao.map((a) => a.sigla).join(", ")}</p>
            <p className="text-xs mt-0.5">Pela estimativa do modelo, a chance de reprovação em {atencao[0].disciplina} está em torno de {Math.round(atencao[0].probabilidade * 100)}%. É um alerta, não uma certeza: veja no Dashboard o que mais pesa.</p>
          </div>
          <ChevronRight size={18} className="text-amber-700" />
        </Link>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Secao titulo="Aulas de hoje" acao={dados.aulas[0] && <span className="text-[11px] text-indigo-800 font-semibold bg-indigo-100 px-2 py-0.5 rounded-full capitalize">{dados.aulas[0].turno}</span>}>
          {dados.aulas.length === 0 ? (
            <Card><Vazio titulo="Sem aulas hoje" texto="Aproveite para adiantar as tarefas ou revisar com os resumos do Dashboard." icone={BookOpen} /></Card>
          ) : (
            <div className="space-y-2">
              {dados.aulas.map((a) => (
                <Card key={a.disciplina + a.inicio} className="p-3 flex gap-3 items-center">
                  <div className="bg-indigo-600 rounded-xl w-10 h-10 flex items-center justify-center flex-shrink-0"><BookOpen size={17} className="text-white" /></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-800 text-sm leading-tight truncate">{a.disciplina}</p>
                    <p className="text-slate-600 text-xs mt-0.5">{a.inicio} – {a.fim}{a.professor ? ` · Prof. ${a.professor}` : ""}</p>
                    <div className="flex gap-1.5 mt-1.5">
                      <span className="bg-indigo-100 text-indigo-800 text-[11px] font-bold px-2 py-0.5 rounded-full">Sala {a.sala}</span>
                      <span className="bg-slate-100 text-slate-700 text-[11px] px-2 py-0.5 rounded-full">{a.turma}</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Secao>

        <Secao titulo="Próximas atividades" acao={<Link to="/tarefas" className="text-xs text-indigo-700 font-semibold">Ver todas →</Link>}>
          {dados.tarefas.length === 0 ? (
            <Card><Vazio titulo="Nenhuma tarefa pendente" texto="Crie tarefas na aba Tarefas para não perder prazos." /></Card>
          ) : (
            <div className="space-y-2">
              {dados.tarefas.map((t) => (
                <Card key={t.id} className="p-3 flex items-center gap-3">
                  <span className={cx("w-2 h-2 rounded-full flex-shrink-0", t.prioridade === "alta" ? "bg-red-500" : t.prioridade === "media" ? "bg-amber-400" : "bg-green-500")} />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-800 text-sm truncate">{t.titulo}</p>
                    <p className="text-slate-600 text-xs">{t.disciplina}</p>
                  </div>
                  <span className="text-xs text-slate-600 flex-shrink-0 font-medium">{prazoRelativo(t.prazo)}</span>
                </Card>
              ))}
            </div>
          )}
        </Secao>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Link to="/dashboard" className="rounded-2xl bg-gradient-to-br from-indigo-950 to-violet-700 p-4 flex items-center gap-3 hover:brightness-110 transition">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0"><BarChart3 size={19} className="text-white" /></div>
          <div className="flex-1">
            <p className="text-white font-bold text-sm leading-tight">Meu Dashboard</p>
            <p className="text-white/80 text-xs mt-0.5">Faltas e notas lançadas pela faculdade, risco estimado e resumos dos materiais</p>
          </div>
          <ChevronRight size={18} className="text-white/70" />
        </Link>

        {dados.destaque && (
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 rounded-2xl p-4 text-white flex items-start gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0"><Star size={18} /></div>
            <div>
              <p className="font-bold text-sm">{dados.destaque.titulo}</p>
              <p className="text-white/85 text-xs mt-0.5">{dataHora(dados.destaque.inicio)}{dados.destaque.local ? ` · ${dados.destaque.local}` : ""}</p>
            </div>
          </div>
        )}
      </div>

      <Secao titulo="Acesso rápido">
        <div className="grid grid-cols-4 gap-3 md:max-w-lg">
          {[
            { rotulo: "Assistente", icone: MessageSquare, cor: "bg-violet-100 text-violet-700", rota: "/assistente" },
            { rotulo: "Pomodoro", icone: Timer, cor: "bg-orange-100 text-orange-700", rota: "/tarefas" },
            { rotulo: "Horas", icone: GraduationCap, cor: "bg-emerald-100 text-emerald-700", rota: "/horas" },
            { rotulo: "Agenda", icone: Calendar, cor: "bg-blue-100 text-blue-700", rota: "/agenda" },
          ].map((q) => (
            <Link key={q.rotulo} to={q.rota} className="flex flex-col items-center gap-1.5 group">
              <div className={cx("w-[52px] h-[52px] rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform", q.cor)}><q.icone size={22} /></div>
              <span className="text-[11px] font-semibold text-slate-700">{q.rotulo}</span>
            </Link>
          ))}
        </div>
      </Secao>
    </div>
  );
}
