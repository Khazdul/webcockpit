// `#help` and the editor's manual say what this app has (core/help.ts).

import { expect, it } from 'vitest';
import { help, manual } from '../core/help';

const said = (arg: string): string => {
  const r = help(arg, 100);
  return typeof r === 'string' ? r : r.map((q) => q.segs.map((s) => s.text).join('')).join('\n');
};

it('lists the commands the app has, and not those it lacks', () => {
  const list = said('');
  for (const c of ['#alias', '#login', '#logout', '#panes', '#reconnect', '#runs', '#sync', '#weather']) expect(list).toMatch(new RegExp(`${c}( |$)`, 'm'));
  expect(list).not.toMatch(/#perf|#menu/);
  expect(said('perf')).toBe('#perf is not in this app.');
});

it('has the text of its own commands, with the sign, without it, and of the web’s', () => {
  expect(said('runs')).toMatch(/remove takes away/);
  expect(said('#login')).toMatch(/password/);
  expect(said('weather')).toMatch(/rain night/);
  expect(said('weather')).toMatch(/\| life \|/);
  expect(said('settings').replace(/\s+/g, ' ')).toMatch(/Appearance, Text, Mapper, Docks \(.*\), Weather and Notices, and/);
  expect(said('connect')).toMatch(/#reconnect/);
  expect(said('al')).toMatch(/#alias/);
  expect(said('nonsense')).toMatch(/No help for/);
});

it('speaks of no phone', () => {
  expect(said('fullscreen')).not.toMatch(/browser|iPhone|Chrome/);
  expect(said('fullscreen')).toMatch(/fills its screen/);
  const heads = manual().map((q) => q.heading);
  expect(new Set(heads).size).toBe(heads.length);
  expect(manual().filter((q) => q.group === 'commands').flatMap((q) => q.text).filter((t) => /phone/.test(t))).toEqual([]);
});
