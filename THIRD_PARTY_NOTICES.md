# Third-party notices

WebCockpit is GPL-2.0-or-later (ADR 0027). It ships the following
third-party material, each under its own GPL-compatible licence, except
the bundled map data (`public/map/arda.mm2`), which has no licence, and
the alternative map tilesets (`public/map/tilesets/`), which come with
their author's own terms (see "Map assets"), and the token library
(`public/tokens/`), which is used by the creator's permission (see
"Character tokens").

## MMapper-derived code

Parts of the map are derived from **MMapper** 26.06.0
(https://github.com/MUME/MMapper), Copyright (C) 2019-2026 The MMapper
Authors, licensed under the GNU General Public License, version 2 or (at
your option) any later version. No MMapper source file is included as is.
The files below are new TypeScript (and GLSL ES 3.00) written for
WebCockpit on 2026-09-28 that translate MMapper's C++ and GLSL algorithms,
formulas and constants. Each carries MMapper's copyright notice and a
modification notice in its header. General changes: C++/Qt/OpenGL
rewritten as TypeScript/WebGL2 running in a Web Worker; read-only (no
map editing); no Qt types; data kept in typed arrays.

| WebCockpit file | Derived from (MMapper `src/`) | Changes |
|---|---|---|
| `src/map/mm2.ts` | `mapstorage/mapstorage.cpp`, `map/WorldBuilder.cpp` (sanitize) | Reader for schema 17–42 only; keeps notes and contents as strings; typed-array output |
| `src/map/mm2-write.ts` | inverse of the `.mm2` format above | Writer for tests and replay subsets |
| `src/map/view.ts` | `display/ProjectionUtils.cpp`, `display/MapCanvasData.cpp` (2D camera) | Pan, zoom and layer only |
| `src/map/search.ts` | `mapdata/roomfilter.cpp`, `mapdata/shortestpath.cpp`, `parser/abstractparser.cpp` (`compressDirections`), `parser/AbstractParser-Commands.cpp` (flag names) | Script map search, paths and room details; one Dijkstra over the whole map (2026-10-05) |
| `native/core/exits-line.ts` | `map/Map.cpp` (`getExitKeywords`, `enhanceExits`) | What the map knows of a room's exits, for the desktop app's game text; two switches, own colours (2026-12-24) |
| `native/core/map3d/board-parts.ts` | `display/Connections.cpp`, by way of `src/map/render/connections.ts` | Which connections the desktop app's Board draws, and where they begin and end; numbers for instanced meshes (2026-12-24) |
| `src/map/find.ts` | uses `src/map/search.ts` above | The search on the map and its way to a room, made for the desktop app (2026-12-24) |
| `src/map/render/over.ts` | uses `src/map/render/shaders.ts` above | The way, pins and marks over the flat map, made for the desktop app (2026-12-24) |
| `src/map/path.ts` | `parser/AbstractParser-Commands.cpp`, `parser/Abbrev.cpp`, `parser/abstractparser.cpp`, `parser/mumexmlparser.cpp`, `parser/AbstractParser-Actions.cpp` | Prespam queue and path walk only |
| `src/map/group.ts` | `group/mmapper2group.cpp`, `group/CGroupChar.cpp`, `group/ColorGenerator.cpp` | GMCP group table and colours only |
| `src/map/render/rooms.ts` | `display/MapCanvasRoomDrawer.cpp` | Instanced quads per layer |
| `src/map/render/connections.ts` | `display/Connections.cpp`, `display/ConnectionLineBuilder.cpp` | Triangle lists per layer |
| `src/map/render/geometry.ts` | `opengl/LineRendering.cpp` | Plain arrays |
| `src/map/render/infomarks.ts` | `display/Infomarks.cpp` | Draw only |
| `src/map/render/font.ts` | `opengl/Font.cpp` | BMFont parse and layout |
| `src/map/render/characters.ts` | `display/Characters.cpp`, `display/MapCanvasData.cpp` | Player, group, path |
| `src/map/render/palette.ts` | `configuration/configuration.cpp`, `global/Color.h`, `global/Color.cpp` | Default colours only |
| `src/map/render/textures.ts` | `display/Textures.cpp` | One array per tile size |
| `src/map/render/shaders.ts` | `resources/shaders/legacy/{room,font,point}` | GLSL ES 3.00 |
| `src/map/render/webgl.ts` | `display/mapcanvas_gl.cpp` (`actuallyPaintGL`, `renderMapBatches`), `display/MapCanvasRoomDrawer.cpp` (`LayerMeshes::render`) | WebGL2, on-demand rendering |

The full history of every change is in this repository's git log.

## Fonts (`public/fonts/`)

Terminal fonts offered in Settings → Appearance → Font in the game
(Options → Appearance on the phone; ADR 0010, ADR 0049). Each is an
unmodified font converted losslessly to WOFF2 (or upstream's own WOFF2),
not subset; names and copyright notices are kept. Each licence text is
shipped next to the files. Sources, versions, the
conversion, metrics and SHA-256 sums: `public/fonts/README.md`.

- **DejaVu Sans Mono** 2.37 (regular, bold). Bitstream Vera Fonts
  licence (Copyright (c) 2003 Bitstream, Inc.), DejaVu changes in the
  public domain, Arev glyphs (c) Tavmjong Bah. `LICENSE-DejaVu.txt`.
- **WebCockpit Underscore** (regular, bold): a modified version of DejaVu
  Sans Mono holding only its underscore (U+005F), moved up 278 font units
  (ADR 0043). Same licence and copyright as DejaVu Sans Mono above; as the
  Bitstream Vera licence requires of a modified version, its name contains
  neither "Bitstream" nor "Vera" (nor "DejaVu"). Built by
  `scripts/build-underscore-font.py`.
- **JetBrains Mono** 2.304, NL build (regular, bold). Copyright 2020 The
  JetBrains Mono Project Authors. SIL Open Font License 1.1.
  `LICENSE-JetBrainsMono-OFL.txt`.
- **Agave** 39 (regular, bold). Copyright 2013-2026 The agave Project
  Authors (https://github.com/blobject/agave). SIL Open Font License 1.1.
  `LICENSE-Agave.txt`.
- **Anonymous Pro** 1.002 (regular, bold). Copyright (c) 2009, Mark
  Simonson, with Reserved Font Name "Anonymous Pro". SIL Open Font
  License 1.1. `LICENSE-AnonymousPro.txt`.
- **Cascadia Mono** 2407.24 (regular, bold; the no-ligature sibling of
  Cascadia Code, upstream's WOFF2). Copyright (c) 2019 - Present,
  Microsoft Corporation, with Reserved Font Name "Cascadia Code". SIL
  Open Font License 1.1 (https://github.com/microsoft/cascadia-code).
  `LICENSE-CascadiaCode.txt`.
- **Fantasque Sans Mono** 1.8.0, "Normal" variant (regular, bold).
  Copyright (c) 2013-2017, Jany Belluz. SIL Open Font License 1.1.
  `LICENSE-FantasqueSansMono.txt`.
- **Fira Code** 6.2 (regular, bold). Copyright (c) 2014, The Fira Code
  Project Authors (https://github.com/tonsky/FiraCode). SIL Open Font
  License 1.1. `LICENSE-FiraCode.txt`. Its programming ligatures are
  turned off in the CSS.
- **Go Mono** 2.010 (regular, bold). Copyright (c) 2016 Bigelow & Holmes
  Inc., under the Go project's BSD-style licence (Copyright 2009 The Go
  Authors). `LICENSE-GoMono.txt` (the Go fonts README and the Go
  licence).
- **Hack** 3.003 (regular, bold). Copyright 2018 Source Foundry Authors,
  MIT License; derived from DejaVu (public domain changes) and Bitstream
  Vera Sans Mono, Copyright 2003 Bitstream Inc., Bitstream Vera License
  with Reserved Font Names "Bitstream" and "Vera". `LICENSE-Hack.txt`.
- **Hermit** 2.0 (regular, bold). Copyright (c) 2013, Pablo Caro, with
  Reserved Font Name "Hermit". SIL Open Font License 1.1.
  `LICENSE-Hermit.txt`.
- **IBM 3270** 3.0.1 (regular; there is no bold). Copyright 2011-2022
  Ricardo Banffy and the 3270font authors, 1993-2011 Paul Mattes, and
  others; BSD 3-clause licence (https://github.com/rbanffy/3270font). The
  font contains a Debian logo glyph, Copyright (c) 1999 Software in the
  Public Interest, Inc., under CC BY-SA 3.0 Unported or LGPL-3.0-or-later,
  and Ubuntu logo glyphs; Ubuntu and its logo are registered trademarks
  of Canonical Ltd. `LICENSE-3270.txt`.
- **IBM Plex Mono** 2.5.0 (font version 2.005; regular, bold). Copyright
  2017 IBM Corp., with Reserved Font Name "Plex". SIL Open Font License
  1.1. `LICENSE-IBMPlexMono.txt`.
- **Inconsolata** 3.000 (regular, bold). Copyright 2006 The Inconsolata
  Project Authors (https://github.com/cyrealtype/Inconsolata). SIL Open
  Font License 1.1. `LICENSE-Inconsolata.txt`.
- **mononoki** 1.6 (font version 1.006; regular, bold). Copyright (c)
  2022, Matthias Tellen, with Reserved Font Name "mononoki". SIL Open
  Font License 1.1. `LICENSE-mononoki.txt`.
- **Noto Sans Mono** 2.014 (regular, bold). Copyright 2022 The Noto
  Project Authors (https://github.com/notofonts/latin-greek-cyrillic).
  SIL Open Font License 1.1. `LICENSE-NotoSansMono.txt`.
- **WebCockpit Fill AP, H, GM, LC**: box-drawing, block and shade glyphs
  that Anonymous Pro, Hermit, Go Mono and Lucida Console lack, drawn from
  rectangles for WebCockpit by `scripts/build-fill-fonts.py` (no
  third-party outlines; only the host fonts' metrics are used).
  Copyright 2026 The WebCockpit Authors. SIL Open Font License 1.1.
  `LICENSE-WebCockpitFill.txt`.

The pane titles use one more font (ADR 0123), which the start page's
menu, buttons and almanac date line also use (stage 41, ADR 0125):

- **Cinzel** 2.000 (bold only, Latin subset as Google Fonts serves it,
  from npm `@fontsource/cinzel` 5.3.0). Copyright 2020 The Cinzel Project
  Authors (https://github.com/NDISCOVER/Cinzel). SIL Open Font License
  1.1. `LICENSE-Cinzel.txt`.
- The start page wordmark ("MUME", "COCKPIT") and the "M" favicon
  (`public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`) are drawn
  from Cinzel's letter outlines (the variable font `Cinzel[wght].ttf`
  2.000 from google/fonts, weights 900 and 600), extracted by
  `scripts/build-wordmark-glyphs.py` into `src/start/wordmark-glyphs.ts`
  (ADR 0126). The font file itself is not shipped; the outlines are part
  of a logo made with the font. Same copyright and licence as above.

The Apple and Linux marks beside the start page's menu
(`src/chrome/start-apps.tsx`) are from Simple Icons 13
(https://simpleicons.org, CC0 1.0). The marks belong to their owners.

The start page uses two more (stage 41, ADR 0125), Cormorant Garamond
for the quote, the dim italic notes and the text of its pages (stage 42,
ADR 0127), Cormorant SC for the quote's author and small capitals:

- **Cormorant Garamond** (Medium and Medium Italic, Latin subset as Google Fonts
  serves it, v21, from npm `@fontsource/cormorant-garamond` 5.3.0) and
  **Cormorant SC** (SemiBold, Latin subset, v19, from npm
  `@fontsource/cormorant-sc` 5.3.0). Copyright 2015 The Cormorant Project
  Authors (https://github.com/CatharsisFonts/Cormorant). SIL Open Font
  License 1.1. `LICENSE-CormorantGaramond.txt`, `LICENSE-CormorantSC.txt`.

**Lucida Console** is not distributed with WebCockpit and is never
embedded in an exported file. It is offered only when it is installed on
the user's device, and then used through the browser's `local()` font
lookup. Lucida is a trademark of its owner.

## JavaScript libraries (bundled into the build)

- **Preact** 10.29.8 — MIT License, Copyright (c) 2015-present Jason
  Miller. Used for the start page, ESC menu and Options chrome
  (`src/chrome/`), loaded as a separate chunk. Licence text:
  `node_modules/preact/LICENSE` (MIT, GPL-compatible).
- **CodeMirror 6** — `@codemirror/state` 6.7.6, `@codemirror/view` 6.43.13,
  `@codemirror/commands` 6.11.1, `@codemirror/autocomplete` 6.20.3,
  `@codemirror/lint` 6.9.7, `@codemirror/search` 6.7.2,
  `@codemirror/legacy-modes` 6.5.4 and their dependencies `@codemirror/language`
  6.12.4, `@lezer/common` 1.5.3, `@lezer/highlight` 1.2.4, `@lezer/lr` 1.4.10,
  `@marijn/find-cluster-break` 1.0.4, `style-mod` 4.1.4, `w3c-keyname` 2.2.8,
  `crelt` 1.0.7 — MIT License, Copyright (C) 2018-2021 by Marijn Haverbeke
  and others. Used for the profile and script editors' text views
  (`src/editor/`), loaded as a separate chunk.
  Licence texts: `node_modules/<package>/LICENSE` (MIT, GPL-compatible).
- **wasmoon** 1.16.0 — MIT License, Copyright (c) 2023 Gabriel Francisco
  (https://github.com/ceifa/wasmoon). The Lua runtime for user scripts
  (`src/lua/`, ADR 0051): its JavaScript glue and its WebAssembly build
  `glue.wasm`, emitted as a hashed asset next to the app. Both load
  lazily, only when a script is enabled. Licence text:
  `node_modules/wasmoon/LICENSE` (MIT, GPL-compatible).
- **Lua** 5.4, compiled into wasmoon's `glue.wasm` — MIT License,
  Copyright (C) 1994-2023 Lua.org, PUC-Rio (https://www.lua.org/license.html,
  MIT, GPL-compatible).

## Character tokens (`public/tokens/`)

- **Character-Tokens-v3.0** by **Sunnyl75**
  (https://github.com/Sunnyl75/Character-Tokens-v3.0, folder `Tokens/`):
  125 head-and-shoulders pictures of MUME characters, mounts and mobs,
  scaled to 256 and 128 px and saved as WebP by `scripts/tokens.ts`
  (stage 80, ADR 0170); otherwise unmodified. The repository has no
  licence file. The creator asked the WebCockpit owner (on Discord,
  November 2026) to add the set to the client; the owner keeps that
  message as the written permission to use the pictures in WebCockpit.
  **These pictures are not under WebCockpit's GPL**, and WebCockpit's
  licence grants no rights in them. The set's README says they were made
  by prompting ChatGPT.

## Map assets (`public/map/`)

- **MMapper** 26.06.0 default tileset (`pixmaps/`), GPL-2.0-or-later,
  Copyright (C) The MMapper Authors.
- **Cantarell** bitmap fonts (`fonts/`), SIL Open Font License 1.1.
- **arda.mm2**, a MUME map. Its room texts and other game data belong
  to MUME and its zone builders and carry no licence. WebCockpit's GPL
  does not cover the file and grants no rights in it.
- **Shimrod's tileset for MUME MMapper**, version 0.92, by Shimrod
  (contact in the set's README: cmdrhalvance@gmail.com): the four
  seasonal sets in `tilesets/shimrod-{spring,summer,autumn,winter}/`,
  copied unmodified. Terms (the set's README): "You may copy, use or
  edit the tiles in any other mod, just give credit." and "Tiles may not
  be used in datasets for, in the development of, or as inputs to
  generative AI programs. They have been Glazed." The tiles were made
  with third-party 3D models, some under Creative Commons licences
  (BY, BY-NC, BY-ND, BY-NC-SA, BY-NC-ND); the full credit list is in
  `public/map/README`.
- **Desert** tileset (`tilesets/desert/`), by Khazdul, made by
  modifying Shimrod's tiles with Shimrod's agreement; Shimrod's terms
  above apply to it too.
- **Gefe & Rik MMapper Tileset**, version 0.1, by Octavia
  (`tilesets/gefe-rik/`), copied unmodified from
  https://github.com/octavia-mc/gefe-rik-mmapper-tileset/releases/tag/v0.1.
  MIT License, Copyright (c) 2025 octavia-mc. Based on Gefe and Rik's
  classic MUME maps (http://mume.kyrania.com/); Eolo is also credited on
  an older Misty Mountains & Anduin Vale map.
- **Gray's Map Tileset**, version 1.1, by Sunnyl75 (`tilesets/grays-map/`),
  copied unmodified from
  https://github.com/Sunnyl75/Gray-s-Map-Tileset/releases/tag/v1.1.
  MIT License, Copyright (c) 2026 Sunnyl75. A homage to Gray's maps,
  made with Gray's Mapeditor (Gray; later versions and ports by Morfizm,
  Dorien/White, Moonshade and Waba).
- The flow marks (`stream-in-*`, `stream-out-*`) in `tilesets/gefe-rik/`
  and `tilesets/grays-map/` are not from either release: they are
  WebCockpit's own (`scripts/build-flow-chevrons.py`, ADR 0088), under
  WebCockpit's licence.
- The tileset previews (`tilesets/previews/`, ADR 0118) are scaled-down
  scenes drawn with each set's own tiles
  (`scripts/build-tileset-previews.py`); each keeps its set's terms and
  credits above (`default.png`: MMapper's).

- The pictures of the four looks in the desktop app's Settings
  (`native/app/pictures/map-*.jpg`) are WebCockpit's own, taken in the
  app; the flat one shows MMapper's tiles. The paper of the room's box
  (`paper-slip.jpg`) is drawn by the app's own Parchment, cropped and
  tinted. Everything else the app draws
  in 3D, and its sky, is made by WebCockpit's own code: no models, no
  pictures and no sounds from others.

The MIT License is GPL-compatible. The two licence texts, in full
(also in `public/map/README`):

Gefe & Rik MMapper Tileset (`tilesets/gefe-rik/`):

```
MIT License

Copyright (c) 2025 octavia-mc

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Gray's Map Tileset (`tilesets/grays-map/`):

```
MIT License

Copyright (c) 2026 Sunnyl75

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

WebCockpit's GPL does not cover the tilesets (apart from the flow marks
noted above). They are separate works that the map draws; each keeps
its author's terms.

Details and licence texts: `public/map/README`.
