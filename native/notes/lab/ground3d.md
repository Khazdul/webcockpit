# The map in 3D: how to write a style

`lab.map.style`: `flat` (the web's renderer, untouched) or a look in `core/map3d/`: `land`, `board`, `parchment`. All runs on the
map's own thread; the window never waits for it. A style is one file that exports a `MakeStyle` (`style.ts`); `index.ts` has them by name.

**What a style does.** `setWorld(world)`: a new map. `prepare()`: some 4 ms of work at a time, never more than 8, until true. The look that is shown goes on
living meanwhile (`Side` in `styled.ts`: one shown, one being made; 8 ms of work at a time), then a cross-fade of 320 ms. Long work is a generator (`slow.ts`:
`some(work, ms)`); `yield true` waits for something, as `until(() => program.done)`. Shaders: make every `Program` (gl.ts) at once and wait for `done`; a
thread of its own compiles them in the app (`Builder`, `app/src/map.rs`). One used before it is done holds the map up.
`draw(frame)`: into the picture that is bound, with a depth, cleared to the mist's colour; gives how many ms until it wants a frame of its
own accord (`Infinity`: none, `0`: at once). `frame.light` has the hour, the moon, the weather and what lives: `live` (1; less on the battery; 0 only in still pictures from the tools), `fair`, `wind`, `late` (0 dusk to 1 dawn). On the battery the frames are half as many (`StyledHost.mains`). Frames for the camera, walking tokens, light and names are asked for by `styled.ts`. `dispose()`:
everything goes. `airy` and `air(frame, depth)`: what falls or drifts before a land that stands still; at rest the land is kept and only this is drawn (notes/lab/map-weather.md). `frame.still`: a picture whose time stands. `rise(room, x, y)`: how much higher than the ground one walks there (a bridge). When the ground is drawn call `frame.ground()` once: the way, the marks, the shown way to a room and the player's ring are laid on it (hidden by hills, seen faintly
through them). It takes a function that adds ribbons of your own. Tokens, the ways out, the rooms' symbols (`symbols.ts`; `look.signs`: the style has its own), names, arrows and the compass come on top by themselves. After drawing in a picture of your own (shadows) call `frame.back()`.
A style that throws is dropped for the flat map and says why.

**The world** (`world.ts`, ~150 ms in slices, made once a map). Coordinates are the map's: room (x, y) covers [x, x+1] x [y, y+1], +y north; heights in rooms.
The grid is `w x h` cells from `(x0, y0)`: `room` (index or -1), `kind` (terrain, also where no room is), `dist` (cells to the nearest room), `corner`
(heights, `heightAt(world, x, y)`). A room: `inside` (OUTSIDE, BUILDING, CAVE), `island`, `floor`, `side[r*4 + N S E W]` (`& 7`: WALL, OPEN, DOOR, HIDDEN,
CLIMB; `& NEXT`: it leads to the room beside). `links`: exits that lead elsewhere. Rooms of other layers (248) stand `LAYER_STEP` a layer up or down in `floor` (the board's); in the Landscape all lie in one plane, see "What lies on top".
`Style.lift(scale)` raises the heights from afar (multiply yours by `cam.lift`), `tilt` is the slant there. Another ground (a flat board)? Give `height` and `top` in the style: the mouse, camera, tokens, way and names follow them. `look`: its letters and colours for these.

**The camera** (`camera.ts`): `matrix` (uView), `eye`, `distance`, `scale` (CSS px a room), `bounds()` (what ground may be in the picture), `project`,
`groundAt`. The view stays the worker's; `src/map/render/renderer.ts` `Projection` is the seam. Right button or Shift turns, the compass turns it back.

**The way to a room, pins, the room pointed at** (`guide.ts`, for every style; data in the scene: `route`, `pins`, `found`, `spot`, notes/lab/search.md).
A style does nothing for them but `frame.ground()`: the thread and the ring are draped over the ground (`Style.height`, else the world's; other layers a
step up), faint behind what stands in front of them; pins and the goal are signs in the picture, over the land and under the characters.
So what a style draws after `frame.ground()` lies over the thread, and what has written no depth before it does not hide it. `drape(rooms, height)` gives the
triangles, for a style that wants a way of its own. To look: `"way": "Bag End"`, `"light": 0..1`, `"pins": 6`, `"spot": "Weapon Shop"`, `"found": "herb:sage"` in look.mjs.

What a search found: a room of 15 px or more has its square lit on the ground (3 x 3 pieces, worked out per frame for what is in view),
a smaller one a dot that is always 20 px. All of 935 herbs, or 500 oaks near: 0 to 1 ms more a frame on Iris Xe.

**What shows a room beside something** (`StyledRenderer.lens`, `Lens` in `../src/map/guide.ts`): `rect` a room's square in the picture, `seen` the view that
has a place at a point of the picture (`Camera.aim`), `fit` rooms in a part of it. The room under a point: `projection.roomAt`. All follow the style's ground.
The right button: a drag turns, a click (under 4 px) opens the room's box (`core/views/map.ts` `onTurn`).

**The light** (`light.ts`): `setLight(program, light, eye, you, distance)` and `LIGHT_GLSL`: `lit`, `misty`, `shown`. By the game's hour, moon and weather
(`core/map-light.ts`). `uOutside`: how much of the world under the sky is seen (1; less in a cave or house): fade rooms with `inside` 0 by it.
`HEIGHT_GLSL` is `heightAt` in a shader (`cornerTexture`, `gridOf`).

**The room under the mouse**: `frame.over` (-1: none). **Names on dark ground**: `Style.look.dark(x, y)` says where, `look.pale` gives the letters used there.

**The hour on names**: `Style.look.tone()` is multiplied into the names, for a style whose ground is dimmer at night.

**Fog of war** (`frame.fog`, null when it is off; `core/fog/fog.ts` `FogNow`). A number a room, 0 nobody has been there, about 0.4 beside a seen room,
1 seen, in one picture over the whole map (R8, a cell a dot, smooth between them): `tex`, `grid` (x0, y0, w, h), `lift` (1: the fog is
gone, "Show all"; take the larger of the two). It is of the layer that is looked at. The number is eased: a room entered glides from 0.4 to 1 in about a
second, so what follows the number needs no clock of its own. Frames come by themselves while anything glides; ask for none.
- `misty` has it already: a style that uses `setLight` and `LIGHT_GLSL` is veiled with nothing to do.
- In a shader of your own (also a vertex shader): `UNSEEN_GLSL` and `setFog(program, frame.fog)` of `core/fog/unseen.ts`, texture unit 7. `unseen(p)`: 1 in the
  fog. `drawn(p, noise)`: for ink, 1 where it is drawn; give it the paper's fibres (0..1) and the ink runs out along them. Call `setFog` also when
  the fog is null. On the core's side: `frame.fog?.at(x, y)`.
- The parchment does so: ink, washes, caves and drawings by `drawn`, the bare sheet elsewhere; houses and trees rise with it.
- Names, arrows and the map's layers hide by themselves; the way, marks and the group open their rooms.

**Connections** (ways to other rooms than the one beside; Settings > Mapper): `off`, `near`, `all`, a choice for each kind of map (`lab.json`, `map.connections`; Flat and
Board begin with all, as they always were, Parchment and Landscape with near). `ties.ts` says which, the same for all: `Frame.ties`, where `share(a, b)` is how much of a
connection is drawn and `whole(a, b)` how much of it clearly from end to end (the character stands there, or the mouse rests on a room of it). Near is `NEAR_STEPS` = 5 by walking (a long way
is one step), fainter with each, and fainter still where there are more than some 20. They come and go over a third of a second.
- A landscape takes them in with `new Connections(gl, dress?)`, `make(world)` in getting ready, and between `f.cloth()` and `f.ground()` in the frame `draw(f)` (`connections.ts`). All of a map's
  (4 100) are made once and the card bends them; near ones are given anew only when `ties.turn` changes. A `Dress` is the colours; a pale thread in a dark one is seen by day, night, snow, rain, fog and in the
  rock (half of a line stands out by 3 to 5 of CIE lightness, a quarter of it by 5 to 10, like the grid's 7 to 9.5), so the ground's colour need not be known.
- Clear at both ends, the middle fainter the longer it is; a tip where it is one way; a short end that runs out where it goes to another layer; violet when hidden. In a crowd (the Old Forest) all are fainter.
  In the fog of war only when both rooms have been seen. None below 12 px a room.
- The board keeps its cords (`Board.strings`), the flat map MMapper's lines (`setConnections` in `../src/map/render/webgl.ts`; the web never calls it).
- How many near a character: half the rooms of Bree have 3 or fewer (at most 11), Moria 3 (14), Lórien 7 (40), the Old Forest 9 to 11, and 130 to 173 in its maze.
- Cost in that maze, the worst place (1400 x 900 at 2, charging): near 1.0 ms a frame, all 1.8, on 14.4; at 13 px a room all 2.0 on 15.9.

**Up and down** (`stairs.ts`, pure, for every style): `stairsOf(world)`: `all` and `at(room, 0 up | 1 down)`, each a `Way`: `what` (up: stair, ladder, cliff, bank,
tree; down: well, hatch, steps, pit, drop, mouth, trail; null on water), `made` (wood, stone, rock, earth), where (`x`, `y` 0..1 in the room, `size` x `HALF`), `hidden`,
`climb`, `sky`. Up is always the north-east corner and down the north-west one: leave them free (`onStairs`). It goes by `inside`, the terrain, the
land (atlas.ts), names, doors and the climb flag. 4810 ways in 4398 of the map's rooms, 669 hidden.
- `land/stairs.ts` has them as things: `new StairThings(gl, glsl)`, `make(world, under, skip, house?)`, `draw(seen)`; a landscape of another kind gives its own light and mist in `glsl`
  (`STANDS` in `land/index.ts`; the houses' stuffs and lamps are in it, `DUSK_GLSL`). A hole is a lid whose shader works out what one would see through it: the ground is not cut. Three shapes each, at most 400, 90 and 30 triangles.
- `stair-signs.ts`: the marks (an arrow up on a light round, down on a dark one, a ladder where one climbs, violet when hidden; the flat map has its own dot and cross), by themselves over every style from 21 px a room, until the stairs are seen
  themselves (84 to 104 px); where a roof, rock or trees lie over them also nearer: `Style.covers(way)`. `look.stairs: true`: the style shows them itself (Board, the parchment).
- Cost: not settled. Near 21.6 and 24.2 ms with them, 21.6 without; in Moria 17.2 and 18.5, 17.1 without (1716 x 1056; on battery, the second run beside tests and a build).

**The room grid** (`land/grid.ts`, `Frame.grid`, the switch "Room grid", on from the start). A ground takes it in like this:
- in its shader, after `LIGHT_GLSL`, `uCells` and `uGrid`: `${LINE_GLSL}` and `${GRID_GLSL}`; and as the very last thing, on the colour as the screen has it:
  `o = vec4(gridded(colour, vP.xy, d2.rg, lost), 1.0)`. `d2.rg`: noise that lies still on the ground; `lost`: how much of the ground is hidden there (`unseen`, the map's end).
- when it is drawn: `setGrid(setLines(program, light), f)`, with the light the program was given. Take away lines of its own.
- It goes last because that is what keeps it seen: `lined` (`land/line.ts`) makes the line so much darker than the finished colour, or lighter where the ground is dark, whatever
  made it so. Another tone map in the ground changes nothing. `line.ts` is for any other line that shall be as faint and as clear everywhere.
- Is it seen? `look.mjs` with `"lines": true` in a shot says how far the lines are from the ground, by kind of ground (CIE lightness): 7 to 9.5 is right.

**Help** (`gl.ts`): `Program` (unknown uniforms are skipped), `Mesh` (indexed, instanced), `texture`, `Floats`; `sheet(n)` in `style.ts`. The app has only the
GL calls listed in `app/src/map.rs`, and the constants in `gl-shim.js`: add what you miss in both.

**See it in seconds, without the app**: `node native/tools/map3d/look.mjs <folder> <shots.json>` from the root: a list of (`asked`: frames it wants in a second at rest)
`{"name", "style", "at": "Prancing Pony" | "#123" | [x, y], "px": CSS px a room, "yaw", "tilt", "path", "sky": {"sun": 0..1 | -1, "day": 0..1, "weather", "place"}, "w", "h", "bench": frames, "rest": seconds (what it costs when nothing is touched)}`.
Then in the app: `LAB='{"map":{"style":"board"}}' tools/lab-shot.sh` (steps `turn x y x y` for the right button). Tests: `tests/map3d.test.ts`.

**What a frame may cost** (full screen, 3456 x 2160, Iris Xe, the card free). While the view is turned, zoomed or dragged a picture has **13 ms**, to the finished picture:
60 a second, the hand at most two pictures ahead. `Pace` (`pace.ts`) keeps to it by drawing fewer dots (down to half as many each way, one step up again when there is room)
and 0.14 s after the last movement one picture comes with all of them. So what costs by the dot is paid with softness while it moves, and what costs by the triangle is not paid
by anything: see the three shapes below.
With all dots, medians, on a machine that was not quiet (read them against each other, not as limits): near, ground 12.4 ms, trees and houses 7.2, shadows 3.2, resolve 3.9,
mist 1.8, what is laid on the ground 1.8, names and tokens 1.3, life 1.2: 37 in all. Far: trees and houses 8.8, ground 6.6, the rest 3.5.
- Buildings and trees together: no more than they cost now, near and far. A finer house needs a plainer one from afar (its rooms under some 20 px).
- Weather in the air: 1 to 1.5 ms with all dots, and less while `frame.moving`.
- `Frame.moving`: the view is under the hand. Leave out or make cheaper what nobody misses for that moment, nothing that would be seen to jump. The sun's shadows are made
  at most every 0.15 s then, for a larger piece of land, and lean along as the heights change with the zoom.
- `Stage.begin(w, h, pw, ph)` draws in a part of its picture: no picture on the card is made anew when the number of dots changes. Do not keep or copy the land while it moves.
- Measure: `tools/map3d/drag.sh` (25 s; `ZOOM=-16`, `drag.sh flat`, `drag.sh land 10`) before and after, some runs of each in turns. Its last line says how much of the card
  others had. Over some 10 % the numbers are theirs: with two browsers of another agent drawing, every build falls to 0 to 40 pictures a second, the flat map too.

**Three shapes of everything** (`land/rank.ts`): full, plain, far. The choice is made there and nowhere else, block by block (16 x 16 rooms), by the CSS px a room has *there*:
in a slanting picture what is far off is plainer. Blocks out of the picture are skipped, and those that follow on each other with the same shape are one call.
- `STEPS`: below how many px a kind is plain, far, gone: `tree` 17 / 6.5 / never, `house` the same, `wall` 17 / 7 / never, `small` 17 / 11 / 5.5, `inside` 30 / 17 / 9. A kind may have steps of its own
  (`{ plain, far, none }`), a richer model a first step higher up; put it in the table, not in the drawing.
- `trio(full, plain?, far?)`: the shapes; one left out is the one before it. `joined(data, numbers a corner)`: an index, so the card works each corner out once. `Mesh.like(first)`:
  the three share one list of places.
- `blocks.seen(cam)` is the picture's blocks, `blocks.within(box, px)` a box's (the sun's). `seen.each(start, steps, share, draw, from?)` calls `draw(rank, first, n)`; `start` is that of
  `Grown.slowly` or any list that goes block by block. In the shadow give `from` = `PLAIN`: it is made of no more.
- **Budget, triangles:** far, 2 to 6 for a wall, 4 for a tree, 20 for a house; plain, 20 for a tree, 40 for a house. Everything in the picture under **600 000** at any zoom from 17 px a room down, and
  under a million above it, with every tree counted (`tests/rank.test.ts` counts; put your kinds in it). Before this the far view had 2.9 million, and as many in the shadow, most of them in walls some dots wide.
- The ground is one sheet for the whole picture (its heights are finer than a room: two sheets side by side would gape): whole-room pieces under 20 device px a room.
- Measured with it (full screen, card free, pictures a second while turning): 64 to 67 near and at 10, 13, 16 and 20 notches out, over 10 s too, 11 to 16 ms behind; the wheel 56 to 64. Before: 53 to 59 at 16
  notches, the wheel 40 to 45.
- Who measures does it through `native/tools/measure.sh <who> <command>`: it waits its turn, holds the mark and takes away only its own; `look.mjs` and `lab-shot.sh` wait for it by themselves.
- A far shape keeps what is seen from there: a roof's two slopes and colour, a light in a window at night, a crown's round light. No ends, undersides, frames, beams, stems.

**Rules of the house**: nothing on the GPU longer than some ms at a time (the text shares it); a picture where nothing moves asks for no frames.

## What lies on top

- **Another layer** (`land/layer.ts`; 248 rooms, 246 of them over or under a room of layer 0). The Landscape is one plane:
  token, ring, way, hits and names stand where the map has the room. The land steps back (`Light.outside`, by 0.78 under it, 0.5 over
  it, less at night: free; what lives there is dimmed by its light), and the layer's rooms lie in it as pits or as floors, drawn on the
  ground over whatever stands there (depth ALWAYS, written, so the ring and the way lie on them). Layer 0 keeps its names
  and signs at 0.45 (`Look.plane`). The slabs in the air and `STEP` are gone.
- **The player's arrows** (`Overlay.ways`): north, east, south, west where they are on the picture, up and down between
  them, on the sides where the stairs are (up north-east, down north-west). The room's own signs stand at the two other
  corners (`SignsMore.own`); its up and down signs are not drawn there, the arrows say it.
- **Names** give way (`Taken`): tokens, arrows and signs first, then the frame's own, then the map's by rank. A name has
  nine places close by and keeps the one it has as long as that is free by 2 px less than a new one must be; it goes home when its
  own place is free by 8 px, and glides. No place: it fades.
- **Tokens** beside each other make way when rooms are smaller than they are (`apart`): never the player's, never further
  than 0.7 of a token.
- **The grid from a house** (`faint` in `land/line.ts`): the land is dimmed there, so the line is 0.48 of what it is
  outdoors; before it took 63 % of the ground's light, outdoors 24 %.
- **Connections**: 16 pieces a short one, 32 a long one (8 and 28 before: bends showed as corners).

## Until a look stands

What a look reckons from the map alone is made without the card and kept on disk (`kept.ts`; in the app `app/src/shelf.rs`: `map/` in the system's own folder for
copies, `cache/map/` in `--dir` when it is given; some 43 MB, by the program's version and script and the map's sum; those of other versions and maps are removed when new ones are written).
- Each file has the version, its full name, its length and its sum in front. One that is not whole is removed and made again; a look that fails with what was kept
  is made once more without it (`anew`, styled.ts). Written to a name of its own and moved over; never more than 160 MB. Read on the map's thread, written on another.
- Kept: the world (`world.ts`), and of the Landscape `reckoned` (what grows, the houses, the trees in order), `cellsOf` and the noise.
- **What you add to these must be in what they give back**, and be a fact of the map: no hour, no weather, no setting. Else the second start is without it.
- `part('name')` (`slow.ts`) names what is being made. The app's log says how long each took ("map: land was made in ..."); look.mjs does with `"parts": true`.
- `node native/tools/map3d/ready.mjs land` makes it without a card: the time of each part, the longest piece, and a sum of all that the card is given. A change that is
  only for speed leaves that sum as it was. `KEPT=<folder>` twice: the second time from what was kept, and the sum must be the same.
- A shader that is waited for goes to the front of the line (`programSteps(..., true)`); before, the flat map's first picture waited behind the look's.
