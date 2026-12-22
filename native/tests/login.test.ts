// Log in where an account's copy waits: removing it is asked about first.

import { expect, it, vi } from 'vitest';
import { LoginPage } from '../core/ui/pages';
import type { Scenery } from '../core/ui/start';
import { Ui } from '../core/ui/ui';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, _k: number, t: string) => t.length * size * 0.5, sheet: () => {}, unsheet: () => {} } });

it('removes a locked copy only after a yes', async () => {
  const ui = new Ui(() => {});
  ui.resize(1200, 900, 1);
  const remove = vi.fn(() => Promise.resolve());
  const submit = vi.fn(() => Promise.resolve('no'));
  const page = new LoginPage(ui, { sheets: () => [] } as unknown as Scenery, 'Gittan', submit, { name: 'Gittan', text: '1 change is kept.', what: '1 change', lost: ['the profile dwarf'], remove });
  ui.push(page);
  const key = (name: string, text = ''): void => (ui.key(name, text), ui.flush());
  key('KeyR', 'r');
  key('Tab');
  key('Enter');
  key('KeyK', 'k');
  key('Enter');
  key('Escape');
  expect([remove.mock.calls.length, ui.top]).toEqual([0, page]);
  key('Enter');
  key('KeyR', 'r');
  await Promise.resolve();
  await new Promise((r) => setTimeout(r));
  expect(remove).toHaveBeenCalledOnce();
  expect(ui.top).not.toBe(page);
  expect(submit).not.toHaveBeenCalled();
});
