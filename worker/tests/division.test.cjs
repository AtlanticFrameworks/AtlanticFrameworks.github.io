const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

// Real middleware (signed cookies) and real SQL, so the tests cover what the live Worker runs
function load(file, requires = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const m = { exports: {} };
  new Function('exports', 'module', 'require', outputText)(m.exports, m, (name) => requires[name] ?? {});
  return m.exports;
}
const types = load('types/index.ts');
const auth = load('middleware/auth.ts', { '../types/index.js': types });
const { DivisionController } = load('controllers/DivisionController.ts', { '../types/index.js': types, '../middleware/auth.js': auth });

let db, env;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
  db.exec(`
    DELETE FROM divisions;
    INSERT INTO divisions (id, slug, name, color, icon, description, sub_roles) VALUES
      (1,'marine','Marine','#112233','x','','["Bote"]'), (2,'mad','MAD','#112233','x','','[]'), (3,'un','UN','#112233','x','','[]');
    INSERT INTO division_members (division_id, roblox_id, username, sub_role) VALUES (1,'10','matrose','Bote'), (2,'20','agent',''), (1,'11','alt','Weg');
    INSERT INTO division_leads (roblox_id, division_id) VALUES ('30',1);
    INSERT INTO division_subrole_permissions (division_id, sub_role, permissions) VALUES (1,'Bote','["MANAGE_STRIKES"]'), (1,'Weg','["MANAGE_STRIKES"]');`);
  const statement = (sql, values = []) => ({
    bind: (...v) => statement(sql, v),
    first: async () => db.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...values) }),
    run: async () => db.prepare(sql).run(...values),
  });
  env = { JWT_SECRET: 'test', DATABASE: { prepare: (sql) => statement(sql), batch: (list) => Promise.all(list.map((s) => s.run())) } };
});

const get = async (route, robloxId, username = 'someone', secret = 'test') => {
  const now = Math.floor(Date.now() / 1000);
  const headers = robloxId ? { Cookie: `bwrp_division_access=${await auth.signJWT({ robloxId, username, iat: now, exp: now + 60 }, secret)}` } : {};
  const request = new Request(`https://bwrp.net/api/divisions${route}`, { headers });
  const res = await (route ? DivisionController.getOne(request, env) : DivisionController.list(request, env));
  return { status: res.status, body: await res.json() };
};

test('the roster is only for the people of that division', async () => {
  for (const visitor of [[], ['99'], ['20'], ['10', 'someone', 'forged']]) {
    const { status, body } = await get('/marine', ...visitor);
    assert.equal(status, 200);
    assert.deepEqual([body.members, body.members_hidden, body.division.name], [[], true, 'Marine']);
  }
  for (const insider of [['10'], ['30'], ['1', 'ThatZaneX']]) {
    const { body } = await get('/marine', ...insider);
    assert.deepEqual([body.members.length, body.members_hidden], [2, false]);
  }
});

test('a broken cookie counts as signed out', async () => {
  const request = new Request('https://bwrp.net/api/divisions/marine', { headers: { Cookie: 'bwrp_division_access=a.b.c' } });
  assert.deepEqual((await (await DivisionController.getOne(request, env)).json()).members, []);
});

test('MAD shows only to its own people', async () => {
  for (const visitor of [[], ['10'], ['30']]) {
    assert.deepEqual((await get('', ...visitor)).body.divisions.map((d) => d.slug).sort(), ['marine', 'un']);
    assert.equal((await get('/mad', ...visitor)).status, 404);
  }
  for (const insider of [['20'], ['1', 'thatzanex']]) {
    assert.equal((await get('', ...insider)).body.divisions.length, 3);
    assert.equal((await get('/mad', ...insider)).body.members.length, 1);
  }
});

test('a deleted sub-role has no rights, also not after it is created again', async () => {
  const strikes = async (robloxId) => (await DivisionController.listStrikes(null, env, { robloxId, username: 'x' }, { slug: 'marine' })).status;
  const save = async (sub_roles) => (await DivisionController.update(
    new Request('https://bwrp.net/', { method: 'PATCH', body: JSON.stringify({ sub_roles }) }), env, { robloxId: '30', username: 'lead' }, { slug: 'marine' })).status;
  const permissions = async (robloxId) => (await (await DivisionController.myLeads(null, env, { robloxId, username: 'x' })).json()).permissions;

  assert.equal(await strikes('11'), 403); // deleted before this fix, rights row still there
  assert.deepEqual(await permissions('11'), {});
  assert.equal(await strikes('10'), 200);
  assert.deepEqual(await permissions('10'), { marine: ['MANAGE_STRIKES'] });

  assert.equal(await save(['Bote', 'Neu']), 200);
  assert.equal(await strikes('10'), 200); // others keep theirs
  assert.equal(await save([]), 200);
  assert.equal(await save(['Bote', 'Weg']), 200);
  assert.equal(await strikes('10'), 403);
  assert.equal(await strikes('11'), 403);
});
