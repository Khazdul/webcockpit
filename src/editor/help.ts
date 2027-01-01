// The manual for writing a profile (ADR 0037; the profile editor's Help
// view, ADR 0128): content as data (`helpSections`, which the lantern
// reader typesets), and its layout into cell rows for `#help` on the input
// line. No DOM, no Preact; unit tested. (The TUI Help view's menu and
// frame helpers are gone, stage 43 wave 3.)
//
// Every statement describes what the engine in src/script/engine does, not
// what tt++ does. tests/unit/editor-help.test.ts keeps it honest: every
// example is loaded or typed into a real engine and must give no message,
// the examples that carry a `check` must send and show exactly what they
// say, and every command the engine runs must have a section. The client
// commands the menus cover (#connect, #disconnect, #reconnect, #replay,
// #runlog) are left out on purpose; the test keeps them out.
//
// `#help` on the input line prints from the same data (src/app/help-command.ts).
//
// `_send` is gone (ADR 0040) and is not mentioned here.
//
// This file must not import the engine: the editor is a lazy chunk, and a
// shared import would move engine code between the start-up chunks. The
// engine's numbers quoted in the text (REPEAT_MAX, the event names) are
// checked by the test instead.

import { wrapText } from '../chrome/kit/nav';
import { type LuaTokenClass, luaHighlightLine } from './lua-highlight';
import { tokenizeLine } from './syntax';

// ---------------------------------------------------------------- content

/** What an example does when it is used; run by the unit test. */
export interface HelpCheck {
  /**
   * What happens, in order: `['type', text]` a typed line, `['line', text]`
   * a line from the game, `['key', name]` a key press, `['wait', seconds]`,
   * `['event', name, %0, %1 …]`. Instead of the four lists below.
   */
  steps?: ReadonlyArray<readonly [kind: 'type' | 'line' | 'key' | 'wait' | 'event', ...args: string[]]>;
  /** Lines typed on the input line, in order. */
  type?: readonly string[];
  /** Lines received from the game, in order. */
  lines?: readonly string[];
  /** Keys pressed (key names as in `#macro`). */
  keys?: readonly string[];
  /** Seconds to let pass afterwards. */
  wait?: number;
  /** Events to fire: name and arguments (%0, %1 …). */
  events?: ReadonlyArray<readonly [name: string, ...args: string[]]>;
  /** Exactly what is sent to the game. */
  sends?: readonly string[];
  /** Exactly the text of the lines shown in the game window. */
  shows?: readonly string[];
  /** Exactly the confirmation and listing rows the typed commands give (`#message`). */
  says?: readonly string[];
  /** Variables afterwards. */
  vars?: Readonly<Record<string, string>>;
  /** Exactly the #script and #lua commands handed to the script host: the name, then the arguments. */
  scripts?: ReadonlyArray<readonly string[]>;
}

export interface HelpExample {
  /** The text as it would stand in a profile (or on the input line). */
  code: string;
  /** One line above the code. */
  note?: string;
  /** `input`: typed on the input line instead of loaded as a profile. */
  via?: 'profile' | 'input';
  /** The language of `code`: tt++ (default) or Lua (the script manual). */
  lang?: 'tt' | 'lua';
  check?: HelpCheck;
}

/** The profile manual's groups, and the script manual's (`guide`, `reference`, `lua`). */
export type HelpGroup = 'intro' | 'basics' | 'commands' | 'guide' | 'reference' | 'lua';

export interface HelpSection {
  group: HelpGroup;
  heading: string;
  /** Commands (names without `#`) this section documents. */
  covers?: readonly string[];
  syntax?: readonly string[];
  text: readonly string[];
  examples?: readonly HelpExample[];
  /**
   * Words that name the section for `#help <topic>` on the input line
   * (lower case); the first one is listed by `#help`.
   */
  topics?: readonly string[];
}

const INTRO: readonly HelpSection[] = [
  {
    group: 'intro',
    heading: 'Writing a profile',
    text: [
      'A profile is a text file of TinTin++ (tt++) commands: your actions, aliases, highlights, macros, substitutes, variables and timers. It is loaded when you connect, and again when you apply changes.',
      'Lite is a simplified view where you edit your settings one at a time: the kinds on the left (A, I, G, M and S choose one), their entries in the middle and the one you edit on the right. A change takes effect by itself once you finish it: when you leave the field (Esc does that too), go to another entry or kind, click in the game, add or delete an entry (N, D), bind a key or pick a highlight colour. Not while you type, so a half-written pattern never fires. An entry with a problem (a missing pattern, unbalanced braces) is not applied until it is fixed; the line under it says why, and the status at the bottom right reads Not applied. Opened again, the editor is back in the view you left: Lite at the kind and the entry, Editor at the cursor; this manual opens where you were reading. A reload of the page forgets that.',
      'Editor lets you edit the whole settings file directly (experienced users); the rail on the left lists its parts and takes you there. Its changes take effect with Ctrl+S (Save, or Apply while you are connected), or when you go back to Lite; until then the status shows Modified. A text that does not load (unbalanced braces) is not applied, and the editor says why. Ctrl+F finds and Ctrl+H replaces; in this manual Ctrl+F finds too.',
      'Ctrl+S applies at once in either view. While you are connected the changes go into the running game; otherwise they are saved and load on the next connect. Settings you type on the input line meanwhile (#alias …) and variables your scripts save are kept, and show up in the editor. L, E and H switch between Lite, Editor and Help. Esc leaves a field first; then it goes back, and asks Apply / Discard / Keep editing only while something is not applied yet.',
      'Profile → Import on the start page also reads settings from TinTin++, JMC (.set files), Powwow and Mudlet. Drop the files on its page or choose them, the main file together with the files it #reads; a receipt then shows what was translated, what was kept as #nop or skipped, and why.',
      'It also reads Mudlet profile saves and exported packages (.xml or .mpackage). Aliases, triggers, keys, timers and variables become profile rules; no scripts are made, and Lua it cannot translate is kept as #nop.',
    ],
  },
];

const BASICS: readonly HelpSection[] = [
  {
    group: 'basics',
    heading: 'Braces and ;',
    topics: ['braces'],
    text: [
      'A command starts with # and takes its arguments in braces. A ; separates commands. Inside braces the commands may stand on several lines; a line break counts as a space.',
      'Put \\ before ; { } $ or % to send the character itself.',
      'Command words ignore case and can be shortened as in tt++: #act, #al, #hi, #mac, #sub, #var, #show, #tick.',
    ],
    examples: [
      {
        code: '#alias {gc} {get all corpse;put all pack}',
        check: { type: ['gc'], sends: ['get all corpse', 'put all pack'] },
      },
      {
        code: '#alias {prep} {\n    remove staff;\n    wield sword;\n    wear shield\n}',
        check: { type: ['prep'], sends: ['remove staff', 'wield sword', 'wear shield'] },
      },
      {
        note: 'A literal ; in what is sent:',
        code: '#alias {wink} {say \\;-)}',
        check: { type: ['wink'], sends: ['say ;-)'] },
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Arguments %0 %1 …',
    topics: ['arguments'],
    text: [
      'In an alias, %1 to %99 are the words typed after the name and %0 is all of them. Commands that use no %N get what was typed after the name added at the end.',
      'In an action or a substitute, %1 %2 … are the parts of the line that the same wildcards in the Pattern matched, and %0 is the whole matched text.',
    ],
    examples: [
      {
        code: '#alias {gp} {get %1 pack;wear %1}',
        check: { type: ['gp cloak'], sends: ['get cloak pack', 'wear cloak'] },
      },
      {
        note: 'No %N in Commands, so the rest is added:',
        code: '#alias {k} {kill}',
        check: { type: ['k orc', 'k'], sends: ['kill orc', 'kill'] },
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Variables $name',
    topics: ['variables'],
    text: [
      '#variable {target} {orc} stores text under a name. $target puts it in: in commands for the game, #showme text, conditions, patterns and New text. Use ${target} when letters follow directly.',
      'A variable that does not exist stays as written ($target is sent as it is), so give the variables you use a starting value at the top of the profile. Names use letters, digits and _.',
    ],
    examples: [
      {
        code: '#variable {target} {orc}\n#alias {kt} {kill $target}\n#alias {bt} {bash ${target}s}',
        check: { type: ['kt', 'bt', 'say $nothing'], sends: ['kill orc', 'bash orcs', 'say $nothing'] },
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Patterns',
    topics: ['patterns'],
    text: [
      'A Pattern is text to look for anywhere in a line, with upper and lower case as written. ^ first ties it to the start of the line, $ last ties it to the end.',
      'Wildcards: %1 … %99 match any text and keep it as that argument. %* any text, %+ at least one character, %? at most one, %. exactly one. %d digits, %D anything but digits, %w letters and digits, %W anything but letters and digits, %s spaces, %S anything but spaces, %a any text (as %*). %+1..d is one digit or more, %+2..4d two to four, %+3d exactly three.',
      '{orc|troll} is a regular expression: either word. Wildcards other than %N fill the next free argument; with ! after the % (%!d, %!*) they match without keeping the text. %i at the end makes the whole Pattern ignore case. \\ before a character matches that character itself.',
      'A $variable in a Pattern is read each time a line is checked.',
    ],
    examples: [
      {
        code: "#action {^%1 tells you '%2'} {#showme {<Fffcc00>## TELL from %1<099>}}",
        check: {
          lines: ["Gimli tells you 'wait for me'", "You tell Gimli 'ok'"],
          shows: ['## TELL from Gimli', "Gimli tells you 'wait for me'", "You tell Gimli 'ok'"],
        },
      },
      {
        code: '#action {^You have %+1..d gold} {#variable {gold} {%1}}\n#action {^the {orc|troll} flees%i} {#showme {## It ran: %1}}',
        check: {
          lines: ['You have 250 gold coins.', 'The Troll flees north.'],
          vars: { gold: '250' },
          shows: ['You have 250 gold coins.', '## It ran: Troll', 'The Troll flees north.'],
        },
      },
      {
        code: '#variable {leader} {Gimli}\n#action {^$leader leaves %1.} {%1}',
        check: { lines: ['Gimli leaves north.', 'Legolas leaves east.'], sends: ['north'] },
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Priorities',
    topics: ['priorities'],
    text: [
      'Actions, aliases, highlights and substitutes take an optional third argument, the priority: a number, 5 when left out. Lower runs first; equal priorities run in the order they were defined.',
      'Every action that matches a line runs. Of the aliases only the first match runs. Defining an entry with a Pattern that already exists replaces the old one.',
    ],
    examples: [
      {
        code: '#action {^You are thirsty.} {drink water} {7}\n#action {thirsty} {#showme {## Thirsty}} {2}',
        check: { lines: ['You are thirsty.'], shows: ['## Thirsty', 'You are thirsty.'], sends: ['drink water'] },
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Colours',
    topics: ['colours', 'colors'],
    text: [
      'In #showme, in New text and in #highlight: <Frrggbb> sets the text colour and <Brrggbb> the background, in hex (<Fff8800> is orange; <Frgb> is the short form). <099> goes back to the default colours.',
      'The three-digit tt++ codes work too, such as <148>: the first digit is 0 reset, 1 bold, 3 italic, 4 underline, 5 blink, 7 reverse, 8 keep; the second is the text colour and the third the background: 0 black, 1 red, 2 green, 3 yellow, 4 blue, 5 magenta, 6 cyan, 7 white, 8 keep, 9 default.',
      'Three letters a to f pick one of the 256 colours: <aaa> to <fff> for the text, <AAA> to <FFF> for the background (<faa> is red). <g00> to <g23> are greys from dark to light, <G00> to <G23> as background.',
      '#highlight takes colour names: black red green yellow blue magenta cyan white. A capital letter or the word light (or bright) makes it bright (Red, light red); dark keeps it normal (dark Red). b, bg or background before a colour sets the background (b red). Styles: underscore (or underline), blink, reverse, bold, italic. reset means the default colours. A colour code works as well.',
      'Bold is drawn in a heavier weight. With Settings → Appearance → Bold brightens colours on, bold text in one of the eight basic colours, or in the default colour, is also shown bright, as in xterm.',
    ],
    examples: [
      {
        code: '#alias {ready} {#showme {<Fffcc00>## READY <148>now<099> go}}',
        check: { type: ['ready'], shows: ['## READY now go'] },
      },
      {
        code: '#alias {warn} {#showme {<faa>## WARNING<g12> look behind you<099>}}',
        check: { type: ['warn'], shows: ['## WARNING look behind you'] },
      },
      {
        code: '#highlight {You are hungry.} {light yellow}\n#highlight {*BASH*} {bold Red b blue}\n#highlight {sanctuary} {<Fff8800>}',
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Keys',
    topics: ['keys'],
    text: [
      'A macro is bound to a key name: F1 … F24, Numpad0 … Numpad9, NumpadDecimal, NumpadAdd, NumpadSubtract, NumpadMultiply, NumpadDivide, NumpadEnter, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, End, PageUp, PageDown, Insert, Delete, Tab, Backspace, letters and digits (A, 1), with Ctrl+, Alt+ and Shift+ in that order in front: Ctrl+A, Alt+1, Ctrl+Shift+F1.',
      'Names are physical keys, the same on every keyboard layout. The tt++ escape forms work too: \\eOp is Numpad0, \\e[15~ is F5, ^G is Ctrl+G. The easy way is Lite → Macros: press Enter on the Key cell and then the key.',
      'Not bindable: ESC, Enter, and keys the browser keeps (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab, and the same with Shift). A bound key no longer does what it did on the input line: a macro on A means a is not typed.',
      'A script can bind a key too. A macro on the same key wins over the script, and the editor warns about it.',
    ],
    examples: [
      {
        code: '#macro {Numpad8} {north}\n#macro {Ctrl+F} {flee}\n#macro {Alt+1} {cast \'cure light\'}',
        check: { keys: ['Numpad8', 'Ctrl+F', 'Alt+1'], sends: ['north', 'flee', "cast 'cure light'"] },
      },
    ],
  },
  {
    group: 'basics',
    heading: 'Typing commands',
    topics: ['typing'],
    text: [
      'Everything in a profile can also be typed on the input line while you play. A definition you type (#alias, #action, #highlight, #substitute, #gag, #macro, #variable, #ticker, #event) is written to the profile at once, and the matching #un… command removes it from the profile. So is a typed #message setting. The Profile window (the menu bar\'s Profile button, or #profile) shows the same entries, see What is saved.',
      'A typed command is confirmed with one row in the game window: the entry as it stands in the profile, or what happened to it (removed, not found). Commands run by an alias, action, macro or timer are not confirmed, and neither is a profile while it loads. #message switches the confirmations off, one kind at a time.',
      'Typed without Commands, a command lists what exists, in the same form: #alias shows all aliases, #alias {k*} those starting with k, #variable all variables, #ticker and #delay the running timers.',
      '#3 north repeats a command (at most 100 times). When typing, braces may be left out around single words (#var target orc); the profile gets the line with all its braces.',
      'While a profile loads, nothing is sent to the game. A profile should only define things at its top level.',
    ],
    examples: [
      { via: 'input', code: '#var target orc', check: { vars: { target: 'orc' }, says: ['#variable {target} {orc}'] } },
      { via: 'input', code: '#alias gc get all corpse;#unalias gc', check: { says: ['#alias {gc} {get all corpse}', '#alias {gc} removed'] } },
      { via: 'input', code: '#3 north', check: { sends: ['north', 'north', 'north'] } },
    ],
  },
  {
    group: 'basics',
    heading: 'What is saved',
    topics: ['saved'],
    text: [
      'The profile text is what is saved, and it is what runs: the entries you see in the editor are the ones in the game.',
      'Typed on the input line: a definition is saved at once. It is added to the profile, or it replaces the entry with the same Pattern, name or Key. An #un… command removes the entry. A variable is saved with the value it got, and #message with what it switched off. Nothing else in the profile changes.',
      'Made by Commands (of an alias, action, macro, ticker or event): lasts for the session, so an alias that arms a temporary action does not fill the profile. One exception: when Commands change a variable that has its own #variable line at the top level of the profile, the new value is written to that line. setVariable in a Lua script follows the same rule.',
      '#delay is never saved. #class open and close are not saved: an entry typed while a class is open is saved as an ordinary entry. Nothing is saved in offline replay mode. When a typed line cannot be saved, a [SYSTEM] line says so.',
    ],
  },
  {
    group: 'basics',
    heading: 'Scripts',
    topics: ['scripts'],
    text: [
      'Scripts are small Lua programs kept beside the profile, not in it. The Scripts window (the menu bar\'s Scripts button, or #scripts; Scripts on the start page) lists them: turn one on or off, change its settings, read its help, or open it in the editor to write your own. A script that is on runs in every profile.',
      'Manual on the Scripts page opens the script manual: a guide to writing scripts and every function of the API, with examples. F1 in the script editor opens it at the name under the cursor.',
      '#script controls the scripts from the input line, and #lua calls a function a script exported. Both are under Commands below.',
    ],
  },
  {
    group: 'basics',
    heading: 'Editing texts from MUME',
    topics: ['editing', 'editor', 'viewer'],
    text: [
      'MUME can hand a text to the client to edit: a mail, a note, a board post, a description. Type change editor mume in the game once and such a text opens in an editor pane over the game text instead of MUME\'s line editor; change editor line goes back. Type change viewer external and the texts MUME pages (a board post you view, a long help) open in a read-only pane; change viewer simple goes back. WebCockpit never changes these for you.',
      'The editor: Ctrl+S (Cmd+S) sends the text to MUME. Esc, or the pane\'s cross, closes it: an unchanged text is cancelled at once; a changed one asks Send, Discard or Keep editing (S, D, K). Alt+J fills the paragraph at the cursor, or the selected lines, to 79 columns; Alt+Q puts > before the selected lines, or every line. What goes past column 79, where MUME\'s text usually ends, is shaded. No line is wrapped for you.',
      'The strip at the bottom has the buttons at the left and, at the right, the line and column and the size against MUME\'s limit, in bytes (an accented letter takes two, € three), with a small bar that turns yellow near the limit and red over it. When MUME says which characters a text may hold, the others are marked in red, counted in a red badge, and Send waits until they are gone (a muted button says why when you point at it); Plain quotes replaces curly quotes, long dashes, … and no-break spaces with plain ones. A text MUME does not take stays open with MUME\'s reason in the game text.',
      'The editor and the viewer have the Colour, Border and Background buttons of every floating pane at their top right. Every editor shares one look, every viewer another, and the next one opens with it.',
      'Several editors and viewers can be open at once; drag one by its title, and the next opens where you left the last. If the connection drops while an editor is open, the editor stays with your text, marked disconnected: copy it or download it, since the edit cannot be sent on a new connection. Start it again in the game and paste.',
      'Privacy: the texts in these panes are never written to your runs, a replay or a shared log. A replay shows [edited: title] or [viewed: title] where they were. Scripts see a text\'s id, title and size limit, never the text.',
    ],
  },
];

const COMMAND_SECTIONS: readonly HelpSection[] = [
  {
    group: 'commands',
    heading: '#action',
    covers: ['action', 'unaction'],
    syntax: ['#action {pattern} {commands} {priority}', '#unaction {pattern}'],
    text: [
      'Runs Commands when a line from the game matches Pattern. Every matching action runs. Actions see the line as the game sent it, before substitutes and gags, and they also see #showme lines, except the ones their own Commands print: #action {key: %1} {#showme {%0}} does not loop. They run on every complete line, the prompt included, but not on a line that is still arriving.',
      '#unaction removes one by its Pattern; a * matches any text.',
    ],
    examples: [
      {
        code: '#action {^You are hungry.} {eat bread}',
        check: { lines: ['You are hungry.'], sends: ['eat bread'] },
      },
      {
        code: "#action {^%1 raises {his|her} hand.$} {#variable {asker} {%1};#showme {<F80ff80>## %1 wants to group<099>}}",
        check: {
          lines: ['Legolas raises his hand.'],
          vars: { asker: 'Legolas' },
          shows: ['## Legolas wants to group', 'Legolas raises his hand.'],
        },
      },
      {
        note: 'Typed, to remove every action about hunger:',
        via: 'input',
        code: '#unaction {*hungry*}',
        // The test's engine has no action to remove.
        check: { says: ['#action {*hungry*} not found'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#alias',
    covers: ['alias', 'unalias'],
    syntax: ['#alias {pattern} {commands} {priority}', '#unalias {pattern}'],
    text: [
      'Replaces a command you type (or that another entry sends). Pattern is normally a name: the first word typed. %1 %2 … are the words after it and %0 all of them.',
      'Pattern may also hold wildcards; it is then matched from the start of what was typed. An alias never calls itself: its own name in its Commands goes to the game.',
      'To define an action or another alias from inside an alias, write %%1 for the inner %1.',
    ],
    examples: [
      {
        note: 'Set a variable and confirm it:',
        code: '#variable {target} {}\n#alias {t} {#variable {target} {%1};#showme {<Fffaa00>## TARGET: <Fffffff>$target<099>}}',
        check: { type: ['t orc'], vars: { target: 'orc' }, shows: ['## TARGET: orc'] },
      },
      {
        note: 'Its own name goes to the game:',
        code: '#alias {look} {look;exits}',
        check: { type: ['look'], sends: ['look', 'exits'] },
      },
      {
        note: 'An alias that defines an action: %1 is the name typed now, %%1 is filled in when the action runs.',
        code: '#alias {follow} {#action {^%1 leaves %%1.} {%%1}}',
        check: { type: ['follow Gimli'], lines: ['Gimli leaves north.', 'Legolas leaves east.'], sends: ['north'] },
      },
      {
        note: 'A Pattern with wildcards:',
        code: '#alias {^%+1..d%w$} {#%1 %2}',
        check: { type: ['3n'], sends: ['n', 'n', 'n'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#class',
    covers: ['class'],
    syntax: ['#class {name} {open}', '#class {name} {close}', '#class {name} {kill}'],
    text: [
      'Groups entries so they can be removed together. Everything defined between open and close belongs to the class: entries, variables, tickers and delays. kill removes them all.',
      'Only open, close and kill are supported.',
    ],
    examples: [
      {
        code:
          '#alias {hunt} {\n    #class {hunt} {kill};\n    #class {hunt} {open};\n    #variable {prey} {%1};\n    #action {^%1 leaves %%1.} {%%1;kill %1};\n    #class {hunt} {close}\n}\n#alias {nohunt} {#class {hunt} {kill}}',
        check: {
          steps: [
            ['type', 'hunt Grishnakh'],
            ['line', 'Grishnakh leaves north.'],
            ['type', 'nohunt'],
            ['line', 'Grishnakh leaves east.'],
          ],
          sends: ['north', 'kill Grishnakh'],
        },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#delay',
    covers: ['delay', 'undelay'],
    syntax: ['#delay {seconds} {commands}', '#delay {name} {commands} {seconds}', '#undelay {name}'],
    text: [
      'Runs Commands once, after the time. Seconds may have decimals (0.5).',
      'With a name, a new delay of the same name replaces the old one and #undelay {name} cancels it.',
    ],
    examples: [
      {
        code: '#alias {rr} {remove ring;#delay {1.5} {wear ring}}',
        check: { type: ['rr'], wait: 2, sends: ['remove ring', 'wear ring'] },
      },
      {
        code: '#alias {nap} {sleep;#delay {nap} {wake;stand} {30}}\n#alias {up} {#undelay {nap};wake;stand}',
        check: { type: ['nap', 'up'], wait: 60, sends: ['sleep', 'wake', 'stand'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#else',
    covers: ['else'],
    syntax: ['#else {commands}'],
    text: ['Runs Commands when the #if (and every #elseif) before it in the same command list was false. See #if.'],
    examples: [
      {
        code: '#variable {target} {}\n#alias {kk} {#if {"$target" == ""} {#showme {## No target}};#else {kill $target}}',
        check: { type: ['kk', '#variable {target} {orc}', 'kk'], shows: ['## No target'], sends: ['kill orc'], says: ['#variable {target} {orc}'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#elseif',
    covers: ['elseif'],
    syntax: ['#elseif {condition} {commands}'],
    text: ['After an #if that was false: tests another condition. Only the first true branch of the chain runs. See #if.'],
    examples: [
      {
        code:
          '#variable {target} {}\n#variable {weapon} {bow}\n#macro {F5} {\n    #if {"$target" == ""} {#showme {<Fff4040>## No target<099>}};\n    #elseif {"$weapon" == "bow"} {shoot $target};\n    #else {kill $target}\n}',
        check: {
          steps: [
            ['key', 'F5'],
            ['type', '#variable {target} {orc}'],
            ['key', 'F5'],
            ['type', '#variable {weapon} {sword}'],
            ['key', 'F5'],
          ],
          shows: ['## No target'],
          sends: ['shoot orc', 'kill orc'],
          says: ['#variable {target} {orc}', '#variable {weapon} {sword}'],
        },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#event',
    covers: ['event', 'unevent'],
    syntax: ['#event {name} {commands}', '#unevent {name}'],
    text: [
      'Runs Commands when something happens in the client. The events are:',
      '- SESSION CONNECTED: the connection to MUME is up (the login prompt follows).',
      '- SESSION DISCONNECTED: the connection closed; %1 is the reason.',
      '- IAC SB GMCP <Package>: a GMCP message from MUME, for example IAC SB GMCP Char.Vitals; %0 is the package name and %1 its data as JSON text.',
      '- IAC SB GMCP: every GMCP message, same arguments.',
      'Other tt++ event names are accepted but never happen.',
    ],
    examples: [
      {
        code: '#variable {target} {orc}\n#event {SESSION DISCONNECTED} {#variable {target} {};#showme {<Fff4040>## Link lost: %1<099>}}',
        check: {
          events: [['SESSION DISCONNECTED', 'mume', 'closed by the server']],
          vars: { target: '' },
          shows: ['## Link lost: closed by the server'],
        },
      },
      {
        code: '#event {IAC SB GMCP Char.Name} {#showme {<F80c0ff>## %0: %1<099>}}',
        check: {
          events: [['IAC SB GMCP Char.Name', 'Char.Name', '{"name":"Gimli"}']],
          shows: ['## Char.Name: {"name":"Gimli"}'],
        },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#exit',
    covers: ['exit'],
    syntax: ['#exit'],
    text: [
      'Asks whether to exit to the main menu, in a small box above the menu bar\'s Exit button (the power symbol), or closes that box when it is open. Esc in the game, with nothing else open, opens it too. Y exits, Esc stays. When there is a run to rate, 0 to 5 or the stars rate and save it first.',
      'On a phone, where there is no menu bar, it opens the menu\'s Exit session page. The full name is needed. Works on the input line and in macros, so a key can be bound to it.',
    ],
    examples: [{ via: 'input', code: '#exit' }],
  },
  {
    group: 'commands',
    heading: '#format',
    covers: ['format'],
    syntax: ['#format {variable} {format} {argument} {argument} …'],
    text: [
      'Builds a text and stores it in a variable. Each code in the format takes the next argument: %s text, %d whole number, %f number with decimals (%.1f), %x hexadecimal (%X in capitals), %c the character with that code, %u upper case, %l lower case, %n first letter capital, %r reversed, %L length. %t is the time now (HH:MM:SS), %T the seconds since 1970 and %U the microseconds; these take no argument.',
      'A number sets the width: %-8s pads on the right, %8s on the left. Inside Commands a code that starts with a digit needs %% (%%8s, %%03d), because %8 alone is an argument.',
    ],
    examples: [
      {
        code: '#alias {greet} {#format {who} {%n} {%1};say Well met, $who!}',
        check: { type: ['greet gimli'], vars: { who: 'Gimli' }, sends: ['say Well met, Gimli!'] },
      },
      {
        code: '#variable {hp} {87}\n#alias {rep} {#format {line} {%-8s%%4d hp} {%1} {$hp};#showme {## $line}}',
        check: { type: ['rep Gimli'], vars: { line: 'Gimli     87 hp' }, shows: ['## Gimli     87 hp'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#fullscreen',
    covers: ['fullscreen'],
    syntax: ['#fullscreen'],
    text: [
      'Switches the page to fullscreen and back, as the menu bar\'s fullscreen button does. In a browser without page fullscreen (iPhone) it says so. The full name is needed. Works on the input line and in macros, so a key can be bound to it.',
      'In fullscreen, Chrome and Edge give Esc to the game, so Esc works as it does outside fullscreen (once nothing else is open, it asks whether to exit, as the Exit button does) instead of leaving fullscreen. Holding Esc down still leaves fullscreen. Firefox and Safari always leave fullscreen on Esc.',
    ],
    examples: [{ via: 'input', code: '#fullscreen' }],
  },
  {
    group: 'commands',
    heading: '#gag',
    covers: ['gag', 'ungag'],
    syntax: ['#gag {pattern}', '#ungag {pattern}'],
    text: [
      'Hides every line that matches Pattern. Actions still see the line. A gag looks at the line after substitutes have changed it.',
    ],
    examples: [
      {
        code: '#gag {^The day has begun.}\n#gag {%* flies in from %*}',
        check: { lines: ['The day has begun.', 'A crow flies in from the east.', 'You are hungry.'], shows: ['You are hungry.'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#help',
    covers: ['help'],
    syntax: ['#help', '#help command', '#help topic'],
    text: [
      'Typed on the input line. Alone, it lists the commands and the topics of this manual in the game window.',
      'With a command it shows that command here: #help alias. The word can be shortened as commands can, and the # may be left out or written: #help al, #help #alias, #help unalias. With a topic it shows that part of Basics: #help patterns.',
    ],
    examples: [
      { via: 'input', code: '#help' },
      { via: 'input', code: '#help highlight' },
      { via: 'input', code: '#help colours' },
    ],
  },
  {
    group: 'commands',
    heading: '#highlight',
    covers: ['highlight', 'unhighlight'],
    syntax: ['#highlight {pattern} {colour} {priority}', '#unhighlight {pattern}'],
    text: [
      'Colours the text that matches Pattern in the game window, every time it occurs in a line. Only the matched text is coloured: a Pattern that covers the line (^%1 tells you %2) colours the whole line.',
      'Colour is colour names or a colour code, see Colours. Highlights are applied after substitutes, in priority order; where two overlap, the later one wins.',
    ],
    examples: [
      {
        code: '#highlight {orc} {light red}\n#highlight {^%1 tells you %2} {Yellow}\n#highlight {You feel less protected.} {reverse Red}',
        check: { lines: ['An orc arrives.'], shows: ['An orc arrives.'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#if',
    covers: ['if'],
    syntax: ['#if {condition} {commands}', '#if {condition} {commands} {else commands}'],
    text: [
      'Runs Commands when the condition is true. #elseif and #else may follow in the same command list, after a ; or directly.',
      'Conditions: == != < > <= >= compare. Text goes in quotes, "$target" == "orc", and a * on the right-hand side matches any text: "$target" == "*orc*". && is and, || is or, ! is not; ( ) group.',
      'True means a number other than 0, or a text that is not empty and not "0".',
    ],
    examples: [
      {
        code: '#variable {hp} {100}\n#alias {heal} {#if {$hp < 50} {quaff potion} {#showme {## No need: $hp hp}}}',
        check: { type: ['heal', '#variable {hp} {31}', 'heal'], shows: ['## No need: 100 hp'], sends: ['quaff potion'], says: ['#variable {hp} {31}'] },
      },
      {
        code: "#action {^%1 has arrived from %2.$} {#if {\"%1\" == \"*orc*\" || \"%1\" == \"*troll*\"} {#showme {<Fff4040>## ENEMY from %2<099>}}}",
        check: {
          lines: ['A grim orc has arrived from the north.', 'A hobbit has arrived from the east.'],
          shows: ['## ENEMY from the north', 'A grim orc has arrived from the north.', 'A hobbit has arrived from the east.'],
        },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#lua',
    covers: ['lua'],
    syntax: ['#lua {script} {function} {args}'],
    text: [
      'Calls a function that a script exported with export(name, fn). The rest of the line is its argument, as one text with the words joined by spaces; with nothing after the function name it gets nil; an empty {} counts as nothing.',
      'Works on the input line and in aliases, actions and macros. It is not run while a profile loads. When the script is not running, or has not exported the function, a line in the game window says so.',
      'How a script exports a function: Profile bridge in the script manual (Manual on the Scripts page).',
      'With only a script name, or nothing at all, #lua does nothing.',
    ],
    examples: [
      {
        note: 'h Gimli gives heal the text Gimli; h alone gives it nil:',
        code: '#alias {h} {#lua {healer} {heal} {%0}}',
        check: { type: ['h Gimli', 'h'], scripts: [['lua', 'healer', 'heal', 'Gimli'], ['lua', 'healer', 'heal']] },
      },
      {
        via: 'input',
        code: '#lua {target} {set} {orc}',
        check: { scripts: [['lua', 'target', 'set', 'orc']] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#macro',
    covers: ['macro', 'unmacro'],
    syntax: ['#macro {key} {commands}', '#unmacro {key}'],
    text: [
      'Runs Commands when the key is pressed on the input line. Key is a key name, see Keys. A macro has no arguments and no priority.',
    ],
    examples: [
      {
        code: '#variable {target} {orc}\n#macro {F1} {kill $target}\n#macro {F2} {#variable {target} {};#showme {## Target cleared}}',
        check: { keys: ['F1', 'F2'], sends: ['kill orc'], shows: ['## Target cleared'], vars: { target: '' } },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#map',
    covers: ['map'],
    syntax: ['#map {words}', '#map name: | note: | herb: | text: {words}', '#map note [{pin}] {text}', '#map note remove', '#map stop'],
    text: [
      'Searches the map, as the magnifying glass at the upper left of the Map pane does. Typed on the input line only: in an alias, a macro or an action it does nothing. Nothing is sent to the game.',
      'It looks in names, notes, what is there, areas and doors at once, the nearest first. What is found is lit on the map while the search is open. #map herb: alone has every herb.',
      'With the pointer over the map Ctrl+F opens the search too, unless a macro of yours has that key. Elsewhere it is the browser\'s own search.',
      'The arrow keys and the pointer light a room on the map. Enter takes the map there, a click chooses the room and leaves the map where it is, and the sight in its row or Alt+Enter centres the map on it. The right button opens the room\'s box. Esc closes the search, and the keys are the game\'s again.',
      'The ring in a row or Shift+Enter marks the room, Mark all or Ctrl+Enter all that was found. Marks stay when the search is closed, until #map stop or the cross on their plate.',
      'The pin in a row shows the way there as a line on the map, and so does Enter once more on the room it has taken the map to, or the button in the room\'s box. A card says the next step and how many are left; in a very low map, where it would hide your own character, there is only the line. The way gets shorter as you walk, is worked out anew when you leave it, and ends when you are there.',
      'Copy on the card puts the whole way on the clipboard. Nothing walks for you, and nothing is sent. The cross on the card, the button in the box or #map stop ends the way; Esc does not.',
      'A note of your own: press a room on the map and then the pencil in its box, or type #map note, which opens the note of the room you are in. Enter saves it; Esc closes the field and keeps what you wrote beside the note until you save or drop it. The pin beside the pencil chooses the pin on the map and its colour. Two devices that wrote on the same room each have their own note there.',
      '#map note with a text writes it at once on the room you are in; with a pin\'s word first (star, flag, danger, chest, herb, home, person) it has that pin. All that follows on the line is the note, also a ;. A new text takes the old one\'s place, and the old one is told. #map note remove takes the note and its pin away.',
      'A note is at most 300 letters, and there is room for 1000. They are never sent to the game, to other players or into a run you save or share. Walk into a room and yours follows the exits as My note, while Room notes is on in Settings, Mapper; My pins there hides the pins. #map note: alone lists your notes, and with a word looks in yours and the map\'s.',
      'On a phone the round map only shows. The map key at its lower left opens the large map over the game: one finger moves it, two zoom, and a press on a room opens its box, with the search, the way and your notes as here. #map alone opens it, and so do #map with words and #map note alone. Back closes one thing at a time and then the map. A fight that begins closes it, and a note you were writing is kept.',
      'How far: Very near is at most 15 steps, Near 60, Far away 200. Rest on the word for the number.',
    ],
    examples: [
      { via: 'input', code: '#map sage' },
      { via: 'input', code: '#map note:water' },
      { via: 'input', code: '#map note herb sage by the well' },
    ],
  },
  {
    group: 'commands',
    heading: '#math',
    covers: ['math'],
    syntax: ['#math {variable} {expression}'],
    text: [
      'Calculates and stores the result in a variable: + - * / and % (remainder), ** (power), ( ), and the comparisons of #if, which give 1 or 0.',
      'Whole numbers stay whole: 7 / 2 is 3, and 7.0 / 2 is 3.5.',
    ],
    examples: [
      {
        code: '#variable {kills} {0}\n#action {is dead! R.I.P.} {#math {kills} {$kills + 1};#showme {<Fffcc00>## Kills: $kills<099>}}',
        check: {
          lines: ['An orc is dead! R.I.P.', 'A troll is dead! R.I.P.'],
          vars: { kills: '2' },
          shows: ['## Kills: 1', 'An orc is dead! R.I.P.', '## Kills: 2', 'A troll is dead! R.I.P.'],
        },
      },
      {
        code: '#alias {share} {#math {part} {%1 / 3};#showme {## Each gets $part of %1}}',
        check: { type: ['share 100', 'share 100.0'], shows: ['## Each gets 33 of 100', '## Each gets 33.3 of 100.0'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#menu',
    covers: ['menu'],
    syntax: ['#menu'],
    text: [
      'Typed on the input line. On a phone it opens the menu, as ESC and the ☰ button do. Elsewhere the menu bar has taken the menu\'s place (Esc, with nothing else open, asks whether to exit, as the bar\'s Exit button does) and #menu only says so: The ESC menu is gone: use the menu bar, or #profile, #scripts, #panes, #settings, #fullscreen, #exit. The full name is needed: #me is #message.',
    ],
    examples: [{ via: 'input', code: '#menu' }],
  },
  {
    group: 'commands',
    heading: '#message',
    covers: ['message'],
    syntax: ['#message', '#message {kind}', '#message {kind} {on|off}'],
    text: [
      'Switches the confirmations of typed commands on or off, one kind at a time. All are on to begin with. The kinds are actions, aliases, classes, delays, events, gags, highlights, macros, substitutes, tickers and variables; a kind can be shortened as commands can (var, al, sub), and all means every kind.',
      'Alone, #message lists each kind and whether it is on. With a kind it switches that kind over; with on or off it sets it.',
      'Typed on the input line, the setting is saved: the profile gets a #message {kind} {off} line for each kind that is off, and none for a kind that is on. Only what is shown changes: with a kind off, its commands work and are saved as before, and the listing forms (#alias, #variable {name}) still answer.',
    ],
    examples: [
      {
        note: 'No confirmations when variables are set:',
        code: '#message {variables} {off}',
      },
      {
        via: 'input',
        code: '#message var off;#var target orc;#alias k kill $target',
        check: { vars: { target: 'orc' }, says: ['#message {variables} off', '#alias {k} {kill $target}'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#nop',
    covers: ['nop'],
    syntax: ['#nop text'],
    text: ['A comment: does nothing. Braces in the text must still be in pairs, and inside Commands a ; ends it.'],
    examples: [{ code: '#nop ---- Combat ----\n#alias {k} {kill %1}', check: { type: ['k orc'], sends: ['kill orc'] } }],
  },
  {
    group: 'commands',
    heading: '#panes',
    covers: ['panes'],
    syntax: ['#panes'],
    text: [
      'Opens the Panes box above the menu bar\'s Panes button, or closes it when it is open: a switch per pane shows or hides it, built-in panes first (Statistics last among them: off at first, it opens over the game text and shows the live run, or the latest one), then the panes of running scripts. Under them, Layouts: Default puts every built-in pane back in its first place, with its first colours, frame and glass and the docks\' first look (script panes stay where they are). Save current as… keeps the layout you have now under a name of your own, up to three of them; a click on one brings it back, and the three small buttons on its row rename it, save the present layout over it, or delete it. A lit dot marks a layout that is what you see now, and Previous layout gives back what you had before the last one you picked. The look of the docks (theme, colour, border, background) is in Settings, under Docks. The box takes the keys when it opens: ↑ and ↓ move between the rows, ← and → between a saved layout and its buttons, Space or Enter flips a switch or picks a layout, Tab moves within the box. Esc closes it and gives the keys back to the game; a click in the game gives them back and leaves it open.',
      'On a phone, where there is no menu bar, it opens the menu\'s pane page. The full name is needed. Works on the input line and in macros, so a key can be bound to it.',
    ],
    examples: [{ via: 'input', code: '#panes' }, { note: 'F12 opens and closes the Panes box:', code: '#macro {F12} {#panes}' }],
  },
  {
    group: 'commands',
    heading: '#perf',
    covers: ['perf'],
    syntax: ['#perf', '#perf report', '#perf worst', '#perf reset'],
    text: [
      'Typed on the input line. Shows how quickly WebCockpit has answered in this session, for when play feels slow. Nothing is sent to the game and nothing is saved; the numbers are kept in memory for the last few thousand keys and frames.',
      'Alone, #perf turns a small live box at the top left of the game text on or off. fps is how many frames the browser drew in the last second (60 on most screens; lower means the screen lags behind), worst the longest gap between two frames in the last 5 seconds, shown the time from text arriving to it being drawn and key the time from a key press to the command leaving for the game, each as the median and the 95th percentile over the last 30 seconds. The box takes no keys or clicks, and stays on in this tab until #perf turns it off; while it is off it costs nothing.',
      '#perf report prints a summary: for each measure the count, the median, the 95th and 99th percentile and the worst. key -> send and received -> shown are the box\'s key and shown; cmd -> first reply is the time from a command leaving to the next thing the game sends, whatever it is: the network and the game\'s own wait, not this client (another player\'s line that happens to arrive first counts, so read the median, not single values); input delay is how long a slow key or click waited before it was handled; frame script is the work to draw new text. long frames are only measured in Chromium browsers; socket buffer above a few hundred bytes means the connection, not the client, is behind.',
      '#perf worst lists the ten slowest moments with their time and what was happening: type it right after something felt slow. #perf reset starts over.',
    ],
    examples: [{ via: 'input', code: '#perf' }, { via: 'input', code: '#perf report' }, { via: 'input', code: '#perf worst' }],
  },
  {
    group: 'commands',
    heading: '#profile',
    covers: ['profile'],
    syntax: ['#profile'],
    text: [
      'Opens the Profile window with the editor of the profile in use, as the menu bar\'s Profile button does. Changes take effect while the window stays open: in Lite when you finish an edit (leave the field, click in the game), in Editor with Ctrl+S. The window can be moved and resized and stays open while you play: a click in the game text or the input line gives the keys back to the game, a click in the window gives them to the window. Typed again, #profile brings the window to the front and gives it the keys; the Profile button does too, and closes the window when it already has them. X or Esc in the window closes it, asking first only when a change is not applied yet. On a phone it opens the editor in the menu instead. The full name is needed. Works on the input line and in macros, so a key can be bound to it.',
    ],
    examples: [{ via: 'input', code: '#profile' }],
  },
  {
    group: 'commands',
    heading: '#script',
    covers: ['script'],
    syntax: [
      '#script list',
      '#script help {name}',
      '#script set {name} {setting} {value}',
      '#script enable {name}',
      '#script disable {name}',
      '#script reload {name}',
    ],
    text: [
      'Controls the scripts beside the profile, see Scripts:',
      '- list shows every script, whether it is on and what it does.',
      '- help {name} shows the help of a script in the game window: its aliases, keys, help text and settings, typeset as on the Scripts page.',
      '- set {name} {setting} {value} changes a setting and saves it, as the Scripts page does. The rest of the line is the value. A number must be inside its range and a choice one of its options. The script sees the new value at once.',
      '- enable {name} and disable {name} turn a script on and off, as the toggle on the Scripts page does. On and off are the same for every profile.',
      '- reload {name} stops a script that is on and runs it again from its saved code. A script that failed to load is tried again. A script that is off needs #script enable instead.',
      'A script that errors too often is turned off; #script enable turns it on again.',
      'Every form works on the input line and in aliases, actions and macros. None is run while a profile loads.',
      'Other forms, such as a tt++ #script {variable} {shell command} pasted from another client, do nothing.',
    ],
    examples: [
      { via: 'input', code: '#script list', check: { scripts: [['script', 'list']] } },
      {
        via: 'input',
        code: '#script set autoeat food dried meat',
        check: { scripts: [['script', 'set', 'autoeat', 'food', 'dried', 'meat']] },
      },
      {
        note: 'A key that turns a script off:',
        code: '#macro {F9} {#script disable autoeat}',
        check: { keys: ['F9'], scripts: [['script', 'disable', 'autoeat']] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#scripts',
    covers: ['scripts'],
    syntax: ['#scripts'],
    text: [
      'Opens the Scripts window (turn scripts on and off, edit, set their options), as the menu bar\'s Scripts button does. It works as the Profile window does (see #profile): it stays open while you play, typed again #scripts brings it to the front, and the Scripts button closes it when it has the keys. On a phone it opens the Scripts page in the menu instead. #script, without the s, is the command for scripts on the input line. The full name is needed. Works on the input line and in macros, so a key can be bound to it.',
    ],
    examples: [{ via: 'input', code: '#scripts' }],
  },
  {
    group: 'commands',
    heading: '#settings',
    covers: ['settings'],
    syntax: ['#settings'],
    text: [
      'Opens the Settings box above the menu bar\'s Settings button, or closes it when it is open, as the button does: tabs for Appearance, Text input, Mapper, Docks (the look of every dock: theme, colour, border and background) and Weather, and every change shows at once while you play. On the Weather tab the weather, the character effects and the balloons each have a switch of their own. The box takes the keys when it opens: Tab moves within it, the arrows, Space and Enter work its controls, Page Up and Page Down scroll it on a small screen. Esc, its cross or the button close it and give the keys back to the game; a click in the game gives them back and leaves it open.',
      'On a phone, where there is no menu bar, it opens Options in the menu; leaving it returns to the game. The full name is needed. Works on the input line and in macros, so a key can be bound to it.',
    ],
    examples: [{ via: 'input', code: '#settings' }],
  },
  {
    group: 'commands',
    heading: '#showme',
    covers: ['showme'],
    syntax: ['#showme {text}'],
    text: [
      'Prints text in the game window, for you only; nothing is sent to the game. Colour codes and $variables work.',
      'The line is treated like a line from the game: actions, substitutes, gags and highlights apply to it. The action whose Commands print the line is the one exception: it does not run on its own #showme.',
    ],
    examples: [
      {
        code: '#variable {spell} {armour}\n#alias {sp} {#showme {<F9aa8b7>## SPELL: <Fffffff>$spell<099>}}',
        check: { type: ['sp'], shows: ['## SPELL: armour'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#substitute',
    covers: ['substitute', 'unsubstitute'],
    syntax: ['#substitute {text} {new text} {priority}', '#unsubstitute {text}'],
    text: [
      'Replaces Text with New text in the game window, every time it occurs in a line (with ^, once). %1 %2 … matched in Text can be used in New text, and so can $variables.',
      'Actions still see the original line. A colour code in New text colours the new text only, not the rest of the line.',
    ],
    examples: [
      {
        code: '#substitute {%1 massacres %2} {%1 <Fff4040>MASSACRES<099> %2}\n#substitute {^You flee head over heels.} {<B800000><Fffffff> FLED <099>}',
        check: {
          lines: ['An orc massacres you with its hit.', 'You flee head over heels.'],
          shows: ['An orc MASSACRES you with its hit.', ' FLED '],
        },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#ticker',
    covers: ['ticker', 'unticker'],
    syntax: ['#ticker {name} {commands} {seconds}', '#unticker {name}'],
    text: [
      'Runs Commands every so many seconds until it is removed. A ticker of the same name replaces the old one. The shortest interval is 0.05 seconds.',
      'Tickers stop when the profile is loaded again; one defined at the top level of the profile starts with it. While you are not connected, what a ticker sends is dropped.',
    ],
    examples: [
      {
        code: '#alias {watch} {#ticker {watch} {where} {30}}\n#alias {nowatch} {#unticker {watch}}',
        check: { type: ['watch'], wait: 65, sends: ['where', 'where'] },
      },
    ],
  },
  {
    group: 'commands',
    heading: '#variable',
    covers: ['variable', 'unvariable'],
    syntax: ['#variable {name} {value}', '#variable {name}', '#unvariable {name}'],
    text: [
      'Stores Value under Name; $name puts it in, see Variables. With only a name it shows the value, with nothing it lists all variables.',
      "A #variable line at the top level of the profile is the variable's starting value, and it is updated when the value changes, see What is saved. #unvariable removes a variable; a * matches any text.",
    ],
    examples: [
      {
        code: '#variable {container} {pack}\n#alias {pa} {put %1 $container}\n#alias {setc} {#variable {container} {%1};#showme {## Container: $container}}',
        check: {
          type: ['pa sword', 'setc quiver', 'pa arrow'],
          sends: ['put sword pack', 'put arrow quiver'],
          shows: ['## Container: quiver'],
        },
      },
    ],
  },
];

/** Every section of the manual, in display order. */
export function helpSections(): HelpSection[] {
  return [...INTRO, ...BASICS, ...COMMAND_SECTIONS];
}

// ----------------------------------------------------------------- layout

export type HelpLineKind = 'blank' | 'group' | 'heading' | 'syntax' | 'text' | 'note' | 'code';

export interface HelpSeg {
  text: string;
  /** A syntax class (`wc-syn-<cls>`), for code rows. */
  cls?: LuaTokenClass;
}

export interface HelpLine {
  kind: HelpLineKind;
  /** Cells of indent before the text. */
  indent: number;
  segs: HelpSeg[];
}

const GROUP_TITLES: Readonly<Record<HelpGroup, string | null>> = {
  intro: null,
  basics: 'Basics',
  commands: 'Commands',
  guide: 'Guide',
  reference: 'API reference',
  lua: 'Lua reference',
};


/** Indent of syntax rows and examples, in cells. */
export const CODE_INDENT = 4;

const cps = (s: string): number => [...s].length;

/**
 * One source line of code as rows of at most `width` cells, keeping its
 * tokens. A row breaks after a space when there is one in its second half,
 * else anywhere; continuation rows keep the line's own indent plus two.
 */
function codeRows(src: string, width: number, lang: 'tt' | 'lua' = 'tt', luaKnown?: (name: string) => boolean): HelpSeg[][] {
  const chars = [...src];
  // A class per character, from the lexer (offsets are UTF-16 units).
  const cls: (LuaTokenClass | undefined)[] = [];
  const toks: readonly { from: number; to: number; cls: LuaTokenClass }[] = lang === 'lua' ? luaHighlightLine(src, luaKnown) : tokenizeLine(src);
  let unit = 0;
  let ti = 0;
  for (const ch of chars) {
    while (ti < toks.length && toks[ti]!.to <= unit) ti++;
    const t = toks[ti];
    cls.push(t && t.from <= unit ? t.cls : undefined);
    unit += ch.length;
  }
  const lead = /^ */.exec(src)![0].length;
  const cont = Math.min(lead + 2, Math.max(0, width - 8));
  const rows: HelpSeg[][] = [];
  let at = 0;
  do {
    const first = rows.length === 0;
    const room = Math.max(1, width - (first ? 0 : cont));
    let end = Math.min(chars.length, at + room);
    if (end < chars.length) {
      let sp = end;
      while (sp > at && chars[sp - 1] !== ' ') sp--;
      if (sp - at > room / 2) end = sp;
    }
    const row: HelpSeg[] = first || cont === 0 ? [] : [{ text: ' '.repeat(cont) }];
    for (let k = at; k < end; k++) {
      const last = row[row.length - 1];
      const c = cls[k];
      if (last && last.cls === c && (k > at || first)) last.text += chars[k];
      else row.push(c ? { text: chars[k]!, cls: c } : { text: chars[k]! });
    }
    rows.push(row);
    at = end;
  } while (at < chars.length);
  return rows;
}

/** Wraps a paragraph; a `- ` item keeps a hanging indent. */
function paragraph(out: HelpLine[], text: string, width: number): void {
  const item = text.startsWith('- ');
  const w = Math.max(10, width - (item ? 2 : 0));
  wrapText(item ? text.slice(2) : text, w).forEach((l, i) =>
    out.push({ kind: 'text', indent: 0, segs: [{ text: (item ? (i === 0 ? '- ' : '  ') : '') + l }] }),
  );
}

const isItem = (p: string | undefined): boolean => p !== undefined && p.startsWith('- ');

export interface HelpLayout {
  lines: HelpLine[];
  /** Row of each section heading, in order (for the n / p jump). */
  headings: number[];
}

/** Text wrapped to `width` cells as `text` rows (a `- ` item keeps a hanging indent). */
export function helpParagraph(text: string, width: number): HelpLine[] {
  const out: HelpLine[] = [];
  paragraph(out, text, Math.max(24, width));
  return out;
}

/**
 * The manual as rows `width` cells wide. `groups: false` leaves out the
 * group titles (one section shown alone, as `#help alias` does).
 */
export function helpLayout(
  width: number,
  sections: readonly HelpSection[] = helpSections(),
  opts: { groups?: boolean; luaNames?: (name: string) => boolean } = {},
): HelpLayout {
  const w = Math.max(24, width);
  const lines: HelpLine[] = [];
  const headings: number[] = [];
  const blank = (): void => {
    if (lines.length > 0 && lines[lines.length - 1]!.kind !== 'blank') lines.push({ kind: 'blank', indent: 0, segs: [] });
  };
  let group: HelpGroup | null = null;
  for (const s of sections) {
    blank();
    if (s.group !== group) {
      group = s.group;
      const title = GROUP_TITLES[group];
      if (title && opts.groups !== false) {
        lines.push({ kind: 'group', indent: 0, segs: [{ text: `─── ${title} ───` }] });
        blank();
      }
    }
    headings.push(lines.length);
    lines.push({ kind: 'heading', indent: 0, segs: [{ text: s.heading }] });
    for (const syn of s.syntax ?? []) {
      for (const row of codeRows(syn, w - CODE_INDENT)) {
        lines.push({ kind: 'syntax', indent: CODE_INDENT, segs: [{ text: row.map((r) => r.text).join('') }] });
      }
    }
    if (s.syntax?.length) blank();
    s.text.forEach((p, i) => {
      // Paragraphs are set apart; a list stays with its lead-in line.
      if (i > 0 && !isItem(p)) blank();
      paragraph(lines, p, w);
    });
    for (const ex of s.examples ?? []) {
      blank();
      if (ex.note) for (const l of wrapText(ex.note, w)) lines.push({ kind: 'note', indent: 0, segs: [{ text: l }] });
      for (const src of ex.code.split('\n')) {
        for (const row of codeRows(src, w - CODE_INDENT, ex.lang, opts.luaNames)) lines.push({ kind: 'code', indent: CODE_INDENT, segs: row });
      }
    }
  }
  return { lines, headings };
}

/** Plain text of a row (indent included), for tests and width checks. */
export function helpLineText(l: HelpLine): string {
  return ' '.repeat(l.indent) + l.segs.map((s) => s.text).join('');
}

/** Width of a row in cells. */
export function helpLineWidth(l: HelpLine): number {
  return l.indent + l.segs.reduce((n, s) => n + cps(s.text), 0);
}
