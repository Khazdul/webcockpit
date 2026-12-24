// Small soft things in the air over the panes: drops that spring from an edge,
// snow that falls off one, dust. They fall by their weight and are gone.

import { Program, Quads, type Value } from './gl';
import type { Draw } from './pass';

const VERT = `
layout(location=0) in vec4 aAt;    // x, y, half its length, half its width
layout(location=1) in vec4 aCol;   // premultiplied; alpha under the colour adds light
layout(location=2) in float aTurn;
out vec2 q; flat out vec4 c;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.6;
  vec2 r = aAt.zw + 0.7 / uScale;
  float s = sin(aTurn), k = cos(aTurn);
  vec2 v = q * r; v = vec2(v.x * k - v.y * s, v.x * s + v.y * k);
  c = aCol * min(1.0, (aAt.w + 0.35) / r.y);
  gl_Position = vec4((aAt.xy + v) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAG = 'in vec2 q; flat in vec4 c; void main() { o = c * exp(-dot(q, q) * 1.7) * smoothstep(1.6, 1.2, max(abs(q.x), abs(q.y))); }';

export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  /** How bright; how long it is drawn by its speed (0: round). */
  a: number;
  long: number;
  /** px/s² downwards; how much the air holds it, a second. */
  weight: number;
  drag: number;
}

export class Bits {
  readonly all: Bit[] = [];
  private readonly quads = new Quads([4, 4, 1], 256);
  private readonly prog = new Program('bits', FRAG, VERT);
  constructor(private readonly most = 360) {}

  add(b: Partial<Bit> & Pick<Bit, 'x' | 'y'>): void {
    if (this.all.length < this.most) this.all.push({ vx: 0, vy: 0, r: 0.8, age: 0, life: 0.5, a: 1, long: 0, weight: 900, drag: 0, ...b });
  }
  step(dt: number, wind = 0): void {
    let n = 0;
    for (const b of this.all) {
      b.age += dt;
      if (b.age >= b.life) continue;
      const k = Math.exp(-b.drag * dt);
      b.vx = wind + (b.vx - wind) * k;
      b.vy = b.vy * k + b.weight * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      this.all[n++] = b;
    }
    this.all.length = n;
  }
  draw(d: Draw, color: readonly [number, number, number], solid = 0.6, band: (x: number) => number = () => 1): void {
    if (!this.all.length) return;
    this.quads.clear();
    for (const b of this.all) {
      const u = b.age / b.life;
      const a = b.a * Math.min(1, u * 8) * (1 - u * u) * band(b.x);
      if (a < 0.004) continue;
      const v = Math.hypot(b.vx, b.vy);
      this.quads.push(b.x, b.y, b.r + b.long * v, b.r, color[0] * a, color[1] * a, color[2] * a, a * solid, Math.atan2(b.vy, b.vx));
    }
    this.prog.use(d, {} as Record<string, Value>);
    this.quads.draw();
  }
}
