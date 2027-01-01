// Profiles as plain tt++ files, `profiles/<name>.tin` in the app's folder:
// the web client's export format, so a file goes both ways. What of
// `ProfileStore` (src/profiles/store.ts) the app uses, with its rules.

import { type ProfileRecord, DEFAULT_PROFILE, PROFILE_TEMPLATE, ProfileError, ProfileStore, compareNames, nameError, nameFromFileName, seedProfiles, uniqueName } from '../../src/profiles';
import { stripSend } from '../../src/profiles/migrate';
import { putFile, removeFile } from './disk';
import { Unsaved } from './unsaved';

/** The part of the store both kinds have. */
export type Profiles = Pick<ProfileStore, 'list' | 'get' | 'create' | 'save' | 'rename' | 'remove' | 'importFile' | 'subscribe'>;

const file = (name: string): string => `profiles/${name}.tin`;

export class FileProfiles implements Profiles {
  private readonly listeners = new Set<(name: string, text: string) => void>();
  /** A text the disk does not take now waits in `unsaved`, and is what is read. */
  constructor(private readonly unsaved = new Unsaved({ say: () => {}, mark: () => {}, write: putFile })) {
    if (this.files().length === 0) for (const p of seedProfiles()) unsaved.write(file(p.name), p.text);
  }

  async names(): Promise<string[]> {
    return this.files();
  }
  private files(): string[] {
    // (One that is on its way to the disk is there too.)
    return [...new Set([...host.list('profiles'), ...this.unsaved.names('profiles/')])]
      .filter((f) => f.endsWith('.tin'))
      .map((f) => f.slice(0, -4))
      .sort();
  }

  async text(name: string): Promise<string | null> {
    return /^[\w -]+$/.test(name) ? (this.unsaved.waiting(file(name)) ?? host.read(file(name))) : null;
  }

  async get(name: string): Promise<ProfileRecord | null> {
    const text = await this.text(name);
    const at = host.changed(file(name));
    return text === null ? null : { id: name, name, text, created: at, modified: at };
  }
  async list(): Promise<ProfileRecord[]> {
    const all = await Promise.all(this.files().map((n) => this.get(n)));
    return all.filter((p) => p !== null).sort((a, b) => compareNames(a.name, b.name));
  }

  private free(name: string, except?: string): void {
    const err = nameError(name, this.files(), except);
    if (err) throw new ProfileError(err);
  }
  async create(name: string, text: string = PROFILE_TEMPLATE): Promise<ProfileRecord> {
    this.free(name);
    await putFile(file(name), text);
    return (await this.get(name))!;
  }
  async save(name: string, text: string): Promise<void> {
    this.unsaved.write(file(name), text);
    for (const fn of [...this.listeners]) fn(name, text);
  }
  async rename(from: string, to: string): Promise<void> {
    if (from === to) return;
    if (from === DEFAULT_PROFILE) throw new ProfileError('The default profile cannot be renamed.');
    const text = await this.text(from);
    if (text === null) throw new ProfileError(`No profile "${from}".`);
    this.free(to, from);
    await putFile(file(to), text);
    this.unsaved.drop(file(from));
    await removeFile(file(from));
  }
  async remove(name: string): Promise<void> {
    if (name === DEFAULT_PROFILE) throw new ProfileError("You can't delete the default profile.");
    this.unsaved.drop(file(name));
    await removeFile(file(name));
  }
  async importFile(fileName: string, text: string): Promise<string> {
    const name = uniqueName(nameFromFileName(fileName), this.files());
    await putFile(file(name), stripSend(text));
    return name;
  }
  subscribe(fn: (name: string, text: string) => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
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
