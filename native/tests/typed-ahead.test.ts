import { expect, it, vi } from 'vitest';
import { TypedAhead } from '../core/typed-ahead';

const start = () => {
  const sent: string[] = [];
  const said: string[] = [];
  const game = { hides: false };
  const a = new TypedAhead({ send: (t, secret) => (sent.push(secret ? `(${t})` : t), secret && a.secret()), say: (t) => said.push(t), hidden: () => game.hides, ordinary: (t) => sent.push(`typed ${t}`) });
  const hides = (on: boolean): void => ((game.hides = on), a.hides(on), a.heard());
  return { sent, said, a, hides };
};
it('the name goes when the connection is there, the password when it is hidden, the rest after it', () => {
  const { a, sent, said } = start();
  for (const l of ['Gittan', 'pw', 'look', 'north']) expect(a.keep(l)).toBe(true);
  expect(sent).toEqual([]);
  a.opened();
  expect(sent).toEqual(['Gittan']);
  a.hides(true);
  expect(sent).toEqual(['Gittan', 'pw']);
  a.hides(false);
  expect(sent).toEqual(['Gittan', 'pw', 'look', 'north']);
  expect(said).toEqual([]);
});
it('what still waits when something else is typed is not sent, and that is said without its words', () => {
  const { a, sent, said } = start();
  a.keep('Gitan');
  a.keep('pw');
  a.opened();
  a.typed();
  a.hides(true);
  expect(sent).toEqual(['Gitan']);
  expect(said).toEqual(['A line that you typed before the connection was there was not sent.']);
});
it('only for the first connection, and nothing empty', () => {
  const { a, sent, said } = start();
  expect(a.keep(' ')).toBe(false);
  a.keep('Gittan');
  a.closed();
  expect(a.keep('flee')).toBe(false);
  a.opened();
  expect([sent, said.length]).toEqual([[], 1]);
});
it('a line typed under a mask that is past is an ordinary one, once the hidden question has had its answer', () => {
  const { a, sent, hides } = start();
  a.opened();
  hides(true);
  a.masked('pw');
  hides(false);
  a.masked('#weather off');
  expect(sent).toEqual(['(pw)', 'typed #weather off']);
  // Not answered (MUME gave up asking): it may be the password.
  hides(true);
  hides(false);
  a.masked('pw');
  expect(sent.at(-1)).toBe('(pw)');
});
it('one typed right after the password waits for what MUME says to that', () => {
  vi.useFakeTimers();
  const { a, sent, hides } = start();
  a.opened();
  hides(true);
  for (const l of ['pw', '#weather off', 'look']) a.masked(l);
  expect(sent).toEqual(['(pw)']);
  hides(false);
  expect(sent).toEqual(['(pw)', 'typed #weather off', 'typed look']);
  // MUME asks for another hidden thing: they are the answers, one for each.
  hides(true);
  for (const l of ['new', 'again', 'look']) a.masked(l);
  a.heard();
  expect(sent.slice(3)).toEqual(['(new)', '(again)']);
  hides(false);
  expect(sent.slice(5)).toEqual(['typed look']);
  // And when it says nothing they go all the same.
  hides(true);
  a.masked('one');
  a.masked('two');
  a.masked('three');
  vi.advanceTimersByTime(6000);
  expect(sent.slice(6)).toEqual(['(one)', '(two)', '(three)']);
  vi.useRealTimers();
});
