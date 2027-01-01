// The map file of the player's own (src/map/store.ts, src/chrome/
// mapper-model.ts): kept on this machine, never in an account. The window
// asks for the file, the map's thread checks it, so that neither the menus
// nor the game's text wait.

import { type MapFlash, currentMap, fmtBytes, fmtCount, fmtDate, importMapFile, useBundledMap } from '../../src/chrome/mapper-model';
import { type CurrentMap, MapStore } from '../../src/map/store';
import type { MapToolResponse, MapValidated } from '../../src/map/tools';

export class MapFiles {
  readonly store: MapStore;
  private cur: CurrentMap | null = null;
  note = { text: '', fail: false };
  /** Something it says has changed. */
  changed: () => void = () => {};
  private busy = false;
  private readonly checks = new Map<number, (r: MapToolResponse) => void>();

  /** `check` sends the bytes to the map's thread, which answers through `checked`; `ask` opens the window's file dialog. */
  constructor(openDb: () => Promise<IDBDatabase>, private readonly check: (n: number, bytes: ArrayBuffer) => void, private readonly ask: () => void) {
    this.store = new MapStore({ openDb, base: 'app:map/', validate: (b) => this.validate(b) });
    this.store.subscribe(() => void this.read());
    void this.read();
  }
  private async read(): Promise<void> {
    this.cur = await currentMap(this.store);
    this.changed();
  }
  private async validate(bytes: ArrayBuffer): Promise<MapValidated> {
    const n = this.checks.size + 1;
    const r = await new Promise<MapToolResponse>((done) => {
      this.checks.set(n, done);
      this.check(n, bytes);
    });
    this.checks.delete(n);
    if (!r.ok) throw new Error(r.message);
    if (r.t !== 'validate') throw new Error('no answer from the map');
    return r.info;
  }
  checked(n: number, r: MapToolResponse): void {
    this.checks.get(n)?.(r);
  }

  get imported(): boolean {
    return this.cur?.kind === 'imported';
  }
  /** What the current map is, in words (mapper-settings.tsx `mapFileLine`). */
  get line(): string {
    const m = this.cur;
    if (!m) return '…';
    if (m.kind === 'bundled') return `${m.name} (bundled)`;
    return [m.name, ...(m.rooms !== undefined ? [`${fmtCount(m.rooms)} rooms`] : []), fmtBytes(m.size), `imported ${fmtDate(m.date)}`].join(' · ');
  }

  private readonly flash: MapFlash = (text, kind) => {
    this.note = { text, fail: kind === 'fail' };
    this.changed();
  };
  private async run(f: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    await f().catch((e: unknown) => this.flash(e instanceof Error ? e.message : String(e), 'fail'));
    this.busy = false;
  }
  choose(): void {
    this.ask();
  }
  /** The file the player chose; none: `why`, or nothing when they changed their mind. */
  picked(name: string, bytes: ArrayBuffer, why: string): void {
    if (why) return this.flash(why, 'fail');
    if (name) void this.run(() => importMapFile(this.store, { name, arrayBuffer: async () => bytes } as File, this.flash));
  }
  bundled(): void {
    void this.run(() => useBundledMap(this.store, this.cur, this.flash));
  }
}
