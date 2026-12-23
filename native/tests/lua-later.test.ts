// Scripts read the game as it is, though it is copied late (core/lua-later.ts).
// All of the web client's own script tests were run over it once too.

import { beforeEach, expect, it, vi } from 'vitest';
import type { GamePart, GameState } from '../../src/gmcp/state';
import { type LuaRuntime, type LuaScript, loadLuaRuntime } from '../../src/lua';
import { LuaLater } from '../core/lua-later';

let rt: LuaRuntime;
let later: LuaLater;
let put: ReturnType<typeof vi.fn>;
let script: LuaScript;
const got: unknown[] = [];
const call = (fn: string): unknown => {
  got.length = 0;
  const r = rt.loadScript(`run-${fn}`, `tell(${fn})`);
  if (!r.ok) throw new Error(r.message);
  return got[0];
};

beforeEach(async () => {
  rt = await loadLuaRuntime();
  const was = rt.setData.bind(rt);
  put = vi.fn(was);
  rt.setData = put as unknown as LuaRuntime['setData'];
  later = new LuaLater();
  later.take(rt);
  rt.defineView('gmcp');
  rt.defineFunction('tell', (a) => void got.push(a.value(1)));
  rt.defineFunction('ref', (a) => void got.push(a.function(1)));
  // Something in the game changes while Lua runs.
  rt.defineFunction('hit', () => rt.setData(['gmcp', 'Char', 'Vitals'], { hp: 1 }));
  const r = rt.loadScript('main', 'ref(function() tell(gmcp.Char.Vitals.hp) end)');
  if (!r.ok) throw new Error(r.message);
  script = r.script;
});

it('waits, and copies only the last of each', async () => {
  for (const hp of [30, 20, 10]) rt.setData(['gmcp', 'Char', 'Vitals'], { hp });
  expect(put).not.toHaveBeenCalled();
  await new Promise((r) => setTimeout(r, 300));
  expect(put.mock.calls).toEqual([[['gmcp', 'Char', 'Vitals'], { hp: 10 }]]);
  expect(call('gmcp.Char.Vitals.hp')).toBe(10);
});

it('is there before a function of a script runs, and before a script is loaded', () => {
  const fn = got.at(-1) as Parameters<LuaScript['call']>[0];
  rt.setData(['gmcp', 'Char', 'Vitals'], { hp: 20 });
  expect(script.call(fn).ok).toBe(true);
  expect(got.at(-1)).toBe(20);
  rt.setData(['gmcp', 'Char', 'Vitals'], { hp: 19 });
  expect(call('gmcp.Char.Vitals.hp')).toBe(19);
});

it('is there at once for a script that is running', () => {
  rt.setData(['gmcp', 'Char', 'Vitals'], { hp: 20 });
  expect(call('(function() hit() return gmcp.Char.Vitals.hp end)()')).toBe(1);
});

it("has the character and the group made up once, when it is copied, and tells of the clock at once", () => {
  let tell: (part: GamePart) => void = () => {};
  const told: string[] = [];
  const game = later.game({ group: 7, subscribe: (fn: typeof tell) => ((tell = fn), () => {}) } as unknown as GameState);
  game.subscribe((part) => {
    told.push(part);
    if (part === 'char') rt.setData(['gmcp', 'Char', 'Vitals'], { hp: 5 });
  });
  expect(game.group).toBe(7);
  for (const part of ['char', 'group', 'char', 'clock'] as const) tell(part);
  expect(told).toEqual(['clock']);
  expect(call('gmcp.Char.Vitals.hp')).toBe(5);
  expect(told).toEqual(['clock', 'char', 'group']);
});

it('keeps the order of a whole and its parts', () => {
  rt.setData(['gmcp', 'Char', 'Vitals'], { hp: 20 });
  rt.setData(['gmcp'], {});
  rt.setData(['gmcp', 'Char', 'Name'], { name: 'Gittan' });
  expect(call('tostring(gmcp.Char.Vitals) .. gmcp.Char.Name.name')).toBe('nilGittan');
});
