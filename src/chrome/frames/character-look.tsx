// "Look for <Name>" (stage 84 part E, §6; the round 3 mockup's screen
// "Change portrait"): the look picker's content as a page of the start
// menu's frames, opened by PORTRAIT on a character page. It shares the
// in-game picker's state and parts (`usePickerModel`, `usePickerKeys`,
// `LibraryTab`, `MineTab`, `Token`; src/looks/picker.tsx), fed with the
// character record's race, subrace, sex and level instead of the game.
//
//   [Back]                  ( Look for Rasta )
//   PREVIEW ─────────     [Automatic] [Library] [My images]
//   ┌──────────────┐      chips · sex · Mounts/Mobs
//   │   portrait   │      [search]
//   │          (74)│      the grid, 7 columns at 1440 × 900 (it scrolls)
//   └──────────────┘
//   TOKEN ON MAP  IN THE GROUP PANE
//   ──────────────────────────────────────────────────────────────
//   (o) Show my look to other MUME Cockpit players    [Cancel] [Use this look]
//       the note
//
// - It opens on the tab of the stored look, nothing newly chosen.
// - The selection shows at once on the page behind (the looks store's
//   preview); Back, Esc and Cancel put back the look it opened with; Use
//   this look stores the selection (`looks`, synced as the game's picker
//   does) and goes back to the character page, which shows it.
// - Narrow (a phone, a narrow tablet): one column, the preview's three
//   pieces in a row as on the phone's look page (phone-page.tsx), the
//   body scrolls, the switch and the two keys stay in the foot.
// - Keys: the picker's own (Tab ring, ← → over the tabs, arrows in the
//   grid, Enter), Esc goes back.

import type { VNode } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { pageLooks } from '../../characters/page-data';
import { type CharacterItem, characterKey } from '../../gmcp/character-record';
import { MineTab } from '../../looks/mine';
import { AutoImg, LibraryTab, OwnSrc, type PickerModel, type PickerSubject, TABS, Token, usePickerKeys, usePickerModel } from '../../looks/picker';
import { AUTO } from '../../looks/types';
import { Box, BoxBody, BoxFoot, GlassButton, Rule, Toggle, lookFrame } from '../kit/look';
import { useNav } from '../kit/stack';
import { HISTORY_MAX_W } from './history-model';
import { Ring, usePortrait } from './character-portrait';
import './character-look.css';

export const CharacterLookFrame = lookFrame(function CharacterLookFrame(p: { item: CharacterItem }): VNode {
  const nav = useNav();
  const looks = pageLooks();
  const it = p.item;
  const subject = useMemo<PickerSubject>(() => ({ name: it.name, race: it.snap.race ?? null, subrace: it.snap.subrace ?? null, sex: it.snap.sex ?? null, level: it.snap.level ?? null }), [it]);
  const m = usePickerModel({
    who: { name: it.name, self: true },
    looks,
    subject,
    focusInput: () => {},
    // Logged in on the start page: nothing to leave for.
    canLeave: () => true,
    done: () => nav.pop(),
  });
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<string | null>(null);
  usePickerKeys(m, () => ref.current?.closest<HTMLElement>('.wc-chl'), setAt);
  const { sel, tab } = m;
  return (
    <OwnSrc.Provider value={(id) => looks.ownSrc(id)}>
      <Box title={`Look for ${m.name}`} size="large" maxWidth={HISTORY_MAX_W} onBack={() => nav.pop()} class="wc-ch wc-chl" winClass="wc-ch-win wc-chl-win">
        <BoxBody class="wc-chl-body">
          <div class="wc-looks wc-looks-vars wc-chl-page" ref={ref} data-page="character-look" data-char={characterKey(it.name)}>
            <LookPreview m={m} item={it} />
            <div class="wc-looks-main wc-chl-main">
              <div class="wc-looks-tabs" role="tablist" aria-label="Where the look comes from">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    data-tab={t.id}
                    aria-selected={tab === t.id ? 'true' : 'false'}
                    tabIndex={-1}
                    onClick={() => m.setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div class="wc-looks-pane" role="tabpanel" data-pane={tab}>
                {tab === 'auto' && (
                  <button type="button" class="wc-looks-auto" tabIndex={-1} aria-pressed={sel.src === 'auto' ? 'true' : 'false'} onClick={() => m.setSel(AUTO)}>
                    <AutoImg look={m.auto} />
                    <span>
                      <b>{m.autoTitle}</b>
                      <span class="wc-looks-d">{m.autoText}</span>
                    </span>
                  </button>
                )}
                {tab === 'lib' && <LibraryTab lib={m.lib} filter={m.filter} setFilter={m.setFilter} sel={sel} ring={m.ring} choose={m.setSel} />}
                {tab === 'mine' && (
                  <MineTab
                    looks={looks}
                    sel={sel}
                    choose={m.setSel}
                    keys={m.mineKeys}
                    canLeave={() => true}
                    self={m.name}
                    onRemoved={(id) => {
                      if (sel.src === 'own' && sel.id === id) m.setSel(AUTO);
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </BoxBody>
        <BoxFoot class="wc-chl-foot">
          <div class="wc-chl-share" data-row="character-share-look">
            <Toggle label="Show my look to other MUME Cockpit players" on={m.shareOn} only="switch" onChange={(on) => share(m, on)} />
            <div>
              <b>Show my look to other MUME Cockpit players</b>
              <span class="wc-chl-note">{m.shareNote}</span>
            </div>
          </div>
          <div class="wc-lk-btns wc-chl-btns">
            <GlassButton id="CANCEL" label="Cancel" selected={at === 'CANCEL'} onClick={() => m.finish(false)} />
            <GlassButton id="USE" label="Use this look" primary selected={at === 'USE'} onClick={() => m.finish(true)} />
          </div>
        </BoxFoot>
      </Box>
    </OwnSrc.Provider>
  );
});

/**
 * The share switch. Turned off here, with no game to hear the setting
 * (the game's directory feed sends the DELETE there), the rows and the
 * image's copy are removed at once all the same, as the privacy page
 * says. Turned on, the look is sent when the character is next in the
 * game.
 */
function share(m: PickerModel, on: boolean): void {
  m.toggleShare();
  if (!on) void import('../../looks/directory-app').then((d) => d.pageDirectory(() => false).unshare());
}

/** The preview column: the large portrait with the level ring, the map token, the Group row. */
function LookPreview(p: { m: PickerModel; item: CharacterItem }): VNode {
  const { m } = p;
  const big = usePortrait(m.shown, 236);
  const tileset = m.tileset.startsWith('shimrod') ? 'shimrod-summer' : m.tileset;
  const ground = `${(import.meta.env?.BASE_URL as string | undefined) ?? '/'}map/tilesets/previews/${tileset}.png`;
  const bar = (cls: string, pct: number): VNode => (
    <span class={'wc-looks-bar ' + cls}>
      <i style={{ width: `${Math.round(pct * 100)}%` }} />
    </span>
  );
  return (
    <section class="wc-chl-prev" aria-hidden="true">
      <Rule title="Preview" id="preview" class="wc-chl-rule" />
      <span class="wc-chl-pwrap">
        <span class={'wc-ch-por is-big wc-chl-por' + (big.lib ? ' is-lib' : '')} data-look={m.shown.kind}>
          {big.src && <img src={big.src} alt="" draggable={false} />}
        </span>
        <Ring item={p.item} />
      </span>
      <div class="wc-chl-pieces">
        <div class="wc-chl-piece">
          <span class="wc-looks-sub">Token on the map</span>
          <div class="wc-looks-mapbit" style={{ backgroundImage: `url("${ground}")` }}>
            <Token look={m.shown} d={35} ring={m.ring} />
          </div>
        </div>
        <div class="wc-chl-piece is-row">
          <span class="wc-looks-sub">In the Group pane</span>
          <div class="wc-looks-row">
            <Token look={m.shown} d={26} ring={m.ring} />
            <span class="wc-looks-row-b">
              <b>{m.name}</b>
              <span class="wc-looks-bars">
                {bar('is-hp', m.hp)}
                {m.mana !== null && bar('is-ma', m.mana)}
                {bar('is-mv', m.mv)}
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
