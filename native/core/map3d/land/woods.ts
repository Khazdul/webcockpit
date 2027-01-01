// The trees that belong to one land: Mirkwood's black ones and its dead, the
// giants of Fangorn, the willows of the Withywindle, the mallorns; and what lies
// and grows under them. As triangles like shapes.ts, in the same three shapes, and
// as they are quite near (dusk/trees.ts). Pure.

import { Tree } from './dusk/trees';
import type { Wood } from './grow';
import { type Trio, trio } from './rank';
import { P, Shape, type V, ball } from './shapes';

/** A bent limb of three sides, plain. */
const limb = (s: Shape, a: V, b: V, r0: number, r1: number): Shape => {
  const at = (p: V, r: number, i: number): V => [p[0] + Math.cos(i * 2.094) * r, p[1] + Math.sin(i * 2.094) * r, p[2]];
  for (let i = 0; i < 3; i++) s.quad(at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i), P.BARK);
  return s;
};
/** The limbs of a dead tree: from, to, how thick. */
const DEAD: readonly (readonly [V, V, number])[] = [
  [[0, 0, -0.1], [0.05, 0.02, 0.45], 0.062], [[0.05, 0.02, 0.45], [-0.02, 0.05, 0.98], 0.038], [[0.05, 0.02, 0.42], [0.25, 0.1, 0.74], 0.028], [[0.03, 0.03, 0.55], [-0.21, -0.03, 0.8], 0.024],
  [[0.02, 0.02, 0.3], [-0.14, -0.16, 0.5], 0.022], [[0.02, 0.04, 0.68], [0.1, 0.2, 0.9], 0.016],
];
const TWIGS: readonly (readonly [V, V, number])[] = [
  [[0.17, 0.07, 0.62], [0.33, -0.02, 0.72], 0.012], [[0.25, 0.1, 0.74], [0.27, 0.19, 0.92], 0.01], [[-0.12, 0, 0.7], [-0.14, 0.13, 0.86], 0.01], [[-0.21, -0.03, 0.8], [-0.33, -0.09, 0.84], 0.01],
  [[-0.08, -0.09, 0.42], [-0.22, -0.1, 0.46], 0.01], [[-0.02, 0.05, 0.9], [-0.1, 0.01, 1.08], 0.01], [[0.04, 0.02, 0.36], [0.15, -0.12, 0.47], 0.013],
];

export function woodShapes(): Record<Wood, Trio<Float32Array>> {
  // Tall, bent and ragged: clumps of black leaves one above the other, more of them on one side.
  const murk = new Shape().stem(0.055, 0.03, 0.6, P.BARK, 0.05, 0.02)
    .lump([0.06, 0.02, 0.84], [0.25, 0.24, 0.24], 0, 0.14, 61, P.LEAF).lump([0.21, -0.07, 0.6], [0.25, 0.23, 0.15], 0, 0.14, 63, P.LEAF).lump([-0.13, 0.13, 0.66], [0.26, 0.25, 0.16], 0, 0.14, 65, P.LEAF).lump([0.02, -0.19, 0.45], [0.19, 0.2, 0.11], 0, 0.14, 67, P.LEAF).data;
  const murk2 = new Shape().lump([0.03, 0.01, 0.7], [0.36, 0.35, 0.36], 0, 0.17, 61, P.LEAF).data;
  const elder = new Shape().stem(0.17, 0.075, 0.4, P.BARK, 0.02, 0, 6)
    .lump([0.12, 0.17, 0.72], [0.25, 0.23, 0.2], 0, 0.16, 71, P.LEAF).lump([0.1, -0.12, 0.74], [0.24, 0.22, 0.2], 0, 0.16, 72, P.LEAF).lump([-0.12, 0.02, 0.76], [0.24, 0.24, 0.2], 0, 0.16, 74, P.LEAF).lump([0.36, -0.1, 0.52], [0.26, 0.26, 0.16], 0, 0.16, 73, P.LEAF).lump([-0.32, 0.18, 0.55], [0.28, 0.26, 0.17], 0, 0.16, 75, P.LEAF).lump([-0.12, -0.34, 0.5], [0.25, 0.24, 0.15], 0, 0.16, 77, P.LEAF).data;
  const elder2 = new Shape().lump([0, 0, 0.58], [0.53, 0.5, 0.38], 0, 0.2, 71, P.LEAF).data;
  const willow = new Shape().stem(0.09, 0.06, 0.4, P.BARK, 0.05, 0).skirt(0.06, 0.92, 0.5, 9, 81, P.LEAF).lump([0, 0, 0.6], [0.36, 0.35, 0.26], 1, 0.12, 83, P.LEAF).data;
  const willow2 = new Shape().lump([0, 0, 0.45], [0.46, 0.45, 0.44], 0, 0.12, 83, P.LEAF).data;
  const mallorn = new Shape().stem(0.055, 0.032, 0.75, P.BARK, 0, 0, 6)
    .lump([0.08, 0.06, 0.92], [0.21, 0.2, 0.22], 0, 0.13, 91, P.LEAF).lump([-0.1, 0.05, 0.98], [0.2, 0.2, 0.2], 0, 0.13, 92, P.LEAF).lump([0.01, -0.11, 0.86], [0.21, 0.2, 0.2], 0, 0.13, 94, P.LEAF).lump([0.14, 0.08, 0.66], [0.25, 0.24, 0.14], 0, 0.12, 93, P.LEAF).lump([-0.15, -0.08, 0.6], [0.25, 0.25, 0.14], 0, 0.12, 95, P.LEAF).data;
  const mallorn2 = new Shape().stem(0.05, 0.04, 0.5, P.BARK, 0, 0, 3).lump([0, 0, 0.8], [0.34, 0.33, 0.38], 0, 0.13, 91, P.LEAF).data;
  const snag = new Shape();
  for (const [a, b, r] of DEAD) limb(snag, a, b, r, r * 0.45);
  const snag2 = new Shape();
  for (const [a, b, r] of DEAD.slice(0, 4)) limb(snag2, a, b, r * 1.25, r * 0.6);
  // (Along x, as long as from -0.5 to 0.5: its roots torn up at one end, a stump of a limb.)
  const log = new Shape();
  for (let i = 0; i < 6; i++) {
    const at = (x: number, r: number, k: number): V => [x, Math.cos(k * 1.047) * r, 0.055 + Math.sin(k * 1.047) * r];
    log.quad(at(-0.42, 0.085, i), at(-0.42, 0.085, i + 1), at(0.5, 0.05, i + 1), at(0.5, 0.05, i), P.BARK).flat(at(0.5, 0.05, i), at(0.5, 0.05, i + 1), [0.5, 0, 0.055], P.WOOD);
    log.flat(at(-0.42, 0.085, i), [-0.52, Math.cos(i * 1.047 + 0.5) * (0.17 + 0.05 * (i % 2)), 0.08 + Math.sin(i * 1.047 + 0.5) * 0.17], at(-0.42, 0.085, i + 1), P.BARK);
  }
  limb(log, [0.1, 0.02, 0.09], [0.24, 0.1, 0.24], 0.025, 0.012);
  const fern = new Shape();
  for (let i = 0; i < 7; i++) {
    const [t, w] = [i * 0.9 + 0.2 * (i % 2), 0.22];
    const [a, b]: V[] = [[Math.cos(t - w) * 0.42, Math.sin(t - w) * 0.42, 0.34], [Math.cos(t + w) * 0.42, Math.sin(t + w) * 0.42, 0.34]] as const;
    fern.tri([0, 0, 0], a!, b!, [0, 0, 1], [0, 0, 1], [0, 0, 1], P.LEAF).tri(a!, [Math.cos(t) * 0.85, Math.sin(t) * 0.85, 0.2], b!, [0, 0, 1], [0, 0, 1], [0, 0, 1], P.LEAF);
  }
  return {
    murk: trio(murk, murk2, ball(0.38, 0.2, 1.02)), elder: trio(elder, elder2, ball(0.56, 0.26, 0.98)), willow: trio(willow, willow2, ball(0.48, 0.05, 0.92)),
    mallorn: trio(mallorn, mallorn2, ball(0.36, 0.42, 1.2)), snag: trio(snag.data, snag2.data, limb(limb(new Shape(), [0, 0, 0], [0, 0.03, 0.95], 0.08, 0.02), [0, 0, 0.4], [0.2, 0.1, 0.8], 0.04, 0.02).data),
    log: trio(log.data), fern: trio(fern.data),
    // (Threads: they are seen only with the leaves.)
    web: trio(new Shape().flat([0, 0, 0], [0, 0, 0], [0, 0, 0], P.WOOD).data),
    bower: trio(new Shape().flat([0, 0, 0], [0, 0, 0], [0, 0, 0], P.WOOD).data),
  };
}

/** The same with every tuft of leaves. */
export function nearWoods(fine = 0, share = 1): Partial<Record<Wood, Float32Array>> {
  const murk = new Tree(61, fine, share).limb([0, 0, -0.1], [0.05, 0.02, 0.36], 0.06, 0.042, 6).limb([0.05, 0.02, 0.36], [0.02, 0.05, 0.92], 0.042, 0.012, 5).limb([0.045, 0.02, 0.4], [0.24, -0.07, 0.62], 0.022, 0.008, 4)
    .limb([0.04, 0.03, 0.48], [-0.17, 0.13, 0.68], 0.022, 0.008, 4).limb([0.03, 0, 0.3], [0.04, -0.2, 0.44], 0.018, 0.007, 4).limb([0.03, 0.01, 0.22], [-0.16, -0.06, 0.3], 0.012, 0.003, 3).limb([0.05, 0.02, 0.28], [0.17, 0.1, 0.33], 0.01, 0.003, 3)
    .heart([0.05, 0.03, 0.86], [0.11, 0.11, 0.17], 5).heart([0.17, -0.05, 0.63], [0.11, 0.1, 0.06], 5).heart([-0.11, 0.1, 0.69], [0.11, 0.11, 0.07], 5)
    .tufts([0.05, 0.03, 0.88], [0.17, 0.16, 0.24], 30, 0.19, -0.8).tufts([0.2, -0.06, 0.62], [0.19, 0.17, 0.09], 17, 0.18, -0.5).tufts([-0.13, 0.11, 0.69], [0.18, 0.18, 0.1], 17, 0.18, -0.5).tufts([0.04, -0.17, 0.45], [0.13, 0.13, 0.06], 9, 0.15, -0.5).data;
  const elder = new Tree(71, fine, share).limb([0, 0, -0.1], [0.02, 0, 0.34], 0.17, 0.1, 8);
  for (let i = 0; i < 6; i++) elder.limb([Math.cos(i * 1.05) * 0.1, Math.sin(i * 1.05) * 0.1, 0.12], [Math.cos(i * 1.05 + 0.2) * (0.24 + 0.05 * (i % 2)), Math.sin(i * 1.05 + 0.2) * 0.26, -0.05], 0.05, 0.02, 4);
  elder.limb([0.02, 0, 0.3], [0.36, -0.1, 0.52], 0.07, 0.025, 5).limb([0, 0, 0.3], [-0.32, 0.18, 0.55], 0.07, 0.025, 5).limb([0, 0, 0.3], [-0.11, -0.33, 0.5], 0.06, 0.022, 5).limb([0.02, 0.02, 0.32], [0.07, 0.07, 0.75], 0.075, 0.03, 5)
    .heart([0.05, 0.05, 0.72], [0.25, 0.24, 0.14], 7).heart([0.37, -0.1, 0.54], [0.15, 0.15, 0.07], 5).heart([-0.33, 0.18, 0.57], [0.16, 0.15, 0.07], 5).heart([-0.12, -0.35, 0.52], [0.15, 0.14, 0.07], 5)
    .tufts([0.05, 0.05, 0.73], [0.33, 0.31, 0.21], 46, 0.24, -0.4).tufts([0.38, -0.11, 0.55], [0.23, 0.23, 0.11], 20, 0.2, -0.4).tufts([-0.34, 0.19, 0.58], [0.24, 0.23, 0.12], 20, 0.2, -0.4).tufts([-0.12, -0.36, 0.53], [0.23, 0.22, 0.11], 20, 0.2, -0.4);
  // (Beards of lichen under the boughs.)
  for (const [x, y] of [[0.44, -0.02], [0.3, -0.24], [-0.4, 0.06], [-0.2, 0.32], [0, -0.44], [-0.26, -0.26], [0.2, 0.28], [0.1, -0.2]] as const) elder.hang([x, y, 0.5], 0.1, 0.24);
  const willow = new Tree(81, fine, share).limb([0, 0, -0.1], [0.06, 0.01, 0.34], 0.1, 0.07, 7).limb([0.05, 0, 0.3], [0.2, 0.12, 0.62], 0.045, 0.014, 4).limb([0.05, 0, 0.3], [-0.17, -0.1, 0.62], 0.045, 0.014, 4).limb([0.05, 0, 0.32], [0.08, -0.17, 0.66], 0.035, 0.012, 4)
    .heart([0, 0, 0.62], [0.27, 0.26, 0.15], 7).tufts([0, 0, 0.68], [0.4, 0.39, 0.22], 52, 0.24, -0.3);
  for (let i = 0; i < 38; i++) {
    const [t, r] = [i * 2.39996, 0.29 + 0.19 * ((i * 0.618) % 1)];
    willow.hang([Math.cos(t) * r, Math.sin(t) * r, 0.84 - r * 0.42], 0.17, 0.42 + 0.26 * ((i * 0.37) % 1));
  }
  const mallorn = new Tree(91, fine, share).limb([0, 0, -0.1], [0, 0, 0.5], 0.062, 0.042, 8).limb([0, 0, 0.5], [0, 0, 1.0], 0.042, 0.012, 6).limb([0, 0, 0.45], [0.2, 0.11, 0.66], 0.024, 0.008, 4).limb([0, 0, 0.42], [-0.2, -0.1, 0.6], 0.024, 0.008, 4).limb([0, 0, 0.5], [-0.08, 0.18, 0.72], 0.02, 0.008, 4)
    .heart([0, 0, 0.94], [0.19, 0.18, 0.18]).heart([0.15, 0.08, 0.68], [0.14, 0.13, 0.07], 5).heart([-0.16, -0.08, 0.62], [0.14, 0.14, 0.07], 5)
    .tufts([0, 0, 0.95], [0.25, 0.24, 0.25], 44, 0.2, -0.7).tufts([0.17, 0.09, 0.68], [0.22, 0.21, 0.11], 20, 0.18, -0.4).tufts([-0.18, -0.09, 0.62], [0.22, 0.22, 0.11], 20, 0.18, -0.4).tufts([-0.07, 0.19, 0.73], [0.17, 0.16, 0.1], 12, 0.17, -0.4).data;
  const snag = new Tree(101);
  for (const [a, b, r] of DEAD) snag.limb(a, b, r, r * 0.45, 5);
  for (const [a, b, r] of TWIGS) snag.limb(a, b, r, r * 0.3, 3);
  const fern = new Tree(111, fine, share).boughs(0.02, 0.85, 7, -0.62, 0).boughs(0.02, 0.6, 5, -1.3, 0.5).data;
  // A wheel between two trunks, and sheets that hang where it was torn.
  const web = new Tree(121).web([0, 0, 0.62], [0.25, 1, 0.12], 0.95).web([0.32, 0.2, 0.42], [1, -0.35, 0.5], 0.6).web([-0.3, 0.15, 0.36], [-0.5, 0.6, 0.9], 0.62).data;
  // (Round the crown of the tree in ../land/stairs.ts.)
  const bower = new Tree(131, fine, share).tufts([0, 0.02, 0.87], [0.205, 0.195, 0.185], 60, 0.15, -0.8).tufts([0.1, 0.08, 0.76], [0.1, 0.1, 0.08], 16, 0.11, -0.5).tufts([-0.08, -0.05, 0.77], [0.1, 0.1, 0.07], 14, 0.11, -0.5).data;
  return { bower, web, murk, elder: elder.data, willow: willow.data, mallorn, snag: snag.data, fern };
}
