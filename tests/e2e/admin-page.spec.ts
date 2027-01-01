// The admin page in real browsers (stage 105, ADR 0209): its three files
// with their CSP and a faked API (admin-fake.ts). On the desktop and at a
// phone's width: every place without sideways scroll, the info box by
// mouse, finger and keys, a feature turned off, a log hidden and shown
// again, the old addresses, both colours, sizes to press and contrast.
import { type Browser, type Page, expect, test } from '@playwright/test';
import { type Kind, fakeAdmin, openAdmin } from './admin-fake';

const PLACES = ['overview', 'reports/run/aB3dE5fG7hJ9', 'hidden/run/hW1xY3zA5bC7', 'images', 'accounts/moria-runner', 'numbers/views', 'numbers/online', 'features', 'limits', 'log/139'];
const DESK = { width: 1280, height: 720 };
const PHONE = { width: 360, height: 740 };

/** A page of the admin's, with a faked API; anything the CSP or the script says wrong fails the test. */
async function admin(browser: Browser, size = DESK, kind: Kind = 'rich', colorScheme: 'light' | 'dark' = 'light') {
  const context = await browser.newContext({ viewport: size, hasTouch: size.width < 700, colorScheme, storageState: undefined, timezoneId: 'Europe/Stockholm' });
  const page = await context.newPage();
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/40\d|50\d/.test(m.text())) wrong.push(m.text()); });
  const fake = await fakeAdmin(page, kind);
  return { page, fake, done: async () => { expect(wrong).toEqual([]); await context.close(); } };
}
const noOverflow = async (page: Page, what: string): Promise<void> => {
  const over = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= w) return [];
    return Array.from(document.querySelectorAll('main *')).filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 5).map((e) => `${e.className} ${e.textContent?.slice(0, 30)}`);
  });
  expect(over, what).toEqual([]);
};

for (const [name, size] of [['desk', DESK], ['phone', PHONE]] as const) {
  test(`${name}: every place, rich, empty and failing: no sideways scroll, nothing the CSP stops`, async ({ browser }) => {
    test.slow();
    for (const kind of ['rich', 'empty', 'failing'] as const) {
      const { page, done } = await admin(browser, size, kind, kind === 'empty' ? 'dark' : 'light');
      for (const p of PLACES) {
        await openAdmin(page, `#${p}`);
        await noOverflow(page, `${kind} ${p}`);
        if (kind === 'failing' && p !== 'images') await expect(page.locator('.fail').first()).toContainText('the database did not answer');
      }
      await done();
    }
  });
}

test('the board fits one screen at 1280 by 720 and 1440 by 900, and its columns end level', async ({ browser }) => {
  for (const size of [DESK, { width: 1440, height: 900 }]) {
    const { page, done } = await admin(browser, size);
    await openAdmin(page);
    const m = await page.evaluate(() => [document.documentElement.scrollHeight - window.innerHeight, ...Array.from(document.querySelectorAll('.col')).map((c) => c.getBoundingClientRect().bottom)]);
    expect(m[0]).toBeLessThanOrEqual(0);
    expect(Math.abs((m[1] as number) - (m[2] as number))).toBeLessThanOrEqual(3);
    await done();
  }
});

test('the info box: the mouse opens it and leaving closes it, a press keeps it, Escape gives the focus back', async ({ browser }) => {
  const { page, done } = await admin(browser);
  await openAdmin(page, '#features');
  const info = page.locator('[data-k="info:share"]'), box = page.locator('.pop');
  await info.hover();
  await expect(box).toContainText('Every shared link stops working');
  // Over to the box itself: it stays, so that its text can be read and its button pressed.
  await box.hover();
  await page.waitForTimeout(400);
  await expect(box).toBeVisible();
  await page.mouse.move(5, 700);
  await expect(box).toHaveCount(0);
  await info.click();
  await page.mouse.move(5, 700);
  await page.waitForTimeout(400);
  await expect(box).toBeVisible();
  const inside = await box.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
  expect(inside).toBe(true);
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await info.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pop-in')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(info).toBeFocused();
  await done();
});

test('phone: the info box is a sheet that a tap opens, More has the rest, and everything is wide enough to press', async ({ browser }) => {
  const { page, done } = await admin(browser, PHONE);
  await openAdmin(page, '#features');
  await page.locator('[data-k="info:stats"]').tap();
  await expect(page.locator('.pop.is-sheet')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(page.locator('.pop')).toHaveCount(0);
  for (const p of PLACES) {
    await openAdmin(page, `#${p}`);
    const small = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main a, main button, main input, main select, .bar > *')).filter((e) => {
      const r = e.getBoundingClientRect();
      // A link that covers its box's heading is as large as the heading.
      return r.width > 0 && !e.closest('.bh, .sr') && r.height < 43.5;
    }).map((e) => `${e.className} ${e.textContent?.slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`));
    expect(small, p).toEqual([]);
  }
  await page.getByRole('button', { name: 'More' }).tap();
  const sheet = page.getByRole('dialog', { name: 'More' });
  await expect(sheet).toContainText('production');
  await expect(sheet).toContainText('0.33.1');
  await sheet.getByRole('link', { name: 'Numbers' }).tap();
  await expect(page.locator('h1')).toHaveText('Numbers');
  await expect(sheet).toHaveCount(0);
  await done();
});

test('a feature that players notice asks before it is turned off; the rest of the page follows', async ({ browser }) => {
  const { page, fake, done } = await admin(browser);
  await openAdmin(page);
  const gallery = page.getByRole('switch', { name: 'Community and Hall of Fame' });
  await gallery.click();
  const ask = page.getByRole('dialog', { name: 'Turn off Community and Hall of Fame?' });
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(gallery).toBeFocused();
  await expect(gallery).toHaveAttribute('aria-checked', 'true');
  await gallery.click();
  await ask.getByRole('button', { name: 'Turn off' }).click();
  await expect(gallery).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.warns')).toContainText('Players see nothing of 3 features that are on: Random Runes');
  expect(fake.calls.filter((c) => c.method !== 'GET')).toEqual([{ method: 'PUT', path: '/api/admin/flags/gallery', body: { value: false } }]);
  // Back to what is built in, from the box.
  await page.locator('[data-k="info:discord"]').click();
  await page.getByRole('button', { name: 'Follow the default' }).click();
  await page.getByRole('dialog', { name: 'Turn off Discord posts?' }).getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('switch', { name: 'Discord posts' })).toHaveAttribute('aria-checked', 'false');
  expect(fake.calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual(['/api/admin/flags/discord']);
  await done();
});

test('phone: hide a comment, find it under Hidden, show it again', async ({ browser }) => {
  const { page, fake, done } = await admin(browser, PHONE);
  await openAdmin(page, '#reports');
  await page.getByRole('button', { name: /^Comment on “Moria in the dark”/ }).tap();
  await page.getByRole('button', { name: /^Hide: / }).tap();
  const ask = page.getByRole('dialog', { name: 'Hide the comment on “Moria in the dark”?' });
  await ask.getByRole('textbox').fill('names a real person');
  await ask.getByRole('button', { name: 'Hide' }).tap();
  await expect(page.locator('#said .toast', { hasText: 'Hid the comment' })).toBeVisible();
  await expect(page.locator('main .row')).toHaveCount(2);
  await page.getByRole('navigation', { name: 'In this place' }).getByRole('link', { name: 'Hidden' }).tap();
  await page.getByRole('button', { name: /^Comment on “Moria in the dark”/ }).tap();
  await page.getByRole('button', { name: /^Show again: / }).tap();
  await page.getByRole('dialog').getByRole('button', { name: 'Show again' }).tap();
  await expect(page.locator('main .row')).toHaveCount(2);
  expect(fake.calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ action: 'hide', note: 'names a real person' }, { action: 'restore' }]);
  await done();
});

test('images: one picture blocked and unblocked, every picture of the player, and the entry removed', async ({ browser }) => {
  const { page, fake, done } = await admin(browser);
  const writes = () => fake.calls.filter((c) => c.method !== 'GET');
  const confirm = async (title: string, button: string, note = ''): Promise<void> => {
    const ask = page.getByRole('dialog', { name: title });
    if (note) await ask.getByRole('textbox').fill(note);
    await ask.getByRole('button', { name: button, exact: true }).click();
    await expect(ask).toHaveCount(0);
  };
  await openAdmin(page, '#images');
  await expect(page.locator('main')).toContainText('214 characters in the directory');
  await page.getByRole('searchbox').fill('grishnak');
  await page.keyboard.press('Enter');
  const picture = page.getByRole('img', { name: 'The picture grishnak shares' }), rows = page.getByRole('button', { name: /^Unblock / });
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);

  await page.getByRole('button', { name: 'Block the picture' }).click();
  await confirm('Block the picture of Grishnak?', 'Block', 'a photo of somebody');
  expect(writes()).toEqual([{ method: 'POST', path: '/api/admin/look-blocks', body: { kind: 'image', name: 'grishnak', note: 'a photo of somebody' } }]);
  await expect(picture).toHaveCount(0);
  await expect(rows).toHaveCount(2);

  fake.calls.length = 0;
  await page.getByRole('button', { name: 'Unblock Grishnak' }).click();
  await confirm('Unblock the picture of Grishnak?', 'Unblock');
  expect(writes()).toEqual([{ method: 'DELETE', path: '/api/admin/look-blocks/image/image-grishnak', body: {} }]);
  await expect(rows).toHaveCount(1);

  fake.calls.length = 0;
  await page.getByRole('button', { name: 'Block every picture of this player' }).click();
  await confirm('Block every picture of the player behind Grishnak?', 'Block all');
  expect(writes()).toEqual([{ method: 'POST', path: '/api/admin/look-blocks', body: { kind: 'owner', name: 'grishnak' } }]);
  await expect(page.locator('main')).toContainText('None: this player’s pictures are blocked');
  await expect(page.getByRole('button', { name: 'Block every picture of this player' })).toHaveCount(0);

  fake.calls.length = 0;
  await page.getByRole('button', { name: 'Remove Grishnak from the directory' }).click();
  await confirm('Remove Grishnak from the directory?', 'Remove');
  expect(writes()).toEqual([{ method: 'DELETE', path: '/api/admin/look/grishnak', body: {} }]);
  await expect(page.locator('main')).toContainText('Nothing is shared for that name.');
  await done();
});

test('an account: suspended and restored, logged out everywhere, deleted only with its name typed', async ({ browser }) => {
  const { page, fake, done } = await admin(browser);
  const sent = () => fake.calls.splice(0).filter((c) => c.method !== 'GET');
  const path = '/api/admin/account/tarn', ask = page.getByRole('dialog'), row = page.locator('[data-k="row:tarn"]'), main = page.locator('main');
  await openAdmin(page, '#accounts/tarn');
  await main.getByRole('button', { name: 'Suspend tarn' }).click();
  await ask.getByRole('textbox').fill('a warning first');
  await ask.getByRole('button', { name: 'Suspend' }).click();
  await expect(row).toContainText('Suspended');
  expect(sent()).toEqual([{ method: 'POST', path, body: { action: 'suspend', note: 'a warning first' } }]);

  await main.getByRole('button', { name: 'Restore account tarn' }).click();
  await ask.getByRole('button', { name: 'Restore' }).click();
  await expect(row).not.toContainText('Suspended');
  expect(sent()).toEqual([{ method: 'POST', path, body: { action: 'restore' } }]);

  await main.getByRole('button', { name: 'Log out tarn everywhere' }).click();
  await ask.getByRole('button', { name: 'Log out' }).click();
  await expect(page.locator('#said')).toContainText('Logged out tarn everywhere.');
  expect(sent()).toEqual([{ method: 'POST', path, body: { action: 'end-sessions' } }]);

  await main.getByRole('button', { name: 'Delete account tarn' }).click();
  const go = ask.getByRole('button', { name: 'Delete account' });
  await expect(go).toBeDisabled();
  await ask.getByRole('textbox', { name: 'Type tarn to confirm' }).fill('tar');
  await page.keyboard.press('Enter');
  await expect(go).toBeDisabled();
  expect(sent()).toEqual([]);
  await ask.getByRole('textbox', { name: 'Type tarn to confirm' }).fill('tarn');
  await go.click();
  await expect(row).toHaveCount(0);
  await expect(page.locator('#said')).toContainText('Deleted the account tarn.');
  expect(sent()).toEqual([{ method: 'POST', path, body: { action: 'delete', confirm: 'tarn' } }]);
  expect(new URL(page.url()).hash).toBe('#accounts');
  await done();
});

test('the old addresses lead on, Back goes back, and a row far down is brought onto the screen', async ({ browser }) => {
  const { page, done } = await admin(browser);
  for (const [old, now] of [['account/tarn', 'accounts/tarn'], ['use/90d', 'numbers/90d/use'], ['storage', 'numbers/storage'], ['sharing', 'numbers/sharing'], ['flags', 'features'], ['constructor', 'constructor']] as const) {
    await openAdmin(page, `#${old}`);
    expect(new URL(page.url()).hash).toBe(`#${now}`);
  }
  await openAdmin(page, '#storage');
  await expect(page.locator('#at-storage h2')).toBeInViewport();
  await openAdmin(page, '#numbers/reports');
  await expect(page.locator('.body .plot')).toBeInViewport();
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await expect(page.locator('h1')).toHaveText('Accounts');
  await page.goBack();
  await expect(page.locator('h1')).toHaveText('Numbers');
  await expect(page.locator('.body .plot')).toBeVisible();
  await done();
});

test('a refresh keeps the open row, the place on the page and what is typed', async ({ browser }) => {
  const { page, fake, done } = await admin(browser);
  await openAdmin(page, '#numbers/reports');
  const row = page.locator('[data-k="row:reports"]');
  const before = (await row.boundingBox())?.y ?? 0;
  // Figures only: a list that gets shorter below can end the page above the
  // place it stood at, and then no page can keep it.
  fake.stats.online.total = 99;
  await page.locator('main .again').evaluate((b: HTMLElement) => b.click());
  await expect(page.locator('[data-k="row:online"]')).toContainText('99');
  await expect(page.locator('main .again')).toHaveAttribute('aria-busy', 'false');
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  expect(Math.abs(((await row.boundingBox())?.y ?? 0) - before)).toBeLessThanOrEqual(1);
  await done();
});

test('light and dark: the system’s until the button is pressed, kept after a reload, readable in both', async ({ browser }) => {
  const { page, done } = await admin(browser, DESK, 'rich', 'dark');
  await openAdmin(page);
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await ground()).toBe('rgb(19, 22, 20)');
  for (const p of PLACES) {
    await openAdmin(page, `#${p}`);
    expect(await faint(page), `dark ${p}`).toEqual([]);
  }
  await page.locator('.rail .theme').click();
  expect(await ground()).toBe('rgb(244, 246, 244)');
  for (const p of PLACES) {
    await openAdmin(page, `#${p}`);
    expect(await ground()).toBe('rgb(244, 246, 244)');
    expect(await faint(page), `light ${p}`).toEqual([]);
  }
  await done();
});

/** Texts under 4.5:1 against what is behind them. */
async function faint(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const rgba = (c: string): number[] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    };
    const lum = (c: number[]): number => {
      const [r, g, b] = c.slice(0, 3).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const out: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const e = n.parentElement as HTMLElement;
      if (!n.textContent?.trim() || e.closest('script, style, [disabled], .sr') || !e.getClientRects().length) continue;
      let at: Element | null = e, ground = [0, 0, 0, 0];
      while (at && (ground[3] as number) < 255) { ground = rgba(getComputedStyle(at).backgroundColor); at = at.parentElement; }
      const svg = !!e.closest('svg'), style = getComputedStyle(e);
      const a = lum(rgba(svg ? style.fill : style.color)), b = lum(ground);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) out.push(`${n.textContent.slice(0, 30)} ${ratio.toFixed(2)}`);
    }
    return Array.from(new Set(out));
  });
}
