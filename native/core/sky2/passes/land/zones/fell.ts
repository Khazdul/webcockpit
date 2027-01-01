// Mountains as they are seen through much air, and the steep sides of a dale: soft against the sky, in few tones. For the zones that have them.

import { ALP } from '../alp';
import type { Shape, Thing } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** alp.ts, and as a mountain is seen through much air: its edge goes out into the sky, its snow is no light and its rock no black. more[2]: how much so; more[3]: how much of the sky comes through its height. */
export const fell = (kind: number): Shape => ({ kind, name: 'fell', glsl: `${ALP}
  vec3 fell() {
    vec3 c = alp(); if (vMore.z <= 0.0 || c.x <= 0.0) return c;
    // (What is far off dies away to both sides: its box is not seen.)
    c.x *= vMore.y > 0.0 ? 1.0 : smoothstep(0.94, 0.58, abs(q.x) / vBox.z);
    return vec3(mix(c.x, smoothstep(0.35, 1.0, c.x), vMore.z) * (1.0 - vMore.w * smoothstep(0.15, 0.9, q.y / vBox.w)), mix(c.y, 0.10 + 0.44 * c.y, vMore.z), 0.0);
  }` });
/** A side of a dale: flat land that falls steep down to the water. a: which way it falls (1: to the right), how light it is; b: as the ground's. */
export const bluff = (kind: number): Shape => ({ kind, name: 'bluff', glsl: `
  vec3 bluff() {
    float k = q.x / vBox.z * vA.x, seed = vHow.y, u = vB.w, X = q.x / u; float bend = k + (noise(vec2(q.y / vBox.w * 0.11, seed)).r - 0.5) * 0.10;
    float top = vBox.w * (1.0 - 0.72 * smoothstep(0.16, 0.42, bend) - 0.28 * smoothstep(0.38, 0.86, bend)) * smoothstep(-1.0, -0.7, k) * smoothstep(0.98, 0.80, k) * (0.90 + 0.22 * (noise(vec2(X * 0.0011, seed)).r - 0.5)) + (noise(vec2(X * 0.0060, seed)).g - 0.5) * 7.0 * u;
    float d = top - q.y, down = max(d, 0.0) / u; if (d < -4.0) return vec3(0.0);
    float v = 2.2 * log(1.0 + down * 0.03), n = noise(vec2(X * 0.0009 + seed, v * 0.30)).r, m = noise(vec2(X * 0.0060, v * 1.1 + seed)).g;
    return vec3(cov(d * 0.8) * smoothstep(0.98, 0.90, k), clamp(vA.y * (1.0 + (n - 0.5) * 0.9 + (m - 0.5) * 0.25) * smoothstep(-14.0, 6.0, down), 0.0, 0.76), 0.0);
  }` });

/** Summits whose foot is at `base`, `tall` px over it, `half` to each side; `at`: where the highest is. */
export const ranges = (kind: number) => (o: Drawn, d: { base: number; air: number; low: number; pool?: number; soft: number }, X: number, half: number, tall: number, seed: number, at: number, l: number, r: number, more: Partial<{ crag: number; snow: number; others: number; skirt: number; down: number; mirror: boolean; light: number; soft: number }> = {}): void => {
  const { u } = o, all = tall + (more.down ?? 90);
  o.things.push({
    kind, x: o.W - X * u, y: (d.base + (more.down ?? 90)) * u, half: half * u, tall: all * u, seed, soft: Math.max(0.6, d.soft * u), air: d.air, low: d.low, foot: d.base * u, pool: (d.pool ?? tall * 0.7) * u,
    a: [more.crag ?? 0.9, more.snow ?? 0.6, more.light ?? 1, at], b: [l, r, more.others ?? 0.6, more.skirt ?? 0.36], more: [0, 0, more.soft ?? 1, more.soft === 0 ? 0 : 0.42], ...(more.mirror ? { mirror: true } : {}),
  });
};
type Put = Pick<Thing, 'kind' | 'half' | 'tall' | 'seed'> & Partial<Thing>;
/** A crag that falls steep to the one side (1: to the right, -1: to the left), and with a long back to the other: a side of a gorge. */
export const crags = (kind: number) => (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number, side: number, steep: number, snow: number, more: Partial<Put> = {}): void => {
  o.put(d, X, y, { kind, half, tall, seed, a: [1, snow, side, side * 0.42], b: side > 0 ? [0.95, steep, 0.74, 0.42] : [steep, 0.95, 0.74, 0.42], more: [0, 0.3, 1, 0.26], ...more });
};
