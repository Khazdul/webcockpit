import { describe, expect, it } from 'vitest';
import { LOAD_FLAGS, MOB_FLAGS } from '../../src/map/model';
import { FLAGS, type Flag, SAYS, badgesOf } from '../../src/map/signs';

const mob = (...f: string[]): number => f.reduce((n, k) => n | (1 << (MOB_FLAGS as readonly string[]).indexOf(k)), 0);
const load = (...f: string[]): number => f.reduce((n, k) => n | (1 << (LOAD_FLAGS as readonly string[]).indexOf(k)), 0);
const named = (m: number, l: number): Flag[] => badgesOf(m, l).map((i) => FLAGS[i]!);

describe("the map's signs", () => {
  it('has one for every mark of the map', () => {
    expect([...FLAGS].sort()).toEqual([...MOB_FLAGS, ...LOAD_FLAGS].sort());
    expect(new Set(FLAGS.map((f) => SAYS[f])).size).toBe(FLAGS.length);
  });
  it('says the most telling first, and nothing twice', () => {
    expect(named(mob('shop', 'weapon_shop', 'quest_mob'), load('water'))).toEqual(['weapon_shop', 'water', 'quest_mob']);
    expect(named(mob('guild', 'mage_guild'), 0)).toEqual(['mage_guild']);
    expect(named(mob('aggressive_mob', 'elite_mob', 'super_mob'), load('deathtrap', 'herb'))).toEqual(['deathtrap', 'super_mob', 'herb']);
    expect(named(mob('shop'), 0)).toEqual(['shop']);
    expect(named(0, 0)).toEqual([]);
  });
});
