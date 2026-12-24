// The rooms of the houses (stage.ts): one of timber, one of stone, a hobbit's
// hole and a hall of the Elves. Metres, the eye in the origin (1.6 m over the floor);
// a fire to the right, out of sight. `what` of them: wood 0, plaster 0.5, stone 1;
// the window's glass (green near 1); what the sun or the moon lays on it through the window.

import type { Stage } from '../stage';

const HEAD = `
uniform float uSeed;
float rect(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
// Light that comes in from without: whether it gets as far as here.
const vec3 IN = vec3(-0.40, 0.50, 0.77);
float map(vec3 p);
float through(vec3 p, vec3 n) {
  if (dot(n, IN) <= 0.02) return 0.0;
  float s = 0.05, open = 1.0; p += n * 0.03;
  for (int i = 0; i < 44; i++) { vec3 q = p + IN * s; if (q.z > WALL + 0.5) return sat(open) * sat(dot(n, IN) * 1.6); float h = map(q); open = min(open, 0.5 + 0.5 * h / (0.016 * s + 0.003)); if (open < 0.0) return 0.0; s += clamp(h, 0.02, 0.6); }
  return 0.0;
}
`;

const TIMBER = `
const float FAR = 24.0, WALL = 6.4;
const vec3 FLAME = vec3(3.3, -1.05, 3.9);
${HEAD}
const vec2 WIN = vec2(-0.22, 0.20), HALF = vec2(0.62, 0.52);
float map(vec3 p) {
  float worn = (fbm(p * 1.3 + uSeed) - 0.5) * 0.05;
  // The room; its back wall has a hole for the window.
  float hole = rect(p.xy - WIN, HALF);
  float back = WALL - p.z;
  back = max(back, -hole);
  back = p.z > WALL + 0.34 ? 9.0 : back;
  float d = min(min(p.x + 4.4, 4.3 - p.x), min(p.y + 1.6, 1.42 - p.y));
  // (Past the wall there is nothing but the wall's own thickness.)
  d = p.z > WALL ? min(-hole, 9.0) : min(d, max(back, -hole));
  if (p.z > WALL + 0.34) d = 2.0;
  d += worn;
  // Beams under the ceiling, a great one across; posts and a rail on the wall.
  float bx = abs(fract(p.x / 1.25 + 0.42) - 0.5) * 1.25;
  float beam = rect(vec2(bx, p.y - 1.30), vec2(0.085, 0.14)) + worn * 0.6;
  float cross_ = rect(vec2(p.z - 4.1, p.y - 1.10), vec2(0.13, 0.15)) + worn * 0.8;
  float post = rect(vec2(abs(p.x - WIN.x) - 1.42, p.z - WALL), vec2(0.12, 0.10));
  float rail = rect(vec2(p.y + 0.62, p.z - WALL), vec2(0.075, 0.07));
  float brace = rect(vec2((abs(p.x - WIN.x) - 1.05) * 0.75 + (p.y - 1.05) * 0.66, p.z - WALL), vec2(0.07, 0.06));
  brace = max(brace, 0.55 - p.y);
  float in_ = max(p.z - WALL - 0.1, 0.0);
  d = min(d, min(min(beam + in_, cross_), min(min(post, rail), brace) + in_ * 2.0 + worn * 0.5));
  // The window: its frame, its bars, its sill.
  float frame = max(abs(hole) - 0.05, abs(p.z - WALL) - 0.09);
  vec2 w = p.xy - WIN;
  float bars = max(min(abs(w.x) - 0.022, abs(abs(w.y - 0.02) - 0.18) - 0.014), max(abs(p.z - WALL - 0.12) - 0.02, hole));
  float sill = box(p - vec3(WIN.x, WIN.y - HALF.y - 0.05, WALL - 0.10), vec3(HALF.x + 0.14, 0.03, 0.16));
  d = min(d, min(frame, min(bars, sill)));
  // A table, a candle on it, a mug; a bench.
  vec3 t = p - vec3(0.62, -0.78, 4.35);
  float table = box(t, vec3(0.88, 0.035, 0.42)) - 0.01;
  table = min(table, box(vec3(abs(t.x) - 0.72, t.y + 0.42, abs(t.z) - 0.30), vec3(0.045, 0.40, 0.045)));
  table = min(table, box(t + vec3(0.1, 0.36, 0.86), vec3(0.80, 0.030, 0.13)));
  table = min(table, box(vec3(abs(t.x + 0.1) - 0.62, t.y + 0.60, t.z + 0.86), vec3(0.04, 0.22, 0.10)));
  vec3 c = t - vec3(-0.38, 0.05, 0.0);
  float things = max(length(c.xz) - 0.026, abs(c.y - 0.07) - 0.085);
  things = min(things, max(length(c.xz) - 0.085, abs(c.y) - 0.012));
  vec3 m = t - vec3(-0.02, 0.10, -0.12);
  things = min(things, max(length(m.xz) - 0.052, abs(m.y) - 0.075));
  things = min(things, max(length(m.xz - vec2(-0.055, 0.0)) - 100.0, max(abs(length(m.xy + vec2(0.065, 0.0)) - 0.038) - 0.009, abs(m.z) - 0.010)));
  return min(d, min(table, things)) * 0.85;
}
vec3 what(vec3 p, vec3 n) {
  if (p.z > WALL + 0.45) return vec3(0.0, 1.0, 0.0);
  bool wall = p.z > WALL - 0.045 || p.x < -4.3 || p.x > 4.2;
  bool plaster = wall && abs(p.y + 0.62) > 0.09 && p.y > -0.62 && rect(p.xy - WIN, HALF) > 0.06 && abs(abs(p.x - WIN.x) - 1.42) > 0.13;
  return vec3(plaster ? 0.5 : 0.0, 0.0, through(p, n));
}`;

const MASONRY = `
const float FAR = 30.0, WALL = 7.6;
const vec3 FLAME = vec3(3.0, 0.15, 5.0);
${HEAD}
const vec2 WIN = vec2(-0.35, 0.55);
// A slit with a round top.
float slit(vec2 q, float w, float h) { q.y = max(q.y, -h) - 0.0; return q.y > 0.0 ? length(q) - w : max(abs(q.x) - w, -q.y - h); }
float map(vec3 p) {
  float worn = (fbm(p * 1.1 + uSeed) - 0.5) * 0.11;
  // Courses of hewn blocks, their joints set back.
  float u = p.z > WALL - 0.3 ? p.x : p.z; vec2 b = vec2(u / 0.72, p.y / 0.36); b.x += 0.5 * mod(floor(b.y), 2.0) + 0.23 * hash(vec2(floor(b.y), uSeed));
  vec2 id = floor(b), f = abs(fract(b) - 0.5); float joint = 0.035 * smoothstep(0.44, 0.5, max(f.x + 0.02, f.y - 0.02 + 0.03)) - 0.035 * hash(id + uSeed);
  vec2 q = p.xy - WIN; q.x = abs(q.x) - 0.0;
  float hole = slit(p.xy - WIN, 0.30, 0.80);
  // (It opens inwards.)
  float splay = slit(p.xy - WIN, 0.30 + max(WALL + 0.45 - p.z, 0.0) * 0.45, 0.80 + max(WALL + 0.45 - p.z, 0.0) * 0.3);
  float room = min(min(p.x + 5.2, 4.8 - p.x), p.y + 1.6) + joint;
  // A barrel vault with ribs.
  float r = length(vec2(p.x + 0.2, max(p.y - 0.4, 0.0) * 1.35)); float rib = 0.17 * smoothstep(0.20, 0.16, abs(fract(p.z / 2.3 + 0.18) - 0.5) * 2.3);
  room = min(room, (5.0 - rib - r) * 0.8 + (p.y > 0.4 ? joint * 0.6 : 0.0));
  float d = p.z > WALL ? min(-splay * 0.8, 9.0) : min(room, max(WALL - p.z + joint, -splay * 0.8));
  if (p.z > WALL + 0.5) d = 2.0;
  d += worn;
  // Half pillars where the ribs come down, on a bench of stone along the wall.
  float bar = max(min(abs(p.x - WIN.x) - 0.012, abs(fract((p.y + 0.1) / 0.36) - 0.5) * 0.36 - 0.010), max(abs(p.z - WALL - 0.42) - 0.015, hole));
  d = min(d, bar);
  vec2 z = vec2(abs(p.x + 0.35) - 1.75, p.z - WALL);
  d = min(d, length(z) - 0.24 - 0.10 * smoothstep(-1.25, -1.35, p.y) - 0.12 * smoothstep(0.98, 1.10, p.y) + worn * 0.5 + (p.z > WALL + 0.2 ? 9.0 : 0.0));
  d = min(d, box(p - vec3(0.0, -1.36, WALL - 0.15), vec3(5.0, 0.22, 0.42)) + worn * 0.6);
  // A long table and a chair's high back against the light.
  vec3 t = p - vec3(1.1, -0.80, 4.9);
  float table = min(box(t, vec3(1.5, 0.05, 0.5)), box(vec3(abs(t.x) - 1.2, t.y + 0.4, t.z), vec3(0.09, 0.38, 0.36)));
  vec3 c = p - vec3(-0.95, -0.55, 5.0);
  table = min(table, min(box(c, vec3(0.05, 0.72, 0.26)), box(c - vec3(0.24, -0.45, 0.0), vec3(0.25, 0.04, 0.26))));
  return min(d, table) * 0.8;
}
vec3 what(vec3 p, vec3 n) {
  if (p.z > WALL + 0.55) return vec3(1.0, 1.0, 0.0);
  bool wood = box(p - vec3(1.1, -1.1, 4.9), vec3(1.6, 0.37, 0.6)) < 0.0 || box(p - vec3(-0.8, -0.6, 5.0), vec3(0.35, 0.85, 0.32)) < 0.0;
  return vec3(wood ? 0.0 : 1.0, 0.0, through(p, n));
}`;

const HOLE = `
const float FAR = 22.0, WALL = 6.0;
const vec3 FLAME = vec3(1.75, -0.95, 3.7);
${HEAD}
const vec2 WIN = vec2(-0.25, 0.08);
float map(vec3 p) {
  float worn = (fbm(p * 1.4 + uSeed) - 0.5) * 0.035;
  vec2 q = p.xy - vec2(-0.1, 0.05);
  // A round passage, panelled, with a rib of oak every step.
  float R = 1.95;
  float a = atan(q.y, q.x) / PI * 14.0; float plank = 0.010 * smoothstep(0.42, 0.5, abs(fract(a) - 0.5));
  float z = abs(fract(p.z / 1.15 + 0.3) - 0.5) * 1.15;
  float rib = 0.12 * smoothstep(0.115, 0.085, z);
  float tube = R - rib - length(q * vec2(0.97, 1.05)) + plank;
  float hole = length(p.xy - WIN) - 0.70;
  float d = p.z > WALL ? -hole : min(tube * 0.6, max(WALL - p.z, -hole));
  if (p.z > WALL + 0.32) d = 2.0;
  d = min(d + worn, p.z > WALL + 0.1 ? 9.0 : p.y + 1.45 + 0.010 * smoothstep(0.46, 0.5, abs(fract(p.x / 0.24) - 0.5)));
  // The round window: its ring, its cross, and a sill with a pot on it.
  float ring = max(abs(hole) - 0.075, abs(p.z - WALL + 0.02) - 0.10) - 0.012;
  vec2 w = p.xy - WIN;
  float bars = max(min(abs(w.x), abs(w.y)) - 0.026, max(abs(p.z - WALL - 0.08) - 0.03, hole));
  d = min(d, min(ring, bars));
  // A round table with a cloth, a candle, a pot.
  vec3 t = p - vec3(0.36, -0.70, 4.3);
  d = min(d, max(length(t.xz) - 0.56 - 0.02 * sin(atan(t.z, t.x) * 9.0) * smoothstep(0.0, -0.2, t.y), abs(t.y + 0.06) - 0.08));
  d = min(d, max(length(t.xz) - 0.07, abs(t.y + 0.40) - 0.36));
  vec3 c = t - vec3(-0.30, 0.02, -0.05);
  d = min(d, min(max(length(c.xz) - 0.024, abs(c.y - 0.06) - 0.075), max(length(c.xz) - 0.075, abs(c.y) - 0.010)));
  vec3 o = t - vec3(0.12, 0.13, 0.05);
  d = min(d, min(length(o * vec3(1.0, 1.15, 1.0)) - 0.115, max(length(o.xz) - 0.03, abs(o.y - 0.12) - 0.02)));
  // An arm chair, seen from behind.
  vec3 s = p - vec3(-1.15, -0.95, 4.0);
  d = min(d, box(s, vec3(0.30, 0.42, 0.10)) - 0.08);
  return d * 0.82;
}
vec3 what(vec3 p, vec3 n) {
  if (p.z > WALL + 0.4) return vec3(0.0, 1.0, 0.0);
  bool wall = p.z > WALL - 0.03 && length(p.xy - WIN) > 0.79;
  return vec3(wall ? 0.5 : 0.0, 0.0, through(p, n));
}`;

const ARCADE = `
const float FAR = 40.0, WALL = 7.0;
const vec3 FLAME = vec3(2.7, 0.5, 4.6);
${HEAD}
const float STEP = 1.72;
// A pointed arch: two circles that meet.
float arch(vec2 q, float w, float h) { q.x = abs(q.x); return q.y > h ? length(vec2(q.x + w * 0.9, q.y - h)) - w * 1.9 : q.x - w; }
float map(vec3 p) {
  float worn = (fbm(p * 0.9 + uSeed) - 0.5) * 0.02;
  float x = p.x + 0.35; float cx = (fract(x / STEP + 0.5) - 0.5) * STEP;
  float hole = arch(vec2(cx, p.y), 0.66, 0.42);
  float wall = max(-hole, abs(p.z - WALL) - 0.16);
  float d = p.z < WALL + 0.2 ? p.y + 1.6 + (p.z > WALL ? 0.0 : 0.006 * smoothstep(0.47, 0.5, max(abs(fract(p.x * 0.7 + p.z * 0.7) - 0.5), abs(fract(p.x * 0.7 - p.z * 0.7) - 0.5)))) : 9.0;
  d = min(d, wall);
  d = min(d, max(1.0 - 0.0, 0.0) + 9.0);
  // Slender stems with a leaf's swelling, a moulding round every arch.
  float sx = abs(cx) - STEP * 0.5;
  float stem = length(vec2(sx, p.z - WALL + 0.12)) - 0.085 - 0.055 * exp(-pow((p.y - 0.40) * 7.0, 2.0)) - 0.05 * smoothstep(-1.42, -1.5, p.y);
  stem = min(stem, length(vec2(abs(sx) - 0.10, p.z - WALL + 0.06)) - 0.035);
  float mould = length(vec2(abs(hole) - 0.0, p.z - WALL + 0.16)) - 0.042;
  // Tracery: a thinner arch within, and a ring at its top.
  float in_ = length(vec2(arch(vec2(abs(cx) - 0.33, p.y), 0.30, 0.10), p.z - WALL)) - 0.022;
  float ring = length(vec2(length(vec2(cx, p.y - 0.80)) - 0.17, p.z - WALL)) - 0.024;
  float mid = length(vec2(cx, p.z - WALL)) - 0.026; mid = max(mid, p.y - 0.62);
  d = min(d, min(min(stem, max(mould, -1.55 - p.y)), max(min(min(in_, ring), mid), hole)));
  // Ribs that spread like branches under the roof.
  float roof = 3.1 - p.y - 0.10 * p.z; d = min(d, roof * 0.9);
  float fan = length(vec2(sx - (p.y > 1.35 ? (p.y - 1.35) * 0.0 : 0.0), p.z - WALL + max(p.y - 0.9, 0.0) * max(p.y - 0.9, 0.0) * 0.9)) - 0.05;
  d = min(d, max(fan, 0.5 - p.y) * 0.7);
  if (p.z > WALL + 0.22) d = min(d, 1.5);
  return (d + worn) * 0.8;
}
vec3 what(vec3 p, vec3 n) { return p.z > WALL + 0.3 ? vec3(1.0, 1.0, 0.0) : vec3(0.75, 0.0, through(p, n)); }`;

export type Room = 'timber' | 'masonry' | 'hole' | 'arcade';
const GLSL: Readonly<Record<Room, string>> = { timber: TIMBER, masonry: MASONRY, hole: HOLE, arcade: ARCADE };
export const houseStage = (room: Room, seed: number): Stage => ({ id: `${room} ${seed % 3}`, glsl: GLSL[room], values: { uSeed: 2.3 + (seed % 3) * 9.1 }, fine: 1 });
/** Where the fire is, where a candle burns (its flame), and the middle of the window. */
type P3 = readonly [number, number, number];
export const ROOMS: Readonly<Record<Room, { fire: P3; candle: P3 | null; window: P3; reach: number; bright: number }>> = {
  timber: { fire: [3.3, -1.05, 3.9], candle: [0.24, -0.545, 4.35], window: [-0.22, 0.2, 6.4], reach: 0.34, bright: 3.9 },
  masonry: { fire: [3.0, 0.15, 5.0], candle: null, window: [-0.35, 0.3, 7.6], reach: 0.34, bright: 3.8 },
  hole: { fire: [1.75, -0.95, 3.7], candle: [0.06, -0.52, 4.25], window: [-0.25, 0.08, 6], reach: 0.6, bright: 2.6 },
  arcade: { fire: [2.7, 0.5, 4.6], candle: null, window: [-0.35, 0.3, 7], reach: 0.22, bright: 1.3 },
};
