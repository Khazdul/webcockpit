// Roads by rank and with soft bends. A great road is wide and has ruts, a
// lane is narrower, a trail is trodden earth with grass in it, a faint one is
// narrower still and broken. A room with exactly two road sides has one curve
// from the one to the other, which leans towards where the road goes on in
// the rooms beside, so that a staircase of rooms is a winding road. Painted
// once with the ground (dusk/paint.ts); a picture costs nothing for it.
//
// And the sides whose exit leads at random: a still, pale edge of mist there
// (dusk/ground.ts), as nobody can say what lies beyond.

import { DIR_COUNT, EXIT_FLAG, type MapData } from '../../../../src/map/model';
import { hash } from './shore';
import { NEXT, OUTSIDE, SIDE, T, type World, isWet } from '../world';

export const RANK = { GREAT: 0, LANE: 1, TRAIL: 2, FAINT: 3 } as const;
/** Half as wide as each is, rooms. */
export const HALF = [0.185, 0.132, 0.082, 0.064] as const;

const FAINT = /\b(faint|lost|small|narrow|hunting|animal|game|overgrown|forgotten|vanishing|disused|barely)\b.*\b(trail|path|track|way)\b/i;
const TRAIL = /\b(trail|path|track|footpath)\b/i;
const LANE = /\b(road|lane|highway|street|avenue|way)\b/i;
/** By the ground, and by the name: what the map draws as a road is one, unless it is called a trail. */
export function rankOf(map: MapData, r: number): number {
  const name = map.names[r]!;
  const road = map.terrain[r] === T.ROAD;
  if (FAINT.test(name)) return road ? RANK.TRAIL : RANK.FAINT;
  if (TRAIL.test(name)) return road ? RANK.LANE : RANK.TRAIL;
  if (road) return RANK.GREAT;
  return LANE.test(name) ? RANK.LANE : RANK.TRAIL;
}
const DX = [0, 0, 1, -1] as const, DY = [1, -1, 0, 0] as const;
const besideOf = (o: World, r: number, d: number): number => o.room[(o.map.y[r]! - o.y0 + DY[d]!) * o.w + o.map.x[r]! - o.x0 + DX[d]!] ?? -1;
/** So many rooms at most lie between the two ends of a road that goes on: a ford, a gate, a town's street. */
const GAP = 3;
const links = new WeakMap<World, Set<number>>();
/**
 * Where the map breaks a road off that goes on all the same (room * 4 + side): from its end through a ford, over water one crosses, through a town's streets or by the
 * one room at a gate, to another end or into another road; and where it leaves the drawn land by an exit that is told to be a road. No road is made up: both ends are told of, and one can walk it.
 */
function linksOf(o: World): Set<number> {
  const had = links.get(o);
  if (had) return had;
  const all = new Set<number>();
  links.set(o, all);
  const { map } = o;
  const road = (r: number): boolean => [0, 1, 2, 3].some((d) => told(o, r, d));
  const gated = (r: number): boolean => [0, 1, 2, 3].some((d) => { const s = o.side[r * 4 + d]! & 7; return s === SIDE.DOOR; });
  const goes = (r: number, d: number): number => {
    const s = o.side[r * 4 + d]!, to = besideOf(o, r, d);
    return to >= 0 && s & NEXT && (s & 7) !== SIDE.WALL && (s & 7) !== SIDE.HIDDEN && o.inside[to] === OUTSIDE && (o.side[to * 4 + (d ^ 1)]! & 7) !== SIDE.WALL && o.side[to * 4 + (d ^ 1)]! & NEXT ? to : -1;
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) continue;
    const mine = [0, 1, 2, 3].filter((d) => told(o, r, d));
    // (Off the drawn land.)
    for (let d = 0; d < 4; d++) if (besideOf(o, r, d) < 0 && map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.ROAD && ![SIDE.WALL, SIDE.HIDDEN].includes((o.side[r * 4 + d]! & 7) as 0)) all.add(r * 4 + d);
    if (mine.length !== 1) continue;
    // (Not round to itself: what the told road already leads to within a few rooms needs no second way.)
    const near = new Set([r]);
    for (let k = 0, ring = [r]; k < 9; k++) ring = ring.flatMap((q) => [0, 1, 2, 3].filter((d) => told(o, q, d)).map((d) => besideOf(o, q, d))).filter((q) => !near.has(q) && !!near.add(q));
    let best: { cost: number; steps: number[] } | null = null;
    const walk = (at: number, steps: number[], cost: number): void => {
      const from = steps.length ? steps.at(-1)! & 3 : mine[0]! ^ 1;
      for (let d = 0; d < 4; d++) {
        if (d === (from ^ 1)) continue;
        const to = goes(at, d);
        if (to < 0) continue;
        const now = [...steps, at * 4 + d], much = cost + 1 + (d === from ? 0 : 0.4);
        if (best && much >= best.cost) continue;
        if (road(to)) { if (steps.length && !near.has(to)) best = { cost: much, steps: now }; continue; }
        const kin = isWet(map.terrain[to]!) || map.terrain[to] === T.CITY;
        if (!kin && !gated(to)) continue; // (over a field it is told of, or there is none)
        if (steps.length < (kin ? GAP : 1) && !now.some((s) => (s >> 2) === to)) walk(to, now, much + (kin ? 0 : 0.8));
      }
    };
    walk(r, [], 0);
    for (const s of (best as { steps: number[] } | null)?.steps ?? []) all.add(s), all.add(besideOf(o, s >> 2, s & 3) * 4 + ((s & 3) ^ 1));
  }
  return all;
}
/** A road goes on from a room by this side (0..3): to the one drawn beside, or off the drawn land. */
export const roadTo = (o: World, r: number, d: number): boolean => told(o, r, d) || linksOf(o).has(r * 4 + d);
/** The same as the map tells it: by either of the two rooms. */
export function told(o: World, r: number, d: number): boolean {
  const { map } = o;
  const s = o.side[r * 4 + d]!;
  if ((s & 7) === SIDE.WALL || !(s & NEXT)) return false;
  const to = o.room[(map.y[r]! - o.y0 + [1, -1, 0, 0][d]!) * o.w + map.x[r]! - o.x0 + [0, 0, 1, -1][d]!] ?? -1;
  if (to < 0) return false;
  if (map.terrain[r] === T.ROAD && map.terrain[to] === T.ROAD) return true;
  const back = (o.side[to * 4 + (d ^ 1)]! & 7) !== SIDE.WALL;
  const says = (q: number, e: number): boolean => (map.exitFlags[q * DIR_COUNT + e]! & EXIT_FLAG.ROAD) !== 0;
  return o.inside[to] === OUTSIDE && (says(r, d) || (back && says(to, d ^ 1)));
}
/** The exit leads at random. (In the sides' picture its kind is ODD.) */
export const atRandom = (map: MapData, r: number, d: number): boolean => (map.exitFlags[r * DIR_COUNT + d]! & (EXIT_FLAG.RANDOM | EXIT_FLAG.EXIT)) === (EXIT_FLAG.RANDOM | EXIT_FLAG.EXIT);
export const ODD = 5;

const PULL = 0.4;
/** Pieces of a bend. */
const BITS = 10;
const TO = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
type P2 = readonly [number, number];

/**
 * Where the roads go, for all that must stand clear of them or let them be seen: the curves of ROADS_GLSL, sum for sum. (Each change to the
 * one is a change to the other.) Places are of the map (rooms); a room is asked once.
 */
export class Roads {
  /** By cell: x, y, x, y of each piece, and half its width at either end; null: no road. */
  private readonly of: (Float32Array | null | undefined)[];
  constructor(private readonly o: World) {
    this.of = new Array<undefined>(o.w * o.h);
  }
  /** The sides its road goes to; none in a house or where no room is. */
  private sides(i: number, j: number): number[] {
    const { o } = this;
    const r = i < 0 || j < 0 || i >= o.w || j >= o.h ? -1 : o.room[j * o.w + i]!;
    return r < 0 || o.map.z[r] !== 0 ? [] : [0, 1, 2, 3].filter((d) => roadTo(o, r, d));
  }
  private half(i: number, j: number): number {
    const r = this.o.room[j * this.o.w + i] ?? -1;
    return r < 0 ? HALF[RANK.TRAIL] : HALF[rankOf(this.o.map, r)]!;
  }
  /** `goesIn`. */
  private goesIn(i: number, j: number, d: number, other: number): P2 {
    const [a, b] = [i + TO[d]![0], j + TO[d]![1]];
    const on = this.sides(a, b);
    if (on.length !== 2 || !on.includes(d ^ 1)) return [-TO[d]![0], -TO[d]![1]];
    const [p, q] = [meets(i, j, other), meets(a, b, on.find((e) => e !== (d ^ 1))!)];
    const [x, y] = [p[0] - q[0] - TO[d]![0], p[1] - q[1] - TO[d]![1]];
    const l = Math.hypot(x, y) || 1;
    const [u, v] = [-TO[d]![0] + (0.75 * x) / l, -TO[d]![1] + (0.75 * y) / l];
    const m = Math.hypot(u, v) || 1;
    return [u / m, v / m];
  }
  /** `x, y, x, y, half, half` of each piece in a cell, from the grid's corner. */
  pieces(c: number): Float32Array | null {
    const had = this.of[c];
    if (had !== undefined) return had;
    const { o } = this;
    const [i, j] = [c % o.w, Math.floor(c / o.w)];
    const to = this.sides(i, j);
    if (!to.length) return (this.of[c] = null);
    const own = this.half(i, j);
    const beside = (d: number): number => 0.5 * (own + this.half(i + TO[d]![0], j + TO[d]![1]));
    const out: number[] = [];
    const run = (at: readonly P2[], wide: (t: number) => number): void => {
      for (let k = 1; k < at.length; k++) out.push(i + at[k - 1]![0], j + at[k - 1]![1], i + at[k]![0], j + at[k]![1], wide((k - 1) / (at.length - 1)), wide(k / (at.length - 1)));
    };
    if (to.length === 2) {
      const [a, b] = to as [number, number];
      const [p, q] = [meets(i, j, a), meets(i, j, b)];
      const [g, h] = [this.goesIn(i, j, a, b), this.goesIn(i, j, b, a)];
      const [m, n]: P2[] = [[p[0] + g[0] * PULL, p[1] + g[1] * PULL], [q[0] + h[0] * PULL, q[1] + h[1] * PULL]] as const;
      const [wa, wb] = [beside(a), beside(b)];
      const at = Array.from({ length: BITS + 1 }, (_, k): P2 => {
        const [t, s] = [k / BITS, 1 - k / BITS];
        const on = (e: 0 | 1): number => s * s * s * p[e] + 3 * s * s * t * m![e] + 3 * s * t * t * n![e] + t * t * t * q[e];
        return [on(0), on(1)];
      });
      run(at, (t) => (t < 0.5 ? wa + (own - wa) * 2 * t : own + (wb - own) * (2 * t - 1)));
    } else {
      const mid: P2 = [0.5 + (hash(i, j) - 0.5) * 0.22, 0.5 + (hash(i + 71.7, j + 71.7) - 0.5) * 0.22];
      for (const d of to) {
        const e = meets(i, j, d), m: P2 = [e[0] - TO[d]![0] * 0.24, e[1] - TO[d]![1] * 0.24];
        const l: P2 = [m[0] * 0.58 + mid[0] * 0.42, m[1] * 0.58 + mid[1] * 0.42];
        const w = beside(d);
        run([e, [(e[0] + m[0]) / 2, (e[1] + m[1]) / 2], l, mid], (t) => (w + (own - w) * t) * (to.length === 1 ? Math.max(0.12, 1 - t) : 1));
      }
    }
    return (this.of[c] = Float32Array.from(out));
  }
  /** How far a place is from the edge of a road, rooms (less than 0: on it); 9: there is none in its room, nor in those beside. */
  off(x: number, y: number): number {
    const { o } = this;
    const [u, v] = [x - o.x0, y - o.y0];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    let near = 9;
    for (let b = Math.max(0, j - 1); b <= Math.min(o.h - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(o.w - 1, i + 1); a++) {
      const p = this.pieces(b * o.w + a);
      if (p) near = Math.min(near, away(p, u, v));
    }
    return near;
  }
}
/** How far a place is from the edge of these pieces, both from the grid's corner. */
export function away(p: Float32Array, u: number, v: number): number {
  let near = 9;
  for (let k = 0; k < p.length; k += 6) {
    const dx = p[k + 2]! - p[k]!, dy = p[k + 3]! - p[k + 1]!, x = u - p[k]!, y = v - p[k + 1]!;
    const t = Math.min(1, Math.max(0, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    near = Math.min(near, Math.sqrt((x - dx * t) ** 2 + (y - dy * t) ** 2) - p[k + 4]! * (1 - t) - p[k + 5]! * t);
  }
  return near;
}
/** Where two rooms' road crosses the side between them, from the corner of the one (`meets`). */
export function meets(i: number, j: number, d: number): P2 {
  const s = 0.5 + (hash(Math.min(i, i + TO[d]![0]) + (d < 2 ? 17 : 53), Math.min(j, j + TO[d]![1]) + (d < 2 ? 17 : 53)) - 0.5) * 0.3;
  return d === 0 ? [s, 1] : d === 1 ? [s, 0] : d === 2 ? [1, s] : [0, s];
}

/** For the ground's painting, after GROUND_GLSL and `seg`, `smin`. Bits of the sides' third and fourth channel: a room's rank. */
export const ROADS_GLSL = /* glsl */ `
ivec4 sidesAt(ivec2 c) { return ivec4(texelFetch(uSides, clamp(c, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5); }
int rankOf(ivec4 s) { return (s.b >> 7) + (s.a >> 7) * 2; }
float halfOf(int rank) { return rank == 0 ? ${HALF[0]} : rank == 1 ? ${HALF[1]} : rank == 2 ? ${HALF[2]} : ${HALF[3]}; }
ivec2 wayTo(int i) { return i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0); }
// Where two rooms meet at a side: the same place seen from both.
vec2 meets(ivec2 c, int i) {
  float j = 0.5 + (hash(vec2(min(c, c + wayTo(i))) + (i < 2 ? 17.0 : 53.0)) - 0.5) * 0.3;
  return i == 0 ? vec2(j, 1.0) : i == 1 ? vec2(j, 0.0) : i == 2 ? vec2(1.0, j) : vec2(0.0, j);
}
// The road's other side in a room that has just two; -1: it has not.
int through(ivec4 s, int from) {
  ivec4 is = (s >> 5) & 1;
  if (is.r + is.g + is.b + is.a != 2) return -1;
  for (int i = 0; i < 4; i++) if (i != from && is[i] == 1) return i;
  return -1;
}
// Which way the road goes in at a side of a room, to its other side: straight in, and a little towards where it comes from and goes to.
vec2 goesIn(ivec2 c, int i, int other) {
  vec2 in_ = -vec2(wayTo(i));
  ivec2 q = c + wayTo(i);
  int on = through(sidesAt(q), i ^ 1);
  if (on < 0) return in_;
  vec2 d = meets(c, other) - (meets(q, on) + vec2(wayTo(i)));
  return normalize(in_ + 0.75 * normalize(d));
}
// Whether it goes on over a side: into a road, or over a bridge; else it is lost before that.
bool goesOn(ivec2 c, int i) { ivec2 q = c + wayTo(i); return (sidesAt(q)[i ^ 1] >> 5 & 1) == 1 || texelFetch(uCells, clamp(q, ivec2(0), ivec2(uGrid.zw) - 1), 0).b > 0.002; }
// How wide it is where two rooms meet.
float wideAt(ivec2 c, int i, float own) { ivec4 q = sidesAt(c + wayTo(i)); return (q[i ^ 1] >> 5 & 1) == 1 ? 0.5 * (own + halfOf(rankOf(q))) : own; }
// The road of a room, the same all over it. Two sides: a: where it comes in and what bends it there, b: the other way about, w: how wide at both ends;
// else a: where it crosses each side, w: how wide there. mid: where its paths meet (z: how wide it is in the room, w: how many sides, and 8 << i: it goes on over that one).
struct Road { vec4 a, b, w, mid; };
Road roadOf(ivec2 c, ivec4 s, vec2 mid) {
  ivec4 is = (s >> 5) & 1;
  int n = is.r + is.g + is.b + is.a, on_ = 0;
  float own = halfOf(rankOf(s));
  for (int i = 0; i < 4; i++) if (is[i] == 1 && goesOn(c, i)) on_ |= 8 << i;
  Road r = Road(vec4(0.0), vec4(0.0), vec4(own), vec4(mid, own, float(n | on_)));
  if (n == 2) {
    int a = is.r == 1 ? 0 : is.g == 1 ? 1 : is.b == 1 ? 2 : 3, b = through(s, a);
    vec2 p = meets(c, a), q = meets(c, b);
    r.a = vec4(p, p + goesIn(c, a, b) * ${PULL}); r.b = vec4(q + goesIn(c, b, a) * ${PULL}, q);
    r.w.x = wideAt(c, a, own); r.w.y = wideAt(c, b, own);
    r.mid.xy = 0.125 * (p + q) + 0.375 * (r.a.zw + r.b.xy);
  } else for (int i = 0; i < 4; i++) {
    if (is[i] == 0) continue;
    vec2 e = meets(c, i);
    vec4 on = vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));
    r.a += on * (i < 2 ? e.x : e.y);
    r.w += on * (wideAt(c, i, own) - own);
  }
  return r;
}
// How far a place in the room is from it, how wide it is there, and how much is left of it (0..1): it ends as one does, in grass. (s: its sides.)
vec3 offRoad(vec2 f, ivec4 s, Road r) {
  float own = r.mid.z;
  int n = int(r.mid.w + 0.5), goes = n >> 3;
  n &= 7;
  if (n == 0) return vec3(9.0, own, 0.0);
  ivec4 is = (s >> 5) & 1;
  vec2 best = vec2(9.0, own);
  if (n == 2) {
    int a = is.r == 1 ? 0 : is.g == 1 ? 1 : is.b == 1 ? 2 : 3, b = through(s, a);
    vec2 was = r.a.xy;
    float on_ = 0.0;
    for (int i = 0; i < ${BITS}; i++) {
      float t = float(i + 1) / ${BITS}.0, u = 1.0 - t;
      vec2 at = u * u * u * r.a.xy + 3.0 * u * u * t * r.a.zw + 3.0 * u * t * t * r.b.xy + t * t * t * r.b.zw;
      float d = seg(f, was, at);
      if (d < best.x) best = vec2(d, t < 0.5 ? mix(r.w.x, own, t * 2.0) : mix(own, r.w.y, t * 2.0 - 1.0)), on_ = t - 0.5 / ${BITS}.0;
      was = at;
    }
    return vec3(best, ((goes >> a & 1) == 1 ? 1.0 : smoothstep(0.0, 0.42, on_)) * ((goes >> b & 1) == 1 ? 1.0 : smoothstep(1.0, 0.58, on_)));
  }
  vec2 mid = r.mid.xy;
  float left = 1.0;
  for (int i = 0; i < 4; i++) {
    if (is[i] == 0) continue;
    // (It comes straight in, and bends to where they meet.)
    vec2 e = i == 0 ? vec2(r.a.x, 1.0) : i == 1 ? vec2(r.a.y, 0.0) : i == 2 ? vec2(1.0, r.a.z) : vec2(0.0, r.a.w), m = e - vec2(wayTo(i)) * 0.24, k = mix(e, m, 0.5), l = mix(m, mid, 0.42);
    float d = min(min(seg(f, e, k), seg(f, k, l)), seg(f, l, mid)), t = clamp(dot(f - mid, e - mid) / dot(e - mid, e - mid), 0.0, 1.0);
    float w = mix(own, r.w[i], t);
    // (Where it ends it is lost: within half a room.)
    if (d < best.x) left = (goes >> i & 1) == 1 ? 1.0 : smoothstep(1.0, 0.55, t);
    if (n == 1) w *= mix(0.72, 1.0, t), left *= smoothstep(-0.06, 0.62, t);
    best = vec2(smin(best.x, d, 0.13), d < best.x ? w : best.y);
  }
  return vec3(best, left);
}
// The same where nothing is known of the room yet; mid: where its paths begin.
vec3 roadAt(vec2 f, ivec2 c, ivec4 s, inout vec2 mid) {
  Road r = roadOf(c, s, mid);
  mid = r.mid.xy;
  return offRoad(f, s, r);
}
`;

/** For the ground near by (after its uSides, uCells, uGrid): how much mist lies at a place, along the sides of rooms that lead at random. */
export const ODD_GLSL = /* glsl */ `
float oddMist(vec2 at, ivec2 c, vec2 grain) {
  float m = 0.0;
  vec2 f = at - vec2(c);
  // (From both sides of the edge: it is one bank.)
  for (int i = 0; i < 4; i++) {
    ivec2 to = i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0);
    float off = i == 0 ? 1.0 - f.y : i == 1 ? f.y : i == 2 ? 1.0 - f.x : f.x;
    ivec4 s = ivec4(texelFetch(uSides, c, 0) * 255.0 + 0.5) & 7, q = ivec4(texelFetch(uSides, clamp(c + to, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5) & 7;
    bool room = texelFetch(uCells, clamp(c + to, ivec2(0), ivec2(uGrid.zw) - 1), 0).b > 0.002, here = texelFetch(uCells, c, 0).b > 0.002;
    bool own = here && s[i] == ${ODD}, beside = room && q[i ^ 1] == ${ODD};
    if (!own && !beside) continue;
    float along = i < 2 ? f.x : f.y;
    // (In tufts, and thin at its ends: no frame round a room.)
    float deep = 0.36 + 0.75 * (grain.x - 0.5) - 1.1 * (along - 0.5) * (along - 0.5);
    m = 1.0 - (1.0 - m) * (1.0 - smoothstep(deep, deep * 0.15 - 0.06, off + (grain.y - 0.5) * 0.22));
  }
  return m * (0.72 + 0.56 * (grain.y - 0.2));
}
`;
