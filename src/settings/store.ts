// The settings store (ADR 0010 "Settings"): one live `Settings` object,
// persisted in IndexedDB, with every change pushed to subscribers.
//
// Usage:
//
//   const store = new SettingsStore({ safe: params.has('safe') });
//   applyTheme(store.get());           // first paint: localStorage mirror
//   await store.load();                // IndexedDB (never rejects)
//   store.subscribe((s) => applyTheme(s));
//   store.update({ appearance: { size: 16 } });
//   store.update((d) => { d.panes.ui.on = false; });
//   await store.reload();              // the sync wrote `main`: read it again
//   await store.reload({ force: true, record }); // … over a change not saved (a login's seed)
//
// - `get()` returns a frozen snapshot. Every change makes a new object, so
//   `next !== prev` means something changed; compare sub-objects by value.
// - Writes go to IndexedDB (`webcockpit` / `settings` / key `main`) at most
//   `debounceMs` after the first unsaved change (default 200 ms), and at
//   once on `pagehide`.
// - The appearance part is mirrored to localStorage (`webcockpit.appearance`)
//   synchronously on change, so the next page load paints with the right
//   font and colours before IndexedDB has answered (ADR 0006: a convenience).
// - Safe mode (`?safe`): the stored settings load, but the appearance is the
//   default, and nothing is written (IndexedDB or mirror) until the user
//   changes something. Then the whole object, with the default appearance
//   plus the change, is saved.
// - Without IndexedDB (private mode, blocked upgrade) the store works in
//   memory; `persistent` is false, and the player is told
//   (src/core/storage-trouble.ts).
// - Several windows (ADR 0224): a window writes only what it has changed
//   itself, over the record as it is stored by then. It goes on showing its
//   own settings; the others' changes are there at its next load.
// - A write that failed is told of and tried again: at the next change or
//   flush, and by itself after `RETRY_MS`, then at longer intervals.

import { NoSuchSpaceDb, STORE, idbDone, idbRequest, isDbSuperseded, openWebcockpitDb } from '../core/db';
import { spaceId } from '../core/space';
import { storageFailed, storageWorks } from '../core/storage-trouble';
import { noteStored } from '../core/store-events';
import { MAPSEARCH_PANE } from '../layout/types';
import { withMapSearch } from './keep-mapsearch';
import { mergeChanges } from './merge';
import { migrateAppearance, migrateSettings } from './migrate';
import { type AppearanceSettings, type Settings, type SettingsPatch, defaultSettings, phoneDefaultSettings } from './types';

/** localStorage key of the appearance mirror. */
export const MIRROR_KEY = 'webcockpit.appearance';
/** IndexedDB key of the settings record. */
export const SETTINGS_KEY = 'main';
/** After a failed write: the first try of its own; each one after waits twice as long, to `RETRY_MAX_MS`. */
export const RETRY_MS = 2000;
export const RETRY_MAX_MS = 60_000;

/**
 * What `reload()` did: `applied` (the stored record differed and the
 * subscribers were told), `same` (it matched what is shown, or there is
 * none), `local` (a local change was not saved yet: it was saved instead
 * and wins), `none` (no IndexedDB).
 */
export type SettingsReload = 'applied' | 'same' | 'local' | 'none';

export type SettingsListener = (next: Readonly<Settings>, prev: Readonly<Settings>) => void;

/**
 * A change: a deep partial merged into the settings (arrays replaced
 * whole), or a function that edits a mutable draft copy in place and may
 * also return a patch.
 */
export type SettingsUpdate = SettingsPatch | ((draft: Settings) => SettingsPatch | void);

export interface SettingsStoreOptions {
  /** IndexedDB factory; null = no persistence. Default: `globalThis.indexedDB`. */
  factory?: IDBFactory | null;
  /** Storage for the appearance mirror; null = none. Default: `globalThis.localStorage`. */
  storage?: Storage | null;
  /** Window for `pagehide`; null = none. Default: `globalThis.window`. */
  win?: Window | null;
  /** `?safe`: default appearance, nothing saved until a change. */
  safe?: boolean;
  /** A phone (ADR 0081): the defaults are `phoneDefaultSettings()`. */
  phone?: boolean;
  /**
   * A tablet (ADR 0140; it is a `phone` too): what it has STORED was made
   * by the desktop cockpit and is read as a desktop's, so nothing in it
   * changes (a record with no weather choice keeps the weather on, where a
   * phone's would turn it off, ADR 0092). The defaults of a tablet with
   * nothing stored are the phone's.
   */
  tablet?: boolean;
  /** Longest delay from a change to the IndexedDB write, ms (default 200). */
  debounceMs?: number;
}

/** The mirrored appearance, or null when there is none (or it is unreadable). */
export function readAppearanceMirror(storage: Storage | null | undefined): AppearanceSettings | null {
  try {
    const raw = storage?.getItem(MIRROR_KEY);
    return raw ? migrateAppearance(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keys a merge never writes: they would reach a prototype (a patch from parsed JSON may hold them as own keys). */
const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Merges `patch` into `target` in place (plain objects recursively, the rest replaced). */
export function mergeInto(target: Obj, patch: Obj): void {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || PROTO_KEYS.has(k)) continue;
    const cur = target[k];
    if (isObj(v) && isObj(cur)) mergeInto(cur, v);
    else target[k] = clone(v);
  }
}

function freeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    for (const v of Object.values(o)) freeze(v);
    Object.freeze(o);
  }
  return o;
}

export class SettingsStore {
  private current: Readonly<Settings>;
  private readonly listeners = new Set<SettingsListener>();
  private readonly factory: IDBFactory | null;
  /** The store is meant to keep things: no factory is then the browser's doing, not the caller's. */
  private readonly wanted: boolean;
  private readonly storage: Storage | null;
  private readonly win: Window | null;
  private readonly debounceMs: number;
  private readonly safe: boolean;
  private readonly phone: boolean;
  private readonly tablet: boolean;

  private db: IDBDatabase | null = null;
  private loadPromise: Promise<void> | null = null;
  private loaded = false;
  private freshInstall = false;
  /** Updates made before `load()` finished; replayed on top of the loaded data. */
  private early: SettingsUpdate[] = [];
  /** Nothing is written until the first change (safe mode). */
  private holdWrites: boolean;
  private dirty = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private warned = false;
  /** The record as it was last known to be in the database: read, written, or told of by another window; undefined: none. */
  private seen: unknown = undefined;
  /** The record that what is shown came from, or was written as: while it is there, nobody else has written. Null: none such. */
  private own: unknown = null;
  /** The writes that have not ended. */
  private underway = 0;
  private disposed = false;
  /** What this window showed when it last read or wrote: what differs from it now is this window's own change. */
  private base: Readonly<Settings>;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private retryMs = RETRY_MS;
  /** Tells the other windows that the record was written, so that each knows it when it is closed. */
  private tabs: BroadcastChannel | null = null;

  constructor(opts: SettingsStoreOptions = {}) {
    this.wanted = opts.factory === undefined;
    this.factory = opts.factory === undefined ? (globalThis.indexedDB ?? null) : opts.factory;
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.win = opts.win === undefined ? (globalThis.window ?? null) : opts.win;
    this.debounceMs = Math.min(250, Math.max(0, opts.debounceMs ?? 200));
    this.safe = opts.safe ?? false;
    this.phone = opts.phone ?? false;
    this.tablet = opts.tablet ?? false;
    this.holdWrites = this.safe;

    const s = this.defaults();
    if (!this.safe) {
      const mirror = readAppearanceMirror(this.storage);
      if (mirror) s.appearance = mirror;
    }
    this.current = freeze(s);
    this.base = this.current;
    this.win?.addEventListener('pagehide', this.onPageHide);
  }

  /** Opens a store and waits for it to load. */
  static async open(opts: SettingsStoreOptions = {}): Promise<SettingsStore> {
    const s = new SettingsStore(opts);
    await s.load();
    return s;
  }

  /** The current settings (frozen; never mutate). */
  get(): Readonly<Settings> {
    return this.current;
  }

  /** True once IndexedDB is open and writable. */
  get persistent(): boolean {
    return this.db !== null;
  }

  /**
   * True once loaded when IndexedDB works and holds no settings record
   * (and not in safe mode): this browser has never saved a setting, a new
   * user as far as the settings know (ADR 0078). Stays true for the page.
   */
  get fresh(): boolean {
    return this.freshInstall;
  }

  /** A fresh copy of this device's defaults (the phone's on a phone, ADR 0081). */
  defaults(): Settings {
    return this.phone ? phoneDefaultSettings() : defaultSettings();
  }

  private migrate(raw: unknown, phone: boolean): Settings {
    return migrateSettings(raw, { phone });
  }

  /** True in `?safe` mode. */
  get isSafe(): boolean {
    return this.safe;
  }

  /**
   * Loads the stored settings from IndexedDB (once; later calls return the
   * same promise). Never rejects: on failure the store stays in memory.
   * Subscribers are told if the loaded settings differ from the first guess.
   * Changes made before the load finished are replayed on top of it.
   */
  load(): Promise<void> {
    this.loadPromise ??= this.doLoad();
    return this.loadPromise;
  }

  private async doLoad(): Promise<void> {
    let stored: unknown;
    if (this.factory) {
      try {
        const db = await this.open();
        stored = await this.read(db);
        this.db = db;
        this.hearTabs();
      } catch (err) {
        this.warn('settings are not saved (IndexedDB unavailable)', err);
        storageFailed('settings', err);
      }
    } else if (this.wanted) storageFailed('settings', new Error('IndexedDB unavailable'));
    this.seen = stored;
    this.own = stored ?? null;
    this.freshInstall = this.db !== null && stored === undefined && !this.safe;
    const prev = this.current;
    let next: Settings;
    if (stored !== undefined) {
      next = this.fromStored(stored);
      // (In safe mode the default appearance is a change of this window's, saved with the first real one.)
      this.base = freeze(clone(next));
      if (this.safe) next.appearance = this.defaults().appearance;
    } else {
      next = clone(prev) as Settings;
    }
    this.loaded = true;
    const early = this.early;
    this.early = [];
    for (const u of early) next = this.applyUpdate(next, u);
    this.current = freeze(next);
    if (early.length > 0) this.changed(prev);
    else {
      if (!this.safe && stored !== undefined) this.writeMirror(prev.appearance, true);
      if (!same(prev, this.current)) this.emit(prev);
    }
  }

  private async open(): Promise<IDBDatabase> {
    const db = await openWebcockpitDb(this.factory!);
    db.addEventListener('close', () => {
      if (this.db === db) this.db = null;
    });
    return db;
  }

  private read(db: IDBDatabase): Promise<unknown> {
    return idbRequest(db.transaction(STORE.settings, 'readonly').objectStore(STORE.settings).get(SETTINGS_KEY) as IDBRequest<unknown>);
  }

  private fromStored(stored: unknown): Settings {
    return this.migrate(stored, this.phone && !this.tablet);
  }

  /** Another window wrote the record: it is read, so that `onPageHide` knows it, and not shown. */
  private hearTabs(): void {
    if (!this.win || this.tabs || typeof BroadcastChannel !== 'function') return;
    this.tabs = new BroadcastChannel(`webcockpit-settings@${spaceId()}`);
    this.tabs.onmessage = () => {
      const db = this.db;
      if (!db) return;
      try {
        // (The requests of one page come back in their order, so this is never older than a write of ours.)
        void this.read(db).then((v) => (this.seen = v), () => {});
      } catch {
        /* closed: the next write reads for itself */
      }
    };
  }

  /**
   * Reads `main` from IndexedDB again (the sync wrote it, ADR 0152),
   * migrates it as `load()` does and, when it differs from what is shown,
   * tells the subscribers as a change made here would, and rewrites the
   * appearance mirror. Nothing is written back to IndexedDB: the record is
   * already there, and a migrated one is saved at the next change.
   *
   * A local change not saved yet wins: it is flushed first, over the pulled
   * record (so the sync pushes it at its next scan, last writer), what came
   * out is shown, and the result is `local`. So is a change made while the
   * record is read. In safe mode, before the first change, the appearance
   * stays the default. Never rejects.
   *
   * `force` (a login's seed gave way to the account's settings, ADR 0152
   * "The first copy"): a change not saved yet is dropped instead, and when
   * `record` (what the sync wrote) is given and a write of ours landed
   * over it meanwhile, `record` is written back; it is what shows.
   */
  async reload(o: { force?: boolean; record?: unknown } = {}): Promise<SettingsReload> {
    await this.load();
    if (!this.db) return 'none';
    if (o.force) {
      if (this.timer !== null) clearTimeout(this.timer);
      this.timer = null;
      this.dirty = false;
    }
    let local = false;
    for (;;) {
      if (this.dirty) {
        local = true;
        await this.flush();
        // It could not be saved: what is shown stays, and is tried again.
        if (this.dirty) return 'local';
      }
      // A write in flight is ours: read after it.
      await this.writing;
      if (o.force && o.record !== undefined && !local) return this.takeRecord(o.record);
      let stored: unknown;
      try {
        const db = this.db;
        if (!db) return local ? 'local' : 'none';
        stored = await this.read(db);
      } catch (err) {
        this.warn('settings could not be read again', err);
        return local ? 'local' : 'none';
      }
      if (this.dirty) continue;
      this.seen = stored;
      const shown = stored === undefined ? 'same' : this.show(stored);
      return local ? 'local' : shown;
    }
  }

  /** Shows the record `stored`, which is in the database. */
  private show(stored: unknown): SettingsReload {
    const next = this.fromStored(stored);
    const base = freeze(clone(next));
    if (this.holdWrites) next.appearance = this.defaults().appearance;
    const prev = this.current;
    this.base = base;
    this.own = stored;
    if (same(prev, next)) return 'same';
    this.current = freeze(next);
    this.writeMirror(prev.appearance, true);
    this.emit(prev);
    return 'applied';
  }

  /** `reload({ force, record })`: `record` is stored (again, if a write of ours replaced it) and shown. */
  private async takeRecord(record: unknown): Promise<SettingsReload> {
    const db = this.db;
    if (!db) return 'none';
    try {
      const tx = db.transaction(STORE.settings, 'readwrite');
      const done = idbDone(tx);
      const os = tx.objectStore(STORE.settings);
      const r = os.get(SETTINGS_KEY);
      r.onsuccess = () => {
        if (!same(r.result, record)) os.put(record, SETTINGS_KEY);
      };
      await done;
      this.seen = record;
    } catch (err) {
      this.warn('settings could not be saved', err);
    }
    // A change made meanwhile is the player's, after the account's settings came: it wins.
    if (this.dirty) return this.reload();
    return this.show(record);
  }

  /** Applies a change. No-op when nothing actually changes. */
  update(u: SettingsUpdate): void {
    if (!this.loaded) this.early.push(u);
    const prev = this.current;
    const next = freeze(this.applyUpdate(clone(prev) as Settings, u));
    if (same(prev, next)) return;
    this.current = next;
    this.changed(prev);
  }

  private applyUpdate(draft: Settings, u: SettingsUpdate): Settings {
    if (typeof u === 'function') {
      const patch = u(draft);
      if (patch) mergeInto(draft as unknown as Obj, patch as Obj);
    } else {
      mergeInto(draft as unknown as Obj, u as Obj);
    }
    return this.migrate(draft, this.phone);
  }

  private changed(prev: Readonly<Settings>): void {
    this.holdWrites = false;
    this.writeMirror(prev.appearance, false);
    this.dirty = true;
    this.schedule();
    this.emit(prev);
  }

  /** Calls `fn(next, prev)` on every change; returns the unsubscribe function. */
  subscribe(fn: SettingsListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(prev: Readonly<Settings>): void {
    const next = this.current;
    for (const fn of [...this.listeners]) {
      try {
        fn(next, prev);
      } catch (err) {
        console.error('settings listener failed', err);
      }
    }
  }

  /** Resets everything to the defaults (Options could offer this). */
  reset(): void {
    const has = MAPSEARCH_PANE in this.current.panes;
    this.update(() => (has ? withMapSearch(this.defaults()) : this.defaults()));
  }

  // ---------------------------------------------------------------- saving

  private writeMirror(prevAppearance: AppearanceSettings, force: boolean): void {
    if (this.holdWrites || !this.storage) return;
    const a = this.current.appearance;
    if (!force && same(a, prevAppearance)) return;
    try {
      this.storage.setItem(MIRROR_KEY, JSON.stringify(a));
    } catch {
      /* quota or disabled storage: the mirror is only a convenience */
    }
  }

  private schedule(): void {
    if (this.timer !== null || this.holdWrites) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  /** Writes any unsaved change now. Resolves when the write committed (or failed). */
  flush(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.dirty || this.holdWrites) return this.writing;
    if (!this.loaded) {
      // Wait for the load so a change made during it is not overwritten.
      return this.load().then(() => this.flush());
    }
    if (!this.factory) return this.writing;
    if (this.retry !== null) clearTimeout(this.retry);
    this.retry = null;
    this.dirty = false;
    return (this.writing = this.save(this.current));
  }

  /**
   * Writes `view`, what this window shows, as its own changes over the
   * stored record. Never rejects. `now`: the page goes away, and nothing
   * that waits for an answer is sure to run, so it is written at once, over
   * the record as last seen (`hearTabs` keeps that up to date).
   */
  private async save(view: Readonly<Settings>, now = false): Promise<void> {
    this.underway++;
    /** Why this page ended the transaction itself. */
    let cause: unknown = null;
    try {
      let tx: IDBTransaction;
      try {
        if (!this.db) throw new Error('no database');
        tx = this.db.transaction(STORE.settings, 'readwrite');
      } catch {
        // Never opened, or closed by a newer tab or the browser: once more.
        this.db = null;
        this.db = await this.open();
        this.hearTabs();
        tx = this.db.transaction(STORE.settings, 'readwrite');
      }
      const done = idbDone(tx);
      const os = tx.objectStore(STORE.settings);
      let value = view;
      if (now) {
        value = this.over(this.seen, view);
        os.put(value, SETTINGS_KEY);
        tx.commit?.();
      } else {
        const r = os.get(SETTINGS_KEY);
        r.onsuccess = () => {
          try {
            value = this.over(r.result, view);
            os.put(value, SETTINGS_KEY);
          } catch (err) {
            cause = err;
            tx.abort();
          }
        };
      }
      await done;
      this.saved(view, value);
    } catch (e) {
      const err = cause ?? e;
      this.dirty = true;
      this.warn('settings could not be saved', err);
      storageFailed('settings', err);
      this.again(err);
    } finally {
      this.underway--;
    }
  }

  /** What is to be stored when `stored` is there now: `view`, or its changes over what somebody else wrote. */
  private over(stored: unknown, view: Readonly<Settings>): Readonly<Settings> {
    if (stored === undefined || (this.own !== null && same(stored, this.own))) return view;
    return this.migrate(mergeChanges<Settings>(this.base, view, this.fromStored(stored)), this.phone);
  }

  /** `value` is stored: `view` and the other windows' changes. */
  private saved(view: Readonly<Settings>, value: Readonly<Settings>): void {
    this.seen = value;
    this.own = same(view, value) ? value : null;
    this.base = view;
    if (this.current === view) this.dirty = false;
    if (this.retry !== null) clearTimeout(this.retry);
    this.retry = null;
    this.retryMs = RETRY_MS;
    storageWorks('settings');
    this.tabs?.postMessage('written');
    noteStored('settings');
  }

  /** A write failed: another one, later. */
  private again(err: unknown): void {
    // (Nothing more can be saved by this page, or there is no such account here any more.)
    if (this.disposed || this.retry !== null || isDbSuperseded() || err instanceof NoSuchSpaceDb) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.flush();
    }, this.retryMs);
    this.retryMs = Math.min(RETRY_MAX_MS, this.retryMs * 2);
  }

  private readonly onPageHide = (): void => {
    if (!this.loaded || !this.db || this.holdWrites || (!this.dirty && this.underway === 0)) {
      void this.flush();
      return;
    }
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.dirty = false;
    this.writing = this.save(this.current, true);
  };

  private warn(msg: string, err: unknown): void {
    if (this.warned) return;
    this.warned = true;
    console.warn(`WebCockpit: ${msg}:`, err);
  }

  /** Flushes, stops listening and closes the database. */
  async dispose(): Promise<void> {
    this.disposed = true;
    this.win?.removeEventListener('pagehide', this.onPageHide);
    await this.flush();
    if (this.retry !== null) clearTimeout(this.retry);
    this.retry = null;
    this.tabs?.close();
    this.tabs = null;
    this.listeners.clear();
    this.db?.close();
    this.db = null;
  }
}
