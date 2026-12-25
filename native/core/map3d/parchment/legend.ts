// What the signs mean, written where the sheet is empty: a square of its own
// beside the title and the rose, read as one comes near. Pure.

import { SIGN_AT, type SignName } from './pen';

/** Its picture, px; the lines of words and what stands before them. */
export const LEGEND = { w: 1120, h: 640 } as const;
const HEAD = 104;
const [ROW, COL] = [53, 270];
const RED = new Set<SignName>(['skull', 'crown', 'claws', 'attention']);
/** In columns, from the top. */
const WORDS: readonly (readonly [SignName, string])[] = [
  ['guild', 'Guild'], ['mage', 'Mages'], ['cleric', 'Clerics'], ['warrior', 'Warriors'], ['ranger', 'Rangers'], ['scout', 'Scouts'], ['bed', 'Inn'], ['purse', 'Shop'], ['sword', 'Weapons'],
  ['shield', 'Armour'], ['mug', 'Food for sale'], ['paw', 'Pet shop'], ['horseshoe', 'Mounts'], ['wheel', 'Coach'], ['boat', 'Boat or ferry'], ['letter', 'Mail'], ['key', 'Key'], ['chest', 'Treasure'],
  ['drop', 'Water'], ['herb', 'Herbs'], ['apple', 'Food'], ['helm', 'Gear'], ['rune', 'Words'], ['quest', 'Quest'], ['claws', 'Attacks on sight'], ['crown', 'Elite'], ['attention', 'Take care'],
  ['skull', 'Death trap'], ['stair', 'Stairs up'], ['flight', 'Stairs down'], ['ladder', 'Up'], ['shaft', 'Down'], ['perch', 'Up a tree'], ['mouth', 'Into a cave'],
];
const LINES = 9;
const left = (i: number): number => 62 + Math.floor(i / LINES) * COL;
const base = (i: number): number => HEAD + 34 + (i % LINES) * ROW;

/** The signs: square of the sheet of drawings, whether it is red, and the middle and half size in parts of the picture (y down). */
export const legendSigns = WORDS.map(([sign, _], i) => ({ cell: SIGN_AT[sign], red: RED.has(sign), x: (left(i) + 4) / LEGEND.w, y: (base(i) - 9) / LEGEND.h, w: 21 / LEGEND.w, h: 21 / LEGEND.h }));

export function legendSvg(): string {
  const text = (x: number, y: number, size: number, font: string, words: string, anchor = 'middle'): string => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="#fff" font-family="${font}" font-weight="700" font-size="${size}">${words}</text>`;
  const rows = WORDS.map(([, w], i) => text(left(i) + 38, base(i), 28, 'Cormorant Garamond', w, 'start'));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LEGEND.w}" height="${LEGEND.h}">${text(LEGEND.w / 2, 70, 38, 'Cinzel', 'What the signs say')}${rows.join('')}</svg>`;
}
