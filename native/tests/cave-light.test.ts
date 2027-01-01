// The day in a cave (map3d/land/bake.ts `daylight`): all at its mouth, less with every room farther in, none deep down; and none where no cave is.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { daylight } from '../core/map3d/land/bake';
import { torchesOf } from '../core/map3d/land/rock';
import { NEXT, OUTSIDE, SIDE, inRock, worldOf } from '../core/map3d/world';

it('comes in at the mouths and fades inwards; and no torch hangs where one walks through', async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  const o = worldOf(map);
  const day = daylight(o);
  const step = [o.w, -o.w, 1, -1];
  const found = new Set<number>();
  for (let c = 0; c < day.length; c++) {
    const r = o.room[c]!;
    if (r < 0 || !inRock(o.inside[r]!)) { expect(day[c]).toBe(0); continue; }
    found.add(day[c]!);
    const goes = [0, 1, 2, 3].filter((d) => (o.side[r * 4 + d]! & 7) !== SIDE.WALL).map((d) => c + step[d]!).filter((q) => o.room[q]! >= 0);
    if (goes.some((q) => o.inside[o.room[q]!] === OUTSIDE)) expect(day[c]).toBe(255);
    for (const d of torchesOf(o, r)) {
      const to = o.room[c + step[d]!]!;
      const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
      expect((o.side[r * 4 + d]! & 7) === SIDE.WALL && !(back & NEXT && (back & 7) !== SIDE.WALL)).toBe(true);
    }
  }
  expect([...found].sort((a, b) => b - a)).toEqual([255, 140, 64, 22, 0]);
});
