/** What Rust gives the core (app/src/js_core.rs). */
interface Host {
  now(): number;
  timeOrigin(): number;
  log(s: string): void;
  encode(s: string): ArrayBuffer;
  decode(b: Uint8Array): string;
  decode16(b: Uint8Array): string;
  /** Events for the window: a JSON array (app/src/js_core.rs `Wire`). */
  emit(json: string): void;
  /** Opens the game connection; `coreNet` tells how it goes. */
  connect(): void;
  send(b: Uint8Array): void;
  close(): void;
  /** Files under the app's own folder; `null` when missing. Writing replaces the file whole, on a thread of its own: disk.ts. */
  read(path: string): string | null;
  /** Each answers by its number when it is done. `soon`: it may be lost with the machine's power. */
  write(id: number, path: string, text: string, soon: boolean): void;
  list(dir: string): string[];
  remove(id: number, path: string): void;
  /** `2026-12-27-ole` in `backup/` is whole: of that account's copies older ones than the last seven days' go (app/src/folder.rs). */
  tidyCopies(name: string): void;
  /** When a file was last written, ms since 1970; 0: not known. */
  changed(path: string): number;
  /** A file of the player's by its path (`~/...`): import and export of a profile only. */
  userRead(path: string): ArrayBuffer | null;
  userWrite(id: number, path: string, text: string): void;
  userList(dir: string): string[];
  /** The script an earlier start of the app went away in, or null; the one that runs now ('': none), false when it could not be written (app/src/running.rs). */
  leftRunning(): string | null;
  setRunning(name: string): boolean;
  random(n: number): ArrayBuffer;
  /** A packed message to the other thread: the core's to the map, the map's to the core. */
  post(b: ArrayBuffer): void;
  /** The map's thread only (app/src/map.rs). */
  inflate(b: Uint8Array, max: number): ArrayBuffer;
  /** SVG as premultiplied RGBA: width, height, pixels. */
  drawing(svg: string, w: number, h: number): [number, number, ArrayBuffer];
  /** A texture of this size to draw in (gives its framebuffer), and handing it to the window. */
  glBegin(w: number, h: number): number;
  glPresent(): void;
  /** The weather's thread only (app/src/sky.rs): the steps of gl-canvas.ts; rows of a canvas as RGBA; the canvases that are the picture now, 0 for an empty one. */
  skyPlay(steps: Float32Array): void;
  skyPixels(id: number, x: number, y: number, w: number, h: number, rows: Uint8Array, premultiplied?: boolean): void;
  /** `sheet`: the balloons', so many px of it in use, and what lies where (balloons.ts `PLACE` numbers each). */
  skyPresent(back: number, front: number, page: boolean, sheet?: number, used?: number, places?: Float32Array): void;
  /** For core/sky2: the framebuffers of the next picture, behind the text and over the panes, at these sizes; `skyPresent` with -1 for each hands them over (without it: the last picture again). */
  skyBegin(w: number, h: number, frontW: number, frontH: number): [number, number];
  /** The window shows its picture once more when it has shown this one. */
  skyAgain(): void;
  /** The computer is on mains, or has no battery. */
  onMains(): boolean;
  /** The map's thread only: its last picture has been on the screen (false: its pane or the window is not seen). */
  mapShown(): boolean;
  /** When that was (as `now`; 0: never), and how many pictures a second the screen has (0: not known). */
  mapScreen(): [number, number];
  /** What the map has reckoned, from one start to the next (map3d/kept.ts): a copy, or undefined; to keep it. */
  kept(name: string): unknown;
  keep(name: string, v: unknown): void;
  /** All that is kept of a map goes. */
  unkeep(map: string): void;
  /** Which look in 3D is being made ('': none), on the disk before the call ends; and which an earlier start began and never finished. */
  making(name: string): void;
  madeNot(): string;
  /** How far the game's text reaches on each row, logical px: y, x, y, x …; null: as when it was last asked. */
  textReach(): number[] | null;
  /** Has an SVG painted at `scale`; `skyDrawn` gets it. */
  skyArt(id: number, svg: string, scale: number): void;
  /** The core's: a packed message to the weather. */
  sky(b: ArrayBuffer): void;
  /** The menus (app/src/paint.rs): a sheet's picture from SVG, in logical px; canvas steps; the width of text. */
  sheet(id: string, z: number, hit: boolean, x: number, y: number, w: number, h: number, scale: number, opacity: number, svg: string, cut?: readonly number[]): void;
  unsheet(id: string): void;
  canvas(steps: string): void;
  /** A picture that is no file of public/ (core/cloud-shim.js `paintPicture`). */
  picture(id: number, name: string, file?: Uint8Array): void;
  /** app/src/image.rs; each answers by its number (`answered`). */
  pickImage(id: number): void;
  openImage(id: number, path?: string): void;
  cutImage(id: number, file: Uint8Array | null, x: number, y: number, side: number, px: number, most: number): void;
  /** Answers when what was given before is painted (`painted`). */
  painted(id: number): void;
  measure(family: string, bold: boolean, italic: boolean, size: number, spacing: number, text: string): number;
  /** The Lua runtime's wasm file. */
  luaWasm(): ArrayBuffer;
  /** Structured clone to bytes and back (V8's own format). */
  pack(v: unknown): ArrayBuffer;
  unpack(b: ArrayBuffer): unknown;
  /** Storage (app/src/store.rs): reading waits, writing does not. */
  dbMeta(db: string): ArrayBuffer | null;
  dbRecords(db: string, store: string): ArrayBuffer[];
  dbKeys(db: string, store: string): string[];
  dbRecord(db: string, store: string, key: string): ArrayBuffer | null;
  /** Key and record, key and record, … of the keys that begin with `from`; nothing while the disk lags behind. */
  dbRun(db: string, store: string, from: string): (string | ArrayBuffer)[];
  /** Says why and ends the app, saving nothing more. */
  fatal(why: string): void;
  /** One transaction. What the disk does not take is kept and tried again; `coreSaved` tells of it. */
  dbWrite(ops: DbOp[]): void;
  /** What the system is called: "Linux", "macOS", "Windows" (the core's and the map's threads). */
  system(): string;
  /** The account service's address, or null; the kinds that may be written there. */
  cloud(): string | null;
  cloudWrites(): string[];
  /** The heartbeat may go there. */
  cloudBeats(): boolean;
  /** The link's time may be asked for: a player's own game at MUME (app/src/link.rs). */
  linkTimed(): boolean;
  /** The desktop's keyring: one text for this service and folder. */
  secret(): string | null;
  setSecret(text: string): boolean;
  /** New versions (app/src/update.rs): this one's number and one that did not start here ('': none; `say`: the player has not heard it), as JSON; null: this app does not replace itself. */
  updates(): string | null;
  /** Each answers by its number. 200 with a newer version as JSON, or 204. */
  updateLook(id: number): void;
  /** Fetches what `updateLook` found, checks it and puts it in place: 200, or 204 when it was stopped. */
  updateFetch(id: number): void;
  updateStop(): void;
  /** Of it, 0 to 1. */
  updateSoFar(): number;
}
declare const host: Host;
/** core/cloud-shim.js */
declare function keyBytes(k: CryptoKey): Uint8Array<ArrayBuffer>;
declare function linkAsked(tag: string, signal: AbortSignal | null): Promise<unknown>;
declare function answered(start: (id: number) => void): Promise<{ status: number; body: ArrayBuffer }>;
declare function painted(): Promise<void>;
/** A file the player names, off the core's thread (cloud-shim.js); null: there is none. What is saved is theirs alone. */
declare function readUserFile(path: string): Promise<ArrayBuffer | null>;
declare function saveUserFile(path: string, bytes: Uint8Array): Promise<void>;
declare function paintPicture(name: string, file: Uint8Array | null): Promise<boolean>;
declare const session: { cookie: string; changed(): void };
type DbOp =
  | ['put', string, string, string, ArrayBuffer]
  | ['del', string, string, string]
  | ['clear', string, string]
  | ['keep', string, string[]] // the database's stores; others are dropped
  | ['meta', string, ArrayBuffer]
  | ['drop', string];
