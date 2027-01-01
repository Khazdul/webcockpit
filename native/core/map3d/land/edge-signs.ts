// What a way out does to who takes it, in the half of the edge that is that room's own (passage.ts `signOf`). A climb is a way: a small ladder of wood
// lies over the edge, in a gap of a ledge that has crumbled away on either side of it. A way that kills has large red teeth, and nothing else has. The others are small
// round signs, upright whichever way the map is turned: one falls (an arrow over a brink), it hurts (a burst), nobody can say where it leads (a question mark), it takes
// something of its own to get through (a call), somebody guards it (a shield): the room's box says the same in words (src/map/room-info.ts). And the water's
// current. Not lit: the same on sand, on snow and at night; told apart by form, not by colour alone. Drawn by ink.ts, under its lines.

import { type GL, Mesh, Program } from '../gl';
import { MARK, SIGN, signOf } from './passage';

/** A mark: x, y (the edge's beginning), 0: it goes east, 1: north; SIGN. The half it lies in (1: north or east of the edge, -1), how strong, where (ink.ts PLACE), and 1: a current, 2: something else has the middle; and UNTOLD times what it is while the room that kills has not been seen. Where that is, x, y. */
export const SIGN_EACH = 10;

export const UNTOLD = 32;
/** Added to the last but two of a climb's numbers: this half lies higher than the other, or lower (neither: about level); the other has a climb too. */
export const LEDGE = { HIGH: 4, LOW: 8, BOTH: 16 } as const;
/** With a round sign instead: the other half has another one, and each keeps to its own side of the line. */
const OTHERS = LEDGE.HIGH;
/** What is a round sign. */
const round = (what: number): boolean => what !== SIGN.NONE && what !== SIGN.CLIMB && what !== SIGN.DEATH;
/** Of one half of an edge, onto `out`. `marks`: what that room's exit has; `half`: where the room lies; `full`: a triangle, a door or a ring is in the middle; `ledge`: LEDGE, BOTH of any that the other half has too; `beyond`: what the other half has (SIGN). */
export function giveSign(out: number[], x: number, y: number, north: 0 | 1, half: 1 | -1, marks: number, full: boolean, strong: number, place: number, ledge = 0, goal: readonly number[] = [0, 0], beyond: number = SIGN.NONE): void {
  const what = signOf(marks), current = marks & MARK.CURRENT ? 1 : 0, apart = current && what && what !== SIGN.DEATH;
  // (A current lies on the ground, and a round sign does not.)
  if (apart) out.push(x, y, north, SIGN.NONE, half, strong, place, 1 + (full ? 2 : 0), 0, 0);
  if (what || current) out.push(x, y, north, what, half, strong, place, (apart ? 0 : current) + (full ? 2 : 0) + (what === SIGN.CLIMB ? ledge : what === SIGN.DEATH ? 0 : (ledge & LEDGE.BOTH) + (round(what) && round(beyond) && beyond !== what ? OTHERS : 0)) + (what === SIGN.DEATH ? UNTOLD * signOf(marks & ~MARK.DEATH) : 0), ...goal);
}

/** How deep into the room a mark may go, and a little over the edge (rooms). */
const [DEEP, OVER] = [0.27, 0.02];
/** `COMMON`: ink.ts's. */
const VS = (common: string): string => /* glsl */ `${common}
layout(location = 0) in vec2 aOn;
layout(location = 1) in vec4 aE;
layout(location = 2) in vec4 aF;
layout(location = 3) in vec2 aGoal; // of what kills
uniform vec2 uPlaces;
out vec2 vP; // along the edge from its middle, and into the room, rooms; of a round sign: in its halves
flat out vec4 vE; // what, how much, CSS px a room (of a round sign: half its size), current and full
flat out vec2 vNear; // how near the player; a number of its own
flat out float vWhole; // 1: this half draws the ladder on both sides of the edge
void main() {
  // (That a way kills is told by the room it goes to: who has not seen that one is told what the way itself has.)
  float what = aE.w, more = mod(aF.w, ${UNTOLD}.0);
  if (abs(what - ${SIGN.DEATH}.0) < 0.5 && uFogGrid.z > 0.0 && (aGoal.x > 9e5 ? 1.0 - uFogLift : unseen(aGoal)) > 0.3) what = floor(aF.w / ${UNTOLD}.0 + 0.01);
  float k = aF.y * (aF.z == 1.0 ? uPlaces.y : uPlaces.x);
  vec2 way = aE.z > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0), in_ = way.yx * aF.x, mid = aE.xy + way * 0.5;
  vec4 at = on(mid);
  if (k < 0.02 || beside(at)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // (The room itself has been seen: beside one that has, only its ground is.)
  k *= 1.0 - smoothstep(0.1, 0.5, unseen(mid + in_ * 0.5));
  float px = uSee / at.w;
  if (what < 0.5 && more < 0.5) k = 0.0;
  bool dead = abs(what - ${SIGN.DEATH}.0) < 0.5, climbs = abs(what - ${SIGN.CLIMB}.0) < 0.5, plate = what > 0.5 && !dead && !climbs, harms = what > 0.5 && what < 3.5;
  // (Far out only what harms is told, and what kills last of all; a climb is there wherever a line is, or it would look like one.)
  k *= dead ? smoothstep(5.0, 9.0, px) : harms ? smoothstep(13.0, 19.0, px) : climbs ? smoothstep(15.0, 22.0, px) : smoothstep(27.0, 36.0, px);
  vNear = vec2(nearYou(mid), dot(aE.xyz, vec3(3.17, 7.71, 1.3)));
  if (climbs) vNear.x = uYou.z * (1.0 - smoothstep(2.6, 5.0, distance(mid, uYou.xy + 0.5)));
  // (What does no harm stands back, away from the player.)
  k *= mix(harms ? 1.0 : climbs ? 0.50 : abs(what - ${SIGN.RANDOM}.0) < 0.5 ? 0.50 : what > 0.5 ? 0.84 : 0.62, 1.0, vNear.x);
  if (k < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  bool both = mod(floor(more / ${LEDGE.BOTH}.0), 2.0) > 0.5;
  // (Beside a room that nobody has seen it is drawn whole by the one that has been.)
  bool whole = climbs && (!both || unseen(mid - in_ * 0.5) > 0.4);
  float aside = mod(floor(more / 2.0), 2.0) > 0.5 ? 0.27 : 0.0;
  vE = vec4(what, k, px, more);
  vWhole = whole ? 1.0 : 0.0;
  if (plate) {
    float r = clamp(px * 0.104, mix(3.4, 6.4, smoothstep(17.0, 36.0, px)), 13.0) * mix(0.93, 1.0, vNear.x);
    // (On the line, and where it is so one way only a little to that side; what is so both ways is said once, in the middle. It stands on the bank as it is painted, as all here do.)
    vec4 c = on(mid + way * aside + alongBank(aE.xy, way, 0.5 + aside) + in_ * (both ? 0.0 : mod(floor(more / ${OTHERS}.0), 2.0) > 0.5 ? (r * 1.12 + 1.0) / px : r * 0.40 / px));
    vP = vec2(aOn.x * 2.0 - 1.0, aOn.y) * 1.12;
    vE.z = r;
    c.xy += vP * r / uHalf * c.w;
    c.z -= 0.0010 * c.w;
    gl_Position = c;
    return;
  }
  // (No farther in than there is something to draw.)
  float deep = climbs && mod(more, 2.0) < 0.5 ? max(0.150, 9.0 / px) : ${DEEP};
  vP = vec2(aOn.x - 0.5, mix(whole ? -deep : -${OVER}, deep, aOn.y * 0.5 + 0.5));
  vec4 a = on(mid + way * vP.x + in_ * vP.y + alongBank(aE.xy, way, clamp(aOn.x, 0.0, 1.0)));
  a.z -= 0.0010 * a.w;
  gl_Position = a;
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vE;
flat in vec2 vNear;
flat in float vWhole;
uniform float uSeen, uDpr, uNight, uBare;
out vec4 o;
float box(vec2 p, vec2 h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
// So many of them along so much of the edge: how far it is to the middle of the nearest.
float rows(float x, float along, float each) { return abs(x) < along * 0.5 ? (fract((x + along * 0.5) / each) - 0.5) * each : abs(x) - along * 0.5 + each * 0.5; }
// The picture on a round sign, its half 1, up is up on the screen: how far to its edge.
float picture(int what, vec2 q) {
  if (what == ${SIGN.FALL}) { // a brink, and an arrow down beside it
    vec2 h = vec2(abs(q.x - 0.18), q.y);
    float head = max(dot(h - vec2(0.0, -0.66), normalize(vec2(0.62, -0.50))), q.y + 0.18);
    return min(min(box(q - vec2(-0.36, 0.40), vec2(0.27, 0.10)), box(q - vec2(0.18, 0.18), vec2(0.105, 0.40))), head);
  }
  if (what == ${SIGN.DAMAGE}) { // a burst
    float a = abs(fract(atan(q.x, q.y) / 6.2832 * 7.0 + 0.5) - 0.5) * 2.0;
    return (length(q) - mix(0.70, 0.27, pow(a, 0.75))) * 0.62;
  }
  if (what == ${SIGN.RANDOM}) {
    vec2 c = q - vec2(0.0, 0.24);
    float bow = c.x < 0.0 && c.y < 0.0 ? length(c - vec2(-0.29, 0.0)) : abs(length(c) - 0.29);
    return min(min(bow, seg(q, vec2(0.0, -0.05), vec2(0.0, -0.20))) - 0.115, length(q - vec2(0.0, -0.53)) - 0.135);
  }
  if (what == ${SIGN.GUARD}) { // a shield
    float side = abs(q.x) - 0.44, foot = length(vec2(abs(q.x) + 0.30, q.y - 0.06)) - 0.74;
    float all = max(max(side, q.y - 0.50), q.y < 0.06 ? foot : side);
    return max(all, 0.055 - min(abs(q.x), abs(q.y - 0.12)));
  }
  // a call
  return min(max(box(q - vec2(0.0, 0.18), vec2(0.13, 0.40)), dot(vec2(abs(q.x), q.y + 0.22), normalize(vec2(1.0, -0.13))) - 0.09), length(q - vec2(0.0, -0.50)) - 0.14);
}
void main() {
  int what = int(vE.x + 0.5), more = int(vE.w + 0.5);
  float px = vE.z, one = 1.0 / px;
  vec2 p = vP;
  float dot_ = max(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y))));
  if (what != ${SIGN.NONE} && what != ${SIGN.DEATH} && what != ${SIGN.CLIMB}) {
    // As the rooms' own signs are made (symbols.ts): a painted board, a pale rim, a dark edge that parts it from any ground.
    float d = length(p), w = dot_;
    vec3 disc = what == ${SIGN.FALL} ? vec3(0.70, 0.335, 0.035) : what == ${SIGN.DAMAGE} ? vec3(0.66, 0.130, 0.040) : what == ${SIGN.RANDOM} ? vec3(0.150, 0.265, 0.420) : what == ${SIGN.GUARD} ? vec3(0.235, 0.260, 0.300) : vec3(0.270, 0.195, 0.085);
    vec3 c = disc * (1.0 + 0.22 * p.y);
    c = mix(c, mix(disc, vec3(1.0, 0.92, 0.76), 0.60), smoothstep(0.80 - w, 0.80, d));
    c = mix(c, what == ${SIGN.NOTE} ? vec3(1.0, 0.80, 0.34) : vec3(0.985, 0.945, 0.850), clamp(0.5 - picture(what, p) / dot_, 0.0, 1.0));
    c = mix(c, vec3(0.045, 0.034, 0.028), smoothstep(0.90 - w, 0.90, d));
    float a = clamp(0.5 - (d - 1.04) / dot_, 0.0, 1.0) * vE.y * uSeen;
    if (a < 0.004) discard;
    o = vec4(c * mix(1.0, 0.88, uNight), 1.0) * a;
    return;
  }
  float d = 9.0, rim = max(0.011, 0.9 * one);
  vec3 c = vec3(1.0), edge = vec3(0.075, 0.050, 0.035);
  float full = (more & 2) != 0 ? 0.27 : 0.0;
  vec4 under = vec4(0.0);
  if (what == ${SIGN.CLIMB}) {
    // One small ladder over the edge: its rungs lie along it, its two rails cross it.
    vec2 q = vec2(p.x - full, abs(p.y));
    float small = mix(0.80, 1.0, vNear.x), half_ = max(0.056, mix(2.5, 4.3, smoothstep(18.0, 44.0, px)) * one) * small, long_ = max(0.118, mix(4.6, 7.4, smoothstep(18.0, 44.0, px)) * one) * small, thick = max(0.0095, 0.60 * one), each = long_ * 0.5;
    d = min(max(abs(fract(q.y / each) - 0.5) * each - thick, max(abs(q.x) - half_, q.y - long_)), box(vec2(abs(q.x) - half_, q.y), vec2(thick * 1.15, long_)));
    rim = max(0.0095, 0.80 * one) * mix(1.0, 1.45, vNear.x);
    // (Snow is as pale as new wood: there it is dark.)
    c = mix(vec3(0.42, 0.255, 0.115), mix(mix(vec3(0.800, 0.660, 0.440), vec3(0.930, 0.785, 0.520), vNear.x), vec3(0.690, 0.665, 0.600), uNight), max(uBare, uNight));
    // (Far from the player it is weathered, near the ground's own tone: one finds it when one looks for it, and forty of them are no pattern.)
    c = mix(mix(vec3(0.330, 0.310, 0.330), mix(vec3(0.640, 0.545, 0.400), vec3(0.500, 0.500, 0.480), uNight), max(uBare, uNight)), c, vNear.x);
    edge = mix(mix(vec3(0.540, 0.560, 0.620), vec3(0.170, 0.125, 0.085), max(uBare, uNight)), edge, vNear.x);
    // What is left of the ledge on either side of it, away from it and from the corners: a lit brink in pieces, and short strokes that fall from it to the lower side. (No line, or it would shut.)
    float beside = abs(p.x - full) - half_, ends = smoothstep(0.050, 0.120, beside) * smoothstep(0.44, 0.30, abs(p.x)), show = ends * smoothstep(34.0, 56.0, px) * mix(0.70, 1.0, vNear.x);
    bool high = (more & ${LEDGE.HIGH}) != 0, low = (more & ${LEDGE.LOW}) != 0, both = (more & ${LEDGE.BOTH}) != 0;
    if (show > 0.0 && (low || !high || !both)) {
      float along = p.x + 0.5, y = (high ? -p.y : p.y) - (low || high ? 0.030 * sin(along * 5.0 + vNear.y * 5.0) : 0.0), n = 19.0, i = floor(along * n), h = fract(sin(i * 12.99 + vNear.y * 9.1) * 43758.5), g = fract(h * 23.7);
      float fall_ = clamp(y / (0.045 + 0.080 * h), 0.0, 1.0), x = (fract(along * n) - 0.5 - (g - 0.5) * 0.4) / n - y * (g - 0.5) * 0.45;
      float wedge = clamp(0.5 - (abs(x) - max(mix(0.0095, 0.0145, g), 0.75 * one) * (1.0 - fall_ * fall_)) / dot_, 0.0, 1.0) * step(0.0, y) * step(fall_, 0.999) * step(0.25, g);
      vec3 ink_ = mix(mix(vec3(0.30, 0.36, 0.48), vec3(0.200, 0.135, 0.085), uBare), vec3(0.36, 0.38, 0.41), uNight);
      float broken = smoothstep(-0.10, 0.45, sin(along * 11.0 + vNear.y * 3.0) + 0.6 * sin(along * 27.0 + vNear.y) + 0.35), brink = clamp(0.5 - (abs(y + max(0.014, one)) - max(0.0080, 0.6 * one)) / dot_, 0.0, 1.0) * broken;
      vec3 lit_ = mix(vec3(0.95, 0.89, 0.75), vec3(0.50, 0.53, 0.58), uNight);
      under = (vec4(ink_, 1.0) * wedge * 0.80 + vec4(lit_, 1.0) * brink * 0.55 * (1.0 - wedge * 0.80)) * show;
    }
  } else if (what == ${SIGN.DEATH}) {
    // Teeth, their points out of the room; far out a stroke.
    float high = max(0.150, 4.2 * one), n = max(2.0, floor(0.94 / max(0.23, 8.0 * one) + 0.5)), w = 0.47 / n * 0.94, x = abs(rows(p.x, 0.94, 0.94 / n));
    float tooth = max(p.y - high, (x * high - p.y * w) / length(vec2(w, high)));
    d = mix(box(vec2(p.x, p.y), vec2(0.47, max(0.05, 2.6 * one))), tooth, step(26.0, px));
    c = vec3(0.86, 0.03, 0.09), edge = vec3(1.0, 0.90, 0.84);
  }
  float fill = clamp(0.5 - d / dot_, 0.0, 1.0), all = clamp(0.5 - (d - rim) / dot_, 0.0, 1.0) * 0.92;
  // (Each room's half ends at the edge.)
  float here = vWhole > 0.5 ? 1.0 : clamp(1.0 + p.y / dot_, 0.0, 1.0);
  c *= mix(1.0, 0.84, uNight);
  // (By night those far from the lamp stand back.)
  float k = max(fill, all) * here * (what == ${SIGN.CLIMB} ? 1.0 - 0.30 * uNight * (1.0 - vNear.x) : 1.0);
  vec4 a = vec4(mix(edge, c, fill) * k, k);
  a += under * here * (1.0 - a.a);
  // (Near the player it lies in a soft shade of its own: pale wood is seen on pale earth, too.)
  if (what == ${SIGN.CLIMB}) { float shade = exp(-max(d - rim, 0.0) * 34.0) * 0.42 * vNear.x * max(uBare, uNight) * here * (1.0 - a.a); a += vec4(vec3(0.045, 0.030, 0.020) * shade, shade); }
  if ((more & 1) == 1) {
    // The water runs out there: two quiet bends.
    vec2 q = vec2(abs(p.x - full), p.y - 0.125);
    float s = max(0.011, 0.75 * one), bend = min(abs(q.y - q.x * 0.55), abs(q.y - 0.065 - q.x * 0.55)) * 0.876;
    float e = max(bend, q.x - 0.105) - s, w = clamp(0.5 - e / dot_, 0.0, 1.0), u = clamp(0.5 - (e - 0.8 * one) / dot_, 0.0, 1.0) * 0.40, m = max(w * 0.80, u);
    a += vec4(mix(vec3(0.02, 0.07, 0.12), vec3(0.86, 0.95, 0.97), w) * m, m) * (1.0 - a.a);
  }
  a *= vE.y * uSeen;
  if (a.a < 0.004) discard;
  o = a;
}`;

/** The program, and what it is drawn on. */
export const signProgram = (gl: GL, common: string): Program => new Program(gl, 'ink, signs', VS(common), FS);
export function signSheet(gl: GL): Mesh {
  const [n, m] = [6, 2], data: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) data.push(i / n, j - 1);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; index.push(a, a + 1, a + m + 2, a, a + m + 2, a + m + 1); }
  return new Mesh(gl, [[0, 2]], Float32Array.from(data), Uint16Array.from(index), [[1, 4], [2, 4], [3, 2]]);
}
