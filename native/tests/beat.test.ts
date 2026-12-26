// The app counted as one device: the web's heartbeat with the app's own view.

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { APP_AGENT, APP_SYSTEM_HEADER, APP_SYSTEMS, BROWSERS, type BeatState } from '../../shared/cloud/api';
import { resetDeviceForTest } from '../../src/cloud/beat';
import { resetConfigForTest } from '../../src/cloud/config';
import { Usage } from '../core/beat';

const MIN = 60_000;
let view: BeatState;
let stats: boolean | null;
let sent: { url: string; init: RequestInit }[];
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('DEV', false);
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.stubGlobal('host', { cloudBeats: () => true });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return { ok: stats !== null, json: async () => ({ flags: { stats } }) };
  });
  resetConfigForTest();
  [view, stats, sent] = ['menu', true, []];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const beats = (): Record<string, string>[] => sent.filter((s) => s.url === '/api/beat').map((s) => JSON.parse(String(s.init.body)) as Record<string, string>);
const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const start = async (): Promise<Usage> => {
  const u = new Usage(() => view);
  u.start();
  await wait(3000);
  return u;
};

it('says start page and game, without a cookie, and is the same device after a restart', async () => {
  const u = await start();
  view = 'playing';
  u.viewed();
  await wait(2000);
  await wait(5 * MIN);
  resetDeviceForTest();
  view = 'menu';
  await start(); // at once: what the last start said does not stand for this one
  const b = beats();
  expect(b.slice(0, 4).map((x) => x.state)).toEqual(['menu', 'playing', 'playing', 'menu']);
  expect(new Set(b.map((x) => x.device)).size).toBe(1);
  expect(b[0]).toMatchObject({ type: 'desktop', browser: 'other' });
  expect(Object.keys(b[0]!).length).toBe(5);
  expect(sent.every((s) => s.init.credentials === 'omit')).toBe(true);
});

it('gives the name the site knows the app by, and a body that every server takes', () => {
  // (Changed here alone, the app is counted as a browser again.)
  expect(readFileSync(new URL('../app/src/cloud.rs', import.meta.url), 'utf8')).toContain(`.user_agent(concat!("${APP_AGENT}", env!("CARGO_PKG_VERSION")))`);
  expect(BROWSERS).not.toContain('app');
  // The system goes with the heartbeat and nothing else, by the names Rust has for the three.
  expect(readFileSync(new URL('../app/src/cloud.rs', import.meta.url), 'utf8')).toContain(`if url.ends_with("/api/beat") {\n                req = req.header("${APP_SYSTEM_HEADER}", std::env::consts::OS);`);
  expect(APP_SYSTEMS).toEqual(['linux', 'macos', 'windows']);
});

it('is silent on a start page nobody sees, and not in a game nobody sees', async () => {
  const u = await start();
  u.seen(false);
  await wait(20 * MIN);
  expect(beats().length).toBe(1);
  u.seen(true);
  expect(beats().length).toBe(2);
  view = 'playing';
  u.viewed();
  await wait(2000);
  u.seen(false);
  await wait(10 * MIN);
  expect(beats().length).toBe(5);
});

it('nothing without the flag or where Rust says no; no answer: it asks again', async () => {
  stats = false;
  await start();
  await wait(20 * MIN);
  expect(sent.map((s) => s.url)).toEqual(['/api/config']);
  resetConfigForTest();
  [stats, sent] = [null, []];
  await start();
  expect(beats()).toEqual([]);
  stats = true;
  await wait(5 * MIN);
  expect(beats().length).toBe(1);
  sent = [];
  vi.stubGlobal('host', { cloudBeats: () => false });
  await start();
  expect(sent.length).toBeLessThan(2); // (the one above goes on)
  expect(beats()).toEqual([]);
});
