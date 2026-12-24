# The sky

The weather behind the whole client, drawn by the graphics card (`core/sky2/`). How a pass is written: `ground-sky.md`.

## What it does

- **Sky and clouds**: clouds with a body, in layers that drift, build up and clear, lit by where the sun or the moon stands. Sunrise
  violet, then rays through the clouds, then blue; sunset gold, orange, dusk. The rays make the iron and the glass gleam where they cross it.
  Stars that twinkle, the Milky Way, the moon in its phase.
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

Latency (`pace.sh`, unofficial, heavy rain, 24 s): median 1.44 ms new, 1.58 and 1.36 today; p90 2.11 against 1.95 and 1.85.
Five more runs of the new one alone, 14 s each: medians 1.47 to 1.71, p90 1.92 to 3.10, single ones up to 12.6. No difference in the median can
be told; the slowest tenth may be a little slower and has to be measured in the official way on a quiet machine.

The text (`sky-sheet.mjs`): in the shots tried a word keeps at least 76 % of its contrast on the bare page, at the brightest moments too.

## Not done

- A light page background still has the web's engine.
- Not tried: on the battery in the app (only the lower quality in pictures), several screens, a whole evening of play.
- The official latency series.

## Next

- The owner's word on how strong the sunset, the storm and the dying are.
- `log.rs` `say` uses `eprintln!`, which ends the app when stderr cannot be written; it happened in a check, most likely with `/tmp` full.
