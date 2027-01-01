// The maps in 3D on this system, each in the built app beside a stand-in for MUME (lab-mume.ts): that every one
// comes, in fair weather and foul, and that no program of it is refused by the graphics card's compiler.
//   node tools/maps.mjs [run...]      land extreme board parchment again (all of them)
//     --app <file>   the app (app/target/release/mumecockpit)
//     --out <folder> the pictures, and what each app said
//     --via <script> starts the app, as in scenes.mjs
//     --limit <s>    so long a map may take to come (300)
//     --rest <s>     so long each weather is looked at (12)
// Nothing is compared: a software card and a real one draw differently. Exit code 1: a map did not come, the
// app went back to Flat, a program was refused, or the picture is empty; or there was no map to be seen at all in
// several pictures on end, once the first had come: while another is made the simple one stands there (styled.ts).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { readPpm, writePng } from './ppm-png.mjs';

const root = path.resolve(import.meta.dirname, '..');
const text = { type: 'string' };
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { app: text, out: text, via: text, limit: text, rest: text } });
const app = path.resolve(o.app ?? path.join(root, 'app/target/release', process.platform === 'win32' ? 'mumecockpit.exe' : 'mumecockpit'));
const out = path.resolve(o.out ?? fs.mkdtempSync(path.join(os.tmpdir(), 'maps-')));
const [limit, rest] = [Number(o.limit ?? 300) * 1000, Number(o.rest ?? 12) * 1000];
const SIZE = '1280x800';
/** Where the map is in a window of that size, as shares. */
const MAP = [0.63, 0.41, 0.98, 0.72];
/** What is said to the stand-in once the map is there: some programs are built only then (land/dusk/index.ts). */
const FOUL = [['rain', 'sky "'], ['snow', 'sky * ='], ['night', 'sky none', 'time 23'], ['cave', 'goto terrain cavern']];
const RUNS = {
  land: { style: 'land', then: FOUL },
  extreme: { style: 'land', quality: 'extreme', then: FOUL.slice(0, 1) },
  board: { style: 'board', then: FOUL },
  parchment: { style: 'parchment', then: FOUL },
  // (In the first one's folder: its programs and its land come from the disk.)
  again: { style: 'land', folder: 'land', then: [] },
};
const names = positionals.length ? positionals : Object.keys(RUNS);
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'maps-of-'));
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((done) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => done(port));
  });
});
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

/** The look whose making the next start would take for what ended this one (app/src/running.rs). */
function mark(dir) {
  const f = path.join(dir, 'cache/making');
  const b = fs.existsSync(f) ? fs.readFileSync(f) : Buffer.alloc(4);
  return b.subarray(4, 4 + b.readUInt32LE(0)).toString();
}

/** Of the map's part of a picture: how many colours (of 4096), and the share of the commonest. */
function look({ w, h, px }) {
  const seen = new Map();
  let n = 0;
  for (let y = Math.round(MAP[1] * h); y < MAP[3] * h; y++) {
    for (let x = Math.round(MAP[0] * w); x < MAP[2] * w; x++, n++) {
      const i = (y * w + x) * 3;
      const c = (px[i] >> 4 << 8) | (px[i + 1] >> 4 << 4) | (px[i + 2] >> 4);
      seen.set(c, (seen.get(c) ?? 0) + 1);
    }
  }
  return { colours: seen.size, most: Math.max(...seen.values()) / n };
}
/** (Measured: 228 colours and more; a plain ground, or a pane without a map, has a few.) */
const isEmpty = ({ colours, most }) => colours < 40 || most > 0.9;
/** So many pictures on end without a map are one that is gone: they are two seconds and more apart. */
const GONE = 3;

async function run(name) {
  const { style, quality = 'auto', folder = name, then } = RUNS[name];
  const own = path.join(t, `${name}-files`);
  const dir = path.join(t, folder);
  for (const d of [own, dir]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(dir, 'lab.json'), JSON.stringify({ map: { style, quality } }));
  const [log, steps] = [path.join(own, 'log'), path.join(own, 'steps')];
  const port = await freePort();
  // A picture every other second, for as long as it may last; the newest is taken when one is wanted.
  const all = Math.ceil((limit + (then.length + 2) * (rest + 60_000)) / 2000);
  const snaps = Array.from({ length: all }, (_, i) => `wait 2000\nsnap ${path.join(own, `${i}.ppm`)}`);
  fs.writeFileSync(steps, ['until By what name', 'type Gittan', 'key Enter', 'until pass phrase', 'type pw', 'key Enter', ...snaps, ''].join('\n'));
  const game = spawn(process.execPath, [path.join(root, 'tools/lab-mume.ts'), port, '0'], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, SAID: '1' } });
  let ready = false;
  game.stdout.on('data', (d) => (ready ||= String(d).includes('rooms')));
  for (let i = 0; !ready && i < 600; i++) await sleep(100);
  const args = ['--enter', '--tcp', `127.0.0.1:${port}`, '--dir', dir, '--size', `${SIZE}@1`, '--play', steps];
  const logged = fs.openSync(log, 'w');
  const it = o.via
    ? spawn(path.resolve(o.via), [SIZE, log, app, ...args], { stdio: 'inherit' })
    : spawn(app, args, { stdio: ['ignore', logged, logged] });
  let ended = null;
  it.on('error', (e) => (ended = e.message));
  it.on('exit', (code, signal) => (ended ??= `the app ended with ${code ?? signal}`));
  const begun = Date.now();
  const still = () => {
    if (ended && !o.via) throw new Error(ended);
    const refused = /^.*3D map, .*$/m.exec(read(log));
    if (refused) throw new Error(`a program was refused: ${refused[0].slice(0, 300)}`);
    let now = style;
    try {
      now = JSON.parse(read(path.join(dir, 'lab.json'))).map.style;
    } catch {
      // (It is being written.)
    }
    if (now !== style) throw new Error(`the app went back to ${now}`);
  };
  const taken = () => fs.readdirSync(own).filter((f) => f.endsWith('.ppm')).map((f) => parseInt(f)).sort((a, b) => a - b);
  const load = (n) => readPpm(fs.readFileSync(path.join(own, `${n}.ppm`)));
  let [looked, gone] = [-1, 0];
  /** Every picture since the map came is looked at: none, for long, is without one. */
  const watch = (what) => {
    // (The last may still be under way.)
    for (const n of taken().slice(0, -1).filter((n) => n > looked)) {
      looked = n;
      const p = load(n);
      gone = isEmpty(look(p)) ? gone + 1 : 0;
      if (gone < GONE) continue;
      fs.writeFileSync(path.join(out, `map-${name}-${what}.png`), writePng(p));
      throw new Error(`${what}: no map was to be seen in ${gone} pictures on end`);
    }
  };
  const count = (r) => read(log).match(r)?.length ?? 0;
  /** Another map is being made for where the character is. */
  const making = () => count(/map: the simple one, while/g) > count(/map: the simple one stood/g);
  /** So long, and then until the map that is wanted is there. */
  const wait = async (what, ms) => {
    const begun = Date.now();
    while (Date.now() - begun < ms || making()) {
      still();
      watch(what);
      if (Date.now() - begun > ms + limit) throw new Error(`${what}: its map did not come in ${limit / 1000} s`);
      await sleep(200);
    }
  };
  /** The next picture that is begun from now on. */
  const picture = async (what) => {
    const had = taken().at(-1) ?? -1;
    for (const end = Date.now() + 60_000; Date.now() < end; await sleep(200)) {
      still();
      const all = taken();
      // (One that has a later one after it is whole; the first after `had` may have been under way.)
      const n = all.filter((n) => n > had + 1)[0];
      if (n === undefined || all.at(-1) === n) continue;
      watch(what);
      const p = load(n);
      for (const old of all) if (old < n) fs.rmSync(path.join(own, `${old}.ppm`), { force: true });
      fs.writeFileSync(path.join(out, `map-${name}-${what}.png`), writePng(p));
      const { colours, most } = look(p);
      if (isEmpty({ colours, most })) throw new Error(`${what}: the picture is empty (${colours} colours, ${Math.round(most * 100)} % of one)`);
      return `${what} ${colours}/${Math.round(most * 100)}%`;
    }
    throw new Error(`${what}: no picture came`);
  };
  try {
    const made = new RegExp(`map: ${style} was made in (\\d+) ms`);
    while (!made.test(read(log))) {
      if (Date.now() - begun > limit) throw new Error(`it did not come in ${limit / 1000} s`);
      still();
      await sleep(200);
    }
    const came = ((Date.now() - begun) / 1000).toFixed(0);
    looked = taken().at(-1) ?? -1;
    await wait('fair', rest / 2);
    const seen = [await picture('fair')];
    for (const [what, ...said] of then) {
      for (const l of said) game.stdin.write(`${l}\n`);
      await wait(what, rest);
      seen.push(await picture(what));
    }
    console.log(`ok   ${name}: there after ${came} s, made in ${(made.exec(read(log))[1] / 1000).toFixed(1)} s; colours, and the commonest: ${seen.join(', ')}`);
    return true;
  } catch (e) {
    console.log(`FAIL ${name}: ${e.message}`);
    return false;
  } finally {
    game.kill();
    // (Hard, as when the power goes: a map that has stood must be there at the next start, `again`.)
    if (o.via) {
      // (The script is not the app, whose steps are its alone.)
      spawnSync('pkill', ['-KILL', '-f', '--', steps]);
    } else it.kill('SIGKILL');
    fs.closeSync(logged);
    await sleep(1000);
    fs.writeFileSync(path.join(out, `map-${name}.log`), `${read(log)}\n---- log.txt\n${read(path.join(dir, 'log.txt'))}\n---- lab.json\n${read(path.join(dir, 'lab.json'))}\n---- being made when it was ended: ${mark(dir) || 'nothing'}\n`);
    fs.rmSync(own, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

let bad = 0;
for (const name of names) if (!(await run(name))) bad++;
fs.rmSync(t, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`pictures in ${out}`);
process.exit(bad ? 1 : 0);
