// The Characters pages (stage 84 parts C and D, ADR 0180; the mockup
// notes/research/characters-mockups/round3.html, variant B "the start
// menu's ledger"). R on the start menu (logged in, in the account's
// space), in the account pages' lazy chunk (account/index.tsx exports
// `openCharacters`, as Community's).
//
// The overview (§4), in the start menu's big frame, titled Characters:
//
//   [Back]                      ( Characters )
//    OLEV
//    10 characters
//   ───────────────────────────────────────────────────────────────
//   ┌ portrait  RASTA          L74 ┐ ┌ … ┐ ┌ … ┐   three columns at
//   │           Tarkhnarb orc · 58, 2nd age     1440 × 900 (two narrower,
//   │           STR INT WIS DEX CON WIL PER     one on a phone); level,
//   │           16  16  16  11  12  16  8       highest first, then the
//   └ played 1 h ago        Goblin-town ┘       name; more scroll
//   ───────────────────────────────────────────────────────────────
//                          122 runs in History · kept with your account
//
// Keys: the arrows move between the slips (↑ ↓ by the grid's columns),
// Home / End, Enter opens one, Esc goes back. A click opens one; the mouse
// selects on a move, as the start menu's rows.
//
// The character page (§5): the head (the portrait with the level ring on
// its corner, the name, the full name, "male Tarkhnarb orc · Champion",
// "As of …", PORTRAIT / RUNS n / REMOVE), TIMELINE top right in a box of
// its own height that scrolls, then three columns: AGE and STATS; LIFE
// AND BELONGINGS and WHEREABOUTS; NOTES. One column on a phone, in the
// order head, buttons, Timeline, Age, Stats, Life, Whereabouts, Notes.
//
// - Nothing is live: the snapshot's values, "—" where one is missing.
// - NOTES is saved 1 s after the last key and when the field is left, up
//   to 4000 characters; it syncs as the record does (`noteStored`).
// - RUNS opens History on Sessions, filtered to the character's pill (the
//   count: its runs, local and the account's).
// - REMOVE asks first; the record goes (the sync's tombstone) and the page
//   goes back to the overview.
// - PORTRAIT: the seam for part E's look page (`openPortrait`); until then
//   it says where the portrait is chosen.
// - Keys: Tab and the arrows walk the buttons, Enter presses; P and R are
//   Portrait's and Runs', N puts the keyboard in the notes (Esc leaves
//   them); Esc goes back.
// - A record written meanwhile (the sync's pull, another tab) is read
//   again; notes being typed here are kept.

import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { accountState } from '../../cloud/account/state';
import { characterStore, onCharactersChanged, pageLooks } from '../../characters/page-data';
import {
  EMPTY_WORDS,
  NONE,
  type Lead,
  type SlipView,
  ageSection,
  asOfWords,
  countWords,
  dayWords,
  footWords,
  lifeLeads,
  orderCharacters,
  removeWords,
  ringOf,
  slipView,
  statRows,
  whereLeads,
  whoLine,
} from '../../characters/view';
import { AGE_NAMES } from '../../gmcp/age';
import { type CharacterItem, NOTES_MAX, characterKey } from '../../gmcp/character-record';
import { portraitArt } from '../../panes/portraits';
import { tokenUrl } from '../../looks/library';
import { type Look, resolveSelf } from '../../looks/resolve';
import type { Purse } from '../../gmcp/character-record';
import { useServices } from '../kit/hooks';
import { Box, BoxBody, BoxFoot, Dialog, GlassButton, LookFlash, Rule, TextArea, inTextField, letterOf, lookFrame } from '../kit/look';
import { type Nav, useIsTop, useKeys, useNav } from '../kit/stack';
import { HISTORY_MAX_W } from './history-model';
import { openHistory } from './history';
import './characters.css';

/** Opens the overview over the start menu. */
export function openCharacters(nav: Nav): void {
  nav.push(<CharactersFrame />);
}

/** Notes are saved this long after the last key. */
export const NOTES_SAVE_MS = 1000;

// ------------------------------------------------------------ data

/** The records, read at mount and after every write; null while the first read is on its way. */
function useRecords(): CharacterItem[] | null {
  const [list, setList] = useState<CharacterItem[] | null>(null);
  useEffect(() => {
    let live = true;
    const read = (): void => void characterStore().list().then((l) => live && setList(l));
    read();
    const off = onCharactersChanged(read);
    return () => {
      live = false;
      off();
    };
  }, []);
  return list;
}

/** The runs in History per character (lower case), local and the account's; null until read. */
function useRunCounts(): ReadonlyMap<string, number> | null {
  const { runs } = useServices();
  const [m, setM] = useState<ReadonlyMap<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    void runs()
      .then((lib) => lib.listSessions(Date.now() * 1000, { remote: true }))
      .then(
        (sessions) => {
          const out = new Map<string, number>();
          for (const s of sessions) {
            const k = s.character.toLowerCase();
            out.set(k, (out.get(k) ?? 0) + s.runs.length);
          }
          if (live) setM(out);
        },
        () => live && setM(new Map()),
      );
    return () => {
      live = false;
    };
  }, []);
  return m;
}

/** Bumps when the looks store changes (a look chosen, an own image synced). */
function useLooksVersion(): number {
  const looks = pageLooks();
  const [v, setV] = useState(looks.version);
  useEffect(() => looks.subscribe(() => setV(looks.version)), []);
  return v;
}

/** The character's look, as the Character pane resolves it for yourself. */
function lookOf(it: CharacterItem): Look {
  const looks = pageLooks();
  return resolveSelf({ race: it.snap.race, subrace: it.snap.subrace, sex: it.snap.sex, choice: looks.lookFor(it.name), ownImages: looks.images?.ids() ?? null });
}

/** A look's picture: a library file, an own image, or the engraved drawing baked at `css` px. */
function usePortrait(look: Look, css: number): { src: string | null; lib: boolean } {
  const [baked, setBaked] = useState<{ key: string; src: string | null } | null>(null);
  const key = look.kind === 'drawn' ? `${look.portrait}|${look.sex}|${css}` : '';
  useEffect(() => {
    if (look.kind !== 'drawn') return;
    const doc = globalThis.document;
    if (!doc) return;
    let live = true;
    const px = Math.ceil(css * (doc.defaultView?.devicePixelRatio || 1));
    void portraitArt(doc, look.portrait, look.sex, 'large', px).then(
      (src) => live && setBaked({ key, src }),
      () => live && setBaked({ key, src: null }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  if (look.kind === 'lib') return { src: tokenUrl(look.id, css > 64 ? 'p' : 't'), lib: true };
  if (look.kind === 'own') return { src: pageLooks().images?.src(look.id) ?? null, lib: false };
  if (look.kind === 'drawn') return { src: baked?.key === key ? baked.src : null, lib: false };
  return { src: null, lib: false };
}

function Portrait(p: { item: CharacterItem; css: number; class?: string }): VNode {
  useLooksVersion();
  const pic = usePortrait(lookOf(p.item), p.css);
  return (
    <span class={'wc-ch-por' + (pic.lib ? ' is-lib' : '') + (p.class ? ' ' + p.class : '')} data-look={pic.lib ? 'lib' : 'drawn'}>
      {pic.src && <img src={pic.src} alt="" draggable={false} />}
    </span>
  );
}

// ------------------------------------------------------------ the overview

export const CharactersFrame = lookFrame(function CharactersFrame(): VNode {
  const nav = useNav();
  const isTop = useIsTop();
  const list = useRecords();
  const runs = useRunCounts();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (isTop) setNow(Date.now());
  }, [isTop, list]);
  const items = useMemo(() => orderCharacters(list ?? []), [list]);
  const slips = useMemo(() => items.map((it) => slipView(it, now)), [items, now]);
  const [cur, setCur] = useState<string | null>(null);
  const at = Math.max(0, cur === null ? 0 : slips.findIndex((s) => s.key === cur));
  const grid = useRef<HTMLDivElement>(null);
  const open = (key: string): void => {
    const it = items.find((i) => characterKey(i.name) === key);
    if (it) nav.push(<CharacterFrame name={it.name} />);
  };
  const runsTotal = runs ? items.reduce((n, it) => n + (runs.get(characterKey(it.name)) ?? 0), 0) : null;

  useKeys((e, nk) => {
    if (nk === 'back' || slips.length === 0) return false;
    const move = (i: number): true => {
      setCur(slips[Math.max(0, Math.min(slips.length - 1, i))]!.key);
      return true;
    };
    const cols = columns(grid.current);
    switch (nk) {
      case 'left':
        return move(at - 1);
      case 'right':
        return move(at + 1);
      case 'up':
        return at - cols >= 0 ? move(at - cols) : true;
      case 'down':
        return at + cols < slips.length ? move(at + cols) : true;
      case 'home':
        return move(0);
      case 'end':
        return move(slips.length - 1);
      case 'tab':
        return move((at + 1) % slips.length);
      case 'backtab':
        return move((at - 1 + slips.length) % slips.length);
      case 'activate':
        if (!e.repeat) open(slips[at]!.key);
        return true;
    }
    return false;
  });

  // The cursor's slip stays in view.
  useLayoutEffect(() => {
    grid.current?.querySelector('.wc-ch-slip.is-sel')?.scrollIntoView?.({ block: 'nearest' });
  }, [at]);

  const name = accountState().name ?? '';
  return (
    <Box title="Characters" size="large" maxWidth={HISTORY_MAX_W} onBack={() => nav.pop()} class="wc-ch" winClass="wc-ch-win is-overview">
      <BoxBody class="wc-ch-body" bodyRef={undefined}>
        <div class="wc-ch-ohead" data-page="characters">
          <span class="wc-ch-hname" data-account-name="">
            {name}
          </span>
          <span class="wc-ch-hsub" data-count={list ? items.length : undefined}>
            {list ? countWords(items.length) : 'Reading…'}
          </span>
        </div>
        {list && items.length === 0 ? (
          <p class="wc-lk-empty wc-ch-empty" data-empty="">
            {EMPTY_WORDS}
          </p>
        ) : (
          <div class="wc-ch-grid" ref={grid} role="list" aria-label="Characters">
            {slips.map((s, i) => (
              <Slip key={s.key} view={s} item={items[i]!} selected={i === at} onSelect={() => setCur(s.key)} onOpen={() => open(s.key)} />
            ))}
          </div>
        )}
      </BoxBody>
      <BoxFoot class="wc-ch-foot">
        <LookFlash class="wc-ch-flash" />
        <span class="wc-ch-footw" data-runs={runsTotal ?? undefined}>
          {footWords(runsTotal)}
        </span>
      </BoxFoot>
    </Box>
  );
});

/** The grid's columns, from the slips' rows (1 without slips). */
function columns(grid: HTMLElement | null): number {
  const els = grid ? [...grid.querySelectorAll<HTMLElement>('.wc-ch-slip')] : [];
  const top = els[0]?.offsetTop ?? 0;
  const n = els.findIndex((el) => el.offsetTop !== top);
  return n <= 0 ? Math.max(1, els.length) : n;
}

function Slip(p: { view: SlipView; item: CharacterItem; selected: boolean; onSelect(): void; onOpen(): void }): VNode {
  const v = p.view;
  return (
    <article
      class={'wc-ch-slip' + (p.selected ? ' is-sel' : '')}
      role="listitem"
      data-char={v.key}
      aria-current={p.selected ? 'true' : undefined}
      onMouseDown={(e) => e.preventDefault()}
      onPointerMove={(e) => {
        if (e.pointerType !== 'touch' && !p.selected) p.onSelect();
      }}
      onClick={(e) => {
        e.stopPropagation();
        p.onSelect();
        p.onOpen();
      }}
    >
      <i class="wc-ch-c c1" />
      <i class="wc-ch-c c2" />
      <i class="wc-ch-c c3" />
      <i class="wc-ch-c c4" />
      <Portrait item={p.item} css={112} />
      <div class="wc-ch-sbody">
        <div class="wc-ch-l1">
          <span class="wc-ch-name">{v.name}</span>
          <span class="wc-ch-lvl" data-level={v.level}>
            <small>L</small>
            {v.level}
          </span>
        </div>
        <div class="wc-ch-l2">{v.line}</div>
        <div class="wc-ch-strip" data-strip="">
          {v.strip.map((c) => (
            <span key={c.key} title={`${c.title} ${c.value}`}>
              <i>{c.label}</i>
              <b>{c.value}</b>
            </span>
          ))}
        </div>
        <div class="wc-ch-l4">
          <span>{v.played}</span>
          <span>{v.place}</span>
        </div>
      </div>
    </article>
  );
}

// ------------------------------------------------------------ the character page

type Btn = 'PORTRAIT' | 'RUNS' | 'REMOVE';

export const CharacterFrame = lookFrame(function CharacterFrame(p: { name: string }): VNode {
  const nav = useNav();
  const key = characterKey(p.name);
  const [item, setItem] = useState<CharacterItem | null | undefined>(undefined);
  const runs = useRunCounts();
  const runCount = runs ? (runs.get(key) ?? 0) : null;
  const [at, setAt] = useState<Btn | null>(null);
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const notes = useNotes(key, item ?? null);
  useEffect(() => {
    let live = true;
    const read = (): void =>
      void characterStore()
        .get(key)
        .then((it) => live && setItem(it));
    read();
    const off = onCharactersChanged(read);
    return () => {
      live = false;
      off();
    };
  }, [key]);

  const portrait = (): void => openPortrait(nav, p.name);
  const showRuns = (): void => {
    if (runCount) openHistory(nav, 'sessions', { character: item?.name ?? p.name });
  };
  const remove = (): void => {
    nav.push(
      <RemoveDialog
        name={item?.name ?? p.name}
        done={(yes) => {
          if (!yes) return;
          void notes.flush().then(async () => {
            await characterStore().remove(key);
            nav.pop();
            nav.flash(`${item?.name ?? p.name} was removed from your characters.`, 'ok');
          });
        }}
      />,
      { overlay: true },
    );
  };
  const press: Record<Btn, () => void> = { PORTRAIT: portrait, RUNS: showRuns, REMOVE: remove };
  const order: Btn[] = ['PORTRAIT', 'RUNS', 'REMOVE'];

  useKeys((e, nk) => {
    if (inTextField(e.target)) return false;
    if (nk === 'back') return false;
    const d = nk === 'tab' || nk === 'right' || nk === 'down' ? 1 : nk === 'backtab' || nk === 'left' || nk === 'up' ? -1 : 0;
    if (d !== 0) {
      const i = at ? order.indexOf(at) : -1;
      setAt(order[i < 0 ? (d > 0 ? 0 : order.length - 1) : (i + d + order.length) % order.length]!);
      return true;
    }
    if (nk === 'activate') {
      if (at && !e.repeat) press[at]();
      return true;
    }
    const l = letterOf(e);
    if (l === 'p' || l === 'r') {
      if (!e.repeat) (l === 'p' ? portrait : showRuns)();
      return true;
    }
    if (l === 'n') {
      notesRef.current?.focus();
      return true;
    }
    return false;
  });

  return (
    <Box title="Characters" size="large" maxWidth={HISTORY_MAX_W} onBack={() => nav.pop()} class="wc-ch" winClass="wc-ch-win is-page">
      <BoxBody class="wc-ch-body">
        {item === undefined ? (
          <p class="wc-lk-empty">Reading…</p>
        ) : item === null ? (
          <p class="wc-lk-empty" data-gone="">
            {p.name} is not among your characters.
          </p>
        ) : (
          <CharacterPage
            item={item}
            runs={runCount}
            at={at}
            press={press}
            notes={notes}
            notesRef={(el) => {
              notesRef.current = el;
            }}
          />
        )}
      </BoxBody>
      <LookFlash class="wc-ch-pflash" />
    </Box>
  );
});

/**
 * The seam for part E's look page ("Look for <Name>" in the big frame).
 * Until it is built PORTRAIT says where a portrait is chosen today.
 */
export function openPortrait(nav: Nav, name: string): void {
  nav.flash(`${name}'s portrait is chosen in the game for now: click the portrait in the Character pane.`, 'ok', 8000);
}

interface Notes {
  text: string;
  onInput(v: string): void;
  onCommit(): void;
  /** Saves what waits now. */
  flush(): Promise<void>;
}

/**
 * The notes: typed here, saved `NOTES_SAVE_MS` after the last key and on
 * leaving the field; a record read again (a pull) puts its notes in only
 * while nothing typed here waits.
 */
function useNotes(key: string, item: CharacterItem | null): Notes {
  const [text, setText] = useState('');
  const dirty = useRef(false);
  const latest = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const theirs = item?.notes.text;
  useEffect(() => {
    if (theirs === undefined || dirty.current) return;
    latest.current = theirs;
    setText(theirs);
  }, [theirs, item?.notes.at]);
  const save = (): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return saving.current;
    const t = latest.current;
    saving.current = saving.current.then(async () => {
      const it = await characterStore().edit(key, (cur) => ({ ...cur, notes: { text: t, at: Math.max(Date.now(), cur.notes.at + 1) } }));
      if (latest.current === t) dirty.current = false;
      void it;
    });
    return saving.current;
  };
  // Leaving the page saves what waits.
  useEffect(
    () => () => {
      void save();
    },
    [],
  );
  return {
    text,
    onInput(v) {
      const t = v.slice(0, NOTES_MAX);
      latest.current = t;
      dirty.current = true;
      setText(t);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void save(), NOTES_SAVE_MS);
    },
    onCommit: () => void save(),
    flush: save,
  };
}

function Ring(p: { item: CharacterItem }): VNode | null {
  const r = ringOf(p.item.snap);
  if (!r) return null;
  const r1 = 16.2;
  const r2 = 13.4;
  const L1 = 2 * Math.PI * r1;
  const L2 = 2 * Math.PI * r2;
  return (
    <span class="wc-ch-ring" title={r.tip} data-level={r.level}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle class="t" cx="18" cy="18" r={r1} />
        <circle class="x" cx="18" cy="18" r={r1} stroke-dasharray={`${L1 * r.xp} ${L1}`} />
        <circle class="tt" cx="18" cy="18" r={r2} />
        <circle class="p" cx="18" cy="18" r={r2} stroke-dasharray={`${L2 * r.tp} ${L2}`} />
      </svg>
      <b data-long={r.level > 99 ? '' : undefined}>{r.level}</b>
    </span>
  );
}

function Coins(p: { purse: Purse }): VNode {
  const parts: [number, string][] = [
    [p.purse.gold, 'g'],
    [p.purse.silver, 's'],
    [p.purse.copper, 'c'],
  ];
  return (
    <span class="wc-ch-purse">
      {parts.map(([n, k], i) =>
        n || i === 0 ? (
          <span key={k}>
            <b>{n.toLocaleString('en-US')}</b>
            <i class={'wc-ch-coin is-' + k} title={k === 'g' ? 'gold' : k === 's' ? 'silver' : 'copper'} />
          </span>
        ) : null,
      )}
    </span>
  );
}

function Leads(p: { leads: Lead[]; id: string }): VNode {
  return (
    <ul class="wc-ch-leads" data-leads={p.id}>
      {p.leads.map((l) => (
        <li key={l.key} data-lead={l.key} class={(l.tone ? ' is-' + l.tone : '') + (l.warn ? ' is-warn' : '')}>
          <span class="wc-ch-k">{l.label}</span>
          <i aria-hidden="true" />
          <span class="wc-ch-v" title={l.title}>{l.value.kind === 'text' ? l.value.text : l.value.kind === 'purse' ? <Coins purse={l.value.purse} /> : <span class="wc-ch-nil">{NONE}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

function CharacterPage(p: {
  item: CharacterItem;
  runs: number | null;
  at: Btn | null;
  press: Record<Btn, () => void>;
  notes: Notes;
  notesRef: (el: HTMLTextAreaElement | null) => void;
}): VNode {
  const it = p.item;
  const s = it.snap;
  const who = whoLine(s);
  const age = ageSection(s);
  const rows = statRows(s);
  return (
    <div class="wc-ch-page" data-page="character" data-char={characterKey(it.name)}>
      <div class="wc-ch-top">
        <header class="wc-ch-phead">
          <span class="wc-ch-pwrap">
            <Portrait item={it} css={178} class="is-big" />
            <Ring item={it} />
          </span>
          <div class="wc-ch-id">
            <span class="wc-ch-pname">{it.name}</span>
            {s.fullname && <span class="wc-ch-full">{s.fullname}</span>}
            {who && <span class="wc-ch-who">{who}</span>}
            <span class="wc-ch-asof">{asOfWords(s.at)}</span>
            <div class="wc-lk-btns wc-ch-btns">
              <GlassButton id="PORTRAIT" label="Portrait" letter="p" icon="cameo" small selected={p.at === 'PORTRAIT'} onClick={p.press.PORTRAIT} />
              <GlassButton
                id="RUNS"
                label="Runs"
                letter="r"
                icon="hourglass"
                small
                note={p.runs === null ? '' : String(p.runs)}
                disabled={!p.runs}
                selected={p.at === 'RUNS'}
                onClick={p.press.RUNS}
              />
              <GlassButton id="REMOVE" label="Remove" icon="trash" small danger title={`Remove ${it.name} from my characters`} selected={p.at === 'REMOVE'} onClick={p.press.REMOVE} />
            </div>
          </div>
        </header>
        <aside class="wc-ch-tlbox">
          <Rule title="Timeline" id="timeline" />
          <ol class="wc-ch-tl wc-lk-scroll" data-timeline="">
            {it.timeline.map((e) => (
              <li key={e.key} data-kind={e.kind}>
                <time>{dayWords(e.at)}</time>
                <span>{e.text}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
      <div class="wc-ch-cols">
        <section class="wc-ch-col1">
          <Rule title="Age" id="age" />
          {age ? (
            <>
              <div class="wc-ch-age" data-age="">
                <b>{age.years}</b>
                <span>y</span>
                <b>{age.months}</b>
                <span>m</span>
                <b>{age.days}</b>
                <span>d</span>
                {age.phase && <em>{age.phase + (age.next ? ` · ${age.next}` : '')}</em>}
              </div>
              {age.index >= 0 && (
                <div class="wc-ch-ages" data-phase={age.index + 1}>
                  {AGE_NAMES.map((n, i) => (
                    <span key={n} class={i < age.index ? 'is-past' : i === age.index ? 'is-now' : ''}>
                      {i === age.index && <i style={{ left: `${Math.round(age.into * 100)}%` }} />}
                      {n}
                    </span>
                  ))}
                </div>
              )}
              {age.mods && (
                <table class="wc-ch-tbl wc-ch-mods" data-mods="">
                  <thead>
                    <tr>
                      <th />
                      <th>HP</th>
                      <th>Mana</th>
                      <th>Moves</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th>Points</th>
                      {age.mods.points.map((m, i) => (
                        <td key={i} data-dir={m.dir || undefined}>
                          {m.text}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th>Regen</th>
                      {age.mods.regen.map((m, i) => (
                        <td key={i} data-dir={m.dir || undefined}>
                          {m.text}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              )}
            </>
          ) : (
            <p class="wc-ch-nil">{NONE}</p>
          )}
          <Rule title="Stats" id="stats" />
          <table class="wc-ch-tbl wc-ch-stats" data-stats="">
            <thead>
              <tr>
                <th />
                <th>
                  Base<small>%B</small>
                </th>
                <th>
                  Rerolled<small>%b</small>
                </th>
                <th>Trained</th>
                <th>Age</th>
                <th>
                  Current<small>%G</small>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} data-ability={r.key}>
                  <th>{r.label}</th>
                  <td data-col="base">{r.base}</td>
                  <td data-col="rerolled" class={r.rerolledMoved ? 'is-ch' : undefined}>
                    {r.rerolled}
                  </td>
                  <td data-col="trained" class={r.trainedMoved ? 'is-ch' : undefined}>
                    {r.trained}
                  </td>
                  <td data-col="age" class="is-age">
                    {r.age}
                  </td>
                  <td data-col="current" class="is-cur">
                    {r.current}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p class="wc-ch-legend">
            Base: at creation. Rerolled: after a reroll. Trained: current less age. Age: what <i>help age</i> gives now. Current: what the game uses.
          </p>
        </section>
        <section class="wc-ch-col2">
          <Rule title="Life and belongings" id="life" />
          <Leads leads={lifeLeads(s)} id="life" />
          <Rule title="Whereabouts" id="where" />
          <Leads leads={whereLeads(s)} id="where" />
        </section>
        <section class="wc-ch-col3">
          <Rule title="Notes" id="notes" />
          <TextArea
            id="notes"
            value={p.notes.text}
            maxLength={NOTES_MAX}
            mono
            placeholder={`Anything about ${it.name}…`}
            inputRef={p.notesRef}
            onInput={p.notes.onInput}
            onCommit={p.notes.onCommit}
          />
        </section>
      </div>
    </div>
  );
}

/** REMOVE's question (spec §5). */
const RemoveDialog = lookFrame(function RemoveDialog(p: { name: string; done(yes: boolean): void }): VNode {
  const nav = useNav();
  const close = (yes: boolean): void => {
    nav.pop();
    p.done(yes);
  };
  return (
    <Dialog
      title="Remove"
      dlg="remove-character"
      onCancel={() => close(false)}
      buttons={[
        { id: 'REMOVE', label: 'Remove', letter: 'r', primary: true, danger: true, run: () => close(true) },
        { id: 'CANCEL', label: 'Cancel', letter: 'c', run: () => close(false) },
      ]}
    >
      <p class="wc-lk-q">{removeWords(p.name)}</p>
    </Dialog>
  );
});
