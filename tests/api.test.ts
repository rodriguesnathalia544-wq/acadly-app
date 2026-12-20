// Testes de integração: sobem a API de verdade sobre um PostgreSQL (PGlite) em
// memória, com as migrações e os dados de demonstração, e conferem por HTTP os
// testes mínimos de aceite do checklist do grupo:
//  - o estudante não altera dados acadêmicos nem acessa reservas;
//  - o professor só acessa as próprias turmas;
//  - o administrador não altera registros oficiais;
//  - a agenda mantém a origem de cada evento;
//  - materiais e avisos persistem;
//  - a reserva continua sendo só uma solicitação (CT020);
//  - a exportação não vaza dados de outras pessoas;
//  - os logs registram as operações relevantes;
//  - os dados próprios persistem depois de sair e entrar de novo.
// E os casos de teste do TCC: CT007 (a faculdade lança um dado e os indicadores
// mudam) e CT009 (os indicadores batem com um cálculo independente).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { strFromU8, unzipSync } from "fflate";
import { abrirBanco, type Banco } from "../server/banco";
import { migrar } from "../server/migracoes";
import { criarAuth } from "../server/auth";
import { SENHA_DEMO, semear } from "../server/seed";
import { carregarModelo, recalcularTodos } from "../server/risco";
import { criarApp } from "../server/app";
import { gerarPdf } from "../server/pdfSimples";
import { MENSAGEM_SOLICITACAO } from "../server/rotas/recursos";

const ORIGEM = "http://127.0.0.1:8443";
let banco: Banco;
let servidor: Server;
let base = "";

type Opcoes = { metodo?: string; corpo?: unknown; origem?: string };
type Resposta = { status: number; dados: any; cookies: string[]; headers: Headers; bytes: Uint8Array };
type Cliente = ((caminho: string, opcoes?: Opcoes) => Promise<Resposta>) & { cookie: string };

async function chamar(cookie: string | null, caminho: string, opcoes: Opcoes = {}): Promise<Resposta> {
  const headers: Record<string, string> = { Origin: opcoes.origem ?? ORIGEM };
  if (cookie) headers.Cookie = cookie;
  if (opcoes.corpo !== undefined) headers["Content-Type"] = "application/json";
  const r = await fetch(`${base}${caminho}`, {
    method: opcoes.metodo ?? "GET", headers, body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
  });
  const bytes = new Uint8Array(await r.arrayBuffer());
  const json = (r.headers.get("content-type") ?? "").includes("application/json");
  const texto = json ? new TextDecoder().decode(bytes) : "";
  return { status: r.status, dados: texto ? JSON.parse(texto) : null, cookies: r.headers.getSetCookie(), headers: r.headers, bytes };
}

const cliente = (cookie: string): Cliente => Object.assign((caminho: string, opcoes?: Opcoes) => chamar(cookie, `/api${caminho}`, opcoes), { cookie });
const cookieDe = (r: Resposta) => r.cookies.map((c) => c.split(";")[0]).join("; ");

async function entrar(email: string, senha = SENHA_DEMO): Promise<Cliente> {
  const r = await chamar(null, "/api/auth/sign-in/email", { metodo: "POST", corpo: { email, password: senha } });
  expect(r.status).toBe(200);
  return cliente(cookieDe(r));
}

async function cadastrar(email: string, nome = "Nome Digitado", senha = "senha-segura-1") {
  return chamar(null, "/api/auth/sign-up/email", { metodo: "POST", corpo: { name: nome, email, password: senha } });
}

const sistema = <T = any>(sql: string, p: unknown[] = []) => banco.sistema(async (q) => (await q.query<any>(sql, p)).rows as T[]);
const comoUsuario = <T = any>(id: string, sql: string, p: unknown[] = []) =>
  banco.comoUsuario(id, async (q) => (await q.query<any>(sql, p)).rows as T[]);
const contar = async (id: string, tabela: string) => (await comoUsuario<{ n: number }>(id, `select count(*)::int as n from ${tabela}`))[0].n;
const dataLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const amanha = () => dataLocal(new Date(Date.now() + 86_400_000));
const base64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

let lucas: Cliente, marina: Cliente, ricardo: Cliente, admin: Cliente;
const id: Record<string, string> = {};          // usuario.id por apelido
let alunoLucas = 0;
let turmaES = 0, turmaBD = 0;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  banco = await abrirBanco({ memoria: true });
  await migrar(banco);
  const auth = criarAuth(banco, { urlPublica: ORIGEM, producao: false });
  await carregarModelo(banco);
  await semear(banco, auth);
  await recalcularTodos(banco);
  const app = criarApp({ banco, auth, producao: false, servirFront: false, mostrarContasDemo: true, urlPublica: ORIGEM });
  servidor = app.listen(0, "127.0.0.1");
  await new Promise((ok) => servidor.once("listening", ok));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  for (const u of await sistema<{ id: string; email: string }>("select id, email from usuario where email like '%@example.com'")) {
    id[u.email.split("@")[0]] = u.id;
  }
  alunoLucas = (await sistema("select aluno_id from usuario where id = $1", [id["lucas.silva"]]))[0].aluno_id;
  const turmas = await sistema<{ id: number; sigla: string }>(`
    select t.id, d.sigla from inst.turma t join inst.disciplina d on d.id = t.disciplina_id where t.periodo_id = app.periodo_atual()`);
  turmaES = turmas.find((t) => t.sigla === "ES")!.id;
  turmaBD = turmas.find((t) => t.sigla === "BD II")!.id;
  lucas = await entrar("lucas.silva@example.com");
  marina = await entrar("marina.costa@example.com");
  ricardo = await entrar("ricardo.rodrigues@example.com");
  admin = await entrar("admin@example.com");
});

afterAll(async () => {
  servidor?.close();
  await banco?.fechar();
});

// ─────────────────────────────────────────────────────────────────────────────
describe("login e cadastro", () => {
  let novo: Cliente;

  it("rotas de dados exigem sessão", async () => {
    expect((await chamar(null, "/api/eu")).status).toBe(401);
  });

  it("só e-mail institucional se cadastra; papel e nome vêm do cadastro da faculdade", async () => {
    const r = await cadastrar("NOVO.ALUNO1@example.com", "Nome Digitado");
    expect(r.status).toBe(200);
    novo = cliente(cookieDe(r));
    const eu = (await novo("/eu")).dados;
    expect(eu).toMatchObject({ nome: "Beatriz Nunes", email: "novo.aluno1@example.com", papel: "estudante", ra: "2412390", curso: "Sistemas de Informação" });
    expect(eu.tipos_lgpd).toEqual(["acesso", "exclusao"]);
    const [senha] = await sistema<{ password: string }>(
      "select password from auth_account a join auth_user u on u.id = a.user_id where u.email = $1", ["novo.aluno1@example.com"]);
    expect(senha.password).not.toContain("senha-segura-1");
    // As turmas vêm da matrícula na faculdade, sem entrar por código.
    expect((await novo("/turmas")).dados.map((t: any) => t.sigla).sort()).toEqual(["BD II", "Cálc III", "ES", "Física"]);
  });

  it("e-mail fora do cadastro da faculdade é recusado, e o mesmo e-mail não se cadastra duas vezes", async () => {
    const fora = await cadastrar("fulano.qualquer@gmail.com");
    expect(fora.status).toBe(403);
    expect(fora.dados.message).toMatch(/e-mail institucional/);
    expect((await sistema("select 1 from usuario where email = 'fulano.qualquer@gmail.com'")).length).toBe(0);
    expect((await cadastrar("novo.aluno1@example.com")).status).toBe(422);
  });

  it("o administrador desativa a conta e o acesso é cortado na hora", async () => {
    const conta = (await admin("/admin/usuarios?busca=novo.aluno1")).dados[0];
    expect((await admin(`/admin/usuarios/${conta.id}`, { metodo: "PATCH", corpo: { ativo: false } })).status).toBe(200);
    expect((await novo("/eu")).status).toBe(401);
    expect((await admin(`/admin/usuarios/${id["admin"]}`, { metodo: "PATCH", corpo: { ativo: false } })).status).toBe(400);
    expect((await admin(`/admin/usuarios/${conta.id}`, { metodo: "PATCH", corpo: { ativo: true } })).status).toBe(200);
  });

  it("pedidos vindos de outro site são recusados", async () => {
    const r = await lucas("/tarefas", { metodo: "POST", corpo: { titulo: "x" }, origem: "https://site-malicioso.example" });
    expect(r.status).toBe(403);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("estudante: dados acadêmicos só para consulta", () => {
  it("não existem rotas para lançar notas, faltas, horas nem para entrar ou sair de turmas", async () => {
    expect((await lucas("/notas/1", { metodo: "PUT", corpo: { valor: 10 } })).status).toBe(404);
    expect((await lucas("/faltas", { metodo: "POST", corpo: { turma_id: turmaES, data: amanha() } })).status).toBe(404);
    expect((await lucas("/faltas/1", { metodo: "DELETE" })).status).toBe(404);
    expect((await lucas("/horas", { metodo: "POST", corpo: { categoria_id: 1, descricao: "x", horas: 10 } })).status).toBe(404);
    expect((await lucas("/turmas/entrar", { metodo: "POST", corpo: { codigo: "ABC123" } })).status).toBe(404);
    expect((await lucas("/eu", { metodo: "PATCH", corpo: { nome: "Outro Nome" } })).status).toBe(404);
  });

  it("o banco recusa escrever no banco institucional, mesmo com SQL direto", async () => {
    const [mat] = await sistema<{ id: number }>("select id from inst.matricula where aluno_id = $1 limit 1", [alunoLucas]);
    const negar = (sql: string, p: unknown[] = []) => expect(comoUsuario(id["lucas.silva"], sql, p)).rejects.toMatchObject({ code: "42501" });
    await negar("insert into inst.falta (matricula_id, data) values ($1, current_date)", [mat.id]);
    await negar("update inst.nota set valor = 10");
    await negar("delete from inst.falta");
    await negar("update inst.matricula set situacao = 'aprovado'");
    await negar("insert into inst.atividade_complementar (aluno_id, categoria_id, descricao, horas, data) values ($1, 1, 'x', 200, current_date)", [alunoLucas]);
    // A própria conta também não muda de papel: a RLS não deixa o estudante alterar a linha.
    expect(await comoUsuario(id["lucas.silva"], "update usuario set papel = 'administrador' where id = app.usuario_atual() returning id")).toEqual([]);
    expect((await sistema("select papel from usuario where id = $1", [id["lucas.silva"]]))[0].papel).toBe("estudante");
  });

  it("enxerga só os próprios registros na base institucional", async () => {
    const proprias = (await sistema<{ n: number }>(
      "select count(*)::int as n from inst.falta f join inst.matricula m on m.id = f.matricula_id where m.aluno_id = $1", [alunoLucas]))[0].n;
    expect((await sistema<{ n: number }>("select count(*)::int as n from inst.falta"))[0].n).toBeGreaterThan(proprias);
    expect(await contar(id["lucas.silva"], "inst.falta")).toBe(proprias);
    expect(await contar(id["lucas.silva"], "inst.aluno")).toBe(1);
    expect(await contar(id["lucas.silva"], "inst.docente")).toBe(0);
  });

  it("notas e faltas mostradas são as lançadas pela faculdade", async () => {
    const notas = (await lucas("/notas")).dados;
    const oficiais = await sistema<{ id: number; valor: number }>(`
      select a.id, n.valor::float8 as valor from inst.nota n join inst.avaliacao a on a.id = n.avaliacao_id
      join inst.matricula m on m.id = n.matricula_id join inst.turma t on t.id = m.turma_id
      where m.aluno_id = $1 and t.periodo_id = app.periodo_atual()`, [alunoLucas]);
    expect(notas.filter((n: any) => n.nota !== null).length).toBe(oficiais.length);
    for (const o of oficiais) expect(notas.find((n: any) => n.id === o.id).nota).toBe(o.valor);
  });

  it("não chega à reserva de espaços (nem pela API nem pelo banco)", async () => {
    expect((await lucas("/espacos")).status).toBe(403);
    expect((await lucas("/reservas")).status).toBe(403);
    expect((await lucas("/reservas", { metodo: "POST", corpo: { espaco_id: 1, dia: amanha(), hora: "10:00" } })).status).toBe(403);
    expect(await contar(id["lucas.silva"], "inst.espaco")).toBe(0);
    await expect(comoUsuario(id["lucas.silva"],
      "insert into solicitacao_reserva (solicitante_id, espaco_id, inicio, fim) values (app.usuario_atual(), 1, now() + interval '1 day', now() + interval '1 day 2 hours')"))
      .rejects.toMatchObject({ code: "42501" });
  });

  it("LGPD: o estudante pede só acesso aos dados ou exclusão da conta", async () => {
    expect((await lucas("/eu/solicitacoes", { metodo: "POST", corpo: { tipo: "correcao" } })).status).toBe(400);
    expect((await lucas("/eu/solicitacoes", { metodo: "POST", corpo: { tipo: "acesso" } })).status).toBe(200);
    expect((await lucas("/eu/solicitacoes", { metodo: "POST", corpo: { tipo: "acesso" } })).status).toBe(409);
    await expect(comoUsuario(id["lucas.silva"], "insert into solicitacao_lgpd (usuario_id, tipo) values (app.usuario_atual(), 'portabilidade')"))
      .rejects.toMatchObject({ code: "42501" });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("CT007 · a faculdade lança um dado e os indicadores mudam", () => {
  it("falta lançada pela faculdade muda faltas, frequência e risco no Dashboard", async () => {
    const antes = (await lucas("/dashboard")).dados;
    const fisica = antes.disciplinas.find((d: any) => d.sigla === "Física");
    const riscoAntes = (await lucas("/risco")).dados.itens.find((i: any) => i.sigla === "Física");
    const [mat] = await sistema<{ id: number }>("select id from inst.matricula where aluno_id = $1 and turma_id = $2", [alunoLucas, fisica.turma_id]);

    const [falta] = await sistema<{ id: number }>("insert into inst.falta (matricula_id, data, quantidade) values ($1, current_date, 2) returning id", [mat.id]);
    const depois = (await lucas("/dashboard")).dados;
    expect(depois.kpis.faltas).toBe(antes.kpis.faltas + 2);
    expect(depois.disciplinas.find((d: any) => d.sigla === "Física").faltas).toBe(fisica.faltas + 2);
    const p = depois.periodo;
    const aulas = depois.disciplinas.reduce((a: number, d: any) => a + Math.min(d.total_aulas, Math.round((d.total_aulas / p.semanas) * Math.max(1, p.semana - 1))), 0);
    expect(depois.kpis.frequencia).toBe(Math.round((1 - depois.kpis.faltas / aulas) * 100));
    const riscoDepois = (await lucas("/risco")).dados.itens.find((i: any) => i.sigla === "Física");
    expect(riscoDepois.entrada.faltas).toBe(riscoAntes.entrada.faltas + 2);
    expect(riscoDepois.probabilidade).toBeGreaterThan(riscoAntes.probabilidade);

    await sistema("delete from inst.falta where id = $1", [falta.id]);
    expect((await lucas("/dashboard")).dados.kpis.faltas).toBe(antes.kpis.faltas);
  });

  it("nota lançada pela faculdade recalcula a média ponderada da disciplina", async () => {
    const p2 = (await lucas("/notas")).dados.find((n: any) => n.sigla === "ES" && n.titulo === "P2");
    expect(p2.nota).toBeNull();
    const [mat] = await sistema<{ id: number }>("select id from inst.matricula where aluno_id = $1 and turma_id = $2", [alunoLucas, p2.turma_id]);
    await sistema("insert into inst.nota (avaliacao_id, matricula_id, valor) values ($1, $2, 9)", [p2.id, mat.id]);
    const es = (await lucas("/dashboard")).dados.disciplinas.find((d: any) => d.sigla === "ES");
    const daTurma = (await lucas("/notas")).dados.filter((n: any) => n.turma_id === p2.turma_id && n.nota !== null);
    const esperado = daTurma.reduce((a: number, n: any) => a + n.nota * n.peso, 0) / daTurma.reduce((a: number, n: any) => a + n.peso, 0);
    expect(es.media).toBeCloseTo(esperado, 2);
    await sistema("delete from inst.nota where avaliacao_id = $1 and matricula_id = $2", [p2.id, mat.id]);
  });

  it("a predição de risco só é gravada de novo quando as entradas mudam", async () => {
    const n = async () => (await sistema<{ n: number }>("select count(*)::int as n from predicao_risco where usuario_id = $1", [id["lucas.silva"]]))[0].n;
    await lucas("/risco");
    const antes = await n();
    await lucas("/risco");
    expect(await n()).toBe(antes);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("CT009 · indicadores por semestre batem com um cálculo independente", () => {
  it("faltas por semana, por dia e médias de cada período", async () => {
    const d = (await lucas("/dashboard")).dados;
    const periodos = await sistema<{ id: number; codigo: string; inicio: string; semanas: number }>(
      "select id, codigo, inicio::text as inicio, semanas from inst.periodo_letivo order by inicio");
    const [anterior, atual] = periodos;
    expect(d.periodo.codigo).toBe(atual.codigo);
    expect(d.periodo_anterior.codigo).toBe(anterior.codigo);

    const faltas = await sistema<{ periodo_id: number; data: string; quantidade: number }>(`
      select t.periodo_id, f.data::text as data, f.quantidade
      from inst.falta f join inst.matricula m on m.id = f.matricula_id join inst.turma t on t.id = m.turma_id
      where m.aluno_id = $1`, [alunoLucas]);
    const semanaDe = (p: typeof atual, data: string) =>
      Math.min(p.semanas, Math.max(1, Math.floor((Date.parse(data) - Date.parse(p.inicio)) / 86_400_000 / 7) + 1));
    const acumulado = (p: typeof atual, ate: number) => {
      let soma = 0;
      return Array.from({ length: ate }, (_, i) => {
        soma += faltas.filter((f) => f.periodo_id === p.id && semanaDe(p, f.data) === i + 1).reduce((a, f) => a + f.quantidade, 0);
        return soma;
      });
    };
    const atualEsperado = acumulado(atual, d.periodo.semana);
    const anteriorEsperado = acumulado(anterior, anterior.semanas);
    d.faltas_semanas.slice(0, d.periodo.semana).forEach((s: any, i: number) => expect(s.atual).toBe(atualEsperado[i]));
    d.faltas_semanas.slice(0, anterior.semanas).forEach((s: any, i: number) => expect(s.anterior).toBe(anteriorEsperado[i]));
    expect(d.kpis.faltas_ant_total).toBe(anteriorEsperado.at(-1));
    expect(d.kpis.faltas_ant_mesmo_ponto).toBe(anteriorEsperado[d.periodo.semana - 1]);

    const diaIso = (data: string) => ((new Date(`${data}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    for (const dia of d.faltas_dias) {
      const soma = (pid: number) => faltas.filter((f) => f.periodo_id === pid && diaIso(f.data) === dia.dia).reduce((a, f) => a + f.quantidade, 0);
      expect(dia.atual).toBe(soma(atual.id));
      expect(dia.anterior).toBe(soma(anterior.id));
    }

    const medias = await sistema<{ nome: string; media_final: number }>(`
      select d.nome, m.media_final::float8 as media_final from inst.matricula m join inst.turma t on t.id = m.turma_id
      join inst.disciplina d on d.id = t.disciplina_id where m.aluno_id = $1 and t.periodo_id = $2`, [alunoLucas, anterior.id]);
    for (const x of d.disciplinas) {
      const [{ nome }] = await sistema<{ nome: string }>(
        "select a.nome from inst.disciplina d join inst.disciplina a on a.id = d.anterior_id where d.nome = $1", [x.nome]);
      expect(x.media_ant).toBeCloseTo(medias.find((m) => m.nome === nome)!.media_final, 2);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("agenda: eventos da faculdade e compromissos pessoais", () => {
  it("eventos da faculdade vêm marcados como institucionais e não podem ser alterados", async () => {
    const agenda = (await lucas("/agenda")).dados;
    const inst = agenda.eventos.find((e: any) => e.origem === "institucional");
    expect(inst).toMatchObject({ editavel: false });
    expect(inst.chave).toBe(`inst-${inst.id}`);
    expect((await lucas(`/agenda/${inst.chave}`, { metodo: "PATCH", corpo: { titulo: "Mudei", data: amanha() } })).status).toBe(403);
    expect((await lucas(`/agenda/${inst.chave}`, { metodo: "DELETE" })).status).toBe(403);
    const [oficial] = await sistema("select titulo from inst.evento where id = $1", [inst.id]);
    expect(oficial.titulo).toBe(inst.titulo);
  });

  it("compromisso pessoal é editável só pelo dono e continua lá depois de sair e entrar", async () => {
    const criado = (await lucas("/agenda", { metodo: "POST", corpo: { titulo: "Revisão em grupo", tipo: "academico", data: amanha(), hora: "18:00" } })).dados;
    expect(criado.chave).toBe(`pes-${criado.id}`);
    expect((await lucas(`/agenda/${criado.chave}`, { metodo: "PATCH",
      corpo: { titulo: "Revisão em grupo (sala 3)", tipo: "academico", data: amanha(), hora: "18:30", local: "Biblioteca" } })).status).toBe(200);
    expect((await marina(`/agenda/${criado.chave}`, { metodo: "DELETE" })).status).toBe(404);
    expect((await lucas("/tarefas", { metodo: "POST", corpo: { titulo: "Tarefa que precisa continuar salva" } })).status).toBe(200);

    expect((await chamar(lucas.cookie, "/api/auth/sign-out", { metodo: "POST", corpo: {} })).status).toBe(200);
    expect((await lucas("/eu")).status).toBe(401);
    lucas = await entrar("lucas.silva@example.com");

    const eventos = (await lucas(`/agenda?mes=${amanha().slice(0, 7)}`)).dados.eventos;
    expect(eventos.find((e: any) => e.chave === criado.chave)).toMatchObject({
      titulo: "Revisão em grupo (sala 3)", origem: "pessoal", tipo: "academico", local: "Biblioteca", editavel: true,
    });
    expect((await lucas("/tarefas")).dados.some((t: any) => t.titulo === "Tarefa que precisa continuar salva")).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("professor: só as próprias turmas", () => {
  it("vê as turmas que leciona e só números agregados, nunca dados individuais", async () => {
    const r = (await ricardo("/professor/turmas")).dados;
    expect(r.turmas.map((t: any) => t.sigla)).toEqual(["ES"]);
    expect(r.turmas[0].agregados).toMatchObject({ alunos: 18, suficiente: true });
    expect(r.turmas[0].agregados.usam_acadly).toBeGreaterThanOrEqual(15);
    for (const tabela of ["inst.nota", "inst.falta", "inst.matricula", "inst.aluno", "inst.atividade_complementar", "predicao_risco", "interacao_assistente"]) {
      expect(await contar(id["ricardo.rodrigues"], tabela)).toBe(0);
    }
  });

  it("não vê agregados nem publica aviso ou material em turma de outro professor", async () => {
    expect((await ricardo(`/professor/turmas/${turmaBD}/agregados`)).status).toBe(403);
    expect((await ricardo("/avisos", { metodo: "POST", corpo: { turma_id: turmaBD, titulo: "Teste", mensagem: "Teste" } })).status).toBe(403);
    const pdf = gerarPdf([{ titulo: "Teste", texto: "Teste de envio." }]);
    const envio = await ricardo("/professor/materiais", { metodo: "POST",
      corpo: { turma_id: turmaBD, titulo: "Material", arquivo: { nome: "a.pdf", tipo: "application/pdf", conteudo: base64(pdf) } } });
    expect(envio.status).toBe(403);
    await expect(comoUsuario(id["ricardo.rodrigues"],
      "insert into aviso (turma_id, autor_id, titulo, mensagem) values ($1, app.usuario_atual(), 'x', 'x')", [turmaBD]))
      .rejects.toMatchObject({ code: "42501" });
  });

  it("turmas com menos de 5 estudantes não mostram números", async () => {
    const [{ docente_id }] = await sistema("select docente_id from usuario where id = $1", [id["ricardo.rodrigues"]]);
    const [{ id: turma }] = await sistema<{ id: number }>(`
      insert into inst.turma (disciplina_id, periodo_id, codigo, docente_id)
      select d.id, app.periodo_atual(), 'TESTE', $1 from inst.disciplina d limit 1 returning id`, [docente_id]);
    const [{ aluno_id: marinaAluno }] = await sistema("select aluno_id from usuario where id = $1", [id["marina.costa"]]);
    await sistema("insert into inst.matricula (aluno_id, turma_id) values ($1, $2), ($3, $2)", [alunoLucas, turma, marinaAluno]);
    expect((await ricardo(`/professor/turmas/${turma}/agregados`)).dados).toEqual({ alunos: 2, suficiente: false });
    await sistema("delete from inst.turma where id = $1", [turma]);
  });

  it("o estudante não publica aviso nem envia material", async () => {
    expect((await lucas("/avisos", { metodo: "POST", corpo: { turma_id: turmaES, titulo: "Teste", mensagem: "Teste" } })).status).toBe(403);
    expect((await lucas("/professor/materiais", { metodo: "POST", corpo: { turma_id: turmaES } })).status).toBe(403);
    expect((await lucas("/professor/turmas")).status).toBe(403);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("materiais e avisos persistem", () => {
  let materialId = 0;

  it("o professor envia um PDF; a turma vê, busca no texto e baixa o mesmo arquivo", async () => {
    const pdf = gerarPdf([
      { titulo: "Testes de mutação", texto: "Mutantes são versões alteradas do código. Um bom conjunto de testes mata os mutantes." },
      { titulo: "Cobertura de código", texto: "Mede quanto do código os testes executam, mas não garante que as verificações são boas." },
    ]);
    const envio = await ricardo("/professor/materiais", { metodo: "POST",
      corpo: { turma_id: turmaES, titulo: "Aula 13 · Testes de mutação", arquivo: { nome: "aula-13.pdf", tipo: "application/pdf", conteudo: base64(pdf) } } });
    expect(envio.status).toBe(200);
    expect(envio.dados).toMatchObject({ ok: true, tipo: "pdf", trechos: 2, tamanho: pdf.length });
    materialId = envio.dados.id;

    const material = (await lucas("/materiais")).dados.find((m: any) => m.id === materialId);
    expect(material).toMatchObject({ arquivo_tipo: "pdf", tem_arquivo: true, sigla: "ES" });
    expect(material.trechos.map((t: any) => t.titulo)).toEqual(["Testes de mutação", "Cobertura de código"]);
    const busca = (await lucas("/materiais/busca?q=mutantes")).dados.resultados;
    expect(busca[0]).toMatchObject({ material_id: materialId, titulo: "Testes de mutação" });
    expect(busca[0].citacao).toContain("pág. 1");

    const arquivo = await lucas(`/materiais/${materialId}/arquivo`);
    expect(arquivo.status).toBe(200);
    expect(arquivo.headers.get("content-type")).toBe("application/pdf");
    expect(arquivo.headers.get("content-disposition")).toMatch(/^attachment; filename="aula-13\.pdf"/);
    expect(Buffer.from(arquivo.bytes).equals(pdf)).toBe(true);
    expect((await ricardo("/professor/materiais")).dados.find((m: any) => m.id === materialId)).toMatchObject({ trechos: 2, tem_arquivo: true });
  });

  it("arquivo que não é PDF, PowerPoint ou Word é recusado pelo servidor", async () => {
    const falso = Buffer.from("MZ\x90\x00 isto é um executável");
    const r = await ricardo("/professor/materiais", { metodo: "POST",
      corpo: { turma_id: turmaES, titulo: "Falso", arquivo: { nome: "aula.pdf", tipo: "application/pdf", conteudo: base64(falso) } } });
    expect(r.status).toBe(415);
    expect((await sistema("select 1 from material where titulo = 'Falso'")).length).toBe(0);
  });

  it("aviso do professor chega à turma e continua lá depois de novo login", async () => {
    const aviso = await ricardo("/avisos", { metodo: "POST", corpo: { turma_id: turmaES, titulo: "Aula de revisão na sexta", mensagem: "Tragam as dúvidas da P2." } });
    expect(aviso.status).toBe(200);
    for (const c of [lucas, marina]) {
      const titulos = (await c("/alertas")).dados.avisos.map((a: any) => a.titulo);
      expect(titulos).toContain("Aula de revisão na sexta");
      expect(titulos).toContain("Material publicado: Aula 13 · Testes de mutação");
    }
    const leituras = (await ricardo(`/avisos/${aviso.dados.id}/leituras`)).dados.leituras;
    expect(leituras.total).toBe(18);
  });

  it("o professor apaga só o próprio material", async () => {
    const [alheio] = await sistema<{ id: number }>(
      "select m.id from material m join usuario u on u.id = m.autor_id where u.email = 'ana.souza@example.com' limit 1");
    expect((await ricardo(`/professor/materiais/${alheio.id}`, { metodo: "DELETE" })).status).toBe(404);
    expect((await sistema("select 1 from material where id = $1", [alheio.id])).length).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("CT020 · reserva é só uma solicitação", () => {
  it("o pedido fica registrado, mostra o texto do pop-up e a agenda oficial não muda", async () => {
    const dia = amanha();
    const oficiais = async () => (await sistema<{ n: number }>("select count(*)::int as n from inst.reserva_espaco"))[0].n;
    const antes = await oficiais();
    const grade = (await ricardo(`/espacos?dia=${dia}`)).dados;
    const espaco = grade.espacos.find((e: any) => e.horarios.some((h: any) => h.estado === "livre"));
    const horario = espaco.horarios.find((h: any) => h.estado === "livre").inicio;

    const pedido = await ricardo("/reservas", { metodo: "POST", corpo: { espaco_id: espaco.id, dia, hora: horario, motivo: "Aula prática" } });
    expect(pedido.status).toBe(200);
    expect(pedido.dados.mensagem).toBe(MENSAGEM_SOLICITACAO);
    expect(MENSAGEM_SOLICITACAO).toBe("Sua solicitação será analisada pela instituição. A confirmação será comunicada pelo e-mail institucional oficial.");
    expect(await oficiais()).toBe(antes);

    const estado = async () => (await ricardo(`/espacos?dia=${dia}`)).dados.espacos
      .find((e: any) => e.id === espaco.id).horarios.find((h: any) => h.inicio === horario).estado;
    expect(await estado()).toBe("solicitado");
    expect((await ricardo("/reservas", { metodo: "POST", corpo: { espaco_id: espaco.id, dia, hora: horario } })).status).toBe(409);
    const meus = (await ricardo("/reservas")).dados;
    const meu = meus.find((p: any) => p.espaco === espaco.nome && p.motivo === "Aula prática");
    expect(meu).toBeTruthy();
    expect(meu).not.toHaveProperty("status");
    expect((await ricardo(`/reservas/${meu.id}`, { metodo: "DELETE" })).status).toBe(404);
    await expect(comoUsuario(id["ricardo.rodrigues"], "insert into inst.reserva_espaco (espaco_id, inicio, fim) values (1, now(), now() + interval '1 hour')"))
      .rejects.toMatchObject({ code: "42501" });
  });

  it("horário já ocupado na agenda oficial da faculdade não pode ser pedido", async () => {
    const [lab] = await sistema<{ id: number }>("select id from inst.espaco where nome = 'Lab. Informática A-301'");
    const r = await ricardo("/reservas", { metodo: "POST", corpo: { espaco_id: lab.id, dia: amanha(), hora: "20:00" } });
    expect(r.status).toBe(409);
    expect(r.dados.erro).toMatch(/agenda da faculdade/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("administrador", () => {
  it("só o administrador acessa a administração, e as abas antigas não existem mais", async () => {
    expect((await lucas("/admin/usuarios")).status).toBe(403);
    expect((await ricardo("/admin/usuarios")).status).toBe(403);
    const contas = (await admin("/admin/usuarios")).dados;
    expect(contas.find((c: any) => c.email === "lucas.silva@example.com")).toMatchObject({ papel: "estudante", ativo: true });
    for (const antiga of ["/admin/resumo", "/admin/turmas", "/admin/espacos", "/admin/contatos"]) {
      expect((await admin(antiga)).status).toBe(404);
    }
  });

  it("não lê nem altera registros acadêmicos oficiais", async () => {
    for (const tabela of ["inst.nota", "inst.falta", "inst.aluno", "inst.matricula", "inst.espaco", "interacao_assistente", "predicao_risco"]) {
      expect(await contar(id["admin"], tabela)).toBe(0);
    }
    const negar = (sql: string) => expect(comoUsuario(id["admin"], sql)).rejects.toMatchObject({ code: "42501" });
    await negar("update inst.nota set valor = 0");
    await negar("insert into inst.evento (titulo, tipo, inicio) values ('x', 'evento', now())");
    await negar("delete from inst.matricula");
    await negar(`update usuario set email = 'outro@example.com' where id = '${id["lucas.silva"]}'`);
    await negar(`update usuario set papel = 'professor' where id = '${id["lucas.silva"]}'`);
  });

  it("excluir a conta (LGPD) apaga os dados do Acadly e mantém o cadastro da faculdade", async () => {
    const r = await cadastrar("novo.aluno2@example.com");
    expect(r.status).toBe(200);
    const conta = cliente(cookieDe(r));
    const eu = (await conta("/eu")).dados;
    expect((await conta("/eu/solicitacoes", { metodo: "POST", corpo: { tipo: "exclusao", detalhes: "Não uso mais." } })).status).toBe(200);
    expect((await conta("/agenda", { metodo: "POST", corpo: { titulo: "Compromisso", data: amanha() } })).status).toBe(200);

    const pedido = (await admin("/admin/lgpd")).dados.find((s: any) => s.usuario_id === eu.id && s.tipo === "exclusao");
    expect(pedido.status).toBe("aberta");
    expect((await admin(`/admin/lgpd/${pedido.id}`, { metodo: "PATCH", corpo: { status: "atendida" } })).status).toBe(409);
    expect((await admin("/admin/usuarios?busca=novo.aluno2")).dados[0]).toMatchObject({ id: eu.id, pediu_exclusao: true });

    expect((await admin(`/admin/usuarios/${eu.id}`, { metodo: "DELETE" })).status).toBe(200);
    expect((await sistema("select 1 from usuario where id = $1", [eu.id])).length).toBe(0);
    expect((await sistema("select 1 from auth_user where email = 'novo.aluno2@example.com'")).length).toBe(0);
    expect((await sistema("select 1 from evento_pessoal where dono_id = $1", [eu.id])).length).toBe(0);
    expect((await sistema("select 1 from inst.aluno where email_institucional = 'novo.aluno2@example.com'")).length).toBe(1);
    const [resolvido] = await sistema("select status, usuario_id from solicitacao_lgpd where id = $1", [pedido.id]);
    expect(resolvido).toEqual({ status: "atendida", usuario_id: null });
    expect((await conta("/eu")).status).toBe(401);
    expect((await admin(`/admin/usuarios/${id["admin"]}`, { metodo: "DELETE" })).status).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("exportação dos dados (LGPD)", () => {
  const textoDaPlanilha = (bytes: Uint8Array) =>
    Object.values(unzipSync(bytes)).map((b) => strFromU8(b)).join("\n");

  it("a planilha .xlsx do estudante tem os dados dele e de mais ninguém", async () => {
    const r = await lucas("/eu/dados");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(strFromU8(r.bytes.slice(0, 2))).toBe("PK");
    const texto = textoDaPlanilha(r.bytes);
    expect(texto).toContain("Lucas Silva");
    expect(texto).toContain("Cálculo III");
    expect(texto).toContain("Revisão em grupo (sala 3)");
    const outros = await sistema<{ nome: string; email_institucional: string }>(
      "select nome, email_institucional from inst.aluno where email_institucional <> 'lucas.silva@example.com'");
    for (const o of outros) {
      expect(texto).not.toContain(o.nome);
      expect(texto).not.toContain(o.email_institucional);
    }
  });

  it("a planilha do professor não traz dados individuais de estudantes", async () => {
    const r = await ricardo("/eu/dados");
    expect(r.status).toBe(200);
    const texto = textoDaPlanilha(r.bytes);
    expect(texto).toContain("Ricardo Rodrigues");
    expect(texto).toContain("Aula 13 · Testes de mutação");
    for (const o of await sistema<{ nome: string }>("select nome from inst.aluno")) expect(texto).not.toContain(o.nome);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("auditoria", () => {
  it("as operações relevantes ficam registradas com quem fez", async () => {
    const log = (await admin("/admin/auditoria?limite=300")).dados;
    const entidades = new Set(log.map((l: any) => l.entidade));
    for (const e of ["aviso", "material", "solicitacao_reserva", "solicitacao_lgpd", "usuario"]) expect(entidades).toContain(e);
    expect(log.find((l: any) => l.entidade === "material" && l.acao === "insert").usuario).toBe("Ricardo Rodrigues");
    expect(log.find((l: any) => l.entidade === "usuario" && l.acao === "delete").usuario).toBe("Equipe Acadly");
    await expect(comoUsuario(id["lucas.silva"], "insert into log_auditoria (acao, entidade) values ('x', 'y')")).rejects.toMatchObject({ code: "42501" });
    await expect(comoUsuario(id["admin"], "delete from log_auditoria")).rejects.toMatchObject({ code: "42501" });
  });
});
