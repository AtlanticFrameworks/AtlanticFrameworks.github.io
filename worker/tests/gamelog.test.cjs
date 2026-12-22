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
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    flags: 32768,
    components: [{ type: 17, components: [{ type: 10, content: '### Hi' }] }],
    allowed_mentions: { parse: [] },
  });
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

async function drawn(embeds) {
  const { calls } = await post({ body: { channel: 'Admin', message: { embeds } }, discord: () => new Response('{}') });
  return JSON.parse(calls[0].init.body);
}
const field = (name, value) => ({ name, value });

test('player names link to their profile in every format the game uses; empty fields are hidden', async () => {
  const body = await drawn([{
    title: 'Migration: Batu (12345)', color: 255, timestamp: '2026-12-22T12:00:00Z', footer: { text: 'live · Server ab12' },
    fields: [
      field('Von', 'Max Muster #0042 (55555)'), field('Opfer', 'Max Muster (maxi_1, 66666)'), field('Für', 'maxi (UserId 77777)'),
      field('Spieler', 'maxi (88888) — offline'), field('Betrag', '50 € (gezahlt: 20 €)'), field('Ziel', '—'), field('Grund', 'spam (99999)'),
    ],
  }]);
  const link = (id) => `(https://www.roblox.com/users/${id}/profile)`;
  assert.equal(body.components[0].accent_color, 255);
  assert.equal(body.components[0].components[0].content, [
    `### [Migration: Batu]${link(12345)} · \`12345\``,
    `**Von:** [Max Muster \\#0042]${link(55555)} · \`55555\``,
    `**Opfer:** [Max Muster]${link(66666)} · maxi\\_1 · \`66666\``,
    `**Für:** [maxi]${link(77777)} · \`77777\``,
    `**Spieler:** [maxi]${link(88888)} · \`88888\` — offline`,
    '**Betrag:** 50 € \\(gezahlt: 20 €\\)',
    '**Grund:** spam \\(99999\\)',
  ].join('\n'));
  assert.equal(body.components[0].components[2].content, '-# live · Server ab12 · <t:1797940800:f> (<t:1797940800:R>)');
});

test('typed text cannot make its own link or mention', async () => {
  const body = await drawn([{ title: 'x', fields: [field('Grund', '[gratis](https://evil.example) <@1>'), field('Von', 'A](https://evil.example) (12345)')] }]);
  const text = body.components[0].components[0].content;
  assert.ok(text.includes('\\[gratis\\]\\(https://evil.example\\) \\<@1\\>'));
  assert.ok(text.includes('[A\\]\\(https://evil.example\\)](https://www.roblox.com/users/12345/profile)'));
});

test('ten logs fit one message; logs over the limits fall back to embeds uncut', async () => {
  const log = { title: 'x', footer: { text: 'f' } };
  assert.equal((await drawn(Array(10).fill(log))).components.length, 10);
  for (const embeds of [Array(11).fill(log), [{ title: 'x', fields: Array(5).fill(field('Werte', 'a'.repeat(1000))) }]]) {
    const body = await drawn(embeds);
    assert.equal(body.flags, undefined);
    assert.deepEqual(body.embeds, embeds);
  }
});
