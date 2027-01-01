// Land without rooms on the landscape (land/grey.ts): where the rim round the
// rooms goes, is open or stays away, and the switch in what is kept (lab.ts).
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { ZOOM_MAX, ZOOM_MIN, ZOOM_STEP, pxPerRoom } from '../../src/map/view';
import { readMm2 } from '../../src/map/mm2';
import { LAB, LabStore } from '../core/lab';
import { CORNER_WET, EDGE, edges, greyDeep, greyNow } from '../core/map3d/land/grey';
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
      const e = sides[c * 4 + d]! & 3;
      const r = o.room[c + by]!;
      // (Said once for the many: a matcher for each side of the map takes seconds.)
      if (e > 0 !== (o.room[c] === -1 && r !== -1)) wrong.push(`${c} ${d}`);
      if (!e) return;
      count[e]!++;
      const open = o.inside[r] === OUTSIDE && (o.side[r * 4 + (d ^ 1)]! & 7) !== SIDE.WALL;
      if (e !== (isWet(o.map.terrain[r]!) && o.inside[r] === OUTSIDE ? EDGE.SHORE : open ? EDGE.OPEN : EDGE.RIM)) wrong.push(`${c} ${d}: ${e}`);
    });
  }
  expect(wrong).toEqual([]);
  expect(count[EDGE.RIM]).toBeGreaterThan(5000);
  expect(count[EDGE.OPEN]).toBeGreaterThan(400);
  expect(count[EDGE.SHORE]).toBeGreaterThan(100);
});
/** RIM_GLSL's `edgeOf` for a cell without a room, in numbers: how far from the rooms' edge (1: far), and how much of a rim (-1: a shore). */
function edgeAt(c: number, x: number, y: number): [number, number] {
  const R = 0.13;
  const [fx, fy] = [x > 0.5, y > 0.5];
  const q = [0.5 - Math.abs(x - 0.5), 0.5 - Math.abs(y - 0.5)] as const;
  const at = (fx ? 0 : 1) + (fy ? 0 : 2);
  const shore = (sides[c * 4 + at]! & CORNER_WET) !== 0;
  const corner = shore || (corners[c]! & (1 << at)) !== 0;
  const side = [sides[c * 4 + (fx ? 2 : 3)]! & 3, sides[c * 4 + (fy ? 0 : 1)]! & 3] as const;
  if (side[0] || side[1]) {
    const k = side[0] && (!side[1] || q[0] < q[1]) ? 0 : 1;
    let far: number = q[k]!;
    const end = q[1 - k]!;
    if (!(side[0] && side[1]) && !corner && end < R) far = Math.hypot(far + R, R - end) - R;
    return [far, side[k] === EDGE.SHORE ? -1 : 1];
  }
  return corner ? [Math.hypot(q[0] + R, q[1] + R) - R, shore ? -1 : 1] : [1, 1];
}
it('has no cut in the grey from one cell to the next, by water neither', () => {
  const cuts: string[] = [];
  for (let c = o.w; c < o.w * (o.h - 1); c++) {
    if (o.room[c] !== -1) continue;
    for (let p = 0.02; p < 1; p += 0.06) {
      for (const [to, a, b] of [[c + 1, edgeAt(c, 0.999, p), () => edgeAt(c + 1, 0.001, p)], [c + o.w, edgeAt(c, p, 0.999), () => edgeAt(c + o.w, p, 0.001)]] as const) {
        if (o.room[to] !== -1) continue;
        const [q, r] = [a[0], b()[0]];
        // (From 0.29 of a room on it is all grey.)
        if (Math.abs(Math.min(q, 0.29) - Math.min(r, 0.29)) > 0.06) cuts.push(`${c} ${to} ${p.toFixed(2)}: ${q.toFixed(2)} ${r.toFixed(2)}`);
      }
    }
  }
  expect(cuts.length, cuts.slice(0, 5).join('; ')).toBe(0);
});
it('takes water in the rock for rock: it has a rim, no shore', () => {
  let n = 0;
  for (let c = o.w; c < o.w * (o.h - 1); c++) {
    const r = o.room[c]!;
    if (r < 0 || !isWet(o.map.terrain[r]!) || o.inside[r] === OUTSIDE) continue;
    [o.w, -o.w, 1, -1].forEach((by, d) => {
      if (o.room[c + by] !== -1) return;
      expect(sides[(c + by) * 4 + (d ^ 1)]! & 3).toBe(EDGE.RIM);
      n++;
    });
  }
  expect(n).toBeGreaterThan(30);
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

it('is half as grey from far off as near by, with no step at a notch of the wheel', () => {
  // (The map opens at 44 px a room.)
  expect(greyDeep(pxPerRoom(1, 0))).toBe(greyDeep(300));
  expect(greyDeep(4) / greyDeep(44)).toBeCloseTo(0.5, 5);
  for (let zoom = ZOOM_MAX; zoom > ZOOM_MIN; zoom /= ZOOM_STEP) {
    const by = greyDeep(pxPerRoom(zoom, 0)) - greyDeep(pxPerRoom(zoom / ZOOM_STEP, 0));
    expect(by).toBeGreaterThanOrEqual(0);
    expect(by).toBeLessThan(0.12);
  }
});
it('a hole in the land is closed in by rooms, and small; the land outside is none', async () => {
  const { holesOf } = await import('../core/map3d/land/grow');
  const { readMm2: read } = await import('../../src/map/mm2');
  const { worldOf: world } = await import('../core/map3d/world');
  const w = world(await read(new Uint8Array((await import('node:fs')).readFileSync('public/map/arda.mm2'))));
  const all = holesOf(w);
  expect(all.size).toBeGreaterThan(250);
  expect(all.has(0)).toBe(false);
  for (const c of all) for (const k of [w.w, -w.w, 1, -1]) expect(w.room[c + k]! >= 0 || all.has(c + k)).toBe(true);
});
