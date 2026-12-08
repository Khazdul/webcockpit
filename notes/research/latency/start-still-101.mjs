#!/usr/bin/env node
// Stage 101 (the start page that keeps painting with its sky frozen; M62): what the start page costs at rest, and
// what the browser paints there, in system Firefox (Marionette, a fresh profile), Playwright's Firefox and Chromium.
//
//   node notes/research/latency/start-still-101.mjs --url http://localhost:5631/ --browser sys0 [--state start|start-sky]
//        [--secs 40] [--settle 5] [--nudge] [--profile <out.json>] [--anims]
//
// --browser  sys0 (/usr/bin/firefox, `layout.frame_rate` 0), sys (its defaults), pw0 / pw (Playwright's Firefox,
//            the same two), chromium (/usr/bin/chromium through Playwright, --ozone-platform=wayland, as M61).
// --state    start: the start page with `?skyFreeze` (one still frame, no loop); start-sky: the page as it is.
//            Nothing hidden, no style added (unlike M61's harness).
// --nudge    M61's restyle: the sky's opacity to 0.999 and back two frames later, 1.5 s after the load.
// --profile  (Firefox only) the Gecko profiler from startup (MOZ_PROFILER_STARTUP, written at shutdown,
//            MOZ_PROFILER_SHUTDOWN): read it with gecko-prof-96.mjs, or --ticks below.
// One text line and one `JSON {...}` line: CPU % of the browser's tree (the processes with this run's environment
// mark or below its root), RAPL package W over --secs, and the verify (read over 1 s before and after the window):
// raf/s (the page's animation-frame callbacks, counted from a wrapper installed after the load), c2d/s (2D canvas
// draw calls), paints/s (Firefox: MozAfterPaint events, `dom.send_after_paint_to_content`), the sky's mode and clock,
// and every animation on the page that is not finished or idle: its kind, name, play state, `pending`, current
// time, its effect's timing and keyframes, and its target with its parents.
// The caller holds ~/.cache/webcockpit-latency/s101/MEASURING. Never port 5173.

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
const flag = (k) => args.includes(`--${k}`);
const URL0 = opt('url', 'http://localhost:5631/');
if (/:5173\b/.test(URL0)) throw new Error('never 5173');
const KIND = opt('browser', 'sys0');
const STATE = opt('state', 'start');
const SECS = Number(opt('secs', 40));
const SETTLE = Number(opt('settle', 5));
const NUDGE = flag('nudge');
const PROFILE = opt('profile', null);
const MPORT = Number(opt('mport', 2839));
const TIMELINE = Number(opt('timeline', 0));
const URL = STATE === 'start' ? `${URL0}?skyFreeze` : URL0;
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
  // Firefox restarts itself on a fresh profile (the first pid is gone, the new main is the session's child) and its
  // sandboxed content processes' environ is unreadable: every marked process is a root of the tree too.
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

// ------------------------------------------------------------ in the page (as a function body: Marionette and Playwright)

/** Installs the counters (once); returns nothing. */
const INSTALL = `(() => { if (window.__ssN) return; const n = (window.__ssN = { raf: 0, c2d: 0, paint: 0 });
  const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => r((t) => { n.raf++; cb(t); });
  const P = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
  if (P) for (const k of ['drawImage', 'fillRect', 'clearRect', 'putImageData', 'fill', 'stroke']) { const f = P[k]; P[k] = function (...a) { n.c2d++; return f.apply(this, a); }; }
  window.addEventListener('MozAfterPaint', () => { n.paint++; }); })();`;
/** The verify: resolves with an object after 1 s. */
const VERIFY = `return (async () => {
  const n = window.__ssN; const a0 = { ...n }; const t0 = performance.now();
  await new Promise((r) => setTimeout(r, 1000));
  const s = (performance.now() - t0) / 1000;
  const chain = (e) => { const o = []; for (let x = e, i = 0; x && x.nodeType === 1 && i < 6; x = x.parentElement, i++) { const c = String(x.className && x.className.baseVal !== undefined ? x.className.baseVal : x.className || '').split(' ').filter(Boolean).slice(0, 2).join('.'); o.push(x.tagName.toLowerCase() + (c ? '.' + c : '') + (x.id ? '#' + x.id : '')); } return o.join('<'); };
  const anims = document.getAnimations().filter((a) => a.playState !== 'finished' && a.playState !== 'idle').map((a) => {
    const e = a.effect, t = e && e.getComputedTiming ? e.getComputedTiming() : {}, tg = e && e.target;
    let kf = []; try { kf = e.getKeyframes().map((k) => Object.entries(k).filter(([p]) => !['computedOffset', 'easing', 'composite'].includes(p) || k[p] !== 'auto' && p !== 'computedOffset').map(([p, v]) => p + ':' + v).join(',')); } catch {}
    const st = tg ? getComputedStyle(tg) : null;
    return { kind: a.constructor.name, name: a.animationName || a.transitionProperty || a.id || '', play: a.playState, pending: a.pending, cur: a.currentTime, start: a.startTime, timeline: a.timeline === document.timeline ? 'doc' : String(a.timeline), dur: t.duration, iters: t.iterations, end: t.endTime, fill: t.fill, progress: t.progress, phase: t.activeDuration, kf, target: tg ? chain(tg) : null, display: st && st.display, visibility: st && st.visibility, opacity: st && st.opacity, rendered: tg ? tg.getClientRects().length : null };
  });
  const sky = document.querySelector('[data-sky-mode]');
  return { raf: Math.round((n.raf - a0.raf) / s), c2d: Math.round((n.c2d - a0.c2d) / s), paints: Math.round((n.paint - a0.paint) / s), sky: sky ? sky.dataset.skyMode + '/' + (sky.dataset.skyClock || '-') : null, anims, docTime: document.timeline.currentTime, boot: document.documentElement.dataset.wcBoot || null, size: innerWidth + 'x' + innerHeight + '@' + devicePixelRatio, ua: navigator.userAgent };
})();`;
const READY = `return !!document.querySelector('.wc-start .wc-sm-item.is-sel') && document.documentElement.dataset.wcBoot === 'ready'`;
const DO_NUDGE = `return new Promise((res) => { const e = document.querySelector('[data-sky-mode]'); if (!e) return res(false); e.style.opacity = '0.999'; requestAnimationFrame(() => requestAnimationFrame(() => { e.style.opacity = ''; res(true); })); });`;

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
  const prefs = { 'dom.send_after_paint_to_content': true, ...(fr0 ? { 'layout.frame_rate': 0 } : {}) };
  if (KIND.startsWith('sys')) {
    if (sh('ss', ['-ltnH', `sport = :${MPORT}`])) throw new Error(`port ${MPORT} is taken (a Firefox left over?)`);
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-ss-'));
    const all = { 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'startup.homepage_welcome_url': '', 'datareporting.policy.dataSubmissionEnabled': false, 'toolkit.telemetry.reporting.policy.firstRun': false, 'browser.startup.homepage_override.mstone': 'ignore', 'app.update.enabled': false, 'marionette.port': MPORT, ...prefs };
    fs.writeFileSync(path.join(prof, 'user.js'), Object.entries(all).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
    const child = spawn('/usr/bin/firefox', ['--no-remote', '--new-instance', '--profile', prof, '-marionette', 'about:blank'], { env: { ...env, MOZ_ENABLE_WAYLAND: '1' }, stdio: 'ignore' });
    const m = marionette(MPORT);
    await m.open();
    const caps = await m.call('WebDriver:GetWindowHandle').catch(() => null);
    return {
      pid: child.pid,
      version: sh('/usr/bin/firefox', ['--version']),
      goto: (u) => m.call('WebDriver:Navigate', { url: u }),
      run: (s) => m.run(s),
      close: async () => {
        // Firefox restarts itself on a fresh profile (its first pid is gone): wait for every process of the profile
        await m.close();
        const alive = () => sh('pgrep', ['-f', `profile ${prof}`]);
        for (let i = 0; i < 75 && alive(); i++) await sleep(200);
        if (alive()) { sh('pkill', ['-KILL', '-f', `profile ${prof}`]); await sleep(1000); }
        fs.rmSync(prof, { recursive: true, force: true });
      },
      caps,
    };
  }
  let browser;
  if (KIND === 'chromium') browser = await chromium.launch({ headless: false, env, executablePath: '/usr/bin/chromium', args: ['--ozone-platform=wayland', `--wc-bench-mark=${mark.split('=')[1]}`] });
  else browser = await firefox.launch({ headless: false, env, firefoxUserPrefs: prefs });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  // Playwright's evaluate takes an expression; the scripts above are function bodies.
  const run = (s) => page.evaluate(`(async () => { ${s} })()`);
  return { pid: browser.process?.()?.pid ?? null, version: `${KIND} ${browser.version()}`, goto: (u) => page.goto(u), run, close: () => browser.close() };
}

const mark = `WC_SS_RUN=${process.pid}-${Date.now()}`;
const b = await launch(mark);
try {
  await b.goto(URL);
  for (let i = 0; i < 150 && !(await b.run(READY).catch(() => false)); i++) await sleep(200);
  await b.run(INSTALL);
  if (TIMELINE) {
    // --timeline N: N one-second samples from the load (paints/s, raf/s, the animations not finished), then exit
    const t0 = Date.now();
    let e = energy(), c = cpuOf(mark, b.pid), tt = performance.now();
    for (let i = 0; i < TIMELINE; i++) {
      const v = await b.run(VERIFY);
      const e1 = energy(), c1 = cpuOf(mark, b.pid), t1 = performance.now();
      const w = (((e1 - e + (e1 < e ? RANGE : 0)) / (t1 - tt)) * 1000).toFixed(1), cp = (((c1 - c) / (t1 - tt)) * 1e5).toFixed(0);
      e = e1; c = c1; tt = t1;
      const an = v.anims.map((a) => `${a.kind}:${a.name || '-'}:${a.play}${a.pending ? ':PENDING' : ''}:cur=${Math.round(a.cur)}/${a.end}@${a.target}`).join(' ') || '-';
      console.log(`t+${((Date.now() - t0) / 1000).toFixed(1)} ${w} W cpu ${cp} % paints ${v.paints}/s raf ${v.raf}/s c2d ${v.c2d}/s sky ${v.sky} anims ${an}`);
      if (i === 0) console.log(`JSON0 ${JSON.stringify(v)}`);
    }
  }
  let nudged = false;
  if (!TIMELINE) {
  if (NUDGE) { await sleep(1500); nudged = await b.run(DO_NUDGE); }
  await sleep(SETTLE * 1000);
  const m0 = machine();
  const v0 = await b.run(VERIFY);
  const e0 = energy(), c0 = cpuOf(mark, b.pid), t0 = performance.now();
  await sleep(SECS * 1000);
  const e1 = energy(), c1 = cpuOf(mark, b.pid), t1 = performance.now();
  const v1 = await b.run(VERIFY);
  const s = (t1 - t0) / 1000;
  let de = e1 - e0;
  if (de < 0) de += RANGE;
  const r = { browser: KIND, state: STATE, url: URL, nudged, version: b.version, machine: m0, secs: Math.round(s), cpu: Number((((c1 - c0) / s) * 100).toFixed(1)), watts: Number((de / s).toFixed(2)), verify: { before: v0, after: v1 }, at: new Date().toISOString() };
  const an = (v) => v.anims.map((a) => `${a.kind}:${a.name || '-'}:${a.play}${a.pending ? ':PENDING' : ''}@${a.target}`).join(' ') || '-';
  console.log(`JSON ${JSON.stringify(r)}`);
  console.log(`${STATE.padEnd(9)} ${KIND.padEnd(8)} ${r.secs} s  CPU ${String(r.cpu).padStart(6)} %  package ${r.watts} W  raf ${v1.raf}/s c2d ${v1.c2d}/s paints ${v1.paints}/s (before ${v0.paints}/s)  sky ${v1.sky}  anims ${an(v1)}  ${v1.size}  ${m0.bat} locked=${m0.locked} ${m0.profile}`);
  }
} finally {
  await b.close();
}
