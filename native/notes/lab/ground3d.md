# The map in 3D: how to write a style

`lab.map.style`: `flat` (the web's renderer, untouched) or a look in `core/map3d/`: `land`, `board`, `parchment`. All runs on the
map's own thread; the window never waits for it. A style is one file that exports a `MakeStyle` (`style.ts`); `index.ts` has them by name.

**What a style does.** `setWorld(world)`: a new map. `prepare()`: some 5 ms of work at a time until true (the flat map shows meanwhile).
`draw(frame)`: into the picture that is bound, with a depth, cleared to the mist's colour; gives how many ms until it wants a frame of its
own accord (`Infinity`: none, `0`: at once). Frames for the camera, walking tokens, light and names are asked for by `styled.ts`. `dispose()`:
everything goes. When the ground is drawn call `frame.ground()` once: the way, the marks, the shown way to a room and the player's ring are laid on it (hidden by hills, seen faintly
through them). It takes a function that adds ribbons of your own. Tokens, names, arrows and the compass come on top by themselves.
A style that throws is dropped for the flat map and says why.

**The world** (`world.ts`, ~150 ms, made once a map). Coordinates are the map's: room (x, y) covers [x, x+1] x [y, y+1], +y north; heights in rooms.
The grid is `w x h` cells from `(x0, y0)`: `room` (index or -1), `kind` (terrain, also where no room is), `dist` (cells to the nearest room), `corner`
(heights, `heightAt(world, x, y)`). A room: `inside` (OUTSIDE, BUILDING, CAVE), `island`, `floor`, `side[r*4 + N S E W]` (`& 7`: WALL, OPEN, DOOR, HIDDEN,
CLIMB; `& NEXT`: it leads to the room beside). `links`: exits that lead elsewhere. Rooms of other layers (248) stand `LAYER_STEP` a layer up or down.
Another ground (a flat board)? Give `height` and `top` in the style: the mouse, camera, tokens, way and names follow them. `look`: its letters and colours for these.

**The camera** (`camera.ts`): `matrix` (uView), `eye`, `distance`, `scale` (CSS px a room), `bounds()` (what ground may be in the picture), `project`,
`groundAt`. The view stays the worker's; `src/map/render/renderer.ts` `Projection` is the seam. Right button or Shift turns, the compass turns it back.

**The way to a room, pins, the room pointed at** (`guide.ts`, for every style; data in the scene: `route`, `pins`, `spot`, notes/lab/search.md).
A style does nothing for them but `frame.ground()`: the thread and the ring are draped over the ground (`Style.height`, else the world's; other layers a
step up), faint behind what stands in front of them; pins and the goal are signs in the picture, over the land and under the characters.
So what a style draws after `frame.ground()` lies over the thread, and what has written no depth before it does not hide it. `drape(rooms, height)` gives the
triangles, for a style that wants a way of its own. To look: `"way": "Bag End"`, `"light": 0..1`, `"pins": 6`, `"spot": "Weapon Shop"` in look.mjs.

**What shows a room beside something** (`StyledRenderer.lens`, `Lens` in `core/map-guide.ts`): `rect` a room's square in the picture, `seen` the view that
has a place at a point of the picture (`Camera.aim`), `fit` rooms in a part of it. The room under a point: `projection.roomAt`. All follow the style's ground.
The right button: a drag turns, a click (under 4 px) is a room's card (`core/views/map.ts` `onTurn`).

**The light** (`light.ts`): `setLight(program, light, eye, you, distance)` and `LIGHT_GLSL`: `lit`, `misty`, `shown`. By the game's hour, moon and weather
(`core/map-light.ts`). `uOutside`: how much of the world under the sky is seen (1; less in a cave or house): fade rooms with `inside` 0 by it.
`HEIGHT_GLSL` is `heightAt` in a shader (`cornerTexture`, `gridOf`).

**Help** (`gl.ts`): `Program` (unknown uniforms are skipped), `Mesh` (indexed, instanced), `texture`, `Floats`; `sheet(n)` in `style.ts`. The app has only the
GL calls listed in `app/src/map.rs`, and the constants in `gl-shim.js`: add what you miss in both.

**See it in seconds, without the app**: `node native/tools/map3d/look.mjs <folder> <shots.json>` from the root: a list of
`{"name", "style", "at": "Prancing Pony" | "#123" | [x, y], "px": CSS px a room, "yaw", "tilt", "path", "sky": {"sun": 0..1 | -1, "day": 0..1, "weather", "place"}, "w", "h", "bench": frames}`.
Then in the app: `LAB='{"map":{"style":"board"}}' tools/lab-shot.sh` (steps `turn x y x y` for the right button). Tests: `tests/map3d.test.ts`.

**Rules of the house**: nothing on the GPU longer than some ms at a time (the text shares it); a picture where nothing moves asks for no frames.
