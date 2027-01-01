// `auto` against what the Landscape was measured to cost (Iris Xe, 1300 x 810 at 1.5: 2.37 million dots; `bench`, lower quarter): whatever card
// there is and wherever one goes, it settles, and on a level the card bears.
import { describe, expect, it } from 'vitest';
import { Auto, LEVEL_NAMES, fineOf, levelAt } from '../core/map3d/levels';

const DOTS = 1300 * 810 * 1.5 ** 2;
/** ms by place: Low (0.8 of the dots each way), Medium, High, Max. */
const TOOK: Record<string, readonly [number, number, number, number]> = {
  own: [3.7, 6.9, 8.4, 16.5],
  wood: [4.5, 7.3, 9.4, 20.3],
  'wood at 45': [5.5, 9.5, 10.8, 19.7],
  river: [4.9, 8.1, 8.9, 16.8],
  Bree: [4.7, 7.2, 7.6, 9.9],
  cave: [5.2, 7.1, 7.2, 10.8],
  'far out': [4.8, 8.5, 8.8, 16.5],
};
const PLACES = Object.keys(TOOK);
/** So much of a picture does not go by its dots (pace.ts). */
const FIXED = 0.45;
const dotsAt = (fine: number, screen: number): number => Math.min(levelAt(fine).dots, screen * levelAt(fine).over ** 2);
/** A picture on a card so many times as quick. */
function took(fine: number, place: string, screen: number, quick: number): number {
  const all = dotsAt(fine, screen) / (DOTS * (fine ? 1 : 0.64));
  return (TOOK[place]![fine]! * (FIXED + (1 - FIXED) * all)) / quick;
}
/** An hour's play, half a minute at each place in turn from the `first`: the levels it went through. */
function play(quick: number, screen: number, first: number): number[] {
  const auto = new Auto(), went = [auto.fine];
  for (let t = 0; t < 3600e3; t += 250) {
    const place = PLACES[(first + Math.floor(t / 30e3)) % PLACES.length]!;
    if (auto.look(t, took(auto.fine, place, screen, quick), dotsAt(auto.fine, screen))) went.push(auto.fine);
  }
  return went;
}
const SCREENS = { small: 1366 * 768, full: 1920 * 1080, laptop: 2880 * 1800, large: 3840 * 2160 };

describe('auto, by what the levels cost', () => {
  it('gives a good card Max, and never takes it back', () => {
    for (const quick of [6, 8, 12, 30]) for (const [name, screen] of Object.entries(SCREENS)) for (let i = 0; i < PLACES.length; i++) expect(play(quick, screen, i), `${quick} ${name} ${PLACES[i]}`).toEqual([fineOf('high'), fineOf('max')]);
  });
  it('keeps High on what it was measured on', () => {
    for (const screen of Object.values(SCREENS)) for (let i = 0; i < PLACES.length; i++) expect(play(1, screen, i)).toEqual([fineOf('high')]);
  });
  it('goes down for a weak one to what it bears, and does not come and go', () => {
    for (const quick of [0.08, 0.12, 0.17, 0.25, 0.35, 0.5, 0.7, 1.4, 2, 2.8, 3.5, 4.5]) for (const [name, screen] of Object.entries(SCREENS)) for (let i = 0; i < PLACES.length; i++) {
      const went = play(quick, screen, i), last = went.at(-1)!, told = `${quick} ${name} ${PLACES[i]}: ${went.map((f) => LEVEL_NAMES[f]).join(' ')}`;
      const worst = Math.max(...PLACES.map((p) => took(last, p, screen, quick)));
      if (last) expect(worst, told).toBeLessThan(29);
      expect(went.length, told).toBeLessThanOrEqual(5);
      // (Up from High and back again would be the worst of it.)
      expect(went.includes(fineOf('max')) && last < fineOf('max'), told).toBe(false);
    }
  });
});
