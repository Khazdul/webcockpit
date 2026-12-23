// Takes back what two starts of the app against the stand-in game left in a
// player's own folder (2026-12-23 00:35), and nothing else. Run by
// undo-stray-start.sh, which holds the folder's lock.
//
//   (nothing)  says what it would do; writes nothing
//   --do       copies the whole folder beside it, then does it, in one transaction
//   --check    after the app has synced once: is all as it should be?
//
// It only deletes rows. The invented things (a character, two runs, some
// Comm) were never synced, so without them there is nothing to send. Two
// records were changed: they go together with their rows in `sync` and the
// sync's cursor (none reads as 0), so for the engine they were never here:
// it fetches the account's and sends nothing. A record deleted without its
// row would be a delete in the account.
//
// `keymanager` is a script that runs before the first sync. Its record also
// says that it is on: without the record it is off, and cannot save one of
// its own before the account's has come.
//
// Keys, numbers and times only are printed, never what a record holds.

import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { deserialize } from 'node:v8';
import { jsonSafe } from '../../src/core/canonical-json';
import { ITEM_SPECS, itemHashes } from '../../src/cloud/sync/items';
import type { Body, KindSpec, SyncRecord } from '../../src/cloud/sync/types';

const WHO = 'Gittan';
const SCRIPT = 'keymanager';

const [folder = '', ...args] = process.argv.slice(2);
const option = (name: string, or: string): string[] => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? '') : or).split(',');
const RUNS = option('--runs', 'Gittan/2026-12-23T00-35-02,Gittan/2026-12-23T00-35-08');
const COMM = option('--comm', '2896,2897,2898,2899').map(Number);
const [doIt, check] = [args.includes('--do'), args.includes('--check')];

const stop = (why: string): never => {
  console.log(`STOP: ${why}. Nothing was changed.`);
  process.exit(1);
};
const must = (ok: unknown, why: string): void => void (ok || stop(why));
const time = (ms: number): string => new Date(ms).toLocaleTimeString('sv');

const file = join(folder, 'data.sqlite');
const wal = existsSync(`${file}-wal`) && statSync(`${file}-wal`).size > 0;
const open = (write: boolean): DatabaseSync => {
  if (write) return new DatabaseSync(file);
  // (Not even the helper files are made, unless they are there already.)
  const url = new URL(`file://${encodeURI(file)}`);
  if (!wal) url.searchParams.set('immutable', '1');
  return new DatabaseSync(url, { readOnly: true });
};
let db = open(false);

/** The app's V8 writes format 16, whose plain values are those of node's 15. */
const value = (b: Uint8Array): any => {
  const c = Buffer.from(b);
  must(c[0] === 255 && (c[1] === 15 || c[1] === 16), `a value of an unknown format (${c[1]})`);
  c[1] = 15;
  return deserialize(c)[1];
};

const spaces = (db.prepare("SELECT db FROM meta WHERE db LIKE 'webcockpit-u-%'").all() as { db: string }[]).map((r) => r.db);
must(spaces.length === 1, `${spaces.length} accounts' spaces, not one`);
const space = spaces[0]!;
const row = (store: string, key: string): any => {
  const r = db.prepare('SELECT v FROM records WHERE db = ? AND store = ? AND key = ?').get(space, store, key) as { v: Uint8Array } | undefined;
  return r && value(r.v);
};
const rows = (store: string): { key: string; value: any }[] => (db.prepare('SELECT key, v FROM records WHERE db = ? AND store = ?').all(space, store) as { key: string; v: Uint8Array }[]).map((r) => ({ key: r.key, value: value(r.v) }));
const keysOf = (store: string): string[] => (db.prepare('SELECT key FROM records WHERE db = ? AND store = ?').all(space, store) as { key: string }[]).map((r) => r.key);

const sync = rows('sync').map((r) => ({ key: r.key, rec: r.value.rec as SyncRecord }));
const syncOf = (kind: string, key: string) => sync.filter((s) => s.rec.kind === kind && s.rec.key === key);
const lastSynced: number = row('syncMeta', 'slastSynced') ?? 0;

/** The record as the engine sees it, to compare with what it last agreed on with the account. */
const hashOf = async (kind: 'timers' | 'scriptData', r: any): Promise<string> => {
  const obj = (v: unknown): unknown => (v && typeof v === 'object' && !Array.isArray(v) ? jsonSafe(v) : {});
  const body = kind === 'timers' ? r : { name: r.name, settings: obj(r.settings), store: obj(r.store), ...(typeof r.enabled === 'boolean' ? { enabled: r.enabled } : {}) };
  return (await itemHashes(ITEM_SPECS[kind] as KindSpec, body as Body)).hash;
};
const TWO = [
  { kind: 'timers', key: WHO },
  { kind: 'scriptData', key: SCRIPT },
] as const;
const ofRun = (store: string): string[] => keysOf(store).filter((k) => RUNS.some((id) => k.startsWith(`a["s${id}",`)));

if (check) {
  let bad = false;
  const say = (ok: boolean, text: string): void => {
    console.log(`${ok ? 'ok  ' : 'NOT '} ${text}`);
    bad ||= !ok;
  };
  for (const { kind, key } of TWO) {
    const [r, s] = [row(kind, `s${key}`), syncOf(kind, key)];
    say(!!r && s.length === 1 && s[0]!.rec.state === 'synced' && s[0]!.rec.rev > 0 && s[0]!.rec.hash === (await hashOf(kind, r)), `${kind} ${key} is here, as the account has it${s[0] ? ` (rev ${s[0].rec.rev})` : ''}`);
  }
  say(RUNS.every((id) => !keysOf('runs').includes(`s${id}`)) && !ofRun('runChunks').length && !ofRun('runEvents').length, 'the invented runs are gone');
  say(COMM.every((n) => !keysOf('comm').includes(`n${n}`)), 'the invented Comm is gone');
  const c = sync.filter((s) => s.rec.kind === 'character');
  say(c.every((s) => s.rec.state === 'synced' && s.rec.rev > 0) && keysOf('characters').length === c.length, `characters: ${keysOf('characters').length} here, ${c.length} agreed with the account`);
  say(Number(row('syncMeta', 'scursor')) > 0, `synced to its end, ${time(lastSynced)}`);
  // Nothing went up: what was agreed on before the repair stands at the revision it had.
  const copies = readdirSync(dirname(folder)).filter((f) => f.startsWith(`${basename(folder)}.before-repair-`)).sort();
  if (!copies.length) say(false, 'no copy from before the repair to compare with');
  else {
    const old = new DatabaseSync(new URL(`file://${encodeURI(join(dirname(folder), copies.at(-1)!, 'data.sqlite'))}?immutable=1`), { readOnly: true });
    const recs = (old.prepare("SELECT v FROM records WHERE db = ? AND store = 'sync'").all(space) as { v: Uint8Array }[]).map((r) => value(r.v).rec as SyncRecord);
    const other: string[] = [];
    for (const r of recs) {
      const n = sync.find((s) => s.rec.kind === r.kind && s.rec.serverId === r.serverId)?.rec;
      const was = Math.max(r.rev, r.remote?.rev ?? 0);
      const is = Math.max(n?.rev ?? 0, n?.remote?.rev ?? 0);
      if (was !== is || (r.hash && r.hash !== n?.hash)) other.push(`${r.kind} ${was} -> ${is || 'gone'}`);
    }
    const added = sync.filter((s) => !recs.some((r) => r.kind === s.rec.kind && r.serverId === s.rec.serverId)).map((s) => `${s.rec.kind} new ${s.rec.rev}`);
    say(!other.length && !added.length, `${recs.length} items of the account stand at the revision they had${other.length || added.length ? `, but: ${[...other, ...added].join(', ')} (changed on another device since, or sent from here)` : ''}`);
    old.close();
  }
  process.exit(bad ? 1 : 0);
}

// ------------------------------------------------ is it what we think it is?

const integrity = (): void => {
  const r = db.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[];
  if (r.length !== 1 || r[0]!.integrity_check !== 'ok') throw new Error('the database does not pass its integrity check');
};
integrity();

const all = rows('runs').map((r) => ({ key: r.key, run: r.value }));
const ours = RUNS.map((id) => all.find((r) => r.key === `s${id}`)?.run ?? stop(`no run ${id}`));
for (const r of ours) {
  must(r.character === WHO && !r.saved, `run ${r.runId} is saved, or another character's`);
  must(!keysOf('runCloud').includes(`s${r.runId}`) && !keysOf('exports').includes(`s${r.runId}`) && !syncOf('run', r.runId).length, `run ${r.runId} is known to the account's queue`);
}
const chunks = ofRun('runChunks');
const events = ofRun('runEvents');
// From just before the first run began to just after the last was written.
const from = Math.min(...ours.map((r) => r.startedUs)) / 1000 - 2000;
const to = Math.max(...ours.map((r) => r.endedUs ?? r.startedUs), ...chunks.map((k) => row('runChunks', k).lastUs)) / 1000 + 30_000;
const within = (ms: unknown): boolean => typeof ms === 'number' && ms >= from && ms <= to;
must(to - from < 10 * 60_000, 'the two runs are more than ten minutes long');
must(all.every(({ run }) => RUNS.includes(run.runId) || run.startedUs / 1000 < from), 'there are later runs: the game has been played since');
must(lastSynced > 0 && lastSynced < from, `the last sync (${time(lastSynced)}) is not before the runs (${time(from)}): what was invented may have gone up`);

const commKeys = COMM.map((n) => `n${n}`);
const numbers = keysOf('comm').map((k) => Number(k.slice(1)));
must(commKeys.every((k) => keysOf('comm').includes(k)), 'one of the Comm records is not there');
must(numbers.every((n) => COMM.includes(n) || n < Math.min(...COMM)), 'there are later Comm records');
for (const { key, value: c } of rows('comm')) must(within(c.ts) === commKeys.includes(key) && (!commKeys.includes(key) || c.character === WHO), `Comm ${key} does not lie where it should in time`);

const char = row('characters', `s${WHO.toLowerCase()}`) ?? stop('no such character record');
must(char.name === WHO && within(char.snap?.at) && !char.notes?.text && char.timeline.every((e: { at: number }) => within(e.at)), 'the character record is older than the runs, or has notes');
must(!syncOf('character', WHO.toLowerCase()).some((s) => s.rec.rev > 0), 'the character record has been synced before');

const plan: { store: string; key: string }[] = [
  { store: 'characters', key: `s${WHO.toLowerCase()}` },
  ...RUNS.map((id) => ({ store: 'runs', key: `s${id}` })),
  ...chunks.map((key) => ({ store: 'runChunks', key })),
  ...events.map((key) => ({ store: 'runEvents', key })),
  ...commKeys.map((key) => ({ store: 'comm', key })),
];
const notes: string[] = [];
for (const { kind, key } of TWO) {
  const r = row(kind, `s${key}`) ?? stop(`no ${kind} ${key}`);
  const s = syncOf(kind, key);
  must(s.length === 1 && s[0]!.rec.state === 'synced' && s[0]!.rec.rev > 0 && s[0]!.rec.hash && !s[0]!.rec.remote, `${kind} ${key} is not settled with the account: there is nothing safe to fetch`);
  must(s[0]!.rec.hash !== (await hashOf(kind, r)), `${kind} ${key} is as the account has it: it was not changed`);
  if (kind === 'timers') must(within(r.savedAt), 'the timers were not saved during the runs');
  plan.push({ store: kind, key: `s${key}` }, { store: 'sync', key: s[0]!.key });
  notes.push(`  ${kind} ${key}: to be fetched again, rev ${s[0]!.rec.rev} or newer`);
}
must(keysOf('syncMeta').includes('scursor'), 'no cursor');
plan.push({ store: 'syncMeta', key: 'scursor' });

const before = all.filter((r) => !RUNS.includes(r.run.runId)).map((r) => (r.run.endedUs ?? r.run.startedUs) / 1000);
console.log(`The runs: ${time(from + 2000)} to ${time(to - 30_000)}. The last sync before: ${time(lastSynced)}; the last real run ended ${before.length ? time(Math.max(...before)) : '-'}${Math.max(0, ...before) > lastSynced ? ', AFTER that sync: what it changed in the two below is lost' : ''}.`);
const count = new Map<string, number>();
for (const p of plan) count.set(p.store, (count.get(p.store) ?? 0) + 1);
console.log(`To delete, ${plan.length} rows: ${[...count].map(([s, n]) => `${s} ${n}`).join(', ')}.`);
for (const p of plan) if (p.store !== 'sync' && !p.store.startsWith('run')) console.log(`  ${p.store} ${p.key.slice(1)}`);
for (const id of RUNS) console.log(`  run ${id}`);
for (const n of notes) console.log(n);
if (!doIt) {
  console.log('Nothing was changed. --do does it.');
  process.exit(0);
}

// -------------------------------------------------------------------- do it

db.close();
const sha = (f: string): string => createHash('sha256').update(readFileSync(f)).digest('hex');
const stamp = new Date().toLocaleString('sv').replace(/[ :]/g, '-');
const copy = `${folder}.before-repair-${stamp}`;
mkdirSync(copy, { mode: 0o700 }); // (throws when it is there)
for (const f of readdirSync(folder)) cpSync(join(folder, f), join(copy, f), { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
chmodSync(copy, 0o700);
const list = (d: string): string[] => (readdirSync(d, { recursive: true, withFileTypes: true }) as { isFile(): boolean; parentPath: string; name: string }[]).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(d.length)).sort();
const files = list(folder);
must(files.join('\n') === list(copy).join('\n') && files.every((f) => sha(folder + f) === sha(copy + f)), `the copy is not whole: ${copy}`);
console.log(`Copied: ${files.length} files to ${copy}`);

db = open(true);
const id = (r: { db: string; store: string; key: string }): string => JSON.stringify([r.db, r.store, r.key]);
const print = (): Map<string, string> => {
  const m = new Map<string, string>();
  for (const r of db.prepare('SELECT db, store, key, v FROM records').iterate() as Iterable<{ db: string; store: string; key: string; v: Uint8Array }>) m.set(id(r), createHash('sha256').update(r.v).digest('hex'));
  for (const r of db.prepare('SELECT db, v FROM meta').iterate() as Iterable<{ db: string; v: Uint8Array }>) m.set(id({ db: r.db, store: ' meta', key: '' }), createHash('sha256').update(r.v).digest('hex'));
  return m;
};
db.exec('BEGIN IMMEDIATE');
try {
  const was = print();
  const del = db.prepare('DELETE FROM records WHERE db = ? AND store = ? AND key = ?');
  for (const p of plan) if (del.run(space, p.store, p.key).changes !== 1) throw new Error(`${p.store} ${p.key} was not there`);
  const is = print();
  for (const p of plan) if (!was.delete(id({ db: space, ...p }))) throw new Error('a row that was not there');
  if (was.size !== is.size || [...was].some(([k, h]) => is.get(k) !== h)) throw new Error('something else would change');
  integrity();
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  stop((e as Error).message);
}
integrity();
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
db.close();
console.log(`Done: ${plan.length} rows deleted, every other as it was, the database is whole.`);
console.log('Next: start the app with the account, stay on the start page until it has synced, close it, then --check.');
