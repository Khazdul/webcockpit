// What the shared core expects of a browser and bare V8 lacks. The Rust side
// gives `host` (app/src/js_core.rs); this file runs before anything else.
(() => {
  const g = globalThis;
  const host = g.host;
  g.self = g;
  g.performance = { timeOrigin: host.timeOrigin(), now: () => host.now() };
  // A check may live faster (`--speed`): the date goes with the clock.
  if (host.speed() !== 1) {
    const now = () => Math.floor(host.timeOrigin() + host.now());
    g.Date = class extends Date {
      constructor(...a) {
        super(...(a.length ? a : [now()]));
      }
      static now = now;
    };
  }
  const text = (a) => a.map((x) => (typeof x === 'string' ? x : x instanceof Error ? x.stack || String(x) : (() => { try { return JSON.stringify(x); } catch { return String(x); } })())).join(' ');
  g.console = { log: (...a) => host.log(text(a)), info: (...a) => host.log(text(a)), debug: () => {}, warn: (...a) => host.log(text(a)), error: (...a) => host.log(text(a)) };
  g.queueMicrotask = (fn) => void Promise.resolve().then(fn).catch((e) => console.error(e));

  // Timers: a list here; Rust asks `coreTick()` how long it may sleep.
  let seq = 0;
  const timers = new Map();
  const add = (fn, ms, every, args) => {
    const id = ++seq;
    ms = Math.max(0, Number(ms) || 0);
    timers.set(id, { at: host.now() + ms, fn, every: every ? Math.max(1, ms) : 0, args, id });
    return id;
  };
  g.setTimeout = (fn, ms, ...args) => add(fn, ms, false, args);
  g.setInterval = (fn, ms, ...args) => add(fn, ms, true, args);
  g.clearTimeout = g.clearInterval = (id) => void timers.delete(id);
  /** Runs what is due. */
  g.coreTick = () => {
    const now = host.now();
    const due = [...timers.values()].filter((t) => t.at <= now).sort((a, b) => a.at - b.at || a.id - b.id);
    for (const t of due) {
      if (timers.get(t.id) !== t) continue;
      if (t.every) t.at = Math.max(t.at + t.every, now);
      else timers.delete(t.id);
      try {
        t.fn(...t.args);
      } catch (e) {
        console.error(e);
      }
    }
  };
  /** Asked after `coreTick`, whose microtasks may have set new timers: ms until the next, or -1. */
  g.coreNext = () => {
    if (timers.size === 0) return -1;
    const now = host.now();
    let next = Infinity;
    for (const t of timers.values()) if (t.at < next) next = t.at;
    return next === Infinity ? -1 : Math.max(0, next - host.now());
  };

  // (Reading only: the start page's sky takes its settings from an address.)
  g.URLSearchParams ??= class {
    constructor(s = '') {
      const plain = (t) => decodeURIComponent(t.replace(/\+/g, ' '));
      this.map = new Map(String(s).trim().replace(/^\?/, '').split('&').filter(Boolean).map((p) => p.split('=')).map(([k, ...v]) => [plain(k), plain(v.join('='))]));
    }
    get = (k) => this.map.get(k) ?? null;
    has = (k) => this.map.has(k);
  };

  g.structuredClone = (v) => host.unpack(host.pack(v));
  g.setImmediate = (fn) => add(fn, 0, false, []);
  g.crypto = {
    getRandomValues(a) {
      new Uint8Array(a.buffer, a.byteOffset, a.byteLength).set(new Uint8Array(host.random(a.byteLength)));
      return a;
    },
    randomUUID() {
      const b = new Uint8Array(host.random(16));
      b[6] = (b[6] & 15) | 64;
      b[8] = (b[8] & 63) | 128;
      return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
    },
  };
  g.DOMException = class DOMException extends Error {
    constructor(message = '', name = 'Error') {
      super(message);
      Object.defineProperty(this, 'name', { value: name });
    }
  };
  // Lua's wasm (src/lua/load.ts) is the one thing the core fetches. It is
  // compiled at once: V8's own way needs its message loop.
  g.fetch = (url) => (url === 'app:glue.wasm' ? Promise.resolve({ ok: true, arrayBuffer: async () => host.luaWasm() }) : Promise.reject(new TypeError(`fetch: ${url}`)));
  delete WebAssembly.instantiateStreaming;
  WebAssembly.instantiate = async (src, imports) => {
    if (src instanceof WebAssembly.Module) return new WebAssembly.Instance(src, imports);
    const module = new WebAssembly.Module(src);
    return { module, instance: new WebAssembly.Instance(module, imports) };
  };

  const bytes = (b) => (b === undefined ? new Uint8Array(0) : b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  g.TextEncoder = class {
    encoding = 'utf-8';
    encode(s = '') {
      return new Uint8Array(host.encode(String(s)));
    }
    encodeInto(s, into) {
      const b = this.encode(s);
      let n = Math.min(b.length, into.length);
      while (n > 0 && n < b.length && (b[n] & 0xc0) === 0x80) n--;
      into.set(b.subarray(0, n));
      return { read: n === b.length ? s.length : host.decode(b.subarray(0, n)).length, written: n };
    }
  };
  g.TextDecoder = class {
    constructor(label = 'utf-8', o = {}) {
      this.encoding = String(label).toLowerCase();
      if (!['utf-8', 'utf8', 'utf-16le', 'utf-16be'].includes(this.encoding)) throw new RangeError(`TextDecoder: ${label} is not supported`);
      this.keepBom = !!o.ignoreBOM;
      this.fatal = !!o.fatal;
      this.rest = null;
      this.begun = false;
    }
    decode(b, o = {}) {
      let u = bytes(b);
      if (this.encoding === 'utf-16le') return host.decode16(u);
      if (this.encoding === 'utf-16be') {
        const t = new Uint8Array(u.length & ~1);
        for (let i = 0; i < t.length; i += 2) {
          t[i] = u[i + 1];
          t[i + 1] = u[i];
        }
        return host.decode16(t);
      }
      if (this.rest) {
        const j = new Uint8Array(this.rest.length + u.length);
        j.set(this.rest);
        j.set(u, this.rest.length);
        u = j;
        this.rest = null;
      }
      if (o.stream) {
        // Keep a character that is cut by the chunk's end.
        let i = u.length - 1;
        for (let k = 0; i >= 0 && k < 3 && (u[i] & 0xc0) === 0x80; k++) i--;
        if (i >= 0) {
          const c = u[i];
          const need = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : c >= 0xc0 ? 2 : 1;
          if (need > u.length - i) {
            this.rest = u.slice(i);
            u = u.subarray(0, i);
          }
        }
      }
      let s = host.decode(u);
      // V8 puts U+FFFD for what is not UTF-8; one that was written there comes back as the same bytes.
      if (this.fatal && s.includes('\ufffd')) {
        const back = new Uint8Array(host.encode(s));
        if (back.length !== u.length || back.some((c, i) => c !== u[i])) throw new TypeError('The encoded data was not valid utf-8');
      }
      if (!this.begun && s.length > 0) {
        if (!this.keepBom && s.charCodeAt(0) === 0xfeff) s = s.slice(1);
        this.begun = true;
      }
      if (!o.stream) this.begun = false;
      return s;
    }
  };
})();
globalThis.noFiles = () => ({});
