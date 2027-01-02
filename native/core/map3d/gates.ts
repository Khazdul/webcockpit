// The gates of the places that have a map of their own (areas.ts), on the land without them: where each is drawn,
// which way it looks, how large it is, and what it is called. How they look: land/gates.ts, parchment/hands.ts. Pure.

import { DIR_COUNT, type MapData } from '../../../src/map/model';
import { AWAY } from '../../../src/map/view';
import { type Areas, partOf } from './areas';

export type Figure = 'arch' | 'timber' | 'stone' | 'dell';
/** `bare`: nothing is drawn there, but one goes in by it (Moria's western wall is smooth: areas/moria-vista.ts is what one sees). */
export type GateKind = Figure | 'bare';
export interface GateMark {
  kind: GateKind;
  /** Index in `Areas.list`, and the name that is written by it. */
  area: number;
  name: string;
  /** The rooms outside that lead in by it: a press on any of them is one on the gate. */
  rooms: readonly number[];
  /** The room it stands in. */
  room: number;
  /** Its middle, on the map. */
  x: number;
  y: number;
  /** Its front looks south, turned so far against the clock (radians). */
  turn: number;
  /** Half as wide, and as high, as this (rooms). */
  half: number;
  high: number;
}

const deg = Math.PI / 180;
/** What stands at the rooms outside, by the file's numbers; `at`: where in the room. A gate that none of these tells of has none drawn. */
const DRAWN: readonly { kind: GateKind; outside: readonly number[]; stands: number; at: readonly [number, number]; turn: number; half: number; high: number }[] = [
  // (Square to the way in: one goes east through a gate in the west, west through one in the east. They look to where one comes from.)
  { kind: 'arch', outside: [16350], stands: 16350, at: [0.44, 0.5], turn: 90 * deg, half: 0.46, high: 0.6 },
  { kind: 'bare', outside: [14967], stands: 14967, at: [0.6, 0.5], turn: -90 * deg, half: 0.42, high: 0.6 },
  { kind: 'timber', outside: [117097], stands: 117097, at: [0.8, 0.5], turn: -90 * deg, half: 0.5, high: 0.41 },
  { kind: 'stone', outside: [117063], stands: 117063, at: [0.2, 0.5], turn: 90 * deg, half: 0.5, high: 0.6 },
  { kind: 'dell', outside: [6978, 6972, 6977, 7057, 7060, 7488, 7491, 7492, 6969], stands: 6978, at: [0.5, 0.5], turn: 0, half: 0.36, high: 0.66 },
];

const MARKS = new WeakMap<Areas, readonly GateMark[]>();
/** The gates on a map: some on the land without the places, none on any other. */
export function gateMarks(map: MapData): readonly GateMark[] {
  const part = partOf(map);
  if (!part || part.area) return [];
  let all = MARKS.get(part.areas);
  if (!all) MARKS.set(part.areas, (all = marksIn(map, part.areas)));
  return all;
}
/** Those that are drawn. */
export const figuresOn = (map: MapData): readonly (GateMark & { readonly kind: Figure })[] => gateMarks(map).filter((g): g is GateMark & { readonly kind: Figure } => g.kind !== 'bare');
/** The same from what `areasOf` gives: by the rooms outside, so that a map file with other numbers has them where it can. */
export function marksIn(map: MapData, areas: Areas): GateMark[] {
  const out: GateMark[] = [];
  areas.list.forEach((a, area) => {
    const outside = [...new Set(a.gates.map((g) => g.outside))];
    const by = new Map(outside.map((r) => [map.extId[r]!, r]));
    for (const d of DRAWN) {
      const room = by.get(d.stands);
      if (room === undefined || map.z[room] !== 0) continue;
      out.push({ kind: d.kind, area, name: a.place.name, rooms: d.outside.flatMap((e) => by.get(e) ?? []), room, x: map.x[room]! + d.at[0], y: map.y[room]! + d.at[1], turn: d.turn, half: d.half, high: d.high });
    }
  });
  return out;
}

/** The gate whose room this is, or null. */
export const gateOf = (map: MapData, room: number): GateMark | null => gateMarks(map).find((g) => g.rooms.includes(room)) ?? null;

/** The sides (0 north, 1 south, 2 east, 3 west) by which one goes in from the rooms round a gate that has several: they are marked, each by itself. */
export function sidesIn(map: MapData, g: GateMark): { room: number; d: 0 | 1 | 2 | 3 }[] {
  if (g.rooms.length < 2) return [];
  const out: ReturnType<typeof sidesIn> = [];
  for (const room of g.rooms) for (const d of [0, 1, 2, 3] as const) {
    const [from, to] = [map.outStart[room * DIR_COUNT + d]!, map.outStart[room * DIR_COUNT + d + 1]!];
    if (map.outTo.subarray(from, to).some((q) => map.z[q] === AWAY)) out.push({ room, d });
  }
  return out;
}

/** Is the way up (4) or down (5) from a room the one through the gate that stands in it? Then the gate is all that shows it. */
export function byGate(map: MapData, room: number, d: 4 | 5): boolean {
  if (!gateMarks(map).some((g) => g.room === room)) return false;
  const [from, to] = [map.outStart[room * DIR_COUNT + d]!, map.outStart[room * DIR_COUNT + d + 1]!];
  return to > from && map.outTo.subarray(from, to).every((q) => map.z[q] === AWAY);
}

/** Where two gates of one place look at each other over a single square that has no room, the road goes on through it: the square, and which way (0: north and south, 2: east and west) with the rooms at its ends. */
export function throughOf(map: MapData): { x: number; y: number; d: 0 | 2; from: number; to: number }[] {
  const all = gateMarks(map);
  const out: ReturnType<typeof throughOf> = [];
  for (const a of all) for (const b of all) {
    const [dx, dy] = [map.x[b.room]! - map.x[a.room]!, map.y[b.room]! - map.y[a.room]!];
    if (a.area === b.area && ((dx === 2 && dy === 0) || (dx === 0 && dy === 2))) out.push({ x: map.x[a.room]! + dx / 2, y: map.y[a.room]! + dy / 2, d: dx ? 2 : 0, from: a.room, to: b.room });
  }
  return out;
}

/** How much larger a gate is drawn from further up, so that it is still told from what stands round it: at 34 CSS px a room and nearer as it is. */
export const gateGrown = (px: number): number => 1 + 0.55 * Math.min(1, Math.max(0, (34 - px) / 18));

/** From so many CSS px a room on they are drawn on the land. */
export const GATES_FROM = 7;

interface Sight {
  /** CSS px a room. */
  readonly scale: number;
  /** The picture's size (CSS px). */
  readonly w: number;
  readonly h: number;
  scaleAt(d: number): number;
  project(x: number, y: number, z: number): { x: number; y: number; d: number } | null;
}
export type GateFigure = (g: GateMark, cam: Sight & { readonly up: ArrayLike<number> }, ground: (x: number, y: number) => number) => Box | null;
type Box = [left: number, right: number, top: number, foot: number];
/** Where a gate is in the picture (CSS px, y down as `project` gives it), its height with it; `ground`: how high the land is there, lifted. Null: not in it. (Beside the eye `project` gives places millions of px away.) */
function boxOf(g: GateMark, cam: Sight, ground: (x: number, y: number) => number): Box | null {
  const s = gateGrown(cam.scale);
  const z = ground(g.x, g.y);
  const [foot, top] = [cam.project(g.x, g.y, z), cam.project(g.x, g.y, z + g.high * s)];
  if (!foot || !top) return null;
  // (As wide and as deep as it is, whichever way one sees it from.)
  const [c, n] = [Math.cos(g.turn) * s, Math.sin(g.turn) * s];
  const far = 1.3 * (Math.hypot(g.half, DEEP[g.kind][0]) + g.high) * s * cam.scale;
  const b: Box = [Math.min(foot.x, top.x), Math.max(foot.x, top.x), Math.min(foot.y, top.y), Math.max(foot.y, top.y)];
  for (const u of [-g.half, g.half]) for (const v of DEEP[g.kind]) for (const up of [0, g.high * s]) {
    const p = cam.project(g.x + u * c - v * n, g.y + u * n + v * c, z + up);
    if (!p || Math.abs(p.x - foot.x) > far || Math.abs(p.y - foot.y) > far) continue;
    [b[0], b[1], b[2], b[3]] = [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.y), Math.max(b[3], p.y)];
  }
  return b[1] > 0 && b[0] < cam.w && b[3] > 0 && b[2] < cam.h && b[1] > b[0] && b[3] > b[2] ? b : null;
}
/** The same, close about what is drawn, from the side one sees it: where it is pressed. */
function figureOf(g: GateMark, cam: Sight, ground: (x: number, y: number) => number): Box | null {
  if (cam.scale < GATES_FROM) return null;
  const s = gateGrown(cam.scale);
  const [c, n] = [Math.cos(g.turn) * s, Math.sin(g.turn) * s];
  // (On a slope it stands nearly as high as its higher side: land/gates.ts.)
  const here = ground(g.x, g.y);
  const z = here + 0.7 * Math.max(0, ground(g.x + 0.34 * c, g.y + 0.34 * n) - here, ground(g.x - 0.34 * c, g.y - 0.34 * n) - here);
  const [front, back] = DEEP[g.kind];
  const b: Box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const u of [-g.half, g.half]) for (const v of [front, back]) for (const up of [0, v === front ? 0.8 * g.high : g.high]) {
    const p = cam.project(g.x + u * c - v * n, g.y + u * n + v * c, z + up * s);
    if (!p) return null;
    [b[0], b[1], b[2], b[3]] = [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.y), Math.max(b[3], p.y)];
  }
  return b;
}
/** How far each goes before and behind its middle (rooms). */
const DEEP: Readonly<Record<GateKind, readonly [number, number]>> = { arch: [-0.44, 0.42], bare: [-0.1, 0.1], timber: [-0.34, 0.18], stone: [-0.33, 0.15], dell: [-0.43, 0.08] };
/** The gate whose figure is under a place in the picture, its top too; `figure`: where a look has it, if not as the land. */
export function gateUnder(map: MapData, cam: Sight & { readonly up: ArrayLike<number> }, ground: (x: number, y: number) => number, x: number, y: number, figure: GateFigure = figureOf): GateMark | null {
  return figuresOn(map).find((g) => {
    const b = figure(g, cam, ground);
    return b && x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3];
  }) ?? null;
}
/** For what lies over the picture: `over` puts the gates among what is taken, `aside` says how far off a sign of half its size `s` at (x, y) goes, so that it hides none. */
export function besideGates(map: MapData, cam: Sight, ground: (x: number, y: number) => number): { aside(x: number, y: number, s: number): readonly [number, number]; over(add: (l: number, t: number, r: number, b: number) => void): void } {
  const boxes = figuresOn(map).flatMap((g) => {
    const b = boxOf(g, cam, ground);
    return b ? [{ b, left: g.turn >= 0 }] : [];
  });
  return {
    aside(x, y, s) {
      const q = boxes.find(({ b }) => x > b[0] - s * 0.6 && x < b[1] + s * 0.6 && y > b[2] - s * 0.6 && y < b[3] + s * 0.5);
      if (!q) return NOWHERE;
      // (From its foot down, from its top up, else to the side it does not look to.)
      const [down, up] = [q.b[3] + s * 0.7 - y, q.b[2] - s * 0.7 - y];
      return down < s * 1.4 ? [0, down] : up > -s * 2.6 ? [0, up] : [q.left ? q.b[0] - s * 0.7 - x : q.b[1] + s * 0.7 - x, 0];
    },
    over: (add) => boxes.forEach(({ b }) => add(Math.max(b[0], 0), Math.max(b[2], 0), Math.min(b[1], cam.w), Math.min(b[3], cam.h))),
  };
}
const NOWHERE = [0, 0] as const;
