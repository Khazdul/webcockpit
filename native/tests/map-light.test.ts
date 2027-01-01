import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/gmcp/state';
import { momentSeconds, nightHour, dayHour, SEED_EPOCH } from '../../src/gmcp/clock';
import { MapLight, skyNow } from '../core/map-light';
import { TRUST_MS } from '../core/ground-lines';
import { type HeardSky, UNHEARD, hear } from '../core/heard-sky';
import { LightNow, type SkyNow, lightOf } from '../core/map3d/light';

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
    // The dawn, half way, and the day an hour later, from a low sun.
    expect(after('sun.rise', 500).day).toBe(0);
    expect(after(null, 530)).toMatchObject({ sun: 0, day: 0.5 });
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

describe('what lies on the ground', () => {
  /** Rooms one comes to, as the game sends them: the text, then what Char.Vitals has of new. */
  const walk = () => {
    const o = at(12, 0, { weather: ' ' });
    let now = o.now;
    const sent: SkyNow[] = [];
    const { vitals } = o.game.char;
    const light = new MapLight({ game: { ...o.game, subscribe: () => () => {} } as unknown as GameState, now: () => now, send: (s) => void sent.push(s) });
    const wait = (ms: number) => ((now += ms), light.look());
    const room = (lines: string[], weather?: string | null) => {
      for (const text of lines) light.line({ text, tags: [], prompt: false });
      if (weather !== undefined) vitals.set('weather', weather);
      light.look();
      wait(400);
    };
    light.on(true);
    return { light, room, wait, vitals, is: () => { const { snowLies, frost, ice } = sent.at(-1)!; return [snowLies, frost, ice]; } };
  };
  it('is what the rooms say, each of its own', () => {
    const { light, room, is } = walk();
    expect(is()).toEqual([0, 0, 0]);
    room(['A Narrow Mountain Trail', 'There is a lot of snow on the ground.', 'Exits: -north-, -east-.']);
    expect(is()).toEqual([1, 0, 0]);
    room(['There is some snow on the ice.', 'The water is frozen solid.']);
    room(['There is some snow on the ground.', 'The ground is frozen solid.']);
    expect(is()).toEqual([0.5, 1, 1]);
    room(["You don't see any more snow here."]);
    room(['The frost is leaving its hold of the ground.']);
    expect(is()).toEqual([0, 0.35, 1]);
    room(['There is no longer any ice here.']);
    room(['The ground no longer feels frosty.']);
    expect(is()).toEqual([0, 0, 0]);
    light.on(false);
  });
  it('is not over because one goes in at a door, and a frozen cave says nothing of the land', () => {
    const { light, room, is } = walk();
    room(['There is some snow on the ground.']);
    room(['Stairway', "You don't see any more snow here."], null);
    room(['The ground is slightly frosty.']);
    expect(is()).toEqual([0.5, 0, 0]);
    room(["You don't see any more snow here."], '~');
    expect(is()).toEqual([0, 0, 0]);
    light.on(false);
  });
  it('is trusted for a quarter of an hour, and forgotten with the character', () => {
    const { light, room, wait, vitals, is } = walk();
    room(['The ground is frozen solid.']);
    wait(TRUST_MS - 1000);
    expect(is()).toEqual([0, 1, 0]);
    wait(1000);
    expect(is()).toEqual([0, 0, 0]);
    room(['There is some snow on the ground.']);
    vitals.clear();
    wait(0);
    expect(is()).toEqual([0, 0, 0]);
    light.on(false);
  });
});

describe('the light through whole days', () => {
  const DT = 0.05, DEG = 180 / Math.PI;
  /** Days from the 1st of `month` on, looked at every 5 s as the map does; `off(s)`: how wrong the clock is then, in minutes of the game (seconds). */
  const days = (month: number, many: number, off: (s: number) => number = () => 0) => {
    const epoch = SEED_EPOCH;
    const start = epoch + momentSeconds(2973, month, 1, 12, 0);
    let s = 0;
    const game = { subscribe: () => {}, clock: { state: { epoch, precision: 'minute', lastSync: 0, reason: null } }, char: { vitals: new Map(Object.entries({ weather: ' ' })) } } as unknown as GameState;
    const l = new LightNow();
    let to: SkyNow | null = null;
    const m = new MapLight({ game, now: () => (start + s + off(s)) * 1000, send: (k) => l.set((to = k)) });
    m.on(true);
    const seen = { turn: 0, leap: 0, light: 0, sky: 0, noon: Infinity, crossings: 0 };
    let wasUp = to!.sun >= 0, since = 99;
    for (let i = 1; i < (many * 1440) / DT; i++) {
      s = i * DT;
      if (i % (5 / DT) === 0) m.look();
      const was = { dir: [...l.now.dir], sun: [...l.now.sun], sky: [...l.now.sky] };
      l.step(DT);
      l.creep(DT);
      const { now } = l;
      const up = to!.sun >= 0;
      since = up === wasUp ? since + DT : 0;
      if (up !== wasUp) seen.crossings++;
      wasUp = up;
      const turned = Math.acos(Math.min(1, now.dir.reduce((n, v, k) => n + v * was.dir[k]!, 0))) * DEG;
      const lit = Math.max(...was.sun);
      // (How far it turns is only seen when it shines.)
      if (lit > 0.011) seen.turn = Math.max(seen.turn, turned / DT);
      else seen.leap = Math.max(seen.leap, lit * turned);
      seen.light = Math.max(seen.light, ...now.sun.map((v, k) => Math.abs(v - was.sun[k]!) / DT));
      seen.sky = Math.max(seen.sky, ...now.sky.map((v, k) => Math.abs(v - was.sky[k]!) / DT));
      if (up && to!.day === 1 && since > 12) seen.noon = Math.min(seen.noon, Math.max(...now.sun));
    }
    m.on(false);
    return seen;
  };
  it('never leaps, turns fast or goes dark, in short days and long', () => {
    for (const month of [0, 7]) {
      const seen = days(month, 30);
      expect(seen.crossings).toBe(60);
      expect(seen.turn, 'degrees a second').toBeLessThan(5.1);
      expect(seen.light, 'the sun, a second').toBeLessThan(1.2);
      expect(seen.sky, 'the sky, a second').toBeLessThan(0.25);
      expect(seen.noon, 'the least of a day').toBeGreaterThan(0.8);
    }
  }, 60_000);
  it('lets the sun creep with the pictures there are, asks for none of its own, and leaves alone how much lives', () => {
    const l = new LightNow();
    const at = { sun: 0.3, day: 1, moon: 0, moonU: 0, weather: ' ', fog: '', place: 'open' } as unknown as SkyNow;
    l.set(at);
    l.calm(true);
    l.set({ ...at, sun: 0.305 });
    expect(l.step(0.016)).toBe(false);
    expect(l.idle).toBeGreaterThanOrEqual(200);
    for (let i = 0; i < 60; i++) l.creep(0.1);
    l.now.dir.forEach((v, i) => expect(v).toBeCloseTo(lightOf({ ...at, sun: 0.305 }).dir[i]!));
    expect([l.now.live, l.idle]).toEqual([0.6, Infinity]);
    l.calm(false);
    expect(l.now.live).toBe(1);
    // (Clouds are news, and glide.)
    l.set({ ...at, sun: 0.31, weather: '~' });
    expect(l.step(0.016)).toBe(true);
  });
  it('nor when the clock corrects itself by minutes', () => {
    // (Every 200 s it finds itself up to a quarter of an hour of the game's, or three hours, wrong.)
    for (const most of [15, 180]) {
      const seen = days(7, 6, (s) => Math.round(Math.sin(Math.floor(s / 200) * 12.9898) * most));
      expect(seen.turn).toBeLessThan(most === 15 ? 6 : 12);
      expect(seen.light).toBeLessThan(1.2);
    }
  }, 60_000);
});
