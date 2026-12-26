# MUME Cockpit for the desktop: intent

> Status: APPROVED by the owner 2026-12-23. Written from the
> brainstorm (`notes/brainstorm.md`) after P1 passed; revised when the app had
> nearly all of the web client and the owner asked for other systems. Applies to `native/`
> only; the web client's `../intent.md` is untouched by it.

## Why

Play MUME with WebCockpit's function and feel without choosing between
graphics and latency: text as fast as powwow, with the map and the panes on.

## For whom

The owner, on their own Linux machine (Hyprland), who plays with it daily. Then
players on other Linux systems, Windows and macOS, who get it from
mumecockpit.com. Never a
replacement for the web client, which is the main product and never waits
for this one.

## Goals

1. **Latency at powwow's level**, with panes and map on.
2. **The same client.** Rules, Lua, scripts, timers, recording and sync are
   the web client's own code, so a profile or a script behaves the same.
3. **The same look** in the text, the panes and the menus: as near the web client's pixels
   as can be (the owner, 2026-12-22). Its quirks are not copied. **Beyond it** where a desktop app
   can do more: the maps in 3D, the sky, search and the room's box (the owner, 2026-12-26).
4. **The same account.** What is made in one is there in the other. Panes
   and settings are the exception: each has its own (the owner, 2026-12-22).
5. **Panes in ordinary windows**, for more than one screen.
6. **Nothing of the player's is lost**: the account is copied to the machine
   before a day's first change to it, and a kind of thing is written there
   only after the owner has said so.
7. **The same app on every system.** The Linux app the owner uses is the
   reference; the others look and behave as it does, except where their system
   has a custom of its own. One code, and a small part for each system.
8. **Easy to get and to keep**: one file from the site installs it, and the app
   says when there is a new version and fetches it on a press.

## Not goals

- Replacing the web client, or holding it back.
- Sharing runs and Community: buttons that open the web client. So are a new
  account and its recovery.
- Another look or other functions on one system than on the rest.
- That the owner tries every system before a release. They try Linux; the
  others are built and checked as well as can be without a player, released,
  and mended when players report.

## It has succeeded when

| | Measure | Now |
|---|---|---|
| Latency | at most 2.5 ms in median and 3.5 in p90, text and reply | 1.53 / 1.73 and 0.98 / 1.17; as in play 1.06 / 1.79 and 0.99 / 2.28 (0.1.0, 2026-12-23, M71) |
| Use | the owner chooses it over the web client for ordinary play | not known |
| Trust | no profile, key, timer or run lost through it | none known; two days' use |
| Other systems | a change made for the web or for Linux reaches the others without work by hand | not built |
| Cost to the web client | none: no change in `src/` it did not want itself | none |

It is dropped when the owner does not choose it, or when keeping it starts to
cost the web client. The folder can be deleted without a trace there.

## For the owner to decide

When the first version is given to others.

Decided: Apple's yearly fee is not paid (2026-12-23). Mac players let the app
through in System Settings themselves, and the download page says how.
