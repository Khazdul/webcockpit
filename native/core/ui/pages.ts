// The start page's own pages: Log in, Account, Profile, Scripts, About.
// They lie on the same scenery, under the smaller wordmark, as the web's
// (src/chrome/frames).

import type { ScriptInfo } from '../../../src/scripts/library';
import { type Button, Field, LABEL, LK, WELL_IN, backButton, buttonRow, ironBox, rule } from './lantern';
import { type Scenery, geometry } from './start';
import { type Rect, Svg, baseline, display, fit, mono, serif, wrap } from './svg';
import type { Hot, Page, Sheet, Ui, View } from './ui';

/** A box of `w` px under the wordmark; `fill` draws in it and says how high the content is. */
export abstract class BoxPage implements Page {
  protected abstract readonly title: string;
  protected readonly wide: number = 440;
  /** From the box's edge to its content: side, top, bottom. */
  protected readonly pad: readonly [number, number, number] = [35, 55, 27];
  constructor(protected readonly ui: Ui, private readonly scenery: Scenery) {}

  protected abstract content(s: Svg, hots: Hot[], at: Rect): number;

  draw(v: View): { sheets: Sheet[]; hots: Hot[] } {
    const [side, top, bottom] = this.pad;
    const w = Math.min(this.wide, v.w - 32);
    const b = { x: Math.round((v.w - w) / 2), y: Math.round(geometry(v).subTop), w, h: 0 };
    const at = { x: b.x + side, y: b.y + top, w: w - 2 * side, h: v.h - b.y - top - bottom - 20 };
    const s = new Svg({ x: b.x, y: b.y, w, h: Math.max(100, v.h - b.y) });
    const hots: Hot[] = [];
    b.h = Math.round(Math.min(this.content(s, hots, at), at.h) + top + bottom);
    backButton(s, hots, b, this.ui.hot, () => this.back());
    return { sheets: [...this.scenery.sheets(v, 'sub'), ironBox('start-box', 6, b, this.title, v), { id: 'start-page', z: 7, rect: s.area, svg: s.toString() }], hots };
  }
  protected back(): void {
    this.ui.pop(this);
  }
  key(name: string, _text: string): void {
    if (name === 'Escape') this.back();
  }
}

const para = (s: Svg, at: Rect, y: number, text: string, color: string, size = 16, italic = true, middle = false): number => {
  const f = serif(size, italic);
  const line = size * 1.32;
  const lines = wrap(f, text, at.w, middle);
  lines.forEach((l, i) => s.text(middle ? at.x + at.w / 2 : at.x, baseline(f, y + i * line, line), l, f, { color, anchor: middle ? 'middle' : 'start' }));
  return y + lines.length * line;
};

// ----------------------------------------------------------------- log in

/** An account's copy that waits for its login (src/cloud/space/flows.ts). */
export interface LockedCopy {
  name: string;
  text: string;
  /** What it has, and each thing of it. */
  what: string;
  lost: readonly string[];
  remove(): Promise<void>;
}

export class LoginPage extends BoxPage {
  protected readonly title = 'Log in';
  private readonly name = new Field('name', false, 40);
  private readonly password = new Field('password', true);
  private focus: 'name' | 'password' | 'remove' = 'name';
  /** Removing the locked copy is asked about first. */
  private asking = false;
  private busy = false;
  private error: string | null = null;

  /** `submit`: null when it went through (the app starts again), else why not. */
  constructor(ui: Ui, scenery: Scenery, name: string, private readonly submit: (name: string, password: string) => Promise<string | null>, private readonly copy: LockedCopy | null = null) {
    super(ui, scenery);
    this.name.set(name);
    if (name) this.focus = 'password';
  }
  hidden(): void {
    this.password.set('');
  }

  private get ready(): boolean {
    return !this.busy && this.name.text.trim() !== '' && this.password.text !== '';
  }
  private go(): void {
    if (!this.ready) return;
    this.busy = true;
    this.error = null;
    this.ui.changed();
    const password = this.password.text;
    void this.submit(this.name.text.trim(), password)
      .catch((e: unknown) => (e instanceof Error ? e.message : String(e)))
      .then((why) => {
        if (why === null) return;
        this.busy = false;
        this.error = why;
        this.password.set('');
        this.focus = 'password';
        this.ui.changed();
      });
  }

  private readonly ask = (on: boolean): void => {
    this.asking = on;
    this.ui.changed();
  };
  private remove(): void {
    if (this.busy) return;
    this.busy = true;
    this.ui.changed();
    void this.copy!.remove().catch(() => {}).then(() => {
      this.busy = false;
      this.back();
    });
  }

  override key(name: string, text: string): void {
    if (this.asking) {
      const l = text.toLowerCase();
      if (name === 'Escape' || name === 'Enter' || l === 'k') return this.busy ? undefined : this.ask(false);
      if (l === 'r') this.remove();
      return;
    }
    if (name === 'Escape') return this.back();
    if (this.busy) return;
    if (this.focus === 'remove' && ['Enter', 'NumpadEnter', 'Space'].includes(name)) return this.ask(true);
    if (name === 'Enter' || name === 'NumpadEnter') {
      if (this.focus === 'name' && !this.password.text) this.focus = 'password';
      else this.go();
    } else if (['Tab', 'Shift+Tab', 'ArrowDown', 'ArrowUp'].includes(name)) {
      const ring = ['name', 'password', ...(this.copy ? ['remove'] : [])] as (typeof this.focus)[];
      const by = name === 'Tab' || name === 'ArrowDown' ? 1 : ring.length - 1;
      this.focus = ring[(ring.indexOf(this.focus) + by) % ring.length]!;
    } else if (this.focus !== 'remove') (this.focus === 'name' ? this.name : this.password).key(name, text);
    this.ui.changed();
  }
  protected override back(): void {
    if (!this.busy) super.back();
  }

  protected content(s: Svg, hots: Hot[], at: Rect): number {
    let y = at.y;
    const { copy } = this;
    if (copy && this.asking) {
      const f = display(18, 0.06);
      s.text(at.x + at.w / 2, baseline(f, y, 24), fit(f, `Remove ${copy.name}’s copy?`, at.w), f, { color: LK.on, anchor: 'middle' });
      const one = /^1 /.test(copy.what) && !copy.what.includes(' and ');
      y = para(s, at, y + 34, `${copy.what} that ${one ? 'is' : 'are'} not in the account will be lost${copy.lost.length ? ':' : '.'}`, LK.danger, 16.5, false) + 4;
      const show = copy.lost.length > 9 ? 8 : copy.lost.length;
      for (const l of [...copy.lost.slice(0, show), ...(copy.lost.length > show ? [`and ${copy.lost.length - show} more`] : [])]) y = para(s, { ...at, x: at.x + 14, w: at.w - 14 }, y, `· ${l}`, LK.text, 15.5, false);
      y = para(s, at, y + 8, `To keep them, log in to ${copy.name} instead.`, LK.dim, 15.5) + 14;
      buttonRow(s, hots, at.x + at.w / 2, y, [
        { id: 'keep', label: 'Keep', letter: 'k', primary: true, disabled: this.busy, press: () => this.ask(false) },
        { id: 'remove', label: 'Remove', letter: 'r', danger: true, disabled: this.busy, press: () => this.remove() },
      ], this.ui.hot);
      return y + 34 - at.y;
    }
    if (copy) y = para(s, at, y, copy.text, LK.text, 16) + 14;
    for (const [what, label, f] of [['name', 'USER NAME', this.name], ['password', 'PASSWORD', this.password]] as const) {
      s.text(at.x, baseline(LABEL, y, 10), label, LABEL, { color: LK.dim });
      f.draw(s, hots, { x: at.x, y: y + 17, w: at.w, h: 36 }, this.focus === what && !this.busy, () => {
        this.focus = what;
        this.ui.changed();
      }, mono(13.5));
      y += 17 + 36 + 14;
    }
    if (this.error) y = para(s, at, y, this.error, LK.danger) + 4;
    y += 4;
    buttonRow(s, hots, at.x + at.w / 2, y, [{ id: 'go', label: this.busy ? 'Logging in' : 'Log in', primary: true, min: 150, disabled: !this.ready, press: () => this.go() }], this.ui.hot);
    y += 34 + 18;
    if (copy) {
      buttonRow(s, hots, at.x + at.w / 2, y - 6, [{ id: 'forget', label: 'Remove the copy', danger: true, disabled: this.busy, press: () => this.ask(true) }], this.focus === 'remove' ? 'forget' : this.ui.hot);
      y += 34 + 8;
    }
    rule(s, at.x, y, at.w);
    return para(s, at, y + 13, 'Accounts are made, and passwords recovered, on the web site.', LK.dim, 15, true, true) - at.y;
  }
}

// ---------------------------------------------------------------- account

export interface AccountHost {
  name(): string;
  /** What the sync did last, in words; `soon`: it is at work. */
  sync(): { text: string; mark: string };
  syncNow(): Promise<void>;
  /** What only this app has. */
  losses(): Promise<{ changes: number; runs: number }>;
  /** null when it went through (the app starts again), else why not. */
  logout(): Promise<string | null>;
}

export class AccountPage extends BoxPage {
  protected readonly title = 'Account';
  protected override readonly wide = 480;
  private busy = '';
  private error: string | null = null;
  private losing: { changes: number; runs: number } | null = null;
  constructor(ui: Ui, scenery: Scenery, private readonly h: AccountHost) {
    super(ui, scenery);
  }

  private async act(what: string, run: () => Promise<string | null>): Promise<void> {
    if (this.busy) return;
    this.busy = what;
    this.error = null;
    this.ui.changed();
    this.error = await run().catch((e: unknown) => (e instanceof Error ? e.message : String(e)));
    this.busy = '';
    this.ui.changed();
  }
  private readonly sync = (): void =>
    void this.act('sync', async () => {
      await this.h.syncNow();
      return null;
    });
  private readonly leave = (): void =>
    void this.act('leave', async () => {
      if (!this.losing) {
        await this.h.syncNow();
        const l = await this.h.losses();
        if (l.changes + l.runs > 0) return (this.losing = l), null;
      }
      return this.h.logout();
    });
  private readonly stay = (): void => {
    this.losing = null;
    this.ui.changed();
  };

  override key(name: string, text: string): void {
    const l = text.toLowerCase();
    if (name === 'Escape') return this.losing ? this.stay() : this.back();
    if (this.losing) return void (l === 'k' ? this.stay() : l === 't' ? this.leave() : 0);
    if (l === 's') this.sync();
    if (l === 'l') this.leave();
  }

  protected content(s: Svg, hots: Hot[], at: Rect): number {
    const f = display(22, 0.08);
    let y = at.y;
    s.text(at.x, baseline(f, y, 26), fit(f, this.h.name(), at.w), f, { color: LK.on });
    y += 34;
    const { text, mark } = this.h.sync();
    s.raw(`<circle cx="${at.x + 5}" cy="${y + 11}" r="3.5" fill="${mark}"/>`);
    y = para(s, { ...at, x: at.x + 18, w: at.w - 18 }, y, this.busy === 'sync' ? 'Syncing…' : text, LK.dim, 16);
    y += 12;
    rule(s, at.x, y, at.w);
    y += 14;
    if (this.losing) {
      const { changes, runs } = this.losing;
      const what = [changes ? `${changes} change${changes > 1 ? 's' : ''}` : '', runs ? `${runs} recorded run${runs > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ');
      y = para(s, at, y, `Only this app has ${what}. Logging out throws ${changes + runs > 1 ? 'them' : 'it'} away.`, LK.danger, 16.5, false) + 14;
      return this.buttons(s, hots, at, y, [
        { id: 'stay', label: 'Keep me logged in', letter: 'k', press: this.stay },
        { id: 'leave', label: 'Throw away', letter: 't', danger: true, disabled: !!this.busy, press: this.leave },
      ]);
    }
    if (this.error) y = para(s, at, y, this.error, LK.danger) + 10;
    y = para(s, at, y, 'To change account, log out and log in with the other one. The app starts again each time; what is in the account stays there.', LK.dim, 15.5) + 16;
    return this.buttons(s, hots, at, y, [
      { id: 'sync', label: 'Sync now', letter: 's', icon: 'reset', disabled: !!this.busy, press: this.sync },
      { id: 'leave', label: this.busy === 'leave' ? 'Logging out' : 'Log out', letter: 'l', disabled: !!this.busy, press: this.leave },
    ]);
  }
  private buttons(s: Svg, hots: Hot[], at: Rect, y: number, list: Button[]): number {
    buttonRow(s, hots, at.x + at.w / 2, y, list, this.ui.hot);
    return y + 34 - at.y;
  }
}

// ------------------------------------------------------------------ lists

interface Row {
  id: string;
  name: string;
  tag?: string;
  note?: string;
  on?: boolean;
}
const NAME = display(17, 0.08);
const TAG = display(9.5, 0.2);

/** Rows as cards; more than fit are scrolled. */
abstract class ListPage extends BoxPage {
  protected override readonly wide = 640;
  protected override readonly pad = [31, 55, 27] as const;
  protected at = 0;
  private from = 0;
  protected abstract rows(): Row[];
  protected abstract choose(row: Row): void;
  protected row(_s: Svg, _r: Row, _at: Rect, _on: boolean): void {}
  protected foot = '';
  protected readonly high: number = 54;

  private go(to: number): void {
    this.at = Math.max(0, Math.min(this.rows().length - 1, to));
    this.ui.changed();
  }
  override key(name: string, text: string): void {
    const rows = this.rows();
    if (name === 'ArrowDown' || name === 'Tab') return this.go((this.at + 1) % Math.max(1, rows.length));
    if (name === 'ArrowUp' || name === 'Shift+Tab') return this.go((this.at - 1 + rows.length) % Math.max(1, rows.length));
    if (name === 'Home') return this.go(0);
    if (name === 'End') return this.go(rows.length - 1);
    if (name === 'Enter' || name === 'Space' || name === 'NumpadEnter') {
      const r = rows[this.at];
      return r && this.choose(r);
    }
    if (text.length === 1 && text !== ' ') {
      const i = rows.findIndex((r) => r.name.toLowerCase().startsWith(text.toLowerCase()));
      if (i >= 0) this.go(i);
    }
    super.key(name, text);
  }

  protected content(s: Svg, hots: Hot[], at: Rect): number {
    const rows = this.rows();
    const step = this.high + 7;
    const footH = this.foot ? 34 : 0;
    const show = Math.max(1, Math.min(rows.length, Math.floor((at.h - footH) / step)));
    if (this.at < this.from) this.from = this.at;
    if (this.at >= this.from + show) this.from = this.at - show + 1;
    this.from = Math.max(0, Math.min(this.from, rows.length - show));
    hots.push({ id: 'list', rect: { ...at, h: show * step }, wheel: (n) => ((this.from = Math.max(0, Math.min(rows.length - show, this.from + Math.sign(n)))), (this.at = Math.max(this.from, Math.min(this.from + show - 1, this.at))), this.ui.changed()) });
    rows.slice(this.from, this.from + show).forEach((r, k) => {
      const i = this.from + k;
      const b = { x: at.x, y: at.y + k * step, w: at.w, h: this.high };
      const on = i === this.at;
      s.box(b, {
        r: 5, fill: [{ deg: 180, stops: [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }],
        shadow: [{ y: 1, color: `rgba(255,207,143,${on ? 0.2 : 0.12})`, inset: true }, { spread: 1, color: `rgba(255,207,143,${on ? 0.12 : 0.04})`, inset: true }, { y: 1, blur: 3, color: 'rgba(0,0,0,.5)' }],
      });
      const color = on ? LK.on : LK.item;
      const second = r.tag ?? r.note;
      const mid = b.y + this.high / 2;
      s.text(b.x + 18, baseline(NAME, second ? mid - 17 : mid - 9.35, 18.7), fit(NAME, r.name, at.w - 150), NAME, { color, shadow: on ? [{ blur: 10, color: 'rgba(255,196,128,.28)' }] : [] });
      if (r.tag) s.text(b.x + 18, baseline(TAG, mid + 7, 9.5), r.tag, TAG, { color: '#c99050' });
      else if (r.note) s.text(b.x + 18, baseline(serif(15), mid + 2, 18), fit(serif(15), r.note, at.w - 110), serif(15), { color: LK.dim });
      this.row(s, r, b, on);
      hots.push({ id: `row-${r.id}`, rect: b, press: () => ((this.at = i), this.choose(r)), over: (o) => o && (this.at = i) });
    });
    const more = rows.length - show;
    if (more > 0) {
      const track = show * step - 7;
      const h = Math.max(24, (track * show) / rows.length);
      s.box({ x: at.x + at.w + 6, y: at.y + ((track - h) * this.from) / more, w: 5, h }, { r: 2.5, fill: ['rgba(255,214,160,.22)'] });
    }
    const end = show * step - 7;
    if (this.foot) para(s, at, at.y + end + 14, this.foot, LK.dim, 15, true, true);
    return end + footH;
  }
}

/** The toggle's groove and knob (`.wc-lk-toggle`), 38 x 20. */
export function toggle(s: Svg, x: number, y: number, on: boolean): void {
  s.box({ x, y, w: 38, h: 20 }, {
    r: 10, border: on ? 'rgba(255,207,143,.4)' : 'rgba(255,214,160,.12)', shadow: WELL_IN,
    fill: on ? [{ deg: 180, stops: [[0, 'rgba(255,207,143,.3)'], [1, 'rgba(255,180,100,.14)']] }] : ['rgba(6,5,4,.42)'],
  });
  s.box({ x: x + 3 + (on ? 18 : 0), y: y + 3, w: 14, h: 14 }, {
    r: 7, shadow: [{ y: 1, blur: 2, color: 'rgba(0,0,0,.6)' }, { spread: 0.5, color: '#000' }],
    fill: [{ rx: 11.4, ry: 11.4, cx: 5, cy: 4.2, stops: on ? [[0.14, '#fffaf0'], [0.32, '#e8cfa6'], [0.66, '#8a6a48'], [1, '#2a1d12']] : [[0.1, '#fff6e4'], [0.28, '#b9a285'], [0.64, '#5a4636'], [1, '#1a120d']] }],
  });
}

export class ScriptsPage extends ListPage {
  protected readonly title = 'Scripts';
  protected override foot = 'Scripts are written and set up in the web client.';
  constructor(ui: Ui, scenery: Scenery, private readonly list: () => ScriptInfo[], private readonly set: (name: string, on: boolean) => Promise<void>) {
    super(ui, scenery);
  }
  protected rows(): Row[] {
    return this.list().map((s) => ({ id: s.name, name: s.name, on: s.enabled, note: s.loadProblem ?? s.lastError ?? s.header.summary ?? '' }));
  }
  protected choose(r: Row): void {
    void this.set(r.id, !r.on).finally(() => this.ui.changed());
  }
  protected override row(s: Svg, r: Row, b: Rect): void {
    toggle(s, b.x + b.w - 56, b.y + 17, !!r.on);
  }
}

export class AboutPage extends BoxPage {
  protected readonly title = 'About';
  protected override readonly wide = 520;
  constructor(ui: Ui, scenery: Scenery, private readonly version: string) {
    super(ui, scenery);
  }
  protected content(s: Svg, _hots: Hot[], at: Rect): number {
    const f = display(20, 0.1);
    s.text(at.x + at.w / 2, baseline(f, at.y, 26), 'MUME Cockpit', f, { color: LK.on, anchor: 'middle' });
    const m = mono(12);
    s.text(at.x + at.w / 2, baseline(m, at.y + 30, 18), this.version, m, { color: LK.dim, anchor: 'middle' });
    let y = at.y + 62;
    y = para(s, at, y, 'A client for MUME, Multi-Users in Middle-earth. The desktop app shares its rules, panes, map and scripts with the web client WebCockpit.', LK.text, 16.5, false, true) + 10;
    y = para(s, at, y, 'The quotes are from The Hobbit and The Lord of the Rings by J.R.R. Tolkien. The fonts are Cinzel, Cormorant and Hack, under their open licences.', LK.dim, 15.5, true, true);
    return y - at.y;
  }
}
