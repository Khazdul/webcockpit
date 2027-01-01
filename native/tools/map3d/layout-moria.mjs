// Measures, draws and writes a place's own layout: which rooms move where in the place's own map (core/map3d/areas/<place>-layout.ts).
//
//   node tools/map3d/layout-moria.mjs [place] measure            the file's positions against the layout's
//   node tools/map3d/layout-moria.mjs [place] draw <folder>      <place>-before.png and <place>-after.png there (needs rsvg-convert)
//   node tools/map3d/layout-moria.mjs [place] blocks             the parts that hang together by exits drawn side by side
//   node tools/map3d/layout-moria.mjs [place] write              the layout's file anew, from the moves below
//
// A place is found by one room inside it (`seed`), by the rule of the areas: ways of 9 cells or more, and ways between a
// roof and the sky, are cut; parts of open sky over 200 rooms are the land; what hangs together with the seed is the place.
// A room is named by the map file's own number (`extId`). Another place: a line in PLACES, and a folder of moves for it.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** `moves`: a room of each block, cells east, cells north, and why. A block is all that hangs together with that room by exits drawn side by side. */
const PLACES = {
  moria: {
    seed: 17903,
    rooms: 1373,
    // MOVES
    moves: [
      [[38130, 38168], -12, -29, "the Durghash caves, whole, to the empty rock under Durin's Way: Bronze Hall is now east of them, the old mine west and the Guard Station nearer Hwain's Way, each on its right side"],
      [[38073, 38110, 38111, 38113], 6, -27, "the old mine that leads to the Durghash caves: south of the Well-trodden Passageway that goes down to it, and just west of the caves"],
      [[38082], 8, -27, "the Sloping Windy Tunnel, from that mine to the Durghash caves"],
      [[38090], 7, -27, "the Hidden Tunnel, east of the narrow passage it opens from"],
      [[38118], -9, -17, "the Traversing Passage, west of the Large Junction Chamber and beside the Durghash caves"],
      [[37404, 37574], 6, 0, "the Emerald Way, Khulakal's mines and Khoin's Traverse, 4 cells from the Emerald Way's other half, not 10"],
      [[37563], 2, 2, "Mahal's Wells, out of the way of Khoin's Traverse"],
      [[37373], 4, 1, "the snaking passage, straight west of the Long Stair's other half"],
      [[38025], -5, -7, "the Copper Road and its mines, beside the landing of the Long Stair it goes east to, and clear of the stream"],
      [[38036], -6, -5, "the Dark Road by the underground stream, straight north of its other half, 7 cells and not 12"],
      [[38050], -5, -5, "the Roaring Waterfall, beside the stream it falls into"],
      [[38035], -4, -7, "a dark passage, between the Copper Road and the next passage"],
      [[38120, 119698], -7, -7, "the Mining Road, nearer the Dark Smooth Road it goes on as, with the whirl under its Brink"],
      [[38067], -8, -11, "the miners' barracks, nearer the square they lead down to"],
      [[38106], 1, -6, "the Dimly Lit Room, aside for the Mining Road"],
      [[37443], -8, 5, "a landing of the Long Stair, beside the Copper Road it opens to"],
      [[37088], -3, 13, "the Wet Tunnel, aside for the Durghash caves"],
      [[37573], -2, 2, "the Underground Stream and its torrent, aside for the Sloping Windy Tunnel"],
      [[37830], -4, -27, "the Dining Hall and its passages, beside the Collapsed Avenue they open to"],
      [[37839], -7, -23, "the stairwell under the Dining Hall, with it"],
      [[95850], -4, 3, "the shut-off quarter by the Crystal Garden, nearer the Ruined Home"],
      [[37868], -2, 1, "the Sloping Passage's lower end, west of the Blackened Hall it opens to"],
      [[37847], -6, 17, "the top of the Ventilation Shaft, beside the Looted Storehouse it opens from"],
      [[37199], -8, 32, "a landing of the Hidden Stairs, beside the Low Stairs it opens to"],
      [[37200], -1, 39, "the Chamber of Mazarbul, beside the Avenue of Balin it opens from"],
      [[38017], 13, 35, "the top of a Hidden Stair, beside the Great Hall it opens to"],
      [[38541], 2, 6, "the Natural Shaft, on the right side of the Sloping Passage"],
      [[42186], -11, -28, "the Secret Pit, under the caves it is dug from"],
    ],
    // END
  },
};

const D = 7;
const STEP = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const NAME = 'nsewud?';

/** A TypeScript module of ours, ready to import. */
async function load(file) {
  const dir = mkdtempSync(join(tmpdir(), 'layout-'));
  try {
    const out = join(dir, 'm.mjs');
    await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'warning' });
    return await import(pathToFileURL(out).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const { readMm2 } = await load(join(root, 'src/map/mm2.ts'));
const { EXIT_FLAG } = await load(join(root, 'src/map/model.ts'));
const map = await readMm2(new Uint8Array(readFileSync(join(root, 'public/map/arda.mm2'))));
const byExt = new Map([...map.extId].map((e, r) => [e, r]));

/** All ways out of a room: [direction, room, flags]. */
function* ways(r) {
  for (let d = 0; d < D; d++) {
    const s = r * D + d;
    for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) yield [d, map.outTo[k], map.exitFlags[s]];
  }
}

/** The rooms of the place that `seed` is in. */
export function placeOf(seed) {
  const n = map.roomCount;
  const roof = (r) => [1, 13, 14].includes(map.terrain[r]);
  const long = (a, b) => Math.abs(map.x[a] - map.x[b]) + Math.abs(map.y[a] - map.y[b]) >= 9;
  /** Parts that hang together by the ways `keep` lets through, among `rooms`. */
  const parts = (rooms, keep) => {
    const up = new Int32Array(n).map((_, i) => i);
    const top = (r) => { while (up[r] !== r) r = up[r] = up[up[r]]; return r; };
    for (let a = 0; a < n; a++) if (rooms(a)) for (const [, b] of ways(a)) if (rooms(b) && keep(a, b)) up[top(a)] = top(b);
    return top;
  };
  const top = parts(() => true, (a, b) => roof(a) === roof(b) && !long(a, b));
  const size = new Int32Array(n);
  for (let r = 0; r < n; r++) if (!roof(r)) size[top(r)]++;
  const land = (r) => !roof(r) && size[top(r)] > 200;
  const own = parts((r) => !land(r), () => true);
  const s = own(byExt.get(seed));
  return [...Array(n).keys()].filter((r) => !land(r) && own(r) === s);
}

/** What hangs together by exits drawn side by side in the file: block number of each room. */
export function blocksOf(rooms) {
  const inside = new Set(rooms);
  const near = new Map(rooms.map((r) => [r, []]));
  for (const a of rooms) for (const [d, b] of ways(a)) {
    if (d < 4 && inside.has(b) && map.z[a] === map.z[b] && map.x[b] - map.x[a] === STEP[d][0] && map.y[b] - map.y[a] === STEP[d][1]) near.get(a).push(b), near.get(b).push(a);
  }
  const of = new Map();
  const blocks = [];
  for (const r of rooms) {
    if (of.has(r)) continue;
    const q = [r];
    of.set(r, blocks.length);
    for (const u of q) for (const v of near.get(u)) if (!of.has(v)) of.set(v, blocks.length), q.push(v);
    blocks.push(q);
  }
  return { of, blocks };
}

/**
 * The figures of a layout. `at(r)`: [x, y] of a room. A way counts in the direction it is walked, both ways by themselves,
 * and only n, e, s, w; up and down (often a level laid beside another) are told apart.
 */
export function measure(rooms, at) {
  const inside = new Set(rooms);
  const m = { beside: 0, elsewhere: 0, wrong: 0, far: 0, cells: 0, stairs: 0, double: 0, strangers: 0, list: [] };
  const cell = new Map();
  for (const r of rooms) {
    const [x, y] = at(r);
    const k = `${x},${y},${map.z[r]}`;
    if (cell.has(k)) m.double++;
    cell.set(k, r);
  }
  for (const a of rooms) {
    const [ax, ay] = at(a);
    const known = new Set();
    for (const [d, b, flags] of ways(a)) {
      known.add(b);
      if (!inside.has(b) || b === a) continue;
      const [bx, by] = at(b);
      const [dx, dy] = [bx - ax, by - ay];
      const len = Math.max(Math.abs(dx), Math.abs(dy));
      if (d > 3) { if (d < 6) m.stairs += len; continue; }
      const [vx, vy] = STEP[d];
      if (dx === vx && dy === vy && map.z[a] === map.z[b]) { m.beside++; continue; }
      m.elsewhere++;
      m.cells += len;
      const wrong = dx * vx + dy * vy <= 0;
      if (wrong) m.wrong++;
      if (len >= 8) m.far++;
      m.list.push({ a, b, d, dx, dy, len, wrong, random: (flags & EXIT_FLAG.RANDOM) !== 0 });
    }
    for (const [x, y] of [[ax + 1, ay], [ax, ay + 1]]) {
      const b = cell.get(`${x},${y},${map.z[a]}`);
      if (b !== undefined && !known.has(b) && ![...ways(b)].some(([, c]) => c === a)) m.strangers++;
    }
  }
  return m;
}

/** Exits that got worse: longer, or on the wrong side when they were not. */
export function worse(before, after) {
  const was = new Map(before.list.map((w) => [`${w.a} ${w.d} ${w.b}`, w]));
  return after.list.filter((w) => {
    const o = was.get(`${w.a} ${w.d} ${w.b}`);
    return !o || w.len > o.len || (w.wrong && !o.wrong);
  });
}

const file = (r) => [map.x[r], map.y[r]];
const say = (r) => `${map.extId[r]} ${map.names[r]} (${map.x[r]},${map.y[r]})`;

/** The place drawn flat: rooms by block, exits side by side grey, others in colour (red: on the wrong side), stairs dotted. */
function svg(rooms, at, moved, title, blockOf) {
  const p = rooms.map(at);
  const [x0, x1] = [Math.min(...p.map((q) => q[0])) - 1, Math.max(...p.map((q) => q[0])) + 1];
  const [y0, y1] = [Math.min(...p.map((q) => q[1])) - 1, Math.max(...p.map((q) => q[1])) + 1];
  const S = Math.max(14, Math.min(28, Math.floor(2400 / Math.max(x1 - x0, y1 - y0))));
  const X = (x) => (x - x0 + 0.5) * S;
  const Y = (y) => (y1 - y + 0.5) * S + 30;
  const inside = new Set(rooms);
  const o = [];
  for (const a of rooms) for (const [d, b] of ways(a)) {
    if (!inside.has(b) || a === b) continue;
    const [ax, ay] = at(a);
    const [bx, by] = at(b);
    const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    const wrong = d < 4 && (bx - ax) * STEP[d][0] + (by - ay) * STEP[d][1] <= 0;
    const [c, w, dash] = d > 3 ? ['#4a5a78', 1, '2 4'] : wrong ? ['#ff5040', 2.5, ''] : len >= 8 ? ['#ffa030', 2, ''] : len > 1 ? ['#f0e060', 2, ''] : ['#8a8a8a', 2, ''];
    // From the side it leaves by, so that one sees which exit it is.
    const [sx, sy] = d < 4 ? STEP[d] : [0, 0];
    o.push([d > 3 ? 0 : len > 1 ? 1 : 2, `<path d="M${X(ax + sx * 0.3)} ${Y(ay + sy * 0.3)}L${X(bx)} ${Y(by)}" stroke="${c}" stroke-width="${w}" ${dash && `stroke-dasharray="${dash}"`}/>`]);
  }
  o.sort((a, b) => a[0] - b[0]);
  const boxes = rooms.map((r) => {
    const [x, y] = at(r);
    const h = (blockOf.get(r) * 137.5) % 360;
    return `<rect x="${X(x) - S * 0.33}" y="${Y(y) - S * 0.33}" width="${S * 0.66}" height="${S * 0.66}" fill="hsl(${h} 45% 45%)" ${moved.has(r) ? 'stroke="#fff" stroke-width="1.5"' : ''}/>`;
  });
  const grid = [];
  for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) grid.push(`<path d="M${X(x)} 30V${Y(y0)}" stroke="#262a33"/><text x="${X(x)}" y="42">${x}</text>`);
  for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) grid.push(`<path d="M0 ${Y(y)}H${X(x1)}" stroke="#262a33"/><text x="2" y="${Y(y) - 2}">${y}</text>`);
  const [w, h] = [(x1 - x0 + 1) * S, (y1 - y0 + 1) * S + 30];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#14161b"/><g font-family="sans-serif" font-size="11" fill="#667">${grid.join('')}<text x="8" y="20" font-size="17" fill="#ddd">${title}</text></g>${o.map((q) => q[1]).join('')}${boxes.join('')}</svg>`;
}

/** The new places by the moves of a place: room -> [x, y], blocks as moved. */
function moved(p, rooms) {
  const { of, blocks } = blocksOf(rooms);
  const to = new Map();
  const said = p.moves.map(([seeds, dx, dy, why]) => {
    const rs = [...new Set(seeds.map((s) => of.get(byExt.get(s))))].flatMap((b) => blocks[b]);
    for (const r of rs) to.set(r, [map.x[r] + dx, map.y[r] + dy]);
    return { rs, dx, dy, why };
  });
  return { to, said, of };
}

async function main() {
  const [name, what = 'measure', arg] = process.argv.slice(2);
  const p = PLACES[name];
  if (!p) throw new Error(`which place? ${Object.keys(PLACES).join(', ')}`);
  const rooms = placeOf(p.seed);
  if (rooms.length !== p.rooms) throw new Error(`${name}: ${rooms.length} rooms, not ${p.rooms}`);
  const ts = join(root, `native/core/map3d/areas/${name}-layout.ts`);
  const { to, said, of } = moved(p, rooms);
  if (what === 'write') {
    const lines = said.map(({ rs, dx, dy, why }) => `  // ${dx >= 0 ? '+' : ''}${dx}, ${dy >= 0 ? '+' : ''}${dy}; ${rs.length} ${rs.length === 1 ? 'room' : 'rooms'}: ${why}\n  ${rs.map((r) => `[${map.extId[r]}, ${to.get(r).join(', ')}]`).join(', ')},`);
    mkdirSync(dirname(ts), { recursive: true });
    writeFileSync(ts, `// Made by tools/map3d/layout-${name}.mjs (write), not by hand: where rooms stand in ${name[0].toUpperCase()}${name.slice(1)}'s own map, when not where the map file has them.
// A room is named by the map file's own number (extId in MapData), not by MUME's: most rooms here have none of MUME's.
// The app has where each room lies from areas/known.ts: run tools/map3d/known.mjs after a change here.

/** Room (extId), x, y. Only the rooms that move; the layer stays. */
export const LAYOUT: readonly (readonly [room: number, x: number, y: number])[] = [
${lines.join('\n')}
];
`);
    console.log(`${ts}: ${to.size} rooms`);
    return;
  }
  // The file as it is, so that a layout made by hand is measured too.
  const layout = existsSync(ts) ? (await load(ts)).LAYOUT : [];
  const put = new Map(layout.map(([e, x, y]) => [byExt.get(e), [x, y]]));
  const at = (r) => put.get(r) ?? file(r);
  const [before, after] = [measure(rooms, file), measure(rooms, at)];
  if (what === 'measure') {
    const row = (label, k) => console.log(label.padEnd(44), String(before[k]).padStart(6), String(after[k]).padStart(6));
    console.log(`${name}: ${rooms.length} rooms, ${put.size} moved`.padEnd(44), 'before', ' after');
    row('exits to the room right beside', 'beside');
    row('... to a room drawn elsewhere', 'elsewhere');
    row('... of those on the wrong side', 'wrong');
    row('... 8 cells away or more', 'far');
    row('... cells they cross, in all', 'cells');
    row('cells that stairs cross, in all', 'stairs');
    row('two rooms on one cell', 'double');
    row('side by side with no way between', 'strangers');
    const bad = worse(before, after);
    console.log(`exits worse than in the file: ${bad.length}`);
    const line = (w) => `  ${w.random ? 'random ' : ''}${NAME[w.d]} ${w.dx},${w.dy}  ${say(w.a)} -> ${say(w.b)}`;
    for (const w of bad) console.log(line(w));
    console.log('left on the wrong side:');
    for (const w of after.list.filter((q) => q.wrong)) console.log(line(w));
    console.log('left at 8 cells or more:');
    for (const w of after.list.filter((q) => q.len >= 8)) console.log(line(w));
  } else if (what === 'blocks') {
    const { blocks } = blocksOf(rooms);
    for (const b of blocks.sort((a, c) => c.length - a.length)) console.log(String(b.length).padStart(4), say(b[0]));
  } else if (what === 'draw') {
    mkdirSync(arg, { recursive: true });
    for (const [part, f] of [['before', file], ['after', at]]) {
      const s = join(arg, `${name}-${part}.svg`);
      writeFileSync(s, svg(rooms, f, part === 'after' ? put : new Map(), `${name}, ${part}`, of));
      execFileSync('rsvg-convert', [s, '-o', s.replace('.svg', '.png')]);
      console.log(s.replace('.svg', '.png'));
    }
  } else throw new Error(`what is ${what}?`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
