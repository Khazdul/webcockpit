// Our own lines' colours in the game text are roles that the window looks up
// (core/look.ts `ownColor`, app/src/look.rs): a new theme colours the lines
// already shown, and a line of the game's says no more than before.

import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import { RoomNotes } from '../../src/map/notes';
import { DEFAULT_SETTINGS } from '../../src/settings/types';
import { themeColors } from '../../src/theme/apply';
import { lookOf, ownColor } from '../core/look';
import { GameText, type TextWire } from '../core/text';

const on = (bg: string) => lookOf({ ...DEFAULT_SETTINGS, appearance: { ...DEFAULT_SETTINGS.appearance, bg } });
const FIRST = ownColor('item');

it('a role has the colour the web gives it, on a dark page and a light one', () => {
  for (const bg of ['#000000', '#f5f0e1']) {
    const { ui } = themeColors(bg);
    for (const c of ['item', 'yellow', 'err', 'hint', 'title'] as const) expect(on(bg).own[ownColor(c) - FIRST]).toBe(parseInt(ui[c]!.slice(1), 16));
  }
  expect(on('#f5f0e1').own).not.toEqual(on('#000000').own);
});

it('the window has as many, and those of a dark page until it is told', () => {
  const rs = readFileSync(new URL('../app/src/look.rs', import.meta.url), 'utf8');
  const all = [.../static COLORS[^;]*?= \[([\s\S]*?)\n\];/.exec(rs.replace('; 20 + OWNS', ''))![1]!.matchAll(/0x([0-9a-f]{6})/g)].map((m) => parseInt(m[1]!, 16));
  expect(all.slice(20)).toEqual(on('#000000').own);
  expect(Number(/OWNS: usize = (\d+)/.exec(rs)![1])).toBe(on('#000000').own.length);
});

it('our lines carry roles, and the game’s only its own colours', () => {
  const said: TextWire[] = [];
  let events = false;
  const text = new GameText((w) => said.push(w), () => events);
  const bus = new Bus();
  text.attach(bus, new RoomNotes({ enabled: () => false }));
  bus.emit('sys.message', { text: 'Connected.' });
  text.print([{ cls: 'wc-note', segs: [{ text: 'Note:', cls: 'wc-note-label' }, { text: ' a door', cls: 'wc-note-text' }] }] as never);
  const colors = said.flatMap((w) => (w[0] === 'line' ? w[2].map((r) => r[2]) : []));
  expect(colors).toEqual([ownColor('yellow'), ownColor('fg'), ownColor('hint')]);
  const line = { text: 'red', runs: [{ start: 0, end: 3, fg: 1 }], tags: [], ts: 0 };
  bus.emit('text.display', { line, source: line, local: false } as never);
  expect(said.at(-1)).toEqual(['line', 'red', [[0, 3, 1, -1, 0]], 0]);
  // What the web keeps in its UI pane, unless it is asked for; what went wrong is always said.
  const tags = (): string[] => {
    said.length = 0;
    for (const m of [{ kind: 'state', tag: 'SPELL' }, { kind: 'event', name: 'MERC' }, { kind: 'system' }, { kind: 'warn' }, { kind: 'error' }]) bus.emit('ui.message', { ...m, parts: ['x'] } as never);
    return said.map((w) => String(w[1]));
  };
  expect(tags()).toEqual(['[WARN] x', '[ERROR] x']);
  events = true;
  expect(tags()).toEqual(['[SPELL] x', '[MERC] x', '[WARN] x', '[ERROR] x']);
});
