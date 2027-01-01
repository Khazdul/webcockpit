# MUME Cockpit

A client for [MUME](https://mume.org), the free multiplayer text game.
Play in your browser with nothing to install, or get the app for Windows,
Mac and Linux.

<p align="center">
<img alt="The app: a walk through a village in the game text, and beside it the Character card, the group, the landscape map and the chats" src="docs/img/app.jpg" />
</p>

<p align="center">
<a href="docs/screenshots.md"><b>More screenshots</b></a>
</p>

## Play

| | |
|---|---|
| **In your browser** | [**mumecockpit.com**](https://mumecockpit.com/) |
| **Windows** 10 or 11 | [**Download and install, step by step**](https://mumecockpit.com/windows) |
| **Mac** with M1 or later, macOS 12 or later | [**Download and install, step by step**](https://mumecockpit.com/mac) |
| **Linux**, x86-64 | [**Download the AppImage**](https://github.com/Khazdul/webcockpit/releases/latest), make it executable and run it |

The app has a window of its own and can move panes to a second screen. On
a phone or tablet, the browser version is made for chat and light play.

## What you get

- **Panes around the game** for your character, spells, group, chats and
  live XP. Dock them, float them, and choose their look.
- **A map** that follows you as you move, and reads MMapper's files. The
  app draws it as [a landscape](#the-landscape-map).
- **MUME's sky and weather** in real time, over the whole client.
- **Triggers, aliases, macros and Lua scripts**, with useful scripts
  included. Imports profiles from TinTin++, Mudlet, JMC and Powwow.
- **Every session recorded:** replay it, cut it, and share it as a link
  or a file.
- **An optional account** that keeps your things in step between devices
  and between browser and app, encrypted so that the server
  [cannot read them](https://mumecockpit.com/privacy).
- **A direct connection.** The game goes straight between you and MUME.

## The landscape map

In the app the map is a painted landscape in 3D, with the game's hour and
weather over it. Turn it, lean it and zoom in on the roofs. Some places have a
map of their own.

| | |
|---|---|
| <img alt="A village by day" src="docs/img/land-village.jpg" /> | <img alt="The same village by night, with light in the windows" src="docs/img/land-village-night.jpg" /> |
| <img alt="Halls under a mountain, and a bridge over the deep" src="docs/img/land-halls.jpg" /> | <img alt="Houses round a court, above a river" src="docs/img/land-river.jpg" /> |

## For developers

The browser client is TypeScript. The app, in [`native/`](native/), is
Rust around the same core code. With [Node.js](https://nodejs.org) 24 or
newer:

```
git clone https://github.com/Khazdul/webcockpit.git
cd webcockpit
npm ci
npm run dev
```

Then open <http://localhost:5173>. More: [hosting it
yourself](docs/hosting.md).

Bug reports and ideas are welcome on
[GitHub Issues](https://github.com/Khazdul/webcockpit/issues).

## Thanks and licence

The map's files and tiles come from
[MMapper](https://github.com/MUME/MMapper), with tilesets by
[Octavia](https://github.com/octavia-mc/gefe-rik-mmapper-tileset) and
[Sunnyl75](https://github.com/Sunnyl75/Gray-s-Map-Tileset). The client
follows its older sibling, [MUME Cockpit for the
terminal](https://github.com/Khazdul/mumecockpit).

GPL-2.0-or-later: [`LICENSE`](LICENSE). Bundled fonts, libraries and map
assets: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

MUME Cockpit is a free hobby project, made by a player. It is an independent
client, not made or endorsed by MUME. If something here is yours and you want
it changed or taken away, write to <abuse@mumecockpit.com>.
