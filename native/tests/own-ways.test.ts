import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, EXIT_FLAG } from '../../src/map/model';
import { FORM, HAS, formOf, goalsOf, ownWay } from '../core/map3d/own-ways';
import { worldOf } from '../core/map3d/world';

test('the form of an arrow says climb, no way back, no mount and another room, whatever its colour', () => {
  const plain = { back: true, climb: false } as const;
  expect(formOf({ takes: 'swim', ...plain })).toBe(FORM.ARROW);
  expect(formOf({ takes: 'swim', ...plain, back: false })).toBe(FORM.MORE + HAS.BAR);
  expect(formOf({ takes: 'climb', ...plain, climb: true })).toBe(FORM.MORE + HAS.RUNGS);
  expect(formOf({ takes: 'door', back: false, climb: true })).toBe(FORM.MORE + HAS.BAR + HAS.RUNGS);
  expect(formOf({ takes: 'walk', ...plain, foot: true })).toBe(FORM.MORE + HAS.HOLLOW);
  expect(formOf({ takes: 'walk', ...plain, foot: true, away: true })).toBe(FORM.MORE + HAS.HOLLOW + HAS.RING);
});

test('of a room that has not been seen the arrow to it tells nothing: only what the exit itself has', async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))), o = worldOf(map), hides = (): boolean => true;
  let [swims, feet, goals] = [0, 0, 0];
  for (let r = 0; r < map.roomCount; r++) {
    goals += goalsOf(map, r).length;
    expect(goalsOf(map, r, hides)).toEqual([]);
    for (let d = 0; d < 6; d++) {
      const [all, w] = [ownWay(o, r, d), ownWay(o, r, d, hides)];
      expect(!!w).toBe(!!all);
      if (!all || !w) continue;
      swims += all.takes === 'swim' ? 1 : 0;
      feet += all.foot ? 1 : 0;
      const f = map.exitFlags[r * DIR_COUNT + d]!;
      if (w.takes === 'swim' || w.foot || w.away || !w.back || w.climb !== ((f & EXIT_FLAG.CLIMB) !== 0) || (w.takes === 'door' && !(f & EXIT_FLAG.DOOR))) expect.fail(`#${r} ${d}`);
    }
  }
  expect([swims > 100, feet > 1000, goals > 500]).toEqual([true, true, true]);
}, 30_000);
