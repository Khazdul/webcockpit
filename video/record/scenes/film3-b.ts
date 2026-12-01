// Film 3, take B (video/manuscript-3.md draft 5, acts 5-8): one continuous
// desktop take after the device act, timed by picture from its `film0`
// marker; built from film2-b.ts. Logged in with the film's fake account
// from the start (record/lib/film3-cloud.ts).
//
//   act 5  the inn behind; Profile: `cl` → `cast 'lightning bolt'` on the Lite form,
//          closed; Scripts: the window opened and held, nothing changed
//   act 6  Exit; the start page at night; History: the Bree session's log
//          player in the wolf fight, about 7.5 s; Back; the owner row (the
//          account caption over it); Characters: the five slips (Gittan's
//          record collected from the run, four invented); Gittan's page, a
//          calm pass; Back
//   act 7  Community: the overview; the newest run's watch page (the morph),
//          its big play button, a few seconds; Back (the morph back); Back
//   act 8  the start page at night; off the film the start page at sunrise
//          (`dawn`): the film dissolves from the one to the other
import type { Locator, Page, WebSocketRoute } from '@playwright/test';
import { type DevWindow, type Step, play, sleep, startMenu } from '../../../scripts/lib/mume-feed.ts';
import { arrival } from '../../feeds/arrival.ts';
import { BREE_RUN, FILM_BACKUP, film3Line } from '../../feeds/film.ts';
import { applyGittanInfo, infoResponder } from '../lib/film3-info.ts';
import type { CommunityFakes } from '../lib/community.ts';
import { film3Server, seedCharacters, serveFilm3 } from '../lib/film3-cloud.ts';
import { applyTakeALayout, prepareFilm3 } from '../lib/film3-state.ts';
import { LAYOUT_FILE, film3Page } from './film3-a.ts';
import { CLEAR_NIGHT, FILM_NIGHT, FILM_SKY, freshStart } from '../lib/film-state.ts';
import { filmUi } from '../lib/film-ui.ts';
import { Pointer, seeded } from '../lib/mouse.ts';
import { mockMumeLogin } from '../lib/mume-login.ts';
import { excerptFeed, loadBackup } from '../lib/run-feed.ts';
import type { Scene } from '../lib/scene.ts';

const SEED = 20261202;

/** Where act 4's phone leaves the run (the Prancing Pony's sign), run s. */
const SIGN = 152.1;
/** The barman's monologue begins (after `nod barman`), run s. */
const TALK = 172.6;

/** MUME's clock (game minutes) when Exit shows the start page (the same night, a little later), and at sunrise (act 8). */
const ACT6_NIGHT = FILM_NIGHT + 35;
const DAWN = FILM_NIGHT - 5 + 5 * 60 + 5;

/** MUME's clock on the start page set to `moment` (the film's pin; the start page reads it as it shows). */
async function setClock(page: Page, moment: number): Promise<void> {
  await page.evaluate((m) => {
    const now = Math.floor(Date.now() / 1000);
    const w = window as unknown as { __filmClockOk?: boolean };
    w.__filmClockOk = true;
    localStorage.setItem('wc.clock', JSON.stringify({ epoch: now - m, precision: 'unset', lastSync: now, reason: null }));
    w.__filmClockOk = false;
  }, moment);
}

export const film3B: Scene = {
  mode: 'intel-1.2-png',
  get page() {
    return film3Page();
  },

  async setup(page) {
    const c = await film3Server();
    await serveFilm3(page, c);
    // the Default panes and the dock as act 2 leaves it (Iron · Blue · Glass), weather and balloons on
    await prepareFilm3(page, { defaultLayout: true, weather: true, finalDock: true, balloons: false });
    await seedCharacters(page, ['Durgin', 'Linnadhel', 'Tobold', 'Grubnak']);
    await applyTakeALayout(page, LAYOUT_FILE);
    await page.evaluate(() => {
      const wc = (window as unknown as { __wc: { settings: { update(fn: (d: { windows: Record<string, unknown> }) => void): void } } }).__wc;
      // the windows a little shorter than their default, so the lower thirds sit below them (cells)
      wc.settings.update((d) => {
        d.windows = { ...d.windows, profile: { x: 12, y: 4, w: 142, h: 37 }, scripts: { x: 12, y: 4, w: 142, h: 37 } };
      });
    });
    await sleep(600);
    const info = infoResponder('*# R Mana:Hot>');
    info.spelled(true);
    const login = await mockMumeLogin(page, { onLine: (l, ws) => void info.line(l, ws) });
    await freshStart(page, FILM_NIGHT, 'cloudtest');
    // every library portrait decoded off camera in this page (it stays the same document to the end), held,
    // so the picker's lazy images are there at once on camera (owner round 4, item 2)
    await page.evaluate(async () => {
      const m = (await (await fetch('/tokens/tokens.json')).json()) as { tokens: { id: string }[] };
      const keep: HTMLImageElement[] = [];
      await Promise.all(
        m.tokens.flatMap((t) =>
          ['t', 'p'].map(async (sz) => {
            const i = new Image();
            i.src = `/tokens/${sz}/${t.id}.webp`;
            keep.push(i);
            await i.decode().catch(() => {});
          }),
        ),
      );
      (window as unknown as { __filmImgs?: unknown }).__filmImgs = keep;
    });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /^login/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''));
    await sleep(1500);
    await page.locator('.wc-input-field').focus();
    await page.keyboard.type('Gittan\n', { delay: 30 });
    await sleep(400);
    await page.keyboard.type('starlight\n', { delay: 30 });
    await sleep(500);
    const server = login.server()!;
    const a = arrival({ rewrite: film3Line }, { xmlLink: true });
    server.send('out' in a.arrive ? a.arrive.out : Buffer.alloc(0));
    // The run fast to the sign, where act 4's phone left it (the pony never labelled).
    const runs = loadBackup(FILM_BACKUP);
    const before = excerptFeed(runs, { run: BREE_RUN, from: 0.5, to: SIGN, primeFrom: 0.5, dropCmds: [/^change width/, /^label pony/], rewrite: film3Line });
    await play(page, server, before.steps.map(({ at: _at, ...s }) => s as Step));
    await page.locator('.wc-input-field').fill('');
    await applyGittanInfo(page, true);
    await page.locator('.wc-pane-map .wc-pane-content[data-map-state="loaded"]').waitFor({ timeout: 30_000 }).catch(() => console.warn('  the map did not load'));
    await page.evaluate(async (pin) => {
      const w = window as unknown as DevWindow;
      await w.__wc!.weather();
      w.__weather!.jump(pin);
    }, CLEAR_NIGHT);
    // The Profile window's first open costs a long frame (ADR 0133 round 1): once off camera.
    await page.locator('.wc-mb[data-mb="profile"]').click();
    await page.locator('.wc-win[data-win="profile"]').waitFor();
    await sleep(800);
    await page.keyboard.press('Escape');
    await sleep(400);
    await page.locator('.wc-input-field').focus();
    // the inn at 1.6× (the barman looks up, offers, Gittan nods); his monologue at the game's tempo
    const inn = excerptFeed(runs, { run: BREE_RUN, from: SIGN, to: TALK, primeFrom: SIGN, speed: 3, maxGap: 1.2, rewrite: film3Line });
    const talk = excerptFeed(runs, { run: BREE_RUN, from: TALK, to: 258, primeFrom: TALK, speed: 1, rewrite: film3Line });
    // (no Mercenaries in film 3)
    /* its contracts as if it had been on at the hire,
    // so Tod shows in its pane once it is switched on (its store: Tod's contract, hired at run 71 s)
    await page.evaluate(() => {
      const lib = (window as unknown as { __wc: { shell: { scripts: { storeSet(n: string, k: string, v: unknown): void; flush(): Promise<void> } } } }).__wc.shell.scripts;
      const ends = Math.floor(Date.now() / 1000) + 25 * 60 - 150;
      lib.storeSet('mercenaries', 'mercs', [{ name: 'Tod', ends, state: 'active', paid: 10, warned: false }]);
      return lib.flush();
    });
    */
    await page.mouse.move(1500, 860);
    await sleep(2500);
    return { c, server, inn: inn.steps, talk: talk.steps };
  },

  async run({ page, marks }, state) {
    const server = state.server as WebSocketRoute;
    const c = state.c as CommunityFakes;
    marks.mark('active', 'the take');
    // the device act's camera comes back to the monitor on the take's last 3.6 s before film0: a still sign
    const film0 = Date.now() + 4500;
    marks.markAt(film0, 'film0', 'act 5');
    const T = (s: number): number => film0 + s * 1000;
    const nowS = (): number => (Date.now() - film0) / 1000;
    const until = async (ms: number): Promise<void> => {
      const w = ms - Date.now();
      if (w > 0) await sleep(w);
    };
    const pointer = new Pointer(page, SEED, { x: 1500, y: 860 });
    const u = filmUi(page, pointer, marks);
    const { mb } = u;
    void seeded;
    const rnd = seeded(SEED + 1);
    const type = async (text: string, lo = 70, hi = 150): Promise<void> => {
      for (const ch of text) {
        await page.keyboard.type(ch);
        await sleep(lo + rnd() * (hi - lo));
      }
    };
    /** The pointer onto `el`, a rest of `wait` s so the eye finds it, the press `wait` s after it arrives; from `after` s (film) at the earliest. */
    const calm = async (el: Locator, kind: string, label: string, wait = 1.5, after = nowS(), quick = false): Promise<number> => {
      const at = Math.max(after, nowS()) + (quick ? 0.6 : 0.9) + wait;
      await pointer.hoverAt(el, T(at - wait), { quick });
      const t = await pointer.pressAt(T(at));
      marks.markAt(t, kind, label);
      return (t - film0) / 1000;
    };
    /** A menu-bar icon: the pointer slowly to it, its tooltip shows, held at least a second, the click. */
    const iconClick = async (id: string, arrive: number, kind: string): Promise<void> => {
      await pointer.hoverAt(mb(id), T(arrive), { slow: true });
      await page.locator('.wc-mb-tip').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
      marks.mark('tooltip', id);
      marks.markAt(await pointer.pressAt(Math.max(T(arrive + 1.3), Date.now() + 1000)), kind, id);
    };
    const frame = (): Locator => page.locator('.wc-start .wc-frame:not([hidden])');
    const menu = (key: string): Locator => page.locator(`.wc-start .wc-sm-item[data-key="${key}"] .wc-sm-label`).first();
    const backBtn = (): Locator => frame().locator('.wc-lk-back').first();

    // ---------------------------------------------------------------- act 5: the game behind
    const game = (async () => {
      await until(T(0.3));
      marks.mark('segment', 'inn');
      await play(page, server, state.inn as Step[], { typeDelay: 85, onStep: (s) => ('cmd' in s ? marks.mark('cmd', s.cmd) : undefined) });
      marks.mark('segment', 'monologue');
      await play(page, server, state.talk as Step[]);
    })();
    // (the game is left at Exit; its steps then go nowhere)
    void game.catch(() => {});

    // Profile: the caption, the icon, the alias on the Lite form (no Editor since owner round 3), about 2 s, closed
    marks.markAt(T(2.4), 'profile-caption', 'the Profile caption');
    await iconClick('profile', 5.8, 'profile');
    const pe = page.locator('.wc-win[data-win="profile"] .wc-frame:not([hidden]) .wc-pe');
    await calm(pe.locator('.wc-pe-rit[data-rail="alias"]'), 'alias-rail', 'Aliases', 0.8);
    await calm(pe.locator('[data-btn="NEW"]'), 'alias-new', 'New entry', 0.8);
    await sleep(350);
    await type('cl');
    await sleep(250);
    await page.keyboard.press('Tab');
    await sleep(200);
    await type("cast 'lightning bolt'");
    await sleep(500);
    await page.keyboard.press('Escape');
    marks.mark('alias', "cl → cast 'lightning bolt'");
    await sleep(1300);
    const x = page.locator('.wc-win[data-win="profile"] .wc-win-x');
    if (await x.count()) await calm(x.first(), 'profile-closed', 'the Profile window closes', 0.5);
    else {
      await page.keyboard.press('Escape');
      marks.mark('profile-closed', 'the Profile window closes');
    }

    // Scripts: the window opened and held a few seconds, nothing switched on or changed
    await sleep(300);
    marks.mark('scripts-caption', 'the Scripts caption');
    await iconClick('scripts', nowS() + 1.8, 'scripts');
    const sw = page.locator('.wc-win[data-win="scripts"]');
    await sw.waitFor({ timeout: 3000 }).catch(() => console.warn('  no Scripts window'));
    await pointer.moveTo(900, 420);
    await sleep(3200);
    const sx = page.locator('.wc-win[data-win="scripts"] .wc-win-x');
    if (await sx.count()) await calm(sx.first(), 'scripts-closed', 'the Scripts window closes', 0.5);
    else {
      await page.keyboard.press('Escape');
      marks.mark('scripts-closed', 'the Scripts window closes');
    }
    if (!(await sw.waitFor({ state: 'hidden', timeout: 1500 }).then(() => true, () => false))) await page.keyboard.press('Escape');
    await sleep(700);

    // ---------------------------------------------------------------- act 6: memory and the account
    // the start page shows the same night a little later (the game's clock is the film's)
    await setClock(page, ACT6_NIGHT);
    // (a plain click: the icon's tooltip was seen at Profile and Scripts)
    marks.markAt(await pointer.clickAt(mb('exit'), Date.now() + 1300), 'exit-icon', 'exit');
    marks.markAt(await pointer.clickAt(page.locator('.wc-pop-exit [data-act="exit"]'), Date.now() + 900, { quick: true }), 'exit', 'Exit');
    await page.locator('.wc-start').waitFor();
    // The take's own live run out of History: only the film's runs.
    await sleep(800);
    const removed = await page.evaluate(async () => {
      type S = { id: string; saved: boolean };
      const lib = (await (window as unknown as { __wc: { runs(): Promise<{ listSessions(n: number): Promise<S[]>; remove(s: S): Promise<void> }> } }).__wc.runs());
      const all = await lib.listSessions(Date.now() * 1000);
      const live = all.filter((s) => !s.saved);
      for (const s of live) await lib.remove(s);
      return live.map((s) => s.id);
    });
    if (removed.length !== 1) console.warn(`  removed ${removed.length} live session(s): ${removed.join(', ')}`);
    await pointer.moveTo(1180, 640);

    // Gittan's record with her real values (her runs of 2026-11-29), written now the game is left
    await seedCharacters(page);
    await sleep(600);

    // the owner row, under the account caption (no Log in page: the session is the account's already)
    const ownerRow = page.locator('.wc-start .wc-sm-item[data-key="owner"]').first();
    await pointer.hoverAt(ownerRow, Date.now() + 1400);
    marks.mark('owner', 'the owner row');
    await sleep(6000);
    marks.mark('owner-done', 'the account caption read');

    // Characters: the slips; Gittan's page, a calm pass; Back
    await calm(menu('characters'), 'characters', 'Characters', 0.8);
    await frame().locator('[data-page="characters"]').waitFor({ timeout: 10_000 }).catch(() => console.warn('  no Characters page'));
    const slips = frame().locator('.wc-ch-slip');
    await slips.first().waitFor({ timeout: 10_000 }).catch(() => {});
    const names = await slips.allTextContents();
    console.log(`  ${names.length} slips: ${names.map((n) => n.trim().split(/\s+/)[0]).join(', ')}`);
    if (names.length !== 5) console.warn(`  ${names.length} slips, not 5`);
    await pointer.moveTo(1180, 700);
    await sleep(5000);
    await calm(slips.filter({ hasText: 'Gittan' }).first(), 'gittan', "Gittan's page", 1.0);
    const cp = frame().locator('[data-page="character"]');
    await cp.waitFor({ timeout: 10_000 }).catch(() => console.warn("  no Gittan's page"));
    marks.mark('gittan-up', "Gittan's page");
    await pointer.moveTo(1000, 640);
    await sleep(6500);
    marks.mark('gittan-done', "Gittan's page read");
    // Portrait: the look picker, another library portrait tried, then Back (the look she had stays)
    await calm(frame().locator('[data-btn="PORTRAIT"]').first(), 'portrait', 'Portrait', 1.0);
    const lp = frame().locator('[data-page="character-look"]');
    await lp.waitFor({ timeout: 10_000 }).catch(() => console.warn('  no look picker'));
    // (owner round 4, item 2) the library, all its portraits up at once (warmed off camera); two groups chosen
    // by their chips, Dwarves then Trolls; no portrait pressed, no scroll
    await sleep(900);
    await calm(lp.locator('.wc-looks-tabs [data-tab="lib"]').first(), 'library', 'Library', 0.8);
    await lp.locator('.wc-looks-grid .wc-looks-it').first().waitFor({ timeout: 8000 }).catch(() => console.warn('  no library portraits'));
    await pointer.moveTo(1240, 300);
    await sleep(3000);
    const chip = (t: string): Locator => lp.locator('.wc-looks-chip', { hasText: t }).first();
    await calm(chip('Dwarves'), 'chip-dwarves', 'Dwarves', 0.8);
    await sleep(2600);
    await calm(chip('Trolls'), 'chip-trolls', 'Trolls', 0.8);
    await sleep(2600);
    marks.mark('portrait-browsed', 'the library browsed');
    await calm(backBtn(), 'portrait-back', 'Back: nothing chosen', 0.8);
    await cp.waitFor({ timeout: 10_000 }).catch(() => {});
    await sleep(1800);
    // Runs: her sessions in History (none opened)
    await calm(frame().locator('[data-btn="RUNS"]').first(), 'runs', 'Runs', 1.0);
    await frame().locator('.wc-hist .wc-lk-tr').first().waitFor({ timeout: 10_000 }).catch(() => console.warn('  no runs list'));
    marks.mark('runs-up', "Gittan's runs");
    await pointer.moveTo(1150, 700);
    await sleep(5000);
    marks.mark('runs-done', 'the runs read');
    await calm(backBtn(), 'runs-back', "Back to Gittan's page", 0.8);
    await sleep(900);
    await calm(backBtn(), 'gittan-back', 'Back to the slips', 0.8);
    await sleep(900);
    await calm(backBtn(), 'characters-back', 'Back to the start page', 0.8);
    await sleep(800);

    // ---------------------------------------------------------------- act 7: community
    await calm(menu('community'), 'community', 'Community', 0.8);
    const cy = frame().locator('.wc-cy');
    await cy.locator('.wc-cy-row').first().waitFor({ timeout: 15_000 });
    await cy.locator('.wc-cy-note').first().waitFor({ timeout: 10_000 }).catch(() => console.warn('  no Random Runes notes'));
    await cy.locator('[data-box="players"]').waitFor({ timeout: 10_000 }).catch(() => console.warn('  no players online'));
    marks.mark('community-up', 'the Community page');
    await pointer.moveTo(1240, 520);
    await sleep(8000);
    const real = c.runs[0]!;
    await calm(cy.locator('.wc-cy-row', { hasText: real.title }).first(), 'watch', real.title, 0.8);
    await page.waitForURL(`**/r/${real.id}**`, { timeout: 15_000 });
    await page.locator('.wc-watch-page[data-watch="playing"]').waitFor({ timeout: 30_000 });
    const fl2 = page.frameLocator('.wc-watch-slot iframe');
    await fl2.locator('.wc-player').waitFor({ timeout: 30_000 });
    marks.mark('watch-up', 'the watch page');
    await sleep(300);
    const big = fl2.locator('.wc-poster-play').first();
    await big.waitFor({ state: 'visible', timeout: 5000 }).catch(() => console.warn('  no big play button'));
    // the text one size smaller (the player's own viewer setting)
    const fr = await (await page.locator('.wc-watch-slot iframe').first().elementHandle())?.contentFrame();
    // (the player's Display popup, pressed in one go: open, Medium, closed)
    const smaller = await fr
      ?.evaluate(() => {
        const open = document.querySelector<HTMLElement>('[data-act="display"]');
        open?.click();
        const b = document.querySelector<HTMLElement>('[data-font="medium"]');
        b?.click();
        open?.click();
        return !!b;
      })
      .catch(() => false);
    if (!smaller) console.warn('  the player text could not be made smaller');
    await calm(big, 'watch-play', 'Play', 0.8);
    await sleep(300);
    // half speed (owner round 5, item 2): the player's key 2
    await page.keyboard.press('2');
    marks.mark('watch-half', 'the player at 0.5×');
    await sleep(2200);
    // a death on the rail at the right: a click there, and it plays on so the death is seen
    const death = fl2.locator('.wc-player-mark[data-kinds*="K"], .wc-player-mark[data-kinds*="D"]').first();
    if (await death.count().catch(() => 0)) {
      await calm(death, 'watch-death', 'a death on the rail', 1.0);
    } else console.warn('  no death marker on the rail');
    await sleep(7000);
    await calm(page.locator('.wc-watch-page .wc-lk-back').first(), 'watch-back', 'Back', 0.8);
    await page.locator('.wc-watch-page').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => console.warn('  the watch page stays'));
    await page.locator('.wc-start .wc-cy').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => console.warn('  no Community page after Back'));
    marks.mark('community-again', 'the Community page again');
    await sleep(900);
    await calm(backBtn(), 'community-back', 'Back to the start page', 0.8);
    await page.locator('.wc-start .wc-sm-item[data-key="enter"]').first().waitFor({ state: 'visible', timeout: 10_000 });
    await sleep(700);
    // the hand leaves the mouse, low on the right
    await pointer.moveTo(1580, 880);
    marks.mark('start-again', 'the start page at night');
    await sleep(1100);
    marks.mark('night', 'the night start page: the dissolve to sunrise starts');

    // ---------------------------------------------------------------- act 8: dawn
    // Off the film (under the dissolve's far side): MUME's clock moved on to sunrise and the start
    // page loaded again, so its sky is the sunrise's. The quote stays out: the end card's place.
    // (The night page is held for the whole dissolve, about 7.5 s since owner round 3.)
    await sleep(8000);
    await setClock(page, DAWN);
    await page.addInitScript(() => {
      const put = () => {
        const st = document.createElement('style');
        st.textContent = '.wc-start .wc-sm-quote { opacity: 0 !important; }';
        document.head.appendChild(st);
      };
      if (document.head) put();
      else document.addEventListener('DOMContentLoaded', put);
    });
    await page.goto(`/?skyWeather=${FILM_SKY}&cloudtest`);
    await startMenu(page);
    await page.locator('.wc-start .wc-sm-item[data-key="owner"]', { hasText: 'demo' }).waitFor({ timeout: 20_000 }).catch(() => console.warn('  the dawn start page does not name the account'));
    await sleep(2500);
    marks.mark('dawn', 'the start page at sunrise, settled');
    // the start page under the end card until the music's tail has faded (Film2 times the card by the music)
    await sleep(30_000);
    marks.mark('active-end', 'the take');
  },
};
