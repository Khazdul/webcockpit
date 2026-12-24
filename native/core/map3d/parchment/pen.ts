// The drawings of the parchment: peaks, hills, trees, houses and a compass
// rose, drawn once with a pen that is not quite steady into one sheet of
// 256 x 256 squares. Pure. Four parts a dot: the ink, the body (what stands in
// front of what), the wash of the side in shade, and what is red.

export const CELL = 256;
export const COLS = 8;
export const ROWS = 5;
/** Where each kind begins, and how many there are. */
export const DRAWN = { peak: [0, 8], hill: [8, 4], fir: [12, 4], tree: [16, 4], house: [20, 6], town: [26, 3], reed: [29, 3], rose: [32, 1] } as const;
export type Drawn = keyof typeof DRAWN;

type P = readonly [number, number];
const INK = 0;
const BODY = 1;
const WASH = 2;
const RED = 3;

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

class Pen {
  readonly data = new Uint8Array(CELL * COLS * CELL * ROWS * 4);
  private ox = 0;
  private oy = 0;
  r = chance(1);
  /** The next square; places in it are 0..1, y up from its foot. */
  begin(cell: number): void {
    this.ox = (cell % COLS) * CELL;
    this.oy = Math.floor(cell / COLS) * CELL;
    this.r = chance(cell * 7919 + 13);
  }
  private put(x: number, y: number, part: number, v: number): void {
    if (x < 3 || y < 3 || x >= CELL - 3 || y >= CELL - 3) return;
    const i = ((this.oy + CELL - 1 - y) * CELL * COLS + this.ox + x) * 4 + part;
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
      const n = Math.max(1, Math.ceil(l / 0.03));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const s = (along + l * t) * 38;
        all.push([p[0] + (q[0] - p[0]) * t + shake * Math.sin(s + a), p[1] + (q[1] - p[1]) * t + shake * Math.sin(s * 1.31 + b)]);
      }
      along += l;
    }
    const n = all.length - 1;
    for (let i = 0; i < n; i++) {
      const w = (t: number): number => (width * CELL * (ends + (1 - ends) * Math.min(1, 5 * Math.min(t, 1 - t))) * (0.85 + 0.3 * Math.sin(t * 17 + a) ** 2)) / 2;
      this.piece(all[i]!, all[i + 1]!, w(i / n), w((i + 1) / n), part, ink);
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
          const i = ((this.oy + CELL - 1 - y) * CELL * COLS + this.ox + x) * 4;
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
function house(p: Pen, x: number, foot: number, w: number, h: number, o: { gable?: number; chimney?: boolean; red?: boolean } = {}): void {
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

function tower(p: Pen, x: number, foot: number, w: number, h: number, pointed: boolean): void {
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

/** Draws them all; gives way after each. */
export function* draw(): Generator<void, Uint8Array> {
  const p = new Pen();
  const each = function* (kind: Drawn, f: (i: number, r: () => number) => void): Generator<void> {
    const [first, n] = DRAWN[kind];
    for (let i = 0; i < n; i++) {
      p.begin(first + i);
      f(i, p.r);
      yield;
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
  return p.data;
}
