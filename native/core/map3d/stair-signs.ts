// The small marks for up and down on the map in 3D: a light round with an arrow
// up, a dark one with an arrow down (the owner's choice; the flat map keeps its
// dot and cross), a little ladder beside it where one climbs, a hidden one
// violet. They stand where the way itself does (stairs.ts) while that is too
// small to be seen, or a roof or rock lies over it.

import { besideGates } from './gates';
import type { Camera } from './camera';
import { type GL, Floats, Mesh, Program } from './gl';
import { type Way, stairsOf } from './stairs';
import type { SignsMore } from './symbols';
import type { World } from './world';

/** A room this wide (CSS px) begins to show them. */
export const FROM = 21;
const FULL = 27;
/** From here on one sees the stairs themselves, where nothing covers them. */
export const SEEN = 84;
const GONE = 104;
/** How much a mark is seen where a room is `px` wide. */
export const markSeen = (px: number, covered: boolean): number => Math.min(1, Math.max(0, (px - FROM) / (FULL - FROM))) * (covered ? 1 : Math.min(1, Math.max(0, (GONE - px) / (GONE - SEEN))));

/** How large a mark is so far from the player: smaller from some rooms away. */
const far = (dx: number, dy: number): number => 1 - 0.4 * Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 5) / 6));

export class StairSigns {
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private readonly v = new Floats();
  /** Not where a look has its own (style.ts `Look.stairs`). */
  shown = true;
  /** It has them from rooms so wide (CSS px), these are for further off; 0: these alone. */
  until = 0;
  /** `telling`: they are seen wherever a way goes up or down, whether its stairs are to be seen or not. */
  constructor(private readonly gl: GL, private readonly telling = false) {
    this.prog = new Program(gl, 'stair signs', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aAt; // CSS px, half size, how much it is seen
layout(location = 2) in vec3 aWhat; // down, hidden (and 2: lit), climb
uniform vec2 uSize;
out vec2 vQ;
flat out vec4 vWhat;
void main() {
  vQ = aQ * vec2(2.0, 1.15);
  vWhat = vec4(aWhat, aAt.w);
  vec2 p = aAt.xy + vec2(vQ.x, -vQ.y) * aAt.z;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
in vec2 vQ;
flat in vec4 vWhat;
out vec4 o;
void main() {
  bool down = vWhat.x > 0.5, lit = vWhat.y > 1.5, hidden = mod(vWhat.y, 2.0) > 0.5;
  float d = length(vQ), w = fwidth(vQ.y);
  vec3 pale = hidden ? vec3(0.83, 0.70, 0.98) : vec3(0.97, 0.93, 0.82), dark = hidden ? vec3(0.20, 0.08, 0.31) : vec3(0.075, 0.068, 0.062);
  vec3 ground = down ? dark : pale, ink = down ? pale : dark;
  float disc = smoothstep(1.0, 1.0 - w, d), edge = down ? 0.88 : 0.80, rim = smoothstep(edge - w, edge, d);
  // An arrow's head, as large and as heavy both ways.
  vec2 h = vec2(abs(vQ.x), down ? -vQ.y : vQ.y);
  float mark = smoothstep(w * 0.5, -w * 0.5, max(-0.34 - h.y, dot(h - vec2(0.0, 0.62), normalize(vec2(0.96, 0.58)))));
  // (The other end of the way that is asked for: in a ring of gold.)
  vec4 c = vec4(mix(mix(ground, ink, max(mark, rim)), vec3(1.0, 0.80, 0.30), lit ? smoothstep(0.76 - w, 0.76, d) : 0.0), 1.0) * disc;
  // Where one climbs: a ladder, to the right of up and to the left of down.
  if (vWhat.z > 0.5) {
    vec2 q = vec2((down ? -vQ.x : vQ.x) - 1.48, vQ.y);
    float in_ = step(abs(q.x), 0.42 + w) * step(abs(q.y), 0.95);
    float rail = smoothstep(0.10 + w * 0.5, 0.10 - w * 0.5, abs(abs(q.x) - 0.28)), rung = step(abs(q.x), 0.28) * smoothstep(0.09 + w * 0.5, 0.09 - w * 0.5, abs(fract(q.y * 1.75 + 0.5) - 0.5) / 1.75);
    float k = max(rail, rung) * in_;
    float back = smoothstep(0.42 + w, 0.42, abs(q.x)) * smoothstep(0.95, 0.95 - w, abs(q.y));
    vec4 l = vec4(mix(dark, pale, k), 1.0) * max(k, 0.55 * back);
    c = c + l * (1.0 - c.a);
  }
  o = c * vWhat.w;
}`);
    this.mesh = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4], [2, 3]]);
  }
  /** `covered`: what stands there cannot be seen from outside. */
  draw(cam: Camera, o: World, layer: number, height: (room: number, x: number, y: number) => number, fog: { at(x: number, y: number): number } | null, covered: (w: Way) => boolean, more: SignsMore = {}): void {
    this.there.length = 0;
    if (!this.shown || cam.scale < (this.until ? this.until * 0.5 : FROM * 0.8)) return;
    const { v } = this;
    const { map } = o;
    const b = cam.bounds();
    v.clear();
    const mid = more.own ? [map.x[more.own.room]! + 0.5, map.y[more.own.room]! + 0.5] as const : [cam.x, cam.y] as const;
    const { aside } = besideGates(map, cam, (x, y) => height(-1, x, y));
    for (const w of stairsOf(o).all) {
      const r = w.room;
      const [x, y] = [map.x[r]! + w.x, map.y[r]! + w.y];
      const much = map.z[r] === layer ? 1 : map.z[r] === 0 ? more.quiet ?? 0 : 0;
      // (Where the player stands the arrows round the token say it.)
      if (much <= 0 || r === more.own?.room || x < b.minX - 1 || x > b.maxX + 1 || y < b.minY - 1 || y > b.maxY + 1) continue;
      const p = cam.project(x, y, height(r, x, y));
      if (!p || p.x < -20 || p.y < -20 || p.x > cam.w + 20 || p.y > cam.h + 20) continue;
      const px = cam.scaleAt(p.d);
      // (Where a look has stairs of its own, it is the zoom that says when they are too small, not how far off they are: a slant would always have a band of marks.)
      const seen = this.until ? Math.min(1, Math.max(0, px / this.until - 0.4) * 5) * Math.min(1, Math.max(0, 1.15 - cam.scale / this.until) * 6) : markSeen(px, this.telling || !w.what || covered(w));
      if (seen <= 0 || (fog && fog.at(map.x[r]! + 0.5, map.y[r]! + 0.5) <= 0.55)) continue; // (Not told, as the names.)
      const s = this.until ? Math.min(6, Math.max(2.4, px * 0.16)) * far(x - mid[0], y - mid[1]) : Math.min(9, Math.max(4.6, px * 0.13)) * (0.6 + 0.4 * far(x - mid[0], y - mid[1]));
      const lit = more.lit?.has(r) ?? false, [across, down] = aside(p.x, p.y, s);
      p.x += across;
      p.y += down;
      if (seen * much > 0.3) more.taken?.round(p.x, p.y, s);
      if (seen * much > 0.3) this.there.push([p.x, p.y, s, r]);
      v.push(p.x, p.y, lit ? s * 1.25 : s, seen * much, w.up ? 0 : 1, (w.hidden ? 1 : 0) + (lit ? 2 : 0), w.climb && s > (this.telling ? 4 : 5) ? 1 : 0);
    }
    if (!v.n) return;
    const { gl } = this;
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSize', cam.w, cam.h);
    this.mesh.give(v.data).draw();
  }
  /** Where the last picture has them: x, y, half their size (CSS px), whose. */
  readonly there: [number, number, number, number][] = [];
  dispose(): void {
    this.prog.dispose();
    this.mesh.dispose();
  }
}
