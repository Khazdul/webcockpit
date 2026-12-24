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

Cost (Iris Xe, mains, other builds running, `tools/map3d/look.mjs` with `bench`, the time from call to finished picture, median):
pane 1700x1100: 5 ms at 44 px a room, 8 to 13 at 20, 12 at 8, 23 for the whole land. Full screen 3456x2160: 14, 27, 31, 25 ms; there the land is
drawn with 4.4 million dots at most and made larger, names and tokens sharp. The first frame at a new place also makes the shadows. A still picture: no
frames; with water in it 12 a second. Getting ready: some 250 steps of a few ms (2 to 7 s, more on a busy machine). Memory on the card by reckoning:
about 130 MB, all let go when the look is left.

Checked: types, unit tests (`tests/map3d.test.ts`), the web's map tests, the app on the stand-in's world (walking, wheel, turning, compass, a shop entered).
`tools/scenes.mjs`: `play` differs as it did before this track, `settings` by the Notices tab.

Not done, or not looked at:
- Rooms on other layers (248) are hidden below the ground or plain slabs above it.
- Latency of the text while the ground is painted is not measured; nor frame times in the app's own window.
- A script's marks, a group's tokens and the hover box in the app are not looked at in this look.
- The colours are direction A (natural) a little towards B (dark); the owner has not answered on 08-a/b/c, 13 or 14.
- A room with more than three symbols shows three. Trails and notes of the flat map (no ride, sundeath) are not shown.
- The colour of the great names' places is by room names; a map with other names has fewer.

Next: the owner's choice of direction; bridges where a road crosses water; boats, smoke from chimneys; fires in caves that flicker; keep the painted
ground on disk so that it is there at once.
