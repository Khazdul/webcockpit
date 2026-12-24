// The ways that lead elsewhere than to the room beside: which of them the map
// shows, for every kind of map (Settings > Mapper > Connections). Pure.

import { DIR_COUNT, type MapData } from '../../../src/map/model';

/** None; those of the rooms nearest the character; every one. */
export type Ties = 'off' | 'near' | 'all';

/** So many steps by walking are near (the owner, 2026-12-24: at least 5). */
export const NEAR_STEPS = 5;
/** What is drawn of a room's connections at the last of them; clearly at one step, and less with each. */
const LEAST = 0.45;
const worth = (step: number): number => 1 - (1 - LEAST) * (Math.max(0, step - 1) / Math.max(1, NEAR_STEPS - 1));
/** So many near by may be drawn like that. Where there are more (the Old Forest: 130) they are fainter, those furthest away the most. */
const MANY = 20;
/** Seconds they take to come or go. */
const SOFT = 0.35;

/** The rooms near one, with what they are worth. A long way over the map is a step like others. */
export function roomsNear(map: MapData, room: number | null): Map<number, number> {
  const out = new Map<number, number>();
  if (room === null || room < 0 || room >= map.roomCount) return out;
  out.set(room, 1);
  let edge = [room];
  for (let step = 1; step <= NEAR_STEPS; step++) {
    const next: number[] = [];
    for (const r of edge) {
      for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
        const q = map.outTo[k]!;
        if (out.has(q)) continue;
        out.set(q, worth(step));
        next.push(q);
      }
    }
    edge = next;
  }
  let much = 0;
  for (const [r, w] of out) {
    for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
      const q = map.outTo[k]!;
      // (Two rooms near each other have it between them.)
      if (Math.abs(map.x[q]! - map.x[r]!) + Math.abs(map.y[q]! - map.y[r]!) !== 1) much += out.has(q) ? w / 2 : w;
    }
  }
  const over = Math.max(0, 1 - MANY / Math.max(1, much));
  if (over) for (const [r, w] of out) if (r !== room) out.set(r, w ** (1 + 1.3 * over) * (1 - 0.35 * over));
  return out;
}

const NONE: ReadonlyMap<number, number> = new Map();

/** What is shown now: it comes and goes softly as the character walks and the mouse moves. */
export class TiesNow {
  mode: Ties = 'near';
  /** The rooms whose connections are drawn (with 'near'), and those whose are drawn clearly and whole: 0..1. */
  readonly near = new Map<number, number>();
  readonly own = new Map<number, number>();
  /** Another number when anything of this is other than before. */
  turn = 0;
  private map: MapData | null = null;
  private room: number | null = null;
  private aim: ReadonlyMap<number, number> = NONE;

  /** A frame on; true while something still comes or goes. `over`: the room the mouse is on, or -1; `plain`: with 'all' those where one stands are as others (the flat map, as it was before this). */
  step(map: MapData, room: number | null, over: number, dt: number, still = false, plain = false): boolean {
    if (map !== this.map) {
      this.near.clear();
      this.own.clear();
      this.turn++;
      this.aim = NONE;
      this.room = null;
      this.map = map;
    }
    if (room !== this.room) this.aim = roomsNear(map, (this.room = room));
    const own = new Map<number, number>();
    if (this.mode !== 'off') for (const r of [plain && this.mode === 'all' ? null : room, over]) if (r !== null && r >= 0 && r < map.roomCount) own.set(r, 1);
    const d = still ? 1 : dt / SOFT;
    const a = this.go(this.near, this.mode === 'near' ? this.aim : NONE, d);
    const b = this.go(this.own, own, d);
    return a || b;
  }
  private go(now: Map<number, number>, to: ReadonlyMap<number, number>, d: number): boolean {
    let on = false;
    for (const r of new Set([...now.keys(), ...to.keys()])) {
      const [w, want] = [now.get(r) ?? 0, to.get(r) ?? 0];
      if (w === want) continue;
      const v = w < want ? Math.min(want, w + d) : Math.max(want, w - d);
      if (v > 0) now.set(r, v);
      else now.delete(r);
      this.turn++;
      on ||= v !== want;
    }
    return on;
  }
  /** How much of a connection between two rooms is drawn: 0 none, 1 as it is. */
  share(a: number, b: number): number {
    if (this.mode === 'all') return 1;
    return Math.max(this.near.get(a) ?? 0, this.near.get(b) ?? 0, this.whole(a, b));
  }
  /** How much of it is drawn clearly from end to end: the character stands there, or the mouse is on it. */
  whole(a: number, b: number): number {
    return Math.max(this.own.get(a) ?? 0, this.own.get(b) ?? 0);
  }
}
