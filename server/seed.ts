// Dados de demonstração do Acadly.
//
// 1) Banco institucional representado (schema inst): o "sistema da faculdade",
//    com alunos, docentes, turmas, notas, faltas, horas, calendário, espaços e
//    contatos FICTÍCIOS. Só este script grava ali.
// 2) Banco do Acadly (schema public): contas, tarefas, sessões de estudo,
//    avisos e materiais dos professores, pedidos de reserva etc.
//
// As datas são calculadas a partir do dia em que o seed roda (a semana atual é
// sempre a 13ª do período), então rode `npm run db:reset` perto da apresentação.
import crypto from "node:crypto";
import type { Banco, Consulta } from "./banco";
import type { Auth } from "./auth";
import { gerarPdf } from "./pdfSimples";

// Senha das contas de demonstração. Numa publicação aberta, troque pela variável SENHA_DEMO.
export const SENHA_DEMO = process.env.SENHA_DEMO || "acadly2026";

type Conta = { email: string; nome: string; descricao: string };

// Contas listadas na tela de login.
export const CONTAS_DEMO: Conta[] = [
  { email: "lucas.silva@example.com", nome: "Lucas Silva", descricao: "Estudante do 4º semestre de SI" },
  { email: "marina.costa@example.com", nome: "Marina Costa", descricao: "Outra estudante da mesma turma" },
  { email: "ricardo.rodrigues@example.com", nome: "Ricardo Rodrigues", descricao: "Professor de Engenharia de Software" },
  { email: "admin@example.com", nome: "Equipe Acadly", descricao: "Administrador do Acadly (equipe da plataforma)" },
];

// E-mails institucionais ainda sem conta no Acadly, para testar o cadastro.
export const EMAILS_CADASTRO_TESTE = ["novo.aluno1@example.com", "novo.aluno2@example.com", "novo.aluno3@example.com"];

const DOCENTES = [
  { chave: "ricardo", registro: "D1001", nome: "Ricardo Rodrigues", email: "ricardo.rodrigues@example.com" },
  { chave: "ana", registro: "D1002", nome: "Ana Souza", email: "ana.souza@example.com" },
  { chave: "marcos", registro: "D1003", nome: "Marcos Tavares", email: "marcos.tavares@example.com" },
  { chave: "helena", registro: "D1004", nome: "Helena Prado", email: "helena.prado@example.com" },
];

const COLEGAS = [
  "Ana Beatriz Lima", "Bruno Henrique Alves", "Camila Rocha", "Diego Martins", "Eduarda Freitas",
  "Felipe Nogueira", "Gabriela Pires", "Henrique Duarte", "Isabela Moura", "João Pedro Ramos",
  "Karina Teles", "Leonardo Batista", "Mariana Campos",
];
const NOVOS = ["Beatriz Nunes", "Caio Ferreira", "Daniela Prates"];

// ─── Datas ────────────────────────────────────────────────────────────────────

const addDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diaIso = (d: Date) => ((d.getDay() + 6) % 7) + 1;          // 1 = segunda ... 7 = domingo
const segundaDe = (d: Date) => addDias(d, -(diaIso(d) - 1));
const ts = (d: Date, hhmm: string) => `${iso(d)} ${hhmm}:00-03`;
const codigoPeriodo = (d: Date) => `${d.getFullYear()}/${d.getMonth() < 6 ? 1 : 2}`;
const anterior = (codigo: string) => {
  const [ano, s] = codigo.split("/").map(Number);
  return s === 1 ? `${ano - 1}/2` : `${ano}/1`;
};

// Gerador pseudoaleatório com semente fixa: o seed é sempre igual.
function aleatorio(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// O seed roda quando o banco institucional ainda está vazio (banco novo).
export async function precisaSemear(banco: Banco): Promise<boolean> {
  return banco.sistema(async (q) => (await q.query<{ n: number }>("select count(*)::int as n from inst.instituicao")).rows[0].n === 0);
}

async function emTransacao(banco: Banco, fn: (q: Consulta) => Promise<void>) {
  await banco.sistema(async (q) => {
    await q.query("begin");
    try {
      await fn(q);
      await q.query("commit");
    } catch (e) {
      await q.query("rollback");
      throw e;
    }
  });
}

export async function semear(banco: Banco, auth: Auth): Promise<void> {
  // 1) A "faculdade": cadastro acadêmico fictício.
  await emTransacao(banco, semearInstituicao);

  // 2) Contas do Acadly. O cadastro passa pela biblioteca de login (a senha vira
  //    hash) e é ligado ao cadastro da faculdade pelo e-mail institucional.
  //    O administrador é da equipe da plataforma: a conta dele é criada antes.
  await banco.sistema((q) => q.query(
    `insert into usuario (email, nome, papel) values ('admin@example.com', 'Equipe Acadly', 'administrador')
     on conflict (email) do nothing`));
  const contas: { email: string; nome: string; senha: string }[] = [
    ...CONTAS_DEMO.map((c) => ({ ...c, senha: SENHA_DEMO })),
    ...DOCENTES.filter((d) => d.chave !== "ricardo").map((d) => ({ email: d.email, nome: d.nome, senha: SENHA_DEMO })),
    // Os colegas usam o Acadly, mas a senha deles não é conhecida por ninguém.
    ...COLEGAS.map((nome, i) => ({ email: emailColega(i), nome, senha: crypto.randomBytes(18).toString("base64url") })),
  ];
  for (const c of contas) {
    const existente = (await banco.sistema((q) => q.query("select id from auth_user where email = $1", [c.email]))).rows[0];
    if (!existente) await auth.api.signUpEmail({ body: { email: c.email, password: c.senha, name: c.nome } });
  }
  await banco.sistema((q) => q.query("delete from auth_session"));

  // 3) Dados próprios do Acadly.
  await emTransacao(banco, semearAcadly);
}

const emailColega = (i: number) => `colega${String(i + 1).padStart(2, "0")}@semente.invalid`;

// ═════════════════════════════════════════════════════════════════════════════
// Banco institucional representado
// ═════════════════════════════════════════════════════════════════════════════

const hojeLocal = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };

function calendario() {
  const hoje = hojeLocal();
  const inicioAtual = addDias(segundaDe(hoje), -7 * 12);      // semana atual = 13
  const inicioAnt = addDias(inicioAtual, -7 * 26);
  const codAtual = codigoPeriodo(inicioAtual);
  let codAnt = codigoPeriodo(inicioAnt);
  if (codAnt === codAtual) codAnt = anterior(codAtual);
  // Engenharia de Software e BD II caem no dia em que o seed roda (se for dia útil).
  const diaBase = diaIso(hoje) <= 5 ? diaIso(hoje) : 1;
  const dias = [0, 1, 2, 3, 4].map((k) => ((diaBase - 1 + k) % 5) + 1);
  const aula = (inicio: Date, semana: number, dia: number) => addDias(inicio, (semana - 1) * 7 + (dia - 1));
  const proximaAula = (dia: number) => {
    for (let k = 1; k <= 7; k++) { const d = addDias(hoje, k); if (diaIso(d) === dia) return d; }
    return addDias(hoje, 7);
  };
  return { hoje, inicioAtual, inicioAnt, codAtual, codAnt, dias, aula, proximaAula };
}

const GRADE = (dias: number[]) => [
  { cod: "ES", nome: "Engenharia de Software", sigla: "ES", ant: "Fundamentos de Engenharia de Software", antSigla: "Fund. ES", prof: "ricardo", dia: dias[0], ini: "19:00", fim: "20:40", sala: "B-204" },
  { cod: "BD", nome: "Banco de Dados II", sigla: "BD II", ant: "Banco de Dados I", antSigla: "BD I", prof: "ana", dia: dias[0], ini: "20:50", fim: "22:30", sala: "A-115" },
  { cod: "CAL", nome: "Cálculo III", sigla: "Cálc III", ant: "Cálculo II", antSigla: "Cálc II", prof: "marcos", dia: dias[2], ini: "19:00", fim: "20:40", sala: "B-310" },
  { cod: "FIS", nome: "Física Aplicada", sigla: "Física", ant: "Física Geral", antSigla: "Fís. Geral", prof: "helena", dia: dias[1], ini: "20:50", fim: "22:30", sala: "C-102" },
];

async function semearInstituicao(q: Consulta) {
  const rnd = aleatorio(20261218);
  const um = async <T = any>(sql: string, p: unknown[] = []) => (await q.query<any>(sql, p)).rows[0] as T;
  const { hoje, inicioAtual, inicioAnt, codAtual, codAnt, dias, aula, proximaAula } = calendario();

  const inst = await um("insert into inst.instituicao (nome, sigla) values ('Universidade Paulista', 'UNIP') returning id");
  const curso = await um(
    `insert into inst.curso (instituicao_id, nome, sigla, total_semestres, horas_complementares_exigidas)
     values ($1, 'Sistemas de Informação', 'SI', 8, 200) returning id`, [inst.id]);
  const pAnt = await um("insert into inst.periodo_letivo (codigo, inicio, fim, semanas) values ($1, $2, $3, 20) returning id",
    [codAnt, iso(inicioAnt), iso(addDias(inicioAnt, 7 * 20 - 3))]);
  const pAtual = await um("insert into inst.periodo_letivo (codigo, inicio, fim, semanas) values ($1, $2, $3, 20) returning id",
    [codAtual, iso(inicioAtual), iso(addDias(inicioAtual, 7 * 20 - 3))]);

  // Docentes e alunos
  const docente: Record<string, number> = {};
  for (const d of DOCENTES) {
    docente[d.chave] = (await um("insert into inst.docente (registro, nome, email_institucional) values ($1, $2, $3) returning id",
      [d.registro, d.nome, d.email])).id;
  }
  const aluno = async (ra: string, nome: string, email: string) =>
    (await um("insert into inst.aluno (ra, nome, email_institucional, curso_id, semestre_atual) values ($1, $2, $3, $4, 4) returning id",
      [ra, nome, email, curso.id])).id as number;
  const lucas = await aluno("2412345", "Lucas Silva", "lucas.silva@example.com");
  const marina = await aluno("2412377", "Marina Costa", "marina.costa@example.com");
  const colegas: number[] = [];
  for (let i = 0; i < COLEGAS.length; i++) colegas.push(await aluno(String(2412300 + i), COLEGAS[i], emailColega(i)));
  const novos: number[] = [];
  for (let i = 0; i < NOVOS.length; i++) novos.push(await aluno(String(2412390 + i), NOVOS[i], EMAILS_CADASTRO_TESTE[i]));
  const alunos = [lucas, marina, ...colegas, ...novos];

  type T = { id: number; ant: number; matAtual: Map<number, number>; matAnt: Map<number, number>; g: ReturnType<typeof GRADE>[number] };
  const turmas: Record<string, T> = {};
  for (const g of GRADE(dias)) {
    const dAnt = await um("insert into inst.disciplina (curso_id, codigo, nome, sigla, semestre_sugerido) values ($1, $2, $3, $4, 3) returning id",
      [curso.id, `SI-${g.cod}1`, g.ant, g.antSigla]);
    const dAtual = await um("insert into inst.disciplina (curso_id, codigo, nome, sigla, semestre_sugerido, anterior_id) values ($1, $2, $3, $4, 4, $5) returning id",
      [curso.id, `SI-${g.cod}2`, g.nome, g.sigla, dAnt.id]);
    const tAnt = await um("insert into inst.turma (disciplina_id, periodo_id, codigo, docente_id) values ($1, $2, 'SI3N', $3) returning id",
      [dAnt.id, pAnt.id, docente[g.prof]]);
    const tAtual = await um("insert into inst.turma (disciplina_id, periodo_id, codigo, docente_id) values ($1, $2, 'SI4N', $3) returning id",
      [dAtual.id, pAtual.id, docente[g.prof]]);
    for (const t of [tAnt.id, tAtual.id]) {
      await q.query("insert into inst.horario_aula (turma_id, dia_semana, inicio, fim, sala) values ($1, $2, $3, $4, $5)",
        [t, g.dia, g.ini, g.fim, g.sala]);
    }
    const matAtual = new Map<number, number>(), matAnt = new Map<number, number>();
    for (const a of alunos) {
      matAtual.set(a, (await um("insert into inst.matricula (aluno_id, turma_id) values ($1, $2) returning id", [a, tAtual.id])).id);
      matAnt.set(a, (await um("insert into inst.matricula (aluno_id, turma_id, situacao) values ($1, $2, 'aprovado') returning id", [a, tAnt.id])).id);
    }
    turmas[g.cod] = { id: tAtual.id, ant: tAnt.id, matAtual, matAnt, g };
  }

  // Perfil de cada estudante (desempenho sintético, mas coerente).
  const perfil = new Map<number, { capacidade: number; assiduidade: number }>();
  for (const a of alunos) perfil.set(a, { capacidade: 0.35 + rnd() * 0.6, assiduidade: 0.55 + rnd() * 0.45 });

  // Lucas: os números do protótipo (faltas por disciplina, notas).
  const lucasFaltasAtual: Record<string, [number, number][]> = {   // [semana, aulas perdidas]
    ES: [[11, 2]], BD: [[5, 2], [9, 2]], CAL: [[3, 2], [6, 2], [10, 2]], FIS: [[7, 2], [12, 1]],
  };
  const lucasFaltasAnt: Record<string, [number, number][]> = {
    ES: [[4, 2], [14, 2]], BD: [[9, 2], [16, 1]], CAL: [[2, 2], [8, 2], [13, 2], [19, 2]], FIS: [[5, 2], [11, 2], [18, 1]],
  };
  const lucasMediaAnt: Record<string, number> = { ES: 7.4, BD: 8.1, CAL: 5.9, FIS: 6.8 };
  const lucasNotas: Record<string, Record<string, number>> = {
    ES: { P1: 8.0, Trabalho: 8.4 }, BD: { P1: 7.6 }, CAL: { P1: 5.2, Lista: 7.6 }, FIS: { P1: 7.1 },
  };
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const nota = (cap: number) => Math.round(clamp(cap * 10 + (rnd() - 0.5) * 3, 1.5, 10) * 10) / 10;

  for (const [cod, t] of Object.entries(turmas)) {
    const g = t.g;
    const semanaP2 = cod === "CAL" ? null : cod === "ES" ? 17 : cod === "BD" ? 18 : 16;
    const dataP1 = aula(inicioAtual, 8, g.dia);
    const dataP2 = semanaP2 ? aula(inicioAtual, semanaP2, g.dia) : proximaAula(g.dia);
    const aval: Record<string, number> = {};
    aval.P1 = (await um("insert into inst.avaliacao (turma_id, titulo, tipo, data, peso, sala) values ($1, 'P1', 'prova', $2, 4, $3) returning id",
      [t.id, iso(dataP1), g.sala])).id;
    aval.P2 = (await um("insert into inst.avaliacao (turma_id, titulo, tipo, data, peso, sala) values ($1, 'P2', 'prova', $2, 4, $3) returning id",
      [t.id, iso(dataP2), g.sala])).id;
    if (cod === "ES") aval.Trabalho = (await um("insert into inst.avaliacao (turma_id, titulo, tipo, data, peso) values ($1, 'Trabalho', 'trabalho', $2, 2) returning id",
      [t.id, iso(aula(inicioAtual, 11, g.dia))])).id;
    if (cod === "CAL") aval.Lista = (await um("insert into inst.avaliacao (turma_id, titulo, tipo, data, peso) values ($1, 'Lista', 'atividade', $2, 2) returning id",
      [t.id, iso(aula(inicioAtual, 10, g.dia))])).id;

    // Calendário oficial: provas e entregas da turma
    for (const [titulo, data] of [["P1", dataP1], ["P2", dataP2]] as const) {
      await q.query(
        `insert into inst.evento (titulo, tipo, inicio, fim, local, turma_id, avaliacao_id)
         values ($1, 'prova', $2, $3, $4, $5, $6)`,
        [`${titulo} de ${g.nome}`, ts(data, g.ini), ts(data, g.fim), `Sala ${g.sala}`, t.id, aval[titulo]]);
    }
    if (aval.Trabalho) {
      // O trabalho (semana 11) já tem nota; a entrega do projeto é um prazo do calendário, sem nota ainda.
      await q.query(`insert into inst.evento (titulo, tipo, inicio, local, turma_id, avaliacao_id) values ($1, 'entrega', $2, 'Sala B-204', $3, $4)`,
        ["Trabalho de Engenharia de Software", ts(aula(inicioAtual, 11, g.dia), g.ini), t.id, aval.Trabalho]);
      await q.query(`insert into inst.evento (titulo, tipo, inicio, local, turma_id) values ($1, 'entrega', $2, 'Portal do aluno', $3)`,
        ["Entrega do projeto de Engenharia de Software", ts(addDias(hoje, 5), "23:59"), t.id]);
    }

    // Período anterior: P1, P2 e média final
    const avAnt1 = (await um("insert into inst.avaliacao (turma_id, titulo, tipo, data, peso) values ($1, 'P1', 'prova', $2, 5) returning id",
      [t.ant, iso(aula(inicioAnt, 8, g.dia))])).id;
    const avAnt2 = (await um("insert into inst.avaliacao (turma_id, titulo, tipo, data, peso) values ($1, 'P2', 'prova', $2, 5) returning id",
      [t.ant, iso(aula(inicioAnt, 17, g.dia))])).id;

    for (const a of alunos) {
      const pf = perfil.get(a)!;
      const mAtual = t.matAtual.get(a)!, mAnt = t.matAnt.get(a)!;
      const faltasAtual: [number, number][] = a === lucas ? lucasFaltasAtual[cod]
        : Array.from({ length: 12 }, (_, i) => [i + 1, rnd() > pf.assiduidade ? 2 : 0] as [number, number]).filter(([, n]) => n > 0);
      const faltasAnt: [number, number][] = a === lucas ? lucasFaltasAnt[cod]
        : Array.from({ length: 20 }, (_, i) => [i + 1, rnd() > pf.assiduidade + 0.05 ? 2 : 0] as [number, number]).filter(([, n]) => n > 0);
      for (const [s, n] of faltasAtual) {
        const d = aula(inicioAtual, s, g.dia);
        if (d < hoje) await q.query("insert into inst.falta (matricula_id, data, quantidade) values ($1, $2, $3)", [mAtual, iso(d), n]);
      }
      for (const [s, n] of faltasAnt) {
        await q.query("insert into inst.falta (matricula_id, data, quantidade) values ($1, $2, $3)", [mAnt, iso(aula(inicioAnt, s, g.dia)), n]);
      }
      const notasAtual = a === lucas ? lucasNotas[cod]
        : Object.fromEntries(Object.keys(aval).filter((k) => k !== "P2").map((k) => [k, nota(pf.capacidade)]));
      for (const [titulo, valor] of Object.entries(notasAtual)) {
        await q.query("insert into inst.nota (avaliacao_id, matricula_id, valor) values ($1, $2, $3)", [aval[titulo], mAtual, valor]);
      }
      const mediaAnt = a === lucas ? lucasMediaAnt[cod] : nota(pf.capacidade * 0.95);
      const n1 = Math.round(clamp(mediaAnt + (rnd() - 0.5), 0, 10) * 10) / 10;
      const n2 = Math.round(clamp(2 * mediaAnt - n1, 0, 10) * 10) / 10;
      await q.query("insert into inst.nota (avaliacao_id, matricula_id, valor) values ($1, $2, $3), ($4, $2, $5)", [avAnt1, mAnt, n1, avAnt2, n2]);
      const faltasTotalAnt = faltasAnt.reduce((s, [, n]) => s + n, 0);
      const situacao = mediaAnt < 6 || faltasTotalAnt > 10 ? "reprovado" : "aprovado";
      await q.query("update inst.matricula set media_final = $2, situacao = $3 where id = $1", [mAnt, Math.round((n1 + n2) / 2 * 100) / 100, situacao]);
    }
  }

  // Calendário geral da faculdade
  const eventos: [string, string, Date, string | null, string | null][] = [
    ["Jornada Tecnológica – palestras", "evento", hoje, "19:10", "Auditório · Campus"],
    ["Vencimento da mensalidade", "financeiro", addDias(hoje, 8), null, null],
    ["Semana Acadêmica e minicursos", "evento", addDias(hoje, 12), "19:00", "Auditório"],
    ["Colação de grau – turma SI8N", "evento", addDias(hoje, 20), "18:00", "Ginásio"],
  ];
  for (const [titulo, tipo, d, hora, local] of eventos) {
    await q.query("insert into inst.evento (titulo, tipo, inicio, local) values ($1, $2, $3, $4)", [titulo, tipo, ts(d, hora ?? "00:00"), local]);
  }

  // Horas complementares homologadas
  const cats: Record<string, number> = {};
  for (const [nome, meta, cor] of [["Extensão Comunitária", 100, "#4F46E5"], ["Atividades Culturais", 40, "#10B981"], ["Monitoria", 30, "#F59E0B"], ["Iniciação Científica", 30, "#EF4444"]] as const) {
    cats[nome] = (await um("insert into inst.categoria_atividade (nome, meta_horas, cor) values ($1, $2, $3) returning id", [nome, meta, cor])).id;
  }
  const atividadesLucas: [string, string, number, number][] = [
    ["Extensão Comunitária", "Projeto Inclusão Digital – turma de idosos", 40, 160],
    ["Extensão Comunitária", "Feira de profissões em escola pública", 20, 95],
    ["Extensão Comunitária", "Mutirão de manutenção de computadores", 12, 30],
    ["Atividades Culturais", "Visita técnica ao Museu Catavento", 8, 120],
    ["Atividades Culturais", "Ciclo de palestras de inovação", 16, 60],
    ["Monitoria", "Monitoria de Lógica de Programação", 16, 75],
    ["Iniciação Científica", "Grupo de estudos em ciência de dados", 8, 20],
  ];
  for (const [cat, desc, horas, diasAtras] of atividadesLucas) {
    await q.query("insert into inst.atividade_complementar (aluno_id, categoria_id, descricao, horas, data) values ($1, $2, $3, $4, $5)",
      [lucas, cats[cat], desc, horas, iso(addDias(hoje, -diasAtras))]);
  }
  for (const a of [marina, ...colegas, ...novos]) {
    const quantas = 1 + Math.floor(rnd() * 4);
    for (let k = 0; k < quantas; k++) {
      const [cat, desc] = ([["Extensão Comunitária", "Projeto de extensão"], ["Atividades Culturais", "Palestra"], ["Monitoria", "Monitoria"], ["Iniciação Científica", "Grupo de pesquisa"]] as const)[Math.floor(rnd() * 4)];
      await q.query("insert into inst.atividade_complementar (aluno_id, categoria_id, descricao, horas, data) values ($1, $2, $3, $4, $5)",
        [a, cats[cat], desc, 4 + Math.floor(rnd() * 5) * 4, iso(addDias(hoje, -Math.floor(20 + rnd() * 200)))]);
    }
  }

  // Espaços e a ocupação oficial (o sistema de reservas da faculdade)
  const espacos: Record<string, number> = {};
  for (const [nome, tipo, cap, bloco] of [["Lab. Informática A-301", "laboratorio", 30, "A"], ["Lab. Informática A-302", "laboratorio", 30, "A"], ["Sala de Estudos B-001", "sala_estudo", 12, "B"], ["Sala de Reuniões C-105", "sala_reuniao", 8, "C"]] as const) {
    espacos[nome] = (await um("insert into inst.espaco (nome, tipo, capacidade, bloco) values ($1, $2, $3, $4) returning id", [nome, tipo, cap, bloco])).id;
  }
  const ocupacao: [string, number, string, string][] = [
    ...["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00"].map((h) => ["Lab. Informática A-302", 0, h, "Aula de Redes"] as [string, number, string, string]),
    ["Sala de Estudos B-001", 0, "10:00", "Monitoria"], ["Sala de Estudos B-001", 0, "14:00", "Monitoria"],
    ["Sala de Reuniões C-105", 0, "16:00", "Reunião de colegiado"],
    ["Lab. Informática A-301", 1, "20:00", "Aula de Banco de Dados"], ["Lab. Informática A-302", 1, "08:00", "Curso de extensão"],
  ];
  for (const [nome, dia, hora, finalidade] of ocupacao) {
    const d = addDias(hoje, dia);
    const fim = `${String(Number(hora.slice(0, 2)) + 2).padStart(2, "0")}:00`;
    await q.query("insert into inst.reserva_espaco (espaco_id, inicio, fim, finalidade) values ($1, $2, $3, $4)",
      [espacos[nome], ts(d, hora), ts(d, fim), finalidade]);
  }

  const contatos = [
    ["Secretaria Acadêmica", "Secretaria", "(11) 3385-0000", "2301", "secretaria@unip.br", "Seg–Sex 9h–21h"],
    ["Coord. Sistemas de Informação", "Coordenação", "(11) 3385-0001", "2342", "coord.si@unip.br", "Seg–Sex 10h–20h"],
    ["Biblioteca – Unidade Paraíso", "Biblioteca", "(11) 3385-0200", "2200", "biblioteca@unip.br", "Seg–Sex 8h–22h"],
    ["Central de Estágios", "Estágios", "(11) 3385-0150", "2155", "estagio@unip.br", "Seg–Sex 9h–18h"],
    ["Suporte TI – Laboratórios", "TI", "(11) 3385-0300", "2300", "ti@unip.br", "Seg–Sex 8h–22h"],
    ["Financeiro – Atendimento", "Financeiro", "(11) 3385-0400", "2400", "financeiro@unip.br", "Seg–Sex 9h–18h"],
  ];
  for (const c of contatos) {
    await q.query("insert into inst.contato (nome, setor, telefone, ramal, email, horario) values ($1, $2, $3, $4, $5, $6)", c);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// Banco do Acadly
// ═════════════════════════════════════════════════════════════════════════════

async function semearAcadly(q: Consulta) {
  const rnd = aleatorio(20261219);
  const um = async <T = any>(sql: string, p: unknown[] = []) => (await q.query<any>(sql, p)).rows[0] as T;
  const { hoje, inicioAtual } = calendario();

  const idDe = async (email: string) => (await um<{ id: string }>("select id from usuario where email = $1", [email])).id;
  const lucas = await idDe("lucas.silva@example.com");
  const marina = await idDe("marina.costa@example.com");
  const admin = await idDe("admin@example.com");
  const prof: Record<string, string> = {};
  for (const d of DOCENTES) prof[d.chave] = await idDe(d.email);
  const colegas: string[] = [];
  for (let i = 0; i < COLEGAS.length; i++) colegas.push(await idDe(emailColega(i)));

  const turma: Record<string, number> = {};
  for (const r of (await q.query<{ id: number; sigla: string }>(`
      select t.id, d.sigla from inst.turma t join inst.disciplina d on d.id = t.disciplina_id
      where t.periodo_id = (select id from inst.periodo_letivo order by inicio desc limit 1)`)).rows) {
    turma[{ "ES": "ES", "BD II": "BD", "Cálc III": "CAL", "Física": "FIS" }[r.sigla] ?? r.sigla] = r.id;
  }
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  // ── Sessões de estudo (Pomodoro) ────────────────────────────────────────────
  const horasLucas = [5, 6, 6, 7, 6, 8, 8, 10, 9, 13, 12, 16, 15];
  const parte: Record<string, number> = { CAL: 0.34, ES: 0.29, BD: 0.21, FIS: 0.16 };
  for (let s = 1; s <= 13; s++) {
    for (const [cod, t] of Object.entries(turma)) {
      const minutos = Math.round(horasLucas[s - 1] * parte[cod] * 60);
      for (const [k, desloc] of [[0, 1], [1, 4]] as const) {
        const d = addDias(inicioAtual, (s - 1) * 7 + desloc + (cod === "CAL" ? 1 : 0));
        if (d > hoje) continue;
        await q.query("insert into sessao_estudo (usuario_id, turma_id, inicio, duracao_min, origem) values ($1, $2, $3, $4, $5)",
          [lucas, t, ts(d, k === 0 ? "21:00" : "14:00"), Math.max(10, Math.round(minutos / 2)), k === 0 ? "pomodoro" : "manual"]);
      }
    }
  }
  for (const u of [marina, ...colegas]) {
    const ritmo = 0.5 + rnd() * 4;
    for (const t of Object.values(turma)) {
      for (let s = 1; s <= 13; s++) {
        const d = addDias(inicioAtual, (s - 1) * 7 + 2);
        if (d > hoje || rnd() < 0.25) continue;
        await q.query("insert into sessao_estudo (usuario_id, turma_id, inicio, duracao_min) values ($1, $2, $3, $4)",
          [u, t, ts(d, "20:00"), Math.round(clamp(ritmo * 60 / 4 * (0.6 + rnd() * 0.8), 10, 300))]);
      }
    }
  }

  // ── Tarefas do Lucas ────────────────────────────────────────────────────────
  const tarefas: [string, string | null, string | null, number, string, boolean][] = [
    ["Lista 4 de integrais", "CAL", null, 2, "alta", false],
    ["Leitura Cap. 5 – Sommerville", "ES", null, 4, "media", false],
    ["Relatório de Estágio", null, "Estágio", 5, "alta", false],
    ["Exercícios de Física Aplicada", "FIS", null, -1, "baixa", true],
    ["Revisar normalização para a P2", "BD", null, 9, "alta", false],
  ];
  for (const [titulo, cod, texto, diasAte, prioridade, feita] of tarefas) {
    await q.query(
      `insert into tarefa (usuario_id, turma_id, titulo, disciplina_texto, prazo, prioridade, concluida, concluida_em)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [lucas, cod ? turma[cod] : null, titulo, texto, iso(addDias(hoje, diasAte)), prioridade, feita, feita ? ts(hoje, "08:00") : null]);
  }

  // ── Compromissos pessoais ───────────────────────────────────────────────────
  const pessoais: [string, string, string, number, string, string | null][] = [
    [lucas, "Grupo de estudos de Cálculo", "academico", 1, "18:00", "Biblioteca"],
    [lucas, "Dentista", "pessoal", 3, "10:00", null],
    [prof.ricardo, "Preparar a aula de testes", "academico", 1, "15:00", null],
  ];
  for (const [dono, titulo, tipo, dia, hora, local] of pessoais) {
    await q.query("insert into evento_pessoal (dono_id, titulo, tipo, inicio, local) values ($1, $2, $3, $4, $5)",
      [dono, titulo, tipo, ts(addDias(hoje, dia), hora), local]);
  }

  // ── Avisos dos professores (publicados uma vez, para a turma toda) ──────────
  const avisos: [string, string, string, string, string, string, number][] = [
    ["ES", prof.ricardo, "Jornada Tecnológica começa hoje",
      "Inscrevam-se pelo link do evento e registrem a presença pelo QR Code ao final de cada palestra. Depois, enviem o relatório manuscrito: cada palestra vale até 7 h de atividades complementares.",
      "aviso", "Professor · repassado da Coordenação", 0],
    ["CAL", prof.marcos, "P2 de Cálculo III na próxima aula",
      "Conteúdo: integrais duplas, Fubini e coordenadas polares. Pode levar calculadora e o formulário oficial.", "urgente", "Professor", 0],
    ["BD", prof.ana, "Material da aula 10 publicado",
      "Os slides de Transações e ACID já estão em Meu Dashboard → Slides & resumos, com flashcards para revisar.", "info", "Professor", 1],
    ["FIS", prof.helena, "Lista de exercícios de energia",
      "Resolvam os exercícios 1 a 8 do capítulo 6. Vamos corrigir juntos na próxima aula.", "info", "Professor", 2],
  ];
  for (const [cod, autor, titulo, msg, tipo, origem, diasAtras] of avisos) {
    const a = await um("insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem, publicado_em) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [turma[cod], autor, titulo, msg, tipo, origem, ts(addDias(hoje, -diasAtras), diasAtras === 0 ? "13:08" : "10:00")]);
    for (const u of colegas.slice(0, 4 + Math.floor(rnd() * 8))) {
      await q.query("insert into leitura_aviso (aviso_id, usuario_id) values ($1, $2)", [a.id, u]);
    }
    if (diasAtras > 0) await q.query("insert into leitura_aviso (aviso_id, usuario_id) values ($1, $2)", [a.id, lucas]);
  }

  await q.query(
    `insert into notificacao (usuario_id, tipo, titulo, mensagem, origem) values
     ($1, 'aviso', 'Prazo se aproximando', 'A entrega do projeto de Engenharia de Software vence em 5 dias (calendário da faculdade).', 'prazo')`,
    [lucas]);

  // ── Materiais dos professores: arquivo PDF + trechos por slide ──────────────
  const materiais: [string, string, string, number, [number, string, string, boolean, string?, string?][]][] = [
    ["ES", "ricardo", "Aula 07 · Processos e métodos ágeis", 41, [
      [3, "Modelo cascata", "Fases sequenciais: requisitos, projeto, implementação, testes e manutenção. Indicado quando os requisitos são estáveis.", true],
      [8, "Scrum: papéis e cerimônias", "Product Owner, Scrum Master e Time de Desenvolvimento. Cerimônias: planning, daily, review e retrospectiva.", true, "O que é uma Sprint?", "Ciclo fixo de 1 a 4 semanas com incremento utilizável."],
      [12, "Requisitos funcionais e não funcionais", "RF descrevem o que o sistema faz; RNF descrevem restrições de qualidade como desempenho, segurança e usabilidade.", true, "RF vs. RNF?", "O que o sistema faz vs. como ele se comporta."],
      [15, "Dívida técnica e refatoração", "Refatorar é melhorar a estrutura interna sem alterar o comportamento. Dívida técnica é o custo futuro de atalhos tomados hoje.", false, "O que é refatoração?", "Melhorar a estrutura interna sem mudar o comportamento."],
    ]],
    ["ES", "ricardo", "Aula 08 · UML e testes", 34, [
      [4, "Diagrama de casos de uso", "Representa atores e as funcionalidades que o sistema oferece a eles. Base para levantar requisitos funcionais.", true],
      [9, "Diagrama de classes", "Mostra classes, atributos, métodos e relações como associação, herança e composição.", true],
      [14, "Níveis de teste", "Teste de unidade, integração, sistema e aceitação, em ordem crescente de abrangência.", false, "Ordem dos testes?", "Unidade → integração → sistema → aceitação."],
    ]],
    ["BD", "ana", "Aula 09 · Normalização e índices", 44, [
      [5, "Formas normais", "A 1FN elimina grupos repetidos, a 2FN remove dependências parciais e a 3FN remove dependências transitivas.", true, "O que a 3FN elimina?", "Dependências transitivas."],
      [11, "Índices", "Índices aceleram leituras em colunas muito filtradas ou usadas em JOIN, mas custam espaço e escrita.", false, "Quando usar índice?", "Colunas muito filtradas ou usadas em JOIN."],
      [17, "JOINs", "INNER JOIN retorna correspondências; LEFT e RIGHT JOIN preservam todas as linhas de um dos lados.", true],
    ]],
    ["BD", "ana", "Aula 10 · Transações e ACID", 1, [
      [4, "Propriedades ACID", "Atomicidade, consistência, isolamento e durabilidade garantem transações confiáveis.", true, "O que é ACID?", "Atomicidade, consistência, isolamento e durabilidade."],
      [9, "Isolamento e deadlock", "Níveis de isolamento controlam a concorrência. Deadlock ocorre quando transações esperam recursos uma da outra indefinidamente.", true, "O que é deadlock?", "Transações esperando recursos uma da outra para sempre."],
      [13, "Views e stored procedures", "Views e procedures encapsulam regras e consultas no próprio banco de dados.", false],
    ]],
    ["CAL", "marcos", "Aula 11 · Integrais duplas", 40, [
      [3, "Definição de integral dupla", "Calcula o volume sob uma superfície z = f(x, y) sobre uma região R do plano. Com f = 1, representa a área de R.", true, "∬ 1 dA representa?", "A área da região R."],
      [7, "Teorema de Fubini", "Permite integrar de forma iterada, dx dy ou dy dx, quando f é contínua em uma região retangular.", true, "Quando usar Fubini?", "Função contínua em região retangular."],
      [10, "Inversão da ordem de integração", "Em regiões não retangulares, trocar a ordem simplifica a conta. Desenhe a região antes de reescrever os limites.", true],
    ]],
    ["CAL", "marcos", "Aula 12 · Coordenadas polares", 33, [
      [4, "Mudança para polares", "Útil em regiões circulares: x = r cos θ, y = r sen θ e dA = r dr dθ.", true, "Jacobiano em polares?", "r."],
      [8, "Volume e área em polares", "Aplicações em volume de sólidos de revolução e áreas limitadas por curvas polares.", true],
      [11, "Integrais triplas", "Estendem a ideia para calcular massa e volume de sólidos em três dimensões.", false],
    ]],
    ["FIS", "helena", "Aula 06 · Energia e termodinâmica", 39, [
      [5, "Leis de Newton e corpo livre", "A força resultante é F = m · a. O diagrama de corpo livre isola o corpo e todas as forças sobre ele.", true, "F = ?", "m · a."],
      [9, "Conservação de energia", "A energia mecânica se conserva na ausência de atrito. Energia cinética: ½ m v².", true, "Energia cinética?", "½ m v²."],
      [14, "Primeira lei da termodinâmica", "A variação de energia interna é ΔU = Q − W: calor recebido menos trabalho realizado.", false, "1ª lei da termodinâmica?", "ΔU = Q − W."],
    ]],
  ];
  // Cada trecho é uma página do PDF: a citação "pág. N" bate com o arquivo que o estudante baixa.
  for (const [cod, chave, titulo, diasAtras, trechos] of materiais) {
    const nomeArquivo = `${titulo.split(" · ")[0].toLowerCase().replace(/\s+/g, "-")}.pdf`;
    const pdf = gerarPdf(trechos.map(([, tt, x], i) => ({ titulo: tt, texto: x, rodape: `${titulo} · pág. ${i + 1} de ${trechos.length}` })));
    const m = await um(
      `insert into material (turma_id, autor_id, titulo, arquivo_nome, arquivo_tipo, arquivo_tamanho, publicado_em)
       values ($1, $2, $3, $4, 'pdf', $5, $6) returning id`,
      [turma[cod], prof[chave], titulo, nomeArquivo, pdf.length, ts(addDias(hoje, -diasAtras), "09:00")]);
    await q.query("insert into arquivo_material (material_id, conteudo, sha256) values ($1, decode($2, 'base64'), $3)",
      [m.id, pdf.toString("base64"), crypto.createHash("sha256").update(pdf).digest("hex")]);
    for (const [i, [, tt, x, prova, p, r]] of trechos.entries()) {
      await q.query("insert into trecho_material (material_id, numero, titulo, texto, ponto_prova, pergunta, resposta) values ($1, $2, $3, $4, $5, $6, $7)",
        [m.id, i + 1, tt, x, prova, p ?? null, r ?? null]);
    }
  }

  // ── Base de conhecimento do assistente (respostas da plataforma) ────────────
  const base: [string, string[], string][] = [
    ["Financeiro", ["boleto", "mensalidade", "pagamento", "financeiro", "acordo"], "Boletos, acordos e segunda via ficam no portal financeiro da UNIP. Atendimento: (11) 3385-0400, de segunda a sexta, das 9h às 18h."],
    ["Estágio", ["estagio", "relatorio de estagio", "contrato de estagio"], "Relatórios e contratos de estágio são protocolados na Central de Estágios (ramal 2155, estagio@unip.br) ou pelo portal do aluno."],
    ["Biblioteca", ["biblioteca", "livro", "emprestimo", "renovacao"], "A biblioteca abre de segunda a sexta, das 8h às 22h, e aos sábados, das 8h às 16h. Renovações: (11) 3385-0200, ramal 2200."],
    ["Secretaria", ["secretaria", "historico", "declaracao", "documento", "rematricula", "matricula"], "A Secretaria Acadêmica atende de segunda a sexta, das 9h às 21h. Ramal 2301 · secretaria@unip.br. Matrícula, histórico e declarações são feitos por lá."],
    ["Correção de notas e faltas", ["nota errada", "corrigir nota", "falta errada", "corrigir falta", "revisao de nota", "abonar falta"], "Notas e faltas são lançadas pela faculdade e o Acadly só mostra o que está no sistema dela. Se algo estiver errado, fale com o professor da disciplina ou abra um pedido na Secretaria Acadêmica."],
    ["Reservas", ["reserva", "reservar", "laboratorio", "sala de estudo", "sala de reuniao"], "No Acadly, os professores pedem a reserva de laboratórios e salas, e a faculdade analisa cada pedido. Estudantes reservam pelos canais oficiais da faculdade (biblioteca ou coordenação)."],
    ["Pomodoro", ["pomodoro", "timer", "cronometro", "foco", "concentrar"], "O Pomodoro fica na aba Tarefas: 25 min de foco e 5 min de pausa. Cada sessão concluída entra nas suas horas de estudo do Dashboard."],
    ["Frequência", ["frequencia minima", "reprovar por falta", "limite de faltas", "presenca minima"], "É preciso ter pelo menos 75% de presença em cada disciplina: em uma disciplina de 40 aulas, o limite é de 10 faltas."],
    ["Horas complementares", ["regra das horas", "como registrar horas", "comprovante", "registrar atividade"], "O curso exige 200 h de atividades complementares. Para registrar uma atividade, entregue o comprovante pelo portal do aluno ou na Secretaria; depois de homologada, ela aparece no Acadly."],
    ["Saudação", ["ola", "oi", "bom dia", "boa tarde", "boa noite"], "Olá! Posso responder sobre suas aulas, provas, faltas, notas, avisos da turma, horas complementares e serviços da UNIP."],
  ];
  for (const [cat, kw, resp] of base) {
    await q.query("insert into base_conhecimento (categoria, palavras_chave, resposta, atualizado_por) values ($1, $2, $3, $4)", [cat, kw, resp, admin]);
  }

  // Perguntas antigas no assistente (para as dúvidas frequentes do professor)
  const duvidas = ["o que cai na prova de calculo", "como resolver integrais duplas", "integrais em coordenadas polares", "quando e a prova de calculo", "exercicios de integrais duplas"];
  for (const [i, u] of colegas.slice(0, 8).entries()) {
    await q.query("insert into interacao_assistente (usuario_id, canal, pergunta, resposta, turma_id) values ($1, 'chatbot', $2, '-', $3)",
      [u, duvidas[i % duvidas.length], turma.CAL]);
  }

  // Pedido de reserva já enviado pelo professor Ricardo (para a tela de solicitações)
  const lab = await um<{ id: number }>("select id from inst.espaco where nome = 'Lab. Informática A-301'");
  await q.query("insert into solicitacao_reserva (solicitante_id, espaco_id, inicio, fim, motivo) values ($1, $2, $3, $4, $5)",
    [prof.ricardo, lab.id, ts(addDias(hoje, 2), "10:00"), ts(addDias(hoje, 2), "12:00"), "Aula prática de testes automatizados"]);

  // Solicitação LGPD de exemplo para o painel do administrador
  await q.query("insert into solicitacao_lgpd (usuario_id, tipo, detalhes) values ($1, 'acesso', 'Quero uma cópia dos meus dados.')", [colegas[2]]);
}
