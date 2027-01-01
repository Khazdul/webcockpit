// The compass on the Map pane, in 3D: its rose. The coin in the corner is drawn by the map's thread, for it leans and
// turns with the map (map3d/overlay.ts); a moment under the mouse, or a press, opens it into the rose, which this draws
// and which takes the presses. A letter turns the map so that this way is up; TOP is straight down, and back.

import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { Settings } from '../../../src/settings/types';
import type { Facing } from '../map3d/camera';
import { PLACES, type Round, type Way, compassBox, compassUp, litAt, onRound, roseBox, turnedTo } from '../map3d/compass';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { ADVANCE } from '../ui/map-card';
import { rose } from '../ui/map-rose';
import type { Rect } from '../ui/svg';
import { cardInkOf } from './map-finder';

/** So long the pointer rests on the coin before it opens, and is away before it closes, ms. */
export const OPENS = 120;
export const CLOSES = 300;
const FADE = 6;
const FADE_MS = 22;
const NAMES: Readonly<Record<Way, string>> = { n: 'North', e: 'East', s: 'South', w: 'West', top: '' };

export interface CompassAt {
  /** The map, logical px. */
  w: number;
  h: number;
  /** What else lies on the map. */
  taken: readonly (Rect | null)[];
  /** The map is one in 3D. */
  there: boolean;
  /** The hand holds the map, or a list lies over it: it does not open. */
  busy: boolean;
}

export function tipOf(f: Readonly<Facing>, way: Way, leans: boolean): string {
  if (way === 'top') return f.top ? 'Back to the slant' : 'From straight above';
  if (!litAt(f).includes(way)) return `${NAMES[way]} up`;
  return way === 'n' && leans && !f.top ? 'Back to the usual slant' : `${NAMES[way]} is up`;
}

export class CompassRose {
  private readonly parts = new Parts();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Since when the pointer rests on the coin, or is away from the rose. */
  private since: number | null = null;
  private shown = 0;
  private told = 'false|0';
  open = false;
  up = 0;
  constructor(private readonly env: {
    now(): number;
    changed(): void;
    turn(to: Facing, usual: boolean): void;
    /** For the map's thread: the coin makes way, and stands so much higher. */
    tell(open: boolean, up: number): void;
    /** What the pointer rested on is another. */
    hush(): void;
  }) {}
  private later(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.env.changed(), Math.max(1, ms));
  }
  /** The map's thread knows nothing of it any more. */
  anew(): void {
    this.told = '';
  }
  gone(): void {
    clearTimeout(this.timer);
    [this.open, this.shown, this.since] = [false, 0, null];
  }
  private under = false;
  private set(open: boolean): void {
    [this.open, this.since] = [open, null];
    this.env.hush();
  }

  private round(s: Scene, at: CompassAt): Round | null {
    return roseBox(at.w, at.h, this.em(s), this.up);
  }
  private em(s: Scene): number {
    return (0.88 * s.cell.w) / ADVANCE;
  }

  /** Whether it is open now; before all that makes way for it is drawn. */
  step(s: Scene, at: CompassAt): void {
    this.up = at.there ? compassUp(at.w, at.h, at.taken) : 0;
    const p = s.pointer && !at.busy ? { x: s.pointer.x * s.cell.w, y: s.pointer.y * s.cell.h } : null;
    const [coin, rose, now] = [compassBox(at.w, at.h, this.up), this.round(s, at), this.env.now()];
    // (Nothing opens under a card that covers its place.)
    const under = at.taken.some((t) => t && coin.x > t.x && coin.x < t.x + t.w && coin.y > t.y && coin.y < t.y + t.h);
    this.under = under;
    if (!at.there || !rose || under) this.gone();
    else {
      const rests = !!p && (this.open ? onRound(rose, p.x, p.y, 5) || onRound(coin, p.x, p.y, 3) : onRound(coin, p.x, p.y, 3));
      if (rests === this.open) this.since = null;
      else {
        this.since ??= now;
        const left = (this.open ? CLOSES : OPENS) - (now - this.since);
        if (left > 0) this.later(left);
        else this.set(!this.open);
      }
      const to = this.open ? FADE : 0;
      if (this.shown !== to) {
        this.shown += Math.sign(to - this.shown);
        this.later(FADE_MS);
      }
    }
    const told = `${this.open}|${this.up}`;
    if (told !== this.told) this.env.tell(this.open, this.up);
    this.told = told;
  }

  /** Over all else that lies on the map there. */
  draw(s: Scene, at: CompassAt, f: Readonly<Facing>, leans: boolean, t: PaneTheme, st: Readonly<Settings>): void {
    const c = this.round(s, at);
    const { cell } = s;
    if (at.there && !this.open && !this.under) {
      const k = compassBox(at.w, at.h, this.up);
      // (In a pane too small for the rose the coin itself is the TOP.)
      const go = c ? () => (this.set(true), this.env.changed()) : () => this.env.turn(turnedTo(f, 'top'), false);
      s.spot(k.x - k.r, k.y - k.r, 2 * k.r, 2 * k.r, 'rose', c ? '' : tipOf(f, 'top', leans), go);
    }
    if (this.shown && c) {
      const k = cardInkOf(s, st, t, this.em(s));
      const over = this.open && s.over?.startsWith('rose-') ? (s.over.slice(5) as Way) : null;
      const lit = litAt(f);
      const state = `${c.r}|${this.shown}|${over}|${lit.join()}|${cell.dpr}|${k.em}|${k.paper}|${k.c.ink}|${k.gold}`;
      s.above.push({ ...this.parts.get('rose', state, () => rose(k, c.r, lit, over, this.shown / FADE)), at: { x: c.x - c.r, y: c.y - c.r } });
      if (this.open) {
        // (What lies under it takes nothing there: the disc, in strips.)
        const n = 9;
        for (let i = 0; i < n; i++) {
          const y = c.r * ((2 * i) / n - 1);
          const x = Math.sqrt(Math.max(0, c.r ** 2 - Math.min(Math.abs(y), Math.abs(y + (2 * c.r) / n)) ** 2));
          s.spot(c.x - x, c.y + y, 2 * x, (2 * c.r) / n, 'rose', '');
        }
        for (const [way, [u, v, r]] of Object.entries(PLACES) as [Way, readonly [number, number, number]][]) {
          const d = 0.92 * r * c.r;
          s.spot(c.x + u * c.r - d, c.y + v * c.r - d, 2 * d, 2 * d, `rose-${way}`, tipOf(f, way, leans), () => {
            this.env.hush();
            // (North once more, when it is up already: the slant that the hand has changed is the usual one again.)
            this.env.turn(turnedTo(f, way), way === 'n' && lit.includes('n') && !f.top);
          });
          // (What a place does is said over the rose, not on it.)
          s.hots.at(-1)!.tipAt = (c.y - c.r) / cell.h - 2.9;
        }
      }
    }
    this.parts.sweep();
  }
}
