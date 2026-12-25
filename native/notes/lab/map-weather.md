# The weather on the map in 3D

The owner (2026-12-24): many will play without weather effects and still want to feel the weather in the map; there it is always on, and
gets more work than the rest. So the switch Weather is only the window behind the text. The map's light (`core/map-light.ts`) keeps the
game's hour, sun, moon and weather by itself, and hears lightning in the text (`line`, counted in `strikes`).

`core/map3d/land/weather/`, all of it on the map's thread, only for the Landscape:

| file | what |
|---|---|
| `state.ts` | what the land remembers: rain and snow sweep in over 7 s, wet ground dries, snow lies in about 45 s and thaws, a strike lights a spot. No GL: `tests/map-weather.test.ts` |
| `hollows.ts` | how high the mist stands in each cell: low land and water |
| `glsl.ts` | wet, puddles, shine, snow, the flash, mist; the moon's road and the stars in still water |
| `air.ts` | drops, rings and flakes near (from 10 px a room); as many as the pane is large |
| `veil.ts` | clouds and curtains of rain from afar, in a quarter of the dots, laid on by the land's own shaders |
| `index.ts` | `LandWeather`: what `land/index.ts` calls |

The owner has chosen (2026-12-24): rain and clouds as they are; mist thin about the player, dense farther away; snow a little darker and
bluer than white; a faint road of the moon (broken points, `glitter` in glsl.ts, from the water's own small waves: never
noise stretched across the light's way, which lies as a comb of stripes over a river; by how full the moon is; none when it is down
or new, or while the sun is up).

Rules: signs, names, arrows and tokens are drawn over all of it. Clouds are thin where you stand. Roads are trodden in the snow. Floors
under a roof are dry. The land has no seasons; snow is the game's weather.

**Frames.** The drops move 30 times a second, but the land under them is kept (`Stage.end(…, keep)`, with its depth) and only the air is
drawn on it: `Style.airy`, `Style.air(frame, depth)`. The kept land goes as soon as anything else changes (`stale`, `drawnWith` in
`styled.ts`). While the view moves nothing is kept; the drops are drawn in the land's own picture.
Fair weather with no mist or cloud asks for nothing of its own. On the battery: fewer drops, half the frames.

**Look at it**: `node native/tools/map3d/look.mjs <folder> <shots.json>` with `"sky": {"weather": …}`; `"rest": 3` measures 3 s at rest.
In the app: `tools/lab-mume.ts`, `sky "` rain, `sky *` snow, `sky ' =` fog.

**Cost** (2026-12-24, the app at 3456 x 2160, Iris Xe, mains, the card free, `tools/map3d/drag.sh land 3`, `SKY='"'` for heavy rain):

| turning (three seconds) / the wheel | pictures a second | behind the hand, median |
|---|---|---|
| near, fair | 61, 65, 65 / 63 | 12 to 14 / 18 ms |
| near, heavy rain | 65, 65, 65 / 63 | 13 to 15 / 19 to 21 ms |
| near, snow lying and falling | 65, 65, 65 / 64 | 13 to 14 / 19 ms |
| near, rain in dense fog | 65, 63, 63 / 63 | 13 to 16 / 22 ms |
| far (`ZOOM=-16`), fair | 58, 58, 53 / 48 | 18 to 20 / 31 ms |
| far, heavy rain | 57, 55, 52 / 42 | 18 to 21 / 37 ms |

At rest (look.mjs `rest`, the card's share of the time): near 18 % fair, 28 % rain, 27 % snow; middle 27, 44, 36 %; far 34, 49, 36 %.
A picture of only the drops takes 2 to 3 ms, one of the land 17 to 33.

**Mended after the review of 2026-12-25** (nature, weather, light): caves' roofs have the last light and the lightning; nothing that stands
where nobody has been is drawn (`RISEN` in `../index.ts`: also not in the shadows, nor smoke), a neighbour room's house comes up when one has been there;
`behind` meets the mist's plane at every height, or outlines are seen; what goes by height asks `vP.z / uLift`; the sea of mist is thin where it meets
the ground; mountains' shadows are drawn of the same ground that is seen (over 40 px a room); lakes in caves (`mere` in dusk/ground.ts).
In light.ts, for all looks: fog pales and dims the sun, and at sunrise and sunset the light goes out before it comes from the other side.
Full screen by `drag.sh`, the card free, fair weather by day: near 62, 65, 66 pictures a second and 62 with the wheel (before 62, 63, 65 and 62), middle
65, 66, 65 and 62 (66, 66, 64 and 62), far 65, 65, 64 and 60 (no quiet run of the build before). Measured since (look.mjs `bench`, a drawn picture's
time at 3456 x 2160 with the camera moving, two rounds, others at work on the machine): the moon's road costs nothing that is seen (13.5 ms with a full
moon, 13.6 with none), a cave with a lake 10.8 ms, one without 12.8. Heavy rain far out 16.0 to 16.4 ms (fair 14 to 14.7); near, over Bree, 18 to 22
with heavy rain, 17 to 22 with snow, 15.4 to 16.7 fair. Which part of the rain it is did not show: without the wet shine, or without what falls, it was 18 to 20.

**The same night, the lands in every weather** (12 places and 10 lands, in four weathers, dusk and dawn): snow by night is slate and not royal blue
(sky, moon and snow each gave their blue); the morning is rosy with cool shadows, the evening gold (light.ts, for all looks); a storm is a little lower
and colder than rain, but the wet darkens the ground less from far up, or the lands lose their colours there; names have a firmer dark round them on
white land (`Look.firm`); no pale clouds over a dark land; birds' shadows are small and faint.

**One sky.** Lightning after a told flash follows from the clock (`core/lightning.ts`): the maps and the sky behind the text each work out the same
flashes on their own thread, near ones for half a minute, weak ones for 75 s. Heavy rain alone has none. Dawn is whole when the day begins
(`map-light.ts`), as in the sky.
Measured 2026-12-25, before and after the glitter: a drawn picture at 3456 x 2160, lake under a full moon 13.8 and 13.7 to 13.8 ms, the ford at dusk 14.4
and 14.4. The sky behind the text (sky-sheet.mjs, scale 2, two rounds): clear 5.1, 3.3 and 3.5, 2.3 ms; heavy rain 3.4, 3.7 and 3.1, 2.5; full moon
4.0, 2.3 and 4.0, 3.3 (too uneven to tell).
