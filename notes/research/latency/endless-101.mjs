#!/usr/bin/env node
// Stage 101 goal 3 (ADR 0203): the watts of the six endless animations outside play, one at a time, under Firefox's
// `layout.frame_rate` 0 (and optionally default Firefox and Chromium). A small harness for the final series (M61):
// it does not run a series itself, it measures what it is told.
//
//   node notes/research/latency/endless-101.mjs --dist <dir> [--build] [--port 5603] [--browsers firefox0,chromium]
//        [--states start,import,account,...] [--secs 60] [--settle 5] [--headless] [--shots <out prefix>]
//
// --dist     a production build (`vite build --outDir <dir>`); --build makes it first from this checkout.
// --port     the `vite preview` of it (started here unless that port already serves it; NOISO, as the series:
//            preview-noiso.config.mjs). Never 5173.
// --browsers firefox0 (Playwright's Firefox, `layout.frame_rate` 0; the default), firefox (its defaults), chromium.
// --states   which ones (default: all below, each in a fresh browser). A `:rm` suffix runs the state under
//            `prefers-reduced-motion: reduce` (the account mark, the key-capture dot and the poster's ring stop
//            there: the state's own baseline; the import bar becomes a slow pulse, still stepped).
// --secs     how long each state is held while it is measured; --settle the wait before.
// --shots    instead of measuring: 4 pictures of the animated element 60 ms apart, as one strip,
//            `<prefix>-<state>.png` (the stage's pictures: docs/stages/img/101-step-<name>-{main,feat}.png).
//
// Each state shows exactly one of the six (or none: the baselines):
//   start      baseline: the start page at rest (its sky runs: on a timer under frame_rate 0, ADR 0199)
//   import     the import bar: Profiles → Import → Choose files… with a file whose read never ends (File.arrayBuffer
//              held for the name `hold.set`), so the page stays on "Reading …" with its bar
//   account    the account "working" mark (`wc-so-mark is-pulse`, account-dialogs.tsx): no account in a bench, so
//              the dialog line's markup is put on the start page as the Log out dialog shows it (start.css is loaded
//              there; the start sky runs: compare with `start`)
//   keycap     the key-capture dot: Profiles → Edit → M (macros) → N (a new macro: "Press the key to bind…")
//   reel       the Spotlights reel playing: History → Restore (tests/fixtures/runs-demo.jsonl.gz) → 2 → Enter
//              (the viewer pauses the start sky); the reel is about 2.5 min long: keep --secs below 120
//   reel-paused baseline for `reel`: the same, Space pressed (the loop stops)
//   poster     the replay poster's ring: History → Restore → the Rasta session → Share → O (the HTML replay
//              downloaded), the file opened in a new page (file://, its own quiet page)
//   cockpit    baseline: Enter MUME against a silent fake server (no GMCP, nothing moves)
//   perf       `#perf` typed in that cockpit: the overlay's frame pairs
//
// Each line: the state, the browser, the seconds, the browser's CPU % (all its processes: the ones carrying this run's
// environment mark, as commit-bench.mjs's WC_CPU_MARK), RAPL package W (/sys/class/powercap/intel-rapl:0/energy_uj, as
// commit-bench.mjs), and a verify object: `anims` the endless animations on the page with their play state, `moves` how
// many times their time changed in one second (stepped: about 20; on the browser's clock: its frame rate), `raf` the
// page's animation-frame callbacks per second (the reel's and #perf's loops: at most 20), `quiet` the quiet page's
// counters (`window.__wcQuiet`, absent in the HTML replay), and the battery, the lock and the power profile.
// It waits while ~/.cache/webcockpit-latency/s101/MEASURING exists (another bench is measuring).

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from 'playwright';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1];
};
const flag = (k) => args.includes(`--${k}`);
const DIST = path.resolve(opt('dist', path.join(os.homedir(), '.cache/webcockpit-latency/s101/dist-endless')));
const PORT = Number(opt('port', 5603));
const SECS = Number(opt('secs', 60));
const SETTLE = Number(opt('settle', 5));
const HEADLESS = flag('headless');
const SHOTS = opt('shots', null);
const ALL = ['start', 'import', 'account', 'keycap', 'reel', 'reel-paused', 'poster', 'cockpit', 'perf'];
const STATES = opt('states', ALL.join(',')).split(',').filter(Boolean);
const BROWSERS = opt('browsers', SHOTS ? 'chromium' : 'firefox0').split(',');
const BUSY = path.join(os.homedir(), '.cache/webcockpit-latency/s101/MEASURING');
if (PORT === 5173) throw new Error('never 5173 (the owner\'s dev server)');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, a) => {
  try {
    return execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};
const machine = () => ({
  bat: (() => {
    try {
      return fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT')).map((d) => fs.readFileSync(`/sys/class/power_supply/${d}/status`, 'utf8').trim()).join(',');
    } catch {
      return null;
    }
  })(),
  locked: (() => {
    const s = sh('loginctl', ['list-sessions', '--no-legend'])?.split('\n').find((l) => l.split(/\s+/).includes(os.userInfo().username))?.trim().split(/\s+/)[0];
    return s ? sh('loginctl', ['show-session', s, '-p', 'LockedHint', '--value']) : null;
  })(),
  profile: sh('powerprofilesctl', ['get']),
});

async function waitQuiet() {
  while (fs.existsSync(BUSY)) {
    console.error(`waiting: ${BUSY} exists`);
    await sleep(60_000);
  }
}

// ------------------------------------------------------------ build and preview

async function preview() {
  if (flag('build')) {
    await waitQuiet();
    execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', DIST, '--emptyOutDir'], { cwd: REPO, stdio: 'inherit' });
  }
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error(`no build in ${DIST} (--build)`);
  const url = `http://localhost:${PORT}/`;
  const up = async () => {
    try {
      return (await fetch(url)).ok;
    } catch {
      return false;
    }
  };
  if (await up()) {
    console.error(`port ${PORT} already serves a page: used as is (it must be a preview of ${DIST})`);
    return null;
  }
  const child = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--outDir', DIST, '--port', String(PORT), '--strictPort', '--config', path.join(REPO, 'notes/research/latency/preview-noiso.config.mjs')], { cwd: REPO, stdio: 'ignore', detached: false });
  for (let i = 0; i < 100 && !(await up()); i++) await sleep(100);
  if (!(await up())) throw new Error('the preview did not start');
  return child;
}

// ------------------------------------------------------------ cost

const energy = () => {
  try {
    return Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/energy_uj', 'utf8')) / 1e6;
  } catch {
    return NaN;
  }
};
const RANGE = (() => {
  try {
    return Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/max_energy_range_uj', 'utf8')) / 1e6;
  } catch {
    return Infinity;
  }
})();
/** CPU seconds of every process that carries `mark` in its environment (the browser and all its children). */
function cpuOf(mark) {
  let sum = 0;
  const tick = 100; // USER_HZ
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      if (!fs.readFileSync(`/proc/${d}/environ`, 'latin1').includes(`\0${mark}\0`) && !fs.readFileSync(`/proc/${d}/environ`, 'latin1').startsWith(`${mark}\0`)) continue;
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
      const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      sum += (Number(f[11]) + Number(f[12])) / tick;
    } catch {}
  }
  return sum;
}

// ------------------------------------------------------------ the states

const IAC = 255, WILL = 251, GMCP = 201;
const FIXTURE = path.join(REPO, 'tests/fixtures/runs-demo.jsonl.gz');
const SAMPLE = path.join(REPO, 'tests/fixtures/import/e2e-sample.set');
const frameSel = '.wc-start .wc-frame:not([hidden])';
const NAMES = ['wc-imp-run', 'wc-imp-pulse', 'wc-so-breathe', 'wc-pe-pulse', 'wc-poster-breathe'];

/** Counts the page's animation-frame callbacks (`__rafN`), from before its scripts. */
const RAF_COUNT = `(() => { const r = window.requestAnimationFrame.bind(window); window.__rafN = 0; window.requestAnimationFrame = (cb) => r((t) => { window.__rafN++; cb(t); }); })();`;

const silentMume = (page) =>
  page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    ws.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('\r\nBy what name do you wish to be known? ')]));
  });

async function startPage(page) {
  await silentMume(page);
  await page.route(/^https:\/\/mume\.org\//, (r) => r.abort());
  await page.goto(`http://localhost:${PORT}/`);
  await page.locator('.wc-start .wc-sm-item.is-sel').waitFor();
}
async function profiles(page) {
  await startPage(page);
  await page.locator('.wc-start .wc-sm-item[data-key="profile"]').click();
  await page.locator(`${frameSel} .wc-lk-hood-t:not(.is-out)`, { hasText: 'Profiles' }).waitFor();
}
async function restored(page) {
  await startPage(page);
  await page.locator('.wc-start .wc-sm-item[data-key="history"]').click();
  await page.locator(`${frameSel} .wc-hist`).waitFor();
  const chooser = page.waitForEvent('filechooser');
  await page.locator(`${frameSel} [data-btn="RESTORE"]`).click();
  await (await chooser).setFiles(FIXTURE);
  await page.locator(`${frameSel} .wc-lk-flash`, { hasText: /^Restored/ }).waitFor();
  await page.locator(`${frameSel} .wc-hist .wc-lk-tr`).nth(2).waitFor();
}
async function reel(page) {
  await restored(page);
  await page.keyboard.press('2');
  await page.locator(`${frameSel} .wc-spw-card`).nth(4).waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.wc-spv').waitFor();
}
async function cockpit(page) {
  await startPage(page);
  await page.keyboard.press('Enter');
  await page.locator('.wc-input-field').waitFor();
}

/** state -> how to open it on `page` (it may return another page: the poster's file), and the element pictured. */
const OPEN = {
  start: { open: startPage, shot: '.wc-start .wc-sm' },
  import: {
    open: async (page) => {
      await profiles(page);
      await page.evaluate(() => {
        const own = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = function () {
          return this.name === 'hold.set' ? new Promise(() => {}) : own.call(this);
        };
      });
      const chooser = page.waitForEvent('filechooser');
      await page.locator('.wc-start [data-btn="IMPORT"]').click();
      await page.locator(`${frameSel} [data-btn="CHOOSE"]`).click();
      await (await chooser).setFiles({ name: 'hold.set', mimeType: 'text/plain', buffer: fs.readFileSync(SAMPLE) });
      await page.locator('.wc-imp-bar').waitFor();
    },
    shot: '.wc-imp-reading',
  },
  account: {
    open: async (page) => {
      await startPage(page);
      await page.evaluate(() => {
        const box = document.createElement('div');
        box.className = 'wc-endless-bench';
        box.style.cssText = 'position:fixed;left:40px;bottom:40px;z-index:50;padding:14px 18px;background:rgb(20 24 30 / 0.9);color:#ddd;font:14px sans-serif';
        box.innerHTML = '<p class="wc-ac-dwork" data-logout="syncing" style="display:flex;gap:10px;align-items:center;margin:0"><span class="wc-so-mark is-pulse" aria-hidden="true"></span><span>Syncing before you log out…</span></p>';
        document.querySelector('.wc-start').append(box);
      });
    },
    shot: '.wc-endless-bench',
  },
  keycap: {
    open: async (page) => {
      await profiles(page);
      await page.locator('.wc-start [data-btn="EDIT"]').click();
      await page.locator('.wc-frame:not([hidden]) .wc-pe').waitFor();
      await page.waitForTimeout(500);
      await page.keyboard.press('m');
      await page.locator('.wc-frame:not([hidden]) .wc-pe[data-kind="macro"]').waitFor();
      await page.keyboard.press('n');
      await page.locator('.wc-pe-keywait').waitFor();
    },
    shot: '.wc-lk-dialog[data-dlg="bind"]',
  },
  reel: { open: reel, shot: '.wc-spv-trk' },
  'reel-paused': {
    open: async (page) => {
      await reel(page);
      await page.waitForTimeout(1500);
      await page.keyboard.press('Space');
    },
    shot: '.wc-spv-trk',
  },
  poster: {
    open: async (page, ctx) => {
      await restored(page);
      const hist = page.locator(`${frameSel} .wc-hist`);
      await page.keyboard.press('Home');
      await page.keyboard.press('ArrowDown');
      await hist.locator('.wc-lk-tr.is-on', { hasText: 'Rasta' }).waitFor();
      await hist.locator('[data-btn="EXPORT"]').click();
      await page.locator(`${frameSel} .wc-exp-row`).first().waitFor();
      const dl = page.waitForEvent('download');
      await page.keyboard.press('o');
      const file = path.join(ctx.tmp, 'replay.html');
      await (await dl).saveAs(file);
      const p = await ctx.context.newPage();
      await page.close();
      await p.goto(`file://${file}`);
      await p.locator('.wc-poster').waitFor();
      return p;
    },
    shot: '.wc-poster-play',
  },
  cockpit: { open: cockpit, shot: '.wc-input-field', wait: 8000 },
  perf: {
    open: async (page) => {
      await cockpit(page);
      await page.locator('.wc-input-field').fill('#perf');
      await page.keyboard.press('Enter');
      await page.locator('.wc-perf-overlay').waitFor();
    },
    shot: '.wc-perf-overlay',
    // Enter MUME's transition (6.3 s) is over the cockpit until then
    wait: 8000,
  },
};

/** The verify object, read in the page over one second. */
const VERIFY = async (page) =>
  page.evaluate(async (names) => {
    const mine = () => document.getAnimations().filter((a) => names.includes(a.animationName));
    const a0 = mine();
    const seen = a0.map(() => new Set());
    const r0 = window.__rafN ?? 0, t0 = performance.now();
    while (performance.now() - t0 < 1000) {
      a0.forEach((a, i) => seen[i].add(String(a.currentTime)));
      await new Promise((r) => setTimeout(r, 4));
    }
    const s = (performance.now() - t0) / 1000;
    const q = window.__wcQuiet;
    return {
      anims: a0.map((a, i) => `${a.animationName}:${a.playState}:${seen[i].size - 1}`).join(' ') || '-',
      raf: Math.round(((window.__rafN ?? 0) - r0) / s),
      quiet: q ? { stepped: q.stepped(), steps: q.steps(), adopts: q.adopts() } : null,
      rm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  }, NAMES);

async function launch(kind, mark, tmp) {
  const env = { ...process.env, [mark.split('=')[0]]: mark.split('=')[1] };
  if (kind === 'chromium') return chromium.launch({ headless: HEADLESS || !!SHOTS, env });
  return firefox.launch({
    headless: HEADLESS || !!SHOTS,
    env,
    firefoxUserPrefs: kind === 'firefox0' ? { 'layout.frame_rate': 0 } : {},
    ...(tmp ? {} : {}),
  });
}

async function one(kind, spec) {
  const [state, rm] = spec.split(':');
  const how = OPEN[state];
  if (!how) throw new Error(`unknown state ${state}`);
  const mark = `WC_ENDLESS_RUN=${process.pid}-${Date.now()}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-endless-'));
  const browser = await launch(kind, mark, tmp);
  try {
    const context = await browser.newContext({
      viewport: { width: 1400, height: 900 },
      deviceScaleFactor: SHOTS ? 2 : 1,
      acceptDownloads: true,
      reducedMotion: rm === 'rm' ? 'reduce' : 'no-preference',
    });
    await context.addInitScript(RAF_COUNT);
    let page = await context.newPage();
    page = (await how.open(page, { context, tmp })) ?? page;
    await page.mouse.move(2, 2);
    if (SHOTS) {
      await page.waitForTimeout(how.wait ?? 1500);
      const el = page.locator(how.shot).first();
      const b = await el.boundingBox();
      const pad = 16;
      const clip = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + 2 * pad, height: b.height + 2 * pad };
      const pics = [];
      let last = 0;
      for (let i = 0; i < 4; i++) {
        const wait = 60 - (Date.now() - last);
        if (i > 0 && wait > 0) await page.waitForTimeout(wait);
        last = Date.now();
        pics.push(await page.screenshot({ clip }));
      }
      return { state: spec, pics };
    }
    await page.waitForTimeout(SETTLE * 1000);
    const v0 = await VERIFY(page);
    const e0 = energy(), c0 = cpuOf(mark), t0 = performance.now();
    await page.waitForTimeout(SECS * 1000);
    const e1 = energy(), c1 = cpuOf(mark), t1 = performance.now();
    const v1 = await VERIFY(page);
    const s = (t1 - t0) / 1000;
    let de = e1 - e0;
    if (de < 0) de += RANGE;
    return { state: spec, browser: kind, secs: Math.round(s), cpu: (((c1 - c0) / s) * 100).toFixed(1), watts: (de / s).toFixed(2), verify: { before: v0, after: v1 } };
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** The four pictures side by side (one under the other for a wide element), 8 px apart, on a dark ground. */
async function strip(pics, out) {
  const sharp = (await import('sharp')).default;
  const metas = await Promise.all(pics.map((p) => sharp(p).metadata()));
  const w = metas[0].width, h = metas[0].height, gap = 8;
  const down = w > 1600;
  await sharp({ create: { width: down ? w : 4 * w + 3 * gap, height: down ? 4 * h + 3 * gap : h, channels: 4, background: { r: 10, g: 12, b: 16, alpha: 1 } } })
    .composite(pics.map((p, i) => ({ input: p, left: down ? 0 : i * (w + gap), top: down ? i * (h + gap) : 0 })))
    .png()
    .toFile(out);
}

const server = await preview();
try {
  const m = machine();
  console.log(`# endless-101 ${new Date().toISOString()} dist ${DIST} port ${PORT} secs ${SECS} settle ${SETTLE} headless ${HEADLESS} battery ${m.bat} locked ${m.locked} profile ${m.profile}`);
  if (!SHOTS && !HEADLESS && m.locked !== 'no') console.log('# WARNING: the screen is locked (or unknown): headed frame rates halve');
  for (const kind of BROWSERS) {
    for (const s of STATES) {
      await waitQuiet();
      const r = await one(kind, s);
      if (SHOTS) {
        const out = `${SHOTS}-${s.replace(':', '-')}.png`;
        await strip(r.pics, out);
        console.log(`${s}\t${out}`);
      } else {
        const v = r.verify.after;
        console.log(`${r.state.padEnd(12)} ${r.browser.padEnd(9)} ${r.secs} s  CPU ${r.cpu.padStart(6)} %  package ${r.watts} W  anims ${v.anims}  raf ${v.raf}/s  quiet ${v.quiet ? `${v.quiet.stepped} stepped, ${v.quiet.steps} steps, ${v.quiet.adopts} adopts` : '-'}  (before: ${r.verify.before.anims}, raf ${r.verify.before.raf}/s)`);
      }
    }
  }
} finally {
  server?.kill();
}
