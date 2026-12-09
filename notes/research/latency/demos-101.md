# The demos (stage 101, the owner's addition of 2026-12-09)

The owner: "`#weather demo` made the computer a little warm. Does the weather
demo draw the weather with the improvements we made, or do all the weather
demos, the balloon demo etc. need a look?"

Read from the source at `main` e2eb598c (no build, no browser), then measured
(M64's figures and the series before it: the section "Measured" at the end).

## What exists

Only one family of user demos exists: `#weather …` (src/weather/demo.ts,
demo-script.ts, demo.css; a lazy chunk loaded on the first `#weather`
command, src/weather/hook.ts). Nothing else in `src/` is a demo a user can
start:

- `src/chrome/kit/gallery/*` is the lantern kit's gallery, `?kit`, on the dev
  server or a `VITE_KIT=1` build only (src/main.ts:31, ADR 0127). Not in the
  production build. Its "demo" boxes are static look frames.
- `src/replay/dev.ts` (`?replayhtml`, `?watchframe`) is dev server only.
- `src/weather/dev.ts` (`?weather`, `window.__weather`) is dev server only.
- No other `#… demo` command: src/script/commands.ts names only `#weather`'s
  (HINT_WEATHER), src/app/app.ts routes `#weather` to the hook.

## The scenes

Every scene drives the **same engine with the game's own inputs**: pinned
`WeatherState` (`controller.pin(…, { smooth })`, the same path as a GMCP
Char.Vitals or Event.Sun), events (`engine.emit`: the same events a game
line or GMCP gives), and in the whole demo only, `setSpeed`. So the weather
is drawn exactly as it is in play: the worker's modules at their own rates,
the mix floor at FPS_FAST while a pinned value eases (as when the game
changes it), the page path or the placeholders by the content rate
(ADR 0194/0195; Chromium's night on the placeholders, ADR 0195 addendum).
The demo forces no rate.

| scene | command | length | what it plays | rates it implies (the weather's own) |
|---|---|---|---|---|
| all | `#weather demo` | 181 s, 23 steps | starry night, a whole sunrise (3×), birds, clouds → rain, clear, a whole sunset (3×), moonrise, clouds → downpour at night, three strikes, snow + gust, fog, darkness, a second sunrise (3×), a new day, indoors/out, stun, incapacitated → dying, standing + birds, a kill and a level-up balloon, back | the costliest weathers back to back: rain and transitions 30, snow, birds, shooting stars, strikes 60, turns 30 (the sky asks FPS_FAST itself), night 12, fog 12, body effects 30 |
| sunrise | `#weather demo sunrise` | 80 s | night (5 s), a whole sunrise at the game's pace (60 s, by the clock: `dayAt` pinned), the day (12 s), back | the turn 30 (sky FPS_FAST), then a settled day 3 |
| sunset | `#weather demo sunset` | 86 s | the mirror: late day, a whole sunset, the night, a shooting star | turn 30, night 12, the star 60 |
| snow | `#weather demo snow` | 58 s | snow by day (30 s, a gust), by night (25 s) | snow 60 |
| birds | `#weather demo birds` | 43 s | three flocks and an insect on a clear day | birds 60 between settled-day 3 |
| rain | `#weather demo rain` | 39 s | clouds, rain, downpour by day | clouds 15/20, rain 30 |

`setSpeed` (`{ speed: DEMO_TURN_SPEED }`, 3) is used only in the whole demo's
three turns: the slow paces run 3× faster (a 60 s turn in 20 s); it changes
the tempo, not the frame rate (director `speedK`, env `speed`). Back to 1 at
the next step, at release, and at any end (`unspeed`). `director.moving(…,
turn)` keeps the mix floor off for a turn's sky selection, as in play.

## What the demo adds beyond its weather

Main thread, `demo.ts` / `demo.css`, the caption box (made at the start,
removed at the end):

1. **The progress bar: one CSS transform transition per step, the step's
   whole length** (`.wc-wdemo-fill`: `transition: transform <ms> linear`,
   set in a rAF in `Caption.show`). The steps follow each other with no gap,
   so a transition runs **from the first second to the last: 181 s in the
   whole demo, 39–86 s in the scenes**. It is not in the quiet page's
   `STEPPED` (only `.wc-gp-fill`'s transform and the named keyframes): it
   runs on the browser's clock.
   - Firefox `layout.frame_rate` 0: a running transition keeps the refresh
     driver ticking, so the page paints as fast as it can for the whole
     demo: the "spin" of movers-100 #39, the account mark's and the import
     bar's case before ADR 0203. **This breaks the rules** (an endless-like
     loop not on the quiet page under `frame_rate` 0).
   - Default Firefox: 60 Hz refresh observed for the whole demo (V-obs).
   - Chromium: a compositor transform animation (`will-change: transform`):
     cheap, but it is the kind that holds the text (C-hold; ADR 0198, 0200).
   - The comment at the top of demo.ts says "Nothing runs per frame": true
     of script, not of the browser's clock.
2. **Fades: one-shots.** The box's opacity 0.4 s at the start and the end;
   at each step change the body fades out 0.22 s and back in 0.22 s (after
   `FADE_MS`, 220): 22 changes in the whole demo, about 22 × 0.44 + 0.4 ≈
   10 s of fades in its 180 s window (rain 1.7 s in 38 s, sunrise 2.2 s in
   79 s; r36 F6). Short; under `frame_rate` 0 each is a short
   spin. Left on the browser's clock (as every short one-shot is: movers-100
   #9–#12, #50–#53).
3. **Timers:** one `setTimeout` per scripted event (about 60 in the whole
   demo), one 220 ms swap timeout per step, and in the sunrise and sunset
   scenes a 1 s `setInterval` for the clock line ("the day begins in 0:42"):
   a text write a second when it changes. Two one-shot rAFs per step (the
   bar's start) and one at the box's start. Nothing per frame.
4. **The box itself:** opaque, `z-index` 95 over the front weather layer, no
   blur, no filter, no shadow. Static between steps.

## Balloons in the demo

`{ balloon: 'great' }` and `'levelup'` (the whole demo's step "A kill and a
level up") and `#weather balloon …` call `controller.balloons(true)`: the
same Balloons module as in play (balloons/notices.ts, `startNotices`), only
loaded even with Balloons off. So their clocks are ADR 0196's: the
frame-rate test at a launch onto an empty sky (`testFrameRate`, `fresh` 0),
the 60 Hz drift-corrected timer under 'asap', the animations stepped from
it; `data-wc-balloon-clock` tells which. Nothing in the demo bypasses it.
The balloons' 60 Hz timer is the owner's choice (stage 99 feedback) and is
the weather's designed cost, not the demo's.

## The verdict from the source

- The weather in every scene is drawn with stages 93–101's improvements:
  same engine, same rates, same paths. Nothing demo-specific forces a rate.
- One thing breaks the rules: **the caption's progress bar**, a CSS
  transition that runs through the whole demo, not stepped by the quiet page.
  Under `frame_rate` 0 it makes Firefox paint flat out for as long as the
  demo runs, on top of the weather.
- The rest is either one-shot (fades), 1 Hz (the clock line) or the weather's
  own cost (rain 30, snow, birds, strikes and stars 60; balloons 60 under
  'asap'), which is high by design: the whole demo plays the costliest
  weathers back to back.
- The fix (feat/101-demos): the bar as a Web Animation handed to the quiet
  page (`quietStep`, ADR 0204's pattern): 20 Hz steps, the same linear fill
  over each step's length. The fades stay.

## Measured

`demos-101.mjs` (system Firefox 161 over Marionette, fresh profile, with
`layout.frame_rate` 0 "sys0" and default "sys"; Chromium 158 through
Playwright; headed on workspace 9; the cockpit against a loopback MUME
whose login GMCP comes from `tests/fixtures/gmcp-demo.log`), driven by
`run-m64.sh`, reduced by `reduce-m64.mjs`. Package W from RAPL and the
browser's CPU over each scene's own length from the command; "nocap" is
the same demo with its caption box `display: none` (the same weather,
pins, events and pace); "wx" is the weather set by GMCP, no demo, 30 s
after 10 s.

**Before the fix** (`main` + the bench, `s101/dist-dm101`; 2026-12-09
10:01–11:05, one run each; `s101/demos/pre-A-r1.txt`, `pre-A-r2.txt`
(the whole demo's nocap again: the first runs typed `#weather demo all`,
a usage error, and are dropped; the bench's command was corrected during
pre-A-r1 (after 10:24), and the runs after it typed the bare command; r36
F11), `s101/demos-pre-reduced.txt`): see ADR
0205's table. Under `frame_rate` 0 every scene drew 53–57 W against
9–14.5 W without the caption: **the caption's bar adds 38–48 W and about
two cores, in every scene**. Default Firefox +1.0–1.4 W, Chromium
+0.8–1.7 W. Without the caption each scene costs about its weather by
GMCP (heavy rain 7.6, snow 11.6, a clear night 5.5 W under `frame_rate`
0).

So the answer to the owner: the demo does draw the weather with the
stages' improvements; what made the laptop warm was the caption's
progress bar, not the weather. The whole demo without it is still the
costliest weathers back to back (12.5 W under `frame_rate` 0, 11.8 W in
default Firefox, 6.6 W in Chromium): that is the weather's design.

**M64** (the fix against main, ABBA, `s101/m64-reduced.txt`): `frame_rate`
0 rain 54.7 → 13.5 W, sunrise 54.0 → 15.2 W, the whole demo 52.5 → 18.6
W; default Firefox and Chromium unchanged within one run's noise. See ADR
0205 (Accepted, review r36). B is 4.5–6.0 W over nocap (pre's single
runs, another series); the 20 Hz steps and the fades' one-shot spins
(estimated 1–2.3 W) are not separated. That part of it is the 20 Hz
steps' paints (the account mark's case, M61) is a hypothesis.
