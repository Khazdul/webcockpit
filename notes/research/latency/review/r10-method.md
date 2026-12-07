# Method review r10, stage 98 M42 (the loaded clients), 2026-12-07

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps `~/.cache/webcockpit-latency/s98/m42-{p,b}-r{1,2}/` and their `.txt`,
`m42-run.log`, `notes-m42.txt`, the loaded profiles' logs left in `s98/`, the
M41 dumps in `s97/` for the comparison, and the source of `run-m42.sh`,
`series-98-m42.sh`, `m42-numbers.mjs`, `commit-bench.mjs` and `loaded/`.
`m42-numbers.mjs` was rerun (JSON in my scratch): every cell given to me
reproduces to the rounding. Scripts of my own in `scripts/r10m/`:
`states.py` (state lines, remarks and Mudlet's text-area size per run),
`mud.mjs` (Mudlet per send: first commit, first text-area commit, what came
before, for M42 and M41), `layout.mjs` (one Mudlet run's commits and damage),
`mud-echo.mjs` (typed Mudlet: the echo's commit against the reply),
`ck-look.mjs`, `ck-bg.mjs` (kitty rows: second commits, background commits
in quiet stretches, the expected number of sends a background commit beats),
`ck-echo.mjs` (typed Cockpit: the key's echo commits against the reply).
No browser, bench, build, Mudlet or test was started. `/home/ole/MUME` was
only read (grep/sed of two files; `git --no-optional-locks`).

The main finding: **M42's bare Mudlet is not M41's bare Mudlet.** In all
eight bare Mudlet runs the window has another layout (the NOTE every one of
them carries), and "loaded faster than bare" is that, not the load. The
loaded Mudlet draws exactly M41's bare picture and reads M41's bare figures
within 0.3 ms. Cockpit's first commit is its text; its "next commit" is not a
bound of anything and should go.

## Verdicts

1. **Loaded as claimed: yes, on the evidence there is; the per-run check is
   weak (F1).** Cockpit: every run logged all 80 replies (8 of 8 run logs;
   1040 lines u, 960 c, 80 `> l` in each c), so GMCP reached it (the log starts
   on Char.Name). tt++ and Mudlet: the headers name the profile in all 16
   runs, and each loaded run differs from its bare one in a way only the
   profile explains (tt++ loaded: a second commit +9.5–10 ms in 48–79 of 79
   sends, bare 0–2; Mudlet loaded: the layout without the default packages,
   below). The kept logs (the last run of each) show about 10 trigger hits
   and 1 GMCP message per reply. But the series' check (`hits > 0 && gmcp > 0`)
   is already met at login before any send (`hits 1 gmcp 5`), and the logs of
   the other 15 loaded runs were overwritten.
2. **Mudlet loaded faster than bare: an artefact of bare Mudlet's window, not
   the load (F2).** Not the busy-CPU effect (client CPU 1.3 against 1.2 %,
   3 against 3 %), not the first-commit rule (the text area is in the first
   commit in 629 of 632 bare and 631 of 632 loaded sends; the misses are a
   caret commit, the rule skips it), not the window's size (same window, same
   caret row). Bare Mudlet with GMCP draws a different, split layout and a
   second commit per send; loaded Mudlet draws M41's bare picture. Loaded
   against M41's bare: −0.3 / −0.2 (u) and −0.3 / −0.3 (c) on `performance`,
   0.0 / +0.4 and −0.3 / +0.6 on `balanced`. That is also why bare Mudlet
   with GMCP is slower than M41's bare: its picture holds more.
3. **Cockpit: the first commit is the text; report it (F3).** No commit at
   all in 29–31 s of quiet per unprompted run (0 in about 118 s of the four
   u runs); in the typed runs about 1.2 commits/s, the same in bare tt++ (the
   kitty cursor), so a background commit beats the text in about 1 send of 79
   (0.7–1.2). The key's echo through the input pane ends before the reply in
   every `performance` send and in all but 1–3 of 79 on `balanced`. Bias
   under 0.1 ms. The "next commit" (17.6 / 22.6 u, 19.5 / **439.9** c) is
   kitty's second paint ~10 ms later or the next key's echo: drop it.
4. **tt++ loaded vs bare: level.** Δ +0.6 / −0.4 (u), 0.0 / +0.1 (c) on
   `performance`; +0.1 / +0.1, 0.0 / −0.4 on `balanced`; run spreads up to
   1.1 ms. The tick dominates, as predicted.
5. **Validity: no run invalid; one ignored NOTE (F2), two text points (F4).**
6. **The chart (F5):** by r9's rule only Cockpit joins (Δ +1.4 to +4.1 ms
   over tt++ bare, well over the spreads). Loaded tt++ and loaded Mudlet
   read the same. Mudlet's chart row stays M41's.

## F1. The profiles' load, per run

| row | per-run evidence | kept logs (last run) |
|---|---|---|
| Cockpit (8 runs) | run log copied beside every dump: 80 of 80 replies, 80 of 80 commands in c; header `kitty-cmd cockpit-bench.sh` | as left |
| tt++ loaded (8) | header `tt-config loaded.tin`; a second commit +9.5–10.2 ms in 48–79 of 79 sends (bare tt++ 0–2) | `tt-loaded-stats.log` (p-r2 u): 731 hits, 78 GMCP over 200 ticks after 1 / 5 at login, ≈ 10 hits and 1 Char.Vitals a reply; `tt-loaded.log` 1048 lines with time stamps |
| Mudlet loaded (8) | header `mudlet-xml loaded.xml`; the text area 1712×811 (bare 1275×587) in all 8 | `mudlet-loaded.log` (p-r2 u) 1048 lines; state JSON written |

Weak points: `stats_ok` passes on the login alone; the stats and logs are
emptied before each loaded run, so 15 of 16 are gone; the typed runs' "sent"
counter was never checked (the one kept is u, `sent 0`). For a rerun: keep
each run's stats file beside the dump and require `hits ≥ 8 × sends`,
`gmcp ≥ sends`, and in c `sent ≥ sends`. Two details for the stage file: the
synthetic tt++ handlers are light (`#math`, `#var`, one `#line log`; the
Char.Vitals handler **appends** to `tt-loaded-state.json`, 357 KB at the end,
not a rewrite with rename as Cockpit's `status_state.lua`); Cockpit's work is
heavier per GMCP message. "About the same counts", yes; "the same work", no.

## F2. Bare Mudlet in M42 draws another picture

Per send (`mud.mjs`), the damage of the first commit after the reply:

| | text area | regions in the repaint | commits per send (u) | first text commit, ms (u; c) |
|---|---|---|---|---|
| M41 bare (no GMCP), `perf` | 0,214,1712,811 | 7 | 1×12 2×65 3×3 | 4.45, 4.47; 3.75, 3.93 |
| M42 loaded, `perf` | 0,214,1712,811 | 7 | 1×12 2×66 3×2 | 4.13, 4.18; 3.62, 3.48 |
| M42 bare (GMCP), `perf` | **0,214,1275,587** | **17** (console 1290 wide, a 412 px column at x 1306, a band y 801–1025) and a second commit of 1306,854,412,44 at +3.5 ms | 2×10 3×67 4×3 | 5.11, 5.01; 4.53, 4.84 |

All 8 bare runs have the split layout, all 8 loaded runs the full one, on
both profiles; every bare run carries the series' own NOTE ("Mudlet's text
area is not [0, 214, 1712, 811]"), which the reduction did not act on. The
window is the same (caret row 1028 in both). What differs is the profile:
bare Mudlet has no XML, so Mudlet installs its default packages
(`enable-accessibility`, `run-lua-code`, `generic_mapper` are in its binary);
the loaded profile is copied in as `current/…xml` and replaces them. Without
GMCP (M41) the default profile drew the full layout; with GMCP it changes.
What exactly appears was not seen (no picture in the dumps): one screenshot of
a bare Mudlet with GMCP (`xwd` of :77) settles it.

Consequences: (a) M42's bare-vs-loaded comparison for Mudlet is confounded,
so its verdicts (−0.9 to −2.5 ms) are void; (b) the loaded profile is not
"bare plus load" but "the default packages replaced by the load"; (c) the
honest comparison is loaded M42 against M41 bare, the same picture: means of
the run medians / slow tenths

| | M41 bare | M42 loaded | Δ |
|---|---|---|---|
| `perf` u | 4.46 / 5.10 | 4.16 / 4.88 | −0.3 / −0.2 |
| `perf` c | 3.84 / 4.32 | 3.55 / 4.03 | −0.3 / −0.3 |
| `bal` u | 8.83 / 11.39 | 8.85 / 11.76 | 0.0 / +0.4 |
| `bal` c | 8.91 / 11.41 (by text, r9 F2) | 8.62 / 11.99 | −0.3 / +0.6 |

Across two series the same day, Firefox as control reads the same (M42
6.3 / 7.3 against M41 6.2 / 7.3). Under 1 ms everywhere: the load and the
GMCP it handles cost Mudlet nothing measurable. Typed Mudlet: the echo's
text-area commit ends 5 ms (`perf`) / 12 ms (`bal`) after the key, the reply
comes ≥ 32 ms after it, so the rule never takes the echo.

## F3. Cockpit's first commit

`ck-bg.mjs`, quiet stretches = from 60 ms after a reply to 5 ms before the
next key (c) or reply (u):

| | background commits | rate | sends of 79 a background commit beats (expected) |
|---|---|---|---|
| Cockpit u, 4 runs | 0 in 118 s | < 0.03/s | 0 |
| Cockpit c, 4 runs | 32–41 per run | 1.1–1.3/s | 0.7–1.2 |
| tt++ bare c, 4 runs | 32–39 per run | 1.1–1.3/s | 0.6–0.8 |

The panes did not repaint: what the bench varies per reply is `mp`, which
the status pane's state does not hold (`status_state.lua` payload), and
nothing else they show changed. So in M42 Cockpit's panes were idle in the
picture; the c background is kitty's cursor, as in bare tt++. The typed
echo (`ck-echo.mjs`): 2–4 commits after the key, the last at 36–38 ms
(median) on `perf`, 46–47 on `bal`; the reply comes ≥ 48.5 / 56 ms after the
key; 0 sends on `perf` and 1 and 3 on `bal` where an echo commit could fall
after the reply. Either way, under 2 % of sends, under 0.1 ms on any cell.

The first commit is honest: **8.5 / 12.9 (u), 7.9 / 12.0 (c) on
`performance`; 12.0 / 15.5, 11.8 / 16.7 on `balanced`.** The second commit
(in 50–79 of 79 sends, +9.8–11.8 ms, kitty's repaint delay after a second
chunk from tmux) may hold the rest of the reply; the damage is the whole
window, so the dumps cannot tell what each holds. The same holds for loaded
tt++ (second commit in 48–79 sends) and not for bare tt++ (one commit): the
three rows are "the first picture with the reply in it". Limits to state:
panes idle (in a fight they repaint, and a pane paint just before the text
can delay it by up to kitty's 10 ms repaint delay; not measured); kitty, not
the owner's alacritty; the key → wire step of the typed command is 12–13 ms
(`perf`) and 16–18 (`bal`) against tt++'s 4–8, outside these figures.

## F4. Validity

- Profiles: the run log's "before" line reads `balanced` for the
  `performance` blocks because it is taken before the block sets the profile;
  every state line inside the blocks (14 a block) reads `profile=performance
  epp=performance platform=performance` for `m42-p-*` and `balanced /
  balance_performance / balanced` for `m42-b-*`. Order as run: p r1, b r1,
  b r2, p r2 (ABBA by profile and order).
- Power: `Full` → `Not charging` (p r1), `Not charging` (b r1, b r2),
  `Not charging` → `Charging` (p r2). Never `Discharging`, so mains
  throughout; log `AC/online` too next time.
- `LockedHint=no`, `dpms=1`, workspace 9 in all 56 state lines; load ≤ 1.03.
- Hyprland idle: 1.9 → 1.4, 0.6 → 2.3, 0.6 → 2.6, 0.6 → 1.6 %: normal, no
  climb.
- 48 runs, 0 INVALID; 8 NOTEs, all the bare Mudlet layout (F2).
- `/home/ole/MUME`: porcelain 0, nothing newer than the stamps after every
  block, and again now.
- Text: Cockpit "next commit" c `perf` 439.9 is the next key's echo; and the
  "smoke tests" sentence on Mudlet's window ("a text area other than M41's")
  was the first sight of F2, taken for a workspace effect.

## F5. The chart and the wording

By r9's rule: Cockpit against bare tt++, Δ median / slow tenth +2.1 / +1.8
(u), +1.4 / +2.2 (c) on `performance`, +4.1 / +3.4 and +4.0 / +3.8 on
`balanced`, run spreads ≤ 0.7 ms: **joins, as its own row** (first commit
only). tt++ loaded: no cell differs. Mudlet loaded against M41 bare: no cell
differs (F2). Mudlet's chart row stays **M41's** (4.5 / 5.1 u, 3.8 / 4.3 c
on `performance`; 8.8 / 11.4 u, 8.9 / 11.4 c on `balanced`), because M42's
bare row is a different picture, and the loaded row agrees with M41 within
0.3 ms. If the screenshot shows that what bare Mudlet adds with GMCP is
something every Mudlet user on MUME gets from a fresh profile, a footnote can
say so with M42's 5.1 / 5.9 and 10.6 / 13.7.

**Must fix before the report.** (1) `m42-numbers.mjs`: do not pair loaded
Mudlet with M42's bare Mudlet; compare it with M41's bare row, or mark the
M42 bare row as another layout. (2) Drop Cockpit's "next commit" figure from
the stage file, JSON and page. (3) The stage file: replace the Mudlet
verdict, and say that the synthetic tt++ handlers are lighter than Cockpit's.
(4) For any rerun: keep each loaded run's stats and logs, check them against
the number of sends, and give bare and loaded Mudlet the same layout (an
empty profile XML for bare, or the load installed as a package on top of the
default profile).

**For the stage file:**

> M42 verdict (r10): tt++ and Mudlet with a load like MUME Cockpit's read the
> same as bare (tt++ within 0.6 ms, Mudlet within 0.3 ms of M41's bare row;
> under 1 ms on both profiles). M42's own bare Mudlet is not the comparison:
> with GMCP its fresh profile draws another layout (all 8 runs carry the
> text-area NOTE) and reads 0.9–2.5 ms slower; the loaded profile replaces
> the default packages and draws M41's picture. MUME Cockpit (tt++ + Lua +
> tmux, in kitty) is 1.4–2.2 ms behind bare tt++ on `performance` and
> 3.4–4.1 on `balanced`; the first commit after the reply is its text (no
> background commit in the unprompted runs, about 1 send in 79 in the typed
> ones), measured with the panes idle. It joins the chart as its own row;
> Mudlet's row stays M41's.

**For the report:**

> With a load like MUME Cockpit's (168 triggers, 263 aliases, 22
> highlights, GMCP handlers and a log of every line), tt++ and Mudlet read
> the same as bare. MUME Cockpit itself, which adds tmux and Lua to tt++,
> shows the text 8.5 ms after the server sends it (12.9 in the slow tenth)
> on `performance`, about 2 ms after bare tt++, and 12.0 / 15.5 on
> `balanced`, about 4 ms after. Measured in kitty with its panes idle; the
> owner runs it in alacritty.
