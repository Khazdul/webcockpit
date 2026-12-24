// The board (track `board`): today's map as a finely made board game. Every
// room is a piece on a table with today's tile on it, bevelled, raised a
// little where the land is; walls and doors stand in it, stairs and shafts
// lead up and down, cords go to rooms further away, and the characters stand
// on feet. What stands where is worked out by board-parts.ts, once a map and
// layer; here it is drawn: a dozen instanced meshes, in chunks.
//
// Shadows are worked out in the shaders (a piece knows how high its four
// neighbours are, the table reads the pieces near a place), so that nothing
// is drawn twice and nothing crawls when the map moves.

import type { BoardLook } from '../lab';
import type { LoadedTiles } from '../../../src/map/render/renderer';
import { type Cords, type Level, type PartName, CORD, END, PARTS, WALL, buildLevel, cellsOf, cordsOf, linesOf, topsOf } from './board-parts';
import { type GL, Floats, Mesh, Program, texture } from './gl';
import { LIGHT_GLSL, type Light, setLight } from './light';
import { type Frame, type MakeStyle, type Style, type StyleHost, gridOf } from './style';
import { type World, roomOn } from './world';

/** EXT_texture_filter_anisotropic, which both the browser and the app have. */
const ANISOTROPY = 0x84fe;
const now = (): number => performance.now();
/** A colour as light. */
const lin3 = (c: readonly number[]): [number, number, number] => [c[0]! ** 2.2, c[1]! ** 2.2, c[2]! ** 2.2];

type Rgb = readonly [number, number, number];
const srgb = (hex: number): [number, number, number] => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2) as [number, number, number];

/** What the board is made of. */
export interface Look {
  /** The table: 0 slate, 1 wood, 2 plain. */
  table: number;
  tableA: number;
  tableB: number;
  /** Lines set into the table. */
  inlay: number;
  /** The pieces' sides, and their worn edges. */
  core: number;
  edge: number;
  /** Walls, borders outdoors, doors, hidden doors, posts. */
  wall: number;
  border: number;
  door: number;
  hidden: number;
  post: number;
  cord: number;
  /** How round the bevel is, 0..1, and how much it shines. */
  bevel: number;
  shine: number;
}
export const LOOKS: Readonly<Record<BoardLook, Look>> = {
  slate: { table: 0, tableA: 0x23272b, tableB: 0x16181b, inlay: 0x6e5c40, core: 0x6b5d4a, edge: 0xb79a68, wall: 0x4b4a4c, border: 0x3c3a38, door: 0xa8622a, hidden: 0x5d5a5a, post: 0xb08a4a, cord: 0xe8dcc0, bevel: 1, shine: 0.5 },
  oak: { table: 1, tableA: 0x4a3322, tableB: 0x2a1d14, inlay: 0xc79a4e, core: 0xc89d62, edge: 0xf0d6a2, wall: 0xb8935f, border: 0x8a6538, door: 0x7c2f1c, hidden: 0xd0b480, post: 0xd9a441, cord: 0xf2e2bd, bevel: 1, shine: 0.35 },
  plain: { table: 2, tableA: 0x2e3436, tableB: 0x272c2e, inlay: 0x3b4245, core: 0x565e62, edge: 0x5a6266, wall: 0x141516, border: 0x1b1d1e, door: 0xc07a34, hidden: 0x2a2624, post: 0x25282a, cord: 0xf0f0ea, bevel: 0.45, shine: 0.1 },
};

/** The board is lit so that it can always be read: night is a dim blue, not black, and shadows are short. */
export function boardLight(l: Readonly<Light>): Light {
  const d = l.dir;
  const flat = Math.hypot(d[0], d[1]) || 1;
  const el = Math.min(0.74, Math.max(0.62, Math.asin(d[2])));
  // Never straight from behind the eye, nor along the rows: walls each way need their shadows.
  const dir: [number, number, number] = [(d[0] / flat) * Math.cos(el), Math.max(-0.55, d[1] / flat) * Math.cos(el), Math.sin(el)];
  const n = Math.hypot(...dir);
  const least = (a: Rgb, b: Rgb): [number, number, number] => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
  const times = (a: Rgb, k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];
  return {
    ...l,
    dir: [dir[0] / n, dir[1] / n, dir[2] / n],
    sun: least(times(l.sun, 0.8), [0.42, 0.52, 0.72]),
    sky: least(times(l.sky, 0.8), [0.24, 0.28, 0.38]),
    ground: least(l.ground, [0.14, 0.14, 0.16]),
    outside: Math.max(l.outside, 0.42),
  };
}

const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
${LIGHT_GLSL}
uniform sampler2DArray uTiles, uTrails;
uniform vec4 uHere;      // 1: this layer's own (0: one below, laid on the table), how it is seen, px a room, have tiles
uniform vec3 uTintDark, uTintSun;
uniform vec3 uCore, uEdge;
uniform float uShine;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float gloss(vec3 n, vec3 p, float hard) {
  vec3 h = normalize(uSunDir + normalize(uEye.xyz - p));
  return pow(max(0.0, dot(n, h)), hard);
}
// How much of a room in the open is seen from within, and a layer that is not one's own.
vec3 seen(vec3 c, float inside) {
  c *= mix(uOutside, 1.0, inside);
  return mix(c * 0.32, c, uHere.y);
}
`;

const VIEW = /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uView;
uniform vec4 uHere;
uniform float uBevel;
`;

/** A rounded square in rings: at the table, at the shoulder, on the bevel, inside it; and its middle. */
function pieceMesh(gl: GL, round: number): Mesh {
  const v: number[] = [];
  const rings = round > 1 ? 4 : 3;
  const n = round * 4;
  for (let k = 0; k < rings; k++) {
    const ring = rings === 3 && k === 2 ? 3 : k;
    for (let c = 0; c < 4; c++) {
      const [cx, cy] = [[1, 1], [0, 1], [0, 0], [1, 0]][c]!;
      for (let i = 0; i < round; i++) {
        const a = ((c + (round > 1 ? i / (round - 1) : 0.5)) * Math.PI) / 2;
        const s = round > 1 ? 1 : Math.SQRT2;
        v.push(cx!, cy!, Math.cos(a) * s, Math.sin(a) * s, ring);
      }
    }
  }
  v.push(0.5, 0.5, 0, 0, 4);
  const index: number[] = [];
  for (let k = 0; k + 1 < rings; k++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [k * n + i, k * n + ((i + 1) % n)];
      index.push(a, b, b + n, a, b + n, a + n);
    }
  }
  for (let i = 0; i < n; i++) index.push((rings - 1) * n + i, (rings - 1) * n + ((i + 1) % n), rings * n);
  return new Mesh(gl, [[0, 4], [1, 1]], new Float32Array(v), new Uint16Array(index), [[2, 4], [3, 4], [4, 4]]);
}

/** A beam along a side: its profile (which corner of it, `aAt.y`) along two ends, and what closes the ends. */
function beamMesh(gl: GL): Mesh {
  const v: number[] = [];
  const strip = (p: number, q: number, n: [number, number]): void => {
    for (const [a, k] of [[0, p], [1, p], [1, q], [0, p], [1, q], [0, q]] as const) v.push(a, k, 0, n[0], n[1]);
  };
  // 0 foot outside, 1 shoulder outside, 2 top outside, 3 top inside, 4 shoulder inside, 5 foot inside
  strip(0, 1, [-1, 0]);
  strip(1, 2, [-0.7, 0.7]);
  strip(2, 3, [0, 1]);
  strip(3, 4, [0.7, 0.7]);
  strip(4, 5, [1, 0]);
  for (const a of [0, 1]) for (const [i, j, k] of [[0, 1, 5], [1, 4, 5], [1, 2, 4], [2, 3, 4]] as const) for (const q of [i, j, k]) v.push(a, q, a * 2 - 1, 0, 0);
  return new Mesh(gl, [[0, 2], [1, 3]], new Float32Array(v), null, [[2, 4], [3, 4], [4, 4]]);
}

/** Boxes with their sides' directions: x0, y0, z0, x1, y1, z1 each (no floor). */
function boxes(list: readonly (readonly number[])[]): Float32Array {
  const v: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1] of list as readonly [number, number, number, number, number, number][]) {
    const quad = (n: number[], ...p: number[][]): void => { for (const i of [0, 1, 2, 0, 2, 3]) v.push(...p[i]!, ...n); };
    quad([0, 0, 1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    quad([0, -1, 0], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    quad([0, 1, 0], [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
    quad([-1, 0, 0], [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
    quad([1, 0, 0], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  }
  return new Float32Array(v);
}

const QUAD = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
const CORD_STEPS = 14;

/** Where a side is: a place `a` along it and `s` in from it. */
const SIDE_GLSL = /* glsl */ `
vec2 onSide(float side, float a, float s) {
  return side < 0.5 ? vec2(a, 1.0 - s) : side < 1.5 ? vec2(a, s) : side < 2.5 ? vec2(1.0 - s, a) : vec2(s, a);
}
vec3 fromSide(float side, vec3 n) { // along, into the room, up
  return side < 0.5 ? vec3(n.x, -n.y, n.z) : side < 1.5 ? vec3(n.x, n.y, n.z) : side < 2.5 ? vec3(-n.y, n.x, n.z) : vec3(n.y, n.x, n.z);
}
`;

interface Stock {
  level: Level;
  /** Made when they are first drawn; `coarse`: the pieces seen from afar. */
  meshes: Partial<Record<PartName | 'coarse', Mesh>>;
}

class Board implements Style {
  private readonly gl: GL;
  private readonly look: Look;
  private readonly tiles: () => LoadedTiles | null;
  private readonly progs = new Map<string, Program>();
  private readonly ghosts: Mesh;
  private readonly cordMesh: Mesh;
  private readonly endMesh: Mesh;
  private readonly tableMesh: Mesh;
  private readonly footMesh: Mesh;
  private cloth: WebGLTexture | null = null;
  private world: World | null = null;
  private tops: Float32Array = new Float32Array(0);
  private building: Generator<void, Level> | null = null;
  private readonly stock = new Map<number, Stock>();
  private zs: number[] = [];
  private layer = 0;
  private cells: { z: number; tex: WebGLTexture } | null = null;
  private cords: { z: number; all: Cords } | null = null;
  private crisp: WebGLTexture | null = null;
  readonly stepped = true;
  top = 1.2;

  constructor(h: StyleHost, look: Look) {
    const gl = (this.gl = h.gl);
    this.look = look;
    this.tiles = h.tiles;
    this.ghosts = new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4]]);
    const strip: number[] = [];
    for (let i = 0; i < CORD_STEPS; i++) for (const [a, s] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) strip.push((i + a!) / CORD_STEPS, s!);
    this.cordMesh = new Mesh(gl, [[0, 2]], new Float32Array(strip), null, [[1, 4], [2, 4], [3, 4], [4, 4]]);
    // A pin's head (a low dome) and an arrow's, both with their directions; `aAt.w` says which.
    const end: number[] = [];
    const N = 8;
    const dome = (i: number, k: number): number[] => {
      const [a, e] = [(i / N) * 2 * Math.PI, (k / 2) * (Math.PI / 2)];
      const n = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)];
      return [n[0]! * 0.052, n[1]! * 0.052, n[2]! * 0.052, 0, ...n];
    };
    for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) end.push(...dome(i, k), ...dome(i + 1, k), ...dome(i + 1, k + 1), ...dome(i, k), ...dome(i + 1, k + 1), ...dome(i, k + 1));
    const tip = [0.1, 0, 0.03], back = [-0.09, 0, 0.03], ridge = [-0.05, 0, 0.075];
    for (const s of [1, -1]) {
      const wing = [-0.11, s * 0.1, 0.03];
      for (const p of [tip, wing, ridge]) end.push(...p, 1, 0.25, s * 0.55, 0.8);
      for (const p of [wing, back, ridge]) end.push(...p, 1, -0.6, s * 0.2, 0.75);
    }
    this.endMesh = new Mesh(gl, [[0, 4], [1, 3]], new Float32Array(end), null, [[2, 4], [3, 4]]);
    this.tableMesh = new Mesh(gl, [[0, 2]], QUAD);
    // A foot that a character stands on: rings of a turned piece.
    const foot: number[] = [];
    const turned = [[1, 0], [1, 0.42], [0.86, 0.62], [0.5, 0.72], [0.42, 1], [0, 1]] as const;
    for (let i = 0; i < 24; i++) {
      for (let k = 0; k + 1 < turned.length; k++) {
        const [r0, z0] = turned[k]!;
        const [r1, z1] = turned[k + 1]!;
        const l = Math.hypot(z1 - z0, r0 - r1) || 1;
        const p = (j: number, r: number, z: number): number[] => { const a = (j / 24) * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, z, (Math.cos(a) * (z1 - z0)) / l, (Math.sin(a) * (z1 - z0)) / l, (r0 - r1) / l]; };
        foot.push(...p(i, r0, z0), ...p(i + 1, r0, z0), ...p(i + 1, r1, z1), ...p(i, r0, z0), ...p(i + 1, r1, z1), ...p(i, r1, z1));
      }
    }
    this.footMesh = new Mesh(gl, [[0, 3], [1, 3]], new Float32Array(foot), null, [[2, 4], [3, 4]]);
    this.programs();
  }

  // ------------------------------------------------------------ the heights

  readonly height = (x: number, y: number): number => {
    const r = this.world ? roomOn(this.world, x, y, this.layer) : -1;
    return r < 0 ? 0 : this.tops[r]!;
  };
  readonly heightOf = (room: number, x: number, y: number): number => {
    const z = this.world?.map.z[room] ?? this.layer;
    return z === this.layer ? this.height(x, y) : z < this.layer ? 0.02 : (z - this.layer) * 0.9;
  };

  // -------------------------------------------------------------- the shaders

  private add(name: string, vs: string, fs: string): void {
    this.progs.set(name, new Program(this.gl, name, VIEW + vs, COMMON + fs));
  }
  private programs(): void {
    this.add('piece', /* glsl */ `
uniform float uLay;
layout(location = 0) in vec4 aAt;
layout(location = 1) in float aRing;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aOver;
layout(location = 4) in vec4 aB;
out vec3 vP, vN;
out vec2 vUv;
out float vDown;
flat out vec4 vOver, vB;
flat out float vInside;
void main() {
  // Where the way is open the pieces lie close; else there is a gap and a rounder edge.
  float ox = aAt.x > 0.5 ? aOver.z : aOver.w, oy = aAt.y > 0.5 ? aOver.x : aOver.y;
  vec2 open = vec2(ox < -0.5, oy < -0.5);
  vec2 gap = mix(vec2(0.016), vec2(0.0035), open), b = mix(vec2(0.05), vec2(0.018), open) * uBevel;
  float R = mix(0.06, 0.02, max(open.x, open.y));
  vec2 u = aAt.zw;
  vec2 e = aRing < 1.5 ? vec2(0.0) : aRing < 2.5 ? b * 0.32 : b;
  float drop = aRing < 1.5 ? 1.0 : aRing < 2.5 ? 0.3 : 0.0;
  vec2 way = aAt.xy * 2.0 - 1.0;
  vec2 q = aAt.xy - way * (gap + R) + u * (R - e);
  float bz = mix(min(b.x, b.y), max(b.x, b.y), 0.5);
  float top = uHere.x > 0.5 ? aA.z : uLay;
  float z = top - drop * bz * 0.8;
  if (aRing < 0.5) z = -0.01;
  if (aRing > 3.5) { q = vec2(0.5); z = top; }
  vN = aRing < 1.5 ? vec3(u, 0.12) : aRing < 2.5 ? vec3(u * 0.75, 0.7) : vec3(0.0, 0.0, 1.0);
  vP = vec3(aA.xy + q, z);
  vUv = q; vDown = top - z; vOver = aOver; vB = aB; vInside = aA.w;
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vDown;
flat in vec4 vOver, vB;
flat in float vInside;
out vec4 o;
const vec3 KIND[15] = vec3[15](vec3(.2), vec3(.3,.2,.12), vec3(.42,.38,.32), vec3(.2,.27,.08), vec3(.05,.12,.04), vec3(.24,.21,.1), vec3(.33,.32,.33),
  vec3(.12,.25,.3), vec3(.05,.13,.25), vec3(.14,.27,.36), vec3(.02,.05,.12), vec3(.42,.33,.2), vec3(.14,.19,.07), vec3(.16,.11,.08), vec3(.12,.1,.13));
// What stands on a side throws its shadow so far in; soft further from it.
float under(float at, float slope, float over) {
  float t = at / max(slope, 1e-3);
  return over < 0.004 ? 0.0 : smoothstep(-0.012 - 0.12 * t, 0.012 + 0.05 * t, over - t * uSunDir.z);
}
void main() {
  vec3 n = normalize(vN);
  vec3 a;
  if (uHere.w > 0.5) {
    a = texture(uTiles, vec3(vUv, vB.x), -0.35).rgb;
    if (vB.y > 0.5) { vec4 t = texture(uTrails, vec3(vUv, vB.y), -0.35); a = mix(a, t.rgb, t.a); }
    a = lin(a) * 0.93;
  } else a = KIND[int(vB.w + 0.5)];
  if (vB.z > 1.5) a *= uTintSun; else if (vB.z > 0.5) a *= uTintDark;
  // The body of the piece below the tile that is set in it.
  float lip = 0.034;
  float body = smoothstep(lip - 0.004, lip + 0.004, vDown);
  vec3 core = uCore * (0.8 + 0.4 * noise(vec2((vP.x + vP.y) * 40.0, vP.z * 160.0)));
  a = mix(a, core, body);
  float bevel = 1.0 - smoothstep(0.75, 0.98, n.z);
  a = mix(a, a * 0.8 + uEdge * 0.16, bevel * (1.0 - body) * smoothstep(12.0, 30.0, uHere.z));
  float shade = 1.0, open = 1.0;
  if (uHere.x > 0.5) {
    vec4 d = vec4(1.0 - vUv.y, vUv.y, 1.0 - vUv.x, vUv.x);
    vec4 h = max(vOver, 0.0);
    float ey = uSunDir.y > 0.0 ? d.x : d.y, ex = uSunDir.x > 0.0 ? d.z : d.w;
    float ty = ey / max(1e-3, abs(uSunDir.y)), tx = ex / max(1e-3, abs(uSunDir.x));
    float first = smoothstep(-0.05, 0.05, ty - tx);
    float sx = under(ex, abs(uSunDir.x), uSunDir.x > 0.0 ? h.z : h.w), sy = under(ey, abs(uSunDir.y), uSunDir.y > 0.0 ? h.x : h.y);
    shade = 1.0 - mix(sy, sx, first);
    vec4 near = smoothstep(vec4(0.0), vec4(0.05), h) * exp(-d / 0.09);
    open = 1.0 - 0.5 * min(1.0, near.x + near.y + near.z + near.w);
    open *= mix(1.0, 0.45, smoothstep(0.02, 0.13, vDown));
  }
  vec3 c = lit(a, n, vP, shade, open);
  c += uSunCol * uShine * shade * gloss(n, vP, 40.0) * (0.05 + 0.5 * bevel);
  if (vB.w > 6.5 && vB.w < 10.5 && n.z > 0.9) {
    // Water: a little of the sky in it.
    vec2 w = vP.xy * 5.0;
    vec3 m = normalize(vec3(noise(w) - 0.5, noise(w + 17.0) - 0.5, 2.2));
    c = c * 0.92 + uSkyCol * 0.05 + uSunCol * shade * gloss(m, vP, 90.0) * 0.35;
  }
  o = vec4(shown(seen(c, vInside)), 1.0);
}`);

    this.add('beam', /* glsl */ `${SIDE_GLSL}
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
layout(location = 4) in vec4 aC;
out vec3 vP, vN;
out vec4 vOn; // along (rooms), across (0..1), up from the foot, seed
flat out vec2 vMade;
flat out float vInside;
void main() {
  float b = min(0.02, aB.z * 0.3) * uBevel, out0 = aB.w * b;
  float k = aAt.y;
  float s = k < 1.5 ? 0.0 : k < 2.5 ? out0 : k < 3.5 ? aB.z - b : aB.z;
  float z = k < 0.5 || k > 4.5 ? aC.x : k < 1.5 ? aC.y - out0 : k < 3.5 ? aC.y : aC.y - b;
  float along = mix(aB.x, aB.y, aAt.x);
  vP = vec3(aA.xy + onSide(aA.z, along, s + 0.004 * aB.w), z);
  vN = fromSide(aA.z, vec3(aN.x, aN.y, aN.z));
  vOn = vec4(along, s / aB.z, z - aC.x, aC.w);
  vMade = vec2(aA.w, aC.y - aC.x);
  vInside = aC.z;
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
uniform vec3 uWall, uBorder, uDoor, uHidden, uPost;
in vec3 vP, vN;
in vec4 vOn;
flat in vec2 vMade;
flat in float vInside;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  float k = vMade.x, near = smoothstep(22.0, 60.0, uHere.z);
  vec3 a = k < 0.5 ? uWall : k < 1.5 ? uBorder : k < 2.5 ? uDoor : k < 3.5 ? uHidden : uPost;
  float high = clamp(vOn.z / vMade.y, 0.0, 1.0), shine = 0.12;
  vec3 more = vec3(0.0);
  if (k < 1.5 || (k > 2.5 && k < 3.5)) {
    // Stones, laid in rows.
    float row = floor(vOn.z / 0.065), at = vOn.x * 5.0 + 0.5 * row + vOn.w * 0.37;
    a *= 1.0 + near * (0.34 * (hash(vec2(floor(at), row + vOn.w)) - 0.5));
    float w = fwidth(at) * 1.2 + 0.05;
    float joint = 1.0 - smoothstep(0.0, w, 0.5 - abs(fract(at) - 0.5));
    a *= 1.0 - 0.45 * joint * near;
  }
  if (k > 1.5 && k < 2.5) {
    // Planks, and iron across.
    float at = vOn.x * 16.0;
    a *= 1.0 - 0.4 * near * (1.0 - smoothstep(0.0, fwidth(at) + 0.12, 0.5 - abs(fract(at) - 0.5)));
    a *= 0.85 + 0.3 * noise(vec2(vOn.x * 60.0, vOn.z * 9.0));
  }
  if (k > 2.5 && k < 3.5) {
    // A door that is not seen: a wall with an ember in its seams.
    float edge = min(vOn.x - 0.22, 0.78 - vOn.x), w = fwidth(vOn.x) * 9.0;
    float dash = smoothstep(0.25 - w, 0.25 + w, abs(fract((vOn.x - 0.22) * 8.93) - 0.5));
    float glow = n.z > 0.5 ? dash : max(smoothstep(0.035, 0.02, edge), smoothstep(0.05, 0.03, abs(high - 1.0) * vMade.y) * dash);
    more = vec3(1.5, 0.62, 0.12) * glow;
    a = mix(a, vec3(0.9, 0.4, 0.1), glow * 0.8);
  }
  if (k > 3.5) shine = 0.6;
  // Worn bright along the edge.
  float worn = smoothstep(0.35, 0.65, n.z) * (1.0 - smoothstep(0.75, 0.95, n.z));
  a = mix(a, uEdge, worn * 0.5);
  float open = mix(0.55, 1.0, high);
  vec3 c = lit(a, n, vP, 1.0, open) + uSunCol * uShine * shine * gloss(n, vP, 30.0) + more * 0.45;
  o = vec4(shown(seen(c, vInside)), 1.0);
}`);

    this.add('sign', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
uniform vec2 uTurn;
out vec2 vUv;
out vec3 vP;
flat out vec4 vB;
flat out float vInside;
void main() {
  vUv = aAt; vB = aB; vInside = aA.w;
  vec2 q = aAt - 0.5;
  // The signs are read, so they turn with the eye; what points somewhere does not.
  if (aB.x < 83.5) q = vec2(uTurn.x * q.x - uTurn.y * q.y, uTurn.y * q.x + uTurn.x * q.y);
  vP = vec3(aA.xy + 0.5 + q, aA.z);
  vec4 p = uView * vec4(vP, 1.0);
  p.z -= 0.0004 * p.w;
  gl_Position = p;
}`, /* glsl */ `
in vec2 vUv;
in vec3 vP;
flat in vec4 vB;
flat in float vInside;
uniform float uAsIs;
out vec4 o;
void main() {
  vec4 t = texture(uTiles, vec3(vUv, vB.x), -0.5);
  // A little shadow under it: it is set on the tile.
  float s = texture(uTiles, vec3(vUv + vec2(-0.012, 0.02), vB.x), 0.6).a * 0.5 * smoothstep(20.0, 40.0, uHere.z);
  vec3 a = lin(t.rgb) * (uAsIs > 0.5 ? vec3(1.0) : vB.yzw);
  vec3 c = lit(a, vec3(0.0, 0.0, 1.0), vP, 0.9, 1.0) * 0.8 + a * 0.35;
  float k = t.a + s * (1.0 - t.a);
  if (k < 0.01) discard;
  o = vec4(shown(seen(c, vInside)) * t.a, k);
}`);

    this.add('bead', /* glsl */ `${SIDE_GLSL}
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
layout(location = 3) in float aC;
out vec2 vAt;
out vec3 vP;
flat out vec4 vB;
flat out float vInside;
void main() {
  vAt = aAt; vB = vec4(aB.y, aB.zw, aC); vInside = aA.w;
  vP = vec3(aA.xy + onSide(aB.x, 0.06 + 0.88 * aAt.x, 0.055 + 0.13 * aAt.y), aA.z);
  vec4 p = uView * vec4(vP, 1.0);
  p.z -= 0.0005 * p.w;
  gl_Position = p;
}`, /* glsl */ `
in vec2 vAt;
in vec3 vP;
flat in vec4 vB;
flat in float vInside;
out vec4 o;
void main() {
  vec2 p = vec2(vAt.x * 7.0, vAt.y);
  p.x = fract(p.x) - 0.5; p.y -= 0.5;
  float r = vB.x > 0.5 ? max(abs(p.x) / 0.36, abs(p.y) / 0.95) * 0.42 : length(p);
  float w = fwidth(vAt.x * 7.0) * 0.8;
  float a = smoothstep(0.40 + w, 0.40 - w, r), rim = smoothstep(0.52 + w, 0.44, r) * 0.65;
  vec3 k = max(lin(vB.yzw), vec3(0.012));
  vec3 n = normalize(vec3(p * 1.5, 0.6));
  vec3 c = lit(k, n, vP, 1.0, 1.0) * 0.9 + k * 0.5 + uSunCol * gloss(n, vP, 24.0) * 0.12;
  float all = a + rim * (1.0 - a);
  o = vec4(shown(seen(c, vInside)) * a, all);
}`);

    this.add('shaft', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
out vec2 vAt;
out vec3 vP;
flat out vec4 vB;
flat out float vInside;
void main() {
  vAt = aAt; vB = aB; vInside = aA.w;
  vP = vec3(aA.xy + vec2(0.1, 0.09) + aAt * vec2(0.34, 0.34), aA.z);
  vec4 p = uView * vec4(vP, 1.0);
  p.z -= 0.0006 * p.w;
  gl_Position = p;
}`, /* glsl */ `
in vec2 vAt;
in vec3 vP;
flat in vec4 vB;
flat in float vInside;
out vec4 o;
void main() {
  float w = fwidth(vAt.x) + fwidth(vAt.y);
  vec2 e = min(vAt, 1.0 - vAt);
  float rim = min(e.x, e.y);
  vec3 stone = lin(vB.yzw) * vec3(0.4, 0.36, 0.3);
  vec3 c = lit(stone, vec3(0.0, 0.0, 1.0), vP, 1.0, 1.0);
  if (rim > 0.1) {
    // Down into it: the way of the eye through steps that sink towards the north, or a ladder on the far wall.
    vec3 v = normalize(vP - uEye.xyz) / vec3(0.34, 0.34, 0.34);
    vec3 q = vec3((vAt - 0.1) / 0.8, 0.0);
    v.xy /= 0.8;
    float deep = 1.15, lit0 = 0.0;
    vec3 n = vec3(0.0, 0.0, 1.0), a = vec3(0.35, 0.33, 0.3);
    float dt = deep / 26.0 / max(0.2, -v.z), f = -deep;
    for (int i = 0; i < 26; i++) {
      q += v * dt;
      f = vB.x > 0.5 ? -deep : -deep * (floor(clamp(q.y, 0.0, 0.999) * 4.0) + 1.0) / 5.0;
      if (q.z < f || q.y > 1.0 || q.x < 0.0 || q.x > 1.0) break;
    }
    bool wall = q.y > 1.0 || q.x < 0.0 || q.x > 1.0;
    if (wall) {
      n = q.y > 1.0 ? vec3(0.0, -1.0, 0.0) : vec3(q.x < 0.0 ? 1.0 : -1.0, 0.0, 0.0);
      a *= 0.6;
      if (vB.x > 0.5 && q.y > 1.0) {
        float bar = max(smoothstep(0.07, 0.04, abs(abs(q.x - 0.5) - 0.28)), step(abs(q.x - 0.5), 0.3) * step(0.5, fract(-q.z * 5.0)));
        a = mix(a, vec3(0.85, 0.6, 0.32), bar);
        lit0 = bar * 0.35;
      }
    } else if (f - q.z > 0.05) { n = vec3(0.0, -1.0, 0.0); a *= 0.7; }
    float dark = 1.0 - smoothstep(0.0, deep, -q.z) * 0.93;
    vec3 d = lit(a, n, vP, 0.35 * dark, 1.0) * dark * dark + a * lit0;
    c = mix(c, d, smoothstep(0.1, 0.1 + w, rim));
  }
  float a = smoothstep(0.0, w, rim);
  o = vec4(shown(seen(c, vInside)) * a, a);
}`);

    this.add('stair', /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform float uHatch;
out vec3 vP, vN, vAt;
flat out vec4 vB;
flat out float vInside;
void main() {
  vec3 q, n = aN;
  if (uHatch > 0.5) {
    // A lid: over the stairs, or raised behind the shaft.
    if (aB.x > 0.5) q = vec3(vec2(0.55, 0.74) + aAt.xy * vec2(0.34, 0.2), 0.27 + aAt.z * 0.025);
    else q = vec3(0.1 + aAt.x * 0.34, 0.42 + aAt.z * 0.03 + aAt.y * 0.09, aAt.y * 0.22);
    if (aB.x < 0.5) n = aN.y != 0.0 ? vec3(0.0, 0.0, aN.y) : aN.z != 0.0 ? vec3(0.0, -aN.z, 0.3) : aN;
  } else if (aB.x > 0.5) q = vec3(vec2(0.6, 0.62) + aAt.xy * vec2(0.24, 0.3), aAt.z * 0.3); // climbing: steep and narrow
  else q = vec3(vec2(0.55, 0.58) + aAt.xy * vec2(0.34, 0.34), aAt.z * 0.24);
  vAt = aAt; vB = aB; vInside = aA.w;
  vP = vec3(aA.xy + q.xy, aA.z + q.z);
  vN = n;
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
uniform float uHatch;
uniform vec3 uDoor;
in vec3 vP, vN, vAt;
flat in vec4 vB;
flat in float vInside;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 a = uHatch > 0.5 ? uDoor * (0.75 + 0.5 * step(0.5, fract(vAt.x * 2.5))) : lin(vB.yzw) * vec3(0.36, 0.32, 0.26);
  if (uHatch > 0.5 && vB.y > 0.5) a = mix(a, vec3(1.0, 0.42, 0.08), step(0.42, max(abs(vAt.x - 0.5), abs(vAt.y - 0.5))));
  if (uHatch < 0.5 && vB.x > 0.5 && vN.y < -0.5) a *= 0.55 + 0.45 * step(0.22, abs(vAt.x - 0.5));
  float open = n.z > 0.5 ? 1.0 : 0.62;
  if (uHatch < 0.5 && n.z < 0.5) a *= 0.42 + 0.3 * vAt.z;
  if (uHatch < 0.5) a *= 0.72 + 0.5 * vAt.y;
  vec3 c = lit(a, n, vP, 1.0, open) + uSunCol * uShine * 0.1 * gloss(n, vP, 30.0);
  o = vec4(shown(seen(c, vInside)), 1.0);
}`);

    this.add('cord', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA; // from, how it leaves (x)
layout(location = 2) in vec4 aB; // to, how it comes (x)
layout(location = 3) in vec4 aC; // leaves (y), comes (y), rise, length
layout(location = 4) in vec4 aD; // form, r, g, b
uniform vec2 uPx;
uniform vec3 uCord;
uniform float uShade;
out vec4 vAlong; // across (px), half its width (px), along (rooms), length
out vec3 vP;
flat out vec4 vD;
vec3 at(float t) {
  float s = 1.0 - t, lift = aC.z * 1.333;
  vec3 a = aA.xyz, d = aB.xyz, b = a + vec3(aA.w, aC.x, lift), c = d + vec3(aB.w, aC.y, lift);
  vec3 p = s*s*s*a + 3.0*s*s*t*b + 3.0*s*t*t*c + t*t*t*d;
  if (uShade > 0.5) { p.xy -= uSunDir_.xy / uSunDir_.z * max(0.0, p.z - mix(a.z, d.z, t)); p.z = mix(a.z, d.z, t) - 0.02; }
  return p;
}
void main() {
  vP = at(aAt.x);
  float e = 0.02;
  vec4 p = uView * vec4(vP, 1.0), q = uView * vec4(at(min(1.0, aAt.x + e)), 1.0), r = uView * vec4(at(max(0.0, aAt.x - e)), 1.0);
  vec2 d = (q.xy / q.w - r.xy / r.w) * uPx;
  float l = length(d);
  d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  float half_ = max(uHere.z * 0.017, 0.75) * (aD.x > 2.5 ? 1.25 : 1.0) * (uShade > 0.5 ? 1.6 : 1.0);
  float w = half_ + 0.8;
  p.xy += vec2(-d.y, d.x) * aAt.y * w / uPx * p.w;
  p.z -= 0.0008 * p.w;
  vAlong = vec4(aAt.y * w, half_, aAt.x * aC.w, aC.w);
  vD = vec4(aD.x, aD.x < 0.5 || aD.x > 3.5 ? uCord : aD.yzw);
  gl_Position = p;
}`.replace('uniform float uShade;', 'uniform float uShade;\nuniform vec3 uSunDir_;'), /* glsl */ `
uniform float uShade;
in vec4 vAlong;
in vec3 vP;
flat in vec4 vD;
out vec4 o;
void main() {
  float a = clamp(vAlong.y - abs(vAlong.x) + 0.5, 0.0, 1.0);
  // A long one is clear near its ends and a thread between them; those from where one stands can be followed all along.
  if (vAlong.w > 3.4 && vD.x < 1.5) a *= mix(1.0, 0.13, smoothstep(1.0, 2.2, min(vAlong.z, vAlong.w - vAlong.z)));
  if (vAlong.w > 3.4 && vD.x > 2.5) a *= mix(1.0, 0.4, smoothstep(1.5, 3.5, min(vAlong.z, vAlong.w - vAlong.z)));
  if (vD.x > 1.5 && vD.x < 2.5) a *= 0.7; else if (vD.x < 1.5) a *= mix(0.3, 0.62, smoothstep(14.0, 60.0, uHere.z));
  if (uShade > 0.5) { a *= 0.34 * smoothstep(1.0, 0.2, abs(vAlong.x) / (vAlong.y + 0.5)); o = vec4(vec3(0.0), a * uHere.y); return; }
  float x = clamp(vAlong.x / vAlong.y, -1.0, 1.0);
  vec3 k = vD.x < 0.5 || vD.x > 3.5 ? vD.yzw : lin(vD.yzw);
  vec3 c = k * (0.55 + 0.75 * sqrt(1.0 - x * x * 0.9)) * (0.42 + 0.5 * dot(uSunCol, vec3(0.25))) ;
  c += k * lantern(vP, vec3(0.0, 0.0, 1.0));
  o = vec4(shown(c) * a, a);
}`);

    this.add('end', /* glsl */ `
layout(location = 0) in vec4 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform vec3 uCord;
out vec3 vP, vN;
flat out vec3 vC;
void main() {
  float c = cos(aA.w), s = sin(aA.w), k = max(1.0, 26.0 / uHere.z);
  mat2 m = mat2(c, s, -s, c);
  vP = vec3(aA.xy + m * aAt.xy * k, aA.z + aAt.z * k);
  vN = vec3(m * aN.xy, aN.z);
  vC = aB.y > 0.99 && aB.z > 0.99 ? uCord : pow(aB.yzw, vec3(2.2));
  gl_Position = abs(aB.x - aAt.w) > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : uView * vec4(vP, 1.0);
}`, /* glsl */ `
in vec3 vP, vN;
flat in vec3 vC;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 c = lit(vC, n, vP, 1.0, 1.0) + vC * 0.25 + uSunCol * uShine * 0.5 * gloss(n, vP, 24.0);
  o = vec4(shown(c), 1.0);
}`);

    this.add('foot', /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA; // place, size
layout(location = 3) in vec4 aB; // colour
out vec3 vP, vN;
out float vHigh;
flat out vec3 vC;
void main() {
  vP = aA.xyz + aAt * vec3(aA.ww * 0.3, aA.w * 0.13);
  vN = aN; vC = pow(aB.rgb, vec3(2.2)); vHigh = aAt.z;
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
in vec3 vP, vN;
in float vHigh;
flat in vec3 vC;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 a = mix(vC * 0.75, vec3(0.03), smoothstep(0.02, 0.0, vHigh));
  vec3 c = lit(a, n, vP, 1.0, 1.0) + vC * 0.12 + (uSunCol * 0.5 + 0.3) * gloss(n, vP, 34.0) * 0.6;
  o = vec4(shown(c), 1.0);
}`);

    this.add('table', /* glsl */ `
layout(location = 0) in vec2 aAt;
uniform vec4 uBox;
uniform float uTableZ;
out vec3 vP;
void main() {
  vP = vec3(mix(uBox.xy, uBox.zw, aAt), uTableZ);
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
uniform sampler2D uCells;
uniform sampler2D uCloth;
uniform vec4 uGrid;
uniform vec4 uEdgeBox;
uniform vec3 uInlay;
in vec3 vP;
out vec4 o;
// The piece of a cell: how far from it p is (rooms), and how high it is.
vec2 pieceAt(vec2 p, vec2 c) {
  vec2 q = c - uGrid.xy;
  if (any(lessThan(q, vec2(0.0))) || any(greaterThanEqual(q, uGrid.zw))) return vec2(9.0, 0.0);
  vec4 t = texelFetch(uCells, ivec2(q), 0);
  if (t.g < 0.5) return vec2(9.0, 0.0);
  vec2 d = abs(p - c - 0.5) - 0.44;
  return vec2(length(max(d, 0.0)) - 0.06, t.r * 255.0 / 127.0);
}
void main() {
  float px = 1.0 / uHere.z;
  vec4 t = texture(uCloth, vP.xy / 7.0, -0.3);
  vec4 t2 = texture(uCloth, vP.yx / 43.0);
  t2 = mix(textureLod(uCloth, vec2(0.5), 9.0), t2, smoothstep(5.0, 16.0, uHere.z));
  vec3 a = lin(t.rgb) * (0.7 + 0.6 * t2.g / max(0.05, textureLod(uCloth, vec2(0.5), 9.0).g));
  vec3 n = normalize(vec3((t.a - 0.5) * 0.5, (t2.a - 0.5) * 0.3, 1.0));
  // Brass lines set around the whole of the board.
  vec2 e = abs(vP.xy - uEdgeBox.xy) - uEdgeBox.zw;
  float r = max(e.x, e.y);
  float w = px * 1.2;
  float line = max(smoothstep(0.35 + w, 0.35, abs(r + 3.0)), smoothstep(0.09 + w, 0.09, abs(r + 4.0)));
  a = mix(a, uInlay, line);
  // The shadow the pieces throw, and how they close off the light around their feet.
  float dark = 0.0, near = 9.0;
  vec2 base = floor(vP.xy - 0.5);
  for (int i = 0; i < 4; i++) near = min(near, pieceAt(vP.xy, base + vec2(i & 1, i >> 1)).x);
  vec2 slope = uSunDir.xy / uSunDir.z;
  for (int k = 1; k <= 4; k++) {
    float h = 0.055 * float(k * k) * 0.55 + 0.02;
    vec2 p = vP.xy + slope * h;
    vec2 b = floor(p - 0.5);
    float soft = 0.05 + h * 0.22;
    for (int i = 0; i < 4; i++) {
      vec2 q = pieceAt(p, b + vec2(i & 1, i >> 1));
      dark = max(dark, smoothstep(soft, -soft * 0.6, q.x) * smoothstep(h - 0.05, h + 0.02, q.y));
    }
  }
  float open = 1.0 - 0.62 * exp(-max(near, 0.0) / 0.11);
  open *= 1.0 - 0.25 * exp(-max(near, 0.0) / 0.5);
  vec3 c = lit(a, n, vP, 1.0 - dark * 0.92, open) + uSunCol * uShine * (0.04 + 0.6 * line) * gloss(n, vP, 18.0) * (1.0 - dark);
  float far = length(vP - uEye.xyz) / uEye.w;
  c = mix(c, uMist.rgb * 0.5, smoothstep(2.2, 5.0, far));
  o = vec4(shown(c), 1.0);
}`);

    this.add('ghost', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
uniform float uLift;
out vec2 vAt;
out vec2 vP;
void main() {
  vAt = aAt; vP = aA.xy + aAt;
  gl_Position = uView * vec4(vP, uLift, 1.0);
}`, /* glsl */ `
in vec2 vAt, vP;
out vec4 o;
void main() {
  vec2 e = min(vAt, 1.0 - vAt);
  float r = min(e.x, e.y), w = fwidth(vAt.x) + fwidth(vAt.y);
  float a = 0.05 + 0.16 * smoothstep(0.018 + w, 0.018, r);
  // One sees through it around oneself.
  a *= mix(0.12, 1.0, smoothstep(1.5, 6.0, length(vP - uLantern.xy)));
  o = vec4(vec3(0.75, 0.78, 0.82) * a, a);
}`);
  }

  // ---------------------------------------------------------------- the table

  /** The table's material, made once by the graphics card: a square that repeats, colour and how it leans. */
  private weave(): WebGLTexture {
    const { gl, look } = this;
    const S = 1024;
    const tex = texture(gl, { w: S, h: S, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null, repeat: true });
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, S, S);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    const p = new Program(gl, 'cloth', /* glsl */ `#version 300 es
layout(location = 0) in vec2 aAt;
out vec2 vAt;
void main() { vAt = aAt; gl_Position = vec4(aAt * 2.0 - 1.0, 0.0, 1.0); }`, /* glsl */ `#version 300 es
precision highp float;
uniform vec3 uA, uB;
uniform float uKind;
in vec2 vAt;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.37); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// Noise that repeats after n.
float noise(vec2 p, vec2 n) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, n), b = mod(i + 1.0, n);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float cloud(vec2 p, vec2 n) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p * n, n); n *= 2.0; a *= 0.5; } return s; }
void main() {
  float k, lean;
  if (uKind < 0.5) { // slate: split stone, fine grain, a few pale veins
    float c = cloud(vAt, vec2(4.0)), d = cloud(vAt + 0.31, vec2(3.0, 9.0));
    float v = abs(cloud(vAt + vec2(d * 0.1), vec2(3.0)) - 0.48);
    k = 0.25 + 0.55 * c + 0.12 * (noise(vAt * 512.0, vec2(512.0)) - 0.5) + 0.2 * smoothstep(0.012, 0.0, v);
    lean = 0.5 + (cloud(vAt + 0.004, vec2(6.0, 12.0)) - cloud(vAt, vec2(6.0, 12.0))) * 6.0;
  } else if (uKind < 1.5) { // boards of wood, along x
    float board = floor(vAt.y * 6.0), off = hash(vec2(board, 7.0));
    vec2 p = vec2(vAt.x, vAt.y);
    float ring = cloud(p + vec2(off, 0.0), vec2(2.0, 24.0));
    float grain = noise(p * vec2(24.0, 512.0), vec2(24.0, 512.0));
    float s = fract(vAt.y * 6.0), seam = smoothstep(0.0, 0.03, min(s, 1.0 - s));
    float knot = sin((ring * 9.0 + cloud(p, vec2(3.0, 6.0)) * 5.0) * 3.14159);
    k = (0.45 + 0.16 * knot + 0.22 * (grain - 0.5) + 0.35 * (off - 0.5)) * (0.35 + 0.65 * seam);
    lean = 0.5 + 0.2 * (grain - 0.5);
  } else { // plain, hardly there
    k = 0.5 + 0.35 * (cloud(vAt, vec2(6.0)) - 0.5) + 0.1 * (noise(vAt * 512.0, vec2(512.0)) - 0.5);
    lean = 0.5;
  }
  vec3 c = mix(uB, uA, clamp(k, 0.0, 1.2));
  o = vec4(pow(c, vec3(1.0 / 2.2)), lean);
}`);
    const m = new Mesh(gl, [[0, 2]], QUAD);
    p.use().set('uA', ...srgb(look.tableA)).set('uB', ...srgb(look.tableB)).set('uKind', look.table);
    m.draw();
    p.dispose();
    m.dispose();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, ANISOTROPY, 8);
    return tex;
  }

  // ------------------------------------------------------------- getting ready

  setWorld(o: World): void {
    this.drop();
    this.world = o;
    this.tops = topsOf(o);
    this.top = this.tops.reduce((a, b) => Math.max(a, b), 0) + WALL + 0.05;
    this.zs = [...o.map.layers.keys()].sort((a, b) => Math.abs(a) - Math.abs(b));
    this.building = null;
  }
  prepare(): boolean {
    const o = this.world;
    if (!o) return true;
    const until = now() + 5;
    if (!this.cloth) this.cloth = this.weave();
    while (now() < until) {
      const z = this.zs.find((l) => !this.stock.has(l));
      if (z === undefined) return true;
      this.building ??= buildLevel(o, z, this.tops);
      const got = this.building.next();
      if (!got.done) continue;
      this.building = null;
      this.stock.set(z, { level: got.value, meshes: {} });
    }
    return false;
  }
  private drop(): void {
    for (const s of this.stock.values()) for (const m of Object.values(s.meshes)) m.dispose();
    this.stock.clear();
    if (this.cells) this.gl.deleteTexture(this.cells.tex);
    this.cells = this.cords = null;
  }

  // ----------------------------------------------------------------- a frame

  draw(f: Frame): number {
    const { gl, look } = this;
    const o = this.world!;
    const { cam } = f;
    this.layer = f.layer;
    const px = cam.scale * cam.dpr * (f.w / Math.max(1, cam.w * cam.dpr));
    const light = boardLight(f.light);
    const tiles = this.tiles();
    if (tiles && this.crisp !== tiles.a128) {
      // Seen from aside the tiles need finer mipmaps along the way than across; on the flat map it changes nothing.
      this.crisp = tiles.a128;
      for (const t of [tiles.a128, tiles.a64]) {
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, ANISOTROPY, 8);
      }
    }
    if (this.cells?.z !== f.layer) {
      if (this.cells) gl.deleteTexture(this.cells.tex);
      this.cells = { z: f.layer, tex: texture(gl, { w: o.w, h: o.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: cellsOf(o, f.layer, this.tops), filter: gl.NEAREST }) };
    }
    if (this.cords?.z !== f.layer) {
      const a = cordsOf(o, f.layer, (r) => (o.map.z[r] === f.layer ? this.tops[r]! : this.heightOf(r, 0, 0)));
      const b = linesOf(o.map, f.layer, this.height);
      const join = (p: Float32Array, q: Float32Array): Float32Array<ArrayBuffer> => { const s = new Float32Array(p.length + q.length); s.set(p); s.set(q, p.length); return s; };
      this.cords = { z: f.layer, all: { cords: join(a.cords, b.cords), ends: join(a.ends, b.ends), rooms: a.rooms } };
    }
    const use = (name: string, here = 1, seen = 1): Program => {
      const p = this.progs.get(name)!.use().mat4('uView', cam.matrix);
      setLight(p, light, cam.eye, f.you, cam.distance);
      p.set('uHere', here, seen, px, tiles ? 1 : 0).set('uBevel', look.bevel).set('uShine', look.shine).set('uCore', ...srgb(look.core)).set('uEdge', ...srgb(look.edge));
      if (tiles) {
        p.tex('uTiles', 0, tiles.a128, gl.TEXTURE_2D_ARRAY).tex('uTrails', 1, tiles.a64, gl.TEXTURE_2D_ARRAY);
        p.set('uTintDark', ...lin3(tiles.dark)).set('uTintSun', ...lin3(tiles.noSundeath));
      }
      return p;
    };
    const b = cam.bounds();
    const inView = (x0: number, y0: number, x1: number, y1: number): boolean => x0 < b.maxX && x1 > b.minX && y0 < b.maxY && y1 > b.minY;

    // The pieces of this layer first (they hide most of the table), then those below, flat on it.
    for (const s of [...this.stock.values()].sort((p, q) => q.level.z - p.level.z)) {
      const { level } = s;
      if (level.z > f.layer) continue;
      const own = level.z === f.layer;
      use('piece', own ? 1 : 0, own ? 1 : 0).set('uLay', 0.028 / (f.layer - level.z || 1));
      this.part(s, 'piece', inView, px <= 46);
      if (!own) continue;
      if (px > 5) {
        const p = use('beam');
        for (const k of ['wall', 'border', 'door', 'hidden', 'post'] as const) p.set(`u${k[0]!.toUpperCase()}${k.slice(1)}`, ...srgb(look[k]));
        this.part(s, 'beam', inView);
        use('stair').set('uHatch', 0);
        this.part(s, 'stair', inView);
        use('stair').set('uHatch', 1).set('uDoor', ...srgb(look.door));
        this.part(s, 'hatch', inView);
      }
    }
    const mid = o.map.bounds;
    use('table').set('uBox', b.minX - 2, b.minY - 2, b.maxX + 2, b.maxY + 2).set('uTableZ', 0).set('uGrid', ...gridOf(o))
      .set('uEdgeBox', (mid.minX + mid.maxX + 1) / 2, (mid.minY + mid.maxY + 1) / 2, (mid.maxX - mid.minX + 1) / 2 + 9, (mid.maxY - mid.minY + 1) / 2 + 9)
      .set('uInlay', ...srgb(look.inlay)).tex('uCells', 2, this.cells!.tex).tex('uCloth', 3, this.cloth);
    this.tableMesh.draw();

    f.cloth();
    // What lies on the pieces.
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const here = this.stock.get(f.layer);
    if (here && px > 5) {
      use('shaft');
      this.part(here, 'shaft', inView);
      if (tiles) {
        use('sign').set('uTurn', Math.cos(cam.yaw), Math.sin(cam.yaw)).set('uAsIs', tiles.streamsAsIs ? 1 : 0);
        this.part(here, 'sign', inView);
      }
      use('bead');
      this.part(here, 'bead', inView);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.feet(f, use, px);
    gl.enable(gl.BLEND);
    f.ground();
    gl.enable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (px / cam.dpr > 6.6) this.strings(f, use, inView);
    // The layers above, as glass.
    for (const { level } of this.stock.values()) {
      if (level.z <= f.layer) continue;
      gl.depthMask(false);
      use('ghost').set('uLift', (level.z - f.layer) * 0.9);
      const all = level.parts.piece.data;
      const at: number[] = [];
      for (let i = 0; i < all.length; i += PARTS.piece) if (inView(all[i]!, all[i + 1]!, all[i]! + 1, all[i + 1]! + 1)) at.push(all[i]!, all[i + 1]!, 0, 0);
      this.ghosts.give(new Float32Array(at)).draw();
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
    return Infinity;
  }

  /** A foot under every character, in their colour. */
  private feet(f: Frame, use: (name: string) => Program, px: number): void {
    if (!f.feet.length) return;
    const v = new Floats();
    for (const q of f.feet) {
      // As large as the token on it (overlay.ts), which never gets too small to see.
      const size = q.size / (px / f.cam.dpr);
      v.push(q.x, q.y, q.z, size, ((q.color >> 16) & 255) / 255, ((q.color >> 8) & 255) / 255, (q.color & 255) / 255, 1);
    }
    use('foot');
    this.footMesh.give(v.data).draw();
  }

  /** Cords to rooms further away, their shadows and their ends. */
  private strings(f: Frame, use: (name: string, here?: number, seen?: number) => Program, inView: (x0: number, y0: number, x1: number, y1: number) => boolean): void {
    const { gl } = this;
    const { cords, ends, rooms } = this.cords!.all;
    const own = f.scene.room ?? -1;
    const pick = (all: Float32Array, size: number, seen: (i: number) => boolean): Float32Array => {
      const at: number[] = [];
      for (let i = 0; i < all.length; i += size) if (seen(i)) at.push(i);
      const out = new Float32Array(at.length * size);
      at.forEach((i, n) => out.set(all.subarray(i, i + size), n * size));
      return out;
    };
    const seenCord = (i: number): boolean => inView(Math.min(cords[i]!, cords[i + 4]!) - 1, Math.min(cords[i + 1]!, cords[i + 5]!) - 1, Math.max(cords[i]!, cords[i + 4]!) + 1, Math.max(cords[i + 1]!, cords[i + 5]!) + 1);
    const c = pick(cords, CORD, seenCord);
    const e = pick(ends, END, (i) => inView(ends[i]! - 0.2, ends[i + 1]! - 0.2, ends[i]! + 0.2, ends[i + 1]! + 0.2));
    // (4 and 3: as 0 and 1, from the room one stands in.)
    for (let i = 0, n = 0; i < cords.length; i += CORD) {
      if (!seenCord(i)) continue;
      const k = i / CORD;
      if (own >= 0 && (rooms[k * 2] === own || rooms[k * 2 + 1] === own)) c[n + 12] = c[n + 12] === 1 ? 3 : 4;
      n += CORD;
    }
    this.cordMesh.give(c);
    gl.depthMask(false);
    for (const shade of [1, 0]) {
      const p = use('cord').set('uPx', f.w / 2, f.h / 2).set('uCord', ...srgb(this.look.cord)).set('uShade', shade);
      p.set('uSunDir_', ...boardLight(f.light).dir);
      this.cordMesh.draw();
    }
    gl.depthMask(true);
    use('end').set('uCord', ...srgb(this.look.cord));
    this.endMesh.give(e).draw();
  }

  private shape(name: PartName | 'coarse'): Mesh {
    const { gl } = this;
    const box = (list: number[][]): Mesh => new Mesh(gl, [[0, 3], [1, 3]], boxes(list), null, [[2, 4], [3, 4]]);
    switch (name) {
      case 'piece': return pieceMesh(gl, 4);
      case 'coarse': return pieceMesh(gl, 1);
      case 'beam': return beamMesh(gl);
      case 'sign': case 'shaft': return new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4], [2, 4]]);
      case 'bead': return new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4], [2, 4], [3, 1]]);
      case 'stair': return box([0, 1, 2, 3].map((i) => [0, i * 0.25, 0, 1, 1, (i + 1) * 0.25]));
      case 'hatch': return box([[0, 0, 0, 1, 1, 1]]);
    }
  }
  /** Draws those of a part that may be in sight: chunks that follow each other go together. */
  private part({ level, meshes }: Stock, name: PartName, inView: (x0: number, y0: number, x1: number, y1: number) => boolean, coarse = false): void {
    const { data, starts } = level.parts[name];
    if (!data.length) return;
    const shape = coarse ? 'coarse' : name;
    const m = (meshes[shape] ??= this.shape(shape).give(data));
    let first = 0;
    let n = 0;
    level.chunks.forEach(({ box }, i) => {
      if (!inView(...box)) return;
      const [a, b] = [starts[i]!, starts[i + 1]!];
      if (a !== first + n) {
        if (n) m.draw(first, n);
        [first, n] = [a, 0];
      }
      n += b - a;
    });
    if (n) m.draw(first, n);
  }

  dispose(): void {
    this.drop();
    for (const p of this.progs.values()) p.dispose();
    for (const m of [this.ghosts, this.cordMesh, this.endMesh, this.tableMesh, this.footMesh]) m.dispose();
    if (this.cloth) this.gl.deleteTexture(this.cloth);
  }
}
export const board: MakeStyle = (h) => new Board(h, LOOKS[h.look as BoardLook] ?? LOOKS.slate);
