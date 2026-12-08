// Stage 101 goal 1 round 4 (r30 F2, F8 c): the deck's cross-fade probe (xfade-101/) HEADED, in the system Firefox
// (Marionette) and the system Chromium (CDP), on workspace 8, with the canvas backend recorded per arm
// (Firefox: Troubleshoot.snapshot().graphics, i.e. about:support's Graphics section, and the gfx prefs; Chromium:
// SystemInfo.getInfo, chrome://gpu's feature status).
//
//   node notes/research/latency/cloud-xfade-101.mjs <outdir> <arm> [<arm> ...]
//   arm: ff-fresh | ff-fresh-acc1 | ff-fresh-acc0 | ff-fresh-rem0 | ff-own | ff-own-acc1 | ff-own-acc0 | cr | cr-nogpu
//   WC_OWN_PROFILE: the copy of the owner's profile (must be under s101/goal1/r4-profile); XF_PORT (5611).
// Under the MEASURING lock. The page is served here, on XF_PORT, from xfade-101/.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const [outDir, ...arms] = process.argv.slice(2);
const PORT = Number(process.env.XF_PORT ?? 5611);
if (PORT === 5173) throw new Error('5173 is the owner\'s');
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), 'xfade-101');
const WS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(outDir, { recursive: true });
const hypr = (...a) => execFileSync('hyprctl', a, { encoding: 'utf8' });
const clients = () => JSON.parse(hypr('clients', '-j'));

const server = http.createServer((req, res) => {
  const f = path.join(ROOT, path.normalize(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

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
  const run = async (body, timeout = 300000) =>
    (await call('WebDriver:ExecuteAsyncScript', { script: `const done = arguments[arguments.length - 1]; (async () => { ${body} })().then(done, (e) => done({ error: String(e) }));`, args: [], scriptTimeout: timeout })).value;
  return { open, call, run };
}

const GFX_PREFS = ['gfx.canvas.accelerated', 'gfx.canvas.accelerated.force-enabled', 'gfx.canvas.accelerated.min-size', 'gfx.canvas.remote', 'gfx.canvas.remote.allow-offscreen',
  'gfx.canvas.remote.allow-in-parent', 'gfx.webrender.software', 'gfx.webrender.all', 'gfx.canvas.max-size', 'layout.frame_rate', 'gfx.canvas.willreadfrequently.enabled'];

async function launch(arm, tmp) {
  const before = new Set(clients().map((c) => c.address));
  let child, api, backend;
  if (arm.startsWith('ff')) {
    const own = arm.startsWith('ff-own');
    const profile = own ? process.env.WC_OWN_PROFILE : path.join(tmp, 'ff');
    if (own && !/s101\/goal1\/r4-profile/.test(profile ?? '')) throw new Error('WC_OWN_PROFILE must be the copy under s101/goal1/r4-profile');
    if (!own) fs.mkdirSync(profile);
    // the copy's prefs.js as copied, before every arm (an arm's forced prefs would otherwise stay in prefs.js)
    if (own) {
      const pj = path.join(profile, 'prefs.js'), orig = pj + '.r4orig';
      if (!fs.existsSync(orig)) fs.copyFileSync(pj, orig);
      else fs.copyFileSync(orig, pj);
    }
    const prefs = [
      ['browser.shell.checkDefaultBrowser', false], ['browser.aboutwelcome.enabled', false], ['startup.homepage_welcome_url', ''],
      ['datareporting.policy.dataSubmissionEnabled', false], ['toolkit.telemetry.reporting.policy.firstRun', false],
      ['browser.startup.homepage_override.mstone', 'ignore'], ['app.update.enabled', false], ['marionette.port', 2838],
      ['browser.startup.page', 0], ['browser.sessionstore.resume_from_crash', false], ['extensions.update.enabled', false],
      ...(arm.endsWith('-acc1') ? [['gfx.canvas.accelerated', true], ['gfx.canvas.accelerated.force-enabled', true]] : []),
      ...(arm.endsWith('-acc0') ? [['gfx.canvas.accelerated', false]] : []),
      ...(arm.endsWith('-rem0') ? [['gfx.canvas.remote', false]] : []),
    ];
    fs.writeFileSync(path.join(profile, 'user.js'), prefs.map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
    child = spawn('firefox', ['--no-remote', '--new-instance', '--profile', profile, '-marionette', '--remote-allow-system-access', 'about:blank'],
      { env: { ...process.env, MOZ_ENABLE_WAYLAND: '1', MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' }, stdio: 'ignore' });
    const m = marionette(2838);
    await m.open();
    api = { goto: (u) => m.call('WebDriver:Navigate', { url: u }), run: (b) => m.run(b), close: async () => { try { await m.call('Marionette:Quit'); } catch {} } };
    backend = async () => {
      await m.call('Marionette:SetContext', { value: 'chrome' });
      try {
        return await m.run(`
          const { Troubleshoot } = ChromeUtils.importESModule('resource://gre/modules/Troubleshoot.sys.mjs');
          const snap = await Troubleshoot.snapshot();
          const prefs = {};
          for (const p of ${JSON.stringify(GFX_PREFS)}) {
            const t = Services.prefs.getPrefType(p);
            prefs[p] = t === 0 ? '(none)' : t === 128 ? Services.prefs.getBoolPref(p) : t === 64 ? Services.prefs.getIntPref(p) : Services.prefs.getStringPref(p);
            if (Services.prefs.prefHasUserValue(p)) prefs[p] = [prefs[p], 'user'];
          }
          return { graphics: snap.graphics, prefs, version: Services.appinfo.version };`, 60000);
      } finally {
        await m.call('Marionette:SetContext', { value: 'content' });
      }
    };
  } else {
    const dir = path.join(tmp, 'cr');
    child = spawn('chromium', [`--user-data-dir=${dir}`, '--remote-debugging-port=9338', '--no-first-run', '--no-default-browser-check', '--ozone-platform-hint=auto',
      ...(arm === 'cr-nogpu' ? ['--disable-gpu'] : []), 'about:blank'], { stdio: 'ignore' });
    let b;
    for (let i = 0; i < 100 && !b; i++) {
      try { b = await chromium.connectOverCDP(`http://127.0.0.1:9338`); } catch { await sleep(200); }
    }
    const page = b.contexts()[0].pages()[0] ?? (await b.contexts()[0].newPage());
    api = { goto: (u) => page.goto(u), run: (body) => page.evaluate(`(async () => { ${body} })()`), close: async () => { try { await b.close(); } catch {} } };
    backend = async () => {
      const s = await b.newBrowserCDPSession();
      const info = await s.send('SystemInfo.getInfo');
      return { featureStatus: info.gpu.featureStatus, devices: info.gpu.devices, driverBugWorkarounds: info.gpu.driverBugWorkarounds?.length, version: b.version() };
    };
  }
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
  return { child, api, backend };
}

const wsBefore = JSON.parse(hypr('activeworkspace', '-j')).id;
try {
  for (const arm of arms) {
    const tmp = fs.mkdtempSync(path.join(os.homedir(), '.cache/webcockpit-latency/s101/goal1/prof-'));
    const { child, api, backend } = await launch(arm, tmp);
    try {
      await api.goto(`http://127.0.0.1:${PORT}/index.html`);
      let res = null;
      for (let i = 0; i < 1500 && !res; i++) {
        await sleep(200);
        res = await api.run('return window.__xf;');
      }
      // the backend after the probe ran (Firefox may move a canvas off the GPU only once it is used)
      let be = null;
      try { be = await backend(); } catch (e) { be = { error: String(e) }; }
      const bat = fs.readFileSync(fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT')).map((d) => `/sys/class/power_supply/${d}/status`)[0], 'utf8').trim();
      fs.writeFileSync(path.join(outDir, `${arm}.json`), JSON.stringify({ arm, bat, at: new Date().toISOString(), backend: be, res }));
      console.log(arm, 'done', !!res, 'worker', res?.worker?.ok, 'page', res?.page?.ok, be?.error ?? '');
    } finally {
      await api.close();
      await sleep(1500);
      try { child.kill('SIGTERM'); } catch {}
      await sleep(500);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
} finally {
  server.close();
  hypr('dispatch', `hl.dsp.focus({ workspace = ${wsBefore} })`);
}
