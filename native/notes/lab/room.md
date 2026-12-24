# Track room: the Room pane and the map's layers

## What

**The Room pane.** Who is in the room, from `Room.Chars`: foes first, then your group, then the others; equal mobs counted (`a citizen x4`).
Condition, position, whom they fight, what they ride. At the top the room's name, its terrain and the exits. Few there: cards. Many: rows; it
changes by itself. A click on a foe puts `kill Borin` in the input line, on another the name; never sent. Off until turned on.
No weapons in it (the owner, 2026-12-24).

**Map layers.** Shops, water, aggressive mobs, hidden doors, terrain and more lit over the map, several at once, from a button in the map's
settings. Near: room by room, slanting bands where layers overlap (the owner's choice). From afar: soft patches. What is not lit steps
back. A legend on the map: a click on a row puts that one out, the cross all. Kept in `lab.map.layers`. Flat and in 3D.

## Try it (`tools/lab-mume.ts`)

1. `#panes room on`, then `crowd`, `fight`, `crowd many`, `arrive`, `leave`. Click a name.
2. Drag the pane to a dock; give it a window of its own.
3. The map's cog, Layers: light Water, Shops and guilds, Hidden doors. Zoom out and in.
4. Put one out in the legend, then all with the cross.
5. Settings, Mapper: choose a style in 3D; the layers lie on its ground.

## How, for the other tracks

- `core/map-layers.ts` says which rooms a layer has. It goes to the renderer as plain data: `Renderer.setLayers(RoomLayers | null)`.
- In 3D `map3d/drape.ts` draws them, called by `styled.ts` in the `frame.ground()` step. **A style does nothing for it.** The cloth follows
  the world's heights, or the style's own `height`, read at the rooms' corners: a style with steps inside a room will see it cut the corners.
  Call `ground()` when your ground's depth is there and before houses and woods. What is in front lets the light through at 40%.
- `map-render/field.ts`: the shader and the squares, shared by flat and 3D. `light-grid.ts`: the squares, made in plain code.

## Cost, measured (this laptop, on mains, 1700 x 1100 px, median of 120 frames, `look.mjs` in a browser, not the app)

| | without | four layers |
|---|---|---|
| flat, near / far | 1.8 / 1.3 ms | 2.7 / 3.4 ms |
| 3D (`land`, the plain one), near / far | 4.4 / 6.4 ms | 6.4 / 12.3 ms |

- Lighting layers, and each change of floor with them lit: about 50 ms for one, 180 ms for four, 650 ms for all, once, on the map's thread
  (Node's numbers). The text does not wait, **but the map stands still that long**. The texture is 3 MB for four, 13 MB for all.
- Nothing lit: no program, no texture. The Room pane: 0.13 ms to sort 30 beings; the drawing of the pane is not measured by itself.

## Checked

Types; unit tests of web map and app; Rust tests; pictures flat, `land` and with a made-up `height`. `board` and `parchment` were still copies
of `land`, so their real looks are not tried. `tools/scenes.mjs`: all but `play` (season) and `settings` (new tab), as `lab.md` says.

## Not done

- Not tried against the real MUME: the `Room.Chars` traffic is the stand-in's, made from docs. mume.org could not be reached, so the flags'
  wording is not checked.
- The pane has no part in played runs. Light is told only as "dark", and whether one can ride there is not told.

## Next

1. Make the squares a slice at a time, or keep the last floors', so that stairs with layers lit do not hold the map up.
2. A real `Room.Chars` log, to set the flags right.
