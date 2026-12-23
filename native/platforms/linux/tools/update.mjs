// A new version, from the press to its start page, and all the ways it can go wrong:
//   node platforms/linux/tools/update.mjs <this version's program> <a newer one's> [case...]
// (The newer: MUMECOCKPIT_VERSION=9.0.0 cargo build ....) On hidden workspace 8, against a server of its own with
// a key of its own. The AppImage is a script that says it is one: what is in place is known by its number.
// With two real AppImages these are what is updated, and only the cases that need no script are run.
// OUT=<folder>: the pictures. VIA=none: started here, not on workspace 8 (tools/x11.sh).
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { letter, publicHex, row } from '../../../tools/release.mjs';

const root = path.resolve(import.meta.dirname, '../../..');
const [old, young, ...only] = process.argv.slice(2);
const NEW = execFileSync(young, ['--version'], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { privateKey } = generateKeyPairSync('ed25519');
const other = generateKeyPairSync('ed25519').privateKey;
const pictures = process.env.OUT ?? fs.mkdtempSync(path.join(os.tmpdir(), 'update-pictures-'));

const real = old.endsWith('.AppImage');
const like = (n, program, before = '') => `#!/bin/bash\n# number ${n}\nexport APPIMAGE=$(realpath "$0") APPDIR=${path.dirname(fs.realpathSync(program))}\n${before}\nexec ${program} "$@"\n`;
const PRESS = real ? ['wait 9000', 'type d', 'wait 9000'] : ['wait 5000', 'type d', 'wait 3000'];
const good = real ? fs.readFileSync(young) : like('new', young);
/** `file`: what the server gives as the new version. `ends`: what is in place at last, */
const CASES = {
  works: { file: good, in: 'new', log: [`${NEW} is in place`, `${NEW} has reached its start page`] },
  'in-a-game': { file: good, steps: ['wait 1500', 'key Enter', 'wait 3500'], in: 'old', nofetch: true },
  // Pressed in the bar: fetched after Exit, and not before (`after`, ms from the start).
  'pressed-in-a-game': { file: good, steps: ['wait 1500', 'key Enter', 'wait 3500', 'click 0.79 0.985', 'wait 3000', 'click 0.993 0.985', 'wait 700', 'type y', 'wait 3000'], after: 8000, in: 'new', log: [`${NEW} has reached its start page`] },
  'signed-by-another': { file: good, key: other, in: 'old', nofetch: true, log: ['not signed by us'] },
  'another-file': { file: good, serve: (b) => Buffer.from(String(b).replace('number new', 'number bad')), in: 'old', log: ['not what we signed'] },
  'cut-off': { file: good, serve: (b) => b.subarray(0, 40), in: 'old', log: ['update: '] },
  gone: { file: good, serve: () => null, in: 'old', log: ['404'] },
  older: { file: good, version: '0.0.9', in: 'old', nofetch: true },
  'does-not-start': { file: '#!/nowhere/bash\n# number new\n', in: 'old', failed: true },
  'ends-at-once': { file: like('new', young, 'exit 3'), in: 'old', failed: true },
  // (And it has done things to the data that the old one cannot read.)
  'dies-before-its-page': { file: like('new', young, `${young} "$@" & sleep 0.12; kill -9 $!; wait; echo ruined > @DATA@/data.sqlite; exit 9`), in: 'old', failed: true },
  // The one that watches is gone too (the power): the next start finds it.
  'hangs-and-all-is-killed': { file: like('new', young, `[ -e "$0.once" ] || { touch "$0.once"; ${young} "$@" & sleep 0.12; kill -9 $!; kill -9 $PPID; sleep 0.3; exec "$0" "$@"; }`), in: 'old', failed: true },
  'where-nothing-may-be-written': { file: good, closed: true, in: 'old', nofetch: true },
};

async function run(name) {
  const c = CASES[name];
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'update-'));
  const at = (...f) => path.join(t, ...f);
  fs.mkdirSync(at('apps'));
  fs.mkdirSync(at('data'));
  const app = at('apps', 'Test.AppImage');
  if (real) fs.copyFileSync(old, app);
  else fs.writeFileSync(app, like('old', old), { mode: 0o755 });
  fs.writeFileSync(at('new'), typeof c.file === 'string' ? c.file.replace('@DATA@', at('data')) : c.file);
  if (c.closed) fs.chmodSync(at('apps'), 0o555);
  let [asked, from, first] = [0, Date.now(), 0];
  const server = http.createServer((q, r) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (q.url === '/latest.json') return r.end(letter({ page: base, systems: { 'linux-x86_64': row(c.version ?? NEW, at('new'), `${base}/new`) } }, c.key ?? privateKey));
    asked++;
    first ||= Date.now() - from;
    const b = fs.readFileSync(at('new'));
    const got = c.serve ? c.serve(b) : b;
    if (!got) return r.writeHead(404).end();
    r.end(got);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const game = spawn(process.execPath, [path.join(root, 'tools/fake-login.mjs'), port, 90], { stdio: 'ignore' });
  fs.writeFileSync(at('steps'), [...(c.steps ?? PRESS), `shot ${at('p.ppm')}`, ''].join('\n'));
  const args = ['--tcp', `127.0.0.1:${port}`, '--dir', at('data'), '--size', '1200x760@1', '--play', at('steps'),
    '--update', `http://127.0.0.1:${server.address().port}/latest.json`, '--update-key', publicHex(privateKey)];
  if (process.env.VIA === 'none') spawn(app, args, { stdio: ['ignore', fs.openSync(at('log'), 'w'), 'inherit'] });
  else execFileSync(path.join(root, 'platforms/linux/tools/hidden.sh'), ['1200x760', at('log'), app, ...args]);
  const until = Date.now() + (real ? 90_000 : 50_000);
  while (!fs.existsSync(at('p.ppm')) && Date.now() < until) await sleep(100);
  await sleep(500);
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  const wrong = [];
  const want = (what, ok) => ok || wrong.push(what);
  const said = read(at('data', 'log.txt'));
  want('no picture', fs.existsSync(at('p.ppm')));
  const is = (f, n) => fs.existsSync(f) && (real ? fs.readFileSync(f).equals(fs.readFileSync(n === 'new' ? young : old)) : read(f).includes(`# number ${n}\n`));
  want('the wrong one is in place', is(app, c.in));
  want(`it was ${asked ? '' : 'not '}fetched`, c.nofetch ? asked === 0 : asked > 0);
  if (c.after) want(`fetched after ${first} ms`, first > c.after);
  for (const l of c.log ?? []) want(`the log does not say "${l}"`, said.includes(l));
  if (c.failed) want('nobody took it back', said.includes('the one before is back') && JSON.parse(read(at('data', 'update.json')) || '{}').state === 'told');
  else want(`a mark is left: ${read(at('data', 'update.json'))}`, !fs.existsSync(at('data', 'update.json')));
  want('the copy of the data is left', !fs.existsSync(at('data', 'data-before-update.sqlite')));
  want('half a file is left', !fs.readdirSync(at('apps')).some((f) => /\.(new|half)$/.test(f)));
  if (c.in === 'new') want('the version before is not kept', is(at('apps', '.Test.AppImage.before'), 'old'));
  if (fs.existsSync(at('p.ppm'))) execFileSync('magick', [at('p.ppm'), path.join(pictures, `${name}.png`)]);
  console.log(wrong.length ? `FAIL ${name}: ${wrong.join('; ')}\n${said}${read(at('log'))}` : `ok   ${name}`);
  game.kill();
  server.close();
  server.closeAllConnections();
  if (c.closed) fs.chmodSync(at('apps'), 0o755);
  fs.rmSync(t, { recursive: true, force: true });
  return !wrong.length;
}
const names = only.length ? only : real ? ['works', 'cut-off', 'signed-by-another', 'does-not-start', 'where-nothing-may-be-written'] : Object.keys(CASES);
const results = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let n; (n = names.shift()); ) results.push(await run(n));
}));
console.log(`pictures in ${pictures}`);
process.exit(results.every(Boolean) ? 0 : 1);
