# Native client: decisions from the brainstorm (2026-12-22)

> Status: agreed with the owner in conversation. NOT an approved intent or
> spec: those are drafted after P1. The web client's `intent.md` and
> `spec.md` keep applying to the web client only.

## Why

The same function and feel as WebCockpit without choosing between graphics
and latency; the aim is powwow's level. A complement to the web client for
players who accept an installation, never a replacement. First only for the
owner's Linux machine (Hyprland, Wayland, 60 Hz), as a test that may be
dropped.

## Decided

1. **Place.** `native/` in this repository, on four conditions:
   - it has its own CLAUDE.md, intent, spec and progress;
   - the web client never imports from `native/`;
   - changes to `src/` made for the native client are commits of their own
     and pass the web client's tests;
   - the folder can be deleted without a trace in the web client.
   Releases are tagged `native-v…` (the web deploy runs on `v*` only).
2. **Core.** The TypeScript core (telnet, GMCP, rules, Lua, timers, runs,
   sync, pane models) is shared and runs in embedded V8 on a thread of its
   own. Rust owns window, input, drawing and panes. P1b proves or refutes it.
3. **Order.** Text play → panes and the key manager → map → popped-out panes
   and writing sync. The owner tries text play in one short session, which
   does not stop the work.
4. **First version.** In: coloured game text, split scrollback, selection and
   copy, input with history, macros, password masking, reconnect, rules, Lua,
   bundled scripts (of the script panes, first what the key manager uses:
   links, text fields, temporary panes, map marks), Character, Timers, Group,
   Comm with reply line, map, run recording, a plain window for MUME's remote
   editing. Settings in a file, a simple profile choice. The UI pane's
   important messages go to the game text.
   Parked: weather, profile and script editors, History, players, export,
   Spotlights, Diary, own portraits and tokens, more tilesets, Community,
   account pages, foreign import, Statistics.
   Typed settings (`#alias`, `#action`, every command ADR 0038 persists)
   are saved to the profile, as on the web.
5. **Panes.** Docked, floating or popped out to an ordinary window (no
   Hyprland-only features; an app id per pane so window rules work).
   - Remembered per pane: on or off; in the client or a window; its last
     place in the client, docked or floating.
   - Closing a pane hides it. Turned on again it comes back in the same form.
     Only the player changes the form (button or command).
   - Popping in returns it to its last place, floating too.
   - Keys typed in a popped-out pane go to the input line and macros work,
     except in a text field the player clicked.
   - Closing the main window asks when connected, then closes everything;
     popped-out panes are not counted as hidden and open again next time.
6. **Sync, in steps.** File only (no login) → a test account on staging →
   the owner's account read-only (no code path that writes) → writing, one
   kind at a time (profiles, script data, Comm and timers, runs) with a dated
   local backup before the first write and daily after it.
   - Settings get a device type of their own, seeded once from the web's.
     The web client must know the type first: today it reads an unknown one
     as unreadable (`src/cloud/sync/items.ts`).
   - No Turnstile: the app stops after two failed logins; otherwise the
     player logs in once on the web or waits 15 minutes. The password is
     never stored; the session goes in the system keyring.
   - Creating an account, recovery and community open the web site.
7. **Look.** Same place, colour and content as the web client; simpler frames
   first. Checked by playing the same recorded logs into both, by pictures
   side by side for the owner, and by the app's own reference pictures.
8. **Side by side.** The web client is the main product and never waits. New
   rules and commands reach both through the core; a new look reaches the app
   when the owner asks. Every app version names its core version.
9. **Other platforms.** Kept possible where it is cheap: core, models and
   drawing know nothing of Wayland. No builds or tests for them yet.

## P1

The blind test was dropped by the owner (a short test cannot answer it).

| Step | Goes on when |
|---|---|
| P1a: a Rust window with text and input | median ≤ 2.5 ms and p90 ≤ 3.5 ms for text on its own and for a reply to a command (`commit-bench.mjs`, performance profile, powwow in the same series); stop over 4 ms; between, the owner decides |
| P1b: the rule engine in V8 in the path | at most 0.5 ms more in median and p90, still within P1a's limits |

Reference (M69/M70, performance, median ms, text on its own / reply): powwow
1.7 / 1.1, MMapper's client 2.6 / 2.8, WebCockpit in Firefox at
`layout.frame_rate` 0 6.1 / 6.0 (slow tenth 7.0; 9.6–14.1 under weather).
Compositor to screen has never been measured.
