import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../types/index.js';

const GATEWAY = 'https://gateway.discord.gg/?v=10&encoding=json';
// Discord resets the bot token after 1000 sign-ins a day: one per 2 minutes is 720 at most.
const CONNECT_GAP = 2 * 60_000;
// wrong token, bad intents and so on: trying again at once cannot help
const FATAL = new Set([4004, 4010, 4011, 4012, 4013, 4014]);
const FATAL_GAP = 60 * 60_000;

/**
 * Keeps one Gateway connection open so the Discord bot shows as online. It receives nothing else (intents 0);
 * the game logs do not need it. The alarm is the heartbeat AND the wake-up: it outlives a restart of this object,
 * and the cron in index.ts sets it again should it ever get lost.
 * shortcut: no session resume, events during a reconnect are lost; add it when the bot listens to events.
 */
export class BotPresence extends DurableObject<Env> {
  private socket?: WebSocket;
  private seq: number | null = null;
  private acked = true;
  private beat = 30_000;

  async ensure(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now());
  }

  async alarm(): Promise<void> {
    if (this.socket && !this.acked) this.drop('no heartbeat answer');
    if (this.socket) this.heartbeat();
    else await this.signIn().catch((e) => console.error('[Bot] connect failed:', (e as Error).message));
    await this.ctx.storage.setAlarm(Date.now() + this.beat);
  }

  private async signIn(): Promise<void> {
    if (!this.env.DISCORD_BOT_TOKEN) return;
    if (Date.now() < ((await this.ctx.storage.get<number>('nextConnect')) ?? 0)) return;
    // stored before the attempt: a restart must not forget it
    await this.ctx.storage.put('nextConnect', Date.now() + CONNECT_GAP);

    const response = await fetch(GATEWAY, { headers: { Upgrade: 'websocket' }, signal: AbortSignal.timeout(10_000) });
    const socket = response.webSocket;
    if (!socket) throw new Error(`Gateway answered ${response.status}`);
    this.socket = socket;
    this.seq = null;
    this.acked = true;
    socket.addEventListener('message', (event) => {
      if (this.socket === socket) this.receive(String(event.data));
    });
    socket.addEventListener('close', (event) => {
      if (this.socket !== socket) return;
      this.drop(`closed by Discord (${event.code})`);
      if (FATAL.has(event.code)) this.ctx.waitUntil(this.ctx.storage.put('nextConnect', Date.now() + FATAL_GAP));
    });
    socket.addEventListener('error', () => {
      if (this.socket === socket) this.drop('socket error');
    });
    socket.accept();
  }

  private receive(raw: string): void {
    const { op, d, s, t } = JSON.parse(raw);
    if (typeof s === 'number') this.seq = s;
    if (op === 10) {
      this.beat = d.heartbeat_interval * 0.8; // early enough that a late alarm still counts
      this.send(2, {
        token: this.env.DISCORD_BOT_TOKEN,
        intents: 0,
        properties: { os: 'linux', browser: 'bwrp', device: 'bwrp' },
        presence: { status: 'online', activities: [], since: null, afk: false },
      });
      this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + this.beat));
    } else if (op === 11) {
      this.acked = true;
    } else if (op === 1) {
      this.heartbeat();
    } else if (op === 7 || op === 9) {
      this.drop(`Discord asked for a new connection (${op})`);
    } else if (t === 'READY') {
      console.log(`[Bot] online as ${d.user?.username}`);
    }
  }

  private heartbeat(): void {
    this.acked = false;
    this.send(1, this.seq);
  }

  private send(op: number, d: unknown): void {
    try {
      this.socket?.send(JSON.stringify({ op, d }));
    } catch {
      this.drop('send failed');
    }
  }

  /** Forget the connection; the next alarm opens a new one. */
  private drop(reason: string): void {
    console.warn('[Bot] offline:', reason);
    const socket = this.socket;
    this.socket = undefined;
    try {
      socket?.close(1000);
    } catch {
      // already closed
    }
  }
}
