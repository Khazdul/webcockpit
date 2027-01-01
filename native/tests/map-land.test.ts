// What says in which land a room lies, when its work goes wrong: it is asked again, and the log has it once.
import { expect, it, vi } from 'vitest';
import type { MapData } from '../../src/map/model';
import { MapLand } from '../core/map-land';

vi.mock('../core/map3d/world', async (own) => ({ ...(await own<object>()), atlasNow: () => null, insideNow: () => null, atlasSlowly: () => { throw new Error('no such land'); } }));

it('asks again at the next room, and says once that it cannot', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const later: (() => void)[] = [], said: unknown[] = [];
  const land = new MapLand({ say: (at) => said.push(at), later: (fn) => later.push(fn) });
  const map = {} as MapData;
  for (const room of [1, 2, 3]) {
    land.here(map, room);
    expect(later).toHaveLength(1);
    later.pop()!();
  }
  expect(log.mock.calls).toEqual([['the land of a room:', 'no such land']]);
  land.here({} as MapData, 1);
  later.pop()!();
  expect(log).toHaveBeenCalledTimes(2);
  expect(said).toEqual([]);
});
