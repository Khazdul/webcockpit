// The house one is in, open from above, and what stands between it and the
// eye. Its outside stands still and fades, all as one, over the rooms that are
// there from the first picture; and comes back so as one leaves. Other houses
// before it give way, cut low along the line of sight, so that its rooms are
// seen from every side: how low is told by where the eye is. What is cut off them
// fades with the roof; as one turns or slants it sinks and rises with the eye.
import type { GL } from '../../gl';
import { type Program, texture } from '../../gl';
import type { Grown } from '../grow';
import type { World } from '../../world';

/** How long a house takes to open or to close (s). */
const EASE = 0.35;
/** And until its outside is gone (s). Trees before it and the rock of a cave take the longer time. */
export const FADES = 0.18;
/** How far behind a point it looks for the open house (rooms), in how many steps: a roof's top at the lowest slant hides no more. */
export const REACH = 2.1;
const STEPS = 16;
/** The same for trees, which are not cut but made smaller. */
const TREES = '1.8';
/** What may always stand: less than the open house's own walls. */
export const STAYS = 0.09;

/** `dugOf(group)`: how far a cave is open, 0 its rock lies closed .. 1 (all of them when nobody knows which one is in). */
export const DUG_GLSL = /* glsl */ `
uniform float uDug, uLost; // 1: one is in the rock; nobody knows where
uniform vec2 uWhich, uShare; // the house (or cave) one is in and the one before it; how far they are open
float openOf(float group) {
  group = abs(group);
  return group < 0.5 ? 0.0 : abs(group - uWhich.x) < 0.5 ? uShare.x : abs(group - uWhich.y) < 0.5 ? uShare.y : 0.0;
}
uniform float uAjar; // so far every cave is open to who looks down on it from outside; one's own is dugOf
float dugOf(float group) { return uDug * max(uLost, openOf(group)); }
`;
/** The same for a cell of the ground, `c` its south-west corner. */
export const DUG_AT_GLSL = /* glsl */ `
uniform sampler2D uOpenAt;
uniform vec4 uOpenBox;
uniform vec2 uShare;
uniform float uLost, uAjar;
float dugAt(vec2 c) {
  if (uCave <= 0.0 || uLost > 0.5) return uCave;
  vec2 q = c - uOpenBox.xy;
  if (uOpenBox.z <= 0.0 || any(lessThan(q, vec2(0.0))) || any(greaterThanEqual(q, uOpenBox.zw))) return 0.0;
  return uCave * dot(texelFetch(uOpenAt, ivec2(q + 0.5), 0).rg, uShare);
}
`;

/** `stand(p, foot, group, mid)`: how high a point of a house may stand, `foot` the ground's height under it, `mid` its own middle; `shown(group)`: is it to be seen at all. After GRID. */
export const SIGHT_GLSL = /* glsl */ `
uniform sampler2D uOpenAt; // where the open house is and the one that was, a cell a dot
uniform vec4 uOpenBox; // their corner and size; none: size 0
uniform vec3 uFrom; // the eye
uniform float uAlone; // a house of one room
${DUG_GLSL}
vec2 openAt(vec2 q) { return textureLod(uOpenAt, (q - uOpenBox.xy) / uOpenBox.zw, 0.0).rg; }
uniform vec2 uGone; // how much of either house's outside is gone: it stands still and fades, over what is in it
uniform highp int uWhole; // what fades is asked for, as it stood (Dusk.leaving): 1: outsides, 2: what is within; 0: the rest
float goneOf(float group) {
  group = abs(group);
  return group < 0.5 ? 0.0 : abs(group - uWhich.x) < 0.5 ? uGone.x : abs(group - uWhich.y) < 0.5 ? uGone.y : 0.0;
}
/** How much is seen of what is in a house: it is all there soon, under the outside that still fades. (It may reach further than that did.) */
float withinOf(float group) { return smoothstep(0.0, 0.4, goneOf(group)); }
/** (What fades is no longer with the rest.) */
bool shown(float group) { return group > 0.5 ? goneOf(group) <= 0.0 : group > -0.5 || withinOf(group) >= 1.0; }
/** (What was highest is still highest: an eave's dark underside must not come up through the tiles.) */
float cut(float z, float high) { return z > high ? high + 0.03 * (z - high) : z; }
/** How high the line of sight goes over a point "far" from an eye that is "over" the ground, to the ground "s" behind it. (A little flatter than it is, or the cut would be seen from its edge.) */
float lineAt(float s, float over, float far) { return 0.78 * s * over / max(far + s, 0.1); }
/** How much is seen of what "stand" was asked of last, as it is when no house is open. */
float whole = 1.0;
float stand(vec3 p, float foot, float group, vec2 mid) {
  whole = 1.0;
  if (group < 0.5 || uOpenBox.z <= 0.0) return p.z;
  float own = goneOf(group);
  if (own > 0.0) { whole = 1.0 - own; return cut(p.z, foot - 0.06); }
  // (A tall narrow house of one room is cut in one plane, told from its middle and as wide as it is.)
  vec2 at = uAlone > 0.5 ? mid : p.xy;
  vec2 way = at - uFrom.xy;
  float far = max(length(way), 1e-3);
  way /= far;
  vec2 across = vec2(-way.y, way.x);
  vec2 to = at + way * ${REACH.toFixed(2)};
  if (any(greaterThan(uOpenBox.xy - 1.0, max(at, to))) || any(lessThan(uOpenBox.xy + uOpenBox.zw + 1.0, min(at, to)))) return p.z;
  float over = max(uFrom.z - foot - 0.3, 0.0);
  vec2 there = step(vec2(1e-4), uGone), before = vec2(0.0);
  float high = 9.0, along = dot(p.xy - at, way);
  for (int i = 0; i < ${STEPS}; i++) {
    float s = float(i) * ${(REACH / (STEPS - 1)).toFixed(4)};
    vec2 q = at + way * s;
    vec2 seen = openAt(q);
    if (uAlone > 0.5) seen = max(seen, max(openAt(q + across * 0.3), openAt(q - across * 0.3)));
    vec2 in_ = smoothstep(vec2(0.22), vec2(0.5), seen) * there;
    // (All of a room of it by the same: is it before that house?)
    if (uWhole == 1) { vec2 m = mid + way * (s - 0.7); before = max(before, max(openAt(m), max(openAt(m + across * 0.7), openAt(m - across * 0.7)))); }
    if (in_.x + in_.y <= 0.0) continue;
    vec2 more = (1.0 - in_) * 1.3 + step(in_, vec2(0.0)) * 9.0;
    high = min(high, groundOf(q).r + ${STAYS} + lineAt(s - along, over, far) + min(more.x, more.y));
  }
  float low = cut(p.z, max(high, foot + min(p.z - foot, 0.06)));
  if (uWhole == 1) { vec2 k = 1.0 - uGone * step(0.1, before); whole = k.x * k.y; }
  else if (low < p.z) whole = (1.0 - uGone.x) * (1.0 - uGone.y);
  return low;
}
/** A tree "tall" rooms high at "at", before the open house or the character's own room: how much of it is left, all of it smaller. */
float bowed(vec2 at, float foot, float tall, vec2 you) {
  vec2 way = at - uFrom.xy;
  float far = max(length(way), 1e-3);
  way /= far;
  float over = max(uFrom.z - foot - 0.3, 0.0);
  // The room one stands in: a half wide, and softer out to its sides.
  vec2 to = you - at;
  float on = dot(to, way), off = abs(dot(to, vec2(-way.y, way.x)));
  float high = on > 0.0 ? ${STAYS} + lineAt(max(0.0, on - 0.45), over, far) + 1.6 * max(0.0, off - 0.4) : 9.0;
  if (uOpenBox.z > 0.0 && !(any(greaterThan(uOpenBox.xy, max(at, at + way * ${TREES}))) || any(lessThan(uOpenBox.xy + uOpenBox.zw, min(at, at + way * ${TREES}))))) {
    for (int i = 1; i < 7; i++) {
      float s = float(i) * ${(1.8 / 6).toFixed(4)};
      vec2 in_ = smoothstep(vec2(0.1), vec2(0.6), openAt(at + way * s));
      if (in_.x + in_.y <= 0.0) continue;
      vec2 more = (1.0 - in_) * 0.8 + (1.0 - uShare) * 1.5 + step(in_, vec2(0.0)) * 9.0;
      high = min(high, ${STAYS} + lineAt(max(0.0, s - 0.3), over, far) + min(more.x, more.y));
    }
  }
  return clamp(high / max(tall, 0.01), 0.3, 1.0);
}
`;

/** The rooms of a house and of another (or -1) as a small picture, two numbers a cell, with an empty cell all round. */
export function openCells(o: World, grown: Grown, groups: readonly [number, number]): { x: number; y: number; w: number; h: number; data: Uint8Array } | null {
  const l: number[] = [];
  const of = (r: number): number => grown.within(r) - 1;
  for (let r = 0; r < o.map.roomCount; r++) if (o.map.z[r] === 0 && of(r) >= 0 && groups.includes(of(r))) l.push(r);
  if (!l.length) return null;
  const { x, y } = o.map;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of l) [x0, y0, x1, y1] = [Math.min(x0, x[r]!), Math.min(y0, y[r]!), Math.max(x1, x[r]!), Math.max(y1, y[r]!)];
  const [w, h] = [x1 - x0 + 3, y1 - y0 + 3];
  const data = new Uint8Array(w * h * 2);
  for (const r of l) data[((y[r]! - y0 + 1) * w + x[r]! - x0 + 1) * 2 + (of(r) === groups[0] ? 0 : 1)] = 255;
  return { x: x0 - 1, y: y0 - 1, w, h, data };
}

/** Steps that come quicker than this are a run (s); then a house opens only when one is still in it after so many times as long. */
const RUN = 0.32;
const STAY = 1.4;
/** Whether one goes into a house or only through it: in a run its roof would come and go with every door. */
export class Passing {
  private room = -1;
  private since = Infinity;
  private apart = Infinity;
  private want = -1;
  private wants = 0;
  private is: number | null = null;
  /** The house that is to be open, when one is in `house` (-1: in none). */
  step(house: number, room: number, dt: number): number {
    this.since += dt;
    if (room !== this.room) [this.room, this.apart, this.since] = [room, this.since, 0];
    this.wants = house === this.want ? this.wants + dt : 0;
    this.want = house;
    if (this.is === null || Math.min(this.apart, 9) >= RUN || this.wants >= STAY * this.apart) this.is = house;
    return this.is;
  }
  /** It is not decided yet. */
  get waits(): boolean {
    return this.is !== this.want;
  }
}

/** Which house is open and which was, and how far (0..1): `share` of what moves, `gone` of what fades. */
export class Opening {
  now = { id: -1, share: 0, gone: 0 };
  was = { id: -1, share: 0, gone: 0 };
  /** true: other houses than before. */
  turn(open: number): boolean {
    if (open === this.now.id) return false;
    const { now, was } = this;
    // (Only two are known: a third one waits until the first has its roof again.)
    if (now.id > 0 && was.id > 0 && was.id !== open && was.gone > 0) return false;
    const back = was.id === open ? was : { share: 0, gone: 0 };
    // (Out of doors for a moment only: the one that was still closes.)
    this.was = now.id > 0 ? now : was.id === open ? { id: -1, share: 0, gone: 0 } : was;
    this.now = open > 0 ? { id: open, share: back.share, gone: back.gone } : { id: open, share: 0, gone: 0 };
    return true;
  }
  /** true: it is still on its way. */
  step(dt: number): boolean {
    const { now, was } = this;
    if (now.id > 0) [now.share, now.gone] = [Math.min(1, now.share + dt / EASE), Math.min(1, now.gone + dt / FADES)];
    [was.share, was.gone] = [Math.max(0, was.share - dt / EASE), Math.max(0, was.gone - dt / FADES)];
    if (was.share === 0) was.id = -1;
    return (now.id > 0 && now.share < 1) || was.id > 0;
  }
  /** None is open, or closes. */
  get shut(): boolean {
    return this.now.id <= 0 && this.was.id <= 0;
  }
}
const soft = (t: number): number => t * t * (3 - 2 * t);

export class Sight {
  private tex: WebGLTexture | null = null;
  private box: readonly [number, number, number, number] = [0, 0, 0, 0];
  private eye: readonly [number, number, number] = [0, 0, 0];
  private opening = new Opening();
  private lost = false;
  private houses = 0;
  /** `uAjar`. The shadows know nothing of it: from above the rock is as flat as it was. */
  ajar = 0;
  constructor(private readonly gl: GL) {}

  private readonly passing = new Passing();
  /** Which house is open, of the one that one is in. Before `step`. */
  settle(house: number, room: number, dt: number, still: boolean): number {
    return this.passing.step(house, room, still ? 9 : dt);
  }
  /** Each frame; true: it is still on its way. */
  step(o: World, grown: Grown, open: number, eye: { x: number; y: number; z: number }, dt: number, lost = false): boolean {
    this.lost = lost;
    this.houses = grown.houses;
    this.eye = [eye.x, eye.y, eye.z];
    const { opening } = this;
    if (opening.turn(open)) {
      this.wipe();
      const [a, b] = [opening.now.id - 1, opening.was.id - 1];
      let c = openCells(o, grown, [a, b]);
      // (Far from each other, by a portal or a flight: only the one that is seen.)
      if (c && Math.max(c.w, c.h) > 256) c = openCells(o, grown, [a, -1]);
      if (c) {
        const { gl } = this;
        this.tex = texture(gl, { w: c.w, h: c.h, inner: gl.RG8, format: gl.RG, type: gl.UNSIGNED_BYTE, data: c.data });
        this.box = [c.x, c.y, c.w, c.h];
      }
    }
    const going = opening.step(Math.min(dt, 0.1));
    // (All shut again: what stands about has its quiet programs back, index.ts.)
    if (opening.shut) this.wipe();
    return going || this.passing.waits;
  }
  /** The house whose rooms are seen: it is open, opens or still closes; or -1. */
  get seen(): number {
    const { now, was } = this.opening;
    return [now.id, was.id].find((id) => id > 0 && id <= this.houses) ?? -1;
  }
  /** A cave is open, or closes. */
  get dug(): boolean {
    const { now, was } = this.opening;
    return Math.max(now.id, was.id) > this.houses;
  }
  /** All open: nothing of it is seen any more. */
  gone(group: number): boolean {
    return group === this.opening.now.id && this.opening.now.gone >= 1;
  }
  /** A house is open, or was a moment ago. */
  get any(): boolean {
    return this.tex !== null;
  }
  /** The outside of a house comes or goes: `Dusk.leaving` has something to draw. */
  get fades(): boolean {
    const { now, was } = this.opening;
    return this.tex !== null && ((now.id > 0 && now.gone < 1) || (was.id > 0 && was.gone > 0));
  }
  /** For a program with SIGHT_GLSL; `within`: nothing gives way, and that house alone is open (the shadows). */
  set(p: Program, within?: number): Program {
    const { now, was } = this.opening;
    const still = within !== undefined;
    p.set('uOpenBox', ...(still || !this.tex ? ([0, 0, 0, 0] as const) : this.box)).set('uFrom', ...this.eye).set('uLost', this.lost ? 1 : 0).set('uAjar', still ? 0 : this.ajar).int('uWhole', 0);
    // (The rock of a cave sinks: what is in it is there as long as that does.)
    const gone = (h: { id: number; share: number; gone: number }): number => (h.id > this.houses ? h.share : h.gone);
    if (still) p.set('uWhich', within, -1).set('uShare', 1, 0).set('uGone', 1, 0);
    else p.set('uWhich', now.id, was.id).set('uShare', soft(now.share), soft(was.share)).set('uGone', gone(now), gone(was));
    return p.tex('uOpenAt', 14, this.tex);
  }
  private wipe(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
    this.tex = null;
  }
  free(): void {
    this.wipe();
    this.opening = new Opening();
  }
}
