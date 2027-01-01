// Stage 83 part H: a dock's resize follows the pointer. Counts, not frame
// times (those are bench/dock-drag-bench.ts's): the layout follows every
// step of the drag, MUME is told the game's size once, after the release,
// and nothing that resizes with a dock is painted through a mask (Firefox
// rasters a masked layer again at every step, an SVG filter with it: the
// 230–500 ms a frame of notes/research/dock-drag-stage83.md).
import { type Page, expect, test } from '@playwright/test';

const DEMO = '/?fixture=gmcp-demo.log&speed=0';

async function demo(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
}

/** Records the sizes the session is told (NAWS) and counts the cockpit's layouts from now on. */
async function watch(page: Page): Promise<() => Promise<{ naws: Array<[number, number]>; layouts: number }>> {
  await page.evaluate(() => {
    const w = window as unknown as { __h: { naws: Array<[number, number]>; layouts: number } };
    w.__h = { naws: [], layouts: 0 };
    const app = window.__wc!.app;
    const orig = app.session.setWindowSize.bind(app.session);
    app.session.setWindowSize = (c: number, r: number) => {
      w.__h.naws.push([c, r]);
      orig(c, r);
    };
    app.cockpit.onLayout(() => w.__h.layouts++);
  });
  return () => page.evaluate(() => structuredClone((window as unknown as { __h: { naws: Array<[number, number]>; layouts: number } }).__h));
}

const cells = (page: Page) => page.evaluate(() => window.__wc!.app.output.measureCells());
const frames = (page: Page, n = 3) =>
  page.evaluate(
    (k) =>
      new Promise<void>((res) => {
        const f = (): void => void (k-- > 0 ? requestAnimationFrame(f) : res());
        requestAnimationFrame(f);
      }),
    n,
  );

test.describe('a resize drag and the size MUME is told', () => {
  test("a dock's edge: the layout follows each step, one NAWS after the release", async ({ page }) => {
    await demo(page);
    const before = await cells(page);
    const cw = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell-w')));
    const h = (await page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first().boundingBox())!;
    const x = h.x + h.width / 2;
    const y = h.y + h.height / 2;
    const seen = await watch(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    // Eight cells toward the game, a cell at a time, a frame between: eight layouts.
    const widths = new Set<number>();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x - i * cw, y);
      await frames(page, 2);
      widths.add((await cells(page)).cols);
    }
    const mid = await seen();
    expect(widths.size).toBe(8);
    expect(mid.layouts).toBeGreaterThanOrEqual(8);
    // The game text is narrower already, MUME has not heard of it.
    expect((await cells(page)).cols).toBe(before.cols - 8);
    expect(mid.naws).toEqual([]);
    await page.mouse.up();
    await expect.poll(async () => (await seen()).naws.length).toBe(1);
    await frames(page, 4);
    const after = await cells(page);
    expect(after.cols).toBe(before.cols - 8);
    expect((await seen()).naws).toEqual([[after.cols, after.rows]]);
    expect(await page.evaluate(() => window.__wc!.app.session.windowSize)).toEqual({ cols: after.cols, rows: after.rows });
  });

  test('back where it started: nothing is told; the next resize of the window is told at once', async ({ page }) => {
    await demo(page);
    const before = await cells(page);
    const cw = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell-w')));
    const h = (await page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first().boundingBox())!;
    const x = h.x + h.width / 2;
    const y = h.y + h.height / 2;
    const seen = await watch(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (const i of [2, 4, 2, 0]) {
      await page.mouse.move(x - i * cw, y);
      await frames(page, 2);
    }
    await page.mouse.up();
    await frames(page, 6);
    expect(await cells(page)).toEqual(before);
    // The last size held is the old one: the report reaches the session, which has nothing new to send.
    const told = (await seen()).naws;
    expect(told.every(([c, r]) => c === before.cols && r === before.rows)).toBe(true);
    expect(told.length).toBeLessThanOrEqual(1);
    // The hold is over: a window resize is told as before.
    await page.setViewportSize({ width: 1300, height: 900 });
    await expect.poll(async () => (await seen()).naws.at(-1)?.[0] ?? before.cols).toBeLessThan(before.cols);
  });
});

test.describe('the dock surface under a resize', () => {
  for (const theme of ['iron', 'braid', 'light'] as const)
    for (const page0 of ['dark', 'paper'] as const)
      test(`${theme} on the ${page0} page: no mask on the surface, its layers or a heading row; its box is the surface's own`, async ({ page }) => {
        await demo(page);
        await page.evaluate(
          ([t, paper]) =>
            window.__wc!.settings.update({
              weather: { enabled: false },
              appearance: paper ? { bg: '#f4ecd8', fg: '#000000' } : { bg: '#000000' },
              dockLook: { theme: t as 'iron', color: 'black', border: true, background: 'themed' },
            }),
          [theme, page0 === 'paper'] as const,
        );
        await expect(page.locator(`.wc-cockpit[data-dock-theme="${theme}"]`)).toHaveCount(1);
        await frames(page, 3);
        const got = await page.evaluate(() => {
          const dock = document.querySelector<HTMLElement>('.wc-cockpit > .wc-dock')!;
          const surface = dock.querySelector<HTMLElement>('.wc-dock-surface')!;
          const masks: string[] = [];
          for (const el of [surface, ...surface.querySelectorAll<HTMLElement>('*')])
            for (const pseudo of [null, '::before', '::after']) {
              const cs = getComputedStyle(el, pseudo);
              const m = cs.maskImage || cs.getPropertyValue('-webkit-mask-image');
              if (m && m !== 'none') masks.push(`${el.className}${pseudo ?? ''}: ${m.slice(0, 40)}`);
            }
          // The docked panes' heading rows too (the grip, stage 83 J): no image as a mask, on any
          // layer of a row (a gradient fade on a hovered title is not an image and stays).
          const rows: string[] = [];
          const heads = document.querySelectorAll<HTMLElement>('.wc-cockpit > .wc-pane[data-docked] > .wc-pane-head');
          for (const head of heads)
            for (const el of [head, ...head.querySelectorAll<HTMLElement>('*')])
              for (const pseudo of [null, '::before', '::after']) {
                const cs = getComputedStyle(el, pseudo);
                const m = cs.maskImage || cs.getPropertyValue('-webkit-mask-image');
                if (m && m.includes('url(')) rows.push(`${el.className}${pseudo ?? ''}: ${m.slice(0, 40)}`);
              }
          return {
            masks,
            rows,
            heads: heads.length,
            light: dock.hasAttribute('data-light'),
            dockX: dock.style.getPropertyValue('--dock-x'),
            surfaceX: surface.style.getPropertyValue('--dock-x'),
            fibres: surface.style.getPropertyValue('--dock-fibres'),
            wash: surface.style.getPropertyValue('--dock-wash'),
            // The inks the theme declares (docks.css: the layers' `color`), transparent for none.
            fibresInk: getComputedStyle(surface.querySelector('.wc-dock-tex')!).color,
            washInk: getComputedStyle(surface.querySelector('.wc-dock-light')!).color,
            fibresBg: getComputedStyle(surface.querySelector('.wc-dock-tex')!, '::after').backgroundImage,
            washBg: getComputedStyle(surface.querySelector('.wc-dock-light')!).backgroundImage,
          };
        });
        expect(got.masks).toEqual([]);
        expect(got.heads).toBeGreaterThan(0);
        expect(got.rows).toEqual([]);
        expect(got.light).toBe(page0 === 'paper');
        expect(got.dockX).toBe('');
        expect(got.surfaceX).toMatch(/px$/);
        // A texture exactly where the theme declares an ink for it: the noise as an image in that
        // colour, tiled as a background. Braid's leather (stage 85 B) and Light's grain are drawings
        // that do not follow the tint: neither declares an ink.
        const none = (c: string): boolean => c === 'transparent' || /^rgba\(0, 0, 0, 0\)$/.test(c);
        for (const [ink, image, bg] of [[got.fibresInk, got.fibres, got.fibresBg], [got.washInk, got.wash, got.washBg]] as const) {
          if (none(ink)) {
            expect(image).toBe('');
            continue;
          }
          expect(decodeURIComponent(image)).toContain(`<feFlood flood-color='${ink}'/>`);
          expect(bg).toContain('data:image/svg+xml');
        }
        if (theme === 'braid' || theme === 'light') expect(none(got.fibresInk) && none(got.washInk)).toBe(true);
      });

  test("a new tint: Braid's strands take its pen", async ({ page }) => {
    await demo(page);
    await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false }, appearance: { bg: '#000000' }, dockLook: { theme: 'braid', color: 'black', border: true, background: 'themed' } }));
    await frames(page, 3);
    const strands = () => page.evaluate(() => document.querySelector<HTMLElement>('.wc-cockpit > .wc-dock')!.style.getPropertyValue('--braid-band-ink'));
    const plain = await strands();
    expect(plain).toContain('data:image/svg+xml');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'blue' } }));
    await expect.poll(strands).not.toBe(plain);
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'black' } }));
    await expect.poll(strands).toBe(plain);
  });
});
