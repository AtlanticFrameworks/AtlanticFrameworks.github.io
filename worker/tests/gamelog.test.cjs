const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/controllers/GameLogController.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const controllerModule = { exports: {} };
new Function('exports', 'module', compiled)(controllerModule.exports, controllerModule);
const { GameLogController } = controllerModule.exports;

const env = { LOG_RELAY_KEY: 'test-key', DISCORD_BOT_TOKEN: 'test-token', LOG_CHANNELS: { Admin: '123', Law: '' } };
const message = { embeds: [{ title: 'Hi' }], allowed_mentions: { parse: ['everyone'] } };
console.error = () => {};

async function post({ key = 'test-key', body = { channel: 'Admin', message }, discord, environment = env } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (!discord) throw new Error('offline');
    return discord();
  };
  const response = await GameLogController.post(new Request('https://bwrp.net/api/game/log', {
    method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify(body),
  }), environment);
  return { response, calls };
}

test('posts to the mapped channel as the bot, with mentions off', async () => {
  const { response, calls } = await post({ discord: () => new Response('{}') });
  assert.equal(response.status, 200);
  assert.equal(calls[0].url, 'https://discord.com/api/v10/channels/123/messages');
  assert.equal(calls[0].init.headers.Authorization, 'Bot test-token');
  assert.deepEqual(JSON.parse(calls[0].init.body), { embeds: message.embeds, allowed_mentions: { parse: [] } });
});

test('wrong key, missing setup, unknown channel and bad body never reach Discord', async () => {
  for (const [options, status] of [
    [{ key: 'wrong' }, 401],
    [{ environment: { ...env, LOG_RELAY_KEY: '' } }, 503],
    [{ environment: { ...env, DISCORD_BOT_TOKEN: undefined } }, 503],
    [{ body: { channel: 'Law', message } }, 404],
    [{ body: { channel: 'constructor', message } }, 404],
    [{ body: { channel: 'Admin' } }, 400],
    [{ body: null }, 400],
  ]) {
    const { response, calls } = await post(options);
    assert.equal(response.status, status);
    assert.equal(calls.length, 0);
  }
});

test('429 keeps Retry-After; only a broken message is a 4xx, so the game retries the rest', async () => {
  const limited = await post({ discord: () => new Response('{}', { status: 429, headers: { 'Retry-After': '7' } }) });
  assert.equal(limited.response.status, 429);
  assert.equal(limited.response.headers.get('Retry-After'), '7');
  for (const [discord, expected] of [[400, 400], [401, 502], [403, 502], [500, 502]]) {
    const { response } = await post({ discord: () => new Response('{}', { status: discord }) });
    assert.equal(response.status, expected);
  }
  assert.equal((await post()).response.status, 502);
});
