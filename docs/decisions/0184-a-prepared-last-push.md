# 0184 — A prepared last push when the page goes away mid-game

- Status: Accepted (2026-11-30), main session's design; built in stage 89
- Related: ADR 0151 (the engine; "The order makes every cut-off safe"),
  ADR 0152 and its addendum of 2026-11-30 (stage 88), ADR 0180 (the
  character records), `src/cloud/space/last-push.ts`,
  `src/cloud/space/runtime.ts`, `docs/stages/89-last-push-on-close.md`.

## Context

A player who closes the tab or the browser window mid-game, without
quitting, leaves the last minutes (the character's snapshot, timers,
settings, script data, today's Comm) only in this device's IndexedDB. The
page's `visibilitychange` → hidden in play already starts a full sync, but
a full sync pulls every page of changes first, then scans every kind,
seals and pushes one item at a time: the page is usually gone before the
first push. The data is safe and goes at this device's next load, but the
owner's other device (the phone after the desktop) does not see it
meanwhile.

What a page can still do as it dies: start requests synchronously in
`pagehide` (or `visibilitychange` → hidden). A `fetch` with `keepalive:
true` outlives the page; the browsers allow about 64 KiB of such bodies
in flight per page. Nothing asynchronous (reading IndexedDB, hashing,
sealing with WebCrypto) can be relied on at that moment, so the requests
must be ready before it.

## Decision

**Prepared during play.** While a live game is this tab's view in an
account's space (the game lock held, so not a log player or the offline
cockpit; not a replay in the cockpit; the sync neither paused by Log out or
Delete account nor stopped; the page sync exists only with the flag
`sync`), a store write of `character`, `timers`, `settings`, `scriptData`
or `comm` (`onStored`) starts a timer: 4 s after the first such write
since the last preparation, `SyncEngine.preparePushes(kinds)` lists those
kinds and returns, for each dirty item, `{kind, key, serverId, baseRev,
blob}`: the record's rev and the sealed blob, built with the engine's own
hashing, encoding and codec. On the game path this is a set test, a flag
test and at most one timer (spec §7.0 rule 1). A write during a
preparation makes one more after it.

- Dirty as the sync means it: the local hash differs from the record's,
  or there is no record (base rev 0). Left out: a record not `synced`
  (`held`: a pulled version waits, the push would be a 409 anyway;
  `newer`, `unreadable`, `full`), and a body that cannot be hashed.
- `preparePushes` writes nothing: no record, no local batch, no cursor.
- The records are read before the local items, as a round does. A base
  rev is therefore never newer than the local copy sent with it (see
  below).

**Kept in memory, in order, within a budget.** `lastRequests` keeps the
requests (URL, rev, body bytes), replacing the earlier set: the played
character first (`Char.Name`), the other characters, timers, settings,
script data, then today's Comm (the UTC day and its further pieces; other
days are not even hashed, `want`). A request is added while the bodies'
total stays within 60 KiB (`LAST_PUSH_BUDGET`, under the 64 KiB of the
browsers); one that does not fit is skipped and a smaller one after it
may still go. What is skipped goes at the next load, as before.

**Fired as the page goes away.** On `pagehide`, and on
`visibilitychange` → hidden in play (beside the full sync it already
starts), every ready request is sent at once: `fetch(url, {method: 'PUT',
keepalive: true, credentials: 'same-origin', cache: 'no-store', headers:
{X-WC: 1, If-Match: <base rev>, Content-Type: application/octet-stream,
Accept}, body})` — the shape of `src/cloud/space/remote.ts` (`itemPath`,
`putHeaders`) and the contract (`shared/cloud/api.ts`, "// --- Sync":
`PUT /api/u/sync/items/<kind>/<id>`, the rev in `If-Match`, the blob as
the body, the session cookie same-origin). Nothing is awaited and the
answers are ignored. A set is fired once: it is cleared as it goes (and
a preparation in flight is dropped); a later write prepares again (a tab
hidden and shown again). Leaving the game, a pause and a stop clear it.

**Why no pull and no record update are needed** (checked against
`engine.ts` and its tests, `tests/unit/cloud-last-push.test.ts`):

- *Landed.* The server holds this device's copy at rev r+1; the record
  still says rev r. Any device's next sync pulls it. Here, `take` keeps it
  as the record's remote version; `decide` finds the local copy dirty and
  equal to the remote (`L.hash === R.hash`) and adopts it: no write, no
  push, the record moves to r+1. A local change made after the
  preparation (the preparation is at most ~4 s old) is "edited on both
  sides": the last writers (`timers`, `settings`, `scriptData`) push the
  local copy on r+1; the merged kinds (`comm`: a union of records;
  `character`: `mergeCharacter`, the newest snapshot and notes, the
  timeline's union) merge a copy with an older version of itself, which
  gives the newer copy, and push it. Tested for each of the five kinds.
- *Stale.* Another device wrote since the record's rev: the PUT is a
  `409` and the server keeps what it has; the sync settles it as any
  conflict of the kind.
- *Older than what the server has from this device.* The records are read
  before the local items, so a prepared blob's base rev is the rev of a
  version the blob grew from. Once this device's own full sync pushes a
  newer copy, the server's rev moves past the prepared base rev and the
  prepared PUT is a `409`. (Reading the local items first could pair an
  older copy with the rev of a newer push and overwrite it; the order is
  what forbids that.)
- *Beside the full sync of the same hidden event.* Both PUT on the same
  base rev: one lands, the other is a `409`. When the keepalive lands
  first, the sync's push gets a `409` carrying this device's own content
  and the next round adopts it (ADR 0151's "a push without its record
  answers `409` with this device's own content"). Tested.
- *A new item* (no record, base rev 0): the PUT creates it; the next pull
  makes a record (rev 0, remote = this copy) and `decide` adopts it.
- *The settings seed* (ADR 0152 F1): while a login's copy waits for the
  first full pull, the adapter does not list `main` at all, so it is
  never prepared. *In use* only holds pulled changes; pushing a local
  copy of an item in use is what the sync does too.

No kind had to be left out. Runs are out of scope: their bodies are
large and a saved run goes up through the Exit popup's queue.

## Alternatives

- **`navigator.sendBeacon`.** POST only, no custom headers: the sync API's
  `PUT` with `If-Match` and the `X-WC: 1` CSRF rule cannot be sent with
  it, and a beacon endpoint would need a server change for no gain over
  keepalive `fetch` (the same budget).
- **The full sync on hidden** (exists, ADR 0152): kept beside this. Too
  slow for a closing page: a pull of every page, a scan of every kind and
  one push at a time.
- **Prepare in `pagehide` itself.** Reading IndexedDB, hashing and
  sealing are asynchronous; the page is not guaranteed to live through
  them.
- **A service worker with Background Sync.** Not in Firefox or Safari,
  and a new piece of infrastructure (the app has no service worker).
- **Update the record after firing.** The answers never come back to a
  page that is gone, and an optimistic record could hide a push that did
  not land; the engine's rules already adopt a landed push.

## Consequences

- A tab or window closed mid-game puts the played character's record,
  the timers, settings, script data and today's Comm in the account
  within a second or two, as long as they fit 60 KiB (the character first);
  the rest goes at the next load as before.
- The prepared set can be up to ~4 s older than the stores (a write after
  the last preparation). It is never wrong, only less fresh: that write
  goes at the next load.
- During play, a few seconds after a burst of writes, the page lists the
  five kinds and hashes and seals what is dirty in the background. Today's
  Comm piece is hashed again after each message burst (canonical JSON of
  the day, then SHA-256 and gzip); the engine yields between kinds. On the
  game path: a set test, a flag test and a timer.
- A keepalive that lands makes one rev on the server that the full sync
  would have made; one that does not costs a `409`.
- The shell's chrome services gain `replaying()` (the App's
  `isReplaying`), so a replay in the cockpit prepares nothing.

## Addendum: cost in play (2026-11-30)

Timers write every ~250 ms in a fight and Comm writes per message, so in
practice a preparation runs every ~4 s for the whole game, and today's
Comm piece (dirty after every message) is hashed and sealed each time.
Node, the same laptop: canonical JSON + encode of the piece 0.23 ms at
200 messages, 1.2 ms at 1000, 3.9 ms at 3000, before the async SHA-256,
gzip and AES-GCM. Two safeguards were added:

1. **Prepared on idle.** After the 4 s delay the preparation starts from
   `requestIdleCallback` (timeout 2 s; a `setTimeout(0)` where there is
   none, Safari), and `preparePushes` yields to the game between the
   items it hashes as well as between kinds. A write while it waits for
   idle starts no second timer; `clear` drops a waiting one. The game
   path of `noted()` is unchanged (a set test, a flag test, a timer).
2. **A Comm piece that cannot fit is skipped.** A piece of today whose
   sealed body was over `LAST_PUSH_BUDGET` at a preparation is no longer
   wanted in the same game (`want` returns false: not hashed, not
   encoded, not sealed): a piece only grows during its day. Forgotten at
   a new UTC day and on `clear` (the game left, a pause); kept across a
   `fire` (a tab hidden and shown again is the same game). The next piece
   (`day.2`, past 1 MB of JSON) is small again and is prepared. The
   listing of Comm itself still runs (it is what finds `day.2`).

**Measured** (`bench/last-push-cost.spec.ts`, results in
`bench/results/last-push-cost.md`; headless Chromium 153 and Firefox 155,
laptop on mains): a logged-in live game, today's Comm at 1000 and 3000
messages, then 45 s of a tell every 500 ms and a timers line every 3 s.
With the last push off, before the safeguards and after, no run had a
rAF gap over 17.7 ms or (Chromium) a long task; the longest gap was one
frame (16.7 / 17.5 ms) in every run. A preparation takes 50–110 ms of
wall time, in small slices, mostly waiting on IndexedDB and the async
crypto. At 3000 messages the day's piece seals to ~65 KB, over the
budget: before, it was sealed every ~4 s for nothing (prepare median
108 / 110 ms Chromium / Firefox); after, it is skipped (78 / 98 ms).

`npm run bench` (spec §1.3) does not log in, so it never runs the
account sync or the last push; on `main` and on this branch its budget
lines agree within run-to-run noise.

So: not felt in play on this laptop, and the waste at a large Comm day
is gone. Not measured: a real window on battery, a phone.
