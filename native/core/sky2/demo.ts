// `#weather demo life`: the living things one after the other, a year of
// them in about three minutes, with a line of what to look at. Pure data,
// played as the web's scripts are (core/weather.ts).

import type { WeatherState } from '../../../src/weather/protocol';
import type { DemoAction, DemoStep } from '../../../src/weather/demo-script';
import type { LifeWord } from './plan';

/** Beside the web's: a thing by its name; the month held fast; one kind of high sky (passes/clouds.ts KINDS) or a lone cloud. */
export type LifeAct = DemoAction | { sky: 'lone' | `kind.${number}` } | { life: LifeWord } | { month: number } | { place: string };
type Step = Omit<DemoStep, 'acts' | 'signal'> & { acts: readonly (readonly [number, LifeAct])[] };

export const DAY: Partial<WeatherState> = { weather: ' ', fog: '', light: '', position: 'standing', dayAt: -1, nightAt: -1, moonRiseAt: -1, moonSetAt: -1, clock: 'day', sunU: 0.4, moonUp: false };
export const NIGHT: Partial<WeatherState> = { ...DAY, clock: 'night', sunU: -1 };
const steps: readonly Step[] = [
  { title: 'Spring · the geese come home', look: 'a wedge of geese, and crows that rise', dur: 18, acts: [[0, { pin: DAY, instant: true }], [0, { month: 4.2 }], [0.5, { life: 'geese' }], [8, { life: 'crows' }]] },
  { title: 'Summer · swallows and an eagle', look: 'swallows hunt before the rain; high up an eagle circles', dur: 20, acts: [[0, { month: 7 }], [0, { life: 'swallows' }], [4, { life: 'eagle' }]] },
  { title: 'By the water', look: 'gulls over the water', dur: 20, acts: [[0, { place: 'river' }], [1, { life: 'gulls' }]] },
  { title: 'A summer night', look: 'bats, and an owl without a sound', dur: 24, acts: [[0, { place: 'field' }], [0, { pin: NIGHT }], [3, { life: 'bats' }], [12, { life: 'owl' }]] },
  { title: 'Falling stars', look: 'one, and then a fireball', dur: 14, acts: [[1, { emit: 'shoot' }], [5, { life: 'fireball' }]] },
  { title: 'Autumn · a web', look: "a spider's web in the corner above the dock", dur: 14, acts: [[0, { pin: DAY }], [0, { month: 9.8 }], [1, { life: 'web' }], [9, { emit: 'gust' }]] },
  { title: 'Autumn · starlings', look: 'a cloud of starlings before the night', dur: 24, acts: [[0, { life: 'starlings' }]] },
  { title: 'Winter · icicles', look: 'icicles under the irons', dur: 20, acts: [[0, { pin: NIGHT }], [0, { month: 0 }], [1, { life: 'icicles' }]] },
  { title: 'Winter · northern lights', look: 'slow curtains in the north, on a rare cold clear night', dur: 34, acts: [[0, { life: 'aurora' }]] },
];
/** As the web's own script (core/weather.ts plays both). */
export const scripted = (all: readonly Step[]): readonly DemoStep[] => all.map((s) => ({ ...s, signal: '', acts: s.acts as DemoStep['acts'] }));
export const LIFE_STEPS: readonly DemoStep[] = scripted(steps);
