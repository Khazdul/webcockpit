// The drawings of the parchment: peaks, hills, trees, houses and a compass
// rose, drawn once with a pen that is not quite steady into one sheet of
// 256 x 256 squares. Pure. Four parts a dot: the ink, the body (what stands in
// front of what), the wash of the side in shade, and what is red.

import { HANDS } from './hands';

export const CELL = 256;
export const COLS = 8;
export const ROWS = 12;
/** Where each kind begins, and how many there are. */
export const DRAWN = { peak: [0, 8], hill: [8, 4], fir: [12, 4], tree: [16, 4], house: [20, 6], town: [26, 3], reed: [29, 3], rose: [32, 1],
  // Each land its own (hands.ts).
  hole: [68, 3], hall: [71, 2], ruin: [73, 3], hut: [76, 2], logs: [78, 2], hold: [80, 2], den: [82, 2], keep: [84, 2], mallorn: [86, 2], flet: [88, 1], gnarl: [89, 3], birch: [92, 2], barrow: [94, 2] } as const;
const SIGNS = ['skull', 'mage', 'cleric', 'warrior', 'ranger', 'scout', 'guild', 'bed', 'sword', 'shield', 'mug', 'paw', 'purse', 'crown', 'quest', 'claws', 'attention', 'key', 'boat', 'horseshoe', 'wheel', 'letter', 'chest', 'drop', 'herb', 'apple', 'helm', 'rune',
  'stair', 'ladder', 'perch', 'flight', 'shaft', 'mouth'] as const;
export type SignName = (typeof SIGNS)[number];
/** The ways up and down (signs.ts) come last; their squares from this one on. */
export const WAYS_AT = 62;
/** The signs' squares (signs.ts). */
export const SIGN_AT = Object.fromEntries(SIGNS.map((n, i) => [n, 34 + i])) as Record<SignName, number>;
export type Drawn = keyof typeof DRAWN;

export type P = readonly [number, number];
export const INK = 0;
export const BODY = 1;
export const WASH = 2;
export const RED = 3;

/** Numbers that look like chance, the same every time. */
export const chance = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export class Pen {
  /** The square that is drawn. */
  data = new Uint8Array(0);
  cell = 0;
  /** What is still to be drawn, in small steps: the thread has other things to do. */
  readonly todo: (() => void)[] = [];
  r = chance(1);
  /** The next square; places in it are 0..1, y up from its foot. */
  begin(cell: number): void {
    this.cell = cell;
    this.data = new Uint8Array(CELL * CELL * 4);
    this.r = chance(cell * 7919 + 13);
  }
  private put(x: number, y: number, part: number, v: number): void {
    if (x < 3 || y < 3 || x >= CELL - 3 || y >= CELL - 3) return;
    const i = ((CELL - 1 - y) * CELL + x) * 4 + part;
    if (v * 255 > this.data[i]!) this.data[i] = v * 255;
  }
  /** A line through points, `width` in parts of the square; thin where the pen comes and goes. */
  line(pts: readonly P[], width: number, o: { ink?: number; part?: number; ends?: number; shake?: number } = {}): void {
    const { ink = 1, part = INK, ends = 0.45, shake = 0.004 } = o;
    const all: [number, number][] = [];
    const [a, b] = [this.r() * 9, this.r() * 9];
    let along = 0;
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1]!, pts[i]!];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n = Math.max(1, Math.ceil(l / Math.max(0.03, width * 0.3)));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const s = (along + l * t) * 38;
        all.push([p[0] + (q[0] - p[0]) * t + shake * Math.sin(s + a), p[1] + (q[1] - p[1]) * t + shake * Math.sin(s * 1.31 + b)]);
      }
      along += l;
    }
    const n = all.length - 1;
    const w = (t: number): number => (width * CELL * (ends + (1 - ends) * Math.min(1, 5 * Math.min(t, 1 - t))) * (0.85 + 0.3 * Math.sin(t * 17 + a) ** 2)) / 2;
    // (A broad one is dear: some pieces at a time.)
    const some = width > 0.1 ? 6 : 24;
    for (let from = 0; from < n; from += some) {
      this.todo.push(() => {
        for (let i = from; i < Math.min(n, from + some); i++) this.piece(all[i]!, all[i + 1]!, w(i / n), w((i + 1) / n), part, ink);
      });
    }
  }
  private piece(p: P, q: P, w0: number, w1: number, part: number, ink: number): void {
    const [ax, ay, bx, by] = [p[0] * CELL, p[1] * CELL, q[0] * CELL, q[1] * CELL];
    const m = Math.max(w0, w1) + 1;
    const [dx, dy] = [bx - ax, by - ay];
    const l2 = dx * dx + dy * dy || 1e-6;
    for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.max(ay, by) + m; y++) {
      for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.max(ax, bx) + m; x++) {
        const t = Math.min(1, Math.max(0, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / l2));
        const d = Math.hypot(x + 0.5 - ax - dx * t, y + 0.5 - ay - dy * t);
        const v = Math.min(1, Math.max(0, w0 + (w1 - w0) * t - d + 0.5));
        if (v > 0) this.put(x, y, part, v * ink);
      }
    }
  }
  /** Fills a form; a body hides the ink behind it. */
  fill(pts: readonly P[], part: number, v = 1): void {
    this.todo.push(() => this.fillNow(pts, part, v));
  }
  private fillNow(pts: readonly P[], part: number, v: number): void {
    const n = pts.length;
    const ys = pts.map((p) => p[1] * CELL);
    const cover = new Float32Array(CELL);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(CELL - 1, Math.max(...ys)); y++) {
      cover.fill(0);
      for (let s = 0; s < 4; s++) {
        const h = y + (s + 0.5) / 4;
        const xs: number[] = [];
        for (let i = 0; i < n; i++) {
          const [a, b] = [pts[i]!, pts[(i + 1) % n]!];
          const [ya, yb] = [a[1] * CELL, b[1] * CELL];
          if (ya > h !== yb > h) xs.push((a[0] + ((h - ya) / (yb - ya)) * (b[0] - a[0])) * CELL);
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          for (let x = Math.max(0, Math.floor(xs[i]!)); x < Math.min(CELL, xs[i + 1]!); x++) cover[x] = cover[x]! + (Math.min(x + 1, xs[i + 1]!) - Math.max(x, xs[i]!)) / 4;
        }
      }
      for (let x = 0; x < CELL; x++) {
        const c = cover[x]!;
        if (c <= 0) continue;
        if (part === BODY) {
          const i = ((CELL - 1 - y) * CELL + x) * 4;
          for (const k of [INK, WASH, RED]) this.data[i + k] = this.data[i + k]! * (1 - c);
        }
        this.put(x, y, part, c * v);
      }
    }
  }
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** One peak: its feet at x0 and x1, its top at (x, y). */
function peak(p: Pen, x0: number, x1: number, x: number, y: number, foot = 0.03): void {
  const { r } = p;
  const slope = (from: number, bend: number): [number, number][] => {
    const n = 8;
    const out: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const rough = i > 0 && i < n ? (r() - 0.5) * 0.05 : 0;
      out.push([mix(from, x, t) + rough * 0.5, mix(foot, y, t ** bend + (i > 0 && i < n ? rough + (i % 2 ? 0.02 : -0.015) : 0))]);
    }
    return out;
  };
  const left = slope(x0, 1.28);
  const right = slope(x1, 1.4);
  p.fill([...left, ...[...right].reverse()], BODY);
  // The ridge comes down from the top, this way and that.
  const ridge: [number, number][] = [[x, y]];
  const wide = x1 - x0;
  for (let i = 1; i <= 7; i++) {
    const t = i / 7;
    ridge.push([x + wide * (0.05 * t + (i % 2 ? 0.045 : -0.03) * (0.5 + t) + (r() - 0.5) * 0.03), mix(y, foot + 0.05 * y, t)]);
  }
  p.fill([...ridge, ...right], WASH, 0.85);
  p.line(ridge.slice(0, 6), 0.012, { ends: 0.3 });
  // The side in shade: strokes that fall from the ridge along the slope.
  const on = (line: readonly P[], h: number): number => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      if (a[1] >= h !== b[1] >= h) return a[0] + ((h - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
    }
    return h > y / 2 ? x : line.at(-1)![0];
  };
  const n = Math.round(9 + wide * 9);
  for (let i = 1; i < n; i++) {
    const h = mix(y, foot, (i - 0.3 + r() * 0.5) / n);
    const a = on(ridge, h);
    const b = on([...right].reverse(), h);
    const room = b - a;
    if (room < 0.015) continue;
    const go = room * (0.5 + 0.42 * r());
    const fall = go * (0.75 + 0.35 * r());
    p.line([[a + room * 0.05, h], [a + go * 0.55, h - fall * 0.42], [a + go, Math.max(foot, h - fall)]], 0.0085, { ends: 0.15, ink: 0.9 });
  }
  for (let i = 0; i < 4; i++) {
    const h = mix(y * 0.86, foot + 0.12 * y, (i + r() * 0.6) / 4);
    const a = on(ridge, h) - wide * (0.03 + 0.05 * r());
    const l = wide * (0.05 + 0.07 * r());
    if (a - l > on(left, h) + 0.01) p.line([[a, h], [a - l, h - l * (0.9 + r() * 0.5)]], 0.0075, { ends: 0.1, ink: 0.75 });
  }
  p.line(left, 0.012, { ends: 0.4 });
  p.line([...right].reverse(), 0.021, { ends: 0.4 });
}

function hill(p: Pen, x0: number, x1: number, h: number, foot: number): void {
  const { r } = p;
  const n = 14;
  const lean = 0.42 + r() * 0.16;
  const top: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = t < lean ? t / lean / 2 : 0.5 + (t - lean) / (1 - lean) / 2;
    top.push([mix(x0, x1, t), foot + h * Math.sin(Math.PI * u) ** 1.2]);
  }
  p.fill(top, BODY);
  p.fill(top.slice(Math.ceil(n * 0.6)), WASH, 0.6);
  for (let i = 0; i < 7; i++) {
    const k = Math.round(n * (0.5 + 0.062 * i));
    const [x, y] = top[k]!;
    const l = h * (0.22 + 0.3 * r());
    p.line([[x - 0.01, y - h * 0.09], [x + l * 0.18, y - h * 0.09 - l * 0.5], [x + l * 0.5, Math.max(foot, y - h * 0.09 - l)]], 0.0085, { ends: 0.1, ink: 0.85 });
  }
  p.line(top, 0.017, { ends: 0.25 });
}

function fir(p: Pen, x: number, foot: number, w: number, h: number): void {
  const { r } = p;
  const n = 5;
  const side = (s: number): [number, number][] => {
    const out: [number, number][] = [[x, foot + h]];
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const y = foot + h * (1 - 0.86 * t);
      out.push([x + s * w * 0.5 * t * (0.92 + 0.16 * r()), y - h * 0.02]);
      if (i < n) out.push([x + s * w * 0.27 * t, y + h * 0.035]);
    }
    return out;
  };
  const [a, b] = [side(-1), side(1)];
  p.line([[x, foot + h * 0.16], [x, foot]], 0.022, { ends: 0.9 });
  p.fill([...a, ...[...b].reverse()], BODY);
  p.fill([[x, foot + h], [x + w * 0.04, foot + h * 0.14], ...[...b].reverse()], WASH, 0.9);
  for (let i = 1; i <= 7; i++) {
    const t = i / 7.4;
    const y = foot + h * (1 - 0.84 * t);
    p.line([[x + w * 0.02, y + h * 0.05], [x + w * 0.42 * t, y]], 0.012, { ends: 0.2 });
  }
  p.line(a, 0.014, { ends: 0.6 });
  p.line(b, 0.022, { ends: 0.6 });
  p.line([a.at(-1)!, [x, foot + h * 0.11], b.at(-1)!], 0.014);
}

function tree(p: Pen, x: number, foot: number, w: number, h: number): void {
  const { r } = p;
  p.line([[x - w * 0.05, foot + h * 0.42], [x - w * 0.07, foot]], 0.015, { ends: 0.8 });
  p.line([[x + w * 0.05, foot + h * 0.42], [x + w * 0.08, foot]], 0.022, { ends: 0.8 });
  const n = 9;
  const cy = foot + h * 0.64;
  const crown: [number, number][] = [];
  const start = r() * 6;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => start + (k / n) * 2 * Math.PI) as [number, number];
    const m = 0.94 + 0.12 * r();
    // A lump of leaves: a small bow outwards.
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const f = m * (0.86 + 0.2 * Math.sin(Math.PI * t));
      const g = mix(a, b, t);
      crown.push([x + Math.cos(g) * w * 0.5 * f, cy + Math.sin(g) * h * 0.35 * f]);
    }
  }
  crown.push(crown[0]!);
  p.fill(crown, BODY);
  p.fill(crown.map(([u, v]) => [x + w * 0.12 + (u - x) * 0.76, cy - h * 0.05 + (v - cy) * 0.78] as const), WASH, 0.75);
  for (let i = 0; i < 6; i++) {
    const g = -1.15 + i * 0.33 + r() * 0.1;
    const f = 0.42 + 0.28 * r();
    const [u, v] = [x + Math.cos(g) * w * 0.5 * f, cy + Math.sin(g) * h * 0.35 * f];
    const s = w * 0.1;
    p.line([[u - s * 0.7, v + s * 0.2], [u, v - s * 0.5], [u + s * 0.9, v + s * 0.2]], 0.012, { ends: 0.2 });
  }
  p.line(crown, 0.019, { ends: 0.9 });
}

/** A house from its corner: the gable to the left, the roof's long side to the right. */
export function house(p: Pen, x: number, foot: number, w: number, h: number, o: { gable?: number; chimney?: boolean; red?: boolean } = {}): void {
  const { r } = p;
  const g = o.gable ?? 0.4;
  const eave = foot + h * 0.46;
  const [a, b, c] = [x, x + w * g, x + w];
  const top: P = [x + (w * g) / 2, foot + h];
  const far: P = [x + w - w * g * 0.32, foot + h * 0.97];
  const drop = foot + h * 0.05;
  if (o.chimney) {
    const u = mix(top[0], far[0], 0.62);
    const box: P[] = [[u, foot + h * 0.85], [u, foot + h * 1.16], [u + w * 0.09, foot + h * 1.16], [u + w * 0.09, foot + h * 0.85]];
    p.fill(box, BODY);
    p.line(box, 0.015, { ends: 0.8 });
  }
  p.fill([[a, foot], [b, foot], [c, drop], [c, eave], far, top, [a, eave]], BODY);
  p.fill([[b, eave], top, far, [c, eave]], o.red ? RED : WASH, o.red ? 0.9 : 0.8);
  p.fill([[b, foot], [b, eave], [c, eave], [c, drop]], WASH, 0.45);
  for (let i = 1; i < 8; i++) {
    const t = i / 8 + (r() - 0.5) * 0.03;
    const [u, v]: P = [mix(top[0], far[0], t), mix(top[1], far[1], t)];
    const e: P = [mix(b, c, t), eave];
    const m = 0.55 + 0.4 * r();
    p.line([[u, v], [mix(u, e[0], m), mix(v, e[1], m)]], 0.0095, { ends: 0.2, ink: 0.85 });
  }
  p.line([[a - w * 0.03, eave - h * 0.03], top, [b + w * 0.02, eave - h * 0.03]], 0.02, { ends: 0.7 });
  p.line([top, far, [c + w * 0.02, eave - h * 0.02]], 0.019, { ends: 0.7 });
  p.line([[b, eave], [c, eave]], 0.012);
  p.line([[a, eave], [a, foot], [b, foot], [b, eave]], 0.015, { ends: 0.8 });
  p.line([[b, foot], [c, drop], [c, eave]], 0.018, { ends: 0.8 });
  const d = (a + b) / 2;
  p.fill([[d - w * 0.055, foot], [d - w * 0.055, foot + h * 0.24], [d + w * 0.055, foot + h * 0.24], [d + w * 0.055, foot]], INK, 0.85);
  for (const t of [0.35, 0.7]) p.fill([[mix(b, c, t), foot + h * 0.2], [mix(b, c, t), foot + h * 0.33], [mix(b, c, t) + w * 0.06, foot + h * 0.33], [mix(b, c, t) + w * 0.06, foot + h * 0.2]], INK, 0.8);
}

export function tower(p: Pen, x: number, foot: number, w: number, h: number, pointed: boolean): void {
  const wall: P[] = [[x, foot], [x + w * 0.04, foot + h * 0.7], [x + w * 0.96, foot + h * 0.7], [x + w, foot]];
  p.fill(wall, BODY);
  p.fill([[x + w * 0.58, foot], [x + w * 0.58, foot + h * 0.7], [x + w * 0.96, foot + h * 0.7], [x + w, foot]], WASH, 0.85);
  for (let i = 1; i < 9; i++) p.line([[x + w * 0.62, foot + h * 0.074 * i], [x + w * 0.92, foot + h * 0.074 * i - 0.004]], 0.009, { ends: 0.2, ink: 0.8 });
  p.line(wall.slice(0, 2), 0.014, { ends: 0.8 });
  p.line(wall.slice(2), 0.022, { ends: 0.8 });
  if (pointed) {
    const roof: P[] = [[x - w * 0.14, foot + h * 0.68], [x + w * 0.5, foot + h], [x + w * 1.14, foot + h * 0.68]];
    p.fill(roof, BODY);
    p.fill([[x + w * 0.46, foot + h * 0.68], ...roof.slice(1)], RED, 0.9);
    p.line([...roof, roof[0]!], 0.018, { ends: 0.8 });
  } else {
    const [l, t, u] = [x - w * 0.1, foot + h * 0.7, w * 1.2];
    const crown: P[] = [[l, t]];
    for (let i = 0; i < 4; i++) crown.push([l + (u * i) / 4 + (i ? u * 0.06 : 0), t + h * 0.14], [l + (u * (i + 0.62)) / 4, t + h * 0.14], [l + (u * (i + 0.62)) / 4, t + h * 0.08], [l + (u * (i + 1)) / 4 + u * 0.06 * (i < 3 ? 1 : -1), t + h * 0.08]);
    crown.push([l + u, t]);
    p.fill(crown, BODY);
    p.line([...crown, crown[0]!], 0.015, { ends: 0.8 });
  }
  p.fill([[x + w * 0.28, foot + h * 0.42], [x + w * 0.28, foot + h * 0.52], [x + w * 0.42, foot + h * 0.52], [x + w * 0.42, foot + h * 0.42]], INK, 0.85);
}

function rose(p: Pen): void {
  const c = 0.5;
  const at = (a: number, r: number): [number, number] => [c + Math.sin(a) * r * 0.87, 0.46 + Math.cos(a) * r * 0.87];
  const ring = (r: number, w: number): void => p.line(Array.from({ length: 65 }, (_, i) => at((i / 64) * 2 * Math.PI, r)), w, { ends: 1, shake: 0.0015 });
  ring(0.33, 0.006);
  ring(0.315, 0.004);
  for (let i = 0; i < 64; i++) p.line([at((i / 64) * 2 * Math.PI, 0.315), at((i / 64) * 2 * Math.PI, i % 2 ? 0.322 : 0.33)], 0.005, { ends: 1, shake: 0 });
  for (const [first, r, w] of [[Math.PI / 8, 0.25, 0.05], [Math.PI / 4, 0.33, 0.062], [0, 0.46, 0.075]] as const) {
    const step = first === Math.PI / 8 ? Math.PI / 4 : Math.PI / 2;
    for (let a = first; a < 2 * Math.PI - 0.01 + first; a += step) {
      const [tip, l, m] = [at(a, r), at(a - step / 2, w), at(a + step / 2, w)];
      p.fill([[c, 0.46], l, tip, m], BODY);
      p.fill([[c, 0.46], tip, m], first === 0 && a < 0.1 ? RED : INK, 0.9);
      p.line([[c, 0.46], l, tip, m, [c, 0.46], tip], 0.006, { ends: 1, shake: 0.001 });
    }
  }
  // N.
  p.line([[0.462, 0.885], [0.462, 0.965], [0.538, 0.885], [0.538, 0.965]], 0.013, { ends: 1, shake: 0.001 });
}

/** One sign, thick enough to be read at 16 px; paper around its lines keeps it off what is behind. */
function sign(p: Pen, name: SignName): void {
  const line = (pts: readonly P[], w = 0.075): void => {
    p.line(pts, w + 0.13, { part: BODY, ends: 1 });
    p.line(pts, w, { ends: 0.8 });
  };
  const solid = (pts: readonly P[], w = 0.05): void => {
    line([...pts, pts[0]!], w);
    p.fill(pts, BODY);
    p.fill(pts, INK);
  };
  /** A form with paper in it. */
  const form = (pts: readonly P[], w = 0.075): void => {
    p.line([...pts, pts[0]!], w + 0.13, { part: BODY, ends: 1 });
    p.fill(pts, BODY);
    p.line([...pts, pts[0]!], w, { ends: 0.9 });
  };
  const round = (x: number, y: number, a: number, b = a, from = 0, to = 2 * Math.PI, n = 22): P[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [x + a * Math.cos(t), y + b * Math.sin(t)] as const;
  });
  const PI = Math.PI;
  const seal = (): void => form(round(0.5, 0.5, 0.41), 0.055);
  const draws: Record<SignName, () => void> = {
    skull: () => {
      form([[0.34, 0.14], [0.35, 0.3], [0.18, 0.42], [0.16, 0.62], [0.28, 0.82], [0.5, 0.89], [0.72, 0.82], [0.84, 0.62], [0.82, 0.42], [0.65, 0.3], [0.66, 0.14]]);
      solid(round(0.36, 0.55, 0.07, 0.085), 0.03);
      solid(round(0.64, 0.55, 0.07, 0.085), 0.03);
      line([[0.5, 0.15], [0.5, 0.27]], 0.05);
    },
    mage: () => {
      seal();
      for (let i = 0; i < 3; i++) p.line([[0.5 + 0.27 * Math.cos((i * PI) / 3 + PI / 2), 0.5 + 0.27 * Math.sin((i * PI) / 3 + PI / 2)], [0.5 - 0.27 * Math.cos((i * PI) / 3 + PI / 2), 0.5 - 0.27 * Math.sin((i * PI) / 3 + PI / 2)]], 0.075, { ends: 0.5 });
    },
    cleric: () => {
      seal();
      p.fill([[0.5, 0.79], [0.38, 0.6], [0.34, 0.42], [0.42, 0.27], [0.5, 0.23], [0.58, 0.27], [0.66, 0.42], [0.62, 0.52], [0.57, 0.5], [0.57, 0.63]], INK);
    },
    warrior: () => {
      seal();
      for (const s of [-1, 1]) {
        p.line([[0.5 - s * 0.24, 0.26], [0.5 + s * 0.24, 0.76]], 0.075, { ends: 0.5 });
        p.line([[0.5 - s * 0.27, 0.42], [0.5 - s * 0.09, 0.3]], 0.06, { ends: 1 });
      }
    },
    ranger: () => {
      seal();
      p.line(round(0.36, 0.5, 0.24, 0.28, -PI / 2, PI / 2, 12), 0.07, { ends: 0.7 });
      p.line([[0.36, 0.22], [0.36, 0.78]], 0.035, { ends: 1 });
      p.line([[0.24, 0.5], [0.78, 0.5]], 0.055, { ends: 1 });
    },
    scout: () => {
      seal();
      p.line([...round(0.5, 0.36, 0.28, 0.26, PI * 0.93, PI * 0.07, 10), ...round(0.5, 0.64, 0.28, 0.26, -PI * 0.07, -PI * 0.93, 10)], 0.06, { ends: 1 });
      p.fill(round(0.5, 0.5, 0.1), INK);
    },
    guild: () => {
      form([[0.24, 0.9], [0.24, 0.16], [0.5, 0.34], [0.76, 0.16], [0.76, 0.9]]);
      line([[0.38, 0.66], [0.62, 0.66]]);
    },
    bed: () => {
      line([[0.1, 0.82], [0.1, 0.2]], 0.085);
      line([[0.1, 0.36], [0.9, 0.36], [0.9, 0.2]], 0.085);
      solid([[0.38, 0.42], [0.38, 0.6], [0.9, 0.54], [0.9, 0.42]], 0.03);
      solid(round(0.24, 0.53, 0.08), 0.03);
    },
    sword: () => {
      line([[0.3, 0.3], [0.84, 0.88]], 0.1);
      line([[0.16, 0.52], [0.5, 0.2]], 0.085);
      line([[0.32, 0.32], [0.14, 0.13]], 0.085);
    },
    shield: () => {
      form([[0.16, 0.86], [0.5, 0.92], [0.84, 0.86], [0.82, 0.46], [0.68, 0.22], [0.5, 0.09], [0.32, 0.22], [0.18, 0.46]]);
      p.fill([[0.5, 0.88], [0.81, 0.83], [0.79, 0.47], [0.66, 0.24], [0.5, 0.12]], INK);
    },
    mug: () => {
      line(round(0.7, 0.45, 0.19, 0.19, -PI / 2, PI / 2, 10), 0.07);
      form([[0.2, 0.14], [0.17, 0.72], [0.68, 0.72], [0.65, 0.14]]);
      line([[0.15, 0.76], [0.25, 0.86], [0.38, 0.8], [0.5, 0.88], [0.68, 0.76]], 0.07);
      p.line([[0.34, 0.28], [0.33, 0.58]], 0.05);
      p.line([[0.51, 0.28], [0.52, 0.58]], 0.05);
    },
    paw: () => {
      solid(round(0.5, 0.33, 0.21, 0.17));
      for (const [x, y] of [[0.2, 0.55], [0.38, 0.77], [0.62, 0.77], [0.8, 0.55]] as const) solid(round(x, y, 0.065, 0.095), 0.03);
    },
    purse: () => {
      form([[0.4, 0.7], [0.22, 0.5], [0.15, 0.3], [0.24, 0.13], [0.5, 0.09], [0.76, 0.13], [0.85, 0.3], [0.78, 0.5], [0.6, 0.7]]);
      line([[0.34, 0.9], [0.43, 0.72], [0.57, 0.72], [0.66, 0.9]], 0.07);
      solid(round(0.5, 0.35, 0.1), 0.03);
    },
    crown: () => {
      solid([[0.15, 0.2], [0.1, 0.72], [0.32, 0.5], [0.5, 0.86], [0.68, 0.5], [0.9, 0.72], [0.85, 0.2]]);
    },
    quest: () => {
      line([[0.3, 0.68], [0.34, 0.82], [0.5, 0.89], [0.67, 0.82], [0.71, 0.67], [0.64, 0.54], [0.52, 0.45], [0.5, 0.32]], 0.115);
      solid(round(0.5, 0.14, 0.055), 0.04);
    },
    claws: () => {
      for (const x of [0.22, 0.47, 0.72]) line([[x + 0.13, 0.88], [x + 0.08, 0.5], [x - 0.06, 0.14]], 0.12);
    },
    attention: () => {
      solid([[0.4, 0.9], [0.6, 0.9], [0.55, 0.36], [0.45, 0.36]]);
      solid(round(0.5, 0.17, 0.07), 0.04);
    },
    key: () => {
      form(round(0.3, 0.68, 0.18));
      line([[0.43, 0.55], [0.84, 0.14]], 0.09);
      line([[0.7, 0.28], [0.82, 0.4]], 0.08);
      line([[0.82, 0.16], [0.92, 0.26]], 0.08);
    },
    boat: () => {
      line([[0.5, 0.34], [0.5, 0.92]], 0.06);
      solid([[0.57, 0.86], [0.57, 0.44], [0.86, 0.44]], 0.03);
      solid([[0.08, 0.36], [0.24, 0.14], [0.76, 0.14], [0.92, 0.36]]);
    },
    horseshoe: () => {
      line([[0.32, 0.12], [0.2, 0.32], [0.17, 0.56], [0.28, 0.78], [0.5, 0.87], [0.72, 0.78], [0.83, 0.56], [0.8, 0.32], [0.68, 0.12]], 0.15);
    },
    wheel: () => {
      form(round(0.5, 0.5, 0.38), 0.085);
      for (let i = 0; i < 4; i++) p.line([[0.5 + 0.36 * Math.cos((i * PI) / 4), 0.5 + 0.36 * Math.sin((i * PI) / 4)], [0.5 - 0.36 * Math.cos((i * PI) / 4), 0.5 - 0.36 * Math.sin((i * PI) / 4)]], 0.05, { ends: 1 });
      p.fill(round(0.5, 0.5, 0.1), INK);
    },
    letter: () => {
      form([[0.1, 0.2], [0.1, 0.78], [0.9, 0.78], [0.9, 0.2]]);
      p.line([[0.12, 0.76], [0.5, 0.44], [0.88, 0.76]], 0.065, { ends: 1 });
    },
    chest: () => {
      form([[0.12, 0.16], [0.12, 0.62], [0.24, 0.82], [0.76, 0.82], [0.88, 0.62], [0.88, 0.16]]);
      p.line([[0.12, 0.54], [0.88, 0.54]], 0.07, { ends: 1 });
      solid([[0.42, 0.38], [0.42, 0.62], [0.58, 0.62], [0.58, 0.38]], 0.03);
    },
    drop: () => {
      solid([[0.5, 0.92], [0.4, 0.7], [0.27, 0.48], [0.25, 0.3], [0.35, 0.15], [0.5, 0.09], [0.65, 0.15], [0.75, 0.3], [0.73, 0.48], [0.6, 0.7]]);
    },
    herb: () => {
      line([[0.44, 0.08], [0.5, 0.4], [0.52, 0.72]], 0.07);
      solid([[0.52, 0.68], [0.42, 0.8], [0.54, 0.94], [0.63, 0.8]], 0.03);
      solid([[0.48, 0.36], [0.24, 0.4], [0.1, 0.62], [0.36, 0.6]], 0.03);
      solid([[0.5, 0.3], [0.62, 0.5], [0.88, 0.54], [0.78, 0.34]], 0.03);
    },
    apple: () => {
      solid([[0.5, 0.66], [0.34, 0.72], [0.18, 0.6], [0.16, 0.4], [0.28, 0.17], [0.42, 0.11], [0.5, 0.15], [0.58, 0.11], [0.72, 0.17], [0.84, 0.4], [0.82, 0.6], [0.66, 0.72]]);
      line([[0.5, 0.66], [0.58, 0.9]], 0.07);
    },
    helm: () => {
      form([[0.18, 0.14], [0.16, 0.5], [0.28, 0.76], [0.5, 0.88], [0.72, 0.76], [0.84, 0.5], [0.82, 0.14], [0.62, 0.14], [0.62, 0.4], [0.38, 0.4], [0.38, 0.14]]);
      p.line([[0.5, 0.86], [0.5, 0.26]], 0.085, { ends: 1 });
    },
    rune: () => {
      line([[0.36, 0.1], [0.36, 0.9]], 0.1);
      line([[0.36, 0.88], [0.7, 0.68], [0.37, 0.48], [0.72, 0.12]], 0.09);
    },
    // Up: on paper, and rising. Down: a dark (WASH: dark on cave ink too) one goes into.
    stair: () => {
      form([[0.08, 0.1], [0.08, 0.3], [0.29, 0.3], [0.29, 0.5], [0.5, 0.5], [0.5, 0.7], [0.71, 0.7], [0.71, 0.9], [0.92, 0.9], [0.92, 0.1]], 0.08);
    },
    ladder: () => {
      for (const y of [0.24, 0.42, 0.6, 0.78]) line([[0.3, y], [0.7, y]], 0.075);
      for (const x of [0.3, 0.7]) line([[x, 0.06], [x, 0.95]], 0.085);
    },
    perch: () => {
      form([[0.36, 0.56], [0.14, 0.6], [0.1, 0.78], [0.24, 0.93], [0.5, 0.96], [0.76, 0.93], [0.9, 0.78], [0.86, 0.6], [0.64, 0.56]], 0.07);
      for (const x of [0.4, 0.6]) line([[x, 0.05], [x, 0.54]], 0.065);
      for (const y of [0.15, 0.28, 0.41]) p.line([[0.4, y], [0.6, y]], 0.055, { ends: 1 });
      p.line([[0.14, 0.56], [0.86, 0.56]], 0.1, { ends: 1 });
    },
    flight: () => {
      // Down to the right, away from how the other rises, into a dark that fills the opening over its steps.
      const top = 0.86;
      const steps: readonly P[] = [[0.06, top], [0.28, top], [0.28, 0.67], [0.5, 0.67], [0.5, 0.48], [0.72, 0.48], [0.72, 0.29], [0.94, 0.29]];
      p.line([...steps, [0.94, top], [0.06, top]], 0.2, { part: BODY, ends: 1 });
      p.fill([...steps.slice(1), [0.94, top]], BODY);
      p.fill([...steps.slice(1), [0.94, top]], WASH);
      p.line(steps, 0.085, { ends: 1 });
      p.line([[0.28, top], [0.94, top], [0.94, 0.29]], 0.05, { ends: 1 });
    },
    shaft: () => {
      const hole = round(0.5, 0.36, 0.42, 0.27);
      form(hole, 0.085);
      p.fill(hole, WASH);
      for (const x of [0.36, 0.62]) p.line([[x, 0.28], [x, 0.94]], 0.07, { ends: 1 });
      for (const y of [0.42, 0.58, 0.76]) p.line([[0.36, y], [0.62, y]], 0.06, { ends: 1 });
    },
    mouth: () => {
      form([[0.05, 0.1], [0.1, 0.44], [0.24, 0.7], [0.4, 0.88], [0.6, 0.9], [0.78, 0.7], [0.9, 0.46], [0.95, 0.1]], 0.07);
      const arch: readonly P[] = [[0.26, 0.1], [0.27, 0.36], [0.36, 0.54], [0.5, 0.6], [0.64, 0.54], [0.73, 0.36], [0.74, 0.1]];
      p.fill(arch, WASH);
      p.line(arch, 0.055, { ends: 1 });
    },
  };
  draws[name]();
}

/** One that is ready: `CELL` x `CELL`, to be taken before the next. */
export interface Square {
  cell: number;
  data: Uint8Array;
}

/** Draws them all; gives way after each stroke or two. */
export function* draw(): Generator<Square | void> {
  const p = new Pen();
  const each = function* (kind: Drawn, f: (i: number, r: () => number) => void): Generator<Square | void> {
    const [first, n] = DRAWN[kind];
    for (let i = 0; i < n; i++) {
      p.begin(first + i);
      yield;
      f(i, p.r);
      yield;
      for (const step of p.todo) {
        step();
        yield;
      }
      p.todo.length = 0;
      yield p;
    }
  };
  yield* each('peak', (i, r) => {
    if (i % 3 !== 0) peak(p, i % 2 ? 0.42 : 0.04, i % 2 ? 0.97 : 0.55, i % 2 ? 0.72 : 0.27, 0.5 + 0.18 * r(), 0.06);
    peak(p, i % 2 ? 0.03 : 0.14, i % 2 ? 0.8 : 0.97, 0.42 + 0.14 * r(), 0.76 + 0.18 * r());
    if (i % 4 === 2) peak(p, 0.6, 0.98, 0.78, 0.3 + 0.08 * r(), 0.02);
  });
  yield* each('hill', (i, r) => {
    if (i % 2) hill(p, 0.45, 0.97, 0.24 + 0.06 * r(), 0.1);
    hill(p, 0.04, 0.72 + 0.1 * r(), 0.34 + 0.08 * r(), 0.03);
    if (i > 1) hill(p, 0.55, 0.95, 0.16, 0.02);
  });
  yield* each('fir', (i, r) => {
    if (i % 2) fir(p, 0.68, 0.08, 0.36, 0.6 + 0.1 * r());
    fir(p, i % 2 ? 0.36 : 0.5, 0.03, 0.44 + 0.06 * r(), 0.84 + 0.1 * r());
  });
  yield* each('tree', (i, r) => {
    if (i % 2) tree(p, 0.7, 0.08, 0.42, 0.62);
    tree(p, i % 2 ? 0.36 : 0.5, 0.03, 0.56 + 0.08 * r(), 0.8 + 0.1 * r());
  });
  yield* each('house', (i) => house(p, 0.1, 0.04, 0.8, [0.66, 0.74, 0.6, 0.7, 0.8, 0.62][i]!, { gable: [0.4, 0.46, 0.34, 0.42, 0.5, 0.38][i]!, chimney: i % 2 === 0, red: i % 3 === 1 }));
  yield* each('town', (i) => {
    tower(p, [0.42, 0.56, 0.24][i]!, 0.2, 0.17, 0.72, i !== 1);
    house(p, 0.1, 0.16, 0.36, 0.36, { red: i === 1 });
    house(p, 0.56, 0.15, 0.38, 0.38, { red: i === 0, gable: 0.46 });
    house(p, 0.3, 0.03, 0.42, 0.4, { red: i === 2, chimney: true });
  });
  yield* each('reed', (_, r) => {
    for (let i = 0; i < 9; i++) {
      const x = 0.2 + 0.075 * i;
      const l = 0.22 + 0.26 * r();
      const s = (i - 4) * 0.035 + (r() - 0.5) * 0.05;
      p.line([[x, 0.04], [x + s * 0.4, 0.04 + l * 0.6], [x + s, 0.04 + l]], 0.017, { ends: 0.15 });
    }
  });
  yield* each('rose', () => rose(p));
  for (const [kind, f] of Object.entries(HANDS)) yield* each(kind as Drawn, (i, r) => f(p, i, r));
  for (const name of SIGNS) {
    p.begin(SIGN_AT[name]);
    sign(p, name);
    for (const step of p.todo) {
      step();
      yield;
    }
    p.todo.length = 0;
    yield p;
  }
}
