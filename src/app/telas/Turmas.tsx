// Minhas turmas: as matrículas do período como estão no cadastro da faculdade
// (disciplina, professor, horários e limite de faltas). Só consulta: entrar,
// sair ou trocar de turma é com a Secretaria Acadêmica.
import { Landmark, Users } from "lucide-react";
import type { Eu, Turma } from "@/lib/api";
import { DIAS_SEMANA } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Card, Carregando, ErroCaixa, Selo, Vazio } from "../ui";

export default function Turmas({ eu }: { eu: Eu }) {
  const { dados, erro, carregando, recarregar } = useDados<Turma[]>("/turmas");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,340px)] gap-5 items-start">
      <div className="space-y-3">
        {carregando && !dados && <Carregando />}
        {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
        {dados?.length === 0 && (
          <Card><Vazio titulo="Nenhuma matrícula neste período" icone={Users}
            texto="Não encontramos turmas suas no cadastro da faculdade. Se isso estiver errado, procure a Secretaria Acadêmica." /></Card>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {dados?.map((t) => (
            <Card key={t.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-800 text-sm">{t.disciplina}</p>
                  <p className="text-xs text-slate-600">Turma {t.codigo} · {t.professor ? `Prof. ${t.professor}` : "professor a definir"}</p>
                </div>
                <Selo cor="indigo">{t.sigla}</Selo>
              </div>
              <ul className="mt-2 space-y-0.5 text-xs text-slate-700">
                {t.horarios.map((h, i) => <li key={i}>{DIAS_SEMANA[h.dia]} · {h.inicio}–{h.fim} · Sala {h.sala}</li>)}
              </ul>
              <p className="text-xs text-slate-600 mt-2">Limite de faltas: {t.limite_faltas} de {t.total_aulas} aulas (75% de presença)</p>
              <p className="text-xs text-slate-600 mt-1">{t.materiais} materiais · {t.avisos} avisos do professor</p>
            </Card>
          ))}
        </div>
      </div>
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><Landmark size={17} className="text-slate-700" /></div>
          <p className="font-bold text-slate-800 text-sm">De onde vêm estas turmas</p>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed">
          {eu.papel === "estudante"
            ? "As turmas são as suas matrículas no sistema acadêmico da faculdade. O Acadly só consulta esses dados: para trancar, incluir ou trocar uma disciplina, fale com a Secretaria Acadêmica."
            : "As turmas são as que você leciona no cadastro da faculdade."}
        </p>
      </Card>
    </div>
  );
}
