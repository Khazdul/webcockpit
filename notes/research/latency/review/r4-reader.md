# Reader and claims review of the public report, stage 93, 2026-12-05

Reviewed: `public/latency.html` (text, inline SVG labels, tables), the five
PNG charts in `public/latency/`, and `RESPONSE TIME` in
`src/chrome/frames/about.tsx`. Checked against `r4-method.md` and
`r4-numbers.json`. Read-only: no browser, test or build was run.

Two reviews, kept apart. Each list is ordered must / should / could. Every
replacement figure is taken from `r4-numbers.json`.

---

## A. Reader

The reader: a MUME player who fights PvP with tt++ or Mudlet through
MMapper, not a developer, sceptical of a maker measuring their own client.

### Must

**A1. The short answer never gives the gap to tt++ for the client as it is
first opened.**
Quoted: "The weather effects were off in the figures above; they are on when
you first open MUME Cockpit."
Why: the three headline lines are the best page state. The state a new user
gets (Firefox as installed, weather on) is the worst one for text on its
own, and its gap to tt++ is printed nowhere on the page. The sceptic's first
question is "what do I get if I just open the link", and the answer has to
be worked out from two paragraphs. This reads as the good numbers first and
the default in the small print.
Replacement, as the first line under "The short answer" figures:
"As you first open it (Firefox as installed, weather effects on, laptop on
balanced): text that arrives on its own is about 6 to 7 ms behind tt++, and
the slowest tenth about 14 to 16 ms behind; the reply to your own command is
about 16 to 17 ms behind. The lines below show what each choice changes."
(JSON `compare`: `ff.clear.text.own` against `tt.mm.text.own` 5.9–6.8, slow
tenth 13.8–16.3; `ff.clear.text.cmd` against `tt.mm.text.cmd` 16.2–17.3.)

**A2. No plain sentence says the terminals led.**
Quoted: "This is where a browser is behind: Firefox with the setting is
about 5 to 7 ms behind tt++."
Why: "this is where" tells the reader the browser is not behind elsewhere,
two lines after the page said it is 3 to 4.5 ms behind. And of the three
browser states it names only the best gap; Firefox as installed (17 to 19)
and Chromium (13 to 15) appear only further down.
Replacement: open the short answer with "On this laptop, on the balanced
profile, tt++ through MMapper was ahead of MUME Cockpit in every case we
measured: by 1 to 4.5 ms in Firefox for text that arrives on its own, and by
much more for the reply to your own command." and make the third bullet end:
"This is where a browser is furthest behind tt++: about 17 to 19 ms in
Firefox as installed, 13 to 15 ms in Chromium, 5 to 7 ms in Firefox with the
setting."

**A3. "The map moves" beside a figure that does not include the map.**
Quoted (chart 1 panel sublines): "you follow your leader; the map moves",
"a step or a look; the map moves"; (short answer) "A room that arrives on
its own (you follow your leader)".
Why: a player following a leader reads 12 to 13 ms as "text and map". The
figure is the text only. The map's own picture comes 47.8–48.4 ms after the
reply in Firefox as installed, which the page says only in "Text first, the
map just after", far below, and not in the chart that will be pasted in
Discord. For the terminals MMapper's map was not drawn at all. A sceptic
who finds this later will distrust the rest.
Replacement, panel sublines: "you follow your leader; time to the text, not
to the map" and footnote sentence: "The time is to the text. MUME Cockpit's
own map picture follows about 48 ms after the reply in Firefox (23 to 26 ms
with the setting and in Chromium); MMapper's map was hidden and not timed."
Short answer, room bullet, add: "These are times to the text; MUME Cockpit's
map follows after about 48 ms in Firefox as installed, and MMapper's map was
not timed."

**A4. Charts 2 to 5 do not say what is measured once they leave the page.**
Quoted: "The same measure with the client connected straight to the game
…", "The same measure with the weather effects off and on.", "The same
measure on the same laptop …", "MUME Cockpit in Firefox as installed, the
same measure, plain text."
Why: pasted alone, "the same measure" points at nothing, and only chart 1
says that shorter is better and that the network is left out.
Replacement: start each subtitle with chart 1's sentence, "Milliseconds
from the game's reply reaching the computer to the client handing over its
picture with the text; shorter is better. Network not included." and then
the chart's own line.

### Should

**A5. What "8.4 · 12.2" means is not in the legend.**
Why: the two numbers at the right of each row are typical and slowest
tenth, but nothing says so; and a single number where other rows have a
range is unexplained (it is the middle of two runs that were within 1 ms).
Replacement, one more legend entry: "numbers: typical · slowest tenth, ms;
a range is lowest to highest run". See B6 for the single numbers.

**A6. "The early and the late reading" is never explained.**
Quoted (charts 3 and 5, table note): "the pale bar spans the early and the
late reading of the same replies".
Why: there is no gloss anywhere on the page. The pale bar means "lowest to
highest run" in the legend and something else on these rows.
Replacement: "While the weather is drawing, two pictures can each be the
first that holds the text, and we cannot tell which; the pale bar on these
rows runs from the earlier to the later one." Add one sentence saying the
same under "How we measured".

**A7. Nothing about the way out: from key press to the command leaving.**
Why: a PvP player's first worry is the flee key, not the incoming line. The
page measures arrival to picture only and never says that typing-to-send was
not measured.
Replacement, in "What this does not show": "Only the way in. We timed the
game's text from arriving to being in the picture. The time from your key
press, alias or trigger to the command leaving the client was not measured
for any client."

**A8. Nothing about load: a busy fight, triggers, a burst of lines.**
Why: every reply was a single one on an idle client. The reader plays with
hundreds of actions and highlights and asks whether the numbers hold in a
fight with spam.
Replacement, same section: "One reply at a time. No client had a profile of
triggers and highlights loaded, and replies came singly, not in the bursts
of a large fight. We did not measure that." (Confirm the first half against
the bench setup before printing.)

**A9. The ping sentence is at the very end.**
Quoted: "It is usually many times larger than anything on this page, and a
better connection gives you more than any setting here."
Why: this is the sentence that tells the reader how much any of it matters,
and it is the most honest one on the page. It belongs in the short answer.
Replacement, after the three bullets: "For scale: your connection to the
game is usually many times larger than any difference on this page."

**A10. "So your own numbers … may be better" reads as spin.**
Quoted: "So your own numbers, with a voice chat and other programs open, may
be better than the balanced figures on this page."
Why: a guess, in the maker's favour, from one unplanned evening. A busy
machine can also be slower.
Replacement: "So your own numbers, with other programs open, may differ from
the figures on this page; on that one evening they were lower."

**A11. The MMapper section reads as pointing at someone else's cost.**
Quoted: "What MMapper does to tt++ and Mudlet, and what it does not".
Why: it is the second finding, before the page's own weather cost, and its
heading is about the other clients. The content is fair (it ends with the
direct comparison, where Firefox is further behind), but the order suggests
deflection.
Replacement: move it after the weather and power profile sections, or head
it "With and without MMapper" and lead with its last sentence: "Without
MMapper, tt++ is about 4 to 5.5 ms ahead of Firefox for plain text."

**A12. "What can I do" has nothing for the most common reader.**
Quoted: "On Windows and macOS: the highest-performance power mode. We did
not measure those."
Why: most players are on Windows, many on desktops. The first advice is
unmeasured there, has no steps, and the page says itself that a desktop "is
probably awake already". For a desktop Firefox user the first useful step is
the setting. The order "power profile first" is right only for a laptop.
Replacement, line under "What you can do": "On a desktop computer, start
with the Firefox setting; the power profile is a laptop matter. On Windows
and macOS none of the steps were measured: try them and look at
#perf report."

**A13. Chart 5's story has a hole that the reader sees.**
Why: the subtitle says drawing makes text wait, yet "a quiet sky" (15.4,
slowest tenth 28.7) is slower than "a moving sky" (13.0–14.9, 21.7–23.7),
which draws far more. The page states the fact in the weather section and
offers no word on it here.
Replacement, in "What this says" under chart 5: "A moving sky, which draws
all the time, was not slower than a quiet one. Our reading does not explain
that."

**A14. The short answer is not short.**
Why: seven paragraphs and about 25 figures before the first chart; the
weather paragraph alone has four ranges.
Replacement: three bullets (A1's as-opened line, text on its own, your own
command), then "What can I do", then the provenance line. Move the weather
and power paragraphs' figures to their sections and keep one sentence each.

**A15. Words without a gloss.**
- "MMapper's leg" → "the connection between MMapper and the game".
- "series" ("from one series", "four series") → "one night's batch of
  runs", or drop it outside "All numbers".
- "the processor's energy preference from balance_performance to
  performance; the governor was powersave in both" → prefix "For the
  technically minded:".
- "hands over its picture" is glossed once in "How we measured" but used
  four times before that. Put the gloss in the first sentence of the short
  answer: "hands its finished picture to the system, which shows it at the
  screen's next refresh".
- "Wayland" → drop, or "(the Wayland desktop)".

### Could

- A16. Chart 3: "weather off" and "clear day" are two oranges that are hard
  to tell apart; the row labels carry it, so only the legend is weak. Chart
  1: the three MUME Cockpit rows share one colour, which is fine.
- A17. Chart 2: the orange vertical line is explained in the subtitle only;
  add it to the legend ("MUME Cockpit in Firefox, typical").
- A18. Chart footers: "MUME Cockpit latency study, December 2026, one Linux
  laptop" → add "measured by MUME Cockpit's maker" and the page's address,
  so the pasted picture carries its source and its bias.
- A19. Chart 3's title "What the weather effects add" sits over rows where
  the weather takes time away; "What the weather effects change".
- A20. The "What this says" paragraphs under charts 1 to 3 are walls of
  ranges. One sentence per scene, as a short list, would be read.
- A21. About mixes the names WebCockpit (every other section) and MUME
  Cockpit (this one).

---

## B. Claims

### Must

**B1. "As they are played", with MMapper's window hidden.**
Quoted: (short answer) "ran through MMapper, as nearly everybody plays
them"; (chart 1 subtitle) "tt++ (in kitty) and Mudlet through MMapper, as
they are played."; (About) "both through MMapper as most play them".
Why: nobody plays with MMapper's window hidden. The review's required
wording is "MMapper's window was hidden", and it lists MMapper with its
window visible as not measured. The short answer and About omit the caveat;
chart 1 has it in the footnote while the subtitle says the opposite.
Replacement: short answer: "ran through MMapper, as most players have them,
but with MMapper's own window hidden, which is its best case". Chart 1
subtitle: "tt++ (in kitty) and Mudlet through MMapper (its window hidden)."
About: "both through MMapper, with its window hidden".

**B2. Encryption: the page does not say that MUME Cockpit's own connection
was not encrypted.**
Quoted: "MMapper always encrypts its connection to the game, so the runs
through MMapper were encrypted on that leg and the direct runs of tt++ and
Mudlet were not. In real play every client encrypts."
Why: by the stage file (`docs/stages/93-latency-improvements.md`, "the
MMapper leg carries TLS on loopback and the direct runs do not … or
WebSocket TLS for the browser") the browser runs were unencrypted too. So in
chart 1 the terminals carry encryption and MUME Cockpit does not. The page
names only tt++ and Mudlet, and chart 1's footnote has no word on it (chart
2's does).
Replacement: "… so the runs through MMapper were encrypted on that leg.
MUME Cockpit's connection and the direct runs of tt++ and Mudlet were not.
In real play every client encrypts; we did not measure what that costs."
Chart 1 footnote, add: "MMapper's leg was encrypted; MUME Cockpit's
connection was not."

**B3. "Changed more than anything else" is false after a command.**
Quoted: "The laptop’s power profile changed more than anything else."; "On
this laptop it changed more than the choice of client did."
Why: after a command the profile gave Firefox as installed 3.8–5.0 ms
(`profile.gain.ff.text.cmd`), the setting gave 10.5–13.3
(`ffs.off.text.cmd` against `ff.off.text.cmd`), and the choice of client is
17 to 19 ms. The sentences hold only for text that arrives on its own (gain
6.1–6.3 in Firefox, 5.8–6.0 in Chromium, against 3 to 6.5 ms between
clients).
Replacement: "For text that arrives on its own, the laptop's power profile
changed more than the choice of client did: about 6 ms in both browsers.
After your own command it gave Firefox as installed about 4 to 5 ms, less
than the Firefox setting (about 10.5 to 13.5 ms)."

**B4. One figure for "weather on" without the two-states sentence.**
Quoted: (short answer) "With them on, in Firefox as installed, text on its
own typically took 14.7 to 14.8 ms instead of 11.9 to 12.3 ms"; (About) "In
Firefox as installed they make text that arrives on its own about 2.5 to 3
ms later"; (What you can do) "Text on its own with the weather on is about
2.5 to 3 ms later than with it off".
Why: forbidden claim "one figure for 'weather on' per browser as if it were
a state"; the per-run range may be printed only with the required sentence.
The weather section has it; these three places do not.
Replacement: short answer: "With them on the page is either under a quiet
sky or a moving one, and our runs held both in shares we did not control.
In those runs, in Firefox as installed, text on its own typically took …".
About: "In our runs, which mixed a quiet and a moving sky, they made text
that arrives on its own about 2.5 to 3 ms later in Firefox as installed".
What you can do: "In the runs as they fell, text on its own …".

**B5. "At most about 1 ms" for Chromium contradicts the page's own 17.1.**
Quoted: "Chromium: mixed. For text on its own, a clear day is at most about
1 ms later than the weather off".
Why: a cap made from the mixed runs (−0.4 to +1.1). Under a moving sky
Chromium took 17.1 ms against 14.3–14.6 (review F1: "a moving one the worse
for Chromium (+3 ms)"), and the page prints that figure two sections up.
Replacement: "For text on its own, a clear day made no difference under a
quiet sky (14.2 against 14.3 to 14.6 ms) and was about 2.5 to 3 ms later
under a moving one (17.1 ms, one run); rain is about 2 to 4 ms later."

**B6. About: the performance claim lacks its scene and "two runs".**
Quoted: "On our laptop Firefox then handed over plain text after about 6 ms
instead of 12, with no difference from tt++ connected directly in the same
profile. Only plain text with the weather off was measured that way, on one
laptop."
Why: required wording: profile, scene, one laptop, "two runs each". "Plain
text" without "that arrives on its own" covers the reply to a command, where
Firefox as installed took 20.9–21.4 ms on performance and is 15 ms behind
tt++ (F4, "must not say").
Replacement: "On our laptop Firefox then handed over plain text that arrives
on its own after about 6 ms instead of 12, with no difference we could
measure from tt++ connected directly in the same profile. The reply to your
own command gained less (about 21 ms instead of 25 to 26). Only plain text
with the weather off was measured that way, on one laptop, two runs each."

**B7. Chart 5 states the Firefox mechanism as fact.**
Quoted (chart 5 subtitle, also the PNG): "When the page has drawn nothing
for a moment, the picture with the text goes out at once; after something
has been drawn, it waits for the screen's next refresh."
Why: mechanisms inside Firefox must be given as "the measurements suggest".
The section's text does so in its first sentence; the chart, which travels
alone, does not, and its title ("What puts Firefox on the screen's rhythm")
is the mechanism too.
Replacement: subtitle "… plain text, by what the page was drawing when the
text came. The measurements suggest that Firefox sends a picture at once
when the page has drawn nothing for a moment, and otherwise waits for the
screen's next refresh. Power profile balanced." Title: "Firefox: what the
page is drawing when the text comes".

### Should

**B8. Room comparison without "not the same work" beside it.**
Quoted: (short answer) "MUME Cockpit in Firefox is about 1 to 3 ms behind
tt++; between it and Mudlet there is no difference we could measure."
(About) "A room that arrives on its own: about 12 to 13 ms in Firefox, 10 to
11 in tt++ and 12 to 13 in Mudlet."
Why: required wording: say beside the comparison that the browser's room
scene and the terminals' are not the same work. Chart 1's footnote and the
glossary do; these two places do not. See also A3.
Replacement, appended to both: "The work differs: MMapper reads the room for
the terminals, MUME Cockpit moves its own map."

**B9. Single numbers on the charts are midpoints that are not in the JSON.**
Quoted (chart labels): "8.4 · 12.2", "9.1 · 11.3", "12.1 ·", "11.9 ·",
"14.4 ·", "13.1 · 15.7", "14.1 · 16.5", "8.1 · 12.6", "8.9 · 11.2", "12.5 ·
15.7", "12.7 · 15.9", "8.6 · 10.8", "8.7 · 10.5", "8.1 · 11.6", "11.6"; all
of chart 4 ("7.4 · 11.6", "5.9 · 10.4", "12.0 · 15.2", "14.6 · 20.9", "8.6 ·
11.2", "7.1 · 11.3", "6.1 · 10.2", "25.5 · 34.9", "21.1", "14.2 · 16.6",
"6.0 · 6.8", "22.3", "12.6 · 24.3"); chart 3 "21.4 · 31.9".
Why: where two runs are within about 1 ms the label prints the middle of
the range. None of these is a measured value or a JSON value, and the rule
is not stated. Chart 3's "21.4" is the middle of the early and the late
reading (21.1 and 21.6), while the row above prints the same kind of pair as
a range ("13.0–14.9").
Replacement: print the range in every label (the tables already do), or add
to each legend: "one number: the runs were within 1 ms, the middle is
given". Chart 3: "21.1–21.6 · 31.9".

**B10. Chart 3: "Chromium, moving sky" is one run.**
Quoted (footnote): "Weather rows: the replies of two runs, sorted by the
state of the sky when they came."; row "Chromium, moving sky 17.1 · 21.8".
Why: 42 replies of one run (`weather.cr.clear.text.own@moving`, runs 1).
The text and the table say so; the chart says two.
Replacement: row label "Chromium, moving sky (one run)".

**B11. Chart 3: the rain row for Chromium is the smaller and lower share.**
Quoted: "Chromium, rain 16.0 · 20.1"; footnote "Rain: the replies that came
at about 30 pictures a second."
Why: for Chromium 147 of 238 replies came at 60 a second (18.5 / 23.9); the
runs as they fell are 16.8–18.1 / 22.0–23.4. The chart shows +1.6 ms over
weather off where the page's text says "about 2 to 4 ms later". For Firefox
the same choice picks the larger and slower share, so the rule is not wrong,
but here it flatters.
Replacement: print the rain rows per run as they fell: Firefox 16.6–18.6 ·
26.2–27.5, Firefox + setting 8.1–9.9 · 12.4–13.5, Chromium 16.8–18.1 ·
22.0–23.4, and footnote "Rain: the runs as they fell, 30 to 60 pictures a
second."

**B12. Chart 1 lacks two required caveats that chart 2 has.**
Why: "Mudlet: two runs per figure" and the encryption sentence (B2) are
missing from the chart most likely to be shared.
Replacement: add both to chart 1's footnote.

**B13. Mechanism sentences stated as shown, outside the hedged one.**
- "That is why the reply to your own command is later than text that
  arrives on its own." → "That would explain why …".
- "The setting takes the wait away in Firefox." → "With the setting the
  wait was gone."
- "those are the replies that came just after a blink"; "the replies that
  come just after a blink wait for the screen’s next refresh" → "by our
  reading, the replies that came just after a blink".
- "text that arrives then waits for the next refresh, up to 16.7 ms,
  sometimes two" → drop "sometimes two" (not in the review).
- "A laptop that is doing little lets its processor doze, and a reply has
  to wake several parts of a browser on its way to the picture. The power
  profile decides how eagerly the processor wakes." → "The results fit a
  processor that dozes when the laptop is doing little and has to wake for
  each reply; the runs show the profile's effect, not its cause."
- "A room costs more, because MMapper reads it and moves its map before it
  passes the text on" → "A room costs more; MMapper reads it and moves its
  map before it passes the text on, and through MMapper a room has one more
  line. The runs do not separate the two." (The window was hidden, so "moves
  its map" is not a drawn map either.)
- "With the weather on, the setting is what keeps the weather from costing
  text." → "With the weather on and the setting, the weather did not cost
  text."

**B14. Chart 5: "Just before the text, the page drew … spell countdowns".**
Why: F7 removed the countdowns from what puts Firefox on the rhythm. The
row is a null result, which is fine to show, but the panel heading asserts
that the page drew just before the text; at rest with countdowns Firefox
drew 0.3 pictures a second (7 % of the time). The same holds for "a quiet
sky" (61 %).
Replacement: panel heading "While the text came, the page was showing …";
row "spell countdowns (no effect)".

**B15. Power in rain against the wrong baseline.**
Quoted: "in rain the processor drew 8.3 to 9.5 W in Firefox and 6.5 to 6.7 W
in Chromium, against 2.8 to 5.2 W with the weather off."
Why: 2.8–5.2 is every client and scene (2.8 is kitty). The same scene with
the weather off drew 3.9–4.0 W in Firefox and 3.4–3.6 W in Chromium
(`packageW` of `ff.off.text.own`, `cr.off.text.own`); the review says
"against 4" and "against 3.5".
Replacement: "… 8.3 to 9.5 W in Firefox against 3.9 to 4.0 W with the
weather off, and 6.5 to 6.7 W in Chromium against 3.4 to 3.6 W."

**B16. The default-state gap to tt++ is allowed and missing.**
Why: the review's comparison table has "weather on: Firefox behind 5.9–6.8
(slow tenth 14–16)", "after a command behind 16–17". The page prints no
comparison with the terminals for the weather on. Not an overclaim, an
omission in the maker's favour. Fix as A1.

**B17. About omits "machine at rest" and "balanced".**
Quoted: "One Linux laptop, the network left out, the weather effects off."
Replacement: "One Linux laptop with nothing else running, on its balanced
power profile, the network left out, the weather effects off."

**B18. "About 2 to 2.5 ms sooner" where the review's wording is "2 to 3".**
Quoted (twice): "text with the weather on is about 2 to 2.5 ms sooner than
with it off".
Why: the gap is 1.9 to 2.7 (`ffs.clear.text.own` against
`ffs.off.text.own`). Use the required wording: "2 to 3 ms sooner". In the
"What you can do" copy the "this fits a machine kept awake …" sentence is
also missing; add "(see above for what we do not know about why)".

### Could

- B19. Rounding that trims the ends: "In rain, text is about 4.5 to 6.5 ms
  later" (4.3–6.7 → "about 4.5 to 6.5" is inside the range at both ends;
  "about 4 to 7"); "about 3 to 3.5 ms behind Mudlet" direct (3.2–3.7 → "3 to
  3.5"; "about 3 to 4"); "Chromium is about 2 to 2.5 ms behind Firefox"
  (2.0–2.7; review "2.0–2.7"); "Firefox as installed is about 15 to 16 ms
  behind tt++" on performance (14.6–15.5; "about 15").
- B20. "with the setting, it is at most about 1.5 ms later than plain text",
  under "Three things did not matter": the review reads this one as real,
  "about 1 ms, in all four runs". Say "about 1 ms later, in every run".
- B21. "tt++ in kitty gains 0.9 to 2.1 ms" follows both scenes; it is the
  figure for text on its own. After a command it is 0.6 to 1.4.
- B22. "each of 120 replies of which the first is not counted": ten idle
  runs of the 182 had 30 replies (`facts.runs`).
- B23. "a browser’s reply came about 5 ms sooner and tt++’s about 1 ms
  sooner" on the busy evening: the 5 is in the review ("the 5 ms shift is in
  the data"); I found no source for tt++'s 1 ms in `r4-method.md` or the
  JSON.
- B24. "tt++ 2.02.61" and "a map of 30 074 rooms" are in
  `page/data-93.json`, not in `r4-numbers.json`.
- B25. Chart 3, "Firefox + setting, quiet sky 11.3 · 13.7" after a command:
  the review's label is "quiet (15–25 a second after the key)", outside the
  subtitle's "3 to 10 pictures a second".
- B26. `<meta name="description">`: "takes to show the game's text". The
  rule is "the picture handed to the compositor, never on the screen". "…
  takes from the game's text arriving to the text being in its picture".
  Likewise "MUME Cockpit shows the text first and the map just after" →
  "hands over the text first".
- B27. "How sure the numbers are" gives 0.5 ms for the browsers; with the
  map moving the spread is 1.0–1.1 and Chromium's slowest tenth 3.1. Add
  "(about 1 ms with the map moving)".
- B28. Chart 2's footnote lacks "through MMapper a room has one more line";
  the section text has it.

### Numbers spot-checked against `r4-numbers.json`

54 printed values checked; all agree except where a finding above is cited.

| Printed | Where | JSON | |
|---|---|---|---|
| 8.0–8.8 / 12.0–12.4 | tt++ MMapper text | `tt.mm.text.own` | ok |
| 9.1 / 11.2–11.5 | Mudlet MMapper text | `mudlet.mm.text.own` | ok |
| 11.9–12.3 / 14.2–15.4, 5 runs | Firefox text | `ff.off.text.own` | ok |
| 11.8–12.1 / 13.5–15.5 | setting text | `ffs.off.text.own` | ok |
| 14.3–14.6 / 18.8–21.9 | Chromium text | `cr.off.text.own` | ok |
| 9.9–11.3 / 15.2–16.7 | tt++ MMapper room | `tt.mm.room.own` | ok |
| 12.3–12.7 / 15.4–15.9 | Mudlet MMapper room | `mudlet.mm.room.own` | ok |
| 12.1–13.1 / 15.1–16.3 | Firefox, map moves | `ff.off.map.own` | ok |
| 12.7–13.4 / 15.3–16.1 | setting, map moves | `ffs.off.map.own` | ok |
| 13.7–14.8 / 19.6–22.9 | Chromium, map moves | `cr.off.map.own` | ok |
| 7.7–8.5 / 12.2–12.9 | tt++ MMapper, command | `tt.mm.text.cmd` | ok |
| 25.1–27.0 / 34.5–35.6 | Firefox, command | `ff.off.text.cmd` | ok |
| 13.7–14.6 / 16.1–16.9 | setting, command | `ffs.off.text.cmd` | ok |
| 21.6–22.9 / 32.2–36.5 | Chromium, command | `cr.off.text.cmd` | ok |
| 10.9–12.7 / 17.4–20.9 | tt++ MMapper room, command | `tt.mm.room.cmd` | ok |
| 22.1–25.1 / 31.2–34.6 | Firefox map, command | `ff.off.map.cmd` | ok |
| 6.8–8.0 / 11.3–11.8, 8 runs | tt++ direct | `tt.direct.text.own` | ok |
| 7.0–7.5 / 11.2–11.8 | tt++ direct room, command | `tt.direct.room.cmd` | ok |
| 14.7–14.8 / 26.2–28.3 | Firefox clear day | `ff.clear.text.own` | ok |
| 16.5–17.5 / 26.5–27.4 | Firefox clear, map | `ff.clear.map.own` | ok |
| 16.6–18.6 / 26.2–27.5 | Firefox rain | `ff.rain.text.own` | ok |
| 9.4–9.9 / 11.9–12.2 | setting clear day | `ffs.clear.text.own` | ok |
| 8.8 / 12.4–12.9 | setting clear, command | `ffs.clear.text.cmd` | ok |
| 15.1–17.3 / 23.1–29.7 | Chromium clear, map | `cr.clear.map.own` | ok |
| 15.4 / 28.7 | Firefox quiet sky | `weather.ff.clear.text.own@quiet` S3 | ok |
| 13.0–14.9 / 21.7–23.7 | Firefox moving sky | `@moving` S3–S4 | ok |
| 18.8–20.6 / 27.7–29.9 | Firefox rain, 30 a second | `ff.rain.text.own@mid` | ok |
| 14.4–16.4 / 22.5–23.3 | Firefox rain, 60 a second | `@moving` | ok |
| 8.1 / 11.4 | setting moving sky | `weather.ffs.clear.text.own@moving` | ok |
| 7.6 / 10.3 | setting moving, command | `ffs.clear.text.cmd@moving` | ok |
| 17.1 / 21.8, 1 run | Chromium moving sky | `cr.clear.text.own@moving` | ok (B10) |
| 20.3 / 29.7 | Chromium map, moving | `cr.clear.map.own@moving` | ok |
| 21.4 | chart 3, Firefox moving, command | 21.1 and 21.6 | midpoint (B9) |
| 12.3–13.6 / 22.0–26.6 | cursor blinks | `ff.blink.text.own` | ok |
| 11.9–12.0 / 14.9–15.5 | countdowns | `ff.stones.text.own` | ok |
| 11.8 / 13.7–14.6 | map pane closed | `ff.nomap.text.own` | ok |
| 5.8 / 6.9 | Firefox, performance | `ff.perf.text.own` | ok |
| 5.6–6.2 / 10.3–10.4 | tt++, performance | `tt.perf.text.own` | ok |
| 5.9–6.1 / 6.6–6.9 | setting, command, performance | `ffs.perf.text.cmd` | ok |
| 20.9–21.4 / 30.9–32.3 | Firefox, command, performance | `ff.perf.text.cmd` | ok |
| 12.5–12.6 / 24.1–24.5 | Chromium, command, performance | `cr.perf.text.cmd` | ok |
| 31.6–32.2 / 35.2–36.9, 4 runs | Firefox before | `ff.before.text.own` | ok |
| 13.3–13.4 / 14.8–16.4 | setting before, map | `ffs.before.map.own` | ok |
| 47.8–48.4; 7.7–7.8 | map's own picture, Firefox | `facts.mapPicture.ff`, `.before` | ok |
| 23.4–24.8; 24.4–26.0 | the same, setting; Chromium | `facts.mapPicture` | ok |
| 0.1; 3 %, 41 %, 61 %, 100 % | Firefox at rest | `facts.rest.ff.*` | ok |
| 1.3–3.5, 0.6–4.3, 0.3–1.7 W | clear day | `facts.power.weather` | ok |
| 8.3–9.5, 6.5–6.7 W | rain | `rainW` | ok (B15) |
| 1.0–2.3 W | profile | `facts.power.profile` | ok |
| 24.7–33.4, 2.8–5.2 W | busy, rest | `facts.power` | ok |
| 3 to 4.5; 5.5 to 6.5 behind | chart 1 text | gaps 3.1–4.3; 5.5–6.6 | ok |
| 17 to 19; 13 to 15; 5 to 7; 9.5 to 14 | chart 1 text | 16.6–19.3; 13.1–15.2; 5.2–6.9; 9.4–14.2 | ok |
| 1.0 (0 to 2); 1.5–3.5; 3.4–5.7; 5.6–9.7 | MMapper text | `compare` tt.mm against tt.direct | ok |
| 182 runs; versions | All numbers | `facts.runs`, `facts.ver` | ok (B22, B24) |

Forbidden claims not found on the page or in About: "level with tt++" or
"as fast as a terminal" without profile and scene; "level with tt++ through
MMapper for a room"; "the weather makes the client faster"; "because the
machine is kept awake"; any MMapper, Mudlet, map or weather figure under
performance; "a page at rest paints nothing" for Chromium; "MMapper costs
nothing for plain text"; pictures per second during play for the setting;
"on the screen" for the measure. The share "within 200 ms" is printed for
Firefox only, as required. F2, F3, F6 and F7 are carried out in the text.

---

## Verdict

Not showable to the owner as is; showable after the eleven must items:

- A1, A2: the as-opened gap to tt++ and a plain "tt++ was ahead" sentence
  in the short answer.
- A3: "the map moves" beside a text-only figure, in chart 1 and the short
  answer.
- A4: charts 2 to 5 name their measure.
- B1, B2: MMapper's hidden window against "as they are played"; MUME
  Cockpit's unencrypted connection.
- B3: "changed more than anything else".
- B4, B5: the weather as one figure in the short answer, About and the
  advice; Chromium's "at most about 1 ms".
- B6: About's performance sentence.
- B7: chart 5's mechanism as fact.

The numbers themselves are sound: every value checked equals the JSON, and
the review's F1 to F7 are in the text. What is wrong is selection and
framing in the places that get read and shared (the short answer, About,
the chart subtitles), each time in the client's favour. The should items
B9 to B11 (midpoints, the one-run row, Chromium's rain row) are worth doing
in the same pass, since they need the charts rendered again anyway.
