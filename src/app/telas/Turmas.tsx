// Minhas turmas: horários, professor e entrada numa turma pelo código de convite.
import { useState } from "react";
import { ClipboardList, Copy, KeyRound, Users } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu, type Turma } from "@/lib/api";
import { DIAS_SEMANA } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { MarcarAvaliacao } from "./Professor";
import { Botao, Campo, Card, Carregando, ErroCaixa, Selo, Vazio } from "../ui";

export default function Turmas({ eu, aoMudar }: { eu: Eu; aoMudar: () => void }) {
  const { dados, erro, carregando, recarregar } = useDados<Turma[]>("/turmas");
  const [codigo, setCodigo] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [avaliacao, setAvaliacao] = useState(false);
  const comoRepresentante = (dados ?? []).filter((t) => t.representante);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntrando(true);
    try {
      await api.post("/turmas/entrar", { codigo });
      toast.success("Pronto! Você entrou na turma.");
      setCodigo("");
      recarregar();
      aoMudar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setEntrando(false);
    }
  };
  const copiar = (c: string) => navigator.clipboard?.writeText(c).then(() => toast.success("Código copiado."), () => {});
  const sair = async (t: Turma) => {
    if (!window.confirm(`Sair de ${t.disciplina}? As faltas que você registrou nessa turma serão apagadas.`)) return;
    try {
      await api.del(`/turmas/${t.id}/matricula`);
      toast.success("Você saiu da turma.");
      recarregar();
      aoMudar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,340px)] gap-5 items-start">
      <div className="space-y-3">
        {carregando && !dados && <Carregando />}
        {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
        {dados?.length === 0 && (
          <Card><Vazio titulo="Você ainda não está em nenhuma turma" icone={Users}
            texto="Peça o código da turma ao representante ou ao professor e digite ao lado." /></Card>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {dados?.map((t) => (
            <Card key={t.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-800 text-sm">{t.disciplina}</p>
                  <p className="text-xs text-slate-600">Turma {t.codigo} · {t.professor ? `Prof. ${t.professor}` : "sem professor no Acadly"}</p>
                </div>
                {t.representante && <Selo cor="violeta">Representante</Selo>}
              </div>
              <ul className="mt-2 space-y-0.5 text-xs text-slate-700">
                {t.horarios.map((h, i) => <li key={i}>{DIAS_SEMANA[h.dia]} · {h.inicio}–{h.fim} · Sala {h.sala}</li>)}
              </ul>
              <p className="text-xs text-slate-600 mt-2">Limite de faltas: {t.limite_faltas} de {t.total_aulas} aulas (75% de presença)</p>
              {t.codigo_convite && (
                <button onClick={() => copiar(t.codigo_convite!)} className="mt-3 w-full flex items-center justify-between bg-violet-50 border border-violet-200 rounded-xl px-3 py-2 text-left">
                  <span className="text-xs text-violet-900">Código para a turma entrar: <b className="tracking-widest">{t.codigo_convite}</b></span>
                  <Copy size={14} className="text-violet-700" />
                </button>
              )}
              {eu.papel === "estudante" && (
                <button onClick={() => sair(t)} className="mt-3 text-xs font-semibold text-rose-700 hover:underline">Sair da turma</button>
              )}
            </Card>
          ))}
        </div>
      </div>
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center"><KeyRound size={17} className="text-indigo-700" /></div>
          <div>
            <p className="font-bold text-slate-800 text-sm">Entrar em uma turma</p>
            <p className="text-xs text-slate-600">Use o código de 6 letras da turma.</p>
          </div>
        </div>
        {eu.papel === "estudante" ? (
          <form onSubmit={entrar} className="space-y-3">
            <Campo rotulo="Código da turma" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} required maxLength={12} placeholder="Ex.: A84F1B" autoCapitalize="characters" />
            <Botao type="submit" className="w-full" carregando={entrando}>Entrar na turma</Botao>
          </form>
        ) : <p className="text-sm text-slate-700">Só estudantes entram em turmas pelo código.</p>}
        {comoRepresentante.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-sm font-bold text-slate-800">Você é representante</p>
            <p className="text-xs text-slate-600 mt-0.5 mb-2">Marque as provas e entregas da turma: elas entram na agenda de todos e cada estudante registra a própria nota.</p>
            <Botao variante="secundario" tamanho="sm" onClick={() => setAvaliacao(true)}><ClipboardList size={13} /> Marcar avaliação</Botao>
          </div>
        )}
      </Card>
      <MarcarAvaliacao key={comoRepresentante.map((t) => t.id).join()} aberta={avaliacao} aoFechar={() => setAvaliacao(false)} turmas={comoRepresentante} aoSalvar={recarregar} />
    </div>
  );
}
