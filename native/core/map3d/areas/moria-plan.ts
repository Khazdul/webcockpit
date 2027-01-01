// The ground plan of Moria: how far every point is from the nearest wall, out of which come the walls, the top of the rock
// they are cut in and the light that falls round corners. A hall has straight walls, a cave does not; what one
// can walk is cut out of one solid block. Pure, and the same every time.
//
// Rooms are cells of one; heights are in rooms, the floors at 0, the rock's cut top at HIGH.

import type { MapData } from '../../../../src/map/model';
import type { Slow } from '../slow';
import { NEXT, SIDE, type World } from '../world';
import { type Room, roomsOf } from './moria-stones';
import { flat, tells } from '../told';

/** Points a room, each way, and cells of rock about the outermost rooms. */
export const FINE = 24;
export const PAD = 3;
/** How high the walls stand. */
export const HIGH = 0.3;
/** Half a wall, points: between two rooms with no way it is twice that. */
const HALF = 2;
/** So far from a wall is told, points. */
const FAR = 12;
/** Light: points a room. */
export const LIT = 8;

/** How a side of a room is open. */
export const WAY = { NONE: 0, WIDE: 1, ROUGH: 2, ARCH: 3, DOOR: 4, HIDDEN: 5, STUB: 6, GATE: 7 } as const;
/** From where to where along the side, points. */
const FROM: readonly number[] = [0, HALF, 5, 7, 8, 8, 8, 1];
export const DX = [0, 0, 1, -1] as const;
export const DY = [1, -1, 0, 0] as const;

/** Floors that lie lower than the halls'. */
export const FLOOR_AT = { water: -0.09, lava: -0.2, fall: -0.8, void: -2.6 } as const;

export interface Cells {
  /** Where its first cell is, and how many. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** The room there, or -1. */
  room: Int32Array;
  rooms: readonly (Room | undefined)[];
  /** WAY of each side (N S E W) of each cell. */
  way: Uint8Array;
  /** Height of the floor. */
  floor: Float32Array;
  /** Of a room over molten rock: which ways (bits N S E W) a causeway goes from the platform in it; -1: no platform, one is in it. */
  isle: Int8Array;
  /** The chasm where it goes on beyond its rooms. */
  chasm: Uint8Array;
}
/** Those lie so far from every room, and as deep. */

/** Moria's own gates, in the outer wall: which room, which side (N S E W). */
const GATES = new Map([[34357, 3], [17903, 2]]);

export function cellsOf(o: World): Cells {
  const { map } = o;
  const b = map.bounds;
  const [x0, y0, w, h] = [b.minX - PAD, b.minY - PAD, b.maxX - b.minX + 1 + 2 * PAD, b.maxY - b.minY + 1 + 2 * PAD];
  const rooms = roomsOf(map);
  const room = new Int32Array(w * h).fill(-1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) room[j * w + i] = o.room[(j + y0 - o.y0) * o.w + i + x0 - o.x0]!;
  const way = new Uint8Array(w * h * 4);
  const floor = new Float32Array(w * h);
  for (let c = 0; c < room.length; c++) {
    const r = room[c]!;
    if (r < 0) continue;
    const a = rooms[r];
    floor[c] = a?.cls === 'water' ? FLOOR_AT.water : a?.cls === 'lava' ? FLOOR_AT.lava : a?.cls === 'void' ? FLOOR_AT.void : a?.cls === 'open' && /above the clouds/i.test(map.names[r]!) ? FLOOR_AT.fall : 0;
    for (let d = 0; d < 4; d++) {
      const q = room[c + DY[d]! * w + DX[d]!]!;
      const [mine, its] = [o.side[r * 4 + d]!, q < 0 ? 0 : o.side[q * 4 + (d ^ 1)]!];
      let is: number = WAY.NONE;
      if ((mine | its) & NEXT) {
        const [m, i] = [mine & NEXT ? mine & 7 : 0, its & NEXT ? its & 7 : 0];
        const z = rooms[q];
        const rough = (k: Room | undefined): boolean => k !== undefined && k.cls !== 'hall' && !k.balrog;
        if (m === SIDE.HIDDEN || i === SIDE.HIDDEN) is = WAY.HIDDEN;
        else if (m === SIDE.DOOR || i === SIDE.DOOR) is = WAY.DOOR;
        else if (a?.cls === 'void' && z?.cls === 'void') is = WAY.WIDE;
        else if (rough(a) && rough(z)) is = WAY.ROUGH;
        else if (rough(a) || rough(z) || a?.round || z?.round) is = WAY.ARCH;
        else is = a?.balrog && z?.balrog ? (a.cls === z.cls ? WAY.WIDE : WAY.ARCH) : (a?.road && z?.road) || map.names[r] === map.names[q] ? WAY.WIDE : WAY.ARCH;
      } else if (q < 0 && (mine & 7) !== SIDE.WALL) is = WAY.STUB; // (It goes on elsewhere on the map.)
      if (GATES.get(map.extId[r]!) === d) is = WAY.GATE;
      way[c * 4 + d] = is;
    }
  }
  const pool = (c: number): boolean => rooms[room[c]!]?.cls === 'lava' && /pool of|heart of/i.test(map.names[room[c]!]!);
  const isle = new Int8Array(w * h);
  for (let c = 0; c < room.length; c++) if (rooms[room[c]!]?.cls === 'lava') for (let d = 0; d < 4; d++) {
    if (pool(c)) isle[c] = -1;
    else if (way[c * 4 + d] && !pool(c + DY[d]! * w + DX[d]!)) isle[c] = isle[c]! | (1 << d);
  }
  const chasm = new Uint8Array(w * h);
  // The chasm goes on north and south, where nothing else is.
  for (let c = 0; c < room.length; c++) if (rooms[room[c]!]?.cls === 'void') for (const step of [w, -w]) for (let k = 1; k <= 3; k++) {
    const q = c + step * k;
    if (q < w || q >= room.length - w || room[q]! >= 0) break;
    chasm[q] = 1;
  }
  return { x0, y0, w, h, room, rooms, way, floor, isle, chasm };
}
/** Open all the way round a corner (its lower left one): no post stands there. */
const plaza = (p: Cells, i: number, j: number): boolean => {
  const c = j * p.w + i;
  const wide = (q: number, d: number): boolean => p.way[q * 4 + d] === WAY.WIDE || p.way[q * 4 + d] === WAY.ROUGH && p.rooms[p.room[q]!]?.cls !== 'hall';
  return i > 0 && j > 0 && wide(c, 1) && wide(c, 3) && wide(c - p.w - 1, 0) && wide(c - p.w - 1, 2);
};
/** The corners in the middle of wide halls: a pillar stands there instead of a post. */
export function* plazas(p: Cells): Generator<readonly [x: number, y: number, room: number]> {
  for (let j = 1; j < p.h; j++) for (let i = 1; i < p.w; i++) if (p.room[j * p.w + i]! >= 0 && plaza(p, i, j)) yield [p.x0 + i, p.y0 + j, p.room[j * p.w + i]!];
}

/** A soft noise 0..1. */
export function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [f, g] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
  const at = (a: number, b: number): number => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
}

/** How far the walls of each kind of room come in, points. */
const ROUGH = { hall: 0, mine: 1.5, cave: 3.2, orc: 2.2, lava: 1.2, water: 2.6, open: 3, void: 3 } as const;

/** How far each point is from the nearest wall, rooms (+ where one walks, - in the rock), w * FINE x h * FINE of them, at most FAR points. */
export function* fieldOf(p: Cells): Slow<Float32Array> {
  const [w, h] = [p.w * FINE, p.h * FINE];
  const open = new Uint8Array(w * h);
  const fill = (x: number, y: number, x1: number, y1: number): void => {
    for (let j = Math.max(0, y); j < Math.min(h, y1); j++) open.fill(1, j * w + x, j * w + x1);
  };
  const rough = new Float32Array(p.w * p.h);
  for (let j = 0; j < p.h; j++) {
    yield;
    for (let i = 0; i < p.w; i++) {
      const c = j * p.w + i;
      const r = p.room[c]!;
      const [x, y] = [i * FINE, j * FINE];
      const over = (q: number): boolean => !!p.chasm[q] || p.rooms[p.room[q]!]?.cls === 'void';
      if (p.chasm[c] || (r >= 0 && over(c))) {
        // (Its cells run together, but for a wall between two rooms of it.)
        const on = (q: number, d: number): boolean => over(q) && (r < 0 || p.room[q]! < 0 || !!p.way[c * 4 + d]);
        fill(x + (on(c - 1, 3) ? 0 : HALF), y + (on(c - p.w, 1) ? 0 : HALF), x + FINE - (on(c + 1, 2) ? 0 : HALF), y + FINE - (on(c + p.w, 0) ? 0 : HALF));
      }
      if (r < 0) continue;
      const room = p.rooms[r];
      rough[c] = room ? (room.balrog && room.cls === 'hall' ? 0.8 : ROUGH[room.cls]) : 0;
      if (room?.round) {
        for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) if (Math.hypot(u + 0.5 - FINE / 2, v + 0.5 - FINE / 2) < FINE / 2 - 1.2) open[(y + v) * w + x + u] = 1;
      } else fill(x + HALF, y + HALF, x + FINE - HALF, y + FINE - HALF);
      for (let d = 0; d < 4; d++) {
        const is = p.way[c * 4 + d]!;
        if (!is) continue;
        const [a, b] = [FROM[is]!, FINE - FROM[is]!];
        // (In a round room from the middle on; and what goes on elsewhere runs on into the rock.)
        const deep = room?.round ? FINE / 2 : HALF;
        const out = is === WAY.GATE ? 9 : is === WAY.STUB ? 7 : 0;
        if (d === 0) fill(x + a, y + FINE - deep, x + b, y + FINE + out);
        else if (d === 1) fill(x + a, y - out, x + b, y + deep);
        else if (d === 2) fill(x + FINE - deep, y + a, x + FINE + out, y + b);
        else fill(x - out, y + a, x + deep, y + b);
      }
      if (plaza(p, i, j)) fill(x - HALF, y - HALF, x + HALF, y + HALF);
    }
  }
  // How far to the nearest point that is otherwise: down the columns, then along the rows.
  const field = new Float32Array(w * h);
  const down = new Uint8Array(w * h);
  for (const want of [1, 0]) {
    for (let i = 0; i < w; i += 256) {
      yield;
      const till = Math.min(w, i + 256);
      for (let j = 0; j < h; j++) for (let x = i; x < till; x++) {
        const c = j * w + x;
        down[c] = open[c] === want ? 0 : j ? Math.min(FAR + 1, down[c - w]! + 1) : FAR + 1;
      }
      for (let j = h - 2; j >= 0; j--) for (let x = i; x < till; x++) {
        const c = j * w + x;
        if (down[c]! > down[c + w]! + 1) down[c] = down[c + w]! + 1;
      }
    }
    for (let j = 0; j < h; j++) {
      if (j % 32 === 0) yield;
      for (let x = 0; x < w; x++) {
        const c = j * w + x;
        if (open[c] === want) continue;
        let best = down[c]! * down[c]!;
        for (let k = 1; k <= FAR && k * k < best; k++) {
          const l = x >= k ? down[c - k]! : 99;
          const m = x + k < w ? down[c + k]! : 99;
          best = Math.min(best, k * k + Math.min(l * l, m * m));
        }
        const far = Math.min(FAR, Math.sqrt(best) - 0.5) / FINE;
        field[c] = want ? -far : far;
      }
    }
  }
  // What nobody dressed is uneven: its walls come in here and there, never out (they would meet).
  for (let j = 0; j < p.h; j++) {
    yield;
    for (let i = 0; i < p.w; i++) {
      let much = rough[j * p.w + i]!;
      // (A way that goes on into the rock.)
      if (p.room[j * p.w + i]! < 0) much = p.chasm[j * p.w + i] ? 4 : 1.5;
      if (!much) continue;
      for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {
        const c = (j * FINE + v) * w + i * FINE + u;
        const [x, y] = [i + (u + 0.5) / FINE, j + (v + 0.5) / FINE];
        field[c] = field[c]! - (much / FINE) * (0.7 * noise(x * 4.3, y * 4.3) + 0.5 * noise(x * 10.1 + 7, y * 10.1));
      }
    }
  }
  return field;
}

export interface Cut {
  /** The top of the rock: x, y; triangles. */
  top: Float32Array;
  /** The walls: x, y, z and which way they look (x, y); triangles. */
  wall: Float32Array;
}
class Growing {
  data = new Float32Array(1 << 16);
  n = 0;
  add(...v: number[]): void {
    if (this.n + v.length > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    this.data.set(v, this.n);
    this.n += v.length;
  }
  done(): Float32Array {
    return this.data.slice(0, this.n);
  }
}

/** The walls and the rock's top where the field goes through 0. What is straight is one piece. */
export function* cutOf(p: Cells, field: Float32Array): Slow<Cut> {
  const [w, h] = [p.w * FINE, p.h * FINE];
  const [top, wall] = [new Growing(), new Growing()];
  const X = (i: number): number => p.x0 + (i + 0.5) / FINE;
  const Y = (j: number): number => p.y0 + (j + 0.5) / FINE;
  const flat = (x: number, y: number, x1: number, y1: number): void => top.add(x, y, x1, y, x1, y1, x, y, x1, y1, x, y1);
  const floorAt = (x: number, y: number): number => {
    const c = Math.min(p.h - 1, Math.max(0, Math.floor(y - p.y0))) * p.w + Math.min(p.w - 1, Math.max(0, Math.floor(x - p.x0)));
    return p.chasm[c] ? FLOOR_AT.void : p.floor[c]!;
  };
  /** `nx`, `ny`: towards the open. (Down to the lower floor where it stands by two.) */
  const upright = (x: number, y: number, x1: number, y1: number, nx: number, ny: number, high = HIGH, low = Math.min(floorAt(x + nx * 0.06, y + ny * 0.06), floorAt(x1 + nx * 0.06, y1 + ny * 0.06))): void => {
    wall.add(x, y, low, nx, ny, x1, y1, low, nx, ny, x1, y1, high, nx, ny, x, y, low, nx, ny, x1, y1, high, nx, ny, x, y, high, nx, ny);
  };
  /** Where between a and b it goes through 0. */
  const zero = (a: number, b: number): number => a / (a - b);
  let spans = new Map<number, number>(); // whole rows of rock: from, to -> since which row
  const down: ({ from: number; to: number; a: number; b: number } | null)[] = new Array(w).fill(null);
  const endDown = (i: number): void => {
    const q = down[i];
    if (!q) return;
    down[i] = null;
    const x = X(i) + zero(q.a, q.b) / FINE;
    const [y, y1] = [Y(q.from), Y(q.to + 1)];
    if (q.a < 0) flat(X(i), y, x, y1), upright(x, y, x, y1, 1, 0);
    else flat(x, y, X(i + 1), y1), upright(x, y, x, y1, -1, 0);
  };
  for (let j = 0; j < h - 1; j++) {
    if (j % 24 === 0) yield;
    const now = new Map<number, number>();
    let solid = -1;
    let run: { from: number; a: number; c: number } | null = null;
    const endRow = (i: number): void => {
      if (!run) return;
      const { from, a, c } = run;
      run = null;
      const y = Y(j) + zero(a, c) / FINE;
      const [x, x1] = [X(from), X(i)];
      if (a < 0) flat(x, Y(j), x1, y), upright(x, y, x1, y, 0, 1);
      else flat(x, y, x1, Y(j + 1)), upright(x, y, x1, y, 0, -1);
    };
    const endSolid = (i: number): void => {
      if (solid < 0) return;
      const key = solid * 65536 + i;
      now.set(key, spans.get(key) ?? j);
      spans.delete(key);
      solid = -1;
    };
    for (let i = 0; i < w - 1; i++) {
      const q = j * w + i;
      const [a, b, c, d] = [field[q]!, field[q + 1]!, field[q + w]!, field[q + w + 1]!];
      const is = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
      if (is === 15) {
        endRow(i);
        if (solid < 0) solid = i;
        continue;
      }
      endSolid(i);
      if (is === 0) {
        endRow(i);
        continue;
      }
      if (a === b && c === d) {
        const had = run as { from: number; a: number; c: number } | null;
        if (had && (had.a !== a || had.c !== c)) endRow(i);
        run ??= { from: i, a, c };
        continue;
      }
      endRow(i);
      if (a === c && b === d) {
        const v = down[i];
        if (v && v.to === j - 1 && v.a === a && v.b === b) v.to = j;
        else endDown(i), (down[i] = { from: j, to: j, a, b });
        continue;
      }
      // Any other: the corners that are rock, and the points between.
      const at: readonly (readonly [number, number, number])[] = [[i, j, a], [i + 1, j, b], [i + 1, j + 1, d], [i, j + 1, c]];
      const shape: [number, number][] = [];
      const cuts: [number, number, number][] = []; // (and whether one goes out of the rock there)
      for (let k = 0; k < 4; k++) {
        const [x, y, v] = at[k]!;
        const [x1, y1, u] = at[(k + 1) & 3]!;
        if (v < 0) shape.push([X(x), Y(y)]);
        if (v < 0 !== u < 0) {
          const t = zero(v, u);
          const s: [number, number] = [X(x) + ((x1 - x) * t) / FINE, Y(y) + ((y1 - y) * t) / FINE];
          shape.push(s);
          cuts.push([s[0], s[1], v < 0 ? 1 : 0]);
        }
      }
      for (let k = 1; k + 1 < shape.length; k++) top.add(...shape[0]!, ...shape[k]!, ...shape[k + 1]!);
      for (let k = 0; k < cuts.length; k++) {
        const [x, y, out] = cuts[k]!;
        const [x1, y1] = cuts[(k + 1) % cuts.length]!;
        if (!out) continue;
        const l = Math.hypot(x1 - x, y1 - y) || 1;
        upright(x, y, x1, y1, (y1 - y) / l, -(x1 - x) / l);
      }
    }
    endRow(w - 1);
    endSolid(w - 1);
    for (const [key, since] of spans) flat(X(Math.floor(key / 65536)), Y(since), X(key % 65536), Y(j));
    spans = now;
    if (j === h - 2) for (const [key, since] of spans) flat(X(Math.floor(key / 65536)), Y(since), X(key % 65536), Y(j + 1));
  }
  for (let i = 0; i < w; i++) endDown(i);
  // A step where one floor lies lower than the next.
  for (let c = 0; c < p.room.length; c++) for (const d of [0, 2] as const) {
    const q = c + DY[d] * p.w + DX[d];
    if (!p.way[c * 4 + d] || p.floor[c] === p.floor[q]) continue;
    const [x, y] = [p.x0 + (c % p.w) + DX[d], p.y0 + Math.floor(c / p.w) + DY[d]];
    const up = p.floor[c]! > p.floor[q]! ? 1 : -1;
    upright(x, y, x + DY[d], y + DX[d], DX[d] * up, DY[d] * up, Math.max(p.floor[c]!, p.floor[q]!), Math.min(p.floor[c]!, p.floor[q]!));
  }
  return { top: top.done(), wall: wall.done() };
}

/** The platforms over molten rock and the causeways between them: their tops (x, y, z) and their sides (as Cut.wall). */
export const ISLE = { wide: 0.33, way: 0.12, high: -0.02 } as const;
export function islesOf(p: Cells): { top: number[]; side: number[] } {
  const [top, side]: [number[], number[]] = [[], []];
  const { wide: R, way: W, high: H } = ISLE;
  const low = FLOOR_AT.lava;
  const shape = (x: number, y: number, at: readonly (readonly [number, number])[]): void => {
    for (let k = 1; k + 1 < at.length; k++) for (const [u, v] of [at[0]!, at[k]!, at[k + 1]!]) top.push(x + u, y + v, H);
    for (let k = 0; k < at.length; k++) {
      const [[u, v], [u1, v1]] = [at[k]!, at[(k + 1) % at.length]!];
      const l = Math.hypot(u1 - u, v1 - v);
      const [a, b] = [(v1 - v) / l, -(u1 - u) / l];
      for (const [q, r, z] of [[u, v, low], [u1, v1, low], [u1, v1, H], [u, v, low], [u1, v1, H], [u, v, H]] as const) side.push(x + q, y + r, z, a, b);
    }
  };
  const T = R * 0.41421;
  for (let c = 0; c < p.room.length; c++) {
    if (p.rooms[p.room[c]!]?.cls !== 'lava' || p.isle[c]! < 0) continue;
    const [x, y] = [p.x0 + (c % p.w) + 0.5, p.y0 + Math.floor(c / p.w) + 0.5];
    shape(x, y, [[R, -T], [R, T], [T, R], [-T, R], [-R, T], [-R, -T], [-T, -R], [T, -R]]);
    if (p.isle[c]! & 1) shape(x, y, [[W, 0], [W, 0.5], [-W, 0.5], [-W, 0]]);
    if (p.isle[c]! & 2) shape(x, y, [[W, -0.5], [W, 0], [-W, 0], [-W, -0.5]]);
    if (p.isle[c]! & 4) shape(x, y, [[0, -W], [0.5, -W], [0.5, W], [0, W]]);
    if (p.isle[c]! & 8) shape(x, y, [[-0.5, -W], [0, -W], [0, W], [-0.5, W]]);
  }
  return { top, side };
}

/** So far from the peak's own rooms there is snow on the rock. */
const SNOW = 0.36;
/** How a way goes over the chasm. */
export const SPAN = { stone: 0, planks: 1, broken: 2 } as const;
const spans = tells('span', (d) => (/ramshackle|spindly|makeshift|planks/i.test(flat(d)) ? SPAN.planks : /stub of a broken|corbels|slender bridges of stone reac/i.test(flat(d)) ? SPAN.broken : SPAN.stone));
export function spanAt(p: Cells, map: MapData, c: number): number {
  return spans(map, p.room[c]!);
}
/** The bridges over the chasm (tops and sides, as `islesOf`). */
export function bridgesOf(p: Cells, map: MapData): { top: number[]; side: number[] } {
  const [top, side]: [number[], number[]] = [[], []];
  const beam = (x: number, y: number, x1: number, y1: number, z: number, z1: number, thick: number): void => {
    // (From x, y at z to x1, y1 at z1; it goes east or north; x1 > x, y1 > y.)
    const east = x1 - x > y1 - y;
    const at = (u: number, v: number): number => z + (z1 - z) * (east ? u : v);
    const [a, b, c, d] = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    top.push(x, y, a, x1, y, b, x1, y1, c, x, y, a, x1, y1, c, x, y1, d);
    const wall = (u: number, v: number, h: number, u1: number, v1: number, h1: number, nx: number, ny: number): void =>
      void side.push(u, v, h - thick, nx, ny, u1, v1, h1 - thick, nx, ny, u1, v1, h1, nx, ny, u, v, h - thick, nx, ny, u1, v1, h1, nx, ny, u, v, h, nx, ny);
    wall(x, y, a, x1, y, b, 0, -1);
    wall(x1, y1, c, x, y1, d, 0, 1);
    wall(x1, y, b, x1, y1, c, 1, 0);
    wall(x, y1, d, x, y, a, -1, 0);
  };
  for (let c = 0; c < p.room.length; c++) {
    const [x, y] = [p.x0 + (c % p.w), p.y0 + Math.floor(c / p.w)];
    const r = p.room[c]!;
    if (p.rooms[r]?.cls === 'void') {
      const ways = [0, 1, 2, 3].filter((d) => { const q = p.room[c + DY[d]! * p.w + DX[d]!]!; return p.way[c * 4 + d] && !/chasm of/i.test(map.names[q] ?? ''); });
      if (/chasm of/i.test(map.names[r]!)) continue;
      const kind = spanAt(p, map, c);
      const W = kind === SPAN.planks ? 0.085 : 0.125;
      const T = kind === SPAN.planks ? 0.035 : 0.12;
      const [m, n] = [x + 0.5, y + 0.5];
      beam(m - W, n - W, m + W, n + W * 1.0001, 0, 0, T);
      for (const d of ways) {
        if (d === 0) beam(m - W, n + W, m + W, y + 1, 0, 0, T);
        if (d === 1) beam(m - W, y, m + W, n - W, 0, 0, T);
        if (d === 2) beam(m + W, n - W, x + 1, n + W, 0, 0, T);
        if (d === 3) beam(x, n - W, m - W, n + W, 0, 0, T);
      }
    }
  }
  return { top, side };
}

/** What gives light: where, its colour (as strong as it is a room away), and how far it reaches. */
export interface Lamp { x: number; y: number; color: readonly [number, number, number]; reach: number }
/**
 * The light that lies there, LIT points a room, RGBA bytes (a square root of it, 1 = 2): it goes round no corner. In A, up to a
 * half, how fouled it is there (`evil`, a cell each), one room running into the next; over it: snow on the rock.
 */
export function* lightOf(p: Cells, field: Float32Array, lamps: readonly Lamp[], evil: Float32Array, peak: (cell: number) => boolean): Slow<Uint8Array> {
  const [w, h, fw] = [p.w * LIT, p.h * LIT, p.w * FINE];
  const sum = new Float32Array(w * h * 3);
  const rock = (x: number, y: number): boolean => field[Math.floor(y * FINE) * fw + Math.floor(x * FINE)]! < 0;
  let k = 0;
  for (const l of lamps) {
    if (k++ % 4 === 0) yield;
    const [x, y] = [l.x - p.x0, l.y - p.y0];
    for (let j = Math.max(0, Math.floor((y - l.reach) * LIT)); j < Math.min(h, (y + l.reach) * LIT); j++) for (let i = Math.max(0, Math.floor((x - l.reach) * LIT)); i < Math.min(w, (x + l.reach) * LIT); i++) {
      const [u, v] = [(i + 0.5) / LIT - x, (j + 0.5) / LIT - y];
      const far = Math.hypot(u, v);
      if (far >= l.reach) continue;
      // (Seen through rock it soon goes out; a little of it comes round.)
      const steps = Math.ceil(far * 10);
      let shut = 0;
      for (let s = 1; s < steps; s++) if (rock(x + (u * s) / steps, y + (v * s) / steps)) shut++;
      const fall = (1 - (far / l.reach) ** 2) ** 2 / (0.35 + far * far) * 1.35 * Math.exp(-shut * 0.9);
      const c = (j * w + i) * 3;
      for (let m = 0; m < 3; m++) sum[c + m] = sum[c + m]! + l.color[m]! * fall;
    }
  }
  yield;
  const out = new Uint8Array(w * h * 4);
  // (On the rock at the edge of the peak: snow, going over into rock on every side, and not on to other rooms.)
  const top = p.room.findIndex((r, c) => r >= 0 && p.rooms[r]?.cls === 'open' && peak(c) && p.floor[c] === 0);
  /** (Round the peak itself, thinner and thinner.) */
  const whiteAt = (x: number, y: number): number => (top < 0 ? 0 : Math.min(1, Math.max(0, (1.5 - Math.hypot(x - (top % p.w) - 0.5, y - Math.floor(top / p.w) - 0.5)) / 0.85)));
  const white = (c: number): boolean => p.rooms[p.room[c]!]?.cls === 'open' && peak(c);
  for (let c = 0; c < p.room.length; c++) {
    if (c % 4096 === 0) yield;
    if (p.room[c]! >= 0) continue;
    const near = [-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => [u, v, c + v * p.w + u] as const)).filter(([, , q]) => p.room[q]! >= 0);
    if (!near.some(([, , q]) => white(q))) continue;
    for (let v = 0; v < LIT; v++) for (let u = 0; u < LIT; u++) {
      const [x, y] = [(u + 0.5) / LIT, (v + 0.5) / LIT];
      const far = (a: number, b: number): number => Math.hypot(Math.max(0, a - x, x - a - 1), Math.max(0, b - y, y - b - 1));
      let [to, off] = [9, 9];
      for (const [a, b, q] of near) if (white(q)) to = Math.min(to, far(a, b)); else off = Math.min(off, far(a, b));
      const it = Math.min(whiteAt((c % p.w) + x, Math.floor(c / p.w) + y), Math.max(0, 1 - to / (SNOW * (0.62 + 0.38 * Math.sin((p.x0 + (c % p.w) + x) * 11 + 2 * Math.sin((p.y0 + Math.floor(c / p.w) + y) * 7))))), Math.max(0, off / 0.3));
      if (it > 0) out[((Math.floor(c / p.w) * LIT + v) * w + (c % p.w) * LIT + u) * 4 + 3] = 128 + it * 127;
    }
  }
  for (let c = 0; c < w * h; c++) {
    if (c % 65536 === 0) yield;
    for (let m = 0; m < 3; m++) out[c * 4 + m] = Math.min(255, Math.sqrt(sum[c * 3 + m]! / 2) * 255);
  }
  yield;
  for (let c = 0; c < p.room.length; c++) {
    if (c % 4096 === 0) yield;
    if (p.room[c]! < 0) continue;
    const [i, j] = [c % p.w, Math.floor(c / p.w)];
    // (Only where one can walk between them.)
    const by = [0, 1, 2, 3].map((d) => { const v = p.way[c * 4 + d]!; return v && v < WAY.STUB ? evil[c + DY[d]! * p.w + DX[d]!]! : evil[c]!; });
    for (let v = 0; v < LIT; v++) for (let u = 0; u < LIT; u++) {
      const [x, y] = [(u + 0.5) / LIT - 0.5, (v + 0.5) / LIT - 0.5];
      const [e, n] = [by[x > 0 ? 2 : 3]!, by[y > 0 ? 0 : 1]!];
      const it = evil[c]! + (e - evil[c]!) * x * x * 2 + (n - evil[c]!) * y * y * 2;
      out[((j * LIT + v) * w + i * LIT + u) * 4 + 3] = p.rooms[p.room[c]!]?.cls === 'open' ? 128 + 127 * (peak(c) ? whiteAt(i + x + 0.5, j + y + 0.5) : 1) : Math.max(0, Math.min(1, it)) * 127;
    }
  }
  return out;
}

/** The field as bytes (R8): 128 at the wall, 255 half a room from it. */
export function* bytesOf(field: Float32Array): Slow<Uint8Array> {
  const out = new Uint8Array(field.length);
  for (let i = 0; i < field.length; i++) {
    if (i % 262144 === 0) yield;
    out[i] = Math.max(0, Math.min(255, Math.round(128 + field[i]! * 254)));
  }
  return out;
}

/** The rock itself, a tile of it (n x n, repeats): how it is faceted (slopes, rg), its cracks (b) and how light each face is (a). */
export function* rockTile(n = 512): Slow<{ data: Uint8Array }> {
  const data = new Uint8Array(n * n * 4);
  const at = (i: number, j: number, k: number, m: number): number => noise((((i % m) + m) % m) * 7 + 0.5 + k * 31, (((j % m) + m) % m) * 11 + 0.5 - k * 13 + m);
  // (Large faces, and small ones in them.)
  const sizes = [[7, 0.7], [23, 0.3]] as const;
  for (let y = 0; y < n; y++) {
    yield;
    for (let x = 0; x < n; x++) {
      let [u, v, crack, tone] = [0, 0, 1, 0];
      for (const [m, much] of sizes) {
        const [a, b] = [(x / n) * m, (y / n) * m];
        let [one, two, ci, cj] = [9, 9, 0, 0];
        for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 1; j++) for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
          // (Faces longer one way than the other, as rock splits.)
          const [p, q] = [a - i - at(i, j, 1, m), (b - j - at(i, j, 2, m)) * 1.25];
          const d = Math.hypot(p, q);
          if (d < one) (two = one), (one = d), (ci = i), (cj = j);
          else if (d < two) two = d;
        }
        u += (at(ci, cj, 3, m) - 0.5) * much;
        v += (at(ci, cj, 4, m) - 0.5) * much;
        tone += at(ci, cj, 5, m) * much;
        crack = Math.min(crack, 1 - (1 - Math.min(1, ((two - one) * n) / m / 3.2)) * (much - 0.1));
      }
      const c = (y * n + x) * 4;
      data[c] = 128 + u * 254;
      data[c + 1] = 128 + v * 254;
      data[c + 2] = crack * 255;
      data[c + 3] = tone * 255;
    }
  }
  return { data };
}
