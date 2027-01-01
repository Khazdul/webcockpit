// Stage 109 session 6a (ADR 0220): the player's own notes on rooms as the
// account keeps them. The merge's laws on generated records (ties in `at`,
// fields and pins this client does not know, clocks that are wrong, a note
// changed in one place and deleted in another, more than the limits), what
// is read and refused, and the store on IndexedDB.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { canonicalJson } from '../../src/core/canonical-json';
import { STORE, idbDone, idbRequest, openWebcockpitDb } from '../../src/core/db';
import { noteSynced, onStored } from '../../src/core/store-events';
import {
  GONE_MAX, type GoneNote, MAP_NOTES_KEY, type MapNote, type MapNotesDoc, NOTES_MAX, emptyMapNotes, mapNotesFields, mergeMapNotes, nextAt, parseMapNotes, tidyGone,
} from '../../src/map/map-notes';
import { MapNotes, newNoteUid, noteText } from '../../src/map/map-notes-store';
import { NOTE_MAX, PIN_COLOR, type RoomKey } from '../../src/map/own-notes';
import { prng } from './cloud-sync-model';

const NOW = Date.UTC(2026, 11, 26, 12);
const YEAR = 365 * 86_400_000;
const key = (n: number, server = 0): RoomKey => ({ server, hash: 100 + n, name: `Room ${n}`, x: n, y: -n, z: 0 });
const note = (uid: string, at: number, o: Partial<MapNote> & Record<string, unknown> = {}): MapNote => ({ ...key(1), uid, at, text: `t ${uid}`, pin: 'note', color: PIN_COLOR.note, ...o });
const doc = (notes: MapNote[], gone: GoneNote[] = []): MapNotesDoc => mergeMapNotes({ notes, gone }, emptyMapNotes());

/** A record as some client could have written it; few uids and times, so that they meet. */
function anyDoc(rnd: () => number): MapNotesDoc {
  const int = (n: number): number => Math.floor(rnd() * n);
  const notes: MapNote[] = [];
  const gone: GoneNote[] = [];
  for (let i = int(9); i > 0; i--) {
    const uid = `n${int(6)}`;
    const at = [1, 2, 3, NOW, NOW + 5 * YEAR, Number.MAX_SAFE_INTEGER][int(6)]!;
    if (rnd() < 0.35) gone.push([uid, at]);
    else notes.push(note(uid, at, { text: `text ${int(3)}`, pin: ['note', 'star', 'dragon'][int(3)]!, ...(rnd() < 0.3 ? { size: int(3), more: { a: [int(2)] } } : {}) }));
  }
  return mergeMapNotes({ notes, gone, ...(rnd() < 0.3 ? { groups: [int(3)] } : {}), ...(rnd() < 0.2 ? { order: `o${int(3)}` } : {}) } as MapNotesDoc, emptyMapNotes());
}
const json = (d: MapNotesDoc): string => canonicalJson(d);

describe('the merge', () => {
  it('is commutative, associative and idempotent, and each uid is in it once', () => {
    let ties = 0;
    for (let seed = 1; seed <= 4000; seed++) {
      const rnd = prng(seed);
      const [a, b, c] = [anyDoc(rnd), anyDoc(rnd), anyDoc(rnd)];
      const ab = mergeMapNotes(a, b);
      expect(json(mergeMapNotes(b, a)), `seed ${seed}`).toBe(json(ab));
      expect(json(mergeMapNotes(ab, c)), `seed ${seed}`).toBe(json(mergeMapNotes(a, mergeMapNotes(b, c))));
      expect(json(mergeMapNotes(a, a)), `seed ${seed}`).toBe(json(a));
      expect(json(mergeMapNotes(ab, b)), `seed ${seed}`).toBe(json(ab));
      const uids = [...ab.notes.map((n) => n.uid), ...ab.gone.map(([u]) => u)];
      expect(new Set(uids).size).toBe(uids.length);
      expect(new Set(uids)).toEqual(new Set([...a.notes, ...b.notes].map((n) => n.uid).concat([...a.gone, ...b.gone].map(([u]) => u))));
      // Reading it is not a change (what the hashes rest on).
      expect(json(mapNotesFields(JSON.parse(json(ab)))!)).toBe(json(ab));
      ties += a.notes.filter((n) => b.notes.some((m) => m.uid === n.uid && m.at === n.at && json(doc([m])) !== json(doc([n])))).length;
    }
    expect(ties).toBeGreaterThan(200);
  });

  it('the newest version of a note wins, also between a change and a deletion; at one time the note stays', () => {
    expect(mergeMapNotes(doc([note('a', 5)]), doc([], [['a', 6]]))).toEqual({ notes: [], gone: [['a', 6]] });
    expect(mergeMapNotes(doc([note('a', 7)]), doc([], [['a', 6]]))).toEqual({ notes: [note('a', 7)], gone: [] });
    expect(mergeMapNotes(doc([note('a', 6)]), doc([], [['a', 6]]))).toEqual({ notes: [note('a', 6)], gone: [] });
  });

  it('two notes on one room are both kept', () => {
    expect(mergeMapNotes(doc([note('a', 5)]), doc([note('b', 6)])).notes.map((n) => n.uid)).toEqual(['a', 'b']);
  });

  it('drops nothing over the limits, and is associative there too', () => {
    const many = (p: string, n: number, at: number): MapNotesDoc => doc(Array.from({ length: n }, (_, i) => note(`${p}${i}`, at + i)), Array.from({ length: n }, (_, i): GoneNote => [`${p}gone${i}`, at + i]));
    const [a, b, c] = [many('a', NOTES_MAX, 1), many('b', NOTES_MAX, 500), many('c', 10, 7)];
    const all = mergeMapNotes(mergeMapNotes(a, b), c);
    expect(all.notes).toHaveLength(2 * NOTES_MAX + 10);
    expect(all.gone).toHaveLength(2 * GONE_MAX + 10);
    expect(json(mergeMapNotes(a, mergeMapNotes(c, b)))).toBe(json(all));
  });

  it('knows no clock: a time years ahead is what it says on every device, and the next change is after it', () => {
    const far = NOW + 5 * YEAR;
    const d = mergeMapNotes(doc([note('a', far)]), doc([note('a', NOW)]));
    expect(d.notes[0]!.at).toBe(far);
    expect(nextAt(NOW, far)).toBe(far + 1);
    expect(nextAt(NOW, 5)).toBe(NOW);
  });
});

describe('what is read', () => {
  it('keeps a pin and fields it does not know, of a note and of the whole', () => {
    const raw = { v: 1, notes: [{ ...note('a', 5, { pin: 'dragon' }), size: 3 }], gone: [['b', 2]], groups: { x: 1 } };
    expect(mapNotesFields(raw)).toEqual({ notes: raw.notes, gone: raw.gone, groups: { x: 1 } });
  });
  it('mends what is only odd, and refuses what it would lose', () => {
    expect(mapNotesFields({ notes: [{ uid: 'a', at: 5.7, text: 'x' }] })).toEqual({ notes: [{ uid: 'a', at: 5, text: 'x', pin: 'note', color: 0, server: 0, hash: 0, name: '', x: 0, y: 0, z: 0 }], gone: [] });
    const bad: unknown[] = [null, [], {}, { notes: {} }, { notes: [7] }, { notes: [{ ...note('a', 5), uid: '' }] }, { notes: [{ ...note('a', 5), at: 'now' }] }, { notes: [{ ...note('a', 5), text: 1 }] }, { notes: [], gone: {} }, { notes: [], gone: [['a']] }];
    for (const x of bad) expect(mapNotesFields(x), JSON.stringify(x)).toBeNull();
    // What this device has stored: the rest of it is read.
    expect(parseMapNotes({ notes: [7, note('a', 5)], gone: [['a']] })).toEqual({ notes: [note('a', 5)], gone: [] });
    expect(parseMapNotes('?')).toEqual(emptyMapNotes());
  });
  it('does not cut a longer text of another client', () => {
    const long = 'x'.repeat(NOTE_MAX * 2);
    expect(mapNotesFields({ notes: [note('a', 5, { text: long })], gone: [] })!.notes[0]!.text).toBe(long);
  });
  it('of the deletions the newest are kept', () => {
    const gone = Array.from({ length: GONE_MAX + 5 }, (_, i): GoneNote => [`g${i}`, 10 + i]);
    const t = tidyGone(doc([], gone));
    expect(t.gone).toHaveLength(GONE_MAX);
    expect(t.gone.some(([u]) => u === 'g4')).toBe(false);
    expect(t.gone.some(([u]) => u === 'g5')).toBe(true);
    expect(json(doc([], t.gone))).toBe(json(t));
  });
});

const opener = (factory = new IDBFactory()): (() => Promise<IDBDatabase>) => {
  let p: Promise<IDBDatabase> | null = null;
  return () => (p ??= openWebcockpitDb(factory, 'webcockpit-u-ole', { create: true }));
};
async function stored(open: () => Promise<IDBDatabase>): Promise<MapNotesDoc> {
  return (await idbRequest((await open()).transaction(STORE.mapNotes).objectStore(STORE.mapNotes).get(MAP_NOTES_KEY))) as MapNotesDoc;
}
async function putDoc(open: () => Promise<IDBDatabase>, d: MapNotesDoc): Promise<void> {
  const t = (await open()).transaction(STORE.mapNotes, 'readwrite');
  const done = idbDone(t);
  t.objectStore(STORE.mapNotes).put(d, MAP_NOTES_KEY);
  await done;
}

describe('the store', () => {
  it('writes, changes and removes a note, and has it after a reload', async () => {
    const open = opener();
    let now = NOW;
    const s = new MapNotes({ openDb: open, now: () => now });
    const heard = vi.fn();
    const kinds: string[] = [];
    const off = onStored((k) => kinds.push(k));
    s.subscribe(heard);
    const n = s.set(key(1), { text: ' Two\n lines ', pin: 'danger' })!;
    expect(n).toMatchObject({ text: 'Two lines', pin: 'danger', color: PIN_COLOR.danger, at: NOW, name: 'Room 1' });
    expect(n.uid).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(s.all()).toEqual([n]);
    expect(heard).toHaveBeenCalled();
    await s.stored();
    expect(s.unsaved).toBe(0);
    expect(kinds).toEqual(['mapNotes']);
    expect(await stored(open)).toEqual({ notes: [n], gone: [] });
    // The colour follows the pin until one is chosen.
    expect(s.set(key(1), { pin: 'flag' }, n.uid)!.color).toBe(PIN_COLOR.flag);
    s.set(key(1), { color: 0xefe6d2 }, n.uid);
    expect(s.set(key(1), { pin: 'star' }, n.uid)).toMatchObject({ color: 0xefe6d2, text: 'Two lines' });
    // Nothing changed: no new version, nothing to send.
    const at = s.get(n.uid)!.at;
    expect(s.set(key(1), { pin: 'star' }, n.uid)!.at).toBe(at);
    // A clock set back: the change is still after what it changes.
    now = NOW - YEAR;
    expect(s.set(key(1), { text: 'later' }, n.uid)!.at).toBe(at + 1);
    await s.stored();
    const again = new MapNotes({ openDb: open, now: () => now });
    await again.ready;
    expect(again.all()).toEqual(s.all());
    expect(again.remove(n.uid)).toBe(true);
    expect(again.remove(n.uid)).toBe(false);
    await again.stored();
    expect(await stored(open)).toEqual({ notes: [], gone: [[n.uid, at + 2]] });
    off();
    s.dispose();
    again.dispose();
  });

  it('a change made at once, before the stored record is read, joins it', async () => {
    const open = opener();
    await putDoc(open, doc([note('old', 5)]));
    const s = new MapNotes({ openDb: open, now: () => NOW });
    const n = s.set(key(2), { text: 'new' })!;
    await s.stored();
    expect(s.all().map((x) => x.uid)).toEqual([n.uid, 'old']);
    expect((await stored(open)).notes).toHaveLength(2);
    s.dispose();
  });

  it('a pulled change is read at once; one written behind its back is not overwritten', async () => {
    const open = opener();
    const s = new MapNotes({ openDb: open, now: () => NOW });
    await s.ready;
    await putDoc(open, doc([note('a', 5)]));
    noteSynced('mapNotes');
    await vi.waitFor(() => expect(s.get('a')).toBeDefined());
    // Not told of this one: the write joins it, and takes it in.
    await putDoc(open, doc([note('a', 5), note('b', 6)]));
    const n = s.set(key(3), {})!;
    await s.stored();
    expect((await stored(open)).notes.map((x) => x.uid).sort()).toEqual(['a', 'b', n.uid].sort());
    expect(s.get('b')).toBeDefined();
    s.dispose();
  });

  it('a note deleted elsewhere while the player writes on it comes back, and keeps what this client does not know', async () => {
    const s = new MapNotes({ now: () => NOW });
    const n = s.set(key(1), { text: 'mine' })!;
    s.remove(n.uid);
    const back = s.set(key(1), { text: 'still mine' }, n.uid)!;
    expect(back.at).toBeGreaterThan(n.at + 1);
    expect(s.all()).toEqual([back]);
    const open = opener();
    await putDoc(open, doc([note('a', 5, { pin: 'dragon', size: 4 })]));
    const t = new MapNotes({ openDb: open, now: () => NOW });
    await t.ready;
    expect(t.set(key(1), { text: 'x' }, 'a')).toMatchObject({ pin: 'dragon', size: 4, text: 'x' });
    expect(t.forGuide()[0]).toMatchObject({ pin: 'note', text: 'x' });
    t.dispose();
  });

  it('is full at the limit: no new note, but those that are there can be changed and removed', async () => {
    const open = opener();
    await putDoc(open, doc(Array.from({ length: NOTES_MAX }, (_, i) => note(`n${i}`, i + 1))));
    const s = new MapNotes({ openDb: open, now: () => NOW });
    await s.ready;
    expect(s.full).toBe(true);
    expect(s.set(key(1), { text: 'one more' })).toBeNull();
    expect(s.set(key(1), { text: 'changed' }, 'n7')).not.toBeNull();
    expect(s.remove('n8')).toBe(true);
    expect(s.full).toBe(false);
    expect(s.set(key(1), { text: 'one more' })).not.toBeNull();
    await s.stored();
    expect((await stored(open)).notes).toHaveLength(NOTES_MAX);
    s.dispose();
  });

  it('without a database it works in memory, and says so; a write that failed is done with the next', async () => {
    const s = new MapNotes({ openDb: () => Promise.reject(new Error('none')), now: () => NOW });
    s.set(key(1), { text: 'x' });
    await s.stored();
    expect(s.all()).toHaveLength(1);
    expect(s.unsaved).toBe(1);
    s.dispose();
    const open = opener();
    let broken = true;
    const t = new MapNotes({ openDb: () => (broken ? Promise.reject(new Error('closed')) : open()), now: () => NOW });
    t.set(key(1), { text: 'x' });
    await t.stored();
    broken = false;
    t.set(key(2), { text: 'y' });
    await t.stored();
    expect(t.unsaved).toBe(0);
    expect((await stored(open)).notes).toHaveLength(2);
    t.dispose();
  });

  it('changes made in a row are all stored', async () => {
    const open = opener();
    const s = new MapNotes({ openDb: open, now: () => NOW });
    const first = s.set(key(0), { text: '0' })!;
    for (let i = 1; i < 30; i++) {
      s.set(key(i), { text: `${i}` });
      s.set(key(0), { text: `0 ${i}` }, first.uid);
      if (i % 7 === 0) await Promise.resolve();
      if (i % 11 === 0) await s.stored();
    }
    await vi.waitFor(() => expect(s.unsaved).toBe(0));
    const d = await stored(open);
    expect(d.notes).toHaveLength(30);
    expect(d.notes.find((n) => n.uid === first.uid)!.text).toBe('0 29');
    s.dispose();
  });

  it('finds the notes of a room by the guide’s answer: both of two devices, the newest first', () => {
    let now = NOW;
    const s = new MapNotes({ now: () => now++ });
    const a = s.set(key(1, 77), { text: 'a' })!;
    const b = s.set(key(1, 77), { text: 'b' })!;
    const c = s.set(key(2), { text: 'c' })!;
    expect(s.in(5)).toEqual([]);
    const sent = s.forGuide();
    expect(sent.map((n) => n.text)).toEqual(['c', 'b', 'a']);
    // Before the answer the room's own key finds them; after it each is where the guide has put it.
    expect(s.in(5, key(1, 77))).toEqual([b, a]);
    expect(s.lost).toBe(0);
    s.placed([[sent[0]!.id, 9], [sent[1]!.id, 5]]);
    expect([s.in(5), s.lost]).toEqual([[b], 1]);
    s.placed(sent.map((n, i) => [n.id, i ? 5 : 9] as const));
    expect(s.in(5)).toEqual([b, a]);
    expect(s.in(9)).toEqual([c]);
    expect(s.in(null)).toEqual([]);
    expect([s.in(3, key(1, 77)), s.lost]).toEqual([[], 0]);
    // A number is the same for as long as the page lives.
    s.remove(b.uid);
    expect(s.forGuide().find((n) => n.text === 'a')!.id).toBe(sent[2]!.id);
  });

  it('a note that was removed comes back as it was, with what this client does not know; its own writes are not told of twice', async () => {
    const open = opener();
    await putDoc(open, doc([note('a', NOW + 50, { pin: 'dragon', size: 4, text: 'x'.repeat(400) })]));
    const s = new MapNotes({ openDb: open, now: () => NOW });
    await s.ready;
    const [a] = s.all();
    const heard = vi.fn();
    s.subscribe(heard);
    expect(s.restore(a!)).toBe(false);
    s.remove('a');
    expect(s.restore(a!)).toBe(true);
    expect(s.all()).toEqual([{ ...a, at: NOW + 52 }]);
    const list = s.all();
    await s.stored();
    expect([heard.mock.calls.length, s.all() === list]).toEqual([2, true]);
    expect((await stored(open)).notes).toEqual(s.all());
    s.dispose();
  });

  it('hears of a write in another tab, and reads it', async () => {
    const open = opener();
    const s = new MapNotes({ openDb: open, now: () => NOW });
    await s.ready;
    await putDoc(open, doc([note('a', NOW, { text: 'of the other tab' })]));
    const tab = new BroadcastChannel('webcockpit-map-notes@device');
    tab.postMessage(null);
    await vi.waitFor(() => expect(s.all().map((n) => n.text)).toEqual(['of the other tab']));
    const heard = vi.fn();
    tab.onmessage = heard;
    s.set(key(3), { text: 'mine' });
    await vi.waitFor(() => expect(heard).toHaveBeenCalled());
    tab.close();
    s.dispose();
  });

  it('says that the browser refused, and no longer when it stores again', async () => {
    const open = opener();
    let broken = true;
    const s = new MapNotes({ openDb: () => (broken ? Promise.reject(new DOMException('no room', 'QuotaExceededError')) : open()), now: () => NOW });
    const n = s.set(key(1), { text: 'x' })!;
    expect(s.refused).toBe(false);
    await s.stored();
    expect(s.refused).toBe(true);
    broken = false;
    s.set(key(1), { text: 'y' }, n.uid);
    await s.stored();
    expect([s.refused, (await stored(open)).notes[0]!.text]).toEqual([false, 'y']);
    s.dispose();
  });

  it('a note’s words: one line, cut between characters', () => {
    expect(noteText(`  a\tb\n\n c `)).toBe('a b c');
    expect(noteText('\u{1F409}'.repeat(NOTE_MAX))).toBe('\u{1F409}'.repeat(NOTE_MAX / 2));
    expect(noteText(`x${'\u{1F409}'.repeat(NOTE_MAX)}`)).toBe(`x${'\u{1F409}'.repeat(NOTE_MAX / 2 - 1)}`);
    expect(newNoteUid()).not.toBe(newNoteUid());
  });
});
