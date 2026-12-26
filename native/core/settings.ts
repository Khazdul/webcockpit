// The app's settings and pane layout in the account: an item of their own,
// beside the web client's desktop, tablet and phone. The two never meet:
//
// - The web client does not know the type `native`. Its engine keeps such an
//   item unread and leaves it alone, without a word (state `unreadable`).
//   It must not learn to store it: a tab of an older version beside it
//   shares its database, would not list the item, and would so delete it.
// - The app likewise reads no other type, and leaves the web's alone.
//
// In the app's own store they are the record `main`, as the web's are.
// Windows of their own and the profile chosen (settings.json) are this
// machine's, and stay here.

import { SETTINGS_KEY } from '../../src/settings/store';
import { STORE } from '../../src/core/db';
import type { OpenDb } from '../../src/cloud/space/local';
import { type KindSpec, settingsSpec } from '../../src/cloud/sync/items';
import type { Body, LocalItems } from '../../src/cloud/sync/types';

const TYPE = 'native';

export const nativeSettingsSpec: KindSpec = {
  ...settingsSpec,
  key: () => TYPE,
  decode(raw) {
    if ((raw as { type?: unknown } | null)?.type !== TYPE) return { ok: false, why: 'unreadable' };
    // (Its other checks are the web's, which wants one of its own types.)
    const d = settingsSpec.decode({ ...(raw as object), type: 'desktop' });
    return d.ok ? { ok: true, body: { ...d.body, type: TYPE } as Body } : d;
  },
};

const ask = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/**
 * The web's settings, as the app takes them once for its own: without the
 * mark that Character effects and Balloons stand by themselves
 * (`weather.apart`, ADR 0217), which is the web's. In the app's record it
 * will say that the app's own pair (weather-own.ts) has been taken in.
 */
export function withoutApart(record: unknown): unknown {
  const w = (record as { weather?: unknown } | null)?.weather;
  if (typeof w !== 'object' || w === null) return record;
  const { apart: _, ...weather } = w as Record<string, unknown>;
  return { ...(record as object), weather };
}

export class NativeSettings {
  private seen: string | undefined;
  /** An account's settings were taken into the store. */
  taken = false;

  /** `untouched`: the store holds only what a new folder starts with, which gives way to the account's. */
  constructor(
    private readonly open: OpenDb,
    private readonly took: (record: unknown) => Promise<void>,
    public untouched: boolean,
  ) {}

  /** `local`, with the app's own settings as its `settings`. */
  over(local: LocalItems): LocalItems {
    return {
      list: (kind, o) => (kind === 'settings' ? this.list() : local.list(kind, o)),
      write: (kind, batch) => (kind === 'settings' ? this.write(batch.put[0]) : local.write(kind, batch)),
    };
  }

  private async list(): ReturnType<LocalItems['list']> {
    const record = await ask((await this.open()).transaction(STORE.settings).objectStore(STORE.settings).get(SETTINGS_KEY));
    this.seen = JSON.stringify(record);
    return record && !this.untouched ? [{ key: TYPE, body: { type: TYPE, record } as unknown as Body }] : [];
  }

  /** (A delete is not followed: an app has settings.) */
  private async write(body: Body | undefined): Promise<void> {
    if (!body) return;
    const { record } = body as unknown as { record: unknown };
    const os = (await this.open()).transaction(STORE.settings, 'readwrite').objectStore(STORE.settings);
    // Changed since the engine looked: that change wins, and goes up next time.
    if (!this.untouched && JSON.stringify(await ask(os.get(SETTINGS_KEY))) !== this.seen) return;
    await ask(os.put(record, SETTINGS_KEY));
    this.untouched = false;
    this.taken = true;
    await this.took(record);
  }
}
