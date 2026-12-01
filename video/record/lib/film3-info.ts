// Gittan's real `info` for film 3 (stage 91, owner round 1, items 8 and 13):
// the mocked MUME answers the client's hidden `info` poll (and its sex
// probe) as MUME would, with Gittan's values from the owner's runs of
// 2026-11-29 (`info`, `stat`, `info %b`, `info %B`; the files stay in
// ~/Downloads, only these values are kept here). So the Character card
// shows her OB, DB, PB and armour, and the Characters page her stats, age,
// purse and the rest, from the client's own parsing (src/gmcp/info-answer.ts).
//
// MUME prints an `info <text>` with each %code replaced; a plain `info` is
// the full sheet. The vitals answer `xxx` (no value), so the card keeps
// the run's GMCP vitals.
import type { WebSocketRoute } from '@playwright/test';
import { lineBytes } from '../../../scripts/lib/mume-feed.ts';

/** Gittan's shields: without spells, and with shield and armour on (her own run of 2026-11-29). */
export const SHIELDS = { plain: { ob: 50, db: 18, pb: 60, abs: 38 }, spelled: { ob: 50, db: 59, pb: 60, abs: 70 } } as const;

const ABIL = 'Str:10 Int:17 Wis:19 Dex:11 Con:14 Wil:13 Per:16';
const BASE = 'Str:10 Int:17 Wis:18 Dex:11 Con:10 Wil:12 Per:17';

function codes(sh: { ob: number; db: number; pb: number; abs: number }): Record<string, string> {
  return {
    '%l': '45',
    '%O': String(sh.ob),
    '%D': String(sh.db),
    '%k': String(sh.pb),
    '%A': String(sh.abs),
    '%S': '10',
    '%i': '17',
    '%w': '19',
    '%d': '11',
    '%o': '14',
    '%I': '13',
    '%p': '16',
    '%G': ABIL,
    '%a': '56',
    '%N': '8',
    '%n': '2',
    '%h': 'three feet one',
    '%W': 'four stone and thirteen pounds',
    '%C': 'seventy-six pounds',
    '%F': 'Heavy, but we will manage...',
    '%q': 'You must have been sent to Arda to free it from the sorrows that weigh upon it.',
    '%c': 'Bree, Fornost, the Grey Havens, Rivendell, and the Shire',
    '%r': '41 gold coins, 12 silver pennies, and 54 copper pennies',
    '%K': 'spread throughout Arda (12)',
    '%v': '35',
    '%H': '-5',
    '%s': '-20',
    '%y': '204',
    '%z': 'xxx',
    '%Z': 'xxx',
    '%e': 'xxx',
    '%E': 'xxx',
    '%j': 'xxx',
    '%J': 'xxx',
    '%B': BASE,
    '%b': BASE,
    '%P': '450',
    '%f': '',
  };
}

/** Her plain `info` sheet (the 2026-11-29 run's). */
const SHEET = (sh: { ob: number; db: number; pb: number; abs: number }): string[] => [
  'You are a female Fallohide.',
  'You are 56 years, 8 months, and 2 days old.',
  'You have played 18 days and 18 hours (real time). Session: 1 sec.',
  'This ranks you as Gittan Underfoot, Archmage of Dwalin (level 45).',
  'You are three feet one and weigh four stone and thirteen pounds.',
  'Perception: vision 35, hearing -5, smell -20. Alertness: normal.',
  'You must have been sent to Arda to free it from the sorrows that weigh upon it.',
  'You are welcome in Bree, Fornost, the Grey Havens, Rivendell, and the Shire.',
  'Your equipment weighs seventy-six pounds. Heavy, but we will manage...',
  `Your base abilities are: ${ABIL}.`,
  `Offensive Bonus: ${sh.ob}%, Dodging Bonus: ${sh.db}%, Parrying Bonus: ${sh.pb}%.`,
  `Your armour provides an average protection of ${sh.abs}%.`,
  'Your mood is wimpy. You will flee if your hit points go below 204.',
  'You have 41 gold coins, 12 silver pennies, and 54 copper pennies.',
  'You are speaking Westron.',
];

/**
 * An answerer for the client's lines: call `line(text, ws)` with each line
 * the client sends; it answers `info …` lines and ignores the rest.
 * `spelled(true)` switches to the shields with her spells on.
 */
export function infoResponder(prompt = '*# R Mana:Burning>') {
  let sh: { ob: number; db: number; pb: number; abs: number } = SHIELDS.plain;
  return {
    spelled(on: boolean): void {
      sh = on ? SHIELDS.spelled : SHIELDS.plain;
    },
    line(text: string, ws: WebSocketRoute): boolean {
      const t = text.replace(/\r$/, '');
      if (process.env.FILM3_DEBUG) console.log(`  client: ${JSON.stringify(t.slice(0, 80))}`);
      if (t !== 'info' && !t.startsWith('info ')) return false;
      const c = codes(sh);
      const out = t === 'info' ? SHEET(sh) : [t.slice(5).replace(/%[A-Za-z]/g, (k) => c[k] ?? k)];
      ws.send(Buffer.concat([...out.map(lineBytes), lineBytes(''), lineBytes(prompt)]));
      return true;
    },
  };
}

/**
 * Gittan's `info` applied as a poll answer through the dev hook
 * (`__wc.app.game.applyPoll`, as the weather's `__weather.jump`): the
 * film's mocked socket sends no XML prompts, so the client never sends its
 * hidden poll, and `infoResponder` has nothing to answer. The values are
 * the same real ones.
 */
export async function applyGittanInfo(page: import('@playwright/test').Page, spelled = false): Promise<void> {
  const sh = spelled ? SHIELDS.spelled : SHIELDS.plain;
  await page.evaluate((sh) => {
    const ab = (s: string) => Object.fromEntries(s.split(' ').map((p) => [p.split(':')[0]!.toLowerCase(), Number(p.split(':')[1])])) as Record<string, number>;
    const cur = ab('Str:10 Int:17 Wis:19 Dex:11 Con:14 Wil:13 Per:16');
    const base = ab('Str:10 Int:17 Wis:18 Dex:11 Con:10 Wil:12 Per:17');
    const abilities = Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, { current: v, unaffected: v, delta: 0 }]));
    const info = {
      level: 45, ...sh, abilities,
      years: 56, months: 8, days: 2,
      height: { feet: 3, inches: 1 }, weight: { stone: 4, pounds: 13 }, carrying: 76,
      load: 'Heavy, but we will manage...',
      alignment: 'must have been sent to Arda to free it from the sorrows that weigh upon it',
      citizen: 'Bree, Fornost, the Grey Havens, Rivendell, and the Shire',
      purse: { gold: 41, silver: 12, copper: 54 },
      warFame: { word: 'spread throughout Arda', points: 12 },
      vision: 35, hearing: -5, smell: -20, wimpy: 204,
    };
    const vitals = { hp: null, maxhp: null, mana: null, maxmana: null, mp: null, maxmp: null };
    const game = (window as unknown as { __wc: { app: { game: { applyPoll(a: unknown, m: number | null): void; applySex(s: string): void; char: { vitalsMark(): number | null } } } } }).__wc.app.game;
    game.applySex('female');
    game.applyPoll({ info, vitals, affects: null, login: { base, rerolled: base, playedHours: 450 } }, game.char.vitalsMark());
  }, sh);
}
