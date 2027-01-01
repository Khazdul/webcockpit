// The way back to the character on the Map pane: a small button at the
// bottom right, there only while the view stands somewhere else. The map's
// thread says when it does (src/map/guide.ts `away`) and glides back.

import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { Settings } from '../../../src/settings/types';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import * as ui from '../ui/map-card';
import type { Rect } from '../ui/svg';
import { cardInkOf } from './map-finder';

const FADE = 6;
const FADE_MS = 24;
/** The key that does the same, while the player has no macro of their own on it (core/main.ts). */
export const HOME_KEY = 'Ctrl+G';

export interface HomeAt {
  /** The map, logical px. */
  w: number;
  h: number;
  /** The compass, when it is there. */
  compass: { x: number; y: number; r: number } | null;
  /** Its place when it is not. */
  place: { x: number; y: number; r: number };
  /** What else lies on the map. */
  taken: readonly (Rect | null)[];
  /** The key is this one's. */
  key: boolean;
  /** The compass's rose lies over its place: it goes, softly, till that closes. */
  under?: boolean;
}

/** The button's place, `d` high and as wide: in the compass's place or over it, and over what lies there; null: no room for it. */
export function homeBox(at: HomeAt, d: number): Rect | null {
  const c = at.compass ?? at.place;
  const r = { x: Math.round(Math.min(at.w - d - 6, c.x - d / 2)), y: Math.round(at.compass ? c.y - c.r - 7 - d : Math.min(at.h - d - 6, c.y - d / 2)), w: d, h: d };
  // (From below and up: what is at the bottom comes first.)
  for (const t of at.taken.filter((q): q is Rect => !!q).sort((a, b) => b.y - a.y)) {
    if (r.x < t.x + t.w + 5 && r.x + d + 5 > t.x && r.y < t.y + t.h + 5 && r.y + d + 5 > t.y) r.y = Math.round(t.y - 7 - d);
  }
  return r.x < 6 || r.y < 6 ? null : r;
}

export class HomeButton {
  private readonly parts = new Parts();
  private shown = 0;
  /** The view stands elsewhere. */
  away = false;
  constructor(private readonly env: { wake(ms: number): void; press(): void; /** What the pointer rested on is gone. */ hush(): void }) {}

  render(s: Scene, wanted: boolean, at: HomeAt, t: PaneTheme, st: Readonly<Settings>): void {
    const { cell } = s;
    const em = Math.min((0.88 * cell.w) / ui.ADVANCE, at.w / 20);
    const box = homeBox(at, Math.round(2.1 * em));
    const to = this.away && wanted && box && !at.under ? FADE : 0;
    if (!to && s.over === 'home') this.env.hush();
    // (Under a list it is gone at once.)
    if (!wanted || !box) this.shown = 0;
    else if (this.shown !== to) {
      this.shown += Math.sign(to - this.shown);
      this.env.wake(FADE_MS);
    }
    if (this.shown && box) {
      const k = cardInkOf(s, st, t, em);
      const over = s.over === 'home';
      s.above.push({ ...this.parts.get('home', `${box.w}|${this.shown}|${over}|${cell.dpr}|${k.paper}|${k.c.ink}|${k.gold}`, () => ui.home(k, { x: 0, y: 0 }, box.w, this.shown / FADE, over)), at: { x: box.x, y: box.y } });
      if (to) s.spot(box.x - 3, box.y - 3, box.w + 6, box.h + 6, 'home', `Back to your character${at.key ? ` (${HOME_KEY})` : ''}`, () => this.env.press());
    }
    this.parts.sweep();
  }
}
