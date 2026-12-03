// Server text -> the window's frame handed to the compositor, for tt++ in kitty and
// for WebCockpit in the real Firefox, on a Wayland desktop. No MUME, no camera.
//
//   node commit-bench.mjs <kitty|tmux|firefox|chromium> [sends=200] [split=0] [warm=20]
//
// A loopback server plays MUME: telnet on TCP for tt++, the same bytes over a
// WebSocket for WebCockpit (a production build served by `vite preview`, URL in
// WC_URL). It sends one `look` reply at random intervals and notes when. The
// client runs with WAYLAND_DEBUG=1, which logs every protocol message with a
// microsecond wall clock: per send we take the first wl_surface.commit with a new buffer after it
// (the frame with the text is handed over) and the first frame callback `done`
// after that commit (the compositor has begun the output frame that shows it).
// After the commit both clients share the same path to the screen.
//
// split=N sends the reply in two halves N ms apart (a reply in two TCP segments).
// firefox: Marionette (port 2828) swaps the page's WebSocket for the loopback one
// before Enter MUME; the server logs in with GMCP like bench/feeds.ts loginLog.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const [mode = 'kitty', nArg = '200', splitArg = '0', warmArg = '20'] = process.argv.slice(2);
const N = Number(nArg);
const SPLIT = Number(splitArg);
const WARM = Number(warmArg);
const TCP_PORT = 4701;
const WS_PORT = 4702;
const WC_URL = process.env.WC_URL ?? 'http://localhost:5412/';
const here = path.dirname(new URL(import.meta.url).pathname);
const fixtures = path.resolve(here, '../../../tests/fixtures');
const tmp = fs.mkdtempSync(path.join(process.env.WC_TMP ?? os.tmpdir(), 'commit-bench-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Wall clock in ms since UTC midnight, the clock WAYLAND_DEBUG prints.
const midnight = Math.floor(Date.now() / 86_400_000) * 86_400_000;
const t0 = Date.now() - performance.now();
const clock = () => t0 + performance.now() - midnight;

const IAC = 255;
const GA = Buffer.from([IAC, 249]);
const PROMPT = Buffer.concat([Buffer.from('\r\n!# Mana:Burning> '), GA]);
const lookReply = (k) =>
  [
    `Imladris Private Guest Rooms ${k}`,
    'A large bulletin board, entitled "Board of the Free Peoples", is mounted here.',
    'Erienal, the host to guests of Imladris is standing here.',
    'An elven guard is standing here at his post.',
    'A sturdy pack horse is standing here.',
    'A sturdy pack horse is standing here.',
    'A sturdy pack horse is standing here.',
    'A mountain mule (MIN) is standing here.',
    'Exits: north.',
  ].join('\r\n');

function gmcpLogin() {
  const demo = fs.readFileSync(path.join(fixtures, 'gmcp-demo.log'), 'utf8').split('\n');
  const out = [Buffer.from([IAC, 251, 201])]; // WILL GMCP
  for (const w of ['Comm.Channel.List', 'Char.Name', 'Char.StatusVars', 'Char.Vitals', 'Group.Set']) {
    const l = demo.find((x) => x.includes(` GMCP ${w} `));
    if (l) out.push(Buffer.concat([Buffer.from([IAC, 250, 201]), Buffer.from(l.slice(l.indexOf(' GMCP ') + 6)), Buffer.from([IAC, 240])]));
  }
  return out;
}

// ---------------------------------------------------------------- the server

let write = null; // (Buffer) => void, once a client is connected
let connected;
const whenConnected = new Promise((r) => (connected = r));

const tcp = net.createServer((s) => {
  s.setNoDelay(true);
  s.on('data', () => {});
  s.on('error', () => {});
  s.write(Buffer.concat([Buffer.from('Welcome to the bench.\r\n'), PROMPT]));
  write = (b) => s.write(b);
  connected();
});
tcp.listen(TCP_PORT, '127.0.0.1');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const wsFrame = (b) => {
  const n = b.length;
  const head = n < 126 ? Buffer.from([0x82, n]) : Buffer.from([0x82, 126, n >> 8, n & 255]);
  return Buffer.concat([head, b]);
};
const ws = http.createServer((_, res) => res.writeHead(426).end());
ws.on('upgrade', (req, s) => {
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: binary\r\n\r\n`);
  s.setNoDelay(true);
  s.on('data', () => {});
  s.on('error', () => {});
  write = (b) => s.write(wsFrame(b));
  for (const b of gmcpLogin()) write(b);
  write(Buffer.concat([Buffer.from('Welcome to the bench.\r\n'), PROMPT]));
  connected();
});
ws.listen(WS_PORT, '127.0.0.1');

// --------------------------------------------------------------- the clients

const logPath = path.join(tmp, 'wayland.log');
const logFd = fs.openSync(logPath, 'w');
const env = { ...process.env, WAYLAND_DEBUG: '1' };
let child;

function marionette() {
  let buf = Buffer.alloc(0);
  let id = 0;
  const waits = new Map();
  let sock;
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
    for (let i = 0; i < 100; i++) {
      try {
        await new Promise((res, rej) => {
          sock = net.connect(2828, '127.0.0.1', res);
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
  const run = async (script, args = []) => (await call('WebDriver:ExecuteScript', { script, args })).value;
  return { open, call, run };
}

async function startClient() {
  if (mode === 'kitty' || mode === 'tmux') {
    const tin = path.join(tmp, 'bench.tin');
    fs.writeFileSync(tin, `#ses bench 127.0.0.1 ${TCP_PORT}\n`);
    const inner = mode === 'tmux' ? ['tmux', '-L', 'wcbench', 'new-session', `tt++ ${tin}`] : ['tt++', tin];
    child = spawn('kitty', ['--title', 'wc-commit-bench', '-o', 'confirm_os_window_close=0', ...inner], { env, stdio: ['ignore', 'ignore', logFd] });
    return;
  }
  const profile = path.join(tmp, 'profile');
  let m; // { run(script, args), enter() }
  if (mode === 'chromium') {
    // A Chromium binary in CHROMIUM, driven over the DevTools protocol. NOT WORKING YET (2026-12-03):
    // the start page is up but Enter MUME never opens the socket; no Chromium number exists.
    child = spawn(process.env.CHROMIUM, ['--ozone-platform=wayland', `--user-data-dir=${profile}`, '--remote-debugging-port=9333', '--no-first-run', '--no-default-browser-check', WC_URL], { env, stdio: ['ignore', 'ignore', logFd] });
    let target;
    for (let i = 0; i < 100 && !target; i++) {
      await sleep(200);
      target = await fetch('http://127.0.0.1:9333/json').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.startsWith(WC_URL))).catch(() => undefined);
    }
    const cdp = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (cdp.onopen = r));
    let id = 0;
    const waits = new Map();
    cdp.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      waits.get(msg.id)?.(msg);
      waits.delete(msg.id);
    };
    const call = (method, params = {}) => new Promise((res) => (waits.set(++id, res), cdp.send(JSON.stringify({ id, method, params }))));
    m = {
      run: async (script, args = []) => (await call('Runtime.evaluate', { expression: `(function () { ${script} }).apply(null, ${JSON.stringify(args)})`, returnByValue: true })).result?.result?.value,
      enter: async () => {
        await call('Page.bringToFront');
        await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
        await call('Input.dispatchKeyEvent', { type: 'char', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
      },
    };
  } else {
    fs.mkdirSync(profile);
    fs.writeFileSync(
      path.join(profile, 'user.js'),
      [
        ['browser.shell.checkDefaultBrowser', false],
        ['browser.aboutwelcome.enabled', false],
        ['startup.homepage_welcome_url', ''],
        ['startup.homepage_welcome_url.additional', ''],
        ['datareporting.policy.dataSubmissionEnabled', false],
        ['toolkit.telemetry.reporting.policy.firstRun', false],
        ['browser.startup.homepage_override.mstone', 'ignore'],
        ['app.update.enabled', false],
        ['browser.tabs.warnOnClose', false],
        ['privacy.reduceTimerPrecision', false], // the page's own clock at 20 µs for the two marks below
      ]
        .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`)
        .join('\n'),
    );
    child = spawn('firefox', ['--no-remote', '--new-instance', '--profile', profile, '-marionette', '-remote-allow-system-access', 'about:blank'], {
      env: { ...env, MOZ_ENABLE_WAYLAND: '1' },
      stdio: ['ignore', 'ignore', logFd],
    });
    const mm = marionette();
    await mm.open();
    await mm.call('WebDriver:Navigate', { url: WC_URL });
    m = { run: mm.run, enter: () => mm.call('WebDriver:PerformActions', { actions: [{ type: 'key', id: 'k', actions: [{ type: 'keyDown', value: '\uE007' }, { type: 'keyUp', value: '\uE007' }] }] }) };
  }
  const ready = `return !!document.querySelector('.wc-start .wc-sm-item.is-sel')`;
  for (let i = 0; i < 100 && !(await m.run(ready)); i++) await sleep(200);
  await m.run(
    `const Real = window.WebSocket;
     const now = () => performance.timeOrigin + performance.now();
     const lat = (window.__lat = { msg: [], dom: [] });
     window.WebSocket = class extends Real {
       constructor(url, p) { super('ws://127.0.0.1:${WS_PORT}/', p); this.addEventListener('message', () => lat.msg.push(now())); }
     };
     // The first DOM change after a message is the output pane's flush (in its animation frame).
     new MutationObserver(() => { if (lat.dom.length < lat.msg.length) { while (lat.dom.length < lat.msg.length - 1) lat.dom.push(NaN); lat.dom.push(now()); } })
       .observe(document.documentElement, { childList: true, subtree: true, characterData: true });`,
  );
  startClient.marks = async () => m.run('return { ...window.__lat, all: window.__all ?? null }');
  // WC_CSS: extra CSS for the page (bisecting what makes Firefox repaint). WC_SETUP: a script before Enter MUME.
  if (process.env.WC_CSS) await m.run(`const s = document.createElement('style'); s.textContent = arguments[0]; document.head.append(s);`, [process.env.WC_CSS]);
  if (process.env.WC_SETUP) await m.run(process.env.WC_SETUP);
  // WC_EVAL: a script run after the sends; its result is printed.
  startClient.evalEnd = async () => (process.env.WC_EVAL ? m.run(process.env.WC_EVAL) : undefined);
  await m.enter();
  startClient.info = async () =>
    m.run(`return { ua: navigator.userAgent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight, state: document.querySelector('.wc-app') ? 'cockpit' : 'start', blink: document.documentElement.dataset.cursorBlink ?? null }`);
}

// ------------------------------------------------------------------- the run

await startClient();
const timeout = setTimeout(() => {
  console.error('no client connected within 60 s');
  finish(1);
}, 60_000);
await whenConnected;
clearTimeout(timeout);
await sleep(WARM * 1000);
const info = startClient.info ? await startClient.info().catch((e) => ({ error: String(e) })) : null;

const sends = [];
for (let k = 1; k <= N; k++) {
  const body = Buffer.concat([Buffer.from(`l\r\n${lookReply(k)}\r\n`), PROMPT]);
  if (SPLIT > 0) {
    const cut = body.length >> 1;
    sends.push(clock());
    write(body.subarray(0, cut));
    await sleep(SPLIT);
    write(body.subarray(cut));
  } else {
    sends.push(clock());
    write(body);
  }
  await sleep(300 + Math.random() * 300);
}
await sleep(500);
const end = clock();
const evalEnd = startClient.evalEnd ? await startClient.evalEnd().catch((e) => String(e)) : undefined;
const marks = startClient.marks ? await startClient.marks().catch(() => null) : null;
finish(0);

function finish(code) {
  try {
    if (mode === 'tmux') spawn('tmux', ['-L', 'wcbench', 'kill-server']);
    child?.kill('SIGTERM');
  } catch {}
  fs.closeSync(logFd);
  if (code === 0) report();
  tcp.close();
  ws.close();
  setTimeout(() => process.exit(code), 300);
}

// ---------------------------------------------------------------- the report

function report() {
  const commits = []; // [time, surface]
  const dones = []; // frame callback done times
  const frameCbs = new Set();
  const attached = new Set();
  const damage = new Map(); // damage rectangle -> commits in the run
  const re = /^\[\s*(\d+):(\d+):(\d+)\.(\d+)\]\s+(?:\{[^}]*\}\s+)?(->)?\s*(\w+)#(\d+)\.(\w+)\((.*)\)/;
  for (const line of fs.readFileSync(logPath, 'latin1').split('\n')) {
    const m = re.exec(line);
    if (!m) continue;
    const t = ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + Number(`0.${m[4]}`) * 1000;
    // Only a commit with a new buffer is a picture: Firefox also commits bare frame requests (its vsync source).
    if (m[5] && m[6] === 'wl_surface' && m[8] === 'attach') attached.add(m[7]);
    else if (m[5] && m[6] === 'wl_surface' && m[8] === 'damage_buffer') {
      if (t >= sends[0] && t <= end) damage.set(m[9], (damage.get(m[9]) ?? 0) + 1);
    }
    else if (m[5] && m[6] === 'wl_surface' && m[8] === 'commit') {
      if (attached.delete(m[7])) commits.push([t, m[7]]);
    } else if (m[5] && m[6] === 'wl_surface' && m[8] === 'frame') {
      const id = /wl_callback#(\d+)/.exec(m[9]);
      if (id) frameCbs.add(id[1]);
    } else if (!m[5] && m[6] === 'wl_callback' && m[8] === 'done' && frameCbs.delete(m[7])) dones.push(t);
  }
  const bySurface = new Map();
  for (const [t, s] of commits) if (t >= sends[0] && t <= end) bySurface.set(s, (bySurface.get(s) ?? 0) + 1);
  const main = [...bySurface.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const ct = commits.filter((c) => c[1] === main).map((c) => c[0]);
  const first = [], shown = [], count = [], toMsg = [], toDom = [], domToCommit = [];
  // The page's marks (firefox): message handled and the flush's DOM change, on the same clock.
  const pick = (a, t, until) => a?.map((x) => x - midnight).find((x) => x >= t && x < until);
  let ci = 0, di = 0, none = 0;
  for (let i = 0; i < sends.length; i++) {
    const t = sends[i];
    const until = sends[i + 1] ?? end;
    let from = t;
    if (marks) {
      const msg = pick(marks.msg, t, until);
      const dom = pick(marks.dom, t, until);
      if (msg !== undefined) toMsg.push(msg - t);
      if (dom !== undefined) {
        toDom.push(dom - t);
        from = dom; // the picture with the text comes after the DOM change
      }
    }
    while (ci < ct.length && ct[ci] < from) ci++;
    if (ci >= ct.length || ct[ci] >= until) {
      none++;
      continue;
    }
    first.push(ct[ci] - t);
    if (from !== t) domToCommit.push(ct[ci] - from);
    let n = 0;
    for (let j = ci; j < ct.length && ct[j] < until; j++) n++;
    count.push(n);
    while (di < dones.length && dones[di] < ct[ci]) di++;
    if (di < dones.length && dones[di] < until) shown.push(dones[di] - t);
  }
  const q = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN);
  const row = (name, a) =>
    console.log(`  ${name.padEnd(26)} n ${String(a.length).padStart(4)}  min ${q(a, 0).toFixed(1).padStart(5)}  p10 ${q(a, 0.1).toFixed(1).padStart(5)}  median ${q(a, 0.5).toFixed(1).padStart(5)}  p90 ${q(a, 0.9).toFixed(1).padStart(5)}  max ${q(a, 0.999).toFixed(1).padStart(6)} ms`);
  const hist = {};
  for (const n of count) hist[n] = (hist[n] ?? 0) + 1;
  const power = fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT')).map((d) => fs.readFileSync(`/sys/class/power_supply/${d}/status`, 'utf8').trim()).join(',');
  console.log(`${mode} sends ${N} split ${SPLIT} ms  battery ${power}  ${info ? JSON.stringify(info) : ''}`);
  console.log(`  surfaces (commits in the run): ${[...bySurface.entries()].map(([s, n]) => `#${s}:${n}`).join(' ')}  sends with no commit: ${none}`);
  if (marks) {
    row('send -> message handled', toMsg);
    row('send -> DOM changed', toDom);
    row('DOM changed -> commit', domToCommit);
  }
  row('send -> commit', first);
  row('send -> frame shown', shown);
  console.log(`  commits per send: ${Object.entries(hist).map(([k, v]) => `${k}×${v}`).join(' ')}   log: ${logPath}`);
  console.log(`  damage: ${[...damage.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([d, n]) => `[${d}]×${n}`).join('  ')}`);
  if (evalEnd !== undefined) console.log(typeof evalEnd === 'string' ? evalEnd : JSON.stringify(evalEnd, null, 1));
  if (process.env.WC_DUMP) fs.writeFileSync(process.env.WC_DUMP, JSON.stringify({ sends, commits: ct, dones, marks, midnight }));
}
