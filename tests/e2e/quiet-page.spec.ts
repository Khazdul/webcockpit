// Stage 98 (ADR 0197) and stage 99 (ADR 0198): the quiet page. The timers'
// pulse and the group fills' slide are paused and stepped by a 20 Hz timer
// in every browser: where frames come with the screen (default Firefox,
// Chromium) and where Firefox paints as soon as it can (layout.frame_rate
// 0). The quiet page runs no test of the page's frames.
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
  // At rest: the map loaded too. The names' tooltips change with it (whom the map can follow), which builds the
  // rows anew: a fill then on its way would go with its row, without its end event.
  await expect(page.locator('.wc-map-loading')).toBeHidden({ timeout: 20_000 });
  await expect(page.locator('.wc-pane[data-pane="group"] .wc-gp-go')).toHaveCount(1);
  expect(await page.evaluate(() => typeof window.__wcQuiet?.steps())).toBe('number');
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
      /** The steps' clock at the read (performance.now). */
      pn: performance.now(),
      steps: window.__wcQuiet?.steps() ?? null,
      pulse: pulse.map((a) => ({ state: a.playState, t: Number(a.currentTime), pending: a.pending })),
      fills: fills.map((a) => ({ state: a.playState, t: Number(a.currentTime) })),
    };
  });

const hurt = (page: Page, hp: number) => emit(page, 'Group.Update', { id: 2, hp, mana: Math.round(hp / 2) });

async function quiet(page: Page): Promise<void> {
  const errors = await ready(page);
  await pulseOn(page);
  await expect.poll(async () => (await probe(page)).pulse.length).toBeGreaterThan(0);
  // stepped: paused (and started: Chromium keeps a new compositor animation play-pending, its time
  // at 0, until the compositor has taken it; on a loaded machine that took over a second, the start
  // then back-dated, the phase right: an artefact of the run, not a stuck pulse)
  await expect.poll(async () => (await probe(page)).pulse.every((p) => p.state === 'paused' && !p.pending), { timeout: 10_000 }).toBe(true);
  // the pulse keeps the steps' clock's pace (by 50 ms steps); the clock is read in the page, with
  // the pulse: a loaded machine's slow round trips do not count
  const a = await probe(page);
  await page.waitForTimeout(1000);
  const b = await probe(page);
  const dw = b.pn - a.pn;
  expect(dw, JSON.stringify({ a, b })).toBeGreaterThan(500);
  // about 20 steps a second on the grid
  expect((b.steps! - a.steps!) / (dw / 1000)).toBeGreaterThan(15);
  expect((b.steps! - a.steps!) / (dw / 1000)).toBeLessThan(23);
  for (let i = 0; i < a.pulse.length; i++) {
    const r = (b.pulse[i]!.t - a.pulse[i]!.t) / dw;
    expect(r, JSON.stringify({ a, b, dw })).toBeGreaterThan(0.8);
    expect(r).toBeLessThan(1.15);
    expect(b.pulse[i]!.state).toBe('paused');
  }
  // the steps: the pulse's time moves with a step and never between two (read in the page, both in one task:
  // a late step makes the next one short, so the time between two moves says nothing on a loaded machine)
  const moves = await page.evaluate(async () => {
    const pulse = document.getAnimations().find((a) => ((a as CSSAnimation).animationName ?? '').startsWith('wc-tm-pulse'))!;
    const read = () => ({ step: window.__wcQuiet!.steps(), t: Number(pulse.currentTime) });
    const seen = { reads: 0, with: 0, between: 0 };
    let was = read();
    for (const end = performance.now() + 400; performance.now() < end; ) {
      await new Promise((r) => setTimeout(r, 4));
      const is = read();
      seen.reads++;
      if (is.t !== was.t) is.step === was.step ? seen.between++ : seen.with++;
      was = is;
    }
    return seen;
  });
  expect(moves.between, JSON.stringify(moves)).toBe(0);
  expect(moves.with, JSON.stringify(moves)).toBeGreaterThan(2);
  expect(moves.reads, JSON.stringify(moves)).toBeGreaterThan(moves.with);
  // a group-mate hurt: the fills slide (0.4 s), paused by the steps, and land. Each slide's state
  // is recorded in the page 30 ms after its start (the extra pass takes it at once): polls from
  // here could fall before the pane's frame and after the landing on a loaded machine (r13 F2)
  await page.evaluate(() => {
    const w = window as unknown as { __fillEnds: number; __fillStates: string[] };
    w.__fillEnds = 0;
    w.__fillStates = [];
    document.addEventListener('transitionend', (e) => { if ((e.target as Element).classList.contains('wc-gp-fill')) w.__fillEnds++; }, true);
    document.addEventListener('transitionrun', (e) => {
      const el = e.target as Element;
      if (!el.classList.contains('wc-gp-fill') || (e as TransitionEvent).propertyName !== 'transform') return;
      setTimeout(() => {
        for (const t of el.getAnimations()) if ((t as CSSTransition).transitionProperty === 'transform') w.__fillStates.push(t.playState);
      }, 30);
    }, true);
  });
  const slid = () =>
    page.evaluate(() => {
      const w = window as unknown as { __fillEnds: number; __fillStates: string[] };
      return { __fillEnds: w.__fillEnds, __fillStates: [...w.__fillStates] };
    });
  // A page's first slide costs headless Chromium's software GPU one frame of 0.8 to 1.8 s (each time, on an idle
  // machine too; the next slides none): it is over before its start event. So one goes before the one that is read.
  await hurt(page, 90);
  await expect.poll(async () => (await slid()).__fillEnds, { timeout: 15_000 }).toBe(2);
  await page.evaluate(() => Object.assign(window, { __fillEnds: 0, __fillStates: [] }));
  await hurt(page, 60);
  await expect.poll(async () => (await slid()).__fillEnds, { timeout: 15_000 }).toBeGreaterThan(0);
  const { __fillStates: states } = await slid();
  expect(states.length, JSON.stringify(states)).toBeGreaterThan(0);
  expect(states.every((x) => x === 'paused'), JSON.stringify(states)).toBe(true);
  // (landed: a slide's start can wait in Chromium for the compositor, as the pulse's above)
  await expect.poll(async () => (await probe(page)).fills.length, { timeout: 10_000 }).toBe(0);
  const fill = page.locator('.wc-pane[data-pane="group"] .wc-gp-fill').first();
  await expect(fill).toHaveCSS('transform', /matrix/);
  expect(errors).toEqual([]);
}

test('where frames come with the screen: the pulse and the group fills stepped by the 20 Hz timer', async ({ page }) => {
  await quiet(page);
});

test('Firefox with layout.frame_rate 0: the pulse and the group fills stepped by the 20 Hz timer', async ({ browserName, browser, baseURL }) => {
  test.skip(browserName !== 'firefox', 'a Firefox setting');
  let own: Browser | null = null;
  try {
    own = await browser.browserType().launch({ firefoxUserPrefs: { 'layout.frame_rate': 0 } });
    const ctx = await own.newContext({ storageState: LEGACY_STATE, viewport: { width: 1400, height: 1100 }, ...(baseURL ? { baseURL } : {}) });
    const page = await ctx.newPage();
    await quiet(page);
    await ctx.close();
  } finally {
    await own?.close();
  }
});

// Stage 101 goal 3 (ADR 0203): the endless loops outside play are taken too. The key-capture dot is the editor's own;
// it is paused by the steps and its time moves about 20 times a second. The account "working" mark is a still dot
// since the owner's word of 2026-12-09 (ADR 0203's addendum): no animation at all, not even a stepped one.
/** The named animation's play state and how many times its time changed in one second. */
const endless = (page: Page, name: string) =>
  page.evaluate(async (n) => {
    const a = document.getAnimations().find((x) => (x as CSSAnimation).animationName === n);
    if (!a) return null;
    const seen = new Set<string>();
    const t0 = performance.now();
    while (performance.now() - t0 < 1000) {
      seen.add(String(a.currentTime));
      await new Promise((r) => setTimeout(r, 4));
    }
    return { state: a.playState, pseudo: (a.effect as KeyframeEffect).pseudoElement, moves: seen.size - 1 };
  }, name);

test('the account mark is a still gold dot; the key-capture dot is stepped at 20 Hz (ADR 0203)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.routeWebSocket('wss://mume.org/ws-play/', () => {});
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel')).toHaveCount(1);
  await page.evaluate(() => {
    const p = document.createElement('p');
    p.className = 'wc-ac-dwork';
    p.innerHTML = '<span class="wc-so-mark is-pulse" aria-hidden="true"></span><span class="wc-so-mark is-dot" aria-hidden="true"></span><span>Syncing…</span>';
    document.querySelector('.wc-start')!.append(p);
  });
  await page.waitForTimeout(500);
  const mark = await page.evaluate(() => {
    const [pulse, dot] = [...document.querySelectorAll('.wc-ac-dwork .wc-so-mark')];
    const look = (el: Element) => {
      const c = getComputedStyle(el, '::before');
      return { bg: c.backgroundColor, opacity: c.opacity, animation: c.animationName, w: c.width };
    };
    return {
      anims: pulse!.getAnimations({ subtree: true }).length,
      named: document.getAnimations().filter((a) => (a as CSSAnimation).animationName === 'wc-so-breathe').length,
      pulse: look(pulse!),
      dot: look(dot!),
    };
  });
  expect(mark.anims).toBe(0);
  expect(mark.named).toBe(0);
  expect(mark.pulse.animation).toBe('none');
  expect(mark.pulse.w).toBe('7px');
  expect(mark.pulse.opacity).toBe('1');
  // syncing gold (--lk-gold #e9c47c), synced green (--lk-ok #a9c98e at 0.85): told apart by colour
  expect(mark.pulse.bg).toBe('rgb(233, 196, 124)');
  expect(mark.dot.bg).toBe('rgb(169, 201, 142)');
  await page.evaluate(() => document.querySelector('.wc-ac-dwork')!.remove());

  await page.locator('.wc-start .wc-sm-item[data-key="profile"]').click();
  await page.locator('.wc-start [data-btn="EDIT"]').click();
  const pe = page.locator('.wc-frame:not([hidden]) .wc-pe');
  await expect(pe).toHaveAttribute('data-view', 'lite');
  await page.keyboard.press('m');
  await expect(pe).toHaveAttribute('data-kind', 'macro');
  await page.keyboard.press('n');
  await expect(page.locator('.wc-pe-keywait')).toBeVisible();
  await expect.poll(async () => (await endless(page, 'wc-pe-pulse'))?.state, { timeout: 10_000 }).toBe('paused');
  const dot = (await endless(page, 'wc-pe-pulse'))!;
  expect(dot.moves).toBeGreaterThanOrEqual(15);
  expect(dot.moves).toBeLessThanOrEqual(22);
  expect(errors).toEqual([]);
});
