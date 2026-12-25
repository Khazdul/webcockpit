// Whether each land's ground is told from land without rooms (grey), and its roads from its ground: node native/tools/map3d/lands.mjs <out>
//
// By day, at night and in fog, over the 45 lands of the atlas: distances in CIE Lab, where 2 is just seen (page.ts `lands`). Ends with 1
// when one is under the least there is to be.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The least there is to be, day, night and fog: from the grey, and of a road. */
const LEAST = { day: [13, 17], night: [4, 9], fog: [6, 5.5] };
const SKY = { day: {}, night: { sun: -1, day: 0, moon: 0.6, moonU: 0.4 }, fog: { fog: '-' } };
const [out] = process.argv.slice(2);
const times = Object.keys(LEAST);
writeFileSync(join(out, 'lands.shots.json'), JSON.stringify(times.map((name) => ({ name, lands: true, sky: SKY[name], w: 900, h: 600, dpr: 1, yaw: 0, tokens: false, px: 64, at: [217, -83] }))));
execFileSync('node', [join(import.meta.dirname, 'look.mjs'), out, join(out, 'lands.shots.json')], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1e8 });
const all = times.map((t) => JSON.parse(readFileSync(join(out, `${t}.json`), 'utf8')));
let bad = 0;
const say = (v, least) => (v === null ? '-'.padStart(7) : `${v.toFixed(1)}${v < least ? (bad++, '!') : ' '}`.padStart(7));
console.log(`${'from the grey, of the road'.padEnd(28)}${times.map((t) => t.padStart(14)).join('')}   light`);
all[0].forEach(({ land, light }, i) => console.log(`${land.padEnd(28)}${times.map((t, k) => say(all[k][i].grey, LEAST[t][0]) + say(all[k][i].road, LEAST[t][1])).join('')}   ${light?.toFixed(0) ?? '-'}`));
process.exit(bad ? 1 : 0);
