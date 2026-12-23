// Temporary: why an app that plays steps on a Mac nobody sees now and then never gives its picture. The released app, no build.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const [app, out, minutes = '14'] = process.argv.slice(2);
const program = path.join(app, 'Contents/MacOS/mumecockpit');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEPS = ['wait 9000', 'type d', 'wait 12000'];
fs.mkdirSync(out, { recursive: true });
const seen = { asis: [], awake: [] };
let n = 0, sampled = 0;
async function one(kind) {
  const d = path.join(out, `w${n++}`); fs.mkdirSync(d);
  const pic = path.join(d, 'p.ppm');
  fs.writeFileSync(path.join(d, 'steps'), [...STEPS, `shot ${pic}`, ''].join('\n'));
  const log = fs.openSync(path.join(d, 'log'), 'w');
  const from = Date.now();
  // (An argument of the form -Name value is a default of this process alone.)
  const env = { ...process.env }; delete env.ANGLE_DIR;
  const p = spawn(program, ['--tcp', '127.0.0.1:9', '--dir', path.join(d, 'data'), '--size', '1200x760@1', '--play', path.join(d, 'steps')], { stdio: ['ignore', log, log], env });
  let ended = null; p.on('exit', (c, s) => (ended = `${c} ${s}`));
  while (!fs.existsSync(pic) && ended === null && Date.now() - from < 45_000) await sleep(100);
  let ms = Date.now() - from, how = 'ok';
  if (!fs.existsSync(pic)) {
    how = ended !== null ? `ended ${ended}` : 'LATE';
    if (ended === null && sampled++ < 5) {
      const f = path.join(d, 'sample.txt');
      spawnSync('sample', [String(p.pid), '2', '-mayDie', '-file', f]);
      console.log(`--- ${kind} w${n} late\n${spawnSync('ps', ['-o', 'pid,stat,pri,nice,time,etime', '-p', String(p.pid)], { encoding: 'utf8' }).stdout}`);
      if (fs.existsSync(f)) console.log(fs.readFileSync(f, 'utf8').split('\nTotal number in stack')[0].slice(0, 14000));
      if (sampled === 1) spawnSync('screencapture', ['-x', path.join(out, 'late.png')]);
      while (!fs.existsSync(pic) && Date.now() - from < 150_000) await sleep(200);
      ms = Date.now() - from; how = fs.existsSync(pic) ? 'LATE, came' : 'NEVER';
    }
    console.log(fs.readFileSync(path.join(d, 'log'), 'utf8').slice(0, 500));
  }
  seen[kind].push(`${how === 'ok' ? '' : how + ' '}${(ms / 1000).toFixed(1)}`);
  p.kill('SIGKILL');
}
const until = Date.now() + Number(minutes) * 60_000;
for (let r = 0; Date.now() < until; r++) {
  const kind = r % 2 ? 'awake' : 'asis';
  execFileSync('defaults', ['write', 'com.mumecockpit.desktop', 'NSAppSleepDisabled', '-bool', kind === 'awake' ? 'YES' : 'NO']);
  await Promise.all([0, 1, 2, 3].map(async (i) => { await sleep(i * 700); await one(kind); }));
}
for (const k in seen) console.log(k, seen[k].length, seen[k].join(' | '));
