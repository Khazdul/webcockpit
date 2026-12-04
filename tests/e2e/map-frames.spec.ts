// ADR 0190: the map reaches the page as frames the worker posts, drawn on
// the pane's own 2D canvas. The test reads that canvas back with
// `getImageData` (a placeholder of a worker's canvas has no 2D context to
// read): after the load, after the player moved, after a drag and after a
// resize of the pane.
//
// The worker is driven with the development-only `debugScene` message, as
// in map-render.spec.ts.
import { expect, type Page, test } from '@playwright/test';

/** Room index of "Orc Sleeping Warrens" (451, -84, 0) in the bundled arda.mm2. */
const RENT_ROOM = 7636;
/** A room next to it (map-render.spec.ts walks the same way). */
const NEXT_ROOM = 7638;
const ZOOM = 51 / 44;

async function openMap(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const Base = window.Worker;
    const list: Worker[] = [];
    (window as unknown as { __mapWorkers: Worker[] }).__mapWorkers = list;
    window.Worker = class extends Base {
      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        if (opts?.name === 'map') list.push(this);
      }
    };
  });
  await page.setViewportSize({ width: 1600, height: 1250 });
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } }, mapper: { tokens: false } }));
  const content = page.locator('.wc-pane-map .wc-pane-content');
  await expect(content).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  // The first frame with every tile and the font.
  await expect(content).toHaveAttribute('data-map-drawn-ms', /\d/, { timeout: 30_000 });
}

async function scene(page: Page, player: number): Promise<void> {
  await page.evaluate(
    ([room, centre, zoom]) => {
      const w = (window as unknown as { __mapWorkers: Worker[] }).__mapWorkers[0]!;
      w.postMessage({
        t: 'debugScene',
        scene: { room, located: true, color: 0xffff00, path: [], members: [] },
        center: { room: centre },
        zoom,
      });
    },
    [player, RENT_ROOM, ZOOM] as const,
  );
}

interface Read {
  /** The canvas's own size (device px) and its box (CSS px). */
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  /** Distinct colours on a 7 px grid. */
  colours: number;
  /** Yellow pixels in the middle room's square (the player's marker when the player is there). */
  yellow: number;
  /** With `shift`: the share of grid points that equal the kept picture's, moved by `shift` device px. */
  same: number;
}

/** Reads the pane's canvas through its own 2D context; `keep` keeps the picture for a later `shift`. */
function read(page: Page, o: { keep?: boolean; shift?: [number, number] } = {}): Promise<Read> {
  return page.evaluate((o) => {
    const c = document.querySelector<HTMLCanvasElement>('.wc-pane-map canvas.wc-map-canvas')!;
    const g = c.getContext('2d')!;
    const { width: w, height: h } = c;
    const px = g.getImageData(0, 0, w, h).data;
    const rgb = (d: Uint8ClampedArray, x: number, y: number): number => {
      const i = (y * w + x) * 4;
      return (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
    };
    const colours = new Set<number>();
    for (let y = 0; y < h; y += 7) for (let x = 0; x < w; x += 7) colours.add(rgb(px, x, y));
    const cx = Math.round(w / 2), cy = Math.round(h / 2);
    let yellow = 0;
    for (let y = cy - 26; y <= cy + 26; y++) {
      for (let x = cx - 26; x <= cx + 26; x++) {
        const v = rgb(px, x, y);
        if (v >> 16 > 200 && ((v >> 8) & 255) > 200 && (v & 255) < 80) yellow++;
      }
    }
    const win = window as unknown as { __mapKept?: { w: number; h: number; px: Uint8ClampedArray } };
    let same = 0;
    const kept = win.__mapKept;
    if (o.shift && kept && kept.w === w && kept.h === h) {
      const [sx, sy] = o.shift;
      let n = 0, eq = 0;
      for (let y = 100; y < h - 100; y += 5) {
        for (let x = 100; x < w - 100; x += 5) {
          n++;
          if (rgb(kept.px, x, y) === rgb(px, x + sx, y + sy)) eq++;
        }
      }
      same = n ? eq / n : 0;
    }
    if (o.keep) win.__mapKept = { w, h, px };
    const r = c.getBoundingClientRect();
    return { width: w, height: h, cssWidth: r.width, cssHeight: r.height, dpr: devicePixelRatio, colours: colours.size, yellow, same };
  }, o);
}

test('map frames: the page canvas has the map after load, a move, a drag and a resize', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openMap(page);

  // After the load: tiles of many colours, at the pane's size in device px.
  await expect.poll(async () => (await read(page)).colours, { timeout: 15_000 }).toBeGreaterThan(50);
  const first = await read(page);
  expect(Math.abs(first.width - first.cssWidth * first.dpr)).toBeLessThanOrEqual(1);
  expect(Math.abs(first.height - first.cssHeight * first.dpr)).toBeLessThanOrEqual(1);

  // The player in the middle room: its yellow marker is there.
  await scene(page, RENT_ROOM);
  await expect.poll(async () => (await read(page)).yellow, { timeout: 15_000 }).toBeGreaterThan(40);
  const here = await read(page);

  // A move to the next room (the view stays): the marker left the middle room.
  await scene(page, NEXT_ROOM);
  await expect.poll(async () => (await read(page)).yellow, { timeout: 15_000 }).toBeLessThan(here.yellow / 2);
  const moved = await read(page, { keep: true });
  expect(moved.colours).toBeGreaterThan(50);

  // A drag moves the picture by as much (a still picture would not match itself shifted).
  expect((await read(page, { shift: [-60, -20] })).same).toBeLessThan(0.9);
  const canvas = page.locator('.wc-pane-map canvas.wc-map-canvas');
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2 + 100;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 30, y - 10, { steps: 3 });
  await page.mouse.move(x - 60, y - 20, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => (await read(page, { shift: [-60 * moved.dpr, -20 * moved.dpr] })).same, { timeout: 15_000 }).toBeGreaterThan(0.99);

  // A smaller pane: the canvas takes the new frame's size, and it is drawn.
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect
    .poll(async () => {
      const m = await read(page);
      return m.width !== first.width && Math.abs(m.width - m.cssWidth * m.dpr) <= 1 && Math.abs(m.height - m.cssHeight * m.dpr) <= 1 && m.colours > 50;
    }, { timeout: 15_000 })
    .toBe(true);

  expect(errors).toEqual([]);
});
