// Film 3, take A (video/manuscript-3.md draft 5, acts 0-3, and the desktop
// part of act 4): one continuous desktop take on 0.31, timed by picture.
// Times are film seconds from the `film0` marker. Built from film2-a.ts.
//
//   act 0  the start page at night, logged in with the film's fake account
//          (Characters in the menu); the shooting star; Enter MUME; MUME's
//          welcome screen; the name and the masked password
//   act 1  Gittan in Bree, no panes; at once Panes → Default (Character,
//          Group, Map, Comm in the right dock, Iron · Plain · Glass); the
//          run's pony led and grouped (it enters Group: NPCs All); Thyra on
//          Public, Eilwen's tell, Gittan's answer in Comm's reply line,
//          Eilwen's two answers; the mercenary (10 silver refused, 1 gold,
//          grouped); Settings: Weather effects on, Balloons on; Appearance:
//          Paper, Teal, Black
//   act 2  rain, heavy rain, the strike (the dock stays Iron · Plain ·
//          Glass); out of the West Gate; the spells (stones on the card)
//   act 3  the storm clears; the walk; the first wolf to its kill, whose
//          balloon rises: held about 6 s on the desktop; `l` and the second
//          wolf's `k wolf` from the `sync` marker (the device act's clock)
//
// Staged: the weather, the mercenary's arrival line, the Comm lines
// (invented names; their looks in the film's fakes: record/lib/film3-cloud.ts).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { type DevWindow, type Step, lineBytes, play, sleep } from '../../../scripts/lib/mume-feed.ts';
import { DEVICES3 as DEVICES } from '../../src/devices.ts';
import { arrival } from '../../feeds/arrival.ts';
import { BREE3_ARRIVAL_COMM, BREE_REPLY, BREE_REPLY_ANSWERS, commMine, commStep } from '../../feeds/comm.ts';
import { BREE_RUN, FILM_BACKUP, film3Line } from '../../feeds/film.ts';
import { applyGittanInfo, infoResponder } from '../lib/film3-info.ts';
import { readCapture } from '../lib/community.ts';
import { CLEAR_NIGHT, FILM_PAGE, freshStart, shootingStar } from '../lib/film-state.ts';
import { film3Server, serveFilm3 } from '../lib/film3-cloud.ts';
import { prepareFilm3 } from '../lib/film3-state.ts';
import { filmUi } from '../lib/film-ui.ts';
import { Pointer, seeded } from '../lib/mouse.ts';
import { type LoginMock, mockMumeLogin } from '../lib/mume-login.ts';
import { type Excerpt, type Run, excerptFeed, loadBackup } from '../lib/run-feed.ts';
import type { Scene } from '../lib/scene.ts';
import type { Marks } from '../lib/timeline.ts';
import { deviceSteps3 } from './film3-devices.ts';

const SEED = 20261201;

/** The cockpit's cell (CSS px) at 1600 × 900. */
const CELL = { w: 10, h: 900 / 49 } as const;
/** The right dock's width (cells): Default's 50 less two (owner round 3, item 5). */
export const DOCK_W = 48;
/** Take A's layout once Comm is back and folded, which the later desktop takes start from. */
export const LAYOUT_FILE = fileURLToPath(new URL('../../public/recordings/film3-a.layout.json', import.meta.url));

interface Segment {
  name: string;
  at: number;
  ex: Excerpt;
  typeDelay?: number;
  staged?: Step[];
}

const ex = (e: Omit<Excerpt, 'run' | 'rewrite'>): Excerpt => ({ run: BREE_RUN, rewrite: film3Line, ...e });
export const MERC_PROMPT = '*# R Mana:Burning>';

const OPEN = { shoot: 5.0, enter: 11.5, name: 20.0, password: 22.0 } as const;
const ARRIVE_AFTER_MS = 650;

/** The run's segments after the arrival (film2-a's, moved for Default and the dock's looks). */
export const SEGMENTS3: Segment[] = [
  { name: 'pony', at: 31.5, ex: ex({ from: 5.6, to: 9.0, primeFrom: 5.6, speed: 1.6, maxGap: 0.8 }), typeDelay: 80 },
  { name: 'fountain', at: 33.7, ex: ex({ from: 9.0, to: 15.8, primeFrom: 9.0, speed: 2.4, maxGap: 0.6, drop: [[12.05, 12.3], [13.85, 14.0]], dropCmds: [/^label /] }), typeDelay: 80 },
  { name: 'public', at: 37.1, ex: ex({ from: 15.8, to: 15.8 }), staged: [commStep(BREE3_ARRIVAL_COMM[0]!, MERC_PROMPT)] },
  { name: 'eilwen', at: 38.5, ex: ex({ from: 15.8, to: 15.8 }), staged: [commStep(BREE3_ARRIVAL_COMM[1]!, MERC_PROMPT)] },
  { name: 'merc-arrives', at: 51.7, ex: ex({ from: 64.6, to: 64.6 }), staged: [{ out: Buffer.concat(['', 'A citizen mercenary has arrived from the west.', '', MERC_PROMPT].map(lineBytes)) }] },
  { name: 'merc', at: 52.9, ex: ex({ from: 64.6, to: 65.5, primeFrom: 15.8, speed: 1 }), typeDelay: 45 },
  { name: 'merc-gold', at: 56.6, ex: ex({ from: 67.5, to: 68.0, primeFrom: 65.5, speed: 1 }), typeDelay: 45 },
  { name: 'merc-group', at: 58.7, ex: ex({ from: 70.7, to: 71.3, primeFrom: 68.0, speed: 1 }), typeDelay: 45 },
  { name: 'gate', at: 95.9, ex: ex({ from: 80.6, to: 83.7, primeFrom: 71.4, speed: 2.2, maxGap: 0.5 }), typeDelay: 55 },
  { name: 'casts', at: 99.3, ex: ex({ from: 84.5, to: 94.0, primeFrom: 83.7, speed: 2, maxGap: 0.6 }), typeDelay: 55 },
  // from here the film shows the stepped take film3-balloon (the same steps on the frame clock)
  { name: 'walk', at: 107.0, ex: ex({ from: 94.4, to: 103.6, primeFrom: 94.0, speed: 2, maxGap: 0.5, drop: [[98.6, 98.85]] }), typeDelay: 55 },
  { name: 'wolf1', at: 112.0, ex: ex({ from: 103.6, to: 116.6, primeFrom: 103.6, speed: 1.4, maxGap: 1.2, dropCmds: [/^get coins/] }), typeDelay: 70 },
  { name: 'look', at: 126.8, ex: ex({ from: 116.6, to: 119.0, primeFrom: 116.6, speed: 1, maxGap: 0.8, dropCmds: [/^get coins/] }), typeDelay: 70 },
];

const UI = {
  panes: 23.0,
  default: 23.8,
  chat: 41.5,
  reply: 43.1,
  replyAnswers: [48.1, 49.7] as const,
  settings: 61.0,
  weatherTab: 63.0,
  weatherOn: 65.3,
  balloonsOn: 67.9,
  appearance: 70.3,
  backgrounds: [
    ['#f4ecd8', 72.5],
    ['#000000', 76.5],
  ] as const,
  settingsClose: 78.5,
  // Comm out of the right dock to float, to the top dock, back to its place; its chat list folded (owner round 3)
  commFloat: 80.5,
  commTop: 84.9,
  commBack: 89.3,
  commFold: 93.5,
} as const;

export const SKY3 = { rain: 84.9, heavy: 87.9, strike: 90.9, strikeLeadMs: 210, clear: 97.5 } as const;
/** The clear night after the storm, its light fog kept (the fog moves slowly: it would still be thinning at the cut to film3-balloon). */
export const AFTER_STORM = { ...CLEAR_NIGHT, fog: '-' } as const;
const SKY = SKY3;

export function segmentSteps(runs: Map<string, Run>, seg: Segment): Step[] {
  if (seg.staged) return seg.staged.map((s) => ({ ...s, at: 0 }));
  const f = excerptFeed(runs, seg.ex);
  // (owner round 2, item 2) not `Char.Name` again: the client reloads the character's timers on it,
  // which dropped the spells just cast, so they never showed as stones on the card
  const prime = f.prime.filter((s) => !('out' in s && s.out.includes('Char.Name')));
  return [...prime.map((s) => ({ ...s, at: 0 })), ...f.steps];
}

async function opening(page: Page, marks: Marks, login: LoginMock, arrive: ReturnType<typeof arrival>, pointer: Pointer) {
  await freshStart(page, undefined, 'cloudtest');
  await page.locator('.wc-start .wc-sm-item[data-key="characters"]').first().waitFor({ timeout: 20_000 }).catch(() => console.warn('  no Characters in the menu'));
  await page.keyboard.press('ArrowUp');
  await sleep(300);
  marks.mark('start', 'the start page is up');
  marks.mark('active', 'the take');
  const film0 = Date.now() + 1200;
  marks.markAt(film0, 'film0', 'film 0:00');
  const T = (s: number): number => film0 + s * 1000;
  const until = async (ms: number): Promise<void> => {
    const w = ms - Date.now();
    if (w > 0) await sleep(w);
  };
  await pointer.place(1240, 770);
  await until(T(OPEN.shoot));
  await shootingStar(page, { x: 0.64, y: 0.05, dir: 1, angle: 0.48 });
  marks.mark('shoot', 'a shooting star');
  const menu = (key: string) => page.locator(`.wc-start .wc-sm-item[data-key="${key}"] .wc-sm-label`).first();
  marks.markAt(await pointer.clickAt(menu('enter'), T(OPEN.enter)), 'enter', 'Enter MUME');
  await page.waitForFunction(() => /^login/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''));
  const input = page.locator('.wc-input-field');
  await input.focus();
  const rnd = seeded(SEED + 1);
  const typeTo = async (text: string, enterAt: number): Promise<void> => {
    const gaps = [...text].map(() => 85 + rnd() * 120);
    const total = gaps.reduce((a, b) => a + b, 0) + 120 + rnd() * 120;
    await until(enterAt - total);
    for (const [i, ch] of [...text].entries()) {
      await page.keyboard.type(ch);
      await sleep(gaps[i]!);
    }
    await until(enterAt);
    await page.keyboard.press('Enter');
  };
  await typeTo('Gittan', T(OPEN.name));
  await typeTo('starlight', T(OPEN.password));
  const server = login.server()!;
  const arrivedAt = T(OPEN.password) + ARRIVE_AFTER_MS;
  await until(arrivedAt);
  server.send('out' in arrive.arrive ? arrive.arrive.out : Buffer.alloc(0));
  marks.mark('arrive', 'Gittan arrives');
  await until(arrivedAt + arrive.from * 1000);
  await play(page, server, arrive.steps, { typeDelay: 110, onStep: (st) => ('cmd' in st ? marks.mark('cmd', st.cmd) : undefined) });
  // her real info, as the client's login poll would bring it
  await applyGittanInfo(page);
  for (const k of ['banner', 'name', 'password'] as const) {
    const t = login.at[k];
    if (t !== undefined) marks.markAt(t, k, `MUME: ${k}`);
  }
  return { T, until, server };
}

/** The page's date: a minute after the community capture (as film 2's takes). */
export const film3Page = () => ({ ...FILM_PAGE, now: readCapture().capturedAt + 60_000 });

export const film3A: Scene = {
  mode: 'intel-1.2-png',
  get page() {
    return film3Page();
  },

  async setup(page) {
    await serveFilm3(page, await film3Server());
    await prepareFilm3(page);
    const info = infoResponder(MERC_PROMPT);
    const login = await mockMumeLogin(page, { onLine: (l, ws) => void info.line(l, ws) });
    const runs = loadBackup(FILM_BACKUP);
    const tail = deviceSteps3(runs).filter((s) => (s.at ?? 0) < (DEVICES.toTablet + 1.5) * 1000);
    return { info, login, arrival: arrival({ to: 5.6, speed: 2, rewrite: film3Line }, { xmlLink: true }), tail, segments: SEGMENTS3.map((s) => ({ seg: s, steps: segmentSteps(runs, s) })) };
  },

  async run({ page, marks }, state) {
    const pointer = new Pointer(page, SEED);
    const { T, until, server } = await opening(page, marks, state.login as LoginMock, state.arrival as ReturnType<typeof arrival>, pointer);
    const segs = state.segments as { seg: Segment; steps: Step[] }[];
    let syncAt = 0;

    const game = (async () => {
      for (const { seg, steps } of segs) {
        await until(T(seg.at));
        marks.mark('segment', seg.name);
        // her shield and armour are cast in this segment: the hidden poll answers her shields with them on
        if (seg.name === 'walk') (state.info as ReturnType<typeof infoResponder>).spelled(true);
        await play(page, server, steps, { typeDelay: seg.typeDelay ?? 70, onStep: (st) => ('cmd' in st ? marks.mark('cmd', st.cmd) : undefined) });
        if (seg.name === 'casts') await applyGittanInfo(page, true);
        if (seg.name === 'look') syncAt = T(seg.at) + excerptFeed(loadBackup(FILM_BACKUP), seg.ex).durationMs;
      }
      await until(syncAt);
      marks.markAt(syncAt, 'sync', 'run 119 s: the device act');
      await play(page, server, state.tail as Step[], { typeDelay: 70, onStep: (st) => ('cmd' in st ? marks.mark('cmd', st.cmd) : undefined) });
    })();

    const ui = (async () => {
      const u = filmUi(page, pointer, marks);
      const { mb, close } = u;
      const choose = (el: Locator, at: number, kind: string, label: string, wait = 2.0): Promise<void> => u.choose(el, T(at), kind, label, wait);

      // Panes → Default: the right dock comes in
      await pointer.clickAt(mb('panes'), T(UI.panes));
      const def = page.locator('.wc-pop-panes button.wc-pop-lay[data-layout="default"]');
      await def.waitFor({ state: 'visible', timeout: 3000 }).catch(() => console.warn('  no Default in Panes'));
      await sleep(350);
      marks.markAt(await pointer.clickAt(def, T(UI.default), { quick: true }), 'default', 'Default');
      // the right dock two cells narrower than Default's (owner round 3, item 5), in the same moment
      await page.evaluate((w) => {
        const wc = (window as unknown as { __wc: { settings: { update(fn: (d: { layout: { docks: { right: { tracks: { size: number }[] } } } }) => void): void } } }).__wc;
        wc.settings.update((d) => {
          for (const t of d.layout.docks.right.tracks) t.size = w;
        });
      }, DOCK_W);
      // (owner round 5, item 1) when every pane of the dock is drawn: the map read and the card's portrait in;
      // the composition cuts from the press to this moment, so the dock comes in as one
      void (async () => {
        await page.locator('.wc-pane-map .wc-pane-content[data-map-state="loaded"]').waitFor({ timeout: 15_000 }).catch(() => console.warn('  the map did not load'));
        await page
          .waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.wc-pane[data-pane="character"] img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 8000 })
          .catch(() => console.warn('  the card art is late'));
        await sleep(450);
        marks.mark('dock-ready', 'every pane drawn');
      })();
      await sleep(300);
      await close();
      const ons = await page.evaluate(() => {
        const st = (window as unknown as { __wc: { settings: { get(): { panes: Record<string, { on?: boolean }> } } } }).__wc.settings.get();
        return Object.entries(st.panes).filter(([, v]) => v.on).map(([k]) => k).join(', ');
      });
      console.log(`  Default: ${ons}`);
      await pointer.moveTo(700, 600);

      // Eilwen's chat in the docked Comm, Gittan's answer in its reply line, Eilwen's two answers
      const cm = page.locator('.wc-pane[data-pane="comm"]');
      await choose(cm.locator('.wc-cm-ent[aria-label^="Eilwen"]').first(), UI.chat, 'chat', 'Eilwen', 1.6);
      const reply = cm.locator('.wc-cm-rinput, .wc-cm-reply input').first();
      marks.markAt(await pointer.clickAt(reply, T(UI.reply)), 'reply', 'the reply line');
      await sleep(250);
      const rr = seeded(SEED + 7);
      for (const ch of BREE_REPLY.text) {
        await page.keyboard.type(ch);
        await sleep(30 + rr() * 25);
      }
      await sleep(300);
      await page.keyboard.press('Enter');
      marks.mark('reply-sent', 'the reply sent');
      await sleep(150);
      server.send(commMine(BREE_REPLY.to, BREE_REPLY.text, MERC_PROMPT).out);
      if (Date.now() > T(UI.replyAnswers[0]!) - 900) console.warn(`  the reply was sent late: ${((Date.now() - T(0)) / 1000).toFixed(1)} s`);
      for (const [i, m] of BREE_REPLY_ANSWERS.entries()) {
        await until(T(UI.replyAnswers[i]!));
        server.send(commStep(m, MERC_PROMPT).out);
        marks.mark('reply-answer', m.text);
      }
      await pointer.moveTo(760, 640);

      // Settings: Weather effects on, Balloons on; Appearance: the backgrounds
      const sp = page.locator('.wc-sp-settings');
      const tab = (id: string) => sp.locator(`.wc-ck-tab[data-tab="${id}"]`);
      marks.markAt(await pointer.clickAt(mb('settings'), T(UI.settings)), 'settings', 'Settings opens');
      marks.markAt(await pointer.clickAt(tab('weather'), T(UI.weatherTab)), 'tab', 'weather');
      await choose(sp.locator('.wc-ck-tg[aria-label="Weather effects"]').first(), UI.weatherOn, 'weather-on', 'Weather effects on');
      await page.evaluate(async (pin) => {
        const w = window as unknown as DevWindow;
        await w.__wc!.weather();
        w.__weather!.jump(pin);
      }, CLEAR_NIGHT);
      await choose(sp.locator('.wc-sp-wx-balloons .wc-ck-tg').first(), UI.balloonsOn, 'balloons-on', 'Balloons on');
      const bal = await page.evaluate(() => (window as unknown as { __wc: { settings: { get(): { weather: { enabled: boolean; balloons: boolean } } } } }).__wc.settings.get().weather);
      if (!bal.enabled || !bal.balloons) console.warn(`  weather ${bal.enabled}, balloons ${bal.balloons}`);
      marks.markAt(await pointer.clickAt(tab('appearance'), T(UI.appearance)), 'tab', 'appearance');
      const bg = sp.locator('.wc-ck-dd[aria-label="Background"]');
      const opt = (hex: string) => page.locator(`.wc-ck-list[aria-label="Background"] .wc-ck-opt[data-value="${hex}"]`);
      for (const [hex, at] of UI.backgrounds) {
        await pointer.clickAt(bg, T(at) - 700, { quick: true });
        marks.markAt(await pointer.clickAt(opt(hex), T(at), { quick: true }), 'background', hex);
      }
      await until(T(UI.settingsClose));
      await close();
      marks.mark('settings-closed', 'Settings closes');
      await pointer.moveTo(800, 560);

      // (owner round 2, item 3: no dock looks; the dock stays Iron · Plain · Glass)
      // Comm: out of the right dock to float, then to the top dock, then back to its place in the right dock
      const cmPane = (): Locator => page.locator('.wc-pane[data-pane="comm"]').first();
      const grab = async (at: number): Promise<void> => {
        const bx = (await cmPane().boundingBox())!;
        await pointer.hoverPoint(bx.x + Math.min(bx.width * 0.35, 120), bx.y + CELL.h * 0.5, T(at) - 900);
      };
      const where = async (): Promise<string> =>
        page.evaluate(() => {
          const l = (window as unknown as { __wc: { settings: { get(): { layout: { docks: Record<string, { tracks: { items: { id?: string }[] }[] }>; floating: { id: string }[] } } } } }).__wc.settings.get().layout;
          for (const [k, d] of Object.entries(l.docks)) if (d.tracks.some((t) => t.items.some((i) => i.id === 'comm'))) return k;
          return l.floating.some((f) => f.id === 'comm') ? 'floating' : '?';
        });
      type Tracks = { tracks: { items: { id?: string; desired?: number }[] }[] };
      const commDesired = await page.evaluate(() => {
        const r = (window as unknown as { __wc: { settings: { get(): { layout: { docks: { right: { tracks: { items: { id?: string; desired?: number }[] }[] } } } } } } }).__wc.settings.get().layout.docks.right;
        for (const t of r.tracks) for (const i of t.items) if (i.id === 'comm') return i.desired ?? null;
        return null;
      });
      await grab(UI.commFloat);
      marks.markAt(await pointer.dragTo(640, 360, T(UI.commFloat), { ms: 1300, holdMs: 400 }), 'comm-float', 'Comm floats');
      await sleep(400);
      console.log(`  Comm: ${await where()}`);
      await grab(UI.commTop);
      marks.markAt(await pointer.dragTo(800, 3, T(UI.commTop), { ms: 1300, holdMs: 600 }), 'comm-top', 'Comm in the top dock');
      await sleep(400);
      console.log(`  Comm: ${await where()}`);
      await grab(UI.commBack);
      // back under the map, at the right dock's foot
      marks.markAt(await pointer.dragTo(1460, 880, T(UI.commBack), { ms: 1500, holdMs: 700 }), 'comm-back', 'Comm back in the right dock');
      // at the height it had before (a drop gives it the room at the dock's foot)
      if (commDesired !== null)
        await page.evaluate((h) => {
          const wc = (window as unknown as { __wc: { settings: { update(fn: (d: { layout: { docks: { right: Tracks } } }) => void): void } } }).__wc;
          wc.settings.update((d) => {
            for (const t of d.layout.docks.right.tracks) for (const i of t.items) if (i.id === 'comm') i.desired = h;
          });
        }, commDesired);
      await sleep(500);
      const order = await page.evaluate(() => JSON.stringify((window as unknown as { __wc: { settings: { get(): { layout: { docks: { right: unknown } } } } } }).__wc.settings.get().layout.docks.right));
      console.log(`  right dock: ${order}`);
      // its chat list folded away (the handle at the list's edge)
      const handle = cmPane().locator('.wc-cm-handle').first();
      await handle.waitFor({ state: 'visible', timeout: 2000 }).catch(() => console.warn('  no chat list handle'));
      marks.markAt(await pointer.clickAt(handle, T(UI.commFold)), 'comm-fold', 'the chat list folded');
      await sleep(600);
      // the layout as it now stands, for the later takes (film3-balloon, film3-b)
      const layout = await page.evaluate(() => {
        const st = (window as unknown as { __wc: { settings: { get(): { layout: unknown; comm: unknown } } } }).__wc.settings.get();
        return JSON.stringify({ layout: st.layout, comm: st.comm });
      });
      writeFileSync(LAYOUT_FILE, layout);
      await pointer.hoverAt(page.locator('.wc-input-field'), T(UI.commFold + 1.5));
    })();

    const sky = (async () => {
      const jump = (pin: Record<string, unknown>) => page.evaluate((p) => (window as unknown as DevWindow).__weather!.jump(p), pin);
      await until(T(SKY.rain));
      await jump({ weather: "'", fog: '-' });
      marks.mark('rain', 'clouds and light rain');
      await until(T(SKY.heavy));
      await jump({ weather: '"', fog: '-' });
      marks.mark('heavy', 'heavy rain');
      await until(T(SKY.strike) - SKY.strikeLeadMs);
      await page.evaluate(() => (window as unknown as DevWindow).__weather!.emit('strike', { storm: true }));
      marks.markAt(T(SKY.strike), 'strike', 'the strike');
      await until(T(SKY.clear));
      // (owner round 4, item 1) eased, not at once: the controller's smooth pin (the dev hook's `jump` snaps)
      await page.evaluate((p) => {
        const w = window as unknown as { __wc: { app: { weather: { controller: { pin(p: unknown, o?: { smooth?: boolean }): void } | null } } } };
        w.__wc.app.weather.controller?.pin(p, { smooth: true });
      }, AFTER_STORM);
      marks.mark('clear', 'the storm clears');
    })();

    // the balloon: noted when it is up
    const balloon = (async () => {
      await until(T(SEGMENTS3.find((s) => s.name === 'wolf1')!.at));
      const ok = await page
        .waitForFunction(() => document.querySelector('.wc-balloon, [data-balloon], .wc-wx-balloon') !== null, null, { timeout: 25_000 })
        .then(() => true, () => false);
      marks.mark('balloon', ok ? 'the balloon is up' : 'no balloon element seen');
      if (!ok) console.warn('  no balloon element seen (check the picture)');
      const sh = await page.locator('.wc-pane[data-pane="character"]').first().textContent().catch(() => '');
      if (!/50/.test(sh ?? '')) console.warn('  the Character card may not show OB 50');
    })();

    await Promise.all([game, ui, sky, balloon]);
    await until(syncAt + (DEVICES.toTablet + 1.5) * 1000);
    marks.mark('active-end', 'the take');
  },
};

