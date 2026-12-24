import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/gmcp/state';
import { momentSeconds, nightHour, dayHour, SEED_EPOCH } from '../../src/gmcp/clock';
import { MapLight, skyNow } from '../core/map-light';
import { type HeardSky, UNHEARD, hear } from '../core/heard-sky';
import { type SkyNow, lightOf } from '../core/map3d/light';

/** A game whose clock says that hour of the second month. */
const at = (hour: number, minute = 0, vitals: Record<string, unknown> = { weather: ' ' }) => {
  const epoch = SEED_EPOCH;
  const now = (epoch + momentSeconds(2973, 1, 12, hour, minute)) * 1000;
  const game = { clock: { state: { epoch, precision: 'minute', lastSync: now, reason: null } }, char: { vitals: new Map(Object.entries(vitals)) } } as unknown as GameState;
  return { game, now };
};
const sky = (o: ReturnType<typeof at>) => skyNow(o.game, 'open', o.now);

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
  it('throws no shadows of clouds in rain', () => {
    expect(lightOf(sky(at(12))).fair).toBe(1);
    expect(lightOf(sky(at(12, 0, { weather: '"' }))).fair).toBe(0);
    expect(lightOf(sky(at(12, 0, { weather: '"' }))).wind).toBeGreaterThan(lightOf(sky(at(12))).wind);
    expect(lightOf(sky(at(12))).live).toBe(1);
  });
  it('goes by what the game says of the sun and the moon until the date is known', () => {
    const o = at(12);
    const game = { ...o.game, clock: { state: { ...o.game.clock.state, precision: 'unset' } } } as unknown as GameState;
    const S = 1000;
    let heard: Readonly<HeardSky> = UNHEARD;
    const after = (event: string | null, s = 0) => skyNow(game, 'open', o.now + s * S, (heard = hear(heard, event, o.now + s * S)));
    expect(after(null)).toMatchObject({ sun: 0.4, day: 1, moon: 0, late: 0 });
    // The night comes with the sunset, and stays with the dark an hour later.
    expect(after('sun.set')).toMatchObject({ sun: -1, day: 0, moon: 0, late: 0 });
    expect(after('sun.dark', 60).day).toBe(0);
    expect(after(null, 400).late).toBeGreaterThan(0.6);
    expect(after('moon.rise', 410).moon).toBeGreaterThanOrEqual(0);
    expect(heard.moonUp).toBe(true);
    // The grey of the dawn, and the day an hour later, from a low sun.
    expect(after('sun.rise', 500).day).toBe(0);
    expect(after(null, 530)).toMatchObject({ sun: 0, day: 0.3 });
    expect(after('sun.light', 560)).toMatchObject({ sun: 0, day: 1, late: 0 });
    expect(after(null, 560 + 1200).sun).toBe(0.4);
    // The dark told of first, in the middle of a night; a sunrise that no day follows.
    heard = UNHEARD;
    expect(after('sun.dark').sun).toBe(-1);
    after('sun.rise', 10);
    expect(after(null, 200)).toMatchObject({ sun: -1, day: 0 });
    // A known date wins.
    expect(skyNow(o.game, 'open', o.now, heard).day).toBe(1);
  });
});

describe('what the map is told', () => {
  const lit = (vitals: Record<string, unknown>) => {
    const o = at(12, 0, vitals);
    const sent: SkyNow[] = [];
    const game = { ...o.game, subscribe: () => () => {} } as unknown as GameState;
    const light = new MapLight({ game, now: () => o.now, send: (s) => void sent.push(s) });
    return { light, sent, say: (k: string, v: unknown) => (game.char.vitals.set(k, v), light.look()) };
  };
  it('keeps the weather while one sees nothing, and has none under a roof', () => {
    const { light, sent, say } = lit({ weather: '"', fog: '-', position: 'standing' });
    light.on(true);
    expect(sent.at(-1)).toMatchObject({ weather: '"', fog: '-' });
    say('position', 'sleeping');
    say('weather', null);
    expect(sent.at(-1)!.weather).toBe('"');
    say('position', 'standing');
    expect(sent.at(-1)!.weather).toBe(null);
    light.on(false);
  });
  it('is told of the lightning in the text, once each', () => {
    const { light, sent } = lit({ weather: '"' });
    const line = { text: 'A bright streak of lightning flashes over the wet mountains.', tags: [], prompt: false };
    light.line(line);
    light.on(true);
    expect(sent.at(-1)!.strikes).toBe(0);
    light.line(line);
    light.line({ ...line, text: 'You stop.' });
    expect(sent.map((s) => s.strikes)).toEqual([0, 1]);
    light.on(false);
  });
});
