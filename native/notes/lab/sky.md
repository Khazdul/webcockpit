# The sky

The weather behind the whole client, drawn by the graphics card (`core/sky2/`). How a pass is written: `ground-sky.md`.

## What it does

- **Sky and clouds**: clouds with a body, in layers that drift, build up and clear, lit by where the sun or the moon stands. Sunrise
  violet, then rays through the clouds, then blue; sunset gold, orange, dusk. The rays make the iron and the glass gleam where they cross it.
  Stars that twinkle, the Milky Way, the moon in its phase (its face is made once a phase, so that no crater goes on and off along the edge of the light).
- **Rain** in four depths with gusts and splashes on the panes' tops. **Snow** in seven, that gathers on the panes and the docks' sides,
  slides off now and then and falls off a pane that is moved. **Fog** in three depths, dense or low.
- **Storm**: the clouds are lit from within; about half the flashes are bolts that feel their way down and strike, where they are seen.
  Flickers far off while it lasts. Never a white window.
- **Darkness spells**: embers in smoke; rain and snow stand in their light.
- **The character** (a category of its own): a stun gives stars before the eyes, seen twice; bleeding out drains the sky of colour
  and light, red comes in from the edges in the heart's beat, and blood that shines. Asleep: only a still, faint dark above and below
  (today there is nothing: ADR 0202; one line in `body.ts` to take away).
- **The text comes first**: the window tells how far each row reaches and the sky gives way. The map, and the character's and the group's
  numbers, are kept clear of blood.

## Three switches, none under another

Settings, Weather: Weather behind the text, Character effects, Balloons (the owner, 2026-12-25: some want only balloons). In the web client
the two others need the first, and that goes for its settings: `src/` is as it was.

- **The first** is the synced setting (`weather.enabled`). **The two others** are the app's own, in `weather.json` in its data folder
  (`core/weather-own.ts`), a pair for each account and one for no account. They are never sent. They start once as what the synced
  settings came to (`enabled && body`, `enabled && balloons`): when the account has answered after the start, or at the first touch of a
  switch. So whoever had the weather off has all three off after the update.
- **Several computers**: the first switch goes along as before; the two others are chosen on each. A new computer starts from the
  settings in the account, which hold what `body` and `balloons` were before the app got its own: a later choice in the app is not there.
- **Only balloons**: no sky engine is made, and the weather's thread is asleep between them (it is not even started before the first).
- **Only the character**: the engine has one pass (`fewPasses`) and stands as if under a roof (`SkyState.bare`): no picture between the
  effects. When the weather is turned on the other passes are made, and what has begun goes on.
- **Cost** (`weather-load.sh`, on mains, over the Flat map, which stands still; 10 s each, once): all off, only balloons between flights, after a flight, and
  only the character's effects between them: the card 0.0 % in all four, no weather's thread to see. With a balloon in the air: the card 3.1 %,
  34 pictures a second.
- A balloon in the air stays there whatever is turned on or off, and goes with the game view.
- `#weather off` is the first switch only, until `#weather` or until that switch is touched. A try, the demo and `#weather balloon`
  show themselves with everything off, and leave nothing.

## To try

1. It is there on every dark page background, without a switch of its own (`weather.fresh` was taken away on 2026-12-24, in 6c796609). A light
   background has today's engine; to compare on a dark one, start the released app beside it.
2. `#weather sunset clouds`, and wait a minute; `#weather sunrise clouds` the same way.
3. `#weather day heavy`, then `#weather strike` a few times.
4. `#weather day snow`, wait a minute, and move a pane.
5. `#weather night dense`, `#weather darkness.start`, `#weather stunned`, `#weather dying`; `#weather` alone gives the game's back.

## What it costs

`weather-load.sh`, 2026-12-24, on mains, a window with the keys; other tracks worked on the machine, so the card's share is rough.
"Today" was measured with `weather.fresh` off, in builds that still had it; clouds, snow and rain for today some minutes before the new one's.

| Weather | Processor, new / today | Card, new / today |
| --- | --- | --- |
| Day, clouds | 2.8 % / 4.3 % | 17.5 % / 14.5 % |
| Night, heavy rain | 5.9 % / 6.8 % | 14.5 % / 9.5 % |
| Day, snow | 5.8 % / 6.4 % | 10.0 % / 13.5 % |
| Sunset, clouds | 4.3 % / not measured | 11.3 % / not measured |

An earlier build, on a busy machine, took 31 % of the card in the rain and 24 % in the snow. Unseen, both cost nothing.
A picture takes the card 3 to 4.5 ms; `"costs": true` in a shot of `sky-sheet.mjs` tells which pass.

Latency (`pace.sh`, unofficial, 25 s a run, 1716 x 1056, on mains, in turns, 4 or 5 runs of each = 364 to 455 writes), server
write to the picture with the text, ms:

| | median | p90 | p95 | over 2.5 ms |
| --- | --- | --- | --- | --- |
| Flat map, day: today / lab before / lab now | 1.49 / 1.52 / 1.46 | 1.90 / 2.05 / 1.76 | 2.94 / 3.18 / 1.92 | 6.6 / 7.3 / 1.5 % |
| Flat map, heavy rain: the same | 1.45 / 1.51 / 1.47 | 1.78 / 1.96 / 1.72 | 2.40 / 2.61 / 1.83 | 4.4 / 5.5 / 1.1 % |
| Landscape, heavy rain: lab before / now | 1.49 / 1.50 | 1.92 / 1.74 | 2.56 / 1.84 | 5.3 / 0.7 % |
| Board, day: lab before / now | 1.52 / 1.50 | 2.43 / 1.73 | 3.11 / 1.85 | 9.2 / 0.0 % |

What it was: with each swap Mesa waits until the card is done with the picture before it. Text within some 1.5 ms after a picture of
the weather stood in `eglSwapBuffers` for 2 to 4 ms instead of 0.55. Today's app has that too; the lab's pictures are more, and seem to
take the card longer. The wait is off on Linux (`first` in platforms/linux/src/graphics.rs), on Intel's drivers, which have the option.
Not to blame: with the weather off the two builds are alike (p90 1.81 and 1.82); the two malloc heaps change nothing in today's build.
These numbers end where the picture is handed to the desktop: the card's own work on it is as long as before.

The text (`sky-sheet.mjs`): in the shots tried a word keeps at least 76 % of its contrast on the bare page, at the brightest moments too.

## Not done

- A light page background still has the web's engine.
- Not tried: on the battery in the app (only the lower quality in pictures), several screens, a whole evening of play.
- The official latency series.

## Next

- The owner's word on how strong the sunset, the storm and the dying are.
- `log.rs` `say` uses `eprintln!`, which ends the app when stderr cannot be written; it happened in a check, most likely with `/tmp` full.
