#!/usr/bin/env node
// Stage 101, the owner's addition of 2026-12-09 (the demos; series M64 and the measurements before it). Derived from
// sky-clock-101.mjs (the same three browsers, W and CPU): the cockpit against a loopback MUME (a WebSocket server
// here, as commit-bench.mjs: the page's WebSocket is swapped for it before Enter MUME; the login's GMCP from
// tests/fixtures/gmcp-demo.log), then one state:
//
//   demo:<scene>        `#weather demo <scene>` typed in the input line (scene: all, sunrise, sunset, snow, birds,
//                       rain); measured from the command over the scene's whole length (SCENE_S) minus 1 s
//   nocap:<scene>       the same demo with its caption box `display: none` (injected CSS): the same weather, pins,
//                       events and pace, without what the caption adds
//   wx:<weather>:<day|night>   no demo: the weather set by GMCP (Char.Vitals weather: clear ' ', clouds '~', rain "'",
//                       heavy '"', snow '*'; night by Event.Sun dark), measured --secs after --settle
//
//   node notes/research/latency/demos-101.mjs --url http://localhost:5671/ --browser sys0 --state demo:rain
//        [--secs 30] [--settle 10] [--mport 5679] [--wsport 5678] [--shot out.png] [--timeline]
//
// --browser  sys0 (/usr/bin/firefox, `layout.frame_rate` 0), sys (its defaults), chromium (/usr/bin/chromium through
//            Playwright, --ozone-platform=wayland, as M61).
// --timeline: a line a second through the window (W, CPU, paints/s, raf/s, the running animations).
// The caller holds ~/.cache/webcockpit-latency/s101/MEASURING. Never port 5173.

import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1];
};
const flag = (k) => args.includes(`--${k}`);
const URL0 = opt('url', 'http://localhost:5671/');
if (/:5173\b/.test(URL0)) throw new Error('never 5173');
const KIND = opt('browser', 'sys0');
const STATE = opt('state', 'demo:rain');
const SECS = Number(opt('secs', 30));
const SETTLE = Number(opt('settle', 10));
const MPORT = Number(opt('mport', 5679));
const WSPORT = Number(opt('wsport', 5678));
const SHOT = opt('shot', null);
const TIMELINE = flag('timeline');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Each scene's length, s (src/weather/demo-script.ts; checked against the caption's "left" at the start). */
const SCENE_S = { all: 181, sunrise: 80, sunset: 86, snow: 58, birds: 43, rain: 39 };
const [kind, a1, a2] = STATE.split(':');
if (!['demo', 'nocap', 'wx'].includes(kind)) throw new Error(`state ${STATE}`);
if (kind !== 'wx' && !(a1 in SCENE_S)) throw new Error(`scene ${a1}`);
const SKY = { clear: ' ', clouds: '~', rain: "'", heavy: '"', snow: '*', indoors: null };
if (kind === 'wx' && !(a1 in SKY)) throw new Error(`weather ${a1}`);
const NIGHT = kind === 'wx' && a2 === 'night';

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

// ------------------------------------------------------------ the loopback MUME (as commit-bench.mjs)

const IAC = 255;
const PROMPT = Buffer.concat([Buffer.from('\r\n!# Mana:Burning> '), Buffer.from([IAC, 249])]);
const gmcpFrame = (text) => Buffer.concat([Buffer.from([IAC, 250, 201]), Buffer.from(text), Buffer.from([IAC, 240])]);
function gmcpLogin() {
  const log = fs.readFileSync(path.join(REPO, 'tests/fixtures/gmcp-demo.log'), 'utf8').split('\n');
  const out = [Buffer.from([IAC, 251, 201])];
  for (const w of ['Comm.Channel.List', 'Char.Name', 'Char.StatusVars', 'Char.Vitals', 'Group.Set']) {
    const l = log.find((x) => x.includes(`GMCP ${w} `));
    let text = l.slice(l.indexOf('GMCP ') + 5);
    // the demos start from the fixture's clear sky (they pin their own); wx sets the weather
    if (w === 'Char.Vitals' && kind === 'wx') text = text.replace(/"weather":(?:null|"(?:[^"\\]|\\.)*")/, `"weather":${JSON.stringify(SKY[a1])}`);
    out.push(gmcpFrame(text));
  }
  if (NIGHT) out.push(gmcpFrame('Event.Sun {"what":"dark"}'));
  return out;
}
let connected = false;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const wsFrame = (b) => {
  const n = b.length;
  const head = n < 126 ? Buffer.from([0x82, n]) : Buffer.from([0x82, 126, n >> 8, n & 255]);
  return Buffer.concat([head, b]);
};
const wss = http.createServer((_, res) => res.writeHead(426).end());
wss.on('upgrade', (req, s) => {
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: binary\r\n\r\n`);
  s.setNoDelay(true);
  s.on('data', () => {});
  s.on('error', () => {});
  for (const b of gmcpLogin()) s.write(wsFrame(b));
  s.write(wsFrame(Buffer.concat([Buffer.from('Welcome to the bench.\r\n'), PROMPT])));
  connected = true;
});
await new Promise((r) => wss.listen(WSPORT, '127.0.0.1', r));

// ------------------------------------------------------------ in the page (function bodies)

const READY = `return !!document.querySelector('.wc-start .wc-sm-item.is-sel') && document.documentElement.dataset.wcBoot === 'ready'`;
const SWAP = `const Real = window.WebSocket; window.WebSocket = class extends Real { constructor(u, p) { super('ws://127.0.0.1:${WSPORT}/', p); } };
  if (!window.__dmN) { const n = (window.__dmN = { raf: 0, paint: 0 }); const r = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => r((t) => { n.raf++; cb(t); }); window.addEventListener('MozAfterPaint', () => { n.paint++; }); }
  return true;`;
const NOCAP = `const s = document.createElement('style'); s.textContent = '.wc-wdemo { display: none !important; }'; document.head.append(s); return true;`;
const IN_COCKPIT = `return !!document.querySelector('.wc-input-field') && !!document.querySelector('.wc-weather-layer')`;
/** What runs (1 s): the page's paints and animation frames a second, the running animations, the caption, the weather's shown pair. */
const VERIFY = `return (async () => {
  const n = window.__dmN; const a = { ...n }; const t0 = performance.now();
  await new Promise((r) => setTimeout(r, 1000));
  const s = (performance.now() - t0) / 1000;
  const anims = document.getAnimations();
  const what = (x) => { const e = x.effect && x.effect.target; const nm = x.animationName || x.transitionProperty || x.id || 'wa'; return nm + '@' + (e ? (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || e.tagName) : '-').toString().split(' ')[0] + ':' + x.playState; };
  const cap = document.querySelector('.wc-wdemo');
  const vis = (sel) => { const e = document.querySelector(sel); return e ? !e.hidden && getComputedStyle(e).display !== 'none' : null; };
  const q = window.__wcQuiet;
  return { raf: Math.round((n.raf - a.raf) / s), paints: Math.round((n.paint - a.paint) / s),
    running: anims.filter((x) => x.playState === 'running').map(what), paused: anims.filter((x) => x.playState === 'paused').map(what).slice(0, 12),
    caption: cap ? { shown: cap.hasAttribute('data-shown'), count: cap.querySelector('.wc-wdemo-count')?.textContent, step: cap.querySelector('.wc-wdemo-step')?.textContent, left: cap.querySelector('.wc-wdemo-left')?.textContent, display: getComputedStyle(cap).display } : null,
    weather: { page: vis('.wc-weather-layer.wc-weather-back'), ph: vis('.wc-weather-ph-back') },
    quiet: q ? { clock: document.documentElement.dataset.wcQuietClock || null, stepped: q.stepped(), steps: q.steps(), adopts: q.adopts() } : null,
    balloonClock: document.documentElement.dataset.wcBalloonClock || null,
    size: innerWidth + 'x' + innerHeight + '@' + devicePixelRatio, ua: navigator.userAgent };
})();`;

// ------------------------------------------------------------ the browsers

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

const keyActs = (keys) => ({ actions: [{ type: 'key', id: 'k', actions: [...keys].flatMap((c) => [{ type: 'keyDown', value: c }, { type: 'keyUp', value: c }]) }] });
async function launch(mark) {
  const env = { ...process.env, [mark.split('=')[0]]: mark.split('=')[1] };
  if (KIND.startsWith('sys')) {
    if (sh('ss', ['-ltnH', `sport = :${MPORT}`])) throw new Error(`port ${MPORT} is taken (a Firefox left over?)`);
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-dm-'));
    const all = { 'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'startup.homepage_welcome_url': '', 'datareporting.policy.dataSubmissionEnabled': false, 'toolkit.telemetry.reporting.policy.firstRun': false, 'browser.startup.homepage_override.mstone': 'ignore', 'app.update.enabled': false, 'marionette.port': MPORT, 'dom.send_after_paint_to_content': true, ...(KIND === 'sys0' ? { 'layout.frame_rate': 0 } : {}) };
    fs.writeFileSync(path.join(prof, 'user.js'), Object.entries(all).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
    const child = spawn('/usr/bin/firefox', ['--no-remote', '--new-instance', '--profile', prof, '-marionette', 'about:blank'], { env: { ...env, MOZ_ENABLE_WAYLAND: '1' }, stdio: 'ignore' });
    const m = marionette(MPORT);
    await m.open();
    return {
      pid: child.pid,
      version: sh('/usr/bin/firefox', ['--version']),
      goto: (u) => m.call('WebDriver:Navigate', { url: u }),
      run: (s) => m.run(s),
      keys: (s) => m.call('WebDriver:PerformActions', keyActs(s)),
      shot: async () => Buffer.from((await m.call('WebDriver:TakeScreenshot', { full: false })).value, 'base64'),
      close: async () => {
        await m.close();
        const alive = () => sh('pgrep', ['-f', `profile ${prof}`]);
        for (let i = 0; i < 75 && alive(); i++) await sleep(200);
        if (alive()) { sh('pkill', ['-KILL', '-f', `profile ${prof}`]); await sleep(1000); }
        fs.rmSync(prof, { recursive: true, force: true });
      },
    };
  }
  if (KIND !== 'chromium') throw new Error(`browser ${KIND}`);
  const browser = await chromium.launch({ headless: false, env, executablePath: '/usr/bin/chromium', args: ['--ozone-platform=wayland', `--wc-bench-mark=${mark.split('=')[1]}`] });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  const run = (s) => page.evaluate(`(async () => { ${s} })()`);
  return { pid: browser.process?.()?.pid ?? null, version: `chromium ${browser.version()}`, goto: (u) => page.goto(u), run, keys: async (s) => { for (const c of s) await page.keyboard.press(c === '\uE007' ? 'Enter' : c); }, shot: () => page.screenshot(), close: () => browser.close() };
}

const mark = `WC_DM_RUN=${process.pid}-${Date.now()}`;
const b = await launch(mark);
try {
  await b.goto(URL0);
  for (let i = 0; i < 150 && !(await b.run(READY).catch(() => false)); i++) await sleep(200);
  await b.run(SWAP);
  if (kind === 'nocap') await b.run(NOCAP);
  await b.keys('\uE007'); // Enter MUME
  for (let i = 0; i < 150 && !(await b.run(IN_COCKPIT).catch(() => false)); i++) await sleep(200);
  if (!connected) throw new Error('the page never connected to the loopback');
  // Enter MUME's transition (6.3 s), the weather's first fade, the lazy panes
  await sleep(SETTLE * 1000);
  const m0 = machine();
  let secs = SECS, v0;
  if (kind === 'wx') v0 = await b.run(VERIFY);
  else {
    // the scene's own window: from the command to its end, less 1 s (the verify after it still sees the last step)
    await b.keys(`#weather demo${a1 === 'all' ? '' : ' ' + a1}\uE007`); // `#weather demo all` is a usage error: the whole demo is the bare command
    secs = SCENE_S[a1] - 1;
  }
  const e0 = energy(), c0 = cpuOf(mark, b.pid), t0 = performance.now();
  const tl = [];
  if (kind !== 'wx') {
    // the first second's verify inside the window (its 1 s counts in the window: it only reads)
    v0 = await b.run(VERIFY);
    if (!v0.caption) throw new Error(`no demo caption after the command (${STATE})`);
  }
  if (TIMELINE) {
    let e = e0, c = c0, tt = t0;
    while (performance.now() - t0 < secs * 1000 - 1100) {
      const v = await b.run(VERIFY);
      const e1 = energy(), c1 = cpuOf(mark, b.pid), t1 = performance.now();
      const line = `t+${((t1 - t0) / 1000).toFixed(1)} ${(((e1 - e + (e1 < e ? RANGE : 0)) / (t1 - tt)) * 1000).toFixed(1)} W cpu ${(((c1 - c) / (t1 - tt)) * 1e5).toFixed(0)} % paints ${v.paints}/s raf ${v.raf}/s running ${v.running.join(',')} cap ${v.caption?.count ?? '-'} ${v.caption?.step ?? ''} wx page=${v.weather.page} ph=${v.weather.ph}`;
      tl.push(line);
      console.log(line);
      e = e1; c = c1; tt = t1;
    }
  }
  const left = secs * 1000 - (performance.now() - t0);
  if (left > 0) await sleep(left);
  const e1 = energy(), c1 = cpuOf(mark, b.pid), t1 = performance.now();
  const v1 = await b.run(VERIFY);
  if (SHOT) fs.writeFileSync(SHOT, await b.shot());
  const s = (t1 - t0) / 1000;
  let de = e1 - e0;
  if (de < 0) de += RANGE;
  const r = { browser: KIND, state: STATE, url: URL0, version: b.version, machine: m0, secs: Number(s.toFixed(1)), cpu: Number((((c1 - c0) / s) * 100).toFixed(1)), watts: Number((de / s).toFixed(2)), verify: { start: v0, end: v1 }, at: new Date().toISOString() };
  console.log(`JSON ${JSON.stringify(r)}`);
  const cap = (v) => (v.caption ? `${v.caption.count} "${v.caption.step}" ${v.caption.left} ${v.caption.display}` : 'none');
  console.log(`${STATE.padEnd(16)} ${KIND.padEnd(8)} ${r.secs} s  CPU ${String(r.cpu).padStart(6)} %  package ${r.watts} W  paints ${v0.paints}/${v1.paints}/s raf ${v0.raf}/${v1.raf}/s  running(start) ${v0.running.join(',') || '-'}  caption(start) ${cap(v0)}  wx(start) page=${v0.weather.page} quiet ${JSON.stringify(v1.quiet)} balloons ${v1.balloonClock}  ${v1.size}  ${m0.bat} locked=${m0.locked} ${m0.profile}`);
} finally {
  await b.close();
  wss.close();
}
process.exit(0);
