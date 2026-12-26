# 0218 — The room's box and the way home

- Status: Accepted (2026-12-26), stage 109, session 3. The box's look waits for the owner's word on the pictures.
- Context: the desktop app opens a box beside a room that is pressed; the web had a hover box after 3 s of rest (ADR 0077).
- Replaces: ADR 0077 §A (the hover box) and the hover part of 0080. The room notes in the text stay as they are.

## Decision

1. **A press opens it.** Press and release within 4 px (a finger: 8) on the canvas, or on a borderless pane's title grip where that
   lies over the canvas. A drag begins past that distance. Resting the pointer and holding a finger do nothing.
2. **The guide runs beside the core in the map's worker** (`src/map/worker/guided.ts`), as in the app. The web asks it for `box`,
   `boxFree`, `unbox`, `home` and `calm`. Search, ways, pins and following are there but not asked for; no plates are worked out,
   since `company.outside` is not set.
3. **No message is both the core's and the guide's.** The guide's `unmark` is `unseek`, and `isForGuide` is the one list of what is
   the guide's. `unmark {id}` is a script's own mark. The app gave every `unmark` to the guide, so a script's did nothing there:
   mended, with a test (`native/tests/map-thread.test.ts`). A type test keeps the two sets apart.
4. **The page draws the box** (`src/panes/room-box.ts`) as DOM in the theme's colours, `position: fixed` in the cockpit. The placing
   is shared with the app (`src/map/beside.ts`). While the map moves it is one `transform` a message; the window is measured only when
   the box opens or the panes are laid out.
5. **It never takes the focus or a key but Esc,** which it takes on the window before the line hears it. Where a field or popup has
   keys of its own, that closes first. The log player leaves Esc to an open box.
6. **The edge of light is in the scene** (`Scene.open`), drawn under the tokens.
7. **`calm`**: with `prefers-reduced-motion` the view is there at once and nothing fades. Else a way home from far away fades over
   from a copy of the canvas (`leap`, 350 ms).
8. **`mapper.hover` and `mapper.hoverSize` stay** in the type and the record, untouched; the web's Settings no longer show them.
9. **Where it is not:** the phone's lens and a shared run's lens. A saved run has the box without the way.
10. **The signs are MMapper's own pictures,** cropped in CSS (`sign-pictures.ts`). A replay that lacks one shows the word alone.

## Addendum: names at the edge, and following (session 4, 2026-12-26)

It is the same guide, the same page and the same rules, so it has no ADR of its own.

1. **Plates are the page's** (`src/panes/map-company.ts`): buttons over the canvas, moved by `transform`. The worker tells who is outside
   at most every 30 ms and only on a change; where the plates stand is `src/map/beacons.ts`, as in the app. The page measures nothing while the
   map moves: places come from the last layout, text widths from a canvas, once a name. With nobody outside there is no element.
2. **The page says that it has them** (`plates {on}`): only then does the worker work out who is outside, and only then are the renderer's
   arrows to characters off. A script's marks keep theirs.
3. **The lens (a phone's, a shared run's) and a saved run keep the arrows**, and names in the Group pane are not pressed there. For the
   lens the plan says so; for the player it says nothing, and today's way is kept. (The app has plates in a played run.)
4. **Following and a script's mark both want the view.** The last one asked for has it: a mark with focus ends the following, and
   following takes the view from the mark. Else each would pull it back.
5. **Between the panes** there is one `MapFollow` (`src/map/following.ts`): the Map pane says whom its worker follows and whether it is
   shown, the Group pane asks. Only the live app on a desktop layout has one.
6. **The name is the button, the token keeps the look picker.** While the map is not shown the name is text and its tooltip says why.
   Who is followed has a sight among the icons. Only players: animals and hirelings are known in one's own room alone.
7. **A borderless floating pane's grip lies over the top row.** A press there that moves nothing goes to what lies under it, in both
   panes (`src/panes/grip-press.ts`).
8. **Hiding the map ends nothing**, as in the app. When the worker begins to hear again it is told the whole group (`GroupTable.told`).
9. **Room is kept for what lies on the map:** the pane's top row and its edges, the way home (also while it is away), the room's box and
   the sign. A plate with no room is not shown. The sign gives way to the box, and is not shown when there is no place.

## What it costs the text

Nothing on the text path: the box works on presses and on the worker's messages. The worker hands each message to the guide too,
which without an open box only compares where the view stands after a frame.
