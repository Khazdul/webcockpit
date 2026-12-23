// History's tabs (src/chrome/frames/history-tabs.tsx): Sessions, Spotlights
// and Diary, in the band Back stands in, with 1 2 3; and the foot's count of
// sessions that are only in the account, which the last two cannot tell of.

import { cloudOnlySessions, onRunsView, runsView } from '../../../src/cloud/runs-view';
import { fetchAllLine, notCountedLine } from '../../../src/cloud/runs-words';
import type { RunLibrary } from '../../../src/runs/library';
import { downloading, onDownloads } from '../downloads';
import type { Drawn, PageParts } from './kit';
import { LK } from './lantern';
import { type Rect, type Svg, baseline, display, serif, width } from './svg';
import type { Hot, Ui } from './ui';

export type HistoryTab = 'sessions' | 'spotlights' | 'diary';
const TABS: [HistoryTab, string][] = [['sessions', 'Sessions'], ['spotlights', 'Spotlights'], ['diary', 'Diary']];
/** So much further down a page's head stands than without them. */
export const TABS_H = 18;

export const tabOfKey = (text: string): HistoryTab | null => (/^[123]$/.test(text) ? TABS[Number(text) - 1]![0] : null);

export function drawTabs(d: Drawn, parts: PageParts, ui: Ui, b: Rect, on: HistoryTab, go: (t: HistoryTab) => void): void {
  const [f, k] = [display(12, 0.18), display(9)];
  const y = b.y + 28;
  const area = { x: b.x + 31, y: y - 6, w: b.w - 62, h: 42 };
  parts.put(d, ui, 'hist-tabs', 8, area, on, (s, hots) => {
    s.raw(`<rect x="${area.x}" y="${y + 32}" width="${area.w}" height="1" fill="${LK.rule}"/>`);
    const wide = TABS.map(([, l]) => 6 + 15 + 8 + width(f, l.toUpperCase()) + 6);
    let x = b.x + (b.w - wide.reduce((a, w) => a + w, 0) - 60) / 2;
    TABS.forEach(([t, l], i) => {
      const w = wide[i]!;
      const is = t === on;
      const lit = ui.hot === `tab-${t}`;
      if (is) {
        const pool = { x: x - 10, y, w: w + 20, h: 33 };
        s.box(pool, { fill: [{ rx: pool.w * 0.6, ry: pool.h * 0.9, cx: pool.w / 2, cy: pool.h, stops: [[0, 'rgba(233,196,124,.16)'], [1, 'rgba(233,196,124,0)']] }] });
        s.box({ x: x - 4, y: y + 31, w: w + 8, h: 2 }, { r: 1, fill: [{ deg: 90, stops: [[0, 'rgba(233,196,124,0)'], [0.14, LK.gold], [0.86, LK.gold], [1, 'rgba(233,196,124,0)']] }] });
      }
      s.box({ x: x + 6, y: y + 8, w: 15, h: 15 }, { r: 3, border: is ? 'rgba(233,196,124,.6)' : 'rgba(154,139,118,.45)' });
      s.text(x + 13.5, baseline(k, y + 11.5, 9), String(i + 1), k, { color: is ? LK.gold : lit ? LK.dim : LK.faint, anchor: 'middle' });
      s.text(x + 29, baseline(f, y + 9.5, 12), l.toUpperCase(), f, { color: is ? LK.on : lit ? LK.text : LK.dim, shadow: is ? [{ blur: 9, color: 'rgba(255,196,128,.28)' }] : [] });
      hots.push({ id: `tab-${t}`, rect: { x, y, w, h: 32 }, ...(is ? { cursor: 'default' } : {}), press: () => void (is || go(t)) });
      x += w + 30;
    });
  });
}

/** An ornament rule (`.wc-lk-orn`), 9 px high. */
export function orn(s: Svg, cx: number, y: number, w: number): void {
  const [c, no] = [LK.rule, 'rgba(255,200,130,0)'];
  s.box({ x: cx - w / 2, y: y + 4, w, h: 1 }, { fill: [{ deg: 90, stops: [[0, no], [0.25, c], [0.44, c], [0.46, no], [0.54, no], [0.56, c], [0.75, c], [1, no]] }] });
  s.raw(`<path d="M${cx} ${y + 0.5}l3.5 3.5l-3.5 3.5l-3.5 -3.5z" fill="none" stroke="${c}"/>`);
}

/** `Fetching 3 sessions…`: what is not told of yet (core/downloads.ts). `came`: more is here. */
export class CloudCount {
  private n = 0;
  private gone = false;
  private readonly off: (() => void)[];
  constructor(private readonly ui: Ui, private readonly library: () => Promise<RunLibrary | null>, came: () => void) {
    this.off = [onRunsView(() => void this.count()), onDownloads((n) => {
      if (n) came();
      ui.changed();
      void this.count();
    })];
    void this.count();
  }
  close(): void {
    this.gone = true;
    for (const f of this.off) f();
  }
  private async count(): Promise<void> {
    const lib = runsView().on ? await this.library().catch(() => null) : null;
    const n = lib ? await cloudOnlySessions(lib).catch(() => 0) : 0;
    if (this.gone || n === this.n) return;
    this.n = n;
    this.ui.changed();
  }
  get state(): unknown {
    return [this.n, downloading()];
  }
  private get words(): string {
    return downloading() ? fetchAllLine(this.n, 0, 0) : notCountedLine(this.n);
  }
  /** 0: there is nothing to say. */
  get wide(): number {
    return this.n ? 22 + width(serif(15), this.words) : 0;
  }
  /** In a row 34 px high. */
  draw(s: Svg, x: number, y: number): void {
    if (!this.n) return;
    const f = serif(15);
    s.icon(x, y + 9, 16, 'cloud', LK.dim, 1.4, 0.8);
    s.text(x + 22, baseline(f, y, 34), this.words, f, { color: LK.dim });
  }
}
