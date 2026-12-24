// Frost flowers: fern after fern of ice from a pane's corner, drawn once on
// the processor as a picture of when each place freezes (red: 0 first, 1
// last or never) and how thick the ice is there (green). The pass lets them
// grow by comparing the first with the cold (passes/glass.ts). Pure.

export interface Frost {
  n: number;
  /** RGBA, `n` × `n`; the corner is at 0, 0. */
  data: Uint8Array;
}
export function growFrost(n: number, seed: number): Frost {
  const work = grow(n, seed);
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}
/** The same, a stem at a time. */
export function* grow(n: number, seed: number): Generator<void, Frost> {
  let s = seed;
  const R = (a = 0, b = 1): number => a + ((b - a) * ((s = (s * 16807) % 2147483647) / 2147483647));
  const at = new Float32Array(n * n).fill(1);
  const thick = new Float32Array(n * n);
  /** A soft stroke; the ice comes from its first end. */
  const stroke = (x0: number, y0: number, x1: number, y1: number, w: number, t0: number, t1: number, k: number): void => {
    const m = w + 1.2;
    const [ax, bx, ay, by] = [Math.min(x0, x1) - m, Math.max(x0, x1) + m, Math.min(y0, y1) - m, Math.max(y0, y1) + m];
    const [dx, dy] = [x1 - x0, y1 - y0];
    const l2 = dx * dx + dy * dy || 1;
    for (let y = Math.max(0, Math.floor(ay)); y <= Math.min(n - 1, by); y++) for (let x = Math.max(0, Math.floor(ax)); x <= Math.min(n - 1, bx); x++) {
      const u = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2));
      const d = Math.hypot(x - x0 - dx * u, y - y0 - dy * u);
      const c = Math.max(0, Math.min(1, w + 0.6 - d)) * k;
      if (c <= 0) continue;
      const i = y * n + x;
      if (c > 0.12) at[i] = Math.min(at[i]!, t0 + (t1 - t0) * u);
      thick[i] = Math.max(thick[i]!, c);
    }
  };
  const PACE = 1 / (n * 1.25);
  /** A stem that bends a little, with side stems in pairs, each with its own; as ferns and frost are made. */
  const stem = (x: number, y: number, a: number, len: number, depth: number, t: number): void => {
    const bend = R(-0.9, 0.9) / len;
    const step = depth === 0 ? 5 : depth === 1 ? 3.6 : 2.6;
    const open = 0.92 + R(-0.1, 0.1);
    let side = 0;
    for (let d = 0; d < len; d += step) {
      const u = d / len;
      const [nx, ny] = [x + Math.cos(a) * step, y + Math.sin(a) * step];
      stroke(x, y, nx, ny, (depth === 0 ? 1.15 : depth === 1 ? 0.6 : 0.3) * (1 - 0.6 * u), t, t + step * PACE, depth === 0 ? 1 : depth === 1 ? 0.8 : 0.55);
      [x, y, t] = [nx, ny, t + step * PACE];
      a += bend * step + R(-0.03, 0.03);
      if (t > 0.98 || x < -8 || y < -8 || x > n + 8 || y > n + 8) return;
      if (depth < 2 && u > 0.04) {
        const l = len * (depth === 0 ? 0.44 : 0.34) * Math.pow(1 - u, 0.8) * R(0.75, 1.1);
        if (l > 3) {
          // (Both sides, one a little behind the other.)
          if (side % 2 === 0 || depth === 1) stem(x, y, a + open, l, depth + 1, t + R(0, 0.01));
          if (side % 2 === 1 || depth === 1) stem(x, y, a - open, l, depth + 1, t + R(0, 0.01));
          side++;
        }
      }
    }
  };
  // They start along both edges, closest together and longest at the corner.
  for (let i = 0; i < 9; i++) {
    const u = (i / 9) ** 1.25;
    const along = u * n * 0.86;
    const len = n * (0.74 * (1 - u) ** 1.1 + 0.10) * R(0.75, 1.1);
    stem(along, 0, 1.05 - 0.55 * (1 - u) + R(-0.22, 0.22) + (i % 2 ? 0.35 : 0), len, 0, u * 0.42);
    stem(0, along, 0.52 + 0.55 * (1 - u) + R(-0.22, 0.22) - (i % 2 ? 0.35 : 0), len * R(0.8, 1.1), 0, u * 0.42);
    yield;
  }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    // A breath of rime between the stems, thickest at the irons.
    const rime = Math.max(0, 1 - Math.min(x, y) / (n * 0.10)) ** 2 * Math.max(0, 1 - Math.max(x, y) / (n * 0.95));
    data.set([Math.round(Math.min(at[i]!, 1) * 255), Math.round(Math.min(1, thick[i]!) * 255), Math.round(rime * 255), 255], i * 4);
  }
  return { n, data };
}
