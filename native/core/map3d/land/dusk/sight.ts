// The house one is in, open from above, and what stands between it and the
// eye. Its roof sinks as one steps in and rises as one leaves. Other houses
// before it give way, cut low along the line of sight, so that its rooms are
// seen from every side: how low is told by where the eye is, so that the roofs
// sink and rise with it as one turns or slants, and none comes or goes at once.
import type { GL } from '../../gl';
import { type Program, texture } from '../../gl';
import type { Grown } from '../grow';
import type { World } from '../../world';

/** How long a house takes to open or to close (s). */
const EASE = 0.35;
/** How far behind a point it looks for the open house (rooms), in how many steps: a roof's top at the lowest slant hides no more. */
export const REACH = 2.1;
const STEPS = 16;
/** What may always stand: less than the open house's own walls. */
export const STAYS = 0.09;

/** `stand(p, foot, group, mid)`: how high a point of a house may stand, `foot` the ground's height under it, `mid` its own middle; `shown(group)`: is it to be seen at all. After GRID. */
export const SIGHT_GLSL = /* glsl */ `
uniform sampler2D uOpenAt; // where the open house is and the one that was, a cell a dot
uniform vec4 uOpenBox; // their corner and size; none: size 0
uniform vec3 uFrom; // the eye
uniform float uAlone; // a house of one room
uniform vec2 uWhich, uShare; // the house one is in and the one before it; how far they are open
vec2 openAt(vec2 q) { return textureLod(uOpenAt, (q - uOpenBox.xy) / uOpenBox.zw, 0.0).rg; }
float openOf(float group) {
  group = abs(group);
  return group < 0.5 ? 0.0 : abs(group - uWhich.x) < 0.5 ? uShare.x : abs(group - uWhich.y) < 0.5 ? uShare.y : 0.0;
}
/** (A house is there until it is all open, and what is in it from when it begins to.) */
bool shown(float group) { return group > 0.5 ? openOf(group) < 1.0 : group > -0.5 || openOf(group) > 0.0; }
/** (What was highest is still highest: an eave's dark underside must not come up through the tiles.) */
float cut(float z, float high) { return z > high ? high + 0.03 * (z - high) : z; }
float stand(vec3 p, float foot, float group, vec2 mid) {
  if (group < 0.5 || uOpenBox.z <= 0.0) return p.z;
  float own = openOf(group);
  if (own > 0.0) return cut(p.z, foot + mix(2.2, -0.06, own));
  // (A tall narrow house of one room is cut in one plane, told from its middle and as wide as it is.)
  vec2 at = uAlone > 0.5 ? mid : p.xy;
  vec2 way = at - uFrom.xy;
  float far = max(length(way), 1e-3);
  way /= far;
  vec2 across = vec2(-way.y, way.x) * 0.3;
  vec2 to = at + way * ${REACH.toFixed(2)};
  if (any(greaterThan(uOpenBox.xy, max(at, to))) || any(lessThan(uOpenBox.xy + uOpenBox.zw, min(at, to)))) return p.z;
  // (A little flatter than the sight itself, or the cut would be seen from its edge.)
  float slope = 0.8 * max(uFrom.z - foot - 0.3, 0.0) / far;
  float high = 9.0, along = dot(p.xy - at, way);
  for (int i = 0; i < ${STEPS}; i++) {
    float s = float(i) * ${(REACH / (STEPS - 1)).toFixed(4)};
    vec2 q = at + way * s;
    vec2 seen = openAt(q);
    if (uAlone > 0.5) seen = max(seen, max(openAt(q + across), openAt(q - across)));
    vec2 in_ = smoothstep(vec2(0.22), vec2(0.5), seen);
    if (in_.x + in_.y <= 0.0) continue;
    vec2 more = (1.0 - in_) * 1.3 + (1.0 - uShare) * 2.0 + step(in_, vec2(0.0)) * 9.0;
    high = min(high, groundOf(q).r + ${STAYS} + (s - along) * slope + min(more.x, more.y));
  }
  return cut(p.z, max(high, foot + min(p.z - foot, 0.06)));
}
`;

/** The rooms of a house and of another (or -1) as a small picture, two numbers a cell, with an empty cell all round. */
export function openCells(o: World, grown: Grown, groups: readonly [number, number]): { x: number; y: number; w: number; h: number; data: Uint8Array } | null {
  const l: number[] = [];
  for (let r = 0; r < o.map.roomCount; r++) if (grown.group[r]! >= 0 && groups.includes(grown.group[r]!) && o.map.z[r] === 0) l.push(r);
  if (!l.length) return null;
  const { x, y } = o.map;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of l) [x0, y0, x1, y1] = [Math.min(x0, x[r]!), Math.min(y0, y[r]!), Math.max(x1, x[r]!), Math.max(y1, y[r]!)];
  const [w, h] = [x1 - x0 + 3, y1 - y0 + 3];
  const data = new Uint8Array(w * h * 2);
  for (const r of l) data[((y[r]! - y0 + 1) * w + x[r]! - x0 + 1) * 2 + (grown.group[r] === groups[0] ? 0 : 1)] = 255;
  return { x: x0 - 1, y: y0 - 1, w, h, data };
}

/** Which house is open and which was, and how far (0..1). */
export class Opening {
  now = { id: -1, share: 0 };
  was = { id: -1, share: 0 };
  /** true: other houses than before. */
  turn(open: number): boolean {
    if (open === this.now.id) return false;
    const { now, was } = this;
    const back = was.id === open ? was.share : 0;
    // (Out of doors for a moment only: the one that was still closes.)
    this.was = now.id > 0 ? now : was.id === open ? { id: -1, share: 0 } : was;
    this.now = { id: open, share: open > 0 ? back : 0 };
    return true;
  }
  /** true: it is still on its way. */
  step(dt: number): boolean {
    const { now, was } = this;
    if (now.id > 0) now.share = Math.min(1, now.share + dt / EASE);
    was.share = Math.max(0, was.share - dt / EASE);
    if (was.share === 0) was.id = -1;
    return (now.id > 0 && now.share < 1) || was.id > 0;
  }
}
const soft = (t: number): number => t * t * (3 - 2 * t);

export class Sight {
  private tex: WebGLTexture | null = null;
  private box: readonly [number, number, number, number] = [0, 0, 0, 0];
  private eye: readonly [number, number, number] = [0, 0, 0];
  private opening = new Opening();
  constructor(private readonly gl: GL) {}

  /** Each frame; true: it is still on its way. */
  step(o: World, grown: Grown, open: number, eye: { x: number; y: number; z: number }, dt: number): boolean {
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
    return opening.step(Math.min(dt, 0.1));
  }
  /** The house whose rooms are seen: it is open, opens or still closes; or -1. */
  get seen(): number {
    const { now, was } = this.opening;
    return now.id > 0 ? now.id : was.id;
  }
  /** For a program with SIGHT_GLSL; `whole`: nothing gives way, and what one is in is open (the shadows). */
  set(p: Program, whole = false): Program {
    const { now, was } = this.opening;
    p.set('uOpenBox', ...(whole || !this.tex ? [0, 0, 0, 0] : this.box)).set('uFrom', ...this.eye);
    p.set('uWhich', now.id, whole ? -1 : was.id).set('uShare', whole ? 1 : soft(now.share), whole ? 0 : soft(was.share));
    return p.tex('uOpenAt', 13, this.tex);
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
