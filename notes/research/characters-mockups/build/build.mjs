// Builds notes/research/characters-mockups/round1.html (or round2/round3.html with `2` / `3`) from build/skel/
// (capture.spec.ts, portraits.mjs), data.js, mock.js, mock.css and the shell.
// One self-contained file: fonts, sky, portraits and CSS inline, no network.
//
//   node notes/research/characters-mockups/build/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const RN = ['2', '3'].includes(process.argv[2]) ? process.argv[2] : '1';
const R2 = RN !== '1';
const sfx = R2 ? RN : '';
const root = path.resolve(here, '..');
const repo = path.resolve(root, '../../..');
const skel = (f) => path.join(here, 'skel', f);
const read = (f) => fs.readFileSync(f, 'utf8');
const b64 = (f) => fs.readFileSync(f).toString('base64');

const FONTS = [
  ['Cinzel', '400 500', 'normal', 'Cinzel-Medium-latin.woff2'],
  ['Cinzel', '600 800', 'normal', 'Cinzel-Bold-latin.woff2'],
  ['Cormorant Garamond', '300 500', 'italic', 'CormorantGaramond-MediumItalic-latin.woff2'],
  ['Cormorant Garamond', '300 500', 'normal', 'CormorantGaramond-Medium-latin.woff2'],
  ['Cormorant Garamond', '600 800', 'italic', 'CormorantGaramond-SemiBoldItalic-latin.woff2'],
  ['Cormorant Garamond', '600 800', 'normal', 'CormorantGaramond-SemiBold-latin.woff2'],
  ['Cormorant SC', '300 800', 'normal', 'CormorantSC-SemiBold-latin.woff2'],
  ['Hack', '300 800', 'normal', 'Hack-Regular.woff2'],
];
const fontCss = FONTS.map(
  ([fam, w, st, file]) => `@font-face{font-family:"${fam}";src:url(data:font/woff2;base64,${b64(path.join(repo, 'public/fonts', file))}) format("woff2");font-weight:${w};font-style:${st};font-display:block;}`,
).join('\n');

const KEEP = [
  '',
  'src/ui/ui.css',
  'src/chrome/kit/kit.css',
  'src/chrome/kit/look.css',
  'src/chrome/kit/look-controls.css',
  'src/chrome/kit/look-overlay.css',
  'src/start/geometry.css',
  'src/chrome/start.css',
  'src/chrome/frames/history.css',
  'src/chrome/frames/history-tabs.css',
  'src/chrome/frames/account/account.css',
  'src/looks/picker.css',
  'src/phone/phone.css',
];
const sheets = JSON.parse(read(skel('css.json')));
let realCss = sheets
  .filter((s) => KEEP.includes(s.id))
  .map((s) => `/* ---- ${s.id || 'index.html'} ---- */\n${s.css}`)
  .join('\n');
realCss = realCss.replace(/@font-face\s*\{[^}]*\}/g, '').replace(/url\((["']?)\/[^)]*\)/g, 'none');
realCss = realCss.replace(/\/\*[\s\S]*?\*\//g, '');

const htmlAttrs = (v) =>
  Object.entries(JSON.parse(read(skel(`${v}-html.json`))))
    .map(([k, val]) => `${k}="${String(val).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`)
    .join(' ');
const each = (fn) => ({ d: fn('d'), p: fn('p') });

const tok = (dir, id) => 'data:image/webp;base64,' + b64(path.join(repo, 'public/tokens', dir, `${id}.webp`));
const ORCS = ['orc-f-mohruuk', 'orc-f-scarred', 'orc-f-scout', 'orc-f-shaman', 'orc-f-snaga', 'orc-f-stabber', 'orc-f-warrior', 'orc-m-mohruuk', 'orc-m-renegade', 'orc-m-scarred', 'orc-m-shaman', 'orc-m-snaga', 'orc-m-stabber', 'orc-m-warrior', 'orc-m-warrior-2'];
const TOKENS = JSON.parse(read(path.join(repo, 'public/tokens/tokens.json'))).tokens;
const DATA = {
  css: fontCss + '\n' + realCss + '\n' + read(path.join(here, `mock${sfx}.css`)),
  attrs: each(htmlAttrs),
  skel: each((v) => ({ start: read(skel(`${v}-in.html`)), box: read(skel(`${v}-hist.html`)) })),
  sky: each((v) => 'data:image/jpeg;base64,' + b64(skel(`${v}-sky.jpg`))),
  P: JSON.parse(read(skel('portraits.json'))),
  T: Object.fromEntries((RN === '3' ? TOKENS.map((t) => t.id) : ORCS).map((id) => [id, tok('t', id)])),
  TP: Object.fromEntries(['elf-f-scout', ...(RN === '3' ? ORCS : [])].map((id) => [id, tok('p', id)])),
  tokens: RN === '3' ? TOKENS.map(({ id, label, group, race, sex }) => ({ id, label, group, race, sex })) : undefined,
  map: 'data:image/png;base64,' + b64(path.join(repo, 'public/map/tilesets/previews/default.png')),
  data: read(path.join(here, `data${sfx}.js`)),
  mock: read(path.join(here, `mock${sfx}.js`)),
};
const json = (o) => JSON.stringify(o).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Characters mockups round ${RN}</title>
<style>
${read(path.join(here, 'shell.css'))}
</style>
</head>
<body>
<div class="sh-root" id="sh-root">
<header class="sh-bar">
  <div class="sh-row">
    <strong class="sh-title">Characters · round ${R2 ? RN + ' · the ledger (variant B)' : 1}</strong>
    ${R2 ? '' : `<nav class="sh-seg" id="sh-var" aria-label="Variant">
      <button type="button" data-v="a">Variant A <small>the Character pane's language</small></button>
      <button type="button" data-v="b">Variant B <small>the start menu's ledger</small></button>
    </nav>`}
  </div>
  <div class="sh-row">
    <nav class="sh-tabs" id="sh-scr" aria-label="Screen">
      <button type="button" data-s="start">Start menu</button>
      <button type="button" data-s="overview">Overview (desktop)</button>
      <button type="button" data-s="page">Character page (desktop)</button>
      <button type="button" data-s="picker">Change portrait</button>
      <button type="button" data-s="phone">Phone</button>
    </nav>
  </div>
  <p class="sh-note" id="sh-note"></p>
</header>
<main class="sh-stage" id="sh-stage"></main>
</div>
<script>
const MK_DATA = ${json(DATA)};
</script>
<script>
${read(path.join(here, `shell${sfx}.js`))}
</script>
</body>
</html>
`;
const outName = `round${RN}.html`;
fs.writeFileSync(path.join(root, outName), html);
console.log(outName, (html.length / 1024).toFixed(0) + ' KB');
