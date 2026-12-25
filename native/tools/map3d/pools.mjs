// The light under fireflies only ever adds: places at night, each moment drawn with it and without (page.ts `poolsAt`). It fails where a dot is
// darker for it (by more than the rounding), or where the light has an edge on even land: a hole in it looks like a shadow.
// node native/tools/map3d/pools.mjs [folder for pictures of the light alone, six times over]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const out = process.argv[2] ? path.resolve(process.argv[2]) : mkdtempSync(path.join(tmpdir(), 'pools-'));
// Where nothing stands before the light: grey land without rooms, rooms by a river, its water, Lorien, rapids. (The first two had holes.)
const PLACES = { grey: [463.5, -165.5], bank: [462.5, -149.5], river: [452.5, -146.5], water: [449.5, -157.5], shore: [448.5, -141.5], lorien: [437, -165], rapids: '#6139' };
const shots = Object.entries(PLACES).map(([name, at]) => ({ name, style: 'land', at, px: 170, bare: true, grid: false, w: 330, h: 300, dpr: 1, yaw: 0.5, tilt: -0.25, sky: { sun: -1, day: 0, moon: 0.6, moonU: 0.35 }, pools: Array.from({ length: 16 }, (_, i) => 5000 + 7 * i) }));
const list = path.join(out, 'pools.json');
writeFileSync(list, JSON.stringify(shots));
const said = execFileSync('node', [path.join(import.meta.dirname, 'look.mjs'), out, list], { stdio: ['ignore', 'pipe', 'inherit'] }).toString();
let [bad, lit] = [0, 0];
for (const { name } of shots) {
  const p = JSON.parse(said.split('\n').find((l) => l.startsWith(`${name} {`))?.slice(name.length) ?? '{}').pools;
  const wrong = !p || p.darker > 1 || p.edge > 9;
  bad += wrong ? 1 : 0;
  lit += p?.lighter ?? 0;
  console.log(wrong ? 'BAD' : 'ok ', name, JSON.stringify(p));
}
if (!lit) console.log('BAD nothing was lit at all');
if (!process.argv[2]) rmSync(out, { recursive: true });
process.exit(bad || !lit ? 1 : 0);
