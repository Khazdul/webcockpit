// The app's own WebGL knows only the words that are written in gl-shim.js; one that is missing is `undefined`, which GL takes for 0 without a word.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const core = new URL('../core/', import.meta.url);
it('knows every constant and call the 3D map uses', () => {
  const code = (readdirSync(new URL('map3d/', core), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(`map3d/${f}`, core), 'utf8')).join('\n');
  const shim = readFileSync(new URL('gl-shim.js', core), 'utf8');
  const app = readFileSync(new URL('../app/src/map.rs', import.meta.url), 'utf8');
  const words = new Set([...code.matchAll(/\bgl\.([A-Z][A-Z0-9_]+)\b/g)].map((m) => m[1]!));
  expect([...words].filter((w) => w !== 'CURRENT_PROGRAM' && !new RegExp(`\\b${w}:`).test(shim))).toEqual([]);
  // (deleteShader, CURRENT_PROGRAM: only a browser's; the app builds its programs in map.rs.)
  const calls = new Set([...code.matchAll(/\bgl\.([a-z]\w+)\(/g)].map((m) => m[1]!));
  expect([...calls].filter((c) => c !== 'deleteShader' && !new RegExp(`\\b${c}\\b`).test(shim) && !new RegExp(`\\b${c} \\|`).test(app))).toEqual([]);
});
