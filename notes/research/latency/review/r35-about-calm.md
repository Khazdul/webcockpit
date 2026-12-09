# r35: review of About's calmer Response time and the report's matching sentences

**r35: independent review of `feat/101-about` (6ce206f6, 0e27c94b)**

**Verdict: PASS with notes.** Three things should be fixed before merge (F1–F3). The rest are notes.

- The opening is the owner's text word for word.
- `build-latency-page.mjs --check --final` is clean in the worktree at 0e27c94b.
- The committed `public/latency.html` is byte-identical to a fresh build (93 068 bytes).
- `tests/unit/about-leaf.test.tsx` passes (35 tests).
- The new checks fail when the data turn. They do not bound how large "a few milliseconds after" may be (F1), and they do not compare across power profiles (F2).

## Checked and correct

- **(1) Verbatim.** The quoted block in `docs/stages/101-what-the-owner-saw.md` ("The owner's additions, 2026-12-09"), joined into one line, is a substring of `about.tsx`. The unit test pins it with `toBe`.
- **(2) Figures** (typical reply, ms):
  - **Still page, Firefox as installed against Chromium.** Performance 5.9 against 8.9, balanced 11.7 against 14.2. Firefox is ahead by r9's rule, 3.0 and 2.6 ms sooner, under a quarter of a picture. "A few milliseconds before Chromium" holds.
  - **Instant paint against both browsers.** For your own command it is ahead of both (5.9 against 21.5 and 12.1). For text on its own it is level with or ahead of both. "If you want every millisecond … use Firefox with instant paint" holds.
  - **On a par.** The PAR check is unchanged, and the balanced condition still holds.
  - **"A fraction of one screen picture."** Every same-profile typical gap among the three browser setups is under 16.7 ms. The largest are 15.6 ms (performance, Firefox as installed against instant paint, your own command) and 15.5 ms (things moving, M51 12.6–15.5).
- **(3) Tone search** for best, faster, recommend, "or else" and slower.
  - No "best response", "faster browser" or "or else Chromium" is left in About or in the report.
  - The remaining hits do not contradict the new tone. "Mudlet is faster" and "powwow is the fastest" are about the terminal clients. "We know no setting … that we can recommend" is a fact. The chart caption's "Firefox as installed and Chromium are slower, most of all for the reply to your own command" is a fact. "At its best" refers to Firefox with instant paint.
- **(4) Mutations** were run on scratch copies of the numbers and facts files (`--numbers`, and a copy of the page directory). Each one was caught:
  - Firefox as installed's still page made 4 ms later.
  - Its command made 12 ms sooner than Chromium's.
  - Its command made 5 ms later, which puts it more than one picture from instant paint.
  - Its still page made 1.5 ms sooner, which is more than a quarter of a picture.
  - M51's Firefox value set equal to Chromium's, and set below it.
  - M51's Firefox value set to 28–30 ms.
- **(6) Screenshots.** `101-about.png`, `101-report-top.png`, `101-report-do.png` and `101-report-chromium.png` show the built text exactly, legibly and in the same style as stage 100's.

## Findings

**F1 (should-fix): the Firefox row's "up to a few milliseconds after it" understates, and no check bounds it.**
- Firefox as installed comes after Chromium by these amounts:
  - for your own command: 9.5 ms on performance (21.5 against 12.1);
  - in calm weather: 7.3 ms for text on its own and 11.6 ms for your command (15.3 against 8.0, 21.2 against 9.6);
  - while things move: 3.4–7.4 ms (M51).
- Ten to twelve milliseconds is not "a few".
- No check limits the size. Mutation: with Chromium's command lowered by 2 ms, Firefox is 11.4 ms after it, and none of the About checks fires. Any gap passes as long as Firefox stays within one picture of instant paint.
- Fix: build the phrase from the data and say "after Chromium". The range is every performance and balanced gap (off.c, on.u, on.c) together with `laterBy(MOVE.ff, MOVE.cr)`:
  ```js
  const ffAfterCr = picWords([lo, hi]); // today "up to half a screen picture"
  if (!ffAfterCr) problems.push('About: Firefox as installed after Chromium: under a quarter of a picture, rewrite');
  // row: `…come ${ffAfterCr} after Chromium.`
  ```
  "Half a screen picture" is still "a fraction", so it agrees with the owner's opening. Update the unit test's `/your own command.*after it/` to match.

**F2 (should-fix): the report headline's "Without them" also covers the balanced profile, where the gap exceeds a picture.**
- "Without them" means without instant paint and without the performance profile.
- Against the best case (performance with instant paint, 5.9 ms for your command), the balanced figures are:
  - Firefox as installed: 23.7, or 24.0 in calm weather, which is 17.8 and 18.1 ms later;
  - Chromium: 23.4, which is 17.5 ms later.
- These gaps are more than one screen picture. The new check compares only within a profile (mutation: balanced Firefox as installed's command +4 ms still passes).
- Fix: "Without instant paint, in Firefox as installed or in Chromium, it still answers quickly: the typical differences are a few milliseconds, a fraction of one screen picture, …". This keeps the within-profile check true. Do not add cross-profile pairs to the check, because they would fail today.

**F3 (should-fix): the report contradicts "a fraction of one screen picture" in its own words.**
- The moving section (latency.html, "Text while things move") says: "Firefox as installed: about 25 to 27 ms, against about 12 on a still page: about one screen picture later."
- That is the same 12.6–15.5 ms gap that the headline and About call "a fraction of one screen picture". `picWords` rounds 0.75 of a picture and more up to "one", while the new check counts anything under 16.7 ms as a fraction.
- Fix: in `picWords`, when the top of the range is "one" but under one picture, say "nearly one", the same way r19 S1 handled "nearly half":
  ```js
  const bb = b === 'half' && hi / PIC_MS < 0.5 ? 'nearly half' : b === 'one' && hi < PIC_MS ? 'nearly one' : b;
  // and in the a === b branch: if (a === 'one' && hi < PIC_MS) return 'nearly one screen picture';
  ```
  The line then reads "…: nearly one screen picture later". Rebuild and re-shoot `101-report-*` if a shot includes that line.

**F4 (note): "the differences" holds for the typical reply only, with a 1.1 ms margin.**
- In the slowest tenth the gaps exceed a picture. On performance, Firefox as installed takes 31.8 ms for your command against instant paint's 7.0, a 24.8 ms gap. Chromium takes 22.1, a 15.1 ms gap. On balanced, Firefox as installed takes 34.0 against 16.7, a 17.3 ms gap.
- The same short answer also says Firefox as installed is "about 15 ms behind tt++" for your own command, a few lines below "a few milliseconds".
- About's opening is the owner's and stays. F2's "typical" covers the report.
- Fix: in the test guide, give the owner the largest typical gap (15.6 ms, 94 % of a picture) and the slowest-tenth gap (24.8 ms), so that his yes is an informed one. Name "typical" in the gap check's problem message.

**F5 (note): "small next to the time your connection to MUME takes" rests on no figure.**
- The report's existing "It is usually many times larger than anything on this page" is not measured either.
- This is the owner's judgment, which is fine.
- Fix: add one comment line above `ABOUT`, "the connection clause is the owner's judgment, not a checked claim (no RTT series)", so that a later session does not take it for a checked claim.

**F6 (note): plain English in "What you can do".**
- The sentence "…the performance power profile and Firefox's instant paint below are what help." reads awkwardly.
- Fix: "…the two settings below help: the performance power profile and Firefox's instant paint."
