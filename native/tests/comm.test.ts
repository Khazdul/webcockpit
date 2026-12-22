import { describe, expect, it, vi } from 'vitest';
import { type CommInk, type Message, cut, entryHeight, flow, message, person, replyHeight } from '../core/ui/comm';
import { hack } from '../core/ui/pane';

// Letters 0.6 em wide, as Hack's.
vi.stubGlobal('host', { measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, text: string) => [...text].length * (size * 0.60205 + track) });

const em = 10 / 0.60205;
const ink = { em, cw: 10, ch: 18, dpr: 2, c: {} } as CommInk;
const say = (text: string, w: number, lead = 0): string[] => {
  const f = flow([{ text, color: '#fff' }], em, w, lead);
  return f.lines.map((l) => f.chars.slice(l.from, l.to).join(''));
};
const msg = (more: Partial<Message> = {}): Message => ({ kind: 'line', runs: [{ text: 'word', color: '#fff' }], sep: null, first: false, mine: false, ink: '#fff', face: null, cont: false, whisper: false, meta: ['tell', '12:00'], tip: '', ...more });

describe("a message's lines break as the web's", () => {
  it('after a space, which hangs over the end', () => {
    expect(say('one two three', 75)).toEqual(['one two ', 'three']);
    expect(say('one two three', 130)).toEqual(['one two three']);
  });
  it('after a hyphen between letters, and anywhere in a word without a place', () => {
    expect(say('one-two', 50)).toEqual(['one-', 'two']);
    expect(say('abcdefgh', 35)).toEqual(['abc', 'def', 'gh']);
  });
  it('the token takes room on the first line only', () => {
    expect(say('one two', 75, 24)).toEqual(['one ', 'two']);
  });
  it('gives every character once, whatever the width', () => {
    const text = 'Arwen asks you  "a very-long?question 👍 here"';
    for (let w = 5; w < 500; w += 7) expect(say(text, w).join('')).toBe(text);
  });
});

// The numbers are the web's own, read from its page.
describe('sizes are the web’s', () => {
  it('lines and bubbles', () => {
    expect(message(ink, msg(), 0, 380).box.h).toBeCloseTo(23.25, 1);
    expect(message(ink, msg(), 0, 380).h).toBeCloseTo(24.25, 1);
    const b = message(ink, msg({ kind: 'bubble', mine: true }), 0, 380);
    expect(b.box.x + b.box.w).toBeCloseTo(380);
    expect(b.box.w).toBeCloseTo(40 + 1.2 * em);
    expect(message(ink, msg({ kind: 'bubble', runs: [{ text: 'many words '.repeat(9), color: '#fff' }] }), 0, 380).box.w).toBeCloseTo(304);
  });
  it('the time above a message takes its margins together', () => {
    const b = message(ink, msg({ sep: '21:32', kind: 'bubble' }), 0, 380);
    expect(b.box.y).toBeCloseTo(0.7 * 0.75 * em + 16.19 + 0.4 * em, 1);
  });
  it('entries, a found person, the reply line', () => {
    expect(entryHeight(ink, { list: true, compact: false })).toBeCloseTo(42.9, 1);
    expect(entryHeight(ink, { list: false, compact: false })).toBeCloseTo(38.2, 1);
    expect(person(ink, { name: [], ink: '#fff', initial: 'B', ago: 'now' }, 0, 379).h).toBeCloseTo(44.2, 1);
    expect(replyHeight(ink)).toBeCloseTo(26.6, 1);
  });
  it('a name cut off keeps its first letter', () => {
    expect(cut(hack(em), 'Beornlingson', 45)).toBe('Beo…');
    expect(cut(hack(em), 'Beornlingson', 5)).toBe('B');
  });
});
