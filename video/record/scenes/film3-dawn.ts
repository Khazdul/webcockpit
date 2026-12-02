// Film 3's end (owner round 7, item 3): the start page at sunrise, logged
// in, the quote out (the end card's place), frame-stepped. `Film3`
// dissolves the night start page of take B into it under the end card.
import { sleep, startMenu } from '../../../scripts/lib/mume-feed.ts';
import { FILM_NIGHT, FILM_SKY } from '../lib/film-state.ts';
import { film3Server, serveFilm3 } from '../lib/film3-cloud.ts';
import { prepareFilm3 } from '../lib/film3-state.ts';
import type { Scene } from '../lib/scene.ts';
import { film3Page } from './film3-a.ts';

/** MUME's clock at sunrise (as film 2's act 8). */
const DAWN = FILM_NIGHT - 5 + 5 * 60 + 5;
const TAKE_S = 22;

export const film3Dawn: Scene = {
  mode: 'intel-1.2-png',
  get page() {
    return film3Page();
  },
  stepped: { workers: 0, x: 0 },

  async setup(page) {
    await serveFilm3(page, await film3Server());
    await prepareFilm3(page, { defaultLayout: true, weather: true, balloons: false });
    await page.evaluate((m) => {
      const now = Math.floor(Date.now() / 1000);
      const w = window as unknown as { __filmClockOk?: boolean };
      w.__filmClockOk = true;
      localStorage.setItem('wc.clock', JSON.stringify({ epoch: now - m, precision: 'unset', lastSync: now, reason: null }));
      w.__filmClockOk = false;
    }, DAWN);
    await page.addInitScript(() => {
      const put = (): void => {
        const st = document.createElement('style');
        st.textContent = '.wc-start .wc-sm-quote { opacity: 0 !important; }';
        document.head.appendChild(st);
      };
      if (document.head) put();
      else document.addEventListener('DOMContentLoaded', put);
    });
    await page.goto(`/?skyWeather=${FILM_SKY}&cloudtest`);
    await startMenu(page);
    await page.locator('.wc-start .wc-sm-item[data-key="owner"]', { hasText: 'demo' }).waitFor({ timeout: 20_000 }).catch(() => console.warn('  the dawn page does not name the account'));
    await page.mouse.move(1580, 880);
    await sleep(3000);
    return {};
  },

  async run({ marks, clock }) {
    if (!clock) throw new Error('film3-dawn runs on the frame clock');
    await clock.frame();
    marks.markAt(clock.t0, 'dawn', 'the start page at sunrise');
    marks.markAt(clock.t0, 'active', 'the take');
    await clock.until(clock.t0 + TAKE_S * 1000);
    marks.markAt(clock.now(), 'active-end', 'the take');
  },
};
