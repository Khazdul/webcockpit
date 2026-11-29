// A character's portrait on the Characters pages (stage 84): the picture
// of a resolved look at a given size, and the level ring on its corner.
// Shared by the character page (characters.tsx) and its look page
// (character-look.tsx). The CSS is characters.css' (`wc-ch-por`,
// `wc-ch-ring`).

import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { pageLooks } from '../../characters/page-data';
import { ringOf } from '../../characters/view';
import type { CharacterItem } from '../../gmcp/character-record';
import { tokenUrl } from '../../looks/library';
import type { Look } from '../../looks/resolve';
import { portraitArt } from '../../panes/portraits';

/** A look's picture: a library file, an own image, or the engraved drawing baked at `css` px. */
export function usePortrait(look: Look, css: number): { src: string | null; lib: boolean } {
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

/** The level ring (the token's: gold xp through the level, teal tp toward the next), or nothing without a level. */
export function Ring(p: { item: CharacterItem }): VNode | null {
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
