// Pictures of the web client, for the app to be held against:
// node web-pictures.mjs <web address> <folder> [name:password] [width] [height]
// Its game is fake-login.mjs, as play.sh's. The sky stands at `SKY` (a query).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';
const [web, dir, who = '', w = '1716', h = '1056'] = process.argv.slice(2);
const SKY = process.env.SKY ?? 'skyHour=21&skyMonth=5&skyDay=14&skyYear=2973&skyFreeze';
fs.mkdirSync(dir, { recursive: true });
const port = 20000 + Math.floor(Math.random() * 20000);
const srv = spawn('node', [path.join(import.meta.dirname, 'fake-login.mjs'), port, 300], { stdio: 'ignore' });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('page:', e.message));
await page.routeWebSocket(/ws-play/, (ws) => {
  const s = net.connect(port, '127.0.0.1');
  s.on('data', (d) => ws.send(d));
  s.on('close', () => ws.close());
  ws.onMessage((m) => s.write(typeof m === 'string' ? Buffer.from(m) : m));
  ws.onClose(() => s.destroy());
});
const shot = async (name) => {
  await page.screenshot({ path: path.join(dir, `${name}.png`), animations: 'allow' });
  console.log(name);
};
const wait = (ms) => page.waitForTimeout(ms);
try {
  await page.goto(`${web}/?cloudtest&${SKY}`);
  await page.locator('.wc-sm-item.is-sel').waitFor();
  await wait(2500);
  await shot('start-guest');
  if (who) {
    const [name, password] = who.split(':');
    await page.keyboard.press('u');
    await page.locator('input[name=username]').waitFor({ timeout: 8000 });
    await wait(900);
    await page.locator('input[name=username]').fill(name);
    await shot('login');
    await page.locator('input[name=password]').fill(password);
    await page.keyboard.press('Enter');
    await page.locator('.wc-so-name', { hasText: new RegExp(name, 'i') }).waitFor({ timeout: 15000 });
    await wait(3500);
    await shot('start-account');
    for (const [key, name] of [['u', 'account'], ['p', 'profiles'], ['s', 'scripts'], ['a', 'about']]) {
      await page.keyboard.press(key);
      await wait(1500);
      await shot(name);
      await page.keyboard.press('Escape');
      await wait(1200);
    }
  }
  await page.keyboard.press('e');
  await page.locator('.wc-input-field').waitFor();
  await wait(2500);
  for (const t of ['Gittan', 'pw', 'fight', 'e']) {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
    await wait(900);
  }
  await wait(2500);
  await shot('play');
  for (const id of ['profile', 'scripts', 'settings', 'panes', 'exit']) {
    await page.locator(`.wc-mb[data-mb="${id}"]`).hover();
    await wait(500);
    if (id === 'profile') await shot('bar-tip');
    await page.locator(`.wc-mb[data-mb="${id}"]`).click();
    await wait(1200);
    await shot(`bar-${id}`);
    await page.keyboard.press('Escape');
    await wait(600);
  }
} catch (e) {
  await shot('error');
  console.log(e.message);
}
await browser.close();
srv.kill();
process.exit(0);
