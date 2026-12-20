// Horas complementares: só consulta. As atividades são homologadas pela
// faculdade e aparecem aqui como estão no sistema dela, por categoria, com o
// que já foi cumprido, o exigido e o que falta.
import { Landmark } from "lucide-react";
import { diaMes, num } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Barra, Card, Carregando, ErroCaixa, Secao, Vazio } from "../ui";

type Dados = {
  curso: string | null;
  exigido: number;
  cumprido: number;
  restante: number;
  categorias: { id: number; nome: string; exigido: number; cumprido: number; restante: number; cor: string }[];
  atividades: { id: number; categoria_id: number; categoria: string; cor: string; descricao: string; horas: number; data: string }[];
};

export default function Horas() {
  const { dados, erro, carregando, recarregar } = useDados<Dados>("/horas");

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <div className="space-y-4">
        <Card className="p-5">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-slate-600 text-xs font-medium">Cumprido</p>
              <p className="text-3xl font-bold text-emerald-700 mt-1 tabular-nums">{num(dados.cumprido, 0)}<span className="text-lg">h</span></p>
            </div>
            <div>
              <p className="text-slate-600 text-xs font-medium">Exigido</p>
              <p className="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{num(dados.exigido, 0)}<span className="text-lg">h</span></p>
            </div>
            <div>
              <p className="text-slate-600 text-xs font-medium">Restante</p>
              <p className="text-3xl font-bold text-amber-700 mt-1 tabular-nums">{num(dados.restante, 0)}<span className="text-lg">h</span></p>
            </div>
          </div>
          <div className="mt-4"><Barra valor={dados.cumprido} max={dados.exigido} cor="bg-gradient-to-r from-emerald-500 to-teal-400" altura="h-3" /></div>
          <p className="text-emerald-700 font-bold text-sm mt-2 text-center">
            {Math.min(100, Math.round((dados.cumprido / (dados.exigido || 1)) * 100))}% concluído{dados.curso ? ` · ${dados.curso}` : ""}
          </p>
        </Card>

        <Secao titulo="Por categoria">
          <div className="space-y-2">
            {dados.categorias.map((c) => (
              <Card key={c.id} className="p-3.5">
                <div className="flex items-center justify-between mb-2 gap-2">
                  <p className="font-semibold text-slate-800 text-sm">{c.nome}</p>
                  <span className="font-bold text-xs tabular-nums text-slate-700">{num(c.cumprido, 0)} h de {num(c.exigido, 0)} h</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (c.cumprido / (c.exigido || 1)) * 100)}%`, backgroundColor: c.cor }} />
                </div>
                <p className="text-[11px] text-slate-600 mt-1.5">{c.restante > 0 ? `Faltam ${num(c.restante, 0)} h nesta categoria` : "Categoria completa"}</p>
              </Card>
            ))}
          </div>
        </Secao>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex gap-3">
          <Landmark size={18} className="text-slate-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 leading-relaxed">
            <p className="font-semibold text-slate-800 text-sm">Como registrar uma atividade</p>
            <p className="mt-1">Entregue o comprovante pelo portal do aluno ou na Secretaria Acadêmica. Depois que a faculdade homologa, a atividade aparece aqui.
              O Acadly só consulta esses registros: não dá para incluir, alterar ou apagar horas por aqui.</p>
          </div>
        </div>
      </div>

      <Secao titulo="Atividades homologadas pela faculdade">
        <Card className="divide-y divide-slate-100">
          {dados.atividades.length === 0 && <Vazio titulo="Nenhuma atividade homologada ainda" texto="Quando a faculdade homologar uma atividade sua, ela aparece aqui." />}
          {dados.atividades.map((a) => (
            <div key={a.id} className="p-3 flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: a.cor }} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800">{a.descricao}</p>
                <p className="text-xs text-slate-600">{a.categoria} · {diaMes(a.data)}</p>
              </div>
              <span className="text-sm font-bold text-slate-800 tabular-nums">{num(a.horas, a.horas % 1 ? 1 : 0)} h</span>
            </div>
          ))}
        </Card>
      </Secao>
    </div>
  );
}
