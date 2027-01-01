// A wood is whole everywhere, and yet it can be played in: no tree stands on a road or in the middle of a room, nor where it hides one of them
// from the eye, and its leaves open over what is marked on the ground (ink.ts). All of it in the shaders, by where a tree stands and where the
// eye is: nothing is made anew when one walks.

import type { World } from '../world';
import { OUTSIDE, T } from '../world';
import type { Frame } from '../style';
import { SIZE } from './dusk/matter';
import { type GL, type Program, textureSlowly } from '../gl';
import { EACH, type Edges, LINE } from './ink';
import { SIGN_EACH } from './edge-signs';
import { Roads, away, roadTo } from './roads';
import { hash } from './shore';
import { type Shelf, kept } from '../kept';
import type { Slow } from '../slow';

/** From so many CSS px a room on the leaves begin to open: from farther up a wood is one roof. */
const NEAR = 24;
/** So many times a room the leaves along a gap's edge come again (matter.ts, 10). */
const LEAVES = 1.4;
/** So high stands the eye that the shadows go by, rooms: as good as endlessly far off. */
const FAR = 4000;
/** The texture unit of `uWays` (the ground has its sides there, and asks for no `uWays`). */
const UNIT = 8;

/** So many places of `gapsOf` a room, each way; and what 0 and 255 are, rooms. */
export const PER = 6;
const [LEAST, MOST] = [-0.2, 0.6] as const;
/** So far out from the gap a leaf still asks: no leaf reaches farther over the ground than that. */
const ASKS = 0.5;

/** How far from the gap in the leaves a place on the ground is, rooms; less than 0: in it. One look: all of it was reckoned when the map came. */
export const WAYS_GLSL = /* glsl */ `
uniform highp sampler2D uWays;
float gapAt(vec2 at) { return textureLod(uWays, (at + ${(0.5 / PER).toFixed(4)}) / uGrid.zw, 0.0).r * ${(MOST - LEAST).toFixed(2)} + ${LEAST.toFixed(2)}; }
`;
/** For a corner of what stands: where on the ground lies what it hides from the eye. After GRID. */
export const LAY_VS = /* glsl */ `
uniform vec4 uFrom_; // the eye; 0: no leaves open; else 1 + how coarse the leaves of the gap's edge are (their picture's level)
out vec2 vLay;
flat out float vAsk; // may a leaf here hang over a mark or a road? (most need not ask of each dot) As uFrom_.w
${WAYS_GLSL}
float askAt(vec2 at) { return at.x < 0.0 || gapAt(at) > ${ASKS.toFixed(2)} ? 0.0 : uFrom_.w; }
vec2 layOf(vec3 p, float foot) { return uFrom_.w > 0.5 ? uFrom_.xy + (p.xy - uFrom_.xy) * (uFrom_.z - foot) / max(uFrom_.z - p.z, 0.1) - uGrid.xy : vec2(-9.0); }
`;
/** For its dots, after WAYS_GLSL: whether leaves open here. Wants uStuff. */
export const OPENS_FS = /* glsl */ `
in vec2 vLay;
flat in float vAsk;
bool opens() {
  if (vAsk < 0.5 || vLay.x < 0.0) return false;
  float d = gapAt(vLay);
  if (d > 0.09) return false;
  // (No clean cut: leaves hang into it.)
  return d + (textureLod(uStuff, vec3(vLay * ${LEAVES.toFixed(1)}, 10.0), vAsk - 1.0).b - 0.42) * 0.16 < 0.0;
}
`;

/** A crown without loose leaves has a rim of leaves all the same: what turns away from the eye is cut out along them. Wants uStuff, uEye, uPx. */
export const RAGGED_FS = /* glsl */ `
bool ragged(vec3 n, vec3 p, vec2 own) {
  float face = dot(n, normalize(uEye.xyz - p));
  if (face > 0.72) return false;
  vec3 w = abs(n);
  vec2 u = w.z > 0.5 ? p.xy : w.x > w.y ? p.yz : p.xz;
  // (From farther off its single leaves are too small to be told: larger tufts then, or the rim is the mesh's own again.)
  // (Two looks only in the short stretch between.)
  float fine = smoothstep(38.0, 60.0, uPx);
  float rim = fine < 1.0 ? texture(uStuff, vec3(u.yx * 1.4 + own.yx * 3.0, 10.0)).b : 0.0;
  if (fine > 0.0) rim = mix(rim, texture(uStuff, vec3(u * 2.6 + own * 3.0, 10.0)).b, fine);
  return rim < 1.02 - 1.30 * face;
}
`;

/** Of each cell its sides (N, S, E, W): 1 a line lies there, 2 a road goes on, 8 a mark that reaches into the room, 16 one that reaches into the room beside. */
export function waysOf(o: World, e: Pick<Edges, 'lines' | 'signs' | 'arrows'>): Uint8Array<ArrayBuffer> {
  const bits = new Uint8Array(o.w * o.h * 4);
  const mark = (x: number, y: number, d: number, bit = 1): void => {
    if (x >= 0 && y >= 0 && x < o.w && y < o.h) bits[(y * o.w + x) * 4 + d]! |= bit;
  };
  for (let i = 0; i < e.lines.length; i += EACH) {
    if (e.lines[i + 3] === LINE.WALL) continue; // (a cave's: nothing grows over it that must give way)
    const [x, y, up] = [e.lines[i]! - o.x0, e.lines[i + 1]! - o.y0, e.lines[i + 2]!];
    // (Of the two rooms at an edge the one's N or E, the other's S or W.)
    if (up) mark(x - 1, y, 2), mark(x, y, 3);
    else mark(x, y - 1, 0), mark(x, y, 1);
  }
  // What lies in one half of an edge reaches farther into that room (edge-signs.ts), and the leaves of the other end raggedly; a triangle or a ring lies on both sides.
  for (let i = 0; i < e.signs.length; i += SIGN_EACH) {
    const [x, y, up, , half] = [e.signs[i]! - o.x0, e.signs[i + 1]! - o.y0, e.signs[i + 2]!, 0, e.signs[i + 4]!];
    if (up) mark(x, y, 3, half > 0 ? 8 : 16), mark(x - 1, y, 2, half > 0 ? 16 : 8);
    else mark(x, y, 1, half > 0 ? 8 : 16), mark(x, y - 1, 0, half > 0 ? 16 : 8);
  }
  for (let i = 0; i < e.arrows.length; i += EACH) {
    const [x, y, up] = [e.arrows[i]! - o.x0, e.arrows[i + 1]! - o.y0, e.arrows[i + 2]!];
    if (up) mark(x - 1, y, 2, 8), mark(x, y, 3, 8);
    else mark(x, y - 1, 0, 8), mark(x, y, 1, 8);
  }
  for (let c = 0; c < o.w * o.h; c++) {
    const r = o.room[c]!;
    if (r < 0 || o.inside[r] !== OUTSIDE || o.map.terrain[r] === T.CITY) continue;
    for (let d = 0; d < 4; d++) if (roadTo(o, r, d)) bits[c * 4 + d]! |= 2;
  }
  return bits;
}

/**
 * How far each place is from what must be seen through the leaves, rooms: PER places a room each way, the first on the rooms' own corners (so a
 * line on a border is met exactly). No clean seam: the gap is wide here and narrow there, as crowns stand.
 */
export function* gapsOf(o: World, bits: Uint8Array): Slow<Uint8Array<ArrayBuffer>> {
  const [w, h] = [o.w * PER, o.h * PER];
  const out = new Uint8Array(w * h).fill(255);
  const roads = new Roads(o);
  const beyond = PER / 2, much = 255 / (MOST - LEAST);
  // (How wide, soft from place to place: a tile of its own, for it is asked a million times.)
  const tile = Float32Array.from({ length: 4096 }, (_, k) => hash(k & 63, k >> 6));
  const wideAt = (x: number, y: number): number => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [x - i, y - j];
    const [s, t] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b)];
    const [p, q, m, n] = [i & 63, (i + 1) & 63, (j & 63) << 6, ((j + 1) & 63) << 6];
    return (tile[m + p]! * (1 - s) + tile[m + q]! * s) * (1 - t) + (tile[n + p]! * (1 - s) + tile[n + q]! * s) * t;
  };
  for (let j = 0; j < o.h; j++) {
    if (j) yield;
    for (let i = 0; i < o.w; i++) {
      const c = j * o.w + i;
      const all = bits[c * 4]! | bits[c * 4 + 1]! | bits[c * 4 + 2]! | bits[c * 4 + 3]!;
      if (!(all & 11)) continue;
      const road = all & 2 ? roads.pieces(c) : null;
      for (let b = Math.max(0, j * PER - beyond); b <= Math.min(h - 1, (j + 1) * PER + beyond); b++) for (let a = Math.max(0, i * PER - beyond); a <= Math.min(w - 1, (i + 1) * PER + beyond); a++) {
        const [u, v] = [a / PER - i, b / PER - j];
        let mark = 9;
        if (all & 9) for (let e = 0; e < 4; e++) {
          const is = bits[c * 4 + e]!;
          if (!(is & 9)) continue;
          const off = e === 0 ? 1 - v : e === 1 ? v : e === 2 ? 1 - u : u, along = Math.abs((e < 2 ? u : v) - 0.5);
          // (A line is as long as the side; a mark that reaches into the room is round at its ends.)
          if (is & 1) mark = Math.min(mark, Math.sqrt(off * off + Math.max(0, along - 0.5) ** 2));
          if (is & 8) mark = Math.min(mark, Math.sqrt(Math.max(0, off - 0.08, -off) ** 2 + Math.max(0, along - 0.4) ** 2));
        }
        const way = road ? away(road, a / PER, b / PER) : 9;
        if (Math.min(mark, way) > MOST) continue;
        const wide = wideAt((a / PER) * 3.1 + 7, (b / PER) * 3.1);
        const at = Math.min(255, Math.max(0, Math.round((Math.min(mark - 0.015 - 0.125 * wide, way - 0.03 - 0.10 * wide) - LEAST) * much)));
        if (at < out[b * w + a]!) out[b * w + a] = at;
      }
    }
  }
  return out;
}

export class Clearings {
  /** The shadows are being laid: crowns are open in them as seen from the south, at the slant one plays at, from wherever the eye is (a sheet is kept while it moves). */
  shade = false;
  private tex: WebGLTexture | null = null;
  private of: World | null = null;
  /** Leaves open, from here. */
  open = false;
  private eye: [number, number, number] = [0, 0, 0];
  constructor(private readonly gl: GL) {}
  /** `edges`: the marks on its ground. */
  *setWorld(o: World, edges: () => Edges, shelf: Shelf | null): Slow {
    if (this.of === o) return;
    this.of = null;
    const { data } = yield* kept(shelf, 'gaps1', function* () {
      const all = edges();
      yield;
      const bits = waysOf(o, all);
      yield;
      return { data: yield* gapsOf(o, bits) };
    });
    if (this.tex) this.gl.deleteTexture(this.tex);
    this.tex = yield* textureSlowly(this.gl, { w: o.w * PER, h: o.h * PER, inner: this.gl.R8, format: this.gl.RED, type: this.gl.UNSIGNED_BYTE, data, filter: this.gl.LINEAR });
    this.of = o;
  }
  step({ cam: { eye, scale, dpr } }: Frame): void {
    this.open = scale > NEAR;
    this.coarse = Math.max(0, Math.log2((SIZE * LEAVES) / (scale * dpr)));
    this.eye = [eye.x, eye.y, eye.z];
  }
  private coarse = 0;
  give(p: Program): Program {
    const [x, y, z] = this.eye;
    return p.set('uFrom_', x, this.shade ? y - 0.577 * FAR : y, this.shade ? FAR : z, this.open ? 1 + this.coarse : 0).tex('uWays', UNIT, this.tex);
  }
  dispose(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
  }
}
