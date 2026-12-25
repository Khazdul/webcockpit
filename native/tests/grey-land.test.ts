// Land without rooms on the landscape (land/grey.ts): where the rim round the
// rooms goes, is open or stays away, and the switch in what is kept (lab.ts).
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { LAB, LabStore } from '../core/lab';
import { EDGE, edges, greyNow } from '../core/map3d/land/grey';
import { OUTSIDE, SIDE, type World, isWet, worldOf } from '../core/map3d/world';

let o: World;
let sides: Uint8Array;
let corners: Uint8Array;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  sides = new Uint8Array(o.w * o.h * 4);
  corners = edges(o, sides, () => false);
});

it('has an edge on every side between a room and land without one, and on no other', () => {
  const count = [0, 0, 0, 0];
  const wrong: string[] = [];
  for (let c = o.w; c < o.w * (o.h - 1); c++) {
    [o.w, -o.w, 1, -1].forEach((by, d) => {
      const e = sides[c * 4 + d]!;
      const r = o.room[c + by]!;
      // (Said once for the many: a matcher for each side of the map takes seconds.)
      if (e > 0 !== (o.room[c] === -1 && r !== -1)) wrong.push(`${c} ${d}`);
      if (!e) return;
      count[e]!++;
      const open = o.inside[r] === OUTSIDE && (o.side[r * 4 + (d ^ 1)]! & 7) !== SIDE.WALL;
      if (e !== (isWet(o.map.terrain[r]!) ? EDGE.SHORE : open ? EDGE.OPEN : EDGE.RIM)) wrong.push(`${c} ${d}: ${e}`);
    });
  }
  expect(wrong).toEqual([]);
  expect(count[EDGE.RIM]).toBeGreaterThan(5000);
  expect(count[EDGE.OPEN]).toBeGreaterThan(400);
  expect(count[EDGE.SHORE]).toBeGreaterThan(100);
});
it('is round where a room sticks out, and only there', () => {
  let n = 0;
  for (let c = o.w; c < o.w * (o.h - 1); c++) {
    if (o.room[c] === -1) continue;
    for (let k = 0; k < 4; k++) {
      if (!(corners[c]! & (1 << k))) continue;
      const [i, j] = [k & 1 ? -1 : 1, k & 2 ? -o.w : o.w];
      expect([o.room[c + i], o.room[c + j], o.room[c + i + j]]).toEqual([-1, -1, -1]);
      // The cell across the corner knows of it.
      expect(corners[c + i + j]! & (1 << (3 - k))).toBeTruthy();
      n++;
    }
  }
  expect(n).toBeGreaterThan(500);
});
it('comes and goes softly, and is there from the start', () => {
  let v = 0;
  let n = 0;
  while (v !== 1 && n < 99) (v = greyNow(v, { grey: true, dt: 1 / 60, still: false })), n++;
  expect(Math.abs(n - 30)).toBeLessThan(2);
  expect(greyNow(1, { grey: false, dt: 0, still: true })).toBe(0);
  expect(LAB.map.grey).toBe(true);
  let kept = '';
  new LabStore(null, (t) => (kept = t)).update({ map: { grey: false } });
  expect(new LabStore(kept, () => {}).get().map.grey).toBe(false);
});
