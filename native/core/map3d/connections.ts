// Connections (ties.ts) as fine threads on the ground of a landscape: each
// leaves by the side its exit is on, or by the stairs, and comes in by the
// side one goes back by. A pale thread in a dark one, so that it is seen on
// any ground at any hour. A long one is clear at its ends and faint between
// them; whole when the mouse is on a room of it or the character stands
// there. One way only: a tip. An exit that leads at random: broken, and
// fainter, for the next step may lead elsewhere. To another layer: a short end that runs out.
// Hidden: violet. Both ends must have been seen, or none of it is told.
//
// All of a map's are made once; the card bends them and lays them on the land.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG } from '../../../src/map/model';
import { UNSEEN_GLSL, setFog } from '../fog/unseen';
import { placeOf } from './areas';
import { type GL, Mesh, Program } from './gl';
import { HEIGHT_GLSL } from './light';
import { DOWN_AT, UP_AT } from './stairs';
import { type Frame, cornerTexture, gridOf } from './style';
import type { TiesNow } from './ties';
import { type World, inRock } from './world';

/** A thread: from x, y with its pull; to x, y with its pull; the middles of both rooms; HOW, the layer, how much of it is drawn, how much of it whole. */
export const EACH = 16;
export const HOW = { ONE_WAY: 1, HIDDEN: 2, STUB: 4, ROCK: 8, ODD: 16 } as const;
/** Threads are drawn by squares of so many rooms, near ones with fewer pieces than long ones. */
const BLOCK = 32;
const [FEW, MANY] = [16, 32];
/** Rooms: a thread at most so long has FEW pieces. */
const SHORT = 3;
/** CSS px a room where they begin to show, and are all there. */
export const [FROM, FULL] = [12, 20];

/** Where many begin close together (the Old Forest) each is fainter: so many in a square of CROWD_AT rooms are whole. */
const [CROWD, CROWD_AT] = [10, 8];

const SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
export interface End { x: number; y: number; dx: number; dy: number }
/** Where a way leaves a room by an exit (6: one does not go there by it), towards another place, and which way it goes there. */
export function leaves(x: number, y: number, d: number, tx: number, ty: number): End {
  if (d < 4) {
    const [dx, dy] = SIDES[d]!;
    return { x: x + 0.5 + dx * 0.4, y: y + 0.5 + dy * 0.4, dx, dy };
  }
  const l = Math.hypot(tx - x, ty - y) || 1;
  const [dx, dy] = [(tx - x) / l, (ty - y) / l];
  if (d > 5) return { x: x + 0.5 + dx * 0.36, y: y + 0.5 + dy * 0.36, dx, dy };
  const [u, v] = d === 4 ? UP_AT : DOWN_AT;
  return { x: x + u, y: y + v, dx, dy };
}

/** How the threads look: colours 0..1 with how much of each there is, the last two of one that is wanted (HOW; `rock`: in the rock). */
export interface Dress {
  line: readonly [number, number, number, number];
  rock: readonly [number, number, number, number];
  hidden: readonly [number, number, number];
  /** One that is pointed at or begins where one stands; without it: its own colour. */
  own?: () => readonly [number, number, number];
  /** What lies round a thread. */
  edge: readonly [number, number, number, number];
  /** Stronger near by, on ground that is itself full of things. */
  firm?: boolean;
  /** Half as wide as a thread is, CSS px. */
  wide: number;
  /** The style's own heights, when they are not the world's. */
  height?: (x: number, y: number) => number;
}
export const LAND: Dress = { line: [1, 0.93, 0.76, 0.56], rock: [1, 0.93, 0.76, 0.6], hidden: [0.8, 0.6, 1], edge: [0.05, 0.04, 0.02, 0.26], wide: 0.8, firm: true };

export interface Laid { data: Float32Array; rooms: Int32Array; blocks: { box: [number, number, number, number]; first: number; n: number }[] }
export interface Threads {
  /** Those of few pieces and those of many, by blocks. */
  laid: readonly [Laid, Laid];
  /** Of a room: which, times two, and one more for the long ones. */
  of: Map<number, number[]>;
}

/** Every connection that is not to the room beside (nor straight up or down). */
export function threadsOf(o: World): Threads {
  const { map, links } = o;
  const by = [new Map<number, number[]>(), new Map<number, number[]>()] as const;
  const hidden = (r: number, d: number): boolean => d < 6 && (map.doorFlags[r * DIR_COUNT + d]! & DOOR_FLAG.HIDDEN) !== 0;
  const random = (r: number, d: number): boolean => d < 6 && (map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.RANDOM) !== 0;
  const by6 = [0, 1, 2, 3, 4, 5];
  const leadsTo = (r: number, d: number, to: number): boolean => {
    for (let k = map.outStart[r * DIR_COUNT + d]!; k < map.outStart[r * DIR_COUNT + d + 1]!; k++) if (map.outTo[k] === to) return true;
    return false;
  };
  // (18 numbers here: the two rooms come last.)
  const add = (a: End, b: End, p: number, q: number, how: number): void => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const pull = Math.min(3, Math.max(0.16, l * 0.38));
    if (inRock(o.inside[p]!) && !o.earth[p]) how |= HOW.ROCK;
    const block = Math.floor((map.y[p]! - o.y0) / BLOCK) * 4096 + Math.floor((map.x[p]! - o.x0) / BLOCK);
    const of = by[l <= SHORT ? 0 : 1];
    const list = of.get(block) ?? [];
    of.set(block, list);
    list.push(a.x, a.y, a.dx * pull, a.dy * pull, b.x, b.y, b.dx * pull, b.dy * pull, map.x[p]! + 0.5, map.y[p]! + 0.5, map.x[q]! + 0.5, map.y[q]! + 0.5, how, map.z[p]!, 1, 0, p, q);
  };
  for (let i = 0; i < links.count; i++) {
    const [p, q, d] = [links.from[i]!, links.to[i]!, links.dir[i]!];
    // (Back by the side that touches, though one came by the stairs: that is no link of its own.)
    const back = links.back[i]! < 255 ? links.back[i]! : by6.find((e) => leadsTo(q, e, p)) ?? 255;
    const [px, py, qx, qy] = [map.x[p]!, map.y[p]!, map.x[q]!, map.y[q]!];
    if (px === qx && py === qy) continue;
    const secret = hidden(p, d) || hidden(q, back) ? HOW.HIDDEN : 0;
    const odd = random(p, d) || random(q, back) ? HOW.ODD : 0;
    const a = leaves(px, py, d, qx, qy);
    const b = leaves(qx, qy, back === 255 ? 6 : back, px, py);
    if (map.z[p] === map.z[q]) {
      add(a, b, p, q, secret | odd | (back === 255 ? HOW.ONE_WAY : 0));
      continue;
    }
    // No line goes through the ground: an end at each room that has the way.
    const stub = (e: End, r: number, to: number): void => add(e, { x: e.x + e.dx * 0.5, y: e.y + e.dy * 0.5, dx: -e.dx, dy: -e.dy }, r, to, secret | odd | HOW.STUB);
    stub(a, p, q);
    if (back !== 255) stub(b, q, p);
  }
  const square = (x: number, y: number): number => Math.floor(y / CROWD_AT) * 65536 + Math.floor(x / CROWD_AT);
  const crowd = new Map<number, number>();
  // (A stair's way to the next room is in nobody's way.)
  const far = (l: readonly number[], i: number): boolean => Math.hypot(l[i + 4]! - l[i]!, l[i + 5]! - l[i + 1]!) > 1.6;
  for (const of of by) for (const l of of.values()) for (let i = 0; i < l.length; i += EACH + 2) if (far(l, i)) for (const j of [0, 4]) crowd.set(square(l[i + j]!, l[i + j + 1]!), (crowd.get(square(l[i + j]!, l[i + j + 1]!)) ?? 0) + 1);
  for (const of of by) for (const l of of.values()) for (let i = 0; i < l.length; i += EACH + 2) if (far(l, i)) l[i + 14] = Math.min(1, Math.sqrt(CROWD / Math.max(crowd.get(square(l[i]!, l[i + 1]!))!, crowd.get(square(l[i + 4]!, l[i + 5]!))!)));
  const ofRoom = new Map<number, number[]>();
  const lay = (of: Map<number, number[]>, long: number): Laid => {
    const total = [...of.values()].reduce((n, l) => n + l.length / (EACH + 2), 0);
    const out: Laid = { data: new Float32Array(total * EACH), rooms: new Int32Array(total * 2), blocks: [] };
    let k = 0;
    for (const [, list] of [...of].sort((a, b) => a[0] - b[0])) {
      const box: Laid['blocks'][number]['box'] = [Infinity, Infinity, -Infinity, -Infinity];
      const first = k;
      for (let i = 0; i < list.length; i += EACH + 2, k++) {
        for (const j of [0, 4]) {
          // (A bend goes no further out than its pulls.)
          const [x, y, r] = [list[i + j]!, list[i + j + 1]!, Math.hypot(list[i + 2]!, list[i + 3]!)];
          [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x - r), Math.min(box[1], y - r), Math.max(box[2], x + r), Math.max(box[3], y + r)];
        }
        out.data.set(list.slice(i, i + EACH), k * EACH);
        const rooms = [list[i + EACH]!, list[i + EACH + 1]!];
        out.rooms.set(rooms, k * 2);
        for (const r of rooms) {
          const l = ofRoom.get(r);
          if (l) l.push(k * 2 + long);
          else ofRoom.set(r, [k * 2 + long]);
        }
      }
      out.blocks.push({ box, first, n: k - first });
    }
    return out;
  };
  return { laid: [lay(by[0], 0), lay(by[1], 1)], of: ofRoom };
}

const VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aOn; // how far along, which side, 1: the tip's base, 2: its point
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
layout(location = 3) in vec4 aMid;
layout(location = 4) in vec4 aHow;
uniform mat4 uView;
uniform float uFirm; // Dress.firm
uniform float uLift, uLayer, uWide;
uniform float uOwn; // 1: heights of the style's own, straight between the corners
uniform vec2 uHalf; // half the picture, CSS px
uniform float uSee; // CSS px a room at a distance of 1
${HEIGHT_GLSL}
${UNSEEN_GLSL}
out vec2 vSide; // across, CSS px; half as wide as it is
out vec3 vAlong; // rooms from its beginning, how long it is, CSS px a room
flat out vec4 vHow; // hidden, a stub, in the rock, at random
flat out vec2 vShare;
float high(vec2 p) {
  if (uOwn < 0.5) return heightAt(p);
  vec2 u = clamp(p - uGrid.xy, vec2(0.0), uGrid.zw);
  ivec2 c = ivec2(floor(u));
  vec2 f = u - vec2(c);
  return mix(mix(cornerAt(c), cornerAt(c + ivec2(1, 0)), f.x), mix(cornerAt(c + ivec2(0, 1)), cornerAt(c + ivec2(1)), f.x), f.y);
}
void main() {
  int how = int(aHow.x + 0.5);
  bool one = (how & ${HOW.ONE_WAY}) != 0;
  if (aHow.y != uLayer || max(unseen(aMid.xy), unseen(aMid.zw)) > 0.15) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 p0 = aA.xy, p1 = p0 + aA.zw, p3 = aB.xy, p2 = p3 + aB.zw;
  float straight = distance(p0, p3);
  float l = max(straight, (distance(p0, p1) + distance(p1, p2) + distance(p2, p3) + straight) * 0.5);
  float t = aOn.x, tip = max(0.5, 1.0 - 0.17 / l);
  bool head = aOn.z > 0.5;
  if (one) t = !head ? t * tip : aOn.z > 1.5 ? 1.0 : tip;
  float s = 1.0 - t;
  vec2 at = p0 * s * s * s + p1 * 3.0 * s * s * t + p2 * 3.0 * s * t * t + p3 * t * t * t;
  vec2 on = (p1 - p0) * s * s + (p2 - p1) * 2.0 * s * t + (p3 - p2) * t * t;
  on = normalize(dot(on, on) > 1e-8 ? on : p3 - p0);
  float z = high(at) * uLift + 0.03;
  vec4 a = uView * vec4(at, z, 1.0);
  vec4 b = uView * vec4(at + on * 0.05, z, 1.0);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uHalf;
  d = dot(d, d) > 1e-12 ? normalize(d) : vec2(1.0, 0.0);
  float px = uSee / a.w;
  float wide = uWide * clamp(px * 0.02, 0.6, 1.1);
  if (uFirm > 0.5) wide = clamp(px * 0.016, 0.7, 1.2) * mix(1.0, 1.5, aHow.w);
  if (one && head) wide = aOn.z > 1.5 ? 0.0 : clamp(px * 0.055, 2.0, 5.0) * mix(1.0, 1.45, uFirm);
  vSide = vec2(aOn.y * (wide + 1.6), wide);
  vAlong = vec3(t * l, l, px);
  vHow = vec4((how & ${HOW.HIDDEN}) != 0 ? 1.0 : 0.0, (how & ${HOW.STUB}) != 0 ? 1.0 : 0.0, (how & ${HOW.ROCK}) != 0 ? 1.0 : 0.0, (how & ${HOW.ODD}) != 0 ? 1.0 : 0.0);
  vShare = aHow.zw;
  a.xy += vec2(-d.y, d.x) * vSide.x / uHalf * a.w;
  a.z -= 0.0006 * a.w;
  gl_Position = a;
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vSide;
in vec3 vAlong;
flat in vec4 vHow;
flat in vec2 vShare;
uniform float uSeen, uDark, uEnds, uFirm; // 1: of a long one only its ends
uniform vec4 uLine, uRock, uEdge;
uniform vec3 uHidden;
uniform vec4 uMine; // w: it is another colour
out vec4 o;
void main() {
  float d = abs(vSide.x) - vSide.y;
  float core = clamp(0.5 - d, 0.0, 1.0), around = clamp((1.5 - d) / 1.3, 0.0, 1.0);
  // Clear at its ends; the longer it is the fainter between them.
  float end = min(vAlong.x, vAlong.y - vAlong.x);
  float middle = mix(1.0, 0.3, smoothstep(3.0, 16.0, vAlong.y));
  float k = mix(1.0, middle, smoothstep(0.8, 3.2, end)) * (1.0 - uEnds * smoothstep(0.45, 1.3, end) * smoothstep(1.6, 2.8, vAlong.y)) * smoothstep(${FROM}.0, ${FULL}.0, vAlong.z);
  float own = vShare.y, runs = vHow.y > 0.5 ? 1.0 - smoothstep(0.3, 1.0, vAlong.x / vAlong.y) : 1.0;
  k = mix(k * vShare.x, 1.0, own) * runs;
  // (Dashes of a quarter of a room, longer on the screen from afar.)
  if (vHow.w > 0.5) {
    float each = max(0.36, 9.0 / vAlong.z), at = abs(fract(vAlong.x / each) - 0.5) * each * vAlong.z;
    k *= mix(0.55, 0.8, own) * clamp(at - each * vAlong.z * 0.2 + 0.5, 0.0, 1.0);
  }
  vec4 ink = vHow.z > 0.5 ? uRock : uLine;
  vec3 c = vHow.x > 0.5 ? uHidden : mix(ink.rgb, uMine.rgb, own * uMine.w);
  float rim = mix(uEdge.a, 0.55, uFirm), a = core * mix(mix(ink.a, 0.75, uFirm) * mix(1.0, 0.75, uDark), mix(0.8, 1.0, uFirm), own), b = around * mix(rim, min(1.0, rim * 1.6), own);
  o = (vec4(c * a, a) + vec4(uEdge.rgb * b, b) * (1.0 - a)) * k * uSeen;
}`;

/** The strip that is bent: `n` pieces, and the tip. Each corner is worked out once. */
function strip(n: number): { data: Float32Array; index: Uint16Array } {
  const data: number[] = [];
  const index: number[] = [];
  const put = (t: number, tip: number): void => void data.push(t, -1, tip, t, 1, tip);
  const piece = (a: number): void => void index.push(a, a + 1, a + 3, a, a + 3, a + 2);
  for (let i = 0; i <= n; i++) put(i / n, 0);
  put(1, 1);
  put(1, 2);
  for (let i = 0; i < n; i++) piece(i * 2);
  piece((n + 1) * 2);
  return { data: Float32Array.from(data), index: Uint16Array.from(index) };
}

export class Connections {
  private readonly prog: Program;
  /** Every one, and those of some rooms: few pieces, many. */
  private readonly all: readonly [Mesh, Mesh];
  private readonly some: readonly [Mesh, Mesh];
  private threads: Threads | null = null;
  private corner: WebGLTexture | null = null;
  private turn = -1;
  constructor(private readonly gl: GL, private readonly dress: Dress = LAND) {
    this.prog = new Program(gl, 'connections', VS, FS);
    const pair = (): [Mesh, Mesh] => [FEW, MANY].map(strip).map((k) => new Mesh(gl, [[0, 3]], k.data, k.index, [[1, 4], [2, 4], [3, 4], [4, 4]])) as [Mesh, Mesh];
    [this.all, this.some] = [pair(), pair()];
  }
  make(o: World): void {
    this.clear();
    this.threads = threadsOf(o);
    this.all.forEach((m, i) => m.give(this.threads!.laid[i]!.data));
    const { height } = this.dress;
    const corner = height ? new Float32Array(o.corner.length) : o.corner;
    if (height) for (let j = 0, k = 0; j <= o.h; j++) for (let i = 0; i <= o.w; i++) corner[k++] = height(o.x0 + i, o.y0 + j);
    this.corner = cornerTexture(this.gl, { ...o, corner });
  }
  /** Those of the rooms near by and pointed at, as much of each as is there now. */
  private pick(ties: TiesNow, threads: Threads): void {
    if (ties.turn === this.turn) return;
    this.turn = ties.turn;
    const which = new Set<number>();
    for (const r of [...ties.near.keys(), ...ties.own.keys()]) for (const k of threads.of.get(r) ?? []) which.add(k);
    const out: [number[], number[]] = [[], []];
    for (const k of which) {
      const [long, i] = [k & 1, k >> 1];
      const { data, rooms } = threads.laid[long]!;
      const [p, q] = [rooms[i * 2]!, rooms[i * 2 + 1]!];
      const near = Math.max(ties.near.get(p) ?? 0, ties.near.get(q) ?? 0);
      out[long]!.push(...data.subarray(i * EACH, i * EACH + 14), near, ties.whole(p, q));
    }
    this.some.forEach((m, i) => m.give(Float32Array.from(out[i]!)));
  }
  /** When the ground's depth is there: after `f.cloth()`, before `f.ground()`. */
  draw(f: Frame): void {
    const { gl, threads } = this;
    const { cam, world, ties } = f;
    if (!threads || cam.scale < FROM * 0.85 || (ties.mode === 'off' && !ties.near.size && !ties.own.size)) return;
    this.pick(ties, threads);
    const b = cam.bounds();
    const p = this.prog.use().mat4('uView', cam.matrix).set('uGrid', ...gridOf(world)).tex('uCorner', 0, this.corner);
    p.set('uLift', cam.lift).set('uLayer', f.layer).set('uHalf', cam.w / 2, cam.h / 2).set('uSee', cam.scale * cam.distance);
    p.set('uDark', Math.max(f.light.night, f.light.cave, 1 - f.light.outside));
    p.set('uEnds', placeOf(world.map)?.pale ? 1 : 0);
    const { dress } = this;
    const own = dress.own?.();
    p.set('uOwn', dress.height ? 1 : 0).set('uFirm', dress.firm ? 1 : 0).set('uWide', dress.wide).set('uLine', ...dress.line).set('uRock', ...dress.rock).set('uEdge', ...dress.edge).set('uHidden', ...dress.hidden).set('uMine', ...(own ?? [0, 0, 0] as const), own ? 1 : 0);
    setFog(p, f.fog);
    const draw = (): void => {
      if (ties.mode === 'all') {
        this.all.forEach((mesh, i) => {
          let [first, n] = [0, 0];
          for (const { box, first: at, n: m } of threads.laid[i]!.blocks) {
            if (box[2] < b.minX || box[0] > b.maxX || box[3] < b.minY || box[1] > b.maxY) continue;
            if (n && first + n === at) n += m;
            else {
              if (n) mesh.draw(first, n);
              [first, n] = [at, m];
            }
          }
          if (n) mesh.draw(first, n);
        });
      }
      for (const m of this.some) if (m.instances) m.draw();
    };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    // Behind a tree or a wall it is seen through it.
    gl.depthFunc(gl.GREATER);
    p.set('uSeen', 0.6);
    draw();
    gl.depthFunc(gl.LEQUAL);
    p.set('uSeen', 1);
    draw();
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  private clear(): void {
    this.threads = null;
    this.turn = -1;
    if (this.corner) this.gl.deleteTexture(this.corner);
    this.corner = null;
  }
  dispose(): void {
    this.clear();
    this.prog.dispose();
    for (const m of [...this.all, ...this.some]) m.dispose();
  }
}
