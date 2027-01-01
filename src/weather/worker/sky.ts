// Sky module (port of the v4 prototype, notes/research/weather-world/modules/sky.js):
// everything above the weather, on the back layer.
//  - a sky gradient with a soft glow on one side: by day a bright, saturated
//    sky blue that reaches down to ~30 % above the bottom (owner feedback 1,
//    22), with the sun's warm glow at the top right; at night it fades out at
//    ~43 % with a cool lift toward the moon. Outdoors only. Cached at full
//    resolution and redrawn only when its colours move.
//  - day life (daylife.ts): now and then birds, rarely an insect, small cloud
//    tufts on a clear day, and a sun glimpse with a few faint rays
//  - a perspective cloud deck seen from below in the top ~35 % (weather `~`
//    and wetter): big near clouds overhead, small ones toward the horizon,
//    drifting slowly; lit by lightning. Its cover changes at a slow constant
//    rate, so clouds come and go one by one, from the side the wind brings
//    them (owner feedback 23)
//  - stars in the upper sky (lower on the right, feedback 25), and shooting
//    stars that cross the whole screen on the back layer, behind the panes'
//    frames, glinting on the frame lines they pass (feedback 20, 24)
//  - a big moon with its real phase on an arc from below the right edge
//    (east) to below the left edge (west), like the sun, at the almanac's
//    place and pace (720 s up); by day much fainter (feedback 11, 38)
//  - sunrise / sunset moments: faint thin rays with pane shadow wedges, and
//    three faint beams spread over the same slow fan; the frame lines glint
//    where a ray or beam crosses them (beams.ts, feedback 37, items 78, 79).
//    Both follow the clock over the 60 s before the day or the night
//    begins (`env.rise`, `env.set`; sunturn.ts curves, ADR 0093)
//  - Event.Darkness start / grow (a darkness spell spreading): a red ominous
//    bleed from the top and the corners; shrink / end: a brief lightening.
//    Nothing else is red: no darkness sky (owner feedback 26)
// Glints on the frame lines (glint.ts) are brief and drawn on the line only.
// Nothing here follows the text lines (owner feedback 9) or the panes'
// places (feedback 5, 6): stars, moon path and clouds are in coordinates
// relative to the canvas and rebuilt only when its size changes.
// Categories: `sky` gates everything but the darkness bleeds, which
// `darkness` gates.

import { RIM_R } from '../../panes/frame';
// (the left band's curve lives in band.ts, owner items 96, 97, 99)
export { leftDark } from './band';
import { adapt, adaptCss, type Rgb, type ThemeInfo } from '../palette';
import type { WeatherEvent } from '../protocol';
import { TURN_RAY_N, TURN_S, type TurnKind, glimpseBlocked, turnBeamOn, turnDusk, turnGlint, turnGlow, turnIntensity, turnOn, turnPalette, turnProgress, turnRayOn, turnRays, turnReach, turnShimmer, turnStars } from '../sunturn';
import { BEAMS, BEAM_EXIT, BEAM_INSIDE, type Beam, type BeamHit, type Box, TIER_GLINT, beamHits, beamPieces, notchPieces, rayHash, rayTier, sunBeams, sunPoint, sunPsi, turnFan, turnRayAngle } from './beams';
import { LEFT_DARK, bandEnd, bandGradient, bandK, bandSolid, leftBandOn } from './band';
import { DayLife } from './daylife';
import { type Ctx, type Cv, type Env, FPS_FAST, FPS_SLOW, FPS_SMOOTH, FPS_STILL, type Module, TAU, clamp, ctx2d, ctx2dCpu, ease, lerp, mkCanvas, sst } from './env';
import { Glints } from './glint';
import { hasRim, isDock, plateRects, rimRects } from './rimshape';

/** The moon's time up, real s at game pace: 720 game minutes, one real second each (gametime.ts). */
const MOON_UP_S = 720;
/** Without a clock to the minute and its set event the moon waits here on its path: just before it would go into the left band (owner item 100). */
const MOON_HOLD = 0.45;
/** The clock's rise and set may be off this much (game u, ~45 s) from the game's Event.Moon before the event wins (owner item 100). */
const MOON_CLOCK_SLACK = 0.06;
/** Where a moon of unknown age shows (no synced almanac). */
const MOON_START = 0.5;
/** No moon (`Sky.u`): below any place on its way, the way in before the rise included. */
const NO_MOON = -1;
/** The moon's pace may change this much (×) to take up a correction of its place (owner item 69): 0.5 … 1.5 of its own. */
export const MOON_PACE_CAP = 0.5;
/** A correction larger than the cap takes up in this long (s) fades the moon out and in at its new place instead. */
export const MOON_GLIDE_S = 20;
/** Frames this far apart (real s: a hidden tab, a paused worker) place the moon anew, fading in. */
const MOON_GAP_S = 2;
/** The moon by day: this much of its night strength (owner feedback 11). */
const DAY_MOON = 0.24;
/**
 * The cloud cover eases toward the weather's (owner item 94; was a constant
 * 1/40 per s, over 30 s from clear to snow): fast, then slower. Coming in
 * with this time constant (s): most of the sky covered in ~5 s (90 % of the
 * way in 5.8 s), the rest more slowly.
 */
export const COVER_TAU_IN = 2.5;
/** Clearing is a little slower: 90 % gone in ~9 s. */
export const COVER_TAU_OUT = 4;
/** And never slower than this (per s), so the last of it does not crawl. */
const COVER_MIN_RATE = 1 / 60;
/** The cover after `dt` s on its way from `c` to `t` (`speed`: the dev time scale). */
export function coverStep(c: number, t: number, dt: number, speed = 1): number {
  const d = t - c, sdt = dt * speed;
  if (Math.abs(d) < 1e-4) return t;
  const k = 1 - Math.exp(-sdt / (d > 0 ? COVER_TAU_IN : COVER_TAU_OUT));
  const st = Math.max(Math.abs(d) * k, sdt * COVER_MIN_RATE);
  return d > 0 ? Math.min(t, c + st) : Math.max(t, c - st);
}
/**
 * How grey the sky gets by weather (owner items 92, 95): `~` a little less
 * clear blue, light rain mostly grey, heavy rain and snow overcast. The grey
 * follows the clouds (`wetOf`), not the rain or snow.
 */
export const SKY_GREY: Readonly<Record<string, number>> = { '~': 0.25, "'": 0.8, '"': 1, '*': 1 };
/** The grey now: on its way to the weather's (`wetS`), never ahead of the clouds (the cover `c`). */
export function wetOf(wetS: number, c: number): number {
  return Math.min(wetS, sst(0.3, 1, c));
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface CloudPal {
  lit: Rgb;
  sh: Rgb;
  op: number;
}
const PAL: CloudPal[] = [
  { lit: [214, 216, 218], sh: [118, 122, 130], op: 0.78 }, // 0 day
  { lit: [198, 202, 208], sh: [136, 142, 152], op: 0.84 }, // 1 overcast by day: lit as day clouds (owner item 95)
  { lit: [250, 196, 136], sh: [112, 78, 86], op: 0.82 }, // 2 gold
  { lit: [236, 112, 92], sh: [74, 34, 56], op: 0.84 }, // 3 crimson
  { lit: [110, 108, 150], sh: [34, 34, 60], op: 0.8 }, // 4 dusk
  { lit: [104, 113, 132], sh: [18, 21, 30], op: 0.86 }, // 5 moon
  { lit: [34, 37, 44], sh: [10, 11, 14], op: 0.84 }, // 6 dark
];
const NP = PAL.length;

interface SkyCol {
  top: Rgb;
  hor: Rgb;
  a: number;
}
const SKY_DARK: Record<'day' | 'grey' | 'moon' | 'night', SkyCol> = {
  day: { top: [112, 184, 255], hor: [92, 152, 232], a: 0.66 },
  // an overcast day: a light, desaturated blue-grey that still reads as day (owner item 95)
  grey: { top: [140, 152, 168], hor: [124, 134, 148], a: 0.74 },
  moon: { top: [16, 24, 44], hor: [48, 58, 80], a: 0.66 },
  night: { top: [4, 6, 16], hor: [12, 15, 28], a: 0.75 },
};
/** The sky colours for a background: as designed on dark; lightness-inverted, fainter on light. */
function skyTable(th: ThemeInfo): typeof SKY_DARK {
  if (!th.light) return SKY_DARK;
  const out = {} as Record<keyof typeof SKY_DARK, SkyCol>;
  for (const k of Object.keys(SKY_DARK) as (keyof typeof SKY_DARK)[]) {
    const c = SKY_DARK[k];
    out[k] = { top: adapt(c.top, th, 0.3, 0.88), hor: adapt(c.hor, th, 0.3, 0.9), a: c.a * 0.55 };
  }
  // a clear blue day sky on paper (inverted it would be a dark one)
  out.day = { top: [104, 168, 242], hor: [156, 198, 242], a: 0.44 };
  // and a pale overcast one (inverted it would be dark)
  out.grey = { top: [150, 160, 176], hor: [182, 188, 198], a: 0.42 };
  return out;
}
/** The glow on the sky's light side: the sun's (warm) by day, a cool lift toward the moon or the horizon colour at night. */
const SUN_GLOW_DARK: Rgb = [255, 226, 172];
const SUN_GLOW_LIGHT: Rgb = [255, 210, 130];
/** Where the sun sits, as a fraction of the width (just above the top edge). */
const SUN_U = 0.8;
/** The star field's depth, fraction of the height: on the left, and on the right (lower there, owner feedback 25, 31). */
const STARS_H = 0.55;
const STARS_H_RIGHT = 0.9;
/** The sky gradient's depth, fraction of the height: at night, and by day (a soft start ~30 % above the bottom, feedback 22). */
const SKY_H = 0.43;
const SKY_H_DAY = 0.8;
const DS = 4;
/** The cloud deck's opacity: the text in front of it stays readable without per-line protection. */
const DECK_A = 0.62;
/**
 * Seconds per new key frame of the cloud deck (it is rebuilt row by row over
 * that time while the last two cross-fade): while the clouds drift, and while
 * the cover changes. In time, not in frames (was 56 frames: 4.7 s at 12 fps,
 * so the clouds moved and came in long blurry steps; owner feedback 56).
 */
const DECK_KEY_S = 1.2;
const DECK_KEY_MOVE_S = 0.7;
/**
 * Frames per second while the cloud deck shows (its cross-fade is the motion),
 * above FPS_SLOW's 12; 15 where the canvases draw on the CPU (Firefox: at 20
 * a cloudy day cost ~460 ms of CPU a second against ~280 at 12; owner
 * feedback 56, ADR 0091).
 */
const CLOUD_FPS = 20;
const CLOUD_FPS_CPU = 15;

function glowSprite(r: number, rgb: string, a0: number): Cv {
  const c = mkCanvas(r * 2, r * 2), g = ctx2d(c);
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, `rgba(${rgb},${a0})`);
  gr.addColorStop(0.25, `rgba(${rgb},${a0 * 0.45})`);
  gr.addColorStop(0.6, `rgba(${rgb},${a0 * 0.12})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, r * 2, r * 2);
  return c;
}
/** The moon's halos: an inner one HALO_IN and an outer one HALO_OUT across (× the moon's size / 24) at HALO_OUT_A of its alpha. */
const HALO_IN = 260;
const HALO_OUT = 600;
const HALO_OUT_A = 0.55;
/**
 * Both moon halos in one sprite, the inner over the outer (item 112: two
 * scaled-up copies of ~1250² and ~540² px a night frame were one too many in
 * Firefox). Drawn at alpha A it differs from the two copies by at most
 * A·(1 − A)·0.55·0.22² (under 2 levels of 255, under the moon's disc).
 */
function haloSprite(): Cv {
  const one = glowSprite(130, '170,190,235', 0.22), n = 512, c = mkCanvas(n, n), g = ctx2d(c);
  g.globalAlpha = HALO_OUT_A;
  g.drawImage(one, 0, 0, n, n);
  g.globalAlpha = 1;
  const w = (n * HALO_IN) / HALO_OUT;
  g.drawImage(one, (n - w) / 2, (n - w) / 2, w, w);
  return c;
}
function starSprite(th: ThemeInfo): Cv {
  const C = (r: number, g: number, b: number, a: number): string => adaptCss(r, g, b, a, th);
  const c = mkCanvas(24, 24), g = ctx2d(c);
  const gr = g.createRadialGradient(12, 12, 0, 12, 12, 7);
  gr.addColorStop(0, C(235, 242, 255, 1));
  gr.addColorStop(0.3, C(200, 215, 255, 0.35));
  gr.addColorStop(1, C(200, 215, 255, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, 24, 24);
  const h = g.createLinearGradient(0, 0, 24, 0);
  h.addColorStop(0, C(210, 225, 255, 0));
  h.addColorStop(0.5, C(225, 235, 255, 0.7));
  h.addColorStop(1, C(210, 225, 255, 0));
  g.fillStyle = h;
  g.fillRect(0, 11.5, 24, 1);
  const v = g.createLinearGradient(0, 0, 0, 24);
  v.addColorStop(0, C(210, 225, 255, 0));
  v.addColorStop(0.5, C(225, 235, 255, 0.7));
  v.addColorStop(1, C(210, 225, 255, 0));
  g.fillStyle = v;
  g.fillRect(11.5, 0, 1, 24);
  return c;
}
// The moon: surface (albedo + normals) is computed once; the phase is a cheap relight.
const CRATERS = [-0.18, 0.62, 0.09, 0.42, -0.35, 0.07, -0.55, -0.2, 0.06, 0.12, 0.18, 0.05, 0.6, 0.35, 0.08, -0.3, -0.62, 0.05, 0.25, 0.75, 0.05];
class MoonSurface {
  readonly S = 2;
  readonly w: number;
  readonly alb: Float32Array;
  readonly nx: Float32Array;
  readonly nz: Float32Array;
  readonly cov: Float32Array;
  readonly cv: Cv;
  /** By day: only the lit part, pale, the rest is sky (owner feedback 11). */
  readonly dayCv: Cv;
  private readonly g: Ctx;
  private readonly dg: Ctx;
  private readonly img: ImageData;
  private readonly dimg: ImageData;
  phase = -1;
  constructor(
    readonly R: number,
    noise: (x: number, y: number) => number,
    private readonly light: boolean,
  ) {
    const S = this.S, w = Math.ceil(R * 2 * S + 4), cx = w / 2, r = R * S;
    const n = w * w;
    const alb = new Float32Array(n), nx = new Float32Array(n), nz = new Float32Array(n), cov = new Float32Array(n);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cx) / r, q = dx * dx + dy * dy;
        if (q > 1.02) continue;
        const i = y * w + x, z = Math.sqrt(Math.max(0, 1 - q));
        const rx = dx * 0.8 - dy * 0.6, ry = dx * 0.6 + dy * 0.8;
        const wx = rx + (noise(rx * 3 + 7, ry * 3 + 2) - 0.5) * 0.35, wy = ry + (noise(rx * 3 + 13, ry * 3 + 5) - 0.5) * 0.35;
        const m = noise(wx * 1.9 + 4, wy * 1.9 + 9) * 0.55 + noise(wx * 4.1 + 1, wy * 4.1 + 3) * 0.3 + noise(wx * 8.3 + 5, wy * 8.3 + 1) * 0.15;
        const mar = sst(0.46, 0.7, m) * 0.24;
        let cr = 0;
        for (let k = 0; k < CRATERS.length; k += 3) {
          const ex = dx - CRATERS[k]!, ey = dy - CRATERS[k + 1]!, cd = Math.sqrt(ex * ex + ey * ey) / CRATERS[k + 2]!;
          if (cd < 1.25) cr += cd < 0.85 ? 0.07 * (1 - cd * 0.5) : -0.1 * sst(1.25, 1.0, cd) * sst(0.85, 0.95, cd);
        }
        const fine = (noise(rx * 22 + 3, ry * 22 + 11) - 0.5) * 0.07;
        alb[i] = clamp(1 - mar - cr + fine, 0, 1);
        nx[i] = dx;
        nz[i] = z;
        cov[i] = clamp((1.02 - q) * 40, 0, 1);
      }
    }
    this.w = w;
    this.alb = alb;
    this.nx = nx;
    this.nz = nz;
    this.cov = cov;
    this.cv = mkCanvas(w, w);
    this.g = ctx2d(this.cv);
    this.img = this.g.createImageData(w, w);
    this.dayCv = mkCanvas(w, w);
    this.dg = ctx2d(this.dayCv);
    this.dimg = this.dg.createImageData(w, w);
  }
  /** f = illuminated fraction 0..1 (lit side on the right). */
  relight(f: number): void {
    if (Math.abs(f - this.phase) < 0.002) return;
    this.phase = f;
    const cosA = 1 - 2 * f, sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const sx = sinA, sz = -cosA;
    const o = this.img.data, od = this.dimg.data, n = this.w * this.w, { alb, nx, nz, cov } = this;
    for (let i = 0; i < n; i++) {
      const c = cov[i]!, j = i * 4;
      if (c <= 0) {
        o[j + 3] = 0;
        od[j + 3] = 0;
        continue;
      }
      const d = nx[i]! * sx + nz[i]! * sz;
      const lit = sst(-0.07, 0.11, d);
      const limb = 0.62 + 0.38 * Math.sqrt(nz[i]!);
      const v = alb[i]! * (0.055 + 0.945 * lit * limb * (0.72 + 0.28 * Math.sqrt(Math.max(0, d))));
      if (this.light) {
        // on paper: a slate disc, the lit side darkest, the dark side faint
        const u = 1 - v;
        o[j] = 70 + 100 * u;
        o[j + 1] = 80 + 100 * u;
        o[j + 2] = 104 + 96 * u;
        o[j + 3] = 255 * c * (0.2 + 0.8 * lit);
      } else {
        o[j] = 224 * v + 9;
        o[j + 1] = 229 * v + 11;
        o[j + 2] = 238 * v + 17;
        o[j + 3] = 255 * c;
      }
      od[j] = 236;
      od[j + 1] = 242;
      od[j + 2] = 252;
      od[j + 3] = 255 * c * clamp(v * 1.35, 0, 1);
    }
    this.g.putImageData(this.img, 0, 0);
    this.dg.putImageData(this.dimg, 0, 0);
  }
}

// Sunrise / sunset moment colours.
type Key = [number, number][];
type KeyC = [number, Rgb][];
const RISE_K: Key = [[0, 6], [0.18, 4], [0.34, 3], [0.55, 2], [0.85, 0], [1, 0]];
const SET_K: Key = [[0, 0], [0.16, 2], [0.42, 3], [0.68, 4], [0.92, 6], [1, 6]];
const RISE_C: KeyC = [[0, [90, 60, 150]], [0.2, [230, 110, 140]], [0.4, [255, 170, 80]], [0.7, [255, 222, 160]], [1, [255, 244, 220]]];
// a sunset's warm colours last to its last seconds: night blue at 0.88 (-7 s) read as the sun set 10 s early (owner item 83)
const SET_C: KeyC = [[0, [255, 196, 96]], [0.2, [255, 150, 60]], [0.5, [232, 56, 52]], [0.8, [170, 52, 104]], [0.95, [110, 52, 128]], [1, [60, 60, 140]]];
function keyPal(K: Key, p: number, out: Float32Array, m: number): void {
  for (let i = 0; i < K.length - 1; i++) {
    if (p <= K[i + 1]![0]) {
      const k = sst(0, 1, (p - K[i]![0]) / (K[i + 1]![0] - K[i]![0]));
      out[K[i]![1]]! += (1 - k) * m;
      out[K[i + 1]![1]]! += k * m;
      return;
    }
  }
  out[K[K.length - 1]![1]]! += m;
}
function keyCol(K: KeyC, p: number, out: Float32Array): void {
  for (let i = 0; i < K.length - 1; i++) {
    if (p <= K[i + 1]![0]) {
      const k = (p - K[i]![0]) / (K[i + 1]![0] - K[i]![0]);
      for (let c = 0; c < 3; c++) out[c] = lerp(K[i]![1][c]!, K[i + 1]![1][c]!, k);
      return;
    }
  }
  for (let c = 0; c < 3; c++) out[c] = K[K.length - 1]![1][c]!;
}

// convex hull of 8 points (monotone chain), as a flat x, y list — pane shadow wedges
/** The wedge's box points (CX, CY: the rim's lower edge on top, its rounded lower corners as arcs) and their far projections. */
const NB = 8;
const HI = new Int32Array(2 * NB), HU = new Int32Array(4 * NB + 1), CX = new Float32Array(NB), CY = new Float32Array(NB);
/** `hull`'s result, reused (good until its next call). */
const HULL: number[] = [];
function hull(pts: Float32Array): number[] {
  const n = pts.length >> 1;
  for (let i = 0; i < n; i++) HI[i] = i;
  for (let i = 1; i < n; i++) {
    const v = HI[i]!;
    let j = i - 1;
    while (j >= 0 && (pts[HI[j]! * 2]! > pts[v * 2]! || (pts[HI[j]! * 2] === pts[v * 2] && pts[HI[j]! * 2 + 1]! > pts[v * 2 + 1]!))) {
      HI[j + 1] = HI[j]!;
      j--;
    }
    HI[j + 1] = v;
  }
  const cr = (o: number, a: number, b: number): number =>
    (pts[a * 2]! - pts[o * 2]!) * (pts[b * 2 + 1]! - pts[o * 2 + 1]!) - (pts[a * 2 + 1]! - pts[o * 2 + 1]!) * (pts[b * 2]! - pts[o * 2]!);
  let k = 0;
  for (let i = 0; i < n; i++) {
    while (k >= 2 && cr(HU[k - 2]!, HU[k - 1]!, HI[i]!) <= 0) k--;
    HU[k++] = HI[i]!;
  }
  for (let i = n - 2, t = k + 1; i >= 0; i--) {
    while (k >= t && cr(HU[k - 2]!, HU[k - 1]!, HI[i]!) <= 0) k--;
    HU[k++] = HI[i]!;
  }
  const out = HULL;
  let m = 0;
  for (let i = 0; i < k - 1; i++) {
    out[m++] = pts[HU[i]! * 2]!;
    out[m++] = pts[HU[i]! * 2 + 1]!;
  }
  out.length = m;
  return out;
}

export interface MoonPath {
  x0: number;
  x1: number;
  yBase: number;
  yTop: number;
}
/**
 * The moon's arc for a W × H canvas and a moon of radius R: it comes up at
 * the right edge (east), crosses high and goes down into the left band
 * (west), as the game says ("The moon disappears in the west."; owner
 * feedback 11, 38). Over its real time up (owner item 100): at the game's
 * rise (u = 0) the disc just touches the right edge from outside, so it
 * comes into view at the rise; at its set (u = 1) its centre is where the
 * sky's left fade is complete (band.ts `bandSolid`), so it has faded out
 * along the sky's curve exactly at the set. Up in the game is visible, set
 * is gone.
 */
export function moonPath(W: number, H: number, R: number): MoonPath {
  // Without a left band (band.ts: the phone's game layout) the moon sets beyond the left edge, as it rises beyond the right.
  return { x0: W + R, x1: leftBandOn() ? bandSolid(W) : -R, yBase: H * 0.8, yTop: Math.max(R + 14, H * 0.1) };
}
/** The game's u at `nowMs` for a time up from `riseAt` to `setAt` (unix ms): negative before the rise, above 1 after the set. */
export function moonClockU(nowMs: number, riseAt: number, setAt: number): number {
  return (nowMs - riseAt) / (setAt - riseAt);
}
/**
 * One step of the moon toward its place `tu` (both game u; `tu` already for
 * the step's end) at its pace `n` (u per s) over `dt` s: never slower than
 * 1 − MOON_PACE_CAP of its pace, never faster than 1 + it, so a correction is
 * taken up by a gentle change of pace, never a rush (owner item 69). Null
 * when it is too far to take up within MOON_GLIDE_S: fade and place instead.
 */
export function moonGlide(u: number, tu: number, n: number, dt: number): number | null {
  if (Math.abs(tu - u - n * dt) > MOON_PACE_CAP * n * MOON_GLIDE_S) return null;
  return clamp(tu, u + (1 - MOON_PACE_CAP) * n * dt, u + (1 + MOON_PACE_CAP) * n * dt);
}

/**
 * How much of the moon shows at screen x (CSS px) on a screen `W` wide:
 * fading out over the sky's left fade (from `bandEnd` to `bandSolid`) like
 * the sky, but along its own curve, the square root of the way left. The
 * sky's smootherstep runs out flat, so on it the moon was under 5 % for its
 * last minute up and looked set a minute early (owner, 2026-10-20); on this
 * one it is still ~40 % a minute before the set, ~17 % ten seconds before,
 * and gone at it (its centre at `bandSolid`, `moonPath`).
 */
export function moonBandK(x: number, W: number): number {
  const s = bandSolid(W), e = bandEnd(W);
  // No band: nothing to fade into (the moon leaves over the edge, `moonPath`).
  if (e <= s) return 1;
  return Math.sqrt(clamp((x - s) / (e - s), 0, 1));
}

/** The moon's place at `u` (0 rise … 1 set) on `P`: x even along it, y on a sine arc. */
export function moonAt(P: MoonPath, u: number, out: Float32Array): void {
  out[0] = lerp(P.x0, P.x1, u);
  out[1] = P.yBase - (P.yBase - P.yTop) * Math.sin(Math.PI * clamp(u, 0, 1));
}

/**
 * A glint's core at full strength (a beam's; a thin ray's by its tier,
 * beams.ts TIER_GLINT): under 1, so the glints fade from the first moment
 * the rays do (owner item 81: they were drawn at 1.1–1.3 and clipped at 1,
 * so a fading glint stayed).
 */
const GLINT_CORE = 0.95;
/** A thin ray's strength by tier (owner item 80: a little weaker than the beams, or much weaker). */
const RAY_TIER: Readonly<Record<'m' | 'w', number>> = { m: 1, w: 0.4 };
/** A thin ray's alpha (its body and its core; was 0.2, then 0.085): subtle, not a spotlight (owner items 78, 83; by eye from headless screenshots). Their glints go by `turnGlint`, not by this. */
const RAY_ALPHA = 0.0425;

/** A beam's layers: width (× its half-width) and alpha: a soft wide glow, the body, a thin core (about a third as strong as before owner item 78, which found them spotlights; half that, item 83). */
const BEAM_LAYERS: ReadonlyArray<readonly [number, number]> = [
  [2.2, 0.011],
  [1, 0.025],
  [0.3, 0.0325],
];

/** The sun's own light (its hot spot, its hazy glow, the ray front's band), the same in both turns: half of before (owner item 83). */
const SUN_LIGHT = 0.5;

/**
 * The turn's rays and beams are drawn into a layer at LAYER_K times their
 * alpha, multiplied there by a fixed grain (GRAIN_MIN … 1 per pixel) and
 * copied onto the sky at LAYER_A (owner items 88, 89). A ray adds only a few
 * 8-bit levels to the sky and globalAlpha is itself 8-bit, so drawn
 * directly each level came at once over a whole ray and it popped; dithered
 * in time (a random level each frame) it flickered. Through the grain each
 * pixel takes its step at its own moment, and nothing changes from frame to
 * frame but the light itself.
 */
const LAYER_A = 21 / 255;
const GRAIN_MIN = 0.5;
const LAYER_K = 1 / (LAYER_A * (1 + GRAIN_MIN) * 0.5);
/** The layer's resolution, a share of the sky's (drawn scaled up: a quarter of the pixels to clear, grain and copy each frame). */
const LAYER_SCALE = 0.5;
/** The shadow mask's resolution, a share of the sky's (`shadowMask`). */
const SHADOW_SCALE = 0.25;
/** The grain tile's side, px. */
const GRAIN_N = 256;
/** A sunset's rays this much stronger from 8 s before the night (owner item 89). */
const SET_RAYS_LATE = 1;
/**
 * A sunset's dusk light (turnDusk) at its strongest (owner items 105, 106):
 * a core round the sun (radius × max(W, H), x and y scale, alpha at its
 * middle) and a faint, flat halo further out that does not reach the
 * screen's bottom; its colour.
 */
const DUSK_LAYERS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.28, 1.25, 1, 0.3],
  [0.6, 1.4, 0.5, 0.06],
];
const DUSK_C = '255,96,44';
/**
 * The sky cache's resolution during a turn, a share of the canvases' (item
 * 112): its colours move every frame there, and at full size rebuilding it
 * cost ~13 ms a frame in Firefox. Its gradients are smooth over hundreds of
 * px, so the cache scaled up looks the same.
 */
const SKY_TURN_SCALE = 0.25;
/** So long the quiet darkness stays before it goes, s. */
const GREY_S = 10;

/** The left band's strength (`skyNow[10]`) above which its solid part takes the whole sky (under half an 8-bit level left): nothing drawn or copied there. */
const SKY_BAND_FULL = 0.998;

/** The ray front's strips through the left band's fade (drawRaysFront). */
const FRONT_STRIPS = 8;

/** A sunset's rays, beams and their glints against a sunrise's: dimmed ~40 % all through (owner item 104). */
const SET_RAYS_DIM = 0.6;
/** The thin rays' shimmer depth (was 0.3: 0.85 ± 0.15; owner item 89: it flickered). */
const RAY_SHIMMER = 0.1;

/** The grain for a layer of w × h px: a GRAIN_N tile repeated, on a canvas of its own (one image copy a frame; a pattern fill cost more). */
function grainLayer(w: number, h: number): Cv {
  const t = mkCanvas(GRAIN_N, GRAIN_N), tq = ctx2dCpu(t), im = tq.createImageData(GRAIN_N, GRAIN_N);
  const R = rng(4242);
  for (let i = 0; i < GRAIN_N * GRAIN_N; i++) {
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255;
    im.data[i * 4 + 3] = Math.round(255 * (GRAIN_MIN + (1 - GRAIN_MIN) * R()));
  }
  tq.putImageData(im, 0, 0);
  const c = mkCanvas(w, h), q = ctx2d(c);
  for (let y = 0; y < h; y += GRAIN_N) for (let x = 0; x < w; x += GRAIN_N) q.drawImage(t, x, y);
  return c;
}

/**
 * Takes the left band's fade out of `q` along the sky's curve (band.ts): the
 * sun's light stays over the sky (owner item 104). `gl` is band.ts
 * `bandGradient` over 0 … bandEnd(W); only the fade from `x0` is filled, the
 * solid part left of it holds nothing (never drawn into).
 */
function bandCut(q: Ctx, gl: CanvasGradient, x0: number, W: number, H: number): void {
  const lw = bandEnd(W);
  if (lw <= x0) return;
  const op = q.globalCompositeOperation, ga = q.globalAlpha;
  q.globalCompositeOperation = 'destination-out';
  q.globalAlpha = 1;
  q.fillStyle = gl;
  q.fillRect(x0, 0, lw - x0, H);
  q.globalCompositeOperation = op;
  q.globalAlpha = ga;
}

/** The clock's next sunrise or sunset begins within TURN_PREP_S. */
function turnSoon(env: Env): boolean {
  const now = Date.now(), soon = (at: number): boolean => at >= 0 && now >= at - (TURN_S + TURN_PREP_S) * 1000 && now < at;
  return soon(env.settled.dayAt) || soon(env.settled.nightAt);
}
/** The turn's layers are made this long (s) before its first second (`turnSoon`). */
const TURN_PREP_S = 10;

/** How much of a frame glint shows at hit `h` on a screen `W` wide: none in the left band, as its ray (owner item 104). */
function hitBand(h: BeamHit, W: number): number {
  return bandK(h.side === 'l' ? h.p.x : h.side === 'r' ? h.p.x + h.p.w : h.c, W);
}

/** Fills one convex polygon (flat x, y list): one path, one subpath. */
function polyFill(g: Ctx, P: readonly number[]): void {
  g.beginPath();
  g.moveTo(P[0]!, P[1]!);
  for (let i = 2; i < P.length; i += 2) g.lineTo(P[i]!, P[i + 1]!);
  g.closePath();
  g.fill();
}

class Sky {
  /** The turn's ray layer and its grain (LAYER_A), and the sun's light layer, at LAYER_SCALE (`layers`): made ahead of a turn at this size. */
  rayL: Cv | null = null;
  rayLg: Ctx | null = null;
  grain: Cv | null = null;
  sunL: Cv | null = null;
  sunLg: Ctx | null = null;
  /** The layers' scale to CSS px (dpr × LAYER_SCALE). */
  layerD = 1;
  /** The band's cut for the sun's layer (band.ts bandGradient). */
  bandGl: CanvasGradient | null = null;
  /** The ray layer's drawn bounds this frame (CSS px: x0, y0, x1, y1) and the last frame's to clear (layer px). */
  readonly bb = new Float64Array(4);
  readonly lb = new Float64Array(4);
  /** The panes' shadow polygons this frame (`shadowGeom`): flat x, y in shXY, polygon i from shAt[i], shLen[i] numbers. */
  shXY = new Float32Array(1024);
  shAt = new Int32Array(64);
  shLen = new Int32Array(64);
  shN = 0;
  shUsed = 0;
  readonly notch: number[][] = [];
  /** The shadow mask (`shadowMask`), its scale to CSS px and its drawn bounds (mask px). */
  shM: Cv | null = null;
  shMg: Ctx | null = null;
  shD = 1;
  readonly mb = new Float64Array(4);
  /** The dusk light's gradients (round 0, 0) and their radii. */
  readonly duskG: (CanvasGradient | undefined)[] = [];
  readonly duskR: number[] = [];
  /** The thin rays' cores this frame: from, to angle and strength per ray. */
  readonly cores = new Float32Array(TURN_RAY_N * 3);
  T = 0;
  W = 0;
  H = 0;
  dpr = 0;
  readonly noise: (x: number, y: number) => number;
  readonly th: ThemeInfo;
  readonly SKY: typeof SKY_DARK;
  palW = new Float32Array(NP);
  palT = new Float32Array(NP);
  col = new Float32Array(3);
  cover = 0;
  /** The deck's cover now: follows the weather's by `coverStep` (-1 before the first frame). */
  coverS = -1;
  coverT = 0;
  coverShape = 0;
  wet = 0;
  /** The grey on its way to the weather's (SKY_GREY; `wet` is it, held back by the clouds). */
  wetS = 0;
  fogK = 1;
  first = true;
  dark: { t0: number; k: number } | null = null;
  darkG = 0;
  lift: { t0: number; k: number; dur: number } | null = null;
  shoot = { on: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, next: 5 };
  starSpr: Cv;
  /** The moon's two halos in one sprite (HALO_OUT wide in halo units). */
  halo: Cv;
  readonly glints: Glints;
  readonly life: DayLife;
  /** The rate the day life needs now (0: still). */
  lifeFps = 0;
  lastShootGlint = 0;
  u: number;
  /** The almanac's moon place last seen. */
  moonUWas: number;
  moonSet: { u0: number; t0: number; dur: number } | null = null;
  moonPres: number;
  /** Without a clock to the minute: where the moon should be (game u; NaN unknown), moved on at its pace. */
  fbU = NaN;
  /** The moon fades out to be placed anew (a correction too big to glide out). */
  relocate = false;
  /** Wall ms of the last moon step (a gap: a hidden tab). */
  moonWall = 0;
  /** The clock places the moon (its rise and set are known). */
  moonClock = false;
  moonVis = 0;
  mVisNow = 0;
  mx = 0;
  my = 0;
  /** The cached sky's inputs: top rgb, horizon rgb, alpha, glow side, glow, day depth, left fade (×100 where noted). */
  skyNow = new Float32Array(11);
  skyLast = new Float32Array(11).fill(-1);
  sideU = SUN_U;
  /** The glow colour on the light side (its strength is skyNow[8]). */
  glowC: Rgb = [0, 0, 0];
  /** How far the sun moment is (0..1; -1 without one), and which it is (the clock's sunrise or sunset, or none). */
  momentP = -1;
  mKind: TurnKind | null = null;
  /** The blue day sky's share (0..1, eased toward the `daySky` switch), and whether it moved. */
  dayK = 1;
  dayMoving = false;
  /** The outdoors crossfade (0..1, eased) last frame, and whether it moved. */
  outWas = 0;
  outMoving = false;
  /** The cloud cover or the sky's palette is on its way somewhere (a transition: the fast rate). */
  trans = false;
  /** The cloud deck was drawn last frame. */
  deckOn = false;
  /** Something moved in the last frame (stars, moon, clouds, a sky redraw); `still` counts frames without. */
  moving = false;
  still = 0;
  ox = 0;
  oz = 0;
  pts = new Float32Array(4 * NB);
  S = new Float32Array(2);
  /** The sun moment's strong beams this frame (owner feedback 37), their strength (0: none) and frame-line hits. */
  beams: Beam[] = [];
  /** The frame glints' strength this frame (sunturn.ts `turnGlint`, owner items 80, 81). */
  glintK = 0;
  /** The day's sun for the glimpses: `sunU` eased (-1 before the first frame), and its place. */
  sunUs = -1;
  daySun = new Float32Array(2);
  /** A turn's stars are coming or going (sunturn.ts `turnStars`). */
  starsIn = false;
  /** The turn's `s` this frame (sunturn.ts: which rays and beams are there yet). */
  turnS = 0;
  /** The turn's ray fan this frame: its lower and upper edge (beams.ts turnFan). */
  fan = new Float32Array(2);
  /** The thin rays this frame (`k` their glint by tier, 0..1): they glint where they cross a frame line too (owner items 68, 78, 80). */
  rays: Beam[] = [];
  hits: BeamHit[] = [];
  boxes: Box[] = [];
  /** The faint top lift's rects (rimshape.ts), reused every frame. */
  private readonly liftRects: number[] = [];
  tri = [0, 0, 0, 0, 0, 0];
  pIn: number[][] = [];
  pOut: number[][] = [];
  S2 = new Float32Array(2);
  hor0 = 0;
  hor1 = 0;
  hor2 = 0;
  starVis = 0;
  /** The state was set at once (a jump): the moon follows at once on the next frame. */
  moonSnap = false;
  // set by resize
  built = false;
  skyH = 0;
  /** The small stars in two twinkle groups: x, y, size, alpha each (drawn one by one: two full-size layers cost ~5 ms a frame to copy in Firefox, item 112). */
  starL: Float32Array[] = [];
  starCol = '#fff';
  /** The two groups as layers (GPU canvases only, `env.cpu` false). */
  starCv: Cv[] = [];
  big = new Float32Array(0);
  nBig = 0;
  moon: MoonSurface | null = null;
  mpath: MoonPath = { x0: 0, x1: 0, yBase: 0, yTop: 0 };
  gTopRed: CanvasGradient | null = null;
  gRightRed: CanvasGradient | null = null;
  gLeftRed: CanvasGradient | null = null;
  /** The left band taken out of the cloud deck (deck pixels; owner item 96). */
  deckLeft: CanvasGradient | null = null;
  gLift: CanvasGradient | null = null;
  /** The quiet darkness (`Env.quietDark`): a grey over all of the page, little of it behind the text, and more from the upper right; how far it has come, 0 to 1. */
  gGrey: CanvasGradient | null = null;
  gGreyTop: CanvasGradient | null = null;
  private grey = { k: 0, at: 0 };
  hY = 0;
  dw = 1;
  dh = 1;
  dP!: Cv;
  dN!: Cv;
  dC!: Cv;
  dF!: Cv;
  gP!: Ctx;
  gN!: Ctx;
  gC!: Ctx;
  gF!: Ctx;
  bimg!: ImageData;
  rZ = new Float32Array(0);
  rA = new Float32Array(0);
  rH = new Float32Array(0);
  cX = new Float32Array(0);
  rowD = new Float32Array(0);
  bRow = 0;
  /** How far the deck's next key frame is (0..1): its rows built so far and the cross-fade's weight. */
  bPh = 0;
  bk = { th: 0.9, a: 0, lit: [0, 0, 0], sh: [0, 0, 0], hz: [0, 0, 0], ox: 0, oz: 0, f: 1, rising: true, flat: 0 };
  deckEmpty = true;
  skyCv!: Cv;
  skyCg!: Ctx;
  /** The cached sky's drawn height (CSS px): only that much is copied. */
  skyDrawH = 0;
  /** The cache's resolution (px per CSS px): half the canvases' during a turn (`skyHalf`). */
  skyR = 1;
  skyHalf = false;
  /** Where the cached sky starts (CSS px): the band's solid part when it takes the whole sky there. */
  skyX = 0;
  /** The band's cut for the cache (band.ts bandGradient) and its strength and width. */
  skyBand: CanvasGradient | null = null;
  skyBandK = 0;
  skyBandW = 0;

  constructor(env: Env, prev: Sky | null) {
    this.noise = env.noise;
    this.th = env.theme;
    this.SKY = skyTable(env.theme);
    this.starSpr = starSprite(env.theme);
    this.halo = haloSprite();
    this.glints = new Glints(env.theme);
    this.life = new DayLife(env.theme);
    const mu = env.raw.moonU;
    this.u = env.raw.moonUp ? (mu >= 0 ? mu : MOON_START) : NO_MOON;
    this.moonUWas = mu;
    this.moonPres = env.raw.moonUp ? 1 : 0;
    if (prev) {
      // a theme change: the sky keeps going where it was (no moon or cloud jump)
      this.T = prev.T;
      this.u = prev.u;
      this.moonUWas = prev.moonUWas;
      this.fbU = prev.fbU;
      this.relocate = prev.relocate;
      this.moonWall = prev.moonWall;
      this.coverS = prev.coverS;
      this.coverShape = prev.coverShape;
      this.moonPres = prev.moonPres;
      this.moonSet = prev.moonSet;
      this.moonVis = prev.moonVis;
      this.ox = prev.ox;
      this.oz = prev.oz;
      this.sideU = prev.sideU;
      this.dayK = prev.dayK;
    } else this.dayK = env.cats.daySky ? 1 : 0;
  }

  /**
   * Builds what depends on the canvas size. Pane moves and other layout
   * changes do not come here with the same size: the sky does not depend on
   * them (owner feedback 6). Everything is placed relative to W × H, so a
   * real size change re-makes the same picture at the new size.
   */
  resize(env: Env): void {
    const W = env.W, H = env.H, d = env.dpr;
    if (this.built && W === this.W && H === this.H && d === this.dpr) return;
    this.built = true;
    this.W = W;
    this.H = H;
    this.dpr = d;
    this.skyH = H * SKY_H_DAY;
    // Stars: the upper sky, denser toward the top, reaching lower on the right; fixed relative places.
    const sh0 = H * STARS_H;
    const sh = Math.ceil(H * STARS_H_RIGHT);
    // about as dense as before over the deeper field
    const n = Math.min(520, Math.round((W * (sh0 + sh) * 0.62) / 2400));
    const R = rng(777);
    const starCol = adapt([223, 231, 255], this.th);
    this.starCol = `rgb(${starCol[0]},${starCol[1]},${starCol[2]})`;
    const small: number[][] = [[], []];
    const big: number[] = [];
    for (let i = 0; i < n; i++) {
      const k = R();
      const xr = R(), x = Math.round(W * (0.01 + 0.98 * xr)) + 0.5;
      const lim = sh0 + (sh - sh0) * sst(0.45, 0.95, xr);
      const y = Math.round(6 + (lim - 10) * Math.pow(R(), 1.35)) + 0.5;
      // the left band keeps no stars (owner item 99): baked into their brightness
      const br = (0.4 + Math.pow(R(), 1.8) * 0.6) * (1 - 0.5 * sst(0.5, 1, y / lim)) * bandK(x, W), ph2 = R() * TAU, fr = 0.6 + R() * 2.6;
      if (br < 0.004) continue;
      if (k > 0.965) {
        big.push(x, y, br, ph2, fr);
        continue;
      }
      const cls = k > 0.7 ? 1 : 0, sz = cls ? 2 : 1.3;
      small[i & 1]!.push(x - sz / 2, y - sz / 2, sz, Math.min(1, br * (cls ? 1.1 : 0.85)));
    }
    this.starL = small.map((a) => new Float32Array(a));
    // on the GPU (Chromium) two layer copies cost less than ~500 small fills
    this.starCv = env.cpu
      ? []
      : this.starL.map((A) => {
          const c = mkCanvas(W * d, sh * d), q = ctx2d(c);
          q.setTransform(d, 0, 0, d, 0, 0);
          q.fillStyle = this.starCol;
          for (let i = 0; i < A.length; i += 4) {
            q.globalAlpha = A[i + 3]!;
            q.fillRect(A[i]!, A[i + 1]!, A[i + 2]!, A[i + 2]!);
          }
          return c;
        });
    this.big = new Float32Array(big);
    this.nBig = big.length / 5;
    const MR = Math.round(clamp(H * 0.05, 30, 56));
    if (!this.moon || this.moon.R !== MR) this.moon = new MoonSurface(MR, env.noise, this.th.light);
    this.moon.phase = -1;
    this.mpath = moonPath(W, H, MR);
    this.life.resize(W, H);
    const bk = env.back;
    this.gTopRed = bk.createLinearGradient(0, 0, 0, H * 0.45);
    this.gTopRed.addColorStop(0, 'rgba(120,10,18,.85)');
    this.gTopRed.addColorStop(0.45, 'rgba(70,6,12,.4)');
    this.gTopRed.addColorStop(1, 'rgba(40,4,8,0)');
    this.gRightRed = bk.createRadialGradient(W, 0, 0, W, 0, H * 0.95);
    this.gRightRed.addColorStop(0, 'rgba(130,10,18,.8)');
    this.gRightRed.addColorStop(0.45, 'rgba(80,6,12,.35)');
    this.gRightRed.addColorStop(1, 'rgba(40,4,8,0)');
    this.gLeftRed = bk.createRadialGradient(0, 0, 0, 0, 0, H * 0.6);
    this.gLeftRed.addColorStop(0, 'rgba(110,8,14,.7)');
    this.gLeftRed.addColorStop(1, 'rgba(40,4,8,0)');
    this.gGrey = bk.createLinearGradient(0, 0, W, 0);
    this.gGrey.addColorStop(0, 'rgba(62,58,80,.12)');
    this.gGrey.addColorStop(0.4, 'rgba(62,58,80,.16)');
    this.gGrey.addColorStop(1, 'rgba(62,58,80,.42)');
    this.gGreyTop = bk.createRadialGradient(W, 0, 0, W, 0, W * 0.8);
    this.gGreyTop.addColorStop(0, 'rgba(48,44,66,.46)');
    this.gGreyTop.addColorStop(0.45, 'rgba(56,52,74,.2)');
    this.gGreyTop.addColorStop(1, 'rgba(62,58,80,0)');
    this.gLift = bk.createLinearGradient(0, 0, 0, H * 0.3);
    const L = (r: number, g: number, b: number, a: number): string => adaptCss(r, g, b, a, this.th);
    this.gLift.addColorStop(0, L(180, 190, 215, 0.5));
    this.gLift.addColorStop(0.5, L(140, 150, 180, 0.14));
    this.gLift.addColorStop(1, L(120, 130, 160, 0));
    this.rayL = this.rayLg = this.sunL = this.sunLg = this.grain = this.shM = this.shMg = null;
    this.duskG.length = 0;
    const sr = (this.skyR = d * (this.skyHalf ? SKY_TURN_SCALE : 1));
    this.skyCv = mkCanvas(W * sr, Math.ceil(this.skyH) * sr);
    this.skyCg = ctx2d(this.skyCv);
    this.skyCg.setTransform(sr, 0, 0, sr, 0, 0);
    this.skyBand = null;
    this.skyLast[0] = -1;
    this.setupDeck(env);
    // The clouds at the new size at once (no empty sky while the deck rebuilds).
    if (!this.first) this.deckNow();
  }

  onEvent(env: Env, name: WeatherEvent | 'position' | 'jump'): void {
    if (name === 'jump') {
      // set at once: the moon too, at the next frame (owner item 108: a moon not in the new state faded out over seconds)
      this.moonSnap = true;
    } else if (name === 'moon.rise') {
      // A moon already up or on its way in keeps its place: never a jump. The
      // clock places it on its own (owner item 69); without one it fades in
      // at its rise place, its centre just inside the right edge.
      this.moonSet = null;
      if (!this.moonClock) {
        if (!(this.u > NO_MOON && this.moonPres > 0.02)) {
          this.u = 0;
          this.moonPres = 0;
        }
        this.fbU = Math.max(0, this.u);
      }
    } else if (name === 'moon.set') {
      // With the clock it goes out on its own at its pace. Without: near its
      // end it goes on at its own pace; a moon far from it hurries off.
      const u = this.u;
      if (u > NO_MOON && !this.moonClock) this.moonSet = { u0: u, t0: this.T, dur: u > 0.9 ? Math.max(4, ((1 - u) * MOON_UP_S) / Math.max(0.01, env.moonSpeed)) : 8 + 18 * (1 - u) };
    } else if (name === 'birds') {
      this.life.birdsNow();
    } else if (name === 'glimpse') {
      this.life.glimpseNow();
    } else if (name === 'insect') {
      this.life.insectNow();
    } else if (name === 'shoot') {
      if (env.cats.sky) this.launchShoot(env);
    } else if (name === 'darkness.start' || name === 'darkness.grow') {
      if (!env.cats.darkness) return;
      this.dark = { t0: this.T, k: name === 'darkness.start' ? 1 : 0.85 };
      this.lift = null;
    } else if (name === 'darkness.shrink' || name === 'darkness.end' || name === 'darkness.end-soon') {
      if (!env.cats.darkness) return;
      const k = name === 'darkness.end' ? 1 : name === 'darkness.shrink' ? 0.75 : 0.4;
      if (this.dark) {
        const t = this.T - this.dark.t0;
        const over = this.quiet(env) ? GREY_S : 4.2;
        if (t < over) this.dark.t0 = this.T - over;
      }
      this.lift = { t0: this.T, k, dur: 2.2 + k * 1.4 };
    }
  }

  frame(env: Env, dt: number): boolean {
    this.T += dt;
    this.glints.dpr = env.dpr;
    const T = this.T, m = env.mix, skyOn = env.cats.sky;
    // Going in or out: one even crossfade of the whole sky (gradient, clouds,
    // stars, moon, day life), the director's linear 5 s with soft ends; the
    // cached sky is copied at this alpha, not redrawn (owner feedback 27).
    const out = sst(0, 1, m.outdoors);
    this.outMoving = Math.abs(out - this.outWas) > 1e-4;
    this.outWas = out;
    this.moving = this.outMoving;
    this.deckOn = false;
    // The blue day sky switched on or off: it fades (~3 s), no jump.
    const dkT = env.cats.daySky ? 1 : 0, dk0 = this.dayK;
    this.dayK = Math.abs(dkT - dk0) < 0.002 ? dkT : ease(dk0, dkT, dt, 0.8);
    this.dayMoving = this.dayK !== dk0;
    let wSun = m.sun, wMoon = m.moon, wNight = m.dark;
    const ws = wSun + wMoon + wNight;
    if (ws > 0.001) {
      wSun /= ws;
      wMoon /= ws;
      wNight /= ws;
    } else wNight = 1;
    const skyVis = skyOn ? out : 0;
    // The cloud cover eases in fast, then slower (owner item 94; feedback 23): the
    // deck's threshold relaxes from the noise's peaks, so clouds come one by
    // one, and the upwind side first (see buildRows). Indoors (no weather
    // value) the cover and the wetness of the last outdoor room are kept, so
    // the sky fades out and back in as it was.
    const inside = env.settled.weather === null;
    const coverT = inside ? this.coverT : clamp(m.clouds, 0, 1);
    if (this.coverS < 0) {
      this.coverS = coverT;
      this.wetS = inside ? 0 : SKY_GREY[env.settled.weather ?? ''] ?? 0;
    }
    else if (!inside) {
      this.coverS = coverStep(this.coverS, coverT, dt, env.speed);
      this.wetS = ease(this.wetS, SKY_GREY[env.settled.weather ?? ''] ?? 0, dt * env.speed, 2);
    }
    this.coverT = coverT;
    // the deck's shapes: those of a higher cover at once, a lower one once the cover has come down to it
    if (coverT >= this.coverShape - 1e-3 || this.coverS <= coverT + 0.01) this.coverShape = coverT;
    const cover = this.coverS;
    // the sky's grey: heavy rain and snow overcast (owner item 92), after the clouds (item 95)
    const wet = inside ? this.wet : wetOf(this.wetS, cover);
    this.cover = cover;
    this.wet = wet;
    this.fogK = 1 - m.fog * 0.55;

    const t = this.palT;
    t.fill(0);
    t[0]! += wSun * (1 - wet * 0.85);
    t[1]! += wSun * wet * 0.85;
    t[5]! += wMoon * (1 - wet * 0.5);
    t[6]! += wMoon * wet * 0.5 + wNight;
    // mI: the turn's strength (tint, palette, glow); rI: its rays and beams (from its first second, owner item 62)
    let mP = -1, mI = 0, e1 = 0, rI = 0, gI = 0;
    // Sunrise and sunset: the clock's last 60 s of the night or the day, until
    // the day or night begins (the director's `riseS` / `setS`); strength,
    // glow, palette and colours by time (sunturn.ts, owner items 71, 72, 76, 77).
    const on = (x: number): boolean => skyOn && turnOn(x);
    const kind = on(env.rise) ? 'rise' : on(env.set) ? 'set' : null;
    if (kind) {
      const ts = kind === 'rise' ? env.rise : env.set;
      this.turnS = ts;
      mP = turnProgress(ts);
      e1 = turnPalette(ts, kind);
      mI = turnIntensity(ts, kind);
      rI = turnRays(kind, ts);
      gI = turnGlow(kind, ts);
      this.glintK = turnGlint(kind, ts) * out;
      e1 *= out;
      for (let i = 0; i < NP; i++) t[i]! *= 1 - e1;
      keyPal(kind === 'rise' ? RISE_K : SET_K, mP, t, e1);
      keyCol(kind === 'rise' ? RISE_C : SET_C, mP, this.col);
      this.sunPlace(env, kind, mP);
    }
    this.momentP = mP;
    this.mKind = kind;
    // the turn's layers ready before its first frame (item 112)
    if (!this.rayLg && skyOn && (kind || turnSoon(env))) this.layers(env);
    if (this.first) this.palW.set(t);
    const pTau = kind ? 0.35 : 0.6;
    let palD = 0;
    for (let i = 0; i < NP; i++) {
      this.palW[i] = ease(this.palW[i]!, t[i]!, dt, pTau);
      palD = Math.max(palD, Math.abs(this.palW[i]! - t[i]!));
    }
    this.trans = palD > 0.003 || (!inside && Math.abs(this.coverS - coverT) > 1e-3);

    const b = env.back;
    this.skyColour(env, wSun, wMoon, wNight, mI, skyVis);
    const rays = (rI > 0.002 || gI > 0.002) && out > 0.02;
    // in a turn the sky goes under the sun's light in its layer: one copy for both (drawRaysBack)
    if (rays) this.drawRaysBack(env, rI * out, gI * out, this.skyCache(env, dt, mI));
    if (skyOn) {
      // a sunrise's stars fade as its light comes, a sunset's come after its last rays (owner items 76, 77)
      const st = turnStars(env.rise, env.set);
      // a sunset's stars still fill in for 5 s into the night: at the fast rate, as before it (owner item 83)
      this.starsIn = st > 0 && st < 1 && this.starVis > 0.003;
      this.drawStars(b, env, wMoon, wNight, out * st);
      this.drawMoon(b, env, dt, wSun, wMoon, wNight, out);
      this.drawDeck(b, env, dt, out);
      // Day life: birds, an insect, tufts on a clear day, a sun glimpse (owner feedback 22).
      const day = out * wSun * (1 - clamp(mI * 2, 0, 1));
      // The glimpses' sun follows the day (owner item 65): `sunU` comes in steps
      // of SUN_U_STEP, so it glides; unknown counts as mid-morning.
      const su = env.settled.sunU < 0 ? 0.3 : env.settled.sunU;
      this.sunUs = this.sunUs < 0 || Math.abs(su - this.sunUs) > 0.2 ? su : ease(this.sunUs, su, dt, 8);
      sunPoint(sunPsi('day', this.sunUs), env.W, env.H, this.daySun);
      this.lifeFps = this.life.frame(
        b,
        T,
        dt,
        {
          life: day * (1 - wet * 0.8) * (1 - this.darkG),
          tufts: day * (1 - sst(0, 0.15, cover)) * (1 - wet) * this.fogK,
          sun: day * (1 - wet) * (1 - cover) * this.fogK,
          sunU: env.settled.sunU,
          sx: this.daySun[0]!,
          sy: this.daySun[1]!,
          block: glimpseBlocked(Date.now(), env.rise, env.set, env.settled.dayAt, env.settled.nightAt),
        },
      );
    } else {
      this.starsIn = false;
      this.starVis = 0;
      this.mVisNow = 0;
      this.lifeFps = 0;
    }
    if (this.dark) this.drawDark(b, env, out);
    if (this.lift) this.drawLift(b, env, out);
    if (!rays) this.drawSky(b, env, dt, mI);
    if (skyOn) this.drawShoot(b, env, dt, out);
    if (rays) this.drawRaysFront(env, mP, rI * out, gI * out);
    if (mI > 0.002 && out < 0.98) this.drawIndoorTint(env, mI * (1 - out));
    this.drawGlints(env.front, env);
    const glinting = this.glints.draw(env.front, T);
    this.first = false;
    this.still = this.moving ? 0 : this.still + 1;
    return skyVis > 0.003 || !!this.mKind || !!this.dark || !!this.lift || this.shoot.on || glinting || this.lifeFps > 0 || this.moonVis * this.moonPres > 0.01;
  }

  skyColour(env: Env, wSun: number, wMoon: number, wNight: number, mI: number, out: number): void {
    const s = this.skyNow, wet = this.wet, SKY = this.SKY;
    let tr = 0, tg = 0, tb = 0, hr = 0, hg = 0, hb = 0, a = 0;
    const acc = (P: SkyCol, w: number): void => {
      if (w < 0.0005) return;
      tr += P.top[0] * w;
      tg += P.top[1] * w;
      tb += P.top[2] * w;
      hr += P.hor[0] * w;
      hg += P.hor[1] * w;
      hb += P.hor[2] * w;
      a += P.a * w;
    };
    acc(SKY.grey, wSun * wet * 0.8);
    acc(SKY.moon, wMoon * (1 - wet * 0.45));
    acc(SKY.night, wNight + wMoon * wet * 0.45);
    // The blue day sky, unless switched off on its own (owner feedback 36):
    // then its share is see-through, in the colours of the rest of the sky,
    // so the night (or grey) sky fades in from the page background as
    // smoothly as it would from the blue.
    const wDay = wSun * (1 - wet * 0.8), dk = this.dayK;
    if (wDay > 0.0005) {
      const wo = 1 - wDay;
      const D = SKY.day;
      if (dk < 0.999) {
        const n = wo > 0.002 ? 1 / wo : 0, N = SKY.night;
        const ot = n ? [tr * n, tg * n, tb * n] : N.top, oh = n ? [hr * n, hg * n, hb * n] : N.hor;
        const k = wDay;
        tr += lerp(ot[0]!, D.top[0], dk) * k;
        tg += lerp(ot[1]!, D.top[1], dk) * k;
        tb += lerp(ot[2]!, D.top[2], dk) * k;
        hr += lerp(oh[0]!, D.hor[0], dk) * k;
        hg += lerp(oh[1]!, D.hor[1], dk) * k;
        hb += lerp(oh[2]!, D.hor[2], dk) * k;
        a += D.a * dk * k;
      } else acc(D, wDay);
    }
    if (mI > 0.002) {
      // A tint of the moment's colour, mostly toward the horizon. A sunset
      // keeps the blue day sky until late (owner feedback 29): its tint grows
      // as the director's slow change to night starts; a sunrise tints the
      // night early and lets the day come through.
      const c = this.col, p = this.momentP;
      const k = mI * (this.mKind === 'set' ? 0.1 + 0.4 * sst(0.3, 0.75, p) : 0.5 - 0.3 * sst(0.4, 0.85, p));
      tr = lerp(tr, c[0]! * 0.7, k * 0.6);
      tg = lerp(tg, c[1]! * 0.7, k * 0.6);
      tb = lerp(tb, c[2]! * 0.7, k * 0.6);
      hr = lerp(hr, c[0]!, k);
      hg = lerp(hg, c[1]!, k);
      hb = lerp(hb, c[2]!, k);
      a = lerp(a, this.th.light ? 0.35 : 0.62, k);
    }
    const fl = clamp(env.shared.flash || 0, 0, 1) * out;
    if (fl > 0.01 && !this.th.light) {
      const k = fl * 0.5;
      tr = lerp(tr, 180, k);
      tg = lerp(tg, 188, k);
      tb = lerp(tb, 212, k);
      hr = lerp(hr, 196, k);
      hg = lerp(hg, 204, k);
      hb = lerp(hb, 226, k);
      a = lerp(a, 0.75, k);
    }
    // not times `out`: the cached sky is copied at that alpha (a smooth fade without redraws)
    a *= this.fogK * (1 - 0.2 * this.cover);
    // The glow on the light side: the sun by day (none under a grey, wet sky
    // or in a sun moment, which has its own light), a cool lift toward the
    // moon or the horizon at night, hardly any in darkness.
    // (the warm glow belongs to the blue day sky: not with it switched off)
    const sun = wSun * (1 - wet * 0.9) * (1 - clamp(mI * 2, 0, 1)) * dk;
    const cool = wMoon * 0.16 + wNight * 0.07;
    const vis = this.fogK * (1 - 0.5 * this.cover);
    const light = this.th.light;
    s[8] = (sun * (light ? 0.34 : 0.36) + cool * (1 - sun)) * vis * 100;
    const sc = light ? SUN_GLOW_LIGHT : SUN_GLOW_DARK, gc = this.glowC, ks = clamp(sun / Math.max(0.001, sun + cool), 0, 1);
    // night lift: lighter than the horizon on dark, the horizon colour itself on paper
    for (let c = 0; c < 3; c++) {
      const h = c === 0 ? hr : c === 1 ? hg : hb;
      const nc = light ? h : Math.min(255, h * (1.25 - c * 0.05) + 30 - c * 4);
      gc[c] = lerp(nc, sc[c]!, ks);
    }
    this.hor0 = hr;
    this.hor1 = hg;
    this.hor2 = hb;
    // How far down the sky reaches: by day to ~30 % above the bottom, at night
    // less (feedback 22). An overcast day reaches as far: it is still day (item 95).
    s[9] = wSun * dk * 100;
    // The bright day sky keeps the top left dark for the text there (owner feedback 28).
    // (the grey day sky too, owner item 96)
    // A sunrise's and a sunset's tint stay over the sky too (owner item 104):
    // a sunrise's band comes in with its first seconds, before the day's sun
    // weight; a sunset's stays to its last seconds, then the night sky's own.
    const turnBand = this.mKind === 'rise' ? sst(-60, -48, this.turnS) : this.mKind === 'set' ? 1 - sst(-8, 0, this.turnS) : 0;
    s[10] = Math.max(wSun, turnBand) * 100;
    s[0] = tr;
    s[1] = tg;
    s[2] = tb;
    s[3] = hr;
    s[4] = hg;
    s[5] = hb;
    s[6] = a;
  }

  /**
   * The sky: a vertical gradient (top colour → horizon colour, fading out at
   * skyH) and a soft radial glow on the light side, drawn once into a cached
   * canvas whenever the colours have moved enough, then copied under
   * everything already on the back layer. A settled sky is one image copy
   * per frame (Firefox draws these canvases on the CPU). The cache is at
   * full resolution, at half during a turn, when its colours move every
   * frame (item 112: rebuilding it at full size cost ~13 ms a frame in
   * Firefox; the gradients are smooth, so the scaled-up copy looks the
   * same). Where the left band takes the whole sky, nothing is drawn or
   * copied.
   */
  drawSky(b: Ctx, env: Env, dt: number, mI: number): void {
    if (!this.skyCache(env, dt, mI)) return;
    b.globalCompositeOperation = 'destination-over';
    b.globalAlpha = this.outWas;
    this.skyCopy(b);
    b.globalAlpha = 1;
    b.globalCompositeOperation = 'source-over';
  }
  /** Copies the cached sky onto `b` (CSS px; the caller sets the composite and alpha). */
  skyCopy(b: Ctx): void {
    const dh = this.skyDrawH, r = this.skyR, cv = this.skyCv;
    if (dh <= 0) return;
    const sx = Math.round(this.skyX * r), sw = cv.width - sx, sh = Math.min(cv.height, Math.ceil(dh * r));
    b.drawImage(cv, sx, 0, sw, sh, sx / r, 0, sw / r, sh / r);
  }
  /** The sky's glow side and its cache brought up to date; false when there is no sky to draw. */
  skyCache(env: Env, dt: number, mI: number): boolean {
    const s = this.skyNow, tr = s[0]!, tg = s[1]!, tb = s[2]!, hr = s[3]!, hg = s[4]!, hb = s[5]!, a = s[6]!;
    const out = this.outWas;
    // (without the Sky category too: its colours are worked out all the same)
    if (!env.cats.sky || a * out < 0.004) return false;
    let su = SUN_U;
    // The cool glow follows the moon, but not into the top-left corner as it
    // sets in the west (owner feedback 28, 38): it stops a third of the way in.
    // (Without a left band, the phone's game layout, the moon crosses the whole width and so does its glow.)
    if (this.mVisNow > 0.05) su = lerp(su, clamp(this.mx / env.W, leftBandOn() ? LEFT_DARK : 0, 1), clamp(this.mVisNow * 1.5, 0, 1));
    if (mI > 0.002) su = lerp(su, clamp(this.S[0]! / env.W, 0, 1), clamp(mI * 2, 0, 1));
    this.sideU = ease(this.sideU, su, dt, 0.5);
    s[7] = this.sideU * 100;
    const L = this.skyLast;
    let diff = 0;
    for (let i = 0; i < 11; i++) diff += Math.abs(s[i]! - L[i]!);
    const half = this.mKind !== null;
    if (half !== this.skyHalf) {
      // a turn begins or ends: the cache at its new resolution, drawn now
      this.skyHalf = half;
      const r = this.dpr * (half ? SKY_TURN_SCALE : 1);
      this.skyR = r;
      this.skyCv = mkCanvas(env.W * r, Math.ceil(this.skyH) * r);
      this.skyCg = ctx2d(this.skyCv);
      this.skyCg.setTransform(r, 0, 0, r, 0, 0);
      this.skyBand = null;
      L[0] = -1;
      diff = 1e9;
    }
    // every frame it has moved enough (it was every other frame: a 6 Hz
    // stepping at 12 fps; transitions now run at the fast rate, owner feedback 56)
    if ((diff > 0.8 || Math.abs(a - L[6]!) > 0.002) ) {
      L.set(s);
      this.moving = true;
      const C = this.skyCg, W = env.W, sh = env.H * lerp(SKY_H, SKY_H_DAY, s[9]! / 100);
      const lk = s[10]! / 100, lw = W * LEFT_DARK;
      // the left band takes it all up to its solid part: nothing drawn there
      const solid = lk > SKY_BAND_FULL;
      const xs = solid ? Math.floor(bandSolid(W) * this.skyR) / this.skyR : 0;
      this.skyX = xs;
      C.clearRect(0, 0, W, this.skyH + 1);
      this.skyDrawH = Math.min(this.skyH, Math.ceil(sh) + 1);
      const g = C.createLinearGradient(0, 0, 0, sh);
      const day = s[9]! / 100;
      for (let i = 0; i <= 8; i++) {
        // by day the top stays bright longer before it fades (a soft start low down)
        const v = i / 8, k = sst(0, 0.9, v), f = lerp(Math.pow(1 - sst(0, 1, v), 1.25), 1 - sst(0.12, 1, v), day);
        g.addColorStop(v, `rgba(${lerp(tr, hr, k) | 0},${lerp(tg, hg, k) | 0},${lerp(tb, hb, k) | 0},${(a * f).toFixed(4)})`);
      }
      C.fillStyle = g;
      C.fillRect(xs, 0, W - xs, sh);
      const ga = s[8]! / 100;
      if (ga > 0.003) {
        // just above the top edge; gone before the sky's bottom (no edge)
        const cx = this.sideU * W, cy = -sh * 0.06, R = sh * 0.95;
        const c = this.glowC, rgb = `${c[0] | 0},${c[1] | 0},${c[2] | 0}`;
        const gr = C.createRadialGradient(cx, cy, 0, cx, cy, R);
        gr.addColorStop(0, `rgba(${rgb},${ga.toFixed(4)})`);
        gr.addColorStop(0.07, `rgba(${rgb},${(ga * 0.72).toFixed(4)})`);
        gr.addColorStop(0.22, `rgba(${rgb},${(ga * 0.38).toFixed(4)})`);
        gr.addColorStop(0.5, `rgba(${rgb},${(ga * 0.12).toFixed(4)})`);
        gr.addColorStop(1, `rgba(${rgb},0)`);
        C.fillStyle = gr;
        const x0 = Math.max(xs, cx - R), x1 = Math.min(W, cx + R);
        if (x1 > x0) C.fillRect(x0, 0, x1 - x0, sh);
      }
      if (lk > 0.003 && leftBandOn()) {
        // Left to right from the page background to the sky over the first
        // LEFT_DARK of the width; with the vertical fade the top-left corner
        // stays the background (dark, grey or paper alike). A smootherstep
        // ramp: no kink where it ends (a straight ramp ending at once read
        // as a bright vertical band there, owner item 96).
        if (!this.skyBand || this.skyBandK !== lk || this.skyBandW !== lw) {
          this.skyBand = bandGradient(C, lw, lk);
          this.skyBandK = lk;
          this.skyBandW = lw;
        }
        C.globalCompositeOperation = 'destination-out';
        C.fillStyle = this.skyBand;
        C.fillRect(xs, 0, lw - xs, sh);
        C.globalCompositeOperation = 'source-over';
      }
    }
    return true;
  }

  // A flat cloud layer above the viewer, ray-cast per deck pixel, rebuilt
  // row by row over a key frame's time (DECK_KEY_S) while the previous two buffers cross-fade.
  setupDeck(env: Env): void {
    const W = env.W, H = env.H;
    this.hY = Math.round(H * 0.36);
    const dw = Math.ceil(W / DS), dh = Math.ceil(this.hY / DS);
    this.dw = dw;
    this.dh = dh;
    this.dP = mkCanvas(dw, dh);
    this.dN = mkCanvas(dw, dh);
    this.dC = mkCanvas(dw, dh);
    this.dF = mkCanvas(dw, dh);
    this.gP = ctx2d(this.dP);
    this.gN = ctx2d(this.dN);
    this.gC = ctx2d(this.dC);
    this.gF = ctx2d(this.dF);
    this.bimg = this.gN.createImageData(dw, dh);
    this.deckLeft = bandGradient(this.gC, (W * LEFT_DARK) / DS);
    const f = W * 0.55, cx = W * 0.5;
    this.rZ = new Float32Array(dh);
    this.rA = new Float32Array(dh);
    this.rH = new Float32Array(dh);
    for (let r = 0; r < dh; r++) {
      const hy = this.hY - (r + 0.5) * DS, q = hy / this.hY;
      this.rZ[r] = f / Math.max(hy, 1);
      this.rA[r] = sst(0.1, 0.5, q);
      this.rH[r] = 1 - sst(0.2, 0.85, q);
    }
    this.cX = new Float32Array(dw);
    this.rowD = new Float32Array(dw);
    for (let c = 0; c < dw; c++) this.cX[c] = ((c + 0.5) * DS - cx) / f;
    this.bRow = 0;
    this.bPh = 0;
    this.bk = { th: 0.9, a: 0, lit: [0, 0, 0], sh: [0, 0, 0], hz: [0, 0, 0], ox: 0, oz: 0, f: 1, rising: true, flat: 0 };
    this.deckEmpty = true;
  }
  /** The whole deck at once, both buffers alike (first frame, a new cover, a new size). */
  deckNow(): void {
    this.deckParams();
    this.buildRows(0, this.dh);
    this.gN.putImageData(this.bimg, 0, 0);
    this.gP.clearRect(0, 0, this.dw, this.dh);
    this.gP.drawImage(this.dN, 0, 0);
    this.bRow = 0;
    this.bPh = 0;
    this.deckEmpty = this.bk.a < 0.004;
  }
  deckParams(): void {
    const p = this.bk, cov = this.coverShape;
    p.th = cov < 0.6 ? 0.9 - cov * 0.47 : 0.618 - (cov - 0.6) * 0.85;
    p.a = sst(0.02, 0.3, cov);
    // a closed deck (heavy rain, snow: cover 1) is evener: less shade between thick and thin (owner item 92)
    p.flat = 0.5 * sst(0.85, 1, cov);
    // Not all at once (owner feedback 23): the deck has the shapes of the
    // cover it goes to (or comes from), and each cloud shows once the cover
    // has come far enough for its own arrival value; on the way in the
    // upwind (right) side first, on the way out the right side clears first
    // and the rest drifts off to the left.
    p.f = cov > 0.001 ? clamp(this.coverS / cov, 0, 1) : 0;
    p.rising = this.coverS < this.coverT;
    let w = 0;
    const l = p.lit, s = p.sh;
    l[0] = l[1] = l[2] = s[0] = s[1] = s[2] = 0;
    let op = 0;
    for (let i = 0; i < NP; i++) {
      const k = this.palW[i]!;
      if (k < 0.002) continue;
      const P = PAL[i]!;
      w += k;
      op += P.op * k;
      for (let c = 0; c < 3; c++) {
        l[c]! += P.lit[c]! * k;
        s[c]! += P.sh[c]! * k;
      }
    }
    if (w > 0) {
      for (let c = 0; c < 3; c++) {
        l[c]! /= w;
        s[c]! /= w;
      }
      op /= w;
    }
    p.a *= op;
    p.hz[0] = this.hor0 || 0;
    p.hz[1] = this.hor1 || 0;
    p.hz[2] = this.hor2 || 0;
    p.ox = this.ox;
    p.oz = this.oz;
  }
  buildRows(r0: number, r1: number): void {
    const p = this.bk, N = this.noise, o = this.bimg.data, dw = this.dw;
    const th = p.th, A = p.a, l = p.lit, s = p.sh, hz = p.hz, S = 0.62, f = p.f * 1.15, rising = p.rising, flatK = 1 - p.flat;
    const l0 = l[0]!, l1 = l[1]!, l2 = l[2]!, s0 = s[0]!, s1 = s[1]!, s2 = s[2]!, h0 = hz[0]!, h1 = hz[1]!, h2 = hz[2]!;
    for (let r = r0; r < r1; r++) {
      const Z = this.rZ[r]!, ra = this.rA[r]! * A, hzk = this.rH[r]! * 0.7;
      const base = r * dw * 4;
      if (ra < 0.004) {
        for (let c = 0; c < dw; c++) o[base + c * 4 + 3] = 0;
        continue;
      }
      const w = Z * S + p.oz, detail = clamp(3.2 / Z, 0.2, 1);
      const RB = this.rowD, K = 10, gk = clamp(0.32 / ((K * DS * Z * S) / (this.W * 0.55)), 0.5, 4) * 2.2;
      for (let c = 0; c < dw; c++) {
        const j = base + c * 4;
        const u = this.cX[c]! * Z * S + p.ox;
        const d0 = N(u, w), d2 = RB[c < K ? 0 : c - K]!;
        RB[c] = d0;
        if (d0 * 0.6 + 0.4 < th - 0.02) {
          o[j + 3] = 0;
          continue;
        }
        const d = d0 * 0.6 + N(u * 2.13 + 5.2, w * 2.13 + 1.3) * 0.28 + N(u * 4.7 + 9.1, w * 4.7 + 3.3) * 0.12 * detail + 0.06 * (1 - detail);
        let a = sst(th - 0.01, th + 0.09, d);
        if (a < 0.01) {
          o[j + 3] = 0;
          continue;
        }
        if (f < 1.149) {
          const xr = c / dw, side = rising ? 1 - xr : xr;
          const arr = clamp((N(u * 0.6 + 31.7, w * 0.6 + 7.3) - 0.25) * 2, 0, 1) * 0.7 + side * 0.3;
          a *= sst(arr - 0.12, arr, f);
          if (a < 0.01) {
            o[j + 3] = 0;
            continue;
          }
        }
        const thick = sst(th, th + 0.32, d);
        let li = 0.92 - 0.8 * thick * flatK + (d0 - d2) * gk * flatK + (1 - sst(th, th + 0.07, d)) * 0.3;
        li = li < 0 ? 0 : li > 1 ? 1 : li;
        const R = s0 + (l0 - s0) * li, G = s1 + (l1 - s1) * li, B = s2 + (l2 - s2) * li;
        o[j] = R + (h0 - R) * hzk;
        o[j + 1] = G + (h1 - G) * hzk;
        o[j + 2] = B + (h2 - B) * hzk;
        o[j + 3] = 255 * ra * a * (0.82 + 0.18 * thick);
      }
    }
  }
  drawDeck(b: Ctx, env: Env, dt: number, out: number): void {
    const wind = 1 + this.wet * 0.6;
    this.ox += 0.014 * wind * dt;
    this.oz += 0.04 * wind * dt;
    const rows = this.dh;
    // Indoors: nothing to show, the deck waits as it is.
    if (out < 0.002 && !this.first) return;
    if (this.first) this.deckNow();
    else if (!(this.deckEmpty && this.cover < 0.02)) {
      if (this.bRow === 0) this.deckParams();
      this.bPh = Math.min(1, this.bPh + dt / (this.trans ? DECK_KEY_MOVE_S : DECK_KEY_S));
      const r1 = Math.min(rows, Math.ceil(this.bPh * rows));
      if (r1 > this.bRow) this.buildRows(this.bRow, r1);
      this.bRow = r1;
      if (this.bPh >= 1) {
        const t = this.dP;
        this.dP = this.dN;
        this.dN = t;
        const g = this.gP;
        this.gP = this.gN;
        this.gN = g;
        this.gN.putImageData(this.bimg, 0, 0);
        this.deckEmpty = this.bk.a < 0.004;
        this.bRow = 0;
        this.bPh = 0;
      }
    }
    // No text protection behind the clouds any more (owner feedback 9): the deck is fainter instead, everywhere.
    const fA = out * (0.4 + 0.6 * this.fogK) * DECK_A;
    if (fA < 0.01 || (this.deckEmpty && this.cover < 0.02)) return;
    this.moving = true;
    this.deckOn = true;
    const k = this.bPh, C = this.gC;
    C.globalCompositeOperation = 'copy';
    C.globalAlpha = 1 - k;
    C.drawImage(this.dP, 0, 0);
    C.globalCompositeOperation = 'lighter';
    C.globalAlpha = k;
    C.drawImage(this.dN, 0, 0);
    // the left band stays the background under the clouds too (owner item 96)
    C.globalAlpha = 1;
    if (leftBandOn()) {
      C.globalCompositeOperation = 'destination-out';
      C.fillStyle = this.deckLeft!;
      C.fillRect(0, 0, Math.ceil((env.W * LEFT_DARK) / DS), this.dh);
      C.globalCompositeOperation = 'source-over';
    }
    C.globalAlpha = 1;
    const dW = this.dw * DS, dH = this.dh * DS;
    b.globalAlpha = fA;
    // the band's solid part holds no cloud (cut above): not copied
    const cx0 = Math.max(0, Math.floor(bandSolid(env.W) / DS) - 1);
    b.drawImage(this.dC, cx0, 0, this.dw - cx0, this.dh, cx0 * DS, 0, dW - cx0 * DS, dH);
    const fl = clamp(env.shared.flash || 0, 0, 1) * out;
    if (fl > 0.02 && !this.th.light) {
      const F = this.gF, bx = env.shared.boltX;
      F.globalCompositeOperation = 'copy';
      F.globalAlpha = 1;
      F.drawImage(this.dC, 0, 0);
      F.globalCompositeOperation = 'source-in';
      if (bx) {
        const cx = bx / DS, cy = this.dh * 0.8, r = (env.W * 0.42) / DS;
        const gr = F.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(228,234,255,1)');
        gr.addColorStop(0.3, 'rgba(222,230,255,.62)');
        gr.addColorStop(0.65, 'rgba(216,226,255,.3)');
        gr.addColorStop(1, 'rgba(210,222,255,.22)');
        F.fillStyle = gr;
      } else F.fillStyle = 'rgba(222,230,255,.45)';
      F.fillRect(0, 0, this.dw, this.dh);
      F.globalCompositeOperation = 'source-over';
      b.globalCompositeOperation = 'lighter';
      b.globalAlpha = Math.min(1, fl * 1.1);
      b.drawImage(this.dF, 0, 0, dW, dH);
      b.globalCompositeOperation = 'source-over';
    }
    b.globalAlpha = 1;
  }

  drawStars(b: Ctx, env: Env, wMoon: number, wNight: number, out: number): void {
    const vis =
      out *
      (wNight + wMoon * 0.6) *
      (1 - sst(0.4, 0.8, this.cover)) *
      (0.25 + 0.75 * this.fogK) *
      clamp(1 - this.palW[0]! - this.palW[2]! * 0.7 - this.palW[3]! * 0.5, 0, 1) *
      (1 - 0.85 * this.darkG);
    this.starVis = vis;
    if (vis < 0.01) return;
    this.moving = true;
    const T = this.T, W = env.W, d = this.dpr;
    b.fillStyle = this.starCol;
    for (let l = 0; l < 2; l++) {
      const A = this.starL[l]!, k = vis * (l ? 0.8 + 0.2 * Math.sin(T * 1.9 + 2.1) : 0.8 + 0.2 * Math.sin(T * 1.3)), C = this.starCv[l];
      if (C) {
        // the band's solid part keeps no stars: not copied
        const xs = Math.max(0, Math.floor((bandSolid(W) - 2) * d)), sw = C.width - xs;
        b.globalAlpha = k;
        b.drawImage(C, xs, 0, sw, C.height, xs / d, 0, sw / d, C.height / d);
        continue;
      }
      for (let i = 0; i < A.length; i += 4) {
        b.globalAlpha = A[i + 3]! * k;
        b.fillRect(A[i]!, A[i + 1]!, A[i + 2]!, A[i + 2]!);
      }
    }
    const S = this.big;
    for (let i = 0; i < this.nBig; i++) {
      const o = i * 5;
      const tw = (0.72 + 0.28 * Math.sin(T * S[o + 4]! + S[o + 3]!)) * (0.85 + 0.15 * Math.sin(T * S[o + 4]! * 2.7 + S[o + 3]! * 3.1));
      const a = S[o + 2]! * tw * vis;
      if (a < 0.04) continue;
      b.globalAlpha = a;
      b.drawImage(this.starSpr, S[o]! - 12, S[o + 1]! - 12);
    }
    b.globalAlpha = 1;
  }

  launchShoot(env: Env): void {
    const sh = this.shoot, W = env.W, H = env.H, ltr = Math.random() < 0.35;
    const sp = 760 + Math.random() * 380;
    const ang = (0.05 + Math.random() * 0.1) * Math.PI;
    sh.vx = Math.cos(ang) * sp * (ltr ? 1 : -1);
    sh.vy = Math.sin(ang) * sp;
    sh.x = ltr ? W * (-0.05 + Math.random() * 0.35) : W * (0.65 + Math.random() * 0.4);
    sh.y = H * (0.02 + Math.random() * 0.2);
    sh.age = 0;
    sh.on = true;
  }
  drawShoot(b: Ctx, env: Env, dt: number, out: number): void {
    const sh = this.shoot, vis = this.starVis || 0;
    if (!sh.on) {
      sh.next -= dt;
      if (sh.next <= 0) {
        sh.next = 9 + Math.random() * 18;
        if (vis > 0.3 && out > 0.5) this.launchShoot(env);
      }
      return;
    }
    sh.age += dt;
    const hx = sh.x + sh.vx * sh.age, hy = sh.y + sh.vy * sh.age;
    const tl = Math.min(sh.age, 0.2);
    const tx = hx - sh.vx * tl, ty = hy - sh.vy * tl;
    if (tx < -40 || tx > env.W + 40 || ty > env.H * 0.8 || sh.age > 4) {
      sh.on = false;
      return;
    }
    // fading out in the left band like the sky (owner item 99)
    const fade = sst(0, 0.18, sh.age) * (0.75 + 0.25 * Math.sin(Math.min(1, sh.age / 1.6) * Math.PI)) * clamp(vis * 1.2, 0.35, 1) * bandK(hx, env.W);
    const C = (r: number, g: number, bb: number, a: number): string => adaptCss(r, g, bb, a, this.th);
    const gr = b.createLinearGradient(tx, ty, hx, hy);
    gr.addColorStop(0, C(190, 205, 255, 0));
    gr.addColorStop(0.75, C(215, 228, 255, 0.45));
    gr.addColorStop(1, C(255, 255, 255, 1));
    b.strokeStyle = gr;
    b.lineCap = 'round';
    b.beginPath();
    b.moveTo(tx, ty);
    b.lineTo(hx, hy);
    b.globalAlpha = fade * 0.22;
    b.lineWidth = 4;
    b.stroke();
    b.globalAlpha = fade * 0.85;
    b.lineWidth = 1.3;
    b.stroke();
    b.globalAlpha = fade;
    b.drawImage(this.starSpr, hx - 12, hy - 12);
    b.globalAlpha = 1;
    // On the back layer it passes behind the frames; where it passes close to
    // a frame line, the line glints there and the glint runs on with it a
    // little (owner feedback 20, 24).
    if (this.T - this.lastShootGlint > 0.06 && this.glints.near(env.rims, hx, hy, 48, fade * 0.95, this.T, 0.7, 70, sh.vx * 0.25)) this.lastShootGlint = this.T;
  }

  stepMoon(env: Env, dt: number): void {
    const st = env.settled, wall = Date.now();
    // real seconds since the last step (frames stop in a hidden tab)
    const gap = this.moonWall ? Math.max(0, (wall - this.moonWall) / 1000) : 0;
    this.moonWall = wall;
    const ra = st.moonRiseAt, sa = st.moonSetAt;
    const cu = ra >= 0 && sa > ra ? moonClockU(wall, ra, sa) : NaN;
    const inside = cu >= 0 && cu <= 1;
    // just past the clock's set (or before its rise) while the game's event
    // has not come yet: the clock's end, where the moon is out of sight (item 100)
    const near = !inside && cu >= -MOON_CLOCK_SLACK && cu <= 1 + MOON_CLOCK_SLACK;
    // The clock places the moon at every frame (owner item 69), unless the
    // game says it is up where the clock does not by more than the slack
    // (then the event wins: a clock that is off).
    this.moonClock = cu === cu && (inside || !st.moonUp || near);
    let want: boolean, tu: number, n: number;
    if (this.moonClock) {
      this.moonSet = null;
      this.fbU = NaN;
      want = inside || (near && st.moonUp);
      tu = near ? clamp(cu, 0, 1) : cu;
      n = 1000 / (sa - ra);
    } else {
      n = env.moonSpeed / MOON_UP_S;
      const mu = st.moonU;
      if (mu !== this.moonUWas) {
        // the almanac says where the moon is (a sync): the moon goes there gently (below)
        this.moonUWas = mu;
        if (st.moonUp && mu >= 0) this.fbU = mu;
      }
      // Up without a place (start, a clock not even to the hour): already in the sky, it fades in there.
      if (st.moonUp && this.fbU !== this.fbU) this.fbU = this.u > NO_MOON ? this.u : MOON_START;
      if (this.fbU === this.fbU) this.fbU = Math.min(this.fbU + n * Math.max(dt, gap), MOON_HOLD);
      want = st.moonUp;
      tu = this.fbU;
    }
    if (this.moonSet) {
      const s = this.moonSet, p = (this.T - s.t0) / s.dur;
      if (p >= 1) {
        this.moonSet = null;
        this.u = NO_MOON;
        this.fbU = NaN;
      } else this.u = lerp(s.u0, 1, p);
      want = true;
    } else if (want && tu === tu) {
      if (this.u <= NO_MOON || gap > MOON_GAP_S) {
        // placed at once, fading in: a page load, a sync, coming back to a hidden tab (never a rush across)
        this.u = tu;
        this.moonPres = 0;
        this.relocate = false;
      } else if (this.relocate) {
        // fading out to be placed anew; it goes on at its pace meanwhile
        this.u += n * dt;
        if (this.moonPres < 0.02) {
          this.u = tu;
          this.relocate = false;
        }
      } else {
        const g = moonGlide(this.u, tu, n, dt);
        if (g === null) this.relocate = true;
        else this.u = this.moonClock ? g : Math.min(g, MOON_HOLD);
      }
    }
    const on = this.u > NO_MOON && want && !this.relocate ? 1 : 0;
    // after a jump a moon no longer up is gone at once
    if (this.moonSnap && !on) this.moonPres = 0;
    this.moonPres = ease(this.moonPres, on, dt, this.relocate ? 0.5 : 1.5);
    if (!on && !this.relocate && this.moonPres < 0.01) {
      this.u = NO_MOON;
      if (!want) this.fbU = NaN;
    }
  }
  /** The moon's place at the game's `u`: an even arc from the right edge (east), high in the middle, into the left band (west; `moonPath`). */
  moonPos(u: number): void {
    moonAt(this.mpath, u, this.S2);
    this.mx = this.S2[0]!;
    this.my = this.S2[1]!;
  }
  drawMoon(b: Ctx, env: Env, dt: number, wSun: number, wMoon: number, wNight: number, out: number): void {
    this.stepMoon(env, dt);
    // By day it is still there when it is up, much fainter (owner feedback 11).
    const day = clamp(wSun, 0, 1);
    const light = out * clamp(wMoon + wNight * 0.65 + day * DAY_MOON, 0, 1) * (1 - this.palW[2]! * 0.8 - this.palW[3]! * 0.5);
    const tgt = Math.max(0, light) * (1 - 0.9 * sst(0.75, 1, this.cover)) * (0.35 + 0.65 * this.fogK) * (1 - 0.7 * (this.darkG || 0));
    this.moonVis = this.moonSnap ? tgt : ease(this.moonVis, tgt, dt, 1.2);
    this.moonSnap = false;
    const u = this.u, mo = this.moon;
    if (u <= NO_MOON || !mo || this.moonVis * this.moonPres < 0.01) {
      this.mVisNow = 0;
      return;
    }
    this.moonPos(u);
    const x = this.mx, y = this.my;
    if (x < -mo.R * 2 || x > env.W + mo.R * 2) {
      this.mVisNow = 0;
      return;
    }
    // low down (behind the text) it is fainter, but not on its way in or out
    // at the edges: there it is at full strength through the game's rise and
    // set, taking the low rule over a tenth of its way (owner items 63, 69)
    const low = Math.max(0.45 + 0.55 * sst(env.H * 0.8, env.H * 0.42, y), 1 - sst(0, 0.1, u), sst(0.9, 1, u));
    // into the left band it fades out where the sky does, gone at the set (owner item 100), visible until close to it
    const a = this.moonVis * this.moonPres * low * moonBandK(x, env.W);
    const dayK = clamp(day * 1.3, 0, 1);
    // the glow side and the frame glints follow the night moon only
    this.mVisNow = a * (1 - dayK);
    if (a < 0.01) return;
    // By day it moves ~3 px/s: not a reason to leave the still rate.
    if (dayK < 0.9) this.moving = true;
    const phase = clamp(env.settled.moonPhase, 0, 1);
    mo.relight(phase);
    const ph = 0.25 + 0.75 * phase;
    const hs = mo.R / 24;
    if (!this.th.light && dayK < 0.99) {
      b.globalAlpha = a * ph * (1 - dayK);
      b.drawImage(this.halo, x - (HALO_OUT / 2) * hs, y - (HALO_OUT / 2) * hs, HALO_OUT * hs, HALO_OUT * hs);
    }
    const s = mo.w / mo.S;
    if (dayK < 0.99) {
      b.globalAlpha = a * (1 - dayK);
      b.drawImage(mo.cv, x - s / 2, y - s / 2, s, s);
    }
    if (dayK > 0.01) {
      b.globalAlpha = a * dayK;
      b.drawImage(mo.dayCv, x - s / 2, y - s / 2, s, s);
    }
    b.globalAlpha = 1;
  }
  /** The moon's light on the top frame lines near it: a sharp stretch of the line (no halo), night only. */
  drawGlints(f: Ctx, env: Env): void {
    const v = this.mVisNow || 0;
    if (v < 0.02 || !this.moon || this.th.light) return;
    const R = this.moon.R * 0.6, x = this.mx, y = this.my;
    const pk = 0.3 + 0.7 * clamp(env.settled.moonPhase, 0, 1);
    f.globalCompositeOperation = this.glints.comp;
    for (const p of env.rims) {
      // (a dock: only a top rim; its stretch is what rimRects lights)
      if (!p.border || (p.rims && !hasRim(p, 't'))) continue;
      const dyEdge = p.y - y;
      const dx = x < p.x ? p.x - x : x > p.x + p.w ? x - (p.x + p.w) : 0;
      const near = Math.exp(-(dyEdge * dyEdge) / (R * R * 2.2)) * Math.exp(-(dx * dx) / (R * R * 5));
      const wide = 0.35 * sst(-10, 120, dyEdge) * Math.exp(-(dx * dx) / 40000);
      const a = v * pk * Math.min(1, near * 1.2 + wide) * 0.6;
      if (a < 0.02) continue;
      const cx = clamp(x, p.x + 10, p.x + p.w - 10);
      this.glints.line(f, p, 't', cx, 90 + near * 160 + wide * 200, a, near > 0.25 ? near : 0);
    }
    f.globalAlpha = 1;
    f.globalCompositeOperation = 'source-over';
  }

  drawIndoorTint(env: Env, k: number): void {
    const f = env.back, c = this.col, H = env.H * 0.13;
    const g = f.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgba(${c[0]! | 0},${c[1]! | 0},${c[2]! | 0},.5)`);
    g.addColorStop(1, `rgba(${c[0]! | 0},${c[1]! | 0},${c[2]! | 0},0)`);
    f.globalAlpha = k * 0.32;
    f.fillStyle = g;
    f.fillRect(0, 0, env.W, H);
    f.globalAlpha = 1;
  }
  drawRaysFront(env: Env, p: number, I: number, G: number): void {
    const W = env.W, H = env.H, kind = this.mKind!, S = this.S, f = env.front;
    const c = this.col, rgb = `${c[0]! | 0},${c[1]! | 0},${c[2]! | 0}`;
    const wetK = 1 - 0.65 * this.wet;
    const sx = S[0]!, sy = S[1]!;
    const far = Math.hypot(Math.max(sx, W - sx), H - sy);
    const near = Math.max(0, -sy);
    // a sunset's front stays far until its last seconds (owner item 89: the light shrank toward the sun)
    const front = kind === 'rise' ? lerp(near, far * 1.05, sst(0.08, 0.75, p)) : lerp(far * 1.05, near, sst(0.9, 1, p));
    const bw = far * 0.28;
    // the ray front: a soft band sweeping over the screen (fainter: the beams
    // carry the light now), none in the left band (owner item 104): through
    // the band's fade in FRONT_STRIPS strips, each at the band's strength at
    // its middle (at ~2 % alpha the steps do not show; a layer cut along the
    // curve cost ~3 ms a frame)
    const fa = 0.045 * G * wetK * SUN_LIGHT, x0 = bandSolid(W), x1 = bandEnd(W);
    // Only the ring between the gradient's radii is filled (its colour is
    // transparent inside and outside it): most of the screen lies inside the
    // ring while a sunset's front stays far (item 112: the whole-screen fill
    // was 6 ms a frame in Firefox). Under half an 8-bit level nothing shows.
    const r0 = Math.max(0, front - bw), r1 = front + bw;
    // where the ring's tent is under half a level it is not filled (the gradient keeps its radii)
    const tw = bw * (1 - Math.min(1, 0.5 / (255 * fa || 1))), p0 = Math.max(0, front - tw), p1 = front + tw;
    const reach = Math.hypot(Math.max(Math.abs(sx - x0), Math.abs(W - sx)), Math.max(Math.abs(sy), Math.abs(H - sy)));
    if (fa * 255 >= 0.5 && p0 < reach && p1 > 0) {
      const gr = f.createRadialGradient(sx, sy, r0, sx, sy, r1);
      gr.addColorStop(0, `rgba(${rgb},0)`);
      gr.addColorStop(0.5, `rgba(${rgb},1)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      f.fillStyle = gr;
      // the ring's bounds on the screen
      const by0 = Math.max(0, sy - p1), by1 = Math.min(H, sy + p1), bx1 = Math.min(W, sx + p1), bx0 = sx - p1;
      const ring = (xa: number, xb: number, a: number): void => {
        xa = Math.max(xa, bx0);
        xb = Math.min(xb, bx1);
        if (xb <= xa || by1 <= by0 || a * 255 < 0.5) return;
        f.globalAlpha = a;
        f.save();
        f.beginPath();
        f.rect(xa, by0, xb - xa, by1 - by0);
        f.clip();
        f.beginPath();
        f.arc(sx, sy, p1, 0, TAU);
        if (p0 > 0) {
          f.moveTo(sx + p0, sy);
          f.arc(sx, sy, p0, 0, TAU, true);
        }
        f.fill();
        f.restore();
      };
      ring(x1, W, fa);
      for (let i = 0; i < FRONT_STRIPS; i++) {
        const xa = x0 + ((x1 - x0) * i) / FRONT_STRIPS, xb = x0 + ((x1 - x0) * (i + 1)) / FRONT_STRIPS;
        ring(xa, xb, fa * bandK((xa + xb) / 2, W));
      }
    }
    f.globalCompositeOperation = this.th.add;
    // Every framed pane: at most a faint lift of its top line (no more lit
    // lines by nearness to the sun or the ray front; owner feedback 37).
    const lift = I * wetK * this.fogK * 0.1;
    if (lift > 0.01) {
      f.fillStyle = `rgb(${rgb})`;
      f.globalAlpha = lift;
      const R = this.liftRects;
      for (const q of env.rims) {
        if (!q.border) continue;
        // the whole top rim and the nameplate with it: the plate is the
        // rim's glass and takes the same tint (owner item 42; before, only
        // the rim's lip above the title, feedback 19, 32); the rim's rounded
        // corners and the plate's fillets and lower corners followed, no
        // square corner outside the glass (owner item 45)
        R.length = 0;
        rimRects(R, q, 't', q.x, q.x + q.w, q.border, env.dpr);
        plateRects(R, q, q.x, q.x + q.w, env.dpr);
        for (let i = 0; i < R.length; i += 4) f.fillRect(R[i]!, R[i + 1]!, R[i + 2]!, R[i + 3]!);
      }
    }
    // Where a strong beam crosses a frame line, that stretch of the line
    // glints: a soft wider glow of the line and a bright core within the
    // beam's width, a sparkle where it enters the pane (owner feedback 37).
    // One strength for every glint (sunturn.ts turnGlint), so they fade in
    // and out with the rays (owner items 80, 81), each by its ray's tier.
    const gk = this.glintK * wetK * this.fogK * GLINT_CORE * (kind === 'set' ? SET_RAYS_DIM : 1);
    if (gk > 0.01) {
      f.globalCompositeOperation = this.glints.comp;
      // Every thin ray glints too where it crosses a frame line (owner item
      // 68): a soft glow of the line and a brighter core, as a beam's.
      for (const r of this.rays) {
        for (const h of beamHits(env.rims, sx, sy, r, this.hits, env.panes)) {
          const a = gk * r.k * h.att * (h.enter ? 1 : BEAM_EXIT) * hitBand(h, W);
          if (a < 0.02) continue;
          const len = clamp(h.len * 3, 36, 140);
          this.glints.line(f, h.p, h.side, h.c, len * 2, a * 0.35);
          this.glints.line(f, h.p, h.side, h.c, len, a, h.enter && a > 0.3 ? 0.6 : 0);
        }
      }
      for (let i = 0; i < this.beams.length; i++) {
        const b = this.beams[i]!;
        for (const h of beamHits(env.rims, sx, sy, b, this.hits, env.panes)) {
          const a = gk * TIER_GLINT.S * b.k * h.att * (h.enter ? 1 : BEAM_EXIT) * hitBand(h, W) * (0.9 + 0.1 * Math.sin(this.T * 5.3 + i * 2 + h.c * 0.01));
          if (a < 0.02) continue;
          // the sprite is bright over its middle ~40 %: the core's bright part is the beam's width on the line
          const len = clamp(h.len * 1.8, 24, 220);
          this.glints.line(f, h.p, h.side, h.c, len * 2.2, a * 0.3);
          this.glints.line(f, h.p, h.side, h.c, len, a, h.enter && a > 0.2 ? 1 : 0);
        }
      }
    }
    f.globalAlpha = 1;
    f.globalCompositeOperation = 'source-over';
  }
  /**
   * The strong beams in the middle of the fan (owner feedback 37): each a
   * soft wide wedge, its body and a bright thin core, all convex triangles
   * with one gradient that fades slowly along the beam, so each reads as a
   * defined path across the screen. Drawn before the panes' shadow wedges
   * are cut, so inside and behind a pane a beam is weaker like the rays.
   */
  drawBeams(lg: Ctx, env: Env, sx: number, sy: number, far: number, I: number): void {
    const late = this.mKind === 'set' ? 1 + SET_RAYS_LATE * sst(-24, -8, this.turnS) : 1;
    const bk = I * (1 - 0.65 * this.wet) * this.fogK * late * (this.mKind === 'set' ? SET_RAYS_DIM : 1);
    if (this.beams.length !== BEAMS) this.beams = [];
    const kind = this.mKind ?? 'rise', s = this.turnS;
    sunBeams(this.T, this.fan[0]!, this.fan[1]!, this.beams, turnShimmer(s));
    // the beams come one by one as the turn builds (owner item 71)
    for (let i = 0; i < this.beams.length; i++) this.beams[i]!.k *= turnBeamOn(kind, i, s);
    if (bk < 0.01) return;
    const c = this.col;
    const rgb = `${(c[0]! + (255 - c[0]!) * 0.5) | 0},${(c[1]! + (255 - c[1]!) * 0.5) | 0},${(c[2]! + (255 - c[2]!) * 0.45) | 0}`;
    // a sunset's beams shrink toward the sun in its last seconds (item 89)
    const reach = turnReach(kind, s), L = far * 1.25 * reach;
    const gr = lg.createRadialGradient(sx, sy, 0, sx, sy, L);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.5, `rgba(${rgb},.8)`);
    gr.addColorStop(1, `rgba(${rgb},${(0.3 * clamp((reach - 0.4) / 0.6, 0, 1)).toFixed(3)})`);
    lg.fillStyle = gr;
    // the pane boxes from the top line's lower edge, as the shadow wedges
    const boxes = this.boxes;
    boxes.length = 0;
    for (const q of env.panes) {
      // A dock is no shadow box yet (stage 82 part D: dock shadows deferred), so no weaker beam in it either.
      if (isDock(q)) continue;
      const gp = q.plate, yt = q.y + q.border, x2 = q.x + q.w, y2 = q.y + q.h;
      // the rim's rounded lower corners count as outside: no square corner
      // of the weaker inside beam shows beyond the glass (owner item 45)
      const R = q.border && q.h - q.border > RIM_R ? Math.min(RIM_R, q.border) : 0, yb = y2 - R;
      if (R) boxes.push([q.x + R, yb, x2 - R, y2]);
      if (!gp || gp.y1 >= yb) {
        boxes.push([q.x, yt, x2, yb]);
        continue;
      }
      // less the nameplate (the rim's glass: a beam on it is as strong as on the rim; owner item 42)
      const a = Math.max(q.x, gp.x), b = Math.min(x2, gp.x + gp.w);
      boxes.push([q.x, yt, a, yb], [b, yt, x2, yb], [a, gp.y1, b, yb]);
    }
    const light = this.th.light ? 0.7 : 1, tri = this.tri, inside = this.pIn, outside = this.pOut;
    // the ray layer's bounds (`bb`): the beams' apex and far ends
    this.bbAdd(sx, sy);
    for (const b of this.beams) {
      for (const [w, al] of BEAM_LAYERS) {
        const hw = b.hw * w, a = bk * b.k * al * light;
        tri[0] = sx;
        tri[1] = sy;
        tri[2] = sx + Math.cos(b.a - hw) * L;
        tri[3] = sy + Math.sin(b.a - hw) * L;
        tri[4] = sx + Math.cos(b.a + hw) * L;
        tri[5] = sy + Math.sin(b.a + hw) * L;
        this.bbAdd(tri[2]!, tri[3]!);
        this.bbAdd(tri[4]!, tri[5]!);
        beamPieces(tri, boxes, inside, outside);
        lg.globalAlpha = Math.min(1, a * LAYER_K);
        for (const P of outside) polyFill(lg, P);
        lg.globalAlpha = Math.min(1, a * BEAM_INSIDE * LAYER_K);
        for (const P of inside) polyFill(lg, P);
      }
    }
  }
  /**
   * The turn's layers at LAYER_SCALE of the sky's resolution: the ray layer
   * (`rayL`), its grain, and the sun's light layer (`sunL`). Made ahead of a
   * turn (`frame`: within TURN_PREP_S of the clock's next turn) or on its
   * first frame, and run once through the operations a turn frame uses, so
   * the turn's first frame costs no more than the others (item 112: making
   * them and the first shadow cut took ~30 ms there in Firefox).
   */
  layers(env: Env): void {
    if (this.rayLg) return;
    const d = (this.layerD = (env.dpr || 1) * LAYER_SCALE), w = Math.ceil(env.W * d), h = Math.ceil(env.H * d);
    this.rayL = mkCanvas(w, h);
    this.rayLg = ctx2d(this.rayL);
    this.sunL = mkCanvas(w, h);
    this.sunLg = ctx2d(this.sunL);
    this.grain = grainLayer(w, h);
    const dm = (this.shD = (env.dpr || 1) * SHADOW_SCALE);
    this.shM = mkCanvas(env.W * dm, env.H * dm);
    this.shMg = ctx2d(this.shM);
    this.mb[0] = this.mb[1] = 0;
    this.mb[2] = this.shM.width;
    this.mb[3] = this.shM.height;
    this.bandGl = bandGradient(this.sunLg, bandEnd(env.W));
    this.lb[0] = 0;
    this.lb[1] = 0;
    this.lb[2] = w;
    this.lb[3] = h;
    this.duskG.length = 0;
    // warm up: a gradient fill, a cut, the grain, a layer copy
    for (const q of [this.rayLg, this.sunLg]) {
      const wg = q.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      wg.addColorStop(0, 'rgba(255,255,255,.5)');
      wg.addColorStop(1, 'rgba(255,255,255,0)');
      q.globalCompositeOperation = 'lighter';
      q.fillStyle = wg;
      q.fillRect(0, 0, w, h);
      q.globalCompositeOperation = 'destination-out';
      q.globalAlpha = 0.45;
      q.fillStyle = '#000';
      q.beginPath();
      q.moveTo(0, 0);
      q.lineTo(w, h * 0.5);
      q.lineTo(w * 0.5, h);
      q.closePath();
      q.fill();
      q.globalAlpha = 1;
    }
    this.rayLg.globalCompositeOperation = 'destination-in';
    this.rayLg.drawImage(this.grain, 0, 0);
    this.sunLg.globalCompositeOperation = 'lighter';
    this.sunLg.drawImage(this.rayL, 0, 0);
    for (const q of [this.rayLg, this.sunLg]) {
      q.globalCompositeOperation = 'source-over';
      q.clearRect(0, 0, w, h);
    }
  }
  /** The ray layer, cleared, to draw a turn's rays or beams into at LAYER_K times their alpha (in the sky's coordinates). Only what the last frame drew is cleared (`lb`); `bb` collects this frame's bounds. */
  layerStart(env: Env): Ctx {
    this.layers(env);
    const d = this.layerD, q = this.rayLg!, lb = this.lb;
    q.globalAlpha = 1;
    q.globalCompositeOperation = 'source-over';
    q.setTransform(1, 0, 0, 1, 0, 0);
    if (lb[2]! > lb[0]! && lb[3]! > lb[1]!) q.clearRect(lb[0]!, lb[1]!, lb[2]! - lb[0]!, lb[3]! - lb[1]!);
    q.setTransform(d, 0, 0, d, 0, 0);
    q.globalCompositeOperation = this.th.add;
    const bb = this.bb;
    bb[0] = bb[1] = Infinity;
    bb[2] = bb[3] = -Infinity;
    return q;
  }
  /** Adds a drawn point to the ray layer's bounds (CSS px). */
  bbAdd(x: number, y: number): void {
    const bb = this.bb;
    if (x < bb[0]!) bb[0] = x;
    if (y < bb[1]!) bb[1] = y;
    if (x > bb[2]!) bb[2] = x;
    if (y > bb[3]!) bb[3] = y;
  }
  /**
   * The ray layer through its grain into the sun's layer at LAYER_A: only
   * within what was drawn (`bb`) right of `x0p` (layer px; left of it the
   * band takes everything). `again`: the ray layer cleared after, ready to
   * draw more into (`bb` from empty).
   */
  layerEnd(x0p: number, again = false): void {
    const q = this.rayLg!, c = this.rayL!, d = this.layerD, bb = this.bb, lb = this.lb;
    // what to clear next frame: all that was drawn (2 px for the edges' antialiasing)
    lb[0] = clamp(Math.floor(bb[0]! * d) - 2, 0, c.width);
    lb[1] = clamp(Math.floor(bb[1]! * d) - 2, 0, c.height);
    lb[2] = clamp(Math.ceil(bb[2]! * d) + 2, 0, c.width);
    lb[3] = clamp(Math.ceil(bb[3]! * d) + 2, 0, c.height);
    const x0 = Math.max(lb[0]!, x0p), y0 = lb[1]!, w = lb[2]! - x0, h = lb[3]! - y0;
    if (w > 0 && h > 0) this.layerMerge(x0, y0, w, h);
    if (again) {
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalAlpha = 1;
      q.globalCompositeOperation = 'source-over';
      if (lb[2]! > lb[0]! && lb[3]! > lb[1]!) q.clearRect(lb[0]!, lb[1]!, lb[2]! - lb[0]!, lb[3]! - lb[1]!);
      lb[0] = lb[1] = lb[2] = lb[3] = 0;
      bb[0] = bb[1] = Infinity;
      bb[2] = bb[3] = -Infinity;
      q.setTransform(d, 0, 0, d, 0, 0);
      q.globalCompositeOperation = this.th.add;
    }
  }
  /** The ray layer's rect (layer px) through the grain into the sun's layer. */
  layerMerge(x0: number, y0: number, w: number, h: number): void {
    const q = this.rayLg!, c = this.rayL!, d = this.layerD;
    q.globalAlpha = 1;
    q.globalCompositeOperation = 'destination-in';
    q.setTransform(1, 0, 0, 1, 0, 0);
    // destination-in is unbounded (it would clear and cost the whole layer): clipped to the rect
    q.save();
    q.beginPath();
    q.rect(x0, y0, w, h);
    q.clip();
    q.drawImage(this.grain!, x0, y0, w, h, x0, y0, w, h);
    q.restore();
    const g = this.sunLg!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = this.th.add;
    g.globalAlpha = LAYER_A;
    g.drawImage(c, x0, y0, w, h, x0, y0, w, h);
    g.setTransform(d, 0, 0, d, 0, 0);
  }
  /**
   * The panes' shadow wedges from the sun at (sx, sy), two soft passes 36 px
   * apart, as polygons in `shXY` (computed once a frame, cut out of both
   * layers by `cutShadows`).
   */
  shadowGeom(env: Env, sx: number, sy: number): void {
    const pts = this.pts, d = env.dpr || 1;
    this.shN = 0;
    this.shUsed = 0;
    for (let pass = 0; pass < 2; pass++) {
      const ox = pass ? -18 : 18;
      for (const q of env.panes) {
        // A dock casts no shadow yet (stage 82 part D: deferred, the wedge of a whole dock needs its own design).
        if (isDock(q)) continue;
        // From the rim's lower edge: the step between the brighter rays
        // outside and the shadow inside lies under the rim (owner feedback
        // 19, 32). The lower corners follow the rim's rounding (three points
        // on each arc), so no square corner of shadow shows outside the
        // glass (owner item 45).
        const x2 = q.x + q.w, yt = q.y + q.border, y2 = q.y + q.h;
        const R = q.border ? Math.min(RIM_R, q.border) : 0, c = R * (1 - Math.SQRT1_2);
        CX[0] = q.x;
        CY[0] = yt;
        CX[1] = x2;
        CY[1] = yt;
        CX[2] = x2;
        CY[2] = y2 - R;
        CX[3] = x2 - c;
        CY[3] = y2 - c;
        CX[4] = x2 - R;
        CY[4] = y2;
        CX[5] = q.x + R;
        CY[5] = y2;
        CX[6] = q.x + c;
        CY[6] = y2 - c;
        CX[7] = q.x;
        CY[7] = y2 - R;
        for (let i = 0; i < NB; i++) {
          const dx = CX[i]! - (sx + ox), dy = CY[i]! - sy, dl = Math.hypot(dx, dy) || 1;
          pts[i * 2] = CX[i]!;
          pts[i * 2 + 1] = CY[i]!;
          pts[2 * NB + i * 2] = CX[i]! + (dx / dl) * 4000;
          pts[2 * NB + i * 2 + 1] = CY[i]! + (dy / dl) * 4000;
        }
        const P = hull(pts);
        if (P.length < 6) continue;
        // The nameplate is the rim's glass: no shadow over it, so it takes
        // the sun's colour as the top rim does (owner item 42).
        const gp = q.plate;
        if (gp) {
          for (const Q of notchPieces(P, Math.round(gp.x * d) / d, q.y + q.border, Math.round((gp.x + gp.w) * d) / d, gp.y1, this.notch)) this.shAdd(Q);
        } else this.shAdd(P);
      }
    }
  }
  /** Keeps one shadow polygon (flat x, y list). */
  shAdd(P: readonly number[]): void {
    const n = P.length;
    if (this.shUsed + n > this.shXY.length) {
      const b = new Float32Array(Math.max(this.shXY.length * 2, this.shUsed + n));
      b.set(this.shXY);
      this.shXY = b;
    }
    if (this.shN >= this.shAt.length) {
      const a = new Int32Array(this.shAt.length * 2), l = new Int32Array(this.shAt.length * 2);
      a.set(this.shAt);
      l.set(this.shLen);
      this.shAt = a;
      this.shLen = l;
    }
    this.shXY.set(P, this.shUsed);
    this.shAt[this.shN] = this.shUsed;
    this.shLen[this.shN] = n;
    this.shN++;
    this.shUsed += n;
  }
  /**
   * The shadow wedges (`shadowGeom`) into the mask (`shM`, at SHADOW_SCALE):
   * each at 0.45 over the others, so where k wedges overlap the mask is
   * 1 − 0.55^k, as k cuts at 0.45 one after the other (item 112: drawn once
   * for both layers, small; its edges a little softer, owner-approved).
   * Returns false when no wedge reaches the screen.
   */
  shadowMask(env: Env): boolean {
    const m = this.shMg!, c = this.shM!, X = this.shXY, W = env.W, H = env.H, mb = this.mb;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.globalAlpha = 1;
    if (mb[2]! > mb[0]! && mb[3]! > mb[1]!) m.clearRect(mb[0]!, mb[1]!, mb[2]! - mb[0]!, mb[3]! - mb[1]!);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < this.shUsed; i += 2) {
      const x = X[i]!, y = X[i + 1]!;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const dm = this.shD;
    mb[0] = clamp(Math.floor(x0 * dm) - 2, 0, c.width);
    mb[1] = clamp(Math.floor(y0 * dm) - 2, 0, c.height);
    mb[2] = clamp(Math.ceil(x1 * dm) + 2, 0, c.width);
    mb[3] = clamp(Math.ceil(y1 * dm) + 2, 0, c.height);
    if (!this.shN || x1 <= 0 || y1 <= 0 || x0 >= W || y0 >= H) {
      mb[0] = mb[1] = mb[2] = mb[3] = 0;
      return false;
    }
    m.setTransform(dm, 0, 0, dm, 0, 0);
    m.fillStyle = '#000';
    m.globalAlpha = 0.45;
    for (let i = 0; i < this.shN; i++) {
      const a = this.shAt[i]!, n = this.shLen[i]!;
      m.beginPath();
      m.moveTo(X[a]!, X[a + 1]!);
      for (let j = 2; j < n; j += 2) m.lineTo(X[a + j]!, X[a + j + 1]!);
      m.closePath();
      m.fill();
    }
    return true;
  }
  /** The shadow mask cut out of `q0` (a layer at layerD, in CSS px) right of `x0`. */
  cutShadows(q0: Ctx, x0: number): void {
    const c = this.shM!, mb = this.mb, dm = this.shD;
    const sx0 = Math.max(mb[0]!, Math.floor(x0 * dm)), w = mb[2]! - sx0, h = mb[3]! - mb[1]!;
    if (w <= 0 || h <= 0) return;
    q0.globalCompositeOperation = 'destination-out';
    q0.globalAlpha = 1;
    q0.drawImage(c, sx0, mb[1]!, w, h, sx0 / dm, mb[1]! / dm, w / dm, h / dm);
  }
  /** The sun's place and its ray fan at `p` of the turn (also indoors: the sky's glow side follows it, so stepping out mid-turn finds it in place). */
  sunPlace(env: Env, kind: TurnKind, p: number): void {
    const W = env.W, H = env.H, S = this.S, psi = sunPsi(kind, p);
    sunPoint(psi, W, H, S);
    // the fan: sideways and down from a low sun, its edges moving slowly (beams.ts turnFan, owner items 78, 79)
    turnFan(psi, S[0]!, S[1]!, W, H, this.fan);
    // A sunset's sun stands just left of where the sky comes in from the left
    // band, not beyond the left edge (owner item 104): its light, rays and
    // beams come from there, on the fan's angles from its place on the circle.
    if (kind === 'set') S[0] = bandSolid(W);
  }
  /**
   * The sun's light on the back layer: its hazy glow, its hot spot, a
   * sunset's dusk light, the rays and beams (through the ray layer and its
   * grain), the panes' shadow wedges and the left band cut out, all in the
   * sun's layer at LAYER_SCALE, then copied onto the sky once, scaled up
   * (item 112: on the full-size back layer these fills cost ~45 ms a frame
   * in Firefox, which draws them on the CPU). The sky module draws first, so
   * the back layer is empty here: the layer goes in as it is.
   */
  drawRaysBack(env: Env, I: number, G: number, sky: boolean): void {
    const W = env.W, H = env.H, kind = this.mKind!, g = env.back, S = this.S;
    const c = this.col;
    const rgb = `${(c[0]! + (255 - c[0]!) * 0.35) | 0},${(c[1]! + (255 - c[1]!) * 0.35) | 0},${(c[2]! + (255 - c[2]!) * 0.3) | 0}`;
    const kk = (1 - 0.65 * this.wet) * this.fogK * (kind === 'set' ? 0.75 : 1.25);
    // a sunset's rays stronger late, where the dusk sky's own colour hid them (owner item 89: they should run far over the screen to the end)
    const k = I * kk * (kind === 'set' ? SET_RAYS_DIM * (1 + SET_RAYS_LATE * sst(-24, -8, this.turnS)) : 1);
    const sx = S[0]!, sy = S[1]!;
    const far = Math.hypot(Math.max(sx, W - sx), H - sy);
    const lg = this.layerStart(env);
    const d = this.layerD, L0 = this.sunL!, q = this.sunLg!;
    // the band's solid part holds nothing of the sun's light: never drawn into or copied (in whole layer px)
    const x0p = Math.min(L0.width, Math.floor(bandSolid(W) * d)), x0 = x0p / d;
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalAlpha = 1;
    q.globalCompositeOperation = 'source-over';
    q.clearRect(x0p, 0, L0.width - x0p, L0.height);
    q.setTransform(d, 0, 0, d, 0, 0);
    q.globalCompositeOperation = this.th.add;
    const gl = q.createRadialGradient(sx, sy, 0, sx, sy, far * 0.75);
    gl.addColorStop(0, `rgba(${rgb},.5)`);
    gl.addColorStop(0.3, `rgba(${rgb},.16)`);
    gl.addColorStop(0.6, `rgba(${rgb},.06)`);
    gl.addColorStop(1, `rgba(${rgb},0)`);
    // the sun's hazy light has a curve of its own (a sunrise's comes slowly, owner item 77)
    q.globalAlpha = G * kk * SUN_LIGHT;
    q.fillStyle = gl;
    q.fillRect(x0, 0, W - x0, H);
    const hr = H * 0.45, hx0 = Math.max(x0, sx - hr), hx1 = Math.min(W, sx + hr), hy0 = Math.max(0, sy - hr), hy1 = Math.min(H, sy + hr);
    if (hx1 > hx0 && hy1 > hy0) {
      const hs = q.createRadialGradient(sx, sy, 0, sx, sy, hr);
      hs.addColorStop(0, 'rgba(255,250,235,.9)');
      hs.addColorStop(0.12, `rgba(${rgb},.55)`);
      hs.addColorStop(1, `rgba(${rgb},0)`);
      q.fillStyle = hs;
      q.fillRect(hx0, hy0, hx1 - hx0, hy1 - hy0);
    }
    // A sunset's dusk light: a red-orange glow mostly near the sun, a faint
    // flat halo further out, little toward the screen's bottom (owner items
    // 105, 106). Its middle a quarter into the band's fade, right of the sun,
    // so the core is seen; cut with the band below.
    const dusk = turnDusk(kind, this.turnS) * (1 - 0.65 * this.wet) * this.fogK * (this.th.light ? 0.6 : 1);
    if (dusk > 0.003) {
      const M = Math.max(W, H), dx = sx + (bandEnd(W) - bandSolid(W)) * 0.25, dy = clamp(sy, H * 0.12, H * 0.5);
      for (let i = 0; i < DUSK_LAYERS.length; i++) {
        const [r, kx, ky, al] = DUSK_LAYERS[i]!;
        const R = M * r;
        let dg = this.duskG[i];
        if (!dg || this.duskR[i] !== R) {
          // round (0, 0), placed by the transform: made once per size
          dg = this.duskG[i] = q.createRadialGradient(0, 0, 0, 0, 0, R);
          dg.addColorStop(0, `rgba(${DUSK_C},1)`);
          dg.addColorStop(0.3, `rgba(${DUSK_C},.6)`);
          dg.addColorStop(0.65, `rgba(${DUSK_C},.2)`);
          dg.addColorStop(1, `rgba(${DUSK_C},0)`);
          this.duskR[i] = R;
        }
        q.save();
        q.translate(dx, dy);
        q.scale(kx, ky);
        q.globalAlpha = dusk * al;
        q.fillStyle = dg;
        const lx = Math.max(-R, (x0 - dx) / kx);
        if (R > lx) q.fillRect(lx, -R, R - lx, 2 * R);
        q.restore();
      }
    }
    const a0 = this.fan[0]!, a1 = this.fan[1]!;
    // A sunset's rays run far over the screen to their last seconds (owner
    // item 89: they faded out from the far end and shrank to the left), then
    // shrink toward the sun (its fan lifts to level and up-right, beams.ts turnFan).
    const s = this.turnS, reach = turnReach(kind, s), sh = turnShimmer(s);
    const rg = lg.createRadialGradient(sx, sy, 0, sx, sy, far * 1.05 * reach);
    rg.addColorStop(0, `rgba(${rgb},1)`);
    rg.addColorStop(0.55, `rgba(${rgb},${kind === 'set' ? '.7' : '.62'})`);
    rg.addColorStop(1, `rgba(${rgb},${((kind === 'set' ? 0.3 : 0.05) * clamp((reach - 0.4) / 0.6, 0, 1)).toFixed(3)})`);
    lg.fillStyle = rg;
    // Few, thin, faint rays (owner feedback 30: were 15, half-widths 0.5–2.2°,
    // now 0.2–0.8°; feedback 37: fainter still, the beams below carry the light).
    // Every ray sways with the beams (one sun, owner item 68), each a little on its own.
    const T = this.T, N = TURN_RAY_N, L = far * 1.2 * reach, rays = this.rays, cores = this.cores;
    // Each ray (and its core) is its own convex triangle: Skia fills those on
    // the GPU; one path of many triangles goes to its software path renderer
    // on the GPU thread (tens of ms per frame, stage 28 E).
    this.bbAdd(sx, sy);
    // nothing of the rays and beams is kept left of x0: not rasterised there (a sunrise's cross the band)
    lg.save();
    lg.beginPath();
    lg.rect(x0, 0, W - x0, H);
    lg.clip();
    for (let i = 0; i < N; i++) {
      const j = rayHash(i), a = turnRayAngle(i, a0, a1, T), tier = rayTier(i);
      // by tier (owner item 80): the middle rays a little wider than the weak ones
      const wd = (tier === 'm' ? 0.0065 : 0.0045) + j * 0.003;
      // a sunset's rays fading in one by one (owner items 71, 88); a sunrise's all with its glow (item 80)
      const on = turnRayOn(kind, i, s);
      // a slow, shallow shimmer, none at the turn's start (item 89: it flickered)
      const al = RAY_TIER[tier] * (1 - RAY_SHIMMER * sh * (0.5 - 0.5 * Math.sin(T * (0.5 + j) + i * 2.1))) * on;
      // kept for its glints on the frame lines (drawRaysFront), by tier
      const r = rays[i] ?? (rays[i] = { a: 0, hw: 0, k: 0 });
      r.a = a;
      r.hw = wd;
      r.k = TIER_GLINT[tier] * on;
      const ax = sx + Math.cos(a - wd) * L, ay = sy + Math.sin(a - wd) * L, bx = sx + Math.cos(a + wd) * L, by = sy + Math.sin(a + wd) * L;
      this.bbAdd(ax, ay);
      this.bbAdd(bx, by);
      lg.globalAlpha = Math.min(1, k * al * RAY_ALPHA * LAYER_K);
      lg.beginPath();
      lg.moveTo(sx, sy);
      lg.lineTo(ax, ay);
      lg.lineTo(bx, by);
      lg.closePath();
      lg.fill();
      const ww = wd * 0.35;
      cores[i * 3] = a - ww;
      cores[i * 3 + 1] = a + ww;
      cores[i * 3 + 2] = on * RAY_TIER[tier];
    }
    for (let i = 0; i < N * 3; i += 3) {
      if (cores[i + 2]! < 0.005) continue;
      lg.globalAlpha = Math.min(1, k * RAY_ALPHA * cores[i + 2]! * LAYER_K);
      lg.beginPath();
      lg.moveTo(sx, sy);
      lg.lineTo(sx + Math.cos(cores[i]!) * L, sy + Math.sin(cores[i]!) * L);
      lg.lineTo(sx + Math.cos(cores[i + 1]!) * L, sy + Math.sin(cores[i + 1]!) * L);
      lg.closePath();
      lg.fill();
    }
    // The panes' shadow wedges, on the sun's light and on the rays (one
    // geometry for both); then the beams, which no pane hides (owner
    // feedback 37), into the ray layer: one grain and one copy a frame.
    this.shadowGeom(env, sx, sy);
    const shade = this.shadowMask(env);
    if (this.th.add === 'lighter') {
      // Additive: the cut of the sum is the sum of the cuts, so the rays go
      // into the sun's layer first and one cut takes both (the beams after).
      this.layerEnd(x0p, true);
      if (shade) this.cutShadows(q, x0);
    } else if (shade) {
      this.cutShadows(q, x0);
      this.cutShadows(lg, x0);
    }
    lg.globalAlpha = 1;
    lg.globalCompositeOperation = this.th.add;
    this.drawBeams(lg, env, sx, sy, far, I);
    lg.restore();
    this.layerEnd(x0p);
    // none of the sun's light in the left band (owner item 104): its fade cut along the sky's curve, the solid part was never drawn
    bandCut(q, this.bandGl!, x0, W, H);
    // The sky under it (the sky module draws first, so everything else on
    // the back layer goes over both, as when the sky went in last with
    // destination-over); it may reach into the band.
    let cx = x0p;
    if (sky) {
      q.globalCompositeOperation = 'destination-over';
      q.globalAlpha = this.outWas;
      this.skyCopy(q);
      cx = Math.min(cx, Math.max(0, Math.floor(this.skyX * d)));
      if (cx < x0p) {
        // the band's solid part was not cleared: only the sky goes there
        q.globalCompositeOperation = 'copy';
        q.save();
        q.beginPath();
        q.rect(cx / d, 0, x0 - cx / d, H);
        q.clip();
        this.skyCopy(q);
        q.restore();
      }
    }
    q.globalAlpha = 1;
    q.globalCompositeOperation = 'source-over';
    const sw = L0.width - cx;
    if (sw > 0) {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.drawImage(L0, cx, 0, sw, L0.height, cx / d, 0, sw / d, L0.height / d);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  private quiet(env: Env): boolean {
    return !!env.quietDark && this.th.light;
  }
  /** Comes and goes from where it is, whenever it is told to; no beat in it. */
  private drawGrey(b: Ctx, env: Env, out: number): void {
    const to = this.T - this.dark!.t0 < GREY_S ? 1 : 0, dt = Math.min(0.2, this.T - this.grey.at);
    this.grey = { k: clamp(this.grey.k + (to ? dt / 3 : -dt / 4), 0, 1), at: this.T };
    const g = sst(0, 1, this.grey.k);
    this.darkG = g * (0.4 + 0.6 * out);
    if (!to && !this.grey.k) return void (this.dark = null);
    b.globalAlpha = g * this.dark!.k * (0.55 + 0.45 * out);
    b.fillStyle = this.gGrey!;
    b.fillRect(0, 0, env.W, env.H);
    b.fillStyle = this.gGreyTop!;
    b.fillRect(0, 0, env.W, env.H);
    b.globalAlpha = 1;
  }

  drawDark(b: Ctx, env: Env, out: number): void {
    if (this.quiet(env)) return this.drawGrey(b, env, out);
    const d = this.dark!, t = this.T - d.t0;
    const grow = sst(0, 2.2, t), recede = sst(4.2, 6.6, t);
    if (t > 6.8) {
      this.dark = null;
      this.darkG = 0;
      return;
    }
    const g = grow * (1 - recede) * d.k;
    this.darkG = g * (0.4 + 0.6 * out);
    const k = g * (0.55 + 0.45 * out);
    const W = env.W, H = env.H;
    const pulse = 0.88 + 0.12 * Math.sin(t * 2.6);
    b.globalAlpha = k * pulse;
    b.fillStyle = this.gTopRed!;
    b.fillRect(0, 0, W, H * 0.45);
    b.globalAlpha = k * 0.9 * pulse;
    b.fillStyle = this.gRightRed!;
    b.fillRect(W - H * 0.95, 0, H * 0.95, H * 0.95);
    b.globalAlpha = k * 0.6;
    b.fillStyle = this.gLeftRed!;
    b.fillRect(0, 0, H * 0.6, H * 0.6);
    b.globalAlpha = 1;
  }
  drawLift(b: Ctx, env: Env, out: number): void {
    const L = this.lift!, p = (this.T - L.t0) / L.dur;
    if (p >= 1) {
      this.lift = null;
      return;
    }
    const W = env.W, H = env.H, k = L.k * (0.5 + 0.5 * out);
    const red = this.quiet(env) ? 0 : (1 - sst(0, 0.55, p)) * k;
    if (red > 0.01) {
      b.save();
      b.globalAlpha = red * 0.8;
      b.fillStyle = this.gTopRed!;
      b.scale(1, Math.max(0.05, 1 - sst(0, 0.7, p)));
      b.fillRect(0, 0, W, H * 0.45);
      b.restore();
    }
    const lit = Math.sin(Math.PI * sst(0.1, 1, p)) * k;
    if (lit > 0.01) {
      b.globalAlpha = lit * 0.7;
      b.fillStyle = this.gLift!;
      b.fillRect(0, 0, W, H * 0.3);
    }
    b.globalAlpha = 1;
  }
}

export function skyModule(): Module {
  let sky: Sky | null = null;
  return {
    id: 'sky',
    init(env) {
      sky = new Sky(env, sky);
    },
    resize(env) {
      sky?.resize(env);
    },
    frame(env, dt) {
      return sky && sky.built ? sky.frame(env, dt) : false;
    },
    onEvent(env, name) {
      sky?.onEvent(env, name);
    },
    fps(env) {
      // Clouds, moon and stars drift slowly; a shooting star (FPS_SMOOTH),
      // a lightning-lit sky, sun moments and darkness bleeds move fast (and are
      // rare); a settled day sky does not move at all.
      // Day life asks for its own rate only while a flock, an insect or a glimpse is there.
      if (!sky) return FPS_SLOW;
      // Going in or out: the whole sky crossfades, smoothly at the fast rate (owner feedback 27).
      // So do the cloud cover and the palette on their way (clouds coming, day to night, rain greying the sky; owner feedback 56).
      // (a turn indoors: only its faint tint at the top, at the slow rate)
      // A shooting star crosses at 760–1140 px/s: at FPS_FAST it jumped 25–38 px
      // a frame; at the screen's rate (as snow and birds, ADR 0113) for its
      // second or two (owner, 2026-11-01).
      if (sky.shoot.on) return FPS_SMOOTH;
      if (env.shared.flash > 0.01 || (sky.mKind && sky.outWas > 0.02) || sky.starsIn || sky.dark || sky.lift || sky.glints.active || sky.outMoving || sky.dayMoving || sky.trans) return FPS_FAST;
      const lf = sky.lifeFps;
      return sky.still > 2 ? lf || FPS_STILL : Math.max(sky.deckOn ? (env.cpu ? CLOUD_FPS_CPU : CLOUD_FPS) : FPS_SLOW, lf);
    },
    destroy() {
      sky = null;
    },
  };
}
