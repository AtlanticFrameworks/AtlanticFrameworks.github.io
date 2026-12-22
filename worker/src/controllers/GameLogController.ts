import type { Env } from '../types/index.js';

function reply(status: number, error?: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(error ? { error } : { ok: true }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

/** Compare fixed-size digests so the timing says nothing about the key. */
async function sameKey(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = (await Promise.all([given, expected].map((v) => crypto.subtle.digest('SHA-256', encoder.encode(v)))))
    .map((d) => new Uint8Array(d));
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

/**
 * POST /api/game/log: the Roblox game's logs, posted by the Discord bot instead of a webhook.
 * Body: { channel: "Admin", message: { content?, embeds? } }. The game (WebhookAPI) batches, paces and retries;
 * this only forwards, and hands Discord's 429 + Retry-After back so the game's queue waits.
 */
export class GameLogController {
  static async post(request: Request, env: Env): Promise<Response> {
    if (!env.LOG_RELAY_KEY || !env.DISCORD_BOT_TOKEN) return reply(503, 'Log relay not configured');
    const auth = request.headers.get('Authorization') ?? '';
    if (!auth.startsWith('Bearer ') || !(await sameKey(auth.slice(7), env.LOG_RELAY_KEY))) {
      return reply(401, 'Invalid key');
    }

    const body = await request.json<any>().catch(() => null);
    const channel = body?.channel;
    const { content, embeds } = body?.message ?? {};
    if (typeof channel !== 'string' || (typeof content !== 'string' && !Array.isArray(embeds))) {
      return reply(400, 'Invalid body');
    }
    const channels = env.LOG_CHANNELS ?? {};
    const channelId = Object.hasOwn(channels, channel) ? channels[channel] : '';
    if (!/^\d+$/.test(channelId)) return reply(404, 'Channel has no Discord ID');

    let response: Response;
    try {
      response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'DiscordBot (https://bwrp.net, 1.0)',
        },
        // never let an RP name ping anyone, whatever the caller sent
        body: JSON.stringify({ content, embeds, allowed_mentions: { parse: [] } }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (e) {
      console.error('[GameLog] Discord unreachable:', (e as Error).message);
      return reply(502, 'Discord unreachable');
    }
    if (response.ok) return reply(200);

    const scope = response.headers.get('X-RateLimit-Scope') ?? 'none';
    console.error(`[GameLog] ${channel}: Discord ${response.status}, scope ${scope}: ${(await response.text()).slice(0, 300)}`);
    if (response.status === 429) {
      return reply(429, `Discord rate limit (${scope})`, { 'Retry-After': response.headers.get('Retry-After') ?? '5' });
    }
    // 400 = this message is broken, drop it. The rest (bad token, no channel access, 5xx) is not the message's fault.
    return response.status === 400 ? reply(400, 'Discord refused the message') : reply(502, `Discord ${response.status}`);
  }
}
