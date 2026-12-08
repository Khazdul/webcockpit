# Review r17 (method): M54, powwow in the client comparison (stage 99, goal 6)

Date: 2026-12-08. Independent method review of the stage file's M54 section
(`docs/stages/99-text-first-while-things-move.md`, at 543f7cd3) and
README §10. Read-only: dumps `~/.cache/webcockpit-latency/s99/m54-*`,
`notes-m54.txt`, `review/m54-numbers.json` (identical to the one in `s99/`),
the scripts (`run-m54.sh`, `series-99-m54.sh`, `m54-numbers.mjs`,
`m54-links.mjs`, `commit-bench.mjs` with `WC_CLIENT=powwow`,
`loaded/powwow/loaded.pow`, `review/scripts/r7text.mjs`), powwow's source
(`s99/powwow/src`, 2c702349) and kitty 0.51.1's option documentation. No
runs, builds or browsers; the checks were short `nice -n 19` node scripts
over the dumps (not kept).

## Verdict: PASS with notes

powwow's 1.1–1.7 ms (`performance`) is real. The first kitty commit after
the send is the reply's text, and the whole reply is in it. The time is
measured from the same point and with the same server bytes as tt++. The
figures, verdicts, anchors and the proposed chart rows and footnote check
out. Four places need a change of wording (N1–N4). None of them changes a
verdict or a chart figure.

## The key question: is 1.1–1.7 ms real?

**1. powwow's source: one write per select pass, no tick.** `mainloop()`
(`src/main.c` ~1166–1270) works like this: `exec_delays()`, then
`redraw_everything()` (prompt and input line), then `tty_flush()`, then
`select()` with no timeout unless a delay or a hint is pending. After
`select()` it calls `get_remote_input()` and goes back to the top, where
everything read in that pass goes out in one `write()`. The output buffer
(`tty_write_state.data`, 4096 bytes, `src/tty.c` ~119) flushes early only
when it is full (`tty_putc`, `tty_raw_write`). The reply is 411 bytes (the
`look` text plus the prompt). So the reply, the prompt and the input-line
redraw reach the pty in one write, in the loop pass that reads them. The
stage file's "draws a reply in the pass of its `select()` loop that reads
it" is correct.

**2. kitty paints a write under 1 KB at once.** kitty 0.51.1's
documentation of `input_delay` (default 3 ms; the owner's kitty.conf leaves
it and `repaint_delay` at their defaults): "ignored when less than 1 KB of
input is pending ... but at most once per delay period". powwow's single
write of about 0.4 KB is therefore parsed and drawn without kitty's 3 ms
wait. This is why a sub-2 ms total is possible at all.

**3. The first commit is the text, and the whole text (dumps, all 32
terminal runs).** For each send I looked at the main surface's commits from
send − 0.5 ms up to the next send:

| | sends | a commit before the send (in the −0.5 ms window) | commits in the 30 ms after the send | next commit after the first (median) | last commit before the send |
|---|---|---|---|---|---|
| bare powwow, u (4 runs) | 316 | 0 | exactly 1 in 316 of 316 | none before the next send | ≥ 297 ms earlier |
| bare powwow, c (4 runs) | 316 | 0 | exactly 1 in 316 of 316 | 442–449 ms (the next key's echo) | ≥ 17 ms earlier |
| bare tt++ (8 runs) | 632 | 0 | 1, except 2 in 9 sends | as powwow | ≥ 12 ms (c), ≥ 216 ms (u) |
| loaded powwow (8 runs) | 632 | 0 | 1; 2 in 4–16 sends a run (the 4 Hz delay) | 87–147 ms | see N1 |

In bare powwow every send has one commit, and nothing else is painted for
hundreds of ms after it. If the reply had come in pieces (a partial line,
the text before the prompt, MMapper splitting the reply), or if the first
commit had been something else (kitty's cursor, a prompt redraw), a second
commit with the rest of the text would have had to follow within a few ms.
None did in 632 sends. So the first commit is the reply, complete, in 632
of 632 bare-powwow sends. This is better than the stage file's bound
("at most 0.3–0.9 % of sends") and replaces it. There is no frame-pacing
effect in the other direction either: the last commit before a send was at
least 17 ms earlier, beyond kitty's 10 ms `repaint_delay`.

**4. Same reference point and same sends as tt++.** `sends[i]` is the
bench server's write to MMapper over TLS for every kitty row (same code;
`series-99-m54.sh` differs between the rows only by `WC_CLIENT` and
`WC_POWWOW_CONFIG`). In every kitty run's header: `gmcp-tcp on`, MMapper
`xml on, gmcp on`, `telnet [DO 201]`, 80 command lines in c and 0 in u,
`not the command: []`, `sends with no commit: 0`. The rule is the same as
tt++'s in M41, M42 and r10 (r7text `T`, terminal: the first commit at or
after send − 0.5 ms). The −0.5 ms tolerance caught nothing: there were no
commits before a send. The reduction's medians match the bench's own
per-run lines (for example p-r1 c powwow 1.16 against "send -> commit
median 1.2").

**5. The distributions fit "tt++'s floor without the tick".** powwow's run
spreads are tight: on `performance` p10–p90 is 1.0–1.3 (c) and 1.4–1.9 (u),
and the largest value in 8 runs is 13.9 (once). tt++ spreads evenly over
about 10 ms: p10 2.1–4.7, p90 10.2–13.7. tt++'s fastest sends, when its
tick falls just after the data, are 0.96–2.71 (c) and 1.22–1.87 (u). That is
powwow's floor (minimum 0.75–1.17 c, 1.00–1.64 u). tt++'s median of
≈ 6.2 ≈ floor + half a 10 ms tick. Key → command on the wire points the
same way: powwow 0.52–0.65 ms, tt++ 5.56–6.90. powwow is not timed from a
different point and does not draw "before MMapper's reply". MMapper's hop
plus kitty's paint is simply about 1 ms on `performance`, and tt++'s
~10 ms tick is the whole difference.

## Figures checked (all reproduced from `m54-numbers.json` and `m54-links.mjs`)

- Result table: every cell matches the means of the run values.
- powwow vs tt++: medians −3.7 to −6.1, slow tenths −7.3 to −9.3. vs
  Firefox: −4.4/−4.9 and −5.1/−5.5 on `performance`; −8.6/−11.1 and
  −9.4/−11.8 on `balanced`. Each of these is ≥ 1 ms and more than either
  row's run spread.
- Loaded vs bare: −0.3 to +0.7 in 7 cells. In the eighth, `balanced` c
  median, it is +1.13 ms with spreads 0.64 (loaded 3.56, 4.32) and 0.34
  (bare 2.68, 3.02): "later" by the rule, by a hair. Correct.
- Background rates and shares: loaded u 3.54–4.47/s (0.58–1.22 %); c
  kitty's own 2.61–3.09/s bare powwow (0.32–0.92 %) and 3.13–3.77/s tt++
  (1.99–3.56 %); loaded c 6.47–7.35/s (0.87–2.80 %). Correct. (The
  markdown table in `m54-numbers.md` shows the shares as whole percents
  because `firstMaybeNotText` is rounded to 0.01 before it is multiplied by
  100. The stage file quotes the precise values. Cosmetic.)
- Client CPU 0.2–3.9 %. Package W: powwow 3.77–4.30 (u) and 4.96–6.34 (c)
  on `performance`, tt++ 3.57–4.37 and 5.12–5.88. Correct. Loaded vs bare
  W: see N3.
- Machine: 72 state lines, every run on its stated profile (18 × 4,
  `performance`/epp `performance`, `balanced`/epp `balance_performance`),
  `Full`, LockedHint no, Hyprland idle 0.0–0.3 % around each block, 0
  INVALID, 0 NOTE, ABBA p r1 → b r1 → b r2 → p r2 (03:45–04:24), and the
  prediction was written at 02:19, before the first run. (`m54-run.log`'s
  "before" lines show `profile=balanced` for the `performance` blocks: they
  are taken before the series script sets the profile. The block files
  show the right one.)
- Anchors: against M41 15 of 16 level, against M42 14 of 16. The odd ones
  are `balanced` tt++ u median 6.51 against 7.89/7.93 (sooner) and
  `balanced` tt++ c median 8.96 against M42 7.77 (later). Firefox is level
  on all 8 cells (largest −0.89). This is what the stage file says.
- Mixing series: on `performance` the chart gap (powwow − M41 tt++) and the
  same-series gap differ by at most 0.53 (c slow tenth −8.75 against
  −9.28); on `balanced` by at most 1.38 (u median −5.10 against −3.72);
  against Firefox by at most 0.89. Correct, and no verdict changes.
- Mudlet in M41: 4.46 / 5.10 (u) and 3.84 / 4.31 (c) on `performance`, 8.8
  / 11.4 on `balanced`. powwow is the fastest row on both charts.

## Notes (wording to change; no figure changes)

**N1. "The loaded row's extra commits can only make it read faster" is
wrong in direction.** A background commit just before the send can also
hold back the reply's paint, through kitty's `repaint_delay` and frame
pacing. r10 F3 noted the same thing for Cockpit. In the dumps, loaded sends
that come less than 20 ms after a background commit number 0–6 a run, and
they include the row's slow outliers (p-r1 u 6.61 ms, b-r2 u 8.74 ms, where
bare's largest is 1.95 and 5.73). The conclusion still holds. In the cell
in question (`balanced` c) there were 0 and 2 such sends. With them left
out, b-r2's median goes from 4.32 to 4.33. In the sends where loaded powwow
painted twice within 20 ms, the first commit always came at the bare row's
latency (1.1–5.8 ms) and the second came +5 to +20 ms later. So the
"not the text first" case did not show in the data either. Allowed
wording:

> The loaded row's 4 Hz redraws can bias a send either way: first by
> chance (at most 0.6–2.8 % of sends), or late when one lands just before
> the reply (kitty's repaint delay; 0–6 sends of 79 a run). In the
> `balanced` typed cell there were 0 and 2 such sends, and leaving them out
> moves the median by < 0.1 ms: the +1.1 ms is the profile's own cost (12
> matched lines a reply, each written to a file), small and real.

**N2. "Prediction: anchors held" is too strong.** On `performance` they
held. On `balanced`: tt++ u median 6.5 and c median 9.0 against a
predicted 7.5–8.5, and Firefox u median 11.4 against 12–13. These are the
same ±1.4 ms tick-phase moves the anchor section reports, so it is the
prediction that missed, not the series. Allowed wording: "Prediction: the
anchors held on `performance`; on `balanced` tt++'s medians fell outside
7.5–8.5 (6.5 u, 9.0 c, its tick's phase) and Firefox's u median was 11.4
against 12–13; slow tenths as predicted."

**N3. "Loaded powwow −0.5 to +1.3 W against bare" does not reproduce.**
Paired by round, the differences are −0.20 to +1.36 W. Comparing the means
of the two runs, they are +0.30 to +0.87 W. Allowed wording: "loaded powwow
+0.3 to +0.9 W against bare (means of the runs; −0.2 to +1.4 by round)".
"within about 1 W" stays true.

**N4. Add a caveat: the terminal rows' times hold for a reply under
1 KB.** The bench's reply is 0.41 KB, so kitty parses it at once
(`input_delay` is skipped below 1 KB). A long room description or a burst
of combat over 1 KB would wait for kitty's 3 ms `input_delay`. That holds
for any program in kitty, tt++ and Cockpit as much as powwow, but not for
Firefox, Chromium or Mudlet. It does not change the comparisons on the
chart, because every row there gets the same reply. Allowed caveat line:
"Every kitty row is timed with a 0.4 KB reply, which kitty draws at once;
over 1 KB it waits up to 3 ms more (its `input_delay`), for powwow and tt++
alike."

Smaller points, optional:
- The `balanced` c median is exactly 2.85 (2.68, 3.02), so "2.9" follows
  from the page's half-up convention (r12). Keep it.
- The statement "powwow's draw is one write per loop pass" is exact only
  while the pass's output fits in 4096 bytes. That is always so here.

## Chart rows and footnote

Approved as proposed:
- `performance` (main chart): powwow through MMapper, u **1.7 / 1.9**, c
  **1.1 / 1.3** (means 1.69 / 1.89, 1.13 / 1.31).
- `balanced` chart: u **2.8 / 4.6**, c **2.9 / 5.0** (2.79 / 4.57, 2.85 /
  4.99).
- Bare, as tt++ and Mudlet are bare there; the loaded row as one line of
  text.
- The footnote's anchor figures are the u cells (6.23 / 10.77 and 6.13 /
  6.96; on `balanced` 6.51 / 11.87 and 11.39 / 14.00), which is right for
  "text on its own". Allowed footnote (as proposed, plus the GMCP word
  kept):

> powwow 2.0.0 through MMapper: measured in a third series (2026-12-08),
> without GMCP (powwow refuses it); in that series bare tt++ read 6.2 / 10.8
> and Firefox with instant paint 6.1 / 7.0 for text on its own (`balanced`:
> 6.5 / 11.9 and 11.4 / 14.0).

Allowed one-line reason, for the report text: "powwow has no tick: it
draws a reply in the loop pass that reads it, in one write, so its time is
MMapper's hop and kitty's paint, about 1 ms; tt++ waits for its ~10 ms
tick (its fastest sends equal powwow's)."
