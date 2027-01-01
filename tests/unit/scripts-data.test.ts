// What scripts see in `gmcp` and `state` (ADR 0051, ADR 0211): the values as
// of the last message whenever Lua runs, whatever the host does with them in
// between. Written against the host that copied every message into Lua at
// once; they hold for any other way of doing it.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import { type LuaRuntime, loadLuaRuntime } from '../../src/lua';
import { FakeScheduler, ScriptEngine } from '../../src/script/engine';
import { ScriptLibrary } from '../../src/scripts';
import { seesOf } from '../../src/scripts/game-data';
import { ScriptHost } from '../../src/scripts/host';

const hosts: ScriptHost[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.dispose();
});

async function setup(scripts: Record<string, string>) {
  const bus = new Bus();
  const clock = new FakeScheduler();
  const sent: string[] = [];
  let onSend: ((t: string) => void) | null = null;
  let host: ScriptHost | null = null;
  const engine = new ScriptEngine({ send: () => {}, message: () => {}, onVariable: () => {}, scheduler: clock, scriptCommand: (n, a) => host!.command(n, a) });
  engine.attach(bus);
  const game = new GameState();
  game.attach(bus);
  const lib = new ScriptLibrary({ factory: null, bundled: [] });
  const add = async (name: string, body: string): Promise<void> => {
    await lib.create(name, `-- @api 1\n${body}`);
    await lib.setEnabled(name, true);
  };
  for (const [name, body] of Object.entries(scripts)) await add(name, body);
  let rt: LuaRuntime | null = null;
  const crossings = { n: 0 };
  host = new ScriptHost({
    engine,
    bus,
    library: lib,
    game,
    send: (t) => {
      sent.push(t);
      onSend?.(t);
    },
    print: () => {},
    message: () => {},
    loadRuntime: async () => {
      rt = await loadLuaRuntime();
      const set = rt.setData.bind(rt);
      vi.spyOn(rt, 'setData').mockImplementation((path, value) => {
        crossings.n++;
        set(path, value);
      });
      return rt;
    },
    storage: null,
    clock: () => 0,
  });
  hosts.push(host);
  await host.start();
  const gmcp = (pkg: string, data: unknown): void => bus.emit('gmcp', { pkg, key: pkg.toLowerCase(), data });
  const show = (name = 's'): string => {
    sent.length = 0;
    engine.input(`#lua ${name} show`);
    return sent.join('|');
  };
  const later = async (name: string, body: string): Promise<void> => {
    await add(name, body);
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    await host!.sync();
  };
  return { bus, engine, clock, lib, sent, game, host, gmcp, show, later, crossings, whenSent: (fn: (t: string) => void) => (onSend = fn) };
}

/** `dump(v)`: a table as text, keys sorted. */
const DUMP = `
local function dump(v)
  if type(v) ~= "table" then return tostring(v) end
  local ks = {}
  for k in pairs(v) do ks[#ks + 1] = k end
  table.sort(ks, function(a, b) return tostring(a) < tostring(b) end)
  for i, k in ipairs(ks) do ks[i] = tostring(k) .. "=" .. dump(v[k]) end
  return "{" .. table.concat(ks, ",") .. "}"
end
`;

describe('gmcp and state as scripts see them', () => {
  it('pairs, # and nested values are those of the last message of each package', async () => {
    const t = await setup({ s: `${DUMP}export("show", function() send(dump(gmcp)); send(tostring(#gmcp.Group.Set)) end)` });
    t.gmcp('Char.Vitals', { hp: 5, mana: 3, climb: 'c' });
    t.gmcp('Room.Info', { id: 7, name: 'Bree', exits: { n: { id: 8, flags: ['door'] } } });
    t.gmcp('Char.Vitals', { hp: 4, climb: null });
    t.gmcp('Room.Info', { id: 8, exits: {} });
    t.gmcp('Group.Set', [{ id: 1 }, { id: 2 }]);
    t.gmcp('Core.Ping', undefined);
    expect(t.show()).toBe('{Char={Vitals={hp=4,mana=3}},Core={},Group={Set={1={id=1},2={id=2}}},Room={Info={exits={},id=8}}}|2');
  });

  it('a table a script kept is a snapshot of its message; the tables above it are live', async () => {
    const t = await setup({
      s: `
      local vitals, char, group, stateChar, all
      export("keep", function() vitals, char, all = gmcp.Char.Vitals, gmcp.Char, gmcp; group, stateChar = state.group, state.char end)
      export("show", function()
        send(vitals.hp .. " " .. char.Vitals.hp .. " " .. all.Char.Vitals.hp .. " " .. tostring(all.Room and all.Room.Info.name))
        send(#group .. " " .. #state.group .. " " .. stateChar.vitals.hp .. " " .. state.char.vitals.hp)
        send(tostring(vitals == gmcp.Char.Vitals) .. " " .. tostring(char == gmcp.Char) .. " " .. tostring(group == state.group))
      end)`,
    });
    t.gmcp('Char.Vitals', { hp: 5 });
    t.gmcp('Group.Set', [{ id: 1, type: 'ally', name: 'Gimli' }]);
    t.engine.input('#lua s keep');
    expect(t.show()).toBe('5 5 5 nil|1 1 5 5|true true true');
    t.gmcp('Char.Vitals', { hp: 4 });
    t.gmcp('Char.Vitals', { hp: 3 });
    t.gmcp('Room.Info', { name: 'Bree' });
    t.gmcp('Group.Add', { id: 2, type: 'ally', name: 'Sam' });
    expect(t.show()).toBe('5 3 3 Bree|1 2 5 3|false true false');
  });

  it('a message with the same values is a new table all the same', async () => {
    const t = await setup({ s: `local kept; export("show", function() send(tostring(kept == gmcp.Room.Info)); kept = gmcp.Room.Info end)` });
    t.gmcp('Room.Info', { id: 1 });
    expect([t.show(), t.show()]).toEqual(['false', 'true']);
    t.gmcp('Room.Info', { id: 1 });
    expect(t.show()).toBe('false');
  });

  it('writing fails and changes nothing, for the writer and the others', async () => {
    const t = await setup({
      s: `export("try", function()
        for _, f in ipairs({ function() gmcp.Char.Vitals.hp = 1 end, function() gmcp.Char = 1 end, function() gmcp.New = 1 end, function() rawset(gmcp, "New", 1) end, function() state.char.name = "x" end, function() state.group[1] = nil end }) do
          send(tostring((pcall(f))))
        end
      end)
      export("show", function() send(gmcp.Char.Vitals.hp .. tostring(gmcp.New)) end)`,
      other: `export("show", function() send(gmcp.Char.Vitals.hp .. tostring(gmcp.New)) end)`,
    });
    t.gmcp('Char.Vitals', { hp: 5 });
    t.engine.input('#lua s try');
    expect(t.sent).toEqual(Array(6).fill('false'));
    expect([t.show(), t.show('other')]).toEqual(['5nil', '5nil']);
  });

  it("a script's own global of the same name hides them from it alone", async () => {
    const t = await setup({ s: `gmcp = { mine = 1 }; export("show", function() send(gmcp.mine .. tostring(gmcp.Char)) end)`, other: `export("show", function() send(gmcp.Char.Name.name) end)` });
    t.gmcp('Char.Name', { name: 'x' });
    expect([t.show(), t.show('other')]).toEqual(['1nil', 'x']);
  });

  it('they are found by _G and _ENV too, by any spelling of the name', async () => {
    const t = await setup({
      s: `export("show", function() send(_G["gm" .. "cp"].Char.Name.name) end)`,
      e: `local e = _ENV; export("show", function() local n = "st" .. "ate"; send(e[n].char.name) end)`,
      l: `local env = _G --[[ gmcp ]] export("show", function() send(env["\\103mcp"].Char.Name.name) end)`,
    });
    t.gmcp('Char.Name', { name: 'x' });
    t.gmcp('Char.Name', { name: 'y' });
    expect([t.show(), t.show('e'), t.show('l')]).toEqual(['y', 'y', 'y']);
  });

  it('a handler sees its own message and all before it, not one later; each message has its turn', async () => {
    const t = await setup({
      s: `
      registerAnonymousEventHandler("gmcp.Char", function(_, full) send("char " .. full .. " " .. tostring(gmcp.Room and gmcp.Room.Info.id)) end)
      registerAnonymousEventHandler("gmcp.Char.Vitals", function() send("vitals " .. gmcp.Char.Vitals.hp .. "/" .. state.char.vitals.hp) end)
      registerAnonymousEventHandler("gmcp.Room.Info", function() send("room " .. gmcp.Room.Info.id .. "/" .. state.room.id .. " hp " .. gmcp.Char.Vitals.hp) end)`,
    });
    t.gmcp('Char.Vitals', { hp: 1 });
    t.gmcp('Char.Vitals', { hp: 2 });
    t.gmcp('Room.Info', { id: 9 });
    t.gmcp('Char.Vitals', { hp: 3 });
    expect(t.sent).toEqual(['char gmcp.Char.Vitals nil', 'vitals 1/1', 'char gmcp.Char.Vitals nil', 'vitals 2/2', 'room 9/9 hp 2', 'char gmcp.Char.Vitals 9', 'vitals 3/3']);
  });

  it('triggers, aliases and timers see the values of that moment', async () => {
    const t = await setup({
      s: `
      tempTrigger("orc", function() send("trigger " .. gmcp.Char.Vitals.hp) end)
      tempAlias("^hp$", function() send("alias " .. state.char.vitals.hp) end)
      tempTimer(1, function() send("timer " .. gmcp.Char.Vitals.hp) end)`,
    });
    t.gmcp('Char.Vitals', { hp: 1 });
    t.bus.emit('text.line', { text: 'an orc', runs: [], tags: [], prompt: false, raw: '', ts: 0 });
    t.gmcp('Char.Vitals', { hp: 2 });
    t.engine.input('hp');
    t.gmcp('Char.Vitals', { hp: 3 });
    t.clock.advance(1100);
    expect(t.sent).toEqual(['trigger 1', 'alias 2', 'timer 3']);
  });

  it('a message that arrives while a script runs is there when its call goes on', async () => {
    const t = await setup({
      s: `export("show", function()
        local kept = gmcp.Char.Vitals
        send("go")
        send(kept.hp .. " " .. gmcp.Char.Vitals.hp .. " " .. state.char.vitals.hp .. " " .. state.room.id)
      end)`,
      quiet: `export("show", function() send("go") end)`,
    });
    t.gmcp('Char.Vitals', { hp: 1 });
    t.whenSent((x) => {
      if (x !== 'go') return;
      t.gmcp('Char.Vitals', { hp: 2 });
      t.gmcp('Char.Vitals', { hp: 3 });
      t.gmcp('Room.Info', { id: 4 });
    });
    expect(t.show()).toBe('go|1 3 3 4');
    expect(t.show('quiet')).toBe('go');
    expect(t.show()).toBe('go|3 3 3 4');
  });

  it('a new connection empties gmcp and state.room; a disconnect empties state.char and state.group, not gmcp', async () => {
    const t = await setup({ s: `${DUMP}local all = gmcp; export("show", function() send(dump(all) .. " " .. dump(state)) end)` });
    t.gmcp('Char.Name', { name: 'x' });
    t.gmcp('Room.Info', { id: 1 });
    t.gmcp('Group.Set', [{ id: 1, type: 'ally', name: 'Sam' }]);
    t.bus.emit('conn.state', { state: 'disconnected', prev: 'playing', reason: '' });
    expect(t.show()).toBe('{Char={Name={name=x}},Group={Set={1={id=1,name=Sam,type=ally}}},Room={Info={id=1}}} {char={status={},vitals={}},group={},room={id=1}}');
    t.gmcp('Char.Name', { name: 'late' });
    t.bus.emit('conn.state', { state: 'connecting', prev: 'disconnected' });
    expect(t.show()).toBe('{} {char={status={},vitals={}},group={}}');
    t.gmcp('Char.Name', { name: 'y' });
    expect(t.show()).toBe('{Char={Name={name=y}}} {char={name=y,status={},vitals={}},group={}}');
  });

  it('a table kept from before a new connection has the last values before it', async () => {
    const t = await setup({ s: `local char; export("keep", function() char = gmcp.Char end); export("show", function() send(char.Vitals.hp .. tostring(gmcp.Char)) end)` });
    t.gmcp('Char.Vitals', { hp: 1 });
    t.engine.input('#lua s keep');
    t.gmcp('Char.Vitals', { hp: 2 });
    t.bus.emit('conn.state', { state: 'connecting', prev: 'disconnected' });
    expect(t.show()).toBe('2nil');
  });

  it('a value nested too deep is left out, and the one before it stays', async () => {
    const t = await setup({ s: `${DUMP}export("show", function() send(dump(gmcp)) end)` });
    let deep: unknown = 1;
    for (let i = 0; i < 40; i++) deep = { a: deep };
    t.gmcp('Event.Moved', { dir: 'n' });
    t.gmcp('Event.Moved', deep);
    t.gmcp('Core.Deep', deep);
    expect(t.show()).toBe('{Core={},Event={Moved={dir=n}}}');
    t.gmcp('Event.Moved', { dir: 's' });
    expect(t.show()).toBe('{Core={},Event={Moved={dir=s}}}');
  });

  it('packages above and below each other write over one another in order', async () => {
    const t = await setup({ s: `${DUMP}export("show", function() send(dump(gmcp)) end)` });
    t.gmcp('A.B', { x: 1 });
    t.gmcp('A', { y: 1 });
    t.gmcp('A.C', 2);
    expect(t.show()).toBe('{A={C=2,y=1}}');
    t.gmcp('A.C.D', 3);
    t.gmcp('A.C', 'word');
    t.gmcp('A.B', 4);
    t.gmcp('A', { z: 1 });
    t.gmcp('A.B', 5);
    t.gmcp('a.b', 6);
    expect(t.show()).toBe('{A={B=5,z=1},a={b=6}}');
  });

  it('a script that loads late, or loads again, finds all that came before', async () => {
    const t = await setup({ s: `export("show", function() send("s") end)` });
    t.gmcp('Char.Name', { name: 'x' });
    t.gmcp('Room.Info', { id: 1 });
    await t.later('late', `send(gmcp.Char.Name.name .. state.char.name .. state.room.id)`);
    expect(t.sent).toEqual(['xx1']);
    t.gmcp('Room.Info', { id: 2 });
    await t.host.reload('late');
    expect(t.sent).toEqual(['xx1', 'xx2']);
  });

  it('an error in a handler leaves the values as they are', async () => {
    const t = await setup({ s: `registerAnonymousEventHandler("gmcp.Room.Info", function() error("no " .. gmcp.Room.Info.id) end); export("show", function() send(gmcp.Room.Info.id .. "") end)` });
    t.gmcp('Room.Info', { id: 1 });
    t.gmcp('Room.Info', { id: 2 });
    expect(t.show()).toBe('2');
  });
});

describe('what goes into Lua, and when (ADR 0211)', () => {
  it('state.group costs a script that reads state.char nothing, and one that loads later finds both', async () => {
    const t = await setup({ s: `export("show", function() send(state.char.vitals.hp .. "") end)` });
    t.gmcp('Char.Vitals', { hp: 1 });
    t.show();
    t.crossings.n = 0;
    for (let id = 1; id < 9; id++) t.gmcp('Group.Add', { id, type: 'ally', name: `m${id}` });
    t.gmcp('Char.Vitals', { hp: 2 });
    expect(t.show()).toBe('2');
    expect(t.crossings.n).toBe(1);
    await t.later('late', `send(#state.group .. " " .. state.char.vitals.hp); export("show", function() send(#state.group .. "") end)`);
    expect(t.sent.at(-1)).toBe('8 2');
    t.gmcp('Group.Remove', 8);
    expect(t.show('late')).toBe('7');
    // Nobody reads the group for a while; the next one has it whole.
    await t.lib.setEnabled('late', false);
    await t.host.sync();
    t.gmcp('Group.Remove', 7);
    await t.lib.setEnabled('late', true);
    await t.host.sync();
    expect(t.show('late')).toBe('6');
  });

  it('nothing while no script runs, then only the newest of each; and only for a script that can see it', async () => {
    const t = await setup({
      sees: `export("show", function() send(gmcp.Char.Vitals.hp .. "") end)`,
      idle: `export("show", function() send("idle") end)`,
    });
    t.show();
    t.crossings.n = 0;
    for (let hp = 1; hp <= 50; hp++) {
      t.gmcp('Char.Vitals', { hp });
      t.gmcp('Room.Info', { id: hp });
    }
    expect(t.show('idle')).toBe('idle');
    expect(t.crossings.n).toBe(0);
    expect(t.show('sees')).toBe('50');
    expect(t.crossings.n).toBe(2);
    t.show('sees');
    expect(t.crossings.n).toBe(2);
  });

  it('a second new connection drops what waited since the first', async () => {
    const t = await setup({ s: `${DUMP}export("show", function() send(dump(gmcp)) end)` });
    for (let i = 0; i < 2; i++) {
      t.bus.emit('conn.state', { state: 'connecting', prev: 'disconnected' });
      if (i === 0) t.gmcp('Char.Name', { name: 'x' });
    }
    expect(t.show()).toBe('{}');
  });

  it('seesOf reads names in code only, and takes anything unclear as both', () => {
    const [none, gmcp, state, both] = [[false, false], [true, false], [false, true], [true, true]];
    const only = (...names: string[]) => [false, new Set(names)];
    for (const [code, want] of [
      ['send("hello") -- gmcp and state', none],
      ['--[==[ gmcp ]] state ]==] send(1)', none],
      [`x = [[ state ]] y = 'gm\\'cp' z = "\\z\n  state"`, none],
      ['restate = gmcp_x', none],
      ['m.state = "due"; if m . --[[ x ]] state == 1 then end', none],
      ['m = { state = "active" }', none],
      ['x = "--" y = gmcp.Char', gmcp],
      ['x = "a\\\nb" .. gmcp.X', gmcp],
      [`x = "\\z\n \n" y = gmcp`, gmcp],
      ['send(state.char.name .. state . group[1].name)', only('char', 'group')],
      ['x = "a"..state.char.name', only('char')],
      ['--[ not long gmcp\nz = state', state],
      ['z = state.char; for k in pairs(state) do end', state],
      ['-- one\rstate[x]()', state],
      ['if x..state == state["char"] then end', state],
      ['a[ [[k]] ] = state', state],
      ['local g = _G', both],
      ['_ENV["x"]()', both],
      ['x = "never closed', both],
      ['gmcp.x = state', both],
    ] as const) {
      const s = seesOf(code);
      expect([s.gmcp, s.state], code).toEqual(want);
    }
  });
});
