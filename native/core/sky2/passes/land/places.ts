// The other lands (scenes.ts has the town, the wood and the water, and how a land is laid out): a foul town, an
// elven one, the Shire, mountains, open land.

import { ARCH, CROWN, GLOW, HOUSE, MOUND, PEAK, STAKE, TOWER, TREE, TUFT, WALL } from './draw';
import { type Depth, Drawn, type Hearth, type Made, dice, house, trees } from './scenes';

/** Grass at one's feet, denser and higher here and there. */
export function grass(o: Drawn, seed: number, tall: number, thick: (X: number) => number): void {
  const d: Depth = { base: 1420, rise: 0, air: 0.05, low: 0.14, pool: 60, soft: 0.75, phase: [0, 0, 0] };
  const r = dice(seed);
  // (In tussocks: a high one, small ones by it, and a bare place after.)
  for (let X = -10; X < o.wide * 0.8; ) {
    const k = thick(X), big = tall * (0.35 + 1.0 * r() * r()) * (0.45 + 0.75 * k), wide = big * (0.5 + 1.1 * r()), way = -0.04 - 0.22 * r();
    for (let i = 0, n = 2 + Math.floor(6 * r()); i < n; i++) {
      const g = r() + r() - 1, high = big * (1 - 0.65 * Math.abs(g)) * (0.55 + 0.6 * r());
      o.put(d, X + g * wide, 1420 + 12 * r(), { kind: TUFT, half: high * 0.8 + 20, tall: high, seed: r(), a: [(10 + 34 * r()) * o.u, way + 0.22 * (r() - 0.5) - g * 0.25, (0.6 + 0.8 * r()) * o.u, 0] });
    }
    X += wide * 0.8 + 70 * r() * r() * (1.6 - k);
  }
}

/** Goblins and orcs: dens heaped up of earth with spikes in them, huts that lean on each other, stakes, and a red fire here and there. */
export function foul(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const hearths: Hearth[] = [];
  o.hill({ base: 1165, rise: 110, waves: 1.5, air: 0.62, low: 0.95, pool: 100, soft: 2.4, phase: [2.2, 0.6, 1.0], rough: 70 });
  const rows: [Depth, number, number][] = [
    [{ base: 1215, rise: 56, waves: 1.4, air: 0.46, low: 0.90, pool: 80, soft: 1.4, phase: [0.4, 2.0, 3.0], rough: 16 }, 44, 71],
    [{ base: 1296, rise: 44, waves: 1.3, air: 0.24, low: 0.74, pool: 90, soft: 1.0, phase: [4.0, 0.7, 1.9], rough: 18 }, 86, 83],
    [{ base: 1408, rise: 34, waves: 1.2, air: 0.04, low: 0.12, pool: 90, soft: 0.75, phase: [1.0, 2.6, 5.2], rough: 18 }, 150, 97],
  ];
  rows.forEach(([d, size, seed], n) => {
    const r = dice(seed), fires: (() => void)[] = [];
    o.hill(d);
    for (let X = -size * 0.4; X < o.wide * 0.82; ) {
      const w = size * (0.60 + 0.65 * r()), y = o.ground(d, X + w / 2) / o.u + 3, lean = (r() - 0.5) * 0.34;
      const what = r();
      if (what < 0.62) {
        const high = w * (0.42 + 0.22 * r()), hole = high * (0.17 + 0.13 * r());
        for (let i = 0, m = 2 + Math.floor(4 * r()); i < m; i++) o.put(d, X + w / 2 + (r() - 0.5) * w * 0.7, y - high * 0.42, { kind: STAKE, half: w * 0.05, tall: high * (0.5 + 0.55 * r()), seed: r(), a: [Math.max(0.7, w * 0.017) * o.u, 0, 0, 0], more: [(r() - 0.5) * 0.9, 0, 0, 0] });
        o.put(d, X + w / 2, y, { kind: MOUND, half: w * 0.62, tall: high * 1.25, seed: r(), a: [(r() - 0.5) * w * 0.3 * o.u, hole * o.u, 1e4, 0.1], b: [r() < 0.45 ? 1 : 0, 0, 0, 0], more: [lean * 0.8, 0.70, 0.62, 0] });
        if (r() < 0.5) hearths.push({ x: o.W - (X + w / 2) * o.u, y: (y - high * 0.86) * o.u, size: w * 0.8 * o.u, air: d.air, seed: r() });
      } else if (what < 0.92) {
        // A hut: a patched roof down to the ground, that has slid to one side.
        const slid = (lean < 0 ? -1 : 1) * (0.16 + 0.22 * r()), high = w * (0.55 + 0.3 * r());
        o.put(d, X + w / 2, y, { kind: TOWER, half: w * 0.60, tall: high, seed: r(), a: [w * 0.80 * o.u, high * 0.20 * o.u, high * 0.76 * o.u, 0], b: [0, 0, 0, 0], more: [slid, 0.78 + 0.3 * r(), 0, 0] });
        // (Its ridge pole sticks out of it.)
        o.put(d, X + w / 2 - slid * high * 0.8, y - high * 0.8, { kind: STAKE, half: w * 0.05, tall: high * (0.28 + 0.2 * r()), seed: r(), a: [Math.max(0.7, w * 0.016) * o.u, 0, 0, 0], more: [slid * 1.6, 0, 0, 0] });
        if (r() < 0.4) hearths.push({ x: o.W - (X + w / 2) * o.u + slid * high * 0.9 * o.u, y: (y - high * 0.9) * o.u, size: w * 0.8 * o.u, air: d.air, seed: r() });
      } else {
        // A few tall poles that lean every way, for what hangs on them.
        for (let i = 0, m = 2 + Math.floor(2 * r()); i < m; i++) o.put(d, X + w * (0.2 + 0.3 * i), y, { kind: STAKE, half: size * 0.05, tall: size * (0.8 + 0.6 * r()), seed: r(), a: [Math.max(0.8, size * 0.018) * o.u, 0, 0, 0], more: [(r() - 0.5) * 0.34, 0, 0, 0] });
      }
      // Stakes in a row, where there is a gap.
      if (r() < 0.62) for (let i = 0, m = 3 + Math.floor(7 * r()), x = X + w; i < m; i++, x += size * (0.075 + 0.05 * r()))
        o.put(d, x, o.ground(d, x) / o.u + 4, { kind: STAKE, half: size * 0.05, tall: size * (0.34 + 0.30 * r()), seed: r(), a: [Math.max(0.8, size * 0.024) * o.u, 0, 0, 0], more: [(r() - 0.5) * 0.30, 0, 0, 0] });
      // A fire on the ground, now and then.
      if (n && r() < 0.20) {
        // (It stands on the ground between them, with its light on what is round it.)
        const x = X + w * 1.08, at = o.ground(d, x) / o.u, k = r();
        fires.push(() => o.put(d, x, at + size * 0.40, { kind: GLOW, half: size * 0.52, tall: size * 0.90, seed: k, a: [0.55, 0, 0, 0] }));
      }
      X += w * (r() < 0.55 ? 0.78 + 0.2 * r() : 1.2 + 0.9 * r());
    }
    // (Last, so that no wall cuts their light off.)
    for (const f of fires) f();
  });
  // One crooked tower, over them all: three storeys that each lean their own way.
  const t: Depth = rows[1]![0], X = 300, y = o.ground(t, X) / o.u + 6;
  o.put(t, X, y, { kind: TOWER, half: 44, tall: 150, seed: 0.3, a: [66 * o.u, 122 * o.u, 10 * o.u, 0], b: [0, 0, 0, 0], more: [0.10, 1, 0, 0] });
  o.put(t, X - 13, y - 112, { kind: TOWER, half: 44, tall: 90, seed: 0.6, a: [48 * o.u, 62 * o.u, 9 * o.u, 0], b: [0, 0, 0, 0], more: [-0.16, 1, 0, 0] });
  o.put(t, X - 4, y - 168, { kind: TOWER, half: 40, tall: 92, seed: 0.8, a: [36 * o.u, 26 * o.u, 58 * o.u, 0], b: [0, 0, 0, 0], more: [0.24, 1.5, 0, 0] });
  return { things: o.things, hearths };
}

/** Elves: slender towers whose roofs draw up into a point, steep halls among tall trees, a way on high arches; pale lamps. */
export function elven(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const { u } = o;
  o.hill({ base: 1130, rise: 120, waves: 0.8, air: 0.70, low: 0.96, pool: 130, soft: 2.8, phase: [1.0, 2.9, 0.5], rough: 40 });
  const lone = (d: Depth, X: number, size: number, kind: number, seed: number, lit = 0.55): void => {
    const y = o.ground(d, X) / u + 4;
    // (A hall: narrow, with a roof as high again; or a tower with a small one at its side.)
    if (kind) {
      const long = size * 1.05, h = size * 0.42;
      o.put(d, X, y, { kind: HOUSE, half: long * 0.62, tall: size * 1.35, seed, a: [long * u, h * u, size * 0.70 * u, size * 0.52 * u], b: [0, 0, 0, (kind > 1 ? -1 : 1) * (1 + lit * 0.8)], more: [0, 0, 0, 0] });
    } else {
      o.put(d, X, y, { kind: TOWER, half: size * 0.24, tall: size * 2.35, seed, a: [size * 0.24 * u, size * 1.02 * u, size * 1.28 * u, 0], b: [lit > 0 ? 0.8 : 0, 0, 0, 0], more: [0, 2.3, 0, 0] });
      o.put(d, X - size * 0.21, y, { kind: TOWER, half: size * 0.18, tall: size * 1.40, seed: seed + 0.3, a: [size * 0.16 * u, size * 0.60 * u, size * 0.76 * u, 0], b: [0, 0, 0, 0], more: [0, 2.1, 0, 0] });
    }
  };
  const a: Depth = { base: 1186, rise: 66, air: 0.50, low: 0.92, pool: 100, soft: 1.5, phase: [3.0, 0.9, 2.0] };
  o.hill(a);
  // The way on its arches, far off, from one height to another.
  const way = 1175;
  o.put({ ...a, air: 0.30, low: 0.74 }, 643, way, { kind: ARCH, half: 262, tall: 92, seed: 0.4, a: [58 * u, 84 * u, 4.6 * u, 8 * u] });
  [[384, 84, 0], [326, 62, 1], [276, 54, 0], [848, 74, 2], [902, 98, 0], [1320, 66, 0], [1376, 56, 1]].forEach(([X, z, k], i) => lone(a, X!, z!, k!, 0.13 + i * 0.11));
  trees(o, a, 101, 15, 74, 0, (X) => 0.66 + 0.34 * Math.sin(X * 0.011 + 1));
  const b: Depth = { base: 1276, rise: 60, air: 0.30, low: 0.82, pool: 130, soft: 1.1, phase: [0.2, 3.8, 1.0] };
  o.hill(b);
  [[136, 136, 0], [226, 104, 1], [706, 96, 2], [1120, 118, 0], [1200, 92, 1], [1800, 110, 0]].forEach(([X, z, k], i) => lone(b, X!, z!, k!, 0.21 + i * 0.13));
  trees(o, b, 113, 40, 150, 0.06, (X) => 0.62 + 0.38 * Math.sin(X * 0.0075 + 2.4), undefined, false, true);
  const e: Depth = { base: 1424, rise: 36, air: 0.05, low: 0.20, pool: 130, soft: 0.8, phase: [5.0, 1.0, 0.4] };
  o.hill(e);
  const r = dice(127);
  const near = trees(o, e, 131, 96, 285, 0, (X) => 0.50 + 0.42 * Math.sin(X * 0.0062 + 0.2), undefined, false, true);
  // Lamps that hang in the trees.
  for (const [X, y, high] of near) for (let i = 0; i < 2; i++) if (r() < 0.6) o.put(e, X + (i ? 1 : -1) * high * (0.10 + 0.20 * r()), y - high * (0.34 + 0.14 * r()), { kind: GLOW, half: 17 + 8 * r(), tall: 40, seed: r(), a: [0.42 + 0.25 * r(), 0, 0, 0] });
  return { things: o.things };
}

/** The Shire: round green hills with round doors in them, hedges, round trees, and a chimney that always has something on the fire. */
export function shire(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const { u } = o;
  const hearths: Hearth[] = [];
  o.hill({ base: 1150, rise: 70, waves: 1.1, air: 0.68, low: 0.95, pool: 90, soft: 2.6, phase: [2.4, 1.2, 0.2] });
  const rows: [Depth, number, number][] = [
    [{ base: 1204, rise: 58, waves: 1.3, air: 0.42, low: 0.84, pool: 70, soft: 1.4, phase: [0.8, 3.0, 2.0] }, 84, 151],
    [{ base: 1282, rise: 52, waves: 1.2, air: 0.20, low: 0.58, pool: 80, soft: 1.0, phase: [3.6, 1.8, 0.4] }, 156, 163],
    [{ base: 1388, rise: 26, waves: 1.0, air: 0.05, low: 0.12, pool: 90, soft: 0.75, phase: [1.9, 4.6, 1.2] }, 262, 179],
  ];
  rows.forEach(([d, size, seed], n) => {
    const r = dice(seed);
    o.hill(d);
    for (let X = -size * (0.2 + 0.3 * r()); X < o.wide * 0.82; ) {
      const w = size * (0.80 + 0.45 * r()), at = X + w / 2, y = o.ground(d, at) / u + w * 0.05, what = r();
      if (what < 0.60) {
        const high = w * (0.22 + 0.17 * r()), door = Math.min(high, w * 0.31) * (0.20 + 0.08 * r()), flip = r() < 0.5 ? -1 : 1, off = (r() - 0.5) * w * 0.46, window = door * 0.50, cx = off - flip * w * 0.16, top = high * 1.10, s = r();
        // (A tree on its back, now and then, as under the Hill.)
        if (r() < 0.36) o.put(d, at + w * 0.12, y - high * 0.62, { kind: CROWN, half: w * 0.15, tall: w * 0.28, seed: r() });
        o.put(d, at, y, { kind: MOUND, half: w * 0.60, tall: high * 1.25, seed: s, a: [off * u, door * u, flip * door * 2.3 * u, window * u], b: [r() < 0.22 ? 1 : 0, r(), cx * u, top * u], more: [(r() - 0.5) * 0.5, 0.80, 0.30 * r(), 0] });
        hearths.push({ x: o.W - at * u + cx * u, y: (y - top) * u, size: w * 0.46 * u, air: d.air, seed: s });
      } else if (what < 0.72 && n < 2) {
        const smoke = house(o, d, at, w * 0.42, r, 0.3, 0, 0.72);
        if (smoke) hearths.push(smoke);
      } else if (what < 0.92) o.put(d, at, y, { kind: CROWN, half: size * (0.17 + 0.09 * r()), tall: size * (0.34 + 0.16 * r()), seed: r() });
      // A hedge along the lane: low and even.
      if (r() < 0.6) for (let i = 0, x = X + w * 0.9; i < 6; i++, x += size * 0.060) o.put(d, x, o.ground(d, x) / u + size * 0.02, { kind: CROWN, half: size * 0.058, tall: size * (0.070 + 0.02 * r()), seed: r() });
      X += w * (0.86 + 0.55 * r());
    }
  });
  grass(o, 191, 24, (X) => 0.5 + 0.5 * Math.sin(X * 0.006));
  return { things: o.things, hearths };
}

export function heights(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const { u } = o;
  // One great massif to the right with a long shoulder; lower ones far off; a ridge before it. Their feet are lost in mist.
  const range = (X: number, half: number, base: number, tall: number, air: number, low: number, seed: number, soft: number, a: [number, number, number, number], left: number, right: number): void => {
    // (It goes on down behind what stands before it.)
    const all = 1340 - base + tall;
    o.things.push({ kind: PEAK, x: W - X * u, y: 1340 * u, half: half * u, tall: all * 1.10 * u, seed, soft: Math.max(0.6, soft * u), air, low, foot: (base - tall * 0.10) * u, pool: tall * 0.75 * u, a: [a[0], a[1], a[2], a[3]], b: [left, right, 0, 0] });
  };
  range(1800, 640, 1150, 200, 0.70, 0.98, 0.31, 2.2, [0.50, 0.30, 1, -0.25], 0.78, 0.72);
  range(1230, 640, 1150, 150, 0.66, 0.97, 0.77, 2.1, [0.46, 0.24, 1, 0.05], 0.88, 0.84);
  range(520, 960, 1185, 330, 0.50, 0.97, 0.13, 1.7, [0.40, 0.44, 1, 0.22], 0.62, 0.66);
  range(1250, 900, 1235, 130, 0.36, 0.92, 0.55, 1.3, [0.42, 0, 1, -0.30], 0.80, 0.82);
  o.hill({ base: 1282, rise: 96, waves: 1.2, air: 0.22, low: 0.82, pool: 130, soft: 1.0, phase: [4.4, 1.1, 2.7], rough: 26 });
  const c: Depth = { base: 1330, rise: 60, waves: 1.3, air: 0.14, low: 0.66, pool: 130, soft: 0.95, phase: [0.6, 2.0, 4.0], rough: 40 };
  o.hill(c), trees(o, c, 211, 24, 74, 0.94, (X) => 0.42 + 0.40 * Math.sin(X * 0.007 + 0.8));
  const e: Depth = { base: 1430, rise: 46, waves: 1.1, air: 0.04, low: 0.14, pool: 110, soft: 0.8, phase: [2.8, 0.4, 1.6], rough: 60 };
  o.hill(e), trees(o, e, 223, 60, 190, 1, (X) => 0.30 + 0.36 * Math.sin(X * 0.0051 + 2.2));
  return { things: o.things };
}

/** Open land: grass, a low ridge, a tree by itself, an old wall. */
export function field(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const { u } = o;
  o.hill({ base: 1150, rise: 62, waves: 0.7, air: 0.68, low: 0.95, pool: 90, soft: 2.8, phase: [0.6, 1.2, 3.0], rough: 14 });
  const a: Depth = { base: 1206, rise: 48, waves: 0.8, air: 0.50, low: 0.88, pool: 80, soft: 1.5, phase: [3.2, 0.2, 1.0], rough: 8 };
  o.hill(a), trees(o, a, 251, 13, 30, 0.1, (X) => 0.30 + 0.60 * Math.sin(X * 0.0052 + 0.4));
  const b: Depth = { base: 1276, rise: 50, waves: 0.7, air: 0.32, low: 0.72, pool: 90, soft: 1.1, phase: [1.4, 4.0, 2.2], rough: 6 };
  o.hill(b);
  o.put(b, 1072, o.ground(b, 1072) / u + 4, { kind: CROWN, half: 28, tall: 46, seed: 0.33 });
  // Far off an old wall over the ridge, and a tree by it.
  o.put(b, 604, o.ground(b, 604) / u + 4, { kind: TREE, half: 50, tall: 84, seed: 0.37, a: [0.26, 0.3, 0, 0] });
  for (let X = 420; X < 900; X += 12) if (X < 660 || X > 706) o.put({ ...b, air: 0.14, low: 0.46 }, X, o.ground(b, X) / u + 3, { kind: WALL, half: 6.6, tall: 5 + 15 * Math.min(1, Math.abs(X - 683) / 80, (X - 405) / 60), seed: 0.5, a: [-X * u, 0, 0, 0], b: [0, 0, 0, u] });
  const c: Depth = { base: 1352, rise: 46, waves: 0.8, air: 0.17, low: 0.46, pool: 100, soft: 0.9, phase: [5.1, 1.0, 0.3], rough: 8 };
  o.hill(c);
  // The tree by itself, where the ridge is highest.
  o.put(c, 372, o.ground(c, 372) / u + 8, { kind: TREE, half: 124, tall: 214, seed: 0.83, a: [0.27, 0, 0, 0] });
  const e: Depth = { base: 1428, rise: 26, waves: 0.9, air: 0.05, low: 0.14, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4], rough: 10 };
  o.hill(e);
  grass(o, 263, 78, (X) => 0.5 + 0.5 * Math.sin(X * 0.0047 + 1));
  return { things: o.things };
}
