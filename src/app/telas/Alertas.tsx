// Alertas: avisos da turma (publicados uma vez pelo professor da turma, com
// contagem de leitura) e notificações da própria pessoa.
import { useState } from "react";
import { AlertCircle, Bell, CheckCheck, Eye, Megaphone, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { AreaTexto, Botao, Campo, Card, Carregando, cx, ErroCaixa, Janela, Secao, Selecao, Vazio } from "../ui";

type Aviso = { id: number; titulo: string; mensagem: string; tipo: "urgente" | "aviso" | "info"; origem: string | null; publicado_em: string; turma_id: number | null; sigla: string | null; autor: string | null; meu: boolean; lido: boolean };
type Notificacao = { id: number; tipo: "urgente" | "aviso" | "info"; titulo: string; mensagem: string; origem: string; criada_em: string; lida: boolean };
type MeuAviso = { id: number; titulo: string; tipo: string; publicado_em: string; sigla: string | null; leituras: { lidas: number; total: number } | null };

const estilo = { urgente: "border-l-red-500 bg-red-50", aviso: "border-l-amber-500 bg-amber-50", info: "border-l-blue-500 bg-blue-50" };
const Icone = ({ tipo }: { tipo: string }) =>
  tipo === "urgente" ? <AlertCircle size={16} className="text-red-600" /> : tipo === "aviso" ? <AlertCircle size={16} className="text-amber-600" /> : <Bell size={16} className="text-blue-600" />;

export default function Alertas({ eu, aoLer }: { eu: Eu; aoLer: (n: number) => void }) {
  const { dados, erro, carregando, recarregar, setDados } = useDados<{ avisos: Aviso[]; notificacoes: Notificacao[]; nao_lidos: number }>("/alertas");
  // Só o professor publica, e só nas turmas que leciona no cadastro da faculdade.
  const podePublicar = eu.papel === "professor" && eu.pode_publicar_em.length > 0;
  const meus = useDados<MeuAviso[]>(podePublicar ? "/avisos/meus" : null);
  const [publicar, setPublicar] = useState(false);

  const atualizarContagem = (avisos: Aviso[], notificacoes: Notificacao[]) =>
    aoLer(avisos.filter((a) => !a.lido).length + notificacoes.filter((n) => !n.lida).length);

  const lerAviso = async (a: Aviso) => {
    if (a.lido || !dados) return;
    const avisos = dados.avisos.map((x) => (x.id === a.id ? { ...x, lido: true } : x));
    setDados({ ...dados, avisos });
    atualizarContagem(avisos, dados.notificacoes);
    await api.post(`/avisos/${a.id}/lido`).catch(() => {});
  };
  const lerNotificacao = async (n: Notificacao) => {
    if (n.lida || !dados) return;
    const notificacoes = dados.notificacoes.map((x) => (x.id === n.id ? { ...x, lida: true } : x));
    setDados({ ...dados, notificacoes });
    atualizarContagem(dados.avisos, notificacoes);
    await api.post(`/notificacoes/${n.id}/lida`).catch(() => {});
  };
  const lerTudo = async () => {
    try {
      await api.post("/alertas/ler-tudo");
      aoLer(0);
      recarregar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };
  const apagar = async (id: number) => {
    if (!window.confirm("Apagar este aviso para todos?")) return;
    try {
      await api.del(`/avisos/${id}`);
      meus.recarregar();
      recarregar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const naoLidos = dados.avisos.filter((a) => !a.lido).length + dados.notificacoes.filter((n) => !n.lida).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,380px)] gap-5 items-start">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-slate-700 text-sm">{naoLidos ? `${naoLidos} sem ler` : "Tudo lido"}</p>
          <div className="flex gap-2">
            {podePublicar && <Botao tamanho="sm" onClick={() => setPublicar(true)}><Megaphone size={13} /> Publicar aviso</Botao>}
            {naoLidos > 0 && <Botao tamanho="sm" variante="secundario" onClick={lerTudo}><CheckCheck size={13} /> Ler tudo</Botao>}
          </div>
        </div>

        <Secao titulo="Avisos dos professores">
          {dados.avisos.length === 0 ? <Card><Vazio titulo="Nenhum aviso nos últimos 30 dias" icone={Megaphone} /></Card> : (
            <div className="space-y-2">
              {dados.avisos.map((a) => (
                <button key={a.id} onClick={() => lerAviso(a)} className={cx("w-full text-left rounded-2xl p-3 border-l-4 flex gap-3", estilo[a.tipo], !a.lido && "ring-1 ring-indigo-300")}>
                  <div className="flex-shrink-0 mt-0.5"><Icone tipo={a.tipo} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm text-slate-900">{!a.lido && <span className="inline-block w-2 h-2 rounded-full bg-indigo-600 mr-1.5 align-middle" aria-label="não lido" />}{a.titulo}</p>
                      <span className="text-[11px] text-slate-600 flex-shrink-0">{relativo(a.publicado_em)}</span>
                    </div>
                    <p className="text-sm text-slate-700 mt-0.5 leading-relaxed whitespace-pre-line">{a.mensagem}</p>
                    <p className="text-[11px] text-slate-600 mt-1.5">
                      Turma de {a.sigla ?? "—"} · {a.autor ? `Prof. ${a.autor}` : "Autor removido"}{a.origem && a.origem !== "Professor" ? ` · ${a.origem}` : ""}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Secao>

        <Secao titulo="Suas notificações">
          {dados.notificacoes.length === 0 ? <Card><Vazio titulo="Nenhuma notificação" icone={Bell} /></Card> : (
            <div className="space-y-2">
              {dados.notificacoes.map((n) => (
                <button key={n.id} onClick={() => lerNotificacao(n)} className={cx("w-full text-left rounded-2xl p-3 border-l-4 flex gap-3", estilo[n.tipo], !n.lida && "ring-1 ring-indigo-300")}>
                  <div className="flex-shrink-0 mt-0.5"><Icone tipo={n.tipo} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm text-slate-900">{!n.lida && <span className="inline-block w-2 h-2 rounded-full bg-indigo-600 mr-1.5 align-middle" aria-label="não lida" />}{n.titulo}</p>
                      <span className="text-[11px] text-slate-600 flex-shrink-0">{relativo(n.criada_em)}</span>
                    </div>
                    <p className="text-sm text-slate-700 mt-0.5 leading-relaxed">{n.mensagem}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Secao>
      </div>

      {podePublicar && (
        <Secao titulo="Avisos que você publicou">
          <Card className="divide-y divide-slate-100">
            {meus.carregando && !meus.dados && <Carregando />}
            {meus.dados?.length === 0 && <Vazio titulo="Você ainda não publicou avisos" texto="Publique uma vez e a turma toda recebe, com contagem de quem leu." icone={Send} />}
            {meus.dados?.map((a) => (
              <div key={a.id} className="p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">{a.titulo}</p>
                  <p className="text-xs text-slate-600">{a.sigla ?? "Todos"} · {relativo(a.publicado_em)}</p>
                </div>
                {a.leituras && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-indigo-800 bg-indigo-50 px-2 py-1 rounded-full" title="Quem já leu">
                    <Eye size={12} /> {a.leituras.lidas}/{a.leituras.total}
                  </span>
                )}
                <button onClick={() => apagar(a.id)} aria-label="Apagar aviso" className="p-1.5 text-slate-500 hover:text-rose-600"><Trash2 size={15} /></button>
              </div>
            ))}
          </Card>
        </Secao>
      )}

      <PublicarAviso aberto={publicar} aoFechar={() => setPublicar(false)} eu={eu} aoPublicar={() => { meus.recarregar(); recarregar(); }} />
    </div>
  );
}

export function PublicarAviso({ aberto, aoFechar, eu, aoPublicar, turmaInicial }: {
  aberto: boolean; aoFechar: () => void; eu: Eu; aoPublicar: () => void; turmaInicial?: number;
}) {
  const opcoes = eu.pode_publicar_em.map((t) => ({ valor: t.id, texto: `Turma ${t.codigo} · ${t.disciplina}` }));
  const [turma, setTurma] = useState(String(turmaInicial ?? opcoes[0]?.valor ?? ""));
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [tipo, setTipo] = useState("aviso");
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/avisos", { turma_id: Number(turma), titulo, mensagem, tipo });
      toast.success("Aviso publicado. A turma recebe no Acadly e você acompanha quem leu.");
      setTitulo(""); setMensagem("");
      aoPublicar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela aberta={aberto} aoFechar={aoFechar} titulo="Publicar aviso">
      <form onSubmit={salvar} className="space-y-3">
        <Selecao rotulo="Para" value={turma} onChange={(e) => setTurma(e.target.value)} opcoes={opcoes} />
        <Campo rotulo="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} placeholder="Ex.: Jornada Tecnológica começa hoje" />
        <AreaTexto rotulo="Mensagem" value={mensagem} onChange={(e) => setMensagem(e.target.value)} required maxLength={2000}
          placeholder="Escreva tudo o que a turma precisa saber: link, prazo, como registrar presença…" />
        <Selecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}
          opcoes={[{ valor: "urgente", texto: "Urgente" }, { valor: "aviso", texto: "Aviso" }, { valor: "info", texto: "Informativo" }]} />
        <Botao type="submit" className="w-full" carregando={salvando}><Send size={14} /> Publicar</Botao>
      </form>
    </Janela>
  );
}
