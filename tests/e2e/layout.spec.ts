// Stage 2 package B: docking layout, pane frames, drag, resize, toggles,
// narrow collapse and the too-small screen. Uses the dev-only `window.__wc`.
import { type Page, expect, test } from '@playwright/test';
import { dprTest, expectDpr } from './dpr';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function open(page: Page, width = 1280, height = 900): Promise<{ cw: number; ch: number; cols: number; rows: number }> {
  await page.setViewportSize({ width, height });
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return metrics(page);
}

/** Pins the right dock to Cockpit's fixed heights 9/8/6/10/5 (the default shares them out, ADR 0023). */
async function cockpitHeights(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const want: Record<string, number> = { character: 9, timers: 8, group: 6, comm: 10, ui: 5 };
      for (const p of d.layout.docks.right.tracks[0]!.items) if ('id' in p) p.desired = want[p.id] ?? p.desired;
    }),
  );
}

async function metrics(page: Page): Promise<{ cw: number; ch: number; cols: number; rows: number }> {
  // Wait for the layout that follows the font load.
  await page.waitForFunction(() => {
    const s = getComputedStyle(document.documentElement);
    const cw = parseFloat(s.getPropertyValue('--cell-w'));
    const el = document.querySelector<HTMLElement>('.wc-cockpit')!;
    return el.dataset.cells === `${Math.floor(el.clientWidth / cw + 1e-6)}x${Math.floor(el.clientHeight / parseFloat(s.getPropertyValue('--cell-h')) + 1e-6)}`;
  });
  return page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const [cols, rows] = document.querySelector<HTMLElement>('.wc-cockpit')!.dataset.cells!.split('x').map(Number);
    return { cw: parseFloat(s.getPropertyValue('--cell-w')), ch: parseFloat(s.getPropertyValue('--cell-h')), cols: cols!, rows: rows! };
  });
}

/** Box of `sel` relative to the cockpit. */
async function box(page: Page, sel: string): Promise<Box> {
  return page.evaluate((s) => {
    const c = document.querySelector('.wc-cockpit')!.getBoundingClientRect();
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { x: r.left - c.left, y: r.top - c.top, width: r.width, height: r.height };
  }, sel);
}

async function origin(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const c = document.querySelector('.wc-cockpit')!.getBoundingClientRect();
    return { x: c.left, y: c.top };
  });
}

const ORDER = ['character', 'timers', 'group', 'comm', 'ui'];

/** Every pane id of a dock: track by track from the screen edge, a split's panes part by part (ADR 0179). */
const dockIds = (page: Page, dock: 'left' | 'right' | 'top' | 'bottom'): Promise<string[]> =>
  page.evaluate(
    (dock) =>
      window.__wc!.settings.get().layout.docks[dock].tracks.flatMap((t) =>
        t.items.flatMap((i) => ('parts' in i ? i.parts.flatMap((q) => q.panes) : [i])).map((p) => p.id),
      ),
    dock,
  );

/**
 * A dock's tracks as pane ids (ADR 0179): per track its items in stack order, a pane as its id, a
 * split as the list of its parts (from the screen edge inward), each a list of ids.
 */
const dockShape = (page: Page, dock: 'left' | 'right' | 'top' | 'bottom' = 'right') =>
  page.evaluate(
    (dock) =>
      window.__wc!.settings.get().layout.docks[dock].tracks.map((t) =>
        t.items.map((i) => ('parts' in i ? i.parts.map((q) => q.panes.map((p) => p.id)) : i.id)),
      ),
    dock,
  );

/** The input row's case (ADR 0102): `game` (wide) or `screen` (narrow, under the right dock). */
const inputSpan = (page: Page): Promise<string | undefined> => page.evaluate(() => window.__wc!.app.cockpit.layout?.inputSpan);

/** Whether a `gameCols` game column leaves 50 cells to type beside the bar (ADR 0102: the wide case). */
const wideFor = async (page: Page, gameCols: number): Promise<boolean> =>
  gameCols - 2 - (await page.evaluate(() => window.__wc!.app.cockpit.barCells)) >= 50;

test('default layout (wide case, ADR 0102): game left, the input row under it as wide as the game, the bar left of the full-height right column', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { cw, ch, cols, rows } = await open(page);
  expect(await wideFor(page, cols - 34)).toBe(true);
  expect(await inputSpan(page)).toBe('game');
  const game = await box(page, '.wc-game');
  expect(game).toEqual({ x: 0, y: 0, width: (cols - 34) * cw, height: (rows - 1) * ch });
  const input = await box(page, '.wc-input-slot');
  expect(input).toEqual({ x: 0, y: (rows - 1) * ch, width: (cols - 34) * cw, height: ch });
  // The menu bar (and its clock) sits at the right end of the input row, under the game pane, left of the right dock.
  const bar = await box(page, '.wc-menubar');
  expect(Math.abs(bar.x + bar.width - game.width)).toBeLessThanOrEqual(0.5);
  expect((await box(page, '.wc-input-clock')).x).toBeLessThan(game.width);

  let y = 0;
  const heights: number[] = [];
  for (const id of ORDER) {
    const b = await box(page, `.wc-pane-${id}`);
    expect(b.x).toBe((cols - 33) * cw);
    expect(b.width).toBe(33 * cw);
    expect(b.y).toBe(y);
    // One heading row each (ADR 0178).
    heights.push(Math.round(b.height / ch) - 1);
    y += b.height;
  }
  expect(y).toBe(rows * ch); // the right column reaches the bottom of the window, beside the input row
  // Character keeps 9 content rows; the other four share the rest evenly (ADR 0023).
  expect(heights[0]).toBe(9);
  expect(heights.reduce((a, b) => a + b, 0)).toBe(rows - ORDER.length);
  expect(Math.max(...heights.slice(1)) - Math.min(...heights.slice(1))).toBeLessThanOrEqual(1);
  // Docked (ADR 0178): no frame, the title in the heading; the dock's surface behind (opaque, weather off).
  await expect(page.locator('.wc-pane-character')).toHaveAttribute('data-docked', '');
  await expect(page.locator('.wc-pane-character .wc-pane-head-t')).toHaveText('Character');
  expect(await page.locator('.wc-pane-character .wc-pane-frame').evaluate((e) => getComputedStyle(e).display)).toBe('none');
  const docked = await page.locator('.wc-pane-timers').evaluate((el) => ({
    ring: getComputedStyle(el).backgroundColor,
    surface: getComputedStyle(document.querySelector('.wc-dock[data-dock="right"] > .wc-dock-surface')!).backgroundColor,
  }));
  expect(docked).toEqual({ ring: 'rgba(0, 0, 0, 0)', surface: 'rgb(0, 0, 0)' }); // None: the terminal background

  // Floating, the lantern (ADR 0091 "Frames", ADR 0123): Character and UI as wide as the dock was.
  await page.evaluate(
    (r) =>
      window.__wc!.settings.update((d) => {
        const track = d.layout.docks.right.tracks[0]!;
        track.items = track.items.filter((p) => 'parts' in p || (p.id !== 'character' && p.id !== 'ui'));
        d.layout.floating.push({ id: 'character', x: 2, y: 1, w: 33, h: 11 }, { id: 'ui', x: 2, y: r - 12, w: 33, h: 7 });
      }),
    rows,
  );
  await expect(page.locator('.wc-pane-character')).toHaveAttribute('data-framed', '');
  await expect(page.locator('.wc-pane-ui')).toHaveAttribute('data-framed', '');
  // An iron band the same inset from every edge of the outer cells, a hood centred on it holding
  // the title.
  await expect(page.locator('.wc-pane-character .wc-pane-frame')).toHaveText('Character');
  // The title face loads when the first hood shows; the hoods are re-placed then.
  await expect.poll(() => page.evaluate(() => document.fonts.check('700 12px Cinzel'))).toBe(true);
  const geo = await page.locator('.wc-pane-character').evaluate((el) => {
    const p = el.getBoundingClientRect();
    const f = el.querySelector('.wc-pane-frame')!;
    const r = f.getBoundingClientRect();
    const rim = el.querySelector<HTMLElement>('.wc-pane-rim')!;
    const rr = rim.getBoundingClientRect();
    const title = el.querySelector('.wc-pane-title')!;
    const t = title.getBoundingClientRect();
    const st = (el as HTMLElement).style;
    const d = devicePixelRatio;
    const v = (k: string): number => parseFloat(st.getPropertyValue(k));
    const win = getComputedStyle(f, '::before');
    return {
      inset: [r.left - p.left, r.top - p.top, p.right - r.right, p.bottom - r.bottom],
      rim: [rr.left - r.left, rr.top - r.top, rr.right - r.right, rr.bottom - r.bottom],
      // Every edge of the frame box on a whole device pixel of the page.
      edges: [r.left, r.top, r.right, r.bottom].map((x) => Math.abs(x * d - Math.round(x * d))),
      t: v('--frame-t'),
      plate: [v('--plate-x0'), v('--plate-x1'), v('--plate-y0'), v('--plate-y1'), v('--plate-r')],
      fw: r.width,
      rimClip: rim.style.clipPath,
      blur: el.querySelectorAll('.wc-pane-blur').length,
      seams: el.querySelectorAll('.wc-pane-seam > path').length,
      fill: win.backgroundColor,
      fillClip: win.clipPath,
      fillInset: [win.top, win.left].map(parseFloat),
      glow: getComputedStyle(f).boxShadow,
      title: [t.left - r.left, t.top - r.top, t.right - r.left, t.bottom - r.top],
      titleZ: getComputedStyle(title).zIndex,
      titleFont: getComputedStyle(title).fontFamily,
      titlePx: parseFloat(getComputedStyle(title).fontSize),
    };
  });
  const lw = geo.t;
  // About 5 px at the default cell (ADR 0123): the cell height over 3.6, in whole device px.
  expect(lw).toBeGreaterThanOrEqual(3);
  expect(Math.abs(lw - ch / 3.6)).toBeLessThanOrEqual(0.5);
  for (const e of geo.edges) expect(e).toBeLessThan(0.05);
  // The rim box is the frame box, clipped to the band and the hood (even-odd), opaque iron (no blur
  // strips any more), with a seam path each side.
  expect(geo.rim).toEqual([0, 0, 0, 0]);
  expect(geo.rimClip).toMatch(/^path\(evenodd,/);
  expect(geo.blur).toBe(0);
  expect(geo.seams).toBe(2);
  // The same inset on all four sides (owner feedback 15): equal gaps beside and above; 1 px clear of the text.
  for (const i of geo.inset) expect(Math.abs(i - geo.inset[0]!)).toBeLessThanOrEqual(1);
  expect(geo.inset[0]! + lw).toBeLessThanOrEqual(cw - 1 + 0.01);
  // The hood: from the frame's top edge, hanging below the band, clear of the first text row. Character's
  // long title makes room for its hover set (stage 77: it has a Gear): moved left just enough, ending
  // where the set's twelve cells begin (ADR 0123 "Hood position and hover buttons"). UI, without a Gear
  // and with a short title, stays centred on the frame.
  const [x0, x1, y0, y1, pr] = geo.plate as [number, number, number, number, number];
  const setFrom = (33 - 12) * cw - geo.inset[0]!;
  expect(x1).toBeLessThanOrEqual(setFrom + 0.05);
  expect(x1).toBeGreaterThan(setFrom - 1.05);
  expect(x0).toBeLessThan(geo.fw - x1);
  const ui = await page.locator('.wc-pane-ui').evaluate((el) => {
    const v = (k: string): number => parseFloat((el as HTMLElement).style.getPropertyValue(k));
    return { x0: v('--plate-x0'), x1: v('--plate-x1'), fw: el.querySelector('.wc-pane-frame')!.getBoundingClientRect().width };
  });
  expect(Math.abs(ui.x0 - (ui.fw - ui.x1))).toBeLessThan(0.05);
  expect(x1 - x0).toBeGreaterThan(9 * geo.titlePx * 0.5);
  expect(y0).toBe(0);
  expect(y1).toBeGreaterThan(lw + pr);
  expect(geo.inset[1]! + y1).toBeLessThan(ch);
  // The window (opaque, weather off) inside the band, clipped round the hood; the lamp's glow round the frame.
  expect(geo.fill).toBe('rgb(0, 0, 0)');
  expect(geo.fillClip).toMatch(/^path\("M/);
  expect(geo.fillInset).toEqual([lw, lw]);
  expect(geo.glow).not.toBe('none');
  // The title box is the hood, from the frame's top edge down, above the content; in Cinzel.
  expect(geo.title[0]).toBeCloseTo(x0, 1);
  expect(geo.title[2]).toBeCloseTo(x1, 1);
  expect(geo.title[1]).toBeCloseTo(0, 1);
  expect(geo.title[3]).toBeCloseTo(y1, 1);
  expect(geo.titleZ).toBe('2');
  expect(geo.titleFont).toMatch(/^"?Cinzel"?,/);
  expect(geo.titlePx).toBeCloseTo(Math.round(ch * 0.62 * 4) / 4, 2);
  await expect(page.locator('.wc-input-field')).toBeFocused();
  expect(errors).toEqual([]);
});

test('toggles, colours and borders apply live; a borderless pane has no frame', async ({ page }) => {
  const { ch } = await open(page);
  await cockpitHeights(page);
  const set = (patch: object) => page.evaluate((p) => window.__wc!.settings.update(p), patch);
  await set({ panes: { group: { on: false } } });
  await expect(page.locator('.wc-pane-group')).toBeHidden();
  // Character and Spells above it: 9 + 8 content rows and a heading each (ADR 0178).
  expect((await box(page, '.wc-pane-comm')).y).toBe((10 + 9) * ch);
  await set({ panes: { group: { on: true, color: 'purple', border: false } } });
  await expect(page.locator('.wc-pane-group')).toBeVisible();
  // Docked, its own colour and border have no effect: the heading stays, no fill of its own (ADR 0178).
  await expect(page.locator('.wc-pane-group')).toHaveAttribute('data-titled', '');
  await expect(page.locator('.wc-pane-group .wc-pane-head-t')).toHaveText('Group');
  expect((await box(page, '.wc-pane-group')).height).toBe(7 * ch);
  expect(await page.locator('.wc-pane-group').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('.wc-pane-ui .wc-pane-head-t')).toHaveText('UI');
  // Floating: no iron and no hood; the window light stays on its own purple (ADR 0123).
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      track.items = track.items.filter((p) => 'parts' in p || p.id !== 'group');
      d.layout.floating.push({ id: 'group', x: 2, y: 2, w: 30, h: 6 });
    }),
  );
  await expect(page.locator('.wc-pane-group')).toHaveAttribute('data-floating', '');
  await expect(page.locator('.wc-pane-group .wc-pane-rim')).toBeHidden();
  await expect(page.locator('.wc-pane-group .wc-pane-title')).toBeEmpty();
  expect((await box(page, '.wc-pane-group')).height).toBe(6 * ch);
  expect(await page.locator('.wc-pane-group').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(22, 16, 28)');
});

test('drag a pane by its title row to the left dock', async ({ page }) => {
  // 1200 px: narrow enough that two side docks leave too little room to type (ADR 0102).
  const { cw, ch, cols, rows } = await open(page, 1200);
  const o = await origin(page);
  const comm = await box(page, '.wc-pane-comm');
  await page.mouse.move(o.x + comm.x + 6 * cw, o.y + comm.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(o.x + 300, o.y + 300, { steps: 5 });
  await expect(page.locator('.wc-drop-bar')).toBeHidden(); // over the game pane: no target
  await page.mouse.move(o.x + cw / 2, o.y + 300, { steps: 5 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.wc-drop-bar')).toBeHidden();

  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ x: 0, y: 0, width: 33 * cw });
  expect(await box(page, '.wc-game')).toMatchObject({ x: 34 * cw, width: (cols - 68) * cw });
  // Without a bottom dock the left dock runs the full height, beside the input row. A
  // game column 68 cells narrower leaves too little room to type beside the bar: the
  // input row runs on under the right dock to the screen edge (ADR 0101, ADR 0102).
  expect(await wideFor(page, cols - 68)).toBe(false);
  expect(await inputSpan(page)).toBe('screen');
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ height: rows * ch });
  expect(await box(page, '.wc-input-slot')).toEqual({ x: 34 * cw, y: (rows - 1) * ch, width: (cols - 34) * cw, height: ch });
  const left = await dockIds(page, 'left');
  expect(left).toEqual(['comm']);
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // Reorder within the right dock: UI above Character.
  const ui = await box(page, '.wc-pane-ui');
  await page.mouse.move(o.x + ui.x + 6 * cw, o.y + ui.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(o.x + ui.x + 6 * cw, o.y + 2 * ch, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(() => dockIds(page, 'right'))
    .toEqual(['ui', 'character', 'timers', 'group']);
});

test('drag a pane to the top screen edge opens the top dock', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  const o = await origin(page);
  const comm = await box(page, '.wc-pane-comm');
  await page.mouse.move(o.x + comm.x + 6 * cw, o.y + comm.y + ch / 2);
  await page.mouse.down();
  // The lower half of the top row floats the pane at row 0; only the upper
  // half is the dock zone.
  await page.mouse.move(o.x + 300, o.y + (ch * 3) / 4, { steps: 8 });
  await expect(page.locator('.wc-drop-bar')).toBeHidden();
  await expect(page.locator('.wc-drop-ghost')).toBeVisible();
  expect((await box(page, '.wc-drop-ghost')).y).toBe(0);
  await page.mouse.move(o.x + 300, o.y + ch / 4, { steps: 2 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-dock', 'top');
  await page.mouse.up();

  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: 0, y: 0, width: (cols - 34) * cw, height: 10 * ch });
  expect(await box(page, '.wc-game')).toEqual({ x: 0, y: 11 * ch, width: (cols - 34) * cw, height: (rows - 12) * ch });
  // Wide case (ADR 0102): the input row as wide as the game pane.
  expect(await box(page, '.wc-input-slot')).toEqual({ x: 0, y: (rows - 1) * ch, width: (cols - 34) * cw, height: ch });
  const top = await page.evaluate(() => window.__wc!.settings.get().layout.docks.top);
  expect(top).toEqual({ tracks: [{ size: 10, items: [{ id: 'comm', desired: 30 }] }] });

  // The gap row under the top dock resizes it.
  const gapY = o.y + 10 * ch + ch / 2;
  await page.mouse.move(o.x + 300, gapY);
  await page.mouse.down();
  await page.mouse.move(o.x + 300, gapY + 4 * ch, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ height: 14 * ch });
  await expect(page.locator('.wc-input-field')).toBeFocused();
});

test('drag a pane to the bottom screen edge docks it under the input row, the full screen width', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  const o = await origin(page);
  const comm = await box(page, '.wc-pane-comm');
  await page.mouse.move(o.x + comm.x + 6 * cw, o.y + comm.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(o.x + 300, o.y + rows * ch - ch / 2, { steps: 8 });
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-dock', 'bottom');
  await page.mouse.up();

  const gw = (cols - 34) * cw;
  // Game, input row, gap row, bottom dock (10 rows) across the screen (ADR 0101); wide case
  // (ADR 0102): the input row as wide as the game, the right column down to the gap row.
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: 0, y: (rows - 10) * ch, width: cols * cw, height: 10 * ch });
  expect(await box(page, '.wc-game')).toEqual({ x: 0, y: 0, width: gw, height: (rows - 12) * ch });
  expect(await box(page, '.wc-input-slot')).toEqual({ x: 0, y: (rows - 12) * ch, width: gw, height: ch });
  const ui = await box(page, '.wc-pane-ui');
  expect(ui.y + ui.height).toBe((rows - 11) * ch);

  // The gap row between the input row and the bottom dock resizes it, also under the right dock.
  const gapY = o.y + (rows - 11) * ch + ch / 2;
  await page.mouse.move(o.x + (cols - 10) * cw, gapY);
  await page.mouse.down();
  await page.mouse.move(o.x + (cols - 10) * cw, gapY - 3 * ch, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ y: (rows - 13) * ch, height: 13 * ch });
  expect(await box(page, '.wc-input-slot')).toMatchObject({ y: (rows - 15) * ch });
  await expect(page.locator('.wc-input-field')).toBeFocused();
});

test('dock and pane resize persist across a reload', async ({ page }) => {
  const { cw, ch, cols } = await open(page);
  const o = await origin(page);
  // The gap column between the game pane and the right dock.
  const gapX = o.x + (cols - 34) * cw + cw / 2;
  await page.mouse.move(gapX, o.y + 200);
  expect(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [gapX, o.y + 200])).toBe('col-resize');
  await page.mouse.down();
  await page.mouse.move(gapX - 5 * cw, o.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => box(page, '.wc-pane-character')).toMatchObject({ width: 38 * cw });

  // The boundary between Character and Timers: the separator on Timers' top, 9 content rows and a heading down (ADR 0178).
  const by = o.y + 10 * ch;
  await page.mouse.move(o.x + (cols - 20) * cw, by);
  await page.mouse.down();
  await page.mouse.move(o.x + (cols - 20) * cw, by + 2 * ch, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => box(page, '.wc-pane-character')).toMatchObject({ height: 12 * ch });
  await expect(page.locator('.wc-input-field')).toBeFocused();
  const timers = (await box(page, '.wc-pane-timers')).height;

  await page.evaluate(() => window.__wc!.settings.flush());
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await metrics(page);
  await expect.poll(() => box(page, '.wc-pane-character')).toMatchObject({ width: 38 * cw, height: 12 * ch });
  expect((await box(page, '.wc-pane-timers')).height).toBe(timers);
});

test('a drag shows its cursor on a shield over the cockpit, gone after the drop', async ({ page }) => {
  const { cw, ch, cols } = await open(page);
  const o = await origin(page);
  /** The topmost element at (x, y), whether it is the shield, and its cursor. */
  const at = (x: number, y: number) =>
    page.evaluate(([px, py]) => {
      const el = document.elementFromPoint(px!, py!)!;
      return { shield: el.classList.contains('wc-drag-shield'), cursor: getComputedStyle(el).cursor };
    }, [x, y]);
  const shield = page.locator('.wc-drag-shield');
  await expect(shield).toBeHidden();

  // Dock resize: the shield carries col-resize over the gap and over the output text.
  const gapX = o.x + (cols - 34) * cw + cw / 2;
  await page.mouse.move(gapX, o.y + 200);
  await page.mouse.down();
  await page.mouse.move(gapX - 3 * cw, o.y + 200, { steps: 3 });
  await expect(shield).toBeVisible();
  expect(await at(gapX - 3 * cw, o.y + 200)).toEqual({ shield: true, cursor: 'col-resize' });
  expect(await at(o.x + 100, o.y + 100)).toEqual({ shield: true, cursor: 'col-resize' });
  await page.mouse.up();
  await expect(shield).toBeHidden();
  await expect.poll(() => box(page, '.wc-pane-character')).toMatchObject({ width: 36 * cw });
  expect((await at(o.x + 100, o.y + 100)).shield).toBe(false);

  // Boundary between two panes (the separator on the lower one's top, ADR 0178): row-resize.
  const by = o.y + 10 * ch;
  await page.mouse.move(o.x + (cols - 20) * cw, by);
  await page.mouse.down();
  await page.mouse.move(o.x + (cols - 20) * cw, by + ch, { steps: 3 });
  expect(await at(o.x + (cols - 20) * cw, by + ch)).toEqual({ shield: true, cursor: 'row-resize' });
  await page.mouse.up();
  await expect(shield).toBeHidden();

  // Moving a pane: no shield before the drag threshold, grabbing once it moves.
  const comm = await box(page, '.wc-pane-comm');
  const gx = o.x + comm.x + 6 * cw;
  const gy = o.y + comm.y + ch / 2;
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await expect(shield).toBeHidden();
  await page.mouse.move(o.x + 300, o.y + 300, { steps: 5 });
  expect(await at(o.x + 300, o.y + 300)).toEqual({ shield: true, cursor: 'grabbing' });
  // Drop it over the game: it floats, so the drop reached the drag logic.
  await page.mouse.up();
  await expect(shield).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.__wc!.settings.get().layout.floating.map((f) => f.id)))
    .toContain('comm');

  // Floating pane edges and corners: their own resize cursors.
  for (const [edge, cursor] of [
    ['se', 'nwse-resize'],
    ['w', 'ew-resize'],
    ['n', 'ns-resize'],
    ['ne', 'nesw-resize'],
  ] as const) {
    // The drop's relayout may land a frame after the setting: aim once the handle is where it is measured.
    let hx = 0;
    let hy = 0;
    await expect
      .poll(async () => {
        const h = await box(page, `.wc-pane-comm .wc-float-handle[data-edge="${edge}"]`);
        hx = o.x + h.x + h.width / 2;
        hy = o.y + h.y + h.height / 2;
        return page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest<HTMLElement>('.wc-float-handle')?.dataset.edge ?? null, [hx, hy]);
      }, { message: edge })
      .toBe(edge);
    await page.mouse.move(hx, hy);
    await page.mouse.down();
    expect(await at(hx, hy), edge).toEqual({ shield: true, cursor });
    await page.mouse.up();
    await expect(shield).toBeHidden();
  }
  // A framed float's side and bottom bands cover the whole border cell.
  for (const edge of ['w', 'e'] as const) {
    expect((await box(page, `.wc-pane-comm .wc-float-handle[data-edge="${edge}"]`)).width, edge).toBe(cw);
  }
  expect((await box(page, '.wc-pane-comm .wc-float-handle[data-edge="s"]')).height).toBe(ch);
});

test('docked panes resize from the edge cell and the separators, not from their own sides (ADR 0178)', async ({ page }) => {
  const { cw, ch } = await open(page);
  const o = await origin(page);
  const cursorAt = (x: number, y: number) =>
    page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [x, y]);
  const c = await box(page, '.wc-pane-character');
  // The edge cell left of the right dock (the strip toward the game) resizes the dock.
  expect(await cursorAt(o.x + c.x - cw / 2, o.y + c.y + 3 * ch)).toBe('col-resize');
  // The pane's own left side (its half-cell inset) does not: no frame there any more.
  expect(await cursorAt(o.x + c.x + cw / 4, o.y + c.y + 3 * ch)).not.toBe('col-resize');
  // The separator on the next pane's top: row-resize either side of the line.
  expect(await cursorAt(o.x + c.x + 5 * cw, o.y + c.y + c.height - 2)).toBe('row-resize');
  expect(await cursorAt(o.x + c.x + 5 * cw, o.y + c.y + c.height + 2)).toBe('row-resize');
  // A row up it is the pane's own again.
  expect(await cursorAt(o.x + c.x + 5 * cw, o.y + c.y + c.height - ch)).not.toBe('row-resize');
  // The handles say what they are.
  expect(await page.locator('.wc-handle[data-kind="edge"]').count()).toBe(1);
  expect(await page.locator('.wc-handle[data-kind="sep"]').count()).toBe(4);
});

test('dock tracks: a second column by drag, track boundary resize, reload, empty track removed', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  const o = await origin(page);
  // The legacy layout's right dock is one track of plain panes (no split).
  const lanes = () =>
    page.evaluate(() =>
      window.__wc!.settings.get().layout.docks.right.tracks.map((t) => [t.size, t.items.map((p) => ('id' in p ? p.id : 'split'))] as const),
    );

  // The right column's height for a game column `g` cells wide (ADR 0102): the full
  // height when the input row leaves 50 cells to type, else down to the input row.
  const colH = async (g: number): Promise<number> => ((await wideFor(page, g)) ? rows : rows - 1) * ch;

  // Drag Comm to the dock's edge strip toward the game (its gap cell, ADR 0179): a vertical
  // bar along the whole dock edge, and a new column inside it.
  const comm = await box(page, '.wc-pane-comm');
  await page.mouse.move(o.x + comm.x + 6 * cw, o.y + comm.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(o.x + (cols - 34) * cw + cw / 2, o.y + 300, { steps: 8 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-kind', 'track');
  const bar = await box(page, '.wc-drop-bar');
  expect(bar.height).toBe(await colH(cols - 34));
  expect(Math.abs(bar.x + bar.width / 2 - (cols - 33) * cw)).toBeLessThanOrEqual(1);
  await page.mouse.up();
  await expect.poll(lanes).toEqual([
    [33, ['character', 'timers', 'group', 'ui']],
    [33, ['comm']],
  ]);
  const h67 = await colH(cols - 67);
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: (cols - 66) * cw, y: 0, width: 33 * cw, height: h67 });
  const gameW = (cols - 67) * cw;
  expect(await box(page, '.wc-game')).toMatchObject({ x: 0, width: gameW });
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // The boundary between the columns (the right part of the inner column's
  // last column) moves cells between them; the game pane keeps its width.
  const bx = o.x + (cols - 33) * cw - 2;
  await page.mouse.move(bx, o.y + 300);
  expect(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [bx, o.y + 300])).toBe('col-resize');
  await page.mouse.down();
  await page.mouse.move(bx - 5 * cw, o.y + 300, { steps: 5 });
  await page.mouse.up();
  await expect.poll(lanes).toEqual([
    [38, ['character', 'timers', 'group', 'ui']],
    [28, ['comm']],
  ]);
  await expect.poll(() => box(page, '.wc-pane-character')).toMatchObject({ x: (cols - 38) * cw, width: 38 * cw });
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ x: (cols - 66) * cw, width: 28 * cw });
  expect(await box(page, '.wc-game')).toMatchObject({ width: gameW });

  // The gap next to the game pane resizes the dock: both columns in proportion (ADR 0179), 66 → 63 cells.
  const gapX = o.x + (cols - 67) * cw + cw / 2;
  await page.mouse.move(gapX, o.y + 300);
  await page.mouse.down();
  await page.mouse.move(gapX + 3 * cw, o.y + 300, { steps: 3 });
  await page.mouse.up();
  await expect.poll(lanes).toEqual([
    [36, ['character', 'timers', 'group', 'ui']],
    [27, ['comm']],
  ]);
  await expect.poll(() => box(page, '.wc-game')).toMatchObject({ width: (cols - 64) * cw });

  // A reload keeps both columns.
  await page.evaluate(() => window.__wc!.settings.flush());
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await metrics(page);
  const h64 = await colH(cols - 64);
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: (cols - 63) * cw, y: 0, width: 27 * cw, height: h64 });
  expect(await box(page, '.wc-pane-character')).toMatchObject({ x: (cols - 36) * cw, width: 36 * cw });

  // Moving the last pane out of the inner column removes it; the game pane
  // gets the space back.
  const c2 = await box(page, '.wc-pane-comm');
  await page.mouse.move(o.x + c2.x + 6 * cw, o.y + c2.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(o.x + (cols - 20) * cw, o.y + 2 * ch, { steps: 8 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await page.mouse.up();
  await expect.poll(lanes).toEqual([[36, ['comm', 'character', 'timers', 'group', 'ui']]]);
  await expect.poll(() => box(page, '.wc-game')).toMatchObject({ width: (cols - 37) * cw });
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ x: (cols - 36) * cw, y: 0, width: 36 * cw });
});

test('dock tracks: a second row in the bottom dock from its edge strip toward the game', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  const o = await origin(page);
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      d.layout.docks.bottom.tracks = [{ size: 10, items: track.items.filter((p) => 'id' in p && p.id === 'comm') }];
      track.items = track.items.filter((p) => 'parts' in p || p.id !== 'comm');
    }),
  );
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ y: (rows - 10) * ch, height: 10 * ch });
  // UI to the gap row above the bottom dock (ADR 0179): a horizontal bar, a new row above it.
  const ui = await box(page, '.wc-pane-ui');
  await page.mouse.move(o.x + ui.x + 6 * cw, o.y + ui.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(o.x + 300, o.y + (rows - 11) * ch + ch / 2, { steps: 8 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  expect((await box(page, '.wc-drop-bar')).width).toBe(cols * cw);
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.__wc!.settings.get().layout.docks.bottom.tracks.map((t) => [t.size, t.items.map((p) => ('id' in p ? p.id : 'split'))])))
    .toEqual([
      [10, ['comm']],
      [10, ['ui']],
    ]);
  await expect.poll(() => box(page, '.wc-pane-ui')).toEqual({ x: 0, y: (rows - 20) * ch, width: cols * cw, height: 10 * ch });
  expect(await box(page, '.wc-input-slot')).toMatchObject({ y: (rows - 22) * ch });
});

/** Presses at (x, y) cockpit px, moves to (x2, y2) in steps (the drop is the caller's). */
async function dragTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const o = await origin(page);
  await page.mouse.move(o.x + from.x, o.y + from.y);
  await page.mouse.down();
  await page.mouse.move(o.x + to.x, o.y + to.y, { steps: 8 });
}

test('splits: the map over a split of two right parts, a pane under it, resize, reload, a part emptied dissolves the split', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { cw, ch, cols } = await open(page);
  // One right track of 66 with a split (ADR 0179; what two lanes of 33 with a span migrate to):
  // part 0 (at the screen edge) = Character, Timers, Group, UI; part 1 = Comm, Map.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      const take = (ids: string[]) => track.items.flatMap((p) => ('id' in p && ids.includes(p.id) ? [p] : []));
      d.layout.docks.right.tracks = [
        {
          size: 66,
          items: [
            {
              parts: [
                { weight: 33, panes: take(['character', 'timers', 'group', 'ui']) },
                { weight: 33, panes: [...take(['comm']), { id: 'map', desired: 20 }] },
              ],
            },
          ],
        },
      ];
      d.layout.floating = d.layout.floating.filter((f) => f.id !== 'map');
      d.panes.map.on = true;
    }),
  );
  const dockX = (cols - 66) * cw;
  await expect.poll(() => box(page, '.wc-pane-map')).toMatchObject({ x: dockX, width: 33 * cw });

  // Map by its title row to the split's first row over the outer part:
  // a track-wide bar and a dashed outline of the box it gets.
  let map = await box(page, '.wc-pane-map');
  await dragTo(page, { x: map.x + 6 * cw, y: map.y + ch / 2 }, { x: (cols - 20) * cw, y: ch / 2 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-span', '');
  expect(await box(page, '.wc-drop-bar')).toMatchObject({ x: dockX, width: 66 * cw });
  await expect(page.locator('.wc-drop-ghost')).toBeVisible();
  await expect(page.locator('.wc-drop-ghost')).toHaveAttribute('data-span', '');
  const ghost = await box(page, '.wc-drop-ghost');
  expect(ghost).toMatchObject({ x: dockX, y: 0, width: 66 * cw });
  await page.mouse.up();
  await expect(page.locator('.wc-drop-ghost')).toBeHidden();
  // An item of the track, just before the split.
  await expect.poll(() => dockShape(page)).toEqual([['map', [['character', 'timers', 'group', 'ui'], ['comm']]]]);
  await expect.poll(() => box(page, '.wc-pane-map')).toEqual(ghost);
  map = await box(page, '.wc-pane-map');
  // The parts below it.
  expect(await box(page, '.wc-pane-character')).toMatchObject({ x: (cols - 33) * cw, y: map.height, width: 33 * cw });
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ x: dockX, y: map.height, width: 33 * cw });
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // UI into the track's own stack, under the map (the lower half of the map).
  let ui = await box(page, '.wc-pane-ui');
  await dragTo(page, { x: ui.x + 6 * cw, y: ui.y + ch / 2 }, { x: dockX + 40 * cw, y: map.y + map.height - 1.5 * ch });
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-span', '');
  await expect(page.locator('.wc-drop-ghost')).toBeVisible();
  await page.mouse.up();
  await expect.poll(() => dockShape(page)).toEqual([['map', 'ui', [['character', 'timers', 'group'], ['comm']]]]);
  await expect.poll(() => box(page, '.wc-pane-ui')).toMatchObject({ x: dockX, y: map.height, width: 66 * cw });

  // The boundary between the track's panes and the split (the lower part of
  // UI's last row): UI grows, the first pane of each part shrinks.
  ui = await box(page, '.wc-pane-ui');
  const char0 = await box(page, '.wc-pane-character');
  const comm0 = await box(page, '.wc-pane-comm');
  const hy = ui.y + ui.height - 2;
  const hx = (await origin(page)).x + dockX + 20 * cw;
  const oy = (await origin(page)).y;
  expect(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [hx, oy + hy])).toBe('row-resize');
  // The handle names the track and the items either side of the boundary (ADR 0179): UI (item 1) and the split (item 2).
  await expect(page.locator('.wc-handle[data-span]')).toHaveCount(1);
  await expect(page.locator('.wc-handle[data-span]')).toHaveAttribute('data-span', '0.1.2');
  // And the boundary between the two parts: their indexes in the split, with its track and item.
  const partHandle = page.locator('.wc-handle[data-outer][data-item]');
  await expect(partHandle).toHaveCount(1);
  expect(await partHandle.evaluate((h: HTMLElement) => ({ ...h.dataset }))).toMatchObject({ kind: 'split', dock: 'right', track: '0', item: '2', outer: '0', inner: '1' });
  await page.mouse.move(hx, oy + hy);
  await page.mouse.down();
  await page.mouse.move(hx, oy + hy + 3 * ch, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => box(page, '.wc-pane-ui')).toMatchObject({ y: ui.y, height: ui.height + 3 * ch });
  expect(await box(page, '.wc-pane-character')).toMatchObject({ y: char0.y + 3 * ch, height: char0.height - 3 * ch });
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ y: comm0.y + 3 * ch, height: comm0.height - 3 * ch });
  expect(await box(page, '.wc-pane-map')).toEqual(map);

  // A reload keeps it.
  ui = await box(page, '.wc-pane-ui');
  await page.evaluate(() => window.__wc!.settings.flush());
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await metrics(page);
  await expect.poll(() => box(page, '.wc-pane-ui')).toEqual(ui);
  expect(await box(page, '.wc-pane-map')).toEqual(map);

  // The upper half of the outer part's first pane, below its title row:
  // into that part, no track-wide bar.
  const char1 = await box(page, '.wc-pane-character');
  await dragTo(page, { x: ui.x + 6 * cw, y: ui.y + ch / 2 }, { x: char1.x + 10 * cw, y: char1.y + 1.5 * ch });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).not.toHaveAttribute('data-span');
  // The outline of the box it gets, in the part (every dock target has one, stage 83 I2).
  await expect(page.locator('.wc-drop-ghost')).toHaveAttribute('data-kind', 'dock');
  expect(await box(page, '.wc-drop-ghost')).toMatchObject({ x: char1.x, width: 33 * cw });
  await page.mouse.up();
  await expect.poll(() => dockShape(page)).toEqual([['map', [['ui', 'character', 'timers', 'group'], ['comm']]]]);

  // The map back into the inner part: the track holds the split only.
  map = await box(page, '.wc-pane-map');
  const comm = await box(page, '.wc-pane-comm');
  await dragTo(page, { x: map.x + 6 * cw, y: map.y + ch / 2 }, { x: comm.x + 10 * cw, y: comm.y + comm.height - 2 * ch });
  await page.mouse.up();
  await expect.poll(() => dockShape(page)).toEqual([[[['ui', 'character', 'timers', 'group'], ['comm', 'map']]]]);
  await expect.poll(() => box(page, '.wc-pane-map')).toMatchObject({ x: dockX, width: 33 * cw });

  // With the map above the split again, emptying the inner part dissolves the split into its
  // track: the outer part's panes become items in its place.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      const split = track.items[0]!;
      if (!('parts' in split)) throw new Error('no split');
      const inner = split.parts[1]!;
      track.items.unshift(...inner.panes.filter((p) => p.id === 'map'));
      inner.panes = inner.panes.filter((p) => p.id !== 'map');
    }),
  );
  await expect.poll(() => dockShape(page)).toEqual([['map', [['ui', 'character', 'timers', 'group'], ['comm']]]]);
  await expect.poll(() => box(page, '.wc-pane-map')).toMatchObject({ x: dockX, y: 0, width: 66 * cw });
  const comm2 = await box(page, '.wc-pane-comm');
  const group = await box(page, '.wc-pane-group');
  await dragTo(page, { x: comm2.x + 6 * cw, y: comm2.y + ch / 2 }, { x: group.x + 10 * cw, y: group.y + group.height - 2 * ch });
  await page.mouse.up();
  await expect.poll(() => dockShape(page)).toEqual([['map', 'ui', 'character', 'timers', 'group', 'comm']]);
  // ADR 0179 "Width": the track keeps its 66 cells (the lanes model folded the dock to the one lane left, 33 wide).
  expect(await page.evaluate(() => window.__wc!.settings.get().layout.docks.right.tracks.map((t) => t.size))).toEqual([66]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ x: dockX, width: 66 * cw });
  expect(await box(page, '.wc-pane-map')).toMatchObject({ x: dockX, y: 0, width: 66 * cw });
  expect(errors).toEqual([]);
});

test('splits: a part from the edge band of a part, the part boundary, a hidden part gives its width to the others (ADR 0179)', async ({ page }) => {
  const { cw, ch, cols } = await open(page);
  // One right track of 60: Character, then a split Group (at the screen edge) | Timers, then Comm and UI.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      d.layout.docks.right.tracks = [
        {
          size: 60,
          items: [
            { id: 'character', desired: 9 },
            {
              parts: [
                { weight: 30, panes: [{ id: 'group', desired: 10 }] },
                { weight: 30, panes: [{ id: 'timers', desired: 10 }] },
              ],
            },
            { id: 'comm', desired: 10 },
            { id: 'ui', desired: 5 },
          ],
        },
      ];
    }),
  );
  const dockX = (cols - 60) * cw;
  await expect.poll(() => box(page, '.wc-pane-timers')).toMatchObject({ x: dockX, width: 30 * cw });
  expect(await box(page, '.wc-pane-group')).toMatchObject({ x: (cols - 30) * cw, width: 30 * cw });
  const gameW = (await box(page, '.wc-game')).width;

  // Comm to the game-side (left) edge band of Timers' part: a bar along that part's edge, and a new
  // part there. The track keeps its width and the three parts share it (before ADR 0179 such a drop
  // made a new lane and the dock grew).
  const timers = await box(page, '.wc-pane-timers');
  const comm = await box(page, '.wc-pane-comm');
  await dragTo(page, { x: comm.x + 6 * cw, y: comm.y + ch / 2 }, { x: timers.x + cw / 2, y: timers.y + 3 * ch });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).not.toHaveAttribute('data-span');
  const bar = await box(page, '.wc-drop-bar');
  expect(Math.abs(bar.x + bar.width / 2 - dockX)).toBeLessThanOrEqual(1);
  expect(bar.height).toBe(timers.height);
  await page.mouse.up();
  await expect.poll(() => dockShape(page)).toEqual([['character', [['group'], ['timers'], ['comm']], 'ui']]);
  expect(await page.evaluate(() => window.__wc!.settings.get().layout.docks.right.tracks.map((t) => t.size))).toEqual([60]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ x: dockX, y: timers.y });
  expect((await box(page, '.wc-game')).width).toBe(gameW);
  const widths = async (): Promise<number[]> => {
    const out: number[] = [];
    for (const id of ['group', 'timers', 'comm']) out.push(Math.round((await box(page, `.wc-pane-${id}`)).width / cw));
    return out;
  };
  const w0 = await widths();
  expect(w0.reduce((a, b) => a + b, 0)).toBe(60);
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // The boundary between the parts of Timers and Comm moves cells between the two; the track and the game keep their widths.
  await expect(page.locator('.wc-handle[data-outer][data-item]')).toHaveCount(2);
  const o = await origin(page);
  const t1 = await box(page, '.wc-pane-timers');
  const bx = o.x + t1.x - 2;
  const by = o.y + t1.y + 3 * ch;
  expect(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [bx, by])).toBe('col-resize');
  await page.mouse.move(bx, by);
  await page.mouse.down();
  await page.mouse.move(bx + 4 * cw, by, { steps: 4 });
  await page.mouse.up();
  await expect.poll(widths).toEqual([w0[0]!, w0[1]! - 4, w0[2]! + 4]);
  expect((await box(page, '.wc-game')).width).toBe(gameW);
  // The weights written are the shown cell widths.
  expect(
    await page.evaluate(() => {
      const split = window.__wc!.settings.get().layout.docks.right.tracks[0]!.items[1]!;
      return 'parts' in split ? split.parts.map((q) => q.weight) : null;
    }),
  ).toEqual([w0[0]!, w0[1]! - 4, w0[2]! + 4]);

  // Hiding the one pane of a part gives its width to the other parts: the dock is as wide as before
  // (ADR 0179 "Width"; a lane whose panes were all hidden was left out and the dock got narrower).
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { on: false } } }));
  await expect(page.locator('.wc-pane-comm')).toBeHidden();
  await expect.poll(async () => (await widths()).slice(0, 2).reduce((a, b) => a + b, 0)).toBe(60);
  expect(await box(page, '.wc-pane-timers')).toMatchObject({ x: dockX });
  expect((await box(page, '.wc-game')).width).toBe(gameW);
  expect(await box(page, '.wc-pane-character')).toMatchObject({ x: dockX, width: 60 * cw });
});

test('splits: a bottom-dock pane before a split covers both rows; a float joins a track with a split from over its panes', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  // Bottom dock: one track of 20 rows with a split, Comm (at the screen edge) under UI.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      const take = (id: 'comm' | 'ui') => ({ id, desired: 30 });
      d.layout.docks.bottom.tracks = [
        {
          size: 20,
          items: [
            {
              parts: [
                { weight: 10, panes: [take('comm')] },
                { weight: 10, panes: [take('ui')] },
              ],
            },
          ],
        },
      ];
      track.items = track.items.filter((p) => 'parts' in p || (p.id !== 'comm' && p.id !== 'ui'));
    }),
  );
  // The bottom dock spans the screen width (ADR 0101).
  const dockW = cols;
  await expect.poll(() => box(page, '.wc-pane-ui')).toMatchObject({ y: (rows - 20) * ch, height: 10 * ch });
  // Group to the left end of the rows (the split's first columns): a
  // vertical bar the whole dock high, an outline of the box.
  const group = await box(page, '.wc-pane-group');
  await dragTo(page, { x: group.x + 6 * cw, y: group.y + ch / 2 }, { x: 1.5 * cw, y: (rows - 5) * ch });
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-span', '');
  expect(await box(page, '.wc-drop-bar')).toMatchObject({ height: 20 * ch });
  await expect(page.locator('.wc-drop-ghost')).toBeVisible();
  const ghost = await box(page, '.wc-drop-ghost');
  await page.mouse.up();
  await expect.poll(() => dockShape(page, 'bottom')).toEqual([['group', [['comm'], ['ui']]]]);
  // It covers both rows at the left end; the rows are to its right.
  await expect.poll(() => box(page, '.wc-pane-group')).toEqual(ghost);
  const g = await box(page, '.wc-pane-group');
  expect(g).toMatchObject({ x: 0, y: (rows - 20) * ch, height: 20 * ch });
  expect(await box(page, '.wc-pane-ui')).toMatchObject({ x: g.width, y: (rows - 20) * ch, width: dockW * cw - g.width });
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ x: g.width, y: (rows - 10) * ch });

  // Right dock: one track of 63 with UI over a split of two parts; Comm floats.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      d.layout.docks.bottom = { tracks: [] };
      d.layout.docks.right = {
        tracks: [
          {
            size: 63,
            items: [
              { id: 'ui', desired: 6 },
              {
                parts: [
                  { weight: 33, panes: [{ id: 'character', desired: 9 }, { id: 'timers', desired: 8 }] },
                  { weight: 30, panes: [{ id: 'group', desired: 6 }] },
                ],
              },
            ],
          },
        ],
      };
      d.layout.floating = [...d.layout.floating, { id: 'comm', x: 5, y: 5, w: 30, h: 10 }];
    }),
  );
  await expect.poll(() => box(page, '.wc-pane-ui')).toMatchObject({ x: (cols - 63) * cw, y: 0, width: 63 * cw });
  const ui = await box(page, '.wc-pane-ui');
  // Over the track's own panes the float joins them (ADR 0179: a float docks from anywhere over a
  // dock): the upper half of UI, before it.
  const comm = await box(page, '.wc-pane-comm');
  await dragTo(page, { x: comm.x + 4 * cw, y: comm.y + ch / 2 }, { x: (cols - 30) * cw, y: ui.y + ch * 1.5 });
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-span', '');
  await page.mouse.up();
  await expect.poll(() => dockShape(page)).toEqual([['comm', 'ui', [['character', 'timers'], ['group']]]]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ x: (cols - 63) * cw, y: 0, width: 63 * cw });
});

test('too-small window shows a notice and recovers', async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 400, height: 250 });
  await expect(page.locator('.wc-too-small')).toBeVisible();
  await expect(page.locator('.wc-too-small')).toContainText('Window too small');
  await expect(page.locator('.wc-input-slot')).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('.wc-too-small')).toBeHidden();
  await expect(page.locator('.wc-input-field')).toBeFocused();
});

test('narrow window collapses the side dock and restores it when widened', async ({ page }) => {
  const { cw } = await open(page);
  // 62 columns: 62 − 34 < 30.
  await page.setViewportSize({ width: Math.ceil(62.5 * cw), height: 900 });
  await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-collapsed', 'right');
  for (const id of ORDER) await expect(page.locator(`.wc-pane-${id}`)).toBeHidden();
  const { cols } = await metrics(page);
  expect((await box(page, '.wc-game')).width).toBe(cols * cw);
  // The side panes stay on (the map too: on by default; Statistics is off by default, ADR 0109).
  expect(
    await page.evaluate(() => Object.entries(window.__wc!.settings.get().panes).every(([id, p]) => id === 'statistics' || p?.on)),
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-collapsed', '');
  for (const id of ORDER) await expect(page.locator(`.wc-pane-${id}`)).toBeVisible();
});

/** Left dock (20): Group; right dock: Character, Timers, UI; bottom dock (8): Comm. */
async function threeDocks(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      d.layout.docks.left.tracks = [{ size: 20, items: track.items.filter((p) => 'id' in p && p.id === 'group') }];
      d.layout.docks.bottom.tracks = [{ size: 8, items: track.items.filter((p) => 'id' in p && p.id === 'comm') }];
      track.items = track.items.filter((p) => 'parts' in p || (p.id !== 'group' && p.id !== 'comm'));
    }),
  );
}

/** The docks' gap resize handles (not the track, part, pane, border or split-boundary ones). */
const dockHandles = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.wc-handle[data-dock]:not([data-border]):not([data-a]):not([data-outer]):not([data-span])')].map((h) => ({
      dock: h.dataset.dock,
      top: parseFloat(h.style.top),
      height: parseFloat(h.style.height),
      left: parseFloat(h.style.left),
      width: parseFloat(h.style.width),
    })),
  );

test('dock structure, wide case (ADR 0102): the right dock down to the bottom dock, the bar left of it', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  await threeDocks(page);
  // Bottom dock rows rows−8.., gap row rows−9, input row rows−10.
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: 0, y: (rows - 8) * ch, width: cols * cw, height: 8 * ch });
  const gw = cols - 21 - 34;
  expect(await wideFor(page, gw)).toBe(true);
  expect(await inputSpan(page)).toBe('game');
  expect(await box(page, '.wc-pane-group')).toEqual({ x: 0, y: 0, width: 20 * cw, height: (rows - 9) * ch });
  expect(await box(page, '.wc-game')).toEqual({ x: 21 * cw, y: 0, width: gw * cw, height: (rows - 10) * ch });
  // The input row under the game pane only.
  expect(await box(page, '.wc-input-slot')).toEqual({ x: 21 * cw, y: (rows - 10) * ch, width: gw * cw, height: ch });
  // The right dock ends at the gap row, like the left one, beside the input row.
  const ui = await box(page, '.wc-pane-ui');
  expect(ui.y + ui.height).toBe((rows - 9) * ch);
  expect(ui.x).toBe((cols - 33) * cw);
  // The menu bar ends at the game column's right edge, left of the right gap column and dock.
  const bar = await box(page, '.wc-menubar');
  expect(bar.y).toBe((rows - 10) * ch);
  expect(Math.abs(bar.x + bar.width - (21 + gw) * cw)).toBeLessThanOrEqual(0.5);
  expect(bar.x + bar.width).toBeLessThanOrEqual(ui.x - cw + 0.5);
  // Both side docks' handles end at the gap row; the bottom one spans the screen.
  const handles = await dockHandles(page);
  expect(handles.find((h) => h.dock === 'right')).toMatchObject({ top: 0, height: (rows - 9) * ch });
  expect(handles.find((h) => h.dock === 'left')).toMatchObject({ top: 0, height: (rows - 9) * ch });
  expect(handles.find((h) => h.dock === 'bottom')).toMatchObject({ left: 0, width: cols * cw, top: (rows - 9) * ch });
});

test('dock structure, narrow case (ADR 0101): the right dock above the input row, the bar under it, the bottom dock across the screen', async ({ page }) => {
  const { cw } = await open(page);
  await threeDocks(page);
  // 120 columns: a 65-cell game column leaves fewer than 50 cells to type beside the bar.
  await page.setViewportSize({ width: Math.ceil(120.5 * cw), height: 900 });
  const { ch, cols, rows } = await metrics(page);
  const gw = cols - 21 - 34;
  expect(await wideFor(page, gw)).toBe(false);
  await expect.poll(() => inputSpan(page)).toBe('screen');
  // Bottom dock rows rows−8.., gap row rows−9, input row rows−10.
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: 0, y: (rows - 8) * ch, width: cols * cw, height: 8 * ch });
  expect(await box(page, '.wc-pane-group')).toEqual({ x: 0, y: 0, width: 20 * cw, height: (rows - 9) * ch });
  expect(await box(page, '.wc-game')).toEqual({ x: 21 * cw, y: 0, width: gw * cw, height: (rows - 10) * ch });
  expect(await box(page, '.wc-input-slot')).toEqual({ x: 21 * cw, y: (rows - 10) * ch, width: (cols - 21) * cw, height: ch });
  // Its panes end a row above the input row: that last row is the edge row toward it (ADR 0178).
  const ui = await box(page, '.wc-pane-ui');
  expect(ui.y + ui.height).toBe((rows - 11) * ch);
  expect(ui.x).toBe((cols - 33) * cw);
  // The menu bar ends at the screen edge, under the right dock.
  const bar = await box(page, '.wc-menubar');
  expect(bar.y).toBe((rows - 10) * ch);
  expect(Math.abs(bar.x + bar.width - cols * cw)).toBeLessThanOrEqual(0.5);
  expect(bar.x).toBeGreaterThanOrEqual(ui.x);
  // The right dock's resize handle ends above its edge row; the bottom one spans the screen.
  const handles = await dockHandles(page);
  expect(handles.find((h) => h.dock === 'right')).toMatchObject({ top: 0, height: (rows - 11) * ch });
  expect(handles.find((h) => h.dock === 'left')).toMatchObject({ top: 0, height: (rows - 9) * ch });
  expect(handles.find((h) => h.dock === 'bottom')).toMatchObject({ left: 0, width: cols * cw, top: (rows - 9) * ch });

  // Narrower: the left dock collapses; the game column and the input row take its width.
  await page.setViewportSize({ width: Math.ceil(80.5 * cw), height: 900 });
  await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-collapsed', 'left');
  const m = await metrics(page);
  await expect.poll(() => box(page, '.wc-input-slot')).toMatchObject({ x: 0, width: m.cols * cw });
  expect(await box(page, '.wc-game')).toMatchObject({ x: 0, width: (m.cols - 34) * cw });
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ x: 0, width: m.cols * cw });

  // Wide again: the right dock runs back down beside the input row.
  await page.setViewportSize({ width: Math.ceil((cols + 30.5) * cw), height: 900 });
  const w = await metrics(page);
  await expect.poll(() => inputSpan(page)).toBe('game');
  const ui2 = await box(page, '.wc-pane-ui');
  expect(ui2.y + ui2.height).toBe((w.rows - 9) * ch);
});

/** Floating panes other than the map (whose default entry stays backmost, ADR 0020). */
/** The floating panes but the default entries of the map and Statistics (both off here). */
const floating = (page: Page) =>
  page.evaluate(() => window.__wc!.settings.get().layout.floating.filter((f) => f.id !== 'map' && f.id !== 'statistics'));

test('floating pane: drop over the game, move, resize, reload, dock again', async ({ page }) => {
  const { cw, ch, cols, rows } = await open(page);
  const o = await origin(page);
  const grip = async (id: string, dx = 6): Promise<{ x: number; y: number }> => {
    const b = await box(page, `.wc-pane-${id}`);
    return { x: o.x + b.x + dx * cw + cw / 2, y: o.y + b.y + ch / 2 };
  };

  // Drag Comm out of the right dock over the game pane: an outline shows where.
  let g = await grip('comm');
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(o.x + 300, o.y + 300, { steps: 6 });
  await expect(page.locator('.wc-drop-ghost')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('.wc-drop-ghost')).toBeHidden();
  let x = Math.floor(300 / cw) - 6;
  let y = Math.floor(300 / ch);
  // A docked pane floats at the standard size, 36 × 14 cells.
  await expect.poll(() => floating(page)).toEqual([{ id: 'comm', x, y, w: 36, h: 14 }]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: x * cw, y: y * ch, width: 36 * cw, height: 14 * ch });
  await expect(page.locator('.wc-pane-comm')).toHaveAttribute('data-floating', '');
  // The docks and the game pane keep their places; Comm lies over the game.
  expect(await box(page, '.wc-game')).toEqual({ x: 0, y: 0, width: (cols - 34) * cw, height: (rows - 1) * ch });
  const style = await page.locator('.wc-pane-comm').evaluate((el) => ({
    z: getComputedStyle(el).zIndex,
    bg: getComputedStyle(el).backgroundColor,
  }));
  // Opaque None: the terminal background (z 10 and 11: the slots of the map and Statistics, ADR 0109).
  expect(style).toEqual({ z: '12', bg: 'rgb(0, 0, 0)' });
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // Move it by its title row.
  g = await grip('comm', 3);
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(g.x + 5 * cw, g.y + 3 * ch, { steps: 5 });
  await page.mouse.up();
  x += 5;
  y += 3;
  await expect.poll(() => floating(page)).toEqual([{ id: 'comm', x, y, w: 36, h: 14 }]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ x: x * cw, y: y * ch });

  // Resize from the bottom-right corner, then from the left edge.
  let b = await box(page, '.wc-pane-comm');
  const se = { x: o.x + b.x + b.width - cw / 2, y: o.y + b.y + b.height - ch / 2 };
  await page.mouse.move(se.x, se.y);
  expect(await page.evaluate(([px, py]) => getComputedStyle(document.elementFromPoint(px!, py!)!).cursor, [se.x, se.y])).toBe('nwse-resize');
  await page.mouse.down();
  await page.mouse.move(se.x + 4 * cw, se.y + 2 * ch, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => floating(page)).toEqual([{ id: 'comm', x, y, w: 40, h: 16 }]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ width: 40 * cw, height: 16 * ch });
  b = await box(page, '.wc-pane-comm');
  const w = { x: o.x + b.x + 2, y: o.y + b.y + b.height / 2 };
  await page.mouse.move(w.x, w.y);
  await page.mouse.down();
  await page.mouse.move(w.x - 3 * cw, w.y, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => floating(page)).toEqual([{ id: 'comm', x: x - 3, y, w: 43, h: 16 }]);
  x -= 3;
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: x * cw, y: y * ch, width: 43 * cw, height: 16 * ch });
  await expect(page.locator('.wc-pane-comm .wc-pane-frame')).toHaveText(' Comm ');
  // A floating pane keeps the ring outside its frame line opaque (ADR 0091).
  expect(await page.locator('.wc-pane-comm').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 0, 0)');
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // A reload keeps it.
  await page.evaluate(() => window.__wc!.settings.flush());
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await metrics(page);
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: x * cw, y: y * ch, width: 43 * cw, height: 16 * ch });

  // Over the right dock it docks where the bar shows (ADR 0179: no need to go to the screen
  // edge), with the outline of the box it gets.
  g = await grip('comm', 3);
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(o.x + (cols - 20) * cw, o.y + 3 * ch, { steps: 6 });
  await expect(page.locator('.wc-drop-bar')).toBeVisible();
  await expect(page.locator('.wc-drop-bar')).toHaveAttribute('data-dock', 'right');
  await expect(page.locator('.wc-drop-ghost')).toHaveAttribute('data-kind', 'dock');
  expect(await box(page, '.wc-drop-ghost')).toMatchObject({ x: (cols - 33) * cw, y: 0, width: 33 * cw });
  await page.mouse.up();
  await expect.poll(() => floating(page)).toEqual([]);
  await expect
    .poll(() => dockIds(page, 'right'))
    .toEqual(['comm', 'character', 'timers', 'group', 'ui']);
  await expect(page.locator('.wc-pane-comm')).not.toHaveAttribute('data-floating');
  expect(await box(page, '.wc-pane-comm')).toMatchObject({ x: (cols - 33) * cw, y: 0, width: 33 * cw });
});

test('floating panes come to front on a press and stay inside a smaller window', async ({ page }) => {
  const { cw, ch } = await open(page);
  const o = await origin(page);
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      track.items = track.items.filter((p) => 'parts' in p || (p.id !== 'comm' && p.id !== 'ui'));
      d.layout.floating = [
        { id: 'comm', x: 60, y: 30, w: 30, h: 12 },
        { id: 'ui', x: 70, y: 35, w: 30, h: 12 },
      ];
    }),
  );
  // z 10 is the map's slot (off); Statistics' slot (off, ADR 0109) is in front of the two.
  await expect(page.locator('.wc-pane-ui')).toHaveCSS('z-index', '12');
  // A click on Comm's content (where UI does not cover it) brings it to front
  // and returns the focus to the input.
  await page.mouse.click(o.x + 62 * cw, o.y + 33 * ch);
  await expect.poll(() => floating(page).then((f) => f.map((p) => p.id))).toEqual(['ui', 'comm']);
  await expect(page.locator('.wc-pane-comm')).toHaveCSS('z-index', '13');
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // A smaller window: both are moved inside it; the stored places are kept.
  await page.setViewportSize({ width: 800, height: 500 });
  const m = await metrics(page);
  for (const id of ['comm', 'ui']) {
    const b = await box(page, `.wc-pane-${id}`);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(m.cols * cw);
    expect(b.y + b.height).toBeLessThanOrEqual(m.rows * ch);
    expect(b.width).toBe(30 * cw);
  }
  expect((await box(page, '.wc-pane-ui')).x).toBe((m.cols - 30) * cw);
  // Too small: the notice, as for docked panes.
  await page.setViewportSize({ width: 400, height: 250 });
  await expect(page.locator('.wc-too-small')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('.wc-too-small')).toBeHidden();
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ x: 60 * cw, y: 30 * ch });
  expect(await floating(page)).toEqual([
    { id: 'ui', x: 70, y: 35, w: 30, h: 12 },
    { id: 'comm', x: 60, y: 30, w: 30, h: 12 },
  ]);
});

test('a tall docked pane dragged out floats at the standard 36 × 14 size', async ({ page }) => {
  // 1200 px: narrow enough for the narrow case with two side docks (ADR 0102).
  const { cw, ch, rows } = await open(page, 1200);
  const o = await origin(page);
  // Comm alone in the right column, a left dock as wide: the narrow case (ADR 0102), so it
  // runs from the top down to the edge row above the input row (ADR 0178).
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      d.layout.docks.left.tracks = [{ size: 33, items: track.items.filter((p) => 'parts' in p || p.id !== 'comm') }];
      track.items = track.items.filter((p) => 'id' in p && p.id === 'comm');
    }),
  );
  await expect.poll(() => box(page, '.wc-pane-comm')).toMatchObject({ y: 0, height: (rows - 2) * ch });
  const comm = await box(page, '.wc-pane-comm');
  await page.mouse.move(o.x + comm.x + 4 * cw + cw / 2, o.y + ch / 2);
  await page.mouse.down();
  const px = 45 * cw + cw / 2;
  const py = 12 * ch + ch / 2;
  await page.mouse.move(o.x + px, o.y + py, { steps: 6 });
  // The outline already shows the standard size.
  await expect.poll(() => box(page, '.wc-drop-ghost')).toEqual({ x: 41 * cw, y: 12 * ch, width: 36 * cw, height: 14 * ch });
  await page.mouse.up();
  await expect.poll(() => floating(page)).toEqual([{ id: 'comm', x: 41, y: 12, w: 36, h: 14 }]);
  await expect.poll(() => box(page, '.wc-pane-comm')).toEqual({ x: 41 * cw, y: 12 * ch, width: 36 * cw, height: 14 * ch });
  await expect(page.locator('.wc-input-field')).toBeFocused();
});

test('hovering a pane shows a close cross in its title row; clicking it hides the pane', async ({ page }) => {
  const { cw, ch } = await open(page);
  const o = await origin(page);
  const close = page.locator('.wc-pane-timers .wc-pane-close');
  await expect(close).toBeHidden();
  const timers = await box(page, '.wc-pane-timers');
  await page.mouse.move(o.x + timers.x + 4 * cw, o.y + timers.y + 3 * ch);
  await expect(close).toBeVisible();
  // " × " in the docked pane's heading row, at its right edge (ADR 0178; on a frame it sits one cell in, under the rim).
  const cross = await box(page, '.wc-pane-timers .wc-pane-close');
  expect(cross).toMatchObject({ x: timers.x + timers.width - 3 * cw, width: 3 * cw, y: timers.y, height: ch });
  await expect(page.locator('.wc-pane-character .wc-pane-close')).toBeHidden();

  await close.click();
  await expect(page.locator('.wc-pane-timers')).toBeHidden();
  expect(await page.evaluate(() => window.__wc!.settings.get().panes.timers.on)).toBe(false);
  // No drag started, and the focus is back in the input.
  expect(await page.evaluate(() => window.__wc!.settings.get().layout.floating.map((f) => f.id))).not.toContain('timers');
  await expect(page.locator('.wc-input-field')).toBeFocused();
});

for (const dpr of [1.25, 1.5]) {
  dprTest.describe(`frames at pixel ratio ${dpr}`, () => {
    dprTest.use({ dpr });
    dprTest('every frame line edge sits on a whole device pixel, equally thick (ADR 0091 "Frames")', async ({ dprPage: page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/?replay');
      await expect(page.locator('.wc-pane-character')).toBeVisible();
      await expectDpr(page, dpr);
      // The frames on floats (docked panes have none, ADR 0178), Comm docked.
      await page.evaluate(() =>
        window.__wc!.settings.update((d) => {
          const R = d.layout.docks.right;
          const all = R.tracks.flatMap((t) => t.items.flatMap((i) => ('parts' in i ? i.parts.flatMap((q) => q.panes) : [i])));
          R.tracks = [{ size: 33, items: all.filter((p) => p.id === 'comm') }];
          const out = all.filter((p) => p.id !== 'comm');
          out.forEach((p, i) => d.layout.floating.push({ id: p.id, x: 3 + i * 7, y: 2 + i * 6, w: 31, h: 11 }));
        }),
      );
      await expect(page.locator('.wc-pane-comm')).toBeVisible();
      // The layout follows the settings a frame later: wait for the floats' frames.
      await expect(page.locator('.wc-pane-ui')).toHaveAttribute('data-framed', '');
      await expect(page.locator('.wc-pane-comm')).toHaveAttribute('data-docked', '');
      // The dock's edge strips on whole device pixels too, all equally thick.
      const strips = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.wc-dock > .wc-dock-edge')].map((el) => {
          const r = el.getBoundingClientRect();
          const d = devicePixelRatio;
          return { t: (el.dataset.axis === 'v' ? r.width : r.height) * d, e: [r.left, r.top, r.right, r.bottom].map((v) => v * d) };
        }),
      );
      expect(strips.length).toBeGreaterThanOrEqual(1);
      for (const f of strips) {
        for (const v of f.e) expect(Math.abs(v - Math.round(v))).toBeLessThan(0.05);
        expect(Math.abs(f.t - strips[0]!.t)).toBeLessThan(0.05);
      }
      const frames = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.wc-cockpit > .wc-pane[data-framed]')]
          .filter((el) => !el.hidden)
          .map((el) => {
            const r = el.querySelector('.wc-pane-frame')!.getBoundingClientRect();
            const d = devicePixelRatio;
            return { t: parseFloat(el.style.getPropertyValue('--frame-t')) * d, e: [r.left, r.top, r.right, r.bottom].map((v) => v * d) };
          }),
      );
      expect(frames.length).toBeGreaterThanOrEqual(4);
      for (const f of frames) {
        for (const v of f.e) expect(Math.abs(v - Math.round(v))).toBeLessThan(0.05);
        expect(Math.abs(f.t - Math.round(f.t))).toBeLessThan(1e-3);
        expect(f.t).toBe(frames[0]!.t);
      }
    });
  });
}
