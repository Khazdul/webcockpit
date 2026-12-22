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
  /** Files under the app's own folder; `null` when missing. Writing replaces the file whole. */
  read(path: string): string | null;
  write(path: string, text: string): void;
  list(dir: string): string[];
  random(n: number): ArrayBuffer;
  /** A packed message to the other thread: the core's to the map, the map's to the core. */
  post(b: ArrayBuffer): void;
  /** The map's thread only (app/src/map.rs). */
  inflate(b: Uint8Array, max: number): ArrayBuffer;
  /** A texture of this size to draw in, and handing it to the window. */
  glBegin(w: number, h: number): void;
  glPresent(): void;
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
  /** One transaction. */
  dbWrite(ops: DbOp[]): void;
}
declare const host: Host;
type DbOp =
  | ['put', string, string, string, ArrayBuffer]
  | ['del', string, string, string]
  | ['clear', string, string]
  | ['keep', string, string[]] // the database's stores; others are dropped
  | ['meta', string, ArrayBuffer]
  | ['drop', string];
