// A new version on Windows, from the press to its start page, and back when it does not get there:
//   node platforms/windows/tools/update.mjs <setup.exe> <a newer version's zip> <its number> [folder for pictures]
// Installs for this user (it must not be installed before), and takes it away again. One case after another: there is one place.
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readPpm, writePng } from '../../../tools/ppm-png.mjs';
import { letter, publicHex, row } from '../../../tools/release.mjs';

const root = path.resolve(import.meta.dirname, '../../..');
const [setup, zip, NEW, pictures = 'pictures'] = process.argv.slice(2);
const place = path.join(process.env.LOCALAPPDATA, 'Programs', 'MUME Cockpit');
const app = path.join(place, 'mumecockpit.exe');
if (fs.existsSync(place)) throw new Error(`${place} is there already: not touched`);
fs.mkdirSync(pictures, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'];
const number = () => execFileSync(app, ['--version'], { encoding: 'utf8' }).trim();
const { privateKey } = generateKeyPairSync('ed25519');
const good = fs.readFileSync(zip);

/** A zip of the same kind whose program is another. */
function like(program) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'like-'));
  fs.mkdirSync(path.join(t, `assets-${NEW}`));
  fs.writeFileSync(path.join(t, `assets-${NEW}`, 'a'), '');
  fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', program), path.join(t, 'mumecockpit.exe'));
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', 'x.zip', 'mumecockpit.exe', `assets-${NEW}`], { cwd: t });
  return fs.readFileSync(path.join(t, 'x.zip'));
}
const CASES = {
  'cut-off': { file: good, serve: (b) => b.subarray(0, 1000), in: 'old', log: ['not what we signed'] },
  'no-zip': { file: Buffer.from('nothing'), in: 'old', log: ['could not be put in place'] },
  // (`where` ends at once, and not well.)
  'ends-at-once': { file: like('where.exe'), in: 'old', failed: true, log: ['the one before is back'] },
  works: { file: good, in: 'new', log: [`${NEW} is in place`, `${NEW} has reached its start page`] },
};

async function run(name, OLD) {
  const c = CASES[name];
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'update-'));
  const at = (f) => path.join(t, f);
  fs.mkdirSync(at('data'));
  fs.writeFileSync(at('new'), c.file);
  const server = http.createServer((q, r) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (q.url === '/latest.json') return r.end(letter({ page: base, systems: { 'windows-x86_64': row(NEW, at('new'), `${base}/new`) } }, privateKey));
    r.end(c.serve ? c.serve(c.file) : c.file);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const game = spawn(process.execPath, [path.join(root, 'tools/fake-login.mjs'), port, 120], { stdio: 'ignore' });
  fs.writeFileSync(at('steps'), ['wait 9000', 'type d', `wait ${c.failed || c.in === 'new' ? 25_000 : 10_000}`, `shot ${at('p.ppm')}`, ''].join('\n'));
  spawn(app, ['--tcp', `127.0.0.1:${port}`, '--dir', at('data'), '--size', '1200x760@1', '--play', at('steps'), '--update', `http://127.0.0.1:${server.address().port}/latest.json`, '--update-key', publicHex(privateKey)], { stdio: 'ignore' });
  const until = Date.now() + 120_000;
  while (!fs.existsSync(at('p.ppm')) && Date.now() < until) await sleep(200);
  await sleep(1500);
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  const wrong = [];
  const want = (what, ok) => ok || wrong.push(what);
  const said = read(path.join(at('data'), 'log.txt'));
  want('no picture', fs.existsSync(at('p.ppm')));
  want(`${number()} is in place`, number() === (c.in === 'new' ? NEW : OLD));
  for (const l of c.log) want(`the log does not say "${l}"`, said.includes(l));
  const mark = read(path.join(at('data'), 'update.json'));
  want(`the mark is ${mark}`, c.failed ? JSON.parse(mark || '{}').state === 'told' : !mark);
  want('half a version is left', !fs.readdirSync(place).some((f) => /~$|\.zip$/.test(f)));
  if (c.in === 'new') want('the version before is not kept', fs.existsSync(path.join(place, 'mumecockpit.before.exe')) && fs.existsSync(path.join(place, `assets-${OLD}`)));
  if (fs.existsSync(at('p.ppm'))) fs.writeFileSync(path.join(pictures, `update-${name}.png`), writePng(readPpm(fs.readFileSync(at('p.ppm')))));
  console.log(wrong.length ? `FAIL update, ${name}: ${wrong.join('; ')}\n${said}\n${fs.readdirSync(place).join(' ')}` : `ok   update, ${name}`);
  game.kill();
  server.close();
  server.closeAllConnections();
  return !wrong.length;
}

execFileSync(path.resolve(setup), quiet);
const results = [];
const OLD = number();
for (const name of Object.keys(CASES)) results.push(await run(name, OLD));
execFileSync(path.join(place, 'unins000.exe'), quiet);
for (let i = 0; i < 40 && fs.existsSync(place); i++) await sleep(500);
const left = fs.existsSync(place) ? fs.readdirSync(place) : [];
console.log(left.length ? `FAIL left behind: ${left.join(' ')}` : 'ok   taken away, with what the updates left');
process.exit(results.every(Boolean) && !left.length ? 0 : 1);
