// History on the start page (src/chrome/frames/history.tsx, its Sessions):
// the recorded sessions of this folder and of the account in a table, the
// chosen one's card with what can be done with it, Backup and Restore.
//
// Share opens the web client in the browser, on the same session: the app has
// no editor for it. A row is a sheet of its own: a step of
// the cursor paints two of them and the card.

import { onRunsView, runsView, type SessionMark, sessionCloud, sessionMark } from '../../../src/cloud/runs-view';
import type { RunCloudRow } from '../../../src/cloud/runs/types';
import { fetchLine, keptNote, logNote, markTag, storageLine } from '../../../src/cloud/runs-words';
import {
  DEFAULT_HISTORY_SORT, HISTORY_MAX_W, type HistorySort, type HistorySortKey, deedsParts, expiresInText, expiresText, expiryLeft, expiryTone,
  fmtBytes, fmtDate, fmtDur, fmtDurLong, fmtLongDate, fmtTime, nextHistorySort, pillNames, sessionDeeds, sortSessions, storageText,
} from '../../../src/chrome/frames/history-model';
import { nowUs } from '../../../src/core/types';
import { notFetchedWords } from '../../../src/runs/cloud-hook';
import { type RunLibrary, backupFileName } from '../../../src/runs/library';
import type { Session } from '../../../src/runs/stitch';
import { type HistoryTab, TABS_H, drawTabs, tabOfKey } from './history-tabs';
import { Dialog, type Drawn, Flash, PageParts, nothing, seg } from './kit';
import { type Button, LK, WELL_IN, backButton, button, buttonWidth, iconButton } from './lantern';
import { completePath } from './files';
import type { Scenery } from './start';
import { type Font, type Rect, Svg, baseline, display, figures, fit, mono, serif, width, wrap } from './svg';
import type { Page, Ui, View } from './ui';

export interface HistoryHost {
  library(): Promise<RunLibrary | null>;
  /** The account's service does not answer. */
  offline(): boolean;
  /** Plays a session whose runs are here; what it throws is said. */
  play?(s: Session): Promise<void>;
  /** Opens its Share on the web; none without an account. */
  share: ((s: Session) => void) | null;
  /** Spotlights and the Diary. */
  tab(t: HistoryTab): void;
  /** Its Statistics (stats-page.ts). */
  stats(s: Session): void;
}
type Act = 'log' | 'stats' | 'rate' | 'save' | 'share' | 'delete' | 'backup' | 'restore';
const ACTS: Record<Act, Pick<Button, 'label' | 'icon'> & { letter: string }> = {
  log: { label: 'Run log', letter: 'r', icon: 'play' },
  stats: { label: 'Stats', letter: 't', icon: 'stats' },
  rate: { label: 'Rate', letter: 'a', icon: 'star' },
  save: { label: 'Save', letter: 's', icon: 'save' },
  share: { label: 'Share', letter: 'h', icon: 'export' },
  delete: { label: 'Delete', letter: 'd', icon: 'trash' },
  backup: { label: 'Backup', letter: 'b', icon: 'backup' },
  restore: { label: 'Restore', letter: 'o', icon: 'restore' },
};
const HEADS: [HistorySortKey, string][] = [['char', 'Char'], ['date', 'Date'], ['time', 'Time'], ['dur', 'Dur.'], ['expires', 'Expires'], ['rating', 'Rating']];
const ROW = 41;
const GAP = 14;
const PILL = display(11.5, 0.14);
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** The words after a held key alone is pressed: it is no answer. */
const HELD = /(^|\+)(Shift|Control|Alt|AltGraph|Super|Meta|Hyper|CapsLock|NumLock|Dead)$/;

// ---------------------------------------------------------------- the parts

/** The mark a browser finds for ★, its middle at `x`, `y`. */
export function star(s: Svg, x: number, y: number, r: number, color: string): void {
  const at = (i: number): string => {
    const [a, q] = [(Math.PI * i) / 5 - Math.PI / 2, i % 2 ? r * 0.4 : r];
    return `${(x + q * Math.cos(a)).toFixed(2)} ${(y + q * Math.sin(a)).toFixed(2)}`;
  };
  s.raw(`<path d="M${Array.from({ length: 10 }, (_, i) => at(i)).join('L')}z" fill="${color}"/>`);
}
/** `n` gold stars from `x`, in a line `size` px high with its middle at `y`; `all`: the others faint. */
function stars(s: Svg, x: number, y: number, size: number, n: number, all: boolean): void {
  const step = 1.049 * size;
  for (let i = 0; i < (all ? 5 : n); i++) {
    if (i < n) star(s, x + (i + 0.44) * step, y, 0.42 * size, LK.gold);
    else s.group('opacity=".55"', () => star(s, x + (i + 0.44) * step, y, 0.42 * size, LK.faint));
  }
}

/** A stretch of a value's text. */
type Bit = [text: string, color?: string, font?: Font];
interface Fact {
  name: string;
  bits: Bit[];
  /** Stars after the words. */
  stars?: number;
  /** Lines of their own under it. */
  under?: [text: string, color: string][];
  /** The gauge under it: 0 to 1. */
  left?: number;
}
const FACT = serif(16, false);
const SUB = serif(15);
const NAME = display(10, 0.2);
const nameWide = (list: Fact[]): number => Math.ceil(Math.max(...list.map((f) => width(NAME, f.name.toUpperCase()))));
/** `dl.wc-lk-kv`: names and values from `y`; gives its height. Without `s` it is only measured. */
export function facts(s: Svg | null, x: number, y: number, w: number, list: Fact[], gap = 6, col = nameWide(list)): number {
  const from = y;
  for (const f of list) {
    s?.text(x, baseline(NAME, y + 4, 16), f.name.toUpperCase(), NAME, { color: LK.dim });
    const x0 = x + col + 16;
    let at = x0;
    for (const [text, color = LK.text, font = FACT] of f.bits) {
      for (const word of text.split(/(?<= )/)) {
        const wide = width(font, word.trimEnd());
        if (at > x0 && at + wide > x + w) {
          at = x0;
          y += 20.8;
        }
        s?.text(at, baseline(font, y, 20.8), word, font, { color });
        at += width(font, word);
      }
    }
    if (f.stars && s) stars(s, at + 4, y + 11, 14, f.stars, true);
    y += 20.8;
    for (const [text, color] of f.under ?? []) {
      for (const line of wrap(SUB, text, x + w - x0)) {
        s?.text(x0, baseline(SUB, y, 18.75), line, SUB, { color });
        y += 18.75;
      }
    }
    if (f.left !== undefined) {
      const r = { x: x0, y: y + 6, w: x + w - x0, h: 3 };
      s?.box(r, { r: 2, fill: ['rgba(6,5,4,.42)'], shadow: WELL_IN.slice(0, 2) });
      if (f.left > 0) s?.box({ ...r, w: r.w * f.left }, { r: 2, fill: [{ deg: 90, stops: [[0, '#b07a3a'], [1, LK.gold]] }] });
      y += 9;
    }
    y += gap;
  }
  return y - gap - from;
}

const sessionLine = (s: Session): string => `${s.character} · ${fmtDate(s.startUs)} · ${fmtTime(s.startUs)} · ${fmtDur(s.endUs - s.startUs)}`;
const RATED = ['No rating — the session is still saved', 'One star', 'Two stars', 'Three stars', 'Four stars', 'Five stars'];
const STAR = 'M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z';

/** Rate the session: 0 to 5 by keys and clicks; `save` also keeps one that was not saved. */
export function rateDialog(ui: Ui, s: Session, save: (stars: number) => Promise<void>): Dialog {
  let n = s.saved ? s.rating : 0;
  let busy = false;
  const set = (v: number): void => ((n = Math.max(0, Math.min(5, v))), ui.changed());
  const go = (): void => {
    if (busy) return;
    busy = true;
    void save(n).finally(() => box.done());
  };
  const cancel = (): void => void (busy || box.done());
  const [line, val] = [serif(17), serif(16, false)];
  const box = new Dialog(ui, {
    title: 'Rate the session', wide: 470, cancel, outside: cancel,
    body: {
      high: () => 118,
      draw(p, hots, at, hot) {
        const cx = at.x + at.w / 2;
        p.text(cx, baseline(line, at.y, 23), fit(line, sessionLine(s), at.w), line, { color: LK.dim, anchor: 'middle' });
        const over = Number(/^star-(\d)$/.exec(hot)?.[1] ?? 0);
        for (let i = 1; i <= 5; i++) {
          const r = { x: cx - 131 + (i - 1) * 54, y: at.y + 41, w: 46, h: 46 };
          const lit = i <= n;
          const shape = (more: string): string => `<path transform="translate(${r.x + 5} ${r.y + 5}) scale(1.5)" d="${STAR}" stroke-width="1.2" stroke-linejoin="round" ${more}/>`;
          if (lit) p.raw(shape(`fill="#ffbe5a" stroke="#ffbe5a" opacity=".35" filter="${p.def((id) => `<filter id="${id}" x="-.4" y="-.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="2"/></filter>`)}"`));
          p.raw(shape(lit ? `fill="${LK.gold}" stroke="#fff0cc"` : `fill="#ffe2ba" fill-opacity=".04" stroke="${i <= over ? '#d6b678' : '#8b7a62'}"`));
          hots.push({ id: `star-${i}`, rect: r, cursor: 'pointer', press: () => busy || set(i === n ? 0 : i) });
        }
        p.text(cx, baseline(val, at.y + 99, 19.2), RATED[n]!, val, { color: LK.text, anchor: 'middle' });
      },
    },
    buttons: [{ id: 'dlg-save', label: 'Save', letter: 's', primary: true, enter: true, press: go }, { id: 'dlg-cancel', label: 'Cancel', press: cancel }],
    keys: (name, text) => {
      if (busy) return true;
      if (/^[0-5]$/.test(text)) return set(Number(text)), true;
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[name];
      if (by) return set(n + by), true;
      return text === ' ' && (go(), true);
    },
  });
  return box;
}

/** Delete session: Y or its button; every other key, and a press beside it, leaves the session. */
export function deleteDialog(ui: Ui, s: Session, everywhere: boolean, remove: () => Promise<void>): Dialog {
  let busy = false;
  const go = (): void => {
    if (busy) return;
    busy = true;
    void remove().finally(() => box.done());
  };
  const cancel = (): void => void (busy || box.done());
  const list: Fact[] = [
    { name: 'Character', bits: [[s.character]] }, { name: 'Date', bits: [[fmtLongDate(s.startUs)]] }, { name: 'Time', bits: [[fmtTime(s.startUs)]] },
    { name: 'Duration', bits: [[fmtDurLong(s.endUs - s.startUs)]] }, { name: 'Runs', bits: [[String(s.runs.length)]] },
    ...(s.saved ? [{ name: 'Saved', bits: [[`yes${s.rating > 0 ? ' — ' : ''}`, LK.gold] as Bit] }] : []),
  ];
  const col = nameWide(list);
  const wide = col + 16 + Math.max(...list.map((f) => width(FACT, f.bits[0]![0])), 0) + 1;
  const warn = serif(17);
  const words = everywhere && s.saved ? 'Delete this session? It is deleted on all your devices and in the cloud.' : "This will permanently delete the session's logs and run data. This cannot be undone.";
  const box: Dialog = new Dialog(ui, {
    title: 'Delete session', wide: 470, cancel, outside: cancel,
    body: {
      high: (w) => facts(null, 0, 0, w, list) + 16 + wrap(warn, words, w, true).length * 23,
      draw(p, _hots, at) {
        const w = Math.min(at.w, wide);
        const x = at.x + (at.w - w) / 2;
        const h = facts(p, x, at.y, w, list, 6, col);
        if (s.saved) stars(p, x + col + 16 + width(FACT, 'yes — '), at.y + h - 9.8, 14, s.rating, false);
        wrap(warn, words, at.w, true).forEach((l, i) => p.text(at.x + at.w / 2, baseline(warn, at.y + h + 16 + i * 23, 23), l, warn, { color: LK.danger, anchor: 'middle' }));
      },
    },
    buttons: [{ id: 'dlg-yes', label: 'Yes, delete', letter: 'y', danger: true, press: go }, { id: 'dlg-cancel', label: 'Cancel', press: cancel }],
    keys: (name, text) => {
      if (busy || HELD.test(name)) return true;
      if (text.toLowerCase() === 'y') go();
      else cancel();
      return true;
    },
  });
  return box;
}

function keysDialog(ui: Ui, lists: [string, string][][]): Dialog {
  const [kf, vf] = [mono(13), serif(16, false)];
  const wide = lists.map((l) => [Math.max(...l.map((r) => width(kf, r[0]))), Math.max(...l.map((r) => width(vf, r[1])))] as const);
  const all = wide.reduce((w, [a, b]) => w + a + 18 + b, 0) + 44 * (lists.length - 1);
  const close = (): void => box.done();
  const box: Dialog = new Dialog(ui, {
    title: 'Keys', wide: 560, cancel: close, outside: close,
    body: {
      high: () => 6 + Math.max(...lists.map((l) => l.length)) * 27.6 - 6,
      draw(p, _hots, at) {
        let x = at.x + (at.w - all) / 2;
        lists.forEach((l, i) => {
          l.forEach(([k, v], n) => {
            const by = baseline(vf, at.y + 2 + n * 27.6, 21.6);
            p.text(x, by, k, kf, { color: LK.head });
            p.text(x + wide[i]![0] + 18, by, v, vf, { color: LK.dim });
          });
          x += wide[i]![0] + 18 + wide[i]![1] + 44;
        });
      },
    },
    buttons: [{ id: 'dlg-ok', label: 'OK', primary: true, press: close }],
    keys: (name) => (HELD.test(name) || close(), true),
  });
  return box;
}

// ----------------------------------------------------------------- the page

export class HistoryPage implements Page {
  private all: Session[] | null = null;
  private rows: ReadonlyMap<string, RunCloudRow> = new Map();
  private failed = false;
  private used: { usage: number; quota: number } | null = null;
  private pill: string | null = null;
  private sort: HistorySort = DEFAULT_HISTORY_SORT;
  /** The chosen session, and its place when it is gone. */
  private at = '';
  private place = 0;
  private from = 0;
  private show = 1;
  /** The button the keys are at; null: in the rows. */
  private stop: Act | null = null;
  private busy = false;
  private fetching: { id: string; done: number; total: number } | null = null;
  private gone = false;
  private readonly flash: Flash;
  private readonly parts = new PageParts();
  private readonly off: () => void;

  constructor(private readonly ui: Ui, private readonly scenery: Scenery, private readonly h: HistoryHost, character: string | null = null) {
    this.pill = character;
    this.flash = new Flash(ui);
    // The queue and the sync change where the sessions are.
    this.off = onRunsView(() => this.ui.top === this && void this.reload());
  }

  shown(): void {
    void this.reload();
  }
  private back(): void {
    if (this.busy) return;
    this.gone = true;
    this.off();
    this.flash.clear();
    this.ui.pop(this);
  }
  private go(t: HistoryTab): void {
    if (this.busy || t === 'sessions') return;
    this.back();
    this.h.tab(t);
  }
  async reload(): Promise<void> {
    try {
      const lib = await this.h.library();
      if (!lib) throw new Error('the storage could not be opened');
      const [all, rows] = await Promise.all([lib.listSessions(nowUs(), { remote: true }), lib.cloudRows()]);
      this.all = all;
      this.rows = rows;
      this.failed = false;
      this.used = await lib.estimate();
    } catch (e) {
      this.failed ||= !this.all;
      this.all ??= [];
      this.flash.show(`Could not read the runs: ${why(e)}`, true);
    }
    this.ui.changed();
  }

  private get names(): string[] {
    return pillNames(this.all ?? []);
  }
  private get chosen(): string | null {
    const pill = this.pill?.toLowerCase();
    return this.names.find((n) => n.toLowerCase() === pill) ?? null;
  }
  private list(): Session[] {
    const pill = this.chosen;
    return sortSessions((this.all ?? []).filter((s) => pill === null || s.character === pill), this.sort);
  }
  private index(list: Session[]): number {
    const i = list.findIndex((s) => s.id === this.at);
    return i >= 0 ? i : Math.max(0, Math.min(this.place, list.length - 1));
  }
  private get cur(): Session | undefined {
    const list = this.list();
    return list[this.index(list)];
  }
  private mark(s: Session): SessionMark {
    return runsView().on ? sessionMark(s, this.rows, Date.now()) : null;
  }

  private moveTo(list: Session[], i: number): void {
    this.place = Math.max(0, Math.min(list.length - 1, i));
    this.at = list[this.place]?.id ?? '';
    this.ui.changed();
  }
  private choose(i: number): void {
    const { names } = this;
    const n = Math.max(0, Math.min(names.length, i));
    this.pill = n === 0 ? null : names[n - 1]!;
    this.at = '';
    this.place = this.from = 0;
    this.ui.changed();
  }

  // -------------------------------------------------------------- actions

  private acts(): Act[] {
    return [...(this.h.play ? (['log'] as const) : []), 'stats', 'rate', 'save', ...(this.h.share ? (['share'] as const) : []), 'delete'];
  }
  private no(a: Act): boolean {
    const s = this.cur;
    if (this.busy) return true;
    if (a === 'backup') return !this.all?.length;
    if (a === 'restore') return false;
    if (a === 'save') return !s || s.saved;
    if (a === 'stats') return !s || (this.mark(s)?.kind === 'remote' && this.h.offline());
    if (a === 'share') return !s?.hasLog;
    if (a === 'log') return !s?.hasLog || (this.mark(s)?.kind === 'remote' && this.h.offline());
    return !s;
  }
  private act(a: Act): void {
    const s = this.cur;
    if (this.no(a)) return;
    if (a === 'backup') return this.backup();
    if (a === 'restore') return this.restore();
    if (!s) return;
    if (a === 'share') this.share(s);
    else if (a === 'log') void this.opened(s, (q) => this.h.play?.(q));
    else if (a === 'stats') void this.opened(s, (q) => this.h.stats(q));
    else if (a === 'rate') {
      this.ui.push(rateDialog(this.ui, s, (n) => this.does('Rating failed', async (lib) => {
        await lib.save(s, n);
        return n > 0 ? `Rated ${'★'.repeat(n)}.` : 'Saved, no rating.';
      })));
    } else if (a === 'delete') {
      this.ui.push(deleteDialog(this.ui, s, runsView().on, () => this.does('Delete failed', async (lib) => {
        await lib.remove(s);
        return 'Session deleted.';
      })));
    } else {
      void this.does('Save failed', async (lib) => {
        await lib.save(s);
        return 'Saved.';
      });
    }
  }
  /** The web finds it in the account, so it must have come there. */
  private share(s: Session): void {
    if (!s.saved) return this.flash.show('Save it first: it is shared on the web, which gets the saved sessions.', true);
    const { runs } = sessionCloud(s, this.rows);
    if (runs.some((r) => r.place !== 'up' && r.place !== 'remote' && r.place !== 'fetching')) return this.flash.show('It is not in the account yet. Try again when it is.', true);
    this.h.share?.(s);
    this.flash.show('Share opens in the browser.', false, 4000);
  }
  /** One thing at a time; what came of it is said at the foot. */
  private async does(failed: string, what: (lib: RunLibrary) => Promise<string>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const lib = await this.h.library();
      if (!lib) throw new Error('the storage could not be opened');
      const said = await what(lib);
      await this.reload();
      this.flash.show(said, false, 3000);
    } catch (e) {
      this.flash.show(`${failed}: ${why(e)}`, true);
    } finally {
      this.busy = false;
      this.ui.changed();
    }
  }

  /** Opens it; its runs that are only in the account come here first. */
  private async opened(s: Session, open: (s: Session) => Promise<void> | void): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const lib = await this.h.library();
      if (lib && this.mark(s)?.kind === 'remote') {
        this.fetching = { id: s.id, done: 0, total: 0 };
        this.ui.changed();
        const r = await lib.ensureLocal(s, (done, total) => {
          this.fetching = { id: s.id, done, total };
          this.ui.changed();
        });
        this.fetching = null;
        await this.reload();
        if (!r.ok) return this.flash.show(notFetchedWords(r.why), true);
      }
      if (!this.gone && this.ui.top === this) await open(s);
    } catch (e) {
      this.flash.show(why(e), true);
    } finally {
      this.fetching = null;
      this.busy = false;
      this.ui.changed();
    }
  }

  private path(title: string, question: string, note: string, ok: string, value: string, go: (path: string) => Promise<string>): void {
    let busy = false;
    const run = async (): Promise<void> => {
      const path = box.field!.text.trim();
      if (!path || path.endsWith('/')) return box.fail('Name a file.');
      if (busy) return;
      busy = true;
      // (Many evenings take some seconds.)
      box.note('Working…');
      try {
        const said = await go(path);
        box.done();
        this.flash.show(said, false, 5000);
      } catch (e) {
        box.fail(why(e));
      } finally {
        busy = false;
        box.note(note);
      }
    };
    const cancel = (): void => void (busy || box.done());
    const box: Dialog = new Dialog(this.ui, {
      title, question, note, wide: 620, cancel,
      field: { value, hint: 'a path; Tab fills it in', max: 1000, tab: (t) => completePath(t, (dir) => host.userList(dir)) },
      buttons: [{ id: 'cancel', label: 'Cancel', press: cancel }, { id: 'ok', label: ok, primary: true, enter: true, press: () => void run() }],
    });
    this.ui.push(box);
  }
  private async lib(): Promise<RunLibrary> {
    const lib = await this.h.library();
    if (!lib) throw new Error('The runs could not be read.');
    return lib;
  }
  private backup(): void {
    let over = '';
    this.path('Backup', 'Where should the runs go?', 'Every recorded run that is here, in one file. The web client reads it too.', 'Backup', `~/${backupFileName(new Date())}`, async (path) => {
      if (over !== path && host.userList(path.slice(0, path.lastIndexOf('/') + 1) || '~').includes(path.slice(path.lastIndexOf('/') + 1))) {
        over = path;
        throw new Error('That file is there already. Backup once more to replace it.');
      }
      const blob = await (await this.lib()).backup();
      await saveUserFile(path, new Uint8Array(await blob.arrayBuffer()));
      return `Saved ${path}.`;
    });
  }
  private restore(): void {
    this.path('Restore', 'Which file are the runs in?', 'A backup from here or from the web client. Runs that are here already stay as they are.', 'Restore', '~/', async (path) => {
      const file = await readUserFile(path);
      if (!file) throw new Error('There is no such file.');
      const r = await (await this.lib()).restore(new Blob([file]));
      await this.reload();
      return `Restored ${r.added} runs (${r.skipped} already present).`;
    });
  }
  private help(): void {
    const play = this.h.play;
    this.ui.push(keysDialog(this.ui, [
      [['↑ ↓', 'Move'], ['PgUp PgDn', 'Ten rows'], ['Home End', 'First, last'], ['← →', 'Character'], ...(play ? ([['Enter', 'Run log']] as [string, string][]) : []), ['Tab', 'Buttons'], ['1 2 3', 'The tabs'], ['?', 'This list'], ['Esc', 'Back']],
      [...this.acts(), 'backup' as const, 'restore' as const].map((a) => [ACTS[a].letter.toUpperCase(), ACTS[a].label]),
    ]));
  }

  // ----------------------------------------------------------------- keys

  key(name: string, text: string): void {
    if (this.busy) return;
    const list = this.list();
    const i = this.index(list);
    this.ui.changed();
    if (name === 'Escape') return this.back();
    if (text === '?') return this.help();
    const tab = tabOfKey(text);
    if (tab) return this.go(tab);
    const a = (Object.keys(ACTS) as Act[]).find((k) => ACTS[k].letter === text.toLowerCase());
    if (a && (a !== 'log' || this.h.play) && (a !== 'share' || this.h.share)) return this.act(a);
    const ring = [...this.acts(), 'backup' as const, 'restore' as const].filter((k) => !this.no(k));
    if (name === 'Tab' || name === 'Shift+Tab') return void (this.stop = this.stop ? null : ((name === 'Tab' ? ring[0] : ring.at(-1)) ?? null));
    const enter = ['Enter', 'NumpadEnter', 'Space'].includes(name) || text === ' ';
    if (this.stop) {
      const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[name];
      const at = Math.max(0, ring.indexOf(this.stop));
      if (by) this.stop = ring[Math.max(0, Math.min(ring.length - 1, at + by))] ?? null;
      else if (enter) this.act(this.stop);
      return;
    }
    const to = { ArrowUp: i - 1, ArrowDown: i + 1, PageUp: i - 10, PageDown: i + 10, Home: 0, End: list.length - 1 }[name];
    if (to !== undefined) return this.moveTo(list, to);
    if (name === 'ArrowLeft' || name === 'ArrowRight') {
      const pill = this.chosen;
      return this.choose((pill === null ? 0 : this.names.indexOf(pill) + 1) + (name === 'ArrowLeft' ? -1 : 1));
    }
    if (enter && this.h.play) this.act('log');
  }

  // -------------------------------------------------------------- drawing

  draw(v: View): Drawn {
    const { parts } = this;
    const d = nothing();
    d.sheets.push(...this.scenery.sheets(v, 'none'));
    const m = Math.round(Math.max(12, Math.min(28, v.w * 0.019)));
    const w = Math.min(HISTORY_MAX_W, v.w - 2 * m);
    const b = { x: Math.round((v.w - w) / 2), y: m, w, h: v.h - 2 * m };
    // The light and the shadow round the box: soft, so in a few px.
    d.sheets.push({ id: 'hist-halo', z: 5, rect: { x: 0, y: 0, w: v.w, h: v.h }, res: 1 / 8, svg: new Svg({ x: 0, y: 0, w: v.w, h: v.h }).box(b, { r: 5, shadow: [{ blur: 46, spread: -8, color: 'rgba(255,170,90,.24)' }, { y: 30, blur: 80, spread: -12, color: 'rgba(0,0,0,.85)' }] }).toString() });
    parts.box(d, 'hist-box', 6, b, 'History', v, 'rgba(19,17,13,.84)');
    const low = v.h <= 780;
    const at = { x: b.x + 31, y: b.y + 53 + TABS_H, w: b.w - 62 };
    const foot = b.y + b.h - 64;
    const list = this.list();
    const i = this.index(list);
    const s = list[i];

    this.head(d, b, at);
    drawTabs(d, parts, this.ui, b, 'sessions', (t) => this.go(t));
    const top = at.y + 36 + (low ? 10 : 16);
    const tight = at.w < 680;
    const mid = !tight && at.w <= 1040;
    const [gap, card] = tight ? [0, at.w] : mid ? [18, 250] : [26, 290];
    // A narrow page has its card, which is then low, under the rows.
    const under = tight ? 112 : 0;
    const wide = tight ? at.w : Math.min(800, at.w - gap - card);
    const x = tight ? at.x : at.x + (at.w - wide - gap - card) / 2;
    this.table(d, { x, y: top, w: wide, h: foot - 12 - top - under }, list, i, mid, tight);
    if (tight) this.strip(d, { x, y: foot - 12 - under + 10, w: wide, h: under - 10 }, s);
    else this.card(d, { x: x + wide + gap, y: top, w: card, h: foot - 12 - top }, s, low);
    this.foot(d, { x: at.x, y: foot, w: at.w, h: 41 });
    return d;
  }

  private head(d: Drawn, b: Rect, at: { x: number; y: number; w: number }): void {
    const { names, ui } = this;
    const pill = this.chosen;
    this.parts.put(d, ui, 'hist-head', 7, { x: b.x + 8, y: b.y + 10, w: b.w - 16, h: at.y + 38 - b.y - 10 }, [names, pill], (s, hots) => {
      backButton(s, hots, b, ui.hot, () => this.back());
      // More characters than there is room for: those about the chosen one.
      const all = ['All', ...names];
      const is = pill === null ? 0 : names.indexOf(pill) + 1;
      const wide = (l: string[]): number => l.reduce((w, n) => w + width(PILL, n) + 28, 0) + 2 * (l.length - 1) + 8;
      let [p, q] = [0, all.length];
      while (q - p > 1 && wide(all.slice(p, q)) > at.w - 96) is - p > q - 1 - is ? p++ : q--;
      const shown = all.slice(p, q);
      seg(s, hots, at.x + (at.w + wide(shown)) / 2, at.y, shown.map((n, k) => ({ id: `pill-${p + k}`, label: n, on: p + k === is, press: () => this.choose(p + k) })), ui.hot, false, 0);
      iconButton(s, hots, at.x + at.w - 28, at.y + 4, 'keys', 'help', ui.hot, () => this.help());
    });
  }

  private table(d: Drawn, r: Rect, list: Session[], cur: number, mid: boolean, tight: boolean): void {
    const { ui, parts } = this;
    const inner = r.w - 36 - 10;
    const fixed = tight ? [96, 0, 0, 62, 66] : mid ? [96, 50, 58, 72, 76] : [112, 64, 76, 96, 100];
    const shown = fixed.filter((w) => w > 0);
    const first = Math.max(60, inner - shown.reduce((a, w) => a + w, 0) - GAP * shown.length);
    // Where each column begins, and its width; those a narrow page leaves out have none.
    let x = r.x + 18;
    const cols = [first, ...fixed].map((w) => {
      const c = { x, w };
      if (w > 0) x += w + GAP;
      return c;
    });
    const hf = display(10.5, 0.22);
    parts.put(d, ui, 'hist-heads', 7, { x: r.x, y: r.y - 4, w: r.w, h: 25 }, [cols, this.sort], (s, hots) => {
      HEADS.forEach(([key, name], k) => {
        const c = cols[k]!;
        if (!c.w) return;
        const on = this.sort.key === key;
        const id = `sort-${key}`;
        const text = name.toUpperCase();
        s.text(c.x, baseline(hf, r.y, 10.5), text, hf, { color: on || ui.hot === id ? LK.text : LK.dim });
        if (on) {
          const [ax, ay] = [c.x + width(hf, text) + 3, r.y + 3];
          s.raw(`<path d="M${ax} ${ay + (this.sort.dir < 0 ? 0 : 6)}h6l-3 ${this.sort.dir < 0 ? 6 : -6}z" fill="${LK.text}"/>`);
        }
        hots.push({ id, rect: { x: c.x, y: r.y - 4, w: c.w, h: 20 }, press: () => ((this.stop = null), (this.sort = nextHistorySort(this.sort, key)), ui.changed()) });
      });
      s.raw(`<rect x="${r.x}" y="${r.y + 18.5}" width="${r.w}" height="1" fill="${LK.rule}"/>`);
    });
    const top = r.y + 19.5;
    const high = r.h - 19.5;
    const n = (this.show = Math.max(1, Math.min(Math.max(1, list.length), Math.floor(high / ROW))));
    if (cur !== this.seen) {
      // The chosen one is seen; the wheel may leave it.
      this.seen = cur;
      if (cur < this.from) this.from = cur;
      if (cur >= this.from + n) this.from = cur - n + 1;
    }
    this.from = Math.max(0, Math.min(this.from, list.length - n));
    // (Under the rows, for the wheel beside them.)
    d.hots.push({ id: 'rows', cursor: 'default', rect: { x: r.x, y: top, w: r.w, h: high }, wheel: (k) => this.wheel(k) });
    list.slice(this.from, this.from + n).forEach((s, k) => this.row(d, { x: r.x, y: top + k * ROW, w: r.w - 10, h: ROW }, k, s, this.from + k, cur, cols, k === n - 1 || this.from + k === list.length - 1));
    const more = list.length - n;
    if (more > 0) {
      const h = Math.max(24, (high * n) / list.length);
      const bar = { x: r.x + r.w - 7, y: top + ((high - h) * this.from) / more, w: 6, h };
      parts.put(d, ui, 'hist-bar', 7, bar, 0, (s) => s.box(bar, { r: 3, fill: ['rgba(255,214,160,.22)'] }));
    }
    const note = this.all === null ? 'Loading…' : this.failed ? 'The runs could not be read.' : list.length ? '' : 'No runs recorded yet.';
    if (note) parts.put(d, ui, 'hist-note', 7, { x: r.x, y: top + 60, w: r.w, h: 40 }, note, (s) => s.text(r.x + r.w / 2, baseline(serif(19), top + 70, 26.6), note, serif(19), { color: LK.dim, anchor: 'middle' }));
  }
  private seen = -1;
  private wheel(k: number): void {
    this.from = Math.max(0, Math.min(this.list().length - this.show, this.from + Math.sign(k) * Math.min(3, Math.ceil(Math.abs(k)))));
    this.ui.changed();
  }

  private row(d: Drawn, r: Rect, slot: number, s: Session, i: number, cur: number, cols: { x: number; w: number }[], last: boolean): void {
    const on = i === cur;
    const lit = on && !this.stop;
    const m = this.mark(s);
    const offline = this.h.offline();
    const tag = markTag(m, { offline });
    const tone = expiryTone(s);
    const values = [s.character, fmtDate(s.startUs), fmtTime(s.startUs), fmtDur(s.endUs - s.startUs), expiresText(s)];
    this.parts.put(d, this.ui, `hist-row-${slot}`, 7, r, [s.id, values, tone, s.saved, s.rating, tag, offline, on, lit, last, cols], (p, hots) => {
      const color = lit ? LK.on : on ? '#d8c9ad' : LK.item;
      const shadow = lit ? [{ blur: 10, color: 'rgba(255,196,128,.28)' }] : [];
      if (!last) p.raw(`<rect x="${r.x}" y="${r.y + ROW - 1}" width="${r.w}" height="1" fill="${LK.rule}"/>`);
      if (lit) p.box({ x: r.x + 4, y: r.y + 12.5, w: 2, h: 16 }, { r: 1, fill: [LK.skOn] });
      const put = (): void => {
        const nf = display(15.5, 0.08);
        const tf = serif(14);
        const name = fit(nf, values[0]!, cols[0]!.w);
        const by = baseline(nf, r.y + 10.7, 18.6);
        p.text(cols[0]!.x, by, name, nf, { color, shadow });
        const room = cols[0]!.w - width(nf, name) - 10;
        if (tag && room > 40) p.text(cols[0]!.x + width(nf, name) + 10, by, fit(tf, tag, room), tf, { color: m?.kind === 'local' ? LK.soon : LK.dim });
        const nums = figures(17);
        for (const k of [1, 2, 3]) if (cols[k]!.w) p.text(cols[k]!.x, baseline(nums, r.y + 9.8, 20.4), values[k]!, k === 1 ? { ...nums, track: -0.02 } : nums, { color, shadow });
        const ef = serif(16, false);
        // (A browser without that weight draws the letters fatter.)
        const fat = tone === 'saved' ? [0.25, 0.5].map((x) => ({ x, color: LK.gold })) : [];
        p.text(cols[4]!.x, baseline(ef, r.y + 10.4, 19.2), values[4]!, ef, { color: tone === 'saved' ? LK.gold : tone === 'soon' ? LK.soon : on ? '#c7b9a2' : LK.dim, shadow: [...fat, ...shadow] });
        if (s.saved) stars(p, cols[5]!.x, r.y + 20.5, cols[5]!.w < 90 ? 12.4 : 14, s.rating, false);
      };
      if (m?.kind === 'remote' && offline && !on) p.group('opacity=".55"', put);
      else put();
      hots.push({
        id: `row-${slot}`, rect: r, wheel: (k) => this.wheel(k),
        press: (_x, _y, clicks) => {
          this.stop = null;
          const list = this.list();
          this.moveTo(list, list.findIndex((q) => q.id === s.id));
          if (clicks === 2 && this.h.play) this.act('log');
        },
      });
    });
  }

  private facts(s: Session): Fact[] {
    const m = this.mark(s);
    const n = s.runs.length;
    const deeds = sessionDeeds(s);
    const q = deeds && deedsParts(deeds);
    const note = m?.kind === 'remote' ? logNote(m.bytes, this.h.offline()) : null;
    return [
      { name: 'Duration', bits: [[`${fmtDurLong(s.endUs - s.startUs)} `], [`· ${n} run${n === 1 ? '' : 's'}`, LK.dim]] },
      { name: 'Deeds', bits: q ? [[q.kills], ...(q.pvp ? ([[' · '], [q.pvp, '#e0915a']] as Bit[]) : []), ...(q.deaths ? ([[' · '], [q.deaths, '#e06c6c']] as Bit[]) : [])] : [['Not recorded', LK.faint]] },
      s.saved || s.expiresDays === null
        ? { name: 'Kept', bits: [['Saved', LK.gold]], stars: s.rating, ...(m?.kind === 'local' ? { under: [[keptNote(m.why), LK.soon]] as [string, string][] } : {}) }
        : { name: 'Kept', bits: [[expiresInText(s.expiresDays)]], left: expiryLeft(s.expiresDays) },
      { name: 'Log', bits: note ? [[note.line]] : s.hasLog ? [['Captured text']] : [['No text captured', LK.faint]], ...(note ? { under: [[note.sub, this.h.offline() ? LK.soon : LK.dim]] as [string, string][] } : {}) },
    ];
  }
  private button(a: Act, more: Partial<Button> = {}): Button {
    return { ...ACTS[a], id: `act-${a}`, disabled: this.no(a), selected: this.stop === a, ...(a === 'log' ? { primary: true } : a === 'delete' ? { danger: true } : {}), press: () => ((this.stop = null), this.act(a)), ...more };
  }
  /** What the buttons look like, for the parts' states. */
  private state(list: Act[]): unknown {
    return list.map((a) => [a, this.no(a), this.stop === a]);
  }

  private card(d: Drawn, r: Rect, s: Session | undefined, low: boolean): void {
    const { ui } = this;
    const acts = this.acts();
    const list = s ? this.facts(s) : [];
    const [px, py] = low ? [16, 14] : [20, 20];
    const x = r.x + px;
    const w = r.w - 2 * px;
    const [nf, lf, wf] = [display(low ? 21 : 24, 0.08), display(10, 0.24), serif(low ? 16 : 17)];
    const [step, gap] = low ? [35, 3] : [42, 6];
    const when = s ? wrap(wf, `${fmtLongDate(s.startUs)} · ${fmtTime(s.startUs)}`, w) : [];
    const line = wf.size * 1.3;
    const load = this.fetching?.id === s?.id ? this.fetching : null;
    const empty = this.all === null ? '' : this.all.length === 0 ? 'Recorded sessions show here. Restore brings back a backup.' : 'No session chosen.';
    const level = s?.level;
    const headH = nf.size + (level === undefined ? 0 : 17);
    const kvH = s ? facts(null, x, 0, w, list, gap) : 0;
    const h = s ? py + headH + (low ? 18 : 26) + when.length * line + kvH + (low ? 12 : 18) + (load ? 41 : 0) + acts.length * step - (low ? 6 : 8) + (low ? 12 : 18) : 48 + 3 * 24;
    const b = { ...r, h: Math.min(r.h, Math.round(h)) };
    this.parts.put(d, ui, 'hist-card', 7, { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 6 }, [s?.id, s?.character, level, when, list, this.state(acts), load, empty, low], (p, hots) => {
      p.box(b, { r: 6, fill: [{ deg: 180, stops: [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }], shadow: [{ y: 1, color: 'rgba(255,207,143,.12)', inset: true }, { spread: 1, color: 'rgba(255,207,143,.04)', inset: true }, { y: 1, blur: 3, color: 'rgba(0,0,0,.5)' }] });
      if (!s) {
        const f = serif(17);
        wrap(f, empty, w - 12, false).forEach((l, i) => p.text(b.x + b.w / 2, baseline(f, b.y + 24 + i * 23.8, 23.8), l, f, { color: LK.dim, anchor: 'middle' }));
        return;
      }
      let y = b.y + py;
      p.text(x, baseline(nf, y, nf.size), fit(nf, s.character, w), nf, { color: LK.head });
      if (level !== undefined) p.text(x, baseline(lf, y + nf.size + 7, 10), `LEVEL ${level}`, lf, { color: LK.dim });
      y += headH + (low ? 8 : 12);
      for (const l of when) p.text(x, baseline(wf, y, line), l, wf, { color: LK.dim }), (y += line);
      y += low ? 10 : 14;
      y += facts(p, x, y, w, list, gap) + (low ? 12 : 18);
      if (load) {
        p.box({ x, y: y + 6, w, h: 2 }, { r: 1, fill: ['rgba(222,237,241,.16)'], shadow: [{ spread: 1, color: 'rgba(0,0,0,.3)' }] });
        if (load.total > 0) p.box({ x, y: y + 6, w: w * Math.min(1, load.done / load.total), h: 2 }, { r: 1, fill: [{ deg: 90, stops: [[0, '#4c777b'], [0.7, '#a2c4c8'], [1, '#deedf1']] }] });
        const f = serif(14);
        p.text(x + w / 2, baseline(f, y + 17, 17), fit(f, fetchLine(load.done, load.total), w), f, { color: 'rgba(226,236,238,.78)', anchor: 'middle' });
        y += 41;
      }
      for (const a of acts) button(p, hots, x, y, this.button(a, { min: w, left: true, small: low }), ui.hot), (y += step);
    });
  }

  /** The card of a narrow page. */
  private strip(d: Drawn, r: Rect, s: Session | undefined): void {
    const { ui } = this;
    const acts = this.acts();
    this.parts.put(d, ui, 'hist-card', 7, r, [s?.id, s && [s.saved, s.rating, s.expiresDays], this.state(acts), this.fetching], (p, hots) => {
      p.raw(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${LK.rule}"/>`);
      if (!s) return;
      const nf = display(17, 0.08);
      const f = serif(15.5);
      const name = fit(nf, s.character, r.w / 2);
      p.text(r.x + 4, baseline(nf, r.y + 12, 20), name, nf, { color: LK.head });
      const x = r.x + 4 + width(nf, name) + 10;
      const load = this.fetching;
      p.text(x, baseline(nf, r.y + 12, 20), fit(f, load ? fetchLine(load.done, load.total) : `${fmtLongDate(s.startUs)} · ${fmtTime(s.startUs)} · ${fmtDurLong(s.endUs - s.startUs)}`, r.x + r.w - x), f, { color: LK.dim });
      const kept = s.saved ? 'Saved' : expiresInText(s.expiresDays ?? 0);
      p.text(r.x + 4, baseline(f, r.y + 36, 20), kept, f, { color: s.saved ? LK.gold : LK.text });
      let bx = r.x;
      for (const a of acts) {
        const q = this.button(a, { small: true });
        if (bx + buttonWidth(q) <= r.x + r.w) bx += button(p, hots, bx, r.y + 66, q, ui.hot).w + 6;
      }
    });
  }

  private foot(d: Drawn, r: Rect): void {
    const { ui, flash } = this;
    const room = storageLine(this.used, runsView().on ? runsView().cloud : null, fmtBytes) ?? storageText(this.used);
    this.parts.put(d, ui, 'hist-foot', 7, { ...r, h: 48 }, [room, flash.text, flash.bad, this.state(['backup', 'restore'])], (p, hots) => {
      p.raw(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${LK.rule}"/>`);
      let x = r.x;
      for (const a of ['backup', 'restore'] as const) x += button(p, hots, x, r.y + 13, this.button(a, { small: true }), ui.hot).w + 10;
      const rf = serif(14);
      const right = r.x + r.w - width(rf, room);
      // What is done is said, where there is no room for both.
      const ff = serif(15);
      const both = right - x - 32 > width(ff, flash.text);
      if (!flash.text || both) p.text(right, baseline(rf, r.y + 20, 14), room, rf, { color: LK.faint });
      const [a, z] = [x + 6, flash.text && !both ? r.x + r.w : right - 16];
      // (No font here has the star.)
      const text = flash.text.replace(/ (★+)\.$/, ' ');
      const n = flash.text.length - text.length - 1;
      const said = fit(ff, text, z - a);
      const wide = width(ff, said) + (n > 0 ? n * 15.7 : 0);
      const at = a + Math.max(0, (z - a - wide) / 2);
      if (said) p.text(at, baseline(ff, r.y + 18, 18), said, ff, { color: flash.bad ? LK.flashFail : LK.flash, shadow: [{ blur: 10, color: flash.bad ? 'rgba(255,80,50,.45)' : 'rgba(255,140,50,.6)' }, { y: 1, blur: 2, color: '#000' }] });
      if (n > 0) for (let k = 0; k < n; k++) star(p, at + width(ff, said) + 7 + k * 15.7, r.y + 27.5, 6, LK.flash);
    });
  }
}
