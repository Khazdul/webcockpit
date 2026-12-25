// Where things meet the ground: one picture over the whole map (DOTS a room)
// of the shade that lies round every house, wall and tree (r), of the light
// that falls out of windows and doors (g and b, and a second sheet), and of
// where the ground is paved (a). Laid down once, as soft spots.
//
// Houses light their lamps and go to bed at one of HOURS times. Each of them has
// a sheet of its own (g, b; r and g of `housed`), for the sheets are read between
// their dots: light may be, a number that says whose it is may not.

import { type GL, Mesh, Program, texture } from '../../gl';
import type { Slow } from '../../slow';
import { gridOf } from '../../style';
import { type World } from '../../world';

export const DOTS = 6;
/** x, y, turned, half its length, half its width; what (SPOT), how much, whose. */
export const SPOT_EACH = 8;
export const SPOT = { BOX: 0, ROUND: 1, POOL: 2, PAVED: 3, GLOW: 4 } as const;

export const HOURS = 4;
/** Which of them a house keeps: 0 is up all night (a fifth, and every street lamp and hearth: 1). `awake` in glsl.ts says the same. */
export function hoursOf(seed: number): number {
  const k = Math.floor(seed * 255 + 0.5), h = (k * 7) % 15;
  return k > 250 || h < 3 ? 0 : 1 + (h % 3);
}
/** How lit each of them is. lamp: how much lamps are lit at all; late: how far the night has gone (both 0..1). */
export function hours(lamp: number, late: number): [number, number, number, number] {
  const step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const up = (from: number, bed: number): number => step(from, from + 0.12, lamp) * (1 - step(bed, bed + 0.1, late));
  return [up(0.05, 2), up(0.36, 0.28), up(0.15, 0.44), up(0.26, 0.6)];
}

const VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aI;
layout(location = 2) in vec4 aJ;
uniform vec4 uGrid;
out vec2 vAt;
out vec2 vP;
flat out vec4 vI;
flat out vec2 vHalf;
void main() {
  vec2 h = vec2(aI.w, aJ.x);
  float rim = aJ.y < 0.5 ? 0.34 : 0.0;
  vec2 q = aAt * (h + rim);
  float c = cos(aI.z), s = sin(aI.z);
  vP = aI.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vAt = q;
  vHalf = h;
  vI = vec4(aJ.y, aJ.z, aJ.w, rim);
  gl_Position = vec4((vP - uGrid.xy) / uGrid.zw * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
in vec2 vP;
flat in vec4 vI;
flat in vec2 vHalf;
uniform float uSheet;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Light goes to the sheet of its house's hours.
vec4 lit(float much) {
  int h = int(vI.z + 0.5);
  if (uSheet > 0.5) return vec4(h == 2 ? much : 0.0, h == 3 ? much : 0.0, 0.0, 0.0);
  return vec4(0.0, h == 0 ? much : 0.0, h == 1 ? much : 0.0, 0.0);
}
void main() {
  int k = int(vI.x + 0.5);
  o = vec4(0.0);
  if (k == ${SPOT.BOX}) {
    float d = length(max(abs(vAt) - vHalf, 0.0));
    o.r = vI.y * pow(max(0.0, 1.0 - d / 0.34), 2.2);
  } else if (k == ${SPOT.ROUND}) {
    float r = length(vAt / vHalf);
    o.r = vI.y * pow(max(0.0, 1.0 - r), 1.3);
  } else if (k == ${SPOT.POOL}) {
    // From the window outwards (y from +1 to -1): narrow and bright, then wide and weak.
    float t = 0.5 - 0.5 * vAt.y / vHalf.y;
    float w = abs(vAt.x) / vHalf.x / mix(0.42, 1.0, t);
    o = lit(vI.y * smoothstep(1.0, 0.25, w) * smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.6));
  } else if (k == ${SPOT.GLOW}) {
    float r = length(vAt / vHalf);
    o = lit(vI.y * pow(max(0.0, 1.0 - r), 1.8));
  } else {
    // (Elves' courts have round corners.)
    vec2 q = abs(vAt) / vHalf;
    float e = vI.z > 0.5 ? pow(dot(q * q * q, q * q * q), 1.0 / 6.0) : max(q.x, q.y);
    float w = smoothstep(1.0, 0.72, e + 0.42 * (noise(vP * 3.1) - 0.5) + 0.2 * (noise(vP * 9.0) - 0.5));
    o.a = vI.z > 0.5 ? (w > 0.02 ? 0.5 + 0.5 * w * vI.y : 0.0) : 0.5 * w * vI.y;
  }
}`;

export class Touch {
  tex: WebGLTexture | null = null;
  /** The light of those who keep the third and the fourth hours. */
  housed: WebGLTexture | null = null;
  private readonly prog: Program;
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'touch', VS, FS);
  }
  *make(o: World, spots: Float32Array): Slow {
    const { gl } = this;
    this.free();
    // (Of a light, whose it is becomes which hours they keep.)
    const later: number[] = [];
    for (let i = 0; i < spots.length; i += SPOT_EACH) {
      if (spots[i + 5] !== SPOT.POOL && spots[i + 5] !== SPOT.GLOW) continue;
      const h = (spots[i + 7] = hoursOf(spots[i + 7]!));
      if (h > 1) for (let j = 0; j < SPOT_EACH; j++) later.push(spots[i + j]!);
    }
    yield;
    while (!this.prog.done) yield true;
    this.tex = yield* this.sheet(o, spots, 0);
    this.housed = yield* this.sheet(o, new Float32Array(later), 1);
  }
  private *sheet(o: World, spots: Float32Array, which: number): Slow<WebGLTexture> {
    const { gl } = this;
    const tex = texture(gl, { w: o.w * DOTS, h: o.h * DOTS, inner: which ? gl.RG8 : gl.RGBA8, format: which ? gl.RG : gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.finish();
    yield;
    const quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4], [2, 4]]);
    quad.give(spots);
    yield;
    const each = 12000;
    for (let i = 0; i < quad.instances; i += each) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, o.w * DOTS, o.h * DOTS);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.blendEquation(gl.MAX);
      this.prog.use().set('uGrid', ...gridOf(o)).set('uSheet', which);
      quad.draw(i, Math.min(each, quad.instances - i));
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.finish();
      yield;
    }
    // (Smaller ones too: read as it is from high up it takes longer than all the rest of the ground.)
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    quad.dispose();
    gl.deleteFramebuffer(fbo);
    return tex;
  }
  free(): void {
    for (const t of [this.tex, this.housed]) if (t) this.gl.deleteTexture(t);
    this.tex = this.housed = null;
  }
  dispose(): void {
    this.free();
    this.prog.dispose();
  }
}
