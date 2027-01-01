// Measures how Rivendell's rooms lie, in the map file and as core/map3d/areas/rivendell-layout.ts lays them, and draws both.
// node native/tools/map3d/layout-rivendell.mjs [folder for before.svg and after.svg] (2 s)
//
// n/e/s/w: `beside` the next cell on the right side; `elsewhere` all others; `wrong` not at all towards the side the exit is on; `long` 8 cells or
// more (along x and y together). Up and down have no side. Ends with 1 when two rooms share a cell or an exit is longer than in the file.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const bundle = async (contents) => {
  const { outputFiles } = await build({ stdin: { contents, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
};
const { readMm2, ROOMS, LAYOUT, measure, TERRAIN } = await bundle(`
  export { readMm2 } from './src/map/mm2'; export { TERRAIN } from './src/map/model';
  export { ROOMS } from './native/core/map3d/areas/rivendell-rooms'; export { LAYOUT } from './native/core/map3d/areas/rivendell-layout';
  export { measure } from './native/tools/map3d/rivendell-measure';`);
const map = await readMm2(new Uint8Array(readFileSync(path.join(ROOT, 'public/map/arda.mm2'))));
const rooms = ROOMS.map(([r]) => r);
const [before, after] = [measure(map, rooms, []), measure(map, rooms, LAYOUT)];
const say = (name, of) => console.log(name.padEnd(34), String(of(before)).padStart(6), String(of(after)).padStart(6));
console.log(''.padEnd(34), 'before', ' after');
say('n/e/s/w beside', (m) => m.beside);
say('n/e/s/w elsewhere', (m) => m.elsewhere);
say('  wrong side', (m) => m.wrong.length);
say('  long', (m) => m.ways.filter((w) => w.d < 4 && w.long >= 8).length);
say('  cells in all', (m) => m.ways.filter((w) => w.d < 4).reduce((n, w) => n + w.long, 0));
say('up/down long', (m) => m.ways.filter((w) => w.d > 3 && w.long >= 8).length);
say('  cells in all', (m) => m.ways.filter((w) => w.d > 3).reduce((n, w) => n + w.long, 0));
say('rooms on a cell already taken', (m) => m.shared.length);
const worse = after.ways.filter((w, i) => w.long > before.ways[i].long);
console.log(`rooms moved ${LAYOUT.length}; exits longer than before ${worse.length}`);
for (const w of worse) console.log('  LONGER', w.said);
for (const w of after.wrong) console.log('  wrong side:', w.said);
for (const w of after.ways.filter((v) => v.long >= 8)) console.log('  long:', w.long, w.said);

const out = process.argv[2];
if (out) {
  const INK = { indoors: '#c9b18a', city: '#e4dccb', road: '#b98d55', field: '#b9cf7d', forest: '#5f8f4e', water: '#5b9bd0', shallow: '#8fc3e0', rapids: '#4a86c2', undefined: '#999' };
  const [X0, X1, Y0, Y1, S] = [368, 403, -29, 9, 34];
  const moved = new Set(LAYOUT.map(([r]) => r));
  for (const [name, m] of [['before', before], ['after', after]]) {
    const px = (x) => (x - X0) * S;
    const py = (y) => (Y1 - y) * S;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${(X1 - X0) * S}" height="${(Y1 - Y0) * S}" font-family="sans-serif"><rect width="100%" height="100%" fill="#28301f"/>`;
    for (const w of m.ways) {
      const [a, b] = [m.at.get(w.from), m.at.get(w.to)];
      const wrong = m.wrong.includes(w);
      s += `<line x1="${px(a[0])}" y1="${py(a[1])}" x2="${px(b[0])}" y2="${py(b[1])}" stroke="${wrong ? '#ff3b30' : w.d > 3 ? '#8f7fe0' : w.long >= 8 ? '#ff9f1c' : '#e8e8e8'}" stroke-width="${w.long > 1 ? 2 : 4}"${w.d > 3 ? ' stroke-dasharray="5 4"' : ''}/>`;
    }
    for (const [r, [x, y]] of m.at) {
      const i = m.index.get(r);
      s += `<rect x="${px(x) - 13}" y="${py(y) - 13}" width="26" height="26" fill="${INK[TERRAIN[map.terrain[i]]] ?? '#999'}" stroke="${moved.has(r) ? '#ff5fa2' : '#222'}" stroke-width="${moved.has(r) ? 2.5 : 1}"/>`;
      map.names[i].replace(/^(The|A|An) /, '').split(' ').slice(0, 3).forEach((word, k) => {
        s += `<text x="${px(x)}" y="${py(y) - 5 + k * 8}" font-size="6.5" text-anchor="middle">${word.slice(0, 8).replace('&', '&amp;')}</text>`;
      });
    }
    writeFileSync(path.join(out, `${name}.svg`), `${s}</svg>`);
  }
}
process.exit(worse.length || after.shared.length ? 1 : 0);
