// What lies on a cell by its room's words (land/lay.ts), and what grows there.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { whole } from '../core/map3d/slow';
import { EACH, Grown } from '../core/map3d/land/grow';
import { LAY, layOf, tilled } from '../core/map3d/land/lay';
import { SIDE, T, type World, worldOf } from '../core/map3d/world';

let o: World;
let lay: Uint8Array;
let grown: Grown;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  lay = whole(layOf(o));
  grown = new Grown(o);
  whole(grown.grow());
});
const rooms = (name: string): number[] => [...o.room.keys()].filter((c) => o.room[c]! >= 0 && o.map.names[o.room[c]!] === name);

it('knows a marsh by its name, and by its land; a river through it runs', () => {
  for (const name of ['Midgewater Marshes', 'In the Swamps', 'Sedges']) {
    const c = rooms(name);
    expect(c.length, name).toBeGreaterThan(3);
    expect(c.every((q) => lay[q] === LAY.MARSH), name).toBe(true);
  }
  for (const name of ['Muddy Stream', 'Grassy Riverbank', 'Fields']) expect(rooms(name).some((q) => lay[q] === LAY.MARSH), name).toBe(false);
});
it('grows reeds at the rim of a marsh room, never in its middle nor in a way', () => {
  const { data } = grown.of('reed');
  let marsh = 0;
  for (let i = 0; i < data.length; i += EACH) {
    const [x, y] = [data[i]!, data[i + 1]!];
    const c = (Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0;
    if (lay[c] === LAY.MARSH) marsh++;
    const r = o.room[c]!;
    if (r < 0) continue;
    const [u, v] = [x - Math.floor(x) - 0.5, y - Math.floor(y) - 0.5];
    expect(Math.max(Math.abs(u), Math.abs(v))).toBeGreaterThan(0.29);
    for (let d = 0; d < 4; d++) {
      if ((o.side[r * 4 + d]! & 7) === SIDE.WALL) continue;
      const [out, across] = [[v, u], [-v, u], [u, v], [-u, v]][d]!;
      if (out! > 0) expect(Math.abs(across!)).toBeGreaterThan(0.17);
    }
  }
  expect(marsh / (data.length / EACH)).toBeGreaterThan(0.6);
});
it('tills what the map says is tilled, and leaves the rest of its fields as grass', () => {
  for (const [name, crop] of [['Vineyard', LAY.VINES], ['Field of Wheat', LAY.WHEAT], ['Field of Pipe-weed', LAY.ROWS], ['A Ploughed Field', LAY.PLOUGHED], ['An Apple Orchard', LAY.ORCHARD]] as const) {
    const c = rooms(name).filter((q) => o.kind[q] !== T.CITY); // (A town's stones stay.)
    expect(c.length, name).toBeGreaterThan(0);
    expect(c.every((q) => tilled(lay[q]!) === crop), name).toBe(true);
  }
  for (const name of ['Abandoned Farm', 'Overgrown Fields', 'The High Hay', 'Destroyed Orchard', 'Pasture by an Orchard']) expect(rooms(name).some((q) => tilled(lay[q]!)), name).toBe(false);
  const all = [...lay].filter((v) => tilled(v)).length;
  expect(all).toBeGreaterThan(150);
  expect(all).toBeLessThan(700);
});
it('gives a field that hangs together its rows one way', () => {
  for (let c = 0; c < lay.length - 1; c++) if (tilled(lay[c]!) && tilled(lay[c]!) === tilled(lay[c + 1]!) && tilled(lay[c]!) === LAY.VINES) expect(lay[c]).toBe(lay[c + 1]);
});
