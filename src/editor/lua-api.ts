// The script API, version 1 (spec §2.10, ADR 0051), as one table of docs.
// The script editor's completion and hover help both read it. Pure; no
// CodeMirror, unit tested. Plain Lua (library, keywords, syntax) is in
// lua-ref.ts, in the same shape.

import type { SettingDecl } from "../scripts/header";
import { LUA_KEYWORDS, LUA_REF, LUA_REMOVED, LUA_SYNTAX, NOT_METHODS, type Snippet } from "./lua-ref";

export type ApiKind = "function" | "variable" | "table" | "tag" | "keyword";

export interface ApiDoc {
  /** The name as typed: `send`, `store.get`, `string.format`, `@setting`. */
  name: string;
  kind: ApiKind;
  /** The call form shown in the list and the hover: `send(cmd)`. */
  sig: string;
  /** One or two sentences. */
  doc: string;
  /** Plain Lua (lua-ref.ts): the standard library, keywords and syntax, ranked after the API. */
  lua?: boolean;
  /** Keywords: snippets offered by completion (lua-ref.ts). */
  snippets?: readonly Snippet[];
  /** A name the sandbox removes: hover says so, nothing completes it. */
  removed?: boolean;
  /** The parameters, in order (functions). */
  params?: readonly ApiParam[];
  /** What the function returns, when it returns something. */
  returns?: string;
  /** Longer text for the manual's reference entry, after `doc` (paragraphs). */
  more?: readonly string[];
  /** A short Lua example (lines separated by \n); shown on hover, in completion and in the manual. */
  example?: string;
}

export interface ApiParam {
  name: string;
  /** `string`, `number`, `function`, `boolean`, `table`, `any`; `?` for optional (`number?`). */
  type: string;
  doc: string;
}

/** The optional manual fields of an entry. */
type Extra = Pick<ApiDoc, "params" | "returns" | "more" | "example">;

const fn = (name: string, sig: string, doc: string, x: Extra): ApiDoc => ({
  name,
  kind: "function",
  sig,
  doc,
  ...x,
});
const v = (name: string, sig: string, doc: string, x: Extra): ApiDoc => ({
  name,
  kind: "variable",
  sig,
  doc,
  ...x,
});
const tag = (name: string, sig: string, doc: string, x: Extra): ApiDoc => ({
  name,
  kind: "tag",
  sig,
  doc,
  ...x,
});
const p = (name: string, type: string, doc: string): ApiParam => ({
  name,
  type,
  doc,
});

const ID = "An id (a number) for the matching kill function.";
const KILLED =
  "true when it was removed, false when the id is not one of this script's (or it is already gone).";

/** WebCockpit's script API (version 1). */
export const SCRIPT_API: readonly ApiDoc[] = [
  // Triggers and aliases.
  fn(
    "tempTrigger",
    "tempTrigger(substring, fn) → id",
    "Calls fn for every game line that contains substring. In fn, line is the line and matches[1] the match.",
    {
      params: [
        p(
          "substring",
          "string",
          "Text to look for anywhere in the line, literally and case-sensitively. Not empty.",
        ),
        p(
          "fn",
          "function",
          "Called with no arguments for each matching line; read line and matches.",
        ),
      ],
      returns: ID,
      more: [
        "Every trigger that matches a line runs, the profile's actions too: one match does not stop the others.",
        "The trigger lives until killTrigger(id) or until the script stops; you never need to clean up.",
      ],
      example:
        'tempTrigger("You are hungry.", function()\n  send("eat bread")\nend)',
    },
  ),
  fn(
    "tempRegexTrigger",
    "tempRegexTrigger(regex, fn) → id",
    "Calls fn for every game line the regular expression (JavaScript syntax) matches. matches[1] is the whole match, matches[2] … the groups.",
    {
      params: [
        p(
          "regex",
          "string",
          "A JavaScript regular expression, case-sensitive. Use ^ and $ to match the whole line.",
        ),
        p(
          "fn",
          "function",
          "Called with no arguments for each matching line; read line and matches.",
        ),
      ],
      returns: ID,
      more: [
        "The expression is JavaScript's, not Mudlet's PCRE; the common parts (\\w, \\d, \\s, groups, ?:, classes, anchors) are the same.",
        'A backslash must be doubled inside a Lua string ("\\\\."), or write the expression as a long string: [[^You receive (\\d+) coins\\.$]].',
        "A group that did not take part in the match gives an empty string.",
      ],
      example:
        'tempRegexTrigger("^(\\\\w+) tells you \'(.*)\'$", function()\n  uiMessage("tell", matches[2] .. ": " .. matches[3])\nend)',
    },
  ),
  fn(
    "tempAlias",
    "tempAlias(regex, fn) → id",
    "Calls fn for a typed command the regular expression matches (not anchored: use ^ and $). The command is consumed unless fn returns false.",
    {
      params: [
        p(
          "regex",
          "string",
          "A JavaScript regular expression matched against the typed command.",
        ),
        p(
          "fn",
          "function",
          "Called with no arguments; read matches and command. Return false to let the command go on.",
        ),
      ],
      returns: ID,
      more: [
        "Only one alias takes a command. A profile alias of the same priority wins over a script alias.",
        "When fn returns false, the next alias may take the command; if none does, it is sent to the game as typed.",
      ],
      example:
        'tempAlias("^k (\\\\w+)$", function()\n  send("kill " .. matches[2])\nend)',
    },
  ),
  fn(
    "killTrigger",
    "killTrigger(id)",
    "Removes a trigger made with tempTrigger or tempRegexTrigger.",
    {
      params: [
        p("id", "number", "The id tempTrigger or tempRegexTrigger returned."),
      ],
      returns: KILLED,
      example:
        'local id\nid = tempTrigger("You are hungry.", function()\n  send("eat bread")\n  killTrigger(id) -- only the first time\nend)',
    },
  ),
  fn("killAlias", "killAlias(id)", "Removes an alias made with tempAlias.", {
    params: [p("id", "number", "The id tempAlias returned.")],
    returns: KILLED,
    example:
      'local id = tempAlias("^hi$", function()\n  send("say Hello!")\nend)\ntempAlias("^nohi$", function()\n  killAlias(id)\nend)',
  }),
  fn(
    "deleteLine",
    "deleteLine()",
    "In a trigger: hides the current line (a gag).",
    {
      params: [],
      more: [
        "Outside a trigger (in a timer, key or alias) it does nothing. Other triggers still see the line.",
      ],
      example:
        'tempTrigger("You can\'t find any coins", function()\n  deleteLine()\nend)',
    },
  ),
  fn(
    "isPrompt",
    "isPrompt() → boolean",
    "In a trigger: true when the line is a prompt (MUME ended it with GA/EOR, or it is a <prompt> element in XML mode).",
    {
      params: [],
      returns: "true or false; false outside a trigger.",
      example: 'tempRegexTrigger("^$", function()\n  if isPrompt() then return end\nend)',
    },
  ),
  fn(
    "lineTags",
    "lineTags() → table",
    "In a trigger: the MUME XML elements the line is in, such as room, description, exits, say or tell, each name once.",
    {
      params: [],
      returns: "A list of element names, outermost first; empty without XML or outside a trigger.",
      more: [
        "WebCockpit plays MUME in XML mode, which marks room names, descriptions, exits and what players say, tell and narrate. A trigger that should only act on room contents or movement can skip lines in a description or a say.",
      ],
      example:
        'tempRegexTrigger(" leaves north\\\\.$", function()\n  for _, t in ipairs(lineTags()) do\n    if t == "description" or t == "say" then return end\n  end\n  highlight("~gold")\nend)',
    },
  ),
  fn(
    "copy2cecho",
    "copy2cecho() → string",
    "In a trigger: the current line as the game sent it, with its colours as cecho tags, so it can be shown elsewhere (a pane) in the same colours.",
    {
      params: [],
      returns: "The line with <ansi_N>, <#rrggbb>, <fg:bg>, <b>, <i>, <u> and <reset> tags (an adaptive colour as <~#rrggbb>), or nil outside a trigger.",
      more: [
        "Like Mudlet's copy2decho, with cecho tags. The line is the original, before substitutes and replaceLine.",
      ],
      example: 'tempRegexTrigger("^\\\\[home\\\\] ", function()\n  tv:cecho(copy2cecho() .. "\\n")\n  deleteLine()\nend)',
    },
  ),
  fn(
    "replaceLine",
    "replaceLine(text)",
    "In a trigger: shows text instead of the current line. cecho colour tags work.",
    {
      params: [
        p(
          "text",
          "string",
          "The new text; cecho colour tags work. A line break becomes a space.",
        ),
      ],
      more: [
        "Only the shown copy changes: other triggers and the run log see the line as the game sent it. The profile's substitutes, gags and highlights then apply to the new text.",
        "Outside a trigger it does nothing.",
      ],
      example:
        'tempTrigger("You are thirsty.", function()\n  replaceLine("<yellow>*** THIRSTY ***<reset>")\nend)',
    },
  ),
  fn(
    "highlight",
    "highlight(color[, text])",
    'In a trigger: colours the whole line, or each occurrence of text. color is a profile colour such as "light red" or "bold yellow", or a Mudlet name such as "orange".',
    {
      params: [
        p(
          "color",
          "string",
          'A profile colour ("red", "light red", "bold yellow", "<F88ff00>"), cecho tags ("<b><orange>"), a Mudlet name ("orange", "white:red"), "r,g,b" or "#rrggbb". A ~ before a name, "#rrggbb" or "r,g,b" makes it adaptive ("~gold"): it keeps its hue and is made lighter or darker to read on the current background.',
        ),
        p(
          "text",
          "string?",
          "Colour only this text, each time it occurs in the line. Without it the whole line.",
        ),
      ],
      more: [
        "An unknown colour is an error. Highlights from scripts apply after the profile's. Outside a trigger it does nothing.",
      ],
      example:
        'tempRegexTrigger("^(\\\\w+) tells you", function()\n  highlight("light yellow")\n  highlight("bold white", matches[2])\nend)',
    },
  ),
  // Keys and timers.
  fn(
    "tempKey",
    "tempKey(name, fn) → id",
    'Calls fn when the key is pressed. Names as in the profile: "F5", "Alt+a", "Numpad0".',
    {
      params: [
        p(
          "name",
          "string",
          'A key name as in the profile\'s #macro: "F5", "Numpad 0", "Alt+a", "Ctrl+Shift+F1".',
        ),
        p(
          "fn",
          "function",
          "Called with no arguments when the key is pressed.",
        ),
      ],
      returns: ID,
      more: [
        "Keys that type text (a letter, digit or punctuation key alone or with Shift), ESC, Enter and the keys the browser keeps (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab …) cannot be bound: tempKey raises an error.",
        "A profile macro on the same key wins over the script. When two scripts bind a key, the newest binding wins.",
      ],
      example: 'tempKey("F5", function()\n  send("flee")\nend)',
    },
  ),
  fn("killKey", "killKey(id)", "Removes a key binding made with tempKey.", {
    params: [p("id", "number", "The id tempKey returned.")],
    returns: KILLED,
    example:
      'local key = tempKey("Numpad5", function()\n  send("look")\nend)\nkillKey(key)',
  }),
  fn(
    "tempTimer",
    "tempTimer(seconds, fn[, repeat]) → id",
    "Calls fn after seconds; again every seconds when repeat is true (50 ms at least).",
    {
      params: [
        p(
          "seconds",
          "number",
          "Seconds to wait, 0 or more; fractions work (0.5).",
        ),
        p("fn", "function", "Called with no arguments when the time is up."),
        p(
          "repeat",
          "boolean?",
          "true: call fn again every seconds (at least 0.05) until killTimer. Default: once.",
        ),
      ],
      returns: ID,
      example: 'tempTimer(2.5, function()\n  send("stand")\nend)',
    },
  ),
  fn("killTimer", "killTimer(id)", "Stops a timer made with tempTimer.", {
    params: [p("id", "number", "The id tempTimer returned.")],
    returns: KILLED + " A one-shot timer that has fired is gone.",
    example:
      'local t = tempTimer(60, function()\n  echo("Another minute.")\nend, true)\ntempAlias("^stopclock$", function()\n  killTimer(t)\nend)',
  }),
  fn(
    "getEpoch",
    "getEpoch() → seconds",
    "The time now, in seconds since 1970 (with milliseconds as the fraction), as Mudlet's getEpoch. Use it for times that must outlast a reload, kept with store.set.",
    {
      params: [],
      returns: "Seconds since 1 January 1970 UTC, a number with a fraction.",
      example:
        'local ends = getEpoch() + 25 * 60\nstore.set("ends", ends)\nlocal left = math.floor(ends - getEpoch())',
    },
  ),
  // Game time (ADR 0074).
  fn(
    "gameTime",
    "gameTime([epoch]) → table",
    "The game date, time, season, period of the day and moon now, or at any real time (seconds since 1970, past or future). nil while the clock does not know the day.",
    {
      params: [p("epoch", "number?", "A real time, as getEpoch() gives; default now.")],
      returns:
        "A table: year, month (1–12), monthName, sindarin, day (1–30), hour, minute, weekday, season (winter, spring, summer, autumn), period (dawn, day, dusk, night; sunlight comes the hour after the dawn hour and ends at the dusk hour: only day is sunlit), dawn and dusk (the month's hours), precision (day, hour, minute), epoch, and moon = {phase, level (0 new … 12 full), waxing, visible, bright, position (east, southeast, south, southwest, west, below)}. nil while the clock is unset.",
      more: [
        "The clock syncs from what MUME tells (time, the sun, a room clock, MSSP). At day precision the hour is a guess; at hour precision the minute is.",
        "Moon phases: new, waxing crescent, first quarter, waxing gibbous, full, waning gibbous, third quarter, waning crescent.",
      ],
      example:
        'local g = gameTime()\nif g then\n  echo(g.hour .. ":" .. string.format("%02d", g.minute) .. " " .. g.monthName .. ", " .. g.season .. ", " .. g.moon.phase .. " moon")\nend',
    },
  ),
  fn(
    "gameTimeFind",
    "gameTimeFind(cond[, from[, horizon]]) → start, end",
    "The next window of real time (seconds since 1970) in which every key of cond holds, or nil when none starts within the horizon or the clock is unset.",
    {
      params: [
        p(
          "cond",
          "table",
          'Any of: season or notSeason ("winter" or a list), month (1–12, a name or a list), hours = {from = 22, to = 2} (to not included), period ("dawn", "day", "dusk", "night" or a list), moon (a phase name or a list), moonVisible (true or false), at ("dawn", "dusk", "midnight", "moonrise", "moonset", "seasonStart").',
        ),
        p("from", "number?", "Where to start looking, as getEpoch(); default now."),
        p("horizon", "number?", "How far to look, in real seconds; default one game year (6 real days), at most 30 days."),
      ],
      returns:
        "start and end in seconds since 1970. When cond already holds at from, start is from. With at, the window is that moment (start equals end): the first such moment at which the other keys hold. nil when there is none.",
      more: [
        "An unknown key or value is an error that names the allowed ones.",
        "One game minute is one real second, a game hour a real minute, a game year six real days.",
      ],
      example:
        'local s = gameTimeFind({at = "moonrise", moon = {"waxing gibbous", "full"}})\nif s then\n  echo("Dead Knight moonrise in " .. math.floor((s - getEpoch()) / 60) .. " min")\nend',
    },
  ),
  fn(
    "localTime",
    "localTime([epoch]) → table",
    'The browser\'s local date and time of a real time, like Lua\'s os.date("*t"), which the sandbox does not have.',
    {
      params: [p("epoch", "number?", "Seconds since 1970; default now.")],
      returns: "A table: year, month (1–12), day, hour, min, sec, wday (1 = Sunday), yday (1 = 1 January).",
      example:
        'local s = gameTimeFind({season = "winter"})\nif s then\n  local t = localTime(s)\n  echo(string.format("Winter starts %d-%02d-%02d %02d:%02d", t.year, t.month, t.day, t.hour, t.min))\nend',
    },
  ),
  // Events.
  fn(
    "registerAnonymousEventHandler",
    "registerAnonymousEventHandler(event, fn) → id",
    'Calls fn(event, …) for an event: "gmcp.Char.Vitals", "sysLoadEvent", "sysSettingChanged", "sysConnectionEvent", "sysDisconnectionEvent", "sysPanesChanged", "sysGameTimeEvent" or a #event name such as "SESSION CONNECTED".',
    {
      params: [
        p(
          "event",
          "string",
          "The event name; case does not matter. Any name is accepted, but only the events in the Events and GMCP section fire.",
        ),
        p(
          "fn",
          "function",
          "Called with the event name, then the event's arguments.",
        ),
      ],
      returns: ID,
      more: [
        'sysSettingChanged fires for this script only when one of its @setting values changed (#script set, setSetting): fn(event, name, value). settings already holds the new value, so redraw from it.',
        'As in Mudlet, a GMCP message also raises every level above it, the outer one first: Char.Vitals raises "gmcp.Char", then "gmcp.Char.Vitals". A GMCP handler gets its own event name, then the full one; read the data from the gmcp table.',
      ],
      example:
        'registerAnonymousEventHandler("gmcp.Char.Vitals", function(event)\n  local hp = gmcp.Char.Vitals.hp\n  if hp and hp < 50 then cecho("<red>Low HP!<reset>") end\nend)',
    },
  ),
  fn(
    "killAnonymousEventHandler",
    "killAnonymousEventHandler(id)",
    "Removes an event handler.",
    {
      params: [
        p("id", "number", "The id registerAnonymousEventHandler returned."),
      ],
      returns: KILLED,
      example:
        'local h\nh = registerAnonymousEventHandler("gmcp.Char.Name", function()\n  echo("Welcome, " .. gmcp.Char.Name.name)\n  killAnonymousEventHandler(h)\nend)',
    },
  ),
  // Output.
  fn("send", "send(cmd)", "Sends cmd to the game as it is, without aliases.", {
    params: [p("cmd", "string", "One command. ; and # are not special here.")],
    example: 'send("kill orc")',
  }),
  fn(
    "expandAlias",
    "expandAlias(cmd)",
    "Runs cmd as if typed: profile and script aliases, ; and # commands.",
    {
      params: [
        p(
          "cmd",
          "string",
          "The text to run, like a line typed on the input line.",
        ),
      ],
      example: 'expandAlias("stand;flee")',
    },
  ),
  fn(
    "echo",
    "echo(text)",
    "Writes plain text to the game output. Triggers do not see it.",
    {
      params: [
        p("text", "string", "The text; each line break starts a new line."),
      ],
      more: [
        "Inside a trigger the text shows after the game line. Echoed lines are not recorded in runs.",
      ],
      example: 'echo("Looting is off.")',
    },
  ),
  fn(
    "cecho",
    "cecho(text)",
    "Writes coloured text: <red>, <white:blue>, <#ff8000>, <~gold> (adaptive), <b>bold</b>, <reset> and tt++ <F88ff00> / <118> codes.",
    {
      params: [
        p(
          "text",
          "string",
          "Text with colour tags in angle brackets; see the Output section for the list.",
        ),
      ],
      more: [
        "Anything in angle brackets that is not a colour tag is shown as text. Triggers do not see the output.",
      ],
      example: 'cecho("<green>Ready.<reset> Type <yellow>cl<reset> to loot.")',
    },
  ),
  fn(
    "print",
    "print(...)",
    "Writes its arguments to the game output, separated by tabs.",
    {
      params: [
        p(
          "...",
          "any",
          "Values to show. Strings and numbers as text, booleans as true/false, others by type name (nil, table).",
        ),
      ],
      example: 'print("kills:", store.get("kills"))',
    },
  ),
  fn(
    "uiMessage",
    "uiMessage(source, text)",
    "Writes a line to the UI messages pane: ▶ SOURCE: text.",
    {
      params: [
        p(
          "source",
          "string",
          "A short label, shown in capitals (at most 20 characters; empty gives SCRIPT).",
        ),
        p("text", "string", "The message."),
      ],
      example: 'uiMessage("loot", "Picked up the coins.")',
    },
  ),
  // Profile bridge.
  fn(
    "getVariable",
    "getVariable(name) → value",
    "Reads a tt++ variable of the profile ($name). nil when unset.",
    {
      params: [p("name", "string", "The variable name without $.")],
      returns:
        "The value as a string (use tonumber for numbers), or nil when the variable is not set.",
      example:
        'local target = getVariable("target")\nif target then send("kill " .. target) end',
    },
  ),
  fn(
    "setVariable",
    "setVariable(name, value)",
    "Sets a tt++ variable of the profile, as #variable does.",
    {
      params: [
        p("name", "string", "The variable name without $. Not empty."),
        p("value", "any", "A string, number or boolean; stored as text."),
      ],
      more: [
        "As in an action: the profile text is updated only for a variable the profile declares with #variable; any other lasts for the session.",
      ],
      example:
        'tempAlias("^t (\\\\w+)$", function()\n  setVariable("target", matches[2])\nend)',
    },
  ),
  fn(
    "export",
    "export(name, fn)",
    "Makes fn callable from the profile: #lua {script} {name} {args}.",
    {
      params: [
        p(
          "name",
          "string",
          "The name #lua uses; no spaces. Exporting the same name again replaces it.",
        ),
        p(
          "fn",
          "function",
          "Called with the rest of the #lua line as one string, or with no argument when there is none.",
        ),
      ],
      example:
        'export("heal", function(who)\n  send("cast \'cure light\' " .. (who or "me"))\nend)\n-- In the profile: #lua {healer} {heal} {Rasta}',
    },
  ),
  // Data.
  {
    name: "store",
    kind: "table",
    sig: "store",
    doc: "Data this script keeps between sessions: store.get(key) and store.set(key, value).",
    more: [
      "Each script has its own store. It is kept in the browser and survives reloads and new releases; deleting the script deletes it. A Duplicate starts with an empty store.",
    ],
    example: 'local n = (store.get("deaths") or 0) + 1\nstore.set("deaths", n)',
  },
  fn(
    "store.get",
    "store.get(key) → value",
    "A value saved with store.set, or nil.",
    {
      params: [p("key", "string", "The key it was saved under.")],
      returns:
        "A copy of the saved value, or nil. Changing a table you got does not change the store until you store.set it again.",
      example: 'local kills = store.get("kills") or 0',
    },
  ),
  fn(
    "store.set",
    "store.set(key, value)",
    "Saves a string, number, boolean or table under key. nil removes it.",
    {
      params: [
        p("key", "string", "The key."),
        p(
          "value",
          "any",
          "A string, number, boolean or a table of them (copied); nil removes the key. Functions are not kept.",
        ),
      ],
      more: [
        "The value is in memory at once and written to the browser's storage about a second later, and when the page is hidden.",
      ],
      example:
        'store.set("kills", 12)\nstore.set("friends", { "Rasta", "Ithilwen" })',
    },
  ),
  // Map marks (ADR 0057).
  fn(
    "mapMark",
    "mapMark(target, opts, fn) → handle",
    "Marks rooms on the Map pane for a while: they blink in a colour, with arrows when they are off the view. target is a list of room ids or a query by a room's text, {name = …, lines = {…}, exits = \"Exits: …\", max = 20}.",
    {
      params: [
        p("target", "table", "Room ids (from mapFind or mapSearch; at most 200), or {name, lines, exits, max}: the room's name as shown, the lines after it (they narrow by the description), its Exits: line, and the most rooms (default 20, at most 50; nearest to you first)."),
        p("opts", "table?", "color (a colour name, #rrggbb or r,g,b; default magenta), duration (seconds, default 30, at most 600; 0: until mapUnmark or the script stops, blinking all the while), fade (seconds of fading at the end, default 10), blink and arrows (default true), label (a short text at the first room), linger (seconds the mark then stays, steady and a little dimmer, with its arrows and label; default 0, at most 600), focus (true: zoom out to show you and the rooms; the view comes back when the duration is over (before any linger), unless you moved it. \"move\": zoom out once; at your first move to another room the zoom comes back and the map follows you, the mark stays)."),
        p("fn", "function?", "Called once with (count, total, ids): how many rooms were marked, how many matched, and their ids. count is 0 when nothing matched."),
      ],
      returns: "A handle for mapUnmark, or nil and why (\"map off\" when the Map pane is off or has no map).",
      more: [
        "Room ids are map room numbers, valid for the map that is loaded now. A script has at most 8 marks at a time; its marks go when it stops. Marks are not in runs or replays.",
      ],
      example:
        'local h, why = mapMark({name = "The Prancing Pony"}, {color = "orange", duration = 15, focus = true},\n  function(count, total) echo(count .. " of " .. total .. " marked") end)\nif not h then echo("No mark: " .. why) end',
    },
  ),
  fn(
    "mapUnmark",
    "mapUnmark(handle) → boolean",
    "Takes a mark from mapMark away before its time is up.",
    {
      params: [p("handle", "number", "What mapMark returned.")],
      returns: "true when the mark was still there.",
      example: "mapUnmark(h)",
    },
  ),
  fn(
    "mapFind",
    "mapFind(query, fn)",
    "Finds map rooms by a room's text, nearest to you first, and calls fn(ids, total).",
    {
      params: [
        p("query", "table", "{name, lines, exits, max}, as mapMark's query."),
        p("fn", "function", "Called once with the room ids (a list) and how many matched."),
      ],
      returns: "true, or nil and why (\"map off\").",
      example: 'mapFind({name = "Bree Market Square"}, function(ids, total)\n  echo(total .. " rooms; marking the nearest")\n  if ids[1] then mapMark({ids[1]}, {duration = 10}) end\nend)',
    },
  ),
  fn(
    "mapSearch",
    "mapSearch(query, fn)",
    "Searches the map like MMapper's Find Rooms and calls fn(results, total, here): the matching rooms, nearest first by the shortest path from your room, with the way there as text.",
    {
      params: [
        p("query", "table", "{text, field, case, regex, max}: text to find anywhere in the field; field \"name\" (default), \"desc\", \"contents\", \"note\", \"area\", \"exits\" (door names), \"flags\" (aggmob, herb, door, climb … or in words, aggressive mob) or \"all\"; case = true makes case count; regex = true takes text as a regular expression; max, the most results (default 200, at most 500)."),
        p("fn", "function", "Called once with results (a list of {id, name, area, note, steps, dirs}; steps and dirs nil without a path or when your room is unknown), total (every match) and here (your room's id, or nil)."),
      ],
      returns: "true, or nil and why (\"map off\", or \"bad regex: …\" for a regular expression that does not compile).",
      more: [
        "dirs is the way in runs, such as 3e n 2u, and \"\" in your own room. Paths cost as in MMapper (terrain, doors, climbs, random exits, rooms you cannot ride in, death traps). Rooms without a path come after the others, nearest first.",
      ],
      example: 'mapSearch({text = "herb", field = "note", max = 5}, function(results, total)\n  for _, r in ipairs(results) do echo(r.name .. ": " .. (r.dirs or "no path") .. "\\n") end\nend)',
    },
  ),
  fn(
    "mapPath",
    "mapPath(id, fn)",
    "The shortest way from your room to a room: fn(dirs, steps), or fn(nil) when there is none (or your room is unknown).",
    {
      params: [p("id", "number", "A room id (from mapSearch or mapFind)."), p("fn", "function", "Called once with the direction text (3e n 2u) and the number of moves.")],
      returns: "true, or nil and why (\"map off\").",
      example: 'mapPath(id, function(dirs, steps) echo(dirs and (steps .. " moves: " .. dirs) or "No way there.") end)',
    },
  ),
  fn(
    "mapRoom",
    "mapRoom(id, fn)",
    "A map room's details: fn(room), or fn(nil) for no such room.",
    {
      params: [
        p("id", "number", "A room id (from mapSearch or mapFind)."),
        p("fn", "function", "Called once with {id, name, area, desc, contents, note, terrain, x, y, z, exits, flags}: exits a list of {dir, to, door, flags} (door: the door's name, \"\" without one, nil for no door), flags the mob and load flags in words."),
      ],
      returns: "true, or nil and why (\"map off\").",
      example: 'mapRoom(id, function(r) if r then echo(r.name .. " (" .. r.terrain .. ")") end end)',
    },
  ),
  // Panes (ADR 0053).
  fn(
    "createPane",
    "createPane{id, title, short, dock, lane, rows, cols, border, cross, tooltip, outline, anchor, temporary, at, group, grid} → pane",
    "Makes the script's own pane and returns it. It docks, floats, toggles and is coloured like the built-in panes, and WebCockpit remembers where the player puts it.",
    {
      params: [
        p("id", "string", "The pane's id within the script: 1 to 32 letters, digits, _ or -."),
        p("title", "string?", "The frame title (default: the id). pane:setTitle changes it."),
        p("short", "string?", "A short name of 1 to 8 characters for compact lists of panes (getPanes). Default: the first four letters and digits of the title, in capitals."),
        p("dock", "string?", "Where it goes the first time: \"right\" (default), \"left\", \"top\", \"bottom\" or \"float\"."),
        p("lane", "string?", "\"own\": the first time, the pane gets a lane of its own at the screen edge of its dock (a row of the top or bottom dock, a column at the side), as high (or wide) as rows (cols) plus its heading (a bare pane has none). Not for a float or a temporary pane."),
        p("rows", "number?", "Wanted height in rows (default 8): in a side dock and a float."),
        p("cols", "number?", "Wanted width in columns (default 30): in the top or bottom dock and a float."),
        p("border", "boolean?", "false: a bare pane. In a dock it has no heading, every time the script creates it, whatever the player set (a dock draws one look for all its panes, ADR 0178); floating, it has no lantern frame the first time, and the player can turn the frame on with the pane's Border button. A bare pane in the top or bottom dock can be a single row; drag it by its top row, past a few pixels (a click there is the pane's own). On hover a bare pane's close cross shows over the last cells of its top row (one in from the right edge)."),
        p("cross", "boolean?", "false: no close cross on hover, for a pane whose top row ends in buttons, such as a one-row bar. The player turns it off in the Panes box, your script with pane:hide(). Not for a temporary pane. Default true: the cross shows over the last cells of the top row while the pane is hovered, over whatever is there, so keep a link out of them (it cannot be clicked while the cross covers it)."),
        p("tooltip", "boolean?", "Accepted and ignored: it once showed the title in a small tag on hover (gone). Old scripts that pass it still run."),
        p("outline", "boolean?", "false: while the pane has no frame, hovering it draws no outline around it, for a bar that should stay flat. Default true: a thin outline shows where the borderless pane ends."),
        p("anchor", "string?", "Where the view sticks when the lines do not fit: \"bottom\" (default, a console: it follows new lines while scrolled to the end) or \"top\" (a list: it stays at the first line)."),
        p("temporary", "boolean?", "true for a short-lived pane, such as a choice: it floats over the game text at rows × cols, above the other panes, is never listed in Options, and its close cross closes it (pane:close)."),
        p("at", "string?", "A temporary pane's place until the player moves it: \"center\" (default), \"top\", \"bottom\" (just above the input line), \"left\", \"right\", or a corner: \"top-left\", \"top-right\", \"bottom-left\", \"bottom-right\". Corners let several panes open side by side."),
        p("group", "string?", "Temporary panes only: panes of the script with the same group are tiled together from at's corner (top-left by default), in the order they opened, with no gaps; a closed one's place is taken by the ones after it. Dragging one moves the whole group, resizing one sets the size of all; both are kept on this device (the Standard layout in the Panes box forgets them)."),
        p("grid", "table?", "A group's grid: {cols = 2} (default 2, at most 8). The panes go row by row; fewer columns when they do not fit the game text."),
      ],
      returns: "The pane, an object whose methods are called with a colon: pane:echo(\"text\").",
      more: [
        "dock, lane, border, rows and cols only place a new pane. After that the pane stays where the player docked, floated or resized it, also after a reload, a restart or a layout picked in the Panes box for the other panes; the Panes box lists it with its title and script, to switch it off. Docked, it takes the dock's look (the Dock button sets it for every dock at once); floating, its own pane buttons colour it or drop its border, and that colour and border come back each time it floats.",
        "The pane shows while the script runs. Turning the script off or saving it takes the pane away (it comes back where it was when the script creates it again). Calling createPane with an id the script already has returns the same pane.",
        "Rows and columns count from 1. Text wider than the pane is cut. More lines than fit scroll (wheel, touchpad, touch), with one row telling how many are hidden: on top for anchor = \"bottom\", at the bottom for \"top\"; a click on it goes back. A pane keeps at most 500 lines.",
        "A temporary pane ignores dock and never docks: it comes and goes, and docking it would move the other panes each time. The player can move and resize it; that place is kept on this device for the next time a pane of the same script and id opens (the Standard layout in the Panes box forgets it). It is in runs like any pane. Its id is apart from the ordinary panes': a temporary and an ordinary pane may share an id. createPane with an id the script already has returns that pane, temporary or not.",
      ],
      example:
        'local pane = createPane{id = "hp", title = "Health", dock = "right", rows = 3}\npane:gauge(1, {value = 80, max = 120, color = "green", label = "HP 80/120"})',
    },
  ),
  fn(
    "pane:clear",
    "pane:clear()",
    "Empties the pane: every line and link goes.",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      example: 'pane:clear()\npane:echo("Nothing to show.")',
    },
  ),
  fn(
    "pane:echo",
    "pane:echo(text)",
    "Appends plain text to the pane. A \\n starts a new line.",
    {
      params: [p("pane", "pane", "A pane from createPane."), p("text", "string", "The text, as is (angle brackets are text).")],
      more: [
        "Text goes on the end of the last line, as Mudlet's echo: pane:echo(\"a\") then pane:echo(\"b\\n\") gives one line ab, and the next echo starts a new line. Use pane:setLine to replace a row instead.",
      ],
      example: 'pane:echo("Kills: " .. kills .. "\\n")',
    },
  ),
  fn(
    "pane:cecho",
    "pane:cecho(text)",
    "Appends coloured text to the pane, with the colour tags of cecho. A \\n starts a new line.",
    {
      params: [p("pane", "pane", "A pane from createPane."), p("text", "string", "Text with colour tags such as <red>, <~gold>, <b> or <reset>, and the pane's shades such as <@dim> (see the Panes chapter).")],
      example: 'pane:cecho("<green>ready<reset>\\n")',
    },
  ),
  fn(
    "pane:setLine",
    "pane:setLine(row, text)",
    "Replaces one row with coloured text (the cecho tags). Rows past the end are added as empty lines.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1 (at most 500)."),
        p("text", "string", "Text with colour tags, the pane's shades (<@dim>) too; a \\n becomes a space."),
      ],
      more: ["The row's links go with its old text: add them again with pane:setLink after redrawing the row."],
      example: 'pane:setLine(1, "<b>Mercenaries</b>")\npane:setLine(2, "Bob  <yellow>waiting")',
    },
  ),
  fn(
    "pane:gauge",
    "pane:gauge(row, {value, max, color, label, col, width, align, track})",
    "Draws a bar on one row, like the bars of the Group pane: value of max filled, label over it. Without col and width it fills the whole row; with them it covers part of the row, so one row can hold several bars and text.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1."),
        p(
          "gauge",
          "table",
          "value and max (numbers; max defaults to 100), color (a colour name such as \"red\", \"<#ff8800>\" or \"orange\"; default green; not the pane's shades), label (text over the bar), col (the first column, from 1), width (cells; default to the pane's right edge), align (\"center\", the default, \"left\" or \"right\": where the label sits) and track (the colour of the unfilled part, or false for none).",
        ),
      ],
      more: [
        "The fill is in whole cells. Its colour is washed to a pastel on a light pane, as the Group bars; pane:fillColor gives that colour. The unfilled part takes the pane's track shade, so the bar follows the pane colour.",
        "Without col and width the bar is the whole row: like setLine, it replaces the row, its links and its fields.",
        "With col or width the bar goes under the row's text: the row keeps its text, links and fields, and a bar it overlaps goes. A text cell shows its character over the bar, on the bar's colour unless the text has a background of its own; a space without a background lets the bar and its label show through. pane:setText keeps the bars; pane:setLine and pane:clear remove them.",
      ],
      example:
        'pane:gauge(2, {value = 30, max = 60, color = "orange", label = "30 min left"})\n-- Three bars on one row, the name over them.\npane:gauge(3, {col = 1, width = 10, value = hp, max = maxhp, color = "#005a18"})\npane:gauge(3, {col = 11, width = 10, value = mana, max = maxmana, color = "#0000aa"})\npane:gauge(3, {col = 21, value = mv, max = maxmv, color = "#5a3c1e"})\npane:setText(3, 1, "<@text>Gimli")',
    },
  ),
  fn(
    "pane:cechoLink",
    "pane:cechoLink(text, fn, hint, opts)",
    "Appends coloured text that calls fn when it is clicked, with hint as its tooltip.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("text", "string", "Text with colour tags and the pane's shades; it goes on the end of the last line, as pane:cecho (a \\n becomes a space)."),
        p("fn", "function", "Called with no arguments on a click."),
        p("hint", "string?", "The tooltip shown while the pointer is over the link; \\n breaks it into lines."),
        p("opts", "table?", "{hover = \"band\" | \"lighten\" | \"none\"}: how this link looks under the pointer (default: the pane's, see pane:setHover)."),
      ],
      more: [
        "The pointer turns into a hand over a link and the link lights up (pane:setHover chooses how). Links do nothing in the log player and the HTML replay, but keep their tooltips and their hover look.",
      ],
      example: 'pane:cechoLink("<u>[pay]</u>", function()\n  send("pay mercenary")\nend, "Pay the mercenary")',
    },
  ),
  fn(
    "pane:setLink",
    "pane:setLink(row, col, len, fn, hint, opts)",
    "Makes len cells of a row, from column col, call fn when clicked, with hint as their tooltip. Any span, down to one cell.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1."),
        p("col", "number", "The first column, from 1."),
        p("len", "number", "How many cells, at least 1."),
        p("fn", "function?", "Called with no arguments on a click; nil for a tooltip only (not clickable, no hover look)."),
        p("hint", "string?", "The tooltip."),
        p("opts", "table?", "{hover = \"band\" | \"lighten\" | \"none\"}: how this link looks under the pointer (default: the pane's, see pane:setHover)."),
      ],
      more: [
        "The cells need no text. A link replaces the links it overlaps on that row; pane:setLine, pane:gauge and pane:clear remove the row's links.",
        "Hovering is steady: when the pane is redrawn, a link at the same row, column and length keeps its band and its open tooltip, whose text updates when the hint changed. So a countdown's hint can be set again every second.",
      ],
      example: 'pane:setLine(3, "[x] Bob")\npane:setLink(3, 2, 1, function()\n  send("order bob leave")\nend, "Send Bob away")',
    },
  ),
  fn(
    "pane:setHover",
    "pane:setHover(style)",
    "Chooses how the pane's links look under the pointer: \"band\" (the default) draws them in the pane's glow band, \"lighten\" makes their own text and background a step lighter, \"none\" leaves them as they are (the pointer and the tooltip still show).",
    {
      params: [p("pane", "pane", "A pane from createPane."), p("style", "string?", "\"band\", \"lighten\" or \"none\"; nil is \"band\".")],
      more: [
        "It applies to every link of the pane that has no hover of its own, also the ones already there. A link chooses its own with the opts of pane:setLink or pane:cechoLink: {hover = \"none\"}.",
        "\"lighten\" suits buttons drawn with their own background, such as <@bg:@glow> and <@mid:@track>: the band would hide their colours. The log player and the HTML replay show the same look.",
      ],
      example: 'pane:setHover("lighten")\npane:setLine(1, "<@bg:@glow> ON <reset> <@mid:@track> OFF ")\npane:setLink(1, 1, 4, function() send("on") end, "On")\npane:setLink(1, 6, 5, function() send("off") end, "Off", {hover = "none"})',
    },
  ),
  fn(
    "pane:setText",
    "pane:setText(row, col, text)",
    "Writes text over the cells of a row from column col, keeping the row's other cells, its links and its text fields. For a counter or a status cell that changes often.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1 (a text row, not a full-row gauge; bars from pane:gauge with col stay under the text)."),
        p("col", "number", "The first column, from 1; a shorter row is padded with spaces."),
        p("text", "string", "Text with colour tags and the pane's shades (<@dim>)."),
      ],
      more: ["Writing what is already there changes nothing, so it costs no redraw."],
      example: 'pane:setLine(1, " HP:      [rest]")\npane:setLink(1, 11, 6, function() send("rest") end, "Rest")\npane:setText(1, 6, "<green>120")',
    },
  ),
  fn(
    "pane:setInput",
    "pane:setInput(row, col, len, opts) → field",
    "Puts an editable one-line text field on len cells of a row, from column col, and returns it. Enter, Esc and typing call the functions in opts.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1."),
        p("col", "number", "The first column, from 1."),
        p("len", "number", "How many cells wide, at least 1. Longer text scrolls inside the field."),
        p(
          "opts",
          "table?",
          "value (the text to start with), placeholder (grey text while it is empty), maxLength (most characters), onSubmit(text) (Enter), onCancel() (Esc), onChange(text) (each edit), onBlur(text) (the field lost the keyboard to a click elsewhere, not by Enter or Esc) and onKey(key) (Up, Down, PgUp, PgDn, Tab, Shift+Tab: ArrowUp, ArrowDown, PageUp, PageDown, Tab, Shift+Tab, and the keys of keys). keys: a list of more key names for onKey, as tempKey names them (e.g. {\"Ctrl+F\"}): macros and script keys do not run while the field has the keyboard, so a script's own toggle key can come here instead.",
        ),
      ],
      returns: "A field: field:focus(), field:select(), field:value(), field:setValue(text), field:remove().",
      more: [
        "The field is drawn opaque on a band in the pane's own shades; the row's text under it is hidden while it is there. A click on it, or field:focus(), takes the keyboard from the input line; Enter, Esc, a click elsewhere or the pane closing give it back. While the field has the keyboard, nothing typed reaches the game, macros or keys bound with tempKey.",
        "pane:setLine, pane:gauge and pane:clear on its row remove the field, as they remove links: write the row's text first, then add the field, and redraw other rows around it. The log player and the HTML replay show the field's text, not editable.",
      ],
      example:
        'pane:setLine(1, "Name: ")\nlocal name = pane:setInput(1, 7, 12, {\n  value = "home",\n  onSubmit = function(text) echo("You typed " .. text) end,\n  onCancel = function() pane:close() end,\n})\nname:select()',
    },
  ),
  fn(
    "field:focus",
    "field:focus()",
    "Gives the keyboard to the text field (from pane:setInput), with the cursor after its text.",
    {
      params: [p("field", "field", "A field from pane:setInput.")],
      more: ["A field that is not on screen yet (a new pane) takes the keyboard once it is drawn."],
      example: "name:focus()",
    },
  ),
  fn(
    "field:select",
    "field:select()",
    "Gives the keyboard to the text field with all its text selected, so typing replaces it.",
    {
      params: [p("field", "field", "A field from pane:setInput.")],
      example: "name:select()",
    },
  ),
  fn(
    "field:value",
    "field:value() → string",
    "The field's text now; nil once the field is gone.",
    {
      params: [p("field", "field", "A field from pane:setInput.")],
      returns: "The text, or nil.",
      example: 'local text = name:value()',
    },
  ),
  fn(
    "field:setValue",
    "field:setValue(text)",
    "Replaces the field's text (one line, cut to its maxLength). onChange is not called.",
    {
      params: [p("field", "field", "A field from pane:setInput."), p("text", "string", "The new text.")],
      example: 'name:setValue("")',
    },
  ),
  fn(
    "field:remove",
    "field:remove()",
    "Takes the field away; the keyboard goes back to the input line if the field had it. Its methods then do nothing.",
    {
      params: [p("field", "field", "A field from pane:setInput.")],
      example: "name:remove()",
    },
  ),
  fn(
    "pane:setCheckbox",
    "pane:setCheckbox(row, col, opts) → toggle",
    "Draws a checkbox, [ ] Label, from column col of a row and returns it. A click or a tap on it flips it ([x]) and calls opts.onChange(checked).",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1."),
        p("col", "number", "The first column, from 1."),
        p("opts", "table?", "label (colour tags allowed), checked (default false), hint (a tooltip) and onChange(checked)."),
      ],
      returns: "A toggle: toggle:checked(), toggle:set(on), toggle:remove().",
      more: ["It is text under a link: setLine, gauge and clear on its row remove it, as they remove links. Runs show it as text."],
      example: 'local cs = pane:setCheckbox(2, 1, {label = "Case sensitive", onChange = function(on) caseSensitive = on end})',
    },
  ),
  fn(
    "pane:setRadio",
    "pane:setRadio(row, col, opts) → toggle",
    "Draws a radio button, ( ) Label, or (•) Label when chosen. Of the radio buttons of one group in the pane one is chosen at a time: a click chooses this one and calls opts.onChange(value).",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number", "The row, from 1."),
        p("col", "number", "The first column, from 1."),
        p("opts", "table", "group (a name, required), value (what onChange gets; default the label), label (colour tags allowed), checked, hint (a tooltip) and onChange(value)."),
      ],
      returns: "A toggle: toggle:checked(), toggle:set(on), toggle:remove().",
      example: 'for i, f in ipairs({"name", "desc", "note"}) do\n  pane:setRadio(1, i * 8 - 7, {group = "field", value = f, label = f, checked = f == field,\n    onChange = function(v) field = v end})\nend',
    },
  ),
  fn(
    "toggle:checked",
    "toggle:checked() → boolean",
    "Whether the checkbox or radio button is checked; nil once it is gone.",
    {
      params: [p("toggle", "toggle", "A toggle from pane:setCheckbox or pane:setRadio.")],
      returns: "true, false, or nil.",
      example: "if cs:checked() then echo(\"case counts\") end",
    },
  ),
  fn(
    "toggle:set",
    "toggle:set(on)",
    "Checks or unchecks it and redraws it; onChange is not called. A radio button set on unchooses the others of its group.",
    {
      params: [p("toggle", "toggle", "A toggle from pane:setCheckbox or pane:setRadio."), p("on", "boolean", "Checked or not.")],
      example: "cs:set(false)",
    },
  ),
  fn(
    "toggle:remove",
    "toggle:remove()",
    "Takes the checkbox or radio button away and blanks its cells. Its methods then do nothing.",
    {
      params: [p("toggle", "toggle", "A toggle from pane:setCheckbox or pane:setRadio.")],
      example: "cs:remove()",
    },
  ),
  fn(
    "pane:size",
    "pane:size() → rows, cols",
    "The pane's content size in cells now: rows and columns. Both are 0 while the pane is not shown.",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      returns: "rows, cols (two numbers).",
      example: 'local rows, cols = pane:size()\npane:setLine(1, string.rep("-", cols))',
    },
  ),
  fn(
    "pane:onResize",
    "pane:onResize(fn)",
    "Calls fn(rows, cols) when the pane's size changes, also when it is first shown. nil removes the handler.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("fn", "function?", "Called with the new rows and cols; nil removes it."),
      ],
      more: ["It is not called while the pane is hidden; pane:size() then gives 0, 0."],
      example: 'pane:onResize(function(rows, cols)\n  pane:setLine(1, string.rep("=", cols))\nend)',
    },
  ),
  fn(
    "pane:theme",
    "pane:theme() → table",
    "The pane's colours now, as #rrggbb: for drawing in the pane's own look, such as a bar's track or a text colour that suits a light pane.",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      returns:
        "A table: light (true on a light, paper pane), bg (the pane's background), fg (the colour of text without a colour tag) and shades, a table of the pane's shades by their tag names: track, dim, mid, bg, text, label and glow, as <@track> … <@glow>. nil once the pane is closed.",
      more: [
        "The colours change when the player picks another pane colour or theme in Options; pane:onTheme tells you. Colour tags such as <@dim> follow by themselves, so most panes need no theme.",
      ],
      example: 'local th = pane:theme()\nif th.light then\n  pane:setLine(1, "<@text>paper")\nend',
    },
  ),
  fn(
    "pane:fillColor",
    "pane:fillColor(color) → string",
    "The colour pane:gauge fills a bar with for color: as is on a dark pane, washed to a pastel on a light one. For drawing bars of your own with background tags.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("color", "string", "A colour name, as pane:gauge's color: \"red\", \"ansi_red\", \"<#ff8800>\" or \"#ff8800\"."),
      ],
      returns: "The colour as #rrggbb; nil once the pane is closed.",
      more: ["Like the theme it changes with the pane's colour: redraw in pane:onTheme."],
      example: 'pane:setText(1, 1, "<:" .. pane:fillColor("#0000aa") .. ">    ")',
    },
  ),
  fn(
    "pane:onTheme",
    "pane:onTheme(fn)",
    "Calls fn(theme) when the pane's colours change: another pane colour, terminal colour or theme in the settings. theme is what pane:theme() returns. nil removes the handler.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("fn", "function?", "Called with the new theme; nil removes it."),
      ],
      more: ["It is called once per change, also while the pane is hidden, and not when you set it: draw once yourself first."],
      example: '-- A bar of your own, in the gauge colour for this pane.\nlocal function draw()\n  pane:setText(1, 1, "<:" .. pane:fillColor("#0000aa") .. ">      ")\nend\ndraw()\npane:onTheme(draw)',
    },
  ),
  fn(
    "wrapText",
    "wrapText(text, width, indent) → table",
    "Word-wraps text to width cells, for a pane: returns the lines as a list, each ready for pane:setLine. Colour tags work and take no cells.",
    {
      params: [
        p("text", "string", "The text; colour tags (and pane shades such as <@dim>) work. A \\n always starts a new line."),
        p("width", "number", "The most cells per line, usually cols from pane:size() or onResize. Under 1 or nil: the text is only split at \\n."),
        p("indent", "number?", "Spaces before every line after the first of a paragraph (a hanging indent); they count toward width. Default 0."),
      ],
      returns: "A list of strings, from 1.",
      more: [
        "Lines break at spaces, and the spaces at a break go; a word wider than the line is cut. A line that starts in a colour (or background) opens it again, so each line looks right on its own row.",
      ],
      example: 'pane:onResize(function(rows, cols)\n  pane:clear()\n  for i, l in ipairs(wrapText(msg, cols, 2)) do pane:setLine(i, l) end\nend)',
    },
  ),
  fn(
    "pane:onWheel",
    "pane:onWheel(fn)",
    "Calls fn(dx, dy) when the wheel or the touchpad scrolls over the pane, in whole cells: dx sideways (positive = right), dy up and down (positive = down). Return true to take the scroll; nil removes the handler.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("fn", "function?", "Called with the steps in cells; true from it takes the scroll. nil removes it."),
      ],
      returns: "Nothing. fn returns true to take the scroll, anything else leaves it to the pane.",
      more: [
        "Small touchpad moves add up: fn is called once they make a whole cell. Shift with the mouse wheel scrolls sideways. Ctrl with the wheel (zoom) never reaches fn.",
        "When fn returns true the pane does not scroll its own lines and the browser does nothing with the scroll (no going back a page on a sideways swipe). Return false or nothing to leave it to them.",
      ],
      example: 'local first = 1\npane:onWheel(function(dx, dy)\n  first = math.max(1, first + dx)\n  pane:setLine(1, "from column " .. first)\n  return true\nend)',
    },
  ),
  fn(
    "pane:show",
    "pane:show()",
    "Switches the pane on, as its switch in the Panes box does.",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      more: [
        "On and off are the player's setting, kept across sessions; the close cross switches a pane off too. A temporary pane's on and off are kept only while it is open.",
      ],
      example: 'tempAlias("^merc$", function()\n  if pane:visible() then pane:hide() else pane:show() end\nend)',
    },
  ),
  fn(
    "pane:hide",
    "pane:hide()",
    "Switches the pane off, as its close cross does. The script keeps writing to it.",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      example: "pane:hide()",
    },
  ),
  fn(
    "pane:visible",
    "pane:visible() → boolean",
    "true when the pane is switched on (it may still lack room in a small window).",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      returns: "true or false.",
      example: 'if not pane:visible() then echo("The pane is off; pane:show() brings it back.") end',
    },
  ),
  fn(
    "pane:setTitle",
    "pane:setTitle(text)",
    "Changes the title in the pane's frame and in the Panes box.",
    {
      params: [p("pane", "pane", "A pane from createPane."), p("text", "string", "The new title (at most 60 characters).")],
      example: 'pane:setTitle("Mercenaries (" .. count .. ")")',
    },
  ),
  fn(
    "pane:close",
    "pane:close()",
    "Takes the pane away. Its methods then do nothing; createPane with the same id makes a new pane.",
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      more: [
        "For an ordinary pane, close is not hide: the pane leaves the screen until the script calls createPane again, and keeps its place, colour and on/off for then. A temporary pane is gone.",
        "pane:onClose is not called: it is for the player's close cross.",
      ],
      example: 'local pick = createPane{id = "pick", title = "Pick", temporary = true, rows = 2, cols = 24}\ntempTimer(5, function() pick:close() end)',
    },
  ),
  fn(
    "pane:onClose",
    "pane:onClose(fn)",
    "Calls fn() when the player closes a temporary pane with its close cross. nil removes the handler.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("fn", "function?", "Called with no arguments, after the pane is gone; nil removes it."),
      ],
      more: [
        "Only for a temporary pane: an ordinary pane's close cross hides it (as pane:hide()). Not called by pane:close() or when the script stops.",
      ],
      example: 'pick:onClose(function()\n  echo("No choice made.")\nend)',
    },
  ),
  fn(
    "pane:dock",
    "pane:dock() → string",
    'Where the pane is now: "left", "right", "top", "bottom" or "float" (a temporary pane is always "float").',
    {
      params: [p("pane", "pane", "A pane from createPane.")],
      returns: "The dock name or \"float\"; nil after pane:close().",
      more: ["The player can move the pane at any time; redraw from sysPanesChanged or pane:onResize to follow it."],
      example: 'local side = pane:dock() == "left" or pane:dock() == "right"',
    },
  ),
  fn(
    "pane:wantSize",
    "pane:wantSize(rows, cols) → boolean",
    "Asks for a content size for the pane where it is docked now: rows in a side dock; in the top or bottom dock rows set its lane's height when it is alone in the lane, and cols its width along the lane.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("rows", "number", "Wanted rows, from 1."),
        p("cols", "number?", "Wanted columns (the top and bottom docks)."),
      ],
      returns: "true when the request applies where the pane is, false for a float or a temporary pane.",
      more: [
        "Asking again for the same size at the same place changes nothing, so a size the player dragged stays until the script asks for another. A float keeps the size the player gave it.",
      ],
      example: "pane:wantSize(#lines)",
    },
  ),
  fn(
    "pane:setGrip",
    "pane:setGrip(row, col, len)",
    "Makes len cells of a row, from column col, a grip that drags the pane: the pointer turns into a grabbing hand there, and a press starts a move at once, as on the title row. For a pane without a frame, or any row of one.",
    {
      params: [
        p("pane", "pane", "A pane from createPane."),
        p("row", "number?", "The row, from 1; nil removes the grip."),
        p("col", "number", "The first column, from 1."),
        p("len", "number?", "How many cells, at least 1 (default 1)."),
      ],
      more: [
        "One grip per pane: a new one replaces the old. It belongs to the pane, not to the row's text, so pane:setLine and pane:clear keep it; pane:setGrip(nil) removes it.",
        "A press on the grip is never a click: put no link there. Draw something that says \"drag here\", such as a dim <@mid>∷. In the log player and the HTML replay the grip does nothing.",
      ],
      example: 'pane:setLine(1, "<@mid>∷<reset> [a] [b]")\npane:setGrip(1, 1, 2)',
    },
  ),
  fn(
    "getPanes",
    "getPanes() → list",
    "Every pane in the Panes box's order: the built-in panes, then the panes of the scripts that run. Temporary panes are not listed.",
    {
      params: [],
      returns:
        "A list of tables {id, title, short, on, shown, dock, script, own}: on is the player's on/off, shown is true when it is on the screen now (on and room for it), dock is \"left\", \"right\", \"top\", \"bottom\" or \"float\", script names the script that owns it (nil for a built-in pane) and own is true for this script's own panes.",
      more: [
        "The built-in panes' ids are character, timers, group, comm, ui, map and statistics, with the short names CHAR, TIME, GRP, COMM, UI, MAP and STAT; a script pane's id is script/id. The event sysPanesChanged tells when the list changes.",
      ],
      example: 'for _, p in ipairs(getPanes()) do\n  if not p.own then echo(p.short .. (p.on and " on" or " off") .. "\\n") end\nend',
    },
  ),
  fn(
    "setPaneOn",
    "setPaneOn(id, on) → boolean",
    "Switches any pane on or off, as its close cross and the Panes box do.",
    {
      params: [
        p("id", "string", "A pane id from getPanes (\"comm\", \"merc/main\")."),
        p("on", "boolean", "true to show it, false to hide it."),
      ],
      returns: "true, or false when there is no such pane now (an unknown id, a temporary pane, or a pane of a script that is not running).",
      example: 'setPaneOn("map", false)',
    },
  ),
  v(
    "settings",
    "settings.<name>",
    "The values of the header's @setting lines (read-only). The player changes one on the Scripts page or with #script set {script} {setting} {value}.",
    {
      more: [
        "An unset setting has its default. When a setting changes, settings shows the new value at once, without a reload, so read settings.<name> when you need it instead of copying it once at load. The event sysSettingChanged (name, value) tells the script when one changed, for example to redraw a pane.",
      ],
      example:
        '-- @setting  auto  boolean true "Loot after kills"\nif settings.auto then send("get coins all.corpse") end',
    },
  ),
  fn(
    "setSetting",
    "setSetting(name, value)",
    "Saves one of this script's own @setting values, as #script set does. settings.<name> shows it once saved.",
    {
      params: [
        p(
          "name",
          "string",
          "A setting the header declares with @setting; another name is an error.",
        ),
        p(
          "value",
          "any",
          "A string, number or boolean, converted to the setting's type. A number must be inside the setting's range, a choice one of its options.",
        ),
      ],
      more: [
        "The save takes a moment: settings.<name> still has the old value right after the call. A value that does not convert gives a UI message.",
      ],
      example:
        'tempAlias("^autoloot (on|off)$", function()\n  setSetting("auto", matches[2] == "on")\nend)',
    },
  ),
  v(
    "scriptName",
    "scriptName",
    "This script's name, as on the Scripts page (a Duplicate has its own).",
    {
      example:
        'echo("Change it with #script set " .. scriptName .. " delay 1")',
    },
  ),
  v(
    "gmcp",
    "gmcp.<Package>.<Message>",
    "The last GMCP data from MUME, as in Mudlet: gmcp.Char.Vitals.hp, gmcp.Room.Info.name … (read-only).",
    {
      more: [
        'Char.Vitals and Char.StatusVars merge key by key into their last value, since MUME sends only what changed; a JSON null removes a key. Every other message replaces its last value (Group.Update is one member: read the group from state.group). A JSON null field is left out (nil); false is kept. Group.Remove and Room.Chars.Remove are bare numbers, an id. GMCP from before the first script loaded is there; the table is cleared when a new connection starts. Names with a dash need brackets: gmcp.Char.Vitals["hp-string"].',
        "A package that has not arrived is nil: test gmcp.Char before you read gmcp.Char.Vitals outside a GMCP handler.",
      ],
      example:
        'local v = gmcp.Char and gmcp.Char.Vitals\nif v and v.hp then\n  echo("HP " .. v.hp .. "/" .. (v.maxhp or "?"))\nend',
    },
  ),
  v(
    "state",
    "state.char / state.group / state.room",
    "Read-only view of the character (name, vitals, status), the group members and the room.",
    {
      more: [
        "state.char has name, fullname, vitals (the Char.Vitals fields) and status (the Char.StatusVars fields). state.group is a list of your group members (players wherever they are, NPCs only in your room), each with id, type, name, label and hp, mana, mp as { value, max, word }, plus position, ride, room, mapid, away (a player not in your room) and flags (sanctuary, poison, slept, blind, bashed, snared, wound, hungry, thirsty, waiting as true or false). state.room is the last Room.Info.",
      ],
      example:
        'for _, m in ipairs(state.group) do\n  echo(m.name .. ": " .. (m.hp.word or "?"))\nend',
    },
  ),
  v(
    "matches",
    "matches[1], matches[2] …",
    "In a trigger or alias: the whole match, then each group.",
    {
      more: [
        "An unmatched group is an empty string. matches is set again before each trigger or alias call.",
      ],
      example:
        'tempRegexTrigger("^(\\\\w+) has arrived", function()\n  echo("Hello, " .. matches[2])\nend)',
    },
  ),
  v(
    "line",
    "line",
    "In a trigger: the game line. In an alias: the typed command.",
    {
      example:
        'tempTrigger("R.I.P.", function()\n  uiMessage("death", line)\nend)',
    },
  ),
  v("command", "command", "In an alias: the typed command.", {
    example:
      'tempAlias("^say ", function()\n  echo("You said: " .. command)\n  return false -- send it too\nend)',
  }),
];

/** The header tags (spec §2.10 "Header"). */
export const HEADER_TAGS: readonly ApiDoc[] = [
  tag(
    "@name",
    "-- @name     coinlooter",
    "The script's name: a letter, then letters, digits, _ or -.",
    {
      more: [
        "At most 32 characters, unique among all scripts. Saving with a new free @name renames the script.",
      ],
      example: "-- @name     autoeat",
    },
  ),
  tag(
    "@summary",
    "-- @summary  Loots coins from corpses",
    "One line shown in the list and the help.",
    {
      example: "-- @summary  Eats when you get hungry",
    },
  ),
  tag(
    "@api",
    "-- @api      1",
    "The API version the script is written for. Must be 1.",
    {
      more: ["A script without it, or with another number, does not load."],
      example: "-- @api      1",
    },
  ),
  tag(
    "@alias",
    "-- @alias    cl  toggle on/off",
    "Documents an alias for the help: the alias, then what it does.",
    {
      more: ["It does not make the alias; tempAlias does. May repeat."],
      example:
        "-- @alias    cl      Turn looting on or off\n-- @alias    cl now  Loot at once",
    },
  ),
  tag("@key", "-- @key      F5  loot now", "Documents a key for the help.", {
    more: [
      "It does not bind the key; tempKey does. The profile editor warns about a macro on a key an enabled script declares. May repeat.",
    ],
    example: "-- @key      F5  flee",
  }),
  tag(
    "@setting",
    '-- @setting  delay number 0.5 "Seconds before looting"',
    "A setting: name, type (number, string, boolean or choice), default, options and label. Read it as settings.delay.",
    {
      more: [
        "A boolean default is true or false (on/off, yes/no and 1/0 work too). A string default may be quoted. A bad @setting line is skipped and shown as a problem.",
        "Options come after the default, in any order. A number: <min>..<max> (the range; the Scripts page and #script set keep the value inside it), step <n> (what ← and → add on the Scripts page, default 1), unit <word> (shown after the value). A choice: its options with | between them (10|20, low|high), the default one of them; the value is a number when every option is one. unit works on a choice too.",
        "On the Scripts page a boolean is a switch, a number has ◂ ▸ and can be typed, a choice shows its options and a string is a text field. A change is saved at once.",
      ],
      example:
        '-- @setting  food   string  bread "What to eat"\n-- @setting  quiet  boolean true  "Hide the eat messages"\n-- @setting  delay  number  2  0..10 step 0.5 unit s  "Seconds before eating"\n-- @setting  cost   choice  10  10|20 unit silver  "Per payment"',
    },
  ),
  tag(
    "@help",
    "-- @help     Free text, one line per tag.",
    "A line of the help text.",
    {
      more: [
        "May repeat; an empty @help gives a blank line. The help is typeset to the width: lines at the margin join into wrapped paragraphs, - starts a list item, ## Text is a heading, and indented lines are kept as written, or become a table when each is a term, two or more spaces and a description.",
      ],
      example:
        "-- @help     Eats when you get hungry.\n-- @help\n-- @help     ## Commands\n-- @help       ae      turn it on or off\n-- @help       ae now  eat at once",
    },
  ),
];

/** Hints for removed names, after "Not available in scripts". */
const REMOVED_HINT: Readonly<Record<string, string>> = {
  os: "There is no os.time or os.clock: use tempTimer for time.",
  io: "Scripts cannot read or write files; store.get and store.set keep data.",
  require: "A script is one file; write the code you need in it.",
  unpack: "Use table.unpack.",
  load: "Scripts cannot compile code at run time.",
  loadstring: "Scripts cannot compile code at run time.",
};

/** The removed names (hover only). */
const REMOVED: readonly ApiDoc[] = LUA_REMOVED.map((name) => ({
  name,
  kind: name.includes(".") ? "function" : "table",
  lua: true,
  removed: true,
  sig: name,
  doc: `Not available in scripts: the sandbox removes it. ${REMOVED_HINT[name] ?? ""}`.trim(),
}));

/** What completes as a name: the API and the Lua library. */
const ALL: readonly ApiDoc[] = [...SCRIPT_API, ...LUA_REF];
const BY_NAME = new Map(
  [...ALL, ...LUA_KEYWORDS, ...LUA_SYNTAX].map((d) => [d.name, d]),
);
const REMOVED_BY_NAME = new Map(REMOVED.map((d) => [d.name, d]));
const TAG_BY_NAME = new Map(HEADER_TAGS.map((d) => [d.name, d]));
const KEYWORD_NAMES = new Set(LUA_KEYWORDS.map((d) => d.name));
/** The string functions offered after `x:`. */
const METHODS: readonly ApiDoc[] = LUA_REF.filter(
  (d) =>
    d.kind === "function" &&
    d.name.startsWith("string.") &&
    !NOT_METHODS.has(d.name),
);

/** The doc of an API or Lua name, keyword, operator, or a header tag (`@setting`). */
export function apiDoc(name: string): ApiDoc | null {
  return BY_NAME.get(name) ?? TAG_BY_NAME.get(name) ?? null;
}

/** The pane methods (`pane:echo` …), offered after `pane:` (ADR 0053). */
const PANE_METHODS: readonly ApiDoc[] = SCRIPT_API.filter((d) => d.name.startsWith("pane:"));
/** The text field methods (`field:focus` …), offered after a receiver named like a field (ADR 0055). */
const FIELD_METHODS: readonly ApiDoc[] = SCRIPT_API.filter((d) => d.name.startsWith("field:"));
/** The checkbox and radio methods (`toggle:checked` …), offered after a receiver named like one (ADR 0077 §B). */
const TOGGLE_METHODS: readonly ApiDoc[] = SCRIPT_API.filter((d) => d.name.startsWith("toggle:"));

/** The doc of a method name: a string method (`find` for `s:find`), else a pane or field method (`echo`, `select`), or null. */
export function methodDoc(name: string): ApiDoc | null {
  const d = BY_NAME.get(`string.${name}`);
  if (d && d.kind === "function" && !NOT_METHODS.has(d.name)) return d;
  return BY_NAME.get(`pane:${name}`) ?? BY_NAME.get(`field:${name}`) ?? BY_NAME.get(`toggle:${name}`) ?? null;
}

// ------------------------------------------------------------ completion

// ------------------------------------------------- fields of the views

/** A field of `gmcp` or `state`: its doc and its own fields. */
interface Field {
  doc: string;
  kids?: Readonly<Record<string, Field>>;
}

const msg = (name: string, what: string): Field => ({
  doc: `The last ${name} message from MUME: ${what}.`,
});

/**
 * The known levels under `gmcp` and `state`, for completion after a dot
 * (not hover, the manual or the case correction). GMCP: the messages
 * MUME sends for the modules the client subscribes to (net/gmcp.ts,
 * /home/ole/MUME/docs/gmcp.md).
 */
const FIELDS: Readonly<Record<string, Field>> = {
  gmcp: {
    doc: "",
    kids: {
      Char: {
        doc: "GMCP package Char: Name, Vitals, StatusVars.",
        kids: {
          Name: msg("Char.Name", "name, fullname"),
          Vitals: msg("Char.Vitals", "hp, maxhp, mana, mp … merged key by key"),
          StatusVars: msg("Char.StatusVars", "the status variables, merged key by key"),
        },
      },
      Client: {
        doc: "GMCP package Client: GUI, Map. Sent before the login without a subscription.",
        kids: {
          GUI: msg("Client.GUI", "version, url"),
          Map: msg("Client.Map", "url"),
        },
      },
      Comm: {
        doc: "GMCP package Comm: Channel.",
        kids: {
          Channel: {
            doc: "GMCP package Comm.Channel: List, Text.",
            kids: {
              List: msg("Comm.Channel.List", "a list of channels, each with name, caption, command"),
              Text: msg("Comm.Channel.Text", "channel, talker, text"),
            },
          },
        },
      },
      Core: {
        doc: "GMCP package Core: Ping, Goodbye.",
        kids: {
          Ping: msg("Core.Ping", "no body; about every 10 s, as WebCockpit pings to keep the link up"),
          Goodbye: msg("Core.Goodbye", "MUME closes the link, sometimes with a text"),
        },
      },
      Event: {
        doc: "GMCP package Event: world events.",
        kids: {
          Achieved: msg("Event.Achieved", "an achievement"),
          Darkness: msg("Event.Darkness", "what is start, grow, shrink, end-soon or end"),
          Moon: msg("Event.Moon", "what is rise or set"),
          Moved: msg("Event.Moved", "you moved, dir"),
          Sun: msg("Event.Sun", "what is light, rise, set or dark"),
        },
      },
      Group: {
        doc: "GMCP package Group. Read the whole group from state.group.",
        kids: {
          Set: msg("Group.Set", "the whole group"),
          Add: msg("Group.Add", "one member who joined"),
          Update: msg("Group.Update", "one member who changed"),
          Remove: msg("Group.Remove", "the id of one member who left, a number"),
        },
      },
      Room: {
        doc: "GMCP package Room: Info, UpdateExits, Chars.",
        kids: {
          Info: msg("Room.Info", "id, area, name, desc, environment, exits (id, name, flags)"),
          UpdateExits: msg("Room.UpdateExits", "the changed exits, by direction (id, name, flags)"),
          Chars: {
            doc: "GMCP package Room.Chars: the characters in the room.",
            kids: {
              Set: msg("Room.Chars.Set", "the list of the characters in the room"),
              Add: msg("Room.Chars.Add", "one character who came"),
              Update: msg("Room.Chars.Update", "the changed fields of one character"),
              Remove: msg("Room.Chars.Remove", "the id of one character who left, a number"),
            },
          },
        },
      },
    },
  },
  state: {
    doc: "",
    kids: {
      char: {
        doc: "The character: name, fullname, vitals (the Char.Vitals fields), status (the Char.StatusVars fields).",
        kids: {
          name: { doc: "The character's name." },
          fullname: { doc: "The character's full name." },
          vitals: { doc: "The Char.Vitals fields." },
          status: { doc: "The Char.StatusVars fields." },
        },
      },
      group: {
        doc: "Your group members (players wherever they are, NPCs only in your room): id, type, name, label, and hp, mana, mp as { value, max, word }.",
      },
      room: { doc: "The last Room.Info." },
    },
  },
};

/** The field at a dotted path (`gmcp.Char`), ignoring case. */
function fieldAt(path: string): Field | null {
  let kids: Readonly<Record<string, Field>> | undefined = FIELDS;
  let f: Field | null = null;
  for (const part of path.split(".")) {
    const key: string | undefined = kids && Object.keys(kids).find((k) => k.toLowerCase() === part.toLowerCase());
    if (!kids || key === undefined) return null;
    f = kids[key]!;
    kids = f.kids;
  }
  return f;
}

/** The canonical spelling of a dotted path in FIELDS (`gmcp.char` → `gmcp.Char`). */
function fieldPath(path: string): string {
  let kids: Readonly<Record<string, Field>> | undefined = FIELDS;
  return path
    .split(".")
    .map((part) => {
      const key = kids && Object.keys(kids).find((k) => k.toLowerCase() === part.toLowerCase());
      kids = key !== undefined ? kids![key]!.kids : undefined;
      return key ?? part;
    })
    .join(".");
}

/**
 * The members after `base.`: the known fields of `gmcp` and `state`, the
 * script's own @setting names after `settings.`, else null.
 */
function membersOf(base: string, settings: readonly SettingDecl[]): ApiDoc[] | null {
  if (base.toLowerCase() === "settings") {
    return settings.map((st) => ({
      name: `settings.${st.name}`,
      kind: "variable",
      sig: `settings.${st.name} (${st.type}, default ${JSON.stringify(st.default)})`,
      doc: st.label || `The @setting ${st.name}.`,
    }));
  }
  const f = fieldAt(base);
  if (!f?.kids) return null;
  const path = fieldPath(base);
  return Object.entries(f.kids).map(([k, kid]) => ({
    name: `${path}.${k}`,
    kind: kid.kids ? "table" : "variable",
    sig: `${path}.${k}`,
    doc: kid.doc,
  }));
}

export interface Completion {
  /** Offset in the line where the replaced text starts. */
  from: number;
  options: readonly ApiDoc[];
  /** Options are string methods after `x:` (labels without `string.`, no `s` parameter). */
  method?: boolean;
}

/**
 * Where the text before the cursor stands: in a comment (`--` outside a
 * string), in a string, or in code. A light scan of one line; a long
 * string or comment from an earlier line is not seen.
 */
export function lineContext(before: string): "code" | "string" | "comment" {
  let quote = "";
  for (let i = 0; i < before.length; i++) {
    const c = before[i]!;
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "-" && before[i + 1] === "-") return "comment";
  }
  return quote ? "string" : "code";
}

/** Sort rank: API names, then keywords, then the Lua library. */
const rank = (d: ApiDoc): number =>
  d.kind === "keyword" ? 1 : d.lua ? 2 : 0;

/**
 * The completions for the text before the cursor on its line: header tags
 * after `-- @`, members after `store.` / `string.` / `gmcp.Char.` …,
 * the script's settings after `settings.`, string methods after `x:`,
 * else global names and keywords. A dot or colon opens the members at
 * once, without a letter after it. Null where nothing completes
 * (strings, comments, after a number, after `..`).
 * `explicit`: asked for with Ctrl+Space (an empty word completes too).
 * `settings`: the script's @setting lines (header.ts).
 */
export function completeLua(
  before: string,
  explicit = false,
  settings: readonly SettingDecl[] = [],
): Completion | null {
  const tagM = /^\s*--\s*(@\w*)$/.exec(before);
  if (tagM) {
    const word = tagM[1]!;
    const options = HEADER_TAGS.filter((t) => t.name.startsWith(word));
    return options.length
      ? { from: before.length - word.length, options }
      : null;
  }
  if (lineContext(before) !== "code") return null;
  // A method call: `line:fi`, `("x"):up`, `t[1]:lo` (not `::label`).
  // A receiver whose name says pane (`pane:`, `myPane:`) gets the pane
  // methods, any other the string methods.
  const meth = /(?:[\w\])"']):([A-Za-z_]\w*)?$/.exec(before);
  if (meth && !before.endsWith("::")) {
    const word = meth[1] ?? "";
    const receiver = /([A-Za-z_]\w*):[A-Za-z_]?\w*$/.exec(before)?.[1] ?? "";
    const pane = /pane/i.test(receiver);
    const field = !pane && /field|input/i.test(receiver);
    const toggle = !pane && !field && /toggle|check|radio|box|opt/i.test(receiver);
    const list = pane ? PANE_METHODS : field ? FIELD_METHODS : toggle ? TOGGLE_METHODS : METHODS;
    const options = list.filter((d) => d.name.slice(d.name.indexOf(pane || field || toggle ? ":" : ".") + 1).startsWith(word));
    return options.length
      ? { from: before.length - word.length, options, method: true }
      : null;
  }
  // A name, dotted or not; after `..` too (`x..math.`), but not after
  // another dot alone (`1.5`, `a..`).
  const m = /(?:^|[^\w.]|\.\.)((?:[A-Za-z_]\w*\.)*[A-Za-z_]?\w*)$/.exec(before);
  if (!m) return null;
  const word = m[1]!;
  if (/^\d/.test(word)) return null;
  if (word === "" && !explicit) return null;
  const dot = word.lastIndexOf(".");
  let options: ApiDoc[];
  if (dot >= 0) {
    const base = word.slice(0, dot);
    const lower = word.toLowerCase();
    options = (
      membersOf(base, settings) ??
      ALL.filter((d) => d.name.toLowerCase().startsWith(`${base.toLowerCase()}.`))
    ).filter((d) => d.name.toLowerCase().startsWith(lower));
  } else {
    // A whole keyword typed lists nothing unless asked (Ctrl+Space): Enter
    // after `local` must break the line, not take `localTime`.
    if (KEYWORD_NAMES.has(word) && !explicit) return null;
    options = ALL.filter(
      (d) =>
        !d.name.includes(".") &&
        !d.name.includes(":") &&
        d.name.toLowerCase().startsWith(word.toLowerCase()),
    );
    // Keywords by prefix, but not once a whole keyword is typed: Enter
    // after `else` or `local` must still break the line.
    if (!KEYWORD_NAMES.has(word)) {
      options.push(
        ...LUA_KEYWORDS.filter(
          (d) => d.name.startsWith(word) && d.name !== word,
        ),
      );
    }
  }
  if (options.length === 0) return null;
  options.sort((a, b) => rank(a) - rank(b));
  return { from: before.length - word.length, options };
}

/**
 * Whether a list computed for `word` (the text from the completion's
 * start to the cursor when it was asked) still holds for `text`, the
 * same span now: only while `text` is `word` with more word characters
 * typed after it. A dot or colon asks again (`math` then `.` lists the
 * members), and so does any shorter text (Backspace): the options were
 * filtered by `word`, so a list for `gmcp.Comm` must not stand for
 * `gmcp.` (stage 10 feedback round 6).
 */
export function stillCompletes(word: string, text: string): boolean {
  return text.startsWith(word) && /^\w*$/.test(text.slice(word.length));
}

// ----------------------------------------------------------------- hover

export interface NameHit {
  from: number;
  to: number;
  doc: ApiDoc;
}

/** Operators and syntax with a hover doc, longest first. */
const SYMBOLS = ["--[[", "...", "--", "[[", "..", "~=", "#"];

/** The operator under `col` (`..`, `#`, `~=`, `--` …) outside strings and comments. */
function symbolAt(line: string, col: number): NameHit | null {
  // The leftmost symbol covering `col`; at one start, the longest.
  for (let from = Math.max(0, col - 3); from <= col; from++) {
    const sym = SYMBOLS.find((s) => line.startsWith(s, from));
    if (!sym || col >= from + sym.length) continue;
    if (lineContext(line.slice(0, from)) !== "code") return null;
    const doc = BY_NAME.get(sym);
    return doc ? { from, to: from + sym.length, doc } : null;
  }
  return null;
}

/**
 * The documented name under `col` in `line`: an API or Lua name (dotted,
 * such as `store.set`), a string method after `:`, a keyword, an
 * operator, a removed name, or a header tag; with its span.
 */
export function nameAt(line: string, col: number): NameHit | null {
  const re = /@?[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/g;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    const from = m.index;
    const to = from + m[0].length;
    if (col < from || col > to) continue;
    const text = m[0];
    if (text.startsWith("@")) {
      const d = TAG_BY_NAME.get(text);
      return d && /^\s*--\s*$/.test(line.slice(0, from))
        ? { from, to, doc: d }
        : null;
    }
    if (lineContext(line.slice(0, from)) !== "code") return null;
    if (line[from - 1] === ":" && line[from - 2] !== ":") {
      const name = text.split(".")[0]!;
      const d = methodDoc(name);
      return d ? { from, to: from + name.length, doc: d } : null;
    }
    if (line[from - 1] === ".") return null;
    // `store.set` over `set`, `store` over `store`; `gmcp.Char.Vitals` → `gmcp`.
    const parts = text.split(".");
    let best: NameHit | null = null;
    for (let k = 1; k <= parts.length; k++) {
      const name = parts.slice(0, k).join(".");
      const d = BY_NAME.get(name) ?? REMOVED_BY_NAME.get(name);
      if (d) best = { from, to: from + name.length, doc: d };
      if (col <= from + name.length) break;
    }
    return best;
  }
  return symbolAt(line, col);
}
