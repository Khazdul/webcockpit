// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GroupModel } from '../../src/gmcp/group';
import { GameState } from '../../src/gmcp/state';
import { createPaneContext } from '../../src/panes/context';
import { MapFollow } from '../../src/map/following';
import { GroupPane } from '../../src/panes/group';
import {
  FIGHT_CELLS,
  type GroupRows,
  type MemberEnv,
  barView,
  fightSig,
  fightView,
  groupRows,
  groupSteps,
  memberSig,
  memberView,
  positionView,
  sanctView,
  vitalColor,
} from '../../src/panes/group-model';
import { DARK_COLORS, DARK_SIGNALS, GROUP_DARK, GROUP_LIGHT, LIGHT_SIGNALS } from '../../src/panes/palette';
import { countdownText } from '../../src/timers/entry';
import { SettingsStore } from '../../src/settings';

const VITALS = { hp: DARK_COLORS.hp, mana: DARK_COLORS.mana, mp: DARK_COLORS.mp };

function env(over: Partial<MemberEnv> = {}): MemberEnv {
  return {
    light: false,
    colors: GROUP_DARK,
    vitals: VITALS,
    sanct: DARK_COLORS.sanct,
    away: 'room',
    isAway: () => false,
    tankId: null,
    sanctCell: () => undefined,
    now: 0,
    ...over,
  };
}

function model(): GroupModel {
  const g = new GroupModel();
  g.apply('Room.Info', { id: 100 });
  g.apply('Group.Set', [
    { id: 2, type: 'ally', name: 'Gibur', hp: 132, maxhp: 160, mana: 40, maxmana: 100, mp: 72, maxmp: 110, position: 'standing', ride: true, sanctuary: true, mapid: 100 },
    { id: 3, type: 'neutral', name: 'Morwen', hp: 37, maxhp: 158, position: 'resting', poison: true, thirsty: true, mapid: 101, room: 'Prancing Pony' },
    { id: 4, type: 'npc', name: 'a citizen mercenary', label: 'MERC', 'hp-string': 'wounded', 'mana-string': 0, bashed: true },
    { id: 5, type: 'enemy', name: 'Grishnak', hp: 10, maxhp: 10 },
  ]);
  return g;
}

// Stage 80 §8: the scaling rows replace groupLayout's two fixed layouts
// on purpose (one-line rows grow, two-line rows grow, three lines with the
// numbers from 3.3 cells). The old cases that still hold are kept below.
describe('groupRows', () => {
  const C = 17;
  const pick = (r: GroupRows) => [r.step, r.lines, r.h, r.token, r.shown, r.more];

  it('the steps for a 17 px cell are the spec table (34, 56, 76)', () => {
    expect(groupSteps(17)).toEqual({ two: 34, three: 56, top: 76 });
    expect(groupSteps(20)).toEqual({ two: 40, three: 66, top: 90 });
    expect(groupSteps(16)).toEqual({ two: 32, three: 53, top: 72 });
  });

  it('one member: every step and its edges, from the smallest pane to a tall one', () => {
    const at = (h: number) => pick(groupRows(1, false, h, C));
    expect(at(0)).toEqual(['crowded', 1, 17, 13, 0, 1]);
    expect(at(16)).toEqual(['crowded', 1, 17, 13, 0, 1]);
    expect(at(17)).toEqual(['one', 1, 17, 13, 1, 0]);
    expect(at(20)).toEqual(['one', 1, 20, 16, 1, 0]);
    expect(at(33)).toEqual(['one', 1, 33, 29, 1, 0]);
    expect(at(34)).toEqual(['two', 2, 34, 26, 1, 0]);
    expect(at(55)).toEqual(['two', 2, 55, 47, 1, 0]);
    expect(at(56)).toEqual(['three', 3, 56, 48, 1, 0]);
    expect(at(76)).toEqual(['three', 3, 76, 68, 1, 0]);
    expect(at(77)).toEqual(['top', 3, 76, 68, 1, 0]);
    expect(at(600)).toEqual(['top', 3, 76, 68, 1, 0]);
  });

  it('the bars grow from 5 to 8 px over two lines and from 5 to 9 px over three', () => {
    const bar = (h: number) => groupRows(1, false, h, C).bar;
    expect([bar(34), bar(45), bar(55)]).toEqual([5, 6.5, 8]);
    expect([bar(56), bar(66), bar(76), bar(300)]).toEqual([5, 7, 9, 9]);
    // One line keeps its mini bars.
    expect(bar(20)).toBe(0);
  });

  it('3 members', () => {
    const at = (h: number) => pick(groupRows(3, false, h, C));
    expect(at(50)).toEqual(['crowded', 1, 17, 13, 1, 2]);
    expect(at(51)).toEqual(['one', 1, 17, 13, 3, 0]);
    expect(at(101)).toEqual(['one', 1, 33, 29, 3, 0]);
    expect(at(102)).toEqual(['two', 2, 34, 26, 3, 0]);
    expect(at(167)).toEqual(['two', 2, 55, 47, 3, 0]);
    expect(at(168)).toEqual(['three', 3, 56, 48, 3, 0]);
    expect(at(230)).toEqual(['three', 3, 76, 68, 3, 0]);
    expect(at(231)).toEqual(['top', 3, 76, 68, 3, 0]);
  });

  it('6 members', () => {
    const at = (h: number) => pick(groupRows(6, false, h, C));
    expect(at(17)).toEqual(['crowded', 1, 17, 13, 0, 6]);
    expect(at(101)).toEqual(['crowded', 1, 17, 13, 4, 2]);
    expect(at(102)).toEqual(['one', 1, 17, 13, 6, 0]);
    expect(at(203)).toEqual(['one', 1, 33, 29, 6, 0]);
    expect(at(204)).toEqual(['two', 2, 34, 26, 6, 0]);
    expect(at(336)).toEqual(['three', 3, 56, 48, 6, 0]);
    expect(at(462)).toEqual(['top', 3, 76, 68, 6, 0]);
  });

  it('10 members', () => {
    const at = (h: number) => pick(groupRows(10, false, h, C));
    expect(at(169)).toEqual(['crowded', 1, 17, 13, 8, 2]);
    expect(at(170)).toEqual(['one', 1, 17, 13, 10, 0]);
    expect(at(339)).toEqual(['one', 1, 33, 29, 10, 0]);
    expect(at(340)).toEqual(['two', 2, 34, 26, 10, 0]);
    expect(at(560)).toEqual(['three', 3, 56, 48, 10, 0]);
    expect(at(1000)).toEqual(['top', 3, 76, 68, 10, 0]);
  });

  it('20 members', () => {
    const at = (h: number) => pick(groupRows(20, false, h, C));
    expect(at(68)).toEqual(['crowded', 1, 17, 13, 3, 17]);
    expect(at(339)).toEqual(['crowded', 1, 17, 13, 18, 2]);
    expect(at(340)).toEqual(['one', 1, 17, 13, 20, 0]);
    expect(at(680)).toEqual(['two', 2, 34, 26, 20, 0]);
    expect(at(1120)).toEqual(['three', 3, 56, 48, 20, 0]);
  });

  it('the fight: the card (4 cells) first, the strip (1 cell) when the rows would get less than 2 cells', () => {
    const r = (n: number, h: number) => groupRows(n, true, h, C);
    expect(r(3, 6 * C + FIGHT_CELLS * C)).toMatchObject({ fight: 'card', step: 'two', h: 34 });
    // A pixel less: the strip, and the rows computed again (here still two lines).
    expect(r(3, 6 * C + FIGHT_CELLS * C - 1)).toMatchObject({ fight: 'strip', step: 'two', h: 50 });
    expect(r(3, 6 * C)).toMatchObject({ fight: 'strip', step: 'one', h: 28, shown: 3 });
    // groupLayout's crowded case holds: 9 members in 6 cells, the strip, 4 shown and 5 more.
    expect(r(9, 6 * C)).toMatchObject({ fight: 'strip', step: 'crowded', shown: 4, more: 5 });
    // No members: the card when it fits.
    expect(r(0, 4 * C)).toMatchObject({ fight: 'card', shown: 0, more: 0 });
    expect(r(0, 3 * C)).toMatchObject({ fight: 'strip', shown: 0, more: 0 });
    expect(groupRows(3, false, 6 * C, C).fight).toBeNull();
  });

  it('the steps are in cells: a larger font grows every step; only the token cap is absolute', () => {
    const c = 20;
    expect(pick(groupRows(1, false, 39, c))).toEqual(['one', 1, 39, 35, 1, 0]);
    expect(pick(groupRows(1, false, 40, c))).toEqual(['two', 2, 40, 32, 1, 0]);
    expect(pick(groupRows(1, false, 66, c))).toEqual(['three', 3, 66, 58, 1, 0]);
    expect(pick(groupRows(1, false, 90, c))).toEqual(['three', 3, 90, 68, 1, 0]);
    expect(groupRows(1, false, 90, c).bar).toBe(10.5);
    // A crowded row is a cell; at a fractional cell too.
    expect(groupRows(5, false, 40, 17.5)).toMatchObject({ step: 'crowded', h: 17.5, shown: 1, more: 4 });
    expect(groupRows(2, false, 35, 17.5)).toMatchObject({ step: 'one', h: 17.5, shown: 2 });
  });
});

describe('bars', () => {
  it('colour: the setting, orange at ≤ 45 %, red at ≤ 25 %, by side', () => {
    expect(vitalColor('#123456', 0.9, false)).toBe('#123456');
    expect(vitalColor('#123456', 0.45, false)).toBe(DARK_SIGNALS.vitalLow);
    expect(vitalColor('#123456', 0.25, true)).toBe(LIGHT_SIGNALS.vitalCritical);
    expect(vitalColor('#123456', null, false)).toBe('#123456');
  });

  it('tooltips: numbers when known, the band word with about, unknown', () => {
    const known = barView('hp', { value: 37, max: 158, word: null }, '#00ff00', false);
    expect(known).toMatchObject({ pct: 23, est: false, title: 'HP 37/158 · 23%', color: DARK_SIGNALS.vitalCritical });
    const word = barView('hp', { value: null, max: null, word: 'wounded' }, '#00ff00', false);
    expect(word).toMatchObject({ pct: 36, est: true, title: 'HP · wounded', tip: 'About 36%.' });
    const none = barView('mana', { value: null, max: null, word: null }, '#00ff00', false);
    expect(none).toMatchObject({ pct: 0, color: '', title: 'Mana', tip: 'Unknown' });
  });
});

describe('memberView', () => {
  it('markers by type, NPC tag, statuses, position and the tank', () => {
    const g = model();
    const [gibur, morwen, merc, enemy] = g.list().map((m) => memberView(m, env({ tankId: 2, isAway: (x) => g.isAway(x) })));
    expect(gibur!.marker).toMatchObject({ icon: 'player', color: GROUP_DARK.ally });
    expect(gibur!.tank).toBe(true);
    expect(gibur!.position).toMatchObject({ icon: 'riding', title: 'Riding' });
    expect(gibur!.statuses.map((s) => s.icon)).toEqual(['sanct']);
    expect(gibur!.nameTip).toBe('Player, ally. Here. Tanking.');
    expect(morwen!.marker).toMatchObject({ icon: 'player', color: GROUP_DARK.neutral });
    expect(morwen!.statuses.map((s) => s.icon)).toEqual(['poison', 'thirsty']);
    expect(morwen!.away).toBe(true);
    expect(morwen!.room).toBe('Prancing Pony');
    expect(morwen!.nameTip).toBe('Player, neutral race. At Prancing Pony.');
    expect(merc!).toMatchObject({ title: 'a citizen mercenary (MERC)', tag: 'MERC', player: false });
    expect(merc!.marker.icon).toBe('npc');
    expect(merc!.bars[0]!.est).toBe(true);
    expect(enemy!.marker).toMatchObject({ icon: 'enemy', color: GROUP_DARK.enemy });
  });

  it('away: room shows the room name, dim only dims', () => {
    const g = model();
    const morwen = g.get(3)!;
    expect(memberView(morwen, env({ isAway: () => true, away: 'room' }))).toMatchObject({ dim: true, room: 'Prancing Pony' });
    expect(memberView(morwen, env({ isAway: () => true, away: 'dim' }))).toMatchObject({ dim: true, room: null });
  });

  it('light side colours', () => {
    const g = model();
    expect(memberView(g.get(2)!, env({ colors: GROUP_LIGHT, light: true })).marker.color).toBe(GROUP_LIGHT.ally);
  });
});

describe('sanctuary and position', () => {
  it('timed by you: a ring with the time; untimed: unknown', () => {
    const cell = { id: 'sanct:2', name: 'Gibur', group: 'sanct' as const, startedAt: 0, expiresAt: 192_000, expected: 270_000, tracked: true, estimated: true };
    const v = sanctView(cell, '#f0b6e4', 0);
    expect(v.ring!.frac).toBeCloseTo(192 / 270);
    // The Timers pane's short time, `~` for an estimate: both panes read the same.
    expect(v.time).toBe('~3m');
    expect(v.tip).toBe('Cast by you: about 3:12 left.');
    const untimed = sanctView(undefined, '#f0b6e4', 0);
    expect(untimed.ring).toEqual({ frac: null });
    expect(untimed.time).toBeUndefined();
    expect(countdownText(90)).toBe('90s');
    expect(countdownText(91)).toBe('2m');
    expect(countdownText(6720)).toBe('1h52');
  });

  it('signatures leave the values out (a timed sanctuary, the bars), but not the structure', () => {
    const g = model();
    const m = g.get(2)!;
    m.flags.sanctuary = true;
    const cell = (left: number) => ({ id: 'sanct:2', name: 'x', group: 'sanct' as const, startedAt: 0, expiresAt: left, expected: 270_000, tracked: true });
    const at = (left: number) => memberView(m, env({ sanctCell: () => cell(left) }));
    expect(memberSig(at(192_000), 2, '#fff')).toBe(memberSig(at(191_000), 2, '#fff'));
    expect(memberSig(at(192_000), 2, '#fff')).not.toBe(memberSig(at(192_000), 1, '#fff'));
    expect(memberSig(at(192_000), 2, '#fff')).not.toBe(memberSig(memberView(m, env()), 2, '#fff'));
    // A vital is a value: set in place, the row stays.
    const before = memberSig(at(192_000), 2, '#fff');
    m.hp = { value: 1, max: 160, word: null };
    expect(memberSig(at(192_000), 2, '#fff')).toBe(before);
    m.flags.poison = true;
    expect(memberSig(at(192_000), 2, '#fff')).not.toBe(before);
    // The opponent's word is a value; another opponent is structure.
    const f = { opponent: 'an orc', opponentWord: 'hurt', opponentMember: null, tank: null, tankId: null };
    const fv = fightView(f, null, null, env())!;
    expect(fightSig(fv, 2, false)).toBe(fightSig(fightView({ ...f, opponentWord: 'bad' }, null, null, env())!, 2, false));
    expect(fightSig(fv, 2, false)).not.toBe(fightSig(fightView({ ...f, opponent: 'a troll' }, null, null, env())!, 2, false));
  });

  it('position icons and titles', () => {
    expect(positionView(null, false, GROUP_DARK)).toBeNull();
    expect(positionView('sleeping', false, GROUP_DARK)).toMatchObject({ icon: 'sleeping', color: GROUP_DARK.sleep, title: 'Sleeping' });
    expect(positionView('fighting', true, GROUP_DARK)).toMatchObject({ icon: 'fighting', title: 'Fighting', tip: 'Mounted.' });
    expect(positionView(null, true, GROUP_DARK)).toMatchObject({ icon: 'riding', title: 'Riding' });
  });
});

describe('fightView', () => {
  it('none without an opponent', () => {
    const f = { opponent: null, opponentWord: null, opponentMember: null, tank: null, tankId: null };
    expect(fightView(f, null, null, env())).toBeNull();
  });

  it('a member tanks; the opponent by its band word', () => {
    const g = model();
    const f = { opponent: 'a black-robed orc', opponentWord: 'badly wounded', opponentMember: null, tank: 'Gibur', tankId: 2 };
    const v = fightView(f, g.get(2)!, 'Rasta', env())!;
    expect(v.tank).toMatchObject({ name: 'Gibur', numbers: '132/160' });
    expect(v.foe).toMatchObject({ name: 'a black-robed orc', word: 'badly wounded' });
    expect(v.foe.bar.color).toBe(GROUP_DARK.foe);
    expect(v.foe.bar.title).toBe('HP · badly wounded');
  });

  it('you tank (your own name, or no buffer): the opponent alone', () => {
    const f = { opponent: 'an orc', opponentWord: 'hurt', opponentMember: null, tank: 'rasta', tankId: null };
    const v = fightView(f, null, 'Rasta', env())!;
    expect(v.tank).toBeNull();
    expect(v.foe.bar.pct).toBe(58);
    expect(fightView({ ...f, tank: null }, null, 'Rasta', env())!.tank).toBeNull();
  });

  it('another buffer outside the group: its name only', () => {
    const f = { opponent: 'an orc', opponentWord: 'hurt', opponentMember: null, tank: 'Legolas', tankId: null };
    expect(fightView(f, null, 'Rasta', env())!.tank).toEqual({ name: 'Legolas', bar: null, numbers: '' });
  });
});

describe('GroupPane', () => {
  function setup() {
    const bus = new Bus();
    const settings = new SettingsStore({ factory: null, storage: null, win: null });
    const game = new GameState().attach(bus);
    const frames: (() => void)[] = [];
    const ctx = createPaneContext({ doc: document, bus, settings, game, requestFrame: (cb) => frames.push(cb), connState: () => 'playing' });
    const flush = () => {
      while (frames.length) frames.shift()!();
    };
    return { bus, settings, game, ctx, flush };
  }
  const place = (p: GroupPane, w: number, h: number) =>
    p.place({ rect: { x: 0, y: 0, w, h }, content: { x: 0, y: 0, w, h }, framed: false }, { w: 8, h: 16 });
  const set = [
    { id: 2, type: 'ally', name: 'Gibur', hp: 132, maxhp: 160 },
    { id: 3, type: 'ally', name: 'Taube', hp: 37, maxhp: 158, sanctuary: true },
  ];

  it("a player's name is a button while the map is shown: it asks the map to go with them, and says when it does", () => {
    const t = setup();
    const follow = new MapFollow();
    const asked: (number | null)[] = [];
    let shown = false;
    follow.attach({ follow: (id) => asked.push(id), shown: () => shown });
    const p = new GroupPane({ ...t.ctx, mapFollow: follow });
    place(p, 40, 8);
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: [...set, { id: 9, type: 'npc', name: 'a pony', label: 'MIN' }] });
    t.flush();
    const go = () => [...p.content.querySelectorAll<HTMLElement>('.wc-gp-go')];
    expect(go()).toHaveLength(0);
    expect(p.content.textContent).toContain('Gibur');
    shown = true;
    follow.changed();
    t.flush();
    // (Not the pony.)
    expect(go().map((b) => b.textContent)).toEqual(['Gibur', 'Taube']);
    expect(go()[0]!.tabIndex).toBe(-1);
    go()[0]!.click();
    follow.say({ id: 2, name: 'Gibur', color: 1 }, 'with');
    t.flush();
    expect(go().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    go()[0]!.click();
    expect(asked).toEqual([2, null]);
    p.dispose();
  });

  it('two-line rows, then one line when crowded, then the more row', () => {
    const t = setup();
    const p = new GroupPane(t.ctx);
    place(p, 40, 6);
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: set });
    t.flush();
    expect(p.content.querySelectorAll('.wc-gp-m2')).toHaveLength(2);
    place(p, 40, 3);
    t.flush();
    expect(p.content.querySelectorAll('.wc-gp-m1')).toHaveLength(2);
    place(p, 40, 1);
    t.flush();
    expect(p.content.querySelector('.wc-gp-over')!.textContent).toBe('↓ 2 more members');
    p.dispose();
  });

  it('the fight card is off by default; turned on, it comes and goes with the opponent', () => {
    const t = setup();
    const p = new GroupPane(t.ctx);
    place(p, 40, 10);
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: set });
    t.bus.emit('gmcp', { pkg: 'Char.Vitals', data: { buffer: 'Gibur', opponent: 'a black-robed orc', 'opponent-hits': 'hurt' } });
    t.flush();
    expect(p.content.querySelector('.wc-gp-fight, .wc-gp-fstrip')).toBeNull();
    // The tank is still marked in the list.
    expect(p.content.querySelector('[data-key="m2"] [data-tip-title="Tanking"]')).not.toBeNull();
    t.settings.update({ group: { fight: true } });
    t.flush();
    const zone = p.content.querySelector('.wc-gp-fight')!;
    expect(zone.querySelector('.wc-gp-fn')!.textContent).toBe('Gibur');
    expect(zone.querySelector('.wc-gp-fn.is-foe')!.textContent).toBe('a black-robed orc');
    // No divider between the card and the members (owner round 1).
    expect(p.content.querySelector('.wc-gp-sep')).toBeNull();
    // The tank is marked in the list too.
    expect(p.content.querySelector('[data-key="m2"] [data-tip-title="Tanking"]')).not.toBeNull();
    t.bus.emit('gmcp', { pkg: 'Char.Vitals', data: { opponent: null } });
    t.flush();
    expect(p.content.querySelector('.wc-gp-fight')).toBeNull();
    p.dispose();
  });

  it('you tank (buffer Nobody): the card is the opponent alone; the Fight card setting turns it off', () => {
    const t = setup();
    t.settings.update({ group: { fight: true } });
    const p = new GroupPane(t.ctx);
    place(p, 40, 10);
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: set });
    t.bus.emit('gmcp', { pkg: 'Char.Vitals', data: { buffer: 'Nobody', opponent: 'a large bat', 'opponent-hits': 'healthy' } });
    t.flush();
    const zone = p.content.querySelector('.wc-gp-fight')!;
    expect(zone.classList.contains('is-solo')).toBe(true);
    expect([...zone.querySelectorAll('.wc-gp-fn')].map((e) => e.textContent)).toEqual(['a large bat']);
    expect(zone.textContent).not.toContain('Nobody');
    expect(zone.querySelector('.wc-gp-vs')).toBeNull();
    // Nobody is not a tank in the list either.
    expect(p.content.querySelector('[data-tip-title="Tanking"]')).toBeNull();
    // Crowded (one line): the strip is the opponent alone too.
    place(p, 40, 3);
    t.flush();
    const strip = p.content.querySelector('.wc-gp-fstrip')!;
    expect(strip.classList.contains('is-solo')).toBe(true);
    expect(strip.textContent).toBe('a large bat');
    // The Fight card off: no card, no strip.
    t.settings.update({ group: { fight: false } });
    t.flush();
    expect(p.content.querySelector('.wc-gp-fight, .wc-gp-fstrip')).toBeNull();
    p.dispose();
  });

  it('bars are solid: no hatched estimate class', () => {
    const t = setup();
    const p = new GroupPane(t.ctx);
    place(p, 40, 10);
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: [{ id: 6, type: 'npc', name: 'a hungry warg', label: 'MIN', 'hp-string': 'wounded' }] });
    t.flush();
    expect(p.content.querySelectorAll('.wc-gp-fill').length).toBeGreaterThan(0);
    expect(p.content.querySelector('.is-est')).toBeNull();
    p.dispose();
  });

  it('tooltips on the bars and the sanctuary icon; colours follow the settings', () => {
    const t = setup();
    const p = new GroupPane(t.ctx);
    place(p, 40, 6);
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: set });
    t.flush();
    const hp = p.content.querySelector<HTMLElement>('[data-key="m3"] .wc-gp-bar[data-kind="hp"]')!;
    expect(hp.dataset.tipTitle).toBe('HP 37/158 · 23%');
    const sanct = p.content.querySelector<HTMLElement>('[data-key="m3"] [data-tip-title="Sanctuary"]')!;
    expect(sanct.dataset.tip).toBe('Glowing. Not cast by you, so the time is unknown.');
    const fill = () => p.content.querySelector<HTMLElement>('[data-key="m2"] .wc-gp-bar[data-kind="hp"] .wc-gp-fill')!.style.backgroundColor;
    const auto = fill();
    t.settings.update({ group: { colors: { hp: '#e0566a' } } });
    t.flush();
    expect(fill()).not.toBe(auto);
    expect(['#e0566a', 'rgb(224, 86, 106)']).toContain(fill());
    p.dispose();
  });

  it('away members: the room name or dimmed only', () => {
    const t = setup();
    const p = new GroupPane(t.ctx);
    place(p, 40, 6);
    t.bus.emit('gmcp', { pkg: 'Room.Info', data: { id: 100 } });
    t.bus.emit('gmcp', { pkg: 'Group.Set', data: [{ id: 2, type: 'ally', name: 'Gibur', mapid: 7, room: 'Prancing Pony' }] });
    t.flush();
    const row = () => p.content.querySelector('[data-key="m2"]')!;
    expect(row().classList.contains('is-away')).toBe(true);
    expect(row().querySelector('.wc-gp-where')!.textContent).toBe('Prancing Pony');
    t.settings.update({ group: { away: 'dim' } });
    t.flush();
    expect(row().classList.contains('is-away')).toBe(true);
    expect(row().querySelector('.wc-gp-where')).toBeNull();
    p.dispose();
  });
});
