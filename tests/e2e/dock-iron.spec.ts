// Stage 82 part B (ADR 0178): Iron, the default dock theme, on the dark
// page; since stage 85 part A the owner's mock 100. The band toward the
// game is the mock's to the pixel (the lamp's glow on the game, a dark
// contour, the lit hairline, a body shaded toward the game and lit toward
// the panes, a dark hairline, the seam), mirrored on the left and top
// docks; the joints are clean mitres (symmetric, no seam along the
// diagonal but the corner's rivet) at device scale 1 and 2. The titles are
// engraved between two rules, with no plate.
//
// WC_SHOTS=<dir> saves the stage pictures (docs/stages/img/82-b-*.png): the
// default (glass), themed, clear, border off, all four docks, the narrow
// input row, a warm and a cool tint, the hot edge, and a joint at device
// scale 1 and 2.
//
// Part F, Paper: the same band in the lantern's Paper metal (an engraved
// contour, a white lip and lit hairline, the body shaded to lit),
// parchment inside, engraved separators, the titles in dark ink. Contrast is read
// from screenshots (82-f-iron-*.png with WC_SHOTS).
import { type Page, expect, test } from '@playwright/test';
import { dprTest, expectDpr } from './dpr';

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
          // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
          D.tracks = D.tracks.flatMap((t) => {
            const items = t.items.flatMap((i): typeof t.items => {
              if (!('parts' in i)) return [i].filter((p) => p.id !== id);
              const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== id) })).filter((q) => q.panes.length > 0);
              return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
            });
            return items.length > 0 ? [{ ...t, items }] : [];
          });
        }
        d.layout.floating = d.layout.floating.filter((f) => f.id !== id);
        const tracks = d.layout.docks[dock].tracks;
        if (tracks.length) tracks[0]!.items.push({ id, desired: 12 });
        else tracks.push({ size, items: [{ id, desired: 12 }] });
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

/** Iron, Plain, themed, border on, no weather, the black page, the new user's Hack 17 (a 10 × 19 cell, E 10 at dpr 1, as the mock): the reference state. */
async function reference(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.__wc!.settings.update({
      weather: { enabled: false },
      appearance: { bg: '#000000', font: 'hack', size: 17 },
      dockLook: { theme: 'iron', color: 'black', border: true, background: 'themed' },
    }),
  );
  await expect(page.locator('.wc-cockpit[data-dock-theme="iron"][data-dock-bg="themed"][data-dock-border="on"]')).toHaveCount(1);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
}

type Rgb = [number, number, number];

/** The device pixels of the CSS box `clip` (a screenshot decoded in the page): `at(x, y)` in device px from its corner. */
async function devicePixels(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ w: number; h: number; at: (x: number, y: number) => Rgb }> {
  const png = await page.screenshot({ clip }).catch(async () => {
    await page.waitForTimeout(200);
    return page.screenshot({ clip });
  });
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
  return {
    w,
    h,
    at: (x, y) => {
      const i = (y * w + x) * 4;
      return [data[i]!, data[i + 1]!, data[i + 2]!];
    },
  };
}

const hex = (c: Rgb): string => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const close = (a: Rgb, b: Rgb, eps: number): boolean => a.every((v, i) => Math.abs(v - b[i]!) <= eps);
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

/** The box of a dock's edge strip on `side` (the dock's own side), CSS px. */
const stripBox = (page: Page, dock: string, side: string) =>
  page.locator(`.wc-dock[data-dock="${dock}"] > .wc-dock-edge[data-side="${side}"]`).first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

test.describe('Iron', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test("the band is mock 100's to the pixel: the right dock's edge read from the game, and mirrored on the left", async ({ page }) => {
    await demo(page);
    await reference(page);
    // The default layout: the right dock alone (the mock's reference shot).
    // E 10 once the font has been applied and the frame laid out again.
    await expect.poll(async () => (await stripBox(page, 'right', 'l')).w).toBe(10);
    await page.waitForTimeout(300);
    const s = await stripBox(page, 'right', 'l');
    const y = Math.round(s.y + s.h * 0.6);
    const row = await devicePixels(page, { x: s.x - 2, y, width: s.w + 4, height: 1 });
    const got = Array.from({ length: row.w }, (_, i) => row.at(i, 0));
    // From the game (stage 85, mock 100, read from its picture at the same place): two px of the game, two free
    // px, the lamp's glow on the game, the dark contour, the lit hairline, the body (shaded toward the game, lit
    // toward the panes), the dark hairline, the seam; then the surface.
    // The body's middle px is the turn from shade to light: between the two (the browsers blend it apart).
    const want = ['#000000', '#000000', '#000000', '#000000', '#231c13', '#000000', '#444444', '#1e1e1e', '', '#343434', '#090909', '#000000'];
    // ±2: Firefox rounds the mixes a level apart.
    want.forEach((w, i) => w && expect(close(got[i]!, rgb(w), 2), `px ${i}: ${got.map(hex).join(' ')}`).toBe(true));
    expect(got[8]![0] > got[7]![0] && got[8]![0] < got[9]![0], `the body's middle: ${got.map(hex).join(' ')}`).toBe(true);
    // The glow is the lamp's: warm.
    expect(got[4]![0]).toBeGreaterThan(got[4]![2] + 8);

    // The left dock's strip, read from the game leftward: the same band with its hairlines swapped
    // (the light from the screen's top left lights the pane side there); the body's game side stays the darker.
    await fourDocks(page);
    await expect.poll(async () => (await stripBox(page, 'left', 'r')).w).toBe(10);
    await page.waitForTimeout(300);
    const l = await stripBox(page, 'left', 'r');
    const ly = Math.round(l.y + l.h * 0.6);
    const lrow = await devicePixels(page, { x: l.x, y: ly, width: l.w, height: 1 });
    const lgot = Array.from({ length: lrow.w }, (_, i) => lrow.at(lrow.w - 1 - i, 0));
    const lwant = ['#000000', '#000000', '#231c13', '#000000', '#090909', '#1e1e1e', '', '#343434', '#444444', '#000000'];
    lwant.forEach((w, i) => w && expect(close(lgot[i]!, rgb(w), 3), `left px ${i}: ${lgot.map(hex).join(' ')}`).toBe(true));
    expect(lgot[6]![0] > lgot[5]![0] && lgot[6]![0] < lgot[7]![0], `the left body's middle: ${lgot.map(hex).join(' ')}`).toBe(true);
  });

  test('clear keeps the band without its shadow; border off removes band, joints and separators, the headings stay', async ({ page }) => {
    await demo(page);
    await reference(page);
    await fourDocks(page);
    const seps = () => page.locator('.wc-dock > .wc-dock-sep').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => getComputedStyle(e).boxShadow));
    // Scored separators: a dark line with a lit lip under it.
    const scored = await seps();
    expect(scored.length).toBeGreaterThan(0);
    for (const b of scored) expect(b).toMatch(/0px 1px 0px/);
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await expect(page.locator('.wc-cockpit[data-dock-bg="clear"]')).toHaveCount(1);
    // Clear has no surface and no light spot; the title keeps its rules (stage 85).
    expect(await page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t').evaluate((t) => getComputedStyle(t, '::before').backgroundImage)).toContain('linear-gradient');
    expect(await page.locator('.wc-pane[data-pane="map"]').evaluate((p) => getComputedStyle(p, '::before').content)).toBe('none');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed', border: false } }));
    await expect(page.locator('.wc-cockpit[data-dock-border="off"]')).toHaveCount(1);
    expect(await seps()).toEqual([]);
    expect(await page.locator('.wc-dock > :is(.wc-dock-edge, .wc-dock-joint)').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length)).toBe(0);
    await expect(page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t')).toBeVisible();
  });

  test("a heading's title is engraved between two tapering rules inside its row and its pane, no plate; a light spot under it (stage 85)", async ({ page }) => {
    await demo(page);
    await reference(page);
    await fourDocks(page);
    const heads = await page.locator('.wc-cockpit > .wc-pane[data-docked][data-titled]').evaluateAll((ps) =>
      ps.map((p) => {
        const t = p.querySelector('.wc-pane-head-t')!;
        const head = p.querySelector('.wc-pane-head')!.getBoundingClientRect();
        const cs = getComputedStyle(t);
        const l = getComputedStyle(t, '::before');
        const r = getComputedStyle(t, '::after');
        const b = t.getBoundingClientRect();
        const pr = p.getBoundingClientRect();
        return {
          id: (p as HTMLElement).dataset.pane!,
          pane: [pr.left, pr.right],
          head: [head.top, head.bottom],
          box: [b.left, b.right, b.top, b.bottom],
          title: { img: cs.backgroundImage, color: cs.backgroundColor, shadow: cs.textShadow },
          rules: [l, r].map((x) => ({ img: x.backgroundImage, clip: x.clipPath, w: parseFloat(x.width), h: parseFloat(x.height) })),
          spot: getComputedStyle(p, '::before').backgroundImage,
          text: t.textContent,
        };
      }),
    );
    expect(heads.length).toBeGreaterThan(3);
    for (const g of heads) {
      const [l, r, top, bottom] = g.box as [number, number, number, number];
      // Inside the pane, the left rule 3 px in; inside the row.
      expect(l - g.pane[0]!, g.id).toBeCloseTo(3, 1);
      expect(r, g.id).toBeLessThanOrEqual(g.pane[1]! - 1);
      expect(top, g.id).toBeGreaterThanOrEqual(g.head[0]! - 0.01);
      expect(bottom, g.id).toBeLessThanOrEqual(g.head[1]! + 0.01);
      expect(g.head[1]! - g.head[0]!, g.id).toBeCloseTo(19, 1);
      // No plate: nothing behind the title; engraved (its shadows dark), no glow of the lamp.
      expect(g.title.img, g.id).toBe('none');
      expect(g.title.color, g.id).toBe('rgba(0, 0, 0, 0)');
      for (const part of g.title.shadow.split(/,(?![^(]*\))/)) if (!/ 0px$/.test(part.trim())) expect(part, g.id).toMatch(/rgba\(0, 0, 0/);
      // Two forged rules, 3 px high, tapering away from the title (clipped to a point); the left one short.
      for (const x of g.rules) {
        expect(x.img, g.id).toMatch(/^linear-gradient\(/);
        expect(x.clip, g.id).toMatch(/^polygon\(/);
        expect(x.h, g.id).toBe(3);
      }
      expect(g.rules[0]!.w, g.id).toBe(7);
      expect(g.rules[1]!.w, g.id).toBeGreaterThan(0);
      expect(g.rules[1]!.w, g.id).toBeLessThanOrEqual(24);
      // The light spot hanging from the row's top, behind the content.
      expect(g.spot, g.id).toMatch(/^radial-gradient\(/);
      expect(g.text, g.id).not.toBe('');
    }
  });

  test('the edge handle lights its strip and arms in amber', async ({ page }) => {
    await demo(page);
    await reference(page);
    await fourDocks(page);
    const h = page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first();
    const b = (await h.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    const lines = page.locator('.wc-dock .wc-dock-edge[data-hot] > .wc-dock-edge-line');
    await expect.poll(() => lines.count()).toBeGreaterThan(1);
    const shown = await lines.evaluateAll((els) => els.map((e) => [getComputedStyle(e).display, getComputedStyle(e).backgroundColor]));
    for (const [display, bg] of shown) {
      expect(display).toBe('block');
      expect(bg).not.toBe('rgba(0, 0, 0, 0)');
    }
    // Not hot: no line.
    await page.mouse.move(700, 450);
    await expect(lines).toHaveCount(0);
  });
});

/** The device pixels of a joint box: `m[y][x]` as grey levels, the box `n` × `n`. */
async function joint(page: Page, corner: string): Promise<{ n: number; m: number[][]; rivet: [number, number] }> {
  const r = await page.locator(`.wc-dock-joint[data-corner="${corner}"]`).evaluate((e) => {
    const b = e.getBoundingClientRect();
    // The corner's rivet (stage 85): the joint's `i::before`, its extent along x from the box's corner.
    const cs = getComputedStyle(e.querySelector(':scope > i')!, '::before');
    const rl = parseFloat(cs.left), rw = parseFloat(cs.width);
    const rx = Number.isNaN(rl) ? b.width - parseFloat(cs.right) - rw : rl;
    return { x: b.x, y: b.y, w: b.width, h: b.height, dpr: devicePixelRatio, rivet: [rx, rx + rw] };
  });
  // A clip on whole CSS px round the box (a screenshot's clip is rounded), the box found in it by device px.
  const clip = { x: Math.floor(r.x) - 1, y: Math.floor(r.y) - 1, width: Math.ceil(r.w) + 3, height: Math.ceil(r.h) + 3 };
  const d = await devicePixels(page, clip);
  const ox = Math.round((r.x - clip.x) * r.dpr);
  const oy = Math.round((r.y - clip.y) * r.dpr);
  const n = Math.round(r.w * r.dpr);
  expect(Math.round(r.h * r.dpr)).toBe(n);
  const m = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => d.at(ox + x, oy + y).reduce((a, v) => a + v, 0) / 3));
  return { n, m, rivet: [Math.floor(r.rivet[0]! * r.dpr) - 1, Math.ceil(r.rivet[1]! * r.dpr) + 1] };
}

for (const dpr of [1, 2]) {
  dprTest.describe(`Iron's joints at device scale ${dpr}`, () => {
    dprTest.use({ dpr });

    dprTest('the mitres are symmetric and have no seam along the diagonal', async ({ dprPage: page }) => {
      await page.setViewportSize({ width: 1600, height: 900 });
      await demo(page);
      await expectDpr(page, dpr);
      await reference(page);
      await fourDocks(page);
      // tl and br join two strips of the same profile: the box is symmetric about its diagonal
      // through the frame's corner (tl: the main diagonal; br: the main diagonal too, the corner at its far end).
      for (const corner of ['tl', 'br']) {
        const { n, m, rivet } = await joint(page, corner);
        expect(n).toBeGreaterThan(4);
        // The px past the band show the surface (under the band's shadow): two docks meet there, each lit by
        // its own fall of light (stage 83 part J), so the tolerance is 6 grey levels (a swapped hairline is tens).
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) expect(Math.abs(m[y]![x]! - m[x]![y]!), `${corner} (${x}, ${y}) vs (${y}, ${x})`).toBeLessThanOrEqual(6);
        // No seam: every pixel on the diagonal has the colour of a line it joins, one of its
        // four neighbours (an antialiased cut through two half-covered arms leaves it darker than all).
        // The corner's rivet sits on the diagonal, where the band's middles cross (stage 85): not a line.
        for (let i = 0; i < n; i++) {
          if (i >= rivet[0] && i < rivet[1]) continue;
          const d = m[i]![i]!;
          const nb = [m[i]![i + 1], m[i + 1]?.[i], m[i]![i - 1], m[i - 1]?.[i]].filter((v): v is number => v !== undefined);
          expect(Math.min(...nb.map((v) => Math.abs(v - d))), `${corner} diagonal ${i}: ${d} vs ${nb.join('/')}`).toBeLessThanOrEqual(3);
        }
      }
    });
  });
}

test.describe('stage pictures', () => {
  // The current defaults (a new profile), as the owner sees them.
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1600, height: 900 } });
  test.skip(!SHOTS, 'WC_SHOTS not set');

  const shot = async (page: Page, name: string, hover?: { x: number; y: number }): Promise<void> => {
    await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
    await page.mouse.move(hover?.x ?? 500, hover?.y ?? 450);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/82-b-${name}.png` });
  };

  test('Iron: default (glass), themed, clear, border off, all docks, narrow, tints, hot edge', async ({ page }) => {
    test.setTimeout(120_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    await shot(page, 'default');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed' } }));
    await shot(page, 'themed');
    await fourDocks(page);
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass' } }));
    await shot(page, 'all-docks');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed' } }));
    await shot(page, 'all-docks-themed');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await shot(page, 'clear');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass', border: false } }));
    await shot(page, 'border-off');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: true, background: 'themed', color: 'orange' } }));
    await shot(page, 'tint-orange');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'blue' } }));
    await shot(page, 'tint-blue');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'black' } }));
    const h = (await page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first().boundingBox())!;
    await shot(page, 'hot-edge', { x: h.x + h.width / 2, y: h.y + h.height / 2 });
    // The narrow case: two side docks leave too little room to type; the input row runs on under the right dock.
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.evaluate(() =>
      window.__wc!.settings.update((d) => {
        for (const k of ['left', 'right', 'top', 'bottom'] as const) {
          const D = d.layout.docks[k];
          // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
          D.tracks = D.tracks.flatMap((t) => {
            const items = t.items.flatMap((i): typeof t.items => {
              if (!('parts' in i)) return [i].filter((p) => p.id !== 'comm' && p.id !== 'timers');
              const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'comm' && p.id !== 'timers') })).filter((q) => q.panes.length > 0);
              return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
            });
            return items.length > 0 ? [{ ...t, items }] : [];
          });
        }
        d.layout.docks.left.tracks = [{ size: 33, items: [{ id: 'comm', desired: 12 }] }];
      }),
    );
    await expect.poll(() => page.evaluate(() => window.__wc!.app.cockpit.layout?.inputSpan)).toBe('screen');
    await shot(page, 'narrow');
  });

  for (const dpr of [1, 2]) {
    test(`a joint at device scale ${dpr}`, async ({ browser, baseURL }) => {
      test.skip(test.info().project.name !== 'chromium', 'chromium only');
      const ctx = await browser.newContext({ deviceScaleFactor: dpr, viewport: { width: 1600, height: 900 }, storageState: { cookies: [], origins: [] }, ...(baseURL ? { baseURL } : {}) });
      const page = await ctx.newPage();
      await demo(page);
      await reference(page);
      await fourDocks(page);
      await page.mouse.move(800, 450);
      await page.waitForTimeout(500);
      const j = await page.locator('.wc-dock-joint[data-corner="tl"]').evaluate((e) => {
        const b = e.getBoundingClientRect();
        return { x: b.x, y: b.y };
      });
      await page.screenshot({ path: `${SHOTS}/82-b-joint-dpr${dpr}.png`, clip: { x: Math.round(j.x) - 90, y: Math.round(j.y) - 50, width: 200, height: 120 } });
      await ctx.close();
    });
  }
});

/** Paper `#f4ecd8`, no weather, the four docks; one pane (UI) floating over the game, as the lantern to compare with. */
async function paper(page: Page, look: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(
    (l) =>
      window.__wc!.settings.update({
        weather: { enabled: false },
        appearance: { bg: '#f4ecd8', fg: '#000000', font: 'hack', size: 17 },
        dockLook: { theme: 'iron', color: 'black', border: true, background: 'glass', ...l },
      }),
    look,
  );
  await expect(page.locator('.wc-cockpit[data-dock-theme="iron"] > .wc-dock[data-light]').first()).toBeAttached();
}

async function floatUi(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      for (const k of ['left', 'right', 'top', 'bottom'] as const) {
        const D = d.layout.docks[k];
        // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
        D.tracks = D.tracks.flatMap((t) => {
          const items = t.items.flatMap((i): typeof t.items => {
            if (!('parts' in i)) return [i].filter((p) => p.id !== 'ui');
            const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'ui') })).filter((q) => q.panes.length > 0);
            return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
          });
          return items.length > 0 ? [{ ...t, items }] : [];
        });
      }
      d.layout.floating = d.layout.floating.filter((f) => f.id !== 'ui');
      d.layout.floating.push({ id: 'ui', x: 70, y: 12, w: 36, h: 9 });
      d.panes.ui.on = true;
      // Framed (a new profile's UI pane is borderless): the lantern on Paper.
      d.panes.ui.border = true;
    }),
  );
  await expect(page.locator('.wc-pane[data-pane="ui"][data-framed][data-light]')).toHaveCount(1);
}

const lum = (c: Rgb): number => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const ratio = (a: Rgb, b: Rgb): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

test.describe('Iron on Paper', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test("a heading's ink reads against the parchment (≥ 4.5), in glass and themed", async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    for (const bg of ['glass', 'themed'] as const) {
      await paper(page, { background: bg });
      await expect(page.locator(`.wc-cockpit[data-dock-bg="${bg}"]`)).toHaveCount(1);
      await page.mouse.move(800, 450);
      await page.waitForTimeout(300);
      for (const id of ['group', 'comm', 'character', 'timers', 'map']) {
        const t = await page.locator(`.wc-pane[data-pane="${id}"] .wc-pane-head-t`).evaluate((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height, ink: getComputedStyle(e).color };
        });
        // What lies behind the title: the parchment and its light spot (stage 85: no plate), read from the
        // screen 3 px in from the title box's edges, on the line above the glyphs and the rules.
        const row = await devicePixels(page, { x: Math.round(t.x) + 3, y: Math.round(t.y) + 3, width: Math.round(t.w) - 6, height: 1 });
        const ink = await page.evaluate((c) => {
          const cv = document.createElement('canvas');
          cv.width = cv.height = 1;
          const g = cv.getContext('2d')!;
          g.fillStyle = c;
          g.fillRect(0, 0, 1, 1);
          return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
        }, t.ink);
        // The background is the row's top line (above the glyphs).
        const bgs = Array.from({ length: row.w }, (_, x) => row.at(x, 0));
        const worst = Math.min(...bgs.map((b) => ratio(ink as Rgb, b)));
        // Without the plate the ink stands on the parchment again, as before stage 83 part J.
        expect(worst, `${bg} ${id} ink ${t.ink} bg ${hex(bgs[0]!)}`).toBeGreaterThanOrEqual(4.5);
        // Dark ink on a light sheet.
        expect(lum(ink as Rgb)).toBeLessThan(0.1);
      }
    }
  });

  test('the band is light metal with an engraved contour, a white lip, a white lit hairline and a shaded-to-lit body; separators are quiet', async ({ page }) => {
    await demo(page);
    await paper(page, { background: 'themed' });
    await fourDocks(page);
    await expect.poll(async () => (await stripBox(page, 'right', 'l')).w).toBe(10);
    await page.mouse.move(800, 450);
    await page.waitForTimeout(300);
    const s = await stripBox(page, 'right', 'l');
    const row = await devicePixels(page, { x: s.x, y: Math.round(s.y + s.h * 0.6), width: s.w + 4, height: 1 });
    const g = Array.from({ length: row.w }, (_, i) => row.at(i, 0));
    // From the game (stage 85): 2 free px (the page), the white lip (the dark page's glow), contour, lit hairline,
    // the body (shaded, its middle, lit), dark hairline, the seam, the surface.
    const [page0, , glow, c1, lit, bodyG, , bodyP, dark, c2] = g as Rgb[];
    expect(lum(glow!), g.map(hex).join(' ')).toBeGreaterThan(lum(page0!));
    const surface = g[g.length - 1]!;
    const L = (c: Rgb) => lum(c);
    expect(L(c1!), g.map(hex).join(' ')).toBeLessThan(0.05);
    // The pane-side contour a softer shadow than the engraved outer one, still darker than the shadowed hairline.
    expect(L(c2!), g.map(hex).join(' ')).toBeGreaterThan(L(c1!));
    expect(L(c2!), g.map(hex).join(' ')).toBeLessThan(L(dark!));
    // The metal is mid-light: well darker than the page, well lighter than the contours.
    expect(L(bodyG!)).toBeGreaterThan(0.15);
    expect(L(bodyP!)).toBeLessThan(L(page0!) * 0.8);
    // Shaded toward the game, lit toward the panes; the lit hairline the lightest stripe, the dark one below the body.
    expect(L(bodyP!)).toBeGreaterThan(L(bodyG!) * 1.08);
    expect(L(lit!)).toBeGreaterThan(L(bodyP!));
    expect(L(dark!)).toBeLessThan(L(bodyG!));
    // Plain on Paper is brass: warm.
    expect(bodyG![0]).toBeGreaterThan(bodyG![2]! + 10);
    // The edge is visible against the surface, the surface still light.
    expect(ratio(c1!, surface)).toBeGreaterThan(7);
    expect(L(surface)).toBeGreaterThan(0.7);

    // A separator: an engraved line that is visible but quiet against the sheet.
    const sep = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-sep').first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width };
    });
    const col = await devicePixels(page, { x: Math.round(sep.x + sep.w / 2), y: Math.round(sep.y) - 3, width: 1, height: 7 });
    const cut = col.at(0, 3);
    const above = col.at(0, 0);
    const lip = col.at(0, 4);
    const r = ratio(cut, above);
    expect(r, `sep ${hex(cut)} on ${hex(above)}`).toBeGreaterThan(1.15);
    expect(r, `sep ${hex(cut)} on ${hex(above)}`).toBeLessThan(2.2);
    expect(L(lip)).toBeGreaterThanOrEqual(L(above) - 0.01);
  });

  test('clear has no shadow and keeps the rules; border off removes band and separators; the dark page is unchanged', async ({ page }) => {
    await demo(page);
    await paper(page, { background: 'clear' });
    await fourDocks(page);
    const t = page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t');
    // The title keeps its rules (the lantern's Paper metal) with and without a surface; no pool of light.
    expect(await t.evaluate((e) => getComputedStyle(e, '::before').backgroundImage)).toMatch(/^linear-gradient\(/);
    await paper(page, { background: 'themed' });
    expect(await t.evaluate((e) => getComputedStyle(e, '::before').backgroundImage)).toMatch(/^linear-gradient\(/);
    await paper(page, { border: false });
    await expect(page.locator('.wc-cockpit[data-dock-border="off"]')).toHaveCount(1);
    expect(await page.locator('.wc-dock > :is(.wc-dock-edge, .wc-dock-joint, .wc-dock-sep)').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length)).toBe(0);
    await expect(t).toBeVisible();
  });
});

test.describe('stage pictures, Paper', () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1600, height: 900 } });
  test.skip(!SHOTS, 'WC_SHOTS not set');

  const shot = async (page: Page, name: string): Promise<void> => {
    await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
    await page.mouse.move(500, 450);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/82-f-iron-${name}.png` });
  };

  test('Iron on Paper: default (glass), themed, clear, border off, all docks, tints; a floating lantern beside', async ({ page }) => {
    test.setTimeout(120_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    // The new user's defaults on Paper (weather as it comes).
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000' } }));
    await floatUi(page);
    await shot(page, 'default');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed' } }));
    await shot(page, 'themed');
    await fourDocks(page);
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass' } }));
    await shot(page, 'all-docks');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed' } }));
    await shot(page, 'all-docks-themed');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await shot(page, 'clear');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass', border: false } }));
    await shot(page, 'border-off');
    await page.evaluate(() => window.__wc!.settings.update((d) => {
        d.dockLook = { ...d.dockLook, border: true, background: 'themed', color: 'orange' };
        d.panes.ui.color = 'orange';
      }));
    await shot(page, 'tint-orange');
    await page.evaluate(() => window.__wc!.settings.update((d) => {
        d.dockLook = { ...d.dockLook, color: 'blue' };
        d.panes.ui.color = 'blue';
      }));
    await shot(page, 'tint-blue');
  });
});
