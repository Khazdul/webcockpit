// Writes core/map3d/areas/known.ts: every room of the places with a map of their own as the bundled map has it (the file's
// number, name and text, terrain), and where it lies on the place's map (areas/<place>-layout.ts). To be run when the bundled
// map or a layout is a new one; tests/recognise.test.ts says when.
//
//   node tools/map3d/known.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const out = join(root, 'native/core/map3d/areas/known.ts');
const js = (await build({
  stdin: { contents: `export { readMm2 } from './src/map/mm2.ts'; export { roomHash } from './src/map/model.ts'; export { PLACES, areasSlowly } from './native/core/map3d/areas.ts'; export { whole } from './native/core/map3d/slow.ts'; export { writeKnown } from './native/core/map3d/recognise.ts';
${['bree', 'moria', 'rivendell'].map((n) => `export { LAYOUT as ${n} } from './native/core/map3d/areas/${n}-layout.ts';`).join('\n')}`, resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', write: false, logLevel: 'error',
})).outputFiles[0].text;
const L = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const map = await L.readMm2(new Uint8Array(readFileSync(join(root, 'public/map/arda.mm2'))));
// (Found by how they hang together, not by the table that is there.)
const { list } = L.whole(L.areasSlowly(map, L.PLACES.map((p) => ({ ...p, known: '' }))));
const lines = list.map(({ place, rooms }) => {
  if (rooms.length !== place.rooms) console.log(`${place.id}: ${rooms.length} rooms, ${place.rooms} in areas/${place.id}.ts`);
  const put = new Map(L[place.id].map(([e, x, y]) => [e, [x, y]]));
  const all = rooms.map((r) => { const [x, y] = put.get(map.extId[r]) ?? [map.x[r], map.y[r]]; return { number: map.extId[r], hash: L.roomHash(map, r), terrain: map.terrain[r], x, y, z: map.z[r] }; });
  return `  ${place.id}: '${L.writeKnown(all)}',`;
});
writeFileSync(out, `// Made by tools/map3d/known.mjs, not by hand: every room of the places with a map of their own (../recognise.ts reads it).\n// \`number.hash.terrain.x.y.z\` in base 36.\n\nexport const KNOWN = {\n${lines.join('\n')}\n} as const;\n`);
console.log(`${out}: ${readFileSync(out).length} bytes`);
