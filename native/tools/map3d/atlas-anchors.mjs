// Writes core/map3d/atlas-anchors.ts: rooms that everybody's map has and whose
// land is known, by MUME's number and by a hash of their name and text.
//
//   node tools/map3d/atlas-anchors.mjs
//
// 1. BY_HAND: stretches of the bundled map (public/map/arda.mm2) where the names alone lead astray.
//    Coordinates are used here only, to point the rooms out; the app never sees them.
// 2. From the atlas that comes of it, some rooms well inside each land, far from one
//    another, so that a map without areas, or with half of the rooms, finds its lands too.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const out = join(root, 'native/core/map3d/atlas-anchors.ts');
/** Land, x0, y0, x1, y1, how many rooms (60), terrains (all). */
const FIELD = [3, 12, 5, 11, 8, 7];
const BY_HAND = [
  ['aman', 26, -120, 56, -102],
  ['havens', 36, -98, 58, -88, 40],
  ['ainur', -14, -110, 4, -94],
  ['lhun', 36, -60, 50, -46],
  ['lhun', 44, -68, 52, -58],
  ['lhun', 60, -78, 66, -50],
  ['tower-hills', 88, -56, 100, -45, 20],
  ['bree', 199, -78, 212, -66, 40],
  ['north-downs', 210, -58, 220, -31, 50],
  ['south-downs', 203, -128, 210, -117, 40],
  ['weathertop', 260, -66, 285, -50, 40],
  ['lone-lands', 262, -84, 275, -70, 40, FIELD],
  ['trollshaws', 325, -84, 338, -68, 50],
  ['swanfleet', 246, -172, 259, -160, 50],
  ['minhiriath', 212, -152, 230, -140, 30],
  ['enedwaith', 262, -186, 311, -179, 80],
  ['ost-in-edhil', 285, -210, 296, -195, 40],
  ['dunland', 311, -242, 322, -200, 140],
  ['fangorn', 345, -240, 368, -205, 60, [4]],
  ['rohan', 343, -248, 362, -233, 60, FIELD],
  ['wold', 380, -196, 390, -176, 60, FIELD],
  ['wold', 390, -176, 446, -170, 80, FIELD],
  ['dimrill-dale', 380, -172, 388, -158, 40, [6]],
  ['anduin', 449, -176, 463, -140, 90, FIELD],
  ['anduin', 446, -146, 470, -118, 120],
  ['anduin', 474, -72, 492, -54, 80],
  ['dol-guldur', 486, -172, 530, -132, 260],
];
const [MANY, INSIDE] = [60, 28];

const dir = mkdtempSync(join(tmpdir(), 'atlas-'));
const bundle = async () => {
  const file = join(dir, `b${Math.random().toString(36).slice(2)}.cjs`);
  await build({
    stdin: { contents: `export * from './src/map/mm2.ts'; export { nameDescHash } from './src/map/model.ts'; export { buildWorld } from './native/core/map3d/world.ts'; export * from './native/core/map3d/atlas.ts';`, resolveDir: root, loader: 'ts' },
    bundle: true, platform: 'node', format: 'cjs', outfile: file, logLevel: 'error',
  });
  return createRequire(import.meta.url)(file);
};
let L = await bundle();
const map = await L.readMm2(new Uint8Array(readFileSync(join(root, 'public/map/arda.mm2'))));
const hash = (r) => L.nameDescHash(map.names[r], map.descs[r]);
const alone = (r) => map.byNameDesc.get(hash(r))?.length === 1;
const all = new Map();
/** `many` of the rooms, each as far as can be from those before it. */
const spread = (rooms, many) => {
  const far = rooms.map(() => Infinity);
  const took = [];
  for (let at = 0; took.length < Math.min(many, rooms.length); ) {
    took.push(rooms[at]);
    const [x, y] = [map.x[rooms[at]], map.y[rooms[at]]];
    rooms.forEach((r, i) => (far[i] = Math.min(far[i], (map.x[r] - x) ** 2 + (map.y[r] - y) ** 2)));
    at = far.indexOf(Math.max(...far));
    if (far[at] === 0) break;
  }
  return took;
};
const write = () => {
  const by = {};
  for (const [r, land] of [...all].sort((a, b) => a[0] - b[0])) (by[land] ??= []).push(`${map.serverId[r] ? map.serverId[r].toString(36) : ''}:${hash(r).toString(36)}`);
  const lines = L.LANDS.filter((l) => by[l.id]).map((l) => `  '${l.id}': '${by[l.id].join(' ')}',`);
  writeFileSync(out, `// Made by tools/map3d/atlas-anchors.mjs, not by hand: rooms whose land is known.\n// \`number:hash\` in base 36: MUME's number for the room ('' where the map has none), and nameDescHash of it.\n\nexport const ANCHORS: Readonly<Record<string, string>> = {\n${lines.join('\n')}\n};\n`);
};
for (const [land, x0, y0, x1, y1, many = MANY, on] of BY_HAND) {
  const rooms = [];
  for (let r = 0; r < map.roomCount; r++) {
    if (map.x[r] >= x0 && map.x[r] <= x1 && map.y[r] >= y0 && map.y[r] <= y1 && map.z[r] === 0 && (!on || on.includes(map.terrain[r])) && (map.serverId[r] || alone(r))) rooms.push(r);
  }
  for (const r of spread(rooms, many)) if (!all.has(r)) all.set(r, land);
}
write();
const hand = all.size;
L = await bundle();
const a = L.buildWorld(map).atlas;
L.LANDS.forEach((l, i) => {
  if (i < L.PLAINS) return;
  const rooms = [];
  for (let r = 0; r < map.roomCount; r++) if (a.land[r] === i && a.blend[r] < 0.02 && a.sure[r] > 0.6 && alone(r) && !all.has(r)) rooms.push(r);
  for (const r of spread(rooms, INSIDE)) all.set(r, l.id);
});
write();
rmSync(dir, { recursive: true });
console.log(`${hand} by hand, ${all.size} in all, ${readFileSync(out).length} bytes`);
