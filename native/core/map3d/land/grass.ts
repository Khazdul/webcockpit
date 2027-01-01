// Grass that stands: tufts of blades, flowers among them, and leaves that fall in the woods (levels.ts `grass`, `falling`).
// Nothing is reckoned beforehand and nothing is kept for the map: one room's tufts are a mesh, and each corner finds its
// place from the room's number and asks the ground's own pictures whether grass grows there. What a tuft is lit by it is
// lit by as a whole, so that a dot of it costs next to nothing.

import type { Camera } from '../camera';
import { type GL, Mesh, Program } from '../gl';
import { HALF, stairsOf } from '../stairs';
import { T, type World } from '../world';
import { SWAY_GLSL } from './wind';
import { DIMMED_GLSL } from './dim';

const BLADES = 5;
const POND = /\b(pond|creek)$/i;
/** Two pieces and a tip: which side, and how far up, of each corner. */
const BLADE = [[-1, 0], [1, 0], [1, 0.55], [-1, 0], [1, 0.55], [-1, 0.55], [-1, 0.55], [1, 0.55], [0, 1]] as const;
/** A flower: a small square on a blade. */
const SQUARE = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const;

/** Leaves that fall first, then the tufts: number, blade (BLADES: the flower, -1: a leaf that falls), and the corner. */
function room(tufts: number, falling: number): Float32Array {
  const d: number[] = [];
  for (let i = 0; i < falling; i++) for (const [x, y] of SQUARE) d.push(i, -1, x, y);
  for (let i = 0; i < tufts; i++) {
    for (let b = 0; b < BLADES; b++) for (const [x, y] of BLADE) d.push(i, b, x, y);
    for (const [x, y] of SQUARE) d.push(i, BLADES, x, y);
  }
  return new Float32Array(d);
}
const TUFT = BLADES * BLADE.length + SQUARE.length;

const VS = (stands: string): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aAt;
layout(location = 1) in vec2 aRoom;
layout(location = 2) in vec3 aUp; // its way up and its way down: where, and how large
layout(location = 3) in vec3 aDown;
uniform mat4 uView;
uniform sampler2D uPaint, uCells, uFlow;
uniform vec4 uGrass; // how many tufts there are now, 1 / over how many they come up, how much larger they are, how far all of them are up
${stands}
uniform float uDims;
${SWAY_GLSL}
out vec3 vCol;
out vec3 vP;
flat out float vGrey;
flat out vec2 vDim;
bool on(vec2 f, vec3 way) { return way.z > 0.0 && all(lessThan(abs(f - way.xy), vec2(${(HALF[0] + 0.05).toFixed(3)}, ${(HALF[1] + 0.055).toFixed(3)}) * way.z)); }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vCol = vec3(0.0); vP = vec3(0.0); vGrey = 0.0; vDim = vec2(0.0);
  if (uDims > 0.0) { vec2 is = texelFetch(uHollow, ivec2(aRoom - uGrid.xy), 0).gb; if (is.x > 0.5) vDim = vec2(uDims, is.y); }
  ivec4 k = ivec4(texelFetch(uCells, ivec2(aRoom - uGrid.xy), 0) * 255.0 + 0.5);
  bool leaf = aAt.y < 0.0, flower = aAt.y > ${BLADES}.0 - 0.5;
  // (In a marsh reeds stand, and between them is open water: a blade there says that one could stand on it.)
  if (k.b > 1 || leaf && k.r != ${T.FOREST} || !leaf && k.r == 7 && (k.a >> 4 & 7) == 1) return;
  vec4 h = fract(sin(dot(aRoom, vec2(12.9898, 78.233)) + aAt.x * vec4(3.17, 7.93, 13.7, 23.1) + vec4(0.0, 2.1, 4.7, 9.2)) * 43758.5453);
  // (Tufts lie as evenly as a sunflower's seeds, and a little to the side.)
  vec2 at = aRoom + fract(vec2(aAt.x * 0.7548777, aAt.x * 0.5698403) + h.xy * 0.35 + fract(aRoom * 0.381));
  if (!leaf && (on(at - aRoom, aUp) || on(at - aRoom, aDown))) return;
  vec2 uv = (at - uGrid.xy) / uGrid.zw;
  vec4 paint = textureLod(uPaint, uv, 0.0), touch = textureLod(uTouch, uv, 0.0);
  float far = textureLod(uFar, uv, 0.0).r * 32.0, gone = unseen(at);
  vDim.x *= 1.0 - gone;
  if (paint.a > 0.22 || far > 5.0 || gone > 0.6) return;
  vec3 a = paint.rgb * paint.rgb;
  vec4 g = groundOf(at);
  vec3 n = normalize(vec3(-g.yz, 1.0));
  if (leaf) {
    // It falls on its way with the wind, turns, lies a while and is gone.
    float t = fract(uGust.w * even(0.35 + 0.25 * h.z) / 6.2831853 + h.w), falls = min(1.0, t * 1.25), turn = uGust.w * even(1.7 + h.x) + h.y * 6.28;
    vec3 p = vec3(at, g.r + (0.62 + 0.2 * h.z) * (1.0 - falls) + 0.006);
    p.xy += WAY * (falls * 0.8 - 0.4) + 0.06 * vec2(sin(turn * 1.3), cos(turn)) * (1.0 - falls);
    float lies = smoothstep(0.92, 1.0, falls), s = max(0.013, 1.2 / uPx) * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.94, t);
    vec3 u = normalize(mix(vec3(cos(turn), sin(turn), 0.8 * sin(turn * 1.7)), vec3(cos(h.x * 6.0), sin(h.x * 6.0), 0.0), lies));
    vec3 v = normalize(cross(mix(vec3(0.5 * sin(turn), 0.5, 1.0), vec3(0.0, 0.0, 1.0), lies), u));
    vP = p + (u * (aAt.z + aAt.w) + v * (aAt.z - aAt.w) * 0.42) * 0.7 * s;
    a = mix(vec3(0.24, 0.17, 0.03), vec3(0.12, 0.13, 0.03), h.z) * (0.8 + 0.5 * h.x);
    n = vec3(0.0, 0.0, 1.0);
  } else {
    // Only where the ground is truly green (a road's grey edge, that the ground draws as sand, is not), and not where one goes.
    float green = smoothstep(0.005, 0.06, (a.g - a.r) / (a.g + a.r + 1e-3)) * smoothstep(0.10, 0.02, touch.a) * smoothstep(0.20, 0.06, paint.a);
    // It stands in clumps, high in some places and short in others.
    float thick = smoothstep(0.30, 0.62, tiled(at * 0.55).b * 0.6 + tiled(at * 1.7).b * 0.4 + 0.16 * (h.y - 0.5));
    thick = 0.45 + 0.75 * thick;
    float come = clamp((uGrass.x - aAt.x) * uGrass.y, 0.0, 1.0);
    float high = (0.040 + 0.055 * h.z * h.z) * thick * uGrass.z * green * come * uGrass.w * (1.0 - 0.75 * uWeather.y) * (k.b == 1 ? 0.8 : 1.15) * (1.0 - gone);
    if (high < 0.004) return;
    bool blooms = h.w < 0.10 * texelFetch(uFlow, ivec2(aRoom - uGrid.xy), 0).a;
    if (flower && !blooms) return;
    float b = flower ? 0.0 : aAt.y, up = flower ? 1.0 : aAt.w, round_ = (b + h.x * 5.0) * 2.39996;
    vec2 out_ = vec2(cos(round_), sin(round_)), side = vec2(-out_.y, out_.x);
    float tall = high * (0.65 + 0.35 * fract(b * 0.618 + h.y)) * (flower || blooms && b == 0.0 ? 1.25 : 1.0);
    // It bends before the wind, tips most, and quivers.
    float blows = (gust(at) + uGust.z) * uSways.x, own = dot(at, vec2(41.0, 29.0)) + b;
    vec2 bend = out_ * (0.35 + 0.35 * h.y) + WAY * blows * (0.40 + 0.22 * sin(uGust.w * even(2.3 + h.x) + own)) + side * blows * 0.12 * sin(uGust.w * even(4.1 + 2.0 * h.z) + own * 1.7);
    float down = 1.0 / sqrt(1.0 + dot(bend, bend) * up * up);
    vec3 p = vec3(at + out_ * 0.022 * uGrass.z * h.z + bend * up * up * tall * down, g.r + up * tall * down);
    float wide = max(0.0055 * uGrass.z, 0.65 / uPx);
    if (flower) p += vec3(aAt.z, aAt.w, 0.35 * aAt.w) * max(0.009 * uGrass.z, 0.9 / uPx);
    else p.xy += side * aAt.z * wide * (1.0 - 0.45 * up);
    vP = p;
    // Dark at the foot, pale and a little dry at the tip.
    a = flower ? (h.z < 0.45 ? vec3(0.50, 0.50, 0.44) : h.z < 0.75 ? vec3(0.52, 0.37, 0.06) : vec3(0.30, 0.19, 0.42))
      : a * mix(vec3(0.55, 0.62, 0.52), mix(vec3(1.75, 1.75, 1.15), vec3(2.6, 2.05, 1.2), h.x * h.x), up) * (0.85 + 0.3 * fract(h.y * 9.0 + b * 0.37));
    n = normalize(n + vec3(out_ * 0.35 * up, 0.0));
  }
  float sh = sunAt(vP, n) * cloudy(vP.xy);
  a = whitened(soaked(a, 0.85), n, 0.5, 0.95);
  vec3 col = lit(a, n, vP, sh, 1.0) + lastLight(a, n, 1.0) + flashed(a, n, vP);
  // The sun through the blades.
  col += a * vec3(1.05, 1.15, 0.45) * uSunCol * (flower ? 0.0 : 0.30 * aAt.w) * max(0.0, dot(-normalize(uEye.xyz - vP), uSunDir) * 0.5 + 0.5) * sh;
  col += a * WARM * lamplight(touch, uv) * 2.0;
  col = mix(uMist.rgb * 0.16 + col * 0.06, col, uOutside);
  vCol = col;
  vGrey = uGrey > 0.0 ? greyAt(far) * seenGrey(gone) : 0.0;
  gl_Position = uView * vec4(vP, 1.0);
}`;
const FS = (stands: string): string => /* glsl */ `#version 300 es
precision highp float;
${stands}
in vec3 vCol;
in vec3 vP;
flat in float vGrey;
flat in vec2 vDim;
${DIMMED_GLSL}
out vec4 o;
void main() {
  vec3 c = ended(vCol, vP);
  // (By night grass is a cold green, as the ground under it, but where the lantern or a lamp shines.)
  float cold = 0.66 * uNow.x * uOutside * (1.0 - smoothstep(3.6, 0.8, distance(vP.xy, uLantern.xy)) * uLantern.w) * (1.0 - smoothstep(0.04, 0.20, c.r - c.b) * step(c.g, c.r));
  c = mix(c, dot(c, vec3(0.25, 0.55, 0.20)) * vec3(0.56, 1.03, 0.98), cold);
  o = vec4(greyed(dimmed(c, vDim.x, vDim.y), vGrey), 1.0);
}`;

export class Grass {
  private readonly p: Program;
  private readonly mesh: Mesh;
  /** `most` tufts a room, from `from` CSS px a room on; `falling` leaves a room of a wood. */
  constructor(gl: GL, vs: string, fs: string, private readonly most: number, private readonly from: number, private readonly falling: number) {
    this.p = new Program(gl, 'grass', VS(vs), FS(fs));
    this.mesh = new Mesh(gl, [[0, 4]], room(most, falling), null, [[1, 2], [2, 3], [3, 3]]);
  }
  /** `set`: all that lights the land, and its pictures. Whether there is any. */
  draw(o: World, cam: Camera, set: (p: Program) => Program): boolean {
    if (cam.scale <= this.from || !this.p.done) return false;
    const box = cam.bounds();
    const m = cam.matrix;
    const stairs = stairsOf(o);
    const rooms: number[] = [];
    for (let y = Math.max(o.y0, Math.floor(box.minY)); y <= Math.min(o.y0 + o.h - 1, box.maxY); y++) for (let x = Math.max(o.x0, Math.floor(box.minX)); x <= Math.min(o.x0 + o.w - 1, box.maxX); x++) {
      const c = (y - o.y0) * o.w + x - o.x0;
      if (o.dist[c]! > 5) continue;
      // (A pond that stands in a town as a thing of its own, areas/bree-yards.ts: the ground under it is a lawn.)
      if (o.room[c]! >= 0 && POND.test(o.map.names[o.room[c]!]!)) continue;
      const z = o.corner[(y - o.y0) * (o.w + 1) + x - o.x0]! * cam.lift;
      const [p, q] = [x + 0.5, y + 0.5];
      const w = m[3]! * p + m[7]! * q + m[11]! * z + m[15]!, rim = w + 1.6 * Math.hypot(m[0]!, m[4]!, m[5]!, m[8]!);
      if (Math.abs(m[0]! * p + m[4]! * q + m[8]! * z + m[12]!) < rim && Math.abs(m[1]! * p + m[5]! * q + m[9]! * z + m[13]!) < rim) {
        rooms.push(x, y);
        for (const down of [0, 1] as const) {
          const way = o.room[c]! >= 0 ? stairs.at(o.room[c]!, down) : null;
          if (way?.what) rooms.push(way.x, way.y, way.size);
          else rooms.push(0, 0, 0);
        }
      }
    }
    if (!rooms.length) return false;
    // From further up there are fewer and larger ones, and at first they come up out of the ground.
    const near = Math.min(1, cam.scale / 170);
    const n = this.most * near ** 1.3 * Math.min(1, (cam.scale - this.from) / (0.5 * this.from));
    this.mesh.count = 6 * this.falling + TUFT * Math.min(this.most, Math.ceil(n));
    set(this.p).set('uGrass', n, 1 / Math.max(1, 0.3 * n), near ** -0.45, Math.min(1, (cam.scale - this.from) / (0.35 * this.from)));
    this.mesh.give(new Float32Array(rooms)).draw();
    return true;
  }
  dispose(): void {
    this.p.dispose();
    this.mesh.dispose();
  }
}
