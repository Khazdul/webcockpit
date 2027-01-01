// The names on the map in 3D: written once each into a sheet of pictures
// (host.drawing in the app, in Cinzel and Hack), then set flat on the picture
// where their places are. Those that matter less give way to those that
// matter more, and come and go softly.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, INFOMARK_CLASS, INFOMARK_SCALE, INFOMARK_TYPE, type MapData } from '../../../src/map/model';
import { outName } from '../map-apart';
import { partOf, placeOf } from './areas';
import { gateMarks } from './gates';
import type { Camera } from './camera';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import { type Used, homesAt, parted, placeKind, usedOf } from './place-names';
import type { Slow } from './slow';
import { DOWN_AT, UP_AT } from './stairs';
import type { Look } from './style';
import { type World, SIDE, heightAt, inRock } from './world';

export interface Inked {
  width: number;
  height: number;
  /** RGBA, premultiplied, from the top. */
  data: Uint8Array;
}
/** Draws an SVG as a picture of w x h dots. */
export type Drawing = (svg: string, w: number, h: number) => Inked;

/** How a kind of name is written. */
export interface Hand {
  font: 'Cinzel' | 'Hack' | 'Cormorant Garamond';
  /** CSS px. */
  size: number;
  bold?: boolean;
  italic?: boolean;
  /** Between the letters, in parts of the size. */
  wide?: number;
  ink: string;
  halo: string;
  /** How wide the halo is, CSS px. */
  rim: number;
}
const GOLD = '#f3dfb4';
const NIGHT = 'rgba(10,9,8,0.82)';
export const HANDS = {
  realm: { font: 'Cinzel', size: 22, bold: true, wide: 0.34, ink: '#fbe9c2', halo: 'rgba(12,10,8,0.7)', rim: 4 },
  land: { font: 'Cinzel', size: 17, bold: true, wide: 0.3, ink: GOLD, halo: 'rgba(12,10,8,0.6)', rim: 3 },
  town: { font: 'Cinzel', size: 14, bold: true, wide: 0.05, ink: GOLD, halo: NIGHT, rim: 2.6 },
  river: { font: 'Cinzel', size: 12, wide: 0.14, ink: '#bfe2f2', halo: 'rgba(8,20,32,0.75)', rim: 2.4 },
  note: { font: 'Hack', size: 10, ink: '#d9d2c2', halo: NIGHT, rim: 2.4 },
  mob: { font: 'Hack', size: 10, ink: '#ff9d86', halo: NIGHT, rim: 2.4 },
  door: { font: 'Hack', size: 10, ink: '#f0c784', halo: NIGHT, rim: 2.6 },
  hidden: { font: 'Hack', size: 10, ink: '#ffb35c', halo: NIGHT, rim: 2.6 },
  /** What kills or hurts: the map's own words for it, seen from farthest off. */
  danger: { font: 'Hack', size: 10.5, bold: true, ink: '#ffb7a4', halo: 'rgba(66,8,6,0.94)', rim: 3 },
  /** Where a way leads that does not go to the room beside. */
  goal: { font: 'Hack', size: 10, ink: '#f0e6cf', halo: NIGHT, rim: 2.6 },
  someone: { font: 'Hack', size: 11, bold: true, ink: '#ffffff', halo: NIGHT, rim: 3 },
  /** The arrow of a way out whose name stands by another. */
  way: { font: 'Hack', size: 21, bold: true, ink: '#f6ecd4', halo: 'rgba(10,9,8,0.92)', rim: 5 },
} as const satisfies Record<string, Hand>;
export type HandName = keyof typeof HANDS;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SHEET = 2048;

/** Of a note of the map's: does it speak of a room that kills, or of other harm? (Not one that tells where the bodies are.) */
export function harmOf(text: string): 'death' | 'danger' | null {
  // (Nor the letters that stand for a kind of room in a maze's plan: DT there is a dark tunnel.)
  if (/corpse/i.test(text) || /^[A-Z]{1,4}$/.test(text)) return null;
  if (/\bdts?\b|\bdeath/i.test(text)) return 'death';
  return /damage|\bfalls?\b|no ?flee|\bwebs?\b|poison|disables all|max \d on|one person only|!!!/i.test(text) ? 'danger' : null;
}
/** From so many px a room they are seen; the names of those who live there, too: danger goes last. Within its room's square one stands only from TIGHT on. */
const HARM_FROM = { death: 4, danger: 12 } as const;
const MOB_FROM = 13;
const TIGHT = 34;

interface Written {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The sheet of written names. */
class Sheet {
  tex: WebGLTexture | null = null;
  private readonly have = new Map<string, Written>();
  private x = 0;
  private y = 0;
  private row = 0;
  /** Full: it began again (what was asked for in this frame may have lost its place). */
  turned = 0;
  constructor(private readonly gl: GL, private readonly drawing: Drawing) {}
  has(key: string): boolean {
    return this.have.has(key);
  }
  get(key: string, text: string, hand: Hand, dpr: number): Written {
    const had = this.have.get(key);
    if (had) return had;
    const { gl } = this;
    if (!this.tex) this.tex = texture(gl, { w: SHEET, h: SHEET, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array(SHEET * SHEET * 4) });
    const size = hand.size * dpr;
    const gap = (hand.wide ?? 0) * size;
    const rim = hand.rim * dpr;
    const w = Math.min(SHEET - 2, Math.ceil([...text].length * (size * 0.95 + gap) + rim * 4));
    const h = Math.ceil(size * 1.5 + rim * 2);
    const at = `x="${w / 2}" y="${(size * 1.06 + rim).toFixed(1)}" text-anchor="middle" font-family="${hand.font}" font-weight="${hand.bold ? 700 : 400}"${hand.italic ? ' font-style="italic"' : ''} font-size="${size}"${gap ? ` letter-spacing="${gap.toFixed(2)}"` : ''}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text ${at} fill="none" stroke="${hand.halo}" stroke-width="${rim}" stroke-linejoin="round">${esc(text)}</text><text ${at} fill="${hand.ink}">${esc(text)}</text></svg>`;
    const p = this.drawing(svg, w, h);
    // Only what is written.
    let [l, r] = [w, 0];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (p.data[(j * w + i) * 4 + 3] === 0) continue;
        if (i < l) l = i;
        if (i > r) r = i;
      }
    }
    const cw = Math.max(1, r - l + 1);
    const cut = new Uint8Array(cw * h * 4);
    for (let j = 0; j < h && r >= l; j++) cut.set(p.data.subarray((j * w + l) * 4, (j * w + r + 1) * 4), j * cw * 4);
    if (this.x + cw + 1 > SHEET) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (this.y + h + 1 > SHEET) {
      this.have.clear();
      this.x = this.y = this.row = 0;
      this.turned++;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, cw, h, gl.RGBA, gl.UNSIGNED_BYTE, cut);
    const got = { x: this.x, y: this.y, w: cw, h };
    this.x += cw + 1;
    this.row = Math.max(this.row, h + 1);
    this.have.set(key, got);
    return got;
  }
  dispose(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
  }
}

/** A name of the map's own. */
export interface Name {
  x: number;
  y: number;
  z: number;
  /** The layer it is on. */
  floor: number;
  /** The square it is written in, which it never leaves: a note there is about that room, or about what is beside it. */
  cell?: readonly [number, number];
  text: string;
  hand: HandName;
  /** Seen from this many CSS px a room, to this many. */
  from: number;
  to: number;
  /** The least matters most. */
  rank: number;
  /** The same name where it belongs: this one, on the way there, is told only when that is not in the picture. */
  twin?: Name;
  /** The two names of one door, each its own side's: this says both, and they are silent while it is told. */
  both?: readonly [Name, Name];
  joint?: Name;
  /** Of a door: the middles of the rooms that say so, x, y; who has been in none of them is not told. */
  rooms?: number[];
}
/** Has somebody been where this can be known? (fog of war; null: everywhere) */
export const known = (n: Name, fog: { at(x: number, y: number): number } | null): boolean => {
  if (!fog) return true;
  if (n.both) return n.both.every((q) => known(q, fog));
  const { rooms = [n.x, n.y] } = n;
  for (let i = 0; i < rooms.length; i += 2) if (fog.at(rooms[i]!, rooms[i + 1]!) > 0.55) return true;
  return false;
};
/** A name of this frame: where in the picture (CSS px, its middle), already decided. */
export interface Tag {
  x: number;
  y: number;
  text: string;
  hand: HandName;
  /** How large is what it is the name of (it may go beside it, over it as it is). */
  r?: number;
  /** It keeps its one place, whatever is there: of the one whom the view follows, or it would hop round them at every step. */
  still?: boolean;
}

/** Boxes in the picture (CSS px) that something has taken; asked for by squares, for a town has hundreds. */
export class Taken {
  private readonly cells = new Map<number, number[]>();
  private each(l: number, t: number, r: number, b: number, fn: (key: number) => boolean | void): boolean {
    for (let j = Math.floor(t / 64); j <= Math.floor(b / 64); j++) for (let i = Math.floor(l / 64); i <= Math.floor(r / 64); i++) if (fn(j * 4096 + i)) return true;
    return false;
  }
  add(l: number, t: number, r: number, b: number): void {
    this.each(l, t, r, b, (key) => {
      const c = this.cells.get(key);
      if (c) c.push(l, t, r, b);
      else this.cells.set(key, [l, t, r, b]);
    });
  }
  round(x: number, y: number, r: number): void {
    this.add(x - r, y - r, x + r, y + r);
  }
  free(l: number, t: number, r: number, b: number): boolean {
    return !this.each(l, t, r, b, (key) => {
      const c = this.cells.get(key);
      if (c) for (let i = 0; i < c.length; i += 4) if (l < c[i + 2]! && r > c[i]! && t < c[i + 3]! && b > c[i + 1]!) return true;
      return false;
    });
  }
}

/** How much of a name is seen, a while later: it comes, it goes, and it stops where it is to be (or the map never rests). */
export const closer = (a: number, want: number, dt: number): number => (want > a ? Math.min(want, a + dt * 6) : Math.max(want, a - dt * 8));

/** What the flat map says after a door's name: locked, cannot be picked, slow. */
function lockOf(f: number): string {
  const s = `${f & DOOR_FLAG.NEED_KEY ? 'L' : ''}${f & DOOR_FLAG.NO_PICK ? '/NP' : ''}${f & DOOR_FLAG.DELAYED ? 'd' : ''}`;
  return s && ` [${s}]`;
}
const REALMS: readonly (readonly [string, RegExp])[] = [
  ['The Shire', /Hobbiton|Bywater|\bShire\b|Tuckborough|Michel Delving/], ['Bree', /\bBree\b/], ['Old Forest', /Old Forest(?! Road)/], ['Barrow-downs', /Barrow/],
  ['Grey Havens', /Grey Havens|Mithlond/], ['Blue Mountains', /Blue Mountains|Ered Luin/], ['Fornost', /Fornost/], ['Weathertop', /Weathertop|Amon Sul/],
  ['Tharbad', /Tharbad/], ['Trollshaws', /Trollshaw/], ['Rivendell', /Rivendell|Imladris/], ['Misty Mountains', /Misty Mountains/], ['Moria', /Moria/],
  ['Lothlórien', /L[oó]rien|[Mm]allorn/], ['Fangorn', /Fangorn/], ['Mirkwood', /Mirkwood/], ['Dol Guldur', /Dol Guldur/], ['Anduin', /Anduin/],
];

/** The name of a whole land: where its middle is on the map. */
export interface LandName {
  x: number;
  y: number;
  text: string;
  hand: 'land' | 'realm';
  from: number;
  to: number;
  rank: number;
}
/** The names of whole lands, from the rooms' areas, and the great ones, where the rooms that speak of them lie. `hollow`: a room in the rock. */
export function* landNames(map: MapData, hollow: (room: number) => boolean): Slow<LandName[]> {
  const out: LandName[] = [];
  const areas = new Map<string, { n: number; x: number; y: number }>();
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 4096 === 0) yield;
    const a = map.areas[r];
    if (!a || map.z[r] !== 0) continue;
    const s = areas.get(a) ?? { n: 0, x: 0, y: 0 };
    s.n++;
    s.x += map.x[r]!;
    s.y += map.y[r]!;
    areas.set(a, s);
  }
  for (const [text, s] of areas) {
    if (s.n < 10 || /^the (Old East Road|Road to)/.test(text)) continue;
    out.push({ x: s.x / s.n + 0.5, y: s.y / s.n + 0.5, text: text.replace(/^the /, ''), hand: 'land', from: REALMS.some(([n]) => n.endsWith(text.replace(/^the /i, ''))) ? 5.5 : 0, to: 13, rank: -s.n });
  }
  // The great names, for the whole land in one view.
  for (const [text, of] of REALMS) {
    const at: number[] = [];
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 4096 === 0) yield;
      if (map.z[r] === 0 && !hollow(r) && of.test(map.names[r]!)) at.push(r);
    }
    if (at.length < 4) continue;
    const mid = (v: Int32Array): number => at.map((r) => v[r]!).sort((a, b) => a - b)[at.length >> 1]!;
    out.push({ x: mid(map.x) + 0.5, y: mid(map.y) + 0.5, text, hand: 'realm', from: 0, to: 5.5, rank: -1e6 - at.length });
  }
  return out;
}

/** Read once a map, for all looks. */
const USED = new WeakMap<readonly string[], Used>();
/** Marks of the same name so near each other (rooms) are of one place. */
const ONE_PLACE = 40;
const cellOf = (map: MapData, i: number): readonly [number, number] => [Math.floor(map.infomarks.x1[i]! / INFOMARK_SCALE), Math.floor(map.infomarks.y1[i]! / INFOMARK_SCALE)];
/** A note so short is to be whole within its square, others only as high as it. */
const SHORT = 6;
const noteFrom = (text: string): number => (text.length > SHORT ? 24 : 28);
/** Where in its square a note may stand (shares of it), the best first: the first that no sign has is its place from then on. */
const IN_CELL = [[0.5, 0.5], [0.5, 0.2], [0.5, 0.8], [0.86, 0.14], [0.86, 0.86], [0.14, 0.14], [0.14, 0.86], [0.86, 0.5], [0.14, 0.5]] as const;
/** These come all at once, wherever in the picture: the others where the picture is near enough. */
const AT_ONCE: ReadonlySet<HandName> = new Set(['realm', 'land', 'town', 'door', 'hidden', 'danger']);
/** Of a hidden door whose name nobody has written down. */
export const UNNAMED = '?';
const UNNAMED_FROM = 52;
/** Door names from so many px a room. */
const DOORS_FROM = 40;
/** Rooms smaller than this (CSS px) have the names of their doors a little smaller, and those far from the player quieter: a wood has fifty. */
const CLOSE = 58;
const NEAR_DOORS = 4.5;
/** Is a door named where a room is `px` wide, so many rooms off the player's own? Far from them only where there is room for it; a hidden one always, for its name is what one types. */
export const doorTold = (px: number, rooms: number, hidden = false): boolean => hidden || px >= 70 || rooms <= NEAR_DOORS;
/** The map's marks of places, as names; those that say what a land's name says give way to it. */
function* placesOf(map: MapData, lands: readonly Name[], at: (x: number, y: number, floor: number) => Pick<Name, 'x' | 'y' | 'z' | 'floor'>): Slow<Name[]> {
  const im = map.infomarks;
  const marks: (ReturnType<typeof at> & { text: string; cell: readonly [number, number] })[] = [];
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] !== INFOMARK_TYPE.TEXT || INFOMARK_CLASS[im.cls[i]!] !== 'locality' || !im.text[i]!.trim()) continue;
    marks.push({ ...at(im.x1[i]! / INFOMARK_SCALE + 0.5, im.y1[i]! / INFOMARK_SCALE, im.z1[i]!), text: im.text[i]!.trim(), cell: cellOf(map, i) });
  }
  // (Of all the file's marks: the maps of its places share it.)
  const im1 = (partOf(map)?.file ?? map).infomarks;
  const used = USED.get(map.names) ?? (yield* usedOf(map, im1.text.filter((t, i) => im1.type[i] === INFOMARK_TYPE.TEXT && INFOMARK_CLASS[im1.cls[i]!] === 'locality' && t.trim()).map((t) => t.trim())));
  USED.set(map.names, used);
  const near = yield* homesAt(map, marks);
  const homes = yield* homesAt(map, lands);
  const out: Name[] = [];
  const towns = new Map<string, { name: Name; homes: number }[]>();
  const note = (n: Name, twin?: Name, cell?: Name['cell']): Name => Object.assign(n, { hand: 'note', from: noteFrom(n.text), rank: 500, twin, cell });
  marks.forEach((m, i) => {
    const kind = placeKind(m.text, used, near[i]);
    const { cell, ...place } = m;
    const name: Name = { ...place, hand: 'town', from: kind === 'town' ? 5 : 14, to: 1e9, rank: kind === 'town' ? 10 : 300 };
    out.push(name);
    if (kind === 'note') return void note(name, undefined, cell);
    const [called, more] = parted(m.text);
    name.text = called;
    if (more) out.push(note({ ...name, y: name.y - 0.6, text: more }));
    // (Two altars are two altars.)
    const key = called.toLowerCase();
    if (kind === 'town') towns.set(key, [...(towns.get(key) ?? []), { name, homes: near[i]!.homes }]);
  });
  // (Two gates of one place, far from each other, have its name each.)
  const gates = gateMarks(map);
  const by = (n: Name): (typeof gates)[number] | undefined => gates.find((g) => Math.hypot(g.x - n.x, g.y - n.y) < 3);
  for (const [key, all] of towns) {
    // Where the houses are is the place itself: the others stand where one leaves the road for it.
    all.sort((a, b) => b.homes - a.homes);
    all.forEach(({ name }, i) => {
      const own = all.slice(0, i).find((q) => q.name.hand === 'town' && q.name.floor === name.floor && Math.hypot(q.name.x - name.x, q.name.y - name.y) < ONE_PLACE && !(by(name) && by(q.name) && by(name) !== by(q.name)));
      if (own) note(name, own.name);
    });
    lands.forEach((land, l) => {
      if (land.text.toLowerCase().replace(/^the /, '') !== key) return;
      for (const { name, homes: here } of all) {
        if (name.hand !== 'town' || name.floor !== land.floor || Math.hypot(name.x - land.x, name.y - land.y) >= ONE_PLACE * 1.5) continue;
        name.from = Math.max(name.from, land.to);
        // A town whose mark stands out by the road: nearer, the land's own name goes on where the houses are.
        if (land.hand !== 'land' || homes[l]!.homes < here + 0.3) continue;
        const own: Name = { ...land, hand: 'town', from: land.to, to: 1e9, rank: 10 };
        out.push(own);
        note(name, own);
      }
    });
  }
  return out;
}

/** Up to this rank: those that a place has first. */
const FIRST = 9;
/** Names of whole lands, and of places, rivers and notes, from the map's own marks. */
export function* namesOf(o: World, height: (x: number, y: number, floor: number) => number = (x, y) => heightAt(o, x, y)): Slow<Name[]> {
  const { map } = o;
  const place = (x: number, y: number, floor = 0): { x: number; y: number; z: number; floor: number } => ({ x, y, z: height(x, y, floor), floor });
  // (A place that is not on this map: its name is where one goes in.)
  const gates = gateMarks(map);
  const out: Name[] = (yield* landNames(map, (r) => inRock(o.inside[r]!))).map((land) => {
    const g = land.hand === 'land' ? gates.find((q) => q.name.toLowerCase() === land.text.toLowerCase()) : undefined;
    const n = g ? { ...land, x: g.x, y: g.y - 1.1 } : land;
    const at = place(n.x, n.y);
    return { ...n, ...at, z: at.z + (n.hand === 'realm' ? 1.5 : 0) };
  });
  out.push(...(yield* placesOf(map, out.slice(), place)));
  const im = map.infomarks;
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] !== INFOMARK_TYPE.TEXT) continue;
    const text = im.text[i]!.trim();
    if (!text) continue;
    const cls = INFOMARK_CLASS[im.cls[i]!];
    const at = place(im.x1[i]! / INFOMARK_SCALE + 0.5, im.y1[i]! / INFOMARK_SCALE, im.z1[i]!);
    if (cls === 'locality') continue;
    else if (cls === 'river') out.push({ ...at, text, hand: 'river', from: 7, to: 1e9, rank: 100 });
    else if (harmOf(text)) out.push({ ...at, text, hand: 'danger', from: HARM_FROM[harmOf(text)!], to: 1e9, rank: harmOf(text) === 'death' ? 4 : 30, cell: cellOf(map, i) });
    else if (cls === 'mob') out.push({ ...at, text, hand: 'mob', from: MOB_FROM, to: 1e9, rank: 400, cell: cellOf(map, i) });
    else out.push({ ...at, text, hand: 'note', from: noteFrom(text), to: 1e9, rank: text.length > 24 ? 700 : 500, cell: cellOf(map, i) });
  }
  yield;
  // Where one leaves a place that has a map of its own: once by each such room, on the side where the way goes, and after all others (a door there
  // keeps its name). Not a note within its square: there one's own icon would be over it just where it is wanted.
  const part = partOf(map);
  for (const e of part?.area?.place.named ?? []) {
    const r = map.extId.indexOf(e);
    if (r >= 0) out.push({ ...place(map.x[r]! + 0.5, map.y[r]! + 0.92, map.z[r]!), text: map.names[r]!, hand: 'town', from: 14, to: 1e9, rank: 20 });
  }
  const outs = new Set<string>();
  const told: { text: string; at: ReturnType<typeof place> }[] = [];
  for (const g of part?.area?.gates ?? []) {
    const text = outName(part!.file, g, part!.area!.place.name);
    if (outs.size === outs.add(`${g.inside} ${text}`).size) continue;
    // (north, south, east, west)
    // (Further off where a gate is drawn from within.)
    const by = part!.area!.place.deep ? 1.35 : 0.7;
    const [dx, dy] = [[0, by], [0, -by], [by, 0], [-by, 0]][g.dir] ?? [0, part!.area!.place.deep ? -0.55 : -0.3];
    const at = place(map.x[g.inside]! + 0.5 + dx!, map.y[g.inside]! + 0.5 + dy!, map.z[g.inside]!);
    // (Those that lie together say it once, and the others only that one goes out there, at the room's own edge. In the rock each has its gate.)
    const again = !part!.area!.place.deep && told.some((q) => q.text === text && q.at.floor === at.floor && Math.hypot(q.at.x - at.x, q.at.y - at.y) < TOGETHER);
    if (!again) told.push({ text, at });
    const edge = again && g.dir < 4 ? place(map.x[g.inside]! + 0.5 + dx! * 0.75, map.y[g.inside]! + 0.5 + dy! * 0.75, map.z[g.inside]!) : at;
    out.push({ ...edge, text: again ? OUTWARD[g.dir]! : text, hand: again ? 'way' : 'note', from: noteFrom(text), to: 1e9, rank: again ? 640 : 650 });
  }
  let n = 0;
  /** The names of doors there are, by the name: a door that both its rooms name, or two side by side, has it once. */
  const named = new Map<string, Name[]>();
  const edges = new Map<string, Name>();
  const D = [[0.5, 0.98], [0.5, 0.02], [0.98, 0.5], [0.02, 0.5], UP_AT, DOWN_AT] as const;
  for (const [slot, text] of map.doorNames) {
    if (++n % 1000 === 0) yield;
    const r = Math.floor(slot / DIR_COUNT);
    const d = slot % DIR_COUNT;
    if (d > 5) continue;
    const hidden = d < 4 ? (o.side[r * 4 + d]! & 7) === SIDE.HIDDEN : (map.doorFlags[slot]! & 1) !== 0;
    const at = place(map.x[r]! + D[d]![0], map.y[r]! + D[d]![1], map.z[r]!);
    const full = text + lockOf(map.doorFlags[slot]!);
    const same = named.get(text) ?? [];
    const near = same.find((q) => q.floor === at.floor && Math.hypot(q.x - at.x, q.y - at.y) < 1.1);
    const middle = [map.x[r]! + 0.5, map.y[r]! + 0.5];
    if (near && (near.joint || (near.text === full && (near.hand === 'hidden') === hidden))) {
      near.rooms!.push(...middle);
      continue;
    }
    const name: Name = { ...at, z: at.z + 0.25, text: full, hand: hidden ? 'hidden' : 'door', from: DOORS_FROM, to: 1e9, rank: hidden ? 90 : 600, rooms: middle };
    out.push(name);
    named.set(text, [...same, name]);
    // (Called one thing from here and another from there, or hidden or locked on one side only: who knows both sides is told all of it in one breath.)
    const edge = d < 4 ? `${map.z[r]} ${2 * map.x[r]! + [0, 0, 1, -1][d]!} ${2 * map.y[r]! + [1, -1, 0, 0][d]!}` : '', beyond = near ?? (edge ? edges.get(edge) : undefined);
    if (beyond && !beyond.joint) {
      const both = near ? (full.length > near.text.length ? full : near.text) : `${beyond.text} / ${full}`;
      const joint: Name = { ...name, x: near ? near.x : (name.x + beyond.x) / 2, y: near ? near.y : (name.y + beyond.y) / 2, text: both, hand: hidden || beyond.hand === 'hidden' ? 'hidden' : 'door', rank: Math.min(name.rank, beyond.rank) - 1, both: [beyond, name], rooms: undefined };
      name.joint = beyond.joint = joint;
      out.push(joint);
    } else if (edge && !beyond) edges.set(edge, name);
  }
  // A hidden door that the map has no name for: a small question mark on its bar says that it is not forgotten. (Who has only been on the one side is told what that side has.)
  for (let r = 0; r < map.roomCount; r++) for (let d = 0; d < 4; d++) {
    const slot = r * DIR_COUNT + d;
    if (!(map.doorFlags[slot]! & DOOR_FLAG.HIDDEN) || !(map.exitFlags[slot]! & EXIT_FLAG.DOOR) || map.doorNames.get(slot)) continue;
    const at = place(map.x[r]! + [0.5, 0.5, 1, 0][d]!, map.y[r]! + [1, 0, 0.5, 0.5][d]!, map.z[r]!), middle = [map.x[r]! + 0.5, map.y[r]! + 0.5];
    const edge = `${map.z[r]} ${2 * map.x[r]! + [0, 0, 1, -1][d]!} ${2 * map.y[r]! + [1, -1, 0, 0][d]!}`, beyond = edges.get(edge);
    if (beyond?.text === UNNAMED) beyond.rooms!.push(...middle);
    else {
      const name: Name = { ...at, text: UNNAMED, hand: 'hidden', from: UNNAMED_FROM, to: 1e9, rank: 620, rooms: middle, twin: beyond };
      out.push(name);
      if (!beyond) edges.set(edge, name);
    }
  }
  yield;
  for (const [text, [x, y]] of Object.entries(placeOf(map)?.titles ?? {})) {
    const own = out.find((n) => n.text === text && n.floor === 0);
    if (!own) continue;
    Object.assign(own, place(x, y));
    for (const n of out) if (n.text === `to ${text}`) n.twin = own;
  }
  yield;
  // (In a place in the rock some come before all others, and "areas" after them.)
  if (part?.area?.place.deep) for (const q of out) if (q.hand === 'town') {
    const i = part.area.place.first?.indexOf(q.text.toLowerCase()) ?? -1;
    q.rank = i >= 0 ? Math.min(FIRST, i + 1) : /\barea$/i.test(q.text) ? 320 : q.rank;
  }
  const { great = [], first = [] } = part?.area?.place ?? {};
  great.forEach(([room, text, west], i) => {
    const at: number[] = [];
    for (let r = 0; r < map.roomCount; r++) if (map.names[r] === room && map.z[r] === 0) at.push(r);
    if (!at.length) return;
    // (By the one that the others lie nearest round, or by its western end.)
    const far = (r: number): number => (west ? map.x[r]! : at.reduce((n, q) => n + Math.hypot(map.x[q]! - map.x[r]!, map.y[q]! - map.y[r]!), 0));
    const r = at.reduce((a, b) => (far(a) <= far(b) ? a : b));
    out.push({ ...place(map.x[r]! + 0.5, map.y[r]! + 0.5, 0), text, hand: 'town', from: i < GREATEST ? 0 : 7, to: FROM_AFAR, rank: first.length + 1 + i });
  });
  const gated = /gate|chamber/i;
  // (Those marks that come first, too; one that is called as a great hall waits until that has gone.)
  if (great.length) for (const q of out) if (q.hand === 'town' && q.to > FROM_AFAR) {
    if (first.includes(q.text.toLowerCase())) q.from = gated.test(q.text) ? 0 : 7;
    else if (great.some(([, t]) => t.toLowerCase() === q.text.toLowerCase())) q.from = FROM_AFAR;
  }
  return out.sort((a, b) => a.rank - b.rank);
}
/** The names of great halls are told up to so many CSS px a room: from there on the map's marks are; and so many of them from as far off as one can be. */
const FROM_AFAR = 14;
const GREATEST = 5;

/** Ways out of a place that lead to the same land and are so near each other (rooms) have its name once. */
const TOGETHER = 5;
/** An arrow stays by its room, CSS px. */
const NUDGED = [[0, 0], [0, 6], [0, -6], [6, 0], [-6, 0], [10, 0], [-10, 0]] as const;
/** For the others: N S E W U D. */
const OUTWARD = ['↑', '↓', '→', '←', '↗', '↘'] as const;

/** From further off than this (CSS px a room) all of a room in the rock is kept clear of names, and they are smaller; nearer, a name may lie on the walls. */
const ASIDE = 24;
/** So far (rooms) from its own place such a name's nearest edge may be, and those that come first when nothing nearer is free. */
const REACH = [2, 4] as const;
/** And so far at least, CSS px: from high up two rooms are nothing. */
const NEAR = [26, 46] as const;
/** Where a name half so wide may stand beside its own place, the nearest first (CSS px). */
export function asides(hw: number): (readonly [number, number])[] {
  const ys = [0];
  for (let y = 5; y < 300; y += y < 80 ? 5 : 14) ys.push(y, -y);
  const xs = [0, 0.25, 0.5, 0.75, 1].flatMap((u) => (u ? [u * (hw + 14), -u * (hw + 14)] : [0]));
  xs.push(hw + 40, -hw - 40);
  return ys.flatMap((y) => xs.map((x) => [x, y] as const)).sort((a, b) => Math.hypot(a[0] * 0.6, a[1]) - Math.hypot(b[0] * 0.6, b[1]));
}
/** Farther off, for a door of the very room one stands in: its name is told wherever there is room for it, beside the door before above it (CSS px). */
export const farByDoor = (s: number, up: number, half: number): (readonly [number, number])[] => [1, 1.8, 2.6, 3.4, 4.2].flatMap((k) =>
  [[half + 0.35 * s, k * up], [half + 0.35 * s, -k * up], [-half - 0.35 * s, k * up], [-half - 0.35 * s, -k * up], [0, -(k + 1.4) * up], [0, (k + 1.4) * up]] as const);
/** Where a door's name may stand, the best first: off the door itself, which lies in its line, and what stands on it: over it or under it, at the end of one that is seen on edge; then a little farther off, never so far that one could take it for another's, and nearer still away from the player (not `near`: there the bar alone will do). `s`: CSS px a room, `up`: its own height. */
export function byDoor({ x, y }: { x: number; y: number }, s: number, up: number, near = true, half = 0): (readonly [number, number])[] {
  // (In a side that goes east; else it goes north, or it lies in a floor.)
  const [u, v] = [x - Math.floor(x), y - Math.floor(y)], floor = u > 0.1 && u < 0.9 && v > 0.1 && v < 0.9, level = floor || Math.abs(u - 0.5) < 0.1;
  const d = floor ? 0.5 * up + 0.12 * s : level ? 0.5 * up + 0.05 * s : 0.5 * up + 0.21 * s;
  return (near ? [0, 0.6, 1.2, 1.9] : [0, 0.6, 1.2]).flatMap((k) => (level ? [-1, 1] : [1, -1]).flatMap((e) => [0, 0.32, -0.32, 0.62, -0.62].map((a) => [a * s, e * (d + k * up)] as const)))
    // (By a side that goes north also right beside it, half a name off, before it goes far up or down.)
    .concat(level || !half ? [] : [1, -1].map((e) => [e * (half + 0.10 * s + 3), 0] as const))
    .sort((a, b) => Math.hypot(a[0] * 0.8, a[1]) - Math.hypot(b[0] * 0.8, b[1]) || (level ? a[1] - b[1] : b[1] - a[1]));
}
/** A question mark stands on its door. */
const ON_IT = [[0, 0]] as const;
const LAYOUT = [[0, 2], [1, 2], [2, 1]] as const;
/** How many new names are written in one frame. */
const NEW = 5;

/** `at`, moved so that what goes `half` to each side of it is between the two (in the middle when it is wider). */
export const inside = (at: number, half: number, from: number, to: number): number => (to - from < 2 * Math.abs(half) ? (from + to) / 2 : Math.min(to - Math.abs(half), Math.max(from + Math.abs(half), at)));

/** How soon a name that makes way is at its new place: seen to go there (half a second), not to jump. */
const GLIDE = 5;
/** How far a name goes from its place to be whole in the picture, CSS px. */
const SLIDE = 56;

/** How large the great names are in a pane so wide (CSS px): 0.6 in the side column, whole from 1100. In steps, so that they are not all written again for each px. */
export const fitting = (w: number): number => Math.round(Math.min(1, Math.max(0.5, 0.6 + (w - 550) * 0.00073)) * 10) / 10;

/** For pictures (`names` of lab.json): the map's own names are left out, as if it had none. */
export const spoken = { on: true };

export class Labels {
  private readonly sheet: Sheet;
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly verts = new Floats();
  /** The frame's own tags, drawn by `front`. */
  private readonly tagVerts = new Floats();
  private names: Name[] = [];
  /** Those that are seen: how much, which of `places`, and how far that is from its own (CSS px, on its way there). */
  private seen = new Map<Name, { a: number; k: number; dx: number; dy: number; pale: boolean }>();
  /** Where in its square a note stands, and the scale that was found at. */
  private readonly stays = new Map<Name, { k: number; s: number }>();
  /** Where the frame's own were put last. */
  private stood = new Map<string, number>();
  /** What the pane writes over the map lies there (CSS px): the names under it fade. */
  under: { x: number; y: number; w: number; h: number } | null = null;
  /** The pane has a button there: names keep off it, as off a sign. */
  covered: { x: number; y: number; w: number; h: number } | null = null;
  /** Not all the names of the last picture are written yet. */
  late = false;
  private hands: Record<HandName, Hand> = HANDS;
  private pale: Record<HandName, Hand> = HANDS;
  private dark: Look['dark'];
  private within: Look['within'];
  private clear: Look['clear'];
  private fit = false;
  private drawn: { key: string; halls: Taken } | null = null;
  private readonly beside = new Map<number, ReturnType<typeof asides>>();
  /** The rooms of a place in the rock (x, y), or null on any other map. */
  private halls: readonly (readonly [number, number])[] | null = null;
  private tone: Look['tone'];
  private firm: Look['firm'];

  constructor(private readonly gl: GL, drawing: Drawing) {
    this.sheet = new Sheet(gl, drawing);
    this.prog = new Program(gl, 'names', /* glsl */ `#version 300 es
layout(location = 0) in vec2 aPx;
layout(location = 1) in vec2 aUv;
layout(location = 2) in float aSeen;
uniform vec2 uSize;
out vec3 vUv;
void main() {
  vUv = vec3(aUv / ${SHEET}.0, aSeen);
  gl_Position = vec4(aPx.x / uSize.x * 2.0 - 1.0, 1.0 - aPx.y / uSize.y * 2.0, 0.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec3 uTone;
uniform float uFirm;
in vec3 vUv;
out vec4 o;
void main() {
  o = texture(uTex, vUv.xy) * vec4(uTone, 1.0);
  o.a = min(1.0, o.a * (1.0 + uFirm));
  o *= vUv.z;
}`);
    this.mesh = new Mesh(gl, LAYOUT, new Float32Array(0));
  }
  /** The player's own room, or null: only near them are doors named while rooms are small. */
  you: readonly [x: number, y: number] | null = null;
  *setWorld(o: World, height?: (x: number, y: number, floor: number) => number, look: Look = {}): Slow {
    this.names = (yield* namesOf(o, height)).filter((n) => spoken.on && (look.unnamed || n.text !== UNNAMED));
    if (look.low) for (const n of this.names) if ((n.hand === 'door' || n.hand === 'hidden') && n.text !== UNNAMED) n.z -= 0.25;
    const place = partOf(o.map)?.area?.place;
    const mid = (r: number): readonly [number, number] => [o.map.x[r]! + 0.5, o.map.y[r]! + 0.5];
    const kept = (place?.keeps ?? []).map(([e, x, y]) => [o.map.extId.indexOf(e), x, y] as const).filter(([r]) => r >= 0);
    this.halls = place?.deep ? [...Array.from({ length: o.map.roomCount }, (_, r) => mid(r)), ...kept.map(([r, x, y]) => [mid(r)[0] + x, mid(r)[1] + y] as const)] : null;
    this.hands = { ...HANDS, ...look.hands };
    this.pale = { ...this.hands, ...look.pale };
    this.dark = look.dark;
    this.within = look.within;
    this.clear = look.clear;
    this.fit = look.fit ?? false;
    this.tone = look.tone;
    this.firm = look.firm;
    this.drawn = null;
    this.seen.clear();
    this.stays.clear();
  }

  /**
   * Writes the names over the picture (premultiplied blending, no depth).
   * `tags` come first, and are drawn by `front`; `hush` 0..1 dims the map's own; `busy`: where tokens and
   * signs are, which no name covers: it goes beside them, and stays there, or fades; `quiet`: how much of
   * the land's own is seen from another layer (0: none). True: some are still coming or going.
   */
  draw(cam: Camera, tags: readonly Tag[], dt: number, hush = 1, layer = 0, fog: { at(x: number, y: number): number } | null = null, busy = new Taken(), quiet = 0): boolean {
    const { gl, sheet } = this;
    const { dpr } = cam;
    const fit = this.fit ? fitting(cam.w) : 1;
    const s = cam.scale;
    let on = false;
    let made = 0;
    const turned = sheet.turned;
    this.verts.clear();
    this.tagVerts.clear();
    const put = (w: Written, x: number, y: number, a: number, to = this.verts): void => {
      // On whole dots, so that it is sharp.
      const l = Math.round(x * dpr - w.w / 2);
      const t = Math.round(y * dpr - w.h / 2);
      const [r, b] = [l + w.w, t + w.h];
      const [u, v, p, q] = [w.x, w.y, w.x + w.w, w.y + w.h];
      to.push(l, t, u, v, a, r, t, p, v, a, r, b, p, q, a, l, t, u, v, a, r, b, p, q, a, l, b, u, q, a);
    };
    const write = (text: string, hand: HandName, pale = false): Written | null => {
      const own = (pale ? this.pale : this.hands)[hand];
      const h = this.halls && hand === 'town' && s < ASIDE ? { ...own, size: Math.round(own.size * 0.85) } : (hand === 'hidden' || hand === 'door') && s < CLOSE ? { ...own, size: own.size * 0.86, rim: own.rim * 0.9 } : fit < 1 && (hand === 'land' || hand === 'realm') ? { ...own, size: own.size * fit, rim: own.rim * (0.4 + 0.6 * fit) } : own;
      const key = `${hand}|${h.ink}|${h.size}|${dpr}|${text}`;
      if (!sheet.has(key) && ++made > NEW) {
        on = true;
        return null;
      }
      return sheet.get(key, text, h, dpr);
    };
    const now = new Map<string, number>();
    for (const t of tags) {
      const w = write(t.text, t.hand);
      if (!w) continue;
      // One where another is goes above it. (Their boxes have some air in them.)
      const [hw, hh] = [w.w / dpr / 2, w.h / dpr / 2 - 5];
      const beside = hw + (t.r ?? 0) + 3;
      const at = [[0, 0], ...(t.r ? [[beside, t.r + 6], [-beside, t.r + 6]] : []), ...[1, 2, 3, 4, 5, 6].map((i) => [0, -13 * i]), ...[7, 8, 9, 10].flatMap((i) => [[beside, -13 * (i - 7)], [-beside, -13 * (i - 7)], [0, -13 * i]])] as [number, number][];
      const free = ([dx, dy]: [number, number], air = 0): boolean => busy.free(t.x + dx - hw - air, t.y + dy - hh - air, t.x + dx + hw + air, t.y + dy + hh + air);
      const was = this.stood.get(t.text);
      const k = t.still || free(at[0]!, 6) ? 0 : was !== undefined && at[was] && free(at[was], -1) ? was : at.findIndex((q) => free(q));
      // (It covers no sign, a death trap's least of all: it waits.)
      if (k < 0) continue;
      now.set(t.text, k);
      const [x, y] = [t.x + at[k]![0], t.y + at[k]![1]];
      put(w, x, y, 1, this.tagVerts);
      busy.add(x - hw, y - hh, x + hw, y + hh);
    }
    this.stood = now;
    const box = cam.bounds(1200);
    const edge = this.within?.();
    const { covered } = this;
    if (covered) busy.add(covered.x, covered.y, covered.x + covered.w, covered.y + covered.h);
    const kept = this.clear?.();
    if (kept) {
      const at = [[0, 1], [2, 1], [0, 3], [2, 3]].map(([i, j]) => cam.project(kept[i!]!, kept[j!]!, 0.1));
      if (at.every((q) => q)) busy.add(Math.min(...at.map((q) => q!.x)), Math.min(...at.map((q) => q!.y)), Math.max(...at.map((q) => q!.x)), Math.max(...at.map((q) => q!.y)));
    }
    // (In the rock: the halls are what one looks at, and no name is written over them.)
    const halls = this.halls ? this.hallsIn(cam, this.halls, box) : null;
    const told = new Set<string>();
    for (const n of this.names) {
      const had = this.seen.get(n);
      let a = had?.a ?? 0;
      let want = 0;
      let [k, dx, dy, tx, ty] = [had?.k ?? 0, had?.dx ?? 0, had?.dy ?? 0, 0, 0];
      let p: { x: number; y: number; d: number } | null = null;
      let w: Written | null = null;
      let pale = had?.pale ?? false;
      // (A name in the fog is not told.)
      const much = (n.twin && (this.seen.get(n.twin)?.a ?? 0) > 0) || (halls && s < ASIDE && told.has(n.text.toLowerCase())) || ((n.hand === 'door' || n.hand === 'hidden') && !doorTold(s, this.you ? Math.hypot(n.x - this.you[0], n.y - this.you[1]) : Infinity, n.hand === 'hidden')) || (n.joint && (this.seen.get(n.joint)?.a ?? 0) > 0) ? 0 : n.floor === layer ? 1 : n.floor === 0 ? quiet : 0;
      if (much > 0 && known(n, fog) && s >= n.from * (AT_ONCE.has(n.hand) ? 1 : 0.92) && s < n.to && n.x > box.minX - 2 && n.x < box.maxX + 2 && n.y > box.minY - 2 && n.y < box.maxY + 2) {
        p = cam.project(n.x, n.y, n.z * cam.lift + 0.1);
        if (p && p.x > -90 && p.x < cam.w + 90 && p.y > -16 && p.y < cam.h + 16 && (AT_ONCE.has(n.hand) || cam.scaleAt(p.d) >= n.from)) {
          const great = n.hand === 'land' || n.hand === 'realm';
          const half = (n.text.length * this.hands[n.hand].size * (great ? 0.5 * fit : 0.28)) / cam.scaleAt(p.d);
          const [rx, ry] = [cam.right[0]! * half, cam.right[1]! * half];
          let [x0, y0] = [n.x, n.y];
          if (edge && great) {
            [x0, y0] = [inside(x0, rx, edge[0], edge[2]), inside(y0, ry, edge[1], edge[3])];
            if (x0 !== n.x || y0 !== n.y) p = cam.project(x0, y0, n.z * cam.lift + 0.1) ?? p;
          }
          const was = had?.pale ?? false;
          pale = this.dark?.(x0, y0, rx, ry, n.floor, was) ?? false;
          w = write(n.text, n.hand, pale);
          // (The other letters are not written yet: those there are, meanwhile.)
          if (!w && had && was !== pale) w = write(n.text, n.hand, (pale = was));
          // (One whose own place is outside waits, and so does one that would go far from it to be whole.)
          const here = (p.x > 0 && p.x < cam.w && p.y > 0 && p.y < cam.h);
          if (w && n.cell && (n.hand !== 'danger' && n.hand !== 'mob' || s >= TIGHT)) {
            const spot = this.inCell(n, n.cell, w, cam, s, busy, halls);
            if (spot) {
              [p, want, dx, dy] = [{ ...p, x: spot[0], y: spot[1] }, spot[2] ? much : 0, 0, 0];
            }
          } else if (w && here) {
            const door = n.hand === 'door' || n.hand === 'hidden';
            const pad = n.hand === 'land' || n.hand === 'realm' ? 10 : 2;
            const [hw, hh] = n.hand === 'way' ? [7, 9] : [w.w / dpr / 2 + pad, w.h / dpr / 2 - (door ? 4 : 0)];
            // (The letters of a door's name stand close to it: they have air above and below them.)
            const [up, side] = [door ? 0.66 * (w.h / dpr) : w.h / dpr + 1, hw + 14];
            const off = halls && !great && n.hand !== 'door' && n.hand !== 'hidden' ? halls : null;
            let reach = Math.max(REACH[0] * s, NEAR[0]);
            // (The letters have air above and below them.)
            const low = s < ASIDE ? 8 : 5;
            if (off && !this.beside.has(hw)) this.beside.set(hw, asides(hw));
            const places: readonly (readonly [number, number])[] = n.hand === 'way' ? NUDGED : n.text === UNNAMED ? ON_IT : door ? byDoor(n, s, up, s >= 70 || (!!this.you && Math.hypot(n.x - this.you[0], n.y - this.you[1]) <= NEAR_DOORS), hw).concat(this.you && Math.hypot(n.x - this.you[0], n.y - this.you[1]) < 0.75 ? farByDoor(s, up, hw) : []) : off ? this.beside.get(hw)! : [[0, 0], [0, -up], [0, up], [side, 0], [-side, 0], [side, up / 2], [-side, up / 2], [side, -up / 2], [-side, -up / 2], [0, -1.5 * up], [0, 1.5 * up], [0, -2.2 * up], [0, 2.2 * up], [0, -3 * up], [0, 3 * up], [0, -4 * up], [0, 4 * up], [0, -5 * up], [0, 5 * up]];
            // (Further off only where that is still by the place: a town among its signs has its name at its edge.)
            const by = (i: number): boolean => off ? Math.hypot(Math.max(0, Math.abs(places[i]![0]) - hw), Math.max(0, Math.abs(places[i]![1]) - hh)) <= reach : i < 11 || n.hand === 'door' || n.hand === 'hidden' || (n.rank <= 10 && Math.abs(places[i]![1]) < 6 * s);
            const own = p;
            if (!great || this.fit) p = { ...p, x: inside(p.x, hw - 4, 0, cam.w), y: inside(p.y, hh - 2, 0, cam.h) };
            const { x, y } = p;
            const k0 = 1 / cam.scaleAt(p.d);
            const onIt = (i: number): boolean => {
              if (!edge || !great || !places[i]![0]) return true;
              const [u, v] = [x0 + cam.right[0]! * places[i]![0] * k0, y0 + cam.right[1]! * places[i]![0] * k0];
              return Math.abs(inside(u, rx, edge[0], edge[2]) - u) < 0.01 && Math.abs(inside(v, ry, edge[1], edge[3]) - v) < 0.01;
            };
            const whole = (i: number): boolean => (great && !this.fit) || ((great || Math.abs(x + places[i]![0] - own.x) < Math.max(SLIDE, places[i]![0] && side + 1)) && Math.abs(x + places[i]![0] - cam.w / 2) <= cam.w / 2 - hw + 5 && Math.abs(y + places[i]![1] - cam.h / 2) <= cam.h / 2 - hh + 1);
            const free = (i: number, air: number): boolean => by(i) && onIt(i) && whole(i) && busy.free(x + places[i]![0] - hw - air, y + places[i]![1] - hh - air, x + places[i]![0] + hw + air, y + places[i]![1] + hh + air) && (!off || off.free(x + places[i]![0] - hw + 3, y + places[i]![1] - hh + low, x + places[i]![0] + hw - 3, y + places[i]![1] + hh - low));
            // (Where it stood it stays as long as it can: nothing jumps about as one turns.)
            let at = free(0, 8) ? 0 : had && k < places.length && free(k, -2) ? k : places.findIndex((_, i) => free(i, had ? 2 : 1));
            if (at < 0 && off && n.rank <= FIRST && n.to > FROM_AFAR) {
              reach = Math.max(REACH[1] * s, NEAR[1]);
              at = had && k < places.length && free(k, -6) ? k : places.findIndex((_, i) => free(i, -5));
            }
            if (at >= 0) {
              [want, k] = [much, at];
              [tx, ty] = places[at]!;
              if (!had) [dx, dy] = [tx, ty];
              busy.add(x + tx - hw, y + ty - hh, x + tx + hw, y + ty + hh);
              if (halls) told.add(n.text.toLowerCase());
            } else [tx, ty] = [dx, dy];
          }
        }
      }
      const { under } = this;
      if (want && under && p && w) {
        const [x, y, hw, hh] = [p.x + tx, p.y + ty, w.w / dpr / 2 - 3, w.h / dpr / 2 - 4];
        if (x + hw > under.x && x - hw < under.x + under.w && y + hh > under.y && y - hh < under.y + under.h) want = 0;
      }
      if (want === 0 && a === 0) continue;
      a = closer(a, want, dt);
      if (a !== want) on = true;
      if (a === 0 || !p || !w) this.seen.delete(n);
      else {
        const go = Math.hypot(tx - dx, ty - dy) < 0.4 ? 1 : 1 - Math.exp(-dt * GLIDE);
        [dx, dy] = [dx + (tx - dx) * go, dy + (ty - dy) * go];
        if (go < 1) on = true;
        this.seen.set(n, { a, k, dx, dy, pale });
        // (Whole within some three rooms of the player, quieter farther off, but on snow, where they would be lost; danger never.)
        const far = (n.hand === 'hidden' || n.hand === 'door') && this.you ? 1 - (pale ? 0.10 : 0.16) * Math.min(1, Math.max(0, (Math.hypot(n.x - this.you[0], n.y - this.you[1]) - 3) / 3)) : 1;
        put(w, p.x + dx, p.y + dy, a * hush * far);
      }
    }
    this.late = made > NEW || sheet.turned !== turned;
    if (sheet.turned !== turned) return true;
    this.show(cam, this.verts);
    return on;
  }
  /** Where on the screen the halls are; kept for as long as nothing moves. */
  private hallsIn(cam: Camera, rooms: readonly (readonly [number, number])[], box: ReturnType<Camera['bounds']>): Taken {
    const s = cam.scale;
    const [o, i, j] = [[0, 0], [1, 0], [0, 1]].map(([u, v]) => cam.project(cam.x + u!, cam.y + v!, 0));
    const key = `${cam.x},${cam.y},${cam.w},${cam.h},${s},${o?.x},${o?.y},${i?.x},${i?.y},${j?.x},${j?.y}`;
    if (this.drawn?.key === key) return this.drawn.halls;
    const up = o && cam.project(cam.x - cam.right[1]!, cam.y + cam.right[0]!, 0);
    const flat = s < ASIDE || !o || !up ? 1 : Math.min(1, Math.abs(up.y - o.y) / cam.scaleAt(o.d));
    const halls = new Taken();
    for (const [x, y] of rooms) {
      if (x < box.minX - 1 || x > box.maxX + 1 || y < box.minY - 1 || y > box.maxY + 1) continue;
      const q = cam.project(x, y, 0);
      if (!q || q.x < -s || q.x > cam.w + s || q.y < -s || q.y > cam.h + s) continue;
      // (Nearer, only its floor, as flat as it is seen.)
      const r = cam.scaleAt(q.d) * (s < ASIDE ? 0.47 : 0.40);
      const high = r * flat;
      halls.add(q.x - r, q.y - high, q.x + r, q.y + high);
    }
    this.drawn = { key, halls };
    return halls;
  }
  /** Where a note stands in its square, and whether it can be seen there now: whole, and off the signs. */
  private inCell(n: Name, [x, y]: readonly [number, number], w: Written, cam: Camera, s: number, busy: Taken, halls: Taken | null): [number, number, boolean] | null {
    const z = n.z * cam.lift + 0.1;
    // (The letters have some air about them.)
    const [hw, hh] = [w.w / cam.dpr / 2, w.h / cam.dpr / 2 - 7];
    const short = n.text.length <= SHORT;
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => cam.project(x + i!, y + j!, z));
    if (corners.some((q) => !q)) return null;
    const [xs, ys] = [corners.map((q) => q!.x), corners.map((q) => q!.y)];
    const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const at = (k: number): { x: number; y: number } | null => {
      const q = cam.project(short ? x + IN_CELL[k]![0] : n.x, y + IN_CELL[k]![1], z);
      // (In a corner, and yet within the room.)
      return q && short && k > 0 ? { x: inside(q.x, hw, l - 2, r + 2), y: inside(q.y, hh, t - 1, b + 1) } : q;
    };
    const fits = (k: number): boolean => {
      const q = at(k);
      if (!q || q.y - hh < t - 2 || q.y + hh > b + 2 || (short && (q.x - hw < l - 2 || q.x + hw > r + 2))) return false;
      return q.x - hw >= 0 && q.x + hw <= cam.w && q.y - hh >= 0 && q.y + hh <= cam.h && busy.free(q.x - hw, q.y - hh, q.x + hw, q.y + hh) && (short || n.rank < 700 || !halls || halls.free(q.x - hw, q.y - hh, q.x + hw, q.y + hh));
    };
    let stay = this.stays.get(n);
    let ok = stay !== undefined && fits(stay.k);
    // (Nearer there is more room: where it could stand from afar it can stand there too, but for a sign that has come.)
    if (!ok && (!stay || s > stay.s * 1.02)) {
      const k = IN_CELL.findIndex((_, i) => (short || i < 3) && fits(i));
      if (k >= 0) {
        this.stays.set(n, (stay = { k, s }));
        ok = true;
      }
    }
    const q = stay && at(stay.k);
    if (!q) return null;
    if (ok) busy.add(q.x - hw, q.y - hh, q.x + hw, q.y + hh);
    return [q.x, q.y, ok];
  }
  /** The tags of the last `draw`, over what has been drawn since. */
  front(cam: Camera): void {
    this.show(cam, this.tagVerts);
  }
  private show(cam: Camera, v: Floats): void {
    const { gl } = this;
    if (!v.n) return;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w * cam.dpr, cam.h * cam.dpr).set('uTone', ...(this.tone?.() ?? [1, 1, 1])).set('uFirm', this.firm?.() ?? 0).tex('uTex', 0, this.sheet.tex);
    this.mesh.put(v.data).draw();
  }
  dispose(): void {
    this.sheet.dispose();
    this.prog.dispose();
    this.mesh.dispose();
  }
}
