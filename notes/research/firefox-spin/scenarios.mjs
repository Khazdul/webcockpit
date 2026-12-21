import fs from 'node:fs';
import os from 'node:os';
import { HOME, PAGES, WS, fixtureGmcp, read, sleep, temp } from './spin.mjs';
const DEFAULTS = `${os.homedir()}/.cache/webcockpit-latency/s93/default-settings-v13.json`; // series-93-lib.sh defaults_json
export const scenarios = {
  /** The instrument: a still page against an endless CSS animation. */
  check: async ({ launch }) => {
    const f = await launch();
    await f.go(PAGES + 'still.html'); await f.measure('still page', 15, 5);
    await f.go(PAGES + 'anim.html'); await f.measure('endless animation', 15, 2);
    await f.go(PAGES + 'still.html'); await f.measure('still page again', 15, 3);
  },
  /** Step 2: does it spin with no WebCockpit at all? */
  controls: async ({ launch }) => {
    const f = await launch();
    await f.measure('about:blank', 15, 5);
    await f.newTab(); await f.measure('new tab', 15, 3);
    await f.newTab(PAGES + 'still.html'); await f.measure('static page', 15, 3);
  },
  /** Step 3: the start page, Enter MUME, the still connected page. Its own settings: weather off, as the owner had it. */
  start: async ({ launch, opt }) => {
    const f = await launch(); await cockpitStart(f, { weather: opt('weather', 'off') === 'on' });
    await f.measure('start page', 15, 3); await f.measure('start page later', 15, 0);
  },
  play: async ({ launch, srv }) => {
    const f = await launch(); await cockpitStart(f, {}); await f.measure('start page', 5, 2);
    await enter(f, srv); await f.measure('connected, still', 15, 5); await f.measure('connected, later', 15, 0);
  },
  /** Standalone screening (short phases): each way an animation can end, a look at whether the compositor goes quiet. */
  variants: async ({ launch, opt }) => {
    const f = await launch(); await f.go(PAGES + 'variants.html'); await f.measure('nothing', 4, 3);
    for (const v of opt('v', '').split(',')) {
      const [name, how] = v.split('/'); // how: bg (another tab in front), close (the tab closed)
      await f.page(`reset(); return V[${JSON.stringify(name)}]().then(() => true)`);
      if (how) await f.newTab();
      const r = await f.measure(v, 4, 1);
      if (how === 'close') { await f.closeTab(0); await f.measure(`${v}: closed`, 4, 1); return; }
      if (how) { await f.closeTab(1); }
      await f.page('reset(); return true'); await sleep(300);
      if (r.main > 60) await f.measure(`${v}: after reset`, 4, 1);
    }
  },
  /** A longer mixed session (about five minutes): fights, scrolling, tabs over it, full screen, the pulse; a look after each round. */
  long: async (c) => {
    const { launch, srv } = c; const f = await launch(); const m = (n) => MODS[n]({ ...c, f });
    await cockpitStart(f, {}); await enter(f, srv); await sleep(300); await f.page('for (const a of document.getAnimations()) a.finish(); return true'); await sleep(3000); await m('keys');
    for (let i = 1; i <= 5; i++) { await m('fight'); await m('scroll'); await m('pulse'); await m('full'); await m('pulseoff'); await f.chrome('window.fullScreen = false; return true'); await f.newTab(); await sleep(1500); await f.closeTab(1); await m('hide'); await sleep(1500); await m('show'); await f.measure(`long, round ${i}`, 15, 2); }
    await m('keysoff'); await f.measure('long, end', 15, 2);
  },
  /** What moves in the seconds after Enter MUME. */
  connect: async ({ launch, srv }) => {
    const f = await launch(); await cockpitStart(f, {}); await sleep(1500); f.phase = 'connect'; await enter(f, srv);
    for (let i = 0; i < 9; i++) { const t = Date.now(); console.log('   ', i, JSON.stringify(await f.page(`return document.getAnimations().map((a) => [a.constructor.name, a.animationName || a.transitionProperty || a.id || '', a.playState, Math.round(a.currentTime), a.effect.getComputedTiming().endTime, (a.effect.target?.className?.baseVal ?? a.effect.target?.className ?? '') + (a.effect.pseudoElement ?? '')].join(' '))`)), `main ${f.rows.at(-1)?.main} tabs ${f.rows.at(-1)?.tabs} ${f.rows.at(-1)?.C} C`); await sleep(1000 - Math.min(900, Date.now() - t)); }
  },
  /** The end state made by hand: an animation is with the compositor and the page's process is stopped (SIGSTOP), so nobody
   *  takes it away. Its threads against the owner's; then `layout.frame_rate` -1 without a restart, and 0 again. --kind p | nothing */
  orphan: async ({ launch, opt }) => {
    const f = await launch(); const kind = opt('kind', 'p'); await f.go(PAGES + 'variants.html'); await sleep(16000);
    const pid = await f.chrome('return gBrowser.selectedBrowser.browsingContext.currentWindowGlobal.osPid');
    if (!f.tree().some((p) => p.pid === pid)) throw new Error('not our process');
    await f.page(`reset(); return V.running().then(() => { if (${JSON.stringify(kind)} === 'nothing') h.firstChild.style.background = 'transparent'; return new Promise((r) => setTimeout(() => r(true), 300)); })`);
    process.kill(pid, 'SIGSTOP');
    try {
      await f.measure(`orphan ${kind}, frame_rate 0`, 3, 1);
      if (opt('then') === 'tab') { await f.newTab(); await f.measure('an empty tab in front', 3, 1); await f.closeTab(0); await f.measure('the tab closed', 5, 1); return; }
      await f.setInt('layout.frame_rate', -1); await f.measure('-1, no restart', 3, 1);
      await f.setInt('layout.frame_rate', 0); await f.measure('0 again', 2, 1);
    } finally { try { process.kill(pid, 'SIGCONT'); } catch {} }
  },
  /** Firefox's own panels (each its own widget with its own compositor), opened and closed on a still page. */
  popups: async ({ launch, opt }) => {
    const f = await launch(); await f.go(PAGES + 'still.html'); await sleep(16000); const op = opt('op', 'menu'), stay = Number(opt('stay', 60));
    const S = {
      menu: `const b = document.getElementById('PanelUI-menu-button'); PanelUI.show(); await w(STAY); PanelUI.hide();`,
      identity: `const b = document.querySelector('#identity-icon-box, #trust-icon-container'); b.click(); await w(STAY); for (const p of document.querySelectorAll('panel')) if (p.state !== 'closed') p.hidePopup();`,
      notify: `const n = PopupNotifications.show(gBrowser.selectedBrowser, 'fxspin', 'A test', null, { label: 'OK', accessKey: 'O', callback() {} }, null, {}); await w(STAY); n.remove();`,
      context: `const m = document.getElementById('contentAreaContextMenu') ; const t = document.getElementById('tabContextMenu'); t.openPopup(gBrowser.selectedTab, 'after_start'); await w(STAY); t.hidePopup();`,
      tooltip: `const t = document.getElementById('aHTMLTooltip') ?? document.querySelector('tooltip'); t.setAttribute('label', 'x'); t.openPopupAtScreen(300, 300); await w(STAY); t.hidePopup();`,
    }[op].replace('STAY', String(stay));
    const st = await f.chrome(`const w = (ms) => new Promise((r) => setTimeout(r, ms)); let seen = new Set(); addEventListener('popupshown', (e) => seen.add(e.target.id), true); for (let i = 0; i < 8; i++) { ${S} await w(400); } return [...seen].join(',')`);
    console.log('    shown:', st); await f.measure(`popup ${op}, open ${stay} ms`, 15, 2);
  },
  /** Standalone: a page with a running animation, something done to its tab, then the animation taken away. Does the window go quiet? */
  tabops: async ({ launch, opt }) => {
    const f = await launch(); const op = opt('op'); await f.go(PAGES + 'still.html'); await sleep(16000); await f.newTab(PAGES + 'variants.html'); await sleep(2500);
    const sw = (await f.ctx('content'), (await f.m.call('WebDriver:GetWindowHandles'))); await f.m.call('WebDriver:SwitchToWindow', { handle: sw.at(-1), focus: false });
    const on = () => f.page('reset(); return V.running().then(() => true)');
    if (op === 'switch') for (let i = 0; i < 12; i++) { await on(); await f.select(0); await sleep(30 + 25 * i); await f.select(1); await sleep(100); }
    if (op === 'reload') for (let i = 0; i < 10; i++) { await on(); await f.chrome('gBrowser.reload(); return true'); await sleep(700); }
    if (op === 'close') { await on(); await f.closeTab(1); await f.measure('close: tab gone', 15, 2); return; }
    if (op === 'tearoff') {
      await on(); await f.chrome('gBrowser.replaceTabWithWindow(gBrowser.tabs[1]); return true'); await sleep(700); console.log('    windows', await f.chrome('return [...Services.wm.getEnumerator("navigator:browser")].length'));
      await f.chrome('for (const w of Services.wm.getEnumerator("navigator:browser")) if (w !== window) w.close(); return true'); await f.measure('tearoff: the new window closed', 15, 2); return;
    }
    await f.page('reset(); return true'); await f.measure(`${op}: animation gone`, 15, 1);
  },
  /** A restored session: WebCockpit open, Firefox closed and started again with its tabs restored. */
  restore: async ({ launch, srv, opt }) => {
    const f = await launch({ prefs: { 'browser.startup.page': 3, 'browser.sessionstore.resume_from_crash': true } });
    await cockpitStart(f, {}); if (opt('front') === 'other') await f.newTab(PAGES + 'still.html'); await sleep(3000);
    await sleep(14000); // the fresh profile's first sync, and a session file written
    await f.quit(); console.log('    session file', fs.readdirSync(f.prof).filter((x) => /sessionstore/.test(x)).join(' ')); for (let i = 0; temp() > 52 && i < 60; i++) await sleep(1000);
    await f.start([]); await sleep(4000);
    console.log('   tabs', JSON.stringify(await f.chrome('return gBrowser.tabs.map((t) => t.linkedBrowser.currentURI.spec + (t.selected ? " *" : "") + (t.hasAttribute("pending") ? " pending" : ""))')));
    await f.measure('restored', 15, 2);
    if (opt('front') === 'other') return;
    await ready(f); await enter(f, srv); await sleep(8000); await f.measure('restored, connected', 15, 0);
  },
  /** Step 5: one difference at a time on the connected page (--mod a,b). Then steps 4: a tab over it, the tab closed. */
  mod: async (c) => {
    const { launch, srv, opt } = c; const f = await launch(); const mods = (opt('mod', '') || '').split(',').filter(Boolean);
    await cockpitStart(f, { weather: mods.includes('weather') || mods.includes('balloon'), change: (d) => { d.weather.balloons = mods.includes('balloon'); } }); await enter(f, srv);
    const during = opt('during', ''); // a change made 1.5 s into the start page's 6.3 s cross-fade
    if (during) { await sleep(1500); await MODS[during]({ ...c, f }); await sleep(6500); }
    else if (opt('fade') === 'full') await sleep(8000);
    else { await sleep(300); await f.page('for (const a of document.getAnimations()) a.finish(); return true'); await sleep(2500); } // the cross-fade ended at once: 6 s at 60 W less heat
    for (const m of mods) await MODS[m]({ ...c, f });
    const r = await f.measure(`${during ? `during ${during} ` : ''}${mods.join('+') || 'plain'}`, 15, 3);
    if (r.main > 60 || opt('tabs')) { await f.newTab(); await f.measure('an empty tab in front', 15, 2); await f.closeTab(0); await f.measure('the tab closed', 15, 2); }
  },
};
const cmd = async (f, t) => { for (const ch of t) await f.key(ch); await f.key('\uE007'); };
export const MODS = {
  weather: async () => {},
  weatheroff: async ({ f }) => { await cmd(f, '#weather off'); await sleep(1500); },
  full: async ({ f }) => { await f.chrome('window.fullScreen = true; return true'); await sleep(2500); },
  hide: async ({ goWs }) => { goWs(11); await sleep(500); },
  show: async ({ goWs, WSN }) => { goWs(WSN); await sleep(500); },
  timers: async ({ srv }) => { srv.text('You feel protected.'); srv.text('A blue transparent wall slowly appears around you.'); srv.text('You begin to feel the light of Aman shine upon you.'); await sleep(500); },
  keys: async ({ f }) => { await cmd(f, '#script enable keymanager'); await sleep(2500); },
  keysoff: async ({ f }) => { await cmd(f, '#script disable keymanager'); await sleep(1500); },
  text: async ({ srv }) => { for (let i = 0; i < 60; i++) { srv.text(Array.from({ length: 6 }, (_, k) => `Line ${i}.${k} of a long walk through the woods of Eriador.`).join('\r\n')); await sleep(50); } },
  scroll: async ({ f }) => { await f.ctx('content'); for (let i = 0; i < 8; i++) await f.m.call('WebDriver:PerformActions', { actions: [{ type: 'wheel', id: 'w', actions: [{ type: 'scroll', x: 500, y: 500, deltaX: 0, deltaY: i < 5 ? -400 : 400, duration: 100, origin: 'viewport' }] }] }); await sleep(500); },
  /** A fight: Group.Update every 60-330 ms for 15 s (the bars' slides, taken by the quiet page), text and vitals with it. */
  fight: async ({ srv, opt }) => {
    const end = Date.now() + 1000 * Number(opt('secs', 15)); let n = 0;
    while (Date.now() < end) { n++; srv.gmcp(`Group.Update {"id":${1 + (n % 4)},"hp":${30 + ((n * 37) % 90)}}`); if (n % 3 === 0) srv.gmcp(fixtureGmcp('gmcp-demo.log', 'Char.Vitals').replace(/"hp":\d+/, `"hp":${50 + ((n * 41) % 110)}`)); if (n % 4 === 0) srv.text(`A snaga slashes you hard. [${n}]`); await sleep(60 + (n * 97) % 270); }
  },
  /** Balloons (a kill launches one), then the weather off with one in the air. Says what clock the balloons took. */
  balloon: async ({ srv, f }) => {
    const vit = fixtureGmcp('gmcp-demo.log', 'Char.Vitals');
    for (let i = 1; i <= 4; i++) { srv.text('A huge black uruk is dead! R.I.P.'); srv.gmcp(vit.replace(/"xp":\d+/, `"xp":${5800000 + i * 4000}`)); await sleep(2500); }
    console.log('    balloons:', await f.page(`return [document.documentElement.dataset.wcBalloonClock ?? 'no launch', document.getAnimations().length].join(' ')`));
    await cmd(f, '#weather off'); await sleep(2500);
  },
  /** The same with a tab put over the page and taken away eight times. */
  fighttabs: async (c) => {
    const go = MODS.fight(c); const { f } = c;
    for (let i = 0; i < 8; i++) { await f.newTab(); await sleep(200 + i * 60); await f.closeTab(1); await sleep(900 + i * 40); }
    await go;
  },
  /** The page hidden while the fight goes on: a tab in front from the middle of it. */
  fightbg: async (c) => { const go = MODS.fight(c); await sleep(7000); await c.f.newTab(); await go; },
  /** A spell about to end: its pulse for the rest of the run (sanctuary's last seconds, by the page's own clock). */
  pulse: async ({ f, srv }) => { srv.text('You start glowing.'); await sleep(800); await f.page(`for (const e of document.querySelectorAll('.wc-tm-list > *')) e.classList.add('is-pulse'); return true`); await sleep(3000); },
  pulseoff: async ({ f }) => { await f.page(`for (const e of document.querySelectorAll('.is-pulse')) e.classList.remove('is-pulse'); return true`); await sleep(800); },
  bgtab: async ({ f }) => { await f.newTab(); await sleep(500); },
};
/** The start page with stored settings (weather off unless asked), loaded again so they hold. */
export async function cockpitStart(f, { weather = false, change = '' } = {}) {
  await f.go(HOME); await ready(f);
  await f.page(`const [rec] = arguments; return new Promise((res, rej) => { const o = indexedDB.open('webcockpit'); o.onerror = () => rej(o.error); o.onsuccess = () => { const db = o.result; const tx = db.transaction('settings', 'readwrite'); tx.objectStore('settings').put(rec, 'main'); tx.oncomplete = () => { db.close(); res(true); }; }; });`, [settings(weather, change)]);
  await f.go(HOME); await ready(f);
}
function settings(weather, change) { const d = JSON.parse(read(DEFAULTS)); d.weather.enabled = weather; d.panes.timers.on = true; if (change) change(d); return d; }
async function ready(f) { for (let i = 0; i < 100; i++) { if (await f.page(`return !!document.querySelector('.wc-start .wc-sm-item.is-sel')`).catch(() => false)) return; await sleep(100); } throw new Error('no start page'); }
/** Enter MUME: the socket goes to the pretend game. */
export async function enter(f, srv) {
  await f.page(`const R = window.WebSocket; const X = class extends window.WebSocket { constructor(u, p) { super('ws://127.0.0.1:${WS}/', p); } }; window.WebSocket = X; return true`);
  await f.key('\uE007');
  for (let i = 0; i < 100 && !srv.connected(); i++) await sleep(100);
  if (!srv.connected()) throw new Error('not connected');
}
