// The editor without a window: the text and its keys, the profile's
// language, and the profile editor and list as pages driven by keys.

import { SearchQuery } from '@codemirror/search';
import { beforeEach, expect, it, vi } from 'vitest';
import { manual } from '../core/help';
import { draftOf, drafts } from '../core/drafts';
import { lint } from '../core/apply';
import { FileProfiles } from '../core/profiles';
import { Buffer } from '../core/ui/buffer';
import { captureStep } from '../core/ui/capture';
import { TT, hintOf, problems } from '../core/ui/lang-tt';
import { ProfileEditor } from '../core/ui/profile-editor';
import { completePath, utf8 } from '../core/ui/files';
import { ProfilesPage } from '../core/ui/profiles-page';
import { Ui } from '../core/ui/ui';
import type { Scenery } from '../core/ui/start';

const files = new Map<string, string>();
const kept = new Map<string, string>();
Object.assign(globalThis, {
  painted: async () => {},
  answered: async (start: (id: number) => void) => start(1),
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k),
    key: (i: number) => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  },
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.6 + track),
    sheet: () => {}, unsheet: () => {},
    read: (p: string) => files.get(p) ?? null, write: (_: number, p: string, t: string) => void files.set(p, t), remove: (_: number, p: string) => void files.delete(p),
    changed: () => 1, list: (d: string) => [...files.keys()].filter((f) => f.startsWith(`${d}/`)).map((f) => f.slice(d.length + 1)),
    userList: () => ['Documents/', 'Downloads/', '.config/', 'one.tin'],
    userRead: (p: string) => (files.has(p) ? new TextEncoder().encode(files.get(p)!).buffer : null), userWrite: (_: number, p: string, t: string) => void files.set(p, t),
  },
});
beforeEach(() => (files.clear(), kept.clear()));

const tt = (text = ''): Buffer => {
  const b = new Buffer(text, { lang: TT });
  b.fit(80, 20);
  return b;
};
const type = (b: Buffer, text: string): void => [...text].forEach((c) => (c === '\n' ? b.key('Enter', '') : b.key(c.toUpperCase(), c)));

it('types, closes braces, types over them and undoes', () => {
  const b = tt();
  type(b, '#alias {gg} {\nget all');
  expect(b.text).toBe('#alias {gg} {\n  get all\n}');
  b.key('Ctrl+Z', '');
  expect(b.text).not.toContain('get all');
  b.key('Ctrl+Y', '');
  expect(b.text).toBe('#alias {gg} {\n  get all\n}');
  const c = tt();
  type(c, '{');
  c.key('Backspace', '');
  expect(c.text).toBe('');
});

it('moves over wrapped lines and indents a selection', () => {
  const b = new Buffer('one two three four\nfive', {});
  b.fit(10, 5);
  expect(b.visible().map((r) => [r.line, r.from, r.to])).toEqual([[1, 0, 8], [1, 8, 18], [2, 0, 4]]);
  b.key('ArrowDown', '');
  expect(b.head).toBe(8);
  b.key('ArrowDown', '');
  expect(b.head).toBe(19);
  b.key('Ctrl+A', '');
  b.key('Tab', '');
  expect(b.text.split('\n').every((l) => l.startsWith('  '))).toBe(true);
  b.key('Shift+Tab', '');
  expect(b.text).toBe('one two three four\nfive');
});

it('finds and replaces, also by a pattern', () => {
  const b = tt('kill orc\nkill elf\nskill');
  b.query = new SearchQuery({ search: 'kill (\\w+)', replace: 'hit $1', regexp: true });
  expect(b.count()).toContain('2');
  expect(b.replaceAll()).toBe(2);
  expect(b.text).toBe('hit orc\nhit elf\nskill');
});

it('says what is wrong, at its line', () => {
  const b = tt('#alias {a} {b}\n#alias {c} {d\n');
  expect(problems(b.state, []).map((p) => [p.line, p.bad])).toEqual([[2, true]]);
  const text = '#alias {a} {b}\n#nonsense {x}\n';
  const warned = problems(tt(text).state, lint(text));
  expect(warned.map((p) => p.line)).toContain(2);
  expect(hintOf('say hello')).toBeNull();
});

it('a key in a text of ten thousand lines takes a moment, not more', () => {
  const b = tt(Array.from({ length: 10_000 }, (_, i) => `#alias {name${i}} {say ${i};#if {$a} {b}}`).join('\n'));
  b.select(200_000);
  b.key('ArrowDown', '');
  const from = performance.now();
  for (let i = 0; i < 100; i++) {
    b.key('A', 'a');
    b.visible();
  }
  expect((performance.now() - from) / 100).toBeLessThan(3);
});

it('knows which keys can be bound', () => {
  expect(captureStep('Escape').kind).toBe('cancel');
  expect(captureStep('F5')).toEqual({ kind: 'bind', name: 'F5' });
  expect(captureStep('Shift').kind).toBe('wait');
});

it('completes a path and reads old files', () => {
  const list = (): string[] => host.userList('~');
  expect(completePath('~/Doc', list)).toBe('~/Documents/');
  expect(completePath('~/D', list)).toBe('~/Do');
  expect(completePath('~/x', list)).toBeNull();
  expect(new TextDecoder().decode(utf8(new Uint8Array([0x6b, 0xe5])))).toBe('kå');
});

// ------------------------------------------------------------------ pages

const settle = async (): Promise<void> => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const VIEW = { w: 9, h: 18 };
function editor(name: string, live = false): { ui: Ui; page: ProfileEditor; keys: (...k: string[]) => Promise<void>; write: (t: string) => Promise<void>; closed: ReturnType<typeof vi.fn>; stored: () => string } {
  const store = new FileProfiles();
  const ui = new Ui(() => {});
  ui.resize(1200, 800, 1, VIEW);
  const closed = vi.fn();
  const stored = (): string => files.get(`profiles/${name}.tin`)!;
  const page = new ProfileEditor(ui, {
    name, text: stored(), connected: () => false, isLive: () => live, load: async () => stored(), lint,
    commit: async (build) => {
      const [was, text] = [stored(), build(stored())];
      await store.save(name, text);
      return { ok: true, changed: was !== text, warnings: [], added: [] };
    },
    subscribe: (fn) => store.subscribe((n, t) => n === name && fn(t)),
    colors: () => ({ ansi: Array.from({ length: 16 }, () => '#fff'), fg: '#fff', bg: '#000' }),
    over: null, closed,
  });
  ui.push(page);
  page.offer();
  ui.flush();
  const press = async (k: string, text: string): Promise<void> => (ui.key(k, text), ui.flush(), await settle(), ui.flush());
  return {
    ui, page, closed, stored,
    keys: async (...ks) => { for (const k of ks) await press(k, k.length === 1 ? k : ''); },
    write: async (t) => { for (const c of t) await press(c.toUpperCase(), c); },
  };
}

it('Lite applies an entry when its field is left', async () => {
  files.set('profiles/a.tin', '#nop mine\n#alias {k} {kill orc}\n');
  const e = editor('a');
  await e.keys('i', 'n');
  await e.write('zz');
  await e.keys('Tab');
  expect(e.stored()).not.toContain('zz');
  await e.write('say hi');
  expect(e.page.unsaved()).toBe(true);
  await e.keys('Escape');
  expect(e.stored()).toContain('#alias {zz} {say hi}');
  expect(e.stored()).toContain('#nop mine');
  await e.keys('Escape');
  expect(e.closed).toHaveBeenCalledWith('Saved a.', false);
});

it('the text is saved with Ctrl+S, and a crash leaves a draft that is offered', async () => {
  files.set('profiles/b.tin', '#alias {k} {kill}\n');
  let e = editor('b');
  await e.keys('e', 'Ctrl+Home');
  await e.write('#nop x');
  await e.keys('Enter', 'Ctrl+S');
  expect(e.stored()).toBe('#nop x\n#alias {k} {kill}\n');
  await e.write('#nop lost');
  e.page.leaving();
  expect(drafts()).toEqual(['profile:b']);
  expect(draftOf('profile', 'b')!.text).toContain('#nop lost');
  e = editor('b');
  await e.keys('b', 'Ctrl+S');
  expect(e.stored()).toContain('#nop lost');
  expect(drafts()).toEqual([]);
});

it('closing with text that cannot be applied asks', async () => {
  files.set('profiles/c.tin', '#alias {k} {kill}\n');
  const e = editor('c', true);
  await e.keys('e', 'Ctrl+End');
  await e.write('#alias {x} }');
  e.ui.top!.close!();
  await settle();
  expect(e.ui.top).not.toBe(e.page);
  expect(e.closed).not.toHaveBeenCalled();
  await e.keys('n');
  expect(e.closed).toHaveBeenCalled();
  expect(e.stored()).toBe('#alias {k} {kill}\n');
});

it('the list makes, renames and deletes', async () => {
  files.set('profiles/default.tin', '#nop d\n');
  const store = new FileProfiles();
  const ui = new Ui(() => {});
  ui.resize(1200, 800, 1, VIEW);
  let chosen = 'default';
  const page = new ProfilesPage(ui, { sheets: () => [] } as unknown as Scenery, { store, chosen: () => chosen, choose: async (n) => void (chosen = n), edit: async () => {}, busy: () => false, settle: async () => {} });
  ui.push(page);
  const keys = async (...ks: string[]): Promise<void> => { for (const k of ks) (ui.flush(), ui.key(k, k.length === 1 ? k : ''), await settle()); };
  await settle();
  await keys('n', 'o', 'n', 'e', 'Enter', 'b');
  expect([chosen, ui.top === page]).toEqual(['one', true]);
  await keys('r', 't', 'w', 'o', 'Enter');
  expect([chosen, await store.names()]).toEqual(['two', ['default', 'two']]);
  await keys('d', 'n', 'd', 'y');
  expect([chosen, await store.names()]).toEqual(['default', ['default']]);
  await keys('d');
  expect(ui.top).toBe(page);
});

it('says in the manual how the app imports, not how a page does', () => {
  const text = manual().flatMap((q) => q.text).join('\n');
  expect(text).not.toMatch(/Drop the files/);
  expect(text).toMatch(/Mudlet\. Name the file there; Tab completes its path\./);
});
