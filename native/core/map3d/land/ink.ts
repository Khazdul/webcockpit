// Where one can go, drawn on the land (passage.ts has the facts): a line where two rooms are not joined, an arrow over
// an edge that is passed one way only, a bar for a door, and what the way does to one (edge-signs.ts). Strips that lie on the ground and are as wide as the screen says; they are drawn after all
// that stands there, and what hides them is seen through. The ground's own program knows nothing of them, so they cost only the dots they cover.

import type { World } from '../world';
import { CAVE, HALL, OUTSIDE, T, heightAt, isWet, roomOn } from '../world';
import { DIR_COUNT } from '../../../../src/map/model';
import { placeOf } from '../areas';
import { type Frame, gridOf } from '../style';
import { type GL, type Layout, Mesh, Program, texture } from '../gl';
import { UNSEEN_GLSL, setFog } from '../../fog/unseen';
import { MARK, PASS, deadly, passageOf, signOf } from './passage';
import { LEDGE, SIGN_EACH, giveSign, signProgram, signSheet } from './edge-signs';
import { shutIn } from './grow';
import { NOISE_GLSL } from './bake';
import { HALF, ROADS_GLSL, roadTo } from './roads';
import { FOLK, folkAt } from './dusk/folk';
import { STUFF, TILE } from './dusk/matter';
import { pale } from './line';
import { type Slow, whole } from '../slow';
import { NIGHT } from './night';
import { HOME, HOMES_GLSL, type Homes, SEAMS, WALL_TOP, homeEdge, homesAlone, mouth } from './homes';
import type { Sight } from './dusk/sight';

export const LINE = { SHUT: 1, DOOR: 3, HIDDEN: 4, /** Of the rock: only where a cave's plan is laid flat. */ WALL: 7, /** A house's way in that nothing shuts: a gap in its line, with a pale sill. */ STEP: 5 } as const;
/** Added to a line's LINE: it lies in a wood, whose ground is dark by day. */
export const WOODED = 0.25;
/** Where it lies: under the sky, in the rock, under a roof. */
export const PLACE = { SKY: 0, ROCK: 1, ROOF: 2 } as const;
/** An edge: x, y (its beginning), 0: goes east, 1: north; what it is. Which way one gets over it (1: north or east, -1, 0: both or none), how strong (under 1: no room is on the other side), where, hidden (of a line: whose border it is, homes.ts HOME). */
export const EACH = 8;

/** Where side `d` of room `r` leads: the middle of the nearest room of its layer that `which` it is; null: none there. */
export function goalOf({ map }: Pick<World, 'map'>, r: number, d: number, which: (q: number) => boolean = () => true): [number, number] | null {
  let near = Infinity, at: [number, number] | null = null;
  for (let k = map.outStart[r * DIR_COUNT + d]!; k < map.outStart[r * DIR_COUNT + d + 1]!; k++) {
    const q = map.outTo[k]!, far = Math.hypot(map.x[q]! - map.x[r]!, map.y[q]! - map.y[r]!);
    if (map.z[q] !== map.z[r] || !far || far >= near || !which(q)) continue;
    [near, at] = [far, [map.x[q]! + 0.5, map.y[q]! + 0.5]];
  }
  return at;
}
/** No such room on this layer. */
export const NOWHERE = 1e6;
/** What a line is to who has been in the room south or west of it alone (a LINE, 0: none), and SIDES times what it is to who has been in the other alone; TWO: there are two rooms. */
export const SIDES = 8, TWO = 64;
/** By this much one of two rooms must lie higher (of the map's heights) for a climb between them to go up to it. */
const HIGHER = 0.004;


/** So many rooms wide and high are the blocks that what is on the edges is drawn by: of all that lies in the same rows no more than has to is asked where it is. */
const BLOCK = 8;
/** What lies on the edges, x and y first, block by block (row by row of them): where each block's own begin, and which of the given each is. */
export interface Placed { data: Float32Array; from: Int32Array; was: Int32Array }
export function placed(o: Pick<World, 'x0' | 'y0' | 'w' | 'h'>, l: readonly number[], each: number): Placed {
  const [cols, rows] = blocksOf(o), n = l.length / each;
  const block = (i: number): number => Math.min(rows - 1, Math.max(0, Math.floor((l[i * each + 1]! - o.y0) / BLOCK))) * cols + Math.min(cols - 1, Math.max(0, Math.floor((l[i * each]! - o.x0) / BLOCK)));
  const from = new Int32Array(cols * rows + 1);
  for (let i = 0; i < n; i++) from[block(i) + 1]!++;
  for (let i = 1; i < from.length; i++) from[i]! += from[i - 1]!;
  const data = new Float32Array(l.length), next = from.slice(), was = new Int32Array(n);
  for (let i = 0; i < n; i++) was[next[block(i)]!++] = i;
  for (let i = 0; i < n; i++) for (let k = 0; k < each; k++) data[i * each + k] = l[was[i]! * each + k]!;
  return { data, from, was };
}
/** What else is known of each of them, so many numbers, in the same order. */
const alike = ({ was }: Placed, l: readonly number[]): number[] => {
  const each = was.length ? l.length / was.length : 0;
  return Array.from(l, (_, i) => l[was[Math.floor(i / each)]! * each + (i % each)]!);
};
/** (An edge may lie at the map's own end.) */
const blocksOf = (o: Pick<World, 'w' | 'h'>): [number, number] => [Math.floor(o.w / BLOCK) + 1, Math.floor(o.h / BLOCK) + 1];
/** What of that is in a box of the land: [the first, how many], a row of blocks each. */
export function inBox(o: Pick<World, 'x0' | 'y0' | 'w' | 'h'>, { from }: Placed, b: { minX: number; minY: number; maxX: number; maxY: number }): [number, number][] {
  const [cols, rows] = blocksOf(o), out: [number, number][] = [];
  const [x0, y0, x1, y1] = [Math.max(0, Math.floor((b.minX - o.x0 - 1) / BLOCK)), Math.max(0, Math.floor((b.minY - o.y0 - 1) / BLOCK)), Math.min(cols - 1, Math.floor((b.maxX - o.x0 + 1) / BLOCK)), Math.min(rows - 1, Math.floor((b.maxY - o.y0 + 1) / BLOCK))];
  if (x1 >= x0) for (let y = y0; y <= y1; y++) {
    const [i, k] = [from[y * cols + x0]!, from[y * cols + x1 + 1]!];
    if (k > i) out.push([i, k - i]);
  }
  return out;
}


/** Lines, arrows, signs (edge-signs.ts); and the rooms that have a road (x, y). `of`: where each is of them. */
export interface Edges { lines: Float32Array; /** Of each line: what who has only been in the one of its rooms is told, and in the other (`SIDES`). */ sides: Uint8Array; /** Of each arrow: where it leads, x, y (NOWHERE: nobody can say). */ goals: Float32Array; arrows: Float32Array; signs: Float32Array; roads: Float32Array; of: { lines: Placed; arrows: Placed; signs: Placed; roads: Placed }; /** The lines with `endsOf` and `handOf`, as the card has them. */ whole?: Float32Array }

/** All the edges of a layer's rooms that have something to tell (the ground's is 0). */
export const edgesOf = (o: World, layer = 0, homes?: Homes): Edges => whole(edgesSlowly(o, layer, homes));
export function* edgesSlowly(o: World, layer = 0, homes: Homes = homesAlone(o)): Slow<Edges> {
  const { map } = o;
  const lines: number[] = [], arrows: number[] = [], signs: number[] = [], roads: number[] = [], sides: number[] = [], goals: number[] = [];
  // A place with a map of its own draws its ways itself where rooms have been moved apart: there an exit is only said to lead elsewhere where another room stands.
  const moved = placeOf(map) !== null;
  const by: number[][] = Array.from({ length: layer ? o.h : 0 }, () => []);
  if (layer) for (let r = 0; r < map.roomCount; r++) if (map.z[r] === layer) by[map.y[r]! - o.y0]?.push(r);
  const wooded = (r: number): boolean => map.terrain[r] === T.FOREST && o.inside[r] === OUTSIDE;
  for (let j = 0; j < o.h; j++) {
    if (j % 3 === 2) yield;
    for (let i = 0; i < (layer ? by[j]!.length : o.w); i++) {
      const r = layer ? by[j]![i]! : o.room[j * o.w + i]!;
      if (r < 0) continue;
      const [x, y] = [map.x[r]!, o.y0 + j];
      const goes: number[] = [];
      for (let d = 0; d < 4; d++) {
        const to = roomOn(o, x + [0, 0, 1, -1][d]!, y + [1, -1, 0, 0][d]!, layer);
        if (!layer && o.inside[r] === OUTSIDE && roadTo(o, r, d)) goes.push(d);
        // (Each edge once.)
        if (to >= 0 && d % 2 === 1) continue;
        const { pass, marks, own, theirs } = passageOf(map, r, d, to);
        const one = pass === PASS.OUT ? 1 : pass === PASS.IN ? -1 : 0;
        // (No room beside, and a way out: no line. The ring says that it leads elsewhere.)
        const gap = to < 0 && (marks & MARK.AWAY) !== 0;
        // (Land that rooms close in is dark and flat itself, grey.ts SHUT: with a line round it one took it for a room.)
        const hole = to < 0 && !layer && !moved && shutIn(o, (y + [1, -1, 0, 0][d]! - o.y0) * o.w + x + [0, 0, 1, -1][d]! - o.x0);
        // (Both ways lead anywhere: it is not shut.)
        const anywhere = (own & theirs & MARK.RANDOM) !== 0;
        const what = marks & MARK.HIDDEN ? LINE.HIDDEN : marks & MARK.DOOR ? LINE.DOOR : (pass === PASS.SHUT && !gap && !anywhere) || one ? LINE.SHUT : 0;
        const [a, b] = [o.inside[r]!, to < 0 ? o.inside[r]! : o.inside[to]!];
        const home = layer ? HOME.NONE : homeEdge(homes, r, to);
        const rock = (q: number): boolean => q === CAVE || q === HALL;
        const place = a === OUTSIDE || b === OUTSIDE ? PLACE.SKY : home || !rock(a) || !rock(b) ? PLACE.ROOF : PLACE.ROCK;
        // (In the rock and on another layer the walls are there to be seen: only what they do not tell. A door in the rock has its bar: one looks down on it from outside too.)
        const bare = hole && !one && what === LINE.SHUT && !home && place === PLACE.SKY;
        const walls = !one && (layer !== 0 || (place === PLACE.ROCK && what === LINE.SHUT));
        const north = d < 2 ? 0 : 1, [ex, ey] = [x + (d === 2 ? 1 : 0), y + (d === 0 ? 1 : 0)], strong = to < 0 && !home ? 0.55 : 1;
        const e = [ex, ey, north, what, one, strong, place, marks & MARK.HIDDEN ? 1 : 0];
        const sill = !what && !gap && !anywhere && home !== HOME.NONE && mouth(o, homes, r, to);
        // (Who has not been in the one room is told only what the other's own exit has: neither its door nor that one does not get back.)
        const known = (side: number, out: boolean): number => side & MARK.HIDDEN ? LINE.HIDDEN : side & MARK.DOOR ? LINE.DOOR : out ? (sill ? LINE.STEP : 0) : side & MARK.RANDOM || walls || (place === PLACE.ROCK && !home) || (layer && !home) ? 0 : LINE.SHUT;
        const seen = to < 0 ? 0 : known(own, pass === PASS.OPEN || pass === PASS.OUT), beyond = to < 0 ? 0 : known(theirs, pass === PASS.OPEN || pass === PASS.IN);
        const each = to < 0 ? 0 : d % 2 ? beyond + SIDES * seen : seen + SIDES * beyond;
        const had = lines.length;
        if (sill) lines.push(...e.slice(0, 3), LINE.STEP, 0, 1, place, home);
        else if (what && !walls && !bare) lines.push(...e.slice(0, 3), what + (wooded(r) && (to < 0 || wooded(to)) ? WOODED : 0), ...e.slice(4, 7), home);
        if (!layer && what === LINE.SHUT && !one && ((rock(a) && !homes.home(r)) || (to >= 0 && rock(b) && !homes.home(to)))) lines.push(...e.slice(0, 3), LINE.WALL, 0, 1, PLACE.ROCK, 0);
        for (let k = had; k < lines.length; k += EACH) sides.push(lines[k + 3] === LINE.WALL ? 0 : each + (to < 0 ? 0 : TWO));
        if (one) arrows.push(...e), goals.push(NOWHERE, NOWHERE);
        const ring = (side: number): boolean => (side & (MARK.AWAY | MARK.FROM_AWAY)) !== 0 && !(side & MARK.RANDOM) && !(moved && to < 0);
        // (The side it is on is which way it comes from; 9 for what it is.)
        const out = d % 2 ? -1 : 1;
        for (const [side, way] of [[own, out], [theirs, -out]] as const) {
          const [from, by] = way === out ? [r, d] : [to, d ^ 1];
          if (ring(side)) arrows.push(...e.slice(0, 3), 9, way, ...e.slice(5, 7), side & MARK.HIDDEN ? 1 : 0), goals.push(...(goalOf(o, from, by) ?? [NOWHERE, NOWHERE]));
          if (!side) continue;
          const other = way === out ? theirs : own;
          // (Which of the two is the higher: the ledge falls away from it.)
          const up = side & MARK.CLIMB && !layer && to >= 0 ? (heightAt(o, map.x[r]! + 0.5, y + 0.5) - heightAt(o, map.x[to]! + 0.5, map.y[to]! + 0.5)) * (way === out ? 1 : -1) : 0;
          giveSign(signs, ex, ey, north, way < 0 ? 1 : -1, side, one !== 0 || ring(side) || what > LINE.SHUT, 1, place, (up > HIGHER ? LEDGE.HIGH : up < -HIGHER ? LEDGE.LOW : 0) + (signOf(other) === signOf(side) ? LEDGE.BOTH : 0), side & MARK.DEATH ? goalOf(o, from, by, (q) => deadly(map, q)) ?? [NOWHERE, NOWHERE] : undefined, signOf(other));
        }
      }
      // (Through a town it is paint, dusk/paint.ts.)
      if (goes.length && map.terrain[r] !== T.CITY) roads.push(x, y, 0, folkAt(o, r) === FOLK.ELF ? 1 : 0, 0, 0, 0, 0); // (1: Elves have laid it)
    }
  }
  yield;
  const of = { lines: placed(o, lines, EACH), arrows: placed(o, arrows, EACH), signs: placed(o, signs, SIGN_EACH), roads: placed(o, roads, EACH) };
  yield;
  return { lines: of.lines.data, sides: Uint8Array.from(alike(of.lines, sides)), goals: Float32Array.from(alike(of.arrows, goals)), arrows: of.arrows.data, signs: of.signs.data, roads: of.roads.data, of };
}

/** Of each line what the shader needs besides: how it ends where it begins and where it ends (1: it goes on round the corner, -1: it stops at the line that does, 0: neither), so that no line lies on another; the third is free. */
export function endsOf(o: World, { lines }: Pick<Edges, 'lines'>): Float32Array {
  const wide = o.w + 2, at = (x: number, y: number): number => (y - o.y0) * wide + x - o.x0;
  // By corner: a line goes east from it, west, north, south.
  const within = (home: number): boolean => home === HOME.WITHIN;
  const meet = new Uint8Array(wide * (o.h + 2));
  for (let i = 0; i < lines.length; i += EACH) {
    if (lines[i + 3]! >= LINE.WALL || within(lines[i + 7]!)) continue; // (no line: a cut wall; or one that is not always seen)
    const c = at(lines[i]!, lines[i + 1]!), north = lines[i + 2]!;
    meet[c]! |= north ? 4 : 1;
    meet[c + (north ? wide : 1)]! |= north ? 8 : 2;
  }
  const out = new Float32Array((lines.length / EACH) * 3);
  for (let i = 0, k = 0; i < lines.length; i += EACH, k += 3) {
    const [x, y, north, what] = lines.subarray(i, i + EACH) as unknown as [number, number, number, number];
    if (what >= LINE.WALL) continue;
    // (Those go round every corner themselves.)
    if (within(lines[i + 7]!)) { out[k] = out[k + 1] = 1; continue; }
    const c = at(x, y);
    [c, c + (north ? wide : 1)].forEach((q, e) => {
      const m = meet[q]!;
      out[k + e] = north ? (m & 3 ? -1 : 0) : m & 12 && !(m & (e ? 1 : 2)) ? 1 : 0;
    });
  }
  return out;
}

/** What a line lies in, whose things dress it: open ground, a wood, rock, water. */
export const DRESS = { PLAIN: 0, WOOD: 1, ROCK: 2, WATER: 3 } as const;
/** How each line is drawn by hand, bits: may it lean a little where it begins (1) and where it ends (2) (not where a house or a wall stands: all lines of a corner lean alike), and does it stop there alone (4, 8); and 16 times its DRESS. */
export const HAND = { LEANS: 1, ALONE: 4, DRESS: 16, SIDES: 64 } as const;
export function handOf(o: World, lines: Float32Array): Float32Array {
  const wide = o.w + 2, stiff = new Uint8Array(wide * (o.h + 2)), many = new Uint8Array(stiff.length);
  const corners = (i: number): [number, number] => {
    const c = (lines[i + 1]! - o.y0) * wide + lines[i]! - o.x0;
    return [c, c + (lines[i + 2] ? wide : 1)];
  };
  for (let i = 0; i < lines.length; i += EACH) for (const c of corners(i)) {
    if (lines[i + 7] || lines[i + 6] !== PLACE.SKY) stiff[c] = 1;
    if (lines[i + 3]! < LINE.WALL) many[c]!++;
  }
  const out = new Float32Array(lines.length / EACH);
  const kind = (x: number, y: number): number => (x < o.x0 || y < o.y0 || x >= o.x0 + o.w || y >= o.y0 + o.h ? -1 : o.kind[(y - o.y0) * o.w + x - o.x0]!);
  for (let i = 0; i < lines.length; i += EACH) {
    const [x, y, north] = [lines[i]!, lines[i + 1]!, lines[i + 2]!], two = [kind(x, y), north ? kind(x - 1, y) : kind(x, y - 1)];
    const dress = lines[i + 7] || lines[i + 6] !== PLACE.SKY ? DRESS.PLAIN : lines[i + 3]! % 1 ? DRESS.WOOD : two.every((k) => isWet(k)) ? DRESS.WATER : two.includes(T.MOUNTAINS) ? DRESS.ROCK : DRESS.PLAIN;
    corners(i).forEach((c, e) => (out[i / EACH]! += (stiff[c] ? 0 : HAND.LEANS << e) + (many[c] === 1 ? HAND.ALONE << e : 0)));
    out[i / EACH]! += HAND.DRESS * dress;
  }
  return out;
}

const COMMON = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 uYou; // the player's own room, its corner; 1: it is known, 0: not
// How near the player that is, 1: within two rooms, 0: from six on. What only tells how one goes is whole about them, and stands back farther off.
float nearYou(vec2 p) { return uYou.z * (1.0 - smoothstep(2.0, 6.0, distance(p, uYou.xy + 0.5))); }
// Is it in the player's own room? What the arrows round their token say is not said twice (overlay.ts, ways).
bool ownRoom(vec2 p) { return uYou.z > 0.5 && floor(p) == uYou.xy; }
uniform highp sampler2D uGround;
uniform vec4 uGrid;
uniform mat4 uView;
uniform float uLift, uSee; // CSS px a room at a distance of 1
uniform vec2 uHalf; // half the picture, CSS px
${UNSEEN_GLSL}
float over = 0.0; // how high over the ground, rooms
uniform sampler2D uPaint, uCells; // the land as it was painted (alpha: water), what each room is
uniform float uBank; // 1: they are there
float wetAt_(vec2 p) { return textureLod(uPaint, (p - uGrid.xy) / uGrid.zw, 0.0).a; }
// What a square is to a shore: 0 land, 1 water, 9 a house or the rock, by which nothing bends.
int shoreKind(vec2 c) {
  ivec4 k = ivec4(texelFetch(uCells, clamp(ivec2(floor(c - uGrid.xy)), ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5);
  return k.b > 1 ? 9 : k.r >= 7 && k.r <= 10 && !(k.r == 7 && ((k.a >> 4) & 7) == 1) ? 1 : 0;
}
// From p to where the land ends that way (g: from land to water), a little up on land; nowhere, if it does not.
vec2 toBank(vec2 p, vec2 g) {
  float lo = -0.44, hi = 0.44;
  if (wetAt_(p + g * lo) > 0.5 || wetAt_(p + g * hi) < 0.3) return vec2(0.0);
  for (int i = 0; i < 6; i++) { float t = (lo + hi) * 0.5; if (wetAt_(p + g * t) > 0.45) hi = t; else lo = t; }
  return g * (lo - 0.035);
}
// From a place on the squares' edges to the bank as it is painted there: all that lies along a shore bends with it.
vec2 banked(vec2 p) {
  vec2 uv = (p - uGrid.xy) / uGrid.zw, e = 0.5 / uGrid.zw;
  vec2 g = vec2(textureLod(uPaint, uv + vec2(e.x, 0.0), 2.6).a - textureLod(uPaint, uv - vec2(e.x, 0.0), 2.6).a, textureLod(uPaint, uv + vec2(0.0, e.y), 2.6).a - textureLod(uPaint, uv - vec2(0.0, e.y), 2.6).a);
  if (dot(g, g) < 0.0016) return vec2(0.0);
  return toBank(p, normalize(g));
}
// Does a corner of the squares lie on a shore (and by no house)?
bool shoreCorner(vec2 c) {
  int n = shoreKind(c + 0.5) + shoreKind(c - 0.5) + shoreKind(c + vec2(0.5, -0.5)) + shoreKind(c + vec2(-0.5, 0.5));
  return n > 0 && n < 4;
}
// So far aside from the edge that begins there is what lies along it at t (0..1).
vec2 alongBank(vec2 from, vec2 way, float t) {
  if (uBank < 0.5) return vec2(0.0);
  vec2 mid = from + way * 0.5, side = way.yx * 0.5;
  int a = shoreKind(mid + side), b = shoreKind(mid - side);
  if (a > 1 || b > 1) return vec2(0.0);
  bool here = shoreCorner(from), there = shoreCorner(from + way);
  if (a != b) return banked(from + way * t) * (here ? 1.0 : smoothstep(0.0, 0.25, t)) * (there ? 1.0 : smoothstep(1.0, 0.75, t));
  // (One that only comes to a shore stays straight, and ends there.)
  float out_ = a > 0 ? -1.0 : 1.0;
  vec2 d = vec2(0.0);
  if (here && t < 0.4) d += toBank(from, -way * out_) * smoothstep(0.4, 0.0, t);
  if (there && t > 0.6) d += toBank(from + way, way * out_) * smoothstep(0.6, 1.0, t);
  return d;
}
vec4 on(vec2 p) { return uView * vec4(p, texture(uGround, (p - uGrid.xy) / uGrid.zw).r * uLift + 0.012 + over, 1.0); }
// Whether what lies about there, two rooms wide, is outside the picture.
bool beside(vec4 a) { vec2 far = abs(a.w) + 2.0 * uSee / uHalf; return a.w <= 0.0 ? false : abs(a.x) > far.x || abs(a.y) > far.y; }
// Across a line that goes that way over the ground, on the screen.
vec2 across(vec2 p, vec2 way, vec4 a) {
  vec4 b = on(p + way * 0.03);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uHalf;
  d = dot(d, d) > 1e-12 ? normalize(d) : vec2(1.0, 0.0);
  return vec2(-d.y, d.x);
}
`;
/**
 * A line is a stroke of a pen that leans on what stands there: a dark core that never breaks, a pale edge on the side the light comes from and a soft
 * shade on the other. On pale ground one sees the core, on dark ground the pale edge: it is the same line in every land, at every hour and under snow.
 */
const LINE_VS = /* glsl */ `${COMMON}
layout(location = 0) in vec2 aOn; // how far along, which side
layout(location = 1) in vec4 aE;
layout(location = 2) in vec4 aF;
layout(location = 3) in vec4 aEnd; // endsOf, handOf
uniform float uPlan, uPass;
uniform vec2 uPlaces; // how much is seen of what lies under the sky, and in the rock
${HOMES_GLSL}
out vec4 vL; // along and across, how long it is, CSS px; CSS px a room
out vec4 vHand; // the stroke swells and thins (-1.6..1.6); how near the player; 1: in the rock; a number of its own
${NOISE_GLSL}
flat out vec4 vE; // what (and WOODED), how much, 1: a house's, 2: a seam over its roof, 1: there is a room on both sides
flat out vec3 vEnds; // 1: it stops there alone, where it begins and where it ends; DRESS
// Where a corner of the squares really lies: all lines that meet there lean alike.
vec2 leans(vec2 c) { return (hash2(c + 17.0) - 0.5) * 0.050; }
void main() {
  float k = aF.y * (aE.w > 6.5 && aE.w < 7.5 ? uPlan : aF.z == 1.0 ? uPlaces.y : uPlaces.x);
  vec2 way = aE.z > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
  // (Whoever has been in one of the two rooms knows it.)
  vec2 mid = aE.xy + way * 0.5, side = way.yx * 0.5;
  // (What of its block lies beside the picture is dropped before anything is reckoned.)
  vec4 at = on(mid);
  if (k < 0.02 || beside(at)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int hand = int(aEnd.w + 0.5), told = hand / ${HAND.SIDES};
  float there = unseen(mid + side), here = unseen(mid - side), is = aE.w, two = aF.y;
  k *= 1.0 - smoothstep(0.1, 0.5, min(there, here));
  // (Who has been in one of them alone sees its own side of it, as a line at the rim of what is known.)
  if (told >= ${TWO} && max(there, here) > 0.5) {
    int one = here < there ? told % ${SIDES} : (told % ${TWO}) / ${SIDES};
    if (one == 0) k = 0.0;
    is = float(one) + (one == ${LINE.SHUT} ? fract(aE.w) : 0.0);
    if (aF.w < 0.5) two = 0.55, k = min(k, 0.55);
  }
  float rise = riseOf(aF.w, mid, side);
  k *= toldOf(aF.w, rise, is < 2.0);
  if (k < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  over = rise * ${WALL_TOP.toFixed(3)};
  vEnds = vec3((hand & ${HAND.ALONE}) != 0 ? 1.0 : 0.0, (hand & ${HAND.ALONE * 2}) != 0 ? 1.0 : 0.0, float((hand / ${HAND.DRESS}) % 4));
  // (Where lines meet one goes round the corner, by half its width; one that stops alone has its end's round beyond it.)
  float px0 = uSee / at.w, half_ = clamp(px0 * 0.0165, 0.8, 1.7) / px0;
  float along = mix(-half_ * (vEnds.x > 0.5 ? 2.4 : aEnd.x), 1.0 + half_ * (vEnds.y > 0.5 ? 2.4 : aEnd.y), aOn.x);
  vec2 p = aE.xy + way * along;
  float free = (hand & 3) != 0 && is < 2.0 ? 1.0 : 0.0, on_ = clamp(along, 0.0, 1.0);
  vec2 lean = mix((hand & 1) != 0 ? leans(aE.xy) : vec2(0.0), (hand & 2) != 0 ? leans(aE.xy + way) : vec2(0.0), on_);
  // (It bends a little on its way, and is where it should be at both its ends.)
  vec2 bank = aF.w < 0.5 ? alongBank(aE.xy, way, on_) : vec2(0.0);
  if (bank != vec2(0.0)) p += bank;
  else p += way.yx * free * sin(on_ * 3.1416) * ((noise(aE.xy * 2.7 + way * 3.0 + on_ * 2.3) - 0.5) * 0.085);
  p += lean;
  vec4 a = on(p);
  float px = uSee / a.w;
  // (The cores are narrower than what they lie in.)
  // (On its lit side there is but the pale edge, and little shade.)
  float wide = uPass < 0.5 ? clamp(px * 0.095, 3.0, 8.5) * (is < 1.7 && aOn.y > 0.0 ? 0.64 : 1.0) : is < 1.7 ? clamp(px * 0.0165, 0.8, 1.7) * 1.9 + 1.0 : clamp(px * 0.047, 1.8, 4.2) + 1.2;
  a.xy += across(p, way, a) * aOn.y * wide / uHalf * a.w;
  vL = vec4(along * px, aOn.y * wide, px, px);
  vE = vec4(is, k, step(0.5, aF.w) + (abs(aF.w - ${HOME.WITHIN}.0) < 0.5 ? 1.0 - smoothstep(0.2, 0.6, rise) : 0.0), two);
  vHand = vec4(sin(p.x * 5.1 + p.y * 3.7) + 0.6 * sin(p.x * 13.0 - p.y * 11.0 + 1.7), nearYou(mid), aF.z == 1.0 ? 1.0 : 0.0, dot(aE.xyz, vec3(7.13, 3.71, 5.3)));
  a.z -= 0.0012 * a.w;
  gl_Position = a;
}`;
const LINE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vL;
in vec4 vHand;
flat in vec4 vE;
flat in vec3 vEnds;
uniform float uPass, uSeen, uNight;
uniform float uBare; // no snow lies: a wood's ground is dark
out vec4 o;
float in_(float d) { return clamp(0.5 - d * 1.6, 0.0, 1.0); }
const vec3 DARK = vec3(0.090, 0.056, 0.036);
void main() {
  float px = vL.w, t = vL.x / vL.z;
  // Which side the light comes from: north and west.
  float s = vL.y, past = max(max(-vL.x, vL.x - vL.z), 0.0);
  int what = int(vE.x + 0.5);
  bool rim = vE.w < 0.7, home = vE.z > 0.5; // (no room is there; a house's)
  // Where a line stops alone the pen has rested: a round end, a little heavier.
  float left = vEnds.x > 0.5 ? vL.x : 1e3, right = vEnds.y > 0.5 ? vL.z - vL.x : 1e3, rest = exp(-max(min(left, right), 0.0) * 0.28);
  float x = min(left, right) < 1e2 ? length(vec2(past, s)) : abs(s);
  // Half as wide as a closed line's core is.
  float thin = clamp(px * 0.0165, 0.8, 1.7) * (rim ? 0.72 : 1.0) * (home ? 1.12 : 1.0 + 0.17 * vHand.x + 0.42 * rest), w = thin;
  // Where the ground is dark, at night and in a wood, it is the pale edge that one sees.
  float dark = max(smoothstep(0.45, 0.55, uNight), fract(vE.x) > 0.1 ? uBare : 0.0);
  // (At night less of it than of a town's lamps, and farther off a little less still.)
  // It belongs to the land: dry turf along a field, moss and bark in a wood, a lip of stone in rock, reeds by water, a house's timber; with a cap of snow on it in winter. By
  // night the moon is on it, and the player's lamp near by. (The core is the same everywhere: it alone says that one cannot go there.)
  float land = vEnds.z;
  vec3 pale = home ? vec3(0.820, 0.700, 0.500) : land < 0.5 ? vec3(0.830, 0.775, 0.590) : land < 1.5 ? vec3(0.600, 0.640, 0.455) : land < 2.5 ? vec3(0.850, 0.825, 0.765) : vec3(0.690, 0.725, 0.600);
  pale = mix(vec3(0.930, 0.955, 1.0), pale, uBare);
  pale = mix(pale, mix(mix(vec3(0.395, 0.450, 0.540), vec3(0.500, 0.500, 0.490), home ? 1.0 : 0.0) * mix(0.86, 1.0, vHand.y), vec3(0.690, 0.585, 0.415), smoothstep(0.74, 1.0, vHand.y)), uNight);
  if (what == ${LINE.WALL}) {
    // (A wall cut through: pale stone between two dark edges.)
    w = clamp(px * 0.045, 1.4, 4.2);
    float k = vE.y * uSeen * smoothstep(7.0, 15.0, px) * in_(abs(s) - w - (uPass < 0.5 ? clamp(px * 0.022, 0.8, 2.0) : 0.0));
    o = vec4((uPass < 0.5 ? DARK : mix(vec3(0.70, 0.65, 0.56), vec3(0.44, 0.48, 0.56), uNight)) * k, k);
    return;
  }
  float seam = max(0.0, vE.z - 1.0); // (thin, and without edges)
  float k = vE.y * max(uSeen, 0.92 * min(1.0, vE.z)) * smoothstep(10.0, 16.0, px);
  // The middle of the edge, where one passes: how far from it, and how far beyond its end (a door is as wide everywhere).
  float u = (t - 0.5) * vL.z, at = abs(u) - 0.215 * vL.z;
  bool door = what == ${LINE.DOOR} || what == ${LINE.HIDDEN}, sill = what == ${LINE.STEP};
  float high = clamp(px * 0.047, 1.8, 4.2);
  vec4 c = vec4(0.0);
  if (uPass < 0.5) {
    // What the line lies in: light on the one side, shade on the other.
    float bar = door ? in_(at) : 0.0;
    w = mix(w, high, bar);
    float lit = in_(x - w - clamp(px * 0.0185, 0.8, 1.55) * mix(0.72, 1.12, dark)) * smoothstep(-0.8, 0.5, s) * mix(0.70, 0.98, dark);
    float other = in_(x - w - 0.7) * mix(0.30, 0.42, dark);
    float reach = clamp(px * 0.055, 1.6, 4.8) * mix(1.0, 0.45, smoothstep(-0.6, 0.6, s)), shade = exp(-max(x - w, 0.0) / reach * 2.1) * mix(0.34, 1.0, smoothstep(0.6, -0.6, s)) * mix(0.50, 0.62, dark) * in_(x - w - reach - 1.0);
    if (vEnds.z > 0.5 && px > 44.0 && uSeen > 0.9) {
      // The land comes up to it: thorns and twigs in a wood, chips and cracks in rock, reeds by water.
      float each = vEnds.z < 1.5 ? 6.5 : vEnds.z < 2.5 ? 5.0 : 8.0, q = vL.x / px * 88.0 / each, i = floor(q), h = fract(sin(i * 12.99 + vHand.w) * 43758.5), g = fract(h * 17.3), f = (fract(q) - 0.5) * each * px / 88.0;
      float side_ = vEnds.z > 1.5 ? -1.0 : g < 0.42 ? 1.0 : -1.0, out_ = s * side_ - w, long_ = (vEnds.z > 1.5 ? 4.6 : 4.0) * (0.35 + 0.65 * h) * px / 88.0 * (side_ > 0.0 ? 0.70 : 1.0);
      float twig = in_(abs(f - (g - 0.5) * 1.6 - out_ * (h - 0.5) * 1.5) - 0.62 * (1.0 - out_ / long_)) * step(-0.5, out_) * step(out_, long_) * step(0.22, g) * smoothstep(44.0, 66.0, px);
      shade = max(shade, twig * 0.78);
    }
    vec3 dim = mix(DARK * 0.8, vec3(0.015, 0.018, 0.028), max(dark * 0.5, uNight));
    c = vec4(dim * shade, shade);
    c = vec4(pale * other, other) + c * (1.0 - other);
    c = vec4(pale * lit, lit) + c * (1.0 - lit);
    c *= 1.0 - seam;
    if (sill) c *= in_(-at);
    if (vHand.z > 0.5 && door) c *= in_(at - 2.0);
  } else {
    float line = in_(x - w * (1.0 - 0.45 * seam));
    // (In the rock its wall is there to be seen: the door alone.)
    if (sill) line *= in_(-at);
    if (vHand.z > 0.5 && door) line = 0.0;
    vec3 ink = mix(DARK, vec3(0.022, 0.022, 0.030), uNight);
    c = vec4(ink, 1.0) * line * 0.95;
    if (door) {
      // A leaf of old oak in a dark frame, two iron bands across it, the light along its upper side; a hidden one has neither, and is violet.
      bool secret = what == ${LINE.HIDDEN};
      float edge = clamp(px * 0.013, 0.7, 1.15), frame = in_(max(abs(s) - high, at)), leaf = in_(max(abs(s) - high + edge, at + edge * 1.2)), v = s / high;
      vec3 is = secret ? vec3(0.600, 0.400, 0.940) : vec3(0.735, 0.355, 0.105);
      is *= 0.90 + 0.20 * v + 0.07 * sin(u * 1.7 + vHand.w) * step(40.0, px);
      is = mix(is, secret ? vec3(0.860, 0.740, 1.0) : vec3(0.985, 0.700, 0.340), in_(abs(s - high + edge + 0.55) - 0.45) * 0.80);
      if (!secret && px > 40.0) {
        float band = in_(abs(abs(u) - 0.125 * vL.z) - clamp(px * 0.009, 0.5, 0.9));
        is = mix(is, vec3(0.200, 0.120, 0.075), band * 0.80);
        is = mix(is, vec3(1.0, 0.86, 0.50), in_(length(vec2(u - 0.045 * vL.z, s + 0.10 * high)) - clamp(px * 0.011, 0.5, 1.0)) * 0.9);
      }
      is *= mix(1.0, secret ? 0.88 : 0.76, uNight);
      c = vec4(mix(secret ? vec3(0.130, 0.055, 0.235) : ink, is, leaf), 1.0) * frame + c * (1.0 - frame);
    } else if (sill) {
      // Nothing shuts it: the line stops at a post on either side, and between them the stone is worn.
      float post = in_(max(abs(s) - high * 0.80, abs(at) - high * 0.62)), stone = in_(max(abs(s) - high * 0.50, at + 1.0)) * 0.86;
      vec3 worn = mix(vec3(0.930, 0.860, 0.690), vec3(0.600, 0.570, 0.500), uNight) * (0.88 + 0.16 * s / high + 0.10 * sin(u * 0.9 + vHand.w));
      c = vec4(worn, 1.0) * stone + c * (1.0 - stone);
      c = vec4(ink, 1.0) * post + c * (1.0 - post);
    }
  }
  o = c * k;
}`;
/** An arrow on the ground, over the edge. */
const ARROW_VS = /* glsl */ `${COMMON}
layout(location = 0) in vec2 aOn;
layout(location = 1) in vec4 aE;
layout(location = 2) in vec4 aF;
layout(location = 3) in vec2 aGoal; // of a way elsewhere
uniform vec2 uPlaces;
out vec2 vAt;
flat out vec4 vE;
void main() {
  float k = aF.z == 1.0 ? uPlaces.y : uPlaces.x;
  vec2 way = aE.z > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0), go = way.yx * aF.x, mid = aE.xy + way * 0.5;
  // (Told by the room that one leaves.)
  k *= 1.0 - smoothstep(0.1, 0.5, unseen(mid - go * 0.5));
  if (k < 0.02 || ownRoom(mid - go * 0.5)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 at = on(mid);
  if (beside(at)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float px = uSee / at.w, size = clamp(9.0 / px, 0.160, 0.31), form = 0.0;
  // (One that comes into the player's own room stands before it: within are the arrows round their token.)
  vec2 p = mid + alongBank(aE.xy, way, 0.5) + go * (ownRoom(mid + go * 0.5) ? -0.085 : 0.055);
  if (aE.w > 8.5) {
    // A way to another room than the one beside: a drop whose point says where its goal lies, or, where that cannot be said (it is on another
    // layer, or nobody has seen it), out over the side that one leaves by.
    vec2 from = mid - go * 0.5;
    bool goal = aGoal.x < 9e5 && unseen(aGoal) < 0.3;
    size *= 0.66, k *= smoothstep(26.0, 36.0, px) * mix(0.60, 1.0, nearYou(mid));
    p = mid - go * 0.20;
    if (goal) go = normalize(aGoal - from), way = vec2(go.y, -go.x);
    form = 1.0;
  }
  vAt = aOn;
  p += (go * aOn.y + way * aOn.x) * size;
  vec4 a = on(p);
  vE = vec4(k * smoothstep(10.0, 16.0, px), aF.w, form, aF.z);
  a.z -= 0.0016 * a.w;
  gl_Position = a;
}`;
const ARROW_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vE;
uniform float uSeen, uDpr, uNight, uBare;
out vec4 o;
void main() {
  vec2 p = vec2(abs(vAt.x), vAt.y);
  // A triangle, its foot a little hollow.
  float d = max(dot(vec2(p.x, p.y - 0.56), normalize(vec2(0.98, 0.54))), -0.42 - p.y + 0.12 * max(0.0, 0.5 - p.x));
  // (A round with an eye in it, drawn out to a point.)
  if (vE.z > 0.5) d = max(min(length(p + vec2(0.0, 0.22)) - 0.36, max(dot(vec2(p.x, p.y - 0.74), normalize(vec2(0.96, 0.40))), -0.22 - p.y)), 0.13 - length(p + vec2(0.0, 0.22)));
  float dot_ = max(length(vec2(dFdx(vAt.x), dFdy(vAt.x))), length(vec2(dFdx(vAt.y), dFdy(vAt.y))));
  float fill = clamp(0.5 - d / dot_, 0.0, 1.0), all = clamp(0.5 - (d - 1.5 * uDpr * dot_) / dot_, 0.0, 1.0);
  float k = all * vE.x * uSeen;
  // Bone with an umber edge; on snow the other way about.
  bool snow = uBare < 0.5 && uNight < 0.5 && vE.w != 1.0;
  vec3 dark = vec3(0.100, 0.062, 0.040), bone = vec3(0.975, 0.925, 0.790) * mix(1.0, 0.86, uNight), violet = snow ? vec3(0.42, 0.22, 0.72) : vec3(0.78, 0.60, 1.0);
  o = vec4(mix(snow ? vec3(0.96, 0.95, 0.92) : dark, vE.y > 0.5 ? violet : snow ? dark : bone, fill) * k, k);
}`;
/**
 * The roads: a sheet over each room that has one, and each dot asks how far it is from the road's own curve (roads.ts). Over the trodden ground that is painted
 * with the land (dusk/paint.ts), which has the light and the shadows, lies here what makes a road found at once. A great road is broad, with old paving
 * that shows in its earth and stones set along it; a cart road has two ruts and grass between them; a trail is one narrow line that feet have made. All are worn a little down into the land:
 * the bank towards the light lies in shade, the one over against it is lit. A program of its own: the ground's is large enough, neither snow nor
 * light has to be kept off it, and only rooms with a road cost anything.
 */
const ROAD_VS = /* glsl */ `${COMMON}
layout(location = 0) in vec2 aOn;
layout(location = 1) in vec4 aE; // the room's corner
uniform vec2 uPlaces;
out vec2 vP;
out float vPx; // CSS px a room
flat out ivec2 vC;
// (The road is one for all of the room: reckoned here, for its corners, and not for every dot.)
flat out vec4 vA, vB, vW, vMid;
uniform sampler2D uSides;
${NOISE_GLSL}
float seg(vec2 p, vec2 a, vec2 b) { return 0.0; }
float smin(float a, float b, float k) { return 0.0; }
${ROADS_GLSL}
flat out float vFair; // 1: a path of the Elves
void main() {
  vFair = aE.w;
  if (uPlaces.x < 0.02 || unseen(aE.xy + 0.5) > 0.4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vP = aE.xy + vec2(aOn.x, aOn.y * 0.5 + 0.5) - uGrid.xy;
  vC = ivec2(aE.xy - uGrid.xy + 0.5);
  vec4 a = on(vP + uGrid.xy);
  vPx = uSee / a.w;
  Road r = roadOf(vC, sidesAt(vC), vec2(0.5) + (hash2(vec2(vC)) - 0.5) * 0.22);
  vA = r.a; vB = r.b; vW = r.w; vMid = r.mid;
  a.z -= 0.0008 * a.w;
  gl_Position = a;
}`;
const ROAD_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
in float vPx;
flat in ivec2 vC;
flat in vec4 vA, vB, vW, vMid;
uniform float uFine; // the graphics level: Low has no old paving, Low and Medium no stones along it
flat in float vFair;
uniform vec4 uGrid;
uniform float uSeen;
uniform vec2 uPlaces;
uniform vec3 uTone;
uniform sampler2D uNoise, uSides, uCells;
uniform highp sampler2DArray uStuff;
uniform vec3 uRain; // how wet it is, how much snow lies, how late it is
out vec4 o;
${NOISE_GLSL}
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
${ROADS_GLSL}
// How much of the land about it is mountain (pale rock, where a pale road is not seen), and how much is water, where it is a ford.
vec2 about(vec2 at) {
  vec2 q = at - 0.5, f = fract(q);
  ivec2 i = ivec2(floor(q));
  vec4 w = vec4(0.0), r = vec4(0.0);
  for (int j = 0; j < 4; j++) {
    ivec4 k = ivec4(texelFetch(uCells, clamp(i + ivec2(j & 1, j >> 1), ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5);
    vec4 is = vec4(equal(ivec4(j), ivec4(0, 1, 2, 3)));
    if (k.r >= 7 && k.r <= 10) { if ((k.a >> 4 & 7) != 1) r += is; }
    else if (k.b < 2 && (k.g & 7) == 4) w += is;
  }
  return vec2(mix(mix(w.x, w.y, f.x), mix(w.z, w.w, f.x), f.y), mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y));
}
vec2 lots(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
const vec2 LIT = vec2(-0.80, 0.60); // where the light comes from, over the ground and on the screen
void main() {
  vec2 p = vP + uGrid.xy;
  // (As the paint is warped.)
  vec2 u = vP + (vec2(noise(p * 3.1), noise(p * 3.1 + 5.0)) - 0.5) * 0.10;
  ivec2 ci = ivec2(floor(u));
  ivec4 s = sidesAt(ci);
  if (((s.r | s.g | s.b | s.a) & 32) == 0) discard;
  // (Bent over the room's edge it is the road of the one beside.)
  Road of_ = Road(vA, vB, vW, vMid);
  if (ci != vC) of_ = roadOf(ci, s, vec2(0.5) + (hash2(vec2(ci)) - 0.5) * 0.22);
  vec3 r_ = offRoad(u - vec2(ci), s, of_);
  vec2 r = r_.xy;
  if (r_.z < 0.01) discard;
  vec2 out_ = vec2(dFdx(r.x), dFdy(r.x));
  if (r.x > r.y * 1.25 + 0.13 + 4.0 / vPx) discard;
  vec4 a = texture(uNoise, p * 0.31), b = texture(uNoise, p * 1.07 + 0.3), c = texture(uNoise, p * 2.3);
  float close = smoothstep(26.0, 60.0, vPx), least = 1.6 / vPx;
  // What it is: 1 a great road, 1 a cart road or greater; else a trail.
  float great = smoothstep(${((HALF[0] + HALF[1]) / 2 - 0.012).toFixed(3)}, ${((HALF[0] + HALF[1]) / 2 + 0.012).toFixed(3)}, r.y), cart = smoothstep(${((HALF[1] + HALF[2]) / 2 - 0.012).toFixed(3)}, ${((HALF[1] + HALF[2]) / 2 + 0.012).toFixed(3)}, r.y) * (1.0 - vFair);
  vec2 by = about(vP);
  float rocky = by.x, ford = smoothstep(0.35, 0.65, by.y);
  // It swells and narrows as it goes.
  float half_ = max(r.y * (1.0 + ((a.r - 0.5) * 1.1 + (a.a - 0.5) * 0.45) * (1.0 - 0.75 * vFair)), least);
  vec4 m = texture(uStuff, vec3(p * ${(1 / TILE[STUFF.EARTH]![0]).toFixed(3)}, ${STUFF.EARTH}.0));
  float edge = r.x - half_ + ((b.b - 0.5) * 0.085 + (a.g - 0.5) * 0.06) * min(1.0, r.y * 10.0) * (1.0 - 0.70 * vFair);
  // Its sides are lost in the grass, tuft by tuft: these lean in over it and stand alone in it, and gravel lies out between them.
  float tuft = 0.5;
  if (close > 0.0 && abs(edge) < 0.11) tuft = mix(0.5, texture(uStuff, vec3(p * ${(1 / TILE[STUFF.GRASS]![0]).toFixed(3)}, ${STUFF.GRASS}.0)).b * 0.72 + c.b * 0.28, close);
  float soft = max(mix(0.020, 0.040, cart), 0.75 / vPx), body = 1.0 - smoothstep(-soft, soft, edge + (tuft - 0.5) * mix(0.085, 0.13, cart));
  float turned = dot(out_, LIT) / max(length(out_), 1e-6);
  // Trodden earth: warm and dark at the sides, pale where most have gone.
  float trodden = smoothstep(half_ * 1.10, half_ * 0.55, r.x);
  vec3 sand = mix(vec3(0.520, 0.395, 0.262), vec3(0.900, 0.782, 0.590), clamp(0.10 + 0.80 * trodden + (b.b - 0.5) * 0.75 + (a.g - 0.5) * 0.5, 0.0, 1.0));
  sand *= 1.0 + close * ((m.b - 0.5) * 0.44 + (c.a - 0.5) * 0.20 + dot(m.rg - 0.5, LIT) * -0.45);
  // Gravel, light and dark.
  sand = mix(sand, mix(vec3(0.50, 0.46, 0.40), vec3(0.95, 0.89, 0.77), c.r), 0.60 * close * step(0.90, m.a) * smoothstep(0.35, 0.60, b.g));
  // Two ruts, worn down into it: each has a side in shade and one in the light; between them grass has come up.
  float at = r.y * 0.50 + (b.a - 0.5) * 0.026, in_ = r.x - at, deep_ = (1.0 - vFair) * cart * close * smoothstep(0.28, 0.46, a.b * 0.5 + b.r * 0.5);
  float rut = (1.0 - smoothstep(0.010, 0.030, abs(in_))) * deep_;
  sand *= 1.0 - 0.30 * rut * (1.0 - 0.35 * great) + 0.14 * deep_ * (1.0 - smoothstep(0.006, 0.020, abs(in_ + (turned > 0.0 ? 0.034 : -0.034))));
  float grown = smoothstep(0.40, 0.56, c.r * 0.40 + b.a * 0.60) * (1.0 - smoothstep(0.012, 0.040, r.x)) * cart * (1.0 - 0.75 * great) * close * 0.80;
  // (A trail has tufts in it here and there, and is never lost for them.)
  grown = max(grown, smoothstep(0.62, 0.72, c.r * 0.5 + a.g * 0.5) * smoothstep(0.2, 0.9, r.x / half_) * (1.0 - cart) * close * 0.6);
  // Old paving comes up through a great road's earth.
  float laid = uFine > 0.5 ? great * smoothstep(48.0, 84.0, vPx) : 0.0; // (From farther off its stones would be sand.)
  if (laid > 0.0) {
    vec4 stone = texture(uStuff, vec3(p * ${(1.25 / TILE[STUFF.COBBLE]![0]).toFixed(3)}, ${STUFF.COBBLE}.0));
    float paved = smoothstep(0.66, 0.80, a.b * 0.80 + b.b * 0.20 + stone.b * 0.24 - 0.16 * smoothstep(0.55, 1.0, r.x / half_)) * laid;
    sand = mix(sand, mix(vec3(0.60, 0.52, 0.41), vec3(0.84, 0.75, 0.61), stone.a) * (0.50 + 0.62 * stone.b) * (1.0 - 0.8 * dot(stone.rg - 0.5, LIT)), paved * 0.80);
  }
  if (vFair > 0.5) {
    // Pale slabs that the Elves have laid close, a thin band of darker stone along each side, moss where they meet the grass. It is swept, not worn.
    vec4 slab = texture(uStuff, vec3(p * ${(1.5 / TILE[STUFF.FLAG]![0]).toFixed(3)}, ${STUFF.FLAG}.0));
    float band = (1.0 - smoothstep(0.004, 0.011 + 0.6 / vPx, abs(r.x - half_ * 0.70))) * smoothstep(40.0, 70.0, vPx);
    sand = mix(vec3(0.700, 0.640, 0.520), vec3(0.900, 0.840, 0.710), slab.a * 0.6 + 0.4 * b.b) * mix(0.90, 0.56 + 0.62 * slab.b, close) * (1.0 - 0.5 * dot(slab.rg - 0.5, LIT) * close);
    sand = mix(sand, vec3(0.37, 0.47, 0.44), 0.72 * band);
    sand = mix(sand, vec3(0.30, 0.36, 0.16), 0.75 * close * smoothstep(0.50, 0.62, c.b * 0.5 + a.g * 0.3 + 0.24 * smoothstep(0.62, 1.0, r.x / half_)));
    grown = 0.0;
  }
  // Worn a little down into the land: the bank towards the light lies in shade, over the edge of the road.
  float bank = (1.0 - smoothstep(0.0, mix(0.045, 0.070, cart) + 1.2 / vPx, -edge)) * body;
  sand *= 1.0 + bank * close * (turned > 0.0 ? -0.34 * turned : -0.10 * turned);
  // In rock it is worn pale, on snow trodden dark.
  sand *= mix(vec3(1.0), vec3(0.98, 1.00, 1.04), rocky * (1.0 - uRain.y));
  if (uRain.y > 0.0) {
    // Earth where the wheels and feet go, hard grey snow between and toward its sides.
    float packed_ = smoothstep(0.40, 0.62, a.b * 0.35 + b.a * 0.45 + c.b * 0.20 + 0.20 * smoothstep(0.35, 1.0, r.x / half_) - 0.10 - 0.25 * rut);
    sand = mix(sand, mix(sand * vec3(0.62, 0.55, 0.50), vec3(0.62, 0.66, 0.73) * (0.86 + 0.28 * c.a), 0.62 * packed_), uRain.y * (1.0 - 0.5 * uRain.z));
  }
  // Rain: the earth drinks it, and it stands in the ruts, longwise, and where the road is low.
  float pool = 0.0;
  if (uRain.x > 0.02) {
    sand *= mix(vec3(1.0), vec3(0.54, 0.54, 0.56), uRain.x);
    vec4 low = textureLod(uNoise, p * 0.8 + 0.7, 3.2);
    pool = max(smoothstep(0.605, 0.622, low.b * 0.72 + low.a * 0.28 - 0.12 * smoothstep(0.45, 1.0, r.x / half_)), smoothstep(0.35, 0.75, rut) * smoothstep(0.42, 0.52, low.b)) * uRain.x * body * close;
    vec3 sky = mix(vec3(0.34, 0.42, 0.49), vec3(0.62, 0.70, 0.76), smoothstep(0.35, 0.75, textureLod(uNoise, p * 0.23 + 0.2, 2.0).b));
    sand = mix(sand, sky, 0.80 * pool);
  }
  // Stones along it, thrown to the side: more by a great road, few by a trail.
  float stones = 0.0;
  if (uFine > 1.5 && vPx > 40.0 && vFair < 0.5 && abs(edge - 0.020) < 0.085) {
    const float N = 11.0;
    vec2 q = p * N, i = floor(q), l = lots(i), e = q - i - 0.5 - (l - 0.5) * 0.36;
    float big = 0.13 + 0.22 * fract(l.x * 9.1 + l.y * 5.7), d = length(e * vec2(1.0, 1.25)) + (c.b - 0.5) * 0.16;
    stones = step(fract(l.x * 5.3 + l.y * 11.7), mix(0.16, 0.28, cart) + 0.12 * rocky) * (1.0 - smoothstep(big - 1.4 * N / (vPx * 1.5), big, d)) * smoothstep(40.0, 58.0, vPx) * smoothstep(0.080, 0.045, abs(edge - 0.020));
    sand = mix(sand, mix(vec3(0.44, 0.415, 0.38), vec3(0.72, 0.69, 0.63), l.y) * (0.80 + 0.46 * dot(e / big, LIT)) * mix(1.0, 0.7, uRain.x), stones);
  }
  // Out of the light a little shade under the bank's grass, and short dry grass all along, darker than the land: what tells it from pale ground. No line: a wash that ends anywhere.
  float past_ = max(edge, 0.0), wide = max(mix(0.075, 0.115, cart) * (0.45 + 0.9 * a.g), 3.0 / vPx);
  float verge = smoothstep(-soft, soft, edge) * (1.0 - smoothstep(0.0, wide, past_)) * mix(mix(0.40, 0.32, cart) + 0.26 * max(turned, 0.0), 0.62, rocky) * (0.55 + 0.9 * tuft) * (1.0 - 0.45 * uRain.y);
  // (Through a ford it is gravel under the water.)
  float k = body * (1.0 - grown) * mix(0.88, 0.95, max(rocky, pool)) * (1.0 - 0.55 * ford), v = verge * (1.0 - ford);
  k = max(k, stones) * r_.z, v *= (1.0 - k) * r_.z;
  float all = (k + v) * uSeen * uPlaces.x;
  if (all < 0.004) discard;
  o = vec4((sand * uTone * k + mix(vec3(0.120, 0.098, 0.045), vec3(0.42, 0.47, 0.56), uRain.y) * uTone * v) * uSeen * uPlaces.x, all);
}`;

const withEnds = (lines: Float32Array, ends: Float32Array, hand: Float32Array, sides: Uint8Array): Float32Array => {
  const n = EACH + 4, out = new Float32Array((lines.length / EACH) * n);
  for (let i = 0; i * EACH < lines.length; i++) out.set(lines.subarray(i * EACH, (i + 1) * EACH), i * n), out.set(ends.subarray(i * 3, i * 3 + 3), i * n + EACH), (out[i * n + EACH + 3] = hand[i]! + HAND.SIDES * sides[i]!);
  return out;
};
const withGoals = (arrows: Float32Array, goals: Float32Array): Float32Array => {
  const n = EACH + 2, out = new Float32Array((arrows.length / EACH) * n);
  for (let i = 0; i * EACH < arrows.length; i++) out.set(arrows.subarray(i * EACH, (i + 1) * EACH), i * n), out.set(goals.subarray(i * 2, i * 2 + 2), i * n + EACH);
  return out;
};

/** One list for all of them. */
const given = (l: readonly Mesh[], data: Float32Array): void => l.forEach((m, i) => (i ? m.like(l[0]!) : m.give(data)));

export class Ink {
  private readonly line: Program;
  private readonly arrow: Program;
  private readonly road: Program;
  private readonly sign: Program;
  private readonly lines: readonly Mesh[];
  private readonly arrows: Mesh;
  private readonly roads: readonly Mesh[];
  private readonly signs: Mesh;
  private edges: Edges | null = null;
  private of: World | null = null;
  private layer = 0;
  /** By layer, of that world. */
  private had = new Map<number, Edges>();
  /** The houses of the world that `make` was given. */
  private homes: Homes | undefined;
  constructor(private readonly gl: GL) {
    this.line = new Program(gl, 'ink', LINE_VS, LINE_FS);
    this.arrow = new Program(gl, 'ink, arrows', ARROW_VS, ARROW_FS);
    this.road = new Program(gl, 'ink, roads', ROAD_VS, ROAD_FS);
    this.sign = signProgram(gl, COMMON);
    this.signs = signSheet(gl);
    const sheet = (n: number, m: number, at: (i: number, j: number) => number[], more: Layout = []): Mesh => {
      const data: number[] = [], index: number[] = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) data.push(...at(i / n, (j / m) * 2 - 1));
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; index.push(a, a + 1, a + m + 2, a, a + m + 2, a + m + 1); }
      return new Mesh(gl, [[0, 2]], Float32Array.from(data), Uint16Array.from(index), [[1, 4], [2, 4], ...more]);
    };
    this.lines = [4, 2].map((n) => sheet(n, 1, (i, j) => [i, j], [[3, 4]]));
    this.arrows = sheet(6, 6, (i, j) => [(i * 2 - 1) * 0.75, j * 0.85], [[3, 2]]);
    this.roads = [4, 2, 1].map((n) => sheet(n, n, (i, j) => [i, j]));
  }
  /** The ground's edges are gathered while the land is made: some 60 ms, too long for a picture. */
  *make(o: World, homes?: Homes): Slow {
    this.homes = homes;
    const e = yield* edgesSlowly(o, 0, homes);
    yield;
    const ends = endsOf(o, e);
    yield;
    const hand = handOf(o, e.lines);
    yield;
    e.whole = withEnds(e.lines, ends, hand, e.sides);
    this.made = { of: o, had: new Map([[0, e]]) };
    yield;
  }
  private made: { of: World; had: Map<number, Edges> } | null = null;
  /** The ground's edges, as gathered. */
  edgesFor(o: World): Edges {
    return (this.made?.of === o ? this.made.had.get(0) : undefined) ?? edgesOf(o, 0, this.homes);
  }
  /** After all that stands on the land, with its depth there. `ajar`, `plan`: how far the caves are seen from outside (dusk/index.ts). `ground`: its heights; null: it is all as high as 0, and in the rock whoever looks at it (areas/moria-look.ts). Without `noise`, `sides`, `cells` and `stuff` (dusk/matter.ts) no roads. `sight`: which house is open; none: none is. */
  draw(f: Frame, ground: WebGLTexture | null, noise: WebGLTexture | null, sides: WebGLTexture | null, cells: WebGLTexture | null, ajar = 0, plan = 0, sight?: Sight, stuff: WebGLTexture | null = null, paint: WebGLTexture | null = null): void {
    const { gl } = this;
    const { cam, world: o, light } = f;
    if (cam.scale < 7) return;
    if (this.of !== o || this.layer !== f.layer) {
      if (this.of !== o) this.had = this.made?.of === o ? this.made.had : new Map();
      [this.of, this.layer] = [o, f.layer];
      const e = (this.edges = this.had.get(f.layer) ?? edgesOf(o, f.layer, this.homes));
      this.had.set(f.layer, e);
      given(this.lines, (e.whole ??= withEnds(e.lines, endsOf(o, e), handOf(o, e.lines), e.sides))), given(this.roads, e.roads), this.arrows.give(withGoals(e.arrows, e.goals)), this.signs.give(e.signs);
    }
    const e = this.edges!;
    const above = (a: number, b: number): number => Math.min(1, Math.max(0, (cam.scale - a) / (b - a)));
    // (From high up it is the land one looks at: all marks are quieter there, those under the trees too, and none is gone.)
    const shows = 0.62 + 0.38 * above(18, 34);
    const b = cam.bounds();
    const seen = { lines: inBox(o, e.of.lines, b), arrows: inBox(o, e.of.arrows, b), signs: inBox(o, e.of.signs, b), roads: inBox(o, e.of.roads, b) };
    const dark = !ground ? 1 : Math.max(pale(light), light.night > 0.5 ? 1 : 0);
    const ready = (p: Program): Program => setFog(p.use(), f.fog).mat4('uView', cam.matrix).tex('uGround', 0, ground ?? this.level()).set('uGrid', ...gridOf(o)).set('uLift', cam.lift).set('uSee', cam.scale * cam.distance).set('uHalf', cam.w / 2, cam.h / 2)
      .set('uPlaces', ground ? light.outside : 1, ground ? Math.max(light.cave, Math.max(ajar, plan) * light.outside) : 1).set('uPlan', plan * light.outside).set('uNight', dark).set('uDpr', cam.dpr).set('uYou', ...this.you(f))
      .tex('uCells', 4, cells ?? this.level()).tex('uPaint', 6, paint ?? this.level()).set('uBank', paint && cells && !f.layer ? 1 : 0);
    const all = (m: Mesh, l: readonly [number, number][]): void => { for (const [first, n] of l) m.draw(first, n); };
    const bare = 1 - Math.min(1, 2 * Math.max(light.snowLies, light.snow));
    // (In as many squares as the ground has there, index.ts: more are triangles of a dot or two, which cost the card as much as large ones.)
    const px = cam.scale * cam.dpr, near = px > 60 ? 0 : px > 26 ? 1 : 2;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    // What hides it is seen through, fainter; then all that lies open. The pale edges of all lines come before any line, or they would cut each other at the corners.
    for (const how of [gl.GREATER, gl.LEQUAL] as const) {
      const hidden = how === gl.GREATER;
      gl.depthFunc(how);
      if (noise && sides && cells && stuff) {
        // (In snow it is trodden dark; at night no lighter than the night asks.)
        const snowy = Math.min(1, Math.max(light.snow, light.snowLies)), late = Math.max(dark, light.night);
        const t = (0.94 - 0.08 * late) * (1 - late * (1 - NIGHT.road));
        ready(this.road).set('uFine', f.fine).set('uSeen', hidden ? 0.42 : 1).set('uTone', t * (1 - 0.10 * late), t, t * (1 + 0.20 * late)).tex('uNoise', 2, noise).tex('uSides', 3, sides).tex('uCells', 4, cells).tex('uStuff', 5, stuff, gl.TEXTURE_2D_ARRAY).set('uRain', light.wet * (1 - snowy), snowy, late);
        all(this.roads[near]!, seen.roads);
      }
      // (Signs and arrows are never gone; far out what harms is told by itself, edge-signs.ts.)
      const through = hidden ? 0.75 : 1;
      ready(this.sign).set('uBare', bare).set('uSeen', through * Math.max(0.7, shows));
      all(this.signs, seen.signs);
      ready(this.line).set('uRoofs', SEAMS).set('uBare', bare);
      if (sight) sight.set(this.line);
      else this.line.set('uOpenBox', 0, 0, 0, 0);
      // (The core never breaks: a hedge, a wall or a crown that stands on it is seen through.)
      const firm = hidden ? 0.52 + 0.16 * above(22, 34) : 1;
      for (const pass of [0, 1]) this.line.set('uPass', pass).set('uSeen', shows * (pass && hidden ? 0.86 : firm)), all(this.lines[Math.min(1, near)]!, seen.lines);
      ready(this.arrow).set('uBare', bare).set('uSeen', through * shows * above(10, 19));
      all(this.arrows, seen.arrows);
    }
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  /** The room whose ways are told by the arrows round its token: x, y, 1. */
  private you({ scene: { room }, world: { map }, layer }: Frame): [number, number, number] {
    return room !== null && room >= 0 && map.z[room] === layer ? [map.x[room]!, map.y[room]!, 1] : [0, 0, 0];
  }
  /** A ground without heights. */
  private none: WebGLTexture | null = null;
  private level(): WebGLTexture {
    const { gl } = this;
    return (this.none ??= texture(gl, { w: 1, h: 1, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array(4) }));
  }
  dispose(): void {
    if (this.none) this.gl.deleteTexture(this.none);
    for (const p of [this.line, this.arrow, this.road, this.sign]) p.dispose();
    for (const m of [...this.lines, ...this.roads, this.arrows, this.signs]) m.dispose();
  }
}
