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
}
declare const host: Host;
