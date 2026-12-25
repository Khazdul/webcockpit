// The rooms' symbols on the map in 3D: shops, guilds, keys, water, dangers,
// with the flat map's own pictures (the tileset's), standing upright over the
// near edge of the room, so that the land is a map too. The most telling first.

import type { AssetResolver } from '../../../src/map/assets';
import { bitmapsInTurn } from '../../../src/map/render/webgl';
import { LOAD_FILES, MOB_FILES } from '../../../src/map/render/textures';
import type { Camera } from './camera';
import type { Taken } from './labels';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import type { Slow } from './slow';
import { type World } from './world';

const CELL = 64;
/** The picture in its cell, with a margin that keeps the neighbours out. */
const IN = 56;
const ACROSS = 7;
/** A room this wide (CSS px) begins to show them. */
const FROM = 24;
const FULL = 34;
const MOST = 3;
/** Below this only the first of a room is shown, and only of those that matter; all from here, or under the mouse. */
const ALL = 74;
const MATTERS = 22;

const NAMES = [...MOB_FILES.map((f) => `mob-${f}`), ...LOAD_FILES.map((f) => `load-${f}`)];
const FIRST = ['load-deathtrap', 'mob-smob', 'mob-aggmob', 'mob-elitemob', 'load-attention', 'mob-rent', 'mob-guild', 'mob-warriorguild', 'mob-mageguild', 'mob-clericguild', 'mob-scoutguild', 'mob-rangerguild',
  'mob-shop', 'mob-weaponshop', 'mob-armourshop', 'mob-foodshop', 'mob-petshop', 'load-stable', 'load-coach', 'load-ferry', 'load-mail', 'load-water', 'load-key', 'load-treasure', 'mob-questmob', 'load-herb'];
/** The disc behind it says at a glance what kind it is. */
const GROUNDS: readonly (readonly [RegExp, readonly [number, number, number]])[] = [
  [/deathtrap|aggmob|elitemob|smob|attention|rattlesnake/, [0.42, 0.055, 0.045]],
  [/shop|rent/, [0.40, 0.25, 0.06]],
  [/guild/, [0.24, 0.13, 0.33]],
  [/water|boat|ferry/, [0.05, 0.19, 0.34]],
  [/stable|horse|mule|coach|mail/, [0.10, 0.24, 0.15]],
];
const groundOf = (name: string): readonly [number, number, number] => GROUNDS.find(([re]) => re.test(name))?.[1] ?? [0.09, 0.083, 0.075];
const rank = (name: string): number => (FIRST.indexOf(name) + 1 || FIRST.length + 1);

/** What a picture shows (its tile is a room, the picture in a corner of it), cut out and made to fill IN x IN dots; null: nothing. */
function cut(im: ImageBitmap): Uint8Array | null {
  const [w, h] = [im.width, im.height];
  // (The app's bitmap has its bytes; a browser's, in the checks, gives them through a canvas.)
  let data = (im as unknown as { data?: Uint8Array }).data;
  if (!data) {
    const c = new OffscreenCanvas(w, h).getContext('2d')!;
    c.drawImage(im, 0, 0);
    data = new Uint8Array(c.getImageData(0, 0, w, h).data.buffer);
  }
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! < 40) continue;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    }
  }
  if (x1 <= x0) return null;
  const side = Math.max(x1 - x0, y1 - y0);
  const [ox, oy] = [(x0 + x1 - side) / 2, (y0 + y1 - side) / 2];
  const out = new Uint8Array(IN * IN * 4);
  const f = side / IN;
  for (let y = 0; y < IN; y++) {
    for (let x = 0; x < IN; x++) {
      // The mean of the dots under it, one at least.
      const [u0, v0] = [Math.floor(ox + x * f), Math.floor(oy + y * f)];
      const [u1, v1] = [Math.max(u0 + 1, Math.floor(ox + (x + 1) * f)), Math.max(v0 + 1, Math.floor(oy + (y + 1) * f))];
      const t = [0, 0, 0, 0];
      for (let v = Math.max(0, v0); v < Math.min(h, v1); v++) for (let u = Math.max(0, u0); u < Math.min(w, u1); u++) for (let k = 0; k < 4; k++) t[k]! += (data[(v * w + u) * 4 + k]! * (k < 3 ? data[(v * w + u) * 4 + 3]! : 255)) / 255;
      for (let k = 0; k < 4; k++) out[(y * IN + x) * 4 + k] = t[k]! / ((u1 - u0) * (v1 - v0));
    }
  }
  return out;
}

/** `quiet`: how much of the land's signs is seen from another layer; `own`: the player's room, and where its signs stand, k by k, half their size; `taken`: told where they are. */
export interface SignsMore { quiet?: number; own?: { room: number; at(k: number, s: number): [number, number] } | null; taken?: Taken }

export class Symbols {
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly v = new Floats();
  private tex: WebGLTexture | null = null;
  private loading = 0;
  /** Per picture: what it shows, as middle and half size in the texture. */
  private readonly box = new Float32Array(NAMES.length * 3);
  /** Rooms that have any: the room, and up to MOST pictures (-1: none). */
  private rooms = new Int32Array(0);
  /** The room under the mouse, or -1. */
  hover = -1;

  constructor(private readonly gl: GL, private readonly changed: () => void) {
    this.prog = new Program(gl, 'symbols', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aAt; // CSS px, half size, how much it is seen
layout(location = 2) in vec3 aPic; // middle and half size in the texture
layout(location = 3) in vec3 aGround;
flat out vec3 vGround;
uniform vec2 uSize;
out vec2 vQ;
out vec2 vUv;
flat out float vSeen;
void main() {
  vQ = aQ;
  vGround = aGround;
  vSeen = aAt.w;
  vUv = aPic.xy + aQ * aPic.z * 1.42; // (the picture within the disc)
  vec2 p = aAt.xy + vec2(aQ.x, -aQ.y) * aAt.z;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec2 vQ;
in vec2 vUv;
flat in float vSeen;
flat in vec3 vGround;
out vec4 o;
void main() {
  float d = length(vQ);
  float w = fwidth(d);
  float disc = 1.0 - smoothstep(0.96 - w, 0.96, d), rim = disc * smoothstep(0.86 - w, 0.86, d);
  vec4 k = vec4(vGround * disc, disc) * 0.94;
  k = mix(k, vec4(mix(vGround, vec3(1.0, 0.93, 0.78), 0.62), 1.0), rim * 0.85);
  k = k * smoothstep(1.0, 1.0 - w, d);
  vec2 q = abs(vQ * 1.42);
  vec4 t = texture(uTex, vUv) * step(max(q.x, q.y), 1.0);
  o = (t + k * (1.0 - t.a)) * vSeen;
}`);
    this.mesh = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4], [2, 3], [3, 3]]);
  }

  /** The pictures of a tileset. */
  async load(assets: AssetResolver): Promise<void> {
    const { gl } = this;
    const turn = ++this.loading;
    const images = await bitmapsInTurn(assets, NAMES.map((n) => `pixmaps/${n}.png`));
    if (turn !== this.loading) return;
    if (this.tex) gl.deleteTexture(this.tex);
    const side = CELL * ACROSS;
    const tex = (this.tex = texture(gl, { w: side, h: side, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array(side * side * 4) }));
    for (const [i, im] of images.entries()) {
      if (!im) continue;
      if (i % 2) await new Promise((f) => setTimeout(f, 1));
      if (turn !== this.loading) return;
      const d = cut(im);
      if (d) {
        const [x, y] = [(i % ACROSS) * CELL + (CELL - IN) / 2, Math.floor(i / ACROSS) * CELL + (CELL - IN) / 2];
        this.box.set([(x + IN / 2) / side, (y + IN / 2) / side, IN / 2 / side], i * 3);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, IN, IN, gl.RGBA, gl.UNSIGNED_BYTE, d);
      } else this.box.fill(0, i * 3, i * 3 + 3);
      im.close();
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    this.changed();
  }

  *setWorld(o: World): Slow {
    const out: number[] = [];
    const { map } = o;
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 1024 === 0) yield;
      const [mob, load] = [map.mobFlags[r]!, map.loadFlags[r]!];
      if (!mob && !load) continue;
      const has: number[] = [];
      NAMES.forEach((_, i) => {
        if (i < MOB_FILES.length ? mob & (1 << i) : load & (1 << (i - MOB_FILES.length))) has.push(i);
      });
      if (!has.length) continue;
      has.sort((a, b) => rank(NAMES[a]!) - rank(NAMES[b]!));
      // (What a shop sells is said by the shop's own picture.)
      const plain = NAMES.indexOf('mob-shop');
      const shown = has.filter((i) => i !== plain || !has.some((k) => k !== plain && NAMES[k]!.endsWith('shop'))).slice(0, MOST);
      out.push(r, shown[0]!, shown[1] ?? -1, shown[2] ?? -1);
    }
    this.rooms = Int32Array.from(out);
  }

  /** Not where a look has its own (style.ts `Look.signs`). */
  shown = true;

  draw(cam: Camera, o: World, layer: number, height: (room: number, x: number, y: number) => number, fog: { at(x: number, y: number): number } | null = null, more: SignsMore = {}): void {
    if (!this.shown || !this.tex || cam.scale < FROM) return;
    const { map } = o;
    const { rooms, v } = this;
    const b = cam.bounds();
    v.clear();
    const seen = Math.min(1, (cam.scale - FROM) / (FULL - FROM));
    // Over the edge that is nearest the eye, where no token stands.
    const [dx, dy] = [Math.sin(cam.yaw) * 0.33, -Math.cos(cam.yaw) * 0.33];
    for (let i = 0; i < rooms.length; i += 4) {
      const r = rooms[i]!;
      const much = map.z[r] === layer ? 1 : map.z[r] === 0 ? more.quiet ?? 0 : 0;
      if (much <= 0) continue;
      const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
      if (x < b.minX - 1 || x > b.maxX + 1 || y < b.minY - 1 || y > b.maxY + 1) continue;
      const p = cam.project(x + dx, y + dy, height(r, x + dx, y + dy));
      if (!p || p.x < -20 || p.y < -20 || p.x > cam.w + 20 || p.y > cam.h + 20) continue;
      const all = cam.scale >= ALL || r === this.hover;
      if (!all && rank(NAMES[rooms[i + 1]!]!) > MATTERS) continue;
      if (fog && fog.at(x, y) <= 0.55) continue; // (Not told, as the names.)
      const s = all && cam.scale >= ALL ? Math.min(17, cam.scaleAt(p.d) * 0.17) : Math.min(13, Math.max(8, cam.scaleAt(p.d) * 0.25));
      const n = !all || rooms[i + 2]! < 0 ? 1 : rooms[i + 3]! < 0 ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const q = rooms[i + 1 + k]! * 3;
        if (!this.box[q + 2]) continue;
        // (Where the player stands: between the arrows round the token.)
        const [u, w] = r === more.own?.room ? more.own.at(k, s) : [p.x + (k - (n - 1) / 2) * s * 1.85, p.y - s * 0.6];
        more.taken?.round(u, w, s * 0.95);
        v.push(u, w, s, seen * much, this.box[q]!, this.box[q + 1]!, this.box[q + 2]!, ...groundOf(NAMES[q / 3]!));
      }
    }
    if (!v.n) return;
    const { gl } = this;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w, cam.h).tex('uTex', 0, this.tex);
    this.mesh.give(v.data).draw();
  }
  dispose(): void {
    this.loading++;
    this.loading++;
    this.prog.dispose();
    this.mesh.dispose();
    if (this.tex) this.gl.deleteTexture(this.tex);
  }
}
