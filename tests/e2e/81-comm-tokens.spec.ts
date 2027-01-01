// Tokens in Comm (stage 81 part C, ADR 0174): a private chat's disc shows
// the person's token when the look is known (else the initial), the Group
// entry a cluster (the leader whole, smaller members, `+n`), and the thread
// a token before the sender's name on every message whose look is known,
// and by Group's "joined"/"left". A look that becomes known (an
// assignment, the directory) shows in place: the thread is not rebuilt.
// Against the GMCP demo (the dev feed through the live app, where looks
// are drawn); Group GMCP and text lines are emitted on the app bus, the
// directory is stubbed on the looks store. Never the real game.
// Screenshots: docs/stages/img/81-c-*.png.
import { type Page, expect, test } from '@playwright/test';

const DEMO = '/?fixture=gmcp-demo.log&speed=0';
const comm = (page: Page) => page.locator('.wc-pane[data-pane="comm"]');
const entry = (page: Page, key: string) => comm(page).locator(`.wc-cm-ent[data-key="${key}"]`);
const thread = (page: Page) => comm(page).locator('.wc-cm-thread');
const slots = (page: Page, tk: string) => thread(page).locator(`.wc-cm-tk[data-tk="${tk}"]`);
const IMG = 'docs/stages/img';

// The owner's screen is at ratio 2: the pictures as they look there.
test.use({ deviceScaleFactor: 2 });

const emit = (page: Page, pkg: string, data: unknown) =>
  page.evaluate(([p, d]) => window.__wc!.app.bus.emit('gmcp', { pkg: p as string, key: (p as string).toLowerCase(), data: d }), [pkg, data] as const);

/** A text line from the game, as the telnet layer gives it. */
const line = (page: Page, text: string) =>
  page.evaluate((t) => window.__wc!.app.bus.emit('text.line', { text: t, runs: [], tags: [], prompt: false, raw: t, ts: 0 }), text);

const v = { hp: 140, maxhp: 160, mana: 70, maxmana: 100, mp: 90, maxmp: 110 };
const you = { id: 1, type: 'you', name: 'Rasta' };
const member = (id: number, name: string) => ({ id, type: 'ally', name, ...v });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Comm floats `w` × `h` cells; `paper`: the light theme. */
async function layout(page: Page, w: number, h: number, paper = false): Promise<void> {
  await page.evaluate(
    ([w, h, paper]) =>
      window.__wc!.settings.update((d) => {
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
        d.layout.floating = [...d.layout.floating.filter((f) => f.id !== 'comm'), { id: 'comm', x: 4, y: 2, w: w as number, h: h as number }];
        d.panes.comm.on = true;
        d.comm.folded = false;
        d.comm.listWidth = null;
        if (paper) {
          d.appearance.bg = '#f4ecd8';
          d.appearance.fg = '#000000';
        }
      }),
    [w, h, paper] as const,
  );
}

async function demo(page: Page, w = 90, h = 24, paper = false): Promise<void> {
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.goto(DEMO);
  await expect(page.locator('.wc-pane[data-pane="ui"] .wc-ui-row').filter({ hasText: 'Replay finished.' })).toHaveCount(1);
  await layout(page, w, h, paper);
  await expect(comm(page)).toHaveAttribute('data-active', '');
}

/** A directory that knows `rows` (name → kinds and token), as part E's would answer. */
const directory = (page: Page, rows: Record<string, { race: string | null; subrace: string | null; sex: string | null; token: string | null }>) =>
  page.evaluate((r) => {
    const looks = window.__wc!.app.looks!;
    looks.directory = { lookup: (n) => (n ? ((r as Record<string, never>)[n.toLowerCase()] ?? null) : null), refused: () => false };
    looks.directoryChanged();
  }, rows);

const choose = (page: Page, name: string, id: string) => page.evaluate(([n, i]) => window.__wc!.app.looks!.choose(n as string, { src: 'lib', id: i as string }), [name, id] as const);

/** Every picture in Comm is ready (a shared background: the library's, or the drawing once baked). */
const pictures = async (page: Page) => {
  await expect
    .poll(() =>
      comm(page).evaluate((c) => [...c.querySelectorAll<HTMLElement>('.wc-tkd.is-por, .wc-tkd.is-lib')].filter((d) => d.offsetParent !== null).every((d) => /\bwc-tkp-\d+/.test(d.className))),
    )
    .toBe(true);
  await page.waitForTimeout(300); // the library's pictures decode
};

const shot = async (page: Page, name: string) => {
  await pictures(page);
  await page.mouse.move(0, 0);
  await comm(page).screenshot({ path: `${IMG}/${name}.png` });
};

test('a chat shows the token when the look is known, the initial when not; the thread follows in place', async ({ page }) => {
  const errors = watchErrors(page);
  await demo(page);
  await expect(comm(page).locator('.wc-comm')).toHaveAttribute('data-mode', 'list');
  // Nothing known about Gibur or Dori: their initials; yourself (a Dúnadan) is known.
  await expect(entry(page, 'gibur').locator('.wc-cm-av')).toHaveText('G');
  await expect(entry(page, 'gibur').locator('.wc-cm-av .wc-tkd')).toHaveCount(0);
  await expect(entry(page, 'public').locator('.wc-cm-av svg')).toHaveCount(1);
  // Public: your own lines carry your look; Gibur's have none (no room taken).
  await expect(slots(page, 'self').first()).toBeVisible();
  await expect(slots(page, 'self').first()).toHaveAttribute('data-look', 'drawn:dunadan:male');
  await expect(slots(page, 'p:gibur')).toHaveCount(0);
  // The thread's text is unchanged by the slots (an image has no text).
  await expect(thread(page).locator('.wc-comm-msg').last()).toHaveText("You say 'ready when you are'");
  // The enemy and the NPC-less lines: no token.
  await expect(thread(page).locator('.wc-comm-msg', { hasText: 'Throzghul' }).locator('.wc-cm-tk:visible')).toHaveCount(0);
  // Mark the thread's rows: a look that becomes known must not rebuild them.
  await thread(page).locator('.wc-cm-item').evaluateAll((es) => es.forEach((e) => ((e as HTMLElement & { __mark?: number }).__mark = 1)));
  const items = await thread(page).locator('.wc-cm-item').count();

  // An assignment for Gibur: the chat's disc, his lines in Public.
  await choose(page, 'Gibur', 'dwarf-m-warrior');
  await expect(entry(page, 'gibur').locator('.wc-cm-av .wc-tkd')).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  // The picture is a shared background: one rule per picture, no <img> per disc.
  await expect(entry(page, 'gibur').locator('.wc-cm-av .wc-tkd')).toHaveClass(/\bwc-tkp-\d+/);
  expect(await entry(page, 'gibur').locator('.wc-cm-av .wc-tkd').evaluate((e) => getComputedStyle(e).backgroundImage)).toMatch(/\/tokens\/t\/dwarf-m-warrior\.webp/);
  await expect(comm(page).locator('img')).toHaveCount(0);
  await expect(slots(page, 'p:gibur').first()).toBeVisible();
  await expect(slots(page, 'p:gibur').first()).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  // The directory's row for Dori (a female dwarf, no token): the drawing.
  await directory(page, { dori: { race: 'dwarf', subrace: null, sex: 'female', token: null } });
  await expect(entry(page, 'dori').locator('.wc-cm-av .wc-tkd')).toHaveAttribute('data-look', 'drawn:dwarf:female');
  await expect(slots(page, 'p:dori').first()).toBeVisible();
  // Same rows, not rebuilt.
  expect(await thread(page).locator('.wc-cm-item').count()).toBe(items);
  expect(await thread(page).locator('.wc-cm-item').evaluateAll((es) => es.every((e) => (e as HTMLElement & { __mark?: number }).__mark === 1))).toBe(true);
  // A token is one text row: about the line's font size, and the line keeps its height.
  const size = await slots(page, 'self').first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(e).fontSize);
    return { w: r.width, fs };
  });
  expect(size.w).toBeGreaterThan(size.fs * 0.9);
  expect(size.w).toBeLessThan(size.fs * 1.3);
  await shot(page, '81-c-list');

  // A chat: the bubbles carry the token at their start, yours and theirs.
  await entry(page, 'gibur').click();
  await expect(thread(page).locator('.wc-cm-bb.is-them .wc-cm-tk:visible').first()).toBeVisible();
  await expect(thread(page).locator('.wc-cm-bb.is-me .wc-cm-tk:visible').first()).toBeVisible();
  await shot(page, '81-c-chat');

  // Back to automatic: the initial again.
  await page.evaluate(() => window.__wc!.app.looks!.choose('Gibur', { src: 'auto' }));
  await expect(entry(page, 'gibur').locator('.wc-cm-av')).toHaveText('G');
  await expect(thread(page).locator('.wc-cm-bb.is-them .wc-cm-tk:visible')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Group entry: the leader whole, smaller members, +n; joined and left carry the token', async ({ page }) => {
  const errors = watchErrors(page);
  await demo(page);
  await choose(page, 'Gibur', 'dwarf-m-warrior');
  await choose(page, 'Thorin', 'dwarf-m-warrior');
  await directory(page, { dori: { race: 'dwarf', subrace: null, sex: 'female', token: null }, ecthel: { race: 'elf', subrace: null, sex: 'male', token: null } });
  const grp = entry(page, 'group').locator('.wc-cm-av');
  // Not in a group yet: the icon.
  await emit(page, 'Group.Set', [you]);
  await expect(grp.locator('.wc-tkc')).toHaveCount(0);
  await expect(grp.locator('svg')).toHaveCount(1);
  // A group of six: yourself and five players; Gibur leads (a join line).
  await emit(page, 'Group.Set', [you, member(2, 'Gibur'), member(3, 'Dori'), member(4, 'Ecthel'), member(5, 'Lindir')]);
  await line(page, "You are now a member of Gibur's group.");
  await expect(grp.locator('.wc-tkc')).toHaveAttribute('data-n', '5');
  await expect(grp.locator('.wc-tkd.is-lead')).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  await expect(grp.locator('.wc-tkd.is-small')).toHaveCount(3);
  await expect(grp.locator('.wc-tkc-more')).toHaveText('+1');
  // The leader is drawn largest.
  // (Both from the page in one go: the cluster is made anew as its pictures come, and one that is gone measures 0.)
  const [big, small] = await page.evaluate((sel) => {
    const of = (s: string): number => document.querySelector(`${sel} ${s}`)!.getBoundingClientRect().width;
    return [of('.wc-tkd.is-lead'), of('.wc-tkd.is-small')] as const;
  }, '.wc-pane[data-pane="comm"] .wc-cm-ent[data-key="group"] .wc-cm-av');
  expect(small).toBeGreaterThan(0);
  expect(big).toBeGreaterThan(small * 1.5);
  // The leadership given to you: you lead the cluster.
  await line(page, 'Gibur transfers group leadership to you.');
  await expect(grp.locator('.wc-tkd.is-lead')).toHaveAttribute('data-look', 'drawn:dunadan:male');
  await line(page, 'You transfer group leadership to Gibur.');
  await expect(grp.locator('.wc-tkd.is-lead')).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  // Thorin joins (after the baseline: a "joined" note with his token), Lindir leaves.
  await emit(page, 'Group.Add', member(6, 'Thorin'));
  await emit(page, 'Group.Remove', 5);
  await expect(grp.locator('.wc-tkc')).toHaveAttribute('data-n', '5');
  await entry(page, 'group').click();
  const joined = thread(page).locator('.wc-cm-note', { hasText: 'Thorin joined the group' });
  await expect(joined.locator('.wc-cm-tk')).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  // Lindir's look is not known: no token by "left".
  await expect(thread(page).locator('.wc-cm-note', { hasText: 'Lindir left the group' }).locator('.wc-cm-tk:visible')).toHaveCount(0);
  // A group tell in Group: the sender's token.
  await emit(page, 'Comm.Channel.Text', { channel: 'tells', talker: 'Dori', 'talker-type': 'player', text: "Dori tells the group 'trolls at the ford'" });
  await expect(thread(page).locator('.wc-comm-msg', { hasText: 'trolls at the ford' }).locator('.wc-cm-tk')).toHaveAttribute('data-look', 'drawn:dwarf:female');
  await shot(page, '81-c-group');
  await entry(page, 'group').screenshot({ path: `${IMG}/81-c-group-cluster.png` });
  // The group is gone: the icon again.
  await emit(page, 'Group.Set', [you]);
  await expect(grp.locator('.wc-tkc')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the rail and the paper theme', async ({ page }) => {
  const errors = watchErrors(page);
  await demo(page, 40, 24, true);
  await expect(comm(page).locator('.wc-comm')).toHaveAttribute('data-mode', 'rail');
  await expect(comm(page).locator('.wc-comm')).toHaveAttribute('data-light', '');
  await choose(page, 'Gibur', 'dwarf-m-warrior');
  await directory(page, { dori: { race: 'dwarf', subrace: null, sex: 'female', token: null } });
  await emit(page, 'Group.Set', [you, member(2, 'Gibur'), member(3, 'Dori')]);
  await expect(entry(page, 'gibur').locator('.wc-cm-av .wc-tkd')).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  await expect(entry(page, 'group').locator('.wc-cm-av .wc-tkc')).toHaveAttribute('data-n', '3');
  await shot(page, '81-c-rail-paper');
  await layout(page, 90, 24, true);
  await expect(comm(page).locator('.wc-comm')).toHaveAttribute('data-mode', 'list');
  await shot(page, '81-c-list-paper');
  // Folded: the chip of an open chat shows the token too.
  await entry(page, 'gibur').click();
  await page.evaluate(() => window.__wc!.settings.update({ comm: { folded: true } }));
  await expect(comm(page).locator('.wc-cm-chip .wc-cm-av .wc-tkd')).toHaveAttribute('data-look', 'lib:dwarf-m-warrior');
  expect(errors).toEqual([]);
});
