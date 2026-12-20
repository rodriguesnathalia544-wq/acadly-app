// Área do administrador do Acadly (equipe da plataforma): contas do Acadly
// (listar, ativar/desativar e excluir), base de conhecimento do assistente,
// solicitações LGPD e auditoria. O administrador não vê nem altera registros
// acadêmicos: o banco institucional não tem permissão de escrita para o Acadly
// e as políticas de leitura de lá filtram pelo vínculo de cada pessoa.
import type { Rotas } from "./comum";
import { achou, emNomeDoUsuario, exigirPapel, idDaUrl, todos, um } from "./comum";
import { falha, inteiroOpcional, opcao, texto } from "../util";
import { normalizar } from "../assistente";

const PAPEIS = ["estudante", "professor", "administrador"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const rotasAdmin: Rotas = (r, { banco }) => {
  r.use("/admin", exigirPapel("administrador"));

  // ── Contas do Acadly ──────────────────────────────────────────────────────
  r.get("/admin/usuarios", emNomeDoUsuario(banco, (q, req) => {
    const papel = typeof req.query.papel === "string" && (PAPEIS as readonly string[]).includes(req.query.papel) ? req.query.papel : null;
    const busca = typeof req.query.busca === "string" ? req.query.busca.trim().slice(0, 80) : "";
    return todos(q, `
      select u.id, u.nome, u.email, u.papel, u.ativo, u.criado_em, (u.auth_id is not null) as tem_login,
             exists (select 1 from solicitacao_lgpd s where s.usuario_id = u.id and s.tipo = 'exclusao' and s.status = 'aberta')
               as pediu_exclusao
      from usuario u
      where ($1::text is null or u.papel = $1)
        and ($2 = '' or unaccent(lower(u.nome)) like '%' || unaccent(lower($2)) || '%' or u.email like '%' || lower($2) || '%')
      order by pediu_exclusao desc, u.papel, u.nome
      limit 300`, [papel, busca]);
  }));

  // Controle de acesso: só ativa ou desativa a conta. E-mail, papel e vínculo
  // vêm da faculdade e o banco recusa a mudança (gatilho proteger_usuario).
  // Quem é desativado perde as sessões abertas (as tabelas de login ficam fora
  // do papel acadly_app, por isso esse passo roda depois da transação).
  r.patch("/admin/usuarios/:id", async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) falha(400, "Identificador inválido.");
    const b = req.body ?? {};
    if (typeof b.ativo !== "boolean") falha(400, "Informe se a conta fica ativa (true) ou desativada (false).");
    if (id === req.usuario!.id) falha(400, "Você não pode desativar a própria conta.");
    const conta = await banco.comoUsuario(req.usuario!.id, async (q) =>
      achou(await um(q, "update usuario set ativo = $2 where id = $1 returning auth_id, ativo", [id, b.ativo]), "Conta não encontrada."));
    if (!conta.ativo && conta.auth_id) {
      await banco.sistema((q) => q.query("delete from auth_session where user_id = $1", [conta.auth_id]));
    }
    res.json({ ok: true });
  });

  // Exclusão da conta do Acadly (pedido LGPD). Apaga a conta, o login e, em
  // cascata, os dados próprios da pessoa no Acadly. Avisos e materiais que um
  // professor publicou ficam para a turma, sem autor. O cadastro da faculdade
  // (banco institucional) não muda.
  r.delete("/admin/usuarios/:id", async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) falha(400, "Identificador inválido.");
    if (id === req.usuario!.id) falha(400, "Você não pode excluir a própria conta por aqui.");
    const authId = await banco.comoUsuario(req.usuario!.id, async (q) => {
      const conta = achou(await um(q, "select papel from usuario where id = $1", [id]), "Conta não encontrada.");
      if (conta.papel === "administrador") falha(400, "Contas de administrador não são excluídas por aqui.");
      await q.query(`update solicitacao_lgpd set status = 'atendida', resolvida_em = now(), resolvida_por = app.usuario_atual()
                     where usuario_id = $1 and tipo = 'exclusao' and status = 'aberta'`, [id]);
      return achou(await um(q, "delete from usuario where id = $1 returning auth_id", [id]), "Conta não encontrada.").auth_id as string | null;
    });
    if (authId) await banco.sistema((q) => q.query("delete from auth_user where id = $1", [authId]));
    res.json({ ok: true });
  });

  // ── Base de conhecimento do assistente ────────────────────────────────────
  const palavrasChave = (v: unknown) => {
    const lista = (Array.isArray(v) ? v : String(v ?? "").split(","))
      .map((k) => normalizar(String(k)).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim())
      .filter((k) => k.length >= 2).slice(0, 20);
    if (!lista.length) falha(400, "Informe ao menos uma palavra-chave.");
    return [...new Set(lista)];
  };

  r.get("/admin/base", emNomeDoUsuario(banco, (q) => todos(q, `
    select b.id, b.categoria, b.palavras_chave, b.resposta, b.ativo, b.atualizado_em, app.nome_usuario(b.atualizado_por) as atualizado_por
    from base_conhecimento b order by b.categoria`)));

  r.post("/admin/base", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    return um(q, `insert into base_conhecimento (categoria, palavras_chave, resposta, ativo, atualizado_por)
                  values ($1, $2, $3, $4, app.usuario_atual()) returning id`,
      [texto(b.categoria, "a categoria", 60), palavrasChave(b.palavras_chave), texto(b.resposta, "a resposta", 1500), b.ativo !== false]);
  }));

  r.patch("/admin/base/:id", emNomeDoUsuario(banco, async (q, req) => {
    const b = req.body ?? {};
    const atual = achou(await um(q, "select categoria, palavras_chave, resposta, ativo from base_conhecimento where id = $1", [idDaUrl(req)]),
      "Resposta não encontrada.");
    await q.query(`update base_conhecimento set categoria = $2, palavras_chave = $3, resposta = $4, ativo = $5,
                   atualizado_por = app.usuario_atual(), atualizado_em = now() where id = $1`,
      [idDaUrl(req), b.categoria !== undefined ? texto(b.categoria, "a categoria", 60) : atual.categoria,
       b.palavras_chave !== undefined ? palavrasChave(b.palavras_chave) : atual.palavras_chave,
       b.resposta !== undefined ? texto(b.resposta, "a resposta", 1500) : atual.resposta,
       b.ativo !== undefined ? b.ativo === true : atual.ativo]);
    return { ok: true };
  }));

  r.delete("/admin/base/:id", emNomeDoUsuario(banco, async (q, req) => {
    achou(await um(q, "delete from base_conhecimento where id = $1 returning id", [idDaUrl(req)]), "Resposta não encontrada.");
    return { ok: true };
  }));

  // ── LGPD ──────────────────────────────────────────────────────────────────
  r.get("/admin/lgpd", emNomeDoUsuario(banco, (q) => todos(q, `
    select s.id, s.usuario_id, coalesce(u.nome, 'Conta excluída') as nome, u.email, u.papel, s.tipo, s.detalhes, s.status,
           s.criada_em, s.resolvida_em, app.nome_usuario(s.resolvida_por) as resolvida_por
    from solicitacao_lgpd s left join usuario u on u.id = s.usuario_id
    order by (s.status = 'aberta') desc, s.criada_em desc limit 100`)));

  r.patch("/admin/lgpd/:id", emNomeDoUsuario(banco, async (q, req) => {
    const status = opcao(req.body?.status, "O status", ["atendida", "recusada"] as const);
    const pedido = achou(await um(q, "select tipo, status from solicitacao_lgpd where id = $1", [idDaUrl(req)]), "Solicitação não encontrada.");
    if (pedido.status !== "aberta") falha(409, "Essa solicitação já foi resolvida.");
    if (pedido.tipo === "exclusao" && status === "atendida") {
      falha(409, "Para atender a exclusão, use Excluir conta: a solicitação é encerrada junto com a conta.");
    }
    const s = achou(await um(q, `update solicitacao_lgpd set status = $2, resolvida_em = now(), resolvida_por = app.usuario_atual()
                                 where id = $1 and status = 'aberta' returning usuario_id, tipo`, [idDaUrl(req), status]),
      "Solicitação não encontrada ou já resolvida.");
    const nomes: Record<string, string> = { acesso: "acesso aos dados", correcao: "correção", exclusao: "exclusão da conta", portabilidade: "portabilidade" };
    if (s.usuario_id) {
      await q.query(`insert into notificacao (usuario_id, tipo, titulo, mensagem, origem) values ($1, 'info', $2, $3, 'sistema')`,
        [s.usuario_id, `Sua solicitação de ${nomes[s.tipo] ?? s.tipo} foi ${status}`,
         status === "atendida"
           ? "Você pode baixar uma cópia dos seus dados em Perfil e privacidade → Exportar meus dados (planilha .xlsx)."
           : "Fale com o administrador do Acadly se quiser mais detalhes."]);
    }
    return { ok: true };
  }));

  // ── Auditoria ─────────────────────────────────────────────────────────────
  r.get("/admin/auditoria", emNomeDoUsuario(banco, (q, req) => todos(q, `
    select l.id, l.criado_em, app.nome_usuario(l.usuario_id) as usuario, l.acao, l.entidade, l.entidade_id, l.detalhes
    from log_auditoria l
    where ($1::text is null or l.entidade = $1)
    order by l.criado_em desc, l.id desc limit $2`,
    [typeof req.query.entidade === "string" && req.query.entidade ? req.query.entidade.slice(0, 40) : null,
     inteiroOpcional(req.query.limite, "Limite", 1, 500) ?? 100])));
};
