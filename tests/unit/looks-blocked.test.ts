// A blocked shared image, the client's side (stage 81 part F, ADR 0177):
// a PUT refused as `image_blocked` or `images_blocked` is remembered for the
// session and on the device (BLOCK_MS), not sent again, and told to the
// picker; another 403 is tried again later; the memory survives a reload,
// expires, and ignores what is not one; the words.
import { describe, expect, it } from 'vitest';
import { BLOCK_MS, LOOK_BLOCK_STORAGE, LookDirectory, RETRY_MS } from '../../src/looks/directory';
import { BLOCKED_IMAGES_WORDS, BLOCKED_IMAGE_WORDS, blockedWords } from '../../src/looks/mine';
import { LooksStore } from '../../src/looks/store';

const REF = 'AAAAAAAAAAAAAAAAAAAAAA';
const REF_B = 'BBBBBBBBBBBBBBBBBBBBBB';
const me = { name: 'Rasta', race: 'human' as const, subrace: 'dunadan' as const, sex: 'male' as const, token: null, own: true };
const copy = async () => ({ type: 'image/webp', bytes: new Uint8Array([1, 2, 3]) });

function memory(): Pick<Storage, 'getItem' | 'setItem'> & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

function rig(o: { image?: (url: string) => { status: number; body?: unknown }; storage?: ReturnType<typeof memory>; t?: { now: number } } = {}) {
  const urls: string[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const t = o.t ?? { now: 1_000_000 };
  const storage = o.storage ?? memory();
  const dir = new LookDirectory({
    enabled: () => true,
    space: () => 'account',
    storage,
    now: () => t.now,
    idle: (fn) => fn(),
    timer: (fn, ms) => timers.push({ fn, ms }),
    fetch: async (url, init) => {
      urls.push(`${init.method} ${url.split('?')[0]}`);
      const a = url.startsWith('/api/u/look/image') && init.method === 'PUT' ? (o.image?.(url) ?? { status: 200, body: { image: 'Q2xvdWRzQ2xvdWRzQ2xvdW' } }) : { status: 204 };
      return { ok: a.status < 300, status: a.status, json: async () => a.body };
    },
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  };
  const images = (): number => urls.filter((u) => u === 'PUT /api/u/look/image').length;
  return { dir, urls, timers, flush, images, storage, t };
}

const blocked = (code: string) => () => ({ status: 403, body: { error: code } });

describe('a copy refused as blocked', () => {
  it('image_blocked: not sent again this session, the picker is told, other images still go', async () => {
    const r = rig({ image: (url) => (url.includes(REF) ? blocked('image_blocked')() : { status: 200, body: { image: 'x' } }) });
    let told = 0;
    r.dir.subscribe(() => told++);
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.images()).toBe(1);
    expect(r.dir.imageBlocked('Rasta', REF)).toBe('image');
    expect(r.dir.imageBlocked('rasta', REF_B)).toBeNull();
    expect(r.dir.imageBlocked('Dubb', REF)).toBeNull();
    expect(told).toBe(1);
    // Chosen again (a report without `own` in between lets a sent copy go): still not sent.
    const { own: _, ...plain } = me;
    r.dir.report(plain);
    await r.flush();
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.images()).toBe(1);
    expect(r.timers).toEqual([]);
    // Another image of yours is not blocked.
    r.dir.shareImage('Rasta', REF_B, copy);
    await r.flush();
    expect(r.images()).toBe(2);
  });

  it('images_blocked: every image of the character is held back', async () => {
    const r = rig({ image: blocked('images_blocked') });
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.dir.imageBlocked('Rasta', REF)).toBe('owner');
    expect(r.dir.imageBlocked('Rasta', REF_B)).toBe('owner');
    expect(r.dir.imageBlocked('Rasta', null)).toBe('owner');
    r.dir.shareImage('Rasta', REF_B, copy);
    await r.flush();
    expect(r.images()).toBe(1);
  });

  it('another 403 (a refused Origin) is not a block: tried again later', async () => {
    const r = rig({ image: blocked('forbidden') });
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.dir.imageBlocked('Rasta', REF)).toBeNull();
    expect(r.timers.map((x) => x.ms)).toEqual([RETRY_MS]);
  });

  it('the device remembers it across a reload for BLOCK_MS; then the next session asks once more', async () => {
    const storage = memory();
    const t = { now: 1_000_000 };
    const a = rig({ image: blocked('image_blocked'), storage, t });
    a.dir.report(me);
    a.dir.shareImage('Rasta', REF, copy);
    await a.flush();
    expect(JSON.parse(storage.map.get(LOOK_BLOCK_STORAGE)!)).toEqual({ v: 1, blocks: { [`image|rasta|${REF}`]: 1_000_000 } });

    // A reload: a new directory on the same device sends nothing.
    t.now += BLOCK_MS - 1;
    const b = rig({ storage, t });
    expect(b.dir.imageBlocked('Rasta', REF)).toBe('image');
    b.dir.report(me);
    b.dir.shareImage('Rasta', REF, copy);
    await b.flush();
    expect(b.images()).toBe(0);

    // A day later (an unblock meanwhile): sent again, and taken.
    t.now += 2;
    const c = rig({ storage, t });
    expect(c.dir.imageBlocked('Rasta', REF)).toBeNull();
    c.dir.report(me);
    c.dir.shareImage('Rasta', REF, copy);
    await c.flush();
    expect(c.images()).toBe(1);
  });

  it('what is not a block in the storage is ignored', () => {
    const storage = memory();
    storage.setItem(
      LOOK_BLOCK_STORAGE,
      JSON.stringify({ v: 1, blocks: { 'image|rasta|short': 1, 'owner|r2': 1, 'image|dubb': 1, 'nope|rasta': 1, 'owner|zion': 'x', 'owner|zion|x': 1, [`image|rasta|${REF}`]: 2e6, 'owner|dubb': 999_000 } }),
    );
    const r = rig({ storage });
    expect(r.dir.imageBlocked('Rasta', REF)).toBeNull(); // from the future
    expect(r.dir.imageBlocked('Dubb', REF)).toBe('owner');
    expect(r.dir.imageBlocked('Zion', REF)).toBeNull();
    storage.setItem(LOOK_BLOCK_STORAGE, '{not json');
    expect(rig({ storage }).dir.imageBlocked('Dubb', REF)).toBeNull();
  });
});

describe('the store and the words', () => {
  it('LooksStore.shareBlocked asks the directory; none: null', () => {
    const store = new LooksStore();
    expect(store.shareBlocked('Rasta', REF)).toBeNull();
    store.directory = { lookup: () => null, refused: () => false, imageBlocked: (n, ref) => (n === 'Rasta' && ref === REF ? 'image' : null) };
    expect(store.shareBlocked('Rasta', REF)).toBe('image');
    expect(store.shareBlocked('Rasta', REF_B)).toBeNull();
  });

  it('the lines say what happened, and where to write', () => {
    expect(blockedWords('image')).toBe(BLOCKED_IMAGE_WORDS);
    expect(BLOCKED_IMAGE_WORDS).toBe('Not shown to other players: this image was blocked. Write to abuse@mumecockpit.com if you think this is wrong.');
    expect(blockedWords('owner')).toBe(BLOCKED_IMAGES_WORDS);
    expect(BLOCKED_IMAGES_WORDS).toContain('Your images are not shown to other players.');
  });
});

describe('a look changed and changed back before its report went', () => {
  it('the newest report is sent, not the one in between', async () => {
    const bodies: unknown[] = [];
    const dir = new LookDirectory({
      enabled: () => true,
      space: () => 'account',
      storage: null,
      idle: (fn) => fn(),
      fetch: async (_url, init) => {
        bodies.push(JSON.parse(init.body as string));
        return { ok: true, status: 204, json: async () => null };
      },
    });
    const flush = async (): Promise<void> => {
      for (let i = 0; i < 30; i++) await Promise.resolve();
    };
    dir.report(me);
    await flush();
    const { own: _, ...plain } = me;
    // Another look and the image again, before the first of them went.
    dir.report(plain);
    dir.report(me);
    await flush();
    expect(bodies.at(-1)).toMatchObject({ own: true });
  });
});
