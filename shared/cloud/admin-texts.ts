// What the admin page says about every server flag and every limit (stage
// 105, ADR 0209): the names, the groups and the texts of the info boxes. In
// a file of its own beside the contract, for the Worker's admin page only:
// nothing under src/ may import it, so that the client's bundle does not
// carry it (tests/unit/admin-texts.test.ts looks).
//
// Keyed by `FlagName` and by the fields of `AccountLimits`: a new flag or
// limit without its texts does not compile. When a flag's effect changes in
// the code, its text here changes with it.
import type { AccountLimits, FlagName } from './api.ts';

export const FLAG_GROUPS = ['Accounts', 'Community', 'In the game', 'Site'] as const;

export interface FlagText {
  name: string;
  /** One line under the name. */
  line: string;
  group: (typeof FLAG_GROUPS)[number];
  /** Without every one of these on, the flag has no effect that a player could notice. */
  needs: readonly FlagName[];
  /** For a flag that still does something without them, unseen by players: the info box's words after "… is off now, so". */
  unseen?: string;
  /** A flag that only a part of this one needs, and which part. */
  partly?: { flag: FlagName; what: string };
  /** What turning it off costs: 0 players hardly notice, 1 a part of the site goes, 2 much stops or something can be lost. From 1 the page asks first. */
  risk: 0 | 1 | 2;
  on: string;
  off: string;
  /** What happens to what is stored while it is off. */
  stored: string;
  /** What happens when it is turned on again. */
  back: string;
  /** What to look out for; '' for nothing. */
  danger: string;
}

/** In the order the page lists them (by group). */
export const FLAG_TEXTS: Record<FlagName, FlagText> = {
  accounts: {
    name: 'Accounts',
    line: 'Creating an account and logging in',
    group: 'Accounts',
    needs: [],
    risk: 2,
    on: 'Players can create an account, log in, and use everything that needs one.',
    off: 'Nobody can create an account, log in, log out, change a password or delete their account. Sync, cloud logs, publishing, voting, comments, notes, reports and own images stop too. The game still works, and shared links and the Community can still be read.',
    stored: 'All kept. A logged-in player goes on with the copy on their device.',
    back: 'Everything resumes, and devices sync what changed meanwhile.',
    danger: 'Stops a lot for everyone. Only for an emergency.',
  },
  sync: {
    name: 'Sync',
    line: 'Settings, profiles and scripts follow the account',
    group: 'Accounts',
    needs: ['accounts'],
    risk: 2,
    on: 'Settings, profiles, scripts and the like follow the account between devices.',
    off: 'Changes stay on the device, and logs are no longer uploaded.',
    stored: 'Kept on the server and on the devices.',
    back: 'Devices sync at their next page load.',
    danger: 'A player who logs out meanwhile can lose changes not yet synced. An account created meanwhile does not get the device’s content moved in.',
  },
  runs: {
    name: 'Saved logs in the cloud',
    line: 'Saved logs are uploaded to the account',
    group: 'Accounts',
    needs: ['accounts', 'sync'],
    risk: 1,
    on: 'Logs a player saves are uploaded and can be opened on other devices.',
    off: 'Logs are saved on the device only. A log that is only in the cloud cannot be opened.',
    stored: 'All kept.',
    back: 'Waiting logs are uploaded.',
    danger: 'An account created meanwhile does not get the device’s logs moved in.',
  },
  share: {
    name: 'Share links',
    line: 'Publishing logs and watching them by link',
    group: 'Community',
    needs: [],
    partly: { flag: 'accounts', what: 'Publishing and reporting need it; watching does not.' },
    risk: 2,
    on: 'A logged-in player can publish a log, and anyone with the link can watch it.',
    off: 'Every shared link stops working, also links already posted elsewhere. Reports cannot be sent, and the Community and Random Runes close. You can still watch logs from this page.',
    stored: 'All kept.',
    back: 'All links work again.',
    danger: 'Breaks links people have already spread.',
  },
  gallery: {
    name: 'Community and Hall of Fame',
    line: 'The Community page, stars and comments',
    group: 'Community',
    needs: ['share'],
    partly: { flag: 'accounts', what: 'Listing, voting and commenting need it; reading does not.' },
    risk: 1,
    on: 'The Community page, the Hall of Fame, stars and comments are open. Reading needs no account.',
    off: 'The page and its entry on the start page are gone. No stars, comments or new listings, and Random Runes closes too. Plain links still work.',
    stored: 'All kept.',
    back: 'Everything shows again as before.',
    danger: '',
  },
  runes: {
    name: 'Random Runes',
    line: 'The notice board on the Community page',
    group: 'Community',
    needs: ['share', 'gallery'],
    partly: { flag: 'accounts', what: 'Writing a note needs it; reading does not.' },
    risk: 0,
    on: 'Everyone can read the board, and logged-in players can write on it, up to the limit of notes a day.',
    off: 'The board is hidden, and notes can be neither written nor reported. The rest of the Community is unaffected.',
    stored: 'Notes are kept.',
    back: 'The notes show again.',
    danger: '',
  },
  mume: {
    name: 'MUME boxes',
    line: 'War news and player count on the Community page',
    group: 'Community',
    needs: ['share', 'gallery'],
    unseen: 'players see nothing of the boxes, but the server still asks mume.org',
    risk: 0,
    on: 'Every 15 minutes the server reads the war page on mume.org and asks MUME for its number of players, also while the Community is off. The Community page shows both.',
    off: 'The server stops contacting MUME and the boxes go away.',
    stored: 'Only the latest answer.',
    back: 'May show old figures until the next reading, at most about 15 minutes.',
    danger: '',
  },
  discord: {
    name: 'Discord posts',
    line: 'New Hall of Fame logs are posted to Discord',
    group: 'Community',
    needs: ['share', 'gallery'],
    risk: 1,
    on: 'A log newly listed in the Hall of Fame is posted to Discord within a few minutes. Only on a server that has the Discord address; staging has none.',
    off: 'Nothing is posted. Posts of logs that are removed, hidden or taken off the list are still deleted.',
    stored: 'Posts already made stay in Discord.',
    back: 'Only logs listed from then on are posted.',
    danger: 'Logs listed while it is off are never posted.',
  },
  looks: {
    name: 'Shared looks',
    line: 'Players see each other’s race, sex and picture',
    group: 'In the game',
    needs: [],
    partly: { flag: 'accounts', what: 'A picture of one’s own needs it; the rest does not.' },
    risk: 0,
    on: 'A player’s client shares their character’s race, subrace, sex and picture with others who play with the client. Each player can turn it off.',
    off: 'Nothing is sent or asked for, and others show the standard picture, at the latest when their page is loaded again.',
    stored: 'Kept, but a character not reported for 180 days is removed, also while this is off.',
    back: 'Clients report again as they play.',
    danger: '',
  },
  stats: {
    name: 'Usage counting',
    line: 'Counts devices online and time played',
    group: 'Site',
    needs: [],
    risk: 0,
    on: 'Each page in use, and the desktop app, tells the server every 5 minutes that it is open, and whether it shows the start page, the game or a replay. No name is sent. This is where Online, Devices and Play time come from.',
    off: 'Nothing is counted and those figures fall to 0. Players notice nothing.',
    stored: 'The figures of earlier days are kept.',
    back: 'Counting resumes. The gap can never be filled.',
    danger: '',
  },
};

/** How fast a switch is felt (the server's cache of 30 s, `/api/config`'s of 60 s, read once per page load). */
export const FLAGS_NOTE = 'The server follows within 30 seconds. Players see the change when they next load the page or start the desktop app, from about a minute and a half after the switch.';

export const LIMIT_GROUPS = ['Account', 'Saved logs', 'Publishing', 'Community', 'Images'] as const;

export interface LimitText {
  name: string;
  group: (typeof LIMIT_GROUPS)[number];
  /** What a player meets at the limit. */
  help: string;
}

/** In the order the page lists them (by group). */
export const LIMIT_TEXTS: Record<keyof AccountLimits, LimitText> = {
  items: { name: 'Synced items', group: 'Account', help: 'More items stay on the player’s device. The Account page says “Cloud storage full”.' },
  itemBytes: { name: 'Synced items, total size', group: 'Account', help: 'What does not fit stays on the player’s device. The Account page says “Cloud storage full”.' },
  itemMaxBytes: { name: 'Largest synced item', group: 'Account', help: 'The item stays on the player’s device.' },
  runBytes: { name: 'Saved logs, total size', group: 'Saved logs', help: 'The player reads “Your cloud storage is full”, and the log is kept on the device.' },
  runMaxBytes: { name: 'Largest saved log', group: 'Saved logs', help: 'The player reads that the log is too large for the cloud, and it is kept on the device.' },
  sharedRuns: { name: 'Published logs', group: 'Publishing', help: 'The player must remove one to publish another.' },
  payloadMaxBytes: { name: 'Largest published log', group: 'Publishing', help: 'The player is asked to leave out more of the log.' },
  listingsPerDay: { name: 'Hall of Fame listings a day', group: 'Publishing', help: 'The player is told to list it tomorrow. Only a log’s first listing counts. A day is a UTC day.' },
  commentsPerHour: { name: 'Comments an hour', group: 'Community', help: 'The player is told to try again later. Deleted comments count.' },
  votesPerHour: { name: 'Votes an hour', group: 'Community', help: 'The player is told to try again later. A changed vote counts.' },
  notesPerDay: { name: 'Random Runes notes a day', group: 'Community', help: 'The field closes until midnight UTC. It says how many notes a day there are.' },
  lookImages: { name: 'Own images', group: 'Images', help: 'The image stays on the player’s device, with a line that says why.' },
  lookImageMaxBytes: { name: 'Largest own image', group: 'Images', help: 'The image stays on the player’s device. Seldom met: the client shrinks images first.' },
  lookBytes: { name: 'Own images, total size', group: 'Images', help: 'The image stays on the player’s device, with a line that says why.' },
};

export const LIMITS_NOTE = 'These apply to every account without a limit of its own. Lowering one deletes nothing.';
