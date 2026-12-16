// Administração da plataforma (equipe do Acadly, não a secretaria da faculdade).
import { useState } from "react";
import { Brain, CheckCircle2, Megaphone, Plus, ShieldAlert, Trash2, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { api, mensagemDeErro, type Eu } from "@/lib/api";
import { dataHora, num, pct, relativo } from "@/lib/formato";
import { useDados } from "@/lib/usarDados";
import { PublicarAviso } from "./Alertas";
import { Abas, AreaTexto, Botao, Campo, Card, Carregando, cx, ErroCaixa, Janela, Selecao, Selo, Vazio } from "../ui";

type AbaAdmin = "geral" | "usuarios" | "turmas" | "base" | "espacos" | "lgpd" | "auditoria";
const ABAS: { id: AbaAdmin; rotulo: string }[] = [
  { id: "geral", rotulo: "Visão geral" },
  { id: "usuarios", rotulo: "Usuários" },
  { id: "turmas", rotulo: "Turmas" },
  { id: "base", rotulo: "Base do assistente" },
  { id: "espacos", rotulo: "Espaços e contatos" },
  { id: "lgpd", rotulo: "LGPD" },
  { id: "auditoria", rotulo: "Auditoria" },
];

export default function Admin({ eu }: { eu: Eu }) {
  const [aba, setAba] = useState<AbaAdmin>("geral");
  return (
    <div className="space-y-4">
      <Abas abas={ABAS} atual={aba} aoMudar={setAba} />
      {aba === "geral" && <Geral eu={eu} irPara={setAba} />}
      {aba === "usuarios" && <Usuarios eu={eu} />}
      {aba === "turmas" && <Turmas />}
      {aba === "base" && <Base />}
      {aba === "espacos" && <EspacosContatos />}
      {aba === "lgpd" && <Lgpd />}
      {aba === "auditoria" && <Auditoria />}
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

// ─── Visão geral ──────────────────────────────────────────────────────────────

function Geral({ eu, irPara }: { eu: Eu; irPara: (a: AbaAdmin) => void }) {
  const { dados, erro, carregando, recarregar } = useDados<any>("/admin/resumo");
  const [aviso, setAviso] = useState(false);
  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const total = (dados.risco?.baixo ?? 0) + (dados.risco?.medio ?? 0) + (dados.risco?.alto ?? 0);
  const m = dados.modelo;
  const metrica = (v: "A" | "B", k: string) => { const x = m?.metricas?.[v]?.[k]; return typeof x === "number" ? x : x?.media ?? null; };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["Estudantes", dados.estudantes], ["Professores", dados.professores], ["Turmas no período", dados.turmas], ["Perguntas ao assistente (7 dias)", dados.perguntas_7d],
          ["Reservas hoje", dados.reservas_hoje], ["Materiais publicados", dados.materiais],
        ].map(([r, v]) => (
          <Card key={r as string} className="p-3"><p className="text-xs text-slate-600 font-semibold">{r}</p><p className="text-2xl font-extrabold text-slate-900">{v}</p></Card>
        ))}
        <button onClick={() => irPara("usuarios")} className={cx("rounded-2xl p-3 text-left border", dados.professores_pendentes ? "bg-amber-50 border-amber-300" : "bg-white border-slate-200")}>
          <p className="text-xs font-semibold text-amber-900">Professores aguardando validação</p><p className="text-2xl font-extrabold text-amber-900">{dados.professores_pendentes}</p>
        </button>
        <button onClick={() => irPara("lgpd")} className={cx("rounded-2xl p-3 text-left border", dados.lgpd_abertas ? "bg-rose-50 border-rose-300" : "bg-white border-slate-200")}>
          <p className="text-xs font-semibold text-rose-900">Solicitações LGPD abertas</p><p className="text-2xl font-extrabold text-rose-900">{dados.lgpd_abertas}</p>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <p className="font-bold text-slate-800 text-sm mb-2">Risco nas matrículas do período (todas as turmas)</p>
          <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
            {total > 0 && (["baixo", "medio", "alto"] as const).map((n) => (
              <div key={n} className={n === "baixo" ? "bg-emerald-500" : n === "medio" ? "bg-amber-400" : "bg-rose-500"} style={{ width: `${(dados.risco[n] / total) * 100}%` }} />
            ))}
          </div>
          <p className="text-xs text-slate-600 mt-1.5">{dados.risco?.baixo} baixo · {dados.risco?.medio} médio · {dados.risco?.alto} alto (só totais, sem identificar estudantes)</p>
          <Botao variante="secundario" tamanho="sm" className="mt-4" onClick={() => setAviso(true)}><Megaphone size={13} /> Publicar aviso para todos</Botao>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-2"><Brain size={16} className="text-violet-700" /><p className="font-bold text-slate-800 text-sm">Modelo preditivo ativo</p></div>
          {m ? (
            <div className="text-sm text-slate-700 space-y-1 [overflow-wrap:anywhere]">
              <p><b>{m.nome}</b> · versão {m.versao}</p>
              <p className="text-xs">{m.algoritmo}</p>
              <p className="text-xs">Base: {m.base_treino}</p>
              <p className="text-xs">Treinado em {dataHora(m.treinado_em)}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(["A", "B"] as const).map((v) => <Selo key={v} cor="violeta">Modelo {v}: ROC-AUC {num(metrica(v, "roc_auc"), 2)} · recall {pct(metrica(v, "recall"))}</Selo>)}
              </div>
            </div>
          ) : <p className="text-sm text-slate-600">Nenhum modelo carregado.</p>}
        </Card>
      </div>
      <PublicarAviso aberto={aviso} aoFechar={() => setAviso(false)} eu={eu} aoPublicar={() => {}} />
    </div>
  );
}

// ─── Usuários ─────────────────────────────────────────────────────────────────

type Usuario = { id: string; nome: string; email: string; papel: string; ra: string | null; professor_validado: boolean; ativo: boolean; criado_em: string; tem_login: boolean };

function Usuarios({ eu }: { eu: Eu }) {
  const [papel, setPapel] = useState("professor");
  const [busca, setBusca] = useState("");
  const { dados, erro, carregando, recarregar } = useDados<Usuario[]>(`/admin/usuarios?papel=${papel}&busca=${encodeURIComponent(busca)}`);
  const atualizar = (u: Usuario, corpo: Record<string, unknown>, msg: string) => acao(() => api.patch(`/admin/usuarios/${u.id}`, corpo), msg, recarregar);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-end">
        <Selecao rotulo="Papel" value={papel} onChange={(e) => setPapel(e.target.value)} className="w-44"
          opcoes={[{ valor: "professor", texto: "Professores" }, { valor: "estudante", texto: "Estudantes" }, { valor: "administrador", texto: "Administradores" }, { valor: "", texto: "Todos" }]} />
        <Campo rotulo="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou e-mail" className="flex-1 min-w-48" />
      </div>
      {carregando && !dados && <Carregando />}
      {erro && <ErroCaixa erro={erro} tentar={recarregar} />}
      <Card className="divide-y divide-slate-100">
        {dados?.length === 0 && <Vazio titulo="Ninguém encontrado" />}
        {dados?.map((u) => (
          <div key={u.id} className={cx("p-3 flex flex-wrap items-center gap-3", !u.ativo && "opacity-60")}>
            <div className="flex-1 min-w-48">
              <p className="text-sm font-semibold text-slate-800">{u.nome} {!u.ativo && <Selo cor="vermelho">desativado</Selo>}</p>
              <p className="text-xs text-slate-600">{u.email}{u.ra ? ` · RA ${u.ra}` : ""} · desde {relativo(u.criado_em)}{u.tem_login ? "" : " · sem login"}</p>
            </div>
            {u.papel === "professor" && (u.professor_validado
              ? <Selo cor="verde"><CheckCircle2 size={11} /> validado</Selo>
              : <Botao tamanho="sm" onClick={() => atualizar(u, { professor_validado: true }, `${u.nome} validado como professor.`)}><UserCheck size={13} /> Validar</Botao>)}
            {u.papel === "professor" && u.professor_validado && (
              <Botao tamanho="sm" variante="secundario" onClick={() => atualizar(u, { professor_validado: false }, "Validação retirada.")}>Retirar validação</Botao>
            )}
            {u.id !== eu.id && (
              <Botao tamanho="sm" variante="secundario" onClick={() => atualizar(u, { ativo: !u.ativo }, u.ativo ? "Conta desativada e sessões encerradas." : "Conta reativada.")}>
                {u.ativo ? <><UserX size={13} /> Desativar</> : "Reativar"}
              </Botao>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

// ─── Turmas ───────────────────────────────────────────────────────────────────

type TurmaAdmin = { id: number; disciplina: string; sigla: string; codigo: string; codigo_convite: string; professor_id: string | null; professor: string | null; alunos: number; representantes: string[] };

function Turmas() {
  const { dados, erro, carregando, recarregar } = useDados<TurmaAdmin[]>("/admin/turmas");
  const professores = useDados<Usuario[]>("/admin/usuarios?papel=professor");
  const [alunosDe, setAlunosDe] = useState<TurmaAdmin | null>(null);
  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const opcoes = [{ valor: "", texto: "Sem professor" }, ...(professores.dados ?? []).filter((p) => p.ativo).map((p) => ({ valor: p.id, texto: `${p.nome}${p.professor_validado ? "" : " (não validado)"}` }))];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {dados.map((t) => (
        <Card key={t.id} className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-slate-900 text-sm">{t.disciplina}</p>
              <p className="text-xs text-slate-600">Turma {t.codigo} · código {t.codigo_convite} · {t.alunos} estudantes</p>
            </div>
          </div>
          <Selecao rotulo="Professor responsável" value={t.professor_id ?? ""} opcoes={opcoes}
            onChange={(e) => acao(() => api.patch(`/admin/turmas/${t.id}`, { professor_id: e.target.value || null }), "Professor da turma atualizado.", recarregar)} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-700">Representante: {t.representantes.length ? t.representantes.join(", ") : "nenhum"}</p>
            <Botao tamanho="sm" variante="secundario" onClick={() => setAlunosDe(t)}>Escolher</Botao>
          </div>
        </Card>
      ))}
      {alunosDe && <Representantes turma={alunosDe} aoFechar={() => { setAlunosDe(null); recarregar(); }} />}
    </div>
  );
}

function Representantes({ turma, aoFechar }: { turma: TurmaAdmin; aoFechar: () => void }) {
  const { dados, carregando, recarregar } = useDados<{ matricula_id: number; nome: string; ra: string | null; representante: boolean }[]>(`/admin/turmas/${turma.id}/alunos`);
  return (
    <Janela aberta aoFechar={aoFechar} titulo={`Representantes · ${turma.disciplina} (${turma.codigo})`}>
      {carregando && !dados && <Carregando />}
      <ul className="divide-y divide-slate-100 max-h-[60dvh] overflow-y-auto">
        {dados?.map((a) => (
          <li key={a.matricula_id} className="py-2 flex items-center gap-2">
            <span className="flex-1 text-sm text-slate-800">{a.nome}{a.ra ? <span className="text-xs text-slate-600"> · RA {a.ra}</span> : null}</span>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <input type="checkbox" className="accent-indigo-600" checked={a.representante}
                onChange={(e) => acao(() => api.patch(`/admin/matriculas/${a.matricula_id}`, { representante: e.target.checked }), "Representante atualizado.", recarregar)} />
              representante
            </label>
          </li>
        ))}
      </ul>
    </Janela>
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
        <p className="text-sm text-slate-700">Respostas institucionais que o assistente usa quando a pergunta não é sobre os dados do estudante.</p>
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

// ─── Espaços e contatos ───────────────────────────────────────────────────────

function EspacosContatos() {
  const espacos = useDados<{ id: number; nome: string; tipo: string; capacidade: number; bloco: string | null; abre: string; fecha: string; ativo: boolean; reservas_futuras: number }[]>("/admin/espacos");
  const contatos = useDados<{ id: number; nome: string; setor: string; telefone: string | null; email: string | null; ativo: boolean }[]>("/admin/contatos");
  const [novoEspaco, setNovoEspaco] = useState(false);
  const [novoContato, setNovoContato] = useState(false);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2"><p className="font-bold text-slate-800 text-sm">Espaços reserváveis</p><Botao tamanho="sm" onClick={() => setNovoEspaco(true)}><Plus size={13} /> Novo</Botao></div>
        <ul className="divide-y divide-slate-100">
          {espacos.dados?.map((e) => (
            <li key={e.id} className={cx("py-2 flex items-center gap-2", !e.ativo && "opacity-60")}>
              <div className="flex-1"><p className="text-sm font-semibold text-slate-800">{e.nome}</p><p className="text-xs text-slate-600">{e.capacidade} pessoas · {e.abre}–{e.fecha} · {e.reservas_futuras} reservas futuras</p></div>
              <Botao tamanho="sm" variante="secundario" onClick={() => acao(() => api.patch(`/admin/espacos/${e.id}`, { ativo: !e.ativo }), e.ativo ? "Espaço desativado." : "Espaço reativado.", espacos.recarregar)}>{e.ativo ? "Desativar" : "Reativar"}</Botao>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2"><p className="font-bold text-slate-800 text-sm">Guia de contatos</p><Botao tamanho="sm" onClick={() => setNovoContato(true)}><Plus size={13} /> Novo</Botao></div>
        <ul className="divide-y divide-slate-100">
          {contatos.dados?.map((c) => (
            <li key={c.id} className={cx("py-2 flex items-center gap-2", !c.ativo && "opacity-60")}>
              <div className="flex-1"><p className="text-sm font-semibold text-slate-800">{c.nome}</p><p className="text-xs text-slate-600">{c.setor}{c.telefone ? ` · ${c.telefone}` : ""}{c.email ? ` · ${c.email}` : ""}</p></div>
              <Botao tamanho="sm" variante="secundario" onClick={() => acao(() => api.patch(`/admin/contatos/${c.id}`, { ativo: !c.ativo }), c.ativo ? "Contato ocultado." : "Contato reativado.", contatos.recarregar)}>{c.ativo ? "Ocultar" : "Mostrar"}</Botao>
            </li>
          ))}
        </ul>
      </Card>
      {novoEspaco && <NovoEspaco aoFechar={() => { setNovoEspaco(false); espacos.recarregar(); }} />}
      {novoContato && <NovoContato aoFechar={() => { setNovoContato(false); contatos.recarregar(); }} />}
    </div>
  );
}

function NovoEspaco({ aoFechar }: { aoFechar: () => void }) {
  const [f, setF] = useState({ nome: "", tipo: "sala_estudo", capacidade: "10", bloco: "", abre: "08:00", fecha: "22:00" });
  const muda = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Janela aberta aoFechar={aoFechar} titulo="Novo espaço">
      <form onSubmit={(e) => { e.preventDefault(); acao(() => api.post("/admin/espacos", { ...f, capacidade: Number(f.capacidade) }), "Espaço criado.", aoFechar); }} className="space-y-3">
        <Campo rotulo="Nome" value={f.nome} onChange={muda("nome")} required maxLength={80} />
        <div className="grid grid-cols-2 gap-3">
          <Selecao rotulo="Tipo" value={f.tipo} onChange={muda("tipo")} opcoes={[{ valor: "laboratorio", texto: "Laboratório" }, { valor: "sala_estudo", texto: "Sala de estudos" }, { valor: "sala_reuniao", texto: "Sala de reuniões" }]} />
          <Campo rotulo="Capacidade" type="number" min={1} value={f.capacidade} onChange={muda("capacidade")} required />
          <Campo rotulo="Abre" type="time" value={f.abre} onChange={muda("abre")} required />
          <Campo rotulo="Fecha" type="time" value={f.fecha} onChange={muda("fecha")} required />
        </div>
        <Campo rotulo="Bloco (opcional)" value={f.bloco} onChange={muda("bloco")} maxLength={10} />
        <Botao type="submit" className="w-full">Criar</Botao>
      </form>
    </Janela>
  );
}

function NovoContato({ aoFechar }: { aoFechar: () => void }) {
  const [f, setF] = useState({ nome: "", setor: "", telefone: "", ramal: "", email: "", horario: "" });
  const muda = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Janela aberta aoFechar={aoFechar} titulo="Novo contato">
      <form onSubmit={(e) => { e.preventDefault(); acao(() => api.post("/admin/contatos", f), "Contato criado.", aoFechar); }} className="space-y-3">
        <Campo rotulo="Nome" value={f.nome} onChange={muda("nome")} required maxLength={100} />
        <Campo rotulo="Setor" value={f.setor} onChange={muda("setor")} required maxLength={60} />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Telefone" value={f.telefone} onChange={muda("telefone")} maxLength={30} />
          <Campo rotulo="Ramal" value={f.ramal} onChange={muda("ramal")} maxLength={10} />
        </div>
        <Campo rotulo="E-mail" type="email" value={f.email} onChange={muda("email")} maxLength={120} />
        <Campo rotulo="Horário" value={f.horario} onChange={muda("horario")} maxLength={60} placeholder="Seg–Sex 9h–18h" />
        <Botao type="submit" className="w-full">Criar</Botao>
      </form>
    </Janela>
  );
}

// ─── LGPD ─────────────────────────────────────────────────────────────────────

type Pedido = { id: number; usuario_id: string; nome: string; email: string; tipo: string; detalhes: string | null; status: string; criada_em: string; resolvida_em: string | null; resolvida_por: string | null };

function Lgpd() {
  const { dados, erro, carregando, recarregar } = useDados<Pedido[]>("/admin/lgpd");
  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const excluir = (p: Pedido) => {
    if (!window.confirm(`Excluir a conta de ${p.nome} e todos os dados ligados a ela? Isso não pode ser desfeito.`)) return;
    acao(() => api.del(`/admin/usuarios/${p.usuario_id}`), "Conta excluída.", recarregar);
  };
  return (
    <Card className="divide-y divide-slate-100">
      {dados.length === 0 && <Vazio titulo="Nenhuma solicitação" icone={ShieldAlert} />}
      {dados.map((p) => (
        <div key={p.id} className="p-3 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <p className="text-sm font-semibold text-slate-800">{p.nome} <span className="text-xs font-normal text-slate-600">· {p.email}</span></p>
            <p className="text-xs text-slate-700">Pedido de <b>{p.tipo}</b> · {relativo(p.criada_em)}{p.detalhes ? ` · “${p.detalhes}”` : ""}</p>
            {p.resolvida_em && <p className="text-[11px] text-slate-600">Resolvida {relativo(p.resolvida_em)}{p.resolvida_por ? ` por ${p.resolvida_por}` : ""}</p>}
          </div>
          <Selo cor={p.status === "aberta" ? "ambar" : p.status === "atendida" ? "verde" : "vermelho"}>{p.status}</Selo>
          {p.status === "aberta" && (
            <>
              <Botao tamanho="sm" onClick={() => acao(() => api.patch(`/admin/lgpd/${p.id}`, { status: "atendida" }), "Solicitação atendida; o estudante foi notificado.", recarregar)}>Atender</Botao>
              <Botao tamanho="sm" variante="secundario" onClick={() => acao(() => api.patch(`/admin/lgpd/${p.id}`, { status: "recusada" }), "Solicitação recusada.", recarregar)}>Recusar</Botao>
              {p.tipo === "exclusao" && <Botao tamanho="sm" variante="perigo" onClick={() => excluir(p)}><Trash2 size={13} /> Excluir conta</Botao>}
            </>
          )}
        </div>
      ))}
    </Card>
  );
}

// ─── Auditoria ────────────────────────────────────────────────────────────────

function Auditoria() {
  const [entidade, setEntidade] = useState("");
  const { dados, erro, carregando, recarregar } = useDados<{ id: number; criado_em: string; usuario: string | null; acao: string; entidade: string; entidade_id: string; detalhes: Record<string, string> }[]>(
    `/admin/auditoria?limite=150${entidade ? `&entidade=${entidade}` : ""}`);
  return (
    <div className="space-y-3">
      <Selecao rotulo="Tabela" value={entidade} onChange={(e) => setEntidade(e.target.value)} className="w-56"
        opcoes={[{ valor: "", texto: "Todas" }, ...["nota", "falta", "reserva", "aviso", "material", "matricula", "usuario", "base_conhecimento", "solicitacao_lgpd"].map((t) => ({ valor: t, texto: t }))]} />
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
      <p className="text-[11px] text-slate-600">O registro é feito por gatilhos no banco, então nenhuma tela consegue alterar dados sem deixar rastro.</p>
    </div>
  );
}
