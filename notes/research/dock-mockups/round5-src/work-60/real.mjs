// node work-60/real.mjs <bg> <tint> <name> : the real client's Light (dev server on 5173, fresh profile), Comm hovered.
import { chromium } from '@playwright/test';
const [bg = 'glass', tint = 'black', name = 'real'] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
await page.goto('http://localhost:5173/?fixture=gmcp-demo.log&speed=0');
await page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' }).first().waitFor({ timeout: 30000 });
await page.evaluate(({ bg, tint }) => window.__wc.settings.update({
  weather: { enabled: true },
  appearance: { bg: '#000000', fg: '#d0d0d0', font: 'hack', size: 17 },
  dockLook: { theme: 'light', color: tint, border: true, background: bg },
}), { bg, tint });
await page.waitForTimeout(1500);
const box = await page.locator('.wc-pane-comm').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + 40);
await page.waitForTimeout(400);
await page.screenshot({ path: `work-60/${name}.png` });
await b.close();
