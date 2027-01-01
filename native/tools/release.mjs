// The list of versions the app reads (app/src/update.rs), and its signature.
//   node tools/release.mjs list --version 0.2.0 --page <address> --base <address the files get> [--before latest.json] --out latest.json <system>=<file>...
//       signs with the key in RELEASE_KEY (PKCS8, PEM). A system that is not named keeps what --before has for it.
//   node tools/release.mjs check latest.json --key <public key in hex>
//   node tools/release.mjs public          the public key of RELEASE_KEY, in hex, for KEYS in update.rs
//   node tools/release.mjs serve --version 9.0.0 <system>=<file>...
//       a server on this machine with a key made for the moment, for checks: prints the app's arguments.
// <system>: linux-x86_64, windows-x86_64, macos-aarch64.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const SYSTEMS = ['linux-x86_64', 'windows-x86_64', 'macos-aarch64'];
export const publicHex = (key) => createPublicKey(key).export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
const fromHex = (hex) => createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(hex, 'hex')]), format: 'der', type: 'spki' });

/** A row of the list for a file that will be at `url`. */
export function row(version, file, url) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version: ${version}`);
  const bytes = fs.readFileSync(file);
  return { version, url, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}
export function letter(list, key) {
  const signed = JSON.stringify(list);
  return JSON.stringify({ signed, signature: sign(null, Buffer.from(signed), key).toString('hex') });
}
/** The list in a letter that one of `keys` (public, hex) signed. */
export function open(text, key) {
  const { signed, signature } = JSON.parse(text);
  if (!verify(null, Buffer.from(signed), fromHex(key), Buffer.from(signature, 'hex'))) throw new Error('not signed by that key');
  return JSON.parse(signed);
}

function main() {
  const text = { type: 'string' };
  const { values: o, positionals: [what, ...rest] } = parseArgs({ allowPositionals: true, options: { version: text, page: text, base: text, before: text, out: text, key: text } });
  const files = () => rest.map((r) => {
    const [system, file] = [r.slice(0, r.indexOf('=')), r.slice(r.indexOf('=') + 1)];
    if (!SYSTEMS.includes(system)) throw new Error(`not a system: ${system}`);
    return [system, file];
  });
  const ours = () => {
    if (!process.env.RELEASE_KEY) throw new Error('RELEASE_KEY is not set');
    return createPrivateKey(process.env.RELEASE_KEY);
  };
  if (what === 'public') return console.log(publicHex(ours()));
  if (what === 'check') return console.log(JSON.stringify(open(fs.readFileSync(rest[0], 'utf8'), o.key), null, 2));
  if (what === 'list') {
    for (const n of ['version', 'page', 'base', 'out']) if (!o[n]) throw new Error(`--${n} is missing`);
    const key = ours();
    const systems = o.before ? { ...open(fs.readFileSync(o.before, 'utf8'), publicHex(key)).systems } : {};
    for (const [system, file] of files()) systems[system] = row(o.version, file, `${o.base.replace(/\/$/, '')}/${path.basename(file)}`);
    return fs.writeFileSync(o.out, letter({ page: o.page, systems }, key));
  }
  if (what === 'serve') {
    const { privateKey } = generateKeyPairSync('ed25519');
    const all = files();
    const server = http.createServer((q, r) => {
      const at = `http://127.0.0.1:${server.address().port}`;
      const file = all.find(([system]) => q.url === `/${system}`)?.[1];
      console.error(q.method, q.url);
      if (q.url === '/latest.json') r.end(letter({ page: at, systems: Object.fromEntries(all.map(([s, f]) => [s, row(o.version, f, `${at}/${s}`)])) }, privateKey));
      else if (file) fs.createReadStream(file).pipe(r);
      else r.writeHead(404).end();
    });
    return server.listen(0, '127.0.0.1', () => console.log(`--update http://127.0.0.1:${server.address().port}/latest.json --update-key ${publicHex(privateKey)}`));
  }
  throw new Error('list, check, public or serve');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
