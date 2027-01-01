// How high the mist lies when it gathers: over the hollows of the land and
// along its rivers, about at the ground on a plain, and under the feet of the
// mountains. One height a cell, that a shader reads between.

import { type GL, texture } from '../../gl';
import type { Slow } from '../../slow';
import type { Dark } from '../dim';
import { T, type World, isWet } from '../../world';

/** Blurs `a` (w x h) with a box of 2 r + 1 cells, along one way, into `out`. */
function box(a: Float32Array, out: Float32Array, n: number, lines: number, step: number, line: number, r: number): void {
  for (let l = 0; l < lines; l++) {
    const o = l * line;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += a[o + Math.min(n - 1, Math.max(0, i)) * step]!;
    for (let i = 0; i < n; i++) {
      out[o + i * step] = sum / (2 * r + 1);
      sum += a[o + Math.min(n - 1, i + r + 1) * step]! - a[o + Math.max(0, i - r) * step]!;
    }
  }
}
function* soft(a: Float32Array, w: number, h: number, r: number): Slow<Float32Array> {
  const b = new Float32Array(a.length);
  for (let k = 0; k < 2; k++) {
    box(a, b, w, h, 1, w, r);
    yield;
    box(b, a, h, w, w, 1, r);
    yield;
  }
  return a;
}
export function* hollows(o: Pick<World, 'w' | 'h' | 'corner' | 'kind'>): Slow<Float32Array> {
  const { w, h, corner } = o;
  const high = new Float32Array(w * h);
  const river = new Float32Array(w * h);
  const wood = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    if (y % 64 === 0) yield;
    for (let x = 0; x < w; x++) {
      const c = y * (w + 1) + x;
      // (Mountains beside a valley do not fill it to the brim.)
      high[y * w + x] = Math.min(2.4, (corner[c]! + corner[c + 1]! + corner[c + w + 1]! + corner[c + w + 2]!) / 4);
      river[y * w + x] = isWet(o.kind[y * w + x]!) ? 1 : 0;
      wood[y * w + x] = o.kind[y * w + x] === T.FOREST ? 1 : 0;
    }
  }
  const mean = yield* soft(high, w, h, 5);
  const near = yield* soft(river, w, h, 2);
  // (It stays longest among trees.)
  const among = yield* soft(wood, w, h, 1);
  for (let i = 0; i < mean.length; i++) mean[i]! += Math.max(0.42 * Math.min(1, near[i]! * 1.8), 0.24 * among[i]!);
  return mean;
}
/** The height (red, read between the cells) and what of a cell is dark (../dim.ts, green and blue, read of the cell itself): one picture, for the ground's programs have no unit left. */
export function hollowTexture(gl: GL, o: Pick<World, 'w' | 'h'>, high: Float32Array, dark: Pick<Dark, 'sides' | 'veil'>): WebGLTexture {
  const data = new Float32Array(high.length * 4);
  for (let c = 0; c < high.length; c++) data[c * 4] = high[c]!, data[c * 4 + 1] = dark.sides[c]!, data[c * 4 + 2] = dark.veil[c]!;
  return texture(gl, { w: o.w, h: o.h, inner: gl.RGBA16F, format: gl.RGBA, type: gl.FLOAT, data });
}
