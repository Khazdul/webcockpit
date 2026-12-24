// A place one stands in, as a thing with depth: a cave or a room is worked out
// once (a ray a pixel, in small boxes over many frames, so that no frame waits),
// into two pictures that say how its walls lie, how far off they are and what
// they are of. From then on every frame only lights them: a flame that
// moves costs a few reads a pixel, not a cave. The places seen last are kept.

import { type Draw } from './pass';
import { Program, type Target, type Value, free, full, target } from './gl';

/** The camera all stages share: where its middle is (shares of the window), and its focal length (shares of the width). */
export const LENS = [0.6, 0.44, 0.62] as const;

/** For every shader that reads a stage. `code` is the depth's place in a byte. */
export const LENS_GLSL = `
uniform vec3 uLens;
vec3 dirAt(vec2 p) { vec2 q = (p / uSize - uLens.xy) * uSize / (uLens.z * uSize.x); return normalize(vec3(q.x, -q.y, 1.0)); }
vec2 placeOf(vec3 q) { return uLens.xy * uSize + vec2(q.x, -q.y) / max(q.z, 0.05) * uLens.z * uSize.x; }
float code(float t) { return t / (t + 6.0); }
float uncode(float c) { return 6.0 * c / max(1.0 - c, 0.02); }
// (Turned to us is the middle of the square: there it may be read between its px.)
vec2 oct(vec3 n) { n.z = -n.z; n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 e = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return e * 0.5 + 0.5; }
vec3 unoct(vec2 e) { e = e * 2.0 - 1.0; vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.0); n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t); n.z = -n.z; return normalize(n); }
`;

/** What `map` of a stage's GLSL stands on: a noise in space, cheap enough for a hundred steps a pixel. */
const SOLID = `
// One read of the noise in space is five octaves of it, the coarsest of one a unit (../noise.ts).
float fbm(vec3 p) { return textureLod(uVolume, p * 0.25, 0.0).a; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
`;

const MARCH = `
uniform float uPart;
void main() {
  vec3 rd = dirAt(P);
  float t = 0.05, d = 0.0;
  for (int i = 0; i < 130; i++) { d = map(rd * t); if (d < 0.0015 * t || t > FAR) break; t += d * 0.72; }
  t = min(t, FAR);
  vec3 p = rd * t;
  float e = 0.0025 * t + 0.004;
  vec3 n = normalize(vec3(1, -1, -1) * map(p + vec3(e, -e, -e)) + vec3(-1, -1, 1) * map(p + vec3(-e, -e, e)) + vec3(-1, 1, -1) * map(p + vec3(-e, e, -e)) + vec3(1) * map(p + e));
  if (uPart < 0.5) {
    float ao = 0.0, k = 1.0;
    for (int i = 1; i <= 6; i++) { float s = 0.05 * float(i * i) * (0.6 + 0.12 * t); ao += (s - map(p + n * s)) / s * k; k *= 0.72; }
    o = vec4(oct(n), code(t), t >= FAR ? 0.0 : sat(1.0 - ao * 0.36));
  } else {
    // What the flame sees of it, softly: it is no point.
    vec3 q = p + n * 0.02 * (1.0 + t), l = FLAME - q; float far = length(l), s = 0.03, open = 1.0; l /= far;
    for (int i = 0; i < 48; i++) { float h = map(q + l * s); open = min(open, 0.5 + 0.5 * h / (0.09 * s + 0.004)); if (open < 0.0 || s > far) break; s += clamp(h, 0.03, 0.7); }
    open = sat(open); open = open * open * (3.0 - 2.0 * open);
    o = vec4(open, what(p, n));
  }
}`;

export interface Stage {
  /** The same name is the same stage. */
  id: string;
  /** `float map(vec3 p)`: how far from `p` to the nearest wall; `vec3 what(vec3 p, vec3 n)`: of what it is there (two bytes, the pass's own); FAR; FLAME, where the light hangs. */
  glsl: string;
  values?: Readonly<Record<string, Value>>;
  /** Px of its pictures a logical px (0.5): 1 where there are thin things. */
  fine?: number;
}
interface Baked {
  id: string;
  how: Target;
  what: Target;
  done: number;
  used: number;
}

/** Boxes a stage is made in; as many a frame are drawn (tools set it so high that all is there at once). */
const ACROSS = 6;
const DOWN = 5;
export const pace = { boxes: 2 };
const KEEP = 4;

export class Stages {
  private readonly programs = new Map<string, Program>();
  private readonly kept: Baked[] = [];
  /** The stage when it is ready, else null: some more of it is made. Call it from `before`. */
  get(d: Draw, want: Stage): Baked | null {
    const { W, H } = d.s.geom;
    const k = want.fine ?? 0.5;
    const [w, h] = [Math.ceil(W * k), Math.ceil(H * k)];
    let b = this.kept.find((x) => x.id === want.id);
    if (b && (b.how.w !== w || b.how.h !== h)) {
      this.drop(b);
      b = undefined;
    }
    if (!b) {
      if (this.kept.length >= KEEP) this.drop(this.kept.reduce((a, x) => (x.used < a.used ? x : a)));
      b = { id: want.id, how: target(w, h, k), what: target(w, h, k), done: 0, used: 0 };
      this.kept.push(b);
    }
    b.used = d.no;
    const all = ACROSS * DOWN * 2;
    if (b.done >= all) return b;
    let p = this.programs.get(want.glsl);
    if (!p) this.programs.set(want.glsl, (p = new Program(`stage ${want.id}`, `${LENS_GLSL}${SOLID}${want.glsl}${MARCH}`)));
    d.blend('none');
    for (let n = 0; n < pace.boxes && b.done < all; n++, b.done++) {
      const i = b.done >> 1;
      d.into(b.done & 1 ? b.what : b.how);
      p.use(d, { ...want.values, uLens: LENS, uPart: b.done & 1 });
      const [bw, bh] = [w / k / ACROSS, h / k / DOWN];
      full(d.to, [(i % ACROSS) * bw, Math.floor(i / ACROSS) * bh, bw, bh]);
    }
    return b.done >= all ? b : null;
  }
  private drop(b: Baked): void {
    free(b.how);
    free(b.what);
    this.kept.splice(this.kept.indexOf(b), 1);
  }
}
