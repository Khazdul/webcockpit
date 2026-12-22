// Profiles as plain tt++ files, `profiles/<name>.tin` in the app's folder:
// the web client's export format, so a file goes both ways. The part of
// `ProfileStore` the write-back uses (src/app/writeback.ts).

import { type ProfileStore, seedProfiles } from '../../src/profiles/store';

const file = (name: string): string => `profiles/${name}.tin`;

export class FileProfiles {
  constructor() {
    if (this.names().length === 0) for (const p of seedProfiles()) host.write(file(p.name), p.text);
  }

  names(): string[] {
    return host
      .list('profiles')
      .filter((f) => f.endsWith('.tin'))
      .map((f) => f.slice(0, -4))
      .sort();
  }

  text(name: string): string | null {
    return /^[\w -]+$/.test(name) ? host.read(file(name)) : null;
  }

  async get(name: string): Promise<{ name: string; text: string } | undefined> {
    const text = this.text(name);
    return text === null ? undefined : { name, text };
  }

  async save(name: string, text: string): Promise<void> {
    host.write(file(name), text);
  }

  asStore(): ProfileStore {
    return this as unknown as ProfileStore;
  }
}
