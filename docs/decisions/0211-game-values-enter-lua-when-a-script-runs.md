# 0211 — Game values enter Lua when a script that can see them runs

- Status: Proposed (2026-12-23). On the branch `gmcp-lazy`; the owner decides
  on the merge, as it reaches the web client too.
- Context: with any script on, the host copied every GMCP message into the
  `gmcp` table, and all of `state.char` and `state.group` after each change
  to them, before the game text of the same packet went on. Hardly any of it
  was read: of the six bundled scripts none reads `gmcp`, keymanager reads
  `state.char` and mercenaries `state.group`. In the desktop app one idle
  script cost 0.13 ms a packet, a quarter of the core's work on it;
  `state.group` alone was 46 µs a copy, 1.6 copies a packet. The runtime stays when the last script is turned off,
  and the copying went on.
- Extends: ADR 0051 "Package notes — P1" (`setData`), ADR 0065
  (`sysPanesChanged`), ADR 0090 §3 (values are current in a handler: kept).
- Related: `src/scripts/game-data.ts`, `src/scripts/host.ts`,
  `tests/unit/scripts-data.test.ts`.

## Decision

1. **A value waits in the host**, only the newest of each path, and goes into
   Lua just before a call into a script. While Lua runs it goes in at once.
   Lua can only look when it runs, so no script can tell.
2. **Only for a script that can see it.** The host reads the script's own
   code once, when it loads: the names `gmcp`, `state`, and which names of
   `state`. `_G`, `_ENV` or anything it cannot be sure of counts as all.
3. **`state.char` and `state.group` are copied when they change**, not when
   they are read, since the models go on changing; not at all while no
   script can see them (a script that loads later gets them then).
4. **What waits goes in before anything above or below it is replaced**
   (`gmcp` is emptied at a new connection): a script may have kept the old
   table, and it is to have the last values.
5. **`sysPanesChanged`**: a short text of the panes' states is compared
   before the whole list is built. When it fires is unchanged.

## Unchanged for scripts

Written as tests against the code before the change: `pairs` and `#`, kept
tables (the message's own table is a snapshot, those above it live), writes
refused, a message in the middle of a call, handlers' order against values,
errors, a new connection and a disconnect, values nested too deep, late loads.
Besides, the old and the new host were run side by side on random messages,
calls and reloads, and gave the same. The order of `pairs` is Lua's and
already differs from one page load to the next.

## Measured

The core's work on a packet in the desktop app (`native/tools/pace.sh
--trace`'s `net`, median of five runs in turns, 2026-12-23), before → after:
an idle script (mapsearch) 0.655 → 0.544 ms; with keymanager 0.679 → 0.572 ms;
no script at all 0.526 ms. All six bundled scripts: too uneven to say. In
Node, five GMCP messages of a step: 63 → 7.5 µs with keymanager, 66 → 44 µs
with all six, 5.7 µs with none.

## Not done

A script that names `state.group` has it copied at each call after a change,
read or not: mercenaries, with a handler on every `Group.*` message. To copy
only at the read, the views in `src/lua/sandbox.ts` would ask the host. That
is a change to the sandbox and was left out.
