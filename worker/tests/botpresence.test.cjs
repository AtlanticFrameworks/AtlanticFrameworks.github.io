const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/bot/BotPresence.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = { exports: {} };
class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }
new Function('exports', 'module', 'require', compiled)(loaded.exports, loaded, () => ({ DurableObject }));
const { BotPresence } = loaded.exports;
console.log = console.warn = console.error = () => {};

let now = 1_000_000_000;
Date.now = () => now;

function world() {
  const store = new Map();
  const sockets = [];
  let alarm = null;
  const storage = {
    get: async (k) => store.get(k), put: async (k, v) => void store.set(k, v),
    getAlarm: async () => alarm, setAlarm: async (at) => { alarm = at; },
  };
  globalThis.fetch = async () => {
    const on = {};
    const socket = {
      sent: [], closed: false, accept() {}, close() { this.closed = true; },
      send(raw) { this.sent.push(JSON.parse(raw)); },
      addEventListener: (type, fn) => { on[type] = fn; },
      say: (message) => on.message({ data: JSON.stringify(message) }),
      hangUp: (code) => on.close({ code }),
    };
    sockets.push(socket);
    return { status: 101, webSocket: socket };
  };
  const start = () => new BotPresence({ storage, waitUntil: (p) => p }, { DISCORD_BOT_TOKEN: 'test-token' });
  const tick = async (bot) => { now = Math.max(now, alarm); await bot.alarm(); };
  return { sockets, start, tick, alarmAt: () => alarm };
}
const hello = { op: 10, d: { heartbeat_interval: 40_000 } };

test('signs in as online and answers heartbeats', async () => {
  const w = world(); const bot = w.start();
  await bot.ensure(); await w.tick(bot);
  const [socket] = w.sockets;
  socket.say(hello);
  assert.equal(socket.sent[0].op, 2);
  assert.equal(socket.sent[0].d.token, 'test-token');
  assert.equal(socket.sent[0].d.presence.status, 'online');
  assert.equal(w.alarmAt(), now + 32_000);
  socket.say({ op: 0, t: 'READY', s: 5, d: { user: { username: 'x' } } });
  await w.tick(bot);
  assert.deepEqual(socket.sent[1], { op: 1, d: 5 });
  socket.say({ op: 11 });
  await w.tick(bot);
  assert.equal(socket.sent.length, 3);
  assert.equal(w.sockets.length, 1);
});

test('a dead connection is replaced', async () => {
  const w = world(); const bot = w.start();
  await bot.ensure(); await w.tick(bot);
  w.sockets[0].say(hello);
  for (let i = 0; i < 6; i++) await w.tick(bot); // Discord never answers
  assert.equal(w.sockets[0].closed, true);
  assert.equal(w.sockets.length, 2);
});

test('a full day of dropped connections and restarts stays under 1000 sign-ins', async () => {
  const w = world(); let bot = w.start();
  await bot.ensure();
  const end = now + 24 * 3600_000;
  while (now < end) {
    const before = w.sockets.length;
    await w.tick(bot);
    if (w.sockets.length > before) { w.sockets.at(-1).say(hello); w.sockets.at(-1).hangUp(1006); }
    bot = w.start(); // Cloudflare restarted the object
  }
  assert.ok(w.sockets.length > 300 && w.sockets.length <= 720, String(w.sockets.length));
});

test('a refused token is only tried once an hour', async () => {
  const w = world(); const bot = w.start();
  await bot.ensure(); await w.tick(bot);
  w.sockets[0].hangUp(4004);
  const end = now + 59 * 60_000;
  while (now < end) await w.tick(bot);
  assert.equal(w.sockets.length, 1);
});
