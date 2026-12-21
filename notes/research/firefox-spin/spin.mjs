// Does Firefox paint without end under `layout.frame_rate` 0 (2026-12-21)? The system's Firefox in a real window with a
// fresh profile, driven over Marionette, its CPU logged once a second per process and per thread.
//
//   node run.mjs <scenario> [--fr 0|-1|none] [--label text]
//
// The scenarios are in scenarios.mjs. One JSON line a second goes to <OUT>/<time>-<scenario>-<label>.jsonl, one summary
// line per phase to <OUT>/summary.jsonl and to the console. CPU is the main figure (100 % = one core).
// Rules kept here: one run at a time (a lock file), never the owner's Firefox or profile (a profile in a temporary
// directory; only processes whose command line holds that directory, and their children, are stopped), a phase of 15-20 s,
// the run given up at 95 C, a start only below 60 C, Firefox closed whatever happens. No brightness, power profile or
// other setting is touched. An idle inhibitor of our own is held only while a run lasts (a locked screen halves frame rates).
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const fixtures = path.resolve(here, '../../../tests/fixtures');
export const BASE = path.join(os.homedir(), '.cache/webcockpit-latency/fxspin');
export const OUT = process.env.FX_OUT ?? path.join(BASE, 'runs');
const DIST = process.env.FX_DIST ?? path.join(BASE, 'dist');
const TMP = process.env.FX_TMP ?? os.tmpdir();
export const WEB = 5421, WS = 4721, MPORT = 2851;
const MAX_C = 95;
export const START_C = 53;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
export const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

// ------------------------------------------------------------- the machine
const coretemp = fs.readdirSync('/sys/class/hwmon').map((d) => `/sys/class/hwmon/${d}`).find((d) => read(`${d}/name`).trim() === 'coretemp');
const pkgLabel = fs.readdirSync(coretemp).find((f) => /_label$/.test(f) && read(`${coretemp}/${f}`).startsWith('Package'));
export const temp = () => Number(read(`${coretemp}/${pkgLabel.replace('_label', '_input')}`)) / 1000;
const energy = () => Number(read('/sys/class/powercap/intel-rapl:0/energy_uj')) / 1e6;
const RANGE = Number(read('/sys/class/powercap/intel-rapl:0/max_energy_range_uj')) / 1e6;
export function machine() {
  const ses = sh('loginctl', ['list-sessions', '--no-legend']).split('\n').find((l) => l.includes(os.userInfo().username))?.trim().split(/\s+/)[0];
  const ps = fs.readdirSync('/sys/class/power_supply');
  return {
    mains: ps.filter((d) => read(`/sys/class/power_supply/${d}/type`).trim() === 'Mains').map((d) => read(`/sys/class/power_supply/${d}/online`).trim()).join(','),
    bat: ps.filter((d) => d.startsWith('BAT')).map((d) => read(`/sys/class/power_supply/${d}/status`).trim() + ' ' + read(`/sys/class/power_supply/${d}/capacity`).trim() + ' %').join(','),
    profile: sh('powerprofilesctl', ['get']),
    locked: ses ? sh('loginctl', ['show-session', ses, '-p', 'LockedHint', '--value']) : '?',
    dpms: sh('hyprctl', ['monitors']).match(/dpmsStatus: (\d)/)?.[1],
    ws: sh('hyprctl', ['activeworkspace', '-j']).match(/"id": (-?\d+)/)?.[1],
    load: read('/proc/loadavg').split(' ')[0],
  };
}

// ------------------------------------------------------------- /proc
const statOf = (f) => { const s = read(f); if (!s) return null; const r = s.slice(s.lastIndexOf(')') + 2).split(' '); return { name: s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')), ppid: Number(r[1]), cpu: Number(r[11]) + Number(r[12]) }; }; // cpu in ticks of 10 ms
const typeOf = (c, name) => c.findLast((x) => /^(tab|gpu|rdd|socket|utility|forkserver)$/.test(x)) ?? (/^(Isolated|Web Content|Privileged|WebExtensions|Preallocated|file:)/.test(name) ? 'tab' : name); // the fork server's children keep its command line
function firefoxTree(prof) {
  const all = new Map();
  for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) { const s = statOf(`/proc/${d}/stat`); if (s) all.set(Number(d), s); }
  const roots = [...all.keys()].filter((p) => read(`/proc/${p}/cmdline`).includes(prof) && !read(`/proc/${p}/cmdline`).includes('contentproc') && p !== process.pid);
  const out = [];
  for (const [p, s] of all) {
    let a = p, i = 0;
    while (a > 1 && !roots.includes(a) && i++ < 40) a = all.get(a)?.ppid ?? 0;
    if (roots.includes(a)) { const c = read(`/proc/${p}/cmdline`).split('\0').filter(Boolean); out.push({ pid: p, type: roots.includes(p) ? 'main' : typeOf(c, s.name), cpu: s.cpu }); }
  }
  return out;
}
const threads = (pid) => { const o = {}; try { for (const t of fs.readdirSync(`/proc/${pid}/task`)) { const s = statOf(`/proc/${pid}/task/${t}/stat`); if (s) o[t] = { n: Number(t) === pid ? 'MainThread' : s.name.replace(/#\d+$/, ''), cpu: s.cpu }; } } catch {} return o; };

// ------------------------------------------------------------- the pretend game and the web server
const IAC = 255, PROMPT = Buffer.concat([Buffer.from('\r\n!# Mana:Burning> '), Buffer.from([IAC, 249])]);
const gm = (t) => Buffer.concat([Buffer.from([IAC, 250, 201]), Buffer.from(t), Buffer.from([IAC, 240])]);
export const fixtureGmcp = (file, pkg, n = 0) => read(path.join(fixtures, file)).split('\n').filter((l) => l.includes(`GMCP ${pkg} `)).map((l) => l.slice(l.indexOf('GMCP ') + 5))[n];
export function startServers() {
  const socks = new Set();
  const frame = (b) => { const n = b.length; return Buffer.concat([n < 126 ? Buffer.from([0x82, n]) : Buffer.from([0x82, 126, n >> 8, n & 255]), b]); };
  const send = (b) => { for (const s of socks) s.write(frame(b)); };
  const ws = http.createServer((_, r) => r.writeHead(426).end());
  ws.on('upgrade', (q, s) => {
    const a = createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${a}\r\nSec-WebSocket-Protocol: binary\r\n\r\n`);
    socks.add(s); s.on('close', () => socks.delete(s)); s.on('error', () => socks.delete(s)); s.on('data', () => {});
    send(Buffer.from([IAC, 251, 201]));
    for (const p of ['Comm.Channel.List', 'Char.Name', 'Char.StatusVars', 'Char.Vitals', 'Group.Set']) send(gm(fixtureGmcp('gmcp-demo.log', p)));
    send(Buffer.concat([Buffer.from('Welcome to the bench.\r\n'), PROMPT]));
  });
  ws.listen(WS, '127.0.0.1');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
  // As the deployed site: no COOP/COEP. /t/<file> is a page of this directory's pages/.
  const web = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    const root = u.startsWith('/t/') ? path.join(here, 'pages') : DIST;
    let f = path.join(root, path.normalize(u.startsWith('/t/') ? u.slice(3) : u === '/' ? '/index.html' : u));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
  });
  web.listen(WEB, '127.0.0.1');
  return { text: (t) => send(Buffer.concat([Buffer.from(`\r\n${t}`), PROMPT])), gmcp: (t) => send(gm(t)), connected: () => socks.size, close: () => { for (const s of socks) s.destroy(); ws.close(); web.close(); } };
}
export const HOME = `http://localhost:${WEB}/`, PAGES = `http://localhost:${WEB}/t/`;

// ------------------------------------------------------------- Marionette
function marionette() {
  let buf = Buffer.alloc(0), id = 0, sock; const waits = new Map();
  const pump = () => { for (;;) { const c = buf.indexOf(':'); if (c < 0) return; const n = Number(buf.subarray(0, c)); if (buf.length < c + 1 + n) return; const m = JSON.parse(buf.subarray(c + 1, c + 1 + n)); buf = buf.subarray(c + 1 + n); if (Array.isArray(m) && m[0] === 1) { const w = waits.get(m[1]); waits.delete(m[1]); m[2] ? w?.rej(new Error(JSON.stringify(m[2]).slice(0, 500))) : w?.res(m[3]); } } };
  const call = (n, p = {}) => new Promise((res, rej) => { if (sock?.destroyed) { rej(new Error('given up: Firefox is gone')); return; } const b = JSON.stringify([0, ++id, n, p]); waits.set(id, { res, rej }); sock.write(`${Buffer.byteLength(b)}:${b}`); });
  return {
    call,
    open: async () => {
      for (let i = 0; ; i++) { try { await new Promise((res, rej) => { sock = net.connect(MPORT, '127.0.0.1', res); sock.once('error', rej); }); break; } catch (e) { if (i > 150) throw e; await sleep(200); } }
      sock.on('error', () => {}); sock.on('close', () => { for (const w of waits.values()) w.rej(new Error('given up: Firefox is gone')); waits.clear(); }); sock.on('data', (d) => { buf = Buffer.concat([buf, d]); pump(); });
      await call('WebDriver:NewSession', { capabilities: {} });
    },
    drop: () => sock?.destroy(),
  };
}

// ------------------------------------------------------------- one Firefox
export class Fx {
  constructor(o) { this.o = o; this.phase = 'start'; this.rows = []; this.abort = null; }
  static async launch(o) {
    const f = new Fx(o);
    f.prof = o.prof ?? fs.mkdtempSync(path.join(TMP, 'fxspin-'));
    f.log = path.join(OUT, `${o.id}.jsonl`);
    await f.start();
    return f;
  }
  async start(args = ['about:blank']) {
    const prefs = {
      'browser.shell.checkDefaultBrowser': false, 'browser.aboutwelcome.enabled': false, 'startup.homepage_welcome_url': '', 'startup.homepage_welcome_url.additional': '',
      'datareporting.policy.dataSubmissionEnabled': false, 'toolkit.telemetry.reporting.policy.firstRun': false, 'browser.startup.homepage_override.mstone': 'ignore', 'app.update.enabled': false, 'browser.tabs.warnOnClose': false,
      'marionette.port': MPORT, 'remote.prefs.recommended': false, // Marionette's own test prefs would make it another Firefox than the owner's
      'browser.safebrowsing.provider.mozilla.updateURL': '', 'browser.safebrowsing.provider.google4.updateURL': '', 'browser.safebrowsing.provider.google5.updateURL': '', // a fresh profile's list downloads: seconds of full load, and heat
      'network.dns.localDomains': 'mume.org,www.mume.org', // the page's link probe and any socket stay on this machine
      ...(this.o.fr === undefined ? {} : { 'layout.frame_rate': this.o.fr }), ...this.o.prefs,
    };
    fs.writeFileSync(path.join(this.prof, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
    this.t0 = Date.now();
    this.child = spawn('/usr/bin/firefox', ['--no-remote', '--new-instance', '--profile', this.prof, ...(this.o.bare ? [] : ['-marionette', '-remote-allow-system-access']), ...args], { env: { ...process.env, MOZ_ENABLE_WAYLAND: '1', MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1', ...this.o.env }, stdio: 'ignore' });
    this.sampler();
    if (!this.o.bare) { this.m = marionette(); await this.m.open(); }
  }
  sampler() {
    clearInterval(this.tick);
    let prev = null;
    const one = () => {
      const t = performance.now(), e = energy(), procs = firefoxTree(this.prof), T = temp();
      const thr = {}; for (const p of procs) if (p.type === 'main' || p.type === 'tab' || p.type === 'gpu') thr[p.pid] = threads(p.pid);
      if (prev && procs.length) {
        const s = (t - prev.t) / 1000, pc = (a, b) => ((a - (b ?? 0)) / s); // ticks a second = %
        const r = { t: Number(((Date.now() - this.t0) / 1000).toFixed(1)), phase: this.phase, C: T, W: Number((((e - prev.e + (e < prev.e ? RANGE : 0))) / s).toFixed(1)), main: 0, gpu: 0, tabs: 0, other: 0, thr: {}, tabThr: {}, procs: [] };
        for (const p of procs) {
          const c = pc(p.cpu, prev.procs.get(p.pid) ?? p.cpu);
          if (p.type === 'main') r.main += c; else if (p.type === 'gpu') r.gpu += c; else if (p.type === 'tab') r.tabs += c; else r.other += c;
          r.procs.push([p.pid, p.type, Math.round(c)]);
          for (const [tid, x] of Object.entries(thr[p.pid] ?? {})) { const d = pc(x.cpu, prev.thr[p.pid]?.[tid]?.cpu ?? x.cpu); const o = p.type === 'tab' ? r.tabThr : r.thr; if (d > 0) o[x.n] = Math.round((o[x.n] ?? 0) + d); }
        }
        for (const k of ['main', 'gpu', 'tabs', 'other']) r[k] = Math.round(r[k]);
        this.rows.push(r); fs.appendFileSync(this.log, JSON.stringify(r) + '\n');
        if (T >= MAX_C && !this.abort) { this.abort = `${T} C`; console.log(`  ! ${T} C: the run is given up`); this.kill(); }
      }
      prev = { t, e, thr, procs: new Map(procs.map((p) => [p.pid, p.cpu])) };
    };
    one(); this.tick = setInterval(one, 1000);
  }
  /** A phase: `secs` measured after `settle`. */
  async measure(name, secs = 15, settle = 3) {
    this.phase = `${name}~`; await sleep(settle * 1000);
    if (this.abort) throw new Error(`given up: ${this.abort}`);
    this.phase = name; const mc = machine(); const fr = await this.pref('layout.frame_rate').catch(() => '?');
    await sleep(secs * 1000);
    this.phase = 'between';
    const rs = this.rows.filter((r) => r.phase === name); const mean = (f) => Math.round(rs.reduce((a, r) => a + (f(r) ?? 0), 0) / Math.max(1, rs.length));
    const names = {}; for (const r of rs) for (const [n, v] of Object.entries(r.thr)) names[n] = (names[n] ?? 0) + v;
    const sum = { id: this.o.id, scenario: this.o.scenario, phase: name, fr, n: rs.length, main: mean((r) => r.main), min: Math.min(...rs.map((r) => r.main)), max: Math.max(...rs.map((r) => r.main)), tabs: mean((r) => r.tabs), gpu: mean((r) => r.gpu), W: Number((rs.reduce((a, r) => a + r.W, 0) / Math.max(1, rs.length)).toFixed(1)), C: Math.max(...rs.map((r) => r.C)), thr: Object.fromEntries(Object.entries(names).map(([n, v]) => [n, Math.round(v / rs.length)]).sort((a, b) => b[1] - a[1]).slice(0, 8)), machine: mc, at: new Date().toISOString() };
    fs.appendFileSync(path.join(OUT, 'summary.jsonl'), JSON.stringify(sum) + '\n');
    console.log(`  ${name.padEnd(30)} fr=${fr} main ${String(sum.main).padStart(4)} % (${sum.min}-${sum.max}) tabs ${String(sum.tabs).padStart(3)} % ${String(sum.W).padStart(5)} W ${sum.C} C  ${Object.entries(sum.thr).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(', ')}  [${mc.bat} ${mc.profile} locked=${mc.locked} ws=${mc.ws}]`);
    if (this.abort) throw new Error(`given up: ${this.abort}`);
    return sum;
  }
  async ctx(c) { if (this.c !== c) { await this.m.call('Marionette:SetContext', { value: c }); this.c = c; } }
  async chrome(script, args = []) { await this.ctx('chrome'); return (await this.m.call('WebDriver:ExecuteAsyncScript', { script: `const done = arguments[arguments.length - 1]; (async () => { ${script} })().then(done, (e) => done('ERR ' + e));`, args, scriptTimeout: 60000 })).value; }
  async page(script, args = []) { await this.ctx('content'); return (await this.m.call('WebDriver:ExecuteScript', { script, args })).value; }
  pref(k) { return this.o.bare ? Promise.resolve(this.o.fr) : this.chrome(`return Services.prefs.getPrefType(${JSON.stringify(k)}) === 64 ? Services.prefs.getIntPref(${JSON.stringify(k)}) : null`); }
  setInt(k, v) { return this.chrome(`Services.prefs.setIntPref(${JSON.stringify(k)}, ${v}); return true`); }
  async go(url) { await this.ctx('content'); await this.m.call('WebDriver:Navigate', { url }); }
  /** A tab opened as the user does (Ctrl+T's page for no url), selected. */
  newTab(url) { return this.chrome(url ? `gBrowser.selectedTab = gBrowser.addTab(${JSON.stringify(url)}, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }); return gBrowser.tabs.length` : `BrowserCommands.openTab(); return gBrowser.tabs.length`); }
  select(i) { return this.chrome(`gBrowser.selectedTab = gBrowser.tabs[${i}]; return true`); }
  closeTab(i) { return this.chrome(`gBrowser.removeTab(gBrowser.tabs[${i}], { skipPermitUnload: true }); return gBrowser.tabs.length`); }
  key(k) { return this.ctx('content').then(() => this.m.call('WebDriver:PerformActions', { actions: [{ type: 'key', id: 'k', actions: [{ type: 'keyDown', value: k }, { type: 'keyUp', value: k }] }] })); }
  async quit() { this.phase = 'quit'; if (this.m) { await Promise.race([this.m.call('Marionette:Quit', { flags: ['eAttemptQuit'] }).catch(() => {}), sleep(5000)]); this.m.drop(); this.c = null; } for (let i = 0; i < 40 && firefoxTree(this.prof).length; i++) await sleep(200); this.kill(); clearInterval(this.tick); }
  tree() { return firefoxTree(this.prof); }
  kill() { for (const p of firefoxTree(this.prof)) try { process.kill(p.pid, 'SIGKILL'); } catch {} }
  async close() { await this.quit().catch(() => {}); this.kill(); clearInterval(this.tick); await sleep(500); if (!this.o.keep) fs.rmSync(this.prof, { recursive: true, force: true }); }
}
