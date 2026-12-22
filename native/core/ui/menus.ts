// The app's menus put together: the start page and its pages (and the bar).

import { ownerRow } from '../../../src/chrome/frames/start-menu-model';
import { CLIENT_COMMIT, CLIENT_VERSION } from '../../../src/core/build-info';
import type { ScriptLibrary } from '../../../src/scripts/library';
import type { SettingsStore } from '../../../src/settings/store';
import type { Cloud } from '../cloud';
import type { Cockpit } from '../cockpit';
import type { Transition } from '../../../src/gmcp/clock';
import type { MapFiles } from '../map-files';
import type { Runs } from '../runs';
import type { Rect } from './svg';
import { Bar, type BarButton, type BarHost } from './bar';
import { ExitPopup, PanesPopup, ProfilePopup, ScriptsPopup } from './bar-popups';
import { LK } from './lantern';
import { LayoutDialog } from './layout-dialog';
import { AboutPage, AccountPage, LoginPage, ProfilePage, ScriptsPage } from './pages';
import { Scenery, StartMenu } from './start';
import type { PaneId } from '../../../src/layout/types';
import { DockPopup } from './dock-look';
import { GearPopup } from './gear-popups';
import { Popup } from './popup';
import { SettingsPopup } from './settings-popup';
import { Ui, type View } from './ui';

export interface MenusHost {
  out(w: ['modal', boolean] | ['ownModal', string] | ['cursor', string] | ['quit'] | ['fullscreen']): void;
  cloud: Cloud;
  store: SettingsStore;
  cockpit: Cockpit;
  library: ScriptLibrary;
  sys(text: string): void;
  profile(): string;
  profiles(): Promise<string[]>;
  chooseProfile(name: string): Promise<void>;
  connected(): boolean;
  enter(): void;
  leave(): void;
  clock(): Transition | null;
  /** What the recorder is doing. */
  capture(): string;
  /** Where the input row's end is. */
  inputRow: BarHost['place'];
  runs: Runs;
  files: MapFiles;
  /** A pane's own window in logical px. */
  ownView(pane: PaneId): View | null;
}

export class Menus {
  readonly ui: Ui;
  readonly scenery = new Scenery();
  readonly bar: Bar;
  private placed = '';
  private readonly start: StartMenu;
  private loaded = false;
  private atOnce = false;
  private begun = false;

  constructor(private readonly h: MenusHost) {
    this.ui = new Ui((w) => h.out(w));
    this.start = new StartMenu({
      scenery: this.scenery,
      owner: () => this.owner(),
      profile: () => h.profile(),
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
    }, this.ui);
    this.ui.always(this.bar);
    this.bar.measure();
    h.files.changed = () => this.changed();
    h.store.subscribe(() => {
      this.ui.changed();
      this.own?.ui.changed();
    });
    h.library.subscribe(() => this.ui.changed());
  }

  /** The start page, or straight into the game when the app has read what it has. */
  begin(enter: boolean): void {
    this.atOnce = enter;
    this.begun = true;
    if (!enter) this.ui.push(this.start);
  }

  /** The app has read what it has: a game can start. */
  ready(message: string | null): void {
    this.loaded = true;
    if (this.atOnce) {
      this.bar.clock();
      return this.h.enter();
    }
    if (message) this.start.flash(message);
    this.ui.changed();
  }

  /** In the game view: the start page is not there. */
  private get playing(): boolean {
    return this.begun && !this.ui.has(this.start);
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

  /** A button of the bar: its popup opens in the place of another, or closes. */
  private async press(b: BarButton): Promise<void> {
    const { h, ui, bar } = this;
    if (b === 'fullscreen') return h.out(['fullscreen']);
    const open = ui.top instanceof Popup ? ui.top.id : null;
    const names = b === 'profile' && open !== b ? await h.profiles() : [];
    if (!this.playing) return;
    ui.clear();
    if (open === b) return;
    if (b === 'profile') ui.push(new ProfilePopup(ui, bar, h.store, names, h.profile, h.chooseProfile));
    else if (b === 'scripts') ui.push(new ScriptsPopup(ui, bar, h.store, () => h.library.list(), (n, on) => h.library.setEnabled(n, on)));
    else if (b === 'settings') ui.push(new SettingsPopup(ui, bar, h.store, h.cockpit, h.files));
    else if (b === 'panes') ui.push(new PanesPopup(ui, bar, h.store, h.cockpit));
    else {
      ui.push(new ExitPopup(ui, bar, h.store, {
        rateable: () => h.runs.rateable,
        rating: () => h.runs.rating(),
        rate: (stars) => h.runs.rate(stars),
        exit: () => {
          h.leave();
          this.toStart();
        },
      }));
    }
  }

  /** The Dock button of a docked pane, at `by` (logical px). */
  dockLook(by: Rect): void {
    this.ui.clear();
    this.ui.push(new DockPopup(this.ui, this.bar, this.h.store, by));
  }

  /** The Gear of a pane. */
  gear(pane: PaneId): void {
    const { store, cockpit, files, cloud } = this.h;
    const host = { store, cockpit, files, shared: cloud.on };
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
    }, `own/${pane}/`);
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

  /** Back to the start page (Exit in the bar). */
  toStart(): void {
    this.bar.hideTip();
    this.ui.clear();
    this.ui.push(this.start);
  }

  private owner(): ReturnType<typeof ownerRow> | null {
    const { cloud } = this.h;
    return cloud.on ? ownerRow({ name: cloud.name, sync: cloud.name ? cloud.state : null }) : null;
  }

  private async open(what: string): Promise<void> {
    const { h, ui, scenery } = this;
    if (what === 'quit') return h.out(['quit']);
    if (what === 'about') return ui.push(new AboutPage(ui, scenery, `core ${CLIENT_VERSION} (${CLIENT_COMMIT})`));
    if (!this.loaded) return this.start.flash('One moment: the app is reading what it has.', false, 2000);
    if (what === 'enter') {
      ui.clear();
      scenery.hide();
      this.bar.clock();
      return h.enter();
    }
    if (what === 'profile') {
      const names = await h.profiles();
      return ui.push(new ProfilePage(ui, scenery, names, h.profile, (n) => void h.chooseProfile(n)));
    }
    if (what === 'scripts') return ui.push(new ScriptsPage(ui, scenery, () => h.library.list(), (n, on) => h.library.setEnabled(n, on)));
    if (what === 'owner') {
      if (h.cloud.name === null) return ui.push(new LoginPage(ui, scenery, '', (n, p) => h.cloud.signIn(n, p)));
      const mark = { synced: LK.ok, syncing: LK.gold, offline: LK.dim, full: LK.soon, update: LK.soon };
      ui.push(new AccountPage(ui, scenery, {
        name: () => h.cloud.name ?? '',
        sync: () => ({ text: `${h.cloud.words[0]!.toUpperCase()}${h.cloud.words.slice(1)}.`, mark: mark[h.cloud.state ?? 'offline'] }),
        syncNow: () => h.cloud.sync(),
        losses: () => h.cloud.losses(),
        logout: () => h.cloud.signOut(),
      }));
    }
  }
}
