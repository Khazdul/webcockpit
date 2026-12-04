# Review r1: how `public/latency.html` reads (reader's review)

Reviewed 2026-12-04 against the page as rendered headless at 1280 and 390 px
(screenshots in `/tmp/claude-1000/s/233577194273/scratchpad/review-reader/`),
then against `notes/research/latency/README.md` and the raw series files.
Ranks: **must** / **should** / **could**.

## (a) Verdict

1. The content is honest, modest and nearly complete; the writing is plain and the analogies (bus, metronome) are accurate.
2. The agreed two layers do not exist: the page is one flat scroll of about 13 000 px (18 phone screens), with no `<details>`; method, limits and tables sit at the same level as the story.
3. The first screen does not answer "is it slower?": at 1280 px it shows two bullets, and the first one is the good news about the connection. The six-bullet answer box uses "middle case" and "slowest tenth" before they are defined.
4. The two result charts are the weakest part: 70 % of every bar in the main chart is the same 40 ms of stand-in server, the whisker reads as an error bar, and on a phone the chart text is 9 px.
5. A reader cannot trust the digits: the body font draws old-style numerals, so "from -1 to 0" reads as "from -I to o" (checked in a render; `font-variant-numeric: lining-nums` fixes it).

## (b) The three changes that help most

1. **Rewrite the top as a four-line answer plus one scale picture** (is it slower, by how much, does it matter, what do I do), and move everything from "How we tested" down into `<details>`. See (c) 1 and (d).
2. **Redraw the two result charts as "the client's share"**: take the fixed 40 ms out, one shared 0 to 45 ms axis, a "one screen refresh = 16.7 ms" ruler on it, a dot for the typical reply and a bar for the range. See (c) 5.
3. **Fix legibility**: lining numerals everywhere; charts drawn on a 400-unit-wide viewBox so text is at least 11.5 px on a phone; the clipped footnote in the sketch; a sticky first column in the tables.

## (c) Section by section

### 0. Whole page

- **must** Add `font-variant-numeric: lining-nums tabular-nums;` to `body`. Verified: the font has lining figures and "-1 to 0", "16.7", "0.31.6" become unambiguous.
- **must** One name per thing, used everywhere (figures, tables, About):
  - "connection" (not "link": an ESL reader meets "link" as a hyperlink, and the page uses both);
  - "the server's pulse" only for MUME; "screen refresh" for the 60 Hz rhythm (gamers know Hz); today the page has tick, metronome, beat (in a `<desc>`), turn, rhythm and pulse for two things;
  - "picture ready" for the timed moment (today: "picture handed over", "hand-over", "finished picture", "picture was ready");
  - "typical reply" for the median and "1 reply in 10 was slower than" for p90 (today: "middle case", "middle reply", "slowest tenth"). "Up to about 20 ms later in the slowest tenth" reads as a maximum; p90 is the *edge* of the slowest tenth;
  - "test" or "situation" for "scene"; "with the setting" for "layout.frame_rate 0" in chart labels; "start option" for "start flag".
- **should** Say who measured. Under the title: "Measured by WebCockpit's maker on his own laptop. We have an interest in the result, so every number, the raw output and the tools are public (see the end)."
- **could** `@media print` sets a white page but figures, tables and text keep their dark-theme colours; set print colours for `figure`, `.answer`, `.scroll`, and text.

### 1. Title and "The short answer"

- **must** Replace the six bullets with this (four lines, then the picture from 2 below):

  > **Is WebCockpit slower than tt++?** A little, as browsers come installed. After you type a command, the text was on its way to the screen about 9 ms later in Chromium and about 13 ms later in Firefox than with tt++ in the kitty terminal. Mudlet was level with tt++.
  >
  > **Does it matter?** One screen refresh is 17 ms, so this is less than one refresh. MUME itself acts on commands in steps of roughly a quarter of a second. If you fight for every millisecond it is real; most players will not feel it.
  >
  > **Why?** Not the connection: that is as fast as telnet (0.2 ms apart). A browser shows new text only in step with the screen's refreshes; a terminal shows it at once.
  >
  > **What can I do?** In Firefox, one setting brings it within 2 to 4 ms of tt++. [Show me the steps.](#do) For Chrome and Edge we found no setting we can recommend.
  >
  > *One Linux laptop, a 60 Hz screen, 4 December 2026. Windows and macOS were not measured.*

- **should** Subtitle: drop "written for players, not programmers" (say it by doing it). Keep date and version.
- **should** Add two jump links under the box: "The story in five minutes" and "All results and the method".

### 2. New figure at the top: "How big is 10 ms?" (**must**)

Horizontal bars on one zero-based axis, 0 to 350 ms, tick labels every 50 ms. Rows top to bottom, label left, value right:

```
Browser behind tt++, typical reply   ▌                        9 to 13 ms   (gold)
One screen refresh at 60 Hz          █                        17 ms
Our connection, there and back       ██                       31 ms
A quick human reaction               ████████████             about 200 ms  (grey, hatched)
MUME's pulse: the wait it can add    ░░░░░░░░░░░░░░░░         0 to about 280 ms (a range bar)
```

Caption: "**What this says:** the difference between clients is the smallest thing here. It still adds to everything else, every time." Footnote in the figure: "Reaction time is a commonly quoted figure, not our measurement. The pulse was measured at the login prompt." Only the first bar is gold.

- **should** Give PvP players the honest consequence in one sentence below it: "If commands in the game wait for a pulse of about 250 ms the way the login prompt does (we have not measured that), a picture that comes 13 ms later means that about one of your reactions in twenty lands one pulse later than it would have. At 2 to 4 ms it is about one in a hundred." (13/250 and 3/250; this is arithmetic on the page's own numbers and must stay conditional.) This is better than "ten milliseconds is small next to that", which talks past the player who cares.

### 3. "The five waits"

- **must** Label the timeline directly; the numbered circles force a jump to a list that is two screens away on a phone. New figure "One command, three kinds of luck": three stacked rows on a shared 0 to 400 ms axis, each row the same five segments in the same colours:

```
Lucky     [c][·······45·······][draw][screen]
Typical   [c][·····················182·····················][draw][screen]
Unlucky   [c][···································323···································][draw][screen]
           ^ connection + server's pulse (grey, value printed inside)   ^ gold = your client (18 ms)
```

  Under the gold segment of the typical row a bracket: "the only part your client decides". Caption: "**What this says:** the same command, sent 30 times at MUME's login prompt, was answered after 45 to 323 ms. Where you land in the server's pulse moves the answer by far more than the client does." Title: "One command at the login prompt, drawn to scale".
- **must** The figure and the list present the pulse as a fact of play. The README says only the name prompt was measured. Put "at the login prompt" in the figure title (above), not only in list item 3.
- **must** Wait 5 says "This is the same for every client." The README does not support that: its "frame shown" figure was dropped as not comparable, and it notes a browser hands over at a fixed point in the refresh cycle while kitty does so at any point ("If this holds on the glass, Firefox loses up to a frame more there"). Replace with: "We did not measure this wait. The road from the finished picture to the screen is the same for every client, but the wait on it need not be: a browser finishes its pictures at a fixed point between two refreshes, a terminal at any point."
- **should** Shorten the list to one or two sentences per wait; move "we do not have a clean number for it, because a tool pressed the key" to the method details. Reuse the bus for the browser, which also gives scale: "The server's bus leaves about four times a second. The browser's bus leaves sixty times a second."
- **could** The post-and-pen image is accurate; keep it, but say "connection".

### 4. "Is the WebSocket slower than telnet?" and "How a terminal and a browser draw"

- **should** Shrink the WebSocket section to two sentences in the story layer ("No. We sent the same line over both 30 times at the same instant: 0.2 ms apart typically, never more than 2 ms.") and put the 182.0 / 181.9 detail in a `<details>` "The connection test".
- **must** Sketch, phone: the footnote "A sketch of the idea, not a measurement. One tick every 16.7 ms at 60 Hz." is cut off at 390 px ("...at 60"). Move it out of the SVG into the `.what` line.
- **should** Sketch, content: show both cases, since "it depends on when the text arrives" is the whole point. Two panels, same layout as now, titled "Unlucky: text arrives just after a refresh" (as drawn) and "Lucky: text arrives just before a refresh" (browser bar starts almost at once). Add a third row "Firefox with the setting: draws when text comes" identical to the kitty row. Rename the "tick" labels "screen refresh" and write "17 ms" between two of them with a double arrow: that is the "one frame = this long" ruler.
- **should** The Firefox, Chromium and Mudlet paragraphs: keep the Firefox habit in the story (it explains why your own command is the slow case); move the Chromium and Mudlet paragraphs to details. In the Firefox paragraph replace "puts it back on the metronome" with "makes it wait for the refresh again".
- **could** One sentence of evidence for "the browser is not slow at drawing" (it is in the raw file, not on the page): "WebCockpit's own work was done about 5 ms after the reply arrived; the remaining 14 ms was Firefox waiting to hand the picture over." (series report, `cmd40 firefox`: send → DOM changed 5.2, DOM changed → commit 13.9.)

### 5. "What we measured": the two timing charts

Problems seen: (1) in chart 1 every bar is 40 ms of identical shaded stand-in wait, so the message lives in the last quarter; "first 40 ms: the stand-in server's fixed wait" needs the method section to be understood; (2) the whisker from the median to p90 looks like an error bar; (3) labels such as "70–71 · 82–83 ms" mix a range across runs with two different statistics; (4) the two charts have different scales (0–88 and 0–30) though they are read as a pair; (5) the dashed reference line runs through the label "tt++ in kitty"; (6) at 390 px the SVG is scaled to 0.68, so 13-unit text is under 9 px; (7) "the same order" in caption 2 is not true (Mudlet is ahead of kitty in chart 1 and behind it in chart 2).

- **must** Chart 1, new: "After you type a command: what the client adds". Value = key press to picture ready minus the stand-in's fixed 40 ms (say so in the `.what` line: "The test server waited exactly 40 ms before it answered; that is taken out here."). X axis 0 to 45 ms, zero-based, gridlines every 10. One band across all rows from 0 to 16.7 labelled "one screen refresh". Per row: a filled dot at the typical value, a thin bar from the dot to the "1 in 10 slower than" value ending in a hollow dot; numbers at right as "17 · 23". Rows and values (from §4/§5 of the README):

```
                              0        10        20        30        40 ms
tt++ in kitty                 |                ●────○                    17 · 23
Mudlet                        |               ●──○                       16 · 20
Firefox, with the setting     |                  ●────○                  20 · 25
Chromium, as installed        |                         ●────────○       26 · 36
Firefox, as installed         |                             ●──────────○ 30 · 43
Chromium, start option (not recommended)      ●─────────○                19 · 30   (dimmed)
legend:  ● typical reply   ○ 1 reply in 10 was slower than this
```

  Order is by the typical value with the not-recommended row last and dimmed. Midpoints of the run ranges are plotted; the ranges go to the table. Caption: "**What this says:** as installed, Chromium is about 9 ms and Firefox about 13 ms behind tt++ in kitty, a little under one screen refresh. With the setting Firefox is 2 to 4 ms behind. Mudlet is level with tt++." Footnote: "About 5 ms of Firefox's 13 lie before the command leaves the computer, and we typed with a different tool in each client, so that part is less certain."
- **must** Chart 2, same form and the **same 0 to 45 ms axis**: "Text you did not ask for: arrival to picture ready". Rows in the same order as chart 1: kitty 6.8 · 11.5, Mudlet 9.2 · 11.5, Firefox with the setting 7.5 · 10.2, Chromium 11.0 · 18.6, Firefox as installed 14.5 · 28.0. Caption: "**What this says:** the same picture with smaller numbers. Firefox as installed takes about twice as long as tt++ in kitty; with the setting it is level with tt++ and Mudlet." Drop "the same order" and the parenthesis about the start flag (not shown, not missed).
- **should** Small multiples in a details section "Every test side by side": four panels (reply 40 ms after the key, reply 150 ms after the key, unprompted text, a line every 0.1 s), reply to picture, same five rows, same 0 to 30 ms axis, each row a five-number strip from the raw files: thin line min to max (clip at 45 with an arrow and the number), thick bar p10 to p90, tick at the median. The raw files hold min/p10/median/p90/max for every run, so this needs no new measurement.
- **could** A true strip plot of all 200 replies per client (one translucent dot per reply, jittered vertically, with refresh bands every 16.7 ms behind them) would show the browser's "one reply in five is a refresh late" directly and is the best single picture of the finding. It needs a rerun with `WC_DUMP` set; the kept series files hold only summaries.
- **must** All charts: redraw on a viewBox about 400 wide (now 520) with no text under 13 units. At 390 px that gives about 11.5 px text; at desktop the SVG scales up to about 19 px, which matches the 21 px body. Put the client label above its bar (as now), never beside it.
- **should** Move the two "words first" definitions into the chart legend and delete the paragraph; with "typical" and "1 in 10" no definition is needed.

### 6. Power chart

- **should** Move it out of the story into "What you can do" as the price of each option, cut to five bars (tt++ 3.0, Firefox as installed 6.6, Firefox with the setting 8.1, both browsers with weather and blink off 4.0, Chromium start option 11.7), with the full nine in details.
- **should** Draw the first 2.4 W of every bar in the dim shade ("the laptop doing nothing") instead of a dotted line; then the message is visible: tt++ adds about 0.5 W, a browser 3 to 4 W. Draw run ranges as a short lighter extension (7.4 to 8.8), not as a bar ending at an unstated midpoint.
- **should** "During the first test" means nothing to a reader: "while a command is typed every half second".
- **must** Caption: "A browser uses about twice the power of either" is true of the totals but kind to the browser: above the resting laptop it is about 0.5 W against 3 to 4 W. Say both: "A browser draws about twice as much in total (about 6 W against 3 W); on top of what the laptop draws at rest it is 3 to 4 W against half a watt." Give watts a scale: "For comparison, a phone charger delivers 5 to 20 W."

### 7. "What you can do"

- **must** Start with a three-row chooser:

  | You play in | Do this | You get |
  |---|---|---|
  | Firefox | Change one setting (steps below) | within 2 to 4 ms of tt++ |
  | Chrome, Edge, Chromium | Nothing needed. If every millisecond counts, play in Firefox with the setting | 9 ms behind tt++ as installed |
  | Any browser, on battery | Turn off Weather effects and Cursor blink | about a third less power |

- **must** Put the caveats before the steps, three of them, and reassure: "This is safe to try and takes a minute to undo. Three things to know first: it applies to every site in this Firefox, not only WebCockpit; it makes Firefox draw more often, which cost 1 to 2 W more in our test (shorter battery life, perhaps a louder fan); Mozilla made it for their own speed tests and does not support it for daily use. We tested it on Linux only."
- **must** Steps a non-technical player can follow:
  1. Type `about:config` in Firefox's address bar and press Enter.
  2. Firefox shows a warning that is the same for all advanced settings. Click "Accept the Risk and Continue".
  3. Type `layout.frame_rate` in the search box. One row appears, with the value -1.
  4. Double-click the row, type `0`, press Enter. The row turns bold: that means it is changed.
  5. Close Firefox completely and open it again.

  "**To undo:** open the same row and click the arrow at its right end (Reset), or type -1. Restart Firefox. **Undo it if** videos or other sites stutter, the fan runs more, or the battery drains faster than you like."
  (The button and Reset labels are from memory of current Firefox; check them against Firefox 161 before publishing.)
- **should** The separate profile is the careful way and deserves its own steps, in a `<details>` "Keep the setting away from your other sites": `about:profiles`, "Create a New Profile", name it MUME, "Launch profile in new browser", then do the five steps there.
- **should** Chromium section, replacement: "Chrome and Edge are built on Chromium; we measured Chromium only. As installed it was about 4 ms ahead of Firefox as installed and about 9 ms behind tt++. It has a start option that draws without waiting (`--disable-frame-rate-limit`). The typical reply got faster, but one in ten stayed slow and the power doubled, from about 6 W to about 12 W. **We do not recommend it.**" Delete "the processor's cores drew 7 to 8 W against 1.2 to 1.3 W": next to "doubled" it reads as a contradiction (that is six times), and the README says 1.3.
- **must** "In WebCockpit" leaves out a result that matters to Chrome and Edge users: with weather and blink off, Chromium's typical reply after a typed command dropped to tt++'s level (key to picture 59.7 against 57; reply to picture 8.5 against 13.8 to 14.7), while one in ten stayed slow (75). Add: "In Chromium this also made the typical reply after a command about 6 ms faster, close to tt++; one reply in ten stayed as slow as before. This is one run." Then "we know no good setting" is no longer the whole advice for those browsers.
- **should** "Your link matters more" → "Your connection matters more"; keep `#perf report`, it is the one thing every reader can do in ten seconds. Consider moving it to the top of this section.

### 8. "How we tested", "What we have not measured", "The full table"

- **must** All three become `<details>` (see (d)); keep a five-line "What we did not measure" visible, because that is trust, not depth: other systems (Windows, macOS, Chrome, Edge, faster screens); the game itself (the pulse is from the login prompt); the light leaving the screen; the setting on other sites; a Mudlet with real triggers.
- **should** Tables on a phone: only the first column is visible and the row names scroll away. Make the first column sticky (`position: sticky; left: 0; background: var(--panel)`), shorten the row names ("Firefox + setting"), and split each "a / b" cell into two columns ("typical", "1 in 10") so numbers align. Put the run-to-run ranges in a second table "Every run".
- **should** Add a `<caption>` to each table (the `<h3>` text) for screen readers; `scope` and the focusable scroll region are already right.
- **should** The raw-data link is only in the grey footer. Put it in a details section "Check it yourself" with the three file names, what one block of the raw output means (annotate one block: `inject -> commit` is "key to picture"), and the command to rerun the connection test (`node transport-probe.mjs 30`, no login needed).

### 9. Accessibility

- Contrast is good (dim text on the panel is about 6.5:1). Colour is never the only code: every bar has a text label. `role="img"` with `<title>` and a `<desc>` holding the numbers is right; keep it for new charts.
- **must** Phone chart text size and the clipped footnote (above); old-style numerals (above).
- **should** Whisker versus bar is told apart only by a 13-unit legend; the dot / hollow dot pair with a text legend fixes that.
- **could** The two "2" markers in the timeline are announced nowhere; direct labels remove the need.

### 10. About page, `RESPONSE TIME` in `src/chrome/frames/about.tsx`

The block is the right content, but it is one dense paragraph plus three long rows, it repeats the full Firefox steps (two places to keep in step with the report), and it carries the same blurs as the report ("about 5 to 15 ms", "hands its pictures to the screen", "slowest tenth", "removes the difference"). The link is a bare file name after a colon.

- **should** Replacement:

  > RESPONSE TIME
  > We measured WebCockpit against tt++ in the kitty terminal and against Mudlet, on one Linux laptop. The connection to MUME is as fast as telnet. The browser is what differs: after a typed command the text came about 9 ms later in Chromium and about 13 ms later in Firefox than in tt++, less than one screen refresh. Mudlet was level with tt++. That is small beside the game server's own pulse, but it is real.
  >
  > One Firefox setting brings it within 2 to 4 ms of tt++: layout.frame_rate set to 0 in about:config. It applies to every site in that Firefox and is easy to undo. Steps, cautions, charts and how we measured: latency.html
  >   Chromium        Chrome and Edge are built on it but were not measured. We know no setting for it that we can recommend.
  >   In WebCockpit   Turning off Weather effects and Cursor blink in Settings mainly saves power.

- **could** If the renderer allows link text, make the link read "Read the full report" rather than the file name.

## (d) Proposed outline, two layers

**Layer 1: the story (always visible, about four phone screens of text plus four figures)**

1. Title, date, version, who measured.
2. The short answer (four questions) and the figure "How big is 10 ms?".
3. Where the time goes: "One command, three kinds of luck" and the five waits, one or two sentences each.
4. Why a browser is later: the two-panel sketch; the Firefox habit.
5. What we measured: chart 1 (after a typed command), chart 2 (text you did not ask for), each with one "what this says".
6. What you can do: the chooser table, the Firefox steps with undo, Chrome and Edge, in WebCockpit, your connection (`#perf report`), the five-bar power chart as the price.
7. What we did not measure (five lines).

**Layer 2: the details (each a `<details>` with a one-line `<summary>` that says what is inside)**

- "The connection test: WebSocket against telnet, 30 pairs" – the 182.0 / 181.9 / per-pair numbers, why a browser cannot use telnet.
- "Every test side by side" – the four small multiples with five-number strips.
- "All results as tables" – typical and 1-in-10 per client and test; power, client CPU, pictures a second; the kitty-after-a-key note and the Mudlet check note.
- "Every run" – one row per run of the 35, with the run-to-run ranges that are now inside cells.
- "Power in full" – the nine-bar chart.
- "Inside Firefox: where its 18 ms go" – reply to page changed (about 5 ms) against page changed to picture (about 14 ms); the 0.3 s stillness rule with the 40 / 120 / 300 ms series from README §3.
- "Mudlet: how it was run" – build, empty profile, Xwayland, the key tool.
- "How we tested" – the stand-in server, the timed moment, the key press and its tool caveat, how many, power.
- "What we have not measured, in full".
- "Check it yourself" – raw files, an annotated block, the tools, how to rerun.
- "Keep the setting away from your other sites" – the separate Firefox profile.

## (e) Where the words go beyond or blur the numbers

1. **"One Firefox setting removes the difference" / "level with tt++ in kitty and with Mudlet in every test"** (short answer, About). Key to picture is 58.7–61.3 / 65.4 against 57.0–57.5 / 63.1–63.4: 2 to 4 ms behind, as the chart caption itself says. In the "reply 150 ms after the key" test it is 8.5 / 10.6 against kitty's 4.3 / 5.2, twice as long. Say "brings it within 2 to 4 ms" everywhere.
2. **"About 5 to 15 ms later in a browser in the middle case, up to about 20 in the slowest tenth."** The median gaps in the tables run from 2 ms (Chromium, reply to picture, 40 ms test) to 13 ms; the p90 gap reaches 24 ms in the 150 ms test (29.1 against 5.2). A range across two browsers and four tests tells the reader nothing about their own case; name the browser and the test (9 and 13 ms after a typed command).
3. **The headline chart uses key to picture, the measure the page itself says depends on the typing tool.** In the raw file the command left Firefox 12.0 ms after the key against 6.8 ms in kitty, so about 5 of the 13 ms lie before the command is sent and cannot be split between tool and browser; reply to picture, which does not depend on the tool, differs by 6 ms in that test (and by 13 ms in the 150 ms test). The caption states "about 13 ms behind" without this. Needs the footnote proposed in 5, or the method reviewer's ruling on which number leads.
4. **Wait 5 and the "Light" limit: "the same for every client" / "the same road for every client".** Same road, not shown to be the same wait; the README dropped that figure as not comparable and suspects the browser may lose more there. See 3.
5. **The pulse.** "MUME acts on a pulse" and the timeline are stated generally; the measurement is 30 lines at the name prompt. List item 3 says so; the figure, the short answer ("by luck alone") and the About text do not. "A pulse of roughly a quarter of a second" is an inference from the 45–323 ms spread; the page says "suggests", which is right; keep that word wherever the number appears.
6. **"A browser uses about twice the power of either."** True of totals; net of the 2.4 W at rest it is six to eight times. See 6.
7. **"The power doubled: the cores drew 7 to 8 W against 1.2 to 1.3 W."** Two different measures in one sentence; README has 1.3. See 7.
8. **"In WebCockpit ... mainly saves power"** leaves out the Chromium quiet result (typical reply at tt++'s level, one run). See 7.
9. **"200 to 500 replies in every run."** The two raw files also hold blocks with about 50, 100 and 120 sends. They may be other phases of the same runs; if not, the sentence is too strong. For the method reviewer.
10. **"More than 50 earlier runs showed the same pattern."** The earliest runs (README §2) had the page stuck at login and found 2.5 ms at the median; "the same pattern" holds for the tail, less for the size. Suggest "Earlier runs pointed the same way."
11. **"Mudlet is level with tt++ in kitty"** is fair for a typed command (56 against 57). For unprompted text it is 9.2 against 6.8, a third longer; the caption says "about 2 ms behind", the short answer says "level". Acceptable, but then Firefox with the setting at 2 to 4 ms behind must not be called "level" in one place and "behind" in another: use "within N ms" for both.
12. **Caption 2 "the same order"** is not the same order (see 5).

Nothing on the page reads as marketing apart from the order of the answer box, which opens with the one result that favours WebCockpit; the tone elsewhere is careful and the limits section is unusually plain.
