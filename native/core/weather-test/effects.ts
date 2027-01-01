// Every weather effect of the app, one by one, for `#weather test`: what to
// look at and what makes it. Each begins from the same clear day with nothing
// going on, does its `acts`, and begins again after `dur` s, eased this time:
// what comes is seen to go as well. Pure data (run.ts plays it).

import { ZONE_PLACES } from '../zone-try';
import type { WeatherState } from '../../../src/weather/protocol';
import { TURN_S } from '../../../src/weather/sunturn';
import { DAY, type LifeAct, NIGHT } from '../sky2/demo';
import type { LifeWord } from '../sky2/plan';

export interface Effect {
  /** Kept in the file of marks: never changed, never used again for another. */
  id: string;
  group: string;
  title: string;
  look: string;
  /** s */
  dur: number;
  acts: readonly (readonly [number, LifeAct])[];
}
type Row = readonly [id: string, title: string, look: string, dur: number, ...acts: (readonly [number, LifeAct])[]];

const pin = (p: Partial<WeatherState>): LifeAct => ({ pin: p });
const day = (p: Partial<WeatherState> = {}): readonly [number, LifeAct] => [0, { pin: { ...DAY, ...p }, instant: true }];
const night = (p: Partial<WeatherState> = {}): readonly [number, LifeAct] => [0, { pin: { ...NIGHT, ...p }, instant: true }];
const MOON: Partial<WeatherState> = { moonUp: true, moonU: 0.3, moonPhase: 0.9 };
const life = (at: number, w: LifeWord): readonly [number, LifeAct] => [at, { life: w }];
/** One kind of high sky (sky2/passes/clouds.ts KINDS), until the next effect. */
const kind = (n: number): readonly [number, LifeAct] => [0, { sky: `kind.${n}` }];
const month = (m: number): readonly [number, LifeAct] => [0, { month: m }];
/** Sunrises and sunsets so many times the game's pace. */
const PACE = 3;
const TURN = TURN_S / PACE;

const SKY: readonly Row[] = [
  ['day', 'Clear day', 'the blue of the day; is it even, and calm behind the text?', 20, day()],
  ['stars', 'Stars', 'a clear night without a moon', 20, night()],
  ['moon', 'Moon', 'the moon nearly full, its light on the panes', 20, night(MOON)],
  ['moon-new', 'Thin moon', 'a crescent', 20, night({ ...MOON, moonPhase: 0.15 })],
  ['sunrise', 'Sunrise', `a whole one at ${PACE} times its pace: the first light at the right, rays, then the blue`, TURN + 8, night(), [1, { speed: PACE }], [1, { emit: 'sun.rise', data: { from: -TURN_S } }], [TURN + 1, pin({ clock: 'day', sunU: 0 })], [TURN + 2, { speed: 1 }]],
  ['sunset', 'Sunset', `a whole one at ${PACE} times its pace: rays at the left, a warm dusk, the first stars`, TURN + 8, day({ sunU: 0.98 }), [1, { speed: PACE }], [1, { emit: 'sun.set', data: { from: -TURN_S } }], [TURN + 1, pin({ clock: 'night', sunU: -1 })], [TURN + 2, { speed: 1 }]],
  ['dust', 'Sun rays', 'the sun comes through for a while, with dust in its rays', 24, day(), month(7), life(1, 'dust')],
  ['evening-star', 'Evening star', 'one bright star low in the sky', 24, night(), life(1, 'star')],
];
const CLOUDS: readonly Row[] = [
  ['clouds-day', 'Clouds: veils', 'the commonest sky: threads and hooks of ice, no shape twice, much open blue', 30, day({ weather: '~' }), kind(0)],
  ['clouds-blue', 'Clouds: open blue', 'a nearly clear day with a few veils', 24, day({ weather: '~' }), kind(1)],
  ['clouds-flakes', 'Clouds: broken flakes', 'larger flakes with blue between them', 24, day({ weather: '~' }), kind(2)],
  ['clouds-fleece', 'Clouds: a field of small flakes', 'the rarest: small heaps in a field', 24, day({ weather: '~' }), kind(3)],
  ['clouds-lone', 'A lone cloud grows', 'low at the right: half a minute of nothing, then shreds that join and build upwards for over a minute', 170, day({ weather: '~' }), kind(1), [0, { sky: 'lone' }]],
  ['clouds-moon', 'Clouds and moon', 'the same at night, lit by the moon', 40, night({ ...MOON, weather: '~' })],
  ['clouds-dark', 'Clouds without a moon', 'the same in the dark', 30, night({ weather: '~' })],
  ['clouds-come', 'Clouds come', 'veils come softly to a clear sky, and it clears again', 60, day(), [2, pin({ weather: '~' })], [35, pin({ weather: ' ' })]],
  ['clouds-sunset', 'Clouds at sunset', `the colours on the clouds, at ${PACE} times the pace`, TURN + 8, day({ sunU: 0.98, weather: '~' }), [1, { speed: PACE }], [1, { emit: 'sun.set', data: { from: -TURN_S } }], [TURN + 1, pin({ clock: 'night', sunU: -1 })], [TURN + 2, { speed: 1 }]],
];
const RAIN: readonly Row[] = [
  ['rain-day', 'Rain by day', 'thin single drops that fall straight down, few near and finer far off; small splashes and running drops on the panes', 30, day({ weather: "'" })],
  ['rain-night', 'Rain at night', 'the same in the dark', 30, night({ weather: "'" })],
  ['heavy-day', 'Downpour by day', 'the same rain, more of it, a little faster; more splashes', 30, day({ weather: '"' })],
  ['heavy-night', 'Downpour at night', 'the same in the dark', 30, night({ weather: '"' })],
  ['rain-gust', 'Gust in the rain', 'the rain leans a very little, from the right and on, and falls straight again: hardly seen', 14, day({ weather: '"' }), [3, { emit: 'gust' }]],
  ['rain-comes', 'Rain comes and goes', 'the cover draws in, the first drops after some 4 seconds; then they thin out and the sky opens', 85, day({ weather: '~' }), [3, pin({ weather: "'" })], [45, pin({ weather: '~' })]],
  ['drip', 'Drops on the iron', 'without rain: drops run down the sides of the panes and leave a wet line that dries', 24, day(), life(1, 'drip'), life(7, 'drip')],
];
const SNOW: readonly Row[] = [
  ['snow-day', 'Snow by day', 'many small slow flakes far off, few near ones; follow a large one: it glides, and keeps its size', 40, day({ weather: '*' }), month(0)],
  ['snow-night', 'Snow at night', 'the same in the dark, paler and fewer: snow, not stars', 40, night({ weather: '*' }), month(0)],
  ['snow-gust', 'Gust in the snow', 'the wind leans all of it for a moment and lets go: seen, but calm', 14, day({ weather: '*' }), month(0), [3, { emit: 'gust' }]],
  ['snow-comes', 'Snow comes and goes', 'the cover, then the first flakes, from above; it ends from above too, before the blue', 95, day({ weather: '~' }), month(0), [3, pin({ weather: '*' })], [55, pin({ weather: '~' })]],
  ['icicles', 'Icicles', 'they hang under the floating panes (there must be one), in uneven groups', 34, night(), month(0), life(1, 'icicles')],
  ['thaw', 'Thaw', 'the icicles melt away', 36, night(), month(0), life(0.5, 'icicles'), life(20, 'thaw')],
];
const FOG: readonly Row[] = [
  ['fog-day', 'Thin fog by day', 'a very thin cloud, thicker low down: soft banks that go slowly past each other, no jumps', 40, day({ fog: '-' })],
  ['fog-night', 'Thin fog at night', 'the same in the dark, and the moon through it', 40, night({ ...MOON, fog: '-' })],
  ['dense-day', 'Dense fog by day', 'the same, only thicker; one sees it move, and the text is still easy to read', 40, day({ fog: '=' })],
  ['dense-night', 'Dense fog at night', 'the same in the dark; the moon is a soft light without an edge', 40, night({ ...MOON, fog: '=' })],
  ['fog-comes', 'Fog comes and lifts', 'from a clear day to dense fog, and back, at twice its pace: wisps low down first, that thicken and rise; gone from above', 56, day(), [1, { speed: 2 }], [2, pin({ fog: '=' })], [28, pin({ fog: '' })], [54, { speed: 1 }]],
  ['fog-rain', 'Fog and rain', 'both at once; the clouds are only just seen through it', 30, day({ fog: '-', weather: "'" })],
];
const THUNDER: readonly Row[] = [
  ['bolt-night', 'Lightning at night', 'the cover lit from inside, and a thin bolt far off; at most two weaker flashes after it', 8, night({ weather: '"' }), [2, { emit: 'strike' }]],
  ['bolt-day', 'Lightning by day', 'the same by day, paler: the light stays in the cloud', 8, day({ weather: '"' }), [2, { emit: 'strike' }]],
  ['storm', 'Thunderstorm', 'downpour, gusts and four strikes, near and far, some with a bolt and some without', 24, night({ weather: '"' }), [2, { emit: 'strike' }], [6, { emit: 'gust' }], [9, { emit: 'strike' }], [10.5, { emit: 'strike' }], [17, { emit: 'strike' }]],
];
const LIGHTS: readonly Row[] = [
  ['shoot', 'Shooting star', 'one, thin and far off, nearly across the window; it swells softly once on its way', 7, night(), [2, { emit: 'shoot' }]],
  ['fireball', 'Fireball', 'a larger one breaks, without a flash; its pieces fly far, unevenly, and a faint trail drifts away', 13, night(), life(2, 'fireball')],
  ['aurora', 'Northern lights', 'faint, come in half a minute: a curtain with one slow fold, two fainter behind', 80, night(), month(0), life(1, 'aurora')],
];
const DOORS: readonly Row[] = [
  ['indoors', 'In and out of a house', 'the weather fades out indoors and comes back outside', 20, day({ weather: "'" }), [4, { place: 'house' }], [12, { place: 'field' }], [12, pin({ weather: "'" })]],
  ['cave', 'In and out of a cave', 'the same, into the dark', 20, day({ weather: '~' }), [4, { place: 'cave' }], [12, { place: 'mountains' }], [12, pin({ weather: '~' })]],
];

/** What the ground shows of a place, by day and at night. */
const PLACES: readonly (readonly [string, string, string])[] = [
  ['town', 'Town', 'roofs, smoke from the chimneys, lamps in the windows at night'],
  ['orctown', 'Town of orcs', 'dens, leaning huts and stakes, a crooked tower, a few red fires at night'],
  ['elventown', 'Town of elves', 'slender towers, a way on arches, pale lamps in the trees at night'],
  ['smials', 'Hobbits\' town', 'round hills with round doors, smoke, warm round windows at night'],
  ['mountains', 'Mountains', 'a great mountain with a long shoulder, lower ones far off, mist at their feet'],
  ['river', 'Water', 'a shore and its reflection, slow ripples, the light on the water'],
  ['underwater', 'Under water', 'the surface above, stones and weed at the bottom'],
  ['forest', 'Forest', 'lines of trees in mist, a trunk close by'],
  ['shire', 'Light wood', 'one stands among the trunks, in warm light'],
  ['mirkwood', 'Mirkwood', 'one stands among dark trunks: webs, and something that looks back'],
  ['field', 'Open land', 'low hills, a tree by itself, grass'],
];
const SCENERY = PLACES.flatMap(([w, title, look]): Row[] => [
  [`${w}-day`, `${title} by day`, look, 30, day(), [0, { place: w }]],
  [`${w}-night`, `${title} at night`, look, 30, night(MOON), [0, { place: w }]],
]);

/** The zones that have pictures of their own (zone-try.ts): by day all the layouts of a kind, one after another; at night the first. */
const KIND_S = 14;
const BY_ZONE = ZONE_PLACES.filter((z) => z.first).flatMap((z): Row[] => {
  const word = z.words[0]!, all = ZONE_PLACES.filter((o) => o.words[0]!.replace(/-\d+$/, '') === word);
  return [
    [`${word}-day`, `${z.title} by day`, all.length > 1 ? `${z.say}: ${all.length} pictures, one after another` : z.say, Math.max(30, KIND_S * all.length), day(), ...all.map((o, i) => [i * KIND_S, { place: o.words[0]! }] as const)],
    [`${word}-night`, `${z.title} at night`, z.say, 30, night(MOON), [0, { place: word }]],
  ];
});

/** What lives: a season (month), day or night, how long it takes, and where it needs to be. */
const LIVES: readonly (readonly [LifeWord, string, string, number, 'day' | 'night', number, string?])[] = [
  ['birds', 'Flock of birds', 'do they and their wing beats move smoothly?', 7, 'day', 20],
  ['geese', 'Geese', 'a wedge of them', 4.2, 'day', 22],
  ['crows', 'Crows', 'they rise and leave', 9.8, 'day', 18],
  ['gulls', 'Gulls', 'over the water', 7, 'day', 22, 'river'],
  ['swallows', 'Swallows', 'they hunt, quick and low', 7, 'day', 20],
  ['eagle', 'Eagle', 'it circles high up', 7, 'day', 30, 'mountains'],
  ['starlings', 'Starlings', 'a cloud of them', 9.8, 'day', 30],
  ['bats', 'Bats', 'by the light of the moon, in the free sky beside the text', 7, 'night', 18],
  ['moths', 'Night moths', 'two or three, small and pale', 7, 'night', 22],
  ['owl', 'Owl', 'one, without a sound', 7, 'night', 20, 'forest'],
  ['web', "Spider's web", 'in a corner of a pane', 9.8, 'day', 26],
];
const LIFE = LIVES.map(([w, title, look, m, when, dur, place]): Row =>
  [w, title, look, dur, when === 'day' ? day() : night(MOON), month(m), ...(place ? ([[0, { place }]] as const) : []), life(1, w)]);

/** Follows the Weather switch, as all of the sky. */
const SPELL: readonly Row[] = [
  ['darkness', 'Darkness spell', 'black mist rises and closes over the sky, wholly when the spell grows; it stays some ten seconds and lifts by itself', 36, day(), [2, { emit: 'darkness.start' }], [9, { emit: 'darkness.grow' }]],
];

const BODY: readonly Row[] = [
  ['stunned', 'Stunned', 'the screen jolts', 8, day(), [2, pin({ position: 'stunned' })], [6, pin({ position: 'standing' })]],
  ['incapacitated', 'Incapacitated', 'the colours drain, and a faint heartbeat glows along the edges', 20, day(), [2, pin({ position: 'incapacitated' })], [13, pin({ position: 'standing' })]],
  ['dying', 'Dying', 'grey and dark, a stronger heartbeat along the edges, and it heals', 24, day(), [2, pin({ position: 'dying' })], [14, pin({ position: 'standing' })]],
];

const GROUPED: readonly (readonly [string, readonly Row[]])[] = [
  ['Sky', SKY], ['Clouds', CLOUDS], ['Rain', RAIN], ['Snow and ice', SNOW], ['Fog', FOG], ['Darkness', SPELL], ['Thunder', THUNDER], ['Lights at night', LIGHTS], ['In and out', DOORS],
  ['Scenery', SCENERY], ['Scenery by zone', BY_ZONE], ['Life', LIFE], ['Character effects', BODY],
];
export const GROUPS: readonly string[] = GROUPED.map(([g]) => g);
export const EFFECTS: readonly Effect[] = GROUPED.flatMap(([group, rows]) => rows.map(([id, title, look, dur, ...acts]) => ({ id, group, title, look, dur, acts })));
