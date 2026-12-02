// Film 3's balloon stretch (owner round 1 on film 3, item 9: the balloon must
// rise without a stutter): take A from the walk into the hills to the
// desktop part of the device act, frame-stepped (record/lib/frame-clock.ts,
// as the balloon film) so every film frame is a new picture at the page's
// real pace. The film cuts from film3-a to this take on the walk's first
// command; the device act's desktop is this take (its `sync`).
//
// Off camera it is brought to take A's moment: the same login, Panes →
// Default, Eilwen's chat open, the same segments and Comm lines sent fast,
// the dock Iron · Grey · Glass, weather and balloons on at the clear night.
// On camera: the walk, the first wolf to its kill (the balloon), the hold,
// `l`, the second wolf's `k wolf` (sync) and the device act's first
// seconds, on the frame clock.
import type { WebSocketRoute } from '@playwright/test';
import { type DevWindow, type Step, gmcpBytes, lineBytes, play, sleep } from '../../../scripts/lib/mume-feed.ts';
import { DEVICES3 as DEVICES } from '../../src/devices.ts';
import { arrival } from '../../feeds/arrival.ts';
import { BREE_REPLY, BREE_REPLY_ANSWERS, commMine, commStep } from '../../feeds/comm.ts';
import { FILM_BACKUP, film3Line } from '../../feeds/film.ts';
import { FILM_NIGHT, freshStart } from '../lib/film-state.ts';
import { film3Server, serveFilm3 } from '../lib/film3-cloud.ts';
import { applyGittanInfo, infoResponder } from '../lib/film3-info.ts';
import { applyTakeALayout, prepareFilm3 } from '../lib/film3-state.ts';
import { mockMumeLogin } from '../lib/mume-login.ts';
import { excerptFeed, loadBackup } from '../lib/run-feed.ts';
import type { Scene } from '../lib/scene.ts';
import { balloonList } from '../lib/balloon-state.ts';
import { AFTER_STORM, LAYOUT_FILE, MERC_PROMPT, SEGMENTS3, film3Page, segmentSteps } from './film3-a.ts';
import { deviceSteps3 } from './film3-devices.ts';

/** The take's first frame is this long before the walk (film s). */
const LEAD_S = 1.0;
/** Added to the run's experience from the first wolf's death on: none since owner round 9 (the kill's own 471 xp, Superb against the rabbits' 150). */
const KILL_XP = 0;
/** The earlier session's kills and their experience each. */
const PRIOR_KILLS = 6;
const PRIOR_XP = 150;
const FROM = SEGMENTS3.findIndex((s) => s.name === 'walk');

export const film3Balloon: Scene = {
  mode: 'intel-1.2-png',
  get page() {
    return film3Page();
  },
  stepped: { workers: 2, x: 0 },

  async setup(page) {
    await serveFilm3(page, await film3Server());
    await prepareFilm3(page, { weather: true, finalDock: true });
    const info = infoResponder(MERC_PROMPT);
    const login = await mockMumeLogin(page, { onLine: (l, ws) => void info.line(l, ws) });
    const enter = async (): Promise<WebSocketRoute> => {
      await freshStart(page, FILM_NIGHT, 'cloudtest');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /^login/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''));
      await sleep(1500);
      await page.locator('.wc-input-field').focus();
      await page.keyboard.type('Gittan\n', { delay: 30 });
      await sleep(400);
      await page.keyboard.type('starlight\n', { delay: 30 });
      await sleep(700);
      return login.server()!;
    };
    const server = await enter();
    const a = arrival({ to: 5.6, speed: 2, rewrite: film3Line }, { xmlLink: true });
    server.send('out' in a.arrive ? a.arrive.out : Buffer.alloc(0));
    await play(page, server, a.steps.map(({ at: _at, ...s }) => s as Step));
    // (owner round 8, item 2) Six small kills first, off camera and far above what the cut shows, with the
    // balloons off: the client then has a median to rate the first wolf by (with fewer than five kills
    // it says "calibrating"), and it rates the wolf Superb by its staged experience
    const setBalloons = (on: boolean) =>
      page.evaluate((v) => (window as unknown as { __wc: { settings: { update(fn: (d: { weather: { balloons: boolean } }) => void): void } } }).__wc.settings.update((d) => (d.weather.balloons = v)), on);
    await setBalloons(false);
    // (the client counts a kill's experience from the kill before it: the last of these ends on the run's
    // figure just before the wolf's death, 28,338,334, so the wolf's balloon reads the run's own 471)
    const base = 28_338_334 - PRIOR_KILLS * PRIOR_XP;
    server.send(gmcpBytes(`Char.Vitals ${JSON.stringify({ xp: base })}`));
    for (let i = 0; i < PRIOR_KILLS; i++) {
      server.send(Buffer.concat([lineBytes(''), lineBytes('A rabbit is dead! R.I.P.'), lineBytes('You receive your share of experience.'), gmcpBytes(`Char.Vitals ${JSON.stringify({ xp: base + (i + 1) * PRIOR_XP })}`), lineBytes(MERC_PROMPT)]));
      await sleep(700);
    }
    await sleep(1500);
    await setBalloons(true);
    // Panes → Default, as take A
    await page.locator('.wc-mb[data-mb="panes"]').click();
    await page.locator('.wc-pop-panes button.wc-pop-lay[data-layout="default"]').click();
    await sleep(300);
    await page.keyboard.press('Escape');
    const runs = loadBackup(FILM_BACKUP);
    for (const seg of SEGMENTS3.slice(0, FROM)) {
      await play(page, server, segmentSteps(runs, seg).map(({ at: _at, ...s }) => s as Step));
      if (seg.name === 'eilwen') {
        await page.locator('.wc-pane[data-pane="comm"] .wc-cm-ent[aria-label^="Eilwen"]').first().click();
        server.send(commMine(BREE_REPLY.to, BREE_REPLY.text, MERC_PROMPT).out);
        for (const m of BREE_REPLY_ANSWERS) server.send(commStep(m, MERC_PROMPT).out);
      }
      await sleep(150);
    }
    info.spelled(true);
    // take A's layout after its Comm moves (the chat list folded): after the chat was opened
    await applyTakeALayout(page, LAYOUT_FILE);
    await applyGittanInfo(page, true);
    await page.evaluate(async (pin) => {
      const w = window as unknown as DevWindow;
      await w.__wc!.weather();
      w.__weather!.jump(pin);
    }, AFTER_STORM);
    await page.locator('.wc-input-field').fill('');
    await page.locator('.wc-input-field').focus();
    await page.mouse.move(700, 870);
    await sleep(4000);
    if (process.env.FILM3_DEBUG) {
      const d = await page.evaluate(() => JSON.stringify((window as unknown as { __wc: { app: { game: { timers: { snapshot(): unknown } } } } }).__wc.app.game.timers.snapshot()).slice(0, 600));
      console.log(`  timers: ${d}`);
    }
    const segs = SEGMENTS3.slice(FROM).map((s) => ({ seg: s, steps: segmentSteps(runs, s), ms: excerptFeed(runs, s.ex).durationMs }));
    // the desktop's game on to the camera's move in on the tablet (only the game's output once the tablet has it)
    const runTo = (DEVICES.desktopRunsTo ?? DEVICES.toTablet) + 0.6;
    const tail0 = deviceSteps3(runs).filter((s) => (s.at ?? 0) < runTo * 1000 && ((s.at ?? 0) < DEVICES.toTablet * 1000 || 'out' in s));
    // (owner round 8, item 2) the first wolf's kill rated Superb by the client itself: from its death on,
    // the GMCP experience runs KILL_XP higher, so the kill's XP is well past 2.5 × the chain's median
    let dead = false;
    const bump = (st: Step): Step => {
      if (!('out' in st)) return st;
      let t = st.out.toString('latin1');
      if (!dead && t.includes('is dead! R.I.P.')) dead = true;
      if (!dead) return st;
      t = t.replace(/"xp":(\d+)/g, (_m, n: string) => `"xp":${Number(n) + KILL_XP}`);
      return { ...st, out: Buffer.from(t, 'latin1') };
    };
    for (const sg of segs) sg.steps = sg.steps.map(bump);
    const tail = tail0.map(bump);
    return { server, segs, tail };
  },

  async run({ page, marks, clock }, state) {
    if (!clock) throw new Error('film3-balloon runs on the frame clock');
    const server = state.server as WebSocketRoute;
    const segs = state.segs as { seg: (typeof SEGMENTS3)[number]; steps: Step[]; ms: number }[];
    await clock.frame();
    const t0 = clock.t0;
    const walkAt = segs[0]!.seg.at;
    /** Epoch ms of film s (take A's film clock). */
    const T = (s: number): number => t0 + (s - walkAt + LEAD_S) * 1000;
    marks.markAt(t0, 'active', 'the take');
    marks.markAt(t0, 'start', 'the take starts');
    const mark = (kind: string, label: string): void => marks.markAt(clock.now(), kind, label);
    // the balloon's rise noted in its frame (the composition's caption starts there)
    let watchBalloon = false;
    clock.onFrame = async () => {
      if (!watchBalloon) return;
      const list = await balloonList(page).catch(() => []);
      if (list.length) {
        watchBalloon = false;
        mark('balloon-up', `${list[0]!.face}`);
        console.log(`  the balloon: ${JSON.stringify(list[0])}`);
      }
    };

    /** A segment's steps on the clock: output at its time, a command typed then (its Enter after the keys). */
    const playOn = async (steps: Step[], at0: number, typeDelay: number): Promise<void> => {
      for (const st of steps) {
        if ('out' in st) {
          await clock.until(at0 + (st.at ?? 0));
          server.send(st.out);
          await sleep(40);
        } else if ('cmd' in st) {
          // typed so that its Enter lands at its time (owner round 6, item 2: the bolt then lands its
          // 1–2 s after the concentration, not at once after a late Enter)
          await clock.until(at0 + (st.at ?? 0) - st.cmd.length * typeDelay - 120);
          // (owner round 9, item 1) a command goes in the game's input line, never in Comm's reply line
          await page.evaluate(() => {
            const i = document.querySelector<HTMLElement>('.wc-input-field');
            if (i && document.activeElement !== i) i.focus();
          });
          mark('cmd', st.cmd);
          for (const ch of st.cmd) {
            await page.keyboard.type(ch);
            await clock.sleep(typeDelay);
          }
          await clock.until(at0 + (st.at ?? 0));
          await page.keyboard.press('Enter');
        }
      }
    };
    let syncAt = 0;
    for (const { seg, steps, ms } of segs) {
      await clock.until(T(seg.at));
      mark('segment', seg.name);
      if (seg.name === 'wolf1') watchBalloon = true;
      await playOn(steps, T(seg.at), seg.typeDelay ?? 70);
      if (seg.name === 'look') syncAt = T(seg.at) + ms;
    }
    await clock.until(syncAt);
    mark('sync', 'run 119 s: the device act');
    await playOn(state.tail as Step[], syncAt, 70);
    await clock.until(syncAt + ((DEVICES.desktopRunsTo ?? DEVICES.toTablet) + 1.0) * 1000);
    mark('active-end', 'the take');
  },
};
