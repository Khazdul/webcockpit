// The prepared last push (stage 89, ADR 0184). A tab closed mid-game dies
// before the full sync that its `visibilitychange` starts (pull every page,
// scan, seal, push one at a time) is through. So, during play, the page
// keeps the pushes of the small kinds ready: a few seconds after a store
// write of `character`, `timers`, `settings`, `scriptData`, `comm` or
// `mapNotes`, the engine seals the dirty items (`SyncEngine.preparePushes`,
// no pull, no write) and they are kept here as finished requests. On `pagehide`, and
// on `visibilitychange` → hidden in play, they go out at once, each a
// `fetch` with `keepalive: true` that outlives the page, nothing awaited,
// the answers ignored.
//
// Nothing is written for them: the next sync of this device pulls its own
// write back and adopts it, and a push on a stale base rev is a `409` that
// overwrites nothing (ADR 0151, "The order makes every cut-off safe").
//
// The keepalive budget of a page is about 64 KiB of bodies in flight: the
// requests are taken in order (the played character first, the other
// characters, timers, settings, script data, today's Comm, the notes on
// rooms) while their bodies stay under `LAST_PUSH_BUDGET`; what does not fit goes at the next
// load as before. Runs are not here (large; saved runs go via the Exit
// popup).
//
// On the game path (a Comm append, a timers save): a set test, a flag test
// and at most one timer. The preparation itself starts when the page is
// idle after the delay (`requestIdleCallback`, at most 2 s later; a
// `setTimeout` where there is none), and a Comm piece whose sealed body was
// over the budget once is not hashed or sealed again in the same game: it
// only grows, and it could never go (ADR 0184, "Addendum: cost in play").

import type { SyncKind } from '../../../shared/cloud/api.ts';
import { characterKey } from '../../gmcp/character-record';
import { utcDay } from '../../gmcp/comm-records';
import type { PreparedPush } from '../sync/types';
import { itemPath, putHeaders } from './remote';

/** The kinds made ready, in their order of priority. */
export const LAST_PUSH_KINDS: readonly SyncKind[] = ['character', 'timers', 'settings', 'scriptData', 'comm', 'mapNotes'];
/** How long after the first write since the last preparation the next one runs (ms). */
export const LAST_PUSH_DELAY_MS = 4000;
/** The body bytes kept ready at most (the browsers' keepalive budget is 64 KiB per page). */
export const LAST_PUSH_BUDGET = 60 * 1024;
/** The longest wait for an idle moment after the delay (ms). */
export const LAST_PUSH_IDLE_TIMEOUT_MS = 2000;

/** Runs `fn` when the page is idle (`requestIdleCallback` with a timeout; else a macrotask). */
export function whenIdle(fn: () => void): void {
  const w = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => unknown };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(fn, { timeout: LAST_PUSH_IDLE_TIMEOUT_MS });
  else setTimeout(fn, 0);
}

/**
 * The e2e's probe (`window.__wcLastPushProbe`, never set by the app):
 * `off` prepares nothing, `measure` puts a `performance.measure`
 * (`wc-last-push-prepare`) around each preparation.
 */
interface LastPushProbe {
  off?: boolean;
  measure?: boolean;
  /** With `measure`: the last preparation's bodies (kind, key, bytes) and the Comm pieces left out as too big. */
  last?: { kind: SyncKind; key: string; bytes: number }[];
  skipped?: string[];
}
const probe = (): LastPushProbe | undefined => (globalThis as { __wcLastPushProbe?: LastPushProbe }).__wcLastPushProbe;

/** One request ready to go. */
export interface LastRequest {
  kind: SyncKind;
  key: string;
  url: string;
  baseRev: number;
  body: Uint8Array<ArrayBuffer>;
}

/**
 * The requests to keep of `prepared`: today's Comm only (a UTC day and its
 * further pieces), ordered by kind as `LAST_PUSH_KINDS` with the played
 * character first, taken while the bodies' total stays within `budget`
 * (one that does not fit is skipped, a smaller one after it may still go).
 */
export function lastRequests(prepared: readonly PreparedPush[], o: { played: string | null; now: number; budget?: number }): LastRequest[] {
  const budget = o.budget ?? LAST_PUSH_BUDGET;
  const played = o.played ? characterKey(o.played) : null;
  const rank = (p: PreparedPush): number => {
    const k = LAST_PUSH_KINDS.indexOf(p.kind);
    return (k < 0 ? LAST_PUSH_KINDS.length : k) * 2 + (p.kind === 'character' && p.key === played ? 0 : 1);
  };
  const out: LastRequest[] = [];
  let total = 0;
  const kept = prepared.filter((p) => LAST_PUSH_KINDS.includes(p.kind) && (p.kind !== 'comm' || isToday(p.key, o.now)));
  for (const p of kept.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)) {
    const size = p.p.blob.byteLength;
    if (total + size > budget) continue;
    total += size;
    out.push({ kind: p.p.kind, key: p.p.key, url: itemPath(p.p.kind, p.p.serverId), baseRev: p.p.baseRev, body: p.p.blob });
  }
  return out;
}

/** A Comm item's key is today's UTC day or a further piece of it. */
export function isToday(key: string, now: number): boolean {
  const day = utcDay(now);
  return key === day || key.startsWith(`${day}.`);
}

export type KeepaliveFetch = (url: string, init: RequestInit) => unknown;

export interface LastPushOptions {
  /** The engine's `preparePushes` (bound). */
  prepare(kinds: readonly SyncKind[], o: { want: (kind: SyncKind, key: string) => boolean }): Promise<PreparedPush[]>;
  /** A live game is this tab's view, in an account's space, with the sync running (not paused or stopped, not a replay). */
  active(): boolean;
  /** The character in play in this tab (`Char.Name`), or null. */
  played(): string | null;
  now?(): number;
  fetch?: KeepaliveFetch;
  delayMs?: number;
  budget?: number;
  /** Runs the preparation when the page is idle after the delay (default `whenIdle`). */
  idle?: (fn: () => void) => void;
}

/** The prepared last push of a page (wired by `PageSync.start`). */
export class LastPush {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ready: LastRequest[] = [];
  /** Moves on at every fire and clear: a preparation that started before is dropped. */
  private epoch = 0;
  private preparing = false;
  /** A write came during a preparation: one more after it. */
  private again = false;
  private stopped = false;
  /**
   * Today's Comm pieces whose sealed body was over the budget at a
   * preparation of this game: left out of the next ones before anything is
   * hashed (a piece only grows during its day). Forgotten on `clear`.
   */
  private readonly tooBig = new Set<string>();
  private readonly now: () => number;

  constructor(private readonly o: LastPushOptions) {
    this.now = o.now ?? (() => Date.now());
  }

  /**
   * A note on a room was written in this game (stage 109, ADR 0220): only
   * then are the notes read and hashed at a preparation. Off again when they
   * are over the budget, until the next one is written.
   */
  private notes = false;

  /** A store write of `kind` (on the game path: a set test, a flag test, at most one timer). */
  noted(kind: string): void {
    if (this.stopped || !(LAST_PUSH_KINDS as readonly string[]).includes(kind)) return;
    if (kind === 'mapNotes') this.notes = true;
    if (this.preparing) this.again = true;
    else this.schedule();
  }

  private schedule(): void {
    if (this.timer || !this.o.active()) return;
    const epoch = this.epoch;
    this.timer = setTimeout(() => {
      // Still "scheduled" until the idle callback runs: a write meanwhile starts no second timer.
      (this.o.idle ?? whenIdle)(() => {
        if (epoch !== this.epoch) return; // cleared (or fired) meanwhile: `clear` reset the timer
        this.timer = null;
        void this.prepare();
      });
    }, this.o.delayMs ?? LAST_PUSH_DELAY_MS);
  }

  /** Today's Comm pieces left out as too big (tests). */
  skipped(): readonly string[] {
    return [...this.tooBig];
  }

  /** The requests ready now (tests, the e2e). */
  requests(): readonly LastRequest[] {
    return this.ready;
  }

  /** Makes the requests ready now. */
  async prepare(): Promise<void> {
    if (this.stopped || !this.o.active()) return;
    const pr = probe();
    if (pr?.off) return;
    const epoch = this.epoch;
    this.preparing = true;
    this.again = false;
    const budget = this.o.budget ?? LAST_PUSH_BUDGET;
    const t0 = pr?.measure ? performance.now() : 0;
    try {
      const now = this.now();
      for (const key of this.tooBig) if (!isToday(key, now)) this.tooBig.delete(key); // a new day
      const want = (kind: SyncKind, key: string): boolean => kind !== 'comm' || (isToday(key, now) && !this.tooBig.has(key));
      const prepared = await this.o.prepare(this.notes ? LAST_PUSH_KINDS : LAST_PUSH_KINDS.filter((k) => k !== 'mapNotes'), { want });
      if (epoch === this.epoch && !this.stopped && this.o.active()) {
        for (const p of prepared) if (p.kind === 'comm' && p.blob.byteLength > budget) this.tooBig.add(p.key);
        if (!this.again && prepared.some((p) => p.kind === 'mapNotes' && p.blob.byteLength > budget)) this.notes = false;
        this.ready = lastRequests(prepared, { played: this.o.played(), now, budget });
        if (pr?.measure) {
          pr.last = prepared.map((p) => ({ kind: p.kind, key: p.key, bytes: p.blob.byteLength }));
          pr.skipped = [...this.tooBig];
        }
      }
    } catch {
      // A local port failed: nothing is ready; the next write tries again.
    } finally {
      this.preparing = false;
      if (pr?.measure) performance.measure('wc-last-push-prepare', { start: t0, end: performance.now() });
    }
    if (this.again) {
      this.again = false;
      this.schedule();
    }
  }

  /**
   * The page goes away: every ready request goes out now, with `keepalive`,
   * nothing awaited, the answers ignored. Once: the set is cleared (a
   * later write makes it ready again). Returns how many went.
   */
  fire(): number {
    const reqs = this.ready;
    this.drop();
    if (this.stopped || !reqs.length || !this.o.active()) return 0;
    const f = this.o.fetch ?? (globalThis.fetch?.bind(globalThis) as KeepaliveFetch | undefined);
    if (!f) return 0;
    let n = 0;
    for (const r of reqs) {
      try {
        const p = f(r.url, { method: 'PUT', keepalive: true, credentials: 'same-origin', cache: 'no-store', headers: putHeaders(r.baseRev), body: r.body as BodyInit });
        if (p && typeof (p as Promise<unknown>).catch === 'function') (p as Promise<unknown>).catch(() => {});
        n++;
      } catch {
        // Over the browser's keepalive budget, or no network: this one goes at the next load.
      }
    }
    return n;
  }

  /** Drops what is ready and a preparation in flight (the game left, Log out); the next game measures its Comm again. */
  clear(): void {
    this.drop();
    this.tooBig.clear();
    this.notes = false;
  }

  /** Drops what is ready and a preparation in flight (a fire: the same game goes on). */
  private drop(): void {
    this.epoch++;
    this.ready = [];
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  stop(): void {
    this.stopped = true;
    this.clear();
  }
}
