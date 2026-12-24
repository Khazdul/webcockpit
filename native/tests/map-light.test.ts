import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/gmcp/state';
import { momentSeconds, nightHour, dayHour, SEED_EPOCH } from '../../src/gmcp/clock';
import { skyNow } from '../core/map-light';
import { lightOf } from '../core/map3d/light';

/** A game whose clock says that hour of the second month. */
const at = (hour: number, minute = 0, vitals: Record<string, unknown> = { weather: ' ' }) => {
  const epoch = SEED_EPOCH;
  const now = (epoch + momentSeconds(2973, 1, 12, hour, minute)) * 1000;
  const game = { clock: { state: { epoch, precision: 'minute', lastSync: now, reason: null } }, char: { vitals: new Map(Object.entries(vitals)) } } as unknown as GameState;
  return { game, now };
};
const sky = (o: ReturnType<typeof at>, live = true) => skyNow(o.game, 'open', o.now, live);

describe('the light on the map', () => {
  it('follows the game clock through the day and the night', () => {
    const noon = sky(at(12));
    expect([noon.day, noon.late]).toEqual([1, 0]);
    expect(noon.sun).toBeGreaterThan(0.2);
    const evening = sky(at(nightHour(1), 30));
    const small = sky(at(3));
    const dawn = sky(at(dayHour(1) - 1, 50));
    expect(evening.sun).toBe(-1);
    expect(evening.late).toBeLessThan(0.1);
    expect(small.late).toBeGreaterThan(0.4);
    expect(dawn.late).toBeGreaterThan(0.9);
    expect(dawn.day).toBeGreaterThan(0.3);
  });
  it('throws no shadows of clouds in rain, and nothing lives with the weather off', () => {
    expect(lightOf(sky(at(12))).fair).toBe(1);
    expect(lightOf(sky(at(12, 0, { weather: '"' }))).fair).toBe(0);
    expect(lightOf(sky(at(12, 0, { weather: '"' }))).wind).toBeGreaterThan(lightOf(sky(at(12))).wind);
    expect(lightOf(sky(at(12))).live).toBe(1);
    expect(lightOf(sky(at(12), false)).live).toBe(0);
  });
});
