# Stage 109: from the desktop app to the web

Status: **Building** (2026-12-26). The owner chose the list and answered questions 2, 4, 5 and 6 the same day, as recommended;
1 and 7 are asked in the sessions they belong to, 3 follows the app until the owner says otherwise.

## Goal

What the desktop app got in 0.2.0 and a player will expect in the browser too:

1. A click on a room or a sign opens the room's box; hovering goes.
2. Names on the arrows at the map's edge; a press goes to a group member and follows them, also from the Group pane.
3. A home button on the map.
4. Weather, Character effects and Balloons as three independent switches.
5. The new search, with the way there.
6. Own notes and pins on rooms, in the account.

**Not**: the maps in 3D, the new sky, notices from the desktop, layers, fog of war, the Room pane, the app's
clearer flat map (its own names, calm mazes and so on). Nothing here walks for the player.

Read from: `native/notes/lab/{search,company,sky,flat}.md` and `native/core/` on `native/ready-020` (30af3454);
the box on `native/lab-roombox` (1b95a1a8), which is not in `ready-020`. The web at b277dde7.

## Before it starts

- **0.2.0 is on `main` first**, and the room's box after it. The seams in `src/map/` (`scene.ts` `route`, `pins`, `found`,
  `kept`, `spot`; `render/webgl.ts`; `worker/core.ts` `setOver`; `RoomNotes.note` with rows of one's own) come with that merge.
  Only session 1 can begin before.
- Stage 108 (`web/admin-desktop`) has ADR 0216 and migration 0013. This stage takes ADR 0217 to 0220 and needs no migration.
- **Worth a line in 0.2.0 before it is tagged** (the coordinator's call): `migrateWeather` in `src/settings/migrate.ts` keeps a
  stored `apart: true` (item 4). Without it a 0.2.0 that writes its settings drops the mark that a later app has set.

## What is shared, what is not

Shared code goes to `src/` and the app imports it from there; the web never imports from `native/`. Views are drawn twice:
the app on sheets of its own, the web in DOM over the canvas.

| Now in `native/core/` | To | Changes on the way |
|---|---|---|
| `map-find.ts` (436 lines, 25 tests) | `src/map/find.ts` | none: pure |
| `map-guide.ts` (573) | `src/map/guide.ts` | `Rect` and `OVER_MS` from neutral files; `Lens` stays an interface, the 3D one in the app |
| `map-company.ts` (207), `beacons.ts` (89) | `src/map/company.ts`, `beacons.ts` | the same |
| `map-box.ts` (95) | `src/map/room-info.ts` | needs the words and the order of the signs only |
| words, order and `badgesOf` of `map3d/badges.ts` | `src/map/signs.ts` | the drawing (pen, discs) stays in the app |
| `own-notes.ts` (141) | `src/map/own-notes.ts` | the shape of item 6 |
| `ui/pins.ts` (60) | `src/map/pins.ts` | none: SVG text |
| the way, pins and marks in `map-over.ts` (537) | `src/map/render/over.ts` | cut loose from the app's `FlatMap`, `Symbols`, `GroupNames`, which stay |

Not moved: `map-throw.ts`, `map-light.ts`, everything in `map3d/`, `views/` and `ui/` but the above. The file headers for code
derived from MMapper go along. The guide runs in the web's map worker as it does on the app's map thread; its messages
(`ToGuide`, `FromGuide`) become members of `MainToWorker` and `WorkerToMain`. A worker ignores what it does not know, so the app's build is not
tied to the web's.

---

## 1. The room's box

**Built.** A press and release within 4 px on the map opens a box beside the room under it: name, area, description, what is there,
exits with doors, climbs and water in words, each sign with what it stands for **and the map's note at the sign it is about** ("Herbs: sage"), how
far it is, the way as text with a copy button. The room gets an edge of light while the box is open. It closes by its x, Esc, a press
outside, or its room leaving the picture; a press on another room changes it. A drag still moves the map. Resting the pointer does nothing.

**On the web.** One look, the owner's pick for the flat map: as the game's text, in the theme's colours. The signs' pictures are
MMapper's own from `public/map/pixmaps/`. On the flat map a sign lies in its room's square, so what was hit is always the room: the app's hit test of
signs is not needed. The box replaces `MapHover` and keeps what is good in it: fixed in the cockpit, outside the pane where it must, inside the viewport.
Beside the room, never over it (`beside` in the app's `views/map-box.ts`, pure, can be shared).

- The canvas now begins a drag at the first pixel; it must wait for 4 px (8 for a finger).
- The pane gives the keys back to the input line at every mouse up. That stays: the box takes no keys. Esc closes it before it reaches the input.
- Touch screen on a computer, `?tablet=desktop`: a tap opens it; the long press goes. Two fingers still pinch.
- Phone and tablet in the game: see "Phone and tablet". The phone's lens has no box.
- A saved run in the player: the box, without the way and without notes. A shared run's lens: none, as now.

**Settings.** "Room info on hover" and "Hover text size" go from Settings. Their fields (`mapper.hover`, `mapper.hoverSize`) stay in the type and the
record untouched, as the app does; the box follows the game's text size.

**Tests.** Unit: `factsOf` over all 30 000 rooms (the app has it in `room-box.test.ts`), placing, click against drag. E2e: `map-notes`, `phone-map`, `map-tracking` have hover cases to rewrite.
**Size** M. **Risk** low; the focus is where it can go wrong.

## 2. Names at the edge, and following

**Built.** Who is outside the picture has a plate at the map's edge with an arrow, their colour and their name; short names when there is little room
("Bor", "Bof"). A press takes the map there and it goes with them. A sign at the top says "Following Borin" with an x. A press on a name in the Group pane does the same, once more
ends it. Also ended by the home button and by dragging the map. Left the group: said, 5 s, then home. Somewhere the map does not know: 20 s.
Oneself has a plate when the view is elsewhere.

**On the web.** Plates are DOM buttons over the canvas, moved with `transform` from the worker's `beacons` (at most each 30 ms, only on change). The renderer's arrows to
characters are off where there are plates (`SceneContext.pointers`, there already); a script's marks keep theirs.
In the Group pane the token opens the look picker, so the **name** is the button. Nothing extra is sent to the game.

- The map must be shown to follow; the name says so in its tooltip when it is not.
- Glides and the fade to a far place come from the guide; the fade is a second canvas over the first for 0.35 s, dropped when done. `prefers-reduced-motion`: at once.

**Settings.** None. **Tests.** `map-company.test.ts` (11) moves along; e2e with the fake server's group: plate, press, step, leave, Group pane.
**Size** M. **Risk** medium: the owner cannot try it now, so the app's table of cases in `notes/lab/company.md` is played through on the web too.
What is unknown without a real group stands there and holds here.

## 3. The home button

**Built.** A sight at the lower right of the map when the character is more than a quarter of the picture from its middle, or on another layer. A press glides back; zoom stays.
One's next step does it by itself, as now. It gives way for the box and the way's card.
**On the web** a 28 px button, 44 px on a touch device. No key: Ctrl+G is the browser's "find again". **Settings** none.
**Size** S, in the same session as 1. **Risk** low.

## 4. Three switches

**Built.** Settings, Weather: *Weather*, *Character effects* (stunned, incapacitated, dying), *Balloons*, none under another. The map has no weather on the web, so the first is the whole of the sky.
The six finer rows (Sky, Blue day sky, Precipitation, Lightning, Fog, Darkness) stay under Weather and are dimmed when it is off (question 4).

**The shape.** Today `weather.body` defaults to on and `balloons` may be on, but nothing shows while `enabled` is off. Reading them as independent would so turn effects on for everybody who
has turned the weather off. Therefore one mark is added:

```ts
interface WeatherSettings { enabled; sky; …; body; balloons; /** body and balloons stand by themselves. */ apart: true }
```

`migrateWeather`: a record without `apart` becomes `body: enabled && body`, `balloons: enabled && balloons`, `apart: true`. New players: as today's defaults, `apart: true`; on a phone, where the weather
starts off, `body` is off too, so that a new phone shows what it did.

- **No new `SETTINGS_VERSION`.** A higher one reads as "newer" in every released app and older tab, and their settings would stop following.
- **An older client reading it** (0.1.x, 0.2.0, an old tab) sees the same three fields and shows the same as long as the weather is on; with the weather off it shows nothing, as it always did.
- **An older client writing it** drops `apart`. The next new client folds the two under `enabled` again: with the weather on nothing is lost, with it off the two are off and must be turned on again. Rare, harmless, and gone when all
  are updated. (Two fields more, with values of their own, would lose the same.)
- **The web's settings and the app's are two items** (`desktop`, `phone` … and `native`) and do not follow each other today. "Shared" here is the meaning and the code, and that the app's choice follows
  **between the player's computers**. One choice for both clients would be another decision (not proposed: they look different).
- **An app built between this and session 7** shares `migrateWeather` but does not read the two. Its store is opened with `weatherApart: false`: it neither folds them nor sets the mark, and it takes
  the mark off the web's settings when it copies them at an account's first start. So its record still has no `apart` when session 7 comes (ADR 0217).
- **The app after 0.2.0** (session 7): it reads `body` and `balloons` from the settings instead of `weather.json`. Once, when the record has no `apart` and the account's settings have come, the pair in `weather.json` for that account is
  taken into the settings. The file is left for a downgrade and not read again. `weather-own.ts` and `weatherApart: false` go. **The mark is not enough to go by:** 0.2.0 copies the web's settings with their mark at an account's first start, so a folder first started with it after the web's
  release has a mark, and a pair that was never taken. Session 7 needs a note of its own in the folder that the pair has been taken, and a rule for a marked record in a folder with a pair and no note. With several computers the first to update decides; the next change anywhere wins.

**In the code.** `src/weather/hook.ts` loads the controller when any of the three is on; the controller gives the engine only what is on (`categoriesOf` with `enabled`), and with balloons alone it starts no engine, no worker, no sky: `geometry()`,
which the balloons need, must then come without the engine. `#weather` and its demo keep working on `enabled`. On a phone: Weather and Character effects; no balloons, as now.

**Tests.** Unit: a table of all records before and after, twice through an older `migrateWeather` (0.35's, frozen in the test); the golden tests of the body effects unchanged. E2e: each switch alone, and that balloons alone make no worker.
**Size** S to M. **Risk** medium for the settings, low else. Does not depend on 0.2.0: can be built first.

## 5. Search and the way there

**Built.** A magnifying glass at the map's upper left opens a field over the map: names, own notes, map notes, herbs, contents, areas, flags and doors at once, descriptions last; All, Names, Notes, Herbs, Text with a number each;
nearest first with "Near", "Far away". All hits are lit on the map. A row: a click lights its room, the pin sets the way, the ring marks it.
Enter shows the room, Enter again the way. The way is a glowing line, with a small card: the next step, steps left, copy, end. It shortens as one walks, is worked out anew off it, ends on arrival. **Nothing is sent to the game.**

**On the web.**

- The search runs in the map worker (10 to 45 ms; the first 80 ms, for its index). The text does not wait for it.
- The line, rings and pins are a new layer of the worker's renderer (`render/over.ts`). Signs are SVG, and a worker cannot turn SVG into a bitmap: the main thread bakes them and sends them, as it does the tokens (`tokenArt`, `tokenImage`).
- The field takes the keys while it is open and gives them back; Esc closes it. The app's machinery for keys on their way between its processes is not needed: here the focus is in the same page.
- Keys: `#map words`, `#map stop`, `#map note …` as in the app (`#map` does nothing on the web today). Ctrl+F: question 5.
- A pane under some 24 columns: the field fills the pane's top, the results lie over the pane's edge as a box in the cockpit.
- A saved run: no search, as in the app.
- The bundled script `mapsearch`: question 6. Its API (`mapSearch`, `mapPath`, `mapMark`) stays whatever is chosen: players' own scripts use it.

**Settings.** None: the glass shows while the pointer is over the map, on a touch device always. (The app has a switch for it.)
**Tests.** `map-find.test.ts` (25) and `map-guide.test.ts` move along; e2e: the words of the app's own check (sage, inn, note:sage), way, step off it, arrival, Esc, focus. Golden pictures of the layer. The map bench with a way of 300 rooms and 60 pins.
**Size** L: the largest of the views (the app's is 844 lines and a card file of 404). Two sessions. **Risk** medium: focus, small panes, both themes.

## 6. Own notes and pins

**Built.** In the room's box: a note (300 characters), one of eight pins, one of six colours. On the map as pins, in the box, in the search, and in the game's text as "My note:" after the exits line while Room notes is on.
**Settings.** One switch, "My pins": `mapper.pins`, a missing one is on, no new settings version (an older client that writes drops it: the pins show again).
Never in a saved or shared run, an export or a script's reach (a later wish, if any).

### The new kind: `mapNotes`

One item for the account, local key `notes`, sealed as every other kind: the server sees a size and a time, no more.

```ts
interface MapNotesItem {            // v: 1, gzip (`compress`), policy `merge`
  notes: OwnNote[];                 // sorted by uid
  gone: [uid: string, at: number][];// deleted ones
}
interface OwnNote {
  uid: string;                      // random, 16 bytes; from map-notes.json: a hash of the note
  at: number;                       // ms, last changed
  text: string; pin: string; color: number;
  server: number; hash: number; name: string; x: number; y: number; z: number;  // how the room is known
}
```

- **How a room is known** is the app's, tried on the real map: MUME's id, else name and description, else the name at that place. So a note finds its room in another map file, and in the other client.
- **One item, not one a note.** An account has 2000 items and 2 MB for all its small kinds together, and hundreds of notes would eat the first. One item costs a whole upload for each change: some KB for fifty notes.
- **Limits.** 300 characters, **1000 notes**, 1000 in `gone` (oldest out first). The worst case is under 450 KB as text and well under that packed; `itemMaxBytes` is 1 MB. At the limit the box says so. The server's limits are not changed.
- **Conflicts.** Merged by `uid`: the newest `at` wins, also between a change and a deletion. Two devices that wrote on the same room while apart keep **both** notes; the box shows both, the newest first, its pin on the map. No text is lost but the older version of one and the same note.
  A clock that is wrong can only win or lose for its own notes. (Built otherwise than first written here: ADR 0220.)
- **A pin this client does not know** is kept as it is and drawn as the plain one, so that a new pin needs no new `v`.
- **When it is sent.** As profiles and looks: some seconds after the change, in play too; and with the last push of a page that closes (`LAST_PUSH_KINDS`).
- **Without an account** the notes stay in the browser. Create account copies them, as `looks` (`COPIED` in `space/spaces.ts`). Logging in to an account that exists leaves them on the device, as today's looks.

### Old clients

- **0.35 and older tabs, app 0.1.x and 0.2.0** have no spec for the kind. Their engine keeps the blob unread, says nothing, ends `synced` and never writes or deletes it (`engine.ts` `readRemote`; ADR 0180's addendum: `character` came the same way, and was tested with the specs before it). After the update they read the blob they kept. To be tested again with 0.35's and 0.2.0's specs.
- **The worker first**: `SYNC_KINDS` and `SYNC_KINDS_OPEN`. An older worker answers 400 to the new kind. Site and worker are released together, the app after them. No flag, no migration: `item.kind` has no list in the database.
- **The database** gets a store (`DB_VERSION` 13). A tab of an older version beside a new one closes its connection and asks for a reload, as at every such step.
- Places that list kinds and must learn it: `notify.ts`, `runtime.ts`, `unsynced-words.ts`, `last-push.ts`, `local.ts`, the app's `KINDS` and its words in `cloud.ts`, About's "What is inside" and the privacy text. The admin page counts items without their kind.

### How the app's `map-notes.json` goes into it

In the app, a session of its own, after the web's release:

1. The app takes the shared store and **reads** the account's notes. `REAL` in `app/src/cloud.rs` is not touched: it writes nothing. This needs no word from the owner.
2. The file is taken in once, into the space that is open at the first start. Each note's `uid` is a hash of its room and words, so the same file on two computers, or taken in twice, gives no doubles. The file is not changed and not read again; a
   `map-notes.unread.json` is not touched. The file is one for the data folder, not for an account: with several accounts the first one gets it, and the app says where the notes went.
3. **On the owner's word, asked then**, `mapNotes` goes into `REAL`. Before that it is tried on a local service (`--cloud-write mapNotes`): two apps and a tab, the same room changed in both, one deleted, one offline. The app's daily copy of the account is taken before its first write, as always.

Between 1 and 3 the app shows the web's notes and keeps its own to itself; the player sees no error.

**Tests.** Unit: the spec (decode, newer, merge: commutative, associative, idempotent, with generated records), `cloud-sync-property` with the kind, the old specs, `findRoom` over the whole map, the import twice. The worker's tests for the kind. E2e with the local service: two browsers. **Size** L, two sessions on the web and one in the app. **Risk** the highest here: it is the player's own text. It is
new data, so nothing that exists can be harmed; the sync of the other kinds must be shown to be as it was.

---

## Phone and tablet

Both use the phone's layout in the game, where the map is a round lens: a tap steps its zoom, a drag moves it, a held finger resizes it (ADR 0136, 0137). A room is a few px there, and every gesture is taken. So in the lens nothing changes, but:

- **Now:** own pins and the way are drawn in the lens. Nothing is pressed.
- **A large map** (session 8): a page over the game with the whole flat map: one finger moves, two zoom, a tap opens the room's box as a sheet from below, with the glass, the home button and the plates at 44 px. The one map pane is moved into it, as the lens has it (one worker, one load). Opened from a fourth key on the lens; a press on a name in the Group strip opens it, following.
  The field uses the phone's own keyboard. While it is open the game's text is hidden, so a fight closes it (question 2).

Without session 8 a phone gets items 4 and the drawn pins and way only. A tablet with `?tablet=desktop` has the desktop's.

## Order of work

Each session ends tested and merged to `main`; a push or release is the owner's word each time. S, M and L are sizes beside each other.

| # | Session | Size | Needs |
|---|---|---|---|
| 1 | **Three switches** (web). ADR 0217 | S–M | nothing |
| 2 | **The shared core moves to `src/`**, nothing seen. The app's tests, scenes on Linux and `native.yml` on three systems green | M | 0.2.0 and the box on `main` |
| 3 | **The room's box and the home button.** ADR 0218 | M | 2 |
| 4 | **Names at the edge and following**, Group pane | M | 2; after 3 |
| 5a | **Search**: worker, field, results, marks; `mapsearch` | L | 3 |
| 5b | **The way**: line, card; small panes; bench. ADR 0219 | M | 5a |
| 6a | **Notes, the kind**: shape, store, sync, worker, old clients. ADR 0220 | M | 2 |
| 6b | **Notes, seen**: box, pins, text, search; About and privacy | M | 3, 5b, 6a |
| 7 | **The app** (started in `native/`): notes from the account, the file taken in, the switches from the settings | M | 6b released |
| 8 | **The large map on phone and tablet** | L | 6b; question 2 |

**A web release from `main`** also carries the count of the app's system (migration 0014) with its line on the privacy page; the owner has said yes to
those words (2026-12-26, `108-desktop-in-admin.md`). The release itself still needs the owner's own yes, when it is ready.

Releases I would make: after 4 (switches, box, following), after 5b (search), after 6b (notes), then the app, then the phone. Session 1 and 6a may each run beside another in a worktree of its own; 3, 4, 5 and 6b all change `src/panes/map.ts` and go one after the other.

Session 2 is where the app can be hurt: it moves files that the app's tracks work in. Do it on a day when no `native/` branch is open on the map, in one commit for each file moved, with no other change.

## Test guide

For the owner, on the dev server the session names. A minute or two each.

1. **Switches.** Settings, Weather. Turn the weather off: are the other two as you left them? Balloons alone, `#weather balloon`. Reload: the same?
2. **The move.** Nothing to try on the web. The app from `main`: search, a pin, follow.
3. **Box and home.** Click a room, a shop, a room with a herb: does it say which? Click another. Drag the map: no box. x, Esc, a click beside it. Then the sight at the lower right.
   *Wanted:* is it easy to read, does it lie in the way?
4. **Following.** With somebody in the group, if you can: drag the map away, press a name at the edge, press the name in the Group pane, the x. Else a film from the stand-in.
5. **Search and way.** The glass, `sage`, Herbs, point at rows, the pin. Walk the line, step off it, arrive. Make the pane small. *Wanted:* what is in the way, what is missed from Map search.
6. **Notes.** Click a room, write, choose a pin and a colour. Walk in: "My note:" in the text. Open another browser with the same account: is it there? Change it in both.
7. **App and web.** A note in each, seen in the other. Your old pins from the app: all there, none twice?
8. **Phone.** The new key on the lens, tap a room, search for an inn, follow somebody, turn the phone.

## What the owner must choose

Pictures come with the session it belongs to; nothing here stops session 1 or 2.

| | Question | I recommend |
|---|---|---|
| 1 | **The box's look** on the web | The app's flat one, already picked ("as the game's text"), in the theme's colours. Pictures in light and dark in session 3 |
| 2 | **Phone and tablet:** a large map, or only what the lens can show? And does a fight close it? | A large map, last. A fight closes it: the text matters more |
| 3 | **A plate at the edge:** whole name where there is room, as in the app | Yes |
| 4 | **The finer weather rows** (Sky, Fog …): keep them folded under Weather, or only three switches as in the app? | Keep: nobody loses what they have turned off |
| 5 | **Ctrl+F**, which is the browser's own search | Ours only while the pointer is over the map, as Comm has it over its pane; else the browser's |
| 6 | **The Map search pane** (`mapsearch`), on from the start for new players and placed in their layout | New players no longer get it; who has it on keeps it, and it can still be turned on |
| 7 | **The app writes notes to your account** (`REAL`) | Yes, but asked in session 7, when it has been tried on a local service |

### Answers

- 1 (2026-12-26): **the box's look is approved** from the pictures of session 3, **with the area's name** in it.
- 2 (2026-12-26): **yes, a large map on phone and tablet**, last; a fight closes it.
- 4 (2026-12-26): **the finer rows stay** under Weather, dimmed when it is off.
- 5 (2026-12-26): **Ctrl+F is ours only while the pointer is over the map**; else the browser's.
- 6 (2026-12-26): **new players no longer get the Map search pane**; who has it on keeps it, and it can be turned on.
- Delete account (asked after 6a; 2026-12-26): **the notes and pins stay on the device**, as profiles, scripts and runs do.

## Tasks

- [x] The plan
- [x] The owner's answers to 2, 4, 5 and 6
- [x] The owner's answer to 1
- [ ] The owner's answer to 7 (session 7)
- [x] Session 1, three switches (2026-12-26, `web/109-switches`): ADR 0217. Also: Sky off now draws no night gradient; `#weather balloon`
  flies with every switch off; an app built from this code leaves its record unmarked for session 7
- [x] Session 2, the shared core in `src/map/` (2026-12-26): `find`, `guide`, `company`, `beacons`, `room-info`, `signs`, `own-notes`, `pins`, `render/over`
  (`OverLayer`: `setMap`, `resize`, `setScene`, `draw(view)`; it asks for a sign's picture by its name); `Rect` and `OVER_MS` in `view.ts`. Nothing on the web
  imports them yet. The guide's messages are **not** in `MainToWorker` and `WorkerToMain`: `unmark` is there already, for a script's mark, with an `id`. Session 3 or 5a
  gives the guide's another name or an envelope.
- [x] Session 3, the room's box and the home button (2026-12-26, `web/109-box`): ADR 0218. The pictures for answer 1, among them the box with
  and without the area's name (the app's box has no area), are made by
  `WC_BOX_SHOTS=<folder> npx playwright test map-box -g pictures --project=chromium`. The map's worker grew from 102.8 to 129.6 kB (36.8 to 46.6 gzip):
  the guide's search, ways and following came along with the box
  - For 4 and 5a: the guide is wired (`src/map/worker/guided.ts`); `isForGuide` lists its messages. Following needs `company.outside` and
    `heard` set there. `found`, `way`, `company` and the rest reach `MapPane.onWorker` and fall through
  - For 5b: the foot's `.wc-rbox-acts` is where the button that draws the way goes, beside Copy
  - For 6b: the player's own note goes between `.wc-rbox-exits` and `.wc-rbox-foot`, its buttons in `.wc-rbox-acts`. In a saved run there
    is no foot. A note's field needs `data-wc-own-keys`, and Esc then goes to it and not to the box
- [x] Session 6a, the notes' kind (2026-12-26, `web/109-notes`): ADR 0220. Built: shape and merge (`src/map/map-notes.ts`), store and API
  (`map-notes-store.ts`), `DB_VERSION` 13, the sync kind, spaces, last push, the worker's two lists. Checked with 0.36.0
  merged in: the full unit and native suites, all of `tests/e2e-worker` with the new `notes-worker.spec.ts`, the cloud, sync and account e2e, the app's core built
  - **Changed against section 6** (why: the ADR): no `at` "read as now", a change is dated after what it replaces instead; the limits are no part of the merge;
    deletions are cut by number only, not after a year
  - **What 6b needs.** `new MapNotes({ openDb })`, one for the page. `set(roomKey, { text, pin, color }, uid?)` (null: at the limit, also `full`), `remove(uid)`, `all()`,
    `get(uid)`, `subscribe`, `unsaved`. Rooms: `forGuide()` goes in the guide's `own`, its `owned` into `placed()`, then `in(room)` gives the room's notes, the newest first.
    The guide places one note a room; `in` adds those that say the same room. Notes on one room made on different map files can escape that: better that the guide
    sends every note it finds, but the app's `OwnNotes.placed` takes the last of a room, so change the two together.
    An unknown pin comes to the guide as the plain one; the box must show and keep it. `mapper.pins`, About's "What is inside", and the privacy text are 6b's
  - **Delete account** hands the notes back to the device (the owner's answer): merged by uid with those the device has; the dialog and the message name them
  - **What session 7 needs.** `mapNotes` in `KINDS`, a word in `PLAIN`, `noteSynced` for it, and `onStored`'s list in `native/core/cloud.ts`. A note taken in from the file: `uid`
    a hash of its room and words, and a **fixed low `at`** (1, not the time of the import), so that a change or a deletion in the account wins over a second import.
- [x] Session 4, names at the edge and following (2026-12-26, `web/109-follow`): ADR 0218, addendum. Played through below. Pictures:
  `WC_FOLLOW_SHOTS=<folder> npx playwright test map-company -g pictures --project=chromium`. Also: the room's box fades its text where there is more
  - **What 5a needs.** The field and its results lie on the map: put their rectangles in `taken` in `MapPane.mateGround` and call `mates.laid()` when
    they come, go or change size; plates and sign then give way by themselves. A new thing over the canvas goes after `.wc-map-home` in the DOM or
    under it, not between it and `.wc-mates`. `found`, `sought` and the rest still fall through `onWorker`. A find that is pointed at while the map
    follows somebody comes back to them (`track` in the guide); the app has it so, and it is not tried on the web, since nothing asks for it yet
  - `tests/e2e/map-company.spec.ts` has a `World` that spreads a group over the real map through the login mock; `LoginMock.raw` is all that the page sent
- [ ] Sessions 5a, 5b, 6b, 7 and 8 as in the table

## Session 4, played through on the web (2026-12-26)

The app's table (`native/notes/lab/company.md`) against the login mock's group, in Chromium with a real mouse. "e2e" is `map-company.spec.ts`, "unit" is
`map-guided`, `map-company` or `map-company-pane.test.ts`.

| What | How it went | By |
| --- | --- | --- |
| A press on a plate, on a name in the Group pane, on the same name again, on the x, on one's own plate, on the round button | goes there; ends | e2e |
| From one to another | goes on to the other | e2e |
| A drag | ends it where it is; one's next step goes home | e2e |
| One walks oneself meanwhile | the map stays with them | e2e |
| They walk 6 rooms; are far off at once | with them | e2e |
| A place the map does not know, and out again; for 20 s; own step after 5 s | said, goes on; home; home | e2e |
| Removed, back in 1 s under another id | goes on, the name in the Group pane too | e2e |
| The group dissolved | "has left your group", 5 s, home | e2e |
| Ten in the group; Borin, Bofur, Bombur | "Bor", "Bof", "Bom"; nothing on anything else | e2e |
| A pony | no plate, its name is no button | e2e |
| The line cut while following | home at once, nobody "has left" | e2e |
| Map off and on, the one followed elsewhere in between | goes on, at the new place | e2e |
| Four and ten; floating large and small, borderless, docked low and high; box open; the pane's buttons shown; dark and light | nothing lies on anything else, everything takes its own press (light: the two floating ones) | e2e |
| `prefers-reduced-motion` | there at once, no fade | e2e |
| `?tablet=desktop`, a finger | 44 px, a tap follows | e2e |
| A saved run in the player | arrows as before, names are text | e2e |
| A script's mark with focus | takes the view, the following ends | unit |
| What the game got | not one byte from the presses, the following and its ends | e2e |

**Not on the web:** `#map follow`, Ctrl+G, looks, fog of war, a window or full screen of the map's own, search, the way's card. **Not tried:** a real
group in MUME; the one followed riding; a fight, a stun or a death meanwhile; the light in a house or underground; logging in again and following;
another map file loaded while following (the guide ends it); a real tablet; Firefox and Safari beyond what the e2e projects run. What a member's
place is when they are linkless or shape-changed is as unknown as in the app.
