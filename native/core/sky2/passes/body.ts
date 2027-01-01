// What happens to the character, over everything (category `body`): a stun
// jolts, and two pictures of the light come apart; bleeding out the world
// drains away behind it all (engine.ts, `uDrain`): no colour, less light, and
// along the edges an even glow in the heart's beat, stronger and quicker the nearer the end.
// The middle of the window stays clear of it.

import { type Draw, FAST, type Pass } from '../pass';
import { Program, full } from '../gl';
import type { SkyState } from '../state';
import { clamp, ease, sst } from '../../../../src/weather/worker/env';

const EDGE = `
uniform vec3 uStun;     // stunned (its slow pulse in it), the jolt's dark, the jolt's flare
uniform vec4 uJolt;     // where it throws the picture (px), how far the two are apart
uniform vec4 uHeart;    // there, dying, the beat now
void main() {
  vec2 p = P, u = p / uSize * 2.0 - 1.0;
  float r = length(u * vec2(0.92, 1.0)), n = noise(p * 0.0006 + vec2(uTime * 0.008, -uTime * 0.005)).r - 0.5;
  float a = 0.0; vec3 c = vec3(0.0);
  a = uStun.x * pow(smoothstep(0.55, 1.42, r + n * 0.10), 1.3);
  vec2 j = (p + uJolt.xy) / uSize * 2.0 - 1.0;
  a = max(a, uStun.y * pow(smoothstep(0.5, 1.42, length(j * vec2(0.92, 1.0))), 1.2));
  if (uStun.z > 0.002) {
    // Stars before the eyes: the same light twice, one cold and one warm.
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? 1.0 : -1.0; vec2 q = (p + (uJolt.xy + uJolt.zw) * s) / uSize * 2.0 - 1.0; vec2 e = abs(q);
      float l = smoothstep(0.95, 1.45, length(q)) * 0.95 + pow(max(smoothstep(0.82, 1.0, e.x), smoothstep(0.76, 1.0, e.y)), 2.0) * 0.4;
      l *= 0.55 + 0.9 * noise(q * 0.31 + s * 0.2).g;
      c += (i == 0 ? vec3(0.42, 0.66, 1.0) : vec3(1.0, 0.60, 0.26)) * l * uStun.z * 0.40;
    }
  }
  if (uHeart.x > 0.002) {
    // The heart: one even glow along the window's edges, as wide on every side, that swells with each beat and never quite goes out.
    // It is all there is to see of it at night and under a roof. (Never so much that a number under it cannot be read: least of all now.)
    vec2 e = min(p, uSize - p) / uSize.y;
    float near = exp(-e.x * e.x * 52.0), low = exp(-e.y * e.y * 52.0), w = near + low - near * low;
    // (Light alone, that covers nothing: laid over the panes as a veil it was milk, and took a third of the words' contrast.)
    c += vec3(0.175, 0.060, 0.080) * uHeart.x * w * (0.13 + 0.07 * uHeart.y + (0.40 + 0.40 * uHeart.y) * uHeart.z);
  }
  o = dithered(vec4(c, a));
}`;

export class Body implements Pass {
  readonly id = 'body';
  readonly inside = true;
  private readonly edge = new Program('body', EDGE);
  private stun = 0;
  private dying = 0;
  private hit = -1e9;
  private way = [1, 0];
  private heart = 0;
  private beat = 0;

  event(s: SkyState, name: string, data?: unknown): void {
    if (name !== 'position' || !s.cats.body || (data as { to?: string } | undefined)?.to !== 'stunned') return;
    this.hit = s.T;
    const a = s.random() * 2 * Math.PI;
    this.way = [Math.cos(a), Math.sin(a) * 0.6];
  }
  step(s: SkyState, dt: number): void {
    const pos = s.cats.body ? s.settled.position : 'standing';
    this.stun = ease(this.stun, pos === 'stunned' ? 1 : 0, dt, 0.8);
    this.dying = ease(this.dying, pos === 'dying' ? 1 : 0, dt, 1.2);
    if (s.mix.down > 0.004) {
      this.heart = (this.heart + dt / (2.2 - 0.5 * this.dying)) % 1;
      const h = this.heart;
      this.beat = Math.min(1, Math.exp(-(((h - 0.18) / 0.09) ** 2)) + 0.55 * Math.exp(-(((h - 0.42) / 0.10) ** 2)));
    } else [this.heart, this.beat] = [0, 0];
    [s.drain, s.beat] = [clamp(s.mix.down / 0.6, 0, 1) * (0.5 + 0.5 * this.dying), this.beat];
  }
  wants(s: SkyState): number {
    return s.T - this.hit < 3 || this.stun > 0.01 || s.mix.down > 0.004 ? FAST : 0;
  }

  front(d: Draw): boolean {
    const { s } = d;
    const { T } = s;
    const A = T - this.hit;
    const jolt = A < 3 ? Math.exp(-A / 0.16) * Math.cos(A * 2 * Math.PI * 9) : 0;
    const on = A < 3 ? sst(0, 0.025, A) : 0;
    const flare = on * (0.75 * Math.exp(-A / 0.22) + 0.14 * Math.exp(-A / 0.9) * (0.6 + 0.4 * Math.cos(A * 15)));
    const pulse = (0.5 + 0.5 * Math.sin((T * 2 * Math.PI) / 2.6)) ** 2;
    const apart = 3 + 26 * Math.exp(-A / 0.35);
    d.blend('over');
    this.edge.use(d, {
      uStun: [this.stun * (0.2 + 0.16 * pulse) * sst(0.6, 2.2, A), on * 0.55 * Math.exp(-A / 0.55), flare],
      uJolt: [this.way[0]! * 16 * jolt, this.way[1]! * 16 * jolt, this.way[0]! * apart, this.way[1]! * apart],
      uHeart: [clamp(s.mix.down / 0.6, 0, 1), this.dying, this.beat, 0],
    });
    full(d.to);
    return true;
  }
}
