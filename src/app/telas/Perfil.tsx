// Perfil e privacidade: dados da conta (vindos do cadastro da faculdade, sem
// edição), exportação dos próprios dados em planilha e solicitações LGPD.
import { useState } from "react";
import { Download, FileText, Landmark, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, baixarArquivo, mensagemDeErro, type Eu, type TipoLgpd } from "@/lib/api";
import { relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { rotuloPapel } from "../Shell";
import { AreaTexto, Botao, Card, Secao, Selecao, Selo } from "../ui";

type Solicitacao = { id: number; tipo: TipoLgpd; detalhes: string | null; status: "aberta" | "atendida" | "recusada"; criada_em: string };
const TIPOS: Record<TipoLgpd, string> = {
  acesso: "Acesso aos meus dados",
  exclusao: "Exclusão da minha conta do Acadly",
  correcao: "Correção de dados",
  portabilidade: "Portabilidade",
};
const EXPLICACAO: Record<TipoLgpd, string> = {
  acesso: "O administrador confirma o que o Acadly guarda sobre você. O botão Exportar meus dados já baixa uma cópia na hora.",
  exclusao: "Apaga a sua conta e os seus dados no Acadly (tarefas, compromissos, sessões de estudo, perguntas). O seu cadastro na faculdade não muda.",
  correcao: "Corrige um dado da conta da plataforma.",
  portabilidade: "Entrega os dados num formato para levar a outro serviço.",
};

export default function Perfil({ eu, sair }: { eu: Eu; sair: () => void }) {
  const solicitacoes = useDados<Solicitacao[]>("/eu/solicitacoes");
  const [tipo, setTipo] = useState<TipoLgpd>(eu.tipos_lgpd[0] ?? "acesso");
  const [detalhes, setDetalhes] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [baixando, setBaixando] = useState(false);

  const solicitar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tipo === "exclusao" && !window.confirm("Pedir a exclusão da sua conta do Acadly? Quando o administrador atender, você perde o acesso e os dados guardados aqui.")) return;
    setEnviando(true);
    try {
      await api.post("/eu/solicitacoes", { tipo, detalhes: detalhes || null });
      toast.success("Solicitação enviada ao administrador do Acadly.");
      setDetalhes("");
      solicitacoes.recarregar();
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setEnviando(false);
    }
  };

  const exportar = async () => {
    setBaixando(true);
    try {
      await baixarArquivo("/eu/dados", "acadly-meus-dados.xlsx");
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setBaixando(false);
    }
  };

  const dados: [string, string | number | null][] = eu.papel === "estudante"
    ? [["RA", eu.ra], ["Curso", eu.curso], ["Semestre", eu.semestre_atual ? `${eu.semestre_atual}º` : null], ["Período letivo", eu.periodo]]
    : eu.papel === "professor"
      ? [["Registro docente", eu.registro], ["Período letivo", eu.periodo]]
      : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <div className="space-y-5">
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center">{eu.nome.split(" ").slice(0, 2).map((p) => p[0]).join("")}</div>
            <div className="min-w-0">
              <p className="font-bold text-slate-800">{eu.nome}</p>
              <p className="text-xs text-slate-600 truncate">{eu.email}</p>
              <div className="mt-1"><Selo cor="indigo">{rotuloPapel(eu)}</Selo></div>
            </div>
          </div>
          {dados.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm border-t border-slate-100 pt-3">
              {dados.map(([rotulo, valor]) => (
                <div key={rotulo}>
                  <dt className="text-xs font-semibold text-slate-600">{rotulo}</dt>
                  <dd className="text-slate-800">{valor ?? "—"}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-4 flex gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
            <Landmark size={15} className="flex-shrink-0 text-slate-600 mt-0.5" />
            <p>{eu.papel === "administrador"
              ? "Conta da equipe da plataforma, sem vínculo acadêmico."
              : "Nome, e-mail, RA, curso e semestre vêm do cadastro da faculdade e não são editados no Acadly. Se algo estiver errado, procure a Secretaria Acadêmica."}</p>
          </div>
        </Card>

        <Botao variante="secundario" onClick={sair} className="w-full md:w-auto"><LogOut size={15} /> Sair da conta</Botao>
      </div>

      <div className="space-y-5">
        <Card className="p-4">
          <div className="flex gap-3">
            <ShieldCheck size={20} className="text-emerald-700 flex-shrink-0" />
            <div className="text-sm text-slate-700 space-y-2">
              <p className="font-bold text-slate-800">Seus dados e a LGPD</p>
              {eu.papel === "estudante" ? (
                <p>O Acadly consulta no sistema da faculdade as suas matrículas, notas, faltas e horas complementares, sem alterar nada. Guarda só o que é seu
                  aqui: tarefas, compromissos, sessões de estudo e perguntas ao assistente. O risco de reprovação é uma estimativa calculada com esses dados e só
                  você vê o seu. O professor vê apenas números da turma inteira, e só em turmas com 5 ou mais estudantes.</p>
              ) : eu.papel === "professor" ? (
                <p>O Acadly consulta no cadastro da faculdade as turmas que você leciona. Guarda os avisos e materiais que você publica, seus compromissos e
                  seus pedidos de reserva. Você vê apenas números agregados das turmas, nunca notas ou faltas de um estudante.</p>
              ) : (
                <p>Sua conta guarda as ações que você faz na administração (registradas na auditoria). O administrador não vê notas, faltas ou matrículas.</p>
              )}
              <Botao variante="secundario" tamanho="sm" onClick={exportar} carregando={baixando}><Download size={13} /> Exportar meus dados (planilha .xlsx)</Botao>
              <p className="text-xs text-slate-600">A planilha traz só os seus dados, uma aba por assunto.</p>
            </div>
          </div>
        </Card>

        <Secao titulo="Solicitações ao administrador">
          <Card className="p-4 space-y-3">
            <form onSubmit={solicitar} className="space-y-3">
              <Selecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoLgpd)}
                opcoes={eu.tipos_lgpd.map((t) => ({ valor: t, texto: TIPOS[t] }))} />
              <p className="text-xs text-slate-600">{EXPLICACAO[tipo]}</p>
              <AreaTexto rotulo="Detalhes (opcional)" value={detalhes} onChange={(e) => setDetalhes(e.target.value)} maxLength={1000} />
              <Botao type="submit" tamanho="sm" carregando={enviando}><FileText size={13} /> Enviar solicitação</Botao>
            </form>
            {solicitacoes.dados && solicitacoes.dados.length > 0 && (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {solicitacoes.dados.map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-800">{TIPOS[s.tipo] ?? s.tipo}<span className="text-xs text-slate-600"> · {relativo(s.criada_em)}</span></span>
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
