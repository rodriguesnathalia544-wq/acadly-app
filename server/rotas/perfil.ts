// Perfil do usuário, LGPD (exportar dados, solicitações), pedido de perfil de
// professor e entrada em turmas pelo código de convite.
import type { Rotas } from "./comum";
import { emNomeDoUsuario, idDaUrl, todos, um } from "./comum";
import { falha, inteiroOpcional, opcao, texto, textoOpcional } from "../util";

export const rotasPerfil: Rotas = (r, { banco }) => {
  r.get("/eu", emNomeDoUsuario(banco, async (q) => {
    const eu = await um(q, `
      select u.id, u.nome, u.email, u.papel, u.ra, u.curso_id, c.nome as curso, u.semestre_atual,
             u.professor_validado, u.criado_em, p.codigo as periodo, p.semanas,
             app.semana_do_periodo(p.id, current_date) as semana
      from usuario u
      left join curso c on c.id = u.curso_id
      left join periodo_letivo p on p.id = app.periodo_atual()
      where u.id = app.usuario_atual()`);
    // Turmas em que a pessoa pode publicar aviso, evento ou avaliação.
    const publicar = await todos(q, `
      select t.id, d.nome as disciplina, d.sigla, t.codigo, app.eh_representante(t.id) as representante
      from turma t join disciplina d on d.id = t.disciplina_id
      where t.periodo_id = app.periodo_atual() and app.pode_publicar_na_turma(t.id)
      order by d.nome`);
    return { ...eu, pode_publicar_em: publicar, representante: publicar.some((t) => t.representante) };
  }));

  r.patch("/eu", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const campos: string[] = [];
    const valores: unknown[] = [];
    const definir = (coluna: string, valor: unknown) => {
      valores.push(valor);
      campos.push(`${coluna} = $${valores.length}`);
    };
    if (b.nome !== undefined) definir("nome", texto(b.nome, "o nome", 100, 2));
    if (b.ra !== undefined) {
      const ra = textoOpcional(b.ra, "o RA", 20);
      if (ra && !/^[A-Za-z0-9.\-]{3,20}$/.test(ra)) falha(400, "RA inválido: use só letras e números.");
      definir("ra", ra);
    }
    if (b.curso_id !== undefined) definir("curso_id", inteiroOpcional(b.curso_id, "Curso", 1));
    if (b.semestre_atual !== undefined) definir("semestre_atual", inteiroOpcional(b.semestre_atual, "Semestre", 1, 12));
    if (!campos.length) falha(400, "Nada para atualizar.");
    await q.query(`update usuario set ${campos.join(", ")} where id = app.usuario_atual()`, valores);
    return { ok: true };
  }));

  r.get("/cursos", emNomeDoUsuario(banco, (q) =>
    todos(q, "select id, nome, sigla, horas_complementares_exigidas from curso order by nome")));

  // LGPD: cópia de todos os dados da própria pessoa, em JSON.
  r.get("/eu/dados", emNomeDoUsuario(banco, async (q, _req, res) => {
    const consultas: Record<string, string> = {
      perfil: `select id, nome, email, papel, ra, curso_id, semestre_atual, criado_em from usuario where id = app.usuario_atual()`,
      matriculas: `select d.nome as disciplina, t.codigo as turma, p.codigo as periodo, m.situacao, m.media_final::float8 as media_final, m.representante
                   from matricula m join turma t on t.id = m.turma_id join disciplina d on d.id = t.disciplina_id
                   join periodo_letivo p on p.id = t.periodo_id where m.aluno_id = app.usuario_atual() order by p.inicio, d.nome`,
      notas: `select d.nome as disciplina, a.titulo as avaliacao, n.valor::float8 as valor, n.registrada_em
              from nota n join avaliacao a on a.id = n.avaliacao_id join turma t on t.id = a.turma_id
              join disciplina d on d.id = t.disciplina_id where n.aluno_id = app.usuario_atual() order by n.registrada_em`,
      faltas: `select d.nome as disciplina, f.data::text as data, f.quantidade, f.justificada
               from falta f join matricula m on m.id = f.matricula_id join turma t on t.id = m.turma_id
               join disciplina d on d.id = t.disciplina_id where m.aluno_id = app.usuario_atual() order by f.data`,
      tarefas: `select titulo, disciplina_texto, prazo::text as prazo, prioridade, concluida, criada_em from tarefa where aluno_id = app.usuario_atual()`,
      eventos_pessoais: `select titulo, tipo, inicio, fim, local from evento where dono_id = app.usuario_atual()`,
      sessoes_de_estudo: `select inicio, duracao_min, origem from sessao_estudo where aluno_id = app.usuario_atual() order by inicio`,
      atividades_complementares: `select c.nome as categoria, a.descricao, a.horas::float8 as horas, a.data::text as data
                                  from atividade_complementar a join categoria_atividade c on c.id = a.categoria_id
                                  where a.aluno_id = app.usuario_atual()`,
      reservas: `select e.nome as espaco, r.inicio, r.fim, r.status from reserva r left join espaco e on e.id = r.espaco_id
                 where r.usuario_id = app.usuario_atual()`,
      perguntas_ao_assistente: `select canal, pergunta, resposta, criada_em from interacao_ia where usuario_id = app.usuario_atual() order by criada_em`,
      predicoes_de_risco: `select pr.variante, pr.probabilidade::float8 as probabilidade, pr.nivel, pr.entradas, pr.calculada_em
                           from predicao_risco pr join matricula m on m.id = pr.matricula_id where m.aluno_id = app.usuario_atual()`,
      notificacoes: `select titulo, mensagem, criada_em, lida_em from notificacao where usuario_id = app.usuario_atual()`,
      solicitacoes_lgpd: `select tipo, detalhes, status, criada_em, resolvida_em from solicitacao_lgpd where usuario_id = app.usuario_atual()`,
    };
    const dados: Record<string, unknown> = { exportado_em: new Date().toISOString() };
    for (const [nome, sql] of Object.entries(consultas)) dados[nome] = await todos(q, sql);
    res.setHeader("Content-Disposition", 'attachment; filename="acadly-meus-dados.json"');
    return dados;
  }));

  r.get("/eu/solicitacoes", emNomeDoUsuario(banco, (q) =>
    todos(q, `select id, tipo, detalhes, status, criada_em, resolvida_em from solicitacao_lgpd
              where usuario_id = app.usuario_atual() order by criada_em desc`)));

  r.post("/eu/solicitacoes", emNomeDoUsuario(banco, async (q, req) => {
    const tipo = opcao(req.body?.tipo, "O tipo", ["acesso", "correcao", "exclusao", "portabilidade"] as const);
    const detalhes = textoOpcional(req.body?.detalhes, "Os detalhes", 1000);
    const aberta = await um(q, `select 1 from solicitacao_lgpd where usuario_id = app.usuario_atual() and tipo = $1 and status = 'aberta'`, [tipo]);
    if (aberta) falha(409, "Você já tem uma solicitação desse tipo em aberto.");
    return um(q, `insert into solicitacao_lgpd (usuario_id, tipo, detalhes) values (app.usuario_atual(), $1, $2) returning id`, [tipo, detalhes]);
  }));

  r.post("/eu/perfil-professor", emNomeDoUsuario(banco, async (q) => {
    await q.query("select app.solicitar_perfil_professor()");
    return { ok: true, mensagem: "Pedido enviado. O administrador vai validar seu perfil de professor." };
  }));

  // Turmas do período vigente que a pessoa vê (como aluno ou como professor).
  r.get("/turmas", emNomeDoUsuario(banco, (q) => todos(q, `
    select t.id, d.nome as disciplina, d.sigla, t.codigo, t.turno, d.limite_faltas, d.total_aulas,
           app.nome_usuario(t.professor_id) as professor,
           coalesce(m.representante, false) as representante,
           case when t.professor_id = app.usuario_atual() or m.representante then t.codigo_convite end as codigo_convite,
           coalesce((select json_agg(json_build_object('dia', h.dia_semana, 'inicio', to_char(h.inicio, 'HH24:MI'),
                                                       'fim', to_char(h.fim, 'HH24:MI'), 'sala', h.sala)
                                     order by h.dia_semana, h.inicio)
                     from horario_aula h where h.turma_id = t.id), '[]'::json) as horarios
    from turma t
    join disciplina d on d.id = t.disciplina_id
    left join matricula m on m.turma_id = t.id and m.aluno_id = app.usuario_atual()
    where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_visiveis())
    order by d.nome`)));

  r.post("/turmas/entrar", emNomeDoUsuario(banco, async (q, req) => {
    const codigo = texto(req.body?.codigo, "o código da turma", 12);
    const linha = await um(q, "select app.entrar_na_turma($1) as turma_id", [codigo]);
    return { ok: true, turma_id: linha?.turma_id };
  }));

  r.delete("/turmas/:id/matricula", emNomeDoUsuario(banco, async (q, req) => {
    await q.query("select app.sair_da_turma($1)", [idDaUrl(req)]);
    return { ok: true };
  }));
};
