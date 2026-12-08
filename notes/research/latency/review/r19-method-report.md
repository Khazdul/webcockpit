# r19 — method review of the regenerated report and About (stage 99 goal 4, `feat/99-report` b12d567f)

Read-only, 2026-12-08. Material: `public/latency.html` (built by
`notes/research/latency/page/build-latency-page.mjs` from `review/r8-final-numbers.json`,
`review/r10-m42-numbers.json`, `review/m54-numbers.json`, `page/facts-97.json`), About → Response time in
`src/chrome/frames/about.tsx`, the screenshots `docs/stages/img/99-{about,report-top,report-phone,report-moving,report-tip}.png`,
against r12, r15 (M51), r16 (M48b), r17 (M54), r18 (M52) and the stage file's goal 4. No browsers, no builds.

`build-latency-page.mjs --check` and `--check --final`: clean, "would be 84114" characters; the committed page is
84114 characters (84533 bytes, UTF-8), so the committed page is the generator's output. About in the source is the
text `--about` builds.

## Verdict: PASS with must-fix (M1–M4, wording/one template each; no figure or verdict changes)

## Checked and right

- **Main chart first.** The performance chart is the page's first block after the title and lead (99-report-top,
  99-report-phone). About has no chart and five sentences (the generator refuses more than six).
- **Label kept.** "MUME Cockpit for the terminal (tt++ + Lua + tmux)³" on both charts; the tables add "through MMapper,
  the second series", as r12 F3 settled.
- **powwow row and footnote (r17).** Performance 1.7 / 1.9, 1.1 / 1.3; balanced 2.8 / 4.6, 2.9 / 5.0. Footnote 4 is
  r17's allowed text (plus "a terminal client like tt++, in kitty, with no definition file") with anchors 6.2 / 10.8
  and 6.1 / 7.0 against 6.7 / 10.5 and 6.2 / 7.3. "about 4.5 ms ahead" (6.2 − 1.7) matches r17's same-series −4.4/−4.9.
  "about 1 ms later ... typed command on the balanced profile" is r17's +1.13. The tick reason is r17's one-line
  reason. r17 N4's kitty caveat is in "What we did not measure". The N1 sentence r17 rejected ("can only make it read
  faster") is not on the page.
- **On a par (About).** The generator writes "level with" only when both scenes are level by the page's rule, else
  "within about N ms", and fails above 3 ms. Result: "level with tt++ and within about 2 ms of Mudlet" (6.2 / 5.9
  against 6.7 / 6.5: level; against 4.5 / 3.8: 1.7 / 2.1). That is the owner's "on a par (within a few ms)" without
  contradicting the report's "Mudlet is faster". powwow is named as "faster still". Correct.
- **M51 (r15).** Moving text: instant paint 11–12 (11.4 / 12.1), Firefox as installed 25–27 (24.7 / 26.9), Chromium
  19.5–21.3 / "about 20 to 21", before 44–59 (run range 44.1–59.3). The group is not called faster. No CPU figure set
  against M46. No "no visible change" anywhere.
- **M48b (r16).** Start page 13.0–19.4 W against 9.0–14.8 W as installed (8.95 half-up; r16 wrote 8.9: the page's own
  convention, keep), "3.5 to 4.6 W more, which we have not traced", before 36.4–38.8 W. No "about default Firefox's
  watts", no "pixel-identical", no "~100 pictures cost the rest".
- **M52 tip (r18).** Cases named (night or cloudy sky, pulsing spell timer; "not with balloons" / "With balloons flying
  nothing"); "It must be 0: 1 changes nothing"; night 20.5 → 14.7, cloudy 19.8 → 16.1, "three runs a side; every run
  with the setting was faster than every run without", no "significant"; pulse "about 4 ms ... 2 to 7 depending on the
  session ... strict rule ... block means and ranks agree" (r18 F1); group "about 2 ms, not certain"; still "0.3 ms
  later, no difference we could measure" (N2); slow tenth 1.1–3.8; at most 0.16 W (N4); scope Linux / Wayland / 60 Hz
  / Firefox 161.0.1, "on a faster screen ... shorter" (N3, F5); restart, every site, undo, both bugs. M50's −8 is not
  used. The report has no "nothing changes".
- **Rounding** of every new figure checked against r15 F9, r16 F11, r17 and r18's tables: all right.
- **Screen pictures.** 1000/60 = 16.7 → "about 17 ms". About's words are computed against Firefox with instant paint:
  Firefox as installed, your command 21.5 − 5.9 = 15.6 ms (0.94 picture) and moving 12.6–15.5 (0.76–0.93): "about one".
  Chromium, your command 12.1 − 5.9 = 6.2 ms (0.37: "a third", performance) and moving 19.5 − 12.1 = 7.4 to
  21.3 − 11.4 = 9.9 ms (0.44–0.59: "half", balanced, same-state pairs): "a third to half" is backed in About.
  (The two scenes come from different profiles; on balanced your command in Chromium is 9.0 ms later, 0.54 — still
  inside the words.)

## Must-fix

**M1. The pulse's figures are reversed in the tip.** "about 4 ms sooner on average (24.6 against 20.5)" reads as 24.6
with the setting; the night line beside it puts the with-figure first ("14.7 ... against 20.5 without"). `m52.pulse`
is [without, with]; the template (`build-latency-page.mjs`, the "While a spell timer pulses" `<li>`) calls
`factAt('m52.pulse', 0)` then `factAt('m52.pulse', 1)`. Swap them and name the side:
> While a spell timer pulses about 4 ms sooner on average (20.5 against 24.6 without the setting), from about 2 to 7 ms
> depending on the session.

**M2. "Firefox as installed and Chromium are unchanged."** (`quietPara`, "Instant paint and things that move", power
section.) True for ADR 0197 in stage 98; false since ADR 0198 is built (`stepAll.built`): the same paragraph's own page
says Chromium went from 44–59 to 19.5–21.3 ms. Replace the sentence (under `STEP_ALL`) with:
> Since then they move in the same steps in Firefox as installed and Chromium too, which lets the text through sooner
> there (text while things move).

**M3. About's tip leaves out the restart and the scope.** The pref is read at startup only (r18 F5, `mirror: once`); a
player who sets it without restarting sees nothing. r18's allowed wording has both "then restart Firefox" and "It
applies to every site in that Firefox". Replace About's fourth sentence (`aboutTip`) with:
> Without instant paint, setting gfx.vsync.compositor.unobserve-count to 0 (then restart Firefox; it applies to every
> site) brought text about 4–6 ms sooner on our laptop under a night or cloudy sky or a pulsing spell timer (not with
> balloons).

(Still five sentences.) Optional, r18 N2: "..., with no change we could measure on a still page." before the period.

**M4. "but for its tick's phase where footnote four says so"** ("The third series"). The page's footnote 4 is the
performance chart's, which has no tick note; the tick note ("Bare tt++'s typical text on its own read 6.5 there against
7.9 here") exists only in the balanced chart's SVG/PNG, whose footnotes the HTML does not show. A reader cannot find it.
Replace with:
> Beside it ran bare tt++ and Firefox with instant paint as the links to the first series: Firefox read the same there
> as on the chart, and so did bare tt++, except its typical text on its own on the balanced profile (6.5 against 7.9:
> its tick's phase; its slowest tenth was level).

(Figures from data refs, as the footnote's `tickNote` does.)

## Should-fix

**S1. Report, Chromium while things move: "a third to half a screen picture later."** Here the base is Chromium's own
still page: 19.5–21.3 against 14 is 5.5–7.3 ms (M51 still 14.0–14.3: 5.2–7.3), 0.33–0.44 of a picture. `picWords`
calls 0.42–0.75 "half", so 0.44 becomes "half". Nearest-fraction it is defensible; plainly it overstates. Either move
the bin edge to 0.45 or write:
> about 20 to 21 ms, against about 14 on a still page: a third to nearly half a screen picture later.

About's "a third to half" is against instant paint and is backed (above); keep it.

**S2. Report, Chromium bullet under "Where it is not": "While anything on the page moves, such as ...".** Not
"anything": under a calm sky Chromium is not later (8.0 against 8.9), and with a balloon it is 28–29 ms, not 19.5–21.3.
Replace with:
> While a spell timer pulses or a group-mate's bars slide in a fight, Chromium holds the text back: 19.5 to 21.3 ms,
> against about 14 on a still page (on the balanced profile; text while things move).

**S3. About, "text while something on the page moves".** Same over-reach for Chromium (sky: nothing; balloons: about
one picture against instant paint). The generator already has the cases (`MOVING`) but does not use them. Replace with:
> Without instant paint the reply to your own command, and text while a spell timer pulses or a group-mate's bars
> slide, come later: about one screen picture in Firefox as installed, a third to half a screen picture in Chromium
> (a picture lasts about 17 ms on a 60 Hz screen).

**S4. "we checked that this first picture held the whole reply in every send."** r17 proved it for bare powwow (632 of
632); for the loaded row it is inferred (first commit at the bare row's latency). Write "in every send of bare powwow".

## Notes

- About's "What helps" names instant paint, the performance profile and the tip, not the weather switch, though calm
  weather costs Firefox as installed about 9.5 ms (text on its own). Goal 4 asks for "which settings help"; optional:
  "..., and turning the weather effects off in Settings" or leave it to the report.
- 99-about.png: the code chips inside parentheses render as "( powerprofilesctl set performance )" with spaces from
  the chip padding. Cosmetic.
- r18 F3's corrected balloon watts (+0.10 W) are not on the page; "With balloons flying nothing" is about the text
  and is right. Nothing to add.
- After M1–M4 (and any S-items) regenerate with `--final` and rerun `--check`; About's unit/e2e tests that pin the
  text need the same change.
