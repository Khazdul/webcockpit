// The directory of shared looks, the client's side (stage 80 part E, spec
// §7.14, ADR 0173): report your character's race, subrace, sex and library
// token, and ask for the group members'.
//
// - Silent unless `enabled()` (the caller: `apiAllowed()`, not a replay, the
//   flag `looks`): no request at all otherwise. Every call is made on idle
//   time, never awaited by the game path; a failure is silent and tried
//   again once after RETRY_MS (not in a loop).
// - Report: logged out `PUT /api/look` with the look key (`wc.lookKey`, a
//   random UUID made when first needed and used for nothing else, never the
//   statistics' device id), logged in `PUT /api/u/look` with the session.
//   At most once per character, space and session unless what is sent
//   changed. A 409 (the name is another owner's, or this owner has 20 names)
//   is remembered for the session and not tried again.
// - Unshare (the switch off): `DELETE` of the same family, which removes
//   every row of the owner. `releaseDevice()` is the take-over at login: the
//   key's rows go just before the login, and the account reports after it.
// - Ask: names gathered for GATHER_MS, at most LOOK_FIND_MAX a call, calls
//   at least ASK_GAP_MS apart (stage 81 part E: Comm's talkers come in a
//   stream, so a busy channel makes a call every few seconds at most, well
//   inside the Worker's 60 a minute) and none for PAUSE_MS after a 429;
//   answers cached in memory and in `localStorage` (`wc.lookDir`), a hit for
//   24 h and a miss for 1 h, at most CACHE_MAX names. The callers never ask
//   for NPCs or yourself: the group's players (directory-feed.ts) and every
//   player Comm draws (src/panes/comm-looks.ts).
// - The public copy of an own image (stage 81 part E, ADR 0176): logged in
//   only, `shareImage` sends it after the report it belongs to (once per
//   character, image and session), `dropImage` lets go of a shelf image that
//   was removed. A row's `image` is the copy's id (`lookImageUrl`).
// - A blocked image (stage 81 part F, ADR 0177): a PUT refused with 403
//   `image_blocked` (this copy) or `images_blocked` (every image of the
//   owner) is remembered for the session and on the device
//   (`wc.lookImgBlock`, BLOCK_MS), per character and image (`image`) or per
//   character (`owner`), and not sent again meanwhile; `imageBlocked` tells
//   the picker, which says so. The player's own view is unchanged.

import { LOOK_FIND_MAX, LOOK_IMAGE_ID_PATTERN, LOOK_IMAGE_REF_PATTERN, LOOK_KEY_PATTERN, LOOK_NAME_PATTERN, LOOK_RACES, LOOK_SEXES, LOOK_SUBRACES, type LookReport } from '../../shared/cloud/api';
import type { RaceKind, SubraceKind } from '../gmcp/race';
import type { DirectoryLook } from './resolve';

// The kinds are race.ts's (tests/unit/looks-library.test.ts checks the lists too).
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const kindsInStep: [Same<RaceKind, (typeof LOOK_RACES)[number]>, Same<SubraceKind, keyof typeof LOOK_SUBRACES>] = [true, true];
void kindsInStep;

export const LOOK_KEY_STORAGE = 'wc.lookKey';
export const LOOK_CACHE_STORAGE = 'wc.lookDir';
export const HIT_MS = 24 * 3_600_000;
export const MISS_MS = 3_600_000;
export const CACHE_MAX = 600;
export const GATHER_MS = 300;
/** The least time between two `find`s (stage 81 part E). */
export const ASK_GAP_MS = 2000;
/** No `find` for this long after a 429. */
export const PAUSE_MS = 60_000;
export const RETRY_MS = 5 * 60_000;
export const TIMEOUT_MS = 4000;
/** Stage 81 part F: what remembers a blocked image on the device, and for how long (then the next session asks once more: an unblock shows). */
export const LOOK_BLOCK_STORAGE = 'wc.lookImgBlock';
export const BLOCK_MS = 24 * 3_600_000;

/** Why the copy of an own image is not shown to others: this image was blocked, or every image of the owner. */
export type ImageBlock = 'image' | 'owner';

export type LookSpace = 'device' | 'account';

/** What a report says of your character (the key and the route are the directory's). */
export type SelfReport = Omit<LookReport, 'key'>;

type FetchFn = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** A public copy to send: its picture's bytes and type, made when it is sent (null: it cannot be made). */
export type MakeCopy = () => Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null>;

export interface DirectoryOptions {
  /** May the directory make a request now (see the file header). */
  enabled: () => boolean | Promise<boolean>;
  /** The space the page is in: `account` reports through the session. */
  space: () => LookSpace;
  fetch?: FetchFn | null;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
  /** Runs `fn` when the page is idle (requestIdleCallback; tests: at once). */
  idle?: (fn: () => void) => void;
  timer?: (fn: () => void, ms: number) => unknown;
  /** A random UUID (crypto.randomUUID). */
  uuid?: () => string;
}

interface Cached {
  at: number;
  look: DirectoryLook | null;
}

const isRace = (v: unknown): v is RaceKind => typeof v === 'string' && (LOOK_RACES as readonly string[]).includes(v);
const isSubrace = (v: unknown): v is SubraceKind => typeof v === 'string' && Object.hasOwn(LOOK_SUBRACES, v);
const isSex = (v: unknown): v is 'male' | 'female' => typeof v === 'string' && (LOOK_SEXES as readonly string[]).includes(v);
const TOKEN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A row from the server or the cache, checked (null: not one). */
export function rowOf(v: unknown): DirectoryLook | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const race = r.race === null || isRace(r.race) ? (r.race as RaceKind | null) : undefined;
  const subrace = r.subrace === null || isSubrace(r.subrace) ? (r.subrace as SubraceKind | null) : undefined;
  const sex = r.sex === null || isSex(r.sex) ? (r.sex as 'male' | 'female' | null) : undefined;
  const token = r.token === null || (typeof r.token === 'string' && r.token.length <= 64 && TOKEN.test(r.token)) ? (r.token as string | null) : undefined;
  if (race === undefined || subrace === undefined || sex === undefined || token === undefined) return null;
  // Stage 81 part E: the public copy of an own image (an older Worker sends none).
  const image = typeof r.image === 'string' && LOOK_IMAGE_ID_PATTERN.test(r.image) ? r.image : null;
  if (r.image !== undefined && r.image !== null && image === null) return null;
  return image ? { race, subrace, sex, token, image } : { race, subrace, sex, token };
}

const defaultIdle = (fn: () => void): void => {
  const w = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => unknown };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(fn, { timeout: 2000 });
  else setTimeout(fn, 0);
};

export class LookDirectory {
  private readonly o: DirectoryOptions;
  private readonly now: () => number;
  private readonly idle: (fn: () => void) => void;
  private readonly timer: (fn: () => void, ms: number) => unknown;
  private readonly cache = new Map<string, Cached>();
  private readonly pending = new Set<string>();
  private readonly asking = new Set<string>();
  /** Names whose ask failed, and when: not asked again before RETRY_MS. */
  private readonly failed = new Map<string, number>();
  private gathering = false;
  /** When the last `find` went, and no `find` before `pausedUntil` (a 429). */
  private lastAsk = -Infinity;
  private pausedUntil = 0;
  /** What was last sent per `space|name`, as a signature. */
  private readonly sent = new Map<string, string>();
  /** `space|name` refused with a 409 this session: `true` when another owner holds it (`look_owned`), `false` for the owner's 20 names. */
  private readonly refusedNames = new Map<string, boolean>();
  /** The report to send (the newest), and whether a send or a retry is under way. */
  private want: { space: LookSpace; r: SelfReport } | null = null;
  private unshareWanted: LookSpace | null = null;
  /** The public copy to send after the report (account only), and what was sent this session (`name` -> ref). */
  private imageWanted: { name: string; ref: string; make: MakeCopy } | null = null;
  private readonly imageSent = new Map<string, string>();
  private readonly dropWanted = new Set<string>();
  /** Stage 81 part F: the refusals as blocked, `image|<name>|<ref>` and `owner|<name>` -> when (this session's never expire). */
  private readonly blocks = new Map<string, number>();
  private readonly blockedNow = new Set<string>();
  private busy = false;
  private retrying = false;
  private readonly listeners = new Set<() => void>();

  constructor(o: DirectoryOptions) {
    this.o = o;
    this.now = o.now ?? Date.now;
    this.idle = o.idle ?? defaultIdle;
    this.timer = o.timer ?? ((fn, ms) => setTimeout(fn, ms));
    this.loadCache();
    this.loadBlocks();
  }

  // --- Blocked images (stage 81 part F) ---

  private loadBlocks(): void {
    let raw: unknown = null;
    try {
      const text = this.o.storage?.getItem(LOOK_BLOCK_STORAGE);
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = null;
    }
    const b = raw && typeof raw === 'object' ? (raw as { v?: unknown; blocks?: unknown }) : null;
    if (!b || b.v !== 1 || !b.blocks || typeof b.blocks !== 'object') return;
    const now = this.now();
    for (const [k, at] of Object.entries(b.blocks as Record<string, unknown>)) {
      if (typeof at !== 'number' || !Number.isFinite(at) || at > now || now - at >= BLOCK_MS) continue;
      const [kind, name, ref] = k.split('|');
      if (!name || !LOOK_NAME_PATTERN.test(name)) continue;
      if (kind === 'owner' ? ref !== undefined : kind !== 'image' || !ref || !LOOK_IMAGE_REF_PATTERN.test(ref)) continue;
      this.blocks.set(k, at);
    }
  }

  private saveBlocks(): void {
    if (!this.o.storage) return;
    const now = this.now();
    const blocks: Record<string, number> = {};
    for (const [k, at] of this.blocks) if (now - at < BLOCK_MS) blocks[k] = at;
    try {
      this.o.storage.setItem(LOOK_BLOCK_STORAGE, JSON.stringify({ v: 1, blocks }));
    } catch {
      // Full or blocked: the session remembers it.
    }
  }

  private blockedKey(key: string): boolean {
    if (this.blockedNow.has(key)) return true;
    const at = this.blocks.get(key);
    return at !== undefined && this.now() - at < BLOCK_MS;
  }

  /**
   * Stage 81 part F: why your own image `ref` for the character `name` is
   * not shown to other players (`owner`: none of your images is), or null.
   */
  imageBlocked(name: string | null | undefined, ref: string | null | undefined): ImageBlock | null {
    if (!name) return null;
    const n = name.toLowerCase();
    if (this.blockedKey(`owner|${n}`)) return 'owner';
    return ref && this.blockedKey(`image|${n}|${ref}`) ? 'image' : null;
  }

  private rememberBlock(kind: ImageBlock, name: string, ref: string): void {
    const key = kind === 'owner' ? `owner|${name}` : `image|${name}|${ref}`;
    this.blockedNow.add(key);
    this.blocks.set(key, this.now());
    this.saveBlocks();
    this.emit();
  }

  // --- The cache ---

  private loadCache(): void {
    let raw: unknown = null;
    try {
      const text = this.o.storage?.getItem(LOOK_CACHE_STORAGE);
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = null;
    }
    const names = raw && typeof raw === 'object' ? (raw as { v?: unknown; names?: unknown }) : null;
    if (!names || names.v !== 1 || !names.names || typeof names.names !== 'object') return;
    const now = this.now();
    for (const [k, v] of Object.entries(names.names as Record<string, unknown>)) {
      if (!LOOK_NAME_PATTERN.test(k) || !v || typeof v !== 'object') continue;
      const e = v as { at?: unknown; look?: unknown };
      if (typeof e.at !== 'number' || !Number.isFinite(e.at) || e.at > now) continue;
      const look = e.look === null ? null : rowOf(e.look);
      if (look === null && e.look !== null) continue;
      if (now - e.at >= (look ? HIT_MS : MISS_MS)) continue;
      this.cache.set(k.toLowerCase(), { at: e.at, look });
    }
    this.trim();
  }

  private saveCache(): void {
    if (!this.o.storage) return;
    const names: Record<string, Cached> = {};
    for (const [k, v] of this.cache) names[k] = v;
    try {
      this.o.storage.setItem(LOOK_CACHE_STORAGE, JSON.stringify({ v: 1, names }));
    } catch {
      // Full or blocked: the memory holds it for the session.
    }
  }

  /** At most CACHE_MAX names: the oldest answers go first. */
  private trim(): void {
    if (this.cache.size <= CACHE_MAX) return;
    const old = [...this.cache.entries()].sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1));
    for (const [k] of old.slice(0, this.cache.size - CACHE_MAX)) this.cache.delete(k);
  }

  private fresh(name: string): boolean {
    const c = this.cache.get(name);
    return !!c && this.now() - c.at < (c.look ? HIT_MS : MISS_MS);
  }

  /** The directory's row for `name` (lower case or not), or null: none known. */
  lookup(name: string | null | undefined): DirectoryLook | null {
    if (!name) return null;
    return this.cache.get(name.toLowerCase())?.look ?? null;
  }

  // --- Ask ---

  /** Asks for the names it has no fresh answer for (players only: the caller leaves NPCs out). */
  wantNames(names: Iterable<string>): void {
    const now = this.now();
    let added = false;
    for (const raw of names) {
      if (!LOOK_NAME_PATTERN.test(raw)) continue;
      const n = raw.toLowerCase();
      if (this.fresh(n) || this.asking.has(n) || this.pending.has(n)) continue;
      const f = this.failed.get(n);
      if (f !== undefined && now - f < RETRY_MS) continue;
      this.pending.add(n);
      added = true;
    }
    if (!added || this.gathering) return;
    this.later(GATHER_MS);
  }

  private later(ms: number): void {
    this.gathering = true;
    this.timer(() => this.idle(() => void this.ask()), ms);
  }

  private async ask(): Promise<void> {
    this.gathering = false;
    if (this.pending.size === 0) return;
    // Calls ASK_GAP_MS apart, none while paused: what is pending waits.
    const wait = Math.max(this.lastAsk + ASK_GAP_MS, this.pausedUntil) - this.now();
    if (wait > 0) return this.later(wait);
    if (!(await this.allowed())) {
      this.pending.clear();
      return;
    }
    const part = [...this.pending].slice(0, LOOK_FIND_MAX);
    for (const n of part) {
      this.pending.delete(n);
      this.asking.add(n);
    }
    this.lastAsk = this.now();
    // The rest after the gap (more may join it meanwhile).
    if (this.pending.size > 0 && !this.gathering) this.later(ASK_GAP_MS);
    const res = await this.call('POST', '/api/look/find', { names: part }, 'omit');
    for (const n of part) this.asking.delete(n);
    const looks = res?.status === 200 ? ((await res.json().catch(() => null)) as { looks?: unknown } | null)?.looks : undefined;
    const now = this.now();
    if (res?.status === 429) this.pausedUntil = now + PAUSE_MS;
    if (!looks || typeof looks !== 'object') {
      for (const n of part) this.failed.set(n, now);
      return;
    }
    let changed = false;
    for (const n of part) {
      this.failed.delete(n);
      const got = Object.hasOwn(looks, n) ? rowOf((looks as Record<string, unknown>)[n]) : null;
      const before = this.cache.get(n)?.look ?? null;
      this.cache.set(n, { at: now, look: got });
      if (JSON.stringify(before) !== JSON.stringify(got)) changed = true;
    }
    this.trim();
    this.saveCache();
    if (changed) this.emit();
  }

  // --- Report and unshare ---

  /** Whether `name`'s report was refused this session (another device or account shares it). */
  refused(name: string | null | undefined): boolean {
    return !!name && this.refusedNames.get(`${this.o.space()}|${name.toLowerCase()}`) === true;
  }

  /** Reports your character (sent on idle time when it differs from what was sent). */
  report(r: SelfReport): void {
    if (!LOOK_NAME_PATTERN.test(r.name)) return;
    const space = this.o.space();
    const name = r.name.toLowerCase();
    const key = `${space}|${name}`;
    const next = { ...r, name };
    if (this.refusedNames.has(key)) return;
    // What was sent already, unless another report of the name is still to go (or on its way): this one, the newest, follows it.
    const other = this.want && this.want.space === space && this.want.r.name === name && JSON.stringify(this.want.r) !== JSON.stringify(next);
    if (!other && this.sent.get(key) === JSON.stringify(next)) return;
    this.want = { space, r: next };
    this.unshareWanted = null;
    // A report that is not an own image lets the row's copy go (the Worker's
    // rule): the image chosen again is sent again.
    if (!next.own) {
      this.imageSent.delete(name);
      if (this.imageWanted?.name === name) this.imageWanted = null;
    }
    this.kick();
  }

  /**
   * Stage 81 part E: the public copy of the own image `ref` for `name`, sent
   * after the report (which said `own`), logged in only, once per name,
   * image and session. `make` makes the picture when it is sent.
   */
  shareImage(name: string, ref: string, make: MakeCopy): void {
    if (this.o.space() !== 'account' || !LOOK_NAME_PATTERN.test(name) || !LOOK_IMAGE_REF_PATTERN.test(ref)) return;
    const n = name.toLowerCase();
    if (this.imageSent.get(n) === ref || this.imageWanted?.ref === ref && this.imageWanted.name === n) return;
    // Stage 81 part F: refused as blocked: not sent again (this session, nor on this device for BLOCK_MS).
    if (this.imageBlocked(n, ref)) {
      if (this.imageWanted?.name === n) this.imageWanted = null;
      return;
    }
    this.imageWanted = { name: n, ref, make };
    this.kick();
  }

  /** Stage 81 part E: the shelf image `ref` was removed: no row of the account shows its copy any more. */
  dropImage(ref: string): void {
    if (this.o.space() !== 'account' || !LOOK_IMAGE_REF_PATTERN.test(ref)) return;
    for (const [k, v] of [...this.imageSent]) if (v === ref) this.imageSent.delete(k);
    if (this.imageWanted?.ref === ref) this.imageWanted = null;
    this.dropWanted.add(ref);
    this.kick();
  }

  /** The switch turned off: the owner's rows go (and nothing is reported until `report` again). */
  unshare(): void {
    const space = this.o.space();
    this.want = null;
    // The rows' DELETE takes the copies too.
    this.imageWanted = null;
    this.imageSent.clear();
    for (const k of [...this.sent.keys()]) if (k.startsWith(`${space}|`)) this.sent.delete(k);
    // Without a key no row of the device can exist.
    if (space === 'device' && !this.storedKey()) return;
    this.unshareWanted = space;
    this.kick();
  }

  /**
   * The take-over at login (spec §9): the device's rows go just before the
   * login, so the account's report after it is not refused. Awaited by the
   * login flow (never the game's), at most TIMEOUT_MS; never rejects.
   */
  async releaseDevice(): Promise<void> {
    for (const k of [...this.sent.keys()]) if (k.startsWith('device|')) this.sent.delete(k);
    for (const k of [...this.refusedNames.keys()]) if (k.startsWith('device|')) this.refusedNames.delete(k);
    const key = this.storedKey();
    if (!key || !(await this.allowed())) return;
    await this.call('DELETE', '/api/look', { key }, 'omit');
  }

  private kick(): void {
    if (this.busy) return;
    this.busy = true;
    this.idle(() => void this.flush());
  }

  private async flush(): Promise<void> {
    try {
      if (!(await this.allowed())) {
        this.want = null;
        this.unshareWanted = null;
        this.imageWanted = null;
        this.dropWanted.clear();
        return;
      }
      while (this.unshareWanted || this.want || this.dropWanted.size || this.imageWanted) {
        if (this.unshareWanted) {
          const space = this.unshareWanted;
          const key = space === 'device' ? this.storedKey() : null;
          const res = space === 'account' ? await this.call('DELETE', '/api/u/look', undefined, 'same-origin') : key ? await this.call('DELETE', '/api/look', { key }, 'omit') : { status: 204 };
          if (this.unshareWanted !== space) continue;
          if (res && res.status === 204) this.unshareWanted = null;
          else return this.retryLater();
          continue;
        }
        if (!this.want) {
          if (!(await this.flushImages())) return this.retryLater();
          continue;
        }
        const w = this.want;
        const sig = JSON.stringify(w.r);
        const res =
          w.space === 'account' ? await this.call('PUT', '/api/u/look', w.r, 'same-origin') : await this.call('PUT', '/api/look', { key: this.key(), ...w.r }, 'omit');
        const key = `${w.space}|${w.r.name}`;
        if (res && res.status === 204) this.sent.set(key, sig);
        else if (res && res.status === 409) {
          const code = ((await res.json().catch(() => null)) as { error?: unknown } | null)?.error;
          this.refusedNames.set(key, code !== 'too_many_names');
          this.emit();
        } else {
          if (this.want === w) return this.retryLater();
          continue;
        }
        if (this.want === w) this.want = null;
      }
    } finally {
      this.busy = false;
    }
  }

  /**
   * One step of the images (after the report: a copy needs its row): a
   * removed shelf image's DELETE, else the wanted copy's PUT. False: it
   * failed, try again later.
   */
  private async flushImages(): Promise<boolean> {
    const ref = this.dropWanted.values().next().value;
    if (ref !== undefined) {
      const res = await this.call('DELETE', `/api/u/look/image?ref=${encodeURIComponent(ref)}`, undefined, 'same-origin');
      if (res && (res.status === 204 || res.status === 400)) {
        this.dropWanted.delete(ref);
        return true;
      }
      return false;
    }
    const w = this.imageWanted;
    if (!w) return true;
    let copy: Awaited<ReturnType<MakeCopy>> = null;
    try {
      copy = await w.make();
    } catch {
      copy = null;
    }
    if (this.imageWanted !== w) return true;
    if (!copy) {
      // It cannot be made here (no canvas encoder): others see the drawing.
      this.imageWanted = null;
      return true;
    }
    const res = await this.call('PUT', `/api/u/look/image?name=${encodeURIComponent(w.name)}&ref=${encodeURIComponent(w.ref)}`, copy.bytes, 'same-origin', copy.type);
    if (this.imageWanted !== w) return true;
    // Sent, or refused for good (not this owner's row, not a picture it takes): not again this session.
    if (res && (res.status === 200 || res.status === 409 || res.status === 400 || res.status === 413)) {
      this.imageSent.set(w.name, w.ref);
      this.imageWanted = null;
      return true;
    }
    // Stage 81 part F: blocked by the admin (another 403, a refused Origin, is tried again later).
    if (res && res.status === 403) {
      const code = ((await res.json().catch(() => null)) as { error?: unknown } | null)?.error;
      if (code === 'image_blocked' || code === 'images_blocked') {
        if (this.imageWanted === w) this.imageWanted = null;
        this.imageSent.set(w.name, w.ref);
        this.rememberBlock(code === 'images_blocked' ? 'owner' : 'image', w.name, w.ref);
        return true;
      }
    }
    return false;
  }

  /** One retry after RETRY_MS for what is still wanted; a newer change sends at once anyway. */
  private retryLater(): void {
    if (this.retrying) return;
    this.retrying = true;
    this.timer(() => {
      this.retrying = false;
      if (this.want || this.unshareWanted || this.imageWanted || this.dropWanted.size) this.kick();
    }, RETRY_MS);
  }

  // --- The network ---

  private async allowed(): Promise<boolean> {
    try {
      return (await this.o.enabled()) === true;
    } catch {
      return false;
    }
  }

  private storedKey(): string | null {
    try {
      const k = this.o.storage?.getItem(LOOK_KEY_STORAGE) ?? null;
      return k && LOOK_KEY_PATTERN.test(k) ? k : null;
    } catch {
      return null;
    }
  }

  /** The look key, made when first needed. */
  private key(): string {
    const have = this.storedKey();
    if (have) return have;
    const k = (this.o.uuid ?? (() => crypto.randomUUID()))();
    try {
      this.o.storage?.setItem(LOOK_KEY_STORAGE, k);
    } catch {
      // Not kept: a new key next session (the old rows expire).
    }
    return k;
  }

  /** A request; `type` sends `body` as those bytes instead of JSON. */
  private async call(method: string, url: string, body: unknown, credentials: RequestCredentials, type?: string): Promise<{ status: number; json(): Promise<unknown> } | null> {
    const f = this.o.fetch ?? (globalThis.fetch?.bind(globalThis) as FetchFn | undefined);
    if (!f) return null;
    try {
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
      const headers: Record<string, string> = { Accept: 'application/json', 'X-WC': '1' };
      if (body !== undefined) headers['Content-Type'] = type ?? 'application/json';
      const sent = body === undefined ? {} : { body: type ? (body as BodyInit) : JSON.stringify(body) };
      return await f(url, { method, credentials, cache: 'no-store', headers, ...sent, ...(signal ? { signal } : {}) });
    } catch {
      return null;
    }
  }

  // --- Listeners ---

  private emit(): void {
    for (const fn of [...this.listeners]) fn();
  }

  /** Told when an answer changed a name's row, or a report was refused. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
