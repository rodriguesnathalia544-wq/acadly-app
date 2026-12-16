// Horas complementares: progresso por categoria e registro das atividades.
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro } from "@/lib/api";
import { diaMes, hojeISO, num } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Barra, Botao, Campo, Card, Carregando, ErroCaixa, Janela, Secao, Selecao, Vazio } from "../ui";

type Dados = {
  exigidas: number;
  total: number;
  categorias: { id: number; nome: string; meta: number; cor: string; horas: number }[];
  atividades: { id: number; categoria_id: number; categoria: string; cor: string; descricao: string; horas: number; data: string; comprovante: string | null }[];
};

export default function Horas() {
  const { dados, erro, carregando, recarregar } = useDados<Dados>("/horas");
  const [nova, setNova] = useState(false);

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const faltam = Math.max(0, dados.exigidas - dados.total);

  const apagar = async (id: number) => {
    if (!window.confirm("Apagar esta atividade?")) return;
    try {
      await api.del(`/horas/${id}`);
      recarregar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <div className="space-y-4">
        <Card className="p-5 text-center">
          <p className="text-slate-600 text-xs font-medium">Total acumulado</p>
          <p className="text-5xl font-bold text-emerald-700 mt-2 tabular-nums">{num(dados.total, 0)}<span className="text-2xl">h</span></p>
          <p className="text-slate-600 text-xs mt-1">de {dados.exigidas} h exigidas para a colação</p>
          <div className="mt-4"><Barra valor={dados.total} max={dados.exigidas} cor="bg-gradient-to-r from-emerald-500 to-teal-400" altura="h-3" /></div>
          <p className="text-emerald-700 font-bold text-sm mt-2">{Math.min(100, Math.round((dados.total / dados.exigidas) * 100))}% concluído</p>
        </Card>
        <Secao titulo="Por categoria">
          <div className="space-y-2">
            {dados.categorias.map((c) => (
              <Card key={c.id} className="p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-semibold text-slate-800 text-sm">{c.nome}</p>
                  <span className="font-bold text-xs tabular-nums" style={{ color: c.cor }}>{num(c.horas, 0)} h / {c.meta} h</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (c.horas / c.meta) * 100)}%`, backgroundColor: c.cor }} />
                </div>
              </Card>
            ))}
          </div>
        </Secao>
        {faltam > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5">
            <p className="text-amber-900 text-sm font-semibold">Faltam {num(faltam, 0)} h</p>
            <p className="text-amber-800 text-xs mt-1">Eventos, monitorias e projetos de extensão contam. Registre cada um com a data e o comprovante.</p>
          </div>
        )}
      </div>

      <Secao titulo="Atividades registradas" acao={<Botao tamanho="sm" onClick={() => setNova(true)}><Plus size={13} /> Registrar</Botao>}>
        <Card className="divide-y divide-slate-100">
          {dados.atividades.length === 0 && <Vazio titulo="Nenhuma atividade ainda" texto="Registre palestras, monitorias e projetos." />}
          {dados.atividades.map((a) => (
            <div key={a.id} className="p-3 flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: a.cor }} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800">{a.descricao}</p>
                <p className="text-xs text-slate-600">{a.categoria} · {diaMes(a.data)}{a.comprovante ? " · com comprovante" : ""}</p>
              </div>
              <span className="text-sm font-bold text-slate-800 tabular-nums">{num(a.horas, a.horas % 1 ? 1 : 0)} h</span>
              <button onClick={() => apagar(a.id)} aria-label="Apagar atividade" className="p-1.5 text-slate-500 hover:text-rose-600"><Trash2 size={15} /></button>
            </div>
          ))}
        </Card>
      </Secao>
      <NovaAtividade aberta={nova} aoFechar={() => setNova(false)} categorias={dados.categorias} aoSalvar={recarregar} />
    </div>
  );
}

function NovaAtividade({ aberta, aoFechar, categorias, aoSalvar }: { aberta: boolean; aoFechar: () => void; categorias: Dados["categorias"]; aoSalvar: () => void }) {
  const [categoria, setCategoria] = useState(String(categorias[0]?.id ?? ""));
  const [descricao, setDescricao] = useState("");
  const [horas, setHoras] = useState("");
  const [data, setData] = useState(hojeISO());
  const [comprovante, setComprovante] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/horas", { categoria_id: Number(categoria), descricao, horas: Number(horas.replace(",", ".")), data, comprovante: comprovante || null });
      toast.success("Atividade registrada.");
      setDescricao(""); setHoras(""); setComprovante("");
      aoSalvar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Registrar atividade complementar">
      <form onSubmit={salvar} className="space-y-3">
        <Selecao rotulo="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} opcoes={categorias.map((c) => ({ valor: c.id, texto: c.nome }))} />
        <Campo rotulo="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} required maxLength={200} placeholder="Ex.: Jornada Tecnológica – 2 palestras" />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Horas" inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} required placeholder="Ex.: 7" />
          <Campo rotulo="Data" type="date" value={data} max={hojeISO()} onChange={(e) => setData(e.target.value)} required />
        </div>
        <Campo rotulo="Comprovante (opcional)" value={comprovante} onChange={(e) => setComprovante(e.target.value)} maxLength={300} placeholder="Link ou número do certificado" />
        <Botao type="submit" className="w-full" carregando={salvando}>Registrar</Botao>
      </form>
    </Janela>
  );
}
