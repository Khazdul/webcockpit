// What stands between the eye and the house that is open: other houses give
// way, cut low along the line of sight, so that its rooms are seen from every
// side. How low is told by where the eye is and by nothing else: as one turns
// or slants the roofs sink and rise with it, and none comes or goes at once.
import type { GL } from '../../gl';
import { type Program, texture } from '../../gl';
import type { Grown } from '../grow';
import type { World } from '../../world';

/** How long a roof takes to give way when one steps in (s). */
const EASE = 0.3;
/** How far behind a point it looks for the open house (rooms), in how many steps: a roof's top at the lowest slant hides no more. */
export const REACH = 2.1;
const STEPS = 16;
/** What may always stand: less than the open house's own walls. */
export const STAYS = 0.09;

/** `sink(p, foot)`: how high a point of a closed house may stand; `foot`: the ground's height under it. After GRID. */
export const SIGHT_GLSL = /* glsl */ `
uniform sampler2D uOpenAt; // 1 where the open house is, a cell a dot
uniform vec4 uOpenBox; // its corner and size; none: size 0
uniform vec4 uFrom; // the eye, how far they have given way
float sink(vec3 p, float foot) {
  if (uOpenBox.z <= 0.0 || uFrom.w <= 0.0) return p.z;
  vec2 way = p.xy - uFrom.xy;
  float far = max(length(way), 1e-3);
  way /= far;
  vec2 to = p.xy + way * ${REACH.toFixed(2)};
  if (any(greaterThan(uOpenBox.xy, max(p.xy, to))) || any(lessThan(uOpenBox.xy + uOpenBox.zw, min(p.xy, to)))) return p.z;
  // (A little flatter than the sight itself, or the cut would be seen from its edge.)
  float slope = 0.8 * max(uFrom.z - p.z, 0.0) / far;
  float high = 9.0;
  for (int i = 0; i < ${STEPS}; i++) {
    float s = float(i) * ${(REACH / (STEPS - 1)).toFixed(4)};
    vec2 q = p.xy + way * s;
    float in_ = smoothstep(0.22, 0.5, textureLod(uOpenAt, (q - uOpenBox.xy) / uOpenBox.zw, 0.0).r);
    if (in_ > 0.0) high = min(high, groundOf(q).r + ${STAYS} + s * slope + (1.0 - in_) * 1.3);
  }
  return mix(p.z, min(p.z, max(high, foot + min(p.z - foot, 0.06))), uFrom.w);
}
`;

/** The open house's rooms as a small picture, with an empty cell all round. */
export function openCells(o: World, grown: Grown, group: number): { x: number; y: number; w: number; h: number; data: Uint8Array } | null {
  const l: number[] = [];
  for (let r = 0; r < o.map.roomCount; r++) if (grown.group[r] === group && o.map.z[r] === 0) l.push(r);
  if (!l.length) return null;
  const { x, y } = o.map;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of l) [x0, y0, x1, y1] = [Math.min(x0, x[r]!), Math.min(y0, y[r]!), Math.max(x1, x[r]!), Math.max(y1, y[r]!)];
  const [w, h] = [x1 - x0 + 3, y1 - y0 + 3];
  const data = new Uint8Array(w * h);
  for (const r of l) data[(y[r]! - y0 + 1) * w + x[r]! - x0 + 1] = 255;
  return { x: x0 - 1, y: y0 - 1, w, h, data };
}

export class Sight {
  private tex: WebGLTexture | null = null;
  private box: readonly [number, number, number, number] = [0, 0, 0, 0];
  private open = -1;
  private given = 0;
  private eye: readonly [number, number, number] = [0, 0, 0];
  constructor(private readonly gl: GL) {}

  /** Each frame; true: it is still on its way. */
  step(o: World, grown: Grown, open: number, eye: { x: number; y: number; z: number }, dt: number): boolean {
    this.eye = [eye.x, eye.y, eye.z];
    if (open > 0 && open !== this.open) {
      const c = openCells(o, grown, open - 1);
      this.free();
      if (c) {
        const { gl } = this;
        this.tex = texture(gl, { w: c.w, h: c.h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data: c.data });
        [this.box, this.open] = [[c.x, c.y, c.w, c.h], open];
      }
    }
    if (!this.tex) return false;
    const to = open > 0 ? 1 : 0;
    const was = this.given;
    this.given = to > was ? Math.min(to, was + dt / EASE) : Math.max(to, was - dt / EASE);
    if (this.given === 0 && to === 0) this.free();
    return this.given !== to;
  }
  /** For a program with SIGHT_GLSL; `whole`: nothing gives way (the shadows). */
  set(p: Program, whole = false): Program {
    const g = this.given;
    p.set('uOpenBox', ...(whole || !this.tex ? [0, 0, 0, 0] : this.box)).set('uFrom', ...this.eye, g * g * (3 - 2 * g));
    // (Always a picture in its unit: some cards ask for one even when it is not read.)
    return p.tex('uOpenAt', 13, this.tex);
  }
  free(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
    [this.tex, this.open, this.given] = [null, -1, 0];
  }
}
