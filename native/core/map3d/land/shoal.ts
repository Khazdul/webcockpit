// Water that one can wade against water that one must swim. The map's own word for the first is SHALLOW, and all
// kinds of map go by it (Flat has a tile of its own for each). Where one can wade the bottom is seen, and stones
// stand up out of it, uneven and in many sizes, with a little foam about them; deep water is dark and whole.

import type { Slow } from '../slow';
import { T, type World, isWet } from '../world';

/** So many rows of the map at a time. */
const ROWS = 64;
/** By cell: how much of the water in it can be waded, 0..255. A room says so itself (`only`: which of those do; `room`: the rooms of another floor); a shore, a bridge and water that no room is in are as the rooms of water about them. */
export function* wadeOf(o: World, over: (r: number) => boolean = () => false, only: (c: number) => boolean = () => true, room: Int32Array = o.room): Slow<Uint8Array> {
  const { w, h, map } = o;
  const wade = new Uint8Array(w * h);
  /** 0: nobody has said; 1: its room has; 2, 3: its neighbours. */
  const from = new Uint8Array(w * h);
  /** Those that the last round gave a word. */
  let edge: number[] = [];
  for (let j = 0; j < h; j++) {
    if (j % ROWS === ROWS - 1) yield;
    tell(j * w, (j + 1) * w);
  }
  // (Functions of their own, and only what lies beside water: a map is four hundred thousand cells, and Parchment asks for each of its floors, twice.)
  function tell(a: number, b: number): void {
    for (let c = a; c < b; c++) {
      const r = room[c]!;
      if (r < 0 || !isWet(map.terrain[r]!) || (over(r) && map.terrain[r] !== T.SHALLOW)) continue;
      from[c] = 1;
      edge.push(c);
      if (map.terrain[r] === T.SHALLOW && only(c)) wade[c] = 255;
    }
  }
  // (Those beside it weigh more than those at its corners.)
  const by = [w, -w, 1, -1, w + 1, w - 1, 1 - w, -1 - w];
  function spread(a: number, b: number, go: number, next: number[]): void {
    for (let k = a; k < b; k++) for (const to of by) {
      const c = edge[k]! + to;
      if (c <= w || c >= w * (h - 1) - 1 || from[c]) continue;
      let sum = 0, n = 0;
      for (let q = 0; q < 8; q++) {
        const s = from[c + by[q]!]!;
        if (s === 0 || s > go) continue;
        const much = q < 4 ? 2 : 1;
        sum += wade[c + by[q]!]! * much;
        n += much;
      }
      wade[c] = sum / n;
      from[c] = go + 1;
      next.push(c);
    }
  }
  for (let go = 1; go < 3; go++) {
    const next: number[] = [];
    for (let k = 0; k < edge.length; k += 4096) {
      yield;
      spread(k, Math.min(edge.length, k + 4096), go, next);
    }
    edge = next;
  }
  return wade;
}

/** They lie in shoals: many here, few there. */
export const SHOALS_GLSL = /* glsl */ `float shoals(vec2 p) { return 0.5 + 0.5 * sin(p.x * 1.9 + 2.0 * sin(p.y * 0.9)) * sin(p.y * 1.6 + 1.7 * sin(p.x * 1.1 + 2.0)); }
// Four numbers that look like chance, of a whole pair (after D. Hoskins).
vec4 lots(vec2 i) { vec4 q = fract(i.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }`;
/**
 * The stones in water that is waded. p: where (rooms), way: which way it runs, much: how many (0..1), jag: a noise, -0.5..0.5.
 * Who draws them says how much of the water can be waded somewhere: `float wadeAt(vec2 p)`, 0..1; it is asked at a stone's middle, so that none is cut.
 * x: is a stone there; y: how far up on it, 0 at the water, 1 on its top; z: foam about it; w: which stone (0..1). lean: how it slopes.
 */
export const SHOAL_GLSL = /* glsl */ `
${SHOALS_GLSL}
vec4 shoalStones(vec2 p, vec2 way, float much, vec2 jag, float px, out vec2 lean) {
  vec4 is = vec4(0.0);
  lean = vec2(0.0);
  if (much < 0.02) return is;
  // (Three sizes, the small ones lie turned another way: no rows. From high up only the large are seen.)
  for (int layer = 0; layer < 3; layer++) {
    float size = layer == 0 ? 0.36 : layer == 1 ? 0.19 : 0.095, seen = layer == 0 ? 1.0 : layer == 1 ? smoothstep(14.0, 30.0, px) : smoothstep(45.0, 90.0, px);
    if (seen <= 0.0) continue;
    mat2 turn = layer == 0 ? mat2(0.89, 0.46, -0.46, 0.89) : layer == 1 ? mat2(0.34, 0.94, -0.94, 0.34) : mat2(0.71, -0.70, 0.70, 0.71);
    vec2 q = turn * p / size + float(layer) * 13.7, i0 = floor(q - 0.5);
    float aa = 0.8 / (px * size);
    for (int j = 0; j < 4; j++) {
      vec2 i = i0 + vec2(j & 1, j >> 1);
      vec4 lot = lots(i);
      if (lot.z > much) continue;
      vec2 d = q - i - 0.5 - (lot.xy - 0.5) * 0.7;
      // Longer than it is wide, and worn unevenly.
      float a = lot.w * 6.2832, r = mix(0.10, 0.30, fract(lot.z * 57.3) * fract(lot.w * 31.7 + 0.3) + 0.25 * lot.y);
      vec2 along = vec2(cos(a), sin(a)), e = vec2(dot(d, along), dot(d, vec2(-along.y, along.x)) * (1.25 + 0.6 * lot.x)) / r;
      float far = length(e);
      if (far > 2.4) continue;
      vec2 mid = p - d * turn * size;
      if (lot.z > much * (layer == 0 ? 0.35 + 0.65 * shoals(mid) : 0.2 + 0.8 * shoals(mid)) * smoothstep(0.35, 0.65, wadeAt(mid))) continue;
      vec2 u = e / max(far, 1e-3);
      far += 0.10 * (4.0 * u.x * u.x * u.x - 3.0 * u.x) + 0.09 * (4.0 * u.y * u.y * u.y - 3.0 * u.y) * (lot.y - 0.5) * 2.0 + 0.30 * jag.x;
      float on = smoothstep(1.0 + aa / r, 1.0 - aa / r, far) * seen;
      // (The foam lies about it and is drawn out down the stream.)
      float below = dot(turn * way, d) / r, lace = smoothstep(1.7 + 0.8 * max(0.0, below) * length(way), 1.0, far) * smoothstep(-0.16, 0.14, jag.y + 0.12 * below) * seen;
      is.z = max(is.z, lace);
      if (on > is.x) {
        is = vec4(on, smoothstep(1.0, 0.45, far), is.z, fract(lot.x * 7.3 + lot.y * 3.1));
        lean = (d / r) * turn * smoothstep(0.35, 1.0, far);
      }
    }
  }
  return is;
}
`;
