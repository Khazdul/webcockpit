// The light on the panes: their iron rims gleam where a ray crosses them,
// where the moon or something bright stands near, and in lightning; the glass
// takes a breath of the same light. Drawn on the rims only (they stay sharp),
// and added to what is there.

import type { PaneGeom } from '../../../../src/weather/protocol';
import { type Draw, type Pass, SLOW, STILL } from '../pass';
import { Program, Quads } from '../gl';
import { SOFT } from '../glsl';
import { seen } from '../ledges';
import type { SkyState } from '../state';

/** So many sparks (`SkyState.sparks`) light the iron at once. */
const SPARKS = 6;

const RIM_V = `
layout(location=0) in vec4 aBox;    // the quad
layout(location=1) in vec4 aPane;   // the pane's box, for the corners
layout(location=2) in vec4 aHow;    // outwards x, y; how thick; 0 a rim, 1 the hood, 2 the glass
out vec2 p; flat out vec4 pane; flat out vec4 how;
void main() {
  p = aBox.xy + vec2(gl_VertexID & 1, gl_VertexID >> 1) * aBox.zw;
  pane = aPane; how = aHow;
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const RIM = `${SOFT}
in vec2 p; flat in vec4 pane; flat in vec4 how;
uniform sampler2D uRays;
uniform vec4 uRayK;                 // the rays' colour and strength on the iron (0: there are none)
uniform vec4 uMoonAt;               // x, y, r, strength
uniform vec4 uSpark[${SPARKS}];     // x, y, reach, strength
uniform vec4 uSparkCol[${SPARKS}];
uniform float uSparks;
// How the light of a point lies along a straight edge: brightest at its foot.
float along(vec2 from, float wide) {
  vec2 t = vec2(-how.y, how.x);
  vec2 v = p - from; float a = dot(v, t), b = abs(dot(v, how.xy));
  return exp(-a * a / (wide * wide + b * b * 0.6)) / (1.0 + b * b / (wide * wide * 6.0));
}
void main() {
  // The corners are round (src/panes/frame.ts RIM_R).
  vec2 c = pane.xy + pane.zw * 0.5, q = abs(p - c) - pane.zw * 0.5 + 3.0;
  float edge = how.w == 3.0 ? 1.0 : sat(0.5 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 3.0) * uScale);
  vec3 l = vec3(0.0);
  bool glass = how.w == 2.0;
  // Round iron: brightest a third in from the outer edge.
  vec2 in_ = vec2(how.x > 0.0 ? pane.x + pane.z - p.x : p.x - pane.x, how.y > 0.0 ? pane.y + pane.w - p.y : p.y - pane.y);
  float x = (abs(how.x) > 0.5 ? in_.x : in_.y) / max(how.z, 1.0);
  float body = glass ? 1.0 : how.w == 1.0 ? 0.42 : 0.45 + 0.75 * exp(-pow((x - 0.32) / 0.22, 2.0));
  if (uRayK.a > 0.001) {
    float r = soft(uRays, p / uSize).r;
    l += uRayK.rgb * uRayK.a * (glass ? r * 0.055 : (pow(r, 1.25) * 1.15 + r * 0.12));
  }
  if (uMoonAt.w > 0.002 && !glass) l += vec3(0.66, 0.78, 1.0) * uMoonAt.w * band(p.x) * (0.55 * along(uMoonAt.xy, uMoonAt.z * 1.6) + 0.14 * along(uMoonAt.xy, uMoonAt.z * 6.0));
  if (uFlash.z > 0.003) {
    vec2 v = (uFlash.xy - p) / uSize.x; float d = length(v * vec2(1.0, 0.8));
    // The edges that face it most.
    float face = how.w == 3.0 ? 0.8 : 0.35 + 0.65 * sat(0.35 + dot(normalize(v + 1e-4), how.xy));
    l += vec3(0.78, 0.85, 1.0) * uFlash.z * band(p.x) * (glass ? 0.05 : 1.6 * face) * exp(-d * 5.5);
  }
  for (int i = 0; i < int(uSparks); i++) {
    vec4 s = uSpark[i];
    float d = length(p - s.xy);
    l += uSparkCol[i].rgb * s.w * (glass ? 0.04 * exp(-d * d / (s.z * s.z)) : along(s.xy, s.z * 0.4) * exp(-d * d / (s.z * s.z * 2.0)));
  }
  l *= edge * body;
  // Hammered: never quite even.
  if (!glass) l *= 0.82 + 0.36 * noise(p * vec2(0.013, 0.013)).g;
  l = min(l, vec3(0.95));
  o = vec4(l, 0.0);
}`;

export class Rims implements Pass {
  readonly id = 'rims';
  readonly inside = true;
  private readonly prog = new Program('rims', RIM, RIM_V, ['uRays']);
  private readonly quads = new Quads([4, 4, 4]);

  lay(s: SkyState): void {
    const q = this.quads;
    q.clear();
    const box = (p: PaneGeom): [number, number, number, number] => [p.x, p.y, p.w, p.h];
    for (const p of s.rims) {
      const b = p.border;
      const [x1, y1] = [p.x + p.w, p.y + p.h];
      // (A pane before it hides its part of the iron.)
      const across = (x: number, n: number, y: number, up: number, kind: number): void => {
        for (const [a, e] of seen(p, x, x + n, y + b / 2, false, s.rims)) q.push(a, y, e - a, b, ...box(p), 0, up, b, kind);
      };
      const down = (y: number, n: number, x: number, out: number, kind: number): void => {
        for (const [a, e] of seen(p, y, y + n, x + b / 2, true, s.rims)) q.push(x, a, b, e - a, ...box(p), out, 0, b, kind);
      };
      if (p.rims) {
        for (const r of p.rims) {
          const n = r.a1 - r.a0;
          if (r.side === 't' || r.side === 'b') across(r.a0, n, r.side === 't' ? p.y : y1 - b, r.side === 't' ? -1 : 1, 3);
          else down(r.a0, n, r.side === 'l' ? p.x : x1 - b, r.side === 'l' ? -1 : 1, 3);
        }
      } else {
        across(p.x, p.w, p.y, -1, 0);
        across(p.x, p.w, y1 - b, 1, 0);
        down(p.y + b, p.h - 2 * b, p.x, -1, 0);
        down(p.y + b, p.h - 2 * b, x1 - b, 1, 0);
        if (p.plate) q.push(p.plate.x, p.y + b, p.plate.w, p.plate.y1 - p.y - b, p.plate.x, p.y, p.plate.w, p.plate.y1 - p.y, 0, -1, p.plate.y1 - p.y, 1);
      }
      if (!p.clear) q.push(p.x + b, p.y + b, p.w - 2 * b, p.h - 2 * b, ...box(p), 0, -1, b, 2);
    }
  }
  private near = 0;
  step(s: SkyState): void {
    this.near = s.moon.show * (0.3 + 0.7 * s.moon.phase) * (1 - 0.8 * s.cover);
  }
  wants(s: SkyState): number {
    if (!s.rims.length) return 0;
    if (s.flash.k > 0.003 || s.sparks.length) return SLOW;
    return s.turn && s.turn.rays > 0.003 ? SLOW : STILL;
  }
  front(d: Draw): boolean {
    const { s } = d;
    const t = s.turn;
    const rays = d.left.rays;
    // By day the rays are too faint for the iron: it would only draw the eye.
    const k = rays ? (t ? Math.max(t.glint, 0.25 * t.rays) * (t.kind === 'set' ? 0.85 : 1) * (1 - 0.6 * s.grey) * (1 - 0.5 * s.mix.fog) : 0.22) : 0;
    const all = s.sparks.filter((p) => p.k > 0.004).slice(0, SPARKS);
    if (k < 0.002 && this.near < 0.004 && s.flash.k < 0.003 && !all.length) return false;
    const [at, col] = [new Float32Array(SPARKS * 4), new Float32Array(SPARKS * 4)];
    all.forEach((p, i) => (at.set([p.x, p.y, p.r, p.k], i * 4), col.set([...p.color, 1], i * 4)));
    this.prog.use(d, {
      uRayK: [...s.sun.color.map((c) => 0.35 + 0.65 * c), k], uMoonAt: [s.moon.x, s.moon.y, s.moon.r, this.near],
      'uSpark[0]': at, 'uSparkCol[0]': col, uSparks: all.length,
    }, [rays?.tex ?? d.noise]);
    d.blend('add');
    this.quads.draw();
    return true;
  }
}
