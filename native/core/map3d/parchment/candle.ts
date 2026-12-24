// The light the sheet is read by: a lantern by day (as it always was), a
// candle at night and in a cave. Less light and warmer, warmest about the
// character; the ink is blacker for it, so that all reads as by day.

import type { Light } from '../light';

/** What is left of the paper's colour by candlelight: by the flame, and away from it. */
export const FLAME = [0.97, 0.87, 0.7] as const;
export const AWAY = [0.9, 0.79, 0.63] as const;
/** How much the flame moves: so much of its light, and how often it is drawn when all else is still, ms (on the battery half as often, and calmer). */
const FLICKER = 0.022;
const EVERY = 250;

export interface Candle {
  /** 0 the lantern of the day .. 1 a candle alone. */
  much: number;
  /** What the flame does to the light just now, about 0. */
  stir: number;
  /** When it wants to be drawn again, ms. */
  wait: number;
}
export function candleOf(l: Pick<Light, 'night' | 'cave' | 'live' | 'time'>): Candle {
  const much = Math.max(l.night, 0.75 * l.cave);
  const t = l.time;
  const stir = (0.55 * Math.sin(t * 1.1) + 0.3 * Math.sin(t * 1.9 + 1.3) + 0.15 * Math.sin(t * 2.7 + 4)) * FLICKER * l.live * much + 0; // (not -0)
  return { much, stir, wait: l.live * much < 0.05 ? Infinity : l.live > 0.9 ? EVERY : 2 * EVERY };
}

/** Dusk and dawn take this long at least, s: with the game's date unknown the night is said in one word. */
const DUSK = 9;
/** The night as the sheet has it, after the light's own; one that begins, or whose clock stands (pictures), is there at once. */
export class Dusk {
  private at: number | null = null;
  private time = -1;
  /** On to the frame at `time`; `gliding`: more is to come. */
  step(night: number, dt: number, time: number): { night: number; gliding: boolean } {
    if (this.at === null || time === this.time) this.at = night;
    else this.at += Math.max(-dt / DUSK, Math.min(dt / DUSK, night - this.at));
    this.time = time;
    return { night: this.at, gliding: Math.abs(night - this.at) > 1e-6 };
  }
}

/** What candlelight makes of the letters and the way, which are laid over the sheet with colours of their own. */
export function toneOf(much: number, cave = 0): [number, number, number] {
  const k = [0, 1, 2].map((i) => 0.45 * AWAY[i]! + 0.55 * FLAME[i]!);
  // (In a cave the letters are light: warmer, not weaker.)
  const by = 1 / (k[0]! + (1 - k[0]!) * (1 - cave));
  return k.map((v) => 1 + (v * by - 1) * much * (1 - 0.5 * cave)) as [number, number, number];
}

/**
 * Where the light stands: by the character while they are in the picture, and
 * as they leave it gliding back to its middle, so that what is looked at is lit.
 */
export function standsAt(you: { x: number; y: number } | null, w: number, h: number): { x: number; y: number } {
  const mid = { x: w / 2, y: h / 2 };
  if (!you) return mid;
  const [x, y] = [Math.min(w, Math.max(0, you.x)), Math.min(h, Math.max(0, you.y))];
  const stay = Math.max(0, 1 - Math.hypot(you.x - x, you.y - y) / (0.35 * Math.min(w, h)));
  const k = stay * stay * (3 - 2 * stay);
  return { x: mid.x + (x - mid.x) * k, y: mid.y + (y - mid.y) * k };
}

const v3 = (v: readonly number[]): string => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;
/** `candle(at)`: what to multiply by (at: dots of the picture; dim: 1, less for what is to keep its light). `uLamp` is there. */
export const CANDLE_GLSL = /* glsl */ `
uniform vec4 uCandle; // where it stands (dots of the picture), how much of a candle it is, how it stirs
// Ink by candlelight: thin strokes stand out as they do by day.
float inked(float ink) { return clamp(ink * (1.0 + 0.6 * uCandle.z), 0.0, 1.0); }
vec3 black(vec3 ink) { return ink * (1.0 - 0.75 * uCandle.z); }
vec3 candle(vec2 at, float dim) {
  vec2 d = (at - uCandle.xy) / uLamp.z;
  float near = 1.0 / (1.0 + 3.2 * dot(d, d));
  vec3 k = mix(${v3(AWAY)}, ${v3(FLAME)}, near);
  k = mix(k / k.r, k, dim);
  return mix(vec3(1.0), k, uCandle.z) * (1.0 + uCandle.w * (0.35 + 0.65 * near));
}`;
