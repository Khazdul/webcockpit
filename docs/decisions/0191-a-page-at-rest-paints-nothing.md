# 0191 — A page at rest paints nothing

- Status: Accepted (2026-12-05), stage 93. The caret's default and the
  move of existing users are the owner's decision (2026-12-05 00:35, stage
  file "Owner's directions for the night"); the rest is technical.
- Amends: ADR 0044 rule 1 and ADR 0066 (the caret blinks by default),
  ADR 0099 addendum 2026-11-01 (the menu bar's ring is drawn every
  second), ADR 0166 (the stones' bars in half-percent steps).
- Related: ADR 0190 (the map's frames), ADR 0035 addendum (the pattern of
  a one-time switch by settings version), ADR 0152 (settings sync),
  `docs/stages/93-latency-improvements.md` (M6: the caret's blink),
  `src/settings/types.ts`, `src/settings/migrate.ts`,
  `src/menubar/bar-clock.ts`, `src/panes/character-dom.ts`,
  `tests/e2e/still-page.spec.ts`.

## Context

Stage 93 measured, in Firefox with default settings (the owner's laptop,
Linux, 60 Hz): a page that has painted nothing for about 200 ms shows new
game text at once. Any paint of the page puts Firefox's compositor on the
screen's refresh rhythm for about 200 ms, and text that arrives in that
time waits for the next refresh: it is shown 8–15 ms later.

The measured case is the caret's blink (M6, the map through a 2D canvas,
ADR 0190; the weather off; text nobody asked for): with the blink on the
text was ready after 7 ms typically but after 17–19 ms in the slow tenth
(the replies that come just after a blink's paint), against about 8 with
the blink off. tt++ in kitty in the same series: 6.4 typical, 10–11 in
the slow tenth.

A survey of the code found three things that paint on a default desktop
page with nobody typing and no text arriving:

1. the weather (on by default);
2. the caret's blink: two paints a second (a class toggled every 500 ms);
3. the menu bar's day/night ring: one paint a second. `BarClock.update()`
   ran just after every wall-clock second, rewrote the arc's path (rounded
   to 0.01 of the box's 24 units) and rewrote `data-sync`, `data-period`
   and the `~`'s `hidden` with the values they had. The arc's end moves
   about 0.1 px a second.

With a countdown running there is a fourth: the Character card's stones,
whose bars were written in half-percent steps, a small fraction of a
pixel on a bar 12–26 px wide.

The share of the ring and of the stones in the delay is from the code
survey, not measured: each is a paint of the page, and the blink's paints
are what was measured.

## Decision

**A cockpit page at rest paints nothing.** With nobody typing, no text
arriving and no countdown running, nothing writes to the DOM, so that the
next line of game text finds the compositor idle. Something that shows the
passing of time moves in steps the eye can see (about half a CSS px) and
writes only then. A value that has not changed is not written again: a
write of the same attribute still dirties the page.

### The caret does not blink by default

- `appearance.cursorBlink` is `false` in `defaultSettings()`, so on a
  computer, a tablet and a phone. The caret's style (`cursorStyle`, beam)
  is unchanged: the caret is as it was, steady. The setting stays in
  Settings → Text input ("Cursor blink"), and turning it on works as
  before (the 500 ms timer of ADR 0044 rule 1).
- **Existing users are moved to off, once** (`SETTINGS_VERSION` 13). The
  old default was stored with every appearance, so a stored `true` cannot
  be told from a choice (as the input colour's Steel, ADR 0035 addendum):
  `migrateAppearance` reads the blink of a record stored before version 13
  as off, whatever it says. A `true` stored at version 13 or newer is a
  choice and is kept. The few who had chosen the blink on purpose turn it
  on again, once.
- As with the other version steps, loading writes nothing: the record on
  disk stays at its old version until the next change of any setting (the
  cockpit saves pane sizes and window places by itself, so soon), and
  every load until then moves it the same way. Turning the blink on is
  such a change: it is saved with version 13 and stays.
- **What is not moved:** an appearance without a version, that is the
  localStorage mirror (the page may blink for the moment before the
  settings have loaded, then the mirror is rewritten) and a recording's
  VIEW; a replay's or a shared run's settings (`recorded`), which keep the
  look they were made with.
- **With an account (ADR 0152).** Settings are one item per device type,
  last writer.
  - A record pulled from the account is stored as pulled and migrated when
    the store reloads it: a version-12 record (from a browser that has not
    been updated, or one that has not changed a setting since) shows the
    blink off here, whatever it says.
  - A version-13 record shows what it says. It says `true` only where a
    player turned the blink on in an updated client, and then the choice
    follows the account to the other devices of that type, as every
    setting does.
  - A browser still running the old client sees a version-13 record as
    `newer` and leaves it alone ("update the client"): it neither takes
    it nor pushes over it, and goes on blinking until it is reloaded.
  - **The one case where a value flips back:** the blink was turned on in
    an updated client (version 13, `true`); another browser of the same
    device type changed a setting while it still ran the old client; that
    browser is then updated, and its stored version-12 record wins as last
    writer. That record cannot say "chosen", so the blink is off again on
    every device of that type and the player turns it on once more. It
    never flips the other way: nothing writes `true` at version 13 but a
    player's choice (or a record that already said so).
- The bump also makes a version-12 tab leave a version-13 record alone,
  as the earlier bumps did.

### The ring repaints only when it visibly changes

- **Coarse steps.** The ring is drawn at `k / 120` of a turn
  (`RING_STEPS`), the part of the period left rounded up to a step (full
  as the period begins; the last step stands until the change). The step
  is worked out from the default CSS size, a fixed number and not measured
  at run time: the ring's box is the cell's height, 19 px at the default
  17 px font, the radius 8.7 px, the rim 55 px, a step 0.46 px. At the
  largest font (32 px) a step is about 0.9 px. A day or night lasts 6–18
  real minutes, so a step is due every 3–9 s (5.5 s on an 11-hour day).
- **Nothing unchanged is written.** `data-sync`, `data-period`, the `~`'s
  `hidden` and both paths are compared first.
- **The timer wakes for the next step**, not every second: at minute
  precision for the first whole second at which the step is lower, 5 ms
  after it. The last step ends at the period's change, so the glyph flips
  and the ring fills at sunrise and sunset as exactly as before (the clock
  counts whole seconds; a clock whose seconds are not the wall's falls
  back to the next second boundary, as before). At hour precision the
  change is only known to the game hour and the ring moves when the hour
  does: the timer still wakes each second there, and writes once per game
  hour (60 s).
- **The tooltip's countdown** runs by the second: while the pointer is
  over the clock the timer wakes each second and tells the menu bar
  (`onUpdate`), which refreshes the tooltip if it shows.
- A sync renders at once (as before), and so does the tab coming back
  into view (`visibilitychange`): a timer that slept through a hidden tab
  or a suspended laptop would otherwise leave the ring up to a step late.

Writes of the ring per minute on a page at rest: 60 path writes and 180
writes of unchanged values before; 7–20 after (11 on an 11-hour day), one
per step.

### The stones' bars move half a px at a time

A stone is 12–13 px times the card's scale wide, and its bar as wide. A
half-percent step is 0.06 px on a 13 px bar: a 2-minute timer was written
every second (60 a minute), a 10-minute one 20 times a minute. The bar's
fill is now in steps of half a CSS px of the stone's width (`fillSteps`:
26 steps at 13 px, 52 at 26 px), rounded up so a running stone's bar is
never empty: at 13 px a 2-minute timer is written 13 times a minute and a
10-minute one 2.6 times. The second tick itself stays (it also sets the
ending-soon mark).

## What stays

- **The weather is on by default** (the owner, 2026-12-05). It paints by
  design; what it costs is measured and reported in stage 93.
- **The Group pane's bars** keep their 0.4 s transition: it runs when a
  value changes, which is text arriving, not a page at rest.
- **A countdown that shows seconds** (the Spells pane's time text, a
  tooltip's countdown) paints every second while it shows. That is its
  purpose.
- **The clock strip** on the input line where there is no menu bar
  (`src/ui/clock-strip.ts`) is text by the second and is not changed here.
- **A recording's caret** blinks if it was recorded so.

## Consequences

- Every existing user's caret stops blinking at the first load of this
  version. This is visible, and goes in the release notes.
- About's `RESPONSE TIME` text still says that turning the cursor blink
  off saves power; it is rewritten with the new latency report (stage 93),
  not here.
- `tests/e2e/still-page.spec.ts` keeps the principle: on a new install
  with the weather off and a synced clock, a MutationObserver over the
  whole document sees at most two writes in 5 s, both the ring's path, and
  no animation runs. Something new that ticks on an idle page fails it.
- The ring's end is up to one step (half a px) ahead of the exact time
  left. The eye cannot tell.
- A stone's bar is up to half a px longer than the exact fill.
