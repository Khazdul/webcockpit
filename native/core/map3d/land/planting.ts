// How a wood is planted: as one wood over all its rooms, not a room's trees at a time. Old trees with their crowns wide apart stand in groups, grown
// ones close up between them, young ones fill what is left; glades lie here and there, with trunks that have fallen, and towards the open land the
// wood thins out and goes a little way out into it. No crown takes another's place (each has its reach), and none is planted where it would hide a
// road or a mark on a border from an eye in the south: so the gaps over them are there from the start, as between crowns, and the shader has little
// left to open (clearing.ts). Pure, the same every time; all of it on the map, nothing of it costs a picture.

import type { Slow } from '../slow';
import type { World } from '../world';
import type { Roads } from './roads';

const mix32 = (a: number): number => {
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d);
  a = Math.imul(a ^ (a >>> 12), 0x297a2d39);
  return (a ^ (a >>> 15)) >>> 0;
};
const dice = (x: number, y: number, k: number): number => mix32(Math.imul(x + 4096, 73856093) ^ Math.imul(y + 4096, 19349663) ^ Math.imul(k + 1, 83492791)) / 4294967296;
/** 0..1, soft, its hills some `1 / often` rooms apart. (A square's four corners are thrown once so long as one asks within it: who goes through a land place by place mostly does.) */
const soft = (often: number, k: number): ((x: number, y: number) => number) => {
  let [i, j, sw, se, nw, ne] = [Infinity, 0, 0, 0, 0, 0];
  return (x, y) => {
    const u = x * often, v = y * often, p = Math.floor(u), q = Math.floor(v);
    if (p !== i || q !== j) i = p, j = q, sw = dice(p, q, k), se = dice(p + 1, q, k), nw = dice(p, q + 1, k), ne = dice(p + 1, q + 1, k);
    let a = u - p, b = v - q;
    a *= a * (3 - 2 * a), b *= b * (3 - 2 * b);
    return (sw * (1 - a) + se * a) * (1 - b) + (nw * (1 - a) + ne * a) * b;
  };
};
const ramp = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far a place is from the nearest border with a line or another mark on it (`ways`: clearing.ts `waysOf`), rooms; 9: none of its room's. */
export function offMarks(o: World, ways: Uint8Array | null, x: number, y: number): number {
  if (!ways) return 9;
  const [u, v] = [x - o.x0, y - o.y0];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  if (i < 0 || j < 0 || i >= o.w || j >= o.h) return 9;
  const c = (j * o.w + i) * 4;
  let near = 9;
  for (let d = 0; d < 4; d++) if (ways[c + d]! & 25) near = Math.min(near, [j + 1 - v, v - j, i + 1 - u, u - i][d]!);
  return near;
}

/** The great form of a wood, wherever trees stand: swells of many rooms with lesser ones on them, tall stands on their backs and low thickets between them. */
const [east, north, great, large, small] = [soft(0.31, 452), soft(0.31, 453), soft(0.115, 455), soft(0.27, 451), soft(0.62, 454)];
const swell = (a: number, b: number): number => {
  const p = a + (east(a, b) - 0.5) * 2.6, q = b + (north(a, b) - 0.5) * 2.6;
  return 0.46 * great(p, q) + 0.36 * large(p, q) + 0.18 * small(p, q);
};
const highOf = (h: number): number => ramp(0.22, 0.78, h);
/** `high`: how far up a swell a place is, 0..1; `x`, `y`: the way it falls there, 1 where it is steep. (The shader has a tree lit as the side it stands on.) */
export function massAt(x: number, y: number): { high: number; x: number; y: number } {
  const h = swell(x, y), e = 1.3;
  const fall = (v: number): number => Math.max(-1, Math.min(1, (v / e) * 6.2));
  return { high: highOf(h), x: fall(h - swell(x + e, y)), y: fall(h - swell(x, y + e)) };
}

/** What the wood asks of the land it stands on (grow.ts). */
export interface Soil {
  /** Of a cell: 1 the wood itself, 0.5 open land it may go out into, 0: nothing grows there. */
  wood(c: number): number;
  /** Nothing stands there already: no water, stairs, house. `wide`: what stands there is so wide. */
  free(x: number, y: number, wide: number): boolean;
  /** `group`: what its group is of, 0..1. `deep`: how far within the wood, 0..1. `room`: may one stand there that reaches so far and is so high? */
  tree(x: number, y: number, k: number, size: number, group: number, deep: number, room: (reach: number, high: number) => boolean): void;
  log(x: number, y: number, v: number): void;
  bush(x: number, y: number, v: number, size: number): void;
  fern(x: number, y: number, v: number, size: number): void;
}

/** The trees: how far apart they are tried, how large, which share of the places; the great first, each keeps clear of those before it. */
const STOREYS = [
  { step: 0.70, size: [0.84, 1.22], clear: 0.86 },
  { step: 0.33, size: [0.46, 0.76], clear: 0.70 },
  { step: 0.25, size: [0.27, 0.44], clear: 0.62 },
] as const;
/** What stands so high is seen so much farther north than its foot, by an eye that looks down as the map's does (camera.ts, `steep`). */
const LEANS = 0.36;

/** `v` made even over squares of 2 `r` + 1 cells. */
function blurred(v: Float32Array, w: number, h: number, r: number): Float32Array {
  for (const [n, m, one, next] of [[w, h, 1, w], [h, w, w, 1]] as const) {
    const out = new Float32Array(v.length);
    for (let j = 0; j < m; j++) {
      let sum = 0;
      for (let i = -r; i < n; i++) {
        if (i + r < n) sum += v[j * next + (i + r) * one]!;
        if (i - r > 0) sum -= v[j * next + (i - r - 1) * one]!;
        if (i >= 0) out[j * next + i * one] = sum / (2 * r + 1);
      }
    }
    v = out;
  }
  return v;
}

export function* plant(o: World, soil: Soil, roads: Roads, ways: Uint8Array | null): Slow {
  const { w, h, x0, y0 } = o;
  const is = new Float32Array(w * h);
  for (let c = 0; c < w * h; c++) is[c] = soil.wood(c);
  yield;
  const [edgeX, edgeY, open, gaps, sortX, sortY, age, airy, clearings, beds] = [soft(0.9, 401), soft(0.9, 402), soft(0.52, 411), soft(0.95, 412), soft(1.3, 421), soft(1.3, 422), soft(0.36, 431), soft(0.7, 441), soft(0.23, 413), soft(0.8, 511)];
  /** How much of a wood it is there: 1 within, thinning over its edge, which is no straight one. */
  const within = (x: number, y: number): number => {
    const [u, v] = [x - x0 - 0.5 + (edgeX(x, y) - 0.5) * 0.7, y - y0 - 0.5 + (edgeY(x, y) - 0.5) * 0.7];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a: number, b: number): number => (a < 0 || b < 0 || a >= w || b >= h ? 0 : is[b * w + a]! === 1 ? 1 : 0);
    const [a, b] = [u - i, v - j];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  // How deep in the wood a cell lies: how much of it is wood some rooms round about.
  const deep = blurred(is.map((v) => (v === 1 ? 1 : 0)), w, h, 4);
  yield;
  // Who stands where: by squares of half a room, each with a chain of trees.
  const [gw, gh] = [w * 2, h * 2];
  const head = new Int32Array(gw * gh).fill(-1);
  const next: number[] = [], stands: number[] = [];
  const crowded = (x: number, y: number, reach: number, much: number): boolean => {
    const [i, j] = [Math.floor((x - x0) * 2), Math.floor((y - y0) * 2)];
    for (let b = Math.max(0, j - 2); b <= Math.min(gh - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(gw - 1, i + 2); a++) {
      for (let t = head[b * gw + a]!; t >= 0; t = next[t]!) {
        const u = stands[t * 3]! - x, v = stands[t * 3 + 1]! - y, near = much * (reach + stands[t * 3 + 2]!);
        if (u * u + v * v < near * near) return true;
      }
    }
    return false;
  };
  const settle = (x: number, y: number, reach: number): void => {
    const c = Math.floor((y - y0) * 2) * gw + Math.floor((x - x0) * 2);
    next.push(head[c]!);
    head[c] = next.length - 1;
    stands.push(x, y, reach);
  };
  /** Its crown hides no road, and no mark but a little of it. */
  const clear = (x: number, y: number, reach: number, high: number): boolean => {
    const up = y + LEANS * high;
    return roads.off(x, y) > 0.05 + 0.35 * reach && roads.off(x, up) > 0.60 * reach && offMarks(o, ways, x, up) > 0.42 * reach && offMarks(o, ways, x, y) > 0.03;
  };
  /** Glades, some a room wide and some a few steps. */
  const glade = (x: number, y: number): number => Math.max(ramp(0.76, 0.88, open(x, y)), ramp(0.82, 0.92, gaps(x, y)));
  /** Which sort a group is of: patches with uneven borders. */
  const group = (x: number, y: number): number => {
    const [u, v] = [x * 0.62 + (sortX(x, y) - 0.5) * 1.1, y * 0.62 + (sortY(x, y) - 0.5) * 1.1];
    return dice(Math.floor(u), Math.floor(v), 423);
  };

  for (const [n, { step, size: [least, most], clear: apart }] of STOREYS.entries()) {
    const [cols, rows] = [Math.ceil(w / step), Math.ceil(h / step)];
    for (let j = 0; j < rows; j++) {
      if (j % 2) yield;
      for (let i = 0; i < cols; i++) {
        const k = 1000 * (n + 1);
        const x = x0 + (i + 0.04 + 0.92 * dice(i, j, k)) * step, y = y0 + (j + 0.04 + 0.92 * dice(i, j, k + 1)) * step;
        const c = Math.floor(y - y0) * w + Math.floor(x - x0);
        if (x >= x0 + w || y >= y0 + h || !is[c]) continue;
        const inside = within(x, y);
        if (inside < 0.12) continue;
        const [p, q] = [dice(i, j, k + 2), dice(i, j, k + 3)];
        if (p > [0.93, 1, 0.98][n]!) continue; // (whatever the place)
        const wild = o.room[c]! < 0 && o.dist[c]! > 1.2;
        // (Where nobody goes the glades are larger, and so are the trees.)
        const light = wild ? Math.max(glade(x, y), ramp(0.70, 0.80, clearings(x, y))) : glade(x, y);
        if (n === 0 && light > 0.25) continue;
        const old = age(x, y), mass = highOf(swell(x, y));
        // The great ones where the wood is old, and hardly one at its edge; the young in the light.
        if (n === 0 && (p > (wild ? 0.34 : 0.10) + 0.55 * ramp(0.38, 0.62, old) + 0.35 * mass || inside < 0.55)) continue;
        if (n === 1 && (p < light * 1.15 || p > ramp(0.12, 0.62, inside))) continue;
        if (n === 2 && (p > 0.62 - 0.34 * mass + 0.35 * (1 - inside) || (light > 0.7 && p > 0.12))) continue;
        const size = (least + (most - least) * q * q) * (n === 1 ? 0.84 + 0.34 * old : 1) * (0.72 + 0.28 * ramp(0.2, 0.7, inside)) * [0.86 + 0.26 * mass, 0.70 + 0.44 * mass, 0.90 + 0.2 * mass][n]!;
        // (Here they stand close, there with air between them.)
        // (On the backs of its swells the wood is one roof, crown into crown; in the hollows one sees between them.)
        const air = apart * (1.14 - 0.52 * mass) * (0.90 + 0.2 * airy(x, y)) * (wild ? 0.88 : 1);
        const sort = dice(i, j, k + 4) < 0.72 ? group(x, y) : dice(i, j, k + 5);
        soil.tree(x, y, n * 100000 + (j % 100) * 100 + (i % 100), size, sort, ramp(0.55, 1, deep[c]!), (reach, high) => {
          if (crowded(x, y, reach, air) || !clear(x, y, reach, high) || !soil.free(x, y, 0.3 * reach)) return false;
          settle(x, y, reach);
          return true;
        });
      }
    }
  }
  // What grows and lies under them: ferns in beds, bushes at the edge and where there is light, a trunk in a glade.
  const step = 0.3;
  for (let j = 0; j < h / step; j++) {
    if (j % 3 === 2) yield;
    for (let i = 0; i < w / step; i++) {
      const x = x0 + (i + dice(i, j, 501)) * step, y = y0 + (j + dice(i, j, 502)) * step;
      const c = Math.floor(y - y0) * w + Math.floor(x - x0);
      if (x >= x0 + w || y >= y0 + h || !is[c]) continue;
      const inside = within(x, y);
      if (inside < 0.05) continue;
      const [p, v] = [dice(i, j, 503), dice(i, j, 504)];
      const light = Math.max(glade(x, y), 1 - ramp(0.25, 0.75, inside)), bed = beds(x, y);
      const lies = (wide: number): boolean => roads.off(x, y) > 0.04 + wide && offMarks(o, ways, x, y) > 0.07 + 0.5 * wide && soil.free(x, y, wide);
      if (light > 0.6 && p < 0.035 && !crowded(x, y, 0.22, 0.7)) {
        if (lies(0.12)) soil.log(x, y, v), settle(x, y, 0.16);
      } else if (p < 0.05 + 0.24 * light && !crowded(x, y, 0.09, 0.62)) {
        const size = 0.10 + 0.10 * v * v + 0.03 * light;
        if (lies(size * 0.5)) soil.bush(x, y, v, size), settle(x, y, size);
      } else if (p > 1 - 0.75 * ramp(0.42, 0.72, bed) && o.dist[c]! < 4 && !crowded(x, y, 0.05, 0.45)) {
        if (lies(0.03)) soil.fern(x, y, v, 0.075 + 0.055 * v + 0.03 * light);
      }
    }
  }
}
