# 0209 — The admin page overhauled

- Status: Accepted (look and scope: the owner, 2026-12-17; technical
  details: the session)
- Date: 2026-12-17
- Related: ADR 0147, 0148, 0154, 0155, 0157 (this replaces its page
  layout and its "no GraphQL"), 0177; the audit
  `notes/research/stage105-admin-audit.md` (A-numbers); stage 105

## Decision

### The look (the owner's picks, mockup rounds 1 and 2)

- Mockup 5's colours and type, light and dark, one theme button.
- A **narrow side menu with icons and small labels** (mockup 8's rail) that
  holds every place of mockup 6. One menu, one content column.
- **The overview is a board** (mockup 8): boxes of different size, all on
  one desktop screen, flags with their switches on it.
- Every other page is mockup 6's: compact rows that unfold in place, one
  open at a time.
- On the board a row unfolds in place, but a **box does not**: its heading
  leads to its page. (8's boxes pushed the others about, its weakness.)
- A bottom bar on the phone.
- `notes/research/admin-mockups/m9.html` is the drawing for the build.

### The page

- Still its own small page outside the client bundle, same CSP, no library,
  every text by `textContent` (ADR 0157). The hashes of today keep working
  (`#reports`, `#accounts`, `#account/<name>`, `#use`, `#storage`,
  `#sharing`, `#log`, `#flags`): old ones lead to the new place.
- The theme choice is kept in the browser (localStorage).
- Flag names, texts, groups, needs and risks live in one typed table beside
  `FLAG_NAMES`, so that a new flag without its explanation does not compile.

### The API

- **Hidden things** (A1): `GET /api/admin/hidden` lists hidden runs, comments
  and notes: who hid it, when, the note, from the rows and the log. The
  actions are today's.
- **Views a day** (A2): a new daily metric counts each view once. Days
  stored before it keep their rows; the API answers half of them, marked as
  an estimate. No stored figure is rewritten.
- **One definition** for storage (own images included, A7) and for votes and
  comments (what visitors see, A8).
- **Follow the default** (A12): `DELETE /api/admin/flags/<name>` removes the
  override, logged.
- **Cloudflare's own figures** (A5): the Worker asks Cloudflare's GraphQL
  Analytics API with a read-only token (`CF_ANALYTICS_TOKEN`, a Worker
  secret), caches the answer, and the overview warns at 80 % of a daily
  limit. Without the token the page says that it is not set up; it never
  shows a guess. The old estimate goes.
- The environment's name comes from the server (A17).

## Consequences

- The owner makes one token at Cloudflare before the release.
- The audit's texts for confirmations and flags replace today's; tests that
  hold the old words change with them.

## As built, the page (part G)

- **Modules** (`worker/admin/`): `shell.ts` (helpers, formats, reads, the
  parts of a page), `widgets.ts` (icons, rows, info box, confirmation),
  `charts.ts`, one file a place, `frame.ts` (menu, addresses, the minute,
  the start), `look.ts` (the CSS). `page.ts` joins them. `flags.ts` and
  `graphs.ts` are gone.
- **A part** names the paths it shows and draws itself when one of them has
  a new answer. So a refresh touches only what changed, a failed read takes
  only its box, and the open row, the focus, the caret, a typed text and
  the place on the screen stay. Nothing is redrawn under a pressed finger.
- **Addresses:** `#place/what-is-open`, with the range first in Numbers
  (`#numbers/90d/devices`). The old ones are rewritten: `#account/x`,
  `#use`, `#storage`, `#sharing`, `#flags`.
- **The weeks:** the last 7 whole UTC days against the 7 before. A week
  with a missing day has no comparison, and the row says why. Storage is
  compared only when own images are known on both days. An estimated day
  marks the change with ≈.
- **Not in m9, added:** when the page was read, which is also the button to
  read it again; the order of the accounts; a quiet line on the overview
  when Cloudflare's figures are not set up or not read; on Limits, what
  only a release changes.
- **Differs from m9:** the axis tops are round steps, not the highest
  value.
- **The theme** is `webcockpit-admin-theme` in `localStorage`, read and
  written guarded; without it the system's is followed.
- **Tests:** `tests/unit/admin-page-*.test.ts`, and
  `tests/e2e/admin-page.spec.ts` with a faked API (`admin-fake.ts`) in
  Firefox and Chromium, desktop and phone width.

- **What an open page reads** (the review's S3). The rows D1 reads are the
  whole site's, 5 million a day. Each minute: the reports' queue. Every 5
  minutes: the rest of the open overview, the 24 h graph too. Nothing while
  the page is hidden, or after 30 minutes without input until the next one.
  With 600 devices, 1,500 published logs, 300 accounts and 90 days, eight
  hours of a visible overview read about 144,000 rows (2.9 %); before, 6.1
  million. `worker/test/admin-cost.test.ts` holds it under 5 %.
- **Online now is read every 5 minutes, not every minute:** it is a scan of
  `presence` (600 rows here), so each minute of eight hours would cost
  288,000 rows alone, over the 5 %. An index on `last_seen` would cost every
  beat a second row written.

## As built, the Worker (part F)

- **Views a day:** the view endpoint adds one to the day's row
  `views_once` in `stat_daily`, in the transaction and by the condition
  that add one to the log's own count. Counting the rows of `pub_view` could
  not be exact: two per view, one after a change of network, and none once an
  account is deleted. The API answers it as `views`; a day from before is
  half of the stored `views`, named in the day's `estimated`. Migration 0012
  starts the day of the deploy from its address rows.
- **Hidden things:** `comment` and `note` got `hidden_at`. The log does not
  know when reports hid something, so one hidden by reports before the
  migration has no time (null).
- **Flags:** the index `admin_log_target` makes a flag's last change cheap
  (`AdminFlag.changed`). Following the default is logged `flag.default`, and
  only when there was an override.
- **Cloudflare's figures** are a read of their own,
  `GET /api/admin/cloudflare`, so that a slow answer holds nothing up. They
  need a second secret, `CF_ACCOUNT_ID`. Kept 5 minutes per isolate, one
  minute when any of them failed. Requests, database and file storage are
  three queries, so a failure costs only its own figures (`missing` with the
  reason), and leaves one line in the Worker's log: the dataset and a fixed
  code, never the token or Cloudflare's text. The first two ask for at most
  100 rows, as Cloudflare's examples do. No figure is documented for the delay.
- **The admin reads of the flags** go past the isolate's 30 s cache, so a
  switch does not jump back when another isolate answers. A read that fails
  after a switch was written does not answer as if it failed.
- **The polled answers hold only what is shown:** the 7 and 30 days, the
  directory's size (now in `look-blocks`) and the totals in `reports` are
  gone from them. `presence` is scanned once for the stats instead of three
  times, and `graphs?only=online` gives the online graph alone.
- **The environment** is the var `ENVIRONMENT`; `local` on a local host.
- **The texts** are `shared/cloud/admin-texts.ts`. Changed against the
  mockups' data: Share links do not need Accounts to be watched (a need that
  covers only a part is `partly`); MUME boxes are in the group Community,
  where they show, and need it; the notes' number is the limit's, not five.
- **Gone** from `GET /api/admin/stats`: the 30 days, the splits, the estimate.
