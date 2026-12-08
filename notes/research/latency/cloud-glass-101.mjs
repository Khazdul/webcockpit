// Stage 101, goal 1: the cloud flicker on the glass. The owner's browsers (system Firefox with a fresh profile through
// Marionette, both modes; system Chromium through CDP), each alone on workspace 8, the cockpit offline (`?replay`)
// with the weather on and a cloudy sky; ONE glass-cap process (`serve --sky`, one fixed box over the clouds, logical
// px) records every frame the compositor renders of that box (raw RGB, `rec <s> <out> <box> <frames>`), while the
// page tap (as cloud-tap-101.mjs) records the page's own frames. Analysis: cloud-glass-luma-101.mjs.
//
//   WC_URL=http://localhost:5601/ node notes/research/latency/cloud-glass-101.mjs <outdir> <run> [<run> ...]
//   run: <browser>:<state>  browser firefox | firefox-fr0 | chromium; state day | night (WC_SKY, default '~')
//   GLASS (default ~/.cache/webcockpit-latency/s101/goal1/glass/glass-cap, glass/build.sh with that OUT), GLASS_BOX (default 1000,250,400,120),
//   CAP_SECS (10), WC_SETTLE (12000 ms).
// Run it under the MEASURING lock, Hyprland's idle checked before and after (hypr-idle.sh), the cure after.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const [outDir, ...runs] = process.argv.slice(2);
const URL0 = process.env.WC_URL ?? 'http://localhost:5601/';
if (/:5173\b/.test(URL0)) throw new Error('5173 is the owner\'s');
const GLASS = process.env.GLASS ?? path.join(os.homedir(), '.cache/webcockpit-latency/s101/goal1/glass/glass-cap');
const BOX = process.env.GLASS_BOX ?? '1000,250,400,120';
const CAP = Number(process.env.CAP_SECS ?? 10);
const SETTLE = Number(process.env.WC_SETTLE ?? 12000);
const SKY = process.env.WC_SKY ?? '~';
const WS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(outDir, { recursive: true });
const hypr = (...a) => execFileSync('hyprctl', a, { encoding: 'utf8' });
const clients = () => JSON.parse(hypr('clients', '-j'));

// The page tap: the page's back canvas after every bitmap drawn into it (the page path), and the worker's frames
// (trial hook, 'wc-tap' BroadcastChannel; mode 'meta': the facts only, no read-back in the worker).
const TAP = `
  const regions = [[0.45,0.04,0.95,0.30],[0.45,0.40,0.95,0.46]];
  const rec = (window.__tapRec = []);
  const ch = new BroadcastChannel('wc-tap');
  ch.onmessage = (e) => rec.push(e.data);
  window.__tapForce = (f) => { rec.push({ src: 'force', t: performance.now(), force: f }); ch.postMessage({ force: f }); };
  window.__tapStart = () => { rec.length = 0; window.__tapPage = true; ch.postMessage({ mode: 'meta', regions }); };
  const orig = CanvasRenderingContext2D.prototype.drawImage;
  const lum = (ctx, c) => regions.map(([a, b, cc, d]) => {
    const x0 = Math.floor(a * c.width), y0 = Math.floor(b * c.height), w = Math.max(1, Math.floor((cc - a) * c.width)), h = Math.max(1, Math.floor((d - b) * c.height));
    const px = ctx.getImageData(x0, y0, w, h).data; let L = 0, A = 0, n = 0;
    for (let i = 0; i < px.length; i += 12) { L += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; A += px[i + 3]; n++; }
    return [L / n, A / n];
  });
  CanvasRenderingContext2D.prototype.drawImage = function (img, ...rest) {
    const r = orig.call(this, img, ...rest);
    const c = this.canvas;
    if (window.__tapPage && img instanceof ImageBitmap && c.classList && c.classList.contains('wc-weather-back')) rec.push({ src: 'page', t: performance.now(), lum: lum(this, c) });
    return r;
  };`;
// WC_NOTAP=1 (round 4, r30 F1): no page tap at all (no drawImage wrapper, no read-back, nothing sent to the worker):
// the page's own path, left alone; the glass is the only measurement
const NOTAP = `window.__tapRec = []; window.__tapStart = () => { window.__tapRec.length = 0; }; window.__tapForce = () => {};`;
const SETUP = (clock) => `
  await window.__wc.weather();
  for (let i = 0; i < 100 && !document.querySelector('.wc-cockpit[data-weather]'); i++) await new Promise((r) => setTimeout(r, 100));
  // WC_SETW=1: the weather set as the game does (not pinned), so later changes come with their transitions
  const st = ${JSON.stringify(
    clock === 'day' ? { clock, light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: SKY, fog: '' } : { clock, light: '*', moonUp: false, moonU: -1, weather: SKY, fog: '' },
  )};
  if (${!!process.env.WC_SETW}) { const { weather, ...rest } = st; window.__weather.jump(rest); window.__weather.set({ weather }); }
  else window.__weather.jump(st);
  if (${!!process.env.WC_DEMO}) window.__weather.demo();
  return true;`;
const COLLECT = `
  window.__tapPage = false;
  let st = {}; try { st = await window.__wc.app.weather.controller.engine.stats(); } catch (e) { st = { path: String(e) }; }
  const c = document.querySelector('.wc-cockpit > canvas.wc-weather-back').getBoundingClientRect();
  let settings = null; try { const g = window.__wc.settings.get(); settings = JSON.stringify(g).slice(0, 6000); } catch (e) { settings = String(e); }
  const panes = [...document.querySelectorAll('.wc-pane')].map((p) => { const r = p.getBoundingClientRect(); return [p.className.slice(0, 60), Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
  return { panes, settings, rec: window.__tapRec.slice(), path: st.path ?? null, ua: navigator.userAgent, dpr: devicePixelRatio, canvas: [c.left, c.top, c.width, c.height],
    screen: [window.mozInnerScreenX ?? null, window.mozInnerScreenY ?? null, screenX, screenY, outerWidth - innerWidth, outerHeight - innerHeight], hasFocus: document.hasFocus() };`;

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
  const call = (name, params = {}) =>
    new Promise((res, rej) => {
      const body = JSON.stringify([0, ++id, name, params]);
      waits.set(id, { res, rej });
      sock.write(`${Buffer.byteLength(body)}:${body}`);
    });
  const open = async () => {
    for (let i = 0; i < 150; i++) {
      try {
        await new Promise((res, rej) => {
          sock = net.connect(port, '127.0.0.1', res);
          sock.once('error', rej);
        });
        break;
      } catch {
        await sleep(200);
      }
    }
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      pump();
    });
    await call('WebDriver:NewSession', { capabilities: {} });
  };
  // an async body: arguments[last] is the callback
  const run = async (body) =>
    (await call('WebDriver:ExecuteAsyncScript', { script: `const done = arguments[arguments.length - 1]; (async () => { ${body} })().then(done, (e) => done({ error: String(e) }));`, args: [], scriptTimeout: 60000 })).value;
  return { open, call, run };
}

async function launch(kind, tmp) {
  const before = new Set(clients().map((c) => c.address));
  let child, api;
  if (kind.startsWith('firefox')) {
    // own / own-default: a copy of the owner's profile (WC_OWN_PROFILE; his prefs.js has layout.frame_rate 0,
    // own-default puts the default back in user.js); else a fresh profile
    const own = kind.startsWith('firefox-own');
    const profile = own ? process.env.WC_OWN_PROFILE : path.join(tmp, 'ff');
    if (own && !/s101\/goal1\/(profile-copy|r4-profile)/.test(profile ?? '')) throw new Error('WC_OWN_PROFILE must be the copy under s101/goal1/profile-copy');
    if (!own) fs.mkdirSync(profile);
    const prefs = [
      ['browser.shell.checkDefaultBrowser', false],
      ['browser.aboutwelcome.enabled', false],
      ['startup.homepage_welcome_url', ''],
      ['datareporting.policy.dataSubmissionEnabled', false],
      ['toolkit.telemetry.reporting.policy.firstRun', false],
      ['browser.startup.homepage_override.mstone', 'ignore'],
      ['app.update.enabled', false],
      ['marionette.port', 2838],
      ...(kind === 'firefox-fr0' ? [['layout.frame_rate', 0]] : []),
      ...(kind === 'firefox-own-default' ? [['layout.frame_rate', -1]] : []),
      // his own value, explicitly (an own-default run before would otherwise have left -1 in the copy's prefs.js)
      ...(kind === 'firefox-own' ? [['layout.frame_rate', 0]] : []),
      ...(own ? [['browser.startup.page', 0], ['browser.sessionstore.resume_from_crash', false], ['extensions.update.enabled', false]] : []),
    ];
    fs.writeFileSync(path.join(profile, 'user.js'), prefs.map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
    child = spawn('firefox', ['--no-remote', '--new-instance', '--profile', profile, '-marionette', 'about:blank'], { env: { ...process.env, MOZ_ENABLE_WAYLAND: '1' }, stdio: 'ignore' });
    const m = marionette(2838);
    await m.open();
    api = { goto: (u) => m.call('WebDriver:Navigate', { url: u }), run: (b) => m.run(b), close: async () => { try { await m.call('Marionette:Quit'); } catch {} } };
  } else {
    const dir = path.join(tmp, 'cr');
    child = spawn('chromium', [`--user-data-dir=${dir}`, '--remote-debugging-port=9338', '--no-first-run', '--no-default-browser-check', '--ozone-platform-hint=auto', 'about:blank'], { stdio: 'ignore' });
    let b;
    for (let i = 0; i < 100 && !b; i++) {
      try {
        b = await chromium.connectOverCDP('http://127.0.0.1:9338');
      } catch {
        await sleep(200);
      }
    }
    const page = b.contexts()[0].pages()[0] ?? (await b.contexts()[0].newPage());
    api = { goto: (u) => page.goto(u), run: (body) => page.evaluate(`(async () => { ${body} })()`), close: async () => { try { await b.close(); } catch {} } };
  }
  // its window to the bench workspace, focused
  let win;
  for (let i = 0; i < 100 && !win; i++) {
    win = clients().find((c) => !before.has(c.address) && c.pid > 0);
    if (!win) await sleep(200);
  }
  if (win) {
    hypr('dispatch', `hl.dsp.window.move({ workspace = ${WS}, window = "address:${win.address}", follow = false })`);
    hypr('dispatch', `hl.dsp.focus({ workspace = ${WS} })`);
    hypr('dispatch', `hl.dsp.focus({ window = "address:${win.address}" })`);
  }
  return { child, api, win };
}

// the recorder: one process, one box, for the whole block
const ctl = path.join(outDir, 'glass.ctl');
try { fs.unlinkSync(ctl); } catch {}
execFileSync('mkfifo', [ctl]);
const rec = spawn(GLASS, ['serve', '--box', BOX, '--sky', '--ctl', ctl, '--hypr-pid', execFileSync('pidof', ['Hyprland'], { encoding: 'utf8' }).trim(), '--parent', String(process.pid)], {
  stdio: ['ignore', 'ignore', fs.openSync(path.join(outDir, 'glass.log'), 'a')],
});
const ctlFd = fs.openSync(ctl, 'w');
const wsBefore = JSON.parse(hypr('activeworkspace', '-j')).id;
try {
  for (const r of runs) {
    const [kind, state] = r.split(':');
    const name = `${kind}-${state}`;
    const tmp = fs.mkdtempSync(path.join(os.homedir(), '.cache/webcockpit-latency/s101/goal1/prof-'));
    const { child, api, win } = await launch(kind, tmp);
    try {
      await api.goto(URL0 + '?' + (process.env.WC_QUERY ?? 'replay'));
      for (let i = 0; i < 100 && !(await api.run('return !!document.querySelector(".wc-cockpit")')); i++) await sleep(200);
      await api.run((process.env.WC_NOTAP ? NOTAP : TAP) + '\nreturn true;');
      await api.run(SETUP(state));
      await sleep(SETTLE);
      await api.run('window.__tapStart(); return true;');
      // WC_SEQ='<ms>|<js>;;<ms>|<js>...': scripts run in the page that many ms after the recording starts (weather changes)
      if (process.env.WC_SEQ) {
        const seq = process.env.WC_SEQ.split(';;').map((x) => { const i = x.indexOf('|'); return [Number(x.slice(0, i)), x.slice(i + 1)]; });
        await api.run(`const seq = ${JSON.stringify(seq)}; for (const [ms, js] of seq) setTimeout(() => { window.__tapRec.push({ src: 'seq', t: performance.now(), js }); new Function(js)(); }, ms); return true;`);
      }
      const gf = path.join(outDir, `${name}.glass.txt`);
      for (const f of [gf, gf + '.done']) try { fs.unlinkSync(f); } catch {}
      fs.writeSync(ctlFd, `rec ${CAP} ${gf} ${BOX} ${path.join(outDir, name)}.frames\n`);
      // WC_PHASES=page:3,ph:3,...: the path forced in turn during the recording (trial hook), CLOCK_MONOTONIC noted
      const forces = [];
      if (process.env.WC_PHASES) {
        await sleep(500);
        for (const ph of process.env.WC_PHASES.split(',')) {
          const [f, s] = ph.split(':');
          forces.push([f, Number(process.hrtime.bigint() / 1000n) / 1000]);
          await api.run(`window.__tapForce(${JSON.stringify(f === 'auto' ? '' : f)}); return true;`);
          await sleep(Number(s) * 1000);
        }
      }
      for (let i = 0; i < (CAP + 20) * 10 && !fs.existsSync(gf + '.done'); i++) await sleep(100);
      const res = await api.run(COLLECT);
      res.win = win ? { at: win.at, size: win.size, ws: win.workspace?.id } : null;
      res.box = BOX;
      res.forces = forces;
      res.kind = kind;
      res.state = state;
      res.bat = fs.readFileSync(fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT')).map((d) => `/sys/class/power_supply/${d}/status`)[0], 'utf8').trim();
      fs.writeFileSync(path.join(outDir, `${name}.tap.json`), JSON.stringify(res));
      console.log(name, 'path', JSON.stringify(res.path), 'focus', res.hasFocus, 'dpr', res.dpr, 'canvas', res.canvas, 'screen', res.screen, 'win', JSON.stringify(res.win), 'page frames', res.rec.filter((x) => x.src === 'page').length);
    } finally {
      await api.close();
      await sleep(1500);
      try { child.kill('SIGTERM'); } catch {}
      await sleep(500);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
} finally {
  fs.writeSync(ctlFd, 'quit\n');
  fs.closeSync(ctlFd);
  await sleep(500);
  hypr('dispatch', `hl.dsp.focus({ workspace = ${wsBefore} })`);
}
