// Insides of what is no house: a tent, a wagon, a coach, a floor in a tree, a mill, an
// orcs' hovel. Each has a floor and a wall of its own, seen when it is open.
// A wall is a quarter of it, over the side at +y. Pure.
import { Kit, M, type Model, type V, rand } from './kit';

export const SHELLS = ['tent', 'wagon', 'coach', 'flet', 'mill', 'hovel'] as const;
export type Shell = (typeof SHELLS)[number];
export type ShellPart = 'Floor' | 'Wall' | 'Gap';
interface How {
  /** Out from the middle to a side, how square it is (2: round), how high, how much narrower at the top. */
  r: number; square: number; high: number; lean: number;
  part: number; floor: number;
}
const HOW: Readonly<Record<Shell, How>> = {
  tent: { r: 0.47, square: 4, high: 0.2, lean: 0.07, part: M.WALL, floor: M.FLOOR },
  wagon: { r: 0.45, square: 14, high: 0.12, lean: 0, part: M.PLANK, floor: M.PLANK },
  coach: { r: 0.45, square: 14, high: 0.2, lean: 0, part: M.WALL, floor: M.OAK },
  flet: { r: 0.47, square: 3, high: 0.1, lean: 0, part: M.PALE, floor: M.PALE },
  mill: { r: 0.47, square: 4, high: 0.225, lean: 0.03, part: M.PLANK, floor: M.PLANK },
  hovel: { r: 0.47, square: 4, high: 0.18, lean: 0.05, part: M.WALL, floor: M.FLOOR },
};
/** Half as wide as a way in. */
export const WAY = 0.17;
const TAU = Math.PI * 2;

export function shellModel(what: Shell, part: ShellPart): Model {
  const k = new Kit();
  const h = HOW[what];
  const out = (t: number): number => h.r / (Math.abs(Math.cos(t)) ** h.square + Math.abs(Math.sin(t)) ** h.square) ** (1 / h.square);
  const at = (t: number, z: number, more = 0): V => { const r = (out(t) + more) * (1 - h.lean * Math.max(0, z / h.high)); return [Math.cos(t) * r, Math.sin(t) * r, z]; };
  k.foot = [0, 0];
  if (part === 'Floor') {
    const n = 24;
    const z = 0.013;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      const p = (t: number, s: number): V => { const [x, y] = at(t, 0); return [x * s, y * s, z]; };
      k.tri([0, 0, z], p(a, 0.5), p(b, 0.5), h.floor).quad(p(a, 0.5), p(a, 1), p(b, 1), p(b, 0.5), h.floor);
    }
    if (what === 'flet') {
      // The tree it is built in stands beside it, cut as the house is.
      k.lathe(0.43, 0.43, [[0.13, -0.2], [0.085, 0.03], [0.075, 0.34]], 9, M.BARK, 0.3).lathe(0.43, 0.43, [[0.075, 0.34], [0, 0.34]], 9, M.CUT, 1);
      k.beam([0.42, 0.43, 0.2], [0.3, 0.5, 0.4], 0.03, M.BARK, 5).beam([0.43, 0.42, 0.24], [0.5, 0.28, 0.42], 0.026, M.BARK, 5);
    } else if (what === 'wagon' || what === 'coach') {
      for (const y of [-0.475, 0.475]) for (const x of [-0.31, 0.31]) k.put(x, y, 0.075, y > 0 ? Math.PI : 0, () => {
        k.hoop(0, 0.014, -0.014, 0, 0.08, 0.1, 12, M.BEAM).lump([0, 0, 0], [0.02, 0.02, 0.02], 0, 0, 1, M.BEAM);
        for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI; k.beam([Math.cos(t) * 0.085, 0, Math.sin(t) * 0.085], [-Math.cos(t) * 0.085, 0, -Math.sin(t) * 0.085], 0.012); }
      });
      // A bench at the front and one at the back, and the driver's board over the one.
      if (what === 'coach') for (const s of [-1, 1]) {
        const [a, b] = [s * 0.43, s * 0.27];
        k.box(Math.min(a, b), Math.max(a, b), -0.4, 0.4, 0, 0.065, M.PLANK).box(Math.min(a, b) + 0.008, Math.max(a, b) - 0.008, -0.39, 0.39, 0.065, 0.088, M.CLOTH);
        k.box(Math.min(a, s * 0.415), Math.max(a, s * 0.415), -0.39, 0.39, 0.088, 0.185, M.CLOTH);
      }
    }
    return k.done(true);
  }
  const next = rand(part === 'Gap' ? 5 : 3);
  // Where a way in begins on either side of the middle.
  const edge = Math.atan2(h.r, WAY);
  const runs = part === 'Gap' ? [[Math.PI / 4, edge], [Math.PI - edge, (Math.PI * 3) / 4]] as const : [[Math.PI / 4, (Math.PI * 3) / 4]] as const;
  for (const [from, to] of runs) {
    const n = Math.max(2, Math.round((to - from) * 6));
    const post = (t: number, high: number, thick: number, stuff: number): Kit => k.beam(at(t, -0.15), at(t, high), thick, stuff, 5);
    for (let i = 0; i < n; i++) {
      const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
      if (what === 'flet') {
        k.beam(at(a, h.high), at(b, h.high), 0.014, M.PALE, 5).beam(at(a, 0.05), at(b, 0.05), 0.009, M.PALE);
        post(a, h.high, 0.014, M.PALE);
        k.quad(at(a, -0.05), at(b, -0.05), at(b, 0.014), at(a, 0.014), M.PALE).quad(at(b, -0.05), at(a, -0.05), at(a, 0.014), at(b, 0.014), M.PALE);
        continue;
      }
      const wall = (z0: number, z1: number, thick: number, stuff: number): void => {
        k.quad(at(b, z0, thick), at(a, z0, thick), at(a, z1, thick), at(b, z1, thick), stuff, { soft: 0.5 });
        k.quad(at(a, z0, -thick), at(b, z0, -thick), at(b, z1, -thick), at(a, z1, -thick), stuff, { soft: 0.5 });
        k.quad(at(a, z1, -thick), at(b, z1, -thick), at(b, z1, thick), at(a, z1, thick), stuff);
      };
      if (what === 'mill') wall(-0.2, 0.07, 0.03, M.STONE);
      wall(what === 'mill' ? 0.07 : -0.15, h.high, what === 'mill' ? 0.02 : what === 'wagon' || what === 'coach' ? 0.014 : 0.008, h.part);
      if (what === 'coach') k.beam(at(a, h.high), at(b, h.high), 0.03, M.BEAM);
      if (what === 'mill') k.beam(at(a, h.high), at(b, h.high), 0.045, M.BEAM);
      if (what === 'tent') k.beam(at(a, h.high), at(b, h.high), 0.014, M.PALE);
      if (what === 'hovel') post((a + b) / 2, h.high + 0.03 + 0.09 * next(), 0.022, M.BARK);
    }
    for (const t of [from, to]) {
      if (what === 'tent') post(t, h.high + 0.03, 0.02, M.BEAM);
      else if (what === 'mill') post(t, h.high + 0.01, 0.045, M.BEAM);
      else if (what === 'wagon' || what === 'coach') post(t, h.high + 0.01, 0.03, M.BEAM);
      else if (what === 'hovel') post(t, h.high + 0.1, 0.028, M.BARK);
      else post(t, h.high + 0.015, 0.018, M.PALE);
    }
  }
  return k.done();
}
