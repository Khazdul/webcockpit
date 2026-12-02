# 0133 — The presentation film's pipeline

- Status: Accepted (pipeline and test scene built; the film itself to follow)
- Date: 2026-11-08
- Related: `video/README.md`, `scripts/lib/mume-feed.ts` (the mocked
  session shared with `scripts/screenshots.ts`), ADR 0092 (new-player
  defaults, which the recordings show), ADR 0093 (sunrise and sunset by
  the clock), ADR 0020 (map tracking).

## Context

The owner wants a presentation film of WebCockpit: about three minutes,
1920×1080 at 60 fps, English text, music, cut from scripted recordings of
the real client so that every take can be redone when the client changes.
This ADR covers the pipeline and its first test scene, "An evening in
Bree" (`TestBree`, about 18 s); the real Bree session for the full film
comes later from the owner.

Two things shape it. The client draws the map (WebGL2) and the weather
(2D canvas) in workers on OffscreenCanvas, and the UI moves with CSS
transitions and keyframes. And the owner's machine is a Hyprland
(Wayland) laptop with an Intel iGPU and an RTX 3050 Ti, ffmpeg with
libx264 and NVENC, Node 26, 20 cores.

## Decision

### Real-time capture through the DevTools screencast

The recorder (`video/record/`) runs Playwright's Chromium against the
vite dev server, opens a CDP session and calls `Page.startScreencast`
(`everyNthFrame: 1`, `maxWidth`/`maxHeight` the full device-pixel size),
acks each frame at once, writes it to a temp directory and keeps its
`metadata.timestamp`. Afterwards ffmpeg's concat demuxer holds each frame
until the next one's timestamp and the `fps=60` filter resamples to
constant 60 fps. A page that does not change sends no frames; those
stretches become repeated frames, as on a screen.

Rejected:

- **Playwright's `recordVideo`**: VP8 WebM at about 1 Mbit/s, scaled to a
  fixed size, 25 fps-ish; the small TUI text smears. No control.
- **Virtual time, one frame at a time** (`page.clock`,
  `HeadlessExperimental.beginFrame`, Remotion-style frame stepping): the
  map and weather workers run on their own clocks and OffscreenCanvas,
  and CSS animations run on the compositor; none of them follow a
  virtual clock. The film has to be filmed in real time.
- **Screen grabbing a headed window** (x11grab, wf-recorder): depends on
  the desktop, and under a tiling compositor the window size is not
  ours to set (see the headed rows below).

`--force-device-scale-factor=<dpr>` is needed besides the context's
`deviceScaleFactor`: the screencast captures at the *screen's* scale, so
without it a DPR 2 page came out 1600×900 while the page itself rendered
at 3200×1800.

### The capture mode: new headless on the Intel GPU, DPR 2, JPEG 95

Measured with `npm run record -- bree --measure`: the bree scene, 1600×900
CSS px, the stats over the stretch from the sunset's start to the night's
second (the walk, the map, the sunset rays; about 12.8 s). "Min" is the
fewest frames in any 1 s window; it falls at the end of that stretch,
where the sky itself slows into the night (all fast modes show the same
40 → 30 → 24 frames there), so the mean and the per-second counts during
the walk say more. `node record/gpu-probe.ts` shows which renderer each
flag set gives WebGL2.

| Mode | Renderer | Size | Mean fps | Min fps (1 s) | Gaps > 50 ms | Longest gap |
|---|---|---|---|---|---|---|
| `headless-2` (headless shell as is) | SwiftShader (CPU) | 3200×1800 | 10.2 | 2 | 116 | 886 ms |
| `headless-1.5` | SwiftShader | 2400×1350 | 17.3 | 7 | 40 | 804 ms |
| `nvidia-2` (ANGLE Vulkan, no surface) | RTX 3050 Ti | 3200×1800 | 18.4 | 9 | 57 | 122 ms |
| `nvidia-2-png` | RTX 3050 Ti | 3200×1800 | 14.8 | 8 | 174 | 144 ms |
| `intel-2` (ANGLE GL, chosen) | Iris Xe | 3200×1800 | 45.8–50.0 | 36–39 | 1–4 | 58–64 ms |
| `intel-2-q90` | Iris Xe | 3200×1800 | 52.8 | 41 | 2 | 54 ms |
| `intel-2-png` | Iris Xe | 3200×1800 | 29.7 | 17 | 100 | 173 ms |
| `intel-1.5` | Iris Xe | 2400×1350 | 56.7 | 39 | 0 | 36 ms |
| `headed-2` (a real window) | Iris Xe | 1917×816 (!) | 57.0 | 40 | 0 | 42 ms |

During the walk `intel-2` delivers 46–50 frames a second, `intel-1.5` and
the headed window 56–61. Notes:

- The first fast numbers (55 fps at DPR 2) came from
  `--use-angle=vulkan`, which in fact left the page **without WebGL2**:
  the map pane said "WebGL2 is not available" and drew nothing. Every
  mode in the table was re-measured with the map drawing; the probe is
  there so this is checked, not assumed.
- The discrete GPU is slow here: every frame is read back across PRIME to
  the CPU for the screencast. The Intel iGPU shares memory and wins.
- PNG frames cost the browser more than JPEG encoding at this size; JPEG
  quality 95 (4:2:0, as the H.264 output is anyway) shows no visible loss
  on the TUI text at 100 % crops. Quality 90 is a little faster.
- A headed window is the fastest, but Hyprland tiles it: one take came
  out 1917×816 (the tile), another 1500×858, so its size cannot be
  promised. Kept as a mode, not the default.
- The headless shell with the Intel flags (`--use-angle=gl-egl`) is as fast
  as the new headless mode (49.3 fps); the new headless mode is kept for
  being the full browser.

**Chosen: `intel-2`** (`channel: 'chromium'`, `--use-gl=angle
--use-angle=gl --ignore-gpu-blocklist --enable-gpu-rasterization`, DPR 2,
JPEG 95). DPR 2 keeps the TUI text sharp when the camera zooms into a
pane (at the TestBree zoom one recording pixel is about one film pixel);
the price is about 48 fps instead of 60 during busy stretches, filled by
repeated frames. `intel-1.5` is the smooth alternative if the owner finds
the 48 fps visible and the zooms stay small.

### Encoding: libx264, near-lossless, short GOP

`-crf 12 -preset medium -tune animation`, yuv420p, BT.709 limited range
tagged (the JPEG frames are converted from full range), `-g 30
-keyint_min 30 -sc_threshold 0` (a keyframe every 0.5 s, so Remotion
Studio seeks quickly), `+faststart`. About 40 MB for an 18 s take; it
encodes in about 22 s on 20 cores. Offline, quality first; `h264_nvenc` is
the fallback if takes grow long.

### The timeline JSON

Beside each take, `<scene>.json`: the video's size, DPR, fps, frames and
length; the capture stats (whole take, the scene's `active` stretch, and
frames per second); the scene's **markers** `{ t, kind, label, box? }` (s
from the first frame; boxes from `locator.boundingBox()` × DPR, in video
px); and the **input** log: every key, pointer move, press, release and
wheel, logged in the page (`Date.now()`, the same wall clock as the
frames' timestamps), in video px. A later scene clicks through the
Settings popup, so pointer logging is required, not optional: scene
scripts move the pointer with `glide`/`glideClick` (`record/lib/mouse.ts`:
an eased arc, one step per display frame), never a jump. The headless
recording has no pointer of its own; `src/components/Cursor.tsx` draws one
from the log, inside the camera so it zooms with the picture.

A marker can also be set ahead of time (`markAt`), e.g. the night's
second of the sunset, which the scene knows when it starts the turn.

### The mocked feed: determinism, no real server

Takes log in through a mocked MUME WebSocket (`page.routeWebSocket`), as
the README screenshots do; the feed comes from the repository's fixtures
(invented names) through `scripts/lib/mume-feed.ts`, now shared by both.
MUME's date is pinned (`wc.clock`), the weather by the dev hook
`__weather`. Commands are typed visibly (`keyboard.type` with a delay) at
a pace a viewer can follow (about one move a second). A sunset that takes
a minute of game clock is played whole, five times faster
(`setSpeed(5)` with `emit('sun.set', { from: -60 })`, as the weather demo
does). A take is therefore the same every time, up to frame timing.

### Remotion for the cut

`video/` is its own npm package (Remotion 4.0.541, React 19.3.1, pinned)
with its own tsconfig; the root tsconfig, vitest and Playwright do not
see it. Compositions read their length, times and boxes from the
timeline, so a new take needs no retiming. Remotion renders with its own
headless Chrome (`npx remotion browser ensure`), PNG frames, H.264 CRF 14,
preset slow. Titles use the start page's fonts (Cinzel, Cormorant
Garamond; SIL OFL 1.1, copied with their licences to
`video/public/fonts/`). Remotion's licence is free for individuals and
companies of up to three people.

### Credentials and private material

No scene logs in to the real game yet. If one must, the credentials come
only from `MUME_USER` / `MUME_PASSWORD` in the environment or from
`video/.env.local` (gitignored), never from a committed file. The owner's
raw logs and backups stay in `video/private/` (gitignored); a feed made
from one is committed only after other players' names are replaced with
invented ones. Recordings, music (`video/public/music/`, with its licence
note) and renders (`video/out/`) are gitignored.

## Consequences

- `npm run record -- bree` takes about 47 s (setup about 10 s off camera,
  18 s on camera, 22 s encoding); `npm run render -- TestBree` about 60 s
  for 18 s of film (1062 frames at 1920×1080).
- The capture rate depends on the machine: on another one, run
  `--measure` and `gpu-probe.ts` first. The Intel flags assume a Mesa
  GL driver.
- Busy stretches run at about 48 fps (repeated frames in a 60 fps file).
  Quiet stretches send fewer frames because nothing changes.
- `scripts/screenshots.ts` behaves as before; its feed, login and weather
  helpers moved to `scripts/lib/mume-feed.ts` (with `connect`/`play` for
  paced playback) and its dev server start to `scripts/lib/dev-server.ts`.

## Open questions for the owner

- Caption wording and type: "MUME, in a browser tab." / "WebCockpit ·
  nothing to install, just a link"; "The map follows every step." /
  "Rooms and exits drawn as you walk Bree."; "Dusk falls over Bree." /
  "Weather and daylight follow the game." (the sunset runs five times
  faster than in the game).
- The zoom into the map: how deep and how long (now about 1.55×, held
  about 2.5 s).
- DPR 2 at about 48 fps, or DPR 1.5 at about 58 fps with softer zooms.

## Addendum (2026-11-08): the film's groundwork and part 1

Owner decisions since: no zooms in practice (the camera stays available),
so takes were captured at DPR 1.5 (`intel-1.5`), and since the banding
work below at **DPR 1.2 with PNG frames** (`intel-1.2-png`), unless a
scene asks for another mode (`Scene.mode`; the bree test scene zooms and
uses `intel-2`); few captions, plain and descriptive; real player names
stay. The film follows `video/manuscript.md` (the director's script, beat
grid at 81 bpm).

**Run log → feed** (`video/record/lib/run-feed.ts`). `loadBackup` reads a
runs backup (format: `src/runs/library.ts`); `excerptFeed` turns an
excerpt (run id, seconds from the run's start, `speed`, `drop` ranges,
`dropLines`/`dropCmds` patterns, `maxGap`) into timed Steps: the server's
lines at their compressed times, commands typed so that their Enter lands
when the player sent them. Dropped ranges lose their text and commands but
keep their GMCP (sent at the cut), so the panes never disagree with the
text. `prime` is every GMCP record before the excerpt (no text, no
`Comm.Channel.Text`): Char, Group, Room, the map's position and the timers
are right at the first visible line. `play()` (scripts/lib/mume-feed.ts)
takes an optional `at` per step for this. The excerpt specs are committed
(`video/feeds/film.ts`); the log stays in the gitignored `video/private/`.
`node record/feed-info.ts` shows what each excerpt comes to without its
content.

**MUME's login screen.** On a real connection the client shows, after
Enter MUME's transition (the scenery fades, the sky zooms and fades out
over the cockpit, about 4.5 s): `[SYSTEM] Connecting to MUME...`,
`[SYSTEM] Connected.`, `[SYSTEM] Profile <name> loaded.`, then MUME's
welcome text ending in `By what name do you wish to be known?`. It was
captured once (`node record/capture-login.ts`): the real client against
the real server through a Playwright WebSocket proxy that lets only telnet
negotiation and GMCP through (Core.Hello, Core.Supports.Set, pings) and
types nothing, so no name or password is ever sent. The server's frames
and their timing go to `video/private/mume-login.json` (MUME's text, not
committed). The mock (`record/lib/mume-login.ts`) replays them, then plays
MUME's side of a login: after the name `IAC WILL ECHO` and `Password: `
(staged, not captured: capturing it would mean sending a name), after the
password `IAC WONT ECHO`. The client masks the input line while the
server echoes. The scene types `Gittan` and a made-up password into a
socket that goes nowhere.

**Prepared state** (`record/lib/film-state.ts`): a fresh profile with the
new-player defaults; the bundled `khazdul` present and `default` selected;
weather off; **no panes at all** (owner: Comm is not used in the film; the
Settings scene switches on Map, Timers and Group); the five runs of the
film backup restored through `__wc.runs().restore()`; the page's `Date`
shifted to 2026-11-08 19:40 by an init script (`newPage({ now })`: rAF,
timers and `performance` untouched, unlike Playwright's `page.clock`;
workers keep the real date, so a scene that pins the weather by the clock
should not shift far); MUME's clock at 00:05 on 16 Wedmath (the middle of
the night) and the start page's sky `?skyWeather=fair` (a few clouds, the
stars showing through); the page's `Math.random` seeded (`newPage({ seed
})`, mulberry32), so the start page's quote and anything else random come
out the same on every take (seed 1: "Not all those who wander are lost.",
short enough to leave room for the lower third). The input log uses the
page's `performance` clock, which the date shift leaves alone.

**The shooting star on demand** (a dev-server hook in the client): the
start page's sky only starts shooting stars by itself (the first about
12 s after the page is dark enough, and never with clouds over 0.25, which
`fair` is). The owner wants one about 5–6 s into the film, so the sky
engine's handle has `shoot(at?)` (a star now, whatever the sky; its start,
direction and angle optional), defined only when `import.meta.env.DEV`
(absent from a production build, checked in `dist/`), and the start
surface publishes the handle as `globalThis.__wcSky` on the dev server
(in production still only with `?skyStats`, as before). `Bodies.shoot`
is the same code `update` now calls for its own stars. The film calls it
at 0:05.0 (`film-state.ts` `shootingStar`), top right, heading right.

**The pointer** (`record/lib/mouse.ts` `Pointer`; owner: the first take's
pointer looked scripted): straight to each target, no stops on the way; a
Fitts-like time (180 + 165 × log2(d / w + 1) ms, ±10 %); minimum-jerk
progress on warped time (t^0.72), so a fast start and a long deceleration;
a quadratic path bowed sideways by 3–11 % of the distance at a random point;
on moves over 180 px, three times in ten, 4–10 px past the target and back;
a landing point off the centre inside the target; a 150–350 ms pause before
the press and a 60–115 ms press; a drift of a pixel or so every 0.35–0.9 s
while it rests; steps 13–19 ms apart. All from a seeded generator, so a
retake moves the same; `clickAt(el, t)` plans the move so the press lands
at `t`. Typing is uneven the same way (85–205 ms between keys, seeded). The
cursor overlay hides a pointer that has rested 4.5 s and fades it back in
when it moves.

**Captions** (`src/components/Caption.tsx`): `LowerThird`, one or two short
plain lines in Cormorant Garamond low on the left on a solid scrim (92 %
black; the blurred band of the test scene let text show through), and
`TitleCard` (Cinzel over Cormorant italic, centred on a point) for the end
card. Both fade in with a 12 px rise and fade out in 0.45 s, inside a 5 %
safe margin.

**Beats** (`src/beats.ts`): `beatS(n)` = 0.4248 + n × 60/81 s, `beat(n)`
the frame, `isDownbeat(n)` for n ≡ 3 (mod 4). Scene scripts time their
presses by it too, so a take is already in step with the music and the
composition only lines it up (no retiming, no cuts inside an action).

**Part 1** (music 0:00 to beat 59, 0:44.13; owner: into Profile at
12–13 s, then Gittan arriving in the game): one take,
`record/scenes/part1.ts` → `src/compositions/Part1.tsx`. The shooting star
at 0:05.0; the lower third "Live demo of WebCockpit <version>" / "Try it at
mumecockpit.com" from beat 3 to beat 15 (the version read from the
repository's package.json when the film is bundled); Profile pressed on
beat 17 (0:13.02); the pointer on khazdul's row on beat 20 and its Select
on beat 23 (0:17.46); Back on beat 27 (0:20.43); Enter MUME on beat 31
(0:23.39), after which the pointer stays where it clicked and the overlay
fades it out there (2.5 s at rest; the start page is gone by then, so no
hover state lingers); MUME's screen up by about 0:28 (the client's
transition takes about 4.5 s); the name's Enter on beat 43 (0:32.28), the
password's on beat 47 (0:35.24); Gittan arrives at 0:35.9 (below); the
part ends on beat 59 (a bar, 0:44.13) with no fade, the game running:
part 2 continues from this state (the run's `gro pony` at 8.6 s lands at
about 0:44.5). "Profiles hold your basic settings." from 0.9 s after
Profile until just before Back. Every press landed within 30 ms of its
beat. A take is about 48 s (78 s with setup and encoding).

**Arriving in the game** (`feeds/arrival.ts`). MUME's text after a
password was never captured (that needs real credentials), and no log
here has a fresh login: the Bree run starts at Char.Name, and the owner's
Cockpit run logs (`/home/ole/MUME/data/runs`, read only) start after their
logins; the one login in them is a reconnect ("Reconnecting.", the room,
MUME's Discord notice, the prompt). So the arrival is staged from the run:
all its GMCP before its start (Char.Name puts the client in playing, and
the client prints `[SYSTEM] Gittan logged in.` by itself), then the room
as that GMCP has it (Lodging Foyer; Barliman, the pony, an elite guard
from Room.Chars.Set; no description, Gittan plays in brief mode, as her
own `l` shows), MUME's Discord notice as it follows the room in that log,
and the run's first prompt. Then the run plays on in real time from
0.5 s (its two `Ok.` for the owner's start-up script left out): the guard
leaves south, `l`, `lead pony`. No panes.

**Dark gradients** (owner: blocky banding around the Profiles box's frame
and glow, crawling where the sky changes colour). Measured with
`record/banding.ts` (the start page at night, sky frozen, Profile open;
the same crop of the box's corner and glow from each stage, boosted with
curves 0/0 0.25/1 1/1) and `record/master-test.ts` (the final encodings,
and each re-encoded as YouTube would: 8-bit VP9 at 6 Mbit/s for 1080p,
18 Mbit/s for 4K):

- The browser's own picture (`page.screenshot`, and a PNG screencast
  frame) is smooth; the sky carries a fine grain of its own.
- **JPEG screencast frames are where it starts**: q95 has 8×8 blocks and
  stepped purple arcs round the glow; q100 still has the arcs (Chrome's
  JPEG is 4:2:0 at any quality). Only PNG frames are clean.
- x264 CRF 12 `-tune animation` 4:2:0 then blocked them further, and the
  8-bit CRF 14 render added its own steps.
- Lossless intermediates from the PNG frame: libx264rgb QP 0 is
  bit-exact through Remotion's OffthreadVideo (PSNR ∞ against the frame,
  checked with `src/DecodeTest.tsx`); x264 4:4:4 QP 0 52.5 dB and ProRes
  4444 51.1 dB (their YUV rounding), both clean too.
- Finals from the ProRes master: H.264 8-bit CRF 14 keeps a faint
  contour round the glow; 10-bit (H.264 High 10, HEVC Main10) is clean.
  Added grain (`noise` ±3 levels) made the 10-bit file 70–90 Mbit/s and
  turned to blotches in the 6 Mbit/s VP9 re-encode, so none is added: the
  sky's own grain dithers. The 4K upload's VP9 re-encode at 18 Mbit/s
  keeps the glow smooth.

Capture rates with PNG (part 1's start page, frames a second while the sky
moves): DPR 1.5 about 34 (`intel-1.5-png`, mean 27.7 over the take), DPR
1.2 about 46 (`intel-1.2-png`, mean 36.5; NVIDIA 24.5), JPEG q100 at DPR
1.5 about 59. The cost is Chrome's PNG encoder (acking without writing
the frames gave 45 fps at DPR 1.2), so it is a ceiling, not ours to tune.

Chosen: **capture PNG at DPR 1.2** (1600×900 CSS is 1920×1080, the film's
own size, so no scaling after; Chrome gives 1920×1079 frames, padded with a
black row); the recording **libx264rgb QP 0**, RGB, GOP 30 (about 4 MB a
second of film); Remotion renders a **ProRes 4444 master**
(yuv444p10le requested; 2.3 GB for part 1, 90 s); `record/master.ts` then
makes **`<name>.mp4`, HEVC Main10 CRF 14** (aq-mode 3, no SAO; 6 MB, 66 s),
**`<name>-4k.mp4`, HEVC Main10 3840×2160** (Lanczos, CRF 16; 12 MB, 215 s)
for the YouTube upload, and **`<name>-h264.mp4`, H.264 8-bit CRF 12**
(22 s) for players without HEVC 10-bit (browsers). `npm run render`
does both steps (about 6.5 min for part 1; `--no-4k` skips the 4K
variant). A scene with fast motion that needs 60 fps can ask for
`intel-1.2-q100` and accept JPEG's chroma steps; part 1 stays PNG: its
start page moves slowly, and 46 frames a second of it play smoothly.

**Found on the way** (client, not fixed here): when Enter MUME is pressed
before `shell.boot()` has returned (fast automation; the start page's
reveal still running), `src/main.ts` prints `[SYSTEM] Offline replay
mode.` on a real connection. A person is unlikely to be that fast; the
film waits.

## Addendum (2026-11-08): the whole film, first cut

Built from `video/manuscript.md` draft 3 while the owner was away, for him
to watch and polish. Composition `Film` (`src/compositions/Film.tsx`),
two takes:

- **Take A** (`record/scenes/take-a.ts`), music 0:00 to beat 125
  (1:33.02): part 1 (`opening` in `scenes/part1.ts`), part 2 and the
  first half of part 3 in one continuous take. After the arrival the run
  is cut into segments that keep its order (pony and fountain; `where`;
  the mercenary; the West Gate; the casts; the second wolf), each started
  at its music time at its own speed (1 to 2.4), with the GMCP of what is
  cut between them sent at the next one's start (`Excerpt.primeFrom`), so
  the map, Group and Timers stay right. A game track, a pointer track and
  a weather track run side by side; no command is typed while a popup
  holds the keys.
- **Take B** (`record/scenes/take-b.ts`), beat 125 to the end: off camera
  the run is played fast to just before the inn (so the panes carry its
  state), Map, Group and Timers on, weather on (following the game: night
  by then, indoors), khazdul selected; on camera the inn and the barman,
  his monologue at 3.1× behind the Profile and Scripts windows, Exit,
  History's log player, Spotlights' viewer, Credits, and the start page,
  which holds under the montage and the end card.

**Staged** (everything else is the owner's run, time-compressed):

- The weather, after the switch is flipped on camera at the fountain:
  `__weather.jump` to a clear night (the run says late afternoon; the
  manuscript asks for the night sky), clouds and light rain at 1:15.6,
  heavy rain at 1:17.9, and `emit('strike', { storm: true })` called
  210 ms before beat 107: the return stroke's flash was measured on the
  take's frames (mean brightness of the game area) to land on 1:19.67.
  The bolt itself comes down between the text and the Map pane (it
  avoids the map), so the strike reads mostly as the sky's flash.
- When the Map pane comes on, the fountain's Room.Info is sent again (it
  counts as a look) once the map has read its map file (it reads it the
  first time its pane appears; a Room.Info before that is not placed):
  the map was hidden when Gittan got there and would otherwise show its
  default place until her next move. Its default view still shows for
  about 0.3 s while it reads ("Drawing map…").
- Take B's windows (Profile, Scripts) are placed a little shorter than
  their default (settings `windows`, in cells) so the lower thirds sit
  below them; Find in the Editor goes to the new alias (khazdul is 500
  lines long).

**The pointer** gained `clickAt(…, { quick: true })` for clicks a beat
apart (the Settings tabs, a Panes row after its popup): no wait for the
target to settle, a 30 % shorter move, a 40–90 ms pause.

Rendering the whole film's ProRes master (about 11.6 GB) filled /tmp (a
tmpfs here), where Remotion stages it, and its ffmpeg quit mid-render;
`record/render.ts` now points TMPDIR at `video/out/tmp`. The film renders
in about 14 minutes (master 7.5, HEVC 5, H.264 1.5); the 4K variant would
add about 15.

**Capture**: both takes PNG at DPR 1.2. Frames a second are what the page
sends: about 46 on the start page, 12 while the clear night sky is the
only thing moving (its stars repaint at about 12 Hz: content, not
capture), 50–55 in the storm and the fight, 24–45 in take B's windows and
pages. No take needed JPEG.

The montage (beats 221–239) is nine cuts of two beats from the takes:
the shooting star, the sky fading in, Paper, the map, the strike, the
wolf fight, the profile editor, the log player, the spotlight. The end
card (beat 239) is the lower-third box centred low over take B's start
page; from beat 251 the picture and the music fade, black at 3:10.

**Polish (2026-11-08).** Take B's start page kept the game's clock: the
run's GMCP synced `wc.clock` to its own time, so History, Spotlights and
Credits stood under a sunset and the end card under dusk on another date.
Take B now lets only the film's pin write `wc.clock` (an init script drops
writes whose precision is not `unset`), so every start-page moment is the
opening's night (16th of Wedmath, T.A. 3039, fair). The start page's quote
is hidden on the recorded page under the montage (an injected style at
beat 233), so the end card stands on the sky alone. The Timers caption now
starts once Shield, Armour and Shroud are in the pane (0.4 s into the wolf
segment, 4 s long) and the Group caption follows a second later until just
before the cut. The film is rendered to temporary names and moved over
`webcockpit-demo.mp4` and `-h264.mp4` when done, so a playable film is
always there.

**Owner round 1 (2026-11-08).** Two hitches were diagnosed with
`record/intervals.ts`. A take now keeps every frame's time, and the page
logs its own long frames (over 40 ms between animation frames), so a gap
can be told apart as the capture's or the client's.

- *The hitch after the Profile click* was the client: the Profile page's
  first open costs one long frame of about 80 ms (lazy code and layout).
  It is opened and closed once off camera, before music 0:00. After that
  the page has no long frame there, and the worst capture gap is 56 ms.
- *The sky's jump at Enter MUME* was staging. The captured welcome screen
  carries MUME's MSSP game date, and the client synced `wc.clock` from it
  (reason `mssp`). The start page's sky, still on screen during the
  transition, then jumped from the film's pinned midnight to the real
  game time. Film pages now let only the film's own writes reach
  `wc.clock` (`prepareFilm`). This also replaces take B's narrower guard.
  A real user's saved clock is already close to MUME's time, so for them
  the same sync moves the sky by at most minutes.

The rest of round 1 is in the takes and the Film composition:

- The pony is never labelled. `noPonyLabel` rewrites the run's text and
  GMCP everywhere, including the backup restored for History's player.
- The Group pane comes on with its gear: NPC visibility All, the Fight
  card on.
- Settings tabs hold two beats each. The font list stays open about 2 s,
  and the backgrounds go Paper, Teal, Sepia, then Black.
- About 2.8 s pass between the refused silver and the gold.
- Map on moved after the strike, as round 1 allowed, because the part
  before the strike would not fit otherwise.
- A walk into the hills, entering the wolves' room by name, comes before
  the fight.
- The Group pane's settings are held about 6 s after the Group caption.
- Timers and Group are one row taller (layout `desired` +22).
- Menu-bar icons are reached slowly (`Pointer.hoverAt(…, { slow })`), and
  each tooltip is held at least a second before the click
  (`Pointer.pressAt`).
- History and Spotlights get longer dwells. Credits is held, then Back
  (no Next).
- The montage is gone. The end card comes up over the start page on
  beat 229, and the quote fades on the page as it does.
- The cut to take B moved to beat 140 (1:44.13). Exit is on beat 179.

**Owner round 2 (2026-11-08).**

- *Floating Group and Timers.* `prepareFilm` floats both panes, small
  (25 × 12 cells), side by side at the bottom right (`FILM_FLOATS`). The
  right dock keeps one lane 50 cells wide, holding Comm, which stays off.
  When no lane is shown, a dock's spanning panes take the stored lane sizes,
  so the docked Map is as wide as before, and the two floats sit over its
  lower right.
- *Pane gears, calmly.* The gear's tooltip is the browser's own `title`,
  which a headless capture does not draw. The take marks it (`tip`, with the
  gear's box) and the Film draws it in the same place. `Pointer.pressAt`
  holds it about 1 s before the press. In a gear's settings the pointer goes
  onto each setting and waits about 2 s before pressing (the Timers modes
  about 1.2 s): NPC visibility All and Fight card for Group; Herblores off,
  Grid, Circles, Grid columns 2 and Bars for Timers.
- *The new order.* Group comes before the strike; Timers and its settings
  come after it, once the spells are in. Map comes after that, then the
  walk and the wolf. There are no Group settings after the wolf.
- *Dips.* Where the run jumps (into the mercenary, into the wolf) the take
  marks a `dip` at the segment's start. Its bytes arrive at that instant,
  and the Film darkens the whole frame around it: 0.35 s down to 94 %
  black, 0.35 s back up. The cut to the inn gets the same dip.
- *The log player.* `playerHost.setViewer` sets the small font and the
  recorded layout with its right lanes 20 % narrower and equal. These are
  viewer overrides, so only the player changes, not the live game.
- *The ending* (round 2, item 12). Spotlights plays Play all until the
  first spotlight's moment, plus 1 s. Then come Back to the wall and Back
  to the start page, each with a visible move and a short hover, then
  Credits and Back. The end card comes up then. `ending()` in `Film.tsx`
  places the fade: on the last hit (3:06.35, black at 3:10.2, the music
  ringing out) when the card can hold 3–8 s before it; otherwise after at
  least 4 s, over 3 s from the next downbeat, with the music fading along
  with the picture. The Film's length follows from it. To fit, the cut to
  the inn moved to beat 155 and Exit to beat 199. The walk and the wolf
  run at 3×, and the History player plays about 5 s.

**Owner round 3 (2026-11-08).**

- *The mercenary.* His arrival is staged: "A citizen mercenary has arrived
  from the west.", sent about 1.5 s before the first give. The run's merc
  stretch is split into segments (silver; gold; grouping), so the pause is
  real idle time: in the take, the first key of `give 1 gold mercenary`
  comes 2.6 s after the returned silver is shown (keystroke log). The
  grouping now follows the strike.
- *Dips.* There is now one, into the wolf fight. The mercenary and the
  inn are plain cuts in the text. The cut to take B is a cut.
- *Herblores* is off in the film state, so the Timers pane never shows
  its header. The Timers tour is Grid, Circles, 2 columns, then back to
  Bars and Flow, so the pane ends as it began.
- *Floats.* Timers sits at 22 × 12 cells from (112, 31), Group at
  22 × 12 from (136, 30): over the docked map (cells 111–160), ending well
  above its bottom, not lined up.
- *The wolf* plays at 1.15× (the flee and return still cut). The barman's
  monologue plays at 1×, behind Profile and Scripts.
- *Scripts.* Almanac about 2 s; Mercenaries held about 3 s, then switched
  on, then its cost set. The script's cost is a choice of 10 or 20 silver
  (`@setting cost choice 10 10|20`), not a typed value, so 20 is pressed.
  The pointer rests about 1.5 s before each.
- *Spotlights.* Rasta's PvP kill of a Half-Elf (card 2) opens in the
  viewer and plays whole at its own speed. The viewer plays on through the
  reel by itself, and the take waits for its count to read "3 / 5" (the
  next spotlight), then about 3 s more.
- *The music after its break.* An onset analysis of the music at 10 ms
  (energy rise, folded at the beat period) gives 81 bpm there too. The
  restart at 3:12.28 falls exactly on beat 259 of the same grid, a
  downbeat. On the drums (1:30–3:00) the method finds the grid within
  10 ms. After the restart, beats and off-beats score almost the same (the
  phase is ambiguous by half a beat), so the grid is taken to continue from
  the restart's downbeat. `ending()` fades the picture and the music
  together over 3.5 s from the first downbeat at least 4 s into the end
  card, and from the restart's downbeat when that would fall in the break.
  The old ending on the 3:06.35 hit stays when the card fits before it.
- Take frames now go to `video/out/frames/` on disk. Take B's PNG frames
  ran to about 10 GB and filled the `/tmp` tmpfs.

**Owner round 4 (2026-11-08).** No dips at all. The wolf, too, is a plain
cut; the takes keep their `dip` markers. The end card comes up 2.6 s after
Credits' Back (`CARD_DELAY_S`) and holds about 3 s. The fade is still
placed from the Back, so it stays on beat 295 (3:38.94), black at 3:42.45.
The start page's quote still fades on the recorded page 0.4 s after the
Back (take B); delaying that too would need a new take.
Also in round 4: Group and Timers float stacked to the left of the map's
lane. Each is 22 × 12 cells, at x 88, a cell's gap from the lane at
111. Group is at row 22, then one empty row, then Timers at row 35, just
above the menu bar. They stay there for the whole game, with or without
the map. Both takes were re-recorded for it. The History player keeps
its own layout.

**The YouTube upload (2026-11-08).** The first upload was the HEVC Main10
4K file (CRF 16, about 3 Mbit/s). On YouTube it showed about a second of
broken picture in the background changes, where the whole frame goes from
Black to Paper. The local file decodes clean, with even frame times. The
upload is now **H.264 High 8-bit 4K60** (CRF 14, about 18 Mbit/s), with a
closed GOP of 30 and AAC 384k, as YouTube recommends. That file played
clean on YouTube (owner). `record/master.ts` makes it as
`<base>-youtube.mp4` in place of `-4k.mp4`. The thumbnail is the start
page at 3840×2160 (`record/thumbnail.ts`).

## Addendum (2026-11-17): film 2's device prototype

Stage 70's high point (manuscript-2 act 6): one live session on a
desktop, a tablet and a phone. Prototype composition `DevicesProto`
(`src/compositions/DevicesProto.tsx`), takes from
`record/scenes/devices.ts`.

- **Three takes, recorded one after the other**, not three contexts at
  once: the game is driven only by the feed (the mock ignores what the
  client sends), so the same feed on the same clock gives the same game
  moment in every take. Each take gets the run's server side fast from
  its start to 119.0 s off camera (no commands typed), then the wolf
  fight and the walk east (run 119.0-148.2 s, take A's cut of the flee,
  speed 1, gaps capped at 1.5 s; 19.2 s) on a fixed clock. Its `sync`
  marker is the excerpt's 0; the composition plays every take from its
  `sync`, so all three screens agree at any film time. Sequential capture
  keeps each take's full capture rate and needs no change to the
  recorder's single-page model.
- **Devices** (`PageOptions.viewport`, `mobile`): desktop 1600×900 CSS at
  DPR 1.2 (1920×1080); tablet 820×1180 CSS (an iPad in portrait), mobile
  and touch, DPR 1 (new mode `intel-1-png`; it is never shown larger than
  about 940 px high); phone 390×844 CSS, mobile and touch, DPR 1.2
  (468×1012). Both touch devices get the phone's game layout by default
  (ADR 0140): fight card, map lens, compass, hot keys.
- **Input on the touch devices**: words on our keyboard (ADR 0138), each
  key a held touch (`Input.dispatchTouchEvent`, 55-90 ms) on its own
  planned time so the Enter lands when the player sent the command;
  directions on the compass; the keyboard folded after a command
  (Playwright's `tap`: a held CDP touch on Hide keyboard, which acts on
  its click, gives no click). The composition draws a fading ring at each
  `down` of the input log.
- **Capture rates** (PNG, whole take, about 23 s): desktop 23.9 fps mean,
  tablet 24.2, phone 23.2. Quiet stretches send few frames; from the
  sunset in the fight on, the weather's sky (30 fps by its own cap) sets
  the rate at a steady 30 frames a second on all three.
- **Picture**: one world with the three devices side by side (bottoms on
  one line), drawn in CSS with generic bezels (no brand look); a camera
  (point and log zoom, eased) moves over it, and each device is laid out
  at its framed size (no CSS scale, so the videos are drawn at their final
  pixel size). The devices out of focus are dimmed.
- The prototype renders straight to H.264 (`--config` with an h264
  config, as `remotion.config.ts` fixes ProRes); the film proper will go
  through `npm run render`.

### Round 1 of the device prototype (owner, 2026-11-17)

The first cut looked as if one played on all three devices at once. Now
one device is live at a time (`src/devices.ts` holds the schedule shared
by the takes and the composition; 55 s):

- **Live, then asleep.** A device that is left holds its last picture
  0.35 s (Remotion's `Freeze` at the hand-off), then its screen goes dark
  over 0.8 s to 93 % black (a faint ghost of where it was left); one not
  yet picked up is black. The next device wakes over 0.3 s on the same
  game moment. The hand-offs (5.6 s desktop → tablet, 14.2 s tablet →
  phone) happen in the wide view, the live device marked by a faint brass
  glow; going in to the phone, the sleeping desktop and tablet fade into
  the dark so only the phone is seen. The tablet is never zoomed. Caption:
  "The same session, picked up on a tablet, then on a phone."
- **The tablet in landscape** (1180×820 CSS): the phone's layout with our
  keyboard, as ADR 0140 gives it.
- **The game in two segments**: the fight to the fur, then (from 18 s, a
  rest for the zoom) the walk into Bree to the Prancing Pony's sign.
- **Simulated Comm** (`feeds/comm.ts`, `commStep`): a line as MUME sends
  it in the owner's runs (an empty line, the coloured text, an empty
  line, `Comm.Channel.Text` with `talker-type` `player` and the text in
  its colour, the prompt), so the client files a tell as a private chat
  with an unread count. Invented names: Eilwen and Hamlin (three tells).
- **The phone's steps** (taps through Playwright where the element acts
  on its click, held CDP touches for the keyboard and the compass, timed
  drags): Messages open, Hamlin's chat, Eilwen's, closed; the pane strip,
  swiped Timers → Group → Timers, closed; the viewport turned to 844×390
  mid-take; the lens dragged, then held 650 ms (the resize arms at
  400 ms) and pulled outwards. Drags are timed by the clock, not by
  steps: a CDP touch event takes tens of ms to send, so a stepped 280 ms
  swipe took 0.9 s (over the strip's 800 ms) and a stepped lens drag
  lingered under 8 px long enough to arm the resize.
- **A take that changes size** (`Scene.canvas`): the phone's recording is
  a 1014×1014 canvas with the page at its top left (`encode` pads each
  frame to it); the composition crops the portrait or landscape part. In
  the film the phone's frame turns 90° carrying its last upright picture,
  the camera goes in once it has mostly turned, and the landscape take
  fades in over it.
- Capture: phone 20.8 fps mean over 58 s (30 a second while the sky
  moves, about 12 after Messages opens: what changes is small), tablet
  21.2, desktop 14.6 (only 9.5 s, mostly quiet).

## Addendum (2026-11-17): film 2, acts 0-4

`Film2` (`src/compositions/Film2.tsx`) holds acts 0-4 of
`video/manuscript-2.md` draft 2 so far (2:57); render with the h264
config as the prototype.

- **One desktop take for acts 0-3 and the desktop part of act 4**
  (`record/scenes/film2-a.ts`, about 2:11 of real time), timed by picture
  from its `film0` marker (no beat lock). Its last segment, the first
  wolf, runs to run second 119.0; there the take sets `sync` and plays the
  device act's own steps on the device act's clock (`deviceSteps`,
  `src/devices.ts`). The composition plays the take to `sync`, then
  `DevicesAct` (the prototype's act, made reusable) with this take as its
  desktop: the act's first frame is the take's own (the monitor's screen
  exactly fills the frame, square-cornered and without the glass sheen
  until the camera pulls back), so act 3 runs into act 4 without a cut
  (adjacent frames at the join: 74 dB PSNR).
- **What the touch devices must share with it**: the game (the same
  steps from 119.0 s), the Comm history (the takes send act 1's staged
  lines in their off-camera pre-play) and the sky: film2-a's storm clears
  to `CLEAR_NIGHT` (`record/lib/film-state.ts`) before the wolves, and the
  device takes pin the same.
- **Take A's pane steps** (Panes, a gear with its tooltip, a setting after
  a rest) moved to `record/lib/film-ui.ts`, shared by take A and film2-a.
- **Comm floats** (top right, 55×21 cells) in act 1 and is switched off
  before the gate; the right dock's lane keeps no pane, so the map docks
  as wide as in film 1. Statistics floats above Group, left of the map
  (32×15 cells).
- One take showed no Timers pane although its switch was on (the next
  take, unchanged, did); the scene now warns if it happens.

## Addendum (2026-11-18): film 2, acts 5-8

`Film2` now holds the whole of `video/manuscript-2.md` draft 2. After
act 4 (the phone in landscape at the Prancing Pony's sign) a plain cut
goes to a second desktop take:

- **Take B** (`record/scenes/film2-b.ts`), one continuous take timed by
  picture from its `film0` marker. Off camera the run is played fast to
  the sign (run 152.1 s), with the panes as act 3 leaves them (Map
  docked; Statistics, Group, Timers floating; NPCs All, Fight card; the
  clear night; khazdul), so the cut finds the same character in the same
  place. On camera: the inn at 2.2×, the barman's monologue at 1× behind
  Profile and Scripts, Timers dragged to the left dock and back out to
  float (`Pointer.hoverPoint` and `Pointer.dragTo`; a docked pane floats
  at the standard 36 × 14 cells, so it is dropped with its top at row 34,
  clear of the menu bar), Exit, History's three
  tabs, Create account, the share, Community, the watch page and the
  start page at sunrise.
- **The phone shot** (`record/scenes/film2-phone.ts`, 390 × 844, DPR
  1.2): the same account logged in on the phone, History with the Bree
  session. The composition cuts to it at take B's `phone-out` and back at
  `phone-in` (`film2Plan`), drawn in the device act's phone frame
  (`Slab`, `Screen` from `DevicesProto.tsx`), right of the middle so the
  account's caption stays clear of it. Its schedule is `PHONE_SHOT` in
  `src/devices.ts`.
- **The account** is made on camera on the cloud fakes (name `demo`, a
  made-up password, typed masked; Turnstile is the e2e stub, which shows
  "Success!"). Making it moves the device's runs into the account and
  reloads the page. The phone take, a browser of its own, logs in to the
  same account on its own fake server and gets the film's runs restored
  into the account's space: the same runs, put in place rather than
  synced.
- **History holds the film's runs only.** The take's own live session is
  removed after Exit (`remove` on every unsaved session), so the desktop's
  and the phone's History agree.
- **Sharing** uses the export editor's Hall of Fame format (the listed
  form of Link): the dialog with the rules, Publish, the link, and its
  Open Community, which leads straight to the Community page, where the
  film's run is listed under New beside the real one. The link field
  shows the dev server's address, so the take rewrites the field's text to
  `https://mumecockpit.com/r/<id>` (the page only; nothing else changes).
- **Community content** is the capture re-taken before the take
  (1 listed run, no stars, no comments, 2 Random Runes notes, no Hall of
  Fame). With nothing to show on the watch page's side, the real log's
  watch page plays a few seconds of the run, 40 s in.
- **Dawn by the app's own reload.** While the watch page is up, MUME's
  clock is moved to 05:05 (game minutes; the film's pin). Back on the
  watch page loads `/?community&cloudtest`, and the start page comes up
  under a sunrise; Back from Community shows the menu, the quote fades,
  the end card comes up 1.6 s later and holds 4.2 s, then picture and
  music fade together over 3 s.
- **Input across page loads.** The take reloads three times (the account,
  the watch page, its Back), and the watch page's replay is a sandboxed
  iframe. The recorder's input log now lives in `sessionStorage` across a
  tab's loads, and a frame posts its events to the page, which places them
  by the frame's box, so the drawn pointer follows over the replay too.
- The game clock is in game minutes (1 real s = 1 game minute): the
  start page at act 6 is 00:40 on the opening's night.
- **Page loads cut short.** The watch page's load (a black page with
  "Loading player", then an empty box) and its Back's are jumped over
  in the composition (`film2Plan`'s pieces): plain cuts where the page
  changes anyway, about 2.5 s in all.

## Addendum (2026-11-18): film 2, owner round 1 on the full draft

The owner's eleven items (`docs/stages/70-presentation-film-2.md`, "Full
draft, round 1") and the music's end. All takes were recorded again on
main at 0.20.1, with the community re-captured first.

- **The film ends with the music.** "Sunset Plains" plays once, at full
  volume, to its end (329.68 s): `Film2` is `floor(329.68 × 60)` frames.
  Its full sound ends at about 322.7 s (RMS of the file, 0.1 s steps); the
  picture fades to black over its tail from 323.0 s. The end card comes
  at 316.5 s, or 1.6 s after the start page is back if that is later
  (`CARD_AT_S`; a console warning if the card would come after 318.5 s).
  The take's last start page has its quote hidden from the moment it
  loads (under Community), so the card's time is the composition's.
- **Act 0 with the cloud flags.** film2-a serves the captured community
  through the fakes and opens the start page with `?cloudtest`, on the
  capture's date (`takeBPage`), so its menu has the owner row and
  Community as act 6 does.
- **Group docked above the map (item 5).** A floating pane docks only from
  the screen-edge zones, so Group is dragged to the right edge at the top:
  it goes into the right dock's lane before the map. Then its Border and
  Background look buttons (their tooltips are the browser's `title`,
  marked `tip` and drawn by the film; under the button when it is at the
  top edge), and the boundary under it is dragged 3 rows down: four rows,
  its two members. Every later take starts from that state
  (`dockGroupInPage` in `record/lib/film-state.ts`: Group at `desired` 4
  before the map, the map at 45, borderless and clear). The map's lane
  being shorter would give the Character pane room, so Character is set
  off. A look button's pointer press did not always take in the headless
  page; the take checks the setting and clicks the button directly when it
  did not (the press ring shows either way).
- **Off camera now:** Group's NPC visibility All and Fight card, and
  Timers' Time text off (every take).
- **Mercenaries (item 7), staged:** before the take, the script's store
  gets Tod's contract (`shell.scripts.storeSet('mercenaries', 'mercs',
  …)`, ending about 23 minutes on), as if the script had been on at the
  hire; switched on in Scripts, the pane shows Tod "here" with his time
  left, and a click on Cost [10s] in the pane's top row sets 1 gold.
- **The device act, 50 s (was 55):** the walk into Bree at 2×, the tells
  and Messages earlier, and on the phone the strip's band dragged up to
  about half the strip's height after the swipes (item 6). The tablet and
  phone takes carry the docked-Group state and no time text.
- **Cuts:** the Log in page is cut out of act 6 (from the owner row's
  press to Create account settled), with the watch page's two loads as
  before. The Timers dock demo and Diary are gone; the spotlight plays
  12 s.

## Addendum (2026-11-19): film 2, owner round 2 on the full draft

The owner's eight items (`docs/stages/70-presentation-film-2.md`, "Full
draft, round 2"), on 0.21.0 (stage 74) with the fog fix (4e626c52).

- **A pane docked from floating lands at its default rows** (Group 6)
  and the lane is shared by `desired` sizes; the app remembers no dock
  height for it. film2-a seeds the map's own `desired` in the right lane
  (60, a size a player could have dragged earlier) off camera, so Group
  lands at four rows, framed or not. No app change, no resize on camera.
- **The device act is one continuous stretch between two desktop takes.**
  `DevicesAct` takes `next` and `nextAt`: on the way back the monitor
  wakes on that take, and the act's last frame is its frame at `nextAt`
  full-frame (`Screen` plays a take that starts after the act's 0 from a
  later frame). The return is one eased move whose log zoom is bowed
  down to about the wide view at its middle (no stop on the way). Take B
  leads its `film0` by 4.5 s for it.
- **The tablet is zoomed**, so its take is at DPR 1.5 (1770 × 1230;
  about 1350 px wide on the frame). The lens is driven like the phone's
  (timed CDP touches): a drag, a held drag for the size (the rim follows
  the finger: half the growth in diameter), four taps (each one level;
  the fourth wraps to the nearest). The phone has no landscape take any
  more (no square canvas).
- **No page loads at the watch page since 0.21** (a frame on the start
  surface): its morphs are shown. The dawn, which came from the Back's
  reload, is now a 2.6 s dissolve in `film2Plan` between the start page
  at night and the same page loaded again off the film at sunrise
  (`fade` on a piece). The account's own reload is cut over.
- **The Panes popup morphs in (0.21).** `filmUi.paneOn` takes the row's
  box once it is still and warns when any other pane changed: a quick
  click on a moving popup once turned Character on.
- **Length.** The content came out about 30 s longer; holds were trimmed
  in take B and the device act, so the film is still 19,780 frames with
  the card at 316.5 s.

## Addendum (2026-11-22): frame-stepped capture (the balloon film, round 2)

The owner saw round 1 of the balloon film stutter. Three causes, the
first by far the largest; the page itself was not one (its animation
frames held 16.7 ms at p95 with 0–3 balloons up):

- **The CFR conversion kept at most 25 pictures a second.** `encode.ts`
  feeds the screencast's images to ffmpeg's concat demuxer, and an image's
  timebase there defaults to 1/25 s, so every frame's time was rounded to
  40 ms before the resampling to 60 fps: a 33/50 ms cadence whatever was
  captured. Reproduced with 120 images 1/60 s apart: 50 survived. Every
  round 1 piece changed 20.6–24.9 times a second against 31–60 captured.
  **Every screencast take before this date has it, the two published
  films' too** (film2-a at 115 s: 45.0 captured, 24.2 in the take). Fixed
  with `option framerate 90000` per image in the list (120 of 120; a bree
  take: 30.6 captured, 28.5 distinct in the take). The older films gain
  from it only if their takes are recorded again.
- **The screencast's sampler follows the content with the most changed
  pixels.** The
  day sky's canvas repaints the whole window at 30 fps (12 and 3 fps when
  it is calmer). The capturer locks to that cadence and drops the balloons'
  60 fps frames. Measured on one page (PNG 1920 wide, 6 s each, Iris Xe):
  the page's own animation frames stayed at 16.7 ms (p95) in every case;
  the capture gave 40.4, 30.6, 58.1 and 49.3 fps with 0, 1, 2 and 3
  balloons. The same with an invisible full-screen canvas changing every
  frame (so the majority's cadence is 60): 60.1, 59.9, 59.9 and 59.6 fps.
  It is not PNG: a 960 px wide capture, JPEG q80 and a callback that threw
  the frames away changed nothing of the kind. (That is an inference from
  these measurements, not from Chromium's source. The PNG addendum above
  read such rates as the encoder's ceiling.)
- **Its timestamps are arrival times** (`metadata.timestamp`), with some
  ms of jitter. The resampling to 60 fps turns it into pairs of a doubled
  and a dropped frame, so even a take at 59 fps judders.

Decided: a scene may be **frame-stepped** (`Scene.stepped`,
`record/lib/frame-clock.ts`):

- An init script, put first in the map's and the weather's workers too
  (their scripts are routed), owns `performance.now`, `Date`, the timers
  and `requestAnimationFrame`. Setup runs in real time. Then time stands
  still and moves by 1/60 s per frame: timers at their own due times, the
  animation frame with the frame's time, every CSS and Web animation moved
  on by the same step, the workers' canvases committed, then
  `Page.captureScreenshot` (PNG, `optimizeForSpeed`). About 80 ms a frame:
  a 2.5 min take records in some 12–15 min and does not depend on the
  machine's load.
- The speed is the page's own. A balloon's positions at 0.5–14 s after
  launch matched a real-time run of the same seed within one frame's
  travel (under 2 px).
- The scene drives the clock (`until`, `schedule`); `Pointer` takes the
  clock and moves once per frame.
- What such a take cannot show is the page's own slowness (a chunk's
  first load, a long frame): judge performance live, not on these films.
- The sky's own rates remain: the cloud tufts drift 2–3 px/s drawn at
  3 fps (`FPS_STILL`), as in the client.

Rejected: the invisible pacer canvas alone (it lifts the mean to about 60
but still drops a frame every second or few under load and keeps the
timestamps' jitter), JPEG frames (the sampler is the same).

The balloon take is 1918 px wide at x 2 of the 1920 px frame
(`record/lib/balloon-state.ts`): a floating pane sits on whole 12 × 22 px
cells, and only that width puts the map exactly one row's height from both
the top and the right edge. The two columns are black on the sky's black
left band.

## Addendum (2026-12-01): film 3, round 1 preview

- **Film 3 has its own state** (`video/record/lib/film3-state.ts`): film 2's
  `prepareFilm` no longer fits 0.31's settings (the docks are tracks since
  settings version 11; `right.lanes` and `right.tail` are gone, and it
  throws), so film 2's scenes cannot be re-recorded as they stand. Film 3
  starts from a new profile with every pane off and applies Panes →
  Default on camera; the later takes start with Default's panes on and the
  dock at Iron · Blue · Glass.
- **Logged in for real, off camera** (`video/record/lib/film3-cloud.ts`):
  the film's fake account logs in through the start page's Log in on the
  cloud fakes before the settings are written, so the settings, the runs
  and the characters live in the account's own space, as a user's would.
  The `logIn` helper of `community.ts` (cookie and hint only, no keys) is
  not enough for that.
- **Shared looks for invented talkers**: `/api/look/find` is answered by a
  route in the recorder (the account fake has no looks endpoint), so Comm
  draws Eilwen's, Hamlin's and Thyra's tokens through the product's own
  directory. No product change.
- **Characters**: the four invented records are written into the
  account's `characters` store; Gittan's is the one the client collects
  from the run played logged in.
- **The device act takes a schedule** (`DevicesAct`'s `sched`, default
  film 2's `DEVICES`); film 3 uses `DEVICES3`, whose phone part is longer.
- **Previews**: every take at `--mode intel-0.6-png` and the composition at
  `--scale=0.5`, as the Character film's rounds. Take A is recorded in real
  time, not stepped: the balloon may move less smoothly than in the
  balloon film; the master's take A should be judged for it.

## Addendum (2026-12-01): film 3, round 2

- **A stepped stretch spliced into a real-time take.** The balloon must
  rise without a stutter (owner round 1, item 9), but take A's settings,
  Comm and dock moves run on wall-clock waits. So only the stretch from
  the walk into the hills to the device act's desktop part is its own
  frame-stepped take (`film3-balloon`). Off camera it is brought to take
  A's moment by the same login, Default, segments and Comm lines sent
  fast. `Film3` cuts from take A to it at both takes' `walk` marker, and
  the device act's desktop is this take, from its `sync`.
- **Gittan's info through the dev hook.** The mocked socket sends no XML
  prompts, so the client never sends its hidden `info` poll
  (`isGamePrompt`). The scenes therefore apply her real answer with
  `__wc.app.game.applyPoll`, a dev-server hook as `__weather.jump` is
  (`record/lib/film3-info.ts`, values from her runs of 2026-11-29). With
  it the card shows OB, DB, PB and armour. Her Characters record is
  written from the same values after Exit. Her moves are rewritten in
  the excerpts to a steady 93 of 93 (`film3Line`).
- **The talkers' looks are pre-cached** in `wc.lookDir` before each page
  load, so a tell's token is there from its first frame.
- **The end follows the song.** The card is up 6.5 s before the end; the
  picture and the music fade over the last second.

## Addendum (2026-12-01): film 3, rounds 3–6 and the master

- **Weather continuity.** A pinned change through the dev hook's
  `__weather.jump` is instant. A change on camera goes through the
  controller's smooth pin instead
  (`__wc.app.weather.controller.pin(p, { smooth: true })`), which eases
  as the game's own changes do. A cut between two takes sits where both
  show the same settled sky.
- **Cuts in the composition for what the client loads.** The dock's
  first draw after Default (the map file read, the card's art) and the
  watch page's log decode both take one to three seconds in a fresh
  page. `Film3` cuts these stretches out, each at a marker the take sets
  when the page is ready (`dock-ready`, `watch-up`). Warming off camera
  helps only within the same document (the library's portraits are
  decoded ahead in take B's page).
- **A device left can play on** (`desktopRunsTo`): the device act's
  desktop keeps moving while it dims.
- **Spells as stones in a fed run.** A segment's prime must not re-send
  `Char.Name`: the client reloads the character's timers on it. A
  staged poll answer must say "affects not read" (`null`), not `[]`.
- **Battery.** The master's real-time takes were recorded on battery:
  15–18 fps captured (the recorder holds frames to 60). The stepped
  balloon take is unaffected.

## Addendum (2026-12-02): film 3, every take frame-stepped

- **Parallel tracks on one frame clock** (`record/lib/stepped-driver.ts`):
  a scene's tracks wait with the driver's `until` and `sleep`. A frame is
  stepped only when every track waits, so the pointer, the typed keys and
  the server's output share the page's clock whatever the machine's
  power. Never use Playwright's own waits inside a stepped run: a locator
  wait, `click`, `tap` and `waitForFunction` all wait in real time while
  the clock stands still. Use the driver's `visible` and `waitFor`, which
  step frames. `guardPointer` makes the pointer wait for its element in
  frames.
- **Delayed Web Animations do not run** on the clock. Start-page
  transitions with a delay are replayed by the scene, undelayed.
- **Child frames** (iframes) are frozen when they appear and stepped by
  the page's 1/60 s (`FrameClock.stepFrames`), with none of the page's
  workers.
- **A stepped scene with its own viewport** (a tablet, a phone) records at
  that size (`record.ts`).
