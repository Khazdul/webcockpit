// What stands, seen from so high up that a room is some 8 px: a house is then
// its walls, its roof and a light in a window, and a wall a bar. Some twenty
// triangles, in the same stuffs as the real ones, so that nothing changes
// colour as one rises (../rank.ts says when). Pure.

import type { Home } from './folk';
import { Kit, M, type Model, type V } from './kit';
import type { Yard } from './yards';

const DEEP = -0.3;
type Form = 'gable' | 'tent' | 'block' | 'mound';
const FORM: Partial<Record<Home, readonly [Form, number, number]>> = {
  barrow: ['mound', 0, 0.36], dugout: ['mound', 0, 0.3], burrowed: ['gable', 0.22, 0.66],
  tent: ['tent', 0, 0.7], pavilion: ['tent', 0.42, 0.95], flet: ['tent', 0.62, 1.15], mill: ['tent', 0.6, 1.0], hovel: ['tent', 0.12, 0.45],
  tower: ['block', 0, 1.15], dwarven: ['block', 0, 0.62], ruin: ['block', 0, 0.36], barn: ['gable', 0.36, 0.86], hut: ['gable', 0.26, 0.6], cottage: ['gable', 0.26, 0.72], thatched: ['gable', 0.24, 0.74],
};
export function farHome(home: Home, other = 0): Model {
  const k = new Kit();
  const [form, eave, top] = (home === 'elven' && other === 1 ? (['tent', 0.6, 1.35] as const) : FORM[home]) ?? ['gable', 0.42, 0.92];
  const [x, y] = [0.46, 0.45];
  if (home === 'hive') return k.lathe(0, 0, [[0.3, DEEP], [0.25, 0.3], [0, 0.5]], 6, M.HAY, 0.3).done(true);
  if (home === 'coach') {
    k.quad([-0.38, -0.2, 0], [0.3, -0.2, 0], [0.3, -0.2, 0.2], [-0.38, -0.2, 0.2], M.BEAM).quad([0.3, 0.2, 0], [-0.38, 0.2, 0], [-0.38, 0.2, 0.2], [0.3, 0.2, 0.2], M.BEAM);
    return k.box(-0.27, 0.15, -0.15, 0.15, 0.1, 0.43, M.WALL, 'bt').box(-0.295, 0.18, -0.175, 0.175, 0.43, 0.465, M.ROOF, 'b').done(true);
  }
  if (home === 'fallen') {
    // White walls of uneven height, and what is left of the roof over a corner.
    for (const [a, b, c, d, h, e] of [[-x, y, x, y, 0.44, 0.34], [x, y, x, -y, 0.36, 0.1], [-x, -y, -x, y, 0.2, 0.44], [-x, -y, -0.1, -y, 0.2, 0.08]] as const) k.quad([a, b, DEEP], [c, d, DEEP], [c, d, e], [a, b, h], M.WALL).quad([c, d, DEEP], [a, b, DEEP], [a, b, h], [c, d, e], M.WALL);
    return k.quad([-x, y * 0.1, 0.43], [0.05, y * 0.1, 0.43], [0, y, 0.6], [-x, y, 0.6], M.ROOF).quad([-x, -y, 0.02], [x, -y, 0.02], [x, y, 0.02], [-x, y, 0.02], M.PALE).done(true);
  }
  const at: V[] = [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]];
  const walls = (h: number, part: number): void => at.forEach((a, i) => {
    const b = at[(i + 1) % 4]!;
    k.quad([a[0], a[1], DEEP], [b[0], b[1], DEEP], [b[0], b[1], h], [a[0], a[1], h], part);
  });
  const lights = (z: number): void => {
    for (const u of [-0.2, 0.2]) k.quad([u - 0.05, -y - 0.01, z], [u + 0.05, -y - 0.01, z], [u + 0.05, -y - 0.01, z + 0.11], [u - 0.05, -y - 0.01, z + 0.11], M.WINDOW, { unit: true });
  };
  if (form === 'mound') {
    // Four slopes, and the front with its door.
    const [r, s] = [0.56, 0.3];
    for (let i = 0; i < 4; i++) {
      const p = (q: number, m: number, z: number): V => [Math.cos(((q + 0.5) * Math.PI) / 2) * m * 1.3, Math.sin(((q + 0.5) * Math.PI) / 2) * m * 1.3, z];
      k.quad(p(i, r, -0.1), p(i + 1, r, -0.1), p(i + 1, s, top * 0.85), p(i, s, top * 0.85), M.TURF, { soft: 0.3 }).tri(p(i, s, top * 0.85), p(i + 1, s, top * 0.85), [0, 0, top], M.TURF, undefined, 0.3);
    }
    return k.done(true);
  }
  walls(form === 'block' ? top : eave, M.WALL);
  if (form === 'block') k.quad([-x, -y, top], [x, -y, top], [x, y, top], [-x, y, top], M.ROOF);
  else if (form === 'tent') for (let i = 0; i < 4; i++) { const [a, b] = [at[i]!, at[(i + 1) % 4]!]; k.tri([a[0] * 1.15, a[1] * 1.2, eave], [b[0] * 1.15, b[1] * 1.2, eave], [0, 0, top], M.ROOF); }
  else {
    const [w, d] = [x + 0.06, y + 0.07];
    k.quad([-w, -d, eave - 0.03], [w, -d, eave - 0.03], [w, 0, top], [-w, 0, top], M.ROOF).quad([w, d, eave - 0.03], [-w, d, eave - 0.03], [-w, 0, top], [w, 0, top], M.ROOF);
    k.tri([-x, y, eave], [-x, -y, eave], [-x, 0, top], M.WALL).tri([x, -y, eave], [x, y, eave], [x, 0, top], M.WALL);
  }
  if (home !== 'tent' && home !== 'ruin') lights(Math.max(0.06, eave * 0.4));
  return k.done(true);
}

const BARS: Partial<Record<Yard, readonly [number, number, number]>> = {
  drystone: [M.STONE, 0.045, 0.12], broken: [M.WALL, 0.04, 0.14], rail: [M.PLANK, 0.015, 0.1], picket: [M.PLANK, 0.015, 0.09], hedge: [M.LEAF, 0.075, 0.14], arches: [M.PALE, 0.02, 0.33], kerb: [M.STONE, 0.04, 0.06], palisade: [M.PLANK, 0.03, 0.26],
};
/** A wall or a hedge; null: what is too small to be seen at all. */
export function farYard(what: Yard): Model | null {
  const bar = BARS[what];
  if (!bar) return null;
  const [part, w, h] = bar;
  const k = new Kit();
  k.quad([-0.5, -w, -0.2], [0.5, -w, -0.2], [0.5, -w, h], [-0.5, -w, h], part).quad([0.5, w, -0.2], [-0.5, w, -0.2], [-0.5, w, h], [0.5, w, h], part).quad([-0.5, -w, h], [0.5, -w, h], [0.5, w, h], [-0.5, w, h], part);
  return k.done(true);
}
