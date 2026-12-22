// Bundles the core for V8: node build.mjs <out.js>. Run by app/build.rs.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const git = () => {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
};
const out = path.resolve(process.argv[2] ?? path.join(here, 'dist/core.js'));
const r = await build({
  entryPoints: [path.join(here, 'main.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2024',
  write: false,
  logLevel: 'warning',
  define: {
    __WC_VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version),
    __WC_COMMIT__: JSON.stringify(git()),
    'import.meta.env.DEV': 'false',
  },
  plugins: [
    {
      name: 'raw', // Vite's `?raw`
      setup(b) {
        b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)), namespace: 'raw' }));
        b.onLoad({ filter: /.*/, namespace: 'raw' }, (a) => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text', watchFiles: [a.path] }));
      },
    },
  ],
});
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${fs.readFileSync(path.join(here, 'shim.js'), 'utf8')}\n${r.outputFiles[0].text}`);
