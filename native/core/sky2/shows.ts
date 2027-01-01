// What of the sky is shown: three switches of Settings, Weather, none under
// another (core/weather.ts). What befalls the character is a category (`body`). Pure.

export interface Shows {
  /** The sky, and all that falls, drifts and shines in it. */
  weather: boolean;
  /** Town, mountains, woods, water. */
  scenery: boolean;
  /** Birds, bats, an owl, a spider's web. */
  life: boolean;
}
export const ALL_SHOWN: Readonly<Shows> = { weather: true, scenery: true, life: true };
export const NONE_SHOWN: Readonly<Shows> = { weather: false, scenery: false, life: false };
export const anyShown = (s: Readonly<Shows>): boolean => s.weather || s.scenery || s.life;
export const sameShown = (a: Readonly<Shows>, b: Readonly<Shows>): boolean => a.weather === b.weather && a.scenery === b.scenery && a.life === b.life;
