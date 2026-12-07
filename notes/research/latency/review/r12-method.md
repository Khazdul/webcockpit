# r12 — method review of the regenerated report and About (stage 98, `feat/98-report` eb1916f1)

Read-only, 2026-12-07. Scripts: `scripts/r12m/m42-unrounded.mjs` (m42-numbers.mjs with the 0.01 rounding removed),
`scripts/r12m/links.mjs` (M42 against M41 for the link rows, by the page's own verdict rule).

## Verdict: PASS with notes; two must-fix (F1, F2), one owner decision (F3)

## Checked and right

- `review/r10-m42-numbers.json` regenerates byte-identical (except `made`) from `s98/m42-*`.
- Cockpit row: perf 8.49 / 12.88, typed 7.91 / 12.02; balanced 12.05 / 15.54, typed 11.81 / 16.70. Same-series
  gaps to tt++ +2.1 / +1.8 (u), +1.35 / +2.2 (c); balanced +4.1 / +3.4, +4.0 / +3.8. Prose ("about 2 ms behind",
  "about 2 ms / 5.5 ms sooner" in Firefox: 2.21 / 5.64; "about 4 ms" on balanced) matches.
- Loaded verdicts: every tt++ loaded and Mudlet loaded (against M41's bare) is level on both profiles (largest
  0.59 ms); the owner's line ("with a comparable load tt++ and Mudlet read the same") is in the chart caption, the
  second-series paragraph and About. Load counts 168 / 263 / 22 match the stage-file inventory. Key-to-wire
  12–18 (Cockpit: 12.4, 13.2, 16.5, 17.6) and 4–8 (tt++ bare and loaded: 4.3–7.6) match.
- Quiet page: 44.2–50.1 W, 299–342 % ("about three cores" is better than r11's "over three"), 4.1–5.5 W, 20 steps/s,
  text about 12 (11.4–12.2), 6.4 before, "On the balanced profile": all match M43b / r11. The quiet page is in the
  build (9ac7d15c is an ancestor). The old "looking at a fix" sentence is gone.
- "Level" text now states `verdict()` exactly (1 ms, every run, more than either spread).

## Q1 mixing series: keep absolute values, fix the footnote (F2)

Of 16 link comparisons (Firefox instant paint off and bare tt++, u/c, median/slow tenth, both profiles) 15 are
level M42 against M41; one is not: balanced Firefox, your command, 13.21 against 14.38 (−1.16, by the rule
"sooner"). What the chart shows (Cockpit minus M41's tt++) differs from the same-series gap by at most 0.55 ms
(perf u slow tenth 2.35 against 1.83; balanced c median 3.50 against 4.04). A difference row would put a second unit
into an absolute-time bar chart: worse. The prose already uses the same-series gaps. Keep the row.

## Q3 rounding

7.24 → **7.2** is right; the stage file's "6.3 / 7.3" is wrong. Cockpit balanced is an exact tie: run medians
12.21 and 11.89 (kitty's commits are on 0.01 ms), mean 12.05; the page's half-up **12.1** is its convention
everywhere, keep it. The stage file's M42 table also has balanced Firefox typed 16.6 where the data say 16.51
(→ 16.5). Fix the stage file: 6.3 / 7.2, 13.2 / 16.5, 12.1 / 15.5, and "(6.3 / 7.2)" in the verdict paragraph.

## F1 (must-fix) "about 0.5 ms later" breaks the new level rule

`stateWords` says "later" at ≥ 0.25 ms without `verdict()`. Perf Firefox instant paint, night against off, typed:
6.44 against 5.93, runs [6.29, 6.59] vs [5.76, 6.09], 0.51 < 1 → level by the rule the page now states, while the
same 0.5 between Firefox and tt++ is "no difference we could measure". Two places: "With calm weather" bullet and
"The weather and the balloons". Make `stateWords` return "unchanged" unless `verdict()` is behind (and "no later"
when ahead, as now). Replacement: "the typical reply is unchanged for text on its own (6.3 against 6.2 ms) and after
a typed command (6.4 against 5.9)" and "6.4 ms typical against 5.9 with the weather off (unchanged)".

## F2 (must-fix) footnote 3 "as here"

The balanced PNG reads "In that series Firefox with instant paint read 12.2 / 14.1, as here" beside 12.0 / 14.9;
the main one 6.3 / 7.2 beside 6.2 / 7.3. The row's comparator is tt++, which the footnote does not name. Replace with
(generated, per profile):
"³ MUME Cockpit for the terminal: the client the browser version is modelled on, with its triggers, panes and log.
Measured in a second series the same day, in kitty with its panes idle; the time from your key to the command
leaving it is not included. In that series bare tt++ read 6.4 / 11.0 and Firefox with instant paint 6.3 / 7.2 for
text on its own (6.7 / 10.5 and 6.2 / 7.3 on this chart)."
(balanced: 7.9 / 12.2 and 12.2 / 14.1; 7.9 / 12.2 and 12.0 / 14.9.) Extend the build check to `tt42` against `tt`
(both scenes; all level today), keep it for `ffi42` u, and say in "The second series" paragraph: "Firefox's reply to
a typed command on the balanced profile read 1.2 ms sooner in the second series (13.2 against 14.4)."

## F3 (owner decision) the name

Chart row "MUME Cockpit (tt++ + Lua + tmux) through MMapper", prose "MUME Cockpit for the terminal", tables
"MUME Cockpit for the terminal (tt++ + Lua + tmux) through MMapper, the second series". Under the title "How fast is
MUME Cockpit?" a player can read the row as the browser client on tt++. Recommend one label everywhere:
chart "MUME Cockpit for the terminal (tt++ + Lua + tmux)³" (fits the phone width; "through MMapper" goes in the
footnote), prose and About "MUME Cockpit for the terminal". The ADR records the chart label as the owner's: ask.
Bare "MUME Cockpit" must then mean the browser only; three places do not:
- Power footnote: "MUME Cockpit at its best 12–14 ms" → "MUME Cockpit in the browser at its best 12–14 ms".
- "MUME Cockpit had no triggers of a player loaded" (the terminal one ran the owner's profile) → "MUME Cockpit in
  the browser had no player's triggers loaded".
- Balanced: "every browser is behind both terminals" (Mudlet is not one; the terminal Cockpit, 12.1, is not ahead)
  → "every browser is behind tt++ and Mudlet".

## Notes

- Chromium line: final runs pulse 42.3–61.8, group 27.7–61.3, still 13.9–14.7. "one to three more pictures: 42 to
  62" drops f-r3's 27.7 (0 frames, r11). Better: "Chromium holds the text back: mostly 42 to 62 ms, against about
  14 on a still page".
- "many run it in another terminal": no data. → "in another terminal it may differ."
- About "was about 8 ms" beside tt++'s "7": add "about 2 ms behind bare tt++ in the same series".
- Optional: on balanced the terminal Cockpit (12.1) is level with Firefox instant paint in the same series
  (12.2); its slow tenth is 1.4 ms later (15.5 against 14.1).
