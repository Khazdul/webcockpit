// Dust in the sun's rays, now and then on a summer's day (rays.ts): behind the text and the glass.

import { type Draw, type Pass, SLOW } from '../pass';
import { Quads, later } from '../gl';
import type { SkyState } from '../state';
import type { Planner } from '../planner';

const DUST_V = `
layout(location=0) in vec4 aAt;     // x, y, size (px), of its own
uniform sampler2D uRays;
uniform float uK;
out vec2 q; flat out float k;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 2.6;
  float ray = textureLod(uRays, aAt.xy / uSize, 0.0).r;
  // Each turns, and flashes when it lies right for the sun.
  float turn = 0.5 + 0.5 * sin(uTime * (0.7 + aAt.w) + aAt.w * 40.0);
  // (A little of it is seen between the rays as well.)
  float z = max(aAt.z, 0.62 / uScale);
  k = uK * (0.30 + 0.60 * smoothstep(0.05, 0.7, ray)) * (0.25 + 0.75 * pow(turn, 3.0)) * shown(aAt.xy) * mix(1.0, aAt.z / z, 0.6);
  gl_Position = k < 0.004 ? vec4(2.0) : vec4((aAt.xy + q * z) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const DUST = `
in vec2 q; flat in float k;
uniform vec3 uCol;
void main() { float a = exp(-dot(q, q) * 1.1) * k; o = vec4(uCol * a, a * 0.4); }`;

const MOTES = 750;

export class Dust implements Pass {
  readonly id = 'dust';
  private readonly prog = later('dust', DUST, DUST_V, ['uRays']);
  private motes: Quads | null = null;
  private readonly at = new Float32Array(MOTES * 4);
  private much = 0;
  private sunny = 0;
  constructor(private readonly plan: Planner) {}

  step(s: SkyState, dt: number): void {
    // (Not in a sunrise or a sunset: the owner, 2026-12-27.)
    if (this.plan.has('dust')) this.sunny = 16;
    this.sunny -= dt;
    const to = s.out * (1 - s.mix.rain) * (1 - s.mix.snow) * (1 - s.mix.fog) * (this.sunny > 0 && !s.turn ? 1 : 0);
    this.much += (to - this.much) * Math.min(1, dt * 0.8);
    if (this.much > 0.01) this.fly(s, dt);
  }
  private fly(s: SkyState, dt: number): void {
    const { W, H } = s.geom;
    const a = this.at;
    const r = Math.random;
    const T = s.T;
    for (let i = 0; i < MOTES * 4; i += 4) {
      if (!a[i + 2]) [a[i], a[i + 1], a[i + 2], a[i + 3]] = [W * (0.42 + 0.58 * r()), H * r() * 0.92, 0.4 + 0.5 * r() ** 3, r()];
      const o = a[i + 3]!;
      a[i]! += (s.wind.v * 0.22 * (0.5 + o) + Math.sin(T * 0.31 + o * 50) * 5) * dt;
      a[i + 1]! += (Math.cos(T * 0.27 + o * 70) * 5 - 1.5) * dt;
      if (a[i]! < W * 0.4) a[i]! += W * 0.6;
      if (a[i + 1]! < 0) a[i + 1]! += H * 0.92;
    }
  }

  wants(): number {
    return this.much > 0.01 ? SLOW : 0;
  }
  back(d: Draw): void {
    const { rays } = d.left;
    const prog = this.prog.get();
    if (!rays || !prog || this.much <= 0.01) return;
    const q = (this.motes ??= new Quads([4], MOTES));
    q.clear();
    for (let i = 0; i < MOTES * 4; i += 4) q.push(this.at[i]!, this.at[i + 1]!, this.at[i + 2]!, this.at[i + 3]!);
    d.blend('over');
    prog.use(d, { uK: this.much * 0.85, uCol: d.s.sun.color.map((c) => 0.35 + 0.65 * c) }, [rays.tex]);
    q.draw();
  }
}
