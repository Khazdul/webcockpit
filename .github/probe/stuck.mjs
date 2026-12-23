// Temporary: pictures taken one after another from the released app and from one with the cure, side by side.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const [released, cured, out, minutes = '12'] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
const seen = { released: { ok: 0, stuck: 0, ended: 0 }, cured: { ok: 0, stuck: 0, ended: 0 } };
const until = Date.now() + Number(minutes) * 60_000;
let n = 0;
async function one(kind) {
  const d = path.join(out, `w${n++}`); fs.mkdirSync(d);
  const pic = path.join(d, 'p.ppm');
  // (The moment differs, for it is a matter of what the sky's thread does just then.)
  fs.writeFileSync(path.join(d, 'steps'), `wait ${2500 + (n * 37) % 400}\nshot ${pic}\n`);
  const env = { ...process.env }; delete env.ANGLE_DIR;
  const p = spawn(path.join(kind === 'cured' ? cured : released, 'Contents/MacOS/mumecockpit'), ['--tcp', '127.0.0.1:9', '--dir', path.join(d, 'data'), '--size', '1200x760@1', '--play', path.join(d, 'steps')], { stdio: 'ignore', env });
  let ended = false; p.on('exit', () => (ended = true));
  const from = Date.now();
  while (!ended && Date.now() - from < 30_000) await sleep(50);
  seen[kind][fs.existsSync(pic) ? 'ok' : ended ? 'ended' : 'stuck']++;
  p.kill('SIGKILL'); fs.rmSync(d, { recursive: true, force: true });
}
await Promise.all(['released', 'cured', 'released', 'cured'].map(async (kind, i) => { await sleep(i * 400); while (Date.now() < until) await one(kind); }));
console.log('RESULT', JSON.stringify(seen));
process.exit(seen.cured.stuck || seen.cured.ended ? 1 : 0);
