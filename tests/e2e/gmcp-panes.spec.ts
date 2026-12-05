// Stage 4 P1: the Character and Group panes, the Group options and the
// input-line clock, driven by the offline GMCP demo
// (tests/fixtures/gmcp-demo.log) and, for the live disconnect, a mocked
// MUME WebSocket.
import { type Page, expect, test } from '@playwright/test';

const DEMO = '/?fixture=gmcp-demo.log&speed=0';

const rows = (page: Page) => page.locator('.wc-rows .wc-row');
const content = (page: Page, id: string) => page.locator(`.wc-pane[data-pane="${id}"] .wc-pane-content`);

async function demoDone(page: Page): Promise<void> {
  await page.goto(DEMO);
  await expect(rows(page).filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
}

// The Group pane draws DOM rows (ADR 0122); each member row carries its title.
const grows = (page: Page) => content(page, 'group').locator('.wc-gp-row[data-name]');
const groupNames = async (page: Page): Promise<string[]> =>
  grows(page).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.name ?? ''));

test('the demo fills Character and Group, and they stay after the replay', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await demoDone(page);
  await expect(page.locator('.wc-pane[data-pane="character"]')).toHaveAttribute('data-active', '');
  // The card: name, level (26 from XP), the toggles, mood, alertness, position and wimpy.
  const ch = content(page, 'character');
  await expect(ch.locator('.wc-cc-name')).toHaveText('Rasta');
  await expect(ch.locator('.wc-cc-level')).toHaveText('26');
  await expect(ch.locator('.wc-cc-ring-tp')).toHaveCount(1);
  await expect(ch.locator('.wc-cc-ib')).toHaveCount(5);
  for (const t of ['sneak', 'ride', 'climb', 'swim']) await expect(ch.locator(`[data-click="${t}"]`)).toHaveAttribute('aria-label', new RegExp(`^${t}: (on|off)$`, 'i'));
  await expect(ch.locator('.wc-cc-f[data-key="mood"]')).toHaveAttribute('aria-label', 'Mood: aggressive');
  await expect(ch.locator('.wc-cc-f[data-key="alertness"]')).toHaveAttribute('aria-label', 'Alertness: careful');
  await expect(ch.locator('[data-click="position"]')).toHaveAttribute('aria-label', 'Standing');
  await expect(ch.locator('.wc-cc-vital[data-kind="hp"]')).toHaveAttribute('data-tip', 'Wimpy 50');
  await expect(ch.locator('.wc-cc-wimpy')).toBeVisible();
  // Room-scoped group by id: Dori 3, the merc 4, the dog 6 (labeled late),
  // Gibur back as 7; the unlabeled pony only in npcMode all.
  await expect.poll(() => groupNames(page)).toEqual(['Dori', 'a citizen mercenary (MERC)', 'a large dog (DOG)', 'Gibur']);
  expect(errors).toEqual([]);
});

test('the game output keeps MUME’s blank lines', async ({ page }) => {
  await demoDone(page);
  const texts = await rows(page).allTextContents();
  const blanks = texts.filter((t) => t.trim() === '').length;
  expect(blanks).toBeGreaterThan(20);
  const i = texts.findIndex((t) => t.includes("Gibur tells you 'hurry, bring the merc'"));
  expect(texts[i - 1]!.trim()).toBe('');
  expect(texts[i + 1]!.trim()).toBe('');
  expect(texts[i + 2]).toBe('*=>');
});

test('the clock is night through the dawn hour, counting down to the day, and the room clock', async ({ page }) => {
  await demoDone(page);
  const clock = page.locator('.wc-mb-clock');
  // 7:03 am in Astron: the dawn hour (7) is still dark; the sunlight comes at
  // 8:00, the hour after (ADR 0093, addendum 2026-11-16).
  // In the menu bar (stage 31a) the clock is a sun in a time-left ring; the countdown is its tooltip.
  await expect(clock).toHaveAttribute('data-sync', 'minute');
  await expect(clock).toHaveAttribute('data-period', 'night');
  const arc = page.locator('.wc-mb-ring-arc');
  const first = await arc.getAttribute('d');
  await clock.hover();
  await expect(page.locator('.wc-mb-tip')).toHaveText(/^Day in 0:5\d$/);
  // The ring moves in coarse steps (ADR 0191): 120 to a period, one every 6 s of a 12-hour night.
  await expect.poll(() => arc.getAttribute('d'), { timeout: 15_000 }).not.toBe(first);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('wc.clock') ?? 'null'));
  expect(saved).toMatchObject({ precision: 'minute', reason: 'room_clock' });
});

test('the Group gear applies live (ADR 0107)', async ({ page }) => {
  await demoDone(page);
  // The pane's buttons show on hover (ADR 0095).
  await page.locator('.wc-pane-group').hover();
  await page.locator('.wc-pane-group > .wc-pane-btn-gear').click();
  const pop = page.locator('.wc-sp-gear-group');
  const players = pop.locator('.wc-ck-tg[aria-label="Show players"]');
  await expect(players).toHaveAttribute('aria-checked', 'true');
  await players.click();
  await expect(players).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => groupNames(page)).toEqual(['a citizen mercenary (MERC)', 'a large dog (DOG)']);
  const npc = (v: string) => pop.locator(`[aria-label="NPC visibility"] [data-value="${v}"]`);
  await npc('all').click();
  await expect.poll(() => groupNames(page)).toEqual(['a citizen mercenary (MERC)', 'a large dog (DOG)', 'a sturdy pony']);
  await npc('off').click();
  await expect.poll(() => groupNames(page)).toEqual([]);
  const s = await page.evaluate(() => window.__wc!.settings.get().group);
  expect(s).toMatchObject({ showPlayers: false, npcMode: 'off' });
  await page.evaluate(() => window.__wc!.settings.reset());
});

test('a live disconnect blanks Character and Group', async ({ page }) => {
  const IAC = 255;
  const SB = 250;
  const SE = 240;
  const WILL = 251;
  const GMCP = 201;
  const bytes = (...parts: (number[] | string)[]): Buffer =>
    Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'utf8') : Buffer.from(p))));
  const gmcp = (payload: string) => bytes([IAC, SB, GMCP], payload, [IAC, SE]);
  let server: { send(b: Buffer): void; close(): Promise<void> } | null = null;
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    ws.send(bytes([IAC, WILL, GMCP], '\r\nBy what name do you wish to be known? '));
  });
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  server!.send(gmcp('Char.Name {"name":"Rasta","fullname":"Rasta Fari"}'));
  server!.send(gmcp('Char.Vitals {"mood":"brave","xp":5770000}'));
  server!.send(gmcp('Group.Set [{"id":2,"type":"ally","name":"Gibur","hp":10,"maxhp":100}]'));
  await expect(content(page, 'character').locator('.wc-cc-name')).toHaveText('Rasta');
  await expect.poll(() => groupNames(page)).toEqual(['Gibur']);
  await server!.close();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
  await expect(content(page, 'character').locator('.wc-cc')).toHaveCount(0);
  await expect(content(page, 'character')).toHaveText('');
  await expect(content(page, 'group').locator('.wc-gp-row')).toHaveCount(0);
});
