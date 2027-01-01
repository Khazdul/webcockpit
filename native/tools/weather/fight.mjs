// A fight's text beside the sky, for sky-sheet.mjs: node fight.mjs <seconds> [how often a line is a long one] [seed]. A new line or some every half second to two, of every
// length, a long one now and then, a page of text once, and still moments; the moon in the middle of where they end. How light the moon, the
// sky beside the lines and a star's place are goes with it (`levels`, core/sky2/check.ts).
const [long = '120', often = '0.1', seed0 = '5'] = process.argv.slice(2);
const S = +long, W = 1716, H = 1056, ROW = 18, ROWS = 55, CELL = 10;
let seed = +seed0;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lines = Array.from({ length: ROWS }, () => 20 + 30 * R());
const texts = [];
const now = () => lines.slice(-ROWS).flatMap((n, i) => [i * ROW + 9, Math.round(n * CELL)]);
texts.push([S + 20, now()]);
for (let t = 0.5; t < S; t += R() < 0.12 ? 4 + 5 * R() : 0.4 + 1.6 * R()) {
  const page = t > S * 0.6 && !texts.page ? (texts.page = 12) : 1 + Math.floor(3 * R());
  for (let i = 0; i < page; i++) lines.push(R() < 0.2 ? 0 : R() < +often ? 78 + 32 * R() : 24 + 50 * R());
  texts.push([S - t, now()]);
}
const at = { size: [W, H], after: S + 24, scale: 1, seed: 7, texts: [...texts] };
const of = { moon: 'moon', left: [860, 200, 60, 60], beside: [1000, 300, 60, 60], land: [900, 820, 60, 60] };
const MOON = { moonUp: true, moonPhase: 0.9 };
const shot = (state, place = { kind: 'heights' }) => ({ ...at, state, place, without: ['clouds'], levels: { every: 1, seconds: S, of } });
// And a login, as the app has it: short lines, then what it asks of the game, two lines right across the moon, that go up with the next ones and stay.
const row = (n) => Math.round(n * CELL), low = Array.from({ length: ROWS }, (_, i) => row(18 + 7 * (i % 5)));
const after = (n) => low.map((x, i) => (i === ROWS - 48 - n || i === ROWS - 47 - n ? (i === ROWS - 48 - n ? row(118) : row(96)) : x)).flatMap((x, i) => [i * ROW + 9, x]);
const login = { ...shot({ weather: ' ', clock: 'night', ...MOON, moonU: 0.65 }), texts: [[S + 20, low.flatMap((x, i) => [i * ROW + 9, x])], ...[-6, -4, -3, 0, 1].map((n, i) => [S - 10 - 4 * i, after(n)])] };
console.log(JSON.stringify({ 'fight-night': shot({ weather: ' ', clock: 'night', ...MOON, moonU: 0.65 }), login, 'fight-day': shot({ weather: '~', clock: 'day', sunU: 0.4 }) }));
