// Tokens in the phone's Comm (stage 81 part C, ADR 0174): the rail's disc
// of a chat shows the person's token when the look is known, the Group
// entry its cluster, and the thread a token before the sender. `phone`
// project (Pixel 7), against a `page.routeWebSocket` mock; never the real
// game. Screenshot: docs/stages/img/81-c-phone.png.
import { type Page, expect, test } from '@playwright/test';

const IAC = 255;
const WILL = 251;
const SB = 250;
const SE = 240;
const GMCP = 201;
const gmcp = (pkg: string, data: unknown): Buffer => Buffer.concat([Buffer.from([IAC, SB, GMCP]), Buffer.from(`${pkg} ${JSON.stringify(data)}`, 'utf8'), Buffer.from([IAC, SE])]);

const comm = (page: Page) => page.locator('.wc-cockpit > .wc-pane[data-pane="comm"]');
const entry = (page: Page, key: string) => comm(page).locator(`.wc-cm-ent[data-key="${key}"]`);
const sat = (page: Page, name: string) => page.locator(`.wc-ph-sat[data-sat="${name}"]:visible`);

test('phone: the rail shows tokens, the Group cluster, and the thread a token by the sender', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let server: { send(b: Buffer): void } | null = null;
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    ws.send(Buffer.from([IAC, WILL, GMCP]));
  });
  await page.goto('/?phone=1');
  await page.locator('.wc-start .wc-sm-item[data-key="enter"]').tap();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  server!.send(gmcp('Char.Name', { name: 'Rasta', fullname: 'Rasta the Mock' }));
  server!.send(gmcp('Char.StatusVars', { race: 'Man', subrace: 'Dunadan' }));
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  await expect(page.locator('.wc-start')).toBeHidden({ timeout: 15_000 });
  await page.evaluate(() => {
    const app = window.__wc!.app;
    app.looks!.choose('Dori', { src: 'lib', id: 'elf-f-noldor' });
    const say = (data: unknown) => app.bus.emit('gmcp', { pkg: 'Comm.Channel.Text', data } as never);
    say({ channel: 'tells', talker: 'Dori', 'talker-type': 'player', text: "Dori tells you 'at the ford'" });
    say({ channel: 'tells', talker: 'Gibur', 'talker-type': 'player', text: "Gibur tells you 'coming'" });
    say({ channel: 'tales', talker: 'Dori', 'talker-type': 'player', text: "Dori narrates 'trolls!'" });
    app.bus.emit('gmcp', {
      pkg: 'Group.Set',
      data: [
        { id: 1, type: 'you', name: 'Rasta' },
        { id: 2, type: 'ally', name: 'Dori' },
        { id: 3, type: 'ally', name: 'Gibur' },
      ],
    } as never);
  });
  await sat(page, 'comm').tap();
  await expect(comm(page)).toBeVisible();
  await expect(comm(page).locator('.wc-comm')).toHaveAttribute('data-mode', 'rail');
  await expect(entry(page, 'dori').locator('.wc-cm-av .wc-tkd')).toHaveAttribute('data-look', 'lib:elf-f-noldor');
  // Gibur's look is not known: his initial.
  await expect(entry(page, 'gibur').locator('.wc-cm-av')).toHaveText('G');
  await expect(entry(page, 'group').locator('.wc-cm-av .wc-tkc')).toHaveAttribute('data-n', '3');
  await expect(comm(page).locator('.wc-cm-tk[data-tk="p:dori"]:visible').first()).toHaveAttribute('data-look', 'lib:elf-f-noldor');
  await page.waitForTimeout(400); // the pictures
  await comm(page).screenshot({ path: 'docs/stages/img/81-c-phone.png' });
  expect(errors).toEqual([]);
});
