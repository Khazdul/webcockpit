import { describe, expect, it } from 'vitest';
import { Crowd, type Someone } from '../core/map3d/crowd';

const middle = (r: number): [number, number] => [r + 0.5, 0.5];
const FPS = 60;
/** `at(t)`: who is where. Every picture of so many seconds. */
const play = (seconds: number, at: (t: number) => Someone[], see: (c: Crowd, t: number) => void): void => {
  const c = new Crowd();
  for (let i = 0; i < seconds * FPS; i++) {
    c.step(at(i / FPS), middle, 1 / FPS, i === 0);
    for (const w of c.all.values()) w.draw(w.place[0], w.place[1], 1);
    see(c, i / FPS);
  }
};
const company = (rooms: readonly number[]): Someone[] => rooms.map((room, i) => ({ id: i ? i : null, room }));

describe('everybody on the map', () => {
  it('walks together when they come together, each in the same place all the way', () => {
    play(6, (t) => company([0, 0, 0, 0].map(() => Math.floor(t / 0.5))), (c) => {
      const all = [...c.all.values()];
      expect(new Set(all.map((w) => w.stride.x)).size).toBe(1);
      expect(all.map((w) => w.place)).toEqual([[0, 4], [1, 4], [2, 4], [3, 4]]);
    });
  });
  it('keeps the places while one lags a beat of the game', () => {
    for (const late of [0.02, 0.25, 0.28]) play(6, (t) => company([t, t, t - late, t].map((v) => Math.floor(Math.max(0, v) / 0.5))), (c) => {
      expect([...c.all.values()].map((w) => w.place)).toEqual([[0, 4], [1, 4], [2, 4], [3, 4]]);
    });
  });
  it('is in the new room within 90 ms, the others as the player', () => {
    play(3, (t) => company([0, Math.floor(t / 0.25)]), (c, t) => {
      if (t % 0.25 > 0.09) expect(c.all.get(1)!.stride.x).toBe(Math.floor(t / 0.25) + 0.5);
    });
  });
  it('closes up softly when the others have gone for good, and makes way at once for one who comes', () => {
    let was: number | null = null;
    let most = 0;
    const seen: string[] = [];
    play(6, (t) => company(t < 1 ? [0, 0] : t < 3 ? [0, 1] : [0, 0]), (c, t) => {
      const w = c.all.get(null)!;
      const n = w.drawn.y;
      if (was !== null) most = Math.max(most, Math.abs(n - was));
      was = n;
      if (Math.abs(t - 1.5) < 0.005 || Math.abs(t - 1.95) < 0.005 || Math.abs(t - 3.3) < 0.005) seen.push(`${w.place}`);
    });
    expect(seen).toEqual(['0,2', '0,1', '0,2']);
    expect(most).toBeLessThan(0.15);
  });
  it('shows one who walks off alone large soon, with a name then', () => {
    for (const n of [2, 6]) play(3, (t) => company([...Array<number>(n - 1).fill(0), t < 1 ? 0 : 1]), (c, t) => {
      const w = c.all.get(n - 1)!;
      if (t > 1.02 && t < 1.25) expect([w.place, w.waits]).toEqual([[n - 1, n], true]);
      if (t > 1.35) expect([w.place, w.waits]).toEqual([[0, 1], false]);
    });
  });
  it('leaves one who goes a beat ahead as small as they are, and without a name', () => {
    for (const pace of [0.5, 0.75]) play(6, (t) => company([t, t + 0.25].map((v) => Math.floor(v / pace))), (c, t) => {
      const w = c.all.get(1)!;
      if (t > pace) expect([w.place, w.waits]).toEqual([[1, 2], w.room !== c.all.get(null)!.room]);
    });
  });
  it('never has two in the same place', () => {
    let seed = 5;
    const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const at = Array.from({ length: 6 }, () => Array.from({ length: 60 }, () => Math.floor(rnd() * 3)));
    play(14, (t) => company(at.map((r) => r[Math.floor(t / 0.25)]!)), (c) => {
      const places = [...c.all.values()].map((w) => `${w.room}:${w.place[0]}`);
      expect(new Set(places).size).toBe(places.length);
    });
  });
  it('has one from far off or from nowhere there at once', () => {
    const c = new Crowd();
    c.step(company([0, 0]), middle, 0.016, true);
    c.step(company([0, 40]), middle, 0.016);
    expect(c.all.get(1)!.stride.x).toBe(40.5);
    c.step(company([0]), middle, 0.016);
    expect(c.all.has(1)).toBe(false);
    c.step(company([0, 3]), middle, 0.016);
    expect(c.all.get(1)!.stride.x).toBe(3.5);
  });
});
