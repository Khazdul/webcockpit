# Command → reply latency: WebCockpit against tt++

Date: 2026-12-03. The owner feels tt++ in kitty answers a command (`l`)
a little faster than WebCockpit in Firefox; WebCockpit feels even but
slower. This folder holds the measurements.

## 1. Transport: WebSocket against TLS telnet (measured)

`transport-probe.mjs` opens `mume.org:4242` (TLS, what tt++ and MMapper
use) and `wss://mume.org/ws-play/` (what WebCockpit uses) and sends the
same line on both in the same instant at the name prompt (an unknown
name, then `n`). No login. `node transport-probe.mjs 30`.

Result, Wi-Fi, ping 31 ms, 30 pairs:

| | median | min | max |
|---|---|---|---|
| TLS 4242, send → first byte | 182.0 ms | 44.8 | 323.1 |
| WebSocket 443, send → first byte | 181.9 ms | 44.5 | 323.2 |
| WebSocket − TLS, per pair | 0.2 ms | −0.5 | 2.0 |

- The WebSocket bridge costs nothing that can be felt (≤ 2 ms), and the
  reply came as one chunk on both.
- The server answers 45–323 ms after the send with a 31 ms round trip:
  at the name prompt MUME reads input on a pulse, so the same command is
  up to about 280 ms slower by chance. Whether commands in the game wait
  the same way is not measured (it needs a login).

## 2. Server text → the window's picture handed over (measured)

`commit-bench.mjs` (its header says how). A loopback server sends a `look`
reply 200 times at random intervals to tt++ in kitty (telnet) and to
WebCockpit 0.31.5 (a production build) in the owner's Firefox 157
(WebSocket). The clients run with `WAYLAND_DEBUG=1`; the time is from the
server's write to the first `wl_surface.commit` with a new buffer. From
there the path to the screen is Hyprland's, the same for both. 60 Hz,
3456 × 2160, mains, screen unlocked, nothing else on the workspace.

| send → picture handed over | p10 | median | p90 | max |
|---|---|---|---|---|
| tt++ in kitty | 3.4 | 8.0 | 11.8 | 35.8 ms |
| tt++ in tmux in kitty | 4.5 | 8.5 | 12.8 | 67.8 ms |
| WebCockpit in Firefox | 7.7 | 10.5 | 24.8 | 44.6 ms |

Inside Firefox (the page's own marks, same clock):

| | median | p90 |
|---|---|---|
| send → message handled | 0.6 | 1.0 ms |
| send → DOM changed (the output pane's flush) | 2.3 | 3.8 ms |
| DOM changed → picture handed over | 7.5 | 22.1 ms |

- WebCockpit's own code is done 2.3 ms after the server wrote: on an idle
  page the flush's animation frame runs at once. It does not wait for text.
- Firefox then takes 7.5 ms to hand the picture over, and about one time
  in five a frame longer (22 ms and up). kitty's spread is 3–12 ms. This
  is the "even but a little slower, tt++ sometimes faster" the owner feels:
  2.5 ms at the median, 13 ms at p90.
- tmux costs 0.5 ms.
- "Frame shown" (the first frame callback `done` after the commit) was
  17 ms for kitty and 26 ms for Firefox at the median, 21 and 37 ms at
  p90. Not a sure measure: Hyprland answers kitty a steady 9 ms after the
  commit on an idle screen, while Firefox keeps Hyprland ticking every
  vsync and commits about 5 ms after a tick, 12 ms before the next. If
  this holds on the glass, Firefox loses up to a frame more there.

### A lead: the whole page is repainted for any change

- A bare page in the same Firefox: one small DOM change gives one commit
  with a damage of one 1024 × 512 tile.
- WebCockpit: any change, the caret's blink too, gives a commit with the
  whole content area damaged (`0, 170, 3456, 1944`) and, most times, a
  second commit 6–25 ms later with the whole window damaged. One DOM
  change stands behind both (checked with a MutationObserver).
- The cause is the weather's two page-sized canvases
  (`.wc-weather-layer`): hidden with CSS, the damage is the text's own
  area and the caret's. The second, whole-window commit stays (Firefox's
  own; a bare page was only tried without Marionette).
- It did not make the hand-over faster in 25 sends (median 11 against
  6–7 ms in the runs beside it, within the noise of a machine in use), and
  the owner feels no difference with the weather and every pane off. Not
  the cause of what he feels.

A second round the same evening (100 sends, the window half as wide, the
machine in use): Firefox 8.6 ms median / 22.3 p90, kitty 7.7 / 12.2. The
same picture: alike at the median, Firefox a frame late one time in five.

## 3. Not measured yet

- The same with the panes at work (a real `look` also carries GMCP for
  the map and the room), and with a reply in two segments (`split`).
- Light on the screen (a camera, or presentation feedback).
- Chromium: the bench's `chromium` mode does not connect yet.
- Send → first reply inside the game: `#perf` has `cmd -> first reply`
  since 2026-12-03 (ADR 0047 addendum). `info` is not bound to the pulse.
