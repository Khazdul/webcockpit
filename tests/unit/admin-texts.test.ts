// The admin page's texts about the flags and the limits (stage 105, ADR
// 0209): complete, and never in the client's bundle. (That every flag and
// every limit has an entry is the compiler's: the tables are Records.)
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAG_GROUPS, FLAG_TEXTS, LIMIT_GROUPS, LIMIT_TEXTS } from '../../shared/cloud/admin-texts.ts';
import { DEFAULT_ACCOUNT_LIMITS, FLAG_NAMES, type FlagName } from '../../shared/cloud/api.ts';

const ROOT = resolve(import.meta.dirname, '../..');

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(ts|tsx|js|mjs|html)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

describe('the admin page’s texts', () => {
  it('every flag and every limit has its texts, in a known group, with a name of its own', () => {
    expect(Object.keys(FLAG_TEXTS).sort()).toEqual([...FLAG_NAMES].sort());
    expect(Object.keys(LIMIT_TEXTS).sort()).toEqual(Object.keys(DEFAULT_ACCOUNT_LIMITS).sort());
    for (const [key, t] of Object.entries(FLAG_TEXTS)) {
      for (const f of ['name', 'line', 'on', 'off', 'stored', 'back'] as const) expect(t[f].trim(), `${key}.${f}`).not.toBe('');
      expect(FLAG_GROUPS, key).toContain(t.group);
    }
    for (const [key, t] of Object.entries(LIMIT_TEXTS)) {
      expect(t.help.trim(), key).not.toBe('');
      expect(LIMIT_GROUPS, key).toContain(t.group);
    }
    const names = [...Object.values(FLAG_TEXTS), ...Object.values(LIMIT_TEXTS)].map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('a flag needs neither itself nor, in a circle, what needs it; what a need needs is named too', () => {
    for (const name of FLAG_NAMES) {
      const needs = FLAG_TEXTS[name].needs;
      expect(needs, name).not.toContain(name);
      for (const n of needs) {
        expect(FLAG_TEXTS[n].needs, `${name} and ${n}`).not.toContain(name);
        for (const deeper of FLAG_TEXTS[n].needs) expect(needs as readonly FlagName[], `${name} through ${n}`).toContain(deeper);
      }
    }
  });

  it('is not imported by the client, nor by the contract it imports', () => {
    const files = [...sources('src'), join(ROOT, 'index.html'), ...['api', 'look-tokens', 'preview', 'text'].map((f) => join(ROOT, `shared/cloud/${f}.ts`))];
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => readFileSync(f, 'utf8').includes('admin-texts'))).toEqual([]);
  });
});
