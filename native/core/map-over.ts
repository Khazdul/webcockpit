// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 The WebCockpit Authors
// Draws in the projection derived from MMapper 26.06.0
// (https://github.com/MUME/MMapper), Copyright (C) 2019-2026 The MMapper
// Authors; see ../../src/map/render/shaders.ts and THIRD_PARTY_NOTICES.md
// "MMapper-derived code".
//
// The flat map with what is the app's own drawn on it, over the rooms and
// under the characters: the way to a room as a thread of light, the
// player's pins, and the room that is pointed at in the search. The data
// is the scene's (../../src/map/scene.ts `route`, `pins`, `found`, `spot`).
//
// Everything stands on the layer it is of, in the map's own projection;
// what is of another layer than the one in view is faint. Nothing here
// moves by itself: a new route is lit along its length once, then the map
// rests.

import type { MapData } from '../../src/map/model';
import type { Scene, SceneFound } from '../../src/map/scene';
import { type View, pxPerRoom } from '../../src/map/view';
import { FlatMap } from './map-render/flat';
import { GroupNames } from './map-render/group-names';
import { KIND, type Mark } from './map-render/marks';
import { badgesOf } from '../../src/map/signs';
import { Symbols } from './map3d/symbols';
import { FOUND_INK, signSvg } from '../../src/map/pins';

type GL = WebGL2RenderingContext;

const PROJ = /* glsl */ `#version 300 es
uniform vec4 uView;
uniform vec4 uPx; // CSS px of the canvas; px a room; the layer in view
vec4 proj(vec3 p) { return vec4((p.x - uView.x) * uView.z, (p.y - uView.y) * uView.w, 0.0, 60.0 - 7.0 * p.z); }
float here(float z) { return 1.0 - smoothstep(0.05, 0.6, abs(z - uPx.w)); }
`;
const LINE_VS = `${PROJ}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aSide; // the normal, and which side
layout(location = 2) in vec2 aAt; // rooms from its start, and 1 where one step is a long way over the map
uniform float uWide;
out float vSide;
out float vAt;
out float vHere;
void main() {
  vec4 p = proj(aPos);
  p.xy += aSide.xy * uWide * 2.0 / uPx.xy * p.w;
  gl_Position = p;
  vSide = aSide.z;
  vAt = aAt.x;
  vHere = here(aPos.z) * (1.0 - 0.62 * aAt.y);
}`;
const LINE_FS = /* glsl */ `#version 300 es
precision highp float;
in float vSide;
in float vAt;
in float vHere;
uniform float uWide;
uniform float uCore;
uniform vec3 uTo; // its length in rooms, where its light is (-9: nowhere), px a room
uniform vec3 uInk;
out vec4 o;
void main() {
  float d = abs(vSide) * uWide;
  float in1 = 1.0 - smoothstep(uCore - 0.7, uCore + 0.7, d);
  float rim = 1.0 - smoothstep(uCore + 0.4, uCore + 2.2, d);
  float glow = exp(-d * d / (uWide * uWide * 0.13));
  // The light passes along it, and leaves it lit behind.
  float lead = uTo.y < -8.0 ? 1.0 : smoothstep(uTo.y + 0.6, uTo.y - 0.2, vAt);
  float head = uTo.y < -8.0 ? 0.0 : exp(-pow((vAt - uTo.y) * uTo.z / 34.0, 2.0));
  // Small darts, the way it goes.
  float every = max(1.0, ceil(34.0 / uTo.z));
  float along = (fract(vAt / every) - 0.5) * every * uTo.z;
  float dart = 1.0 - smoothstep(0.7, 1.7, abs(along + d * 1.15) - 0.55);
  dart *= in1;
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
  float k = lead * mix(0.2, 1.0, vHere);
  // Straight alpha, for the map's own blending.
  o = vec4(a > 0.0 ? col / a : vec3(0.0), a * k);
}`;
const SIGN_VS = `${PROJ}
uniform vec3 uAt;
uniform vec4 uBox; // px from the place: left, top, width, height (y down)
out vec2 vTc;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec4 p = proj(uAt);
  vec2 px = uBox.xy + c * uBox.zw;
  p.xy += vec2(px.x, -px.y) * 2.0 / uPx.xy * p.w;
  gl_Position = p;
  vTc = c;
}`;
const SIGN_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vTc;
uniform sampler2D uTex;
uniform float uA;
out vec4 o;
void main() {
  vec4 t = texture(uTex, vTc);
  o = vec4(t.a > 0.0 ? t.rgb / t.a : vec3(0.0), t.a * uA);
}`;
const SPOT_VS = `${PROJ}
uniform vec3 uAt;
uniform float uHalf; // of the quad, px
out vec2 vPx;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec4 p = proj(uAt);
  vPx = c * uHalf;
  p.xy += vPx * 2.0 / uPx.xy * p.w;
  gl_Position = p;
}`;
const SPOT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vPx;
uniform vec3 uSpot; // half its square, px; how far it has come; -
uniform vec3 uInk;
out vec4 o;
float box(vec2 p, float h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float grow = uSpot.y;
  float h = uSpot.x + 3.0 + (1.0 - grow) * 26.0;
  float d = box(vPx, h, 6.0);
  float line = 1.0 - smoothstep(0.9, 2.0, abs(d));
  float dark = (1.0 - smoothstep(2.0, 4.2, abs(d))) * 0.6;
  float glow = exp(-abs(d) / 9.0) * 0.55 * step(0.0, d) + exp(-abs(d) / 5.0) * 0.3 * step(d, 0.0);
  float a = line + dark * (1.0 - line);
  vec3 c = mix(uInk, vec3(1.0, 0.97, 0.88), 0.35) * line + vec3(0.05, 0.03, 0.01) * dark * (1.0 - line);
  float g = glow * (1.0 - a);
  c += uInk * g;
  a += g;
  o = vec4(a > 0.0 ? c / a : vec3(0.0), a * grow);
}`;

// Every room that a search found: near, its square's edge; from afar a ring that never gets too small to see. And
// those the player has marked (`uKept`): the square lit, and a larger dot that is filled.
const FOUND_VS = `${PROJ}
layout(location = 0) in vec4 aAt; // and how strong
uniform float uHalf; // of a room, px
out vec2 vPx;
out float vA;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec4 p = proj(aAt.xyz);
  vPx = c * (max(uHalf, 7.0) + 12.0);
  p.xy += vPx * 2.0 / uPx.xy * p.w;
  gl_Position = p;
  vA = mix(0.4, 1.0, here(aAt.z)) * aAt.w;
}`;
const FOUND_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vPx;
in float vA;
uniform float uHalf;
uniform float uKept;
uniform vec3 uInk;
out vec4 o;
float box(vec2 p, float h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float near = smoothstep(6.0, 11.0, uHalf);
  float h = mix(mix(4.4, 6.2, uKept), max(uHalf - 1.5, 4.4), near);
  float d = box(vPx, h, min(h, 5.0));
  float body = 1.0 - smoothstep(-0.6, 0.6, d);
  float edge = 1.0 - smoothstep(0.5 + uKept * 0.8, 1.6 + uKept * 0.8, abs(d + 0.9 + uKept * 0.6));
  // (The ring's inside is dark, so that it is seen on light ground.)
  float a = mix(mix(max(edge, body * 0.45), body, uKept), max(edge * 0.95, body * (0.06 + 0.3 * uKept)), near);
  vec3 c = mix(mix(uInk * mix(edge, 1.0, uKept), uInk, near), vec3(0.95, 1.0, 0.98), uKept * mix(1.0 - smoothstep(1.6, 3.6, length(vPx)), edge * 0.25, near)) * a;
  float rim = (1.0 - smoothstep(1.2, 2.6, d)) * smoothstep(-0.6, 0.6, d) * 0.75 * (1.0 - a);
  c += vec3(0.01, 0.06, 0.05) * rim;
  a += rim;
  float g = exp(-max(d, 0.0) / 4.0) * (0.25 + 0.3 * uKept) * step(0.0, d) * (1.0 - a);
  c += uInk * g;
  a += g;
  o = vec4(a > 0.0 ? c / a : vec3(0.0), a * vA);
}`;

/** The colour of 0xRRGGBB, 0 to 1. */
export const inkOf = (c: number): [number, number, number] => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
/** What a mark is worth where only a description has the word. */
export const WEAK = 0.5;
const GOLD: readonly [number, number, number] = [0.98, 0.74, 0.31];

interface Prog {
  p: WebGLProgram;
  u(name: string): WebGLUniformLocation | null;
}
function program(gl: GL, vs: string, fs: string): Prog {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`map-over: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`map-over: ${gl.getProgramInfoLog(p)}`);
  const known = new Map<string, WebGLUniformLocation | null>();
  return { p, u: (n) => (known.has(n) ? known.get(n)! : (known.set(n, gl.getUniformLocation(p, n)), known.get(n)!)) };
}

type P3 = [number, number, number];

interface Point {
  p: P3;
  s: number;
}
/** Rooms farther apart than this are drawn in different places, though one step leads between them. */
const APART = 3;

/** The line through the rooms' middles, its corners rounded; each point with its place along the route in rooms. */
export function threadOf(at: readonly P3[]): Point[] {
  const out: Point[] = [];
  const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const far = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // (Rooms drawn far apart are one step all the same, but the line is as long as it looks.)
  let s = 0;
  at.forEach((b, i) => {
    const [a, c] = [at[i - 1], at[i + 1]];
    if (a) s += Math.max(0.001, far(a, b));
    if (!a || !c) return void out.push({ p: b, s });
    const [ab, bc] = [far(a, b), far(b, c)];
    const [r, q] = [Math.min(0.42, ab / 2), Math.min(0.42, bc / 2)];
    // Straight on (or straight back): nothing to round.
    const turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(turn) < 1e-6 || r === 0 || q === 0) return void out.push({ p: b, s });
    const [p0, p2] = [mix(b, a, r / ab), mix(b, c, q / bc)];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      out.push({ p: mix(mix(p0, b, t), mix(b, p2, t), t), s: s - r * (1 - t) + q * t });
    }
  });
  return out;
}
/** Triangles for it: place, normal and side, how far along, and whether it is a long way over the map. */
export function ribbon(line: readonly Point[]): Float32Array {
  const v: number[] = [];
  const dir = (i: number): [number, number] | null => {
    const [a, b] = [line[i]?.p, line[i + 1]?.p];
    if (!a || !b) return null;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return l > 1e-6 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : null;
  };
  const normal = (i: number): [number, number] => {
    const [a, b] = [dir(i - 1) ?? dir(i), dir(i) ?? dir(i - 1)];
    if (!a || !b) return [0, 1];
    let [x, y] = [a[0] + b[0], a[1] + b[1]];
    const l = Math.hypot(x, y);
    // (Straight back: across what comes.)
    if (l < 0.2) [x, y] = b;
    else [x, y] = [x / l, y / l];
    return [-y, x];
  };
  const ns = line.map((_, i) => normal(i));
  const put = (i: number, side: number, long: number): void => {
    const { p, s } = line[i]!;
    v.push(p[0], p[1], p[2], ns[i]![0] * side, ns[i]![1] * side, side, s, long);
  };
  for (let i = 0; i + 1 < line.length; i++) {
    const long = line[i + 1]!.s - line[i]!.s > APART ? 1 : 0;
    put(i, -1, long), put(i, 1, long), put(i + 1, 1, long);
    put(i, -1, long), put(i + 1, 1, long), put(i + 1, -1, long);
  }
  return new Float32Array(v);
}

/** A sign's picture, px. */
const SIGN = 128;

export class OverMap extends FlatMap {
  private readonly g: GL;
  private rooms: MapData | null = null;
  private own: Pick<Scene, 'route' | 'pins' | 'found' | 'kept' | 'spot' | 'room'> & Partial<Pick<Scene, 'members' | 'color'>> = { room: null };
  /** The room the mouse rests on; -1: none. */
  over = -1;
  /** The same, also when it is in the fog: it is lit. */
  shone = -1;
  /** The room of the one whom the view follows; null: the player's own. */
  led: number | null = null;
  private line: Prog | null = null;
  private sign: Prog | null = null;
  private ring: Prog | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private none: WebGLVertexArrayObject | null = null;
  private dots: Prog | null = null;
  /** What was found, and what is marked. */
  private readonly marks: ({ vao: WebGLVertexArrayObject; vbo: WebGLBuffer; of: readonly number[] | null; count: number } | null)[] = [null, null];
  private madeWay: { rooms: readonly number[]; count: number; long: number } | null = null;
  private readonly signs = new Map<string, WebGLTexture>();
  private px = { w: 1, h: 1 };

  constructor(gl: GL, ...rest: ConstructorParameters<typeof FlatMap> extends [unknown, ...infer R] ? R : never) {
    super(gl, ...rest);
    this.g = gl;
    this.sayNames = (labels, out) => {
      const { letters, seen: v, rooms: m } = this;
      if (!letters || !v || !m) return;
      const s = pxPerRoom(v.zoom, v.layer);
      const { w, h } = this.px;
      const { room, members = [] } = this.own;
      const tokens = [...new Set([room, ...members.map((q) => q.room)])].flatMap((r): [number, number, number][] => {
        if (r === null || r < 0 || r >= m.roomCount || m.z[r] !== v.layer) return [];
        return [[w / 2 + (m.x[r]! + 0.5 - v.x) * s, h / 2 - (m.y[r]! + 0.5 - v.y) * s, s < 20 ? s / 2 + (r === room ? 6 : 3) : s * 0.42]];
      });
      // (And the arrows at the edge.)
      for (const q of labels) if (q.edge) tokens.push([q.x, q.y, 14]);
      this.called.lay(letters, s < 20 ? labels.map((q) => ({ ...q, up: Math.max(q.up, s / 2 + 4) })) : labels, { w, h, dpr: this.ratio, s, tokens, ...(this.led === null ? {} : { led: [m.x[this.led], m.y[this.led], m.z[this.led]].join() }) }, out);
    };
  }
  private readonly called = new GroupNames();
  private seen: View | null = null;
  private ratio = 1;
  override setMap(map: MapData | null): void {
    super.setMap(map);
    this.rooms = map;
    this.madeWay = null;
    for (const m of this.marks) if (m) m.of = null;
    this.own = { room: null };
  }
  override resize(width: number, height: number, dpr: number): void {
    super.resize(width, height, dpr);
    this.px = { w: width / dpr, h: height / dpr };
    this.ratio = dpr;
  }
  override setScene(s: Scene): void {
    super.setScene(s);
    this.own = s;
  }
  override dispose(): void {
    const { g } = this;
    for (const t of this.signs.values()) g.deleteTexture(t);
    if (this.vbo) g.deleteBuffer(this.vbo);
    for (const m of this.marks) if (m) g.deleteBuffer(m.vbo);
    for (const v of [this.vao, this.none, ...this.marks.map((m) => m?.vao)]) if (v) g.deleteVertexArray(v);
    for (const p of [this.line, this.sign, this.ring, this.dots]) if (p) g.deleteProgram(p.p);
    this.badges?.dispose();
    super.dispose();
  }

  private use(p: Prog, v: View): void {
    const { g } = this;
    const { w, h } = this.px;
    g.useProgram(p.p);
    g.uniform4f(p.u('uView')!, v.x, v.y, (5280 * v.zoom) / w, (5280 * v.zoom) / h);
    g.uniform4f(p.u('uPx')!, w, h, pxPerRoom(v.zoom, v.layer), v.layer);
  }
  private at(r: number): P3 {
    const m = this.rooms!;
    return [m.x[r]! + 0.5, m.y[r]! + 0.5, m.z[r]!];
  }

  /** Over the finished map (and its fog), under the characters: called by map3d/styled.ts. */
  drawOver(v: View): void {
    const m = this.rooms;
    const { route, pins, found, kept, spot } = this.own;
    if (m) this.drawLive(this.g, v, this.now(m, v));
    if (!m || (!route && !pins && !found && !kept && !spot)) return;
    const { g } = this;
    g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA);
    const s = pxPerRoom(v.zoom, v.layer);
    this.none ??= g.createVertexArray()!;
    if (found) this.mark(v, found, s, 0);
    if (kept) this.mark(v, { rooms: kept, weak: kept.length }, s, 1);
    if (route) this.route(v, route.rooms, route.light, s);
    if (spot && spot.room < m.roomCount) {
      this.ring ??= program(g, SPOT_VS, SPOT_FS);
      const p = this.ring;
      this.use(p, v);
      g.uniform3f(p.u('uAt')!, ...this.at(spot.room));
      g.uniform1f(p.u('uHalf')!, s / 2 + 60);
      g.uniform3f(p.u('uSpot')!, Math.max(7, s / 2), spot.grown, 0);
      g.uniform3f(p.u('uInk')!, ...GOLD);
      g.bindVertexArray(this.none);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    // Its point is in the room's middle; one beside the player's token.
    const size = Math.max(15, Math.min(34, s * 0.62));
    for (const q of pins ?? []) {
      if (q.room >= m.roomCount || Math.abs(m.z[q.room]! - v.layer) > 0) continue;
      const at = this.at(q.room);
      const off = q.room === this.own.room ? s * 0.34 : 0;
      if (Math.abs(at[0] - v.x) * s > this.px.w / 2 + 40 || Math.abs(at[1] - v.y) * s > this.px.h / 2 + 40) continue;
      this.put(v, `${q.pin}|${q.color}`, at, [-size / 2 + off, -size * 0.94 - off, size, size]);
    }
    // (As the one in 3D, map3d/guide.ts.)
    if (spot && spot.room < m.roomCount && spot.room !== this.own.room && s < 24) this.put(v, 'lit', this.at(spot.room), [-14, -14, 28, 28], Math.min(1, (24 - s) / 6) * (m.z[spot.room] === v.layer ? 1 : 0.5));
    g.bindVertexArray(null);
  }

  private badges: Symbols | null = null;
  override render(v: View): void {
    this.seen = v;
    this.spot.over = this.over;
    super.render(v);
    this.holds(v);
  }
  /** What the player's room holds, over the edge of the token that hides it. */
  private holds(v: View): void {
    const m = this.rooms;
    const r = this.own.room;
    const s = pxPerRoom(v.zoom, v.layer);
    if (!m || r === null || r < 0 || r >= m.roomCount || m.z[r] !== v.layer || s < 28 || (!m.mobFlags[r] && !m.loadFlags[r])) return;
    if (!this.badges) {
      this.badges = new Symbols(this.g, this.again);
      void this.badges.load();
    }
    const [x, y] = [this.px.w / 2 + (m.x[r]! + 0.5 - v.x) * s, this.px.h / 2 - (m.y[r]! + 0.96 - v.y) * s];
    this.badges.row(this.px.w, this.px.h, x, y, Math.max(7, Math.min(14, s * 0.16)), badgesOf(m.mobFlags[r]!, m.loadFlags[r]!).slice(0, 3));
  }

  /** The room whose box is open is lit, in a frame; and from afar, where a token is only a square, a ring round the player and a dot for each other. */
  private now(m: MapData, v: View): Mark[] {
    const s = pxPerRoom(v.zoom, v.layer);
    const out: Mark[] = [];
    const put = (r: number, kind: number, ink: readonly [number, number, number], a: number): void => void out.push([m.x[r]!, m.y[r]!, m.z[r]!, 0.5, 0.5, kind, 0, ...ink, a, 0, 0]);
    const on = (r: number | null): r is number => r !== null && r >= 0 && r < m.roomCount;
    const far = 1 - Math.min(1, Math.max(0, (s - 15) / 5));
    if (far > 0) {
      const { room, members = [], color } = this.own;
      for (const q of members) if (on(q.room) && q.room !== room) put(q.room, KIND.DOT, inkOf(q.color), far);
      if (on(room) && color !== undefined) put(room, KIND.RING, inkOf(color), far);
    }
    if (on(this.shone) && m.z[this.shone] === v.layer) put(this.shone, KIND.FRAME, [1, 1, 1], 1);
    return out;
  }

  private mark(v: View, { rooms, weak }: SceneFound, s: number, kept: 0 | 1): void {
    const { g } = this;
    const m = this.rooms!;
    let marks = this.marks[kept];
    if (!marks) {
      marks = this.marks[kept] = { vao: g.createVertexArray()!, vbo: g.createBuffer()!, of: null, count: 0 };
      g.bindVertexArray(marks.vao);
      g.bindBuffer(g.ARRAY_BUFFER, marks.vbo);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 4, g.FLOAT, false, 16, 0);
      g.vertexAttribDivisor(0, 1);
    }
    if (marks.of !== rooms) {
      // (The weaker first: the best lie on top.)
      const at = rooms.flatMap((r, i) => (r >= 0 && r < m.roomCount ? [[...this.at(r), i < weak ? 1 : WEAK]] : [])).reverse();
      g.bindBuffer(g.ARRAY_BUFFER, marks.vbo);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(at.flat()), g.STATIC_DRAW);
      marks.of = rooms;
      marks.count = at.length;
    }
    this.dots ??= program(g, FOUND_VS, FOUND_FS);
    const p = this.dots;
    this.use(p, v);
    g.uniform1f(p.u('uHalf')!, s / 2);
    g.uniform1f(p.u('uKept')!, kept);
    g.uniform3f(p.u('uInk')!, ...inkOf(FOUND_INK));
    g.bindVertexArray(marks.vao);
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, marks.count);
  }

  private route(v: View, rooms: readonly number[], light: number | undefined, s: number): void {
    const { g } = this;
    const m = this.rooms!;
    if (this.madeWay?.rooms !== rooms) {
      if (rooms.some((r) => !(r >= 0 && r < m.roomCount))) return;
      const line = threadOf(rooms.map((r) => this.at(r)));
      const data = ribbon(line);
      if (!this.vao) {
        this.vao = g.createVertexArray()!;
        this.vbo = g.createBuffer()!;
        g.bindVertexArray(this.vao);
        g.bindBuffer(g.ARRAY_BUFFER, this.vbo);
        for (const [loc, n, off] of [[0, 3, 0], [1, 3, 3], [2, 2, 6]] as const) {
          g.enableVertexAttribArray(loc);
          g.vertexAttribPointer(loc, n, g.FLOAT, false, 32, off * 4);
        }
      }
      g.bindBuffer(g.ARRAY_BUFFER, this.vbo);
      g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
      this.madeWay = { rooms, count: data.length / 8, long: line.at(-1)?.s ?? 0 };
    }
    this.line ??= program(g, LINE_VS, LINE_FS);
    const p = this.line;
    const core = Math.max(1.5, Math.min(2.7, s * 0.06));
    this.use(p, v);
    g.uniform1f(p.u('uWide')!, core * 4 + 7);
    g.uniform1f(p.u('uCore')!, core);
    g.uniform3f(p.u('uTo')!, this.madeWay.long, light === undefined ? -9 : light * (this.madeWay.long + 2), s);
    g.uniform3f(p.u('uInk')!, ...GOLD);
    g.bindVertexArray(this.vao);
    g.drawArrays(g.TRIANGLES, 0, this.madeWay.count);
    // Where it leaves this layer, and where it ends.
    const size = Math.max(13, Math.min(24, s * 0.44));
    rooms.forEach((r, i) => {
      const next = rooms[i + 1];
      if (next === undefined || m.z[r] === m.z[next] || m.z[r] !== v.layer) return;
      if (s > 13) this.put(v, m.z[next]! > m.z[r]! ? 'up' : 'down', this.at(r), i === 0 ? [size * 0.55, -size * 1.4, size, size] : [-size / 2, -size / 2, size, size]);
    });
    const big = Math.max(20, Math.min(42, s * 0.8));
    const goal = rooms.at(-1)!;
    this.put(v, 'goal', this.at(goal), [-big / 2, -big * 0.92, big, big], m.z[goal] === v.layer ? 1 : 0.4);
  }

  private put(v: View, name: string, at: P3, box: [number, number, number, number], a = 1): void {
    const { g } = this;
    let t = this.signs.get(name);
    if (!t) {
      const [w, h, data] = host.drawing(signSvg(name), SIGN, SIGN);
      t = g.createTexture()!;
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(data));
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      this.signs.set(name, t);
    }
    this.sign ??= program(g, SIGN_VS, SIGN_FS);
    const p = this.sign;
    this.use(p, v);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t);
    g.uniform1i(p.u('uTex')!, 0);
    g.uniform1f(p.u('uA')!, a);
    g.uniform3f(p.u('uAt')!, ...at);
    g.uniform4f(p.u('uBox')!, ...box);
    g.bindVertexArray(this.none);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}
