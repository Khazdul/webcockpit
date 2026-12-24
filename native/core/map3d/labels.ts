// The names on the map in 3D: written once each into a sheet of pictures
// (host.drawing in the app, in Cinzel and Hack), then set flat on the picture
// where their places are. Those that matter less give way to those that
// matter more, and come and go softly.

import { DIR_COUNT, DOOR_FLAG, INFOMARK_CLASS, INFOMARK_SCALE, INFOMARK_TYPE } from '../../../src/map/model';
import type { Camera } from './camera';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import type { Slow } from './slow';
import type { Look } from './style';
import { type World, LAYER_STEP, SIDE, heightAt, inRock } from './world';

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
interface Name {
  x: number;
  y: number;
  z: number;
  /** The layer it is on. */
  floor: number;
  text: string;
  hand: HandName;
  /** Seen from this many CSS px a room, to this many. */
  from: number;
  to: number;
  /** The least matters most. */
  rank: number;
}
/** A name of this frame: where in the picture (CSS px, its middle), already decided. */
export interface Tag {
  x: number;
  y: number;
  text: string;
  hand: HandName;
}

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

/** Names of whole lands, from the rooms' areas, and of places, rivers and notes, from the map's own marks. */
export function* namesOf(o: World, height: (x: number, y: number, floor: number) => number = (x, y, floor) => heightAt(o, x, y) + floor * LAYER_STEP): Slow<Name[]> {
  const { map } = o;
  const out: Name[] = [];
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
  const place = (x: number, y: number, floor = 0): { x: number; y: number; z: number; floor: number } => ({ x, y, z: height(x, y, floor), floor });
  for (const [text, s] of areas) {
    if (s.n < 10 || /^the (Old East Road|Road to)/.test(text)) continue;
    out.push({ ...place(s.x / s.n + 0.5, s.y / s.n + 0.5), text: text.replace(/^the /, ''), hand: 'land', from: REALMS.some(([n]) => n.endsWith(text.replace(/^the /i, ''))) ? 5.5 : 0, to: 13, rank: -s.n });
  }
  // The great names, where the rooms that speak of them lie, for the whole land in one view.
  for (const [text, of] of REALMS) {
    const at: number[] = [];
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 4096 === 0) yield;
      if (map.z[r] === 0 && !inRock(o.inside[r]!) && of.test(map.names[r]!)) at.push(r);
    }
    if (at.length < 4) continue;
    const mid = (v: Int32Array): number => at.map((r) => v[r]!).sort((a, b) => a - b)[at.length >> 1]!;
    const mark = place(mid(map.x) + 0.5, mid(map.y) + 0.5);
    out.push({ ...mark, z: mark.z + 1.5, text, hand: 'realm', from: 0, to: 5.5, rank: -1e6 - at.length });
  }
  const im = map.infomarks;
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] !== INFOMARK_TYPE.TEXT) continue;
    const text = im.text[i]!.trim();
    if (!text) continue;
    const cls = INFOMARK_CLASS[im.cls[i]!];
    const at = place(im.x1[i]! / INFOMARK_SCALE + 0.5, im.y1[i]! / INFOMARK_SCALE, im.z1[i]!);
    const minor = /altar|maze|jail|^MAHAL|WAY$|AREA$|STAIR|zone|area/i.test(text);
    if (cls === 'locality') out.push({ ...at, text, hand: 'town', from: minor ? 14 : 5, to: 1e9, rank: minor ? 300 : 10 });
    else if (cls === 'river') out.push({ ...at, text, hand: 'river', from: 7, to: 1e9, rank: 100 });
    else if (cls === 'mob') out.push({ ...at, text, hand: 'mob', from: 20, to: 1e9, rank: 400 });
    else out.push({ ...at, text, hand: 'note', from: 24, to: 1e9, rank: text.length > 24 ? 700 : 500 });
  }
  yield;
  let n = 0;
  const D = [[0.5, 0.98], [0.5, 0.02], [0.98, 0.5], [0.02, 0.5], [0.5, 0.62], [0.5, 0.38]] as const;
  for (const [slot, text] of map.doorNames) {
    if (++n % 1000 === 0) yield;
    const r = Math.floor(slot / DIR_COUNT);
    const d = slot % DIR_COUNT;
    if (d > 5) continue;
    const hidden = d < 4 ? (o.side[r * 4 + d]! & 7) === SIDE.HIDDEN : (map.doorFlags[slot]! & 1) !== 0;
    const at = place(map.x[r]! + D[d]![0], map.y[r]! + D[d]![1], map.z[r]!);
    out.push({ ...at, z: at.z + 0.25, text: text + lockOf(map.doorFlags[slot]!), hand: hidden ? 'hidden' : 'door', from: 46, to: 1e9, rank: 600 });
  }
  yield;
  return out.sort((a, b) => a.rank - b.rank);
}

const LAYOUT = [[0, 2], [1, 2], [2, 1]] as const;
/** How many new names are written in one frame. */
const NEW = 5;

export class Labels {
  private readonly sheet: Sheet;
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly verts = new Floats();
  /** The frame's own tags, drawn by `front`. */
  private readonly tagVerts = new Floats();
  private names: Name[] = [];
  private seen = new Map<Name, number>();
  private hands: Record<HandName, Hand> = HANDS;
  private pale: Record<HandName, Hand> = HANDS;
  private dark: Look['dark'];
  private tone: Look['tone'];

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
in vec3 vUv;
out vec4 o;
void main() { o = texture(uTex, vUv.xy) * vUv.z * vec4(uTone, 1.0); }`);
    this.mesh = new Mesh(gl, LAYOUT, new Float32Array(0));
  }
  *setWorld(o: World, height?: (x: number, y: number, floor: number) => number, look: Look = {}): Slow {
    this.names = yield* namesOf(o, height);
    this.hands = { ...HANDS, ...look.hands };
    this.pale = { ...this.hands, ...look.pale };
    this.dark = look.dark;
    this.tone = look.tone;
    this.seen.clear();
  }

  /**
   * Writes the names over the picture (premultiplied blending, no depth).
   * `tags` come first, and are drawn by `front`; `hush` 0..1 dims the map's own. True: some are still
   * coming or going.
   */
  draw(cam: Camera, tags: readonly Tag[], dt: number, hush = 1, layer = 0, fog: { at(x: number, y: number): number } | null = null): boolean {
    const { gl, sheet } = this;
    const { dpr } = cam;
    const taken: number[] = [];
    const free = (l: number, t: number, r: number, b: number): boolean => {
      for (let i = 0; i < taken.length; i += 4) if (l < taken[i + 2]! && r > taken[i]! && t < taken[i + 3]! && b > taken[i + 1]!) return false;
      return true;
    };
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
      const h = (pale ? this.pale : this.hands)[hand];
      const key = `${hand}|${h.ink}|${dpr}|${text}`;
      if (!sheet.has(key) && ++made > NEW) {
        on = true;
        return null;
      }
      return sheet.get(key, text, h, dpr);
    };
    for (const t of tags) {
      const w = write(t.text, t.hand);
      if (!w) continue;
      // One where another is goes above it. (Their boxes have some air in them.)
      const [hw, hh] = [w.w / dpr / 2, w.h / dpr / 2 - 5];
      let y = t.y;
      for (let i = 0; i < 6 && !free(t.x - hw, y - hh, t.x + hw, y + hh); i++) y -= 13;
      put(w, t.x, y, 1, this.tagVerts);
      taken.push(t.x - hw, y - hh, t.x + hw, y + hh);
    }
    const s = cam.scale;
    const box = cam.bounds(1200);
    for (const n of this.names) {
      let a = this.seen.get(n) ?? 0;
      let want = 0;
      let p: { x: number; y: number; d: number } | null = null;
      let w: Written | null = null;
      // (A name in the fog is not told.)
      if (n.floor === layer && (!fog || fog.at(n.x, n.y) > 0.55) && s >= n.from * 0.92 && s <= n.to && n.x > box.minX - 2 && n.x < box.maxX + 2 && n.y > box.minY - 2 && n.y < box.maxY + 2) {
        p = cam.project(n.x, n.y, n.z * cam.lift + 0.1);
        if (p && p.x > -90 && p.x < cam.w + 90 && p.y > -16 && p.y < cam.h + 16 && cam.scaleAt(p.d) >= n.from) {
          w = write(n.text, n.hand, this.dark?.(n.x, n.y));
          if (w) {
            const pad = n.hand === 'land' || n.hand === 'realm' ? 10 : 2;
            const [hw, hh] = [w.w / dpr / 2 + pad, w.h / dpr / 2];
            if (free(p.x - hw, p.y - hh, p.x + hw, p.y + hh)) {
              want = 1;
              taken.push(p.x - hw, p.y - hh, p.x + hw, p.y + hh);
            }
          }
        }
      }
      if (want === 0 && a === 0) continue;
      a = want === a ? a : want > a ? Math.min(1, a + dt * 6) : Math.max(0, a - dt * 8);
      if (a !== want) on = true;
      if (a === 0 || !p || !w) this.seen.delete(n);
      else {
        this.seen.set(n, a);
        put(w, p.x, p.y, a * hush);
      }
    }
    if (sheet.turned !== turned) return true;
    this.show(cam, this.verts);
    return on;
  }
  /** The tags of the last `draw`, over what has been drawn since. */
  front(cam: Camera): void {
    this.show(cam, this.tagVerts);
  }
  private show(cam: Camera, v: Floats): void {
    const { gl } = this;
    if (!v.n) return;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w * cam.dpr, cam.h * cam.dpr).set('uTone', ...(this.tone?.() ?? [1, 1, 1])).tex('uTex', 0, this.sheet.tex);
    this.mesh.put(v.data).draw();
  }
  dispose(): void {
    this.sheet.dispose();
    this.prog.dispose();
    this.mesh.dispose();
  }
}
