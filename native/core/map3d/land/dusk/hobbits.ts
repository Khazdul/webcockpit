// Hobbits' holes. From outside: a green hill with a round door, a bed of
// flowers along its front, flags to the gate and a low fence. Open from above:
// round ways between the rooms, and for outer walls the hill itself, whose
// turf goes up to the edge of the cut. Pure.

import { stack } from './houses';
import { Kit, M, type Model, type V, rand } from './kit';

/** `hill`, `tall`: with a door, closed; `knoll`, `grass`: over an inner room, with a chimney and without; `garden`: before a closed one, every point of it on the ground; `swell`: where four rooms meet, so that they are one hill; the rest is seen when it is open. `bank…`: with the hill outside, to +y. */
export const HOLES = ['hill', 'tall', 'knoll', 'grass', 'garden', 'swell', 'wall', 'way', 'bank', 'bankWay', 'bankTurn', 'leaf'] as const;
export type Hole = (typeof HOLES)[number];
/** As in rank.ts: near by, plainer, from afar. */
export type Detail = 0 | 1 | 2;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A bent surface; it looks to where `s` turned a quarter to the left goes when `t` goes up. */
function sheet(k: Kit, nu: number, nv: number, part: number, at: (s: number, t: number) => V, soft = 0.2): void {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) k.quad(at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv), part, { soft });
}

/** The hill over one room, its height at a place. */
const hill = (x: number, y: number, h: number, seed: number): number => {
  const d = Math.min(1.2, Math.hypot(x / 0.52, ((y - 0.03) / 0.5) * 0.98));
  return (d >= 1 ? (1 - d) * 0.8 : h * (1 - d ** 2.6) ** 0.85) + 0.05 * Math.sin(x * 9 + seed) * Math.cos(y * 8 + seed * 2) * Math.max(0, 1 - d) - 0.015;
};
const front = (x: number): number => -0.27 - 0.03 * Math.cos(x * 3.2);
const onFront = (k: Kit, x: number, make: () => void): Kit => k.put(x, front(x), 0, 0.096 * Math.sin(x * 3.2), make);

function roundDoor(k: Kit, z: number, r: number, fine: boolean): void {
  const n = fine ? 18 : 9;
  k.disc(0, -0.006, z, 0, r, n, M.DOOR);
  if (!fine) return void k.disc(0, -0.004, z, r, r + 0.055, n, M.STONE);
  k.hoop(0, 0, -0.022, z, r, r + 0.024, n, M.BEAM).hoop(0, 0, -0.011, z, r + 0.024, r + 0.06, n, M.STONE);
  k.lump([0, -0.018, z], [0.013, 0.012, 0.013], 0, 0, 1, M.GOLD);
  k.box(-r * 0.9, r * 0.9, -0.12, 0, -0.2, z - r * 0.98, M.STONE, 'nb');
  k.box(0.146, 0.168, -0.058, -0.036, 0.205, 0.238, M.LAMP, '').box(0.14, 0.174, -0.064, -0.03, 0.238, 0.246, M.IRON, '').gleam(0.157, -0.06, 0.22, 0.08);
}
function roundWindow(k: Kit, z: number, r: number, fine: boolean): void {
  k.disc(0, -0.005, z, 0, r, fine ? 14 : 7, M.ROUND).gleam(0, -0.08, z, 0.1);
  if (fine) k.hoop(0, 0, -0.018, z, r - 0.002, r + 0.02, 14, M.BEAM);
}
/** One flower's head, a small tuft under it. */
const flower = (k: Kit, x: number, y: number, z: number, s: number, turn: number): Kit => k.lathe(x, y, [[s * 1.1, z - 0.006], [s, z + s * 0.8], [0, z + s * 1.4]], 5, M.BLOOM, -1, turn * 2);
/** Flowers and their green in a row. */
function bed(k: Kit, x0: number, x1: number, y: number, z: number, n: number, s: number, seed: number): void {
  const r = rand(seed);
  for (let i = 0; i < n; i++) {
    const q = s * (0.85 + 0.4 * r());
    k.lathe(mix(x0, x1, (i + 0.5) / n), y + (r() - 0.5) * 0.014, [[q * 1.15, z - 0.012], [q, z + q * 0.75], [0, z + q * 1.35]], 5, i % 2 ? M.BLOOM : M.LEAF, -1, r() * 2);
  }
}
/** Flags to the gate, beds along the front, a fence: all in the hole's own square, the way to the door free. */
function garden(fine: boolean): Kit {
  const k = new Kit();
  const r = rand(4);
  for (let i = 0; i < 3; i++) k.box(-0.05 + r() * 0.02, 0.05 + r() * 0.02, -0.487 + i * 0.046, -0.451 + i * 0.046, -0.05, 0.011, M.STONE, 'b');
  const [posts, tufts] = fine ? [7, 7] : [3, 4];
  for (const s of [-1, 1]) {
    for (let i = 0; i < posts; i++) {
      const [x, h] = [s * (0.1 + (i * 0.36) / (posts - 1)), 0.066 + 0.014 * r()];
      k.box(x - 0.01, x + 0.01, -0.48, -0.47, -0.08, h, M.PLANK, 'b');
    }
    const [a, b] = s < 0 ? [-0.475, -0.09] : [0.09, 0.475];
    for (let i = 0; i < 3; i++) k.box(mix(a, b, i / 3), mix(a, b, (i + 1) / 3), -0.47, -0.464, 0.042, 0.054, M.PLANK, 'rl');
    bed(k, s < 0 ? -0.43 : 0.145, s < 0 ? -0.145 : 0.43, -0.36, 0, tufts, 0.032, 4 + s);
  }
  return k;
}

function closed(what: 'hill' | 'tall', detail: Detail): Kit {
  const k = new Kit();
  const fine = detail === 0;
  const [h, seed] = what === 'hill' ? [0.5, 1] : [0.56, 4];
  const [nu, nv] = ([[16, 10], [8, 5], [4, 2]] as const)[detail];
  const top = (x: number): number => Math.max(-0.05, hill(x, front(x), h, seed));
  sheet(k, nu, nv, M.TURF, (s, t) => { const x = mix(-0.53, 0.53, s); const y = mix(front(x), 0.55, t); return [x, y, hill(x, y, h, seed)]; });
  k.foot = [0.48, 0.44];
  if (detail === 2) {
    k.quad([-0.4, front(0.4), -0.1], [0.4, front(0.4), -0.1], [0.26, front(0.26), top(0.26)], [-0.26, front(0.26), top(-0.26)], M.WALL);
    k.quad([-0.09, -0.312, 0.02], [0.09, -0.312, 0.02], [0.09, -0.312, 0.22], [-0.09, -0.312, 0.22], M.DOOR, { unit: true });
    return k;
  }
  // Its front: plaster on a foot of stones, a rim of turf over it.
  sheet(k, nu, 1, M.STONE, (s, t) => { const x = mix(-0.47, 0.47, s); return [x, front(x) - 0.004, Math.min(top(x), mix(-0.2, 0.075, t))]; }, 0.5);
  sheet(k, nu, fine ? 3 : 1, M.WALL, (s, t) => { const x = mix(-0.47, 0.47, s); return [x, front(x), mix(Math.min(0.07, top(x)), top(x), t)]; }, 0.5);
  sheet(k, nu, fine ? 3 : 1, M.TURF, (s, t) => { const x = mix(-0.52, 0.52, s); const a = Math.PI * (t * 1.1 - 0.35); const w = 0.03 + 0.008 * Math.sin(x * 23 + seed); return [x, front(x) - Math.cos(a) * w * 1.1 + 0.012, hill(x, front(x), h, seed) - 0.012 + Math.sin(a) * w]; });
  onFront(k, 0, () => roundDoor(k, 0.125, 0.098, fine));
  onFront(k, -0.245, () => roundWindow(k, 0.15, 0.053, fine));
  onFront(k, 0.25, () => roundWindow(k, 0.145, what === 'hill' ? 0.052 : 0.044, fine));
  stack(k, 0.2, 0.1, 0.22, hill(0.2, 0.1, h, seed) + 0.15, 0.1, 0.1, { pots: 1, neck: 0 });
  return k;
}
/** The hill over the inner rooms of a large hole; it goes over into those beside. */
function knoll(detail: Detail, bare: boolean): Kit {
  const k = new Kit();
  const n = [11, 6, 3][detail]!;
  sheet(k, n, n, M.TURF, (s, t) => {
    const [x, y] = [mix(-0.7, 0.7, s), mix(-0.7, 0.7, t)];
    const d = Math.hypot(x, y) / 0.69;
    return [x, y, d < 1 ? 0.58 * (1 - d ** 2.8) ** 0.8 + 0.03 * Math.sin(x * 9 + 1) * Math.cos(y * 7) * (1 - d) : (1 - d) * 1.6];
  });
  if (detail < 2 && !bare) stack(k, 0.16, 0.12, 0.3, 0.72, 0.1, 0.1, { pots: 1, neck: 0 });
  k.foot = [0.5, 0.5];
  return k;
}

function swell(detail: Detail): Kit {
  const k = new Kit();
  const n = [7, 4, 2][detail]!;
  sheet(k, n, n, M.TURF, (s, t) => { const [x, y] = [mix(-0.52, 0.52, s), mix(-0.52, 0.52, t)]; const d = Math.min(1, Math.hypot(x, y) / 0.6); return [x, y, 0.6 * (1 - d ** 2.4) ** 0.8]; });
  k.foot = [0, 0];
  return k;
}

/** Half the width of a way through a wall, and its ring. */
const GAP = 0.18;
const RING = 0.15;
const HIGH = 0.225;
/** The hill round an open hole: how far out it goes and how high it is at `t` (0 its foot, 1 the cut); it draws back from a way in, and its ends meet the next. */
const even = (x: number): number => Math.min(1, Math.max(0, (0.5 - Math.abs(x)) * 6));
const byDoor = (x: number, gap: boolean): number => (gap ? Math.min(1, Math.max(0, (Math.abs(x) - GAP) / 0.3)) ** 0.7 : 1);
const wide = (x: number, gap: boolean): number => mix(0.07, 0.42 - 0.045 * even(x) * (1 + Math.sin(x * 11 + 2)), byDoor(x, gap) * (gap ? mix(1, 0.72, even(x)) : 1));
const bank = (x: number, t: number, gap: boolean): number => (0.288 + 0.012 * even(x) * Math.sin(x * 17)) * mix(0.82, 1, byDoor(x, gap)) * Math.sin((t * Math.PI) / 2) ** 0.9 - 0.03 * (1 - t);
/** A wall along x: boards below, plaster over them, a round rail on top; `out`: the hill goes up against it from +y. */
function wall(gap: boolean, out: boolean, detail: Detail): Kit {
  const k = new Kit();
  const fine = detail === 0;
  for (const [a, b] of gap ? [[-0.545, -GAP], [GAP, 0.545]] as const : [[-0.545, 0.545]] as const) {
    const n = Math.max(1, Math.round((b - a) * [4, 2, 1][detail]!));
    const w = (b - a) / 2;
    for (const turned of out ? [0] : [0, Math.PI]) k.put((a + b) / 2, 0, 0, turned, () => {
      k.quad([-w, -0.03, 0.06], [w, -0.03, 0.06], [w, -0.03, HIGH], [-w, -0.03, HIGH], M.WALL, { nu: n, nv: fine ? 2 : 1 });
      if (detail < 2) k.quad([-w, -0.038, -0.2], [w, -0.038, -0.2], [w, -0.038, 0.07], [-w, -0.038, 0.07], M.PLANK, { nu: n });
      if (fine) k.quad([-w, -0.038, 0.07], [w, -0.038, 0.07], [w, -0.03, 0.074], [-w, -0.03, 0.074], M.BEAM, { nu: n });
    });
    sheet(k, n, [4, 2, 1][detail]!, M.PLANK, (s, t) => [mix(a, b, s), -Math.cos(t * Math.PI) * 0.042, HIGH - 0.01 + Math.sin(t * Math.PI) * 0.032]);
    if (gap && detail < 2) for (const x of [a, b]) if (Math.abs(x) < 0.3) k.quad([x, Math.sign(x) * -0.036, -0.2], [x, Math.sign(x) * 0.036, -0.2], [x, Math.sign(x) * 0.036, HIGH], [x, Math.sign(x) * -0.036, HIGH], M.PLANK);
    if (!out) continue;
    // The hill it is dug into: turf up to the cut, a lip of earth at its edge. (To its own end and no further: at a corner that turns inwards the next room begins there.)
    const [ta, tb] = [Math.max(a, -0.5), Math.min(b, 0.5)];
    const m = Math.max(1, Math.round((b - a) * [9, 4, 2][detail]!));
    sheet(k, m, [5, 2, 1][detail]!, M.TURF, (s, t) => { const x = mix(tb, ta, s); return [x, mix(wide(x, gap), -0.005, t), bank(x, t, gap)]; });
    if (detail < 2) sheet(k, m, 1, M.BARK, (s, t) => { const x = mix(Math.max(a, -0.53), Math.min(b, 0.53), s); return [x, -0.005 - 0.035 * (1 - t), mix(HIGH, bank(x, 1, gap), t)]; });
    if (!fine) continue;
    // Flowers in the grass, a few together.
    const r = rand(gap ? 11 : 5);
    for (let i = 0; i < (gap ? 4 : 9); i++) {
      const [x, t] = [mix(a + 0.05, b - 0.05, (Math.floor(i / 3) + 0.3 + 0.5 * r()) / (gap ? 1.4 : 3)), 0.3 + 0.55 * r()];
      flower(k, x, mix(wide(x, gap), 0, t), bank(x, t, gap), 0.008 + 0.006 * r(), r());
    }
    if (!gap) continue;
    // Before the door: a bed and a bit of fence at each side of the flags. (What lies further out is the way past it.)
    const s = Math.sign(a);
    bed(k, s < 0 ? -0.47 : 0.22, s < 0 ? -0.22 : 0.47, 0.285, 0, 5, 0.03, 7 + s);
    for (let i = 0; i < 5; i++) k.box(s * (0.225 + i * 0.058) - 0.01, s * (0.225 + i * 0.058) + 0.01, 0.336, 0.346, -0.08, 0.062 + 0.012 * r(), M.PLANK, 'b');
    k.box(s < 0 ? -0.475 : 0.21, s < 0 ? -0.21 : 0.475, 0.33, 0.336, 0.038, 0.05, M.PLANK, '');
  }
  if (gap && out && fine) for (let i = 0; i < 4; i++) k.box(-0.055 + 0.012 * Math.sin(i * 5), 0.055 + 0.012 * Math.sin(i * 7), 0.075 + i * 0.068, 0.13 + i * 0.068, -0.05, 0.012, M.STONE, 'b');
  if (gap && detail < 2) {
    const n = fine ? 16 : 9;
    const [from, to] = [-0.75, Math.PI + 0.75];
    for (const turned of [0, Math.PI]) k.put(0, 0, 0, turned, () => (fine ? k.hoop(0, 0, -0.044, 0.12, RING, RING + 0.036, n, M.PLANK, from, to) : k.disc(0, -0.042, 0.12, RING, RING + 0.036, n, M.PLANK, from, to)));
    if (!fine) sheet(k, n, 1, M.PLANK, (s, t) => { const u = mix(0, Math.PI, s); return [Math.cos(u) * (RING + 0.036), mix(0.042, -0.042, t), 0.12 + Math.sin(u) * (RING + 0.036)]; });
  }
  return k;
}
/** The hill round an outer corner: a quarter, from +x to +y. */
function round(detail: Detail): Kit {
  const k = new Kit();
  sheet(k, [7, 3, 2][detail]!, [5, 2, 1][detail]!, M.TURF, (s, t) => { const [a, r] = [mix(-0.06, Math.PI / 2 + 0.06, s), Math.max(1e-3, 0.42 * (1 - t))]; return [Math.cos(a) * r, Math.sin(a) * r, bank(0.5, t, false)]; });
  return k;
}
/** The door itself, shut, seen from both sides. */
function leaf(detail: Detail): Kit {
  const k = new Kit();
  for (const turned of [0, Math.PI]) k.put(0, 0, 0, turned, () => { k.disc(0, -0.012, 0.12, 0, RING, [18, 9, 6][detail]!, M.DOOR); if (!detail) k.lump([0, -0.02, 0.12], [0.014, 0.012, 0.014], 0, 0, 1, M.GOLD).box(-0.13, 0, -0.018, -0.012, 0.155, 0.167, M.IRON, 'nb'); });
  return k;
}

export function holeModel(what: Hole, detail: Detail): Model {
  const k = ((): Kit => {
    switch (what) {
      case 'hill': case 'tall': return closed(what, detail);
      case 'knoll': case 'grass': return knoll(detail, what === 'grass');
      case 'garden': return garden(!detail);
      case 'swell': return swell(detail);
      case 'bankTurn': return round(detail);
      case 'leaf': return leaf(detail);
      default: return wall(what === 'way' || what === 'bankWay', what === 'bank' || what === 'bankWay', detail);
    }
  })();
  if (!/^(hill|tall|knoll|grass)$/.test(what)) k.foot = [0, 0];
  return k.done(detail === 2);
}
