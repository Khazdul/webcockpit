# 0216 — The desktop app in the statistics and on the admin page

- Status: Accepted (2026-12-26, technical details: the session), stage 108.
- Related: ADR 0147 (the beat), 0157 and 0209 (the admin page), 0214.
- Context: the app counted itself as the browser `other`, under the version of the web client it was built with. The admin page
  could not say who uses which. The apps 0.1.0 to 0.1.2 are out and go on sending what they send.

## Decision

1. **The Worker knows the app by its `User-Agent`.** Every release has sent `MumeCockpitDesktop/<version>` with every request
   (`native/app/src/cloud.rs`). A beat with that name is stored as `presence.browser = 'app'` with the app's own version. The
   beat's body does not change, and a body that says `app` is refused as before: the name is the one sign.
2. **The app's part of a figure is a daily metric of its own** (`devices_app`, `new_devices_app`, `play_minutes_app`,
   `peak_online_app`, `devices_7d_app`, `devices_30d_app`), read in the scan of `presence` that was made already. The rest of
   the figure is the browsers'. The versions stand in the split as `app 0.1.2`.
3. **Nothing of before is relabelled.** A day without `devices_app` has no figure for the app: a dash in the tables, no colour
   in the graphs, a line that says from which day it is known. `Other` on those days is said to hold the app.
4. **An account's logins** are counted as the app's by their label's first words (`Desktop app`). The admin gets the number, never
   a label (ADR 0157).
5. **Migration 0013** adds `stat_sample.online_app`, NULL for what is not known.
6. **The system is not counted.** It is not in the beat nor in the name, and counting it would be to learn more than today; it
   takes the owner's word and a line on the privacy page.

## Alternatives

- **`app` as a word of the body.** An older Worker answers 400 and the beat is lost, so the app would have to ask first or send
  twice, and the three released versions would stay `other` until they are updated.
- **Guessing from the version** (`other` on a computer with 0.34.3 or 0.35.1): Opera and others say the same.

## Order of release

- **The site alone is enough, and no app is needed.** The deploy applies the migration before the Worker, as always.
- A released app with the new site: counted as the app from its next beat, in the row it has. A new app with the old site: as
  today, `other`. No order refuses or loses a beat.
- The site rolled back: the older Worker ignores the column, and its days have no figure for the app.

## Consequences

- The day of the release is not whole: an app last used before the deploy that day counts as a browser. The app's 7 and 30 days are
  low until that many days have passed.
- Whoever changes the name in `cloud.rs` changes `APP_AGENT` too; `native/tests/beat.test.ts` compares them.
- Every app up to 0.1.2 is called "Desktop app on Linux" among an account's devices, on Windows and macOS too. Mended in the app
  after 0.1.2; a login keeps the name it got.

## Addendum (2026-12-26): the system is counted

The owner wants Linux, macOS and Windows counted; this takes the place of point 6.

- The app's heartbeat, and no other request, has the header `mumecockpit-system: linux|macos|windows` (Rust's own names). Not in the
  `User-Agent`: the Worker of 0.36.0 takes a name with more in it for a browser. Not in the body: a Worker refuses a sixth field.
- Believed only from the app; another word is passed over and the beat counts. `presence.system` (migration 0014), NULL when not
  said; the day's split is the metric `system` of `stat_daily`, with `unknown` for the app up to 0.2.0.
- Any order of release works. The privacy page names it, and is released before the app that says it.
