#!/usr/bin/env node
// Stage 101 (the account mark, M65): serves a production build as `vite preview` does (NOISO: no COOP/COEP, as the
// latency series) with the fake account API (fake-api.ts, bundled here with esbuild) behind `/api`, so the build
// (made by build-bench.mjs: API calls allowed under webdriver) can log in and sync offline. Never port 5173.
//   node serve-bench.mjs --dist <dir> --port 5681
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { preview } from 'vite';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1];
};
const DIST = path.resolve(opt('dist', ''));
const PORT = Number(opt('port', 5681));
if (PORT === 5173) throw new Error('never 5173');
if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error(`no build at ${DIST}`);
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wc-fake-api-')), 'fake-api.mjs');
await build({ entryPoints: [path.join(HERE, 'fake-api.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, external: ['@playwright/test', 'playwright'], logLevel: 'warning' });
const { makeFakeApi } = await import(pathToFileURL(out).href);
const handler = await makeFakeApi();
const server = await preview({
  configFile: false,
  root: DIST,
  logLevel: 'warn',
  build: { outDir: DIST },
  preview: { port: PORT, strictPort: true, headers: {} },
  plugins: [{ name: 'wc-fake-api', configurePreviewServer: (s) => void s.middlewares.use(handler) }],
});
console.log(`serving ${DIST} with the fake account API on http://localhost:${PORT}/`);
process.on('SIGTERM', () => server.close().then(() => process.exit(0)));
