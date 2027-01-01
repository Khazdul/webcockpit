// What stays in the app and what a log out throws away, said to the player
// (core/cloud.ts).

import { expect, it } from 'vitest';
import type { SyncKind } from '../../shared/cloud/api';
import type { Unsynced } from '../../src/cloud/sync/types';
import { guestWords, lostWords, staysWords } from '../core/cloud';

const u = (kind: SyncKind, key: string, name: string | null = null): Unsynced => ({ kind, key, name, change: 'edit' });

it('says which scripts stay in the app, once each', () => {
  expect(staysWords([])).toBe('');
  expect(staysWords([u('script', 'id1', 'loot'), u('scriptData', 'loot')])).toBe('Your changes to the script loot are only in this app: it does not send scripts to the account');
  expect(staysWords([u('script', 'id1', 'loot'), u('script', 'id2', 'heal'), u('settings', 's')])).toBe('Your changes to the scripts loot and heal and the settings are only in this app: it does not send scripts and the settings to the account');
});

it('says what a log out throws away', () => {
  expect(lostWords([], [], 0)).toBe('');
  expect(lostWords([u('run', 'r')], [], 1)).toBe('1 recorded run');
  const many = ['a', 'b', 'c', 'd', 'e'].map((n) => u('script', n, n));
  expect(lostWords(many, ['profile:war'], 2)).toBe('your changes to the scripts a, b, c and 2 more, text not saved in the profile war and 2 recorded runs');
});

it('says after a login that what the guest made is kept', () => {
  expect(guestWords(0, 0, 0)).toBeNull();
  expect(guestWords(1, 0, 0)).toBe('Kept from before the login: 1 profile. Back when you log out.');
  expect(guestWords(0, 0, 0, 12)).toBe('Kept from before the login: 12 map notes. Back when you log out.');
  expect(guestWords(2, 1, 3)).toBe('Kept from before the login: 2 profiles, 1 script and 3 recorded runs. Back when you log out.');
});
