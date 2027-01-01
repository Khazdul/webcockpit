// What the web client's account code (src/cloud) expects of a browser: the
// Web Crypto calls it makes, gzip streams, abort signals, `fetch` for the
// service (`host.cloud()` says where; without it nothing is ever asked).
(() => {
  const g = globalThis;
  const host = g.host;
  const view = (b) => (b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  const NONE = new Uint8Array(0);

  // ---------------------------------------------------- work done elsewhere
  let seq = 0;
  const waiting = new Map();
  const later = (start) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      start(id);
    });
  /** Rust's answer: a status and a body; status 0 is a failure in words. */
  g.coreDone = (id, status, cookie, body) => {
    const w = waiting.get(id);
    waiting.delete(id);
    if (status === 0) w?.reject(new TypeError(host.decode(new Uint8Array(body))));
    else w?.resolve({ status, cookie, body });
  };

  /** Work Rust does on a thread of its own: `start` gets the number its answer comes with. */
  g.answered = later;

  /** Gives the painting thread a picture's file under a name; true when it can be drawn. null: it lets go of it. */
  g.paintPicture = async (name, file) => {
    if (!file) return host.picture(0, name), false;
    return (await later((id) => host.picture(id, name, file))).status === 200;
  };

  /** Resolves when every sheet given before is painted. */
  g.painted = async () => void (await later((id) => host.painted(id)));

  // ------------------------------------------------------------------- keys
  const raw = new WeakMap();
  class CryptoKey {
    constructor(bytes, algorithm, usages) {
      raw.set(this, bytes);
      Object.assign(this, { type: 'secret', extractable: false, algorithm, usages: [...usages] });
      Object.freeze(this);
    }
  }
  g.CryptoKey = CryptoKey;
  /** For the keyring alone (idb.ts). */
  g.keyBytes = (k) => raw.get(k);
  const clone = g.structuredClone;
  g.structuredClone = (v) => (v instanceof CryptoKey ? v : v?.dataKey instanceof CryptoKey ? { ...v } : clone(v));

  const nameOf = (a) => (typeof a === 'string' ? a : a.name);
  const failed = () => new g.DOMException('The operation failed.', 'OperationError');
  async function deriveBits(a, key, bits) {
    const k = raw.get(key);
    if (a.name === 'PBKDF2') return (await later((id) => host.pbkdf2(id, k, view(a.salt), a.iterations, bits / 8))).body;
    if (a.name === 'HKDF') return host.hkdf(k, view(a.salt), view(a.info), bits / 8);
    throw new Error(`deriveBits: ${a.name}`);
  }
  g.crypto.subtle = {
    async importKey(_format, bytes, a, _extractable, usages) {
      return new CryptoKey(view(bytes).slice(), { name: nameOf(a) }, usages);
    },
    async generateKey(a, _extractable, usages) {
      return new CryptoKey(new Uint8Array(host.random(a.length / 8)), { ...a }, usages);
    },
    deriveBits,
    async deriveKey(a, key, to, _extractable, usages) {
      return new CryptoKey(new Uint8Array(await deriveBits(a, key, to.length)), { ...to }, usages);
    },
    async encrypt(a, key, data) {
      return host.aes(true, raw.get(key), view(a.iv), a.additionalData ? view(a.additionalData) : NONE, view(data));
    },
    async decrypt(a, key, data) {
      const b = host.aes(false, raw.get(key), view(a.iv), a.additionalData ? view(a.additionalData) : NONE, view(data));
      if (!b) throw failed();
      return b;
    },
    sign: async (_a, key, data) => host.hmac(raw.get(key), view(data)),
    digest: async (_a, data) => host.sha256(view(data)),
  };

  // ---------------------------------------------------------------- streams
  // What the shared code needs of them: a source read a piece at a time, on
  // through what turns it. Something big holds the core for a moment at a
  // time (`breath`); packing and unpacking are done on a thread of their own.
  const PIECE = 256 * 1024;
  const HOLD = 8;
  let since = 0;
  const breath = async () => {
    if (performance.now() - since < HOLD) return;
    await new Promise((r) => setTimeout(r, 0));
    since = performance.now();
  };
  /** `make` gives the pieces, each time it is read anew. */
  const stream = (make) => ({
    pipeThrough: (t) => stream(() => t.turn(make())),
    getReader() {
      const pieces = make()[Symbol.asyncIterator]();
      return { read: () => pieces.next(), cancel: async () => void (await pieces.return?.()), releaseLock() {} };
    },
  });
  const pieces = async (source) => {
    const all = [];
    for await (const b of source) all.push(b);
    return all;
  };
  g.Blob = class Blob {
    constructor(parts = []) {
      this.parts = parts.flatMap((p) => (typeof p === 'string' ? [p] : p instanceof g.Blob ? p.parts : [view(p)]));
    }
    /** All of it in one piece. */
    get data() {
      if (this.parts.length === 1 && typeof this.parts[0] !== 'string') return this.parts[0];
      const all = this.parts.map((p) => (typeof p === 'string' ? new TextEncoder().encode(p) : p));
      const data = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of all) {
        data.set(p, at);
        at += p.length;
      }
      this.parts = [data];
      return data;
    }
    get size() {
      return this.data.length;
    }
    stream() {
      const { parts } = this;
      return stream(async function* () {
        let text = '';
        for (const p of [...parts, NONE]) {
          if (typeof p === 'string') text += p;
          if (text && (typeof p !== 'string' || text.length >= PIECE)) {
            await breath();
            yield new TextEncoder().encode(text);
            text = '';
          }
          if (typeof p !== 'string' && p.length) yield p;
        }
      });
    }
    async arrayBuffer() {
      const { data } = this;
      return data.byteLength === data.buffer.byteLength ? data.buffer : data.slice().buffer;
    }
  };
  g.ReadableStream = class {
    constructor({ pull, cancel }) {
      return stream(async function* () {
        let made = [];
        let open = true;
        const to = { enqueue: (b) => void made.push(b), close: () => void (open = false) };
        try {
          while (open) {
            await pull(to);
            yield* made;
            made = [];
          }
        } finally {
          if (open) await cancel?.();
        }
      });
    }
  };
  g.TransformStream = class {
    constructor({ transform }) {
      this.turn = async function* (source) {
        let made = [];
        const to = { enqueue: (b) => void made.push(b) };
        for await (const b of source) {
          await transform(b, to);
          yield* made;
          made = [];
        }
      };
    }
  };
  g.CompressionStream = class {
    async *turn(source) {
      const all = await pieces(source);
      yield new Uint8Array((await later((id) => host.gzip(id, all))).body);
    }
  };
  g.DecompressionStream = class {
    async *turn(source) {
      const all = await pieces(source);
      const out = new Uint8Array((await later((id) => host.gunzip(id, all))).body);
      for (let at = 0; at < out.length; at += PIECE) {
        await breath();
        yield out.subarray(at, at + PIECE);
      }
    }
  };
  /** Text by whole lines, so that no letter is cut. */
  g.TextDecoderStream = class {
    async *turn(source) {
      let rest = NONE;
      for await (const b of source) {
        const end = b.lastIndexOf(10) + 1;
        const all = new Uint8Array(rest.length + b.length);
        all.set(rest);
        all.set(b, rest.length);
        const cut = end ? rest.length + end : 0;
        rest = all.subarray(cut);
        if (cut) yield host.decode(all.subarray(0, cut));
      }
      if (rest.length) yield host.decode(rest);
    }
  };
  g.Response ??= class {
    constructor(body) {
      this.body = body;
    }
    async blob() {
      const reader = this.body.getReader();
      const all = [];
      for (let r = await reader.read(); !r.done; r = await reader.read()) all.push(r.value);
      return new g.Blob(all);
    }
  };

  // ------------------------------------------------------- the player's files
  /** A file the player names, read and written off the core's thread; null: there is none. */
  g.readUserFile = async (path) => {
    const r = await later((id) => host.userOpen(id, path));
    return r.status === 200 ? r.body : null;
  };
  g.saveUserFile = async (path, bytes) => void (await later((id) => host.userSave(id, path, bytes)));

  g.btoa = (s) => {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '';
    for (let i = 0; i < s.length; i += 3) {
      const n = (s.charCodeAt(i) << 16) | ((s.charCodeAt(i + 1) || 0) << 8) | (s.charCodeAt(i + 2) || 0);
      out += A[n >> 18] + A[(n >> 12) & 63] + (i + 1 < s.length ? A[(n >> 6) & 63] : '=') + (i + 2 < s.length ? A[n & 63] : '=');
    }
    return out;
  };
  g.atob = (s) => {
    s = s.replace(/[\s=]/g, '');
    if (/[^A-Za-z0-9+/]/.test(s) || s.length % 4 === 1) throw new g.DOMException('not base64', 'InvalidCharacterError');
    let out = '';
    let bits = 0;
    let n = 0;
    for (const c of s) {
      const v = c === '+' ? 62 : c === '/' ? 63 : c >= 'a' ? c.charCodeAt(0) - 71 : c >= 'A' ? c.charCodeAt(0) - 65 : c.charCodeAt(0) + 4;
      n = ((n << 6) | v) & 0xffff;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out += String.fromCharCode((n >> bits) & 255);
      }
    }
    return out;
  };

  // ---------------------------------------------------------------- requests
  class AbortSignal {
    aborted = false;
    fns = new Set();
    addEventListener(_type, fn) {
      this.fns.add(fn);
    }
    removeEventListener(_type, fn) {
      this.fns.delete(fn);
    }
    static timeout(ms) {
      const c = new AbortController();
      setTimeout(() => c.abort(), ms);
      return c.signal;
    }
  }
  class AbortController {
    signal = new AbortSignal();
    abort() {
      const s = this.signal;
      if (s.aborted) return;
      s.aborted = true;
      for (const fn of [...s.fns]) fn({ type: 'abort' });
      s.fns.clear();
    }
  }
  Object.assign(g, { AbortSignal, AbortController });

  const goneAt = (signal) => new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new g.DOMException('aborted', 'AbortError'))));
  g.linkAsked = (tag, signal) => Promise.race([later((id) => host.linkAsk(id, tag)), goneAt(signal)]);
  const { fetch } = g;
  /** The session's cookie: kept in the keyring with the account's keys (idb.ts), sent to the service alone. */
  g.session = { cookie: '', changed: () => {} };
  g.fetch = async (url, init = {}) => {
    const cloud = host.cloud();
    if (!cloud || !url.startsWith('/api/')) return fetch(url, init);
    const signal = init.signal;
    const method = init.method ?? 'GET';
    const headers = Object.entries(init.headers ?? {});
    if (method !== 'GET') headers.push(['Origin', cloud]);
    if (init.credentials !== 'omit' && g.session.cookie) headers.push(['Cookie', g.session.cookie]);
    const body = init.body === undefined ? undefined : typeof init.body === 'string' ? new TextEncoder().encode(init.body) : init.body instanceof g.Blob ? init.body.data : view(init.body);
    const r = await Promise.race([later((id) => host.http(id, method, cloud + url, headers.flat(), body)), goneAt(signal)]);
    if (r.cookie) {
      // `name=value; …`; an empty value or an age of 0 takes it away.
      const [pair] = r.cookie.split(';');
      g.session.cookie = /=$/.test(pair) || /;\s*max-age=0\b/i.test(r.cookie) ? '' : pair;
      g.session.changed();
    }
    const b = new Uint8Array(r.body);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(host.decode(b)), arrayBuffer: async () => r.body, blob: async () => new g.Blob([b]), body: new g.Blob([b]).stream() };
  };
})();
