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

// What the map's worker expects of a browser besides shim.js: WebGL2 (the
// calls src/map/render uses, through `host.gl…`, app/src/map.rs), Blob,
// createImageBitmap for PNG, SHA-256 and the app's own files.
(() => {
  const g = globalThis;
  const host = g.host;
  const view = (d) => (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength));

  g.Blob = class Blob {
    constructor(parts = [], o = {}) {
      const all = parts.map((p) => (typeof p === 'string' ? new TextEncoder().encode(p) : p instanceof Blob ? p.data : view(p)));
      this.data = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of all) {
        this.data.set(p, at);
        at += p.length;
      }
      this.size = at;
      this.type = o.type ?? '';
    }
    arrayBuffer = async () => this.data.slice().buffer;
    text = async () => new TextDecoder().decode(this.data);
  };
  g.createImageBitmap = async (blob, o = {}) => {
    const [width, height, data] = host.png(blob.data, o.imageOrientation === 'flipY', o.premultiplyAlpha !== 'none');
    return { width, height, data: new Uint8Array(data), close() {} };
  };
  g.crypto.subtle = {
    async digest(name, d) {
      if (name !== 'SHA-256') throw new Error(`digest: ${name}`);
      return host.sha256(view(d));
    },
  };
  /** `app:<path>`: a file of the app's (public/ in the web client). */
  g.fetch = async (url) => {
    const b = url.startsWith('app:') ? host.asset(url.slice(4)) : null;
    if (!b) return { ok: false, status: 404 };
    const blob = new Blob([b]);
    return { ok: true, status: 200, headers: { get: () => null }, body: null, arrayBuffer: async () => b, blob: async () => blob, text: blob.text };
  };

  const C = {
    ARRAY_BUFFER: 0x8892, BLEND: 0x0be2, ALWAYS: 0x0207, BACK: 0x0405, COLOR_ATTACHMENT1: 0x8ce1, DEPTH_ATTACHMENT: 0x8d00, DEPTH_BUFFER_BIT: 0x100, DEPTH_COMPONENT: 0x1902, DEPTH_COMPONENT16: 0x81a5, DEPTH_COMPONENT24: 0x81a6,
    DST_COLOR: 0x0306, ELEMENT_ARRAY_BUFFER: 0x8893, EQUAL: 0x0202, FRAMEBUFFER: 0x8d40, FRAMEBUFFER_COMPLETE: 0x8cd5, FRONT: 0x0404, FUNC_ADD: 0x8006, GREATER: 0x0204, HALF_FLOAT: 0x140b, LEQUAL: 0x0203, LESS: 0x0201,
    MAX: 0x8008, MIN: 0x8007, ONE_MINUS_DST_ALPHA: 0x0305, POLYGON_OFFSET_FILL: 0x8037, R16F: 0x822d, R32F: 0x822e, R8: 0x8229, RED: 0x1903, RENDERBUFFER: 0x8d41, REPEAT: 0x2901, RG: 0x8227, RG8: 0x822b, RG16F: 0x822f, RGBA16F: 0x881a, RGBA32F: 0x8814,
    SCISSOR_TEST: 0x0c11, SRGB8_ALPHA8: 0x8c43, TEXTURE_COMPARE_FUNC: 0x884d, TEXTURE_COMPARE_MODE: 0x884c, COMPARE_REF_TO_TEXTURE: 0x884e, TEXTURE_BASE_LEVEL: 0x813c, TEXTURE_MAX_LEVEL: 0x813d,
    UNSIGNED_INT: 0x1405, UNSIGNED_SHORT: 0x1403, CLAMP_TO_EDGE: 0x812f, COLOR_ATTACHMENT0: 0x8ce0, COLOR_BUFFER_BIT: 0x4000, COMPILE_STATUS: 0x8b81,
    CULL_FACE: 0x0b44, DEPTH_TEST: 0x0b71, DRAW_FRAMEBUFFER: 0x8ca9, DST_ALPHA: 0x0304, DYNAMIC_DRAW: 0x88e8, FLOAT: 0x1406, FRAGMENT_SHADER: 0x8b30,
    INT: 0x1404, LINEAR: 0x2601, LINEAR_MIPMAP_LINEAR: 0x2703, LINK_STATUS: 0x8b82, MIRRORED_REPEAT: 0x8370, NEAREST: 0x2600, NEAREST_MIPMAP_NEAREST: 0x2700,
    ONE: 1, ONE_MINUS_SRC_ALPHA: 0x0303, READ_FRAMEBUFFER: 0x8ca8, RGBA: 0x1908, RGBA8: 0x8058, SRC_ALPHA: 0x0302, SRC_COLOR: 0x0300, STATIC_DRAW: 0x88e4,
    // (core/sky2)
    TEXTURE1: 0x84c1, TEXTURE_3D: 0x806f, TEXTURE_WRAP_R: 0x8072,
    TEXTURE0: 0x84c0, TEXTURE_2D: 0x0de1, TEXTURE_2D_ARRAY: 0x8c1a, TEXTURE_MAG_FILTER: 0x2800, TEXTURE_MIN_FILTER: 0x2801, TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803, TRIANGLES: 4, TRIANGLE_STRIP: 5, UNPACK_ALIGNMENT: 0x0cf5, UNPACK_FLIP_Y_WEBGL: 0x9240, UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    UNSIGNED_BYTE: 0x1401, VERTEX_SHADER: 0x8b31, ZERO: 0,
  };
  const pixels = (d) => (d === null || d === undefined ? null : d.close ? d.data : view(d));
  const gl = {
    ...C,
    ...host.gl,
    isContextLost: () => false,
    getExtension: () => ({}), // (Those asked for are in GLES 3.2.)
    /** The picture being drawn, which is `null` to WebGL (map.ts). */
    screen: 0,
    bindFramebuffer: (t, f) => host.gl.bindFramebuffer(t, f ?? gl.screen),
    getUniformLocation(p, n) {
      const u = host.gl.getUniformLocation(p, n);
      return u < 0 ? null : u;
    },
    bufferData: (t, d, usage) => host.gl.bufferData(t, view(d), usage),
    uniform4fv: (u, v) => host.gl.uniform4f(u, v.length === 4 ? v[0] : new Float32Array(v), v[1], v[2], v[3]),
    uniformMatrix4fv: (u, _turned, m) => host.gl.uniformMatrix4fv(u, m),
    bufferSubData: (t, at, d) => host.gl.bufferSubData(t, at, view(d)),
    texSubImage2D: (t, level, x, y, w, h, format, type, d) => host.gl.texSubImage2D(t, level, x, y, w, h, format, type, pixels(d)),
    drawBuffers: (list) => host.gl.drawBuffers(list.length),
    pixelStorei: (k, v) => (k === C.UNPACK_ALIGNMENT ? host.gl.pixelStorei(k, v) : undefined),
    /** With a picture (6 arguments) or bytes (9). */
    texImage2D(...a) {
      const [t, level, inner] = a;
      if (a.length === 6) host.gl.texImage2D(t, level, inner, a[5].width, a[5].height, a[3], a[4], a[5].data);
      else host.gl.texImage2D(t, level, inner, a[3], a[4], a[6], a[7], pixels(a[8]));
    },
    texSubImage3D: (...a) => host.gl.texSubImage3D(...a.slice(0, 10), pixels(a[10])),
  };
  g.mapGl = gl;
})();

"use strict";
(() => {
  // shared/cloud/api.ts
  var LOOK_IMAGES_MAX = 50;
  var LOOK_IMAGE_TARGET_BYTES = 30 * 1024;
  var DEFAULT_ACCOUNT_LIMITS = {
    items: 2e3,
    itemBytes: 2 * 1024 * 1024,
    itemMaxBytes: 1024 * 1024,
    runBytes: 50 * 1024 * 1024,
    runMaxBytes: 20 * 1024 * 1024,
    payloadMaxBytes: 5 * 1024 * 1024,
    sharedRuns: 150,
    commentsPerHour: 20,
    votesPerHour: 60,
    notesPerDay: 5,
    listingsPerDay: 10,
    lookImages: LOOK_IMAGES_MAX,
    lookImageMaxBytes: 32 * 1024,
    lookBytes: LOOK_IMAGES_MAX * 32 * 1024
  };
  var LOOK_SHARED_IMAGE_MAX_BYTES = 16 * 1024;
  var LOOK_IMAGE_URL_PREFIX = "/api/look/img/";
  var lookImageUrl = (id) => `${LOOK_IMAGE_URL_PREFIX}${id}`;

  // src/map/model.ts
  var DIR = { N: 0, S: 1, E: 2, W: 3, U: 4, D: 5, UNKNOWN: 6 };
  var DIR_COUNT = 7;
  var OPPOSITE = [1, 0, 3, 2, 5, 4, 6];
  var DIR_NAMES = ["north", "south", "east", "west", "up", "down", "unknown"];
  var TERRAIN = [
    "undefined",
    "indoors",
    "city",
    "field",
    "forest",
    "hills",
    "mountains",
    "shallow",
    "water",
    "rapids",
    "underwater",
    "road",
    "brush",
    "tunnel",
    "cavern"
  ];
  var TERRAIN_ROAD = 11;
  var LIGHT = { UNDEFINED: 0, DARK: 1, LIT: 2 };
  var RIDABLE = { UNDEFINED: 0, RIDABLE: 1, NOT_RIDABLE: 2 };
  var SUNDEATH = { UNDEFINED: 0, SUNDEATH: 1, NO_SUNDEATH: 2 };
  var MOB_FLAGS = [
    "rent",
    "shop",
    "weapon_shop",
    "armour_shop",
    "food_shop",
    "pet_shop",
    "guild",
    "scout_guild",
    "mage_guild",
    "cleric_guild",
    "warrior_guild",
    "ranger_guild",
    "aggressive_mob",
    "quest_mob",
    "passive_mob",
    "elite_mob",
    "super_mob",
    "milkable",
    "rattlesnake"
  ];
  var LOAD_FLAGS = [
    "treasure",
    "armour",
    "weapon",
    "water",
    "food",
    "herb",
    "key",
    "mule",
    "horse",
    "pack_horse",
    "trained_horse",
    "rohirrim",
    "warg",
    "boat",
    "attention",
    "tower",
    "clock",
    "mail",
    "stable",
    "white_word",
    "dark_word",
    "equipment",
    "coach",
    "ferry",
    "deathtrap"
  ];
  var EXIT_FLAG = {
    EXIT: 1 << 0,
    DOOR: 1 << 1,
    ROAD: 1 << 2,
    CLIMB: 1 << 3,
    RANDOM: 1 << 4,
    SPECIAL: 1 << 5,
    NO_MATCH: 1 << 6,
    FLOW: 1 << 7,
    NO_FLEE: 1 << 8,
    DAMAGE: 1 << 9,
    FALL: 1 << 10,
    GUARDED: 1 << 11,
    UNMAPPED: 1 << 12
  };
  var DOOR_FLAG = {
    HIDDEN: 1 << 0,
    NEED_KEY: 1 << 1,
    NO_BLOCK: 1 << 2,
    NO_BREAK: 1 << 3,
    NO_PICK: 1 << 4,
    DELAYED: 1 << 5,
    CALLABLE: 1 << 6,
    KNOCKABLE: 1 << 7,
    MAGIC: 1 << 8,
    ACTION: 1 << 9,
    NO_BASH: 1 << 10
  };
  var INFOMARK_TYPE = { TEXT: 0, LINE: 1, ARROW: 2 };
  var INFOMARK_CLASS = [
    "generic",
    "herb",
    "river",
    "place",
    "mob",
    "comment",
    "road",
    "object",
    "action",
    "locality"
  ];
  var INFOMARK_SCALE = 100;
  var FOLD_EXTRA = {
    "\xC6": "AE",
    "\xE6": "ae",
    "\xD8": "O",
    "\xF8": "o",
    "\u0152": "OE",
    "\u0153": "oe",
    "\xDF": "ss",
    "\xD0": "D",
    "\xF0": "d",
    "\xDE": "Th",
    "\xFE": "th",
    "\u0141": "L",
    "\u0142": "l",
    "\u0110": "D",
    "\u0111": "d",
    "\u0126": "H",
    "\u0127": "h",
    "\u0131": "i",
    "\u0166": "T",
    "\u0167": "t"
  };
  var FOLD_EXTRA_RE = new RegExp(`[${Object.keys(FOLD_EXTRA).join("")}]`, "g");
  function foldAscii(s) {
    if (!/[^\x00-\x7f]/.test(s)) return s;
    return s.normalize("NFD").replace(/\p{M}/gu, "").replace(FOLD_EXTRA_RE, (c) => FOLD_EXTRA[c]);
  }
  function normalizeText(s) {
    return foldAscii(s).replace(/\s+/g, " ").trim();
  }
  function isSpace(c) {
    return c === 32 || c >= 9 && c <= 13 || c === 160 || c === 65279 || c === 5760 || c >= 8192 && c <= 8202 || c === 8232 || c === 8233 || c === 8239 || c === 8287 || c === 12288;
  }
  function hashNormalized(s, h) {
    s = foldAscii(s);
    let pending = false;
    let started = false;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (isSpace(c)) {
        pending = started;
        continue;
      }
      if (pending) {
        h = Math.imul(h ^ 32, 16777619);
        pending = false;
      }
      started = true;
      h = Math.imul(h ^ c, 16777619);
    }
    return h;
  }
  function nameDescHash(name, desc) {
    let h = hashNormalized(name, 2166136261);
    h = Math.imul(h ^ 10, 16777619);
    return hashNormalized(desc, h) >>> 0;
  }
  function roomsByNameDesc(map, name, desc) {
    const hit = map.byNameDesc.get(nameDescHash(name, desc));
    if (!hit) return [];
    const n = normalizeText(name);
    const d = normalizeText(desc);
    return hit.filter((i) => normalizeText(map.names[i]) === n && normalizeText(map.descs[i]) === d);
  }
  function exitTargets(map, room, dir) {
    const slot = room * DIR_COUNT + dir;
    return map.outTo.subarray(map.outStart[slot], map.outStart[slot + 1]);
  }
  function buildIndexes(map) {
    const n = map.roomCount;
    const slots = n * DIR_COUNT;
    const inCount = new Uint32Array(slots + 1);
    for (let r = 0; r < n; r++) {
      for (let d = 0; d < DIR_COUNT; d++) {
        const s = r * DIR_COUNT + d;
        const opp = OPPOSITE[d];
        for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) {
          inCount[map.outTo[k] * DIR_COUNT + opp]++;
        }
      }
    }
    const inStart = new Uint32Array(slots + 1);
    for (let s = 0; s < slots; s++) inStart[s + 1] = inStart[s] + inCount[s];
    const inFrom = new Uint32Array(inStart[slots]);
    const fill = inStart.slice(0, slots);
    for (let r = 0; r < n; r++) {
      for (let d = 0; d < DIR_COUNT; d++) {
        const s = r * DIR_COUNT + d;
        const opp = OPPOSITE[d];
        for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) {
          inFrom[fill[map.outTo[k] * DIR_COUNT + opp]++] = r;
        }
      }
    }
    map.inStart = inStart;
    map.inFrom = inFrom;
    map.byServerId = /* @__PURE__ */ new Map();
    map.byNameDesc = /* @__PURE__ */ new Map();
    map.layers = /* @__PURE__ */ new Map();
    const b = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0, count: n };
    for (let r = 0; r < n; r++) {
      const sid = map.serverId[r];
      if (sid !== 0) map.byServerId.set(sid, r);
      const h = nameDescHash(map.names[r], map.descs[r]);
      const list = map.byNameDesc.get(h);
      if (list) list.push(r);
      else map.byNameDesc.set(h, [r]);
      const x = map.x[r];
      const y = map.y[r];
      const z = map.z[r];
      if (r === 0) {
        b.minX = b.maxX = x;
        b.minY = b.maxY = y;
        b.minZ = b.maxZ = z;
      } else {
        if (x < b.minX) b.minX = x;
        if (x > b.maxX) b.maxX = x;
        if (y < b.minY) b.minY = y;
        if (y > b.maxY) b.maxY = y;
        if (z < b.minZ) b.minZ = z;
        if (z > b.maxZ) b.maxZ = z;
      }
      const l = map.layers.get(z);
      if (!l) map.layers.set(z, { minX: x, maxX: x, minY: y, maxY: y, count: 1 });
      else {
        if (x < l.minX) l.minX = x;
        if (x > l.maxX) l.maxX = x;
        if (y < l.minY) l.minY = y;
        if (y > l.maxY) l.maxY = y;
        l.count++;
      }
    }
    map.bounds = b;
  }

  // src/map/render/font.ts
  var FONT_STRIDE = 11;
  var MARGIN_X = 2;
  var MARGIN_Y = 1;
  var FONT_SIZES = [18, 27, 36];
  var fontFntPath = (size) => `fonts/Cantarell${size}.fnt`;
  var fontPagePath = (size, page = "") => `fonts/${page || `Cantarell${size}_0.png`}`;
  var FONT_FILES = FONT_SIZES.flatMap((s) => [fontFntPath(s), fontPagePath(s)]);
  function fontSizeForDpr(dpr) {
    return dpr > 1.75 ? 36 : dpr > 1.25 ? 27 : 18;
  }
  function attrs(tag) {
    const out = {};
    for (const m of tag.matchAll(/(\w+)="([^"]*)"/g)) out[m[1]] = m[2];
    return out;
  }
  function parseFnt(xml) {
    const common = attrs(/<common\b[^>]*>/.exec(xml)?.[0] ?? "");
    const page = attrs(/<page\b[^>]*>/.exec(xml)?.[0] ?? "");
    const n = (s) => Number(s ?? 0);
    const fm = {
      lineHeight: n(common.lineHeight),
      base: n(common.base),
      scaleW: n(common.scaleW),
      scaleH: n(common.scaleH),
      page: page.file ?? "",
      glyphs: /* @__PURE__ */ new Map(),
      kernings: /* @__PURE__ */ new Map()
    };
    if (!fm.scaleW || !fm.scaleH) throw new Error("font: no <common> element");
    for (const m of xml.matchAll(/<char\b[^>]*>/g)) {
      const a = attrs(m[0]);
      const h = n(a.height);
      const id = n(a.id);
      fm.glyphs.set(id, {
        id,
        x: n(a.x),
        y: fm.scaleH - (n(a.y) + h),
        w: n(a.width),
        h,
        xoff: n(a.xoffset),
        yoff: fm.base - (n(a.yoffset) + h),
        adv: n(a.xadvance)
      });
    }
    for (const m of xml.matchAll(/<kerning\b[^>]*>/g)) {
      const a = attrs(m[0]);
      fm.kernings.set(n(a.first) << 16 | n(a.second), n(a.amount));
    }
    return fm;
  }
  function glyphsOf(fm, text) {
    const out = [];
    const q = fm.glyphs.get(63);
    for (const ch of text) {
      const c = ch.codePointAt(0);
      const g = (c <= 255 ? fm.glyphs.get(c) : void 0) ?? q;
      if (g) out.push(g);
    }
    return out;
  }
  var isSpace2 = (id) => id === 32 || id >= 9 && id <= 13;
  var FontVerts = class {
    data = [];
    get count() {
      return this.data.length / FONT_STRIDE;
    }
    /** One corner. */
    vert(ax, ay, az, c, u, v, ox, oy) {
      this.data.push(ax, ay, az, c[0], c[1], c[2], c[3], u, v, ox, oy);
    }
    /** A quad given its four corners as [u, v, ox, oy] in order around (0-1-2-3). */
    quad(ax, ay, az, c, q) {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const p = q[i];
        this.vert(ax, ay, az, c, p[0], p[1], p[2], p[3]);
      }
    }
  };
  var SOLID = -10;
  function layoutText(fm, t, out) {
    const glyphs = glyphsOf(fm, t.text);
    const rad = t.angle ? t.angle * Math.PI / 180 : 0;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const tf = (x, y) => {
      if (t.italic) x += y / 6;
      return rad ? [x * cos - y * sin, x * sin + y * cos] : [x, y];
    };
    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;
    let xline = 0;
    const walk = (emit) => {
      let prev = null;
      for (const g of glyphs) {
        if (prev) xline += fm.kernings.get(prev.id << 16 | g.id) ?? 0;
        const vx = xline + g.xoff;
        xline += g.adv;
        prev = g;
        if (emit) emit(g, vx);
        else if (!isSpace2(g.id)) {
          minX = Math.min(minX, vx);
          minY = Math.min(minY, g.yoff);
          maxX = Math.max(maxX, vx + g.w);
          maxY = Math.max(maxY, g.yoff + g.h);
        }
      }
    };
    walk(null);
    let wordOffset = 0;
    if (t.center) {
      const half = Math.trunc(xline / 2);
      wordOffset -= half;
      minX -= half;
      maxX -= half;
    }
    const { x: ax, y: ay, z: az } = t;
    const corner = (x, y, u = SOLID, v = SOLID) => {
      const [ox, oy] = tf(x, y);
      return [u, v, ox, oy];
    };
    if (t.bg) {
      const lx = minX - MARGIN_X;
      const ly = minY - MARGIN_Y;
      const hx = maxX + MARGIN_X;
      const hy = maxY + MARGIN_Y;
      out.quad(ax, ay, az, t.bg, [corner(lx, ly), corner(hx, ly), corner(hx, hy), corner(lx, hy)]);
    }
    if (t.underline) {
      const x0 = wordOffset;
      out.quad(ax, ay, az, t.fg, [corner(x0, -1), corner(x0 + xline, -1), corner(x0 + xline, 0), corner(x0, 0)]);
    }
    xline = wordOffset;
    const sw = fm.scaleW;
    const sh = fm.scaleH;
    walk((g, vx) => {
      const c = (dx, dy) => corner(vx + dx, g.yoff + dy, (g.x + dx) / sw, (g.y + dy) / sh);
      out.quad(ax, ay, az, t.fg, [c(0, 0), c(g.w, 0), c(g.w, g.h), c(0, g.h)]);
    });
  }

  // src/map/render/palette.ts
  var rgb = (hex, a = 1) => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, a];
  var withAlpha = (c, a) => [c[0], c[1], c[2], a];
  var WHITE = rgb(16777215);
  var BLACK = rgb(0);
  var RED = rgb(16711680);
  var GRAY70 = rgb(11776947);
  var BACKGROUND = rgb(3028022);
  function hexRgba(hex, fallback = BACKGROUND) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    return m ? rgb(parseInt(m[1], 16)) : fallback;
  }
  function backgroundRgba(hex, transparent = false) {
    return withAlpha(hexRgba(hex), transparent ? 0 : 1);
  }
  function isTransparentBackground(c) {
    return c[3] === 0;
  }
  function clearRgba(bg) {
    return isTransparentBackground(bg) ? [0, 0, 0, 0] : withAlpha(bg, 1);
  }
  var LOWER_LAYER_FADE = 0.5;
  function fadeRgba(bg) {
    const f = LOWER_LAYER_FADE;
    return isTransparentBackground(bg) ? [bg[0] * f, bg[1] * f, bg[2] * f, f] : withAlpha(bg, f);
  }
  var LIGHT_BG_LUMINANCE = 0.1791;
  function rgbaLuminance(c) {
    const lin = (v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  }
  function isLightBackground(c) {
    return rgbaLuminance(c) >= LIGHT_BG_LUMINANCE;
  }
  var LIGHT_BG_INK = 0.85;
  var WATER = rgb(5036287);
  var NC = {
    DEFAULT: 0,
    ROOM_DARK: 1,
    ROOM_NO_SUNDEATH: 2,
    WALL_REGULAR_EXIT: 3,
    WALL_NOT_MAPPED: 4,
    WALL_NO_FLEE: 5,
    WALL_RANDOM: 6,
    WALL_FALL_DAMAGE: 7,
    WALL_SPECIAL: 8,
    WALL_CLIMB: 9,
    WALL_GUARDED: 10,
    WALL_NO_MATCH: 11,
    WALL_BUG_WALL_DOOR: 12,
    VERTICAL_CLIMB: 13,
    VERTICAL_REGULAR_EXIT: 14
  };
  var NAMED_COLORS = [
    WHITE,
    // DEFAULT
    rgb(10589332),
    // ROOM_DARK
    rgb(13944775),
    // ROOM_NO_SUNDEATH
    BLACK,
    // WALL_REGULAR_EXIT
    rgb(16744192),
    // WALL_NOT_MAPPED (darkOrange1)
    rgb(8077056),
    // WALL_NO_FLEE
    RED,
    // WALL_RANDOM
    rgb(65535),
    // WALL_FALL_DAMAGE (cyan)
    rgb(13375948),
    // WALL_SPECIAL
    GRAY70,
    // WALL_CLIMB
    rgb(16776960),
    // WALL_GUARDED
    rgb(255),
    // WALL_NO_MATCH
    rgb(3342336),
    // WALL_BUG_WALL_DOOR (red20)
    rgb(8421504),
    // VERTICAL_CLIMB (webGray)
    WHITE
    // VERTICAL_REGULAR_EXIT
  ];
  var INFOMARK_CLASS_COLORS = [
    null,
    // generic
    rgb(65280),
    // herb
    WATER,
    // river
    null,
    // place
    RED,
    // mob
    rgb(12632256),
    // comment (gray75)
    rgb(9196346),
    // road
    rgb(16776960),
    // object
    null,
    // action
    null
    // locality
  ];
  function textColor(c) {
    const r = c[0] * 255;
    const g = c[1] * 255;
    const b = c[2] * 255;
    const brightness = Math.sqrt((r * r * 241 + g * g * 691 + b * b * 68) / (241 + 691 + 68));
    return 100 * brightness / 255 < 50 ? WHITE : BLACK;
  }

  // src/map/render/textures.ts
  var TEX = { A128: 0, A64: 1, A256: 2, DOTTED: 3 };
  function roadSuffix(mask) {
    if (mask === 0) return "none";
    if (mask === 15) return "all";
    return (mask & 1 ? "n" : "") + (mask & 4 ? "e" : "") + (mask & 2 ? "s" : "") + (mask & 8 ? "w" : "");
  }
  var TERRAIN_FILES = [
    "undefined",
    "indoors",
    "city",
    "field",
    "forest",
    "hills",
    "mountains",
    "shallow",
    "water",
    "rapids",
    "underwater",
    "road",
    "brush",
    "tunnel",
    "cavern"
  ];
  var MOB_FILES = [
    "rent",
    "shop",
    "weaponshop",
    "armourshop",
    "foodshop",
    "petshop",
    "guild",
    "scoutguild",
    "mageguild",
    "clericguild",
    "warriorguild",
    "rangerguild",
    "aggmob",
    "questmob",
    "passivemob",
    "elitemob",
    "smob",
    "milkable",
    "rattlesnake"
  ];
  var LOAD_FILES = [
    "treasure",
    "armour",
    "weapon",
    "water",
    "food",
    "herb",
    "key",
    "mule",
    "horse",
    "pack",
    "trained",
    "rohirrim",
    "warg",
    "boat",
    "attention",
    "watch",
    "clock",
    "mail",
    "stable",
    "whiteword",
    "darkword",
    "equipment",
    "coach",
    "ferry",
    "deathtrap"
  ];
  var DIR_FILES = ["north", "south", "east", "west", "up", "down"];
  var L128 = {
    terrain: (t) => t,
    road: (mask) => 15 + mask,
    mob: (bit) => 31 + bit,
    load: (bit) => 50 + bit,
    noRide: 75,
    exitUp: 76,
    exitDown: 77,
    exitClimbUp: 78,
    exitClimbDown: 79,
    /** dir 0…3 (N S E W). */
    wall: (dir) => 80 + dir,
    /** dir 0…5 (N S E W U D). */
    streamIn: (dir) => 84 + dir,
    streamOut: (dir) => 90 + dir
  };
  var L256 = {
    /** dir 0…5 (N S E W U D). */
    door: (dir) => dir,
    charRoomSel: 6
  };
  function files128() {
    const f = [];
    for (const t of TERRAIN_FILES) f.push(`terrain-${t}.png`);
    for (let m = 0; m < 16; m++) f.push(`road-${roadSuffix(m)}.png`);
    for (const m of MOB_FILES) f.push(`mob-${m}.png`);
    for (const l of LOAD_FILES) f.push(`load-${l}.png`);
    f.push("no-ride.png", "exit-up.png", "exit-down.png", "exit-climb-up.png", "exit-climb-down.png");
    for (const d of DIR_FILES.slice(0, 4)) f.push(`wall-${d}.png`);
    for (const d of DIR_FILES) f.push(`stream-in-${d}.png`);
    for (const d of DIR_FILES) f.push(`stream-out-${d}.png`);
    return f;
  }
  var ARRAY_FILES = {
    A128: { size: 128, files: files128() },
    A64: { size: 64, files: Array.from({ length: 16 }, (_, m) => `trail-${roadSuffix(m)}.png`) },
    A256: { size: 256, files: [...DIR_FILES.map((d) => `door-${d}.png`), "char-room-sel.png"] }
  };
  var MAX_TILE_SIZE = 256;
  function arraySize(nominal, sizes) {
    let max = 0;
    for (const s of sizes) if (s) max = Math.max(max, s.width, s.height);
    return max === 0 ? nominal : Math.min(max, MAX_TILE_SIZE);
  }
  var mipLevels = (size) => Math.floor(Math.log2(size)) + 1;
  var CHAR_ARROWS_FILE = "char-arrows.png";
  var CHARACTER_PIXMAPS = [`pixmaps/${ARRAY_FILES.A256.files[L256.charRoomSel]}`, `pixmaps/${CHAR_ARROWS_FILE}`];
  var RENDERER_PIXMAPS = [
    ...ARRAY_FILES.A128.files,
    ...ARRAY_FILES.A64.files,
    ...ARRAY_FILES.A256.files,
    CHAR_ARROWS_FILE
  ].map((f) => `pixmaps/${f}`);
  function dottedWallImages(dir) {
    const out = [];
    for (let i = 0; i <= 7; i++) {
      const size = 1 << 7 - i;
      const base = new Uint8Array(size * size * 4);
      const set = (x, y, a) => {
        const o = (y * size + x) * 4;
        base[o] = base[o + 1] = base[o + 2] = 255;
        base[o + 3] = a;
      };
      if (size >= 16) {
        const width = size === 16 ? 1 : size === 32 ? 2 : 4;
        for (let y = 0; y < width; y++) {
          for (let x = 0; x < size; x += 4) {
            set(x, y, 255);
            set(x + 1, y, 255);
          }
        }
      } else if (size === 8) {
        set(1, 0, 255);
        set(5, 0, 255);
      } else if (size === 4) {
        set(0, 0, 128);
        set(2, 0, 128);
      } else if (size === 2) {
        set(0, 0, 64);
        set(1, 0, 64);
      }
      let img = base;
      if (dir === 2 || dir === 3) img = remap(img, size, (px, py) => [py, size - 1 - px]);
      if (dir === 0 || dir === 3) img = remap(img, size, (px, py) => [size - 1 - px, size - 1 - py]);
      out.push(img);
    }
    return out;
  }
  function remap(src, size, from) {
    const out = new Uint8Array(src.length);
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const [sx, sy] = from(px, py);
        const s = (sy * size + sx) * 4;
        const d = (py * size + px) * 4;
        out[d] = src[s];
        out[d + 1] = src[s + 1];
        out[d + 2] = src[s + 2];
        out[d + 3] = src[s + 3];
      }
    }
    return out;
  }

  // src/map/render/rooms.ts
  var CATEGORIES = [
    "terrain",
    "tintDark",
    "tintNoSundeath",
    "streamIns",
    "streamOuts",
    "trails",
    "overlays",
    "upDown",
    "doors",
    "walls",
    "dotted"
  ];
  var CATEGORY_TEX = {
    terrain: TEX.A128,
    tintDark: TEX.A128,
    tintNoSundeath: TEX.A128,
    streamIns: TEX.A128,
    streamOuts: TEX.A128,
    trails: TEX.A64,
    overlays: TEX.A128,
    upDown: TEX.A128,
    doors: TEX.A256,
    walls: TEX.A128,
    dotted: TEX.DOTTED
  };
  var UNTEXTURED = /* @__PURE__ */ new Set(["tintDark", "tintNoSundeath"]);
  var FILE_ARRAYS = { [TEX.A128]: "A128", [TEX.A64]: "A64", [TEX.A256]: "A256" };
  function roadIndex(map, room) {
    let m = 0;
    for (let d = 0; d < 4; d++) if (map.exitFlags[room * DIR_COUNT + d] & EXIT_FLAG.ROAD) m |= 1 << d;
    return m;
  }
  function wallColor(flags, vertical) {
    if (vertical && flags & EXIT_FLAG.CLIMB) return NC.VERTICAL_CLIMB;
    if (flags & EXIT_FLAG.NO_FLEE) return NC.WALL_NO_FLEE;
    if (flags & EXIT_FLAG.RANDOM) return NC.WALL_RANDOM;
    if (flags & (EXIT_FLAG.FALL | EXIT_FLAG.DAMAGE)) return NC.WALL_FALL_DAMAGE;
    if (flags & EXIT_FLAG.SPECIAL) return NC.WALL_SPECIAL;
    if (flags & EXIT_FLAG.CLIMB) return NC.WALL_CLIMB;
    if (flags & EXIT_FLAG.GUARDED) return NC.WALL_GUARDED;
    if (flags & EXIT_FLAG.NO_MATCH) return NC.WALL_NO_MATCH;
    return -1;
  }
  function visitRoom(map, r, out, drawNotMappedExits = true) {
    const x = map.x[r];
    const y = map.y[r];
    const z = map.z[r];
    const add2 = (cat, tex, color = NC.DEFAULT) => {
      out[cat].push(x, y, z, tex | color << 8);
    };
    const terrain = map.terrain[r];
    const road = roadIndex(map, r);
    add2("terrain", terrain === TERRAIN_ROAD ? L128.road(road) : L128.terrain(terrain));
    if (road !== 0 && terrain !== TERRAIN_ROAD) add2("trails", road);
    if (map.light[r] === LIGHT.DARK) add2("tintDark", 0, NC.ROOM_DARK);
    else if (map.sundeath[r] === SUNDEATH.NO_SUNDEATH) add2("tintNoSundeath", 0, NC.ROOM_NO_SUNDEATH);
    const mob = map.mobFlags[r];
    for (let b = 0; b < 19; b++) if (mob & 1 << b) add2("overlays", L128.mob(b));
    const load = map.loadFlags[r];
    for (let b = 0; b < 25; b++) if (load & 1 << b) add2("overlays", L128.load(b));
    if (map.ridable[r] === RIDABLE.NOT_RIDABLE) add2("overlays", L128.noRide);
    const inFlow = (dir) => {
      const slot = r * DIR_COUNT + dir;
      for (let k = map.inStart[slot]; k < map.inStart[slot + 1]; k++) {
        const src = map.inFrom[k];
        for (let td = 0; td < 6; td++) {
          const ts = src * DIR_COUNT + td;
          if (!(map.exitFlags[ts] & EXIT_FLAG.FLOW)) continue;
          for (let j = map.outStart[ts]; j < map.outStart[ts + 1]; j++) if (map.outTo[j] === r) return true;
        }
      }
      return false;
    };
    const hasIn = (dir) => map.inStart[r * DIR_COUNT + dir + 1] > map.inStart[r * DIR_COUNT + dir];
    for (let dir = 0; dir < 4; dir++) {
      const slot = r * DIR_COUNT + dir;
      const flags = map.exitFlags[slot];
      const isExit = (flags & EXIT_FLAG.EXIT) !== 0;
      const isDoor = (flags & EXIT_FLAG.DOOR) !== 0;
      if (drawNotMappedExits && flags & EXIT_FLAG.UNMAPPED) {
        add2("dotted", dir, NC.WALL_NOT_MAPPED);
      } else {
        const c = wallColor(flags, false);
        if (c >= 0) add2("dotted", dir, c);
        if (flags & EXIT_FLAG.FLOW) add2("streamOuts", L128.streamOut(dir));
      }
      if (!isExit || isDoor) {
        const hasOut2 = map.outStart[slot + 1] > map.outStart[slot];
        if (!isDoor && hasOut2) add2("dotted", dir, NC.WALL_BUG_WALL_DOOR);
        else add2("walls", L128.wall(dir), NC.WALL_REGULAR_EXIT);
      }
      if (isDoor) add2("doors", L256.door(dir), NC.WALL_REGULAR_EXIT);
      if (hasIn(dir) && inFlow(dir)) add2("streamIns", L128.streamIn(dir));
    }
    for (let dir = 4; dir < 6; dir++) {
      const flags = map.exitFlags[r * DIR_COUNT + dir];
      const climb = (flags & EXIT_FLAG.CLIMB) !== 0;
      const up = dir === 4;
      const icon = climb ? up ? L128.exitClimbUp : L128.exitClimbDown : up ? L128.exitUp : L128.exitDown;
      if (drawNotMappedExits && flags & EXIT_FLAG.UNMAPPED) {
        add2("upDown", icon, NC.WALL_NOT_MAPPED);
        continue;
      }
      if (!(flags & EXIT_FLAG.EXIT)) continue;
      const c = wallColor(flags, true);
      add2("upDown", icon, c >= 0 ? c : NC.VERTICAL_REGULAR_EXIT);
      if (flags & EXIT_FLAG.DOOR) add2("doors", L256.door(dir), NC.WALL_REGULAR_EXIT);
      if (flags & EXIT_FLAG.FLOW) add2("streamOuts", L128.streamOut(dir));
      if (hasIn(dir) && inFlow(dir)) add2("streamIns", L128.streamIn(dir));
    }
  }
  var emptyLists = () => {
    const l = {};
    for (const c of CATEGORIES) l[c] = [];
    return l;
  };
  function roomsByLayer(map) {
    const by = /* @__PURE__ */ new Map();
    for (let r = 0; r < map.roomCount; r++) {
      const z = map.z[r];
      const l = by.get(z);
      if (l) l.push(r);
      else by.set(z, [r]);
    }
    return new Map([...by.entries()].sort((a, b) => a[0] - b[0]));
  }
  function buildRoomMeshes(map, layers = roomsByLayer(map)) {
    const out = [];
    for (const [z, rooms] of layers) {
      const lists = emptyLists();
      for (const r of rooms) visitRoom(map, r, lists);
      let total = 0;
      for (const c of CATEGORIES) total += lists[c].length;
      const inst = new Int32Array(total);
      const ranges = {};
      let at = 0;
      for (const c of CATEGORIES) {
        const l = lists[c];
        inst.set(l, at);
        ranges[c] = { first: at / 4, count: l.length / 4 };
        at += l.length;
      }
      out.push({ z, inst, ranges });
    }
    return out;
  }
  function roomMeshPixmaps(meshes) {
    const out = /* @__PURE__ */ new Set();
    for (const m of meshes) {
      for (const cat of CATEGORIES) {
        const arr = FILE_ARRAYS[CATEGORY_TEX[cat]];
        if (!arr || UNTEXTURED.has(cat)) continue;
        const files = ARRAY_FILES[arr].files;
        const { first, count } = m.ranges[cat];
        for (let i = first; i < first + count; i++) out.add(`pixmaps/${files[m.inst[i * 4 + 3] & 255]}`);
      }
    }
    return out;
  }

  // src/map/mm2.ts
  var MM2_MAGIC = 4289900289;
  var MM2_VERSION = 42;
  var MM2_MIN_VERSION = 17;
  var MM2_SCHEMA = {
    initial: 17,
    // 2.0.0 (2006)
    ridable: 24,
    // + ridable byte
    zlib: 25,
    // zlib stream without a length prefix
    doorFlags16: 32,
    // 16-bit door flags; infomark class and angle
    largerFlags: 33,
    // 16-bit exit flags, 32-bit mob/load flags, sundeath
    qCompress: 34,
    // qCompress: u32 length + zlib
    discardNoMatch: 35,
    // NO_MATCH exit flags from 25–34 were corrupt
    newCoords: 36,
    // 19.10: +y north (was south), infomark offsets dropped
    noInboundLinks: 38,
    // 25.04: inbound links no longer stored
    removeUpToDate: 39,
    // upToDate byte dropped
    serverId: 40,
    // + server room id
    deathFlag: 41,
    // death terrain (15) → INDOORS + DEATHTRAP load flag
    area: 42
    // + area
  };
  var SUPPORTED = new Set(Object.values(MM2_SCHEMA));
  var V = MM2_SCHEMA;
  var MM2_INFLATE_MAX = 256 * 1024 * 1024;
  var Mm2Error = class extends Error {
    name = "Mm2Error";
  };
  var inflateZlib = async (zlib, max = MM2_INFLATE_MAX) => {
    const reader = new Blob([zlib]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const chunks = [];
    let n = 0;
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > max) {
        void reader.cancel().catch(() => {
        });
        throw new Mm2Error(`more than ${max} bytes`);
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
  };
  function mm2Compression(version) {
    return version >= V.qCompress ? "qcompress" : version >= V.zlib ? "zlib" : "none";
  }
  function readMm2Header(bytes) {
    if (bytes.byteLength < 8) throw new Mm2Error("Not an MMapper map (.mm2): file too short");
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint32(0) !== MM2_MAGIC) throw new Mm2Error("Not an MMapper map (.mm2): bad magic number");
    const version = dv.getUint32(4);
    if (!SUPPORTED.has(version)) {
      const why = version > MM2_VERSION ? "it is newer than this reader knows. Save it from MMapper 26.06 (or older) instead, or report it." : "MMapper never released it. Open and save the map in a current MMapper first.";
      throw new Mm2Error(
        `Unsupported MMapper map version ${version}: versions ${MM2_MIN_VERSION}\u2013${MM2_VERSION} (MMapper 2.0 to 26.06, except 37) can be read, and ${why}`
      );
    }
    const compression = mm2Compression(version);
    if (compression !== "qcompress") return { version, compression, length: null, offset: 8 };
    if (bytes.byteLength < 12) throw new Mm2Error("Not an MMapper map (.mm2): file too short");
    return { version, compression, length: dv.getUint32(8), offset: 12 };
  }
  async function readMm2(bytes, inflate2 = inflateZlib) {
    const { version, compression, length, offset } = readMm2Header(bytes);
    let payload;
    if (compression === "none") {
      payload = bytes.subarray(offset);
    } else {
      try {
        payload = await inflate2(bytes.subarray(offset), Math.min(length ?? MM2_INFLATE_MAX, MM2_INFLATE_MAX));
      } catch (err) {
        throw new Mm2Error(`Damaged MMapper map: decompression failed (${err instanceof Error ? err.message : String(err)})`);
      }
    }
    if (length !== null && payload.byteLength !== length) {
      throw new Mm2Error(`Damaged MMapper map: ${payload.byteLength} bytes after decompression, header says ${length}`);
    }
    return parseMm2Payload(payload, version);
  }
  var NO_TARGET = 4294967295;
  var TERRAIN_MAX = 14;
  var DEATH_TERRAIN = 15;
  var MOB_MASK = (1 << 19) - 1;
  var LOAD_MASK = (1 << 25) - 1;
  var EXIT_MASK = (1 << 13) - 1;
  var DOOR_MASK = (1 << 11) - 1;
  var LOAD_DEATHTRAP = 1 << 24;
  var clampEnum = (v, max) => v > max ? 0 : v;
  function parseMm2Payload(u, version = MM2_VERSION) {
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    const end = u.byteLength;
    const td = new TextDecoder("utf-16be");
    let p = 0;
    const need = (n) => {
      if (p + n > end) throw new Mm2Error(`Damaged MMapper map: unexpected end of data at byte ${p}`);
    };
    const u8 = () => {
      need(1);
      return u[p++];
    };
    const u16 = () => {
      need(2);
      const v = dv.getUint16(p);
      p += 2;
      return v;
    };
    const u32 = () => {
      need(4);
      const v = dv.getUint32(p);
      p += 4;
      return v;
    };
    const i32 = () => {
      need(4);
      const v = dv.getInt32(p);
      p += 4;
      return v;
    };
    const str = () => {
      const n = u32();
      if (n === NO_TARGET || n === 0) return "";
      need(n);
      const s = td.decode(u.subarray(p, p + n));
      p += n;
      return s;
    };
    const skipStr = () => {
      const n = u32();
      if (n === NO_TARGET) return;
      need(n);
      p += n;
    };
    const skip = (n) => {
      need(n);
      p += n;
    };
    const hasArea = version >= V.area;
    const hasServerId = version >= V.serverId;
    const deathTerrain = version < V.deathFlag;
    const hasUpToDate = version < V.removeUpToDate;
    const hasInbound = version < V.noInboundLinks;
    const esu = version < V.newCoords;
    const wide = version >= V.largerFlags;
    const wideDoor = version >= V.doorFlags16;
    const hasRidable = version >= V.ridable;
    const dropNoMatch = version >= V.zlib && version < V.discardNoMatch;
    const ySign = esu ? -1 : 1;
    const rooms = u32();
    const marks = u32();
    if (rooms > end / 70 || marks > end / 29) throw new Mm2Error("Damaged MMapper map: impossible room or mark count");
    const selected = { x: i32(), y: i32() * ySign, z: i32() };
    const slots = rooms * DIR_COUNT;
    const x = new Int32Array(rooms);
    const y = new Int32Array(rooms);
    const z = new Int32Array(rooms);
    const extId = new Uint32Array(rooms);
    const serverId = new Uint32Array(rooms);
    const terrain = new Uint8Array(rooms);
    const light = new Uint8Array(rooms);
    const align = new Uint8Array(rooms);
    const portable = new Uint8Array(rooms);
    const ridable = new Uint8Array(rooms);
    const sundeath = new Uint8Array(rooms);
    const mobFlags = new Uint32Array(rooms);
    const loadFlags = new Uint32Array(rooms);
    const names = new Array(rooms);
    const descs = new Array(rooms);
    const areas = new Array(rooms);
    const contents = new Array(rooms);
    const notes = new Array(rooms);
    const exitFlags = new Uint16Array(slots);
    const doorFlags = new Uint16Array(slots);
    const doorNames = /* @__PURE__ */ new Map();
    const outStart = new Uint32Array(slots + 1);
    let ext = new Uint32Array(Math.max(16, rooms * 2));
    let nOut = 0;
    const inSlot = [];
    const inExt = [];
    for (let r = 0; r < rooms; r++) {
      areas[r] = hasArea ? str() : "";
      names[r] = str();
      descs[r] = str();
      contents[r] = str();
      extId[r] = u32();
      serverId[r] = hasServerId ? u32() : 0;
      notes[r] = str();
      const t = u8();
      let death = false;
      if (deathTerrain && t === DEATH_TERRAIN) {
        death = true;
        terrain[r] = 1;
      } else {
        terrain[r] = clampEnum(t, TERRAIN_MAX);
      }
      light[r] = clampEnum(u8(), 2);
      align[r] = clampEnum(u8(), 3);
      portable[r] = clampEnum(u8(), 2);
      ridable[r] = hasRidable ? clampEnum(u8(), 2) : 0;
      sundeath[r] = wide ? clampEnum(u8(), 2) : 0;
      mobFlags[r] = (wide ? u32() : u16()) & MOB_MASK;
      loadFlags[r] = (wide ? u32() : u16()) & LOAD_MASK | (death ? LOAD_DEATHTRAP : 0);
      if (hasUpToDate) skip(1);
      x[r] = i32();
      y[r] = i32() * ySign;
      z[r] = i32();
      for (let d = 0; d < DIR_COUNT; d++) {
        const s = r * DIR_COUNT + d;
        let ef = (wide ? u16() : u8()) & EXIT_MASK;
        if (dropNoMatch) ef &= ~EXIT_FLAG.NO_MATCH;
        exitFlags[s] = ef;
        doorFlags[s] = (wideDoor ? u16() : u8()) & DOOR_MASK;
        const door = str();
        if (door !== "") doorNames.set(s, door);
        if (hasInbound) {
          for (let t2 = u32(); t2 !== NO_TARGET; t2 = u32()) {
            inSlot.push(s);
            inExt.push(t2);
          }
        }
        outStart[s] = nOut;
        for (let t2 = u32(); t2 !== NO_TARGET; t2 = u32()) {
          if (nOut === ext.length) {
            const grown = new Uint32Array(ext.length * 2);
            grown.set(ext);
            ext = grown;
          }
          ext[nOut++] = t2;
        }
      }
    }
    outStart[slots] = nOut;
    const text = new Array(marks);
    const im = {
      count: marks,
      type: new Uint8Array(marks),
      cls: new Uint8Array(marks),
      angle: new Int32Array(marks),
      x1: new Int32Array(marks),
      y1: new Int32Array(marks),
      z1: new Int32Array(marks),
      x2: new Int32Array(marks),
      y2: new Int32Array(marks),
      z2: new Int32Array(marks),
      text
    };
    for (let m = 0; m < marks; m++) {
      if (esu) skipStr();
      const t = str();
      if (esu) skip(9);
      let type = u8();
      if (type > INFOMARK_TYPE.ARROW) type = INFOMARK_TYPE.TEXT;
      let cls = 0;
      let angle = 0;
      if (wideDoor) {
        cls = u8();
        if (cls > 9) cls = 0;
        angle = i32();
        if (esu) angle = Math.trunc(angle / INFOMARK_SCALE);
      }
      let x1 = i32();
      let y1 = i32();
      const z1 = i32();
      let x2 = i32();
      let y2 = i32();
      const z2 = i32();
      if (esu) {
        const H = INFOMARK_SCALE / 2;
        const T2 = INFOMARK_SCALE / 10;
        x1 += H;
        y1 -= H;
        x2 += H;
        y2 -= H;
        if (type === INFOMARK_TYPE.TEXT) {
          x1 += T2;
          y1 += 3 * T2;
          x2 += T2;
          y2 += 3 * T2;
        } else if (type === INFOMARK_TYPE.ARROW) {
          y1 += INFOMARK_SCALE / 20;
          x2 += T2;
          y2 += T2;
        }
        angle = -angle;
        y1 = -y1;
        y2 = -y2;
      }
      im.type[m] = type;
      im.cls[m] = cls;
      im.angle[m] = angle;
      im.x1[m] = x1;
      im.y1[m] = y1;
      im.z1[m] = z1;
      im.x2[m] = x2;
      im.y2[m] = y2;
      im.z2[m] = z2;
      text[m] = type !== INFOMARK_TYPE.TEXT ? "" : t === "" ? "New Marker" : t;
    }
    if (p !== end) throw new Mm2Error(`Damaged MMapper map: ${end - p} unexpected bytes after the last infomark`);
    const byExt = /* @__PURE__ */ new Map();
    for (let r = 0; r < rooms; r++) byExt.set(extId[r], r);
    const added = /* @__PURE__ */ new Map();
    let nAdded = 0;
    for (let i = 0; i < inSlot.length; i++) {
      const bSlot = inSlot[i];
      const from = byExt.get(inExt[i]);
      if (from === void 0) continue;
      const b = Math.floor(bSlot / DIR_COUNT);
      const aSlot = from * DIR_COUNT + OPPOSITE[bSlot % DIR_COUNT];
      const bExt = extId[b];
      let has = false;
      for (let j = outStart[aSlot]; j < outStart[aSlot + 1] && !has; j++) has = ext[j] === bExt;
      const list = added.get(aSlot);
      if (has || list?.includes(b)) continue;
      if (list) list.push(b);
      else added.set(aSlot, [b]);
      nAdded++;
    }
    const outTo = new Uint32Array(nOut + nAdded);
    let k = 0;
    for (let s = 0; s < slots; s++) {
      const a = outStart[s];
      const b = outStart[s + 1];
      outStart[s] = k;
      for (let j = a; j < b; j++) {
        const idx = byExt.get(ext[j]);
        if (idx !== void 0) outTo[k++] = idx;
      }
      const extra = nAdded > 0 ? added.get(s) : void 0;
      if (extra) for (const t of extra) outTo[k++] = t;
      let f = exitFlags[s];
      const hasOut2 = b > a || extra !== void 0;
      const isExit = (f & EXIT_FLAG.EXIT) !== 0;
      const unmapped = !hasOut2 && isExit;
      const exit = hasOut2 || unmapped;
      const door = exit && ((f & EXIT_FLAG.DOOR) !== 0 || doorFlags[s] !== 0 || doorNames.has(s));
      f = exit ? f | EXIT_FLAG.EXIT : f & ~EXIT_FLAG.EXIT;
      f = door ? f | EXIT_FLAG.DOOR : f & ~EXIT_FLAG.DOOR;
      f = unmapped ? f | EXIT_FLAG.UNMAPPED : f & ~EXIT_FLAG.UNMAPPED;
      exitFlags[s] = f;
      if (!door) {
        doorFlags[s] = 0;
        doorNames.delete(s);
      }
    }
    outStart[slots] = k;
    const map = {
      version,
      roomCount: rooms,
      selected,
      x,
      y,
      z,
      extId,
      serverId,
      terrain,
      light,
      align,
      portable,
      ridable,
      sundeath,
      mobFlags,
      loadFlags,
      names,
      descs,
      areas,
      contents,
      notes,
      exitFlags,
      doorFlags,
      doorNames,
      outStart,
      outTo: k === outTo.length ? outTo : outTo.slice(0, k),
      inStart: new Uint32Array(0),
      inFrom: new Uint32Array(0),
      infomarks: im,
      byServerId: /* @__PURE__ */ new Map(),
      byNameDesc: /* @__PURE__ */ new Map(),
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0, count: 0 },
      layers: /* @__PURE__ */ new Map()
    };
    buildIndexes(map);
    return map;
  }
  async function mapHash(bytes) {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return "";
    const d = new Uint8Array(await subtle.digest("SHA-256", bytes));
    let s = "";
    for (let i = 0; i < 16; i++) s += d[i].toString(16).padStart(2, "0");
    return s;
  }

  // src/map/mm2-write.ts
  var deflateZlib = async (raw) => {
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
  var Writer = class {
    buf = new Uint8Array(1 << 16);
    dv = new DataView(this.buf.buffer);
    p = 0;
    room(n) {
      if (this.p + n <= this.buf.length) return;
      let len = this.buf.length * 2;
      while (len < this.p + n) len *= 2;
      const b = new Uint8Array(len);
      b.set(this.buf);
      this.buf = b;
      this.dv = new DataView(b.buffer);
    }
    u8(v) {
      this.room(1);
      this.buf[this.p++] = v;
    }
    u16(v) {
      this.room(2);
      this.dv.setUint16(this.p, v);
      this.p += 2;
    }
    u32(v) {
      this.room(4);
      this.dv.setUint32(this.p, v >>> 0);
      this.p += 4;
    }
    i32(v) {
      this.room(4);
      this.dv.setInt32(this.p, v);
      this.p += 4;
    }
    str(s) {
      this.u32(s.length * 2);
      this.room(s.length * 2);
      for (let i = 0; i < s.length; i++) {
        this.dv.setUint16(this.p, s.charCodeAt(i));
        this.p += 2;
      }
    }
    bytes() {
      return this.buf.slice(0, this.p);
    }
  };
  var DEATH_TERRAIN2 = 15;
  var INDOORS = 1;
  var LOAD_DEATHTRAP2 = 1 << 24;
  function encodeMm2Payload(map, version = MM2_VERSION) {
    const w = new Writer();
    const n = map.roomCount;
    const im = map.infomarks;
    const esu = version < MM2_SCHEMA.newCoords;
    const wide = version >= MM2_SCHEMA.largerFlags;
    const wideDoor = version >= MM2_SCHEMA.doorFlags16;
    const ySign = esu ? -1 : 1;
    w.u32(n);
    w.u32(im.count);
    w.i32(map.selected.x);
    w.i32(map.selected.y * ySign);
    w.i32(map.selected.z);
    for (let r = 0; r < n; r++) {
      if (version >= MM2_SCHEMA.area) w.str(map.areas[r] ?? "");
      w.str(map.names[r] ?? "");
      w.str(map.descs[r] ?? "");
      w.str(map.contents[r] ?? "");
      w.u32(map.extId[r]);
      if (version >= MM2_SCHEMA.serverId) w.u32(map.serverId[r]);
      w.str(map.notes[r] ?? "");
      const death = version < MM2_SCHEMA.deathFlag && map.terrain[r] === INDOORS && (map.loadFlags[r] & LOAD_DEATHTRAP2) !== 0;
      w.u8(death ? DEATH_TERRAIN2 : map.terrain[r]);
      w.u8(map.light[r]);
      w.u8(map.align[r]);
      w.u8(map.portable[r]);
      if (version >= MM2_SCHEMA.ridable) w.u8(map.ridable[r]);
      if (wide) {
        w.u8(map.sundeath[r]);
        w.u32(map.mobFlags[r]);
        w.u32(map.loadFlags[r]);
      } else {
        w.u16(map.mobFlags[r] & 65535);
        w.u16(map.loadFlags[r] & 65535);
      }
      if (version < MM2_SCHEMA.removeUpToDate) w.u8(1);
      w.i32(map.x[r]);
      w.i32(map.y[r] * ySign);
      w.i32(map.z[r]);
      for (let d = 0; d < DIR_COUNT; d++) {
        const s = r * DIR_COUNT + d;
        if (wide) w.u16(map.exitFlags[s]);
        else w.u8(map.exitFlags[s] & 255);
        if (wideDoor) w.u16(map.doorFlags[s]);
        else w.u8(map.doorFlags[s] & 255);
        w.str(map.doorNames.get(s) ?? "");
        if (version < MM2_SCHEMA.noInboundLinks) {
          for (let k = map.inStart[s]; k < map.inStart[s + 1]; k++) w.u32(map.extId[map.inFrom[k]]);
          w.u32(4294967295);
        }
        for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) w.u32(map.extId[map.outTo[k]]);
        w.u32(4294967295);
      }
    }
    for (let m = 0; m < im.count; m++) {
      const type = im.type[m];
      let angle = im.angle[m];
      let x1 = im.x1[m];
      let y1 = im.y1[m];
      let x2 = im.x2[m];
      let y2 = im.y2[m];
      if (esu) {
        const H = INFOMARK_SCALE / 2;
        const T2 = INFOMARK_SCALE / 10;
        y1 = -y1;
        y2 = -y2;
        angle = -angle * INFOMARK_SCALE;
        if (type === INFOMARK_TYPE.TEXT) {
          x1 -= T2;
          y1 -= 3 * T2;
          x2 -= T2;
          y2 -= 3 * T2;
        } else if (type === INFOMARK_TYPE.ARROW) {
          y1 -= INFOMARK_SCALE / 20;
          x2 -= T2;
          y2 -= T2;
        }
        x1 -= H;
        y1 += H;
        x2 -= H;
        y2 += H;
        w.str("");
      }
      w.str(im.text[m] ?? "");
      if (esu) for (let i = 0; i < 9; i++) w.u8(0);
      w.u8(type);
      if (wideDoor) {
        w.u8(im.cls[m]);
        w.i32(angle);
      }
      w.i32(x1);
      w.i32(y1);
      w.i32(im.z1[m]);
      w.i32(x2);
      w.i32(y2);
      w.i32(im.z2[m]);
    }
    return w.bytes();
  }
  async function wrapMm2(payload, deflate = deflateZlib, version = MM2_VERSION) {
    const mode = mm2Compression(version);
    const body = mode === "none" ? payload : await deflate(payload);
    const head = mode === "qcompress" ? 12 : 8;
    const out = new Uint8Array(head + body.byteLength);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, MM2_MAGIC);
    dv.setUint32(4, version);
    if (mode === "qcompress") dv.setUint32(8, payload.byteLength);
    out.set(body, head);
    return out;
  }
  function writeMm2(map, deflate = deflateZlib, version = MM2_VERSION) {
    return wrapMm2(encodeMm2Payload(map, version), deflate, version);
  }

  // src/map/subset.ts
  function subsetMap(map, rooms, markMargin = 2) {
    const keep = [...new Set(rooms)].filter((r) => r >= 0 && r < map.roomCount).sort((a, b) => a - b);
    const n = keep.length;
    const newIdx = new Int32Array(map.roomCount).fill(-1);
    keep.forEach((r, i) => newIdx[r] = i);
    const pick = (src, make) => {
      const out = make(n);
      for (let i = 0; i < n; i++) out[i] = src[keep[i]];
      return out;
    };
    const slots = n * DIR_COUNT;
    const exitFlags = new Uint16Array(slots);
    const doorFlags = new Uint16Array(slots);
    const doorNames = /* @__PURE__ */ new Map();
    const outStart = new Uint32Array(slots + 1);
    const to = [];
    for (let i = 0; i < n; i++) {
      const r = keep[i];
      for (let d = 0; d < DIR_COUNT; d++) {
        const s = r * DIR_COUNT + d;
        const t = i * DIR_COUNT + d;
        exitFlags[t] = map.exitFlags[s];
        doorFlags[t] = map.doorFlags[s];
        const name = map.doorNames.get(s);
        if (name !== void 0) doorNames.set(t, name);
        outStart[t] = to.length;
        for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) {
          const j = newIdx[map.outTo[k]];
          if (j >= 0) to.push(j);
        }
      }
    }
    outStart[slots] = to.length;
    const sub2 = {
      version: map.version,
      roomCount: n,
      selected: { ...map.selected },
      x: pick(map.x, (k) => new Int32Array(k)),
      y: pick(map.y, (k) => new Int32Array(k)),
      z: pick(map.z, (k) => new Int32Array(k)),
      extId: pick(map.extId, (k) => new Uint32Array(k)),
      serverId: pick(map.serverId, (k) => new Uint32Array(k)),
      terrain: pick(map.terrain, (k) => new Uint8Array(k)),
      light: pick(map.light, (k) => new Uint8Array(k)),
      align: pick(map.align, (k) => new Uint8Array(k)),
      portable: pick(map.portable, (k) => new Uint8Array(k)),
      ridable: pick(map.ridable, (k) => new Uint8Array(k)),
      sundeath: pick(map.sundeath, (k) => new Uint8Array(k)),
      mobFlags: pick(map.mobFlags, (k) => new Uint32Array(k)),
      loadFlags: pick(map.loadFlags, (k) => new Uint32Array(k)),
      names: keep.map((r) => map.names[r]),
      descs: keep.map((r) => map.descs[r]),
      areas: keep.map((r) => map.areas[r]),
      // Contents only feed search (ADR 0077), which a replay does not offer.
      contents: keep.map(() => ""),
      notes: keep.map((r) => map.notes[r]),
      exitFlags,
      doorFlags,
      doorNames,
      outStart,
      outTo: Uint32Array.from(to),
      inStart: new Uint32Array(0),
      inFrom: new Uint32Array(0),
      infomarks: subsetMarks(map, keep, markMargin),
      byServerId: /* @__PURE__ */ new Map(),
      byNameDesc: /* @__PURE__ */ new Map(),
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0, count: 0 },
      layers: /* @__PURE__ */ new Map()
    };
    buildIndexes(sub2);
    return sub2;
  }
  function subsetMarks(map, keep, margin) {
    const box = /* @__PURE__ */ new Map();
    for (const r of keep) {
      const z = map.z[r];
      const x = map.x[r];
      const y = map.y[r];
      const b = box.get(z);
      if (!b) box.set(z, { x0: x, x1: x + 1, y0: y, y1: y + 1 });
      else {
        b.x0 = Math.min(b.x0, x);
        b.x1 = Math.max(b.x1, x + 1);
        b.y0 = Math.min(b.y0, y);
        b.y1 = Math.max(b.y1, y + 1);
      }
    }
    const im = map.infomarks;
    const inside = (x, y, z) => {
      const b = box.get(z);
      if (!b) return false;
      const wx = x / INFOMARK_SCALE;
      const wy = y / INFOMARK_SCALE;
      return wx >= b.x0 - margin && wx <= b.x1 + margin && wy >= b.y0 - margin && wy <= b.y1 + margin;
    };
    const sel = [];
    for (let m = 0; m < im.count; m++) {
      if (inside(im.x1[m], im.y1[m], im.z1[m]) || inside(im.x2[m], im.y2[m], im.z2[m])) sel.push(m);
    }
    const k = sel.length;
    const i32 = (src) => Int32Array.from(sel, (m) => src[m]);
    return {
      count: k,
      type: Uint8Array.from(sel, (m) => im.type[m]),
      cls: Uint8Array.from(sel, (m) => im.cls[m]),
      angle: i32(im.angle),
      x1: i32(im.x1),
      y1: i32(im.y1),
      z1: i32(im.z1),
      x2: i32(im.x2),
      y2: i32(im.y2),
      z2: i32(im.z2),
      text: sel.map((m) => im.text[m])
    };
  }
  function neighbourhood(map, rooms, depth = 1) {
    const seen = /* @__PURE__ */ new Set();
    let frontier = [];
    for (const r of rooms) {
      if (r >= 0 && r < map.roomCount && !seen.has(r)) {
        seen.add(r);
        frontier.push(r);
      }
    }
    for (let step = 0; step < depth && frontier.length > 0; step++) {
      const next = [];
      const visit = (t) => {
        if (!seen.has(t)) {
          seen.add(t);
          next.push(t);
        }
      };
      for (const r of frontier) {
        const a = r * DIR_COUNT;
        const b = a + DIR_COUNT;
        for (let k = map.outStart[a]; k < map.outStart[b]; k++) visit(map.outTo[k]);
        for (let k = map.inStart[a]; k < map.inStart[b]; k++) visit(map.inFrom[k]);
      }
      frontier = next;
    }
    return seen;
  }

  // src/map/tools.ts
  var AMBIGUOUS_MAX = 4;
  function adjacent(map, a, b) {
    const s = a * DIR_COUNT;
    for (let k = map.outStart[s]; k < map.outStart[s + DIR_COUNT]; k++) if (map.outTo[k] === b) return true;
    for (let k = map.inStart[s]; k < map.inStart[s + DIR_COUNT]; k++) if (map.inFrom[k] === b) return true;
    return false;
  }
  function resolveVisits(map, visits) {
    const out = /* @__PURE__ */ new Set();
    let last2 = -1;
    for (const v of visits.rooms) {
      let r = v.id !== void 0 ? map.byServerId.get(v.id) ?? -1 : -1;
      if (r < 0 && v.name !== void 0) {
        const c = roomsByNameDesc(map, v.name, v.desc ?? "");
        if (c.length === 1) r = c[0];
        else if (c.length > 1) {
          const near = last2 >= 0 ? c.filter((x) => adjacent(map, last2, x)) : [];
          if (near.length === 1) r = near[0];
          else if (c.length <= AMBIGUOUS_MAX) for (const x of c) out.add(x);
        }
      }
      if (r >= 0) out.add(r);
      last2 = r;
    }
    for (const id of visits.mapIds) {
      const r = map.byServerId.get(id);
      if (r !== void 0) out.add(r);
    }
    return out;
  }
  var SUBSET_MARGIN = 16;
  var SUBSET_RING = 1;
  function spatialMargin(map, rooms, margin) {
    const cells = /* @__PURE__ */ new Set();
    const key = (x, y, z) => `${x},${y},${z}`;
    for (const r of rooms) {
      const x0 = map.x[r];
      const y0 = map.y[r];
      const z0 = map.z[r];
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -margin; dx <= margin; dx++) {
          for (let dy = -margin; dy <= margin; dy++) cells.add(key(x0 + dx, y0 + dy, z0 + dz));
        }
      }
    }
    const out = new Set(rooms);
    if (cells.size === 0) return out;
    for (let r = 0; r < map.roomCount; r++) if (cells.has(key(map.x[r], map.y[r], map.z[r]))) out.add(r);
    return out;
  }
  function replaySubset(map, visits, o = {}) {
    const visited = resolveVisits(map, visits);
    if (visited.size === 0) return null;
    const area = neighbourhood(map, spatialMargin(map, visited, o.margin ?? SUBSET_MARGIN), o.ring ?? SUBSET_RING);
    const sub2 = subsetMap(map, area);
    const first = [...visited][0];
    sub2.selected = { x: map.x[first], y: map.y[first], z: map.z[first] };
    return { map: sub2, visited: visited.size };
  }
  function neededAssets(map) {
    const px = /* @__PURE__ */ new Set([...roomMeshPixmaps(buildRoomMeshes(map)), ...CHARACTER_PIXMAPS]);
    return [...[...px].sort(), ...FONT_FILES];
  }
  async function loadSource(source, env) {
    if (source.kind === "data") return { map: source.map, name: source.name };
    let bytes;
    let name;
    if (source.kind === "url") {
      const res = await env.fetch(source.url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${source.url}`);
      bytes = new Uint8Array(await res.arrayBuffer());
      name = source.name ?? decodeURIComponent(source.url.split("/").pop() ?? source.url);
    } else {
      bytes = new Uint8Array(source.bytes);
      name = source.name;
    }
    return { map: await readMm2(bytes, env.inflate ?? inflateZlib), name };
  }
  async function runMapToolRequest(req, env) {
    try {
      if (req.t === "validate") {
        const bytes = new Uint8Array(req.bytes);
        const map2 = await readMm2(bytes, env.inflate ?? inflateZlib);
        if (map2.roomCount === 0) throw new Error("The map has no rooms");
        return {
          ok: true,
          t: "validate",
          info: { rooms: map2.roomCount, infomarks: map2.infomarks.count, serverIds: map2.byServerId.size, hash: await mapHash(bytes) }
        };
      }
      const { map, name } = await loadSource(req.source, env);
      const o = {};
      if (req.margin !== void 0) o.margin = req.margin;
      if (req.ring !== void 0) o.ring = req.ring;
      const sub2 = replaySubset(map, req.visits, o);
      if (!sub2) return { ok: true, t: "subset", result: { mm2: null, rooms: 0, visited: 0, assets: [], name } };
      if (req.notes === false) sub2.map.notes = sub2.map.notes.map(() => "");
      return {
        ok: true,
        t: "subset",
        result: {
          mm2: await writeMm2(sub2.map, env.deflate ?? deflateZlib),
          rooms: sub2.map.roomCount,
          visited: sub2.visited,
          assets: neededAssets(sub2.map),
          name
        }
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }

  // src/map/assets.ts
  function overlayPath(overlay, path) {
    if (!overlay || !path.startsWith("pixmaps/")) return path;
    const f = path.slice("pixmaps/".length);
    const alias = overlay.aliases && Object.hasOwn(overlay.aliases, f) ? overlay.aliases[f] : void 0;
    if (alias !== void 0) return overlay.dir + alias;
    return overlay.files.includes(f) ? overlay.dir + f : path;
  }
  function assetResolver(src, fetchFn = fetch) {
    if (src.kind === "base") {
      const base = src.url.endsWith("/") ? src.url : `${src.url}/`;
      const tileset = src.tileset;
      return async (path) => {
        const res = await fetchFn(base + overlayPath(tileset, path));
        if (!res.ok) throw new Error(`map asset ${path}: HTTP ${res.status}`);
        return res.blob();
      };
    }
    const files = src.files;
    const fallback = src.fallback;
    return async (path) => {
      let f = Object.hasOwn(files, path) ? files[path] : void 0;
      if (f === void 0 && fallback !== void 0 && path.startsWith("pixmaps/")) f = fallback;
      if (f === void 0) throw new Error(`map asset ${path}: not included`);
      if (typeof f !== "string") return f;
      return dataUriBlob(f);
    };
  }
  function dataUriBlob(uri) {
    const m = /^data:([a-z0-9.+/-]+);base64,/i.exec(uri);
    if (!m) throw new Error("map asset: not a base64 data: URI");
    const bin = atob(uri.slice(m[0].length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: m[1].toLowerCase() });
  }

  // src/map/view.ts
  var ZOOM_MIN = 0.04;
  var ZOOM_MAX = 5;
  var ZOOM_STEP = 1.175;
  var defaultView = () => ({ x: 0, y: 0, zoom: 1, layer: 0 });
  function pxPerRoom(zoom, z) {
    return 2640 * zoom / (60 - 7 * z);
  }
  function centreOn(v, x, y, z) {
    return { ...v, x: x + 0.5, y: y + 0.5, layer: z };
  }
  function pan(v, dx, dy) {
    const s = pxPerRoom(v.zoom, v.layer);
    return { ...v, x: v.x - dx / s, y: v.y + dy / s };
  }
  function zoomAt(v, steps, px, py, w, h) {
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * ZOOM_STEP ** steps));
    if (zoom === v.zoom) return v;
    const s0 = pxPerRoom(v.zoom, v.layer);
    const s1 = pxPerRoom(zoom, v.layer);
    const ox = px - w / 2;
    const oy = py - h / 2;
    const wx = v.x + ox / s0;
    const wy = v.y - oy / s0;
    return { ...v, zoom, x: wx - ox / s1, y: wy + oy / s1 };
  }
  function fitRooms(v, player, targets, w, h, margin = 48) {
    const pts = player ? [player, ...targets] : [...targets];
    if (pts.length === 0 || w <= 0 || h <= 0) return v;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x + 1);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y + 1);
    }
    const layer = player ? player.z : pts[0].z;
    const s = Math.min(Math.max(1, w - 2 * margin) / (maxX - minX), Math.max(1, h - 2 * margin) / (maxY - minY));
    const want = s * (60 - 7 * layer) / 2640;
    if (want < ZOOM_MIN && targets.length > 0) {
      if (player) return fitRooms(v, null, targets, w, h, margin);
      if (targets.length > 1) return fitRooms(v, null, targets.slice(0, 1), w, h, margin);
      return { ...centreOn(v, targets[0].x, targets[0].y, targets[0].z), zoom: ZOOM_MIN };
    }
    const zoom = Math.max(ZOOM_MIN, Math.min(v.zoom, want));
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom, layer };
  }

  // src/map/hover.ts
  var INDEX = /* @__PURE__ */ new WeakMap();
  function positionIndex(map) {
    let ix = INDEX.get(map);
    if (ix) return ix;
    ix = /* @__PURE__ */ new Map();
    for (let r = 0; r < map.roomCount; r++) {
      const k = `${map.x[r]},${map.y[r]},${map.z[r]}`;
      if (!ix.has(k)) ix.set(k, r);
    }
    INDEX.set(map, ix);
    return ix;
  }
  function roomAt(map, view, w, h, px, py) {
    const s = pxPerRoom(view.zoom, view.layer);
    if (!(s > 0)) return null;
    const wx = view.x + (px - w / 2) / s;
    const wy = view.y - (py - h / 2) / s;
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const room = positionIndex(map).get(`${x},${y},${view.layer}`);
    if (room === void 0) return null;
    return { room, rect: { x: w / 2 + (x - view.x) * s, y: h / 2 - (y + 1 - view.y) * s, w: s, h: s } };
  }
  var WATER2 = /* @__PURE__ */ new Set([TERRAIN.indexOf("rapids"), TERRAIN.indexOf("underwater"), TERRAIN.indexOf("water")]);
  var SUN = "*";
  function exitsText(map, room) {
    const out = [];
    const src = map.terrain[room];
    for (let d = 0; d < DIR_COUNT - 1; d++) {
      const slot = room * DIR_COUNT + d;
      const f = map.exitFlags[slot];
      if ((f & EXIT_FLAG.EXIT) === 0) continue;
      let pre = "";
      let post2 = "";
      let road = false;
      let swim = false;
      let sun = false;
      const a = map.outStart[slot];
      if (map.outStart[slot + 1] > a) {
        const t = map.outTo[a];
        if (map.sundeath[t] === SUNDEATH.SUNDEATH) {
          sun = true;
          pre += SUN;
        }
        if (WATER2.has(map.terrain[t])) {
          swim = true;
          pre += "~";
        } else if (map.terrain[t] === TERRAIN_ROAD && src === TERRAIN_ROAD) {
          road = true;
          pre += "=";
        }
      }
      let trail = false;
      if (!road && (f & EXIT_FLAG.ROAD) !== 0) {
        if (src === TERRAIN_ROAD) road = true;
        else trail = true;
        pre += road ? "=" : "-";
      }
      if ((f & EXIT_FLAG.DOOR) !== 0) {
        pre += "{";
        post2 += "}";
      } else if ((f & EXIT_FLAG.CLIMB) !== 0) {
        pre += "|";
        post2 += "|";
      }
      post2 += swim ? "~" : road ? "=" : trail ? "-" : "";
      if (sun) post2 += SUN;
      out.push(`${pre}${DIR_NAMES[d]}${post2}`);
    }
    return out.length > 0 ? `Exits: ${out.join(", ")}.` : "Exits: none.";
  }
  function hoverInfo(map, room, full) {
    const info = { name: map.names[room] ?? "", note: map.notes[room] ?? "" };
    if (!full) return info;
    info.desc = map.descs[room] ?? "";
    info.contents = map.contents[room] ?? "";
    info.exits = exitsText(map, room);
    return info;
  }

  // src/map/protocol.ts
  var MARK_ROOMS_MAX = 200;
  var MAP_PROTOCOL_VERSION = 2;
  function streamsAsIs(src) {
    return src.kind === "base" ? src.tileset?.streamsAsIs === true : src.streamsAsIs === true;
  }
  function roomTints(src) {
    return src.kind === "base" ? src.tileset?.tints : src.tints;
  }
  function tokenKey(l) {
    switch (l.k) {
      case "lib":
        return `lib:${l.id}`;
      case "own":
        return `own:${l.id}`;
      case "pub":
        return `pub:${l.id}`;
      case "drawn":
        return l.portrait === "neutral" ? "drawn:neutral" : `drawn:${l.portrait}:${l.sex}`;
      default:
        return "";
    }
  }

  // src/map/progress.ts
  function countingResolver(inner, count, changed) {
    return (path) => {
      count.total++;
      changed();
      const p = inner(path);
      const settle = () => {
        count.done++;
        changed();
      };
      p.then(settle, settle);
      return p;
    };
  }
  async function readBody(res, onBytes, expected = 0) {
    const enc = (res.headers.get("content-encoding") ?? "").trim().toLowerCase();
    const len = Number(res.headers.get("content-length") ?? "");
    const fallback = Number.isSafeInteger(expected) && expected > 0 ? expected : 0;
    let total = (enc === "" || enc === "identity") && Number.isSafeInteger(len) && len > 0 ? len : fallback;
    const body = res.body;
    if (!body) {
      const b = new Uint8Array(await res.arrayBuffer());
      onBytes(b.length, total);
      return b;
    }
    const reader = body.getReader();
    let buf = total > 0 ? new Uint8Array(total) : null;
    let chunks = [];
    let n = 0;
    onBytes(0, total);
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.length === 0) continue;
      if (buf && n + value.length > buf.length) {
        chunks = [buf.subarray(0, n)];
        buf = null;
        total = 0;
      }
      if (buf) buf.set(value, n);
      else chunks.push(value);
      n += value.length;
      onBytes(n, total);
    }
    if (buf) return n === buf.length ? buf : buf.subarray(0, n);
    if (chunks.length === 1) return chunks[0];
    const out = new Uint8Array(n);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }

  // src/map/path.ts
  var LOOK = 7;
  var MOVE_NONE = 8;
  var MOVE_UNKNOWN = DIR.UNKNOWN;
  function isAbbrev(word, command, min) {
    if (word.length < min || word.length > command.length) return false;
    for (let i = 0; i < word.length; i++) {
      let c = word.charCodeAt(i);
      if (c >= 65 && c <= 90) c += 32;
      if (c !== command.charCodeAt(i)) return false;
    }
    return true;
  }
  var DIR_WORDS = ["north", "south", "east", "west", "up", "down"];
  function parseMoveCommand(text) {
    let a = 0;
    let b = text.length;
    while (a < b && text.charCodeAt(a) <= 32) a++;
    while (b > a && text.charCodeAt(b - 1) <= 32) b--;
    if (a === b) return null;
    let e = a;
    while (e < b && text.charCodeAt(e) > 32) e++;
    const word = text.slice(a, e);
    for (let d = 0; d < DIR_WORDS.length; d++) {
      if (isAbbrev(word, DIR_WORDS[d], 1)) return d;
    }
    if (isAbbrev(word, "look", 1) || isAbbrev(word, "examine", 3)) return e === b ? LOOK : null;
    return null;
  }
  function parseMovedDir(data) {
    const dir = typeof data === "object" && data !== null ? data.dir : void 0;
    if (typeof dir !== "string") return MOVE_UNKNOWN;
    switch (dir) {
      case "north":
        return DIR.N;
      case "south":
        return DIR.S;
      case "east":
        return DIR.E;
      case "west":
        return DIR.W;
      case "up":
        return DIR.U;
      case "down":
        return DIR.D;
      case "none":
        return MOVE_NONE;
      default:
        return MOVE_UNKNOWN;
    }
  }
  var isDirection = (m) => m >= 0 && m < 6;
  var PrespamQueue = class {
    q = [];
    get items() {
      return this.q;
    }
    get length() {
      return this.q.length;
    }
    /** A move or look was sent. */
    push(c) {
      this.q.push(c);
      return true;
    }
    /** A room arrival by `actual`: dequeue one; a mismatch clears the queue. */
    arrive(actual) {
      if (this.q.length === 0) return false;
      const c = this.q.shift();
      if (c !== actual) this.q.length = 0;
      return true;
    }
    /** A move-failure line: pop the head. */
    fail() {
      if (this.q.length === 0) return false;
      this.q.shift();
      return true;
    }
    /** Death, disconnect, resync. */
    clear() {
      if (this.q.length === 0) return false;
      this.q.length = 0;
      return true;
    }
  };
  function walkPath(map, start, queue) {
    const out = [];
    if (start === null || start < 0 || start >= map.roomCount) return out;
    let room = start;
    for (const c of queue) {
      if (c === LOOK) continue;
      if (!isDirection(c)) break;
      if ((map.exitFlags[room * DIR_COUNT + c] & EXIT_FLAG.EXIT) === 0) continue;
      const t = exitTargets(map, room, c);
      if (t.length !== 1) break;
      room = t[0];
      out.push(room);
    }
    return out;
  }

  // src/map/locate.ts
  var EXIT_KEYS = ["n", "s", "e", "w", "u", "d"];
  var validId = (v) => typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : null;
  function parseRoomInfo(data) {
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    const o = data;
    const info = {
      id: validId(o.id),
      name: typeof o.name === "string" ? o.name : "",
      desc: typeof o.desc === "string" ? o.desc : "",
      exits: null,
      exitIds: [0, 0, 0, 0, 0, 0]
    };
    const ex = o.exits;
    if (typeof ex === "object" && ex !== null && !Array.isArray(ex)) {
      let bits = 0;
      for (let d = 0; d < 6; d++) {
        const e = ex[EXIT_KEYS[d]];
        if (typeof e !== "object" || e === null) continue;
        bits |= 1 << d;
        info.exitIds[d] = validId(e.id) ?? 0;
      }
      info.exits = bits;
    }
    return info;
  }
  function visibleExits(map, room) {
    let bits = 0;
    for (let d = 0; d < 6; d++) {
      const s = room * DIR_COUNT + d;
      if ((map.exitFlags[s] & EXIT_FLAG.EXIT) === 0) continue;
      if ((map.exitFlags[s] & EXIT_FLAG.DOOR) !== 0 && (map.doorFlags[s] & DOOR_FLAG.HIDDEN) !== 0) continue;
      bits |= 1 << d;
    }
    return bits;
  }
  var idCompatible = (map, room, id) => id === null || map.serverId[room] === 0 || map.serverId[room] === id;
  var exitsAgree = (map, room, info) => info.exits === null || visibleExits(map, room) === info.exits;
  var sameText = (a, b) => a === b || normalizeText(a) === normalizeText(b);
  function descAgree(map, room, info) {
    const m = map.descs[room];
    if (info.desc === m) return m.trim() === "" ? 0 : 1;
    const a = normalizeText(info.desc);
    if (a === "") return 0;
    const b = normalizeText(m);
    if (b === "") return 0;
    return a === b ? 1 : -1;
  }
  function locate(map, learned, info, last2, move, lastLocated = true) {
    if (info.id !== null) {
      const r = map.byServerId.get(info.id);
      if (r !== void 0) return { room: r, how: "id" };
      const l = learned.get(info.id);
      if (l !== void 0) {
        if (l < map.roomCount && exitsAgree(map, l, info) && sameText(map.names[l], info.name)) return { room: l, how: "learned" };
        learned.delete(info.id);
      }
    }
    const hasLast = last2 !== null && last2 >= 0 && last2 < map.roomCount;
    const dirTarget = hasLast && isDirection(move) ? singleTarget(map, last2, move) : null;
    if (dirTarget !== null && idCompatible(map, dirTarget, info.id) && sameText(map.names[dirTarget], info.name)) {
      const ex = exitsAgree(map, dirTarget, info);
      if (lastLocated ? ex || descAgree(map, dirTarget, info) === 1 : ex && descAgree(map, dirTarget, info) !== -1) {
        return { room: dirTarget, how: "dir" };
      }
    }
    let cands = roomsByNameDesc(map, info.name, info.desc);
    if (info.id !== null && cands.length > 1) cands = cands.filter((r) => idCompatible(map, r, info.id));
    else if (cands.length === 1 && !idCompatible(map, cands[0], info.id)) cands = [];
    if (cands.length === 1) return { room: cands[0], how: "text" };
    if (cands.length > 1) {
      if (hasLast && isDirection(move)) {
        const t = exitTargets(map, last2, move);
        const adj = cands.filter((r) => t.includes(r));
        if (adj.length === 1) return { room: adj[0], how: "text" };
      }
      if (info.exits !== null) {
        const ex = info.exits;
        const same = cands.filter((r) => visibleExits(map, r) === ex);
        if (same.length === 1) return { room: same[0], how: "text" };
      }
    }
    return { room: null, how: "none" };
  }
  function singleTarget(map, room, dir) {
    if ((map.exitFlags[room * DIR_COUNT + dir] & EXIT_FLAG.EXIT) === 0) return null;
    const t = exitTargets(map, room, dir);
    return t.length === 1 ? t[0] : null;
  }
  function learnIds(map, learned, info, room, how) {
    const out = [];
    const teach = (id, r) => {
      if (map.byServerId.has(id) || map.serverId[r] !== 0 || learned.get(id) === r) return;
      learned.set(id, r);
      out.push([id, r]);
    };
    if (info.id !== null && (how === "dir" || how === "text")) teach(info.id, room);
    if (how !== "none") {
      for (let d = 0; d < 6; d++) {
        const id = info.exitIds[d];
        if (id === 0) continue;
        const t = singleTarget(map, room, d);
        if (t !== null) teach(id, t);
      }
    }
    return out;
  }

  // src/map/query.ts
  var QUERY_MAX_DEFAULT = 20;
  var QUERY_MAX = 50;
  var MIN_LINE = 20;
  var INDEX2 = /* @__PURE__ */ new WeakMap();
  function nameIndex(map) {
    let ix = INDEX2.get(map);
    if (ix) return ix;
    ix = { exact: /* @__PURE__ */ new Map(), lower: /* @__PURE__ */ new Map() };
    for (let r = 0; r < map.roomCount; r++) {
      const n = normalizeText(map.names[r]);
      if (n === "") continue;
      const a = ix.exact.get(n);
      if (a) a.push(r);
      else ix.exact.set(n, [r]);
      const l = n.toLowerCase();
      const b = ix.lower.get(l);
      if (b) b.push(r);
      else ix.lower.set(l, [r]);
    }
    INDEX2.set(map, ix);
    return ix;
  }
  var EXIT_DIRS = ["north", "south", "east", "west", "up", "down"];
  function parseExits(line) {
    const m = /^\s*Exits:\s*(.*?)\.?\s*$/i.exec(line);
    if (!m) return null;
    let bits = 0;
    for (const part of m[1].split(",")) {
      const w = part.replace(/[[\]()=<>{}*#/\\|-]/g, "").trim().toLowerCase();
      const d = EXIT_DIRS.indexOf(w);
      if (d >= 0) bits |= 1 << d;
    }
    return bits;
  }
  function findRooms(map, q, from) {
    const name = normalizeText(q.name ?? "");
    if (name === "") return { rooms: [], total: 0 };
    const ix = nameIndex(map);
    let cands = ix.exact.get(name) ?? ix.lower.get(name.toLowerCase()) ?? [];
    if (cands.length === 0) return { rooms: [], total: 0 };
    const lines = (q.lines ?? []).map(normalizeText).filter((l) => l.length >= MIN_LINE);
    if (cands.length > 1 && lines.length > 0) {
      let best = 0;
      const scored = cands.map((r) => {
        const desc = normalizeText(map.descs[r]);
        let s = 0;
        for (const l of lines) if (desc.includes(l)) s++;
        if (s > best) best = s;
        return [r, s];
      });
      if (best > 0) cands = scored.filter(([, s]) => s === best).map(([r]) => r);
    }
    const ex = q.exits ? parseExits(q.exits) : null;
    if (cands.length > 1 && ex !== null) {
      const same = cands.filter((r) => visibleExits(map, r) === ex);
      if (same.length > 0) cands = same;
    }
    const sorted = [...cands];
    if (from !== null && from >= 0 && from < map.roomCount) {
      const fx = map.x[from];
      const fy = map.y[from];
      const fz = map.z[from];
      const d = (r) => {
        const dx = map.x[r] - fx;
        const dy = map.y[r] - fy;
        const dz = (map.z[r] - fz) * 8;
        return dx * dx + dy * dy + dz * dz;
      };
      sorted.sort((a, b) => d(a) - d(b) || a - b);
    }
    const max = Math.max(1, Math.min(QUERY_MAX, Math.floor(q.max ?? QUERY_MAX_DEFAULT)));
    return { rooms: sorted.slice(0, max), total: sorted.length };
  }

  // src/map/search.ts
  var SEARCH_MAX_DEFAULT = 200;
  var SEARCH_MAX = 500;
  function searchPattern(q) {
    const text = foldAscii(q.text ?? "");
    const flags = q.case ? "" : "i";
    if (q.regex) return new RegExp(text, flags);
    const src = text.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    return new RegExp(src, flags);
  }
  var MOB_NAMES = [
    "rent",
    "shop",
    "weaponshop",
    "armourshop",
    "foodshop",
    "petshop",
    "guild",
    "scoutguild",
    "mageguild",
    "clericguild",
    "warriorguild",
    "rangerguild",
    "aggmob",
    "questmob",
    "passivemob",
    "elitemob",
    "smob",
    "milkable",
    "rattlesnake"
  ];
  var LOAD_NAMES = [
    "treasure",
    "armour",
    "weapon",
    "water",
    "food",
    "herb",
    "key",
    "mule",
    "horse",
    "pack",
    "trained",
    "rohirrim",
    "warg",
    "boat",
    "attention",
    "watch",
    "clock",
    "mail",
    "stable",
    "whiteword",
    "darkword",
    "equipment",
    "coach",
    "ferry",
    "deathtrap"
  ];
  var EXIT_NAMES = [
    "exit",
    "door",
    "road",
    "climb",
    "random",
    "special",
    "nomatch",
    "flow",
    "noflee",
    "damage",
    "fall",
    "guarded",
    "unmapped"
  ];
  var DOOR_NAMES = [
    "hidden",
    "needkey",
    "noblock",
    "nobreak",
    "nopick",
    "delayed",
    "callable",
    "knockable",
    "magic",
    "action",
    "nobash"
  ];
  var LIGHT_NAMES = ["", "dark", "lit"];
  var SUNDEATH_NAMES = ["", "sundeath", "nosundeath"];
  var PORTABLE_NAMES = ["", "port", "noport"];
  var RIDABLE_NAMES = ["", "ride", "noride"];
  var ALIGN_NAMES = ["", "good", "neutral", "evil"];
  var words = (names) => names.map((n) => n.replace(/_/g, " "));
  var MOB_WORDS = words(MOB_FLAGS);
  var LOAD_WORDS = words(LOAD_FLAGS);
  function maskOf(re, names, alt) {
    let m = 0;
    for (let i = 0; i < names.length; i++) {
      const n = names[i];
      if (n !== "" && re.test(n) || alt && re.test(alt[i])) m |= 1 << i;
    }
    return m;
  }
  function flagMasks(re) {
    return {
      mob: maskOf(re, MOB_NAMES, MOB_WORDS),
      load: maskOf(re, LOAD_NAMES, LOAD_WORDS),
      exit: maskOf(re, EXIT_NAMES) & ~EXIT_FLAG.EXIT,
      door: maskOf(re, DOOR_NAMES),
      light: maskOf(re, LIGHT_NAMES),
      sundeath: maskOf(re, SUNDEATH_NAMES),
      portable: maskOf(re, PORTABLE_NAMES),
      ridable: maskOf(re, RIDABLE_NAMES),
      align: maskOf(re, ALIGN_NAMES)
    };
  }
  function flagsMatch(map, r, m) {
    if (map.mobFlags[r] & m.mob || map.loadFlags[r] & m.load) return true;
    if (1 << map.light[r] & m.light || 1 << map.sundeath[r] & m.sundeath) return true;
    if (1 << map.portable[r] & m.portable || 1 << map.ridable[r] & m.ridable || 1 << map.align[r] & m.align) return true;
    if (m.exit === 0 && m.door === 0) return false;
    const s0 = r * DIR_COUNT;
    for (let s = s0; s < s0 + DIR_COUNT; s++) {
      if (map.exitFlags[s] & m.exit || map.doorFlags[s] & m.door) return true;
    }
    return false;
  }
  function doorRooms(map, re) {
    const out = /* @__PURE__ */ new Set();
    for (const [slot, name] of map.doorNames) if (re.test(foldAscii(name))) out.add(Math.floor(slot / DIR_COUNT));
    return out;
  }
  function matchRooms(map, re, field) {
    const out = [];
    const text = (list) => {
      for (let r = 0; r < map.roomCount; r++) if (re.test(foldAscii(list[r]))) out.push(r);
    };
    switch (field) {
      case "name":
        text(map.names);
        return out;
      case "desc":
        text(map.descs);
        return out;
      case "contents":
        text(map.contents);
        return out;
      case "note":
        text(map.notes);
        return out;
      case "area":
        text(map.areas);
        return out;
      case "exits":
        return [...doorRooms(map, re)].sort((a, b) => a - b);
      case "flags": {
        const m = flagMasks(re);
        for (let r = 0; r < map.roomCount; r++) if (flagsMatch(map, r, m)) out.push(r);
        return out;
      }
      case "all": {
        const m = flagMasks(re);
        const doors = doorRooms(map, re);
        const t = (s) => re.test(foldAscii(s));
        for (let r = 0; r < map.roomCount; r++) {
          if (t(map.descs[r]) || t(map.contents[r]) || t(map.names[r]) || t(map.notes[r]) || doors.has(r) || flagsMatch(map, r, m) || t(map.areas[r])) out.push(r);
        }
        return out;
      }
    }
  }
  var TERRAIN_COST = [1, 0.75, 0.75, 1.5, 2.15, 2.45, 2.8, 2.45, 50, 60, 100, 0.85, 1.5, 0.75, 0.75];
  var DEATHTRAP = 1 << LOAD_FLAGS.indexOf("deathtrap");
  function exitCost(map, slot, cur, next) {
    let cost = TERRAIN_COST[map.terrain[next]] ?? 1;
    const f = map.exitFlags[slot];
    if (f & (EXIT_FLAG.RANDOM | EXIT_FLAG.DAMAGE | EXIT_FLAG.FALL)) cost += 30;
    if (f & EXIT_FLAG.DOOR) cost += 1;
    if (f & EXIT_FLAG.CLIMB) cost += 2;
    if (map.ridable[next] === RIDABLE.NOT_RIDABLE) {
      cost += 3;
      if (map.ridable[cur] !== RIDABLE.NOT_RIDABLE) cost += 4;
    }
    if (f & EXIT_FLAG.ROAD) cost -= 0.1;
    if (map.loadFlags[next] & DEATHTRAP) cost += 1e3;
    return cost;
  }
  function shortestPaths(map, from) {
    const n = map.roomCount;
    const cost = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const dir = new Int8Array(n).fill(-1);
    const steps = new Int32Array(n);
    const done = new Uint8Array(n);
    const tree = { from, cost, prev, dir, steps };
    if (from < 0 || from >= n) return tree;
    let keys = new Float64Array(1024);
    let vals = new Int32Array(1024);
    let size = 0;
    const push = (k, v) => {
      if (size === keys.length) {
        const k2 = new Float64Array(size * 2);
        k2.set(keys);
        keys = k2;
        const v2 = new Int32Array(size * 2);
        v2.set(vals);
        vals = v2;
      }
      let i = size++;
      while (i > 0) {
        const p = i - 1 >> 1;
        if (keys[p] <= k) break;
        keys[i] = keys[p];
        vals[i] = vals[p];
        i = p;
      }
      keys[i] = k;
      vals[i] = v;
    };
    const pop = () => {
      const top = vals[0];
      const k = keys[--size];
      const v = vals[size];
      let i = 0;
      for (; ; ) {
        let c = 2 * i + 1;
        if (c >= size) break;
        if (c + 1 < size && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= k) break;
        keys[i] = keys[c];
        vals[i] = vals[c];
        i = c;
      }
      keys[i] = k;
      vals[i] = v;
      return top;
    };
    cost[from] = 0;
    push(0, from);
    while (size > 0) {
      const r = pop();
      if (done[r]) continue;
      done[r] = 1;
      const base = cost[r];
      for (let d = 0; d < DIR_COUNT; d++) {
        const slot = r * DIR_COUNT + d;
        if ((map.exitFlags[slot] & EXIT_FLAG.EXIT) === 0) continue;
        const a = map.outStart[slot];
        if (map.outStart[slot + 1] - a !== 1) continue;
        const t = map.outTo[a];
        if (done[t]) continue;
        const c = base + exitCost(map, slot, r, t);
        if (c < cost[t]) {
          cost[t] = c;
          prev[t] = r;
          dir[t] = d;
          steps[t] = steps[r] + 1;
          push(c, t);
        }
      }
    }
    return tree;
  }
  var TREES = /* @__PURE__ */ new WeakMap();
  function pathTree(map, from) {
    const t = TREES.get(map);
    if (t && t.from === from) return t;
    const n = shortestPaths(map, from);
    TREES.set(map, n);
    return n;
  }
  var DIR_CHARS = "nsewud?";
  function compressDirs(letters) {
    const out = [];
    let i = 0;
    while (i < letters.length) {
      const c = letters[i];
      let j = i + 1;
      while (j < letters.length && letters[j] === c) j++;
      out.push(j - i > 1 ? `${j - i}${c}` : c);
      i = j;
    }
    return out.join(" ");
  }
  function pathTo(tree, room) {
    if (room < 0 || room >= tree.cost.length || tree.cost[room] === Infinity) return null;
    const letters = [];
    let r = room;
    while (r !== tree.from && r >= 0) {
      letters.push(DIR_CHARS[tree.dir[r]] ?? "?");
      r = tree.prev[r];
    }
    return { dirs: compressDirs(letters.reverse().join("")), steps: tree.steps[room] };
  }
  var validRoom = (map, r) => r !== null && Number.isInteger(r) && r >= 0 && r < map.roomCount ? r : null;
  function searchRooms(map, q, from) {
    const re = searchPattern(q);
    const rooms = matchRooms(map, re, q.field ?? "name");
    const here = validRoom(map, from);
    const tree = here === null ? null : pathTree(map, here);
    if (tree && here !== null) {
      const fx = map.x[here];
      const fy = map.y[here];
      const fz = map.z[here];
      const d2 = (r) => {
        const dx = map.x[r] - fx;
        const dy = map.y[r] - fy;
        const dz = (map.z[r] - fz) * 8;
        return dx * dx + dy * dy + dz * dz;
      };
      const c = tree.cost;
      rooms.sort((a, b) => {
        const ca = c[a];
        const cb = c[b];
        if (ca !== Infinity || cb !== Infinity) return ca === cb ? a - b : ca - cb;
        return d2(a) - d2(b) || a - b;
      });
    }
    const max = Math.max(1, Math.min(SEARCH_MAX, Math.floor(q.max ?? SEARCH_MAX_DEFAULT)));
    const results = rooms.slice(0, max).map((r) => {
      const p = tree ? pathTo(tree, r) : null;
      return { id: r, name: map.names[r], area: map.areas[r], note: map.notes[r], steps: p ? p.steps : null, dirs: p ? p.dirs : null };
    });
    return { results, total: rooms.length, here };
  }
  function roomPath(map, from, room) {
    const here = validRoom(map, from);
    if (here === null || validRoom(map, room) === null) return null;
    return pathTo(pathTree(map, here), room);
  }
  var bitsOf = (bits, names, skip = 0) => names.filter((_, i) => (bits & ~skip & 1 << i) !== 0);
  function roomDetails(map, room) {
    if (validRoom(map, room) === null) return null;
    const exits = [];
    for (let d = 0; d < DIR_COUNT; d++) {
      const slot = room * DIR_COUNT + d;
      const f = map.exitFlags[slot];
      if ((f & EXIT_FLAG.EXIT) === 0) continue;
      const e = { dir: DIR_NAMES[d], flags: bitsOf(f, EXIT_NAMES, EXIT_FLAG.EXIT | EXIT_FLAG.DOOR) };
      const t = exitTargets(map, room, d);
      if (t.length === 1) e.to = t[0];
      if (f & EXIT_FLAG.DOOR) {
        e.door = map.doorNames.get(slot) ?? "";
        e.flags.push(...bitsOf(map.doorFlags[slot], DOOR_NAMES));
      }
      exits.push(e);
    }
    return {
      id: room,
      name: map.names[room],
      area: map.areas[room],
      desc: map.descs[room],
      contents: map.contents[room],
      note: map.notes[room],
      terrain: TERRAIN[map.terrain[room]] ?? "undefined",
      x: map.x[room],
      y: map.y[room],
      z: map.z[room],
      exits,
      flags: [...bitsOf(map.mobFlags[room], MOB_WORDS), ...bitsOf(map.loadFlags[room], LOAD_WORDS)]
    };
  }

  // src/map/render/upload.ts
  function uploadLayer(gl, array, size, layer, img) {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
    if (img.width === size && img.height === size) {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return;
    }
    const src = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, src);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const read = gl.createFramebuffer();
    const draw = gl.createFramebuffer();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, 0);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
    gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, array, 0, layer);
    gl.blitFramebuffer(0, 0, img.width, img.height, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.deleteFramebuffer(read);
    gl.deleteFramebuffer(draw);
    gl.deleteTexture(src);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
  }

  // src/map/render/tokens.ts
  var TOKEN_LAYERS = 64;
  var TOKEN_PX = 128;
  var TOKEN_STRIDE = 16;
  var MIPS = 8;
  function crop(l) {
    if (!l) return [0, 1, 0.5];
    switch (l.k) {
      case "drawn":
        return [0, 1.2, 0.12];
      case "lib":
        return [1, 1.12, 0.08];
      case "own":
      case "pub":
        return [1, 1, 0.5];
      default:
        return [1, 1, 0.5];
    }
  }
  var TokenTextures = class {
    constructor(gl) {
      this.gl = gl;
    }
    gl;
    /** The texture array (null until the first token). */
    tex = null;
    keys = new Array(TOKEN_LAYERS).fill(null);
    byKey = /* @__PURE__ */ new Map();
    used = new Uint32Array(TOKEN_LAYERS);
    frame = 0;
    dirty = false;
    /** Pictures uploaded (tests, the bench). */
    uploads = 0;
    data = new Float32Array(TOKEN_STRIDE * 16);
    ensure() {
      if (this.tex) return this.tex;
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, MIPS, gl.RGBA8, TOKEN_PX, TOKEN_PX, TOKEN_LAYERS);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex = t;
      return t;
    }
    /** The layer holding `key`, uploading `get()` into a free (or the least recently used) layer; -1 when there is no picture yet. */
    layer(key, get) {
      const have = this.byKey.get(key);
      if (have !== void 0) {
        this.used[have] = this.frame;
        return have;
      }
      const img = get();
      if (!img) return -1;
      let pick = -1;
      for (let i = 0; i < TOKEN_LAYERS; i++) {
        if (this.keys[i] === null) {
          pick = i;
          break;
        }
        if (this.used[i] !== this.frame && (pick < 0 || this.used[i] < this.used[pick])) pick = i;
      }
      if (pick < 0) return -1;
      const old = this.keys[pick];
      if (old !== null && old !== void 0) this.byKey.delete(old);
      const gl = this.gl;
      const tex = this.ensure();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      uploadLayer(gl, tex, TOKEN_PX, pick, img);
      this.keys[pick] = key;
      this.byKey.set(key, pick);
      this.used[pick] = this.frame;
      this.dirty = true;
      this.uploads++;
      return pick;
    }
    /** A face's layer and its look (the fallback when the picture cannot load), or -1 and the look. */
    faceLayer(face, src) {
      if (!face || !src) return [-1, face?.look ?? null];
      for (const look2 of face.alt ? [face.look, face.alt] : [face.look]) {
        if (look2.k === "none") return [-1, look2];
        const key = tokenKey(look2);
        let failed = false;
        const l = this.layer(key, () => {
          const img = src.image(look2);
          failed = img === false;
          return img;
        });
        if (l >= 0 || !failed) return [l, look2];
      }
      return [-1, face.look];
    }
    /**
     * The instance data of `quads` (TOKEN_STRIDE floats each, in order), in a
     * kept buffer: valid until the next call. Uploads the pictures it needs
     * and the mipmaps once.
     */
    pack(quads, src) {
      this.frame++;
      const need = quads.length * TOKEN_STRIDE;
      if (this.data.length < need) this.data = new Float32Array(Math.max(need, this.data.length * 2));
      const out = this.data;
      let o = 0;
      for (const t of quads) {
        let layer = -1;
        let look2 = null;
        if (t.plus > 0) {
          const n = t.plus;
          if (src && t.r * 2 >= 9) layer = this.layer(`plus:${n}`, () => src.plus(n));
        } else [layer, look2] = this.faceLayer(t.face, src);
        const [kind, zoom, oy] = t.plus > 0 ? [2, 1, 0.5] : crop(look2);
        out[o++] = t.x;
        out[o++] = t.y;
        out[o++] = t.z;
        out[o++] = t.r;
        out[o++] = layer;
        out[o++] = kind;
        out[o++] = t.hp;
        out[o++] = t.aw;
        out[o++] = (t.ring >> 16 & 255) / 255;
        out[o++] = (t.ring >> 8 & 255) / 255;
        out[o++] = (t.ring & 255) / 255;
        out[o++] = (t.arc >> 16 & 255) / 255;
        out[o++] = (t.arc >> 8 & 255) / 255;
        out[o++] = (t.arc & 255) / 255;
        out[o++] = zoom;
        out[o++] = oy;
      }
      if (this.dirty && this.tex) {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        this.dirty = false;
      }
      return out.subarray(0, need);
    }
    /** The layer of `key`, or undefined (tests). */
    layerOf(key) {
      return this.byKey.get(key);
    }
    dispose() {
      if (this.tex) this.gl.deleteTexture(this.tex);
      this.tex = null;
    }
  };

  // src/map/worker/token-images.ts
  var KEEP = 96;
  var DECODE = { premultiplyAlpha: "premultiply", colorSpaceConversion: "none" };
  var TokenImages = class {
    constructor(host2) {
      this.host = host2;
    }
    host;
    map = /* @__PURE__ */ new Map();
    glyphs = /* @__PURE__ */ new Map();
    /** The URL prefix of the library's 128 px pictures. */
    lib = "/tokens/t/";
    decode(b) {
      if (this.host.decode) return this.host.decode(b);
      if (typeof createImageBitmap !== "function") return Promise.reject(new Error("no createImageBitmap"));
      return createImageBitmap(b, DECODE);
    }
    image(look2) {
      const key = tokenKey(look2);
      if (key === "") return false;
      const e = this.map.get(key);
      if (e) {
        this.map.delete(key);
        this.map.set(key, e);
        return "img" in e ? e.img : "failed" in e ? false : null;
      }
      this.map.set(key, { pending: true });
      this.trim();
      if (look2.k === "lib") void this.fetchUrl(key, `${this.lib}${encodeURIComponent(look2.id)}.webp`);
      else if (look2.k === "pub") void this.fetchUrl(key, lookImageUrl(encodeURIComponent(look2.id)));
      else this.host.ask(key, look2);
      return null;
    }
    async fetchUrl(key, url) {
      try {
        const r = await this.host.fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        this.settle(key, await this.decode(await r.blob()));
      } catch {
        this.settle(key, null);
      }
    }
    /** The main thread's answer to `tokenArt`. */
    receive(key, a) {
      if (a.bitmap) {
        this.settle(key, a.bitmap);
        return;
      }
      if (a.bytes && !a.failed) {
        this.decode(new Blob([a.bytes])).then(
          (b) => this.settle(key, b),
          () => this.settle(key, null)
        );
        return;
      }
      this.settle(key, null);
    }
    settle(key, img) {
      const e = this.map.get(key);
      if (!e || !("pending" in e)) {
        if (img && "close" in img) img.close();
        return;
      }
      this.map.set(key, img ? { img } : { failed: true });
      this.host.onChange();
    }
    trim() {
      while (this.map.size > KEEP) {
        const [k, e] = this.map.entries().next().value;
        this.map.delete(k);
        if ("img" in e && "close" in e.img) e.img.close();
      }
    }
    plus(n) {
      if (this.glyphs.has(n)) return this.glyphs.get(n);
      const img = drawPlus(n);
      this.glyphs.set(n, img);
      return img;
    }
    /** Keys held (tests). */
    keys() {
      return [...this.map.keys()];
    }
  };
  function drawPlus(n) {
    if (typeof OffscreenCanvas !== "function") return null;
    try {
      const c = new OffscreenCanvas(TOKEN_PX, TOKEN_PX);
      const g = c.getContext("2d");
      if (!g) return null;
      const text = `+${n}`;
      let size = TOKEN_PX * 0.58;
      g.font = `700 ${size}px ui-monospace, "DejaVu Sans Mono", monospace`;
      const w = g.measureText(text).width;
      if (w > TOKEN_PX * 0.9) {
        size *= TOKEN_PX * 0.9 / w;
        g.font = `700 ${size}px ui-monospace, "DejaVu Sans Mono", monospace`;
      }
      g.fillStyle = "#fbe7c2";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, TOKEN_PX / 2, TOKEN_PX / 2 + TOKEN_PX * 0.04);
      const d = g.getImageData(0, 0, TOKEN_PX, TOKEN_PX);
      const p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const a = p[i + 3] / 255;
        p[i] = Math.round(p[i] * a);
        p[i + 1] = Math.round(p[i + 1] * a);
        p[i + 2] = Math.round(p[i + 2] * a);
      }
      return d;
    } catch {
      return null;
    }
  }

  // src/map/scene.ts
  var EMPTY_SCENE = { room: null, located: false, color: 16776960, path: [], members: [] };

  // src/map/render/geometry.ts
  var COLOR_STRIDE = 7;
  var ColorTris = class {
    data = [];
    vert(p, c) {
      this.data.push(p[0], p[1], p[2], c[0], c[1], c[2], c[3]);
    }
    tri(a, b, c, col) {
      this.vert(a, col);
      this.vert(b, col);
      this.vert(c, col);
    }
    /** Quad v1 v2 v3 v4 (in order around) as two triangles. */
    quad(v1, v2, v3, v4, col) {
      this.tri(v1, v2, v3, col);
      this.tri(v1, v3, v4, col);
    }
    get count() {
      return this.data.length / COLOR_STRIDE;
    }
  };
  var EPS = 1e-5;
  var len2 = (v) => v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  var add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  var scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  var normalize = (a) => scale(a, 1 / Math.sqrt(len2(a)));
  var vec = { sub, add, scale, normalize, len: (v) => Math.sqrt(len2(v)) };
  function isNearZero(v) {
    return len2(v) < EPS * EPS;
  }
  function isDegenerate(v) {
    return len2(v) < EPS * 10;
  }
  function perpendicularNormal(dir) {
    const c = [-dir[1], dir[0], 0];
    return isDegenerate(c) ? [1, 0, 0] : normalize(c);
  }
  function orthogonalNormal(dir, n1) {
    const c = [dir[1] * n1[2] - dir[2] * n1[1], dir[2] * n1[0] - dir[0] * n1[2], dir[0] * n1[1] - dir[1] * n1[0]];
    return isDegenerate(c) ? [0, 1, 0] : normalize(c);
  }
  function lineQuad(out, p1, p2, width, col, n) {
    const o = scale(n, width / 2);
    out.quad(add(p1, o), sub(p1, o), sub(p2, o), add(p2, o), col);
  }
  function zeroLengthSquare(out, c, width, col) {
    const h = width / 2;
    out.quad([c[0] - h, c[1] - h, c[2]], [c[0] + h, c[1] - h, c[2]], [c[0] + h, c[1] + h, c[2]], [c[0] - h, c[1] + h, c[2]], col);
  }
  function isCrossingZ(a, b) {
    return Math.abs(a[2] - b[2]) > EPS;
  }
  function lineQuadSafe(out, p1, p2, width, col) {
    const seg = sub(p2, p1);
    if (isNearZero(seg)) {
      zeroLengthSquare(out, p1, width, col);
      return;
    }
    lineQuad(out, p1, p2, width, col, perpendicularNormal(normalize(seg)));
  }

  // src/looks/ring.ts
  var RING_MUTE = 0.25;
  var GREY = 140;
  function ringRgb(rgb3, mute = RING_MUTE) {
    const c = [rgb3 >> 16 & 255, rgb3 >> 8 & 255, rgb3 & 255];
    return c.map((v) => Math.round(v * (1 - mute) + GREY * mute));
  }

  // src/gmcp/vital-tone.ts
  var VITAL_LOW = 0.45;
  var VITAL_CRITICAL = 0.25;
  function vitalTone(pct) {
    if (pct !== null && pct <= VITAL_CRITICAL) return "critical";
    if (pct !== null && pct <= VITAL_LOW) return "low";
    return "ok";
  }

  // src/map/render/token-layout.ts
  var TOKEN_MIN_PX = 20;
  var TOKEN_ROOM = 0.8;
  var RING_PX = 1;
  var FAN_BIG = 0.7;
  var FAN_BIG_Y = 0.37;
  var FAN_SMALL = 0.38;
  var FAN_SMALL_Y = 0.78;
  var FAN_SHOWN = 3;
  var arcWidth = (d) => Math.max(1, d * 0.035);
  function tokenReach(d, arc) {
    return d / 2 + RING_PX + 0.5 + (arc ? 0.5 + arcWidth(d) + 0.5 : 0);
  }
  function fitD(box, arc) {
    let d = box;
    for (let i = 0; i < 6; i++) d *= box / (2 * tokenReach(d, arc));
    return Math.max(1, d);
  }
  function layoutRoom(out, list, x, y, z, s, arc) {
    const n = list.length;
    if (n === 0) return;
    const quad = (t, cx, cy, d) => ({
      x: cx,
      y: cy,
      z,
      r: d / 2,
      face: t.face,
      ring: t.ring,
      hp: arc ? t.hp : -1,
      arc: t.arc,
      aw: arcWidth(d),
      plus: 0
    });
    if (n === 1) {
      out.push(quad(list[0], x + 0.5, y + 0.5, fitD(s * TOKEN_ROOM, arc)));
      return;
    }
    const rest = n - 1;
    const shown = Math.min(FAN_SHOWN, rest);
    const more2 = rest - shown;
    const slots = shown + (more2 > 0 ? 1 : 0);
    const d1 = fitD(s * FAN_SMALL, arc);
    const step = Math.min(d1 * 1.05, (s * 0.98 - s * FAN_SMALL) / Math.max(1, slots - 1)) / s;
    const x0 = x + 0.5 - step * (slots - 1) / 2;
    const yy = y + 1 - FAN_SMALL_Y;
    if (more2 > 0) {
      out.push({ x: x0 + shown * step, y: yy, z, r: d1 / 2, face: null, ring: 0, hp: -1, arc: 0, aw: 0, plus: more2 });
    }
    for (let i = shown - 1; i >= 0; i--) out.push(quad(list[1 + i], x0 + i * step, yy, d1));
    out.push(quad(list[0], x + 0.5, y + 1 - FAN_BIG_Y, fitD(s * FAN_BIG, arc)));
  }

  // src/map/render/characters.ts
  var PATH_LINE_WIDTH = 0.1;
  var PATH_POINT_SIZE = 8;
  var CHAR_LINE_WIDTH = 2;
  var FILL_ALPHA = 0.1;
  var LINE_ALPHA = 0.9;
  var MARGIN = 24;
  var CHAR_FAR_ZOOM = 0.4;
  var MARK_ARROWS = 8;
  var MARK_DOT_BELOW = 12;
  var MARK_DOT = 16;
  var MARK_PAD = 0.12;
  var MAGIC_ANGLE = 45 / Math.PI;
  var Screen = class {
    constructor(view, w, h) {
      this.view = view;
      this.w = w;
      this.h = h;
    }
    view;
    w;
    h;
    project(p) {
      if (60 - 7 * p[2] <= 5) return null;
      const s = pxPerRoom(this.view.zoom, p[2]);
      return [this.w / 2 + (p[0] - this.view.x) * s, this.h / 2 - (p[1] - this.view.y) * s];
    }
    /** 0 inside the margin, 1 on it, 2 outside, 3 off screen (MapScreen::testVisibility). */
    visibility(p, margin) {
      const q = this.project(p);
      if (!q) return 3;
      const d = Math.min(this.w / 2 - Math.abs(q[0] - this.w / 2), this.h / 2 - Math.abs(q[1] - this.h / 2));
      const lo = Math.floor(margin);
      if (d < lo) return 2;
      if (d > lo + 1) return 0;
      return 1;
    }
    roomVisible(x, y, z, margin) {
      for (let i = 0; i < 4; i++) {
        if (this.visibility([x + (i & 1), y + (i >> 1 & 1), z], margin) >= 2) return false;
      }
      return true;
    }
    centre() {
      return [this.view.x, this.view.y, this.view.layer];
    }
    /** The point on the line centre → p that sits on the margin (MapScreen::getProxyLocation). */
    proxy(p, margin) {
      const c = this.centre();
      const v = this.visibility(p, margin);
      if (v <= 1) return p;
      let f = 0.5;
      let step = 0.25;
      let best = c;
      let bestF = 0;
      for (let i = 0; i < 23; i++, step *= 0.5) {
        const t = [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f, c[2] + (p[2] - c[2]) * f];
        const r = this.visibility(t, margin);
        if (r === 1) return t;
        if (r === 0) {
          if (f > bestF) {
            best = t;
            bestF = f;
          }
          f += step;
        } else f -= step;
      }
      return best;
    }
  };
  var CharBatch = class {
    constructor(ctx) {
      this.ctx = ctx;
      this.screen = new Screen(ctx.view, ctx.w, ctx.h);
    }
    ctx;
    g = {
      roomSel: [],
      tris: new ColorTris(),
      arrows: new FontVerts(),
      points: new FontVerts(),
      pathQuads: new ColorTris(),
      names: new FontVerts(),
      tokens: []
    };
    lines = new ColorTris();
    counts = /* @__PURE__ */ new Map();
    screen;
    key(x, y, z) {
      return `${x},${y},${z}`;
    }
    reserve(x, y, z) {
      const k = this.key(x, y, z);
      this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
    }
    clear(x, y, z) {
      this.counts.set(this.key(x, y, z), 0);
    }
    /** World units per physical pixel on layer z. */
    unitsPerPx(z) {
      return 1 / (pxPerRoom(this.ctx.view.zoom, z) * this.ctx.dpr);
    }
    /** drawQuadCommon: FILL (α 0.1 triangles) and/or OUTLINE (α 0.9 2-px lines). */
    quadCommon(pts, color, fill) {
      const [a, b, c, d] = pts;
      if (fill) {
        const fc = withAlpha(color, FILL_ALPHA);
        this.g.tris.tri(a, b, c, fc);
        this.g.tris.tri(a, c, d, fc);
      }
      const lc = withAlpha(color, LINE_ALPHA);
      for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) {
        const seg = vec.sub(q, p);
        if (vec.len(seg) < 1e-6) continue;
        const n = perpendicularNormal(vec.normalize(seg));
        lineQuad(this.lines, p, q, CHAR_LINE_WIDTH * this.unitsPerPx(p[2]), lc, n);
      }
    }
    arrow(centre, degrees, color, fill) {
      const r = degrees * Math.PI / 180;
      const cs = Math.cos(r);
      const sn = Math.sin(r);
      const t = (p) => [centre[0] + p[0] * cs - p[1] * sn, centre[1] + p[0] * sn + p[1] * cs, centre[2]];
      this.quadCommon([t([-0.5, 0]), t([0.75, -0.5]), t([0.25, 0]), t([0.75, 0.5])], color, fill);
    }
    screenArrow(pos, degrees, color, fill) {
      const r = degrees * Math.PI / 180;
      const cs = Math.cos(r);
      const sn = Math.sin(r);
      const s = MARGIN * this.ctx.dpr;
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
        const x = u * 2 - 1;
        const y = v * 2 - 1;
        const f = fill ? 0.5 : 0;
        return [u * 0.5 + f, v * 0.5 + f, s * (x * cs - y * sn), s * (x * sn + y * cs)];
      });
      this.g.arrows.quad(pos[0], pos[1], pos[2], color, corners);
    }
    /** A script mark on one room (ADR 0057); `arrow`: point to it when off view. */
    drawMark(x, y, z, color, alpha, arrow) {
      if (alpha <= 0.01) return;
      const centre = [x + 0.5, y + 0.5, z];
      const p = MARK_PAD;
      const pts = [
        [x - p, y - p, z],
        [x + 1 + p, y - p, z],
        [x + 1 + p, y + 1 + p, z],
        [x - p, y + 1 + p, z]
      ];
      const [a, b, c, d] = pts;
      const fc = withAlpha(color, 0.35 * alpha);
      this.g.tris.tri(a, b, c, fc);
      this.g.tris.tri(a, c, d, fc);
      const lc = withAlpha(color, alpha);
      for (const [u, v] of [[a, b], [b, c], [c, d], [d, a]]) {
        const n = perpendicularNormal(vec.normalize(vec.sub(v, u)));
        lineQuad(this.lines, u, v, CHAR_LINE_WIDTH * this.unitsPerPx(z), lc, n);
      }
      if (pxPerRoom(this.ctx.view.zoom, z) < MARK_DOT_BELOW) {
        const h = MARK_DOT / 2;
        this.g.points.quad(centre[0], centre[1], centre[2], lc, [
          [-4, 0, -h, -h],
          [-3, 0, h, -h],
          [-3, 1, h, h],
          [-4, 1, -h, h]
        ]);
      }
      if (!arrow) return;
      if (!this.screen.roomVisible(x, y, z, MARGIN / 2)) {
        const cc = this.screen.centre();
        const deg = Math.atan2(centre[1] - cc[1], centre[0] - cc[0]) * 180 / Math.PI;
        this.screenArrow(this.screen.proxy(centre, MARGIN), deg, lc, true);
      }
      const layerDiff = z - this.ctx.view.layer;
      if (layerDiff !== 0) this.arrow([centre[0], centre[1], this.ctx.view.layer], layerDiff > 0 ? 90 : 270, lc, true);
    }
    /** A mark's label above its first room. */
    drawMarkLabel(x, y, z, text, color) {
      this.drawName(x, y, z, text, color);
    }
    drawCharacter(x, y, z, color, fill, far) {
      this.drawPointers(x, y, z, color, fill);
      this.drawBox(x, y, z, color, fill, far);
    }
    /** The off-screen arrow and the other-layer arrow of a character. */
    drawPointers(x, y, z, color, fill) {
      const centre = [x + 0.5, y + 0.5, z];
      const layerDiff = z - this.ctx.view.layer;
      if (!this.screen.roomVisible(x, y, z, MARGIN / 2)) {
        const c = this.screen.centre();
        const deg = Math.atan2(centre[1] - c[1], centre[0] - c[0]) * 180 / Math.PI;
        this.screenArrow(this.screen.proxy(centre, MARGIN), deg, color, fill);
      }
      if (layerDiff !== 0) this.arrow([centre[0], centre[1], this.ctx.view.layer], layerDiff > 0 ? 90 : 270, color, fill);
    }
    /** A token's character: its pointers, and a count in the room as a box would (the labels stack the same). */
    drawTokenCharacter(x, y, z, color, fill) {
      this.drawPointers(x, y, z, color, fill);
      const k = this.key(x, y, z);
      this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
    }
    /** The tokens of a room, back to front (token-layout.ts). */
    drawTokens(x, y, z, list, arc) {
      layoutRoom(this.g.tokens, list, x, y, z, pxPerRoom(this.ctx.view.zoom, z), arc);
    }
    drawBox(x, y, z, color, fill, far) {
      const k = this.key(x, y, z);
      const already = this.counts.get(k) ?? 0;
      this.counts.set(k, already + 1);
      let deg = 0;
      if (already !== 0) {
        deg = already * MAGIC_ANGLE;
        fill = false;
      }
      const r = deg * Math.PI / 180;
      const cs = Math.cos(r);
      const sn = Math.sin(r);
      const t = (px, py) => {
        const dx = px - 0.5;
        const dy = py - 0.5;
        return [x + 0.5 + dx * cs - dy * sn, y + 0.5 + dx * sn + dy * cs, z];
      };
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
      if (far) {
        this.quadCommon(corners.map(([u, v]) => t(u, v)), color, fill);
        return;
      }
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const [u, v] = corners[i];
        const p = t(u, v);
        this.g.roomSel.push(p[0], p[1], p[2], color[0], color[1], color[2], color[3], u, v, L256.charRoomSel);
      }
    }
    drawPath(from, path, color) {
      if (path.length === 0) return;
      const verts = [from, ...path].map((p) => [p[0] + 0.5, p[1] + 0.5, p[2]]);
      for (let i = 0; i + 1 < verts.length; i++) lineQuadSafe(this.g.pathQuads, verts[i], verts[i + 1], PATH_LINE_WIDTH, color);
      const e = verts[verts.length - 1];
      const h = PATH_POINT_SIZE / 2;
      this.g.points.quad(e[0], e[1], e[2], color, [
        [-4, 0, -h, -h],
        [-3, 0, h, -h],
        [-3, 1, h, h],
        [-4, 1, -h, h]
      ]);
    }
    drawName(x, y, z, text, color) {
      const fm = this.ctx.font;
      if (!fm || text === "") return;
      const centre = [x + 0.5, y + 0.5, z];
      let at;
      let vOff;
      if (this.screen.roomVisible(x, y, z, MARGIN / 2)) {
        at = this.screen.project(centre);
        const top = this.screen.project([centre[0], centre[1] + 0.5, z]);
        vOff = at && top ? Math.hypot(at[0] - top[0], at[1] - top[1]) + 2 : 10;
      } else {
        at = this.screen.project(this.screen.proxy(centre, MARGIN));
        vOff = 15;
      }
      if (!at) return;
      const stack = (this.counts.get(this.key(x, y, z)) ?? 1) - 1;
      const dpr = this.ctx.dpr;
      layoutText(
        fm,
        {
          x: at[0] * dpr,
          y: (at[1] - vOff) * dpr - stack * fm.lineHeight,
          z: 0,
          text,
          fg: textColor(color),
          bg: withAlpha(color, 0.6),
          center: true
        },
        this.g.names
      );
    }
    finish() {
      this.g.tris.data.push(...this.lines.data);
      return this.g;
    }
  };
  var colorOf = (c) => rgb(c & 16777215);
  function drawsTokens(scene, view) {
    return !!scene.tokens && view.zoom > CHAR_FAR_ZOOM && pxPerRoom(view.zoom, view.layer) >= TOKEN_MIN_PX;
  }
  function roomToken(face, color, t) {
    const [r, g, b] = ringRgb(color & 16777215);
    const hp = face && t.hp && face.hp !== null && face.hp < 1 ? Math.max(0, face.hp) : -1;
    return { face, ring: r << 16 | g << 8 | b, hp, arc: hp < 0 ? 0 : t.colors[vitalTone(hp)] };
  }
  function buildScene(scene, ctx) {
    if (drawsTokens(scene, ctx.view)) return buildTokenScene(scene, scene.tokens, ctx);
    const map = ctx.map;
    const b = new CharBatch(ctx);
    const far = ctx.view.zoom <= CHAR_FAR_ZOOM;
    const pos = (r) => [map.x[r], map.y[r], map.z[r]];
    const valid = (r) => r !== null && r >= 0 && r < map.roomCount;
    const you = valid(scene.room) ? scene.room : null;
    for (const mk of scene.marks ?? []) {
      const color = withAlpha(colorOf(mk.color), 1);
      let arrows = 0;
      for (const r of mk.rooms) {
        if (!valid(r)) continue;
        const [x, y, z] = pos(r);
        b.drawMark(x, y, z, color, mk.alpha, mk.arrows && arrows++ < MARK_ARROWS);
      }
      const first = mk.rooms.find(valid);
      if (mk.label && first !== void 0 && mk.alpha > 0.01) {
        const [x, y, z] = pos(first);
        b.drawMarkLabel(x, y, z, mk.label, withAlpha(color, mk.alpha));
      }
    }
    const drawGroup = () => {
      const drawn = /* @__PURE__ */ new Set();
      for (const m of scene.members) {
        if (!valid(m.room)) continue;
        const [x, y, z] = pos(m.room);
        const color = colorOf(m.color);
        b.drawCharacter(x, y, z, color, !drawn.has(m.room), far);
        if (m.room !== you) b.drawName(x, y, z, m.text, color);
        drawn.add(m.room);
      }
    };
    if (you !== null) {
      const [x, y, z] = pos(you);
      b.reserve(x, y, z);
      drawGroup();
      b.clear(x, y, z);
      const color = colorOf(scene.color);
      b.drawCharacter(x, y, z, color, true, far || !scene.located);
      b.drawPath(
        [x, y, z],
        scene.path.filter(valid).map(pos),
        color
      );
    } else {
      drawGroup();
    }
    return b.finish();
  }
  function buildTokenScene(scene, t, ctx) {
    const map = ctx.map;
    const b = new CharBatch(ctx);
    const pos = (r) => [map.x[r], map.y[r], map.z[r]];
    const valid = (r) => r !== null && r >= 0 && r < map.roomCount;
    const you = valid(scene.room) ? scene.room : null;
    for (const mk of scene.marks ?? []) {
      const color = withAlpha(colorOf(mk.color), 1);
      let arrows = 0;
      for (const r of mk.rooms) {
        if (!valid(r)) continue;
        const [x, y, z] = pos(r);
        b.drawMark(x, y, z, color, mk.alpha, mk.arrows && arrows++ < MARK_ARROWS);
      }
      const first = mk.rooms.find(valid);
      if (mk.label && first !== void 0 && mk.alpha > 0.01) {
        const [x, y, z] = pos(first);
        b.drawMarkLabel(x, y, z, mk.label, withAlpha(color, mk.alpha));
      }
    }
    const rooms = /* @__PURE__ */ new Map();
    const located = you !== null && scene.located;
    if (located) rooms.set(you, []);
    const drawGroup = () => {
      const drawn = /* @__PURE__ */ new Set();
      for (const m of scene.members) {
        if (!valid(m.room)) continue;
        const [x, y, z] = pos(m.room);
        const color = colorOf(m.color);
        b.drawTokenCharacter(x, y, z, color, !drawn.has(m.room));
        if (m.room !== you) b.drawName(x, y, z, m.text, color);
        drawn.add(m.room);
        let list = rooms.get(m.room);
        if (!list) rooms.set(m.room, list = []);
        list.push(roomToken(t.members.get(m.id) ?? null, m.color, t));
      }
    };
    if (you !== null) {
      const [x, y, z] = pos(you);
      b.reserve(x, y, z);
      drawGroup();
      b.clear(x, y, z);
      const color = colorOf(scene.color);
      if (located) {
        b.drawTokenCharacter(x, y, z, color, true);
        rooms.get(you).unshift(roomToken(t.self, scene.color, t));
      } else b.drawCharacter(x, y, z, color, true, true);
      b.drawPath([x, y, z], scene.path.filter(valid).map(pos), color);
    } else {
      drawGroup();
    }
    for (const [r, list] of rooms) {
      const [x, y, z] = pos(r);
      b.drawTokens(x, y, z, list, t.hp);
    }
    return b.finish();
  }

  // src/map/render/connections.ts
  var CONNECTION_LINE_WIDTH = 0.045;
  var FAINT_CONNECTION_ALPHA = 0.1;
  var LONG_LINE_HALFLEN = 1.5;
  var LONG_LINE_LEN = 2 * LONG_LINE_HALFLEN;
  var Buffers = class {
    normalTris = new ColorTris();
    redTris = new ColorTris();
    normalQuads = new ColorTris();
    redQuads = new ColorTris();
    merged() {
      const parts = [this.normalTris.data, this.redTris.data, this.normalQuads.data, this.redQuads.data];
      const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) {
        out.set(p, at);
        at += p.length;
      }
      return out;
    }
  };
  function connectionLine(startDir, endDir, oneway, neighbours, dX, dY, srcZ, dstZ) {
    const p = [];
    const v = (x, y, z) => p.push([x, y, z]);
    switch (startDir) {
      case DIR.N:
        v(0.75, 0.9, srcZ);
        v(0.75, 1.1, srcZ);
        break;
      case DIR.S:
        v(0.25, 0.1, srcZ);
        v(0.25, -0.1, srcZ);
        break;
      case DIR.E:
        v(0.9, 0.75, srcZ);
        v(1.1, 0.75, srcZ);
        break;
      case DIR.W:
        v(0.1, 0.25, srcZ);
        v(-0.1, 0.25, srcZ);
        break;
      case DIR.U:
        if (!neighbours) {
          v(0.63, 0.75, srcZ);
          v(0.55, 0.75, srcZ);
        } else v(0.75, 0.75, srcZ);
        break;
      case DIR.D:
        if (!neighbours) {
          v(0.37, 0.25, srcZ);
          v(0.45, 0.25, srcZ);
        } else v(0.25, 0.25, srcZ);
        break;
      default:
        v(0.5, 0.5, srcZ);
        v(0.75, 0.25, srcZ);
        break;
    }
    if (oneway) {
      switch (endDir) {
        case DIR.N:
          v(dX + 0.25, dY + 1.1, dstZ);
          v(dX + 0.25, dY + 0.9, dstZ);
          break;
        case DIR.S:
          v(dX + 0.75, dY - 0.1, dstZ);
          v(dX + 0.75, dY + 0.1, dstZ);
          break;
        case DIR.E:
          v(dX + 1.1, dY + 0.25, dstZ);
          v(dX + 0.9, dY + 0.25, dstZ);
          break;
        case DIR.W:
          v(dX - 0.1, dY + 0.75, dstZ);
          v(dX + 0.1, dY + 0.75, dstZ);
          break;
        case DIR.U:
        case DIR.D:
          v(dX + 0.75, dY + 0.25, dstZ);
          v(dX + 0.55, dY + 0.45, dstZ);
          break;
        default:
          v(dX + 0.75, dY + 0.25, dstZ);
          v(dX + 0.5, dY + 0.5, dstZ);
          break;
      }
    } else {
      switch (endDir) {
        case DIR.N:
          v(dX + 0.75, dY + 1.1, dstZ);
          v(dX + 0.75, dY + 0.9, dstZ);
          break;
        case DIR.S:
          v(dX + 0.25, dY - 0.1, dstZ);
          v(dX + 0.25, dY + 0.1, dstZ);
          break;
        case DIR.E:
          v(dX + 1.1, dY + 0.75, dstZ);
          v(dX + 0.9, dY + 0.75, dstZ);
          break;
        case DIR.W:
          v(dX - 0.1, dY + 0.25, dstZ);
          v(dX + 0.1, dY + 0.25, dstZ);
          break;
        case DIR.U:
          if (!neighbours) {
            v(dX + 0.55, dY + 0.75, dstZ);
            v(dX + 0.63, dY + 0.75, dstZ);
          } else v(dX + 0.75, dY + 0.75, dstZ);
          break;
        case DIR.D:
          if (!neighbours) {
            v(dX + 0.45, dY + 0.25, dstZ);
            v(dX + 0.37, dY + 0.25, dstZ);
          } else v(dX + 0.25, dY + 0.25, dstZ);
          break;
        default:
          v(dX + 0.75, dY + 0.25, dstZ);
          v(dX + 0.5, dY + 0.5, dstZ);
          break;
      }
    }
    return p;
  }
  var upDownUnknownTri = (dX, dY, z) => [
    [dX + 0.5, dY + 0.5, z],
    [dX + 0.55, dY + 0.3, z],
    [dX + 0.7, dY + 0.45, z]
  ];
  function endTri2(dir, dX, dY, z) {
    switch (dir) {
      case DIR.N:
        return [[dX + 0.82, dY + 0.9, z], [dX + 0.68, dY + 0.9, z], [dX + 0.75, dY + 0.7, z]];
      case DIR.S:
        return [[dX + 0.18, dY + 0.1, z], [dX + 0.32, dY + 0.1, z], [dX + 0.25, dY + 0.3, z]];
      case DIR.E:
        return [[dX + 0.9, dY + 0.68, z], [dX + 0.9, dY + 0.82, z], [dX + 0.7, dY + 0.75, z]];
      case DIR.W:
        return [[dX + 0.1, dY + 0.32, z], [dX + 0.1, dY + 0.18, z], [dX + 0.3, dY + 0.25, z]];
      case DIR.U:
      case DIR.D:
        return null;
      default:
        return upDownUnknownTri(dX, dY, z);
    }
  }
  function endTri1(dir, dX, dY, z) {
    switch (dir) {
      case DIR.N:
        return [[dX + 0.32, dY + 0.9, z], [dX + 0.18, dY + 0.9, z], [dX + 0.25, dY + 0.7, z]];
      case DIR.S:
        return [[dX + 0.68, dY + 0.1, z], [dX + 0.82, dY + 0.1, z], [dX + 0.75, dY + 0.3, z]];
      case DIR.E:
        return [[dX + 0.9, dY + 0.18, z], [dX + 0.9, dY + 0.32, z], [dX + 0.7, dY + 0.25, z]];
      case DIR.W:
        return [[dX + 0.1, dY + 0.82, z], [dX + 0.1, dY + 0.68, z], [dX + 0.3, dY + 0.75, z]];
      default:
        return upDownUnknownTri(dX, dY, z);
    }
  }
  function connectionTriangles(startDir, endDir, oneway, dX, dY, srcZ, dstZ) {
    if (oneway) return [endTri1(endDir, dX, dY, dstZ)];
    const out = [];
    const s = endTri2(startDir, 0, 0, srcZ);
    if (s) out.push(s);
    const e = endTri2(endDir, dX, dY, dstZ);
    if (e) out.push(e);
    return out;
  }
  function lineStrip(out, points, base) {
    const ext = CONNECTION_LINE_WIDTH * 0.5;
    const quad = (p1, p2, c) => {
      const seg = vec.sub(p2, p1);
      if (vec.len(seg) < 1e-5) {
        zeroLengthSquare(out, p1, CONNECTION_LINE_WIDTH, c);
        return;
      }
      const dir = vec.normalize(seg);
      const n1 = perpendicularNormal(dir);
      lineQuad(out, p1, p2, CONNECTION_LINE_WIDTH, c, n1);
      if (isCrossingZ(p1, p2)) lineQuad(out, p1, p2, CONNECTION_LINE_WIDTH, c, orthogonalNormal(dir, n1));
    };
    const n = points.length;
    for (let i = 1; i < n; i++) {
      const a = points[i - 1];
      const b = points[i];
      let color = base;
      const seg = vec.sub(b, a);
      if (vec.len(seg) < 1e-5) {
        quad(a, b, color);
        continue;
      }
      if (isCrossingZ(a, b)) color = withAlpha(color, FAINT_CONNECTION_ALPHA);
      const d = vec.normalize(seg);
      const qa = i === 1 ? vec.sub(a, vec.scale(d, ext)) : a;
      const qb = i === n - 1 ? vec.add(b, vec.scale(d, ext)) : b;
      const len = vec.len(vec.sub(qb, qa));
      if (len < LONG_LINE_LEN) {
        quad(qa, qb, color);
        continue;
      }
      const f = len > 1e-6 ? LONG_LINE_HALFLEN / len : 0.5;
      const mix4 = (t) => [qa[0] + (qb[0] - qa[0]) * t, qa[1] + (qb[1] - qa[1]) * t, qa[2] + (qb[2] - qa[2]) * t];
      const m1 = mix4(f);
      const m2 = mix4(1 - f);
      quad(qa, m1, color);
      quad(m1, m2, withAlpha(color, FAINT_CONNECTION_ALPHA));
      quad(m2, qb, color);
    }
  }
  var hasOut = (map, room, dir, target) => {
    const s = room * DIR_COUNT + dir;
    for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) if (map.outTo[k] === target) return true;
    return false;
  };
  function doorPostfix(flags) {
    if (!(flags & (DOOR_FLAG.NEED_KEY | DOOR_FLAG.NO_PICK | DOOR_FLAG.DELAYED))) return "";
    return ` [${flags & DOOR_FLAG.NEED_KEY ? "L" : ""}${flags & DOOR_FLAG.NO_PICK ? "/NP" : ""}${flags & DOOR_FLAG.DELAYED ? "d" : ""}]`;
  }
  var DOOR_Y_OFFSET = [0.85, 0.35, 0.55, 0.7, 1.05, 0.2];
  var DOOR_NAME_BG = withAlpha(BLACK, 0.4);
  var ConnectionDrawer = class {
    constructor(map, layer) {
      this.map = map;
      this.layer = layer;
    }
    map;
    layer;
    buf = new Buffers();
    names = [];
    doorName(room, dir) {
      const slot = room * DIR_COUNT + dir;
      return (this.map.doorNames.get(slot) ?? "") + doorPostfix(this.map.doorFlags[slot]);
    }
    isHiddenNamedDoor(room, dir) {
      const slot = room * DIR_COUNT + dir;
      return (this.map.exitFlags[slot] & EXIT_FLAG.DOOR) !== 0 && (this.map.doorFlags[slot] & DOOR_FLAG.HIDDEN) !== 0 && !!this.map.doorNames.get(slot);
    }
    drawRoomDoorName(src, srcDir, dst, dstDir) {
      const m = this.map;
      const sx = m.x[src];
      const sy = m.y[src];
      const sz = m.z[src];
      const tx = m.x[dst];
      const ty = m.y[dst];
      const tz = m.z[dst];
      if (sz !== this.layer && tz !== this.layer) return;
      let name;
      let together = false;
      if (this.isHiddenNamedDoor(dst, dstDir) && Math.abs(tx - sx) <= 1 && Math.abs(ty - sy) <= 1) {
        if (src > dst && sz === tz) return;
        together = true;
        const a = this.doorName(src, srcDir);
        const b = this.doorName(dst, dstDir);
        name = a !== b ? `${a}/${b}` : a;
      } else {
        name = this.doorName(src, srcDir);
      }
      const [x, y] = together ? [(sx + tx) * 0.5 + 0.6, (sy + ty) * 0.5 + 0.7] : [sx + 0.6, sy + (DOOR_Y_OFFSET[srcDir] ?? 0)];
      this.names.push({ x, y, z: this.layer, text: name, fg: WHITE, bg: DOOR_NAME_BG, center: true });
    }
    drawRoom(room) {
      const m = this.map;
      const rz = m.z[room];
      for (let dir = 0; dir < DIR_COUNT; dir++) {
        const slot = room * DIR_COUNT + dir;
        const flags = m.exitFlags[slot];
        for (let k = m.outStart[slot]; k < m.outStart[slot + 1]; k++) {
          const target = m.outTo[k];
          const targetDir = OPPOSITE[dir];
          const targetFlags = m.exitFlags[target * DIR_COUNT + targetDir];
          const twoway = hasOut(m, target, targetDir, room);
          const bothZ = rz !== m.z[target];
          if (!twoway) {
            this.drawConnection(room, target, dir, targetDir, true, (flags & EXIT_FLAG.EXIT) !== 0);
          } else if (room <= target || bothZ) {
            this.drawConnection(room, target, dir, targetDir, false, (flags & EXIT_FLAG.EXIT) !== 0 && (targetFlags & EXIT_FLAG.EXIT) !== 0);
          }
          if (this.isHiddenNamedDoor(room, dir)) this.drawRoomDoorName(room, dir, target, targetDir);
        }
        for (let k = m.inStart[slot]; k < m.inStart[slot + 1]; k++) {
          const other = m.inFrom[k];
          if (m.z[other] === rz) continue;
          let oneway = true;
          for (let d = 0; d < DIR_COUNT && oneway; d++) if (hasOut(m, room, d, other)) oneway = false;
          if (!oneway) continue;
          for (let td = 0; td < DIR_COUNT; td++) {
            if (hasOut(m, other, td, room)) {
              this.drawConnection(other, room, td, dir, true, (m.exitFlags[other * DIR_COUNT + td] & EXIT_FLAG.EXIT) !== 0);
            }
          }
        }
      }
    }
    drawConnection(left, right, startDir, endDir, oneway, normal) {
      const m = this.map;
      const lx = m.x[left];
      const ly = m.y[left];
      const lz = m.z[left];
      const rz = m.z[right];
      const dX = m.x[right] - lx;
      const dY = m.y[right] - ly;
      const dZ = rz - lz;
      if (rz !== this.layer && lz !== this.layer) return;
      let neighbours = false;
      if (dZ === 0) {
        if (dX === 0 && dY === 1) {
          if (startDir === DIR.N && endDir === DIR.S && !oneway) return;
          neighbours = true;
        } else if (dX === 0 && dY === -1) {
          if (startDir === DIR.S && endDir === DIR.N && !oneway) return;
          neighbours = true;
        } else if (dX === 1 && dY === 0) {
          if (startDir === DIR.E && endDir === DIR.W && !oneway) return;
          neighbours = true;
        } else if (dX === -1 && dY === 0) {
          if (startDir === DIR.W && endDir === DIR.E && !oneway) return;
          neighbours = true;
        }
      }
      const color = normal ? WHITE : RED;
      const off = (p) => [p[0] + lx, p[1] + ly, p[2]];
      const pts = connectionLine(startDir, endDir, oneway, neighbours, dX, dY, lz, rz).map(off);
      lineStrip(normal ? this.buf.normalQuads : this.buf.redQuads, pts, color);
      const tris = normal ? this.buf.normalTris : this.buf.redTris;
      for (const t of connectionTriangles(startDir, endDir, oneway, dX, dY, lz, rz)) tris.tri(off(t[0]), off(t[1]), off(t[2]), color);
    }
  };
  function buildConnections(map, layers) {
    const out = [];
    for (const [z, rooms] of layers) {
      const d = new ConnectionDrawer(map, z);
      for (const r of rooms) d.drawRoom(r);
      out.push({ z, tris: d.buf.merged(), doorNames: d.names });
    }
    return out;
  }

  // src/map/render/infomarks.ts
  var INFOMARK_ARROW_LINE_WIDTH = 0.045;
  function infomarkColor(type, cls) {
    return INFOMARK_CLASS_COLORS[cls] ?? (type === INFOMARK_TYPE.TEXT ? BLACK : WHITE);
  }
  function buildInfomarks(map) {
    const im = map.infomarks;
    const by = /* @__PURE__ */ new Map();
    for (let i = 0; i < im.count; i++) {
      const z = im.z1[i];
      let l = by.get(z);
      if (!l) by.set(z, l = { tris: new ColorTris(), quads: new ColorTris(), texts: [] });
      const x1 = im.x1[i] / INFOMARK_SCALE;
      const y1 = im.y1[i] / INFOMARK_SCALE;
      const dx = im.x2[i] / INFOMARK_SCALE - x1;
      const dy = im.y2[i] / INFOMARK_SCALE - y1;
      const type = im.type[i];
      const cls = im.cls[i];
      const color = withAlpha(infomarkColor(type, cls), 0.55);
      if (type === INFOMARK_TYPE.TEXT) {
        l.texts.push({
          x: x1,
          y: y1,
          z,
          text: im.text[i],
          fg: textColor(color),
          bg: color,
          italic: cls === 8,
          underline: cls === 9,
          angle: im.angle[i]
        });
      } else if (type === INFOMARK_TYPE.LINE) {
        lineQuadSafe(l.quads, [x1, y1, z], [x1 + dx, y1 + dy, z], INFOMARK_ARROW_LINE_WIDTH, color);
      } else {
        lineQuadSafe(l.quads, [x1, y1, z], [x1 + dx - 0.2, y1 + dy, z], INFOMARK_ARROW_LINE_WIDTH, color);
        l.tris.tri([x1 + dx - 0.2, y1 + dy + 0.07, z], [x1 + dx - 0.2, y1 + dy - 0.07, z], [x1 + dx, y1 + dy, z], color);
      }
    }
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([z, l]) => ({ z, tris: new Float32Array([...l.tris.data, ...l.quads.data]), texts: l.texts }));
  }

  // src/map/render/shaders.ts
  var PROJ = (
    /* glsl */
    `
uniform vec4 uView;
vec4 proj(vec3 p) {
  return vec4((p.x - uView.x) * uView.z, (p.y - uView.y) * uView.w, 0.0, 60.0 - 7.0 * p.z);
}
`
  );
  var MAX_NAMED_COLORS = 16;
  var ROOM_VS = (
    /* glsl */
    `#version 300 es
${PROJ}
uniform vec4 uNamed[${MAX_NAMED_COLORS}];
layout(location = 0) in ivec4 aInst;
out vec4 vColor;
out vec3 vTc;
void main() {
  // Triangle strip 0-1-2-3: (0,0) (1,0) (0,1) (1,1).
  ivec2 o = ivec2(gl_VertexID & 1, gl_VertexID >> 1);
  int tex = aInst.w & 255;
  int col = (aInst.w >> 8) % ${MAX_NAMED_COLORS};
  vColor = uNamed[col];
  vTc = vec3(vec2(o), float(tex));
  gl_Position = proj(vec3(vec2(aInst.xy + o), float(aInst.z)));
}`
  );
  var ROOM_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform vec4 uColor;
uniform bool uWhite;
in vec4 vColor;
in vec3 vTc;
out vec4 oColor;
void main() {
  vec4 t = uWhite ? vec4(1.0) : texture(uTex, vTc);
  oColor = vColor * uColor * t;
}`
  );
  var COLOR_VS = (
    /* glsl */
    `#version 300 es
${PROJ}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
out vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = proj(aPos);
}`
  );
  var COLOR_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
uniform vec4 uColor;
uniform float uInk;
in vec4 vColor;
out vec4 oColor;
void main() {
  vec4 c = vColor * uColor;
  c.rgb -= min(min(c.r, c.g), c.b) * uInk;
  oColor = c;
}`
  );
  var TEXCOLOR_VS = (
    /* glsl */
    `#version 300 es
${PROJ}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in vec3 aTc;
out vec4 vColor;
out vec3 vTc;
void main() {
  vColor = aColor;
  vTc = aTc;
  gl_Position = proj(aPos);
}`
  );
  var TEXCOLOR_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
in vec4 vColor;
in vec3 vTc;
out vec4 oColor;
void main() {
  oColor = vColor * texture(uTex, vTc);
}`
  );
  var FONT_VS = (
    /* glsl */
    `#version 300 es
${PROJ}
uniform vec2 uPhys;
uniform bool uScreen;
layout(location = 0) in vec3 aBase;
layout(location = 1) in vec4 aColor;
layout(location = 2) in vec2 aTc;
layout(location = 3) in vec2 aOff;
out vec4 vColor;
out vec2 vTc;
void main() {
  vColor = aColor;
  vTc = aTc;
  vec2 ndc;
  if (uScreen) {
    ndc = vec2(aBase.x / uPhys.x * 2.0 - 1.0, 1.0 - aBase.y / uPhys.y * 2.0);
  } else {
    vec4 p = proj(aBase);
    if (any(greaterThan(abs(p.xy), vec2(1.5 * abs(p.w)))) || abs(p.w) < 1e-3) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    ndc = p.xy / p.w;
  }
  vec2 px = floor((ndc * 0.5 + 0.5) * uPhys);
  gl_Position = vec4((px + aOff) / uPhys * 2.0 - 1.0, 0.0, 1.0);
}`
  );
  var FONT_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec4 vColor;
in vec2 vTc;
out vec4 oColor;
void main() {
  vec4 t;
  if (vTc.x < -5.0) {
    t = vec4(1.0);
  } else if (vTc.x < -1.0) {
    vec2 c = vec2(vTc.x + 4.0, vTc.y) - 0.5;
    if (dot(c, c) > 0.25) discard;
    t = vec4(1.0);
  } else {
    t = texture(uTex, vTc);
  }
  oColor = vColor * t;
}`
  );
  var FULL_VS = (
    /* glsl */
    `#version 300 es
void main() {
  gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0);
}`
  );
  var FULL_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 oColor;
void main() {
  oColor = uColor;
}`
  );
  var TOKEN_VS = (
    /* glsl */
    `#version 300 es
${PROJ}
uniform vec2 uPhys;
uniform float uDpr;
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec3 aRing;
layout(location = 3) in vec3 aArc;
layout(location = 4) in vec2 aCrop;
out vec2 vPx;
flat out vec4 vB;
flat out vec3 vRing;
flat out vec3 vArc;
flat out vec3 vCrop;
void main() {
  vec4 p = proj(aA.xyz);
  if (abs(p.w) < 1e-3) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // Out to the arc and its dark backdrop, plus a pixel for the smoothing.
  float reach = (aA.w + 1.0 + 1.0 + 1.0 + aB.w + 1.0) * uDpr + 1.0;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vPx = corner * reach;
  vB = aB;
  vRing = aRing;
  vArc = aArc;
  vCrop = vec3(aCrop, aA.w * uDpr);
  gl_Position = vec4(p.xy / p.w + vPx * 2.0 / uPhys, 0.0, 1.0);
}`
  );
  var TOKEN_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform float uDpr;
in vec2 vPx;
flat in vec4 vB;
flat in vec3 vRing;
flat in vec3 vArc;
flat in vec3 vCrop;
out vec4 oColor;
vec4 over(vec4 dst, vec3 rgb, float a) {
  return vec4(rgb * a, a) + dst * (1.0 - a);
}
float disc(float d, float r) {
  return clamp(r - d + 0.5, 0.0, 1.0);
}
float band(float d, float lo, float hi) {
  return clamp(min(d - lo, hi - d) + 0.5, 0.0, 1.0);
}
void main() {
  float px = uDpr;
  float R = vCrop.z;
  float d = length(vPx);
  vec2 q = vPx / max(R, 0.5);
  // The picture's crop: a square of side 1/zoom, centred across, at oy down (texture v grows down).
  float sw = 1.0 / vCrop.x;
  vec2 uv = vec2((1.0 - sw) * 0.5 + (q.x * 0.5 + 0.5) * sw, (1.0 - sw) * vCrop.y + (0.5 - q.y * 0.5) * sw);
  vec4 tx = texture(uTex, vec3(uv, max(vB.x, 0.0)));
  if (vB.x < 0.0) tx = vec4(0.0);
  vec4 c = vec4(0.0);
  if (vB.y > 1.5) {
    // The +n disc: dark, a thin light rim, the count's glyphs.
    float rr = R + px;
    c = over(c, vec3(0.0824, 0.0902, 0.1020), disc(d, rr));
    c = tx * disc(d, R) + c * (1.0 - tx.a * disc(d, R));
    c = over(c, vec3(0.9137, 0.8118, 0.6235), 0.7 * band(d, rr - 0.5 * px, rr + 0.5 * px));
  } else {
    float t = clamp(length(q - vec2(0.0, 0.2)) / 1.2, 0.0, 1.0);
    vec3 bg = vB.y > 0.5 ? mix(vec3(0.4353, 0.4078, 0.3569), vec3(0.1647, 0.1490, 0.1255), t)
                         : mix(vec3(0.2275, 0.1333, 0.1333), vec3(0.0706, 0.0471, 0.0471), t);
    vec4 inner = tx + vec4(bg, 1.0) * (1.0 - tx.a);
    c = inner * disc(d, R);
    float rw = px;
    c = over(c, vec3(0.0), band(d, R + rw - 0.25 * px, R + rw + 0.75 * px));
    c = over(c, vRing, band(d, R, R + rw));
    if (vB.z >= 0.0) {
      float aw = vB.w * px;
      float ar = R + rw + 0.5 * px + aw * 0.5;
      c = over(c, vec3(0.0), 0.78 * band(d, ar - aw * 0.5 - 0.5 * px, ar + aw * 0.5 + 0.5 * px));
      // From 12 o'clock, clockwise; butt ends.
      float ang = atan(vPx.x, vPx.y);
      if (ang < 0.0) ang += 6.2831853;
      float along = clamp(min(ang, vB.z * 6.2831853 - ang) * ar + 0.5, 0.0, 1.0);
      c = over(c, vArc, band(d, ar - aw * 0.5, ar + aw * 0.5) * along);
    }
  }
  if (c.a < 0.002) discard;
  oColor = vec4(c.rgb / c.a, c.a);
}`
  );

  // src/map/render/webgl.ts
  var CONNECTION_ZOOM = 0.15;
  var DOOR_NAME_ZOOM = 0.4;
  var INFOMARK_ZOOM = 0.25;
  function blendOver(gl) {
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function compile(gl, vs, fs, uniforms) {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(`map shader: ${gl.getShaderInfoLog(s) ?? "compile failed"}`);
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`map shader: ${gl.getProgramInfoLog(p) ?? "link failed"}`);
    }
    const u = {};
    for (const n of uniforms) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  }
  var COLOR_LAYOUT = [
    [0, 3],
    [1, 4]
  ];
  var TEXCOLOR_LAYOUT = [
    [0, 3],
    [1, 4],
    [2, 3]
  ];
  var FONT_LAYOUT = [
    [0, 3],
    [1, 4],
    [2, 2],
    [3, 2]
  ];
  var DECODE2 = { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" };
  async function bitmap(assets, path) {
    return decoded(await assets(path).catch(() => null));
  }
  async function decoded(blob) {
    if (!blob) return null;
    try {
      return await createImageBitmap(blob, DECODE2);
    } catch {
      return null;
    }
  }
  async function bitmapsInTurn(assets, paths) {
    const blobs = paths.map((path) => assets(path).catch(() => null));
    const out = [];
    for (const blob of blobs) out.push(await decoded(await blob));
    return out;
  }
  var WebGLMapRenderer = class {
    constructor(gl, assets, onChange = () => {
    }, style = {}) {
      this.gl = gl;
      this.assets = assets;
      this.onChange = onChange;
      this.style = style;
      this.room = compile(gl, ROOM_VS, ROOM_FS, ["uView", "uNamed", "uTex", "uColor", "uWhite"]);
      this.color = compile(gl, COLOR_VS, COLOR_FS, ["uView", "uColor", "uInk"]);
      this.texColor = compile(gl, TEXCOLOR_VS, TEXCOLOR_FS, ["uView", "uTex"]);
      this.font = compile(gl, FONT_VS, FONT_FS, ["uView", "uPhys", "uScreen", "uTex"]);
      this.full = compile(gl, FULL_VS, FULL_FS, ["uColor"]);
      this.token = compile(gl, TOKEN_VS, TOKEN_FS, ["uView", "uPhys", "uDpr", "uTex"]);
      this.fullVao = gl.createVertexArray();
      this.tokenTex = new TokenTextures(gl);
      this.setNamedColors(void 0);
      gl.useProgram(this.room.p);
      gl.uniform1i(this.room.u.uTex, 0);
      gl.useProgram(this.texColor.p);
      gl.uniform1i(this.texColor.u.uTex, 0);
      gl.useProgram(this.font.p);
      gl.uniform1i(this.font.u.uTex, 0);
      gl.useProgram(this.token.p);
      gl.uniform1i(this.token.u.uTex, 0);
      this.arrays[TEX.DOTTED] = this.makeDotted();
      void this.loadTextures();
    }
    gl;
    assets;
    onChange;
    room;
    color;
    texColor;
    font;
    full;
    token;
    fullVao;
    tokenTex;
    tokenSrc = null;
    /** The token instances' VAO and buffer (made with the first token), and how many to draw. */
    tokenMesh = null;
    arrays = [null, null, null, null];
    charArrows = null;
    fontTex = null;
    fontMetrics = null;
    fontSize = 0;
    fontLoading = 0;
    map = null;
    layers = [];
    scene = EMPTY_SCENE;
    sceneVersion = 0;
    sceneMeshes = null;
    /** What the scene meshes were built for (compared field by field, ADR 0171). */
    sceneKey = { version: -1, font: 0, x: 0, y: 0, zoom: 0, layer: 0, w: 0, h: 0, dpr: 0 };
    /** Draw calls in the last render (tests). */
    drawCalls = 0;
    /** What the last scene build drew as tokens (tests, `tokensDrawn`). */
    tokenCounts = { tokens: 0, plus: 0, arcs: 0, hp: 0 };
    pw = 1;
    ph = 1;
    dpr = 1;
    disposed = false;
    /** Milliseconds of the last setMap mesh build (tests, reports). */
    buildMs = 0;
    texturesLoaded = false;
    /** The newest tile load (a tileset change starts another; older ones are dropped). */
    tileGen = 0;
    /** The tile load whose arrays are in use (a tileset change is pending while it lags `tileGen`). */
    tileGenLoaded = 0;
    /** The newest font load failed (the map draws without text; nothing more will arrive). */
    fontFailed = false;
    /** The background (Options → Mapper, ADR 0085): the clear colour and the fade over lower layers; alpha 0: transparent. */
    bg = BACKGROUND;
    /** The tiles in use draw their flow marks untinted (ADR 0088). */
    streamsAsIs = false;
    /** The style of the newest tile source, applied when its tiles are swapped in. */
    style;
    /** Every tile array of the newest tile source and the current font are loaded (or the font failed). */
    get complete() {
      return this.texturesLoaded && this.tileGenLoaded === this.tileGen && (this.fontTex !== null || this.fontFailed);
    }
    // ------------------------------------------------------------ assets
    /** The background (Options → Mapper, ADR 0085), from the next render. */
    setBackground(color) {
      this.bg = color;
    }
    /**
     * New tiles (a tileset change, ADR 0082): the arrays are loaded again and
     * swapped in when complete; the old ones draw until then. `style`
     * (ADR 0088) takes effect with the new tiles.
     */
    setAssets(assets, style = {}) {
      this.assets = assets;
      this.style = style;
      void this.loadTextures();
    }
    async loadTextures() {
      const gl = this.gl;
      const gen = ++this.tileGen;
      const groups = [
        [TEX.A128, ARRAY_FILES.A128],
        [TEX.A64, ARRAY_FILES.A64],
        [TEX.A256, ARRAY_FILES.A256]
      ];
      const assets = this.assets;
      const style = this.style;
      const paths = [...groups.flatMap(([, g]) => g.files.map((f) => `pixmaps/${f}`)), `pixmaps/${CHAR_ARROWS_FILE}`];
      const all = await bitmapsInTurn(assets, paths);
      const loaded = [];
      let at = 0;
      for (const [id, g] of groups) {
        const images = all.slice(at, at + g.files.length);
        at += g.files.length;
        loaded.push({ id, size: arraySize(g.size, images), images });
      }
      const a = all[at] ?? null;
      if (this.disposed || gen !== this.tileGen) {
        for (const l of loaded) for (const im of l.images) im?.close();
        a?.close();
        return;
      }
      for (const { id, size, images } of loaded) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mipLevels(size), gl.RGBA8, size, size, images.length);
        images.forEach((im, layer) => {
          if (!im) return;
          uploadLayer(gl, t, size, layer, im);
          im.close();
        });
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        this.setSampling(gl.TEXTURE_2D_ARRAY, true);
        const old = this.arrays[id];
        this.arrays[id] = t;
        if (old) gl.deleteTexture(old);
      }
      if (a) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, a);
        gl.generateMipmap(gl.TEXTURE_2D);
        this.setSampling(gl.TEXTURE_2D, true);
        if (this.charArrows) gl.deleteTexture(this.charArrows);
        this.charArrows = t;
        a.close();
      }
      this.streamsAsIs = style.streamsAsIs === true;
      this.setNamedColors(style.tints);
      this.texturesLoaded = true;
      this.tileGenLoaded = gen;
      this.onChange();
    }
    /** The room shader's named colours, with a set's dark / no-sundeath tints when it has its own (ADR 0088 addendum). */
    setNamedColors(tints) {
      const gl = this.gl;
      const named = new Float32Array(MAX_NAMED_COLORS * 4);
      NAMED_COLORS.forEach((c, i) => named.set(c, i * 4));
      if (tints) {
        named.set(hexRgba(tints.dark, NAMED_COLORS[NC.ROOM_DARK]), NC.ROOM_DARK * 4);
        named.set(hexRgba(tints.noSundeath, NAMED_COLORS[NC.ROOM_NO_SUNDEATH]), NC.ROOM_NO_SUNDEATH * 4);
      }
      gl.useProgram(this.room.p);
      gl.uniform4fv(this.room.u.uNamed, named);
    }
    /** LINEAR_MIPMAP_LINEAR / LINEAR, mirrored repeat (MMapper with trilinear filtering on). */
    setSampling(target, trilinear) {
      const gl = this.gl;
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, trilinear ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, trilinear ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    }
    /** The generated dotted walls: manual mips, nearest sampling (they cannot be updated in MMapper). */
    makeDotted() {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, 128, 128, 4);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      for (let dir = 0; dir < 4; dir++) {
        dottedWallImages(dir).forEach((img, level) => {
          const s = 128 >> level;
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, dir, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
        });
      }
      this.setSampling(gl.TEXTURE_2D_ARRAY, false);
      return t;
    }
    async loadFont(size) {
      const req = ++this.fontLoading;
      try {
        const fnt = await (await this.assets(fontFntPath(size))).text();
        const fm = parseFnt(fnt);
        const img = await bitmap(this.assets, fontPagePath(size, fm.page));
        if (req !== this.fontLoading || this.disposed) {
          img?.close();
          return;
        }
        if (!img) throw new Error("font page not decodable");
        const gl = this.gl;
        if (this.fontTex) gl.deleteTexture(this.fontTex);
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        img.close();
        this.fontTex = t;
        this.fontMetrics = fm;
        this.fontFailed = false;
        this.rebuildTexts();
        this.sceneMeshes = this.freeScene();
        this.onChange();
      } catch {
        if (req === this.fontLoading && !this.disposed) {
          this.fontFailed = true;
          this.onChange();
        }
      }
    }
    // ------------------------------------------------------------ meshes
    floatMesh(data, stride, layout, usage = this.gl.STATIC_DRAW, reuse) {
      const gl = this.gl;
      const vao = reuse?.vao ?? gl.createVertexArray();
      const vbo = reuse?.vbo ?? gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage);
      if (!reuse) {
        let off = 0;
        for (const [loc, size] of layout) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4);
          off += size;
        }
      }
      gl.bindVertexArray(null);
      return { vao, vbo, count: data.length / stride };
    }
    deleteMesh(m) {
      if (!m) return;
      this.gl.deleteVertexArray(m.vao);
      this.gl.deleteBuffer(m.vbo);
    }
    freeLayers() {
      const gl = this.gl;
      for (const l of this.layers) {
        if (l.roomVao) gl.deleteVertexArray(l.roomVao);
        if (l.roomVbo) gl.deleteBuffer(l.roomVbo);
        for (const m of [l.conn, l.doorNameMesh, l.marks, l.markTextMesh]) this.deleteMesh(m);
      }
      this.layers = [];
    }
    freeScene() {
      const s = this.sceneMeshes;
      if (s) for (const m of [s.roomSel, s.tris, s.arrows, s.points, s.path, s.names]) this.deleteMesh(m);
      return null;
    }
    setMap(map) {
      this.freeLayers();
      this.sceneMeshes = this.freeScene();
      this.map = map;
      if (!map) return;
      const t0 = performance.now();
      const byLayer = roomsByLayer(map);
      const rooms = buildRoomMeshes(map, byLayer);
      const conns = buildConnections(map, byLayer);
      const marks = buildInfomarks(map);
      this.buildMs = performance.now() - t0;
      const gl = this.gl;
      const zs = /* @__PURE__ */ new Set([...byLayer.keys(), ...marks.map((m) => m.z)]);
      for (const z of [...zs].sort((a, b) => a - b)) {
        const r = rooms.find((m) => m.z === z) ?? null;
        const c = conns.find((m) => m.z === z);
        const im = marks.find((m) => m.z === z);
        const l = {
          z,
          rooms: r,
          roomVao: null,
          roomVbo: null,
          conn: c && c.tris.length ? this.floatMesh(c.tris, COLOR_STRIDE, COLOR_LAYOUT) : null,
          doorNames: c?.doorNames ?? [],
          doorNameMesh: null,
          marks: im && im.tris.length ? this.floatMesh(im.tris, COLOR_STRIDE, COLOR_LAYOUT) : null,
          markTexts: im?.texts ?? [],
          markTextMesh: null
        };
        if (r && r.inst.length) {
          l.roomVao = gl.createVertexArray();
          l.roomVbo = gl.createBuffer();
          gl.bindVertexArray(l.roomVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, l.roomVbo);
          gl.bufferData(gl.ARRAY_BUFFER, r.inst, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribDivisor(0, 1);
          gl.bindVertexArray(null);
        }
        this.layers.push(l);
      }
      this.rebuildTexts();
    }
    /** Door names and infomark texts depend on the font (and so on the DPR). */
    rebuildTexts() {
      const fm = this.fontMetrics;
      for (const l of this.layers) {
        this.deleteMesh(l.doorNameMesh);
        this.deleteMesh(l.markTextMesh);
        l.doorNameMesh = l.markTextMesh = null;
        if (!fm) continue;
        const mk = (texts) => {
          if (!texts.length) return null;
          const v = new FontVerts();
          for (const t of texts) layoutText(fm, t, v);
          return this.floatMesh(v.data, FONT_STRIDE, FONT_LAYOUT);
        };
        l.doorNameMesh = mk(l.doorNames);
        l.markTextMesh = mk(l.markTexts);
      }
    }
    resize(width, height, dpr) {
      this.pw = Math.max(1, width);
      this.ph = Math.max(1, height);
      this.dpr = dpr > 0 ? dpr : 1;
      const size = fontSizeForDpr(this.dpr);
      if (size !== this.fontSize) {
        this.fontSize = size;
        void this.loadFont(size);
      }
    }
    setScene(scene) {
      this.scene = scene;
      this.sceneVersion++;
    }
    /** Where the token pictures come from (the worker's TokenImages; ADR 0171). */
    setTokenSource(src) {
      this.tokenSrc = src;
      this.sceneVersion++;
    }
    /** A token picture arrived: the scene is built again at the next render. */
    tokensChanged() {
      this.sceneVersion++;
    }
    // ------------------------------------------------------------ render
    /** Drawn over the finished map and under all that stands on it (the desktop app's fog); null on the web. */
    veil = null;
    render(view) {
      const gl = this.gl;
      if (this.disposed || gl.isContextLost()) return;
      gl.viewport(0, 0, this.pw, this.ph);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      const clear = clearRgba(this.bg);
      gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.drawCalls = 0;
      if (!this.map) return;
      const cssW = this.pw / this.dpr;
      const cssH = this.ph / this.dpr;
      const kx = 5280 * view.zoom / cssW;
      const ky = 5280 * view.zoom / cssH;
      for (const p of [this.room, this.color, this.texColor, this.font, this.token]) {
        gl.useProgram(p.p);
        gl.uniform4f(p.u.uView, view.x, view.y, kx, ky);
      }
      gl.useProgram(this.token.p);
      gl.uniform2f(this.token.u.uPhys, this.pw, this.ph);
      gl.uniform1f(this.token.u.uDpr, this.dpr);
      gl.useProgram(this.font.p);
      gl.uniform2f(this.font.u.uPhys, this.pw, this.ph);
      gl.enable(gl.BLEND);
      blendOver(gl);
      const cur = view.layer;
      const ink = isLightBackground(this.bg) ? LIGHT_BG_INK : 0;
      for (const l of this.layers) {
        if (l.z === cur && l.rooms) this.fade();
        if (l.rooms) this.drawLayer(l, cur);
        if (view.zoom >= CONNECTION_ZOOM) {
          if (l.conn) this.drawColor(l.conn, l.z === cur ? WHITE : withAlpha(GRAY70, 0.1), l.z === cur ? ink : 0);
          if (l.z === cur && view.zoom >= DOOR_NAME_ZOOM && l.doorNameMesh) this.drawFont(l.doorNameMesh, this.fontTex, false);
        }
      }
      if (view.zoom >= INFOMARK_ZOOM) {
        const l = this.layers.find((x) => x.z === cur);
        if (l?.marks) this.drawColor(l.marks, WHITE, ink);
        if (l?.markTextMesh) this.drawFont(l.markTextMesh, this.fontTex, false);
      }
      if (this.veil) {
        this.veil(view);
        blendOver(gl);
      }
      this.drawScene(view, cssW, cssH);
    }
    /**
     * The fade over the layers below the player's (MMapper: the background at
     * 50 %). A transparent background (ADR 0085 Transparent addendum 2) moves
     * the drawn pixels the same way toward the pane's colour, keeping their
     * alpha, and leaves the empty space clear.
     */
    fade() {
      const gl = this.gl;
      const clear = isTransparentBackground(this.bg);
      if (clear) gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      this.fullScreen(fadeRgba(this.bg));
      if (clear) blendOver(gl);
    }
    fullScreen(c) {
      const gl = this.gl;
      gl.useProgram(this.full.p);
      gl.uniform4fv(this.full.u.uColor, c);
      gl.bindVertexArray(this.fullVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.drawCalls++;
    }
    /** LayerMeshes::render. */
    drawLayer(l, cur) {
      const gl = this.gl;
      const r = l.rooms;
      const noTex = l.z > cur;
      const color = l.z <= cur ? withAlpha(WHITE, 0.9) : withAlpha(GRAY70, 0.2);
      gl.useProgram(this.room.p);
      gl.bindVertexArray(l.roomVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, l.roomVbo);
      const draw = (cat, c, white = false) => {
        const range = r.ranges[cat];
        if (!range.count) return;
        const t = this.arrays[CATEGORY_TEX[cat]];
        if (!white && !t) return;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t ?? null);
        gl.uniform4fv(this.room.u.uColor, c);
        gl.uniform1i(this.room.u.uWhite, white ? 1 : 0);
        gl.vertexAttribIPointer(0, 4, gl.INT, 16, range.first * 16);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, range.count);
        this.drawCalls++;
      };
      if (noTex) draw("terrain", withAlpha(WHITE, 0.2), true);
      else {
        if (isTransparentBackground(this.bg)) draw("terrain", withAlpha(this.bg, 1), true);
        draw("terrain", color);
      }
      gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE);
      draw("tintDark", WHITE, true);
      draw("tintNoSundeath", WHITE, true);
      blendOver(gl);
      if (!noTex) {
        const stream = this.streamsAsIs ? color : [WATER[0] * color[0], WATER[1] * color[1], WATER[2] * color[2], color[3]];
        draw("streamIns", stream);
        draw("streamOuts", stream);
        draw("trails", color);
        draw("overlays", color);
      }
      draw("upDown", color);
      draw("doors", color);
      draw("walls", color);
      draw("dotted", color);
      if (l.z !== cur) {
        const d = Math.abs(cur - l.z);
        const alpha = Math.min(1, Math.max(0, (l.z < cur ? 0.5 : 0.1) + 0.03 * d));
        draw("terrain", withAlpha(l.z < cur || noTex ? BLACK : WHITE, alpha), true);
      }
      gl.bindVertexArray(null);
    }
    /** `ink`: the colour shader's uInk (0: as is; LIGHT_BG_INK on a light background). */
    drawColor(m, c, ink = 0) {
      if (!m.count) return;
      const gl = this.gl;
      gl.useProgram(this.color.p);
      gl.uniform4fv(this.color.u.uColor, c);
      gl.uniform1f(this.color.u.uInk, ink);
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
      this.drawCalls++;
    }
    drawFont(m, tex, screen, solidOnly = false) {
      if (!m.count || !tex && !solidOnly) return;
      const gl = this.gl;
      gl.useProgram(this.font.p);
      gl.uniform1i(this.font.u.uScreen, screen ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
      this.drawCalls++;
    }
    /** Whether the scene meshes were built for this scene and view; if not, notes them (no allocation either way). */
    sceneCurrent(view, cssW, cssH) {
      const k = this.sceneKey;
      if (k.version === this.sceneVersion && k.font === this.fontSize && k.x === view.x && k.y === view.y && k.zoom === view.zoom && k.layer === view.layer && k.w === cssW && k.h === cssH && k.dpr === this.dpr) {
        return true;
      }
      k.version = this.sceneVersion;
      k.font = this.fontSize;
      k.x = view.x;
      k.y = view.y;
      k.zoom = view.zoom;
      k.layer = view.layer;
      k.w = cssW;
      k.h = cssH;
      k.dpr = this.dpr;
      return false;
    }
    /** The token instances into their buffer (made the first time), and how many. */
    uploadTokens(g) {
      const gl = this.gl;
      const c = this.tokenCounts;
      c.tokens = c.plus = c.arcs = c.hp = 0;
      for (const t of g.tokens) {
        if (t.plus > 0) c.plus++;
        else c.tokens++;
        if (t.hp >= 0) {
          c.arcs++;
          c.hp += Math.round(t.hp * 1e3);
        }
      }
      if (g.tokens.length === 0) {
        if (this.tokenMesh) this.tokenMesh.count = 0;
        return;
      }
      const data = this.tokenTex.pack(g.tokens, this.tokenSrc);
      let m = this.tokenMesh;
      if (!m) {
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const layout = [
          [0, 4, 0],
          [1, 4, 4],
          [2, 3, 8],
          [3, 3, 11],
          [4, 2, 14]
        ];
        for (const [loc, size, off] of layout) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, TOKEN_STRIDE * 4, off * 4);
          gl.vertexAttribDivisor(loc, 1);
        }
        gl.bindVertexArray(null);
        m = this.tokenMesh = { vao, vbo, count: 0 };
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      m.count = g.tokens.length;
    }
    /** Characters, path and labels (MapCanvas::paintCharacters, CharFakeGL::reallyDraw). */
    drawScene(view, cssW, cssH) {
      const map = this.map;
      const s = this.scene;
      if (s.room === null && s.members.length === 0) {
        const c = this.tokenCounts;
        c.tokens = c.plus = c.arcs = c.hp = 0;
        return;
      }
      if (!this.sceneMeshes || !this.sceneCurrent(view, cssW, cssH)) {
        if (!this.sceneMeshes) this.sceneCurrent(view, cssW, cssH);
        const g = buildScene(s, { map, view, w: cssW, h: cssH, dpr: this.dpr, font: this.fontMetrics });
        const old = this.sceneMeshes;
        const dyn = this.gl.DYNAMIC_DRAW;
        this.sceneMeshes = {
          roomSel: this.floatMesh(g.roomSel, 10, TEXCOLOR_LAYOUT, dyn, old?.roomSel),
          tris: this.floatMesh(g.tris.data, COLOR_STRIDE, COLOR_LAYOUT, dyn, old?.tris),
          arrows: this.floatMesh(g.arrows.data, FONT_STRIDE, FONT_LAYOUT, dyn, old?.arrows),
          points: this.floatMesh(g.points.data, FONT_STRIDE, FONT_LAYOUT, dyn, old?.points),
          path: this.floatMesh(g.pathQuads.data, COLOR_STRIDE, COLOR_LAYOUT, dyn, old?.path),
          names: this.floatMesh(g.names.data, FONT_STRIDE, FONT_LAYOUT, dyn, old?.names)
        };
        this.uploadTokens(g);
      }
      const m = this.sceneMeshes;
      const gl = this.gl;
      if (m.roomSel.count && this.arrays[TEX.A256]) {
        gl.useProgram(this.texColor.p);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.arrays[TEX.A256] ?? null);
        gl.bindVertexArray(m.roomSel.vao);
        gl.drawArrays(gl.TRIANGLES, 0, m.roomSel.count);
        this.drawCalls++;
      }
      this.drawColor(m.tris, WHITE);
      this.drawFont(m.arrows, this.charArrows, false);
      this.drawFont(m.points, null, false, true);
      this.drawColor(m.path, WHITE);
      const t = this.tokenMesh;
      if (t && t.count > 0) {
        gl.useProgram(this.token.p);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tokenTex.tex);
        gl.bindVertexArray(t.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, t.count);
        this.drawCalls++;
      }
      this.drawFont(m.names, this.fontTex, true);
    }
    dispose() {
      this.disposed = true;
      this.freeLayers();
      this.sceneMeshes = this.freeScene();
      const gl = this.gl;
      for (const t of [...this.arrays, this.charArrows, this.fontTex]) if (t) gl.deleteTexture(t);
      this.tokenTex.dispose();
      if (this.tokenMesh) {
        gl.deleteVertexArray(this.tokenMesh.vao);
        gl.deleteBuffer(this.tokenMesh.vbo);
        this.tokenMesh = null;
      }
      for (const p of [this.room, this.color, this.texColor, this.font, this.full, this.token]) gl.deleteProgram(p.p);
      gl.deleteVertexArray(this.fullVao);
    }
  };

  // src/map/render/renderer.ts
  var MAP_BG = [BACKGROUND[0], BACKGROUND[1], BACKGROUND[2]];
  function createRenderer(gl, assets, onChange, style) {
    return new WebGLMapRenderer(gl, assets, onChange, style);
  }

  // src/map/group.ts
  var PLAYER_COLOR = 16776960;
  function hslColor(h, s = 255, l = 127) {
    const hh = (h % 360 + 360) % 360 / 60;
    const sf = s / 255;
    const lf = l / 255;
    const c = (1 - Math.abs(2 * lf - 1)) * sf;
    const x = c * (1 - Math.abs(hh % 2 - 1));
    const m = lf - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;
    if (hh < 1) [r, g, b] = [c, x, 0];
    else if (hh < 2) [r, g, b] = [x, c, 0];
    else if (hh < 3) [r, g, b] = [0, c, x];
    else if (hh < 4) [r, g, b] = [0, x, c];
    else if (hh < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const to = (v) => Math.max(0, Math.min(255, Math.round((v + m) * 255)));
    return to(r) << 16 | to(g) << 8 | to(b);
  }
  function hueOf(rgb3) {
    const r = (rgb3 >> 16 & 255) / 255;
    const g = (rgb3 >> 8 & 255) / 255;
    const b = (rgb3 & 255) / 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) return 0;
    let h;
    if (max === r) h = (g - b) / d % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
  }
  var ColorGenerator = class _ColorGenerator {
    static GOLDEN_ANGLE = 137.508;
    hue;
    prev = [];
    constructor(playerColor = PLAYER_COLOR) {
      this.hue = hueOf(playerColor);
    }
    /** The next hue (degrees). */
    next() {
      const p = this.prev.shift();
      if (p !== void 0) return p;
      this.hue = (this.hue + _ColorGenerator.GOLDEN_ANGLE) % 360;
      return Math.trunc(this.hue + 0.5) % 360;
    }
    release(hue) {
      this.prev.push(hue);
    }
    /** The last hue handed out and the released hues (a copy). */
    state() {
      return { hue: this.hue, released: [...this.prev] };
    }
  };
  var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var intId = (v) => typeof v === "number" && Number.isInteger(v) ? v : null;
  var GroupTable = class {
    byId = /* @__PURE__ */ new Map();
    colors;
    /** The `you` entry's id, or null. */
    selfId = null;
    constructor(playerColor = PLAYER_COLOR) {
      this.colors = new ColorGenerator(playerColor);
    }
    get size() {
      return this.byId.size;
    }
    /** True when `id` is in the table. */
    has(id) {
      return this.byId.has(id);
    }
    /** The entry for `id` (not a copy: do not change it), or undefined. */
    get(id) {
      return this.byId.get(id);
    }
    /** The member's colour (0xRRGGBB), or null when `id` is not in the table. */
    colorOf(id) {
      const e = this.byId.get(id);
      return e ? hslColor(e.hue) : null;
    }
    /** The entries in table order, not copies (do not change them). */
    values() {
      return this.byId.values();
    }
    /** The entries in table order, as copies (the replay export's state fold, tests). */
    entries() {
      return [...this.byId.values()].map((e) => ({ ...e }));
    }
    /** The colour generator's state: its last hue and the released hues in reuse order. */
    colorState() {
      return this.colors.state();
    }
    /** Applies a Group.* message (package compared case-insensitively). */
    apply(pkg, data) {
      switch (pkg.toLowerCase()) {
        case "group.set":
          return this.set(data);
        case "group.add":
          return isObj(data) ? this.add(data) : false;
        case "group.update":
          return isObj(data) ? this.update(data) : false;
        case "group.remove": {
          const id = intId(data) ?? (isObj(data) ? intId(data.id) : null);
          return id !== null && this.remove(id);
        }
        default:
          return false;
      }
    }
    /** Forgets everything (disconnect). */
    clear() {
      this.selfId = null;
      if (this.byId.size === 0) return false;
      for (const e of this.byId.values()) if (e.type !== "you") this.colors.release(e.hue);
      this.byId.clear();
      return true;
    }
    set(data) {
      const had = this.byId.size > 0;
      this.byId.clear();
      if (!Array.isArray(data)) return had;
      for (const o of data) if (isObj(o)) this.add(o);
      return true;
    }
    add(o) {
      const id = intId(o.id);
      if (id === null) return false;
      this.remove(id);
      const e = { id, name: "", label: "", type: "", mapid: 0, hue: -1 };
      this.merge(e, o);
      if (e.type === "you") {
        this.selfId = id;
        return true;
      }
      if (id === this.selfId) this.selfId = null;
      e.hue = this.colors.next();
      this.byId.set(id, e);
      return true;
    }
    update(o) {
      const id = intId(o.id);
      if (id === null) return false;
      const e = this.byId.get(id);
      if (!e && id === this.selfId && (typeof o.type !== "string" || o.type === "you")) return false;
      if (!e) return this.add(o);
      const before = `${e.name}\0${e.label}\0${e.type}\0${e.mapid}`;
      this.merge(e, o);
      if (e.type === "you") {
        this.remove(id);
        this.selfId = id;
        return true;
      }
      return before !== `${e.name}\0${e.label}\0${e.type}\0${e.mapid}`;
    }
    remove(id) {
      const e = this.byId.get(id);
      if (!e) return false;
      this.byId.delete(id);
      if (e.hue >= 0) this.colors.release(e.hue);
      return true;
    }
    /** CGroupChar::updateFromGmcp for the fields the map uses (a non-string `label`, e.g. MUME's 0, is ignored). */
    merge(e, o) {
      const mapid = intId(o.mapid);
      if (mapid !== null) e.mapid = mapid > 0 ? mapid : 0;
      if (typeof o.name === "string") e.name = o.name;
      if (typeof o.label === "string") e.label = o.label;
      if (typeof o.type === "string") e.type = o.type;
    }
    /** The members to draw, in table order; `resolve` maps a server id to a room (or null). */
    members(resolve) {
      const out = [];
      for (const e of this.byId.values()) {
        out.push({
          id: e.id,
          room: e.mapid > 0 ? resolve(e.mapid) : null,
          text: e.label.trim() !== "" ? e.label : e.name,
          color: hslColor(e.hue),
          npc: e.type === "npc",
          ...e.type === "npc" ? { labeled: e.label.trim() !== "" } : {}
        });
      }
      return out;
    }
  };

  // src/map/tracking.ts
  var Tracker = class {
    map = null;
    /** Map hash the learned ids belong to ('' = unknown). */
    hash = "";
    learned = /* @__PURE__ */ new Map();
    room = null;
    located = false;
    how = "none";
    /** The Event.Moved waiting for its Room.Info, or null. */
    pending = null;
    queue = new PrespamQueue();
    group = new GroupTable(PLAYER_COLOR);
    selfName = "";
    /** The room the last Room.Info was located in, else null (ADR 0077 notes). */
    infoRoom = null;
    scene = EMPTY_SCENE;
    stats = { roomInfos: 0, byHow: { id: 0, learned: 0, dir: 0, text: 0, none: 0 } };
    /** A new map: position and learned ids are dropped (the group table stays). */
    setMap(map, hash) {
      this.map = map;
      if (hash !== this.hash) this.learned.clear();
      this.hash = hash;
      this.room = null;
      this.located = false;
      this.how = "none";
      this.pending = null;
      this.queue.clear();
      this.scene = EMPTY_SCENE;
    }
    get mapHash() {
      return this.hash;
    }
    /** Adds stored ids for map `hash` (ignored for another map). Returns true when the scene changed. */
    addLearned(hash, ids2) {
      if (hash !== this.hash || !this.map) return false;
      for (const [sid, room] of ids2) {
        if (room >= 0 && room < this.map.roomCount && !this.learned.has(sid)) this.learned.set(sid, room);
      }
      return this.rebuild();
    }
    /** The current scene (a new object after every change). */
    get current() {
      return this.scene;
    }
    get status() {
      return { located: this.located, room: this.room, how: this.how };
    }
    /** Applies a batch in order. */
    apply(events) {
      const res = { changed: false, moved: false, learned: [], infos: [] };
      for (const ev of events) this.one(ev, res);
      res.changed = this.rebuild();
      return res;
    }
    one(ev, res) {
      switch (ev.k) {
        case "cmd": {
          const c = parseMoveCommand(ev.text);
          if (c !== null) this.queue.push(c);
          return;
        }
        case "fail":
          if (ev.kind === "dead") this.queue.clear();
          else this.queue.fail();
          return;
        case "conn":
          if (ev.state === "disconnected" || ev.state === "connecting") {
            this.queue.clear();
            this.pending = null;
            if (!(ev.state === "disconnected" && ev.replay)) this.group.clear();
          }
          return;
        case "resync":
          this.queue.clear();
          this.pending = null;
          return;
        case "gmcp": {
          this.gmcp(ev.pkg, ev.data, res);
          if (ev.seq !== void 0) res.infos.push({ seq: ev.seq, room: this.infoRoom });
          return;
        }
        default:
          return;
      }
    }
    gmcp(pkg, data, res) {
      switch (pkg.toLowerCase()) {
        case "event.moved": {
          if (this.pending !== null) this.blindStep(this.pending, res);
          this.pending = parseMovedDir(data);
          return;
        }
        case "room.info": {
          this.infoRoom = null;
          const move = this.pending ?? LOOK;
          this.pending = null;
          this.queue.arrive(move);
          const map = this.map;
          const info = parseRoomInfo(data);
          if (!map || !info) return;
          const wasLocated = this.located;
          const tentative = !wasLocated && this.room !== null;
          const r = locate(map, this.learned, info, this.room, move, wasLocated);
          this.stats.roomInfos++;
          this.stats.byHow[r.how]++;
          this.how = r.how;
          if (r.room === null) {
            this.located = false;
            if (this.room !== null && isDirection(move)) {
              const t = singleExit(map, this.room, move);
              if (t !== null) {
                this.room = t;
                res.moved = true;
              }
            }
            return;
          }
          this.room = r.room;
          this.located = true;
          this.infoRoom = r.room;
          res.moved = true;
          if (tentative && (r.how === "dir" || r.how === "text")) return;
          for (const p of learnIds(map, this.learned, info, r.room, r.how)) res.learned.push(p);
          return;
        }
        case "char.statusvars": {
          const n = typeof data === "object" && data !== null ? data.name : void 0;
          if (typeof n === "string") this.selfName = n;
          return;
        }
        default:
          this.group.apply(pkg, data);
          return;
      }
    }
    /** An Event.Moved whose Room.Info never came: follow the exit if it is unambiguous. */
    blindStep(move, res) {
      this.queue.arrive(move);
      const map = this.map;
      if (!map || this.room === null || !isDirection(move)) return;
      if ((map.exitFlags[this.room * DIR_COUNT + move] & EXIT_FLAG.EXIT) === 0) return;
      const t = singleExit(map, this.room, move);
      if (t === null) {
        this.located = false;
        return;
      }
      this.room = t;
      res.moved = true;
    }
    /** Recomputes the scene; true when it differs from the previous one. */
    rebuild() {
      const map = this.map;
      const path = map ? walkPath(map, this.located ? this.room : null, this.queue.items) : [];
      const members = map ? this.group.members((sid) => this.resolve(sid)) : [];
      const self = this.selfName.toLowerCase();
      const shown = self === "" ? members : members.filter((m) => m.npc || m.text.toLowerCase() !== self);
      const next = { room: this.room, located: this.located, color: PLAYER_COLOR, path, members: shown };
      if (sameScene(this.scene, next)) return false;
      this.scene = next;
      return true;
    }
    resolve(serverId) {
      const map = this.map;
      if (!map) return null;
      return map.byServerId.get(serverId) ?? this.learned.get(serverId) ?? null;
    }
  };
  function singleExit(map, room, dir) {
    if ((map.exitFlags[room * DIR_COUNT + dir] & EXIT_FLAG.EXIT) === 0) return null;
    const t = exitTargets(map, room, dir);
    return t.length === 1 ? t[0] : null;
  }
  function sameScene(a, b) {
    if (a.room !== b.room || a.located !== b.located || a.color !== b.color) return false;
    if (a.path.length !== b.path.length || a.members.length !== b.members.length) return false;
    for (let i = 0; i < a.path.length; i++) if (a.path[i] !== b.path[i]) return false;
    for (let i = 0; i < a.members.length; i++) {
      const x = a.members[i];
      const y = b.members[i];
      if (x.id !== y.id || x.room !== y.room || x.text !== y.text || x.color !== y.color || x.npc !== y.npc) return false;
    }
    return true;
  }

  // src/map/worker/core.ts
  var MARK_TICK_MS = 66;
  var PROGRESS_MS = 50;
  var BLINK_MS = 1e3;
  var MAP_CONTEXT = {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false
  };
  var LINGER_ALPHA = 0.75;
  var LINGER_MAX_MS = 6e5;
  function devicePx(w, h, dpr) {
    return { pw: Math.max(1, Math.round(w * dpr)), ph: Math.max(1, Math.round(h * dpr)) };
  }
  function tileStyle(src) {
    const tints = roomTints(src);
    return { ...streamsAsIs(src) ? { streamsAsIs: true } : {}, ...tints ? { tints } : {} };
  }
  var MapWorkerCore = class {
    constructor(host2) {
      this.host = host2;
      this.tokenImages = new TokenImages({
        fetch: (...a) => this.host.fetch(...a),
        ask: (key, look2) => this.host.post({ t: "tokenArt", key, look: look2 }),
        onChange: () => {
          this.renderer?.tokensChanged?.();
          this.requestRender();
        }
      });
    }
    host;
    map = null;
    view = defaultView();
    /** Canvas size in CSS px and the device pixel ratio. */
    css = { w: 0, h: 0, dpr: 1 };
    /** The worker's own canvas (ADR 0190): never in the page, its frames are posted. */
    canvas = null;
    /** The WebGL context is lost: nothing is drawn or posted until it is restored. */
    lost = false;
    renderer = null;
    /** The asset source in use (null before init). */
    assets = null;
    /** How the asset source's tiles are drawn (ADR 0088). */
    style = {};
    visible = true;
    scheduled = false;
    /** The newest load request; older results are dropped. */
    loadReq = -1;
    /** Frames drawn (tests, debugging). */
    frames = 0;
    /** The last `tokensDrawn` posted (tokens, plus, arcs, hp; -1: none yet). */
    lastTokens = [-1, -1, -1, -1];
    tracker = new Tracker();
    persistIds = false;
    lastStatus = "";
    /** The load whose first complete frame is still to be reported (`drawn`), and its start. */
    drawnPending = null;
    /** Live script marks by id (ADR 0057). */
    marks = /* @__PURE__ */ new Map();
    markLoop = false;
    lastMarkTick = -Infinity;
    /**
     * The view fitted to a mark: its id, the zoom before, whether the player
     * moved the view since, and `move`: let go at the player's next move.
     */
    focus = null;
    /** Mark scene refreshes (tests, the bench). */
    markTicks = 0;
    /** Loading progress: what the next `progress` message says. */
    progress = { map: null, tiles: { done: 0, total: 0 } };
    progressAt = -Infinity;
    progressDirty = false;
    progressTimer = false;
    /** An `assets` change waits for its first complete frame (`tilesDrawn`). */
    assetsPending = false;
    /** The map background (ADR 0085). */
    background = BACKGROUND;
    /** The view follows the player (`follow`, ADR 0160); off: a move leaves the view where it is. */
    following = true;
    /** The last `tokens` message (null: none, today's map). */
    tokenState = null;
    /** Its hues by member id, and the faces (with tokens on). */
    tokenColors = /* @__PURE__ */ new Map();
    sceneTokens = null;
    /** Which grouped NPCs are drawn (`npcs`, stage 80 part G): all until told. */
    npcMode = "all";
    /** The scene `debugScene` set, drawn until the tracker's scene changes. */
    debugBase = null;
    /** The token pictures (ADR 0171). */
    tokenImages;
    handle(m) {
      if (this.marks.size > 0) this.expireMarks();
      switch (m.t) {
        case "init":
          this.init(m);
          return;
        case "load":
          void this.load(m.req, m.source);
          return;
        case "assets":
          this.setAssets(m.assets);
          return;
        case "background":
          this.background = backgroundRgba(m.color, m.transparent);
          this.renderer?.setBackground?.(this.background);
          this.requestRender();
          return;
        case "resize":
          this.resize(m.width, m.height, m.dpr);
          return;
        case "pan":
          this.touch();
          this.setView((this.renderer?.projection?.pan ?? pan)(this.view, m.dx, m.dy));
          return;
        case "zoom":
          this.touch();
          this.setView((this.renderer?.projection?.zoomAt ?? zoomAt)(this.view, m.steps, m.x, m.y, this.css.w, this.css.h));
          return;
        case "zoomTo": {
          const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, m.zoom));
          if (!Number.isFinite(zoom) || zoom === this.view.zoom) return;
          this.touch();
          this.setView({ ...this.view, zoom });
          return;
        }
        case "follow": {
          this.following = m.on;
          const map = this.map;
          const you = this.tracker.current.room;
          if (!m.on || !map || you === null || you < 0 || you >= map.roomCount) return;
          this.setView(centreOn(this.view, map.x[you], map.y[you], map.z[you]));
          return;
        }
        case "visible":
          this.visible = m.visible;
          if (m.visible) {
            this.requestRender();
            this.startMarkLoop();
          }
          return;
        case "find": {
          const r = this.map ? findRooms(this.map, m.query, this.tracker.current.room) : { rooms: [], total: 0 };
          this.host.post({ t: "found", req: m.req, rooms: r.rooms, total: r.total });
          return;
        }
        case "ask":
          this.host.post({ t: "answer", req: m.req, answer: this.answer(m.ask) });
          return;
        case "roomAt": {
          const slanted = this.renderer?.projection;
          const hit = !this.map ? null : slanted ? slanted.roomAt(this.map, this.view, m.x, m.y) : roomAt(this.map, this.view, this.css.w, this.css.h, m.x, m.y);
          if (!hit || !this.map) this.host.post({ t: "roomAt", req: m.req, room: null });
          else this.host.post({ t: "roomAt", req: m.req, room: hit.room, rect: hit.rect, info: hoverInfo(this.map, hit.room, m.full) });
          return;
        }
        case "mark":
          this.mark(m);
          return;
        case "unmark":
          this.endMark(m.id);
          return;
        case "events":
          this.events(m.events);
          return;
        case "persistIds":
          this.persistIds = m.on;
          if (m.on) this.loadIds();
          return;
        case "debugScene":
          this.debugScene(m);
          return;
        case "tokens":
          this.setTokens(m);
          return;
        case "npcs":
          if (m.mode === this.npcMode || m.mode !== "off" && m.mode !== "labeled" && m.mode !== "all") return;
          this.npcMode = m.mode;
          this.pushScene();
          this.requestRender();
          return;
        case "tokenImage":
          this.tokenImages.receive(m.key, m);
          return;
        default:
          return;
      }
    }
    init(m) {
      if (m.protocol !== MAP_PROTOCOL_VERSION) {
        this.host.post({ t: "error", stage: "init", message: `map protocol ${m.protocol}, worker speaks ${MAP_PROTOCOL_VERSION}` });
        return;
      }
      let canvas;
      try {
        const { pw, ph } = devicePx(m.width, m.height, m.dpr);
        canvas = this.host.createCanvas ? this.host.createCanvas(pw, ph) : new OffscreenCanvas(pw, ph);
        if (typeof canvas.transferToImageBitmap !== "function") throw new Error("no transferToImageBitmap");
      } catch {
        this.host.post({ t: "error", stage: "init", message: "OffscreenCanvas is not available in workers" });
        return;
      }
      let gl = null;
      try {
        gl = canvas.getContext("webgl2", MAP_CONTEXT);
      } catch {
        gl = null;
      }
      if (!gl) {
        this.host.post({ t: "error", stage: "init", message: "WebGL2 is not available" });
        return;
      }
      this.canvas = canvas;
      const make = this.host.createRenderer ?? createRenderer;
      this.assets = this.counted(assetResolver(m.assets, this.host.fetch));
      this.style = tileStyle(m.assets);
      const glc = gl;
      if (m.background) this.background = backgroundRgba(m.background, m.transparent);
      const build = () => {
        const r = make(glc, this.assets, () => this.requestRender(), this.style);
        r.setBackground?.(this.background);
        r.setTokenSource?.(this.tokenImages);
        return r;
      };
      this.renderer = build();
      canvas.addEventListener?.("webglcontextlost", (e) => {
        e.preventDefault();
        this.lost = true;
        this.host.post({ t: "error", stage: "render", message: "WebGL context lost" });
      });
      canvas.addEventListener?.("webglcontextrestored", () => {
        this.lost = false;
        this.renderer?.dispose();
        this.renderer = build();
        this.renderer.setMap(this.map);
        if (this.map) this.renderer.setScene(this.scene());
        this.resize(this.css.w, this.css.h, this.css.dpr);
        this.host.post({ t: "restored" });
      });
      this.resize(m.width, m.height, m.dpr);
      this.host.post({ t: "ready" });
    }
    /** A tileset change (ADR 0082): later renderers (context restore) use it too. */
    setAssets(src) {
      if (!this.assets) return;
      this.assets = this.counted(assetResolver(src, this.host.fetch));
      this.style = tileStyle(src);
      this.assetsPending = true;
      this.renderer?.setAssets?.(this.assets, this.style);
    }
    /** `inner`, its requests counted as the current tile source's files. */
    counted(inner) {
      const count = { done: 0, total: 0 };
      this.progress.tiles = count;
      return countingResolver(inner, count, () => {
        if (this.progress.tiles === count) this.postProgress(count.done === count.total);
      });
    }
    /** Posts a `progress` snapshot now (`now`) or within PROGRESS_MS. */
    postProgress(now = false) {
      this.progressDirty = true;
      const wait = PROGRESS_MS - (this.host.now() - this.progressAt);
      if (now || wait <= 0) {
        this.sendProgress();
        return;
      }
      if (this.progressTimer) return;
      this.progressTimer = true;
      (this.host.setTimer ?? ((cb, ms) => void setTimeout(cb, ms)))(() => {
        this.progressTimer = false;
        if (this.progressDirty) this.sendProgress();
      }, wait);
    }
    sendProgress() {
      this.progressDirty = false;
      this.progressAt = this.host.now();
      const p = this.progress;
      this.host.post({ t: "progress", map: p.map && { ...p.map }, tiles: { ...p.tiles } });
    }
    /** The load `req` entered `phase` (dropped for a superseded load). */
    phase(req, phase) {
      if (req !== this.loadReq) return;
      this.progress.map = { req, phase, bytes: 0, total: 0 };
      this.postProgress(true);
    }
    resize(w, h, dpr) {
      this.css = { w, h, dpr };
      const { pw, ph } = devicePx(w, h, dpr);
      if (this.canvas && (this.canvas.width !== pw || this.canvas.height !== ph)) {
        this.canvas.width = pw;
        this.canvas.height = ph;
      }
      this.renderer?.resize(pw, ph, dpr);
      this.requestRender();
    }
    setView(v) {
      if (v === this.view) return;
      this.view = v;
      this.requestRender();
    }
    /** The main thread's tokens (ADR 0171): the hues, the faces; the scene again. */
    setTokens(m) {
      const { on, hp, self, members, colors, lib } = m;
      this.tokenState = { on, hp, self, members, colors };
      if (typeof lib === "string" && lib !== "") this.tokenImages.lib = lib;
      this.tokenColors = new Map(members.map((x) => [x.id, x.color & 16777215]));
      this.sceneTokens = on ? { hp, self, members: new Map(members.map((x) => [x.id, { look: x.look, ...x.alt ? { alt: x.alt } : {}, hp: x.hp }])), colors } : null;
      this.pushScene();
      this.requestRender();
    }
    /** `base` without the NPCs `npcMode` hides, with the main thread's hues and, with tokens on, the faces. */
    decorate(base) {
      const mode = this.npcMode;
      const hide = (x) => x.npc && (mode === "off" || x.labeled === false);
      let members = mode !== "all" && base.members.some(hide) ? base.members.filter((x) => !hide(x)) : base.members;
      if (!this.tokenState) return members === base.members ? base : { ...base, members };
      const colors = this.tokenColors;
      if (colors.size > 0 && members.some((x) => colors.has(x.id) && colors.get(x.id) !== x.color)) {
        members = members.map((x) => {
          const c = colors.get(x.id);
          return c === void 0 || c === x.color ? x : { ...x, color: c };
        });
      }
      const t = this.sceneTokens;
      if (members === base.members && !t) return base;
      return t ? { ...base, members, tokens: t } : { ...base, members };
    }
    /** The renderer gets the scene again (the debug scene while one is set). */
    pushScene() {
      if (this.debugBase) this.renderer?.setScene(this.decorate(this.debugBase));
      else if (this.map) this.renderer?.setScene(this.scene());
    }
    /** `debugScene` (development and tests): a scene, a centre and a zoom without the tracking side. */
    debugScene(m) {
      if (m.scene) {
        this.debugBase = m.scene;
        this.renderer?.setScene(this.decorate(m.scene));
      }
      let v = this.view;
      const c = m.center;
      if (c && "room" in c) {
        const map = this.map;
        if (map && c.room >= 0 && c.room < map.roomCount) v = centreOn(v, map.x[c.room], map.y[c.room], map.z[c.room]);
      } else if (c) {
        v = { ...v, x: c.x, y: c.y, layer: c.z };
      }
      if (m.zoom !== void 0) v = { ...v, zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, m.zoom)) };
      this.view = v;
      this.requestRender();
    }
    /** Loads a map; the previous one stays if this fails. */
    async load(req, source) {
      this.loadReq = req;
      const now = () => this.host.now();
      const t0 = now();
      const stages = { fetch: 0, inflate: 0, parse: 0, hash: 0, meshes: 0 };
      try {
        let map;
        let hash = "";
        let name;
        if (source.kind === "data") {
          const tp = now();
          map = source.map;
          buildIndexes(map);
          name = source.name;
          stages.parse = now() - tp;
        } else {
          let bytes;
          if (source.kind === "url") {
            this.phase(req, "fetch");
            const res = await this.host.fetch(source.url);
            if (!res.ok) throw new Error(`HTTP ${res.status} for ${source.url}`);
            bytes = await readBody(res, (n, total) => {
              const m = this.progress.map;
              if (req !== this.loadReq || m?.req !== req) return;
              m.bytes = n;
              m.total = total;
              this.postProgress();
            }, source.size);
            name = source.name ?? decodeURIComponent(source.url.split("/").pop() ?? source.url);
          } else {
            bytes = new Uint8Array(source.bytes);
            name = source.name;
          }
          stages.fetch = now() - t0;
          const inflate2 = this.host.inflate ?? inflateZlib;
          const tp = now();
          this.phase(req, "unpack");
          map = await readMm2(bytes, async (z, max) => {
            const ti = now();
            const out = await inflate2(z, max);
            stages.inflate = now() - ti;
            this.phase(req, "parse");
            return out;
          });
          stages.parse = now() - tp - stages.inflate;
          const th = now();
          hash = await mapHash(bytes);
          stages.hash = now() - th;
        }
        if (req !== this.loadReq) return;
        this.phase(req, "build");
        for (const id of [...this.marks.keys()]) this.endMark(id, true);
        this.map = map;
        this.view = centreOn(this.view, map.selected.x, map.selected.y, map.selected.z);
        const tm = now();
        this.renderer?.setMap(map);
        stages.meshes = now() - tm;
        this.tracker.setMap(map, hash);
        this.renderer?.setScene(this.scene());
        this.postStatus();
        this.loadIds();
        this.progress.map = null;
        this.progressDirty = false;
        this.host.post({
          t: "loaded",
          req,
          info: {
            name,
            rooms: map.roomCount,
            infomarks: map.infomarks.count,
            serverIds: map.byServerId.size,
            hash,
            ms: Math.round(now() - t0),
            stages: {
              fetch: Math.round(stages.fetch),
              inflate: Math.round(stages.inflate),
              parse: Math.round(stages.parse),
              hash: Math.round(stages.hash),
              meshes: Math.round(stages.meshes)
            }
          }
        });
        this.drawnPending = { req, t0 };
        this.requestRender();
      } catch (err) {
        if (req !== this.loadReq) return;
        this.progress.map = null;
        this.progressDirty = false;
        this.host.post({ t: "error", stage: "load", req, message: err instanceof Error ? err.message : String(err) });
      }
    }
    /** Answers a script's map question (ADR 0077 §B). */
    answer(q) {
      const map = this.map;
      const here = this.tracker.current.room;
      switch (q.k) {
        case "search":
          if (!map) return { k: "search", results: [], total: 0, here: null };
          try {
            return { k: "search", ...searchRooms(map, q.query, here) };
          } catch (err) {
            return { k: "search", results: [], total: 0, here: null, error: err instanceof Error ? err.message : String(err) };
          }
        case "path": {
          const p = map ? roomPath(map, here, q.room) : null;
          return { k: "path", dirs: p ? p.dirs : null, steps: p ? p.steps : null };
        }
        case "room":
          return { k: "room", room: map ? roomDetails(map, q.room) : null };
        default:
          return { k: "room", room: null };
      }
    }
    /** Applies a batch of game events (tracking.ts). */
    events(events) {
      const before = this.tracker.current.room;
      const r = this.tracker.apply(events);
      const map = this.map;
      const room = this.tracker.current.room;
      let draw = r.changed;
      if (r.moved && map && room !== null) {
        const fo = this.focus;
        const f = fo && !fo.touched ? this.marks.get(fo.id) : void 0;
        let v;
        if (f && fo.move) {
          if (room === before) v = this.view;
          else {
            this.focus = null;
            v = centreOn({ ...this.view, zoom: fo.savedZoom }, map.x[room], map.y[room], map.z[room]);
          }
        } else v = f ? this.fitted(f) : this.following ? centreOn(this.view, map.x[room], map.y[room], map.z[room]) : this.view;
        if (v.x !== this.view.x || v.y !== this.view.y || v.layer !== this.view.layer || v.zoom !== this.view.zoom) {
          this.view = v;
          draw = true;
        }
      }
      if (r.changed) {
        this.debugBase = null;
        this.renderer?.setScene(this.scene());
      }
      if (draw) this.requestRender();
      this.postStatus();
      if (r.infos.length > 0) {
        const exits = this.host.roomExits;
        const notes = r.infos.map((i) => ({
          seq: i.seq,
          note: map && i.room !== null ? map.notes[i.room] ?? "" : "",
          ...exits && map && i.room !== null ? { exits: exits(map, i.room) } : {}
        }));
        this.host.post({ t: "roomNotes", notes });
      }
      if (r.learned.length > 0 && this.persistIds && this.host.ids && this.tracker.mapHash !== "") {
        this.host.ids.save(this.tracker.mapHash, r.learned).catch(() => {
        });
      }
    }
    // ------------------------------------------------------------ marks
    /** The tracker's scene with the live marks (ADR 0057), the main thread's hues and the tokens (ADR 0171). */
    scene() {
      return this.decorate(this.markedScene());
    }
    markedScene() {
      const base = this.tracker.current;
      if (this.marks.size === 0) return base;
      const now = this.host.now();
      const marks = [];
      for (const k of this.marks.values()) {
        let alpha;
        if (k.lingering) alpha = LINGER_ALPHA;
        else {
          const left = (k.blinkEnd - now) / 1e3;
          const fades = k.style.fade > 0 && k.end === k.blinkEnd;
          const env = fades && left < k.style.fade ? Math.max(0, left / k.style.fade) : 1;
          const wave2 = k.style.blink ? 0.55 + 0.45 * Math.cos(2 * Math.PI * (now - k.start) / BLINK_MS) : 1;
          alpha = env * wave2;
        }
        const m = { rooms: k.rooms, color: k.style.color, alpha, arrows: k.style.arrows };
        if (k.style.label) m.label = k.style.label;
        marks.push(m);
      }
      return { ...base, marks };
    }
    mark(m) {
      const map = this.map;
      let rooms = [];
      let total = 0;
      if (map) {
        if ("rooms" in m.target) {
          rooms = m.target.rooms.filter((r) => Number.isInteger(r) && r >= 0 && r < map.roomCount).slice(0, MARK_ROOMS_MAX);
          total = rooms.length;
        } else {
          const r = findRooms(map, m.target.query, this.tracker.current.room);
          rooms = r.rooms;
          total = r.total;
        }
      }
      this.host.post({ t: "marked", id: m.id, rooms, total });
      if (rooms.length === 0) {
        this.host.post({ t: "markEnded", id: m.id });
        return;
      }
      const now = this.host.now();
      const blinkEnd = now + Math.max(0, m.ms);
      const linger = Math.max(0, Math.min(LINGER_MAX_MS, (m.style.linger ?? 0) * 1e3));
      const live = { id: m.id, rooms, style: m.style, start: now, blinkEnd, end: blinkEnd + linger, lingering: false };
      this.marks.set(m.id, live);
      if (m.focus) {
        this.focus = { id: m.id, savedZoom: this.focus ? this.focus.savedZoom : this.view.zoom, touched: false, move: m.focus === "move" };
        this.view = this.fitted(live);
      }
      this.renderer?.setScene(this.scene());
      this.requestRender();
      this.startMarkLoop();
    }
    /** The view fitted to the player and `k`'s rooms (all when ≤ 5, else the nearest 3). */
    fitted(k) {
      const map = this.map;
      if (!map) return this.view;
      const pos = (r) => ({ x: map.x[r], y: map.y[r], z: map.z[r] });
      const you = this.tracker.current.room;
      const targets = (k.rooms.length <= 5 ? k.rooms : k.rooms.slice(0, 3)).map(pos);
      return (this.renderer?.projection?.fitRooms ?? fitRooms)(this.view, you !== null && you >= 0 && you < map.roomCount ? pos(you) : null, targets, this.css.w, this.css.h);
    }
    /** The player panned or zoomed: a focus stops fitting and does not restore (a `move` focus simply ends). */
    touch() {
      if (this.focus?.move) this.focus = null;
      else if (this.focus) this.focus.touched = true;
    }
    /** Ends mark `id` (`silent`: a map load, the view is left alone). */
    endMark(id, silent = false) {
      if (!this.marks.delete(id)) return;
      this.host.post({ t: "markEnded", id });
      this.endFocus(id, silent);
      if (!silent) {
        this.renderer?.setScene(this.scene());
        this.requestRender();
      }
    }
    /** The focus of mark `id` ends: an untouched view gets its zoom back, centred on the player. */
    endFocus(id, silent) {
      const f = this.focus;
      if (f && f.id === id) {
        this.focus = null;
        const map = this.map;
        const you = this.tracker.current.room;
        if (!silent && !f.touched) {
          let v = { ...this.view, zoom: f.savedZoom };
          if (map && you !== null && you >= 0 && you < map.roomCount) v = centreOn(v, map.x[you], map.y[you], map.z[you]);
          this.view = v;
        }
      }
    }
    /** Ends marks past their end, and moves marks past their blink into the linger. */
    expireMarks() {
      const now = this.host.now();
      let changed = false;
      for (const k of [...this.marks.values()]) {
        if (now >= k.end) this.endMark(k.id);
        else if (!k.lingering && now >= k.blinkEnd) {
          k.lingering = true;
          changed = true;
          this.endFocus(k.id, false);
          this.lingerTimer(k);
        }
      }
      if (changed) {
        this.renderer?.setScene(this.scene());
        this.requestRender();
      }
    }
    lingerTimer(k) {
      const ms = Math.max(0, k.end - this.host.now());
      const set = this.host.setTimer ?? ((cb, t) => void setTimeout(cb, t));
      set(() => {
        if (this.marks.get(k.id) !== k) return;
        this.expireMarks();
        if (this.marks.get(k.id) === k) this.lingerTimer(k);
      }, ms + 1);
    }
    /** Marks still blinking (the ticker runs only for them). */
    blinking() {
      for (const k of this.marks.values()) if (!k.lingering) return true;
      return false;
    }
    startMarkLoop() {
      if (this.markLoop || !this.blinking() || !this.visible) return;
      this.markLoop = true;
      this.host.requestFrame(this.onMarkFrame);
    }
    onMarkFrame = () => {
      this.markLoop = false;
      if (this.marks.size === 0 || !this.visible) return;
      this.expireMarks();
      if (!this.blinking()) return;
      const now = this.host.now();
      if (now - this.lastMarkTick >= MARK_TICK_MS) {
        this.lastMarkTick = now;
        this.markTicks++;
        this.renderer?.setScene(this.scene());
        this.requestRender();
      }
      this.startMarkLoop();
    };
    /** Live marks (tests). */
    get liveMarks() {
      return this.marks.size;
    }
    postStatus() {
      const s = this.tracker.status;
      const key = `${s.located}|${s.room}|${s.how}`;
      if (key === this.lastStatus) return;
      this.lastStatus = key;
      this.host.post({ t: "status", located: s.located, room: s.room, how: s.how });
    }
    /** Loads the stored ids of the current map (when persisting). */
    loadIds() {
      const hash = this.tracker.mapHash;
      const store = this.host.ids;
      if (!this.persistIds || !store || hash === "") return;
      store.load(hash).then(
        (ids2) => {
          if (this.tracker.addLearned(hash, ids2)) {
            this.renderer?.setScene(this.scene());
            this.requestRender();
          }
        },
        () => {
        }
      );
    }
    /** Draws once in the next frame (coalesced; skipped while hidden). */
    requestRender() {
      if (this.scheduled || !this.renderer || !this.visible) return;
      this.scheduled = true;
      this.host.requestFrame(() => {
        this.scheduled = false;
        if (!this.renderer || !this.canvas || !this.visible || this.lost) return;
        try {
          this.renderer.render(this.view);
          this.frames++;
          const bitmap3 = this.canvas.transferToImageBitmap();
          this.host.post({ t: "frame", bitmap: bitmap3 }, [bitmap3]);
          const tc = this.renderer.tokenCounts;
          if (tc && this.tokenState) {
            const l = this.lastTokens;
            if (l[0] !== tc.tokens || l[1] !== tc.plus || l[2] !== tc.arcs || l[3] !== tc.hp) {
              l[0] = tc.tokens;
              l[1] = tc.plus;
              l[2] = tc.arcs;
              l[3] = tc.hp;
              this.host.post({ t: "tokensDrawn", tokens: tc.tokens, plus: tc.plus, arcs: tc.arcs, hp: tc.hp });
            }
          }
          const d = this.drawnPending;
          if (d && this.map && this.renderer.complete !== false) {
            this.drawnPending = null;
            this.host.post({ t: "drawn", req: d.req, ms: Math.round(this.host.now() - d.t0) });
          }
          if (this.assetsPending && this.renderer.complete !== false) {
            this.assetsPending = false;
            this.host.post({ t: "tilesDrawn" });
          }
        } catch (err) {
          this.host.post({ t: "error", stage: "render", message: err instanceof Error ? err.message : String(err) });
        }
      });
    }
  };

  // native/core/map3d/gl.ts
  var Program = class {
    constructor(gl, name, vs, fs) {
      this.gl = gl;
      const make = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`3D map, ${name}: ${gl.getShaderInfoLog(s) ?? "?"}`);
        return s;
      };
      const p = this.p = gl.createProgram();
      gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`3D map, ${name}: ${gl.getProgramInfoLog(p) ?? "?"}`);
    }
    gl;
    p;
    at = /* @__PURE__ */ new Map();
    /** The place of a uniform (looked up once); null: the program has none such, which is no fault. */
    u(name) {
      let l = this.at.get(name);
      if (l === void 0) this.at.set(name, l = this.gl.getUniformLocation(this.p, name));
      return l;
    }
    use() {
      this.gl.useProgram(this.p);
      return this;
    }
    /** One to four numbers. */
    set(name, ...v) {
      const u = this.u(name);
      if (u === null) return this;
      const { gl } = this;
      if (v.length === 1) gl.uniform1f(u, v[0]);
      else if (v.length === 2) gl.uniform2f(u, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(u, v[0], v[1], v[2]);
      else gl.uniform4f(u, v[0], v[1], v[2], v[3]);
      return this;
    }
    int(name, v) {
      const u = this.u(name);
      if (u !== null) this.gl.uniform1i(u, v);
      return this;
    }
    mat4(name, m) {
      const u = this.u(name);
      if (u !== null) this.gl.uniformMatrix4fv(u, false, m);
      return this;
    }
    /** A texture in a unit. */
    tex(name, unit, tex, target = this.gl.TEXTURE_2D) {
      const { gl } = this;
      const u = this.u(name);
      if (u === null) return this;
      gl.uniform1i(u, unit);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(target, tex);
      return this;
    }
    dispose() {
      this.gl.deleteProgram(this.p);
    }
  };
  var strideOf = (l) => l.reduce((n, a) => n + a[1], 0);
  var Mesh = class {
    constructor(gl, layout, data, index = null, each = null) {
      this.gl = gl;
      this.layout = layout;
      this.each = each;
      this.vao = gl.createVertexArray();
      this.vbo = gl.createBuffer();
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      this.point(layout, 0, 0);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      this.count = data.length / strideOf(layout);
      if (index) {
        this.ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
        this.count = index.length;
        this.wide = index instanceof Uint32Array;
      }
      if (each) {
        this.inst = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
        this.point(each, 1, 0);
      }
      gl.bindVertexArray(null);
    }
    gl;
    layout;
    each;
    vao;
    vbo;
    ibo = null;
    inst = null;
    instBytes = 0;
    count = 0;
    instances = 0;
    wide = false;
    point(layout, divisor, first) {
      const { gl } = this;
      const stride = strideOf(layout) * 4;
      let off = first * stride;
      for (const [loc, n] of layout) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off);
        if (divisor) gl.vertexAttribDivisor(loc, divisor);
        off += n * 4;
      }
    }
    /** New vertices (without an index). */
    put(data) {
      const { gl } = this;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      this.count = data.length / strideOf(this.layout);
      return this;
    }
    /** The instances (kept until the next). */
    give(data) {
      const { gl } = this;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      this.instBytes = data.byteLength;
      this.instances = data.length / strideOf(this.each);
      return this;
    }
    /** All of it, or of the instances those from `first`. */
    draw(first = 0, n = this.instances) {
      const { gl } = this;
      if (!this.count || this.each && (n <= 0 || !this.instBytes)) return;
      gl.bindVertexArray(this.vao);
      if (this.each) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
        this.point(this.each, 1, first);
        if (this.ibo) gl.drawElementsInstanced(gl.TRIANGLES, this.count, this.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0, n);
        else gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, n);
      } else if (this.ibo) gl.drawElements(gl.TRIANGLES, this.count, this.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
      else gl.drawArrays(gl.TRIANGLES, 0, this.count);
      gl.bindVertexArray(null);
    }
    dispose() {
      const { gl } = this;
      gl.deleteVertexArray(this.vao);
      for (const b of [this.vbo, this.ibo, this.inst]) if (b) gl.deleteBuffer(b);
    }
  };
  function texture(gl, o) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, o.inner, o.w, o.h, 0, o.format, o.type, o.data);
    const f = o.filter ?? gl.LINEAR;
    if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }
  var Stage = class {
    constructor(gl, samples = 4) {
      this.gl = gl;
      this.samples = samples;
    }
    gl;
    samples;
    fbo = null;
    color = null;
    depth = null;
    flat = null;
    w = 0;
    h = 0;
    begin(w, h) {
      const { gl } = this;
      if (!this.fbo || w !== this.w || h !== this.h) {
        this.free();
        [this.w, this.h] = [w, h];
        this.fbo = gl.createFramebuffer();
        this.color = gl.createRenderbuffer();
        this.depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.color);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.color);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, w, h);
    }
    /** On to the map's picture (`null`), dot for dot; it is bound after. */
    end(w, h) {
      const { gl } = this;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
      if (w === this.w && h === this.h) {
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      } else {
        if (!this.flat) {
          const tex = texture(gl, { w: this.w, h: this.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
          const fbo = gl.createFramebuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
          this.flat = { fbo, tex };
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
        }
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fbo);
        gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.flat.fbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
    }
    free() {
      const { gl } = this;
      if (this.fbo) gl.deleteFramebuffer(this.fbo);
      if (this.color) gl.deleteRenderbuffer(this.color);
      if (this.depth) gl.deleteRenderbuffer(this.depth);
      if (this.flat) {
        gl.deleteFramebuffer(this.flat.fbo);
        gl.deleteTexture(this.flat.tex);
      }
      this.fbo = this.color = this.depth = this.flat = null;
    }
    dispose() {
      this.free();
    }
  };
  var Floats = class {
    a = new Float32Array(1024);
    n = 0;
    push(...v) {
      if (this.n + v.length > this.a.length) {
        const b = new Float32Array(Math.max(this.a.length * 2, this.n + v.length));
        b.set(this.a);
        this.a = b;
      }
      for (const x of v) this.a[this.n++] = x;
    }
    clear() {
      this.n = 0;
    }
    get data() {
      return this.a.subarray(0, this.n);
    }
  };

  // native/core/map3d/world.ts
  var T = {
    UNDEFINED: 0,
    INDOORS: 1,
    CITY: 2,
    FIELD: 3,
    FOREST: 4,
    HILLS: 5,
    MOUNTAINS: 6,
    SHALLOW: 7,
    WATER: 8,
    RAPIDS: 9,
    UNDERWATER: 10,
    ROAD: 11,
    BRUSH: 12,
    TUNNEL: 13,
    CAVERN: 14
  };
  var OUTSIDE = 0;
  var BUILDING = 1;
  var CAVE = 2;
  var SIDE = { WALL: 0, OPEN: 1, DOOR: 2, HIDDEN: 3, CLIMB: 4 };
  var NEXT = 8;
  var PAD = 24;
  var LAYER_STEP = 1.6;
  var WISH = [
    [0.4, 0.05],
    // undefined
    [0.4, 0.03],
    // indoors
    [0.45, 0.5],
    // city
    [0.3, 0.35],
    // field
    [0.6, 0.3],
    // forest
    [1.9, 0.5],
    // hills
    [4.6, 0.5],
    // mountains
    [-0.15, 1],
    // shallow
    [-0.35, 1.2],
    // water
    [-0.2, 1],
    // rapids
    [-0.5, 1],
    // underwater
    [0.35, 0.06],
    // road: follows the land
    [0.45, 0.35],
    // brush
    [1.3, 0.04],
    // tunnel
    [1.5, 0.05]
    // cavern
  ];
  var PULL = 2.6;
  var SWEEPS = 14;
  var wet = (t) => t >= T.SHALLOW && t <= T.UNDERWATER;
  function buildWorld(map) {
    const b = map.bounds;
    const x0 = b.minX - PAD;
    const y0 = b.minY - PAD;
    const w = b.maxX - b.minX + 1 + 2 * PAD;
    const h = b.maxY - b.minY + 1 + 2 * PAD;
    const n = map.roomCount;
    const size = w * h;
    const room = new Int32Array(size).fill(-1);
    for (let r = 0; r < n; r++) {
      if (map.z[r] !== 0) continue;
      const c = (map.y[r] - y0) * w + map.x[r] - x0;
      if (room[c] === -1) room[c] = r;
    }
    const inside = insides(map, room, x0, y0, w);
    const [island, islands] = islandsOf(map, inside, room, x0, y0, w);
    const { kind, dist, wild } = spread({ map, room, inside, island, islands, w, h });
    const cell = heights(map, room, kind, wild, inside, x0, y0, w, h);
    const cw = w + 1;
    const corner = new Float32Array(cw * (h + 1));
    let top = -Infinity;
    let bottom = Infinity;
    for (let j = 0; j <= h; j++) {
      const a = Math.max(0, j - 1) * w;
      const d = Math.min(h - 1, j) * w;
      for (let i = 0; i <= w; i++) {
        const l = Math.max(0, i - 1);
        const m = Math.min(w - 1, i);
        const v = (cell[a + l] + cell[a + m] + cell[d + l] + cell[d + m]) / 4;
        corner[j * cw + i] = v;
        if (v > top) top = v;
        if (v < bottom) bottom = v;
      }
    }
    const world = { map, x0, y0, w, h, room, kind, dist, corner, top, bottom, inside, island, islands, floor: new Float32Array(n), ...sides(map, room, x0, y0, w, h) };
    for (let r = 0; r < n; r++) world.floor[r] = heightAt(world, map.x[r] + 0.5, map.y[r] + 0.5) + map.z[r] * LAYER_STEP;
    return world;
  }
  var WORLDS = /* @__PURE__ */ new WeakMap();
  function worldOf(map) {
    let w = WORLDS.get(map);
    if (!w) WORLDS.set(map, w = buildWorld(map));
    return w;
  }
  function heightAt(o, x, y) {
    const u = Math.min(o.w, Math.max(0, x - o.x0));
    const v = Math.min(o.h, Math.max(0, y - o.y0));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const cw = o.w + 1;
    let sum = 0;
    for (let q = -1; q <= 2; q++) {
      const row = Math.min(o.h, Math.max(0, j + q)) * cw;
      let s = 0;
      for (let p = -1; p <= 2; p++) s += spline(p, u - i) * o.corner[row + Math.min(o.w, Math.max(0, i + p))];
      sum += s * spline(q, v - j);
    }
    return sum;
  }
  function spline(k, f) {
    const g = 1 - f;
    if (k === -1) return g * g * g / 6;
    if (k === 0) return (3 * f * f * f - 6 * f * f + 4) / 6;
    if (k === 1) return (3 * g * g * g - 6 * g * g + 4) / 6;
    return f * f * f / 6;
  }
  function roomOn(o, x, y, layer) {
    const i = Math.floor(x) - o.x0;
    const j = Math.floor(y) - o.y0;
    if (i < 0 || j < 0 || i >= o.w || j >= o.h) return -1;
    if (layer === 0) return o.room[j * o.w + i];
    let rooms = LAYERS.get(o);
    if (!rooms) {
      LAYERS.set(o, rooms = /* @__PURE__ */ new Map());
      for (let r = 0; r < o.map.roomCount; r++) if (o.map.z[r] !== 0) rooms.set(`${o.map.x[r]},${o.map.y[r]},${o.map.z[r]}`, r);
    }
    return rooms.get(`${Math.floor(x)},${Math.floor(y)},${layer}`) ?? -1;
  }
  var LAYERS = /* @__PURE__ */ new WeakMap();
  var DX = [0, 0, 1, -1];
  var DY = [1, -1, 0, 0];
  function insides(map, room, x0, y0, w) {
    const n = map.roomCount;
    const out = new Uint8Array(n);
    for (let r = 0; r < n; r++) {
      const t = map.terrain[r];
      out[r] = t === T.INDOORS ? BUILDING : t === T.TUNNEL || t === T.CAVERN || t === T.UNDERWATER ? CAVE : OUTSIDE;
    }
    const seen = new Uint8Array(n);
    const own = [];
    for (let s = 0; s < n; s++) {
      if (seen[s] || out[s] !== OUTSIDE) continue;
      own.length = 0;
      own.push(s);
      seen[s] = 1;
      let caves = 0;
      let dry = 0;
      for (let q = 0; q < own.length; q++) {
        const r = own[q];
        if (!wet(map.terrain[r])) dry++;
        for (let k = map.outStart[r * DIR_COUNT]; k < map.outStart[r * DIR_COUNT + 6]; k++) {
          const to = map.outTo[k];
          if (out[to] === CAVE) caves++;
          else if (out[to] === OUTSIDE && !seen[to]) {
            seen[to] = 1;
            own.push(to);
          }
        }
      }
      if (caves > 0 && own.length <= 40 && (dry === 0 || caves >= own.length)) for (const r of own) out[r] = CAVE;
    }
    return out;
  }
  function islandsOf(map, inside, room, x0, y0, w) {
    const n = map.roomCount;
    const island = new Int32Array(n).fill(-1);
    const list = [];
    const high = /* @__PURE__ */ new Map();
    for (let r = 0; r < n; r++) if (map.z[r] !== 0) high.set(`${map.x[r]},${map.y[r]},${map.z[r]}`, r);
    const q = [];
    for (let s = 0; s < n; s++) {
      if (island[s] !== -1) continue;
      const id = list.length;
      const o = { room: s, count: 0, inside: 0, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      const kinds = [0, 0, 0];
      q.length = 0;
      q.push(s);
      island[s] = id;
      for (let k = 0; k < q.length; k++) {
        const r = q[k];
        const [x, y, z] = [map.x[r], map.y[r], map.z[r]];
        o.count++;
        kinds[inside[r]]++;
        o.minX = Math.min(o.minX, x);
        o.maxX = Math.max(o.maxX, x);
        o.minY = Math.min(o.minY, y);
        o.maxY = Math.max(o.maxY, y);
        for (let d = 0; d < 4; d++) {
          const to = z === 0 ? room[(y + DY[d] - y0) * w + x + DX[d] - x0] ?? -1 : high.get(`${x + DX[d]},${y + DY[d]},${z}`) ?? -1;
          if (to >= 0 && island[to] === -1) {
            island[to] = id;
            q.push(to);
          }
        }
      }
      o.inside = kinds.indexOf(Math.max(...kinds));
      list.push(o);
    }
    return [island, list];
  }
  var LAND = [T.FIELD, T.BRUSH, T.FOREST, T.HILLS, T.MOUNTAINS];
  var LAND_Z = [0.3, 0.45, 0.6, 2.1, 6];
  var DEEP = 90;
  function spread(o) {
    const { map, room, inside, w, h } = o;
    const size = w * h;
    const dist = new Float32Array(size);
    const kind = new Uint8Array(size);
    const N = LAND.length;
    let at = new Float32Array(size * (N + 1));
    for (let c = 0; c < size; c++) {
      const r = room[c];
      dist[c] = r < 0 ? 1e6 : 0;
      if (r < 0) continue;
      const t = map.terrain[r];
      kind[c] = t;
      let k = -1;
      let much = 1;
      if (inside[r] === CAVE) {
        const deep = o.islands[o.island[r]].count >= DEEP;
        k = deep ? 4 : 3;
        much = deep ? 1 : 0.25;
      } else if (t === T.INDOORS || t === T.CITY || wet(t) || t === T.ROAD) {
        k = 0;
        much = 0.15;
      } else k = LAND.indexOf(t);
      if (k < 0) continue;
      at[c * (N + 1) + k] = much;
      at[c * (N + 1) + N] = much;
    }
    const pass = (from, to, step) => {
      for (let c = from; c !== to; c += step) {
        let m = dist[c];
        if (m === 0) continue;
        const a = c - step;
        const b = c - step * w;
        if (a >= 0 && a < size) m = Math.min(m, dist[a] + 1);
        if (b >= 0 && b < size) m = Math.min(m, dist[b] + 1);
        if (b - step >= 0 && b - step < size) m = Math.min(m, dist[b - step] + 1.4);
        if (b + step >= 0 && b + step < size) m = Math.min(m, dist[b + step] + 1.4);
        dist[c] = m;
      }
    };
    pass(0, size, 1);
    pass(size - 1, -1, -1);
    const S = N + 1;
    const levels = [{ a: at, w, h }];
    while (levels.at(-1).w > 2 || levels.at(-1).h > 2) {
      const f = levels.at(-1);
      const [cw, ch] = [f.w + 1 >> 1, f.h + 1 >> 1];
      const a = new Float32Array(cw * ch * S);
      for (let j = 0; j < f.h; j++) {
        for (let i = 0; i < f.w; i++) {
          const p = (j * f.w + i) * S;
          const q = ((j >> 1) * cw + (i >> 1)) * S;
          for (let k = 0; k < S; k++) a[q + k] = a[q + k] + f.a[p + k];
        }
      }
      for (let q = 0; q < a.length; q += S) {
        const m = a[q + N];
        if (m > 1) for (let k = 0; k < S; k++) a[q + k] = a[q + k] / m;
      }
      levels.push({ a, w: cw, h: ch });
    }
    const mix4 = new Float32Array(S);
    for (let l = levels.length - 2; l >= 0; l--) {
      const f = levels[l];
      const g = levels[l + 1];
      for (let j = 0; j < f.h; j++) {
        const v = (j - 0.5) / 2;
        const j0 = Math.max(0, Math.floor(v));
        const j1 = Math.min(g.h - 1, j0 + 1);
        const fy = Math.min(1, Math.max(0, v - j0));
        for (let i = 0; i < f.w; i++) {
          const p = (j * f.w + i) * S;
          const own = f.a[p + N];
          if (own >= 1) continue;
          const u = (i - 0.5) / 2;
          const i0 = Math.max(0, Math.floor(u));
          const i1 = Math.min(g.w - 1, i0 + 1);
          const fx = Math.min(1, Math.max(0, u - i0));
          let m = 0;
          for (let k = 0; k < S; k++) {
            const top = g.a[(j0 * g.w + i0) * S + k] * (1 - fx) + g.a[(j0 * g.w + i1) * S + k] * fx;
            const low = g.a[(j1 * g.w + i0) * S + k] * (1 - fx) + g.a[(j1 * g.w + i1) * S + k] * fx;
            m = mix4[k] = top * (1 - fy) + low * fy;
          }
          if (m <= 0) continue;
          const add2 = (1 - own) / m;
          for (let k = 0; k < S; k++) f.a[p + k] = f.a[p + k] + mix4[k] * add2;
        }
      }
    }
    at = levels[0].a;
    const wild = new Float32Array(size);
    for (let c = 0; c < size; c++) {
      if (room[c] >= 0) continue;
      const p = c * S;
      const x = c % w;
      const y = c / w | 0;
      let best = -1;
      let z = 0;
      for (let k = 0; k < N; k++) {
        const m = at[p + k];
        z += m * LAND_Z[k];
        const v = m + 0.16 * wave(x * 0.21 + k * 17.3, y * 0.21 - k * 9.1) + 0.08 * wave(x * 0.63 - k * 5.7, y * 0.63 + k * 3.3);
        if (m > 0.02 && v > best) {
          best = v;
          kind[c] = LAND[k];
        }
      }
      if (best < 0) kind[c] = T.FIELD;
      wild[c] = z;
    }
    return { kind, dist, wild };
  }
  function wave(x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const f = x - i;
    const g = y - j;
    const h = (a, b) => {
      let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
      n = Math.imul(n ^ n >>> 13, 1274126177);
      return ((n ^ n >>> 16) >>> 0) / 2147483648 - 1;
    };
    const u = f * f * (3 - 2 * f);
    const v = g * g * (3 - 2 * g);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  }
  function heights(map, room, kind, wild, inside, x0, y0, w, h) {
    const size = w * h;
    const wish = new Float32Array(size);
    const much = new Float32Array(size);
    const kx = new Float32Array(size).fill(PULL);
    const ky = new Float32Array(size).fill(PULL);
    const run = (c) => room[c] < 0 ? 0 : wet(kind[c]) ? 2 : kind[c] === T.ROAD ? 1 : 0;
    for (let c = 0; c < size; c++) {
      const r = room[c];
      if (r >= 0) {
        const t = inside[r] === CAVE ? T.CAVERN : kind[c];
        [wish[c], much[c]] = WISH[t];
        const f = run(c);
        if (f && run(c - 1) === f) kx[c] = PULL * 4;
        if (f && run(c - w) === f) ky[c] = PULL * 4;
      } else {
        wish[c] = wild[c];
        much[c] = 0.2;
      }
    }
    const sx = new Float32Array(size);
    const sy = new Float32Array(size);
    for (let r = 0; r < map.roomCount; r++) {
      if (map.z[r] !== 0) continue;
      for (const d of [4, 5]) {
        const s = r * DIR_COUNT + d;
        for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) {
          const to = map.outTo[k];
          const dx = map.x[to] - map.x[r];
          const dy = map.y[to] - map.y[r];
          if (map.z[to] !== 0 || Math.abs(dx) + Math.abs(dy) !== 1) continue;
          const c = (map.y[r] - y0) * w + map.x[r] - x0;
          const up = d === 4 ? 0.5 : -0.5;
          if (dx === 1) sx[c + 1] = up;
          else if (dx === -1) sx[c] = -up;
          else if (dy === 1) sy[c + w] = up;
          else sy[c] = -up;
        }
      }
    }
    const z = coarse(wish, much, w, h);
    for (let s = 0; s < SWEEPS; s++) {
      const back = (s & 1) === 1;
      for (let q = w + 1; q < size - w - 1; q++) {
        const c = back ? size - 1 - q : q;
        const a = kx[c];
        const b = kx[c + 1];
        const d = ky[c];
        const e = ky[c + w];
        const sum = wish[c] * much[c] + (z[c - 1] + sx[c]) * a + (z[c + 1] - sx[c + 1]) * b + (z[c - w] + sy[c]) * d + (z[c + w] - sy[c + w]) * e;
        z[c] = z[c] + 1.4 * (sum / (much[c] + a + b + d + e) - z[c]);
      }
    }
    return z;
  }
  function coarse(wish, much, w, h) {
    const F = 4;
    const cw = Math.ceil(w / F);
    const ch = Math.ceil(h / F);
    const a = new Float32Array(cw * ch);
    const m = new Float32Array(cw * ch);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const c = j * w + i;
        const q = (j / F | 0) * cw + (i / F | 0);
        a[q] = a[q] + wish[c] * much[c];
        m[q] = m[q] + much[c];
      }
    }
    const z = new Float32Array(cw * ch);
    for (let q = 0; q < z.length; q++) z[q] = a[q] / m[q];
    for (let s = 0; s < 24; s++) {
      for (let j = 0; j < ch; j++) {
        for (let i = 0; i < cw; i++) {
          const q = j * cw + i;
          const n = z[j * cw + Math.max(0, i - 1)] + z[j * cw + Math.min(cw - 1, i + 1)] + z[Math.max(0, j - 1) * cw + i] + z[Math.min(ch - 1, j + 1) * cw + i];
          z[q] = (a[q] + n * PULL) / (m[q] + 4 * PULL);
        }
      }
    }
    const out = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      const v = Math.min(ch - 1, Math.max(0, (j + 0.5) / F - 0.5));
      const j0 = Math.floor(v);
      const j1 = Math.min(ch - 1, j0 + 1);
      for (let i = 0; i < w; i++) {
        const u = Math.min(cw - 1, Math.max(0, (i + 0.5) / F - 0.5));
        const i0 = Math.floor(u);
        const i1 = Math.min(cw - 1, i0 + 1);
        out[j * w + i] = (z[j0 * cw + i0] * (1 - u + i0) + z[j0 * cw + i1] * (u - i0)) * (1 - v + j0) + (z[j1 * cw + i0] * (1 - u + i0) + z[j1 * cw + i1] * (u - i0)) * (v - j0);
      }
    }
    return out;
  }
  function sides(map, room, x0, y0, w, h) {
    const n = map.roomCount;
    const side = new Uint8Array(n * 4);
    const from = [];
    const to = [];
    const dir = [];
    const back = [];
    const pair = /* @__PURE__ */ new Map();
    for (let r = 0; r < n; r++) {
      for (let d = 0; d < 6; d++) {
        const s = r * DIR_COUNT + d;
        const f = map.exitFlags[s];
        let next = false;
        for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) {
          const q = map.outTo[k];
          if (d < 4 && map.z[q] === map.z[r] && map.x[q] === map.x[r] + DX[d] && map.y[q] === map.y[r] + DY[d]) {
            next = true;
            continue;
          }
          if (q === r) continue;
          const key = Math.min(q, r) * n + Math.max(q, r);
          const had = pair.get(key);
          if (had === void 0) {
            pair.set(key, from.length);
            from.push(r);
            to.push(q);
            dir.push(d);
            back.push(255);
          } else if (from[had] === q && back[had] === 255) back[had] = d;
        }
        if (d > 3) continue;
        const door = map.doorFlags[s];
        const what = !(f & EXIT_FLAG.EXIT) ? SIDE.WALL : f & EXIT_FLAG.DOOR ? door & DOOR_FLAG.HIDDEN ? SIDE.HIDDEN : SIDE.DOOR : f & EXIT_FLAG.CLIMB ? SIDE.CLIMB : SIDE.OPEN;
        side[r * 4 + d] = what | (next ? NEXT : 0);
      }
    }
    return { side, links: { count: from.length, from: Int32Array.from(from), to: Int32Array.from(to), dir: Uint8Array.from(dir), back: Uint8Array.from(back) } };
  }

  // native/core/fog/field.ts
  var NEAR = 0.4;
  var SHOWN = 0.8;
  var FAR = 6;
  var GLIDE = 0.3;
  function beside(map, room) {
    const out = [];
    for (let d = 0; d < 6; d++) {
      const s = room * DIR_COUNT + d;
      if (!(map.exitFlags[s] & EXIT_FLAG.EXIT)) continue;
      if (map.exitFlags[s] & EXIT_FLAG.DOOR && map.doorFlags[s] & DOOR_FLAG.HIDDEN) continue;
      for (let k = map.outStart[s]; k < map.outStart[s + 1]; k++) {
        const t = map.outTo[k];
        if (Math.abs(map.x[t] - map.x[room]) <= FAR && Math.abs(map.y[t] - map.y[room]) <= FAR) out.push(t);
      }
    }
    return out;
  }
  var Field = class {
    constructor(map, layer, level) {
      this.map = map;
      this.layer = layer;
      this.level = level;
      const b = map.bounds;
      this.x0 = b.minX - PAD;
      this.y0 = b.minY - PAD;
      this.w = b.maxX - b.minX + 1 + 2 * PAD;
      this.h = b.maxY - b.minY + 1 + 2 * PAD;
      const n = this.w * this.h;
      this.bytes = new Uint8Array(n);
      this.now = new Float32Array(n);
      this.to = new Float32Array(n);
      this.cells = this.lay();
      this.all();
    }
    map;
    layer;
    level;
    /** The same grid as the land's in 3D (map3d/world.ts): cell (i, j) covers [x0+i, x0+i+1] x [y0+j, y0+j+1]. */
    x0;
    y0;
    w;
    h;
    /** What is seen now, 0..255: j * w + i. */
    bytes;
    now;
    to;
    /** The rooms of a cell: those of the layer in view, else of another. */
    cells;
    going = /* @__PURE__ */ new Set();
    /** The cells changed since `taken`: x, y, w, h; null: none. */
    dirty = null;
    cell(r) {
      return (this.map.y[r] - this.y0) * this.w + this.map.x[r] - this.x0;
    }
    lay() {
      const { map } = this;
      const c = new Int32Array(this.w * this.h).fill(-1);
      for (let r = 0; r < map.roomCount; r++) {
        const at = this.cell(r);
        const had = c[at];
        if (had < 0 || map.z[r] === this.layer && map.z[had] !== this.layer) c[at] = r;
      }
      return c;
    }
    show(layer) {
      if (layer === this.layer) return;
      this.layer = layer;
      this.cells = this.lay();
      this.all();
    }
    /** What cell (x, y) is to be. */
    wish(x, y) {
      const { w, cells } = this;
      const r = cells[y * w + x];
      if (r >= 0) return this.level(r);
      let sum = 0;
      let all = 0.3;
      for (let j = -2; j <= 2; j++) {
        for (let i = -2; i <= 2; i++) {
          const q = cells[(y + j) * w + x + i];
          if (q === void 0 || q < 0) continue;
          const k = 1 / (i * i + j * j) ** 1.5;
          sum += k * this.level(q);
          all += k;
        }
      }
      return sum / all;
    }
    /** Everything anew, at once. */
    all() {
      const { w, h } = this;
      this.to.fill(0);
      for (let y = 2; y < h - 2; y++) {
        for (let x = 2; x < w - 2; x++) {
          const r = this.cells[y * w + x];
          if (r < 0 || this.level(r) === 0) continue;
          for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (this.to[(y + j) * w + x + i] === 0) this.to[(y + j) * w + x + i] = this.wish(x + i, y + j);
        }
      }
      this.now.set(this.to);
      for (let i = 0; i < this.now.length; i++) this.bytes[i] = Math.round(this.now[i] * 255);
      this.going.clear();
      this.dirty = [0, 0, w, h];
    }
    /** These rooms are seen otherwise than before: they and what is around them begin to glide. */
    changed(rooms) {
      for (const r of rooms) {
        const c = this.cell(r);
        const [x, y] = [c % this.w, Math.floor(c / this.w)];
        for (let j = -2; j <= 2; j++) {
          for (let i = -2; i <= 2; i++) {
            const at = c + j * this.w + i;
            this.to[at] = this.wish(x + i, y + j);
            if (this.to[at] !== this.now[at]) this.going.add(at);
          }
        }
      }
    }
    /** On for `dt` seconds; true: something still glides. */
    step(dt) {
      const k = 1 - Math.exp(-dt / GLIDE);
      for (const at of this.going) {
        const d = this.to[at] - this.now[at];
        if (Math.abs(d) < 4e-3) {
          this.now[at] = this.to[at];
          this.going.delete(at);
        } else this.now[at] = this.now[at] + d * k;
        this.bytes[at] = Math.round(this.now[at] * 255);
        const [x, y] = [at % this.w, Math.floor(at / this.w)];
        const q = this.dirty;
        if (!q) this.dirty = [x, y, 1, 1];
        else {
          const [l, t] = [Math.min(q[0], x), Math.min(q[1], y)];
          this.dirty = [l, t, Math.max(q[0] + q[2], x + 1) - l, Math.max(q[1] + q[3], y + 1) - t];
        }
      }
      return this.going.size > 0;
    }
    /** The part changed since it was last asked for, row by row; null: none. */
    taken() {
      if (!this.dirty) return null;
      const [x, y, w, h] = this.dirty;
      this.dirty = null;
      const data = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) data.set(this.bytes.subarray((y + j) * this.w + x, (y + j) * this.w + x + w), j * w);
      return { x, y, w, h, data };
    }
    /** How clear it is at a point of the map now. */
    at(x, y) {
      const [i, j] = [Math.floor(x) - this.x0, Math.floor(y) - this.y0];
      return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.now[j * this.w + i];
    }
  };

  // native/core/fog/memory.ts
  var ROW = 14;
  function rowsOf(map, rooms) {
    const out = new Uint8Array(rooms.length * ROW);
    const v = new DataView(out.buffer);
    rooms.forEach((r, i) => {
      const at = i * ROW;
      v.setUint32(at, map.serverId[r], true);
      v.setUint32(at + 4, nameDescHash(map.names[r], map.descs[r]), true);
      v.setInt16(at + 8, map.x[r], true);
      v.setInt16(at + 10, map.y[r], true);
      v.setInt16(at + 12, map.z[r], true);
    });
    return out;
  }
  function roomsOf(map, rows) {
    const out = /* @__PURE__ */ new Set();
    const v = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    const moved = /* @__PURE__ */ new Map();
    const doubt = [];
    let sure = 0;
    for (let at = 0; at + ROW <= rows.byteLength; at += ROW) {
      const id = v.getUint32(at, true);
      const [x, y, z] = [v.getInt16(at + 8, true), v.getInt16(at + 10, true), v.getInt16(at + 12, true)];
      const r = id ? map.byServerId.get(id) : void 0;
      const alike = r !== void 0 ? [r] : (map.byNameDesc.get(v.getUint32(at + 4, true)) ?? []).filter((q) => !id || !map.serverId[q] || map.serverId[q] === id);
      if (alike.length !== 1) {
        doubt.push({ x, y, z, alike });
        continue;
      }
      const one = alike[0];
      out.add(one);
      sure++;
      const by2 = `${map.x[one] - x},${map.y[one] - y}`;
      moved.set(by2, (moved.get(by2) ?? 0) + 1);
    }
    if (!doubt.length) return out;
    const [by, n] = [...moved].reduce((a, b) => b[1] > a[1] ? b : a, ["0,0", 0]);
    const [dx, dy] = by.split(",").map(Number);
    const places = /* @__PURE__ */ new Map();
    if (n > sure * 0.9 && doubt.some((d) => !d.alike.length)) for (let r = 0; r < map.roomCount; r++) places.set(`${map.x[r]},${map.y[r]},${map.z[r]}`, r);
    for (const d of doubt) {
      let r = places.get(`${d.x + dx},${d.y + dy},${d.z}`) ?? -1;
      let best = Infinity;
      for (const q of d.alike) {
        const far = Math.abs(map.x[q] - d.x - dx) + Math.abs(map.y[q] - d.y - dy) + 50 * Math.abs(map.z[q] - d.z);
        if (far < best) [best, r] = [far, q];
      }
      if (r >= 0) out.add(r);
    }
    return out;
  }

  // native/core/fog/veil.ts
  var MOMENTS = 4;
  var FULL = (
    /* glsl */
    `#version 300 es
layout(location = 0) in vec2 aAt;
void main() { gl_Position = vec4(aAt, 0.0, 1.0); }`
  );
  var CLOUDS = 512;
  var CLOUD_FS = (
    /* glsl */
    `#version 300 es
precision highp float;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grad(vec2 c, vec2 d, float n, float seed) {
  float a = 6.2831853 * hash(mod(c, n) + seed);
  return dot(vec2(cos(a), sin(a)), d);
}
float noise(vec2 p, float n, float seed) {
  p *= n;
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(grad(i, f, n, seed), grad(i + vec2(1, 0), f - vec2(1, 0), n, seed), u.x),
    mix(grad(i + vec2(0, 1), f - vec2(0, 1), n, seed), grad(i + 1.0, f - 1.0, n, seed), u.x), u.y);
}
float sum(vec2 p, float n, float seed, bool ridge) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    float v = noise(p, n, seed + float(i) * 7.0) * 1.5;
    s += a * (ridge ? 1.0 - 2.0 * abs(v) : v);
    a *= 0.5;
    n *= 2.0;
  }
  return s;
}
void main() {
  vec2 p = gl_FragCoord.xy / ${CLOUDS}.0;
  vec2 bend = vec2(sum(p, 3.0, 40.0, false), sum(p, 3.0, 60.0, false));
  float a = sum(p + bend * 0.12, 3.0, 1.0, false);
  float b = sum(p + bend * 0.16, 4.0, 90.0, false);
  float c = sum(p + bend * 0.1, 4.0, 150.0, true);
  o = vec4(0.5 + 0.8 * a, 0.5 + 0.8 * b, 0.35 + 0.65 * c, 1.0);
}`
  );
  var COMMON = (
    /* glsl */
    `#version 300 es
precision highp float;
uniform highp sampler2D uFog;
uniform highp sampler2D uCloud;
uniform vec4 uGrid;     // x0, y0, w, h
uniform vec4 uAt;       // the middle of the picture on the map, half its size in dots
uniform vec4 uScale;    // dots a room, rooms a cloud picture, how far to the next size, dots a CSS px
uniform float uTime, uLift, uWide;
uniform vec3 uBack;
uniform vec4 uMoment0, uMoment1, uMoment2, uMoment3; // x, y, how long since, 1: there is one
out vec4 o;

// The field, smooth (a cubic B-spline by four samples of the card's own).
float smoothed(vec2 p, float level) {
  vec2 size = vec2(textureSize(uFog, int(level)));
  vec2 u = (p - uGrid.xy) / uGrid.zw * size - 0.5;
  vec2 i = floor(u), f = u - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 s = (i - 0.5 + w1 / a) / size, t = (i + 1.5 + w3 / b) / size;
  vec4 v = vec4(textureLod(uFog, s, level).r, textureLod(uFog, vec2(t.x, s.y), level).r, textureLod(uFog, vec2(s.x, t.y), level).r, textureLod(uFog, t, level).r);
  return mix(mix(v.x, v.y, b.x), mix(v.z, v.w, b.x), b.y);
}
float seen(vec2 p) {
  // Between the blended and the plain one: round, but a room that is seen is seen whole.
  float v = mix(smoothed(p, 0.0), textureLod(uFog, (p - uGrid.xy) / uGrid.zw, 0.0).r, 0.45);
  // From afar a thin haze lies around what is seen: islands of light.
  float i = floor(uWide), f = uWide - i;
  return max(v, mix(smoothed(p, i), smoothed(p, i + 1.0), f) * 1.3 * min(1.0, uWide));
}
vec4 cloud(vec2 p, vec2 off) {
  return mix(texture(uCloud, p / uScale.y + off), texture(uCloud, p / (uScale.y * 2.0) + off), uScale.z);
}
// Light that runs out from a room just entered, over the fog's edge; and how the fog is pushed.
vec3 moment(vec2 p, vec4 m) {
  vec2 d = p - m.xy;
  float l = length(d), r = 0.4 + 3.4 * (1.0 - (1.0 - m.z) * (1.0 - m.z));
  float a = m.w * exp(-(l - r) * (l - r) * 1.6) * (1.0 - m.z) * (1.0 - m.z);
  return vec3(d / max(l, 0.2) * a, a);
}
vec3 moments(vec2 p) { return moment(p, uMoment0) + moment(p, uMoment1) + moment(p, uMoment2) + moment(p, uMoment3); }
// The fog leaves as a whole (uLift 1: gone), first where it is thin.
float lifted(float v, float n) { return max(v, smoothstep(0.0, 1.0, uLift * 1.7 - 0.7 * n)); }
`
  );
  var MIST = `${COMMON}
// How much mist: x low, y the bank above it.
vec2 mist(vec2 p, vec3 m, out vec4 n, out vec4 q) {
  n = cloud(p - m.xy * 0.5, vec2(uTime * 0.0051, uTime * 0.0017));
  q = cloud(p * 1.7 - m.xy * 0.9, vec2(0.37 - uTime * 0.0032, 0.11 + uTime * 0.0046));
  float k = 1.0 - lifted(seen(p), n.r);
  float loose = min(1.0, 4.2 * k * (1.0 - k));
  float low = smoothstep(0.38, 0.88, k + ((n.r - 0.5) * 0.95 + (q.b - 0.5) * 0.22) * loose);
  float high = smoothstep(0.62, 1.04, k + (q.g - 0.5) * 0.9 * loose);
  return vec2(low, high);
}
void main() {
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  vec3 m = moments(p);
  vec4 n, q, n2, q2;
  vec2 f = mist(p, m, n, q);
  // What stands between here and the light, up to the left: a shadow on the land, and the bank's own form.
  vec2 up = vec2(-0.6, 0.8) * uScale.w / uScale.x;
  vec2 g = mist(p + up * 16.0, m, n2, q2);
  float a = 1.0 - (1.0 - f.x) * (1.0 - f.y);
  float shade = g.x * (0.35 + 0.65 * g.y) * (1.0 - a) * 0.5;
  float high = f.x * 0.35 + f.y * (0.55 + 0.75 * (q.g - 0.4)) + 0.3 * n.r;
  float next = g.x * 0.35 + g.y * (0.55 + 0.75 * (q2.g - 0.4)) + 0.3 * n2.r;
  float lit = clamp(0.36 + (high - next) * 1.25 + (q.b - 0.45) * 0.12 + (n.r - 0.5) * 0.7, 0.0, 1.0);
  float light = dot(uBack, vec3(0.3, 0.6, 0.1));
  vec3 dark = mix(vec3(0.058, 0.068, 0.082), vec3(0.6, 0.62, 0.63), smoothstep(0.35, 0.7, light));
  vec3 pale = mix(vec3(0.4, 0.44, 0.48), vec3(0.93, 0.93, 0.92), smoothstep(0.35, 0.7, light));
  // Deep in it is calm and dark; its edge is where the light falls.
  float deep = smoothstep(0.55, 1.0, f.y);
  vec3 c = mix(dark, pale, lit * lit * (3.0 - 2.0 * lit) * mix(1.0, 0.5, deep));
  c += vec3(1.0, 0.62, 0.26) * m.z * 0.55 * (0.4 + lit);
  float dither = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  o = vec4((c + dither) * a, a + shade * (1.0 - a));
}`;
  var INK = `${COMMON}
// Strokes across \`at\` (in strokes): every other one goes as the map is zoomed out. \`w\`: how much of the way is black.
float strokes(float at, float w, float dots) {
  float i = floor(at + 0.5), d = abs(at - i) * dots;
  float half_ = 0.5 * w * dots * (mod(i, 2.0) > 0.5 ? 1.0 - uScale.z : 1.0 + uScale.z * 0.6);
  return smoothstep(0.6, -0.6, d - half_) * step(0.15, half_);
}
void main() {
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  vec3 m = moments(p);
  vec4 n = cloud(p, vec2(0.0)), fine = cloud(p * 5.0, vec2(0.21));
  vec4 slow = cloud(p * 0.8, vec2(uTime * 0.0022, -uTime * 0.0013));
  float k = 1.0 - lifted(seen(p), n.r);
  float loose = min(1.0, 4.0 * k * (1.0 - k));
  float t = k + ((n.g - 0.5) * 0.42 + (slow.r - 0.5) * 0.3) * loose - m.z * 0.18;
  // The hand is not quite steady.
  float shake = (n.r - 0.5) * 2.6 + (fine.g - 0.5) * 0.3;
  float each = uScale.y / 150.0;
  float dots = each * uScale.x;
  float one = strokes((p.x + p.y) * 0.7071 / each + shake, smoothstep(0.3, 0.86, t + (fine.r - 0.5) * 0.16) * 1.05, dots);
  float two = strokes((p.x - p.y) * 0.7071 / each + shake * 0.8 + 0.3, smoothstep(0.52, 0.98, t + (fine.g - 0.5) * 0.16) * 0.8, dots);
  float wash = smoothstep(0.36, 0.72, t) * 0.62;
  float full = smoothstep(0.76, 0.9, t + (fine.b - 0.5) * 0.2);
  float a = 1.0 - (1.0 - max(one, two) * smoothstep(0.26, 0.4, t)) * (1.0 - wash) * (1.0 - full);
  // Black, with what the brush left in it; wet where it has just drawn back.
  float light = dot(uBack, vec3(0.3, 0.6, 0.1));
  vec3 c = mix(vec3(0.032, 0.034, 0.04), vec3(0.075, 0.078, 0.086), smoothstep(0.3, 0.8, slow.g * 0.7 + fine.r * 0.3) * full);
  c = mix(c, c + vec3(0.02, 0.016, 0.01), smoothstep(0.35, 0.7, light));
  c += vec3(1.0, 0.6, 0.24) * m.z * (0.5 + 0.5 * n.b) * 0.8;
  o = vec4(c * a, a);
}`;
  var Veil = class {
    constructor(gl) {
      this.gl = gl;
      this.quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 3, -1, -1, 3]));
    }
    gl;
    quad;
    cloud = null;
    programs = /* @__PURE__ */ new Map();
    /** The clouds, drawn once by the graphics card. `w`, `h`: the picture that was bound, and is again. */
    clouds(w, h) {
      if (this.cloud) return this.cloud;
      const { gl } = this;
      const t = this.cloud = texture(gl, { w: CLOUDS, h: CLOUDS, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null, repeat: true });
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.viewport(0, 0, CLOUDS, CLOUDS);
      gl.disable(gl.BLEND);
      const p = new Program(gl, "clouds", FULL, CLOUD_FS);
      p.use();
      this.quad.draw();
      p.dispose();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.viewport(0, 0, w, h);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return t;
    }
    /** Over the whole picture that is bound, `w` x `h` dots. `lift` 1: no fog at all. */
    draw(o) {
      const { gl } = this;
      const { field: f, view } = o;
      const cloud = this.clouds(o.w, o.h);
      let p = this.programs.get(o.look);
      if (!p) this.programs.set(o.look, p = new Program(gl, `fog, ${o.look}`, FULL, o.look === "ink" ? INK : MIST));
      const dots = pxPerRoom(view.zoom, view.layer) * o.dpr;
      const size = Math.log2(620 * o.dpr / dots);
      const whole = Math.floor(size);
      p.use().tex("uFog", 0, o.tex).tex("uCloud", 1, cloud);
      p.set("uGrid", f.x0, f.y0, f.w, f.h).set("uAt", view.x, view.y, o.w / 2, o.h / 2).set("uScale", dots, 2 ** whole, size - whole, o.dpr);
      p.set("uTime", o.time).set("uLift", o.lift).set("uWide", Math.min(4, Math.max(0, Math.log2(24 * o.dpr / dots)))).set("uBack", o.back[0], o.back[1], o.back[2]);
      for (let i = 0; i < MOMENTS; i++) {
        const m = o.moments[i];
        p.set(`uMoment${i}`, m?.x ?? 0, m?.y ?? 0, m?.age ?? 1, m ? 1 : 0);
      }
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.quad.draw();
      gl.activeTexture(gl.TEXTURE0);
    }
    dispose() {
      this.quad.dispose();
      for (const p of this.programs.values()) p.dispose();
      if (this.cloud) this.gl.deleteTexture(this.cloud);
    }
  };

  // native/core/fog/fog.ts
  var DRIFT = 5;
  var REST = 9;
  var DRIFT_MS = 80;
  var LIFT = 1.1;
  var MOMENT = 1.3;
  var EMPTY = new Uint8Array(0);
  var Fog = class {
    constructor(h) {
      this.h = h;
    }
    h;
    on = false;
    look = "mist";
    live = true;
    all = false;
    map = null;
    who = null;
    /** The last one that was somebody. */
    was = null;
    rows = EMPTY;
    /** By room: 1: been in, 2: beside one that has been, or known to MUME. */
    seen = new Uint8Array(0);
    count = 0;
    /** Been in before it was known who it is. */
    early = /* @__PURE__ */ new Set();
    /** Shown for a while: marks, the way, friends. */
    shown = /* @__PURE__ */ new Set();
    known = [];
    field = null;
    tex = null;
    veil = null;
    gl = null;
    lift = 1;
    time = 0;
    /** Seconds since something happened. */
    quiet = 0;
    last = 0;
    timer;
    moments = [];
    walker = new Tracker();
    viewed = "";
    back = [0, 0, 0];
    /** For checks: nothing glides, the clock stands. */
    still = false;
    // -------------------------------------------------------------- the memory
    take(m) {
      switch (m.t) {
        case "fog":
          [this.on, this.look, this.live, this.all] = [m.on, m.look, m.live, m.all];
          this.quiet = 0;
          return this.h.redraw();
        case "fogWho":
          if (m.who === null) return void (this.who = null);
          {
            const mine = m.who === this.was && !m.fresh ? [...this.seen.keys()].filter((r) => this.seen[r] === 1) : [];
            if (m.who !== this.was) this.known = [];
            this.was = this.who = m.who;
            this.rows = m.rows;
            this.read(mine);
          }
          this.visit([...this.early]);
          this.early.clear();
          return this.h.redraw();
        case "fogKnown":
          this.known.push(...m.ids);
          return this.beside(m.ids.flatMap((id) => this.map?.byServerId.get(id) ?? []));
        case "fogRun": {
          if (this.map && m.who === this.who) this.visit(this.walked(m.first, m.lines), false);
          return this.h.post({ t: "fogRead", n: m.n });
        }
      }
    }
    setMap(map) {
      this.map = map;
      this.field = null;
      this.early.clear();
      this.shown.clear();
      this.walker = new Tracker();
      this.read();
    }
    /** What the memory is on this map. */
    read(more2 = []) {
      const { map } = this;
      this.seen = new Uint8Array(map?.roomCount ?? 0);
      this.count = 0;
      this.field = null;
      if (!map) return;
      for (const r of /* @__PURE__ */ new Set([...roomsOf(map, this.rows), ...more2])) {
        this.seen[r] = 1;
        this.count++;
      }
      for (let r = 0; r < map.roomCount; r++) if (this.seen[r] === 1) {
        for (const q of beside(map, r)) if (!this.seen[q]) this.seen[q] = 2;
      }
      for (const id of this.known) {
        const r = map.byServerId.get(id);
        if (r !== void 0 && !this.seen[r]) this.seen[r] = 2;
      }
      if (this.who !== null) this.h.post({ t: "fogSeen", who: this.who, rows: EMPTY, count: this.count, of: map.roomCount });
    }
    /** The character stands in `room` (every one gone through, also while the map is hidden or the fog off). */
    here(room) {
      if (!this.live) return;
      this.quiet = 0;
      if (this.who === null) return void this.early.add(room);
      if (this.seen[room] !== 1) this.visit([room]);
    }
    visit(rooms, shine = true) {
      const { map } = this;
      if (!map || this.who === null) return;
      const fresh = rooms.filter((r2, i) => this.seen[r2] !== 1 && rooms.indexOf(r2) === i);
      if (!fresh.length) return;
      for (const r2 of fresh) this.seen[r2] = 1;
      this.count += fresh.length;
      const rows = rowsOf(map, fresh);
      const all = new Uint8Array(this.rows.length + rows.length);
      all.set(this.rows);
      all.set(rows, this.rows.length);
      this.rows = all;
      this.h.post({ t: "fogSeen", who: this.who, rows, count: this.count, of: map.roomCount });
      this.field?.changed(fresh);
      this.beside(fresh.flatMap((r2) => beside(map, r2)));
      if (!shine || !this.on) return;
      const r = fresh.at(-1);
      this.moments = [{ x: map.x[r] + 0.5, y: map.y[r] + 0.5, at: this.h.now() }, ...this.moments].slice(0, MOMENTS);
      this.h.redraw();
    }
    beside(rooms) {
      const fresh = rooms.filter((r) => !this.seen[r]);
      for (const r of fresh) this.seen[r] = 2;
      if (!fresh.length) return;
      this.field?.changed(fresh);
      this.h.redraw();
    }
    /** The rooms of a recorded walk, found as the tracker finds the player's. */
    walked(first, lines) {
      const { map, walker } = this;
      if (first || walker.mapHash !== this.h.hash()) walker.setMap(map, this.h.hash());
      const events = [];
      lines.forEach((l, seq2) => {
        const sp = l.indexOf(" ");
        try {
          const data = JSON.parse(l.slice(sp + 1));
          events.push({ k: "gmcp", pkg: l.slice(0, 1).toLowerCase() === "r" ? "Room.Info" : "Event.Moved", data, seq: seq2 });
        } catch {
        }
      });
      return [...new Set(walker.apply(events).infos.flatMap((i) => i.room ?? []))];
    }
    // ----------------------------------------------------------- what is shown
    /** 0 (never seen) .. 1. */
    level = (room) => {
      const s = this.seen[room];
      return s === 1 ? 1 : this.shown.has(room) ? SHOWN : s === 2 ? NEAR : 0;
    };
    /** The mouse is told nothing of this room. */
    hides(room) {
      return this.on && this.live && !this.all && this.seen[room] !== 1 && !this.shown.has(room);
    }
    setScene(s) {
      const { map } = this;
      if (!map) return;
      const now = /* @__PURE__ */ new Set();
      const add2 = (r) => {
        if (typeof r === "number" && r >= 0 && r < map.roomCount && this.seen[r] !== 1) now.add(r);
      };
      add2(s.room);
      s.path.forEach(add2);
      for (const m of s.members) add2(m.room);
      for (const m of s.marks ?? []) if (m.alpha > 0) m.rooms.forEach(add2);
      const more2 = s;
      more2.route?.rooms.forEach(add2);
      more2.pins?.forEach((p) => add2(p.room));
      add2(more2.spot?.room);
      const was = this.shown;
      const other = [...now].filter((r) => !was.has(r)).concat([...was].filter((r) => !now.has(r)));
      if (!other.length) return;
      this.shown = now;
      this.field?.changed(other);
    }
    setBackground(c) {
      this.back = c;
    }
    // --------------------------------------------------------------- a picture
    /** Whether there is any fog to draw; the frame's part of the work, once a frame. `gl`: where it is drawn. */
    begin(gl, view) {
      clearTimeout(this.timer);
      const now = this.h.now();
      const dt = this.still ? 9 : Math.min(0.1, Math.max(1e-3, (now - this.last) / 1e3));
      this.quiet += this.still ? 0 : Math.min(1, Math.max(0, (now - this.last) / 1e3));
      this.last = now;
      const to = this.on && this.live && !this.all ? 0 : 1;
      if (this.lift !== to) this.lift = to > this.lift ? Math.min(to, this.lift + dt / LIFT) : Math.max(to, this.lift - dt / LIFT);
      if (!this.map || this.lift >= 1) {
        this.free();
        return false;
      }
      this.gl = gl;
      this.field ??= new Field(this.map, view.layer, this.level);
      this.field.show(view.layer);
      const gliding = this.field.step(dt);
      const part = this.field.taken();
      if (part && !this.tex) this.tex = texture(gl, { w: this.field.w, h: this.field.h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data: this.field.bytes, mips: true });
      else if (part) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, part.x, part.y, part.w, part.h, gl.RED, gl.UNSIGNED_BYTE, part.data);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      const v = `${view.x},${view.y},${view.zoom}`;
      if (v !== this.viewed) this.quiet = Math.min(this.quiet, DRIFT * 0.6);
      this.viewed = v;
      const wind = this.still ? 0 : Math.min(1, Math.max(0, 1 - (this.quiet - DRIFT) / REST));
      this.time += dt * wind * wind;
      this.moments = this.moments.filter((m) => now - m.at < MOMENT * 1e3);
      if (gliding || this.moments.length || this.lift !== to) this.h.redraw();
      else if (wind > 0) this.timer = setTimeout(this.h.redraw, DRIFT_MS);
      return true;
    }
    /** Over the flat map. */
    draw(gl, view, w, h, dpr) {
      if (!this.begin(gl, view)) return;
      const now = this.h.now();
      (this.veil ??= new Veil(gl)).draw({
        look: this.look,
        tex: this.tex,
        field: this.field,
        view,
        w,
        h,
        dpr,
        time: this.time,
        back: this.back,
        lift: this.lift * this.lift * (3 - 2 * this.lift),
        moments: this.moments.map((m) => ({ x: m.x, y: m.y, age: (now - m.at) / (MOMENT * 1e3) }))
      });
    }
    /** For a look in 3D; null: there is none. */
    frame(gl, view) {
      if (!this.begin(gl, view)) return null;
      const { lift } = this;
      const f = this.field;
      return { tex: this.tex, grid: [f.x0, f.y0, f.w, f.h], lift, look: this.look, at: (x, y) => Math.max(lift, f.at(x, y)) };
    }
    free() {
      if (this.tex) this.gl?.deleteTexture(this.tex);
      this.veil?.dispose();
      this.tex = this.veil = this.field = null;
      this.moments = [];
    }
    dispose() {
      clearTimeout(this.timer);
      this.free();
    }
    /** So many rooms are in the memory (checks). */
    get remembered() {
      return this.rows.length / ROW;
    }
  };

  // native/core/map3d/drawing.ts
  var appDrawing = (svg, w, h) => {
    const [width, height, data] = host.drawing(svg, w, h);
    return { width, height, data: new Uint8Array(data) };
  };

  // native/core/map3d/light.ts
  var NOON = { sun: 0.4, day: 1, moon: 0, moonU: 0, weather: " ", fog: "", place: "unknown" };
  var mix = (a, b, t) => a + (b - a) * t;
  var mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  var ramp = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  function lightOf(s) {
    const up = s.sun >= 0;
    const u = up ? s.sun : s.moonU;
    const turn = mix(82, 278, u) + (u < 0.5 ? -1 : 1) * 14 * Math.sin(Math.PI * u);
    const az = turn * Math.PI / 180;
    const height = up ? mix(11, 47, Math.sin(Math.PI * u)) : mix(26, 46, Math.sin(Math.PI * u));
    const el = height * Math.PI / 180;
    const dir = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
    const cloud = s.weather === " " || s.weather === null ? 0 : s.weather === "~" ? 0.65 : s.weather === '"' ? 1 : 0.85;
    const fog2 = s.fog === "=" ? 1 : s.fog === "-" ? 0.55 : 0;
    const low = up ? 1 - ramp(0.02, 0.2, Math.min(u, 1 - u)) : 0;
    const high = mix3([2.65, 2.4, 2.02], [2.7, 1.42, 0.62], low);
    const dawn = up ? Math.max(0.35, s.day) : 0;
    const moon = 0.12 + 0.42 * s.moon;
    let sun = up ? [high[0] * dawn, high[1] * dawn, high[2] * dawn] : [0.55 * moon, 0.74 * moon, 1.15 * moon];
    const dim = 1 - 0.8 * cloud;
    sun = [sun[0] * dim, sun[1] * dim, sun[2] * dim];
    const day = s.day;
    let sky2 = mix3([0.05, 0.075, 0.14], mix3([0.44, 0.56, 0.78], [0.5, 0.42, 0.5], low), day);
    let ground = mix3([0.025, 0.028, 0.04], mix3([0.3, 0.26, 0.19], [0.3, 0.19, 0.14], low), day);
    const grey = 0.45 * cloud * day;
    sky2 = mix3(sky2, [0.6, 0.64, 0.7], grey);
    ground = mix3(ground, [0.27, 0.27, 0.27], grey);
    let mist = mix3([0.017, 0.022, 0.038], mix3([0.25, 0.33, 0.42], [0.4, 0.27, 0.23], low), day);
    mist = mix3(mist, mix3([0.03, 0.034, 0.045], [0.34, 0.37, 0.41], day), 0.7 * Math.max(cloud, fog2));
    const roofed = s.place === "cave" || s.place === "building";
    return {
      dir,
      sun,
      sky: sky2,
      ground,
      mist,
      haze: 1 + 1.2 * cloud * 0.5 + 3 * fog2,
      night: 1 - day,
      wet: s.weather === "'" ? 0.7 : s.weather === '"' ? 1 : 0,
      snow: s.weather === "*" ? 1 : 0,
      outside: roofed ? 0.35 : 1,
      lantern: Math.max(1 - day, roofed ? 0.9 : 0, 0.12),
      time: 0,
      fog: null
    };
  }
  var mistShown = (l) => l.mist.map((v) => {
    const c = v * 0.62;
    return Math.min(1, Math.max(0, c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14))) ** (1 / 2.2);
  });
  var KEYS = ["dir", "sun", "sky", "ground", "mist"];
  var NUMS = ["haze", "night", "wet", "snow", "outside", "lantern"];
  var LightNow = class {
    now = lightOf(NOON);
    to = lightOf(NOON);
    fresh = true;
    left = 0;
    set(s) {
      this.to = lightOf(s);
      this.left = 1.6;
      if (this.fresh) this.finish();
      this.fresh = false;
    }
    finish() {
      this.blend(1);
      this.left = 0;
    }
    blend(t) {
      for (const k of KEYS) this.now[k] = mix3(this.now[k], this.to[k], t);
      const d = this.now.dir;
      const l = Math.hypot(...d) || 1;
      this.now.dir = [d[0] / l, d[1] / l, d[2] / l];
      for (const k of NUMS) this.now[k] = mix(this.now[k], this.to[k], t);
    }
    /** On for `dt` seconds; true: it is still changing. */
    step(dt) {
      if (this.left <= 0) return false;
      this.left -= dt;
      if (this.left <= 0) this.finish();
      else this.blend(1 - Math.exp(-dt / 0.35));
      return this.left > 0;
    }
  };
  var FOG_UNIT = 7;
  function setLight(p, l, eye, you, middle) {
    p.set("uSunDir", ...l.dir).set("uSunCol", ...l.sun).set("uSkyCol", ...l.sky).set("uGroundCol", ...l.ground);
    p.set("uMist", ...l.mist, l.haze).set("uEye", eye.x, eye.y, eye.z, middle);
    p.set("uNow", l.night, l.wet, l.snow, l.time).set("uOutside", l.outside);
    p.tex("uFog", FOG_UNIT, l.fog?.tex ?? null).set("uFogGrid", ...l.fog?.grid ?? [0, 0, 0, 0]).set("uFogLift", l.fog?.lift ?? 1);
    p.set("uLantern", ...you ?? [0, 0, -99], you ? l.lantern : 0);
  }
  var LIGHT_GLSL = (
    /* glsl */
    `
uniform vec3 uSunDir, uSunCol, uSkyCol, uGroundCol;
uniform vec4 uMist;    // rgb, thickness of the air
uniform vec4 uEye;     // xyz, how far away what is looked at is
uniform vec4 uNow;     // night, wet, snow, seconds
uniform vec4 uLantern; // xyz, strength
uniform float uOutside; // how much of the world under the sky is seen

// Fog of war: 1 where nobody has been, 0 where it is clear.
uniform sampler2D uFog;
uniform vec4 uFogGrid; // x0, y0, w, h; w 0: none
uniform float uFogLift;
float unseen(vec2 p) {
  if (uFogGrid.z == 0.0) return 0.0;
  float v = texture(uFog, (p - uFogGrid.xy) / uFogGrid.zw).r;
  return smoothstep(0.32, 0.86, 1.0 - max(v, uFogLift));
}

vec3 lantern(vec3 p, vec3 n) {
  vec3 d = uLantern.xyz + vec3(0.0, 0.0, 0.55) - p;
  float r = length(d);
  float fall = 1.0 / (0.35 + 0.55 * r * r) * smoothstep(6.5, 1.0, r);
  return vec3(2.6, 1.35, 0.52) * (uLantern.w * fall * (0.35 + 0.65 * max(0.0, dot(n, d / max(r, 1e-3)))));
}
// shade: how much sun comes there (1: all); sky: how open it is above (1: all).
vec3 lit(vec3 albedo, vec3 n, vec3 p, float shade, float sky) {
  vec3 l = uSunCol * (max(0.0, dot(n, uSunDir)) * shade);
  l += mix(uGroundCol, uSkyCol, n.z * 0.5 + 0.5) * sky;
  return albedo * (l + lantern(p, n));
}
// edge: 0 on the map .. 1 where the land has gone.
vec3 misty(vec3 c, vec3 p, float edge) {
  float far = length(p - uEye.xyz) / uEye.w;
  float air = 1.0 - exp(-max(0.0, far - 0.8) * 0.16 * uMist.w);
  return mix(c, uMist.rgb, clamp(max(max(air, edge), unseen(p.xy)), 0.0, 1.0));
}
vec3 shown(vec3 c) {
  // Soft in the lights (Hable's curve fitted by Narkowicz, a little milder), then sRGB.
  c *= 0.62;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`
  );
  var HEIGHT_GLSL = (
    /* glsl */
    `
uniform highp sampler2D uCorner;
uniform vec4 uGrid;
float cornerAt(ivec2 c) { return texelFetch(uCorner, clamp(c, ivec2(0), ivec2(uGrid.zw)), 0).r; }
float heightAt(vec2 p) {
  vec2 u = clamp(p - uGrid.xy, vec2(0.0), uGrid.zw);
  ivec2 c = ivec2(floor(u));
  vec2 f = u - vec2(c), g = 1.0 - f;
  vec4 wx = vec4(g.x*g.x*g.x, 3.0*f.x*f.x*f.x - 6.0*f.x*f.x + 4.0, 3.0*g.x*g.x*g.x - 6.0*g.x*g.x + 4.0, f.x*f.x*f.x) / 6.0;
  vec4 wy = vec4(g.y*g.y*g.y, 3.0*f.y*f.y*f.y - 6.0*f.y*f.y + 4.0, 3.0*g.y*g.y*g.y - 6.0*g.y*g.y + 4.0, f.y*f.y*f.y) / 6.0;
  float s = 0.0;
  for (int j = 0; j < 4; j++) {
    vec4 r = vec4(cornerAt(c + ivec2(-1, j - 1)), cornerAt(c + ivec2(0, j - 1)), cornerAt(c + ivec2(1, j - 1)), cornerAt(c + ivec2(2, j - 1)));
    s += dot(r, wx) * wy[j];
  }
  return s;
}
`
  );

  // native/core/map3d/style.ts
  function cornerTexture(gl, o) {
    return texture(gl, { w: o.w + 1, h: o.h + 1, inner: gl.R32F, format: gl.RED, type: gl.FLOAT, data: o.corner, filter: gl.NEAREST });
  }
  var gridOf = (o) => [o.x0, o.y0, o.w, o.h];
  function sheet(n) {
    const data = new Float32Array((n + 1) * (n + 1) * 2);
    for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) [data[k++], data[k++]] = [i / n, j / n];
    const index = new ((n + 1) * (n + 1) > 65535 ? Uint32Array : Uint16Array)(n * n * 6);
    for (let j = 0, k = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        for (const v of [a, a + 1, a + n + 2, a, a + n + 2, a + n + 1]) index[k++] = v;
      }
    }
    return { data, index };
  }

  // native/core/map3d/land.ts
  var CHUNK = 16;
  var Land = class {
    gl;
    prog;
    sheets;
    corner = null;
    cells = null;
    world = null;
    constructor(h) {
      const gl = this.gl = h.gl;
      this.prog = new Program(
        gl,
        "land",
        /* glsl */
        `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec2 aChunk;
uniform mat4 uView;
${HEIGHT_GLSL}
out vec3 vP;
void main() {
  vec2 p = aChunk + aAt * ${CHUNK}.0;
  vP = vec3(p, heightAt(p));
  gl_Position = uView * vec4(vP, 1.0);
}`,
        /* glsl */
        `#version 300 es
precision highp float;
uniform highp sampler2D uCells;
${HEIGHT_GLSL}
${LIGHT_GLSL}
in vec3 vP;
out vec4 o;
const vec3 KIND[15] = vec3[15](vec3(.2), vec3(.3,.2,.12), vec3(.42,.38,.32), vec3(.2,.27,.08), vec3(.05,.12,.04), vec3(.24,.21,.1), vec3(.33,.32,.33),
  vec3(.12,.25,.3), vec3(.05,.13,.25), vec3(.14,.27,.36), vec3(.02,.05,.12), vec3(.42,.33,.2), vec3(.14,.19,.07), vec3(.16,.11,.08), vec3(.12,.1,.13));
void main() {
  vec2 c = floor(vP.xy) - uGrid.xy;
  vec4 t = texelFetch(uCells, ivec2(clamp(c, vec2(0.0), uGrid.zw - 1.0)), 0);
  float e = 0.1;
  vec3 n = normalize(vec3(heightAt(vP.xy - vec2(e, 0.0)) - heightAt(vP.xy + vec2(e, 0.0)), heightAt(vP.xy - vec2(0.0, e)) - heightAt(vP.xy + vec2(0.0, e)), 2.0 * e));
  vec3 a = KIND[int(t.r * 255.0 + 0.5)];
  vec2 f = abs(fract(vP.xy) - 0.5);
  float room = t.b;
  a *= mix(1.0, 1.0 - 0.35 * smoothstep(0.46, 0.5, max(f.x, f.y)), room);
  vec3 k = lit(a, n, vP, 1.0, 1.0) * mix(1.0, uOutside, 1.0 - t.a);
  o = vec4(shown(misty(k, vP, smoothstep(1.0, 14.0, t.g * 255.0 / 8.0))), 1.0);
}`
      );
      this.sheets = [64, 32, 16].map((n) => {
        const s = sheet(n);
        return new Mesh(gl, [[0, 2]], s.data, s.index, [[1, 2]]);
      });
    }
    prepare() {
      return true;
    }
    setWorld(o) {
      const { gl } = this;
      this.world = o;
      for (const t of [this.corner, this.cells]) if (t) gl.deleteTexture(t);
      this.corner = cornerTexture(gl, o);
      const data = new Uint8Array(o.w * o.h * 4);
      for (let c = 0; c < o.w * o.h; c++) {
        const r = o.room[c];
        data[c * 4] = o.kind[c];
        data[c * 4 + 1] = Math.min(255, o.dist[c] * 8);
        data[c * 4 + 2] = r >= 0 ? 255 : 0;
        data[c * 4 + 3] = r >= 0 && o.inside[r] ? 255 : 0;
      }
      this.cells = texture(gl, { w: o.w, h: o.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data, filter: gl.NEAREST });
    }
    draw(f) {
      const o = this.world;
      const b = f.cam.bounds();
      const fine = f.cam.scale * f.cam.dpr;
      const m = this.sheets[fine > 40 ? 0 : fine > 14 ? 1 : 2];
      const at = [];
      for (let y = o.y0; y < o.y0 + o.h; y += CHUNK) for (let x = o.x0; x < o.x0 + o.w; x += CHUNK) if (x < b.maxX && x + CHUNK > b.minX && y < b.maxY && y + CHUNK > b.minY) at.push(x, y);
      this.prog.use().mat4("uView", f.cam.matrix).set("uGrid", ...gridOf(o)).tex("uCorner", 0, this.corner).tex("uCells", 1, this.cells);
      setLight(this.prog, f.light, f.cam.eye, f.you, f.cam.distance);
      m.give(new Float32Array(at)).draw();
      f.ground();
      return Infinity;
    }
    dispose() {
      const { gl } = this;
      this.prog.dispose();
      for (const m of this.sheets) m.dispose();
      for (const t of [this.corner, this.cells]) if (t) gl.deleteTexture(t);
    }
  };
  var land = (h) => new Land(h);

  // native/core/map3d/board.ts
  var board = (h) => land(h);

  // native/core/map3d/parchment.ts
  var parchment = (h) => land(h);

  // native/core/map3d/index.ts
  var STYLES = { land, board, parchment };

  // native/core/map3d/camera.ts
  var FOV = 28 * Math.PI / 180;
  var TAN = Math.tan(FOV / 2);
  var DEG = Math.PI / 180;
  var PITCH_NEAR = 50 * DEG;
  var PITCH_FAR = 58 * DEG;
  var PITCH_MIN = 24 * DEG;
  var PITCH_MAX = 89 * DEG;
  var GLIDE2 = 0.2;
  var WHEEL = 0.09;
  var TURN = 0.16;
  var JUMP = 1.5;
  var Spring = class {
    constructor(at) {
      this.at = at;
    }
    at;
    v = 0;
    step(to, time, dt) {
      const o = 2 / time;
      const x = o * dt;
      const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const d = this.at - to;
      const t = (this.v + o * d) * dt;
      this.v = (this.v - o * t) * e;
      this.at = to + (d + t) * e;
    }
    set(to) {
      this.at = to;
      this.v = 0;
    }
  };
  var Camera = class {
    /** The ground's height, and the highest there is. */
    constructor(ground = () => 0, top = 0) {
      this.ground = ground;
      this.top = top;
    }
    ground;
    top;
    /** The picture's size in CSS px, and device px to one. */
    w = 1;
    h = 1;
    dpr = 1;
    sx = new Spring(0);
    sy = new Spring(0);
    sz = new Spring(0);
    /** log2 of the zoom. */
    szoom = new Spring(0);
    syaw = new Spring(0);
    stilt = new Spring(0);
    to = { x: 0, y: 0, zoom: 1 };
    /** Turned from north, and tilted from the usual, as the player has it. */
    yawTo = 0;
    tiltTo = 0;
    fresh = true;
    /** View and projection in one (column by column), and where the eye is. */
    matrix = new Float32Array(16);
    eye = { x: 0, y: 0, z: 0 };
    /** Unit vectors of the picture in the world: to the right, up, and into it. */
    right = [1, 0, 0];
    up = [0, 1, 0];
    ahead = [0, 0, -1];
    /** From the eye to the place looked at, in rooms; the nearest and farthest that is drawn. */
    distance = 1;
    near = 0.1;
    far = 100;
    setGround(ground, top) {
      this.ground = ground;
      this.top = top;
      this.fresh = true;
    }
    resize(w, h, dpr) {
      this.w = Math.max(1, w);
      this.h = Math.max(1, h);
      this.dpr = dpr;
    }
    // ------------------------------------------------------------- what it is now
    get x() {
      return this.sx.at;
    }
    get y() {
      return this.sy.at;
    }
    /** The height it looks at. */
    get z() {
      return this.sz.at;
    }
    get zoom() {
      return 2 ** this.szoom.at;
    }
    /** CSS px a room, at the place looked at. */
    get scale() {
      return pxPerRoom(this.zoom, 0);
    }
    get yaw() {
      return this.syaw.at;
    }
    get pitch() {
      return this.pitchAt(this.szoom.at, this.stilt.at);
    }
    /** Not as it was from the start: the compass shows. */
    get turned() {
      return Math.abs(this.yawTo) > 0.01 || Math.abs(this.tiltTo) > 0.01;
    }
    pitchAt(zoom, tilt) {
      const far = Math.min(1, Math.max(0, (-0.6 - zoom) / 3.2));
      return Math.min(PITCH_MAX, Math.max(PITCH_MIN, PITCH_NEAR + (PITCH_FAR - PITCH_NEAR) * far + tilt));
    }
    // ------------------------------------------------------------------ the hand
    /** The hand turns it: CSS px right and down. */
    turn(dx, dy) {
      this.yawTo -= dx * 65e-4;
      const base = this.pitchAt(this.szoom.at, 0);
      this.tiltTo = Math.min(PITCH_MAX - base, Math.max(PITCH_MIN - base, this.tiltTo + dy * 5e-3));
      this.syaw.set(this.yawTo);
      this.stilt.set(this.tiltTo);
    }
    /** North up again, and the usual tilt, the short way round. */
    north() {
      const round = 2 * Math.PI;
      this.syaw.set(this.syaw.at - round * Math.round(this.syaw.at / round));
      this.yawTo = this.tiltTo = 0;
    }
    /** Drag by (dx, dy) CSS px: the ground follows the hand at once. */
    pan(v, dx, dy) {
      const s = this.scale;
      const c = Math.cos(this.yaw);
      const n = Math.sin(this.yaw);
      const a = -dx / s;
      const b = dy / (s * Math.sin(this.pitch));
      const x = a * c - b * n;
      const y = a * n + b * c;
      this.sx.set(this.sx.at + x);
      this.sy.set(this.sy.at + y);
      this.to.x += x;
      this.to.y += y;
      return { ...v, x: v.x + x, y: v.y + y };
    }
    /** The wheel: what is under (px, py) stays there. */
    zoomAt(v, steps, px, py) {
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * ZOOM_STEP ** steps));
      if (zoom === v.zoom) return v;
      const s0 = pxPerRoom(v.zoom, 0);
      const s1 = pxPerRoom(zoom, 0);
      const off = (s, z) => {
        const p = this.pitchAt(Math.log2(z), this.stilt.at);
        const d = this.h / 2 / TAN / s;
        const u = (px - this.w / 2) / s;
        const q = (this.h / 2 - py) / s;
        const t = d / Math.max(0.2, d * Math.sin(p) - q * Math.cos(p));
        const right = u * t * Math.sin(p);
        const on = q * t;
        const [c, n] = [Math.cos(this.yaw), Math.sin(this.yaw)];
        return [right * c - on * n, right * n + on * c];
      };
      const a = off(s0, v.zoom);
      const b = off(s1, zoom);
      return { ...v, zoom, x: v.x + a[0] - b[0], y: v.y + a[1] - b[1] };
    }
    /** src/map/view.ts `fitRooms`, with room for the slant. */
    fitRooms(v, player, targets) {
      const upright = Math.abs(Math.sin(this.yawTo)) < 0.2;
      const small = Math.min(this.w, this.h);
      return fitRooms(v, player, targets, upright ? this.w : small, upright ? this.h : small, 72);
    }
    // ----------------------------------------------------------------- the frames
    /** On towards `v` for `dt` seconds; true: it is still on its way. `still`: there at once. */
    step(v, dt, still = false) {
      const { to } = this;
      [to.x, to.y, to.zoom] = [v.x, v.y, v.zoom];
      const zoom = Math.log2(v.zoom);
      const away = Math.hypot(v.x - this.sx.at, v.y - this.sy.at) * pxPerRoom(Math.min(v.zoom, this.zoom), 0);
      const jump = this.fresh || still || away > JUMP * Math.max(this.w, this.h);
      if (jump) {
        this.fresh = false;
        this.sx.set(v.x);
        this.sy.set(v.y);
        this.szoom.set(zoom);
        this.sz.set(this.ground(v.x, v.y));
        if (still) {
          this.syaw.set(this.yawTo);
          this.stilt.set(this.tiltTo);
        }
      } else if (dt > 0) {
        const d = Math.min(0.1, dt);
        this.sx.step(v.x, GLIDE2, d);
        this.sy.step(v.y, GLIDE2, d);
        this.szoom.step(zoom, WHEEL, d);
        this.sz.step(this.ground(v.x, v.y), GLIDE2 * 2, d);
        this.syaw.step(this.yawTo, TURN, d);
        this.stilt.step(this.tiltTo, TURN, d);
      }
      const s = this.scale * this.dpr * 4;
      const on = Math.max(Math.abs(v.x - this.sx.at), Math.abs(v.y - this.sy.at), Math.abs(this.ground(v.x, v.y) - this.sz.at)) * s > 1 || Math.abs(zoom - this.szoom.at) > 8e-4 || Math.abs(this.yawTo - this.syaw.at) > 8e-4 || Math.abs(this.tiltTo - this.stilt.at) > 8e-4;
      if (!on && !jump) {
        this.sx.set(v.x);
        this.sy.set(v.y);
        this.szoom.set(zoom);
        this.syaw.set(this.yawTo);
        this.stilt.set(this.tiltTo);
      }
      this.look();
      return on;
    }
    look() {
      const { right, up, ahead, eye, matrix: m } = this;
      const [cy, ny] = [Math.cos(this.yaw), Math.sin(this.yaw)];
      const [cp, np] = [Math.cos(this.pitch), Math.sin(this.pitch)];
      right[0] = cy;
      right[1] = ny;
      right[2] = 0;
      ahead[0] = -ny * cp;
      ahead[1] = cy * cp;
      ahead[2] = -np;
      up[0] = -ny * np;
      up[1] = cy * np;
      up[2] = cp;
      const d = this.distance = this.h / 2 / TAN / this.scale;
      eye.x = this.x - ahead[0] * d;
      eye.y = this.y - ahead[1] * d;
      eye.z = this.z - ahead[2] * d;
      const low = this.pitch + FOV / 2;
      const high = Math.max(0.09, this.pitch - FOV / 2);
      const above = d * np;
      this.near = Math.max(0.05, Math.min(above / Math.sin(Math.min(low, Math.PI / 2)), above) * Math.cos(FOV / 2) * 0.6 - this.top - 2);
      if (this.near < d * 0.02) this.near = d * 0.02;
      this.far = Math.min(1600, (above + 3) / Math.sin(high) * 1.05 + 4);
      const f = 1 / TAN;
      const a = this.w / this.h;
      const [n, g] = [this.near, this.far];
      const q = -(g + n) / (g - n);
      const o = -2 * g * n / (g - n);
      const dot = (v) => v[0] * eye.x + v[1] * eye.y + v[2] * eye.z;
      const tr = -dot(right);
      const tu = -dot(up);
      const tb = dot(ahead);
      for (let i = 0; i < 3; i++) {
        m[i * 4] = right[i] * f / a;
        m[i * 4 + 1] = up[i] * f;
        m[i * 4 + 2] = -ahead[i] * q;
        m[i * 4 + 3] = ahead[i];
      }
      m[12] = tr * f / a;
      m[13] = tu * f;
      m[14] = tb * q + o;
      m[15] = -tb;
    }
    // ------------------------------------------------------- between ground and picture
    /** Where a place is in the picture (CSS px) and how far away; null: behind the eye. */
    project(x, y, z) {
      const m = this.matrix;
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= this.near * 0.5) return null;
      return {
        x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.w,
        y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.h,
        d: w
      };
    }
    /** CSS px a room at a distance (`project`'s `d`). */
    scaleAt(d) {
      return this.scale * this.distance / d;
    }
    /** The way from the eye through (px, py). */
    ray(px, py) {
      const u = (px / this.w * 2 - 1) * TAN * (this.w / this.h);
      const v = (1 - py / this.h * 2) * TAN;
      const o = [0, 1, 2].map((i) => this.ahead[i] + this.right[i] * u + this.up[i] * v);
      const l = Math.hypot(o[0], o[1], o[2]);
      return [o[0] / l, o[1] / l, o[2] / l];
    }
    /** The place on the ground under (px, py), or null (the sky). */
    groundAt(px, py) {
      const [a, b, c] = this.ray(px, py);
      if (c > -0.02) return null;
      const { eye } = this;
      const at = (t2) => eye.z + c * t2 - this.ground(eye.x + a * t2, eye.y + b * t2);
      let t = Math.max(0, (this.top - eye.z) / c);
      const end = (-1.5 - eye.z) / c;
      const step = Math.max(0.12, (end - t) / 90);
      while (t < end && at(t) > 0) t += step;
      let lo = Math.max(0, t - step);
      let hi = t;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (at(mid) > 0) lo = mid;
        else hi = mid;
      }
      return { x: eye.x + a * hi, y: eye.y + b * hi, z: eye.z + c * hi };
    }
    /** The square in the picture that a room's floor fills, or null. */
    roomRect(x, y) {
      let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < 4; i++) {
        const [u, v] = [x + (i & 1), y + (i >> 1)];
        const p = this.project(u, v, this.ground(u, v));
        if (!p) return null;
        [l, t, r, b] = [Math.min(l, p.x), Math.min(t, p.y), Math.max(r, p.x), Math.max(b, p.y)];
      }
      return { x: l, y: t, w: r - l, h: b - t };
    }
    /** The part of the ground that may be in the picture: a box around it, at most `most` rooms from the place looked at. */
    bounds(most = 1e4) {
      const o = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (const [px, py] of [[0, 0], [this.w, 0], [0, this.h], [this.w, this.h]]) {
        const [a, b, c] = this.ray(px, py);
        for (const z of [this.top, -1]) {
          const t = c < -0.01 ? Math.min(most * 4, Math.max(0, (z - this.eye.z) / c)) : most * 4;
          const x = Math.min(this.x + most, Math.max(this.x - most, this.eye.x + a * t));
          const y = Math.min(this.y + most, Math.max(this.y - most, this.eye.y + b * t));
          o.minX = Math.min(o.minX, x);
          o.maxX = Math.max(o.maxX, x);
          o.minY = Math.min(o.minY, y);
          o.maxY = Math.max(o.maxY, y);
        }
      }
      return o;
    }
  };

  // native/core/map3d/compass.ts
  var compassBox = (w, h) => ({ x: w - 27, y: h - 27, r: 17 });

  // native/core/map3d/labels.ts
  var GOLD = "#f3dfb4";
  var NIGHT = "rgba(10,9,8,0.82)";
  var HANDS = {
    land: { font: "Cinzel", size: 17, bold: true, wide: 0.3, ink: GOLD, halo: "rgba(12,10,8,0.6)", rim: 3 },
    town: { font: "Cinzel", size: 14, bold: true, wide: 0.05, ink: GOLD, halo: NIGHT, rim: 2.6 },
    river: { font: "Cinzel", size: 12, wide: 0.14, ink: "#bfe2f2", halo: "rgba(8,20,32,0.75)", rim: 2.4 },
    note: { font: "Hack", size: 10, ink: "#d9d2c2", halo: NIGHT, rim: 2.4 },
    mob: { font: "Hack", size: 10, ink: "#ff9d86", halo: NIGHT, rim: 2.4 },
    door: { font: "Hack", size: 10, ink: "#f0c784", halo: NIGHT, rim: 2.6 },
    hidden: { font: "Hack", size: 10, ink: "#ffb35c", halo: NIGHT, rim: 2.6 },
    someone: { font: "Hack", size: 11, bold: true, ink: "#ffffff", halo: NIGHT, rim: 3 }
  };
  var esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  var SHEET = 2048;
  var Sheet = class {
    constructor(gl, drawing) {
      this.gl = gl;
      this.drawing = drawing;
    }
    gl;
    drawing;
    tex = null;
    have = /* @__PURE__ */ new Map();
    x = 0;
    y = 0;
    row = 0;
    /** Full: it began again (what was asked for in this frame may have lost its place). */
    turned = 0;
    has(key) {
      return this.have.has(key);
    }
    get(key, text, hand, dpr) {
      const had = this.have.get(key);
      if (had) return had;
      const { gl } = this;
      if (!this.tex) this.tex = texture(gl, { w: SHEET, h: SHEET, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array(SHEET * SHEET * 4) });
      const size = hand.size * dpr;
      const gap = (hand.wide ?? 0) * size;
      const rim = hand.rim * dpr;
      const w = Math.min(SHEET - 2, Math.ceil([...text].length * (size * 0.95 + gap) + rim * 4));
      const h = Math.ceil(size * 1.5 + rim * 2);
      const at = `x="${w / 2}" y="${(size * 1.06 + rim).toFixed(1)}" text-anchor="middle" font-family="${hand.font}" font-weight="${hand.bold ? 700 : 400}" font-size="${size}"${gap ? ` letter-spacing="${gap.toFixed(2)}"` : ""}`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text ${at} fill="none" stroke="${hand.halo}" stroke-width="${rim}" stroke-linejoin="round">${esc(text)}</text><text ${at} fill="${hand.ink}">${esc(text)}</text></svg>`;
      const p = this.drawing(svg, w, h);
      let [l, r] = [w, 0];
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          if (p.data[(j * w + i) * 4 + 3] === 0) continue;
          if (i < l) l = i;
          if (i > r) r = i;
        }
      }
      const cw = Math.max(1, r - l + 1);
      const cut = new Uint8Array(cw * h * 4);
      for (let j = 0; j < h && r >= l; j++) cut.set(p.data.subarray((j * w + l) * 4, (j * w + r + 1) * 4), j * cw * 4);
      if (this.x + cw + 1 > SHEET) {
        this.x = 0;
        this.y += this.row;
        this.row = 0;
      }
      if (this.y + h + 1 > SHEET) {
        this.have.clear();
        this.x = this.y = this.row = 0;
        this.turned++;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, cw, h, gl.RGBA, gl.UNSIGNED_BYTE, cut);
      const got = { x: this.x, y: this.y, w: cw, h };
      this.x += cw + 1;
      this.row = Math.max(this.row, h + 1);
      this.have.set(key, got);
      return got;
    }
    dispose() {
      if (this.tex) this.gl.deleteTexture(this.tex);
    }
  };
  function namesOf(o) {
    const { map } = o;
    const out = [];
    const areas = /* @__PURE__ */ new Map();
    for (let r = 0; r < map.roomCount; r++) {
      const a = map.areas[r];
      if (!a || map.z[r] !== 0) continue;
      const s = areas.get(a) ?? { n: 0, x: 0, y: 0 };
      s.n++;
      s.x += map.x[r];
      s.y += map.y[r];
      areas.set(a, s);
    }
    const place = (x, y) => [x, y, heightAt(o, x, y)];
    for (const [text, s] of areas) {
      if (s.n < 10 || /^the (Old East Road|Road to)/.test(text)) continue;
      const [x, y, z] = place(s.x / s.n + 0.5, s.y / s.n + 0.5);
      out.push({ x, y, z, text: text.replace(/^the /, ""), hand: "land", from: 0, to: 13, rank: -s.n });
    }
    const im = map.infomarks;
    for (let i = 0; i < im.count; i++) {
      if (im.type[i] !== INFOMARK_TYPE.TEXT || im.z1[i] !== 0) continue;
      const text = im.text[i].trim();
      if (!text) continue;
      const cls = INFOMARK_CLASS[im.cls[i]];
      const [x, y, z] = place(im.x1[i] / INFOMARK_SCALE + 0.5, im.y1[i] / INFOMARK_SCALE);
      const minor = /altar|maze|jail|^MAHAL|WAY$|AREA$|STAIR|zone|area/i.test(text);
      if (cls === "locality") out.push({ x, y, z, text, hand: "town", from: minor ? 14 : 5, to: 1e9, rank: minor ? 300 : 10 });
      else if (cls === "river") out.push({ x, y, z, text, hand: "river", from: 7, to: 1e9, rank: 100 });
      else if (cls === "mob") out.push({ x, y, z, text, hand: "mob", from: 20, to: 1e9, rank: 400 });
      else out.push({ x, y, z, text, hand: "note", from: 24, to: 1e9, rank: text.length > 24 ? 700 : 500 });
    }
    const D = [[0.5, 0.98], [0.5, 0.02], [0.98, 0.5], [0.02, 0.5], [0.5, 0.62], [0.5, 0.38]];
    for (const [slot, text] of map.doorNames) {
      const r = Math.floor(slot / DIR_COUNT);
      const d = slot % DIR_COUNT;
      if (d > 5 || map.z[r] !== 0) continue;
      const hidden = d < 4 ? (o.side[r * 4 + d] & 7) === SIDE.HIDDEN : (map.doorFlags[slot] & 1) !== 0;
      const [x, y, z] = place(map.x[r] + D[d][0], map.y[r] + D[d][1]);
      out.push({ x, y, z: z + 0.25, text, hand: hidden ? "hidden" : "door", from: 46, to: 1e9, rank: 600 });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }
  var LAYOUT = [[0, 2], [1, 2], [2, 1]];
  var NEW = 5;
  var Labels = class {
    constructor(gl, drawing) {
      this.gl = gl;
      this.sheet = new Sheet(gl, drawing);
      this.prog = new Program(
        gl,
        "names",
        /* glsl */
        `#version 300 es
layout(location = 0) in vec2 aPx;
layout(location = 1) in vec2 aUv;
layout(location = 2) in float aSeen;
uniform vec2 uSize;
out vec3 vUv;
void main() {
  vUv = vec3(aUv / ${SHEET}.0, aSeen);
  gl_Position = vec4(aPx.x / uSize.x * 2.0 - 1.0, 1.0 - aPx.y / uSize.y * 2.0, 0.0, 1.0);
}`,
        /* glsl */
        `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec3 vUv;
out vec4 o;
void main() { o = texture(uTex, vUv.xy) * vUv.z; }`
      );
      this.mesh = new Mesh(gl, LAYOUT, new Float32Array(0));
    }
    gl;
    sheet;
    prog;
    mesh;
    verts = new Floats();
    names = [];
    seen = /* @__PURE__ */ new Map();
    setWorld(o) {
      this.names = o ? namesOf(o) : [];
      this.seen.clear();
    }
    /**
     * Writes the names over the picture (premultiplied blending, no depth).
     * `tags` come first; `hush` 0..1 dims the map's own. True: some are still
     * coming or going.
     */
    draw(cam, tags, dt, hush = 1, layer = 0, fog2 = null) {
      const { gl, sheet: sheet2 } = this;
      const { dpr } = cam;
      const taken = [];
      const free = (l, t, r, b) => {
        for (let i = 0; i < taken.length; i += 4) if (l < taken[i + 2] && r > taken[i] && t < taken[i + 3] && b > taken[i + 1]) return false;
        return true;
      };
      let on = false;
      let made = 0;
      const turned = sheet2.turned;
      this.verts.clear();
      const put = (w, x, y, a) => {
        const l = Math.round(x * dpr - w.w / 2);
        const t = Math.round(y * dpr - w.h / 2);
        const [r, b] = [l + w.w, t + w.h];
        const [u, v, p, q] = [w.x, w.y, w.x + w.w, w.y + w.h];
        this.verts.push(l, t, u, v, a, r, t, p, v, a, r, b, p, q, a, l, t, u, v, a, r, b, p, q, a, l, b, u, q, a);
      };
      const write = (text, hand) => {
        const key = `${hand}|${dpr}|${text}`;
        if (!sheet2.has(key) && ++made > NEW) {
          on = true;
          return null;
        }
        return sheet2.get(key, text, HANDS[hand], dpr);
      };
      for (const t of tags) {
        const w = write(t.text, t.hand);
        if (!w) continue;
        put(w, t.x, t.y, 1);
        taken.push(t.x - w.w / dpr / 2, t.y - w.h / dpr / 2, t.x + w.w / dpr / 2, t.y + w.h / dpr / 2);
      }
      const s = cam.scale;
      const box = cam.bounds(1200);
      for (const n of this.names) {
        let a = this.seen.get(n) ?? 0;
        let want = 0;
        let p = null;
        let w = null;
        if (layer === 0 && (!fog2 || fog2.at(n.x, n.y) > 0.55) && s >= n.from * 0.92 && s <= n.to && n.x > box.minX - 2 && n.x < box.maxX + 2 && n.y > box.minY - 2 && n.y < box.maxY + 2) {
          p = cam.project(n.x, n.y, n.z + 0.1);
          if (p && p.x > -90 && p.x < cam.w + 90 && p.y > -16 && p.y < cam.h + 16 && cam.scaleAt(p.d) >= n.from) {
            w = write(n.text, n.hand);
            if (w) {
              const pad = n.hand === "land" ? 10 : 2;
              const [hw, hh] = [w.w / dpr / 2 + pad, w.h / dpr / 2];
              if (free(p.x - hw, p.y - hh, p.x + hw, p.y + hh)) {
                want = 1;
                taken.push(p.x - hw, p.y - hh, p.x + hw, p.y + hh);
              }
            }
          }
        }
        if (want === 0 && a === 0) continue;
        a = want > a ? Math.min(1, a + dt * 6) : Math.max(0, a - dt * 8);
        if (a !== want) on = true;
        if (a === 0 || !p || !w) this.seen.delete(n);
        else {
          this.seen.set(n, a);
          put(w, p.x, p.y, a * hush);
        }
      }
      if (sheet2.turned !== turned) return true;
      if (!this.verts.n) return on;
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.prog.use().set("uSize", cam.w * dpr, cam.h * dpr).tex("uTex", 0, sheet2.tex);
      this.mesh.put(this.verts.data).draw();
      return on;
    }
    dispose() {
      this.sheet.dispose();
      this.prog.dispose();
      this.mesh.dispose();
    }
  };

  // native/core/map3d/overlay.ts
  var TOKEN_ROOM_MIN = 30;
  var TOKEN_ROOM_MAX = 92;
  var WALK = 0.13;
  var WALK_MAX = 7;
  var YOU = -1;
  var rgb2 = (c) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
  var Ribbons = class {
    constructor(gl) {
      this.gl = gl;
      this.prog = new Program(
        gl,
        "ribbons",
        /* glsl */
        `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aOn;
layout(location = 2) in vec4 aSide; // which side (-1, 1), width, least width in px, how far along
layout(location = 3) in vec4 aColor;
uniform mat4 uView;
uniform vec2 uPx;
out vec4 vColor;
out vec3 vAlong;
void main() {
  vec4 a = uView * vec4(aAt, 1.0), b = uView * vec4(aAt + aOn * 0.05, 1.0);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uPx;
  float l = length(d);
  d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
  vec4 w = uView * vec4(aAt + vec3(-aOn.y, aOn.x, 0.0) * aSide.y * 0.5, 1.0);
  float px = max(abs(dot((w.xy / w.w - a.xy / a.w) * uPx, vec2(-d.y, d.x))), aSide.z * 0.5) + 0.7;
  a.xy += vec2(-d.y, d.x) * aSide.x * px / uPx * a.w;
  // A little nearer than the ground it lies on.
  a.z -= 0.0006 * a.w;
  gl_Position = a;
  vColor = aColor;
  vAlong = vec3(aSide.x * px, px, aSide.w);
}`,
        /* glsl */
        `#version 300 es
precision highp float;
in vec4 vColor;
in vec3 vAlong;
uniform float uSeen, uTime;
out vec4 o;
void main() {
  float a = vColor.a * clamp(vAlong.y - abs(vAlong.x), 0.0, 1.0) * uSeen;
  if (vAlong.z >= 0.0) a *= 0.72 + 0.28 * smoothstep(-0.2, 0.6, sin((vAlong.z - uTime * 0.9) * 6.2832));
  o = vec4(vColor.rgb * a, a);
}`
      );
      this.mesh = new Mesh(gl, [[0, 3], [1, 3], [2, 4], [3, 4]], new Float32Array(0));
    }
    gl;
    prog;
    mesh;
    v = new Floats();
    clear() {
      this.v.clear();
    }
    get empty() {
      return this.v.n === 0;
    }
    /** A line through points (x, y, z …). `flow`: a light runs along it. `closed`: back to the first. */
    line(pts, c, a, width, least, flow = false, closed = false) {
      const n = pts.length / 3;
      if (n < 2) return;
      const at = (i) => {
        const k = closed ? (i % n + n) % n : Math.min(n - 1, Math.max(0, i));
        return [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]];
      };
      let along = 0;
      let was = null;
      for (let i = 0; i < (closed ? n + 1 : n); i++) {
        const [p, q, r] = [at(i - 1), at(i), at(i + 1)];
        let d = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        const l = Math.hypot(d[0], d[1], d[2]) || 1;
        d = d.map((v) => v / l);
        if (i > 0) along += Math.hypot(q[0] - p[0], q[1] - p[1]);
        const make = (s) => [...q, d[0], d[1], d[2], s, width, least, flow ? along : -1, ...c, a];
        const now = [make(-1), make(1)];
        if (was) for (const v of [was[0], was[1], now[1], was[0], now[1], now[0]]) this.v.push(...v);
        was = now;
      }
    }
    /** `seen`: how strong; premultiplied blending is set here. */
    draw(cam, seen, time) {
      if (!this.v.n) return;
      const { gl } = this;
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.prog.use().mat4("uView", cam.matrix).set("uPx", cam.w / 2, cam.h / 2).set("uSeen", seen).set("uTime", time);
      this.mesh.put(this.v.data).draw();
    }
    dispose() {
      this.prog.dispose();
      this.mesh.dispose();
    }
  };
  var Overlay = class {
    constructor(gl, drawing) {
      this.gl = gl;
      this.ribbons = new Ribbons(gl);
      this.labels = new Labels(gl, drawing);
      this.tokens = new TokenTextures(gl);
      this.token = new Program(
        gl,
        "tokens",
        /* glsl */
        `#version 300 es
layout(location = 0) in vec4 aA; // place in CSS px, -, the picture's radius
layout(location = 1) in vec4 aB;
layout(location = 2) in vec3 aRing;
layout(location = 3) in vec3 aArc;
layout(location = 4) in vec2 aCrop;
layout(location = 5) in vec2 aCorner;
uniform vec2 uSize;
uniform float uDpr;
out vec2 vPx;
flat out vec4 vB;
flat out vec3 vRing;
flat out vec3 vArc;
flat out vec3 vCrop;
void main() {
  float reach = (aA.w + 4.0 + aB.w) * uDpr + 1.0;
  vPx = aCorner * reach;
  vB = aB; vRing = aRing; vArc = aArc;
  vCrop = vec3(aCrop, aA.w * uDpr);
  vec2 p = aA.xy + vec2(vPx.x, -vPx.y) / uDpr;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`,
        TOKEN_FS
      );
      const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
      this.tokenMesh = new Mesh(gl, [[5, 2]], quad, null, [[0, 4], [1, 4], [2, 3], [3, 3], [4, 2]]);
      this.sign = new Program(
        gl,
        "signs",
        /* glsl */
        `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aAt;    // x, y (CSS px), half its side, form
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec2 aTurn;  // angle, squeeze
uniform vec2 uSize;
out vec2 vP;
flat out vec4 vColor;
flat out vec4 vForm;
void main() {
  vP = aCorner * aAt.z;
  vColor = aColor;
  vForm = vec4(aAt.w, aAt.z, aTurn);
  vec2 p = aAt.xy + vec2(vP.x, -vP.y);
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`,
        /* glsl */
        `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vColor;
flat in vec4 vForm;
uniform float uDpr;
out vec4 o;
float cover(float d) { return clamp(0.5 - d * uDpr, 0.0, 1.0); }
float tri(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
void main() {
  float r = vForm.y, c = cos(vForm.z), s = sin(vForm.z);
  vec2 p = vec2(c * vP.x + s * vP.y, -s * vP.x + c * vP.y);
  vec4 k = vec4(0.0);
  if (vForm.x < 0.5) { // a soft round shadow
    float a = vColor.a * smoothstep(1.0, 0.2, length(vP / vec2(1.0, max(0.2, vForm.w))) / r);
    k = vec4(vColor.rgb * a, a);
  } else if (vForm.x < 1.5) { // an arrow to what is outside the picture, to the right when not turned
    float d = tri(p, vec2(r * 0.8, 0.0), vec2(-r * 0.5, r * 0.62), vec2(-r * 0.5, -r * 0.62));
    float rim = cover(d - 1.6) * 0.75, a = cover(d) * vColor.a;
    k = vec4(vColor.rgb * a, a) + vec4(vec3(0.03), 1.0) * rim * (1.0 - a);
  } else if (vForm.x < 2.5) { // a dot with a dark rim
    float d = length(vP) - r * 0.6, a = cover(d) * vColor.a, rim = cover(d - 1.5) * 0.7 * vColor.a;
    k = vec4(vColor.rgb * a, a) + vec4(vec3(0.03) * rim, rim) * (1.0 - a);
  } else { // the compass
    float d = length(vP) - r * 0.92, a = cover(d) * 0.72, ring = cover(abs(d + 0.8) - 0.6);
    k = vec4(vec3(0.055, 0.05, 0.045) * a, a);
    k = vec4(vec3(0.72, 0.58, 0.36) * ring, ring) * 0.8 + k * (1.0 - ring * 0.8);
    p = vec2(vP.x, vP.y / max(0.35, vForm.w));
    p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
    float n = cover(tri(p, vec2(0.0, r * 0.72), vec2(r * 0.2, 0.0), vec2(-r * 0.2, 0.0)));
    float z = cover(tri(p, vec2(0.0, -r * 0.72), vec2(r * 0.2, 0.0), vec2(-r * 0.2, 0.0)));
    k = vec4(0.95, 0.63, 0.25, 1.0) * n + k * (1.0 - n);
    k = vec4(0.55, 0.53, 0.5, 1.0) * z + k * (1.0 - z);
  }
  o = k;
}`
      );
      this.signs = new Mesh(gl, [[0, 2]], quad, null, [[1, 4], [2, 4], [3, 2]]);
    }
    gl;
    ribbons;
    labels;
    tokens;
    token;
    tokenMesh;
    sign;
    signs;
    signV = new Floats();
    tokenSrc = null;
    world = null;
    walkers = /* @__PURE__ */ new Map();
    turn = 0;
    counts = { tokens: 0, plus: 0, arcs: 0, hp: 0 };
    /** The player's own place on the ground, as it is drawn now. */
    you = null;
    setWorld(o) {
      this.world = o;
      this.labels.setWorld(o);
      this.walkers.clear();
      this.you = null;
    }
    setTokenSource(src) {
      this.tokenSrc = src;
    }
    height(room, x, y) {
      const o = this.world;
      return heightAt(o, x, y) + (o.map.z[room] ?? 0) * LAYER_STEP;
    }
    valid(r) {
      return r !== null && !!this.world && r >= 0 && r < this.world.map.roomCount;
    }
    /** The characters walk on; true while one does. Before the frame's drawing: `you` is where the lantern is. */
    walk(scene, dt) {
      if (!this.world) return false;
      const { map } = this.world;
      this.turn++;
      let on = false;
      const go = (id, room) => {
        const [tx, ty] = [map.x[room] + 0.5, map.y[room] + 0.5];
        let w = this.walkers.get(id);
        if (!w || w.room !== room && Math.hypot(tx - w.x, ty - w.y) > WALK_MAX) this.walkers.set(id, w = { room, x: tx, y: ty, vx: 0, vy: 0, seen: 0 });
        w.room = room;
        w.seen = this.turn;
        const o = 2 / WALK;
        const q = o * Math.min(0.1, dt);
        const e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q);
        for (const [k, v, to] of [["x", "vx", tx], ["y", "vy", ty]]) {
          const d = w[k] - to;
          const t = (w[v] + o * d) * Math.min(0.1, dt);
          w[v] = (w[v] - o * t) * e;
          w[k] = to + (d + t) * e;
        }
        if (Math.hypot(tx - w.x, ty - w.y) < 4e-3) [w.x, w.y, w.vx, w.vy] = [tx, ty, 0, 0];
        else on = true;
        return w;
      };
      if (this.valid(scene.room)) {
        const w = go(YOU, scene.room);
        this.you = [w.x, w.y, this.height(scene.room, w.x, w.y)];
      } else this.you = null;
      for (const m of scene.members) if (this.valid(m.room)) go(m.id, m.room);
      for (const [id, w] of this.walkers) if (w.seen !== this.turn) this.walkers.delete(id);
      return on;
    }
    /** The way, the marks and where one stands, on the ground; the depth of the land must be there. True: something moves. */
    ground(cam, scene, time, others = () => {
    }) {
      const o = this.world;
      if (!o) return false;
      const { gl, ribbons } = this;
      const { map } = o;
      ribbons.clear();
      const LIFT2 = 0.03;
      for (const m of scene.marks ?? []) {
        if (m.alpha <= 0.01) continue;
        for (const r of m.rooms) if (this.valid(r)) this.square(r, rgb2(m.color), m.alpha, LIFT2);
      }
      others(ribbons, (room, x, y) => this.height(room, x, y) + LIFT2);
      if (this.valid(scene.room) && this.you) {
        const c = rgb2(scene.color);
        const [x, y] = this.you;
        const ring = [];
        for (let i = 0; i < 28; i++) {
          const a = i / 28 * 2 * Math.PI;
          const [u, v] = [x + 0.4 * Math.cos(a), y + 0.4 * Math.sin(a)];
          ring.push(u, v, this.height(scene.room, u, v) + LIFT2);
        }
        ribbons.line(ring, c, scene.located ? 0.9 : 0.4, 0.05, 1.8, false, true);
        if (scene.path.length) {
          const pts = [x, y, this.you[2] + LIFT2];
          let from = [x, y, map.z[scene.room]];
          for (const r of scene.path) {
            if (!this.valid(r)) continue;
            const to = [map.x[r] + 0.5, map.y[r] + 0.5, map.z[r]];
            const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
            const n = Math.min(60, Math.max(1, Math.ceil(far * 4)));
            for (let i = 1; i <= n; i++) {
              const [u, v] = [from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n];
              pts.push(u, v, heightAt(o, u, v) + (from[2] + (to[2] - from[2]) * i / n) * LAYER_STEP + LIFT2);
            }
            from = to;
          }
          ribbons.line(pts, c, 0.95, 0.12, 3, true);
        }
      }
      if (ribbons.empty) return false;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.depthFunc(gl.GREATER);
      ribbons.draw(cam, 0.28, time);
      gl.depthFunc(gl.LEQUAL);
      ribbons.draw(cam, 1, time);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      return scene.path.length > 0;
    }
    square(r, c, a, lift) {
      const { map } = this.world;
      const [x, y] = [map.x[r], map.y[r]];
      const p = [];
      const side = [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]];
      for (const [u, v, du, dv] of side) {
        for (let i = 0; i < 4; i++) {
          const [s, t] = [x + 0.03 + 0.94 * (u + du * i / 4), y + 0.03 + 0.94 * (v + dv * i / 4)];
          p.push(s, t, this.height(r, s, t) + lift);
        }
      }
      this.ribbons.line(p, c, a, 0.09, 2.4, false, true);
      this.ribbons.line([x + 0.06, y + 0.5, this.height(r, x, y + 0.5) + lift, x + 0.94, y + 0.5, this.height(r, x + 1, y + 0.5) + lift], c, a * 0.3, 0.88, 2);
    }
    /** In front of all: tokens, names, arrows to what is outside, the compass. The map's own picture is bound. True: something moves. */
    top(cam, scene, dt, hush, layer, fog2 = null) {
      const o = this.world;
      const { gl } = this;
      const c = this.counts;
      c.tokens = c.plus = c.arcs = c.hp = 0;
      if (!o) return false;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      this.signV.clear();
      const tags = [];
      const quads = [];
      const rooms = /* @__PURE__ */ new Map();
      const at = (room, w) => {
        let q = rooms.get(room);
        if (!q) rooms.set(room, q = { x: w.x, y: w.y, z: this.height(room, w.x, w.y), list: [], names: [], color: 0, you: false });
        return q;
      };
      const t = scene.tokens;
      const token = (face, color) => {
        const [r, g, b] = t ? ringRgb(color & 16777215) : rgb2(color).map((v) => Math.round(v * 255));
        const hp = face && t?.hp && face.hp !== null && face.hp < 1 ? Math.max(0, face.hp) : -1;
        return { face, ring: r << 16 | g << 8 | b, hp, arc: hp < 0 || !t ? 0 : t.colors[vitalTone(hp)] };
      };
      const self = this.walkers.get(YOU);
      if (self && this.valid(scene.room)) {
        const q = at(scene.room, self);
        q.you = true;
        q.color = scene.color;
        q.list.push(token(t?.self ?? null, scene.color));
      }
      for (const m of scene.members) {
        const w = this.walkers.get(m.id);
        if (!w || !this.valid(m.room)) continue;
        const q = at(m.room, w);
        if (!q.list.length) q.color = m.color;
        q.list.push(token(t?.members.get(m.id) ?? null, m.color));
        if (!q.you) q.names.push(m.text);
      }
      const arrows = [];
      for (const q of rooms.values()) {
        const p = cam.project(q.x, q.y, q.z);
        if (!p || p.x < 4 || p.y < 4 || p.x > cam.w - 4 || p.y > cam.h - 4) {
          arrows.push({ x: q.x, y: q.y, color: q.color, a: 1 });
          continue;
        }
        const s = Math.min(TOKEN_ROOM_MAX, Math.max(TOKEN_ROOM_MIN, cam.scaleAt(p.d) * 0.86));
        const lift = s * 0.4;
        this.signV.push(p.x, p.y, s * 0.34, 0, 0, 0, 0, 0.55, 0, Math.sin(cam.pitch));
        const from = quads.length;
        layoutRoom(quads, q.list, 0, 0, 0, s, !!t?.hp);
        for (let i = from; i < quads.length; i++) {
          const k = quads[i];
          k.x = p.x + (k.x - 0.5) * s;
          k.y = p.y - lift - (k.y - 0.5) * s;
        }
        q.names.slice(0, 4).forEach((text, i) => tags.push({ x: p.x, y: p.y - lift - s * 0.56 - 8 - i * 13, text, hand: "someone" }));
      }
      for (const m of scene.marks ?? []) {
        if (m.alpha <= 0.01) continue;
        let n = 0;
        let named = !m.label;
        for (const r of m.rooms) {
          if (!this.valid(r)) continue;
          const [x, y] = [o.map.x[r] + 0.5, o.map.y[r] + 0.5];
          const p = cam.project(x, y, this.height(r, x, y));
          const seen = p && p.x > 0 && p.y > 0 && p.x < cam.w && p.y < cam.h;
          if (!seen) {
            if (m.arrows && n++ < 8) arrows.push({ x, y, color: m.color, a: m.alpha });
            continue;
          }
          if (cam.scaleAt(p.d) < 12) this.signV.push(p.x, p.y, 9, 2, ...rgb2(m.color), m.alpha, 0, 1);
          if (!named) {
            tags.push({ x: p.x, y: p.y - Math.max(12, cam.scaleAt(p.d) * 0.6), text: m.label, hand: "someone" });
            named = true;
          }
        }
      }
      const mid = cam.project(cam.x, cam.y, cam.z);
      for (const a of arrows) {
        const [dx, dy] = [a.x - cam.x, a.y - cam.y];
        const l = Math.hypot(dx, dy) || 1;
        const near = cam.project(cam.x + dx / l * 0.5, cam.y + dy / l * 0.5, cam.z);
        if (!mid || !near) continue;
        const [u, v] = [near.x - mid.x, near.y - mid.y];
        const f = Math.min((cam.w / 2 - 20) / Math.max(1e-6, Math.abs(u)), (cam.h / 2 - 20) / Math.max(1e-6, Math.abs(v)));
        this.signV.push(cam.w / 2 + u * f, cam.h / 2 + v * f, 13, 1, ...rgb2(a.color), a.a, Math.atan2(-v, u), 1);
      }
      const box = compassBox(cam.w, cam.h);
      const draw = (v) => {
        if (!v.length) return;
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        this.sign.use().set("uSize", cam.w, cam.h).set("uDpr", cam.dpr);
        this.signs.give(v).draw();
      };
      draw(this.signV.data);
      const on = this.labels.draw(cam, tags, dt, hush, layer, fog2);
      if (quads.length) {
        for (const k of quads) {
          if (k.plus > 0) c.plus++;
          else c.tokens++;
          if (k.hp >= 0) {
            c.arcs++;
            c.hp += Math.round(k.hp * 1e3);
          }
        }
        const data = this.tokens.pack(quads, this.tokenSrc);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        this.token.use().set("uSize", cam.w, cam.h).set("uDpr", cam.dpr).tex("uTex", 0, this.tokens.tex, gl.TEXTURE_2D_ARRAY);
        this.tokenMesh.give(data.subarray(0, quads.length * TOKEN_STRIDE)).draw();
      }
      if (cam.turned) draw(new Float32Array([box.x, box.y, box.r, 3, 1, 1, 1, 1, -cam.yaw, Math.sin(cam.pitch)]));
      gl.disable(gl.BLEND);
      return on;
    }
    dispose() {
      this.ribbons.dispose();
      this.labels.dispose();
      this.tokens.dispose();
      for (const p of [this.token, this.sign]) p.dispose();
      for (const m of [this.tokenMesh, this.signs]) m.dispose();
    }
  };

  // native/core/map3d/styled.ts
  var StyledRenderer = class {
    constructor(h) {
      this.h = h;
      this.flat = createRenderer(h.gl, h.assets, h.onChange, h.style);
      const { fog: fog2 } = h;
      if (fog2) this.flat.veil = (view) => fog2.draw(h.gl, view, this.size.w, this.size.h, this.size.dpr);
    }
    h;
    flat;
    cam = new Camera();
    light = new LightNow();
    name = "flat";
    style = null;
    ready = false;
    overlay = null;
    stage = null;
    map = null;
    world = null;
    scene = EMPTY_SCENE;
    src = null;
    last = -Infinity;
    born = 0;
    timer;
    told = false;
    size = { w: 1, h: 1, dpr: 1 };
    /** Dots of the 3D picture to one of the screen's: less on a very large picture (`settle`). */
    sharp = 1;
    /** For checks: there at once, without gliding; and a clock that stands. */
    still = false;
    frames = 0;
    // ----------------------------------------------------------------- the choice
    choose(name) {
      if (name === this.name) return;
      this.name = name;
      this.leave();
      if (name !== "flat") {
        this.overlay ??= new Overlay(this.h.gl, this.h.drawing);
        this.overlay.setTokenSource(this.src);
        this.stage ??= new Stage(this.h.gl);
        this.style = this.h.styles[name](this.h);
        this.born = this.h.now();
        this.enter();
      } else {
        this.overlay?.dispose();
        this.stage?.dispose();
        this.overlay = this.stage = this.world = null;
        this.flat.setScene(this.scene);
      }
      this.tell();
      this.h.onChange();
    }
    get chosen() {
      return this.name;
    }
    leave() {
      clearTimeout(this.timer);
      this.style?.dispose();
      this.style = null;
      this.ready = false;
    }
    /** The look gets the map there is. */
    enter() {
      this.ready = false;
      if (!this.style || !this.map) return;
      const w = this.world = worldOf(this.map);
      this.style.setWorld(w);
      const height = this.style.height ?? ((x, y) => heightAt(w, x, y));
      this.cam.setGround(height, this.style.top ?? w.top);
      this.overlay.setWorld(w);
    }
    /** In 3D now. */
    get deep() {
      return this.style !== null && this.ready;
    }
    setSky(s) {
      this.light.set(s);
      if (this.style) this.h.onChange();
    }
    turn(dx, dy) {
      if (!this.style) return;
      this.cam.turn(dx, dy);
      this.tell();
      this.h.onChange();
    }
    north() {
      this.cam.north();
      this.tell();
      this.h.onChange();
    }
    tell() {
      const on = this.style !== null && this.cam.turned;
      if (on !== this.told) this.h.turned(this.told = on);
    }
    // ------------------------------------------------------------ the worker's seam
    /** How the worker finds rooms in the picture and moves the view: none, as on the flat map. */
    get projection() {
      return this.deep ? this.slanted : void 0;
    }
    slanted = {
      pan: (v, dx, dy) => this.cam.pan(v, dx, dy),
      zoomAt: (v, steps, x, y) => this.cam.zoomAt(v, steps, x, y),
      fitRooms: (v, you, targets) => this.cam.fitRooms(v, you, targets),
      roomAt: (map, v, x, y) => {
        const p = this.cam.groundAt(x, y);
        if (!p || !this.world || this.world.map !== map) return null;
        const room = roomOn(this.world, p.x, p.y, v.layer);
        const rect = room < 0 ? null : this.cam.roomRect(map.x[room], map.y[room]);
        return rect && { room, rect };
      }
    };
    setMap(map) {
      this.flat.setMap(map);
      this.h.fog?.setMap(map);
      this.map = map;
      this.world = null;
      this.overlay?.setWorld(null);
      this.enter();
    }
    resize(w, h, dpr) {
      this.flat.resize(w, h, dpr);
      this.size = { w: Math.max(1, w), h: Math.max(1, h), dpr: dpr > 0 ? dpr : 1 };
      this.cam.resize(w / this.size.dpr, h / this.size.dpr, this.size.dpr);
    }
    setScene(scene) {
      this.scene = scene;
      this.h.fog?.setScene(scene);
      if (!this.deep) this.flat.setScene(scene);
    }
    setAssets(assets, style) {
      this.flat.setAssets?.(assets, style);
    }
    setBackground(color) {
      this.flat.setBackground?.(color);
      this.h.fog?.setBackground(color);
    }
    setTokenSource(src) {
      this.src = src;
      this.flat.setTokenSource?.(src);
      this.overlay?.setTokenSource(src);
    }
    tokensChanged() {
      this.flat.tokensChanged?.();
    }
    get tokenCounts() {
      return this.deep ? this.overlay.counts : this.flat.tokenCounts;
    }
    get complete() {
      return this.style && this.world ? this.ready : this.flat.complete !== false;
    }
    // -------------------------------------------------------------------- a frame
    render(view) {
      if (!this.style || !this.world) return this.flat.render(view);
      try {
        if (!this.ready) {
          this.ready = this.style.prepare();
          if (!this.ready) {
            this.flat.setScene(this.scene);
            this.flat.render(view);
            return this.h.onChange();
          }
        }
        this.draw(view);
      } catch (e) {
        this.h.failed(e instanceof Error ? e.message : String(e));
        this.choose("flat");
        this.flat.render(view);
      }
    }
    draw(view) {
      const { gl } = this.h;
      const { cam, light, world } = this;
      const overlay = this.overlay;
      const { w, h } = this.size;
      clearTimeout(this.timer);
      const now = this.h.now();
      const dt = now - this.last > 200 ? 1 / 60 : Math.max(1e-3, (now - this.last) / 1e3);
      this.last = now;
      this.frames++;
      let on = cam.step(view, dt, this.still);
      on = overlay.walk(this.scene, this.still ? 1 : dt) || on;
      on = light.step(this.still ? 9 : dt) || on;
      light.now.time = this.still ? 7 : (now - this.born) / 1e3;
      const fog2 = this.h.fog?.frame(gl, view) ?? null;
      light.now.fog = fog2;
      const stage = this.stage;
      const [sw, sh] = [Math.max(1, Math.round(w * this.sharp)), Math.max(1, Math.round(h * this.sharp))];
      stage.begin(sw, sh);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(...mistShown(light.now), 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const frame = {
        gl,
        world,
        cam,
        light: light.now,
        scene: this.scene,
        layer: view.layer,
        dt,
        time: light.now.time,
        w: sw,
        h: sh,
        you: overlay.you,
        fog: fog2,
        ground: (others) => void overlay.ground(cam, this.scene, light.now.time, others)
      };
      const want = this.style.draw(frame);
      stage.end(w, h);
      on = overlay.top(cam, this.scene, this.still ? 1 : dt, 1, view.layer, fog2) || on;
      if (on || want <= 0) this.h.onChange();
      else if (Number.isFinite(want)) this.timer = setTimeout(this.h.onChange, want);
    }
    dispose() {
      this.leave();
      this.overlay?.dispose();
      this.stage?.dispose();
      this.h.fog?.dispose();
      this.flat.dispose();
    }
  };

  // src/layout/types.ts
  function emptyDock() {
    return { tracks: [] };
  }
  var DEFAULT_PANE_DESIRED = {
    character: 9,
    timers: 8,
    group: 6,
    comm: 10,
    ui: 5,
    map: 20,
    statistics: 24
  };
  var DEFAULT_SHARE = {
    group: 80,
    /** The map, under Group. */
    map: 280,
    /** Spells, under the map (off in the Default). */
    timers: 150,
    comm: 200,
    ui: 31
  };
  var DEFAULT_RIGHT_SIZE = 50;
  var MAPSEARCH_PANE = "mapsearch/main";
  var MAPSEARCH_FLOAT_H = 15;
  function defaultLayout() {
    return {
      docks: {
        left: emptyDock(),
        right: {
          // Key order as `migrateLayout` writes it, so the default is stable under migration.
          tracks: [
            {
              size: DEFAULT_RIGHT_SIZE,
              items: [
                { id: "character", desired: DEFAULT_PANE_DESIRED.character },
                { id: "group", desired: DEFAULT_SHARE.group },
                { id: "map", desired: DEFAULT_SHARE.map },
                { id: "timers", desired: DEFAULT_SHARE.timers },
                { id: "comm", desired: DEFAULT_SHARE.comm },
                { id: "ui", desired: DEFAULT_SHARE.ui }
              ]
            }
          ]
        },
        top: emptyDock(),
        bottom: emptyDock()
      },
      floating: [defaultMapSearchFloat(), defaultStatsFloat()]
    };
  }
  function defaultMapSearchFloat() {
    return { id: MAPSEARCH_PANE, x: 0, y: 0, w: 36, h: MAPSEARCH_FLOAT_H, auto: true, below: "map" };
  }
  var DEFAULT_STATS_FLOAT = { w: 46, h: 20 };
  function defaultStatsFloat() {
    return { id: "statistics", x: 0, y: 0, w: DEFAULT_STATS_FLOAT.w, h: DEFAULT_STATS_FLOAT.h, auto: true };
  }

  // src/theme/presets.ts
  var DOS_PALETTE = [
    "#000000",
    "#800000",
    "#008000",
    "#808000",
    "#000080",
    "#800080",
    "#008080",
    "#c0c0c0",
    "#808080",
    "#ff0000",
    "#00ff00",
    "#ffff00",
    "#0000ff",
    "#ff00ff",
    "#00ffff",
    "#ffffff"
  ];
  var DEFAULT_TERM_FG = "#c0c0c0";
  var DEFAULT_TERM_BG = "#000000";
  var DEFAULT_INPUT_COLOR = "amber";

  // src/settings/types.ts
  var SCRIPT_PANE_DEFAULTS = Object.freeze({ on: true, color: "black", border: true, glass: true });
  var DEFAULT_DOCK_LOOK = Object.freeze({ theme: "iron", color: "black", border: true, background: "glass" });
  var COMM_PUBLIC_DEFAULT_OFF = ["tells"];
  var DEFAULT_SCROLLBACK_ROWS = 2e4;
  var DEFAULT_SPLIT_SHARE = 0.3;
  function defaultPhoneLensWant() {
    return { x: null, y: null, size: null };
  }
  var PHONE_HOTKEY_COUNT_DEFAULT = 3;
  var PHONE_STRIP_PANES = ["character", "timers", "group", "statistics"];
  function defaultPhoneSettings() {
    return {
      lens: { show: true, opensAt: "z1", portrait: defaultPhoneLensWant(), landscape: defaultPhoneLensWant() },
      strip: { panes: PHONE_STRIP_PANES.map((id) => ({ id, on: true })) },
      commRows: null,
      stripRows: null,
      unread: "private",
      hotkeys: [
        { label: "asst", command: "assist", special: null, shown: true },
        { label: "bash", command: "bash", special: null, shown: true },
        { label: "wimp", command: "", special: "wimpy50", shown: true },
        { label: "resc", command: "rescue", special: null, shown: true },
        { label: "shot", command: "shoot", special: null, shown: true },
        { label: "rcvr", command: "recover", special: null, shown: true }
      ],
      hotkeyCount: PHONE_HOTKEY_COUNT_DEFAULT,
      hotkeysOpen: true,
      sideCols: null,
      wakeLock: true,
      autoReconnect: false,
      defaults: 0,
      keyboard: { digits: false, layout: "auto" },
      vibrate: false,
      fightCard: true
    };
  }
  var SETTINGS_VERSION = 13;
  var LEGACY_APPEARANCE = Object.freeze({
    font: "dejavu",
    size: 15,
    boldBright: false
  });
  var LEGACY_MAPPER = Object.freeze({
    tileset: "default",
    background: "#2e3436"
  });
  var DEFAULT_SETTINGS = deepFreeze(defaultSettings());
  function defaultSettings() {
    return {
      version: SETTINGS_VERSION,
      appearance: {
        font: "hack",
        size: 17,
        padding: 0,
        fg: DEFAULT_TERM_FG,
        bg: DEFAULT_TERM_BG,
        ansi: DOS_PALETTE.slice(),
        cursorStyle: "beam",
        // Off (ADR 0191): a blinking caret repaints the page twice a second.
        cursorBlink: false,
        inputColor: DEFAULT_INPUT_COLOR,
        boldBright: true
      },
      panes: {
        // Character on, Spells off (ADR 0183): its spells show as Character stones (Auto, ADR 0182).
        character: { on: true, color: "black", border: true, glass: true },
        timers: { on: false, color: "black", border: true, glass: true },
        group: { on: true, color: "black", border: true, glass: true },
        comm: { on: true, color: "black", border: true, glass: true },
        ui: { on: false, color: "black", border: false, glass: true },
        map: { on: true, color: "black", border: true, glass: true },
        // Off for everyone until switched on in the Panes popup (ADR 0109).
        statistics: { on: false, color: "black", border: true, glass: true },
        // The pre-placed bundled script pane (ADR 0078): Map search starts
        // off (its script runs, the pane waits).
        [MAPSEARCH_PANE]: { on: false, color: "black", border: true, glass: true }
      },
      layout: defaultLayout(),
      profile: "default",
      group: defaultGroupSettings(),
      character: {
        fetchInfo: true,
        height: "auto",
        pollEvery: 10,
        pollOn: { mood: true, position: true, equipment: true, affects: true, herblore: true },
        stones: { buffs: true, debuffs: true, herblores: true, flags: true, sanctuary: true, spells: "auto" },
        shareLook: true
      },
      comm: { filters: Object.fromEntries(COMM_PUBLIC_DEFAULT_OFF.map((c) => [c, false])), npcs: false, chatWindow: 30, folded: false, listWidth: null },
      timers: defaultTimersSettings(),
      spotlights: { achievements: true, deaths: true, levelUps: true, pvp: true, allCharacters: true, characters: [], period: "all" },
      output: { scrollback: DEFAULT_SCROLLBACK_ROWS, splitShare: DEFAULT_SPLIT_SHARE },
      input: { autoClear: false, autosuggest: false },
      mapper: { notes: true, hover: "full", hoverSize: "medium", tileset: "shimrod", background: "transparent", backgroundBefore: "", tokens: true, tokenHp: true, npcMode: "labeled" },
      weather: { enabled: true, sky: true, daySky: true, precipitation: true, lightning: true, fog: true, darkness: true, body: true, balloons: false },
      windows: { profile: null, scripts: null },
      phone: defaultPhoneSettings(),
      layoutUndo: null,
      dockLook: { ...DEFAULT_DOCK_LOOK },
      savedLayouts: []
    };
  }
  function defaultGroupSettings() {
    return { showPlayers: true, npcMode: "labeled", away: "room", fight: false, colors: { hp: "auto", mana: "auto", mp: "auto" }, tokens: true };
  }
  function defaultTimersSettings() {
    const g = (enabled = true) => ({ enabled, color: "auto", layout: "default" });
    return {
      groups: { herb: g(false), sanct: g(), spell: g(), buff: g(false), debuff: g(false), stored: g(), blind: g(), charm: g() },
      style: "bars",
      layout: "flow",
      cols: "auto",
      headers: true,
      timeText: true,
      signal: "text",
      warnAt: 20,
      soonestFirst: true,
      // A new player's three groups are already off: nothing to switch.
      stonesOff: true
    };
  }
  function deepFreeze(o) {
    if (o && typeof o === "object") {
      for (const v of Object.values(o)) deepFreeze(v);
      Object.freeze(o);
    }
    return o;
  }

  // src/theme/fonts.ts
  var UNDERSCORE_FACE = {
    family: "WebCockpit Underscore",
    regular: "WebCockpitUnderscore.woff2",
    bold: "WebCockpitUnderscore-Bold.woff2",
    text: "_",
    unicodeRange: "U+5F",
    notice: "WebCockpit Underscore (the underscore of DejaVu Sans Mono, moved up; same licence)"
  };
  var FILL_NOTICE = "(box and block glyphs drawn for WebCockpit; SIL Open Font License 1.1)";
  function fillFace(key, chars) {
    const file = `WebCockpitFill-${key}.woff2`;
    const family = `WebCockpit Fill ${key}`;
    return {
      family,
      regular: file,
      bold: file,
      text: chars,
      unicodeRange: [...chars].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(", "),
      notice: `${family} ${FILL_NOTICE}`
    };
  }
  var FILL_FACES = {
    AP: fillFace("AP", "\u2580\u2584\u258C\u2590\u2588\u2596\u2597\u2598\u259D\u259A\u259E\u259B\u259C\u2599\u259F\u2581\u2582\u2583\u2585\u2586\u2587\u2591\u2592\u2593"),
    H: fillFace("H", "\u2500\u2502\u250C\u2510\u2514\u2518\u251C\u2524\u252C\u2534\u253C\u2550\u2551\u2554\u2557\u255A\u255D\u2560\u2563\u2566\u2569\u256C\u2596\u2597\u2598\u259D\u259A\u259E\u259B\u259C\u2599\u259F\u2591\u2592\u2593"),
    GM: fillFace("GM", "\u2596\u2597\u2598\u259D\u259A\u259E\u259B\u259C\u2599\u259F\u2581\u2582\u2583\u2585\u2586\u2587"),
    LC: fillFace("LC", "\u2596\u2597\u2598\u259D\u259A\u259E\u259B\u259C\u2599\u259F\u2581\u2582\u2583\u2585\u2586\u2587")
  };
  var AGAVE_REGULAR_FACE = {
    family: "WebCockpit Agave Regular",
    regular: "Agave-Regular.woff2",
    bold: "Agave-Regular.woff2",
    text: "\u2588"
  };
  var AGAVE_BOLD_RANGE = "U+20-7E, U+A0-2AF, U+2B9-2BF, U+2C2-2C3, U+2C6-2C7, U+2D8-2DD, U+2EE, U+300-304, U+306-30C, U+30F, U+311-315, U+323-328, U+32C-331, U+374-375, U+37A, U+37E, U+384-385, U+39B, U+3A3, U+3A9, U+3B4-3B5, U+3B9-3BA, U+3BC, U+3C6, U+411, U+432, U+43D, U+443, U+1FBF, U+1FFE, U+2016, U+2032-2033, U+2081-2083";
  var OFL = "SIL Open Font License 1.1";
  var CELL_MARGIN = 0.5;
  var FALLBACK = '"DejaVu Sans Mono", monospace';
  function stackOf(family, overrides = [], fallbacks = []) {
    return [...overrides.map((o) => `"${o.family}"`), `"${family}"`, ...fallbacks.map((o) => `"${o.family}"`), FALLBACK].join(
      ", "
    );
  }
  function bundled(label, base, blockEm, advanceEm, licence, more2 = {}) {
    const family = more2.family ?? label;
    return {
      label,
      family,
      stack: stackOf(family, more2.overrides, more2.fallbacks),
      regular: `${base}-Regular.woff2`,
      bold: `${base}-Bold.woff2`,
      blockEm,
      advanceEm,
      cellMargin: CELL_MARGIN,
      notice: `${label} (${licence})`,
      ...more2
    };
  }
  var FONTS = {
    agave: bundled("Agave", "Agave", 2112 / 2048, 1024 / 2048, OFL, {
      boldUnicodeRange: AGAVE_BOLD_RANGE,
      fallbacks: [AGAVE_REGULAR_FACE]
    }),
    anonymous: bundled("Anonymous Pro", "AnonymousPro", 2048 / 2048, 1118 / 2048, OFL, {
      // No `█`: the cell is the line metrics (-373 .. 1675), which its `│`
      // and the fill face's blocks span.
      overrides: [FILL_FACES.AP]
    }),
    cascadia: bundled("Cascadia Mono", "CascadiaMono", 2380 / 2048, 1200 / 2048, OFL),
    dejavu: {
      label: "DejaVu Sans Mono",
      family: "DejaVu Sans Mono",
      // The underscore face first: it only has `_` (unicode-range U+5F).
      stack: `"${UNDERSCORE_FACE.family}", "DejaVu Sans Mono", monospace`,
      regular: "DejaVuSansMono.woff2",
      bold: "DejaVuSansMono-Bold.woff2",
      // █ spans -512..1921 of 2048 units.
      blockEm: 2433 / 2048,
      advanceEm: 1233 / 2048,
      overrides: [UNDERSCORE_FACE],
      notice: "DejaVu Sans Mono (Bitstream Vera licence, public domain changes)"
    },
    fantasque: bundled("Fantasque Sans Mono", "FantasqueSansMono", 2262 / 2048, 1060 / 2048, OFL),
    firacode: bundled("Fira Code", "FiraCode", 2400 / 1950, 1200 / 1950, OFL),
    gomono: bundled("Go Mono", "GoMono", 2367 / 2048, 1229 / 2048, "BSD-style Go font licence", {
      overrides: [FILL_FACES.GM],
      wholePx: true
    }),
    hack: bundled("Hack", "Hack", 2442 / 2048, 1233 / 2048, "MIT and Bitstream Vera licences"),
    hermit: bundled("Hermit", "Hermit", 1164 / 1e3, 618 / 1e3, OFL, { overrides: [FILL_FACES.H] }),
    ibm3270: bundled("IBM 3270", "IBM3270", 2e3 / 2e3, 1080 / 2e3, "BSD 3-clause licence", {
      bold: null,
      wholePx: true
    }),
    plex: bundled("IBM Plex Mono", "IBMPlexMono", 1150 / 1e3, 600 / 1e3, OFL, { wholePx: true }),
    inconsolata: bundled("Inconsolata", "Inconsolata", 1331 / 1e3, 500 / 1e3, OFL),
    jetbrains: {
      label: "JetBrains Mono",
      family: "JetBrains Mono",
      // DejaVu covers the symbols JetBrains Mono lacks (✦✧⚔♦★✖). JetBrains
      // Mono's own `_` sits inside the cell: no underscore face here.
      stack: '"JetBrains Mono", "DejaVu Sans Mono", monospace',
      regular: "JetBrainsMonoNL-Regular.woff2",
      bold: "JetBrainsMonoNL-Bold.woff2",
      // █ spans -300..1020 of 1000 units.
      blockEm: 1320 / 1e3,
      advanceEm: 600 / 1e3,
      halfUpPx: true,
      cellMargin: 0.1,
      notice: `JetBrains Mono (${OFL})`
    },
    // Its `█` and `│` fill the line metrics exactly; Chrome's rounded
    // baseline left a 1 px gap at 26 and 27 with half a px of margin.
    mononoki: bundled("mononoki", "mononoki", 1150 / 1024, 575 / 1024, OFL, { cellMargin: 1 }),
    notomono: bundled("Noto Sans Mono", "NotoSansMono", 1170 / 1e3, 600 / 1e3, OFL),
    lucida: {
      label: "Lucida Console",
      family: "WebCockpit Lucida",
      stack: stackOf("WebCockpit Lucida", [FILL_FACES.LC]),
      regular: null,
      bold: null,
      local: ["Lucida Console", "LucidaConsole"],
      // Lucida Console 5.01: █ spans -432..1616 of 2048, the line metrics.
      blockEm: 2048 / 2048,
      advanceEm: 1234 / 2048,
      wholePx: true,
      cellMargin: CELL_MARGIN,
      overrides: [FILL_FACES.LC],
      notice: "Lucida Console (installed fonts only; never embedded)"
    }
  };
  var FALLBACK_FACE = { family: "DejaVu Sans Mono", weight: "normal", file: FONTS.dejavu.regular, text: "\u2727" };

  // native/core/exits-line.ts
  var LOAD = (f) => 1 << LOAD_FLAGS.indexOf(f);
  var MOB = (f) => 1 << MOB_FLAGS.indexOf(f);
  var OF_EXIT = [
    [EXIT_FLAG.NO_FLEE, "noflee"],
    [EXIT_FLAG.RANDOM, "random"],
    [EXIT_FLAG.SPECIAL, "special"],
    [EXIT_FLAG.DAMAGE, "damage"],
    [EXIT_FLAG.FALL, "fall"],
    [EXIT_FLAG.GUARDED, "guarded"]
  ];
  function exitWords(map, room, d) {
    const flags = map.exitFlags[room * DIR_COUNT + d];
    const words2 = OF_EXIT.filter(([bit]) => flags & bit).map(([, w]) => w);
    const to = exitTargets(map, room, d);
    if (to.includes(room)) return [...words2, "loop"];
    const next = to[0];
    if (next === void 0) return words2;
    let exits = 0;
    let noFlee = false;
    let back = exitTargets(map, next, OPPOSITE[d]).includes(room);
    for (let j = 0; j < 6; j++) {
      const f = map.exitFlags[next * DIR_COUNT + j];
      if (!(f & EXIT_FLAG.EXIT)) continue;
      exits++;
      back ||= exitTargets(map, next, j).includes(room);
      noFlee ||= (f & EXIT_FLAG.NO_FLEE) !== 0;
    }
    if (!back) words2.push("oneway");
    if (noFlee && exits === 1) words2.push("hasnoflee");
    const load = map.loadFlags[next];
    if (load & LOAD("attention")) words2.push("attention");
    else if (load & LOAD("deathtrap")) return ["deathtrap"];
    const mobs = map.mobFlags[next];
    if (mobs & MOB("super_mob")) words2.push("smob");
    if (mobs & MOB("rattlesnake")) words2.push("rattlesnake");
    if (TERRAIN[map.terrain[next]] === "underwater") words2.push("underwater");
    return words2;
  }
  function exitHints(map, room) {
    const out = [];
    for (let d = 0; d < 6; d++) {
      const slot = room * DIR_COUNT + d;
      const flags = map.exitFlags[slot];
      if (!(flags & EXIT_FLAG.EXIT)) continue;
      const hidden = (flags & EXIT_FLAG.DOOR) !== 0 && (map.doorFlags[slot] & DOOR_FLAG.HIDDEN) !== 0;
      const words2 = exitWords(map, room, d);
      if (hidden || words2.length > 0) out.push({ dir: d, door: map.doorNames.get(slot) ?? "", hidden, words: words2 });
    }
    return out;
  }

  // native/core/map.ts
  var post = (m) => host.post(host.pack(m));
  var FRAME_MS = 15;
  var last = -FRAME_MS;
  var asked = /* @__PURE__ */ new Map();
  var seq = 0;
  var ids = {
    load: (hash) => new Promise((done) => {
      asked.set(++seq, done);
      post({ t: "idsLoad", n: seq, hash });
    }),
    save: async (hash, list) => post({ t: "idsSave", hash, ids: list })
  };
  var pictures = /* @__PURE__ */ new Map();
  var shared = async (id) => {
    const b = await new Promise((done) => {
      pictures.set(id, done);
      post({ t: "shared", id });
    });
    return { ok: b !== null, status: b ? 200 : 404, blob: async () => new Blob([b]) };
  };
  var inflate = async (z, max) => new Uint8Array(host.inflate(z, max ?? 0));
  var styled = null;
  var look = "flat";
  var sky = NOON;
  var fog = new Fog({ post, now: () => host.now(), redraw: () => core.requestRender(), hash: () => core.tracker.mapHash });
  var core = new MapWorkerCore({
    post: (m) => {
      if (m.t === "frame") return;
      post(m.t === "roomAt" && m.info && m.room !== null && fog.hides(m.room) ? { ...m, info: { name: "Not seen yet", note: "" } } : m);
    },
    createCanvas: (width, height) => ({ width, height, getContext: () => mapGl, transferToImageBitmap: () => host.glPresent() }),
    requestFrame: (cb) => void setTimeout(() => {
      last = host.now();
      const c = core.canvas;
      if (c) mapGl.screen = host.glBegin(c.width, c.height);
      cb();
    }, last + FRAME_MS - host.now()),
    fetch: (input) => typeof input === "string" && input.startsWith(LOOK_IMAGE_URL_PREFIX) ? shared(input.slice(LOOK_IMAGE_URL_PREFIX.length)) : fetch(input),
    inflate,
    now: () => host.now(),
    // (Every room gone through is asked for here, one by one.)
    roomExits: (map, room) => (fog.here(room), exitHints(map, room)),
    ids,
    createRenderer: (gl, assets, onChange, tiles) => {
      styled = new StyledRenderer({
        gl,
        assets,
        onChange,
        fog,
        style: tiles,
        styles: STYLES,
        drawing: appDrawing,
        turned: (on) => post({ t: "turned", on }),
        now: () => host.now(),
        failed: (why) => post({ t: "error", stage: "render", message: why })
      });
      styled.setSky(sky);
      styled.choose(look);
      return styled;
    }
  });
  var bitmap2 = (svg) => {
    const [width, height, data] = host.drawing(svg, 128, 128);
    return { width, height, data: new Uint8Array(data), close() {
    } };
  };
  var more = /* @__PURE__ */ new Map();
  core.tokenImages.plus = (n) => {
    const text = `+${n}`;
    if (!more.has(n)) more.set(n, bitmap2(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><text x="64" y="94" text-anchor="middle" font-family="Hack" font-weight="700" font-size="${Math.min(74, 115 / (0.602 * text.length))}" fill="#fbe7c2">${text}</text></svg>`));
    return more.get(n);
  };
  Object.assign(globalThis, {
    mapMessage(b) {
      const m = host.unpack(b);
      if (m.t === "shared") {
        pictures.get(m.id)?.(m.bytes);
        return void pictures.delete(m.id);
      }
      if (m.t === "drawing") return core.handle({ t: "tokenImage", key: m.key, bitmap: bitmap2(m.svg) });
      if (m.t === "check") {
        const { n } = m;
        return void runMapToolRequest({ t: "validate", bytes: m.bytes }, { fetch, inflate }).then((answer) => post({ t: "checked", n, answer }));
      }
      if (m.t === "style") return styled ? styled.choose(look = m.name) : void (look = m.name);
      if (m.t === "light") return styled ? styled.setSky(sky = m.sky) : void (sky = m.sky);
      if (m.t === "turn") return styled?.turn(m.dx, m.dy);
      if (m.t === "north") return styled?.north();
      if (m.t === "fog" || m.t === "fogWho" || m.t === "fogRun" || m.t === "fogKnown") return fog.take(m);
      if (m.t !== "ids") return core.handle(m);
      asked.get(m.n)?.(m.rows);
      asked.delete(m.n);
    }
  });
})();
