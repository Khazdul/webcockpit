# Movers inventory (stage 100, goal 2)

Read-only inventory of everything in `src/` that moves or repaints on its
own or on an event, derived from the source at `main` b9fbee79 (no build,
browser or measurement), then compared with stage 99's M53 table
(`docs/stages/99-text-first-while-things-move.md`, section "M53").

I've inventoried every mover I could find in `src/` by reading the code only (`main` at b9fbee79). Here is what matters most:

- **Four movers M53 missed are in default play and run off GMCP.** The weather's resting/sleeping vignette (12 Hz while resting), the map repainting on every HP change and every move, the weather's indoor/outdoor crossfade on each crossing, and fog. In default Firefox the first, second and fourth should hold the text the way the night sky does. The crossfade's 30 Hz runs on the weather placeholders, which are worker canvases: it costs about what M21 measured for a busy sky. None of the four is a page animation, so stepping at 20 Hz via the quiet page does not apply to them.
- **What is already handled:** the quiet page steps only the timers' pulse (`wc-tm-pulse*`) and the group fills (`.wc-gp-fill` transform). ADR 0196 changes the balloons only under `frame_rate` 0, and ADR 0199 the start sky only under `frame_rate` 0. Everything else runs on the browser's clock.
- **Nothing is held in Chromium by worker canvases.** The text is held only by compositor-run CSS or Web Animations: the balloons (off by default), the Statistics slide-ins (pane off by default) and one-shots.
- **Under Firefox `frame_rate` 0, six infinite loops are not handled.** Four are CSS animations: the import bar, the account "working" pulse, the key-capture pulse and the replay poster's breathing. Two are page rAF loops: the Spotlights viewer while a reel plays and the `#perf` overlay. Worker loops do not spin: stage 99's `bal-lock` found worker frames tick at 1000/60.

Cost shorthand used in the table:
- **C-hold**: Chromium holds the text 28–50 ms against 9 (a compositor-thread animation).
- **BF+3**: a main-thread paint keeps Chromium's renderer observing BeginFrames for about 48 ms, ≈ +3 ms on text in that window.
- **V-obs**: default Firefox's compositor keeps observing vsync. Continuous above ≈ 6 Hz the text reads ≈ 25 ms against 12. A single paint holds text that arrives in the next ≈ 170 ms.
- **spin**: under `frame_rate` 0 it repaints as fast as possible while it runs (watts, CPU).
- **RM**: whether reduced motion is respected. Conf: H high, M medium, L low.

## Inventory

### Cockpit panes and game view

| # | file:line | mech. | what moves | in play | duration / rate | thread | handled | RM | Chromium | def. FF | fr 0 | conf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | panes/timers.css:316,335 | CSS keyframes infinite (opacity, filter) | timers' pulse (fill, ring, icon) | a timer near its end; **Timers pane off by default** (types.ts:953) | 1.4 s loop | compositor (opacity) / main (filter) | quiet page, 20 Hz steps | no rule (stepped anyway) | was C-hold; stepped: BF+3 | V-obs (≈ 24–26) | stepped | H |
| 2 | panes/group.css:301 | transition transform 0.4 s | group fills | every Group.Update vital change (fights, ≈ 3/s); pane on by default | 0.4 s each | compositor | quiet page, 20 Hz | no | stepped: BF+3 | V-obs in fights | stepped | H |
| 3 | panes/group.ts:556 (dom.ts:65 `SecondTick`) | 1 s timer | sanctuary ring, time, tooltip | a timed sanctuary status | 1 Hz | main | ADR 0191 (write on change) | n/a | ≈ 0 | small (≈ 17 % of each second observed) | fine | M |
| 4 | panes/character.ts:485,614 | one-shot timer to the next second | Character stones' countdown text and fill | **default: spells show as stones** (any spell or timer running) | ≤ 1 Hz, half-px steps | main | ADR 0191 | n/a | ≈ 0 | small, as #3 | fine | M |
| 5 | panes/timers.ts:498 | `SecondTick` | timers' times and fills | Timers pane on and a timer running | 1 Hz | main | ADR 0191 | n/a | ≈ 0 | small | fine | H |
| 6 | panes/comm.ts:1325 | setInterval 30 s | comm ages | comm in list mode (default on) | 1/30 Hz | main | — | n/a | ≈ 0 | ≈ 0 | fine | H |
| 7 | panes/comm.ts:1555 | timer ≤ 1 s | column snippets after a burst | Comm.Channel.Text bursts | one-shot ≤ 1 s after | main | — | n/a | BF+3 if text is within 48 ms | one-shot V-obs | fine | M |
| 8 | panes/anchored-list.ts:336 | 150 ms settle | comm "more" or anchor state | after a scroll or growth | one-shot | main | — | n/a | ≈ 0 | ≈ 0 | fine | M |
| 9 | panes/comm.css:102,585 | transition width 0.18 s | column / search width | fold, resize, search (user) | 0.18 s | main (layout) | — | yes (:993) | BF+3 | one-shot V-obs | spin 0.18 s | H |
| 10 | panes/comm.css:427,445,804 | transition opacity 0.12–0.18 s | handle, spine, bubble meta | hover | one-shot | compositor | — | yes | C-hold while running | one-shot | short spin | H |
| 11 | panes/character.css:1036,1435 | transition opacity, colour | herblore `+`, tab colour | hover, tab click | 0.12–0.15 s | compositor / main | — | no | C-hold (opacity), BF+3 (colour) | one-shot | short spin | H |
| 12 | layout/docks.css:219,226 | transition opacity 120 ms | pane grip texture | pointer enters a docked pane | one-shot | compositor | — | yes (:229) | C-hold ≈ 120 ms | one-shot | short spin | H |
| 13 | map/worker/core.ts:863 → map/client.ts:97 | worker render, bitmap, page 2d `drawImage` | the whole map canvas | **every room move (Room.Info), group move, and every HP change: tokens and tokenHp on by default** (types.ts:980; map/tokens-feed.ts:77–98 sends exact HP) | per change, ≈ 1 frame after the GMCP | worker + main paint | ADR 0190 (no placeholder) | n/a | BF+3 on lines within 48 ms | one-shot V-obs about 170 ms per frame; fights 1–3 Hz | fine | M–H |
| 14 | map/worker/core.ts:813–830 | worker rAF loop, scene every 66 ms | script-mark blink (cos, 1 s) | a script's mark (rare) | 15 Hz | worker + main paint | — | no | BF+3 | V-obs continuous | fine (worker ticks 1000/60) | H |
| 15 | panes/panes.css:149,199; map-loading.ts:75,137 | transitions opacity 250 ms, transform 220 ms | map loading pill and bar | map load, tileset (season) change | one-shot | compositor | — | yes (:206) | C-hold | one-shot | short spin | H |
| 16 | panes/script-pane.ts (via script/engine/timers.ts) | Lua `tempTimer` redraws | script panes | user scripts; bundled `mercenaries.lua:338`, `almanac.lua:1567` (not on by default) | 1 Hz typical | main | — | n/a | ≈ 0 | small | fine | M |
| 17 | chrome/stats-pane.ts:604,506 | WA 200 ms transform + opacity | kill card, row slide-in | **each kill** while Statistics is shown (off by default) | 200 ms | compositor | — | yes | **C-hold on the kill's burst** | V-obs | spin 200 ms | H |
| 18 | chrome/stats-pane.ts:620,647 | setInterval 1 s | run clock m:ss; ages every 60 s | Statistics shown and a run live | 1 Hz | main | — | n/a | ≈ 0 | small | fine | H |
| 19 | chrome/stats-pane.ts:538 | `scrollTo` smooth | list to the end | "more" click | about 0.3 s | main / compositor scroll | — | yes | BF+3 or C-hold | one-shot | spin | M |
| 20 | ui/input-pane.ts:1503 | setInterval 500 ms class toggle | drawn caret | `cursor-blink` on (off by default, ADR 0191) | 2 Hz | main | ADR 0191 | n/a | ≈ 0 | small (≈ ⅓ of the time observed) | fine | H |
| 21 | ui/ui.css:378 | native caret, `caret-animation: manual` | hidden native caret | command line focused | Chromium: none; Firefox: its own caret timer (≈ 1.7 Hz after each key until GTK's ~10 s timeout) | main | Chromium only (ADR 0193) | n/a | 0 | **unknown: may paint** (ADR 0193: not measured) | own timer | L |
| 22 | native carets elsewhere (editor/cm.ts:239; comm search; chrome inputs) | browser caret blink | visible carets | editor or field focused while text flows | ≈ 2 Hz | main | — | no | ≈ 0 | small | fine | M |
| 23 | ui/clock-strip.ts:106 | 1 s timer, text | input-row countdown | **phone layout (no menu bar), always when synced** | 1 Hz | main | — | n/a | ≈ 0 | small | fine | H |
| 24 | menubar/bar-clock.ts:170 | timer, SVG path | menu bar ring | desktop, synced | a step every 3–9 s; 1 Hz while hovered | main | ADR 0191 | n/a | ≈ 0 | ≈ 0 | fine | H |
| 25 | app/perf-overlay.ts:54,55 | rAF every frame + 250 ms text | `#perf` box | opt-in `#perf` (and it distorts the latency it shows) | 60 Hz + 4 Hz | main | — | no | BF+3 continuous | V-obs continuous | **spin** | H |
| 26 | core/fs-debug.ts:88 | 1 s interval | debug box | debug flag | 1 Hz | main | — | n/a | ≈ 0 | small | fine | H |

### Weather and balloons

| # | file:line | mech. | what moves | in play | duration / rate | thread | handled | RM | Chromium | def. FF | fr 0 | conf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 27 | weather/worker/sky.ts:2468; engine.ts:91–103 | worker canvas: placeholders, or page path (2d `drawImage` per frame) | sky: night 12, cloudy 15/20, settled day 3; shooting star 60; sun moments, darkness, transitions 30 | weather on by default; outdoors | continuous | worker / main | ADR 0194, 0195 (path by rate) | no | no hold (M41) | page path V-obs: night ≈ +10, cloudy ≈ +7 | ok | H |
| 28 | sky.ts:947 (`outMoving`); signals.ts:5–10 | worker, 30 Hz on placeholders | **indoor/outdoor crossfade; light and darkness** | **each move across an indoor/outdoor edge (Char.Vitals weather present/absent), Event.Darkness** | seconds (MIX_TAU 0.9 s) + 1 s PAGE_HOLD | worker | — | no | no hold | placeholders at 30 Hz: ≈ +3–7 (M21-like) **on the room text that follows** | ok | M |
| 29 | weather/worker/body.ts:337,461 | worker, 12 Hz, front layer | **resting/sleeping breathing vignette (5.5 s)** | **position resting or sleeping (Char.Vitals); indoors or by day too** | continuous at 12 Hz | Firefox: page path, main paint; Chromium: placeholders | — | no | no hold (placeholders) | **V-obs ≈ +10, like the night sky** | ok | M–H |
| 30 | body.ts:461–465 | worker, 30 Hz | stun shake and flare (3 s), blood, heartbeat wash | bash (selfBashed / stunned), incapacitated, dying | 3 s, or while down | worker | — | no | no hold | placeholders ≈ +3–7 | ok | M |
| 31 | weather/worker/fog.ts:635 | worker, 12 Hz | fog drift | Char.Vitals fog | continuous | Firefox: page path | — | no | no hold | **V-obs ≈ +10** | ok | M |
| 32 | weather.ts:1820; signals.ts:165,308 | worker, 60 Hz | **lightning strike from a game text line**; storm window adds strikes for 30 s | flash message line (text-driven) | 0.1–0.3 s per strike | worker | — | no | no hold | placeholders, one-shot right after the line | ok | M |
| 33 | weather.ts:1826–1828 | worker 30/60 Hz | rain 30, snow 60 | Char.Vitals weather | continuous | worker | ADR 0194 | no | no hold | ≈ +3–7 (M21) | ok | H |
| 34 | weather/worker/daylife.ts:269 | worker, BIRD_FPS | birds, insects, glimpses | random by day, outdoors | seconds | worker | — | no | no hold | placeholders | ok | M |
| 35 | layout/docks.css:98 | backdrop blur over weather | dock glass re-blurred per weather frame | glass docks + weather, Chromium | multiplies #27–34 | GPU (viz) | — | n/a | GPU cost, probably no text hold | flat in Firefox | — | L |
| 36 | weather/balloons/balloons.ts:367,488 | WA flight + rAF rig loop | balloon flight | a kill, level, death, achievement (off by default) | 20–30 s | compositor + main | ADR 0196 under fr 0 only | yes (fade, no flight) | **C-hold ≈ 30 vs 14** (M32/M47) | **V-obs ≈ 28** | timer 60 Hz | H |
| 37 | balloons/rig.ts:217,223; passengers/*.ts:90–143 | CSS keyframes infinite (transform, opacity, filter) | rig and passenger life (≈ 8–12 at once) | while a balloon flies | 0.37–5.8 s loops | compositor | ADR 0196 under fr 0 | yes (`.rig-rm`) | part of #36 | part of #36 | stepped | H |
| 38 | rig.ts:540,714; passengers `once`/`bob`/`lids` | WA one-shots | sign swap, kick, nods, glances | during a flight; a joined kill | 0.3–0.9 s | compositor | as #37 | yes | part of #36 | part of #36 | stepped | H |
| 39 | weather/demo.ts:263,419; demo.css:22,48 | 1 s timer, transitions | demo caption and progress bar | `#weather demo` | demo only | main | — | no | — | — | spin | H |

### Start page, boot and Enter MUME (no game text except #43)

| # | file:line | mech. | what moves | in play | duration / rate | thread | handled | RM | Chromium | def. FF | fr 0 | conf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 40 | start/sky/index.ts:473,568 | page rAF canvas loop; still: 2 s timer | start sky (bodies ≈ 10 Hz, twinkle ≤ 30, clouds, precip), CSS gradients 2 Hz | start page only; disposed when hidden | 60 steps/s | main | ADR 0199 (timer under asap) | yes (2 s still) | would hold | would hold | handled | H |
| 41 | start/sky/index.ts:661 | WA opacity 900 ms | canvases fade in | sky mount | one-shot | compositor | — | yes | — | — | spin 0.9 s | H |
| 42 | start/wordmark-svg.ts:452; wordmark.tsx:136 | WA transform | sheen pass | start page: 4 s after it shows, then every 20–45 s | one pass | compositor | — | yes | — | — | short spin | H |
| 43 | chrome/enter-transition.ts:96,130,140 | WA: leave 0.6 s, zoom 0.45–6.3 s, **mask-position sweep** and opacity 2.3–6.3 s | start surface over the cockpit | **Enter MUME, while the login banner and the first lines arrive** | 6.3 s | zoom and fade: compositor; **mask sweep: main-thread repaint** | — | yes (220 ms fade) | C-hold + BF+3 on the login lines | V-obs on the login lines | spin 6.3 s | H |
| 44 | chrome/start-morph.tsx:359–484 | WA geometry (left/top/width/height on desktop), pieces on phone | frame morphs | start-page navigation | about 0.4–0.8 s | main on desktop, compositor on phone | — | yes (`--lk-ts` 0.2) | — | — | spin | H |
| 45 | chrome/start.css:84–215, 375–393, 569–763, 921–934 | transitions: 2.5 s colour/shadow/filter; 0.45 s | brand, almanac, menu colours following the sky light; hovers | start page | one-shots | mixed | — | yes (:894) | — | — | spin | H |
| 46 | chrome/start.css:548 | CSS keyframes infinite opacity 2.4 s | `wc-so-mark.is-pulse` (account dialogs, account-dialogs.tsx:281) | while an account step works | infinite while shown | compositor | **no** | **no** | C-hold if over a cockpit | V-obs | **spin** | H |
| 47 | chrome/start-surface.tsx:700 | 1 s interval (Preact) | almanac game time | start page | 1 Hz | main | — | n/a | — | — | fine | H |
| 48 | boot/first-paint.ts:191,229 | 2 s timer (sky CSS); WA fade 250 ms | first-paint sky, loader fade | boot | until boot | main / compositor | — | yes | before text | — | short spin | H |
| 49 | app/boot-progress.ts:141 | WA opacity 1.35 s | start page reveal | boot | one-shot | compositor | — | yes | — | — | spin 1.35 s | H |

### Chrome frames, editor, watch and replay views

| # | file:line | mech. | what moves | in play | duration / rate | thread | handled | RM | Chromium | def. FF | fr 0 | conf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 50 | chrome/kit/look-overlay.css:51,104,242 | CSS keyframes | veil, dialog, popover in | user opens a dialog | 0.16–0.3 s | compositor | — | yes (:307) | C-hold | one-shot | short spin | H |
| 51 | chrome/kit/look.css:238,242,631; frames/profiles.css:168 | CSS keyframes fades | title swap, flash messages | user, save results | 0.15–0.3 s | compositor | — | yes (:666) | C-hold | one-shot | short spin | H |
| 52 | chrome/kit/look-controls.css:902 (look-controls.tsx:727; account/working.tsx:149) | CSS keyframes transform | time bar | account KDF work | 1 s or set by the caller | compositor | — | yes (:955) | C-hold | V-obs | spin | M |
| 53 | look-controls.css, look-glass.css:63, window.css:184,256, spotlights*.css, scripts.css:348, history*.css, profiles.css:79,96, looks/picker.css:553, watch.css:432, editor/*.css | transitions 0.12–0.45 s (colour, shadow, opacity, transform) | hovers, focus; window content dims on focus loss (window.css:256) | user | one-shots | colour: main; opacity/transform: compositor | — | mostly yes (`--lk-ts` 0.2) | BF+3 or C-hold | one-shot | short spin | H |
| 54 | chrome/frames/import.css:182,487 | CSS keyframes infinite (transform; under RM an opacity pulse) | import running bar | while an import runs | infinite | compositor | **no** | swaps to a pulse (still infinite) | C-hold | V-obs | **spin** | H |
| 55 | editor/profile.css:672 | CSS keyframes infinite opacity | key-capture dot (profile/capture.tsx:53) | waiting for a key | infinite | compositor | **no** | yes (:1007) | C-hold | V-obs | **spin** | H |
| 56 | editor/look-code.css:202,214 | CSS keyframes | find panel drop | user | 0.25 s | compositor | — | yes | — | — | short | H |
| 57 | chrome/frames/credits.tsx:370,399 | WA opacity + transform | page turns | user | 170 + 240 ms | compositor | — | yes | — | — | short | H |
| 58 | chrome/frames/spotlights-viewer.tsx:263,352 | WA clip-path + opacity | grow and shrink | user | 380–480 ms | main (clip-path) | — | yes | — | — | spin | H |
| 59 | chrome/frames/spotlights-viewer.tsx:461 | page rAF every frame while playing | countdown scaleX, track, background | a Spotlights reel plays (replay text) | 60 Hz | main | — | no | BF+3 continuous | V-obs continuous | **spin** | H |
| 60 | chrome/frames/export-editor.tsx:811; editor lite.tsx:202; look-manual.tsx:977; player/desk-lens.ts:537; phone/lens.ts:359 | rAF per drag or scroll | auto-scroll, windowing, lens move | user | while dragging | main | — | n/a | — | — | follows input | H |
| 61 | chrome/frames/about.tsx:513 | `scrollTo` smooth | About page | user | about 0.5 s | — | — | yes | — | — | — | H |
| 62 | chrome/frames/scripts.tsx:344; editor/script-frame.tsx:576; account/form.tsx:321; account/sync-ui.tsx:84 | 0.5–30 s Preact ticks | running state, countdowns | those frames on top | 2 Hz to 1/30 Hz | main | — | n/a | ≈ 0 | small | fine | M |
| 63 | player/player.css:84 | transition opacity 0.2 s | player chrome hides 6 s after the last input | log player, watch page, HTML replay (**while replay text streams**) | one-shot | compositor | — | no | C-hold on replay text | one-shot | short | H |
| 64 | replay/poster.css:225,24 | CSS keyframes infinite **SVG `fill`**; 260 ms fade | HTML replay poster ring | while the poster shows (before play) | 3.6 s loop | main | **no** | yes | BF+3 | V-obs | **spin while the poster waits** | H |
| 65 | net/replay-socket.ts:445; player/engine.ts:139 | rAF yield per slice | catch-up feeding | replay, watch catch-up | while catching up | main | — | n/a | this is the text itself | — | — | M |
| 66 | phone/keyboard.ts:200; keyboard-pages.ts:420+; layout/phone-viewport.ts | key repeat interval; rAF on page switch | own keyboard | phone, user | while held | main | — | n/a | — | — | — | M |

Checked and found nothing in `src/`: SVG SMIL, `<marquee>`, CSS `scroll-behavior: smooth` (ui.css sets `auto`). `will-change` appears only on balloons, demo, spotlights viewer and the wordmark inlay.

## Ranked: most likely to hold text measurably during play

1. **The resting/sleeping vignette (#29), default Firefox.** Weather and body are on by default; resting is a normal state between fights. It keeps a 12 Hz page-path paint going even indoors or on a settled day, where the sky alone would be at 3 Hz or idle. Its amplitude while resting is tiny (±0.01 alpha).
   - Bench: Char.Vitals `position: resting` (and sleeping), indoors (no `weather` key), daytime; compare against standing. Measure default Firefox and Chromium.
   - Not a 20 Hz step case: it is a worker canvas. The natural fix is a still vignette while resting (FPS_STILL), and sleeping at ≤ 5 Hz.
2. **Map frames on HP changes and moves (#13), both browsers, fights and travel.** With tokens and tokenHp on by default, every exact HP change and every move posts a full map frame drawn on the main thread about one frame after the GMCP.
   - Bench: a fight loop where each send carries prompt lines, a Char.Vitals `hp` change and Group.Update member HP; arms with tokenHp off and with the map pane off. Also a walk with Room.Info each send.
   - Not a 20 Hz step case. Fixes to try: coarse HP steps for the arcs (the Group pane's bands), or hold the map's frame until the text burst has been shown.
3. **Fog (#31), default Firefox.** 12 Hz continuous on the page path. Bench: Char.Vitals `fog` set, indoors and outdoors by day. Fix: a lower drift rate, or the count-0 tip (proposal A).
4. **The indoor/outdoor crossfade and light changes (#28), default Firefox.** Up to a few seconds at 30 Hz on the placeholders per crossing, right after the room text.
   - Bench: alternate moves that add and remove `weather` in Char.Vitals on each send; also a `light` change. Compare against weather off.
   - Fix: a crossfade at ≤ 15 Hz so it stays on the page path, though it would still observe vsync. No quiet-page step.
5. **Group fills, residual (#2), default Firefox.** Already stepped, but 20 Hz is above Firefox's ≈ 6 Hz threshold, so the fills still observe vsync (M51 ≈ 24–26 against 12). Only Chromium gained fully. A step ≤ 6 Hz would end Firefox's hold but would show.
6. **Stun, bash and dying (#30), and lightning (#32).** Fight-driven or text-driven bursts at 30–60 Hz on the placeholders.
   - Bench: Group.Update `bashed: true` for self; a lightning flash line while `weather: rain`.
   - Natural fix: none needed in Chromium; in Firefox a lower rate would show.
7. **Statistics slide-ins (#17), Chromium.** Compositor Web Animations at exactly the kill's burst (pane off by default). Bench: M53's proposal C. A 20 Hz step is a natural fit (add it to `STEPPED`, 4 pictures).
8. **The 1 Hz writes (#3, #4, #5, #18, #23), default Firefox.** The Character stones are on by default whenever a spell runs. Bench: a spell line the timers model recognises (so a stone counts down) against no timer. Fix: none, unless measured above about 1 ms.
9. **Firefox's hidden native caret (#21).** Unverified; it would sit exactly in the seconds after each command. Bench: default Firefox, input focused, a keypress followed by a reply at random 0–10 s delays, against the pref `ui.caretBlinkTime` = 0.
10. **Balloons (#36–38).** Off by default; measured already. Owner's choice (M53 proposal B).

## What M53 missed or got wrong

- **Missed: the weather's GMCP-driven modules** (#28–32): the body vignette while resting or sleeping, stun and blood, fog, the indoor/outdoor and light crossfades, and lightning from text lines. M53 treated the weather only as "the sky" by content rate. Resting and fog put the Firefox page path at 12 Hz even indoors.
- **Missed: map frames on every move and every HP change** with tokens and tokenHp on by default (#13). M53 listed only the script-mark blink.
- **Missed some 1 Hz writers:** the group sanctuary ring, the Character stones (on by default), the Statistics run clock, the phone's clock strip (always on there), and the scripts' 1 Hz panes.
- **Missed the Enter MUME mask sweep:** it is a main-thread repaint for 4 s, not only compositor zoom and fade, so it is BF+3 in Chromium on top of the hold.
- **Missed the un-handled infinite loops under `frame_rate` 0** (#46, #54, #55, #64) and the per-frame page rAF loops (Spotlights viewer #59, `#perf` #25). All spin under `frame_rate` 0 while shown; none is stepped.
- **Missed replay and watch movers:** the player chrome's hide fade lands on streaming replay text (#63); the Spotlights loop runs while replay text plays.
- **Missed: Firefox's own native caret** behind `caret-animation: manual` (Chromium only, ADR 0193), and native carets in the editor and fields.
- **Imprecise:** "hover fades hold while running". Only the opacity and transform ones run on the compositor (Chromium C-hold). The colour and shadow ones are main-thread (BF+3), so they don't trigger the 28–50 ms hold.
- **Imprecise:** the timers' pulse row reads as a default-play mover, but the Timers pane is off by default. Spell timers show as Character stones, which do not pulse.
- **Imprecise:** the balloons' "≈ 12 CSS @keyframes" is about right per flight, but there are 2 rig loops plus 4–9 per passenger, and a hidden `poor`-mood heave.
- **Gap:** M53's Firefox `frame_rate` 0 column was mostly absent. The workers are fine there (stage 99 `bal-lock`: worker frames tick at 1000/60). Every un-stepped page CSS or Web Animation spins for as long as it runs.
