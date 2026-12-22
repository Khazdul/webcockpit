// The Profile list on the start page (src/chrome/frames/profiles.tsx) with
// its dialogs (profile-dialogs.tsx), and a profile from and to a file.

import { clearKeptBoth, keptBothIds } from '../../../src/cloud/sync-view';
import { DEFAULT_PROFILE, NAME_HINT, NAME_MAX, type ProfileRecord, caseTwins, nameError } from '../../../src/profiles';
import type { Profiles } from '../profiles';
import { timeAgo } from './ago';
import { Dialog, Flash } from './kit';
import { type Button, LK, button, buttonRow, buttonWidth } from './lantern';
import { BoxPage } from './pages';
import type { Scenery } from './start';
import { type Rect, type Svg, baseline, display, fit, mono, serif } from './svg';
import type { Hot, Ui } from './ui';

export interface ProfilesHost {
  store: Profiles;
  chosen(): string;
  choose(name: string): Promise<void>;
  /** Opens its editor; it is brought to the front when it is open. */
  edit(name: string): Promise<void>;
  /** It is open in an editor of its own window. */
  busy(name: string): boolean;
  /** What is queued for a profile is written. */
  settle(): Promise<void>;
}
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
type Act = 'select' | 'edit' | 'rename' | 'copy' | 'delete' | 'new' | 'import' | 'export';
const ACTS: Record<Act, Pick<Button, 'label' | 'icon' | 'danger'> & { letter: string }> = {
  select: { label: 'Select', letter: 's', icon: 'check' },
  edit: { label: 'Edit', letter: 'e', icon: 'pencil' },
  rename: { label: 'Rename', letter: 'r', icon: 'rename' },
  copy: { label: 'Copy', letter: 'c', icon: 'duplicate' },
  delete: { label: 'Delete', letter: 'd', icon: 'trash', danger: true },
  new: { label: 'New', letter: 'n', icon: 'plus' },
  import: { label: 'Import', letter: 'i', icon: 'import' },
  export: { label: 'Export', letter: 'x', icon: 'export' },
};
const PAGE: readonly Act[] = ['new', 'import', 'export'];
const HIGH = 54;

/** The name of a path completed as far as it is one thing (Tab). */
export function completePath(text: string, list: (dir: string) => string[]): string | null {
  const cut = text.lastIndexOf('/') + 1;
  const [dir, part] = [text.slice(0, cut), text.slice(cut)];
  const hits = list(dir || '~').filter((n) => n.startsWith(part) && (part.startsWith('.') || !n.startsWith('.')));
  if (!hits.length) return null;
  let end = hits[0]!;
  for (const h of hits) while (!h.startsWith(end)) end = end.slice(0, -1);
  return end.length > part.length ? dir + end : null;
}

export class ProfilesPage extends BoxPage {
  protected readonly title = 'Profiles';
  protected override readonly wide = 900;
  protected override readonly pad = [32, 55, 24] as const;
  private list: ProfileRecord[] = [];
  private read = false;
  private down = true;
  private at: string;
  private stop: Act | null = null;
  private from = 0;
  private show = 6;
  private readonly flash: Flash;

  constructor(ui: Ui, scenery: Scenery, private readonly h: ProfilesHost) {
    super(ui, scenery);
    this.flash = new Flash(ui);
    this.at = h.chosen();
  }
  /** Seen again (also after an editor or a dialog): the list may be another. */
  shown(): void {
    void this.reload();
  }
  private async reload(): Promise<void> {
    try {
      this.list = await this.h.store.list();
    } catch (e) {
      this.flash.show(`Could not read profiles: ${why(e)}`, true);
    }
    this.read = true;
    this.ui.changed();
  }
  say(text: string, bad = false): void {
    this.flash.show(text, bad, bad ? 6000 : 3000);
  }

  private get rows(): ProfileRecord[] {
    return this.down ? this.list : [...this.list].reverse();
  }
  private index(): number {
    const rows = this.rows;
    const i = rows.findIndex((r) => r.name === this.at);
    return i >= 0 ? i : Math.max(0, rows.findIndex((r) => r.name === this.h.chosen()));
  }
  private get cur(): ProfileRecord | undefined {
    return this.rows[this.index()];
  }
  private off(a: Act): boolean {
    const c = this.cur;
    if (a === 'new' || a === 'import') return false;
    if (a === 'select') return !c || c.name === this.h.chosen();
    if (a === 'rename' || a === 'delete') return !c || c.name === DEFAULT_PROFILE;
    return !c;
  }
  private acts(): Act[] {
    return [...(this.off('select') ? [] : (['select'] as const)), 'edit', 'rename', 'copy', 'delete'];
  }

  // -------------------------------------------------------------- actions

  private pick(): void {
    const c = this.cur;
    if (!c) return;
    if (c.name === this.h.chosen()) this.act('edit');
    else this.act('select');
  }
  private act(a: Act): void {
    const c = this.cur;
    if (this.off(a)) return;
    if (a === 'new') return this.create();
    if (a === 'import') return this.import();
    if (!c) return;
    if (a !== 'export' && a !== 'copy' && a !== 'select' && this.h.busy(c.name)) {
      if (a !== 'edit') return this.say(`"${c.name}" is open in an editor.`, true);
    }
    if (a === 'edit' || a === 'rename') clearKeptBoth(c.id);
    if (a === 'select') void this.h.choose(c.name).then(() => this.ui.changed());
    else if (a === 'edit') void this.h.edit(c.name).catch((e: unknown) => this.say(why(e), true));
    else if (a === 'rename') this.rename(c.name);
    else if (a === 'copy') this.copy(c);
    else if (a === 'delete') this.remove(c.name);
    else this.export(c);
  }
  /** Asks for a name that can be used; `go` does the work, and what it throws is said. */
  private ask(title: string, question: string, ok: string, value: string, go: (name: string) => Promise<void>, except?: string): void {
    let busy = false;
    const enter = async (): Promise<void> => {
      if (busy) return;
      busy = true;
      try {
        const name = box.field!.text.trim();
        const err = nameError(name, (await this.h.store.list()).map((r) => r.name), except);
        if (err) return box.fail(err);
        await go(name);
      } catch (e) {
        box.fail(why(e));
      } finally {
        busy = false;
      }
    };
    const box = new Dialog(this.ui, {
      title, question, field: { value, hint: NAME_HINT, max: NAME_MAX + 8, all: true },
      buttons: [{ id: 'cancel', label: 'Cancel', press: () => box.done() }, { id: 'ok', label: ok, primary: true, enter: true, press: () => void enter() }],
      cancel: () => box.done(),
    });
    this.box = box;
    this.ui.push(box);
  }
  private box: Dialog | null = null;
  private done(name: string, text: string): void {
    this.box?.done();
    this.box = null;
    this.at = name;
    this.stop = null;
    this.say(text);
    void this.reload();
  }
  private async make(name: string, text?: string): Promise<void> {
    await this.h.store.create(name, text);
    await this.h.choose(name);
    this.done(name, `Created "${name}".`);
  }
  private create(): void {
    this.ask('New Profile', 'Name of the new profile:', 'Next', '', async (name) => {
      const named = this.box!;
      const fail = (e: unknown): void => how.fail(why(e));
      const how = new Dialog(this.ui, {
        title: 'New Profile', question: `How should ${name} start?`,
        rows: [
          { label: 'Blank profile', letter: 'b', note: 'empty', run: () => void finish() },
          { label: 'Copy from existing', letter: 'c', note: 'pick one', run: () => from() },
        ],
        buttons: [{ id: 'back', label: 'Back', press: () => how.done() }],
        cancel: () => how.done(),
      });
      const finish = async (text?: string): Promise<void> => {
        try {
          await this.make(name, text);
          this.ui.pop(named);
        } catch (e) {
          fail(e);
        }
      };
      const from = (): void => {
        const which = new Dialog(this.ui, {
          title: 'New Profile', question: `Which profile should ${name} copy?`,
          rows: this.list.map((r) => ({ label: r.name, mono: true, note: timeAgo(r.modified), run: () => (which.done(), void finish(r.text)) })),
          buttons: [{ id: 'back', label: 'Back', press: () => which.done() }],
          cancel: () => which.done(),
        });
        this.ui.push(which);
      };
      this.ui.push(how);
    });
  }
  private rename(from: string): void {
    this.ask('Rename Profile', `Rename “${from}” to:`, 'Rename', from, async (to) => {
      if (to !== from) {
        await this.h.settle();
        await this.h.store.rename(from, to);
        if (this.h.chosen() === from) await this.h.choose(to);
      }
      this.done(to, to === from ? '' : `Renamed to "${to}".`);
    }, from);
  }
  private copy(r: ProfileRecord): void {
    const names = new Set(this.list.map((q) => q.name));
    let n = 2;
    while (names.has(`${r.name.slice(0, NAME_MAX - 3)}_${n}`)) n++;
    this.ask('Copy Profile', `Name of the copy of ${r.name}:`, 'Copy', `${r.name.slice(0, NAME_MAX - 3)}_${n}`, async (name) => {
      await this.h.store.create(name, (await this.h.store.get(r.name))?.text ?? r.text);
      this.done(name, `Copied "${r.name}" to "${name}".`);
    });
  }
  private remove(name: string): void {
    const i = this.index();
    const next = this.rows[i + 1]?.name ?? this.rows[i - 1]?.name ?? DEFAULT_PROFILE;
    const go = async (): Promise<void> => {
      try {
        await this.h.settle();
        await this.h.store.remove(name);
        if (this.h.chosen() === name) await this.h.choose(DEFAULT_PROFILE);
        this.done(next, `Deleted "${name}".`);
      } catch (e) {
        box.fail(why(e));
      }
    };
    const box = new Dialog(this.ui, {
      title: 'Delete Profile', question: `Delete “${name}”?`, note: 'This cannot be undone.',
      buttons: [{ id: 'yes', label: 'Yes, delete', letter: 'y', danger: true, press: () => void go() }, { id: 'no', label: 'No, keep it', letter: 'n', enter: true, press: () => box.done() }],
      cancel: () => box.done(),
    });
    this.box = box;
    this.ui.push(box);
  }

  // ---------------------------------------------------------------- files

  private path(title: string, question: string, note: string, ok: string, value: string, go: (path: string) => Promise<void>): void {
    const run = (): void => {
      const path = box.field!.text.trim();
      if (!path || path.endsWith('/')) return box.fail('Name a file.');
      void go(path).catch((e: unknown) => box.fail(why(e)));
    };
    const box = new Dialog(this.ui, {
      title, question, note, wide: 620, field: { value, hint: 'a path; Tab fills it in', max: 1000, tab: (t) => completePath(t, (dir) => host.userList(dir)) },
      buttons: [{ id: 'cancel', label: 'Cancel', press: () => box.done() }, { id: 'ok', label: ok, primary: true, enter: true, press: run }],
      cancel: () => box.done(),
    });
    this.box = box;
    this.ui.push(box);
  }
  private import(): void {
    this.path('Import', 'Which file is the profile in?', 'TinTin++, JMC, Powwow and Mudlet (XML) are translated.', 'Import', '~/', async (path) => {
      const file = host.userRead(path);
      if (!file) throw new Error('There is no such file.');
      const { importFiles } = await import('../../../src/import');
      const r = importFiles([{ name: path, bytes: utf8(new Uint8Array(file)) }]);
      const name = await this.h.store.importFile(r.entry, r.profileText);
      const { translated, kept, skipped, warnings } = r.counts;
      this.done(name, r.unchanged ? `Imported "${name}".` : `Imported "${name}": ${translated} translated, ${kept} kept as they were, ${skipped} skipped, ${warnings} warnings.`);
    });
  }
  private export(r: ProfileRecord): void {
    let over = '';
    this.path('Export', `Where should ${r.name} go?`, 'A plain .tin file, which the web client and TinTin++ read.', 'Export', `~/${r.name}.tin`, async (path) => {
      if (over !== path && host.userRead(path)) {
        over = path;
        throw new Error('That file is there already. Export once more to replace it.');
      }
      host.userWrite(path, (await this.h.store.get(r.name))?.text ?? r.text);
      this.done(r.name, `Exported to ${path}.`);
    });
  }

  // ----------------------------------------------------------------- keys

  override key(name: string, text: string): void {
    const rows = this.rows;
    const i = this.index();
    this.ui.changed();
    const go = (to: number): void => void (this.at = rows[Math.max(0, Math.min(rows.length - 1, to))]?.name ?? this.at);
    const to = { ArrowUp: i - 1, ArrowDown: i + 1, PageUp: i - 10, PageDown: i + 10, Home: 0, End: rows.length - 1 }[name];
    if (to !== undefined) return go(to);
    const ring: (Act | null)[] = [null, ...[...this.acts(), ...PAGE].filter((a) => !this.off(a))];
    const at = Math.max(0, ring.indexOf(this.stop));
    if (name === 'Tab' || name === 'Shift+Tab') return void (this.stop = ring[(at + (name === 'Tab' ? 1 : ring.length - 1)) % ring.length]!);
    if (name === 'ArrowLeft' || name === 'ArrowRight') return void (this.stop = ring[Math.max(0, Math.min(ring.length - 1, at + (name === 'ArrowLeft' ? -1 : 1)))]!);
    if (['Enter', 'NumpadEnter', 'Space'].includes(name)) return this.stop ? this.act(this.stop) : this.pick();
    const l = text.toLowerCase();
    const a = (Object.keys(ACTS) as Act[]).find((k) => ACTS[k].letter === l);
    if (a) return this.act(a);
    super.key(name, text);
  }

  protected content(s: Svg, hots: Hot[], at: Rect): number {
    const { rows, ui } = this;
    const hot = ui.hot;
    const step = HIGH + 7;
    const head = display(10.5, 0.24);
    const time = at.w - 128;
    const sort = { x: at.x + 18, y: at.y - 4, w: 90, h: 20 };
    s.text(sort.x, baseline(head, at.y, 11), 'Name', head, { color: hot === 'sort' ? LK.text : LK.dim });
    s.raw(`<path d="M${sort.x + 58} ${at.y + (this.down ? 8.5 : 2.5)}h7l-3.5 ${this.down ? -6 : 6}z" fill="${LK.dim}"/>`);
    hots.push({ id: 'sort', rect: sort, press: () => ((this.down = !this.down), ui.changed()) });
    s.text(at.x + time, baseline(head, at.y, 11), 'Changed', head, { color: LK.dim });
    const top = at.y + 22;
    this.show = Math.max(1, Math.min(rows.length || 1, 6, Math.floor((at.h - 130) / step)));
    const cur = this.index();
    if (cur < this.from) this.from = cur;
    if (cur >= this.from + this.show) this.from = cur - this.show + 1;
    this.from = Math.max(0, Math.min(this.from, rows.length - this.show));
    const twins = caseTwins(rows.map((r) => r.name));
    const both = new Set(keptBothIds());
    const make = (a: Act): Button => ({ ...ACTS[a], id: `act-${a}`, disabled: this.off(a), selected: this.stop === a, press: () => ((this.stop = null), this.act(a)) });
    rows.slice(this.from, this.from + this.show).forEach((r, k) => {
      const i = this.from + k;
      const b = { x: at.x, y: top + k * step, w: at.w, h: HIGH };
      const on = i === cur;
      const chosen = r.name === this.h.chosen();
      s.box(b, { r: 5, fill: [{ deg: 180, stops: [[0, `rgba(255,207,143,${on ? 0.1 : 0.06})`], [1, `rgba(255,207,143,${on ? 0.04 : 0.02})`]] }], shadow: [{ y: 1, color: `rgba(255,207,143,${on ? 0.22 : 0.12})`, inset: true }, { spread: 1, color: `rgba(255,207,143,${on ? 0.12 : 0.04})`, inset: true }, { y: 1, blur: 3, color: 'rgba(0,0,0,.5)' }] });
      hots.push({
        id: `row-${r.name}`, rect: b,
        over: (o) => void (o && ((this.at = r.name), ui.changed())),
        press: () => ((this.stop = null), (this.at = r.name), this.pick(), ui.changed()),
        wheel: (n) => this.wheel(n),
      });
      const f = display(17, 0.08);
      const tags: [string, string, boolean][] = [];
      if (twins.has(r.name)) tags.push([r.name, LK.dim, true]);
      if (both.has(r.id)) tags.push(['Kept both', LK.gold, false]);
      if (chosen) tags.push(['Selected', '#c99050', false]);
      const list = on ? this.acts() : [];
      const wide = list.reduce((w, a) => w + buttonWidth({ ...make(a), small: true }) + 6, 0);
      s.text(b.x + 18, baseline(f, b.y + (tags.length ? 9 : 17.5), 19), fit(f, r.name, time - 30 - wide), f, { color: on ? LK.on : LK.item, shadow: on ? [{ blur: 10, color: 'rgba(255,196,128,.28)' }] : [] });
      let x = b.x + 18;
      for (const [t, color, plain] of tags) {
        const tf = plain ? mono(11) : display(9.5, 0.2);
        s.text(x, baseline(tf, b.y + 33, 11), t, tf, { color });
        x += host.measure(tf.family, !!tf.bold, false, tf.size, (tf.track ?? 0) * tf.size, t) + 12;
      }
      s.text(at.x + time, baseline(mono(12), b.y + 19, 16), timeAgo(r.modified), mono(12), { color: LK.dim });
      let bx = at.x + time - 10 - wide;
      for (const a of list) bx += button(s, hots, bx, b.y + 13, { ...make(a), small: true }, hot).w + 6;
    });
    const all = rows.length - this.show;
    const track = this.show * step - 7;
    if (all > 0) {
      const h = Math.max(24, (track * this.show) / rows.length);
      s.box({ x: at.x + at.w + 7, y: top + ((track - h) * this.from) / all, w: 5, h }, { r: 2.5, fill: ['rgba(255,214,160,.22)'] });
    }
    if (this.read && !rows.length) s.text(at.x + at.w / 2, top + 30, 'No profiles yet. New makes one.', serif(17), { color: LK.dim, anchor: 'middle' });
    let y = top + track + 18;
    buttonRow(s, hots, at.x + at.w / 2, y, PAGE.map(make), hot);
    y += 34 + 10;
    const f = serif(16);
    if (this.flash.text) s.text(at.x + at.w / 2, baseline(f, y, 20), fit(f, this.flash.text, at.w), f, { color: this.flash.bad ? LK.flashFail : LK.flash, anchor: 'middle' });
    return y + 20 - at.y;
  }
  private wheel(n: number): void {
    const rows = this.rows;
    this.at = rows[Math.max(0, Math.min(rows.length - 1, this.index() + Math.sign(n)))]?.name ?? this.at;
    this.ui.changed();
  }
}

/** The importer's old one-byte texts: V8 alone reads UTF-8, so others are taken as Latin-1. */
export function utf8(b: Uint8Array): Uint8Array {
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return b;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(b);
    return b;
  } catch {
    return new TextEncoder().encode(Array.from(b, (c) => String.fromCharCode(c)).join(''));
  }
}
