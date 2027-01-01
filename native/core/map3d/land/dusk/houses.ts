// The houses that stand in one room, a shape for each people's way of
// building. A house is 1 x 1 with its door to the south (−y) and stands on
// z = 0; its foot goes some way down, for the ground is not level. Pure.
//
// `fine`: as it is seen near by; else a plain one of some fifty triangles.

import { Kit, M, type Model, type V, rand } from './kit';
import type { Home } from './folk';

const DEEP = -0.35;

/** On one of the four sides of a house: `make` draws it as if it were the front, `out` from the middle. */
const SIDES = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 } as const;
function side(k: Kit, s: keyof typeof SIDES, out: number, make: () => void, x = 0, z = 0): void {
  const a = SIDES[s];
  k.put(Math.sin(a) * out + Math.cos(a) * x, -Math.cos(a) * out + Math.sin(a) * x, z, a, make);
}
/** A timber laid on the wall (which is y = 0 here), from one place to another. */
function timber(k: Kit, x0: number, z0: number, x1: number, z1: number, wide: number, out = 0.012, part: number = M.BEAM): void {
  const l = Math.hypot(x1 - x0, z1 - z0) || 1;
  const [nx, nz] = [(-(z1 - z0) / l) * wide * 0.5, ((x1 - x0) / l) * wide * 0.5];
  k.quad([x0 - nx, -out, z0 - nz], [x1 - nx, -out, z1 - nz], [x1 + nx, -out, z1 + nz], [x0 + nx, -out, z0 + nz], part);
}
/** A window with its frame, and shutters if it has them. */
export function pane(k: Kit, x: number, z: number, w: number, h: number, o: { shut?: boolean; frame?: number; box?: boolean; part?: number; size?: number } = {}): void {
  const f = o.frame ?? M.BEAM;
  k.quad([x - w / 2 - 0.016, -0.009, z - 0.016], [x + w / 2 + 0.016, -0.009, z - 0.016], [x + w / 2 + 0.016, -0.009, z + h + 0.016], [x - w / 2 - 0.016, -0.009, z + h + 0.016], f);
  k.quad([x - w / 2, -0.013, z], [x + w / 2, -0.013, z], [x + w / 2, -0.013, z + h], [x - w / 2, -0.013, z + h], o.part ?? M.WINDOW, { unit: true });
  k.box(x - w / 2 - 0.025, x + w / 2 + 0.025, -0.032, 0, z - 0.028, z - 0.014, f, 'nb');
  if (o.shut) for (const s of [-1, 1]) {
    const a = x + s * (w / 2 + 0.012);
    const b = a + s * w * 0.46;
    const [l, r] = s < 0 ? [b, a] : [a, b];
    const [dl, dr] = s < 0 ? [-0.034, -0.014] : [-0.014, -0.034];
    k.quad([l, dl, z - 0.006], [r, dr, z - 0.006], [r, dr, z + h + 0.006], [l, dl, z + h + 0.006], M.DOOR);
  }
  if (o.box) k.lump([x, -0.045, z - 0.012], [w * 0.5, 0.024, 0.02], 0, 0.2, 5, M.BLOOM);
  k.gleam(x, -0.02, z + h / 2, o.size ?? Math.sqrt(w * h));
}
/** A door of boards in its frame, with a step. */
export function gate(k: Kit, x: number, w: number, h: number, o: { hood?: boolean; frame?: number; part?: number; lamp?: boolean; step?: number } = {}): void {
  const f = o.frame ?? M.BEAM;
  k.box(x - w / 2 - 0.026, x - w / 2, -0.03, 0, -0.05, h + 0.02, f, 'nb').box(x + w / 2, x + w / 2 + 0.026, -0.03, 0, -0.05, h + 0.02, f, 'nb');
  k.box(x - w / 2 - 0.034, x + w / 2 + 0.034, -0.036, 0, h, h + 0.034, f, 'nb');
  k.quad([x - w / 2, -0.014, -0.05], [x + w / 2, -0.014, -0.05], [x + w / 2, -0.014, h], [x - w / 2, -0.014, h], o.part ?? M.DOOR, { nv: 2 });
  k.box(x - w / 2 - 0.045, x + w / 2 + 0.045, -0.1, 0, -0.2, o.step ?? 0.018, M.STONE, 'nb');
  if (o.hood) {
    const [z, d, e] = [h + 0.1, -0.13, w / 2 + 0.07];
    for (const s of [-1, 1]) {
      const [a, b, c, q]: V[] = [[x + s * e, d, z - 0.07], [x + s * e, 0, z - 0.07], [x, 0, z + 0.03], [x, d, z + 0.03]];
      if (s < 0) k.quad(b!, a!, q!, c!, M.ROOF);
      else k.quad(a!, b!, c!, q!, M.ROOF);
      k.beam([x + s * (e - 0.03), -0.005, h - 0.08], [x + s * (e - 0.03), d + 0.02, z - 0.07], 0.014);
    }
    k.tri([x - e, d, z - 0.07], [x + e, d, z - 0.07], [x, d, z + 0.03], M.BEAM);
  }
  if (o.lamp) {
    k.box(x + w / 2 + 0.04, x + w / 2 + 0.066, -0.05, -0.024, h - 0.075, h - 0.035, M.LAMP, '');
    k.box(x + w / 2 + 0.034, x + w / 2 + 0.072, -0.056, -0.018, h - 0.035, h - 0.026, M.IRON, '');
    k.gleam(x + w / 2 + 0.053, -0.055, h - 0.055, 0.09);
  }
}

export interface GableRoof {
  x0: number; x1: number;
  /** Half its width at the eaves, their height and the ridge's; how thick. */
  w: number; ez: number; rz: number; thick?: number;
  /** How far the ridge hangs down in the middle, and how the slopes are bent: out (thatch) or in. */
  sag?: number; bend?: number;
  part?: number; edge?: number; soft?: number; nx?: number; nv?: number;
  /** The ends lean in at the top (half a hip). */
  hip?: number;
}
/** A roof with its ridge along x. */
export function gable(k: Kit, o: GableRoof): void {
  const { x0, x1, w, ez, rz, thick = 0.03, sag = 0, bend = 0, part = M.ROOF, edge = M.BEAM, soft = 1, nx = 4, nv = 2, hip = 0 } = o;
  const at = (s: number, u: number, v: number, down = 0): V => {
    const lean = hip * v * v;
    const x = x0 + (x1 - x0) * u + (u < 0.5 ? lean : -lean) * (Math.abs(u - 0.5) * 2) ** 3;
    return [x, s * w * (1 - v), ez + (rz - ez) * v + bend * Math.sin(Math.PI * v) - sag * v * Math.sin(Math.PI * u) - down];
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < nx; i++) {
      const [a, b] = [i / nx, (i + 1) / nx];
      for (let j = 0; j < nv; j++) {
        const [c, d] = [j / nv, (j + 1) / nv];
        const q: V[] = [at(s, a, c), at(s, b, c), at(s, b, d), at(s, a, d)];
        if (s < 0) k.quad(q[0]!, q[1]!, q[2]!, q[3]!, part, { soft });
        else k.quad(q[1]!, q[0]!, q[3]!, q[2]!, part, { soft });
      }
      const [p, q] = [at(s, a, 0), at(s, b, 0)];
      const [p2, q2] = [at(s, a, 0, thick), at(s, b, 0, thick)];
      if (s < 0) k.quad(p2, q2, q, p, part === M.ROOF ? M.ROOF : part);
      else k.quad(q2, p2, p, q, part === M.ROOF ? M.ROOF : part);
      // (What is seen from below, looking in under the eaves.)
      const [p3, q3] = [at(s, a, 0.24, thick), at(s, b, 0.24, thick)];
      if (s < 0) k.quad(q2, p2, p3, q3, M.BEAM);
      else k.quad(p2, q2, q3, p3, M.BEAM);
    }
    for (const u of [0, 1]) for (let j = 0; j < nv; j++) {
      const [c, d] = [j / nv, (j + 1) / nv];
      const q: V[] = [at(s, u, c, thick * 1.25), at(s, u, d, thick * 1.25), at(s, u, d), at(s, u, c)];
      if ((u === 0) === (s < 0)) q.reverse();
      k.quad(q[0]!, q[1]!, q[2]!, q[3]!, edge);
    }
  }
  // Leaning ends are closed: the straw goes round.
  if (hip) for (const u of [0, 1]) for (let j = 0; j < nv; j++) {
    const [c, d] = [j / nv, (j + 1) / nv];
    const q: V[] = [at(-1, u, c), at(1, u, c), at(1, u, d), at(-1, u, d)];
    if (u === 0) q.reverse();
    k.quad(q[0]!, q[1]!, q[2]!, q[3]!, part, { nu: 2, soft });
  }
}
/** The wall under the gable, at x = ±`out` (ridge along x), as a front: draws on its own side. */
function peak(k: Kit, w: number, z0: number, z1: number, part: number): void {
  const m = (z0 + z1) / 2;
  k.quad([-w, 0, z0], [w, 0, z0], [w / 2, 0, m], [-w / 2, 0, m], part, { nu: 2 }).tri([-w / 2, 0, m], [w / 2, 0, m], [0, 0, z1], part);
}
/** A chimney of stone that grows narrower, with a cap and pots; from z0 up to z1. */
export function stack(k: Kit, x: number, y: number, z0: number, z1: number, w: number, d: number, o: { pots?: number; neck?: number; part?: number } = {}): void {
  const { pots = 1, neck = z1 - 0.34, part = M.STONE } = o;
  const [w2, d2] = [w * 0.66, d * 0.7];
  if (neck > z0) {
    k.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0, neck, part, 'bt', 2);
    const [t, b]: [V[], V[]] = [[[x - w2 / 2, y - d2 / 2, neck + 0.07], [x + w2 / 2, y - d2 / 2, neck + 0.07], [x + w2 / 2, y + d2 / 2, neck + 0.07], [x - w2 / 2, y + d2 / 2, neck + 0.07]], [[x - w / 2, y - d / 2, neck], [x + w / 2, y - d / 2, neck], [x + w / 2, y + d / 2, neck], [x - w / 2, y + d / 2, neck]]];
    for (let i = 0; i < 4; i++) k.quad(b[i]!, b[(i + 1) % 4]!, t[(i + 1) % 4]!, t[i]!, part);
  }
  k.box(x - w2 / 2, x + w2 / 2, y - d2 / 2, y + d2 / 2, Math.max(z0, neck + 0.07), z1 - 0.035, part, 'bt');
  k.box(x - w2 / 2 - 0.018, x + w2 / 2 + 0.018, y - d2 / 2 - 0.018, y + d2 / 2 + 0.018, z1 - 0.055, z1 - 0.03, part, '');
  k.box(x - w2 / 2 - 0.006, x + w2 / 2 + 0.006, y - d2 / 2 - 0.006, y + d2 / 2 + 0.006, z1 - 0.03, z1, part, 'b');
  for (let i = 0; i < pots; i++) {
    const py = y + (pots > 1 ? (i - (pots - 1) / 2) * (d2 / pots) : 0);
    k.lathe(x, py, [[0.024, z1 - 0.004], [0.02, z1 + 0.045], [0.027, z1 + 0.052], [0.027, z1 + 0.062]], 7, M.CLOTH);
    k.lathe(x, py, [[0.027, z1 + 0.062], [0, z1 + 0.05]], 7, M.DARK, 1);
  }
  k.smoke = [x, y, z1 + 0.05];
}
/** Nothing here is quite upright. */
export const lean = (k: Kit, x: number, y: number, seed: number, much = 1): Kit =>
  k.warp((p) => {
    const z = Math.max(0, p[2]);
    return [
      p[0] + x * z * z + much * 0.010 * Math.sin(p[2] * 7 + seed + p[1] * 5) * Math.min(1, z * 5),
      p[1] + y * z * z + much * 0.010 * Math.sin(p[2] * 6 + seed * 2.3 + p[0] * 6) * Math.min(1, z * 5),
      p[2] + much * z * 0.022 * Math.sin(p[0] * 5.2 + seed * 1.7 + p[1] * 2.1),
    ];
  });

type Make = (fine: boolean) => Kit;

/** Bree: stone below, timber and plaster above, that leans out over the street. */
function timberHouse(fine: boolean, seed: number, cross: boolean): Kit {
  const k = new Kit();
  const [w, d, j] = [0.405, 0.315, 0.035]; // half width, half depth, how far it leans out
  const [mid, eave, ridge] = [0.225, 0.42, 0.88];
  k.box(-w, w, -d, d, DEEP, mid, M.STONE, 'bt', fine ? 2 : 1);
  k.box(-w - 0.02, w + 0.02, -d - 0.02, d + 0.02, DEEP, 0.045, M.STONE, 'b');
  k.box(-w - j, w + j, -d - j, d + j, mid - 0.022, mid + 0.008, M.BEAM, '');
  k.box(-w - j, w + j, -d - j, d + j, mid, eave, M.WALL, 'bt', fine ? 2 : 1);
  for (const s of ['e', 'w'] as const) side(k, s, w + j, () => peak(k, d + j, eave, ridge - 0.02, M.WALL));
  gable(k, { x0: -w - j - 0.055, x1: w + j + 0.055, w: d + j + 0.075, ez: eave - 0.045, rz: ridge, thick: 0.035, sag: fine ? 0.035 : 0.02, bend: -0.012, nx: fine ? 5 : 2, nv: fine ? 3 : 1 });
  if (fine) {
    k.beam([-w - j - 0.06, 0, ridge + 0.004], [0, 0, ridge - 0.028], 0.02, M.ROOF, 5).beam([0, 0, ridge - 0.028], [w + j + 0.06, 0, ridge + 0.004], 0.02, M.ROOF, 5);
    const post = 0.026;
    for (const s of ['s', 'n'] as const) side(k, s, d + j, () => {
      const l = w + j;
      timber(k, -l, mid + 0.014, l, mid + 0.014, 0.03);
      timber(k, -l, eave - 0.03, l, eave - 0.03, 0.026);
      for (const x of [-l + 0.013, -0.2, 0.0, 0.2, l - 0.013]) timber(k, x, mid, x, eave, post);
      timber(k, -l + 0.02, mid + 0.02, -0.21, eave - 0.04, 0.02, 0.01);
      timber(k, l - 0.02, mid + 0.02, 0.21, eave - 0.04, 0.02, 0.01);
      pane(k, -0.1, mid + 0.055, 0.1, 0.09);
      pane(k, 0.1, mid + 0.055, 0.1, 0.09);
    });
    for (const s of ['e', 'w'] as const) side(k, s, w + j, () => {
      const l = d + j;
      timber(k, -l, mid + 0.014, l, mid + 0.014, 0.03);
      timber(k, -l, eave + 0.004, l, eave + 0.004, 0.028);
      for (const x of [-l + 0.013, -0.12, 0.12, l - 0.013]) timber(k, x, mid, x, eave, post);
      timber(k, 0, eave, 0, ridge - 0.05, post);
      timber(k, -0.2, eave, -0.02, eave + 0.24, 0.02, 0.01);
      timber(k, 0.2, eave, 0.02, eave + 0.24, 0.02, 0.01);
      timber(k, -l + 0.02, eave - 0.03, -0.13, mid + 0.03, 0.02, 0.01);
      timber(k, l - 0.02, eave - 0.03, 0.13, mid + 0.03, 0.02, 0.01);
      if (s === 'w' || cross) pane(k, 0, mid + 0.05, 0.13, 0.1);
    });
    side(k, 's', d, () => {
      gate(k, -0.12, 0.125, 0.18, { lamp: true });
      pane(k, 0.16, 0.075, 0.16, 0.085, { shut: true, box: true });
    });
    side(k, 'n', d, () => pane(k, 0.05, 0.08, 0.13, 0.08, { shut: true }));
    // The ends of the beams it leans out on.
    for (const x of [-0.36, -0.24, 0, 0.12, 0.24, 0.36]) k.box(x - 0.012, x + 0.012, -d - j + 0.002, -d, mid - 0.05, mid - 0.02, M.BEAM, 'nt');
  } else {
    side(k, 's', d + j, () => k.quad([-0.15, -0.01, mid + 0.05], [0.15, -0.01, mid + 0.05], [0.15, -0.01, mid + 0.14], [-0.15, -0.01, mid + 0.14], M.WINDOW, { unit: true }).gleam(0, 0, mid + 0.1, 0.13));
    side(k, 's', d, () => k.quad([-0.19, -0.012, -0.05], [-0.05, -0.012, -0.05], [-0.05, -0.012, 0.18], [-0.19, -0.012, 0.18], M.DOOR));
    for (const s of ['e', 'w'] as const) side(k, s, w + j, () => { timber(k, 0, eave, 0, ridge - 0.05, 0.03); timber(k, -d - j, eave, d + j, eave, 0.03); });
  }
  if (cross) {
    // A gable to the street.
    const [z0, z1, h, out] = [eave - 0.02, 0.76, 0.17, d + j + 0.03];
    k.quad([-h + 0.02, -out, z0 - 0.02], [h + 0.02, -out, z0 - 0.02], [0.02 + h * 0.5, -out, (z0 + z1) / 2], [0.02 - h * 0.5, -out, (z0 + z1) / 2], M.WALL).tri([0.02 - h * 0.5, -out, (z0 + z1) / 2], [0.02 + h * 0.5, -out, (z0 + z1) / 2], [0.02, -out, z1], M.WALL);
    for (const s of [-1, 1]) {
      const [x, e, back] = [0.02, h + 0.045, -0.02];
      const q: V[] = [[x + s * e, -out - 0.04, z0 - 0.045], [x + s * e, -out + 0.12, z0 - 0.045], [x, back, z1 + 0.012], [x, -out - 0.04, z1 + 0.012]];
      if (s < 0) q.reverse();
      k.quad(q[0]!, q[1]!, q[2]!, q[3]!, M.ROOF, { nu: 1, nv: fine ? 2 : 1 });
      k.beam([x + s * e, -out - 0.045, z0 - 0.05], [x, -out - 0.045, z1 + 0.002], 0.022);
    }
    if (fine) k.put(0.02, -out, 0, 0, () => { pane(k, 0, z0 + 0.075, 0.1, 0.095); timber(k, -h, z0 + 0.02, h, z0 + 0.02, 0.026); });
  } else if (fine) {
    for (const x of [-0.2, 0.2]) dormer(k, x, 0.24, 0.52);
  }
  stack(k, w + j + 0.035, 0.05, DEEP, 1.0, 0.13, 0.2, { pots: fine ? 2 : 0, neck: 0.55 });
  k.foot = [w + j, d + j];
  return fine ? lean(k, 0.02 * (seed % 2 ? 1 : -1), 0.012, seed) : k;
}
interface Wing { w: number; d: number; mid: number; eave: number; ridge: number; hip?: number; back?: boolean }
/** One wing of a house of timber, its ridge along x; `back`: its end at −x is in another wing. */
function wing(k: Kit, fine: boolean, { w, d, mid, eave, ridge, hip = 0, back = false }: Wing): void {
  const j = 0.03;
  k.box(-w, w, -d, d, DEEP, mid, M.STONE, 'bt', fine ? 2 : 1).box(-w - j, w + j, -d - j, d + j, mid - 0.02, mid + 0.006, M.BEAM, '');
  k.box(-w - j, w + j, -d - j, d + j, mid, eave, M.WALL, 'bt', fine ? 2 : 1);
  if (!hip) for (const s of ['e', 'w'] as const) if (s === 'e' || !back) side(k, s, w + j, () => peak(k, d + j, eave, ridge - 0.02, M.WALL));
  gable(k, { x0: -w - j - 0.05, x1: w + j + 0.05, w: d + j + 0.07, ez: eave - 0.045, rz: ridge, thick: 0.035, sag: fine ? 0.02 : 0.01, bend: -0.01, nx: fine ? 5 : 2, nv: fine ? 3 : 1, hip });
  if (!fine) return;
  if (!hip) k.beam([-w - j - 0.05, 0, ridge], [w + j + 0.05, 0, ridge], 0.02, M.ROOF, 5);
  for (const [s, l, out] of [['s', w + j, d + j], ['n', w + j, d + j], ['e', d + j, w + j], ['w', d + j, w + j]] as const) if (s !== 'w' || !back) side(k, s, out, () => {
    timber(k, -l, mid + 0.014, l, mid + 0.014, 0.028);
    timber(k, -l, eave - 0.02, l, eave - 0.02, 0.026);
    const n = Math.max(2, Math.round((2 * l) / 0.19));
    for (let i = 0; i <= n; i++) { const x = -l + 0.013 + ((2 * l - 0.026) * i) / n; timber(k, x, mid, x, eave, 0.024); }
    for (const q of [-1, 1]) timber(k, q * (l - 0.02), mid + 0.02, q * (l - 0.02 - ((2 * l) / n) * 0.8), eave - 0.03, 0.019, 0.01);
    if ((s === 'e' || s === 'w') && !hip) { timber(k, 0, eave, 0, ridge - 0.05, 0.024); for (const q of [-1, 1]) timber(k, q * l * 0.62, eave, q * 0.02, (eave + ridge) / 2 + 0.02, 0.019, 0.01); pane(k, 0, eave + 0.03, 0.09, 0.09); }
    pane(k, n % 2 ? 0 : l / n, mid + 0.05, 0.095, 0.085);
  });
}
/** Two gables side by side to the street, one higher than the other. */
function twin(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const q = seed % 2 ? 1 : -1;
  k.put(-0.2 * q, 0.02, 0, -Math.PI / 2, () => wing(k, fine, { w: 0.36, d: 0.155, mid: 0.22, eave: 0.46, ridge: 0.9 }));
  k.put(0.21 * q, 0.05, 0, -Math.PI / 2, () => wing(k, fine, { w: 0.32, d: 0.14, mid: 0.2, eave: 0.38, ridge: 0.74 }));
  if (fine) side(k, 's', 0.345, () => { gate(k, -0.2 * q, 0.125, 0.18, { lamp: true, hood: true }); pane(k, -0.2 * q + 0.105, 0.09, 0.05, 0.08); });
  if (fine) side(k, 's', 0.275, () => pane(k, 0.21 * q, 0.075, 0.15, 0.085, { shut: true, box: true }));
  else side(k, 's', 0.36, () => k.quad([-0.2 * q - 0.06, -0.012, -0.05], [-0.2 * q + 0.06, -0.012, -0.05], [-0.2 * q + 0.06, -0.012, 0.18], [-0.2 * q - 0.06, -0.012, 0.18], M.DOOR).gleam(-0.2 * q, -0.02, 0.3, 0.12));
  stack(k, 0.02 * q, 0.14, 0.4, 0.98, 0.12, 0.14, { pots: fine ? 2 : 0, neck: 0.4 });
  k.foot = [0.4, 0.4];
  return fine ? lean(k, 0.012 * q, 0.01, seed) : k;
}
/** A long house at the back with a wing out to the street, and in the corner between them its yard with the door. */
function angled(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const q = seed % 2 ? 1 : -1;
  k.put(0, 0.17, 0, 0, () => wing(k, fine, { w: 0.39, d: 0.175, mid: 0.21, eave: 0.4, ridge: 0.8 }));
  k.put(-0.21 * q, -0.14, 0, -Math.PI / 2, () => wing(k, fine, { w: 0.23, d: 0.15, mid: 0.2, eave: 0.37, ridge: 0.7, back: true }));
  if (fine) {
    side(k, 's', 0.0, () => gate(k, 0.12 * q, 0.12, 0.175, { lamp: true, hood: true }));
    side(k, 's', 0.37, () => pane(k, -0.21 * q, 0.075, 0.14, 0.085, { shut: true, box: true }));
    // What stands in the yard.
    
    for (const [x, y, r] of [[0.36, -0.08, 0.04], [0.29, -0.06, 0.034], [0.37, -0.17, 0.034]] as const) k.lathe(x * q, y, [[r * 0.85, -0.1], [r, 0.04], [r * 0.85, 0.085], [0, 0.08]], 8, M.PLANK, 0.6);
    k.lump([0.36 * q, -0.32, 0.02], [0.06, 0.07, 0.06], 0, 0.25, seed, M.LEAF).lump([0.24 * q, -0.36, 0.015], [0.055, 0.04, 0.04], 0, 0.25, seed + 2, M.BLOOM);
    dormer(k, 0.16 * q, 0.05, 0.47, 0.07);
  } else side(k, 's', 0.0, () => k.quad([0.12 * q - 0.06, -0.012, -0.05], [0.12 * q + 0.06, -0.012, -0.05], [0.12 * q + 0.06, -0.012, 0.18], [0.12 * q - 0.06, -0.012, 0.18], M.DOOR).gleam(0.12 * q, -0.02, 0.25, 0.12));
  stack(k, 0.33 * q, 0.22, 0.4, 0.95, 0.12, 0.14, { pots: fine ? 2 : 0, neck: 0.4 });
  k.foot = [0.42, 0.4];
  return fine ? lean(k, 0.012 * q, 0.01, seed) : k;
}
/** Square, under a roof that leans in from all four sides, with a small roof on its top. */
function hipped(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const [w, d] = [0.385, 0.36];
  const [mid, eave, ridge, l] = [0.215, 0.41, 0.8, 0.13];
  wing(k, fine, { w, d, mid, eave: eave, ridge: eave + 0.02, hip: 0.01 });
  const [a, b] = [w + 0.09, d + 0.095];
  const z = eave - 0.045;
  for (const s of [-1, 1]) {
    const slope: V[] = [[-a, s * b, z], [a, s * b, z], [l, 0, ridge], [-l, 0, ridge]];
    if (s > 0) slope.reverse();
    k.quad(slope[0]!, slope[1]!, slope[2]!, slope[3]!, M.ROOF, { nu: fine ? 5 : 1, nv: fine ? 3 : 1 });
    const end: [V, V, V] = s > 0 ? [[a, -b, z], [a, b, z], [l, 0, ridge]] : [[-a, b, z], [-a, -b, z], [-l, 0, ridge]];
    k.tri(...end, M.ROOF);
    if (fine) for (const t of [-1, 1]) k.beam([s * a, t * b, z + 0.006], [s * l, 0, ridge + 0.006], 0.02, M.ROOF, 5);
  }
  k.beam([-l, 0, ridge + 0.004], [l, 0, ridge + 0.004], 0.024, M.ROOF, 5);
  if (fine) {
    side(k, 's', d, () => { gate(k, 0.0, 0.13, 0.18, { lamp: true, hood: true }); for (const x of [-0.23, 0.23]) pane(k, x, 0.075, 0.12, 0.085, { shut: true, box: x > 0 }); });
    for (const x of [-0.17, 0.17]) dormer(k, x, 0.3, 0.49, 0.07);
  } else side(k, 's', d + 0.03, () => k.quad([-0.07, -0.012, -0.05], [0.07, -0.012, -0.05], [0.07, -0.012, 0.18], [-0.07, -0.012, 0.18], M.DOOR).gleam(0, -0.02, 0.28, 0.12));
  stack(k, 0.24, 0.1, 0.4, 0.93, 0.13, 0.13, { pots: fine ? 1 : 0, neck: 0.4 });
  k.foot = [w, d];
  return fine ? lean(k, 0.01, 0.01, seed) : k;
}
/** A window in the roof's south side; `y`: how far out its front stands, `z` its foot. */
export function dormer(k: Kit, x: number, y: number, z: number, w = 0.075, roof: number = M.ROOF): void {
  k.quad([x - w, -y, z], [x + w, -y, z], [x + w, -y, z + 0.1], [x - w, -y, z + 0.1], M.WALL).tri([x - w, -y, z + 0.1], [x + w, -y, z + 0.1], [x, -y, z + 0.17], M.WALL);
  k.tri([x + w, -y, z], [x + w, -y + 0.16, z + 0.1], [x + w, -y, z + 0.1], M.WALL).tri([x - w, -y, z], [x - w, -y, z + 0.1], [x - w, -y + 0.16, z + 0.1], M.WALL);
  for (const s of [-1, 1]) {
    const q: V[] = [[x + s * (w + 0.025), -y - 0.03, z + 0.085], [x + s * (w + 0.025), -y + 0.13, z + 0.085], [x, -y + 0.24, z + 0.19], [x, -y - 0.03, z + 0.19]];
    if (s < 0) q.reverse();
    k.quad(q[0]!, q[1]!, q[2]!, q[3]!, roof);
  }
  k.put(x, -y, 0, 0, () => pane(k, 0, z + 0.022, w * 1.15, 0.07));
}

/** Low, of stone and plaster, under a thick roof of straw. */
function cottage(fine: boolean, seed: number, o: { round?: boolean; long?: number; steep?: number; wall?: number; horns?: boolean; wood?: boolean; /** With a byre before it. */ shed?: boolean } = {}): Kit {
  const k = new Kit();
  const [w, d, h] = [o.long ?? 0.4, 0.29, o.wall ?? 0.235];
  const ridge = o.steep ?? 0.7;
  const skin = o.wood ? M.PLANK : M.WALL;
  k.box(-w, w, -d, d, DEEP, h + 0.03, skin, 'bt', fine ? 3 : 1);
  k.box(-w - 0.018, w + 0.018, -d - 0.018, d + 0.018, DEEP, 0.05, M.STONE, 'b');
  for (const s of ['e', 'w'] as const) side(k, s, w, () => peak(k, d, h + 0.02, ridge - 0.06, skin));
  // The straw comes down over the walls like a cap.
  gable(k, { x0: -w - 0.075, x1: w + 0.075, w: d + 0.105, ez: h - 0.045, rz: ridge, thick: fine ? 0.062 : 0.05, sag: 0.03, bend: 0.05, nx: fine ? 7 : 3, nv: fine ? 5 : 2, soft: 0.3, edge: M.ROOF, hip: o.horns ? 0 : 0.17 });
  if (fine) {
    // The ridge: a roll with a pattern of spars.
    const top = (x: number): number => ridge - 0.03 * Math.sin(Math.PI * ((x + w + 0.075) / (2 * w + 0.15)));
    const e = o.horns ? w + 0.07 : w - 0.11;
    for (let i = 0; i < 4; i++) {
      const [a, b] = [-e + (i * e) / 2, -e + ((i + 1) * e) / 2];
      k.beam([a, 0, top(a) + 0.004], [b, 0, top(b) + 0.004], 0.036, M.ROOF, 6);
    }
    side(k, 's', d, () => {
      if (o.round) {
        k.disc(-0.02, -0.016, 0.115, 0, 0.1, 14, M.DOOR).hoop(-0.02, 0, -0.034, 0.115, 0.098, 0.125, 16, M.BEAM).lump([-0.02, -0.022, 0.115], [0.011, 0.011, 0.011], 0, 0, 1, M.GOLD);
        k.box(-0.14, 0.1, -0.09, 0, -0.2, 0.012, M.STONE, 'nb');
        for (const x of [-0.27, 0.23]) { k.disc(x, -0.013, 0.135, 0, 0.05, 12, M.ROUND).hoop(x, 0, -0.024, 0.135, 0.048, 0.064, 14, M.BEAM).gleam(x, -0.02, 0.135, 0.09); }
        k.lump([-0.27, -0.05, 0.03], [0.09, 0.035, 0.05], 0, 0.25, 7, M.LEAF).lump([0.23, -0.05, 0.03], [0.08, 0.035, 0.045], 0, 0.25, 8, M.BLOOM);
      } else {
        gate(k, 0.02, 0.12, 0.175, { lamp: true, frame: M.BEAM });
        pane(k, -0.22, 0.085, 0.11, 0.09, { shut: true, box: true });
        pane(k, 0.24, 0.085, 0.11, 0.09, { shut: true });
        k.lump([-0.33, -0.05, 0.03], [0.05, 0.045, 0.075], 0, 0.25, 17, M.LEAF);
      }
    });
    side(k, 'n', d, () => pane(k, -0.1, 0.085, 0.1, 0.085));
    side(k, 'w', w, () => pane(k, 0, 0.1, 0.1, 0.09, { shut: true }));
    if (o.horns) for (const s of [-1, 1]) {
      // Carved boards that cross over the ridge, a horse's head at each end.
      for (const t of [-1, 1]) {
        k.beam([s * (w + 0.085), t * (d + 0.12), h - 0.06], [s * (w + 0.085), -t * 0.055, ridge + 0.1], 0.024);
        k.beam([s * (w + 0.085), -t * 0.055, ridge + 0.1], [s * (w + 0.085), -t * 0.105, ridge + 0.095], 0.026, M.GOLD);
      }
      for (const y of [-0.2, 0.2]) k.beam([s * (w + 0.045), y, -0.1], [s * (w + 0.045), y, h + 0.1], 0.03, M.BEAM, 6);
    }
    // Logs for the winter under the eaves.
    if (!o.round) side(k, 'n', d, () => {
      for (let i = 0; i < 9; i++) k.beam([0.13 + (i % 5) * 0.034 + (i > 4 ? 0.017 : 0), -0.015, 0.02 + (i > 4 ? 0.03 : 0)], [0.13 + (i % 5) * 0.034 + (i > 4 ? 0.017 : 0), -0.085, 0.02 + (i > 4 ? 0.03 : 0)], 0.022, M.BARK, 5);
    });
  } else side(k, 's', d, () => {
    k.quad([-0.05, -0.012, -0.05], [0.09, -0.012, -0.05], [0.09, -0.012, 0.18], [-0.05, -0.012, 0.18], M.DOOR);
    for (const x of [-0.22, 0.24]) k.quad([x - 0.055, -0.012, 0.08], [x + 0.055, -0.012, 0.08], [x + 0.055, -0.012, 0.18], [x - 0.055, -0.012, 0.18], M.WINDOW, { unit: true }).gleam(x, -0.02, 0.13, 0.1);
  });
  if (o.horns) k.smoke = [0, 0, ridge];
  else stack(k, w - 0.09, 0.03, 0.3, ridge + 0.17, 0.12, 0.13, { pots: fine ? 1 : 0, neck: 0.3 });
  k.foot = [w + 0.03, d + 0.03];
  if (o.shed) {
    // A lower roof goes on from it over a byre.
    const [x0, x1, y0] = [-0.12, w, -d - 0.13];
    k.box(x0, x1, y0, -d, DEEP, 0.15, M.PLANK, 'bnt', 1);
    k.quad([x0 - 0.05, y0 - 0.06, 0.12], [x1 + 0.05, y0 - 0.06, 0.12], [x1 + 0.05, -d + 0.02, 0.29], [x0 - 0.05, -d + 0.02, 0.29], M.ROOF, { nu: fine ? 4 : 1, nv: fine ? 2 : 1 }).quad([x0 - 0.05, y0 - 0.06, 0.08], [x1 + 0.05, y0 - 0.06, 0.08], [x1 + 0.05, y0 - 0.06, 0.12], [x0 - 0.05, y0 - 0.06, 0.12], M.ROOF);
    if (fine) k.put(0.15, y0, 0, 0, () => { k.quad([-0.07, -0.01, -0.05], [0.07, -0.01, -0.05], [0.07, -0.01, 0.12], [-0.07, -0.01, 0.12], M.DARK); }).lump([0.33, y0 - 0.03, 0.01], [0.05, 0.03, 0.05], 0, 0.2, seed, M.HAY);
  }
  return fine ? lean(k, 0.015 * (seed % 2 ? 1 : -1), -0.01, seed, 0.9) : k;
}

/** An arch that comes to a point: `half` wide each way, springing at `z0`, its top at `z1`. */
const point = (half: number, z0: number, z1: number, n: number): [number, number][] =>
  Array.from({ length: 2 * n + 1 }, (_, i) => {
    const t = (i - n) / n;
    const s = Math.abs(t);
    return [Math.sign(t) * half * Math.sin((s * Math.PI) / 2) ** 0.9 * (s === 0 ? 0 : 1), z0 + (z1 - z0) * (1 - s ** 1.6)] as [number, number];
  });
/** The wall over an arch between two columns, open below: seen from both sides; the wall is y = 0. */
export function arcade(k: Kit, x: number, half: number, z0: number, z1: number, top: number, part: number, thick = 0.02, n = 4): void {
  const p = point(half, z0, z1, n);
  for (let i = 0; i + 1 < p.length; i++) {
    const [[a, b], [c, d]] = [p[i]!, p[i + 1]!];
    k.quad([x + a, -thick, b], [x + c, -thick, d], [x + c, -thick, top], [x + a, -thick, top], part);
    k.quad([x + c, thick, d], [x + a, thick, b], [x + a, thick, top], [x + c, thick, top], part);
    k.quad([x + a, thick, b], [x + c, thick, d], [x + c, -thick, d], [x + a, -thick, b], part, { soft: 0.3 });
  }
  k.quad([x - half, -thick, top], [x + half, -thick, top], [x + half, thick, top], [x - half, thick, top], part);
}
/** A tall window that ends in a point. */
function lancet(k: Kit, x: number, z: number, half: number, h: number, frame: number = M.PALE): void {
  const p = point(half, z + h * 0.55, z + h, 3);
  const q = point(half + 0.014, z + h * 0.55, z + h + 0.022, 3);
  for (let i = 0; i + 1 < p.length; i++) {
    const uv = (a: readonly [number, number]): readonly [number, number] => [0.5 + (a[0] / half) * 0.5, (a[1] - z) / h];
    const [a, b] = [p[i]!, p[i + 1]!];
    k.tri([x + a[0], -0.012, z], [x + b[0], -0.012, z], [x + b[0], -0.012, b[1]], M.WINDOW, [uv([a[0], z]), uv([b[0], z]), uv(b)]);
    k.tri([x + a[0], -0.012, z], [x + b[0], -0.012, b[1]], [x + a[0], -0.012, a[1]], M.WINDOW, [uv([a[0], z]), uv(b), uv(a)]);
    const [c, d] = [q[i]!, q[i + 1]!];
    k.quad([x + c[0], -0.02, c[1]], [x + a[0], -0.02, a[1]], [x + b[0], -0.02, b[1]], [x + d[0], -0.02, d[1]], frame);
  }
  for (const s of [-1, 1]) k.box(x + s * (half + 0.007) - 0.007, x + s * (half + 0.007) + 0.007, -0.02, 0, z - 0.01, z + h * 0.56, frame, 'nb');
  k.gleam(x, -0.02, z + h * 0.45, Math.sqrt(half * 2 * h) * 0.9);
}
/** A slender column with a foot and a leaf-like head. */
export function column(k: Kit, x: number, y: number, z0: number, z1: number, r: number, part: number = M.PALE, sides = 7): void {
  k.lathe(x, y, [[r * 1.9, z0], [r * 1.9, z0 + 0.018], [r * 1.05, z0 + 0.034], [r * 0.85, (z0 + z1) / 2], [r, z1 - 0.055], [r * 2, z1 - 0.012], [r * 2, z1], [0, z1 + 0.002]], sides, part, 0.55);
}

/** One that bears an arcade: its capital is where the arches spring, and over it goes a pier up between them. */
export function pier(k: Kit, x: number, y: number, z0: number, spring: number, top: number, r: number, sides = 7, thick = 0.013): void {
  column(k, x, y, z0, spring + 0.012, r, M.PALE, sides);
  k.box(x - 0.014, x + 0.014, y - thick, y + thick, spring, top, M.PALE, 'bt');
}

/** A pointed gable of the Elves' in the side of a roof (y = 0: how far out its front stands), a tall window in it; `back`: so far in its ridge goes. */
export function elfGable(k: Kit, half: number, z0: number, top: number, back: number, fine: boolean): void {
  k.tri([-half, 0, z0], [half, 0, z0], [0, 0, top - 0.03], M.WALL);
  if (fine) lancet(k, 0, z0 + 0.015, half * 0.34, (top - z0) * 0.62);
  for (const s of [-1, 1]) {
    // (Its sides sweep in like a leaf's.)
    const at = (t: number, y: number): V => [s * (half + 0.03) * (1 - t) ** 1.35, y, z0 - 0.03 + (top - z0 + 0.03) * t];
    for (let i = 0; i < (fine ? 4 : 2); i++) {
      const n = fine ? 4 : 2, [a, b] = [i / n, (i + 1) / n], q: V[] = [at(a, -0.03), at(a, back), at(b, back), at(b, -0.03)];
      if (s < 0) q.reverse();
      k.quad(q[0]!, q[1]!, q[2]!, q[3]!, M.ROOF, { soft: 0.4 });
      if (fine) k.beam(at(a, -0.033), at(b, -0.033), 0.014, M.GOLD, 3);
    }
  }
  if (fine) k.beam([0, -0.03, top - 0.01], [0, -0.05, top + 0.09], 0.012, M.GOLD, 3);
}
/** The Elves': slender, pale and open, under a roof like folded wings. */
function elven(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const [w, d] = [0.375, 0.285];
  const [floor, eave, ridge] = [0.05, 0.43, 0.9];
  k.box(-w - 0.075, w + 0.075, -d - 0.075, d + 0.075, DEEP, 0.024, M.PALE, 'b').box(-w - 0.04, w + 0.04, -d - 0.04, d + 0.04, 0, floor, M.PALE, 'b');
  k.box(-w + 0.075, w - 0.075, -d + 0.085, d - 0.085, floor, eave, M.WALL, 'bt', fine ? 3 : 1);
  if (fine) {
    const xs = [-w, -w / 3, w / 3, w];
    for (const s of [-1, 1]) for (const x of xs) pier(k, x, s * d, floor, 0.25, eave, 0.0155);
    for (const s of [-1, 1]) pier(k, s * w, 0, floor, 0.25, eave, 0.0155);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.put(0, s * d, 0, 0, () => arcade(k, (xs[i]! + xs[i + 1]!) / 2, w / 3 - 0.012, 0.25, 0.375, eave, M.PALE, 0.011, 4));
    for (const s of ['e', 'w'] as const) side(k, s, w, () => { for (const x of [-d / 2, d / 2]) arcade(k, x, d / 2 - 0.012, 0.25, 0.375, eave, M.PALE, 0.011, 4); });
    side(k, 's', d - 0.085, () => { lancet(k, -0.17, 0.1, 0.045, 0.24); lancet(k, 0.17, 0.1, 0.045, 0.24); lancet(k, 0, floor, 0.06, 0.29, M.GOLD); k.quad([-0.052, -0.022, floor], [0.052, -0.022, floor], [0.052, -0.022, 0.2], [-0.052, -0.022, 0.2], M.DOOR); });
    side(k, 'n', d - 0.085, () => { for (const x of [-0.17, 0, 0.17]) lancet(k, x, 0.1, 0.045, 0.24); });
    for (const s of ['e', 'w'] as const) side(k, s, w - 0.075, () => { for (const x of [-0.085, 0.085]) lancet(k, x, 0.1, 0.04, 0.24); });
  } else {
    for (const x of [-w, 0, w]) for (const s of [-1, 1]) k.box(x - 0.018, x + 0.018, s * d - 0.018, s * d + 0.018, 0, eave, M.PALE, 'bt');
    side(k, 's', d - 0.085, () => { for (const x of [-0.17, 0, 0.17]) k.quad([x - 0.045, -0.012, 0.08], [x + 0.045, -0.012, 0.08], [x + 0.045, -0.012, 0.32], [x - 0.045, -0.012, 0.32], M.WINDOW, { unit: true }).gleam(x, 0, 0.2, 0.12); });
  }
  // Two roofs: a low one all round, a high one that sweeps up to its ends.
  gable(k, { x0: -w - 0.1, x1: w + 0.1, w: d + 0.1, ez: eave - 0.012, rz: ridge - 0.02, thick: 0.02, sag: 0.075, bend: -0.085, nx: fine ? 8 : 3, nv: fine ? 6 : 2, soft: 0.6, edge: M.GOLD });
  for (const s of ['e', 'w'] as const) side(k, s, w - 0.02, () => peak(k, d * 0.62, eave, ridge - 0.17, M.WALL));
  for (const s of [-1, 1]) {
    k.beam([s * (w + 0.1), 0, ridge - 0.03], [s * (w + 0.15), 0, ridge + 0.09], 0.016, M.GOLD, 5);
    if (fine) side(k, s < 0 ? 'w' : 'e', w - 0.02, () => { k.disc(0, -0.014, 0.52, 0, 0.045, 12, M.ROUND).hoop(0, 0, -0.022, 0.52, 0.044, 0.06, 12, M.PALE).gleam(0, -0.02, 0.52, 0.08); });
  }
  for (const s of ['s', 'n'] as const) side(k, s, d - 0.01, () => elfGable(k, 0.16, eave + 0.01, 0.93, 0.30, fine));
  // In the middle a lantern of glass under a little spire.
  if (fine) {
    k.lathe(0, 0, [[0.085, 0.7], [0.075, 0.76]], 8, M.PALE, 1, Math.PI / 8);
    k.lathe(0, 0, [[0.062, 0.76], [0.062, 0.87]], 8, M.LAMP, 1, Math.PI / 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI + Math.PI / 8; k.beam([Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.75], [Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.88], 0.011, M.PALE); }
    k.gleam(0, -0.07, 0.81, 0.11);
  } else k.lathe(0, 0, [[0.08, 0.7], [0.07, 0.87]], 6, M.PALE, 1);
  k.lathe(0, 0, [[0.115, 0.86], [0.06, 0.93], [0.024, 1.02], [0, 1.2]], 8, M.ROOF, 0.5, Math.PI / 8);
  k.foot = [w + 0.05, d + 0.05];
  void seed;
  return k;
}
/** A round place with columns and a dome, open on all sides. */
/** A round house of the Elves: a walk under arches about it, and a high roof like a flower turned down. */
function elvenRound(fine: boolean): Kit {
  const k = new Kit();
  const [n, r, high] = [fine ? 18 : 9, 0.235, 0.62];
  k.lathe(0, 0, [[0.44, DEEP], [0.44, 0.022], [0.4, 0.022], [0.4, 0.05], [0, 0.05]], fine ? 20 : 10, M.PALE, 0.9);
  k.lathe(0, 0, [[r, 0.05], [r, high]], n, M.WALL, 0.5);
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * 2 * Math.PI - Math.PI / 2;
    if (fine) column(k, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.05, 0.32, 0.0145);
    else if (i % 2) k.beam([Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.03], [Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.36], 0.03, M.PALE);
    if (fine) { const b = (i / 9) * 2 * Math.PI - Math.PI / 2; k.put(Math.cos(b) * 0.329, Math.sin(b) * 0.329, 0, b + Math.PI / 2, () => arcade(k, 0, 0.107, 0.2, 0.3, 0.345, M.PALE, 0.011, 4)); }
  }
  k.lathe(0, 0, [[0.415, 0.33], [0.41, 0.35], [0.31, 0.405], [r, 0.47]], fine ? 20 : 10, M.ROOF, 0.5).lathe(0, 0, [[r + 0.012, high - 0.05], [r + 0.03, high - 0.03], [r + 0.012, high - 0.01]], n, M.GOLD, 0.6);
  k.lathe(0, 0, [[0.33, high - 0.03], [0.3, high + 0.01], [0.21, high + 0.12], [0.12, high + 0.28], [0.05, high + 0.48], [0.014, high + 0.62], [0, high + 0.72]], fine ? 20 : 9, M.ROOF, 0.45);
  if (fine) peakLamp(k, high + 0.33);
  // (Ribs up its cone, gilded: without them it is a disc from above, and by night a bowl.)
  if (fine) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 2 * Math.PI, at = (q: number, z: number): V => [Math.cos(a) * q, Math.sin(a) * q, high + z]; k.beam(at(0.335, -0.02), at(0.212, 0.125), 0.013, M.GOLD, 3).beam(at(0.212, 0.125), at(0.122, 0.285), 0.012, M.GOLD, 3).beam(at(0.122, 0.285), at(0.05, 0.485), 0.010, M.GOLD, 3); }
  for (let i = 0; i < (fine ? 6 : 4); i++) {
    const a = (i / (fine ? 6 : 4)) * 2 * Math.PI;
    k.put(0, 0, 0, a, () => k.put(0, -r + 0.006, 0, 0, () => {
      if (!fine) { k.quad([-0.035, -0.012, 0.47], [0.035, -0.012, 0.47], [0.035, -0.012, 0.61], [-0.035, -0.012, 0.61], M.WINDOW, { unit: true }).gleam(0, 0, 0.54, 0.09); return; }
      lancet(k, 0, 0.475, 0.036, 0.14);
      if (i) lancet(k, 0, 0.11, 0.042, 0.19);
    }));
  }
  k.put(0, -r + 0.004, 0, 0, () => k.quad([-0.055, -0.014, 0.05], [0.055, -0.014, 0.05], [0.055, -0.014, 0.22], [-0.055, -0.014, 0.22], M.DOOR).tri([-0.055, -0.014, 0.22], [0.055, -0.014, 0.22], [0, -0.014, 0.29], M.DOOR).gleam(0, -0.03, 0.2, 0.14));
  k.box(-0.08, 0.08, -0.485, -0.42, DEEP, 0.024, M.PALE, 'b');
  k.foot = [0.4, 0.4];
  return k;
}
/** A lamp that is lit by night in the top of a round roof: it says that this is the highest place. */
function peakLamp(k: Kit, z: number): void {
  k.lathe(0, 0, [[0.098, z - 0.05], [0.104, z - 0.035], [0.098, z - 0.02]], 10, M.GOLD, 0.6).lathe(0, 0, [[0.085, z - 0.03], [0.078, z + 0.055]], 10, M.LAMP, 0.6).lathe(0, 0, [[0.108, z + 0.05], [0.05, z + 0.13], [0, z + 0.3]], 10, M.ROOF, 0.5).gleam(0, -0.06, z, 0.2);
}
/** And one with a hall across it, whose tall gable is a window from floor to roof. */
function elvenHall(fine: boolean): Kit {
  const k = new Kit();
  k.box(-0.46, 0.46, -0.16, 0.4, DEEP, 0.03, M.PALE, 'b').box(-0.21, 0.21, -0.44, -0.16, DEEP, 0.03, M.PALE, 'b');
  k.box(-0.41, 0.41, -0.075, 0.335, 0.03, 0.37, M.WALL, 'bt', fine ? 3 : 1).box(-0.155, 0.155, -0.37, -0.07, 0.03, 0.43, M.WALL, 'bt');
  k.put(0, 0.13, 0, 0, () => {
    gable(k, { x0: -0.49, x1: 0.49, w: 0.27, ez: 0.34, rz: 0.74, thick: 0.02, sag: 0.05, bend: -0.06, nx: fine ? 8 : 3, nv: fine ? 5 : 2, soft: 0.6, edge: M.GOLD });
    for (const s of ['e', 'w'] as const) side(k, s, 0.41, () => { peak(k, 0.18, 0.36, 0.68, M.WALL); if (fine) lancet(k, 0, 0.12, 0.045, 0.24); });
  });
  k.put(0, -0.13, 0, Math.PI / 2, () => gable(k, { x0: -0.31, x1: 0.26, w: 0.215, ez: 0.41, rz: 0.94, thick: 0.02, sag: 0.04, bend: -0.075, nx: fine ? 5 : 2, nv: fine ? 5 : 2, soft: 0.6, edge: M.GOLD }));
  k.put(0, -0.37, 0, 0, () => {
    peak(k, 0.135, 0.42, 0.86, M.WALL);
    k.quad([-0.05, -0.014, 0.03], [0.05, -0.014, 0.03], [0.05, -0.014, 0.2], [-0.05, -0.014, 0.2], M.DOOR).tri([-0.05, -0.014, 0.2], [0.05, -0.014, 0.2], [0, -0.014, 0.27], M.DOOR);
    if (fine) { lancet(k, 0, 0.33, 0.05, 0.31); lancet(k, -0.105, 0.33, 0.028, 0.17); lancet(k, 0.105, 0.33, 0.028, 0.17); for (const s of [-1, 1]) column(k, s * 0.17, -0.02, 0.03, 0.42, 0.014); }
    else k.quad([-0.05, -0.013, 0.33], [0.05, -0.013, 0.33], [0.05, -0.013, 0.6], [-0.05, -0.013, 0.6], M.WINDOW, { unit: true }).gleam(0, 0, 0.45, 0.16);
  });
  for (const s of [-1, 1]) {
    k.beam([0, -0.44, 0.92], [0, -0.5, 1.05], 0.016, M.GOLD, 5);
    k.put(s * 0.3, -0.075, 0, 0, () => { if (fine) { lancet(k, -0.05, 0.1, 0.034, 0.2); lancet(k, 0.05, 0.1, 0.034, 0.2); } });
    // A bed of flowers in each corner.
    if (fine) k.box(s * 0.31 - 0.1, s * 0.31 + 0.1, -0.2, -0.165, DEEP, 0.05, M.PALE, 'b').lump([s * 0.26, -0.135, 0.045], [0.05, 0.035, 0.045], 0, 0.3, 3 + s, M.BLOOM).lump([s * 0.35, -0.13, 0.04], [0.055, 0.035, 0.04], 0, 0.3, 7 + s, M.LEAF);
  }
  if (!fine) side(k, 'n', 0.335, () => { for (const x of [-0.2, 0.2]) k.quad([x - 0.035, -0.012, 0.1], [x + 0.035, -0.012, 0.1], [x + 0.035, -0.012, 0.29], [x - 0.035, -0.012, 0.29], M.WINDOW, { unit: true }).gleam(x, 0, 0.2, 0.1); });
  else side(k, 'n', 0.335, () => { for (const x of [-0.24, -0.08, 0.08, 0.24]) lancet(k, x, 0.1, 0.034, 0.2); });
  k.foot = [0.43, 0.39];
  return k;
}
function pavilion(fine: boolean): Kit {
  const k = new Kit();
  const n = 8;
  const r = 0.33;
  k.lathe(0, 0, [[r + 0.13, DEEP], [r + 0.13, 0.02], [r + 0.085, 0.02], [r + 0.085, 0.045], [r + 0.045, 0.045], [r + 0.045, 0.07], [0, 0.07]], 16, M.PALE, 0.9);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * 2 * Math.PI;
    if (fine) column(k, Math.cos(a) * r, Math.sin(a) * r, 0.07, 0.42, 0.016);
    else k.beam([Math.cos(a) * r, Math.sin(a) * r, 0.05], [Math.cos(a) * r, Math.sin(a) * r, 0.44], 0.025, M.PALE);
    if (fine) { const b = (i / n) * 2 * Math.PI; k.put(Math.cos(b) * r * 0.924, Math.sin(b) * r * 0.924, 0, b + Math.PI / 2, () => arcade(k, 0, r * 0.383 - 0.012, 0.27, 0.395, 0.45, M.PALE, 0.011, 4)); }
  }
  k.lathe(0, 0, [[r + 0.055, 0.44], [r + 0.055, 0.47], [r + 0.03, 0.475]], 16, M.GOLD, 0.9);
  k.lathe(0, 0, [[r + 0.045, 0.465], [r * 0.95, 0.56], [r * 0.72, 0.66], [r * 0.4, 0.725], [r * 0.16, 0.77], [0.02, 0.86], [0, 0.98]], fine ? 24 : 10, M.ROOF, 0.4);
  if (fine) {
    peakLamp(k, 0.79);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI, at = (q: number, z: number): V => [Math.cos(a) * q, Math.sin(a) * q, z]; k.beam(at(r * 0.96, 0.562), at(r * 0.73, 0.664), 0.011, M.GOLD, 3).beam(at(r * 0.73, 0.664), at(r * 0.4, 0.732), 0.011, M.GOLD, 3); }
  }
  // A fire of silver in the middle, or a fountain.
  k.lathe(0, 0, [[0.05, 0.07], [0.03, 0.12], [0.022, 0.17], [0.075, 0.2], [0.075, 0.21]], 10, M.PALE, 0.5).lathe(0, 0, [[0.07, 0.205], [0, 0.215]], 10, M.LAMP, 1);
  k.gleam(0, -0.12, 0.2, 0.26);
  k.foot = [0.42, 0.42];
  return k;
}
/** A part of a crown: a dark heart, and leaves by the handful all over it. */
function tufts(k: Kit, c: V, r: V, n: number, seed: number): void {
  const s = n ? 0.84 : 1;
  k.lump(c, [r[0] * s, r[1] * s, r[2] * s], 0, 0.2, seed, M.LEAF);
  const next = rand(seed + 57);
  for (let i = 0; i < n; i++) {
    // (Evenly over a ball, each turned a little its own way.)
    const [z, a] = [1 - (2 * (i + 0.5)) / n, i * 2.39996 + next() * 0.7];
    const q = Math.sqrt(1 - z * z);
    const d: V = [Math.cos(a) * q, Math.sin(a) * q, z];
    const [u, w]: V[] = [[-Math.sin(a), Math.cos(a), 0], [-Math.cos(a) * z, -Math.sin(a) * z, q]] as V[];
    const [t, l, out] = [next() * 6.28, 0.03 + 0.022 * next(), 0.88 + 0.16 * next()];
    const at = (g: number, m: number, lift: number): V => [0, 1, 2].map((j) => c[j]! + d[j]! * (r[j]! * out + lift) + (u![j]! * Math.cos(t + g) + w![j]! * Math.sin(t + g)) * l * m) as unknown as V;
    // Two leaves that part from one stem.
    k.tri(at(-0.35, 0.2, 0), at(0.1, 1.25, 0.004), at(0.95, 0.75, 0.009), M.LEAF, undefined, 0.2).tri(at(2.6, 0.3, 0), at(3.3, 1.2, 0.008), at(4.2, 0.8, 0.004), M.LEAF, undefined, 0.2);
  }
}
/** A floor of white wood high in a great tree of Lórien, with a stair round the stem. */
function flet(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const z = 0.5;
  const next = rand(seed);
  k.lathe(0.02, 0.06, [[0.17, DEEP], [0.12, 0.04], [0.088, 0.16], [0.075, 0.4], [0.066, 1.0], [0.04, 1.3]], 9, M.BARK, 0.3);
  k.lathe(0.02, 0, [[0.36, z - 0.03], [0.39, z], [0.09, z + 0.001]], fine ? 14 : 8, M.PALE, 0.9);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 2 * Math.PI + 0.3;
    k.beam([0.02 + Math.cos(a) * 0.06, 0.06 + Math.sin(a) * 0.06, z - 0.2], [0.02 + Math.cos(a) * 0.33, Math.sin(a) * 0.33, z - 0.025], 0.02, M.BARK);
  }
  if (fine) {
    for (let i = 0; i < 14; i++) {
      const [a, b] = [(i / 14) * 2 * Math.PI, ((i + 1) / 14) * 2 * Math.PI];
      const at = (t: number, h: number): V => [0.02 + Math.cos(t) * 0.37, Math.sin(t) * 0.37, h];
      k.beam(at(a, z), at(a, z + 0.09), 0.011, M.PALE);
      if (i !== 10) k.beam(at(a, z + 0.085), at(b, z + 0.085), 0.011, M.PALE);
    }
    for (let i = 0; i < 20; i++) {
      // The stair.
      const a = -1.2 - i * 0.34;
      const h = (i / 20) * z;
      k.put(0.02, 0.05, h, a, () => k.box(0.07, 0.19, -0.03, 0.03, 0, 0.012, M.PALE, ''));
    }
    // A roof of cloth on one half, a lamp.
    k.quad([-0.3, 0.02, z + 0.2], [0.34, 0.02, z + 0.2], [0.24, 0.3, z + 0.27], [-0.2, 0.3, z + 0.27], M.CLOTH, { nu: 3, nv: 2 });
    k.quad([0.34, 0.02, z + 0.2], [-0.3, 0.02, z + 0.2], [-0.2, 0.3, z + 0.27], [0.24, 0.3, z + 0.27], M.CLOTH);
    for (const x of [-0.3, 0.34]) k.beam([x, 0.02, z], [x, 0.02, z + 0.21], 0.012, M.PALE);
  }
  for (const [x, y] of [[-0.24, -0.16], [0.27, -0.16]] as const) k.box(x - 0.014, x + 0.014, y - 0.014, y + 0.014, z + 0.05, z + 0.09, M.LAMP, '').gleam(x, y, z + 0.07, 0.13);
  // Its crown stands round and behind it.
  for (let i = 0; i < (fine ? 11 : 5); i++) {
    const a = (i / (fine ? 11 : 5)) * 2 * Math.PI * 0.72 - 0.3;
    const r = 0.42 + 0.08 * next();
    tufts(k, [Math.cos(a) * r, Math.sin(a) * r + 0.06, 0.78 + 0.3 * next()], [0.19, 0.18, 0.14], fine ? 150 : 0, seed + i);
  }
  tufts(k, [0.02, 0.1, 1.28], [0.3, 0.27, 0.2], fine ? 260 : 0, seed + 31);
  k.foot = [0.3, 0.3];
  return k;
}

/** Dwarves: hewn blocks set back one over the other, with a door that is kept shut. */
function dwarven(fine: boolean): Kit {
  const k = new Kit();
  const block = (w: number, d: number, z0: number, z1: number, batter: number): void => {
    const [a, b]: [V[], V[]] = [[[-w, -d, z0], [w, -d, z0], [w, d, z0], [-w, d, z0]], [[-w + batter, -d + batter, z1], [w - batter, -d + batter, z1], [w - batter, d - batter, z1], [-w + batter, d - batter, z1]]];
    for (let i = 0; i < 4; i++) k.quad(a[i]!, a[(i + 1) % 4]!, b[(i + 1) % 4]!, b[i]!, M.WALL, { nv: fine ? 2 : 1, nu: fine ? 2 : 1 });
    k.quad(b[0]!, b[1]!, b[2]!, b[3]!, M.ROOF);
  };
  block(0.46, 0.41, DEEP, 0.06, 0.012);
  block(0.42, 0.37, 0.06, 0.4, 0.045);
  k.box(-0.4, 0.4, -0.35, 0.35, 0.385, 0.43, M.WALL, 'b');
  block(0.31, 0.26, 0.43, 0.6, 0.03);
  k.box(-0.305, 0.305, -0.255, 0.255, 0.585, 0.622, M.WALL, 'b');
  block(0.19, 0.15, 0.622, 0.74, 0.03);
  if (fine) {
    for (const s of [-1, 1]) for (const y of [-1, 1]) {
      // Corner posts like axes set on end.
      k.box(s * 0.37 - 0.045, s * 0.37 + 0.045, y * 0.32 - 0.045, y * 0.32 + 0.045, DEEP, 0.47, M.WALL, 'b', 2);
      k.box(s * 0.37 - 0.03, s * 0.37 + 0.03, y * 0.32 - 0.03, y * 0.32 + 0.03, 0.47, 0.5, M.GOLD, 'b');
    }
    side(k, 's', 0.352, () => {
      k.with((p) => [p[0], p[1] + p[2] * 0.11 - 0.02, p[2]], () => {
        // Three frames, one in the other.
        for (let i = 0; i < 3; i++) {
          const [a, h, y] = [0.17 - i * 0.03, 0.31 - i * 0.03, -0.05 + i * 0.013];
          k.quad([-a, y, -0.05], [-a + 0.03, y, -0.05], [-a + 0.03, y, h - 0.06], [-a, y, h - 0.04], i === 1 ? M.GOLD : M.STONE).quad([a - 0.03, y, -0.05], [a, y, -0.05], [a, y, h - 0.04], [a - 0.03, y, h - 0.06], i === 1 ? M.GOLD : M.STONE);
          k.quad([-a, y, h - 0.04], [-a + 0.03, y, h - 0.06], [-0.05, y, h - 0.03], [-0.07, y, h], i === 1 ? M.GOLD : M.STONE).quad([a - 0.03, y, h - 0.06], [a, y, h - 0.04], [0.07, y, h], [0.05, y, h - 0.03], i === 1 ? M.GOLD : M.STONE);
          k.quad([-0.05, y, h - 0.03], [0.05, y, h - 0.03], [0.07, y, h], [-0.07, y, h], i === 1 ? M.GOLD : M.STONE);
        }
        k.quad([-0.09, -0.012, -0.05], [0, -0.012, -0.05], [0, -0.012, 0.21], [-0.09, -0.012, 0.19], M.IRON).quad([0, -0.012, -0.05], [0.09, -0.012, -0.05], [0.09, -0.012, 0.19], [0, -0.012, 0.21], M.IRON);
        k.disc(0, -0.018, 0.12, 0, 0.026, 8, M.GOLD);
      });
      for (const s of [-1, 1]) {
        k.quad([s * 0.265 - 0.028, 0.012, 0.14], [s * 0.265 + 0.028, 0.012, 0.14], [s * 0.265 + 0.028, 0.026, 0.27], [s * 0.265 - 0.028, 0.026, 0.27], M.WINDOW, { unit: true }).gleam(s * 0.265, -0.02, 0.2, 0.09);
        k.lathe(s * 0.2, -0.12, [[0.035, -0.1], [0.028, 0.09], [0.045, 0.12], [0.045, 0.135]], 6, M.STONE, 1).lathe(s * 0.2, -0.12, [[0.04, 0.13], [0, 0.155]], 6, M.EMBER, 1).gleam(s * 0.2, -0.13, 0.15, 0.12);
      }
      k.box(-0.15, 0.15, -0.16, 0, -0.2, 0.02, M.STONE, 'nb');
    });
    for (const s of ['e', 'w', 'n'] as const) side(k, s, s === 'n' ? 0.352 : 0.402, () => { for (const x of [-0.13, 0.13]) k.quad([x - 0.025, -0.002, 0.14], [x + 0.025, -0.002, 0.14], [x + 0.025, 0.014, 0.27], [x - 0.025, 0.014, 0.27], M.WINDOW, { unit: true }).gleam(x, -0.02, 0.2, 0.08); });
    for (const s of ['s', 'n'] as const) side(k, s, 0.352, () => { for (let i = -4; i <= 4; i++) k.box(i * 0.08 - 0.018, i * 0.08 + 0.018, -0.012, 0.01, 0.395, 0.42, M.GOLD, 'nb'); });
  } else side(k, 's', 0.36, () => { k.quad([-0.1, -0.012, -0.05], [0.1, -0.012, -0.05], [0.08, 0.01, 0.23], [-0.08, 0.01, 0.23], M.IRON).gleam(0, -0.02, 0.15, 0.12); });
  stack(k, 0.09, 0.05, 0.6, 0.9, 0.12, 0.12, { pots: 0, neck: 0.6, part: M.WALL });
  k.foot = [0.46, 0.41];
  return k;
}

/** What poor men, hunters and hillmen live in. */
function hut(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const r = 0.29;
  if (seed % 2) {
    // Round, of wattle, under a cone of straw.
    k.lathe(0, 0, [[r + 0.02, DEEP], [r + 0.02, 0.03], [r, 0.03], [r * 0.98, 0.24]], fine ? 14 : 8, M.WALL, 0.4);
    k.lathe(0, 0, [[r + 0.1, 0.155], [r + 0.115, 0.185], [r * 0.82, 0.4], [r * 0.4, 0.6], [0.045, 0.71], [0.05, 0.735], [0, 0.76]], fine ? 16 : 8, M.ROOF, 0.35);
    k.smoke = [0, 0, 0.72];
  } else {
    k.box(-0.33, 0.33, -0.25, 0.25, DEEP, 0.24, M.PLANK, 'bt', 2);
    for (const s of ['e', 'w'] as const) side(k, s, 0.33, () => peak(k, 0.25, 0.23, 0.5, M.PLANK));
    gable(k, { x0: -0.41, x1: 0.4, w: 0.335, ez: 0.18, rz: 0.545, thick: 0.045, sag: 0.05, bend: 0.02, nx: fine ? 5 : 2, nv: fine ? 3 : 1, soft: 0.4, part: M.TURF });
    if (fine) for (const s of [-1, 1]) for (const t of [-1, 1]) for (let i = 0; i < 5; i++) k.beam([s * 0.33 - 0.03, t * 0.25, 0.02 + i * 0.045], [s * 0.33 + 0.045, t * 0.25, 0.02 + i * 0.045], 0.04, M.BARK, 6);
    stack(k, -0.2, 0.1, 0.25, 0.64, 0.12, 0.12, { pots: 0, neck: 0.2 });
  }
  side(k, 's', seed % 2 ? r - 0.012 : 0.25, () => {
    if (!fine) return void k.quad([-0.07, -0.02, -0.05], [0.07, -0.02, -0.05], [0.07, -0.02, 0.18], [-0.07, -0.02, 0.18], M.DARK).gleam(0, -0.02, 0.1, 0.1);
    gate(k, 0, 0.125, 0.17, { part: seed % 2 ? M.CLOTH : M.PLANK });
    if (!(seed % 2)) pane(k, 0.2, 0.1, 0.075, 0.065);
    else k.gleam(0.05, -0.03, 0.1, 0.11);
  });
  if (fine) {
    k.beam([-0.36, -0.36, -0.05], [-0.3, -0.24, 0.2], 0.014).beam([-0.16, -0.36, -0.05], [-0.22, -0.26, 0.2], 0.014).beam([-0.34, -0.31, 0.12], [-0.18, -0.31, 0.12], 0.012);
    k.lathe(0.3, -0.31, [[0.036, -0.05], [0.044, 0.035], [0.036, 0.075], [0, 0.07]], 8, M.PLANK, 0.5);
    lean(k, seed % 2 ? 0.06 : 0.12, 0.05, seed, 2.2);
  }
  k.foot = [0.34, 0.31];
  return k;
}
function barn(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const [w, d, h, ridge] = [0.4, 0.33, 0.33, 0.86];
  // The door is in the long side: the ridge goes along x, a gable over it as high as the hay.
  k.box(-w, w, -d, d, DEEP, h, M.PLANK, 'bt', 2).box(-w - 0.015, w + 0.015, -d - 0.015, d + 0.015, DEEP, 0.04, M.STONE, 'b');
  for (const s of ['e', 'w'] as const) side(k, s, w, () => { peak(k, d, h - 0.01, ridge - 0.05, M.PLANK); if (fine) { for (const x of [-d + 0.015, 0, d - 0.015]) timber(k, x, 0, x, h + (x ? 0 : 0.4), 0.03); timber(k, -d, h, d, h, 0.03); k.quad([-0.06, -0.013, h + 0.12], [0.06, -0.013, h + 0.12], [0.06, -0.013, h + 0.26], [-0.06, -0.013, h + 0.26], M.DARK); } });
  gable(k, { x0: -w - 0.06, x1: w + 0.06, w: d + 0.08, ez: h - 0.05, rz: ridge, thick: 0.035, sag: 0.045, bend: 0.055, nx: fine ? 5 : 2, nv: fine ? 4 : 2, soft: 0.5 });
  side(k, 's', d, () => {
    const [a, b] = [0.15, 0.27];
    k.quad([-a, -0.012, -0.05], [a, -0.012, -0.05], [a, -0.012, b], [-a, -0.012, b], M.DARK);
    if (!fine) return;
    k.box(-a - 0.03, -a, -0.03, 0, -0.05, b + 0.03, M.BEAM, 'nb').box(a, a + 0.03, -0.03, 0, -0.05, b + 0.03, M.BEAM, 'nb').box(-a - 0.03, a + 0.03, -0.034, 0, b, b + 0.03, M.BEAM, 'nb');
    for (const s of [-1, 1]) k.put(s * a, -0.02, 0, s * 0.95 + (s < 0 ? Math.PI : 0), () => { k.box(-0.0, 0.145, -0.008, 0.008, 0.005, b - 0.005, M.PLANK, 'b'); });
    k.lump([-0.05, -0.05, 0.02], [0.13, 0.07, 0.07], 1, 0.2, seed, M.HAY).lump([0.32, -0.08, 0.02], [0.08, 0.07, 0.085], 1, 0.15, seed + 3, M.HAY);
    k.gleam(0.0, -0.05, 0.13, 0.13);
    // A wheel leaned against the wall.
    k.put(-0.31, -0.035, 0.075, 0, () => { k.hoop(0, 0.01, -0.012, 0, 0.055, 0.072, 12, M.BEAM); for (let i = 0; i < 3; i++) { const t = (i / 3) * Math.PI; k.beam([Math.cos(t) * 0.06, 0, Math.sin(t) * 0.06], [-Math.cos(t) * 0.06, 0, -Math.sin(t) * 0.06], 0.011); } });
  });
  k.foot = [w, d];
  return fine ? lean(k, 0.03, 0.02, seed, 1.4) : k;
}
function tent(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const n = fine ? 7 : 3;
  const at = (s: number, u: number, v: number): V => {
    const x = -0.36 + 0.72 * u;
    return [x * (1 - 0.1 * v), s * 0.33 * (1 - v) ** 1.15, -0.03 + 0.55 * v - 0.05 * Math.sin(Math.PI * u) * v - 0.05 * Math.sin(Math.PI * v)];
  };
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
    const q = [at(s, i / n, j / 3), at(s, (i + 1) / n, j / 3), at(s, (i + 1) / n, (j + 1) / 3), at(s, i / n, (j + 1) / 3)];
    if (s > 0) q.reverse();
    k.quad(q[0]!, q[1]!, q[2]!, q[3]!, M.CLOTH, { soft: 0.4 });
  }
  for (const u of [0, 1]) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
    const [a, b] = [at(s, u, j / 3), at(s, u, (j + 1) / 3)];
    const [c, d]: V[] = [[a[0], s * 0.03 * (j === 0 ? 1 : 1), a[2]], [b[0], j === 2 ? 0 : s * 0.02, b[2]]];
    const q = [a, c!, d!, b];
    if ((u === 0) === (s < 0)) q.reverse();
    k.quad(q[0]!, q[1]!, q[2]!, q[3]!, M.CLOTH);
  }
  for (const s of [-1, 1]) k.beam([s * 0.34, 0, 0], [s * 0.325, 0, 0.6], 0.016), k.beam([s * 0.325, 0, 0.5], [s * 0.5, 0, 0], 0.006);
  // (Its door is at the end that is turned to the way in; x and y change places, so the triangles are turned over.)
  k.warp((p) => [p[1], p[0], p[2]]).over();
  k.gleam(0, -0.38, 0.1, 0.16);
  k.foot = [0.3, 0.36];
  void seed;
  return k;
}
function tower(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const round = seed % 2 === 1;
  const [r, top] = [0.3, 1.02];
  const n = round ? (fine ? 18 : 9) : 4;
  const f = round ? 1 : Math.SQRT2;
  const a0 = round ? 0 : Math.PI / 4;
  const soft = round ? 0.6 : 1;
  k.lathe(0, 0, [[(r + 0.09) * f, DEEP], [(r + 0.075) * f, 0.05], [(r + 0.02) * f, 0.1], [r * f, 0.3], [(r - 0.012) * f, 0.6], [(r - 0.02) * f, top - 0.12]], n, M.WALL, soft, a0);
  k.lathe(0, 0, [[(r - 0.02) * f, top - 0.12], [(r + 0.045) * f, top - 0.06], [(r + 0.045) * f, top], [(r + 0.005) * f, top], [(r + 0.005) * f, top - 0.07], [0, top - 0.07]], n, M.WALL, soft, a0);
  if (fine) {
    const teeth = round ? 12 : 16;
    for (let i = 0; i < teeth; i++) {
      const t = (i / teeth) * 2 * Math.PI + (round ? 0 : Math.PI / 16);
      if (seed > 2 && (i === 3 || i === 4)) continue; // (worn)
      if (round) k.put(Math.cos(t) * (r + 0.025), Math.sin(t) * (r + 0.025), top, t, () => k.box(-0.022, 0.022, -0.042, 0.042, 0, 0.075, M.WALL, 'b'));
      else { const e = r + 0.025; const q = Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))); k.put((Math.cos(t) / q) * e, (Math.sin(t) / q) * e, top, 0, () => k.box(-0.04, 0.04, -0.04, 0.04, 0, 0.075, M.WALL, 'b')); }
    }
    side(k, 's', r + 0.055, () => { k.with((p) => [p[0], p[1] + p[2] * 0.12, p[2]], () => { gate(k, 0, 0.13, 0.2, { frame: M.STONE, lamp: true }); }); });
    for (const [s, z] of [['s', 0.42], ['e', 0.52], ['w', 0.34], ['n', 0.48], ['s', 0.72], ['n', 0.75]] as const) side(k, s, r - 0.004, () => pane(k, 0, z, 0.045, 0.11, { frame: M.STONE }));
    // A stair hatch and a pole on the roof.
    k.box(-0.08, 0.06, 0.03, 0.14, top - 0.07, top - 0.04, M.PLANK, 'b').beam([-0.17, 0.15, top - 0.1], [-0.17, 0.15, top + 0.3], 0.014);
    for (let i = 0; i < 4; i++) k.quad([-0.165 + i * 0.05, 0.15, top + 0.17 + 0.012 * i], [-0.115 + i * 0.05, 0.15, top + 0.182 + 0.012 * i], [-0.115 + i * 0.05, 0.15, top + 0.268 - 0.012 * i], [-0.165 + i * 0.05, 0.15, top + 0.28 - 0.012 * i], M.CLOTH);
  } else side(k, 's', r, () => k.quad([-0.03, -0.012, 0.42], [0.03, -0.012, 0.42], [0.03, -0.012, 0.55], [-0.03, -0.012, 0.55], M.WINDOW, { unit: true }).gleam(0, 0, 0.48, 0.1));
  k.foot = [r + 0.07, r + 0.07];
  return k;
}
/** Walls that have come down; grass in what was a room. */
function ruin(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const next = rand(seed);
  const [w, d] = [0.38, 0.34];
  const n = fine ? 7 : 3;
  for (const s of ['s', 'e', 'n', 'w'] as const) {
    const [l, out] = s === 's' || s === 'n' ? [w, d] : [d, w];
    let h = 0.12 + 0.3 * next();
    side(k, s, out - 0.03, () => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [-l + (2 * l * i) / n, -l + (2 * l * (i + 1)) / n];
        const h2 = Math.max(0.03, Math.min(0.5, h + (next() - 0.52) * 0.26));
        if (!(s === 's' && Math.abs((a + b) / 2) < 0.1)) {
          k.quad([a, -0.035, DEEP], [b, -0.035, DEEP], [b, -0.03, h2], [a, -0.03, h], M.WALL, { nv: fine ? 3 : 1 }).quad([b, 0.035, DEEP], [a, 0.035, DEEP], [a, 0.03, h], [b, 0.03, h2], M.WALL, { nv: fine ? 3 : 1 });
          k.quad([a, -0.03, h], [b, -0.03, h2], [b, 0.03, h2], [a, 0.03, h], M.CUT);
          k.quad([a, 0.035, DEEP], [a, -0.035, DEEP], [a, -0.03, h], [a, 0.03, h], M.WALL).quad([b, -0.035, DEEP], [b, 0.035, DEEP], [b, 0.03, h2], [b, -0.03, h2], M.WALL);
        }
        h = h2;
      }
    });
  }
  if (fine) {
    for (let i = 0; i < 16; i++) { const [a, r] = [next() * 6.28, 0.12 + 0.36 * next()]; const q = 0.018 + 0.03 * next(); k.lump([Math.cos(a) * r, Math.sin(a) * r, q * 0.4], [q * 1.3, q, q], 0, 0.25, seed + i, M.WALL, 1); }
    k.beam([-0.3, 0.2, 0.36], [0.2, -0.1, 0.02], 0.035).beam([0.28, 0.25, 0.3], [-0.02, 0.05, 0.015], 0.028);
    for (let i = 0; i < 5; i++) { const [x, y] = [(next() - 0.5) * 0.7, 0.3 * (next() < 0.5 ? 1 : -1)]; k.lump([x, y, 0.1 + 0.2 * next()], [0.07, 0.05, 0.08], 0, 0.3, seed + 40 + i, M.LEAF); }
  }
  k.foot = [w, d];
  return k;
}
/** A bees' house of coiled straw. */
function skep(k: Kit, x: number, y: number, r: number, h: number, fine: boolean, foot = DEEP): void {
  const n = fine ? (foot ? 9 : 5) : 4;
  const at = (t: number): number => r * Math.sqrt(Math.max(0, 1 - t ** 2.6));
  const line: [number, number][] = [[r, foot]];
  // (Coil on coil: each stands out a little.)
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * 0.97, ((i + 1) / n) * 0.97];
    if (fine) line.push([at(a) * 0.95, a * h], [at((a + b) / 2) * 1.03, ((a + b) / 2) * h]);
    else line.push([at(a), a * h]);
  }
  line.push([at(0.97) * 0.9, 0.97 * h], [0, h]);
  k.lathe(x, y, line, fine ? (foot ? 16 : 9) : foot ? 7 : 5, M.HAY, 0.5);
}
function hive(fine: boolean, what: 0 | 1 | 2): Kit {
  const k = new Kit();
  k.foot = [0.33, 0.33];
  if (what === 2) {
    // A row and a row on their benches.
    for (const y of [-0.2, 0.2]) {
      k.box(-0.4, 0.4, y - 0.09, y + 0.09, 0.05, 0.07, M.PLANK, fine ? '' : 'b');
      if (fine) for (const x of [-0.34, 0.34]) k.box(x - 0.02, x + 0.02, y - 0.07, y + 0.07, DEEP, 0.05, M.BEAM, 'bt');
      for (const x of [-0.27, 0, 0.27]) k.put(x, y, 0.07, 0, () => skep(k, 0, 0, 0.088, 0.15 + 0.02 * Math.sign(x * y), fine, 0));
    }
    return k;
  }
  if (what === 1) {
    // Grey paper in uneven bands, with a hole below.
    const next = rand(5);
    k.lump([0, 0, 0.24], [0.33, 0.3, 0.32], fine ? 2 : 1, 0.07, 3, M.BARK, 0.3);
    if (fine) for (let i = 0; i < 6; i++) { const z = 0.06 + i * 0.085; const r = 0.335 * Math.sqrt(Math.max(0.05, 1 - ((z - 0.24) / 0.34) ** 2)); k.lathe(0.012 * (next() - 0.5), 0.01 * (next() - 0.5), [[r - 0.02, z - 0.03], [r + 0.012, z], [r - 0.03, z + 0.035]], 18, i % 2 ? M.HAY : M.BARK, 0.4); }
    k.disc(0, -0.335, 0.13, 0, 0.06, fine ? 6 : 5, M.DARK);
    return k;
  }
  skep(k, 0, 0, 0.34, 0.62, fine);
  // The way in, and small holes for the air along the top.
  k.hoop(0, -0.3, -0.365, 0.02, 0.075, 0.105, fine ? 12 : 5, M.PLANK, 0, Math.PI).disc(0, -0.352, 0.02, 0, 0.078, fine ? 10 : 5, M.DARK, 0, Math.PI);
  if (fine) for (let i = 0; i < 8; i++) k.put(0, 0, 0, (i / 8) * 2 * Math.PI + 0.2, () => k.disc(0, -0.243, 0.44, 0, 0.018, 6, M.DARK));
  return k;
}
/** What is left of an Elves' hall: white walls that have come down, columns whole and broken, a corner of the roof, and holly. No window has glass, nothing burns. */
function fallen(fine: boolean, seed: number, round: boolean): Kit {
  const k = new Kit();
  const next = rand(seed);
  const [w, d, floor] = [0.37, 0.31, 0.03];
  if (round) k.lathe(0, 0, [[0.45, DEEP], [0.45, 0.014], [0.41, 0.014], [0.41, floor], [0, floor]], fine ? 20 : 10, M.PALE, 0.9);
  else k.box(-w - 0.08, w + 0.08, -d - 0.1, d + 0.08, DEEP, 0.014, M.PALE, 'b').box(-w - 0.04, w + 0.04, -d - 0.06, d + 0.04, 0, floor, M.PALE, 'b');
  // A piece of wall from a to b, so high at each end, broken on top.
  const wall = (a: V, b: V, n: number): void => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    k.put(a[0], a[1], 0, Math.atan2(b[1] - a[1], b[0] - a[0]), () => {
      let h = a[2];
      for (let i = 0; i < n; i++) {
        const [u, v] = [(l * i) / n, (l * (i + 1)) / n];
        const e = i + 1 === n ? b[2] : Math.max(0.05, a[2] + ((b[2] - a[2]) * (i + 1)) / n + (next() - 0.5) * 0.17);
        const t = 0.024;
        k.quad([u, -t, floor], [v, -t, floor], [v, -t, e], [u, -t, h], M.WALL, { nv: fine ? 2 : 1 }).quad([v, t, floor], [u, t, floor], [u, t, h], [v, t, e], M.WALL, { nv: fine ? 2 : 1 });
        k.quad([u, -t, h], [v, -t, e], [v, t, e], [u, t, h], M.PALE);
        if (i === 0) k.quad([u, t, floor], [u, -t, floor], [u, -t, h], [u, t, h], M.WALL);
        if (i + 1 === n) k.quad([v, -t, floor], [v, t, floor], [v, t, e], [v, -t, e], M.WALL);
        h = e;
      }
    });
  };
  const post = (x: number, y: number, h: number): void => {
    if (!fine) k.box(x - 0.02, x + 0.02, y - 0.02, y + 0.02, floor, h, M.PALE, 'b');
    else if (h > 0.36) column(k, x, y, floor, h, 0.02);
    else k.lathe(x, y, [[0.036, floor], [0.036, floor + 0.02], [0.021, floor + 0.036], [0.018, h], [0, h - 0.012]], 7, M.PALE, 0.55);
  };
  const lying = (x: number, y: number, turn: number, long: number): void => {
    const [c, s] = [Math.cos(turn) * long, Math.sin(turn) * long];
    k.beam([x, y, floor + 0.018], [x + c, y + s, floor + 0.018], 0.036, M.PALE, fine ? 7 : 4);
  };
  if (round) {
    const at = (i: number, h: number, r = 0.27): V => [Math.cos((i / 12) * 2 * Math.PI) * r, Math.sin((i / 12) * 2 * Math.PI) * r, h];
    const tall = [0.2, 0.34, 0.5, 0.56, 0.52, 0.42, 0.3, 0.14];
    for (let i = 0; i < 7; i++) wall(at(i - 0.5, tall[i]!), at(i + 0.5, tall[i + 1]!), fine ? 2 : 1);
    for (let i = 0; i < 9; i++) { const p = at(i * (12 / 9) + 0.6, 0, 0.365); post(p[0], p[1], [0.38, 0.38, 0.38, 0.38, 0.3, 0.12, 0.07, 0.2, 0.09][i]!); }
    // The low roof between the wall and the columns still stands behind.
    const n = fine ? 5 : 2;
    for (let i = 0; i < n; i++) { const [a, b] = [0.8 + (i * 3.6) / n, 0.8 + ((i + 1) * 3.6) / n]; k.quad(at(a, 0.38, 0.42), at(b, 0.38, 0.42), at(b, 0.47, 0.27), at(a, 0.47, 0.27), M.ROOF, { soft: 0.5 }); }
    lying(-0.02, -0.36, 0.5, 0.26);
  } else {
    const n = fine ? 5 : 2;
    wall([w - 0.05, d - 0.05, 0.40], [-w + 0.05, d - 0.05, 0.47], n);
    wall([-w + 0.05, d - 0.05, 0.47], [-w + 0.05, -d + 0.08, 0.16], n);
    wall([w - 0.05, -0.06, 0.11], [w - 0.05, d - 0.05, 0.40], fine ? 3 : 1);
    wall([-w + 0.05, -d + 0.08, 0.16], [-0.16, -d + 0.08, 0.07], fine ? 2 : 1);
    const high = [0.42, 0.42, 0.22, 0.09, 0.42, 0.13, 0.3];
    ([[-w, 0.02], [-0.02, 0.02], [w, -d], [w / 3, -d], [-w, d], [-w / 3, -d], [-w, -d]] as const).forEach(([x, y], i) => post(x, y, high[i]!));
    // The roof over one corner, torn off.
    const [m, e] = [fine ? 5 : 2, 0.42];
    for (let i = 0; i < m; i++) {
      const [a, b] = [-w - 0.05 + (i * (w + 0.09)) / m, -w - 0.05 + ((i + 1) * (w + 0.09)) / m];
      const rag = (q: number): number => (fine ? 0.055 * Math.sin(q * 7.3 + seed) : 0);
      const [y0, y1, top] = [-0.03 + rag(i), -0.03 + rag(i + 1), d * 0.55];
      k.quad([a, y0, e - 0.01], [b, y1, e - 0.01], [b, top, e + 0.17], [a, top, e + 0.17], M.ROOF, { soft: 0.5 });
      k.quad([b, d + 0.06, e + 0.02], [a, d + 0.06, e + 0.02], [a, top, e + 0.17], [b, top, e + 0.17], M.ROOF, { soft: 0.5 });
      if (fine) k.quad([a, y0, e - 0.035], [b, y1, e - 0.035], [b, y1, e - 0.01], [a, y0, e - 0.01], M.PALE);
    }
    lying(0.02, -0.17, 0.35, 0.3);
  }
  if (fine) {
    for (let i = 0; i < 12; i++) { const [a, r, q] = [next() * 6.28, 0.1 + 0.3 * next(), 0.014 + 0.024 * next()]; k.lump([Math.cos(a) * r, Math.sin(a) * r * 0.8, floor + q * 0.4], [q * 1.4, q, q], 0, 0.25, seed + i, i % 3 ? M.PALE : M.WALL, 1); }
    // Holly has come in, dark and round.
    for (const [x, y, s] of [[w - 0.02, d - 0.02, 1], [-w - 0.02, -0.2, 0.7], [0.14, d - 0.13, 0.6]] as const) k.lump([x, y, 0.1 * s], [0.085 * s, 0.08 * s, 0.15 * s], 1, 0.25, seed + 31 + Math.round(s * 9), M.LEAF);
  }
  k.foot = [w, d];
  return k;
}
/** A green mound: with a door of three great stones (a barrow), or a hole shored up with beams. */
function mound(fine: boolean, seed: number, barrow: boolean): Kit {
  const k = new Kit();
  const [n, m] = fine ? [22, 6] : [10, 3];
  const h = barrow ? 0.36 : 0.27;
  const at = (i: number, j: number): V => {
    const a = (i / n) * 2 * Math.PI;
    const v = j / m;
    const c = Math.cos(a + Math.PI / 2); // 1 towards the door
    const r = (0.5 + 0.02 * Math.sin(a * 3 + seed)) * (1 - v);
    // Before the door the ground is cut away.
    const cut = Math.max(0, c) ** 14 * (1 - v) * 0.52;
    return [Math.cos(a) * r, Math.sin(a) * r, h * Math.sin((Math.PI / 2) * v ** 0.8) * (1 - cut) - (j === 0 ? 0.15 : 0)];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    if (j === m - 1) k.tri(at(i, j), at(i + 1, j), at(i, m), M.TURF, undefined, 0.2);
    else k.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), M.TURF, { soft: 0.2 });
  }
  side(k, 's', 0.36, () => {
    const p = barrow ? M.STONE : M.BEAM;
    const [a, b] = [0.085, barrow ? 0.21 : 0.19];
    k.quad([-a, 0.01, -0.1], [a, 0.01, -0.1], [a, 0.01, b], [-a, 0.01, b], M.DARK);
    for (const s of [-1, 1]) k.box(s * (a + 0.03) - 0.032, s * (a + 0.03) + 0.032, -0.06, 0.12, -0.2, b, p, 'b');
    k.box(-a - 0.09, a + 0.09, -0.075, 0.13, b, b + 0.055, p, '');
    for (const s of [-1, 1]) if (fine) k.lump([s * 0.2, -0.05, 0.03], [0.055, 0.045, 0.07], 0, 0.25, seed + s, M.STONE, 1);
    if (barrow) k.gleam(0, -0.03, 0.1, 0.0);
  });
  if (barrow && fine) {
    const next = rand(seed);
    for (let i = 0; i < 9; i++) { const a = -0.9 + (i / 8) * (Math.PI * 2 - 1.35); const z = 0.09 + 0.09 * next(); k.put(Math.cos(a) * 0.52, Math.sin(a) * 0.5, 0, a + next(), () => k.box(-0.03, 0.03, -0.018, 0.018, -0.2, z, M.STONE, 'b')); }
    k.box(-0.022, 0.022, -0.03, 0.03, h - 0.05, h + 0.2, M.STONE, 'b');
  }
  k.foot = [0.4, 0.4];
  return fine ? lean(k, 0, 0, seed, 1.2) : k;
}
/** An orcs' den: what they have found, set on end. */
function hovel(fine: boolean, seed: number): Kit {
  const k = new Kit();
  const next = rand(seed);
  const n = fine ? 11 : 7;
  const tip: V = [0.05, 0.05, 0.6];
  const foot = (i: number): V => { const a = (i / n) * 2 * Math.PI - Math.PI / 2 + Math.PI / n; const r = 0.36 + 0.06 * Math.sin(i * 5.3 + seed); return [Math.cos(a) * r, Math.sin(a) * r, -0.12]; };
  const mid = (i: number): V => { const f = foot(i % n); return [f[0] * 0.72 + 0.02, f[1] * 0.72 + 0.02, 0.24 + 0.05 * Math.sin((i % n) * 3.7 + seed)]; };
  for (let i = 0; i < n - 1; i++) {
    const p = [M.CLOTH, M.PLANK, M.ROOF][Math.floor(next() * 3)]!;
    k.quad(foot(i), foot(i + 1), mid(i + 1), mid(i), p, { nv: 2 }).tri(mid(i), mid(i + 1), tip, next() < 0.6 ? M.CLOTH : M.ROOF);
  }
  k.tri(mid(n - 1), mid(0), tip, M.CLOTH);
  // Its opening: dark, with a hide drawn aside, and embers on the floor far in.
  const [l, r] = [foot(n - 1), foot(0)];
  const [lt, rt] = [mid(n - 1), mid(0)];
  const in_ = (p: V, z = p[2]): V => [p[0] * 0.55, p[1] * 0.35, z];
  k.quad(in_(l), in_(r), in_(rt), in_(lt), M.DARK).quad(l, in_(l), in_(lt), lt, M.DARK).quad(in_(r), r, rt, in_(rt), M.DARK).quad([l[0], l[1], 0.012], [r[0], r[1], 0.012], in_(r, 0.012), in_(l, 0.012), M.DARK);
  k.lump([0.0, -0.17, 0.015], [0.05, 0.035, 0.022], 0, 0.25, seed, M.EMBER);
  const fold = (t: number, out: number, z: number): V => [r[0] + (rt[0] - r[0]) * z - t, r[1] + (rt[1] - r[1]) * z - out, r[2] + (rt[2] - r[2]) * z];
  k.quad(fold(0.05, 0.035, 0.36), fold(-0.01, 0.02, 0.3), fold(-0.01, 0.012, 1.02), fold(0.14, 0.016, 1.02), M.CLOTH, { nv: 2 }).quad(fold(-0.01, 0.018, 0.3), fold(0.05, 0.033, 0.36), fold(0.14, 0.014, 1.02), fold(-0.01, 0.01, 1.02), M.CLOTH, { nv: 2 });
  // (Small and low: the opening itself stays dark.)
  k.gleam(0.0, -0.2, 0.03, 0.075);
  if (fine) {
    for (let i = 0; i < n; i++) { const f = foot(i); k.beam([f[0] * 1.08, f[1] * 1.08, -0.1], [f[0] * 0.2 + 0.04 + 0.1 * (next() - 0.5), f[1] * 0.2 + 0.04, 0.66 + 0.16 * next()], 0.018, M.BARK); }
    for (const [x, y] of [[-0.3, -0.42], [0.27, -0.42], [0.44, 0.1]] as const) {
      k.beam([x, y, -0.1], [x + 0.03, y, 0.36], 0.02, M.BARK).lump([x + 0.03, y, 0.38], [0.03, 0.034, 0.036], 0, 0.1, seed, M.PALE);
      k.beam([x + 0.03, y, 0.36], [x + 0.09, y - 0.02, 0.45], 0.01, M.PALE).beam([x + 0.03, y, 0.36], [x - 0.03, y - 0.02, 0.45], 0.01, M.PALE);
    }
    for (let i = 0; i < 6; i++) k.beam([-0.42 + i * 0.03, -0.3 + i * 0.09, -0.05], [-0.52 + i * 0.03, -0.36 + i * 0.09, 0.2], 0.018, M.BARK);
  }
  k.smoke = [0.05, 0.05, 0.62];
  k.foot = [0.4, 0.4];
  return k;
}
/** A mill of boards on a foot of stone; its sails and their axle are live.ts's, on the side place.ts finds. */
function mill(fine: boolean): Kit {
  const k = new Kit();
  const n = 8;
  const a0 = Math.PI / 8;
  k.lathe(0, 0.05, [[0.42, DEEP], [0.4, 0.05], [0.37, 0.25]], n, M.STONE, 1, a0);
  k.lathe(0, 0.05, [[0.42, 0.25], [0.42, 0.275], [0.36, 0.28]], n, M.BEAM, 1, a0);
  k.lathe(0, 0.05, [[0.345, 0.28], [0.29, 0.5], [0.235, 0.74]], n, M.PLANK, 1, a0);
  k.lathe(0, 0.05, [[0.285, 0.72], [0.285, 0.76], [0.21, 0.88], [0.09, 0.97], [0, 1.0]], fine ? 16 : 8, M.ROOF, 0.4, a0);
  if (fine) {
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 2 * Math.PI; k.beam([Math.cos(a) * 0.35, 0.05 + Math.sin(a) * 0.35, 0.28], [Math.cos(a) * 0.238, 0.05 + Math.sin(a) * 0.238, 0.74], 0.022); const b = a + (2 * Math.PI) / n; k.beam([Math.cos(a) * 0.42, 0.05 + Math.sin(a) * 0.42, 0.34], [Math.cos(b) * 0.42, 0.05 + Math.sin(b) * 0.42, 0.34], 0.011).beam([Math.cos(a) * 0.415, 0.05 + Math.sin(a) * 0.415, 0.27], [Math.cos(a) * 0.415, 0.05 + Math.sin(a) * 0.415, 0.345], 0.012); }
    side(k, 's', 0.312, () => { gate(k, 0, 0.13, 0.19, { frame: M.BEAM, lamp: true }); });
    for (const [s, z] of [['s', 0.38], ['e', 0.42], ['w', 0.42], ['n', 0.4]] as const) side(k, s, s === 's' ? 0.255 : s === 'n' ? 0.345 : 0.29, () => k.with((p) => [p[0], p[1] + (p[2] - z) * 0.21, p[2]], () => pane(k, 0, z, 0.09, 0.09)));
    k.lathe(0.33, -0.33, [[0.05, -0.05], [0.055, 0.04], [0.03, 0.09], [0, 0.085]], 7, M.CLOTH, 0.4).lathe(0.4, -0.25, [[0.045, -0.05], [0.05, 0.035], [0.026, 0.08], [0, 0.075]], 7, M.CLOTH, 0.4);
  }
  k.foot = [0.38, 0.38];
  return k;
}
function wheelOn(k: Kit, fine: boolean, x: number, y: number, r: number): void {
    k.put(x, y, r, 0, () => {
      k.hoop(0, 0.014, -0.014, 0, r * 0.8, r, fine ? 14 : 8, M.BEAM).put(0, 0, 0, Math.PI, () => k.disc(0, -0.014, 0, r * 0.8, r, fine ? 14 : 8, M.BEAM));
      for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI; k.beam([Math.cos(t) * r * 0.85, 0, Math.sin(t) * r * 0.85], [-Math.cos(t) * r * 0.85, 0, -Math.sin(t) * r * 0.85], 0.014); }
    });
}
function wagon(fine: boolean): Kit {
  const k = new Kit();
  for (const y of [-0.215, 0.215]) { wheelOn(k, fine, -0.22, y, 0.11); wheelOn(k, fine, 0.2, y, 0.09); }
  k.box(-0.36, 0.34, -0.18, 0.18, 0.13, 0.155, M.PLANK, '').box(-0.36, 0.34, -0.19, -0.17, 0.155, 0.25, M.PLANK, 'b').box(-0.36, 0.34, 0.17, 0.19, 0.155, 0.25, M.PLANK, 'b');
  const n = fine ? 9 : 5;
  for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) {
    const at = (a: number, b: number): V => { const [u, t] = [a / 6, (b / n) * Math.PI]; return [-0.4 + 0.76 * u, Math.cos(t) * 0.205, 0.24 + Math.sin(t) * (0.27 - 0.018 * Math.sin(u * 6 * Math.PI) ** 2)]; };
    k.quad(at(j, i + 1), at(j, i), at(j + 1, i), at(j + 1, i + 1), M.CLOTH, { soft: 0.4 }).quad(at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i), M.CLOTH, { soft: 0.4 });
  }
  k.beam([0.34, 0, 0.13], [0.5, 0, 0.04], 0.02);
  k.gleam(0, -0.22, 0.3, 0.1);
  k.foot = [0.34, 0.2];
  return k;
}
/** A travelling coach that waits by its sign: a closed body on high wheels, a door with a window on each side, the driver's box in front. */
function coach(fine: boolean): Kit {
  const k = new Kit();
  for (const y of [-0.2, 0.2]) { wheelOn(k, fine, -0.25, y, 0.13); wheelOn(k, fine, 0.2, y, 0.1); }
  k.box(-0.34, 0.36, -0.035, 0.035, 0.11, 0.14, M.BEAM, '');
  for (const x of [-0.25, 0.2]) k.beam([x, -0.2, x < 0 ? 0.13 : 0.1], [x, 0.2, x < 0 ? 0.13 : 0.1], 0.022, M.BEAM);
  // Its body is narrower below, as a boat; the roof is bent and goes a little out over it.
  const [x0, x1, w] = [-0.27, 0.15, 0.15];
  for (const s of [-1, 1]) {
    const q = (a: V, b: V, c: V, e: V, part: number, o = {}): void => void (s < 0 ? k.quad(a, b, c, e, part, o) : k.quad(b, a, e, c, part, o));
    q([x0 + 0.03, s * (w - 0.035), 0.15], [x1 - 0.03, s * (w - 0.035), 0.15], [x1, s * w, 0.25], [x0, s * w, 0.25], M.WALL);
    q([x0, s * w, 0.25], [x1, s * w, 0.25], [x1, s * w, 0.43], [x0, s * w, 0.43], M.WALL);
    // The door, and a window in it and on each side of it.
    const y = s * (w + 0.004);
    q([-0.115, y, 0.17], [-0.005, y, 0.17], [-0.005, y, 0.41], [-0.115, y, 0.41], M.DOOR);
    for (const [a, b] of [[-0.1, -0.02], [-0.235, -0.15], [0.03, 0.115]] as const) q([a, y * 1.02, 0.3], [b, y * 1.02, 0.3], [b, y * 1.02, 0.39], [a, y * 1.02, 0.39], M.WINDOW, { unit: true });
    if (fine) {
      k.beam([x0 - 0.004, s * (w + 0.004), 0.25], [x1 + 0.004, s * (w + 0.004), 0.25], 0.012, M.GOLD).box(-0.022, -0.01, Math.min(y, y + s * 0.012), Math.max(y, y + s * 0.012), 0.262, 0.274, M.GOLD, '');
      k.box(-0.1, -0.02, Math.min(s * 0.13, s * 0.2), Math.max(s * 0.13, s * 0.2), 0.115, 0.125, M.PLANK, '');
    }
  }
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
    const a: V[] = [[x - s * 0.03, -w + 0.035, 0.15], [x - s * 0.03, w - 0.035, 0.15], [x, w, 0.25], [x, w, 0.43], [x, -w, 0.43], [x, -w, 0.25]];
    if (s < 0) a.reverse();
    for (let i = 1; i + 1 < a.length; i++) k.tri(a[0]!, a[i]!, a[i + 1]!, M.WALL);
  }
  const n = fine ? 6 : 3;
  const [ra, rb, rw] = [x0 - 0.025, x1 + 0.03, w + 0.025];
  const top = (i: number): readonly [number, number] => { const t = Math.PI * (i / n); return [-Math.cos(t) * rw, 0.43 + 0.045 * Math.sin(t)]; };
  for (let i = 0; i < n; i++) {
    const [[a, za], [b, zb]] = [top(i), top(i + 1)];
    k.quad([ra, a, za], [rb, a, za], [rb, b, zb], [ra, b, zb], M.ROOF, { soft: 0.4 }).tri([rb, a, za], [rb, 0, 0.42], [rb, b, zb], M.ROOF).tri([ra, b, zb], [ra, 0, 0.42], [ra, a, za], M.ROOF);
  }
  // The driver's box, its footboard and the pole.
  k.box(0.165, 0.28, -0.13, 0.13, 0.16, 0.27, M.PLANK, '').box(0.17, 0.275, -0.12, 0.12, 0.27, 0.29, M.CLOTH, 'b');
  k.quad([0.28, -0.12, 0.16], [0.36, -0.12, 0.21], [0.36, 0.12, 0.21], [0.28, 0.12, 0.16], M.PLANK).quad([0.36, -0.12, 0.21], [0.28, -0.12, 0.16], [0.28, 0.12, 0.16], [0.36, 0.12, 0.21], M.PLANK);
  k.beam([0.34, 0, 0.12], [0.5, 0, 0.05], 0.02);
  for (const s of [-1, 1]) {
    k.box(0.17, 0.2, Math.min(s * 0.145, s * 0.175), Math.max(s * 0.145, s * 0.175), 0.32, 0.37, M.LAMP, '');
    if (fine) k.box(0.164, 0.206, Math.min(s * 0.139, s * 0.181), Math.max(s * 0.139, s * 0.181), 0.37, 0.38, M.IRON, '').beam([0.185, s * 0.16, 0.24], [0.185, s * 0.16, 0.32], 0.01, M.IRON);
  }
  k.gleam(0.185, -0.18, 0.345, 0.07);
  // What people travel with, under a strap.
  k.box(-0.24, -0.1, -0.09, 0.05, 0.46, 0.53, M.BARK, 'b');
  if (fine) k.box(-0.08, 0.04, -0.06, 0.08, 0.462, 0.51, M.PLANK, 'b').beam([-0.17, -0.094, 0.45], [-0.17, -0.094, 0.532], 0.012).beam([-0.17, -0.094, 0.533], [-0.17, 0.054, 0.533], 0.012).beam([0.0, 0.09, 0.485], [-0.1, 0.1, 0.485], 0.045, M.CLOTH, 6);
  // The sign it stops at.
  k.beam([0.36, -0.33, -0.2], [0.36, -0.33, 0.42], 0.026, M.BEAM).beam([0.35, -0.33, 0.385], [0.18, -0.33, 0.385], 0.016, M.BEAM);
  k.box(0.2, 0.33, -0.338, -0.322, 0.265, 0.36, M.PLANK, '');
  if (fine) k.disc(0.265, -0.34, 0.3125, 0.022, 0.033, 10, M.GOLD).beam([0.235, -0.341, 0.3125], [0.295, -0.341, 0.3125], 0.007, M.GOLD).beam([0.265, -0.341, 0.2825], [0.265, -0.341, 0.3425], 0.007, M.GOLD);
  k.foot = [0.36, 0.21];
  return k;
}
/** With an awning, a counter and a board that hangs out. */
function shop(fine: boolean, seed: number, k = timberHouse(fine, seed, true)): Kit {
  if (!fine) return k;
  k.put(0.2, -0.33, 0, 0, () => {
    for (let i = 0; i < 6; i++) k.quad([-0.15 + i * 0.05, -0.16, 0.15], [-0.1 + i * 0.05, -0.16, 0.15], [-0.1 + i * 0.05, 0, 0.215], [-0.15 + i * 0.05, 0, 0.215], i % 2 ? M.PALE : M.CLOTH);
    for (const x of [-0.145, 0.145]) k.beam([x, -0.155, -0.1], [x, -0.155, 0.152], 0.013);
    k.box(-0.14, 0.14, -0.13, -0.04, -0.05, 0.068, M.PLANK, 'b');
    k.lump([-0.08, -0.085, 0.075], [0.032, 0.026, 0.022], 0, 0.2, 3, M.BLOOM).lump([0.0, -0.085, 0.075], [0.03, 0.026, 0.02], 0, 0.2, 4, M.LEAF).box(0.05, 0.11, -0.11, -0.055, 0.068, 0.095, M.PLANK, 'b');
  });
  board(k, -0.33, -0.34, 0.33);
  return k;
}
/** A sign that hangs out over the street. */
export function board(k: Kit, x: number, y: number, z: number): void {
  k.beam([x, y, z], [x, y - 0.16, z], 0.012, M.IRON).beam([x, y, z - 0.07], [x, y - 0.09, z], 0.008, M.IRON);
  k.box(x - 0.007, x + 0.007, y - 0.15, y - 0.055, z - 0.1, z - 0.018, M.DOOR, '');
  for (const s of [-1, 1]) k.quad([x + s * 0.009, y - (s > 0 ? 0.13 : 0.075), z - 0.082], [x + s * 0.009, y - (s > 0 ? 0.075 : 0.13), z - 0.082], [x + s * 0.009, y - (s > 0 ? 0.075 : 0.13), z - 0.036], [x + s * 0.009, y - (s > 0 ? 0.13 : 0.075), z - 0.036], M.GOLD);
}

/** (Hobbits' holes are in hobbits.ts.) */
const MAKE: Readonly<Record<Exclude<Home, 'smial'>, Make>> = {
  timber: (f) => timberHouse(f, 3, false),
  gabled: (f) => timberHouse(f, 6, true),
  cottage: (f) => cottage(f, 5),
  shop: (f) => shop(f, 8),
  barn: (f) => barn(f, 4),
  burrowed: (f) => cottage(f, 7, { round: true, long: 0.42, steep: 0.6, wall: 0.225 }),
  elven: (f) => elven(f, 1),
  pavilion: (f) => pavilion(f),
  flet: (f) => flet(f, 21),
  dwarven: (f) => dwarven(f),
  thatched: (f) => cottage(f, 12, { long: 0.41, steep: 0.86, wall: 0.21, horns: true, wood: true }),
  hut: (f) => hut(f, 3),
  tent: (f) => tent(f, 2),
  tower: (f) => tower(f, 1),
  ruin: (f) => ruin(f, 17),
  barrow: (f) => mound(f, 5, true),
  dugout: (f) => mound(f, 9, false),
  hovel: (f) => hovel(f, 6),
  mill: (f) => mill(f),
  wagon: (f) => wagon(f),
  coach: (f) => coach(f),
  fallen: (f) => fallen(f, 11, false),
  hive: (f) => hive(f, 0),
};
/** The second shape of some, so that a street is not one house many times. */
const OTHER: Partial<Record<Home, readonly Make[]>> = {
  timber: [(f) => angled(f, 10), (f) => hipped(f, 3), (f) => twin(f, 5), (f) => timberHouse(f, 10, false), (f) => angled(f, 7)],
  gabled: [(f) => twin(f, 4), (f) => angled(f, 13), (f) => timberHouse(f, 9, true), (f) => hipped(f, 8)],
  shop: [(f) => shop(f, 6, twin(f, 6)), (f) => shop(f, 11, hipped(f, 11))],
  cottage: [(f) => cottage(f, 8, { shed: true, steep: 0.66 }), (f) => cottage(f, 6, { steep: 0.78, wall: 0.22, long: 0.36 })],
  thatched: [(f) => cottage(f, 15, { steep: 0.8, wall: 0.2, horns: true, wood: true, shed: true })],
  hut: [(f) => hut(f, 4)],
  tower: [(f) => tower(f, 2)],
  ruin: [(f) => ruin(f, 29)],
  fallen: [(f) => fallen(f, 23, true)],
  hive: [(f) => hive(f, 1), (f) => hive(f, 2)],
  elven: [(f) => elvenRound(f), (f) => elvenHall(f)],
};
/** How far out from its room's middle a house's roof reaches: a strip of its own ground with the eaves' shade lies between it and the border's line. */
export const FILLS = 0.445;
/** What stands on its own in its room, as it was made: round, or no house. */
const OWN: ReadonlySet<string> = new Set(['elven1', 'pavilion0', 'flet0', 'tower0', 'tower1', 'mill0', 'hive0', 'hive1', 'hive2', 'wagon0', 'coach0', 'hut0', 'fallen0', 'fallen1', 'ruin0', 'ruin1', 'tent0', 'barrow0', 'dugout0', 'hovel0']);
const FITS = new Map<string, (p: V) => V>();
/** Stretched each way so that its eaves come as far as FILLS; what stands on its own only as large as fits. */
function fitted(k: Kit, key: string): Kit {
  let fit = FITS.get(key);
  if (!fit) {
    const [x0, x1, y0, y1] = k.reach(0.12, M.STONE);
    if (OWN.has(key)) { const s = Math.min(1.12, FILLS / Math.max(-x0, x1, -y0, y1)); fit = (p) => [p[0] * s, p[1] * s, p[2]]; }
    else {
      const [sx, sy] = [(2 * FILLS) / (x1 - x0), (2 * FILLS) / (y1 - y0)];
      fit = (p) => [(p[0] - x0) * sx - FILLS, (p[1] - y0) * sy - FILLS, p[2]];
    }
    FITS.set(key, fit);
  }
  return k.warp(fit);
}
/** So many shapes there are of a house. */
export const shapesOf = (h: Home): number => 1 + (OTHER[h]?.length ?? 0);
/** Near and far; which of its shapes. */
export const homeModel = (h: Home, fine: boolean, other = 0): Model | null => {
  const make = other ? OTHER[h]?.[other - 1] : h === 'smial' ? undefined : MAKE[h];
  if (!make) return null;
  const key = `${h}${other}`;
  // (Near and far it is as large.)
  if (!fine && !FITS.has(key)) fitted(make(true), key);
  const k = fitted(make(fine), key);
  if (!OWN.has(key)) k.foot = [0.42, 0.42];
  return k.done(!fine);
};
