# What the new version costs on the battery (lab, 2026-12-25)

**Measured once, without a map; to be run again.** The charger has to be out. Then, from a terminal in Hyprland, with agents, builds and tests ended:

    /home/ole/proj/webcockpit-lab/native/platforms/linux/tools/battery.py

13 minutes, hands off; its head says the rest. `--dry` tells what the computer is like now. The two programs lie ready with their maps and fonts (main b277dde7,
lab 473ea267, both built as a release is); newer ones: `battery-builds.sh`, on mains. The script itself is tried in a compositor of its own: `battery-try.sh`.

## The run of 25 December, 13:46

On battery, performance profile, half brightness (`~/.cache/webcockpit-battery/1225-1346.json`). **The programs had neither map nor fonts:** `battery-builds.sh` had taken
away the source folder they read them from. So what it says of the kinds of map, walking, rain and full screen is not to be used: Parchment 14.1, Board 13.8,
Landscape 13.9, walking 15.6, rain 15.2, full screen 10.2 W. What holds is what is the same without a map:

| | W | card |
|---|---|---|
| the desk alone | 10.1 | 0 % |
| main, no map drawn | 11.7 | 2 % |
| lab, no map drawn | 13.4 | 15 % |

The builds carry `assets-main` and `assets-lab` now, and the script stops when a map or a font was missing.

## What draws at rest: the sky behind the text

Card time at the battery's pace, on mains, in a compositor of its own (3456x2160), Bree on a clear day. The share depends on how fast the card runs just then: compare
within a table, not between them.

| Flat, 8 s | card | desk's card |
|---|---|---|
| main | 1.9 % | 1.2 % |
| lab | 12.4 % | 3.8 % |
| lab, all of the sky off | 0.0 % | 0.2 % |

A picture of the sky is all of it, and then the whole window and the desk. How many it takes is what the most wanting part says: here the skyline of the town, 10 a second
for smoke and candles that by day nobody can see move; every twentieth second the day's sunbeams for ten seconds, 20 a second; and for each line of text 20 a second for
as long as the calm behind it draws back. `check.ts`'s `steps` counts how far the dots go from one picture to the next, in the screen's 256 steps of light.

On the branch `native/lab-rest` each is drawn only as often as it can be seen: smoke by day 2 a second, sunbeams 5, leaves by day 7, the text's edge by its speed (3 px a
picture), and a line of text no longer brings on a picture before its time. On mains as well as on the battery.

| Flat, median of 20 s | main | lab | lab-rest |
|---|---|---|---|
| Bree by day, mean of 5 minutes with its birds | - | 9.2 % | 2.6 % |
| the same, median | 1.8 % | 6.8 % | 1.6 % |
| wood by day | 1.8 % | 32.4 % | 16.2 % |
| a few lines of text, then rest | 1.8 % | 18.9 % | 2.3 % |
| water by day (nothing changed) | 1.8 % | 13.9 % | 13.4 % |
| Bree at night (stars 12 a second, candles 10; nothing changed) | 4.7 % | 23.4 %, with shooting stars | 14.1 % |

## Landscape in full screen

It does not stand still behind the client's window: the 0.0 % was the missing map. With it, the smoke and mist move and the map follows a walk: 38 to 50 % of the card at rest,
75 % walking. Rain was a fault in the app: 3 pictures a second and not 15 (on mains too), as the next picture was due before the last was on the screen, and it then waited
250 ms to look again. Mended: 15 a second. The client's sky goes on behind it; the app is not told that it is covered.

## Can be seen, so not built (card, battery's pace)

| | now | then |
|---|---|---|
| the sky stands after a while with no key pressed | 2 to 16 % in Flat | about main's or less |
| full screen: half the dots, 5 pictures a second and not 10 | 38.5 % | 23.1 % (5 a second alone: 37.4 %) |
| Landscape in its pane: 5 pictures a second and not 10 | 13.5 % | 11.4 % |
| walking: 30 pictures a second and not 60, Flat | 39.0 % (main, which jumps: 4.8 %) | 32.3 % |
| the same, Landscape | 50.2 % | 37.6 % |

## Why it must be a window that is seen

- The map and the weather go no further than the screen asks (`mapShown`, `sky_awaited` in app/src/main.rs): on a hidden workspace nothing asks, and they stand
  still (map-rest.sh holds the app to it). With `--play` they run without being asked, but the panes' own windows are never shown then.
- The compositor's own work and the screen's come only with what is seen. The screen here is a Samsung panel, OLED by the owner's own notes: a light map costs more
  than a black one, and no hidden window tells that.

## What the app does by itself on the battery today

It asks every 5 s whether the computer is on mains. When it is not (the new version only; main's app has no such thing, it runs as on mains):

| | on mains | on the battery |
|---|---|---|
| the sky behind the text, most pictures a second | 60 | 24 |
| its quality (dots and what is drawn), as a share | 1 | 0.6 |
| Landscape at rest: water, crowns, clouds' shadows, trees' own | 30 or 60 a second, in time with the screen (speed.md, "Smooth, and five levels") | 20 a second with the quality on Auto; a level chosen by hand keeps its pace |
| rain in the air on Landscape | every 33 ms | every 66 ms |
| Parchment | drops spread, the flame stirs | the drops stand, the flame half as often |
| the slow change of the light, all but Flat | every 1 s | every 2 s |

The same with or without the battery: the map's dots at rest and while it is turned, how fast it goes while one walks, all of Flat, and 12 pictures a second for a sky whose
window has not the keys. There is no saving by how much is left in the battery, nor by the power profile.

`MUMECOCKPIT_POWER=battery` (or `mains`) makes the app believe it, for checks.
