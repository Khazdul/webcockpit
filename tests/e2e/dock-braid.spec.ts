// Stage 82 part E2 (ADR 0178): Braid on the dark page. A bold two-strand
// braid floats over the game: no rule on the game side, and the surface
// under it is cut to the braid's own contour (the surface's clip), so the
// game shows between its scallops; the strands turn every corner; inside as
// Iron. Border off removes braid and separators, the headings stay.
//
// WC_SHOTS=<dir> saves the stage pictures (docs/stages/img/82-e2-*.png):
// the default (glass), themed, clear, border off, all four docks, the narrow
// input row (the elbow), a warm and a cool tint, the hot edge, and a corner
// at device scale 1 and 2.
import { type Page, expect, test } from '@playwright/test';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';

async function demo(page: Page): Promise<void> {
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
}

/** Every built-in pane on, Group left, Spells top, Comm bottom, the rest right: all four docks. */
async function fourDocks(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const mv = (id: 'group' | 'timers' | 'comm' | 'map' | 'character', dock: 'left' | 'right' | 'top' | 'bottom', size: number): void => {
        for (const k of ['left', 'right', 'top', 'bottom'] as const) {
          const D = d.layout.docks[k];
          for (const l of D.lanes) l.panes = l.panes.filter((p) => p.id !== id);
          D.lanes = D.lanes.filter((l) => l.panes.length > 0);
          D.head = D.head.filter((p) => p.id !== id);
          D.tail = D.tail.filter((p) => p.id !== id);
        }
        d.layout.floating = d.layout.floating.filter((f) => f.id !== id);
        const lanes = d.layout.docks[dock].lanes;
        if (lanes.length) lanes[0]!.panes.push({ id, desired: 12 });
        else lanes.push({ size, panes: [{ id, desired: 12 }] });
      };
      mv('group', 'left', 30);
      mv('timers', 'top', 6);
      mv('comm', 'bottom', 8);
      mv('character', 'right', 34);
      mv('map', 'right', 34);
      for (const id of ['group', 'timers', 'comm', 'character', 'map'] as const) d.panes[id].on = true;
    }),
  );
  await expect(page.locator('.wc-cockpit > .wc-dock')).toHaveCount(4);
}

/** The narrow case: two side docks leave too little room to type; the input row runs on under the right dock (the elbow). */
async function narrow(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      for (const k of ['left', 'right', 'top', 'bottom'] as const) {
        const D = d.layout.docks[k];
        for (const l of D.lanes) l.panes = l.panes.filter((p) => p.id !== 'comm' && p.id !== 'timers');
        D.lanes = D.lanes.filter((l) => l.panes.length > 0);
      }
      d.layout.docks.left.lanes = [{ size: 33, panes: [{ id: 'comm', desired: 12 }] }];
    }),
  );
  await expect.poll(() => page.evaluate(() => window.__wc!.app.cockpit.layout?.inputSpan)).toBe('screen');
}

/** Braid in `color` and `background`, border on, no weather, the black page, Hack 17 (E 10 at dpr 1, as the mock). */
async function braid(page: Page, look: { color?: string; background?: string; border?: boolean } = {}): Promise<void> {
  await page.evaluate(
    (l) =>
      window.__wc!.settings.update({
        weather: { enabled: false },
        appearance: { bg: '#000000', font: 'hack', size: 17 },
        dockLook: { theme: 'braid', color: 'black', border: true, background: 'themed', ...l } as never,
      }),
    look,
  );
  await expect(page.locator('.wc-cockpit[data-dock-theme="braid"]')).toHaveCount(1);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
}

type Rgb = [number, number, number];

/** The device pixels of the CSS box `clip` (a screenshot decoded in the page). */
async function devicePixels(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ w: number; h: number; at: (x: number, y: number) => Rgb }> {
  const png = await page.screenshot({ clip });
  const { w, h, data } = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const cv = document.createElement('canvas');
    cv.width = bmp.width;
    cv.height = bmp.height;
    const g = cv.getContext('2d')!;
    g.drawImage(bmp, 0, 0);
    return { w: cv.width, h: cv.height, data: Array.from(g.getImageData(0, 0, cv.width, cv.height).data) };
  }, png.toString('base64'));
  return { w, h, at: (x, y) => [data[(y * w + x) * 4]!, data[(y * w + x) * 4 + 1]!, data[(y * w + x) * 4 + 2]!] };
}

const stripBox = (page: Page, dock: string, side: string) =>
  page.locator(`.wc-dock[data-dock="${dock}"] > .wc-dock-edge[data-side="${side}"]`).first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

test.describe('Braid', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('the braid floats over the game: the surface is cut to its contour, the game shows between its scallops', async ({ page }) => {
    await demo(page);
    // A light tint, so the surface stands apart from the game's black.
    await braid(page, { color: 'blue' });
    await expect.poll(async () => (await stripBox(page, 'right', 'l')).w).toBe(10);
    await page.waitForTimeout(300);
    // The surface's clip follows the contour: many points, not the box less a rectangle.
    const clip = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-surface').evaluate((e) => e.style.clipPath);
    expect(clip).toMatch(/^path\(evenodd, /);
    expect(clip.split('L').length).toBeGreaterThan(500);
    // The braid is drawn: a masked ornament with its period, the arms only carry the line.
    const orn = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-edge > .wc-dock-edge-orn').first().evaluate((e) => {
      const cs = getComputedStyle(e);
      return { mask: cs.maskImage || cs.webkitMaskImage, per: getComputedStyle(e.parentElement!).getPropertyValue('--braid-per') };
    });
    expect(orn.mask).toMatch(/^url\("data:image\/svg\+xml/);
    expect(parseFloat(orn.per)).toBeGreaterThan(30);

    // Across the strip, read from the game: its first px is never the surface (no rule, no paper on the game side);
    // the game shows a px or two in, beside the eyes' middles; and inside the strip the surface shows
    // too, between the strands (cut along the contour, neither the whole strip nor nothing).
    const s = await stripBox(page, 'right', 'l');
    const y0 = Math.round(s.y + 200);
    const col = await devicePixels(page, { x: s.x, y: y0, width: s.w + 4, height: 120 });
    const surface = col.at(s.w + 2, 60);
    expect(surface[2]).toBeGreaterThan(20);
    const dark = (c: Rgb): boolean => c[0] + c[1] + c[2] < 15;
    const isSurface = (c: Rgb): boolean => c.every((v, i) => Math.abs(v - surface[i]!) <= 2);
    let game = 0;
    let paper = 0;
    for (let y = 0; y < col.h; y++) {
      expect(isSurface(col.at(0, y)), `game edge at y ${y0 + y}`).toBe(false);
      if (dark(col.at(1, y))) game++;
      for (let x = 2; x < 7; x++) if (isSurface(col.at(x, y))) paper++;
    }
    expect(game).toBeGreaterThan(10);
    expect(paper).toBeGreaterThan(10);
  });

  test('every corner is drawn and the elbow too; clear floats the braid on a halo; border off leaves the headings', async ({ page }) => {
    await demo(page);
    await braid(page);
    await fourDocks(page);
    const joints = page.locator('.wc-dock > .wc-dock-joint');
    await expect(joints).toHaveCount(4);
    // Cold, a mask can take a frame longer than the elements.
    const masked = (sel: string) => page.locator(sel).evaluateAll((els) => els.length > 0 && els.every((i) => /^url\(/.test(getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage)));
    await expect.poll(() => masked('.wc-dock > .wc-dock-joint > i')).toBe(true);
    const marks = await joints.evaluateAll((els) =>
      els.map((j) => {
        const i = j.querySelector(':scope > i')!;
        const cs = getComputedStyle(i);
        const armOrn = [...j.querySelectorAll('.wc-dock-edge-orn')].map((o) => getComputedStyle(o).display);
        const armLine = [...j.querySelectorAll('.wc-dock-edge-line')].map((o) => getComputedStyle(o).display);
        return { corner: (j as HTMLElement).dataset.corner, mask: cs.maskImage || cs.webkitMaskImage, transform: cs.transform, armOrn, armLine };
      }),
    );
    for (const m of marks) {
      expect(m.mask, m.corner).toMatch(/^url\(/);
      expect(m.armOrn.every((d) => d === 'none'), m.corner).toBe(true);
      expect(m.armLine.every((d) => d !== 'none'), m.corner).toBe(true);
    }
    // The corners are one drawing, mirrored.
    expect(Object.fromEntries(marks.map((m) => [m.corner, m.transform]))).toEqual({ tl: 'matrix(-1, 0, 0, 1, 0, 0)', tr: 'none', bl: 'matrix(-1, 0, 0, -1, 0, 0)', br: 'matrix(1, 0, 0, -1, 0, 0)' });

    // Scored separators as Iron's.
    const seps = () => page.locator('.wc-dock > .wc-dock-sep').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => getComputedStyle(e).boxShadow));
    const scored = await seps();
    expect(scored.length).toBeGreaterThan(0);
    for (const b of scored) expect(b).toMatch(/0px 1px 0px/);

    // Clear: no surface, the braid on a dark halo; nothing behind a heading.
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await expect(page.locator('.wc-cockpit[data-dock-bg="clear"]')).toHaveCount(1);
    await expect.poll(() => page.locator('.wc-dock[data-dock="right"] > .wc-dock-edge').first().evaluate((e) => getComputedStyle(e).filter)).toMatch(/drop-shadow/);
    expect(await page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t').evaluate((t) => getComputedStyle(t, '::before').display)).toBe('none');

    // Border off: no braid, no corners, no separators, the plain clip; the headings stay.
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed', border: false } }));
    await expect(page.locator('.wc-cockpit[data-dock-border="off"]')).toHaveCount(1);
    expect(await seps()).toEqual([]);
    expect(await page.locator('.wc-dock > :is(.wc-dock-edge, .wc-dock-joint)').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length)).toBe(0);
    for (const c of await page.locator('.wc-dock > .wc-dock-surface').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.clipPath))) expect(c.split('L').length).toBeLessThan(3);
    await expect(page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t')).toBeVisible();

    // The elbow: the narrow case's concave joint gets the elbow drawing.
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: true } }));
    await narrow(page);
    const elbow = page.locator('.wc-dock-joint[data-kind="concave"] > i');
    await expect(elbow).toHaveCount(1);
    await expect.poll(() => masked('.wc-dock-joint[data-kind="concave"] > i')).toBe(true);
    const em = await elbow.evaluate((i) => getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage);
    const cm = marks.find((m) => m.corner === 'tr')!.mask;
    expect(em).toMatch(/^url\(/);
    expect(em).not.toBe(cm);
  });

  test('the edge handle lights its strip and arms in amber', async ({ page }) => {
    await demo(page);
    await braid(page);
    await fourDocks(page);
    const h = page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first();
    const b = (await h.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    const lines = page.locator('.wc-dock .wc-dock-edge[data-hot] > .wc-dock-edge-line');
    await expect.poll(() => lines.count()).toBeGreaterThan(1);
    const accent = await page.evaluate(() => getComputedStyle(document.querySelector('.wc-dock')!).getPropertyValue('--dock-hot').trim());
    expect(accent).not.toBe('');
    for (const [display, shadow] of await lines.evaluateAll((els) => els.map((e) => [getComputedStyle(e).display, getComputedStyle(e).boxShadow]))) {
      expect(display).toBe('block');
      expect(shadow).not.toBe('none');
    }
    await page.mouse.move(700, 450);
    await expect(lines).toHaveCount(0);
  });

  test('Paper keeps the base look: readable, a plain straight cut', async ({ page }) => {
    await demo(page);
    await braid(page);
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000' } }));
    await expect(page.locator('.wc-dock[data-light]').first()).toBeAttached();
    const clip = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-surface').evaluate((e) => e.style.clipPath);
    expect(clip.split('L').length).toBeLessThan(3);
    // The base's line toward the game shows; no braid.
    const line = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-edge > .wc-dock-edge-line').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(line).not.toBe('rgba(0, 0, 0, 0)');
    expect(await page.locator('.wc-dock[data-dock="right"] > .wc-dock-edge > .wc-dock-edge-orn').first().evaluate((e) => getComputedStyle(e).maskImage || 'none')).toBe('none');
    await expect(page.locator('.wc-cockpit > .wc-pane[data-docked][data-titled] .wc-pane-head-t').first()).toBeVisible();
  });
});

test.describe('stage pictures', () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1600, height: 900 } });
  test.skip(!SHOTS, 'WC_SHOTS not set');

  const shot = async (page: Page, name: string, hover?: { x: number; y: number }): Promise<void> => {
    await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
    await page.mouse.move(hover?.x ?? 500, hover?.y ?? 450);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/82-e2-${name}.png` });
  };
  const set = (page: Page, look: object) => page.evaluate((l) => window.__wc!.settings.update({ dockLook: l as never }), look);

  test('Braid: default (glass), themed, clear, border off, all docks, narrow, tints, hot edge', async ({ page }) => {
    test.setTimeout(120_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    await set(page, { theme: 'braid' });
    await shot(page, 'default');
    await set(page, { background: 'themed' });
    await shot(page, 'themed');
    await fourDocks(page);
    await set(page, { background: 'glass' });
    await shot(page, 'all-docks');
    await set(page, { background: 'themed' });
    await shot(page, 'all-docks-themed');
    await set(page, { background: 'clear' });
    await shot(page, 'clear');
    await set(page, { background: 'glass', border: false });
    await shot(page, 'border-off');
    await set(page, { border: true, background: 'themed', color: 'orange' });
    await shot(page, 'tint-orange');
    await set(page, { color: 'blue' });
    await shot(page, 'tint-blue');
    await set(page, { color: 'black' });
    const h = (await page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first().boundingBox())!;
    await shot(page, 'hot-edge', { x: h.x + h.width / 2, y: h.y + h.height / 2 });
    await narrow(page);
    await shot(page, 'narrow');
  });

  for (const dpr of [1, 2]) {
    test(`a corner at device scale ${dpr}`, async ({ browser, baseURL }) => {
      test.skip(test.info().project.name !== 'chromium', 'chromium only');
      const ctx = await browser.newContext({ deviceScaleFactor: dpr, viewport: { width: 1600, height: 900 }, storageState: { cookies: [], origins: [] }, ...(baseURL ? { baseURL } : {}) });
      const page = await ctx.newPage();
      await demo(page);
      await braid(page, { background: 'glass' });
      await fourDocks(page);
      await page.mouse.move(800, 450);
      await page.waitForTimeout(800);
      const j = await page.locator('.wc-dock-joint[data-corner="tr"]').evaluate((e) => {
        const b = e.getBoundingClientRect();
        return { x: b.x, y: b.y };
      });
      await page.screenshot({ path: `${SHOTS}/82-e2-corner-dpr${dpr}.png`, clip: { x: Math.round(j.x) - 110, y: Math.round(j.y) - 50, width: 200, height: 120 } });
      await ctx.close();
    });
  }
});
