// @vitest-environment happy-dom
// Tokens in Comm (stage 81 part C, ADR 0174): the shared token model (the
// known-look rule, the cluster's layout and order), Comm's memoized looks,
// the group's leader from MUME's text, and the pane: slots before the
// sender's name, a chat's disc, the Group cluster, and none at all where
// no looks are drawn.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GroupLeader } from '../../src/gmcp/group-leader';
import { type Library, libraryOf, resetLibrary } from '../../src/looks/library';
import type { LibraryManifest } from '../../src/looks/library-types';
import type { DirectoryLook, Look } from '../../src/looks/resolve';
import { LooksStore } from '../../src/looks/store';
import type { LookRef } from '../../src/looks/types';
import { CommPane } from '../../src/panes/comm';
import { type CommSelf, CommLooks, commSlot } from '../../src/panes/comm-looks';
import { createPaneContext } from '../../src/panes/context';
import { clusterLayout, clusterPick, knownLook, lookKey } from '../../src/panes/token-model';
import { SettingsStore } from '../../src/settings';

const manifest = JSON.parse(readFileSync(join(process.cwd(), 'public/tokens/tokens.json'), 'utf8')) as LibraryManifest;
const library: Library = libraryOf(manifest);

afterEach(() => {
  document.body.replaceChildren();
  resetLibrary(null);
});

describe('token model', () => {
  it('known: a choice, a shared token, a drawing, an NPC match; not the silhouette or the type icon', () => {
    const l = (from: Look['from'], kind: Look['kind'] = 'lib'): Look =>
      kind === 'drawn' ? { kind, portrait: from === 'unknown' ? 'neutral' : 'dwarf', sex: 'male', from } : kind === 'icon' ? { kind, from } : { kind, id: 'x', from };
    expect(knownLook(l('choice'))).toBe(true);
    expect(knownLook(l('shared'))).toBe(true);
    expect(knownLook(l('auto', 'drawn'))).toBe(true);
    expect(knownLook(l('matched'))).toBe(true);
    expect(knownLook(l('unknown', 'drawn'))).toBe(false);
    expect(knownLook(l('icon', 'icon'))).toBe(false);
    expect(knownLook(null)).toBe(false);
    expect(lookKey(l('auto', 'drawn'))).toBe('drawn:dwarf:male');
  });

  it('the cluster: one alone fills the box; the map fan for more; +n after three', () => {
    expect(clusterLayout(1)).toEqual({ lead: { x: 0.5, y: 0.5, d: 1 }, small: [], more: null, moreN: 0 });
    const two = clusterLayout(2);
    expect(two.lead).toEqual({ x: 0.5, y: 0.37, d: 0.7 });
    expect(two.small).toEqual([{ x: 0.5, y: 0.78, d: 0.38 }]);
    const four = clusterLayout(4);
    expect(four.small).toHaveLength(3);
    expect(four.more).toBeNull();
    const six = clusterLayout(6);
    expect(six.small).toHaveLength(3);
    expect(six.moreN).toBe(2);
    // Four slots on the lower edge, inside the box, evenly stepped.
    const xs = [...six.small, six.more!].map((s) => s.x);
    expect(xs[0]! - 0.19).toBeGreaterThanOrEqual(-1e-9);
    expect(xs[3]! + 0.19).toBeLessThanOrEqual(1 + 1e-9);
    const steps = xs.slice(1).map((x, i) => x - xs[i]!);
    for (const s of steps) expect(s).toBeCloseTo(steps[0]!, 9);
  });

  it('the cluster order: the leader whole, the rest in order; unknown leader: yourself; +n for the rest', () => {
    const list = ['Rasta', 'Gibur', 'Dori', 'Ecthel', 'Lindir', 'Thorin'].map((name, i) => ({ name, self: i === 0, face: name }));
    expect(clusterPick(list, 'gibur')).toEqual({ lead: 'Gibur', small: ['Rasta', 'Dori', 'Ecthel'], more: 2 });
    expect(clusterPick(list, 'self')).toEqual({ lead: 'Rasta', small: ['Gibur', 'Dori', 'Ecthel'], more: 2 });
    expect(clusterPick(list, null)!.lead).toBe('Rasta');
    // A leader who is not in the group (left, or stale): yourself.
    expect(clusterPick(list, 'Nobody')!.lead).toBe('Rasta');
    expect(clusterPick(list.slice(0, 2), 'GIBUR')).toEqual({ lead: 'Gibur', small: ['Rasta'], more: 0 });
    expect(clusterPick([], null)).toBeNull();
  });
});

describe('Comm looks', () => {
  function looksOf(choices: Record<string, LookRef> = {}, dir: Record<string, DirectoryLook> = {}) {
    return {
      lookFor: (n: string | null | undefined) => (n ? (choices[n.toLowerCase()] ?? null) : null),
      ownIds: () => null,
      ownSrc: () => null,
      dirFor: (n: string | null | undefined) => (n ? (dir[n.toLowerCase()] ?? null) : null),
    };
  }
  const me: CommSelf = { name: 'Rasta', race: 'Man', subrace: 'Dunadan', sex: 'male' };

  it('known for yourself (your race), an assignment, a directory row, an NPC match; else no face', () => {
    let lib: Library | null = null;
    const tk = new CommLooks({
      looks: looksOf({ gibur: { src: 'lib', id: 'dwarf-m-warrior' } }, { dori: { race: 'dwarf', subrace: null, sex: 'female', token: null } }),
      library: () => lib,
      self: () => me,
    });
    expect(tk.on).toBe(true);
    expect(tk.face('self')!.key).toBe('drawn:dunadan:male/drawn:dunadan:male');
    // Your name in someone's line (a note, a talker field) is yourself.
    expect(tk.face(commSlot('Rasta', false, false))!.look).toEqual(tk.face('self')!.look);
    expect(tk.face(commSlot('Gibur', false, false))!.look).toEqual({ kind: 'lib', id: 'dwarf-m-warrior', from: 'choice' });
    expect(tk.face(commSlot('Dori', false, false))!.look).toEqual({ kind: 'drawn', portrait: 'dwarf', sex: 'female', from: 'auto' });
    // A stranger: the silhouette, not known (resolve still answers, for the cluster).
    expect(tk.face(commSlot('Lindir', false, false))).toBeNull();
    expect(tk.resolve(commSlot('Lindir', false, false))!.look.from).toBe('unknown');
    // An NPC: matched only once the manifest is loaded (and asked again after a reset).
    const horse = commSlot('a trained horse', true, false);
    expect(tk.face(horse)).toBeNull();
    lib = library;
    expect(tk.face(horse)).toBeNull(); // memoized until reset
    tk.reset();
    expect(tk.face(horse)!.look).toEqual({ kind: 'lib', id: 'mount-trained-horse', from: 'matched' });
    expect(tk.face(commSlot('a nameless thing', true, false))).toBeNull();
  });

  it('yourself before your race is known: the silhouette, not known', () => {
    const tk = new CommLooks({ looks: looksOf(), library: () => null, self: () => ({ name: 'Rasta', race: null, subrace: null, sex: null }) });
    expect(tk.face('self')).toBeNull();
  });

  it('no looks store (the log player, the replay bundle): off, nothing known', () => {
    const tk = new CommLooks({ looks: null, library: () => library, self: () => me });
    expect(tk.on).toBe(false);
    expect(tk.face('self')).toBeNull();
    expect(tk.resolve('p:gibur')).toBeNull();
  });

  it('memoized per slot until reset', () => {
    let calls = 0;
    const base = looksOf({ gibur: { src: 'lib', id: 'dwarf-m-warrior' } });
    const tk = new CommLooks({
      looks: { ...base, lookFor: (n) => (calls++, base.lookFor(n)) },
      library: () => null,
      self: () => me,
    });
    tk.face('p:gibur');
    tk.face('p:gibur');
    expect(calls).toBe(1);
    const v = tk.version;
    tk.reset();
    expect(tk.version).toBe(v + 1);
    tk.face('p:gibur');
    expect(calls).toBe(2);
  });
});

describe('group leader (MUME text)', () => {
  it('join, transfer both ways, the first row of the group table', () => {
    const g = new GroupLeader();
    expect(g.line('Norsy is now a group member.')).toBe(true);
    expect(g.leader).toBe('self');
    expect(g.line("You are now a member of Kvällulv's group.")).toBe(true);
    expect(g.leader).toBe('Kvällulv');
    // Once known, an add says nothing about the leader.
    expect(g.line('A dreadful warg (BB) is now a group member.')).toBe(false);
    expect(g.line('Kvällulv transfers group leadership to you.')).toBe(true);
    expect(g.is('self', 'Rasta')).toBe(true);
    expect(g.line('You transfer group leadership to Norsy.')).toBe(true);
    expect(g.is('norsy', 'Rasta')).toBe(true);
    expect(g.is('self', 'Rasta')).toBe(false);
    // The table: the leader is listed first.
    g.line('Group Member               Hits   Mana     Moves State Room');
    g.line('------------------------------------------------------------------------');
    expect(g.line('Rasta                   238/254 71/115    89/112  R    Bend in the Trail')).toBe(true);
    expect(g.is('self', 'Rasta')).toBe(true);
    // A table whose first row is an NPC (not a leader) changes nothing; nor do other lines.
    g.line('Group Member    Hits    Mana   Moves State Room');
    g.line('--------------------------------------------------------------------');
    expect(g.line('a hungry warg (MIN)     healthy        steadfast       Bend in the Trail')).toBe(false);
    expect(g.line('Norsy tells the group \'hi\'')).toBe(false);
    expect(g.forget()).toBe(true);
    expect(g.leader).toBeNull();
    // Your own "You … is now a group member" form is not an add of someone else.
    expect(g.line('You is now a group member.')).toBe(false);
  });
});

describe('Comm pane tokens', () => {
  const CELL_H = 16;
  function comm(opts: { looks?: boolean; player?: boolean; cols?: number } = {}) {
    const bus = new Bus();
    const settings = new SettingsStore({ factory: null, storage: null, win: null });
    settings.update((d) => void (d.comm.filters = {}));
    const frames: (() => void)[] = [];
    const looks = opts.looks === false ? null : new LooksStore();
    const ctx = createPaneContext({
      doc: document,
      bus,
      settings,
      requestFrame: (cb) => frames.push(cb),
      connState: () => 'playing',
      cells: { get: () => ({ w: 8, h: CELL_H }), subscribe: () => () => {} },
      ...(looks ? { looks } : {}),
      ...(opts.player ? { player: true } : {}),
    });
    ctx.game.attach(bus);
    const pane = new CommPane(ctx, { metrics: { scrollTop: () => 0, setScrollTop: () => {}, clientHeight: () => 200, scrollHeight: () => 200, itemTop: () => 0, itemHeight: () => CELL_H } });
    document.body.append(pane.el);
    const cols = opts.cols ?? 80;
    pane.place({ rect: { x: 0, y: 0, w: cols, h: 20 }, content: { x: 0, y: 0, w: cols, h: 20 }, framed: false }, { w: 8, h: CELL_H });
    const flush = (): void => {
      for (let i = 0; i < 5 && frames.length; i++) for (const f of frames.splice(0)) f();
    };
    const gmcp = (pkg: string, data: unknown) => bus.emit('gmcp', { pkg, key: pkg.toLowerCase(), data });
    gmcp('Char.Name', { name: 'Rasta' });
    gmcp('Char.StatusVars', { race: 'Man', subrace: 'Dunadan' });
    const say = (channel: string, talker: string, text: string, extra: Record<string, unknown> = {}) =>
      gmcp('Comm.Channel.Text', { channel, talker, 'talker-type': 'player', text, ...extra });
    const qa = (s: string) => [...pane.content.querySelectorAll<HTMLElement>(s)];
    return { bus, pane, looks, flush, gmcp, say, qa, q: (s: string) => pane.content.querySelector<HTMLElement>(s) };
  }

  it('a token before the sender: yours known, none for a stranger; an assignment puts it in place', () => {
    const c = comm();
    c.say('tales', 'Gibur', "Gibur narrates 'orcs'");
    c.say('tales', 'you', 'on my way');
    c.flush();
    const lines = c.qa('.wc-comm-msg');
    expect(lines.map((l) => l.textContent)).toEqual(["Gibur narrates 'orcs'", "You narrate 'on my way'"]);
    // A stranger: no token, only the mark on the name.
    expect(lines[0]!.querySelector('.wc-cm-tk')).toBeNull();
    expect(lines[0]!.querySelector<HTMLElement>('.wc-cm-nm')!.dataset.tka).toBe('p:gibur');
    const mine = lines[1]!.querySelector<HTMLElement>('.wc-cm-tk')!;
    expect(mine.dataset.tk).toBe('self');
    expect(mine.hidden).toBe(false);
    expect(mine.classList.contains('wc-tkd')).toBe(true);
    expect(mine.dataset.look).toBe('drawn:dunadan:male');
    c.looks!.choose('Gibur', { src: 'lib', id: 'dwarf-m-warrior' });
    c.flush();
    // The same line, the token put before the name.
    expect(c.qa('.wc-comm-msg')[0]).toBe(lines[0]);
    const gib = lines[0]!.querySelector<HTMLElement>('.wc-cm-tk')!;
    expect(gib.dataset.tk).toBe('p:gibur');
    expect(gib.nextElementSibling!.classList.contains('wc-cm-nm')).toBe(true);
    expect(gib.hidden).toBe(false);
    expect(gib.dataset.look).toBe('lib:dwarf-m-warrior');
    // The picture: a class whose rule in the sheet is the library's URL; no <img>.
    const pic = [...gib.classList].find((k) => /^wc-tkp-\d+$/.test(k))!;
    const rule = document.querySelector('style[data-wc="token-sheet"]')!.textContent!;
    expect(rule).toMatch(new RegExp(`\\.${pic}\\[class\\]\\{background:url\\("[^"]*tokens/t/dwarf-m-warrior\\.webp"\\)`));
    expect(c.qa('img')).toHaveLength(0);
    // Back to automatic: the token hides again (no room taken).
    c.looks!.choose('Gibur', { src: 'auto' });
    c.flush();
    expect(gib.hidden).toBe(true);
  });

  it("a chat's disc: the initial, then the token; the Group's cluster while in a group", () => {
    const c = comm();
    c.say('tells', 'Gibur', "Gibur tells you 'hurry'");
    c.flush();
    const av = () => c.q('.wc-cm-ent[data-key="gibur"] .wc-cm-av')!;
    expect(av().textContent).toBe('G');
    c.looks!.choose('Gibur', { src: 'lib', id: 'dwarf-m-warrior' });
    c.flush();
    expect(av().classList.contains('has-tk')).toBe(true);
    expect(av().querySelector('.wc-tkd')!.getAttribute('data-look')).toBe('lib:dwarf-m-warrior');
    const grp = () => c.q('.wc-cm-ent[data-key="group"] .wc-cm-av')!;
    expect(grp().querySelector('svg')).not.toBeNull();
    c.gmcp('Group.Set', [
      { id: 1, type: 'you', name: 'Rasta' },
      { id: 2, type: 'ally', name: 'Gibur' },
      { id: 3, type: 'ally', name: 'Dori' },
      { id: 4, type: 'npc', name: 'a trained horse', label: 'H' },
    ]);
    c.bus.emit('text.line', { text: "You are now a member of Gibur's group.", runs: [], tags: [], prompt: false, raw: '', ts: 0 });
    c.flush();
    // You and the two players (no NPC), Gibur whole.
    expect(grp().querySelector('.wc-tkc')!.getAttribute('data-n')).toBe('3');
    expect(grp().querySelector('.wc-tkd.is-lead')!.getAttribute('data-look')).toBe('lib:dwarf-m-warrior');
    expect(grp().querySelectorAll('.wc-tkd.is-small')).toHaveLength(2);
    c.gmcp('Group.Set', [{ id: 1, type: 'you', name: 'Rasta' }]);
    c.flush();
    expect(grp().querySelector('.wc-tkc')).toBeNull();
    expect(grp().querySelector('svg')).not.toBeNull();
  });

  it('the log player and a pane without looks build no slot and no token', () => {
    for (const o of [{ player: true }, { looks: false }]) {
      const c = comm(o);
      c.say('tales', 'you', 'on my way');
      c.say('tells', 'Gibur', "Gibur tells you 'hurry'");
      c.looks?.choose('Gibur', { src: 'lib', id: 'dwarf-m-warrior' });
      c.flush();
      expect(c.qa('.wc-comm-msg')).toHaveLength(2);
      expect(c.qa('.wc-cm-tk')).toHaveLength(0);
      expect(c.qa('.wc-tkd')).toHaveLength(0);
      expect(c.q('.wc-cm-ent[data-key="gibur"] .wc-cm-av')!.textContent).toBe('G');
      c.pane.dispose();
    }
  });
});
