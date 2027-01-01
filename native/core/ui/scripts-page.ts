// The Scripts page (src/chrome/frames/scripts.tsx): the scripts, one's
// settings, commands and problems, and its help; over the start page or in
// a window of its own beside the game. Scripts come from and go to files.

import { anyChanged, clampSetting, countText, defaultText, nextChoice, noHelpText, panelKeys, panelProblems, rowProblem, scriptState, shownValue, stepChoice, stepSetting, typedNumber, valueText } from '../../../src/chrome/frames/scripts-model';
import { type ScriptInfo, type ScriptLibrary, type SettingDecl, type SettingValue } from '../../../src/scripts';
import { formatScriptBackup, looksLikeScriptBackup, parseScriptBackup, scriptBackupFileName } from '../../../src/scripts/backup';
import { knownSyntaxProblem, syntaxProblem } from '../../../src/scripts/check';
import { typesetHelp } from '../../../src/scripts/help-text';
import { SCRIPT_NAME_MAX, scriptNameError } from '../../../src/scripts/library';
import type { Token } from './buffer';
import { cellOf } from './code-view';
import { exportFile } from '../disk';
import { askPath, free, mustBeText, utf8 } from './files';
import { CodePane, Dialog, type DialogSpec, type Drawn, Flash, PageParts, caption, ground, nothing, well } from './kit';
import { LUA } from './lang-lua';
import { type Button, LK, backButton, button, buttonWidth, rule } from './lantern';
import { toggle } from './pages';
import { STAYS, ScriptManual } from './script-editor';
import { type Rect, type Svg, baseline, display, fit, mono, serif, width, wrap } from './svg';
import { type Hot, type Page, type Ui, type View, inside } from './ui';

const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const some = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;
const HINT = `A letter, then letters, digits, _ or -. At most ${SCRIPT_NAME_MAX}.`;
type Zone = 'index' | 'panel' | 'foot';

export interface ScriptsHost {
  library: ScriptLibrary;
  over: { sheets(v: View): Drawn['sheets'] } | null;
  /** Whether it runs; null: no game. */
  running(name: string): boolean | null;
  stays(): boolean;
  /** Its editor, brought to the front when it is open. */
  edit(name: string): void;
  busy(name: string): boolean;
}

/** The script that was looked at last. */
let last = '';

export class ScriptsPage implements Page {
  private cur = last;
  private zone: Zone = 'index';
  /** The panel's row (scripts-model.ts `panelKeys`), its button and the foot's. */
  private row = 'buttons';
  private btn = 0;
  private ft = 0;
  private from = 0;
  private scroll = 0;
  private high = 0;
  private reveal = false;
  private readonly at = new Map<string, { y: number; h: number }>();
  private cols = 1;
  private narrow = false;
  private readonly flash: Flash;
  private readonly parts = new PageParts();
  private help: { key: string; pane: CodePane; styles: Token[][] } | null = null;
  private poll: ReturnType<typeof setInterval> | undefined;
  private seen = '';
  private checking = false;
  private box: Dialog | null = null;
  private readonly off: () => void;

  constructor(private readonly ui: Ui, private readonly h: ScriptsHost) {
    this.flash = new Flash(ui);
    this.off = h.library.subscribe(() => ui.changed());
  }
  private get list(): ScriptInfo[] {
    return this.h.library.list();
  }
  private get info(): ScriptInfo | undefined {
    const { list } = this;
    return list.find((s) => s.name === this.cur) ?? list[0];
  }
  say(text: string, bad = false): void {
    this.flash.show(text, bad, bad || text.length > 40 ? 6000 : 3000);
  }
  look(name: string): void {
    if (this.cur === name) return;
    this.cur = last = name;
    this.scroll = 0;
    this.row = 'buttons';
    this.btn = 0;
    this.ui.changed();
  }
  shown(): void {
    clearInterval(this.poll);
    // (Whether a script runs is not told: it is looked at.)
    this.poll = setInterval(() => {
      const now = this.list.map((s) => this.h.running(s.name)).join();
      if (now !== this.seen) this.ui.changed();
      this.seen = now;
    }, 1000);
  }
  hidden(): void {
    clearInterval(this.poll);
  }
  close(): void {
    this.hidden();
    this.off();
    this.ui.pop(this);
  }

  /** A script that was never loaded gets no other check: one at a time, when nothing else goes on. */
  private readonly syntax = (s: ScriptInfo): string | null | undefined => {
    if (s.bundled) return null;
    const k = knownSyntaxProblem(s.name, s.source);
    if (k === undefined && !this.checking) {
      this.checking = true;
      setTimeout(() => void syntaxProblem(s.name, s.source).finally(() => ((this.checking = false), this.ui.changed())), 50);
    }
    return k;
  };

  // -------------------------------------------------------------- actions

  private async run(what: () => Promise<unknown>): Promise<void> {
    try {
      await what();
    } catch (e) {
      this.say(why(e), true);
    }
    this.ui.changed();
  }
  private turn(s: ScriptInfo): void {
    void this.run(async () => {
      await this.h.library.setEnabled(s.name, !s.enabled);
      this.say(s.enabled ? `${s.name} is off.` : this.h.running(s.name) === null ? `${s.name} is on. It runs when you enter MUME.` : `${s.name} is on.`);
    });
  }
  private set(s: ScriptInfo, d: SettingDecl, v: SettingValue): void {
    void this.run(async () => {
      const r = await this.h.library.setSetting(s.name, d.name, String(v));
      if (!r.ok) this.say(r.reason, true);
    });
  }
  private reset(s: ScriptInfo): void {
    void this.run(async () => {
      await this.h.library.resetSettings(s.name);
      this.say('All settings are as they were made.');
    });
  }
  private act(a: 'edit' | 'export' | 'rename' | 'delete'): void {
    const s = this.info;
    if (!s) return;
    if (a === 'edit') return this.h.edit(s.name);
    if (a === 'export') return this.export(s);
    if (s.readonly) return this.say(`${s.name} comes with the app. Edit it to make a copy of your own.`, true);
    if (this.h.busy(s.name)) return this.say(`${s.name} is open in an editor.`, true);
    if (a === 'rename') this.named(s.name);
    else this.remove(s.name);
  }
  private open(spec: Omit<DialogSpec, 'cancel'>): Dialog {
    const box = new Dialog(this.ui, { ...spec, cancel: () => box.done() });
    this.box = box;
    this.ui.push(box);
    return box;
  }
  private readonly cancel = { id: 'cancel', label: 'Cancel', press: () => this.box?.done() };

  /** Rename, or without `from` a new one, which opens in the editor. */
  private named(from?: string): void {
    const { library: lib } = this.h;
    let busy = false;
    const go = async (): Promise<void> => {
      if (busy) return;
      busy = true;
      try {
        const name = box.field!.text.trim();
        if (name !== from) {
          const err = scriptNameError(name, lib.list().map((s) => s.name), from);
          if (err) return box.fail(err);
          if (from) await lib.rename(from, name);
          else await lib.create(name);
        }
        box.done();
        this.look(name);
        if (!from) this.h.edit(name);
        else if (name !== from) this.say(`Renamed to ${name}.`);
      } catch (e) {
        box.fail(why(e));
      } finally {
        busy = false;
      }
    };
    const box = this.open({
      title: from ? 'Rename Script' : 'New Script', question: from ? `Rename “${from}” to:` : 'Name of the new script:',
      field: { value: from ?? '', hint: HINT, max: SCRIPT_NAME_MAX + 8, all: true },
      buttons: [this.cancel, { id: 'ok', label: from ? 'Rename' : 'Create', primary: true, enter: true, press: () => void go() }],
    });
  }
  private remove(name: string): void {
    const names = this.list.map((s) => s.name);
    const i = names.indexOf(name);
    const box = this.open({
      title: 'Delete Script', question: `Delete “${name}”?`, note: 'Its settings and saved data go too. This cannot be undone.',
      buttons: [
        { id: 'yes', label: 'Yes, delete', letter: 'y', danger: true, press: () => (box.done(), void this.run(async () => {
          await this.h.library.remove(name);
          this.look(names[i + 1] ?? names[i - 1] ?? '');
          this.say(`Deleted ${name}.`);
        })) },
        { id: 'no', label: 'No, keep it', letter: 'n', enter: true, press: () => box.done() },
      ],
    });
  }
  private export(s: ScriptInfo): void {
    const { library: lib } = this.h;
    const to = (title: string, note: string, file: string, text: () => string): void => {
      box.done();
      const ask = free();
      this.box = askPath(this.ui, title, 'Where should it go?', note, 'Export', `~/${file}`, async (path) => {
        ask(path);
        await exportFile(path, text());
        this.box!.done();
        this.say(`Exported to ${path}.`);
      });
    };
    const box = this.open({
      title: 'Export Scripts', question: 'What should be exported?', note: "A backup holds your own scripts, every script's settings and saved data. Import reads it back.", wide: 560,
      rows: [
        { label: 'This script', letter: 't', note: `${s.name}.lua`, run: () => to('Export', 'A .lua file, which the web client reads too.', lib.exportFile(s.name).fileName, () => lib.exportFile(s.name).text) },
        { label: 'All scripts and their data', letter: 'a', note: 'backup', run: () => to('Export', 'A backup, which the web client reads too.', scriptBackupFileName(new Date()), () => formatScriptBackup(lib.backupRecords())) },
      ],
      buttons: [this.cancel],
    });
  }
  private import(): void {
    this.box = askPath(this.ui, 'Import', 'Which file is the script in?', 'A .lua script, or a backup of scripts from here or the web client.', 'Import', '~/', async (path) => {
      const file = host.userRead(path);
      if (!file) throw new Error('There is no such file.');
      const text = new TextDecoder().decode(utf8(mustBeText(new Uint8Array(file)))).replace(/^\ufeff/, '');
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (looksLikeScriptBackup(text)) this.restore(name, text);
      else this.read(name, text);
    });
  }
  /** Its code is seen before it is taken in. */
  private read(file: string, text: string): void {
    const ask = this.box!;
    const pane = CodePane.of(this.ui, 'si-code', text, this.flash, { lang: LUA, readOnly: true });
    const go = (): void => void this.run(async () => {
      const { name } = await this.h.library.importFile(file, text);
      box.done();
      this.look(name);
      this.say(`Imported ${name} from ${file}. It is off until you turn it on.`);
    });
    ask.done();
    const box = this.open({
      title: 'Import Script', bad: true, question: 'This script can send commands to the game as you.', note: `Read ${file} before you import it. It is added turned off.`, wide: 860, pane: { pane, rows: 22 },
      buttons: [this.cancel, { id: 'ok', label: 'Import', letter: 'i', primary: true, press: go }],
    });
  }
  private restore(file: string, text: string): void {
    const b = parseScriptBackup(text);
    this.box!.done();
    const names = b.scripts.map((s) => s.name).join(', ');
    const go = (): void => void this.run(async () => {
      const r = await this.h.library.restore(b);
      box.done();
      if (r.added[0]) this.look(r.added[0]);
      this.say([`Restored ${some(r.added.length, 'script')}`, ...(r.skipped.length ? [`${r.skipped.length} were here already`] : []), ...(r.renamed.length ? [`renamed ${r.renamed.map(([a, c]) => `${a} to ${c}`).join(', ')}`] : []), `settings and data of ${r.data}`].join(', ') + '. Restored scripts are off.');
    });
    const box = this.open({
      title: 'Restore Scripts', bad: true, question: 'These scripts can send commands to the game as you.', wide: 620,
      note: `${file} holds ${some(b.scripts.length, 'script')}${names ? ` (${names.length > 300 ? `${names.slice(0, 300)}…` : names})` : ''} and the settings and saved data of ${b.data.length}. Only what is missing here is added, and scripts are added turned off.`,
      buttons: [this.cancel, { id: 'ok', label: 'Restore', letter: 'r', primary: true, press: go }],
    });
  }
  /** A setting's value typed in. */
  private type(s: ScriptInfo, d: SettingDecl, value: string, all: boolean): void {
    const go = (): void => {
      const t = box.field!.text;
      const v = d.type === 'number' ? typedNumber(d, t) : t;
      if (v === null) return box.fail('That is not a number.');
      box.done();
      this.set(s, d, v);
    };
    const range = d.min !== undefined ? `${valueText(d, d.min)} to ${valueText(d, d.max!)}${d.unit ? ` ${d.unit}` : ''}, ` : '';
    const box = this.open({
      title: s.name, question: d.label || d.name, field: { value, hint: range + defaultText(d), max: 500, all },
      buttons: [this.cancel, { id: 'ok', label: 'Set', primary: true, enter: true, press: go }],
    });
  }
  /** `by`: with an arrow; 0: pressed. */
  private change(s: ScriptInfo, d: SettingDecl, by: -1 | 0 | 1): void {
    const v = shownValue(s, d);
    if (d.type === 'boolean') this.set(s, d, by ? by > 0 : !v);
    else if (d.type === 'choice') this.set(s, d, by ? stepChoice(d, v, by) : nextChoice(d, v));
    else if (d.type === 'number' && by) this.set(s, d, clampSetting(d, stepSetting(d, +v, by)));
    else if (!by) this.type(s, d, valueText(d, v), true);
  }

  // ----------------------------------------------------------------- keys

  private buttons(s: ScriptInfo): Button[] {
    const go = (a: Parameters<ScriptsPage['act']>[0]) => (): void => ((this.zone = 'panel'), (this.row = 'buttons'), this.act(a));
    return [
      { id: 'b-edit', label: s.readonly ? 'Read' : 'Edit', letter: 'e', icon: 'pencil', primary: true, press: go('edit') },
      { id: 'b-export', label: 'Export', letter: 'x', icon: 'export', press: go('export') },
      ...(s.readonly ? [] : [
        { id: 'b-rename', label: 'Rename', letter: 'r', icon: 'rename', press: go('rename') } as const,
        { id: 'b-delete', label: 'Delete', letter: 'd', icon: 'trash', danger: true, press: go('delete') } as const,
      ]),
    ];
  }
  private foot(): Button[] {
    return [
      { id: 'f-new', label: 'New', letter: 'n', icon: 'plus', press: () => this.named() },
      { id: 'f-import', label: 'Import', letter: 'i', icon: 'import', press: () => this.import() },
      { id: 'f-manual', label: 'Manual', letter: 'm', icon: 'info', press: () => this.ui.push(new ScriptManual(this.ui, this.h.over)) },
    ];
  }
  key(name: string, text: string): void {
    this.ui.changed();
    const s = this.info;
    const { zone } = this;
    if (this.help && (name === 'PageUp' || name === 'PageDown')) return this.help.pane.buf.scroll((name === 'PageUp' ? -1 : 1) * (this.help.pane.buf.rows - 1));
    if (this.help && /^(Ctrl\+[CAFG]|F3|Shift\+F3)$/.test(name) || this.help?.pane.finding) {
      if (this.help!.pane.key(name, text)) return;
    }
    const act = ['Enter', 'NumpadEnter', 'Space'].includes(name);
    const zones: Zone[] = ['index', 'panel', 'foot'];
    if (name === 'Tab' || name === 'Shift+Tab') return void (this.zone = zones[(zones.indexOf(zone) + (name === 'Tab' ? 1 : 2)) % 3]!);
    const set = zone === 'panel' && s && this.row.startsWith('set:') ? s.header.settings.find((d) => `set:${d.name}` === this.row) : undefined;
    if (set?.type === 'number' && /^[-.\d]$/.test(text)) return this.type(s!, set, text, false);
    const l = text.length === 1 ? text.toLowerCase() : '';
    const b = l && [...(s ? this.buttons(s) : []), ...this.foot()].find((q) => q.letter === l);
    if (b) return b.press!();
    if (name === 'Escape') return zone === 'index' ? this.close() : void (this.zone = 'index');
    if (zone === 'index') {
      const names = this.list.map((q) => q.name);
      const i = names.indexOf(s?.name ?? '');
      if (name === 'ArrowDown' && i === names.length - 1) return void (this.zone = 'foot');
      const to = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: names.length - 1 }[name];
      if (to !== undefined) return this.look(names[Math.max(0, to)] ?? '');
      if (name === 'ArrowRight' || (act && this.narrow && name !== 'Space')) return void (this.zone = 'panel');
      if (act && s) this.turn(s);
      return;
    }
    if (zone === 'foot') {
      const n = this.foot().length;
      if (name === 'ArrowUp') this.zone = 'index';
      else if (name === 'ArrowLeft' || name === 'ArrowRight') this.ft = Math.max(0, Math.min(n - 1, this.ft + (name === 'ArrowLeft' ? -1 : 1)));
      else if (act) this.foot()[this.ft]!.press!();
      return;
    }
    if (!s) return;
    const rows = panelKeys(s).filter((k) => k !== 'help');
    const i = Math.max(0, rows.indexOf(this.row));
    const tile = i >= rows.length - s.header.settings.length && s.header.settings.length > 0;
    const step = tile ? this.cols : 1;
    this.reveal = true;
    if (name === 'ArrowUp') return void (this.row = rows[Math.max(0, tile && i - step < rows.length - s.header.settings.length ? rows.length - s.header.settings.length - 1 : i - step)]!);
    if (name === 'ArrowDown') return void (this.row = rows[Math.min(rows.length - 1, i + step)]!);
    if (name === 'Home' || name === 'End') return void (this.row = rows[name === 'Home' ? 0 : rows.length - 1]!);
    const by = name === 'ArrowLeft' ? -1 : name === 'ArrowRight' ? 1 : 0;
    if (this.row === 'buttons') {
      const list = this.buttons(s);
      this.btn = Math.min(this.btn, list.length - 1);
      if (by < 0 && this.btn === 0) this.zone = 'index';
      else if (by) this.btn = Math.max(0, Math.min(list.length - 1, this.btn + by));
      else if (act) list[this.btn]!.press!();
    } else if (this.row === 'reset') {
      if (by < 0) this.zone = 'index';
      else if (act && anyChanged(s)) this.reset(s);
    } else if (set && (by || act)) this.change(s, set, by as -1 | 0 | 1);
  }

  // ------------------------------------------------------------- drawing

  draw(v: View): Drawn {
    const d = nothing();
    const { ui, h, parts } = this;
    const { box, r } = ground(d, parts, ui, v, 'sc-box', 'Scripts', h.over);
    if (h.over) parts.put(d, ui, 'sc-back', 7, { x: box.x, y: box.y + 8, w: 160, h: 40 }, 0, (s, hots) => backButton(s, hots, box, ui.hot, () => this.close()));
    const footH = 48;
    const top = h.over ? 0 : 6;
    const main: Rect = { x: r.x, y: r.y + top, w: r.w, h: r.h - top - footH - 12 };
    const s = this.info;
    const wide = main.w > 1000;
    this.narrow = main.w <= 640;
    const iw = this.narrow ? main.w : 260;
    if (!this.narrow || this.zone !== 'panel') this.index(d, { ...main, w: iw }, s?.name ?? '');
    if (s && (!this.narrow || this.zone === 'panel')) {
      const x = this.narrow ? main.x : main.x + iw + 22;
      const room = main.x + main.w - x;
      const hw = wide ? Math.min(660, Math.round(room * 0.46)) : room;
      const has = s.header.help.length > 0;
      const ph = wide ? main.h : has ? Math.min(this.high || main.h, Math.round(main.h * 0.56)) : main.h - 40;
      this.panel(d, { x, y: main.y, w: wide ? room - hw - 22 : room, h: ph }, s);
      const at = wide ? { x: x + room - hw, y: main.y, w: hw, h: main.h } : { x, y: main.y + ph + 12, w: room, h: main.h - ph - 12 };
      this.helps(d, v, at, s);
    }

    const fy = r.y + r.h - footH;
    const count = countText(this.list, h.running);
    const say = this.flash.text || (h.stays() ? STAYS : '');
    parts.put(d, ui, 'sc-foot', 7, { x: r.x, y: fy, w: r.w, h: footH + 8 }, [say, this.flash.bad, count, this.zone === 'foot' ? this.ft : -1], (q, hots) => {
      rule(q, r.x, fy, r.w);
      let x = r.x;
      this.foot().forEach((b, i) => (x += button(q, hots, x, fy + 14, { ...b, small: true, selected: this.zone === 'foot' && this.ft === i }, ui.hot).w + 8));
      const f = serif(15);
      const cw = width(f, count);
      q.text(r.x + r.w, baseline(f, fy + 19, 18), count, f, { color: LK.dim, anchor: 'end' });
      const room = r.w - (x - r.x) - cw - 24;
      if (say && room > 60) q.text(x + room / 2, baseline(serif(16), fy + 18, 20), fit(serif(16), say, room), serif(16), { color: this.flash.text ? (this.flash.bad ? LK.flashFail : LK.flash) : LK.accent, anchor: 'middle' });
    });
    return d;
  }

  private index(d: Drawn, r: Rect, cur: string): void {
    const { ui, list } = this;
    const HIGH = 44;
    const show = Math.max(1, Math.floor((r.h - 8) / HIGH));
    const i = list.findIndex((s) => s.name === cur);
    if (i < this.from) this.from = Math.max(0, i);
    if (i >= this.from + show) this.from = i - show + 1;
    this.from = Math.max(0, Math.min(this.from, list.length - show));
    const seen = list.slice(this.from, this.from + show).map((s) => ({ s, st: scriptState(s, this.h.running(s.name)), bad: rowProblem(s, this.syntax) }));
    const active = ui.top === this && this.zone === 'index';
    this.parts.put(d, ui, 'sc-index', 8, r, [cur, active, this.from, list.length, seen.map((q) => [q.s.name, q.s.enabled, q.st.dot, q.bad])], (q, hots) => {
      well(q, r, active);
      const f = mono(13.5);
      seen.forEach(({ s, st, bad }, k) => {
        const b = { x: r.x + 4, y: r.y + 4 + k * HIGH, w: r.w - 8, h: HIGH - 2 };
        const on = s.name === cur;
        const hot = ui.hot === `s-${s.name}`;
        if (on || hot) q.box(b, { r: 4, fill: [`rgba(255,207,143,${on ? 0.09 : 0.04})`] });
        if (on) q.box({ x: b.x + 2, y: b.y + 12, w: 2, h: HIGH - 26 }, { r: 1, fill: [active ? LK.skOn : 'rgba(255,207,143,.35)'] });
        hots.push({ id: `s-${s.name}`, rect: b, press: (_x, _y, n) => (this.look(s.name), (this.zone = 'index'), n === 2 && this.h.edit(s.name), ui.changed()), wheel: (n) => ((this.from = Math.max(0, Math.min(list.length - show, this.from + n))), this.look(list[Math.max(this.from, Math.min(this.from + show - 1, i))]!.name), ui.changed()) });
        toggle(q, b.x + 12, b.y + 11, s.enabled);
        hots.push({ id: `t-${s.name}`, rect: { x: b.x + 6, y: b.y + 4, w: 50, h: HIGH - 10 }, press: () => (this.look(s.name), this.turn(s)) });
        const x = b.x + 62;
        const room = b.x + b.w - x - 22;
        q.text(x, baseline(f, b.y + (bad ? 5 : 13), 16), fit(f, s.name, room), f, { color: on ? LK.on : s.enabled ? LK.item : LK.dim });
        if (bad) q.text(x, baseline(serif(13.5), b.y + 22, 16), fit(serif(13.5), bad, room + 14), serif(13.5), { color: LK.danger });
        if (st.mark) q.raw(`<circle cx="${b.x + b.w - 12}" cy="${b.y + (bad ? 13 : 21)}" r="3.5" fill="${st.mark === 'ok' ? LK.ok : LK.danger}"/>`);
      });
      if (list.length > show) {
        const h = Math.max(24, ((r.h - 8) * show) / list.length);
        q.box({ x: r.x + r.w - 6, y: r.y + 4 + ((r.h - 8 - h) * this.from) / (list.length - show), w: 4, h }, { r: 2, fill: ['rgba(255,214,160,.22)'] });
      }
    });
  }

  private panel(d: Drawn, r: Rect, s: ScriptInfo): void {
    const { ui } = this;
    const state = scriptState(s, this.h.running(s.name));
    const problems = panelProblems(s, this.syntax);
    const active = ui.top === this && this.zone === 'panel';
    if (this.reveal) {
      const a = this.at.get(this.row);
      if (a) this.scroll = this.row === 'buttons' ? 0 : Math.max(a.y + a.h + 8 - r.h, Math.min(this.scroll, a.y - 8));
      this.reveal = false;
    }
    this.scroll = Math.max(0, Math.min(this.scroll, this.high - r.h));
    const all = d.hots.length;
    this.parts.put(d, ui, 'sc-panel', 8, r, [s.name, s.enabled, s.settings, s.updated, state.text, problems, active && [this.row, this.btn], this.scroll], (q, hots) => {
      hots.push({ id: 'sc-panel', rect: r, cursor: 'default', wheel: (n) => ((this.scroll += n * 20), ui.changed()) });
      this.high = this.content(q, hots, { ...r, y: r.y - this.scroll, w: r.w - 10 }, s, state, problems, active ? this.row : '');
      if (this.high > r.h) {
        const h = Math.max(24, (r.h * r.h) / this.high);
        q.box({ x: r.x + r.w - 5, y: r.y + ((r.h - h) * this.scroll) / (this.high - r.h), w: 4, h }, { r: 2, fill: ['rgba(255,214,160,.22)'] });
      }
    });
    // What is scrolled out of view is not pressed there.
    for (let i = d.hots.length - 1; i >= all; i--) {
      const { rect: b } = d.hots[i]!;
      if (!inside(r, b.x + b.w / 2, b.y + b.h / 2)) d.hots.splice(i, 1);
    }
  }
  private content(q: Svg, hots: Hot[], at: Rect, s: ScriptInfo, state: ReturnType<typeof scriptState>, problems: ReturnType<typeof panelProblems>, row: string): number {
    const { ui } = this;
    this.at.clear();
    let y = at.y + 2;
    const put = (id: string, h: number): void => void this.at.set(id, { y: y - at.y, h });
    const f = display(20, 0.1);
    const name = fit(f, s.name, at.w - 60);
    q.text(at.x, baseline(f, y, 26), name, f, { color: LK.head });
    toggle(q, at.x + at.w - 40, y + 3, s.enabled);
    hots.push({ id: 'p-toggle', rect: { x: at.x + at.w - 44, y, w: 46, h: 26 }, press: () => this.turn(s) });
    y += 32;
    const g = serif(16.5, false);
    for (const l of s.header.summary ? wrap(g, s.header.summary, at.w) : []) q.text(at.x, baseline(g, y, 21), l, g, { color: LK.text }), (y += 21);
    y += 4;
    const i = serif(15);
    const dot = { on: LK.ok, wait: LK.gold, off: LK.faint, bad: LK.danger }[state.dot];
    q.raw(`<circle cx="${at.x + 4}" cy="${y + 10}" r="3.5" fill="${dot}"/>`);
    q.text(at.x + 16, baseline(i, y, 18), fit(i, `${state.text}${s.bundled ? ' · comes with the app' : ''}`, at.w - 16), i, { color: state.cls === 'err' ? LK.danger : LK.dim });
    y += 28;
    put('buttons', 28);
    let x = at.x;
    this.buttons(s).forEach((b, k) => {
      const w = buttonWidth({ ...b, small: true });
      if (x > at.x && x + w > at.x + at.w) (x = at.x), (y += 34);
      x += button(q, hots, x, y, { ...b, small: true, selected: row === 'buttons' && k === this.btn }, ui.hot).w + 8;
    });
    y += 28 + 14;
    for (const p of problems) {
      const ls = wrap(i, p.text, at.w - 24);
      q.box({ x: at.x, y, w: at.w, h: ls.length * 19 + 12 }, { r: 4, fill: [p.kind === 'err' ? 'rgba(224,90,70,.1)' : 'rgba(233,196,124,.08)'], border: p.kind === 'err' ? 'rgba(224,112,90,.3)' : 'rgba(233,196,124,.22)' });
      ls.forEach((l, k) => q.text(at.x + 12, baseline(i, y + 6 + k * 19, 19), l, i, { color: p.kind === 'err' ? LK.danger : LK.accent }));
      y += ls.length * 19 + 20;
    }
    const sets = s.header.settings;
    if (sets.length) {
      y += 6;
      caption(q, at.x, y + 9, 'Settings');
      if (anyChanged(s)) {
        const b: Button = { id: 'p-reset', label: 'Reset all', icon: 'reset', small: true, selected: row === 'reset', press: () => this.reset(s) };
        button(q, hots, at.x + at.w - buttonWidth(b), y, b, ui.hot);
      } else if (row === 'reset') q.box({ x: at.x - 6, y: y + 4, w: 2, h: 20 }, { r: 1, fill: [LK.skOn] });
      put('reset', 28);
      y += 34;
      const gap = 10;
      this.cols = Math.max(1, Math.floor((at.w + gap) / (230 + gap)));
      const w = (at.w - gap * (this.cols - 1)) / this.cols;
      const T = 92;
      sets.forEach((t, k) => {
        const c = k % this.cols;
        if (k && !c) y += T + gap;
        put(`set:${t.name}`, T);
        this.tile(q, hots, { x: at.x + c * (w + gap), y, w, h: T }, s, t, row === `set:${t.name}`);
      });
      y += T + 16;
    }
    const { aliases, keys } = s.header;
    if (aliases.length + keys.length) {
      y += 2;
      caption(q, at.x, y, 'Commands');
      y += 20;
      const m = mono(13);
      const list = [...aliases.map((a) => [a.name, a.text] as const), ...keys.map((a) => [a.key, a.text] as const)];
      const col = Math.min(at.w * 0.4, Math.max(...list.map(([n]) => width(m, n)))) + 18;
      for (const [n, t] of list) {
        q.text(at.x, baseline(m, y, 21), fit(m, n, col - 10), m, { color: LK.accent });
        const ls = wrap(serif(16, false), t, at.w - col);
        ls.forEach((l, k) => q.text(at.x + col, baseline(serif(16, false), y + k * 20, 21), l, serif(16, false), { color: LK.item }));
        y += Math.max(1, ls.length) * 20 + 3;
      }
    }
    return y - at.y + 8;
  }
  private tile(q: Svg, hots: Hot[], b: Rect, s: ScriptInfo, t: SettingDecl, on: boolean): void {
    const { ui } = this;
    const id = `set-${t.name}`;
    const v = shownValue(s, t);
    const changed = v !== t.default;
    q.box(b, { r: 5, fill: [{ deg: 180, stops: [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }], border: on ? 'rgba(255,214,160,.5)' : ui.hot.startsWith(id) ? 'rgba(255,214,160,.22)' : 'rgba(255,214,160,.1)' });
    const take = (what: () => void) => (): void => ((this.zone = 'panel'), (this.row = `set:${t.name}`), what(), ui.changed());
    hots.push({ id, rect: b, press: take(() => {}) });
    const f = serif(15.5, false);
    wrap(f, t.label || t.name, b.w - 24).slice(0, 2).forEach((l, k) => q.text(b.x + 12, baseline(f, b.y + 8 + k * 17, 18), fit(f, l, b.w - 24), f, { color: LK.text }));
    const y = b.y + b.h - 38;
    const g = serif(13.5);
    const def = changed ? defaultText(t) : '';
    const dw = Math.min(b.w * 0.42, width(g, def));
    if (def) {
      q.text(b.x + b.w - 12, baseline(g, y + 6, 16), fit(g, def, dw), g, { color: LK.dim, anchor: 'end' });
      q.raw(`<path d="M${b.x + b.w - 12} ${b.y + 6}l3.5 3.5l-3.5 3.5l-3.5 -3.5z" fill="${LK.accent}"/>`);
    }
    if (t.type === 'boolean') {
      toggle(q, b.x + 12, y + 4, !!v);
      q.text(b.x + 60, baseline(g, y + 6, 16), v ? 'on' : 'off', g, { color: v ? LK.on : LK.dim });
      hots.push({ id: `${id}-t`, rect: { x: b.x + 6, y, w: 90, h: 28 }, press: take(() => this.change(s, t, 0)) });
      return;
    }
    const m = mono(13.5);
    const word = t.type === 'string' ? valueText(t, v) || '(empty)' : `${valueText(t, v)}${t.unit ? ` ${t.unit}` : ''}`;
    const room = b.w - 24 - (def ? dw + 10 : 0);
    if (t.type === 'string') {
      const w = { x: b.x + 12, y, w: room, h: 28 };
      well(q, w);
      q.text(w.x + 9, baseline(m, y + 6, 16), fit(m, word, w.w - 18), m, { color: valueText(t, v) ? LK.on : LK.faint });
      hots.push({ id: `${id}-v`, rect: w, cursor: 'text', press: take(() => this.change(s, t, 0)) });
      return;
    }
    const vw = Math.min(room - 52, Math.max(46, width(m, word) + 14));
    const arrow = (x: number, by: -1 | 1): void => {
      const a = { x, y: y + 1, w: 24, h: 26 };
      const hot = ui.hot === `${id}-${by}`;
      const end = t.type === 'number' ? stepSetting(t, +v, by) === v : stepChoice(t, v, by) === v;
      q.raw(`<path d="M${x + (by < 0 ? 15 : 9)} ${y + 9}l${by < 0 ? -6 : 6} 5l${by < 0 ? 6 : -6} 5z" fill="${end ? LK.faint : hot ? LK.glassHot : LK.glassText}"${end ? ' opacity=".4"' : ''}/>`);
      hots.push({ id: `${id}-${by}`, rect: a, press: take(() => this.change(s, t, by)) });
    };
    arrow(b.x + 8, -1);
    const w = { x: b.x + 34, y, w: vw, h: 28 };
    well(q, w);
    q.text(w.x + vw / 2, baseline(m, y + 6, 16), fit(m, word, vw - 10), m, { color: LK.on, anchor: 'middle' });
    hots.push({ id: `${id}-v`, rect: w, press: take(() => this.change(s, t, 0)) });
    arrow(w.x + vw + 2, 1);
  }

  private helps(d: Drawn, v: View, r: Rect, s: ScriptInfo): void {
    if (r.h < 60) return;
    const cols = Math.max(20, Math.min(96, Math.floor(r.w / cellOf(v).w) - 4));
    const lines = s.header.help;
    const key = JSON.stringify([s.name, cols, lines]);
    if (this.help?.key !== key) {
      const out = lines.length ? typesetHelp(lines, cols) : [[{ text: noHelpText(s), role: 'desc' as const }]];
      const cls = { heading: 'help-heading', term: 'cmd', bullet: 'brace', pre: 'std', text: '', desc: '' };
      const styles = out.map((l) => {
        let at = 0;
        return l.map((q): Token => ({ from: at, to: (at += q.text.length), cls: q.role ? cls[q.role] : '' }));
      });
      const text = out.map((l) => l.map((q) => q.text).join('')).join('\n');
      this.help = { key, styles, pane: CodePane.of(this.ui, 'sc-help', text, this.flash, { readOnly: true, numbers: false, lang: { tokens: (_l, n) => styles[n - 1] ?? [] } }) };
    }
    this.help.pane.draw(d, this.parts, v, r, 8, false, () => {});
  }
}
