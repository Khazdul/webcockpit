// About: what the app is, whose work is in it, and its licence. The web
// client's About (src/chrome/frames/about.tsx) and THIRD_PARTY_NOTICES.md say
// the same of what the two share.

import { LK, rule } from './lantern';
import { BoxPage } from './pages';
import type { Scenery } from './start';
import { type Rect, type Svg, baseline, display, mono, serif, width, wrap } from './svg';
import type { Hot, Ui } from './ui';

type Block = string | { name: string; text: string; link?: string };

export const ABOUT: readonly { title: string; blocks: readonly Block[] }[] = [
  {
    title: '',
    blocks: [
      'A client for MUME, a free, text-based multiplayer game (a MUD) that has been online since 1991. The desktop app shares its rules, panes, map and scripts with the web client WebCockpit.',
      { name: 'MUME', text: 'The game’s own site, with its help.', link: 'mume.org' },
      { name: 'Discord', text: 'Where the players talk, and where questions are welcome.', link: 'discord.gg/XkZN55am9a' },
    ],
  },
  {
    title: 'Credits',
    blocks: [
      { name: 'MUME', text: 'The game, its world and its texts belong to the MUME team and the volunteers who have built it since 1991.' },
      { name: 'MMapper', text: 'The map is built on MMapper, the graphical mapper for MUME by the MMapper Authors. Its look, tiles and fonts come from MMapper, and the default map is an MMapper map.', link: 'github.com/MUME/MMapper' },
      { name: 'Tilesets', text: 'Gefe & Rik by Octavia, after Gefe and Rik’s maps; Gray’s Map by Sunnyl75, after Gray’s maps.' },
      { name: 'Tokens', text: 'The library of character tokens is by Sunnyl75, added at the creator’s request. The pictures are not under the app’s licence.', link: 'github.com/Sunnyl75/Character-Tokens-v3.0' },
      { name: 'TinTin++', text: 'The scripting language that profiles are written in.', link: 'tintin.mudhalla.net' },
      { name: 'Fonts', text: 'The terminal fonts, Cinzel, Cormorant Garamond and Cantarell, each under its own licence. Lucida Console is used only when it is installed, and is not part of the app.' },
      { name: 'Libraries', text: 'V8, Lua 5.4 through wasmoon, CodeMirror, winit, glutin, rustls, SQLite, resvg, swash and others, each under its own licence.' },
    ],
  },
  {
    title: 'Licence',
    blocks: [
      'Free software under the GNU General Public License, version 2 or later, and without any warranty. Parts of the map are derived from MMapper (Copyright (C) The MMapper Authors). The fonts, libraries, map assets and token pictures keep their own licences and terms; the map’s room texts belong to MUME.',
      'MUME is run by its own team; this is an independent client, and is not made or endorsed by MUME.',
      'The app is a free hobby project, made by a player, and nothing in it is for sale.',
      'If something here is yours and you want it changed or taken away, write to abuse@mumecockpit.com and it will be looked at promptly.',
      { name: 'Source', text: 'The code, the licence’s text and the third-party notices.', link: 'github.com/Khazdul/webcockpit' },
    ],
  },
];

const BODY = serif(16.5, false);
const LINE = 22;
const NAME = display(12.5, 0.12);
const NAMES = 104;
const LINK = mono(12);

export class AboutPage extends BoxPage {
  protected readonly title = 'About';
  protected override readonly wide = 680;
  private scroll = 0;
  private most = 0;
  /** `open`: an address goes to the desktop's browser. */
  constructor(ui: Ui, scenery: Scenery, private readonly version: string, private readonly open: (address: string) => void) {
    super(ui, scenery);
  }
  private move(by: number): void {
    this.scroll = Math.max(0, Math.min(this.most, this.scroll + by));
    this.ui.changed();
  }
  override key(name: string, text: string): void {
    const by = { ArrowDown: 40, ArrowUp: -40, PageDown: 320, PageUp: -320, Space: 320, Home: -1e6, End: 1e6 }[name];
    if (by) this.move(by);
    else super.key(name, text);
  }

  protected content(s: Svg, hots: Hot[], at: Rect): number {
    const links: Hot[] = [];
    let high = 0;
    s.clip({ x: at.x - 4, y: at.y - 2, w: at.w + 8, h: at.h + 4 }, () => (high = this.text(s, links, { ...at, y: at.y - this.scroll }) - at.y + this.scroll));
    this.most = Math.max(0, Math.ceil(high - at.h));
    this.scroll = Math.min(this.scroll, this.most);
    hots.push({ id: 'text', rect: at, wheel: (n) => this.move(n * 24) });
    hots.push(...links.filter((h) => h.rect.y >= at.y && h.rect.y + h.rect.h <= at.y + at.h));
    if (this.most) {
      const thumb = Math.max(28, (at.h * at.h) / high);
      s.box({ x: at.x + at.w + 12, y: at.y + ((at.h - thumb) * this.scroll) / this.most, w: 5, h: thumb }, { r: 2.5, fill: ['rgba(255,214,160,.22)'] });
    }
    return Math.min(high, at.h);
  }

  /** From `at.y` down; gives where it ends. */
  private text(s: Svg, hots: Hot[], at: Rect): number {
    const mid = at.x + at.w / 2;
    const f = display(20, 0.1);
    s.text(mid, baseline(f, at.y, 26), 'MUME Cockpit', f, { color: LK.on, anchor: 'middle' });
    s.text(mid, baseline(LINK, at.y + 30, 18), this.version, LINK, { color: LK.dim, anchor: 'middle' });
    let y = at.y + 62;
    const lines = (text: string, x: number, w: number): void => {
      for (const l of wrap(BODY, text, w)) {
        s.text(x, baseline(BODY, y, LINE), l, BODY, { color: LK.text });
        y += LINE;
      }
    };
    for (const { title, blocks } of ABOUT) {
      if (title) {
        const h = display(15, 0.14);
        s.text(at.x, baseline(h, y + 6, 20), title, h, { color: LK.head });
        rule(s, at.x, y + 32, at.w);
        y += 44;
      }
      for (const b of blocks) {
        if (typeof b === 'string') {
          lines(b, at.x, at.w);
          y += 10;
          continue;
        }
        s.text(at.x, baseline(NAME, y, LINE), b.name, NAME, { color: LK.item });
        lines(b.text, at.x + NAMES, at.w - NAMES);
        if (b.link) {
          const id = `link-${b.name}`;
          const w = width(LINK, b.link);
          const on = this.ui.hot === id;
          s.text(at.x + NAMES, baseline(LINK, y, 20), b.link, LINK, { color: on ? LK.on : LK.glassText });
          s.box({ x: at.x + NAMES, y: y + 17, w, h: 1 }, { fill: [on ? LK.skOn : LK.sk] });
          const { link } = b;
          hots.push({ id, rect: { x: at.x + NAMES, y, w, h: 20 }, press: () => this.open(`https://${link}`) });
          y += 20;
        }
        y += 8;
      }
    }
    return y;
  }
}
