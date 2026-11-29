// Stage 29 (ADR 0095): the pane hover buttons (Colour, Border, Background)
// left of the close cross, and the clear background. Uses the dev-only
// `window.__wc`.
import { type Page, expect, test } from '@playwright/test';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function open(page: Page): Promise<{ cw: number; ch: number }> {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?replay');
  await expect(page.locator('.wc-pane-timers')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    return { cw: parseFloat(s.getPropertyValue('--cell-w')), ch: parseFloat(s.getPropertyValue('--cell-h')) };
  });
}

async function box(page: Page, sel: string): Promise<Box> {
  const b = await page.locator(sel).boundingBox();
  if (!b) throw new Error(`no box for ${sel}`);
  return b;
}

/** Moves the pointer into the middle of pane `id`. */
async function hover(page: Page, id: string): Promise<void> {
  const b = await box(page, `.wc-pane-${id}`);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
}

const panes = (page: Page) => page.evaluate(() => window.__wc!.settings.get().panes);

/**
 * Floats the panes of `rects` there (cells). A docked pane shows the dock's
 * look, not its own, and none of these buttons (ADR 0178): the per-pane look
 * is a floating pane's.
 */
async function float(page: Page, rects: Record<string, { x: number; y: number; w: number; h: number }>): Promise<void> {
  await page.evaluate(
    (r) =>
      window.__wc!.settings.update((d) => {
        for (const [id, b] of Object.entries(r)) {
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
          d.layout.floating = [...d.layout.floating.filter((f) => f.id !== id), { id: id as 'comm', ...b }];
          d.panes[id as 'comm'].on = true;
        }
      }),
    rects,
  );
  for (const id of Object.keys(rects)) await expect(page.locator(`.wc-pane-${id}`)).toHaveAttribute('data-floating', '');
}

test('hovering a pane shows Colour, Border and Background left of the cross; clicks change the pane, keep the focus, start no drag', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { cw } = await open(page);
  // Docked, the pane's own look buttons are not offered (ADR 0178); floating they are.
  await hover(page, 'timers');
  await expect(page.locator('.wc-pane-timers > .wc-pane-btn-color')).toBeHidden();
  await page.mouse.move(2, 2);
  await float(page, { timers: { x: 2, y: 2, w: 33, h: 12 } });
  // The look buttons; the Gear left of them (ADR 0107) is pane-gear.spec.ts's.
  const btns = page.locator('.wc-pane-timers > .wc-pane-btn:not(.wc-pane-btn-gear, .wc-pane-btn-dock)');
  await expect(btns).toHaveCount(3);
  await expect(btns.first()).toBeHidden();
  await hover(page, 'timers');
  for (const b of await btns.all()) await expect(b).toBeVisible();
  // Two cells each, side by side, ending where the cross begins, in its row.
  const cross = await box(page, '.wc-pane-timers > .wc-pane-close');
  const boxes = await Promise.all((await btns.all()).map((b) => b.boundingBox()));
  boxes.forEach((b, i) => {
    expect(b!.width).toBeCloseTo(2 * cw, 1);
    expect(b!.x + b!.width).toBeCloseTo(cross.x - (2 - i) * 2 * cw, 1);
    expect(b!.y).toBeCloseTo(cross.y, 1);
    expect(b!.height).toBeCloseTo(cross.height, 1);
  });
  expect(await btns.evaluateAll((els) => els.map((e) => e.getAttribute('title')))).toEqual(['Colour: Plain', 'Border: on', 'Background: glass']);
  expect(await btns.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(['Colour: Plain', 'Border: on', 'Background: glass']);
  // Other panes' buttons stay hidden.
  await expect(page.locator('.wc-pane-group > .wc-pane-btn').first()).toBeHidden();

  const colour = page.locator('.wc-pane-timers > .wc-pane-btn-color');
  await colour.click();
  expect((await panes(page)).timers.color).toBe('red');
  await expect(colour).toHaveAttribute('title', 'Colour: Red');
  await expect(page.locator('.wc-input-field')).toBeFocused();
  for (let i = 0; i < 6; i++) await colour.click();
  expect((await panes(page)).timers.color).toBe('black');
  // No drag started: still where it was.
  expect(await page.evaluate(() => window.__wc!.settings.get().layout.floating.find((f) => f.id === 'timers'))).toMatchObject({ x: 2, y: 2, w: 33, h: 12 });

  const border = page.locator('.wc-pane-timers > .wc-pane-btn-border');
  await border.click();
  await expect(page.locator('.wc-pane-timers')).not.toHaveAttribute('data-framed', '');
  await expect(border).toHaveAttribute('aria-label', 'Border: off');
  await hover(page, 'timers');
  await border.click();
  await expect(page.locator('.wc-pane-timers')).toHaveAttribute('data-framed', '');

  const glass = page.locator('.wc-pane-timers > .wc-pane-btn-glass');
  await hover(page, 'timers');
  await glass.click();
  await expect(page.locator('.wc-pane-timers')).toHaveAttribute('data-clear', '');
  await expect(glass).toHaveAttribute('title', 'Background: clear');
  expect((await panes(page)).timers).toEqual({ on: true, color: 'black', border: true, glass: false });
  await expect(page.locator('.wc-input-field')).toBeFocused();
  expect(errors).toEqual([]);
});

test('the look buttons hide while a pane is dragged; a narrow pane lays them over the hood, a narrower drops them from the left', async ({ page }) => {
  const { cw, ch } = await open(page);
  await float(page, { timers: { x: 2, y: 2, w: 33, h: 12 } });
  // Drag Timers by its title row: the buttons go with the cross.
  const t = await box(page, '.wc-pane-timers');
  await page.mouse.move(t.x + 2 * cw, t.y + ch / 2);
  await page.mouse.down();
  await page.mouse.move(t.x + 2 * cw - 80, t.y + ch / 2 + 40, { steps: 4 });
  await expect(page.locator('.wc-drag-shield')).toBeVisible();
  // The cockpit carries the drag as an attribute, which the hover rules read (no :has(), stage 40d).
  await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-shield', '');
  await expect(page.locator('.wc-pane > .wc-pane-btn:visible')).toHaveCount(0);
  // Back where it started: the drop is no move.
  await page.mouse.move(t.x + 2 * cw, t.y + ch / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.wc-drag-shield')).toBeHidden();
  await expect(page.locator('.wc-cockpit')).not.toHaveAttribute('data-shield');

  // A narrow float (ADR 0123 "Hood position and hover buttons"): the hood, moved left as far as it
  // goes (its left edge at the fourth cell), still reaches under the set: every button shows, over the
  // hood's right part, on an iron shelf, the label faded before it. At rest the hood and label are whole.
  const lane = (size: number) => float(page, { timers: { x: 2, y: 2, w: size, h: 12 } });
  const after = (sel: string) => page.locator(sel).evaluate((el) => getComputedStyle(el, '::after').display);
  await lane(17);
  await page.mouse.move(2, 2);
  const pane = page.locator('.wc-pane-timers');
  await expect(pane).toHaveAttribute('data-hood-cover', /^(all)?$/);
  const p17 = await box(page, '.wc-pane-timers');
  const hood = await box(page, '.wc-pane-timers .wc-pane-title');
  expect(hood.x - p17.x).toBeCloseTo(3 * cw, 0);
  expect(await after('.wc-pane-timers > .wc-pane-frame')).toBe('none');
  await expect(page.locator('.wc-pane-timers .wc-pane-title > span')).toHaveCSS('opacity', '1');
  await hover(page, 'timers');
  const all = page.locator('.wc-pane-timers > .wc-pane-btn:not(.wc-pane-btn-dock)');
  for (const b of await all.all()) await expect(b).toBeVisible();
  expect(await after('.wc-pane-timers > .wc-pane-frame')).toBe('block');
  expect(await after('.wc-pane-timers .wc-pane-title')).toBe('block');
  // The shelf from where the set begins; the set centred on the hood's depth, never past its rivet.
  const shelf = await pane.evaluate((el) => {
    const f = el.querySelector('.wc-pane-frame')!;
    const r = f.getBoundingClientRect();
    const cs = getComputedStyle(f, '::after');
    return { x: r.left + parseFloat(cs.left), w: parseFloat(cs.width), h: parseFloat(cs.height) };
  });
  const first = await box(page, '.wc-pane-timers > .wc-pane-btn-gear');
  expect(shelf.x).toBeCloseTo(first.x, 1);
  expect(shelf.h).toBeCloseTo(hood.height, 1);
  expect(first.x).toBeGreaterThan(hood.x + cw);
  const x17 = await box(page, '.wc-pane-timers > .wc-pane-close');
  expect(x17.y).toBeCloseTo(hood.y, 1);
  expect(x17.height).toBeCloseTo(hood.height, 1);
  // Narrower: the buttons that would cover the hood's left end drop, the Gear first; the cross stays.
  await lane(14);
  await page.mouse.move(2, 2);
  await hover(page, 'timers');
  await expect(page.locator('.wc-pane-timers > .wc-pane-close')).toBeVisible();
  await expect(page.locator('.wc-pane-timers > .wc-pane-btn-gear')).toBeHidden();
  // What stays is the buttons next to the cross.
  const drops = await page.locator('.wc-pane-timers > .wc-pane-btn:not(.wc-pane-btn-dock)').evaluateAll((els) => els.map((e) => e.hasAttribute('data-drop')));
  expect(drops[0]).toBe(true);
  expect(drops).toEqual([...drops].sort().reverse());
  // Never over the hood's left end and rivet.
  const plate = await box(page, '.wc-pane-timers .wc-pane-title');
  const shown = page.locator('.wc-pane-timers > .wc-pane-btn:visible');
  for (const b of await shown.all()) expect((await b.boundingBox())!.x).toBeGreaterThanOrEqual(plate.x + 1.4 * cw - 0.5);
});

/** Relative luminance (0–1) of a computed colour of `sel` (any CSS colour syntax: painted on a canvas to read it). */
async function lum(page: Page, sel: string, prop: string, pseudo: string | null = null): Promise<number> {
  return page.locator(sel).first().evaluate(
    (el, [prop, pseudo]) => {
      const css = getComputedStyle(el, pseudo).getPropertyValue(prop);
      const c = new OffscreenCanvas(1, 1).getContext('2d')!;
      c.fillStyle = '#ff00ff';
      c.fillStyle = css;
      c.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => {
        const x = v / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    },
    [prop, pseudo] as const,
  );
}

test('Paper: light metal with a dark engraved title, a tint is a pale wash, the shelf and the hover set match (ADR 0123 "Paper")', async ({ page }) => {
  await open(page);
  await float(page, { timers: { x: 2, y: 2, w: 33, h: 12 }, group: { x: 40, y: 2, w: 33, h: 12 } });
  // Dark: iron and a lit title.
  expect(await lum(page, '.wc-pane-timers > .wc-pane-rim', 'background-color')).toBeLessThan(0.05);
  expect(await lum(page, '.wc-pane-timers .wc-pane-title', 'color')).toBeGreaterThan(0.4);
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      d.appearance.bg = '#f4ecd8';
      d.panes.timers.color = 'black';
      d.panes.group.color = 'red';
    }),
  );
  for (const id of ['timers', 'group']) {
    const pane = page.locator(`.wc-pane-${id}`);
    await expect(pane).toHaveAttribute('data-light', '');
    // The metal light, the title in dark ink on it.
    expect(await lum(page, `.wc-pane-${id} > .wc-pane-rim`, 'background-color')).toBeGreaterThan(0.25);
    expect(await lum(page, `.wc-pane-${id} .wc-pane-title`, 'background-color')).toBeGreaterThan(0.25);
    expect(await lum(page, `.wc-pane-${id} .wc-pane-title`, 'color')).toBeLessThan(0.06);
    // The window as light as the page: a red pane on Paper is a pale red wash, not the dark red fill.
    expect(await lum(page, `.wc-pane-${id}`, '--pane-bg')).toBeGreaterThan(0.75);
  }
  const red = await page.locator('.wc-pane-group').evaluate((el) => el.style.getPropertyValue('--pane-bg'));
  expect(red).not.toBe('#f4ecd8');
  expect(red).not.toBe('#1a0e0e');
  // A narrow float: the shelf and the fade in the same light metal, the set in dark ink on it.
  await float(page, { timers: { x: 2, y: 2, w: 17, h: 12 } });
  await page.mouse.move(2, 2);
  await expect(page.locator('.wc-pane-timers')).toHaveAttribute('data-hood-cover', /^(all)?$/);
  await hover(page, 'timers');
  await expect(page.locator('.wc-pane-timers > .wc-pane-close')).toBeVisible();
  expect(await lum(page, '.wc-pane-timers > .wc-pane-frame', 'background-color', '::after')).toBeGreaterThan(0.25);
  expect(await lum(page, '.wc-pane-timers .wc-pane-title', 'background-color', '::after')).toBeGreaterThan(0.25);
  expect(await lum(page, '.wc-pane-timers > .wc-pane-close', 'color')).toBeLessThan(0.06);
  expect(await lum(page, '.wc-pane-timers > .wc-pane-btn-gear', 'color')).toBeLessThan(0.06);
});

test('a script pane made without a cross has no look buttons; the built-in panes have them', async ({ page }) => {
  await open(page);
  // A borderless one-row bar made with `cross = false`: none shown.
  await page.evaluate(async () => {
    const lib = window.__wc!.shell.scripts;
    await lib.create(
      'nocross',
      '-- @name nocross\n-- @api 1\nlocal p = createPane{id = "bar", title = "Bar", dock = "bottom", lane = "own", rows = 1, border = false, cross = false}\np:setLine(1, "A B C")\n',
    );
    await lib.setEnabled('nocross', true);
  });
  const bar = page.locator('.wc-pane[data-pane="nocross/bar"]');
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute('data-no-cross', '');
  await bar.hover();
  await expect(bar.locator('> .wc-pane-btn:visible')).toHaveCount(0);
  await expect(bar.locator('> .wc-pane-close:visible')).toHaveCount(0);
  // Built-in panes all have them; Timers, Group, Comm and Character the Gear too (ADR 0107, stage 77).
  for (const id of ['timers', 'group', 'comm', 'character']) await expect(page.locator(`.wc-pane-${id} > .wc-pane-btn:not(.wc-pane-btn-gear, .wc-pane-btn-dock)`)).toHaveCount(3);
  for (const id of ['timers', 'group', 'comm', 'character']) await expect(page.locator(`.wc-pane-${id} > .wc-pane-btn-gear`)).toHaveCount(1);
  await expect(page.locator('.wc-pane-ui > .wc-pane-btn:not(.wc-pane-btn-dock)')).toHaveCount(3);
  // And the Dock button (ADR 0178), shown only while docked; the bar made without a cross has one too, hidden with its cross.
  for (const id of ['timers', 'group', 'comm', 'character', 'ui']) await expect(page.locator(`.wc-pane-${id} > .wc-pane-btn-dock`)).toHaveCount(1);
  await expect(bar.locator('> .wc-pane-btn-dock')).toHaveCount(1);
});

test('a clear pane has no fill and no blur, weather off and on; a clear float hides only the game text under it', async ({ page }) => {
  const { cw, ch } = await open(page);
  // Group floats over the game text.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const R = d.layout.docks.right;
      // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
      R.tracks = R.tracks.flatMap((t) => {
        const items = t.items.flatMap((i): typeof t.items => {
          if (!('parts' in i)) return [i].filter((p) => p.id !== 'group');
          const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'group') })).filter((q) => q.panes.length > 0);
          return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
        });
        return items.length > 0 ? [{ ...t, items }] : [];
      });
      d.layout.floating = [...d.layout.floating, { id: 'group', x: 5, y: 8, w: 36, h: 12 }];
      d.panes.group.on = true;
      d.panes.group.color = 'red';
      d.panes.comm.color = 'blue';
      // Every other pane glass (a new player's map is clear, ADR 0092 addendum).
      d.panes.map.glass = true;
    }),
  );
  // Comm floats too, beside it: its own look is a floating pane's (ADR 0178).
  await float(page, { comm: { x: 45, y: 2, w: 30, h: 14 } });
  const look = (id: string) =>
    page.locator(`.wc-pane-${id}`).evaluate((el) => {
      const cs = getComputedStyle(el);
      const fill = getComputedStyle(el.querySelector('.wc-pane-frame')!, '::before');
      return {
        own: cs.backgroundColor,
        // A clear window has no fill (only the lamp's edge glow, ADR 0123).
        fill: fill.display === 'none' || fill.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'none' : fill.backgroundColor,
        blur: fill.backdropFilter,
        rim: getComputedStyle(el.querySelector('.wc-pane-rim')!).display,
      };
    });
  const gameClip = () => page.evaluate(() => document.querySelector<HTMLElement>('.wc-game')!.style.clipPath);

  // Weather off: glass is the opaque tint; clear has none, and the float's ring goes too.
  expect((await look('comm')).fill).not.toBe('none');
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { glass: false }, group: { glass: false } } }));
  await expect(page.locator('.wc-pane-comm')).toHaveAttribute('data-clear', '');
  expect(await look('comm')).toMatchObject({ own: 'rgba(0, 0, 0, 0)', fill: 'none', blur: 'none', rim: 'block' });
  expect(await look('group')).toMatchObject({ own: 'rgba(0, 0, 0, 0)', fill: 'none' });

  // Weather on.
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  await expect(page.locator('.wc-pane-group')).toHaveAttribute('data-weather-see', '');
  expect(await look('comm')).toMatchObject({ own: 'rgba(0, 0, 0, 0)', fill: 'none', blur: 'none', rim: 'block' });
  expect(await look('group')).toMatchObject({ own: 'rgba(0, 0, 0, 0)', fill: 'none', blur: 'none' });
  // Comm (a float now, ADR 0178) back to glass, so only Group's holes are left in the game text.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { glass: true } } }));
  // The clear float hides the game text under it (a hole in the game pane at its box), weather on …
  const g = await box(page, '.wc-pane-group');
  const game = await box(page, '.wc-game');
  // (Browsers write the path back spaced: "M 45 136 H".)
  const at = (v: number) => String(Math.round(v * 100) / 100);
  const hole = new RegExp(`M ?${at(g.x - game.x)} ${at(g.y - game.y)} ?H`);
  await expect.poll(gameClip).toMatch(hole);
  // … and off (the page shows there then).
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
  await expect.poll(gameClip).toMatch(hole);
  await expect(page.locator('.wc-pane-group')).not.toHaveAttribute('data-weather-see', '');
  // Glass, weather off: opaque, no hole.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { glass: true } } }));
  await expect.poll(gameClip).toBe('');
  await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { glass: false } } }));
  await expect.poll(gameClip).toMatch(hole);

  // Over a docked pane: no hole in it, weather on or off; a glass float cuts one with weather on.
  const right = await box(page, '.wc-pane-timers');
  const paneClip = () => page.evaluate(() => document.querySelector<HTMLElement>('.wc-pane-timers')!.style.clipPath);
  const cockpit = await box(page, '.wc-cockpit');
  const at2 = { x: Math.floor((right.x - cockpit.x) / cw) - 10, y: Math.floor((right.y - cockpit.y) / ch) + 1 };
  await page.evaluate((p) => window.__wc!.settings.update((d) => {
    d.layout.floating = d.layout.floating.map((f) => (f.id === 'group' ? { ...f, ...p } : f));
  }), at2);
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  await expect.poll(gameClip).not.toBe('');
  expect(await paneClip()).toBe('');
  await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { glass: true } } }));
  await expect.poll(paneClip).not.toBe('');
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false }, panes: { group: { glass: false } } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
  await expect.poll(paneClip).toBe('');

  // Clear again, then back to glass: the fill comes back.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { glass: false } } }));
  await expect(page.locator('.wc-pane-comm')).toHaveAttribute('data-clear', '');
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { glass: true } } }));
  await expect(page.locator('.wc-pane-comm')).not.toHaveAttribute('data-clear', '');
  expect((await look('comm')).fill).not.toBe('none');
});

test('a borderless pane on hover: the cross at the right edge with the buttons, no background, no name tag', async ({ page }) => {
  const { cw } = await open(page);
  await float(page, { comm: { x: 2, y: 2, w: 33, h: 14 }, timers: { x: 40, y: 2, w: 33, h: 12 } });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { border: false, color: 'blue' } } }));
  await expect(page.locator('.wc-pane-comm')).not.toHaveAttribute('data-framed', '');
  await hover(page, 'comm');
  const pane = await box(page, '.wc-pane-comm');
  const cross = await box(page, '.wc-pane-comm > .wc-pane-close');
  expect(cross.x + cross.width).toBeCloseTo(pane.x + pane.width, 1);
  expect(cross.y).toBeCloseTo(pane.y, 1);
  const btns = await Promise.all((await page.locator('.wc-pane-comm > .wc-pane-btn:not(.wc-pane-btn-gear, .wc-pane-btn-dock)').all()).map((b) => b.boundingBox()));
  btns.forEach((b, i) => expect(b!.x + b!.width).toBeCloseTo(cross.x - (2 - i) * 2 * cw, 1));
  // No name tag (ADR 0087 withdrawn), no title bar, no boxes: only the ink.
  await expect(page.locator('.wc-pane-name')).toHaveCount(0);
  const look = () =>
    page.locator('.wc-pane-comm').evaluate((el) => {
      const cs = (s: string) => getComputedStyle(el.querySelector(s)!);
      return {
        bar: getComputedStyle(el, '::before').content,
        btn: cs('.wc-pane-btn-border').backgroundColor,
        cross: cs('.wc-pane-close').backgroundColor,
        ink: cs('.wc-pane-close').color,
        label: el.style.getPropertyValue('--pane-shade-label'),
      };
    });
  const l = await look();
  expect(l).toMatchObject({ bar: 'none', btn: 'rgba(0, 0, 0, 0)', cross: 'rgba(0, 0, 0, 0)' });
  // The ink is the pane's label shade.
  const hex = l.label.trim();
  const rgb = `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
  expect(l.ink).toBe(rgb);
  // A framed pane keeps the cross one cell in. Playwright's Firefox drops the
  // document's :hover over a floating pane now and then (keymanager.spec.ts):
  // the pointer goes out and back onto the title row until the cross shows,
  // and the cross is measured while it does.
  const t = await box(page, '.wc-pane-timers');
  const tc = page.locator('.wc-pane-timers > .wc-pane-close');
  let nudge = 0;
  await expect(async () => {
    await page.mouse.move(5, 5);
    await page.mouse.move(t.x + t.width / 2 + (nudge++ % 3) - 1, t.y + 4);
    await expect(tc).toBeVisible({ timeout: 300 });
    expect((await tc.boundingBox())!.x).toBeCloseTo(t.x + t.width - 4 * cw, 1);
  }).toPass();
});

test('a borderless glass pane gets the glass with weather on; weather off it is opaque, clear it is clear', async ({ page }) => {
  await open(page);
  await float(page, { comm: { x: 2, y: 2, w: 33, h: 14 } });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { border: false, color: 'blue' } } }));
  const look = () =>
    page.locator('.wc-pane-comm').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, blur: cs.backdropFilter, flat: el.parentElement!.hasAttribute('data-weather-flat') };
    });
  await expect.poll(async () => (await look()).bg).toBe('rgb(14, 20, 28)'); // the blue tint, opaque
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  const g = await look();
  expect(g.flat).toBe(test.info().project.name === 'firefox');
  const alpha = (a: string) => new RegExp(`^(rgba\\(14, 20, 28, ${a}\\)|color\\(srgb [0-9. ]+ \\/ ${a}\\))$`);
  if (g.flat) {
    expect(g.bg).toMatch(alpha('0\\.64'));
    expect(g.blur).toBe('none');
  } else {
    expect(g.bg).toMatch(alpha('0\\.55'));
    expect(g.blur).toContain('blur(2.5px)');
  }
  await page.evaluate(() => window.__wc!.settings.update({ panes: { comm: { glass: false } } }));
  await expect(page.locator('.wc-pane-comm')).toHaveAttribute('data-clear', '');
  await expect.poll(look).toMatchObject({ bg: 'rgba(0, 0, 0, 0)', blur: 'none' });
});

test('the look is kept over a reload', async ({ page }) => {
  await open(page);
  await float(page, { group: { x: 2, y: 2, w: 33, h: 12 } });
  await hover(page, 'group');
  await page.locator('.wc-pane-group > .wc-pane-btn-color').click();
  await page.locator('.wc-pane-group > .wc-pane-btn-glass').click();
  await expect(page.locator('.wc-pane-group')).toHaveAttribute('data-clear', '');
  // The settings store saves 200 ms after a change (and on pagehide).
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('.wc-pane-group')).toHaveAttribute('data-clear', '');
  expect((await panes(page)).group).toMatchObject({ color: 'red', glass: false });
});

test('the weather knows which panes are clear, at once, and follows a clear float that moves (round 2)', async ({ page }) => {
  await open(page);
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const R = d.layout.docks.right;
      // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
      R.tracks = R.tracks.flatMap((t) => {
        const items = t.items.flatMap((i): typeof t.items => {
          if (!('parts' in i)) return [i].filter((p) => p.id !== 'group');
          const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'group') })).filter((q) => q.panes.length > 0);
          return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
        });
        return items.length > 0 ? [{ ...t, items }] : [];
      });
      d.layout.floating = [...d.layout.floating, { id: 'group', x: 20, y: 4, w: 36, h: 12 }];
      d.panes.group.on = true;
      d.panes.group.glass = false;
      d.weather.enabled = true;
    }),
  );
  await float(page, { comm: { x: 60, y: 4, w: 30, h: 12 } });
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  const pane = (id: string) =>
    page.evaluate((i) => {
      const p = window.__wc!.app.weather!.controller!.engine.geometry().panes.find((q) => q.id === i);
      return p ? { clear: p.clear, x: p.box.x } : null;
    }, id);
  await expect.poll(() => pane('group')).toMatchObject({ clear: true });
  await expect.poll(() => pane('comm')).toMatchObject({ clear: false });
  const x0 = (await pane('group'))!.x;
  // Glass, then clear again: the weather follows each switch.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { glass: true }, comm: { glass: false } } }));
  await expect.poll(() => pane('group')).toMatchObject({ clear: false });
  await expect.poll(() => pane('comm')).toMatchObject({ clear: true });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { glass: false } } }));
  await expect.poll(() => pane('group')).toMatchObject({ clear: true });
  // The float moves: its place follows.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      d.layout.floating = d.layout.floating.map((f) => (f.id === 'group' ? { ...f, x: 30 } : f));
    }),
  );
  await expect.poll(async () => (await pane('group'))!.x).toBeGreaterThan(x0);
});
