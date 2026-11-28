// Shared helpers for the capture scripts: a populated app page on a mocked MUME socket.
import { chromium } from '@playwright/test';
import { gameFeed, gmcpBytes, live, pinGameMoment, sleep } from '../../../../../scripts/lib/mume-feed.ts';

export { sleep };
export const BASE = `http://localhost:${process.env.WC_CAPTURE_PORT ?? 5391}`;
export const SCRIPT_PANES = ['almanac/main', 'mercenaries/main', 'keymanager/keys', 'mapsearch/main', 'killcounter/main'];

/** The floating pane of the scene: a user script's small pane (as scripts/screenshots.ts KILL_COUNTER). */
const KILLS = `-- @name     killcounter
-- @summary  Counts your kills, in a small pane
-- @api      1

local pane = createPane{id = "main", title = "Kills", dock = "right", rows = 5, cols = 30}
pane:clear()
pane:setLine(1, " Kills: <yellow>7<reset>")
pane:setLine(2, " Last:  a half-orc ruffian")
pane:setLine(3, " <@label>Bree, Hill Road")
pane:setLine(5, " <@mid>since 14:02")
`;

const VITALS = {
  hp: 158, maxhp: 172, 'hp-string': 'Fine', mana: 31, maxmana: 40, 'mana-string': 'Burning', mp: 96, maxmp: 131, 'mp-string': 'Rested',
  xp: 5_770_000, tp: 41_500, mood: 'brave', 'spell-effort': 'normal', alertness: 'normal', carrying: 'light', position: 'standing', sneak: null, ride: null,
};

/** A page in the game (Rasta, mid fight), Character on, the bundled script panes running, weather off. */
export async function openApp(scale = 1) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: scale, baseURL: BASE });
  await pinGameMoment(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn('page error', e.message));
  await live(page, [...gameFeed('mid'), { out: gmcpBytes(`Char.Vitals ${JSON.stringify(VITALS)}`) }], async (page) => {
    await page.evaluate(async (src) => {
      const wc = window.__wc;
      wc.settings.update((d) => { d.panes.character.on = true; d.weather.enabled = false; });
      const lib = wc.shell.scripts;
      await lib.init();
      for (const n of ['almanac', 'mercenaries', 'keymanager', 'mapsearch']) await lib.setEnabled(n, true);
      await lib.create('killcounter', src);
      await lib.setEnabled('killcounter', true);
    }, KILLS);
  });
  await sleep(1200);
  return { browser, page };
}

/**
 * Sets the layout: `c.right` = { char, map, lanes, comm, group, timers } (rows; group/timers lane sizes),
 * `c.all` adds the left, top and bottom docks. Script panes are off without `c.all`.
 */
export async function setLayout(page, c) {
  await page.evaluate(({ c, SCRIPT_PANES }) => {
    window.__wc.settings.update((d) => {
      const r = c.right;
      const empty = () => ({ lanes: [], head: [], tail: [] });
      const L = { docks: { left: empty(), right: empty(), top: empty(), bottom: empty() }, floating: [] };
      L.docks.right = {
        lanes: [{ size: r.group, panes: [{ id: 'group', desired: r.lanes }] }, { size: r.timers, panes: [{ id: 'timers', desired: r.lanes }] }],
        head: [...(r.char ? [{ id: 'character', desired: r.char }] : []), { id: 'map', desired: r.map }],
        tail: [{ id: 'comm', desired: r.comm }],
      };
      d.panes.character.on = !!r.char;
      const off = [];
      if (!r.char) off.push('character');
      if (c.all) {
        const a = c.all;
        L.docks.left = { lanes: [{ size: a.left, panes: [{ id: 'almanac/main', desired: a.almanac }, { id: 'mercenaries/main', desired: a.merc }] }], head: [], tail: [] };
        L.docks.top = { lanes: [{ size: a.top, panes: [{ id: 'keymanager/keys', desired: 200 }] }], head: [], tail: [] };
        L.docks.bottom = { lanes: [{ size: a.bottom, panes: [{ id: 'statistics', desired: a.stats }, { id: 'mapsearch/main', desired: a.search }] }], head: [], tail: [] };
      } else off.push(...SCRIPT_PANES, 'statistics');
      if (c.float) L.floating.push(c.float);
      const placed = new Set([...Object.values(L.docks).flatMap((k) => [...k.head, ...k.tail, ...k.lanes.flatMap((l) => l.panes)]), ...L.floating].map((p) => p.id));
      for (const id of [...SCRIPT_PANES, 'statistics']) {
        d.panes[id] = { on: placed.has(id), color: d.panes[id]?.color ?? 'black', border: true, glass: true };
        if (!placed.has(id)) L.floating.push({ id, x: 2, y: 2, w: 40, h: 12 });
      }
      for (const id of off) if (!L.floating.some((f) => f.id === id) && ![...SCRIPT_PANES, 'statistics'].includes(id)) L.floating.push({ id, x: 2, y: 2, w: 40, h: 12 });
      L.floating.push({ id: 'ui', x: 2, y: 2, w: 30, h: 8 });
      d.panes.ui.on = false;
      d.layout = L;
    });
  }, { c, SCRIPT_PANES });
  await sleep(900);
}

/** Every shown pane: id, class, rect and content size in cells. */
export function paneReport(page) {
  return page.evaluate(() => {
    const ck = document.querySelector('.wc-cockpit');
    const cw = parseFloat(getComputedStyle(ck).getPropertyValue('--cell-w')), ch = parseFloat(getComputedStyle(ck).getPropertyValue('--cell-h'));
    return [...ck.querySelectorAll(':scope > .wc-pane:not([hidden])')].map((p) => {
      const c = p.querySelector(':scope > .wc-pane-content');
      return `${p.dataset.pane.padEnd(18)} pane ${p.offsetLeft / cw},${p.offsetTop / ch} ${p.offsetWidth / cw}x${p.offsetHeight / ch}  content ${c.offsetWidth / cw}x${c.offsetHeight / ch}  html ${c.innerHTML.length}`;
    }).join('\n') + `\ninput ${document.querySelector('.wc-input-slot').getAttribute('style')}\ngame ${document.querySelector('.wc-game').getAttribute('style')}`;
  });
}
