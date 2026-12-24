// Thin lines in the light of windows and lamps: node native/tools/map3d/streaks.mjs <out> [shots.json]
//
// Each place is drawn early in the night and late, when some houses have gone to bed. One picture over the other is how
// much darker each dot has become: that goes over softly, whatever the ground is, so a thin line in it is a fault.
// Says for each place how many dots of a thousand lie on such lines, and ends with 1 when a place has too many.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MOST = 3; // (1.2 at most as it should be, with snow in the air; 6 and more with the fault it was made for)
const [out, list] = process.argv.slice(2);
const at = (name, where, more = {}, w = 'none') => ({ name, style: 'land', at: where, px: 170, yaw: 0.6, tilt: 0, w: 1100, h: 800, ...more, sky: { sun: -1, day: 0, moon: 0.6, ...(w === 'none' ? {} : { weather: w }) } });
const places = list ? JSON.parse(readFileSync(list, 'utf8')) : [at('cobbles', 'Prancing Pony'), at('grass', [156, -66]), at('snow', 'Prancing Pony', {}, '*'), at('rain', 'Prancing Pony', {}, "'")];
const HOURS = [0, 0.5, 0.65];
const shots = places.flatMap((p) => HOURS.map((late) => ({ ...p, name: `${p.name}-${late * 100}`, sky: { ...p.sky, late } })));
writeFileSync(join(out, 'streaks.json'), JSON.stringify(shots));
execFileSync('node', [join(import.meta.dirname, 'look.mjs'), out, join(out, 'streaks.json')], { stdio: 'inherit' });
let bad = false;
for (const p of places)
  for (const late of HOURS.slice(1)) {
    const [a, b] = [0, late].map((l) => join(out, `${p.name}-${l * 100}.png`));
    const share = +execFileSync('magick', [
      '(', b, '-colorspace', 'gray', '-blur', '0x0.8', '-evaluate', 'multiply', '0.7', ')', '(', a, '-colorspace', 'gray', '-blur', '0x0.8', '-evaluate', 'add', '0.5%', ')',
      '-compose', 'DivideSrc', '-composite', '(', '+clone', '-morphology', 'Close', 'Disk:4', ')', '-compose', 'Difference', '-composite', '-threshold', '14%', '-format', '%[fx:1000*mean]', 'info:',
    ]).toString();
    if (share > MOST) bad = true;
    console.log(`${p.name} ${late}: ${share.toFixed(2)}${share > MOST ? '  LINES' : ''}`);
  }
process.exit(bad ? 1 : 0);
