// Stage 82 part E1 (ADR 0178, the owner's decision 3): Light on the dark
// page. Picked through the Dock popup's Theme row (two themes are built).
// The edge toward the game is one quiet lit hairline on the surface's rim,
// half the strip from the game, as strong as in the approved mock 33 (the
// mock's pixels at device scale 1 and 2, Plain, themed, the black page: the
// line #56504a, its bloom #332c26 beside it); it turns the game's corners as
// one clean line; nothing lies behind a heading but the surface; border off
// leaves no line and no separators, the headings stay.
//
// WC_SHOTS=<dir> saves the stage pictures (docs/stages/img/82-e1-*.png): the
// default (glass), themed, clear, border off, all four docks, a warm and a
// cool tint, the hot edge, the narrow input row, Paper, and a joint at device
// scale 1 and 2.
import { type Page, expect, test } from '@playwright/test';
import { dprTest, expectDpr } from './dpr';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';

async function demo(page: Page): Promise<void> {
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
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

/** Light, Plain, themed, border on, no weather, the black page, Hack 17 (a 10 × 19 cell, E 10 at dpr 1, as the mock): the reference state. */
async function reference(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.__wc!.settings.update({
      weather: { enabled: false },
      appearance: { bg: '#000000', font: 'hack', size: 17 },
      dockLook: { theme: 'light', color: 'black', border: true, background: 'themed' },
    }),
  );
  await expect(page.locator('.wc-cockpit[data-dock-theme="light"][data-dock-bg="themed"][data-dock-border="on"]')).toHaveCount(1);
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
const grey = (c: Rgb): number => (c[0] + c[1] + c[2]) / 3;

/** The box of a dock's edge strip on `side` (the dock's own side), CSS px. */
const stripBox = (page: Page, dock: string, side: string) =>
  page.locator(`.wc-dock[data-dock="${dock}"] > .wc-dock-edge[data-side="${side}"]`).first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

/** The device pixels read across the right dock's strip, from the game edge into the dock, at 60 % of its height. */
async function acrossRight(page: Page): Promise<Rgb[]> {
  const s = await stripBox(page, 'right', 'l');
  const y = Math.round(s.y + s.h * 0.6);
  const x = Math.floor(s.x);
  const row = await devicePixels(page, { x, y, width: Math.ceil(s.w) + 4, height: 1 });
  const dpr = await page.evaluate(() => devicePixelRatio);
  const ox = Math.round((s.x - x) * dpr);
  return Array.from({ length: row.w - ox }, (_, i) => row.at(ox + i, 0));
}

/** Opens the Dock popup from the Comm pane's heading. */
async function openDockPopup(page: Page): Promise<void> {
  const b = (await page.locator('.wc-pane-comm').boundingBox())!;
  await page.mouse.move(b.x + b.width / 3, b.y + 4);
  const btn = page.locator('.wc-pane-comm > .wc-pane-btn-dock');
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page.locator('.wc-pop-dock')).toBeVisible();
}

test.describe('Light', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('is offered in the Dock popup: the Theme row shows Iron and Light, and Light applies to every dock', async ({ page }) => {
    await demo(page);
    await openDockPopup(page);
    const pop = page.locator('.wc-pop-dock');
    await expect(pop.locator('.wc-dk-row:visible .wc-dk-l')).toHaveText(['Theme', 'Colour', 'Border', 'Background']);
    const seg = pop.locator('[data-row="theme"] .wc-dk-sg');
    await expect(seg.first()).toHaveText('Iron');
    await expect(seg.filter({ hasText: 'Light' })).toHaveCount(1);
    await pop.locator('[data-row="theme"] [data-value="light"]').click();
    await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-dock-theme', 'light');
    expect((await page.evaluate(() => window.__wc!.settings.get().dockLook)).theme).toBe('light');
    await expect(pop.locator('[data-row="theme"] [data-value="light"]')).toHaveAttribute('aria-checked', 'true');
    // Back to Iron and the band is back.
    await pop.locator('[data-row="theme"] [data-value="iron"]').click();
    await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-dock-theme', 'iron');
  });

  test("the edge is one hairline half the strip from the game, as strong as the mock's: the right dock read from the game", async ({ page }) => {
    await demo(page);
    await reference(page);
    await expect.poll(async () => (await stripBox(page, 'right', 'l')).w).toBe(10);
    await page.waitForTimeout(300);
    const got = await acrossRight(page);
    const at = got.map(hex).join(' ');
    // Five free px, the line, its bloom (the mock 33 at scale 1: #56504a #332c26 #2e2822).
    for (let i = 0; i < 5; i++) expect(close(got[i]!, [0, 0, 0], 1), `free px ${i}: ${at}`).toBe(true);
    expect(close(got[5]!, rgb('#56504a'), 4), `line: ${at}`).toBe(true);
    expect(close(got[6]!, rgb('#332c26'), 5), `bloom: ${at}`).toBe(true);
    expect(close(got[7]!, rgb('#2e2822'), 6), `bloom 2: ${at}`).toBe(true);
    // One hairline: the px beside it are much darker than the line.
    expect(grey(got[6]!)).toBeLessThan(grey(got[5]!) - 25);
    // Iron grey, only slightly warm: R ≥ B, at most 14 levels apart (the mock's: 12).
    expect(got[5]![0]).toBeGreaterThanOrEqual(got[5]![2]);
    expect(got[5]![0] - got[5]![2]).toBeLessThanOrEqual(14);
    // The light dies away into the dock: brighter near the line than 25 cells in (the panes hidden, the surface alone).
    await page.addStyleTag({ content: '.wc-cockpit > .wc-pane { visibility: hidden !important; }' });
    await page.waitForTimeout(200);
    const s = await stripBox(page, 'right', 'l');
    const y = Math.round(s.y + s.h * 0.6);
    const near = await devicePixels(page, { x: Math.round(s.x + s.w + 2), y, width: 4, height: 1 });
    const far = await devicePixels(page, { x: Math.round(s.x + 250), y, width: 4, height: 1 });
    const avg = (d: { w: number; at: (x: number, y: number) => Rgb }) => Array.from({ length: d.w }, (_, i) => grey(d.at(i, 0))).reduce((a, v) => a + v, 0) / d.w;
    expect(avg(near)).toBeGreaterThan(avg(far) + 4);
  });

  test('no pool of light behind a heading: the heading row is the surface alone, title hidden', async ({ page }) => {
    await demo(page);
    await reference(page);
    await fourDocks(page);
    await page.mouse.move(700, 450);
    await page.waitForTimeout(300);
    const heads = page.locator('.wc-cockpit > .wc-pane[data-docked][data-titled]');
    expect(await heads.count()).toBeGreaterThan(3);
    // Nothing hangs on the title or the heading.
    const styles = await heads.evaluateAll((ps) =>
      ps.map((p) => {
        const t = p.querySelector('.wc-pane-head-t')!;
        const pool = p.querySelector('.wc-pane-pool')!;
        const head = p.querySelector('.wc-pane-head')!;
        return [getComputedStyle(t, '::before').content, getComputedStyle(t, '::after').content, getComputedStyle(pool).backgroundImage, getComputedStyle(pool).backgroundColor, getComputedStyle(head).backgroundImage, getComputedStyle(head).backgroundColor];
      }),
    );
    for (const s of styles) expect(s).toEqual(['none', 'none', 'none', 'rgba(0, 0, 0, 0)', 'none', 'rgba(0, 0, 0, 0)']);
    // In pixels: the Map's heading row with its title hidden is the same as with the whole heading hidden.
    const b = (await page.locator('.wc-pane-map > .wc-pane-head').boundingBox())!;
    const clip = { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) };
    await page.addStyleTag({ content: '.wc-pane-map > .wc-pane-head > .wc-pane-head-t { visibility: hidden !important; }' });
    await page.waitForTimeout(100);
    const a = await devicePixels(page, clip);
    await page.addStyleTag({ content: '.wc-pane-map > .wc-pane-head { visibility: hidden !important; }' });
    await page.waitForTimeout(100);
    const z = await devicePixels(page, clip);
    let worst = 0;
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) worst = Math.max(worst, ...a.at(x, y).map((v, i) => Math.abs(v - z.at(x, y)[i]!)));
    expect(worst).toBeLessThanOrEqual(1);
  });

  test('separators are one even quiet line that stands on the lit line; border off leaves no line and no separators, the headings stay', async ({ page }) => {
    await demo(page);
    await reference(page);
    await fourDocks(page);
    const seps = page.locator('.wc-dock[data-dock="right"] > .wc-dock-sep');
    expect(await seps.count()).toBeGreaterThan(0);
    const sep = await seps.first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return { x: r.x, y: r.y, w: r.width, bg: cs.backgroundColor, bgi: cs.backgroundImage, shadow: cs.boxShadow };
    });
    // Even: a flat colour, no gradient; its shadow carries it out to the line.
    expect(sep.bgi).toBe('none');
    expect(sep.shadow).toMatch(/-4px 0px 0px/);
    const s = await stripBox(page, 'right', 'l');
    const row = await devicePixels(page, { x: Math.round(s.x), y: Math.round(sep.y), width: 60, height: 1 });
    const line = await devicePixels(page, { x: Math.round(s.x), y: Math.round(sep.y) + 3, width: 60, height: 1 });
    // On the separator's row from the line on (px 5 is the edge line) it is brighter than the row under it, without a gap.
    for (let i = 6; i < 60; i++) expect(grey(row.at(i, 0)), `sep px ${i}`).toBeGreaterThan(grey(line.at(i, 0)));
    // Very quiet: a few levels only.
    expect(grey(row.at(40, 0)) - grey(line.at(40, 0))).toBeLessThan(12);

    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: false } }));
    await expect(page.locator('.wc-cockpit[data-dock-border="off"]')).toHaveCount(1);
    const visible = (sel: string) => page.locator(sel).evaluateAll((els) => els.filter((e) => (e as HTMLElement).checkVisibility()).length);
    expect(await visible('.wc-dock .wc-dock-edge-line')).toBe(0);
    expect(await visible('.wc-dock .wc-dock-edge-bg')).toBe(0);
    expect(await visible('.wc-dock > .wc-dock-sep')).toBe(0);
    await expect(page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t')).toBeVisible();
    // The light stays (lower) and starts at the game: the first px beside the game is lit, not black.
    await page.waitForTimeout(200);
    const off = await acrossRight(page);
    expect(grey(off[0]!), off.map(hex).join(' ')).toBeGreaterThan(15);
  });

  test('clear: no surface and no light on it; the line and a little bloom stay', async ({ page }) => {
    await demo(page);
    await reference(page);
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await expect(page.locator('.wc-cockpit[data-dock-bg="clear"]')).toHaveCount(1);
    expect(await page.locator('.wc-dock > .wc-dock-edge').first().evaluate((e) => getComputedStyle(e, '::before').display)).toBe('none');
    await page.waitForTimeout(300);
    const got = await acrossRight(page);
    expect(grey(got[5]!), got.map(hex).join(' ')).toBeGreaterThan(50);
    // Past the strip only the page (and the pane's own content) is left: a black px a cell in.
    expect(grey(got[12]!)).toBeLessThan(3);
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
    const shown = await lines.evaluateAll((els) => els.map((e) => [getComputedStyle(e).display, getComputedStyle(e).backgroundColor, getComputedStyle(e).height]));
    const accent = await page.evaluate(() => getComputedStyle(document.querySelector('.wc-dock')!).getPropertyValue('--dock-hot').trim());
    expect(accent).not.toBe('');
    for (const [display, bg, height] of shown) {
      expect(display).toBe('block');
      expect(bg).not.toBe('rgba(0, 0, 0, 0)');
      expect(height).toBe('2px');
    }
    await page.mouse.move(700, 450);
    await expect(lines).toHaveCount(0);
  });
});

/** The device pixels of a joint box as grey levels: `m[y][x]`, the box `n` × `n`, and the dpr. */
async function joint(page: Page, corner: string): Promise<{ n: number; m: number[][] }> {
  const r = await page.locator(`.wc-dock-joint[data-corner="${corner}"]`).evaluate((e) => {
    const b = e.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height, dpr: devicePixelRatio };
  });
  const clip = { x: Math.floor(r.x) - 1, y: Math.floor(r.y) - 1, width: Math.ceil(r.w) + 3, height: Math.ceil(r.h) + 3 };
  const d = await devicePixels(page, clip);
  const ox = Math.round((r.x - clip.x) * r.dpr);
  const oy = Math.round((r.y - clip.y) * r.dpr);
  const n = Math.round(r.w * r.dpr);
  expect(Math.round(r.h * r.dpr)).toBe(n);
  const m = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => grey(d.at(ox + x, oy + y))));
  return { n, m };
}

for (const dpr of [1, 2]) {
  dprTest.describe(`Light at device scale ${dpr}`, () => {
    dprTest.use({ dpr });

    dprTest('the line is one hairline of the mock strength, and turns the corners as one clean line', async ({ dprPage: page }) => {
      await page.setViewportSize({ width: 1600, height: 900 });
      await demo(page);
      await expectDpr(page, dpr);
      await reference(page);
      await fourDocks(page);
      await page.mouse.move(700, 450);
      await page.waitForTimeout(400);
      // The straight stretch: free px, then exactly `dpr` px of the line, then the much darker bloom.
      const got = await acrossRight(page);
      const at = got.map(hex).join(' ');
      const first = got.findIndex((c) => grey(c) > 30);
      const E = Math.round((await stripBox(page, 'right', 'l')).w * dpr);
      expect(first, at).toBe(Math.floor(E / 2));
      for (let i = 0; i < dpr; i++) expect(close(got[first + i]!, rgb('#56504a'), 5), `line px ${i}: ${at}`).toBe(true);
      expect(grey(got[first + dpr]!), at).toBeLessThan(grey(got[first]!) - 25);
      expect(close(got[first + dpr]!, rgb('#332c26'), 6), `bloom: ${at}`).toBe(true);
      // The joints: symmetric about their diagonal, and the line runs through them as an L of the same colour
      // (read without the grain, whose noise is not symmetric).
      await page.addStyleTag({ content: '.wc-dock-tex { visibility: hidden !important; }' });
      await page.waitForTimeout(200);
      const line = grey((await acrossRight(page))[first]!);
      for (const corner of ['tl', 'br']) {
        const { n, m } = await joint(page, corner);
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) expect(Math.abs(m[y]![x]! - m[x]![y]!), `${corner} (${x}, ${y}) vs (${y}, ${x})`).toBeLessThanOrEqual(3);
        const free = Math.floor(n / 2);
        // tl: the game at the box's bottom right, so the line lies at n − free − dpr … n − free; br: at free … free + dpr.
        const l0 = corner === 'tl' ? n - free - dpr : free;
        for (let k = 0; k < dpr; k++) {
          // The row of the horizontal line, from the mitre to the box's side toward its strip (tl: east; br: west).
          const along = corner === 'tl' ? Array.from({ length: n - l0 }, (_, i) => l0 + i) : Array.from({ length: l0 + dpr }, (_, i) => i);
          for (const i of along) expect(Math.abs(m[l0 + k]![i]! - line), `${corner} line row ${l0 + k} px ${i}`).toBeLessThanOrEqual(6);
        }
        // The free px toward the game stay dark (no light on the uncovered corner).
        const fx = corner === 'tl' ? n - 1 : 0;
        expect(m[fx]![fx]!, `${corner} free corner`).toBeLessThan(3);
      }
    });
  });
}

// ------------------------------------------------------------------ Paper

const PAPER = '#f4ecd8';

/** Light on Paper, Plain, themed, border on, no weather: the Paper reference state. */
async function paper(page: Page, look: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(
    (l) =>
      window.__wc!.settings.update({
        weather: { enabled: false },
        appearance: { bg: '#f4ecd8', fg: '#000000', font: 'hack', size: 17 },
        dockLook: { theme: 'light', color: 'black', border: true, background: 'themed', ...l },
      }),
    look,
  );
  await expect(page.locator('.wc-cockpit[data-dock-theme="light"] > .wc-dock[data-light]').first()).toBeAttached();
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
}

/** WCAG contrast of two sRGB colours (0–255). */
function contrast(a: readonly number[], b: readonly number[]): number {
  const lum = (c: readonly number[]) => {
    const f = (v: number) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Floats a pane with the lantern frame (its own border on), so the dock can be seen next to it. */
async function floatLantern(page: Page, id: 'group' | 'timers' | 'comm', r: { x: number; y: number; w: number; h: number }): Promise<void> {
  await page.evaluate(
    ({ id, r }) =>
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
        d.layout.floating = [...d.layout.floating.filter((f) => f.id !== id), { id, ...r }];
        d.panes[id] = { ...d.panes[id], on: true, border: true };
      }),
    { id, r },
  );
  await expect(page.locator(`.wc-pane-${id}[data-framed]`)).toHaveCount(1);
}

test.describe('Light on Paper', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('the edge is a quiet engraved hairline with a lit lip, half the strip from the game; the parchment light dies away into the dock', async ({ page }) => {
    await demo(page);
    await paper(page);
    await expect.poll(async () => (await stripBox(page, 'right', 'l')).w).toBe(10);
    await page.waitForTimeout(300);
    const got = await acrossRight(page);
    const at = got.map(hex).join(' ');
    // Five free px of the page, then the line, darker than everything round it.
    for (let i = 0; i < 5; i++) expect(close(got[i]!, rgb(PAPER), 2), `free px ${i}: ${at}`).toBe(true);
    for (const i of [4, 6, 7, 12]) expect(grey(got[5]!), `line vs px ${i}: ${at}`).toBeLessThan(grey(got[i]!) - 15);
    // Quiet: a hairline that reads, but far from ink (the lantern's engraved edge is ≈ 5:1 on paper).
    const k = contrast(got[5]!, got[12]!);
    expect(k, at).toBeGreaterThan(1.25);
    expect(k, at).toBeLessThan(1.8);
    // Brass for Plain: warm (R above B).
    expect(got[5]![0] - got[5]![2], at).toBeGreaterThan(10);
    // The lit lip beside it: lighter than the page.
    expect(grey(got[6]!), at).toBeGreaterThan(grey(got[0]!) + 6);
    // The light dies away: near the line the surface is lighter than 25 cells in (the panes hidden).
    await page.addStyleTag({ content: '.wc-cockpit > .wc-pane { visibility: hidden !important; }' });
    await page.waitForTimeout(200);
    const s = await stripBox(page, 'right', 'l');
    const y = Math.round(s.y + s.h * 0.6);
    const near = await devicePixels(page, { x: Math.round(s.x + s.w + 2), y, width: 4, height: 1 });
    const far = await devicePixels(page, { x: Math.round(s.x + 250), y, width: 4, height: 1 });
    const avg = (d: { w: number; at: (x: number, y: number) => Rgb }) => Array.from({ length: d.w }, (_, i) => grey(d.at(i, 0))).reduce((a, v) => a + v, 0) / d.w;
    expect(avg(near)).toBeGreaterThan(avg(far) + 4);
  });

  test('a heading reads against the dock (≥ 4.5 on its darkest px), themed and glass, Plain, warm and cool', async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    await page.mouse.move(700, 450);
    const worst: string[] = [];
    for (const color of ['black', 'orange', 'blue'] as const)
      for (const background of ['themed', 'glass'] as const) {
        await paper(page, { color, background });
        await expect(page.locator(`.wc-cockpit[data-dock-bg="${background}"] > .wc-dock[data-tint="${color}"]`).first()).toBeAttached();
        await page.waitForTimeout(250);
        for (const id of ['group', 'comm', 'character', 'timers', 'map']) {
          const head = page.locator(`.wc-pane[data-pane="${id}"] > .wc-pane-head`);
          const t = page.locator(`.wc-pane[data-pane="${id}"] > .wc-pane-head > .wc-pane-head-t`);
          const ink = rgb(
            '#' +
              (await t.evaluate((e) => {
                const cv = document.createElement('canvas');
                cv.width = cv.height = 1;
                const g = cv.getContext('2d')!;
                g.fillStyle = getComputedStyle(e).color;
                g.fillRect(0, 0, 1, 1);
                return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)).map((v) => v.toString(16).padStart(2, '0')).join('');
              })),
          );
          // The row behind the title, title hidden: its darkest px.
          const tb = (await t.boundingBox())!;
          const hb = (await head.boundingBox())!;
          await t.evaluate((e) => ((e as HTMLElement).style.visibility = 'hidden'));
          const d = await devicePixels(page, { x: Math.round(tb.x), y: Math.round(hb.y), width: Math.round(tb.width), height: Math.round(hb.height) });
          await t.evaluate((e) => ((e as HTMLElement).style.visibility = ''));
          let k = Infinity;
          for (let yy = 0; yy < d.h; yy++) for (let xx = 0; xx < d.w; xx++) k = Math.min(k, contrast(ink, d.at(xx, yy)));
          worst.push(`${color} ${background} ${id} ${k.toFixed(2)}`);
          expect(k, `${color} ${background} ${id}: ink ${hex(ink)}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    console.log(`Paper heading contrast: ${worst.join(', ')}`);
  });

  test('separators are one even faint ink line that stands on the edge line; the tints colour the line (brass, pewter)', async ({ page }) => {
    await demo(page);
    await fourDocks(page);
    await paper(page);
    await page.mouse.move(700, 450);
    await page.waitForTimeout(300);
    const sep = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-sep').first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { y: r.y, bgi: getComputedStyle(e).backgroundImage, shadow: getComputedStyle(e).boxShadow };
    });
    expect(sep.bgi).toBe('none');
    expect(sep.shadow).toMatch(/-4px 0px 0px/);
    const s = await stripBox(page, 'right', 'l');
    const row = await devicePixels(page, { x: Math.round(s.x), y: Math.round(sep.y), width: 60, height: 1 });
    const under = await devicePixels(page, { x: Math.round(s.x), y: Math.round(sep.y) + 3, width: 60, height: 1 });
    for (let i = 6; i < 60; i++) expect(grey(row.at(i, 0)), `sep px ${i}`).toBeLessThan(grey(under.at(i, 0)));
    // Very quiet: a few levels only.
    expect(grey(under.at(40, 0)) - grey(row.at(40, 0))).toBeLessThan(12);
    // A cool tint gives a pewter line: B at least R.
    await paper(page, { color: 'blue' });
    await page.waitForTimeout(300);
    const cool = await acrossRight(page);
    expect(cool[5]![2], cool.map(hex).join(' ')).toBeGreaterThanOrEqual(cool[5]![0]);
    // Clear: no light on a surface, the line and its lip stay.
    await paper(page, { background: 'clear' });
    await page.waitForTimeout(300);
    const clear = await acrossRight(page);
    expect(grey(clear[5]!), clear.map(hex).join(' ')).toBeLessThan(grey(clear[0]!) - 15);
    expect(await page.locator('.wc-dock > .wc-dock-edge').first().evaluate((e) => getComputedStyle(e, '::before').display)).toBe('none');
    // Border off: no line, the light stays and starts at the game.
    await paper(page, { border: false });
    await page.waitForTimeout(300);
    const visible = (sel: string) => page.locator(sel).evaluateAll((els) => els.filter((e) => (e as HTMLElement).checkVisibility()).length);
    expect(await visible('.wc-dock .wc-dock-edge-orn')).toBe(0);
    expect(await visible('.wc-dock > .wc-dock-sep')).toBe(0);
    const off = await acrossRight(page);
    // (On paper the parchment's light is whiter, not brighter: it shows in blue.)
    expect(off[0]![2], off.map(hex).join(' ')).toBeGreaterThan(rgb(PAPER)[2] + 3);
  });
});

test.describe('stage pictures', () => {
  // A new profile, as the owner sees it, with Light chosen.
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1600, height: 900 } });
  test.skip(!SHOTS, 'WC_SHOTS not set');

  const shot = async (page: Page, name: string, hover?: { x: number; y: number }): Promise<void> => {
    await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
    await page.mouse.move(hover?.x ?? 500, hover?.y ?? 450);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/82-e1-${name}.png` });
  };

  test('Light: default (glass), themed, clear, border off, all docks, tints, hot edge, narrow, Paper', async ({ page }) => {
    test.setTimeout(150_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { theme: 'light' } }));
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
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed' } }));
    await shot(page, 'border-off-themed');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: true, background: 'themed', color: 'orange' } }));
    await shot(page, 'tint-orange');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'blue' } }));
    await shot(page, 'tint-blue');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'black' } }));
    const handle = page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first();
    await expect(handle).toBeAttached();
    const h = (await handle.boundingBox())!;
    await shot(page, 'hot-edge', { x: h.x + h.width / 2, y: h.y + h.height / 2 });
    // The narrow case: the input row runs on under the right dock (the concave elbow).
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
    // Paper (part F designs Light's own): readable through the base look.
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000' } }));
    await expect(page.locator('.wc-dock[data-light]').first()).toBeAttached();
    await shot(page, 'paper');
  });

  test('Light on Paper: default (glass), themed, clear, border off, all docks, tints, beside a lantern', async ({ page }) => {
    test.setTimeout(150_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    await demo(page);
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000' }, dockLook: { theme: 'light' } }));
    await expect(page.locator('.wc-dock[data-light]').first()).toBeAttached();
    await floatLantern(page, 'timers', { x: 30, y: 3, w: 40, h: 10 });
    const paperShot = async (name: string): Promise<void> => {
      await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
      await page.mouse.move(500, 600);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${SHOTS}/82-f-light-${name}.png` });
    };
    await paperShot('default');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed' } }));
    await paperShot('themed');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await paperShot('clear');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass', border: false } }));
    await paperShot('border-off');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'themed', border: true } }));
    await fourDocks(page);
    await paperShot('all-docks');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'orange' } }));
    await paperShot('tint-orange');
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'blue' } }));
    await paperShot('tint-blue');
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
      await page.screenshot({ path: `${SHOTS}/82-e1-joint-dpr${dpr}.png`, clip: { x: Math.round(j.x) - 90, y: Math.round(j.y) - 50, width: 200, height: 120 } });
      await ctx.close();
    });
  }
});
