# The prepared last push in play (stage 89, ADR 0184 addendum)

`WC_E2E_PORT=5198 npx playwright test -c bench/last-push-cost.config.ts`
(`bench/last-push-cost.spec.ts`), 2026-11-30, i7-12700H laptop on mains
(`BAT0: Full` before and after every run), headless Playwright Chromium 153
and Firefox 155, 1440 × 900, the dev server, one worker, nothing else
running.

A logged-in live game against the e2e fake of the account API. Today's
Comm is built to N messages (bursts of 50), the page settles 15 s, then
45 s of steady play are measured: a tell every 500 ms and a timers
refresh line every 3 s (so `comm` and `timers` are written all along and
a preparation runs every ~4–5 s). Long tasks (≥ 50 ms) are Chromium only;
rAF gaps in both. "Prepare" is the wall time of one `LastPush.prepare`
(listing, hashing, sealing, the yields between them; not main-thread
time). "Sealed" is the last preparation's Comm body.

- **off**: the probe `{off: true}`, nothing prepared.
- **before**: commit `04f1f879` (stage 89 before the safeguards), with
  only the probe patched in.
- **after**: `7bd8aa65` + the probe (prepared on idle, yields between
  items, a Comm piece once sealed over 60 KiB not wanted again).

| Browser | Comm today | Mode | rAF frames | gaps > 17.7 ms | gaps > 50 ms | longest gap (ms) | long tasks | prepares | prepare median / max (ms) | Comm sealed |
|---|---|---|---|---|---|---|---|---|---|---|
| Chromium | 1000 | off | 2724 | 0 | 0 | 16.7 | 0 | 0 | – | – |
| Chromium | 1000 | before | 2722 | 0 | 0 | 16.7 | 0 | 10 | 51.6 / 68.4 | 22.3 KB |
| Chromium | 1000 | after | 2723 | 0 | 0 | 16.7 | 0 | 10 | 51.6 / 66.3 | 22.3 KB |
| Chromium | 3000 | off | 2722 | 0 | 0 | 16.7 | 0 | 0 | – | – |
| Chromium | 3000 | before | 2723 | 0 | 0 | 16.7 | 0 | 10 | 108.0 / 118.9 | 65.5 KB (over the budget, never sent) |
| Chromium | 3000 | after | 2721 | 0 | 0 | 16.7 | 0 | 10 | 78.2 / 116.7 | skipped |
| Firefox | 1000 | off | 2724 | 0 | 0 | 17.5 | n/a | 0 | – | – |
| Firefox | 1000 | before | 2724 | 0 | 0 | 17.5 | n/a | 10 | 56.5 / 72.4 | 22.1 KB |
| Firefox | 1000 | after | 2726 | 0 | 0 | 17.5 | n/a | 10 | 52.2 / 67.6 | 22.0 KB |
| Firefox | 3000 | off | 2724 | 0 | 0 | 17.4 | n/a | 0 | – | – |
| Firefox | 3000 | before | 2725 | 0 | 0 | 17.5 | n/a | 10 | 110.0 / 146.9 | 65.0 KB (over the budget, never sent) |
| Firefox | 3000 | after | 2725 | 0 | 0 | 17.4 | n/a | 10 | 97.9 / 119.7 | skipped |

(The first "after" run, before the probe reported the bodies, gave the
same frames and 51.5 / 71.7, 86.3 / 105.8 (Chromium) and 62.5 / 72.6,
91.5 / 114.1 (Firefox) ms.)

Reading: no run, on or off, has a frame gap over 17.7 ms or a long task.
The preparation is 50–110 ms of wall time, but in small pieces between
frames; most of it is waiting (IndexedDB, WebCrypto, CompressionStream,
the macrotask yields). At 3000 messages the day's piece seals to ~65 KB,
over the 60 KiB budget: before the safeguards it was hashed, gzipped and
sealed every ~4 s for nothing; after, it is skipped (the wall time drops
by 10–30 ms; the rest is most likely the Comm listing, which re-sorts the day's last
piece). Headless only: a real window on battery may differ.
