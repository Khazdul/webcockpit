// Recorded runs in the app: `#runs` lists, saves and removes them, and the
// saved ones go to the account by the web client's own queue (`PageRuns`,
// src/cloud/space/runtime.ts). History (ui/history-page.ts) shows them all. An
// unsaved run goes after 14 days, as on the web.

import type { SessionEndReason } from '../../shared/cloud/api';
import type { LockManagerLike, Recorder } from '../../src/capture/recorder';
import { nowUs } from '../../src/core/types';
import type { RunBodyPort, RunCloudRow, RunRemote } from '../../src/cloud/runs/types';
import { fetchRunRemote } from '../../src/cloud/space/run-remote';
import { PageRuns } from '../../src/cloud/space/runtime';
import type { ItemCodec } from '../../src/cloud/sync/codec';
import type { SyncEngine } from '../../src/cloud/sync/engine';
import { noLock } from '../../src/cloud/sync/lock';
import { type LocalItems, RemoteError, type SyncRecords } from '../../src/cloud/sync/types';
import { RUN_BODY_DELETES } from '../../src/runs/store';
import { readMeta } from '../../src/cloud/space/local';
import { RunLibrary } from '../../src/runs/library';
import { type Session, runEndUs, runStartUs, stitchSessions } from '../../src/runs/stitch';

const SHOWN = 10;

export class Runs {
  private lib: Promise<RunLibrary | null> | null = null;
  /** What the numbers of `#runs` mean: the last list shown. */
  private listed: Session[] = [];
  /** The latest run of this program. */
  private latest: string | null = null;

  constructor(
    private readonly recorder: Recorder,
    private readonly locks: LockManagerLike,
    private readonly sys: (text: string) => void,
  ) {}

  library(): Promise<RunLibrary | null> {
    return (this.lib ??= this.recorder.getStore().then((s) => {
      // (Of the disk: what the runs' texts take.)
      const storage = { estimate: async () => ({ usage: (await s!.listRuns()).reduce((n, r) => n + r.bytes, 0), quota: 0 }) };
      return s ? new RunLibrary(s, { locks: this.locks, storage }) : null;
    }));
  }

  /** How many are here, as `#runs` counts them. */
  async evenings(): Promise<number> {
    const lib = await this.library();
    return lib ? stitchSessions(await lib.store.listRuns(), nowUs()).length : 0;
  }

  /**
   * At start: closes what a crash left open and drops what is too old. Before
   * that, what is not saved of an evening that is: nobody was there to do it
   * when the app ended (`ended`).
   */
  async sweep(): Promise<void> {
    const lib = await this.library();
    if (!lib) return;
    // (Not the one being played: that is done when it ends.)
    const all = (await lib.store.listRuns()).filter((r) => r.runId !== this.recorder.runId);
    for (const s of stitchSessions(all, nowUs())) await this.saveRest(lib, s).catch(() => {});
    await lib.sweep(nowUs());
  }

  /**
   * An evening the player has saved is saved whole, also what was played of it
   * after that. Gives the runs that were not saved yet; none when the evening
   * is not (one removed has no saved run left).
   */
  private async saveRest(lib: RunLibrary, s: Session): Promise<Session | null> {
    const runs = s.saved ? s.runs.filter((r) => !r.saved) : [];
    if (runs.length === 0) return null;
    const rest = { ...s, runs, startUs: runStartUs(runs[0]!), endUs: runEndUs(runs.at(-1)!) };
    await lib.save(rest);
    return rest;
  }

  noteRun(): void {
    this.latest = this.recorder.runId ?? this.latest;
  }

  /** The game that is played, or was: its run can be rated. */
  get rateable(): boolean {
    this.noteRun();
    return this.latest !== null;
  }
  /** A new game: the last one's run is not this one's. */
  newGame(): void {
    this.latest = this.recorder.runId;
  }
  private async chain(): Promise<Session | null> {
    this.noteRun();
    if (!this.latest) return null;
    await this.recorder.flush();
    return (await (await this.library())?.chainOf(this.latest, nowUs())) ?? null;
  }
  async rating(): Promise<number> {
    const s = await this.chain();
    return s?.saved ? (s.rating ?? 0) : 0;
  }
  /** Exit with stars (src/runs/live.ts `saveChain`): none saves nothing, and leaves what is saved as it is. */
  async rate(stars: number): Promise<void> {
    const [s, lib] = [await this.chain(), await this.library()];
    if (s && lib && (stars > 0 || s.saved)) await lib.save(s, stars || undefined);
  }

  private ending: Promise<void> = Promise.resolve();
  /** After the game, however it ended: what became of the evening. */
  ended(): Promise<void> {
    return (this.ending = this.end().catch(() => {}));
  }
  /** What `ended` had to do is done. */
  settled(): Promise<void> {
    return this.ending;
  }
  private async end(): Promise<void> {
    const { latest } = this;
    if (!latest) return;
    await this.recorder.idle();
    const lib = await this.library();
    const s = await lib?.chainOf(latest, nowUs());
    if (!lib || !s) return;
    const rest = await this.saveRest(lib, s);
    if (rest) this.sys(`Recorded: ${length(rest)} with ${s.character}, saved with the rest of the evening.`);
    if (!s.saved) this.sys(`Recorded: ${length(s)} with ${s.character}. #runs save keeps it; else it goes in ${s.expiresDays} days.`);
  }

  /** `#runs`, `#runs save|remove [number] [stars]`. */
  async command(args: string): Promise<void> {
    const { sys } = this;
    const lib = await this.library();
    if (!lib) return sys('The runs could not be read.');
    const [what = '', n, stars] = args.toLowerCase().split(/\s+/);
    if (!what) return this.list(lib);
    const usage = '#runs lists them. #runs save [number] [1-5 stars], #runs remove <number>.';
    if ((what !== 'save' && what !== 'remove') || (n !== undefined && !/^\d+$/.test(n)) || (stars !== undefined && !/^[1-5]$/.test(stars))) return sys(usage);
    if (what === 'remove' && n === undefined) return sys(usage);
    await this.recorder.flush();
    let s: Session | null | undefined;
    if (n === undefined) s = (this.latest && (await lib.chainOf(this.latest, nowUs()))) || (await lib.listSessions(nowUs()))[0];
    else if (this.listed.length === 0) return sys('#runs first: the number is its line there.');
    else s = this.listed[Number(n) - 1];
    if (!s) return sys('There is no such run.');
    if (what === 'save') {
      await lib.save(s, stars === undefined ? undefined : Number(stars));
      const now = s.runs.some((r) => r.runId === this.recorder.runId);
      sys(`Saved: ${line(s)}${now ? ' so far; the rest comes with it' : ''}.`);
    } else {
      // Not one that others have: that is for the web client, which asks first.
      if (s.saved) return sys('That one is saved: delete it in History, on the start page.');
      if (s.runs.some((r) => !r.sealed || r.runId === this.recorder.runId)) return sys('That one is still recorded.');
      await lib.remove(s);
      sys(`Removed: ${line(s)}.`);
    }
    this.listed = [];
  }

  private async list(lib: RunLibrary): Promise<void> {
    const id = this.recorder.runId;
    await this.recorder.flush();
    const live = id ? await lib.chainOf(id, nowUs()) : null;
    // The one being played first, with what it continues.
    const all = (await lib.listSessions(nowUs(), { remote: true })).filter((s) => !live || !s.runs.some((r) => live.runs.some((l) => l.runId === r.runId)));
    if (live) all.unshift(live);
    const rows = await lib.cloudRows();
    this.listed = all.slice(0, SHOWN);
    if (all.length === 0) return this.sys('No recorded runs yet.');
    this.listed.forEach((s, i) => this.sys(`${`${i + 1}`.padStart(2)}  ${line(s)}, ${s === live ? `being played now${s.saved ? ', saved when it ends' : ', not saved'}` : where(s, rows)}`));
    if (all.length > SHOWN) this.sys(`... and ${all.length - SHOWN} older.`);
  }

  /** How many runs each character has here and in the account (names in lower case). */
  async counts(): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    for (const s of (await (await this.library())?.listSessions(nowUs(), { remote: true })) ?? []) out.set(s.character.toLowerCase(), (out.get(s.character.toLowerCase()) ?? 0) + s.runs.length);
    return out;
  }

  /** The runs nobody else has: lost by logging out. */
  async onlyHere(): Promise<number> {
    const lib = await this.library();
    if (!lib) return 0;
    const rows = await lib.cloudRows();
    return (await lib.store.listRuns()).filter((r) => rows.get(r.runId)?.state !== 'up').length;
  }
}

const length = (s: Session): string => {
  const min = Math.max(1, Math.round((s.endUs - s.startUs) / 60e6));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};
const line = (s: Session): string => {
  const d = new Date(s.startUs / 1000);
  const two = (n: number): string => `${n}`.padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}  ${s.character}, ${length(s)}${s.rating ? ` ${'*'.repeat(s.rating)}` : ''}`;
};
const where = (s: Session, rows: ReadonlyMap<string, RunCloudRow>): string => {
  if (!s.saved) return `not saved, goes in ${s.expiresDays} days`;
  const st = s.runs.map((r) => rows.get(r.runId)?.state);
  if (st.every((x) => x === 'up')) return 'saved, here and in the account';
  if (st.every((x) => x === 'remote' || x === 'fetching')) return 'in the account';
  if (st.some((x) => x === 'full' || x === 'tooLarge')) return 'saved here; no room in the account';
  return 'saved here';
};

/** The upload queue of the saved runs. */
export function runUploads(o: {
  open: () => Promise<IDBDatabase>;
  local: LocalItems;
  records: SyncRecords;
  codec: ItemCodec;
  dataKey: CryptoKey;
  engine: SyncEngine;
  /** Before each write to the account (`backedUp`). */
  ready: () => Promise<void>;
  sync: () => void;
  lost: (reason: SessionEndReason | null) => void;
  blocked: () => boolean;
  /** Tests: the service, and the packing without a worker. */
  remote?: RunRemote;
  body?: RunBodyPort;
}): PageRuns {
  const remote = o.remote ?? fetchRunRemote();
  /** Uploaded by this program: the only bodies it takes away of itself. */
  const mine = new Set<string>();
  const no = (): never => {
    throw new RemoteError('refused');
  };
  return new PageRuns({
    ...o,
    remote: {
      get: remote.get,
      put: async (id, body) => {
        await o.ready();
        const r = await remote.put(id, body);
        mine.add(id);
        return r;
      },
      // Else those of the sessions the player deleted in History, and no other.
      // (Tidying up bodies without a run, which starts from the list, is the web client's.)
      remove: async (id) => {
        if (!mine.has(id)) {
          const asked = (await readMeta(o.open, [RUN_BODY_DELETES]))[RUN_BODY_DELETES] as Record<string, string> | undefined;
          if (!Object.values(asked ?? {}).includes(id)) return no();
        }
        // Not while the account still lists the run: its tombstone goes first.
        if ((await o.records.list()).some((r) => r.kind === 'run' && r.serverId === id && r.rev > 0 && r.hash !== null)) return no();
        await o.ready();
        return remote.remove(id);
      },
      list: async () => no(),
    },
    lock: noLock,
    requestSync: o.sync,
    sessionLost: o.lost,
    room: () => {
      const { usage, limits } = o.engine.status.get();
      return usage && limits ? { usage, limits } : null;
    },
  });
}
