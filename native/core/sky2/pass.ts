// One layer of the sky, and what it draws with. How to write one:
// notes/lab/ground-sky.md.

import type { WeatherEvent } from '../../../src/weather/protocol';
import type { Blend, Shared, Target } from './gl';
import type { SkyState } from './state';
import type { LifeWord } from './plan';

/** There, but it stands still: drawn again only when the state has moved (`SkyState.still`). */
export const STILL = 1;
/** Slow drift, clouds and mist; what flies and flashes; rain and snow, where the eye follows a single thing. */
export const SLOW = 20;
export const FAST = 30;
export const FALL = 60;

/** `text`: so many lines have come from the game just now. */
export type Name = WeatherEvent | LifeWord | 'position' | 'jump' | 'text';

export interface Draw extends Shared {
  s: SkyState;
  /** What a pass before this one left for the others (`clouds`, `rays` …); null: nothing now. */
  left: Record<string, Target | null>;
  /** A picture of one's own at `k` px a logical px (at most the window's), kept from frame to frame until the window's size changes or nobody has asked for it for a while. */
  picture(name: string, k: number, h?: number): Target;
  /** Draws in `t` from here on; `clear`: emptied first. */
  into(t: Target, clear?: boolean): void;
  blend(b: Blend): void;
  /** Lays a picture of one's own over all of the target, times `k`. */
  show(t: Target, k: number): void;
}

export interface Pass {
  readonly id: string;
  /** Under a roof all of it is gone but this: what befalls the character. */
  readonly inside?: true;
  /** Pictures a second it needs now; 0: it shows nothing, and is not drawn. Asked after `step`. */
  wants(s: SkyState): number;
  /** Once a frame, shown or not. */
  step?(s: SkyState, dt: number): void;
  /** Asked while the sky waits to begin: what it is to show is still being made, and as much of that as a frame has room for is made now. */
  making?(s: SkyState): boolean;
  event?(s: SkyState, name: Name, data?: unknown): void;
  /** The window or the panes have changed (and once at the start). */
  lay?(s: SkyState): void;
  /** Into pictures of its own, before the first layer. */
  before?(d: Draw): void;
  /** Behind the text and the panes; and over them. False: nothing was drawn. */
  back?(d: Draw): void;
  front?(d: Draw): boolean | void;
}
