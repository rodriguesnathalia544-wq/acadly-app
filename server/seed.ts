// Dados de demonstração do Acadly.
// As datas são calculadas a partir do dia em que o seed roda (a semana atual é
// sempre a 13ª do período), então rode `npm run db:reset` perto da apresentação.
import type { Banco, Consulta } from "./banco";
import type { Auth } from "./auth";

// Senha das contas de demonstração. Numa publicação aberta, troque pela variável SENHA_DEMO.
export const SENHA_DEMO = process.env.SENHA_DEMO || "acadly2026";

type Conta = { email: string; nome: string; papel: "estudante" | "professor" | "administrador"; descricao: string; validado?: boolean; ra?: string };

export const CONTAS_DEMO: Conta[] = [
  { email: "lucas.silva@example.com", nome: "Lucas Silva", papel: "estudante", descricao: "Estudante do 4º semestre", ra: "2412345" },
  { email: "marina.costa@example.com", nome: "Marina Costa", papel: "estudante", descricao: "Representante da turma SI4N", ra: "2412377" },
  { email: "ricardo.rodrigues@example.com", nome: "Ricardo Rodrigues", papel: "professor", descricao: "Professor de Engenharia de Software", validado: true },
  { email: "paulo.mendes@example.com", nome: "Paulo Mendes", papel: "professor", descricao: "Professor aguardando validação", validado: false },
  { email: "admin@example.com", nome: "Equipe Acadly", papel: "administrador", descricao: "Administrador da plataforma" },
];

const OUTROS_PROFESSORES: Conta[] = [
  { email: "ana.souza@example.com", nome: "Ana Souza", papel: "professor", descricao: "Banco de Dados", validado: true },
  { email: "marcos.tavares@example.com", nome: "Marcos Tavares", papel: "professor", descricao: "Cálculo", validado: true },
  { email: "helena.prado@example.com", nome: "Helena Prado", papel: "professor", descricao: "Física", validado: true },
];

const COLEGAS = [
  "Ana Beatriz Lima", "Bruno Henrique Alves", "Camila Rocha", "Diego Martins", "Eduarda Freitas",
  "Felipe Nogueira", "Gabriela Pires", "Henrique Duarte", "Isabela Moura", "João Pedro Ramos",
  "Karina Teles", "Leonardo Batista", "Mariana Campos",
];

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

// O seed roda quando ainda não há instituição cadastrada (banco novo).
export async function precisaSemear(banco: Banco): Promise<boolean> {
  return banco.sistema(async (q) => (await q.query<{ n: number }>("select count(*)::int as n from instituicao")).rows[0].n === 0);
}

export async function semear(banco: Banco, auth: Auth): Promise<void> {
  // 1) Contas de login, criadas pela própria biblioteca (senha vira hash).
  //    Se uma rodada anterior parou no meio, reaproveita as contas que já existem.
  const authIds = new Map<string, string>();
  for (const c of [...CONTAS_DEMO, ...OUTROS_PROFESSORES]) {
    const existente = (await banco.sistema((q) => q.query<{ id: string }>("select id from auth_user where email = $1", [c.email]))).rows[0];
    if (existente) {
      authIds.set(c.email, existente.id);
      continue;
    }
    const r: any = await auth.api.signUpEmail({ body: { email: c.email, password: SENHA_DEMO, name: c.nome } });
    authIds.set(c.email, r.user.id);
  }
  await banco.sistema((q) => q.query("delete from auth_session"));

  // 2) Dados acadêmicos numa única transação.
  await banco.sistema(async (q) => {
    await q.query("begin");
    try {
      await semearDados(q, authIds);
      await q.query("commit");
    } catch (e) {
      await q.query("rollback");
      throw e;
    }
  });
}

async function semearDados(q: Consulta, authIds: Map<string, string>) {
  const rnd = aleatorio(20261216);
  const um = async <T = any>(sql: string, p: unknown[] = []) => (await q.query<any>(sql, p)).rows[0] as T;

  const hoje = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const inicioAtual = addDias(segundaDe(hoje), -7 * 12);      // semana atual = 13
  const inicioAnt = addDias(inicioAtual, -7 * 26);
  const codAtual = codigoPeriodo(inicioAtual);
  let codAnt = codigoPeriodo(inicioAnt);
  if (codAnt === codAtual) codAnt = anterior(codAtual);

  // Instituição, curso, períodos
  const inst = await um("insert into instituicao (nome, sigla) values ('Universidade Paulista', 'UNIP') returning id");
  const curso = await um(
    "insert into curso (instituicao_id, nome, sigla, total_semestres, horas_complementares_exigidas) values ($1, 'Sistemas de Informação', 'SI', 8, 200) returning id",
    [inst.id]);
  const pAnt = await um("insert into periodo_letivo (codigo, inicio, fim, semanas) values ($1, $2, $3, 20) returning id",
    [codAnt, iso(inicioAnt), iso(addDias(inicioAnt, 7 * 20 - 3))]);
  const pAtual = await um("insert into periodo_letivo (codigo, inicio, fim, semanas) values ($1, $2, $3, 20) returning id",
    [codAtual, iso(inicioAtual), iso(addDias(inicioAtual, 7 * 20 - 3))]);

  // Usuários
  // O cadastro pela biblioteca já criou o perfil como estudante; aqui ele recebe o papel e os dados certos.
  const usuario = async (c: Conta, extra: { semestre?: number } = {}) =>
    (await um(
      `insert into usuario (nome, email, papel, ra, curso_id, semestre_atual, professor_validado, auth_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (email) do update set
         nome = excluded.nome, papel = excluded.papel, ra = excluded.ra, curso_id = excluded.curso_id,
         semestre_atual = excluded.semestre_atual, professor_validado = excluded.professor_validado, auth_id = excluded.auth_id
       returning id`,
      [c.nome, c.email, c.papel, c.ra ?? null, c.papel === "estudante" ? curso.id : null,
       c.papel === "estudante" ? extra.semestre ?? 4 : null, c.validado ?? false, authIds.get(c.email) ?? null],
    )).id as string;

  const id: Record<string, string> = {};
  for (const c of [...CONTAS_DEMO, ...OUTROS_PROFESSORES]) id[c.email.split("@")[0]] = await usuario(c);
  const lucas = id["lucas.silva"], marina = id["marina.costa"], admin = id["admin"];
  const colegas: string[] = [];
  for (let i = 0; i < COLEGAS.length; i++) {
    colegas.push(await usuario({
      nome: COLEGAS[i], email: `colega${String(i + 1).padStart(2, "0")}@semente.invalid`, papel: "estudante",
      descricao: "", ra: String(2412300 + i),
    }));
  }
  const estudantes = [lucas, marina, ...colegas];

  // Grade: Engenharia de Software e BD II caem no dia em que o seed roda (se for dia útil).
  const diaBase = diaIso(hoje) <= 5 ? diaIso(hoje) : 1;
  const dias = [0, 1, 2, 3, 4].map((k) => ((diaBase - 1 + k) % 5) + 1);
  const grade = [
    { cod: "ES", nome: "Engenharia de Software", sigla: "ES", ant: "Fundamentos de Engenharia de Software", antSigla: "Fund. ES", prof: "ricardo.rodrigues", dia: dias[0], ini: "19:00", fim: "20:40", sala: "B-204" },
    { cod: "BD", nome: "Banco de Dados II", sigla: "BD II", ant: "Banco de Dados I", antSigla: "BD I", prof: "ana.souza", dia: dias[0], ini: "20:50", fim: "22:30", sala: "A-115" },
    { cod: "CAL", nome: "Cálculo III", sigla: "Cálc III", ant: "Cálculo II", antSigla: "Cálc II", prof: "marcos.tavares", dia: dias[2], ini: "19:00", fim: "20:40", sala: "B-310" },
    { cod: "FIS", nome: "Física Aplicada", sigla: "Física", ant: "Física Geral", antSigla: "Fís. Geral", prof: "helena.prado", dia: dias[1], ini: "20:50", fim: "22:30", sala: "C-102" },
  ];

  const aula = (inicio: Date, semana: number, dia: number) => addDias(inicio, (semana - 1) * 7 + (dia - 1));
  const proximaAula = (dia: number) => { for (let k = 1; k <= 7; k++) { const d = addDias(hoje, k); if (diaIso(d) === dia) return d; } return addDias(hoje, 7); };

  type T = { id: number; ant: number; matAtual: Map<string, number>; matAnt: Map<string, number>; g: typeof grade[number] };
  const turmas: Record<string, T> = {};

  for (const g of grade) {
    const dAnt = await um("insert into disciplina (curso_id, codigo, nome, sigla, semestre_sugerido) values ($1, $2, $3, $4, 3) returning id",
      [curso.id, `SI-${g.cod}1`, g.ant, g.antSigla]);
    const dAtual = await um("insert into disciplina (curso_id, codigo, nome, sigla, semestre_sugerido, anterior_id) values ($1, $2, $3, $4, 4, $5) returning id",
      [curso.id, `SI-${g.cod}2`, g.nome, g.sigla, dAnt.id]);
    const tAnt = await um("insert into turma (disciplina_id, periodo_id, codigo, professor_id) values ($1, $2, 'SI3N', $3) returning id",
      [dAnt.id, pAnt.id, id[g.prof]]);
    const tAtual = await um("insert into turma (disciplina_id, periodo_id, codigo, professor_id) values ($1, $2, 'SI4N', $3) returning id",
      [dAtual.id, pAtual.id, id[g.prof]]);
    for (const t of [tAnt.id, tAtual.id]) {
      await q.query("insert into horario_aula (turma_id, dia_semana, inicio, fim, sala) values ($1, $2, $3, $4, $5)",
        [t, g.dia, g.ini, g.fim, g.sala]);
    }
    const matAtual = new Map<string, number>(), matAnt = new Map<string, number>();
    for (const e of estudantes) {
      matAtual.set(e, (await um("insert into matricula (aluno_id, turma_id, representante) values ($1, $2, $3) returning id",
        [e, tAtual.id, e === marina])).id);
      matAnt.set(e, (await um("insert into matricula (aluno_id, turma_id, situacao) values ($1, $2, 'aprovado') returning id",
        [e, tAnt.id])).id);
    }
    turmas[g.cod] = { id: tAtual.id, ant: tAnt.id, matAtual, matAnt, g };
  }

  // ── Perfil de cada colega (desempenho sintético, mas coerente) ──────────────
  const perfil = new Map<string, { capacidade: number; assiduidade: number; estudo: number }>();
  for (const e of estudantes) {
    perfil.set(e, { capacidade: 0.35 + rnd() * 0.6, assiduidade: 0.55 + rnd() * 0.45, estudo: 0.5 + rnd() * 4 });
  }

  // Lucas: os números do protótipo (faltas por disciplina, notas, horas de estudo).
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
    // Avaliações do período atual
    const semanaP2 = cod === "CAL" ? null : cod === "ES" ? 17 : cod === "BD" ? 18 : 16;
    const dataP2 = semanaP2 ? aula(inicioAtual, semanaP2, g.dia) : proximaAula(g.dia);
    const aval: Record<string, number> = {};
    aval.P1 = (await um("insert into avaliacao (turma_id, titulo, tipo, data, peso, sala, criado_por) values ($1, 'P1', 'prova', $2, 4, $3, $4) returning id",
      [t.id, iso(aula(inicioAtual, 8, g.dia)), g.sala, id[g.prof]])).id;
    aval.P2 = (await um("insert into avaliacao (turma_id, titulo, tipo, data, peso, sala, criado_por) values ($1, 'P2', 'prova', $2, 4, $3, $4) returning id",
      [t.id, iso(dataP2), g.sala, id[g.prof]])).id;
    if (cod === "ES") aval.Trabalho = (await um("insert into avaliacao (turma_id, titulo, tipo, data, peso, criado_por) values ($1, 'Trabalho', 'trabalho', $2, 2, $3) returning id",
      [t.id, iso(aula(inicioAtual, 11, g.dia)), id[g.prof]])).id;
    if (cod === "CAL") aval.Lista = (await um("insert into avaliacao (turma_id, titulo, tipo, data, peso, criado_por) values ($1, 'Lista', 'atividade', $2, 2, $3) returning id",
      [t.id, iso(aula(inicioAtual, 10, g.dia)), id[g.prof]])).id;

    // Eventos da agenda ligados às provas
    for (const [titulo, data] of [["P1", aula(inicioAtual, 8, g.dia)], ["P2", dataP2]] as const) {
      await q.query(
        `insert into evento (titulo, tipo, inicio, fim, local, turma_id, avaliacao_id, criado_por)
         values ($1, 'prova', $2, $3, $4, $5, $6, $7)`,
        [`${titulo} de ${g.nome}`, ts(data, g.ini), ts(data, g.fim), `Sala ${g.sala}`, t.id, aval[titulo], id[g.prof]]);
    }

    // Período anterior: P1, P2 e média final
    const avAnt1 = (await um("insert into avaliacao (turma_id, titulo, tipo, data, peso) values ($1, 'P1', 'prova', $2, 5) returning id",
      [t.ant, iso(aula(inicioAnt, 8, g.dia))])).id;
    const avAnt2 = (await um("insert into avaliacao (turma_id, titulo, tipo, data, peso) values ($1, 'P2', 'prova', $2, 5) returning id",
      [t.ant, iso(aula(inicioAnt, 17, g.dia))])).id;

    for (const e of estudantes) {
      const pf = perfil.get(e)!;
      const mAtual = t.matAtual.get(e)!, mAnt = t.matAnt.get(e)!;

      // Faltas
      const faltasAtual: [number, number][] = e === lucas ? lucasFaltasAtual[cod]
        : Array.from({ length: 12 }, (_, i) => [i + 1, rnd() > pf.assiduidade ? 2 : 0] as [number, number]).filter(([, n]) => n > 0);
      const faltasAnt: [number, number][] = e === lucas ? lucasFaltasAnt[cod]
        : Array.from({ length: 20 }, (_, i) => [i + 1, rnd() > pf.assiduidade + 0.05 ? 2 : 0] as [number, number]).filter(([, n]) => n > 0);
      for (const [s, n] of faltasAtual) {
        const d = aula(inicioAtual, s, g.dia);
        if (d < hoje) await q.query("insert into falta (matricula_id, data, quantidade) values ($1, $2, $3)", [mAtual, iso(d), n]);
      }
      for (const [s, n] of faltasAnt) {
        await q.query("insert into falta (matricula_id, data, quantidade) values ($1, $2, $3)", [mAnt, iso(aula(inicioAnt, s, g.dia)), n]);
      }

      // Notas do período atual
      const notasAtual = e === lucas ? lucasNotas[cod]
        : Object.fromEntries(Object.keys(aval).filter((k) => k !== "P2").map((k) => [k, nota(pf.capacidade)]));
      for (const [titulo, valor] of Object.entries(notasAtual)) {
        await q.query("insert into nota (avaliacao_id, aluno_id, valor) values ($1, $2, $3)", [aval[titulo], e, valor]);
      }

      // Período anterior
      const mediaAnt = e === lucas ? lucasMediaAnt[cod] : nota(pf.capacidade * 0.95);
      const n1 = Math.round(clamp(mediaAnt + (rnd() - 0.5), 0, 10) * 10) / 10;
      const n2 = Math.round(clamp(2 * mediaAnt - n1, 0, 10) * 10) / 10;
      await q.query("insert into nota (avaliacao_id, aluno_id, valor) values ($1, $2, $3), ($4, $2, $5)", [avAnt1, e, n1, avAnt2, n2]);
      const faltasTotalAnt = faltasAnt.reduce((a, [, n]) => a + n, 0);
      const situacao = mediaAnt < 6 || faltasTotalAnt > 10 ? "reprovado" : "aprovado";
      await q.query("update matricula set media_final = $2, situacao = $3 where id = $1", [mAnt, Math.round((n1 + n2) / 2 * 100) / 100, situacao]);
    }
  }

  // ── Sessões de estudo (Pomodoro) ────────────────────────────────────────────
  const horasLucas = [5, 6, 6, 7, 6, 8, 8, 10, 9, 13, 12, 16, 15];
  const parte: Record<string, number> = { CAL: 0.34, ES: 0.29, BD: 0.21, FIS: 0.16 };
  for (let s = 1; s <= 13; s++) {
    for (const [cod, t] of Object.entries(turmas)) {
      const minutos = Math.round(horasLucas[s - 1] * parte[cod] * 60);
      for (const [k, desloc] of [[0, 1], [1, 4]] as const) {
        const d = addDias(inicioAtual, (s - 1) * 7 + desloc + (cod === "CAL" ? 1 : 0));
        if (d > hoje) continue;
        await q.query("insert into sessao_estudo (aluno_id, turma_id, inicio, duracao_min, origem) values ($1, $2, $3, $4, $5)",
          [lucas, t.id, ts(d, k === 0 ? "21:00" : "14:00"), Math.max(10, Math.round(minutos / 2)), k === 0 ? "pomodoro" : "manual"]);
      }
    }
  }
  for (const e of estudantes.filter((x) => x !== lucas)) {
    const pf = perfil.get(e)!;
    for (const t of Object.values(turmas)) {
      for (let s = 1; s <= 13; s++) {
        const d = addDias(inicioAtual, (s - 1) * 7 + 2);
        if (d > hoje || rnd() < 0.25) continue;
        await q.query("insert into sessao_estudo (aluno_id, turma_id, inicio, duracao_min) values ($1, $2, $3, $4)",
          [e, t.id, ts(d, "20:00"), Math.round(clamp(pf.estudo * 60 / 4 * (0.6 + rnd() * 0.8), 10, 300))]);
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
  for (const [titulo, cod, texto, dias, prioridade, feita] of tarefas) {
    await q.query(
      `insert into tarefa (aluno_id, turma_id, titulo, disciplina_texto, prazo, prioridade, concluida, concluida_em)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [lucas, cod ? turmas[cod].id : null, titulo, texto, iso(addDias(hoje, dias)), prioridade, feita, feita ? ts(hoje, "08:00") : null]);
  }

  // ── Eventos institucionais e da turma ───────────────────────────────────────
  const eventos: [string, string, Date, string | null, string | null, number | null][] = [
    ["Jornada Tecnológica – palestras", "evento", hoje, "19:10", "Auditório · Campus", null],
    ["Entrega do trabalho de Engenharia de Software", "entrega", addDias(hoje, 5), "23:59", "Portal UNIP", turmas.ES.id],
    ["Vencimento da mensalidade", "financeiro", addDias(hoje, 8), null, null, null],
    ["Semana Acadêmica", "evento", addDias(hoje, 12), "19:00", "Auditório", null],
    ["Colação de grau – turma SI8N", "evento", addDias(hoje, 20), "18:00", "Ginásio", null],
  ];
  for (const [titulo, tipo, d, hora, local, turma] of eventos) {
    await q.query("insert into evento (titulo, tipo, inicio, local, turma_id, criado_por) values ($1, $2, $3, $4, $5, $6)",
      [titulo, tipo, ts(d, hora ?? "00:00"), local, turma, turma ? marina : admin]);
  }

  // ── Avisos (o caso real da turma, agora publicado uma vez para todos) ───────
  const avisos: [number | null, string, string, string, string, string, number][] = [
    [turmas.ES.id, marina, "Jornada Tecnológica começa hoje",
      "Inscreva-se pelo link do evento e registre a presença pelo QR Code ao final de cada palestra. Depois, envie o relatório manuscrito: cada palestra vale até 7 h de atividades complementares.",
      "aviso", "Teams · Coordenação", 0],
    [turmas.CAL.id, id["marcos.tavares"], "P2 de Cálculo III na próxima aula",
      "Conteúdo: integrais duplas, Fubini e coordenadas polares. Pode levar calculadora e o formulário oficial.", "urgente", "Professor", 0],
    [turmas.BD.id, id["ana.souza"], "Material da aula 10 publicado",
      "Os slides de Transações e ACID já estão em Meu Dashboard → Slides & resumos, com flashcards para revisar.", "info", "Professor", 1],
    [null, admin, "Inscrições abertas para os minicursos",
      "A Semana Acadêmica tem minicursos de Python, Power BI e carreira em dados. Vagas limitadas.", "info", "Coordenação", 2],
  ];
  for (const [turma, autor, titulo, msg, tipo, origem, diasAtras] of avisos) {
    const a = await um("insert into aviso (turma_id, autor_id, titulo, mensagem, tipo, origem, publicado_em) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [turma, autor, titulo, msg, tipo, origem, ts(addDias(hoje, -diasAtras), diasAtras === 0 ? "13:08" : "10:00")]);
    for (const e of colegas.slice(0, 4 + Math.floor(rnd() * 8))) {
      await q.query("insert into leitura_aviso (aviso_id, usuario_id) values ($1, $2)", [a.id, e]);
    }
    if (diasAtras > 0) await q.query("insert into leitura_aviso (aviso_id, usuario_id) values ($1, $2)", [a.id, lucas]);
  }

  await q.query(
    `insert into notificacao (usuario_id, tipo, titulo, mensagem, origem) values
     ($1, 'aviso', 'Prazo se aproximando', 'A entrega do trabalho de Engenharia de Software vence em 5 dias.', 'prazo')`,
    [lucas]);

  // ── Materiais dos professores (slides resumidos em trechos) ─────────────────
  const materiais: [string, string, number, [number, string, string, boolean, string?, string?][]][] = [
    ["ES", "Aula 07 · Processos e métodos ágeis", 41, [
      [3, "Modelo cascata", "Fases sequenciais: requisitos, projeto, implementação, testes e manutenção. Indicado quando os requisitos são estáveis.", true],
      [8, "Scrum: papéis e cerimônias", "Product Owner, Scrum Master e Time de Desenvolvimento. Cerimônias: planning, daily, review e retrospectiva.", true, "O que é uma Sprint?", "Ciclo fixo de 1 a 4 semanas com incremento utilizável."],
      [12, "Requisitos funcionais e não funcionais", "RF descrevem o que o sistema faz; RNF descrevem restrições de qualidade como desempenho, segurança e usabilidade.", true, "RF vs. RNF?", "O que o sistema faz vs. como ele se comporta."],
      [15, "Dívida técnica e refatoração", "Refatorar é melhorar a estrutura interna sem alterar o comportamento. Dívida técnica é o custo futuro de atalhos tomados hoje.", false, "O que é refatoração?", "Melhorar a estrutura interna sem mudar o comportamento."],
    ]],
    ["ES", "Aula 08 · UML e testes", 34, [
      [4, "Diagrama de casos de uso", "Representa atores e as funcionalidades que o sistema oferece a eles. Base para levantar requisitos funcionais.", true],
      [9, "Diagrama de classes", "Mostra classes, atributos, métodos e relações como associação, herança e composição.", true],
      [14, "Níveis de teste", "Teste de unidade, integração, sistema e aceitação, em ordem crescente de abrangência.", false, "Ordem dos testes?", "Unidade → integração → sistema → aceitação."],
    ]],
    ["BD", "Aula 09 · Normalização e índices", 44, [
      [5, "Formas normais", "A 1FN elimina grupos repetidos, a 2FN remove dependências parciais e a 3FN remove dependências transitivas.", true, "O que a 3FN elimina?", "Dependências transitivas."],
      [11, "Índices", "Índices aceleram leituras em colunas muito filtradas ou usadas em JOIN, mas custam espaço e escrita.", false, "Quando usar índice?", "Colunas muito filtradas ou usadas em JOIN."],
      [17, "JOINs", "INNER JOIN retorna correspondências; LEFT e RIGHT JOIN preservam todas as linhas de um dos lados.", true],
    ]],
    ["BD", "Aula 10 · Transações e ACID", 1, [
      [4, "Propriedades ACID", "Atomicidade, consistência, isolamento e durabilidade garantem transações confiáveis.", true, "O que é ACID?", "Atomicidade, consistência, isolamento e durabilidade."],
      [9, "Isolamento e deadlock", "Níveis de isolamento controlam a concorrência. Deadlock ocorre quando transações esperam recursos uma da outra indefinidamente.", true, "O que é deadlock?", "Transações esperando recursos uma da outra para sempre."],
      [13, "Views e stored procedures", "Views e procedures encapsulam regras e consultas no próprio banco de dados.", false],
    ]],
    ["CAL", "Aula 11 · Integrais duplas", 40, [
      [3, "Definição de integral dupla", "Calcula o volume sob uma superfície z = f(x, y) sobre uma região R do plano. Com f = 1, representa a área de R.", true, "∬ 1 dA representa?", "A área da região R."],
      [7, "Teorema de Fubini", "Permite integrar de forma iterada, dx dy ou dy dx, quando f é contínua em uma região retangular.", true, "Quando usar Fubini?", "Função contínua em região retangular."],
      [10, "Inversão da ordem de integração", "Em regiões não retangulares, trocar a ordem simplifica a conta. Desenhe a região antes de reescrever os limites.", true],
    ]],
    ["CAL", "Aula 12 · Coordenadas polares", 33, [
      [4, "Mudança para polares", "Útil em regiões circulares: x = r cos θ, y = r sen θ e dA = r dr dθ.", true, "Jacobiano em polares?", "r."],
      [8, "Volume e área em polares", "Aplicações em volume de sólidos de revolução e áreas limitadas por curvas polares.", true],
      [11, "Integrais triplas", "Estendem a ideia para calcular massa e volume de sólidos em três dimensões.", false],
    ]],
    ["FIS", "Aula 06 · Energia e termodinâmica", 39, [
      [5, "Leis de Newton e corpo livre", "A força resultante é F = m · a. O diagrama de corpo livre isola o corpo e todas as forças sobre ele.", true, "F = ?", "m · a."],
      [9, "Conservação de energia", "A energia mecânica se conserva na ausência de atrito. Energia cinética: ½ m v².", true, "Energia cinética?", "½ m v²."],
      [14, "Primeira lei da termodinâmica", "A variação de energia interna é ΔU = Q − W: calor recebido menos trabalho realizado.", false, "1ª lei da termodinâmica?", "ΔU = Q − W."],
    ]],
  ];
  for (const [cod, titulo, diasAtras, trechos] of materiais) {
    const t = turmas[cod];
    const m = await um("insert into material (turma_id, autor_id, titulo, arquivo_nome, publicado_em) values ($1, $2, $3, $4, $5) returning id",
      [t.id, id[t.g.prof], titulo, `${titulo.split(" · ")[0].toLowerCase().replace(/\s+/g, "-")}.pdf`, ts(addDias(hoje, -diasAtras), "09:00")]);
    for (const [n, tt, x, prova, p, r] of trechos) {
      await q.query("insert into trecho_material (material_id, numero, titulo, texto, ponto_prova, pergunta, resposta) values ($1, $2, $3, $4, $5, $6, $7)",
        [m.id, n, tt, x, prova, p ?? null, r ?? null]);
    }
  }

  // ── Base de conhecimento do assistente (respostas institucionais) ───────────
  const base: [string, string[], string][] = [
    ["Financeiro", ["boleto", "mensalidade", "pagamento", "financeiro", "acordo"], "Boletos, acordos e segunda via ficam no portal financeiro da UNIP. Atendimento: (11) 3385-0400, de segunda a sexta, das 9h às 18h."],
    ["Estágio", ["estagio", "relatorio de estagio", "contrato de estagio"], "Relatórios e contratos de estágio são protocolados na Central de Estágios (ramal 2155, estagio@unip.br) ou pelo portal do aluno."],
    ["Biblioteca", ["biblioteca", "livro", "emprestimo", "renovacao"], "A biblioteca abre de segunda a sexta, das 8h às 22h, e aos sábados, das 8h às 16h. Renovações: (11) 3385-0200, ramal 2200."],
    ["Secretaria", ["secretaria", "historico", "declaracao", "documento", "rematricula"], "A Secretaria Acadêmica atende de segunda a sexta, das 9h às 21h. Ramal 2301 · secretaria@unip.br."],
    ["Reservas", ["reserva", "reservar", "laboratorio", "sala de estudo", "sala de reuniao"], "Reserve laboratórios e salas em Mais → Reserva de Espaços. Cada reserva ocupa um horário de 2 h, e o mesmo espaço não aceita duas reservas no mesmo horário."],
    ["Pomodoro", ["pomodoro", "timer", "cronometro", "foco", "concentrar"], "O Pomodoro fica na aba Tarefas: 25 min de foco e 5 min de pausa. Cada sessão concluída entra nas suas horas de estudo do Dashboard."],
    ["Frequência", ["frequencia minima", "reprovar por falta", "limite de faltas", "presenca minima"], "É preciso ter pelo menos 75% de presença em cada disciplina: em uma disciplina de 40 aulas, o limite é de 10 faltas."],
    ["Horas complementares", ["regra das horas", "como registrar horas", "comprovante"], "O curso exige 200 h de atividades complementares. Registre cada atividade em Horas Complementares com a data e o comprovante."],
    ["Saudação", ["ola", "oi", "bom dia", "boa tarde", "boa noite"], "Olá! Posso responder sobre suas aulas, provas, faltas, notas, avisos da turma, horas complementares e serviços da UNIP."],
  ];
  for (const [cat, kw, resp] of base) {
    await q.query("insert into base_conhecimento (categoria, palavras_chave, resposta, atualizado_por) values ($1, $2, $3, $4)", [cat, kw, resp, admin]);
  }

  // ── Horas complementares ────────────────────────────────────────────────────
  const cats: Record<string, number> = {};
  for (const [nome, meta, cor] of [["Extensão Comunitária", 100, "#4F46E5"], ["Atividades Culturais", 40, "#10B981"], ["Monitoria", 30, "#F59E0B"], ["Iniciação Científica", 30, "#EF4444"]] as const) {
    cats[nome] = (await um("insert into categoria_atividade (nome, meta_horas, cor) values ($1, $2, $3) returning id", [nome, meta, cor])).id;
  }
  const atividades: [string, string, number, number][] = [
    ["Extensão Comunitária", "Projeto Inclusão Digital – turma de idosos", 40, 160],
    ["Extensão Comunitária", "Feira de profissões em escola pública", 20, 95],
    ["Extensão Comunitária", "Mutirão de manutenção de computadores", 12, 30],
    ["Atividades Culturais", "Visita técnica ao Museu Catavento", 8, 120],
    ["Atividades Culturais", "Ciclo de palestras de inovação", 16, 60],
    ["Monitoria", "Monitoria de Lógica de Programação", 16, 75],
    ["Iniciação Científica", "Grupo de estudos em ciência de dados", 8, 20],
  ];
  for (const [cat, desc, horas, diasAtras] of atividades) {
    await q.query("insert into atividade_complementar (aluno_id, categoria_id, descricao, horas, data) values ($1, $2, $3, $4, $5)",
      [lucas, cats[cat], desc, horas, iso(addDias(hoje, -diasAtras))]);
  }

  // ── Espaços, reservas de outros usuários e contatos ─────────────────────────
  const espacos: Record<string, number> = {};
  for (const [nome, tipo, cap, bloco] of [["Lab. Informática A-301", "laboratorio", 30, "A"], ["Lab. Informática A-302", "laboratorio", 30, "A"], ["Sala de Estudos B-001", "sala_estudo", 12, "B"], ["Sala de Reuniões C-105", "sala_reuniao", 8, "C"]] as const) {
    espacos[nome] = (await um("insert into espaco (nome, tipo, capacidade, bloco) values ($1, $2, $3, $4) returning id", [nome, tipo, cap, bloco])).id;
  }
  const reservas: [string, number, string][] = [
    ...["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00"].map((h) => ["Lab. Informática A-302", 0, h] as [string, number, string]),
    ["Sala de Estudos B-001", 0, "10:00"], ["Sala de Estudos B-001", 0, "14:00"], ["Sala de Reuniões C-105", 0, "16:00"],
    ["Lab. Informática A-301", 1, "20:00"],
  ];
  for (let i = 0; i < reservas.length; i++) {
    const [nome, dia, hora] = reservas[i];
    const d = addDias(hoje, dia);
    const fim = `${String(Number(hora.slice(0, 2)) + 2).padStart(2, "0")}:00`;
    await q.query("insert into reserva (espaco_id, usuario_id, inicio, fim, motivo) values ($1, $2, $3, $4, $5)",
      [espacos[nome], colegas[i % colegas.length], ts(d, hora), ts(d, fim), "Estudo em grupo"]);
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
    await q.query("insert into contato_institucional (nome, setor, telefone, ramal, email, horario) values ($1, $2, $3, $4, $5, $6)", c);
  }

  // Interações antigas no assistente (para as dúvidas frequentes do professor)
  const duvidas = ["o que cai na prova de calculo", "como resolver integrais duplas", "integrais em coordenadas polares", "quando e a prova de calculo", "exercicios de integrais duplas"];
  for (const [i, e] of colegas.slice(0, 8).entries()) {
    await q.query("insert into interacao_ia (usuario_id, canal, pergunta, resposta, turma_id) values ($1, 'chatbot', $2, '-', $3)",
      [e, duvidas[i % duvidas.length], turmas.CAL.id]);
  }

  // Solicitação LGPD de exemplo para o painel do administrador
  await q.query("insert into solicitacao_lgpd (usuario_id, tipo, detalhes) values ($1, 'acesso', 'Quero uma cópia dos meus dados.')", [colegas[2]]);
}
