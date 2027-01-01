// Out of a place that has a map of its own (Bree, Moria, Rivendell) and back
// in, on the Map pane: a small button in the lower left corner that says `World map`, or `Rivendell` in the same place. It is there while
// there is another map to turn to, and seen while the pointer is over the map, as the magnifying glass is.

import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { Settings } from '../../../src/settings/types';
import { type Sides, placeName, turnOf } from '../map-apart';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import * as ui from '../ui/map-card';
import type { Rect } from '../ui/svg';
import { cardInkOf } from './map-finder';

const FADE = 6;
const FADE_MS = 24;
/** So much of its size where there is little room. */
const SMALL = 0.8;
/** The key that does the same, while the player has no macro of their own on it (core/main.ts). */
export const OUT_KEY = 'Ctrl+O';

export interface SideAt {
  /** The map, logical px. */
  w: number;
  h: number;
  /** What else lies on the map, or may come there in a moment. */
  taken: readonly (Rect | null)[];
  /** The key is this one's. */
  key: boolean;
}

/** From the map's edges, and from what else lies there; what lies nearer the corner than the button is the button's too. */
const EDGE = 8;
const GAP = 6;
const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;
/** The button's place, in the first of `sizes` that there is room for: in the lower left corner, else over what lies there, else beside it; null: no room for it. */
export function sideBox(at: SideAt, sizes: readonly { w: number; h: number }[]): { box: Rect; size: number } | null {
  const taken = at.taken.filter((q): q is Rect => !!q && q.w > 0);
  const from = [EDGE, ...taken.map((q) => Math.round(q.x + q.w + GAP)).sort((a, b) => a - b)];
  for (const [size, { w, h: d }] of sizes.entries()) {
    for (const x of from) {
      const box = { x, y: Math.round(at.h - EDGE - d), w, h: d };
      // (From below and up. Beside something it is at the bottom, or not there.)
      for (const q of x === EDGE ? [...taken].sort((a, b) => b.y + b.h - a.y - a.h) : []) if (meets(box, q)) box.y = Math.round(Math.min(box.y, q.y - GAP - d));
      if (x + w <= at.w - EDGE && box.y >= at.h * 0.4 && taken.every((q) => !meets(box, q))) return { box, size };
    }
  }
  return null;
}
/** Where a press leads. */
export const sideWord = ({ shows, owns }: Sides): string => (shows !== 'land' ? 'World map' : placeName(owns));

export class SideButton {
  private readonly parts = new Parts();
  private shown = 0;
  /** The maps when there was something to turn to last: it goes with those words. */
  private was: Sides = { shows: '', owns: '' };
  sides: Sides = { shows: '', owns: '' };
  constructor(private readonly env: { wake(ms: number): void; press(): void; /** What the pointer rested on is gone. */ hush(): void }) {}
  get turn(): 'out' | 'in' | null {
    return turnOf(this.sides);
  }

  /** Gives its place, for what else is laid on the map: that is kept for it when it is not seen too, or names would leap as the pointer comes; null: it is not there. */
  render(s: Scene, at: SideAt, t: PaneTheme, st: Readonly<Settings>): Rect | null {
    const { cell } = s;
    const { turn } = this;
    // (Its words are of the press that has been.)
    if (turn && turn !== turnOf(this.was) && s.over === 'side') this.env.hush();
    if (turn) this.was = this.sides;
    const em = Math.min((0.88 * cell.w) / ui.ADVANCE, at.w / 20);
    const word = sideWord(this.was);
    // (In a tight pane its words are smaller, and where they have no room it is left out.)
    const inks = [em, SMALL * em].map((size) => cardInkOf(s, st, t, size));
    const place = sideBox(at, inks.map((k) => ({ w: ui.sideWidth(k, word), h: Math.round(1.9 * k.em) })));
    const to = turn && place && s.pointer ? FADE : 0;
    if (!to && s.over === 'side') this.env.hush();
    if (!place) this.shown = 0;
    else if (this.shown !== to) {
      this.shown += Math.sign(to - this.shown);
      this.env.wake(FADE_MS);
    }
    if (this.shown && place) {
      const { box } = place;
      const [k, d] = [inks[place.size]!, box.h];
      const over = s.over === 'side';
      s.above.push({ ...this.parts.get('side', `${word}|${box.w}|${d}|${this.shown}|${over}|${cell.dpr}|${k.paper}|${k.c.ink}|${k.gold}`, () => ui.side(k, { x: 0, y: 0 }, box.w, d, word, this.shown / FADE, over)), at: { x: box.x, y: box.y } });
      const { shows, owns } = this.sides;
      const tip = turn === 'in' ? `Back into ${placeName(owns)}, to your character` : owns === shows ? `The world map, outside ${placeName(shows)}` : 'Back to the world map';
      // (A press beside it, towards the corner, is meant for it.)
      const [left, low] = [box.x === EDGE ? EDGE : 4, box.y + d + EDGE >= at.h ? EDGE : 4];
      if (to) s.spot(box.x - left, box.y - 5, box.w + left + 6, d + 5 + low, 'side', `${tip}${at.key ? ` (${OUT_KEY})` : ''}`, () => this.env.press());
    }
    this.parts.sweep();
    return turn && place ? place.box : null;
  }
}
