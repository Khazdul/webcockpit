// The account in the app: the web client's own login, item crypto and sync
// engine (src/cloud), with a small runtime in place of the page's
// (src/cloud/space/runtime.ts). Off unless the app was started with
// `--cloud <address>`.
//
// - An account's things live in a database of their own, as on the web
//   (src/core/space.ts); a change of space starts the app again.
// - Writing: only the kinds Rust allows (`may_write` in app/src/cloud.rs,
//   which stops any other at the door too); `writing` below keeps the rest.
// - Recorded runs: the saved ones go up (runs.ts), and the account's come
//   here by themselves (downloads.ts).
// - Settings are the app's own item (settings.ts). An account without one
//   gives the web's desktop's, once, at the first sync.

import { drafts, dropDrafts } from './drafts';
import type { OwnerSync } from '../../src/chrome/frames/start-menu-model';
import { APP_LABEL, type SyncKind } from '../../shared/cloud/api';
import { isPlaying, setPlaying } from '../../src/core/playing';
import { currentSpace } from '../../src/core/space';
import { noteSynced, onStored } from '../../src/core/store-events';
import { type ProfileStore, seedProfiles } from '../../src/profiles/store';
import type { ScriptLibrary } from '../../src/scripts/library';
import type { SettingsStore } from '../../src/settings/store';
import { createAccountApi } from '../../src/cloud/account/api';
import { type FlowErrorCode, createAccountFlows, defaultFlowDeps } from '../../src/cloud/account/flows';
import { createAccountStore } from '../../src/cloud/account/store';
import { onDoesNotFit } from '../../src/cloud/runs-view';
import type { PageRuns } from '../../src/cloud/space/runtime';
import { NativeSettings, nativeSettingsSpec } from './settings';
import { backup } from './backup';
import { Downloads } from './downloads';
import { type Runs, runUploads } from './runs';
import * as keys from '../../src/cloud/crypto';
import { enterAccount, leaveAccount, lockedNotice, onSyncControl, removeLocked, sessionLost, sessionLostLater } from '../../src/cloud/space/flows';
import type { LockedNotice } from '../../src/cloud/sync-view';
import { idbLocalItems, idbSyncRecords, readMeta, writeMeta } from '../../src/cloud/space/local';
import { applyWritten } from '../../src/cloud/space/notify';
import { fetchRemote } from '../../src/cloud/space/remote';
import { currentNameKey, spaceDb } from '../../src/cloud/space/spaces';
import { eventWords } from '../../src/cloud/space/words';
import { ItemCodec } from '../../src/cloud/sync/codec';
import { SyncEngine, yieldMacrotask } from '../../src/cloud/sync/engine';
import { ITEM_SPECS, SYNC_SPECS_WITH_RUNS, itemHashes } from '../../src/cloud/sync/items';
import { type LocalItem, type LocalItems, type Remote, RemoteError, type SettingsItem, type SyncRecords, type Unsynced } from '../../src/cloud/sync/types';

const KINDS: readonly SyncKind[] = ['profile', 'script', 'scriptData', 'comm', 'timers', 'run', 'settings', 'lookImage', 'looks', 'character', 'mapNotes'];
const AFTER_CHANGE = 5000;
const PERIOD = 5 * 60_000;
/** In the space's `syncMeta`, so it goes with the space. */
const SEEDED = 'nativeSettings';
const TRIES = 'native.logins';
/** After two refused logins the service wants a check only a browser can make. */
const REFUSED_MOST = 2;
const REFUSED_FOR = 15 * 60_000;

/**
 * The service, where only `kinds` are written, and nothing before `ready`
 * has gone through. An item of another kind is answered as by an account
 * with no room for it: the engine keeps it here, goes on with the rest
 * and tries again later (a thrown refusal would end its whole round).
 */
export const writing = (r: Remote, kinds: ReadonlySet<string>, ready: () => Promise<void>): Remote => ({
  changes: (since, limit) => r.changes(since, limit),
  put: async (kind, ...a) => (kinds.has(kind) ? (await ready(), r.put(kind, ...a)) : { status: 'full', error: 'storage_full' }),
  // (What a script has saved goes with the script: while its code stays here,
  // one renamed or deleted here is still in the account, with its settings.)
  remove: async (kind, ...a) => (kinds.has(kind) && (kind !== 'scriptData' || kinds.has('script')) ? (await ready(), r.remove(kind, ...a)) : { status: 'full', error: 'storage_full' }),
});

/** Whether the account itself had no room for one of `recs`: not `writing` above, for what this app does not write. */
export const noRoom = (recs: readonly { kind: string; key: string | null; state: string }[], ours: (kind: string, key: string | null) => boolean): boolean =>
  recs.some((r) => r.state === 'full' && ours(r.kind, r.key));

/**
 * `local`, whose own images, a megabyte or more, are read and hashed once,
 * one at a time: the engine keeps a body's hash while the body is the same
 * object, and a sync in play would else hold the game's text for some 10 ms.
 */
export function imagesKept(local: LocalItems): LocalItems {
  let images: LocalItem[] | null = null;
  let changes = 0;
  const changed = (): void => void (changes++, (images = null));
  onStored((kind) => kind === 'lookImage' && changed());
  return {
    async list(kind, o) {
      if (kind !== 'lookImage') return local.list(kind, o);
      if (images) return images;
      const at = changes;
      const list = await local.list(kind, o);
      for (const i of list) {
        await itemHashes(ITEM_SPECS.lookImage, i.body);
        await yieldMacrotask();
      }
      if (at === changes) images = list;
      return list;
    },
    async write(kind, batch) {
      await local.write(kind, batch);
      if (kind === 'lookImage') changed();
    },
  };
}

const and = (list: readonly string[]): string => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)!}`);
/** The kinds as a player knows them; with names, one and several. */
const NAMED: Partial<Record<SyncKind, [string, string]>> = { script: ['script', 'scripts'], profile: ['profile', 'profiles'], character: ['record of', 'records of'], timers: ['timers of', 'timers of'] };
const PLAIN: Partial<Record<SyncKind, string>> = { script: 'scripts', profile: 'profiles', settings: 'the settings', comm: "Comm's messages", timers: 'timers', looks: 'portraits', lookImage: 'pictures', character: "characters' records", mapNotes: 'map notes' };
/** What a script has saved is the script to the player. (Runs are counted for themselves.) */
const kindOf = (k: SyncKind): SyncKind => (k === 'scriptData' ? 'script' : k);

/** "the scripts loot and heal and the settings": what `list` is about. */
export function changedWords(list: readonly Pick<Unsynced, 'kind' | 'key' | 'name'>[]): string {
  const by = new Map<SyncKind, Set<string>>();
  for (const u of list) if (u.kind !== 'run') by.set(kindOf(u.kind), (by.get(kindOf(u.kind)) ?? new Set()).add(u.kind === 'scriptData' ? u.key : (u.name ?? u.key)));
  return and([...by].map(([kind, set]) => {
    const names = [...set];
    const word = NAMED[kind];
    if (!word) return PLAIN[kind] ?? kind;
    const said = names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
    return `the ${word[names.length === 1 ? 0 : 1]} ${and(said)}`;
  }));
}
/** What stays in the app when `list` does, and why; '' for nothing. */
export function staysWords(list: readonly Unsynced[]): string {
  const what = changedWords(list);
  const kinds = [...new Set(list.filter((u) => u.kind !== 'run').map((u) => PLAIN[kindOf(u.kind)] ?? u.kind))];
  return what && `Your changes to ${what} are only in this app: it does not send ${and(kinds)} to the account`;
}
/** What a log out throws away; '' for nothing. `drafts`: text in an editor, "script:loot". */
export function lostWords(list: readonly Unsynced[], drafts: readonly string[], runs: number): string {
  const what = changedWords(list);
  return and([
    ...(what ? [`your changes to ${what}`] : []),
    ...drafts.map((d) => `text not saved in the ${d.replace(':', ' ')}`),
    ...(runs ? [`${runs} recorded run${runs > 1 ? 's' : ''}`] : []),
  ]);
}

/** Said after a login: what the guest made is not gone; null when there is nothing. */
export function guestWords(profiles: number, scripts: number, evenings: number, notes = 0): string | null {
  const n = (k: number, one: string): string[] => (k ? [`${k} ${one}${k > 1 ? 's' : ''}`] : []);
  const what = [...n(profiles, 'profile'), ...n(scripts, 'script'), ...n(notes, 'map note'), ...n(evenings, 'recorded run')];
  // (Short: the start page has room for two lines.)
  return what.length ? `Kept from before the login: ${and(what)}. Back when you log out.` : null;
}

const WHY: Partial<Record<FlowErrorCode, string>> = {
  invalid_login: 'The name or the password is wrong.',
  turnstile_required: 'The service wants a check this app cannot make. Log in once on the web site, or wait 15 minutes.',
  offline: 'The service could not be reached.',
  timeout: 'The service did not answer.',
  disabled: 'The service takes no logins now.',
  bad_input: 'That is not an account name.',
  storage_failed: 'The keyring would not keep the login.',
  update_needed: 'This app is too old for the account.',
};

export interface CloudHost {
  profiles: ProfileStore;
  settings: SettingsStore;
  library(): ScriptLibrary;
  profile(): string;
  runs: Runs;
  /** So many notes of the player's own on rooms are here. */
  notes(): number;
  /** The account's settings came over this folder's. */
  pulled(record: unknown): void;
  /** The account has answered, its settings are here, and no game is played. */
  answered(): void;
  /** Before a login: what a guest told of their look goes. */
  releaseLooks(): Promise<void>;
  /** What was fetched of other players goes. */
  forgetLooks(): Promise<void>;
  character(): string | null;
  sys(text: string): void;
  mask(on: boolean): void;
}

/** What this app is called among the account's devices. The admin page counts the app by its first words. */
const deviceName = (): string => `${APP_LABEL} on ${host.system()}`;

export class Cloud {
  private readonly address = host.cloud();
  private readonly writes = new Set(host.cloudWrites());
  private readonly flows = createAccountFlows({
    ...defaultFlowDeps(),
    api: createAccountApi(),
    crypto: async () => keys,
    label: deviceName,
    beforeLogin: () => this.h.releaseLooks(),
    lost: (reason) => void sessionLost(reason),
  });
  private asking: string | null = null;
  private engine: SyncEngine | null = null;
  private codec: ItemCodec | null = null;
  private records: SyncRecords | null = null;
  private full = false;
  private own: NativeSettings | null = null;
  private uploads: PageRuns | null = null;
  private readonly downloads = new Downloads(async () => (await (await this.h.runs.library())?.cloudRows())?.values() ?? [], () => !isPlaying() && !this.paused);
  private readonly remote = writing(fetchRemote(), this.writes, () => this.backedUp());
  private timer: ReturnType<typeof setTimeout> | undefined;
  private paused = false;
  private last = 'not synced yet';

  constructor(private readonly h: CloudHost) {}

  playing(on: boolean): void {
    this.inGame = on;
    // A lost session starts the app again: not while the game's last text is there to read, or to reconnect from.
    if (on) setPlaying(true);
    else this.soon();
  }
  /** The start page is shown. */
  atStart(): void {
    setPlaying(false);
    void this.downloads.run();
    if (this.address) void sessionLostLater();
  }

  /** An account's first start here: nothing of it is in the app yet. */
  async fresh(): Promise<boolean> {
    const nameKey = currentNameKey();
    return !!this.address && !!nameKey && !(await readMeta(spaceDb(nameKey), [SEEDED]))[SEEDED];
  }

  /** Syncs from now on, when this is an account's space. */
  async start(): Promise<void> {
    const nameKey = currentNameKey();
    if (this.address && !nameKey) {
      this.kept = await lockedNotice().catch(() => null);
      this.watcher();
    }
    if (!this.address || !nameKey) return;
    const me = await createAccountStore().read().catch(() => undefined);
    if (me === undefined) return this.h.sys('The keyring could not be read: no sync.');
    if (!me || me.name.toLowerCase() !== nameKey) return sessionLost(null);
    this.spelt = me.name;
    this.watcher();
    const own = { dataKey: me.dataKey, idKey: me.idKey };
    const open = spaceDb(nameKey);
    const codec = (this.codec = new ItemCodec(own));
    this.own = new NativeSettings(open, async (record) => {
      this.h.pulled(record);
      await this.h.settings.reload({ force: true, record });
    }, await this.fresh());
    const local = this.own.over(imagesKept(idbLocalItems(open, {
        written: (kind, profiles) => {
          if (kind === 'looks' || kind === 'lookImage' || kind === 'character' || kind === 'mapNotes') noteSynced(kind);
          if (kind === 'profile' || kind === 'script' || kind === 'scriptData') void applyWritten({ profiles: this.h.profiles, scripts: this.h.library(), settings: this.h.settings }, { kind, ...(profiles ? { profiles } : {}) });
        },
      }, { type: 'desktop', runServerId: (id) => codec.serverId('run', id) })));
    const records = (this.records = idbSyncRecords(open, deviceName));
    const engine = (this.engine = new SyncEngine({
      local,
      records,
      remote: this.remote,
      keys: own,
      inUse: { keys: (kind) => this.inUse(kind) },
      events: {
        emit: (e) => {
          this.uploads?.engineEvent(e);
          // `writing` above said so, not the account.
          if (e.type === 'full' && !this.asked(e.kind, e.key)) return;
          const text = eventWords(e);
          if (text) this.h.sys(text);
        },
      },
      specs: SYNC_SPECS_WITH_RUNS.filter((s) => KINDS.includes(s.kind)).map((s) => (s.kind === 'settings' ? nativeSettingsSpec : s)),
    }));
    if (this.writes.has('run')) {
      this.uploads = runUploads({
        open, local, records, codec, engine,
        dataKey: me.dataKey,
        ready: () => this.backedUp(),
        sync: () => void setTimeout(() => void this.sync(), 300),
        lost: (reason) => void sessionLost(reason),
        blocked: () => this.paused,
      });
      onDoesNotFit(() => this.h.sys('A saved run does not fit in the account: it stays here.'));
    }
    engine.status.subscribe(() => this.watcher());
    onSyncControl({ stop: () => (this.paused = true), pause: () => (this.paused = true), resume: () => (this.paused = false) });
    onStored((kind) => {
      if (kind === 'runSealed') this.uploads?.kick();
    });
    onStored((kind) => (KINDS as readonly string[]).includes(kind) && (kind === 'profile' || kind === 'script' || kind === 'character' || (kind === 'looks' || kind === 'lookImage' || kind === 'mapNotes') && this.writes.has(kind) || !this.inGame) && this.soon());
    setInterval(() => void this.sync(), PERIOD);
    await this.sync();
    await this.uploads?.start();
    void this.downloads.run();
  }
  private inGame = false;
  private told = false;

  /** Today's copy of the account is on this machine; without it nothing is written. */
  private async backedUp(): Promise<void> {
    try {
      const dir = await backup(fetchRemote(), this.codec!, currentNameKey()!);
      if (dir) this.h.sys(`The account is copied to ${dir}, before today's first change to it.`);
    } catch (e) {
      const message = `no backup, so nothing is written: ${e instanceof Error ? e.message : String(e)}`;
      this.h.sys(`Sync: ${message}`);
      throw new RemoteError('refused', { message });
    }
  }

  private soon(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync(), AFTER_CHANGE);
  }

  /** What a game plays with is not changed under it. */
  private async inUse(kind: SyncKind): Promise<ReadonlySet<string>> {
    if (!this.inGame) return new Set();
    if (kind === 'profile') return new Set([(await this.h.profiles.get(this.h.profile()))?.id ?? '']);
    if (kind === 'scriptData') return new Set(this.h.library().enabledNames());
    if (kind === 'script') return new Set(this.h.library().backupRecords().scripts.filter((s) => s.enabled).map((s) => s.id));
    if (kind === 'timers') return new Set([this.h.character() ?? '']);
    if (kind === 'settings') return new Set([nativeSettingsSpec.key({} as never)]);
    return new Set();
  }

  /** The app closes: what waits for the account goes now, not at the next start. */
  async leave(): Promise<void> {
    clearTimeout(this.timer);
    this.inGame = false;
    if (!this.engine || this.paused) return;
    if ((await this.engine.unsynced()).some((u) => this.writes.has(u.kind))) await this.sync();
  }

  async sync(): Promise<void> {
    if (!this.engine || this.paused) return;
    // (In a game its settings are not taken: what is here may be old.)
    const played = this.inGame;
    try {
      const r = await this.engine.sync();
      if (r.type === 'session_ended') {
        if (isPlaying() && !this.told) this.h.sys('The account is logged out from elsewhere. The app starts again without it when you go to the start page.');
        this.told = true;
        return sessionLost(r.reason);
      }
      await this.uploads?.afterSync(r, this.engine.status.get());
      void this.downloads.run();
      this.full = noRoom(await this.records!.list(), (kind, key) => this.asked(kind, key));
      this.watcher();
      const { waiting } = this.engine.status.get();
      if (r.type === 'synced') {
        const stays = staysWords((await this.engine.unsynced()).filter((u) => !this.asked(u.kind, u.key)));
        const how = this.writes.size ? 'synced' : 'read';
        this.last = `${how} ${new Date().toTimeString().slice(0, 5)}${stays && `. ${stays}`}`;
        await this.seedSettings();
        if (!played && !this.inGame) this.h.answered();
      } else this.last = `not synced (${r.type}); ${waiting} waiting`;
    } catch (e) {
      this.last = `not synced: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  /** Once per folder, in an account without the app's own: the web's desktop settings, read and laid here. */
  private async seedSettings(): Promise<void> {
    const open = spaceDb(currentNameKey()!);
    if ((await readMeta(open, [SEEDED]))[SEEDED]) return;
    const spec = ITEM_SPECS.settings;
    for (let since = 0; !this.own!.taken; ) {
      const page = await this.remote.changes(since);
      for (const i of page.items) {
        if (i.kind !== 'settings' || i.deleted || !i.blob) continue;
        const d = await this.codec!.open(spec, i.id, i.blob);
        const item = d.ok ? (d.body as unknown as SettingsItem) : null;
        if (item?.type !== 'desktop') continue;
        await this.h.settings.reload({ force: true, record: item.record });
        this.h.sys('The settings are copied from the web client, this once.');
      }
      if (!page.more) break;
      since = page.cursor;
    }
    await writeMeta(open, { [SEEDED]: true });
    this.own!.untouched = false;
    this.soon();
  }

  // --------------------------------------------------------------- commands

  private refused(): { n: number; at: number } {
    const t = JSON.parse(localStorage.getItem(TRIES) ?? 'null') as { n: number; at: number } | null;
    return t && Date.now() - t.at < REFUSED_FOR ? t : { n: 0, at: 0 };
  }

  /** `#login <name>`: the next line is the password. */
  login(name: string): void {
    const { sys } = this.h;
    if (!this.address) return sys('This start of the app has no account service.');
    if (currentSpace().kind === 'account') return sys(`Logged in as ${currentNameKey()}. #logout first.`);
    if (!name) return sys('#login <account name>. Accounts are made on the web site.');
    if (this.inGame) return sys('Leave the game first: the app starts again when you log in.');
    if (this.refused().n >= REFUSED_MOST) return sys('Two logins were refused. Log in once on the web site, or wait 15 minutes.');
    this.asking = name;
    this.h.mask(true);
    sys(`Password for ${name} (not shown; an empty line cancels):`);
  }

  /**
   * A typed line, before anything else sees it: the answer to a password
   * asked for, or an account command. True when it was one: it must never
   * go on to the game (a command the rules do not know does).
   */
  line(text: string): boolean {
    const [, command, args = ''] = /^\s*#(login|logout|sync)\b\s*(.*?)\s*$/i.exec(text) ?? [];
    if (command && this.asking === null) {
      if (command.toLowerCase() === 'login') this.login(args);
      else if (command.toLowerCase() === 'logout') void this.logout(args === 'yes');
      else void this.status();
      return true;
    }
    const name = this.asking;
    if (name === null) return false;
    this.asking = null;
    this.h.mask(false);
    if (text === '') this.h.sys('No login.');
    else void this.enter(name, text);
    return true;
  }

  private async enter(name: string, password: string): Promise<void> {
    this.h.sys('Logging in...');
    const why = await this.signIn(name, password);
    if (why !== null) this.h.sys(`Not logged in. ${why}`);
  }

  /** The name as the service spells it, once the keyring is read. */
  private spelt: string | null = null;
  /** The account logged in here, or null. */
  get name(): string | null {
    return currentSpace().kind === 'account' ? (this.spelt ?? currentNameKey()) : null;
  }
  /** The web client's address: what the app has no page for is there. */
  get site(): string {
    return `${this.address}/`;
  }
  get on(): boolean {
    return !!this.address;
  }
  private kept: LockedNotice | null = null;
  /** A copy of an account that ended here with changes it did not get: kept until its login. */
  get locked(): LockedNotice | null {
    return this.name === null ? this.kept : null;
  }
  async removeLocked(): Promise<void> {
    if (this.kept) await removeLocked(this.kept.nameKey);
    this.kept = await lockedNotice().catch(() => null);
    this.watcher();
  }
  /** One is logged in, and what is changed of `kind` is not written to the account. */
  stays(kind: SyncKind): boolean {
    return this.name !== null && !this.writes.has(kind);
  }
  /** What the sync did last, in words, and its state for the start page's row. */
  get words(): string {
    return this.last;
  }
  get state(): OwnerSync | null {
    const state = this.engine?.status.get().state ?? null;
    return state === 'full' && !this.full ? 'synced' : state;
  }
  /** Whether the account was asked about this one, or `writing` answered for it. */
  private asked(kind: string, key: string | null): boolean {
    return this.writes.has(kind) && !(kind === 'scriptData' && this.stays('script') && !(key && this.h.library().get(key)));
  }
  watch(fn: () => void): void {
    this.watcher = fn;
  }
  private watcher = (): void => {};

  /** null when it went through (the app starts again), else why not. */
  async signIn(name: string, password: string): Promise<string | null> {
    if (this.refused().n >= REFUSED_MOST) return 'Two logins were refused. Log in once on the web site, or wait 15 minutes.';
    const r = await this.flows.startLogin(name, password).submit();
    if (r.ok) {
      localStorage.removeItem(TRIES);
      return (await enterAccount(r.value.name, (await this.guests().catch(() => null)) ?? undefined)) ? null : 'The login could not be kept.';
    }
    if (r.code === 'invalid_login') localStorage.setItem(TRIES, JSON.stringify({ n: this.refused().n + 1, at: Date.now() }));
    return WHY[r.code] ?? r.code;
  }

  /** What the guest has made: not the profiles the app came with, nor the library's scripts. */
  private async guests(): Promise<string | null> {
    if (currentSpace().kind !== 'device') return null;
    const seeds = new Map(seedProfiles().map((p) => [p.name, p.text]));
    const profiles = (await this.h.profiles.list()).filter((p) => seeds.get(p.name) !== p.text).length;
    const scripts = this.h.library().list().filter((s) => !s.bundled).length;
    return guestWords(profiles, scripts, await this.h.runs.evenings(), this.h.notes());
  }

  async logout(force: boolean): Promise<void> {
    const { sys } = this.h;
    if (currentSpace().kind !== 'account') return sys('Not logged in.');
    if (this.inGame) return sys('Leave the game first: the app starts again when you log out.');
    await this.sync();
    if (!force) {
      const lost = await this.losses();
      if (lost) return sys(`Only this app has ${lost}. #logout yes throws that away.`);
    }
    const why = await this.signOut();
    if (why !== null) sys(`Not logged out. ${why}`);
  }
  /** What only this app has, lost by logging out, in words; '' for nothing. */
  async losses(): Promise<string> {
    return lostWords((await this.engine?.unsynced()) ?? [], drafts(), await this.h.runs.onlyHere());
  }
  /** null when it went through (the app starts again), else why not. */
  async signOut(): Promise<string | null> {
    this.paused = true;
    const r = await this.flows.logout();
    if (r.ok) {
      await this.h.forgetLooks().catch(() => {});
      dropDrafts();
      await leaveAccount('Logged out.');
      return null;
    }
    this.paused = false;
    return WHY[r.code] ?? r.code;
  }

  async status(): Promise<void> {
    if (!this.address) return this.h.sys('This start of the app has no account service.');
    if (currentSpace().kind !== 'account') return this.h.sys('Not logged in. #login <account name>.');
    await this.sync();
    this.h.sys(`${this.name} at ${this.address}: ${this.last}.`);
  }
}
