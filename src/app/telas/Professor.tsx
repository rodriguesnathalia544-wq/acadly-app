// Área do professor: turmas que leciona no cadastro da faculdade, números
// agregados da turma (nunca de um estudante), envio de materiais em arquivo
// (PDF, PowerPoint ou Word) e avisos. Notas, faltas e avaliações são lançadas
// pela faculdade, não pelo Acadly.
import { useRef, useState } from "react";
import { Download, FileText, FileUp, Megaphone, Presentation, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { api, baixarArquivo, mensagemDeErro, type Eu } from "@/lib/api";
import { DIAS_CURTOS, num, pct, relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { PublicarAviso } from "./Alertas";
import { Botao, Campo, Card, Carregando, ErroCaixa, Janela, Secao, Selecao, Selo, Vazio } from "../ui";

type Agregados = {
  alunos: number; suficiente: boolean; usam_acadly?: number; limite_faltas?: number;
  risco?: { baixo: number; medio: number; alto: number; sem_dados: number; probabilidade_media: number | null };
  faltas?: { media: number; perto_do_limite: number };
  notas?: { avaliacao: string; media: number; lancadas: number }[];
  duvidas_frequentes?: { termo: string; vezes: number }[];
};
type TurmaProf = {
  id: number; disciplina: string; sigla: string; codigo: string; turno: string; periodo: string;
  horarios: { dia: number; inicio: string; fim: string; sala: string }[]; materiais: number; avisos: number; agregados?: Agregados | null;
};
type Material = {
  id: number; titulo: string; arquivo_nome: string | null; arquivo_tipo: "pdf" | "pptx" | "docx" | null; arquivo_tamanho: number | null;
  publicado_em: string; turma_id: number; sigla: string; disciplina: string; trechos: number; tem_arquivo: boolean;
};

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const EXTENSOES = [".pdf", ".pptx", ".docx"];
const ROTULO_TIPO = { pdf: "PDF", pptx: "PowerPoint", docx: "Word" } as const;
export const tamanhoArquivo = (bytes: number | null) =>
  bytes === null ? "" : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${num(bytes / 1024 / 1024, 1)} MB`;

export default function Professor({ eu }: { eu: Eu }) {
  const { dados, erro, carregando, recarregar } = useDados<{ turmas: TurmaProf[] }>("/professor/turmas");
  const materiais = useDados<Material[]>("/professor/materiais");
  const [janela, setJanela] = useState<"material" | "aviso" | null>(null);

  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;

  const apagarMaterial = async (m: Material) => {
    if (!window.confirm(`Apagar "${m.titulo}"? Os estudantes deixam de ver e baixar o arquivo.`)) return;
    try {
      await api.del(`/professor/materiais/${m.id}`);
      toast.success("Material apagado.");
      materiais.recarregar();
      recarregar();
    } catch (e) {
      toast.error(mensagemDeErro(e));
    }
  };
  const baixar = (m: Material) => baixarArquivo(`/materiais/${m.id}/arquivo`, m.arquivo_nome ?? "material").catch((e) => toast.error(mensagemDeErro(e)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Botao onClick={() => setJanela("material")} disabled={!dados.turmas.length}><FileUp size={15} /> Enviar material</Botao>
        <Botao variante="secundario" onClick={() => setJanela("aviso")} disabled={!dados.turmas.length}><Megaphone size={15} /> Publicar aviso</Botao>
      </div>

      {dados.turmas.length === 0 && (
        <Card><Vazio titulo="Nenhuma turma neste período" icone={Users}
          texto="Não encontramos turmas suas no cadastro da faculdade. Se isso estiver errado, procure a coordenação." /></Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {dados.turmas.map((t) => <CartaoTurma key={t.id} t={t} />)}
      </div>

      <Secao titulo="Materiais enviados">
        <Card className="divide-y divide-slate-100">
          {materiais.carregando && !materiais.dados && <Carregando />}
          {materiais.dados?.length === 0 && <Vazio titulo="Nenhum material ainda" icone={FileText}
            texto="Envie os slides ou apostilas em PDF, PowerPoint ou Word. O texto vira busca, resumo e flashcards para a turma." />}
          {materiais.dados?.map((m) => (
            <div key={m.id} className="p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center flex-shrink-0">
                {m.arquivo_tipo === "pptx" ? <Presentation size={17} className="text-teal-800" /> : <FileText size={17} className="text-teal-800" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800 truncate">{m.titulo}</p>
                <p className="text-xs text-slate-600">
                  {m.sigla} · {m.arquivo_tipo ? ROTULO_TIPO[m.arquivo_tipo] : "arquivo"}{m.arquivo_tamanho ? ` · ${tamanhoArquivo(m.arquivo_tamanho)}` : ""}
                  {" · "}{m.trechos ? `${m.trechos} trechos com texto` : "sem texto pesquisável"} · {relativo(m.publicado_em)}
                </p>
              </div>
              {m.tem_arquivo && <button onClick={() => baixar(m)} aria-label={`Baixar ${m.titulo}`} className="p-1.5 text-slate-500 hover:text-indigo-700"><Download size={15} /></button>}
              <button onClick={() => apagarMaterial(m)} aria-label={`Apagar ${m.titulo}`} className="p-1.5 text-slate-500 hover:text-rose-600"><Trash2 size={15} /></button>
            </div>
          ))}
        </Card>
      </Secao>

      <EnviarMaterial key={janela === "material" ? "aberta" : "fechada"} aberta={janela === "material"} aoFechar={() => setJanela(null)}
        turmas={dados.turmas} aoEnviar={() => { materiais.recarregar(); recarregar(); }} />
      <PublicarAviso aberto={janela === "aviso"} aoFechar={() => setJanela(null)} eu={eu} aoPublicar={recarregar} />
    </div>
  );
}

function CartaoTurma({ t }: { t: TurmaProf }) {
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

      {!a?.suficiente ? (
        <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3">A turma tem {a?.alunos ?? 0} estudante(s). Os números aparecem a partir de 5, para ninguém ser identificado.</p>
      ) : (
        <>
          <div>
            <p className="text-xs font-bold text-slate-700 mb-1.5">Risco estimado de reprovação na turma</p>
            <div className="flex h-3 rounded-full overflow-hidden bg-slate-100" role="img" aria-label={`${a.risco!.baixo} baixo, ${a.risco!.medio} médio, ${a.risco!.alto} alto`}>
              {totalRisco > 0 && (["baixo", "medio", "alto"] as const).map((n) => (
                <div key={n} className={n === "baixo" ? "bg-emerald-500" : n === "medio" ? "bg-amber-400" : "bg-rose-500"} style={{ width: `${(a.risco![n] / totalRisco) * 100}%` }} />
              ))}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {a.risco!.baixo} baixo · {a.risco!.medio} médio · {a.risco!.alto} alto · média {pct(a.risco!.probabilidade_media)}
              {a.risco!.sem_dados ? ` · ${a.risco!.sem_dados} sem estimativa (não usam o Acadly)` : ""}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">É uma estimativa do modelo para orientar a turma, não uma previsão certa sobre ninguém.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-50 rounded-xl p-2.5"><p className="text-[11px] text-slate-600">Faltas por estudante</p><p className="font-extrabold text-slate-900">{num(a.faltas!.media)} <span className="text-xs font-semibold text-slate-600">/ {a.limite_faltas}</span></p></div>
            <div className="bg-rose-50 rounded-xl p-2.5"><p className="text-[11px] text-rose-800">Perto do limite</p><p className="font-extrabold text-rose-800">{a.faltas!.perto_do_limite} estudantes</p></div>
          </div>
          {!!a.notas?.length && (
            <div>
              <p className="text-xs font-bold text-slate-700 mb-1">Média das notas lançadas pela faculdade</p>
              <div className="flex flex-wrap gap-1.5">{a.notas.map((n) => <Selo key={n.avaliacao} cor="slate">{n.avaliacao}: {num(n.media)} ({n.lancadas})</Selo>)}</div>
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
      <p className="text-[11px] text-slate-600">{a?.usam_acadly !== undefined ? `${a.usam_acadly} usam o Acadly · ` : ""}{t.materiais} materiais · {t.avisos} avisos</p>
    </Card>
  );
}

// Lê o arquivo como base64 (o servidor confere tipo, assinatura e tamanho de novo).
const lerBase64 = (arquivo: File) => new Promise<string>((ok, erro) => {
  const leitor = new FileReader();
  leitor.onload = () => ok(String(leitor.result).replace(/^data:[^,]*;base64,/, ""));
  leitor.onerror = () => erro(new Error("Não consegui ler o arquivo."));
  leitor.readAsDataURL(arquivo);
});

function EnviarMaterial({ aberta, aoFechar, turmas, aoEnviar }: { aberta: boolean; aoFechar: () => void; turmas: TurmaProf[]; aoEnviar: () => void }) {
  const [turma, setTurma] = useState(String(turmas[0]?.id ?? ""));
  const [titulo, setTitulo] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const escolher = (f: File | null) => {
    setProblema(null);
    setArquivo(null);
    if (!f) return;
    const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
    if (!EXTENSOES.includes(ext)) return setProblema(ext === ".ppt" || ext === ".doc"
      ? `Arquivos ${ext} antigos não são aceitos. Salve como ${ext}x e envie de novo.`
      : "Envie um arquivo PDF, PowerPoint (.pptx) ou Word (.docx).");
    if (f.size > TAMANHO_MAXIMO) return setProblema("O arquivo passa de 10 MB.");
    setArquivo(f);
    if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120));
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arquivo) return setProblema("Escolha o arquivo do material.");
    setEnviando(true);
    try {
      const conteudo = await lerBase64(arquivo);
      const r = await api.post<{ trechos: number; aviso: string | null }>("/professor/materiais", {
        turma_id: Number(turma), titulo, arquivo: { nome: arquivo.name, tipo: arquivo.type, conteudo },
      });
      if (r.aviso) toast.warning(r.aviso);
      else toast.success(`Material enviado: ${r.trechos} trechos com texto. A turma recebeu um aviso.`);
      aoEnviar();
      aoFechar();
    } catch (err) {
      setProblema(mensagemDeErro(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Janela aberta={aberta} aoFechar={aoFechar} titulo="Enviar material da aula">
      <form onSubmit={enviar} className="space-y-3">
        <Selecao rotulo="Turma" value={turma} onChange={(e) => setTurma(e.target.value)} opcoes={turmas.map((t) => ({ valor: t.id, texto: `${t.disciplina} · ${t.codigo}` }))} />
        <label className="block">
          <span className="block text-xs font-semibold text-slate-700 mb-1">Arquivo (PDF, PowerPoint .pptx ou Word .docx, até 10 MB)</span>
          <input ref={entrada} type="file" accept=".pdf,.pptx,.docx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => escolher(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-teal-800 hover:file:bg-teal-100" />
        </label>
        {arquivo && <p className="text-xs text-slate-600">{arquivo.name} · {tamanhoArquivo(arquivo.size)}</p>}
        <Campo rotulo="Título do material" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} placeholder="Aula 13 · Revisão para a P2" />
        <p className="text-xs text-slate-600">O servidor confere o tipo e o tamanho do arquivo. O texto de cada página, slide ou parte vira busca, resumo e flashcards para a turma, sempre com a fonte.</p>
        {problema && <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2" role="alert">{problema}</p>}
        <Botao type="submit" className="w-full" carregando={enviando} disabled={!arquivo}><FileUp size={14} /> Enviar para a turma</Botao>
      </form>
    </Janela>
  );
}
