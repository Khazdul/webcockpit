// The README pictures (docs/img/) and the pictures of the release posts,
// reproducible:
//
//   npm run screenshots                 the README's pictures
//   npm run screenshots -- hero map     only these
//   npm run screenshots -- weather-fog  a shot outside the README's set
//
// WC_SHOT_OUT=<dir> writes them there instead of docs/img/.
//
// The README's pictures (README_SET) are of two kinds:
//
// - Frames of the film takes (FRAMES; since 2026-11-26): cut with ffmpeg
//   from video/public/recordings/<take>.mp4, the lossless 1920×1080
//   recordings of the presentation films (video/README.md), whose game
//   text is the owner's real runs. The takes are not in git: record them
//   first (`cd video && npm run record -- <take>`). JPEG, 1600 px wide,
//   or the pane or phone alone at its own size.
// - Browser shots: `lua-editor`, and (since 2026-12-01, when the films
//   no longer showed the new-player layout of stage 87) the game pictures
//   `hero`, `character-pane`, `comm-pane`, `map`, `weather-night`,
//   `weather-lightning`, `appearance` and the phone's `phone-game`,
//   `phone-chat` and `phone-character` (`readmeGame`, `readmePhone`): an
//   empty profile, so the right dock as a new player gets it. JPEG.
//
// The browser shots start the dev server on WC_SHOT_PORT (default 5188)
// unless one answers there already, and drive Chromium at 1600×900 CSS px,
// device scale 2 (3200×1800). Every shot starts from an empty browser
// profile (the new-player defaults, ADR 0092). The gameplay shots log in
// through a mocked MUME WebSocket (as tests/e2e/live-mock.spec.ts does:
// nothing reaches the real server) that plays a feed built from the
// repository's fixtures (tests/fixtures/*.log, invented names); the weather
// is pinned with the dev hook `__weather` (src/weather/dev.ts).
// `exporteditor` also writes htmlplayer.png: it records a run through the
// mocked connection, edits it in the Export Editor (ADR 0115, stage 43d),
// exports the HTML replay (H, then O) and opens the file. The start-menu
// pages are driven as tests/e2e does (look.ts, history-page, scripts-page).
// The snow shots run in Firefox (see there). The
// `discord-*` shots are for the 0.2.0 release post (WC_SHOT_OUT them
// elsewhere); some restore the demo runs (tests/fixtures/runs-demo.jsonl.gz)
// with the page's clock pinned, as tests/e2e/demo-clock.ts does. The feed,
// the mocked login and the weather helpers live in scripts/lib/mume-feed.ts
// (shared with the presentation film, video/).
// The `community-*` shots (Comm and Statistics, dark and Paper) are for the
// 0.4.0 community post; WC_SHOT_OUT them elsewhere too.
// The `discord3-*` shots (Community, a shared run's watch page, History's
// Diary, the start menu logged in and synced) are for the 0.17 post. They
// talk to the e2e fakes of the cloud backend (scripts/lib/cloud-fakes.ts:
// Playwright routes, nothing reaches a real backend), with invented
// accounts, runs, votes, comments and runes.
import { cloudFakes } from './lib/cloud-fakes.ts';
import { devServer } from './lib/dev-server.ts';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { type Browser, type BrowserContext, type Locator, type Page, type WebSocketRoute, chromium, firefox as firefoxType } from '@playwright/test';
import {
  DAY,
  GMCP,
  IAC,
  WILL,
  type Fight,
  NIGHT,
  type Pin,
  SCENE,
  type Step,
  connect,
  feedParts,
  fightSteps,
  gameFeed,
  gmcpBytes,
  jump,
  lineBytes,
  live,
  pinGameMoment,
  play,
  sleep,
  startMenu,
  weather,
} from './lib/mume-feed.ts';
import { PAPER_PALETTE } from '../src/theme/presets.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Output directory (WC_SHOT_OUT, default docs/img/), with a trailing slash. */
const OUT = process.env.WC_SHOT_OUT ? `${process.env.WC_SHOT_OUT.replace(/\/+$/, '')}/` : `${ROOT}docs/img/`;
const PORT = Number(process.env.WC_SHOT_PORT ?? 5188);
const BASE = `http://localhost:${PORT}`;
const VIEWPORT = { width: 1600, height: 900 };
const SCALE = 2;
/** Where the exported replay is saved for the htmlplayer shot. */
const TMP = `${mkdtempSync(`${tmpdir()}/wc-shots-`)}/`;

/** The lua-editor shot's user script: a trigger, a timer and a small pane. */
const KILL_COUNTER = `-- @name     killcounter
-- @summary  Counts your kills, in a small pane
-- @api      1
-- @setting  every number 10 "Minutes between the summaries in the game text (0: none)"
-- @help     Counts the monsters you and your group kill, shows the count and
-- @help     the last one in a pane, and sums up now and then.

local pane = createPane{id = "main", title = "Kills", dock = "right", rows = 3, cols = 30}
local kills, last = 0, "nothing yet"

local function draw()
  pane:clear()
  pane:setLine(1, " Kills: <yellow>" .. kills .. "<reset>")
  pane:setLine(2, " Last:  " .. last)
end

-- "An orc is dead! R.I.P." -- players show as *Name* and are skipped.
tempRegexTrigger("^([^*].*) is dead! R\\\\.I\\\\.P\\\\.$", function()
  kills = kills + 1
  last = matches[2]
  draw()
end)

-- A summary in the game text every few minutes.
if settings.every > 0 then
  tempTimer(settings.every * 60, function()
    cecho("<green>Kills so far: " .. kills .. "<reset>")
  end, true)
end

draw()
`;

/**
 * Firefox, launched on first use. It drops a context's deviceScaleFactor on
 * the cross-origin isolated app page, so the ratio comes from a pref
 * (as tests/e2e/dpr.ts does).
 */
let ff: Promise<Browser> | null = null;
const firefox = (): Promise<Browser> => (ff ??= firefoxType.launch({ firefoxUserPrefs: { 'layout.css.devPixelsPerPx': String(SCALE) } }));

// ------------------------------------------------------------ pages

/** The start surface's visible frame (the top of its stack). */
const startTop = (page: Page): Locator => page.locator('.wc-start .wc-frame:not([hidden])');

/** Waits until no layout B morph runs on the start surface (as tests/e2e/look.ts `morphDone`). */
async function morphDone(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.querySelector('.wc-start')?.hasAttribute('data-lk-morph'));
  await page.locator('.wc-lk-morph').waitFor({ state: 'hidden' });
}

async function newPage(browser: Browser): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: SCALE, baseURL: BASE });
  await pinGameMoment(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn(`  page error: ${e.message}`));
  return { ctx, page };
}

/** Saves the page's picture (or `png`) as `name`.png; `jpeg` saves `name`.jpg at that quality instead. */
async function shot(page: Page, name: string, png?: Buffer, jpeg?: number): Promise<void> {
  const file = `${OUT}${name}.${jpeg ? 'jpg' : 'png'}`;
  if (png) writeFileSync(file, png);
  else if (jpeg) await page.screenshot({ path: file, type: 'jpeg', quality: jpeg });
  else await page.screenshot({ path: file });
  report(file);
}

function report(file: string): void {
  console.log(`  ${file.slice(OUT.length)}  ${(statSync(file).size / 1024 / 1024).toFixed(2)} MB`);
}

// ------------------------------------------------------------ film frames

/** Where the film takes are (video/README.md; not in git). */
const TAKES = `${ROOT}video/public/recordings/`;

/** One README picture cut from a film take: the take, the second, and a crop (`w:h:x:y` in the take's pixels) for a pane alone. */
interface Frame {
  take: string;
  t: number;
  crop?: string;
  /** Keeps the take's own size (the phone takes are 468×1012). */
  native?: boolean;
}

const FRAMES: Record<string, Frame> = {
  // The start page at sunrise, logged in.
  startpage: { take: 'film2-b', t: 160 },
  // The Scripts window on the mercenary tracker.
  scripts: { take: 'film2-b', t: 34 },
  'weather-balloons': { take: 'balloons-fountain', t: 45 },
  spotlights: { take: 'film2-b', t: 54 },
  // A Hall of Fame run on its watch page.
  'shared-run': { take: 'film2-b', t: 134 },
};

function frame(name: string, f: Frame): void {
  const take = `${TAKES}${f.take}.mp4`;
  if (!existsSync(take)) throw new Error(`no take ${f.take}.mp4 in video/public/recordings/ (cd video && npm run record -- ${f.take})`);
  const file = `${OUT}${name}.jpg`;
  const vf = f.crop ? `crop=${f.crop}` : f.native ? 'null' : 'scale=1600:-1:flags=lanczos';
  // Seeking before -i lands on the exact frame: the takes are all-intra.
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(f.t), '-i', take, '-frames:v', '1', '-vf', vf, '-q:v', f.crop ? '2' : '3', file]);
  report(file);
}

// ------------------------------------------------------------ shots

type Shot = (browser: Browser) => Promise<void>;

/**
 * The gameplay feed in the default layout, the weather pinned to `pin`
 * (called with now, for the clock-driven values), then `then` before the
 * screenshot (which may return the screenshot it took).
 */
async function gameplay(
  browser: Browser,
  name: string,
  pin: (now: number) => Pin,
  then: (page: Page) => Promise<void | Buffer>,
  o: { prepare?: (page: Page) => Promise<void>; fight?: Fight; clock?: number; extra?: Step[]; feed?: Step[] } = {},
): Promise<void> {
  const { ctx, page } = await newPage(browser);
  if (o.clock !== undefined) await page.clock.setSystemTime(o.clock);
  await live(page, [...(o.feed ?? gameFeed(o.fight)), ...(o.extra ?? [])], o.prepare);
  await weather(page);
  await jump(page, { ...SCENE, ...pin(Date.now()) });
  const png = await then(page);
  if (png !== SKIP) await shot(page, name, png ?? undefined);
  await ctx.close();
}

/** The share of near-white pixels in the open sky between the text and the dock (a lightning bolt there), measured in the page. */
async function brightShare(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const x = Math.round(img.width * 0.5), w = Math.round(img.width * 0.25), h = Math.round(img.height * 0.6);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.drawImage(img, x, 0, w, h, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! > 225 && d[i + 1]! > 225 && d[i + 2]! > 225) n++;
    return n / (w * h);
  }, png.toString('base64'));
}

// ------------------------------------------------------------ helpers

/** The demo backup's runs (tests/fixtures/runs-demo.jsonl.gz) restored into the library. */
async function restoreDemo(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__wc !== undefined);
  await page.evaluate(async () => {
    const lib = await window.__wc!.runs();
    await lib.restore(await (await fetch('/__fixtures/runs-demo.jsonl.gz')).blob());
  });
}

/**
 * The day after the demo backup (as tests/e2e/demo-clock.ts): its unsaved
 * runs are past the 14-day retention by the real date.
 */
const DEMO_NOW = new Date(2026, 8, 28, 12, 0, 0).getTime();
/**
 * Ten minutes after the demo's Rasta session ended (its last run's
 * `endedUs`): a run of Rasta started then joins that session's chain.
 */
const AFTER_RASTA = 1_790_454_872_856 + 10 * 60_000;

/** The start page of a fresh profile with the demo runs restored, the page's clock at `clock`. */
async function demoStart(browser: Browser, clock = DEMO_NOW): Promise<{ ctx: BrowserContext; page: Page }> {
  const { ctx, page } = await newPage(browser);
  await page.clock.setSystemTime(clock);
  await page.goto('/');
  await startMenu(page);
  await restoreDemo(page);
  return { ctx, page };
}

/** Clicks a start-menu item and waits for its page to land. */
async function menuRow(page: Page, key: string): Promise<void> {
  await page.locator(`.wc-start .wc-sm-item[data-key="${key}"]`).click();
  await morphDone(page);
}

/** History (stage 45, ADR 0130): its page, once its sessions have loaded. */
async function history(page: Page): Promise<Locator> {
  await menuRow(page, 'history');
  const h = startTop(page).locator('.wc-hist');
  await h.locator('.wc-lk-tr').first().waitFor();
  return h;
}

/** The best of `tries` lightning strikes (the most near-white sky), `gap` ms apart. */
async function brightestStrike(page: Page, tries: number, gap = 3000): Promise<Buffer> {
  let best: { png: Buffer; lit: number } | null = null;
  for (let i = 0; i < tries; i++) {
    await page.evaluate(() => window.__weather!.emit('strike'));
    await sleep(120);
    const png = await page.screenshot();
    const lit = await brightShare(page, png);
    if (!best || lit > best.lit) best = { png, lit };
    await sleep(gap);
  }
  return best!.png;
}

/** Opens a menu-bar popup or window (`panes`, `settings`, `scripts`, …), then rests the pointer away from the bar. */
async function barOpen(page: Page, id: string): Promise<void> {
  await page.locator(`.wc-mb[data-mb="${id}"]`).click();
  await page.mouse.move(VIEWPORT.width * 0.3, VIEWPORT.height * 0.3);
}

/** The menu bar's Settings popup on its Weather effects tab. */
async function weatherTab(page: Page): Promise<void> {
  await barOpen(page, 'settings');
  await page.locator('.wc-ck-tab[data-tab="weather"]').click();
  await page.locator('.wc-sp-page[data-page="weather"]').waitFor();
  await page.mouse.move(VIEWPORT.width * 0.3, VIEWPORT.height * 0.3);
}

/**
 * A run recorded in this session (the gameplay feed with the whole fight,
 * through the mocked connection), History → EXPORT: a stretch of channel
 * talk excluded, a comment where the ruffian arrives and a selection in the
 * fight below it, the panel beside the log. With `player`, H exports the
 * HTML replay and the file is opened from disk for that shot too.
 */
async function exportEditor(browser: Browser, name: string, player?: string): Promise<void> {
  const { ctx, page } = await newPage(browser);
  const server = await live(page, gameFeed('full'));
  await weather(page);
  await jump(page, { ...SCENE, ...DAY, weather: ' ' });
  // The server ends the connection: the run is sealed when the session leaves `playing`.
  await sleep(1000);
  await server.close();
  await page.waitForFunction(() => !/^playing/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''));
  await sleep(1500);
  await page.goto('/');
  await startMenu(page);
  const h = await history(page);
  await page.keyboard.press('Home');
  await h.locator('.wc-lk-btn[data-btn="EXPORT"]').click();
  await morphDone(page);
  const f = startTop(page);
  await f.locator('.wc-exp-row').first().waitFor();
  const cur = (text: string) => f.locator('.wc-exp-row.is-cur', { hasText: text });
  const downTo = async (text: string): Promise<void> => {
    for (let i = 0; i < 600 && !(await cur(text).count()); i++) await page.keyboard.press('ArrowDown');
    if (!(await cur(text).count())) throw new Error(`export editor: no line "${text}"`);
  };
  // Gibur's last tell excluded with its prompts (Shift+↓ selects, X excludes).
  await downTo("Gibur tells you 'more coming, 2 trolls'");
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('x');
  // A comment before the ruffian's arrival.
  await downTo('A half-orc ruffian arrives');
  await page.keyboard.press('c');
  await page.keyboard.type('The ruffian shows up: watch the merc rescue Dori.');
  await page.keyboard.press('Enter');
  // A selection in the fight below it, scrolled up to the middle of the log.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowDown');
  const log = (await f.locator('.wc-exp-log').boundingBox())!;
  await page.mouse.move(log.x + log.width / 2, log.y + log.height / 2);
  await page.mouse.wheel(0, log.height * 0.3);
  await sleep(300);
  // On a whole row, so no line is cut at the top.
  await f.locator('.wc-exp-log').evaluate((el) => {
    // The first line the top edge cuts, moved down to the edge (rows sit below an 8 px pad, comments are taller).
    const top = el.getBoundingClientRect().top + el.clientTop;
    const cut = [...el.querySelectorAll('.wc-exp-ln')].find((l) => {
      const r = l.getBoundingClientRect();
      return r.top < top - 0.5 && r.bottom > top + 0.5;
    });
    if (cut) el.scrollTop -= top - cut.getBoundingClientRect().top;
  });
  await page.mouse.move(5, VIEWPORT.height - 5);
  await sleep(800);
  await shot(page, name);
  if (!player) return ctx.close();

  // H chooses the HTML replay (the default), O exports it; the file is opened from disk.
  await page.keyboard.press('Escape'); // the selection goes; the export takes the whole log either way
  await page.keyboard.press('h');
  const download = page.waitForEvent('download');
  await page.keyboard.press('o');
  const file = `${TMP}replay.html`;
  await (await download).saveAs(file);
  await ctx.close();

  const { ctx: c2, page: p2 } = await newPage(browser);
  await p2.goto(pathToFileURL(file).href);
  // Seek to the fight (src/replay/main.ts exposes `__wcReplay`), then play on a little.
  const engine = 'window.__wcReplay.host.engine';
  await p2.waitForFunction(`!!${engine} && ${engine}.duration > 0`);
  await p2.evaluate(`${engine}.seek(${engine}.duration * 0.93)`);
  await p2.waitForFunction(`!${engine}.seeking`);
  await p2.evaluate(`${engine}.play()`);
  await sleep(2500);
  await shot(p2, player);
  await c2.close();
}

// ------------------------------------------------------------ the README's game shots

/**
 * Rasta's whole Character card: his vitals (the login feed has none) and a
 * `stat` answer for the Status shields, read as the player's own `stat`.
 */
const CARD_STEPS: Step[] = [
  {
    out: gmcpBytes(
      `Char.Vitals ${JSON.stringify({ hp: 172, 'hp-string': 'Healthy', maxhp: 172, mana: 40, 'mana-string': 'Full', maxmana: 40, mp: 131, 'mp-string': 'Rested', maxmp: 131, xp: 5_770_000, tp: 41_500, alertness: 'normal', mood: 'brave', 'spell-effort': 'normal', position: 'standing', wimpy: 30 })}`,
    ),
  },
  { cmd: 'stat' },
  {
    out: Buffer.concat([
      lineBytes('OB: 92%, DB: 38%, PB: 71%, Armour: 44%. Wimpy: 30. Mood: brave.'),
      lineBytes('Needed: 20,000 xp, 500 tp. Gold: 82. Alert: normal.'),
      lineBytes(''),
      lineBytes('*=>'),
    ]),
  },
];

/** A README picture of the client in the new-player layout: the gameplay feed with the card filled in, then `then`. */
function readmeGame(
  b: Browser,
  name: string,
  pin: (now: number) => Pin,
  then: (page: Page) => Promise<void | Buffer>,
  o: { fight?: Fight; extra?: Step[] } = {},
): Promise<void> {
  return gameplay(
    b,
    name,
    pin,
    async (page) => {
      await page.mouse.move(5, VIEWPORT.height * 0.5);
      await sleep(2500);
      const png = await then(page);
      // JPEG at 1600 px wide, as the film frames were.
      const big = png ?? (await page.screenshot());
      const tmp = `${TMP}${name}.png`;
      writeFileSync(tmp, big);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-vf', "scale='min(1600,iw)':-2:flags=lanczos", '-q:v', '2', `${OUT}${name}.jpg`]);
      report(`${OUT}${name}.jpg`);
      return SKIP;
    },
    // The card is filled in right after the login, so the `stat` answer has scrolled away by the fight.
    { feed: cardFeed(o.fight ?? 'mid'), extra: o.extra ?? [] },
  );
}

/** The film's Bree session from the Prancing Pony's sign to the barman's errand (Fornost), at once: no fight. */
async function breeFeed(): Promise<Step[]> {
  const { loadBackup, excerptFeed } = await import('../video/record/lib/run-feed.ts');
  const { BREE_RUN, FILM_BACKUP, film3Line } = await import('../video/feeds/film.ts');
  const f = excerptFeed(loadBackup(FILM_BACKUP), { run: BREE_RUN, from: 152, to: 198, rewrite: film3Line });
  return [...f.prime, ...f.steps.map((s) => ('cmd' in s ? { cmd: s.cmd } : { out: s.out }))];
}

/** The gameplay feed with CARD_STEPS right after its login, then `fight`. */
function cardFeed(fight: Fight): Step[] {
  const feed = gameFeed('none');
  const at = feedParts().login.length;
  return [...feed.slice(0, at), ...CARD_STEPS, ...feed.slice(at), ...fightSteps(fight)];
}

/** Returned by a `then` that saved its own picture: `gameplay` saves none. */
const SKIP = Buffer.alloc(0);

/** A pane's own picture (device pixels), with `margin` CSS px of the client around it. */
async function paneShot(page: Page, pane: string, margin = 0): Promise<Buffer> {
  const box = (await page.locator(`.wc-pane[data-pane="${pane}"]`).boundingBox())!;
  const x = Math.max(0, box.x - margin), y = Math.max(0, box.y - margin);
  const clip = { x, y, width: Math.min(VIEWPORT.width, box.x + box.width + margin) - x, height: Math.min(VIEWPORT.height, box.y + box.height + margin) - y };
  return page.screenshot({ clip });
}

/**
 * A README picture on a phone (390×844 CSS, touch, device scale 2): the
 * gameplay feed with the card and the fight in the phone's game layout, by
 * night, then `then` (its taps) before the picture.
 */
async function readmePhone(
  browser: Browser,
  name: string,
  then: (page: Page) => Promise<void>,
  o: { feed?: () => Promise<Step[]>; paper?: boolean; after?: (page: Page) => Promise<void>; pin?: Pin } = {},
): Promise<void> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, baseURL: BASE });
  await pinGameMoment(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn(`  page error: ${e.message}`));
  let server: WebSocketRoute | null = null;
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    ws.onMessage((m) => {
      if (Buffer.from(m as Buffer).includes('Core.Ping')) ws.send(gmcpBytes('Core.Ping'));
    });
    ws.send(Buffer.from([IAC, WILL, GMCP]));
  });
  await page.goto('/');
  await startMenu(page);
  await page.locator('.wc-start .wc-sm-item[data-key="enter"]').tap();
  await page.waitForFunction(() => /^(login|playing)/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''));
  await play(page, server!, o.feed ? await o.feed() : cardFeed('mid'));
  await page.locator('.wc-input-field').fill('');
  await page.locator('.wc-cockpit[data-phone-game]').waitFor();
  if (o.paper) await paper(page);
  await o.after?.(page);
  await weather(page);
  await jump(page, { ...SCENE, ...NIGHT, weather: ' ', ...o.pin });
  await sleep(1500);
  await then(page);
  await sleep(1500);
  const tmp = `${TMP}${name}.png`;
  await page.screenshot({ path: tmp });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-q:v', '2', `${OUT}${name}.jpg`]);
  report(`${OUT}${name}.jpg`);
  await ctx.close();
}

const SHOTS: Record<string, Shot> = {
  // The README's phone pictures: the game, a chat in Messages, the pane strip on the Character card.
  'phone-game': (b) => readmePhone(b, 'phone-game', async () => {}),
  'phone-chat': (b) =>
    readmePhone(b, 'phone-chat', async (page) => {
      await page.locator('.wc-ph-sat[data-sat="comm"]:visible').tap();
      await sleep(600);
      await page.locator('.wc-pane[data-pane="comm"] .wc-cm-ent[data-key="gibur"]:visible').tap();
    }),
  'phone-character': (b) =>
    readmePhone(b, 'phone-character', async (page) => {
      await page.locator('.wc-ph-sat[data-sat="panes"]:visible').tap();
    }),
  // The same two with our keyboard up (a tap on the command field), outside the README's set.
  'phone-keyboard': (b) =>
    readmePhone(b, 'phone-keyboard', async (page) => {
      await page.locator('.wc-input-slot .wc-input-field').tap();
      await page.locator('.wc-ph-okb').waitFor();
    }),
  'phone-character-keyboard': (b) =>
    readmePhone(b, 'phone-character-keyboard', async (page) => {
      await page.locator('.wc-ph-sat[data-sat="panes"]:visible').tap();
      await sleep(600);
      await page.locator('.wc-input-slot .wc-input-field').tap();
      await page.locator('.wc-ph-okb').waitFor();
    }),
  // Calm ones with the keyboard up: Gittan in the Prancing Pony's lounge, the barman's errand (the film's
  // Bree session, video/private/, not in git); dark and Paper, with and without the Character card.
  ...Object.fromEntries(
    (['dark', 'paper'] as const).flatMap((look) =>
      [false, true].map((card) => {
        const name = `phone-bree${card ? '-character' : ''}-keyboard-${look}`;
        const shot: Shot = (b) =>
          readmePhone(
            b,
            name,
            async (page) => {
              if (card) {
                await page.locator('.wc-ph-sat[data-sat="panes"]:visible').tap();
                await sleep(600);
              }
              await page.locator('.wc-input-slot .wc-input-field').tap();
              await page.locator('.wc-ph-okb').waitFor();
            },
            {
              feed: breeFeed,
              paper: look === 'paper',
              // Gittan's real `info` (the film's), so the card's shields have their values
              after: async (page) => (await import('../video/record/lib/film3-info.ts')).applyGittanInfo(page),
              // a clear night without the moon: the stars, no moonlit glow
              pin: { moonUp: false, moonU: -1 },
            },
          );
        return [name, shot];
      }),
    ),
  ),
  // The README's game pictures, in the new-player layout (the right dock: Character, Group, Map, Comm).
  hero: (b) => readmeGame(b, 'hero', () => ({ ...DAY, weather: ' ' }), async () => {}),
  // The docked Character card and the docked Comm pane on Gibur's chat, each alone.
  'character-pane': (b) => readmeGame(b, 'character-pane', () => ({ ...DAY, weather: ' ' }), (page) => paneShot(page, 'character')),
  'comm-pane': (b) =>
    readmeGame(b, 'comm-pane', () => ({ ...DAY, weather: ' ' }), async (page) => {
      await page.locator('.wc-cm-ent[data-key="gibur"]').click();
      await page.mouse.move(5, VIEWPORT.height * 0.5);
      await sleep(1500);
      return paneShot(page, 'comm');
    }),
  // The Map pane alone, on Hill Road.
  map: (b) => readmeGame(b, 'map', () => ({ ...DAY, weather: ' ' }), (page) => paneShot(page, 'map')),
  // A clear night, the moon up.
  'weather-night': (b) =>
    readmeGame(
      b,
      'weather-night',
      (now) => ({ ...NIGHT, weather: ' ', moonUp: true, moonPhase: 1, moonRiseAt: now - 450_000, moonSetAt: now + 295_000 }),
      () => sleep(3000),
    ),
  // Lightning in heavy rain by night: the brightest of eight strikes.
  'weather-lightning': (b) =>
    readmeGame(b, 'weather-lightning', () => ({ ...NIGHT, weather: '"', moonUp: false }), async (page) => {
      await sleep(6000);
      return brightestStrike(page, 8);
    }),
  // Paper with the docks in Light, Settings open on its Docks tab.
  appearance: (b) =>
    readmeGame(b, 'appearance', () => ({ ...DAY, weather: ' ' }), async (page) => {
      await paper(page);
      await page.evaluate(() => window.__wc!.settings.update({ dockLook: { theme: 'light' } }));
      await barOpen(page, 'settings');
      await page.locator('.wc-ck-tab[data-tab="docks"]').click();
      await page.locator('.wc-sp-page[data-page="docks"]').waitFor();
      await page.mouse.move(5, VIEWPORT.height * 0.5);
      await sleep(1500);
    }),
  // Snow by day, built up on the pane tops (at the game's pace). Firefox: its worker canvases draw the
  // far snow layers as dots; headless Chromium's pattern fills showed few of them.
  'weather-snow': async () => gameplay(await firefox(), 'weather-snow', () => ({ ...DAY, weather: '*' }), () => sleep(90_000)),
  // Dense fog by day.
  'weather-fog': (b) => gameplay(b, 'weather-fog', () => ({ ...DAY, weather: '~', fog: '=' }), () => sleep(20_000)),

  // A new user script (KILL_COUNTER) in the editor: Find open on a word (its matches marked), and a call
  // being typed, with the completion list and its help box.
  async 'lua-editor'(browser) {
    const { ctx, page } = await newPage(browser);
    await page.goto('/');
    await startMenu(page);
    await page.evaluate(async (src) => {
      const lib = window.__wc!.shell.scripts as unknown as {
        init(): Promise<void>;
        create(n: string, s: string): Promise<unknown>;
        setEnabled(n: string, on: boolean): Promise<unknown>;
      };
      await lib.init();
      await lib.create('killcounter', src);
      // On: the editor's state line reads "● on · runs when you enter MUME", not "○ off".
      await lib.setEnabled('killcounter', true);
    }, KILL_COUNTER);
    await menuRow(page, 'scripts');
    const f = startTop(page);
    // Select it in the list, then EDIT in its panel (the Scripts page, stage 44).
    await f.locator('.wc-scr-row[data-name="killcounter"] .wc-scr-name').click();
    await f.locator('.wc-scr-panel [data-btn="EDIT"]').click();
    const ed = page.locator('.wc-frame:not([hidden]) > .wc-sed');
    await ed.locator('.cm-content').waitFor();
    await morphDone(page);
    await ed.locator('.cm-line', { hasText: /^end\)$/ }).click();
    await page.keyboard.press('Control+f');
    await ed.locator('.cm-panels input').first().waitFor();
    await page.keyboard.type('kills', { delay: 40 });
    // Back to the code (the find row stays open): a new line after draw(), high enough for the help box to fit.
    await ed.locator('.cm-line', { hasText: /^end$/ }).first().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('tempT', { delay: 60 });
    await page.locator('.cm-tooltip-autocomplete').waitFor();
    await page.locator('.cm-completionInfo').waitFor();
    await sleep(800);
    await shot(page, 'lua-editor', undefined, 90);
    await ctx.close();
  },

  exporteditor: (b) => exportEditor(b, 'exporteditor', 'htmlplayer'),

  // ---------------------------------------------------- the 0.2.0 release post (`discord-*`)

  // A thunderstorm at night during the fight: heavy rain, the brightest of several strikes.
  'discord-storm': (b) =>
    gameplay(b, 'discord-storm', () => ({ ...NIGHT, weather: '"', moonUp: false }), async (page) => {
      await sleep(8000);
      return brightestStrike(page, 8);
    }, { fight: 'mid' }),

  // Snow by day, well built up on the pane tops (Firefox, as weather-snow), the Panes popup open.
  'discord-snow-panes': async () =>
    gameplay(await firefox(), 'discord-snow-panes', () => ({ ...DAY, weather: '*' }), async (page) => {
      // The build-ups 4× faster: 90 s show about six minutes of snow on the pane tops.
      await page.evaluate(() => window.__weather!.setSpeed(4));
      await sleep(90_000);
      await barOpen(page, 'panes');
      await page.locator('.wc-pop-row').first().waitFor();
      await sleep(800);
    }),

  // The Settings popup on its Weather effects tab over a sunset (20 s before the night, as hero).
  'discord-settings': (b) => {
    let nightAt = 0;
    return gameplay(b, 'discord-settings', (now) => ({ ...DAY, weather: ' ', sunU: 0.97, nightAt: (nightAt = now + 26_000) }), async (page) => {
      await sleep(1500);
      await weatherTab(page);
      await sleep(Math.max(500, nightAt - 20_000 - Date.now()));
    });
  },
  // The same over a clear night, the full moon up (as weather-night).
  'discord-settings-night': (b) =>
    gameplay(
      b,
      'discord-settings-night',
      (now) => ({ ...NIGHT, weather: ' ', moonUp: true, moonPhase: 1, moonRiseAt: now - 450_000, moonSetAt: now + 295_000 }),
      async (page) => {
        await sleep(3000);
        await weatherTab(page);
        await sleep(2000);
      },
    ),

  // The Statistics pane over the game in light rain: Rasta's run joins his demo session (restored
  // first, the page's clock ten minutes after it), so the chain has its kills, PvP and achievements.
  // The fight stops before the feed's own level-up (level 26 beside the demo's 42 reads oddly).
  'discord-statistics': (b) =>
    gameplay(b, 'discord-statistics', () => ({ ...DAY, weather: "'", fog: '-' }), async (page) => {
      await barOpen(page, 'panes');
      await page.locator('.wc-pop-row[data-pane="statistics"]').click();
      await page.keyboard.press('Escape');
      await page.locator('.wc-pane[data-pane="statistics"] .wc-stats-pane[data-layout="wide"]').waitFor();
      await page.mouse.move(5, VIEWPORT.height * 0.5);
      await sleep(6000);
    }, { fight: 'mid', clock: AFTER_RASTA, prepare: restoreDemo }),

  // Start page → History → the Spotlights tab (stage 46, ADR 0131; a tab since stage 67): the
  // wall's first card, Rasta's death, plays in the viewer; the shot when the death line is in.
  async 'discord-spotlights'(browser) {
    const { ctx, page } = await demoStart(browser);
    await menuRow(page, 'history');
    await startTop(page).locator('.wc-htab[data-tab="spotlights"]').click();
    await startTop(page).locator('.wc-spw .wc-spw-card.is-on').waitFor();
    await page.keyboard.press('Enter');
    await page.locator('.wc-spv .wc-output', { hasText: 'You are dead!' }).waitFor({ timeout: 30_000 });
    await sleep(1500);
    await page.mouse.move(VIEWPORT.width * 0.3, VIEWPORT.height * 0.4, { steps: 4 });
    await sleep(700);
    await shot(page, 'discord-spotlights');
    await ctx.close();
  },

  // History → the Rasta session → RUN LOG, at the level-up of run 1; the box with its Panes popup,
  // where Timers (empty in the demo) has just been switched off.
  async 'discord-runlog'(browser) {
    const { ctx, page } = await demoStart(browser);
    const h = await history(page);
    await h.locator('.wc-lk-tr').nth(2).waitFor();
    await page.keyboard.press('ArrowDown');
    await h.locator('.wc-lk-tr.is-on', { hasText: 'Rasta' }).waitFor();
    await h.locator('.wc-lk-btn[data-btn="RUN LOG"]').click();
    // The in-app player's engine (as tests/e2e/player.spec.ts reads it).
    const engine = 'window.__wc.shell.playerHost.engine';
    await page.waitForFunction('window.__wc.shell.playerHost?.engine?.duration > 0');
    await page.evaluate(`${engine}.seek(${engine}.duration * 0.6)`);
    await page.waitForFunction(`!${engine}.seeking`);
    await sleep(3000);
    const box = page.locator('.wc-player-chrome .wc-player-box');
    await page.mouse.move(VIEWPORT.width * 0.4, VIEWPORT.height * 0.5, { steps: 4 });
    await box.locator('[data-act="panes"]').click();
    await box.locator('.wc-pc-pop[data-pop="panes"] [data-pane="timers"]').click();
    await page.mouse.move(VIEWPORT.width * 0.4, VIEWPORT.height * 0.5, { steps: 4 });
    await sleep(1000);
    // Played on until the top line is short (the header line sits over it).
    await page
      .waitForFunction(
        () => {
          const out = document.querySelector('.wc-player .wc-output');
          if (!out) return false;
          const top = out.getBoundingClientRect().top;
          const row = [...out.querySelectorAll('.wc-row')].find((r) => r.getBoundingClientRect().bottom > top + 2);
          return (row?.textContent ?? '').trim().length < 12;
        },
        undefined,
        { timeout: 10_000, polling: 50 },
      )
      .catch(() => {});
    await shot(page, 'discord-runlog');
    await ctx.close();
  },

  'discord-export-editor': (b) => exportEditor(b, 'discord-export-editor'),

  // The pointer on the Group pane in fog and light rain: its hover buttons (docked: Gear, Dock and the
  // cross since stage 82; floating: Colour, Border and Background too).
  'discord-pane-hover': (b) =>
    gameplay(b, 'discord-pane-hover', () => ({ ...DAY, weather: "'", fog: '=' }), async (page) => {
      await sleep(15_000);
      const g = (await page.locator('.wc-pane[data-pane="group"]').boundingBox())!;
      await page.mouse.move(g.x + g.width * 0.6, g.y + g.height * 0.6, { steps: 5 });
      await page.locator('.wc-pane[data-pane="group"] .wc-pane-btn').first().waitFor();
      await sleep(800);
    }),

  // The Scripts window over a moonlit night, left of the dock: the kill counter script (on) in the
  // list with its help, its Kills pane in the dock.
  'discord-scripts-window': (b) =>
    gameplay(
      b,
      'discord-scripts-window',
      (now) => ({ ...NIGHT, weather: ' ', moonUp: true, moonPhase: 1, moonRiseAt: now - 450_000, moonSetAt: now + 295_000 }),
      async (page) => {
        await sleep(3000);
        await barOpen(page, 'scripts');
        const row = page.locator('.wc-win[data-win="scripts"] .wc-scr-row[data-name="killcounter"]').first();
        await row.waitFor();
        for (let i = 0; i < 8 && !(await row.evaluate((el) => el.classList.contains('is-on'))); i++) {
          await page.keyboard.press('ArrowDown');
        }
        await page.mouse.move(VIEWPORT.width * 0.3, VIEWPORT.height * 0.03);
        await sleep(1500);
      },
      {
        fight: 'full',
        prepare: (page) =>
          page.evaluate(async (src) => {
            const wc = window.__wc!;
            // A place left of the dock, in cells.
            wc.settings.update({ windows: { profile: null, scripts: { x: 3, y: 3, w: 104, h: 30 } } });
            const lib = wc.shell.scripts as unknown as {
              init(): Promise<void>;
              create(n: string, s: string): Promise<unknown>;
              setEnabled(n: string, on: boolean): Promise<unknown>;
            };
            await lib.init();
            await lib.create('killcounter', src);
            await lib.setEnabled('killcounter', true);
          }, KILL_COUNTER),
      },
    ),

  // The Comm pane large over the game, on Gibur's chat (bubbles, your replies, the group tell).
  'community-comm': (b) => community(b, 'community-comm', { comm: COMM_RECT, open: 'gibur' }),
  // The same on Paper, on Group.
  'community-comm-paper': (b) => community(b, 'community-comm-paper', { paper: true, comm: COMM_RECT, open: 'group' }),
  // The Comm settings (the gear popup) with the NPCs switch, dark and on Paper.
  'community-comm-settings': (b) => community(b, 'community-comm-settings', { comm: COMM_RECT, open: 'public', gear: true }),
  'community-comm-settings-paper': (b) =>
    community(b, 'community-comm-settings-paper', { paper: true, comm: COMM_RECT, open: 'public', gear: true }),
  // Group alone: the chat column folded away, a narrower pane.
  'community-comm-group': (b) => community(b, 'community-comm-group', { comm: { x: 40, y: 5, w: 64, h: 26 }, open: 'group', folded: true }),
  // The Statistics pane beside the map after the whole fight (its ruffian the last kill), Rasta's
  // demo session behind it.
  'community-stats': (b) => community(b, 'community-stats', { stats: STATS_RECT }),
  // The same on Paper.
  'community-paper': (b) => community(b, 'community-paper', { paper: true, stats: STATS_RECT }),

  // ---------------------------------------------------- the 0.17 release post (`discord3-*`)

  // The Community page, logged in: the list, Hall of Fame, Log of the day, Warlords, Random Runes.
  'discord3-community': (b) => discord3Community(b),
  // The watch page of a run published from the demo's Rasta session: playing in the fight, the map on,
  // the stars and comments beside it.
  'discord3-watch': (b) => discord3Watch(b),
  // History on its Diary tab (stage 67), the demo runs restored, the page's clock the day after them.
  async 'discord3-history'(browser) {
    const { ctx, page } = await demoStart(browser);
    await menuRow(page, 'history');
    await startTop(page).locator('.wc-htab[data-tab="diary"]').click();
    await page.waitForFunction(() => document.querySelector('.wc-start .wc-frame:not([hidden]) .wc-cred-book')?.getAttribute('data-ready') === 'true');
    await morphDone(page);
    await page.mouse.move(VIEWPORT.width - 5, VIEWPORT.height - 5);
    await sleep(2500);
    await shot(page, 'discord3-history');
    await ctx.close();
  },
  // The start menu logged in (the sync on, the owner row synced), the Community's counter beside it.
  'discord3-account': (b) => discord3Account(b),
};

// ------------------------------------------------------------ the 0.4.0 community post

/** One `Comm.Channel.Text` and its line in the game text (as mume-feed's `comm`, any talker type and destination). */
function talk(channel: string, talker: string, text: string, o: { type?: string; dest?: string; colour?: string; line?: string } = {}): Step {
  const body: Record<string, string> = { channel, talker, 'talker-type': o.type ?? 'player', text };
  if (o.dest) body.destination = o.dest;
  const g = gmcpBytes(`Comm.Channel.Text ${JSON.stringify(body)}`);
  const line = o.line ?? text;
  const shown = o.colour ? `\x1b[${o.colour}m${line}\x1b[0m` : line;
  return { out: Buffer.concat([g, lineBytes(''), lineBytes(shown), lineBytes(''), lineBytes('*=>')]) };
}

/** Your tell to `to`: GMCP carries the message only (as MUME sends it), the game text the whole line. */
const myTell = (to: string, msg: string): Step => talk('tells', 'you', msg, { dest: to, colour: '32', line: `You tell ${to} '${msg}'` });

/**
 * The talk after the gameplay feed for the Comm shots: a conversation with
 * Gibur (in the group), group tells, tells from Lindir and Ecthel, the
 * public channels, an NPC (hidden in Public by default).
 */
function communityTalk(): Step[] {
  return [
    talk('tales', 'Ecthel', "Ecthel narrates 'trolls seen near the Last Bridge'", { colour: '33' }),
    myTell('Gibur', 'on my way, where are you?'),
    talk('tells', 'Gibur', "Gibur tells you 'Hill Road, just north of the gate'", { colour: '32' }),
    talk('tells', 'Gibur', "Gibur tells you 'bring arrows if you have any'", { colour: '32' }),
    myTell('Gibur', 'got 40, coming'),
    talk('tells', 'Dori', "Dori tells the group 'ruffians at the crossroads, careful'", { colour: '32' }),
    talk('says', 'Bree guard', "The Bree guard says 'Move along now.'", { type: 'npc', colour: '36' }),
    talk('tells', 'Lindir', "Lindir tells you 'got a spare cloak for you at the Pony'", { colour: '32' }),
    talk('songs', 'Lindir', "Lindir sings 'A Elbereth Gilthoniel'", { colour: '33' }),
    talk('yells', 'Haldis', "Haldis yells 'Help! Orcs at the West Gate!'", { colour: '33' }),
    talk('tells', 'Gibur', "Gibur tells the group 'regroup at the gate, then we go'", { colour: '32' }),
    talk('whispers', 'Ecthel', "Ecthel whispers to you 'the merc is yours?'", { colour: '32' }),
    talk('tells', 'Gibur', "Gibur tells you 'see you there :)'", { colour: '32' }),
  ];
}

/** Paper (ADR 0123 "Paper"): the background, ink and its palette, as Options → Appearance sets them. */
const paper = (page: Page): Promise<void> =>
  page.evaluate((ansi) => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000', ansi } }), [...PAPER_PALETTE]);

/**
 * The demo runs restored without the PvP kill (its events only) and
 * without ratings: the owner wants no player as the example and no stars
 * in the Statistics shots.
 */
async function restoreDemoPlain(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__wc !== undefined);
  await page.evaluate(async () => {
    const gz = (await fetch('/__fixtures/runs-demo.jsonl.gz')).body!.pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(gz).text();
    const kept = text
      .split('\n')
      .filter((l) => !(l.includes('"type":"event"') && l.includes('"type":"pkill"')))
      .map((l) => (l.startsWith('{"type":"run"') ? l.replace(/,"rating":\d+/, '') : l))
      .join('\n');
    const blob = await new Response(new Blob([kept]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const lib = await window.__wc!.runs();
    await lib.restore(blob);
  });
}

/** Rasta's XP before the fight (gmcp-demo.log's login value). */
const RASTA_XP: Step = { out: gmcpBytes(`Char.Vitals ${JSON.stringify({ xp: 5_770_000, tp: 41_500 })}`) };

type Rect = { x: number; y: number; w: number; h: number };
/** The Comm pane's float in the community shots (cells). */
const COMM_RECT: Rect = { x: 30, y: 5, w: 90, h: 28 };
/** The Statistics pane's: small, at the right of the game text, beside the map. */
const STATS_RECT: Rect = { x: 60, y: 2, w: 47, h: 26 };

/**
 * A community shot: the gameplay feed with the fight under way and the
 * community talk, Rasta's demo session restored (the Statistics chain).
 * Only the map and the pane shown: `comm` floats the Comm pane at that
 * rectangle (cells) and `open` opens a view of it; `stats` floats the
 * Statistics pane.
 */
function community(
  b: Browser,
  name: string,
  o: { paper?: boolean; comm?: Rect; open?: string; stats?: Rect; folded?: boolean; gear?: boolean },
): Promise<void> {
  return gameplay(
    b,
    name,
    () => ({ ...DAY, weather: ' ' }),
    async (page) => {
      if (o.paper) await paper(page);
      await page.evaluate(
        ({ comm, stats, folded }) =>
          window.__wc!.settings.update((d: any) => {
            d.comm.folded = folded;
            d.panes.timers.on = false;
            d.panes.group.on = false;
            d.panes.comm.on = comm !== null;
            d.panes.statistics.on = stats !== null;
            d.layout.docks.right.tail = d.layout.docks.right.tail.filter((p: { id: string }) => p.id !== 'comm');
            d.layout.floating = d.layout.floating.filter((p: { id: string }) => p.id !== 'comm' && p.id !== 'statistics');
            if (comm) d.layout.floating.push({ id: 'comm', ...comm });
            if (stats) d.layout.floating.push({ id: 'statistics', ...stats });
          }),
        { comm: o.comm ?? null, stats: o.stats ?? null, folded: o.folded ?? false },
      );
      await sleep(800);
      if (o.open) {
        // Folded, the column is unfolded for the click and folded again.
        if (o.folded) await page.evaluate(() => window.__wc!.settings.update({ comm: { folded: false } }));
        await page.locator(`.wc-cm-ent[data-key="${o.open}"]`).click();
        if (o.folded) await page.evaluate(() => window.__wc!.settings.update({ comm: { folded: true } }));
      }
      await page.mouse.move(5, VIEWPORT.height * 0.5);
      await sleep(3000);
      // `gear`: the pane's settings popup (ADR 0107), zoomed on it.
      if (o.gear) {
        await page.locator('.wc-pane-comm').hover();
        await page.locator('.wc-pane-comm > .wc-pane-btn-gear').click();
        await page.locator('.wc-sp-gear-comm').waitFor();
        await page.mouse.move(5, VIEWPORT.height * 0.98);
        await sleep(800);
      }
      // `<name>-zoom`: the pane (or the popup) with a 10 % margin of the client around it.
      const target = o.gear ? '.wc-sp-gear-comm' : `.wc-pane[data-pane="${o.stats ? 'statistics' : 'comm'}"]`;
      const box = (await page.locator(target).boundingBox())!;
      const mx = box.width * 0.1, my = box.height * 0.1;
      const x = Math.max(0, box.x - mx), y = Math.max(0, box.y - my);
      const clip = { x, y, width: Math.min(VIEWPORT.width, box.x + box.width + mx) - x, height: Math.min(VIEWPORT.height, box.y + box.height + my) - y };
      await shot(page, `${name}-zoom`, await page.screenshot({ clip }));
    },
    // The Statistics shots: the talk, then the whole fight, Rasta's XP sent
    // first (the login feed has none, so the kill would count +0).
    o.stats
      ? { fight: 'none', clock: AFTER_RASTA, prepare: restoreDemoPlain, extra: [...communityTalk(), RASTA_XP, ...fightSteps('full')] }
      : { fight: 'mid', clock: AFTER_RASTA, prepare: restoreDemo, extra: communityTalk() },
  );
}

// ------------------------------------------------------------ the 0.17 release post

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Accounts that only vote and comment (never log in from a page: no crypto), two months old. */
const VOTERS = ['tamsin', 'orrin', 'belegost', 'wynfrith', 'galdor', 'merewyn', 'thrain', 'eldarion', 'kuzzim'] as const;

function seedVoters(server: { seed(n: string, f: never, o: { created: number }): void; now(): number }): void {
  const fields = { salt: 's', kdf: { name: 'pbkdf2-sha256', rounds: 600_000 }, authKey: 'a', recoveryAuth: 'r', wrapPw: 'w', wrapRc: 'c' } as never;
  for (const n of VOTERS) server.seed(n, fields, { created: server.now() - 60 * DAY_MS });
}

/** Random Runes for the Community shot: invented players' short notes, newest first. */
const RUNES: [string, string, number][] = [
  ['hollin', 'anyone up for Moria tonight? 20:00 by the west gate, bring light and a healer', 3],
  ['tamsin', 'level 30 at last! thanks for the help on Weathertop, all of you', 11],
  ['saelind', 'thanks to whoever left the lembas at the Prancing Pony', 26],
  ['quillon', 'lost in the Old Forest again. Tom found me. again.', 48],
  ['brego', 'the Fords of Isen log is up: two hours, three fights', 95],
  ['marrowfield', 'the trolls at the Last Bridge hit hard after dark, bring a friend', 160],
  ['orrin', 'who keeps ringing the bell in Bree at 4 in the morning', 300],
  ['galdor', 'new here, the map pane is great. see you on the road', 520],
];

/** The Community page, logged in, well populated (the fakes of tests/e2e/community.ts). */
async function discord3Community(browser: Browser): Promise<void> {
  const f = await cloudFakes();
  const { ctx, page } = await newPage(browser);
  // Twelve runs: one of each fixture title (more would repeat them with a number).
  const s = await f.communitySetUp(page, { runs: 12, notes: false });
  const srv = s.server;
  seedVoters(srv as never);
  // Hall of Fame: well-voted runs (five votes or more, as the Worker asks; the fake does not), mostly five stars.
  [2, 4, 7, 9, 11, 1, 3, 8, 10, 0].forEach((run, k) => {
    const n = 5 + ((k * 3) % 5);
    for (let v = 0; v < n; v++) srv.addVote(VOTERS[(k + v) % VOTERS.length]!, s.runs[run]!, (v + k) % 4 === 3 ? 4 : 5, { ago: (v + 1) * HOUR_MS });
  });
  for (const [who, text, minutes] of RUNES) srv.addNote(who, text, { ago: minutes * 60_000 });
  await f.communityLogIn(page, s);
  await page.goto(`/?cloudtest&${f.SKY}`);
  await startMenu(page);
  await page.mouse.move(1, 1);
  await page.locator('.wc-start .wc-sm-item[data-key="community"]').waitFor();
  await page.keyboard.press('c');
  const cy = page.locator('.wc-start .wc-frame:not([hidden]) .wc-cy');
  await cy.waitFor();
  await page.waitForFunction(() => {
    const l = document.querySelector('.wc-start .wc-frame:not([hidden]) .wc-cy .wc-cy-list');
    return l !== null && l.getAttribute('data-state') !== 'loading';
  });
  await cy.locator('.wc-cy-row').first().waitFor();
  await cy.locator('.wc-cy-note').first().waitFor();
  await morphDone(page);
  await page.mouse.move(VIEWPORT.width - 5, VIEWPORT.height - 5);
  await sleep(2500);
  await shot(page, 'discord3-community');
  await ctx.close();
}

/** The account the release post's shots log in as (invented, as the fixtures' names). */
const D3_NAME = 'fenwick';
const D3_PASSWORD = 'correct horse battery';

/** The owner row, then Log in with D3_NAME (the fake checks the real KDF); leaves the page where the login lands. */
async function d3LogIn(page: Page): Promise<void> {
  await page.mouse.move(1, 1);
  const owner = page.locator('.wc-start .wc-sm-item[data-key="owner"]');
  await owner.waitFor({ timeout: 15_000 });
  await owner.click();
  const f = startTop(page);
  await f.locator('[data-page="login"]').waitFor();
  await page.mouse.move(1, 1);
  await f.locator('[data-field="name"] input').fill(D3_NAME);
  await f.locator('[data-field="password"] input').fill(D3_PASSWORD);
  await f.locator('[data-field="password"] input').press('Enter');
}

/** Comments under the shared run, oldest first: [writer, text, hours ago]. */
const WATCH_COMMENTS: [string, string, number][] = [
  ['kuzzim', 'ha, I remember that ruffian. good times', 50],
  ['tamsin', 'Bree at night always gets me. well fought', 30],
  ['galdor', 'lovely clean run, the map makes it easy to follow', 7],
  ['orrin', 'that merc rescue on Dori, nice timing', 2],
];

async function discord3Watch(browser: Browser): Promise<void> {
  const f = await cloudFakes();
  const server = new f.FakeAccountServer();
  server.flags = { accounts: true, share: true, gallery: true };
  await f.seedAccount(server, D3_NAME, D3_PASSWORD, { created: server.now() - 90 * DAY_MS });

  // A run recorded through the mocked connection (the gameplay feed with the whole fight: Bree's rooms
  // for the map), then published from the export editor as Hall of Fame.
  {
    const { ctx, page } = await newPage(browser);
    // At a player's pace (about two minutes), so the run's length reads as a real one.
    const mume = await connect(page);
    await play(page, mume, gameFeed('full'), { afterOut: 1000, afterCmd: 2000 });
    await sleep(1000);
    await mume.close();
    await page.waitForFunction(() => !/^playing/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''));
    await sleep(1500);
    await f.fakeAccountApi(page, { server });
    await page.goto('/?cloudtest');
    await startMenu(page);
    await d3LogIn(page);
    await startTop(page).locator('[data-page="account"]').waitFor({ timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.locator('.wc-start .wc-sm-item[data-key="history"]').waitFor();
    await morphDone(page);
    const h = await history(page);
    await page.keyboard.press('Home');
    await h.locator('[data-btn="EXPORT"]').click();
    const fr = startTop(page);
    await fr.locator('.wc-exp-row').first().waitFor();
    await page.keyboard.press('f');
    await fr.locator('[data-btn="EXPORT"]').click();
    const dlg = fr.locator('[data-dlg="share"]');
    await dlg.waitFor();
    await dlg.locator('[data-field="title"] input').fill('Ruffian at the Bree crossroads');
    await dlg.locator('[data-field="rules"]').click();
    await fr.locator('[data-btn="PUBLISH"]').click();
    await fr.locator('[data-dlg="share-done"]').waitFor({ timeout: 30_000 });
    await ctx.close();
  }
  const id = server.pubsOf(D3_NAME)[0]!.id;
  seedVoters(server as never);
  VOTERS.forEach((v, i) => server.addVote(v, id, i % 4 === 2 ? 4 : 5, { ago: (i + 1) * HOUR_MS }));
  for (const [who, text, hours] of WATCH_COMMENTS) server.addComment(who, id, text, { ago: hours * HOUR_MS });

  // A guest watches it, the real clock.
  const { ctx, page } = await newPage(browser);
  const api = await f.fakeAccountApi(page, { server });
  await f.fakePubApi(page, api);
  await page.goto(`/r/${id}?cloudtest&from=community`);
  await page.locator('.wc-watch-page[data-watch="playing"]').waitFor({ timeout: 30_000 });
  const r = page.frameLocator('.wc-watch-slot iframe');
  await r.locator('.wc-player').waitFor({ timeout: 30_000 });
  await page.locator('.wc-watch [data-watch="comments"] .wc-watch-cm').first().waitFor();
  // The map on (the player's Panes popup), then a seek on the rail into the fight.
  await r.locator('.wc-player').hover();
  const box = r.locator('.wc-player-box');
  await box.locator('[data-act="panes"]').click();
  await box.locator('.wc-pc-pop[data-pop="panes"] [data-pane="map"]').click();
  await r.locator('.wc-pane[data-pane="map"] canvas').waitFor();
  // The popup closed again.
  await box.locator('[data-act="panes"]').click();
  const rail = (await r.locator('.wc-player-rail').boundingBox())!;
  await page.mouse.click(rail.x + rail.width / 2, rail.y + rail.height * WATCH_AT);
  await sleep(4000);
  await page.mouse.move(VIEWPORT.width - 5, VIEWPORT.height - 5);
  await sleep(1500);
  await shot(page, 'discord3-watch');
  await ctx.close();
}

async function discord3Account(browser: Browser): Promise<void> {
  const f = await cloudFakes();
  const { ctx, page } = await newPage(browser);
  // The community's fakes: its accounts (D3_NAME with D3_PASSWORD among them), listed runs, notes.
  const s = await f.communitySetUp(page, { runs: 12 });
  s.server.flags = { ...s.server.flags, sync: true };
  await f.stubTurnstile(page, { auto: true });
  await page.goto(`/?cloudtest&${f.SKY}`);
  await startMenu(page);
  await d3LogIn(page);
  // The page reloads into the account's space and syncs: the owner row reads synced.
  await page.waitForFunction(
    (n) => {
      const t = document.querySelector('.wc-start .wc-sm-item[data-key="owner"]')?.textContent ?? '';
      return t.includes(n) && /synced/i.test(t);
    },
    D3_NAME,
    { timeout: 30_000 },
  );
  await morphDone(page);
  await page.mouse.move(VIEWPORT.width - 5, VIEWPORT.height - 5);
  await sleep(2500);
  await shot(page, 'discord3-account');
  await ctx.close();
}

/** Where on the rail (a share of its height) the watch shot seeks to. */
const WATCH_AT = 0.97;

// ------------------------------------------------------------ main

/** What a run without arguments makes: the README's pictures. */
const README_SET = [...Object.keys(FRAMES), 'hero', 'character-pane', 'comm-pane', 'map', 'weather-night', 'weather-lightning', 'appearance', 'phone-game', 'phone-chat', 'phone-character', 'lua-editor'];

const known = [...Object.keys(FRAMES), ...Object.keys(SHOTS)];
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : README_SET;
for (const w of wanted) if (!known.includes(w)) throw new Error(`unknown shot ${w}; known: ${known.join(' ')}`);
mkdirSync(OUT, { recursive: true });
const failed: string[] = [];
const attempt = async (name: string, run: () => void | Promise<void>): Promise<void> => {
  console.log(name);
  try {
    await run();
  } catch (err) {
    failed.push(name);
    console.error(`  FAILED: ${err instanceof Error ? err.message : String(err)}`);
  }
};
for (const [name, f] of Object.entries(FRAMES)) if (wanted.includes(name)) await attempt(name, () => frame(name, f));
// The dev server and the browser only for a browser shot.
const shots = Object.entries(SHOTS).filter(([name]) => wanted.includes(name));
if (shots.length) {
  const server = await devServer(PORT);
  const browser = await chromium.launch();
  try {
    for (const [name, run] of shots) await attempt(name, () => run(browser));
  } finally {
    await browser.close();
    const f = ff as Promise<Browser> | null;
    if (f) await (await f).close();
    server?.kill();
  }
}
rmSync(TMP, { recursive: true, force: true });
if (failed.length) {
  console.error(`failed: ${failed.join(' ')}`);
  process.exitCode = 1;
}
