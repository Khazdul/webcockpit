// Unpacking with a limit (ADR 0226): a small file can hold a very large one,
// and the page's memory is the browser's. `DecompressionStream`: browsers,
// workers and Node.

/** More came out than was allowed. */
export class TooLarge extends Error {
  override name = 'TooLarge';
}

/** Unpacks `data`; stops with `TooLarge` as soon as there are more than `max` bytes. */
export async function inflate(data: Uint8Array, format: CompressionFormat, max: number): Promise<Uint8Array> {
  const reader = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream(format)).getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) {
      void reader.cancel().catch(() => {});
      throw new TooLarge(`more than ${max} bytes`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}
