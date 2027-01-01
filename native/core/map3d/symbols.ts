// The rooms' signs on the Landscape: shops, guilds, keys, water, dangers, as
// small painted boards of our own (badges.ts), whatever tileset the flat map
// has. They stand upright over the near edge of the room, so that the land is a
// map too. Danger comes first, then the places one goes to, last food and herbs
// and what else lies about: that is their order in a room, how large they are, how
// strong, and how far out they are seen (`RANK`). Each stands in a corner of its own room.

import { besideGates } from './gates';
import type { Camera } from './camera';
import { type Flag, FLAGS, badgesOf } from '../../../src/map/signs';
import { ACROSS, BADGES, CELL, DOWN, SHAPE_AT, discOf, draw as drawAll, paintOf } from './badges';
import type { Taken } from './labels';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import type { Slow } from './slow';
import { type World } from './world';

/** What kills; what attacks; a place one goes to; what lies there. */
export const RANK = { KILLS: 0, DANGER: 1, PLACE: 2, SUPPLY: 3, /** A room that kills: before all others, and never gone however far off. */ DEATH: 4 } as const;
/** By rank: from rooms of so many CSS px on it is seen, its half size as a share of the room, and that size's least and most (CSS px). */
const BY: readonly { from: number; share: number; least: number; most: number }[] = [
  { from: 9, share: 0.172, least: 6.6, most: 18 },
  { from: 22, share: 0.138, least: 6, most: 14.5 },
  { from: 26, share: 0.150, least: 6.6, most: 15.5 },
  { from: 50, share: 0.112, least: 5.8, most: 11.5 },
  { from: -4, share: 0.172, least: 5.4, most: 18 },
];
/** It comes over so many px more. */
const COMES = 4;
const PLACES: ReadonlySet<Flag> = new Set<Flag>(['key', 'treasure', 'quest_mob', 'stable', 'coach', 'ferry', 'mail']);
/** Of each of FLAGS. */
export const RANKS: readonly number[] = FLAGS.map((f) => {
  const { family } = BADGES[f];
  if (f === 'deathtrap') return RANK.DEATH;
  if (f === 'super_mob' || f === 'elite_mob') return RANK.KILLS;
  return family === 'danger' ? RANK.DANGER : family === 'trade' || family === 'inn' || family === 'guild' || PLACES.has(f) ? RANK.PLACE : RANK.SUPPLY;
});
/** By rank, the first in a room first. */
const ORDER = [1, 2, 3, 4, 0] as const;
const MOST = 3;
/** Below this only the first of a room is shown; all from here, or while its box is open. */
const ALL = 58;
export const sizeAt = (rank: number, px: number): number => Math.min(BY[rank]!.most, Math.max(BY[rank]!.least, px * BY[rank]!.share));
export const seenAt = (rank: number, px: number): number => Math.min(1, Math.max(0, (px - BY[rank]!.from) / COMES));
/**
 * Where the `k`th of `n` signs stands in its room, as the eye has it: from its middle to the right and down, in rooms; `s`: half a sign, in rooms.
 * The first in the corner down to the left, the next down to the right, a third half behind that: the ways through the room stay free.
 */
export function cornerOf(k: number, s: number): [right: number, down: number] {
  const off = Math.max(0, Math.min(0.31, 0.47 - s));
  return k === 0 ? [-off, off] : k === 1 ? [off, off] : [Math.max(-off, off - s * 1.25), off];
}
/** So much of the disc's half width is the picture's half width: its shapes are round about, and fill the board. */
const FILLS = 1.2;
/** What each kind looks like, as the shader has it: its picture, disc, paint and accent. */
export const LOOKS = FLAGS.map((f) => {
  const b = BADGES[f];
  const at = SHAPE_AT[b.shape];
  return [at % ACROSS, Math.floor(at / ACROSS), ...discOf(b), ...paintOf(b), ...(b.accent ?? paintOf(b))];
});

/** Ms the pen works at a time; the pause after it is a ms at least. */
const WORK_MS = 2;

/** The sheet of pictures, drawn a little at a time; null: `gone` came first. */
export async function sheetOf(gl: GL, gone: () => boolean): Promise<WebGLTexture | null> {
  const [w, h] = [CELL * ACROSS, CELL * DOWN];
  const sheet = texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
  const steps = drawAll();
  for (let done = false; !done; ) {
    await new Promise((f) => setTimeout(f, 1));
    if (gone()) {
      gl.deleteTexture(sheet);
      return null;
    }
    const end = performance.now() + WORK_MS;
    while (!done && performance.now() < end) {
      const n = steps.next();
      done = !!n.done;
      if (!n.value) continue;
      const { at, data } = n.value;
      const rgba = new Uint8Array(CELL * CELL * 4);
      for (let i = 0; i < CELL * CELL; i++) [rgba[i * 4], rgba[i * 4 + 1]] = [data[i * 2]!, data[i * 2 + 1]!];
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (at % ACROSS) * CELL, Math.floor(at / ACROSS) * CELL, CELL, CELL, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    }
  }
  gl.bindTexture(gl.TEXTURE_2D, sheet);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);
  return sheet;
}

/** `quiet`: how much of the land's signs is seen from another layer; `own`: the player's room, and where its signs stand, k by k, half their size; `corner`: its north-east one (no-ride.ts); `taken`: told where they are. */
export interface SignsMore { quiet?: number; own?: { room: number; corner(s: number): [number, number]; at(k: number, s: number): [number, number] } | null; taken?: Taken; /** Rooms whose ways up and down are lit (stair-signs.ts). */ lit?: ReadonlySet<number> }

export class Symbols {
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly v = new Floats();
  private tex: WebGLTexture | null = null;
  private gone = false;
  /** Rooms that have any: the room, and up to MOST kinds (-1: none). */
  private rooms = new Int32Array(0);
  /** The room whose box is open, or -1. */
  hover = -1;
  /** Where the last frame has signs: x, y, half size (CSS px), room, kind. */
  private readonly there: number[] = [];
  /** 0 by day .. 1 at night: paint in the dark is not as bright (it is read against less). */
  night = 0;

  constructor(private readonly gl: GL, private readonly changed: () => void) {
    this.prog = new Program(gl, 'symbols', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aAt; // CSS px, half size, how much it is seen
layout(location = 2) in vec2 aPic; // its place in the sheet
layout(location = 3) in vec3 aDisc;
layout(location = 4) in vec3 aPaint;
layout(location = 5) in vec3 aAccent;
uniform vec2 uSize;
out vec2 vQ;
flat out vec2 vPic;
flat out vec3 vDisc, vPaint, vAccent;
flat out float vSeen;
void main() {
  vQ = aQ;
  vPic = aPic;
  vDisc = aDisc;
  vPaint = aPaint;
  vAccent = aAccent;
  vSeen = aAt.w;
  vec2 p = aAt.xy + vec2(aQ.x, -aQ.y) * aAt.z;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uDim;
in vec2 vQ;
flat in vec2 vPic;
flat in vec3 vDisc, vPaint, vAccent;
flat in float vSeen;
out vec4 o;
void main() {
  float d = length(vQ), w = fwidth(d);
  vec2 q = vec2(vQ.x, -vQ.y) * ${(FILLS / 2).toFixed(2)};
  // (Clamped, so that no neighbour shines in; a little sharper than the mean of its dots.)
  vec4 t = texture(uTex, (vPic + clamp(q + 0.5, 0.02, 0.98)) / vec2(${ACROSS}.0, ${DOWN}.0), -0.5) * step(max(abs(q.x), abs(q.y)), 0.48);
  // What lies there is no board: its shape alone, on a little dark that parts it from the ground.
  if (vSeen > 1.5) {
    // (And an edge close about it, or it is lost on snow and on roofs.)
    float ink = max(t.r, t.g), edge = smoothstep(0.03, 0.30, max(dot(texture(uTex, (vPic + clamp(q + 0.5, 0.02, 0.98)) / vec2(${ACROSS}.0, ${DOWN}.0), 1.6).rg, vec2(1.0)), 0.0)) * step(max(abs(q.x), abs(q.y)), 0.48);
    float dark = max((1.0 - smoothstep(0.30, 1.0, d)) * 0.50, edge * 0.86);
    vec3 is = mix(vPaint, vAccent, t.g / max(ink, 1e-3)) * 0.94;
    o = vec4(is * uDim * ink, ink + dark * (1.0 - ink)) * (vSeen - 2.0);
    return;
  }
  // A board: a little light from above, a painted rim, and a dark edge that parts it from snow and lit streets.
  vec3 c = vDisc * (1.0 + 0.22 * vQ.y - 0.14 * d);
  c = mix(c, mix(vDisc, vec3(1.0, 0.92, 0.76), 0.62), smoothstep(0.84 - w, 0.84, d));
  c = mix(c, vPaint * (0.96 + 0.06 * vQ.y), t.r);
  c = mix(c, vAccent, t.g);
  c = mix(c, vec3(0.035, 0.03, 0.028), smoothstep(0.93 - w, 0.93, d));
  float a = (1.0 - smoothstep(1.0 - w, 1.0, d)) * vSeen;
  o = vec4(c * uDim, 1.0) * a;
}`);
    this.mesh = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4], [2, 2], [3, 3], [4, 3], [5, 3]]);
  }

  /** The pictures are drawn, a little at a time; done when they are there. */
  async load(): Promise<void> {
    this.tex = await sheetOf(this.gl, () => this.gone);
    if (this.tex) this.changed();
  }

  *setWorld(o: World): Slow {
    const out: number[] = [];
    const { map } = o;
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 1024 === 0) yield;
      if (!map.mobFlags[r] && !map.loadFlags[r]) continue;
      const shown = badgesOf(map.mobFlags[r]!, map.loadFlags[r]!).map((k) => [RANKS[k]!, k] as const).sort((a, b) => ORDER[a[0]]! - ORDER[b[0]]!).map(([, k]) => k).slice(0, MOST);
      if (shown.length) out.push(r, shown[0]!, shown[1] ?? -1, shown[2] ?? -1);
    }
    this.rooms = Int32Array.from(out);
  }

  /** Not where a look has its own (style.ts `Look.signs`). */
  shown = true;
  /** Then those of the player's own room may be drawn alone, from this sheet. */
  ownFrom: (() => WebGLTexture | null) | null = null;

  draw(cam: Camera, o: World, layer: number, height: (room: number, x: number, y: number) => number, fog: { at(x: number, y: number): number } | null = null, more: SignsMore = {}): void {
    this.there.length = 0;
    const tex = this.shown ? this.tex : (this.ownFrom?.() ?? null);
    const own = more.own?.room;
    if (!tex || (!this.shown && own === undefined)) return;
    const { map } = o;
    const { rooms, v } = this;
    const b = cam.bounds();
    v.clear();
    // (As the eye has it, whichever way the map is turned: down to the left is a corner of the picture.)
    const [cos, sin] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
    const { aside } = besideGates(map, cam, (x, y) => height(-1, x, y));
    for (let i = 0; i < rooms.length; i += 4) {
      const r = rooms[i]!;
      if (!this.shown && r !== own) continue;
      const much = map.z[r] === layer ? 1 : map.z[r] === 0 ? more.quiet ?? 0 : 0;
      if (much <= 0) continue;
      const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
      if (x < b.minX - 1 || x > b.maxX + 1 || y < b.minY - 1 || y > b.maxY + 1) continue;
      const all = cam.scale >= ALL || r === this.hover || !this.shown;
      const hovers = r === this.hover || r === own;
      if (!hovers && seenAt(RANKS[rooms[i + 1]!]!, cam.scale) <= 0) continue;
      if (fog && fog.at(x, y) <= 0.55) continue; // (Not told, as the names.)
      // (The third first: it stands half behind the second.)
      for (let k = MOST - 1; k >= 0; k--) {
        const kind = rooms[i + 1 + k]!;
        if (kind < 0 || (k > 0 && !all)) continue;
        const rank = RANKS[kind]!;
        const seen = hovers ? 1 : seenAt(rank, cam.scale);
        if (seen <= 0) continue;
        const [right, down] = cornerOf(k, sizeAt(rank, cam.scale) / cam.scale);
        const [px, py] = [x + right * cos + down * sin, y + right * sin - down * cos];
        const p = cam.project(px, py, height(r, px, py));
        if (!p || p.x < -20 || p.y < -20 || p.x > cam.w + 20 || p.y > cam.h + 20) continue;
        const s = sizeAt(rank, cam.scaleAt(p.d));
        const [across, off] = r === own ? [0, 0] : aside(p.x, p.y, s);
        // (Where the player stands: between the arrows round the token.)
        const [u, w] = r === own ? more.own!.at(k, s) : [p.x + across, p.y - s * 0.12 + off];
        more.taken?.round(u, w, s * 0.95);
        v.push(u, w, s, seen * much + (rank === RANK.SUPPLY ? 2 : 0), ...LOOKS[kind]!);
        this.there.push(u, w, s, r, kind);
      }
    }
    if (!v.n) return;
    const { gl } = this;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w, cam.h).set('uDim', 1 - 0.1 * this.night).tex('uTex', 0, tex);
    this.mesh.give(v.data).draw();
  }
  /** One room's (`kinds`: `badgesOf`), side by side about a place in a picture of w x h (CSS px): the flat map's, by the token that hides them. */
  row(w: number, h: number, x: number, y: number, s: number, kinds: readonly number[]): void {
    if (!this.tex || !kinds.length) return;
    const { gl, v } = this;
    v.clear();
    kinds.forEach((kind, k) => v.push(x + (k - (kinds.length - 1) / 2) * s * 1.9, y, s, 1, ...LOOKS[kind]!));
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', w, h).set('uDim', 1).tex('uTex', 0, this.tex);
    this.mesh.give(v.data).draw();
  }
  /** The sign at a point of the picture (CSS px): its room and what it stands for. */
  at(x: number, y: number): { room: number; flag: Flag } | null {
    const t = this.there;
    // (What is drawn last lies on top.)
    for (let i = t.length - 5; i >= 0; i -= 5) if (Math.hypot(x - t[i]!, y - t[i + 1]!) <= t[i + 2]! + 1) return { room: t[i + 3]!, flag: FLAGS[t[i + 4]!]! };
    return null;
  }
  dispose(): void {
    this.gone = true;
    this.prog.dispose();
    this.mesh.dispose();
    if (this.tex) this.gl.deleteTexture(this.tex);
  }
}
