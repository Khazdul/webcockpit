# Audit of the admin page (WebCockpit, stage 105 part A)

Method: reading the code at ff9f6afb (the code is unchanged since 48f2635b). Nothing was run, no host was contacted, no repository file was changed. Line numbers are in the working tree. "Not verified" marks what reading could not settle (section 8).

## 1. Summary

The page is sound in its security and its writes (Access, confirmation of most actions, logging in the same transaction). It fails its reader in four ways:

1. **Moderation has a dead end.** A hidden run, comment or note leaves the page and cannot be found or restored from it, although two texts say or imply otherwise (A1).
2. **Some figures are not what they say.** "Views a day" counts about double (A2). The usage table leaves out most of the traffic (A5). The device splits count device-days (A9). Storage, votes and comments have different totals in different places (A7, A8).
3. **Flags are bare names with one-tap switches.** There is no explanation, dependency, consequence or confirmation, and the delay stated is only the server's part (A3, A4, A12).
4. **The order serves the builder.** Reports opens with statistics and a quota table before the queue. Image moderation sits under "Flags and limits". Words such as "stage 66", "rolled up", "sealed" and "D1 rows" need the builder's memory.

Findings: 41. Wrong 4, misleading 16, missing 8, unclear 7, illogical 6.

## 2. Findings, by severity

### High

**A1 · wrong · Hidden items disappear from the page**
Evidence: Hide marks the open reports handled (`worker/moderation.ts:249,259,345`); the queue lists only `r.handled = 0` (`moderation.ts:126-143`). No other view lists hidden items; Sharing shows only a count (`worker/admin/graphs.ts`, "Hidden"). "Dismiss reports" on an item already hidden does the same: it stays hidden and leaves the page. The text for comments and notes says "It disappears for everyone, its writer too; **you still see it here**" (`worker/admin/reports.ts:354`), which is false. The state "Hidden by the admin" (`reports.ts:215`) is in practice never seen. The API can restore an item, but the page offers no way to reach it.
Fix: a list "Hidden" beside the queue (runs, comments, notes; who hid it, when, why; Restore, Delete). Until then, Hide text: "It disappears for everyone, its writer too. It moves to Hidden, where you can restore it." Dismiss on a hidden item: "It stays hidden and moves to Hidden."

**A2 · wrong · "Views a day" counts about double**
Evidence: one view inserts two `pub_view` rows, one for the device and one for the hashed address (`worker/pub.ts:825-841`), while `publication.views` grows by 1. The daily figure is `COUNT(*) FROM pub_view WHERE day` (`worker/stats.ts:297`); migration 0007's backfill counts the same way. The unit test inserts one row by hand (`worker/test/admin-panel.test.ts:474`), so it does not catch this.
Fix: count only the address rows (`device LIKE 'a:%'`). This is near but not exact: a viewer who changes network the same day adds an address row without a new view. An exact figure needs a counter of its own. Days already stored stay doubled unless corrected; `pub_view` rows are pruned, so old days can only be halved as an estimate. Description: "Published logs opened, at most once per viewer, log and day."

**A3 · missing · Flags have no explanation, dependency or confirmation**
Evidence: the row is the bare name, "on/off", the default and a button that writes at once (`worker/admin/flags.ts:183-195`). One tap on `accounts` stops login, sync, publishing and commenting for everybody. Every other action on the page that affects players asks first.
Fix: a plain name and one line per flag, an info box (section 3), the dependencies shown ("Needs Accounts: off, so this has no effect"), and a confirmation when turning off accounts, sync, runs, share, gallery and discord. Show who changed it and when (it is in the log).

**A4 · wrong · The flag delay is stated as 30 seconds**
Text: "A switch takes effect within 30 seconds and goes to the admin log." (`admin/flags.ts:37`).
Evidence: 30 s is the server's cache per isolate (`worker/flags.ts:9-18`). `/api/config` may be cached 60 s more (`worker/router.ts:100,168`), and the client asks once per page load (`src/cloud/config.ts`, `cached ??=`). An open page keeps its old menus until it is reloaded. `mume` and `discord` act at the next cron tick.
Fix: "The server follows within 30 seconds. Players see menus change when they next load the page, from about a minute and a half after the switch. Every switch is logged."

**A5 · misleading · The usage table leaves out most of the use**
Text: "Use against the free plan [estimate], counted by the Worker itself" (`admin/reports.ts:15`).
Evidence: requests = beats × 2 + samples + 1; rows written = beats + devices + samples + roll-up rows; rows read = beats × 2 + samples × presence rows (`worker/stats.ts:441-457`). Logins, sync, runs, published logs, community, looks and the admin page's own reads each minute are not counted, nor are R2 operations. With `stats` off the table shows about 0 %. The 80 % warning can therefore stay silent at the real limit.
Fix: remove the table from the first view. If it is kept: "Only the traffic of the usage counter. Sync, logs, community and looks are not included, so the real use is higher. See the Cloudflare dashboard."

**A6 · misleading · Suspend and Restore omit the visible effects**
Text: "… keeps its sync but cannot share, edit its links or report until it is restored. Its published runs stay unless they are hidden." (`reports.ts:379`); "… can share and report again." (`:380`).
Evidence: a suspended account's votes leave every star mean, its comments and notes vanish for everyone, and it cannot vote, comment or write notes (`worker/community.ts:550,584,674,782-795,845,919`).
Fix, Suspend: "**X** can still log in, play and sync. Until you restore it, it cannot publish, edit its logs, vote, comment, write notes or report. Its votes stop counting and its comments and notes are not shown. Its published logs stay up. Nothing is deleted." Restore: "**X** can publish, vote, comment, write notes and report again. Its votes, comments and notes show again."

### Medium

**A7 · misleading · Storage totals disagree**
The Accounts list's "Bytes" and "in all" include own images (`worker/panel.ts:71,116,140`). The Storage view, its graph and "The ten largest accounts" leave them out (`worker/stats.ts:301,533,593`; `admin/graphs.ts:629,642`). The same account can show two sizes.
Fix: include own images everywhere, as a fourth part "Own images".

**A8 · misleading · Votes and comments disagree**
Reports' Community card sums the counters of active and hidden runs, which leave out suspended accounts (`moderation.ts:156-159`). Sharing counts all `vote` rows and all active comments, suspended accounts' included (`stats.ts:538-539`).
Fix: one definition and one place: "shown to visitors now".

**A9 · misleading · Device, browser and version splits are device-days**
The range's sum adds a device once for each day it was seen (`stats.ts:532,583`), yet the table heads the column "Devices" (`graphs.ts:478`). One daily player over 30 days weighs as much as 30 one-time visitors. The description "share of the devices of the range's days" shows only in the opened card.
Fix: column "Device-days", description "Each device counts once for every day it was seen."

**A10 · misleading · "Runs published a day" mixes two events**
"Link" is logs created minus logs first listed that day, floored at 0 (`graphs.ts:660`). A log created earlier and listed today counts as published today and lowers the Link bar.
Fix: two separate series: "New links" (`pubs_new`) and "Added to the Hall of Fame" (`listed_new`), not stacked.

**A11 · misleading · Delete account omits things**
Text at `reports.ts:381` names synced items, run bodies, published runs, sessions and the reserved name. Votes, comments, notes, own images, shared-look rows and image blocks go too (`worker/deletion.ts`). At the next contact the player's devices drop their copy of the account, changes not synced included (`src/cloud/space/flows.ts`, `sessionLost`).
Fix: "Everything **X** has on the server is deleted: settings, scripts, saved logs, images, published logs (their links say removed), votes, comments and notes. Its devices remove their copy at the next contact. The name can never be used again. This cannot be undone."

**A12 · missing · A flag cannot follow its default again**
A switch writes an override row and nothing removes it. "(overridden)" shows also when the value equals the default (`flags.ts:193`). A later release that changes the default has no effect on a flag ever touched.
Fix: "Follow the default" in the info box; mark "differs from the default" only when it does.

**A13 · misleading · Hide, Restore and Delete of a run omit effects**
Hide (`reports.ts:326`): the run also leaves the Hall of Fame, its Discord post is deleted at the next cron tick and its sender cannot edit it. Restore (`:327`): a log listed after the Discord cut-off is posted again, and later reports no longer hide it (`reviewed = 1`, `moderation.ts:256`); the comment's text says this, the run's does not. Delete (`:329`): votes, comments, the preview image and the Discord post go too.
Fix, Hide: "Nobody but its sender can watch it; its link says it is hidden. It leaves the Hall of Fame and its Discord post is removed. You can restore it." Restore: "Everyone can watch it again. It returns to the Hall of Fame if it was listed, and may be posted to Discord again. New reports reach you but no longer hide it." Delete: "The log, its votes, comments and preview are deleted, and its Discord post. Its link says it was removed. This cannot be undone."

**A14 · missing · `stats` off looks like an empty site**
Online, Devices, Peak, Use and the usage table show 0 or nothing without a reason. The cron goes on writing samples and days of zero.
Fix: a line where the figures stand: "Usage counting is off, so these figures are not collected. Turn on Usage counting."

**A15 · misleading · The R2 line**
"R2 holds 10 GB free; published runs use X % of it." (`reports.ts:200`) counts only published payloads. Saved run bodies, shared look images and previews share the same space. "Holds 10 GB free" can be read as 10 GB left. The base is decimal (10e9), every other size on the page binary.
Fix: "File storage: X of 10 GB included in the free plan", with runs + published + images, or remove the line.

**A16 · misleading · "Devices", "New devices", "Online", "Play minutes"**
A device is one browser's local id: two browsers count as two, and a cleared or private browser as new. "New devices" includes one returning after 35 days, when its row has been pruned (`stats.ts:336-343`). Online means a sign of life in the last 6 minutes. Play minutes are playing beats × 5, and beats are also sent when the state changes (`src/cloud/beat.ts`), so it is an estimate.
Fix: one info box "How this is counted" with those four sentences; label "Play time (estimate)" in hours.

**A17 · wrong · Staging can call itself production**
`envName()` (`admin/shell.ts:400`) knows staging only by a host starting with `staging.`. Staging also has a workers.dev address (`wrangler.jsonc:138-140`), which would show "production".
Fix: let the server send the environment's name; give staging a visible colour.

**A18 · misleading · The log's promise**
"Nothing here can be changed or removed; a change made outside the page shows as broken." (`admin/log.ts:116`). A cut-off end is not detected (`worker/auditlog.ts:133-134`), and changes made straight in the database are not logged: the `discord` flag was turned on that way (`progress.md:1717`).
Fix: "Everything done on this page is listed here. Entries cannot be edited; the check mark means none has been altered."

**A19 · illogical · Reports starts with statistics**
Twelve figures, a paragraph and the usage table come before the queue (`reports.ts:10-17`). On a phone the owner scrolls past all of them to see whether there is a report.
Fix: an Overview as start page (open reports, online, today, storage, anything that needs attention) and a Reports page holding only Open and Hidden.

**A20 · illogical · Image moderation under "Flags and limits"**
"Shared looks" and "Blocked images" (`flags.ts:43-130`) are moderation.
Fix: move both to the moderation area as "Character images".

**A21 · missing · Session loss and network faults have no words**
All reads use `fetch`; an expired Access login or a lost network gives the browser's raw message ("Failed to fetch") in "Could not read the numbers: …". What Access returns was not tried (section 8).
Fix: "Could not reach the server. Your admin login may have expired: reload the page."

**A22 · missing · Account page lacks own images**
"Storage against its limits" shows items, item bytes, runs and published runs, not images (`admin/accounts.ts:239-244`), though the Limits card has both image limits with their use.
Fix: add "Own images" (count) and its bytes.

### Low

**A23 · unclear · Builder's jargon.** Replace: "before stage 66" → "older than the seal (November 2026)"; "History begins with stage 66; a day without figures is a gap." → "Counted since November 2026. A gap is a day without figures."; "No storage history yet: it begins with stage 66's first roll-up." → "No history yet. The first day is added after midnight UTC."; "No days rolled up yet: the first roll-up runs after midnight UTC." → same text; "Beats" → remove; "D1 rows written/read" → "Database writes/reads"; "R2" → "file storage"; "Not keyed: the Worker has no AUTH_PEPPER…" → "The log cannot be checked: a server secret is missing."; "refused (X-WC or Origin)" → "refused: reload the page and try again". (`log.ts:87,94`, `graphs.ts:633-634,717`, `reports.ts:116,124-128`, `shell.ts` ERRORS.)

**A24 · unclear · "Runs" means three things.** A count in the Accounts table, bytes on the account page, published runs in Reports. The site itself says "logs" ("Published logs"). Use "Saved logs" for private ones and "Published logs" for shared ones, with "(size)" where bytes are meant.

**A25 · unclear · Three names for the log.** "Log" (menu), "Audit log" (heading), "Admin log" (card and confirmations). Use "Log" everywhere.

**A26 · unclear · The short log card loses the subject.** It drops the action's prefix (`reports.ts:303-307`): a flag reads "on | sync", a limit "default | defaults", a look "block-image | name". Write sentences: "Turned on Sync", "Changed the default limits", "Blocked the image of Name".

**A27 · unclear · Limit names.** "Small items", "Small items, bytes", "One small item", "Runs, bytes" (`admin/limits.ts:25-38`). Replacements in section 4.

**A28 · unclear · "Hidden" in Sharing counts runs only.** Label "Hidden logs"; link it to the Hidden list.

**A29 · unclear · Time zone.** Everything is UTC, but Created, Since, "New today", "today so far" and the dates on cards do not all say so. Show local time with UTC on hover; keep "day = UTC day" in the info box.

**A30 · misleading · "Last seen" and "last used" are daily.** Sessions renew at most once a day (`worker/sessions.ts:24`, RENEW_MS = one day), yet the page shows "12 min ago". Show the date, or "today", "yesterday".

**A31 · misleading · "24 h" is two calendar days** for every graph but the online one (`stats.ts`, GRAPH_RANGES days: 2). Label the daily graphs "yesterday and today", or drop the range there.

**A32 · misleading · "Votes a day" is votes last changed that day** (`stats.ts:293`); a withdrawn vote leaves its day. Other daily counts likewise lose deleted things until the day is stored. Description: "Votes given or changed that day."

**A33 · misleading · Remove from the directory.** "…and the name is then its own" (`flags.ts:70`): the first to report takes the name, which may be the stranger's client again. Text: "The entry goes now. The next client to report this name takes it. If the wrong player takes it back, remove it again when the right one is playing."

**A34 · misleading · Block image.** "no other player sees it" (`flags.ts:97`): images are served with `max-age=31536000, immutable` (`worker/lookimg.ts:227`) and a client remembers a look for 24 hours (`src/looks/directory.ts:48`). Add: "Players who have already loaded it may see it for up to a day."

**A35 · missing · Error words.** `already_blocked` and `no_image` have none; `not_found` always reads "no such run or account", also for a comment, note, look or block (`shell.ts:177`).

**A36 · missing · Headings and descriptions.** Use, Storage and Sharing have no heading; a card's description shows only when it is opened (`graphs.ts`, `grCard`), so "Votes a day" and others are never explained on the small card.

**A37 · missing · Fixed limits are not shown.** 30 reports a day per account, 5 reports to hide, 1,000 comments per log, 20 names per player in the directory. "Hidden after 5 reports" counts only accounts at least 7 days old and not suspended. Also: the queue stops at QUEUE_MAX (200) without saying so.

**A38 · illogical · Doubles.** "An account" in Reports repeats Accounts; "Community" and "Published runs" repeat Sharing; the log card repeats Log. Remove all four from Reports.

**A39 · illogical · Stale header.** "N online" and the report count refresh only while Reports is open (`shell.ts`, the interval). Elsewhere they stay as first read, without a sign of age. Refresh them everywhere, or show the time read.

**A40 · illogical · Account page grouping.** "Sessions" stands under "In the community"; "Clean up" holds End sessions and Suspend. Use "Logins" (count, last used, End all sessions) and "Actions" (Suspend, Delete).

**A41 · illogical · Wasted reads, and a default cannot be pinned.** `/api/admin/stats` still reads 30 days and the split each minute although no view shows them. An account value equal to the default is dropped (`accounts.ts:314-321`), so "keep 50 MB even if the default changes" is impossible; say so in the help, or allow it.

## 3. Flag reference

Order on the page: `stats, accounts, sync, runs, share, gallery, runes, mume, discord, looks`.

True for all: no flag deletes anything by being turned off (exceptions noted). The server follows within 30 seconds; a player's menus follow at the next page load (A4). If `/api/config` cannot be read, the client treats every flag as off for that page load. Defaults below are the built-in values in `wrangler.jsonc:41-71,142-153`; the site's current values can differ and are on the page.

| Flag | Suggested name | Default production / staging | Needs |
|---|---|---|---|
| stats | Usage counting | off / on | – |
| accounts | Accounts | on / on | secrets AUTH_PEPPER, TURNSTILE_SECRET |
| sync | Sync | on / on | accounts |
| runs | Saved logs in the cloud | on / on | accounts, sync |
| share | Share links | on / on | accounts to create; none to watch |
| gallery | Community and Hall of Fame | off / on | share (accounts to take part) |
| runes | Random Runes (notice board) | off / on | share, gallery (accounts to write) |
| mume | MUME boxes | on / on | gallery, to be visible |
| discord | Discord posts | off / off | secret DISCORD_WEBHOOK_URL, SITE_ORIGIN, share and gallery |
| looks | Shared looks | off / on | AUTH_PEPPER; an account only for own images |

### stats — Usage counting
- **On:** each open page tells the server every 5 minutes that it is open, and whether it shows the start page, the game or a replay. No name is sent. Visitors notice nothing. You get Online, Devices and Play time.
- **Off:** nothing is counted. Those figures fall to 0.
- **Stored data:** kept; 5-minute samples about 90 days, devices 35 days, daily figures for good.
- **Back on:** counting resumes; the gap can never be filled.
- **Danger:** none for players.

### accounts — Accounts
- **On:** players can create an account, log in, and use everything that needs one.
- **Off:** the Account entry leaves the start page. Nobody can create an account, log in, log out, change a password or delete their account. Sync, cloud logs, publishing, voting, comments, notes, reports and own images stop as well. The game itself works. A logged-in player goes on with the copy on their device, unsynced, and is not logged out. Shared links and the Community can still be read.
- **Stored data:** all kept.
- **Back on:** everything resumes; devices sync what changed.
- **Danger:** high. Only for an emergency.

### sync — Sync
- **On:** settings, profiles, scripts and the like follow the account between devices.
- **Off:** changes stay on the device. A page already open shows sync as offline. Cloud uploads of logs stop too. Someone who logs in stays with the device's own content until sync is on and the page is loaded again.
- **Stored data:** kept on the server and on the devices.
- **Back on:** devices sync at the next page load.
- **Danger:** two. A player who logs out while it is off is warned, but loses changes not yet synced if they go on. An account created while it is off never gets the device's existing content moved in automatically (`forgetCreated`).

### runs — Saved logs in the cloud
- **On:** logs a player saves are uploaded to the account and can be opened on other devices.
- **Off:** logs are saved on the device only. Logs that exist only in the cloud cannot be opened.
- **Stored data:** kept.
- **Back on:** waiting logs upload.
- **Danger:** medium. An account created while it is off does not get the device's logs moved in.

### share — Share links
- **On:** a logged-in player can publish a log; anyone with the link can watch it.
- **Off:** every shared link stops and shows "This link does not work yet. Shared logs open soon." The Link choice and Published logs disappear, reports cannot be sent, and the Community and Random Runes close. Links in Discord posts lead nowhere. You can still watch logs from this page.
- **Stored data:** all kept.
- **Back on:** all links work again.
- **Danger:** high: it breaks links already spread. The text visitors see is written for a site that has not opened ("open soon"), which is wrong for a temporary stop.

### gallery — Community and Hall of Fame
- **On:** the Community page, the Hall of Fame, stars and comments are open. Reading needs no account.
- **Off:** the page and its entry on the start page are gone; no stars, comments or new listings; Random Runes closes too. Plain links still play. A player can still take a log off the list.
- **Stored data:** kept. **Back on:** as before.
- **Danger:** medium.

### runes — Random Runes
- **On:** a notice board on the Community page; logged-in players write up to 5 notes a day.
- **Off:** the board is hidden and notes cannot be written or reported. The rest of the Community is unaffected.
- **Stored data:** kept. **Back on:** the notes show again. **Danger:** low.

### mume — MUME boxes
- **On:** every 15 minutes the server reads the war page on mume.org and asks MUME for its number of players. The Community page shows both.
- **Off:** the server stops contacting MUME; the boxes go within about a minute and a half for a newly read page.
- **Stored data:** only the latest answer. **Back on:** may first show lists up to 24 hours old and a player count up to 35 minutes old, until the next reading.
- **Danger:** none. Turn it off if MUME asks. It contacts MUME also while the Community is off.

### discord — Discord posts
- **On:** a log newly listed in the Hall of Fame is posted to Discord, at the first 5-minute tick at least 2 minutes after listing, at most 5 per tick.
- **Off:** no posts. Posts of logs that are removed, hidden or unlisted are still deleted.
- **Back on:** only logs listed from then on are posted. **Logs listed while it was off are never posted.**
- **Danger:** low, but the missed posts are permanent. Players see no difference on the site. On staging it does nothing without its own secret. The page does not say whether the secret is set.

### looks — Shared looks
- **On:** a player's client shares their character's race, subrace, sex and picture, so that others who play with the client see it. Works without an account; own images need one. A player can turn off sharing. The privacy text gains a section.
- **Off:** nothing is sent or asked for; others show the standard picture. Looks already fetched may stay until the page is loaded again.
- **Stored data:** kept, but an entry not refreshed for 180 days is deleted, also while the flag is off.
- **Back on:** clients report again as they play. **Danger:** low.

## 4. Limits reference

All: an account's own value wins over the default. 0 means none allowed; the highest is 20 × the built-in value. A lower limit deletes nothing; new writes that would pass it are refused. A changed default reaches the server within 30 seconds.

| Field | Label now → proposed | Built in | When it is hit |
|---|---|---|---|
| items | Small items → Synced items (number) | 2,000 | "Your account holds as many things as it can." The item stays on the device (`too_many_items`) |
| itemBytes | Small items, bytes → Synced items (total size) | 2 MB | "Your account's storage is full." (`storage_full`) |
| itemMaxBytes | One small item → Largest synced item | 1 MB | The item stays on the device (`item_too_large`) |
| runBytes | Runs, bytes → Saved logs (total size) | 50 MB (var RUN_BYTES_LIMIT) | "Your cloud storage is full (48 of 50 MB)."; the log is kept on the device |
| runMaxBytes | One run → Largest saved log | 20 MB | "This run is too large for the cloud"; kept on the device |
| payloadMaxBytes | One published run → Largest published log | 5 MB | "Too large: a link holds at most 5 MB. Exclude more of the log and try again." |
| sharedRuns | Published runs → Published logs (number) | 150 | "You have 150 published logs, the most an account can hold. Remove one…" |
| commentsPerHour | Comments an hour | 20, the last 60 minutes, deleted ones count | "You have written many comments this hour. Try again later." |
| votesPerHour | Votes an hour → Ratings an hour | 60, the last 60 minutes, by last change | "You have rated many logs this hour. Try again later." |
| notesPerDay | Notes a day → Random Runes notes a day | 5, UTC day | The field closes until midnight UTC |
| listingsPerDay | Hall of Fame listings a day | 10 first listings, UTC day | "You have listed 10 logs today, the most a day. Choose Link now, and list it tomorrow…" |
| lookImages | Own images → Own images (number) | 50 | Not traced to the player's words |
| lookImageMaxBytes | One own image → Largest own image | 32 KB | The client shrinks to 30 KB, so seldom met |
| lookBytes | Own images, bytes → Own images (total size) | 1.6 MB | Refused as `storage_full` |

One trap: the player's text for the notes limit is fixed, "Five notes today, the most a day." (`src/chrome/frames/community-model.ts`, NOTE_LIMIT_TEXT), so it is wrong when the limit is changed.

## 5. View inventory

**Frame.** "WebCockpit admin"; "production/staging/local · N online"; "Read YYYY-MM-DD HH:MM:SS UTC." or "Could not read the numbers: …". Menu: *Look after* Reports (with a count), Accounts, Log; *Numbers* Use, Storage, Sharing; *Site* Flags and limits. Group names are hidden under 900 px. An unknown address opens Reports.

**Confirmation box.** Title, text, "Note for the log (optional)" (500 characters), for some a typed confirmation, Cancel and the action. Error: "Could not do it: …". Escape cancels, Enter in a field confirms.

**Reports.** Figures: Online now, Start page, Playing, Replay; Devices today, New devices, Peak online, Peak playing, Play minutes, Beats; Devices 7 days, Devices 30 days. Table What / Estimate / Limit a day / Share: Worker requests, D1 rows written, D1 rows read. "Reports N open on …" or "none open"; empty: "No open reports. The last action on a run: … UTC." Card: kind (Run, Comment, Note), title, state (shown, Hidden after 5 reports, Hidden by the admin), sender, id, character, size, views, date, reasons with counts (Harassment; Real-life information about someone; Breaks MUME's rules; Other), "Reported by N accounts · the newest …", newest text. Buttons: Watch or Open run, Hide or Restore, Delete, Dismiss reports, Suspend <name>. Side: Community (Listed, Comments, Notes, Votes), Published runs (Runs, Stored, New today, the R2 line), An account (Name, Suspend/Restore/Delete, "Go on…"), Admin log (20 newest; When, Action, Target, Note; "The whole log").

**Accounts.** Search "part of a name", State All/Active/Suspended, Reload, "N accounts · size in all". Columns Name (tag "limits"), State, Created, Last seen, Items, Runs, Published, Bytes, Sessions. Pages of 50, Previous/Next. Empty: "No account matches." / "No accounts yet."

**One account.** "← Accounts"; name, state, created, last seen, tags "suspended", "limits of its own". Cards: Storage against its limits (Small items, Item bytes, Runs, Published runs); Limits (Limit, Default, This account, In use; Save limits, Reset to defaults); Clean up (End all sessions, Suspend… or Restore…, Delete account…); In the community (Published runs, Votes cast, Comments, Notes, Reports made, Open reports on it, Sessions); Log ("Nothing in the log about it."). Errors: "No account named “x”.", "Could not read the account: …", "Nothing to save: the limits are as they are."

**Log.** "Audit log", the seal ("Sealed and intact · N sealed entries · N not sealed (before stage 66) · newest seal <code>", "Broken: …", "Not keyed: …"), Kind (All, Moderation, Accounts, Limits, Flags), Target "name or id", Reload; When, Kind, Action, Target, Note, By; "1–N of M", Older (100 at a time). Empty: "No entry matches." / "Nothing in the log yet." Entries about looks show a raw "look" tag though the Moderation filter includes them.

**Use.** Range 24 h, 7 days, 30 days, 90 days, All; Reload. Cards: Online and playing; Devices a day; Devices a week and a month; New devices and accounts; Play minutes a day; Device types; Browsers; Client versions. Each opens large with a description and Table/Graph.
**Storage.** Figures In all, Small items, Runs, Published runs, Accounts. Cards: Storage in total; The ten largest accounts; Accounts.
**Sharing.** Figures Published runs, In the Hall of Fame, Hidden, Votes, Comments, Notes, Open reports. Cards: Runs published a day; Votes a day; Comments and notes a day; Reports a day; Views a day.
Empty texts: "No figures in this range yet.", "No samples in this range.", "No devices in this range yet.", "No accounts store anything yet.", and the two with "stage 66".

**Flags and limits.** Flags (Flag, Now, Default, Turn on/Turn off). Default limits for every account (Limit, Built in, Default now; Save defaults, Back to built in). Shared looks ("N names in the directory.", Character name, Look up; then Block image, Block all images of this player, Remove). Blocked images (Block, Name, Since, Note, Unblock; "No blocked images.").

**Phone.** Under 900 px the menu becomes wrapped links above the content. Nine-column Accounts, six-column Log and five-column Blocked images scroll sideways. Buttons are about 28 px high (2 px padding), under a comfortable touch size, with Delete next to Hide. Flags has no explanation to open by touch or hover.

## 6. Documents out of date

- `spec.md` §7.9: describes the 30-day table and lists that are now graphs.
- `wrangler.jsonc` comments and `progress.md:71` say gallery and runes are off in production; `progress.md:6707` records that the owner opened them (2026-11-30).
- ADR 0157, part C1, on folded details and decimal sizes: superseded by its own later sections.

## 7. Checked and found correct

- 7- and 30-day devices agree between Reports and Use. Hall of Fame, notes and published counts agree between Reports and Sharing.
- Deleting an account removes at least what the text says and reserves the name. Ending sessions changes no stored data.
- A flag switch, a limit change and every moderation action are logged in the same transaction as the change.
- Limits never delete stored data; 0 to 20 × is checked in the page and on the server. Sizes read back exactly.
- All admin routes are behind Access. Text from players is inserted as text only.
- Moderation works while `share` is off. Dismiss really stops later reports from hiding an item.
- The comment and note texts about the run's comment count are right.

## 8. Not verified

- The flags' real values in production (no host was contacted). `progress.md` says stats, gallery, runes and discord were turned on; nothing found settles looks.
- What an expired Access login returns to the page's reads (A21).
- How the page looks and behaves on a real phone: judged from the CSS only.
- The player's words when an image limit is hit.
- The size of the double count in A2 on real data: "about double" follows from the two inserts.
