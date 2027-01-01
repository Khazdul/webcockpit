// The account as the service has it, copied to `backup/<date>-<name>/` before
// the first write of each day: what this app might spoil is what is there,
// not what it holds itself. Profiles as .tin files, ready for
// `profiles/`; everything else, readable, in items.json. The seven newest
// days of each account stay, also at a log out (the owner, 2026-12-27); older
// ones go when a new one is whole (app/src/folder.rs `tidy_copies`).

import type { SyncItem, SyncKind } from '../../shared/cloud/api';
import type { ItemCodec } from '../../src/cloud/sync/codec';
import { yieldMacrotask } from '../../src/cloud/sync/engine';
import { ITEM_SPECS, type KindSpec } from '../../src/cloud/sync/items';
import type { ProfileItem, Remote } from '../../src/cloud/sync/types';
import { putFile } from './disk';
import { nativeSettingsSpec } from './settings';

const day = (d = new Date()): string => `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;

/** Written last: a folder with it is whole. */
const WHOLE = 'items.json';

/** Whose old copies have been looked through since the start: those of a version that kept them all may lie there. */
const tidied = new Set<string>();

let making: Promise<string | null> | null = null;
/** Makes today's copy unless there is one. Throws when it could not be made. (Who asks while it is made waits for the same.) */
export const backup = (remote: Remote, codec: ItemCodec, account: string): Promise<string | null> =>
  (making ??= make(remote, codec, account).finally(() => (making = null)));

async function make(remote: Remote, codec: ItemCodec, account: string): Promise<string | null> {
  const name = `${day()}-${account.replace(/[^\p{L}\p{N}_-]/gu, '_')}`;
  const dir = `backup/${name}`;
  if (host.list(dir).includes(WHOLE)) {
    if (!tidied.has(account)) (tidied.add(account), host.tidyCopies(name));
    return null;
  }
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
    await putFile(`${dir}/profiles/${file}.tin`, text);
  }
  await putFile(`${dir}/${WHOLE}`, JSON.stringify({ account, made: new Date().toISOString(), items: out }, null, 1));
  tidied.add(account);
  host.tidyCopies(name);
  return dir;
}
