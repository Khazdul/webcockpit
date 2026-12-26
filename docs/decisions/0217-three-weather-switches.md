# 0217 — Weather, Character effects and Balloons: three switches, one mark

- Status: Accepted (2026-12-26), stage 109, session 1.
- Context: the desktop app has had the three as switches of their own since 0.2.0. On the web Character effects (`weather.body`) and
  Balloons (`weather.balloons`) showed only while the weather was on.
- Amends: ADR 0091 (the master switch), 0092 (a phone's defaults), 0159 (Balloons under Weather effects). Older text that says
  "Settings → Weather effects" means what is now Settings → Weather.

## Decision

1. **Three switches, none under another.** Settings → Weather: *Weather*, *Character effects*, *Balloons*. The six finer rows stay
   under Weather and dim when it is off (the owner, 2026-12-26). A phone has the first two, never balloons.
2. **One mark, `weather.apart: true`.** `body` is on by default and `balloons` may be on while the weather is off, where neither
   showed. `migrateWeather` reads a record without the mark as what its player saw (`body: enabled && body`, `balloons: enabled &&
   balloons`) and sets it. Only `true` is the mark.
3. **No new `SETTINGS_VERSION`.** A higher one reads as "newer" in every released client and open tab, and their settings would stop
   following. An older client shows a marked record as it always did, and drops the mark when it writes: the next new client folds
   the two again. With the weather on nothing is lost; with it off the two are off and must be turned on again.
4. **A new phone starts with all three off.** Its default was "weather off, body on", which showed nothing. It still shows nothing.
5. **The engine and the balloons are started and stopped apart.** `hook.ts` says what is wanted, the controller's `sync` starts or
   stops each and never touches the other. The engine runs for Weather or Character effects, and gets the categories of what is on
   (`categoriesOf`). With balloons alone there is no engine, no worker and no canvas: their `geometry()` is measured by the
   controller, once as each goes up. The signal bridge runs with either, since the balloons' own light follows the game's sky.
6. **An engine that cannot run takes only itself down.** No OffscreenCanvas, or a worker that breaks: said once, tried again when
   Weather or Character effects is turned on. Balloons need neither and fly on.
7. **`#weather` shows what it is asked for, whatever the switches say.** `#weather balloon` flies with all three off, and says that
   Balloons are off; the chunk is unloaded within 10 s of the last one being gone (`ASKED_MS`). While it is there because of the
   command or the demo, the game's own kills send nothing up; before, they did. The demo turns on `enabled` only and puts it back; however it ends, what still
   runs follows the game again.
8. **Without the Sky category no sky is drawn.** The worker went on drawing the night's faint gradient with Sky off (up to 11 of 255
   on black), since 2026-10-17. Character effects alone made it plain. The app's copy of the web's engine gets the same with its
   next build.

## The desktop app until it reads the two

The app shares `migrateWeather`. It keeps a pair of its own in `weather.json` and is to take it into the settings later (stage 109,
session 7), once, when its record has no mark. An app built from this code would have set the mark long before, and the pair
would never have been taken.

- `MigrateOptions.weatherApart` and `SettingsStoreOptions.weatherApart`, default true. The app's store has it **false**: nothing is
  folded and the mark is not set, neither by a migration nor by the defaults of a new folder. A mark that is there is kept, as in
  0.2.0: it is a later app's.
- An account's first start in the app copies the web's desktop settings. The copy is taken **without** the mark (`withoutApart`,
  `native/core/settings.ts`): there it is the web's, not the app's.
- What the app shows does not change: `weather-own.ts` reads `enabled && body` until the pair is its own, folded or not.

**Left for session 7.** 0.2.0 is released and copies the web's record with the mark. An app folder first started with 0.2.0 after
this release has the mark and a pair that was never taken. So the mark alone does not say that a folder's pair has been taken;
`weather.json` itself is never lost, since nothing deletes it. Session 7 needs a note of its own beside the pair, and a rule for a marked
record in a folder that has a pair and no note.

## Consequences

- Session 7 takes `weatherApart: false` out of `native/core/main.ts`, and then the option.
- Who had the weather off and turns it on again gets no character effects with it, until that switch is turned on too.
- `WeatherController.engine` may be null.
