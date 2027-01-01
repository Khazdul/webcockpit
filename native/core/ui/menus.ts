// The app's menus put together: the start page and its pages (and the bar).

import { lockedText } from '../../../src/cloud/space/flows';
import { ownerRow } from '../../../src/chrome/frames/start-menu-model';
import { CLIENT_COMMIT, CLIENT_VERSION } from '../../../src/core/build-info';
import type { ScriptLibrary } from '../../../src/scripts/library';
import type { SettingsStore } from '../../../src/settings/store';
import type { Cloud } from '../cloud';
import type { Cockpit } from '../cockpit';
import type { Transition } from '../../../src/gmcp/clock';
import type { MapFiles } from '../map-files';
import type { Player, ReelOptions } from '../player';
import type { Session } from '../../../src/runs/stitch';
import type { Runs } from '../runs';
import type { Rect } from './svg';
import { Characters, CharactersPage, type CharactersHost } from './characters-page';
import { Bar, type BarButton, type BarHost } from './bar';
import { type ExitHost, ExitPopup, PanesPopup, ProfilePopup, ScriptsPopup } from './bar-popups';
import { Chosen } from './chosen';
import { DiaryPage } from './diary-page';
import { HistoryPage } from './history-page';
import type { HistoryTab } from './history-tabs';
import { SpotlightViewer } from './spotlight-viewer';
import { SpotlightsPage } from './spotlights-page';
import { LK } from './lantern';
import { LayoutDialog } from './layout-dialog';
import { LookPicker, type LookPickerHost } from './look-picker';
import { AboutPage } from './about';
import { AccountPage, LoginPage } from './pages';
import { ProfileEditor, type ProfileEditorHost } from './profile-editor';
import { ProfilesPage } from './profiles-page';
import { RunLogPage, type RunLogHost } from './run-log-page';
import { ScriptEditor } from './script-editor';
import { ScriptsPage } from './scripts-page';
import { StatsPage } from './stats-page';
import { type ToolWire, Tools } from './tools';
import type { Profiles } from '../profiles';
import { startEpoch } from '../../../src/start/clock';
import type { ToSky } from '../sky';
import { Update } from '../update';
import { Scenery, StartMenu } from './start';
import type { PaneId } from '../../../src/layout/types';
import { DockPopup } from './dock-look';
import { GearPopup } from './gear-popups';
import { Popup } from './popup';
import { WeatherTest } from './weather-test';
import { openMarks } from '../weather-test/marks';
import type { Stage } from '../weather-test/run';
import { type EventLines, SettingsPopup } from './settings-popup';
import { Ui, type UiWire, type View } from './ui';
import type { RunEvent } from '../../../src/runs/events';
import { BLANK_LINES, type PlayedRun } from '../../../src/player/timeline';
import type { ViewerFont } from '../../../src/player/viewer';
import { SPOTLIGHT_PALETTE_TWEAK } from '../../../src/share/spotlights';
import type { PlayerInfo } from '../../../src/app/player-host';

export interface MenusHost {
  out(w: UiWire | ToolWire | ['ownModal', string] | ['quit'] | ['restart'] | ['closing', boolean] | ['fullscreen'] | ['browse', string]): void;
  cloud: Cloud;
  store: SettingsStore;
  cockpit: Cockpit;
  library: ScriptLibrary;
  sys(text: string): void;
  profile(): string;
  profiles(): Promise<string[]>;
  chooseProfile(name: string): Promise<void>;
  profileStore: Profiles;
  /** What an editor of a profile needs of the game. */
  editing: Pick<ProfileEditorHost, 'colors' | 'lint'> & {
    commit(name: string, build: (stored: string) => string, quiet: boolean): ReturnType<ProfileEditorHost['commit']>;
    isLive(name: string): boolean;
    onLive(fn: () => void): () => void;
    settle(): Promise<void>;
  };
  connected(): boolean;
  /** Whether a script runs; null: no game. */
  running(name: string): boolean | null;
  enter(): void;
  leave(): void;
  clock(): Transition | null;
  /** To the weather's thread. */
  sky(m: ToSky): void;
  /** The start page or the game view came. */
  viewed(): void;
  /** Makes a recorded run ready to play, in the game's place. */
  play(chain: PlayedRun[], events: RunEvent[], info: PlayerInfo, reel?: ReelOptions): { player: Player; host: Pick<RunLogHost, 'stage' | 'mark' | 'closed'> };
  /** What the recorder is doing. */
  capture(): string;
  events: EventLines;
  /** The switch for new versions of the app. */
  updates: EventLines;
  /** Where the input row's end is. */
  inputRow: BarHost['place'];
  runs: Runs;
  /** The account's records of its characters. */
  characters: CharactersHost['store'];
  /** What the look picker chooses in. */
  looks: Pick<LookPickerHost, 'game' | 'looks'>;
  files: MapFiles;
  /** A pane's own window in logical px. */
  ownView(pane: PaneId): View | null;
}

export class Menus {
  readonly ui: Ui;
  readonly scenery = new Scenery();
  readonly bar: Bar;
  readonly update: Update;
  /** The windows of their own. */
  readonly tools: Tools;
  private readonly editors = new Map<string, { page: ProfileEditor; id: string | null }>();
  private readonly writers = new Set<{ page: ScriptEditor; id: string | null }>();
  private placed = '';
  private readonly start: StartMenu;
  private readonly characters: Characters;
  private loaded = false;
  private atOnce = false;
  private begun = false;

  constructor(private readonly h: MenusHost) {
    this.ui = new Ui((w) => h.out(w));
    this.tools = new Tools((w) => h.out(w));
    this.characters = new Characters({
      store: h.characters,
      looks: h.looks.looks,
      account: () => h.cloud.name ?? '',
      seen: () => this.begun && !this.playing && h.cloud.name !== null,
      history: { counts: () => h.runs.counts(), open: (name) => this.history(name) },
      // (Logged in already: nothing to leave for.)
      look: ({ name, snap }) => {
        const subject = { name, race: snap.race ?? null, subrace: snap.subrace ?? null, sex: snap.sex ?? null, level: snap.level ?? null };
        this.ui.push(new LookPicker(this.ui, { ...h.looks, store: h.store, login: () => false }, { name, self: true, subject }));
      },
    }, () => this.ui.changed());
    this.scenery.live = {
      show: ({ w, h: high, dpr }) => h.sky({ t: 'start', w, h: high, dpr, epoch: startEpoch(), search: location.search }),
      hide: () => h.sky({ t: 'off' }),
    };
    this.update = new Update({
      playing: () => this.playing,
      atMenu: () => this.ui.top === this.start,
      refuse: () => this.refuse(),
      say: (text, bad) => this.start.flash(text, bad, bad ? 20_000 : 8000),
      browse: (a) => h.out(['browse', a]),
      restart: () => h.out(['restart']),
      changed: () => {
        this.bar.measure();
        this.ui.changed();
      },
      on: () => h.updates.get(),
    });
    this.start = new StartMenu({
      scenery: this.scenery,
      owner: () => this.owner(),
      profile: () => h.profile(),
      community: () => h.cloud.on,
      update: () => this.update.line(),
      shown: () => this.update.atMenu(),
      notice: () => h.cloud.locked && lockedText(h.cloud.locked),
      characters: () => (h.cloud.name === null ? null : (this.characters.items?.length ?? 0)),
      open: (what) => void this.open(what),
    }, this.ui);
    h.cloud.watch(() => this.ui.changed());
    this.bar = new Bar({
      store: h.store,
      shown: () => this.playing,
      place: h.inputRow,
      clock: h.clock,
      profile: h.profile,
      capture: h.capture,
      keep: (cells, notice) => h.cockpit.setBar(cells, notice),
      open: () => {
        const { top } = this.ui;
        const popup = top instanceof LayoutDialog ? top.under : top;
        const id = popup instanceof Popup ? popup.id : null;
        return id === 'dock' || id === 'gear' ? null : id;
      },
      press: (b) => void this.press(b),
      reconnect: () => void (h.connected() || h.enter()),
      update: () => this.update.tip(),
      updateWaits: () => this.update.waits,
      pressUpdate: () => this.update.press(),
    }, this.ui);
    this.ui.always(this.bar);
    this.bar.measure();
    h.files.changed = () => this.changed();
    h.store.subscribe(() => {
      this.ui.changed();
      this.own?.ui.changed();
    });
    h.library.subscribe(() => this.ui.changed());
    h.looks.looks.subscribe(() => this.ui.top instanceof LookPicker && this.ui.changed());
  }

  /** The start page, or straight into the game when the app has read what it has. */
  begin(enter: boolean): void {
    this.atOnce = enter;
    this.begun = true;
    if (!enter) this.ui.push(this.start);
    this.h.viewed();
  }

  /** The app has read what it has: a game can start. */
  ready(message: string | null): void {
    this.loaded = true;
    this.update.start();
    if (this.atOnce) {
      this.bar.clock();
      return this.h.enter();
    }
    if (message) this.start.flash(message);
    void this.characters.read();
    this.ui.changed();
  }

  /** In the game view: the start page is not there. */
  get playing(): boolean {
    return this.begun && !this.ui.has(this.start);
  }
  /** The mouse on the start page and all over it. */
  pointer(x: number, y: number): void {
    const { w, h } = this.ui.view;
    if (this.scenery.look && w && h) this.h.sky({ t: 'pointer', x: x / w, y: y / h });
  }
  /** The panes were laid out: the bar goes with them. */
  moved(): void {
    const at = JSON.stringify(this.h.inputRow());
    const { top } = this.ui;
    if (this.own) {
      const view = this.h.ownView(this.own.pane);
      if (!view || !(this.own.ui.top as GearPopup | undefined)?.stands) this.closeOwn();
      else if (JSON.stringify(view) !== JSON.stringify(this.own.ui.view)) this.own.ui.resize(view.w, view.h, view.dpr);
    }
    if (top instanceof GearPopup) {
      // It follows its pane, and goes with it.
      if (top.stands) this.ui.changed();
      else top.close();
    }
    if (at !== this.placed) this.ui.changed();
    this.placed = at;
  }

  /** Said on the start page too, when that is what the player sees. */
  say(text: string): void {
    if (this.ui.has(this.start)) this.start.flash(text, true, 20_000);
  }

  /** A button of the bar, or its command: the popup opens in the place of another, or closes. */
  async press(b: BarButton): Promise<void> {
    const { h, ui, bar } = this;
    if (b === 'fullscreen') return h.out(['fullscreen']);
    const open = ui.top instanceof Popup ? ui.top.id : null;
    const names = b === 'profile' && open !== b ? await h.profiles() : [];
    if (!this.playing) return;
    ui.clear();
    if (open === b) return;
    if (b === 'profile') ui.push(new ProfilePopup(ui, bar, h.store, names, h.profile, h.chooseProfile, (n) => (ui.clear(), this.editProfile(n))));
    else if (b === 'scripts') ui.push(new ScriptsPopup(ui, bar, h.store, () => h.library.list(), (n, on) => h.library.setEnabled(n, on), () => (ui.clear(), this.scripts())));
    else if (b === 'settings') ui.push(new SettingsPopup(ui, bar, h.store, h.files, h.events, this.update.able ? { get: h.updates.get, set: (on) => (h.updates.set(on), this.update.turned()) } : null));
    else if (b === 'panes') ui.push(new PanesPopup(ui, bar, h.store, h.cockpit));
    else {
      this.exit({
        exit: () => {
          h.leave();
          this.toStart();
        },
      });
    }
  }
  private exit(o: Pick<ExitHost, 'exit' | 'closing'>): void {
    const { runs, store } = this.h;
    this.ui.push(new ExitPopup(this.ui, this.bar, store, { rateable: () => runs.rateable, rating: () => runs.rating(), rate: (stars) => runs.rate(stars), ...o }));
  }
  /** The window is to close with a character in the game: Exit's stars first. (No answer: the window asks itself.) */
  askClose(): void {
    if (!this.playing) return;
    this.ui.clear();
    this.closeOwn();
    this.exit({ exit: () => this.h.out(['quit']), closing: (on) => this.h.out(['closing', on]) });
  }

  /** `#weather test`. */
  testWeather(stage: Stage): void {
    if (!this.playing) return;
    this.ui.clear();
    this.closeOwn();
    this.ui.push(new WeatherTest(this.ui, this.bar, this.h.store, stage, openMarks(Update.version() ?? 'own build')));
  }

  /** The Dock button of a docked pane, at `by` (logical px). */
  dockLook(by: Rect): void {
    this.ui.clear();
    this.ui.push(new DockPopup(this.ui, this.bar, this.h.store, by));
  }

  /** A session's Statistics, over the page that asks (History). */
  private openStats(session: Session): void {
    this.ui.push(new StatsPage(this.ui, { session, library: () => this.h.runs.library() }));
  }

  /** "Look for <Name>": the Character pane's portrait, a member's token in the Group pane. */
  openLook(who: { name: string; self: boolean }): void {
    const { h, ui } = this;
    if (!this.playing) return;
    const login = (): boolean => {
      if (h.connected()) return false;
      this.toStart();
      void this.open('owner');
      return true;
    };
    ui.clear();
    this.closeOwn();
    ui.push(new LookPicker(ui, { ...h.looks, store: h.store, login }, who));
  }

  /** The Gear of a pane. */
  gear(pane: PaneId): void {
    const { store, cockpit, files, looks } = this.h;
    const host = { store, cockpit, files, look: { name: looks.game.char.view().name, told: looks.looks.told, open: (name: string) => this.openLook({ name, self: true }) } };
    this.ui.clear();
    this.closeOwn();
    if (!cockpit.isOwn(pane)) return this.ui.push(new GearPopup(this.ui, this.bar, pane, host));
    const view = this.h.ownView(pane);
    if (!view) return;
    // In the pane's own window: what is pressed and typed there is the popup's while it is open.
    const ui = new Ui((w) => {
      if (w[0] === 'cursor') return this.h.out(w);
      if (!w[1]) this.own = null;
      this.h.out(['ownModal', w[1] ? pane : '']);
    }, '', `own/${pane}/`);
    ui.view = view;
    ui.push(new GearPopup(ui, null, pane, host));
    this.own = { pane, ui };
  }
  /** The popup in a pane's own window. */
  own: { pane: PaneId; ui: Ui } | null = null;
  private closeOwn(): void {
    this.own?.ui.clear();
    this.own?.ui.flush();
  }
  /** Of a popup's or a pane's: something it shows has changed. */
  changed(): void {
    this.ui.changed();
    this.own?.ui.changed();
  }
  flush(): void {
    this.ui.flush();
    this.own?.ui.flush();
  }

  /** Opens a profile's editor in a window of its own. */
  editProfile(name: string): void {
    void this.edit(name, null).catch((e: unknown) => this.h.sys(e instanceof Error ? e.message : String(e)));
  }
  /** The editor of a profile: over the start page's list, or in a window of its own beside the game. */
  private async edit(name: string, list: ProfilesPage | null): Promise<void> {
    const { h, tools } = this;
    const open = this.editors.get(name);
    if (open?.id) return tools.show(open.id, `Profile ${name}`, 0, 0, () => open.page);
    if (open) return;
    await h.editing.settle();
    const rec = await h.profileStore.get(name);
    if (!rec) throw new Error(`There is no profile "${name}".`);
    if (this.editors.has(name)) return;
    let id: string | null = null;
    if (!list) for (let n = 1; !id || tools.get(id); n++) id = n === 1 ? 'profile' : `profile-${n}`;
    const make = (ui: Ui): ProfileEditor => {
      const page = new ProfileEditor(ui, {
        name,
        text: rec.text,
        isLive: () => h.editing.isLive(name),
        connected: h.connected,
        load: async () => (await h.profileStore.get(name))?.text ?? rec.text,
        commit: (build, { quiet }) => h.editing.commit(name, build, quiet),
        subscribe: (fn) => h.profileStore.subscribe((n, t) => n === name && fn(t)),
        onLiveChange: h.editing.onLive,
        colors: h.editing.colors,
        lint: h.editing.lint,
        over: list ? { sheets: (v) => this.scenery.sheets(v, 'none') } : null,
        closed: (said, bad) => {
          this.editors.delete(name);
          if (said) list?.say(said, bad);
        },
      });
      this.editors.set(name, { page, id });
      return page;
    };
    if (list) this.ui.push(make(this.ui));
    else tools.show(id!, `Profile ${name}`, 1180, 760, make);
    this.editors.get(name)!.page.offer();
  }
  /** Opens the scripts, with their settings, in a window of their own. */
  scripts(): void {
    this.tools.show('scripts', 'Scripts', 1240, 780, (ui) => this.scriptsPage(ui, (n) => this.script(n, null)));
  }
  private scriptsPage(ui: Ui, edit: (name: string) => void): ScriptsPage {
    const { h } = this;
    return new ScriptsPage(ui, {
      library: h.library, running: h.running, stays: () => h.cloud.stays('script'), edit,
      over: ui === this.ui ? { sheets: (v) => this.scenery.sheets(v, 'none') } : null,
      busy: (n) => this.writer(n) !== undefined,
    });
  }
  private writer(name: string): { page: ScriptEditor; id: string | null } | undefined {
    return [...this.writers].find((w) => w.page.name === name);
  }
  /** The editor of a script: over the start page's list, or in a window of its own beside the game. */
  private script(name: string, list: ScriptsPage | null): void {
    const { h, tools } = this;
    const title = (n: string): string => `Script ${n}`;
    const open = this.writer(name);
    if (open?.id) return tools.show(open.id, title(name), 0, 0, () => open.page);
    if (open || !h.library.get(name)) return;
    let id: string | null = null;
    if (!list) for (let n = 1; !id || tools.get(id); n++) id = n === 1 ? 'script' : `script-${n}`;
    let page!: ScriptEditor;
    const make = (ui: Ui): ScriptEditor => {
      page = new ScriptEditor(ui, {
        name, library: h.library, running: h.running, playing: h.connected, stays: () => h.cloud.stays('script'),
        over: list ? { sheets: (v) => this.scenery.sheets(v, 'none') } : null,
        renamed: (_from, to) => {
          list?.look(to);
          if (id) tools.show(id, title(to), 0, 0, () => page);
        },
        edit: (n) => (list?.look(n), this.script(n, list)),
        closed: (said, bad) => {
          this.writers.delete(own);
          if (said) list?.say(said, bad);
        },
      });
      return page;
    };
    if (list) this.ui.push(make(this.ui));
    else tools.show(id!, title(name), 1180, 760, make);
    const own = { page, id };
    this.writers.add(own);
    page.offer();
  }

  /** Names of what is in an editor and not saved. */
  unsaved(): string[] {
    return [...[...this.editors].filter(([, e]) => e.page.unsaved()).map(([n]) => n), ...[...this.writers].filter((w) => w.page.unsaved()).map((w) => w.page.name)];
  }
  /** Why the app is not to start again now. */
  private refuse(): string | null {
    const [name] = this.unsaved();
    return name ? `The editor of ${name} has text that is not saved. Save it or close it first.` : null;
  }
  /** The app ends: text that is not saved is kept for the next time, and a character's notes are saved. */
  leaving(): Promise<void> {
    this.runLog?.leave();
    for (const e of [...this.editors.values(), ...this.writers]) e.page.leaving();
    return this.characters.leaving();
  }

  /** The run, or the reel of moments, that is played. */
  runLog: RunLogPage | SpotlightViewer | null = null;
  private tab(t: HistoryTab): void {
    const { ui, scenery, h } = this;
    if (t === 'sessions') return this.history();
    if (t === 'spotlights') return this.spotlights();
    ui.push(new DiaryPage(ui, scenery, { library: () => h.runs.library(), characters: this.told.diary, tab: (q) => this.tab(q) }));
  }
  private readonly told = { spotlights: new Chosen(), diary: new Chosen() };
  private spotlights(): void {
    const { ui, scenery, h } = this;
    // (Letters of a chosen size last as long as the page.)
    let font: ViewerFont = 'default';
    ui.push(new SpotlightsPage(ui, scenery, {
      library: () => h.runs.library(),
      filters: () => h.store.get().spotlights,
      characters: this.told.spotlights,
      setFilters: (f) => h.store.update({ spotlights: f }),
      tab: (t) => this.tab(t),
      play: (reel, start, theme, left) => {
        const { player, host } = h.play(reel.chain, [], { character: reel.spots[0]?.character ?? '' }, {
          edits: { windows: reel.spots.map((s) => ({ fromUs: s.fromUs, toUs: s.toUs })), blankLines: BLANK_LINES }, tweak: SPOTLIGHT_PALETTE_TWEAK, viewer: { font, theme },
        });
        this.runLog = new SpotlightViewer(ui, scenery, player, player.timeline, reel, start, this.played(host), (at) => {
          font = player.controls.font();
          left(at, player.controls.theme());
        });
        ui.push(this.runLog);
        h.viewed();
      },
    }));
  }
  /** What a player's page needs of the window. */
  private played(host: Pick<RunLogHost, 'stage' | 'mark' | 'closed'>): RunLogHost {
    const { h } = this;
    return {
      ...host,
      fullscreen: () => h.out(['fullscreen']),
      isFull: () => this.bar.full,
      closed: () => {
        this.runLog = null;
        host.closed();
        h.viewed();
      },
    };
  }
  /** History, at one character's sessions with a name. */
  private history(character?: string): void {
    const { ui, scenery, h } = this;
    ui.push(new HistoryPage(ui, scenery, {
      library: () => h.runs.library(),
      offline: () => h.cloud.state === 'offline',
      stats: (s) => this.openStats(s),
      tab: (t) => this.tab(t),
      share: h.cloud.name === null ? null : (s) => h.out(['browse', `${h.cloud.site}?share=${encodeURIComponent(s.id)}`]),
      play: async (s) => {
        const lib = await h.runs.library();
        const ids = s.runs.map((r) => r.runId);
        const chain = lib ? await lib.chainLog(ids) : [];
        if (!lib || chain.length === 0) throw new Error('The run log is not stored.');
        if (!chain.some((r) => r.text)) throw new Error('The run log is empty.');
        const { player, host } = h.play(chain, await lib.events(ids), { character: s.character, ...(s.level !== undefined ? { level: s.level } : {}) });
        this.runLog = new RunLogPage(ui, scenery, player, this.played(host));
        ui.push(this.runLog);
        h.viewed();
      },
    }, character));
  }

  /** Back to the start page (Exit in the bar). */
  toStart(): void {
    this.bar.hideTip();
    this.ui.clear();
    this.ui.push(this.start);
    void this.characters.read();
    this.h.viewed();
    this.h.cloud.atStart();
  }

  private owner(): ReturnType<typeof ownerRow> | null {
    const { cloud } = this.h;
    return cloud.on ? ownerRow({ name: cloud.name, sync: cloud.name ? cloud.state : null, locked: cloud.locked?.name ?? null }) : null;
  }

  private async open(what: string): Promise<void> {
    const { h, ui, scenery } = this;
    if (what === 'quit') return h.out(['quit']);
    if (what === 'update') return this.update.press();
    if (what === 'community') {
      h.out(['browse', `${h.cloud.site}?community`]);
      return this.start.flash('Community opens in the browser.', false, 4000);
    }
    if (what === 'about') return ui.push(new AboutPage(ui, scenery, `${Update.version() ? `version ${Update.version()}, ` : ''}core ${CLIENT_VERSION} (${CLIENT_COMMIT})`, (a) => h.out(['browse', a])));
    if (!this.loaded) return this.start.flash('One moment: the app is reading what it has.', false, 2000);
    if (what === 'enter') {
      ui.clear();
      scenery.hide();
      this.update.entered();
      this.bar.clock();
      h.viewed();
      return h.enter();
    }
    if (what === 'profile') {
      const page: ProfilesPage = new ProfilesPage(ui, scenery, {
        store: h.profileStore,
        chosen: h.profile,
        choose: h.chooseProfile,
        edit: (n) => this.edit(n, page),
        busy: (n) => this.editors.has(n),
        settle: h.editing.settle,
      });
      return ui.push(page);
    }
    if (what === 'history') return this.history();
    if (what === 'characters') return ui.push(new CharactersPage(ui, this.characters));
    if (what === 'scripts') {
      const page: ScriptsPage = this.scriptsPage(ui, (n) => this.script(n, page));
      return ui.push(page);
    }
    if (what === 'owner') {
      if (h.cloud.name === null) {
        const { locked } = h.cloud;
        const copy = locked && { ...locked, text: lockedText(locked), remove: () => h.cloud.removeLocked().then(() => this.start.flash(`The copy of ${locked.name} is removed from this device.`)) };
        return ui.push(new LoginPage(ui, scenery, locked?.name ?? '', (n, p) => h.cloud.signIn(n, p), copy));
      }
      const mark = { synced: LK.ok, syncing: LK.gold, offline: LK.dim, full: LK.soon, update: LK.soon };
      ui.push(new AccountPage(ui, scenery, {
        name: () => h.cloud.name ?? '',
        sync: () => ({ text: `${h.cloud.words[0]!.toUpperCase()}${h.cloud.words.slice(1)}.`, mark: mark[h.cloud.state ?? 'offline'] }),
        syncNow: () => h.cloud.sync(),
        web: () => h.out(['browse', h.cloud.site]),
        losses: () => h.cloud.losses(),
        refuse: () => this.refuse(),
        logout: () => h.cloud.signOut(),
      }));
    }
  }
}
