# Review r18 (method): M52, `gfx.vsync.compositor.unobserve-count` 0 as a settings tip (stage 99, goal 3)

Date: 2026-12-08. Independent method review of the stage file's M52 section
(`docs/stages/99-text-first-while-things-move.md`, at 6fc9dc67), with M50 and
`hold-cause-99.md` for the mechanism. Read-only: the prediction
`s99/notes-m52.txt` (02:38, before the first run at 04:39), the dumps
`s99/m52-{a,b}-r{1,2}/` (`.json`, `.out`, `.prefs`, `.wayland.log.gz`), the
block logs, `m52.log` and `m52-reduced.txt`; the scripts `run-m52.sh`,
`series-99-m52.sh`, `reduce-m52.mjs` and `commit-bench.mjs` (Firefox start,
`user.js`, RAPL). r8 and r9 for the standards. No runs, builds or browsers;
the checks were short `nice -n 19` awk and node scripts over the dumps (not
kept). A short web check of the pref's history (Mozilla bugs 1117870 and
1748270).

## Verdict: PASS with notes

The tip may go into the report and About. The result holds. The prediction
was written first. The ABBA design is balanced: machine load per block was
1.28, 1.29, 1.33 and 1.41, with the same background programs. The reduction
matches the dumps. The pref has a fingerprint in the Wayland logs (F2), so
the question "did Firefox read it?" is answered. The wording needs four
changes (N1–N4). The pulse claim is allowed as "about 4 ms", with a caveat.

## F1. The pulse: is "about 4 ms" fair? (question 1)

Yes, as an average, but say that it varies.

- Under r9 the result reads level: −4.1 ms against spreads of 6.2 and 4.9.
  That reading stays in the report.
- Other ways of reading the same 12 runs all point the same direction:
  - Exact permutation test on the mean of run medians: p = 0.019 (924
    splits).
  - Mann–Whitney: U = 4.5 (verified), p ≈ 0.03.
  - Block means: A 24.8 and 24.4, B 20.7 and 20.2. The ABBA blocks do not
    overlap.
  - Pooled sends: median 25.0 against 20.0. Texts under 15 ms: 14 % against
    35 %.
- **B's spread is the pref's own behaviour, not noise.** The number of
  Wayland vsync frame callbacks in each B pulse run orders the run medians
  exactly (Spearman 1.0 over 6 runs):

  | B pulse run | vsync callbacks | median |
  |---|---|---|
  | b-r1 r1 | 5118 | 18.0 |
  | b-r2 r3 | 5434 | 18.6 |
  | b-r2 r1 | 5689 | 19.1 |
  | b-r1 r2 | 5998 | 21.4 |
  | b-r1 r3 | 6440 | 22.8 |
  | b-r2 r2 | 6740 | 22.9 |

  The A pulse runs all lie between 6749 and 6972, and their order does not
  match their medians.
- So in some runs the compositor manages to unobserve between the 20 Hz
  steps often, and in others rarely. The gain per session is roughly 2 to
  7 ms against A's mean. Its average is about 4 ms. M50's two runs (17.1)
  sat at the good end.
- A's own 6.2 ms spread has no such explanation, and it is the reason the
  r9 rule cannot call this "different".

Allowed in the report: "pulse about 4 ms sooner on average (24.6 → 20.5),
from about 2 to 7 ms depending on the session; level by the stage's strict
rule (run spreads 6.2 and 4.9), block means and rank tests agree (p ≈ 0.02–0.03)".
Do not use M50's −8.

The group fills behave like the pulse, but less strongly. All four B runs
are below all four A runs (permutation p = 0.029), but the effect is −2.5
ms and r9 reads it as level. Put it in the report as "about 2 ms, not
certain". Leave it out of About.

## F2. Proof that Firefox read the pref (question 2)

The `.prefs` copies prove only what `user.js` held. The Wayland logs prove
that Firefox acted on it.

**The fingerprint.** Firefox's Wayland vsync source asks for a frame
callback (`{Default Queue} wl_surface.frame` / `wl_callback.done`) only
while something observes vsync. With count 0 the compositor stops observing
sooner, so there are fewer callbacks. Callbacks per run (sends + 60 s at
rest):

| state | A (pref default) | B (count 0) |
|---|---|---|
| still | 1699–1717 | 818–836 |
| pulse | 6749–6972 | 5118–6740 |
| group | 6719–6851 | 5726–5804 |
| night | 6774–6894 | 5623–5711 |
| cloudy | 6752–6829 | 5883–5999 |
| balloons | 6802, 6862 | 6781, 6797 |

- In five of the six states, every B run is below every A run (20 of 20 B
  runs).
- The balloons paint every vsync, so there is nothing to unobserve, as M50
  and the prediction said. Those two B runs rest on their `.prefs` copies
  only.
- A second sign: the phase of each render commit (the `mesa egl` queue)
  after the last vsync callback. With the default, more than 8 ms after
  the callback come 1–4 % of the commits in pulse and group. With count 0
  it is 10–73 % in pulse and 42–46 % in group. These are composites that no
  longer wait for a vsync. Night and cloudy compose mostly on the step's
  own tick, so their phase hardly moves (7–9 % against 7–8 %); their
  callback count shows the change.
- The `frame_rate` 0 runs have no vsync loop (45–47 callbacks), as expected.

**Wanted:** cite this table in the stage file under "Checks". It turns
"the B figures fit the mechanism" into a per-run proof for 20 of the 22 B
runs.

## F3. The wrapped energy counter (question 3)

`m52-b-r1` B balloons, idle phase: the dump holds both RAPL samples.

- Package went from 261511.238732 J to 47.292847 J in 60.005 s.
  `max_energy_range_uj` is 262143328850, so the counter wrapped once.
- Corrected, the run drew **11.32 W** at rest. Its cores read 5.56 W, in
  line with the other balloon runs at 5.37–5.53.
- The B balloon pair is then 11.20 and 11.32 (mean 11.26) against A's
  11.11 and 11.22 (mean 11.17): **+0.10 W, level**.

Leaving the run out was correct by the rule. Reporting the corrected
figure with a footnote is better, because it closes the balloon watts with
two runs a side.

A second wrap, `psys` in the sends phase of `m52-b-r1` r2 still (−7143 W),
touches no reported figure: `psys` is not used.

Worth adding to `reduce-m52.mjs` or the shared library later: add
`max_energy_range_uj` when the delta is negative.

## F4. Three runs a side for night and cloudy, two for balloons (question 4)

This is enough for a player tip, but not for a statistical claim.

- With 3 + 3 runs, an exact permutation test cannot go below p = 0.10. Both
  night and cloudy reach that floor: every B run is below every A run.
- r8 F2 asks for six runs a side where a **1 ms** verdict is wanted. Here
  the effects are 5.8 and 3.7 ms, 2–4 times the larger run spread (1.7 and
  2.8). They pass r9's rule. Each B run also carries the pref's fingerprint
  (F2). The mechanism was predicted beforehand, and both results fall
  inside the predicted range (night −5 to −8, B 14.7 within 13–15; cloudy
  −3 to −6).
- Night and cloudy were crossed 2+1 / 1+2 between the blocks. Night's block
  means are A 21.0 and 19.6 against B 15.5 and 14.3. Cloudy's are A 20.1 and
  19.6 against B 15.3 and 17.7.

The report should give the counts: "three runs a side; every run with the
pref below every run without". It should not say "significant".

The balloons, two a side, matter only as "no harm". +0.5 ms is within B's
2.2 ms spread, and with F3 the watts are +0.10 W. That is enough for "does
nothing for the balloons".

## F5. Risks of a pref that applies to every site

- **What the pref is for.** Bug 1117870 (2015) added it with default 10 for
  B2G (Firefox OS). Touch events were dispatched from the compositor's vsync
  there, and unobserving after one idle vsync lost touches. Ten was "about
  80 ms of touch-to-main-thread delay, doubled". The author said he expected
  nobody to change it. That reason does not apply to desktop Firefox on Linux.
- **The open bug.** Bug 1748270 (2022, NEW, `power` keyword) proposes to
  "dramatically reduce" the value so the compositor unobserves sooner, to
  save power. It holds no measurements, no reported regressions and no word
  on 0. I found no bug report about problems with the value 0.
- **Power on other sites.** Fewer vsync wakeups is the direction Mozilla
  itself proposes. Our data shows no cost:
  - At rest: −0.10 to +0.16 W in every state.
  - Sends phase: pulse 5.23 → 5.08 W, night 7.20 → 7.09 W.
  - Group sends phase: 5.30 → 5.70 W, caused by one B run at 6.75 W; the
    other three are 5.30–5.39.

  Untested is a page that starts and stops animating at about 15–30 Hz
  (observe/unobserve churn on every frame). The cost per toggle is small,
  but we did not measure it.
- **Scope of the measurement.** One laptop, Linux, Wayland (Hyprland), a
  60 Hz screen (16.3–16.7 ms between callbacks in the logs), Firefox 161.0.1.
  On Windows, macOS and X11 the vsync source differs, and on a 120/144 Hz
  screen a vsync wait is half as long or less, so the gain shrinks. The
  About text must not promise milliseconds beyond "measured on our laptop".
- **Startup only** (`mirror: once`, per the hold-cause note's StaticPrefList
  reference): it needs a restart, as the draft says. Undo: about:config →
  reset.
- **Not 1.** M50 showed that 1 changes nothing: the compositor unobserves
  only when the skip count *exceeds* the pref. The tip must say 0 plainly,
  because "lower it a bit" would not work.

## Notes on the wording (N1–N4)

**N1. "while something on the page moves" is too broad.** The balloons
gain nothing (+0.5, level), and the group fills gain at most about 2 ms.
Name the cases: a night or cloudy sky, or a pulsing spell timer. Add "not
the balloons".

**N2. "nothing changes on a still page".** Still is +0.3 ms (11.8 → 12.1;
permutation p = 0.086, all four B runs at 11.8–12.4 against A's 11.7–11.9).
It is far under the 1 ms rule, but a strict reader could call it a hint of
a small cost. A plausible cause: the vsync source is off more often, see
F2's 1700 → 820, and restarting it costs a little. Write "no change we could
measure on a still page" in About, and "+0.3 ms, level" in the report.

**N3. The figures need their scope.** "4–6 ms" is fair: night −5.8, pulse
about −4, cloudy −3.7, which rounds to 4. It holds only for a 60 Hz screen
on this laptop. Say "on our laptop" in About. In the report, give the
setup (Linux/Wayland, 60 Hz, Firefox 161).

**N4. Power.** "we measured no extra power" is true at rest and while
sending: the largest rise is +0.16 W. Keep it.

Code note, not a blocker: `about.tsx`'s `LINK_RE` styles `about:config` and
`layout.frame_rate` as tokens. Add `gfx.vsync.compositor.unobserve-count`
there if the new line should look the same.

## Allowed wording

**About (Firefox row, after the instant-paint sentence):**

> Without instant paint, a second setting helps while the sky shows a night
> or clouds or a spell timer pulses: in about:config set
> gfx.vsync.compositor.unobserve-count to 0, then restart Firefox. On our
> laptop text then came about 4–6 ms sooner in those moments, with no
> change we could measure on a still page or with balloons, and no extra
> power. It applies to every site in that Firefox; easy to undo. With
> instant paint it is not needed.

**Report figures** (default Firefox, Linux/Wayland, 60 Hz, `balanced`, rule
W, mean of run medians, A → B):

| state | figure | wording |
|---|---|---|
| night | 20.5 → 14.7 (−5.8), 3 runs a side | different by r9 |
| cloudy | 19.8 → 16.1 (−3.7), 3 runs a side | different by r9 |
| pulse | 24.6 → 20.5 (−4.1) | "about 4 ms, 2–7 by session; level by r9's strict rule, rank tests and block means agree" |
| group | 26.3 → 23.9 (−2.5) | "about 2 ms, not certain" |
| still | +0.3 | level |
| balloons | +0.5 | level; watts +0.10 W with the corrected run (F3) |
| `frame_rate` 0 | ±0.5 | level, one run a side |
| watts and CPU at rest | largest rise +0.16 W, +0.5 points of a core | — |
| slow tenth | 1.1–3.8 ms lower in every moving state but the balloons | — |

The table in the M52 section can stay as it is, with three additions:

- the F2 table under "Checks";
- F3's corrected 11.32 W as a footnote;
- the pulse line's reading from F1.
