// Perfil e privacidade: dados da conta, pedido de perfil de professor e LGPD
// (exportar os próprios dados e abrir solicitações).
import { useEffect, useState } from "react";
import { Download, FileText, GraduationCap, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { rotuloPapel } from "../Shell";
import { AreaTexto, Botao, Campo, Card, Secao, Selecao, Selo } from "../ui";

type Solicitacao = { id: number; tipo: string; detalhes: string | null; status: "aberta" | "atendida" | "recusada"; criada_em: string };
const TIPOS = { acesso: "Acesso aos meus dados", correcao: "Correção de dados", exclusao: "Exclusão da conta", portabilidade: "Portabilidade" };

export default function Perfil({ eu, recarregar, sair }: { eu: Eu; recarregar: () => void; sair: () => void }) {
  const [nome, setNome] = useState(eu.nome);
  const [ra, setRa] = useState(eu.ra ?? "");
  const [curso, setCurso] = useState(String(eu.curso_id ?? ""));
  const [semestre, setSemestre] = useState(String(eu.semestre_atual ?? ""));
  const [salvando, setSalvando] = useState(false);
  const [cursos, setCursos] = useState<{ id: number; nome: string }[]>([]);
  const solicitacoes = useDados<Solicitacao[]>("/eu/solicitacoes");
  const [tipo, setTipo] = useState("acesso");
  const [detalhes, setDetalhes] = useState("");

  useEffect(() => {
    api.get("/cursos").then(setCursos).catch(() => {});
  }, []);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      const corpo: Record<string, unknown> = { nome, curso_id: curso ? Number(curso) : null, semestre_atual: semestre ? Number(semestre) : null };
      if (!eu.ra && ra.trim()) corpo.ra = ra.trim();
      await api.patch("/eu", corpo);
      toast.success("Perfil atualizado.");
      recarregar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };
  const pedirProfessor = async () => {
    if (!window.confirm("Trocar esta conta para o perfil de professor? Você deixa de ver as telas de estudante e espera a validação do administrador.")) return;
    try {
      const r = await api.post("/eu/perfil-professor");
      toast.success(r.mensagem);
      recarregar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    }
  };
  const solicitar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/eu/solicitacoes", { tipo, detalhes: detalhes || null });
      toast.success("Solicitação enviada ao administrador.");
      setDetalhes("");
      solicitacoes.recarregar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <div className="space-y-5">
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center">{eu.nome.split(" ").slice(0, 2).map((p) => p[0]).join("")}</div>
            <div>
              <p className="font-bold text-slate-800">{eu.nome}</p>
              <p className="text-xs text-slate-600">{eu.email}</p>
              <div className="mt-1"><Selo cor="indigo">{rotuloPapel(eu)}</Selo></div>
            </div>
          </div>
          <form onSubmit={salvar} className="space-y-3">
            <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={100} />
            {eu.papel === "estudante" && (
              <>
                <Campo rotulo="RA" value={ra} onChange={(e) => setRa(e.target.value)} disabled={!!eu.ra} maxLength={20}
                  dica={eu.ra ? "Depois de salvo, só o administrador altera o RA." : "Opcional. Depois de salvo, só o administrador altera."} />
                <div className="grid grid-cols-2 gap-3">
                  <Selecao rotulo="Curso" value={curso} onChange={(e) => setCurso(e.target.value)}
                    opcoes={[{ valor: "", texto: "Não informado" }, ...cursos.map((c) => ({ valor: c.id, texto: c.nome }))]} />
                  <Selecao rotulo="Semestre" value={semestre} onChange={(e) => setSemestre(e.target.value)}
                    opcoes={[{ valor: "", texto: "–" }, ...Array.from({ length: 12 }, (_, i) => ({ valor: i + 1, texto: `${i + 1}º` }))]} />
                </div>
              </>
            )}
            <Botao type="submit" carregando={salvando}>Salvar</Botao>
          </form>
        </Card>

        {eu.papel === "estudante" && (
          <Card className="p-4">
            <div className="flex gap-3">
              <GraduationCap size={20} className="text-teal-700 flex-shrink-0" />
              <div className="text-sm text-slate-700">
                <p className="font-bold text-slate-800">É professor?</p>
                <p className="mt-1">Peça o perfil de professor para publicar materiais e avaliações nas suas turmas. O administrador valida antes de liberar.</p>
                <Botao variante="secundario" tamanho="sm" className="mt-3" onClick={pedirProfessor}>Pedir perfil de professor</Botao>
              </div>
            </div>
          </Card>
        )}

        <Botao variante="secundario" onClick={sair} className="w-full md:w-auto"><LogOut size={15} /> Sair da conta</Botao>
      </div>

      <div className="space-y-5">
        <Card className="p-4">
          <div className="flex gap-3">
            <ShieldCheck size={20} className="text-emerald-700 flex-shrink-0" />
            <div className="text-sm text-slate-700 space-y-2">
              <p className="font-bold text-slate-800">Seus dados e a LGPD</p>
              <p>O Acadly guarda só o que você registra: notas, faltas, tarefas, horas de estudo e atividades. O risco de reprovação é calculado com esses dados e só você vê o seu. O professor vê apenas números da turma inteira, e só em turmas com 5 ou mais estudantes.</p>
              <a href="/api/eu/dados" download className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"><Download size={15} /> Exportar meus dados (JSON)</a>
            </div>
          </div>
        </Card>

        <Secao titulo="Solicitações ao administrador">
          <Card className="p-4 space-y-3">
            <form onSubmit={solicitar} className="space-y-3">
              <Selecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} opcoes={Object.entries(TIPOS).map(([valor, texto]) => ({ valor, texto }))} />
              <AreaTexto rotulo="Detalhes (opcional)" value={detalhes} onChange={(e) => setDetalhes(e.target.value)} maxLength={1000} />
              <Botao type="submit" tamanho="sm"><FileText size={13} /> Enviar solicitação</Botao>
            </form>
            {solicitacoes.dados && solicitacoes.dados.length > 0 && (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {solicitacoes.dados.map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-800">{TIPOS[s.tipo as keyof typeof TIPOS] ?? s.tipo}<span className="text-xs text-slate-600"> · {relativo(s.criada_em)}</span></span>
                    <Selo cor={s.status === "aberta" ? "ambar" : s.status === "atendida" ? "verde" : "vermelho"}>{s.status}</Selo>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Secao>
      </div>
    </div>
  );
}
