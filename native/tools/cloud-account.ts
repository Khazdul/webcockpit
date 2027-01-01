// A made-up account on a local service (npm run dev:cloud), for checking the
// app's sync: [WHO=name] cloud-account.sh <address> make|list|edit|comm|characters|script <line>. Never for a real one.
import { readFileSync } from 'node:fs';
import { fetchRemote, type SyncFetch } from '../../src/cloud/space/remote';
import { derivePasswordLogin, prepareRegistration, unlockWithPassword, type AccountKeys } from '../../src/cloud/crypto';
import { fetchRunRemote } from '../../src/cloud/space/run-remote';
import { decodeRunBody } from '../../src/cloud/runs/body';
import { ItemCodec } from '../../src/cloud/sync/codec';
import { nativeSettingsSpec } from '../core/settings';
import { ITEM_SPECS } from '../../src/cloud/sync/items';
import type { Body, KindSpec } from '../../src/cloud/sync/types';
import { defaultSettings } from '../../src/settings/types';
import { SEED_CHARACTERS } from '../../tests/fixtures/characters-seed';
import type { SyncKind } from '../../shared/cloud/api';

const [address = '', what = 'list', line = ''] = process.argv.slice(2);
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(address)) throw new Error('a local service only');
const NAME = process.env.WHO ?? 'Testdwarf';
const PASSWORD = 'made up for a local test';
let cookie = '';
const ask: SyncFetch = async (path, init) => {
  const r = await fetch(address + path, { ...init, headers: { ...(init.headers as object), Origin: address, ...(cookie ? { Cookie: cookie } : {}) } });
  cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
  return r;
};
const post = async (path: string, body: unknown): Promise<any> => {
  const r = await ask(path, { method: 'POST', headers: { 'X-WC': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (r.status >= 300) throw new Error(`${path}: ${r.status} ${JSON.stringify(j)}`);
  return j;
};

let keys: AccountKeys;
if (what === 'make') {
  const p = await prepareRegistration(NAME, PASSWORD);
  await post('/api/auth/register', { name: NAME, ...p.request, label: 'test', turnstile: 'XXXX.DUMMY.TOKEN.XXXX' });
  keys = p.keys;
} else {
  const params = await (await ask(`/api/auth/params?name=${NAME}`, {})).json();
  const { authKey, kek } = await derivePasswordLogin(NAME, PASSWORD, params as never);
  const r = await post('/api/auth/login', { name: NAME, authKey, label: 'test' });
  keys = await unlockWithPassword(NAME, kek, r.wrapPw);
}
const codec = new ItemCodec(keys);
const remote = fetchRemote(ask);
const items = (await remote.changes(0)).items;
const put = async (kind: SyncKind, body: unknown): Promise<void> => {
  const spec = ITEM_SPECS[kind] as KindSpec;
  const id = await codec.serverId(kind, spec.key(body as Body));
  const r = await remote.put(kind, id, items.find((i) => i.id === id)?.rev ?? 0, await codec.seal(spec, id, body as Body));
  console.log('put', kind, r.status);
};
if (what === 'make' || what === 'edit') {
  const text = `#alias {ok} {kill orc}\n#alias {${what === 'edit' ? 'later' : 'first'}} {say from the web}\n`;
  await put('profile', { id: 'p-test', name: 'dwarf', text, created: 1, modified: Date.now() });
  if (what === 'make') {
    const s = defaultSettings();
    s.output.splitShare = 0.5;
    s.panes.timers.on = false;
    s.profile = 'dwarf';
    await put('settings', { type: 'desktop', record: s });
  }
}
if (what === 'script') await put('script', { id: 's-test', name: 'fromweb', source: `-- @name fromweb\n-- @api 1\n${line}\n`, enabled: false, created: 1, updated: Date.now() });
if (what === 'comm') {
  // "The web client" heard something today: added to the day's piece, as its engine would.
  const day = new Date().toISOString().slice(0, 10);
  const id = await codec.serverId('comm', day);
  const blob = items.find((i) => i.id === id)?.blob;
  const d = blob ? await codec.open(ITEM_SPECS.comm, id, blob) : null;
  const old = d?.ok ? ((d.body as any).records as any[]) : [];
  await put('comm', { day, records: [...old, { ...old[0], ts: Date.now(), text: `the web heard this ${Date.now()}` }] });
}
if (what === 'characters') {
  // The ten of the web's mockup, with their times as long ago as there.
  const now = Date.now();
  const id = 'A'.repeat(22);
  await put('lookImage', { id, label: 'mage', webp: readFileSync('public/tokens/p/dwarf-m-mage.webp').toString('base64'), created: now });
  await put('looks', { names: { nimloth: { look: { src: 'lib', id: 'elf-f-noldor' }, at: now, own: true }, brokkr: { look: { src: 'own', id }, at: now, own: true } } });
  for (const { name, ago, snap, notes, timeline } of SEED_CHARACTERS) {
    const at = now - ago;
    const dated = Object.fromEntries((['played', 'room', 'rent'] as const).filter((k) => snap[k]).map((k) => [k, { ...(snap[k] as object), at }]));
    await put('character', { name, snap: { ...snap, ...dated, at }, notes: { text: notes, at: notes ? at : 0 }, timeline: timeline.map((e) => ({ ...e, ago: undefined, at: now - e.ago })) });
  }
}
const bodies = fetchRunRemote(ask as never);
for (const b of (await bodies.list().catch(() => ({ bodies: [] }))).bodies) {
  // A run's body, opened as a browser would.
  const item = (await remote.changes(0)).items.find((i) => i.id === b.id);
  const d = item?.blob ? await codec.open(ITEM_SPECS.run as KindSpec, item.id, item.blob) : null;
  const runId = d?.ok ? (d.body as { runId: string }).runId : null;
  const rows = runId ? await decodeRunBody(keys.dataKey, b.id, runId, await bodies.get(b.id)) : null;
  console.log('body', b.size, 'bytes;', rows ? `${rows.meta.character}, ${rows.events.length} events, ${rows.chunks.length} chunks, ${rows.chunks.map((c) => c.text).join('').length} characters` : 'NO ITEM');
}
for (const i of (await remote.changes(0)).items) {
  if (process.env.KIND && i.kind !== process.env.KIND) continue;
  let d = i.blob ? await codec.open(ITEM_SPECS[i.kind] as KindSpec, i.id, i.blob) : null;
  if (i.blob && i.kind === 'settings' && !d?.ok) d = await codec.open(nativeSettingsSpec, i.id, i.blob);
  const b = d?.ok ? (d.body as Record<string, unknown>) : null;
  console.log(i.kind, 'rev', i.rev, i.deleted ? 'deleted' : (b?.name ?? b?.type ?? b?.character ?? b?.day ?? ''), i.kind === 'profile' ? JSON.stringify(b?.text).slice(0, 160) : i.kind === 'script' ? JSON.stringify(b?.source) : i.kind === 'comm' ? JSON.stringify((b?.records as any[]).map((r) => r.text)) : i.kind === 'run' ? JSON.stringify({ size: b?.size, rating: (b?.meta as any)?.rating }) : i.kind === 'settings' ? `off: ${Object.entries((b?.record as any)?.panes ?? {}).filter(([, p]: any) => !p.on).map(([n]) => n).join(", ")}`  : i.kind === 'character' ? JSON.stringify({ level: (b?.snap as any)?.level, notes: (b?.notes as any)?.text, timeline: (b?.timeline as any[])?.map((e) => e.text) }) : i.kind === 'timers' ? JSON.stringify(b?.state).slice(0, 400) : '');
}
