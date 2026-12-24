# Track `land`: the map in 3D, and the landscape

What it does. The map as a land one looks down on (`core/map3d/`, ground: `ground3d.md`): mountains, woods by region (Lórien golden,
Mirkwood dark, pines on the heights), rivers that run where the map says, roads, towns with a house a room, larger buildings open from
above, sun, moon, weather, the player's lantern. The game's hour and weather give the light. Unmapped land is a sea of mist.
As a map: the ways out as arrows round the token (gold; brown a door, violet a hidden one, blue up and down), symbols from the tileset
on discs by kind (blue water, brown shop, red danger, violet guild, green stable and coach): below 74 CSS px a room one a room and only
the important ones, all from there on or under the mouse. Caves are low rock from outside, cut open and lit when one is in one; in a cave or a house
the world outside darkens (`uOutside`). From afar the heights grow up to 2.7 times (`Style.lift`) and the great names show.

Try it:
1. Settings, Mapper, Map: "Landscape" (some seconds the first time; the flat map shows meanwhile).
2. Walk; wheel from a house to all of Middle-earth; drag to pan.
3. Right button (or Shift) and drag: turn and tilt. The compass, bottom right: north again.
4. Go into the inn in Bree, and into a cave. Come back at dusk and at night.
5. Zoomed out: hover a room for its symbols.

Cost (Iris Xe, mains, some other work on the machine, `tools/map3d/look.mjs` with `bench`, from call to finished picture, median):
pane 1700x1100: 5 ms at 44 px a room, 8 at 20 (12 tilted low), 11 at 8, 19 for the whole land. Full screen 3456x2160: 12, 24, 26, 24 ms (with
the machine fully busy with builds up to 43); there the land is drawn with 4.4 million dots at most and made larger, names and tokens sharp. A still picture: no
frames; with water in it 12 a second. Getting ready: 2 to 5 s in the
tool's browser, in some 250 steps, most of them a few ms, **but one of 1.7 to 2 s** (the ground's shaders are compiled, `Baked`) and one of 0.3 to 0.4 (the
look's own shaders): the map's thread stands still then, so the flat map does not move. Not measured in the app. Memory on the card by reckoning:
about 130 MB, all let go when the look is left.

Checked: types, unit tests (`tests/map3d.test.ts`), the web's map tests, the app on the stand-in's world (walking, wheel, turning, compass, a shop entered).
`tools/scenes.mjs`: `play` differs as it did before this track, `settings` by the Notices tab.

Not done, or not looked at:
- The long steps above: smaller shaders, or compiled one a step.
- Rooms on other layers (248) are hidden below the ground or plain slabs above it.
- Latency of the text while the ground is painted is not measured; nor frame times in the app's own window.
- The way, pins, layers, fog and names are looked at over this ground in the tool's pictures, not in the app; a script's marks and a group's tokens in neither.
- Decided by the owner (24 Dec): colours A (natural) drawn a bit towards B (dark); caves from outside as low stone with a dark mouth.
- A room with more than three symbols shows three. Trails and notes of the flat map (no ride, sundeath) are not shown.
- The great names find their places by room names; a map with other names has fewer.

Next: bridges where a road crosses water; boats, smoke from chimneys; fires in caves that flicker; keep the painted
ground on disk so that it is there at once.
