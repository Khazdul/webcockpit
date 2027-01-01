// Stage 109 session 5b (ADR 0219): the way to a room on the map, and its
// card. Against the login mock, which keeps every byte the page sends:
// nothing of the way does, and nothing walks for the player.
//
// WC_WAY_SHOTS=<folder>: the pictures for the owner are written there too.
import { type Page, chromium, expect, test } from '@playwright/test';
import { formatGmcpRecord, formatInbound } from '../../src/capture/format';
import { type Way, wayTo } from '../../src/map/find';
import { LOOKS, VIEW, apart, box, canvas, card, content, field, glass, inked, inn, kept, line, login, map, me, nearest, over, place, pressRoom, rows } from './map-play';
import type { LoginMock } from './mume-login-mock';

const SHOTS = process.env.WC_WAY_SHOTS;
const T0 = Date.UTC(2026, 11, 26, 12) * 1000;
const GOLD = [0xfa, 0xbd, 0x4f] as const;
const DIRS = ['north', 'south', 'east', 'west', 'up', 'down'];

const way = (page: Page) => page.locator('.wc-mw');
const main = (page: Page) => page.locator('.wc-mw-main');
const count = (page: Page) => page.locator('.wc-mw-count');
const home = (page: Page) => page.locator('.wc-map-home');
const steps = (n: number): string => (n === 1 ? '1 step' : `${n} steps`);

/** A room some way off whose way is through rooms that MUME's ids are known for, and only one of its name. */
function find(from: number, to: number, off: number, walked = true): Way {
  const names = new Map<string, number>();
  for (const n of map.names) names.set(n, (names.get(n) ?? 0) + 1);
  for (let r = 0; r < map.roomCount; r++) {
    if (names.get(map.names[r]!) !== 1 || !/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(map.names[r]!) || Math.hypot(map.x[r]! - map.x[inn]!, map.y[r]! - map.y[inn]!) > off) continue;
    const w = wayTo(map, inn, r);
    if (w && w.steps.length > from && w.steps.length < to && !w.deadly && (!walked || w.rooms.every((q) => map.serverId[q]))) return w;
  }
  throw new Error('no such room');
}
const goal = find(14, 40, 60);

/** The way to it, by the search: its name, then Enter twice. */
async function lead(page: Page, name = goal.name): Promise<void> {
  await over(page);
  await page.keyboard.press('Control+f');
  await expect(field(page)).toBeFocused();
  await field(page).fill(name);
  await expect(rows(page).first().locator('.wc-ms-name')).toHaveText(name);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(card(page)).toBeHidden();
  await expect(way(page)).toBeVisible();
}
/** The whole of the way has been shown and the map rests: longer unchanged than the look at it lasts, however slow the machine is. */
async function rested(page: Page): Promise<void> {
  const picture = () => canvas(page).evaluate((c: HTMLCanvasElement) => c.toDataURL());
  for (let was = '', same = 0; same < 4; ) {
    await page.waitForTimeout(800);
    const now = await picture();
    same = now === was ? same + 1 : 0;
    was = now;
  }
}
async function walk(page: Page, m: LoginMock, w: Way, i: number): Promise<void> {
  me(m, w.rooms[i]!, DIRS[w.steps[i - 1]!.dir]);
  await expect(content(page)).toHaveAttribute('data-map-room', String(w.rooms[i]));
}

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('Enter twice: the line and its card; it shortens, is worked out anew off it, and ends on arrival; the game hears nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const m = await login(page);
  await place(page, 'float');
  await line(page).focus();
  const raw = m.raw.length;
  const before = await inked(page, GOLD);
  await lead(page);
  // The game has the keys again, and what is typed is the line's.
  await expect(line(page)).toBeFocused();
  await page.keyboard.type('say hi');
  await expect(line(page)).toHaveValue('say hi');
  await expect(count(page)).toHaveText(steps(goal.steps.length));
  await expect(page.locator('.wc-mw-name')).toHaveText(goal.name);
  // From here to the end of the way the card is there in every frame.
  await page.evaluate(() => {
    const w = window as unknown as { gone: number };
    w.gone = 0;
    const look = () => {
      const c = document.querySelector<HTMLElement>('.wc-mw')!;
      if (c.querySelector('.wc-mw-main')!.textContent === 'You are there') return;
      if (!c.offsetWidth) w.gone++;
      requestAnimationFrame(look);
    };
    look();
  });
  await expect.poll(() => inked(page, GOLD), { timeout: 10_000 }).toBeGreaterThan(before + 40);
  // Its whole length is shown for a moment, and then the map is back at the character.
  await expect(home(page)).not.toHaveAttribute('data-on', '', { timeout: 8000 });

  await walk(page, m, goal, 1);
  await expect(count(page)).toHaveText(steps(goal.steps.length - 1));
  await walk(page, m, goal, 2);
  await expect(count(page)).toHaveText(steps(goal.steps.length - 2));
  // Off it.
  const off = nearest(goal.rooms[2]!, 6, 5);
  const anew = wayTo(map, off, goal.to)!;
  me(m, off);
  await expect(count(page)).toHaveText(steps(anew.steps.length));
  me(m, goal.rooms.at(-2)!);
  await expect(count(page)).toHaveText('1 step');
  me(m, goal.to);
  await expect(main(page)).toHaveText('You are there');
  expect(await page.evaluate(() => (window as unknown as { gone: number }).gone)).toBe(0);
  await expect(way(page)).toBeHidden({ timeout: 8000 });
  expect(m.raw.slice(raw)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect.poll(() => m.raw.length).toBeGreaterThan(raw);
  expect(m.sent.flat().at(-1)).toBe('say hi');
});

test('the pin in a row, the button in the room\'s box; copy; the cross, #map stop; Esc never ends it', async ({ page, browserName, context }) => {
  test.setTimeout(120_000);
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const m = await login(page);
  await place(page, 'float');
  await line(page).focus();
  const raw = m.raw.length;
  await over(page);
  await glass(page).click();
  await page.keyboard.type(goal.name);
  await expect(rows(page).first().locator('.wc-ms-name')).toHaveText(goal.name);
  await rows(page).first().locator('.wc-ms-way').click();
  await expect(card(page)).toBeHidden();
  await expect(way(page)).toBeVisible();
  await expect(line(page)).toBeFocused();
  await page.waitForTimeout(4000);

  await page.evaluate(() => {
    const w = window as unknown as { said: string[] };
    w.said = [];
    const real = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (t: string) => (w.said.push(t), real(t).catch(() => undefined));
  });
  await page.locator('.wc-mw-copy').click();
  await expect(page.locator('.wc-mw-copy')).toHaveAttribute('data-done', '');
  expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([goal.dirs]);
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(goal.dirs);
  await expect(line(page)).toBeFocused();

  // Esc: the search opened over it closes, a box closes, and the way stands. With nothing open the line has Esc.
  await glass(page).click();
  await expect(way(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(way(page)).toBeVisible();
  await pressRoom(page);
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
  await expect(way(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(way(page)).toBeVisible();

  await page.locator('.wc-mw-end').click();
  await expect(way(page)).toBeHidden();
  // From the box: the way is shown and the box goes; there again it ends it, and stays.
  await pressRoom(page);
  const name = (await page.locator('.wc-rbox-name').textContent())!;
  await page.locator('.wc-rbox-lead').click();
  await expect(box(page)).toHaveCount(0);
  await expect(way(page)).toBeVisible();
  await expect(page.locator('.wc-mw-name')).toHaveText(name);
  await page.waitForTimeout(4000);
  await line(page).fill('#map stop');
  await page.keyboard.press('Enter');
  await expect(way(page)).toBeHidden();
  await line(page).fill('#map stop');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-output')).toContainText('No way is shown, and nothing is marked on the map.');
  expect(m.raw.slice(raw)).toEqual([]);
});

test('the light runs along it once, then nothing is drawn and nothing written; who wants nothing to move has it at once', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const w = window as unknown as { drawn: number };
    w.drawn = 0;
    const real = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
      if (this.canvas.classList.contains('wc-map-canvas')) w.drawn++;
      return (real as (...a: unknown[]) => void).apply(this, a);
    } as typeof real;
  });
  await login(page);
  await place(page, 'float');
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  const drawn = () => page.evaluate(() => (window as unknown as { drawn: number }).drawn);
  const rests = async (when: string): Promise<void> => {
    await page.mouse.move(5, 5);
    await page.waitForTimeout(5000);
    const n = await drawn();
    const wrote = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const out: string[] = [];
          const mo = new MutationObserver((l) => out.push(...l.map((r) => `${(r.target as Element).className ?? r.target.nodeName}@${r.attributeName ?? r.type}`)));
          mo.observe(document.querySelector('.wc-pane-map')!, { attributes: true, childList: true, characterData: true, subtree: true });
          setTimeout(() => (mo.disconnect(), done(out)), 2500);
        }),
    );
    expect([wrote, (await drawn()) - n], when).toEqual([[], 0]);
    expect(await page.evaluate(() => document.querySelector('.wc-pane-map')!.getAnimations({ subtree: true }).length), when).toBe(0);
  };
  let n = await drawn();
  await lead(page);
  // (How often is the machine's.)
  await expect.poll(async () => (await drawn()) - n, { timeout: 10_000 }).toBeGreaterThan(2);
  await rested(page);
  await expect(way(page)).toBeVisible();
  await rests('after the light');
  await page.locator('.wc-mw-end').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  await over(page);
  await page.keyboard.press('Control+f');
  await field(page).fill(goal.name);
  await expect(rows(page).first().locator('.wc-ms-name')).toHaveText(goal.name);
  await page.waitForTimeout(800);
  n = await drawn();
  await rows(page).first().locator('.wc-ms-way').click();
  await page.waitForTimeout(700);
  // The whole of it, its signs when their pictures come, and no more.
  expect((await drawn()) - n).toBeLessThan(8);
  await expect(page.locator('.wc-map-leap')).toHaveCount(0);
  await rests('without motion');
});

test('the line cut and back; a room the map does not know; another character; the map off and on', async ({ page }) => {
  test.setTimeout(150_000);
  const m = await login(page);
  await place(page, 'float');
  await lead(page);
  await walk(page, m, goal, 1);
  const left = steps(goal.steps.length - 1);
  await expect(count(page)).toHaveText(left);
  m.gmcp('Room.Info', { id: 99_999_999, name: 'Nowhere at all', desc: 'Nothing.', exits: {} });
  await expect(content(page)).toHaveAttribute('data-map-located', '0');
  await expect(count(page)).toHaveText(left);
  me(m, goal.rooms[2]!);
  await expect(count(page)).toHaveText(steps(goal.steps.length - 2));
  // The map off: the card goes with it, and is there again; one's next room is where the way goes on.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: false } } }));
  await expect(way(page)).toBeHidden();
  me(m, goal.rooms[3]!);
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } } }));
  await expect(way(page)).toBeVisible();
  me(m, goal.rooms[4]!);
  await expect(count(page)).toHaveText(steps(goal.steps.length - 4));
  // The line cut: it stands, and goes on for the same character.
  m.lose();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^(disconnected|reconnecting|offline)/);
  await expect(way(page)).toBeVisible();
  await expect.poll(async () => {
    if (m.opened() < 2) await line(page).press('Enter');
    return m.opened();
  }, { timeout: 20_000, intervals: [1500] }).toBeGreaterThan(1);
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^(login|playing)/, { timeout: 15_000 });
  m.gmcp('Char.Name', { name: 'Rasta', fullname: 'Rasta the Mock' });
  me(m, goal.rooms[5]!);
  await expect(count(page)).toHaveText(steps(goal.steps.length - 5));
  // Another character: the way was not theirs.
  m.gmcp('Char.Name', { name: 'Somebody', fullname: 'Somebody Else' });
  await expect(way(page)).toBeHidden();
});

test('no way that is known is said, and goes', async ({ page }) => {
  test.setTimeout(90_000);
  const names = new Map<string, number>();
  for (const n of map.names) names.set(n, (names.get(n) ?? 0) + 1);
  const lone = [...map.names.keys()].find((r) => /^[A-Z][a-z]+( [A-Z]?[a-z]+)+$/.test(map.names[r]!) && names.get(map.names[r]!) === 1 && wayTo(map, inn, r) === null)!;
  expect(lone).toBeGreaterThan(-1);
  await login(page);
  await place(page, 'float');
  await over(page);
  await page.keyboard.press('Control+f');
  await field(page).fill(`name:${map.names[lone]}`);
  await expect(page.locator('.wc-ms-far').first()).toHaveText('No known way');
  await expect(page.locator('.wc-ms-way')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(main(page)).toHaveText('No way that is known');
  await expect(page.locator('.wc-mw-name')).toHaveText(map.names[lone]!);
  await expect(way(page)).toBeHidden({ timeout: 9000 });
});

for (const [look, appearance] of Object.entries(LOOKS)) test(`nothing lies on the card nor it on anything, ${look}: floating, borderless, docked, low and narrow`, async ({ page }) => {
  test.setTimeout(300_000);
  const m = await login(page);
  await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
  m.gmcp('Group.Set', [
    { id: 1, type: 'you', name: 'Rasta', position: 'standing', mapid: map.serverId[inn] },
    ...([['Borin', 60, 8], ['Elanor', -50, 30], ['Halbarad', 12, -60], ['Bofur', -70, -6]] as const).map(([name, dx, dy], i) => ({ id: i + 2, name, type: 'ally', label: 0, position: 'standing', room: map.names[nearest(inn, dx, dy)], mapid: map.serverId[nearest(inn, dx, dy)] })),
  ]);
  const kinds = [['float', {}], ['float', { w: 22, h: 14 }], ['float', { w: 30, h: 7 }], ['bare', {}], ['bare', { w: 22, h: 14 }], ['docked', { h: 6 }], ['docked', { h: 11 }], ['docked', { h: 20 }]] as const;
  for (const [i, [where, size]] of kinds.entries()) {
    const when = `${where} ${JSON.stringify(size)}`;
    await place(page, where, size);
    if (i === 0) {
      await lead(page);
      // (Till the whole of it has been shown, and the map is back at the character.)
      await rested(page);
      await expect(home(page)).not.toHaveAttribute('data-on', '');
    }
    await over(page);
    await page.waitForTimeout(700);
    // In the lowest there is only the line: the card would hide the player's own figure, in the middle.
    const words = (await canvas(page).boundingBox())!.height >= 120;
    await expect(way(page), when).toBeVisible({ visible: words });
    await apart(page, when);
    if (words) {
      // Words, and room for them; the figure is seen.
      expect((await main(page).boundingBox())!.width, when).toBeGreaterThan(24);
      const [m, k] = [(await canvas(page).boundingBox())!, (await way(page).boundingBox())!];
      const [mx, my] = [m.x + m.width / 2, m.y + m.height / 2];
      expect(k.x < mx + 15 && k.x + k.width > mx - 15 && k.y < my + 15 && k.y + k.height > my - 15, `${when}: over the figure`).toBe(false);
    }
    // The map dragged away: the way home comes, over the card where that has its place.
    const c = (await canvas(page).boundingBox())!;
    const [x, y] = await page.evaluate((c) => {
      for (const v of [0.3, 0.45, 0.6, 0.2, 0.75]) for (const u of [0.85, 0.75, 0.65, 0.55]) {
        const [x, y] = [c.x + c.width * u, c.y + c.height * v];
        if (document.elementFromPoint(x, y)?.classList.contains('wc-map-canvas')) return [x, y] as const;
      }
      throw new Error('no bare map');
    }, c);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - c.width * 0.3, y - 4, { steps: 4 });
    await page.mouse.move(x - c.width * 0.5, y - 4, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await apart(page, `${when}, dragged`);
    if (c.height > 130) await expect(home(page), when).toBeVisible();
    // Following one of them: the sign.
    const follow = page.locator('.wc-pane-group .wc-gp-row[data-key="m3"] .wc-gp-go');
    await follow.click();
    await page.waitForTimeout(1200);
    await apart(page, `${when}, following`);
    await follow.click();
    await page.waitForTimeout(700);
    // A room's box: the card is beside it, or away.
    await pressRoom(page).catch(() => undefined);
    await page.waitForTimeout(400);
    await apart(page, `${when}, a box`);
    // (With no room in reach of the press there is none, and Esc is the menu's.)
    if (await box(page).count()) await page.keyboard.press('Escape');
    else expect(c.height, when).toBeLessThan(260);
    await expect(way(page), when).toBeVisible({ visible: words });
    // Marked rooms: their plate stands where the glass was.
    if (i === 1) {
      await glass(page).click();
      await page.keyboard.type('sage');
      await expect(rows(page).first()).toBeVisible();
      await page.keyboard.press('Control+Enter');
      await page.keyboard.press('Escape');
      await expect(kept(page)).toBeVisible();
      await apart(page, `${when}, marked`);
      await page.locator('.wc-ms-kept-x').click();
    }
  }
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('?tablet=desktop: a tap on the pin, copy and end are 44 px', async ({ page }) => {
    test.setTimeout(90_000);
    const m = await login(page, { url: '/?tablet=desktop', touch: true });
    await place(page, 'float');
    const raw = m.raw.length;
    await glass(page).tap();
    await field(page).fill(goal.name);
    await rows(page).first().locator('.wc-ms-way').tap();
    await expect(way(page)).toBeVisible();
    if (await page.evaluate(() => document.documentElement.classList.contains('wc-touch'))) {
      for (const of of ['.wc-mw-copy', '.wc-mw-end']) {
        const b = (await page.locator(of).boundingBox())!;
        expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      }
    }
    await apart(page, 'touch');
    await page.locator('.wc-mw-end').tap();
    await expect(way(page)).toBeHidden();
    expect(m.raw.slice(raw)).toEqual([]);
  });
});

test('a saved run has no way: its room\'s box says nothing of one', async ({ page }) => {
  await page.setViewportSize(VIEW);
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item').first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } } }));
  const text = Array.from({ length: 60 }, (_, i) =>
    [
      ...(i ? [] : [formatGmcpRecord(T0, 'Char.Name', JSON.stringify({ name: 'Seeker', fullname: 'Seeker the Mock' }))]),
      formatGmcpRecord(T0 + i * 1_000_000, 'Room.Info', JSON.stringify({ id: map.serverId[inn], name: map.names[inn], desc: map.descs[inn], exits: {} })),
      formatInbound(T0 + i * 1_000_000, map.names[inn]!),
    ].join('\n'),
  ).join('\n') + '\n';
  await page.evaluate((text) => {
    const w = window as unknown as { __wc: { shell: { openPlayerChain(c: unknown[], e: unknown[], i: { character: string }): Promise<{ ok: boolean }> } } };
    const meta = { runId: 'Seeker/1', character: 'Seeker', startedUs: Number(text.slice(0, 16)), endedUs: null, sealed: true, bytes: text.length, lines: 0 };
    return w.__wc.shell.openPlayerChain([{ meta, text }], [], { character: 'Seeker' });
  }, text);
  const player = page.locator('.wc-player');
  await expect(player.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-room', String(inn), { timeout: 30_000 });
  const c = (await player.locator('.wc-map-canvas').boundingBox())!;
  await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await expect(player.locator('.wc-rbox-name')).toBeVisible();
  await expect(page.locator('.wc-mw, .wc-rbox-lead')).toHaveCount(0);
});

// The pictures for the owner, twice as large: only when asked for.
test.describe('pictures', () => {
  test('pictures', async ({ baseURL }) => {
    test.skip(!SHOTS, 'WC_WAY_SHOTS is not set');
    test.setTimeout(240_000);
    // (On the graphics card: in software the look at a long way is over before its second frame.)
    const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=vulkan'] });
    const page = await browser.newPage({ deviceScaleFactor: 2, ...(baseURL ? { baseURL } : {}) });
    const m = await login(page);
    const shot = async (name: string, ...of: string[]): Promise<void> => {
      const all = (await Promise.all(of.map((s) => page.locator(s).first().boundingBox()))).filter((r) => r !== null);
      const [x, y] = [Math.max(0, Math.min(...all.map((r) => r.x)) - 12), Math.max(0, Math.min(...all.map((r) => r.y)) - 12)];
      const [right, foot] = [Math.min(VIEW.width, Math.max(...all.map((r) => r.x + r.width)) + 12), Math.min(VIEW.height, Math.max(...all.map((r) => r.y + r.height)) + 12)];
      await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x, y, width: right - x, height: foot - y } });
    };
    const far = find(280, 340, 400, false);
    for (const [look, appearance] of Object.entries(LOOKS)) {
      me(m, inn);
      await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
      await place(page, 'float', { w: 84, h: 34 });
      await lead(page);
      await page.waitForTimeout(4500);
      await over(page);
      await page.waitForTimeout(400);
      await shot(`${look}-1-way-and-card`, '.wc-pane-map');
      await walk(page, m, goal, 1);
      await walk(page, m, goal, 2);
      await page.waitForTimeout(600);
      await shot(`${look}-2-two-steps-on`, '.wc-pane-map');
      me(m, inn);
      await page.locator('.wc-mw-end').click();
      // A long way, drawn out: the light on its way along it, and the whole of it.
      await page.keyboard.press('Control+f');
      await field(page).fill(`name:${far.name}`);
      await expect(rows(page).first()).toBeVisible();
      await page.waitForTimeout(700);
      await rows(page).first().hover();
      await page.waitForTimeout(400);
      await shot(`${look}-3-the-pin`, '.wc-pane-map');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(900);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
      await shot(`${look}-4-long-way-lit`, '.wc-pane-map');
      await page.waitForTimeout(700);
      await shot(`${look}-5-long-way`, '.wc-pane-map');
      await page.waitForTimeout(3000);
      await page.locator('.wc-mw-end').click();
      // From the box of a room.
      await pressRoom(page);
      await page.waitForTimeout(500);
      await page.locator('.wc-rbox-lead').hover();
      await shot(`${look}-6-box`, '.wc-pane-map', '.wc-rbox:not([data-going])');
      await page.locator('.wc-rbox-lead').click();
      await page.waitForTimeout(4500);
      await shot(`${look}-7-way-from-box`, '.wc-pane-map');
      await page.locator('.wc-mw-end').click();
      await place(page, 'docked', { h: 14 });
      await lead(page);
      await page.waitForTimeout(4500);
      await over(page);
      await page.waitForTimeout(400);
      await shot(`${look}-8-docked`, '.wc-pane-map');
      await place(page, 'float', { w: 22, h: 14 });
      await over(page);
      await page.waitForTimeout(700);
      await shot(`${look}-9-narrow`, '.wc-pane-map');
      me(m, goal.to);
      await expect(main(page)).toHaveText('You are there');
      await place(page, 'float', { w: 84, h: 34 });
      await shot(`${look}-10-there`, '.wc-pane-map');
    }
    await browser.close();
  });
});
