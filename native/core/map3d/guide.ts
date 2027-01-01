// The way to a room, the player's pins, the rooms that a search found and the one that is pointed at, on
// the map in 3D (src/map/render/over.ts has them on the flat one). They are in the
// scene as data (src/map/scene.ts `route`, `pins`, `found`, `spot`); overlay.ts, which
// every style shares, draws them with this: `ground` what lies on the ground,
// `top` the signs, which stand up in the picture and are always seen.
//
// Nothing here asks for a frame. The thread is made once for a way, the
// ring and the signs at every frame (a few places to work out).

import { AWAY } from '../../../src/map/view';
import type { Scene } from '../../../src/map/scene';
import { WEAK, inkOf, threadOf } from '../../../src/map/render/over';
import { FOUND_INK, signSvg } from '../../../src/map/pins';
import { placeOf } from './areas';
import type { Camera } from './camera';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import type { Drawing } from './labels';
import type { World } from './world';

/** The height of the ground a room is drawn on, at a place: `z` is its layer, in between for a way from one to another. */
export type HeightOf = (x: number, y: number, z: number) => number;

const GOLD = [0.98, 0.74, 0.31] as const;
const LIFT = 0.035;
/** The thread's points are at most so far apart, rooms: it follows the ground. */
const STEP = 0.25;
/** One step over more than this is a long way over the map, and faint. */
const APART = 3;
/** Sideways from the thread, where the ground's slope is taken. */
const ASIDE = 0.3;
const SIGN = 128;

type P3 = [number, number, number];

/**
 * The thread as triangles over the ground: place, to the side (x, y, up with
 * the ground), which side, rooms from its start, and 1 over a long way.
 */
export function drape(rooms: readonly P3[], height: HeightOf, from = 0): { data: Float32Array; long: number } {
  const line: { p: P3; s: number; far: boolean }[] = [];
  let was: { p: P3; s: number } | null = null;
  for (const q of threadOf(rooms)) {
    const l = was ? q.s - was.s : 0;
    const n = was ? Math.min(80, Math.max(1, Math.ceil(l / STEP))) : 1;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const p: P3 = was && t < 1 ? [was.p[0] + (q.p[0] - was.p[0]) * t, was.p[1] + (q.p[1] - was.p[1]) * t, was.p[2] + (q.p[2] - was.p[2]) * t] : q.p;
      line.push({ p, s: from + (was ? was.s + l * t : q.s), far: l > APART });
    }
    was = q;
  }
  const out = new Float32Array(Math.max(0, line.length - 1) * 6 * 9);
  let k = 0;
  const side = (i: number): number[][] => {
    const { p, s } = line[i]!;
    // Across what comes and what was; straight back: across what comes.
    let [dx, dy] = [0, 0];
    for (const [a, b] of [[i - 1, i], [i, i + 1]] as const) {
      const [f, g] = [line[a]?.p, line[b]?.p];
      const l = f && g ? Math.hypot(g[0] - f[0], g[1] - f[1]) : 0;
      if (l < 1e-6) continue;
      const [x, y] = [(g![0] - f![0]) / l, (g![1] - f![1]) / l];
      [dx, dy] = Math.hypot(dx + x, dy + y) < 0.2 ? [x, y] : [dx + x, dy + y];
    }
    const l = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [-dy / l, dx / l];
    const z = height(p[0], p[1], p[2]);
    return [-1, 1].map((d) => {
      const slope = (height(p[0] + nx * d * ASIDE, p[1] + ny * d * ASIDE, p[2]) - z) / ASIDE;
      return [p[0], p[1], z + LIFT, nx * d, ny * d, slope, d, s];
    });
  };
  let a = line.length ? side(0) : [];
  for (let i = 0; i + 1 < line.length; i++) {
    const b = side(i + 1);
    const far = line[i + 1]!.far ? 1 : 0;
    for (const v of [a[0]!, a[1]!, b[1]!, a[0]!, b[1]!, b[0]!]) {
      out.set(v, k);
      out[k + 8] = far;
      k += 9;
    }
    a = b;
  }
  return { data: out, long: line.at(-1)?.s ?? from };
}
/** The pieces of a way that lie on this map, each two rooms or more; it may leave it and come back. */
export function pieces(rooms: readonly number[], has: (room: number) => boolean): number[][] {
  const out: number[][] = [[]];
  for (const r of rooms) {
    if (has(r)) out.at(-1)!.push(r);
    else if (out.at(-1)!.length) out.push([]);
  }
  return out.filter((q) => q.length > 1);
}

const THREAD_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aAside;
layout(location = 2) in vec3 aOn; // which side, rooms from the start, a long way
uniform mat4 uView;
uniform float uPx; // CSS px a room, times the distance
uniform float uWide;
uniform float uLift; // how many times its height the land stands up
out vec3 vOn;
out float vRoom;
void main() {
  vec3 up = vec3(1.0, 1.0, uLift);
  float d = (uView * vec4(aAt * up, 1.0)).w;
  vRoom = uPx / d;
  // On the ground, and as wide in the picture near and far.
  vec4 p = uView * vec4((aAt + aAside * uWide / vRoom) * up, 1.0);
  p.z -= 0.0011 * p.w;
  gl_Position = p;
  vOn = aOn;
}`;
// (The same light as on the flat map: src/map/render/over.ts LINE_FS.)
const THREAD_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vOn;
in float vRoom;
uniform float uWide, uCore, uSeen, uFaint; // the last: how much of it a long way loses
uniform vec2 uTo; // its length in rooms, where its light is (-9: nowhere)
uniform vec3 uInk;
out vec4 o;
void main() {
  float d = abs(vOn.x) * uWide;
  float soft = clamp(fwidth(d) * 0.75, 0.5, 2.0);
  float in1 = 1.0 - smoothstep(uCore - soft, uCore + soft, d);
  float rim = 1.0 - smoothstep(uCore + 0.4, uCore + 2.2, d);
  float glow = exp(-d * d / (uWide * uWide * 0.13));
  float lead = uTo.y < -8.0 ? 1.0 : smoothstep(uTo.y + 0.6, uTo.y - 0.2, vOn.y);
  float head = uTo.y < -8.0 ? 0.0 : exp(-pow((vOn.y - uTo.y) * vRoom / 34.0, 2.0));
  float every = max(1.0, exp2(ceil(log2(max(1.0, 34.0 / vRoom)))));
  float along = (fract(vOn.y / every) - 0.5) * every * vRoom;
  float dart = (1.0 - smoothstep(0.7, 1.7, abs(along + d * 1.15) - 0.55)) * in1;
  vec3 c = mix(uInk, vec3(1.0, 0.97, 0.86), 0.32 * (1.0 - d / max(uCore, 0.01)) + 0.75 * head);
  c = mix(c, vec3(0.24, 0.12, 0.02), dart * 0.72);
  float a = in1;
  vec3 col = c * a;
  float ra = rim * 0.62 * (1.0 - a);
  col += vec3(0.05, 0.03, 0.015) * ra;
  a += ra;
  float ga = glow * (0.5 + 0.4 * head) * (1.0 - a);
  col += uInk * ga;
  a += ga;
  o = vec4(col, a) * lead * uSeen * (1.0 - uFaint * vOn.z);
}`;
const RING_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aP; // from the room's middle, CSS px
layout(location = 2) in vec2 aOf; // half the square, px, and how strong
uniform mat4 uView;
out vec2 vP;
out vec2 vOf;
void main() {
  gl_Position = uView * vec4(aAt, 1.0);
  gl_Position.z -= 0.0013 * gl_Position.w;
  vP = aP;
  vOf = aOf;
}`;
const RING_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
in vec2 vOf;
uniform float uOut, uSeen, uWash; // how far outside the square the line is; the square itself lit
uniform vec3 uInk;
out vec4 o;
float box(vec2 p, float h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float d = box(vP, vOf.x + uOut, 6.0);
  float soft = clamp(fwidth(d), 0.8, 3.0);
  float line = 1.0 - smoothstep(1.2 - soft * 0.4, 1.2 + soft * 0.8, abs(d));
  float dark = (1.0 - smoothstep(2.0, 4.2, abs(d))) * 0.6 * (1.0 - line);
  float g = (exp(-abs(d) / 9.0) * 0.55 * step(0.0, d) + exp(-abs(d) / 5.0) * 0.3 * step(d, 0.0)) * (1.0 - line - dark) * (uWash > 0.0 ? 1.0 - smoothstep(3.0, 11.0, d) : 1.0);
  vec3 c = mix(uInk, vec3(1.0, 0.97, 0.88), 0.35) * line + vec3(0.05, 0.03, 0.01) * dark + uInk * g;
  float w = uWash * (1.0 - smoothstep(-0.6, 0.6, d)) * (1.0 - line - dark - g);
  o = vec4(c + uInk * w, line + dark + g + w) * vOf.y * uSeen;
}`;
const SIGN_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec4 aBox; // px and part of the picture
layout(location = 1) in float aA;
uniform vec2 uSize;
out vec3 vTc;
void main() {
  gl_Position = vec4(aBox.x / uSize.x * 2.0 - 1.0, 1.0 - aBox.y / uSize.y * 2.0, 0.0, 1.0);
  vTc = vec3(aBox.zw, aA);
}`;
const SIGN_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec3 vTc;
out vec4 o;
void main() { o = texture(uTex, vTc.xy) * vTc.z; }`;

/** Cells of the ring's piece of ground, a side. */
const RING = 10;
/** The same for a room that was found; so many at the most lie on the ground. */
const CELLS = 3;
const GROUND = 500;
/** A room of so many px has its square lit; a smaller one a dot, and between them both. */
const SQUARE_PX = 15;
const DOT_PX = 24;

export class Guide3d {
  private readonly thread: Program;
  private readonly ring: Program;
  private readonly sign: Program;
  private readonly threadMesh: Mesh;
  private readonly ringMesh: Mesh;
  private readonly signMesh: Mesh;
  private readonly foundMesh: readonly [Mesh, Mesh];
  /** So many squares on the ground: found, and marked. */
  private lit: [number, number] = [0, 0];
  /** Of what was found or marked, what is in this frame's picture. */
  private inView: { x: number; y: number; d: number; px: number; a: number; on: boolean }[] = [];
  private readonly v = new Floats();
  private readonly signs = new Map<string, WebGLTexture>();
  private made: { rooms: readonly number[]; long: number } | null = null;
  private world: World | null = null;
  private height: HeightOf = () => 0;

  constructor(private readonly gl: GL, private readonly drawing: Drawing) {
    this.thread = new Program(gl, 'way', THREAD_VS, THREAD_FS);
    this.ring = new Program(gl, 'ring', RING_VS, RING_FS);
    this.sign = new Program(gl, 'pins', SIGN_VS, SIGN_FS);
    this.threadMesh = new Mesh(gl, [[0, 3], [1, 3], [2, 3]], new Float32Array(0));
    this.ringMesh = new Mesh(gl, [[0, 3], [1, 2], [2, 2]], new Float32Array(0));
    const squares = (): Mesh => new Mesh(gl, [[0, 3], [1, 2], [2, 2]], new Float32Array(0));
    this.foundMesh = [squares(), squares()];
    this.signMesh = new Mesh(gl, [[0, 4], [1, 1]], new Float32Array(0));
  }
  setWorld(world: World | null, height: HeightOf): void {
    this.world = world;
    this.height = height;
    this.made = null;
  }
  private has(r: number | undefined): r is number {
    return r !== undefined && !!this.world && r >= 0 && r < this.world.map.roomCount && this.world.map.z[r] !== AWAY;
  }
  private at(r: number): P3 {
    const { map } = this.world!;
    return [map.x[r]! + 0.5, map.y[r]! + 0.5, map.z[r]!];
  }

  /** What there is of it for this frame; false: nothing. Before `ground`, which may be called more than once. */
  ready(cam: Camera, scene: Scene): boolean {
    const { route, found, kept, spot } = scene;
    this.lit = [0, 0];
    this.inView = [];
    if (!this.world) return false;
    if (route && this.made?.rooms !== route.rooms) {
      this.made = null;
      const all: Float32Array[] = [];
      let long = 0;
      for (const piece of pieces(route.rooms, (r) => this.has(r))) {
        const one = drape(piece.map((r) => this.at(r)), this.height, long);
        all.push(one.data);
        long = one.long;
      }
      const data = all.length === 1 ? all[0]! : new Float32Array(all.reduce((n, a) => n + a.length, 0));
      if (all.length > 1) all.reduce((n, a) => (data.set(a, n), n + a.length), 0);
      this.threadMesh.put(data);
      this.made = { rooms: route.rooms, long };
    }
    const { v } = this;
    if (spot && this.has(spot.room)) {
      v.clear();
      const px = this.pxOf(cam, spot.room);
      this.lay(cam, spot.room, px, this.half(px), RING, 58, spot.grown);
      this.ringMesh.put(v.data);
    }
    this.lit = [0, 0];
    for (const on of [0, 1] as const) {
      const rooms = on ? kept : found?.rooms;
      if (!rooms?.length) continue;
      v.clear();
      let n = 0;
      rooms.forEach((r, i) => {
        const p = this.has(r) ? this.seenAt(cam, r) : null;
        if (!p) return;
        const a = on || i < found!.weak ? 1 : WEAK;
        this.inView.push({ ...p, a, on: !!on });
        if (p.px < SQUARE_PX || n >= GROUND) return;
        this.lay(cam, r, p.px, p.px / 2, CELLS, 12, a * Math.min(1, (p.px - SQUARE_PX) / 6));
        n++;
      });
      if (n) this.foundMesh[on].put(v.data);
      this.lit[on] = n;
    }
    return !!(route && this.made) || !!spot || this.lit.some((n) => n > 0);
  }
  /** Where a room is in the picture, and its px there; null: not in it. */
  private seenAt(cam: Camera, room: number): { x: number; y: number; d: number; px: number } | null {
    const [x, y, z] = this.at(room);
    const p = cam.project(x, y, cam.lift * this.height(x, y, z));
    if (!p || p.x < -40 || p.y < -10 || p.x > cam.w + 40 || p.y > cam.h + 50) return null;
    return { ...p, px: cam.scaleAt(p.d) };
  }
  /** The piece of ground a square is on: `half` of it in px, and `more` round it. */
  private lay(cam: Camera, room: number, px: number, half: number, cells: number, more: number, strong: number): void {
    const [x, y, z] = this.at(room);
    const far = half + more;
    const { v } = this;
    const at = (i: number, j: number): number[] => {
      const [a, b] = [(i / cells) * 2 - 1, (j / cells) * 2 - 1];
      const [u, w] = [x + (a * far) / px, y + (b * far) / px];
      return [u, w, cam.lift * this.height(u, w, z) + LIFT, a * far, b * far, half, strong];
    };
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        for (const q of [a, b, c, a, c, d]) v.push(...q);
      }
    }
  }
  /** CSS px a room is there. */
  private pxOf(cam: Camera, room: number): number {
    const [x, y, z] = this.at(room);
    const p = cam.project(x, y, cam.lift * this.height(x, y, z));
    return p ? cam.scaleAt(p.d) : cam.scale;
  }
  private readonly half = (px: number): number => Math.max(7, px / 2);

  /** The thread and the ring, on the ground; `seen`: how strong. Blending and depth are the caller's. */
  ground(cam: Camera, scene: Scene, seen: number): void {
    const { route, spot } = scene;
    for (const on of [0, 1] as const) {
      if (!this.lit[on]) continue;
      this.ring.use().mat4('uView', cam.matrix).set('uOut', -2).set('uWash', on ? 0.42 : 0.07).set('uSeen', seen * (on ? 1 : 0.8)).set('uInk', ...inkOf(FOUND_INK));
      this.foundMesh[on].draw();
    }
    if (route && this.made) {
      const core = Math.max(1.5, Math.min(3, cam.scale * 0.06));
      this.thread.use().mat4('uView', cam.matrix).set('uLift', cam.lift).set('uPx', cam.scale * cam.distance).set('uWide', core * 4 + 7).set('uCore', core).set('uSeen', seen).set('uFaint', this.world && placeOf(this.world.map)?.pale ? 0 : 0.62)
        .set('uTo', this.made.long, route.light === undefined ? -9 : route.light * (this.made.long + 2)).set('uInk', ...GOLD);
      this.threadMesh.draw();
    }
    if (spot && this.has(spot.room)) {
      this.ring.use().mat4('uView', cam.matrix).set('uOut', 3 + (1 - spot.grown) * 26).set('uWash', 0).set('uSeen', seen).set('uInk', ...GOLD);
      this.ringMesh.draw();
    }
  }

  /** Where the last picture has the pins and the way's signs: x, y, half their size (CSS px), whose. */
  readonly there: [number, number, number, number][] = [];
  /** The signs: pins, the end of the way, its stairs. In front of the land, behind the characters; premultiplied blending is set. `token`: how large a character is in a room of so many px. */
  top(cam: Camera, scene: Scene, token: (px: number) => number): void {
    this.there.length = 0;
    const { route, pins, found, kept, spot } = scene;
    if (!this.world || (!route && !pins?.length && !found && !kept && !spot)) return;
    const { map } = this.world;
    const list: { name: string; d: number; box: [number, number, number, number]; a: number }[] = [];
    /** `size` of the room's px there; `foot`: what of it stands over the place; `aside`: where the player stands. */
    const put = (name: string, room: number, size: (px: number) => number, foot: number, a = 1): void => {
      const p = this.seenAt(cam, room);
      if (!p) return;
      const { px } = p;
      const s = size(px);
      const off = room === scene.room ? token(px) * 0.52 : 0;
      list.push({ name, d: p.d, box: [p.x - s / 2 + off, p.y - s * foot, s, s], a });
      this.there.push([p.x + off, p.y - s * (foot - 0.5), s * 0.42, room]);
    };
    for (const p of this.inView) {
      // (A marked one keeps its sign near too.)
      const a = p.on ? 1 : p.a * Math.min(1, (DOT_PX - p.px) / 6);
      const r = p.on ? Math.max(11, Math.min(15, p.px * 0.22)) : 9;
      if (a > 0) list.push({ name: p.on ? 'kept' : 'found', d: p.d, box: [p.x - r, p.y - r, 2 * r, 2 * r], a });
    }
    for (const q of pins ?? []) if (this.has(q.room)) put(`${q.pin}|${q.color}`, q.room, (px) => Math.max(15, Math.min(36, px * 0.62)), 0.94);
    if (route && this.made) {
      const { rooms } = route;
      rooms.forEach((r, i) => {
        const next = rooms[i + 1];
        if (next !== undefined && this.has(r) && this.has(next) && map.z[r] !== map.z[next] && cam.scale > 13) put(map.z[next]! > map.z[r]! ? 'up' : 'down', r, (px) => Math.max(13, Math.min(24, px * 0.44)), 0.5);
      });
      if (this.has(rooms.at(-1))) put('goal', rooms.at(-1)!, (px) => Math.max(20, Math.min(44, px * 0.8)), 0.93);
    }
    const lit = spot && spot.room !== scene.room && this.has(spot.room) ? this.seenAt(cam, spot.room) : null;
    // (Over all the others.)
    if (lit && lit.px < DOT_PX) list.push({ name: 'lit', d: -1, box: [lit.x - 14, lit.y - 14, 28, 28], a: Math.min(1, (DOT_PX - lit.px) / 6) });
    if (!list.length) return;
    // The farthest first; those of one picture that follow each other at once.
    list.sort((a, b) => b.d - a.d);
    const { v } = this;
    v.clear();
    for (const { box: [x, y, w, h], a } of list) {
      const [r, b] = [x + w, y + h];
      v.push(x, y, 0, 0, a, r, y, 1, 0, a, r, b, 1, 1, a, x, y, 0, 0, a, r, b, 1, 1, a, x, b, 0, 1, a);
    }
    this.signMesh.put(v.data);
    this.sign.use().set('uSize', cam.w, cam.h);
    for (let i = 0, from = 0; i < list.length; i++) {
      if (list[i + 1]?.name === list[i]!.name) continue;
      this.sign.tex('uTex', 0, this.picture(list[i]!.name));
      this.signMesh.part(from * 6, (i + 1 - from) * 6);
      from = i + 1;
    }
  }
  private picture(name: string): WebGLTexture {
    let t = this.signs.get(name);
    if (!t) {
      const { gl } = this;
      const { width: w, height: h, data } = this.drawing(signSvg(name), SIGN, SIGN);
      this.signs.set(name, (t = texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data, mips: true })));
    }
    return t;
  }
  dispose(): void {
    for (const p of [this.thread, this.ring, this.sign]) p.dispose();
    for (const m of [this.threadMesh, this.ringMesh, this.signMesh, ...this.foundMesh]) m.dispose();
    for (const t of this.signs.values()) this.gl.deleteTexture(t);
  }
}
