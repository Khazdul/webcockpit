// The scenes of ../reference on this system, beside their pictures:
//   node tools/scenes.mjs [scene...]
//     --app <file>     the app (app/target/release/mumecockpit)
//     --out <folder>   each picture, and where it differs (white), as PNG
//     --against <folder>  other pictures than ../reference's
//     --update         the pictures of this run become the reference's (Linux only)
//     --via <script>   starts the app: <script> <WxH> <log> <app> <arguments...>
//     --slow <n>       every wait n times as long, for a machine without a graphics card
//     --jobs <n>       so many at a time (3)
//     --title <n>      a title bar of so many pixels is taken from the window's height (GNOME): asked for on top
//     --at <n>         n times the size and the scale; not for ../reference
// A scene is a `--play` file (app/src/play.rs) whose first rows say how it is run:
//   # size WxH@scale    # args ...    # sky ?sky…    # leave x y w h (shares of the picture that are not compared)
//   # limit n           the share of pixels, in thousandths, that may differ by more than NEAR
// Exit code 1: one differs or did not come.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';
import v8 from 'node:v8';
import { DAY_S, MONTH_S, YEAR_S } from '../../src/gmcp/clock.ts';
import { readPng, readPpm, writePng } from './ppm-png.mjs';

/** A channel this far off, of 255, is the same to the eye. */
const NEAR = 12;
/** Measured 2026-12-23, a real card beside software: under 0.01 in every scene. */
const LIMIT = 0.2;

const root = path.resolve(import.meta.dirname, '..');
const text = { type: 'string' };
const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: { app: text, out: text, against: text, update: { type: 'boolean' }, via: text, slow: text, title: text, jobs: text, at: text },
});
const app = path.resolve(o.app ?? path.join(root, 'app/target/release', process.platform === 'win32' ? 'mumecockpit.exe' : 'mumecockpit'));
const reference = path.join(root, 'reference');
const against = path.resolve(o.against ?? reference);
const [slow, jobs, at] = [Number(o.slow ?? 1), Number(o.jobs ?? 3), Number(o.at ?? 1)];
if (o.update && (at !== 1 || process.platform !== 'linux')) throw new Error('the reference is Linux\'s, at its own size');
const out = path.resolve(o.out ?? fs.mkdtempSync(path.join(os.tmpdir(), 'scenes-')));
fs.mkdirSync(out, { recursive: true });

const all = fs.readdirSync(path.join(reference, 'scenes')).filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4)).sort();
const names = positionals.length ? positionals : all;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((done) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => done(port));
  });
});

function read(name) {
  const lines = fs.readFileSync(path.join(reference, 'scenes', `${name}.txt`), 'utf8').split(/\r?\n/);
  const say = (what) => lines.filter((l) => l.startsWith(`# ${what} `)).map((l) => l.slice(what.length + 3));
  const [, w, h, scale] = /^(\d+)x(\d+)@([\d.]+)$/.exec(say('size')[0]);
  return {
    size: `${w * at}x${h * at}`,
    scale: scale * at,
    args: say('args').flatMap((l) => l.split(' ')),
    sky: say('sky')[0],
    leave: say('leave').map((l) => l.split(' ').map(Number)),
    limit: Number(say('limit')[0] ?? LIMIT),
    steps: lines.filter((l) => l && !l.startsWith('#')).map((l) => l.replace(/^wait (\d+)$/, (_, ms) => `wait ${Math.round(ms * slow)}`)),
  };
}

/**
 * MUME's year is six of our days long: the app is given
 * a clock by which it is the summer the pictures were made in. It says `unset`, as a new player's.
 */
function summer(dir) {
  const now = Math.floor(Date.now() / 1000);
  const clock = { epoch: now - (3038 * YEAR_S + 7 * MONTH_S + 14 * DAY_S), precision: 'unset', lastSync: now, reason: null };
  const db = new DatabaseSync(path.join(dir, 'data.sqlite')); // (as app/src/store.rs makes it, and core/idb.ts fills it)
  db.exec('CREATE TABLE records (db TEXT, store TEXT, key TEXT, v BLOB NOT NULL, PRIMARY KEY (db, store, key))');
  db.prepare("INSERT INTO records VALUES ('', 'local', 'wc.clock', ?)").run(v8.serialize(['wc.clock', JSON.stringify(clock)]));
  db.close();
}

async function picture(name, scene) {
  // (Somebody measures: a script that starts the app waits for them, so no clock runs before that. No such mark on other systems.)
  if (o.via && fs.existsSync('/tmp/webcockpit-lab-measuring')) await new Promise((ok) => spawn(path.join(root, 'tools/measure.sh'), ['wait']).on('exit', ok).on('error', ok));
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-'));
  const [dir, shot, steps, log] = ['app', 'p.ppm', 'steps', 'log'].map((f) => path.join(t, f));
  fs.mkdirSync(dir);
  summer(dir);
  fs.writeFileSync(path.join(dir, 'lab.json'), '{"map":{"style":"flat"}}\n'); // (what the pictures were made with, and the same on every card)
  // (Nothing of the weather is to be in them: what the map and the panes look like is compared. The sky itself is held off by a word in the scene.)
  fs.writeFileSync(path.join(dir, 'taken.json'), '{"weather woken":["device"]}\n'); // core/weather-rest.ts
  fs.writeFileSync(path.join(dir, 'weather.json'), '{"device":{"body":false,"balloons":false}}\n'); // core/weather-own.ts
  fs.writeFileSync(path.join(dir, 'weather-more.json'), '{"device":{"scenery":false,"life":false}}\n'); // core/weather-more.ts
  if (scene.sky) fs.writeFileSync(path.join(dir, 'check-sky.txt'), scene.sky);
  fs.writeFileSync(steps, [...scene.steps, `shot ${shot}`, ''].join('\n'));
  const port = await freePort();
  const waits = scene.steps.reduce((n, l) => n + (Number(/^wait (\d+)$/.exec(l)?.[1]) || 30), 0);
  const most = waits + 20_000 * slow;
  const game = spawn(process.execPath, [path.join(root, 'tools/fake-login.mjs'), port, Math.ceil(most / 1000)], { stdio: 'ignore' });
  await sleep(400);
  const args = ['--tcp', `127.0.0.1:${port}`, '--dir', dir, '--size', `${scene.size.replace(/\d+$/, (h) => Number(h) + Number(o.title ?? 0))}@${scene.scale}`, '--play', steps, ...scene.args];
  const logged = fs.openSync(log, 'w');
  const own = o.via
    ? spawn(path.resolve(o.via), [scene.size, log, app, ...args], { stdio: 'inherit' })
    : spawn(app, args, { stdio: ['ignore', logged, logged] });
  let ended = null;
  own.on('error', (e) => (ended = e.message));
  own.on('exit', (code) => (ended ??= `ended with ${code}`));
  const until = Date.now() + most;
  try {
    for (;;) {
      await sleep(100);
      if (fs.existsSync(shot)) {
        try {
          return readPpm(fs.readFileSync(shot));
        } catch (e) {
          if (ended && !o.via) throw e; // (else it is still being written)
        }
      } else if (ended && !o.via) throw new Error(ended);
      if (Date.now() > until) throw new Error('no picture came in time');
    }
  } catch (e) {
    throw new Error(`${e.message}\n${fs.readFileSync(log, 'utf8').trimEnd()}`.trimEnd());
  } finally {
    game.kill();
    if (!o.via) own.kill();
    fs.closeSync(logged);
    await sleep(300);
    fs.rmSync(t, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** The share that differs, in thousandths, the most a channel does, and a picture of where. */
function compare(a, b, leave) {
  if (a.w !== b.w || a.h !== b.h) throw new Error(`${a.w}x${a.h}, not ${b.w}x${b.h}: the window did not get its size`);
  const left = leave.map(([x, y, w, h]) => [x * a.w, y * a.h, (x + w) * a.w, (y + h) * a.h]);
  const where = Buffer.alloc(a.px.length);
  let [far, any, most] = [0, 0, 0];
  for (let y = 0, i = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++, i += 3) {
      if (left.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) {
        where[i + 2] = 60;
        continue;
      }
      const d = Math.max(Math.abs(a.px[i] - b.px[i]), Math.abs(a.px[i + 1] - b.px[i + 1]), Math.abs(a.px[i + 2] - b.px[i + 2]));
      if (!d) continue;
      any++;
      most = Math.max(most, d);
      if (d > NEAR) far++;
      where.fill(d > NEAR ? 255 : 40 + d * 6, i, i + 3);
    }
  }
  const n = a.w * a.h / 1000;
  return { far: far / n, any: any / n, most, where: { w: a.w, h: a.h, px: where } };
}

let bad = 0;
async function run(name) {
  try {
    const scene = read(name);
    const now = await picture(name, scene);
    fs.writeFileSync(path.join(out, `${name}.png`), writePng(now));
    if (o.update) {
      fs.writeFileSync(path.join(reference, `${name}.png`), writePng(now));
      return console.log(`new  ${name}`);
    }
    const file = path.join(against, `${name}.png`);
    if (!fs.existsSync(file)) return console.log(`none ${name}: no picture to compare with`);
    const d = compare(now, readPng(fs.readFileSync(file)), scene.leave);
    const ok = d.far <= scene.limit;
    if (!ok) bad++;
    if (d.any) fs.writeFileSync(path.join(out, `${name}-where.png`), writePng(d.where));
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${d.far.toFixed(2)} of 1000 pixels differ (limit ${scene.limit}), ${d.any.toFixed(2)} at all, by ${d.most} at most`);
  } catch (e) {
    bad++;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}
const queue = [...names];
await Promise.all(Array.from({ length: jobs }, async () => {
  for (let n; (n = queue.shift()); ) await run(n);
}));
console.log(`pictures in ${out}`);
process.exit(bad ? 1 : 0);
