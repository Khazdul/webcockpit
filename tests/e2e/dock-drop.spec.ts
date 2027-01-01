// Stage 83 part I2 (ADR 0179 "Dropping a pane" and "Resizing"): where a
// dragged pane lands in a dock, what the preview shows before the drop, and
// the dock's edge resizing its tracks in proportion. Uses the dev-only
// `window.__wc`. The geometry is src/layout/drop-zones.ts.
import { type Page, expect, test } from '@playwright/test';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
type Dock = 'left' | 'right' | 'top' | 'bottom';
type Item = { id: string; desired: number } | { parts: { weight: number; panes: { id: string; desired: number }[] }[] };
interface Arrange {
  right?: { size: number; items: Item[] }[];
  top?: { size: number; items: Item[] }[];
  bottom?: { size: number; items: Item[] }[];
  floating?: { id: string; x: number; y: number; w: number; h: number }[];
}
interface Metrics {
  cw: number;
  ch: number;
  cols: number;
  rows: number;
}

async function open(page: Page, width = 1280, height = 900): Promise<Metrics> {
  await page.setViewportSize({ width, height });
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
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
const pane = (page: Page, id: string): Promise<Box> => box(page, `.wc-pane-${id}`);

const frames = (page: Page, n = 2) =>
  page.evaluate(
    (k) =>
      new Promise<void>((res) => {
        const f = (): void => void (k-- > 0 ? requestAnimationFrame(f) : res());
        requestAnimationFrame(f);
      }),
    n,
  );

/**
 * Sets the docks named in `a` (the right dock always: empty unless given) and the floating panes
 * (the five panes of these tests are all placed by the caller; the map keeps its own float).
 */
async function arrange(page: Page, a: Arrange): Promise<void> {
  await page.evaluate((a) => {
    window.__wc!.settings.update((d) => {
      const ours = ['character', 'timers', 'group', 'comm', 'ui'];
      for (const id of ours) (d.panes as Record<string, { on: boolean }>)[id]!.on = true;
      d.layout.docks.right = { tracks: a.right ?? [] } as typeof d.layout.docks.right;
      d.layout.docks.top = { tracks: a.top ?? [] } as typeof d.layout.docks.top;
      d.layout.docks.bottom = { tracks: a.bottom ?? [] } as typeof d.layout.docks.bottom;
      d.layout.docks.left = { tracks: [] };
      d.layout.floating = [...d.layout.floating.filter((f) => !ours.includes(f.id)), ...(a.floating ?? [])] as typeof d.layout.floating;
    });
  }, a);
  await frames(page, 3);
}

/** A dock's tracks: per track its items, a pane as its id, a split as the list of its parts (from the screen edge inward). */
const shape = (page: Page, dock: Dock = 'right') =>
  page.evaluate(
    (dock) => window.__wc!.settings.get().layout.docks[dock].tracks.map((t) => t.items.map((i) => ('parts' in i ? i.parts.map((q) => q.panes.map((p) => p.id)) : i.id))),
    dock,
  );
const sizes = (page: Page, dock: Dock = 'right') => page.evaluate((dock) => window.__wc!.settings.get().layout.docks[dock].tracks.map((t) => t.size), dock);
const floats = (page: Page) => page.evaluate(() => window.__wc!.settings.get().layout.floating.filter((f) => f.id !== 'map' && f.id !== 'statistics').map((f) => f.id));

/** What the preview shows: the bar's and the outline's `data-kind` (null: hidden; `float`: the plain outline). */
const preview = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>('.wc-drop-bar')!;
    const ghost = document.querySelector<HTMLElement>('.wc-drop-ghost')!;
    return { bar: bar.hidden ? null : (bar.dataset.kind ?? '?'), ghost: ghost.hidden ? null : (ghost.dataset.kind ?? 'float') };
  });

/** Presses pane `id` by its title row and moves to (x, y) cockpit px; the drop is the caller's. */
async function drag(page: Page, m: Metrics, id: string, to: { x: number; y: number }): Promise<void> {
  const o = await box(page, '.wc-cockpit');
  const c = await page.evaluate(() => {
    const r = document.querySelector('.wc-cockpit')!.getBoundingClientRect();
    return { x: r.left, y: r.top };
  });
  void o;
  const b = await pane(page, id);
  await page.mouse.move(c.x + b.x + 4 * m.cw, c.y + b.y + m.ch / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + to.x, c.y + to.y, { steps: 8 });
  await frames(page, 1);
}

const dp = (id: string, desired: number) => ({ id, desired });
/** One 33-cell right track of Character, Timers, Group and UI; Comm floats over the game. */
const FLOAT_COMM: Arrange = {
  right: [{ size: 33, items: [dp('character', 9), dp('timers', 8), dp('group', 6), dp('ui', 5)] }],
  floating: [{ id: 'comm', x: 5, y: 5, w: 30, h: 10 }],
};

test('a float docks from anywhere over a dock: a place in the stack, a split of one pane, a whole column at either edge', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const m = await open(page);
  const { cw, ch, cols } = m;
  const dockX = (cols - 33) * cw;

  // The upper part of Timers, well inside the dock: before it in the stack. The bar across the
  // stack and the outline of the box Comm gets.
  await arrange(page, FLOAT_COMM);
  let timers = await pane(page, 'timers');
  await drag(page, m, 'comm', { x: timers.x + 20 * cw, y: timers.y + 1.5 * ch });
  expect(await preview(page)).toEqual({ bar: 'dock', ghost: 'dock' });
  expect(await box(page, '.wc-drop-ghost')).toMatchObject({ x: dockX, y: timers.y, width: 33 * cw });
  await page.mouse.up();
  await expect.poll(() => shape(page)).toEqual([['character', 'comm', 'timers', 'group', 'ui']]);
  expect(await floats(page)).toEqual([]);
  await expect(page.locator('.wc-pane-comm')).not.toHaveAttribute('data-floating');

  // The side of Timers that faces the game: Timers alone is split, Comm on the game side. The dock
  // keeps its width and the other panes their boxes.
  await arrange(page, FLOAT_COMM);
  timers = await pane(page, 'timers');
  const before = { character: await pane(page, 'character'), group: await pane(page, 'group'), ui: await pane(page, 'ui'), game: await box(page, '.wc-game') };
  await drag(page, m, 'comm', { x: timers.x + 2 * cw, y: timers.y + timers.height / 2 });
  expect(await preview(page)).toEqual({ bar: 'split', ghost: 'split' });
  // The outline is the half Comm gets; the bar runs along that side of Timers only.
  const half = await box(page, '.wc-drop-ghost');
  expect(half).toEqual({ x: dockX, y: timers.y, width: 16 * cw, height: timers.height });
  const bar = await box(page, '.wc-drop-bar');
  expect(bar.height).toBe(timers.height);
  expect(Math.abs(bar.x + bar.width / 2 - dockX)).toBeLessThanOrEqual(1);
  await page.mouse.up();
  await expect.poll(() => shape(page)).toEqual([['character', [['timers'], ['comm']], 'group', 'ui']]);
  expect(await sizes(page)).toEqual([33]);
  await expect.poll(() => pane(page, 'comm')).toEqual(half);
  expect(await pane(page, 'timers')).toEqual({ x: dockX + 16 * cw, y: timers.y, width: 17 * cw, height: timers.height });
  expect({ character: await pane(page, 'character'), group: await pane(page, 'group'), ui: await pane(page, 'ui'), game: await box(page, '.wc-game') }).toEqual(before);
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // The dock's band at the screen edge (its last two columns): a new column of the dock's whole
  // height there; the dock grows by it.
  await arrange(page, FLOAT_COMM);
  await drag(page, m, 'comm', { x: cols * cw - cw / 2, y: 300 });
  expect(await preview(page)).toEqual({ bar: 'track', ghost: 'track' });
  const dockH = (await box(page, '.wc-dock[data-dock="right"] > .wc-dock-surface')).height;
  expect((await box(page, '.wc-drop-bar')).height).toBeGreaterThanOrEqual(dockH - ch);
  expect(await box(page, '.wc-drop-ghost')).toMatchObject({ x: dockX, y: 0, width: 33 * cw });
  await page.mouse.up();
  await expect.poll(() => shape(page)).toEqual([['comm'], ['character', 'timers', 'group', 'ui']]);
  expect(await sizes(page)).toEqual([33, 33]);
  await expect.poll(() => pane(page, 'comm')).toMatchObject({ x: dockX, y: 0, width: 33 * cw });
  expect(await pane(page, 'character')).toMatchObject({ x: (cols - 66) * cw, width: 33 * cw });

  // The dock's edge strip toward the game (the cell its border is drawn in, and the cell beyond
  // it): a new column at the game edge.
  for (const col of [cols - 34, cols - 35]) {
    await arrange(page, FLOAT_COMM);
    await drag(page, m, 'comm', { x: col * cw + cw / 2, y: 300 });
    expect(await preview(page)).toEqual({ bar: 'track', ghost: 'track' });
    expect(await box(page, '.wc-drop-ghost')).toMatchObject({ x: (cols - 66) * cw, y: 0, width: 33 * cw });
    await page.mouse.up();
    await expect.poll(() => shape(page)).toEqual([['character', 'timers', 'group', 'ui'], ['comm']]);
    expect(await sizes(page)).toEqual([33, 33]);
    await expect.poll(() => pane(page, 'comm')).toMatchObject({ x: (cols - 66) * cw, y: 0, width: 33 * cw });
  }
  // One more cell into the game: it floats there.
  await arrange(page, FLOAT_COMM);
  await drag(page, m, 'comm', { x: (cols - 36) * cw + cw / 2, y: 300 });
  expect(await preview(page)).toEqual({ bar: null, ghost: 'float' });
  await page.mouse.up();
  await expect.poll(() => floats(page)).toEqual(['comm']);
  expect(await shape(page)).toEqual([['character', 'timers', 'group', 'ui']]);
  expect(errors).toEqual([]);
});

test('Shift floats the dragged pane wherever it is; pressing or releasing it changes the target at once', async ({ page }) => {
  const m = await open(page);
  const { cw, ch, cols } = m;
  await arrange(page, FLOAT_COMM);
  const timers = await pane(page, 'timers');
  await drag(page, m, 'comm', { x: timers.x + 20 * cw, y: timers.y + 1.5 * ch });
  expect(await preview(page)).toEqual({ bar: 'dock', ghost: 'dock' });
  // Shift down, the pointer still: the outline of the float, no bar.
  await page.keyboard.down('Shift');
  await expect.poll(() => preview(page)).toEqual({ bar: null, ghost: 'float' });
  expect(await box(page, '.wc-drop-ghost')).toMatchObject({ width: 30 * cw, height: 10 * ch });
  await page.keyboard.up('Shift');
  await expect.poll(() => preview(page)).toEqual({ bar: 'dock', ghost: 'dock' });
  await page.keyboard.down('Shift');
  await expect.poll(() => preview(page)).toEqual({ bar: null, ghost: 'float' });
  const ghost = await box(page, '.wc-drop-ghost');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  // It floats over the dock; the dock is as it was.
  await expect.poll(() => pane(page, 'comm')).toEqual(ghost);
  expect(ghost.x + ghost.width).toBeGreaterThan((cols - 33) * cw);
  expect(await floats(page)).toEqual(['comm']);
  expect(await shape(page)).toEqual([['character', 'timers', 'group', 'ui']]);
  await expect(page.locator('.wc-input-field')).toBeFocused();

  // A docked pane with Shift held from the start: over its own dock it floats, at the standard size.
  await page.keyboard.down('Shift');
  const character = await pane(page, 'character');
  await drag(page, m, 'ui', { x: character.x + 20 * cw, y: character.y + 3 * ch });
  expect(await preview(page)).toEqual({ bar: null, ghost: 'float' });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect.poll(() => floats(page)).toEqual(['comm', 'ui']);
  expect(await shape(page)).toEqual([['character', 'timers', 'group']]);
  await expect.poll(() => pane(page, 'ui')).toMatchObject({ width: 36 * cw, height: 14 * ch });
  // Without Shift the same drag docks it again.
  await drag(page, m, 'ui', { x: character.x + 20 * cw, y: character.y + 1.5 * ch });
  expect(await preview(page)).toEqual({ bar: 'dock', ghost: 'dock' });
  await page.mouse.up();
  await expect.poll(() => shape(page)).toEqual([['ui', 'character', 'timers', 'group']]);
});

test('a new part in a split that exists: from either side of a pane in it; the track keeps its width', async ({ page }) => {
  const m = await open(page);
  const { cw, cols } = m;
  // One right track of 60: Character, a split Group (at the screen edge) | Timers, UI. Comm floats.
  const a: Arrange = {
    right: [
      {
        size: 60,
        items: [
          dp('character', 9),
          {
            parts: [
              { weight: 30, panes: [dp('group', 10)] },
              { weight: 30, panes: [dp('timers', 10)] },
            ],
          },
          dp('ui', 5),
        ],
      },
    ],
    floating: [{ id: 'comm', x: 5, y: 5, w: 30, h: 10 }],
  };
  const dockX = (cols - 60) * cw;
  const tries: { at: (g: Box, t: Box) => { x: number; y: number }; parts: string[][]; x: number }[] = [
    // The game side of Timers (the part next to the game): a part at the game edge of the split.
    { at: (_g, t) => ({ x: t.x + 2 * cw, y: t.y + t.height / 2 }), parts: [['group'], ['timers'], ['comm']], x: dockX },
    // Its side toward the screen edge (its part is not at the dock's screen edge): a part between the two.
    { at: (_g, t) => ({ x: t.x + t.width - 2 * cw, y: t.y + t.height / 2 }), parts: [['group'], ['comm'], ['timers']], x: dockX + 20 * cw },
    // The game side of Group: the same place.
    { at: (g) => ({ x: g.x + 2 * cw, y: g.y + g.height / 2 }), parts: [['group'], ['comm'], ['timers']], x: dockX + 20 * cw },
  ];
  for (const t of tries) {
    await arrange(page, a);
    const game = await box(page, '.wc-game');
    const group = await pane(page, 'group');
    const timers = await pane(page, 'timers');
    expect([timers.x, group.x]).toEqual([dockX, dockX + 30 * cw]);
    await drag(page, m, 'comm', t.at(group, timers));
    expect(await preview(page)).toEqual({ bar: 'part', ghost: 'part' });
    // The outline: a third of the track, the split's height.
    expect(await box(page, '.wc-drop-ghost')).toEqual({ x: t.x, y: timers.y, width: 20 * cw, height: timers.height });
    expect((await box(page, '.wc-drop-bar')).height).toBe(timers.height);
    await page.mouse.up();
    await expect.poll(() => shape(page)).toEqual([['character', t.parts, 'ui']]);
    expect(await sizes(page)).toEqual([60]);
    await expect.poll(() => pane(page, 'comm')).toEqual({ x: t.x, y: timers.y, width: 20 * cw, height: timers.height });
    expect(await box(page, '.wc-game')).toEqual(game);
  }
  // Group's side toward the screen edge is no part (its part lies at the dock's screen edge):
  // inside the dock's two-column band there, a place in Group's stack.
  await arrange(page, a);
  const group = await pane(page, 'group');
  await drag(page, m, 'comm', { x: group.x + group.width - 4 * cw, y: group.y + group.height * 0.75 });
  expect(await preview(page)).toEqual({ bar: 'dock', ghost: 'dock' });
  await page.mouse.up();
  await expect.poll(() => shape(page)).toEqual([['character', [['group', 'comm'], ['timers']], 'ui']]);
});

test("the dock's edge resizes its columns in proportion, and the parts of a split with them", async ({ page }) => {
  const m = await open(page, 1600);
  const { cw, cols } = m;
  await arrange(page, {
    right: [
      { size: 40, items: [dp('character', 9), dp('timers', 8), dp('group', 6)] },
      { size: 20, items: [dp('comm', 10), dp('ui', 5)] },
    ],
  });
  const edge = async (by: number, check?: () => Promise<void>): Promise<void> => {
    const h = (await page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first().boundingBox())!;
    const x = h.x + h.width / 2;
    const y = h.y + h.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + by * cw, y, { steps: Math.min(30, Math.abs(by)) });
    await frames(page, 2);
    await check?.();
    await page.mouse.up();
    await frames(page, 3);
  };
  const widths = async (...ids: string[]): Promise<number[]> => {
    const out: number[] = [];
    for (const id of ids) out.push(Math.round((await pane(page, id)).width / cw));
    return out;
  };
  expect(await widths('character', 'comm')).toEqual([40, 20]);
  // 60 → 75 cells: 50 and 25. The panes follow during the drag, the settings on release.
  await edge(-15, async () => {
    expect(await widths('character', 'comm')).toEqual([50, 25]);
    expect(await sizes(page)).toEqual([40, 20]);
  });
  expect(await sizes(page)).toEqual([50, 25]);
  expect((await box(page, '.wc-game')).width).toBe((cols - 76) * cw);
  // 75 → 45: 30 and 15.
  await edge(30);
  expect(await sizes(page)).toEqual([30, 15]);
  expect(await widths('character', 'comm')).toEqual([30, 15]);
  // An odd total: the ratio holds within a cell.
  await edge(-7);
  const odd = await sizes(page);
  expect(odd[0]! + odd[1]!).toBe(52);
  expect(Math.abs(odd[0]! - (52 * 2) / 3)).toBeLessThan(1);
  // Far into the dock: both columns stop at their minimum (10 cells).
  await edge(45);
  expect(await sizes(page)).toEqual([10, 10]);
  // Far into the game: the game pane keeps its 30 columns, the columns share the rest 2 : 1 … from
  // their sizes at the start of this drag (10 and 10): evenly.
  await edge(-(cols - 25));
  const wide = await sizes(page);
  expect(wide[0]! + wide[1]!).toBe(cols - 31);
  expect(Math.abs(wide[0]! - wide[1]!)).toBeLessThanOrEqual(1);
  expect((await box(page, '.wc-game')).width).toBe(30 * cw);

  // A split: its parts follow the track by their weights (40 : 20), which are not rewritten.
  await arrange(page, {
    right: [
      {
        size: 60,
        items: [
          dp('character', 9),
          {
            parts: [
              { weight: 40, panes: [dp('group', 10)] },
              { weight: 20, panes: [dp('timers', 10)] },
            ],
          },
          dp('comm', 10),
          dp('ui', 5),
        ],
      },
    ],
  });
  expect(await widths('character', 'group', 'timers')).toEqual([60, 40, 20]);
  await edge(15, async () => {
    expect(await widths('character', 'group', 'timers')).toEqual([45, 30, 15]);
  });
  expect(await sizes(page)).toEqual([45]);
  expect(await widths('character', 'group', 'timers')).toEqual([45, 30, 15]);
  await edge(-45);
  expect(await widths('character', 'group', 'timers')).toEqual([90, 60, 30]);
  await edge(40);
  const [c, g, t] = await widths('character', 'group', 'timers');
  expect([c, g! + t!]).toEqual([50, 50]);
  expect(Math.abs(g! - (50 * 2) / 3)).toBeLessThan(1);
  const split = await page.evaluate(() => {
    const it = window.__wc!.settings.get().layout.docks.right.tracks[0]!.items[1]!;
    return 'parts' in it ? it.parts.map((q) => q.weight) : null;
  });
  expect(split).toEqual([40, 20]);
});

test("hiding a pane inside a split keeps the dock's width; a column with no pane shown is left out (ADR 0179 \"Width\")", async ({ page }) => {
  const m = await open(page, 1600);
  const { cw, cols } = m;
  await arrange(page, {
    right: [
      {
        size: 40,
        items: [
          dp('character', 9),
          {
            parts: [
              { weight: 20, panes: [dp('group', 10)] },
              { weight: 20, panes: [dp('timers', 10)] },
            ],
          },
        ],
      },
      { size: 20, items: [dp('comm', 10), dp('ui', 5)] },
    ],
  });
  const on = (patch: Record<string, boolean>) =>
    page.evaluate((patch) => window.__wc!.settings.update({ panes: Object.fromEntries(Object.entries(patch).map(([id, v]) => [id, { on: v }])) }), patch);
  const gameW = async (): Promise<number> => Math.round((await box(page, '.wc-game')).width / cw);
  expect(await gameW()).toBe(cols - 61);
  expect(await pane(page, 'group')).toMatchObject({ x: (cols - 20) * cw, width: 20 * cw });
  // One part hidden: the other takes the track's 40 cells, the dock is as wide as before.
  await on({ timers: false });
  await expect(page.locator('.wc-pane-timers')).toBeHidden();
  await expect.poll(() => pane(page, 'group')).toMatchObject({ x: (cols - 40) * cw, width: 40 * cw });
  expect(await gameW()).toBe(cols - 61);
  // The whole split hidden: it takes no room, Character has the track; the dock is as wide as before.
  await on({ group: false });
  await expect(page.locator('.wc-pane-group')).toBeHidden();
  await expect.poll(() => pane(page, 'character')).toMatchObject({ x: (cols - 40) * cw, y: 0, width: 40 * cw });
  expect(await gameW()).toBe(cols - 61);
  // Every pane of the inner column hidden: the column is left out, the dock is 20 cells narrower.
  await on({ comm: false, ui: false });
  await expect(page.locator('.wc-pane-comm')).toBeHidden();
  await expect.poll(gameW).toBe(cols - 41);
  expect(await pane(page, 'character')).toMatchObject({ x: (cols - 40) * cw, width: 40 * cw });
  // Shown again: every width comes back, nothing was rewritten.
  await on({ comm: true, ui: true, group: true, timers: true });
  await expect.poll(gameW).toBe(cols - 61);
  await expect.poll(() => pane(page, 'timers')).toMatchObject({ x: (cols - 40) * cw, width: 20 * cw });
  expect(await pane(page, 'group')).toMatchObject({ x: (cols - 20) * cw, width: 20 * cw });
  expect(await pane(page, 'comm')).toMatchObject({ x: (cols - 60) * cw, width: 20 * cw });
  expect(await sizes(page)).toEqual([40, 20]);
});

test('the bottom dock, turned: the upper side of a pane splits it; the last row and the gap row make a whole row', async ({ page }) => {
  const m = await open(page);
  const { cw, ch, cols, rows } = m;
  await arrange(page, {
    right: [{ size: 33, items: [dp('character', 9), dp('timers', 8), dp('group', 6)] }],
    bottom: [{ size: 10, items: [dp('comm', 40), dp('ui', 40)] }],
  });
  const top = (rows - 10) * ch;
  const comm = await pane(page, 'comm');
  const ui = await pane(page, 'ui');
  expect(comm).toMatchObject({ x: 0, y: top, height: 10 * ch });
  const input = await box(page, '.wc-input-slot');
  // Group to the upper side of Comm (the side that faces the game): Comm alone is split, Group above it.
  await drag(page, m, 'group', { x: comm.x + comm.width / 2, y: comm.y + ch / 2 });
  expect(await preview(page)).toEqual({ bar: 'split', ghost: 'split' });
  expect(await box(page, '.wc-drop-ghost')).toEqual({ x: comm.x, y: top, width: comm.width, height: 5 * ch });
  expect((await box(page, '.wc-drop-bar')).width).toBe(comm.width);
  await page.mouse.up();
  await expect.poll(() => shape(page, 'bottom')).toEqual([[[['comm'], ['group']], 'ui']]);
  expect(await sizes(page, 'bottom')).toEqual([10]);
  await expect.poll(() => pane(page, 'group')).toEqual({ x: comm.x, y: top, width: comm.width, height: 5 * ch });
  expect(await pane(page, 'comm')).toEqual({ x: comm.x, y: top + 5 * ch, width: comm.width, height: 5 * ch });
  // The dock is as high as before and UI lies where it lay.
  expect(await pane(page, 'ui')).toEqual(ui);
  expect(await box(page, '.wc-input-slot')).toMatchObject({ y: input.y });

  // Character to the dock's last row: a new row of the dock's whole width at the screen edge.
  await drag(page, m, 'character', { x: 30 * cw, y: rows * ch - ch / 2 });
  expect(await preview(page)).toEqual({ bar: 'track', ghost: 'track' });
  expect((await box(page, '.wc-drop-bar')).width).toBe(cols * cw);
  await page.mouse.up();
  await expect.poll(() => shape(page, 'bottom')).toEqual([['character'], [[['comm'], ['group']], 'ui']]);
  const low = await sizes(page, 'bottom');
  expect(low[1]).toBe(10);
  await expect.poll(() => pane(page, 'character')).toEqual({ x: 0, y: (rows - low[0]!) * ch, width: cols * cw, height: low[0]! * ch });

  // Timers to the gap row above the dock (its edge strip toward the game): a new row at the game edge.
  const dockTop = (rows - low[0]! - 10) * ch;
  await drag(page, m, 'timers', { x: 30 * cw, y: dockTop - ch / 2 });
  expect(await preview(page)).toEqual({ bar: 'track', ghost: 'track' });
  await page.mouse.up();
  await expect.poll(() => shape(page, 'bottom')).toEqual([['character'], [[['comm'], ['group']], 'ui'], ['timers']]);
  const three = await sizes(page, 'bottom');
  await expect.poll(() => pane(page, 'timers')).toMatchObject({ x: 0, y: dockTop - three[2]! * ch, width: cols * cw });
});

test('the top dock, turned: the lower side of a pane splits it; the screen edge and the gap row make a whole row', async ({ page }) => {
  const m = await open(page);
  const { cw, ch } = m;
  await arrange(page, {
    right: [{ size: 33, items: [dp('character', 9), dp('timers', 8), dp('group', 6), dp('ui', 5)] }],
    top: [{ size: 8, items: [dp('comm', 40)] }],
  });
  const comm = await pane(page, 'comm');
  expect(comm).toMatchObject({ x: 0, y: 0, height: 8 * ch });
  // UI to the lower side of Comm (the side that faces the game): Comm is split, UI below it.
  await drag(page, m, 'ui', { x: comm.x + comm.width / 2, y: comm.height - ch / 2 });
  expect(await preview(page)).toEqual({ bar: 'split', ghost: 'split' });
  expect(await box(page, '.wc-drop-ghost')).toEqual({ x: 0, y: 4 * ch, width: comm.width, height: 4 * ch });
  await page.mouse.up();
  await expect.poll(() => shape(page, 'top')).toEqual([[[['comm'], ['ui']]]]);
  expect(await sizes(page, 'top')).toEqual([8]);
  await expect.poll(() => pane(page, 'ui')).toEqual({ x: 0, y: 4 * ch, width: comm.width, height: 4 * ch });
  expect(await pane(page, 'comm')).toEqual({ x: 0, y: 0, width: comm.width, height: 4 * ch });
  expect(await box(page, '.wc-game')).toMatchObject({ y: 9 * ch });

  // Group to the gap row under the dock: a new row at the game edge.
  await drag(page, m, 'group', { x: 30 * cw, y: 8 * ch + ch / 2 });
  expect(await preview(page)).toEqual({ bar: 'track', ghost: 'track' });
  await page.mouse.up();
  await expect.poll(() => shape(page, 'top')).toEqual([[[['comm'], ['ui']]], ['group']]);
  await expect.poll(() => pane(page, 'group')).toMatchObject({ x: 0, y: 8 * ch, width: comm.width });

  // Timers to the top screen edge (its upper half row): a new row at the screen edge.
  await drag(page, m, 'timers', { x: 30 * cw, y: 3 });
  expect(await preview(page)).toEqual({ bar: 'track', ghost: 'track' });
  await page.mouse.up();
  await expect.poll(() => shape(page, 'top')).toEqual([['timers'], [[['comm'], ['ui']]], ['group']]);
  await expect.poll(() => pane(page, 'timers')).toMatchObject({ x: 0, y: 0, width: comm.width });
});
