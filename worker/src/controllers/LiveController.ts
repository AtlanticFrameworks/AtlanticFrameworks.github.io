import type { Env } from '../types/index.js';
import { json } from '../middleware/auth.js';
import { reply, sameKey } from './GameLogController.js';

// Game team name → unit on the website. Teams that are not listed are dropped on arrival:
// MAD works undercover in the game, so its headcount must never become public.
const UNITS: Record<string, string> = {
  'Zivilist': 'zivilist',
  'Bundeswehr': 'bundeswehr',
  'Logistiktruppe': 'logistik',
  'ABC Abwehrtruppe': 'abc',
  'Feldjäger': 'feldjaeger',
  'Sanitätsdienst': 'sani',
  'Kommando Spezialkräfte': 'ksk',
  'Wachbataillon': 'wachbtl',
  'Marine': 'marine',
  'Raider': 'raider',
  'United Nations': 'un',
  'Kommando Luftwaffe': 'klw',
};

const FRESH_SECONDS = 150; // the game reports every 60 s: one lost report does not drop a server
const CACHE_SECONDS = 30;

async function roblox(path: string): Promise<any> {
  const response = await fetch(path, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

export class LiveController {
  /** POST /api/game/status: one game server reports itself. Same Bearer key as the game logs. */
  static async report(request: Request, env: Env): Promise<Response> {
    if (!env.LOG_RELAY_KEY) return reply(503, 'Not configured');
    const auth = request.headers.get('Authorization') ?? '';
    if (!auth.startsWith('Bearer ') || !(await sameKey(auth.slice(7), env.LOG_RELAY_KEY))) {
      return reply(401, 'Invalid key');
    }
    const body = await request.json<any>().catch(() => null);
    if (typeof body?.job !== 'string' || !/^[\w-]{1,64}$/.test(body.job) || typeof body.teams !== 'object' || !body.teams) {
      return reply(400, 'Invalid body');
    }
    const units: Record<string, number> = {};
    for (const [team, count] of Object.entries(body.teams)) {
      if (Object.hasOwn(UNITS, team) && Number.isInteger(count) && (count as number) > 0) units[UNITS[team]] = count as number;
    }
    const event = typeof body.event === 'string' ? body.event.slice(0, 80) : null;
    const now = Math.floor(Date.now() / 1000);
    try {
      await env.DATABASE.batch([
        env.DATABASE.prepare(
          `INSERT INTO game_servers (job_id, units, event, seen_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(job_id) DO UPDATE SET units = excluded.units, event = excluded.event, seen_at = excluded.seen_at`,
        ).bind(body.job, JSON.stringify(units), event, now),
        env.DATABASE.prepare('DELETE FROM game_servers WHERE seen_at < ?').bind(now - FRESH_SECONDS),
      ]);
    } catch (e) {
      console.error('[Live] report failed:', (e as Error).message);
      return reply(502, 'Database error');
    }
    return reply(200);
  }

  /** GET /api/live: what the website shows. A source that fails is null, and the page leaves that part out. */
  static async get(_request: Request, env: Env): Promise<Response> {
    const cacheKey = new Request('https://bwrp.net/api/live');
    const cached = await caches.default.match(cacheKey);
    if (cached) return cached;

    const id = env.GAME_UNIVERSE_ID;
    const [game, votes, passes, rows] = await Promise.allSettled([
      roblox(`https://games.roblox.com/v1/games?universeIds=${id}`),
      roblox(`https://games.roblox.com/v1/games/votes?universeIds=${id}`),
      roblox(`https://apis.roblox.com/game-passes/v1/universes/${id}/game-passes?passView=Full&pageSize=50`),
      env.DATABASE.prepare('SELECT units, event FROM game_servers WHERE seen_at >= ?')
        .bind(Math.floor(Date.now() / 1000) - FRESH_SECONDS).all<{ units: string; event: string | null }>(),
    ]);
    for (const r of [game, votes, passes, rows]) if (r.status === 'rejected') console.error('[Live]', String(r.reason));

    const info = game.status === 'fulfilled' ? game.value.data?.[0] : null;
    const vote = votes.status === 'fulfilled' ? votes.value.data?.[0] : null;
    const voters = vote ? vote.upVotes + vote.downVotes : 0;
    const prices: Record<string, number> = {};
    if (passes.status === 'fulfilled') {
      for (const p of passes.value.gamePasses ?? []) if (p.isForSale && p.price) prices[p.id] = p.price;
    }
    const servers = rows.status === 'fulfilled' ? rows.value.results : [];
    const units: Record<string, number> = {};
    for (const s of servers) {
      for (const [unit, n] of Object.entries(JSON.parse(s.units) as Record<string, number>)) units[unit] = (units[unit] ?? 0) + n;
    }

    const response = json({
      playing: info?.playing ?? null,
      visits: info?.visits ?? null,
      rating: voters ? Math.round((vote.upVotes / voters) * 100) : null,
      prices,
      servers: servers.length || null,
      units: servers.length ? units : null,
      event: servers.find((s) => s.event)?.event ?? null,
    }, 200, env.ALLOWED_ORIGIN, { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` });
    await caches.default.put(cacheKey, response.clone());
    return response;
  }
}
