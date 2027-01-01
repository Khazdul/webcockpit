// Stage 22 (ADR 0082) and 26 (ADR 0088): map tilesets. Settings → Mapper picks a set
// from its preview cards (ADR 0118); the
// Map pane fetches that set's files (the default pixmaps only for files
// the set lacks) and swaps the tiles live. An HTML replay embeds the default
// tiles.
// A community set switches the map background to white and choosing
// Default again restores the user's colour.
//
// WC_MAP_SHOT_DIR=<dir> saves screenshots of the three sets at the
// same spot.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { expect, type Page, type Request, test } from '@playwright/test';
import { readMm2 } from '../../src/map/mm2';
import { gmcpLine } from '../unit/map-grid';
import { decodePayload } from '../../src/replay/codec';
import { TILESETS } from '../../src/map/tilesets';
import { RENDERER_PIXMAPS } from '../../src/map/render/textures';

const SHOT_DIR = process.env.WC_MAP_SHOT_DIR;
const inflate = async (z: Uint8Array): Promise<Uint8Array> => new Uint8Array(inflateSync(z));
/** "Orc Sleeping Warrens" (the rent room) in arda.mm2: mob and load icons, trails, walls. */
const RENT_ROOM = 7636;

/**
 * Map tile requests, as paths under `/map/` (`pixmaps/x.png`, `tilesets/gefe-rik/x.png`);
 * not the picker's previews (`tilesets/previews/`, ADR 0118).
 */
function trackTiles(page: Page): string[] {
  const seen: string[] = [];
  const on = (r: Request) => {
    const m = /\/map\/((?:pixmaps|tilesets)\/[^?]+)$/.exec(r.url());
    if (m && !m[1]!.startsWith('tilesets/previews/')) seen.push(decodeURIComponent(m[1]!));
  };
  page.context().on('request', on);
  return seen;
}

/** Keeps a handle on the map worker (debugScene), and counts its frames and its words that new tiles are drawn. */
async function grabWorker(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const Base = window.Worker;
    const list: Worker[] = [];
    const said = { frame: 0, tilesDrawn: 0 };
    Object.assign(window, { __mapWorkers: list, __mapSaid: said });
    window.Worker = class extends Base {
      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        if (opts?.name !== 'map') return;
        list.push(this);
        this.addEventListener('message', (e: MessageEvent<{ t: string }>) => {
          if (e.data.t === 'frame' || e.data.t === 'tilesDrawn') said[e.data.t]++;
        });
      }
    };
  });
}

/**
 * Settings → Mapper (ADR 0107): its tileset picker (ADR 0118), the
 * Background colour dropdown, the credit line.
 */
async function openMapperSettings(page: Page) {
  await page.locator('.wc-mb[data-mb="settings"]').click();
  await page.locator('.wc-ck-tab[data-tab="mapper"]').click();
  const pop = page.locator('.wc-sp-settings');
  /** The checked card. */
  const tileset = pop.locator('.wc-sp-tileset .wc-ck-card[aria-checked="true"]');
  const background = pop.locator('.wc-ck-dd[aria-label="Background colour"]');
  const credit = pop.locator('.wc-sp-tileset .wc-ck-help');
  const pickTileset = async (id: string) => {
    await pop.locator(`.wc-sp-tileset .wc-ck-card[data-value="${id}"]`).click();
  };
  /** The card checked is `id` (one at a time). */
  const chosen = async (id: string) => {
    await expect(tileset).toHaveCount(1);
    await expect(tileset).toHaveAttribute('data-value', id);
  };
  return { tileset, background, credit, pickTileset, chosen };
}

/**
 * Sets the scene and waits for a frame. A frame takes headless Chromium's
 * software GPU about a second: scenes sent faster than that keep the map's
 * thread at drawing, and new tiles (0.2 s to decode) wait up to 25 s.
 */
async function scene(page: Page, zoom: number): Promise<void> {
  await page.evaluate(
    async ([room, z]) => {
      const said = (window as unknown as { __mapSaid: { frame: number } }).__mapSaid;
      const frames = said.frame;
      const w = (window as unknown as { __mapWorkers: Worker[] }).__mapWorkers[0]!;
      w.postMessage({ t: 'debugScene', scene: { room, located: true, color: 0xffff00, path: [], members: [] }, center: { room }, zoom: z });
      while (said.frame === frames) await new Promise((done) => setTimeout(done, 20));
    },
    [RENT_ROOM, zoom] as const,
  );
}

/** Chooses tileset `id`: exactly its files are fetched, and the map says it is drawn with them. */
async function swap(page: Page, tiles: string[], id: string): Promise<void> {
  const drawn = () => page.evaluate(() => (window as unknown as { __mapSaid: { tilesDrawn: number } }).__mapSaid.tilesDrawn);
  const was = await drawn();
  tiles.length = 0;
  await page.evaluate((tileset) => window.__wc!.settings.update({ mapper: { tileset } }), id);
  await expect(page.locator('.wc-app .wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-tileset', id);
  await expect.poll(() => [...new Set(tiles)].sort(), { timeout: 20_000 }).toEqual(expectedPaths(id));
  await expect.poll(drawn, { timeout: 20_000 }).toBeGreaterThan(was);
}

/**
 * A coarse fingerprint of the canvas (sampled red and green), to tell
 * tilesets apart, and the yellow pixels of the player square within
 * `half` px of the centre.
 */
async function sample(page: Page, half = 70): Promise<{ fp: number[]; yellow: number }> {
  const shot = await page.locator('.wc-pane-map canvas').screenshot();
  return page.evaluate(
    async ([png, h]) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const w = img.width;
      const d = g.getImageData(0, 0, w, img.height).data;
      const fp: number[] = [];
      for (let y = 8; y < img.height; y += 16) for (let x = 8; x < w; x += 16) fp.push(d[(y * w + x) * 4]!, d[(y * w + x) * 4 + 1]!);
      let yellow = 0;
      const cx = Math.floor(w / 2);
      const cy = Math.floor(img.height / 2);
      for (let y = Math.max(0, cy - h); y < Math.min(img.height, cy + h); y++) {
        for (let x = Math.max(0, cx - h); x < Math.min(w, cx + h); x++) {
          const o = (y * w + x) * 4;
          if (d[o]! > 200 && d[o + 1]! > 200 && d[o + 2]! < 80) yellow++;
        }
      }
      return { fp, yellow };
    },
    [shot.toString('base64'), half] as const,
  );
}

/**
 * The canvas fingerprint once the scene is drawn (the player's yellow
 * square at the centre, many colours) and three samples about 0.5 s
 * apart agree. Each sample sets the scene again: headless Chromium can
 * show an earlier on-demand frame for a while.
 */
async function settled(page: Page, zoom = 2): Promise<number[]> {
  const samples: number[][] = [];
  await expect
    .poll(
      async () => {
        await scene(page, zoom);
        await page.waitForTimeout(500);
        const s = await sample(page, Math.round(25 * zoom + 10));
        samples.push(s.yellow > 30 ? s.fp : []);
        const [a, b, c] = samples.slice(-3);
        return !!a && !!b && !!c && c.length > 0 && diff(a, b) === 0 && diff(b, c) === 0 && new Set(c).size > 20;
      },
      { timeout: 30_000, intervals: [0] },
    )
    .toBe(true);
  return samples.at(-1)!;
}

const diff = (a: number[], b: number[]): number =>
  a.length !== b.length || a.length === 0 ? 1 : a.reduce((n, v, i) => n + (Math.abs(v - b[i]!) > 24 ? 1 : 0), 0) / a.length;

const setOf = (id: string) => TILESETS.find((t) => t.id === id)!;

/** Every renderer pixmap, as the path it must be fetched from under set `id` (an alias: the set's own file, ADR 0088). */
function expectedPaths(id: string): string[] {
  if (id === 'default') return [...new Set(RENDERER_PIXMAPS)].sort();
  const t = setOf(id);
  const paths = RENDERER_PIXMAPS.map((p) => {
    const f = p.slice('pixmaps/'.length);
    const alias = t.aliases?.[f];
    if (alias) return `tilesets/${t.dir}/${alias}`;
    return t.lacks.includes(f) ? p : `tilesets/${t.dir}/${f}`;
  });
  return [...new Set(paths)].sort();
}

test('Settings → Mapper: a tileset is fetched (only its files), drawn and swapped live', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await grabWorker(page);
  const tiles = trackTiles(page);
  await page.setViewportSize({ width: 1600, height: 1250 });
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } } }));
  const content = page.locator('.wc-app .wc-pane-map .wc-pane-content');
  await expect(content).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect(content).toHaveAttribute('data-map-tileset', 'default');
  await expect(content).toHaveAttribute('data-map-drawn-ms', /\d/, { timeout: 30_000 });
  // The default set: only pixmaps/.
  expect(tiles.every((p) => p.startsWith('pixmaps/'))).toBe(true);
  const before = await settled(page);
  if (SHOT_DIR) await page.locator('.wc-pane-map canvas').screenshot({ path: `${SHOT_DIR}/tileset-default-${info.project.name}.png` });

  // Settings → Mapper → Tileset: Gray's Map, then Gefe & Rik (ADR 0088).
  const m = await openMapperSettings(page);
  await m.chosen('default');
  await expect(m.credit).toHaveText("MMapper's default tiles");
  // Every preview has loaded.
  const picker = page.locator('.wc-sp-settings .wc-sp-tileset');
  await expect
    .poll(() => picker.locator('img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).naturalWidth)))
    .toEqual(Array(3).fill(144));
  await m.pickTileset('grays-map');
  await m.chosen('grays-map');
  await m.pickTileset('gefe-rik');
  await m.chosen('gefe-rik');
  await expect(m.credit).toHaveText("Tiles by Octavia, after Gefe & Rik's maps");
  await expect(content).toHaveAttribute('data-map-tileset', 'gefe-rik');
  // Exactly the renderer's files: Gefe & Rik's own, the default pixmaps for what it lacks
  // (chosen afresh, so the sets passed on the way are not counted). The picker gives the background back.
  await m.pickTileset('default');
  await expect(content).toHaveAttribute('data-map-tileset', 'default');
  await expect.poll(() => tiles.some((p) => p.startsWith('tilesets/gefe-rik/')), { timeout: 20_000 }).toBe(true);
  // The default's files are asked for last, after those of every set passed.
  await expect
    .poll(() => [...new Set(tiles.slice(1 + tiles.map((p) => p.startsWith('tilesets/')).lastIndexOf(true)))].sort(), { timeout: 20_000 })
    .toEqual(expectedPaths('default'));
  await swap(page, tiles, 'gefe-rik');
  expect(tiles.some((p) => p.startsWith('tilesets/') && !p.startsWith('tilesets/gefe-rik/'))).toBe(false);
  // The popup closes, so nothing covers the map.
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop')).toHaveCount(0);
  // The same map and view, other tiles.
  await expect(content).toHaveAttribute('data-map-rooms', '30091');
  await scene(page, 2);
  await expect.poll(async () => diff(before, await settled(page)), { timeout: 30_000 }).toBeGreaterThan(0.2);
  const gefe = await settled(page);
  if (SHOT_DIR) await page.locator('.wc-pane-map canvas').screenshot({ path: `${SHOT_DIR}/tileset-gefe-rik-${info.project.name}.png` });

  await swap(page, tiles, 'grays-map');
  await scene(page, 2);
  await expect.poll(async () => diff(gefe, await settled(page)), { timeout: 30_000 }).toBeGreaterThan(0.02);
  if (SHOT_DIR) await page.locator('.wc-pane-map canvas').screenshot({ path: `${SHOT_DIR}/tileset-grays-map-${info.project.name}.png` });
  if (SHOT_DIR) {
    await settled(page, 5);
    await page.locator('.wc-pane-map canvas').screenshot({ path: `${SHOT_DIR}/tileset-grays-map-zoom5-${info.project.name}.png` });
  }

  // Back to the default: the default pixmaps again.
  await swap(page, tiles, 'default');
  await scene(page, 2);
  await expect.poll(async () => diff(before, await settled(page)), { timeout: 30_000 }).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test('a start fetches the stored set alone; an HTML replay embeds the default tiles', async ({ page }) => {
  test.setTimeout(90_000);
  const tiles = trackTiles(page);
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(() => window.__wc!.settings.update({ mapper: { tileset: 'gefe-rik' }, panes: { map: { on: true } } }));
  // Start afresh with the stored choice: nothing but that set is fetched.
  await expect(page.locator('.wc-app .wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-tileset', 'gefe-rik');
  await page.waitForTimeout(2000);
  tiles.length = 0;
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  const content = page.locator('.wc-app .wc-pane-map .wc-pane-content');
  await expect(content).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect(content).toHaveAttribute('data-map-tileset', 'gefe-rik');
  await expect.poll(() => [...new Set(tiles)].sort(), { timeout: 20_000 }).toEqual(expectedPaths('gefe-rik'));

  // The export embeds MMapper's default tiles whatever set the client
  // draws (ADR 0020 addendum 2026-10-10), and the replay's settings say so.
  const arda = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))), inflate);
  const us0 = 1_790_000_000_000_000;
  let log = gmcpLine(us0, 'Char.Name', { name: 'Rasta', fullname: 'Rasta' });
  [RENT_ROOM, RENT_ROOM + 1, RENT_ROOM + 2].forEach((r, i) => {
    const room = arda.serverId[r] ? { id: arda.serverId[r], name: arda.names[r], desc: arda.descs[r] } : { name: arda.names[r], desc: arda.descs[r] };
    log += gmcpLine(us0 + (i + 1) * 500_000, 'Room.Info', room);
  });
  const html = await page.evaluate((t) => window.__wc!.replayHtml({ texts: [t], character: 'Rasta' }), log);
  const p = await decodePayload(/id="wc-replay-payload">([^<]+)</.exec(html)![1]!);
  const files = p.map!.files;
  const pix = Object.keys(files).filter((k) => k.startsWith('pixmaps/'));
  expect(pix.length).toBeGreaterThan(10);
  for (const k of pix) {
    expect(files[k], k).toBe(`data:image/png;base64,${readFileSync(new URL(`../../public/map/${k}`, import.meta.url)).toString('base64')}`);
  }
  expect(p.map!.streamsAsIs).toBeUndefined();
  expect(p.map!.tints).toBeUndefined();
  expect(p.settings.mapper.tileset).toBe('default');
});

test('community tilesets: last in the list, a white background while chosen, restored after (ADR 0088)', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tiles = trackTiles(page);
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  // The user's own background: Navy.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } }, mapper: { background: '#101c3c' } }));
  const content = page.locator('.wc-app .wc-pane-map .wc-pane-content');
  await expect(content).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect(content).toHaveAttribute('data-map-drawn-ms', /\d/, { timeout: 30_000 });
  await expect(content).toHaveAttribute('data-map-bg', '#101c3c');
  const mapper = () => page.evaluate(() => window.__wc!.settings.get().mapper);

  const m = await openMapperSettings(page);
  await m.chosen('default');
  await expect(m.background).toContainText('Navy');

  // Gray's Map, the last in the list. Rapids come from its water file.
  tiles.length = 0;
  await m.pickTileset('grays-map');
  await m.chosen('grays-map');
  await expect(m.credit).toHaveText("Tiles by Sunnyl75, after Gray's Mapeditor");
  await expect(m.background).toContainText('White');
  await expect(content).toHaveAttribute('data-map-tileset', 'grays-map');
  await expect(content).toHaveAttribute('data-map-bg', '#ffffff');
  await expect.poll(() => [...new Set(tiles)].sort(), { timeout: 20_000 }).toEqual(expectedPaths('grays-map'));
  expect(tiles).toContain('tilesets/grays-map/terrain-water.png');
  expect(tiles.some((p) => p.endsWith('terrain-rapids.png'))).toBe(false);
  await page.waitForTimeout(1000);

  // Gefe & Rik, before it; still white, the Navy remembered.
  tiles.length = 0;
  await m.pickTileset('gefe-rik');
  await m.chosen('gefe-rik');
  await expect(m.credit).toHaveText("Tiles by Octavia, after Gefe & Rik's maps");
  await expect(m.background).toContainText('White');
  await expect(content).toHaveAttribute('data-map-tileset', 'gefe-rik');
  await expect.poll(() => [...new Set(tiles)].sort(), { timeout: 20_000 }).toEqual(expectedPaths('gefe-rik'));
  expect(tiles.some((p) => p.startsWith('tilesets/') && !p.startsWith('tilesets/gefe-rik/'))).toBe(false);
  expect(await mapper()).toMatchObject({ tileset: 'gefe-rik', background: '#ffffff', backgroundBefore: '#101c3c' });

  // An HTML replay still draws the default tiles on the Navy the user had
  // before the light set (ADR 0020 addendum 2026-10-10).
  const arda = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))), inflate);
  const us0 = 1_790_000_000_000_000;
  let log = gmcpLine(us0, 'Char.Name', { name: 'Rasta', fullname: 'Rasta' });
  const room = arda.serverId[RENT_ROOM] ? { id: arda.serverId[RENT_ROOM], name: arda.names[RENT_ROOM], desc: arda.descs[RENT_ROOM] } : { name: arda.names[RENT_ROOM], desc: arda.descs[RENT_ROOM] };
  log += gmcpLine(us0 + 500_000, 'Room.Info', room);
  const html = await page.evaluate((t) => window.__wc!.replayHtml({ texts: [t], character: 'Rasta' }), log);
  const p = await decodePayload(/id="wc-replay-payload">([^<]+)</.exec(html)![1]!);
  expect(p.map!.streamsAsIs).toBeUndefined();
  const pix = Object.keys(p.map!.files).filter((k) => k.startsWith('pixmaps/'));
  expect(pix.length).toBeGreaterThan(5);
  for (const k of pix) {
    expect(p.map!.files[k], k).toBe(`data:image/png;base64,${readFileSync(new URL(`../../public/map/${k}`, import.meta.url)).toString('base64')}`);
  }
  expect(p.settings.mapper).toMatchObject({ tileset: 'default', background: '#101c3c', backgroundBefore: '' });

  // Gray's Map, then back to Default: the Navy comes back.
  await m.pickTileset('grays-map');
  await m.chosen('grays-map');
  await m.pickTileset('default');
  await m.chosen('default');
  await expect(m.background).toContainText('Navy');
  await expect(content).toHaveAttribute('data-map-tileset', 'default');
  await expect(content).toHaveAttribute('data-map-bg', '#101c3c');
  expect(await mapper()).toMatchObject({ tileset: 'default', background: '#101c3c', backgroundBefore: '' });
  expect(errors).toEqual([]);
});

test("the picker from the keys, and the same picker in the map pane's gear popup (ADR 0118)", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } }, mapper: { tileset: 'default', background: '#101c3c' } }));
  const mapper = () => page.evaluate(() => window.__wc!.settings.get().mapper);
  const m = await openMapperSettings(page);
  await m.chosen('default');
  // One tab stop, the chosen card; the arrows move and choose.
  await m.tileset.focus();
  await page.keyboard.press('ArrowRight');
  await m.chosen('gefe-rik');
  await expect(m.tileset).toBeFocused();
  expect(await mapper()).toMatchObject({ tileset: 'gefe-rik', background: '#ffffff', backgroundBefore: '#101c3c' });
  await page.keyboard.press('ArrowLeft');
  await m.chosen('default');
  expect(await mapper()).toMatchObject({ tileset: 'default', background: '#101c3c' });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Home');
  await m.chosen('default');
  await expect(m.credit).toHaveText("MMapper's default tiles");
  await page.keyboard.press('End');
  await m.chosen('grays-map');
  await expect(m.background).toContainText('White');
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop')).toHaveCount(0);

  // The gear popup: the same picker, three in a row.
  const pane = page.locator('.wc-pane-map');
  const b = (await pane.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.locator('.wc-pane-map > .wc-pane-btn-gear').click();
  const gear = page.locator('.wc-sp-gear-map');
  await expect(gear).toBeVisible();
  const cards = gear.locator('.wc-sp-tileset .wc-ck-card');
  await expect(cards).toHaveCount(3);
  await expect(gear.locator('.wc-ck-card[aria-checked="true"]')).toHaveAttribute('data-value', 'grays-map');
  const tops = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops.filter((t) => t === tops[0]).length).toBe(3);
  // Every name whole, in the narrower popup too.
  expect(await cards.locator('.wc-ck-card-l').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([]);
  await gear.locator('.wc-ck-card[data-value="default"]').click();
  expect(await mapper()).toMatchObject({ tileset: 'default', background: '#101c3c', backgroundBefore: '' });
  expect(errors).toEqual([]);
});
