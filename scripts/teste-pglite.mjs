// Teste rápido de capacidades do PGlite (PostgreSQL em WASM) usadas pelo Acadly.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const db = await PGlite.create({ extensions: { btree_gist } });
const ok = (nome, v) => console.log(`${nome}: ${v}`);

ok("versao", (await db.query("select version() as v")).rows[0].v.split(",")[0]);

await db.exec(`create extension if not exists btree_gist;`);
await db.exec(`
  create table reserva (id serial primary key, espaco int not null, inicio timestamptz not null, fim timestamptz not null,
    exclude using gist (espaco with =, tstzrange(inicio, fim) with &&));
  insert into reserva (espaco, inicio, fim) values (1, '2026-12-16 10:00-03', '2026-12-16 12:00-03');
`);
try {
  await db.exec(`insert into reserva (espaco, inicio, fim) values (1, '2026-12-16 11:00-03', '2026-12-16 13:00-03');`);
  ok("exclusao", "FALHOU (aceitou sobreposicao)");
} catch (e) { ok("exclusao", "ok (" + (e.code ?? "") + " " + String(e.message).slice(0, 60) + ")"); }

await db.exec(`
  create role acadly_app nologin;
  create table nota (id serial primary key, aluno uuid not null, valor numeric);
  alter table nota enable row level security;
  create policy nota_dono on nota using (aluno = (current_setting('request.jwt.claims', true)::json->>'sub')::uuid);
  grant select on nota to acadly_app;
  insert into nota (aluno, valor) values ('11111111-1111-1111-1111-111111111111', 8), ('22222222-2222-2222-2222-222222222222', 5);
`);
const r = await db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: "11111111-1111-1111-1111-111111111111" })]);
  await tx.exec(`set local role acadly_app`);
  return (await tx.query(`select count(*)::int as n from nota`)).rows[0].n;
});
ok("rls (deve ser 1)", r);
ok("rls fora da transacao (dono ve 2)", (await db.query(`select count(*)::int as n from nota`)).rows[0].n);

ok("fts portugues", (await db.query(`select to_tsvector('portuguese', 'As provas de cálculo serão amanhã') @@ plainto_tsquery('portuguese', 'prova calculo') as m`)).rows[0].m);
ok("unaccent-free match", (await db.query(`select ts_rank(to_tsvector('portuguese','Reserva de laboratórios'), plainto_tsquery('portuguese','laboratorio')) as r`)).rows[0].r);
ok("gen_random_uuid", (await db.query(`select gen_random_uuid() as u`)).rows[0].u.length);
await db.close();
