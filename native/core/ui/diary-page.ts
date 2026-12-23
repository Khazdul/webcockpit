// History's Diary (src/chrome/frames/credits.tsx, credits.css): the deeds of
// every character as a book, or of those chosen above it. The words are the
// web's (src/share/chronicle.ts). A browser lays the pages out there;
// here each chapter is cut into lines, and the lines into pages.
//
// Not as the web's: a page turns at once, and the Spotlights tab's filter has
// no say here.

import type { RunLibrary } from '../../../src/runs/library';
import { type BookChapter, type BookDeed, type ChronicleBook, type ChronicleRun, chronicleBook } from '../../../src/share/chronicle';
import { OPEN_FILTERS } from '../../../src/share/spotlights';
import type { Chosen } from './chosen';
import { CloudCount, type HistoryTab, TABS_H, drawTabs, orn, tabOfKey } from './history-tabs';
import { type Drawn, PageParts, nothing } from './kit';
import { type Button, LK, backButton, button, buttonWidth } from './lantern';
import { type Chip, pills, pillsWidth } from './spotlights-page';
import type { Scenery } from './start';
import { type Font, type Rect, Svg, baseline, caps, display, serif, width, wrap } from './svg';
import type { Page, Ui, View } from './ui';

export interface DiaryHost {
  library(): Promise<RunLibrary | null>;
  characters: Chosen;
  tab(t: HistoryTab): void;
}
const TEXT = {
  loading: 'Loading…',
  error: 'The chronicle could not be read.',
  no_data: 'No chronicle yet. Your tale is written as you play: kills, deaths, level-ups and achievements each earn a line. Come back once you have made some history.',
} as const;

// ---------------------------------------------------------------- the pages

/** What stands on a page, from its top. */
interface Piece {
  y: number;
  h: number;
  draw(s: Svg, x: number, y: number, w: number): void;
}
export interface BookPages {
  pages: Piece[][];
  /** Each chapter's first page. */
  starts: number[];
}
const PROSE = serif(19, false);
const DATE: Font = { ...caps(19, 0.04) };
const LINE = 30.4;
const PARA = 13.3;
type Word = { text: string; f: Font; color: string; space: number };

/** A deed's lines: its date in small capitals, then the sentence. `inset`: how far the first lines stand in, and how many do. */
function deedLines(d: BookDeed, w: number, inset: { by: number; lines: number }, cut = 0): { words: Word[]; x: number }[] {
  const of = (text: string, f: Font, color: string): Word[] => text.split(/\s+/).filter(Boolean).map((t) => ({ text: t, f, color, space: width(f, ' ') }));
  // (The first letter is the drop cap's.)
  const words = [...of(d.date.slice(cut), DATE, LK.head), ...of(d.rest, PROSE, LK.text)];
  const lines: { words: Word[]; x: number }[] = [{ words: [], x: inset.by }];
  let at = inset.by;
  for (const v of words) {
    const line = lines.at(-1)!;
    const wide = width(v.f, v.text);
    const gap = line.words.length ? line.words.at(-1)!.space : 0;
    if (line.words.length && at + gap + wide > w) {
      at = lines.length < inset.lines ? inset.by : 0;
      lines.push({ words: [v], x: at });
      at += wide;
    } else {
      line.words.push(v);
      at += gap + wide;
    }
  }
  return lines;
}

/** The metal of the wordmark's inlay, in a letter. */
function dropCap(s: Svg, x: number, y: number, letter: string, f: Font): void {
  const top = y - f.size * 0.72;
  const fill = s.def((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${y + 2}"><stop offset="0" stop-color="#d4ecee"/><stop offset=".22" stop-color="#7eaeb2"/><stop offset=".48" stop-color="#2c4e51"/><stop offset=".6" stop-color="#4c777b"/><stop offset=".75" stop-color="#a2c4c8"/><stop offset="1" stop-color="#20383a"/></linearGradient>`);
  const one = (dy: number, color: string): string => `<text x="${x}" y="${y + dy}" font-family="${f.family}" font-size="${f.size}" font-weight="700" fill="${color}">${letter}</text>`;
  s.raw(one(1, 'rgba(0,0,0,.9)') + one(0, fill));
}

/** Cuts the book into pages `w` by `h`. */
export function bookPages(book: ChronicleBook, w: number, h: number): BookPages {
  const pages: Piece[][] = [];
  const starts: number[] = [];
  book.chapters.forEach((ch, i) => {
    starts.push(pages.length);
    let page: Piece[] = [];
    pages.push(page);
    let y = 0;
    const turn = (): void => {
      pages.push((page = []));
      y = 0;
    };
    const put = (high: number, draw: Piece['draw']): void => {
      page.push({ y, h: high, draw });
      y += high;
    };
    if (i === 0) {
      const f = serif(22);
      const lines = wrap(f, book.opening, w * 0.88, true);
      y += w * 0.04;
      put(lines.length * 33, (s, x, top) => lines.forEach((l, k) => s.text(x + w / 2, baseline(f, top + k * 33, 33), l, f, { color: '#e6d4b4', anchor: 'middle' })));
      y += 22;
      put(9, (s, x, top) => orn(s, x + w / 2, top, Math.min(260, w * 0.6)));
    }
    // (A title is not cut: in a low window it goes to a page of its own.)
    let high = 0;
    title(ch, w, (by) => (high += by), (by) => (high += by));
    if (y > 0 && y + high > h) turn();
    title(ch, w, put, (by) => (y += by));
    ch.deeds.forEach((d, j) => {
      const first = j === 0;
      const cap = display(61.75);
      const letter = first ? (d.date || d.rest.trim())[0] ?? '' : '';
      const by = first ? width(cap, letter) + 6.2 : 26.6;
      const lines = deedLines(first && !d.date ? { ...d, rest: d.rest.trim().slice(1) } : d, w, { by, lines: first ? 2 : 1 }, first && d.date ? 1 : 0);
      // At least two lines of a deed stand together, at the foot of a page and at the top of the next; the first is whole.
      const least = first ? Math.max(2, lines.length) : Math.min(2, lines.length);
      let from = 0;
      while (from < lines.length) {
        const left = lines.length - from;
        let n = Math.min(left, Math.floor((h - y + 0.01) / LINE));
        if (left - n === 1 && n > 2) n--;
        // (The first letter is two lines high whatever stands beside it.)
        if ((n < Math.min(least, left) || (first && from === 0 && h - y < 2 * LINE)) && y > 0) {
          turn();
          continue;
        }
        n = Math.max(1, n);
        const some = lines.slice(from, from + n);
        const top0 = first && from === 0;
        put(Math.max(n, top0 ? 2 : 1) * LINE, (s, x, top) => {
          if (top0) dropCap(s, x, top + 2 * LINE - 9.5, letter, cap);
          some.forEach((l, k) => {
            let at = x + l.x;
            const base = baseline(PROSE, top + k * LINE, LINE);
            for (const v of l.words) {
              s.text(at, base, v.text, v.f, { color: v.color });
              at += width(v.f, v.text) + v.space;
            }
          });
        });
        from += n;
        if (from < lines.length) turn();
      }
      y += PARA;
    });
    if (i < book.chapters.length - 1) return;
    const f = display(26, 0.24);
    if (y - PARA + 56 + 26 > h) turn();
    else y += 56 - PARA;
    put(26, (s, x, top) => s.text(x + w / 2, baseline(f, top, 26), book.end, f, { color: '#e2cba2', anchor: 'middle', shadow: ENGRAVED }));
  });
  return { pages, starts };
}
const ENGRAVED = [{ y: -1, color: '#000' }, { y: 1, color: 'rgba(255,226,180,.3)' }];

/** The words of a chapter's title, small round its name, and the ornament. */
function title(ch: BookChapter, w: number, put: (h: number, draw: Piece['draw']) => void, skip: (by: number) => void): void {
  const role = display(12.5, 0.3);
  const comma = ch.post.startsWith(',');
  const post = comma ? ch.post.slice(1).trim() : ch.post;
  const words = (t: string): void => {
    for (const l of wrap(role, t.toUpperCase(), w)) put(18.75, (s, x, y) => s.text(x + w / 2, baseline(role, y, 18.75), l, role, { color: LK.dim, anchor: 'middle' }));
  };
  skip(w * 0.06);
  if (ch.pre) words(ch.pre);
  skip(6);
  const name = `${ch.name}${comma ? ',' : ''}`;
  let f = display(38, 0.12);
  if (width(f, name) > w) f = display((38 * w) / width(f, name), 0.12);
  put(41.8, (s, x, y) => s.text(x + w / 2, baseline(f, y, 41.8), name, f, { color: '#ddc59c', anchor: 'middle', shadow: ENGRAVED }));
  skip(4);
  if (post) words(post);
  skip(30);
  put(9, (s, x, y) => orn(s, x + w / 2, y, 120));
  skip(26);
}

// ----------------------------------------------------------------- the page

type State = { kind: keyof typeof TEXT } | { kind: 'book'; book: ChronicleBook };

export class DiaryPage implements Page {
  private state: State = { kind: 'loading' };
  private runs: ChronicleRun[] = [];
  /** The characters with something told of them. */
  private names: readonly string[] = [];
  /** The choice the keys are at (Tab), or -1. */
  private cur = -1;
  /** The left page shown. */
  private at = 0;
  /** Which telling this is: its pages are painted anew. */
  private telling = 0;
  private laid: { key: string; per: 1 | 2; book: BookPages } | null = null;
  private gone = false;
  private readonly parts = new PageParts();
  private readonly count: CloudCount;

  constructor(private readonly ui: Ui, private readonly scenery: Scenery, private readonly h: DiaryHost) {
    this.count = new CloudCount(ui, () => h.library(), () => void this.load());
    void this.load();
  }
  private async load(): Promise<void> {
    try {
      const lib = await this.h.library();
      if (!lib) throw new Error('the storage could not be opened');
      this.runs = await Promise.all((await lib.store.listRuns()).map(async (meta) => ({ meta, events: await lib.events([meta.runId]) })));
      this.names = (chronicleBook(this.runs, OPEN_FILTERS)?.chapters ?? []).map((c) => c.name).sort((a, b) => a.localeCompare(b));
      this.write();
    } catch {
      this.state = { kind: 'error' };
    }
    this.laid = null;
    if (!this.gone) this.ui.changed();
  }
  private write(): void {
    const book = chronicleBook(this.runs, this.h.characters.over(OPEN_FILTERS, this.names));
    this.state = book ? { kind: 'book', book } : { kind: 'no_data' };
    this.laid = null;
    this.telling++;
  }
  /** All (0) or a name: the book is told again, from its beginning. */
  private choose(i: number): void {
    this.h.characters.press(i ? this.names[i - 1]! : null, this.names);
    this.write();
    this.at = 0;
    this.ui.changed();
  }
  private leave(): void {
    if (this.gone) return;
    this.gone = true;
    this.count.close();
    this.ui.pop(this);
  }
  private go(t: HistoryTab): void {
    if (t === 'diary') return;
    this.leave();
    this.h.tab(t);
  }

  private turn(to: number): void {
    const { laid } = this;
    if (!laid) return;
    const last = laid.book.pages.length - 1;
    this.at = Math.floor(Math.max(0, Math.min(last, to)) / laid.per) * laid.per;
    this.ui.changed();
  }
  /** The last chapter that begins on what is shown, or the one it is in. */
  private get chapter(): number {
    const { laid } = this;
    return laid ? Math.max(0, laid.book.starts.filter((p) => p <= this.at + laid.per - 1).length - 1) : 0;
  }
  private step(by: 1 | -1): void {
    this.turn(this.at + by * (this.laid?.per ?? 1));
  }

  key(name: string, text: string): void {
    if (name === 'Escape') return this.leave();
    const tab = tabOfKey(text);
    if (tab) return this.go(tab);
    const { laid } = this;
    if (!laid) return;
    if (name === 'Tab' || name === 'Shift+Tab') {
      const n = this.names.length + 1;
      this.cur = name === 'Tab' ? (this.cur + 1) % n : (Math.max(0, this.cur) + n - 1) % n;
      return this.ui.changed();
    }
    if ((name === 'Enter' || name === 'NumpadEnter') && this.cur >= 0) return this.choose(this.cur);
    const k = text.toLowerCase();
    if (text === ' ' || k === 'n' || name === 'ArrowRight' || name === 'PageDown') return this.step(1);
    if (k === 'p' || name === 'ArrowLeft' || name === 'PageUp') return this.step(-1);
    if (name === 'Home') return this.turn(0);
    if (name === 'End') return this.turn(laid.book.pages.length - 1);
    if (name === 'ArrowUp') return this.turn(laid.book.starts[this.chapter - 1] ?? 0);
    if (name === 'ArrowDown') {
      const to = laid.book.starts[this.chapter + 1];
      if (to !== undefined) this.turn(to);
    }
  }

  draw(v: View): Drawn {
    const { parts, ui, state } = this;
    const d = nothing();
    d.sheets.push(...this.scenery.sheets(v, 'none'));
    const m = Math.round(Math.max(12, Math.min(28, v.w * 0.019)));
    const b = { x: m, y: m, w: Math.round(v.w - 2 * m), h: Math.round(v.h - 2 * m) };
    parts.box(d, 'hist-box', 6, b, 'History', v, 'rgba(19,17,13,.84)');
    const at = { x: b.x + 31, y: b.y + 53 + TABS_H, w: b.w - 62 };
    const foot = b.y + b.h - 64;
    const on = this.h.characters.on(this.names);
    const chips = [null, ...this.names].map((n, i): Chip => ({ id: `diary-char-${i}`, label: n ?? 'All', on: n === null ? !on.length : on.includes(n), sel: this.cur === i, press: () => this.choose(i) }));
    const lines: Chip[][] = [[]];
    for (const c of this.names.length ? chips : []) (lines.at(-1)!.length && pillsWidth([...lines.at(-1)!, c]) > at.w ? lines[lines.push([]) - 1]! : lines.at(-1)!).push(c);
    const top = at.y + 2 + lines.length * 46;
    const high = Math.min(1000, foot - 12 - top);
    const wide = Math.min(state.kind === 'book' ? 1180 : 620, at.w);
    const r = { x: Math.round(b.x + (b.w - wide) / 2), y: Math.round(top + (foot - 12 - top - high) / 2), w: wide, h: Math.round(high) };
    const per = wide < 640 || state.kind !== 'book' ? 1 : 2;

    if (state.kind === 'book') {
      const [g, up, down] = wide < 640 ? [56, 26, 48] : [84, 46, 64];
      const [pw, ph] = [wide / per - g, high - up - down];
      const key = `${pw}|${ph}`;
      if (this.laid?.key !== key) {
        // Another size: the chapter stays, and about the place in it.
        const was = this.laid;
        const ch = this.chapter;
        const off = was ? this.at - was.book.starts[ch]! : 0;
        this.laid = { key, per, book: bookPages(state.book, pw, ph) };
        if (was) this.turn(this.laid.book.starts[ch]! + off);
        else this.turn(this.at);
      }
      this.pages(d, r, g, up, pw);
    } else this.note(d, r, state.kind);

    parts.put(d, ui, 'hist-head', 7, { x: b.x + 8, y: b.y + 10, w: b.w - 16, h: top - 8 - b.y - 10 }, [on, this.names, this.cur], (s, hots) => {
      backButton(s, hots, b, ui.hot, () => this.leave());
      if (this.names.length) lines.forEach((l, i) => pills(s, hots, at.x + (at.w - pillsWidth(l)) / 2, at.y + i * 46, l, ui.hot));
    });
    drawTabs(d, parts, ui, b, 'diary', (t) => this.go(t));

    const n = this.laid?.book.pages.length ?? 0;
    const [no, end] = [state.kind !== 'book' || this.at === 0, state.kind !== 'book' || this.at + per >= n];
    parts.put(d, ui, 'hist-foot', 7, { x: at.x, y: foot, w: at.w, h: 52 }, [no, end, this.count.state], (s, hots) => {
      const list: Button[] = [{ id: 'prev', label: 'Previous', letter: 'p', icon: 'prev', disabled: no, press: () => this.step(-1) }, { id: 'next', label: 'Next', letter: 'n', icon: 'next', disabled: end, press: () => this.step(1) }];
      const mid = this.count.wide;
      const [a, c] = list.map(buttonWidth) as [number, number];
      let x = at.x + (at.w - a - c - 10 - (mid ? mid + 10 : 0)) / 2;
      button(s, hots, x, foot + 9, list[0]!, ui.hot);
      x += a + 10;
      if (mid) this.count.draw(s, x, foot + 9), (x += mid + 10);
      button(s, hots, x, foot + 9, list[1]!, ui.hot);
    });
    return d;
  }

  /** The paper, and the shade where two pages meet. */
  private paper(s: Svg, r: Rect, two: boolean): void {
    const lamp = (at: number) => ({ rx: r.w * 1.2, ry: r.h * 0.9, cx: r.w * at, cy: r.h * 0.4, stops: [[0, 'rgba(255,214,160,.06)'], [0.7, 'rgba(255,214,160,0)']] as [number, string][] });
    const at = (px: number): number => 0.5 + px / r.w;
    s.box(r, {
      r: 3,
      fill: [
        ...(two ? [{ deg: 90, stops: [[at(-44), 'rgba(0,0,0,0)'], [at(-3), 'rgba(0,0,0,.34)'], [0.5, 'rgba(255,220,170,.06)'], [at(3), 'rgba(0,0,0,.34)'], [at(44), 'rgba(0,0,0,0)']] as [number, string][] }, lamp(0.25), lamp(0.75)] : [lamp(0.5)]),
        'rgba(10,8,6,.35)',
      ],
      shadow: [{ spread: 1, color: 'rgba(255,207,143,.08)', inset: true }, { blur: 50, color: 'rgba(0,0,0,.45)', inset: true }],
    });
  }
  private pages(d: Drawn, r: Rect, g: number, up: number, pw: number): void {
    const { per, book } = this.laid!;
    this.parts.put(d, this.ui, 'diary-paper', 7, r, per, (s) => this.paper(s, r, per === 2));
    for (let k = 0; k < per; k++) {
      const n = this.at + k;
      const page = book.pages[n];
      if (!page) continue;
      const x = r.x + g / 2 + k * (r.w / per);
      const f = display(11, 0.3);
      this.parts.put(d, this.ui, `diary-page-${k}`, 8, { x: x - 8, y: r.y, w: pw + 16, h: r.h }, [n, this.laid!.key, this.telling], (s) => {
        for (const p of page) p.draw(s, x, r.y + up + p.y, pw);
        s.text(x + pw / 2, baseline(f, r.y + r.h - (up === 26 ? 27 : 35), 11), `— ${n + 1} —`, f, { color: LK.faint, anchor: 'middle' });
      });
    }
  }
  private note(d: Drawn, r: Rect, kind: keyof typeof TEXT): void {
    this.parts.put(d, this.ui, 'diary-paper', 7, r, kind, (s) => {
      this.paper(s, r, false);
      const f = serif(20);
      const lines = wrap(f, TEXT[kind], r.w * 0.84, true);
      let y = r.y + (r.h - lines.length * 29) / 2 - 20;
      for (const l of lines) s.text(r.x + r.w / 2, baseline(f, y, 29), l, f, { color: kind === 'error' ? LK.danger : kind === 'loading' ? LK.faint : LK.dim, anchor: 'middle' }), (y += 29);
    });
  }
}
