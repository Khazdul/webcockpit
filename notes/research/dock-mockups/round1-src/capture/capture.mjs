// Captures the real app's pane content, CSS, fonts and reference pictures for the dock mockups.
//
//   (start a dev server first)  npx vite --port 5391 --strictPort
//   node capture/capture.mjs            writes capture/capture.json, capture/app.css, capture/img/*
//
// Nothing reaches MUME: the page plays the repository's fixture feed on a mocked socket
// (scripts/lib/mume-feed.ts). See BRIEF.md "Markup, tokens and tools".
import fs from 'node:fs';
import path from 'node:path';
import { DAY, SCENE, jump, weather } from '../../../../../scripts/lib/mume-feed.ts';
import { BASE, openApp, paneReport, setLayout, sleep } from './lib.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
fs.mkdirSync(path.join(DIR, 'img'), { recursive: true });

const TINTS = ['black', 'red', 'green', 'blue', 'grey', 'orange', 'purple'];
const STATES = TINTS.flatMap((t) => [[t, true], [t, false]]);
const key = (t, glass) => `${t}${glass ? '' : '-clear'}`;
// Where the mock puts it with a 2-cell edge (base.html `geometry`).
const FLOAT = { id: 'killcounter/main', x: 74, y: 3, w: 32, h: 7 };
// Layout configs (rows are content rows; lane sizes are outer cells).
const D1 = { right: { char: 9, map: 12, lanes: 8, comm: 10, group: 25, timers: 25 }, float: FLOAT };
const D2 = { right: { char: 9, map: 12, lanes: 8, comm: 10, group: 26, timers: 25 }, float: FLOAT };
const ALL = { left: 36, almanac: 200, merc: 6, top: 7, bottom: 8, stats: 200, search: 40 };
const A1 = { right: { char: 9, map: 7, lanes: 6, comm: 7, group: 25, timers: 25 }, all: ALL, float: { ...FLOAT, x: 75, y: 9 } };
const A2 = { right: { char: 9, map: 7, lanes: 6, comm: 7, group: 26, timers: 25 }, all: ALL };
const MAPCFG = { right: { char: 0, map: 200, lanes: 8, comm: 10, group: 26, timers: 26 } };

const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;
const { browser, page } = await openApp();
// The map keeps the new-player default in the reference pictures: borderless and clear.
const mapDefault = () => page.evaluate(() => window.__wc.settings.update((d) => { d.panes.map.border = false; d.panes.map.glass = false; }));
/** The map in its default look and drawn: after a change of look or size its canvas is empty for a while. */
async function mapReady() {
  await mapDefault();
  await sleep(400);
  await page.waitForFunction(() => { const c = document.querySelector('.wc-pane-map canvas'); return !!c && c.toDataURL('image/png').length > 60000; }, null, { polling: 250, timeout: 30000 });
  await sleep(600);
}

async function setTint(color, glass) {
  await page.evaluate(({ color, glass }) => window.__wc.settings.update((d) => {
    for (const k of Object.keys(d.panes)) if (k !== 'killcounter/main') { d.panes[k].color = color; d.panes[k].glass = glass; d.panes[k].border = true; }
  }), { color, glass });
  // The panes follow at once, but wait for it: one state once came out as the one before.
  await page.waitForFunction(({ color, glass }) => {
    const p = document.querySelector('.wc-pane-comm'), s = window.__wc.settings.get().panes.comm;
    return s.color === color && s.glass === glass && p.hasAttribute('data-clear') === !glass;
  }, { color, glass });
  await sleep(350);
}

/** Every shown pane's content: canvases as pictures, and the resources it refers to. */
function snap(only) {
  return page.evaluate(async (only) => {
    const ck = document.querySelector('.wc-cockpit');
    const cw = parseFloat(getComputedStyle(ck).getPropertyValue('--cell-w')), ch = parseFloat(getComputedStyle(ck).getPropertyValue('--cell-h'));
    const out = {};
    for (const p of ck.querySelectorAll(':scope > .wc-pane:not([hidden])')) {
      const id = p.dataset.pane;
      if (only && !only.includes(id)) continue;
      const c = p.querySelector(':scope > .wc-pane-content');
      const clone = c.cloneNode(true);
      const canv = [...c.querySelectorAll('canvas')], cl = [...clone.querySelectorAll('canvas')];
      canv.forEach((cv, i) => {
        const img = document.createElement('img');
        img.className = cv.className; img.setAttribute('style', (cv.getAttribute('style') || '') + `;width:${cv.offsetWidth}px;height:${cv.offsetHeight}px;display:block`);
        img.src = cv.toDataURL('image/png');
        cl[i].replaceWith(img);
      });
      const title = p.querySelector('.wc-pane-title')?.textContent ?? '';
      // Scroll positions are not in the markup: [child index path, scrollTop] of every scrolled element.
      const scroll = [];
      for (const el of c.querySelectorAll('*')) {
        if (el.scrollTop <= 0) continue;
        const at = [];
        for (let n = el; n !== c; n = n.parentElement) at.unshift([...n.parentElement.children].indexOf(n));
        scroll.push([at, el.scrollTop]);
      }
      out[id] = {
        id, title, paneClass: p.className, contentClass: c.className,
        paneAttrs: [...p.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name, a.value]),
        contentAttrs: [...c.attributes].filter((a) => a.name !== 'class' && a.name !== 'style').map((a) => [a.name, a.value]),
        cols: c.offsetWidth / cw, rows: c.offsetHeight / ch, scroll,
        text: (c.getAttribute('style') || '') + '\u0002' + clone.innerHTML,
        tokens: p.getAttribute('style').split(';').map((s) => s.trim()).filter((s) => /^--pane/.test(s)).join('; '),
        clear: p.hasAttribute('data-clear'), light: p.hasAttribute('data-light'),
      };
    }
    return out;
  }, only);
}

const panes = {}; // `${id}@${cols}x${rows}` → { …, skel, colors: { stateKey: [...] | otherKey }, full: {} }
const tokens = {};
let mismatches = 0;
async function captureConfig(cfg, only) {
  await setLayout(page, cfg);
  console.log(await paneReport(page));
  for (const [t, glass] of STATES) {
    await setTint(t, glass);
    const s = await snap(only);
    for (const p of Object.values(s)) {
      const k = `${p.id}@${p.cols}x${p.rows}`;
      const skel = p.text.replace(COLOR, '\u0001');
      const colors = p.text.match(COLOR) ?? [];
      const e = (panes[k] ??= { id: p.id, title: p.title, paneClass: p.paneClass, contentClass: p.contentClass, contentAttrs: p.contentAttrs, cols: p.cols, rows: p.rows, scroll: p.scroll, skel, colors: {}, full: {} });
      const sk = key(t, glass);
      if (skel === e.skel) {
        const same = Object.entries(e.colors).find(([, v]) => Array.isArray(v) && v.length === colors.length && v.every((c, i) => c === colors[i]));
        e.colors[sk] = same ? same[0] : colors;
      } else if (colors.length === (e.skel.match(/\u0001/g) ?? []).length) {
        // Only text that follows the clock differs ("now" → "40s", "4m" → "3m"): the first skeleton with this state's colours.
        e.colors[sk] = colors;
        if (!e.noted) { e.noted = true; let i = 0; while (skel[i] === e.skel[i]) i++; console.log('  clock text differs', k, sk, JSON.stringify(e.skel.slice(i - 30, i + 30)), JSON.stringify(skel.slice(i - 30, i + 30))); }
      } else { e.full[sk] = p.text; mismatches++; console.log('  skeleton differs', k, sk, p.text.length); }
      if (p.id === 'comm') {
        if (p.clear === glass) throw new Error(`state ${sk}: the pane is ${p.clear ? 'clear' : 'glass'}`);
        tokens[sk] ??= { style: p.tokens, clear: p.clear, light: p.light };
      }
    }
  }
  await setTint('black', true);
}

// Today's look on the black page, before any tint has been tried: after the tint rounds below the
// clear map stayed blank in the page's picture with the weather off (its canvas was drawn).
for (const [name, cfg] of [['idag-default-black', D1], ['idag-all-black', A1]]) {
  await setLayout(page, cfg);
  await mapReady();
  await sleep(1500);
  await page.screenshot({ path: path.join(DIR, 'img', `${name}.png`) });
}

await captureConfig(D1, ['character', 'timers', 'group', 'comm']);
// Chrome of the default state: the game text, the input row, the hover buttons, the floating pane.
const chrome = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.wc-game .wc-row')].slice(-70).map((r) => r.outerHTML).join('');
  const game = document.querySelector('.wc-game');
  const input = document.querySelector('.wc-input-slot');
  const btn = (sel) => document.querySelector(`.wc-pane-comm > ${sel}`)?.innerHTML ?? '';
  const f = document.querySelector('.wc-pane[data-pane="killcounter/main"]');
  return {
    rows, gameClass: game.className, outputClass: game.firstElementChild.className,
    input: input.innerHTML,
    buttons: { gear: btn('.wc-pane-btn-gear'), color: btn('.wc-pane-btn-color'), border: btn('.wc-pane-btn-border'), glass: btn('.wc-pane-btn-glass'), close: btn('.wc-pane-close') },
    float: f ? { html: f.outerHTML, w: f.offsetWidth, h: f.offsetHeight } : null,
    root: document.documentElement.getAttribute('style'),
    rootAttrs: [...document.documentElement.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name, a.value]),
    cockpit: { cells: document.querySelector('.wc-cockpit').dataset.cells, font: getComputedStyle(document.querySelector('.wc-cockpit')).font, fontApp: getComputedStyle(document.querySelector('.wc-app')).cssText ? '' : '' },
    appStyle: { fontFamily: getComputedStyle(game).fontFamily, fontSize: getComputedStyle(game).fontSize, lineHeight: getComputedStyle(game).lineHeight, letterSpacing: getComputedStyle(game).letterSpacing },
    cell: [parseFloat(getComputedStyle(game).getPropertyValue('--cell-w')), parseFloat(getComputedStyle(game).getPropertyValue('--cell-h'))],
    cellDecl: ['--cell-w', '--cell-h'].map((v) => { let el = game; while (el && !el.style.getPropertyValue(v)) el = el.parentElement; return el ? `${el.tagName}.${el.className}: ${el.getAttribute('style')}` : 'none'; }),
  };
});
console.log('cell', chrome.cell, chrome.appStyle, chrome.cellDecl);

await captureConfig(D2, ['group']);
await captureConfig(A1, ['timers', 'group', 'comm', 'almanac/main', 'mercenaries/main', 'keymanager/keys', 'mapsearch/main', 'statistics']);
await captureConfig(A2, ['group']);

// The map: a tall clear pane, its canvas as a picture.
await setLayout(page, MAPCFG);
await mapReady();
const map = (await snap(['map'])).map;
console.log('map', map.cols, map.rows, map.text.length);

// Weather: the reference pictures over the sky, then the sky alone.
await page.evaluate(() => window.__wc.settings.update((d) => { d.weather.enabled = true; }));
await setLayout(page, D1);
await mapDefault();
await weather(page);
await jump(page, { ...SCENE, ...DAY, weather: "'", fog: '-' });
await sleep(9000);
await page.screenshot({ path: path.join(DIR, 'img', 'idag-default-weather.png') });
// The sky alone: everything hidden but laid out, so the weather keeps its text mask.
const hide = await page.addStyleTag({ content: '.wc-game, .wc-input-slot, .wc-pane, .wc-handles { visibility: hidden !important; }' });
await sleep(800);
await page.screenshot({ path: path.join(DIR, 'img', 'sky-default.png') });
await hide.evaluate((el) => el.remove());
await setLayout(page, A1);
await mapReady();
await page.screenshot({ path: path.join(DIR, 'img', 'idag-all-weather.png') });
await page.addStyleTag({ content: '.wc-game, .wc-input-slot, .wc-pane, .wc-handles { visibility: hidden !important; }' });
await sleep(800);
await page.screenshot({ path: path.join(DIR, 'img', 'sky-all.png') });

// The app's CSS: the sheets the scene needs, the faces it uses, every url() inlined.
const WANT = /src\/(ui\/ui|layout\/layout|panes\/[a-z-]+|menubar\/menubar|chrome\/stats-pane|weather\/weather)\.css$/;
const css = await page.evaluate(async (wantSrc) => {
  const want = new RegExp(wantSrc);
  const FACES = /^("?)(Hack|Cinzel|Cormorant Garamond|Cormorant SC)\1$/;
  const parts = [];
  for (const s of document.styleSheets) {
    const id = s.ownerNode?.getAttribute('data-vite-dev-id') || '';
    const rules = [...s.cssRules];
    const faces = rules.filter((r) => r instanceof CSSFontFaceRule);
    if (faces.length) { parts.push(['fonts', faces.filter((r) => FACES.test(r.style.getPropertyValue('font-family'))).map((r) => r.cssText).join('\n')]); continue; }
    const text = rules.map((r) => r.cssText).join('\n');
    if (want.test(id)) parts.push([id.replace(/.*\/src\//, 'src/'), text]);
    else if (!id && /\.wc-(row|output|tk)/.test(text)) parts.push(['inline', text]);
    else if (!id) parts.push(['inline?', text.slice(0, 300)]);
  }
  return parts;
}, WANT.source);
const assets = {};
async function inline(url) {
  if (url.startsWith('data:')) return url;
  if (!assets[url]) {
    const r = await fetch(new URL(url, BASE));
    if (!r.ok) throw new Error(`fetch ${url}: ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    assets[url] = `data:${r.headers.get('content-type')?.split(';')[0] ?? 'application/octet-stream'};base64,${b.toString('base64')}`;
    console.log('  asset', url, b.length);
  }
  return assets[url];
}
let appCss = '';
for (const [id, text] of css) {
  if (id === 'inline?') { console.log('skipped inline sheet:', text.slice(0, 120).replace(/\n/g, ' ')); continue; }
  let t = text;
  for (const m of [...text.matchAll(/url\("?([^")]+)"?\)/g)]) if (!m[1].startsWith('data:') && !m[1].startsWith('#')) t = t.replaceAll(m[0], `url("${await inline(m[1])}")`);
  appCss += `/* ---- ${id} ---- */\n${t}\n`;
  console.log('css', id, t.length);
}
fs.writeFileSync(path.join(DIR, 'app.css'), appCss);

// Resources the captured markup refers to by URL (token pictures).
const urls = new Set();
const scan = (s) => { for (const m of s.matchAll(/(?:src|href)="(\/[^"]+)"/g)) urls.add(m[1]); for (const m of s.matchAll(/url\((?:&quot;|")?(\/[^")&]+)/g)) urls.add(m[1]); };
for (const p of Object.values(panes)) { scan(p.skel); Object.values(p.full).forEach(scan); }
const urlMap = {};
for (const u of urls) urlMap[u] = await inline(u);

// PNG → WebP in the browser (smaller reference pictures).
const conv = await browser.newPage();
async function webp(name, q) {
  const png = fs.readFileSync(path.join(DIR, 'img', `${name}.png`)).toString('base64');
  const out = await conv.evaluate(async ({ png, q }) => {
    const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', q);
  }, { png, q });
  fs.writeFileSync(path.join(DIR, 'img', `${name}.webp`), Buffer.from(out.split(',')[1], 'base64'));
  console.log('webp', name, fs.statSync(path.join(DIR, 'img', `${name}.webp`)).size);
}
for (const n of ['idag-default-black', 'idag-all-black', 'idag-default-weather', 'idag-all-weather']) await webp(n, 0.93);
await webp('sky-default', 0.9);
await webp('sky-all', 0.9);
// The map's canvas: WebP keeps its transparency.
{
  const m = map.text.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/);
  const out = await conv.evaluate(async (png) => { const img = new Image(); img.src = png; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); return [c.toDataURL('image/webp', 0.9), img.width, img.height]; }, m[0]);
  map.text = map.text.replace(m[0], out[0]);
  console.log('map picture', out[1], out[2], m[0].length, '→', out[0].length);
}

fs.writeFileSync(path.join(DIR, 'capture.json'), JSON.stringify({ tints: TINTS, tokens, panes, map, chrome, urlMap }));
for (const f of fs.readdirSync(path.join(DIR, 'img'))) if (f.endsWith('.png')) fs.rmSync(path.join(DIR, 'img', f));
console.log('panes', Object.keys(panes).join('  '), '\nmismatches', mismatches, '\ncapture.json', fs.statSync(path.join(DIR, 'capture.json')).size, 'app.css', appCss.length);
await browser.close();
