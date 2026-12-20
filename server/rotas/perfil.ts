// Perfil (dados vindos da faculdade, sem edição), LGPD (exportar os próprios
// dados e abrir solicitações) e as turmas do vínculo institucional.
import type { Rotas } from "./comum";
import { emNomeDoUsuario, todos, um } from "./comum";
import { falha, opcao, textoOpcional } from "../util";
import { planilhaDosDados } from "../exportacao";

// Estudantes e professores pedem acesso ou exclusão da conta do Acadly;
// o administrador também pode pedir correção e portabilidade.
const TIPOS_LGPD = { padrao: ["acesso", "exclusao"], administrador: ["acesso", "correcao", "exclusao", "portabilidade"] } as const;

export const rotasPerfil: Rotas = (r, { banco }) => {
  r.get("/eu", emNomeDoUsuario(banco, async (q) => {
    const eu = await um(q, `
      select u.id, u.email, u.papel, u.criado_em, app.nome_usuario(u.id) as nome,
             a.ra, c.nome as curso, a.semestre_atual, d.registro,
             p.codigo as periodo, p.semanas, app.semana_do_periodo(p.id, current_date) as semana
      from usuario u
      left join inst.aluno a on a.id = u.aluno_id
      left join inst.curso c on c.id = a.curso_id
      left join inst.docente d on d.id = u.docente_id
      left join inst.periodo_letivo p on p.id = app.periodo_atual()
      where u.id = app.usuario_atual()`);
    // Turmas em que a pessoa publica avisos e materiais (as que leciona).
    const publicar = await todos(q, `
      select t.id, d.nome as disciplina, d.sigla, t.codigo
      from inst.turma t join inst.disciplina d on d.id = t.disciplina_id
      where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_lecionadas())
      order by d.nome`);
    return { ...eu, pode_publicar_em: publicar, tipos_lgpd: eu?.papel === "administrador" ? TIPOS_LGPD.administrador : TIPOS_LGPD.padrao };
  }));

  // LGPD: cópia dos dados da própria pessoa numa planilha Excel (.xlsx).
  r.get("/eu/dados", async (req, res) => {
    const { nome, arquivo } = await banco.comoUsuario(req.usuario!.id, (q) => planilhaDosDados(q, req.usuario!.papel));
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${nome}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(arquivo);
  });

  r.get("/eu/solicitacoes", emNomeDoUsuario(banco, (q) =>
    todos(q, `select id, tipo, detalhes, status, criada_em, resolvida_em from solicitacao_lgpd
              where usuario_id = app.usuario_atual() order by criada_em desc`)));

  r.post("/eu/solicitacoes", emNomeDoUsuario(banco, async (q, req) => {
    const permitidos = req.usuario!.papel === "administrador" ? TIPOS_LGPD.administrador : TIPOS_LGPD.padrao;
    const tipo = opcao(req.body?.tipo, "O tipo", permitidos as readonly string[]);
    const detalhes = textoOpcional(req.body?.detalhes, "Os detalhes", 1000);
    const aberta = await um(q, `select 1 from solicitacao_lgpd where usuario_id = app.usuario_atual() and tipo = $1 and status = 'aberta'`, [tipo]);
    if (aberta) falha(409, "Você já tem uma solicitação desse tipo em aberto.");
    return um(q, `insert into solicitacao_lgpd (usuario_id, tipo, detalhes) values (app.usuario_atual(), $1, $2) returning id`, [tipo, detalhes]);
  }));

  // Turmas do período vigente no cadastro da faculdade (como aluno ou como professor).
  // Não há entrada nem saída de turma pelo Acadly.
  r.get("/turmas", emNomeDoUsuario(banco, (q) => todos(q, `
    select t.id, d.nome as disciplina, d.sigla, t.codigo, t.turno, d.limite_faltas, d.total_aulas,
           app.nome_docente(t.docente_id) as professor,
           (select count(*) from material mt where mt.turma_id = t.id)::int as materiais,
           (select count(*) from aviso av where av.turma_id = t.id)::int as avisos,
           coalesce((select json_agg(json_build_object('dia', h.dia_semana, 'inicio', to_char(h.inicio, 'HH24:MI'),
                                                       'fim', to_char(h.fim, 'HH24:MI'), 'sala', h.sala)
                                     order by h.dia_semana, h.inicio)
                     from inst.horario_aula h where h.turma_id = t.id), '[]'::json) as horarios
    from inst.turma t
    join inst.disciplina d on d.id = t.disciplina_id
    where t.periodo_id = app.periodo_atual() and t.id in (select app.turmas_visiveis())
    order by d.nome`)));
};
