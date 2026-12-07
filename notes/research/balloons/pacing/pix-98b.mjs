// TRIAL98B (stage 98 goal 4, M47; trial code, never to be merged): are the bal-sc, bal-sc:rig and bal-nouse flags
// invisible? node pix-98b.mjs <firefox|chromium> <dsf> <outdir>   (PORT = the trial worktree's dev server)
// For each case (passenger, kind, sky) and moment (s after the command): a fresh page, Math.random seeded, the balloon
// flown, then the page frozen (every timer cleared, rAF and setTimeout made no-ops, every animation paused), 300 ms,
// screenshot A; each flag applied in place on the frozen page (watts-98.md §5), 300 ms, B; removed again, A'.
// Compared on raw RGBA: the count of differing pixels A/B and A/A' (must be 0) and the box they fall in.
import { chromium, firefox } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const [which = 'firefox', dsfS = '2', out = '.'] = process.argv.slice(2);
const dsf = Number(dsfS);
const port = process.env.PORT ?? '5498';
mkdirSync(out, { recursive: true });
const CASES = (process.env.CASES ?? 'human:great:day,goblin:death:day,elf:superb:night').split(',').map((c) => c.split(':'));
const MOMENTS = (process.env.MOMENTS ?? '2.5,7.6,14').split(',').map(Number);
const SC_ALL = '.rig:not(.num-v) :is(.rig-s:not(.rig-lines),.rig-burner,.rig-flc,.rig-clip,.rig-in){will-change:transform}';
const SC_RIG = '.rig:not(.num-v) :is(.rig-burner,.rig-lip,.rig-flc,.rig-clip){will-change:transform}';
const FLAGS = { 'bal-sc': SC_ALL, 'bal-sc:rig': SC_RIG, 'bal-nouse': null };

const browser = await (which === 'firefox' ? firefox : chromium).launch();
const raw = async (png) => (await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
const diff = (a, b) => {
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, max = 0;
  const w = a.info.width;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]), Math.abs(a.data[i + 3] - b.data[i + 3]));
    if (!d) continue;
    n++; max = Math.max(max, d);
    const p = i / 4, x = p % w, y = (p - x) / w;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return n ? `${n} px (max ${max}) in ${x0},${y0}-${x1},${y1}` : '0';
};
let bad = 0;
for (const [who, kind, sky] of CASES) for (const at of MOMENTS) {
  const ctx = await browser.newContext({ viewport: { width: 1728, height: 1080 }, deviceScaleFactor: dsf });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    let s = 98;
    Math.random = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  await page.goto(`http://localhost:${port}/?replay`);
  await page.locator('.wc-app').waitFor();
  await page.evaluate(() => window.__wc.settings.update({ weather: { enabled: true, balloons: true } }));
  await page.locator('.wc-cockpit > .wc-balloons').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(2500);
  await page.locator('.wc-input-field').fill(`#weather balloon as ${who} ${kind}`);
  await page.keyboard.press('Enter');
  await page.locator('.wc-balloon .rig').first().waitFor({ state: 'attached', timeout: 15000 });
  await page.waitForTimeout(at * 1000);
  const info = await page.evaluate((sky) => {
    window.requestAnimationFrame = () => 0;
    window.setTimeout = () => 0;
    window.setInterval = () => 0;
    for (let i = 1; i < 200000; i++) clearTimeout(i);
    for (const a of document.getAnimations()) a.pause();
    const st = document.createElement('style');
    st.textContent = '.wc-game, canvas, .wc-input { visibility: hidden !important } body, .wc-cockpit { background: #223 !important } * { caret-color: transparent !important }';
    document.head.append(st);
    if (sky === 'night') for (const r of document.querySelectorAll('.rig')) r.dataset.sky = 'night';
    const b = document.querySelector('.wc-balloon');
    return { layer: b?.parentElement?.className, tr: b?.style.transform, rigs: document.querySelectorAll('.rig').length, cords: document.querySelectorAll('g.rig-cord').length, uses: document.querySelectorAll('g.rig-cord > use').length, anims: document.getAnimations().length };
  }, sky);
  const shot = async () => { await page.waitForTimeout(300); return raw(await page.screenshot()); };
  await shot(); await page.waitForTimeout(1000); await shot(); // the frozen page settles (the first shot after the freeze differs)
  const A0 = await shot();
  // A restyle of the frozen page by itself (a <style> that matches nothing, put in and taken out): the reference.
  await page.evaluate(() => { const st = document.createElement('style'); st.id = 'pix98b'; st.textContent = '.pix98b-none{color:red}'; document.head.append(st); });
  const D1 = await shot();
  await page.evaluate(() => document.getElementById('pix98b')?.remove());
  let A = await shot();
  const res = [`restyle: A0/D1 ${diff(A0, D1)}, D1/D2 ${diff(D1, A)}`];
  for (const [flag, css] of Object.entries(FLAGS).filter(([f]) => !process.env.ONLY || process.env.ONLY.split(' ').includes(f))) {
    await page.evaluate(([css]) => {
      if (css) { const st = document.createElement('style'); st.id = 'pix98b'; st.textContent = css; document.head.append(st); return; }
      const NS = 'http://www.w3.org/2000/svg';
      const st = document.createElement('style'); st.id = 'pix98b'; st.textContent = '.rig-cord>path{fill:none;stroke-linecap:round}'; document.head.append(st);
      for (const g of document.querySelectorAll('g.rig-cord')) {
        const src = g.querySelector('defs > path');
        for (const u of [...g.querySelectorAll(':scope > use')]) {
          const p = document.createElementNS(NS, 'path');
          p.setAttribute('class', u.getAttribute('class') ?? ''); p.setAttribute('d', src.getAttribute('d') ?? ''); p.dataset.pix98b = '1';
          p.dataset.href = u.getAttribute('href') ?? '';
          u.replaceWith(p);
        }
      }
    }, [css]);
    const B = await shot();
    if (flag === 'bal-sc') writeFileSync(`${out}/${which}-${dsf}-${who}-${at}-A.png`, await sharp(A.data, { raw: A.info }).png().toBuffer());
    await page.evaluate(() => {
      document.getElementById('pix98b')?.remove();
      const NS = 'http://www.w3.org/2000/svg';
      for (const p of [...document.querySelectorAll('path[data-pix98b]')]) {
        const u = document.createElementNS(NS, 'use'); u.setAttribute('href', p.dataset.href); u.setAttribute('class', p.getAttribute('class')); p.replaceWith(u);
      }
    });
    await page.waitForTimeout(Number(process.env.AFTER ?? 0));
    const A2 = await shot();
    const ab = diff(A, B), aa = diff(A, A2);
    if (ab !== '0' || aa !== '0') { bad++; writeFileSync(`${out}/${which}-${dsf}-${who}-${at}-${flag}-B.png`, await sharp(B.data, { raw: B.info }).png().toBuffer()); }
    res.push(`${flag}: A/B ${ab}, A/A' ${aa}`);
    A = A2;
  }
  console.log(`${which} dsf ${dsf} ${who} ${kind} ${sky} @${at}s [${info.layer}; rigs ${info.rigs}, cords ${info.cords}, uses ${info.uses}, anims ${info.anims}] ${res.join(' | ')}`);
  await ctx.close();
}
await browser.close();
console.log(`${which} dsf ${dsf}: ${bad} comparisons not zero`);
