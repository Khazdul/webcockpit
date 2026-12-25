// The sun's shadows: the land seen from the sun, as depths. Made for a part of
// the land larger than the picture and kept until the camera leaves it or the
// sun has moved, so that a still picture and most steps cost nothing.

import { type GL } from '../gl';

/** Seconds a shadow is kept while the view moves. */
const KEEP = 0.15;
/** The sun has turned a twentieth of a degree (1 - its cosine): the end of a long shadow has gone a fifth of a dot. */
const TURNED = 3.8e-7;

export const SHADOW_GLSL = /* glsl */ `
uniform highp sampler2DShadow uShadow;
uniform mat4 uSun;
uniform float uShade; // a dot of the shadow, in rooms
float sunAt(vec3 p, vec3 n) {
  vec4 s = uSun * vec4(p + n * (0.02 + uShade * 1.5), 1.0);
  vec3 q = s.xyz * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0)))) return 1.0;
  q.z -= 0.0006;
  vec2 e = 1.0 / vec2(textureSize(uShadow, 0));
#if TAPS > 4
  // (Sixteen or nine looks, a square a little turned, so that a straight edge has as many shades as there are looks.)
  const int N = TAPS > 9 ? 4 : 3;
  float all = 0.0;
  for (int i = 0; i < N * N; i++) {
    vec2 o = (vec2(float(i % N), float(i / N)) - 0.5 * float(N - 1)) * (TAPS > 9 ? 1.5 : 1.2);
    all += texture(uShadow, q + vec3((o + o.yx * vec2(-0.3, 0.3)) * e, 0.0));
  }
  return all / float(N * N);
#else
  e *= 0.85;
  return (texture(uShadow, q + vec3(-e.x, -e.y * 0.4, 0.0)) + texture(uShadow, q + vec3(e.x * 0.4, -e.y, 0.0))
    + texture(uShadow, q + vec3(e.x, e.y * 0.4, 0.0)) + texture(uShadow, q + vec3(-e.x * 0.4, e.y, 0.0))) * 0.25;
#endif
}
`;

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export class Sun {
  readonly matrix = new Float32Array(16);
  readonly tex: WebGLTexture;
  private readonly sheet: number;
  private readonly fbo: WebGLFramebuffer;
  private has: (Box & { dir: readonly number[]; key: string; up: number; at: number; wide: number }) | null = null;
  private readonly leaning = new Float32Array(16);
  /** `matrix` for a land that stands up `up` times: the shadow may be of one that stood a little lower or higher. */
  for(up: number): Float32Array {
    this.leaning.set(this.matrix);
    const k = (this.has?.up ?? up) / up;
    for (let i = 8; i < 12; i++) this.leaning[i]! *= k;
    return this.leaning;
  }
  /** A dot of the shadow, in rooms. */
  dot = 0.01;
  box: Box = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

  /** `sheet`: dots each way. */
  constructor(private readonly gl: GL, sheet: number) {
    this.sheet = Math.min(sheet, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.sheet, this.sheet, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.drawBuffers([gl.NONE]);
  }

  /**
   * The shadow is to cover `b`, of a land that stands up `up` times; true: it must be drawn anew, and is bound for it.
   * `moving`: then one is kept a while that is only a little wrong, or a little coarse, and a new one is for a larger part.
   * `sways`: something in it moves by itself.
   */
  begin(b: Box, dir: readonly [number, number, number], top: number, key: string, up: number, moving: boolean, now: number, sways: boolean): boolean {
    const o = this.has;
    const late = moving && o && now - o.at < KEEP;
    const same = o && ((o.key === key && Math.abs(o.up - up) < 0.005) || late);
    // (Nor is one kept that was made for so much more of the land that its dots are too large here.)
    const wide = Math.max(b.maxX - b.minX, b.maxY - b.minY), fine = o && (o.wide <= wide * (moving ? 2 : 1.6) || late);
    const holds = o && fine && b.minX >= o.minX && b.maxX <= o.maxX && b.minY >= o.minY && b.maxY <= o.maxY;
    if (o && holds && same && !(sways && !late) && 1 - (dir[0] * o.dir[0]! + dir[1] * o.dir[1]! + dir[2] * o.dir[2]!) < (late ? 5e-5 : TURNED)) return false;
    if (!holds) {
      const grow = (moving ? 0.3 : 0.16) * wide;
      this.box = { minX: b.minX - grow, maxX: b.maxX + grow, minY: b.minY - grow, maxY: b.maxY + grow };
      this.size = [0, 0];
    }
    const { box } = this;
    this.has = { ...box, dir: [...dir], key, up, at: now, wide: box.maxX - box.minX > box.maxY - box.minY ? box.maxX - box.minX : box.maxY - box.minY };
    // The picture seen along the light: `u` across, `v` up.
    const l = Math.hypot(dir[0], dir[1]) || 1;
    const u = [-dir[1] / l, dir[0] / l, 0];
    const v = [-dir[2] * (dir[0] / l), -dir[2] * (dir[1] / l), l];
    const lim = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const x of [box.minX, box.maxX]) for (const y of [box.minY, box.maxY]) for (const z of [-1, top]) {
      const p = [x * u[0]! + y * u[1]!, x * v[0]! + y * v[1]! + z * v[2]!, -(x * dir[0] + y * dir[1] + z * dir[2])];
      for (let i = 0; i < 3; i++) [lim[i * 2], lim[i * 2 + 1]] = [Math.min(lim[i * 2]!, p[i]!), Math.max(lim[i * 2 + 1]!, p[i]!)];
    }
    const m = this.matrix;
    const middle = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
    [u, v, dir.map((d) => -d)].forEach((a, i) => {
      let [lo, hi] = [lim[i * 2]!, lim[i * 2 + 1]!];
      if (i < 2) {
        // As large dots as last time and one of their corners at the same place of the land: fitted anew each time, the edges of all shadows would crawl.
        const need = (hi - lo) * (1 + 4 / this.sheet), has = this.size[i]!;
        if (need > has || need < has * 0.8) this.size[i] = need * 1.04;
        const dot = this.size[i]! / this.sheet, at = middle[0]! * a[0]! + middle[1]! * a[1]!;
        const mid = at + Math.round(((lo + hi) / 2 - at) / dot) * dot;
        [lo, hi] = [mid - this.size[i]! / 2, mid + this.size[i]! / 2];
      }
      for (let k = 0; k < 3; k++) m[k * 4 + i] = (2 * a[k]!) / (hi - lo);
      m[12 + i] = -(hi + lo) / (hi - lo);
      m[i * 4 + 3] = 0;
    });
    m[15] = 1;
    this.dot = Math.max(...this.size) / this.sheet;
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.sheet, this.sheet);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    return true;
  }
  /** The sheet's width and height in rooms; 0: to be fitted. */
  private size: [number, number] = [0, 0];
  dispose(): void {
    this.gl.deleteTexture(this.tex);
    this.gl.deleteFramebuffer(this.fbo);
  }
}
