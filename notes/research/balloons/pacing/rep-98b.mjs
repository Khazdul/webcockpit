// TRIAL98B M47: is bal-sc's difference in headless Firefox a steady state or a raster artefact of the first change?
// A, then bal-sc on/off three times (B1 A1 B2 A2 B3 A3). node rep-98b.mjs <firefox|chromium> <dsf> [rule=all|rig]
import { chromium, firefox } from '@playwright/test';
import sharp from 'sharp';
const [which = 'firefox', dsfS = '1', rule = 'all'] = process.argv.slice(2);
const CSS = rule === 'rig' ? '.rig:not(.num-v) :is(.rig-burner,.rig-lip,.rig-flc,.rig-clip){will-change:transform}' : '.rig:not(.num-v) :is(.rig-s:not(.rig-lines),.rig-burner,.rig-flc,.rig-clip,.rig-in){will-change:transform}';
const browser = await (which === 'firefox' ? firefox : chromium).launch();
for (const at of [2.5, 7.6]) {
  const ctx = await browser.newContext({ viewport: { width: 1728, height: 1080 }, deviceScaleFactor: Number(dsfS) });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${process.env.PORT ?? 5498}/?replay`);
  await page.locator('.wc-app').waitFor();
  await page.evaluate(() => window.__wc.settings.update({ weather: { enabled: true, balloons: true } }));
  await page.waitForTimeout(2500);
  await page.locator('.wc-input-field').fill('#weather balloon as human great');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000 + at * 1000);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; window.setTimeout = () => 0; window.setInterval = () => 0; for (let i = 1; i < 200000; i++) clearTimeout(i); for (const a of document.getAnimations()) a.pause(); const st = document.createElement('style'); st.textContent = '.wc-game, canvas, .wc-input { visibility: hidden !important } body, .wc-cockpit { background: #223 !important }'; document.head.append(st); });
  const shot = async () => { await page.waitForTimeout(800); return sharp(await page.screenshot()).raw().toBuffer(); };
  await shot();
  const S = { A: await shot() };
  for (let k = 1; k <= 3; k++) {
    await page.evaluate((c) => { const st = document.createElement('style'); st.id = 'x'; st.textContent = c; document.head.append(st); }, CSS);
    S['B' + k] = await shot();
    await page.evaluate(() => document.getElementById('x').remove());
    S['A' + k] = await shot();
  }
  const d = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
  const ks = Object.keys(S);
  const out = [];
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) out.push(`${ks[i]}/${ks[j]} ${d(S[ks[i]], S[ks[j]])}`);
  console.log(`${which} ${dsfS} ${rule} @${at}: ${out.join('  ')}`);
  await ctx.close();
}
await browser.close();
