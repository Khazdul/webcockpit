// The sandbox setup chunk (ADR 0051 "Sandbox"). It runs once per engine,
// right after the standard libraries open, with the real globals, and
// returns:
//
//   1. `base`: what every script's `_ENV` falls back to (`__index`). It
//      holds the whitelisted base functions and read-only proxies of the
//      whitelisted libraries. Host functions are added to it later.
//   2. the metatable of script environments: `__index = base`, with
//      `__metatable = false` so `getmetatable(_ENV)` cannot reach `base`.
//   3. `collectgarbage`, kept by the host (it is not on the whitelist).
//   4. `data`: a hidden table the host writes game data into (`gmcp`,
//      `state`; LuaRuntime.setData). Scripts never reach it directly.
//   5. `view(name)`: a deep read-only view of `data[name]`, for the base
//      (LuaRuntime.defineView). Nested tables are wrapped on access, so a
//      script can read `gmcp.Char.Vitals.hp` but change nothing another
//      script sees.
//   6. `freeze(t)`: a deep read-only view of the table `t` (per-script
//      `settings`, the host's API tables).
//
// Then every global off the whitelist is deleted. `load` is not kept:
// the host compiles scripts with `luaL_loadbufferx` from the C API.
//
// Read-only proxies are shared by all scripts, and nothing can change
// them: `__newindex` raises, `__metatable = false` hides and locks their
// metatables, and `rawset` refuses them. `pairs` works through `__pairs`
// with an iterator that never hands out the real table.
//
// `setmetatable` refuses metatables with `__gc`: a finalizer would run
// during garbage collection, outside a host call and so without the
// instruction budget.
//
// Code that runs while an error raised by the count hook unwinds would
// run with hooks off (Lua clears `allowhook` inside a hook and restores
// it only where a pcall recovers). Two such paths exist and are closed:
//
// - an `xpcall` message handler runs before the unwind. `xpcall` is
//   rebuilt on `pcall`, so its handler runs after it, under the hook
//   (without debug.traceback the difference is not observable);
// - `__close` of a to-be-closed variable in a coroutine killed by the
//   abort (`coroutine.close`, `coroutine.wrap`). `<close>` variables are
//   refused at load time (`findCloseAttrib`), since `__close` is looked
//   up when it runs and cannot be refused in `setmetatable`.
//
// Pattern guard (ADR 0051 "Package notes — P1"): one Lua pattern search
// is a single C call, so the instruction budget cannot stop it, and
// `("a"):rep(3000):find(".-.-.-b")` backtracks for about a minute.
// `string.find`, `match`, `gmatch` and `gsub` refuse a search that may cost
// more than PATTERN_COST steps (about a second). The estimate (ADR 0226)
// goes through the items with `*`, `+` or `-`. Each is walked as far as the
// longest run of its class in the subject (`.`: all of it), once for every
// way the items before it could end; and an item can end in more than one
// place only when something after it may match its own characters: `.-` and
// the `%s*` before another `%s*` can, the `%d+` before a `/` cannot. So
// `.-.-.-b` costs n^3 / 3!, a trim (`^(.-)%s*$`) n times the longest run of
// spaces, and a row of words or fields next to nothing. The runs are looked
// up only when the estimate with n in their place is too high. Patterns with
// one such item, and plain `find`, are never refused. A heuristic, not a
// bound: the host's slow-call check and hang marker cover the rest.
//
// The string metatable is hidden (`getmetatable("")` is false): its
// `__index` is the real `string` table, which must stay unreachable.

export const SANDBOX_SOURCE = `
local G, pairs, next, type, error, rawget, rawset, setmetatable, getmetatable =
  _G, pairs, next, type, error, rawget, rawset, setmetatable, getmetatable
local collectgarbage = collectgarbage

local BASE = {
  assert = true, error = true, getmetatable = true, ipairs = true, next = true,
  pairs = true, pcall = true, print = true, rawequal = true, rawget = true,
  rawlen = true, rawset = true, select = true, setmetatable = true,
  tonumber = true, tostring = true, type = true, xpcall = true, _VERSION = true,
}
local LIBS = { string = true, table = true, math = true, utf8 = true, coroutine = true }

G.string.dump = nil
getmetatable("").__metatable = false

local sbyte, ssub, sgsub, sfind, smatch, sgmatch, sformat, G_concat =
  G.string.byte, G.string.sub, G.string.gsub, G.string.find, G.string.match, G.string.gmatch, G.string.format, G.table.concat
local PATTERN_COST = 1e8
local qcache, qcount = {}, 0

-- The index after the set at \`i\`; nil when it does not end.
local function skipset(p, i)
  local j = i + 1
  if sbyte(p, j) == 94 then j = j + 1 end
  if sbyte(p, j) == 93 then j = j + 1 end
  local n = #p
  while j <= n do
    local c = sbyte(p, j)
    if c == 37 then j = j + 2
    elseif c == 93 then return j + 1
    else j = j + 1 end
  end
end

local ALL = {}
for i = 0, 255 do ALL[i + 1] = G.string.char(i) end
ALL = G_concat(ALL)

-- The characters that the single item \`c\` (a class, a set, a character) matches.
local mcache, mcount = {}, 0
local function members(c)
  local r = mcache[c]
  if r then return r end
  r = {}
  for m in sgmatch(ALL, c) do r[#r + 1] = m end
  r = G_concat(r)
  if mcount > 64 then mcache, mcount = {}, 0 end
  mcache[c] = r
  mcount = mcount + 1
  return r
end

-- The items of pattern \`p\` that repeat: { cls = class, dot = it is \`.\`,
-- many = it may end in more than one place }. False when nothing can
-- multiply: fewer than two, or none before the last that may. (Also for a
-- pattern that is malformed: the search itself says so.)
local function parse(p)
  local items = {}
  local i, n = 1, #p
  while i <= n do
    local c = sbyte(p, i)
    local from, cls = i, nil
    if c == 37 then
      local d = sbyte(p, i + 1)
      if d == 98 then
        -- %bxy: begins with an x.
        if i + 3 > n then return false end
        cls = "%" .. ssub(p, i + 2, i + 2)
        if sfind(cls, "%w", 2) then cls = ssub(cls, 2) end
        items[#items + 1] = { cls = cls }
        i = i + 4
        cls = nil
      elseif d == 102 then
        i = i + 2
        if sbyte(p, i) ~= 91 then return false end
        i = skipset(p, i)
        if not i then return false end
      elseif not d then return false
      else
        i = i + 2
        -- A capture again (%1) may be anything.
        cls = d >= 48 and d <= 57 and "." or ssub(p, from, i - 1)
      end
    elseif c == 91 then
      i = skipset(p, i)
      if not i then return false end
      cls = ssub(p, from, i - 1)
    elseif c == 40 or c == 41 or (c == 94 and i == 1) or (c == 36 and i == n) then i = i + 1
    else
      i = i + 1
      cls = ssub(p, from, from)
      if c ~= 46 and not sfind(cls, "^%w") then cls = "%" .. cls end
    end
    if cls then
      local q = sbyte(p, i)
      local it = { cls = cls, dot = cls == "." }
      if q == 42 or q == 43 or q == 45 then
        it.rep = true
        it.skip = q ~= 43
        i = i + 1
      elseif q == 63 then
        it.skip = true
        i = i + 1
      end
      items[#items + 1] = it
    end
  end
  local out, ways = {}, 0
  for a = 1, #items do
    local it = items[a]
    if it.rep then
      -- What may come right after it: up to the first item that must be there.
      for b = a + 1, #items do
        local o = items[b]
        if it.dot or o.dot or sfind(members(it.cls), o.cls) then it.many = true break end
        if not o.skip then break end
      end
      out[#out + 1] = it
      if it.many then ways = ways + 1 end
    end
  end
  return #out >= 2 and ways > 0 and out
end
local function repeats(p)
  local k = qcache[p]
  if k ~= nil then return k end
  k = parse(p)
  if qcount > 256 then qcache, qcount = {}, 0 end
  qcache[p] = k
  qcount = qcount + 1
  return k
end

-- The longest run of the class \`cls\` in \`s\`.
local function run(s, cls)
  local best, i, n = 0, 1, #s
  cls = cls .. "+"
  while i <= n - best do
    local a, b = sfind(s, cls, i)
    if not a then break end
    if b - a + 1 > best then best = b - a + 1 end
    i = b + 2
  end
  return best
end

-- The estimate; \`exact\`: with the runs of \`s\`, else with its length.
local function cost(s, items, exact)
  local n = #s
  local ways, m, worst = 1, 1, 0
  for a = 1, #items do
    local it = items[a]
    local r = n
    if exact and not it.dot then r = run(s, it.cls) end
    local c = ways * (r - m + 1) / m
    if c > worst then worst = c end
    if it.many then
      ways = c > 1 and c or 1
      m = m + 1
    end
  end
  return worst
end

local function guard(fname, s, p)
  if type(s) ~= "string" or type(p) ~= "string" then return end
  if #s < 64 then return end
  local items = repeats(p)
  if not items or cost(s, items) <= PATTERN_COST then return end
  if cost(s, items, true) > PATTERN_COST then
    error(sformat("pattern too complex for a %d-byte subject (string.%s)", #s, fname), 3)
  end
end

G.string.find = function(s, p, init, plain)
  if not plain then guard("find", s, p) end
  return sfind(s, p, init, plain)
end
G.string.match = function(s, p, init)
  guard("match", s, p)
  return smatch(s, p, init)
end
G.string.gmatch = function(s, p, init)
  guard("gmatch", s, p)
  return sgmatch(s, p, init)
end
G.string.gsub = function(s, p, repl, n)
  guard("gsub", s, p)
  return sgsub(s, p, repl, n)
end

local readonly = setmetatable({}, { __mode = "k" })

local function proxy(name, t)
  local p = {}
  readonly[p] = true
  return setmetatable(p, {
    __index = t,
    __newindex = function()
      error("attempt to modify read-only table '" .. name .. "'", 2)
    end,
    __pairs = function()
      local k
      return function()
        local v
        k, v = next(t, k)
        return k, v
      end
    end,
    __metatable = false,
  })
end

local base = {}
for k in pairs(BASE) do base[k] = G[k] end
for k in pairs(LIBS) do base[k] = proxy(k, G[k]) end

local function roerror()
  error("attempt to modify a read-only table", 2)
end

-- Deep read-only views: one proxy per real table (weak cache), nested
-- tables wrapped when read.
local wrapped = setmetatable({}, { __mode = "kv" })
local wrap
local function iterate(t)
  local k
  return function()
    local v
    k, v = next(t, k)
    if type(v) == "table" then v = wrap(v) end
    return k, v
  end
end
wrap = function(t)
  local p = wrapped[t]
  if p then return p end
  p = setmetatable({}, {
    __index = function(_, k)
      local v = t[k]
      if type(v) == "table" then return wrap(v) end
      return v
    end,
    __newindex = roerror,
    __len = function() return #t end,
    __pairs = function() return iterate(t) end,
    __metatable = false,
  })
  readonly[p] = true
  wrapped[t] = p
  return p
end

local data = {}
local EMPTY = {}
local function view(name)
  local p = setmetatable({}, {
    __index = function(_, k)
      local t = data[name]
      if type(t) ~= "table" then return nil end
      local v = t[k]
      if type(v) == "table" then return wrap(v) end
      return v
    end,
    __newindex = roerror,
    __len = function()
      local t = data[name]
      return type(t) == "table" and #t or 0
    end,
    __pairs = function()
      local t = data[name]
      return iterate(type(t) == "table" and t or EMPTY)
    end,
    __metatable = false,
  })
  readonly[p] = true
  return p
end

local function freeze(t)
  if type(t) ~= "table" then return t end
  return wrap(t)
end

base.rawset = function(t, k, v)
  if readonly[t] then error("attempt to modify read-only table", 2) end
  return rawset(t, k, v)
end

base.setmetatable = function(t, mt)
  if type(mt) == "table" and rawget(mt, "__gc") ~= nil then
    error("__gc metamethods are not allowed in scripts", 2)
  end
  return setmetatable(t, mt)
end

local pcall = pcall
local function xfinish(msgh, ok, ...)
  if ok then return true, ... end
  local _, r = pcall(msgh, (...))
  return false, r
end
base.xpcall = function(f, msgh, ...)
  return xfinish(msgh, pcall(f, ...))
end

for k in pairs(G) do
  if not BASE[k] and not LIBS[k] then G[k] = nil end
end

return base, { __index = base, __metatable = false }, collectgarbage, data, view, freeze
`;

/**
 * The line of the first `<close>` attribute in `source`, or 0. A light
 * tokenizer that skips comments and strings looks for `local <name>
 * <close>` (or `, <name> <close>` in a local list).
 */
export function findCloseAttrib(source: string): number {
  const n = source.length;
  let line = 1;
  let i = 0;
  // The last four significant tokens.
  let t1 = '';
  let t2 = '';
  let t3 = '';
  let t4 = '';
  const tok = (t: string): boolean => {
    t4 = t3;
    t3 = t2;
    t2 = t1;
    t1 = t;
    return t1 === '>' && t2 === 'close' && t3 === '<' && /^[A-Za-z_]/.test(t4);
  };
  let prev = ''; // the token before t4, checked on a match
  /** Skips a long bracket `[=*[ ... ]=*]` at `i` if there is one; returns false otherwise. */
  const longBracket = (): boolean => {
    let j = i + 1;
    while (source[j] === '=') j++;
    if (source[j] !== '[') return false;
    const close = ']' + '='.repeat(j - i - 1) + ']';
    const end = source.indexOf(close, j + 1);
    const stop = end < 0 ? n : end + close.length;
    for (let k = i; k < stop; k++) if (source.charCodeAt(k) === 10) line++;
    i = stop;
    return true;
  };
  while (i < n) {
    const c = source[i]!;
    if (c === '\n') {
      line++;
      i++;
    } else if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') {
      i++;
    } else if (c === '-' && source[i + 1] === '-') {
      i += 2;
      if (source[i] === '[' && longBracket()) continue;
      while (i < n && source[i] !== '\n') i++;
    } else if (c === '[' && (source[i + 1] === '[' || source[i + 1] === '=')) {
      if (!longBracket()) i++;
      prev = t4;
      tok('"');
    } else if (c === '"' || c === "'") {
      i++;
      while (i < n && source[i] !== c && source[i] !== '\n') i += source[i] === '\\' ? 2 : 1;
      i++;
      prev = t4;
      tok('"');
    } else if (/[A-Za-z0-9_]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_.]/.test(source[j]!)) j++;
      const word = source.slice(i, j);
      i = j;
      prev = t4;
      if (tok(word) && (prev === 'local' || prev === ',')) return line;
    } else {
      // `<=`, `<<`, `>=`, `>>` are other operators.
      const two = source.slice(i, i + 2);
      const op = two === '<=' || two === '<<' || two === '>=' || two === '>>' ? two : c;
      i += op.length;
      prev = t4;
      if (tok(op) && (prev === 'local' || prev === ',')) return line;
    }
  }
  return 0;
}
