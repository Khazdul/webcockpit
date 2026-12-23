// A new version of the Mac app, from the press to its start page, and the ways it goes wrong, with the packages themselves:
//   node tools/update.mjs <this version's .zip> <a newer one's .zip> <folder for pictures>
// (The newer: MUMECOCKPIT_VERSION=9.0.0 cargo build ...; both by package/build.sh.) A server of its own, a key of its own.
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readPpm, writePng } from '../../../tools/ppm-png.mjs';
import { letter, publicHex, row } from '../../../tools/release.mjs';

const root = path.resolve(import.meta.dirname, '../../..');
const [old, young, pictures] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { privateKey } = generateKeyPairSync('ed25519');
const other = generateKeyPairSync('ed25519').privateKey;
const program = (app) => path.join(app, 'Contents/MacOS/mumecockpit');
const version = (app) => execFileSync(program(app), ['--version'], { encoding: 'utf8' }).trim();
const unpack = (zip, to) => execFileSync('ditto', ['-x', '-k', zip, to]);

const all = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'update-'));
/** The newer one with something broken in it, packed again. */
function broken(name, how) {
  unpack(young, path.join(all, name));
  const app = path.join(all, name, 'MUME Cockpit.app');
  how(app);
  const zip = path.join(all, `${name}.zip`);
  execFileSync('ditto', ['-c', '-k', '--keepParent', app, zip]);
  return zip;
}
const CASES = {
  works: { file: young, in: 'new' },
  'signed-by-another': { file: young, key: other, in: 'old', nofetch: true, log: 'not signed by us' },
  'cut-off': { file: young, serve: (b) => b.subarray(0, 40_000), in: 'old', log: 'update: ' },
  'no-app-in-it': { file: broken('empty', (a) => fs.renameSync(program(a), `${program(a)}-gone`)), in: 'old', log: 'no app in what came' },
  'does-not-start': { file: broken('dead', (a) => fs.writeFileSync(program(a), '#!/nowhere/bash\n')), in: 'old', failed: true },
  'its-graphics-are-gone': { file: broken('blind', (a) => fs.rmSync(path.join(a, 'Contents/Frameworks/libEGL.dylib'))), in: 'old', failed: true },
};

async function run(name) {
  const c = CASES[name];
  const at = (...f) => path.join(all, `run-${name}`, ...f);
  fs.mkdirSync(at('apps'), { recursive: true });
  unpack(old, at('apps'));
  const app = at('apps', 'MUME Cockpit.app');
  const [before, after] = [version(app), '9.0.0'];
  let asked = 0;
  const server = http.createServer((q, r) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (q.url === '/latest.json') return r.end(letter({ page: base, systems: { 'macos-aarch64': row(after, c.file, `${base}/new`) } }, c.key ?? privateKey));
    asked++;
    const b = fs.readFileSync(c.file);
    r.end(c.serve ? c.serve(b) : b);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  fs.writeFileSync(at('steps'), ['wait 9000', 'type d', 'wait 12000', `shot ${at('p.ppm')}`, ''].join('\n'));
  const log = fs.openSync(at('log'), 'w');
  const env = { ...process.env };
  delete env.ANGLE_DIR;
  spawn(program(app), ['--tcp', '127.0.0.1:9', '--dir', at('data'), '--size', '1200x760@1', '--play', at('steps'), '--update', `http://127.0.0.1:${server.address().port}/latest.json`, '--update-key', publicHex(privateKey)], { stdio: ['ignore', log, log], env });
  const until = Date.now() + 100_000;
  while (!fs.existsSync(at('p.ppm')) && Date.now() < until) await sleep(100);
  await sleep(1000);
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  const said = read(at('data', 'log.txt'));
  const wrong = [];
  const want = (what, ok) => ok || wrong.push(what);
  want('no picture', fs.existsSync(at('p.ppm')));
  want('the wrong one is in place', version(app) === (c.in === 'new' ? after : before));
  want(`it was ${asked ? '' : 'not '}fetched`, c.nofetch ? asked === 0 : asked > 0);
  if (c.log) want(`the log does not say "${c.log}"`, said.includes(c.log));
  if (c.failed) want('nobody took it back', said.includes('the one before is back'));
  else want('a mark is left', !fs.existsSync(at('data', 'update.json')));
  const left = fs.readdirSync(at('apps')).filter((f) => /\.(new|half|aside)$/.test(f));
  want(`left behind: ${left}`, !left.length);
  if (c.in === 'new') {
    want('the version before is not kept', version(at('apps', '.MUME Cockpit.app.before')) === before);
    want('it has not reached its start page', said.includes('has reached its start page'));
    try { execFileSync('codesign', ['--verify', '--deep', '--strict', app]); } catch { want('its signature is broken', false); }
  }
  if (fs.existsSync(at('p.ppm'))) fs.writeFileSync(path.join(pictures, `update-${name}.png`), writePng(readPpm(fs.readFileSync(at('p.ppm')))));
  console.log(wrong.length ? `FAIL update ${name}: ${wrong.join('; ')}\n${said}${read(at('log'))}` : `ok   update ${name}`);
  server.close();
  server.closeAllConnections();
  try { execFileSync('pkill', ['-9', '-f', at('apps')]); } catch { /* (it had ended) */ }
  return !wrong.length;
}
const names = Object.keys(CASES);
const results = [];
// (Two at a time: a Mac of GitHub's has three cores.)
await Promise.all([0, 1].map(async () => {
  for (let n; (n = names.shift()); ) results.push(await run(n));
}));
fs.rmSync(all, { recursive: true, force: true });
process.exit(results.every(Boolean) ? 0 : 1);
