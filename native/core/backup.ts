// The account as the service has it, copied to `backup/<date>-<name>/` before
// the first write of each day: what this app might spoil is what is there,
// not what it holds itself. Profiles as .tin files, ready for
// `profiles/`; everything else, readable, in items.json. Never deleted here.

import type { SyncItem, SyncKind } from '../../shared/cloud/api';
import type { ItemCodec } from '../../src/cloud/sync/codec';
import { yieldMacrotask } from '../../src/cloud/sync/engine';
import { ITEM_SPECS, type KindSpec } from '../../src/cloud/sync/items';
import type { ProfileItem, Remote } from '../../src/cloud/sync/types';
import { nativeSettingsSpec } from './settings';

const day = (d = new Date()): string => `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;

/** Written last: a folder with it is whole. */
const WHOLE = 'items.json';

/** Makes today's copy unless there is one. Throws when it could not be made. */
export async function backup(remote: Remote, codec: ItemCodec, account: string): Promise<string | null> {
  const dir = `backup/${day()}-${account.replace(/[^\p{L}\p{N}_-]/gu, '_')}`;
  if (host.list(dir).includes(WHOLE)) return null;
  const items: SyncItem[] = [];
  for (let since = 0; ; ) {
    const page = await remote.changes(since);
    items.push(...page.items);
    if (!page.more) break;
    if (page.cursor <= since) throw new Error('the account did not read to its end');
    since = page.cursor;
  }
  const specs = ITEM_SPECS as Partial<Record<SyncKind, KindSpec>>;
  const out = [];
  const used = new Set<string>();
  for (const { kind, id, rev, updated, deleted, blob } of items) {
    if (deleted || !blob) continue;
    // (It may come in the middle of a game, whose text goes between two items.)
    await yieldMacrotask();
    const spec = specs[kind];
    let d = spec ? await codec.open(spec, id, blob) : null;
    if (kind === 'settings' && !d?.ok) d = await codec.open(nativeSettingsSpec, id, blob);
    // (What this version cannot read is kept as it came.)
    out.push({ kind, id, rev, updated, ...(d?.ok ? { body: d.body } : { blob }) });
    if (kind !== 'profile' || !d?.ok) continue;
    const { name, text } = d.body as unknown as ProfileItem;
    const base = name.replace(/[^\p{L}\p{N} _-]/gu, '_');
    let file = base;
    for (let n = 2; used.has(file); n++) file = `${base}_${n}`;
    used.add(file);
    host.write(`${dir}/profiles/${file}.tin`, text);
  }
  host.write(`${dir}/${WHOLE}`, JSON.stringify({ account, made: new Date().toISOString(), items: out }, null, 1));
  return dir;
}
