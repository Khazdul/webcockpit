// Measures how Bree lies: as the map file has it, and by core/map3d/areas/bree-layout.ts.
//   node native/tools/map3d/layout-bree.mjs [folder for before.png and after.png]   (a second or two; fails when the layout breaks a rule)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '../../..');
/** The ways between the town and the land, by the file's room numbers: inside, outside. */
const GATES = [[117064, 117063], [117096, 117097]];
const INN = 117079;
const STEP = [[0, 1], [0, -1], [1, 0], [-1, 0]]; // n, s, e, w (DIR)
const NAMES = 'nsewud?';

/** The town's rooms: all that hangs together with the inn when the two gates are shut. File number to index. */
export function breeOf(map) {
  const at = new Map(Array.from(map.extId, (e, i) => [e, i]));
  const shut = new Set(GATES.flatMap(([a, b]) => [`${at.get(a)} ${at.get(b)}`, `${at.get(b)} ${at.get(a)}`]));
  const seen = new Set([at.get(INN)]);
  for (const r of seen)
    for (let s = r * 7; s < r * 7 + 7; s++) {
      for (const t of map.outTo.subarray(map.outStart[s], map.outStart[s + 1])) if (!shut.has(`${r} ${t}`)) seen.add(t);
      for (const t of map.inFrom.subarray(map.inStart[s], map.inStart[s + 1])) if (!shut.has(`${r} ${t}`)) seen.add(t);
    }
  return new Map([...seen].map((i) => [map.extId[i], i]));
}

/** Where each room lies: `moved` over the file's own places. File number to [x, y]. */
export function placesOf(map, rooms, moved = []) {
  const places = new Map([...rooms].map(([e, i]) => [e, [map.x[i], map.y[i]]]));
  for (const [e, x, y] of moved) places.set(e, [x, y]);
  return places;
}

/** Every exit inside the town with how it is drawn. `off`: behind (on the wrong side), aslant (more to a side than ahead), or ''. */
export function exitsOf(map, rooms, places) {
  const out = [];
  for (const [e, i] of rooms)
    for (let d = 0; d < 6; d++)
      for (const t of map.outTo.subarray(map.outStart[i * 7 + d], map.outStart[i * 7 + d + 1])) {
        const to = map.extId[t];
        if (!rooms.has(to)) continue;
        const [[ax, ay], [bx, by]] = [places.get(e), places.get(to)];
        const [dx, dy] = [bx - ax, by - ay];
        const [sx, sy] = STEP[d] ?? [0, 0];
        const [ahead, aside] = [dx * sx + dy * sy, Math.abs(dx * sy) + Math.abs(dy * sx)];
        const off = d > 3 ? '' : ahead <= 0 ? 'behind' : aside > ahead ? 'aslant' : '';
        const long = Math.abs(dx) + Math.abs(dy);
        // Rooms the straight line runs over, from edge to edge.
        const [px, py, qx, qy] = [ax + sx / 2, ay + sy / 2, bx - sx / 2, by - sy / 2];
        const over = d > 3 || long < 2 ? [] : [...places].filter(([o, [x, y]]) => o !== e && o !== to &&
          Array.from({ length: 101 }, (_, k) => k / 100).some((k) => Math.max(Math.abs(px + (qx - px) * k - x), Math.abs(py + (qy - py) * k - y)) < 0.35)).map(([o]) => o);
        out.push({ key: `${e} ${NAMES[d]} ${to}`, from: e, to, flat: d < 4, dx, dy, long, off, over });
      }
  return out;
}

export function measure(map, rooms, places) {
  const exits = exitsOf(map, rooms, places);
  const flat = exits.filter((x) => x.flat);
  const cells = new Map();
  for (const [e, [x, y]] of places) {
    const c = `${x},${y},${map.z[rooms.get(e)]}`;
    cells.set(c, [...(cells.get(c) ?? []), e]);
  }
  const n = (f) => flat.filter(f).length;
  const [xs, ys] = [0, 1].map((k) => [...places.values()].map((p) => p[k]));
  return {
    exits, shared: [...cells.values()].filter((c) => c.length > 1),
    sums: {
      rooms: rooms.size, 'on one cell': [...cells.values()].filter((c) => c.length > 1).length,
      'to the next cell': n((x) => x.long === 1 && !x.off), elsewhere: n((x) => x.long > 1 || x.off), 'on the wrong side': n((x) => x.off === 'behind'),
      aslant: n((x) => x.off === 'aslant'), '4 cells or more': n((x) => x.long >= 4), '8 cells or more': n((x) => x.long >= 8), 'over other rooms': n((x) => x.over.length),
      'length of all, n/e/s/w': flat.reduce((s, x) => s + x.long, 0), 'length of all, up/down': exits.filter((x) => !x.flat).reduce((s, x) => s + x.long, 0),
      size: `${Math.max(...xs) - Math.min(...xs) + 1} x ${Math.max(...ys) - Math.min(...ys) + 1}`,
    },
  };
}

/** Exits drawn worse than before: longer, from right to askew, or over a room it did not cross. */
export function worse(before, after) {
  const RANK = { '': 0, aslant: 1, behind: 2 };
  const was = new Map(before.map((x) => [x.key, x]));
  return after.filter((x) => { const w = was.get(x.key); return x.long > w.long || RANK[x.off] > RANK[w.off] || x.over.length > w.over.length; });
}

const COLOR = { gate: '#e0a030', outside: '#7d7358', highroad: '#d8c9a0', street: '#aaa79c', lane: '#b59a74', alley: '#857c70', square: '#cbbf9b', yard: '#9c8b5e', hill: '#6f9a4f', green: '#80b35c', water: '#4f8fb8',
  pier: '#8a7a55', graves: '#6b8f74', smial: '#5f8f3a', inn: '#e8743b', house: '#a9674b', hall: '#8a5a86', stable: '#a07a3a', smithy: '#c2412d', guard: '#5c6f94', tower: '#48597c', cell: '#3f4a63', cellar: '#4d4350', crypt: '#4d4350' };
const NAMED = { 117079: 'Prancing Pony', 117096: 'west gate', 117064: 'to the east', 117666: 'Hill Road', 117618: 'Stone Passage', 117631: 'Mason Road', 117667: 'Westhill', 117707: 'Hummock Lane', 117632: 'South Mason Road' };

function draw(map, rooms, places, exits, kinds) {
  const S = 44;
  const xy = [...places.values()];
  const [x0, y1] = [Math.min(...xy.map((p) => p[0])) - 1, Math.max(...xy.map((p) => p[1])) + 1];
  const [w, h] = [(Math.max(...xy.map((p) => p[0])) - x0 + 2) * S, (y1 - Math.min(...xy.map((p) => p[1])) + 2) * S];
  const X = (x) => (x - x0 + 0.5) * S;
  const Y = (y) => (y1 - y + 0.5) * S;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let [lines, boxes] = ['', ''];
  for (const x of exits) {
    const [[ax, ay], [bx, by]] = [places.get(x.from), places.get(x.to)];
    const bad = x.off || x.long >= 8;
    lines += `<line x1="${X(ax)}" y1="${Y(ay)}" x2="${X(bx)}" y2="${Y(by)}" stroke="${!x.flat ? '#6d6480' : bad ? '#ff4040' : x.long > 1 ? '#ffb040' : '#cfc8b8'}" stroke-width="${x.flat ? 5 : 2}" ${x.flat ? '' : 'stroke-dasharray="5 4"'}/>`;
  }
  for (const [e, [x, y]] of places) {
    const words = (NAMED[e] ?? map.names[rooms.get(e)]).split(' ');
    const rows = words.reduce((a, v) => ((a.at(-1) + ' ' + v).length > 9 ? [...a, v] : [...a.slice(0, -1), `${a.at(-1)} ${v}`.trim()]), ['']).filter(Boolean).slice(0, 4);
    boxes += `<rect x="${X(x) - 17}" y="${Y(y) - 17}" width="34" height="34" rx="3" fill="${COLOR[kinds.get(e)[0]] ?? '#a88a5a'}" stroke="${NAMED[e] ? '#fff' : '#1b1917'}" stroke-width="${NAMED[e] ? 2.5 : 1}"/>` +
      rows.map((t, k) => `<text x="${X(x)}" y="${Y(y) + 3 + (k - (rows.length - 1) / 2) * 7.5}" font-size="7" font-family="sans-serif" text-anchor="middle" fill="#111">${esc(t)}</text>`).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#24221f"/>${lines}${boxes}</svg>`;
}

if (import.meta.main) {
  const { build } = await import('esbuild');
  const { default: sharp } = await import('sharp');
  const js = (await build({
    stdin: { contents: `export * from './src/map/mm2.ts'; export * from './native/core/map3d/areas/bree-layout.ts'; export * from './native/core/map3d/areas/bree-rooms.ts';`, resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', write: false, logLevel: 'error',
  })).outputFiles[0].text;
  const L = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
  const map = await L.readMm2(new Uint8Array(fs.readFileSync(path.join(root, 'public/map/arda.mm2'))));
  const rooms = breeOf(map);
  const all = [['before', []], ['after', L.LAYOUT]].map(([name, moved]) => { const places = placesOf(map, rooms, moved); return { name, places, ...measure(map, rooms, places) }; });
  console.table(Object.fromEntries(Object.keys(all[0].sums).map((k) => [k, { before: all[0].sums[k], after: all[1].sums[k] }])));
  const name = (e) => map.names[rooms.get(e)];
  const strange = L.LAYOUT.filter(([e]) => !rooms.has(e));
  const bad = worse(all[0].exits, all[1].exits);
  for (const c of all[1].shared) console.log('BAD one cell:', c.map(name).join(', '));
  for (const x of bad) console.log('BAD worse:', x.key, name(x.from), 'to', name(x.to), x.dx, x.dy, x.over.map(name).join(', '));
  for (const [e] of strange) console.log('BAD not the room that was laid out:', e);
  for (const x of all[1].exits) if (x.off || (x.flat && x.long > 1)) console.log(`${x.off || 'away'}: ${x.key} ${name(x.from)} to ${name(x.to)} (${x.dx}, ${x.dy})${x.over.length ? ' over ' + x.over.map(name).join(', ') : ''}`);
  if (process.argv[2]) {
    fs.mkdirSync(process.argv[2], { recursive: true });
    for (const a of all) await sharp(Buffer.from(draw(map, rooms, a.places, a.exits, L.BREE_ROOMS))).png().toFile(path.join(process.argv[2], `${a.name}.png`));
    console.log(pathToFileURL(path.resolve(process.argv[2])).href);
  }
  process.exit(bad.length || strange.length || all[1].shared.length ? 1 : 0);
}
