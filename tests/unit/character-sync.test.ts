// Stage 84 part B (ADR 0180): the sync kind `character` against the
// in-memory server model, and what an older client does with it.
import { describe, expect, it } from 'vitest';
import { SYNC_KINDS, SYNC_KINDS_OPEN } from '../../shared/cloud/api.ts';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { ITEM_SPECS, SYNC_SPECS, characterSpec } from '../../src/cloud/sync/items';
import type { Body } from '../../src/cloud/sync/types';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { type CharacterItem, withSnapshot } from '../../src/gmcp/character-record';
import { SMALL_KIND_WORDS } from '../../src/cloud/space/unsynced-words';
import { Device, ServerModel, remoteFor } from './cloud-sync-model';

const NOV29 = new Date(2026, 10, 29, 17).getTime();

async function account(n = 2) {
  const server = new ServerModel();
  const keys = await deriveKeys(makeRoot());
  const clock = { t: NOV29, now() { return this.t; } };
  const devices = Array.from({ length: n }, (_, i) => new Device(server, keys, i === 0 ? 'desktop, Firefox' : 'phone', clock));
  return { server, keys, clock, devices };
}

const rasta = (at = NOV29, level = 74): CharacterItem => withSnapshot(null, 'Rasta', { at, race: 'Orc', level });
const asBody = (x: CharacterItem): Body => x as unknown as Body;

describe('the kind', () => {
  it('is known and open on the server with no flag, after the older kinds in the client order, merged, with words for Log out', () => {
    expect(SYNC_KINDS).toContain('character');
    expect(SYNC_KINDS_OPEN).toContain('character');
    expect(SYNC_SPECS.at(-2)).toBe(characterSpec);
    expect(ITEM_SPECS.character).toBe(characterSpec);
    expect(characterSpec).toMatchObject({ version: 1, policy: 'merge' });
    expect(characterSpec.names).toBeUndefined();
    expect(SMALL_KIND_WORDS).toContainEqual(['character', 'characters']);
  });
});

describe('two devices', () => {
  it('a record reaches the other device; a snapshot here and notes there are both kept', async () => {
    const { server, devices: [a, b] } = await account();
    a!.local.set('character', asBody(rasta()));
    expect(await a!.sync()).toEqual({ type: 'synced' });
    expect(server.all().filter((i) => i.kind === 'character')).toHaveLength(1);
    await b!.sync();
    expect(b!.local.get('character', 'rasta')).toMatchObject({ name: 'Rasta', snap: { level: 74 } });

    // A new level on the desktop, a note on the phone, before either syncs.
    a!.local.set('character', asBody(withSnapshot(rasta(), 'Rasta', { at: NOV29 + 60_000, level: 75 })));
    b!.local.set('character', { ...(b!.local.get('character', 'rasta') as Body), notes: { text: 'Buy a new axe', at: NOV29 + 30_000 } });
    await a!.sync();
    await b!.sync();
    await a!.sync();
    for (const d of [a!, b!]) {
      const r = d.local.get('character', 'rasta') as unknown as CharacterItem;
      expect(r.snap.level).toBe(75);
      expect(r.notes.text).toBe('Buy a new axe');
      expect(r.timeline.map((e) => e.key)).toEqual(['level:75', 'first']);
    }
    expect(a!.events.filter((e) => e.type !== 'newer')).toEqual([]);
  });

  it('a removed record is a tombstone on the other device', async () => {
    const { server, devices: [a, b] } = await account();
    a!.local.set('character', asBody(rasta()));
    await a!.sync();
    await b!.sync();
    a!.local.del('character', 'rasta');
    await a!.sync();
    expect(server.all().find((i) => i.kind === 'character')).toMatchObject({ deleted: true });
    await b!.sync();
    expect(b!.local.get('character', 'rasta')).toBeUndefined();
  });
});

describe('an older client (part B: an unknown kind in /changes)', () => {
  it('skips the kind and syncs the rest without an error; once updated it reads the item', async () => {
    const { server, keys, clock, devices: [a] } = await account(1);
    a!.local.set('character', asBody(rasta()));
    a!.local.set('profile', { id: 'p-1', name: 'warrior', text: '#nop', created: 1, modified: 1 });
    await a!.sync();
    // 0.25.0 knows no `character` spec.
    const old = new Device(server, keys, 'phone', clock, { specs: SYNC_SPECS.filter((s) => s.kind !== 'character') });
    expect(await old.sync()).toEqual({ type: 'synced' });
    expect(old.engine.status.get().state).toBe('synced');
    expect(old.names()).toEqual(['warrior']);
    expect(old.local.items('character')).toEqual([]);
    // Its record of the item keeps the blob, unread.
    expect([...old.records.recs.values()].find((r) => r.kind === 'character')).toMatchObject({ state: 'newer' });
    // The next sync of the old client is quiet too.
    expect(await old.sync()).toEqual({ type: 'synced' });

    // The same device after the update reads it from the blob it kept.
    const updated = new SyncEngine({ local: old.local, records: old.records, remote: remoteFor(server, old.link), keys, clock, specs: SYNC_SPECS, yieldToGame: () => Promise.resolve() });
    expect(await updated.sync()).toEqual({ type: 'synced' });
    expect(old.local.get('character', 'rasta')).toMatchObject({ name: 'Rasta', snap: { level: 74 } });
  });
});
