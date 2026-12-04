# Review r2: how the rebuilt `public/latency.html` reads (reader's review)

2026-12-04, round 2, ten-minute time box. Read as a MUME player who is not a
programmer: the page text top to bottom, the 390 px figure screenshots
(fig0–fig6) and both first screens in
`/tmp/claude-1000/s/233577194273/scratchpad/r2-shots/`, and the `RESPONSE TIME`
block in `src/chrome/frames/about.tsx`. Not checked: the full-page phone
screenshot (tables, chooser on a phone) and the numbers against the raw series
(the method reviewer's job).

## 1. Verdict

**Good enough to show the community: not yet, but close.** The structure, the
figures and the honesty are there. Four sentences claim something their own
numbers do not carry, and each of them is on the first screen or in a chart a
critical tt++ or Firefox player will look at first. They are wording changes,
about an hour's work (changes 1 to 4 below). With those fixed: yes.

Answers to the questions asked:

- **First screen, four questions:** yes, all four are answered, in the right order. It is longer than it needs to be and carries three different "gap" figures (15–25, 4–7, 2.5) without saying which situation each belongs to.
- **Figures at phone width:** all seven are readable; nothing is clipped; no truncated axes; the shared 0–40 ms axis with the refresh band works.
- **Range bar and arrow in charts A and B:** not understandable without the paragraph under the caption. The legend says "typical reply with the weather on" but not that the bar is a range, and the arrow is not in the legend at all (change 5).
- **"How big is 20 ms?":** still the right figure. Only the title no longer matches its own first bar (4–25 ms) (change 9).
- **One name per thing:** nearly. Three names remain for one state: "still page", "quiet", "weather and blink off"; and "text you did not ask for" / "text nobody asked for" (change 8).
- **Two layers:** right in the main. Two things in layer 1 should fold (changes 3 and 10); nothing in layer 2 needs to come up.

## 2. Changes, ranked

**1. must — Short answer, first paragraph, and About line 97: "With default settings".** The 15–25 and 7–15 figures are the exact rows, measured with weather effects and cursor blink *off*, which is not the default. With the weather on (the real default) the page's own ranges give Firefox 17–20 ms behind after a command and 6–14 ms behind on text you did not ask for. Replace with:
"Yes. On a still page (weather effects and cursor blink off, where we can measure exactly) the text is ready about 15 to 25 ms later in Firefox and about 7 to 15 ms later in Chromium than with tt++ in kitty. With the weather on, as WebCockpit comes, we can only give ranges: about 6 to 20 ms for Firefox. Mudlet and tt++ in kitty are level."
About: replace "with default settings the text was ready" with "the text was ready" and add after the Chromium figure "(measured with the weather effects off)".

**2. must — Chart B, Firefox as installed, and three sentences that contradict it.** The thin weather-on bar (13–22) lies wholly left of the dot (31.3): by the page's own numbers, Firefox showed unasked text *sooner* with the weather on than on a still page. But the note under chart A says "The bars lie on both sides of the dots, so we cannot show that the weather makes the text faster or slower", the chooser says "The text comes no sooner", and "In WebCockpit" says "with both off, the text came no sooner". A reader who follows the battery advice in Firefox gets the 31 ms row. Fix all three places:
- note under chart A: "In most rows the bars lie on both sides of the dots, so we cannot say that the weather makes the text faster or slower. The exception is Firefox as installed on text you did not ask for (next chart): there the text came later on a still page (31 ms) than with the weather on (13 to 22 ms). We do not know why yet; it is part of what we found in WebCockpit itself."
- chooser, third row, "You get": "In Firefox, 2 to 3 W less power. The text comes no sooner, and in Firefox without the setting, text you did not ask for came later."
- "In WebCockpit", last sentence: the same wording.

**3. must — "One thing we cannot explain yet" (tt++ in kitty, 7 to 114 ms after 20 s of silence).** Move the paragraph out of layer 1. Ten tries, cause unknown, possibly the setup, and no browser figures to set beside it: in the visible story it reads as a hit at tt++ from the maker of the competing client. The details section "The first line after 20 seconds of silence" already holds it in full; keep that, and keep the one line in "What we have not measured, in full". In layer 1 "What we did not measure" add at most: "One odd result for tt++ in kitty after a long silence, which we cannot explain (see the details)."

**4. must — Short answer, "Does it matter?": "All of it is small beside the connection (tens of ms)".** 15–25 ms is not small beside the page's own 31 ms ping; it is about the same size. Also "bigger than we first reported" means nothing to a first-time reader (the corrections section covers it). Replace the paragraph with:
"In Firefox as installed it is one to one and a half screen refreshes (17 ms each), about as much as a good connection's ping. In Chromium it is less than one refresh. Both are small beside the server's pulse, which can add a quarter of a second. But it is real."
About line 97: "That is small beside the connection and the game server's own pulse" → "That is small beside the game server's own pulse".

**5. must — Charts A and B, legend.** Third legend line → "━ with the weather on: the typical reply is somewhere in this range". Add a fourth line with the arrow mark drawn: "┝→ with the weather on: at least this". Then the charts stand without the paragraph below.

**6. must — Short answer, "What can I do?": "(about 2.5 ms counted from the key press)".** A second gap figure in brackets with no explanation makes the reader doubt both. Remove the bracket here. Put the two situations where they are explained, as a two-line list directly under the "Is WebCockpit slower" paragraph:
"- Text that comes on its own (someone walks in): Firefox about 24 ms later, Chromium about 7, Firefox with the setting about 4.
 - After your own command, from key press to picture: Firefox about 12 ms later, Chromium about 10, Firefox with the setting about 2.5 (a browser sends your command a little sooner than tt++)."
If that is too much for the box, drop the list and only remove the bracket.

**7. nice — "What we found in WebCockpit itself", first paragraph.** "about 29 ms after the page has the text" is larger than the 23 ms total in chart A, so a reader thinks the numbers disagree. Say which test: "On text you did not ask for, in Firefox as installed, the picture with the text leaves about 29 ms after WebCockpit has put the text on the page." And "writing the text at once instead of one step later" → "putting the text on the page at once instead of at the browser's next step".

**8. nice — One name for the state with weather and blink off.** Use "still page" everywhere and define it once in "What we measured": "A **still page** means weather effects and cursor blink off, so nothing moves until text arrives." Then: power chart rows "Firefox, still page" / "Firefox with the setting, still page" (not "The same, with the setting"); power table "Firefox, still page"; delete the definition of "Quiet". Tables: "text nobody asked for" → "text you did not ask for".

**9. nice — Scale figure title.** "How big is 20 ms?" → "How big is the difference?" (the first bar says 4–25 ms). Keep the "one in twelve / one in fifty" paragraph as it is.

**10. nice — "Counted from the key press" plus the chart "The whole trip".** Keep the paragraph (it is the honest correction in the browser's disfavour-then-favour and players will ask). Fold the four-dot chart into the details section "From the key press", and put its numbers in the paragraph: "Over the whole trip tt++ in kitty leads by about 2.5 ms against Firefox with the setting, about 10 ms against Chromium and about 12 ms against Firefox as installed." Layer 1 then has two result charts with the same marks, not three.

**11. nice — Power chart caption.** Five sentences is a paragraph, not a caption. Keep: "**What this says:** a browser draws about twice as much as a desktop client (5 to 6 W against 3 W). The weather effects and the blinking cursor are most of that. The Firefox setting cost 0.5 to 0.7 W more." Move the "on top of what the laptop draws doing nothing" and phone-charger sentences to the `.what` line or the details.

**12. nice — Subtitle.** Four sentences in dim italics before the answer push the answer down on a phone (the first screen at 390 px ends inside the second paragraph). Keep the first sentence and the date; move "Measured by WebCockpit's maker on his own laptop. We have an interest in the result, so every number, the raw output and the tools are public (see the end)." to the last line of the answer box, where "One Linux laptop, a 60 Hz screen ..." already is.

## 3. Done well: do not change

- The short answer opens with "Yes." and the larger number. That, the "who measured" sentence, the box "What we found in WebCockpit itself" ("a hope, not a promise") and the details section "What earlier versions of this page got wrong" are what make the page believable. Keep all four.
- "One command at the login prompt, drawn to scale" (lucky / typical / unlucky with the gold piece and "the only part your client decides"): the best figure on the page; it reads in five seconds at 390 px.
- The lucky / unlucky sketch with the 17 ms arrow, and the paragraph after it ("The setting takes away the waiting, not the work").
- Charts A and B: one axis, the refresh band, filled and hollow dot, rows in the same order, labels above the marks, values at the right.
- The bus for the server's pulse, reused for the browser ("four times a second ... sixty times a second").
- The Firefox steps: cautions first, five steps a non-programmer can follow, "the row turns bold", the undo and "undo it if", the separate profile with its own undo.
- "See your own numbers first" (`#perf report`) at the top of the guidance.
- The dim "laptop doing nothing" part of every power bar.
- The visible five-line "What we did not measure" and the "Check it yourself" section with file names and the rerun command.
- "picture ready", "typical reply", "1 reply in 10 was slower than this", "as installed", "with the setting", "connection", "screen refresh": the vocabulary is now consistent; lining numerals are in.
