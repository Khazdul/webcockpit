// The Diary as a book: every word of it, in order, on pages it fits.

import { beforeEach, expect, it } from 'vitest';
import type { RunLibrary } from '../../src/runs/library';
import type { ChronicleBook } from '../../src/share/chronicle';
import { Chosen } from '../core/ui/chosen';
import { DiaryPage, bookPages } from '../core/ui/diary-page';
import type { Scenery } from '../core/ui/start';
import { Svg } from '../core/ui/svg';
import { Ui } from '../core/ui/ui';

const sheets = new Map<string, string>();
Object.assign(globalThis, {
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.5 + track),
    sheet: (id: string, ...rest: unknown[]) => void sheets.set(id, rest.find((x) => typeof x === 'string' && x.includes('<')) as string),
    unsheet: (id: string) => sheets.delete(id),
  },
});
beforeEach(() => sheets.clear());

const deed = (i: number, n: number) => ({ date: `On day ${i}`, rest: Array.from({ length: n }, (_, k) => ` w${i}x${k}`).join('') });
const book = (deeds: number, words: number): ChronicleBook =>
  ({ opening: 'Here it begins.', end: 'The End.', chapters: ['Gittan', 'Borin'].map((name) => ({ name, pre: 'Of', post: ', and more', deeds: Array.from({ length: deeds }, (_, i) => deed(i, words)) })) }) as unknown as ChronicleBook;

it('puts every word on a page, in order, and nothing below its foot', () => {
  for (const [w, h] of [[500, 700], [506, 400], [300, 300]] as const) {
    for (const words of [3, 40, 400]) {
      const b = bookPages(book(5, words), w, h);
      const said = b.pages.map((page) => {
        let at = 0;
        for (const p of page) {
          expect(p.y).toBeGreaterThanOrEqual(at);
          at = p.y + p.h;
        }
        expect(at).toBeLessThanOrEqual(h + 0.1);
        const s = new Svg({ x: 0, y: 0, w, h });
        for (const p of page) p.draw(s, 0, p.y, w);
        return s.toString();
      }).join('');
      const got = [...said.matchAll(/>(w\d+x\d+)</g)].map((m) => m[1]);
      const one = Array.from({ length: 5 }, (_, i) => Array.from({ length: words }, (_, k) => `w${i}x${k}`)).flat();
      expect(got).toEqual([...one, ...one]);
      expect(b.starts[0]).toBe(0);
      expect(b.starts[1]).toBeGreaterThan(0);
      expect(said.includes('The End.')).toBe(true);
    }
  }
});

const T0 = Date.UTC(2026, 8, 26, 12) * 1000;
const lib = (n: number): RunLibrary => ({
  store: { listRuns: async () => Array.from({ length: n }, (_, i) => ({ runId: `r${i}`, startedUs: T0 + i * 3600e6, sealed: true, bytes: 10, saved: true, character: i % 2 ? 'Borin' : 'Gittan', summary: { startUs: T0 + i * 3600e6, endUs: T0 + i * 3600e6 + 9e6, character: i % 2 ? 'Borin' : 'Gittan', level: 10 } })) },
  events: async ([id]: string[]) => [{ type: 'pkill', us: T0 + Number(id!.slice(1)) * 3600e6 + 1e6, name: `Foe${id}`, race: 'the Orc' }],
}) as unknown as RunLibrary;
const open = async (n: number) => {
  const ui = new Ui(() => {});
  const went: string[] = [];
  ui.resize(1716, 1056, 1);
  ui.push(new DiaryPage(ui, { sheets: () => [] } as unknown as Scenery, { library: async () => lib(n), characters: new Chosen(), tab: (t) => void went.push(t) }));
  const still = async (): Promise<void> => {
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r));
    ui.flush();
  };
  await still();
  return { ui, went, key: async (name: string, text = '') => (ui.top!.key!(name, text, name), await still()) };
};
const page = (k = 0): string => /— (\d+) —/.exec(sheets.get(`diary-page-${k}`) ?? '')?.[1] ?? '';

it('turns two pages at a time, goes between chapters, and stops at the ends', async () => {
  const { key } = await open(80);
  expect([page(0), page(1)]).toEqual(['1', '2']);
  await key('ArrowLeft');
  expect(page()).toBe('1');
  await key('ArrowRight');
  expect(page()).toBe('3');
  await key('End');
  const last = page();
  await key('n', 'n');
  expect(page()).toBe(last);
  await key('Home');
  await key('ArrowDown');
  expect(Number(page())).toBeGreaterThan(1);
  await key('ArrowUp');
  expect(page()).toBe('1');
});

it('tells of all, and of those chosen', async () => {
  const { ui, key } = await open(4);
  const told = (): string[] => ['Borin', 'Gittan'].filter((c) => sheets.get('diary-page-0')!.includes(`>${c}`) || sheets.get('diary-page-1')?.includes(`>${c}`));
  expect(told()).toEqual(['Borin', 'Gittan']);
  for (let i = 0; i < 2; i++) await key('Tab');
  await key('Enter');
  expect(told()).toEqual(['Borin']);
  await key('Tab');
  await key('Enter');
  expect(told()).toEqual(['Borin', 'Gittan']);
  await key('Shift+Tab');
  await key('Enter');
  expect(told()).toEqual(['Gittan']);
  await key('Shift+Tab');
  await key('Enter');
  expect(told()).toEqual(['Borin', 'Gittan']);
  expect(ui.top).toBeDefined();
});

it('says when there is nothing', async () => {
  await open(0);
  expect(sheets.get('diary-paper')).toContain('No chronicle yet');
});

it('goes to the other tabs by number, and its own number does nothing', async () => {
  const { ui, went, key } = await open(4);
  await key('3', '3');
  expect([went, ui.top !== undefined]).toEqual([[], true]);
  await key('1', '1');
  expect([went, ui.top]).toEqual([['sessions'], undefined]);
});
