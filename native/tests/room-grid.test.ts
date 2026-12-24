// The landscape's faint lines: when they are lighter than the ground
// (land/line.ts), and the switch in what is kept (lab.ts).
import { expect, it } from 'vitest';
import { LAB, LabStore } from '../core/lab';
import { pale } from '../core/map3d/land/line';
import { LightNow, NOON, type SkyNow } from '../core/map3d/light';

const at = (s: Partial<SkyNow>): number => {
  const l = new LightNow();
  l.set({ ...NOON, ...s });
  return pale(l.now);
};
const NIGHT: Partial<SkyNow> = { sun: -1, day: 0, late: 0.5 };

it('is darker than the ground by day, in any weather', () => {
  for (const s of [{}, { weather: '"' }, { weather: '*' }, { fog: '=' }] as Partial<SkyNow>[]) expect(at(s), JSON.stringify(s)).toBe(0);
});
it('is lighter than it at night, and in a cave at any hour', () => {
  for (const s of [NIGHT, { ...NIGHT, moon: 1, moonU: 0.5 }, { place: 'cave' }] as Partial<SkyNow>[]) expect(at(s), JSON.stringify(s)).toBe(1);
});
it('is there from the start, and stays away when it is put out', () => {
  expect(LAB.map.grid).toBe(true);
  let kept = '';
  new LabStore(null, (t) => (kept = t)).update({ map: { grid: false } });
  const again = new LabStore(kept, () => {}).get();
  expect([again.map.grid, again.map.search]).toEqual([false, true]);
});
