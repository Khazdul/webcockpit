// Whether the picture jumps as one zooms: node native/tools/map3d/steps.mjs <out> [places.json]
//
// Each place is drawn from near to far and back, 2.5 % at a time, on a screen of 1 and of 2 dots a CSS px, with nothing on top of
// the land. What changes little by little changes a little at each of them; what is switched changes all at one. Says where a
// change stands out from those beside it, and ends with 1 when there is one.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** So much more than the changes beside it, of 255: over the whole picture, in the 5 % of it that changes most, and small spots of a thousand that became others. */
const MEAN = 2, MOST = 6, BITS = 20;
/** So many dots of a thousand may be others on the way back (water has moved on). */
const AGAIN = 40;
const [out, list] = process.argv.slice(2);
const at = (name, where, sky = { sun: 0.45, day: 1 }) => ({ name, at: where, sky });
const places = list ? JSON.parse(readFileSync(list, 'utf8')) : [at('bree', 'Prancing Pony'), at('hobbiton', [156, -66]), at('lorien', '#13999'), at('rivendell', [388, -20]), at('fornost', 'Fornost'), at('wood', [530, -76]), at('pines', '#4846'),
  at('night', 'Prancing Pony', { sun: -1, day: 0, moon: 0.6 }), at('snow', 'Prancing Pony', { sun: 0.45, day: 1, weather: '*' }), at('moria', 'Chamber of Mazarbul', { place: 'cave' })];
const zooms = [];
for (let px = 210; px > 3; px /= 1.025) zooms.push(+px.toFixed(3));
zooms.push(...[...zooms].reverse());
const shots = places.flatMap((p) => [1, 2].map((dpr) => ({ yaw: 0.6, tilt: 0, w: 900, h: 600, bare: true, grid: false, ties: 'off', ...p, name: `${p.name}-${dpr}`, px: 210, dpr, zooms })));
writeFileSync(join(out, 'steps.json'), JSON.stringify(shots));
execFileSync('node', [join(import.meta.dirname, 'look.mjs'), out, join(out, 'steps.json')], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1e8 });
const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
let bad = 0;
for (const { name } of shots) {
  const l = JSON.parse(readFileSync(join(out, `${name}.json`), 'utf8'));
  const over = (k, i) => l[i][k] - mid([-4, -3, -2, -1, 1, 2, 3, 4].map((d) => l[i + d]?.[k]).filter((v) => v !== undefined));
  const said = [];
  for (let i = 1; i < l.length; i++) {
    const [mean, most, bits] = ['mean', 'most', 'bits'].map((k) => over(k, i));
    if (mean > MEAN || most > MOST || bits > BITS) said.push(`${l[i - 1].px.toFixed(1)}>${l[i].px.toFixed(1)}: ${mean.toFixed(1)}/${most.toFixed(0)}/${bits.toFixed(0)}`);
  }
  for (const { px, again } of l) if (again > AGAIN) said.push(`${px} is another when come back to: ${again.toFixed(0)}`);
  bad += said.length;
  console.log(`${name}: ${said.length ? said.join('  ') : 'no step'}`);
}
process.exit(bad ? 1 : 0);
