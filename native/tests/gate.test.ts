// What may go out while MUME asks for a password.

import { expect, it } from 'vitest';
import { type From, Gate } from '../core/gate';

it('lets nothing but typing and rules on the text answer a password prompt', () => {
  const now = { hidden: false, playing: true };
  const said: string[] = [];
  const g = new Gate({ hidden: () => now.hidden, playing: () => now.playing, say: (t) => said.push(t) });
  const goes = (from: From): boolean => g.as(from, () => g.open());
  expect([goes('hand'), goes('text'), goes('clock')]).toEqual([true, true, true]);
  now.hidden = true;
  expect([goes('hand'), goes('text'), goes('clock')]).toEqual([false, true, false]);
  expect(said.length).toBe(1);
  // At the login a rule may answer after a while.
  now.playing = false;
  expect([goes('hand'), goes('text'), goes('clock')]).toEqual([false, true, true]);
  // Told again at the next prompt.
  now.hidden = false;
  goes('hand');
  now.hidden = true;
  goes('hand');
  expect(said.length).toBe(2);
  expect(g.from).toBe('clock');
});
