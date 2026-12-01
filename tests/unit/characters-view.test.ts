// Stage 84 parts C and D (ADR 0180): what the Characters pages show of a
// record (src/characters/view.ts): the order, the slip, Rasta's stats
// columns, the age, the leads and the words.
import { describe, expect, it } from 'vitest';
import type { CharacterItem, CharacterSnapshot } from '../../src/gmcp/character-record';
import {
  ageSection,
  agoWords,
  heightShort,
  lifeLeads,
  orderCharacters,
  removeWords,
  ringOf,
  slipView,
  statRows,
  weightShort,
  whereLeads,
  whoLine,
} from '../../src/characters/view';

const st = (s: string) => Object.fromEntries(s.split(' ').map((p, i) => [['str', 'int', 'wis', 'dex', 'con', 'wil', 'per'][i]!, Number(p)])) as never;
const RASTA: CharacterSnapshot = {
  at: Date.UTC(2026, 10, 29, 15, 57),
  fullname: 'Rasta Fari',
  race: 'Orc',
  subrace: 'Tarkhnarb Orc',
  subclass: 'Champion',
  level: 74,
  age: { years: 58, months: 9, days: 19 },
  stats: { base: st('14 15 16 8 10 16 8'), rerolled: st('14 15 16 8 10 16 8'), current: st('16 16 16 11 12 16 8') },
  xp: 82669258,
  tp: 405815,
  toNext: { xp: 2330742, tp: 0 },
  height: 'four feet eleven',
  weight: 'eight stone and five pounds',
  alignment: 'totally corrupted by the Evilness of Morgoth',
  citizen: ['GoblinTown'],
  purse: { gold: 380, silver: 5, copper: 49 },
  warFame: { words: 'warlord', wp: 19 },
  played: { hours: 1674, at: 1 },
  room: { name: 'Orc Sleeping Warrens', area: 'Goblin-town', at: 1 },
  rent: { room: 'Orc Sleeping Warrens', area: 'Goblin-town', perDay: { gold: 16, silver: 5, copper: 50 }, lasts: 'ten months', at: 1 },
};
const item = (name: string, snap: Partial<CharacterSnapshot>): CharacterItem => ({ name, snap: { at: 0, ...snap }, notes: { text: '', at: 0 }, timeline: [] });
const col = (k: 'base' | 'rerolled' | 'trained' | 'age' | 'current') => statRows(RASTA).map((r) => r[k]);

describe("Rasta's stats columns (spec §5)", () => {
  it('BASE, AGE, TRAINED and CURRENT as the game gave them', () => {
    expect(col('base')).toEqual(['14', '15', '16', '8', '10', '16', '8']);
    expect(col('rerolled')).toEqual(['14', '15', '16', '8', '10', '16', '8']);
    expect(col('age')).toEqual(['+1.0', '+1.0', '·', '+0.3', '+1.0', '+1.0', '+0.3']);
    expect(col('trained')).toEqual(['+1.0', '·', '·', '+2.7', '+1.0', '−1.0', '−0.3']);
    expect(col('current')).toEqual(['16', '16', '16', '11', '12', '16', '8']);
    expect(statRows(RASTA).map((r) => r.trainedMoved)).toEqual([true, false, false, true, true, true, true]);
  });
  it('without %B/%b those columns are "—", and TRAINED too (nothing to train from)', () => {
    const s = { ...RASTA, stats: { current: RASTA.stats!.current! } };
    expect(statRows(s).map((r) => r.base)).toEqual(Array(7).fill('—'));
    expect(statRows(s).map((r) => r.trained)).toEqual(Array(7).fill('—'));
    expect(statRows({ at: 0 }).every((r) => r.current === '—' && r.age === '—')).toBe(true);
  });
});

describe('the age, the head, the ring', () => {
  it('2nd age · 3rd at 64, the modifiers green and red', () => {
    const a = ageSection(RASTA)!;
    expect([a.phase, a.next, a.index]).toEqual(['2nd age', '3rd at 64', 1]);
    expect(a.mods!.points.map((m) => [m.text, m.dir])).toEqual([['+13', 'up'], ['−1', 'down'], ['+7', 'up']]);
    expect(a.mods!.regen.map((m) => m.text)).toEqual(['+1.3', '+2.4', '+2.3']);
  });
  it('the who line and the ring', () => {
    expect(whoLine(RASTA)).toBe('Tarkhnarb orc · Champion');
    expect(whoLine({ ...RASTA, sex: 'male' })).toBe('male Tarkhnarb orc · Champion');
    const r = ringOf(RASTA)!;
    expect(r.level).toBe(74);
    expect(r.tp).toBe(1);
    expect(r.xp).toBeGreaterThan(0);
    expect(r.xp).toBeLessThan(1);
    expect(ringOf({ at: 0 })).toBeNull();
  });
});

describe('the leads', () => {
  const life = Object.fromEntries(lifeLeads(RASTA).map((l) => [l.key, l]));
  it('alignment first, evil reddish; citizen as %c words; MUME words back to figures', () => {
    expect(lifeLeads(RASTA)[0]!.key).toBe('alignment');
    expect(life.alignment!.tone).toBe('evil');
    expect(life.citizen!.value).toEqual({ kind: 'text', text: 'GoblinTown' });
    expect(life.size!.value).toEqual({ kind: 'text', text: '4′11″ · 8 st 5 lb' });
    expect(life.fame!.value).toEqual({ kind: 'text', text: 'warlord · 19 wp' });
  });
  it("Played: MUME's words when known (the hours as a tooltip), else the hours; never converted", () => {
    expect(life.played!.value).toEqual({ kind: 'text', text: '1,674 hours' });
    expect(life.played!.title).toBeUndefined();
    const both = Object.fromEntries(lifeLeads({ ...RASTA, played: { hours: 1674, text: '2 months, 8 days, 21 hours', at: 1 } }).map((l) => [l.key, l]));
    expect(both.played!.value).toEqual({ kind: 'text', text: '2 months, 8 days, 21 hours' });
    expect(both.played!.title).toBe('1,674 hours');
  });
  it('whereabouts and the missing', () => {
    const w = Object.fromEntries(whereLeads(RASTA).map((l) => [l.key, l.value]));
    expect(w.rented).toEqual({ kind: 'text', text: 'Orc Sleeping Warrens, Goblin-town' });
    expect(w.perday).toEqual({ kind: 'purse', purse: { gold: 16, silver: 5, copper: 50 } });
    expect(whereLeads({ at: 0 }).every((l) => l.value.kind === 'none')).toBe(true);
  });
  it('height and weight words', () => {
    expect(heightShort('five feet')).toBe('5′0″');
    expect(weightShort('ninety-seven pounds')).toBe('97 lb');
    expect(weightShort('twelve stone')).toBe('12 st');
    expect(heightShort('6′2″')).toBe('6′2″');
  });
});

describe('the overview', () => {
  it('level, highest first, then the name; no level last', () => {
    const l = orderCharacters([item('Brokkr', { level: 56 }), item('Anon', {}), item('Azrubel', { level: 67 }), item('Aldo', { level: 56 })]);
    expect(l.map((i) => i.name)).toEqual(['Azrubel', 'Aldo', 'Brokkr', 'Anon']);
  });
  it("Rasta's slip", () => {
    const v = slipView({ name: 'Rasta', snap: RASTA, notes: { text: '', at: 0 }, timeline: [] }, RASTA.at + 3_600_000);
    expect(v.line).toBe('Tarkhnarb orc · 58, 2nd age');
    expect(v.strip.map((c) => c.value)).toEqual(['16', '16', '16', '11', '12', '16', '8']);
    expect(v.played).toBe('played 1 h ago');
    expect(v.place).toBe('Goblin-town');
  });
  it('the ago words', () => {
    const now = new Date(2026, 10, 29, 17, 0).getTime();
    expect(agoWords(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(agoWords(now - 3 * 86_400_000, now)).toBe('3 days ago');
    expect(agoWords(new Date(2026, 10, 19, 12).getTime(), now)).toBe('19 Nov');
  });
  it('the remove question', () => {
    expect(removeWords('Rasta')).toBe(
      'Remove Rasta from your characters? The notes and the timeline go. Your runs stay in History. Rasta comes back if you play it again while logged in.',
    );
  });
});
