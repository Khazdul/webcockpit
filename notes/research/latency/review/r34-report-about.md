# r34: review of the stage 101 report and About

**r34: independent review of the stage 101 latency report and About (`feat/101-report`: a48eb710, 0c5f95b7, fdaf02f7)**

**Verdict: PASS with notes.** Three things should be fixed before merge (F1–F3). The rest are wording notes. `build-latency-page.mjs --check --final` passes in the worktree at fdaf02f7. The committed `public/latency.html` matches the build (92 267 characters both ways). Nothing stale is left: no resting vignette, no ADR 0201 3 Hz figures, no "18–20 against 4.7". About has no changes on the branch and is still true: it says nothing about the vignette, the start page or the six animations.

**Checked and correct**
- **Resting item.** The figures match M60 and r29: sleeping 18.4 → 12.0, "about 6" sooner; resting 14.4 → 11.8 described as within the runs' spread (level by r9); standing 12.1; Chromium resting 15.6 → 13.4; about 2 W and about 6 W saved. The contaminated Chromium sleep run is left out, and no Chromium sleep figure is claimed.
- **Six animations.** They stay inside r31's limits: Playwright's Firefox 155 is named, each animation was shown alone with the sky stopped, and the saving beside a moving sky is not claimed. 29–55 → 3–15 W, the poster's ring 6.0 / 2.8 W, `#perf` +0.6 W. Nothing calls the account mark free.
- **Balloons' baseline.** The pairing is fair. M35's no-balloon arm (5.6–5.8 W) ran 2026-12-06 17:18–17:33 and M37h (17.6 / 20.0 W) ran the same day 20:10–20:35. Both were a quiet day, text unprompted, `frame_rate` 0, balanced, on mains. Stage 96's own verdict makes the same pairing. They were different builds and different series, so "measured the same day" is true, but it is not the same series.
- **Cloud flicker.** I agree with saying nothing. Nothing was built, the report covers latency and power, and four rounds found nothing to report.
- **Screenshots.** Both are legible and show the changed resting item, the six animations, the start-page sentences and the method sentence. Same style as stage 100's.

**Findings**

**F1 (should-fix): stale file count.** The page says: "page/build-latency-page.mjs builds this page from those five files." There are now six: r8, r10, m54, facts-97, facts-100 and facts-101.
- Fix: in the template, `${PW ? 'six' : 'five'}`.

**F2 (should-fix): the M63 sentence does not add up and claims rain.** The sentence: "That change had not taken hold under rain or snow, where the sky drew 53.7 W: it now does, 18.1 W, about 2.4 W more than as installed (Firefox 161.0.1, two runs a side)."
- 18.1 W averages a medium-tier run and a high-tier one. The +2.4 W is r33 F8's high-tier comparison: 19.1 W against default Firefox's 16.6 W. A reader subtracting gets 15.7 W, which is not the measured figure.
- The 16.6 W cell is a single run. r33 F10 allows nothing more for default Firefox than "on frames on both builds".
- Only snow was measured. Rain rests on the cause analysis.
- Fix: "That change had not taken hold under heavy snow (heavy rain has the same cause), where the sky drew 53.7 W: it now does, 18.1 W (two runs a side), close to Firefox as installed under the same sky." If a number is wanted instead of "close to": "…about 19 W on the same weather setting, about 2.4 W more than Firefox as installed in one run."

**F3 (should-fix): the sheen's parenthesis is attached to the wrong figure.** The sentence: "…over a long stay an estimated 4 to 12 W less (measured only over a short window that held the end of one sweep)."
- It reads as if the 4–12 W estimate was measured over that window. Per r32 F9, the 4–12 W is not measured at all. What was measured is −2.8 W over 40 s.
- Fix: "…an estimated 4 to 12 W less over a long stay (an estimate, not measured; we measured 2.8 W less over 40 s that held the end of one sweep)."

**F4 (note): "Playwright" is new jargon for readers.** "Playwright" is not in stage 100's reader text. It appears twice now: "All of these figures are from Playwright's Firefox 155 …" and "(the six that moved without end: Playwright's Firefox 155, power only)". r31 requires the browser to be named, not the tool.
- Fix: "a Firefox 155 that our test tool drives (not the Firefox 161.0.1 of the rest of this page)". In the method paragraph, "a test Firefox 155".

**F5 (note): "The MUME Cockpit title's sheen".** Nothing in the UI or About names the wordmark or its sheen. In code and spec it is "the wordmark" (`wordmark.tsx`, spec §… "a forged-iron 'MUME' wordmark"). "Title" could be read as the browser tab's title.
- Fix: "The light that sweeps across the MUME Cockpit name on the start page, once every 25 to 50 s for 5 s, made Firefox draw about 50 W while it swept…"

**F6 (note): "with the sky still" is a bench condition.** A reader cannot stop the start sky.
- Fix: "…and with the sky stopped, as we measured it, the start page draws 2.8 W."

**F7 (note): "At rest" next to "resting" is clumsy.** The sentence: "At rest the processor drew about 2 W less while resting, in both browsers…"
- Fix: "With no text coming, the processor drew about 2 W less while your character rested, in both browsers, and about 6 W less while it slept in Firefox."

**F8 (note): the single-run figures are not labelled.** The poster's 6.0 / 2.8 W and `#perf` +0.6 W in default Firefox and Chromium each come from one run. r31 lists them as n=1.
- Fix: add "(one run each)" after "(6.0 W and 2.8 W)".

**F9 (note): "(the start page on both)" is now partly untrue.** It appears in the method and limits paragraphs and refers to both power profiles. M62 and M63 ran on balanced only.
- Fix: "(the start page's sky clock on both)", or "(the start page on both until stage 101)".

**F10 (note): the start-page bullet is getting long, and one change is not pictured.**
- The bullet "It can cost power while something on the page moves" under the instant-paint tip now holds three start-page figures plus the sheen. It is the densest bullet in what was a short tip. Consider moving the M63 and sheen sentences to the power section (`#quiet`) and leaving one clause and a link here.
- The changed balloons sentence is in neither screenshot. Add one crop of the weather section's balloons paragraph.

**F11 (note): the resting item's run count.** "(final series, two builds, four runs a side resting in Firefox)" holds, but it hides that sleeping and Chromium had two runs a side.
- Fix: "(final series, two builds; four runs a side resting in Firefox, two otherwise)".
