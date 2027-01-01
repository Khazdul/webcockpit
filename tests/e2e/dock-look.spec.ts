// Stage 82 part A3 (ADR 0178): the docks as one unit in the DOM, in the
// plain base look. The edge strips lie against the game and the input row,
// a dock's surface runs to the screen's edges, the glass blur is on the
// docks' surfaces only (one per dock, never on a docked pane), a float
// keeps its lantern frame, dragging a pane out and back in switches its
// chrome, the border moves nothing, and on Paper a heading reads against
// the dock.
//
// WC_SHOTS=<dir> saves the stage pictures (docs/stages/img/82-a3-*.png):
// the default layout, all four docks, Paper, border off and clear.
import { type Page, expect, test } from '@playwright/test';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';

type Box = { x: number; y: number; w: number; h: number };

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

const rectOf = (page: Page, sel: string) =>
  page.locator(sel).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

const near = (a: number, b: number, eps = 0.6): boolean => Math.abs(a - b) <= eps;

/** The colour `css` paints as sRGB 0–255, alpha 0–1 (a 1 × 1 canvas: every syntax the browser knows). */
async function rgba(page: Page, css: string): Promise<[number, number, number, number]> {
  return page.evaluate((c) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, 1, 1);
    g.fillStyle = c;
    g.fillRect(0, 0, 1, 1);
    const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data;
    return [r!, gr!, b!, a! / 255] as [number, number, number, number];
  }, css);
}

function contrast(a: readonly number[], b: readonly number[]): number {
  const lum = (c: readonly number[]) => {
    const f = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** `top` over `under` (both rgba, alpha 0–1). */
const over = (top: readonly number[], under: readonly number[]): number[] =>
  [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!));

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS || test.info().project.name !== 'chromium') return;
  await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
  await page.mouse.move(500, 450);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/82-a3-${name}.png` });
}

test.describe('the docks as one unit', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('strips lie against the game and the input row; surfaces run to the screen edges; the joints mitre', async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    const game = await rectOf(page, '.wc-game');
    const input = await rectOf(page, '.wc-input-slot');
    const cockpit = await rectOf(page, '.wc-cockpit');
    const edges = await page.locator('.wc-dock > .wc-dock-edge').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        const d = (e as HTMLElement).dataset;
        return { side: d.side!, toward: d.toward!, x: r.x, y: r.y, w: r.width, h: r.height };
      }),
    );
    expect(edges.length).toBeGreaterThanOrEqual(4);
    for (const e of edges) {
      const to: Box = e.toward === 'input' ? input : game;
      if (e.side === 'l') expect(near(e.x, to.x + to.w), JSON.stringify(e)).toBe(true);
      if (e.side === 'r') expect(near(e.x + e.w, to.x), JSON.stringify(e)).toBe(true);
      if (e.side === 'b') expect(near(e.y + e.h, to.y), JSON.stringify(e)).toBe(true);
      if (e.side === 't') expect(near(e.y, to.y + to.h), JSON.stringify(e)).toBe(true);
      // One thickness everywhere.
      expect(near(e.side === 'l' || e.side === 'r' ? e.w : e.h, edges[0]!.side === 'l' || edges[0]!.side === 'r' ? edges[0]!.w : edges[0]!.h)).toBe(true);
    }
    // Four convex joints round the game and the input row, two arms each.
    const joints = await page.locator('.wc-dock > .wc-dock-joint').evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.corner, e.querySelectorAll(':scope > .wc-dock-arm').length]));
    expect(joints.map((j) => j[0]).sort()).toEqual(['bl', 'br', 'tl', 'tr']);
    for (const j of joints) expect(j[1]).toBe(2);
    // Every dock's surface reaches the cockpit's edge on its screen sides.
    const docks = await page.locator('.wc-cockpit > .wc-dock').evaluateAll((els) =>
      els.map((e) => {
        const s = e.querySelector(':scope > .wc-dock-surface')!.getBoundingClientRect();
        return { screen: (e as HTMLElement).dataset.screen!.split(' '), x: s.x, y: s.y, w: s.width, h: s.height };
      }),
    );
    for (const d of docks) {
      if (d.screen.includes('t')) expect(near(d.y, cockpit.y)).toBe(true);
      if (d.screen.includes('l')) expect(near(d.x, cockpit.x)).toBe(true);
      if (d.screen.includes('r')) expect(near(d.x + d.w, cockpit.x + cockpit.w)).toBe(true);
      if (d.screen.includes('b')) expect(near(d.y + d.h, cockpit.y + cockpit.h)).toBe(true);
    }
  });

  test('the glass blur is on the docks only: one per dock with the weather on, none on a docked pane', async ({ page, browserName }) => {
    await demo(page);
    await fourDocks(page);
    await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true }, dockLook: { background: 'glass' } }));
    await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
    const filters = () =>
      page.evaluate(() => {
        // A backdrop filter on something that is drawn (a box of a hidden element computes one but paints nothing).
        const has = (el: Element, pseudo?: string) => {
          const f = getComputedStyle(el, pseudo).backdropFilter;
          return !!f && f !== 'none' && el.getClientRects().length > 0;
        };
        const panes = [...document.querySelectorAll('.wc-cockpit > .wc-pane[data-docked]')];
        return {
          // The pane and its chrome (what the content draws inside itself, a loading card, is its own).
          panes: panes.flatMap((p) => [p, ...p.querySelectorAll(':scope > :not(.wc-pane-content), :scope > :not(.wc-pane-content) *')].filter((c) => has(c)).map((c) => `${(p as HTMLElement).dataset.pane}: ${c.className}`)),
          docked: panes.length,
          surfaces: [...document.querySelectorAll('.wc-dock')].map((d) => [...d.querySelectorAll('*')].filter((c) => has(c)).map((c) => c.className)),
          flat: document.querySelector('.wc-cockpit')!.hasAttribute('data-weather-flat'),
        };
      });
    const f = await filters();
    expect(f.docked).toBeGreaterThan(3);
    expect(f.panes).toEqual([]);
    if (browserName === 'chromium' && !f.flat) expect(f.surfaces).toEqual([['wc-dock-surface'], ['wc-dock-surface'], ['wc-dock-surface'], ['wc-dock-surface']]);
    else expect(f.surfaces.flat()).toEqual([]);
    // Nothing on a dock or the cockpit that makes it a backdrop root.
    const roots = await page.evaluate(() =>
      [document.querySelector('.wc-cockpit')!, ...document.querySelectorAll('.wc-dock')].map((el) => {
        const cs = getComputedStyle(el);
        return [cs.filter, cs.opacity, cs.transform, cs.willChange, cs.mask || 'none', cs.clipPath];
      }),
    );
    for (const r of roots) expect(r).toEqual(['none', '1', 'none', 'auto', r[4] === '' ? '' : 'none', 'none']);
    // Clear: no surface at all.
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await expect(page.locator('.wc-cockpit[data-dock-bg="clear"]')).toHaveCount(1);
    expect(await page.locator('.wc-dock-surface').evaluateAll((els) => els.map((e) => getComputedStyle(e).display))).toEqual(['none', 'none', 'none', 'none']);
  });

  test('a float keeps its lantern; dragging a pane out and in again switches its chrome', async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    const group = page.locator('.wc-pane[data-pane="group"]');
    await expect(group).toHaveAttribute('data-docked', '');
    await expect(group).toHaveAttribute('data-titled', '');
    await expect(group).not.toHaveAttribute('data-framed');
    // Docked: no rim, no frame, a heading with the title.
    expect(await group.locator('.wc-pane-rim').evaluate((e) => getComputedStyle(e).display)).toBe('none');
    expect(await group.locator('.wc-pane-frame').evaluate((e) => getComputedStyle(e).display)).toBe('none');
    await expect(group.locator('.wc-pane-head-t')).toHaveText('Group');
    // Out by its heading, over the game.
    const g = await rectOf(page, '.wc-pane[data-pane="group"]');
    const game = await rectOf(page, '.wc-game');
    await page.mouse.move(g.x + 40, g.y + 5);
    await page.mouse.down();
    await page.mouse.move(game.x + game.w / 2, game.y + game.h / 2, { steps: 10 });
    await page.mouse.up();
    await expect(group).toHaveAttribute('data-floating', '');
    await expect(group).toHaveAttribute('data-framed', '');
    await expect(group).not.toHaveAttribute('data-docked');
    expect(await group.locator('.wc-pane-rim').evaluate((e) => getComputedStyle(e).display)).not.toBe('none');
    expect(await group.locator('.wc-pane-head').evaluate((e) => getComputedStyle(e).display)).toBe('none');
    // Its own look buttons are back on hover.
    await group.hover();
    await expect(group.locator('.wc-pane-btn-color')).toBeVisible();
    // In again: onto the left screen edge.
    const f = await rectOf(page, '.wc-pane[data-pane="group"]');
    const cockpit = await rectOf(page, '.wc-cockpit');
    await page.mouse.move(f.x + 60, f.y + 5);
    await page.mouse.down();
    await page.mouse.move(cockpit.x + 4, cockpit.y + cockpit.h / 3, { steps: 10 });
    await page.mouse.up();
    await expect(group).toHaveAttribute('data-docked', '');
    await expect(group).not.toHaveAttribute('data-framed');
    await group.hover();
    await expect(group.locator('.wc-pane-btn-color')).toBeHidden();
    await expect(group.locator('.wc-pane-btn-gear')).toBeVisible();
  });

  test('the border moves nothing: the game keeps its rect with the border on and off', async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    const before = await rectOf(page, '.wc-game');
    const panes = await page.locator('.wc-pane[data-docked]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: false } }));
    await expect(page.locator('.wc-cockpit[data-dock-border="off"]')).toHaveCount(1);
    expect(await rectOf(page, '.wc-game')).toEqual(before);
    expect(await page.locator('.wc-pane[data-docked]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))).toEqual(panes);
    // No edge, no joints, no separators; the headings stay.
    expect(await page.locator('.wc-dock > :is(.wc-dock-edge, .wc-dock-joint, .wc-dock-sep)').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length)).toBe(0);
    await expect(page.locator('.wc-pane[data-pane="group"] .wc-pane-head-t')).toBeVisible();
  });

  test('on Paper a heading reads against the dock, in glass and themed', async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000' }, weather: { enabled: false } }));
    await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
    for (const bg of ['glass', 'themed'] as const) {
      await page.evaluate((b) => window.__wc!.settings.update({ dockLook: { background: b } }), bg);
      await expect(page.locator(`.wc-cockpit[data-dock-bg="${bg}"]`)).toHaveCount(1);
      for (const id of ['group', 'comm', 'character', 'timers']) {
        const cs = await page.locator(`.wc-pane[data-pane="${id}"]`).evaluate((p) => {
          const t = p.querySelector('.wc-pane-head-t')!;
          const r = p.getBoundingClientRect();
          const dock = [...document.querySelectorAll<HTMLElement>('.wc-dock')].find((d) => {
            const b = d.getBoundingClientRect();
            return r.x >= b.x - 1 && r.right <= b.right + 1 && r.y >= b.y - 1 && r.bottom <= b.bottom + 1;
          })!;
          return {
            ink: getComputedStyle(t).color,
            surface: getComputedStyle(dock.querySelector('.wc-dock-surface')!).backgroundColor,
            page: getComputedStyle(document.body).backgroundColor,
          };
        });
        const pageBg = await rgba(page, cs.page === 'rgba(0, 0, 0, 0)' ? '#f4ecd8' : cs.page);
        const surface = over(await rgba(page, cs.surface), pageBg);
        const ink = over(await rgba(page, cs.ink), surface);
        expect(contrast(ink, surface), `${bg} ${id} ${JSON.stringify(cs)}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

test.describe('stage pictures', () => {
  // The current defaults (a new profile), as the owner sees them.
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1600, height: 900 } });
  test.skip(!SHOTS, 'WC_SHOTS not set');

  test('the default, all four docks, Paper, border off, clear', async ({ page }) => {
    test.setTimeout(90_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    await shot(page, 'default');
    await fourDocks(page);
    await shot(page, 'all-docks');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: false } }));
    await shot(page, 'border-off');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: true, background: 'clear' } }));
    await shot(page, 'clear');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass' }, appearance: { bg: '#f4ecd8', fg: '#000000' } }));
    await shot(page, 'paper');
  });
});
