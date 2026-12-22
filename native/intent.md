# MUME Cockpit for the desktop: intent

> Status: DRAFT 2026-12-22, for the owner's approval. Written from the
> brainstorm (`notes/brainstorm.md`) after P1 passed. Applies to `native/`
> only; the web client's `../intent.md` is untouched by it.

## Why

Play MUME with WebCockpit's function and feel without choosing between
graphics and latency: text as fast as powwow, with the map and the panes on.

## For whom

First the owner alone, on their own Linux machine, as a test that may be
dropped. Later, perhaps, players who accept an installation. Never a
replacement for the web client, which is the main product and never waits
for this one.

## Goals

1. **Latency at powwow's level**, with panes and map on.
2. **The same client.** Rules, Lua, scripts, timers, recording and sync are
   the web client's own code, so a profile or a script behaves the same.
3. **The same look**: as near the web client's pixels as can be, for the
   parts the app has (the owner, 2026-12-22; before that, simpler frames
   were accepted). What moves comes later, with the weather.
4. **The same account.** What is made in one is there in the other. Panes
   and settings are the exception: each has its own (the owner, 2026-12-22).
5. **Panes in ordinary windows**, for more than one screen.
6. **Nothing of the player's is lost**: the account is copied to the machine
   before a day's first change to it, and a kind of thing is written there
   only after the owner has said so.

## Not goals

- Replacing the web client, or holding it back.
- In this version: weather, profile and script editors, History and playing
  runs, players, export, Spotlights, Diary, own portraits and tokens, more
  tilesets, Community, account pages beyond log in, sync and log out, foreign import, Statistics. The web
  client has them.
- Other platforms now. They are kept possible where it is cheap.

## It has succeeded when

| | Measure | Now |
|---|---|---|
| Latency | at most 2.5 ms in median and 3.5 in p90, text and reply | 1.61 / 1.86 and 1.15 / 1.35 (2026-12-22; still map, panes not fed) |
| Use | the owner chooses it over the web client for ordinary play | not known |
| Trust | no profile, key, timer or run lost through it | none known; one day's use |
| Cost to the web client | none: no change in `src/` it did not want itself | none |

It is dropped when the owner does not choose it, or when keeping it starts to
cost the web client. The folder can be deleted without a trace there.

## For the owner to decide

1. Whether it is ever given to other players, and what decides that.
2. Which parked thing comes first, if any.
