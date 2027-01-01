// The signs that stand on the map (render/over.ts) and in the cards over
// it: the player's pins, the end of a way, and where a way changes level.
// In a box of 64; a pin's point is at 32, 60. No names in them (defs), so
// that they can be put into any picture.

/** 24 × 24, filled. */
const GLYPH: Record<string, string> = {
  note: '<circle cx="12" cy="12" r="4.6"/>',
  star: '<path d="M12 2.6l2.9 6.2 6.7.8-5 4.6 1.4 6.7-6-3.4-6 3.4 1.4-6.7-5-4.6 6.7-.8z"/>',
  flag: '<path d="M5.6 2.8h2.2v18.4H5.6zM8.9 3.8c4-2 6.600 1.800 10.900-.2l-2.700 5 2.700 4.800c-4.300 2-6.900-1.800-10.900.2z"/>',
  danger: '<path fill-rule="evenodd" d="M12 2.400c-5.200 0-8.800 3.500-8.800 8.200 0 3 1.500 5 3.400 6.200v3.200c0 .9.600 1.500 1.500 1.500h7.800c.9 0 1.500-.6 1.500-1.500v-3.200c1.900-1.200 3.400-3.200 3.400-6.200 0-4.700-3.600-8.200-8.800-8.200zM8.500 9a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600zm7 0a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600zM12 14.300l1.300 2.500h-2.600z"/>',
  chest: '<path fill-rule="evenodd" d="M6.500 4.500h11c2.500 0 4 1.800 4 4.300v2h-7.200V9.600H9.700v1.200H2.500v-2c0-2.500 1.500-4.300 4-4.300zM2.500 12.200h7.200v2.600h4.600v-2.600h7.200v7.300h-19zM11.200 11h1.600v2.400h-1.600z"/>',
  herb: '<path d="M20.500 3.200c-9.300-.4-15.300 3.400-15.300 9.600 0 1.500.4 2.800 1.100 3.900l-2.900 3 1.600 1.600 3-3c1.100.6 2.400.9 3.700.9 6.500 0 9.700-6.700 8.800-16zM8.600 15.800c2-3.400 4.500-5.700 7.700-7.300-2.700 2.200-4.700 4.700-6.400 8z"/>',
  home: '<path d="M12 2.800l10 8.700-1.500 1.700-1.700-1.500v9.100h-5v-5.900h-3.600v5.900h-5v-9.100l-1.700 1.500L2 11.500z"/>',
  person: '<path d="M12 2.800a4.600 4.600 0 1 1 0 9.200 4.600 4.600 0 0 1 0-9.200zM3.400 21.200c0-5 3.500-7.800 8.600-7.800s8.600 2.800 8.600 7.800z"/>',
};
const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const tone = (c: number, to: number, t: number): string => css([16, 8, 0].reduce((a, s) => a | (Math.round(((c >> s) & 255) * (1 - t) + ((to >> s) & 255) * t) << s), 0));
const DROP = 'M32 61C26.500 50.500 13 41 13 25.500a19 19 0 0 1 38 0C51 41 37.500 50.500 32 61z';

/** A pin of `kind`: a waxed seal in iron on its point. */
export function pinMark(kind: string, color: number): string {
  return (
    `<path d="${DROP}" transform="translate(0 1.500)" fill="#000" opacity=".4" stroke="#000" stroke-width="4"/>` +
    `<path d="${DROP}" fill="${tone(color, 0x140c06, 0.72)}" stroke="#140d07" stroke-width="3"/>` +
    `<circle cx="32" cy="25.500" r="16.500" fill="${tone(color, 0x2a1606, 0.16)}"/>` +
    `<path d="M15.500 25.500a16.500 16.500 0 0 1 33 0c-4-7.500-10-10.500-16.500-10.500s-12.500 3-16.500 10.500z" fill="${tone(color, 0xffffff, 0.34)}" opacity=".62"/>` +
    `<g transform="translate(20.200 13.700) scale(.984)" fill="#1b1006">${GLYPH[kind] ?? GLYPH.note}</g>`
  );
}
/** The end of the way. */
const GOAL =
  '<path d="M32 61C24 48 10.500 40.500 10.500 24.500a21.500 21.500 0 0 1 43 0C53.500 40.500 40 48 32 61z" transform="translate(0 1)" fill="#000" opacity=".45" stroke="#000" stroke-width="3"/>' +
  '<path d="M32 60C24.500 47.500 12 39.500 12 24.500a20 20 0 0 1 40 0C52 39.500 39.500 47.500 32 60z" fill="#f6c04f" stroke="#2a1604" stroke-width="3"/>' +
  '<path d="M15.500 23a16.500 16.500 0 0 1 33 0c-4-7-10-9.500-16.500-9.500S19.500 16 15.500 23z" fill="#fff3cf" opacity=".6"/>' +
  '<circle cx="32" cy="24.500" r="9" fill="#2a1604"/><circle cx="32" cy="24.500" r="4.600" fill="#fff1c4"/>';
const level = (up: boolean): string =>
  '<circle cx="32" cy="33" r="25" fill="#000" opacity=".4"/><circle cx="32" cy="32" r="23.500" fill="#1d1309" stroke="#f0b84f" stroke-width="3.400"/>' +
  `<path d="${up ? 'M32 17l12.500 17.500h-8V46h-9V34.500h-8z' : 'M32 47l12.500-17.500h-8V18h-9v11.500h-8z'}" fill="#ffd98a"/>`;

/** A room that a search found (render/over.ts draws the same on the flat map). */
export const FOUND_INK = 0x46ecd2;
const FOUND = '<circle cx="32" cy="32" r="29" fill="#021613" opacity="0.4"/><circle cx="32" cy="32" r="22" fill="#021613" opacity="0.45"/><circle cx="32" cy="32" r="19" fill="none" stroke="#46ecd2" stroke-width="8"/>';
/** The one that is pointed at, where a room is too small for a ring round it. */
const LIT = '<circle cx="32" cy="32" r="31" fill="#ffc94d" opacity="0.3"/><circle cx="32" cy="32" r="25" fill="#1b1006" opacity="0.9"/><circle cx="32" cy="32" r="20.500" fill="#ffc94d"/><circle cx="32" cy="32" r="7.500" fill="#1b1006"/>';
/** One that the player has marked. */
export const TICK = 'M20 33.500l8.500 8.500 16-18';
const KEPT = `<circle cx="32" cy="32" r="31" fill="#46ecd2" opacity="0.28"/><circle cx="32" cy="32" r="27" fill="#021613" opacity="0.9"/><circle cx="32" cy="32" r="22.500" fill="#46ecd2"/><path d="${TICK}" fill="none" stroke="#04201c" stroke-width="6.500" stroke-linecap="round" stroke-linejoin="round"/>`;

/** `goal`, `up`, `down`, `found`, `lit`, `kept`, or a pin as `kind|colour`. */
export function signMark(name: string): string {
  if (name === 'goal') return GOAL;
  if (name === 'found') return FOUND;
  if (name === 'kept') return KEPT;
  if (name === 'lit') return LIT;
  if (name === 'up' || name === 'down') return level(name === 'up');
  const [kind, color] = name.split('|');
  return pinMark(kind!, Number(color));
}
export const signSvg = (name: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">${signMark(name)}</svg>`;
