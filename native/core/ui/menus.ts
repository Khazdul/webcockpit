// The app's menus put together: the start page and its pages (and the bar).

import { ownerRow } from '../../../src/chrome/frames/start-menu-model';
import { CLIENT_COMMIT, CLIENT_VERSION } from '../../../src/core/build-info';
import type { ScriptLibrary } from '../../../src/scripts/library';
import type { SettingsStore } from '../../../src/settings/store';
import type { Cloud } from '../cloud';
import type { Cockpit } from '../cockpit';
import { LK } from './lantern';
import { AboutPage, AccountPage, LoginPage, ProfilePage, ScriptsPage } from './pages';
import { Scenery, StartMenu } from './start';
import { Ui } from './ui';

export interface MenusHost {
  out(w: ['modal', boolean] | ['cursor', string] | ['quit'] | ['fullscreen']): void;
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
}

export class Menus {
  readonly ui: Ui;
  readonly scenery = new Scenery();
  private readonly start: StartMenu;
  private loaded = false;
  private atOnce = false;

  constructor(private readonly h: MenusHost) {
    this.ui = new Ui((w) => h.out(w));
    this.start = new StartMenu({
      scenery: this.scenery,
      owner: () => this.owner(),
      profile: () => h.profile(),
      open: (what) => void this.open(what),
    }, this.ui);
    h.cloud.watch(() => this.ui.changed());
  }

  /** The start page, or straight into the game when the app has read what it has. */
  begin(enter: boolean): void {
    this.atOnce = enter;
    if (!enter) this.ui.push(this.start);
  }

  /** The app has read what it has: a game can start. */
  ready(message: string | null): void {
    this.loaded = true;
    if (this.atOnce) return this.h.enter();
    if (message) this.start.flash(message);
    this.ui.changed();
  }

  /** Back to the start page (Exit in the bar). */
  toStart(): void {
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
