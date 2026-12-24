// Bundles the core for V8: node build.mjs <folder>. Run by app/build.rs.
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
const out = path.resolve(process.argv[2] ?? path.join(here, 'dist'));
fs.mkdirSync(out, { recursive: true });
const bundle = (entry) => build({
  entryPoints: [path.join(here, entry)],
  bundle: true,
  format: 'iife',
  target: 'es2024',
  write: false,
  logLevel: 'warning',
  define: {
    __WC_VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version),
    __WC_COMMIT__: JSON.stringify(git()),
    'import.meta.env.DEV': 'false',
    'import.meta.url': '""',
    'import.meta.env': '{}',
    // The one glob left lists the portraits' files: there are none here.
    'import.meta.glob': 'noFiles',
  },
  loader: { '.css': 'empty' },
  plugins: [
    {
      name: 'raw', // Vite's `?raw`
      setup(b) {
        b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)), namespace: 'raw' }));
        b.onLoad({ filter: /.*/, namespace: 'raw' }, (a) => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text', watchFiles: [a.path] }));
        // wasmoon names Node's modules, for Node only.
        b.onResolve({ filter: /^(node:)?(module|url|fs|path|crypto|child_process|ws|perf_hooks)$/ }, () => ({ path: 'none', namespace: 'none' }));
        b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'module.exports = {}', loader: 'js' }));
        // Vite's `?url`: the one use is Lua's wasm (src/lua/wasm-url.ts).
        b.onLoad({ filter: /src[\\/]lua[\\/]wasm-url\.ts$/ }, () => ({ contents: "export default 'app:glue.wasm'", loader: 'ts' }));
        // wasmoon looks for a page to see that it is not in Node.
        b.onLoad({ filter: /wasmoon[\\/]dist[\\/]index\.js$/ }, (a) => ({ contents: `var window = globalThis, document = { currentScript: { src: "app:wasmoon.js", tagName: "SCRIPT" } };\n${fs.readFileSync(a.path, 'utf8')}`, loader: 'js' }));
        // Vite's glob, in the one form the shared code uses.
        b.onLoad({ filter: /src[\\/]scripts[\\/]bundled\.ts$/ }, (a) => {
          const dir = path.join(path.dirname(a.path), 'bundled');
          const files = fs.readdirSync(dir).filter((f) => f.endsWith('.lua')).sort();
          const src = fs.readFileSync(a.path, 'utf8');
          const call = /import\.meta\.glob<string>\('\.\/bundled\/\*\.lua', \{[^}]*\}\)/;
          if (!call.test(src)) throw new Error('bundled.ts: the glob has changed');
          return {
            contents: files.map((f, i) => `import s${i} from './bundled/${f}?raw';\n`).join('') + src.replace(call, `{${files.map((f, i) => `'./bundled/${f}': s${i}`).join(', ')}}`),
            loader: 'ts',
            resolveDir: path.dirname(a.path),
            watchFiles: files.map((f) => path.join(dir, f)),
          };
        });
      },
    },
  ],
});
const shim = (f) => fs.readFileSync(path.join(here, f), 'utf8');
const [core, map, sky] = await Promise.all([bundle('main.ts'), bundle('map.ts'), bundle('sky.ts')]);
fs.writeFileSync(path.join(out, 'core.js'), `${shim('shim.js')}\n${shim('cloud-shim.js')}\n${core.outputFiles[0].text}`);
fs.writeFileSync(path.join(out, 'map.js'), `${shim('shim.js')}\n${shim('gl-shim.js')}\n${map.outputFiles[0].text}`);
fs.writeFileSync(path.join(out, 'sky.js'), `${shim('shim.js')}\n${shim('gl-shim.js')}\n${sky.outputFiles[0].text}`);
