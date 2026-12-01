// Film 3's browser state (video/manuscript-3.md, stage 91): film 2's
// prepared start page (record/lib/film-state.ts: the date, MUME's clock, the
// sky, the film runs restored) on 0.31's settings (docks as tracks since
// settings version 11, so film 2's `prepareFilm` no longer fits), and
//
//   - a new profile's settings, then no panes at all: the take applies
//     Panes → Default on camera (stage 87: Character, Group, Map, Comm in
//     the right dock), the dock's look Iron · Plain · Glass (ADR 0181's
//     default);
//   - Group's NPCs All (the pony and the mercenary show unlabelled);
//   - weather and balloons off (switched on on camera);
//   - khazdul selected off camera, Herblores off.
//
// The film's fake account and the cloud's staged characters and looks are
// in record/lib/film3-cloud.ts.
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { startMenu } from '../../../scripts/lib/mume-feed.ts';
import { BREE_RUN, FILM_BACKUP, noPonyLabel } from '../../feeds/film.ts';
import { keepFilmClock } from './film-state.ts';
import { logInFilm3 } from './film3-cloud.ts';

const BACKUP_URL = '/__film/runs.jsonl.gz';

/** The film backup with the pony's label out of the Bree run's log (as film-state.ts). */
function filmBackup(): Buffer {
  const lines = gunzipSync(readFileSync(FILM_BACKUP)).toString('utf8').split('\n');
  const out = lines.map((l) => {
    if (!l.includes(BREE_RUN) || !l.startsWith('{"type":"chunk"')) return l;
    const d = JSON.parse(l) as { text: string };
    d.text = d.text
      .split('\n')
      .flatMap((t) => {
        if (t.length < 17 || t[16] !== ' ') return [t];
        const body = noPonyLabel(t.slice(17));
        return body === null ? [] : [`${t.slice(0, 17)}${body}`];
      })
      .join('\n');
    return JSON.stringify(d);
  });
  return gzipSync(Buffer.from(out.join('\n'), 'utf8'));
}

export interface Film3Prep {
  /** Panes on before the camera rolls (none for take A; the Default layout's for the later takes). */
  defaultLayout?: boolean;
  /** Weather effects on (the later takes). */
  weather?: boolean;
  /** Balloons on with the weather (default true; off for a take whose fast pre-play would launch some). */
  balloons?: boolean;
  /** (Unused since owner round 2: the dock stays Iron · Plain · Glass the whole film.) */
  finalDock?: boolean;
}

/** Opens the start page and prepares film 3's state (see the top). Stays on the start page. */
export async function prepareFilm3(page: Page, o: Film3Prep = {}): Promise<void> {
  await keepFilmClock(page);
  await page.route(`**${BACKUP_URL}`, (r) => r.fulfill({ body: filmBackup(), contentType: 'application/gzip' }));
  await page.goto('/?cloudtest');
  await startMenu(page);
  // logged in first: the settings and the runs then go to the account's own space
  await logInFilm3(page);
  await page.waitForFunction(() => (window as unknown as { __wc?: unknown }).__wc !== undefined);
  await page.evaluate(
    async ({ url, o }) => {
      type D = {
        weather: { enabled: boolean; balloons: boolean };
        panes: Record<string, { on: boolean }>;
        profile: string;
        group: { npcMode: string };
        timers: { groups: Record<string, { enabled: boolean }> };
        dockLook: { theme: string; color: string; border: boolean; background: string };
      };
      const wc = (window as unknown as {
        __wc: {
          settings: { update(fn: (d: D) => void): void };
          shell: { profiles: { init(): Promise<void>; get(n: string): Promise<unknown> } };
          runs(): Promise<{ restore(b: Blob): Promise<unknown> }>;
        };
      }).__wc;
      wc.settings.update((d) => {
        d.weather.enabled = !!o.weather;
        d.weather.balloons = !!o.weather && o.balloons !== false;
        for (const p of Object.keys(d.panes)) d.panes[p]!.on = false;
        if (o.defaultLayout) for (const p of ['character', 'group', 'map', 'comm']) if (d.panes[p]) d.panes[p]!.on = true;
        d.profile = 'khazdul';
        d.group.npcMode = 'all';
        if (d.timers.groups.herb) d.timers.groups.herb.enabled = false;
        d.dockLook = { theme: 'iron', color: 'black', border: true, background: 'glass' };
      });
      await wc.shell.profiles.init();
      if (!(await wc.shell.profiles.get('khazdul'))) throw new Error('the bundled khazdul profile is missing');
      const lib = await wc.runs();
      await lib.restore(await (await fetch(url)).blob());
    },
    { url: BACKUP_URL, o },
  );
  await page.waitForTimeout(600);
}

/** Take A's layout and Comm settings after its Comm moves (`film3-a.layout.json`), into the page's settings. */
export async function applyTakeALayout(page: Page, file: string): Promise<void> {
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { layout: unknown; comm: unknown };
  await page.evaluate((v) => {
    const wc = (window as unknown as { __wc: { settings: { update(fn: (d: { layout: unknown; comm: unknown }) => void): void } } }).__wc;
    wc.settings.update((d) => {
      d.layout = v.layout;
      d.comm = v.comm;
    });
  }, saved);
  await page.waitForTimeout(500);
}
