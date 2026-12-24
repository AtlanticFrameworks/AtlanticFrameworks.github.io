import type { Env } from '../types/index.js';

export function reply(status: number, error?: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(error ? { error } : { ok: true }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

/** Compare fixed-size digests so the timing says nothing about the key. */
export async function sameKey(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = (await Promise.all([given, expected].map((v) => crypto.subtle.digest('SHA-256', encoder.encode(v)))))
    .map((d) => new Uint8Array(d));
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

interface LogEmbed {
  title?: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string }[];
  footer?: { text?: string };
  timestamp?: string;
}

// Discord's limits for a Components V2 message
const MAX_TEXT = 4000;
const MAX_COMPONENTS = 40;
const COMPONENTS_V2 = 1 << 15;
// what people typed: "(12345)" in there is not a player
const FREE_TEXT = new Set(['Grund', 'Zweck', 'Werte', 'Name', 'Text', 'Details', 'Rolle', 'Vorname', 'Nachname']);

/** RP names and reasons are typed by players: they must not become links, headings or mentions.
 *  Only what needs it is escaped: Discord shows the backslash of "\#" inside a link. */
const plain = (text: string) => text.replace(/[\\*_~`|<>[\]]/g, '\\$&').replace(/^(\s*)([-+#])/gm, '$1\\$2');

/** "Max #0042 (123)", "Max (user, 123)", "Max (UserId 123)" → the name linked to the Roblox profile, the ID to copy. */
function withProfile(text: string): string {
  const m = text.match(/^(.+?) \((?:UserId |(.+), )?(\d{4,})\)(.*)$/);
  if (!m) return plain(text);
  const [, name, account, id, rest] = m;
  // brackets go: Discord does not reliably honour escapes in link text, and "](" there would start another link
  return `[${plain(name.replace(/[[\]]/g, ''))}](https://www.roblox.com/users/${id}/profile)${account ? ` · ${plain(account)}` : ''} · \`${id}\`${plain(rest)}`;
}

/** One log = one container: title, fields, divider, small footer. */
function container(embed: LogEmbed): { type: number; accent_color?: number; components: any[] } {
  const lines = [`### ${withProfile(embed.title ?? 'Log')}`];
  if (embed.description) lines.push(plain(embed.description));
  for (const field of embed.fields ?? []) {
    const value = String(field.value);
    if (value === '—' || value === '–' || value === '') continue; // nothing to say
    const text = FREE_TEXT.has(field.name) ? plain(value) : withProfile(value);
    lines.push(`**${plain(field.name)}:**${value.includes('\n') ? '\n' : ' '}${text}`);
  }
  const components: any[] = [{ type: 10, content: lines.join('\n') }];
  const seconds = Math.floor(Date.parse(embed.timestamp ?? '') / 1000);
  const footer = [plain(embed.footer?.text ?? ''), seconds ? `<t:${seconds}:f>` : ''].filter(Boolean).join(' · ');
  if (footer) components.push({ type: 14 }, { type: 10, content: `-# ${footer}` });
  return { type: 17, accent_color: embed.color, components };
}

/** Components V2, or the plain embeds when the logs do not fit its limits: never cut a log. */
function render(content: unknown, embeds: LogEmbed[] | undefined): object {
  const allowed_mentions = { parse: [] };
  if (content === undefined && embeds?.length) {
    const components = embeds.map(container);
    const inner = components.flatMap((c) => c.components);
    const chars = inner.reduce((sum, c) => sum + (c.content?.length ?? 0), 0);
    if (chars <= MAX_TEXT && components.length + inner.length <= MAX_COMPONENTS) {
      return { flags: COMPONENTS_V2, components, allowed_mentions };
    }
  }
  return { content, embeds, allowed_mentions };
}

/**
 * POST /api/game/log: the Roblox game's logs, posted by the Discord bot instead of a webhook.
 * Body: { channel: "Admin", message: { content?, embeds? } }. The game (WebhookAPI) batches, paces and retries;
 * this draws the message (Components V2), forwards it, and hands Discord's 429 + Retry-After back so the game's queue waits.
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
        body: JSON.stringify(render(content, embeds)),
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
