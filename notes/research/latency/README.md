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

## 2. Not measured yet

- Reply received → light on the screen, Firefox against kitty, on the
  owner's display (performance-review.md §3.3: a frame wait plus one
  vsync in Firefox, measured headless only).
- Send → first reply inside the game.
