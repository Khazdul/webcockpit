// Stage 82 part E2 (ADR 0178): Braid on the dark page. A bold two-strand
// braid floats over the game: no rule on the game side, and the surface
// under it is cut to the braid's own contour (the surface's clip), so the
// game shows between its scallops; the strands turn every corner; inside
// (stage 85 B) leather, scored separators, each title on a paper label in
// brown ink. Border off removes braid and separators, the headings stay. On
// Paper (part F) the same structure in the lantern's Paper metal: the braid
// in the tint's brass or pewter with engraved outlines, cut to its contour,
// engraved separators, pale leather, the titles on labels of whiter paper.
//
// WC_SHOTS=<dir> saves the stage pictures (docs/stages/img/82-e2-*.png):
// the default (glass), themed, clear, border off, all four docks, the narrow
// input row (the elbow), a warm and a cool tint, the hot edge, and a corner
// at device scale 1 and 2; and 82-f-braid-*.png, Paper beside a floating
// lantern (default, themed, all docks, clear, border off, two tints, a corner).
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

/** The narrow case: two side docks leave too little room to type; the input row runs on under the right dock (the elbow). */
async function narrow(page: Page): Promise<void> {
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
    // A light tint, so the surface stands apart from the game's black; the leather's grain and its
    // darkening toward the sides (stage 85 B) hidden, so the surface is one colour to find.
    await braid(page, { color: 'blue' });
    await page.addStyleTag({ content: '.wc-dock-surface > i { display: none !important; }' });
    await expect.poll(async () => (await stripBox(page, 'right', 'l')).w).toBe(10);
    await page.waitForTimeout(300);
    // The surface's clip follows the contour: many points, not the box less a rectangle.
    const clip = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-surface').evaluate((e) => e.style.clipPath);
    expect(clip).toMatch(/^path\(evenodd, /);
    // (The contour's samples are thinned since stage 83 H: about one point per 2 px of strip.)
    expect(clip.split('L').length).toBeGreaterThan(200);
    // The braid is drawn: its drawing inked in the pen and tiled with its period (an image, not a mask:
    // stage 83 H, dock-resize.spec.ts), the arms only carry the line.
    const orn = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-edge > .wc-dock-edge-orn').first().evaluate((e) => {
      const cs = getComputedStyle(e);
      return { image: cs.backgroundImage, mask: cs.maskImage || cs.webkitMaskImage || 'none', per: getComputedStyle(e.parentElement!).getPropertyValue('--braid-per') };
    });
    expect(orn.image).toMatch(/^url\("data:image\/svg\+xml/);
    expect(decodeURIComponent(orn.image)).toMatch(/<feFlood flood-color='[^']+'\/>/);
    expect(orn.mask).toBe('none');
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
    // Cold, a drawing can take a frame longer than the elements.
    const masked = (sel: string) => page.locator(sel).evaluateAll((els) => els.length > 0 && els.every((i) => /^url\(/.test(getComputedStyle(i).backgroundImage)));
    await expect.poll(() => masked('.wc-dock > .wc-dock-joint > i')).toBe(true);
    const marks = await joints.evaluateAll((els) =>
      els.map((j) => {
        const i = j.querySelector(':scope > i')!;
        const cs = getComputedStyle(i);
        const armOrn = [...j.querySelectorAll('.wc-dock-edge-orn')].map((o) => getComputedStyle(o).display);
        const armLine = [...j.querySelectorAll('.wc-dock-edge-line')].map((o) => getComputedStyle(o).display);
        return { corner: (j as HTMLElement).dataset.corner, mask: cs.backgroundImage, transform: cs.transform, armOrn, armLine };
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
    // The narrow layout can rebuild the joint after its drawing first shows
    // (seen under load in Firefox): read the drawing again until it holds.
    const cm = marks.find((m) => m.corner === 'tr')!.mask;
    await expect(async () => {
      const em = await elbow.evaluate((i) => getComputedStyle(i).backgroundImage);
      expect(em).toMatch(/^url\(/);
      expect(em).not.toBe(cm);
    }).toPass();
  });

  test('stage 85 B: a title reads on its paper label (≥ 4.5:1) in every tint, glass and themed', async ({ page }) => {
    await demo(page);
    await braid(page);
    await fourDocks(page);
    await page.mouse.move(700, 450);
    for (const color of ['black', 'orange', 'blue', 'red', 'green', 'purple', 'grey'] as const) {
      for (const bg of ['glass', 'themed'] as const) {
        await page.evaluate((l) => window.__wc!.settings.update({ dockLook: l as never }), { color, background: bg });
        await expect(page.locator(`.wc-cockpit[data-dock-bg="${bg}"] > .wc-dock[data-tint="${color}"]`).first()).toBeAttached();
        await page.waitForTimeout(150);
        for (const id of ['group', 'comm', 'character', 'timers']) {
          const t = page.locator(`.wc-pane[data-pane="${id}"] .wc-pane-head-t`);
          const ink = await inkRgb(page, await t.evaluate((e) => getComputedStyle(e).color));
          const px = await devicePixels(page, labelTop((await t.boundingBox())!));
          let worst = Infinity;
          for (let x = 0; x < px.w; x++) worst = Math.min(worst, contrast(ink, px.at(x, 0)));
          expect(worst, `${color} ${bg} ${id}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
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

});

/** WCAG contrast of two sRGB colours (0–255). */
function contrast(a: readonly number[], b: readonly number[]): number {
  const lum = (c: readonly number[]): number => {
    const f = (v: number): number => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** The rows of a title's paper label above its capitals (the label is the title's box less 2 px above and below), inside its rounded ends. */
const labelTop = (box: { x: number; y: number; width: number }) => ({ x: Math.round(box.x) + 3, y: Math.round(box.y) + 3, width: Math.round(box.width) - 6, height: 2 });

/** An ink's rgb through a 1 × 1 canvas. */
const inkRgb = (page: Page, ink: string): Promise<number[]> =>
  page.evaluate((c) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const g = cv.getContext('2d')!;
    g.fillStyle = c;
    g.fillRect(0, 0, 1, 1);
    return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }, ink);

const PAPER = { bg: '#f4ecd8', fg: '#000000' };

/** Paper as the owner's light page; one pane floats over the game in its lantern frame, to compare. */
async function paper(page: Page): Promise<void> {
  await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), PAPER);
  await expect(page.locator('.wc-dock[data-light]').first()).toBeAttached();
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
      d.layout.floating.push({ id: 'ui', x: 72, y: 16, w: 34, h: 9 });
      d.panes.ui.on = true;
      d.panes.ui.border = true;
      d.panes.ui.glass = true;
    }),
  );
  await expect(page.locator('.wc-pane[data-pane="ui"][data-framed][data-light]')).toBeVisible();
}

test.describe('Braid on Paper', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('the braid in the metal, cut to its contour; no glow; the inside as the lantern\'s Paper', async ({ page }) => {
    await demo(page);
    await braid(page, { background: 'glass' });
    await fourDocks(page);
    await paper(page);
    const right = page.locator('.wc-dock[data-dock="right"]');
    await expect(right).toHaveAttribute('data-light', '');
    // The same structure as the dark page: the surface cut to the braid's contour, the strips drawn in the pen
    // (the drawing inked as an image since stage 83 H; the ink is in its flood).
    await expect.poll(() => right.locator('.wc-dock-surface').evaluate((e) => e.style.clipPath.split('L').length)).toBeGreaterThan(200);
    const orn = await right.locator('.wc-dock-edge > .wc-dock-edge-orn').first().evaluate((e) => {
      const image = getComputedStyle(e).backgroundImage;
      return { mask: image, bg: decodeURIComponent(image).match(/<feFlood flood-color='([^']+)'/)?.[1] ?? '' };
    });
    expect(orn.mask).toMatch(/^url\("data:image\/svg\+xml/);
    // The pen is the lantern's metal (it stands from the page as the band's body does: not ink, not the dark page's
    // light), its strands outlined in the engraving and casting a small warm shadow, not a glow.
    const pen = await page.evaluate((c) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1;
      const g = cv.getContext('2d')!;
      g.fillStyle = c;
      g.fillRect(0, 0, 1, 1);
      return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
    }, orn.bg);
    const page_ = [0xf4, 0xec, 0xd8];
    expect(contrast(pen, page_)).toBeGreaterThan(2);
    expect(contrast(pen, page_)).toBeLessThan(4);
    const filter = await right.locator('.wc-dock-edge').first().evaluate((e) => getComputedStyle(e).filter);
    expect(filter.match(/drop-shadow/g)?.length).toBe(3);
    expect(filter).toMatch(/rgba\(50, 35, 10, 0\.32\)/);
    // Engraved separators: a line with a white lip.
    const seps = await page.locator('.wc-dock > .wc-dock-sep').evaluateAll((els) => els.map((e) => getComputedStyle(e).boxShadow));
    expect(seps.length).toBeGreaterThan(0);
    for (const b of seps) expect(b).toMatch(/rgba\(255, 255, 255, 0\.65\) 0px 1px 0px/);
    // Docked headings in brown ink with a white lip, on a label of paper (a gradient with a shadow).
    const head = await page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t').evaluate((t) => ({ shadow: getComputedStyle(t).textShadow, label: getComputedStyle(t, '::before').backgroundImage, cast: getComputedStyle(t, '::before').boxShadow }));
    expect(head.shadow).toMatch(/rgba\(255, 255, 255, 0\.6\)/);
    expect(head.label).toMatch(/^linear-gradient/);
    expect(head.cast).not.toBe('none');

    // Hot: the amber line without a glow.
    const h = (await page.locator('.wc-handle[data-kind="edge"][data-dock="right"]').first().boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    const lines = page.locator('.wc-dock .wc-dock-edge[data-hot] > .wc-dock-edge-line');
    await expect.poll(() => lines.count()).toBeGreaterThan(1);
    for (const sh of await lines.evaluateAll((els) => els.map((e) => getComputedStyle(e).boxShadow))) expect(sh).toMatch(/0px 0px 0px 1px/);
    await page.mouse.move(700, 450);

    // Clear: a light halo round the braid; nothing behind a heading.
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'clear' } }));
    await expect(page.locator('.wc-cockpit[data-dock-bg="clear"]')).toHaveCount(1);
    await expect.poll(() => right.locator('.wc-dock-edge').first().evaluate((e) => getComputedStyle(e).filter)).toMatch(/rgba?\(255, 253, 245/);
    expect(await page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t').evaluate((t) => getComputedStyle(t, '::before').display)).toBe('none');

    // Border off: no braid, no separators, the plain clip; the headings stay.
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { background: 'glass', border: false } }));
    await expect(page.locator('.wc-cockpit[data-dock-border="off"]')).toHaveCount(1);
    expect(await page.locator('.wc-dock > :is(.wc-dock-edge, .wc-dock-joint, .wc-dock-sep)').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length)).toBe(0);
    for (const c of await page.locator('.wc-dock > .wc-dock-surface').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.clipPath))) expect(c.split('L').length).toBeLessThan(3);
    await expect(page.locator('.wc-pane[data-pane="map"] .wc-pane-head-t')).toBeVisible();
  });

  test('a heading reads against the dock (≥ 4.5:1), the separators and the edge line show but stay quiet', async ({ page }) => {
    await demo(page);
    await braid(page);
    await fourDocks(page);
    await paper(page);
    await page.mouse.move(700, 450);
    const report: string[] = [];
    for (const color of ['black', 'orange', 'blue', 'red', 'green', 'purple', 'grey'] as const) {
      for (const bg of ['glass', 'themed'] as const) {
        await page.evaluate((l) => window.__wc!.settings.update({ dockLook: l as never }), { color, background: bg });
        await expect(page.locator(`.wc-cockpit[data-dock-bg="${bg}"] > .wc-dock[data-tint="${color}"]`).first()).toBeAttached();
        await page.waitForTimeout(150);
        for (const id of ['group', 'comm', 'character', 'timers']) {
          const t = page.locator(`.wc-pane[data-pane="${id}"] .wc-pane-head-t`);
          const box = (await t.boundingBox())!;
          const ink = await t.evaluate((e) => getComputedStyle(e).color);
          const inkRgb = await page.evaluate((c) => {
            const cv = document.createElement('canvas');
            cv.width = cv.height = 1;
            const g = cv.getContext('2d')!;
            g.fillStyle = c;
            g.fillRect(0, 0, 1, 1);
            return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
          }, ink);
          // What lies behind the title: its label's top rows (above the capitals), inside its ends; the worst px.
          const px = await devicePixels(page, labelTop(box));
          let worst = Infinity;
          for (let x = 0; x < px.w; x++) worst = Math.min(worst, contrast(inkRgb, px.at(x, 0)));
          report.push(`${color} ${bg} ${id} ${worst.toFixed(2)}`);
          expect(worst, `${color} ${bg} ${id} ink ${ink}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    console.log(`heading contrast on Paper:\n${report.join('\n')}`);

    // Plain, themed: a separator and the edge line stand from the paper, quietly (well under the title's contrast).
    await page.evaluate(() => window.__wc!.settings.update({ dockLook: { color: 'black', background: 'themed' } }));
    await page.waitForTimeout(150);
    const sep = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-sep').first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width };
    });
    const sp = await devicePixels(page, { x: Math.round(sep.x + 40), y: Math.round(sep.y) - 3, width: 1, height: 6 });
    const sepC = contrast(sp.at(0, 3), sp.at(0, 0));
    // The edge line lies under the braid's outline: read its colour over the paper beside it.
    const s = await stripBox(page, 'right', 'l');
    const ep = await devicePixels(page, { x: Math.round(s.x + s.w) + 3, y: Math.round(s.y + 300), width: 1, height: 1 });
    const hair = await page.locator('.wc-dock[data-dock="right"] > .wc-dock-edge > .wc-dock-edge-line').first().evaluate((e) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1;
      const g = cv.getContext('2d')!;
      g.fillStyle = getComputedStyle(e).backgroundColor;
      g.fillRect(0, 0, 1, 1);
      return Array.from(g.getImageData(0, 0, 1, 1).data);
    });
    const under = ep.at(0, 0);
    const lineC = contrast([0, 1, 2].map((i) => (hair[i]! * hair[3]! + under[i]! * (255 - hair[3]!)) / 255), under);
    console.log(`separator ${sepC.toFixed(2)}, edge line ${lineC.toFixed(2)}`);
    expect(sepC).toBeGreaterThan(1.1);
    expect(sepC).toBeLessThan(2);
    expect(lineC).toBeGreaterThan(1.1);
    expect(lineC).toBeLessThan(3);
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

  test('Braid on Paper: default (glass), themed, clear, border off, all docks, tints, beside a floating lantern', async ({ page }) => {
    test.setTimeout(120_000);
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    const pshot = async (name: string): Promise<void> => {
      await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
      await page.mouse.move(500, 450);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${SHOTS}/82-f-braid-${name}.png` });
    };
    await demo(page);
    await set(page, { theme: 'braid' });
    await paper(page);
    await floatUi(page);
    await pshot('default');
    await set(page, { background: 'themed' });
    await pshot('themed');
    await fourDocks(page);
    await floatUi(page);
    await set(page, { background: 'glass' });
    await pshot('all-docks');
    await set(page, { background: 'clear' });
    await pshot('clear');
    await set(page, { background: 'glass', border: false });
    await pshot('border-off');
    await set(page, { border: true, background: 'themed', color: 'orange' });
    await pshot('tint-orange');
    await set(page, { color: 'blue' });
    await pshot('tint-blue');
  });

  test('Braid on Paper: a corner at device scale 2', async ({ browser, baseURL }) => {
    test.skip(test.info().project.name !== 'chromium', 'chromium only');
    const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1600, height: 900 }, storageState: { cookies: [], origins: [] }, ...(baseURL ? { baseURL } : {}) });
    const page = await ctx.newPage();
    await demo(page);
    await braid(page, { background: 'glass' });
    await fourDocks(page);
    await paper(page);
    await page.mouse.move(800, 450);
    await page.waitForTimeout(800);
    const j = await page.locator('.wc-dock-joint[data-corner="tr"]').evaluate((e) => {
      const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y };
    });
    await page.screenshot({ path: `${SHOTS}/82-f-braid-corner-dpr2.png`, clip: { x: Math.round(j.x) - 110, y: Math.round(j.y) - 50, width: 200, height: 120 } });
    await ctx.close();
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
