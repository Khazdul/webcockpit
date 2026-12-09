#!/usr/bin/env node
// Stage 101 (the owner's addition, 2026-12-09; M65): what the account "working" mark costs in the real UI, in the
// system Firefox 161 (Marionette, a fresh profile), Playwright's Firefox and the system Chromium.
//
//   node account-mark-101.mjs --url http://localhost:5681/ --browser sys0 --state dialog|dialog-nomark
//        [--secs 40] [--settle 5] [--flash <png>]
//
// The page is a bench production build (build-bench.mjs) served with the fake account API (serve-bench.mjs).
// The run logs in for real (the owner row, Log in, the name and the password: the page reloads into the
// account's space and syncs against the fake), opens the Account page, and presses Log out. The Log out dialog's
// first phase ("Looking at what is on this device…", the mark `wc-so-mark is-pulse`, account-dialogs.tsx) waits on
// `navigator.locks.query()` (gameRunningElsewhere, src/core/space.ts): replaced just before the press by one that
// never answers, so the phase, and the mark, stay up for the window. That is the only thing put on the page.
//   dialog         the dialog as it shows, the mark pulsing (on the quiet page's 20 Hz steps, ADR 0203)
//   dialog-nomark  the same dialog, the mark's `is-pulse` taken off the element once it shows (nothing drawn there)
// --browser sys0 (/usr/bin/firefox, `layout.frame_rate` 0), sys (its defaults), pw0 / pw (Playwright's Firefox),
//           chromium (/usr/bin/chromium through Playwright, --ozone-platform=wayland).
// --profile (Firefox) the Gecko profiler from startup, written at shutdown (read it with ../gecko-prof-96.mjs).
// --flash   (Firefox) `nglayout.debug.paint_flashing` on, and a screenshot after the window (what repaints).
// One text line and one `JSON {...}` line: CPU % of the browser's tree, RAPL package W over --secs, and the verify
// (1 s before and after): paints/s (MozAfterPaint, Firefox), raf/s, the marks shown, the mark's animation and its
// play state, the quiet page's counters, the sky's mode. The caller holds ~/.cache/webcockpit-latency/s101/MEASURING.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, firefox } from 'playwright';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1];
};
const URL0 = opt('url', 'http://localhost:5681/');
if (/:5173\b/.test(URL0)) throw new Error('never 5173');
const KIND = opt('browser', 'sys0');
const STATE = opt('state', 'dialog');
const SECS = Number(opt('secs', 40));
const SETTLE = Number(opt('settle', 5));
const FLASH = opt('flash', null);
const PROFILE = opt('profile', null);
const MPORT = Number(opt('mport', 2841));
const SKY = 'skyHour=19.1&skyMonth=0&skyDay=21&skyYear=3040&skyFreeze';
const NAME = 'Olev', PASSWORD = 'correct horse battery';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const energy = () => Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/energy_uj', 'utf8')) / 1e6;
const RANGE = Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/max_energy_range_uj', 'utf8')) / 1e6;
function cpuOf(mark, root) {
  const procs = new Map();
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
      const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      let env = '';
      try { env = fs.readFileSync(`/proc/${d}/environ`, 'latin1'); } catch {}
      let cmd = '';
      try { cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'latin1'); } catch {}
      procs.set(Number(d), { ppid: Number(f[1]), cpu: (Number(f[11]) + Number(f[12])) / 100, marked: env.includes(`\0${mark}\0`) || env.startsWith(`${mark}\0`), root: cmd.includes(`--wc-bench-mark=${mark.split('=')[1]}`) });
    } catch {}
  }
  const roots = new Set([root, ...[...procs].filter(([, p]) => p.root || p.marked).map(([pid]) => pid)].filter(Boolean));
  const inTree = (pid) => {
    for (let p = pid, i = 0; p > 1 && i < 64; i++) {
      if (roots.has(p)) return true;
      p = procs.get(p)?.ppid ?? 0;
    }
    return false;
  };
  let sum = 0;
  for (const [pid, p] of procs) if (p.marked || inTree(pid)) sum += p.cpu;
  return sum;
}
const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8' }).trim(); } catch { return null; } };
const machine = () => {
  const s = sh('loginctl', ['list-sessions', '--no-legend'])?.split('\n').find((l) => l.split(/\s+/).includes(os.userInfo().username))?.trim().split(/\s+/)[0];
  return {
    bat: fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT')).map((d) => fs.readFileSync(`/sys/class/power_supply/${d}/status`, 'utf8').trim()).join(','),
    locked: s ? sh('loginctl', ['show-session', s, '-p', 'LockedHint', '--value']) : null,
    profile: sh('powerprofilesctl', ['get']),
  };
};

// ------------------------------------------------------------ in the page (function bodies)

const INSTALL = `(() => { if (window.__amN) return; const n = (window.__amN = { raf: 0, paint: 0 });
  const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => r((t) => { n.raf++; cb(t); });
  window.addEventListener('MozAfterPaint', () => { n.paint++; }); })();`;
const VERIFY = `return (async () => {
  const n = window.__amN; const a0 = { ...n }; const t0 = performance.now();
  const m = document.querySelector('.wc-lk-dialog[data-dlg="ac-logout"] .wc-ac-dwork .wc-so-mark');
  const an = m ? m.getAnimations({ subtree: true }) : [];
  const c0 = an.map((a) => a.currentTime);
  await new Promise((r) => setTimeout(r, 1000));
  const s = (performance.now() - t0) / 1000;
  const q = window.__wcQuiet;
  const sky = document.querySelector('[data-sky-mode]');
  const all = document.getAnimations().filter((a) => a.playState !== 'finished' && a.playState !== 'idle');
  const bf = [...document.querySelectorAll('.wc-start *')].filter((e) => { const c = getComputedStyle(e); return c.backdropFilter && c.backdropFilter !== 'none' && e.getClientRects().length; });
  return { blur: bf.length, blurUnder: bf.filter((e) => e.closest('.wc-frame[data-under]')).length, raf: Math.round((n.raf - a0.raf) / s), paints: Math.round((n.paint - a0.paint) / s),
    dialog: !!document.querySelector('.wc-lk-dialog[data-dlg="ac-logout"] [data-logout="syncing"]'),
    text: (document.querySelector('.wc-lk-dialog[data-dlg="ac-logout"] .wc-ac-dwork') || {}).textContent || null,
    mark: m ? m.className : null, pulses: document.querySelectorAll('.wc-so-mark.is-pulse').length,
    anims: an.map((a, i) => (a.animationName || '-') + ':' + a.playState + ':' + (a.currentTime !== c0[i] ? 'moved' : 'still')),
    others: all.filter((a) => !an.includes(a)).map((a) => (a.animationName || a.transitionProperty || a.constructor.name) + ':' + a.playState).slice(0, 8),
    quiet: q ? { stepped: q.stepped(), steps: q.steps(), adopts: q.adopts() } : null,
    sky: sky ? sky.dataset.skyMode + '/' + (sky.dataset.skyClock || '-') : null, space: document.documentElement.dataset.wcSpace || null,
    size: innerWidth + 'x' + innerHeight + '@' + devicePixelRatio, ua: navigator.userAgent };
})();`;
const READY = `return !!document.querySelector('.wc-start .wc-sm-item.is-sel') && document.documentElement.dataset.wcBoot === 'ready'`;
const OWNER = `const r = document.querySelector('.wc-start .wc-sm-item[data-key="owner"]'); return r && r.getClientRects().length ? r.textContent : ''`;
const SEL = {
  owner: '.wc-start .wc-sm-item[data-key="owner"]',
  login: '.wc-start .wc-frame:not([hidden]) [data-page="login"]',
  name: '.wc-start .wc-frame:not([hidden]) [data-field="name"] input',
  password: '.wc-start .wc-frame:not([hidden]) [data-field="password"] input',
  account: '.wc-start .wc-frame:not([hidden]) [data-page="account"]',
  submit: '.wc-start .wc-frame:not([hidden]) [data-btn="LOGIN"]',
  logout: '.wc-start .wc-frame:not([hidden]) [data-btn="LOGOUT"]',
  mark: '.wc-lk-dialog[data-dlg="ac-logout"] .wc-ac-dwork .wc-so-mark.is-pulse',
};
const HOLD_LOCKS = `const l = navigator.locks; l.query = () => new Promise(() => {}); return true;`;
const UNMARK = `const m = document.querySelector(${JSON.stringify(SEL.mark)}); if (!m) return false; m.classList.remove('is-pulse'); return true;`;
const shown = (sel) => `const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0;`;

// ------------------------------------------------------------ system Firefox over Marionette

function marionette(port) {
  let buf = Buffer.alloc(0), id = 0, sock;
  const waits = new Map();
  const pump = () => {
    for (;;) {
      const colon = buf.indexOf(':');
      if (colon < 0) return;
      const len = Number(buf.subarray(0, colon).toString());
      if (buf.length < colon + 1 + len) return;
      const msg = JSON.parse(buf.subarray(colon + 1, colon + 1 + len).toString());
      buf = buf.subarray(colon + 1 + len);
      if (Array.isArray(msg) && msg[0] === 1) {
        const w = waits.get(msg[1]);
        waits.delete(msg[1]);
        if (msg[2]) w?.rej(new Error(JSON.stringify(msg[2])));
        else w?.res(msg[3]);
      }
    }
  };
  const call = (name, params = {}) => new Promise((res, rej) => {
    const body = JSON.stringify([0, ++id, name, params]);
    waits.set(id, { res, rej });
    sock.write(`${Buffer.byteLength(body)}:${body}`);
  });
  const open = async () => {
    for (let i = 0; i < 150; i++) {
      try {
        await new Promise((res, rej) => { sock = net.connect(port, '127.0.0.1', res); sock.once('error', rej); });
        break;
      } catch { await sleep(200); }
    }
    sock.on('data', (d) => { buf = Buffer.concat([buf, d]); pump(); });
    await call('WebDriver:NewSession', { capabilities: {} });
  };
  return { open, call, run: async (script) => (await call('WebDriver:ExecuteScript', { script, args: [], scriptTimeout: 30000 })).value, close: () => call('Marionette:Quit', { flags: ['eForceQuit'] }).catch(() => {}) };
}

async function launch(mark) {
  const env = { ...process.env, [mark.split('=')[0]]: mark.split('=')[1] };
  const fr0 = KIND.endsWith('0');
  if (PROFILE) Object.assign(env, { MOZ_PROFILER_STARTUP: '1', MOZ_PROFILER_SHUTDOWN: path.resolve(PROFILE), MOZ_PROFILER_STARTUP_FEATURES: 'js,stackwalk,cpu', MOZ_PROFILER_STARTUP_FILTERS: 'GeckoMain,Compositor,Renderer,WRRenderBackend,WRSceneBuilder,SwComposite,CanvasRenderer', MOZ_PROFILER_STARTUP_INTERVAL: '1', MOZ_PROFILER_STARTUP_ENTRIES: String(16 * 1024 * 1024) });
  const prefs = { 'dom.send_after_paint_to_content': true, ...(fr0 ? { 'layout.frame_rate': 0 } : {}), ...(FLASH ? { 'nglayout.debug.paint_flashing': true } : {}) };
  if (KIND.startsWith('sys')) {
    if (sh('ss', ['-ltnH', `sport = :${MPORT}`])) throw new Error(`port ${MPORT} is taken (a Firefox left over?)`);
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-am-'));
    const all = { 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'startup.homepage_welcome_url': '', 'datareporting.policy.dataSubmissionEnabled': false, 'toolkit.telemetry.reporting.policy.firstRun': false, 'browser.startup.homepage_override.mstone': 'ignore', 'app.update.enabled': false, 'marionette.port': MPORT, ...prefs };
    fs.writeFileSync(path.join(prof, 'user.js'), Object.entries(all).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
    const child = spawn('/usr/bin/firefox', ['--no-remote', '--new-instance', '--profile', prof, '-marionette', 'about:blank'], { env: { ...env, MOZ_ENABLE_WAYLAND: '1' }, stdio: 'ignore' });
    const m = marionette(MPORT);
    await m.open();
    const find = async (sel) => (await m.call('WebDriver:FindElement', { using: 'css selector', value: sel })).value ?? null;
    const el = (r) => r && (r['element-6066-11e4-a52e-4f735466cecf'] ?? Object.values(r)[0]);
    return {
      pid: child.pid,
      version: sh('/usr/bin/firefox', ['--version']),
      goto: (u) => m.call('WebDriver:Navigate', { url: u }),
      run: (s) => m.run(s),
      click: async (sel) => m.call('WebDriver:ElementClick', { id: el(await find(sel)) }),
      type: async (sel, text) => m.call('WebDriver:ElementSendKeys', { id: el(await find(sel)), text }),
      shot: async (file) => fs.writeFileSync(file, Buffer.from((await m.call('WebDriver:TakeScreenshot', { full: false })).value, 'base64')),
      away: () => m.call('WebDriver:PerformActions', { actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', x: 6, y: 6, origin: 'viewport', duration: 0 }, { type: 'pointerMove', x: 1, y: 1, origin: 'viewport', duration: 0 }] }] }),
      close: async () => {
        await m.close();
        const alive = () => sh('pgrep', ['-f', `profile ${prof}`]);
        for (let i = 0; i < 75 && alive(); i++) await sleep(200);
        if (alive()) { sh('pkill', ['-KILL', '-f', `profile ${prof}`]); await sleep(1000); }
        fs.rmSync(prof, { recursive: true, force: true });
      },
    };
  }
  let browser;
  if (KIND === 'chromium') browser = await chromium.launch({ headless: false, env, executablePath: '/usr/bin/chromium', args: ['--ozone-platform=wayland', `--wc-bench-mark=${mark.split('=')[1]}`] });
  else browser = await firefox.launch({ headless: false, env, firefoxUserPrefs: prefs });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  const run = (s) => page.evaluate(`(async () => { ${s} })()`);
  return {
    pid: browser.process?.()?.pid ?? null,
    version: `${KIND} ${browser.version()}`,
    goto: (u) => page.goto(u),
    run,
    click: (sel) => page.locator(sel).first().click(),
    type: async (sel, text) => {
      const enter = text.endsWith('\uE007');
      await page.locator(sel).first().pressSequentially(enter ? text.slice(0, -1) : text);
      if (enter) await page.locator(sel).first().press('Enter');
    },
    shot: (file) => page.screenshot({ path: file }),
    away: async () => {
      await page.mouse.move(6, 6);
      await page.mouse.move(1, 1);
    },
    close: () => browser.close(),
  };
}

const until = async (b, script, what, ms = 30000) => {
  for (let t = 0; t < ms; t += 200) {
    if (await b.run(script).catch(() => false)) return;
    await sleep(200);
  }
  const dump = await b.run(`return JSON.stringify({ url: location.href, owner: (() => { ${OWNER} })(), rows: [...document.querySelectorAll('.wc-start .wc-sm-item')].map((e) => e.textContent).slice(0, 4), page: [...document.querySelectorAll('.wc-start .wc-frame:not([hidden]) [data-page]')].map((e) => e.dataset.page + ': ' + e.textContent.slice(0, 300)), fields: [...document.querySelectorAll('.wc-start .wc-frame:not([hidden]) input')].map((e) => e.type + '=' + e.value.length), err: [...document.querySelectorAll('.wc-ac-err, .wc-lk-ferr, .wc-sm-flash')].map((e) => e.textContent) })`).catch((e) => String(e));
  throw new Error(`timed out: ${what} ${dump}`);
};

const mark = `WC_AM_RUN=${process.pid}-${Date.now()}`;
const b = await launch(mark);
try {
  const url = `${URL0}?${SKY}`;
  await b.goto(url);
  await until(b, READY, 'the start menu');
  // the owner row comes in once the flags are there (on idle time)
  await until(b, `${OWNER}.length > 0 ? true : false`, 'the owner row');
  await b.click(SEL.owner);
  await until(b, shown(SEL.login), 'Log in');
  await b.type(SEL.name, NAME);
  await b.type(SEL.password, PASSWORD);
  await b.click(SEL.submit);
  // the page reloads into the account's space and syncs against the fake; then the page again with the frozen sky
  // (the reload drops the query), the pointer off the menu (a pointer resting on the rows holds the owner row back)
  await until(b, `return !document.querySelector(${JSON.stringify(SEL.login)})`, 'Log in gone', 60000);
  await sleep(4000);
  await b.goto(url);
  await until(b, READY, 'the start menu again');
  await b.away();
  await until(b, `const t = (() => { ${OWNER} })(); return /Olev.*synced/i.test(t) && !/syncing/i.test(t);`, 'logged in, synced', 60000);
  await b.click(SEL.owner);
  await until(b, shown(SEL.account), 'the Account page');
  await b.away();
  await sleep(1000);
  await b.run(HOLD_LOCKS);
  await b.click(SEL.logout);
  await until(b, shown(SEL.mark), 'the Log out dialog with its mark', 10000);
  let unmarked = null;
  if (STATE === 'dialog-nomark') unmarked = await b.run(UNMARK);
  await b.run(INSTALL);
  await sleep(SETTLE * 1000);
  const m0 = machine();
  const v0 = await b.run(VERIFY);
  const e0 = energy(), c0 = cpuOf(mark, b.pid), t0 = performance.now();
  await sleep(SECS * 1000);
  const e1 = energy(), c1 = cpuOf(mark, b.pid), t1 = performance.now();
  const v1 = await b.run(VERIFY);
  if (FLASH) await b.shot(FLASH);
  const s = (t1 - t0) / 1000;
  let de = e1 - e0;
  if (de < 0) de += RANGE;
  const r = { browser: KIND, state: STATE, url, unmarked, version: b.version, machine: m0, secs: Math.round(s), cpu: Number((((c1 - c0) / s) * 100).toFixed(1)), watts: Number((de / s).toFixed(2)), verify: { before: v0, after: v1 }, at: new Date().toISOString() };
  console.log(`JSON ${JSON.stringify(r)}`);
  console.log(`${STATE.padEnd(13)} ${KIND.padEnd(8)} ${r.secs} s  CPU ${String(r.cpu).padStart(6)} %  package ${r.watts} W  paints ${v1.paints}/s (before ${v0.paints}/s) raf ${v1.raf}/s  mark ${v1.mark} ${v1.anims.join(',') || '-'}  pulses ${v1.pulses}  quiet ${v1.quiet ? `${v1.quiet.stepped}/${v1.quiet.steps}` : '-'}  dialog ${v1.dialog}  blur ${v1.blur}/${v1.blurUnder} under  sky ${v1.sky}  others ${v1.others.join(',') || '-'}  ${v1.size}  ${m0.bat} locked=${m0.locked} ${m0.profile}`);
} finally {
  await b.close();
}
