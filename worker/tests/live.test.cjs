const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, requires) {
  const source = fs.readFileSync(path.join(__dirname, '../src/controllers', file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const m = { exports: {} };
  new Function('exports', 'module', 'require', outputText)(m.exports, m, (name) => requires[name]);
  return m.exports;
}
const json = (data, status, _origin, headers) => new Response(JSON.stringify(data), { status, headers });
const { LiveController } = load('LiveController.ts', {
  '../middleware/auth.js': { json },
  './GameLogController.js': load('GameLogController.ts', {}),
});
console.error = () => {};

let bound, rows;
const DATABASE = {
  prepare: (sql) => ({ bind: (...values) => ({ sql, values, all: async () => ({ results: rows }) }) }),
  batch: async (statements) => { bound = statements; },
};
const env = { LOG_RELAY_KEY: 'k', GAME_UNIVERSE_ID: '1', DATABASE };
const report = (body, key = 'k') => LiveController.report(new Request('https://bwrp.net/api/game/status', {
  method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify(body),
}), env);

test('a report needs the key and a valid body', async () => {
  assert.equal((await report({ job: 'a', teams: {} }, 'wrong')).status, 401);
  assert.equal((await report({ job: 'a b', teams: {} })).status, 400);
  assert.equal((await report({ job: 'a' })).status, 400);
});

test('undercover and unknown teams are never stored', async () => {
  assert.equal((await report({ job: 'a-1', teams: { MAD: 3, constructor: 2, Marine: 4, Raider: 0 } })).status, 200);
  assert.equal(bound[0].values[1], '{"marine":4}');
});

test('sums the servers; a failed source is null, not an error', async () => {
  let stored;
  globalThis.caches = { default: { match: async () => undefined, put: async (_k, r) => { stored = r; } } };
  globalThis.fetch = async (url) => {
    if (url.includes('/votes')) return new Response('', { status: 500 });
    if (url.includes('game-passes')) return Response.json({ gamePasses: [{ id: 7, price: 300, isForSale: true }, { id: 8, price: null, isForSale: false }] });
    return Response.json({ data: [{ playing: 88, visits: 31524 }] });
  };
  rows = [{ units: '{"marine":4}', event: null }, { units: '{"marine":1,"un":2}', event: 'Parade' }];
  assert.deepEqual(await (await LiveController.get(null, env)).json(), {
    playing: 88, visits: 31524, rating: null, prices: { 7: 300 }, servers: 2, units: { marine: 5, un: 2 }, event: 'Parade',
  });
  assert.equal(stored.status, 200);
  rows = [];
  const empty = await (await LiveController.get(null, env)).json();
  assert.deepEqual([empty.servers, empty.units], [null, null]);
});
