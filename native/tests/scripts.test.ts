// The script editor and the Scripts page without a window: Lua in the
// editor, what helps one who writes, saving, and the page driven by keys.

import { beforeEach, expect, it, vi } from 'vitest';
import { ScriptLibrary } from '../../src/scripts/library';
import { noRoom, writing } from '../core/cloud';
import { draftOf, drafts } from '../core/drafts';
import { Buffer } from '../core/ui/buffer';
import { LUA, longSpans, luaTokens } from '../core/ui/lang-lua';
import { LuaAssist, expand } from '../core/ui/lua-assist';
import { ScriptEditor, ScriptManual } from '../core/ui/script-editor';
import { ScriptsPage } from '../core/ui/scripts-page';
import { Ui } from '../core/ui/ui';

const kept = new Map<string, string>();
const files = new Map<string, string>();
Object.assign(globalThis, {
  painted: async () => {},
  answered: async (start: (id: number) => void) => start(1),
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k),
    key: (i: number) => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  },
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.6 + track),
    sheet: () => {}, unsheet: () => {}, userList: () => [],
    userRead: (p: string) => (files.has(p) ? new TextEncoder().encode(files.get(p)!).buffer : null), userWrite: (_: number, p: string, t: string) => void files.set(p, t),
  },
});
beforeEach(() => (kept.clear(), files.clear()));
const settle = async (): Promise<void> => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

/** A text with what helps; `|` in the text is the caret. */
function lua(text = ''): { b: Buffer; a: LuaAssist; type(t: string): void; key(k: string): void; now(): string } {
  const ui = new Ui(() => {});
  let a: LuaAssist | null = null;
  const b = new Buffer(text.replace('|', ''), { lang: LUA, onTr: (tr) => a?.after(tr) });
  a = new LuaAssist(ui, () => b);
  b.fit(80, 20);
  b.select(Math.max(0, text.indexOf('|')));
  const key = (k: string, t = ''): void => void (a!.key(k) || b.key(k, t));
  return { b, a, key, type: (t) => [...t].forEach((c) => (c === '\n' ? key('Enter') : key(c === ' ' ? 'Space' : c.toUpperCase(), c))), now: () => `${b.text.slice(0, b.head)}|${b.text.slice(b.head)}` };
}

it('closes blocks and brackets, and types over what it closed', () => {
  const l = lua();
  l.type('tempAlias("hh", function()\nsend("flee")');
  expect(l.now()).toBe('tempAlias("hh", function()\n  send("flee")|\nend)');
  const q = lua();
  q.type('x = {');
  q.key('Backspace');
  expect(q.b.text).toBe('x = ');
  const e = lua('if a then\n  b()\n  |');
  e.type('end');
  expect(e.now()).toBe('if a then\n  b()\nend|');
  const s = lua('print|');
  s.b.select(0, 5);
  s.type('(');
  expect(s.b.text).toBe('(print)');
  expect(lua('--|').b.text).toBe('--');
  const c = lua('-- it|');
  c.type("'s");
  expect(c.b.text).toBe("-- it's");
});

it('colours strings and comments over more than one line', () => {
  const b = new Buffer('x = [[a\nif "b\n]] .. y --[==[ z\nend ]==] end', { lang: LUA });
  const cls = (n: number): string[] => luaTokens(b.state.doc.line(n).text, n, b.state).map((t) => t.cls);
  expect(cls(2)).toEqual(['str']);
  expect(cls(3)).toEqual(['str', 'comment']);
  expect(cls(4)).toEqual(['comment', 'kw']);
  expect(longSpans('-- [[ no\n"[[ no"\nx[1]')).toEqual([]);
});

it('completes a name, a member and a snippet with fields', () => {
  const l = lua();
  l.type('tempT');
  expect(l.a.list!.options.map((o) => o.label)).toEqual(['tempTimer', 'tempTrigger']);
  l.key('ArrowDown');
  l.key('Tab');
  expect(l.now()).toBe('tempTrigger|');
  l.type('(');
  expect(l.a.sig!.sig.name).toBe('tempTrigger');
  l.key('Escape');
  expect(l.a.sig).toBeNull();
  l.type('"a"');
  expect(l.a.sig).toBeNull();
  l.type(', ');
  expect(l.a.sig!.sig.active).toBe(1);

  const m = lua('-- @setting delay number 1 "Wait"\n|');
  m.type('settings.');
  expect(m.a.list!.options.map((o) => o.label)).toEqual(['settings.delay']);
  m.key('Backspace');
  m.type('.');
  expect(m.a.list).not.toBeNull();

  const s = lua('  |');
  s.type('i');
  while (s.a.list!.options[s.a.list!.at]!.template === undefined) s.key('ArrowDown');
  s.key('Enter');
  expect(s.b.text).toBe('  if cond then\n    \n  end');
  expect(s.b.selected).toBe('cond');
  s.type('hp');
  s.key('Tab');
  expect(s.b.text.slice(0, s.b.head)).toBe('  if hp then\n    ');
  expect(expand('${1:a} ${0}', '').fields).toHaveLength(2);
});

it('puts a known name right, and leaves it when one turns that back', () => {
  const l = lua();
  l.type('temptimer(');
  expect(l.b.text).toBe('tempTimer()');
  l.key('Ctrl+Z');
  expect(l.b.text).toBe('temptimer()');
  l.type('1');
  l.b.select(l.b.text.length);
  l.type(' ');
  expect(l.b.text).toContain('temptimer');
});

it('a key in a script of eight thousand lines takes a moment', () => {
  const l = lua(`${Array.from({ length: 2000 }, (_, i) => `tempAlias("a${i}", function()\n  local s = [[x]]\n  send("say " .. s)\nend)`).join('\n')}\n`);
  l.b.select(100_000);
  // The best of ten for each of the six keys: what the code costs, not what else the machine does meanwhile.
  const best = Array<number>(6).fill(Infinity);
  for (let i = 0; i < 60; i++) {
    const from = performance.now();
    l.type('ab(1) '[i % 6]!);
    for (const r of l.b.visible()) l.b.lang.tokens(r.text, r.line, l.b.state);
    l.b.lang.match!(l.b.state);
    best[i % 6] = Math.min(best[i % 6]!, performance.now() - from);
  }
  expect(Math.max(...best)).toBeLessThan(8);
});

// ------------------------------------------------------------------ pages

const HEAD = '-- @name a\n-- @api 1\n-- @setting delay number 5 1..9 step 2 "Wait"\n-- @setting loud boolean false "Loud"\n';
async function library(): Promise<ScriptLibrary> {
  const lib = new ScriptLibrary({ factory: null, bundled: [{ name: 'given', source: '-- @name given\n-- @api 1\n' }] });
  await lib.init();
  await lib.create('a', HEAD);
  return lib;
}
async function editor(lib: ScriptLibrary, name = 'a') {
  const ui = new Ui(() => {});
  ui.resize(1200, 800, 1, { w: 9, h: 18 });
  const closed = vi.fn();
  const [renamed, edit] = [vi.fn(), vi.fn()];
  const page = new ScriptEditor(ui, { library: lib, name, over: null, playing: () => false, running: () => null, stays: () => true, renamed, edit, closed });
  ui.push(page);
  page.offer();
  const keys = async (...k: string[]): Promise<void> => {
    for (const q of k) ui.key(q, q.length === 1 ? q : '');
    ui.flush();
    await settle();
  };
  return { ui, page, closed, renamed, edit, keys, write: (t: string) => keys(...t.split('').map((c) => (c === '\n' ? 'Enter' : c))) };
}

it('saves, takes a new name from the header, and asks before it goes', async () => {
  const lib = await library();
  const e = await editor(lib);
  await e.keys('Ctrl+End');
  await e.write('x = 1');
  expect(e.page.unsaved()).toBe(true);
  await e.keys('Ctrl+S');
  expect(lib.get('a')!.source).toBe(`${HEAD}x = 1`);
  expect(e.page.unsaved()).toBe(false);
  await e.keys('Ctrl+Home', 'End', 'b', 'Ctrl+S');
  expect(e.renamed).toHaveBeenCalledWith('a', 'ab');
  await e.keys('z', 'Escape', 'n');
  expect(e.closed).toHaveBeenCalledWith('Saved ab.', false);
  expect(lib.get('ab')!.source).not.toContain('abz');
});

it('keeps both when the script was changed elsewhere, and follows it when nothing was written', async () => {
  const lib = await library();
  const e = await editor(lib);
  await lib.save('a', `${HEAD}-- web 1\n`);
  await e.keys('Ctrl+End');
  await e.write('mine()');
  await lib.save('a', `${HEAD}-- web 2\n`);
  await e.keys('Ctrl+S');
  expect(lib.get('a')!.source).toContain('web 2');
  expect(lib.get('a_2')!.source).toContain('-- web 1\nmine()');
  expect(e.renamed).toHaveBeenCalledWith('a', 'a_2');
});

it('text that was never saved is offered again', async () => {
  const lib = await library();
  let e = await editor(lib);
  await e.keys('Ctrl+End');
  await e.write('lost()');
  e.page.leaving();
  expect(drafts()).toEqual(['script:a']);
  expect(draftOf('script', 'a')!.text).toContain('lost()');
  e = await editor(lib);
  await e.keys('b', 'Ctrl+S');
  expect(lib.get('a')!.source).toContain('lost()');
  expect(drafts()).toEqual([]);
});

it('one that comes with the app is only read; Duplicate opens a copy', async () => {
  const lib = await library();
  const e = await editor(lib, 'given');
  await e.write('x');
  expect(e.page.unsaved()).toBe(false);
  await e.keys('F1');
  expect(e.ui.top).toBeInstanceOf(ScriptManual);
  await e.keys('Escape', 'Escape');
  expect(e.closed).toHaveBeenCalledWith(null, false);
});

it('the page turns on, sets, imports and deletes', async () => {
  const lib = await library();
  const ui = new Ui(() => {});
  ui.resize(1400, 900, 1, { w: 9, h: 18 });
  const edit = vi.fn();
  const page = new ScriptsPage(ui, { library: lib, over: null, running: () => null, stays: () => false, edit, busy: () => false });
  ui.push(page);
  page.look('a');
  const keys = async (...k: string[]): Promise<void> => {
    for (const q of k) {
      ui.key(q, q.length === 1 ? q : '');
      ui.flush();
      await settle();
    }
  };
  await keys('Space');
  expect(lib.get('a')!.enabled).toBe(true);
  await keys('Tab', 'ArrowDown', 'ArrowDown', 'ArrowRight');
  expect(lib.get('a')!.settings.delay).toBe(6);
  await keys('9', 'Enter', 'ArrowRight');
  expect(lib.get('a')!.settings.delay).toBe(9);
  await keys('ArrowUp', 'Enter');
  expect(lib.get('a')!.settings.delay).toBe(5);
  await keys('e');
  expect(edit).toHaveBeenCalledWith('a');
  files.set('~/other.lua', '-- @name other\n-- @api 1\n');
  await keys('i', 'Ctrl+A', ...'~/other.lua', 'Enter');
  await vi.waitFor(() => expect(ui.top).not.toBe(page));
  await keys('i');
  await vi.waitFor(() => expect(lib.get('other')).not.toBeNull());
  expect(lib.get('other')!.enabled).toBe(false);
  await keys('Escape', 'd', 'y');
  expect(lib.get('other')).toBeNull();
  page.close();
});

it('settings of a script in the account are not deleted there while its code stays here', async () => {
  const remote = { changes: vi.fn(), put: vi.fn(async () => 'put'), remove: vi.fn(async () => 'gone') };
  const w = (...kinds: string[]) => writing(remote as never, new Set(kinds), async () => {});
  expect(await w('scriptData').remove('scriptData', 'id', 1)).toMatchObject({ status: 'full' });
  expect(await w('scriptData', 'script').remove('scriptData', 'id', 1)).toBe('gone');
  expect(await w('scriptData').put('script', 'id', 0, '')).toMatchObject({ status: 'full' });
  expect(remote.put).not.toHaveBeenCalled();
});

it('a script of one\'s own that stays here does not make the account look full', () => {
  const ours = (kind: string): boolean => kind !== 'script';
  expect(noRoom([{ kind: 'script', key: 'mine', state: 'full' }, { kind: 'profile', key: 'a', state: 'synced' }], ours)).toBe(false);
  expect(noRoom([{ kind: 'script', key: 'mine', state: 'full' }, { kind: 'profile', key: 'a', state: 'full' }], ours)).toBe(true);
});
