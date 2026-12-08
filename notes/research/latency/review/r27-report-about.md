# r27: the regenerated report and About's Response time (stage 100 goal 4)

Reviewer: independent, read-only (nothing built, tested or started; no
browser). Stage 100 goal 4: About against the owner's brief, the report
against stage 100's series, older sections against what stage 100 changed,
the screenshots against the text.

- **Commit:** `feat/100-report` = `db133389` (4 commits on `main` 7ff9bd6f),
  worktree `.claude/worktrees/feat-100-report`.
- **Run:** `build-latency-page.mjs --check --final`: clean (176 keys, 16
  verdicts; its HTML is 89 277 characters, the same as the committed
  `public/latency.html`); `--about`: the text in `about.tsx:102–106`.
- **Read in full:** About's `RESPONSE TIME` (`src/chrome/frames/about.tsx`);
  `public/latency.html` (its text); `page/facts-100.json`; the builder's
  About block and `picWords`/`costRange` (`build-latency-page.mjs:640–652,
  996–1045`); stage 100 (goal, M55–M58); stage 99's owner feedback
  (`99-…md:1435–1452`); `s100/m55b-, m56b-, m57-, m58-reduced.txt`; the five
  `docs/stages/img/100-*.png`.
- **Read in part:** `facts-97.json` (`m51.*`); `s100/m56-reduced.txt`
  through stage 100's M56 table; r19, r22 (format, S1, F15–F19).

**Verdict: PASS with notes.** Every stage 100 figure on the report matches
the stage file and the reduced files; the wording rules hold (the resting
vignette "invisible per step, at the same tempo"; M58's default-Firefox
watts not printed; only ADR 0200 and 0201 described as built, the
scrollbar hide, fog rate and sleep vignette as unchanged); `unobserve-count`,
`powerprofilesctl`, Linux and "our laptop" are only in the report. About
follows the brief sentence by sentence. Nothing must be fixed before the
merge; F1–F4 are should-fix (one wording each, F3 a rendering issue).

## Checked and right

- **About, the brief's parts in order.** On a par with tt++ and Mudlet with
  instant paint; without it somewhat behind, the odds of one more screen
  picture, 16.7 ms at 60 Hz, a risk every measured client has; the best:
  Firefox with instant paint, else Chromium, and the performance power
  mode; then Firefox and Chromium (as `  key  text` rows, see F7); how to
  set it, restart, every site, undo; no system, laptop or `unobserve-count`
  (the builder refuses them). Four sentences in the paragraph, three a row.
- **"On a par".** Performance profile: instant paint 6.2 / 5.9 against
  tt++ 6.7 / 6.5 (level by r9) and Mudlet 4.5 / 3.8 (1.7 / 2.1 ms ahead);
  the builder fails beyond 3 ms. Holds on performance only (F1).
- **Firefox "about one screen picture later".** Reply to your command
  21.5 against 5.9 (15.6 ms, 0.93 picture, performance, M41); while a timer
  pulses or bars slide 24.7–26.9 against 11.4–12.1 (12.6–15.5 ms, balanced,
  M51). `picWords` → "one" at both ends (the low end at 0.754, just over its
  0.75 edge: F9).
- **Chromium "a third to half a screen picture later".** 12.1 − 5.9 =
  6.2 ms (0.37) to 21.3 − 11.4 = 9.9 ms (0.59), against Firefox with instant
  paint, which is the base the row's previous sentence sets. The report's
  "a third to nearly half" (line "Chromium: about 20 to 21 ms") is against
  Chromium's own still page (r19 S1); both right for their base (F8).
- **"The performance power mode helps here too."** Chromium text on its
  own 8.9 (performance) against 14.1–14.3 (balanced); asserted by the
  builder.
- **Stage 100 figures on the report**, each against the stage file and the
  reduced file:
  - Statistics (M55b): 29.2 → 15.2 ("about 29 … about 15"), slowest tenth
    47.4 → 34.8 ("47 → 35"), four runs a side, watts level; Firefox 33.6 →
    33.5, instant paint 8.7 → 9.1; 200 ms slides, half a second after the
    death line. Built in Blink (ADR 0200, 82896a5b).
  - Resting vignette (M56, M56b): "about 19 against about 12 standing, about
    6 W more" (M56 19.4 / 11.9, +5.9 W); 18.2 → 14.2 six runs a side; 32.6 →
    30.9; −3.8 W; instant paint 11.1 → 11.9 "the still page's floor", the same
    watts (−3.80); Chromium keeps twelve (M56 slow tenth +6.2); sleep keeps
    twelve. "Invisible per step, at the same tempo": as required. Built in
    Gecko (ADR 0201, 830322ca).
  - Fog (M56): 19.5 against 11.9, 4 Hz no gain, unchanged.
  - Scrollbar (M58): 400 ms; 15.8 → 10.0 W under instant paint; +1.7 to
    +2.5 ms; a kill every 1–1.5 s; unchanged. Default Firefox's 13.3 W
    (one 31.65 W run) not printed.
  - M57: "changed nothing we could measure … three runs a side, at most
    0.3 ms apart" (|B − A| 0.1–0.3, all level).
  - 66 movers.
- **Linux** appears in the report only where it is the measured setting or
  a Linux-only how-to (eight places: the chart's method note, the lead
  line, `powerprofilesctl`, "tested on Linux only", the M52 tip's
  conditions, the GTK overlay scrollbar, "things that move", "One
  machine"). About names no system in Response time (Credits' "MMapper runs
  on Windows, macOS and Linux" is a fact about MMapper, not the
  measurement: right to keep).
- **Screenshots.** `100-about.png` shows exactly `--about`'s text;
  `100-report-moving.png` the "Text while things move" and "Everything
  else that moves" sections as built; `100-report-tips.png` instant paint,
  the second setting with M57's sentence, Chromium; `100-report-top.png`
  and `100-report-phone.png` the main chart first. Text and pictures agree.

## Should-fix

### F1 — should-fix: About's "on a par" holds on the performance profile only

About opens "MUME Cockpit in Firefox with instant paint is on a par with
tt++ and Mudlet" without a condition, and only later advises the
performance mode. On balanced (many laptops' default) the report says
instant paint is 3 to 4 ms behind both (12.0 against tt++ 7.9 and Mudlet
8.8), beyond the builder's own 3 ms "on a par" limit. The report itself
conditions it ("That takes two things: Firefox with instant paint … and a
laptop on its performance power profile"). Suggested, within the brief
(no laptop, no system named): "On a computer in its performance power
mode, MUME Cockpit in Firefox with instant paint is on a par with tt++ and
Mudlet." and let the last sentence of the paragraph keep "and set the
computer's power mode to performance". Add an `assume`/check that the
claim is made on `perf.*` (it is; only the sentence lacks it).

### F2 — should-fix: "a risk every client we measured has to some degree" has no sentence behind it in the report

The owner's claim is sound (every millisecond a client takes, and its
spread from reply to reply, is a chance that its picture misses a refresh
and waits for the next one; tt++'s typical 6.7 and slowest tenth 10.5 ms
come from its 10 ms tick, Mudlet's 4.5 / 5.1, Chromium's tail to 21 ms),
and the report has the data (every client's slowest tenth). But nowhere
does the report say it: "The picture handed over, not the light" says the
screen then shows the picture "up to 16.7 ms later, the same for every
client", which a reader may take to mean the opposite (no client ever
waits a picture more than another). The stage files 93–96 have no
per-client "missed refresh" figure either; nothing was measured at the
light. Suggested: one sentence in that bullet, e.g. "So a client's time
matters as the odds that its picture misses a refresh and waits for the
next: a few milliseconds are a small chance, every client we measured has
some (tt++'s tick, Mudlet's and the browsers' slowest tenth), and about
17 ms is one picture." The figures are already keys; no new data needed.

### F3 — should-fix: "set it to 0" and "-1" read as "o" and "-ı" in About's font

In `100-about.png` the body face (Cormorant Garamond, old-style figures)
draws "set it to 0" as "set it to o" and "set it back to -1" as "-ı". A
non-technical player types what they see. The report puts `0` and `-1` in
`<code>` (as `100-report-tips.png` shows). About's token regex
(`about.tsx:226`) makes `about:config` and `layout.frame_rate` a
`.wc-about-cmd` but not the values. Suggested: make "0" and "-1" in the
Firefox row tokens too (e.g. match `\bto 0\b` / `-1` there, or a `{cmd}`
for the values), and update `about.spec.ts:203` and the unit test's
expected list. ("16.7 ms on a 60 Hz screen" reads fine.)

### F4 — should-fix (low): Chromium "about as soon as Firefox with instant paint" against the report's "about 2 ms behind tt++"

On a still page Chromium's text on its own is 8.9 against instant paint's
6.2 (performance, 2.7 ms) and 14.2 against 12.0 (balanced, 2.2 ms). The
builder accepts anything under a quarter picture (4.2 ms). About then
reads as a chain: instant paint ≈ tt++, Chromium ≈ instant paint; the
report says instant paint is level with tt++ but Chromium is "about 2 ms
behind tt++". Within the same About, 1.7–2.1 ms is "on a par" with Mudlet,
so this is consistent in scale, but the reader of the report sees a
difference About does not. Suggested: "about as soon as Firefox with
instant paint, a few milliseconds later" or "a little later than Firefox
with instant paint", or leave it (the owner's brief does not ask for this
sentence at all).

## Notes

### F5 — note: the screenshots are not in the stage file yet

Goal 4 says "screenshots in this file"; `docs/stages/100-the-last-latency-pass.md`
has no `img/100-*` reference. Presumably the test guide will add them;
recorded so it is not missed.

### F6 — note: About says nothing of the weather, the commonest mover

The Firefox row lists "the reply to your own command, and text while a
spell timer pulses or a group-mate's bars slide". The sky is on by default
and costs Firefox as installed more than either in the typical reply for
text on its own (a cloudy day 15.3 against 5.9, performance), as do a
resting character (18.2 against 11.8) and a kill with the Statistics pane
(33.6 against 8.7 with instant paint). Not wrong (a subset), and the brief
asks for brevity; "text while something on the page moves, such as the
sky or a pulsing spell timer" would cover all of them in the same length.

### F7 — note: "a heading Firefox and a heading Chromium" are key rows

The brief says headings; the builder makes them `  key  text` rows so the
contents rail is unchanged (comment at `build-latency-page.mjs:1004`).
In the screenshot they read as small-caps labels beside the text, like
WHAT IS INSIDE's rows: a fair reading of "heading" for this leaf. The
owner sees it in `100-about.png`. Cosmetic: the rows' text column starts
about 15 px left of WHAT IS INSIDE's (the key column is sized per section).

### F8 — note: two bases for Chromium's "a third to half"

About's range is against Firefox with instant paint (the row's preceding
sentence); the report's "a third to nearly half" in "Text while things
move" is against Chromium's own still page. Both correct for their base
(r19 S1), but a reader comparing them sees "half" in one and "nearly half"
in the other.

### F9 — note: Firefox's "one screen picture" sits on `picWords`' edge

The low end of Firefox's cost range is 12.6 ms = 0.754 picture, just over
the 0.75 boundary between "half" and "one". A rerun that moves M51's
figures by 0.1 ms would make it "half to one screen picture" and the
builder would then fail the owner's wording ("must read about one screen
picture"): the failure is the right behaviour; worth knowing.

### F10 — note: "on a par with Mudlet" against the report's "Mudlet is faster"

The report's short answer says "As fast as tt++ … Mudlet is faster" (1.5 ms
ahead for text on its own, 2 ms for your command). About's "on a par with
tt++ and Mudlet" is the owner's own phrase and within the builder's 3 ms
rule, so no change; the previous About's "within about 2 ms of Mudlet" was
more exact. powwow, faster than every client, is not in About (the report
says it): as the brief.

### F11 — note: small stale lines beside the page

- `facts-100.json` `_readme`: "M56b and M57 when they have run": they have.
- `facts-100.json` `moving.dates.what` lists "stage 100 M55b/M56/M58", not
  M56b, whose figures the page prints (the date range stays 6–8 December).
- The report's "What we did not measure → The weather" lists the series of
  other runs as "the balloons, the moving timers and bars, the Statistics
  pane, the resting vignette, fog and the start page"; "How we measured →
  Things that move" also names the list's scrollbar. Add it in the first
  for symmetry.
- "A resting character" quotes M56's "about 19 ms" then M56b's "18.2 →
  14.2" in the same bullet; both hold ("about"), "about 18" would match the
  final series.
- `about.tsx:226`'s token regex still lists `powerprofilesctl set
  performance` and `gfx.vsync.compositor.unobserve-count`, no longer in
  About: harmless, could go with F3.

### F12 — note: About's performance-mode advice is unhedged

About says "set the computer's power mode to performance" for every
computer; the report says it was measured on one laptop only, that Windows
and macOS's highest mode is "the likely equivalent" and a desktop "probably
awake already". About's brevity is the brief's; the report link follows
directly. Nothing to change unless the owner wants "on a laptop".
