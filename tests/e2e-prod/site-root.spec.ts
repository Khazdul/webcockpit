// A production build served by a plain static file server that stands in
// for the Cloudflare Worker (scripts/static-server.ts; ADR 0029, ADR 0144)
// or the deployed site: every file the app loads resolves with the right
// type, the map worker loads the bundled map, and nothing depends on the
// dev server. No COOP/COEP is sent, so the app is not cross-origin
// isolated.
// The same tests run against a deployed Worker (WC_PROD_URL), so they
// assert only what Cloudflare itself promises, not what the local server
// happens to send.
// Paths are relative to the base (playwright.prod.config.ts): a leading
// `/` would escape it. Never open the base without a parameter here: that
// connects to MUME live.
import { expect, test } from '@playwright/test';

/** Cloudflare serves `.js` as `text/javascript`; `application/javascript` would work for modules too. */
const JS = /^(text|application)\/javascript/;

/**
 * The headers `public/_headers` puts on every static file on Cloudflare
 * (ADR 0144). The enforced policy is `frame-ancestors 'none'` alone while
 * the full policy is report-only, and the full policy (which has that
 * directive) once it is enforced (scripts/csp.ts; the policy itself is
 * csp.spec.ts's).
 */
const SECURITY: Record<string, unknown> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': expect.stringContaining("frame-ancestors 'none'"),
};

test('app at the base: assets, worker, map, fonts, not isolated', async ({ page }) => {
  const errors: string[] = [];
  const failed: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.url()} HTTP ${r.status()}`);
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('./?replay');
  await expect(page.locator('.wc-app')).toBeVisible();
  await expect(page.locator('.wc-rows .wc-row').first()).toHaveText(/Offline replay mode/);
  expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(false);

  // The map worker (a module worker by URL) fetched arda.mm2 and drew tiles.
  const content = page.locator('.wc-pane-map .wc-pane-content');
  await expect(content).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect(content).toHaveAttribute('data-map-rooms', /^\d{4,}$/);
  await expect(content).toHaveAttribute('data-map-drawn-ms', /\d+/, { timeout: 30_000 });

  // The bundled fonts load from fonts/ under the base.
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
  });
  expect(fonts.length).toBeGreaterThan(0);

  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});

test('files the export and the map fetch have the right types and headers', async ({ request, baseURL }) => {
  const check = async (path: string, type: RegExp | null): Promise<Record<string, string>> => {
    const r = await request.get(path);
    expect(r.status(), path).toBe(200);
    if (type) expect(r.headers()['content-type'], path).toMatch(type);
    expect(r.headers(), path).toMatchObject(SECURITY);
    return r.headers();
  };
  const index = await check('./', /^text\/html/);
  await check('replay/replay.js', JS);
  // The map is read as bytes, whatever the type. Cloudflare does not know
  // `.mm2` and sends no Content-Type at all.
  const map = await check('map/arda.mm2', null);
  expect(map['content-type'] ?? 'application/octet-stream').toMatch(/^application\/octet-stream/);
  // A bundled tileset (ADR 0082) is deployed with the default pixmaps.
  await check('map/pixmaps/terrain-field.png', /^image\/png/);
  await check('map/tilesets/shimrod-winter/terrain-field.png', /^image\/png/);
  // The tileset picker's previews (ADR 0118).
  await check('map/tilesets/previews/default.png', /^image\/png/);
  await check('fonts/DejaVuSansMono.woff2', /^font\/woff2/);
  await check('fonts/JetBrainsMonoNL-Regular.woff2', /^font\/woff2/);
  // The GPL text About links to (ADR 0027).
  await check('LICENSE.txt', /^text\/plain/);
  expect(await (await request.get('LICENSE.txt')).text()).toContain('GNU GENERAL PUBLIC LICENSE');
  // The update check's manifest (ADR 0025): never immutable.
  const release = await check('release.json', /^application\/json/);
  expect(release['cache-control'] ?? '').not.toContain('immutable');
  expect(await (await request.get('release.json')).json()).toMatchObject({ version: expect.any(String), commit: expect.any(String) });

  // Hashed assets (the worker is among them). The HTML's asset URLs are
  // absolute, with the base.
  const html = await (await request.get('./')).text();
  const asset = /"([^"]*\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  expect(asset).toBeTruthy();
  expect(asset!.startsWith(`${new URL(baseURL!).pathname}assets/`), asset).toBe(true);
  const hashed = await check(asset!, JS);

  // ADR 0144: hashed files for a year, the page and the manifest always
  // revalidated, so a release is seen at once.
  expect(hashed['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(index['cache-control']).toBe('no-cache');
  expect(release['cache-control']).toBe('no-cache');
  // Everything else: Cloudflare's default, revalidated by ETag.
  expect(map['cache-control']).toBe('public, max-age=0, must-revalidate');
  expect(release.etag).toBeTruthy();
  const again = await request.get('release.json', { headers: { 'If-None-Match': release.etag! } });
  expect(again.status()).toBe(304);

  // Dev-only middleware is not part of the build.
  expect((await request.get('__fixtures/list')).status()).toBe(404);
});

test('the API: health says the release, config has the flags, admin is closed, the rest is a JSON 404', async ({ request }) => {
  const release = (await (await request.get('release.json')).json()) as { version: string; commit: string };

  const health = await request.get('api/health');
  expect(health.status()).toBe(200);
  expect(health.headers()['content-type']).toMatch(/^application\/json/);
  expect(health.headers()['cache-control']).toBe('no-store');
  expect(await health.json()).toEqual({ ok: true, version: release.version, commit: release.commit });

  const config = await request.get('api/config');
  expect(config.status()).toBe(200);
  expect(config.headers()['cache-control']).toBe('max-age=60');
  // On by default on staging, off in production and in the local stand-in
  // (no database): the value is the server's, only its shape is checked.
  const body = (await config.json()) as { flags: Record<string, unknown>; turnstileSiteKey: unknown; limits: unknown; time: unknown };
  const { flags } = body;
  expect(Object.keys(flags)).toEqual(['stats', 'accounts', 'sync', 'runs', 'share', 'gallery', 'runes', 'mume', 'discord', 'looks']);
  for (const v of Object.values(flags)) expect(typeof v).toBe('boolean');
  // Stage 60: what the account pages need before a login.
  expect(typeof body.turnstileSiteKey).toBe('string');
  expect(body.limits).toMatchObject({ items: expect.any(Number), itemBytes: expect.any(Number), runBytes: expect.any(Number) });
  expect(typeof body.time).toBe('number');

  // The accounts (stage 60), read only: no test here makes an account. A
  // name nobody has gets a salt of 16 bytes (a stable fake) when the flag
  // is on and the Worker has its secrets; 503 when it has not; and the
  // whole of /api/auth and /api/u is a 404 while the flag is off.
  const nobody = `t-${Math.random().toString(36).slice(2, 12)}`;
  const params = await request.get(`api/auth/params?name=${nobody}`);
  expect(params.headers()['cache-control']).toBe('no-store');
  if (flags.accounts === true) {
    expect([200, 503]).toContain(params.status());
    if (params.status() === 200) {
      const p = (await params.json()) as { salt: string; kdf: { name: string; rounds: number } };
      expect(p.salt).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(p.kdf.name).toBe('pbkdf2-sha256');
      expect(p.kdf.rounds).toBeGreaterThanOrEqual(600_000);
      // The same name again: the same answer.
      expect(await (await request.get(`api/auth/params?name=${nobody}`)).json()).toEqual(p);
    } else {
      expect(await params.json()).toEqual({ error: 'accounts_not_configured' });
    }
    // Without a session nothing under /api/u answers (or 503, as above).
    const account = await request.get('api/u/account');
    expect([401, 503]).toContain(account.status());
  } else {
    expect(params.status()).toBe(404);
    expect(await params.json()).toEqual({ error: 'not_found' });
    expect((await request.get('api/u/account')).status()).toBe(404);
  }

  // The admin's numbers are never answered without Access (503 before it
  // is set up, 403 or Access's own answer after).
  const admin = await request.get('api/admin/stats', { maxRedirects: 0 });
  expect(admin.status()).not.toBe(200);

  const unknown = await request.get('api/x');
  expect(unknown.status()).toBe(404);
  expect(unknown.headers()['content-type']).toMatch(/^application\/json/);
  expect(unknown.headers()['cache-control']).toBe('no-store');
  expect(await unknown.json()).toEqual({ error: 'not_found' });

  const wrong = await request.post('api/health');
  expect(wrong.status()).toBe(405);
  expect(await wrong.json()).toEqual({ error: 'method_not_allowed' });
});

for (const [path, name] of [['windows', 'Windows'], ['mac', 'Mac']] as const) {
  test(`the install page /${path} (stage 106): 200, revalidated, its styles and pictures load`, async ({ page, request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    expect(res.headers()).toMatchObject(SECURITY);
    expect(res.headers()['cache-control']).toBe('no-cache');
    const failed: string[] = [];
    page.on('response', (r) => r.status() >= 400 && failed.push(r.url()));
    await page.goto(path);
    await expect(page.locator('h1')).toHaveText(`MUME Cockpit for ${name}`);
    await expect(page.locator('.get')).toHaveCSS('display', /flex/);
    await page.locator('.shot img').scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('.shot img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    expect(failed).toEqual([]);
  });
}

test('the privacy page: /privacy answers 200 with the page, which opens the privacy leaf (stage 59)', async ({ page, request }) => {
  const res = await request.get('privacy');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/^text\/html/);
  expect(res.headers()).toMatchObject(SECURITY);
  // Revalidated as the page itself, so a release is seen at once.
  expect(res.headers()['cache-control']).toBe('no-cache');
  expect(await res.text()).toContain('<title>Privacy – WebCockpit</title>');

  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The start page under the leaf never connects; should anything try, it reaches no game.
  await page.routeWebSocket(/.*/, (ws) => ws.close());
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('privacy');
  const box = page.locator('.wc-start .wc-frame:not([hidden]) .wc-lk-box').first();
  await expect(box.locator('.wc-lk-hood-t').first()).toHaveText('Privacy', { timeout: 20_000 });
  await expect(box.locator('.wc-about-leaf')).toContainText('No IP address is stored');
  await expect(box.locator('.wc-about-leaf')).toContainText('abuse@mumecockpit.com');
  await expect(page).toHaveTitle('Privacy – WebCockpit');
  expect(errors).toEqual([]);
});
