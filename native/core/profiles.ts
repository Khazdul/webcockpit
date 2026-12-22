// Profiles as plain tt++ files, `profiles/<name>.tin` in the app's folder:
// the web client's export format, so a file goes both ways. The part of
// `ProfileStore` the write-back uses (src/app/writeback.ts).

import { ProfileStore, seedProfiles } from '../../src/profiles/store';

const file = (name: string): string => `profiles/${name}.tin`;

export class FileProfiles {
  constructor() {
    if (this.files().length === 0) for (const p of seedProfiles()) host.write(file(p.name), p.text);
  }

  async names(): Promise<string[]> {
    return this.files();
  }
  private files(): string[] {
    return host
      .list('profiles')
      .filter((f) => f.endsWith('.tin'))
      .map((f) => f.slice(0, -4))
      .sort();
  }

  async text(name: string): Promise<string | null> {
    return /^[\w -]+$/.test(name) ? host.read(file(name)) : null;
  }

  async get(name: string): Promise<{ name: string; text: string } | undefined> {
    const text = await this.text(name);
    return text === null ? undefined : { name, text };
  }

  async save(name: string, text: string): Promise<void> {
    host.write(file(name), text);
  }

  asStore(): ProfileStore {
    return this as unknown as ProfileStore;
  }
}

/** An account's profiles: in its database, as on the web, so the sync finds them. */
export class AccountProfiles {
  readonly store = new ProfileStore();
  names = async (): Promise<string[]> => (await this.store.list()).map((p) => p.name).sort();
  text = async (name: string): Promise<string | null> => (await this.store.get(name))?.text ?? null;
  asStore = (): ProfileStore => this.store;
}
