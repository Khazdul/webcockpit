// The characters' record in the app (ADR 0180), with the web's own kind and
// merge: a folder that knows nothing, or something older, takes from the
// account and never away from it.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeAll, expect, it } from 'vitest';
import { CharacterStore } from '../../src/characters/store';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { type OpenDb, idbLocalItems, idbSyncRecords } from '../../src/cloud/space/local';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { SYNC_SPECS } from '../../src/cloud/sync/items';
import type { SyncKeys } from '../../src/cloud/sync/types';
import { openWebcockpitDb } from '../../src/core/db';
import { withSnapshot } from '../../src/gmcp/character-record';
import { ServerModel, newLink, remoteFor } from '../../tests/unit/cloud-sync-model';

const DAY = 86_400_000;
const T = new Date(2026, 11, 1, 20).getTime();
let keys: SyncKeys;
beforeAll(async () => {
  Object.assign(globalThis, { IDBKeyRange });
  keys = await deriveKeys(makeRoot());
});

function folder(server: ServerModel) {
  let db: Promise<IDBDatabase> | null = null;
  const open: OpenDb = () => (db ??= openWebcockpitDb(new IDBFactory(), 'webcockpit-u-ole', { create: true }));
  const store = new CharacterStore(open);
  return {
    store,
    /** `before`: as the app was, without the kind. */
    sync: (before = false) =>
      new SyncEngine({
        local: idbLocalItems(open, {}, { type: 'desktop' }),
        records: idbSyncRecords(open, () => 'x'),
        remote: remoteFor(server, newLink()),
        keys,
        events: { emit: () => {} },
        specs: SYNC_SPECS.filter((s) => !before || s.kind !== 'character'),
        yieldToGame: async () => {},
      }).sync(),
    play: (level: number, day: number) => store.update('rasta', (cur) => withSnapshot(cur, 'Rasta', { at: T + day * DAY, race: 'Orc', level })),
    seen: async () => (await store.get('rasta'))?.timeline.map((e) => e.key) ?? null,
  };
}
const kept = (s: ServerModel): number => s.all().filter((i) => i.kind === 'character' && !i.deleted).length;

it('a folder from before the kind, and an empty one, take the record and leave it be', async () => {
  const server = new ServerModel();
  const [web, was, empty] = [folder(server), folder(server), folder(server)];
  await web.play(70, 0);
  await web.sync();
  expect(await was.sync(true)).toEqual({ type: 'synced' });
  expect(await was.seen()).toBeNull();
  const rev = server.all().find((i) => i.kind === 'character')!.rev;
  for (const f of [was, empty]) {
    for (let n = 0; n < 2; n++) expect(await f.sync()).toEqual({ type: 'synced' });
    expect(await f.seen()).toEqual(['first']);
  }
  expect([kept(server), server.all().find((i) => i.kind === 'character')!.rev]).toEqual([1, rev]);
});

it('evenings apart, one with an unsent older one, end in one timeline on both sides', async () => {
  const server = new ServerModel();
  const [web, app] = [folder(server), folder(server)];
  await web.play(70, 0);
  await web.sync();
  await app.sync();
  await app.play(71, 1); // not sent
  await web.play(72, 2);
  await web.store.edit('rasta', (c) => ({ ...c, notes: { text: 'a note', at: T + 2 * DAY } }));
  await web.sync();
  await app.sync();
  await web.sync();
  for (const f of [web, app]) {
    expect(await f.seen()).toEqual(['level:72', 'level:71', 'first']);
    expect(await f.store.get('rasta')).toMatchObject({ snap: { level: 72 }, notes: { text: 'a note' } });
  }
});
