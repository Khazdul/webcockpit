// Issue 2 of Khazdul/webcockpit (reported by Raine, rainearii): a pattern that backtracks without end (ADR 0225).

import { describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import type { Line } from '../../src/core/types';
import { ScriptEngine, mayRunAway } from '../../src/script/engine';
import { HANG_KEY, HangGuard } from '../../src/scripts/guard';
import { ScriptHost } from '../../src/scripts/host';
import { ScriptLibrary } from '../../src/scripts/library';
import { PatternGuard } from '../../src/scripts/pattern-guard';
import { loadLuaRuntime } from '../../src/lua';

const line = (text: string): Line => ({ text, runs: [], tags: [], prompt: false, raw: text, ts: 0 });
/** A few milliseconds of backtracking. */
const SLOW_LINE = `${'a'.repeat(16)}!`;

/** A page on `storage`, whose regexes take `took` ms by its clock. */
async function page(storage: Storage, profile: string, o: { took?: number; script?: string } = {}) {
  const said: string[] = [];
  const sent: string[] = [];
  const marks: (string | null)[] = [];
  let writes = 0;
  const watched = {
    getItem: (k: string) => storage.getItem(k),
    removeItem: (k: string) => storage.removeItem(k),
    setItem: (k: string, v: string) => {
      writes++;
      marks.push(v);
      storage.setItem(k, v);
    },
  } as unknown as Storage;
  const guard = new HangGuard(watched);
  let host: ScriptHost | null = null;
  let t = 0;
  const watch = new PatternGuard({ guard, say: (s) => said.push(s), stopScript: (n, r) => host!.stopScript(n, r), clock: () => (t += o.took ?? 0) });
  const bus = new Bus();
  bus.on('ui.message', (m) => said.push(JSON.stringify(m)));
  const engine = new ScriptEngine({ send: (s) => sent.push(s), message: (s) => said.push(s), matchWatch: watch });
  engine.attach(bus);
  watch.start();
  engine.loadProfile(profile);
  const lib = new ScriptLibrary({ factory: null, bundled: [] });
  if (o.script) {
    await lib.create('bad', `-- @api 1\n${o.script}`);
    await lib.setEnabled('bad', true);
    host = new ScriptHost({ engine, bus, library: lib, guard, send: (s: string) => sent.push(s), print: () => {}, message: (s: string) => said.push(s), cols: () => 80, loadRuntime: () => loadLuaRuntime() } as never);
    await host.start();
    await Promise.resolve();
  }
  return { engine, said, sent, marks, lib, writes: () => writes, recv: (s: string) => engine.processLine(line(s)), close: () => host?.dispose() };
}

class MemStorage {
  m = new Map<string, string>();
  getItem = (k: string): string | null => this.m.get(k) ?? null;
  setItem = (k: string, v: string): void => void this.m.set(k, v);
  removeItem = (k: string): void => void this.m.delete(k);
}
const mem = (): Storage => new MemStorage() as unknown as Storage;

describe('which patterns may run away', () => {
  it('a repeat or a choice in something repeated, or three endless repeats', () => {
    for (const s of ['(a+)+$', '(?:a*b?)*', '(a|ab)*c', '(\\w+\\s?)+:', '(a{1,3}){2,}', '((a)b*)+', '(?<w>x+){9}', '.*.*.*b', '^(.*?) a (.*?) b (.*?) c']) expect(mayRunAway(s), s).toBe(true);
    for (const s of ['abc', '^(.*?) tells you', '(ab)+', '(?:foo|bar) x', '(a+)?b', '\\(a+\\)+', '[(a+)]+', 'a{3}', '(a{3}){3}', '^(\\w+) says (.*)$', '[^\\]]+]+', 'x{,3}', '(.*)']) expect(mayRunAway(s), s).toBe(false);
  });
});

describe('a slow pattern', () => {
  it('has the mark up while it is matched, and not after', async () => {
    const s = mem();
    const p = await page(s, '#action {{(a+)+$}} {say hi}\n#action {hello} {say you}');
    p.recv(SLOW_LINE);
    expect(p.marks).toEqual(['#action {{(a+)+$}}']);
    expect(s.getItem(HANG_KEY)).toBe(null);
    p.recv('aaa');
    p.recv('hello aaa');
    expect(p.sent).toEqual(['say hi', 'say hi', 'say you']);
  });

  it('writes nothing for ordinary patterns, nor when the literal is not in the line', async () => {
    const p = await page(mem(), '#action {^%1 tells you %2$} {x}\n#highlight {%*gold%*} {red}\n#action {{(a+)+}zzz} {x}');
    p.recv('Gimli tells you aaaa gold');
    expect(p.writes()).toBe(0);
  });

  it('a page that closed in the middle of it: the next one leaves the rule out and says which', async () => {
    const s = mem();
    s.setItem(HANG_KEY, '#action {{(a+)+$}}');
    const p = await page(s, '#action {{(a+)+$}} {say hi}\n#action {{(a+)$}} {say ho}');
    expect(s.getItem(HANG_KEY)).toBe(null);
    expect(p.said).toEqual([expect.stringMatching(/^#action \{\{\(a\+\)\+\$\}\} is left out until the next start/)]);
    p.recv('aaa');
    expect(p.sent).toEqual(['say ho']);
    // The page after that one tries again.
    const q = await page(s, '#action {{(a+)+$}} {say hi}');
    q.recv('aaa');
    expect(q.sent).toEqual(['say hi']);
  });

  it('one that took longer than a second is left out from then on, in every kind of rule', async () => {
    for (const [rule, name] of [
      ['#action {{(a+)+$}} {say hi}', '#action'],
      ['#substitute {{(a+)+$}} {b}', '#substitute'],
      ['#highlight {{(a+)+$}} {red}', '#highlight'],
      ['#gag {{(a+)+$}}', '#gag'],
    ] as const) {
      const p = await page(mem(), rule, { took: 1500 });
      p.recv('b!');
      expect(p.said, name).toEqual([expect.stringContaining(`${name} {{(a+)+$}} took 1.5 s on one line`)]);
      p.recv('b!');
      expect(p.said).toHaveLength(1);
      expect(p.writes()).toBe(1);
    }
    const a = await page(mem(), '#alias {{(a+)+$}} {say hi}', { took: 1500 });
    a.engine.input('aa!');
    expect(a.said).toEqual([expect.stringContaining('#alias {{(a+)+$}} took 1.5 s')]);
  });

  it("a script's: marked with its name, and the script is turned off when it was slow", async () => {
    const script = 'tempRegexTrigger("(a+)+$", function() send("hi") end)';
    const ok = await page(mem(), '', { script });
    const before = ok.marks.length;
    ok.recv(SLOW_LINE);
    expect(ok.marks.slice(before)).toEqual(['bad']);
    expect(ok.lib.get('bad')!.enabled).toBe(true);
    ok.close();
    const slow = await page(mem(), '', { script, took: 1500 });
    slow.recv('b!');
    await new Promise((r) => setTimeout(r, 0));
    expect(slow.lib.get('bad')!.enabled).toBe(false);
    expect(slow.said.join()).toMatch(/bad.*was turned off: a pattern took 1\.5 s on one line/);
    slow.close();
  });

  it('a mark of a script is still the host\'s to act on', async () => {
    const s = mem();
    s.setItem(HANG_KEY, 'bad');
    const p = await page(s, '', { script: 'send("ran")' });
    await new Promise((r) => setTimeout(r, 0));
    expect(p.sent).toEqual([]);
    expect(p.lib.get('bad')!.enabled).toBe(false);
    p.close();
  });
});
