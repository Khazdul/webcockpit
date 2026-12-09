// No regex lookbehind in the client's sources: Safari before 16.4 cannot
// parse one, and a regex literal that does not parse fails the whole chunk
// it is built into (About's link pattern was on the boot path; release
// review of v0.31.6..main, 2026-12-09). `src/import/` is the exception: the
// importers of other clients' settings keep theirs.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const ALLOWED_DIR = join(SRC, 'import');

function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (p !== ALLOWED_DIR) sources(p, out);
    } else if (/\.(ts|tsx|js|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('regex lookbehinds', () => {
  it('no source outside src/import/ holds one', () => {
    const files = sources(SRC);
    expect(files.length).toBeGreaterThan(100);
    const hits = files.filter((f) => {
      const text = readFileSync(f, 'utf8');
      return text.includes('(?<=') || text.includes('(?<!');
    });
    expect(hits.map((f) => relative(SRC, f))).toEqual([]);
  });
});
