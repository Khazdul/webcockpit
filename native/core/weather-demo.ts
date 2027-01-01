// `#weather demo`: what the weather does, for a player, in a little over a
// minute. (All of it, one thing at a time, is `#weather test`: weather-test/.)
// Pure data, played as the web's scripts are (core/weather.ts).

import type { DemoStep } from '../../src/weather/demo-script';
import { TURN_S } from '../../src/weather/sunturn';
import { type LifeAct, NIGHT, scripted } from './sky2/demo';

/** The sunrise so many times the game's pace; clouds and moon too. */
const FAST = 6;
const steps: readonly { title: string; look: string; dur: number; acts: readonly (readonly [number, LifeAct])[] }[] = [
  { title: 'Night · stars', look: 'a clear night and a shooting star', dur: 8, acts: [[0, { pin: NIGHT, instant: true }], [3, { emit: 'shoot' }]] },
  { title: 'Sunrise', look: 'the stars fade and the first light comes from the right', dur: TURN_S / FAST, acts: [[0, { speed: FAST }], [0, { emit: 'sun.rise', data: { from: -TURN_S } }]] },
  { title: 'Day · clouds and rain', look: 'clouds come in, then rain', dur: 13, acts: [[0, { pin: { clock: 'day', sunU: 0.15, weather: '~' } }], [5, { speed: 1 }], [5, { pin: { weather: "'" } }]] },
  { title: 'Thunderstorm', look: 'a downpour in the dark, and lightning', dur: 12, acts: [[0, { pin: { clock: 'night', sunU: -1, weather: '"' } }], [4, { emit: 'strike' }], [8, { emit: 'strike' }]] },
  { title: 'Snow', look: 'the rain turns to snow; a gust takes hold of it', dur: 11, acts: [[0, { pin: { weather: '*' } }], [6, { emit: 'gust' }]] },
  { title: 'Fog', look: 'fog comes in low and thickens', dur: 10, acts: [[0, { pin: { weather: '~', fog: '=' } }]] },
  { title: "Back to the game's weather", look: 'to try one yourself: #weather rain night', dur: 3, acts: [[0, { release: true }]] },
];
export const SHORT_STEPS: readonly DemoStep[] = scripted(steps);
