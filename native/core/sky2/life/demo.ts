// `#weather demo life`: the living things one after the other, a year of
// them in about four minutes, with a line of what to look at. Pure data,
// played as the web's scripts are (core/weather.ts).

import type { WeatherState } from '../../../../src/weather/protocol';
import type { DemoAction, DemoStep } from '../../../../src/weather/demo-script';
import type { LifeWord } from './plan';

/** Beside the web's: a thing by its name; the month held fast. */
export type LifeAct = DemoAction | { life: LifeWord } | { month: number } | { place: string };
type Step = Omit<DemoStep, 'acts' | 'signal'> & { acts: readonly (readonly [number, LifeAct])[] };

const DAY: Partial<WeatherState> = { weather: ' ', fog: '', light: '', position: 'standing', dayAt: -1, nightAt: -1, moonRiseAt: -1, moonSetAt: -1, clock: 'day', sunU: 0.4, moonUp: false };
const NIGHT: Partial<WeatherState> = { ...DAY, clock: 'night', sunU: -1 };
const steps: readonly Step[] = [
  { title: 'Spring · blossom', look: 'petals come with the wind, turn, and settle on the panes', dur: 14, acts: [[0, { pin: DAY, instant: true }], [0, { month: 4.2 }], [0.5, { life: 'petals' }], [3, { life: 'petals' }], [5, { life: 'perch' }]] },
  { title: 'Spring · the geese come home', look: 'a wedge of geese, and the one that sat on a pane flies', dur: 14, acts: [[0, { life: 'geese' }], [9, { emit: 'gust' }]] },
  { title: 'Summer · swallows and an eagle', look: 'swallows hunt before the rain; high up an eagle circles', dur: 20, acts: [[0, { month: 7 }], [0, { life: 'swallows' }], [4, { life: 'eagle' }], [8, { life: 'seeds' }]] },
  { title: 'Rain · drops on the glass', look: 'drops grow, let go, run and take others along', dur: 22, acts: [[0, { pin: { weather: "'" } }], [1, { life: 'drops' }], [12, { life: 'drops' }], [14, { pin: { weather: ' ' } }]] },
  { title: 'A summer night', look: 'bats, then fireflies low down, and moths at the lamp', dur: 24, acts: [[0, { pin: NIGHT }], [3, { life: 'bats' }], [6, { life: 'fireflies' }], [8, { life: 'moths' }], [16, { life: 'thaw' }]] },
  { title: 'Falling stars', look: 'one, a fireball, and then a shower of them', dur: 22, acts: [[1, { emit: 'shoot' }], [5, { life: 'fireball' }], [11, { life: 'shower' }]] },
  { title: 'Autumn · leaves', look: 'leaves fall, lie on the panes and gather in the corner', dur: 20, acts: [[0, { pin: DAY }], [0, { month: 9.8 }], [1, { life: 'leaves' }], [5, { life: 'leaves' }], [9, { life: 'web' }], [11, { emit: 'gust' }]] },
  { title: 'Autumn · starlings', look: 'a cloud of starlings before the night', dur: 24, acts: [[0, { life: 'starlings' }]] },
  { title: 'Winter · frost', look: 'frost grows in from the corners, icicles under the irons', dur: 24, acts: [[0, { pin: NIGHT }], [0, { month: 0 }], [1, { life: 'frost' }], [1, { life: 'icicles' }]] },
  { title: 'Winter · northern lights', look: 'slow curtains in the north, on a rare cold clear night', dur: 34, acts: [[0, { life: 'aurora' }]] },
  { title: 'A morning after rain', look: 'a snail on the iron beside the dock, a ladybird on a pane', dur: 24, acts: [[0, { life: 'thaw' }], [0, { month: 7 }], [0, { pin: DAY }], [0.5, { life: 'drip' }], [3, { life: 'snail' }], [8, { life: 'beetle' }]] },
  { title: 'By the water', look: 'a butterfly rests and opens its wings, a dragonfly stands in the air, a feather sails down', dur: 30, acts: [[0, { place: 'river' }], [0, { life: 'butterfly' }], [9, { life: 'dragonfly' }], [16, { life: 'feather' }]] },
  { title: 'At the inn', look: 'smoke rings, and a mouse when it is quiet', dur: 26, acts: [[0, { place: 'inn' }], [2, { life: 'rings' }], [9, { life: 'mouse' }]] },
  { title: 'In a cave', look: 'something hangs under an iron, and it is not asleep', dur: 20, acts: [[0, { place: 'cave' }], [3, { life: 'roost' }]] },
  { title: 'Far out at night', look: 'fires on a hill, eyes in the dark, two stars at once', dur: 30, acts: [[0, { place: 'field' }], [0, { pin: NIGHT }], [2, { life: 'fires' }], [12, { life: 'eyes' }], [20, { life: 'twin' }], [26, { life: 'gleam' }]] },
  { title: 'Told of afterwards', look: 'very seldom, and only where it belongs: a dragon before the moon', dur: 28, acts: [[0, { life: 'thaw' }], [0, { life: 'dragon' }]] },
];
export const LIFE_STEPS: readonly DemoStep[] = steps.map((s) => ({ ...s, signal: '', acts: s.acts as DemoStep['acts'] }));
