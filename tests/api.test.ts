// Testes de integração: sobem a API de verdade sobre um PostgreSQL (PGlite) em
// memória, com as migrações e os dados de demonstração, e conferem por HTTP:
//  - CT007: alterar os dados recalcula os indicadores do Dashboard;
//  - CT009: os indicadores de cada semestre batem com um cálculo independente;
//  - CT020: a reserva confirmada aparece na disponibilidade e o conflito vira 409;
//  - RLS: cada papel só vê e altera o que pode.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { abrirBanco, type Banco } from "../server/banco";
import { migrar } from "../server/migracoes";
import { criarAuth } from "../server/auth";
import { SENHA_DEMO, semear } from "../server/seed";
import { carregarModelo, recalcularTodos } from "../server/risco";
import { criarApp } from "../server/app";

const ORIGEM = "http://127.0.0.1:8443";
let banco: Banco;
let servidor: Server;
let base = "";
const ids: Record<string, string> = {};

type Cliente = (caminho: string, opcoes?: { metodo?: string; corpo?: unknown; origem?: string }) => Promise<{ status: number; dados: any }>;

async function chamar(cookie: string | null, caminho: string, opcoes: { metodo?: string; corpo?: unknown; origem?: string } = {}) {
  const headers: Record<string, string> = { Origin: opcoes.origem ?? ORIGEM };
  if (cookie) headers.Cookie = cookie;
  if (opcoes.corpo !== undefined) headers["Content-Type"] = "application/json";
  const r = await fetch(`${base}${caminho}`, {
    method: opcoes.metodo ?? "GET", headers, body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
  });
  const texto = await r.text();
  return { status: r.status, dados: texto ? JSON.parse(texto) : null, cookies: r.headers.getSetCookie() };
}

async function entrar(email: string): Promise<Cliente> {
  const r = await chamar(null, "/api/auth/sign-in/email", { metodo: "POST", corpo: { email, password: SENHA_DEMO } });
  expect(r.status).toBe(200);
  const cookie = r.cookies.map((c) => c.split(";")[0]).join("; ");
  return (caminho, opcoes) => chamar(cookie, `/api${caminho}`, opcoes);
}

const sistema = <T = any>(sql: string, p: unknown[] = []) => banco.sistema(async (q) => (await q.query<any>(sql, p)).rows as T[]);
const amanha = () => {
  const d = new Date(Date.now() + 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

let lucas: Cliente, marina: Cliente, ricardo: Cliente, admin: Cliente;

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
    ids[u.email.split("@")[0]] = u.id;
  }
  lucas = await entrar("lucas.silva@example.com");
  marina = await entrar("marina.costa@example.com");
  ricardo = await entrar("ricardo.rodrigues@example.com");
  admin = await entrar("admin@example.com");
});

afterAll(async () => {
  servidor?.close();
  await banco?.fechar();
});

describe("login e cadastro", () => {
  it("rotas de dados exigem sessão", async () => {
    expect((await chamar(null, "/api/eu")).status).toBe(401);
  });

  it("cadastro só com nome, e-mail e senha cria um estudante", async () => {
    const r = await chamar(null, "/api/auth/sign-up/email", { metodo: "POST", corpo: { name: "Aluna Nova", email: "aluna.nova@example.com", password: "senha-segura-1" } });
    expect(r.status).toBe(200);
    const cookie = r.cookies.map((c) => c.split(";")[0]).join("; ");
    const eu = await chamar(cookie, "/api/eu");
    expect(eu.dados).toMatchObject({ nome: "Aluna Nova", email: "aluna.nova@example.com", papel: "estudante", ra: null });
    const senha = await sistema<{ password: string }>("select password from auth_account a join auth_user u on u.id = a.user_id where u.email = $1", ["aluna.nova@example.com"]);
    expect(senha[0].password).not.toContain("senha-segura-1");
  });

  it("pedidos vindos de outro site são recusados", async () => {
    const r = await lucas("/tarefas", { metodo: "POST", corpo: { titulo: "x" }, origem: "https://site-malicioso.example" });
    expect(r.status).toBe(403);
  });
});

describe("CT007 · alterar os dados recalcula os indicadores", () => {
  it("registrar e apagar uma falta muda faltas, frequência e risco", async () => {
    const antes = (await lucas("/dashboard")).dados;
    const fisica = antes.disciplinas.find((d: any) => d.sigla === "Física");
    const riscoAntes = (await lucas("/risco")).dados.itens.find((i: any) => i.sigla === "Física");

    expect((await lucas("/faltas", { metodo: "POST", corpo: { turma_id: fisica.turma_id, data: hoje(), quantidade: 2 } })).status).toBe(200);
    const depois = (await lucas("/dashboard")).dados;
    expect(depois.kpis.faltas).toBe(antes.kpis.faltas + 2);
    expect(depois.disciplinas.find((d: any) => d.sigla === "Física").faltas).toBe(fisica.faltas + 2);
    // Frequência recalculada de forma independente: 1 - faltas / aulas já dadas
    const p = depois.periodo;
    const aulas = depois.disciplinas.reduce((a: number, d: any) => a + Math.min(d.total_aulas, Math.round((d.total_aulas / p.semanas) * Math.max(1, p.semana - 1))), 0);
    expect(depois.kpis.frequencia).toBe(Math.round((1 - depois.kpis.faltas / aulas) * 100));
    const riscoDepois = (await lucas("/risco")).dados.itens.find((i: any) => i.sigla === "Física");
    expect(riscoDepois.entrada.faltas).toBe(riscoAntes.entrada.faltas + 2);
    expect(riscoDepois.probabilidade).toBeGreaterThan(riscoAntes.probabilidade);

    const falta = (await lucas("/faltas")).dados.find((f: any) => f.turma_id === fisica.turma_id && f.data === hoje());
    expect((await lucas(`/faltas/${falta.id}`, { metodo: "DELETE" })).status).toBe(200);
    expect((await lucas("/dashboard")).dados.kpis.faltas).toBe(antes.kpis.faltas);
  });

  it("registrar uma nota recalcula a média ponderada da disciplina", async () => {
    const notas = (await lucas("/notas")).dados;
    const p2 = notas.find((n: any) => n.sigla === "ES" && n.titulo === "P2");
    expect(p2.nota).toBeNull();
    expect((await lucas(`/notas/${p2.id}`, { metodo: "PUT", corpo: { valor: 9 } })).status).toBe(200);
    const es = (await lucas("/dashboard")).dados.disciplinas.find((d: any) => d.sigla === "ES");
    const daTurma = (await lucas("/notas")).dados.filter((n: any) => n.turma_id === p2.turma_id && n.nota !== null);
    const esperado = daTurma.reduce((a: number, n: any) => a + n.nota * n.peso, 0) / daTurma.reduce((a: number, n: any) => a + n.peso, 0);
    expect(es.media).toBeCloseTo(esperado, 2);
    await lucas(`/notas/${p2.id}`, { metodo: "DELETE" });
  });

  it("a predição de risco só é gravada de novo quando as entradas mudam", async () => {
    const contar = async () => (await sistema<{ n: number }>(
      "select count(*)::int as n from predicao_risco pr join matricula m on m.id = pr.matricula_id where m.aluno_id = $1", [ids["lucas.silva"]]))[0].n;
    await lucas("/risco");
    const n = await contar();
    await lucas("/risco");
    expect(await contar()).toBe(n);
  });
});

describe("CT009 · indicadores por semestre batem com um cálculo independente", () => {
  it("faltas por semana, por dia e médias de cada período", async () => {
    const d = (await lucas("/dashboard")).dados;
    const periodos = await sistema<{ id: number; codigo: string; inicio: string; semanas: number }>(
      "select id, codigo, inicio::text as inicio, semanas from periodo_letivo order by inicio");
    const [anterior, atual] = periodos;
    expect(d.periodo.codigo).toBe(atual.codigo);
    expect(d.periodo_anterior.codigo).toBe(anterior.codigo);

    const faltas = await sistema<{ periodo_id: number; data: string; quantidade: number }>(`
      select t.periodo_id, f.data::text as data, f.quantidade
      from falta f join matricula m on m.id = f.matricula_id join turma t on t.id = m.turma_id
      where m.aluno_id = $1`, [ids["lucas.silva"]]);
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
      select d.nome, m.media_final::float8 as media_final from matricula m join turma t on t.id = m.turma_id
      join disciplina d on d.id = t.disciplina_id where m.aluno_id = $1 and t.periodo_id = $2`, [ids["lucas.silva"], anterior.id]);
    for (const x of d.disciplinas) {
      const nomeAnterior = (await sistema<{ nome: string }>(
        "select a.nome from disciplina d join disciplina a on a.id = d.anterior_id where d.nome = $1", [x.nome]))[0].nome;
      expect(x.media_ant).toBeCloseTo(medias.find((m) => m.nome === nomeAnterior)!.media_final, 2);
    }
  });
});

describe("CT020 · reserva atualiza a disponibilidade", () => {
  it("o horário reservado aparece como seu, ocupado para os outros, e o conflito vira 409", async () => {
    const dia = amanha();
    const grade = (await lucas(`/espacos?dia=${dia}`)).dados;
    const espaco = grade.espacos.find((e: any) => e.horarios.some((h: any) => h.estado === "livre"));
    const horario = espaco.horarios.find((h: any) => h.estado === "livre").inicio;

    // Duas pessoas tentam o mesmo horário ao mesmo tempo: o banco aceita só uma.
    const [a, b] = await Promise.all([
      lucas("/reservas", { metodo: "POST", corpo: { espaco_id: espaco.id, dia, hora: horario } }),
      marina("/reservas", { metodo: "POST", corpo: { espaco_id: espaco.id, dia, hora: horario } }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const [quemConseguiu, quemNao] = a.status === 200 ? [lucas, marina] : [marina, lucas];

    const estado = async (c: Cliente) =>
      (await c(`/espacos?dia=${dia}`)).dados.espacos.find((e: any) => e.id === espaco.id).horarios.find((h: any) => h.inicio === horario).estado;
    expect(await estado(quemConseguiu)).toBe("minha");
    expect(await estado(quemNao)).toBe("ocupado");

    const minha = (await quemConseguiu("/reservas")).dados[0];
    expect((await quemConseguiu(`/reservas/${minha.id}`, { metodo: "DELETE" })).status).toBe(200);
    expect(await estado(quemNao)).toBe("livre");
  });
});

describe("RLS · cada papel só vê o que pode", () => {
  it("o estudante só enxerga as próprias faltas, mesmo consultando a tabela inteira", async () => {
    const proprias = (await sistema<{ n: number }>(
      "select count(*)::int as n from falta f join matricula m on m.id = f.matricula_id where m.aluno_id = $1", [ids["lucas.silva"]]))[0].n;
    const total = (await sistema<{ n: number }>("select count(*)::int as n from falta"))[0].n;
    const vistas = await banco.comoUsuario(ids["lucas.silva"], async (q) => (await q.query<{ n: number }>("select count(*)::int as n from falta")).rows[0].n);
    expect(total).toBeGreaterThan(proprias);
    expect(vistas).toBe(proprias);
  });

  it("não dá para apagar a falta de outro estudante", async () => {
    const alheia = (await sistema<{ id: number }>(
      "select f.id from falta f join matricula m on m.id = f.matricula_id where m.aluno_id <> $1 limit 1", [ids["lucas.silva"]]))[0];
    expect((await lucas(`/faltas/${alheia.id}`, { metodo: "DELETE" })).status).toBe(404);
    expect((await sistema("select id from falta where id = $1", [alheia.id])).length).toBe(1);
  });

  it("o estudante não registra nota em nome de outro nem se promove a administrador", async () => {
    const avaliacao = (await sistema<{ id: number }>("select id from avaliacao limit 1"))[0].id;
    const colega = (await sistema<{ id: string }>("select id from usuario where email like 'colega%' limit 1"))[0].id;
    await expect(banco.comoUsuario(ids["lucas.silva"], (q) =>
      q.query("insert into nota (avaliacao_id, aluno_id, valor) values ($1, $2, 10)", [avaliacao, colega]))).rejects.toMatchObject({ code: "42501" });
    await expect(banco.comoUsuario(ids["lucas.silva"], (q) =>
      q.query("update usuario set papel = 'administrador' where id = app.usuario_atual()"))).rejects.toMatchObject({ code: "42501" });
  });

  it("aviso da turma: o representante publica, o estudante comum não", async () => {
    const turma = (await marina("/eu")).dados.pode_publicar_em[0].id;
    expect((await lucas("/avisos", { metodo: "POST", corpo: { turma_id: turma, titulo: "Teste", mensagem: "Teste" } })).status).toBe(403);
    expect((await marina("/avisos", { metodo: "POST", corpo: { turma_id: turma, titulo: "Teste", mensagem: "Teste" } })).status).toBe(200);
  });

  it("o professor vê só números agregados da turma, nunca notas ou matrículas individuais", async () => {
    const r = (await ricardo("/professor/turmas")).dados;
    expect(r.validado).toBe(true);
    expect(r.turmas[0].agregados.suficiente).toBe(true);
    const vistos = await banco.comoUsuario(ids["ricardo.rodrigues"], async (q) => ({
      notas: (await q.query<{ n: number }>("select count(*)::int as n from nota")).rows[0].n,
      matriculas: (await q.query<{ n: number }>("select count(*)::int as n from matricula")).rows[0].n,
      faltas: (await q.query<{ n: number }>("select count(*)::int as n from falta")).rows[0].n,
    }));
    expect(vistos).toEqual({ notas: 0, matriculas: 0, faltas: 0 });
  });

  it("turmas com menos de 5 estudantes não mostram números ao professor", async () => {
    const [{ id: turma }] = await sistema<{ id: number }>(`
      insert into turma (disciplina_id, periodo_id, codigo, professor_id)
      select d.id, app.periodo_atual(), 'TESTE', $1 from disciplina d limit 1 returning id`, [ids["ricardo.rodrigues"]]);
    await sistema("insert into matricula (aluno_id, turma_id) values ($1, $2), ($3, $2)", [ids["lucas.silva"], turma, ids["marina.costa"]]);
    const a = (await ricardo(`/professor/turmas/${turma}/agregados`)).dados;
    expect(a).toEqual({ alunos: 2, suficiente: false });
    await sistema("delete from turma where id = $1", [turma]);
  });

  it("só o administrador acessa a área de administração", async () => {
    expect((await lucas("/admin/resumo")).status).toBe(403);
    expect((await ricardo("/admin/resumo")).status).toBe(403);
    expect((await admin("/admin/resumo")).status).toBe(200);
  });

  it("o administrador vê totais da plataforma, mas não as notas, faltas ou perguntas de ninguém", async () => {
    const resumo = (await admin("/admin/resumo")).dados;
    expect(resumo.risco.baixo + resumo.risco.medio + resumo.risco.alto).toBeGreaterThan(0);
    expect(resumo.perguntas_7d).toBeGreaterThan(0);
    const vistos = await banco.comoUsuario(ids["admin"], async (q) => ({
      notas: (await q.query<{ n: number }>("select count(*)::int as n from nota")).rows[0].n,
      faltas: (await q.query<{ n: number }>("select count(*)::int as n from falta")).rows[0].n,
      perguntas: (await q.query<{ n: number }>("select count(*)::int as n from interacao_ia")).rows[0].n,
      predicoes: (await q.query<{ n: number }>("select count(*)::int as n from predicao_risco")).rows[0].n,
    }));
    expect(vistos).toEqual({ notas: 0, faltas: 0, perguntas: 0, predicoes: 0 });
  });

  it("o representante não apaga a avaliação do professor (nem as notas da turma)", async () => {
    const [p1] = await sistema<{ id: number }>(`
      select a.id from avaliacao a join usuario u on u.id = a.criado_por
      where u.papel = 'professor' and a.turma_id in (select turma_id from matricula where aluno_id = $1 and representante) limit 1`, [ids["marina.costa"]]);
    const apagadas = await banco.comoUsuario(ids["marina.costa"], async (q) =>
      (await q.query("delete from avaliacao where id = $1 returning id", [p1.id])).rows.length);
    expect(apagadas).toBe(0);
    expect((await sistema("select id from avaliacao where id = $1", [p1.id])).length).toBe(1);
  });

  it("o professor não altera matrículas e o estudante não apaga o histórico de risco", async () => {
    const alteradas = await banco.comoUsuario(ids["ricardo.rodrigues"], async (q) =>
      (await q.query("update matricula set representante = true returning id")).rows.length);
    expect(alteradas).toBe(0);
    const apagadas = await banco.comoUsuario(ids["lucas.silva"], async (q) =>
      (await q.query("delete from predicao_risco returning id")).rows.length);
    expect(apagadas).toBe(0);
  });

  it("excluir a conta (LGPD) funciona mesmo para quem publicou avisos; o aviso fica sem autor", async () => {
    const r = await chamar(null, "/api/auth/sign-up/email", { metodo: "POST", corpo: { name: "Repr Temporario", email: "repr.temp@example.com", password: "senha-segura-2" } });
    const cookie = r.cookies.map((c) => c.split(";")[0]).join("; ");
    const eu = (await chamar(cookie, "/api/eu")).dados;
    const codigo = (await marina("/turmas")).dados.find((t: any) => t.codigo_convite).codigo_convite;
    expect((await chamar(cookie, "/api/turmas/entrar", { metodo: "POST", corpo: { codigo } })).status).toBe(200);
    const [mat] = await sistema<{ id: number; turma_id: number }>("select id, turma_id from matricula where aluno_id = $1", [eu.id]);
    expect((await admin(`/admin/matriculas/${mat.id}`, { metodo: "PATCH", corpo: { representante: true } })).status).toBe(200);
    const aviso = await chamar(cookie, "/api/avisos", { metodo: "POST", corpo: { turma_id: mat.turma_id, titulo: "Aviso", mensagem: "Teste" } });
    expect(aviso.status).toBe(200);

    expect((await admin(`/admin/usuarios/${eu.id}`, { metodo: "DELETE" })).status).toBe(200);
    expect((await sistema("select id from usuario where id = $1", [eu.id])).length).toBe(0);
    expect((await sistema("select id from auth_user where email = $1", ["repr.temp@example.com"])).length).toBe(0);
    const [restante] = await sistema<{ autor_id: string | null }>("select autor_id from aviso where id = $1", [aviso.dados.id]);
    expect(restante.autor_id).toBeNull();
    expect((await chamar(cookie, "/api/eu")).status).toBe(401);
  });
});
