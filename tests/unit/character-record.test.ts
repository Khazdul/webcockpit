// Stage 84 parts A and B (ADR 0180): the character record's merge, decode,
// timeline rules, rent lines and write moments.
import { describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import type { Line } from '../../src/core/types';
import { characterSpec } from '../../src/cloud/sync/items';
import {
  CHANGE_GAP_MS,
  type CharacterItem,
  type CharacterSnapshot,
  CharacterCollector,
  type CharacterStorePort,
  RentReader,
  TIMELINE_MAX,
  type TimelineEntry,
  WRITE_GAP_MS,
  buildSnapshot,
  characterFields,
  deriveTimeline,
  heightWords,
  localDay,
  mergeCharacter,
  mergeTimeline,
  parsePlayedLine,
  parseRentLine,
  trainedOf,
  weightWords,
  withSnapshot,
} from '../../src/gmcp/character-record';
import { INFO_SEPARATOR, parsePollAnswer, pollFormat } from '../../src/gmcp/info-answer';
import { GameState } from '../../src/gmcp/state';
import { FakeScheduler } from '../../src/script/engine/timers';
import { ANSWER_FIELDS, ANSWER_VITALS } from '../fixtures/info-poll-answer';
import { NOT_RENT_LINES, RENT_SAMPLES } from '../fixtures/rent-lines';

const RASTA_B = 'Str:14 Int:15 Wis:16 Dex:8 Con:10 Wil:16 Per:8';
const RASTA_G = 'Str:16 Int:16 Wis:16 Dex:11 Con:12 Wil:16 Per:8';
const st = (s: string) => Object.fromEntries(s.split(' ').map((p) => [p.split(':')[0]!.toLowerCase(), Number(p.split(':')[1])])) as Record<'str' | 'int' | 'wis' | 'dex' | 'con' | 'wil' | 'per', number>;

/** Rasta's fields of 2026-11-29 in the poll's order (ANSWER_FIELDS with his age and %G). */
function rastaFields(o: { level?: string; years?: string; g?: string; citizen?: string; fame?: string; alignment?: string } = {}): string[] {
  const f = [...ANSWER_FIELDS];
  f[0] = o.level ?? '74';
  f[12] = o.g ?? RASTA_G;
  f[13] = o.years ?? '58';
  f[14] = '9';
  f[15] = '19';
  if (o.alignment) f[20] = o.alignment;
  f[21] = o.citizen ?? 'GoblinTown';
  if (o.fame) f[23] = o.fame;
  return f;
}

/** A login poll's answer text (between the sentinels). */
const loginAnswer = (fields = rastaFields(), base = RASTA_B, rerolled = RASTA_B, played = '1674'): string[] => [[...fields, ...ANSWER_VITALS, base, rerolled, played].join(INFO_SEPARATOR) + INFO_SEPARATOR];
const laterAnswer = (fields = rastaFields()): string[] => [[...fields, ...ANSWER_VITALS].join(INFO_SEPARATOR) + INFO_SEPARATOR];

describe('the login poll form (part A: %B, %b and %P)', () => {
  it('the login format asks them after the vitals, before %f', () => {
    expect(pollFormat(true)).toBe(`${pollFormat().slice(0, -' | %f'.length)} | %B | %b | %P | %f`);
  });
  it('reads %B, %b and %P after the vitals; a later poll has none', () => {
    const a = parsePollAnswer(loginAnswer())!;
    // %P measured live 2026-11-29: `[1674]` (whole hours, no comma); a comma is read too.
    expect(a.login).toEqual({ base: st(RASTA_B), rerolled: st(RASTA_B), playedHours: 1674 });
    expect(parsePollAnswer(loginAnswer(undefined, RASTA_B, RASTA_B, '1,674'))!.login?.playedHours).toBe(1674);
    expect(a.info.abilities.dex.unaffected).toBe(11);
    expect(a.vitals.hp).toBe(357);
    expect(parsePollAnswer(laterAnswer())!.login).toBeUndefined();
  });
  it('an unreadable login field is null, the rest kept; a count between the forms is no answer', () => {
    const a = parsePollAnswer(loginAnswer(rastaFields(), 'nonsense', RASTA_B, 'many'))!;
    expect(a.login).toEqual({ base: null, rerolled: st(RASTA_B), playedHours: null });
    expect(parsePollAnswer([[...rastaFields(), ...ANSWER_VITALS, RASTA_B].join(INFO_SEPARATOR) + INFO_SEPARATOR])).toBeNull();
  });
});

const snap = (o: Partial<CharacterSnapshot> = {}): CharacterSnapshot => ({ at: 1000, race: 'Orc', subrace: 'Tarkhnarb Orc', level: 74, age: { years: 58, months: 9, days: 19 }, ...o });
const item = (o: Partial<CharacterItem> = {}): CharacterItem => ({ name: 'Rasta', snap: snap(), notes: { text: '', at: 0 }, timeline: [], ...o });
const entry = (key: string, at: number, text = key): TimelineEntry => ({ key, at, kind: 'level', text });

describe('merge (ADR 0180 point 2)', () => {
  it('the snapshot and the notes each by their newest at, so neither overwrites the other', () => {
    const local = item({ snap: snap({ at: 5000, level: 75 }), notes: { text: 'old note', at: 100 } });
    const remote = item({ snap: snap({ at: 4000, level: 74 }), notes: { text: 'typed on the phone', at: 6000 } });
    const m = mergeCharacter(local, remote);
    expect(m.snap.level).toBe(75);
    expect(m.notes.text).toBe('typed on the phone');
    // A tie goes to the pulled side.
    expect(mergeCharacter(item({ notes: { text: 'a', at: 1 } }), item({ notes: { text: 'b', at: 1 } })).notes.text).toBe('b');
  });
  it('the timeline is the union by key, the newest at winning a key, newest first, 200 kept', () => {
    const a = [entry('level:74', 300), entry('first', 100)];
    const b = [entry('rent:2026-11-29', 400, 'late'), entry('first', 100), entry('rent:2026-11-29', 350, 'early')];
    expect(mergeTimeline(a, b).map((e) => [e.key, e.text])).toEqual([
      ['rent:2026-11-29', 'late'],
      ['level:74', 'level:74'],
      ['first', 'first'],
    ]);
    const many = Array.from({ length: 250 }, (_, i) => entry(`k${i}`, i));
    const m = mergeTimeline(many, []);
    expect(m).toHaveLength(TIMELINE_MAX);
    expect(m[0]!.key).toBe('k249');
    expect(m.at(-1)!.key).toBe('k50');
  });
  it("the kind's merge goes through the same rule", () => {
    const m = characterSpec.merge!(item({ notes: { text: 'mine', at: 9 } }) as never, item({ snap: snap({ at: 2000 }), notes: { text: 'theirs', at: 1 } }) as never) as unknown as CharacterItem;
    expect(m.notes.text).toBe('mine');
    expect(m.snap.at).toBe(2000);
  });
});

describe('decode', () => {
  it('reads a v1 body, refuses a newer v, and needs a name, a snapshot time and notes', () => {
    const body = { v: 1, ...item({ timeline: [entry('first', 1)] }) };
    expect(characterSpec.decode(body)).toEqual({ ok: true, body: item({ timeline: [entry('first', 1)] }) });
    expect(characterSpec.decode({ ...body, v: 2 })).toEqual({ ok: false, why: 'newer' });
    expect(characterSpec.decode({ ...body, name: '' }).ok).toBe(false);
    expect(characterSpec.decode({ ...body, snap: { level: 3 } }).ok).toBe(false);
    expect(characterSpec.decode({ ...body, notes: { text: 'x'.repeat(4001), at: 1 } }).ok).toBe(false);
    expect(characterSpec.key(item() as never)).toBe('rasta');
    // Accented names are names (a player's Endlîng and Râada were dropped by an ASCII-only check).
    for (const name of ['Endlîng', 'Râada']) {
      expect(characterSpec.decode({ ...body, name })).toEqual({ ok: true, body: { ...item({ timeline: [entry('first', 1)] }), name } });
      expect(characterFields({ ...item(), name })?.name).toBe(name);
    }
    expect(characterSpec.key({ ...item(), name: 'Endlîng' } as never)).toBe('endlîng');
    for (const name of ['Rasta1', 'two words', 'x'.repeat(33)]) expect(characterSpec.decode({ ...body, name }).ok).toBe(false);
  });
  it('drops a snapshot field or a timeline entry of a wrong form, keeps the rest, and sorts the timeline', () => {
    const it = characterFields({
      ...item(),
      snap: { at: 5, level: -1, race: 'Orc', stats: { base: { str: 1 }, current: st(RASTA_G) }, purse: { gold: 1, silver: 2, copper: 3 }, sex: 'other' },
      timeline: [entry('a', 1), { key: 'b', at: 2, kind: 'nonsense', text: 'b' }, entry('c', 3)],
    })!;
    expect(it.snap).toEqual({ at: 5, race: 'Orc', stats: { current: st(RASTA_G) }, purse: { gold: 1, silver: 2, copper: 3 } });
    expect(it.timeline.map((e) => e.key)).toEqual(['c', 'a']);
  });
});

describe('the timeline rules (spec §2)', () => {
  const day = localDay(1000);
  it('first: level and years', () => {
    expect(deriveTimeline(null, snap({ level: 71, age: { years: 57, months: 0, days: 0 } }))).toEqual([
      { key: 'first', at: 1000, kind: 'first', text: 'First seen by MUME Cockpit, level 71, 57 years old' },
    ]);
    expect(deriveTimeline(null, { at: 1 })[0]!.text).toBe('First seen by MUME Cockpit');
  });
  it('level, phase, citizen, fame and alignment', () => {
    const prev = snap({ level: 73, age: { years: 63, months: 11, days: 29 }, citizen: ['GoblinTown'], warFame: { words: 'warlord', wp: 16 }, alignment: 'evil' });
    const next = snap({ level: 74, age: { years: 64, months: 0, days: 1 }, citizen: ['Tharbad'], warFame: { words: 'conqueror', wp: 17 }, alignment: 'totally corrupted by the Evilness of Morgoth' });
    expect(deriveTimeline(prev, next).map((e) => [e.kind, e.key, e.text])).toEqual([
      ['level', 'level:74', 'Reached level 74'],
      ['phase', 'phase:3', 'Entered the 3rd age'],
      ['citizen', `citizen:+tharbad:${day}`, 'Became a citizen of Tharbad'],
      ['citizen', `citizen:-goblintown:${day}`, 'No longer welcome in GoblinTown'],
      ['fame', 'fame:conqueror', 'War fame: “conqueror” (17 wp)'],
      ['alignment', 'alignment:totally corrupted by the Evilness of Morgoth', 'Alignment: totally corrupted by the Evilness of Morgoth'],
    ]);
    expect(deriveTimeline(prev, { ...prev, at: 2000 })).toEqual([]);
  });
  it('reroll: %b changed and %B not; trained: TRAINED up by one while %b stands still', () => {
    const base = st(RASTA_B);
    const prev = snap({ stats: { base, rerolled: base, current: st(RASTA_G) } });
    const rerolled = { ...base, str: 15, dex: 9 };
    expect(deriveTimeline(prev, snap({ stats: { base, rerolled, current: st(RASTA_G) } })).map((e) => [e.key, e.text])).toEqual([[`reroll:${day}`, 'Rerolled: Str 14→15, Dex 8→9']]);
    // TRAINED for Rasta (the stage file's numbers) and one point of dexterity trained.
    expect(trainedOf(prev)).toEqual({ str: 15, int: 15, wis: 16, dex: 11, con: 11, wil: 15, per: 8 });
    const trained = snap({ stats: { base, rerolled: base, current: { ...st(RASTA_G), dex: 12 } } });
    expect(deriveTimeline(prev, trained).map((e) => [e.key, e.text])).toEqual([['trained:dex:12', 'Dexterity trained up to 12']]);
    // A reroll explains its own change: no trained entry with it; a fall is no entry.
    expect(deriveTimeline(prev, snap({ stats: { base, rerolled, current: { ...st(RASTA_G), str: 17 } } })).map((e) => e.kind)).toEqual(['reroll']);
    expect(deriveTimeline(prev, snap({ stats: { base, rerolled: base, current: { ...st(RASTA_G), dex: 10 } } }))).toEqual([]);
  });
  it('rent: one per day, the latest text kept', () => {
    const rent = { room: 'Orc Sleeping Warrens', area: 'Goblin-town', perDay: { gold: 16, silver: 5, copper: 50 }, lasts: 'ten months', at: 1000 };
    expect(deriveTimeline(snap(), snap({ rent }), { rent: true })).toEqual([{ key: `rent:${day}`, at: 1000, kind: 'rent', text: 'Rented at the Orc Sleeping Warrens, Goblin-town' }]);
    expect(deriveTimeline(snap(), snap({ rent: { ...rent, room: 'The Prancing Pony', area: undefined as never } }), { rent: true })[0]!.text).toBe('Rented at The Prancing Pony');
    expect(deriveTimeline(snap(), snap({ rent: { ...rent, camp: true } }), { rent: true })[0]!.text).toBe('Camped at the Orc Sleeping Warrens, Goblin-town');
    expect(deriveTimeline(snap(), snap({ rent }))).toEqual([]);
    const first = withSnapshot(null, 'Rasta', snap({ rent }), { rent: true });
    const again = withSnapshot(first, 'Rasta', snap({ at: 2000, rent: { ...rent, room: 'Hall', at: 2000 } }), { rent: true });
    expect(again.timeline.filter((e) => e.kind === 'rent').map((e) => e.text)).toEqual(['Rented at the Hall, Goblin-town']);
  });
  it('a write keeps the fields the new snapshot lacks and never the notes', () => {
    const cur = withSnapshot(null, 'Rasta', snap({ stats: { base: st(RASTA_B) }, purse: { gold: 1, silver: 0, copper: 0 } }));
    const next = withSnapshot({ ...cur, notes: { text: 'mine', at: 7 } }, 'Rasta', { at: 3000, stats: { current: st(RASTA_G) } });
    expect(next.snap).toMatchObject({ at: 3000, level: 74, purse: { gold: 1 }, stats: { base: st(RASTA_B), current: st(RASTA_G) } });
    expect(next.notes.text).toBe('mine');
    expect(next.timeline.map((e) => e.key)).toEqual(['first']);
  });
});

describe('the rent lines (part A, tests/fixtures/rent-lines.ts)', () => {
  const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');
  for (const s of RENT_SAMPLES) {
    it(s.from, () => {
      const r = new RentReader();
      let got = null;
      for (const l of s.lines) got = r.line(strip(l)) ?? got;
      got = got ?? r.line('oO>', true);
      expect(got).toEqual(s.rent);
    });
  }
  it('the coloured form reads the same', () => {
    expect(parseRentLine(RENT_SAMPLES[0]!.lines[0]!)).toEqual({ kind: 'cost', perDay: { gold: 16, silver: 5, copper: 50 }, keeper: 'Takhr the orkish warden', camp: false });
  });
  it("a shop's price and a player's words are no rent", () => {
    const r = new RentReader();
    expect(parseRentLine(NOT_RENT_LINES[0]!)).toBeNull();
    expect(parseRentLine(NOT_RENT_LINES[1]!)).toBeNull();
    for (const l of NOT_RENT_LINES) expect(r.line(l)).toBeNull();
    // Another keeper's storing is not the quoting player's.
    expect(r.line('Takhr the orkish warden stores your equipment in a private niche.')).toBeNull();
  });
  it('an offer is dropped at the prompt', () => {
    const r = new RentReader();
    r.line(RENT_SAMPLES[1]!.lines[0]!);
    r.line('oO>', true);
    expect(r.line(RENT_SAMPLES[1]!.lines[2]!)).toBeNull();
  });
});

describe('the words', () => {
  it('played, height and weight as MUME words them', () => {
    expect(parsePlayedLine('You have played 2 months, 8 days, and 20 hours (real time). Session: 3 mins.')).toBe('2 months, 8 days, and 20 hours');
    expect(parsePlayedLine('You have played the flute.')).toBeNull();
    expect(heightWords({ feet: 4, inches: 11 })).toBe('four feet eleven');
    expect(heightWords({ feet: 6, inches: 0 })).toBe('six feet');
    expect(weightWords({ stone: 8, pounds: 5 })).toBe('eight stone and five pounds');
    expect(weightWords({ stone: 0, pounds: 95 })).toBe('ninety-five pounds');
  });
  it('a snapshot from the game state: nothing invented', () => {
    const s = buildSnapshot({
      at: 7,
      fullname: null,
      statusVars: new Map<string, unknown>([['race', 'Orc'], ['subrace', 'Tarkhnarb Orc'], ['subclass', 'Champion'], ['next-level-xp', 85_000_000], ['next-level-tp', 205_300]]),
      xp: 82_669_258,
      tp: 405_815,
      sex: null,
      answer: null,
      login: null,
      played: null,
      room: null,
      rent: null,
    });
    expect(s).toEqual({ at: 7, race: 'Orc', subrace: 'Tarkhnarb Orc', subclass: 'Champion', level: 74, xp: 82_669_258, tp: 405_815, toNext: { xp: 2_330_742, tp: 0 } });
  });
});

// ------------------------------------------------------------ collection

class MemoryStore implements CharacterStorePort {
  readonly rows = new Map<string, CharacterItem>();
  writes = 0;
  async get(key: string) {
    return this.rows.get(key) ?? null;
  }
  async update(key: string, fn: (cur: CharacterItem | null) => CharacterItem) {
    const next = fn(this.rows.get(key) ?? null);
    this.rows.set(key, next);
    this.writes++;
    return next;
  }
}

const line = (text: string, prompt = false): Line => ({ text, runs: [], tags: [], prompt, raw: text, ts: 0 });

function rig(o: { enabled?: boolean } = {}) {
  let t = Date.UTC(2026, 10, 29, 15, 57);
  const sched = new FakeScheduler();
  const bus = new Bus();
  const game = new GameState({ now: () => t, storage: null }).attach(bus);
  const store = new MemoryStore();
  const c = new CharacterCollector({ bus, game, store, now: () => t, scheduler: sched, enabled: () => o.enabled ?? true });
  const advance = async (ms: number) => {
    t += ms;
    sched.advance(ms);
    await c.settled();
  };
  const gmcp = (pkg: string, data: unknown) => bus.emit('gmcp', { pkg, data });
  const enter = (replay = false) => {
    bus.emit('conn.state', { state: 'connecting', prev: 'idle' });
    bus.emit('conn.state', { state: 'playing', prev: 'login', ...(replay ? { replay: true as const } : {}) });
    gmcp('Char.Name', { name: 'Rasta', fullname: 'Rasta Fari' });
    gmcp('Char.StatusVars', { race: 'Orc', subrace: 'Tarkhnarb Orc', subclass: 'Champion', level: 74 });
    gmcp('Char.Vitals', { xp: 82_669_258, tp: 405_815 });
    gmcp('Room.Info', { name: 'Orc Sleeping Warrens', area: 'Goblin-town', id: 15653542 });
  };
  const poll = (lines: string[]) => game.applyPoll(parsePollAnswer(lines)!, null);
  const lose = () => bus.emit('conn.state', { state: 'disconnected', prev: 'playing' });
  return { bus, game, store, advance, enter, poll, lose, text: (s: string, p = false) => bus.emit('text.line', line(s, p)), sent: (s: string) => bus.emit('cmd.sent', { text: s, ts: t }) };
}

describe('the write moments (spec §2, an injected clock)', () => {
  it('the login poll writes the first snapshot after the 2 s debounce: %B, %b, %G, age, purse, room', async () => {
    const r = rig();
    r.enter();
    r.poll(loginAnswer());
    expect(r.store.writes).toBe(0);
    await r.advance(WRITE_GAP_MS - 1);
    expect(r.store.writes).toBe(1);
    const rec = r.store.rows.get('rasta')!;
    expect(rec.name).toBe('Rasta');
    expect(rec.snap).toMatchObject({
      fullname: 'Rasta Fari',
      subclass: 'Champion',
      level: 74,
      age: { years: 58, months: 9, days: 19 },
      stats: { base: st(RASTA_B), rerolled: st(RASTA_B), current: st(RASTA_G) },
      purse: { gold: 380, silver: 5, copper: 49 },
      played: { hours: 1674 },
      room: { name: 'Orc Sleeping Warrens', area: 'Goblin-town', id: 15653542 },
      height: 'four feet eleven',
      weight: 'eight stone and five pounds',
      citizen: ['GoblinTown'],
      warFame: { words: 'warlord', wp: 19 },
    });
    expect(rec.timeline.map((e) => e.text)).toEqual(['First seen by MUME Cockpit, level 74, 58 years old']);
  });
  it('a later change: at most once per 5 minutes, the change inside them written when they end', async () => {
    const r = rig();
    r.enter();
    r.poll(loginAnswer());
    await r.advance(WRITE_GAP_MS);
    // The same answer again: nothing recorded changed.
    r.poll(laterAnswer());
    await r.advance(CHANGE_GAP_MS);
    expect(r.store.writes).toBe(1);
    r.poll(laterAnswer(rastaFields({ level: '75' })));
    await r.advance(0);
    expect(r.store.writes).toBe(2);
    await r.advance(1000);
    r.poll(laterAnswer(rastaFields({ level: '76' })));
    await r.advance(CHANGE_GAP_MS - 2000);
    expect(r.store.writes).toBe(2);
    await r.advance(1000);
    expect(r.store.writes).toBe(3);
    expect(r.store.rows.get('rasta')!.timeline.map((e) => e.key)).toEqual(['level:76', 'level:75', 'first']);
  });
  it('a rent is written at once (within the 2 s gap), with its timeline entry; the lost link writes the room', async () => {
    const r = rig();
    r.enter();
    r.poll(loginAnswer());
    await r.advance(0);
    await r.advance(10_000);
    for (const l of RENT_SAMPLES[0]!.lines) r.text(l.replace(/\x1b\[[0-9;]*m/g, ''));
    await r.advance(0);
    expect(r.store.writes).toBe(2);
    const rec = r.store.rows.get('rasta')!;
    expect(rec.snap.rent).toMatchObject({ room: 'Orc Sleeping Warrens', area: 'Goblin-town', perDay: { gold: 16, silver: 5, copper: 50 }, lasts: 'ten months' });
    expect(rec.timeline[0]!.text).toBe('Rented at the Orc Sleeping Warrens, Goblin-town');
    r.lose();
    await r.advance(0);
    expect(r.store.writes).toBe(3);
  });
  it('quit and a lost connection write at once, even before the login poll answered', async () => {
    const r = rig();
    r.enter();
    r.sent('quit');
    await r.advance(0);
    expect(r.store.writes).toBe(1);
    expect(r.store.rows.get('rasta')!.snap).toMatchObject({ level: 74, room: { name: 'Orc Sleeping Warrens' } });
    r.lose();
    await r.advance(0);
    // The draft went with the quit's write; nothing changed since.
    expect(r.store.writes).toBe(1);
  });
  it('another character: the one left is written, the new one starts its own record', async () => {
    const r = rig();
    r.enter();
    r.poll(loginAnswer());
    await r.advance(WRITE_GAP_MS);
    r.bus.emit('gmcp', { pkg: 'Char.Name', data: { name: 'Gittan', fullname: 'Gittan the Elf' } });
    await r.advance(0);
    expect(r.store.writes).toBe(2);
    r.lose();
    await r.advance(0);
    expect([...r.store.rows.keys()].sort()).toEqual(['gittan', 'rasta']);
  });
  it('logged out (the device space) and in a replay nothing is collected', async () => {
    const out = rig({ enabled: false });
    out.enter();
    out.poll(loginAnswer());
    await out.advance(CHANGE_GAP_MS);
    out.lose();
    await out.advance(0);
    expect(out.store.writes).toBe(0);
    const replay = rig();
    replay.enter(true);
    replay.poll(loginAnswer());
    await replay.advance(CHANGE_GAP_MS);
    replay.lose();
    await replay.advance(0);
    expect(replay.store.writes).toBe(0);
  });
  it("the sex bridge: the record's sex seeds the game's, and the game's sex is written", async () => {
    const r = rig();
    r.store.rows.set('rasta', withSnapshot(null, 'Rasta', snap({ sex: 'male' })));
    r.enter();
    await r.advance(0);
    expect(r.game.sex).toBe('male');
    const g = rig();
    g.enter();
    g.game.applySex('female');
    g.poll(loginAnswer());
    await g.advance(WRITE_GAP_MS);
    expect(g.store.rows.get('rasta')!.snap.sex).toBe('female');
  });
  it("GMCP's sex wins over the record's seed, and is written (stage 104)", async () => {
    const r = rig();
    r.store.rows.set('rasta', withSnapshot(null, 'Rasta', snap({ sex: 'female' })));
    r.enter();
    r.bus.emit('gmcp', { pkg: 'Char.StatusVars', data: { sex: 'male' } });
    await r.advance(0);
    expect(r.game.sex).toBe('male');
    r.poll(loginAnswer());
    await r.advance(WRITE_GAP_MS);
    expect(r.store.rows.get('rasta')!.snap.sex).toBe('male');
  });
});
