// Who and what is in the room, from GMCP's Room.Chars, and how the Room
// pane tells of it: foes first, then your group, then the others, equal
// mobs counted as one. Pure; the pane is views/room.ts.

import type { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';
import { type GroupFight, type Member, foldName } from '../../src/gmcp/group';

/** `player`: what MUME calls every player who is no enemy (in the owner's runs the only words are `npc`, `player` and `enemy`). */
export type CharType = 'you' | 'npc' | 'player' | 'ally' | 'neutral' | 'enemy';
export interface RoomChar {
  id: number;
  name: string;
  /** Null: MUME does not say. */
  type: CharType | null;
  desc: string;
  /** `hidden`, `shrouded`, `linkless` … and `opponent`. */
  flags: readonly string[];
  labels: readonly string[];
  position: string | null;
  /** A name, or the id of someone here. */
  fighting: string | number | null;
  riding: string | number | null;
  driving: string | number | null;
}

const TYPES: readonly CharType[] = ['you', 'npc', 'player', 'ally', 'neutral', 'enemy'];
const texts = (v: unknown): string[] => (Array.isArray(v) ? v : v === null || v === undefined || v === false ? [] : [v]).filter((x) => typeof x === 'string' || typeof x === 'number').map((x) => String(x).trim()).filter(Boolean);
const who = (v: unknown): string | number | null => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? v : null);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `was` with the fields that `d` has. */
function told(d: Record<string, unknown>, was: RoomChar): RoomChar {
  const c: RoomChar = { ...was };
  if (typeof d.name === 'string') c.name = d.name.trim();
  if ('type' in d) c.type = TYPES.find((t) => t === d.type) ?? null;
  if (typeof d.desc === 'string') c.desc = d.desc.trim();
  if ('flags' in d) c.flags = texts(d.flags);
  if ('labels' in d) c.labels = texts(d.labels);
  if ('position' in d) c.position = typeof d.position === 'string' && d.position ? d.position : null;
  for (const k of ['fighting', 'riding', 'driving'] as const) if (k in d) c[k] = who(d[k]);
  return c;
}
const nobody = (id: number): RoomChar => ({ id, name: '', type: null, desc: '', flags: [], labels: [], position: null, fighting: null, riding: null, driving: null });

/** The room's characters as MUME keeps them, in the order they came. */
export class RoomChars {
  private readonly all = new Map<number, RoomChar>();
  private readonly fns = new Set<() => void>();
  constructor(bus: Bus) {
    bus.on('gmcp', (m) => {
      const key = gmcpKey(m);
      if (key.startsWith('room.chars.') && this.take(key.slice(11), m.data)) for (const f of this.fns) f();
    });
    bus.on('conn.state', ({ state }) => {
      if (state !== 'connecting' || !this.all.size) return;
      this.all.clear();
      for (const f of this.fns) f();
    });
  }
  list = (): RoomChar[] => [...this.all.values()];
  subscribe(fn: () => void): void {
    this.fns.add(fn);
  }

  private take(what: string, d: unknown): boolean {
    if (what === 'remove') {
      const ids = Array.isArray(d) ? d : [isObj(d) ? d.id : d];
      return ids.map((id) => this.all.delete(Number(id))).includes(true);
    }
    if (what === 'set') this.all.clear();
    else if (what !== 'add' && what !== 'update') return false;
    for (const c of Array.isArray(d) ? d : [d]) {
      if (!isObj(c) || typeof c.id !== 'number') continue;
      // (An update of somebody we have not heard of is not enough to show.)
      const was = what === 'update' ? this.all.get(c.id) : nobody(c.id);
      if (was) this.all.set(c.id, told(c, was));
    }
    return true;
  }
}

// --------------------------------------------------------------- the view

export type Kind = 'foe' | 'group' | 'ally' | 'neutral' | 'npc';
export interface RoomRow {
  /** Stays while the row does. */
  key: string;
  id: number;
  /** So many alike. */
  count: number;
  name: string;
  /** A player, or what MUME says no kind of. */
  player: boolean;
  kind: Kind;
  you: boolean;
  /** It is in your group: its picture and HP are the Group pane's. */
  member: Member | null;
  type: CharType | null;
  /** You fight it: its HP is Char.Vitals'. */
  opponent: boolean;
  position: string | null;
  riding: boolean;
  flags: readonly string[];
  /** What it is about, most telling first: whom it fights, what it rides … */
  says: readonly { text: string; tone: 'hot' | 'plain' }[];
  desc: string;
}
export interface RoomView {
  sections: { kind: 'foes' | 'group' | 'others'; rows: RoomRow[]; count: number }[];
  /** Characters in all, but you. */
  count: number;
}
export interface RoomContext {
  self: string | null;
  members: readonly Member[];
  fight: Pick<GroupFight, 'opponent'>;
}

/** `*an Elf*` is how an enemy's name comes. */
const starred = (name: string): boolean => name.startsWith('*');
/** `-a Troll-` is how one comes who is neither an enemy nor of one's own. */
const dashed = (name: string): boolean => /^-.+-$/.test(name);
export const plainName = (name: string): string => (dashed(name) ? name.slice(1, -1) : name.replace(/^\*+|\*+$/g, '')).trim();
const ARTICLES = /^(an?|the|some|one|two|three) /i;

/**
 * The word by which a command would name it: its last one, or the last
 * before `of the …`, `with …` or a comma. A player's is their name.
 */
export function keyword(name: string, player: boolean): string {
  const s = plainName(name);
  if (player && !ARTICLES.test(s)) return s.split(/[\s(]/)[0]!;
  const head = s.replace(ARTICLES, '').split(/,| (?:of|with|from|in|on|at|the|who|called) /i)[0]!;
  return (head.match(/[\p{L}'-]+/gu)?.at(-1) ?? s).replace(/'s$/, '').toLowerCase();
}

const SAID_BY_ICON = new Set(['standing', 'fighting', 'resting', 'sleeping']);
const short = (name: string): string => plainName(name).replace(ARTICLES, '');

export function roomView(all: readonly RoomChar[], x: RoomContext): RoomView {
  const self = x.self === null ? null : foldName(x.self);
  const byId = new Map(all.map((c) => [c.id, c]));
  const isYou = (c: RoomChar): boolean => c.type === 'you' || (self !== null && foldName(c.name) === self);
  const memberOf = (c: RoomChar): Member | null =>
    x.members.find((m) => m.id === c.id) ?? (c.type === 'npc' ? null : x.members.find((m) => m.type !== 'npc' && foldName(m.name) === foldName(c.name))) ?? null;
  const target = (v: string | number | null): { name: string; c: RoomChar | null; you: boolean } | null => {
    if (v === null) return null;
    const c = typeof v === 'number' ? (byId.get(v) ?? null) : (all.find((q) => foldName(q.name) === foldName(v)) ?? null);
    if (typeof v === 'number' && !c) return null;
    const you = c ? isYou(c) : typeof v === 'string' && (v.toLowerCase() === 'you' || foldName(v) === self);
    return { name: you ? 'you' : (c?.name ?? String(v)), c, you };
  };

  const rows: RoomRow[] = [];
  const alike = new Map<string, RoomRow>();
  for (const c of all) {
    const you = isYou(c);
    const member = you ? null : memberOf(c);
    const at = target(c.fighting);
    const onUs = !!at && (at.you || (at.c !== null && memberOf(at.c) !== null) || x.members.some((m) => foldName(m.name) === foldName(at.name)));
    const opponent = !you && (c.flags.includes('opponent') || (c.fighting !== null && x.fight.opponent !== null && foldName(x.fight.opponent) === foldName(c.name) && at?.you === true));
    const foe = !you && !member && (c.type === 'enemy' || starred(c.name) || opponent || onUs);
    const kind: Kind = foe ? 'foe' : you || member ? 'group' : c.type === 'ally' || (c.type === 'player' && !dashed(c.name)) ? 'ally' : c.type === 'npc' || c.type === null ? 'npc' : 'neutral';
    const says: RoomRow['says'][number][] = [];
    if (at) says.push({ text: at.you ? 'fights you' : `fights ${short(at.name)}`, tone: foe || onUs ? 'hot' : 'plain' });
    if (c.position && !SAID_BY_ICON.has(c.position)) says.push({ text: c.position, tone: 'plain' });
    const mount = target(c.riding);
    if (mount) says.push({ text: `rides ${plainName(mount.name)}`, tone: 'plain' });
    const cart = target(c.driving);
    if (cart) says.push({ text: `drives ${plainName(cart.name)}`, tone: 'plain' });
    const row: RoomRow = {
      key: `c${c.id}`, id: c.id, count: 1, name: plainName(c.name) || '?', player: c.type !== 'npc' && c.type !== null, kind, you, member, type: c.type, opponent,
      position: c.position, riding: mount !== null, flags: c.flags.filter((f) => f !== 'opponent'), says, desc: c.desc,
    };
    // Mobs that are alike are one row (your opponent is always its own).
    if (kind === 'npc' || (foe && c.type === 'npc')) {
      // Bystanders are one whatever they do; what not all of them do is not told.
      const same = JSON.stringify([kind, foldName(row.name), row.flags, c.labels, ...(foe ? [row.position, says] : [])]);
      const first = opponent ? undefined : alike.get(same);
      if (first) {
        first.count++;
        if (first.position !== row.position) first.position = null;
        if (JSON.stringify(first.says) !== JSON.stringify(says)) first.says = [];
        continue;
      }
      if (!opponent) alike.set(same, row);
    }
    if (c.labels.length) row.name += ` (${c.labels.join(', ')})`;
    rows.push(row);
  }
  // Within a section in the order they came, but for who matters most.
  const first = (r: RoomRow): number =>
    r.kind === 'foe' ? (r.opponent ? 0 : r.says[0]?.text === 'fights you' ? 1 : r.player ? 2 : r.says[0]?.tone === 'hot' ? 3 : 4) : r.you ? 0 : r.kind === 'group' ? (r.player ? 1 : 2) : r.kind === 'ally' ? 0 : r.kind === 'neutral' ? 1 : 2;
  const of = (kinds: Kind[]): RoomRow[] => rows.filter((r) => kinds.includes(r.kind)).map((r, i) => ({ r, i })).sort((a, b) => first(a.r) - first(b.r) || a.i - b.i).map((q) => q.r);
  const n = (l: RoomRow[]): number => l.reduce((a, r) => a + (r.you ? 0 : r.count), 0);
  const sections = ([['foes', of(['foe'])], ['group', of(['group'])], ['others', of(['ally', 'neutral', 'npc'])]] as const).filter(([, l]) => l.length).map(([kind, l]) => ({ kind, rows: l, count: n(l) }));
  return { sections, count: n(rows) };
}

// --------------------------------------------------------------- the head

export interface RoomHead {
  name: string;
  terrain: string;
  dark: boolean;
  exits: { dir: string; door: boolean; closed: boolean }[];
}
const DIRS = ['n', 'e', 's', 'w', 'u', 'd'];
/** From Room.Info, and Room.UpdateExits after it. */
export class RoomInfo {
  private at: Record<string, unknown> | null = null;
  private exits: Record<string, { flags: string[] }> = {};
  constructor(bus: Bus, changed: () => void) {
    bus.on('gmcp', (m) => {
      const key = gmcpKey(m);
      if (key !== 'room.info' && key !== 'room.updateexits') return;
      const d = isObj(m.data) ? m.data : {};
      if (key === 'room.info') {
        this.at = d;
        this.exits = {};
      }
      const list = key === 'room.info' ? d.exits : (d.exits ?? d);
      if (isObj(list)) {
        for (const [dir, e] of Object.entries(list)) {
          if (isObj(e)) this.exits[dir] = { flags: [...texts(e.flags), ...(e.name ? ['door'] : [])] };
          else if (e === false || e === null) delete this.exits[dir];
        }
      }
      changed();
    });
    bus.on('conn.state', ({ state }) => state === 'connecting' && this.at && ((this.at = null), (this.exits = {}), changed()));
  }
  /** `light`: Char.Vitals'. */
  get(light: unknown): RoomHead | null {
    if (!this.at) return null;
    const str = (v: unknown): string => (typeof v === 'string' ? v : '');
    return {
      name: str(this.at.name) || 'Somewhere',
      terrain: str(this.at.environment),
      dark: light === 'o',
      exits: DIRS.filter((d) => this.exits[d]).map((dir) => {
        const { flags } = this.exits[dir]!;
        return { dir, door: flags.includes('door') || flags.includes('closed'), closed: flags.includes('closed') };
      }),
    };
  }
}
