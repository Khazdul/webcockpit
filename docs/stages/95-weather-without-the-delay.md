# Stage 95: the weather without the delay

Status: Planned (2026-12-06). Follows stage 94
(`94-text-as-fast-as-a-terminal.md`), whose log, method and tools apply.

## Goal

With the weather on (the default), default Firefox shows a line of game
text 21–24 ms after it reaches the machine; with the weather off 12;
tt++ through MMapper about 8. Take the weather's 10 ms away, so that the
weather on is as fast as the weather off, in every scene, without a
cost in power, and with Chromium no slower. The owner's frame: the text
comes first; the weather may change a little where that is needed (he
decides from before-and-after pictures before anything visible is
built); the balloons must be looked at too.

## What is known (stage 94)

- **The cause** (M19; review `notes/research/latency/review/r5-method.md`
  F1): the weather's two page-sized canvases are placeholders of the
  worker's OffscreenCanvas. Every paint of the page makes Firefox
  composite once too early, without the text; the picture with the
  text waits for the next screen refresh. ADR 0190 removed the same for
  the map.
- **Which commit to time:** with placeholder canvases on the page the
  early commit damages the content area only and does not hold the
  text; the text is in the first whole-window commit (rule W,
  `review/scripts/r5/wrule.mjs`). Rule S3 alone is wrong there. A new
  candidate needs its own proof of which commit holds the text (the
  strip check of M19: the canvases moved off the output pane).
- **Figures, default Firefox, unprompted text, `balanced`:** weather off
  12.0–12.4 / 14.5; on 21–24 / 30–32; `layout.frame_rate` 0: 12 and 20.
  After a typed command 25.4 with the weather on, 24–25 off (the
  command's own delay hides the weather's). The less the sky draws, the
  later the text (33 at a picture every 5 s). Chromium 13–16 either way.
- **The first trial** (M20a, `wx-page` on `trial/94`, not reviewed): the
  worker posts each frame to the page, shown through `bitmaprenderer`.
  Quiet sky (3 pictures a second): 14.6–16 at the same power. Busy sky
  (30–60 a second): +10 W, text at 26, Chromium 25 against 15. `2d`
  (drawImage) costs 1 ms of main thread a frame in Firefox. 2.5 ms
  remain against the weather off even on a quiet sky: not explained.
- **The block's flaw:** the sky's activity was not controlled (45 to
  1,676 weather frames in runs of 55 s under the same seeded clock).

## Leads, in order

1. **A sky the bench controls.** A seeded quiet spell and a seeded busy
   spell (the birds of `src/weather/worker/daylife.ts`, rain), chosen
   per run and shown in the verify line with the frame count. Without
   it nothing below can be compared.
2. **Where the 10 W go on a busy sky.** Is it `transferToImageBitmap`,
   the post, the page's show, or the compositor taking two 3456 × 1944
   pictures 60 times a second? Profile one busy run each way.
3. **Candidates** (trial flags, one at a time, each with the strip
   check):
   - only the layer that changed is posted; the front layer only while
     it has something;
   - the page path while the sky is quiet and the placeholder while it
     is busy (a busy sky keeps the compositor warm anyway: check that
     the text is then on time, by rule W);
   - a smaller picture scaled up by CSS (visible: pictures for the
     owner);
   - a lower top rate for the busy spells (visible: the same);
   - the sky drawn on the page's own thread in small dirty rectangles
     (no worker picture at all; the cost to the text's frame measured);
   - anything that stops Firefox's early composite while keeping the
     placeholders (a different canvas kind, `desynchronized`, a
     commit from the worker timed away from the page's paint).
4. **The 2.5 ms that remain** on a quiet sky with `wx-page:still`
   (14.6 against 12): the panes made see-through for the weather? Try
   the weather's CSS without its canvases.
5. **The balloons** (ADR 0159, 0168: DOM on the compositor, not the
   weather's canvases). Measure text while a balloon flies, with the
   weather on and off, before and after the cure; and check with the
   tools in `notes/research/balloons/pacing/` that the cure does not
   make the flight less smooth.
6. **Open from stage 94, small:**
   - default Firefox after a typed command on the `performance`
     profile, with and without `layout.frame_rate` 0 (not measured:
     tells whether the setting is still worth its line in the report
     once the profile is advised);
   - a line in the latency report and About advising the laptop's
     `performance` profile (the owner's decision: there, not in the
     client's help).

## Decided by the owner (2026-12-06), not to be reopened

- No echo held back until the reply. No keep-awake worker of any kind
  (the `performance` profile is the answer). No own compositor layers
  in Chromium.
- The weather stays on by default.
- Nothing is pushed, released or published; the report is working
  material.

## Method

As stage 94 ("Method", "Tools"): prediction first, before and after in
the same scene, two runs a state in alternating order, tt++ in kitty
through MMapper in every series, the machine at rest, settings saved
and restored. Rule W for Firefox with placeholder canvases; S3 where
the page paints by itself without them, after the strip check. Trials
on a trial branch (start from `trial/94`: flags `wx-page`,
`wx-page:2d`, `wx-page:still`, `wx-cap`, and the bench's `strip+`
prefix in `series-94-m12.sh`). An independent method reviewer before
anything is called an improvement. What holds is built by a build
agent with tests and an ADR.

## Tasks

- [ ] A controlled sky in the bench
- [ ] The cost of a busy sky found
- [ ] Candidates measured, reviewed
- [ ] Pictures for the owner where a candidate is visible
- [ ] The balloons measured
- [ ] Built (ADR, tests); final series; report data
- [ ] The `performance` line in the report and About; the setting's
      worth on `performance`

## Trial log

Dumps and builds of this stage: `~/.cache/webcockpit-latency/s95/`
(series run with `S93=…/s95`). Trial build `trial/95` b12cc04c
(`s95/dist-t95`): the flags `wx-sky:quiet|busy`, `wx-seed:N` and the
candidates (`notes/research/latency/series-95-m21.sh`, header). Blocks
continue stage 94's numbering.

### M21, 2026-12-06: the controlled sky and the reference states (lead 1)

Unprompted text, default Firefox, `frame_rate` 0 and Chromium; states
weather off, the placeholders as they are (`none`) and `wx-page`, each
weather-on state on the quiet and the busy sky (seed 1); two shuffled
rounds of 80; tt++ in kitty through MMapper in each round. Rule W for
Firefox with the placeholders, S3 beside it; the weather off by S2/S3.

- **Prediction** (written before the run):
  - The sky is reproducible: weather frames per run within 5 % across
    runs of the same sky and client (quiet about 150 frames at 30 then
    3 a second; busy 60 a second the whole run).
  - Default Firefox, rule W: weather off 12 / 14.5; `none` quiet 28–34
    (a cold compositor, as `wx-cap` 0.2–1), `none` busy 18–24;
    `wx-page` quiet 14–16, busy 22–27 at +8–10 W.
  - `frame_rate` 0: off 12; `none` 20–21 on either sky; `wx-page`
    quiet 12–14.5, busy 14–20.
  - Chromium: off 13–16; `none` within 1 ms of off on either sky;
    `wx-page` quiet as `none`, busy 20–25.

## Test guide (owner)

## Feedback
