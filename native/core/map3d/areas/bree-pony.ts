// The Prancing Pony: one great house of three floors along the East Road, with two wings that run back towards the
// hill, a gabled porch over its door, and its sign, a white pony, on the lamp before it. Made by hand.

import { type GableRoof, dormer, gable, gate, pane, stack } from '../land/dusk/houses';
import { still } from './bree-yards';
import { CORNER, Kit, M, type Model, type V } from '../land/dusk/kit';

type Detail = 0 | 1 | 2;

/** Of the main house: half as long, its walls before and behind (y), its floors, eaves and ridge. */
const LONG = 1.43;
const [FRONT, BACK] = [-0.4, 0.33];
const [ONE, TWO, EAVE, RIDGE] = [0.235, 0.455, 0.655, 1.2];
const MID = (FRONT + BACK) / 2;
const DEEP = -0.35;
/** Of a wing: half as wide, how far back it goes, its eaves and ridge; where the two are. */
const WING = { half: 0.355, end: 1.43, eave: 0.52, ridge: 0.98 } as const;
const WINGS = [0, 1] as const;
/** Over its door. */
const PORCH = { x: 1, half: 0.29, out: -0.485, eave: 0.69, ridge: 1.075 } as const;

/** Every floor leans out a little over the one below; and nothing of it is quite straight any more. `x`: of its own middle. */
const old = (k: Kit, x: number, y: number): Kit => k.warp((p) => {
  const [u, v] = [p[0] + x, p[1] + y], up = Math.max(0, p[2]);
  return [p[0] + 0.008 * Math.sin(p[2] * 6 + v * 4) * Math.min(1, up * 3), p[1] + 0.007 * Math.sin(p[2] * 7 + u * 3) * Math.min(1, up * 3), p[2] - up * (0.028 * Math.cos(u * 1.15) + 0.012 * Math.sin(u * 5.1 + v * 2.3))];
});
function strip(k: Kit, a: number, b: number, c: number, d: number, wide: number): void {
  const l = Math.hypot(c - a, d - b) || 1;
  const [nx, nz] = [(-(d - b) / l) * wide * 0.5, ((c - a) / l) * wide * 0.5];
  k.quad([a - nx, -0.011, b - nz], [c - nx, -0.011, d - nz], [c + nx, -0.011, d + nz], [a + nx, -0.011, b + nz], M.BEAM);
}
/** A long wall that looks to -y, from x0 to x1: stone below, timber and plaster above, a window in every bay. `floors`: two or three. */
function face(k: Kit, x0: number, x1: number, floors: 2 | 3, eave: number, d: Detail, free: readonly (readonly [number, number])[] = []): void {
  const rows = floors === 3 ? [[ONE, TWO, 0.022], [TWO, eave, 0.044]] as const : [[ONE, eave, 0.022]] as const;
  k.quad([x0, 0, DEEP], [x1, 0, DEEP], [x1, 0, ONE], [x0, 0, ONE], M.STONE, { nu: d ? 1 : 4, nv: d ? 1 : 3 });
  const bays = Math.max(1, Math.round((x1 - x0) / 0.235)), wide = (x1 - x0) / bays;
  for (const [z0, z1, out] of rows) k.put(0, -out, 0, 0, () => {
    k.quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], M.WALL, { nu: d ? 1 : 4, nv: d ? 1 : 2 });
    k.quad([x0, 0.022, z0], [x0, 0, z0], [x1, 0, z0], [x1, 0.022, z0], M.BEAM);
    if (d > 1) return;
    strip(k, x0, z0 + 0.012, x1, z0 + 0.012, 0.034);
    strip(k, x0, z1 - 0.012, x1, z1 - 0.012, 0.026);
    for (let i = 0; i <= bays; i++) if (!d || i % 2 === 0) strip(k, x0 + i * wide, z0, x0 + i * wide, z1, 0.026);
  });
  for (let i = 0; i < bays; i++) {
    const x = x0 + (i + 0.5) * wide;
    if (free.some(([a, b]) => x > a && x < b)) continue;
    for (const [n, [z0, z1, out]] of rows.entries()) k.put(x, -out, 0, 0, () => {
      const [w, h] = [n ? 0.105 : 0.125, (z1 - z0) * 0.5], z = z0 + (z1 - z0) * 0.27;
      if (d) k.quad([-w / 2, -0.012, z], [w / 2, -0.012, z], [w / 2, -0.012, z + h], [-w / 2, -0.012, z + h], M.WINDOW, { unit: true }).gleam(0, -0.02, z + h / 2, 0.11);
      else pane(k, 0, z, w, h, { box: !n && i % 2 === 0, shut: n === 0 && i % 2 === 1 });
      if (!d && i % 3 === n) { strip(k, -wide / 2 + 0.01, z0 + 0.02, -w / 2 - 0.01, z1 - 0.03, 0.018); strip(k, wide / 2 - 0.01, z0 + 0.02, w / 2 + 0.01, z1 - 0.03, 0.018); }
    });
    if (d < 2 && i % 2 === 0) k.put(x, 0, 0, 0, () => (d ? k.quad([-0.055, -0.012, 0.07], [0.055, -0.012, 0.07], [0.055, -0.012, 0.165], [-0.055, -0.012, 0.165], M.WINDOW, { unit: true }).gleam(0, -0.02, 0.12, 0.11) : pane(k, 0, 0.07, 0.12, 0.095, { shut: true })));
  }
}
/** The wall under a gable that looks to -y. */
function peak(k: Kit, w: number, z0: number, z1: number, d: Detail): void {
  k.quad([-w, 0, z0], [w, 0, z0], [w / 2, 0, (z0 + z1) / 2], [-w / 2, 0, (z0 + z1) / 2], M.WALL).tri([-w / 2, 0, (z0 + z1) / 2], [w / 2, 0, (z0 + z1) / 2], [0, 0, z1], M.WALL);
  if (d > 1) return;
  strip(k, -w, z0 + 0.01, w, z0 + 0.01, 0.028);
  strip(k, 0, z0 + 0.2, 0, z1 - 0.03, 0.024);
  for (const s of [-1, 1]) strip(k, s * w * 0.62, z0 + 0.02, s * w * 0.1, z1 - 0.08, 0.02);
  if (d) k.quad([-0.055, -0.014, z0 + 0.07], [0.055, -0.014, z0 + 0.07], [0.055, -0.014, z0 + 0.17], [-0.055, -0.014, z0 + 0.17], M.WINDOW, { unit: true }).gleam(0, -0.02, z0 + 0.12, 0.1);
  else pane(k, 0, z0 + 0.075, 0.11, 0.1);
}
const roof = (k: Kit, d: Detail, o: Omit<GableRoof, 'thick' | 'nx' | 'nv'>): void => gable(k, { ...o, thick: 0.036, nx: d > 1 ? 2 : d ? 3 : 6, nv: d > 1 ? 1 : d ? 2 : 3, bend: -0.014 });

/** Half of the main house: the west one (s = -1) or the east one, which has the door. Its own middle is at x = s * 0.72. */
function house(d: Detail, s: -1 | 1): Model {
  const k = new Kit(), at = s * 0.72;
  k.with((p) => [p[0] - at, p[1], p[2]], () => {
    const [x0, x1] = s < 0 ? [-LONG, 0] : [0, LONG];
    const door: readonly [number, number] = [PORCH.x - PORCH.half, PORCH.x + PORCH.half];
    k.put(0, FRONT, 0, 0, () => face(k, x0, x1, 3, EAVE, d, s > 0 ? [door] : []));
    k.put(0, BACK, 0, Math.PI, () => face(k, -x1, -x0, 3, EAVE, d === 0 ? 1 : 2, WINGS.map((x) => [-x - WING.half, -x + WING.half])));
    // Its end, with a gable.
    k.put(s * LONG, MID, 0, (s * Math.PI) / 2, () => { face(k, FRONT - MID, BACK - MID, 3, EAVE, d); k.put(0, -0.044, 0, 0, () => peak(k, (BACK - FRONT) / 2 + 0.03, EAVE, RIDGE - 0.03, d)); });
    k.with((p) => [p[0], p[1] + MID, p[2]], () => {
      roof(k, d, { x0: s < 0 ? -LONG - 0.11 : 0, x1: s < 0 ? 0 : LONG + 0.11, w: (BACK - FRONT) / 2 + 0.115, ez: EAVE - 0.05, rz: RIDGE });
      if (!d) k.beam([s < 0 ? -LONG - 0.12 : 0, 0, RIDGE], [s < 0 ? 0 : LONG + 0.12, 0, RIDGE], 0.026, M.ROOF, 5);
      for (const x of s < 0 ? [-1.12, -0.68, -0.24] : [0.24]) {
        if (d < 2) dormer(k, x, 0.335, 0.755, 0.08);
        else k.quad([x - 0.06, -0.34, 0.76], [x + 0.06, -0.34, 0.76], [x + 0.06, -0.34, 0.88], [x - 0.06, -0.34, 0.88], M.WINDOW, { unit: true }).gleam(x, -0.36, 0.82, 0.12);
      }
    });
    if (s > 0) {
      // The porch: a room over the door, on posts, with a gable of its own.
      k.put(PORCH.x, PORCH.out, 0, 0, () => {
        const w = PORCH.half, back = FRONT - PORCH.out;
        k.quad([-w, 0, ONE + 0.06], [w, 0, ONE + 0.06], [w, 0, PORCH.eave], [-w, 0, PORCH.eave], M.WALL, { nu: d ? 1 : 2, nv: d ? 1 : 2 });
        k.quad([w, back, ONE + 0.06], [-w, back, ONE + 0.06], [-w, 0, ONE + 0.06], [w, 0, ONE + 0.06], M.BEAM);
        for (const e of [-1, 1]) { const [a, b]: [V, V] = [[e * w, 0, ONE + 0.06], [e * w, back, ONE + 0.06]]; const [p, q] = e > 0 ? [a, b] : [b, a]; k.quad(p, q, [q[0], q[1], PORCH.eave], [p[0], p[1], PORCH.eave], M.WALL); }
        peak(k, w, PORCH.eave, PORCH.ridge - 0.03, d);
        if (d < 2) {
          for (const z of [ONE + 0.075, PORCH.eave - 0.012]) strip(k, -w, z, w, z, 0.034);
          for (const x of [-w + 0.013, -0.1, 0.1, w - 0.013]) strip(k, x, ONE + 0.06, x, PORCH.eave, 0.026);
          for (const e of [-1, 1]) { strip(k, e * 0.27, ONE + 0.1, e * 0.12, 0.44, 0.02); strip(k, e * 0.27, PORCH.eave - 0.04, e * 0.12, 0.5, 0.02); }
          for (const e of [-1, 1]) k.box(e * (w - 0.02) - 0.022, e * (w - 0.02) + 0.022, 0, 0.044, DEEP, ONE + 0.06, M.BEAM, 'bt');
          for (const e of [-1, 1]) k.beam([e * (w - 0.03), 0.02, 0.17], [e * 0.15, 0.02, ONE + 0.055], 0.02, M.BEAM);
          // Broad steps, and its name over the door.
          k.box(-0.2, 0.2, -0.015, back, -0.2, 0.03, M.STONE, 'nb').box(-0.15, 0.15, 0.03, back, 0.03, 0.05, M.STONE, 'nb');
          k.quad([-0.17, -0.02, 0.45], [0.17, -0.02, 0.45], [0.17, -0.02, 0.5], [-0.17, -0.02, 0.5], M.GOLD);
        }
        if (d) k.quad([-0.08, -0.014, 0.35], [0.08, -0.014, 0.35], [0.08, -0.014, 0.44], [-0.08, -0.014, 0.44], M.WINDOW, { unit: true }).gleam(0, -0.02, 0.4, 0.14);
        else { pane(k, 0, 0.35, 0.15, 0.085); for (const e of [-1, 1]) pane(k, e * 0.05, 0.535, 0.085, 0.09); }
      });
      k.put(PORCH.x, FRONT, 0, 0, () => { if (d < 2) gate(k, 0, 0.17, 0.215, { lamp: true, step: 0.05 }); else k.quad([-0.09, -0.012, -0.05], [0.09, -0.012, -0.05], [0.09, -0.012, 0.21], [-0.09, -0.012, 0.21], M.DOOR); for (const e of [-1, 1]) k.quad([e * 0.17 - 0.03, -0.012, 0.09], [e * 0.17 + 0.03, -0.012, 0.09], [e * 0.17 + 0.03, -0.012, 0.18], [e * 0.17 - 0.03, -0.012, 0.18], M.WINDOW, { unit: true }).gleam(e * 0.17, -0.1, 0.13, 0.16); });
      // (Its ridge runs back into the great roof.)
      k.put(PORCH.x, 0, 0, Math.PI / 2, () => roof(k, d, { x0: PORCH.out - 0.05, x1: MID - 0.03, w: PORCH.half + 0.06, ez: PORCH.eave - 0.05, rz: PORCH.ridge }));
      if (!d) k.lump([PORCH.x, PORCH.out - 0.05, PORCH.ridge + 0.03], [0.014, 0.014, 0.035], 0, 0, 1, M.GOLD);
    }
    for (const [x, y, z, w, l] of s < 0 ? [[-LONG - 0.03, MID + 0.02, 1.5, 0.14, 0.24], [-0.46, MID + 0.1, 1.47, 0.15, 0.19]] as const : [[0.52, MID + 0.1, 1.49, 0.16, 0.2]] as const) stack(k, x, y, x < -LONG ? DEEP : 0.8, z, w, l, { pots: d ? 0 : 2, neck: x < -LONG ? 0.6 : 0.82 });
  });
  k.foot = [0.72, 0.4];
  return old(k, at, 0).done(d > 0);
}
/** One of the wings, its middle at (0, 0.88). */
function wing(d: Detail, x: number): Model {
  const k = new Kit(), at = 0.88;
  k.with((p) => [p[0], p[1] - at, p[2]], () => {
    const [from, to] = [BACK - 0.02, WING.end];
    for (const s of [-1, 1]) k.put(s * WING.half, 0, 0, (s * Math.PI) / 2, () => face(k, s > 0 ? from : -to, s > 0 ? to : -from, 2, WING.eave, d));
    k.put(0, to, 0, Math.PI, () => { face(k, -WING.half, WING.half, 2, WING.eave, d); k.put(0, -0.022, 0, 0, () => peak(k, WING.half + 0.022, WING.eave, WING.ridge - 0.03, d)); });
    k.put(0, 0, 0, Math.PI / 2, () => { roof(k, d, { x0: 0.05, x1: to + 0.075, w: WING.half + 0.095, ez: WING.eave - 0.045, rz: WING.ridge }); if (!d) k.beam([0.1, 0, WING.ridge], [to + 0.08, 0, WING.ridge], 0.024, M.ROOF, 5); });
    stack(k, x ? 0.1 : -0.1, 1.12, 0.6, 1.24, 0.13, 0.16, { pots: d ? 0 : 1, neck: 0.62 });
  });
  if (x) k.smoke = null;
  return old(k, x, at).done(d > 0);
}

/** Moved, then turned. (The shade in the corners is worked out for what lies near a model's own middle.) */
function moved(m: Model, x: number, y: number, turn: number): Model {
  const data = m.data.slice(), [c, s] = [Math.cos(turn), Math.sin(turn)];
  const round = (u: number, v: number): [number, number] => [c * u - s * v, s * u + c * v];
  for (let i = 0; i < data.length; i += CORNER) {
    [data[i], data[i + 1]] = round(data[i]! + x, data[i + 1]! + y);
    [data[i + 3], data[i + 4]] = round(data[i + 3]!, data[i + 4]!);
  }
  return { ...m, data, gleams: m.gleams.map((g) => ({ ...g, at: [...round(g.at[0] + x, g.at[1] + y), g.at[2]], to: round(...g.to) })), smoke: m.smoke && [...round(m.smoke[0] + x, m.smoke[1] + y), m.smoke[2]] };
}
/** Its four parts, each in the place of the roof that the Landscape would put over a room of it: that room's middle on the map, and how it turns the roof. */
export const PARTS: readonly { name: string; x: number; y: number; make: (d: Detail) => Model }[] = [
  { name: 'ponyWest', x: 236.5, y: -95.5, make: (d) => moved(house(d, -1), -0.72, 0, -Math.PI / 2) },
  { name: 'ponyEast', x: 237.5, y: -95.5, make: (d) => moved(house(d, 1), 0.72 - 1, 0, -Math.PI / 2) },
  { name: 'ponyWing', x: 236.5, y: -94.5, make: (d) => moved(wing(d, 0), 0, 0.88 - 1, Math.PI / 2) },
  { name: 'ponyWing2', x: 237.5, y: -94.5, make: (d) => moved(wing(d, 1), 0, 0.88 - 1, Math.PI) },
];

/** The sign: a lamp post of iron with an arm, and on it a board with a white pony that rears. It looks to -y. */
export function sign(d: Detail): Model {
  const k = new Kit();
  k.lathe(0, 0, [[0.05, -0.1], [0.05, 0.03], [0.03, 0.05], [0.018, 0.09], [0.013, 0.12]], d ? 6 : 10, M.IRON, 0.5);
  k.beam([0, 0, 0.1], [0, 0, 0.62], 0.02, M.IRON, d ? 4 : 6);
  k.box(-0.032, 0.032, -0.032, 0.032, 0.62, 0.7, M.LAMP, '').lathe(0, 0, [[0.055, 0.7], [0.02, 0.735], [0, 0.765]], 4, M.IRON, 1, Math.PI / 4).box(-0.038, 0.038, -0.038, 0.038, 0.608, 0.62, M.IRON, '').gleam(0, 0, 0.66, 0.26);
  const [x0, x1, z0, z1] = [0.045, 0.325, 0.29, 0.52];
  k.beam([0, 0, 0.565], [x1 + 0.02, 0, 0.565], 0.014, M.IRON).beam([0, 0, 0.44], [0.1, 0, 0.56], 0.011, M.IRON);
  for (const x of [x0 + 0.03, x1 - 0.03]) k.beam([x, 0, z1], [x, 0, 0.565], 0.007, M.IRON);
  k.box(x0, x1, -0.012, 0.012, z0, z1, M.DOOR, '');
  const g = 0.014;
  for (const [a, b, c, e] of [[x0, x1, z0, z0 + g], [x0, x1, z1 - g, z1], [x0, x0 + g, z0, z1], [x1 - g, x1, z0, z1]] as const) k.box(a, b, -0.017, 0.017, c, e, M.GOLD, '');
  // The pony, in flat pieces against the clock (u, v of the board).
  const PONY: readonly (readonly (readonly [number, number])[])[] = [
    [[0.28, 0.40], [0.44, 0.36], [0.62, 0.52], [0.66, 0.70], [0.50, 0.68], [0.34, 0.60]],
    [[0.54, 0.62], [0.66, 0.60], [0.74, 0.78], [0.68, 0.90], [0.60, 0.84]],
    [[0.68, 0.90], [0.70, 0.78], [0.84, 0.70], [0.87, 0.76], [0.76, 0.90]],
    [[0.28, 0.42], [0.31, 0.26], [0.27, 0.12], [0.34, 0.12], [0.39, 0.27], [0.42, 0.40]],
    [[0.38, 0.40], [0.46, 0.27], [0.43, 0.13], [0.50, 0.13], [0.53, 0.28], [0.48, 0.42]],
    [[0.60, 0.52], [0.76, 0.52], [0.80, 0.42], [0.85, 0.44], [0.80, 0.59], [0.64, 0.62]],
    [[0.56, 0.48], [0.68, 0.40], [0.68, 0.30], [0.73, 0.30], [0.74, 0.44], [0.62, 0.55]],
    [[0.32, 0.60], [0.22, 0.56], [0.14, 0.34], [0.22, 0.38], [0.30, 0.48]],
  ];
  if (d < 2) for (const p of PONY) for (let i = 1; i + 1 < p.length; i++) {
    const at = (q: readonly [number, number], y: number): V => [x0 + q[0] * (x1 - x0), y, z0 + q[1] * (z1 - z0)];
    k.tri(at(p[0]!, -0.0145), at(p[i]!, -0.0145), at(p[i + 1]!, -0.0145), M.PALE).tri(at(p[0]!, 0.0145), at(p[i + 1]!, 0.0145), at(p[i]!, 0.0145), M.PALE);
  } else k.quad([0.13, -0.014, 0.34], [0.23, -0.014, 0.34], [0.25, -0.014, 0.48], [0.15, -0.014, 0.44], M.PALE);
  return k.done(true);
}

/** The fountain in the square: eight sides of stone, a slim pillar, and a bowl on it. */
export function fountain(d: Detail): Model {
  const k = new Kit(), n = d ? 8 : 16;
  k.lathe(0, 0, [[0.235, -0.1], [0.235, 0.022], [0.2, 0.026], [0.195, 0.095], [0.212, 0.1], [0.212, 0.118], [0.168, 0.118], [0.162, 0.06]], 8, M.BLOCK, 1, Math.PI / 8);
  for (const [r, z] of [[0.17, 0.092], [0.08, 0.292]] as const) still(k, Array.from({ length: 8 }, (_, i): V => [Math.cos((i / 8) * 2 * Math.PI + Math.PI / 8) * r, Math.sin((i / 8) * 2 * Math.PI + Math.PI / 8) * r, z]));
  k.lathe(0, 0, [[0.05, 0.05], [0.045, 0.12], [0.024, 0.15], [0.022, 0.24], [0.05, 0.262], [0.09, 0.285], [0.092, 0.3], [0.078, 0.296]], n, M.BLOCK, 0.5);
  k.lathe(0, 0, [[0.017, 0.28], [0.014, 0.34], [0.026, 0.356], [0, 0.395]], d ? 6 : 10, M.BLOCK, 0.5);
  return k.done(true);
}
