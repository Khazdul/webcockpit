/* Example data for the five admin mockups (stage 105). Nothing here is real.
 * The flag and limit texts come from notes/research/stage105-admin-audit.md. */
(function () {
  const H = 3600e3, D = 24 * H, MB = 1048576;
  const NOW = Date.UTC(2026, 11, 16, 20, 40);
  const days = (f) => Array.from({ length: 30 }, (_, i) => ({ t: NOW - (29 - i) * D, v: Math.max(0, Math.round(f(i, (NOW / D - 29 + i) % 7 < 2 ? 1.25 : 1))) }));
  const wob = (i, a) => Math.sin(i * 1.7) * a + Math.sin(i * 0.6 + 1) * a * 0.7;
  window.ADMIN = {
    now: NOW, env: 'production', version: '0.33.1',
    online: { total: 7, playing: 5, start: 2, replay: 0 },
    today: { devices: 49, newDevices: 4, peakOnline: 11, peakPlaying: 8, playHours: 21 },
    devices7: 89, devices30: 149,
    // Online and playing, the last 24 hours, every half hour.
    online24: Array.from({ length: 49 }, (_, i) => { const v = Math.max(1, Math.round(5 + 4 * Math.sin((i - 20) / 8) + wob(i, 0.9))); return { t: NOW - (48 - i) * H / 2, online: v, playing: Math.max(0, v - 1 - (i % 3 === 0 ? 1 : 0)) }; }),
    /** 30 days each; the last is today so far. unit: n | h | b */
    series: {
      devices: { title: 'Devices a day', unit: 'n', help: 'Different browsers seen that day.', points: days((i, w) => (30 + i * 0.5 + wob(i, 3)) * w) },
      newDevices: { title: 'New devices a day', unit: 'n', help: 'Browsers not seen in the 35 days before. A cleared browser counts as new.', points: days((i) => 4 + wob(i, 1.6)) },
      newAccounts: { title: 'New accounts a day', unit: 'n', help: 'Accounts created that day.', points: days((i) => 1.2 + wob(i, 1)) },
      playHours: { title: 'Play time a day (estimate)', unit: 'h', help: 'Time in the game on all devices, estimated from a sign of life every 5 minutes.', points: days((i, w) => (17 + i * 0.2 + wob(i, 2.5)) * w) },
      storage: { title: 'Storage in total', unit: 'b', help: 'Everything accounts store, at the end of each day.', points: days((i) => (310 + i * 4.2) * MB) },
      newLinks: { title: 'New links a day', unit: 'n', help: 'Logs published that day, with a link only or listed.', points: days((i) => 2.5 + wob(i, 1.6)) },
      listed: { title: 'Added to the Hall of Fame a day', unit: 'n', help: 'Logs listed for the first time that day.', points: days((i) => 1 + wob(i, 0.8)) },
      views: { title: 'Views a day', unit: 'n', help: 'Published logs opened, at most once per viewer, log and day.', points: days((i, w) => (34 + i * 0.6 + wob(i, 7)) * w) },
      votes: { title: 'Votes a day', unit: 'n', help: 'Votes given or changed that day.', points: days((i) => 6 + wob(i, 3)) },
      comments: { title: 'Comments a day', unit: 'n', help: 'Comments written that day.', points: days((i) => 2.4 + wob(i, 1.6)) },
      reports: { title: 'Reports a day', unit: 'n', help: 'Reports sent that day.', points: days((i) => (i % 9 === 4 ? 2 : i === 29 ? 3 : 0)) },
    },
    splits: {
      type: { title: 'Device types', rows: [['Desktop', 71], ['Phone', 22], ['Tablet', 7]] },
      browser: { title: 'Browsers', rows: [['Chrome', 46], ['Firefox', 31], ['Safari', 17], ['Edge', 6]] },
      version: { title: 'Client versions', rows: [['0.33.1', 64], ['0.33.0', 24], ['0.32.1', 9], ['Older', 3]] },
    },
    storage: { total: 436 * MB, parts: [['Saved logs', 342 * MB], ['Published logs', 71 * MB], ['Synced items', 19 * MB], ['Own images', 4 * MB]], included: 10e9 },
    sharing: { published: 40, listed: 23, hidden: 2, votes: 312, comments: 87, notes: 19 },
    reports: [
      { id: 'r1', kind: 'Log', title: 'Trolls at the Ford', by: 'loud_orc', state: 'hidden', why: 'Hidden after 5 reports', count: 5, reasons: [['Harassment', 4], ['Other', 1]], newest: NOW - 2 * H, quote: 'He calls my character names through the whole log.', meta: 'Published 14 Dec, 1.2 MB, 61 views', created: NOW - 2 * D },
      { id: 'r2', kind: 'Comment', title: 'on “Moria in the dark”', by: 'tarn', state: 'shown', why: 'Still shown', count: 2, reasons: [['Real-life information about someone', 2]], newest: NOW - 5 * H, text: 'Everyone knows he works at the library in [town], go say hi', quote: 'This is about me in real life.', meta: 'Written 16 Dec', created: NOW - 7 * H },
      { id: 'r3', kind: 'Note', title: 'on Random Runes', by: 'bree_walker', state: 'shown', why: 'Still shown', count: 1, reasons: [["Breaks MUME's rules", 1]], newest: NOW - 26 * H, text: 'Selling a key to the old tower, mail me', quote: '', meta: 'Written 15 Dec', created: NOW - 30 * H },
    ],
    hidden: [
      { id: 'h1', kind: 'Log', title: 'Warg hunt gone wrong', by: 'moria-runner', when: NOW - 9 * D, who: 'Hidden by you', note: 'asked for by the player' },
      { id: 'h2', kind: 'Comment', title: 'on “Bree at night”', by: 'loud_orc', when: NOW - 12 * D, who: 'Hidden after 5 reports', note: '' },
    ],
    reasonsHelp: 'Five reports from different accounts, each at least 7 days old, hide a thing until you decide.',
    accounts: [
      { name: 'moria-runner', state: 'active', created: NOW - 31 * D, seen: 0, items: 204, saved: 27, published: 15, bytes: 180 * MB, logins: 2, ownLimits: true },
      { name: 'bree_walker', state: 'active', created: NOW - 29 * D, seen: 0, items: 96, saved: 11, published: 6, bytes: 44 * MB, logins: 3, ownLimits: false },
      { name: 'tarn', state: 'active', created: NOW - 24 * D, seen: 1, items: 141, saved: 19, published: 9, bytes: 46 * MB, logins: 1, ownLimits: false },
      { name: 'loud_orc', state: 'suspended', created: NOW - 20 * D, seen: 2, items: 33, saved: 4, published: 3, bytes: 28 * MB, logins: 1, ownLimits: false },
      { name: 'grey_pilgrim', state: 'active', created: NOW - 18 * D, seen: 4, items: 310, saved: 8, published: 4, bytes: 41 * MB, logins: 2, ownLimits: false },
      { name: 'stonefoot', state: 'active', created: NOW - 11 * D, seen: 6, items: 58, saved: 6, published: 2, bytes: 31 * MB, logins: 1, ownLimits: false },
      { name: 'nimloth', state: 'active', created: NOW - 3 * D, seen: 0, items: 22, saved: 2, published: 1, bytes: 16 * MB, logins: 1, ownLimits: false },
    ],
    /** One account's page (moria-runner; use it for any account). used/limit in the unit. */
    account: {
      use: [['Saved logs', 172, 200, 'MB'], ['Synced items', 204, 2000, ''], ['Published logs', 15, 150, ''], ['Own images', 3, 50, '']],
      community: [['In the Hall of Fame', 9], ['Votes given', 41], ['Comments', 12], ['Notes', 3], ['Reports made', 1], ['Open reports on it', 0]],
    },
    /** key, name, one line, on, default (what the release ships), risk 0–2, needs, on/off/stored/back/danger for the info box */
    flags: [
      { key: 'accounts', group: 'Accounts', name: 'Accounts', line: 'Creating an account and logging in', on: true, def: true, risk: 2, needs: [],
        whenOn: 'Players can create an account, log in, and use everything that needs one.',
        whenOff: 'Nobody can create an account, log in, log out, change a password or delete their account. Sync, cloud logs, publishing, voting, comments, notes and reports stop too. The game still works, and shared links and the Community can still be read.',
        stored: 'All kept.', back: 'Everything resumes, and devices sync what changed meanwhile.', danger: 'Stops a lot for everyone. Only for an emergency.' },
      { key: 'sync', group: 'Accounts', name: 'Sync', line: 'Settings, profiles and scripts follow the account', on: true, def: true, risk: 2, needs: ['accounts'],
        whenOn: 'Settings, profiles, scripts and the like follow the account between devices.',
        whenOff: 'Changes stay on the device, and logs are no longer uploaded.',
        stored: 'Kept on the server and on the devices.', back: 'Devices sync at their next page load.', danger: 'A player who logs out meanwhile can lose changes not yet synced. An account created meanwhile does not get the device’s content moved in.' },
      { key: 'runs', group: 'Accounts', name: 'Saved logs in the cloud', line: 'Saved logs are uploaded to the account', on: true, def: true, risk: 1, needs: ['accounts', 'sync'],
        whenOn: 'Logs a player saves are uploaded and can be opened on other devices.',
        whenOff: 'Logs are saved on the device only. A log that is only in the cloud cannot be opened.',
        stored: 'All kept.', back: 'Waiting logs are uploaded.', danger: 'An account created meanwhile does not get the device’s logs moved in.' },
      { key: 'share', group: 'Community', name: 'Share links', line: 'Publishing logs and watching them by link', on: true, def: true, risk: 2, needs: ['accounts'],
        whenOn: 'A logged-in player can publish a log, and anyone with the link can watch it.',
        whenOff: 'Every shared link stops working, also links already posted elsewhere. Reports cannot be sent, and the Community and Random Runes close.',
        stored: 'All kept.', back: 'All links work again.', danger: 'Breaks links people have already spread.' },
      { key: 'gallery', group: 'Community', name: 'Community and Hall of Fame', line: 'The Community page, stars and comments', on: true, def: false, risk: 1, needs: ['share'],
        whenOn: 'The Community page, the Hall of Fame, stars and comments are open. Reading needs no account.',
        whenOff: 'The page and its entry on the start page are gone. No stars, comments or new listings, and Random Runes closes too. Plain links still work.',
        stored: 'All kept.', back: 'Everything shows again as before.', danger: '' },
      { key: 'runes', group: 'Community', name: 'Random Runes', line: 'The notice board on the Community page', on: true, def: false, risk: 0, needs: ['share', 'gallery'],
        whenOn: 'Logged-in players can write up to 5 notes a day on the board.',
        whenOff: 'The board is hidden and no notes can be written. The rest of the Community is unaffected.',
        stored: 'Notes are kept.', back: 'The notes show again.', danger: '' },
      { key: 'discord', group: 'Community', name: 'Discord posts', line: 'New Hall of Fame logs are posted to Discord', on: true, def: false, risk: 1, needs: ['share', 'gallery'],
        whenOn: 'A log newly listed in the Hall of Fame is posted to Discord within a few minutes.',
        whenOff: 'Nothing is posted. Posts of logs that are removed or hidden are still deleted.',
        stored: 'Nothing is stored.', back: 'Only logs listed from then on are posted.', danger: 'Logs listed while it is off are never posted.' },
      { key: 'looks', group: 'In the game', name: 'Shared looks', line: 'Players see each other’s race, sex and picture', on: true, def: false, risk: 0, needs: [],
        whenOn: 'A player’s client shares their character’s race, sex and picture with others who play with the client. Each player can turn it off.',
        whenOff: 'Nothing is sent or asked for, and others show the standard picture.',
        stored: 'Kept, but a character not seen for 180 days is removed.', back: 'Clients report again as they play.', danger: '' },
      { key: 'mume', group: 'In the game', name: 'MUME boxes', line: 'War news and player count on the Community page', on: true, def: true, risk: 0, needs: ['gallery'],
        whenOn: 'Every 15 minutes the server reads the war page on mume.org and asks MUME for its number of players. The Community page shows both.',
        whenOff: 'The server stops contacting MUME and the boxes go away.',
        stored: 'Only the latest answer.', back: 'May show old figures until the next reading, at most 15 minutes.', danger: '' },
      { key: 'stats', group: 'Site', name: 'Usage counting', line: 'Counts devices online and time played', on: true, def: false, risk: 0, needs: [],
        whenOn: 'Each open page tells the server every 5 minutes that it is open. No name is sent. This is where Online, Devices and Play time come from.',
        whenOff: 'Nothing is counted and those figures fall to 0. Players notice nothing.',
        stored: 'Earlier figures are kept.', back: 'Counting resumes. The gap can never be filled.', danger: '' },
    ],
    flagsNote: 'The server follows within 30 seconds. Players see the change when they next load the page, from about a minute and a half after the switch.',
    /** key, name, group, value, unit, what the player meets */
    limits: [
      ['items', 'Synced items', 'Account', '2,000', 'More items stay on the player’s device.'],
      ['itemBytes', 'Synced items, total size', 'Account', '2 MB', 'The player reads “Your account’s storage is full.”'],
      ['itemMaxBytes', 'Largest synced item', 'Account', '1 MB', 'The item stays on the device.'],
      ['runBytes', 'Saved logs, total size', 'Saved logs', '50 MB', 'The player reads “Your cloud storage is full”, and the log is kept on the device.'],
      ['runMaxBytes', 'Largest saved log', 'Saved logs', '20 MB', 'The log is kept on the device.'],
      ['sharedRuns', 'Published logs', 'Publishing', '150', 'The player must remove one to publish another.'],
      ['payloadMaxBytes', 'Largest published log', 'Publishing', '5 MB', 'The player is asked to leave out more of the log.'],
      ['listingsPerDay', 'Hall of Fame listings a day', 'Publishing', '10', 'The player is told to list it tomorrow. A day is a UTC day.'],
      ['commentsPerHour', 'Comments an hour', 'Community', '20', 'The player is told to try again later.'],
      ['votesPerHour', 'Votes an hour', 'Community', '60', 'The player is told to try again later.'],
      ['notesPerDay', 'Random Runes notes a day', 'Community', '5', 'The field closes until midnight UTC.'],
      ['lookImages', 'Own images', 'Images', '50', 'No more images can be added.'],
      ['lookImageMaxBytes', 'Largest own image', 'Images', '32 KB', 'Seldom met: the client shrinks images first.'],
      ['lookBytes', 'Own images, total size', 'Images', '1.6 MB', 'No more images can be added.'],
    ].map((a) => ({ key: a[0], name: a[1], group: a[2], value: a[3], help: a[4] })),
    limitsNote: 'These apply to every account without a limit of its own. Lowering one deletes nothing.',
    images: { count: 212, blocked: [{ name: 'Grashnak', what: 'One image', since: NOW - 8 * D, note: 'not a portrait' }] },
    log: [
      { ts: NOW - 3 * H, kind: 'Features', text: 'Turned on Random Runes', note: '' },
      { ts: NOW - 2 * D, kind: 'Accounts', text: 'Suspended loud_orc', note: 'third time' },
      { ts: NOW - 4 * D, kind: 'Limits', text: 'Gave moria-runner 200 MB for saved logs', note: 'asked by mail' },
      { ts: NOW - 8 * D, kind: 'Moderation', text: 'Blocked the image of Grashnak', note: 'not a portrait' },
      { ts: NOW - 9 * D, kind: 'Moderation', text: 'Hid the log “Warg hunt gone wrong”', note: 'asked for by the player' },
      { ts: NOW - 15 * D, kind: 'Features', text: 'Turned on Community and Hall of Fame', note: '' },
    ],
    logNote: 'Everything done on this page is listed here. Entries cannot be edited; the check mark means none has been altered.',
    /** What the action texts say (audit A1, A6, A11, A13). %s = the title or the name. */
    actions: {
      hide: ['Hide', 'Hide %s?', 'Nobody but its sender can open it. It leaves the Hall of Fame and its Discord post is removed. You find it under Hidden, where you can restore it.'],
      restore: ['Show again', 'Show %s again?', 'Everyone can see it again. New reports still reach you but no longer hide it by themselves.'],
      dismiss: ['Dismiss reports', 'Dismiss the reports on %s?', 'It stays as it is. New reports still reach you but no longer hide it by themselves.'],
      remove: ['Delete', 'Delete %s?', 'It is deleted with its votes and comments. This cannot be undone.'],
      suspend: ['Suspend', 'Suspend %s?', 'The player can still log in, play and sync, but cannot publish, vote, comment, write notes or report. Their votes stop counting and their comments and notes are not shown. Nothing is deleted.'],
      unsuspend: ['Restore account', 'Restore %s?', 'The player can publish, vote, comment and report again, and their votes, comments and notes show again.'],
      logout: ['Log out everywhere', 'Log %s out everywhere?', 'The player is logged out on every device. Nothing stored changes.'],
      deleteAccount: ['Delete account', 'Delete the account %s?', 'Everything it has on the server is deleted: settings, scripts, logs, images, votes, comments and notes. Its links say removed. The name can never be used again. This cannot be undone.'],
    },
  };
  // The graphs' last points are the figures named above (now, today so far), and the day's peak is 11.
  const A = window.ADMIN, last = (a) => a[a.length - 1];
  const top = Math.max(...A.online24.map((p) => p.online));
  A.online24.forEach((p) => { p.online = Math.max(1, Math.round((p.online / top) * 11)); p.playing = Math.min(8, Math.max(0, p.online - 1 - (p.online > 6 ? 2 : 0))); });
  Object.assign(last(A.online24), { online: A.online.total, playing: A.online.playing });
  last(A.series.devices.points).v = A.today.devices;
  last(A.series.newDevices.points).v = A.today.newDevices;
  last(A.series.playHours.points).v = A.today.playHours;
  last(A.series.storage.points).v = A.storage.total;
})();
