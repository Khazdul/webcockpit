// What lies in a cave, by the room's own words and by the rock it is in: old
// bones, webs, roots, a mine's rails and props, dripstone, rubble, crystals,
// mushrooms. All of it in corners and along the walls. Models as in wares.ts:
// what stands against a wall has it behind it, at +y; what stands in a corner
// has that at (+x, +y). Pure.

import { Kit, M, type Model, type V, rand } from './kit';
import { type Told, flat, tells } from '../../told';

export const DEEPS = ['skeleton', 'web', 'roots', 'rails', 'cart', 'prop', 'spikes', 'rubble', 'crystals', 'fungi'] as const;
export type Deep = (typeof DEEPS)[number];

/** Against a wall, in a corner, or flat along the way through. */
export const STANDS_AT: Readonly<Record<Deep, 'w' | 'c' | 'm'>> = { skeleton: 'c', web: 'c', roots: 'w', rails: 'm', cart: 'c', prop: 'w', spikes: 'c', rubble: 'c', crystals: 'c', fungi: 'c' };

/** The skin of such a thing (glsl.ts): DEEP + the look of the rock (../rock.ts), or one of these colours for its M.ROCK. */
export const DEEP = 64;
export const HUE = { CAP: 29, CRYSTAL: 30, GLOW: 31 } as const;

const SAYS: readonly (readonly [Deep, RegExp])[] = [
  ['cart', /\b(mine ?carts?|carts?|wagons?)\b/i],
  ['rails', /\b(rails?|mine ?carts?|(iron|cart|mine) tracks)\b/i],
  ['web', /\b(cobwebs?|webs?|webbing|spiders?'? silk)\b/i],
  ['skeleton', /\b(bones?|skeletons?|skulls?|corpses?|carcass\w*)\b/i],
  ['crystals', /\b(crystals?|quartz|gems?)\b/i],
  ['fungi', /\b(fung(us|i|al)|mushrooms?|toadstools?)\b/i],
  ['spikes', /\b(stalac\w+|stalag\w+|dripstones?)\b/i],
  ['prop', /\b(props?|wooden (beams?|supports?)|(support|timber)\w* beams?|supports|timbers?|mine ?shaft|pickaxes?)\b/i],
  ['roots', /\b(tree ?roots?|roots(?! of the))\b/i],
  ['rubble', /\b(rubble|boulders?|debris|collapsed|cave-?in|(fallen|loose) (rocks?|stones?))\b/i],
];
/** What a room's words say lies there, at most `most`: what says most of it first. */
export function deepsOf(name: string, desc: string, most = 3): Deep[] {
  return listed(deepSaid(desc, name), most);
}
const deepSaid = (desc: string, name: string): number => SAYS.reduce((all, [, re], i) => all | (re.test(flat(`${name}. ${desc}`)) ? 1 << i : 0), 0);
const listed = (is: number, most: number): Deep[] => SAYS.filter((_, i) => is & (1 << i)).map(([d]) => d).slice(0, most);
const said = tells('deeps', deepSaid);
export const deepsAt = (map: Told, r: number): Deep[] => listed(said(map, r), 3);

const skull = (k: Kit, x: number, y: number, z: number, s = 1): void => {
  k.lump([x, y, z], [0.023 * s, 0.027 * s, 0.022 * s], 1, 0.03, 3, M.PALE).box(x - 0.012 * s, x + 0.012 * s, y - 0.030 * s, y - 0.012 * s, z - 0.022 * s, z - 0.008 * s, M.PALE, '');
  for (const e of [-1, 1]) k.disc(x + e * 0.0095 * s, y - 0.0265 * s, z + 0.002, 0, 0.0065 * s, 6, M.DARK);
};
/** A six-sided crystal that leans. */
const shard = (k: Kit, x: number, y: number, dx: number, dy: number, h: number, r: number): void => {
  const at = (z: number, a: number, q: number): V => [x + dx * z + Math.cos(a) * q, y + dy * z + Math.sin(a) * q, z * h];
  for (let i = 0; i < 6; i++) {
    const [a, b] = [(i / 6) * 2 * Math.PI, ((i + 1) / 6) * 2 * Math.PI];
    k.quad(at(-0.05, a, r * 0.8), at(-0.05, b, r * 0.8), at(0.72, b, r), at(0.72, a, r), M.ROCK).tri(at(0.72, a, r), at(0.72, b, r), at(1, 0, 0), M.ROCK);
  }
};
const cone = (k: Kit, x: number, y: number, r: number, h: number): Kit => k.lathe(x, y, [[r, -0.02], [r * 0.62, h * 0.18], [r * 0.40, h * 0.48], [r * 0.20, h * 0.8], [0, h]], 8, M.ROCK, 0.3);
/** A strand of a web, wide enough to be seen. */
const strand = (k: Kit, a: V, b: V, w: number): void => {
  k.quad([a[0], a[1], a[2] - w], [b[0], b[1], b[2] - w], [b[0], b[1], b[2] + w], [a[0], a[1], a[2] + w], M.PALE);
  k.quad([a[0] - w, a[1] + w, a[2]], [a[0] + w, a[1] - w, a[2]], [b[0] + w, b[1] - w, b[2]], [b[0] - w, b[1] + w, b[2]], M.PALE);
};

export function deepModel(what: Deep): Model {
  const k = new Kit();
  k.foot = [0, 0];
  const next = rand(DEEPS.indexOf(what) * 17 + 5);
  switch (what) {
    case 'skeleton':
      // It sat down against the rock, a long time ago: skull, ribs, long bones on the floor.
      skull(k, 0.045, 0.02, 0.026);
      for (let i = 0; i < 4; i++) {
        const y = -0.02 - i * 0.022, w = 0.034 - i * 0.004;
        k.beam([-w, y + 0.03, 0.004], [-w * 0.55, y + 0.034, 0.036], 0.0055, M.PALE).beam([-w * 0.55, y + 0.034, 0.036], [w * 0.55, y + 0.034, 0.036], 0.0055, M.PALE).beam([w * 0.55, y + 0.034, 0.036], [w, y + 0.03, 0.004], 0.0055, M.PALE);
      }
      k.beam([0, 0.025, 0.036], [0, -0.075, 0.03], 0.007, M.PALE);
      for (const [a, b] of [[[-0.03, -0.09], [-0.085, -0.045]], [[0.02, -0.095], [0.075, -0.075]], [[-0.075, 0.03], [-0.095, 0.085]], [[0.075, -0.055], [0.1, 0.0]], [[-0.09, -0.03], [-0.07, 0.02]]] as const) k.beam([a[0], a[1], 0.007], [b[0], b[1], 0.009], 0.0075, M.PALE).lump([a[0], a[1], 0.008], [0.009, 0.009, 0.008], 0, 0.1, 2, M.PALE).lump([b[0], b[1], 0.009], [0.009, 0.009, 0.008], 0, 0.1, 2, M.PALE);
      break;
    case 'web': {
      // Spun across the corner, from the tops of both walls down to the floor.
      const ends = Array.from({ length: 7 }, (_, i): V => {
        const t = i / 6, a = t * (Math.PI / 2);
        return [0.12 - Math.sin(a) * 0.27, 0.12 - Math.cos(a) * 0.27, 0.235 - 0.20 * Math.sin(t * Math.PI) + 0.02 * next()];
      });
      const heart: V = [0.055, 0.055, 0.185];
      const on = (i: number, t: number): V => [heart[0] + (ends[i]![0] - heart[0]) * t, heart[1] + (ends[i]![1] - heart[1]) * t, heart[2] + (ends[i]![2] - heart[2]) * t - 0.03 * t * (1 - t)];
      for (let i = 0; i < 7; i++) strand(k, heart, on(i, 1), 0.0022);
      for (const t of [0.24, 0.44, 0.64, 0.86]) for (let i = 0; i < 6; i++) strand(k, on(i, t), on(i + 1, t * (0.94 + 0.12 * next())), 0.0017);
      strand(k, heart, [0.13, 0.13, 0.3], 0.0024);
      break;
    }
    case 'roots':
      // Down the wall from above, and out over the floor.
      for (let i = 0; i < 6; i++) {
        const x = -0.17 + i * 0.066 + next() * 0.02, w = 0.0085 + 0.008 * next();
        let at: V = [x, 0.055, 0.31];
        for (let j = 0; j < 5; j++) {
          const to: V = [Math.max(-0.21, Math.min(0.21, at[0] + (next() - 0.5) * 0.06)), j < 3 ? 0.05 - 0.018 * next() : at[1] - 0.04 - 0.035 * next(), j < 3 ? 0.31 - (j + 1) * 0.098 : 0.007];
          k.beam(at, to, w * (1 - j * 0.15), M.BARK, 5);
          if (j === 1 && i % 2) k.beam(at, [at[0] + (at[0] > 0 ? -0.05 : 0.05), 0.045, at[2] - 0.09], w * 0.5, M.BARK, 4);
          at = to;
        }
      }
      break;
    case 'rails':
      for (let i = 0; i < 9; i++) { const x = -0.45 + i * 0.1125; k.box(x - 0.016, x + 0.016, -0.115, 0.115, -0.01, 0.010, M.BEAM, 'b'); }
      for (const y of [-0.075, 0.075]) for (let i = 0; i < 4; i++) k.box(-0.5 + i * 0.25, -0.25 + i * 0.25, y - 0.006, y + 0.006, 0.008, 0.021, M.IRON, 'b');
      return k.done(true);
    case 'cart':
      for (const x of [-0.045, 0.045]) for (const y of [-0.052, 0.052]) k.with((p): V => [x + p[0], y + p[1], 0.026 + p[2]], () => k.disc(0, y < 0 ? -0.008 : 0.008, 0, 0, 0.026, 10, M.IRON).hoop(0, -0.007, 0.007, 0, 0.018, 0.026, 10, M.IRON));
      k.box(-0.075, 0.075, -0.045, 0.045, 0.036, 0.048, M.BEAM, '');
      // Its box is wider at the top; ore in it.
      for (const [ax, ay, bx, by] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
        const lo = (x: number, y: number): V => [x * 0.06, y * 0.04, 0.048], hi = (x: number, y: number): V => [x * 0.085, y * 0.06, 0.118], in_ = (x: number, y: number): V => [x * 0.074, y * 0.049, 0.118], deep = (x: number, y: number): V => [x * 0.066, y * 0.044, 0.085];
        k.quad(lo(ax, ay), lo(bx, by), hi(bx, by), hi(ax, ay), M.PLANK, { nu: 2 }).quad(hi(ax, ay), hi(bx, by), in_(bx, by), in_(ax, ay), M.IRON).quad(in_(ax, ay), in_(bx, by), deep(bx, by), deep(ax, ay), M.DARK);
      }
      k.lump([0, 0, 0.085], [0.068, 0.045, 0.034], 1, 0.22, 6, M.ROCK);
      break;
    case 'prop':
      // Two props and a beam over them, against the rock; a pick stands by.
      for (const x of [-0.13, 0.13]) k.beam([x * 1.12, 0.012, -0.02], [x, 0.03, 0.262], 0.017, M.BEAM, 5).box(x * 1.12 - 0.028, x * 1.12 + 0.028, -0.014, 0.04, 0, 0.014, M.PLANK, 'b');
      k.beam([-0.19, 0.032, 0.274], [0.19, 0.028, 0.280], 0.019, M.BEAM, 5);
      for (const x of [-0.06, 0.0, 0.06]) k.box(x - 0.024, x + 0.024, 0.036, 0.05, 0.02, 0.262, M.PLANK, 'b');
      k.beam([0.07, -0.035, 0], [0.085, 0.025, 0.15], 0.006, M.PLANK).beam([0.040, 0.018, 0.138], [0.086, 0.022, 0.152], 0.007, M.IRON).beam([0.086, 0.022, 0.152], [0.130, 0.020, 0.136], 0.007, M.IRON);
      break;
    case 'spikes':
      cone(k, 0.05, 0.05, 0.052, 0.25); cone(k, -0.04, 0.065, 0.036, 0.15); cone(k, 0.07, -0.045, 0.034, 0.17); cone(k, -0.005, -0.01, 0.026, 0.085); cone(k, -0.1, 0.075, 0.022, 0.07); cone(k, 0.085, -0.105, 0.02, 0.06);
      break;
    case 'rubble':
      for (const [x, y, r] of [[0.06, 0.05, 0.06], [-0.035, 0.07, 0.042], [0.075, -0.045, 0.04], [-0.005, -0.005, 0.034], [-0.09, 0.055, 0.021], [0.035, -0.095, 0.023], [-0.065, -0.02, 0.016], [0.1, -0.1, 0.017], [0.03, 0.05, 0.03]] as const) k.lump([x, y, r * (x === 0.03 ? 2.5 : 0.45)], [r, r * (0.75 + 0.3 * next()), r * 0.72], r > 0.05 ? 1 : 0, 0.22, Math.round(r * 900 + x * 300) + 40, M.ROCK);
      break;
    case 'crystals':
      for (const [x, y, dx, dy, h, r] of [[0.05, 0.05, 0.0, -0.01, 0.2, 0.024], [0.0, 0.06, -0.05, 0.01, 0.13, 0.018], [0.065, -0.01, 0.02, -0.055, 0.14, 0.018], [0.015, 0.012, -0.045, -0.045, 0.09, 0.013], [-0.05, 0.075, -0.06, 0.0, 0.07, 0.011], [0.08, -0.065, 0.01, -0.06, 0.075, 0.012]] as const) shard(k, x, y, dx, dy, h, r);
      break;
    case 'fungi':
      for (const [x, y, h, r] of [[0.05, 0.05, 0.085, 0.042], [-0.01, 0.07, 0.05, 0.028], [0.075, -0.02, 0.058, 0.03], [0.01, 0.005, 0.032, 0.02], [-0.06, 0.08, 0.028, 0.017], [0.085, -0.08, 0.034, 0.019], [-0.03, 0.035, 0.018, 0.012], [0.045, -0.05, 0.022, 0.013]] as const) k.lathe(x, y, [[r * 0.32, -0.01], [r * 0.24, h * 0.7]], 6, M.PALE, 0.7).lathe(x, y, [[r * 0.35, h * 0.78], [r, h * 0.72], [r * 0.86, h * 1.02], [r * 0.42, h * 1.24], [0, h * 1.3]], 9, M.ROCK, 0.6);
      break;
  }
  return k.done();
}
