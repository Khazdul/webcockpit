// The Landscape's signs: small painted boards of our own, one bold shape for
// each kind, light on a disc whose colour tells the family. Each is known by
// its shape alone; a second colour is only an accent. Drawn with the
// parchment's pen on the processor, a step at a time. Pure.

import type { Flag } from '../../../src/map/signs';
import { BODY, CELL as DRAWN_AT, INK, type P, Pen, RED } from './parchment/pen';

export type Rgb = readonly [number, number, number];
type Family = 'danger' | 'trade' | 'inn' | 'guild' | 'water' | 'road' | 'find' | 'quest';
/** The discs. Danger is red and water blue, as on every map the player has known; they differ in how dark they are too. */
const DISC: Readonly<Record<Family, Rgb>> = {
  danger: [0.5, 0.05, 0.04],
  trade: [0.36, 0.19, 0.05],
  inn: [0.55, 0.29, 0.04],
  guild: [0.26, 0.12, 0.4],
  water: [0.03, 0.2, 0.42],
  road: [0.06, 0.26, 0.15],
  find: [0.1, 0.1, 0.125],
  quest: [0.04, 0.25, 0.28],
};
/** The paint: old white, and what is worth more than that. */
const CREAM: Rgb = [0.98, 0.92, 0.78];
const GOLD: Rgb = [1, 0.8, 0.36];
const LEAF: Rgb = [0.67, 0.88, 0.45];
const SKY: Rgb = [0.72, 0.89, 1];
const RUST: Rgb = [0.8, 0.22, 0.12];
const STEEL: Rgb = [0.62, 0.68, 0.74];

export interface Badge {
  family: Family;
  shape: Shape;
  paint?: Rgb;
  accent?: Rgb;
}
/** Of the map's own marks (src/map/signs.ts has their words and their order). */
export const BADGES: Readonly<Record<Flag, Badge>> = {
  deathtrap: { family: 'danger', shape: 'skull' },
  super_mob: { family: 'danger', shape: 'crown', paint: GOLD, accent: RUST },
  elite_mob: { family: 'danger', shape: 'horns' },
  aggressive_mob: { family: 'danger', shape: 'claws' },
  rattlesnake: { family: 'danger', shape: 'snake' },
  attention: { family: 'danger', shape: 'bang' },
  rent: { family: 'inn', shape: 'bed' },
  warrior_guild: { family: 'guild', shape: 'swords' },
  mage_guild: { family: 'guild', shape: 'hat', accent: GOLD },
  cleric_guild: { family: 'guild', shape: 'candle', accent: GOLD },
  scout_guild: { family: 'guild', shape: 'eye' },
  ranger_guild: { family: 'guild', shape: 'bow' },
  guild: { family: 'guild', shape: 'banner' },
  shop: { family: 'trade', shape: 'purse', accent: GOLD },
  weapon_shop: { family: 'trade', shape: 'sword' },
  armour_shop: { family: 'trade', shape: 'shield' },
  food_shop: { family: 'trade', shape: 'ham' },
  pet_shop: { family: 'trade', shape: 'paw' },
  stable: { family: 'road', shape: 'horseshoe' },
  coach: { family: 'road', shape: 'wagon' },
  ferry: { family: 'water', shape: 'anchor' },
  mail: { family: 'road', shape: 'letter', accent: RUST },
  water: { family: 'water', shape: 'drop', paint: SKY },
  key: { family: 'find', shape: 'key', paint: GOLD },
  treasure: { family: 'find', shape: 'chest', paint: GOLD },
  quest_mob: { family: 'quest', shape: 'scroll' },
  herb: { family: 'find', shape: 'sprig', paint: LEAF },
  boat: { family: 'water', shape: 'boat' },
  horse: { family: 'road', shape: 'horse' },
  trained_horse: { family: 'road', shape: 'horse' },
  pack_horse: { family: 'road', shape: 'horse' },
  rohirrim: { family: 'road', shape: 'horse', paint: GOLD },
  mule: { family: 'road', shape: 'mule' },
  warg: { family: 'road', shape: 'wolf' },
  weapon: { family: 'find', shape: 'axe' },
  armour: { family: 'find', shape: 'helm' },
  equipment: { family: 'find', shape: 'pack' },
  food: { family: 'find', shape: 'apple' },
  milkable: { family: 'find', shape: 'pail' },
  tower: { family: 'find', shape: 'tower' },
  clock: { family: 'find', shape: 'clock' },
  white_word: { family: 'find', shape: 'sun' },
  dark_word: { family: 'find', shape: 'eclipse', paint: STEEL },
  passive_mob: { family: 'find', shape: 'figure' },
};
export const discOf = (b: Badge): Rgb => DISC[b.family];
export const paintOf = (b: Badge): Rgb => b.paint ?? CREAM;
const PI = Math.PI;
const round = (x: number, y: number, a: number, b = a, from = 0, to = 2 * PI, n = 24): P[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = from + ((to - from) * i) / n;
  return [x + a * Math.cos(t), y + b * Math.sin(t)] as const;
});
/** Turned about the middle, a in radians. */
const turned = (pts: readonly P[], a: number): P[] => pts.map(([x, y]) => [0.5 + (x - 0.5) * Math.cos(a) - (y - 0.5) * Math.sin(a), 0.5 + (x - 0.5) * Math.sin(a) + (y - 0.5) * Math.cos(a)]);
const flipped = (pts: readonly P[]): P[] => pts.map(([x, y]) => [1 - x, y]);

/** Every corner cut twice: a curve through the middle of the sides. */
const soft = (pts: readonly P[], n = 2): readonly P[] => n === 0 ? pts : soft(pts.flatMap((a, i) => {
  const b = pts[(i + 1) % pts.length]!;
  return [0.22, 0.78].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const);
}), n - 1);

interface Brush {
  /** A form in the paint, in the accent, or cut out of what is there. */
  form(pts: readonly P[]): void;
  /** A form with its corners worn. */
  soft(pts: readonly P[]): void;
  mark(pts: readonly P[]): void;
  cut(pts: readonly P[]): void;
  line(pts: readonly P[], w: number): void;
  groove(pts: readonly P[], w: number): void;
}
export type Shape = 'skull' | 'crown' | 'horns' | 'claws' | 'snake' | 'bang' | 'bed' | 'swords' | 'hat' | 'candle' | 'eye' | 'bow' | 'banner' | 'purse' | 'sword' | 'shield' | 'ham' | 'paw' | 'horseshoe' | 'wagon' | 'anchor' | 'letter' | 'drop' | 'key' | 'chest' | 'scroll' | 'sprig' | 'boat' | 'horse' | 'mule' | 'wolf' | 'axe' | 'helm' | 'pack' | 'apple' | 'pail' | 'tower' | 'clock' | 'sun' | 'eclipse' | 'figure';
/** All within the circle about (0.5, 0.5) with radius 0.5, y up. Nothing thinner than 0.07: that is a dot at the smallest. */
const SHAPES: Record<Shape, (b: Brush) => void> = {
  skull: (b) => {
    b.form([...round(0.5, 0.57, 0.36, 0.34, -0.25 * PI, 1.25 * PI)]);
    b.form([[0.3, 0.4], [0.3, 0.1], [0.7, 0.1], [0.7, 0.4]]);
    for (const x of [0.36, 0.64]) b.cut(round(x, 0.52, 0.1, 0.115));
    b.cut([[0.5, 0.42], [0.43, 0.29], [0.57, 0.29]]);
    for (const x of [0.43, 0.57]) b.groove([[x, 0.05], [x, 0.2]], 0.045);
  },
  crown: (b) => {
    b.form([[0.14, 0.2], [0.05, 0.7], [0.29, 0.5], [0.5, 0.92], [0.71, 0.5], [0.95, 0.7], [0.86, 0.2]]);
    b.groove([[0.1, 0.34], [0.9, 0.34]], 0.055);
    b.mark(round(0.5, 0.52, 0.085, 0.11));
  },
  // A helm with horns.
  horns: (b) => {
    b.soft([[0.27, 0.08], [0.25, 0.5], [0.35, 0.68], [0.5, 0.74], [0.65, 0.68], [0.75, 0.5], [0.73, 0.08], [0.58, 0.02], [0.42, 0.02]]);
    const horn: P[] = [[0.3, 0.44], [0.12, 0.5], [0.02, 0.68], [0.06, 0.92], [0.14, 0.74], [0.32, 0.66]];
    b.form(horn);
    b.form(flipped(horn));
    b.cut([[0.31, 0.46], [0.46, 0.36], [0.46, 0.26], [0.31, 0.32]]);
    b.cut([[0.69, 0.46], [0.54, 0.36], [0.54, 0.26], [0.69, 0.32]]);
    b.groove([[0.5, 0.0], [0.5, 0.2]], 0.07);
  },
  claws: (b) => {
    for (const [x, h] of [[0.2, 0], [0.47, 0.06], [0.74, 0]] as const) b.form([[x + 0.12, 0.86 + h], [x + 0.15, 0.55], [x + 0.05, 0.28], [x - 0.12, 0.08 - h], [x - 0.05, 0.36], [x, 0.58]]);
  },
  snake: (b) => {
    b.line([[0.74, 0.66], [0.6, 0.55], [0.36, 0.56], [0.2, 0.46], [0.24, 0.33], [0.5, 0.31], [0.76, 0.28], [0.82, 0.17], [0.66, 0.08], [0.36, 0.08], [0.16, 0.14]], 0.13);
    b.form(round(0.7, 0.75, 0.2, 0.14));
    b.cut(round(0.75, 0.78, 0.045));
    b.line([[0.5, 0.74], [0.36, 0.8]], 0.05);
    b.line([[0.5, 0.74], [0.36, 0.7]], 0.05);
  },
  bang: (b) => {
    b.form([[0.36, 0.95], [0.64, 0.95], [0.57, 0.36], [0.43, 0.36]]);
    b.form(round(0.5, 0.16, 0.12));
  },
  bed: (b) => {
    b.line([[0.09, 0.78], [0.09, 0.18]], 0.12);
    b.line([[0.09, 0.32], [0.91, 0.32]], 0.13);
    b.line([[0.91, 0.5], [0.91, 0.18]], 0.12);
    b.form(round(0.28, 0.54, 0.11));
    b.soft([[0.44, 0.44], [0.44, 0.64], [0.62, 0.66], [0.84, 0.58], [0.84, 0.44]]);
  },
  swords: (b) => {
    for (const a of [0.72, -0.72]) {
      if (a < 0) b.cut(turned([[0.36, 0.3], [0.36, 1.1], [0.64, 1.1], [0.64, 0.3]], a));
      b.form(turned([[0.43, 0.2], [0.43, 0.92], [0.5, 1.04], [0.57, 0.92], [0.57, 0.2]], a));
      b.line(turned([[0.34, 0.2], [0.66, 0.2]], a), 0.09);
      b.line(turned([[0.5, 0.2], [0.5, 0.0]], a), 0.1);
    }
  },
  // A wizard's hat.
  hat: (b) => {
    b.form(round(0.5, 0.2, 0.47, 0.13));
    b.form([[0.24, 0.22], [0.36, 0.54], [0.42, 0.8], [0.62, 0.97], [0.72, 0.8], [0.64, 0.84], [0.6, 0.72], [0.66, 0.5], [0.76, 0.22]]);
    b.groove([[0.25, 0.27], [0.5, 0.22], [0.75, 0.27]], 0.05);
    b.mark([[0.5, 0.62], [0.53, 0.5], [0.61, 0.47], [0.53, 0.44], [0.5, 0.32], [0.47, 0.44], [0.39, 0.47], [0.47, 0.5]]);
  },
  candle: (b) => {
    b.form([[0.37, 0.12], [0.37, 0.52], [0.63, 0.56], [0.63, 0.12]]);
    b.form(round(0.5, 0.12, 0.36, 0.1));
    b.mark([[0.5, 1.02], [0.4, 0.84], [0.37, 0.72], [0.43, 0.63], [0.5, 0.61], [0.57, 0.63], [0.63, 0.72], [0.6, 0.84]]);
  },
  eye: (b) => {
    b.form([...round(0.5, 0.2, 0.55, 0.55, 0.82 * PI, 0.18 * PI, 14), ...round(0.5, 0.8, 0.55, 0.55, -0.18 * PI, -0.82 * PI, 14)]);
    b.cut(round(0.5, 0.5, 0.17));
    b.form(round(0.5, 0.5, 0.08));
  },
  bow: (b) => {
    b.line([[0.3, 0.97], [0.5, 0.86], [0.64, 0.68], [0.66, 0.5], [0.64, 0.32], [0.5, 0.14], [0.3, 0.03]], 0.12);
    b.line([[0.3, 0.95], [0.3, 0.05]], 0.05);
    b.line([[0.02, 0.5], [0.86, 0.5]], 0.08);
    b.form([[0.99, 0.5], [0.78, 0.63], [0.78, 0.37]]);
    b.form([[0.0, 0.62], [0.14, 0.62], [0.2, 0.5], [0.14, 0.38], [0.0, 0.38], [0.06, 0.5]]);
  },
  banner: (b) => {
    b.line([[0.14, 0.88], [0.86, 0.88]], 0.09);
    b.form([[0.24, 0.86], [0.24, 0.08], [0.5, 0.28], [0.76, 0.08], [0.76, 0.86]]);
    b.cut([[0.5, 0.74], [0.62, 0.58], [0.5, 0.42], [0.38, 0.58]]);
  },
  purse: (b) => {
    b.soft([[0.4, 0.66], [0.2, 0.48], [0.11, 0.28], [0.2, 0.1], [0.5, 0.04], [0.8, 0.1], [0.89, 0.28], [0.8, 0.48], [0.6, 0.66]]);
    b.form([[0.4, 0.72], [0.28, 0.94], [0.5, 0.86], [0.72, 0.94], [0.6, 0.72]]);
    b.cut(round(0.5, 0.33, 0.18));
    b.mark(round(0.5, 0.33, 0.125));
  },
  sword: (b) => {
    b.form(turned([[0.41, 0.3], [0.41, 0.86], [0.5, 1.02], [0.59, 0.86], [0.59, 0.3]], -0.6));
    b.groove(turned([[0.5, 0.34], [0.5, 0.8]], -0.6), 0.04);
    b.line(turned([[0.24, 0.28], [0.76, 0.28]], -0.6), 0.12);
    b.line(turned([[0.5, 0.26], [0.5, 0.05]], -0.6), 0.11);
    b.form(turned(round(0.5, 0.02, 0.085), -0.6));
  },
  shield: (b) => {
    b.soft([[0.12, 0.82], [0.32, 0.84], [0.5, 0.94], [0.68, 0.84], [0.88, 0.82], [0.86, 0.46], [0.72, 0.2], [0.5, 0.03], [0.28, 0.2], [0.14, 0.46]]);
    b.cut([[0.56, 0.78], [0.76, 0.72], [0.74, 0.55], [0.56, 0.55]]);
    b.cut([[0.44, 0.43], [0.26, 0.43], [0.34, 0.28], [0.44, 0.19]]);
  },
  ham: (b) => {
    b.line([[0.42, 0.42], [0.2, 0.2]], 0.13);
    b.form(round(0.19, 0.11, 0.09));
    b.form(round(0.11, 0.2, 0.09));
    b.soft([[0.34, 0.42], [0.4, 0.68], [0.56, 0.88], [0.76, 0.92], [0.92, 0.78], [0.9, 0.58], [0.7, 0.42], [0.44, 0.32]]);
    b.groove(round(0.62, 0.64, 0.17, 0.17, 0.05 * PI, 0.45 * PI, 8), 0.055);
  },
  paw: (b) => {
    b.soft([[0.5, 0.54], [0.3, 0.38], [0.24, 0.2], [0.36, 0.08], [0.5, 0.13], [0.64, 0.08], [0.76, 0.2], [0.7, 0.38]]);
    for (const [x, y] of [[0.13, 0.52], [0.35, 0.77], [0.65, 0.77], [0.87, 0.52]] as const) b.form(round(x, y, 0.1, 0.14));
  },
  horseshoe: (b) => {
    b.line([[0.3, 0.1], [0.17, 0.34], [0.18, 0.62], [0.33, 0.83], [0.5, 0.88], [0.67, 0.83], [0.82, 0.62], [0.83, 0.34], [0.7, 0.1]], 0.21);
    b.line([[0.18, 0.09], [0.36, 0.09]], 0.11);
    b.line([[0.64, 0.09], [0.82, 0.09]], 0.11);
    for (const [x, y] of [[0.17, 0.42], [0.27, 0.72], [0.73, 0.72], [0.83, 0.42]] as const) b.cut(round(x, y, 0.045));
  },
  // From the side, on its way to the left: unlike wheels and a shaft, or it is a face.
  wagon: (b) => {
    b.form([[0.27, 0.53], [0.18, 0.86], [0.32, 0.82], [0.54, 0.81], [0.76, 0.83], [0.92, 0.88], [0.87, 0.53]]);
    b.groove([[0.46, 0.52], [0.43, 0.96]], 0.04);
    b.groove([[0.67, 0.52], [0.69, 0.96]], 0.04);
    b.form([[0.22, 0.48], [0.25, 0.35], [0.87, 0.35], [0.91, 0.48]]);
    b.line([[0.28, 0.4], [0.04, 0.32]], 0.07);
    for (const [x, r] of [[0.35, 0.125], [0.7, 0.18]] as const) {
      const y = r + 0.06;
      b.cut(round(x, y, r + 0.05));
      b.form(round(x, y, r));
      b.cut(round(x, y, r - 0.065));
      for (const t of [0, PI / 3, (2 * PI) / 3]) b.line([[x - Math.cos(t) * r * 0.8, y - Math.sin(t) * r * 0.8], [x + Math.cos(t) * r * 0.8, y + Math.sin(t) * r * 0.8]], 0.035);
    }
  },
  anchor: (b) => {
    b.line([[0.5, 0.74], [0.5, 0.1]], 0.12);
    b.form(round(0.5, 0.85, 0.14));
    b.cut(round(0.5, 0.85, 0.06));
    b.line([[0.27, 0.62], [0.73, 0.62]], 0.1);
    b.line([[0.13, 0.34], [0.22, 0.18], [0.36, 0.09], [0.5, 0.06], [0.64, 0.09], [0.78, 0.18], [0.87, 0.34]], 0.12);
    b.form([[0.02, 0.28], [0.13, 0.5], [0.28, 0.32]]);
    b.form([[0.98, 0.28], [0.87, 0.5], [0.72, 0.32]]);
  },
  letter: (b) => {
    b.form([[0.05, 0.2], [0.05, 0.8], [0.95, 0.8], [0.95, 0.2]]);
    b.groove([[0.05, 0.8], [0.5, 0.42], [0.95, 0.8]], 0.065);
    b.mark(round(0.5, 0.42, 0.12));
  },
  drop: (b) => {
    b.soft([[0.5, 1.06], [0.49, 1.0], [0.38, 0.76], [0.23, 0.52], [0.19, 0.32], [0.29, 0.12], [0.5, 0.03], [0.71, 0.12], [0.81, 0.32], [0.77, 0.52], [0.62, 0.76]]);
    b.groove([[0.34, 0.42], [0.34, 0.28], [0.44, 0.17]], 0.065);
  },
  key: (b) => {
    b.form(turned(round(0.5, 0.8, 0.21), 0.7));
    b.cut(turned(round(0.5, 0.8, 0.09), 0.7));
    b.line(turned([[0.5, 0.62], [0.5, 0.02]], 0.7), 0.12);
    b.line(turned([[0.5, 0.06], [0.7, 0.06]], 0.7), 0.1);
    b.line(turned([[0.5, 0.24], [0.66, 0.24]], 0.7), 0.1);
  },
  chest: (b) => {
    b.soft([[0.08, 0.52], [0.1, 0.72], [0.24, 0.86], [0.76, 0.86], [0.9, 0.72], [0.92, 0.52]]);
    b.form([[0.08, 0.45], [0.08, 0.12], [0.92, 0.12], [0.92, 0.45]]);
    b.cut([[0.38, 0.6], [0.62, 0.6], [0.62, 0.3], [0.38, 0.3]]);
    b.form([[0.44, 0.54], [0.56, 0.54], [0.56, 0.36], [0.44, 0.36]]);
  },
  scroll: (b) => {
    b.form([[0.24, 0.12], [0.24, 0.88], [0.78, 0.88], [0.78, 0.12]]);
    b.line([[0.16, 0.88], [0.84, 0.88]], 0.14);
    b.line([[0.16, 0.12], [0.84, 0.12]], 0.14);
    b.groove([[0.36, 0.72], [0.66, 0.72]], 0.055);
    b.groove([[0.36, 0.56], [0.66, 0.56]], 0.055);
    b.groove([[0.36, 0.4], [0.58, 0.4]], 0.055);
  },
  sprig: (b) => {
    b.line([[0.44, 0.02], [0.5, 0.4], [0.5, 0.7]], 0.085);
    b.soft([[0.5, 0.62], [0.36, 0.78], [0.5, 1], [0.64, 0.78]]);
    b.soft([[0.47, 0.34], [0.24, 0.32], [0.04, 0.58], [0.32, 0.6]]);
    b.soft([[0.5, 0.26], [0.68, 0.24], [0.94, 0.48], [0.66, 0.52]]);
  },
  boat: (b) => {
    b.line([[0.48, 0.3], [0.48, 0.95]], 0.075);
    b.form([[0.56, 0.92], [0.56, 0.4], [0.92, 0.4]]);
    b.form([[0.4, 0.8], [0.4, 0.4], [0.14, 0.4]]);
    b.form([[0.03, 0.32], [0.2, 0.08], [0.8, 0.08], [0.97, 0.32]]);
  },
  horse: (b) => {
    b.soft([[0.24, 0.04], [0.34, 0.34], [0.33, 0.44], [0.14, 0.3], [0.03, 0.42], [0.14, 0.62], [0.34, 0.82], [0.42, 0.98], [0.52, 0.86], [0.72, 0.76], [0.86, 0.52], [0.9, 0.2], [0.84, 0.06]]);
    b.cut(round(0.36, 0.66, 0.05));
    b.groove([[0.56, 0.9], [0.68, 0.62], [0.72, 0.3]], 0.05);
  },
  mule: (b) => {
    SHAPES.horse(b);
    b.soft([[0.36, 0.76], [0.2, 0.98], [0.28, 1.04], [0.5, 0.84]]);
    b.soft([[0.46, 0.8], [0.5, 1.04], [0.62, 1.02], [0.6, 0.78]]);
  },
  wolf: (b) => {
    b.form([[0.1, 0.98], [0.3, 0.8], [0.7, 0.8], [0.9, 0.98], [0.88, 0.5], [0.98, 0.36], [0.72, 0.28], [0.6, 0.04], [0.4, 0.04], [0.28, 0.28], [0.02, 0.36], [0.12, 0.5]]);
    b.cut([[0.2, 0.6], [0.42, 0.5], [0.36, 0.42]]);
    b.cut([[0.8, 0.6], [0.58, 0.5], [0.64, 0.42]]);
    b.cut([[0.4, 0.2], [0.6, 0.2], [0.5, 0.08]]);
  },
  axe: (b) => {
    b.line([[0.3, 0.02], [0.52, 0.96]], 0.11);
    b.soft([[0.44, 0.86], [0.7, 0.96], [0.93, 0.76], [0.9, 0.48], [0.76, 0.34], [0.66, 0.5], [0.38, 0.56]]);
    b.form([[0.42, 0.84], [0.22, 0.8], [0.36, 0.6]]);
  },
  helm: (b) => {
    b.soft([[0.14, 0.08], [0.12, 0.5], [0.26, 0.8], [0.5, 0.95], [0.74, 0.8], [0.88, 0.5], [0.86, 0.08]]);
    b.cut([[0.2, 0.52], [0.8, 0.52], [0.8, 0.38], [0.58, 0.34], [0.58, 0.0], [0.42, 0.0], [0.42, 0.34], [0.2, 0.38]]);
    b.line([[0.5, 0.56], [0.5, 0.24]], 0.1);
  },
  pack: (b) => {
    b.line(round(0.5, 0.78, 0.14, 0.16, 0, PI, 8), 0.075);
    b.soft([[0.2, 0.05], [0.16, 0.5], [0.26, 0.78], [0.74, 0.78], [0.84, 0.5], [0.8, 0.05]]);
    b.groove([[0.14, 0.52], [0.5, 0.42], [0.86, 0.52]], 0.06);
    b.cut([[0.4, 0.5], [0.6, 0.5], [0.6, 0.26], [0.4, 0.26]]);
    b.form([[0.45, 0.44], [0.55, 0.44], [0.55, 0.32], [0.45, 0.32]]);
  },
  apple: (b) => {
    b.soft([[0.5, 0.68], [0.32, 0.75], [0.13, 0.62], [0.11, 0.38], [0.25, 0.12], [0.41, 0.05], [0.5, 0.1], [0.59, 0.05], [0.75, 0.12], [0.89, 0.38], [0.87, 0.62], [0.68, 0.75]]);
    b.line([[0.5, 0.64], [0.52, 0.82]], 0.075);
    b.form([[0.54, 0.8], [0.64, 0.96], [0.84, 0.96], [0.74, 0.8]]);
  },
  pail: (b) => {
    b.line(round(0.5, 0.62, 0.34, 0.32, 0, PI, 12), 0.07);
    b.form([[0.12, 0.64], [0.24, 0.05], [0.76, 0.05], [0.88, 0.64]]);
    b.groove([[0.18, 0.5], [0.82, 0.5]], 0.05);
    b.groove([[0.23, 0.22], [0.77, 0.22]], 0.05);
  },
  tower: (b) => {
    b.form([[0.24, 0.04], [0.3, 0.6], [0.2, 0.68], [0.2, 0.94], [0.36, 0.94], [0.36, 0.82], [0.43, 0.82], [0.43, 0.94], [0.57, 0.94], [0.57, 0.82], [0.64, 0.82], [0.64, 0.94], [0.8, 0.94], [0.8, 0.68], [0.7, 0.6], [0.76, 0.04]]);
    b.cut([[0.44, 0.56], [0.56, 0.56], [0.56, 0.38], [0.44, 0.38]]);
    b.cut([[0.4, 0.0], [0.4, 0.16], [0.5, 0.24], [0.6, 0.16], [0.6, 0.0]]);
  },
  clock: (b) => {
    b.form(round(0.5, 0.5, 0.45));
    b.cut(round(0.5, 0.5, 0.33));
    b.line([[0.5, 0.74], [0.5, 0.5], [0.68, 0.4]], 0.085);
  },
  sun: (b) => {
    b.form(round(0.5, 0.5, 0.22));
    for (let i = 0; i < 8; i++) b.form(turned([[0.43, 0.77], [0.5, 1], [0.57, 0.77]], (i * PI) / 4));
  },
  eclipse: (b) => {
    b.form(round(0.5, 0.5, 0.46));
    b.cut(round(0.6, 0.6, 0.35));
  },
  figure: (b) => {
    b.form(round(0.5, 0.76, 0.17));
    b.soft([[0.02, 0.08], [0.06, 0.42], [0.3, 0.55], [0.7, 0.55], [0.94, 0.42], [0.98, 0.08]]);
  },
};
export const SHAPE_AT = Object.fromEntries(Object.keys(SHAPES).map((n, i) => [n, i])) as Record<Shape, number>;

/** Dots of a picture, and pictures in a row of the sheet. */
export const CELL = 128;
export const ACROSS = 7;
export const DOWN = Math.ceil(Object.keys(SHAPES).length / ACROSS);

/** One that is ready: how much paint and how much accent a dot has, `CELL` x `CELL` x 2, the first row its top. */
export interface Drawn {
  at: number;
  data: Uint8Array;
}
/** One on a horse, on their way to the left, as on the flat map (no-ride.ts): no board, and not in the sheet. */
export const RIDER = (b: Brush): void => {
  b.soft([[0.3, 0.6], [0.36, 0.44], [0.52, 0.4], [0.7, 0.42], [0.84, 0.44], [0.88, 0.56], [0.8, 0.64], [0.56, 0.62], [0.4, 0.68]]);
  // Its neck and head, and the reins.
  b.soft([[0.27, 0.5], [0.44, 0.6], [0.4, 0.74], [0.27, 0.88], [0.22, 0.83], [0.06, 0.68], [0.09, 0.61], [0.21, 0.67], [0.24, 0.64]]);
  // Legs: one is lifted.
  b.line([[0.33, 0.48], [0.19, 0.4], [0.2, 0.27]], 0.065);
  b.line([[0.38, 0.46], [0.36, 0.26], [0.35, 0.06]], 0.07);
  b.line([[0.78, 0.5], [0.66, 0.29], [0.68, 0.18], [0.58, 0.07]], 0.065);
  b.line([[0.81, 0.5], [0.83, 0.28], [0.79, 0.06]], 0.07);
  b.line([[0.85, 0.58], [0.95, 0.48], [0.94, 0.24]], 0.075);
  // Who rides.
  b.form(round(0.51, 0.92, 0.075));
  b.soft([[0.44, 0.84], [0.58, 0.84], [0.64, 0.6], [0.44, 0.6]]);
  b.line([[0.48, 0.78], [0.38, 0.68]], 0.06);
};
/** Draws them all, or `only` one; gives way after each stroke. */
export function* draw(only?: (b: Brush) => void): Generator<Drawn | void> {
  const p = new Pen();
  // (The pen leaves its square's outermost dots alone.)
  const into = (pts: readonly P[]): P[] => pts.map(([x, y]) => [0.5 + (x - 0.5) * 0.94, 0.5 + (y - 0.5) * 0.94]);
  const brush: Brush = {
    form: (pts) => p.fill(into(pts), INK),
    mark: (pts) => p.fill(into(pts), RED),
    cut: (pts) => p.fill(into(pts), BODY),
    line: (pts, w) => {
      p.fill(ribbon(into(pts), w), INK);
      for (const [x, y] of into(pts)) p.fill(round(x, y, w / 2, w / 2, 0, 2 * PI, 12), INK);
    },
    soft: (pts) => p.fill(into(soft(pts)), INK),
    groove: (pts, w) => p.fill(ribbon(into(pts), w), BODY),
  };
  const half = DRAWN_AT / CELL;
  for (const [at, shape] of (only ? [only] : Object.values(SHAPES)).entries()) {
    p.begin(at);
    yield;
    shape(brush);
    for (const step of p.todo) {
      step();
      yield;
    }
    p.todo.length = 0;
    const data = new Uint8Array(CELL * CELL * 2);
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        for (const [k, part] of [INK, RED].entries()) {
          let sum = 0;
          for (let v = 0; v < half; v++) for (let u = 0; u < half; u++) sum += p.data[((y * half + v) * DRAWN_AT + x * half + u) * 4 + part]!;
          data[(y * CELL + x) * 2 + k] = sum / (half * half);
        }
      }
    }
    yield { at, data };
  }
}
/** The outline of a line `w` wide. */
function ribbon(pts: readonly P[], w: number): P[] {
  const side = (s: number): P[] => pts.map((q, i) => {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(pts.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - ((b[1] - a[1]) / l) * w * 0.5 * s, q[1] + ((b[0] - a[0]) / l) * w * 0.5 * s];
  });
  return [...side(1), ...side(-1).reverse()];
}

const css = (c: Rgb): string => `rgb(${c.map((x) => Math.round(255 * Math.sqrt(Math.min(1, x)))).join()})`;
const flat = (c: Rgb): string => `rgb(${c.map((x) => Math.round(255 * x)).join()})`;
/** The same sign as SVG in a square of 100: for the lists beside the map. `pen`: drawn in that ink on that paper, without its disc. */
export function badgeSvg(flag: Flag, pen?: { ink: string; paper: string }): string {
  const b = BADGES[flag];
  const [disc, paint, accent] = pen ? [pen.paper, pen.ink, pen.paper] : [css(discOf(b)), flat(paintOf(b)), flat(b.accent ?? discOf(b))];
  const out = pen ? '' : `<circle cx="50" cy="50" r="47" fill="${disc}" stroke="${flat(CREAM)}" stroke-width="5"/>`;
  return out + svgOf(SHAPES[b.shape], paint, accent, disc);
}
/** The rider alone, in the same square. */
export const riderSvg = (ink: string): string => svgOf(RIDER, ink, ink, ink);
function svgOf(shape: (b: Brush) => void, paint: string, accent: string, disc: string): string {
  // (On the disc the shape has two thirds of its width; up is up.)
  const at = ([x, y]: P): string => `${(50 + (x - 0.5) * 66).toFixed(1)} ${(50 - (y - 0.5) * 66).toFixed(1)}`;
  const area = (pts: readonly P[], c: string): string => `<path d="M${pts.map(at).join('L')}z" fill="${c}"/>`;
  const stroke = (pts: readonly P[], w: number, c: string, cap: string): string => `<path d="M${pts.map(at).join('L')}" fill="none" stroke="${c}" stroke-width="${(w * 66).toFixed(1)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
  let out = '';
  shape({
    form: (p) => void (out += area(p, paint)), soft: (p) => void (out += area(soft(p), paint)), mark: (p) => void (out += area(p, accent)), cut: (p) => void (out += area(p, disc)),
    line: (p, w) => void (out += stroke(p, w, paint, 'round')), groove: (p, w) => void (out += stroke(p, w, disc, 'butt')),
  });
  return out;
}
