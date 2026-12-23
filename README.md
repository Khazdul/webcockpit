# MUME Cockpit

A client for [MUME](https://mume.org), the free multiplayer text game set
in Tolkien's Middle-earth. Play in your browser with nothing to install,
or get the app for Windows, Mac and Linux. It is the same Cockpit in both:
the map, your character, your group and your chats around the game's text.

<p align="center">
<img alt="A fight on Hill Road in Bree: the game text and the right dock with the Character card, Group, the map and Comm" src="docs/img/hero.jpg" />
</p>

## Play

| | |
|---|---|
| **In your browser** | [**mumecockpit.com**](https://mumecockpit.com/) |
| **Windows** 10 or 11 | [**Download and install, step by step**](https://mumecockpit.com/windows) |
| **Mac** with Apple's processor (M1 or later), macOS 12 or later | [**Download and install, step by step**](https://mumecockpit.com/mac) |
| **Linux**, x86-64 | [**Download the AppImage**](https://github.com/Khazdul/webcockpit/releases/latest), make it executable and run it |

New to it? [▶ Watch the demo on YouTube](https://youtu.be/tzQQyqaQVZc).

**Which one?** Try the browser first: it is one click away. The app has a
window of its own, can move panes out into windows of their own, for
example to a second screen, and updates itself when you say so. Sharing
a run and the Community are on the website; the app takes you there. With
a free account your profiles, scripts, settings, characters and saved
runs follow you between the browser and the app.

**On a phone or tablet** you can log in, chat and play lightly in the
browser, with a layout made for the thumb. Real play needs a computer.

<div align="center">
<img width="190" alt="A fight on a phone" src="docs/img/phone-game.jpg" />
<img width="190" alt="A chat on a phone" src="docs/img/phone-chat.jpg" />
<img width="190" alt="The Character card on a phone" src="docs/img/phone-character.jpg" />
</div>

## At a glance

- **Your character, spells, group, chats and live XP** in panes around
  the game. Dock them on any side or let them float.
- **A map** that follows you as you move. It comes with one, and reads
  MMapper's files.
- **MUME's sky and weather in real time:** sun and moon on the game
  clock, rain, fog, lightning and snow.
- **Straight to MUME.** Nothing of ours stands between you and the game,
  and nobody in between sees your password.
- **Every session recorded:** replay it, cut and annotate it, and share
  it as a link or a file.
- **Triggers, aliases, macros and scripts.** Bring your profile from
  TinTin++, Mudlet, JMC or Powwow.
- **An optional account** keeps everything in step between devices,
  encrypted so that the server cannot read it.

## What's in the box

**Start page.** MUME's sky by the game clock, even before you connect:
the sun and moon cross it, clouds drift, stars come out at night and the
season brings its weather. Everything on it can be reached from the
keyboard.

**Connection.** The browser talks to `wss://mume.org/ws-play/`
directly, with full GMCP and a keep-alive that shows your round-trip
time. Nobody in between sees your password. MUME's links in the game
text can be clicked.

**Panes and docks.** Character, Spells, Group, Communication, Map and
the live Statistics of the run. A new player starts with Character,
Group, Map and Comm docked down the right side. A dock is one unit with
its own look: three themes (engraved Iron, leather Braid and Light),
a colour, a border and a glass, themed or clear background. Dock panes
on any side, in several columns or rows, or let them float over the
game with their own colour, frame and glass. Default brings the first
layout back, and up to three layouts of your own are saved by name.

**Character.** A card with your portrait and level, your vitals, mood,
position and OB, DB, PB and armour, your spells and charmies as small
stones, and tabs for stats and lore.

**Comm and Statistics.** Comm is a conversation pane: the public
channels you pick, your group, and one chat per person, with search and
a reply line. Statistics follows the run live: each kill rated against
your recent ones, XP per hour and XP to the next level.

<div align="center">
<img width="400" alt="The Character pane" src="docs/img/character-pane.jpg" />
<img width="400" alt="The Comm pane with a chat" src="docs/img/comm-pane.jpg" />
</div>

**Menu bar.** At the right end of the input line: the game clock, then
Profile, Scripts, Panes, Settings, Fullscreen and Exit. They open while
you keep playing, and each has a command (`#profile`, `#settings` and so
on) that a macro can bind.

**Appearance.** Fifteen bundled monospace fonts, font size, padding,
the ANSI palette and the cursor, and the docks' look in Settings →
Docks. Changes apply immediately.

<div align="center">
<img width="400" alt="Start page at sunrise" src="docs/img/startpage.jpg" />
<img width="400" alt="The Paper background with the docks in Light and Settings open on Docks" src="docs/img/appearance.jpg" />
</div>

**Profiles.** Actions, aliases, highlights, macros, substitutes, gags,
variables and tickers in tt++ syntax. Edit them in a form or as text
with syntax highlighting; both edit the same profile. Import reads
TinTin++, JMC, Powwow and Mudlet profiles.

**Lua scripts.** Scripts in Lua 5.4 run beside the profile, in a
sandbox, with an API for triggers, aliases, keys, timers, GMCP, the map
and panes of their own. The editor completes names and marks errors,
and a manual is built in.

**Bundled scripts.** Ready to turn on: an almanac of MUME's seasons,
moon and events; a port key manager; map search like MMapper's Find
Rooms; shorter, colour-coded mob and movement lines; a mercenary
tracker; and a coin looter.

<div align="center">
<img width="400" alt="The Scripts window with the mercenary tracker" src="docs/img/scripts.jpg" />
<img width="400" alt="The Lua editor with Find open and the help for a call being typed" src="docs/img/lua-editor.jpg" />
</div>

**Map.** A map pane that reads MMapper `.mm2` files, draws MMapper's
tiles and follows you as you move. A default map is bundled, and you
can import your own. Five tilesets to choose from.

**Weather effects.** Sky, rain, snow, fog and lightning over the whole
client, driven by the game's GMCP, and balloons that carry your kills,
level-ups, achievements and deaths across the sky. Settings picks what
to show. The drawing runs in a worker, so text and keys are never
slowed.

<div align="center">
<img width="400" alt="The Map pane in Bree" src="docs/img/map.jpg" />
<img width="400" alt="A clear night over the map" src="docs/img/weather-night.jpg" />
<img width="400" alt="Lightning in heavy rain" src="docs/img/weather-lightning.jpg" />
<img width="400" alt="Balloons on a clear day" src="docs/img/weather-balloons.jpg" />
</div>

**Runs.** Every login starts a run, recorded on your computer. History
keeps them in three tabs: Sessions, with a log player that replays the
whole screen; Spotlights, your kills, deaths, level-ups and
achievements as cards that play; and the Diary, which tells your
characters' deeds as a book. Runs older than 14 days are pruned unless
you save them.

**Characters.** With an account, the start page's Characters keeps a
card for each character you play while logged in: the stats as the game
gave them (base, rerolled, trained, age and current), age and its
phase, purse, citizenship, where it last was and rented, a timeline of
levels, rerolls and rents, your notes, and its portrait, chosen on its
own page. It is a snapshot, never live, and synced encrypted like the
rest.

**Sharing.** Cut spans from a run, write comments to narrate it, and
export plain text or a self-contained HTML replay. With an account,
Share makes the run a link anyone can watch, or lists it in the Hall of
Fame.

**Accounts and the Community.** An account is optional. It keeps
profiles, scripts, settings, characters and saved runs in step between devices,
encrypted in the browser with a key that only your password or recovery
code unlocks. The Community page lists the shared logs, with stars and
comments. What the server keeps is on the
[privacy page](https://mumecockpit.com/privacy).

<div align="center">
<img width="400" alt="The Spotlights wall" src="docs/img/spotlights.jpg" />
<img width="400" alt="A shared run on its watch page" src="docs/img/shared-run.jpg" />
</div>

## Under the hood

The browser client is a static web page in TypeScript that connects
straight to MUME over a secure WebSocket (`wss://mume.org/ws-play/`). A
small Cloudflare backend beside it handles accounts, sync and shared runs,
never the game. Scripts are Lua 5.4 in a sandbox. The app, in
[`native/`](native/), is written in Rust: it draws its own window and
shares the client's core code in [`src/`](src/).

To run the browser client locally you need [Node.js](https://nodejs.org)
24 or newer:

```
git clone https://github.com/Khazdul/webcockpit.git
cd webcockpit
npm ci
npm run dev
```

Then open <http://localhost:5173>. Hosting it yourself, serving it under
a subpath and reaching the dev server over Tailscale are described in
[`docs/hosting.md`](docs/hosting.md).

## Documentation

- [`intent.md`](intent.md): goals, non-goals and users.
- [`spec.md`](spec.md): architecture, features and the stage plan.
- [`docs/decisions/`](docs/decisions/): ADRs for design decisions.
- [`progress.md`](progress.md): stage status and development log.
- [`native/`](native/): the app, with its own intent, spec and progress.

## Status

In daily use and under active development, with frequent releases.
Bug reports and feature requests are welcome on
[GitHub Issues](https://github.com/Khazdul/webcockpit/issues).

## Related

- [MUME](https://mume.org): the game. Free, no subscription.
- [MUME Cockpit for the terminal][cockpit]: the client this one follows,
  built on TinTin++ and tmux.
- [MMapper](https://github.com/MUME/MMapper): the mapper whose map
  files and tiles the Map pane uses.
- The tilesets: Shimrod's for MUME MMapper (and Desert, made from it),
  [Gefe & Rik](https://github.com/octavia-mc/gefe-rik-mmapper-tileset)
  by Octavia and [Gray's Map](https://github.com/Sunnyl75/Gray-s-Map-Tileset)
  by Sunnyl75.

## License

GPL-2.0-or-later, the same licence as MMapper, so code can move both
ways. See [`LICENSE`](LICENSE) and, for bundled fonts, libraries and
map assets, [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

[cockpit]: https://github.com/Khazdul/mumecockpit
