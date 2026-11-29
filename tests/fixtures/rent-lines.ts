// The rent lines as MUME printed them (stage 84 part A, ADR 0180 addendum
// "The rent lines"): every rent and offer in Cockpit's session logs
// (/home/ole/MUME/data/runs, read only) and the WebCockpit run logs in the
// owner's Downloads, copied with their colour where the log had it. Used by
// tests/unit/character-record.test.ts and the stage 84 e2e.
//
// Not seen in any log: a keeper's answer when the money does not last a
// day (`help rent` names confiscation, not the line), a receptionist, and
// an inn that refuses a high-level character. Their lines are not guessed.

/** Coins, as the record keeps them. */
export interface Purse {
  gold: number;
  silver: number;
  copper: number;
}

const G = (n: number): string => `\x1b[32m${n}\x1b[0m`;

export interface RentSample {
  /** Where it was seen. */
  from: string;
  /** The lines from the cost line on, as printed (a prompt ends the pulse). */
  lines: string[];
  /** What was rented, or null for an offer (nothing rented). */
  rent: { perDay: Purse; lasts?: string; camp?: true; keeper: string | null } | null;
}

export const RENT_SAMPLES: readonly RentSample[] = [
  {
    from: 'Rasta 2026-11-29 (WebCockpit), Takhr at the Orc Sleeping Warrens: three coins, a say between, money for months',
    lines: [
      `\x1b[32mTakhr the orkish warden tells you 'It will cost you ${G(16)} gold coins, ${G(5)} silver pennies, and ${G(50)} copper pennies per day.'\x1b[0m`,
      'You have enough money for ten months.',
      "\x1b[36mTakhr the orkish warden says 'Mighty warlord, your private niche is ready.' in Orkish.\x1b[0m",
      'Takhr the orkish warden stores your equipment in a private niche.',
      'Takhr the orkish warden helps you into your niche and locks it with the padlock.',
    ],
    rent: { perDay: { gold: 16, silver: 5, copper: 50 }, lasts: 'ten months', keeper: 'Takhr the orkish warden' },
  },
  {
    from: 'Rasta 2026-09-27 (Cockpit), Takhr: gold and copper only, money for years',
    lines: [
      "Takhr the orkish warden tells you 'It will cost you 18 gold coins and 74 copper pennies per day.'",
      'You have enough money for at least nineteen years!',
      'Takhr the orkish warden stores your equipment in a private niche.',
    ],
    rent: { perDay: { gold: 18, silver: 0, copper: 74 }, lasts: 'at least nineteen years', keeper: 'Takhr the orkish warden' },
  },
  {
    from: 'Rasta 2026-09-29 (Cockpit), a crouched orc: a safe and a chamber',
    lines: [
      "A crouched orc tells you 'It will cost you 22 gold coins, 17 silver pennies, and 71 copper pennies per day.'",
      'You have enough money for at least eight years!',
      'A crouched orc stores your stuff in the safe, and helps you into your chamber.',
    ],
    rent: { perDay: { gold: 22, silver: 17, copper: 71 }, lasts: 'at least eight years', keeper: 'A crouched orc' },
  },
  {
    from: 'Gittan 2026-10-03 (Cockpit), an elven innkeeper: silver and copper',
    lines: [
      "An elven innkeeper tells you 'It will cost you 16 silver pennies and 10 copper pennies per day.'",
      'You have enough money for at least twelve years!',
      'An elven innkeeper stores your stuff in the safe, and helps you into your chamber.',
    ],
    rent: { perDay: { gold: 0, silver: 16, copper: 10 }, lasts: 'at least twelve years', keeper: 'An elven innkeeper' },
  },
  {
    from: 'Dubb 2026-11-25 (WebCockpit), the steward (bold in the GMCP copy)',
    lines: [
      "The steward tells you 'It will cost you 2 silver pennies and 72 copper pennies per day.'",
      'You have enough money for at least nine years!',
      'The steward stores your stuff in the safe, and helps you into your chamber.',
    ],
    rent: { perDay: { gold: 0, silver: 2, copper: 72 }, lasts: 'at least nine years', keeper: 'The steward' },
  },
  {
    from: 'Melker 2026-11-25 (WebCockpit) and 2026-09-25 (Cockpit): a camp of your own',
    lines: [
      'You put some wood in the fire.',
      'Renting will cost you no money per day.',
      'You will be able to rent for a very long time.',
      '',
      'You finish building your camp and crawl into your tent to rest.',
    ],
    rent: { perDay: { gold: 0, silver: 0, copper: 0 }, lasts: 'a very long time', camp: true, keeper: null },
  },
  {
    from: 'Rasta 2026-09-27 (Cockpit), `offer`: the quote alone, then the prompt',
    lines: ["Takhr the orkish warden tells you 'It will cost you 18 gold coins and 80 copper pennies per day.'", 'You have enough money for at least nineteen years!'],
    rent: null,
  },
];

/** Lines that look like a price and are none (a shop's, Rasta 2026-09-26 and 2026-11-22). */
export const NOT_RENT_LINES: readonly string[] = [
  "Kormock the orkish armourer tells you 'It would cost you 184 gold and ten silver.'",
  "Gruksh the Butcher tells you 'It would cost you two silver and eighty-five copper.'",
  // A player can tell you the words, but no keeper then stores your things.
  "Bubba tells you 'It will cost you 1 gold coin per day.'",
];
