// Where no mount goes: a small rider in the room's north-east corner, as on the flat map, on every kind of map in 3D.
// Whole woods, caves and towns are so, and there it says little: it is faint, and shown only in rooms that are
// large. Where one comes to it from ground one may ride on, or on a road, it is news: a little firmer, and seen from further
// off; they are the same sign, near each other. Water that must be swum says by itself that nobody rides there: always the faint one.

import { BUILDING, OUTSIDE, inRock, type World } from './world';
import { CELL, RIDER, draw as drawAll } from './badges';
import type { Camera } from './camera';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import { DIR_COUNT, type MapData, RIDABLE, TERRAIN_ROAD } from '../../../src/map/model';
import type { Slow } from './slow';
import { stairsOf } from './stairs';
import type { SignsMore } from './symbols';

/** Rooms this wide (CSS px) begin to show it, and show it whole: where it is news, and elsewhere. */
const NEWS = [30, 40] as const;
const REST = [34, 48] as const;
/** How firm it is there. */
const FIRM = [0.61, 0.46] as const;
/** Where in the room; beside the way up, which has the corner (stairs.ts). */
const AT = [0.82, 0.81] as const;
const BESIDE = [0.5, 0.86] as const;

/** WATER, RAPIDS and UNDERWATER. */
const SWUM: ReadonlySet<number> = new Set([8, 9, 10]);
/** Is it news that no mount goes there? A room under the sky, or a hall below, that one can ride up to; a house always keeps them out. */
export function isNews(o: Pick<World, 'map' | 'inside'>, r: number): boolean {
  const { map, inside } = o;
  if (map.ridable[r] !== RIDABLE.NOT_RIDABLE || inside[r] === BUILDING || SWUM.has(map.terrain[r]!)) return false;
  if (map.terrain[r] === TERRAIN_ROAD) return true;
  for (let i = map.outStart[r * DIR_COUNT]!; i < map.outStart[r * DIR_COUNT + 4]!; i++) if (map.ridable[map.outTo[i]!] !== RIDABLE.NOT_RIDABLE) return true;
  return false;
}

/** The rider's paint, and the thin rim that parts it from the ground. */
export interface RiderInk { ink: readonly [number, number, number]; rim: readonly [number, number, number, number]; /** Instead of FIRM. */ firm?: readonly [number, number] }
const PAINT: RiderInk = { ink: [0.5, 0.1, 0.12], rim: [0.96, 0.9, 0.78, 0.7] };

/** The landscape's: how firm it is where it is news and where it is not (told); from so many rooms off the player's on it is no firmer than that. */
const NEWS_IS = 0.55, REST_IS = 0.52;
const [WHOLE_TO, GONE_AT] = [1.5, 4.5] as const;
export const nearness = (rooms: number): number => Math.min(1, Math.max(0, (GONE_AT - rooms) / (GONE_AT - WHOLE_TO)));
/** With 0 or 1 (which paint): how much of its rim is gone, in tenths. */
const PRINT = 0.1;

/** Numbers a room has: which, news, and where in it. */
const EACH = 4;

export class NoRide {
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly v = new Floats();
  private tex: WebGLTexture | null = null;
  private rooms = new Float32Array(0);
  /** Within, where one can ride. */
  private may = new Float32Array(0);
  /** Of a style that has inks of its own: under the sky and in a house, and in the rock. */
  inks: readonly [RiderInk, RiderInk] = [PAINT, PAINT];

  /** `telling`: every room under the sky says it, calmly and alike; under a roof and in the rock none does, but a green one says where one CAN ride. */
  constructor(private readonly gl: GL, private readonly telling = false) {
    this.prog = new Program(gl, 'no ride', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aAt; // CSS px, half size, how much it is seen
layout(location = 2) in float aDark;
uniform vec2 uSize;
out vec2 vQ;
flat out vec2 vSeen;
void main() {
  vQ = vec2(aQ.x, -aQ.y) * 0.5 + 0.5;
  vSeen = vec2(aAt.w, aDark);
  vec2 p = aAt.xy + vec2(aQ.x, -aQ.y) * aAt.z;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec3 uInk, uDarkInk;
uniform vec4 uRim, uDarkRim;
in vec2 vQ;
flat in vec2 vSeen;
out vec4 o;
void main() {
  // (Two numbers of the picture: itself, a little sharper than the mean of its dots, and blurred for the rim.)
  float lod = log2(max(fwidth(vQ.x) * ${CELL}.0, 1.0));
  float ink = smoothstep(0.12, 0.72, textureLod(uTex, vQ, max(0.0, lod - 0.5)).r);
  float rim = smoothstep(0.05, 0.4, textureLod(uTex, vQ, max(3.4, lod + 0.7)).r);
  float which = floor(vSeen.y + 0.5), print = abs(vSeen.y - which) * 10.0;
  vec3 paint = mix(uInk, uDarkInk, which);
  vec4 r = mix(uRim, uDarkRim, which);
  r.a *= 1.0 - 0.45 * print;
  float a = r.a * rim * (1.0 - ink);
  o = vec4(paint * ink + r.rgb * a, ink + a) * vSeen.x;
}`);
    this.mesh = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4], [2, 1]]);
  }

  *setWorld(o: World): Slow {
    const { map } = o;
    const ways = stairsOf(o);
    const out: number[] = [], may: number[] = [];
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 1024 === 0) yield;
      if (map.ridable[r] === RIDABLE.RIDABLE && o.inside[r] !== OUTSIDE) may.push(r, 0, ...(ways.at(r, 0) ? BESIDE : AT));
      if (map.ridable[r] === RIDABLE.NOT_RIDABLE) out.push(r, isNews(o, r) ? 1 : 0, ...(ways.at(r, 0) ? BESIDE : AT));
    }
    this.rooms = Float32Array.from(out);
    this.may = Float32Array.from(may);
    if (this.tex || !out.length) return;
    for (const d of drawAll(RIDER)) {
      if (d) {
        const rgba = new Uint8Array(CELL * CELL * 4);
        for (let i = 0; i < CELL * CELL; i++) rgba[i * 4] = d.data[i * 2]!;
        const { gl } = this;
        this.tex = texture(gl, { w: CELL, h: CELL, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: rgba });
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      yield;
    }
  }

  draw(cam: Camera, o: World, layer: number, height: (room: number, x: number, y: number) => number, fog: { at(x: number, y: number): number } | null, more: SignsMore = {}): void {
    if (!this.tex || cam.scale < NEWS[0]) return;
    const { map } = o;
    if (this.telling) return this.told(cam, o, layer, height, fog, more);
    const { rooms, v } = this;
    const b = cam.bounds();
    const firm = this.inks[0].firm ?? FIRM;
    const seen = [REST, NEWS].map(([from, full], k) => firm[1 - k]! * Math.min(1, Math.max(0, (cam.scale - from) / (full - from))));
    v.clear();
    for (let i = 0; i < rooms.length; i += EACH) {
      const r = rooms[i]!;
      const much = (map.z[r] === layer ? 1 : map.z[r] === 0 ? more.quiet ?? 0 : 0) * seen[rooms[i + 1]!]!;
      if (much <= 0) continue;
      const [x, y] = [map.x[r]! + rooms[i + 2]!, map.y[r]! + rooms[i + 3]!];
      if (x < b.minX - 1 || x > b.maxX + 1 || y < b.minY - 1 || y > b.maxY + 1) continue;
      const p = cam.project(x, y, height(r, x, y));
      if (!p || p.x < -20 || p.y < -20 || p.x > cam.w + 20 || p.y > cam.h + 20) continue;
      if (fog && fog.at(map.x[r]! + 0.5, map.y[r]! + 0.5) <= 0.55) continue; // (Not told, as the names.)
      const s = Math.min(11.5, Math.max(6.5, cam.scaleAt(p.d) * 0.125));
      // (Where the player stands: between the arrows round the token.)
      const [u, w] = r === more.own?.room ? more.own.corner(s) : [p.x, p.y];
      v.push(u, w, s, much, inRock(o.inside[r]!) && !o.earth[r] ? 1 : 0);
    }
    if (!v.n) return;
    const { gl } = this;
    const [day, dark] = this.inks;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w, cam.h).set('uInk', ...day.ink).set('uRim', ...day.rim).set('uDarkInk', ...dark.ink).set('uDarkRim', ...dark.rim).tex('uTex', 0, this.tex);
    this.mesh.give(v.data).draw();
  }
  /**
   * The landscape's. Every room under the sky where no mount goes says so, always in the same corner; the firmer the more it is asked for: about the
   * player, and where one could ride up to it (`isNews`). Deep in a wood it is only as a mark pressed into the ground. `v`'s last number: PRINT.
   */
  private told(cam: Camera, o: World, layer: number, height: (room: number, x: number, y: number) => number, fog: { at(x: number, y: number): number } | null, more: SignsMore): void {
    const { map } = o;
    const { v } = this;
    const b = cam.bounds();
    const come = Math.min(1, Math.max(0, (cam.scale - NEWS[0]) / (NEWS[1] - NEWS[0])));
    v.clear();
    const you = more.own && map.z[more.own.room] === layer ? [map.x[more.own.room]!, map.y[more.own.room]!] as const : null;
    for (const [rooms, green] of [[this.rooms, 0], [this.may, 1]] as const) for (let i = 0; i < rooms.length; i += EACH) {
      const r = rooms[i]!;
      if (!green && o.inside[r] !== OUTSIDE) continue;
      const much = (map.z[r] === layer ? 1 : map.z[r] === 0 ? more.quiet ?? 0 : 0) * come;
      const [x, y] = [map.x[r]! + rooms[i + 2]!, map.y[r]! + rooms[i + 3]!];
      if (much <= 0 || x < b.minX - 1 || x > b.maxX + 1 || y < b.minY - 1 || y > b.maxY + 1) continue;
      const p = cam.project(x, y, height(r, x, y));
      if (!p || p.x < -20 || p.y < -20 || p.x > cam.w + 20 || p.y > cam.h + 20) continue;
      if (fog && fog.at(map.x[r]! + 0.5, map.y[r]! + 0.5) <= 0.55) continue;
      const near = you ? nearness(Math.hypot(map.x[r]! - you[0], map.y[r]! - you[1])) : 0;
      const firm = Math.max(near, rooms[i + 1] ? NEWS_IS : 0);
      const s = Math.min(9.5, Math.max(5.6, cam.scaleAt(p.d) * 0.100));
      const [u, w] = r === more.own?.room ? more.own.corner(s) : [p.x, p.y];
      v.push(u, w, s, much * (REST_IS + (0.95 - REST_IS) * firm), green + PRINT * (1 - firm));
    }
    if (!v.n) return;
    const { gl } = this;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w, cam.h).set('uInk', 0.45, 0.075, 0.065).set('uRim', 0.93, 0.84, 0.68, 0.74).set('uDarkInk', 0.46, 0.74, 0.40).set('uDarkRim', 0.02, 0.05, 0.02, 0.85).tex('uTex', 0, this.tex);
    this.mesh.give(v.data).draw();
  }
  dispose(): void {
    this.prog.dispose();
    this.mesh.dispose();
    if (this.tex) this.gl.deleteTexture(this.tex);
  }
}
export { PAINT as RIDER_PAINT };
