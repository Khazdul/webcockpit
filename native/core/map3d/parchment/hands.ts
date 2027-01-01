// Each land its own hand on the parchment: what its folk have built and how
// its trees grow (../atlas-lands.ts), as the pen of pen.ts draws them. Which
// drawing a room gets, and the drawings. Pure.

import { type World } from '../world';
import { isCoach } from '../land/dusk/folk';
import { folkOf, landAt, landOf, type Land } from '../atlas';
import { BODY, INK, RED, WASH, type Drawn, type P, type Pen, house, tower } from './pen';

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const PI = Math.PI;
const arc = (x: number, y: number, a: number, b: number, from: number, to: number, n = 14): P[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = mix(from, to, i / n);
  return [x + a * Math.cos(t), y + b * Math.sin(t)] as const;
});

/** Bushes side by side, with their feet at y. */
const bushes = (p: Pen, r: () => number, at: readonly number[], y: number, h: number): void => {
  for (const x of at) {
    const a = 0.075;
    const all = arc(x, y + h * 0.5, a, h * 0.52, -0.42 * PI, 1.42 * PI, 18).map(([u, v], i): P => [u + (i % 2 ? 0.008 : -0.004), v]);
    p.fill(all, BODY);
    p.fill(arc(x + a * 0.3, y + h * 0.45, a * 0.65, h * 0.42, -0.5 * PI, 0.5 * PI), WASH, 0.85);
    p.line(all, 0.015, { ends: 0.6 });
    for (let k = 0; k < 5; k++) {
      const [u, v] = [x + a * (0.7 * r() - 0.2), y + h * (0.2 + 0.6 * r())];
      p.line(arc(u, v, 0.02, 0.02, 0, PI, 5), 0.009, { ends: 0.4, ink: 0.8 });
    }
  }
};

/** What stands in a room with a roof. */
export function houseOf(o: World, r: number, dice: number): Drawn {
  const land = landOf(o.atlas, r);
  const folk = folkOf(o.atlas, r);
  const name = o.map.names[r]!;
  if (isCoach(name)) return 'coach';
  if (/\bruin|crumbl|collapsed|\bbroken (wall|tower|hall)/i.test(name) || dice < (land.ruin - 0.35) * 1.3) return 'ruin';
  switch (folk) {
    case 'hobbits': return land.walls === 'turf' ? (dice < 0.85 ? 'hole' : 'house') : dice > 0.7 ? 'hole' : 'house';
    case 'elves': return 'hall';
    case 'galadhrim': return 'flet';
    case 'dwarves': return 'hold';
    case 'northmen': return 'logs';
    case 'dunlendings': return 'hut';
    case 'orcs': case 'trolls': return 'den';
    case 'dunedain': case 'darkmen': return land.walls === 'ashlar' ? 'keep' : 'house';
    default: return land.walls === 'logs' ? 'logs' : 'house';
  }
}

const WOODS: Partial<Record<Land['woods'], readonly [Drawn, number]>> = { golden: ['mallorn', 0.88], old: ['gnarl', 0.6], dark: ['gnarl', 0.4], birch: ['birch', 0.7] };
/** A tree of the land at that cell. `firs`: how many of a mixed wood are firs there; the dice are 0..1. */
export function treeOf(o: World, cell: number, firs: number, dice: number, second: number): Drawn {
  const { woods } = landAt(o.atlas, cell);
  const own = WOODS[woods];
  if (own && dice < own[1]) return own[0];
  const share = woods === 'needles' ? 0.92 : woods === 'dark' ? 0.85 : woods === 'broadleaf' || woods === 'beech' || woods === 'golden' || woods === 'holly' ? 0.05 : firs;
  return second < share ? 'fir' : 'tree';
}
/** A hill where the old kings lie. */
export const hillOf = (o: World, cell: number, dice: number): Drawn => (dice < 0.5 && landAt(o.atlas, cell).id === 'barrow-downs' ? 'barrow' : 'hill');

/** Strokes of grass on what is round. */
function tufts(p: Pen, top: readonly P[], from: number, to: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [x, y] = top[Math.round(mix(from, to, (i + 0.2 + 0.6 * p.r()) / n) * (top.length - 1))]!;
    const d = 0.04 + 0.1 * p.r();
    p.line([[x + (0.5 - x) * d - 0.02, y - d], [x + (0.5 - x) * d, y - d + 0.045]], 0.01, { ends: 0.2, ink: 0.8 });
  }
}

export const HANDS: Partial<Record<Drawn, (p: Pen, i: number, r: () => number) => void>> = {
  hole: (p, i, r) => {
    const h = [0.56, 0.5, 0.6][i]!;
    const top = arc(0.5, 0.04, 0.46, h, PI, 0, 20).map(([x, y], k): P => [x, y + 0.012 * Math.sin(k * 1.9 + i)]);
    const cx = [0.64, 0.3, 0.52][i]!;
    const chimney: P[] = [[cx, h - 0.1], [cx, h + 0.17], [cx + 0.075, h + 0.17], [cx + 0.075, h - 0.1]];
    p.fill(chimney, BODY);
    p.line(chimney, 0.015, { ends: 0.8 });
    p.fill(top, BODY);
    p.fill([...top.slice(13), [0.72, 0.04]], WASH, 0.6);
    p.line(top, 0.02, { ends: 0.4 });
    tufts(p, top, 0.12, 0.88, 9);
    // The round door in its ring, and a round window on each side.
    const d = [0.44, 0.56, 0.4][i]!;
    p.fill(arc(d, 0.2, 0.165, 0.165, 0, 2 * PI, 24), BODY);
    p.fill(arc(d, 0.2, 0.125, 0.125, 0, 2 * PI, 24), i === 2 ? INK : RED, i === 2 ? 0.72 : 0.95);
    p.line(arc(d, 0.2, 0.16, 0.16, 0, 2 * PI, 24), 0.016, { ends: 1 });
    p.line(arc(d, 0.2, 0.122, 0.122, 0, 2 * PI, 24), 0.013, { ends: 1 });
    p.fill(arc(d + 0.05, 0.2, 0.016, 0.016, 0, 2 * PI, 8), BODY);
    for (const x of [d - 0.27, d + 0.27]) {
      if (x < 0.14 || x > 0.86) continue;
      p.fill(arc(x, 0.21, 0.058, 0.058, 0, 2 * PI, 16), INK, 0.75);
      p.line([[x - 0.05, 0.21], [x + 0.05, 0.21]], 0.012, { part: BODY });
    }
    for (let k = 0; k < 8; k++) p.line([[0.1 + 0.105 * k, 0.03], [0.1 + 0.105 * k + (r() - 0.5) * 0.03, 0.07 + 0.03 * r()]], 0.012, { ends: 0.3 });
  },
  hall: (p, i) => {
    // Slender pillars, pointed arches, a roof that sweeps up to its ridge.
    const [x0, x1, eave] = [0.12, 0.88, 0.4];
    const top = [0.86, 0.94][i]!;
    const roof = (side: number): P[] => Array.from({ length: 9 }, (_, k): P => {
      const t = k / 8;
      return [mix(side < 0 ? x0 - 0.07 : x1 + 0.07, 0.5, t), eave + 0.04 + (top - eave - 0.1) * t ** 2.1 + 0.05 * (1 - t) ** 3];
    });
    const [l, q] = [roof(-1), roof(1)];
    p.fill([[x0, 0.04], [x0, eave + 0.04], [x1, eave + 0.04], [x1, 0.04]], BODY);
    p.fill([...l, ...[...q].reverse()], BODY);
    p.fill([[0.5, top - 0.06], [0.53, eave + 0.05], ...q], WASH, 0.75);
    for (const x of [x0, x1]) p.line([[x, 0.04], [x, eave + 0.03]], 0.015, { ends: 0.9 });
    const n = 4;
    for (let k = 0; k < n; k++) {
      const [a, b] = [mix(x0, x1, k / n), mix(x0, x1, (k + 1) / n)];
      const m = (a + b) / 2;
      const arch: P[] = [[a + 0.03, 0.05], [a + 0.03, 0.22], [mix(a, m, 0.55), 0.31], [m, 0.37], [mix(b, m, 0.55), 0.31], [b - 0.03, 0.22], [b - 0.03, 0.05]];
      p.fill(arch, k === 1 + i ? INK : WASH, k === 1 + i ? 0.8 : 0.9);
      p.line(arch, 0.011, { ends: 0.8 });
    }
    for (let k = 1; k < 7; k++) {
      const a = q[k]!;
      p.line([[a[0] - 0.01, a[1] - 0.015], [mix(a[0], 0.52, 0.5), a[1] - 0.03]], 0.0085, { ends: 0.2, ink: 0.8 });
    }
    p.line(l, 0.016, { ends: 0.6 });
    p.line(q, 0.022, { ends: 0.6 });
    p.line([[0.5, top - 0.07], [0.5, top + 0.03]], 0.014, { ends: 0.4 });
    p.line([[x0 - 0.05, eave + 0.05], [x1 + 0.05, eave + 0.05]], 0.014);
    p.line([[x0 - 0.05, 0.04], [x1 + 0.05, 0.04]], 0.018, { ends: 0.6 });
  },
  ruin: (p, i, r) => {
    if (i === 1) {
      // What is left of a tower.
      const wall: P[] = [[0.3, 0.04], [0.32, 0.66], [0.39, 0.82], [0.45, 0.7], [0.52, 0.74], [0.58, 0.5], [0.66, 0.46], [0.7, 0.04]];
      p.fill(wall, BODY);
      p.fill([[0.52, 0.04], [0.52, 0.72], [0.58, 0.5], [0.66, 0.46], [0.7, 0.04]], WASH, 0.85);
      p.line(wall, 0.018, { ends: 0.7 });
      p.fill([[0.4, 0.4], [0.4, 0.54], [0.47, 0.54], [0.47, 0.4]], INK, 0.85);
      for (let k = 0; k < 7; k++) p.line([[0.35 + 0.2 * r(), 0.1 + 0.075 * k], [0.45 + 0.2 * r(), 0.1 + 0.075 * k]], 0.009, { ends: 0.2, ink: 0.75 });
    } else {
      const wall: P[] = i === 0
        ? [[0.1, 0.05], [0.1, 0.5], [0.17, 0.62], [0.25, 0.46], [0.36, 0.42], [0.42, 0.2], [0.55, 0.16], [0.6, 0.34], [0.72, 0.42], [0.8, 0.6], [0.9, 0.52], [0.9, 0.05]]
        : [[0.08, 0.05], [0.09, 0.32], [0.2, 0.36], [0.28, 0.68], [0.5, 0.86], [0.6, 0.62], [0.68, 0.6], [0.72, 0.28], [0.9, 0.2], [0.9, 0.05]];
      p.fill(wall, BODY);
      p.fill(i === 0 ? [[0.6, 0.05], [0.6, 0.34], [0.72, 0.42], [0.8, 0.6], [0.9, 0.52], [0.9, 0.05]] : [[0.52, 0.05], [0.52, 0.84], [0.6, 0.62], [0.68, 0.6], [0.72, 0.28], [0.9, 0.2], [0.9, 0.05]], WASH, 0.7);
      p.line(wall, 0.019, { ends: 0.7 });
      const [a, b] = i === 0 ? [0.7, 0.12] : [0.38, 0.3];
      const hole: P[] = [[a, b], [a, b + 0.14], [a + 0.05, b + 0.21], [a + 0.1, b + 0.14], [a + 0.1, b]];
      p.fill(hole, INK, 0.8);
      for (let k = 0; k < 9; k++) {
        const x = 0.14 + 0.66 * r();
        const y = 0.09 + 0.2 * r();
        p.line([[x, y], [x + 0.07 + 0.04 * r(), y]], 0.009, { ends: 0.2, ink: 0.7 });
      }
    }
    for (let k = 0; k < 5; k++) {
      const [x, s] = [0.12 + 0.17 * k + 0.06 * r(), 0.025 + 0.03 * r()];
      const stone: P[] = [[x - s, 0.03], [x - s * 0.7, 0.03 + s * 1.3], [x + s * 0.6, 0.03 + s * 1.5], [x + s, 0.03]];
      p.fill(stone, BODY);
      p.line([...stone, stone[0]!], 0.012, { ends: 0.8 });
    }
  },
  coach: (p) => {
    // From the side: its body between the wheels, the driver's seat in front.
    const body: P[] = [[0.16, 0.3], [0.12, 0.46], [0.12, 0.74], [0.68, 0.74], [0.68, 0.46], [0.63, 0.3]];
    p.fill(body, BODY);
    p.fill([[0.12, 0.46], [0.16, 0.3], [0.63, 0.3], [0.68, 0.46]], WASH, 0.8);
    p.line(body, 0.018, { ends: 0.8 });
    const roof: P[] = [[0.08, 0.74], [0.2, 0.8], [0.4, 0.82], [0.6, 0.8], [0.73, 0.74]];
    p.fill([...roof, [0.08, 0.74]], BODY);
    p.line(roof, 0.022, { ends: 0.7 });
    p.line([[0.08, 0.74], [0.73, 0.74]], 0.02, { ends: 0.8 });
    for (const x of [0.17, 0.5]) p.fill([[x, 0.52], [x, 0.67], [x + 0.13, 0.67], [x + 0.13, 0.52]], INK, 0.9);
    p.line([[0.33, 0.31], [0.33, 0.7], [0.47, 0.7], [0.47, 0.31]], 0.014, { ends: 0.8 });
    p.line([[0.68, 0.4], [0.86, 0.4], [0.93, 0.5]], 0.022, { ends: 0.6 });
    p.line([[0.84, 0.4], [0.84, 0.52], [0.72, 0.52]], 0.018, { ends: 0.7 });
    for (const [x, q] of [[0.25, 0.2], [0.74, 0.16]] as const) {
      const rim = arc(x, q + 0.03, q, q, 0, 2 * PI, 20);
      p.fill(rim, BODY);
      p.line(rim, 0.024, { ends: 1 });
      for (let k = 0; k < 3; k++) { const a = (k * PI) / 3 + 0.3; p.line([[x + q * Math.cos(a), q + 0.03 + q * Math.sin(a)], [x - q * Math.cos(a), q + 0.03 - q * Math.sin(a)]], 0.011, { ends: 1 }); }
    }
  },
  hut: (p, i, r) => {
    // Wattle walls under a cap of thatch.
    const wall: P[] = [[0.2, 0.04], [0.18, 0.32], [0.82, 0.32], [0.8, 0.04]];
    p.fill(wall, BODY);
    p.fill([[0.56, 0.04], [0.56, 0.32], [0.82, 0.32], [0.8, 0.04]], WASH, 0.7);
    p.line(wall, 0.017, { ends: 0.7 });
    for (let k = 0; k < 5; k++) p.line([[0.58 + 0.045 * k, 0.07], [0.59 + 0.045 * k, 0.27]], 0.009, { ends: 0.2, ink: 0.8 });
    const top = 0.78 + 0.08 * i;
    const cap: P[] = [[0.07, 0.29], [0.24, 0.5], [0.42, top - 0.03], [0.5, top], [0.58, top - 0.03], [0.77, 0.5], [0.93, 0.29], [0.72, 0.33], [0.5, 0.3], [0.28, 0.33]];
    p.fill(cap, BODY);
    p.fill([[0.5, top], [0.58, top - 0.03], [0.77, 0.5], [0.93, 0.29], [0.72, 0.33], [0.54, 0.3]], WASH, 0.8);
    for (let k = 0; k < 13; k++) {
      const u = -0.36 + 0.06 * k;
      const s = 0.25 + 0.3 * r();
      p.line([[0.5 + u * s, mix(top, 0.36, s)], [0.5 + u * (s + 0.4), mix(top, 0.36, s + 0.4)]], 0.01, { ends: 0.2, ink: 0.8 });
    }
    p.line([...cap, cap[0]!], 0.019, { ends: 0.8 });
    p.fill([[0.33, 0.04], [0.34, 0.24], [0.48, 0.24], [0.48, 0.04]], INK, 0.85);
    if (i) for (const s of [-1, 1]) p.line([[0.5, top - 0.02], [0.5 + s * 0.06, top + 0.08]], 0.016);
  },
  logs: (p, i, r) => {
    // A long hall of logs, its gable beams crossed.
    const [w, h] = [0.8, [0.58, 0.66][i]!];
    house(p, 0.1, 0.05, w, h, { gable: 0.36, chimney: i === 1 });
    for (let k = 1; k < 4; k++) p.line([[0.4, 0.05 + 0.062 * k], [0.88, 0.075 + 0.058 * k]], 0.009, { ends: 0.4, ink: 0.75 });
    const [x, y] = [0.1 + w * 0.18, 0.05 + h];
    for (const s of [-1, 1]) p.line([[x - s * 0.05, y - 0.07], [x + s * 0.055, y + 0.085 + 0.01 * r()]], 0.021, { ends: 0.7 });
  },
  hold: (p, i, r) => {
    // A door hewn in the rock.
    const rock: P[] = [[0.05, 0.04], [0.1, 0.36], [0.2, 0.52], [0.27, 0.74], [0.42, 0.82], [0.52, 0.94], [0.66, 0.78], [0.76, 0.72], [0.84, 0.44], [0.95, 0.04]];
    p.fill(rock, BODY);
    p.fill([[0.72, 0.04], [0.68, 0.5], [0.6, 0.72], [0.52, 0.94], [0.66, 0.78], [0.76, 0.72], [0.84, 0.44], [0.95, 0.04]], WASH, 0.85);
    for (let k = 0; k < 9; k++) {
      const y = 0.12 + 0.07 * k;
      const x = mix(0.8, 0.62, k / 9) + 0.03 * r();
      p.line([[x, y + 0.06], [x + 0.045 + 0.03 * r(), y - 0.02]], 0.01, { ends: 0.2 });
    }
    p.line(rock, 0.02, { ends: 0.5 });
    const gate: P[] = [[0.24, 0.04], [0.24, 0.42], [0.34, 0.54], [0.54, 0.54], [0.64, 0.42], [0.64, 0.04]];
    p.fill(gate, BODY);
    p.line(gate, 0.02, { ends: 0.9 });
    const door: P[] = [[0.31, 0.04], [0.31, 0.38], [0.38, 0.45], [0.5, 0.45], [0.57, 0.38], [0.57, 0.04]];
    p.fill(door, i ? RED : INK, 0.85);
    p.line(door, 0.013, { ends: 0.9 });
    if (i) p.line([[0.44, 0.05], [0.44, 0.44]], 0.014);
  },
  den: (p, i, r) => {
    // Hides over crooked poles, and stakes.
    const [x, top] = [0.46 + 0.08 * i, 0.68];
    const tent: P[] = [[0.12, 0.04], [0.24, 0.3], [x - 0.05, top - 0.04], [x + 0.03, top], [0.72, 0.36], [0.88, 0.04]];
    for (const [a, b] of [[-0.09, 0.2], [0.05, 0.24], [0.14, 0.14]] as const) p.line([[x - a * 0.4, top - 0.1], [x + a, top + b]], 0.019, { ends: 0.6 });
    p.fill(tent, BODY);
    p.fill([[0.54, 0.04], [x + 0.03, top], [0.72, 0.36], [0.88, 0.04]], WASH, 0.95);
    p.line(tent, 0.021, { ends: 0.7 });
    p.fill([[0.34, 0.04], [0.43, 0.36], [0.53, 0.04]], INK, 0.9);
    for (let k = 0; k < 6; k++) p.line([[0.58 + 0.04 * k, 0.1 + 0.03 * r()], [0.55 + 0.025 * k, 0.24 + 0.06 * r()]], 0.011, { ends: 0.2 });
    for (const [a, h] of [[0.05, 0.36], [0.92, 0.42], [0.8, 0.27]] as const) p.line([[a, 0.03], [a + 0.03 * (r() - 0.5), h]], 0.026, { ends: 0.12 });
  },
  keep: (p, i) => {
    tower(p, [0.56, 0.16][i]!, 0.08, 0.26, 0.84, i === 1);
    const [a, b] = [[0.06, 0.62], [0.36, 0.94]][i]!;
    const wall: P[] = [[a!, 0.04], [a!, 0.34]];
    for (let k = 0; k < 4; k++) {
      const [u, v] = [mix(a!, b!, k / 4), mix(a!, b!, (k + 0.6) / 4)];
      wall.push([u, 0.41], [v, 0.41], [v, 0.34], [mix(a!, b!, (k + 1) / 4), 0.34]);
    }
    wall.push([b!, 0.04]);
    p.fill(wall, BODY);
    p.fill([[mix(a!, b!, 0.62), 0.04], [mix(a!, b!, 0.62), 0.34], [b!, 0.34], [b!, 0.04]], WASH, 0.7);
    p.line([...wall, wall[0]!], 0.017, { ends: 0.8 });
    const d = mix(a!, b!, 0.4);
    p.fill([[d - 0.05, 0.04], [d - 0.05, 0.17], [d, 0.23], [d + 0.05, 0.17], [d + 0.05, 0.04]], INK, 0.85);
    for (let k = 1; k < 4; k++) p.line([[mix(a!, b!, 0.66), 0.07 * k + 0.02], [mix(a!, b!, 0.94), 0.07 * k + 0.02]], 0.009, { ends: 0.2, ink: 0.75 });
  },
  mallorn: (p, i, r) => {
    // Tall and smooth, its boughs in broad layers.
    const x = 0.5;
    const bole: P[] = [[x - 0.075, 0.03], [x - 0.04, 0.1], [x - 0.034, 0.5], [x + 0.034, 0.5], [x + 0.04, 0.1], [x + 0.075, 0.03]];
    p.fill(bole, BODY);
    p.fill([[x + 0.005, 0.03], [x + 0.005, 0.5], ...bole.slice(3)], WASH, 0.9);
    p.line(bole.slice(0, 3), 0.014, { ends: 0.7 });
    p.line(bole.slice(3), 0.021, { ends: 0.7 });
    for (const [y, w, h, dx] of [[0.5, 0.66, 0.24, i ? 0.05 : -0.05], [0.65, 0.72, 0.3, i ? -0.05 : 0.05], [0.8, 0.52, 0.3, i ? 0.03 : -0.02]] as const) {
      const lobes = 8;
      const crown: P[] = [];
      for (let k = 0; k < lobes; k++) for (let j = 0; j < 5; j++) {
        const a = ((k + j / 5) / lobes) * 2 * PI + 0.4;
        const f = 0.88 + 0.18 * Math.sin((PI * j) / 5);
        crown.push([x + dx + Math.cos(a) * w * 0.5 * f, y + Math.sin(a) * h * 0.5 * f]);
      }
      crown.push(crown[0]!);
      p.fill(crown, BODY);
      p.fill(crown.map(([u, v]) => [x + dx + w * 0.1 + (u - x - dx) * 0.72, y - h * 0.1 + (v - y) * 0.7] as const), WASH, 0.6);
      p.line(crown, 0.016, { ends: 0.9 });
      for (let k = 0; k < 4; k++) {
        const u = x + dx - w * 0.22 + w * 0.15 * k + 0.03 * r();
        p.line([[u, y - 0.01], [u + 0.03, y - 0.03], [u + 0.065, y - 0.005]], 0.011, { ends: 0.2 });
      }
    }
  },
  flet: (p, i, r) => {
    HANDS.mallorn!(p, i, r);
    // The house in the tree, and its ladder.
    const y = 0.3;
    p.line([[0.44, 0.03], [0.44, y]], 0.013, { ends: 0.9 });
    for (let k = 0; k < 6; k++) p.line([[0.42, 0.06 + 0.042 * k], [0.47, 0.06 + 0.042 * k]], 0.009, { ends: 0.9 });
    const deck: P[] = [[0.16, y], [0.19, y + 0.055], [0.81, y + 0.055], [0.84, y]];
    p.fill([[0.2, y + 0.05], [0.24, y + 0.2], [0.5, y + 0.3], [0.76, y + 0.2], [0.8, y + 0.05]], BODY);
    p.fill([[0.52, y + 0.05], [0.5, y + 0.3], [0.76, y + 0.2], [0.8, y + 0.05]], WASH, 0.7);
    p.line([[0.17, y + 0.17], [0.34, y + 0.22], [0.5, y + 0.31], [0.66, y + 0.22], [0.83, y + 0.17]], 0.019, { ends: 0.6 });
    for (const u of [0.26, 0.42, 0.58, 0.74]) p.line([[u, y + 0.05], [u, y + 0.19]], 0.013, { ends: 0.9 });
    p.fill([[0.45, y + 0.05], [0.45, y + 0.16], [0.5, y + 0.2], [0.55, y + 0.16], [0.55, y + 0.05]], INK, 0.8);
    p.fill(deck, BODY);
    p.line([...deck, deck[0]!], 0.017, { ends: 0.9 });
  },
  arch: (p, _i, r) => {
    // Moria's eastern gate: a great arch between pillars, at the head of a stair, in the rock.
    const rock: P[] = [[0.03, 0.14], [0.07, 0.4], [0.15, 0.55], [0.2, 0.75], [0.34, 0.84], [0.46, 0.95], [0.6, 0.86], [0.76, 0.8], [0.84, 0.56], [0.93, 0.42], [0.97, 0.14]];
    p.fill(rock, BODY);
    p.fill([[0.78, 0.14], [0.76, 0.5], [0.64, 0.74], [0.46, 0.95], [0.6, 0.86], [0.76, 0.8], [0.84, 0.56], [0.93, 0.42], [0.97, 0.14]], WASH, 0.85);
    for (let k = 0; k < 7; k++) p.line([[0.8 + 0.05 * r(), 0.24 + 0.075 * k], [0.86 + 0.04 * r(), 0.17 + 0.075 * k]], 0.01, { ends: 0.2 });
    p.line(rock, 0.019, { ends: 0.6 });
    const ring = (a: number): P[] => [[0.5 + a, 0.14], ...arc(0.5, 0.46, a, a * 0.95, 0, PI), [0.5 - a, 0.14]];
    p.fill(ring(0.235), BODY);
    p.fill(ring(0.165), INK, 0.88);
    p.line(ring(0.235), 0.015, { ends: 0.8 });
    p.line(ring(0.165), 0.013, { ends: 0.8 });
    for (let k = 1; k < 8; k++) {
      const t = (k / 8) * PI;
      p.line([[0.5 + 0.17 * Math.cos(t), 0.46 + 0.162 * Math.sin(t)], [0.5 + 0.232 * Math.cos(t), 0.46 + 0.22 * Math.sin(t)]], 0.009, { ends: 0.9 });
    }
    for (const x of [0.22, 0.78]) {
      p.fill([[x - 0.05, 0.14], [x - 0.045, 0.6], [x + 0.045, 0.6], [x + 0.05, 0.14]], BODY);
      p.fill([[x + 0.012, 0.14], [x + 0.012, 0.6], [x + 0.045, 0.6], [x + 0.05, 0.14]], WASH, 0.7);
      for (const u of [-0.045, 0.045]) p.line([[x + u, 0.14], [x + u, 0.6]], 0.014, { ends: 0.9 });
      const head: P[] = [[x - 0.075, 0.6], [x - 0.075, 0.655], [x + 0.075, 0.655], [x + 0.075, 0.6]];
      p.fill(head, BODY);
      p.line([...head, head[0]!], 0.014, { ends: 0.9 });
    }
    for (let k = 0; k < 3; k++) {
      const [w, y] = [0.33 + 0.05 * k, 0.14 - 0.042 * k];
      const st: P[] = [[0.5 - w, y - 0.042], [0.5 - w, y], [0.5 + w, y], [0.5 + w, y - 0.042]];
      p.fill(st, BODY);
      p.line([...st, st[0]!], 0.012, { ends: 0.9 });
    }
  },
  doors: (p, _i, r) => {
    // Its doors in the west: a band in a bow on smooth stone, in a block of rock.
    const rock: P[] = [[0.05, 0.05], [0.08, 0.38], [0.13, 0.6], [0.24, 0.82], [0.42, 0.93], [0.62, 0.9], [0.78, 0.82], [0.88, 0.58], [0.93, 0.36], [0.95, 0.05]];
    p.fill(rock, BODY);
    p.fill([[0.8, 0.05], [0.8, 0.52], [0.7, 0.75], [0.55, 0.86], [0.42, 0.93], [0.62, 0.9], [0.78, 0.82], [0.88, 0.58], [0.93, 0.36], [0.95, 0.05]], WASH, 0.9);
    p.line(rock, 0.02, { ends: 0.6 });
    for (let k = 0; k < 6; k++) p.line([[0.84 + 0.03 * r(), 0.2 + 0.085 * k], [0.88 + 0.03 * r(), 0.12 + 0.085 * k]], 0.01, { ends: 0.2 });
    const [mid, up] = [0.49, 0.46];
    const bow = (a: number): P[] => [[mid + a, 0.05], ...arc(mid, up, a, a, 0, PI, 18), [mid - a, 0.05]];
    p.line(bow(0.3), 0.017, { ends: 0.9 });
    p.line(bow(0.205), 0.012, { ends: 0.9 });
    // The band between: a small lozenge at each step.
    const gem = (x: number, y: number, t: number): void => {
      const at = (u: number, v: number): P => [x + u * Math.cos(t) - v * Math.sin(t), y + u * Math.sin(t) + v * Math.cos(t)];
      p.line([at(0, -0.028), at(0.019, 0), at(0, 0.028), at(-0.019, 0), at(0, -0.028)], 0.01, { ends: 0.9, shake: 0.001 });
    };
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) gem(mid + s * 0.253, 0.1 + 0.076 * k, 0);
    for (let k = 0; k < 9; k++) {
      const t = ((k + 0.5) / 9) * PI;
      gem(mid + 0.253 * Math.cos(t), up + 0.253 * Math.sin(t), t - PI / 2);
    }
    // Lozenges one in another, and steps that go up on each side.
    for (const k of [1, 0.55]) p.line([[mid, 0.5 - 0.1 * k], [mid + 0.06 * k, 0.5], [mid, 0.5 + 0.1 * k], [mid - 0.06 * k, 0.5], [mid, 0.5 - 0.1 * k]], 0.012, { ends: 0.8 });
    for (const s of [-1, 1]) p.line([[mid + s * 0.155, 0.05], [mid + s * 0.155, 0.36], [mid + s * 0.105, 0.36], [mid + s * 0.105, 0.26], [mid + s * 0.055, 0.26], [mid + s * 0.055, 0.05]], 0.013, { ends: 0.8 });
    p.line([[mid, 0.05], [mid, 0.38]], 0.009, { ends: 0.6 });
  },
  timber: (p, _i, r) => {
    // Bree in the west: a gate of wood in the hedge.
    bushes(p, r, [0.06, 0.17, 0.83, 0.94], 0.06, 0.4);
    for (const x of [0.3, 0.7]) {
      const post: P[] = [[x - 0.045, 0.05], [x - 0.04, 0.72], [x, 0.79], [x + 0.04, 0.72], [x + 0.045, 0.05]];
      p.fill(post, BODY);
      p.fill([[x + 0.008, 0.05], [x + 0.008, 0.77], [x + 0.04, 0.72], [x + 0.045, 0.05]], WASH, 0.7);
      p.line([...post, post[0]!], 0.016, { ends: 0.8 });
    }
    for (const s of [-1, 1]) {
      const [a, b] = [0.5 + s * 0.155, 0.5 + s * 0.012];
      const door: P[] = [[a, 0.08], [a, 0.54], [b, 0.5], [b, 0.04]];
      p.fill(door, BODY);
      p.fill(door, WASH, s > 0 ? 0.8 : 0.45);
      p.line([...door, door[0]!], 0.014, { ends: 0.9 });
      for (let k = 1; k < 4; k++) p.line([[mix(a, b, k / 4), 0.07], [mix(a, b, k / 4), 0.53 - 0.01 * k]], 0.008, { ends: 0.5, ink: 0.8 });
      for (const y of [0.17, 0.42]) p.line([[a, y], [mix(a, b, 0.7), y - 0.018]], 0.018, { ends: 0.6 });
    }
    const beam: P[] = [[0.2, 0.62], [0.2, 0.69], [0.8, 0.69], [0.8, 0.62]];
    p.fill(beam, BODY);
    p.line([...beam, beam[0]!], 0.016, { ends: 0.9 });
  },
  stone: (p, _i, r) => {
    // Bree in the east: an iron gate in a wall, and its tower on the north side.
    bushes(p, r, [0.07, 0.94], 0.06, 0.38);
    const wall = (a: number, b: number, h: number): void => {
      const w: P[] = [[a, 0.05], [a, h], [b, h], [b, 0.05]];
      p.fill(w, BODY);
      p.fill([[mix(a, b, 0.6), 0.05], [mix(a, b, 0.6), h], [b, h], [b, 0.05]], WASH, 0.7);
      p.line([...w, w[0]!], 0.016, { ends: 0.9 });
      for (let y = 0.14; y < h - 0.05; y += 0.1) p.line([[a + 0.02, y], [b - 0.02, y + 0.004]], 0.008, { ends: 0.3, ink: 0.75 });
    };
    wall(0.14, 0.3, 0.52);
    const cap: P[] = [[0.12, 0.52], [0.12, 0.57], [0.32, 0.57], [0.32, 0.52]];
    p.fill(cap, BODY);
    p.line([...cap, cap[0]!], 0.014, { ends: 0.9 });
    for (let k = 0; k <= 6; k++) p.line([[0.32 + 0.047 * k, 0.05], [0.32 + 0.047 * k, 0.4 + 0.05 * Math.sin((k / 6) * PI)]], 0.013, { ends: 0.7 });
    for (const y of [0.13, 0.34]) p.line([[0.31, y], [0.61, y]], 0.015, { ends: 0.8 });
    tower(p, 0.61, 0.05, 0.25, 0.86, true);
  },
  dell: (p, _i, r) => {
    // Where a path goes down to Rivendell: a white stone, and steps over the edge.
    const lip: P[] = [[0.04, 0.05], [0.14, 0.2], [0.3, 0.29], [0.5, 0.31], [0.72, 0.28], [0.88, 0.18], [0.96, 0.05]];
    p.fill(lip, BODY);
    p.fill([[0.62, 0.05], [0.66, 0.29], [0.72, 0.28], [0.88, 0.18], [0.96, 0.05]], WASH, 0.6);
    p.line(lip, 0.016, { ends: 0.5 });
    for (let k = 0; k < 5; k++) {
      const [y, w, x] = [0.05 + 0.054 * k, 0.12 - 0.013 * k, 0.55 + 0.02 * Math.sin(k * 1.4)];
      const st: P[] = [[x - w, y], [x - w * 0.92, y + 0.04], [x + w * 0.92, y + 0.04], [x + w, y]];
      p.fill(st, BODY);
      p.line([...st, st[0]!], 0.011, { ends: 0.8 });
    }
    for (const [x, w, h] of [[0.27, 0.085, 0.84], [0.8, 0.05, 0.46]] as const) {
      const y = 0.14;
      const post: P[] = [[x - w, y], [x - w * 0.72, h], [x, h + w], [x + w * 0.72, h], [x + w, y]];
      p.fill(post, BODY);
      p.fill([[x + w * 0.3, y], [x + w * 0.2, h + w * 0.7], [x + w * 0.72, h], [x + w, y]], WASH, 0.7);
      p.line([...post, post[0]!], 0.017, { ends: 0.8 });
    }
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * 2 * PI + PI / 2;
      const l = k % 2 ? 0.024 : 0.044;
      p.line([[0.26, 0.66], [0.26 + l * Math.cos(t), 0.66 + l * 1.5 * Math.sin(t)]], 0.011, { ends: 0.3 });
    }
    p.line([[0.26, 0.24], [0.262, 0.54]], 0.009, { ends: 0.3 });
    for (const x of [0.12, 0.4, 0.9]) for (const u of [-0.018, 0, 0.018]) p.line([[x, 0.09 + 0.02 * r()], [x + u, 0.16]], 0.008, { ends: 0.3 });
  },
  gnarl: (p, i, r) => {
    // Old and bent, more bough than leaf.
    const s = i === 1 ? -1 : 1;
    const at = (x: number, y: number): P => [0.5 + s * (x - 0.5), y];
    const trunk: P[] = [at(0.3, 0.03), at(0.42, 0.12), at(0.4, 0.3), at(0.5, 0.45), at(0.44, 0.62), at(0.54, 0.62), at(0.6, 0.46), at(0.53, 0.3), at(0.58, 0.12), at(0.72, 0.03), at(0.5, 0.06)];
    for (const b of [[at(0.5, 0.48), at(0.3, 0.6), at(0.2, 0.56), at(0.1, 0.66)], [at(0.56, 0.5), at(0.72, 0.58), at(0.8, 0.72), at(0.92, 0.74)], [at(0.5, 0.58), at(0.42, 0.76), at(0.5, 0.92)]]) {
      p.line(b, 0.036, { ends: 0.3 });
      const [u, v] = b[1]!;
      p.line([[u, v], [u + (r() - 0.5) * 0.16, v + 0.12]], 0.015, { ends: 0.2 });
    }
    p.fill(trunk, BODY);
    p.fill([at(0.54, 0.06), at(0.5, 0.3), at(0.56, 0.45), at(0.51, 0.62), at(0.54, 0.62), at(0.6, 0.46), at(0.53, 0.3), at(0.58, 0.12), at(0.72, 0.03)], WASH, 0.95);
    p.line([...trunk, trunk[0]!], 0.018, { ends: 0.8 });
    p.line([at(0.46, 0.12), at(0.45, 0.3), at(0.53, 0.46)], 0.01, { ends: 0.3 });
    if (i < 2) p.fill(arc(at(0.5, 0)[0], 0.27, 0.022, 0.04, 0, 2 * PI, 10), INK, 0.9);
    // Clumps of leaves at the ends of the boughs.
    const clumps = [[0.2, 0.66, 0.18], [0.79, 0.74, 0.19], [0.48, 0.81, 0.23], [0.67, 0.6, 0.13]] as const;
    for (const [x, y, w] of clumps.slice(0, i === 2 ? 2 : 4)) {
      const c: P[] = [];
      for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) {
        const a = ((k + j / 4) / 6) * 2 * PI;
        const f = 0.84 + 0.24 * Math.sin((PI * j) / 4);
        c.push([at(x, 0)[0] + Math.cos(a) * w * f, y + Math.sin(a) * w * 0.7 * f]);
      }
      c.push(c[0]!);
      p.fill(c, BODY);
      p.fill(c.map(([u, v]) => [at(x, 0)[0] + w * 0.2 + (u - at(x, 0)[0]) * 0.7, y - w * 0.12 + (v - y) * 0.7] as const), WASH, 0.95);
      p.line(c, 0.017, { ends: 0.9 });
    }
  },
  birch: (p, i, r) => {
    const x = 0.5;
    const one = (u: number, foot: number, h: number): void => {
      const crown = arc(u, foot + h * 0.62, h * 0.2, h * 0.38, 0, 2 * PI, 22).map(([a, b]): P => [a + 0.012 * (r() - 0.5) * 2, b + 0.012 * (r() - 0.5) * 2]);
      crown[crown.length - 1] = crown[0]!;
      // (The stem first: the leaves hang before it.)
      p.line([[u, foot], [u, foot + h * 0.4]], 0.05, { part: BODY, ends: 1 });
      p.line([[u - 0.022, foot], [u - 0.018, foot + h * 0.5]], 0.012, { ends: 0.9 });
      p.line([[u + 0.024, foot], [u + 0.018, foot + h * 0.5]], 0.017, { ends: 0.9 });
      for (let k = 0; k < 4; k++) p.line([[u + (k % 2 ? 0.018 : -0.018), foot + 0.05 + 0.055 * k], [u, foot + 0.052 + 0.055 * k]], 0.014, { ends: 0.6 });
      p.fill(crown, BODY);
      p.fill(crown.map(([a, b]) => [u + h * 0.05 + (a - u) * 0.68, b - h * 0.02] as const), WASH, 0.55);
      for (let k = 0; k < 7; k++) {
        const [a, b] = [u + (r() - 0.35) * h * 0.24, foot + h * (0.4 + 0.075 * k)];
        p.line([[a, b + 0.03], [a + 0.02, b - 0.03]], 0.011, { ends: 0.2, ink: 0.85 });
      }
      p.line(crown, 0.015, { ends: 0.9 });
    };
    if (i) one(0.7, 0.07, 0.66);
    one(i ? 0.38 : x, 0.03, 0.9);
  },
  barrow: (p, i, r) => {
    // A mound with a door of stone, and stones that stand.
    const h = 0.32 + 0.06 * i;
    const top = arc(0.5, 0.06, 0.45, h, PI, 0, 18);
    p.fill(top, BODY);
    p.fill([...top.slice(11), [0.66, 0.06]], WASH, 0.7);
    p.line(top, 0.02, { ends: 0.3 });
    tufts(p, top, 0.1, 0.9, 7);
    const stone = (x: number, y: number, w: number, l: number, lean: number): void => {
      const s: P[] = [[x, y], [x + lean, y + l * 0.9], [x + lean + w * 0.5, y + l], [x + lean + w, y + l * 0.85], [x + w, y]];
      p.fill(s, BODY);
      p.fill([s[2]!, s[3]!, s[4]!, [x + w * 0.55, y]], WASH, 0.9);
      p.line([...s, s[0]!], 0.015, { ends: 0.9 });
    };
    p.fill([[0.4, 0.05], [0.4, 0.21], [0.56, 0.21], [0.56, 0.05]], INK, 0.95);
    stone(0.35, 0.04, 0.06, 0.19, 0);
    stone(0.55, 0.04, 0.06, 0.19, 0);
    const lintel: P[] = [[0.32, 0.22], [0.33, 0.29], [0.63, 0.29], [0.64, 0.22]];
    p.fill(lintel, BODY);
    p.line([...lintel, lintel[0]!], 0.015, { ends: 0.9 });
    stone(i ? 0.8 : 0.1, 0.02, 0.07, 0.4 + 0.06 * r(), 0.02);
    if (i) stone(0.12, 0.02, 0.06, 0.28, -0.02);
  },
};
