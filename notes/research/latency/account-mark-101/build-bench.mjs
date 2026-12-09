#!/usr/bin/env node
// Stage 101 (the account mark, M65): a production build of this checkout for the bench, with one change made by a
// build plugin (no source edit): `automated()` (src/cloud/config.ts) answers false, so the build calls the API under
// webdriver (Marionette, Playwright) as it does for a player; served by serve-bench.mjs with the fake account API.
// Both arms of a series are built with it, so the arms differ only by their `src`.
//   node build-bench.mjs --out <dir>      (run from the checkout to build)
import path from 'node:path';
import { build } from 'vite';

const args = process.argv.slice(2);
const OUT = path.resolve(args[args.indexOf('--out') + 1]);
const ROOT = process.cwd();
let hit = 0;
await build({
  root: ROOT,
  configFile: path.join(ROOT, 'vite.config.ts'),
  build: { outDir: OUT, emptyOutDir: true },
  plugins: [
    {
      name: 'wc-bench-api-under-webdriver',
      enforce: 'pre',
      transform(code, id) {
        if (!id.replace(/\\/g, '/').endsWith('/src/cloud/config.ts')) return null;
        const from = 'return nav?.webdriver === true;';
        if (!code.includes(from)) throw new Error('build-bench: automated() not found in src/cloud/config.ts');
        hit++;
        return code.replace(from, 'return false && nav?.webdriver === true;');
      },
    },
  ],
});
if (hit !== 1) throw new Error(`build-bench: config.ts transformed ${hit} times`);
console.log(`built ${OUT} (automated() false)`);
