// The names on the map in 3D: written once each into a sheet of pictures
// (host.drawing in the app, in Cinzel and Hack), then set flat on the picture
// where their places are. Those that matter less give way to those that
// matter more, and come and go softly.

import { DIR_COUNT, DOOR_FLAG, INFOMARK_CLASS, INFOMARK_SCALE, INFOMARK_TYPE, type MapData } from '../../../src/map/model';
import type { Camera } from './camera';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import { type Used, homesAt, parted, placeKind, usedOf } from './place-names';
import type { Slow } from './slow';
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
  someone: { font: 'Hack', size: 11, bold: true, ink: '#ffffff', halo: NIGHT, rim: 3 },
} as const satisfies Record<string, Hand>;
export type HandName = keyof typeof HANDS;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SHEET = 2048;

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
}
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
const USED = new WeakMap<MapData, Used>();
/** Marks of the same name so near each other (rooms) are of one place. */
const ONE_PLACE = 40;
const cellOf = (map: MapData, i: number): readonly [number, number] => [Math.floor(map.infomarks.x1[i]! / INFOMARK_SCALE), Math.floor(map.infomarks.y1[i]! / INFOMARK_SCALE)];
/** A note so short is to be whole within its square, others only as high as it. */
const SHORT = 6;
const noteFrom = (text: string): number => (text.length > SHORT ? 24 : 28);
/** Where in its square a note may stand (shares of it), the best first: the first that no sign has is its place from then on. */
const IN_CELL = [[0.5, 0.5], [0.5, 0.2], [0.5, 0.8], [0.86, 0.14], [0.86, 0.86], [0.14, 0.14], [0.14, 0.86], [0.86, 0.5], [0.14, 0.5]] as const;
/** These come all at once, wherever in the picture: the others where the picture is near enough. */
const AT_ONCE: ReadonlySet<HandName> = new Set(['realm', 'land', 'town', 'door', 'hidden']);
/** Door names from so many px a room. */
const DOORS_FROM = 40;
/** The map's marks of places, as names; those that say what a land's name says give way to it. */
function* placesOf(map: MapData, lands: readonly Name[], at: (x: number, y: number, floor: number) => Pick<Name, 'x' | 'y' | 'z' | 'floor'>): Slow<Name[]> {
  const im = map.infomarks;
  const marks: (ReturnType<typeof at> & { text: string; cell: readonly [number, number] })[] = [];
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] !== INFOMARK_TYPE.TEXT || INFOMARK_CLASS[im.cls[i]!] !== 'locality' || !im.text[i]!.trim()) continue;
    marks.push({ ...at(im.x1[i]! / INFOMARK_SCALE + 0.5, im.y1[i]! / INFOMARK_SCALE, im.z1[i]!), text: im.text[i]!.trim(), cell: cellOf(map, i) });
  }
  const used = USED.get(map) ?? (yield* usedOf(map, marks.map((m) => m.text)));
  USED.set(map, used);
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
  for (const [key, all] of towns) {
    // Where the houses are is the place itself: the others stand where one leaves the road for it.
    all.sort((a, b) => b.homes - a.homes);
    all.forEach(({ name }, i) => {
      const own = all.slice(0, i).find((q) => q.name.hand === 'town' && q.name.floor === name.floor && Math.hypot(q.name.x - name.x, q.name.y - name.y) < ONE_PLACE);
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

/** Names of whole lands, and of places, rivers and notes, from the map's own marks. */
export function* namesOf(o: World, height: (x: number, y: number, floor: number) => number = (x, y) => heightAt(o, x, y)): Slow<Name[]> {
  const { map } = o;
  const place = (x: number, y: number, floor = 0): { x: number; y: number; z: number; floor: number } => ({ x, y, z: height(x, y, floor), floor });
  const out: Name[] = (yield* landNames(map, (r) => inRock(o.inside[r]!))).map((n) => {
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
    else if (cls === 'mob') out.push({ ...at, text, hand: 'mob', from: 20, to: 1e9, rank: 400, cell: cellOf(map, i) });
    else out.push({ ...at, text, hand: 'note', from: noteFrom(text), to: 1e9, rank: text.length > 24 ? 700 : 500, cell: cellOf(map, i) });
  }
  yield;
  let n = 0;
  /** The names of doors there are, by the name: a door that both its rooms name, or two side by side, has it once. */
  const named = new Map<string, Name[]>();
  const D = [[0.5, 0.98], [0.5, 0.02], [0.98, 0.5], [0.02, 0.5], [0.5, 0.62], [0.5, 0.38]] as const;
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
    if (near) {
      // (What either side knows is said.)
      if (hidden) near.hand = 'hidden';
      if (full.length > near.text.length) near.text = full;
      continue;
    }
    const name: Name = { ...at, z: at.z + 0.25, text: full, hand: hidden ? 'hidden' : 'door', from: DOORS_FROM, to: 1e9, rank: 600 };
    out.push(name);
    named.set(text, [...same, name]);
  }
  yield;
  return out.sort((a, b) => a.rank - b.rank);
}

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
  /** Not all the names of the last picture are written yet. */
  late = false;
  private hands: Record<HandName, Hand> = HANDS;
  private pale: Record<HandName, Hand> = HANDS;
  private dark: Look['dark'];
  private within: Look['within'];
  private clear: Look['clear'];
  private fit = false;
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
  *setWorld(o: World, height?: (x: number, y: number, floor: number) => number, look: Look = {}): Slow {
    this.names = yield* namesOf(o, height);
    this.hands = { ...HANDS, ...look.hands };
    this.pale = { ...this.hands, ...look.pale };
    this.dark = look.dark;
    this.within = look.within;
    this.clear = look.clear;
    this.fit = look.fit ?? false;
    this.tone = look.tone;
    this.firm = look.firm;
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
      const h = fit < 1 && (hand === 'land' || hand === 'realm') ? { ...own, size: own.size * fit, rim: own.rim * (0.4 + 0.6 * fit) } : own;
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
    const s = cam.scale;
    const box = cam.bounds(1200);
    const edge = this.within?.();
    const kept = this.clear?.();
    if (kept) {
      const at = [[0, 1], [2, 1], [0, 3], [2, 3]].map(([i, j]) => cam.project(kept[i!]!, kept[j!]!, 0.1));
      if (at.every((q) => q)) busy.add(Math.min(...at.map((q) => q!.x)), Math.min(...at.map((q) => q!.y)), Math.max(...at.map((q) => q!.x)), Math.max(...at.map((q) => q!.y)));
    }
    for (const n of this.names) {
      const had = this.seen.get(n);
      let a = had?.a ?? 0;
      let want = 0;
      let [k, dx, dy, tx, ty] = [had?.k ?? 0, had?.dx ?? 0, had?.dy ?? 0, 0, 0];
      let p: { x: number; y: number; d: number } | null = null;
      let w: Written | null = null;
      let pale = had?.pale ?? false;
      // (A name in the fog is not told.)
      const much = n.twin && (this.seen.get(n.twin)?.a ?? 0) > 0 ? 0 : n.floor === layer ? 1 : n.floor === 0 ? quiet : 0;
      if (much > 0 && (!fog || fog.at(n.x, n.y) > 0.55) && s >= n.from * (AT_ONCE.has(n.hand) ? 1 : 0.92) && s < n.to && n.x > box.minX - 2 && n.x < box.maxX + 2 && n.y > box.minY - 2 && n.y < box.maxY + 2) {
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
          if (w && n.cell) {
            const spot = this.inCell(n, n.cell, w, cam, s, busy);
            if (spot) {
              [p, want, dx, dy] = [{ ...p, x: spot[0], y: spot[1] }, spot[2] ? much : 0, 0, 0];
            }
          } else if (w && here) {
            const pad = n.hand === 'land' || n.hand === 'realm' ? 10 : 2;
            const [hw, hh] = [w.w / dpr / 2 + pad, w.h / dpr / 2];
            const [up, side] = [w.h / dpr + 1, hw + 14];
            const places = [[0, 0], [0, -up], [0, up], [side, 0], [-side, 0], [side, up / 2], [-side, up / 2], [side, -up / 2], [-side, -up / 2], [0, -1.5 * up], [0, 1.5 * up], [0, -2.2 * up], [0, 2.2 * up], [0, -3 * up], [0, 3 * up], [0, -4 * up], [0, 4 * up], [0, -5 * up], [0, 5 * up]] as const;
            // (Further off only where that is still by the place: a town among its signs has its name at its edge.)
            const by = (i: number): boolean => i < 11 || (n.rank <= 10 && Math.abs(places[i]![1]) < 6 * s);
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
            const free = (i: number, air: number): boolean => by(i) && onIt(i) && whole(i) && busy.free(x + places[i]![0] - hw - air, y + places[i]![1] - hh - air, x + places[i]![0] + hw + air, y + places[i]![1] + hh + air);
            // (Where it stood it stays as long as it can: nothing jumps about as one turns.)
            const at = free(0, 8) ? 0 : had && free(k, -2) ? k : places.findIndex((_, i) => free(i, had ? 2 : 1));
            if (at >= 0) {
              [want, k] = [much, at];
              [tx, ty] = places[at]!;
              if (!had) [dx, dy] = [tx, ty];
              busy.add(x + tx - hw, y + ty - hh, x + tx + hw, y + ty + hh);
            } else [tx, ty] = [dx, dy];
          }
        }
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
        put(w, p.x + dx, p.y + dy, a * hush);
      }
    }
    this.late = made > NEW || sheet.turned !== turned;
    if (sheet.turned !== turned) return true;
    this.show(cam, this.verts);
    return on;
  }
  /** Where a note stands in its square, and whether it can be seen there now: whole, and off the signs. */
  private inCell(n: Name, [x, y]: readonly [number, number], w: Written, cam: Camera, s: number, busy: Taken): [number, number, boolean] | null {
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
      return q.x - hw >= 0 && q.x + hw <= cam.w && q.y - hh >= 0 && q.y + hh <= cam.h && busy.free(q.x - hw, q.y - hh, q.x + hw, q.y + hh);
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
