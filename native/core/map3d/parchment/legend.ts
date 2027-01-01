// What the signs and the lines mean, written where the sheet is empty: a
// square of its own beside the title and the rose, read as one comes near. Pure.

import { riderSvg } from '../badges';
import { SIGN_AT, type SignName } from './pen';
import { TONE } from './signs';

/** Its picture, px; the lines of words and what stands before them. */
export const LEGEND = { w: 1120, h: 800 } as const;
const HEAD = 104;
const [ROW, COL] = [53, 270];
/** Lines of the map, not drawings: each as it is drawn there. */
type Stroke = 'wall' | 'door' | 'secret' | 'road' | 'climb' | 'fall' | 'harm' | 'odd' | 'rider';
const TONES: Partial<Record<SignName, number>> = { skull: TONE.red, crown: TONE.red, claws: TONE.red, attention: TONE.red, drop: TONE.water, herb: TONE.herb };
/** In columns, from the top. A third word: its ink, where it is not its own. */
const WORDS: readonly (readonly [SignName | Stroke, string, (keyof typeof TONE)?])[] = [
  ['guild', 'Guild'], ['mage', 'Mages'], ['cleric', 'Clerics'], ['warrior', 'Warriors'], ['ranger', 'Rangers'], ['scout', 'Scouts'], ['bed', 'Inn'], ['purse', 'Shop'], ['sword', 'Weapons'], ['shield', 'Armour'],
  ['mug', 'Food for sale'], ['paw', 'Pet shop'], ['horseshoe', 'Mounts'], ['wheel', 'Coach'], ['boat', 'Boat or ferry'], ['letter', 'Mail'], ['key', 'Key'], ['chest', 'Treasure'], ['drop', 'Water'], ['herb', 'Herbs'],
  ['apple', 'Food'], ['helm', 'Gear'], ['rune', 'Words'], ['quest', 'Quest'], ['claws', 'Attacks on sight'], ['crown', 'Elite'], ['attention', 'Take care'], ['skull', 'Death trap'], ['wall', 'Wall'], ['door', 'Door'],
  ['secret', 'Hidden door'], ['road', 'Road, trail'], ['climb', 'Climb'], ['fall', 'Fall'], ['harm', 'Hurts'], ['odd', 'Leads astray'], ['stair', 'Stairs up'], ['flight', 'Stairs down'], ['ladder', 'Up'], ['shaft', 'Down'], ['perch', 'Up a tree'], ['mouth', 'Into a cave'], ['stair', 'Hidden, up', 'hidden'], ['flight', 'Hidden, down', 'hidden'], ['flight', 'Harmful way', 'red'], ['rider', 'No mounts'],
];
const LINES = 12;
const left = (i: number): number => 62 + Math.floor(i / LINES) * COL;
const base = (i: number): number => HEAD + 34 + (i % LINES) * ROW;

/** The signs: square of the sheet of drawings, the ink (TONE), and the middle and half size in parts of the picture (y down). */
export const legendSigns = WORDS.flatMap(([sign, , ink], i) => (sign in SIGN_AT ? [{ cell: SIGN_AT[sign as SignName], tone: ink ? TONE[ink] : (TONES[sign as SignName] ?? TONE.ink), x: (left(i) + 4) / LEGEND.w, y: (base(i) - 9) / LEGEND.h, w: 21 / LEGEND.w, h: 21 / LEGEND.h }] : []));

export function legendSvg(): string {
  const text = (x: number, y: number, size: number, font: string, words: string, anchor = 'middle'): string => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="#fff" font-family="${font}" font-weight="700" font-size="${size}">${words}</text>`;
  const box = (x: number, y: number, w: number, h: number, fill = '#fff'): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const RED = '#7a1a10';
  const lines: Record<Stroke, (x: number, y: number) => string> = {
    wall: (x, y) => box(x, y - 3, 44, 5),
    door: (x, y) => box(x, y - 3, 44, 5) + box(x + 9, y - 9, 26, 17, RED) + box(x + 13, y - 5, 18, 9, '#b0705a'),
    secret: (x, y) => [0, 12, 24, 36].map((k) => box(x + k, y - 3, 8, 6, RED)).join(''),
    road: (x, y) => box(x, y - 7, 22, 15, '#dcb078') + box(x, y - 9, 22, 2.5) + box(x, y + 7, 22, 2.5) + box(x + 26, y - 2, 7, 4) + box(x + 37, y - 2, 7, 4),
    climb: (x, y) => [2, 11, 20, 29, 38].map((k) => box(x + k, y - 8, 3.5, 16)).join(''),
    fall: (x, y) => box(x, y - 9, 44, 4, RED) + [2, 11, 20, 29, 38].map((k, i) => box(x + k, y - 9, 3.5, i % 2 ? 11 : 19, RED)).join(''),
    harm: (x, y) => [0, 15, 30].map((k) => [14, 10, 6, 2].map((w, i) => box(x + k + 7 - w / 2, y - 9 + i * 4.5, w, 4.5, RED)).join('')).join(''),
    odd: (x, y) => [6, 22, 38].map((k) => box(x + k - 3.5, y - 6, 7, 2.5) + box(x + k - 3.5, y + 3.5, 7, 2.5) + box(x + k - 6, y - 3.5, 2.5, 7) + box(x + k + 3.5, y - 3.5, 2.5, 7)).join(''),
    rider: (x, y) => `<g transform="translate(${x + 22 - 32} ${y - 32}) scale(0.64)">${riderSvg(RED)}</g>`,
  };
  const rows = WORDS.map(([sign, w], i) => text(left(i) + 38, base(i), 28, 'Cormorant Garamond', w, 'start') + (sign in SIGN_AT ? '' : lines[sign as Stroke](left(i) - 19, base(i) - 9)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LEGEND.w}" height="${LEGEND.h}">${text(LEGEND.w / 2, 70, 38, 'Cinzel', 'What the signs say')}${rows.join('')}</svg>`;
}
