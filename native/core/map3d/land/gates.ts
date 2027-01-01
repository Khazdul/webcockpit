// The gates on the land (../gates.ts says where): Moria's eastern arch at the head of its marble stair, the doors in
// the west as a slab of rock with lines that hold the starlight, Bree's two gates in the hedge, and the white arch
// where steps go down to Rivendell, with small stones by the other ways there. Few enough to be drawn one by one.

import { type GateKind, type GateMark, GATES_FROM, gateGrown, gateMarks, sidesIn } from '../gates';
import { type GL, Mesh, Program } from '../gl';
import type { World } from '../world';
import { STUFF } from './dusk/matter';
import { joined } from './rank';
import { Shape, type V } from './shapes';
import type { StairGlsl } from './stairs';
import type { Box } from './sun';

const Q = { ROCK: 0, STONE: 1, PALE: 2, WOOD: 3, LEAF: 4, BRONZE: 5, IRON: 6, DEEP: 7, FACE: 8, TURF: 9, PATH: 10, SIGN: 11, SLATE: 12, BAND: 13, LAMP: 14, WHITE: 15, STEP: 16 } as const;

/** Its front looks to -y; it stands on z = 0 and goes on some way into the ground. */
const DOWN = -0.3;
/** A bow of stones from side to side: its middle, how wide inside and outside, from y0 (the front) to y1. */
function bow(s: Shape, z: number, r0: number, r1: number, y0: number, y1: number, part: number, n = 12): Shape {
  const at = (i: number, r: number, y: number): V => [Math.cos((i / n) * Math.PI) * r, y, z + Math.sin((i / n) * Math.PI) * r];
  for (let i = 0; i < n; i++) {
    s.quad(at(i, r0, y0), at(i, r1, y0), at(i + 1, r1, y0), at(i + 1, r0, y0), part);
    s.quad(at(i + 1, r0, y1), at(i + 1, r1, y1), at(i, r1, y1), at(i, r0, y1), part);
    s.quad(at(i, r1, y0), at(i, r1, y1), at(i + 1, r1, y1), at(i + 1, r1, y0), part);
    s.quad(at(i + 1, r0, y0), at(i + 1, r0, y1), at(i, r0, y1), at(i, r0, y0), part);
  }
  return s;
}
/** What is under a bow, filled, at y. */
function under(s: Shape, z: number, r: number, y: number, part: number, n = 12): Shape {
  const at = (i: number): V => [Math.cos((i / n) * Math.PI) * r, y, z + Math.sin((i / n) * Math.PI) * r];
  for (let i = 0; i < n; i++) s.flat([0, y, z], at(i), at(i + 1), part);
  return s.quad([-r, y, DOWN], [r, y, DOWN], [r, y, z], [-r, y, z], part);
}
/** A round pillar on a square foot, with a square head. */
function pillar(s: Shape, x: number, y: number, r: number, z0: number, z1: number, part: number): Shape {
  s.box(x - r * 1.45, x + r * 1.45, y - r * 1.45, y + r * 1.45, DOWN, z0 + 0.045, part);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * 2 * Math.PI, ((i + 1) / n) * 2 * Math.PI];
    const p = (t: number, z: number): V => [x + Math.cos(t) * r, y + Math.sin(t) * r, z];
    const [m, k]: [V, V] = [[Math.cos(a), Math.sin(a), 0], [Math.cos(b), Math.sin(b), 0]];
    s.tri(p(a, z0 + 0.04), p(b, z0 + 0.04), p(b, z1), m, k, k, part).tri(p(a, z0 + 0.04), p(b, z1), p(a, z1), m, k, m, part);
  }
  return s.box(x - r * 1.45, x + r * 1.45, y - r * 1.45, y + r * 1.45, z1 - 0.005, z1 + 0.04, part);
}
/** A leaf of a gate that hangs at (x, y) and stands open by `a`. */
function leaf(s: Shape, x: number, y: number, w: number, a: number, z0: number, z1: number, thick: number, part: number): Shape {
  const [c, n] = [Math.cos(a), Math.sin(a)];
  const at = (u: number, v: number, z: number): V => [x + u * c - v * n, y + u * n + v * c, z];
  const [f, b] = [-thick / 2, thick / 2];
  s.quad(at(0, f, z0), at(w, f, z0), at(w, f, z1), at(0, f, z1), part).quad(at(w, b, z0), at(0, b, z0), at(0, b, z1), at(w, b, z1), part);
  s.quad(at(w, f, z0), at(w, b, z0), at(w, b, z1), at(w, f, z1), part).quad(at(0, b, z0), at(0, f, z0), at(0, f, z1), at(0, b, z1), part);
  return s.quad(at(0, f, z1), at(w, f, z1), at(w, b, z1), at(0, b, z1), part);
}
/** All of it leans back: `by` for each room it is high. */
function leant(s: Shape, by: number): Shape {
  for (let i = 0; i < s.d.length; i += 7) {
    s.d[i + 1]! += by * s.d[i + 2]!;
    s.d[i + 5]! -= by * s.d[i + 4]!;
    const l = Math.hypot(s.d[i + 3]!, s.d[i + 4]!, s.d[i + 5]!) || 1;
    for (let k = 3; k < 6; k++) s.d[i + k]! /= l;
  }
  return s;
}
/** A hipped roof over x0..x1, y0..y1 with its eaves at z. */
function hipped(s: Shape, x0: number, x1: number, y0: number, y1: number, z: number, high: number): Shape {
  const [m, a, b] = [(x0 + x1) / 2, y0 + (x1 - x0) / 2, y1 - (x1 - x0) / 2];
  const [f, g]: [V, V] = [[m, a, z + high], [m, b, z + high]];
  s.flat([x0, y0, z], [x1, y0, z], f, Q.SLATE).flat([x1, y1, z], [x0, y1, z], g, Q.SLATE);
  return s.quad([x1, y0, z], [x1, y1, z], g, f, Q.SLATE).quad([x0, y1, z], [x0, y0, z], f, g, Q.SLATE);
}
function hedge(s: Shape, x0: number, x1: number, y: number, high: number, seed: number): Shape {
  const n = Math.max(1, Math.round((x1 - x0) / 0.09));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
    const h = high * (0.92 + 0.16 * ((Math.sin(seed * 7 + i * 5.1) + 1) / 2));
    s.lump([x, y, h * 0.45], [0.075, 0.105, h * 0.62], 1, 0.12, seed + i, Q.LEAF);
  }
  return s;
}

/**
 * They stand square to the way that goes through them, so a map with north up sees them from the side: each is as deep as it is
 * wide, its leaves lie open along the road, and what is told by its front is told by its top too.
 */
function shapesOf(): Record<GateKind | 'stones', Shape> {
  const arch = new Shape();
  // The rock it comes out of, behind it and at its sides.
  for (const [c, r, seed] of [
    [[0, 0.34, 0.12], [0.34, 0.11, 0.40], 3], [[-0.36, 0.24, 0.0], [0.12, 0.17, 0.24], 5], [[0.36, 0.20, 0.08], [0.13, 0.20, 0.38], 8], [[-0.14, 0.33, 0.34], [0.18, 0.10, 0.18], 11], [[0.2, 0.32, 0.36], [0.16, 0.12, 0.19], 14],
  ] as const) arch.lump(c, r, 1, 0.22, seed, Q.ROCK, true);
  // (An arch that stands free, so that from above one sees what is behind it: the way that goes in, dark between two walls.)
  bow(arch, 0.32, 0.18, 0.235, -0.10, -0.01, Q.PALE);
  bow(arch, 0.32, 0.23, 0.275, -0.12, 0.01, Q.PALE);
  for (const x of [-1, 1]) {
    arch.box(Math.min(x * 0.18, x * 0.275), Math.max(x * 0.18, x * 0.275), -0.12, 0.01, DOWN, 0.32, Q.PALE);
    arch.box(Math.min(x * 0.18, x * 0.235), Math.max(x * 0.18, x * 0.235), 0.01, 0.26, DOWN, 0.18, Q.PALE);
    // The two great pillars, that carry nothing but their heads.
    pillar(arch, x * 0.355, -0.16, 0.048, 0.03, 0.46, Q.PALE);
    leaf(arch, x * 0.17, -0.12, 0.12, x < 0 ? -1.3 : Math.PI + 1.3, 0.13, 0.38, 0.02, Q.BRONZE);
  }
  arch.quad([-0.18, 0.0, 0.152], [0.18, 0.0, 0.152], [0.18, 0.28, 0.152], [-0.18, 0.28, 0.152], Q.DEEP);
  under(arch, 0.32, 0.18, 0.25, Q.DEEP);
  // (Its marble stair goes down before it, wider with each step.)
  for (let i = 0; i < 5; i++) arch.box(-0.23 - 0.018 * i, 0.23 + 0.018 * i, -0.19 - 0.062 * i, 0.0, DOWN, 0.15 - 0.03 * i, i % 2 ? Q.STONE : Q.PALE);

  const doors = new Shape();
  // The smooth face, let into a slab that leans on the rock, and its rim; the band of the rim goes on over its edge.
  under(doors, 0.36, 0.262, -0.36, Q.FACE, 16);
  bow(doors, 0.36, 0.262, 0.30, -0.375, -0.20, Q.SLATE, 16);
  bow(doors, 0.36, 0.296, 0.306, -0.36, -0.22, Q.BAND, 16);
  for (const x of [-1, 1]) doors.box(Math.min(x * 0.262, x * 0.30), Math.max(x * 0.262, x * 0.30), -0.375, -0.20, DOWN, 0.36, Q.SLATE).box(Math.min(x * 0.296, x * 0.306), Math.max(x * 0.296, x * 0.306), -0.36, -0.22, DOWN, 0.36, Q.BAND);
  leant(doors, 0.64);
  for (const [c, r, seed] of [
    [[0, 0.26, 0.10], [0.35, 0.17, 0.46], 23], [[-0.32, 0.12, 0.04], [0.13, 0.22, 0.33], 25], [[0.32, 0.12, 0.02], [0.13, 0.22, 0.29], 27], [[0.07, 0.29, 0.44], [0.22, 0.12, 0.18], 29], [[-0.16, 0.27, 0.42], [0.17, 0.12, 0.17], 31],
    [[-0.39, -0.20, 0], [0.07, 0.08, 0.09], 33], [[0.39, -0.18, 0], [0.07, 0.08, 0.09], 35], [[0.36, -0.36, 0], [0.05, 0.04, 0.05], 37],
  ] as const) doors.lump(c, r, 1, 0.17, seed, Q.ROCK, true);

  const timber = new Shape();
  hedge(timber, -0.5, -0.36, 0, 0.27, 41);
  hedge(timber, 0.36, 0.5, 0, 0.27, 51);
  for (const x of [-1, 1]) {
    // On each side of the road a stout frame of boards between four posts, under a roof of its own.
    const [a, b] = [Math.min(x * 0.215, x * 0.325), Math.max(x * 0.215, x * 0.325)];
    timber.box(a + 0.012, b - 0.012, -0.12, 0.12, DOWN, 0.30, Q.WOOD);
    for (const u of [a, b]) for (const y of [-0.13, 0.13]) timber.box(u - 0.02, u + 0.02, y - 0.02, y + 0.02, DOWN, 0.335, Q.WOOD);
    hipped(timber, a - 0.04, b + 0.04, -0.18, 0.18, 0.33, 0.075);
    leaf(timber, x * 0.2, -0.15, 0.19, x < 0 ? -1.45 : Math.PI + 1.45, 0.03, 0.27, 0.02, Q.WOOD);
  }
  // (Two beams from side to side, over whoever goes in.)
  for (const y of [-0.13, 0.13]) timber.box(-0.24, 0.24, y - 0.022, y + 0.022, 0.30, 0.34, Q.WOOD);

  const stone = new Shape();
  hedge(stone, -0.52, -0.41, 0, 0.26, 61);
  hedge(stone, 0.45, 0.54, 0, 0.26, 71);
  for (const x of [-1, 1]) {
    const [a, b] = [Math.min(x * 0.215, x * 0.335), Math.max(x * 0.215, x * 0.335)];
    stone.box(a, b, -0.13, 0.13, DOWN, 0.30, Q.STONE).box(a - 0.014, b + 0.014, -0.144, 0.144, 0.30, 0.325, Q.STONE);
    leaf(stone, x * 0.195, -0.14, 0.185, x < 0 ? -1.45 : Math.PI + 1.45, 0.04, 0.27, 0.014, Q.IRON);
  }
  stone.box(-0.42, -0.33, -0.045, 0.045, DOWN, 0.24, Q.STONE);
  // (A slender arch from pier to pier: the road is seen on both sides of it.)
  bow(stone, 0.13, 0.19, 0.235, -0.045, 0.045, Q.STONE, 10);
  // Its tower, on the north side.
  const n = 10, [tx, ty, r] = [0.355, 0.05, 0.095];
  const at = (i: number, q: number, z: number): V => [tx + Math.cos((i / n) * 2 * Math.PI) * q, ty + Math.sin((i / n) * 2 * Math.PI) * q, z];
  for (let i = 0; i < n; i++) {
    stone.quad(at(i, r * 1.08, DOWN), at(i + 1, r * 1.08, DOWN), at(i + 1, r, 0.42), at(i, r, 0.42), Q.STONE);
    stone.quad(at(i, r, 0.42), at(i + 1, r, 0.42), at(i + 1, r * 1.22, 0.445), at(i, r * 1.22, 0.445), Q.STONE);
    stone.flat(at(i, r * 1.22, 0.445), at(i + 1, r * 1.22, 0.445), [tx, ty, 0.60], Q.SLATE);
  }

  const dell = new Shape();
  // Where the valley is hidden: a slender white arch, a lamp in it, and steps that go down through it between two banks of turf.
  for (const [x, w, seed] of [[-0.235, 0.085, 81], [0.235, 0.085, 83]] as const) dell.lump([x, -0.19, -0.03], [w, 0.25, 0.11], 1, 0.14, seed, Q.TURF);
  // (No hole in the ground: they are drawn as an eye would see them, each lower and less light than the last, shorter too.)
  for (let i = 0, y = 0.06; i < 8; i++) {
    const [deep, high] = [0.082 - 0.006 * i, 0.05 - 0.004 * i];
    dell.quad([-0.17, y - deep, high], [0.17, y - deep, high], [0.17, y - 0.018, high], [-0.17, y - 0.018, high], Q.STEP).quad([-0.17, y - 0.018, high], [0.17, y - 0.018, high], [0.17, y, high], [-0.17, y, high], Q.DEEP);
    y -= deep;
  }
  dell.quad([-0.17, 0.06, DOWN], [0.17, 0.06, DOWN], [0.17, 0.06, 0.05], [-0.17, 0.06, 0.05], Q.PALE).quad([0.17, 0.06, DOWN], [-0.17, 0.06, DOWN], [-0.17, 0.06, 0.05], [0.17, 0.06, 0.05], Q.PALE);
  dell.quad([-0.17, -0.43, DOWN], [0.17, -0.43, DOWN], [0.17, -0.43, 0.02], [-0.17, -0.43, 0.02], Q.TURF);
  // (Two ribs that bend together to a point.)
  const rib = (t: number): readonly [x: number, z: number, r: number] => [0.185 * Math.sqrt(1 - t ** 2.6), 0.62 * t ** 0.86, 0.034 - 0.014 * t];
  for (const m of [-1, 1]) for (let i = 0; i < 9; i++) {
    const [[x, z, r], [x1, z1, r1]] = [rib(i / 9), rib((i + 1) / 9)];
    const at = (q: number, k: number, u: number, v: number, h: number): V => [m * (q + u * k * 1.1), v * k * 1.3, h];
    for (const [u, v, u1, v1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
      const [p, q, w, e] = [at(x, r, u, v, i ? z : DOWN), at(x, r, u1, v1, i ? z : DOWN), at(x1, r1, u1, v1, z1), at(x1, r1, u, v, z1)];
      if (m > 0) dell.quad(p, q, w, e, Q.WHITE);
      else dell.quad(q, p, e, w, Q.WHITE);
    }
  }
  dell.lump([0, 0, 0.625], [0.03, 0.03, 0.045], 0, 0, 85, Q.WHITE, true);
  dell.box(-0.004, 0.004, -0.004, 0.004, 0.44, 0.62, Q.IRON).lump([0, 0, 0.40], [0.046, 0.046, 0.062], 1, 0, 87, Q.LAMP);
  // By each of the other ways down: two of the "small white stones" that the texts tell of, one at each side of it.
  const stones = new Shape();
  for (const [x, w, h] of [[-0.15, 0.040, 0.20], [0.15, 0.036, 0.16]] as const) {
    const c = (u: number, v: number, z: number, k: number): V => [x + u * w * k, 0.09 + v * w * 0.8 * k, z];
    for (const [q, r] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as const) {
      stones.quad(c(q[0]!, q[1]!, DOWN, 1.2), c(r[0]!, r[1]!, DOWN, 1.2), c(r[0]!, r[1]!, h, 0.72), c(q[0]!, q[1]!, h, 0.72), Q.WHITE);
      stones.flat(c(q[0]!, q[1]!, h, 0.72), c(r[0]!, r[1]!, h, 0.72), c(0, 0, h + w * 0.9, 0), Q.WHITE);
    }
  }
  // (Low enough not to stand before the rooms behind.)
  for (const [s, k] of [[doors, 0.84], [arch, 0.92]] as const) for (let i = 2; i < s.d.length; i += 7) s.d[i]! *= k;
  return { arch, doors, timber, stone, dell, stones };
}

const VS = (glsl: string): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aPart;
uniform mat4 uView;
uniform vec4 uStands; // x, y, the turn's cosine and sine
uniform float uSize;
${glsl}
out vec3 vP;
out vec3 vL;
out vec3 vN;
flat out float vPart;
vec2 turned(vec2 q) { return vec2(q.x * uStands.z - q.y * uStands.w, q.x * uStands.w + q.y * uStands.z); }
void main() {
  vL = aAt;
  vN = vec3(turned(aN.xy), aN.z);
  vPart = aPart;
  float up = risen(uStands.xy);
  vec3 p = vec3(uStands.xy + turned(aAt.xy) * uSize, aAt.z * uSize * up);
  // (On a slope it stands nearly as high as its higher side; its foundations fill the rest.)
  vec2 side = turned(vec2(0.34 * uSize, 0.0));
  float high = max(groundOf(uStands.xy + side).r, groundOf(uStands.xy - side).r);
  p.z += up <= 0.0 ? -99.0 : mix(groundOf(uStands.xy).r, max(high, groundOf(uStands.xy).r), 0.7);
  vP = p;
  gl_Position = uView * vec4(p, 1.0);
}`;

const FS = (glsl: string): string => /* glsl */ `#version 300 es
precision highp float;
${glsl}
uniform vec4 uStands;
in vec3 vP;
in vec3 vL;
in vec3 vN;
flat in float vPart;
out vec4 o;
float line(float d, float w) { float e = max(fwidth(d), 1e-4); return smoothstep(w + e, w - e * 0.2, d) * min(1.0, (w + e * 0.4) / e); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float hashed(float n) { return fract(sin(n * 91.7) * 4375.5); }
vec3 of(int layer, vec3 c, vec3 p, inout vec3 n) {
  vec3 w = abs(n);
  vec2 u = w.z > 0.6 ? p.xy : w.x > w.y ? p.yz : p.xz;
  vec4 t = texture(uStuff, vec3(u * TILE[layer].x, float(layer)));
  vec3 T = w.z > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-n.y, n.x, 0.0));
  n = normalize(n + (T * (t.r - 0.5) + cross(n, T) * (t.g - 0.5)) * 1.7 * TILE[layer].y * smoothstep(16.0, 52.0, uPx));
  return c * (0.36 + 0.95 * t.b) * (0.80 + 0.40 * t.a);
}
// A star of eight rays, of our own; r: how far they go.
float star(vec2 p, float r) {
  float l = length(p), a = atan(p.x, p.y + 1e-6) / 0.7853982;
  float long_ = mod(floor(a + 0.5), 2.0) < 0.5 ? 1.0 : 0.55;
  float k = abs(a - floor(a + 0.5)) * 0.7853982 * l;
  return l > r * long_ ? 1.0 : k - 0.16 * (r * long_ - l);
}
// A band between two lines: s along it, d across. Within, a line that goes up and down, and a small lozenge in each bend.
float banded(float s, float d, float fine) {
  float a = max(line(abs(d - 0.030), 0.0045), line(abs(d + 0.030), 0.0045));
  float cell = 0.064, u = fract(s / cell) - 0.5, up = mod(floor(s / cell), 2.0) < 0.5 ? 1.0 : -1.0;
  float bend = abs(d - up * (0.5 - abs(u) * 2.0) * 0.036) * 0.72;
  float gem = abs(u) * cell + abs(d + up * 0.008) - 0.0065;
  return max(a, mix(0.42 * line(abs(d), 0.024), max(line(bend, 0.0032), line(gem, 0.001)), fine));
}
// The band and the drawing on the doors, in silver: how much of it is here.
float drawnAt(vec2 p) {
  const float R = 0.205, Z = 0.36;
  bool leg = p.y < Z;
  float d = leg ? abs(p.x) - R : length(p - vec2(0.0, Z)) - R;
  // How far along the bow, from the foot on the left.
  float s = leg ? (p.x < 0.0 ? p.y : 2.0 * Z + 3.14159 * R - p.y) : Z + (3.14159 - atan(p.y - Z, p.x)) * R;
  float fine = smoothstep(26.0, 60.0, uPx);
  float a = banded(s, d, fine);
  // Within: lozenges one in another where the leaves meet, and steps that go up towards the rim on each side.
  float m = abs(p.x);
  float gem = (m + abs(p.y - 0.36) * 0.52) * 0.89, t = 0.0;
  for (int i = 0; i < 3; i++) t = max(t, line(abs(gem - 0.074 + 0.022 * float(i)), 0.0042));
  for (int i = 0; i < 2; i++) {
    float x = 0.158 - 0.024 * float(i), z = 0.235 - 0.024 * float(i);
    vec2 q = vec2(m, p.y);
    float way = min(seg(q, vec2(x, 0.02), vec2(x, z)), seg(q, vec2(x, z), vec2(x - 0.042, z)));
    way = min(way, min(seg(q, vec2(x - 0.042, z), vec2(x - 0.042, z - 0.07)), seg(q, vec2(x - 0.042, z - 0.07), vec2(x - 0.084, z - 0.07))));
    t = max(t, line(min(way, seg(q, vec2(x - 0.084, z - 0.07), vec2(x - 0.084, 0.02))), 0.0042));
  }
  a = max(a, t * mix(0.5, 1.0, fine));
  return a;
}
void main() {
  int part = int(vPart + 0.5);
  vec3 n = normalize(vN), flat_ = n;
  vec4 g1 = tiled(vP.xy * 2.3 + vP.z * 1.7), g2 = tiled(vP.xy * 7.0 + vP.zz * 5.0);
  vec3 g = vec3(mix(g1.b, g2.b, 0.6), g1.b, g2.a);
  vec3 a = vec3(0.2), own = vec3(0.0);
  float ao = mix(0.55, 1.0, smoothstep(-0.02, 0.14, vL.z)), snow = 0.95;
  if (part == ${Q.ROCK}) a = (0.55 + 0.9 * g.y) * of(${STUFF.PLASTER}, mix(vec3(0.096, 0.095, 0.096), vec3(0.165, 0.155, 0.142), g.z), vP, n);
  else if (part == ${Q.STONE}) a = of(${STUFF.ASHLAR}, vec3(0.330, 0.310, 0.272), vP, n);
  else if (part == ${Q.PALE}) a = of(${STUFF.ASHLAR}, vec3(0.330, 0.322, 0.300), vP, n);
  // (The Elves' white stone: it has a little of the light of the sky in it at night.)
  else if (part == ${Q.WHITE}) a = of(${STUFF.PLASTER}, vec3(0.560, 0.555, 0.530), vP, n), own = vec3(0.105, 0.130, 0.175) * uNow.x, snow = 0.4;
  else if (part == ${Q.LAMP}) a = vec3(0.50, 0.42, 0.26), own = vec3(0.10, 0.065, 0.02) + vec3(1.25, 0.72, 0.26) * uNow.x, snow = 0.0;
  else if (part == ${Q.STEP}) {
    float low = smoothstep(0.04, -0.40, vL.y);
    a = of(${STUFF.FLAG}, vec3(0.520, 0.505, 0.450), vP, n) * mix(1.0, 0.10, low) + vec3(0.004, 0.016, 0.018) * low;
    own = vec3(0.060, 0.050, 0.034) * uNow.x * (1.0 - low);
    ao = 1.0;
    snow = 0.4 - 0.4 * low;
  }
  else if (part == ${Q.PATH}) a = of(${STUFF.FLAG}, vec3(0.360, 0.340, 0.290), vP, n);
  else if (part == ${Q.WOOD}) a = of(${STUFF.PLANK}, vec3(0.270, 0.172, 0.092), vec3(vL.xy, vL.z), n);
  else if (part == ${Q.SLATE}) a = of(${STUFF.SHINGLE}, vec3(0.175, 0.165, 0.160), vL, n);
  else if (part == ${Q.LEAF}) {
    vec3 w = abs(n);
    vec4 l = texture(uStuff, vec3((w.z > 0.5 ? vP.xy : w.x > w.y ? vP.yz : vP.xz) * 2.9, ${STUFF.LEAF}.0));
    a = vec3(0.046, 0.082, 0.024) * mix(0.45, 1.5, mix(0.58, smoothstep(0.08, 0.72, l.b), smoothstep(16.0, 52.0, uPx)));
    n = normalize(n + vec3((g2.rg - 0.5) * 0.8 + (l.rg - 0.5) * 0.8, 0.0));
  }
  else if (part == ${Q.TURF}) a = of(${STUFF.GRASS}, vec3(0.105, 0.140, 0.045), vP, n);
  else if (part == ${Q.BRONZE}) a = mix(vec3(0.290, 0.170, 0.070), vec3(0.120, 0.200, 0.150), smoothstep(0.45, 0.75, g.x)) * (0.75 + 0.5 * step(0.12, abs(fract(vL.z * 8.0) - 0.5)));
  else if (part == ${Q.IRON}) {
    // Bars, and air between them.
    float across = fract((vL.x + vL.y) * 34.0);
    if (uPx > 24.0 && across > 0.5 && abs(fract(vL.z * 8.6) - 0.5) < 0.38) discard;
    a = vec3(0.085, 0.088, 0.095);
  }
  else if (part == ${Q.DEEP}) {
    // The way into the dark; the light of day falls some way in.
    a = vec3(0.016, 0.015, 0.018) * (1.0 + 1.4 * smoothstep(0.25, 0.0, vL.z));
    snow = 0.0;
  }
  else if (part == ${Q.FACE} || part == ${Q.SIGN} || part == ${Q.BAND}) {
    bool door = part != ${Q.SIGN}, band = part == ${Q.BAND};
    a = door ? (0.75 + 0.5 * g.y) * vec3(0.150, 0.156, 0.168) : of(${STUFF.PLASTER}, vec3(0.350, 0.345, 0.325), vP, n);
    // (Over the edge of the slab: along the bow, and as deep as it is.)
    float up = vL.z / 0.84 - 0.36, along = up < 0.0 ? up : atan(max(up, 0.0), abs(vL.x)) * 0.30;
    float ink = band ? banded(along + 0.4, (vL.y - 0.76 * vL.z + 0.29) * 0.66, smoothstep(26.0, 60.0, uPx)) : door ? drawnAt(vec2(vL.x, vL.z / 0.84)) : line(star(vec2(vL.x + 0.19, vL.z - 0.35), 0.075), 0.004);
    float dark = uNow.x;
    // By day hardly seen: worn lines in the stone. The starlight brings them out.
    a = mix(a, door ? vec3(0.33, 0.345, 0.365) : a * 0.62, ink * (band ? 0.22 : door ? 0.5 : 0.7));
    own = vec3(0.50, 0.66, 0.92) * ink * dark * (door ? 0.46 : 0.26);
    // (A breath of it on the stone round about.)
    if (door && !band) own += vec3(0.10, 0.14, 0.21) * 0.20 * dark * (1.0 - smoothstep(0.0, 0.12, abs((vL.z < 0.30 ? abs(vL.x) : length(vec2(vL.x, vL.z / 0.84 - 0.36))) - 0.205)));
    snow = 0.0;
  }
  float sh = sunAt(vP, flat_) * cloudy(vP.xy);
  a = whitened(soaked(a, 0.85), n, g1.b * 0.5 + g2.b * 0.3 + 0.2, snow);
  vec3 col = lit(a, n, vP, sh, 1.0) * ao + flashed(a, n, vP) * ao;
  col = mix(uMist.rgb * 0.16 + col * 0.06, col + own, uOutside);
  o = vec4(ended(col, vP), 1.0);
}`;

/** Over the ground of the rooms that lead in: a soft edge round them all, and pale trodden stone from the middle of each to the side one goes down by. */
const CELL = 14;
const LAID_VS = (glsl: string): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aI; // x, y, its sides with a room beside that leads in too, its sides with a way in (bits, N S E W)
uniform mat4 uView;
${glsl}
out vec3 vP;
out vec2 vL;
flat out ivec2 vBits;
void main() {
  vL = aAt - 0.5;
  vBits = ivec2(aI.zw + 0.5);
  vec2 q = aI.xy + aAt;
  vP = vec3(q, groundOf(q).r + 0.012);
  gl_Position = uView * vec4(vP, 1.0);
}`;
const LAID_FS = (glsl: string): string => /* glsl */ `#version 300 es
precision highp float;
${glsl}
uniform vec4 uArch;
in vec3 vP;
in vec2 vL;
flat in ivec2 vBits;
out vec4 o;
void main() {
  vec4 g1 = tiled(vP.xy * 0.9), g2 = tiled(vP.xy * 5.0);
  // How far from the edge of them all, and from the middle of the ways that go in.
  vec4 to = vec4(0.5 - vL.y, 0.5 + vL.y, 0.5 - vL.x, 0.5 + vL.x), across = abs(vL.xxyy);
  vec4 along = 0.5 - to;
  float edge = 9.0, way = 0.0, low = 0.0, dots = 1.0 / uPx;
  for (int i = 0; i < 4; i++) {
    if ((vBits.x >> i & 1) == 0) edge = min(edge, to[i]);
    if ((vBits.y >> i & 1) == 0) continue;
    float wide = 0.105 + 0.05 * (g1.b - 0.5) + 0.03 * (g2.b - 0.5);
    float on = (1.0 - smoothstep(wide - 0.03, wide + 0.02 + dots, across[i])) * smoothstep(-0.02, 0.10, along[i]);
    way = max(way, on);
    // (Where it goes over the edge it is lost in the shade of the valley.)
    low = max(low, on * smoothstep(0.40, 0.50, along[i]));
  }
  float rim = 1.0 - smoothstep(0.010 + 0.4 * dots, 0.030 + 1.4 * dots, abs(edge - 0.035 - 0.012 * (g1.a - 0.5)));
  float soft = 1.0 - smoothstep(0.0, 0.30, edge);
  float night = uNow.x;
  vec3 a = mix(vec3(0.46, 0.47, 0.42), vec3(0.50, 0.46, 0.36) * (0.62 + 0.75 * g2.b), way);
  float k = max(max(mix(0.44, 0.60, night) * rim, 0.10 + 0.24 * soft * soft), way * 0.86);
  vec3 col = lit(a, vec3(0.0, 0.0, 1.0), vP, sunAt(vP, vec3(0.0, 0.0, 1.0)) * cloudy(vP.xy), 1.0);
  col += vec3(0.055, 0.075, 0.105) * night * (0.35 + 0.9 * rim + 0.7 * way);
  col = mix(col, col * vec3(0.10, 0.14, 0.15), low);
  // The lamp's light round the arch.
  float near = 1.0 - smoothstep(0.0, 1.05, distance(vP.xy, uArch.xy));
  col += vec3(0.62, 0.31, 0.090) * night * near * near;
  k = max(k, 0.70 * night * near * near);
  k *= (1.0 - unseen(vP.xy)) * uOutside;
  o = vec4(ended(col, vP) * k, k);
}`;

export class Gates {
  readonly prog: Program;
  /** For the sun's shadows. */
  readonly dark: Program;
  /** For the rooms round a gate with several ways in. */
  readonly laid: Program;
  private marks: readonly GateMark[] = [];
  private readonly made = new Map<GateKind | 'stones', Mesh>();
  /** Where the small stones stand: x, y, the turn's cosine and sine. */
  private stones: (readonly [number, number, number, number])[] = [];
  private cells: Mesh | null = null;
  constructor(private readonly gl: GL, glsl: StairGlsl) {
    this.prog = new Program(gl, 'gates', VS(glsl.vs), FS(glsl.fs));
    this.laid = new Program(gl, 'gates, the rooms round', LAID_VS(glsl.vs), LAID_FS(glsl.fs));
    this.dark = new Program(gl, 'gates shadows', VS(glsl.vs), '#version 300 es\nprecision mediump float;\nvoid main() {}');
  }
  make(o: World): void {
    this.marks = gateMarks(o.map);
    this.stones = [];
    this.cells?.dispose();
    this.cells = null;
    const { map } = o;
    const [ways, round] = [new Map<number, number>(), new Map<number, number>()];
    for (const g of this.marks) for (const { room, d } of sidesIn(map, g)) {
      ways.set(room, (ways.get(room) ?? 0) | (1 << d));
      round.set(map.y[room]! * 4096 + map.x[room]!, room);
      // (The arch stands over one of them.)
      if (room === g.room) continue;
      const [x, y] = [[0, 1], [0, -1], [1, 0], [-1, 0]][d]!;
      this.stones.push([map.x[room]! + 0.5 + x! * 0.48, map.y[room]! + 0.5 + y! * 0.48, -y!, x!]);
    }
    if (ways.size) {
      const data = [...ways].flatMap(([r, w]) => [map.x[r]!, map.y[r]!, [[0, 1], [0, -1], [1, 0], [-1, 0]].reduce((n, [x, y], d) => n | (round.has((map.y[r]! + y!) * 4096 + map.x[r]! + x!) ? 1 << d : 0), 0), w]);
      const at: number[] = [];
      for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) at.push((i + u) / CELL, (j + v) / CELL);
      this.cells = new Mesh(this.gl, [[0, 2]], Float32Array.from(at), null, [[1, 4]]).give(Float32Array.from(data));
    }
    if (!this.marks.length || this.made.size) return;
    for (const [kind, s] of Object.entries(shapesOf()) as [GateKind | 'stones', Shape][]) {
      const { data, index } = joined(s.data, 7);
      this.made.set(kind, new Mesh(this.gl, [[0, 3], [1, 3], [2, 1]], data, index));
    }
  }
  private in(box: Box): GateMark[] {
    return this.marks.filter((g) => g.x > box.minX - 1 && g.x < box.maxX + 1 && g.y > box.minY - 1 && g.y < box.maxY + 1);
  }
  /** How large those in the box are drawn, roughly (the shadows are drawn anew when it is another); 0: there is none. */
  size(scale: number, box: Box): number {
    return scale < GATES_FROM || !this.in(box).length ? 0 : Math.round(gateGrown(scale) * 8);
  }
  /** `ready` gives the program all but what is a gate's own; it is asked only when there is one in the picture. */
  draw(scale: number, box: Box, ready: () => Program): void {
    if (scale < GATES_FROM) return;
    let p: Program | null = null;
    for (const g of this.in(box)) {
      p ??= ready();
      p.set('uStands', g.x, g.y, Math.cos(g.turn), Math.sin(g.turn)).set('uSize', gateGrown(scale));
      this.made.get(g.kind)!.draw();
      if (g.rooms.length > 1) for (const at of this.stones) p.set('uStands', ...at), this.made.get('stones')!.draw();
    }
  }
  /** Over the ground, when that is drawn. */
  lay(scale: number, box: Box, ready: () => Program): void {
    const g = this.cells && scale >= GATES_FROM ? this.in(box).find((q) => q.rooms.length > 1) : undefined;
    if (!g) return;
    const { gl } = this;
    ready().set('uArch', g.x, g.y, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -8);
    this.cells!.draw();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  dispose(): void {
    for (const m of this.made.values()) m.dispose();
    this.made.clear();
    this.cells?.dispose();
    this.prog.dispose();
    this.laid.dispose();
    this.dark.dispose();
  }
}
