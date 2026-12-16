// Área do professor: turmas que leciona, números agregados da turma (nunca de
// um estudante), publicação de material com trechos e marcação de avaliações.
import { useMemo, useState } from "react";
import { ClipboardList, Copy, FileUp, Hourglass, Megaphone, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { DIAS_CURTOS, hojeISO, num, pct, relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { PublicarAviso } from "./Alertas";
import { AreaTexto, Botao, Campo, Card, Carregando, ErroCaixa, Janela, Secao, Selecao, Selo, Vazio } from "../ui";

type Agregados = {
  alunos: number; suficiente: boolean; limite_faltas?: number;
  risco?: { baixo: number; medio: number; alto: number; sem_dados: number; probabilidade_media: number | null };
  faltas?: { media: number; perto_do_limite: number };
  notas?: { avaliacao: string; media: number; registradas: number }[];
  duvidas_frequentes?: { termo: string; vezes: number }[];
};
type TurmaProf = { id: number; disciplina: string; sigla: string; codigo: string; codigo_convite: string; periodo: string; horarios: { dia: number; inicio: string; fim: string; sala: string }[]; materiais: number; avaliacoes: number; agregados?: Agregados | null };

export default function Professor({ eu }: { eu: Eu }) {
  const { dados, erro, carregando, recarregar } = useDados<{ validado: boolean; turmas: TurmaProf[] }>("/professor/turmas");
  const materiais = useDados<{ id: number; titulo: string; publicado_em: string; sigla: string; trechos: number }[]>("/professor/materiais");
  const [janela, setJanela] = useState<"material" | "avaliacao" | "aviso" | null>(null);

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;

  if (!dados.validado) {
    return (
      <Card className="p-5 max-w-xl">
        <div className="flex gap-3">
          <Hourglass size={22} className="text-amber-600 flex-shrink-0" />
          <div className="text-sm text-slate-700 space-y-2">
            <p className="font-bold text-slate-900">Seu perfil de professor está aguardando validação</p>
            <p>A equipe do Acadly confere o cadastro e liga você às suas turmas. Depois disso você publica materiais, avaliações e avisos e vê os números agregados de cada turma.</p>
            <p className="text-xs text-slate-600">Você recebe uma notificação em Alertas quando o perfil for validado.</p>
          </div>
        </div>
      </Card>
    );
  }

  const apagarMaterial = async (id: number) => {
    if (!window.confirm("Apagar este material? Os estudantes deixam de ver os slides.")) return;
    try {
      await api.del(`/professor/materiais/${id}`);
      materiais.recarregar();
      recarregar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };
  const copiar = (c: string) => navigator.clipboard?.writeText(c).then(() => toast.success("Código copiado."), () => {});

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Botao onClick={() => setJanela("material")} disabled={!dados.turmas.length}><FileUp size={15} /> Publicar material</Botao>
        <Botao variante="secundario" onClick={() => setJanela("avaliacao")} disabled={!dados.turmas.length}><ClipboardList size={15} /> Marcar avaliação</Botao>
        <Botao variante="secundario" onClick={() => setJanela("aviso")} disabled={!dados.turmas.length}><Megaphone size={15} /> Publicar aviso</Botao>
      </div>

      {dados.turmas.length === 0 && <Card><Vazio titulo="Nenhuma turma ligada ao seu perfil" texto="Peça ao administrador do Acadly para ligar você às turmas que leciona." icone={Users} /></Card>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {dados.turmas.map((t) => <CartaoTurma key={t.id} t={t} copiar={copiar} />)}
      </div>

      <Secao titulo="Materiais publicados">
        <Card className="divide-y divide-slate-100">
          {materiais.dados?.length === 0 && <Vazio titulo="Nenhum material ainda" texto="Publique os slides com um resumo por slide: os estudantes pesquisam e geram flashcards a partir deles." />}
          {materiais.dados?.map((m) => (
            <div key={m.id} className="p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800 truncate">{m.titulo}</p>
                <p className="text-xs text-slate-600">{m.sigla} · {m.trechos} trechos · {relativo(m.publicado_em)}</p>
              </div>
              <button onClick={() => apagarMaterial(m.id)} aria-label="Apagar material" className="p-1.5 text-slate-500 hover:text-rose-600"><Trash2 size={15} /></button>
            </div>
          ))}
        </Card>
      </Secao>

      <PublicarMaterial aberta={janela === "material"} aoFechar={() => setJanela(null)} turmas={dados.turmas} aoPublicar={() => { materiais.recarregar(); recarregar(); }} />
      <MarcarAvaliacao aberta={janela === "avaliacao"} aoFechar={() => setJanela(null)} turmas={dados.turmas} aoSalvar={recarregar} />
      <PublicarAviso aberto={janela === "aviso"} aoFechar={() => setJanela(null)} eu={eu} aoPublicar={() => {}} />
    </div>
  );
}

function CartaoTurma({ t, copiar }: { t: TurmaProf; copiar: (c: string) => void }) {
  const a = t.agregados;
  const totalRisco = a?.risco ? a.risco.baixo + a.risco.medio + a.risco.alto : 0;
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-slate-900">{t.disciplina}</p>
          <p className="text-xs text-slate-600">Turma {t.codigo} · {t.periodo} · {t.horarios.map((h) => `${DIAS_CURTOS[h.dia]} ${h.inicio} (sala ${h.sala})`).join(", ")}</p>
        </div>
        <Selo cor="indigo">{a?.alunos ?? 0} estudantes</Selo>
      </div>
      <button onClick={() => copiar(t.codigo_convite)} className="w-full flex items-center justify-between bg-violet-50 border border-violet-200 rounded-xl px-3 py-2 text-left">
        <span className="text-xs text-violet-900">Código para os estudantes entrarem: <b className="tracking-widest">{t.codigo_convite}</b></span>
        <Copy size={14} className="text-violet-700" />
      </button>

      {!a?.suficiente ? (
        <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3">A turma tem {a?.alunos ?? 0} estudante(s) no Acadly. Os números aparecem a partir de 5, para ninguém ser identificado.</p>
      ) : (
        <>
          <div>
            <p className="text-xs font-bold text-slate-700 mb-1.5">Risco de reprovação na turma (modelo)</p>
            <div className="flex h-3 rounded-full overflow-hidden bg-slate-100" role="img" aria-label={`${a.risco!.baixo} baixo, ${a.risco!.medio} médio, ${a.risco!.alto} alto`}>
              {totalRisco > 0 && (["baixo", "medio", "alto"] as const).map((n) => (
                <div key={n} className={n === "baixo" ? "bg-emerald-500" : n === "medio" ? "bg-amber-400" : "bg-rose-500"} style={{ width: `${(a.risco![n] / totalRisco) * 100}%` }} />
              ))}
            </div>
            <p className="text-xs text-slate-600 mt-1">{a.risco!.baixo} baixo · {a.risco!.medio} médio · {a.risco!.alto} alto · média {pct(a.risco!.probabilidade_media)}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-50 rounded-xl p-2.5"><p className="text-[11px] text-slate-600">Faltas por estudante</p><p className="font-extrabold text-slate-900">{num(a.faltas!.media)} <span className="text-xs font-semibold text-slate-600">/ {a.limite_faltas}</span></p></div>
            <div className="bg-rose-50 rounded-xl p-2.5"><p className="text-[11px] text-rose-800">Perto do limite</p><p className="font-extrabold text-rose-800">{a.faltas!.perto_do_limite} estudantes</p></div>
          </div>
          {!!a.notas?.length && (
            <div>
              <p className="text-xs font-bold text-slate-700 mb-1">Média das notas registradas</p>
              <div className="flex flex-wrap gap-1.5">{a.notas.map((n) => <Selo key={n.avaliacao} cor="slate">{n.avaliacao}: {num(n.media)} ({n.registradas})</Selo>)}</div>
            </div>
          )}
          <div>
            <p className="text-xs font-bold text-slate-700 mb-1">Dúvidas frequentes no assistente</p>
            {a.duvidas_frequentes?.length ? (
              <div className="flex flex-wrap gap-1.5">{a.duvidas_frequentes.map((d) => <Selo key={d.termo} cor="violeta">{d.termo} · {d.vezes}</Selo>)}</div>
            ) : <p className="text-xs text-slate-600">Nenhum tema repetido por 3 ou mais estudantes.</p>}
          </div>
        </>
      )}
      <p className="text-[11px] text-slate-600">{t.materiais} materiais · {t.avaliacoes} avaliações publicadas</p>
    </Card>
  );
}

// Transforma o texto colado em trechos: um bloco por slide, separado por linha em branco.
// 1ª linha = título; "P:" e "R:" = flashcard; "[prova]" = ponto de prova.
function lerTrechos(texto: string) {
  return texto.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((bloco, i) => {
    const linhas = bloco.split("\n").map((l) => l.trim()).filter(Boolean);
    let titulo = linhas.shift() ?? `Slide ${i + 1}`;
    const casa = titulo.match(/^(?:slide\s*)?(\d+)\s*[-–—.:)]\s*(.+)$/i);
    const numero = casa ? Number(casa[1]) : i + 1;
    if (casa) titulo = casa[2];
    let pergunta: string | null = null, resposta: string | null = null, prova = false;
    const corpo: string[] = [];
    for (const l of linhas) {
      if (/^p:/i.test(l)) pergunta = l.slice(2).trim();
      else if (/^r:/i.test(l)) resposta = l.slice(2).trim();
      else if (/^\[prova\]$/i.test(l)) prova = true;
      else corpo.push(l);
    }
    if (/\[prova\]/i.test(titulo)) { prova = true; titulo = titulo.replace(/\[prova\]/i, "").trim(); }
    return { numero, titulo, texto: corpo.join(" "), ponto_prova: prova, pergunta, resposta };
  });
}

const EXEMPLO = `3 - Modelo cascata [prova]
Fases sequenciais: requisitos, projeto, implementação, testes e manutenção.

8 - Scrum: papéis e cerimônias
Product Owner, Scrum Master e time. Planning, daily, review e retrospectiva.
P: O que é uma Sprint?
R: Ciclo fixo de 1 a 4 semanas com incremento utilizável.`;

function PublicarMaterial({ aberta, aoFechar, turmas, aoPublicar }: { aberta: boolean; aoFechar: () => void; turmas: TurmaProf[]; aoPublicar: () => void }) {
  const [turma, setTurma] = useState(String(turmas[0]?.id ?? ""));
  const [titulo, setTitulo] = useState("");
  const [arquivo, setArquivo] = useState("");
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const trechos = useMemo(() => lerTrechos(texto), [texto]);
  const semTexto = trechos.filter((t) => !t.texto).length;

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trechos.length || semTexto) return toast.error("Cada slide precisa de um título e de um texto.");
    setSalvando(true);
    try {
      const r = await api.post("/professor/materiais", { turma_id: Number(turma), titulo, arquivo_nome: arquivo || null, trechos });
      toast.success(`Material publicado com ${r.trechos} trechos. A turma recebeu um aviso.`);
      setTitulo(""); setArquivo(""); setTexto("");
      aoPublicar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Publicar material da aula" largura="max-w-2xl">
      <form onSubmit={salvar} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Selecao rotulo="Turma" value={turma} onChange={(e) => setTurma(e.target.value)} opcoes={turmas.map((t) => ({ valor: t.id, texto: `${t.disciplina} · ${t.codigo}` }))} />
          <Campo rotulo="Título da aula" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} placeholder="Aula 13 · Revisão para a P2" />
        </div>
        <Campo rotulo="Nome do arquivo (opcional)" value={arquivo} onChange={(e) => setArquivo(e.target.value)} maxLength={120} placeholder="aula-13.pdf" />
        <AreaTexto rotulo="Slides-chave" value={texto} onChange={(e) => setTexto(e.target.value)} rows={10} placeholder={EXEMPLO}
          dica='Um slide por bloco (linha em branco entre eles). 1ª linha: número e título. Depois, o texto. Opcional: "P:" e "R:" para flashcard e [prova] para ponto de prova.' />
        <p className="text-xs text-slate-700">{trechos.length} trecho(s) reconhecido(s){semTexto ? ` · ${semTexto} sem texto` : ""} · {trechos.filter((t) => t.ponto_prova).length} ponto(s) de prova · {trechos.filter((t) => t.pergunta && t.resposta).length} flashcard(s)</p>
        <Botao type="submit" className="w-full" carregando={salvando}>Publicar para a turma</Botao>
      </form>
    </Janela>
  );
}

export function MarcarAvaliacao({ aberta, aoFechar, turmas, aoSalvar }: {
  aberta: boolean; aoFechar: () => void; turmas: { id: number; disciplina: string; codigo: string }[]; aoSalvar: () => void;
}) {
  const [turma, setTurma] = useState(String(turmas[0]?.id ?? ""));
  const [titulo, setTitulo] = useState("P2");
  const [tipo, setTipo] = useState("prova");
  const [data, setData] = useState(hojeISO(7));
  const [peso, setPeso] = useState("4");
  const [sala, setSala] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/avaliacoes", { turma_id: Number(turma), titulo, tipo, data, peso: Number(peso.replace(",", ".")), sala: sala || null });
      toast.success("Avaliação marcada: entrou na agenda da turma e os estudantes receberam um aviso.");
      aoSalvar();
      aoFechar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Marcar avaliação">
      <form onSubmit={salvar} className="space-y-3">
        <Selecao rotulo="Turma" value={turma} onChange={(e) => setTurma(e.target.value)} opcoes={turmas.map((t) => ({ valor: t.id, texto: `${t.disciplina} · ${t.codigo}` }))} />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Nome" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={40} />
          <Selecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} opcoes={[{ valor: "prova", texto: "Prova" }, { valor: "trabalho", texto: "Trabalho" }, { valor: "atividade", texto: "Atividade" }]} />
          <Campo rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          <Campo rotulo="Peso na média" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} required />
        </div>
        <Campo rotulo="Sala (opcional)" value={sala} onChange={(e) => setSala(e.target.value)} maxLength={20} placeholder="Se vazio, usa a sala da aula" />
        <Botao type="submit" className="w-full" carregando={salvando}>Marcar</Botao>
      </form>
    </Janela>
  );
}
