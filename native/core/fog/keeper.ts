// The memory of where each character has been, for the fog of war: a file a
// character on this machine (`seen/<name>.json`), never in the account. The
// map's thread finds the rooms (fog.ts); this keeps them, and fills the memory
// from the runs recorded here: a little at a time, only while nothing
// happens in the game, each run once, and on where it was after a restart.

import type { Bus } from '../../../src/core/bus';
import { gmcpKey } from '../../../src/core/types';
import type { CaptureStore, RunMeta } from '../../../src/capture/store';
import { fromBase64Url, toBase64Url } from '../../../src/cloud/crypto/base64url';
import { idbRequest } from '../../../src/core/db';
import type { LabStore } from '../lab';
import type { FromFog, ToFog } from './fog';
import { ROW, movesIn } from './memory';

interface Book {
  name: string;
  rows: Uint8Array;
  /** The runs that have been read. */
  runs: Set<string>;
  /** Nothing before this counts (µs): the player had it forgotten then. */
  since: number;
  /** Rooms on the map there was last, and of them seen. */
  of: number;
  count: number;
}

export interface FogHost {
  bus: Bus;
  lab: LabStore;
  /** Files under the app's folder. */
  read(path: string): string | null;
  write(path: string, text: string): void;
  runs(): Promise<CaptureStore | null>;
  /** To the map's thread; nothing while it has not begun or shows a played run (`tell` when it is the game's). */
  say(m: ToFog): void;
  /** The thread has the game's map (else what is said is lost, or a played run's). */
  ready(): boolean;
  /** A character is in the game, or on its way in. */
  connected(): boolean;
  /** Asks for a hidden map when the fog needs one (views/map.ts `sync`). */
  begin(): void;
  /** Asks MUME for the rooms it knows (`known`). */
  ask(): void;
  /** What `line` says has changed. */
  changed(): void;
  now(): number;
}

/** Nothing has come from the game for so long: something may be done, ms. */
export const QUIET_MS = 4000;
/** Between two pieces of a run (256 KB at most, a millisecond or two of this thread). */
const STEP_MS = 40;
/** So long after something new it is written, when it is quiet. */
const SAVE_MS = 30_000;

const lower = (s: string): string => s.toLowerCase();
export const roomsText = (n: number): string => (n === 1 ? '1 room' : `${spaced(n)} rooms`);
const pathOf = (name: string): string => `seen/${encodeURIComponent(lower(name)).replace(/[^a-z0-9%_-]/gi, '_')}.json`;
const spaced = (n: number): string => `${n}`.replace(/\B(?=(\d{3})+$)/g, ' ');

/** The client's one, for the settings' rows (ui/fog-rows.ts). */
export const theFog: { it: FogKeeper | null } = { it: null };

export class FogKeeper {
  private book: Book | null = null;
  private dirty = false;
  private dirtyAt = 0;
  /** Everything is shown for the moment. */
  all = false;
  private heard = -Infinity;
  /** Runs still to read (undefined: not asked yet), and how many there were. */
  private left: RunMeta[] | undefined;
  private total = 0;
  private listing = false;
  /** The run being read, the numbers of its pieces, the one that is on its way. */
  private at: { run: RunMeta; seqs: number[]; first: boolean; n: number } | null = null;
  private asked = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly h: FogHost) {
    const heard = (): void => void (this.heard = h.now());
    h.bus.on('text.line', heard);
    h.bus.on('cmd.sent', heard);
    h.bus.on('gmcp', (m) => {
      const key = gmcpKey(m);
      if (key === 'char.name') {
        const name = (m.data as { name?: unknown } | undefined)?.name;
        if (typeof name !== 'string' || !name) return;
        this.who(name);
        if (this.on) h.ask();
      } else if (key === 'event.moved') {
        if (this.all) this.showAll(false);
      } else if (key.startsWith('room.known.')) this.known(key, m.data);
    });
    h.bus.on('conn.state', ({ state }) => {
      if (state === 'connecting') h.say({ t: 'fogWho', who: null, rows: new Uint8Array(0), fresh: false });
      if (state !== 'disconnected') return;
      this.save();
      // (The run that ended is closed in a moment.)
      setTimeout(() => ((this.left = undefined), this.soon()), 5000);
    });
    h.lab.subscribe((n, w) => {
      if (n.map.fog === w.map.fog && n.map.fogLook === w.map.fogLook) return;
      this.all = false;
      this.mode();
      if (n.map.fog && !w.map.fog) this.start();
      this.soon();
    });
  }

  private get on(): boolean {
    return this.h.lab.get().map.fog;
  }
  /** Whether a map is wanted that no pane shows. */
  wanted(): boolean {
    return this.on;
  }

  /** The app has begun, or the fog is put on: before anybody has logged in it is of the one who played last. */
  start(): void {
    if (!this.on) return;
    this.h.begin();
    if (this.book) return;
    void this.h.runs().then(async (s) => {
      const last = await s?.latestRun();
      if (last && !this.book && this.on) this.who(last.character);
    });
  }

  // ------------------------------------------------------------ the character

  private load(name: string): Book {
    let f: Partial<{ name: string; rows: string; runs: string[]; since: number; of: number; count: number }> = {};
    let rows: Uint8Array = new Uint8Array(0);
    try {
      f = (JSON.parse(this.h.read(pathOf(name)) ?? '{}') as typeof f) ?? {};
      if (typeof f.rows === 'string') rows = fromBase64Url(f.rows);
    } catch {
      // (A file that does not read: the runs fill it again.)
      f = {};
    }
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    return { name, rows: rows.subarray(0, rows.length - (rows.length % ROW)), runs: new Set(Array.isArray(f.runs) ? f.runs.filter((r) => typeof r === 'string') : []), since: num(f.since), of: num(f.of), count: num(f.count) };
  }
  private who(name: string): void {
    if (!this.book || lower(this.book.name) !== lower(name)) {
      this.save();
      this.book = this.load(name);
      this.left = undefined;
      this.at = null;
    }
    this.tell();
    this.h.changed();
  }
  private mode(): void {
    const { fog, fogLook } = this.h.lab.get().map;
    this.h.say({ t: 'fog', on: fog, look: fogLook, live: true, all: this.all });
  }
  /** The map's thread has begun, or is the game's again: all it needs to know. */
  tell(fresh = false): void {
    this.mode();
    if (this.book) this.h.say({ t: 'fogWho', who: this.book.name, rows: this.book.rows, fresh });
    // (What was on its way there is gone.)
    if (this.at) this.at = null;
    this.left = undefined;
    this.soon();
  }
  take(m: FromFog): void {
    const { book } = this;
    if (m.t === 'fogRead') {
      if (this.at?.n === m.n) this.read();
      return;
    }
    if (!book || m.who !== book.name) return;
    if (m.count !== book.count || m.of !== book.of) this.h.changed();
    [book.count, book.of] = [m.count, m.of];
    if (!m.rows.length) return;
    const all = new Uint8Array(book.rows.length + m.rows.length);
    all.set(book.rows);
    all.set(m.rows, book.rows.length);
    book.rows = all;
    this.touch();
  }

  // -------------------------------------------------------------- the player

  /** All of the map until the character goes on, or until it is asked back. */
  showAll(on: boolean): void {
    this.all = on;
    this.mode();
    this.h.changed();
  }
  /** Everywhere the character has been is unseen again; its recorded runs do not bring it back. */
  forget(): void {
    const { book } = this;
    if (!book) return;
    book.rows = new Uint8Array(0);
    book.count = 0;
    book.since = this.h.now() * 1000;
    this.touch();
    this.save();
    this.tell(true);
    this.h.changed();
  }
  get name(): string | null {
    return this.book?.name ?? null;
  }
  get count(): number {
    return this.book?.count ?? 0;
  }
  /** What the settings say under the switch. */
  get line(): string {
    const { book } = this;
    if (!this.on) return 'Rooms a character has not been in lie in fog';
    if (!book) return 'Begins when a character logs in';
    const share = book.of ? (100 * book.count) / book.of : 0;
    const part = share >= 10 || share === 0 ? Math.round(share) : share < 0.1 ? 'less than 0.1' : share.toFixed(1);
    const seen = `${book.name}: ${roomsText(book.count)}, ${part} % of the map.`;
    if (!this.left) return seen;
    return this.left.length || this.at ? `${seen} Reading old runs: ${this.total - this.left.length} of ${this.total}` : seen;
  }

  // ---------------------------------------------------------------- the file

  private touch(): void {
    if (!this.dirty) this.dirtyAt = this.h.now();
    this.dirty = true;
    this.soon();
  }
  /** At once: the game is over, the app ends. */
  save(): void {
    const { book } = this;
    if (!book || !this.dirty) return;
    this.dirty = false;
    this.h.write(pathOf(book.name), `${JSON.stringify({ name: book.name, since: book.since, of: book.of, count: book.count, runs: [...book.runs], rows: toBase64Url(book.rows) })}\n`);
  }

  // ---------------------------------------------------------- the recorded runs

  /** Nothing waits for this thread. */
  private get idle(): boolean {
    return !this.h.connected() || this.h.now() - this.heard >= QUIET_MS;
  }
  private get work(): boolean {
    return this.dirty || (this.on && this.h.ready() && !!this.book && (this.left === undefined || this.left.length > 0 || !!this.at));
  }
  private soon(ms = STEP_MS): void {
    if (this.timer !== null || !this.work) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.idle) return this.soon(1000);
      if (this.dirty && this.h.now() - this.dirtyAt >= SAVE_MS) this.save();
      if (this.on && this.h.ready() && this.book && !this.at) void this.next().catch(() => (this.left = []));
      // (A run being read goes on by its answers.)
      this.soon(1000);
    }, ms);
  }
  private async list(): Promise<void> {
    const { book } = this;
    if (this.listing || !book) return;
    this.listing = true;
    try {
      const store = await this.h.runs();
      const all = ((await store?.listRuns()) ?? []).filter((r) => r.sealed && lower(r.character) === lower(book.name));
      if (book !== this.book) return;
      // (Those that are gone need not be remembered.)
      const have = new Set(all.map((r) => r.runId));
      for (const id of book.runs) if (!have.has(id)) book.runs.delete(id);
      const old = all.filter((r) => !book.runs.has(r.runId));
      this.left = old.filter((r) => (r.endedUs ?? Infinity) >= book.since).reverse();
      for (const r of old) if (!this.left.includes(r)) book.runs.add(r.runId);
      this.total = this.left.length;
      this.h.changed();
    } finally {
      this.listing = false;
    }
  }
  /** Begins with the next run. */
  private async next(): Promise<void> {
    if (this.left === undefined) await this.list();
    const run = this.left?.[0];
    if (!run || this.at) return;
    const at = (this.at = { run, seqs: [] as number[], first: true, n: 0 });
    const store = await this.h.runs();
    const keys = store ? await idbRequest(store.db.transaction('runChunks', 'readonly').objectStore('runChunks').getAllKeys(IDBKeyRange.bound([run.runId, 0], [run.runId, Infinity]))) : [];
    at.seqs = (keys as [string, number][]).map((k) => k[1]);
    if (this.at === at) this.read();
  }
  /** The next piece of the run, when there is time for it. */
  private read(): void {
    const { at, book } = this;
    if (!at || !book) return;
    setTimeout(() => {
      if (this.at !== at) return;
      if (!this.idle) return void setTimeout(() => this.at === at && this.read(), 1000);
      const seq = at.seqs.shift();
      if (seq === undefined) {
        book.runs.add(at.run.runId);
        this.at = null;
        this.left?.shift();
        this.touch();
        this.h.changed();
        // (Far apart in time, and a long list: the file is not written for each.)
        return void this.next().catch(() => (this.left = []));
      }
      void this.piece(at, seq, book).catch(() => (this.at = null, (this.left = [])));
    }, STEP_MS);
  }
  private async piece(at: NonNullable<FogKeeper['at']>, seq: number, book: Book): Promise<void> {
    const store = await this.h.runs();
    const chunk = await idbRequest(store!.db.transaction('runChunks', 'readonly').objectStore('runChunks').get([at.run.runId, seq]));
    if (this.at !== at) return;
    const lines = movesIn((chunk as { text?: string } | undefined)?.text ?? '', book.since);
    at.n = ++this.asked;
    if (!this.h.ready()) return void (this.at = null);
    this.h.say({ t: 'fogRun', who: book.name, n: at.n, first: at.first, lines });
    at.first = false;
  }

  // ---------------------------------------------- what MUME itself remembers

  /**
   * GMCP Room.Known (mume.org/help/gmcp_room.known): the ids of rooms the
   * character knows of, been in or only seen in an exit, so they are shown
   * dimly. Asked for at login while the fog is on. Tried on a stand-in only.
   */
  private known(key: string, data: unknown): void {
    if (!this.on) return;
    if (key === 'room.known.updated') return this.h.ask();
    const ids = (Array.isArray(data) ? data : [data]).filter((v): v is number => typeof v === 'number' && v > 0);
    if (ids.length) this.h.say({ t: 'fogKnown', ids });
  }
}
