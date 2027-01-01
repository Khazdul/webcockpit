// The yardstick of the playable landscape: fixed scenes, the same ones every round. `node scenes.mjs shots <worktree> <flat|land> <fine> [name|group...]`: shots for look.mjs;
// `node scenes.mjs names [name|group...]`: which those are. A group (1 .. 6) is drawn within a minute.
import fs from 'node:fs';
import path from 'node:path';

// What the new look asks for until it is the only one (page.ts `Shot`): put `{}` here then. Older worktrees do not know these and leave them.
const NEW = {};

const NIGHT = { sun: -1, day: 0, moon: 0 }, MOON = { sun: -1, day: 0, moon: 1, moonU: 0.4 }, SNOW = { snowLies: 1 };
const own = '@388,-171', wood = '@564,-79', glad = '@480,-79', bree = '@237,-97';
/** name, group, place, px a room, what else; the most telling first. */
const SCENES = [
  ['own', 1, own, 88],
  ['own-top', 1, own, 88, { top: true }],
  ['own-night', 1, own, 88, { sky: NIGHT }],
  ['own-snow', 1, own, 88, { sky: SNOW }],
  ['wood', 1, wood, 88],
  ['wood-45', 1, wood, 45],
  ['wood-20', 2, wood, 20],
  ['wood-night', 2, wood, 88, { sky: MOON }],
  ['river', 2, glad, 60],
  ['river-night', 2, glad, 60, { sky: MOON }],
  ['marsh', 2, '@256,-177', 88],
  ['hills', 3, '@210,-108', 60],
  ['field', 3, '@330,-251', 60],
  ['road-45', 3, '@220,-72', 45],
  ['trail', 3, '@375,-150', 88],
  ['coast', 3, '@34,-109', 60],
  ['cave', 4, '@450,-88', 60],
  ['cave-outside', 4, '@438,-65', 60],
  ['bree', 4, bree, 88, { places: true }],
  ['bree-top', 4, bree, 88, { places: true, top: true }],
  ['bree-night', 4, bree, 88, { places: true, sky: NIGHT }],
  ['bree-snow', 5, bree, 88, { places: true, sky: SNOW }],
  ['bakery', 5, '#26964', 88, { places: true }],
  ['village', 5, '@156,-68', 60],
  ['rivendell', 5, '@389,-14', 88, { places: true }],
  ['moria', 5, '#18036', 88, { places: true }],
  ['falling-snow', 6, '@396,-72', 60, { sky: { weather: '*' } }],
  ['rain', 6, '@190,-76', 88, { sky: { weather: "'" } }],
  ['fog', 6, '@212,-72', 60, { sky: { fog: '=' } }],
  ['far-20', 6, '@268,-172', 20],
];

const [what, ...rest] = process.argv.slice(2);
const pick = (l) => {
  for (const n of l) if (!SCENES.some((s) => s[0] === n || `${s[1]}` === n)) throw new Error(`no scene ${n}`);
  return l.length ? SCENES.filter((s) => l.includes(s[0]) || l.includes(`${s[1]}`)) : SCENES;
};
if (what === 'names') console.log(pick(rest).map((s) => s[0]).join('\n'));
else {
  const [tree, style, fine, ...l] = rest;
  // (Up to 0.5.3 there was no view from straight above but by hand.)
  const face = fs.readFileSync(path.join(tree, 'native/tools/map3d/page.ts'), 'utf8').includes('cam.face(');
  console.log(JSON.stringify(pick(l).map(([name, , at, px, more = {}]) => {
    const { top, ...o } = more;
    return { name, style, at, px, w: 1300, h: 810, dpr: 1.5, you: true, fine: Number(fine), ...NEW, ...o, ...(top ? (face ? { top } : { tilt: 0.7 }) : {}) };
  })));
}
