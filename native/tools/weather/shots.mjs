// The films of each group of effects, for reel.sh: node shots.mjs list | node shots.mjs <name …>, also a zone's (`shire-wood-2-night`) (the shots as JSON for reel.mjs; how a shot is written: core/sky2/check.ts).
// The owner's outer screen, 2560x1440; the film is the part right of the text, for scenery the lower part. Those with panes ("-panes", web, hurt, dying) show the whole window with made-up text (text.png).
const G = { scale: 1, size: [2560, 1440], bare: true, panes: 'none' };
const crop = [1120, 0, 1440, 900];
const day = (w, o = {}) => ({ weather: w, clock: 'day', sunU: 0.4, ...o });
const night = (w, o = {}) => ({ weather: w, clock: 'night', ...o });
const MOON = { moonUp: true, moonU: 0.3, moonPhase: 0.9 };
const film = (seconds, o = {}) => ({ seconds, slow: seconds, crop, ...o });
const still = (state, s = 6, after = 14, more = {}) => ({ state, after, ...G, ...more, film: film(s) });
/** From one state to another, one second into the film. */
const turn = (from, state, s, more = {}) => ({ from, state, change: s - 1, after: s + 6, ...G, ...more, film: film(s) });
/** Something that happens, `at` seconds into a film of `s`. */
const event = (state, s, evs, more = {}) => ({ state, after: s + 8, events: evs.map(([at, name]) => [s - at, name]), ...G, ...more, film: film(s) });
/** With the dock and floating panes: what runs along edges, what lies on them. The whole window. */
const PANES = { bare: false, panes: 'both' };
const whole = (s) => ({ seconds: s, slow: s });
const scene = (place, name) => ({ [`${name}`]: { state: day(' '), place, after: 14, ...G, film: { ...film(6), crop: [1120, 540, 1440, 900] } }, [`${name}-night`]: { state: night(' ', MOON), place, after: 14, ...G, film: { ...film(6), crop: [1120, 540, 1440, 900] } } });
/** A zone's picture by the word `#weather` has for it (core/zone-try.ts): shire-wood, shire-open-2; and -night, -dusk, -rain, -snow, `-goer` (what goes about there comes at once). */
const HOURS = { day: { state: day(' ') }, night: { state: night(' ', MOON) }, dusk: { set: -26, state: day(' ') }, rain: { state: day("'") }, snow: { state: day('*') } };
const zoned = (word) => {
  const m = /^((?:[a-z]+-)+(?:town|wood|open|road|heights|water)(?:-\d+)?)((?:-(?:day|night|dusk|rain|snow|goer))*)$/.exec(word);
  if (!m) return null;
  const how = m[2].split('-').filter(Boolean), hour = HOURS[how.find((h) => h !== 'goer') ?? 'day'];
  return { ...hour, place: { zone: m[1] }, after: 14, ...G, ...(how.includes('goer') ? { goer: true } : {}), film: { ...film(6), crop: [1120, 540, 1440, 900] } };
};
const flies = (name, st, s, more = {}) => ({ [name]: event(st, s, [[1, name]], more) });

export const GROUPS = {
  sky: {
    day: still(day('~'), 8, 20), come: turn(day(' '), day('~'), 12), sunset: { set: 3, after: 57, state: { weather: '~' }, ...G, film: { seconds: 54, fast: 6, slow: 0, crop } },
    moon: still(night('~', MOON), 5, 10), lapse: { state: day('~'), after: 90, ...G, film: { seconds: 80, fast: 10, slow: 0, crop } }, low: turn(day(' '), day('~'), 12, { quality: 0.4 }),
  },
  rain: {
    rain: still(day("'")), 'rain-night': still(night("'", MOON)), heavy: still(day('"')), 'heavy-night': still(night('"')), 'rain-gust': event(day('"'), 10, [[2, 'gust']]), 'rain-come': turn(day('~'), day("'"), 16),
    'rain-go': turn(day("'"), day('~'), 20), 'rain-panes': { ...still(day('"'), 8, 20, PANES), film: whole(8) }, 'rain-low': still(day('"'), 6, 14, { quality: 0.4 }),
  },
  snow: {
    snow: still(day('*'), 8), 'snow-night': still(night('*', MOON), 8), 'snow-gust': event(day('*'), 10, [[2, 'gust']]), 'snow-come': turn(day('~'), day('*'), 18), 'snow-go': turn(day('*'), day('~'), 18),
    'snow-panes': { ...still(day('*'), 8, 60, PANES), film: whole(8) }, 'snow-low': still(day('*'), 8, 14, { quality: 0.4 }),
  },
  fog: {
    fog: still(day('~', { fog: '-' }), 8), 'fog-night': still(night(' ', { ...MOON, fog: '-' }), 8), dense: still(day('~', { fog: '=' }), 8), 'dense-night': still(night(' ', { ...MOON, fog: '=' }), 8),
    'fog-come': turn(day('~'), day('~', { fog: '=' }), 20), 'fog-go': turn(day('~', { fog: '=' }), day('~'), 20), 'fog-rain': still(day("'", { fog: '-' }), 8), 'fog-low': still(day('~', { fog: '=' }), 8, 14, { quality: 0.4 }),
    'fog-lapse': { state: day('~', { fog: '-' }), after: 70, ...G, film: { seconds: 60, fast: 10, slow: 0, crop } },
  },
  thunder: { bolt: event(night('"'), 6, [[1, 'strike']]), 'bolt-day': event(day('"'), 6, [[1, 'strike']]), storm: event(night('"'), 16, [[1, 'strike'], [5, 'gust'], [8, 'strike'], [9.5, 'strike'], [13, 'strike']]) },
  lights: { shoot: event(night(' '), 8, [[1, 'shoot']]), fireball: event(night(' '), 10, [[1, 'fireball']]), aurora: event(night(' '), 30, [[1, 'aurora']], { world: { month: 0 } }) },
  scenery: {
    ...scene({ kind: 'city' }, 'town'), ...scene({ kind: 'heights' }, 'mountains'), ...scene({ kind: 'water' }, 'water'), ...scene({ name: 'Under the Water', environment: 'underwater' }, 'underwater'), ...scene({ kind: 'forest' }, 'forest'),
    ...scene({ kind: 'forest', shire: 1 }, 'lightwood'), ...scene({ kind: 'forest', mirk: 1, web: 1 }, 'mirkwood'), ...scene({ kind: 'open' }, 'field'),
  },
  life: {
    ...flies('birds', day(' '), 12), ...flies('geese', day(' '), 14), ...flies('crows', day(' '), 12), ...flies('gulls', day(' '), 14), ...flies('swallows', day(' '), 12), ...flies('eagle', day(' '), 18),
    ...flies('starlings', day(' '), 18), ...flies('bats', night(' ', MOON), 12), ...flies('moths', night(' ', MOON), 12), ...flies('owl', night(' ', MOON), 12), web: { ...event(day(' '), 12, [[1, 'web']], PANES), film: whole(12) },
  },
  body: { dark: event(day('~'), 14, [[1, 'darkness.start'], [9, 'darkness.end']]), hurt: { ...turn(day('~'), day('~', { position: 'incapacitated' }), 8, PANES), film: whole(8) }, dying: { ...turn(day('~'), day('~', { position: 'dying' }), 8, PANES), film: whole(8) } },
};
const ALL = Object.assign({}, ...Object.values(GROUPS));
const [first, ...rest] = process.argv.slice(2);
if (first === 'list') for (const [g, s] of Object.entries(GROUPS)) console.log(`${g}: ${Object.keys(s).join(' ')}`);
else if (first) {
  const names = [first, ...rest].flatMap((n) => (GROUPS[n] && !ALL[n] ? Object.keys(GROUPS[n]) : n.endsWith('/') ? Object.keys(GROUPS[n.slice(0, -1)]) : [n]));
  for (const n of names) ALL[n] ??= zoned(n) ?? undefined;
  const odd = names.filter((n) => !ALL[n]);
  if (odd.length) { console.error(`no such film: ${odd.join(' ')}`); process.exit(1); }
  console.log(JSON.stringify(Object.fromEntries(names.map((n) => [n, ALL[n]]))));
}
