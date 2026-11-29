// Every known token, own images shared (stage 81 part E, ADR 0176), against
// a stubbed API (`?cloudtest` and `page.route`, as looks-directory.spec.ts)
// and a live login without MUME (mume-login-mock.ts). Never the real game.
//
// - Comm's players are asked of the directory in batches of at most 40,
//   two seconds apart, never an NPC or yourself; a row's look shows in the
//   thread. The flag off: nothing is asked.
// - Another player's own image (a row's `image`) is their token in Group,
//   in Comm and on the map; the picker never shows it.
// - Your own image (an account's space: the space record alone) is sent as
//   a 128 px copy after the report, only with the switch on; the switch off
//   sends the DELETE and nothing more; choosing another look reports
//   without `own`; removing it from the shelf sends its DELETE.
// - Stage 81 part F (ADR 0177): a copy refused as blocked is not sent
//   again, and the picker says so (the share note and the shelf).
import { type Page, type Request, expect, test } from '@playwright/test';
import { type LoginMock, loginMock } from './mume-login-mock';

test.use({ viewport: { width: 1500, height: 960 } });

const IMG_ID = 'Q2xvdWRzQ2xvdWRzQ2xvdW';
const field = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
const comm = (page: Page) => page.locator('.wc-pane[data-pane="comm"]');
const thread = (page: Page) => comm(page).locator('.wc-cm-thread');
const tkd = (page: Page, id: number) => page.locator(`.wc-pane[data-pane="group"] .wc-gp-row[data-key="m${id}"] .wc-gp-tkd`);
const wire = (s: string): number[] => [...Buffer.from(s, 'utf8')];
const gmcp = (pkg: string, data: unknown): number[] => [255, 250, 201, ...wire(`${pkg} ${JSON.stringify(data)}`), 255, 240];
const play = (m: LoginMock, ...parts: number[][]): void => void m.server().send(Buffer.from(parts.flat()));
const v = { hp: 140, maxhp: 160, mana: 70, maxmana: 100, mp: 90, maxmp: 110 };

/** A name of letters only for `i` (the directory's names are 2–20 letters). */
const nameOf = (i: number): string => `Talker${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`;

interface Seen {
  method: string;
  path: string;
  query: string;
  at: number;
  body: unknown;
  bytes: Buffer | null;
  type: string | undefined;
}

/** A small square PNG of one colour, made in the page (the "own image" other players share). */
async function pngOf(page: Page, color: string, side = 128): Promise<Buffer> {
  const b64 = await page.evaluate(
    async ([c, s]) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = s as number;
      const g = cv.getContext('2d')!;
      g.fillStyle = c as string;
      g.fillRect(0, 0, s as number, s as number);
      const blob = await new Promise<Blob>((r) => cv.toBlob((x) => r(x!), 'image/png'));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let str = '';
      for (const x of bytes) str += String.fromCharCode(x);
      return btoa(str);
    },
    [color, side] as const,
  );
  return Buffer.from(b64, 'base64');
}

/** `/api/*`: the flags, the look routes; `find` answers `rows`, the image route `picture`. */
async function stub(page: Page, o: { looks: boolean; rows?: Record<string, unknown>; picture?: () => Buffer | null; upload?: { status: number; body: unknown } }): Promise<{ seen: Seen[]; looks(): Seen[] }> {
  const seen: Seen[] = [];
  await page.context().route('**/api/**', async (route) => {
    const req: Request = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const type = req.headers()['content-type'];
    let body: unknown;
    try {
      body = type === 'application/json' ? req.postDataJSON() : undefined;
    } catch {
      body = undefined;
    }
    seen.push({ method: req.method(), path, query: url.search, at: Date.now(), body, bytes: type?.startsWith('image/') ? req.postDataBuffer() : null, type });
    const json = (b: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    if (path === '/api/config') return json({ flags: o.looks ? { looks: true } : {} });
    if (path === '/api/look/find') {
      const names = ((body as { names?: string[] } | undefined)?.names ?? []) as string[];
      const rows = o.rows ?? {};
      return json({ looks: Object.fromEntries(names.filter((n) => Object.hasOwn(rows, n)).map((n) => [n, rows[n]])) });
    }
    if (path.startsWith('/api/look/img/')) {
      const p = o.picture?.() ?? null;
      return p ? route.fulfill({ status: 200, contentType: 'image/png', body: p, headers: { 'cache-control': 'public, max-age=31536000, immutable' } }) : json({ error: 'not_found' }, 404);
    }
    if (path === '/api/u/look/image' && req.method() === 'PUT') return o.upload ? json(o.upload.body, o.upload.status) : json({ image: IMG_ID });
    if (path === '/api/look' || path === '/api/u/look' || path === '/api/u/look/image') return route.fulfill({ status: 204 });
    return json({ error: 'not_found' }, 404);
  });
  return { seen, looks: () => seen.filter((s) => s.path.includes('/look')) };
}

/** Logs in by hand on the mock (with `?cloudtest`); Comm floats wide, Group and Character are shown. */
async function login(page: Page, o: { account?: boolean } = {}): Promise<LoginMock> {
  if (o.account) await page.addInitScript(() => localStorage.setItem('wc.space', JSON.stringify({ nameKey: 'sharetest', state: 'open' })));
  const m = await loginMock(page);
  await page.goto('/?cloudtest');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      d.character.fetchInfo = false;
      d.panes.character.on = true;
      d.panes.group.on = true;
      for (const side of [d.layout.docks.left, d.layout.docks.right]) {
        // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
        side.tracks = side.tracks.flatMap((t) => {
          const items = t.items.flatMap((i): typeof t.items => {
            if (!('parts' in i)) return [i].filter((p) => p.id !== 'comm');
            const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'comm') })).filter((q) => q.panes.length > 0);
            return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
          });
          return items.length > 0 ? [{ ...t, items }] : [];
        });
      }
      d.layout.floating = [...d.layout.floating.filter((f) => f.id !== 'comm'), { id: 'comm', x: 4, y: 2, w: 90, h: 24 }];
      d.panes.comm.on = true;
      d.comm.folded = false;
    }),
  );
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('rasta');
  await page.keyboard.press('Enter');
  await expect(field(page)).toHaveClass(/\bwc-masked\b/);
  await page.keyboard.type(m.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  play(m, gmcp('Char.StatusVars', { race: 'Man', subrace: 'Dunadan', level: 30 }));
  return m;
}

const talk = (m: LoginMock, channel: string, talker: string, type: string, text: string): void =>
  play(m, gmcp('Comm.Channel.Text', { channel, talker, 'talker-type': type, text: `${talker} ${text}` }));

const finds = (s: Seen[]): Seen[] => s.filter((x) => x.path === '/api/look/find');

test('Comm’s players are asked in batches of 40, two seconds apart; never an NPC or yourself', async ({ page }) => {
  const api = await stub(page, { looks: true, rows: { talkerab: { race: 'dwarf', subrace: null, sex: 'female', token: null } } });
  const m = await login(page);
  // A busy Public: 90 players narrate, NPCs say things, you narrate, and a private tell.
  for (let i = 0; i < 90; i++) talk(m, 'tales', nameOf(i), 'neutral', `narrates 'line ${i}'`);
  talk(m, 'says', 'the cityguard', 'npc', "says 'move along'");
  talk(m, 'tales', 'Rasta', 'you', "narrates 'hello all'");
  talk(m, 'tells', 'Glorfindel', 'ally', "tells you 'meet at the ford'");
  await expect.poll(() => finds(api.seen).flatMap((f) => (f.body as { names: string[] }).names).length, { timeout: 20_000 }).toBeGreaterThanOrEqual(91);
  const calls = finds(api.seen);
  const asked = calls.flatMap((f) => (f.body as { names: string[] }).names);
  for (const c of calls) expect((c.body as { names: string[] }).names.length).toBeLessThanOrEqual(40);
  // Two seconds apart (a little slack for the browser's timers).
  for (let i = 1; i < calls.length; i++) expect(calls[i]!.at - calls[i - 1]!.at).toBeGreaterThanOrEqual(1800);
  expect(new Set(asked).size).toBe(asked.length);
  expect(asked).toContain('glorfindel');
  for (let i = 0; i < 90; i++) expect(asked).toContain(nameOf(i).toLowerCase());
  expect(asked).not.toContain('rasta');
  expect(asked.some((n) => n.includes('cityguard'))).toBe(false);
  // The directory's row shows in Comm: Talkerab is a female dwarf.
  await expect(comm(page).locator('.wc-cm-tk[data-tk="p:talkerab"]').first()).toHaveAttribute('data-look', 'drawn:dwarf:female');
  // Asked once: nothing more while the answers are fresh.
  const n = finds(api.seen).length;
  talk(m, 'tales', nameOf(3), 'neutral', "narrates 'again'");
  await page.waitForTimeout(2500);
  expect(finds(api.seen).length).toBe(n);
});

test('the flag off: Comm’s players are not asked, nothing of looks is sent', async ({ page }) => {
  const api = await stub(page, { looks: false });
  const m = await login(page);
  for (let i = 0; i < 20; i++) talk(m, 'tales', nameOf(i), 'neutral', `narrates 'line ${i}'`);
  talk(m, 'tells', 'Glorfindel', 'ally', "tells you 'meet at the ford'");
  await expect(thread(page).locator('.wc-comm-msg', { hasText: `${nameOf(19)} narrates` })).toHaveCount(1);
  await page.waitForTimeout(2500);
  expect(api.looks()).toEqual([]);
});

test('another player’s own image is their token in Group, in Comm and on the map; never in the picker', async ({ page }) => {
  // The map worker's messages, to see the member's face it is told.
  await page.addInitScript(() => {
    const Base = window.Worker;
    const w = window as unknown as { __tokens: unknown[] };
    w.__tokens = [];
    window.Worker = class extends Base {
      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        if (opts?.name !== 'map') return;
        const post = this.postMessage.bind(this);
        (window as unknown as { __mapWorker: Worker }).__mapWorker = this;
        this.postMessage = ((msg: unknown, t?: Transferable[]) => {
          if ((msg as { t?: string })?.t === 'tokens') w.__tokens.push(msg);
          return t ? post(msg, t) : post(msg);
        }) as Worker['postMessage'];
      }
    };
  });
  await page.goto('/');
  const picture = await pngOf(page, '#ff00ff');
  const api = await stub(page, { looks: true, rows: { glorfindel: { race: 'elf', subrace: 'noldo', sex: 'male', token: 'elf-m-mage', image: IMG_ID } }, picture: () => picture });
  const m = await login(page);
  play(m, gmcp('Group.Set', [{ id: 1, type: 'you', name: 'Rasta', ...v }, { id: 2, type: 'ally', name: 'Glorfindel', ...v }]));
  talk(m, 'tales', 'Glorfindel', 'ally', "narrates 'to the ford'");
  // Group: an <img> on the public copy, cut as an own image.
  await expect(tkd(page, 2)).toHaveAttribute('data-look', `pub:${IMG_ID}`, { timeout: 10_000 });
  await expect(tkd(page, 2)).toHaveClass(/\bis-own\b/);
  await expect(tkd(page, 2).locator('img')).toHaveAttribute('src', `/api/look/img/${IMG_ID}`);
  await expect.poll(() => tkd(page, 2).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(128);
  // Comm: the thread's token is the same picture, as a shared background.
  const slot = thread(page).locator('.wc-cm-tk[data-tk="p:glorfindel"]').first();
  await expect(slot).toHaveAttribute('data-look', `pub:${IMG_ID}`);
  expect(await slot.evaluate((e) => getComputedStyle(e).backgroundImage)).toContain(`/api/look/img/${IMG_ID}`);
  // The map: told the member's face is the shared picture, the library token behind it.
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } } }));
  await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const t = (window as unknown as { __tokens: { members: { id: number; look: unknown; alt?: unknown }[] }[] }).__tokens.at(-1);
        return t?.members.find((x) => x.id === 2) ?? null;
      }),
    )
    .toMatchObject({ look: { k: 'pub', id: IMG_ID }, alt: { k: 'lib', id: 'elf-m-mage' } });
  // …and draws it: the magenta picture in the token, the member alone in the rent room.
  await page.evaluate(() => {
    const w = (window as unknown as { __mapWorker: Worker }).__mapWorker;
    w.postMessage({ t: 'debugScene', scene: { room: 7636, located: false, color: 0xffff00, path: [], members: [{ id: 2, room: 7636, text: 'Glorfindel', color: 0x808080, npc: false }] }, center: { room: 7636 }, zoom: 1.4 });
  });
  await expect
    .poll(
      async () => {
        const shot = await page.locator('.wc-pane-map canvas').screenshot();
        return page.evaluate(async (png) => {
          const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
          const c = new OffscreenCanvas(img.width, img.height);
          const g = c.getContext('2d')!;
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, img.width, img.height).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i]! > 200 && d[i + 1]! < 60 && d[i + 2]! > 200) n++;
          return n;
        }, shot.toString('base64'));
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(50);
  // The picker for Glorfindel: the automatic look is the library token; the shared picture is nowhere in it.
  await tkd(page, 2).click();
  const dlg = page.locator('[data-dlg="look"]');
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('Shared by the player: an image of their own, shown as their token');
  await expect(dlg.locator(`img[src*="/api/look/img/"]`)).toHaveCount(0);
  expect(await dlg.evaluate((d) => [...d.querySelectorAll<HTMLElement>('*')].some((e) => getComputedStyle(e).backgroundImage.includes('/api/look/img/')))).toBe(false);
  await dlg.locator('[role="tab"][data-tab="mine"]').click();
  await expect(dlg.locator(`img[src*="/api/look/img/"]`)).toHaveCount(0);
  await page.keyboard.press('Escape');
  // The picture came from the public copy's URL.
  expect(api.seen.some((s) => s.path === `/api/look/img/${IMG_ID}`)).toBe(true);
});

test('a shared picture that fails to load falls back to the library token', async ({ page }) => {
  await stub(page, { looks: true, rows: { glorfindel: { race: 'elf', subrace: 'noldo', sex: 'male', token: 'elf-m-mage', image: IMG_ID } }, picture: () => null });
  const m = await login(page);
  play(m, gmcp('Group.Set', [{ id: 1, type: 'you', name: 'Rasta', ...v }, { id: 2, type: 'ally', name: 'Glorfindel', ...v }]));
  await expect(tkd(page, 2)).toHaveAttribute('data-look', 'lib:elf-m-mage', { timeout: 10_000 });
});

/** An own image on this device's shelf (an account's space), made here; its id. */
const addImage = (page: Page) =>
  page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#2a4d8f';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#f2e6c8';
    g.beginPath();
    g.arc(128, 128, 90, 0, Math.PI * 2);
    g.fill();
    const b = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/webp', 0.8));
    const img = await window.__wc!.app.looks!.images!.add(new Uint8Array(await b.arrayBuffer()), 'face');
    return img.id;
  });
const choose = (page: Page, look: { src: string; id?: string }) => page.evaluate((l) => window.__wc!.app.looks!.choose('Rasta', l as never, true), look);
const uploads = (s: Seen[]): Seen[] => s.filter((x) => x.path === '/api/u/look/image' && x.method === 'PUT');

test('your own image: a 128 px copy after the report, only with the switch on; off removes it', async ({ page }) => {
  const api = await stub(page, { looks: true });
  await login(page, { account: true });
  await expect.poll(() => api.looks().filter((l) => l.method === 'PUT' && l.path === '/api/u/look').length, { timeout: 10_000 }).toBe(1);
  // The switch off first: choosing an image sends nothing.
  await page.evaluate(() => window.__wc!.settings.update({ character: { shareLook: false } }));
  await expect.poll(() => api.looks().filter((l) => l.method === 'DELETE' && l.path === '/api/u/look').length).toBe(1);
  const id = await addImage(page);
  await choose(page, { src: 'own', id });
  await page.waitForTimeout(1500);
  expect(uploads(api.seen)).toEqual([]);
  // On: the report says `own`, the copy follows it.
  await page.evaluate(() => window.__wc!.settings.update({ character: { shareLook: true } }));
  await expect.poll(() => uploads(api.seen).length, { timeout: 10_000 }).toBe(1);
  const report = api.looks().filter((l) => l.method === 'PUT' && l.path === '/api/u/look').at(-1)!;
  expect(report.body).toEqual({ name: 'rasta', race: 'human', subrace: 'dunadan', sex: null, token: null, own: true });
  const up = uploads(api.seen)[0]!;
  expect(report.at).toBeLessThanOrEqual(up.at);
  expect(up.query).toBe(`?name=rasta&ref=${id}`);
  expect(up.type).toMatch(/^image\/(webp|jpeg)$/);
  expect(up.bytes!.length).toBeLessThanOrEqual(16 * 1024);
  // A re-encoded 128 px square (no metadata: a canvas wrote it).
  const side = await page.evaluate(async ([b64, type]) => {
    const bin = atob(b64 as string);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([u], { type: type as string }));
    return [bmp.width, bmp.height];
  }, [up.bytes!.toString('base64'), up.type] as const);
  expect(side).toEqual([128, 128]);
  expect(up.bytes!.includes(Buffer.from('Exif'))).toBe(false);
  // Once per session: a report of the same image (the sex learnt) sends no copy again.
  await page.evaluate(() => window.__wc!.app.game.applySex('male'));
  await expect.poll(() => api.looks().filter((l) => l.method === 'PUT' && l.path === '/api/u/look').at(-1)!.body).toMatchObject({ sex: 'male', own: true });
  await page.waitForTimeout(1500);
  expect(uploads(api.seen)).toHaveLength(1);
  // Another look lets the copy go (the report has no `own`); the image chosen again is sent again.
  await choose(page, { src: 'auto' });
  await expect.poll(() => api.looks().filter((l) => l.method === 'PUT' && l.path === '/api/u/look').at(-1)!.body).toEqual({ name: 'rasta', race: 'human', subrace: 'dunadan', sex: 'male', token: null });
  await choose(page, { src: 'own', id });
  await expect.poll(() => uploads(api.seen).length, { timeout: 10_000 }).toBe(2);
  // The switch off: the DELETE (the rows and the copy go together), no copy sent after it.
  await page.evaluate(() => window.__wc!.settings.update({ character: { shareLook: false } }));
  await expect.poll(() => api.looks().filter((l) => l.method === 'DELETE' && l.path === '/api/u/look').length).toBe(2);
  await page.waitForTimeout(1000);
  expect(uploads(api.seen)).toHaveLength(2);
  // On again: sent again; removing the image from the shelf sends its DELETE.
  await page.evaluate(() => window.__wc!.settings.update({ character: { shareLook: true } }));
  await expect.poll(() => uploads(api.seen).length, { timeout: 10_000 }).toBe(3);
  await page.evaluate((i) => window.__wc!.app.looks!.removeImage(i), id);
  await expect.poll(() => api.looks().filter((l) => l.method === 'DELETE' && l.path === '/api/u/look/image').map((l) => l.query)).toEqual([`?ref=${id}`]);
});

test('logged out: an own image is never sent (the shelf is the account’s)', async ({ page }) => {
  const api = await stub(page, { looks: true });
  await login(page);
  await expect.poll(() => api.looks().filter((l) => l.method === 'PUT').length, { timeout: 10_000 }).toBe(1);
  await choose(page, { src: 'own', id: 'AbCdEfGhIjKlMnOpQrStUv' });
  await page.waitForTimeout(2000);
  expect(api.looks().filter((l) => l.path.startsWith('/api/u/'))).toEqual([]);
});

// Stage 81 part F (ADR 0177): the admin blocked the image, or every image of the player.
const disc = (page: Page) => page.locator('.wc-pane-character .wc-cc-disc');
const dlg = (page: Page) => page.locator('[data-dlg="look"]');

for (const [code, words, kind] of [
  ['image_blocked', 'Not shown to other players: this image was blocked. Write to abuse@mumecockpit.com if you think this is wrong.', 'image'],
  ['images_blocked', 'Your images are not shown to other players. Write to abuse@mumecockpit.com if you think this is wrong.', 'owner'],
] as const) {
  test(`a copy refused as ${code}: not sent again, and the picker says so`, async ({ page }) => {
    const api = await stub(page, { looks: true, upload: { status: 403, body: { error: code } } });
    await login(page, { account: true });
    await expect.poll(() => api.looks().filter((l) => l.method === 'PUT' && l.path === '/api/u/look').length, { timeout: 10_000 }).toBe(1);
    const id = await addImage(page);
    await choose(page, { src: 'own', id });
    await expect.poll(() => uploads(api.seen).length, { timeout: 10_000 }).toBe(1);
    // Another look and the image again: the report goes, the copy does not.
    await choose(page, { src: 'auto' });
    await choose(page, { src: 'own', id });
    await expect.poll(() => api.looks().filter((l) => l.method === 'PUT' && l.path === '/api/u/look').at(-1)!.body).toMatchObject({ own: true });
    await page.waitForTimeout(1500);
    expect(uploads(api.seen)).toHaveLength(1);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('wc.lookImgBlock') ?? 'null'));
    expect(Object.keys(kept.blocks)).toEqual([kind === 'owner' ? 'owner|rasta' : `image|rasta|${id}`]);

    // The picker: the share note, and the shelf's line under the chosen image.
    await expect(disc(page)).toHaveAttribute('data-lookable', '');
    await disc(page).click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.wc-looks-share .wc-looks-d')).toHaveText(words);
    await dlg(page).locator('[role="tab"][data-tab="mine"]').click();
    await expect(dlg(page).locator('[data-mine="blocked"]')).toHaveText(words);
    await expect(dlg(page).locator('[data-mine="blocked"]')).toHaveAttribute('data-block', kind);
    // Your own view is unchanged: your token is still the image.
    await expect(disc(page)).toHaveAttribute('data-look', new RegExp(`^own:${id}`));
  });
}
