# What the new version costs on the battery (lab, 2026-12-25)

**Not measured yet: the charger has to be out.** Then, from a terminal in Hyprland, with agents, builds and tests ended:

    /home/ole/proj/webcockpit-lab/native/platforms/linux/tools/battery.py

13 minutes, hands off; its head says the rest. `--dry` tells what the computer is like now. The two programs lie ready (main 91c9627d, lab 3f29d59e, both
built as a release is); newer ones: `battery-builds.sh`, on mains. The script itself is tried in a compositor of its own: `battery-try.sh`.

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
| Landscape at rest: water, crowns, smoke, clouds' shadows | every 100 ms or more seldom | every 200 ms |
| rain in the air on Landscape | every 33 ms | every 66 ms |
| Parchment | drops spread, the flame stirs | the drops stand, the flame half as often |
| the slow change of the light, all but Flat | every 1 s | every 2 s |

The same with or without the battery: the map's dots at rest and while it is turned, how fast it goes while one walks, all of Flat, and 12 pictures a second for a sky whose
window has not the keys. There is no saving by how much is left in the battery, nor by the power profile.
