// Stage 98 (ADR 0197): the quiet page. Where the browser paints as soon as
// it can (Firefox with layout.frame_rate 0) the timers' pulse and the group
// fills' slide are paused and stepped by a 20 Hz timer; elsewhere they run
// on the browser's own clock, untouched. The page's test (src/core/frame-rate.ts)
// runs once the page is still after the boot (review r10), before the first
// pulse or slide.
import { type Browser, type Page, expect, test } from '@playwright/test';
import { LEGACY_STATE } from './legacy-state';

test.use({ viewport: { width: 1400, height: 1100 } });

const DEMO = '/?fixture=gmcp-demo.log&speed=0';

const emit = (page: Page, pkg: string, data: unknown) =>
  page.evaluate(([p, d]) => window.__wc!.app.bus.emit('gmcp', { pkg: p as string, key: (p as string).toLowerCase(), data: d }), [pkg, data] as const);

/** The demo played, the Timers pane on with the pulse signal and the Group pane floating; the page then left at rest. */
async function ready(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      for (const p of d.layout.docks.right.tracks[0]!.items) if ('id' in p && p.id === 'timers') p.desired = 24;
      d.timers.signal = 'pulse';
      const R = d.layout.docks.right;
      R.tracks = R.tracks.flatMap((t) => {
        const items = t.items.flatMap((i): typeof t.items => {
          if (!('parts' in i)) return [i].filter((p) => p.id !== 'group');
          const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'group') })).filter((q) => q.panes.length > 0);
          return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
        });
        return items.length > 0 ? [{ ...t, items }] : [];
      });
      d.layout.floating = [...d.layout.floating.filter((f) => f.id !== 'group'), { id: 'group', x: 4, y: 2, w: 48, h: 16 }];
      d.panes.group.on = true;
    }),
  );
  await emit(page, 'Room.Info', { id: 100 });
  await emit(page, 'Group.Set', [{ id: 2, type: 'ally', name: 'Gibur', hp: 132, maxhp: 160, mana: 40, maxmana: 100, mp: 72, maxmp: 110, position: 'standing', mapid: 100 }]);
  await expect(page.locator('.wc-pane[data-pane="group"] .wc-gp-row[data-name]')).toHaveCount(1);
  // the page's test ran on the still page after the boot
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.wcQuietClock ?? null), { timeout: 15_000 }).not.toBeNull();
  return errors;
}

/** A spell ending soon: its fill, ring and icon pulse. */
const pulseOn = (page: Page) =>
  page.evaluate(() => {
    const now = Date.now();
    window.__wc!.app.game.timers.debugAdd({ id: 's1', name: 'bless', group: 'spell', startedAt: now - 300_000, expiresAt: now + 15_000, expected: 360_000, tracked: true } as never);
  });

/** The pulse's animations and the group fills' transitions: state and time. */
const probe = (page: Page) =>
  page.evaluate(() => {
    const an = document.getAnimations();
    const pulse = an.filter((a) => ((a as CSSAnimation).animationName ?? '').startsWith('wc-tm-pulse'));
    const fills = an.filter((a) => (a as CSSTransition).transitionProperty === 'transform' && ((a.effect as KeyframeEffect).target as Element).classList.contains('wc-gp-fill'));
    return {
      attr: document.documentElement.dataset.wcQuietClock ?? null,
      /** The page's clocks at the read: the frames' (what a running animation follows) and the steps' (performance.now). */
      tl: Number(document.timeline.currentTime),
      pn: performance.now(),
    steps: window.__wcQuiet?.steps() ?? null,
    tests: window.__wcQuiet?.tests() ?? null,
      pulse: pulse.map((a) => ({ state: a.playState, t: Number(a.currentTime), pending: a.pending })),
      fills: fills.map((a) => ({ state: a.playState, t: Number(a.currentTime) })),
    };
  });

const hurt = (page: Page, hp: number) => emit(page, 'Group.Update', { id: 2, hp, mana: Math.round(hp / 2) });

async function quiet(page: Page, mode: 'asap' | 'vsync'): Promise<void> {
  const errors = await ready(page);
  const tests0 = (await probe(page)).tests;
  expect(tests0).toBeGreaterThan(0);
  // the boot's answer: a sure one ('Ss': steady frames on a still page) is kept; an unsure one
  // (a loaded machine: 'W', the 500 ms wait) is rightly looked at again after VSYNC_FRESH_MS
  const sure = (await page.evaluate(() => document.documentElement.dataset.wcAsapGaps ?? '')).startsWith('Ss');
  await pulseOn(page);
  await expect.poll(async () => (await probe(page)).pulse.length).toBeGreaterThan(0);
  await expect.poll(async () => (await probe(page)).attr).toBe(mode === 'asap' ? 'timer' : 'frames');
  const want = mode === 'asap' ? 'paused' : 'running';
  // (and started: Chromium keeps a new compositor animation play-pending, its time at 0, until
  // the compositor has taken it; on a loaded machine that took over a second, the start then
  // back-dated, the phase right: an artefact of the run, not a stuck pulse)
  await expect.poll(async () => (await probe(page)).pulse.every((p) => p.state === want && !p.pending), { timeout: 10_000 }).toBe(true);
  // the pulse keeps the page clock's pace either way (stepped: by 50 ms steps). The clock is read in
  // the page, with the pulse: a loaded machine's slow round trips do not count (on frames, the
  // frames' clock: one that has not moved says nothing about the pulse)
  const a = await probe(page);
  await page.waitForTimeout(1000);
  let b = await probe(page);
  // (headless Chromium on a loaded machine can give no frame for a second: the frames' clock then
  // stands, and with it every animation; the reads go on until it has moved)
  for (let i = 0; mode === 'vsync' && b.tl - a.tl < 900 && i < 50; i++) {
    await page.waitForTimeout(200);
    b = await probe(page);
  }
  const dw = mode === 'asap' ? b.pn - a.pn : b.tl - a.tl;
  expect(dw, JSON.stringify({ a, b })).toBeGreaterThan(500);
  // stepped: about 20 steps a second on the grid; on frames: none
  if (mode === 'asap') {
    expect((b.steps! - a.steps!) / (dw / 1000)).toBeGreaterThan(15);
    expect((b.steps! - a.steps!) / (dw / 1000)).toBeLessThan(23);
  } else expect(b.steps).toBe(0);
  // no test at the pulse's start: the still page's after the boot answered (an unsure answer's
  // own look again, due 5 s after it, may fall here)
  if (sure || mode === 'asap') expect(b.tests).toBe(tests0);
  else expect(b.tests).toBeLessThanOrEqual(tests0! + 1);
  for (let i = 0; i < a.pulse.length; i++) {
    const r = (b.pulse[i]!.t - a.pulse[i]!.t) / dw;
    expect(r, JSON.stringify({ a, b, dw })).toBeGreaterThan(0.8);
    expect(r).toBeLessThan(1.15);
    expect(b.pulse[i]!.state).toBe(want);
  }
  // a group-mate hurt: the fills slide (0.4 s), paused by the steps in 'asap', and land
  await page.evaluate(() => {
    const w = window as unknown as { __fillEnds: number };
    w.__fillEnds = 0;
    document.addEventListener('transitionend', (e) => { if ((e.target as Element).classList.contains('wc-gp-fill')) w.__fillEnds++; });
  });
  await hurt(page, 60);
  // (a new slide is taken by the extra pass a moment after its start: polled; on frames a loaded
  // machine's slow polls can miss the 0.4 s slide: landed by itself, it ran on its own clock; and the
  // pane renders in an animation frame, so with no frames the slide has not begun yet)
  const ends = () => page.evaluate(() => (window as unknown as { __fillEnds: number }).__fillEnds);
  await expect.poll(async () => { const f = (await probe(page)).fills; return f.length > 0 ? f.every((x) => x.state === want) : mode === 'vsync' && (await ends()) > 0; }, { timeout: 15_000 }).toBe(true);
  // (landed: a slide's start can wait in Chromium for the compositor, as the pulse's above)
  await expect.poll(async () => (await probe(page)).fills.length, { timeout: 10_000 }).toBe(0);
  const fill = page.locator('.wc-pane[data-pane="group"] .wc-gp-fill').first();
  await expect(fill).toHaveCSS('transform', /matrix/);
  expect(errors).toEqual([]);
}

test('the pulse and the group fills on the browser\'s own clock where frames come with the screen', async ({ page }) => {
  await quiet(page, 'vsync');
});

test('Firefox with layout.frame_rate 0: the pulse and the group fills stepped by the 20 Hz timer', async ({ browserName, browser, baseURL }) => {
  test.skip(browserName !== 'firefox', 'a Firefox setting');
  let own: Browser | null = null;
  try {
    own = await browser.browserType().launch({ firefoxUserPrefs: { 'layout.frame_rate': 0 } });
    const ctx = await own.newContext({ storageState: LEGACY_STATE, viewport: { width: 1400, height: 1100 }, ...(baseURL ? { baseURL } : {}) });
    const page = await ctx.newPage();
    await quiet(page, 'asap');
    // the steps: the pulse's time moves in 50 ms steps (between two reads within a step it stands)
    const seen = new Set<number>();
    for (let i = 0; i < 20; i++) {
      seen.add(Math.round((await probe(page)).pulse[0]!.t));
      await page.waitForTimeout(7);
    }
    const ts = [...seen].sort((x, y) => x - y);
    const gaps = ts.slice(1).map((t, i) => t - ts[i]!);
    expect(gaps.every((g) => g >= 25), JSON.stringify(ts)).toBe(true);
    await ctx.close();
  } finally {
    await own?.close();
  }
});
