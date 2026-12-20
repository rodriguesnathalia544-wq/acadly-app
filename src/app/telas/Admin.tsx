// Administração do Acadly (equipe da plataforma, não a secretaria da faculdade).
// Quatro abas: contas do Acadly, solicitações LGPD, auditoria e a base de
// respostas do assistente. Registros acadêmicos (turmas, notas, faltas,
// espaços, contatos) são da faculdade e não aparecem aqui.
import { useState } from "react";
import { Plus, ShieldAlert, Trash2, UserCheck, UserX, Users } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { dataHora, relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { Abas, AreaTexto, Botao, Campo, Card, Carregando, cx, ErroCaixa, Janela, Selecao, Selo, Vazio } from "../ui";

type AbaAdmin = "usuarios" | "lgpd" | "auditoria" | "base";
const ABAS: { id: AbaAdmin; rotulo: string }[] = [
  { id: "usuarios", rotulo: "Usuários" },
  { id: "lgpd", rotulo: "LGPD" },
  { id: "auditoria", rotulo: "Auditoria" },
  { id: "base", rotulo: "Base do assistente" },
];
const PAPEIS: Record<string, string> = { estudante: "Estudante", professor: "Professor", administrador: "Administrador" };
const TIPOS_LGPD: Record<string, string> = { acesso: "acesso aos dados", correcao: "correção", exclusao: "exclusão da conta", portabilidade: "portabilidade" };

export default function Admin({ eu }: { eu: Eu }) {
  const [aba, setAba] = useState<AbaAdmin>("usuarios");
  return (
    <div className="space-y-4">
      <Abas abas={ABAS} atual={aba} aoMudar={setAba} />
      {aba === "usuarios" && <Usuarios eu={eu} />}
      {aba === "lgpd" && <Lgpd />}
      {aba === "auditoria" && <Auditoria />}
      {aba === "base" && <Base />}
    </div>
  );
}

const acao = async (fn: () => Promise<unknown>, sucesso: string, depois: () => void) => {
  try {
    await fn();
    toast.success(sucesso);
    depois();
  } catch (e) {
    toast.error(mensagemDeErro(e));
  }
};

// ─── Usuários ─────────────────────────────────────────────────────────────────

type Usuario = { id: string; nome: string; email: string; papel: string; ativo: boolean; criado_em: string; tem_login: boolean; pediu_exclusao: boolean };

function Usuarios({ eu }: { eu: Eu }) {
  const [papel, setPapel] = useState("");
  const [busca, setBusca] = useState("");
  const { dados, erro, carregando, recarregar } = useDados<Usuario[]>(`/admin/usuarios?papel=${papel}&busca=${encodeURIComponent(busca)}`);
  const alternar = (u: Usuario) =>
    acao(() => api.patch(`/admin/usuarios/${u.id}`, { ativo: !u.ativo }), u.ativo ? "Conta desativada e sessões encerradas." : "Conta reativada.", recarregar);
  const excluir = (u: Usuario) => {
    if (!window.confirm(`Excluir a conta de ${u.nome} no Acadly? Os dados dela no Acadly são apagados; o cadastro na faculdade continua. Isso não pode ser desfeito.`)) return;
    acao(() => api.del(`/admin/usuarios/${u.id}`), "Conta excluída do Acadly.", recarregar);
  };
  const contagem = (p: string) => (dados ?? []).filter((u) => u.papel === p).length;
  return (
    <div className="space-y-3">
      <div className="flex gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs text-slate-700">
        <Users size={16} className="flex-shrink-0 text-slate-600 mt-0.5" />
        <p>Contas do Acadly. Estudantes e professores se cadastram com o e-mail institucional e o papel vem do cadastro da faculdade, então não há validação de
          professores aqui. Você controla o acesso (ativar ou desativar) e exclui contas a pedido (LGPD).</p>
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        <Selecao rotulo="Papel" value={papel} onChange={(e) => setPapel(e.target.value)} className="w-44"
          opcoes={[{ valor: "", texto: "Todos" }, { valor: "estudante", texto: "Estudantes" }, { valor: "professor", texto: "Professores" }, { valor: "administrador", texto: "Administradores" }]} />
        <Campo rotulo="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou e-mail" className="flex-1 min-w-48" />
      </div>
      {dados && !papel && (
        <p className="text-xs text-slate-600">{contagem("estudante")} estudantes · {contagem("professor")} professores · {contagem("administrador")} administrador(es) · {dados.filter((u) => !u.ativo).length} desativada(s)</p>
      )}
      {carregando && !dados && <Carregando />}
      {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
      <Card className="divide-y divide-slate-100">
        {dados?.length === 0 && <Vazio titulo="Ninguém encontrado" />}
        {dados?.map((u) => (
          <div key={u.id} className={cx("p-3 flex flex-wrap items-center gap-3", !u.ativo && "opacity-70")}>
            <div className="flex-1 min-w-48">
              <p className="text-sm font-semibold text-slate-800">
                {u.nome} {!u.ativo && <Selo cor="vermelho">desativada</Selo>} {u.pediu_exclusao && <Selo cor="ambar">pediu exclusão</Selo>}
              </p>
              <p className="text-xs text-slate-600">{PAPEIS[u.papel] ?? u.papel} · {u.email} · desde {relativo(u.criado_em)}{u.tem_login ? "" : " · sem login"}</p>
            </div>
            {u.id !== eu.id && (
              <>
                <Botao tamanho="sm" variante="secundario" onClick={() => alternar(u)}>
                  {u.ativo ? <><UserX size={13} /> Desativar</> : <><UserCheck size={13} /> Reativar</>}
                </Botao>
                {u.papel !== "administrador" && <Botao tamanho="sm" variante="perigo" onClick={() => excluir(u)}><Trash2 size={13} /> Excluir</Botao>}
              </>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

// ─── LGPD ─────────────────────────────────────────────────────────────────────

type Pedido = {
  id: number; usuario_id: string | null; nome: string; email: string | null; papel: string | null; tipo: string; detalhes: string | null;
  status: string; criada_em: string; resolvida_em: string | null; resolvida_por: string | null;
};

function Lgpd() {
  const { dados, erro, carregando, recarregar } = useDados<Pedido[]>("/admin/lgpd");
  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const excluir = (p: Pedido) => {
    if (!p.usuario_id) return;
    if (!window.confirm(`Excluir a conta de ${p.nome} no Acadly e os dados ligados a ela? O cadastro na faculdade continua. Isso não pode ser desfeito.`)) return;
    acao(() => api.del(`/admin/usuarios/${p.usuario_id}`), "Conta excluída; a solicitação foi encerrada.", recarregar);
  };
  return (
    <Card className="divide-y divide-slate-100">
      {dados.length === 0 && <Vazio titulo="Nenhuma solicitação" icone={ShieldAlert} />}
      {dados.map((p) => (
        <div key={p.id} className="p-3 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <p className="text-sm font-semibold text-slate-800">{p.nome}{p.email && <span className="text-xs font-normal text-slate-600"> · {p.email}</span>}</p>
            <p className="text-xs text-slate-700">Pedido de <b>{TIPOS_LGPD[p.tipo] ?? p.tipo}</b> · {relativo(p.criada_em)}{p.detalhes ? ` · “${p.detalhes}”` : ""}</p>
            {p.resolvida_em && <p className="text-[11px] text-slate-600">Resolvida {relativo(p.resolvida_em)}{p.resolvida_por ? ` por ${p.resolvida_por}` : ""}</p>}
          </div>
          <Selo cor={p.status === "aberta" ? "ambar" : p.status === "atendida" ? "verde" : "vermelho"}>{p.status}</Selo>
          {p.status === "aberta" && (
            <>
              {p.tipo === "exclusao"
                ? <Botao tamanho="sm" variante="perigo" onClick={() => excluir(p)}><Trash2 size={13} /> Excluir conta</Botao>
                : <Botao tamanho="sm" onClick={() => acao(() => api.patch(`/admin/lgpd/${p.id}`, { status: "atendida" }), "Solicitação atendida; a pessoa foi notificada.", recarregar)}>Atender</Botao>}
              <Botao tamanho="sm" variante="secundario" onClick={() => acao(() => api.patch(`/admin/lgpd/${p.id}`, { status: "recusada" }), "Solicitação recusada.", recarregar)}>Recusar</Botao>
            </>
          )}
        </div>
      ))}
    </Card>
  );
}

// ─── Auditoria ────────────────────────────────────────────────────────────────

const TABELAS = ["aviso", "material", "solicitacao_reserva", "solicitacao_lgpd", "usuario", "base_conhecimento"];

function Auditoria() {
  const [entidade, setEntidade] = useState("");
  const { dados, erro, carregando, recarregar } = useDados<{ id: number; criado_em: string; usuario: string | null; acao: string; entidade: string; entidade_id: string; detalhes: Record<string, string> }[]>(
    `/admin/auditoria?limite=150${entidade ? `&entidade=${entidade}` : ""}`);
  return (
    <div className="space-y-3">
      <Selecao rotulo="Tabela" value={entidade} onChange={(e) => setEntidade(e.target.value)} className="w-56"
        opcoes={[{ valor: "", texto: "Todas" }, ...TABELAS.map((t) => ({ valor: t, texto: t }))]} />
      {carregando && !dados && <Carregando />}
      {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
      <Card className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-left text-slate-600 border-b border-slate-100"><th className="p-2">Quando</th><th className="p-2">Quem</th><th className="p-2">Ação</th><th className="p-2">Tabela</th><th className="p-2">Registro</th><th className="p-2">Detalhes</th></tr></thead>
          <tbody>
            {dados?.map((l) => (
              <tr key={l.id} className="border-b border-slate-50 text-slate-800">
                <td className="p-2 whitespace-nowrap">{dataHora(l.criado_em)}</td><td className="p-2">{l.usuario ?? "–"}</td><td className="p-2">{l.acao}</td>
                <td className="p-2">{l.entidade}</td><td className="p-2 tabular-nums">{l.entidade_id}</td>
                <td className="p-2 text-slate-600">{Object.entries(l.detalhes ?? {}).map(([k, v]) => `${k}: ${v}`).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {dados?.length === 0 && <Vazio titulo="Nada registrado ainda" />}
      </Card>
      <p className="text-[11px] text-slate-600">O registro é feito por gatilhos no banco: avisos, materiais, pedidos de reserva, solicitações LGPD, base do assistente e mudanças em contas ficam com quem fez e quando.</p>
    </div>
  );
}

// ─── Base de conhecimento ─────────────────────────────────────────────────────

type ItemBase = { id: number; categoria: string; palavras_chave: string[]; resposta: string; ativo: boolean; atualizado_em: string; atualizado_por: string | null };

function Base() {
  const { dados, erro, carregando, recarregar } = useDados<ItemBase[]>("/admin/base");
  const [editando, setEditando] = useState<ItemBase | "novo" | null>(null);
  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-700">Respostas da plataforma que o assistente usa quando a pergunta não é sobre os dados do estudante. O assistente funciona por regras e busca, sem IA generativa.</p>
        <Botao tamanho="sm" onClick={() => setEditando("novo")}><Plus size={13} /> Nova resposta</Botao>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {dados.map((b) => (
          <Card key={b.id} className={cx("p-4", !b.ativo && "opacity-60")}>
            <div className="flex items-start justify-between gap-2">
              <p className="font-bold text-slate-800 text-sm">{b.categoria} {!b.ativo && <Selo>inativa</Selo>}</p>
              <Botao tamanho="sm" variante="fantasma" onClick={() => setEditando(b)}>Editar</Botao>
            </div>
            <p className="text-sm text-slate-700 mt-1">{b.resposta}</p>
            <div className="flex flex-wrap gap-1 mt-2">{b.palavras_chave.map((k) => <Selo key={k} cor="violeta">{k}</Selo>)}</div>
            <p className="text-[11px] text-slate-600 mt-2">Atualizada {relativo(b.atualizado_em)}{b.atualizado_por ? ` por ${b.atualizado_por}` : ""}</p>
          </Card>
        ))}
      </div>
      {editando && <EditarBase item={editando === "novo" ? null : editando} aoFechar={() => { setEditando(null); recarregar(); }} />}
    </div>
  );
}

function EditarBase({ item, aoFechar }: { item: ItemBase | null; aoFechar: () => void }) {
  const [categoria, setCategoria] = useState(item?.categoria ?? "");
  const [palavras, setPalavras] = useState(item?.palavras_chave.join(", ") ?? "");
  const [resposta, setResposta] = useState(item?.resposta ?? "");
  const [ativo, setAtivo] = useState(item?.ativo ?? true);
  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    const corpo = { categoria, palavras_chave: palavras, resposta, ativo };
    acao(() => (item ? api.patch(`/admin/base/${item.id}`, corpo) : api.post("/admin/base", corpo)), "Resposta salva.", aoFechar);
  };
  const apagar = () => item && window.confirm("Apagar esta resposta?") && acao(() => api.del(`/admin/base/${item.id}`), "Resposta apagada.", aoFechar);
  return (
    <Janela aberta aoFechar={aoFechar} titulo={item ? "Editar resposta" : "Nova resposta"}>
      <form onSubmit={salvar} className="space-y-3">
        <Campo rotulo="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} required maxLength={60} />
        <Campo rotulo="Palavras-chave" value={palavras} onChange={(e) => setPalavras(e.target.value)} required dica="Separe por vírgula. O assistente procura essas palavras na pergunta (sem acento)." />
        <AreaTexto rotulo="Resposta" value={resposta} onChange={(e) => setResposta(e.target.value)} required maxLength={1500} />
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="accent-indigo-600" /> Ativa</label>
        <div className="flex gap-2">
          <Botao type="submit" className="flex-1">Salvar</Botao>
          {item && <Botao type="button" variante="perigo" onClick={apagar}><Trash2 size={14} /></Botao>}
        </div>
      </form>
    </Janela>
  );
}
