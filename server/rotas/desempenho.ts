// Meu Dashboard: notas, faltas, horas de estudo, comparação com o semestre
// anterior e o risco de reprovação calculado pelo modelo treinado (ml/).
//
// Notas, faltas e matrículas são lançadas pela faculdade (banco institucional,
// schema inst) e aqui só são consultadas: não existe rota que as altere.
import type { Rotas } from "./comum";
import { emNomeDoUsuario, exigirPapel, todos, um } from "./comum";
import { falha, hojeLocal, inteiro, numero } from "../util";
import { calcularRiscos, infoModelo, simular } from "../risco";

/** Média mínima para aprovação usada nos textos e no cálculo de "quanto preciso tirar". */
const MEDIA_MINIMA = Number(process.env.MEDIA_MINIMA ?? 6);
const DIAS = ["", "segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export const rotasDesempenho: Rotas = (r, { banco }) => {
  r.get("/dashboard", exigirPapel("estudante"), emNomeDoUsuario(banco, async (q) => {
    const periodo = await um(q, `
      select p.id, p.codigo, p.inicio::text as inicio, p.fim::text as fim, p.semanas,
             app.semana_do_periodo(p.id, current_date) as semana
      from inst.periodo_letivo p where p.id = app.periodo_atual()`);
    if (!periodo) return { vazio: true };
    const anterior = await um(q, `
      select p.id, p.codigo, p.semanas from inst.periodo_letivo p
      where p.inicio < $1::date order by p.inicio desc limit 1`, [periodo.inicio]);

    const disciplinas = await todos(q, `
      select t.id as turma_id, d.nome, d.sigla, d.limite_faltas, d.total_aulas,
             coalesce((select sum(f.quantidade) from inst.falta f where f.matricula_id = m.id), 0)::int as faltas,
             (select round(sum(n.valor * a.peso) / nullif(sum(a.peso), 0), 2)::float8
                from inst.nota n join inst.avaliacao a on a.id = n.avaliacao_id
               where n.matricula_id = m.id) as media,
             (select coalesce(sum(a.peso), 0)::float8 from inst.avaliacao a where a.turma_id = t.id) as peso_total,
             (select coalesce(sum(a.peso), 0)::float8 from inst.avaliacao a join inst.nota n on n.avaliacao_id = a.id
               where n.matricula_id = m.id) as peso_registrado,
             (select coalesce(sum(n.valor * a.peso), 0)::float8 from inst.avaliacao a join inst.nota n on n.avaliacao_id = a.id
               where n.matricula_id = m.id) as pontos,
             coalesce(v.horas_estudo_semana, 0)::float8 as horas_semana,
             ant.media_final::float8 as media_ant,
             coalesce((select sum(f.quantidade) from inst.falta f where f.matricula_id = ant.id), 0)::int as faltas_ant
      from inst.matricula m
      join inst.turma t on t.id = m.turma_id
      join inst.disciplina d on d.id = t.disciplina_id
      left join vw_variaveis_modelo v on v.matricula_id = m.id
      left join lateral (
          select m2.id, m2.media_final from inst.matricula m2 join inst.turma t2 on t2.id = m2.turma_id
          where m2.aluno_id = m.aluno_id and t2.disciplina_id = d.anterior_id and t2.periodo_id = $1
          limit 1) ant on true
      where m.aluno_id = app.aluno_atual() and t.periodo_id = app.periodo_atual()
      order by d.nome`, [anterior?.id ?? null]);

    const porSemana = await todos(q, `
      select app.semana_do_periodo(t.periodo_id, f.data) as semana, t.periodo_id, sum(f.quantidade)::int as n
      from inst.falta f join inst.matricula m on m.id = f.matricula_id join inst.turma t on t.id = m.turma_id
      where m.aluno_id = app.aluno_atual() and t.periodo_id in ($1, $2)
      group by 1, 2`, [periodo.id, anterior?.id ?? null]);
    const porDia = await todos(q, `
      select extract(isodow from f.data)::int as dia, t.periodo_id, sum(f.quantidade)::int as n
      from inst.falta f join inst.matricula m on m.id = f.matricula_id join inst.turma t on t.id = m.turma_id
      where m.aluno_id = app.aluno_atual() and t.periodo_id in ($1, $2)
      group by 1, 2`, [periodo.id, anterior?.id ?? null]);
    const estudo = await todos(q, `
      select app.semana_do_periodo($1, s.inicio::date) as semana, round(sum(s.duracao_min) / 60.0, 1)::float8 as horas
      from sessao_estudo s
      where s.usuario_id = app.usuario_atual() and s.inicio::date between $2::date and current_date
      group by 1 order by 1`, [periodo.id, periodo.inicio]);
    // Última vez que a faculdade lançou nota ou falta deste estudante.
    const atualizacao = await um(q, `
      select greatest(
        (select max(n.lancada_em) from inst.nota n where n.matricula_id in (select app.matriculas_proprias())),
        (select max(f.lancada_em) from inst.falta f where f.matricula_id in (select app.matriculas_proprias()))
      ) as em`);

    // Faltas acumuladas semana a semana, neste período e no anterior.
    const semanas = Math.max(periodo.semanas, anterior?.semanas ?? 0);
    const acumular = (periodoId: number | undefined, ate: number) => {
      let soma = 0;
      return Array.from({ length: semanas }, (_, i) => {
        soma += porSemana.filter((x) => x.periodo_id === periodoId && x.semana === i + 1).reduce((a, x) => a + x.n, 0);
        return i + 1 <= ate ? soma : null;
      });
    };
    const atualAcum = acumular(periodo.id, periodo.semana);
    const antAcum = anterior ? acumular(anterior.id, anterior.semanas) : [];
    const faltasTotal = disciplinas.reduce((a, d) => a + d.faltas, 0);
    const ritmo = faltasTotal / Math.max(1, periodo.semana - 1);
    const projecao = Math.round(ritmo * periodo.semanas);
    const faltasSemanas = atualAcum.map((atual, i) => ({
      semana: i + 1,
      atual,
      anterior: anterior && i < anterior.semanas ? antAcum[i] : null,
      projecao: i + 1 >= periodo.semana && i + 1 <= periodo.semanas
        ? Math.round((faltasTotal + ritmo * (i + 1 - periodo.semana)) * 10) / 10 : null,
    }));
    const antMesmoPonto = anterior ? antAcum[Math.min(periodo.semana, anterior.semanas) - 1] ?? 0 : null;

    const faltasDias = [1, 2, 3, 4, 5, 6].map((dia) => ({
      dia,
      nome: DIAS[dia],
      atual: porDia.filter((x) => x.dia === dia && x.periodo_id === periodo.id).reduce((a, x) => a + x.n, 0),
      anterior: porDia.filter((x) => x.dia === dia && x.periodo_id === anterior?.id).reduce((a, x) => a + x.n, 0),
    })).filter((d) => d.dia <= 5 || d.atual > 0 || d.anterior > 0);

    const estudoSemanas = Array.from({ length: periodo.semana }, (_, i) => ({
      semana: i + 1,
      horas: estudo.find((x) => x.semana === i + 1)?.horas ?? 0,
    }));

    // Quanto falta tirar nas avaliações sem nota para fechar a média mínima.
    const comNecessaria = disciplinas.map((d) => {
      const restante = d.peso_total - d.peso_registrado;
      const necessaria = restante > 0 ? Math.max(0, (MEDIA_MINIMA * d.peso_total - d.pontos) / restante) : null;
      return { ...d, nota_necessaria: necessaria === null ? null : Math.round(necessaria * 10) / 10 };
    });

    const medias = disciplinas.filter((d) => d.media !== null).map((d) => d.media as number);
    const mediasAnt = disciplinas.filter((d) => d.media_ant !== null).map((d) => d.media_ant as number);
    const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : null);
    const aulasDadas = disciplinas.reduce((a, d) =>
      a + Math.min(d.total_aulas, Math.round((d.total_aulas / periodo.semanas) * Math.max(1, periodo.semana - 1))), 0);
    const semanaAtualHoras = estudoSemanas[periodo.semana - 1]?.horas ?? 0;
    const base = periodo.semana > 6 ? estudoSemanas[periodo.semana - 7]?.horas ?? 0 : estudoSemanas[0]?.horas ?? 0;

    const diaMaisFaltas = [...faltasDias].sort((a, b) => b.atual - a.atual)[0];
    const diferenca = antMesmoPonto === null ? null : faltasTotal - antMesmoPonto;
    const insight = diferenca === null
      ? `Você tem ${faltasTotal} faltas neste período.`
      : `Seu ritmo de faltas está ${diferenca === 0 ? "igual ao" : `${Math.abs(diferenca)} ${diferenca > 0 ? "acima do" : "abaixo do"}`} semestre passado no mesmo ponto.` +
        (diaMaisFaltas && diaMaisFaltas.atual > 0 && faltasTotal > 0
          ? ` ${diaMaisFaltas.dia === 6 ? "O sábado" : `A ${diaMaisFaltas.nome}-feira`} concentra ${diaMaisFaltas.atual} das ${faltasTotal}.`
          : "");

    return {
      hoje: hojeLocal(),
      media_minima: MEDIA_MINIMA,
      atualizado_pela_faculdade_em: atualizacao?.em ?? null,
      periodo: { codigo: periodo.codigo, semana: periodo.semana, semanas: periodo.semanas, inicio: periodo.inicio },
      periodo_anterior: anterior ? { codigo: anterior.codigo, semanas: anterior.semanas } : null,
      disciplinas: comNecessaria,
      kpis: {
        media_geral: media(medias),
        media_geral_ant: media(mediasAnt),
        frequencia: aulasDadas ? Math.max(0, Math.round((1 - faltasTotal / aulasDadas) * 100)) : null,
        faltas: faltasTotal,
        faltas_ant_mesmo_ponto: antMesmoPonto,
        faltas_ant_total: anterior ? antAcum[anterior.semanas - 1] ?? 0 : null,
        projecao_faltas: projecao,
        estudo_semana: semanaAtualHoras,
        estudo_variacao: base > 0 ? Math.round(((semanaAtualHoras - base) / base) * 100) : null,
      },
      faltas_semanas: faltasSemanas,
      faltas_dias: faltasDias,
      estudo_semanas: estudoSemanas,
      insight,
    };
  }));

  // Risco por disciplina. Grava a predição quando as entradas mudam e avisa se ficou alto.
  r.get("/risco", exigirPapel("estudante"), emNomeDoUsuario(banco, (q) => calcularRiscos(q, { notificar: true })));

  // Simulação "e se eu...": só calcula, não grava nada.
  r.post("/risco/simular", exigirPapel("estudante"), (req, res) => {
    const b = req.body ?? {};
    const entrada = {
      faltas: inteiro(b.faltas, "Faltas", 0, 60),
      horasEstudoSemana: numero(b.horasEstudoSemana, "Horas de estudo", 0, 60),
      reprovacoesAnteriores: inteiro(b.reprovacoesAnteriores, "Reprovações anteriores", 0, 20),
      notaP1: b.notaP1 === null || b.notaP1 === undefined || b.notaP1 === "" ? null : numero(b.notaP1, "Nota da P1", 0, 10),
    };
    const resultado = simular(entrada);
    if (!resultado) falha(503, "O modelo ainda não foi gerado (rode o notebook em ml/).");
    res.json({ entrada, ...resultado });
  });

  r.get("/modelo", (_req, res) => res.json(infoModelo()));

  // ── Notas e faltas lançadas pela faculdade (somente consulta) ─────────────
  r.get("/notas", exigirPapel("estudante"), emNomeDoUsuario(banco, (q) => todos(q, `
    select a.id, a.turma_id, d.nome as disciplina, d.sigla, a.titulo, a.tipo, a.data::text as data,
           a.peso::float8 as peso, a.sala, n.valor::float8 as nota, n.lancada_em
    from inst.avaliacao a
    join inst.turma t on t.id = a.turma_id
    join inst.disciplina d on d.id = t.disciplina_id
    join inst.matricula m on m.turma_id = t.id and m.aluno_id = app.aluno_atual()
    left join inst.nota n on n.avaliacao_id = a.id and n.matricula_id = m.id
    where t.periodo_id = app.periodo_atual()
    order by d.nome, a.data nulls last, a.titulo`)));

  r.get("/faltas", exigirPapel("estudante"), emNomeDoUsuario(banco, (q) => todos(q, `
    select f.id, t.id as turma_id, d.nome as disciplina, d.sigla, f.data::text as data, f.quantidade, f.justificada, f.lancada_em
    from inst.falta f join inst.matricula m on m.id = f.matricula_id join inst.turma t on t.id = m.turma_id
    join inst.disciplina d on d.id = t.disciplina_id
    where m.aluno_id = app.aluno_atual() and t.periodo_id = app.periodo_atual()
    order by f.data desc`)));
};
