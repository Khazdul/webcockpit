// Temporary: pictures taken one after another from the released app, with its own ANGLE and with the mended one, side by side.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const [app, mended, out, minutes = '15'] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
const seen = { released: { ok: 0, stuck: 0, ended: 0 }, mended: { ok: 0, stuck: 0, ended: 0 } };
const until = Date.now() + Number(minutes) * 60_000;
let n = 0;
async function one(kind) {
  const w = n++, d = path.join(out, `w${w}`); fs.mkdirSync(d);
  const pic = path.join(d, 'p.ppm');
  // (The moment differs, for it is a matter of what the sky's thread does just then.)
  fs.writeFileSync(path.join(d, 'steps'), `wait ${2500 + (w * 37) % 400}\nshot ${pic}\n`);
  const env = { ...process.env }; delete env.ANGLE_DIR;
  if (kind === 'mended') env.ANGLE_DIR = mended;
  const p = spawn(path.join(app, 'Contents/MacOS/mumecockpit'), ['--tcp', '127.0.0.1:9', '--dir', path.join(d, 'data'), '--size', '1200x760@1', '--play', path.join(d, 'steps')], { stdio: 'ignore', env });
  let ended = false; p.on('exit', () => (ended = true));
  const from = Date.now();
  while (!ended && Date.now() - from < 30_000) await sleep(50);
  const how = fs.existsSync(pic) ? 'ok' : ended ? 'ended' : 'stuck';
  seen[kind][how]++;
  if (how === 'stuck') {
    const f = path.join(out, `${kind}-${w}.txt`);
    spawnSync('sample', [String(p.pid), '1', '-mayDie', '-file', f]);
    // Each thread's name and what it does in ANGLE and below.
    if (fs.existsSync(f)) console.log(`--- ${kind} ${w}\n` + fs.readFileSync(f, 'utf8').split('\nTotal number in stack')[0].split('\n').filter((l) => /Thread_|libGLESv2|libEGL|Metal\)|psynch/.test(l)).map((l) => l.replace(/ {2,}/g, ' ').slice(0, 170)).join('\n'));
  }
  p.kill('SIGKILL'); fs.rmSync(d, { recursive: true, force: true });
}
await Promise.all(['released', 'mended', 'mended', 'mended'].map(async (kind, i) => { await sleep(i * 400); while (Date.now() < until) await one(kind); }));
console.log('RESULT', JSON.stringify(seen));
process.exit(seen.mended.stuck || seen.mended.ended || !seen.mended.ok ? 1 : 0);
