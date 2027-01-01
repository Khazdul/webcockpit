// Stage 83 part J (owner feedback 2 and 4 on stage 82): the grip and
// Iron's inside.
//
// The grip: while a docked pane is hovered its whole heading row shows a
// subtle texture in the theme's material; since stage 85 only small marks in
// the row's middle (Iron: six rivets; Braid: three cross-stitches; Light:
// six studs), on the dark page and on Paper; nothing
// of it is there otherwise, and nothing lights up (the title's box, and
// what a theme draws behind the title, keep their size). Since stage 85
// Iron's grip is only six small rivets in the row's middle.
//
// Iron matches the floating panes: the dock's surface carries the lantern
// window's fall of light and vignette, once per dock (never on a pane;
// since stage 85 mock 100's single fall from the top on the dark page),
// and a narrow pane's title still fits inside it.
//
// WC_SHOTS=<dir> saves the stage pictures (docs/stages/img/83-j-*.png).
import { type Page, expect, test } from '@playwright/test';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';
const THEMES = ['iron', 'braid', 'light'] as const;

// The current defaults (a new profile): Map, Spells, Group and Comm in the right dock.
test.use({ storageState: { cookies: [], origins: [] } });

async function demo(page: Page): Promise<void> {
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
}

/** The docks' look on the dark page or on Paper, no weather unless asked. */
async function look(page: Page, theme: string, paper: boolean, more: Record<string, unknown> = {}, weather = false): Promise<void> {
  await page.evaluate(
    ({ theme, paper, more, weather }) =>
      window.__wc!.settings.update({
        weather: { enabled: weather },
        appearance: { bg: paper ? '#f4ecd8' : '#000000', fg: paper ? '#000000' : '#d0d0d0', font: 'hack', size: 17 },
        dockLook: { theme: theme as 'iron', color: 'black', border: true, background: 'themed', ...more },
      }),
    { theme, paper, more, weather },
  );
  // (Both: the theme alone is there at once when only the background changes.)
  await expect(page.locator(`.wc-cockpit[data-dock-theme="${theme}"][data-dock-bg="${String(more.background ?? 'themed')}"]`)).toHaveCount(1);
  await expect(page.locator('.wc-cockpit > .wc-dock[data-light]')).toHaveCount(paper ? 1 : 0);
}

/** Pane `id` out of the docks and floating, framed. */
async function floatPane(page: Page, id: string, r: { x: number; y: number; w: number; h: number }, own: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(
    ({ id, r, own }) =>
      window.__wc!.settings.update((d) => {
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
        d.layout.floating = [...d.layout.floating.filter((f) => f.id !== id), { id: id as 'comm', ...r }];
        d.panes[id as 'comm'] = { ...d.panes[id as 'comm'], on: true, border: true, ...own };
      }),
    { id, r, own },
  );
  await expect(page.locator(`.wc-pane-${id}`)).toHaveAttribute('data-floating', '');
}

/** The pointer onto pane `id`'s heading row, out and back until the pane is hovered (Playwright Firefox may lose `:hover`). */
async function hoverHead(page: Page, id: string): Promise<void> {
  const pane = page.locator(`.wc-pane-${id}`);
  const b = (await pane.boundingBox())!;
  await expect(async () => {
    await page.mouse.move(700, 450);
    await page.mouse.move(b.x + b.width / 3, b.y + 6);
    expect(await pane.evaluate((e) => e.matches(':hover'))).toBe(true);
  }).toPass({ timeout: 10_000 });
}

/** What the grip of pane `id` shows now. */
const grip = (page: Page, id: string) =>
  page.locator(`.wc-pane-${id} > .wc-pane-head`).evaluate((head) => {
    const pool = head.querySelector('.wc-pane-pool')!;
    const t = head.querySelector('.wc-pane-head-t')!;
    const cs = getComputedStyle(pool);
    const layers = [cs, getComputedStyle(pool, '::before'), getComputedStyle(pool, '::after')];
    const tb = t.getBoundingClientRect();
    const pb = pool.getBoundingClientRect();
    const hb = head.getBoundingClientRect();
    const before = getComputedStyle(t, '::before');
    // Iron's rivets (stage 85): the pool's `::before`, in the row's middle.
    const sb = getComputedStyle(pool, '::before');
    const sw = parseFloat(sb.width), sh = parseFloat(sb.height);
    const sx = parseFloat(sb.left) + sw / 2, sy = parseFloat(sb.top) + sh / 2;
    return {
      studs: sb.content === 'none' ? null : { w: sw, h: sh, size: sb.backgroundSize, mid: Math.abs(sx - pb.width / 2) < 0.6 && Math.abs(sy - pb.height / 2) < 0.6 },
      opacity: Number(cs.opacity),
      visibility: cs.visibility,
      // The texture: every image the pool and its two layers paint.
      texture: layers.map((l) => l.backgroundImage).filter((v) => v !== 'none').join(' '),
      // Never through a mask (stage 83 H: Firefox rasters a masked row again whenever its box changes).
      masks: layers.map((l) => l.maskImage || l.webkitMaskImage || 'none').filter((v) => v !== 'none'),
      wholeRow: Math.abs(pb.width - hb.width) < 0.01 && Math.abs(pb.height - hb.height) < 0.01,
      title: [tb.x, tb.width],
      behind: before.content === 'none' ? '' : `${before.backgroundImage}|${before.width}`,
      shadow: getComputedStyle(t).textShadow,
      // The marks' box (Light: the studs on the pool's `::before`).
      marks: [layers[1]!.width, layers[1]!.height],
    };
  });

test.describe('the grip: a texture on a hovered heading row', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  for (const theme of THEMES) {
    for (const paper of [false, true]) {
      test(`${theme}${paper ? ' on Paper' : ''}: hidden at rest, the whole row textured on hover, no light`, async ({ page }) => {
        await demo(page);
        await look(page, theme, paper);
        await page.mouse.move(700, 450);
        const rest = await grip(page, 'comm');
        expect(rest.opacity).toBe(0);
        expect(rest.visibility).toBe('hidden');
        await hoverHead(page, 'comm');
        await expect.poll(async () => (await grip(page, 'comm')).opacity).toBe(1);
        const hot = await grip(page, 'comm');
        expect(hot.visibility).toBe('visible');
        expect(hot.wholeRow).toBe(true);
        // Since stage 85 only small marks in the row's middle; never a glow, never a mask. Iron: six rivets,
        // two layers of 5 x 4 px tiles over a 14 x 8 px box. Light: six studs in a 14 x 8 px box (two tiled
        // gradients). Braid: three cross-stitches, its two inked images (texture.ts).
        expect(hot.masks).toEqual([]);
        if (theme === 'iron') {
          expect(hot.texture).toMatch(/^radial-gradient\(circle at 42% 38%, .*\), radial-gradient\(circle/);
          expect(hot.texture).not.toContain('url(');
          expect(hot.studs).toEqual({ w: 14, h: 8, size: '5px 4px, 5px 4px', mid: true });
        } else if (theme === 'light') {
          expect(hot.texture.match(/radial-gradient/g)).toHaveLength(2);
          expect(hot.marks).toEqual(['14px', '8px']);
        } else {
          expect(hot.texture).toMatch(/url\("data:image\/svg\+xml/);
          expect(decodeURIComponent(hot.texture).match(/<feFlood [^>]*flood-color='[^']+'\/>/g)).toHaveLength(2);
          expect(hot.texture).not.toContain('radial-gradient');
        }
        // Nothing lights up: the title's box, what lies behind it and its halo are as at rest.
        expect(hot.title).toEqual(rest.title);
        expect(hot.behind).toBe(rest.behind);
        expect(hot.shadow).toBe(rest.shadow);
        // Another pane's row stays hidden; leaving hides this one again.
        expect((await grip(page, 'map')).visibility).toBe('hidden');
        await page.mouse.move(700, 450);
        await expect.poll(async () => (await grip(page, 'comm')).visibility).toBe('hidden');
        // With no surface at all the texture is still there.
        await look(page, theme, paper, { background: 'clear' });
        await hoverHead(page, 'comm');
        await expect.poll(async () => (await grip(page, 'comm')).opacity).toBe(1);
        // (Braid's stitches are a little stronger over the game: the same drawing in other inks.)
        const bare = (await grip(page, 'comm')).texture;
        const drawing = (t: string): string => decodeURIComponent(t).replace(/flood-color='[^']*'/g, '');
        if (theme === 'braid') expect(drawing(bare)).toBe(drawing(hot.texture));
        else expect(bare).toBe(hot.texture);
      });
    }
  }

  test('the hover buttons stay readable on the grip, and the title fades under them', async ({ page }) => {
    await demo(page);
    await look(page, 'iron', false);
    await hoverHead(page, 'comm');
    const comm = page.locator('.wc-pane-comm');
    await expect(comm.locator('> .wc-pane-close')).toBeVisible();
    await expect(comm.locator('> .wc-pane-btn-dock')).toBeVisible();
    // The buttons are later siblings of the heading: they paint over the grip.
    expect(await comm.evaluate((p) => !!(p.querySelector('.wc-pane-head')!.compareDocumentPosition(p.querySelector('.wc-pane-close')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    expect(await comm.locator('.wc-pane-head-t').evaluate((t) => getComputedStyle(t).maskImage || getComputedStyle(t).webkitMaskImage)).toContain('linear-gradient');
  });
});

test.describe("Iron's inside matches the floating panes", () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  for (const paper of [false, true]) {
    test(`the lantern window's light on the dock's surface, once per dock${paper ? ' (Paper)' : ''}`, async ({ page }) => {
      await demo(page);
      await look(page, 'iron', paper);
      await floatPane(page, 'ui', { x: 60, y: 10, w: 36, h: 20 });
      const got = await page.evaluate(() => {
        const dock = document.querySelector('.wc-cockpit > .wc-dock')!;
        const tex = getComputedStyle(dock.querySelector('.wc-dock-surface > .wc-dock-tex')!);
        const light = getComputedStyle(dock.querySelector('.wc-dock-surface > .wc-dock-light')!);
        const float = getComputedStyle(document.querySelector('.wc-pane-ui > .wc-pane-frame')!, '::before');
        const docked = [...document.querySelectorAll('.wc-cockpit > .wc-pane[data-docked]')].map((p) => {
          const cs = getComputedStyle(p);
          return [cs.backgroundImage, cs.backgroundColor, cs.backdropFilter || 'none'];
        });
        return { tex: tex.backgroundImage, vignette: light.boxShadow, float: float.backgroundImage, floatShadow: float.boxShadow, docked };
      });
      // On Paper the float's two falls of light, in the same order and shapes; on the dark page (stage 85,
      // mock 100) the lantern window's one wide fall from the top.
      const shapes = (s: string): string[] => [...s.matchAll(/radial-gradient\(([^,]+at [^,]+),/g)].map((m) => m[1]!);
      expect(shapes(got.float)).toHaveLength(2);
      expect(shapes(got.tex)).toEqual(paper ? shapes(got.float) : ['120% 80% at 50% 0px']);
      // And its vignette (an inset shadow of the same depth).
      const depth = (s: string): string | undefined => s.split(/,(?![^(]*\))/).map((p) => p.trim()).find((p) => p.includes('inset') && /0px 0px [\d.]+px 0px/.test(p))?.match(/0px 0px ([\d.]+)px/)?.[1];
      expect(depth(got.vignette)).toBeDefined();
      expect(depth(got.vignette)).toBe(depth(got.floatShadow));
      // One surface for the dock: a docked pane paints nothing behind its content.
      expect(got.docked.length).toBeGreaterThan(2);
      for (const d of got.docked) expect(d).toEqual(['none', 'rgba(0, 0, 0, 0)', 'none']);
    });
  }

  test('a narrow pane keeps its title and rules inside the pane', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await demo(page);
    await look(page, 'iron', false);
    const heads = await page.locator('.wc-cockpit > .wc-pane[data-docked][data-titled]').evaluateAll((ps) =>
      ps.map((p) => {
        const t = p.querySelector('.wc-pane-head-t')!.getBoundingClientRect();
        const r = p.getBoundingClientRect();
        return { id: (p as HTMLElement).dataset.pane!, text: p.querySelector('.wc-pane-head-t')!.textContent, l: t.left - r.left, r: r.right - t.right, h: t.height };
      }),
    );
    expect(heads.length).toBeGreaterThan(2);
    for (const h of heads) {
      expect(h.text, h.id).not.toBe('');
      expect(h.l, h.id).toBeGreaterThanOrEqual(1);
      expect(h.r, h.id).toBeGreaterThanOrEqual(1);
    }
  });

  test('Braid (stage 85 B): each title on a paper label inside the pane, the dock in leather', async ({ page }) => {
    await demo(page);
    await look(page, 'braid', false);
    const got = await page.locator('.wc-pane-comm .wc-pane-head-t').evaluate((t) => {
      const b = getComputedStyle(t, '::before');
      return { img: b.backgroundImage, shadow: b.boxShadow, top: b.top, bottom: b.bottom, x: t.getBoundingClientRect().x - t.closest('.wc-pane')!.getBoundingClientRect().x, pad: getComputedStyle(t).paddingLeft, halo: getComputedStyle(t).textShadow };
    });
    // The paper: a gradient with a shadow under it, a px or two free of the row above and below; no halo on the ink.
    expect(got.img).toMatch(/^linear-gradient/);
    expect(got.shadow).not.toBe('none');
    expect([got.top, got.bottom]).toEqual(['2px', '2px']);
    expect(got.halo).toBe('none');
    // The label begins 2 px inside the pane; the text stands 6 px into it, a few px right of the content's first column.
    expect(got.x).toBeCloseTo(2, 1);
    expect(parseFloat(got.pad)).toBeCloseTo(6, 1);
    const tx = await page.locator('.wc-pane-comm').evaluate((p) => parseFloat((p as HTMLElement).style.getPropertyValue('--dock-title-x')));
    expect(got.x + parseFloat(got.pad)).toBeGreaterThanOrEqual(tx);
    // The leather: a grain and a mottle tiled as images, a radial darkening toward the dock's sides.
    const tex = await page.locator('.wc-cockpit > .wc-dock > .wc-dock-surface').first().evaluate((s) => {
      const t = s.querySelector('.wc-dock-tex')!;
      return [getComputedStyle(t, '::after').backgroundImage, getComputedStyle(t, '::before').backgroundImage, getComputedStyle(s.querySelector('.wc-dock-light')!).backgroundImage];
    });
    expect(tex[0]).toMatch(/^url\("data:image\/svg\+xml/);
    expect(tex[1]).toMatch(/^url\("data:image\/svg\+xml/);
    expect(tex[2]).toMatch(/^radial-gradient/);
    // Clear: no paper; the label is its outline.
    await look(page, 'braid', false, { background: 'clear' });
    await expect(page.locator('.wc-pane-comm[data-clear]')).toHaveCount(1);
    const clear = await page.locator('.wc-pane-comm .wc-pane-head-t').evaluate((t) => [getComputedStyle(t, '::before').display, getComputedStyle(t, '::after').borderTopWidth]);
    expect(clear).toEqual(['none', '1px']);
  });
});

test.describe('stage pictures', () => {
  test.use({ viewport: { width: 1600, height: 900 } });
  test.skip(!SHOTS, 'WC_SHOTS not set');

  const shot = async (page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<void> => {
    await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/83-j-${name}.png`, ...(clip ? { clip } : {}) });
  };

  test('Iron beside a floating pane (themed, glass, clear, a tint, Paper) and each theme hovered', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    const float = { x: 62, y: 8, w: 40, h: 26 };
    for (const bg of ['themed', 'glass', 'clear'] as const) {
      await look(page, 'iron', false, { background: bg }, bg !== 'themed');
      await floatPane(page, 'ui', float, { color: 'black', glass: bg !== 'clear' });
      await page.mouse.move(400, 450);
      await shot(page, `iron-${bg}`);
    }
    await look(page, 'iron', false, { color: 'blue' });
    await floatPane(page, 'ui', float, { color: 'blue', glass: true });
    await page.mouse.move(400, 450);
    await shot(page, 'iron-tint-blue');
    for (const bg of ['themed', 'glass'] as const) {
      await look(page, 'iron', true, { background: bg }, bg === 'glass');
      await floatPane(page, 'ui', float, { color: 'black', glass: true });
      await page.mouse.move(400, 450);
      await shot(page, `iron-paper-${bg}`);
    }
    // The hovers: the lower half of the right dock, Comm's heading under the pointer.
    const crop = { x: 1090, y: 520, width: 510, height: 240 };
    for (const theme of THEMES) {
      for (const paper of [false, true]) {
        for (const bg of ['themed', 'clear'] as const) {
          await look(page, theme, paper, { background: bg }, bg === 'clear');
          await hoverHead(page, 'comm');
          await shot(page, `hover-${theme}${paper ? '-paper' : ''}${bg === 'clear' ? '-clear' : ''}`, crop);
        }
      }
    }
  });
});
