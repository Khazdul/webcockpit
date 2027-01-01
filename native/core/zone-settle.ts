// Which land the character is in, as the scenery has it, and which layout of it: not that of every room, or it would go back and
// forth on a path along a border. Told of each room gone through; pure.
//
// A land gives way when some rooms in a row are another's: three points for each that lies well inside the other, one for each in the border
// between the two (the atlas says how much of the old one is in a room), and it takes six. One who has leapt far, or stands still there, need not walk them.

import { landByArea } from './zones';

/** What the map's thread says of a room (map-land.ts): its land and the one it is nearest to, how much of that is in it (0 to 0.5), where it lies on that map. */
export interface RoomLand {
  land: string | null;
  next: string | null;
  blend: number;
  x: number;
  y: number;
  /** It lies in the rock, though its terrain is that of open land (map3d/under-rock.ts). */
  rock?: boolean;
}
export interface Zoned {
  land: string | null;
  /** 0 to 5: the layouts take it by how many they are. */
  seat: number;
}

const ENOUGH = 6;
/** So much of the old land in a room: it lies in the border. */
const BORDER = 0.16;
/** Rooms from the last one: no step. */
const LEAP = 12;
/** So long in one place, ms, is as good as walking on. */
export const STAND_MS = 7000;
/** A layout holds over so many rooms each way, and so many past that: who turns back at its end does not see it change. */
const CELL = 40;
const SLACK = 10;

export class ZoneSettle {
  private land: string | null = null;
  private first = true;
  private other: string | null = null;
  private points = 0;
  private since = 0;
  /** The last room lay well inside the other. */
  private deep = false;
  private cell: [number, number] | null = null;
  private was: { x: number; y: number } | null = null;

  get now(): Zoned {
    const [x, y] = this.cell ?? [0, 0];
    return { land: this.land, seat: (((x + 2 * y) % 6) + 6) % 6 };
  }
  /** Another room, as the map has it. */
  room(r: RoomLand, at: number): void {
    const leapt = !!this.was && Math.max(Math.abs(r.x - this.was.x), Math.abs(r.y - this.was.y)) > LEAP;
    const within = (v: number, c: number): boolean => v >= c * CELL - SLACK && v < (c + 1) * CELL + SLACK;
    this.was = { x: r.x, y: r.y };
    if (!this.cell || !within(r.x, this.cell[0]) || !within(r.y, this.cell[1])) this.cell = [Math.floor(r.x / CELL), Math.floor(r.y / CELL)];
    this.say(r.land, r.next === this.land && r.blend > BORDER ? 1 : leapt ? ENOUGH : 3, at);
  }
  /** Another room, and no map that knows it: by MUME's name of the area. A road says nothing, and so for a while does a room without a name. */
  area(area: string, at: number): void {
    this.was = null;
    const l = landByArea(area);
    if (l !== undefined) this.say(l, 3, at);
    else if (area === '') this.say(null, 1, at);
  }
  private say(land: string | null, points: number, at: number): void {
    if (this.first) return void ([this.land, this.first] = [land, land === null]);
    if (land === this.land) return void (this.points = 0);
    if (land !== this.other || !this.points) [this.other, this.points, this.since] = [land, 0, at];
    this.points += points;
    this.deep = points >= 3;
    if (this.points >= ENOUGH) this.take();
  }
  private take(): void {
    [this.land, this.points] = [this.other, 0];
  }
  /** Time has gone; gives in how many ms it is worth asking again (0: not before another room). */
  step(at: number): number {
    // (In a border both are right: one who stands there keeps what was.)
    if (!this.points || !this.deep) return 0;
    if (at - this.since >= STAND_MS) return this.take(), 0;
    return this.since + STAND_MS - at;
  }
  /** Another character, another connection. */
  reset(): void {
    Object.assign(this, { land: null, first: true, other: null, points: 0, cell: null, was: null });
  }
}
