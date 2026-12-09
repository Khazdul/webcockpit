// A guard beside endless-stepped.test.ts (release review of v0.31.6..main,
// 2026-12-09): an endless CSS animation that nobody steps makes the browser
// paint for as long as it shows (a paint spin under Firefox's
// `layout.frame_rate` 0, and frames the game's text waits for elsewhere;
// ADR 0198, ADR 0203). So every animation a stylesheet under src/ declares
// `infinite` must be either one the page-wide quiet page steps (`STEPPED`,
// src/core/quiet-page.ts) or named below with the reason it need not be.
//
// The scan is of stylesheets only. Loops made in script (the balloons' rigs
// and passengers, stepped by ADR 0196; the page's own rAF loops) are not
// seen here: notes/research/latency/movers-100.md lists them (#36-37, #25,
// #59).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STEPPED } from '../../src/core/quiet-page';
import { POSTER_PICK } from '../../src/replay/poster';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));

/**
 * Endless animations the page-wide quiet page does not step, each with why
 * that is allowed. Adding a name here is a decision: say where it is stepped
 * instead, or why it may run on the browser's clock.
 */
const EXCEPTIONS: Record<string, string> = {
  // movers-100.md #64 found the replay poster's ring spinning while the poster waits. Since ADR 0203
  // (stage 101) it is stepped by a quiet page of the poster's own (`POSTER_PICK`, `global: false`):
  // the HTML replay and the watch frame start no page-wide one.
  'wc-poster-breathe': "stepped by the replay poster's own quiet page (POSTER_PICK)",
};

function stylesheets(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) stylesheets(p, out);
    else if (e.name.endsWith('.css')) out.push(p);
  }
  return out;
}

/** A value's parts at its top-level commas (not those inside `cubic-bezier(...)`). */
function parts(value: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      out.push(value.slice(from, i));
      from = i + 1;
    }
  }
  out.push(value.slice(from));
  return out;
}

interface Found {
  /** Endless animations by name, with the files that declare them. */
  endless: Map<string, Set<string>>;
  /** Declarations the scan cannot name: `file: declaration`. */
  unresolved: string[];
}

/** The endless animations the stylesheets declare. `sheets`: file name and text. */
function scan(sheets: [file: string, css: string][]): Found {
  const clean = sheets.map(([f, css]) => [f, css.replace(/\/\*[\s\S]*?\*\//g, '')] as const);
  const keyframes = new Set<string>();
  for (const [, css] of clean) for (const m of css.matchAll(/@keyframes\s+([\w-]+)/g)) keyframes.add(m[1]!);
  const found: Found = { endless: new Map(), unresolved: [] };
  for (const [file, css] of clean) {
    // The longhand is not followed to its animation's name: none is used today, and one must be looked at by hand.
    for (const m of css.matchAll(/animation-iteration-count\s*:\s*([^;}]*)/g)) {
      if (/\binfinite\b/.test(m[1]!)) found.unresolved.push(`${file}: ${m[0].trim()}`);
    }
    for (const m of css.matchAll(/(?:^|[;{\s])animation\s*:\s*([^;}]*)/g)) {
      for (const part of parts(m[1]!)) {
        if (!/\binfinite\b/.test(part)) continue;
        const names = part.trim().split(/\s+/).filter((w) => keyframes.has(w));
        if (names.length !== 1) {
          found.unresolved.push(`${file}: animation: ${part.trim()}`);
          continue;
        }
        let files = found.endless.get(names[0]!);
        if (!files) found.endless.set(names[0]!, (files = new Set()));
        files.add(file);
      }
    }
  }
  return found;
}

const el = {} as Element;

describe('endless CSS animations', () => {
  const found = scan(stylesheets(SRC).map((f) => [relative(SRC, f), readFileSync(f, 'utf8')]));

  it('the scan sees what it should (its own check)', () => {
    const f = scan([
      ['a.css', '@keyframes spin { to { opacity: 0 } } @keyframes once { to { opacity: 0 } }\n.a { animation: spin 1s cubic-bezier(0.1, 0.2, 0.3, 1) infinite, once 2s; }\n/* animation: once 1s infinite; */'],
      ['b.css', '.b{animation:\n    1.4s ease-in-out infinite spin}\n.c { animation: elsewhere 1s infinite }\n.d { animation-iteration-count: infinite }'],
    ]);
    expect([...f.endless]).toEqual([['spin', new Set(['a.css', 'b.css'])]]);
    expect(f.unresolved).toEqual(['b.css: animation-iteration-count: infinite', 'b.css: animation: elsewhere 1s infinite']);
    // and the sources' own: the timers' pulse is there
    expect(found.endless.has('wc-tm-pulse')).toBe(true);
  });

  it('every one can be named', () => {
    expect(found.unresolved).toEqual([]);
  });

  it('every one is stepped by the quiet page, or is a named exception', () => {
    const unstepped = [...found.endless]
      .filter(([name]) => !STEPPED(el, 'animation', name) && !(name in EXCEPTIONS))
      .map(([name, files]) => `${name} (${[...files].join(', ')})`);
    // A new endless animation: add it to the quiet page's `ENDLESS` (ADR 0203), or to EXCEPTIONS above with its reason.
    expect(unstepped).toEqual([]);
  });

  it('the exceptions are still true: endless, not stepped page-wide, and stepped where they say', () => {
    for (const name of Object.keys(EXCEPTIONS)) {
      expect(found.endless.has(name), name).toBe(true);
      expect(STEPPED(el, 'animation', name), name).toBe(false);
    }
    expect(POSTER_PICK(el, 'animation', 'wc-poster-breathe')).toBe(true);
  });
});
