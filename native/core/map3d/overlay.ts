// What stands on the map in 3D whatever its style: the characters' tokens, the
// way that is coming, the marks, the names and the compass. `ground` draws
// what lies on the ground, in the style's own picture, so that the land hides
// it (a shadow of it is seen through); `top` what always is in front.

import { FORM, HAS, TAKES, formOf, goalsOf, ownWay } from './own-ways';
import { besideGates } from './gates';
import type { TokenFace } from '../../../src/map/protocol';
import { FAN_SHOWN, type RoomToken, type TokenQuad, arcWidth, layoutRoom } from '../../../src/map/render/token-layout';
import { TOKEN_FS } from '../../../src/map/render/shaders';
import { TOKEN_STRIDE, type TokenImageSource, TokenTextures } from '../../../src/map/render/tokens';
import type { Scene } from '../../../src/map/scene';
import { ringRgb } from '../../../src/looks/ring';
import { vitalTone } from '../../../src/gmcp/vital-tone';
import { FLAGS, badgesOf } from '../../../src/map/signs';
import type { Camera } from './camera';
import { compassBox } from './compass';
import { type GL, Floats, Mesh, Program } from './gl';
import { Guide3d } from './guide';
import { type Drawing, Labels, type Tag, Taken, harmOf } from './labels';
import type { Slow } from './slow';
import type { Look, Style } from './style';
import type { Under } from '../../../src/map/room-info';
import { RoomLight } from './room-light';
import { StairSigns } from './stair-signs';
import { DOWN_AT, UP_AT } from './stairs';
import { Crowd, type Place, type Someone, type Walker } from './crowd';
import { Lamp } from './stride';
import { NoRide, RIDER_PAINT } from './no-ride';
import { type SignsMore, Symbols } from './symbols';
import { type World, SIDE, heightAt, roomOn } from './world';
import { DIR_COUNT, EXIT_FLAG, INFOMARK_SCALE, INFOMARK_TYPE, type MapData } from '../../../src/map/model';
import { AWAY } from '../../../src/map/view';

/** A token is as on a room of this many CSS px at least, so that one always finds oneself. */
const TOKEN_ROOM_MIN = 46;
const TOKEN_ROOM_MAX = 92;
/** The room a token is made for (CSS px) where a room is so large. */
export const tokenRoom = (px: number): number => Math.min(TOKEN_ROOM_MAX, Math.max(TOKEN_ROOM_MIN, px * 0.86));
const DEADLY: Rgb = [1, 0.2, 0.14];
const FALLS: Rgb = [1, 0.56, 0.1];
const DEATH = FLAGS.indexOf('deathtrap');
/** Numbers a sign has. */
const SIGN = 10;
/** What the map says of a way out: it leads to a death trap (src/map/signs.ts, as the skull does), or it falls. `hides`: nothing is told of that room. */
export function warningOf(map: MapData, room: number, d: number, hides?: (room: number) => boolean): 'death' | 'fall' | null {
  const k = room * DIR_COUNT + d;
  for (let i = map.outStart[k]!; i < map.outStart[k + 1]!; i++) {
    const to = map.outTo[i]!;
    if (!hides?.(to) && badgesOf(map.mobFlags[to]!, map.loadFlags[to]!).includes(DEATH)) return 'death';
  }
  return map.exitFlags[k]! & EXIT_FLAG.FALL ? 'fall' : null;
}
/** A goal's ring. */
const GOAL = [1, 0.90, 0.66] as const;
/** A line that the map has from a note to what it is about; `to`: the room at its end (-1: none); `harm`: the note speaks of harm. */
export interface Pointer { x: number; y: number; u: number; v: number; z: number; to: number; harm: boolean }
/** Is one told that leads there? Of a room that nobody has seen nothing is, nor that there is one. */
export const pointed = (to: number, hides?: (room: number) => boolean): boolean => !hides || (to >= 0 && !hides(to));
export function pointersOf(o: World): Pointer[] {
  const im = o.map.infomarks, out: Pointer[] = [], at = (l: Int32Array, i: number): number => l[i]! / INFOMARK_SCALE;
  const harms = Array.from({ length: im.count }, (_, i) => i).filter((i) => im.type[i] === INFOMARK_TYPE.TEXT && harmOf(im.text[i]!));
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] !== INFOMARK_TYPE.ARROW) continue;
    let [x, y, u, v] = [at(im.x1, i), at(im.y1, i), at(im.x2, i), at(im.y2, i)];
    const z = im.z1[i]!, l = Math.hypot(u - x, v - y) || 1;
    // (Some stop just short of the room.)
    const ends = (p: number, q: number, a: number, b: number): number => [0, 0.4, 0.5].map((k) => roomOn(o, Math.floor(p + (a / l) * k), Math.floor(q + (b / l) * k), z)).find((r) => r >= 0) ?? -1;
    // (Some are drawn from the room to the note: the tip is always at the room.)
    const on = (p: number, q: number): boolean => roomOn(o, Math.floor(p), Math.floor(q), z) >= 0, [tail, tip] = [on(x, y), on(u, v)];
    if ((tail && !tip) || (!tip && ends(u, v, u - x, v - y) < 0 && ends(x, y, x - u, y - v) >= 0)) [x, y, u, v] = [u, v, x, y];
    const to = ends(u, v, u - x, v - y);
    // (Its beginning is by its note's first letter, or under one of the others.)
    out.push({ x, y, u, v, z, to, harm: harms.some((k) => im.z1[k] === z && Math.abs(at(im.y1, k) - y) < 1.2 && x - at(im.x1, k) > -1.2 && x - at(im.x1, k) < 0.25 * im.text[k]!.length + 1) });
  }
  return out;
}
/** So long a goal's name may be, letters. */
const GOAL_NAME = 30;
const toName = (name: string): string => `to ${name.length > GOAL_NAME ? `${name.slice(0, GOAL_NAME - 1)}…` : name}`;
/** Farther off than this (rooms) a goal is named though it is in the picture; within so many rooms of the player the ends of ways are named, and so many of them at most. */
const NAMED_FROM = 3;
const ENDS_NEAR = 1;
const NAMES_NEAR = 2;
/** How much of the land's names and signs is seen from under it or over it. */
const QUIET = 0.45;
/** The way over the picture to what lies so far from its middle (unit; down is +y). */
export function toward(cam: Camera, dx: number, dy: number): [number, number] {
  const [a, b] = [cam.project(cam.x, cam.y, cam.z), cam.project(cam.x + dx * 0.4, cam.y + dy * 0.4, cam.z)];
  if (!a || !b) return [0, 0];
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return [(b.x - a.x) / l, (b.y - a.y) / l];
}
type Seen = { x: number; y: number; d: number } | null;
/** Tokens on rooms beside each other make way when a room is smaller than they are: a little, and never the player's (`still`). */
export function apart(all: { p: Seen; still: boolean }[], size: (d: number) => number): Seen[] {
  const out = all.map(({ p }) => p && { ...p });
  for (let turn = 0; turn < 4; turn++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = [out[i], out[j]];
        if (!a || !b) continue;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const l = Math.hypot(dx, dy);
        const more = (size(a.d) + size(b.d)) * 0.4 - l;
        if (more <= 0 || l < 1) continue;
        const [u, v] = [(dx / l) * more, (dy / l) * more];
        const k = all[i]!.still ? 0 : all[j]!.still ? 1 : 0.5;
        [a.x, a.y, b.x, b.y] = [a.x - u * k, a.y - v * k, b.x + u * (1 - k), b.y + v * (1 - k)];
      }
    }
  }
  // (Not further than it is still by its room.)
  return out.map((q, i) => {
    const p = all[i]!.p;
    if (!q || !p) return null;
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const k = Math.min(1, (size(p.d) * 0.7) / (Math.hypot(dx, dy) || 1));
    return { d: p.d, x: p.x + dx * k, y: p.y + dy * k };
  });
}

const NOBODY: RoomToken = { face: null, ring: 0, hp: -1, arc: 0 };
/** The fan of `n` in a room of `s` CSS px, back to front: the disc of those not shown, the small ones from the last, the large one. */
function fan(n: number, s: number, arc: boolean): TokenQuad[] {
  const out: TokenQuad[] = [];
  layoutRoom(out, new Array<RoomToken>(n).fill(NOBODY), 0, 0, 0, s, arc);
  return out;
}
/** `token` in that place of it; who is not shown lies under the disc. */
function placeIn([i, n]: Place, token: RoomToken, s: number, arc: boolean): TokenQuad {
  const all = fan(n, s, arc);
  const at = i > FAN_SHOWN ? all[0]! : all[all.length - 1 - i]!;
  return { ...at, face: token.face, ring: token.ring, hp: arc ? token.hp : -1, arc: token.arc };
}

type Rgb = readonly [number, number, number];
const rgb = (c: number): Rgb => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

/** Ribbons on the ground: so wide in rooms, and never thinner than so many CSS px. */
export class Ribbons {
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly v = new Floats();
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'ribbons', /* glsl */ `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aOn;
layout(location = 2) in vec4 aSide; // which side (-1, 1), width, least width in px, how far along
layout(location = 3) in vec4 aColor;
uniform mat4 uView;
uniform vec2 uPx;
out vec4 vColor;
out vec3 vAlong;
void main() {
  vec4 a = uView * vec4(aAt, 1.0), b = uView * vec4(aAt + aOn * 0.05, 1.0);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uPx;
  float l = length(d);
  d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
  vec4 w = uView * vec4(aAt + vec3(-aOn.y, aOn.x, 0.0) * aSide.y * 0.5, 1.0);
  float px = max(abs(dot((w.xy / w.w - a.xy / a.w) * uPx, vec2(-d.y, d.x))), aSide.z * 0.5) + 0.7;
  a.xy += vec2(-d.y, d.x) * aSide.x * px / uPx * a.w;
  // A little nearer than the ground it lies on.
  a.z -= 0.0006 * a.w;
  gl_Position = a;
  vColor = aColor;
  vAlong = vec3(aSide.x * px, px, aSide.w);
}`, /* glsl */ `#version 300 es
precision highp float;
in vec4 vColor;
in vec3 vAlong;
uniform float uSeen, uTime, uDots, uWide;
out vec4 o;
void main() {
  float a = vColor.a * clamp(vAlong.y - abs(vAlong.x), 0.0, 1.0) * uSeen;
  if (vAlong.z < -1.5) { // dots of ink, as far apart whatever the scale
    vec2 d = vec2((fract(-vAlong.z / uDots) - 0.5) * uDots * vAlong.y / max(1e-4, uWide), vAlong.x);
    a = vColor.a * uSeen * clamp((vAlong.y - length(d * vec2(0.62, 1.0))) * 1.2, 0.0, 1.0);
  }
  if (vAlong.z >= 0.0) a *= 0.72 + 0.28 * smoothstep(-0.2, 0.6, sin((vAlong.z - uTime * 0.9) * 6.2832));
  o = vec4(vColor.rgb * a, a);
}`);
    this.mesh = new Mesh(gl, [[0, 3], [1, 3], [2, 4], [3, 4]], new Float32Array(0));
  }
  clear(): void {
    this.v.clear();
  }
  get empty(): boolean {
    return this.v.n === 0;
  }
  /** A line through points (x, y, z …). `flow`: a light runs along it; or it is dotted. `closed`: back to the first. */
  line(pts: readonly number[], c: Rgb, a: number, width: number, least: number, flow: boolean | 'dots' = false, closed = false): void {
    const n = pts.length / 3;
    if (n < 2) return;
    const at = (i: number): [number, number, number] => {
      const k = closed ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i));
      return [pts[k * 3]!, pts[k * 3 + 1]!, pts[k * 3 + 2]!];
    };
    let along = 0;
    let was: number[][] | null = null;
    for (let i = 0; i < (closed ? n + 1 : n); i++) {
      const [p, q, r] = [at(i - 1), at(i), at(i + 1)];
      let d = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
      d = d.map((v) => v / l);
      if (i > 0) along += Math.hypot(q[0] - p[0], q[1] - p[1]);
      const make = (s: number): number[] => [...q, d[0]!, d[1]!, d[2]!, s, width, least, flow === 'dots' ? -2 - along : flow ? along : -1, ...c, a];
      const now = [make(-1), make(1)];
      if (was) for (const v of [was[0]!, was[1]!, now[1]!, was[0]!, now[1]!, now[0]!]) this.v.push(...v);
      was = now;
    }
  }
  /** `seen`: how strong; premultiplied blending is set here. */
  draw(cam: Camera, seen: number, time: number): void {
    if (!this.v.n) return;
    const { gl } = this;
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().mat4('uView', cam.matrix).set('uPx', cam.w / 2, cam.h / 2).set('uSeen', seen).set('uTime', time);
    const wide = Math.max(0.065, 1.7 / cam.scale);
    this.prog.set('uDots', wide * 5.4).set('uWide', wide);
    this.mesh.put(this.v.data).draw();
  }
  dispose(): void {
    this.prog.dispose();
    this.mesh.dispose();
  }
}

export class Overlay {
  private readonly ribbons: Ribbons;
  private readonly labels: Labels;
  get late(): boolean {
    return this.labels.late;
  }
  private readonly guide: Guide3d;
  private readonly tokens: TokenTextures;
  private readonly token: Program;
  private readonly tokenMesh: Mesh;
  private readonly sign: Program;
  private readonly signs: Mesh;
  private readonly signV = new Floats();
  private tokenSrc: TokenImageSource | null = null;
  private world: World | null = null;
  private readonly crowd = new Crowd();
  private readonly lamp = new Lamp();
  readonly counts = { tokens: 0, plus: 0, arcs: 0, hp: 0 };
  /** Where one's own icon is: it hops from room to room. */
  icon: [number, number, number] | null = null;
  /** What the land has of one (the lantern's light, the grass that bows): it is with the icon almost at once (stride.ts, Lamp), while the view glides after. */
  you: [number, number, number] | null = null;

  readonly symbols: Symbols;
  private readonly shine: RoomLight;
  private readonly stairs: StairSigns;
  private readonly noRide: NoRide;
  /** `telling`: over the landscape, whose ground itself tells where one can go: what each way out takes, where no mount goes and where the stairs are is told in every room. */
  constructor(private readonly gl: GL, drawing: Drawing, changed: () => void, private readonly telling = false) {
    this.ribbons = new Ribbons(gl);
    this.labels = new Labels(gl, drawing);
    this.guide = new Guide3d(gl, drawing);
    this.tokens = new TokenTextures(gl);
    this.token = new Program(gl, 'tokens', /* glsl */ `#version 300 es
layout(location = 0) in vec4 aA; // place in CSS px, -, the picture's radius
layout(location = 1) in vec4 aB;
layout(location = 2) in vec3 aRing;
layout(location = 3) in vec3 aArc;
layout(location = 4) in vec2 aCrop;
layout(location = 5) in vec2 aCorner;
uniform vec2 uSize;
uniform float uDpr;
out vec2 vPx;
flat out vec4 vB;
flat out vec3 vRing;
flat out vec3 vArc;
flat out vec3 vCrop;
void main() {
  float reach = (aA.w + 4.0 + aB.w) * uDpr + 1.0;
  vPx = aCorner * reach;
  vB = aB; vRing = aRing; vArc = aArc;
  vCrop = vec3(aCrop, aA.w * uDpr);
  vec2 p = aA.xy + vec2(vPx.x, -vPx.y) / uDpr;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`, TOKEN_FS);
    const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
    this.tokenMesh = new Mesh(gl, [[5, 2]], quad, null, [[0, 4], [1, 4], [2, 3], [3, 3], [4, 2]]);
    // Signs of a few forms, each a square with a distance to its edge.
    this.sign = new Program(gl, 'signs', /* glsl */ `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aAt;    // x, y (CSS px), half its side, form
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec2 aTurn;  // angle, squeeze
uniform vec2 uSize;
out vec2 vP;
flat out vec4 vColor;
flat out vec4 vForm;
void main() {
  vP = aCorner * aAt.z;
  vColor = aColor;
  vForm = vec4(aAt.w, aAt.z, aTurn);
  vec2 p = aAt.xy + vec2(vP.x, -vP.y);
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vColor;
flat in vec4 vForm;
uniform float uDpr;
out vec4 o;
float cover(float d) { return clamp(0.5 - d * uDpr, 0.0, 1.0); }
float tri(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
void main() {
  float r = vForm.y, c = cos(vForm.z), s = sin(vForm.z);
  vec2 p = vec2(c * vP.x + s * vP.y, -s * vP.x + c * vP.y);
  vec4 k = vec4(0.0);
  if (vForm.x < 0.5) { // a soft round shadow
    float a = vColor.a * smoothstep(1.0, 0.2, length(vP / vec2(1.0, max(0.2, vForm.w))) / r);
    k = vec4(vColor.rgb * a, a);
  } else if (vForm.x < 1.5) { // an arrow to what is outside the picture, to the right when not turned
    float d = tri(p, vec2(r * 0.8, 0.0), vec2(-r * 0.5, r * 0.62), vec2(-r * 0.5, -r * 0.62));
    float rim = cover(d - 1.6) * 0.75, a = cover(d) * vColor.a;
    k = vec4(vColor.rgb * a, a) + vec4(vec3(0.03), 1.0) * rim * (1.0 - a);
  } else if (vForm.x < 2.5) { // a dot with a dark rim
    float d = length(vP) - r * 0.6, a = cover(d) * vColor.a, rim = cover(d - 1.5) * 0.7 * vColor.a;
    k = vec4(vColor.rgb * a, a) + vec4(vec3(0.03) * rim, rim) * (1.0 - a);
  } else if (vForm.x > 9.5) { // the landscape's: an arrow with what more it has to say (own-ways.ts HAS)
    int has = int(vForm.x + 0.5) - ${FORM.MORE};
    float t = tri(p, vec2(r * 0.86, 0.0), vec2(-r * 0.22, r * 0.62), vec2(-r * 0.22, -r * 0.62)), d = t;
    if ((has & ${HAS.BAR}) != 0) { vec2 q = abs(p + vec2(r * 0.60, 0.0)) - vec2(r * 0.115, r * 0.66); d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)); }
    if ((has & ${HAS.RING}) != 0) d = min(d, abs(length(p + vec2(r * ((has & ${HAS.BAR}) != 0 ? 0.42 : 0.62), 0.0)) - r * 0.20) - r * 0.085);
    float cut = (has & ${HAS.RUNGS}) != 0 ? cover(min(abs(p.x - r * 0.02), abs(p.x - r * 0.32)) - r * 0.062) * step(-r * 0.3, p.x) : 0.0;
    if ((has & ${HAS.HOLLOW}) != 0) cut = max(cut, cover(t + max(1.5, r * 0.20)));
    float rim = cover(d - 1.7) * 0.85, a = cover(d) * vColor.a * (1.0 - cut);
    k = vec4(vColor.rgb * a, a) + vec4(vec3(0.03), 1.0) * rim * (1.0 - a);
  } else if (vForm.x > 4.5) { // an arrow with a bar before it, or cut in two
    float d = tri(p, vec2(r * 0.42, 0.0), vec2(-r * 0.62, r * 0.6), vec2(-r * 0.62, -r * 0.6));
    if (vForm.x < 5.5) {
      vec2 q = abs(p - vec2(r * 0.64, 0.0)) - vec2(r * 0.13, r * 0.72);
      d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
    } else d = max(tri(p, vec2(r * 0.8, 0.0), vec2(-r * 0.6, r * 0.66), vec2(-r * 0.6, -r * 0.66)), r * 0.13 - abs(p.x + r * 0.08));
    float rim = cover(d - 1.6) * 0.8, a = cover(d) * vColor.a;
    k = vec4(vColor.rgb * a, a) + vec4(vec3(0.03), 1.0) * rim * (1.0 - a);
  } else if (vForm.x > 3.5) { // a seal of wax, pressed by hand
    float a = atan(vP.y, vP.x), l = length(vP);
    float d = l - r * (0.845 + 0.035 * sin(a * 3.0 + 1.0) + 0.03 * sin(a * 5.0 + 2.4) + 0.014 * sin(a * 11.0)), in1 = cover(d);
    float rim = smoothstep(-r * 0.2, -r * 0.02, d) * (1.0 - smoothstep(-r * 0.06, 0.0, d)), press = smoothstep(0.0, r * 0.05, abs(l - r * 0.7));
    vec2 nd = vP / max(l, 1e-3);
    float shine = dot(nd, vec2(-0.6, 0.8));
    vec3 wax = vColor.rgb * (0.8 + 0.5 * rim * shine + 0.12 * shine) * mix(0.62, 1.0, press) + vec3(0.32, 0.16, 0.12) * pow(max(0.0, shine), 6.0) * rim;
    float drop = (1.0 - smoothstep(-1.0, r * 0.14, d + dot(nd, vec2(-0.5, 0.7)) * r * 0.05)) * 0.45;
    k = vec4(wax * in1, in1) + vec4(0.0, 0.0, 0.0, drop) * (1.0 - in1);
  } else { // the compass
    float d = length(vP) - r * 0.92, a = cover(d) * 0.72, ring = cover(abs(d + 0.8) - 0.6);
    k = vec4(vec3(0.055, 0.05, 0.045) * a, a);
    k = vec4(vec3(0.72, 0.58, 0.36) * ring, ring) * 0.8 + k * (1.0 - ring * 0.8);
    p = vec2(vP.x, vP.y / max(0.35, vForm.w));
    p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
    float n = cover(tri(p, vec2(0.0, r * 0.72), vec2(r * 0.2, 0.0), vec2(-r * 0.2, 0.0)));
    float z = cover(tri(p, vec2(0.0, -r * 0.72), vec2(r * 0.2, 0.0), vec2(-r * 0.2, 0.0)));
    k = vec4(0.95, 0.63, 0.25, 1.0) * n + k * (1.0 - n);
    k = (vec4(0.55, 0.53, 0.5, 1.0) * z + k * (1.0 - z)) * vColor.a;
  }
  o = k;
}`);
    this.shine = new RoomLight(gl);
    this.symbols = new Symbols(gl, changed);
    this.stairs = new StairSigns(gl, this.telling);
    this.noRide = new NoRide(gl, this.telling);
    this.signs = new Mesh(gl, [[0, 2]], quad, null, [[1, 4], [2, 4], [3, 2]]);
  }

  private ownOf: Style['heightOf'];
  private rise: Style['rise'];
  private covers: NonNullable<Style['covers']> = () => true;
  private look: Look = {};
  /** What the pane writes over the map lies there, CSS px. */
  under(title: Labels['under'], button: Labels['covered']): void {
    [this.labels.under, this.labels.covered] = [title, button];
  }
  /** `style`: its own ground, where all layers lie in one plane, or a room's own; and how it wants the marks and names. */
  *setWorld(o: World, style: Pick<Style, 'height' | 'heightOf' | 'rise' | 'look' | 'covers'> = {}): Slow {
    const { height, heightOf, look = {} } = style;
    this.ownOf = heightOf;
    this.rise = style.rise;
    yield* this.symbols.setWorld(o);
    yield* this.noRide.setWorld(o);
    this.noRide.inks = look.rider ?? [RIDER_PAINT, RIDER_PAINT];
    this.world = o;
    this.on = height ?? ((x, y) => heightAt(o, x, y));
    this.guide.setWorld(o, (x, y, z) => this.over(x, y, z));
    this.points = this.telling ? pointersOf(o) : [];
    this.look = look;
    this.symbols.shown = !look.signs;
    this.symbols.ownFrom = look.own ?? null;
    this.stairs.shown = look.stairs !== true;
    this.stairs.until = typeof look.stairs === 'number' ? look.stairs : 0;
    this.covers = style.covers ?? (() => true);
    yield* this.labels.setWorld(o, heightOf ? (x, y, floor) => heightOf(roomOn(o, x, y, floor), x, y) : height, look);
    this.crowd.clear();
    this.lamp.out();
    this.you = this.icon = null;
  }
  setTokenSource(src: TokenImageSource | null): void {
    this.tokenSrc = src;
  }

  /** `Style.lift` of this frame. */
  private lift = 1;
  private on: (x: number, y: number) => number = () => 0;
  /** Style.look `plane`. */
  get plane(): boolean {
    return !!this.look.plane;
  }
  private height(room: number, x: number, y: number): number {
    return this.ownOf ? this.ownOf(room, x, y) : this.lift * (this.on(x, y) + (this.rise?.(room, x, y) ?? 0));
  }
  /** The same by layer, in between for a way from one to another. */
  private over(x: number, y: number, z: number): number {
    return this.ownOf ? this.ownOf(roomOn(this.world!, x, y, Math.round(z)), x, y) : this.on(x, y) + (this.rise && z === 0 ? this.rise(roomOn(this.world!, x, y, 0), x, y) : 0);
  }
  private valid(r: number | null): r is number {
    return r !== null && !!this.world && r >= 0 && r < this.world.map.roomCount && this.world.map.z[r] !== AWAY;
  }

  /** Who is on the map, in the order they have in a room: the player first. */
  private who(scene: Scene): Someone[] {
    const out: Someone[] = [];
    if (this.valid(scene.room)) out.push({ id: null, room: scene.room });
    for (const m of scene.members) if (this.valid(m.room)) out.push({ id: m.id, room: m.room });
    return out;
  }
  /** The characters walk on; true while one does. Before the frame's drawing. */
  walk(scene: Scene, dt: number, lift: number, still = false): boolean {
    this.lift = lift;
    if (!this.world) return false;
    const { map } = this.world;
    const middle = (r: number): [number, number] => [map.x[r]! + 0.5, map.y[r]! + 0.5];
    let on = this.crowd.step(this.who(scene), middle, dt, still);
    const own = this.crowd.all.get(null)?.stride;
    if (own && this.valid(scene.room)) {
      const { room } = scene;
      const [x, y] = middle(room);
      on = this.lamp.step(x, y, dt, still) || on;
      this.you = [this.lamp.x, this.lamp.y, this.height(room, this.lamp.x, this.lamp.y)];
      this.icon = [own.x, own.y, this.height(room, own.x, own.y)];
    } else this.you = this.icon = null, this.lamp.out();
    return on;
  }

  /** Where the characters stand (one of each room), for a style that puts something under them. */
  feet(cam: Camera, scene: Scene): { x: number; y: number; z: number; size: number; color: number }[] {
    const out: { x: number; y: number; z: number; size: number; color: number }[] = [];
    const rooms = new Set<number>();
    const add = (id: number | null, room: number, color: number): void => {
      const w = this.crowd.all.get(id)?.stride;
      if (!w || rooms.has(room)) return;
      rooms.add(room);
      const z = this.height(room, w.x, w.y);
      const p = cam.project(w.x, w.y, z);
      if (p) out.push({ x: w.x, y: w.y, z, size: tokenRoom(cam.scaleAt(p.d)), color });
    };
    if (this.valid(scene.room)) add(null, scene.room, scene.color);
    for (const m of scene.members) if (this.valid(m.room)) add(m.id, m.room, m.color);
    return out;
  }

  /** The rooms that have not been seen (fog of war), of which nothing is told; null: all have. Before the frame's drawing. */
  hides: ((room: number) => boolean) | undefined;
  /** The rooms whose ways are told whole: the player's own, and the one that is pointed at. */
  private asked(scene: Scene): number[] {
    const { hover } = this.symbols;
    return [...new Set([scene.room, hover])].filter((r): r is number => this.valid(r) && !(r === scene.room && this.absent) && !this.hides?.(r));
  }
  /** The map's own pointers, from a note to the room it is about: a fine line with a tip there. That of what harms is seen from as far off as its words. */
  private pointers(cam: Camera, layer: number): void {
    const b = cam.bounds();
    for (const { x, y, u, v, z, harm, to } of this.points) {
      if (z !== layer || cam.scale < (harm ? 12 : 26) || Math.max(x, u) < b.minX || Math.min(x, u) > b.maxX || Math.max(y, v) < b.minY || Math.min(y, v) > b.maxY) continue;
      if (!pointed(to, this.hides)) continue;
      const [l, h] = [Math.hypot(u - x, v - y) || 1, (p: number, q: number): number => this.over(p, q, z) + 0.03], [e, f] = [(u - x) / l, (v - y) / l], tip = Math.max(0.14, 6 / cam.scale);
      const c: Rgb = harm ? [1, 0.52, 0.42] : [0.96, 0.91, 0.80], n = Math.min(40, Math.ceil(l * 2)), line: number[] = [];
      for (let i = 0; i <= n; i++) { const [p, q] = [x + ((u - x) * i) / n, y + ((v - y) * i) / n]; line.push(p, q, h(p, q)); }
      const head = [-1, 0, 1].flatMap((s) => { const [p, q] = s ? [u - e * tip - s * f * tip * 0.6, v - f * tip + s * e * tip * 0.6] : [u, v]; return [p, q, h(p, q)]; });
      for (const pts of [line, head]) {
        this.ribbons.line(pts, [0.07, 0.045, 0.03], 0.5, 0.05, 3.4);
        this.ribbons.line(pts, c, harm ? 0.95 : 0.8, 0.018, 1.3);
      }
    }
  }
  private points: readonly Pointer[] = [];
  /** The ways near the player that lead far off, the nearest first, each name once: which room, which side, to where. Not one that goes to a room of its own name (a wood that turns one round: its drop points there). */
  private ends(room: number): readonly { r: number; d: number; to: number }[] {
    const o = this.world!, { map } = o;
    // (In the fog of war it is asked anew each time: what has been seen changes.)
    if (!this.hides && this.near?.room === room && this.near.of === o) return this.near.ends;
    const out: { r: number; d: number; to: number; far: number }[] = [];
    for (let j = -ENDS_NEAR; j <= ENDS_NEAR; j++) for (let i = -ENDS_NEAR; i <= ENDS_NEAR; i++) {
      const r = roomOn(o, map.x[room]! + i, map.y[room]! + j, map.z[room]!), far = Math.hypot(i, j);
      if (r < 0 || r === room || far > ENDS_NEAR + 0.3 || this.hides?.(r)) continue;
      for (const { d, to } of goalsOf(map, r, this.hides)) if (d < 4 && map.names[to] !== map.names[r] && Math.hypot(map.x[to]! - map.x[r]!, map.y[to]! - map.y[r]!) > NAMED_FROM) out.push({ r, d, to, far });
    }
    const ends = out.sort((a, b) => a.far - b.far);
    this.near = this.hides ? null : { room, of: o, ends };
    return ends;
  }
  private near: { room: number; of: World; ends: readonly { r: number; d: number; to: number }[] } | null = null;
  /** The way, the marks and where one stands, on the ground; the depth of the land must be there. True: something moves. */
  ground(cam: Camera, scene: Scene, time: number, others: (r: Ribbons, height: (room: number, x: number, y: number) => number) => void = () => {}, lit: { room: number; night: number } | null = null, layer = 0): boolean {
    const o = this.world;
    if (!o) return false;
    if (lit && this.valid(lit.room)) this.shine.draw(cam, o, lit.room, (x, y) => this.height(lit.room, x, y), this.look.lit ?? 'glass', lit.night);
    const { gl, ribbons } = this;
    const { map } = o;
    ribbons.clear();
    const LIFT = 0.03;
    for (const m of scene.marks ?? []) {
      if (m.alpha <= 0.01) continue;
      for (const r of m.rooms) if (this.valid(r)) this.square(r, rgb(m.color), m.alpha, LIFT);
    }
    // Where the ways lead that go elsewhere, of the player's own room and of the one that is pointed at: their goals are lit.
    if (this.telling) for (const r of this.asked(scene)) for (const { to } of goalsOf(map, r, this.hides)) {
      if (map.z[to] !== map.z[r]) continue;
      const ring: number[] = [], [x, y] = [map.x[to]! + 0.5, map.y[to]! + 0.5];
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI, [u, v] = [x + 0.36 * Math.cos(a), y + 0.36 * Math.sin(a)]; ring.push(u, v, this.height(to, u, v) + LIFT); }
      ribbons.line(ring, GOAL, 0.13, 0.32, 0, false, true);
      ribbons.line(ring, [0.08, 0.05, 0.03], 0.45, 0.05, 3.6, false, true);
      ribbons.line(ring, GOAL, 0.95, 0.024, 1.5, false, true);
    }
    if (this.telling) this.pointers(cam, layer);
    others(ribbons, (room, x, y) => this.height(room, x, y) + LIFT);
    if (this.valid(scene.room) && this.icon && !this.absent) {
      const c = rgb(scene.color);
      const [x, y] = this.icon;
      // (Round the room at once, in the first picture; the icon is in it a moment later.)
      const [rx, ry] = [map.x[scene.room]! + 0.5, map.y[scene.room]! + 0.5];
      const ring: number[] = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * 2 * Math.PI;
        const [u, v] = [rx + 0.4 * Math.cos(a), ry + 0.4 * Math.sin(a)];
        ring.push(u, v, this.height(scene.room, u, v) + LIFT);
      }
      // (In the landscape the room itself glows a little within a finer ring.)
      if (this.telling) ribbons.line(ring, this.look.ring ?? c, scene.located ? 0.10 : 0.05, 0.36, 0, false, true);
      ribbons.line(ring, this.look.ring ?? c, (scene.located ? 0.9 : 0.4) * (this.telling ? 0.86 : 1), this.telling ? 0.038 : 0.05, this.telling ? 1.6 : 1.8, false, true);
      if (scene.path.length) {
        const pts: number[] = [x, y, this.icon[2] + LIFT];
        let from = [x, y, map.z[scene.room]!];
        for (const r of scene.path) {
          if (!this.valid(r)) continue;
          const to = [map.x[r]! + 0.5, map.y[r]! + 0.5, map.z[r]!];
          const far = Math.hypot(to[0]! - from[0]!, to[1]! - from[1]!);
          const n = Math.min(60, Math.max(1, Math.ceil(far * 4)));
          for (let i = 1; i <= n; i++) {
            const [u, v] = [from[0]! + ((to[0]! - from[0]!) * i) / n, from[1]! + ((to[1]! - from[1]!) * i) / n];
            pts.push(u, v, (this.ownOf ? this.ownOf(r, u, v) : this.lift * this.on(u, v)) + LIFT);
          }
          from = to;
        }
        if (this.look.path) ribbons.line(pts, this.look.path, 0.95, 0.13, 3.4, 'dots');
        else ribbons.line(pts, c, 0.95, 0.12, 3, true);
      }
    }
    const guide = this.guide.ready(cam, scene);
    if (ribbons.empty && !guide) return false;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    // Behind a hill: faint. In sight: whole.
    gl.depthFunc(gl.GREATER);
    if (guide) this.guide.ground(cam, scene, 0.4);
    ribbons.draw(cam, 0.5, time);
    gl.depthFunc(gl.LEQUAL);
    if (guide) this.guide.ground(cam, scene, 1);
    ribbons.draw(cam, 1, time);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    return scene.path.length > 0;
  }
  /**
   * The ways out of the room one stands in, as arrows round the token, where
   * nothing hides them: gold, a door brown, a hidden one violet; up and down
   * blue, between them, on the side where the stairs are (stairs.ts). One
   * that leads to a death trap is red with a bar before it, one that falls
   * orange and cut in two: told by their form too.
   */
  private ways(cam: Camera, room: number, x: number, y: number, r: number, a: number, hides?: (room: number) => boolean): void {
    const o = this.world!;
    const put = (d: number, u: number, v: number, half: number, c: Rgb, turn: number): void => {
      const w = warningOf(o.map, room, d, hides);
      const [size, form, k] = w === 'death' ? [half + 4, 5, DEADLY] as const : w === 'fall' ? [half + 1.5, 6, FALLS] as const : [half, 1, c] as const;
      this.signV.push(x + u, y + v, size, form, ...k, a, turn, 1);
    };
    if (this.telling) {
      for (let d = 0; d < 6; d++) {
        const w = ownWay(o, room, d, hides);
        if (!w) continue;
        const [u, v] = d < 4 ? toward(cam, [0, 0, 1, -1][d]!, [1, -1, 0, 0][d]!) : toward(cam, d === 4 ? 1 : -1, 1);
        const [far, form] = [d < 4 ? r : r * 1.06, formOf(w)];
        const warned = warningOf(o.map, room, d, hides);
        if (warned) put(d, u * far, v * far, 9, TAKES.walk, d < 4 ? Math.atan2(-v, u) : d === 4 ? Math.PI / 2 : -Math.PI / 2);
        else this.signV.push(x + u * far, y + v * far, d < 4 ? (form === FORM.ARROW ? 10 : 12) : form === FORM.ARROW ? 8 : 10, form, ...TAKES[w.takes], a, d < 4 ? Math.atan2(-v, u) : d === 4 ? Math.PI / 2 : -Math.PI / 2, 1);
      }
      return;
    }
    for (let d = 0; d < 4; d++) {
      const k = o.side[room * 4 + d]! & 7;
      if (k === SIDE.WALL) continue;
      const [dx, dy] = [[0, 1], [0, -1], [1, 0], [-1, 0]][d] as [number, number];
      const [u, v] = toward(cam, dx, dy);
      const c: Rgb = k === SIDE.DOOR ? [0.96, 0.5, 0.18] : k === SIDE.HIDDEN ? [0.82, 0.45, 1] : [1, 0.86, 0.5];
      put(d, u * r, v * r, 9, c, Math.atan2(-v, u));
    }
    for (const d of [4, 5]) {
      if (!(o.map.exitFlags[room * DIR_COUNT + d]! & EXIT_FLAG.EXIT)) continue;
      const [u, v] = toward(cam, d === 4 ? 1 : -1, 1);
      put(d, u * r * 1.06, v * r * 1.06, 7.5, [0.55, 0.82, 1], d === 4 ? Math.PI / 2 : -Math.PI / 2);
    }
  }
  private square(r: number, c: Rgb, a: number, lift: number): void {
    const { map } = this.world!;
    const [x, y] = [map.x[r]!, map.y[r]!];
    const p: number[] = [];
    const side = [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]] as const;
    for (const [u, v, du, dv] of side) {
      for (let i = 0; i < 4; i++) {
        const [s, t] = [x + 0.03 + 0.94 * (u + (du * i) / 4), y + 0.03 + 0.94 * (v + (dv * i) / 4)];
        p.push(s, t, this.height(r, s, t) + lift);
      }
    }
    this.ribbons.line(p, c, a, 0.09, 2.4, false, true);
    this.ribbons.line([x + 0.06, y + 0.5, this.height(r, x, y + 0.5) + lift, x + 0.94, y + 0.5, this.height(r, x + 1, y + 0.5) + lift], c, a * 0.3, 0.88, 2);
  }

  /** One's own icon is left out: the picture that fades is of the map one has left. */
  absent = false;
  /** That icon with its arrows, as drawn last. */
  private own: { signs: Float32Array; token: Float32Array } | null = null;
  /** The same again, over what has been drawn on top of it since. */
  self(cam: Camera): void {
    const { gl, own } = this;
    if (!own) return;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    this.putSigns(cam, own.signs);
    this.putTokens(cam, own.token);
    gl.disable(gl.BLEND);
  }
  private putSigns(cam: Camera, v: Float32Array): void {
    const { gl } = this;
    if (!v.length) return;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.sign.use().set('uSize', cam.w, cam.h).set('uDpr', cam.dpr);
    this.signs.give(v).draw();
  }
  private putTokens(cam: Camera, v: Float32Array): void {
    const { gl } = this;
    if (!v.length) return;
    // (Straight colours: as the flat map's.)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.token.use().set('uSize', cam.w, cam.h).set('uDpr', cam.dpr).tex('uTex', 0, this.tokens.tex, gl.TEXTURE_2D_ARRAY);
    this.tokenMesh.give(v).draw();
  }

  /** The compass's coin (compass.ts): how much higher than in its corner, and how much of it is seen. */
  coin = { up: 0, seen: 1 };
  private people: { x: number; y: number; r: number; room: number; who: string[] }[] = [];
  /** What lies over the ground at a point of the last picture (CSS px), the topmost first: characters, pins, signs, the marks of stairs. */
  at(x: number, y: number, cam: Camera, fog: { at(x: number, y: number): number } | null): Under | null {
    const on = (px: number, py: number, r: number): boolean => Math.hypot(x - px, y - py) <= Math.max(7, r) + 1;
    const p = this.people.filter((q) => on(q.x, q.y, q.r)).at(-1);
    if (p) return { room: p.room, who: p.who };
    const pin = this.guide.there.filter((q) => on(q[0], q[1], q[2])).at(-1);
    if (pin) return { room: pin[3] };
    const sign = this.symbols.at(x, y) ?? [...(this.look.signsAt?.(cam, fog) ?? [])].filter((q) => on(q[0], q[1], q[2])).map((q) => ({ room: q[3], flag: q[4]! })).at(-1);
    if (sign) return sign.flag ? sign : { room: sign.room };
    const way = this.stairs.there.filter((q) => on(q[0], q[1], q[2])).at(-1);
    return way ? { room: way[3] } : null;
  }

  /** In front of all: tokens, names, arrows to what is outside, the compass. The map's own picture is bound. True: something moves. */
  top(cam: Camera, scene: Scene, dt: number, hush: number, layer: number, fog: { at(x: number, y: number): number; hides?(room: number): boolean } | null = null, led = -1): boolean {
    const o = this.world;
    const { gl } = this;
    const c = this.counts;
    c.tokens = c.plus = c.arcs = c.hp = 0;
    if (!o) return false;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    this.signV.clear();
    const tags: Tag[] = [];
    const quads: TokenQuad[] = [];
    /** What no name covers. */
    const busy = new Taken();
    let own: SignsMore['own'] = null;
    /** Where the tokens are drawn: middle and half the size, with the arrows round the player's own. */
    const taken: { x: number; y: number; r: number }[] = [];
    this.people = [];
    interface One {
      w: Walker;
      token: RoomToken;
      name: string | null;
    }
    const rooms = new Map<number, { list: One[]; color: number; you: boolean }>();
    const t = scene.tokens;
    const token = (face: TokenFace | null, color: number): RoomToken => {
      const [r, g, b] = t ? ringRgb(color & 0xffffff) : rgb(color).map((v) => Math.round(v * 255)) as [number, number, number];
      const hp = face && t?.hp && face.hp !== null && face.hp < 1 ? Math.max(0, face.hp) : -1;
      return { face, ring: (r << 16) | (g << 8) | b, hp, arc: hp < 0 || !t ? 0 : t.colors[vitalTone(hp)] };
    };
    const add = (id: number | null, room: number | null, face: TokenFace | null, color: number, name: string | null): void => {
      const w = this.crowd.all.get(id);
      if (!w || !this.valid(room)) return;
      const q = rooms.get(room);
      const one: One = { w, token: token(face, color), name };
      if (q) q.list.push(one);
      else rooms.set(room, { list: [one], color, you: id === null });
    };
    add(null, scene.room, t?.self ?? null, scene.color, null);
    for (const m of scene.members) add(m.id, m.room, t?.members.get(m.id) ?? null, m.color, m.text);
    const arrows: { x: number; y: number; color: number; a: number }[] = [];
    // (By the middles of the rooms: they lie still while somebody comes or goes.)
    const middle = [...rooms].map(([room, q]) => {
      const [x, y] = [o.map.x[room]! + 0.5, o.map.y[room]! + 0.5];
      return { p: cam.project(x, y, this.height(room, x, y)), still: q.you, x, y };
    });
    const moved = apart(middle, (d) => tokenRoom(cam.scaleAt(d)));
    const soft = 1 - Math.exp(-dt / 0.08);
    let i = -1;
    /** Where the player's own signs and tokens are in the lists. */
    const [mySigns, mine] = [[0, 0], [0, 0]];
    for (const [room, q] of rooms) {
      const mid = middle[++i]!;
      if (q.you && this.absent) continue;
      const to = moved[i];
      if (!to || !mid.p || to.x < 4 || to.y < 4 || to.x > cam.w - 4 || to.y > cam.h - 4) {
        continue; // (The pane points to them: ../beacons.ts.)
      }
      const push = [to.x - mid.p.x, to.y - mid.p.y] as const;
      const s = tokenRoom(cam.scaleAt(to.d));
      // It stands on the place, its foot a little above it.
      const lift = s * 0.4 * Math.min(1, Math.max(0, Math.cos(cam.pitch)) / 0.643);
      const arc = !!t?.hp;
      /** Where each one's icon is just now: it hops by itself, and has its place there beside the others. */
      const at = q.list.map(({ w }) => {
        const k = w.fresh ? 1 : soft;
        w.push.x += (push[0] - w.push.x) * k;
        w.push.y += (push[1] - w.push.y) * k;
        const p = cam.project(w.stride.x, w.stride.y, this.height(room, w.stride.x, w.stride.y)) ?? to;
        return { x: p.x + w.push.x, y: p.y + w.push.y };
      });
      const p = at[0]!;
      if (q.you) mySigns[0] = this.signV.n;
      this.signV.push(p.x, p.y, s * 0.34, 0, 0, 0, 0, 0.55, 0, Math.sin(cam.pitch));
      busy.round(p.x, p.y - lift, Math.max(s * 0.36 + (q.you ? 18 : 0), q.you && this.look.seal ? s * 0.64 : 0));
      if (q.you) {
        // Its signs stand between the arrows, at the corners nearer the eye when one looks north.
        const [x, y, from] = [p.x, p.y - lift, s * 0.36 + 13];
        const at = [toward(cam, -1, -1), toward(cam, 1, -1)] as const;
        const far = toward(cam, 1, 1);
        own = { room, corner: (size) => [x + far[0] * (from + size), y + far[1] * (from + size)], at: (k, size) => [x + at[k % 2]![0] * (from + size * 0.6 + (k > 1 ? size * 2 : 0)), y + at[k % 2]![1] * (from + size * 0.6 + (k > 1 ? size * 2 : 0))] };
        this.ways(cam, room, p.x, p.y - lift, s * 0.36 + 11, scene.located ? 1 : 0.45, fog?.hides && ((r) => fog.hides!(r)));
        if (this.look.seal) this.signV.push(p.x, p.y - lift, s * 0.62, 4, 0.5, 0.075, 0.05, 1, 0.4, 1);
      }
      if (q.you) mySigns[1] = this.signV.n;
      this.people.push({ x: p.x, y: p.y - lift, r: s * (q.list.length > 1 ? 0.48 : 0.37), room, who: q.list.map(({ name }) => name ?? 'You are here') });
      // (No names in one's own room.)
      const names = q.you ? [] : q.list.flatMap(({ w, name }, n) => (w.waits ? [] : [{ name: name!, at: at[n]! }])).slice(0, 4);
      const over = names.length * 6.5;
      taken.push({ x: p.x, y: p.y - lift - over, r: Math.max(s * 0.5, q.you ? s * 0.36 + 22 : 0) + over });
      const from = quads.length;
      // (Behind the disc: not who is by itself, nor who comes or goes by itself.)
      const behind = q.list.map(({ w }, n) => w.place[0] > FAN_SHOWN && Math.hypot(at[n]!.x - p.x, at[n]!.y - p.y) < 1);
      if (q.list[0]!.w.waits && behind.filter(Boolean).length === 1) behind.fill(false);
      const hidden = behind.filter(Boolean).length;
      q.list.forEach(({ w, token }, n) => {
        const quad = placeIn(w.place, token, s, arc);
        const d = w.draw(quad.x - 0.5, quad.y - 0.5, quad.r / s);
        // (Who is behind the disc is drawn on the way there.)
        if (behind[n] && w.come >= 1) return;
        quads.push({ ...quad, x: at[n]!.x + d.x * s, y: at[n]!.y - lift - d.y * s, r: d.r * s, aw: arcWidth(d.r * s * 2), plus: 0 });
      });
      // Back to front: the last of the fan first.
      quads.splice(from, quads.length - from, ...quads.slice(from).reverse());
      if (hidden) {
        const n = q.list[behind.indexOf(true)]!.w.place[1];
        const disc = fan(Math.max(n, FAN_SHOWN + 2), s, arc)[0]!;
        quads.splice(from, 0, { ...disc, x: p.x + (disc.x - 0.5) * s, y: p.y - lift - (disc.y - 0.5) * s, plus: hidden });
      }
      if (q.you) [mine[0], mine[1]] = [from, quads.length];
      names.forEach(({ name, at }, i) => tags.push({ x: at.x, y: at.y - lift - s * 0.56 - 8 - i * 13, text: name, hand: 'someone', r: s * 0.36, still: room === led }));
    }
    for (const m of scene.marks ?? []) {
      if (m.alpha <= 0.01) continue;
      let n = 0;
      let named = !m.label;
      for (const r of m.rooms) {
        if (!this.valid(r)) continue;
        const [x, y] = [o.map.x[r]! + 0.5, o.map.y[r]! + 0.5];
        const p = cam.project(x, y, this.height(r, x, y));
        const seen = p && p.x > 0 && p.y > 0 && p.x < cam.w && p.y < cam.h;
        if (!seen) {
          if (m.arrows && n++ < 8) arrows.push({ x, y, color: m.color, a: m.alpha });
          continue;
        }
        if (cam.scaleAt(p.d) < 12) this.signV.push(p.x, p.y, 9, 2, ...rgb(m.color), m.alpha, 0, 1);
        if (!named) {
          let y = p.y - Math.max(12, cam.scaleAt(p.d) * 0.6);
          // Over the faces, not on them.
          for (const q of taken.sort((a, b) => b.y - a.y)) if (Math.abs(p.x - q.x) < q.r + m.label!.length * 4 && Math.abs(y - q.y) < q.r + 8) y = q.y - q.r - 8;
          tags.push({ x: p.x, y, text: m.label!, hand: 'someone' });
          named = true;
        }
      }
    }
    // A goal that is not in the picture has its name where the way to it begins; up and down it has it when it lies on another layer too, for the room pointed at.
    const said = new Set<string>();
    if (this.telling && cam.scale >= 40) for (const r of this.asked(scene)) {
      if (o.map.z[r] !== layer) continue;
      goalsOf(o.map, r, this.hides).forEach(({ d, to }) => {
        const same = o.map.z[to] === layer;
        if (!same && r === scene.room) return;
        const p = same ? cam.project(o.map.x[to]! + 0.5, o.map.y[to]! + 0.5, this.height(to, o.map.x[to]! + 0.5, o.map.y[to]! + 0.5)) : null;
        const off = same && Math.hypot(o.map.x[to]! - o.map.x[r]!, o.map.y[to]! - o.map.y[r]!) > NAMED_FROM;
        if (!off && p && p.x > 0 && p.y > 0 && p.x < cam.w && p.y < cam.h) return;
        const [x, y] = [o.map.x[r]! + [0.5, 0.5, 0.94, 0.06, UP_AT[0], DOWN_AT[0]][d]!, o.map.y[r]! + [0.94, 0.06, 0.5, 0.5, UP_AT[1], DOWN_AT[1]][d]!];
        const at = cam.project(x, y, this.height(r, x, y)), name = o.map.names[to]!;
        if (at) said.add(name), tags.push({ x: at.x, y: at.y - (d > 3 ? 16 : 0), text: toName(name), hand: 'goal' });
      });
    }
    if (this.telling && cam.scale >= 56 && this.valid(scene.room) && !this.absent && o.map.z[scene.room] === layer) for (const { r, d, to } of this.ends(scene.room)) {
      const name = o.map.names[to]!;
      if (said.has(name) || said.size >= NAMES_NEAR) continue;
      const [x, y] = [o.map.x[r]! + [0.5, 0.5, 0.72, 0.28][d]!, o.map.y[r]! + [0.72, 0.28, 0.5, 0.5][d]!], at = cam.project(x, y, this.height(r, x, y));
      if (at && at.x > 0 && at.y > 0 && at.x < cam.w && at.y < cam.h) said.add(name), tags.push({ x: at.x, y: at.y - 14, text: toName(name), hand: 'goal' });
    }
    // To what is outside: on the edge of the picture, on the line from its middle.
    const mid = cam.project(cam.x, cam.y, cam.z);
    for (const a of arrows) {
      const [dx, dy] = [a.x - cam.x, a.y - cam.y];
      const l = Math.hypot(dx, dy) || 1;
      const near = cam.project(cam.x + (dx / l) * 0.5, cam.y + (dy / l) * 0.5, cam.z);
      if (!mid || !near) continue;
      const [u, v] = [near.x - mid.x, near.y - mid.y];
      const f = Math.min((cam.w / 2 - 20) / Math.max(1e-6, Math.abs(u)), (cam.h / 2 - 20) / Math.max(1e-6, Math.abs(v)));
      this.signV.push(cam.w / 2 + u * f, cam.h / 2 + v * f, 13, 1, ...rgb(a.color), a.a, Math.atan2(-v, u), 1);
    }
    const box = compassBox(cam.w, cam.h, this.coin.up);
    busy.round(box.x, box.y, box.r + 3);

    this.own = null;
    const more: SignsMore = { quiet: this.look.plane && layer !== 0 ? QUIET : 0, own, taken: busy };
    besideGates(o.map, cam, (x, y) => this.height(-1, x, y)).over((l, t, r, b) => busy.add(l, t, r, b));
    this.noRide.draw(cam, o, layer, (r, x, y) => this.height(r, x, y), fog, more);
    more.lit = new Set(this.telling ? this.asked(scene).flatMap((r) => goalsOf(o.map, r, this.hides).flatMap(({ d, to }) => (d > 3 ? [r, to] : []))) : []);
    this.stairs.draw(cam, o, layer, (r, x, y) => this.height(r, x, y), fog, (w) => this.covers(w), more);
    this.symbols.draw(cam, o, layer, (r, x, y) => this.height(r, x, y), fog, more);
    for (const q of this.look.signsAt?.(cam, fog) ?? []) busy.round(q[0], q[1], q[2]);
    this.putSigns(cam, this.signV.data);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.guide.top(cam, scene, tokenRoom);
    this.labels.you = own && [o.map.x[own.room]! + 0.5, o.map.y[own.room]! + 0.5];
    const on = this.labels.draw(cam, tags, dt, hush, layer, fog, busy, more.quiet);
    if (quads.length) {
      for (const k of quads) {
        if (k.plus > 0) c.plus++;
        else c.tokens++;
        if (k.hp >= 0) {
          c.arcs++;
          c.hp += Math.round(k.hp * 1000);
        }
      }
      const data = this.tokens.pack(quads, this.tokenSrc);
      this.putTokens(cam, data.subarray(0, quads.length * TOKEN_STRIDE));
      // (A friend in the next room does not hide the way there.)
      if (this.telling && quads.length > mine[1]! - mine[0]! && mySigns[1]! > mySigns[0]! + SIGN) this.putSigns(cam, this.signV.data.slice(mySigns[0]! + SIGN, mySigns[1]));
      if (mine[1]! > mine[0]!) this.own = { signs: this.signV.data.slice(mySigns[0], mySigns[1]), token: data.slice(mine[0]! * TOKEN_STRIDE, mine[1]! * TOKEN_STRIDE) };
    }
    this.labels.front(cam);
    if (this.coin.seen > 0) this.putSigns(cam, new Float32Array([box.x, box.y, box.r, 3, 1, 1, 1, this.coin.seen, -cam.yaw, Math.sin(cam.pitch)]));
    gl.disable(gl.BLEND);
    return on;
  }
  dispose(): void {
    this.ribbons.dispose();
    this.labels.dispose();
    this.symbols.dispose();
    this.stairs.dispose();
    this.noRide.dispose();
    this.guide.dispose();
    this.shine.dispose();
    this.tokens.dispose();
    for (const p of [this.token, this.sign]) p.dispose();
    for (const m of [this.tokenMesh, this.signs]) m.dispose();
  }
}
