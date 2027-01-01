// The app's files, written on a thread of their own (app/src/files.rs) in the
// order they are asked for: nothing here waits for the disk, and the game's
// text goes on. The promise says when it is there, or why it could not be.

const did = async (start: (id: number) => void): Promise<void> => void (await answered(start));

/** Replaces a file in the app's folder whole. `soon`: it may be lost with the machine's power. */
export const putFile = (path: string, text: string, soon = false): Promise<void> => did((id) => host.write(id, path, text, soon));
export const removeFile = (path: string): Promise<void> => did((id) => host.remove(id, path));
/** A place the player chose. */
export const exportFile = (path: string, text: string): Promise<void> => did((id) => host.userWrite(id, path, text));

/** For what is kept from before there is anybody to tell of a full disk; main.ts lays its `Unsaved` here. */
export const keeper = {
  write: (path: string, text: string): void => void putFile(path, text).catch((e: unknown) => console.info(e instanceof Error ? e.message : String(e))),
};
