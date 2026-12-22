// MUME's texts to edit: what the window asks the core for.

import { expect, it, vi } from 'vitest';
import type { EditPort } from '../../src/remote/service';
import { type RemoteWire, RemoteWindows, refusal } from '../core/remote';

const request = { id: 7, title: 'A letter', text: 'x', maxSize: 60, ranges: [[32, 126]] } as unknown as EditPort['request'];

it('makes lines anew, and says what would make a text pass', () => {
  const sent: RemoteWire[] = [];
  const windows = new RemoteWindows((w) => sent.push(w));
  const submit = vi.fn();
  windows.openEdit({ request, submit, cancel: vi.fn() } as unknown as EditPort);
  expect(sent.pop()).toEqual(['edit', 'edit-1', 'A letter', 'x', false, 60]);
  windows.done('edit-1', 'justify', 'one\ntwo');
  windows.done('edit-1', 'quote', 'one\n> two');
  windows.done('edit-1', 'plain', '“so”…');
  expect(sent.splice(0).map((w) => w[3])).toEqual(['one two', '> one\n>> two', '"so"...']);
  windows.done('edit-1', 'send', 'a “b”');
  expect(submit).not.toHaveBeenCalled();
  expect(sent.pop()![3]).toBe('MUME does not take the character “ (line 1). Alt+P writes 2 such with plain signs.');
  expect(refusal('å', request)).toBe('MUME does not take the character å (line 1).');
  windows.done('edit-1', 'send', 'fine');
  expect(submit).toHaveBeenCalledWith('fine');
});
