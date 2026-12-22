import { expect, it } from 'vitest';
import type { TokenState } from '../../src/map/protocol';
import { unlessSame } from '../core/views/map';

const state = (hp: number | null, more: Partial<TokenState> = {}): TokenState => ({ on: true, hp: true, self: { look: { k: 'none' }, hp }, members: [{ id: 2, color: 1, look: { k: 'none' }, hp }], colors: { ok: 1, low: 2, critical: 3 }, lib: '', ...more });

it('the map hears of a token only when it looks otherwise', () => {
  const got: TokenState[] = [];
  const send = unlessSame((m) => got.push(m));
  const says = (m: TokenState): boolean => {
    const n = got.length;
    send(m);
    return got.length > n;
  };
  expect(says(state(0.801))).toBe(true);
  expect(says(state(0.803))).toBe(false); // the same arc
  expect(says(state(0.82))).toBe(true);
  expect(says(state(0.996))).toBe(true);
  expect(says(state(1))).toBe(true); // no arc
  expect(says(state(null))).toBe(true);
  expect(says(state(null, { on: false }))).toBe(true);
  expect(says(state(null, { on: false }))).toBe(false);
});
