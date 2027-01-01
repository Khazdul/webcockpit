// Every program of the weather and the scenery, built on Direct3D 11 and drawn with once: each zone, each kind of place and layout in it, each weather and light.
//   node programs.mjs <folder> [--windows] [--all] [--only <text>] [--slow <ms>] [--limit <s>] [--beside <folder>] [--list]
// Without --windows it is tried here, in Chromium on Linux (edge.mjs --here). With it the machine must be started before (vm.mjs start) and be free: about 5 s a picture there.
// Said, and kept as report.txt and programs.json in the folder: what fails, what the compiler said, what takes over --slow (300 ms: compiling and linking; or its first
// drawing), what could not be drawn, and which programs in core/sky2 no picture asked for. It ends with 1 when a program fails, a picture does not come or a program was not tried.
// (Its first drawing says little: the browser does not wait for the card.)
// A zone's program is one for all its kinds, and no weather makes it anew: so each zone's pictures are drawn by day, and the weathers in one land. `--all`: every zone's picture
// in all five (day, night, dusk, rain, snow), five times as long. `--only`: the pictures with that in their name (nothing is said of programs not tried). `--list`: only their names.
// The pictures are in <folder>/pictures. `--beside`: another run's folder (Linux's): each picture is laid beside its own there, those that differ most are said, and are on beside.jpg.
// All of it, Linux first and Windows beside it: both.sh.
// Where the graphics process ends or stands still for --limit s (600), that is said, and it goes on with the next picture in a new page.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const args = process.argv.slice(2), has = (k) => args.includes(k), of = (k, or) => (has(k) ? args[args.indexOf(k) + 1] : or);
if (!args[0] || args[0].startsWith('--')) { console.error('node programs.mjs <folder> [--windows] [--all] [--only <text>] [--slow <ms>] [--limit <s>] [--beside <folder>] [--list]'); process.exit(1); }
const out = path.resolve(args[0]), slow = +of('--slow', 300), limit = of('--limit', '600'), only = of('--only', '');
const native = path.resolve(import.meta.dirname, '../../../..');
fs.mkdirSync(out, { recursive: true });

// ---- what there is to draw
const zones = await (async () => {
  const js = (await build({ stdin: { contents: "export { ZONE_PLACES } from './core/zone-try'; export { DRAWN } from './core/sky2/passes/land/zones';", resolveDir: native, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', target: 'es2024', write: false, logLevel: 'warning', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', 'import.meta.glob': 'Object' }, loader: { '.css': 'empty' } })).outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
})();
const shotsOf = (names) => {
  const r = spawnSync('node', [path.join(native, 'tools/weather/shots.mjs'), ...names], { encoding: 'utf8', maxBuffer: 1e8 });
  if (r.status) throw new Error(r.stderr);
  return Object.entries(JSON.parse(r.stdout)).map(([name, { film, ...o }]) => ({ name, ...o, scale: 1, ...(o.bare ? { size: [1280, 720] } : {}) }));
};
const words = zones.ZONE_PLACES.map((p) => p.words[0]), lights = has('--all') ? ['', '-night', '-dusk', '-rain', '-snow'] : [''];
const groups = spawnSync('node', [path.join(native, 'tools/weather/shots.mjs'), 'list'], { encoding: 'utf8' }).stdout.trim().split('\n').flatMap((l) => l.split(': ')[1].split(' ')).filter((n) => !/lapse|-low$|^low$/.test(n));
const cave = ['cave', 'building'].map((kind) => ({ name: `in-a-${kind}`, state: { weather: '~', clock: 'day', sunU: 0.4 }, place: { kind, flame: 1 }, after: 4, size: [1280, 720], scale: 1, bare: true, panes: 'none' }));
// (What lasts a moment is over when a film's last picture is drawn: so just before it.)
const bolts = [1, 2, 3, 4, 5, 6].map((seed) => ({ name: `bolt-now-${seed}`, state: { weather: '"', clock: 'night' }, after: 8, seed, events: [[0.1, 'strike']], size: [1280, 720], scale: 1, bare: true, panes: 'none' }));
const turned = { name: 'turned-off-now', film: { seconds: 1, slow: 1, crop: [0, 0, 320, 200] }, state: { weather: '~', clock: 'day', sunU: 0.4 }, after: 8, turns: [[0.4, ['weather']]], size: [1280, 720], scale: 1, bare: true, panes: 'none' };
const shots = [...shotsOf(words.flatMap((w) => lights.map((l) => w + l))).map((s) => ({ ...s, after: 2, goer: true })), ...shotsOf([...groups, `${words[0]}-snow`]), ...bolts, turned, ...cave].filter((s) => s.name.includes(only));
if (!shots.length) { console.error(`no picture has ${only} in its name`); process.exit(1); }
if (has('--list')) { console.log(shots.map((s) => s.name).join('\n')); process.exit(0); }

// ---- the programs that the source has, by name
const known = new Set(Object.values(zones.DRAWN).filter((z) => z.shapes?.length).map((z) => `land ${z.id}`));
for (const f of fs.readdirSync(path.join(native, 'core/sky2'), { recursive: true }).map(String)) {
  // (The heaps of cloud in cloudtiles.ts have one program between them, made for the fleece.)
  if (!f.endsWith('.ts') || f === 'check.ts') continue;
  for (const m of fs.readFileSync(path.join(native, 'core/sky2', f), 'utf8').matchAll(/(?:new Program|\blater|shapesProgram|yield\* make)\('([^']+)'(?!, FIELD, \d+, null, true, HEAPS\.(?!fleece))/g)) known.add(m[1] === 'horizon' ? 'land horizon' : m[1]);
}

// ---- drawn, a page at a time
if (has('--windows')) {
  const r = spawnSync('node', [path.join(import.meta.dirname, 'vm.mjs'), 'run', '-'], { input: 'exit 0', encoding: 'utf8', timeout: 60_000 });
  if (r.status) { console.error('The machine does not answer: vm.mjs start, and wait for it.', r.stdout, r.stderr); process.exit(1); }
}
const pictures = path.join(out, 'pictures');
fs.rmSync(pictures, { recursive: true, force: true });
fs.mkdirSync(pictures);
const t0 = Date.now(), programs = new Map(), came = new Set(), wrong = [];
for (let left = shots, page = 0; left.length; page++) {
  const dir = path.join(out, page ? `page-${page + 1}` : 'page'), list = path.join(out, 'shots.json');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.writeFileSync(list, JSON.stringify(left));
  let last = null, text = '';
  const code = await new Promise((ok) => {
    const p = spawn('node', [path.join(import.meta.dirname, 'edge.mjs'), 'sky', list, dir, '--limit', limit, ...(has('--windows') ? [] : ['--here'])], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', (b) => {
      text += b;
      for (let i; (i = text.indexOf('\n')) >= 0; text = text.slice(i + 1)) {
        const line = text.slice(0, i), m = /^(\S+): (?:(\d+) ms, errors (.*)|(FELL|HUNG|LOST)(.*))$/.exec(line);
        if (!m) { if (/^(page|error|start):/.test(line)) wrong.push(line); continue; }
        if (left.some((s) => s.name === m[1])) last = m[1];
        if (m[2] && m[3] === '[]') came.add(m[1]);
        else wrong.push(line);
        if (process.stdout.isTTY || came.size % 20 === 0) process.stdout.write(`${process.stdout.isTTY ? '\r' : ''}${came.size} of ${shots.length} pictures, ${wrong.length} wrong, ${Math.round((Date.now() - t0) / 1000)} s ${process.stdout.isTTY ? '' : '\n'}`);
      }
    });
    p.on('exit', ok);
  });
  const file = path.join(dir, 'programs.json');
  for (const p of fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []) { const was = programs.get(p.name); if (!was || p.compile + p.link > was.compile + was.link || (was.ok && !p.ok)) programs.set(p.name, p); }
  fs.rmSync(list, { force: true });
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.png')) fs.renameSync(path.join(dir, f), path.join(pictures, f));
  fs.rmSync(dir, { recursive: true, force: true });
  const stopped = wrong.findLast((l) => /: (HUNG|LOST)/.test(l))?.split(':')[0];
  // (Ended before it had drawn all: on from the picture after the one it stood at.)
  const at = Math.max(left.findIndex((s) => s.name === last), left.findIndex((s) => s.name === stopped));
  if (code !== 2 && at === left.length - 1) break;
  if (at < 0) { wrong.push(`the page does not start (edge.mjs ended with ${code})`); break; }
  left = left.slice(at + 1);
}

// ---- the pictures beside another run's: small, so that single drops and leaves do not count
const other = of('--beside', ''), odd = [];
if (other) {
  const ask = (n) => {
    const [a, b] = [path.join(path.resolve(other), 'pictures', `${n}.png`), path.join(pictures, `${n}.png`)];
    if (!fs.existsSync(a) || !fs.existsSync(b)) return;
    const small = (f) => ['(', f, '-alpha', 'off', '-resize', '160x', ')'];
    const r = spawnSync('magick', [...small(a), ...small(b), '-compose', 'difference', '-composite', '-colorspace', 'gray', '-format', '%[fx:mean*255] %[fx:maxima*255]', 'info:'], { encoding: 'utf8' });
    const [mean, most] = r.stdout.split(' ').map(Number);
    odd.push({ n, a, b, mean, most });
  };
  came.forEach(ask);
  odd.sort((a, b) => b.most + 8 * b.mean - a.most - 8 * a.mean);
  const worst = odd.slice(0, 16);
  if (worst.length) spawnSync('magick', ['montage', '-label', '%d/%t', ...worst.flatMap((o) => [o.a, o.b]), '-tile', '4x', '-geometry', '640x+4+4', path.join(out, 'beside.jpg')]);
}
const apart = odd.filter((o) => o.most > 12 || o.mean > 1.5);

// ---- said
const all = [...programs.values()].filter((p) => p.name !== 'show'), sum = (p) => p.compile + p.link;
const line = (p) => `  ${p.name.padEnd(28)} ${String(sum(p)).padStart(6)} ms, first drawing ${String(p.draw ?? '-').padStart(6)} ms   (${p.at})`;
// (What does not come through the compiling is never linked: known by the pictures' own word.)
const broken = new Map(wrong.flatMap((l) => [...l.matchAll(/sky2 ([^:]+): (.*?)(?="[,\]]|$)/g)].map((m) => [m[1], { name: m[1], at: l.split(':')[0], ok: false, compile: 0, link: 0, draw: null, said: m[2].replace(/\\n/g, '\n') }])));
const failed = [...all.filter((p) => !p.ok), ...[...broken.values()].filter((b) => !all.some((p) => p.name === b.name && !p.ok))], late = all.filter((p) => p.ok && (sum(p) > slow || (p.draw ?? 0) > slow)).sort((a, b) => sum(b) - sum(a)), spoke = all.filter((p) => p.ok && p.said);
const never = only ? [] : [...known].filter((n) => !programs.has(n) && !broken.has(n)), none = shots.filter((s) => !came.has(s.name)).map((s) => s.name);
const part = (title, rows) => [`${title}: ${rows.length || 'none'}`, ...rows];
const report = [
  `${has('--windows') ? 'Direct3D 11, the virtual machine' : 'Linux (a trial: says nothing of Direct3D)'}: ${all.length} programs, ${(all.reduce((n, p) => n + sum(p), 0) / 1000).toFixed(1)} s to build; ${came.size} of ${shots.length} pictures; ${Math.round((Date.now() - t0) / 1000)} s in all`,
  ...part('Fails', failed.map((p) => `${line(p)}\n    ${p.said.slice(0, 1500).replace(/\n/g, '\n    ')}`)),
  ...part('Wrong on the way', [...new Set(wrong)].map((l) => `  ${l.slice(0, 700)}`)),
  ...part('Pictures that did not come', none.map((n) => `  ${n}`)),
  ...part(`Over ${slow} ms`, late.map(line)),
  ...part('The compiler has something to say', spoke.map((p) => `${line(p)}\n    ${p.said.slice(0, 600).replace(/\n/g, '\n    ')}`)),
  ...(other ? part(`Pictures that differ from ${other} (steps of 256, at a small size: over all, where it is most)`, apart.map((o) => `  ${o.n.padEnd(28)} ${o.mean.toFixed(2)}  ${o.most.toFixed(0)}`)) : []),
  ...part('In the source, asked for by no picture', never.map((n) => `  ${n}`)),
  ...part('Built, and drawn with by no picture', all.filter((p) => p.ok && p.draw === null).map((p) => `  ${p.name}`)),
  ...part('All, the longest first', all.toSorted((a, b) => sum(b) - sum(a)).map(line)),
].join('\n');
fs.writeFileSync(path.join(out, 'report.txt'), `${report}\n`);
fs.writeFileSync(path.join(out, 'programs.json'), JSON.stringify(all, null, 1));
console.log(`\n${report.split('\nAll, the longest')[0]}\n${path.join(out, 'report.txt')}`);
process.exit(failed.length || wrong.length || none.length || never.length ? 1 : 0);
