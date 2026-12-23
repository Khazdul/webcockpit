// Who looks how: the looks the player chose in the web client, and other
// players' (src/looks, ADR 0169 to 0176), for every pane that draws one.
// `self` and `member` say what a character's look is, by the web's one
// resolver; `face` gives the picture that is there to draw it with.
//
// Chosen in ui/look-picker.ts, kept in the store and synced by cloud.ts. The
// directory of shared looks is asked for others', and told of the character
// being played as the web client tells it (src/looks/directory-feed.ts): only
// with the switch `character.shareLook`, and only where Rust lets it out
// (`allowed` in app/src/cloud.rs, open when `looks` may be written). Without
// `--cloud` nothing is asked or told.
//
// Pictures outside public/ (the player's own images, other players' shared
// ones) go to the painting thread as bytes, which says if one can be drawn;
// until then, and if not, the automatic look stands in. All of it happens in
// timers of its own: nothing here is waited for.

import manifest from '../../public/tokens/tokens.json';
import { LOOK_IMAGE_ID_PATTERN, LOOK_SHARED_IMAGE_MAX_BYTES, LOOK_SHARED_IMAGE_PX, lookImageUrl } from '../../shared/cloud/api';
import { configAnswer } from '../../src/cloud/config';
import type { GameState } from '../../src/gmcp/state';
import type { Member } from '../../src/gmcp/group';
import { LOOK_CACHE_STORAGE, LookDirectory, RETRY_MS, TIMEOUT_MS } from '../../src/looks/directory';
import { attachDirectory } from '../../src/looks/directory-feed';
import { OwnImages, fromBase64 } from '../../src/looks/images';
import { type Library, type LibraryManifest, loadLibrary, libraryOf, tokenUrl } from '../../src/looks/library';
import { type Look, autoSelf, resolveSelf } from '../../src/looks/resolve';
import { LooksStore } from '../../src/looks/store';
import { type TokenEnv, type TokenView, tokenView } from '../../src/panes/group-model';
import { lookKey } from '../../src/panes/token-model';
import type { PortraitSize } from '../../src/panes/portraits';
import type { SettingsStore } from '../../src/settings/store';
import { currentSpace } from '../../src/core/space';
import { cutPicture } from './own-picture';
import { engraving } from './ui/art';
import { SharedPictures } from './shared-pictures';

/** What a look is drawn with: the look itself, or the one that stands in for it. */
export interface Face {
  look: Look;
  /** SVG that fills 200 × 200, or a picture's place; null: none (yet), or a type icon. */
  art: { svg: string } | { image: string } | null;
}

/** What a face draws, as a short key. */
export const faceSig = (f: Face): string => `${lookKey(f.look)}|${f.art ? ('image' in f.art ? f.art.image : 'svg') : '-'}`;

/** Pictures the painting thread holds. */
const HELD = 160;
/** Between the end of one picture's work and the next one's. */
const GAP_MS = 20;

type Held = { href: string | null; again: number };

export class Looks {
  readonly store: LooksStore;
  readonly library: Library = libraryOf(manifest as unknown as LibraryManifest);
  private readonly held = new Map<string, Held>();
  private readonly queue: { name: string; look: Look }[] = [];
  private busy = false;
  private readonly shared = new SharedPictures();
  private readonly env: TokenEnv;

  constructor(
    private readonly game: GameState,
    settings: Pick<SettingsStore, 'get' | 'subscribe'>,
    openDb: () => Promise<IDBDatabase>,
    /** Not for a played run's: what is in one is nobody's news. */
    tells = true,
  ) {
    this.store = new LooksStore({ openDb, images: new OwnImages({ openDb, enabled: currentSpace().kind === 'account' }) });
    this.env = { looks: this.store, library: this.library, hue: (id) => game.groupTable.colorOf(id) };
    // For the shared code that asks for the manifest itself (the map's feed).
    void loadLibrary((async () => ({ ok: true, json: async () => manifest })) as unknown as typeof fetch);
    this.dir = tells && host.cloud()
      ? new LookDirectory({
          enabled: async () => (await configAnswer())?.flags.looks === true,
          space: () => (currentSpace().kind === 'account' ? 'account' : 'device'),
          storage: localStorage,
        })
      : null;
    this.told = !!this.dir && host.cloudWrites().includes('looks');
    if (this.dir) this.connect(settings);
  }

  /** Something may look otherwise now. */
  subscribe(fn: () => void): void {
    this.listeners.add(fn);
    this.store.subscribe(fn);
  }
  private readonly listeners = new Set<() => void>();

  // ---------------------------------------------------------- the directory

  private readonly dir: LookDirectory | null;
  /** Choices go to the account, and the character's look to the directory; else they stay in this app. */
  readonly told: boolean;

  private connect(settings: Pick<SettingsStore, 'get' | 'subscribe'>): void {
    const dir = this.dir!;
    const images = this.told && host.cloudWrites().includes('lookImage');
    this.store.directory = {
      lookup: (n) => dir.lookup(n),
      refused: (n) => dir.refused(n),
      wantNames: (names) => dir.wantNames(names),
      imageBlocked: (n, ref) => dir.imageBlocked(n, ref),
      ...(images ? { dropImage: (ref) => dir.dropImage(ref) } : {}),
    };
    attachDirectory({
      game: this.game,
      looks: this.store,
      settings,
      dir: {
        report: (r) => void (this.told && dir.report(r)),
        unshare: () => void (this.told && dir.unshare()),
        wantNames: (names) => dir.wantNames(names),
        subscribe: (fn) => dir.subscribe(fn),
        ...(images ? { shareImage: (name, ref, make) => dir.shareImage(name, ref, make) } : {}),
      },
      copy: (id) => async () => {
        const file = await this.bytes({ kind: 'own', id, from: 'choice' });
        const got = file && (await cutPicture(file, null, LOOK_SHARED_IMAGE_PX, LOOK_SHARED_IMAGE_MAX_BYTES));
        return got instanceof Uint8Array ? { type: 'image/jpeg', bytes: got } : null;
      },
    });
  }

  /** Just before a login: the guest's rows go, by the guest's key, so that the account can tell of the same names (ADR 0173). */
  async release(): Promise<void> {
    if (this.told) await this.dir!.releaseDevice().catch(() => {});
  }

  /** Logging out: what was fetched of others goes too. The account's own goes with its database. */
  async forget(): Promise<void> {
    localStorage.removeItem(LOOK_CACHE_STORAGE);
    await this.shared.clear();
  }

  // ------------------------------------------------------------- the looks

  /** The played character's look, and the automatic one. */
  self(): { look: Look; alt: Look } {
    const v = this.game.char.view();
    const input = { mode: 'live' as const, choice: this.store.lookFor(v.name), race: v.race, subrace: v.subrace, sex: this.game.sex, library: this.library, ownImages: this.store.ownIds() };
    return { look: resolveSelf(input), alt: autoSelf(input) };
  }

  /** A group member's (or any other character's: its name and type are enough), with its ring and label. */
  member(m: Member): TokenView {
    return tokenView(m, this.env);
  }

  /** What to draw `look` with. `size`: the library's 256 px picture or the 128 px one, and the engraving's detail. */
  face(look: Look, alt: Look, size: 'p' | 't', detail: PortraitSize = 'medium'): Face {
    if (look.kind === 'own' || look.kind === 'pub') {
      const image = this.picture(look);
      return image ? { look, art: { image } } : this.face(alt.kind === 'own' || alt.kind === 'pub' ? { kind: 'icon', from: 'icon' } : alt, alt, size, detail);
    }
    if (look.kind === 'lib') return { look, art: { image: tokenUrl(look.id, size, '') } };
    if (look.kind === 'icon') return { look, art: null };
    const svg = engraving(look.portrait, look.sex, detail, () => this.changed());
    return { look, art: svg ? { svg } : null };
  }

  // ---------------------------------------------------------- the pictures

  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  /** The picture's place for the painting thread, once that has it. */
  private picture(look: Look & { kind: 'own' | 'pub' }): string | null {
    // (An image may be changed under the same id, by another device.)
    const own = look.kind === 'own' ? this.store.images?.get(look.id)?.webp : '';
    if (own === undefined) return null;
    const name = `${look.kind}:${look.id}${own && `:${own.length}:${own.slice(-16)}`}`;
    let h = this.held.get(name);
    if (h && Date.now() < h.again) {
      // The one used last goes last.
      this.held.delete(name);
      this.held.set(name, h);
      return h.href;
    }
    this.held.delete(name);
    this.held.set(name, (h = { href: null, again: Infinity }));
    this.queue.push({ name, look });
    this.next();
    for (const [old, { href }] of this.held) {
      if (this.held.size <= HELD) break;
      this.held.delete(old);
      if (href) void paintPicture(old, null);
    }
    return null;
  }

  /** One at a time, each in a turn of its own. */
  private next(): void {
    if (this.busy || this.queue.length === 0) return;
    this.busy = true;
    setTimeout(() => {
      const { name, look } = this.queue.shift()!;
      void this.take(name, look)
        .catch(() => Date.now() + RETRY_MS)
        .then((again) => {
          const h = this.held.get(name);
          if (h) h.again = again;
          this.busy = false;
          if (h?.href) this.changed();
          this.next();
        });
    }, GAP_MS);
  }

  /** Gives the picture to the painting thread. Until when its answer holds. */
  private async take(name: string, look: Look): Promise<number> {
    const b = await this.bytes(look);
    if (!b) return Date.now() + RETRY_MS;
    if (await paintPicture(name, b)) {
      const h = this.held.get(name);
      if (h) h.href = `held:${name}`;
      else void paintPicture(name, null);
    }
    return Infinity;
  }

  /** An own or a shared image's file, or null. */
  async bytes(look: Look): Promise<Uint8Array | null> {
    if (look.kind === 'own') {
      const r = this.store.images?.get(look.id);
      return r ? fromBase64(r.webp) : null;
    }
    if (look.kind !== 'pub' || !LOOK_IMAGE_ID_PATTERN.test(look.id) || !host.cloud()) return null;
    return this.shared.get(look.id, async () => {
      const r = await fetch(lookImageUrl(look.id), { credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) });
      return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
    });
  }
}
