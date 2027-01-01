// The manual of the profile editor and of `#help`: the web client's
// (src/editor/help.ts), without the commands this app has not, and with
// those that only it has.

import { helpOutput } from '../../src/app/help-command';
import { type HelpSection, helpSections } from '../../src/editor/help';
import type { StyledRow } from '../../src/ui/output-pane';

const LACKS = ['#menu', '#perf'];
const typed = 'Typed on the input line.';
const command = (name: string, syntax: readonly string[], text: readonly string[], examples: readonly string[] = [], covers?: readonly string[]): HelpSection => ({
  group: 'commands', heading: `#${name}`, syntax, text, examples: examples.map((code) => ({ via: 'input', code })), ...(covers ? { covers } : {}),
});
const OWN: readonly HelpSection[] = [
  command('fullscreen', ['#fullscreen'], ['The window fills its screen, and goes back the next time, as the button in the row at the foot does. The full name is needed. A macro can have it, so any key can do it.', 'A pane in a window of its own keeps that window. The map there has a button of its own for its screen, or F11.'], ['#fullscreen', '#macro {F12} {#fullscreen}'], ['fullscreen']),
  command('login', ['#login name'], [`${typed} Logs in to a Mume Cockpit account: the password is asked for on the next line and is not shown. The app starts again with the account's profiles, settings and runs. Not while a character is in the game. The start page has the same under its account row.`], ['#login gandalf']),
  command('logout', ['#logout', '#logout yes'], [`${typed} Logs out of the account; the app starts again without it. When something is only in this app it says what, and logs out only with yes. Not while a character is in the game.`]),
  command('map', ['#map words', '#map name: | note: | herb: | text: words', '#map stop', '#map center', '#map outside', '#map follow [name]', '#map note [pin] text | remove', '#map look landscape | board | parchment | flat', '#map quality auto | low | medium | high | max | extreme', '#map connections off | near | all', '#map view top | slant | north | east | south | west', '#map grid | grey | places | fog on | off'], [
    `${typed} Nothing is sent to the game.`,
    '#map words searches names, notes, what is there, areas and doors: the nearest first. What is found is lit on the map while the search is open. A quick choice by its name (inn, shop, guild …) has its rooms first.',
    'name:, note:, herb: or text: before the words looks only there; herb: alone has every herb. exit: looks at the names of doors, flag: at the map\'s flags (climb, hidden, noride, aggmob …).',
    'Ctrl+F opens and closes the search too, unless a macro of yours has it. mapsearch words does what #map words does.',
    'In the list: the arrow keys and the pointer light a room on the map, which stays where it is; the sight in its row or Alt+Enter brings the map there. Enter or a click chooses a room (Enter brings the map there too), Enter again shows the way there. Shift+Enter marks the room or takes its mark away; Ctrl+Enter does it with all that was found.',
    'bree, moria and rivendell, or their first letters, find the place itself: choose it and the map shows all of it. The pin in its row shows the way to its nearest gate.',
    'A way that may lead elsewhere goes over an exit with more than one end, where no certain way is known. Come out at another, and it is worked out anew from there.',
    'Marks stay when the search closes, until Esc or the cross by their plate. #map stop takes the way and the marks away.',
    'How far: Very near is at most 15 steps, Near 60, Far away 200. Rest on the word for the number.',
    '#map center brings the view back to your character, as Ctrl+G and the button at the map\'s lower right do. It comes back by itself when you walk.',
    '#map outside, Ctrl+O and the button World map, at the map\'s lower left while the pointer is over the map, show the land at the gate of Bree, Moria or Rivendell; if you are in it, Moria (its name) in the same place takes you back in. The map comes back to you by itself when you take a step or look. A click on such a gate on the land shows the place. A macro of yours on Ctrl+O goes first.',
    '#map follow Borin takes the map to Borin of your group and stays with them while you walk; #map follow, Ctrl+G or dragging the map ends it. A press on their name in the Group pane does the same, or on the plate that points to them at the map\'s edge. One who is on another map has a plate at the lower left that says where.',
    'A click on a room, on a sign or on somebody opens the room\'s box: what the sign means with the map\'s own note, who and what is there, the exits, and your own note. At its foot: the way there, your note, a pin. It goes with its room when the map is dragged; Esc, its cross or a click beside it closes it, and you can go on playing all the while.',
    '#map note writes a note of your own on the room you stand in. A pin alone (#map note danger) keeps the words that are there.',
    'A ; ends the search and begins the next command, also after name: and the others (#map name: inn;look). Only in a note is it part of the text: all that follows #map note is the note.',
    '#map look, quality, connections, grid, places and fog say how it is when nothing follows, and change it with the word after them, as the switches in Settings, Mapper do. #map grey on greys the land without rooms. #map places on gives Bree, Moria and Rivendell each a map of their own, on Landscape and Parchment.',
    'The compass at the lower right of the maps in 3D opens under the mouse. A letter turns the map so that this way is up; TOP shows it from straight above, and once more brings the slant back. #map view top, slant, north, east, south and west do the same, so that a macro can have them; two words do both (#map view top west). Alone it says how the map is turned. The map is found as you left it.',
    'In a window with no room for the map it stands over the upper part of the text while you search.',
    'For a large map, open the pane in a window of its own (its top right button, or #panes map window). F11 there fills the screen, and Esc goes back.',
  ], ['#map sage', '#map note:sage', '#map inn', '#map note danger Trolls at night', '#macro {F9} {#map view top}', '#panes map window']),
  command('panes', ['#panes', '#panes name', '#panes name on | off | window | client'], ["Alone, lists the panes by name. With a name it shows or hides that pane, or does what the last word says: window gives it a window of its own, client takes it back. The bar's Panes button has the same, and the layouts."], ['#panes', '#panes comm window'], ['panes']),
  command('reconnect', ['#reconnect', '#connect', '#disconnect'], ['#reconnect closes the connection to the game and makes a new one; #connect and #disconnect do one of the two. While disconnected, Enter connects as well.'], ['#reconnect'], ['reconnect', 'connect', 'disconnect']),
  command('runs', ['#runs', '#runs save [number] [1-5]', '#runs remove number'], [`${typed} Alone, lists the recorded runs. save keeps one, with stars if they are given: the one with that number in the list, or without a number the latest. What is played of an evening after it was saved is saved with it. remove takes away one that is not saved; those go by themselves after 14 days. History, on the start page, shows them all.`], ['#runs', '#runs save 1 4']),
  command('sync', ['#sync'], [`${typed} Fetches what is new in the account, sends what is new here, and says how it went.`]),
  command('weather', ['#weather', '#weather words', '#weather off', '#weather balloon', '#weather demo [sunrise | sunset | snow | birds | rain | life | places]', '#weather test', '#weather stop'], [`${typed} Tries a weather out over the game's own, by one word or several, also with the weather turned off in Settings; a word it does not know lists them all. Alone, it gives the game's weather back. A place among the words shows its scenery, and a bird's name the bird. off takes the weather away until then; Scenery, Life, Character effects, Balloons and the map's weather stay. #weather balloon flies a balloon with a notice. #weather demo shows the weather in a little over a minute and says what to look at; with a word, that one alone: life is birds, bats and what else is seen now and then. #weather stop ends it. #weather test opens a panel with every effect, one at a time: hold it, see it again, and mark it OK or Wrong with a comment. The marks are kept in a file in the app's folder, and Copy the result gives them as text.`], ['#weather rain night', '#weather', '#weather demo'], ['weather']),
];

/** The sections in the web's order, the commands by name. */
export function manual(): HelpSection[] {
  const mine = new Set(OWN.map((q) => q.heading));
  const web = helpSections().filter((q) => !LACKS.includes(q.heading) && !mine.has(q.heading)).map((q) => ({
    ...q,
    text: q.text
      // (There is no phone with this app.)
      .map((t) => t.replace(/^On a phone, where there is no menu bar, .*? (?=The full name is needed\.)/, '').replace(/ On a phone it opens .*? instead\./, ''))
      // (The tabs are named otherwise here.)
      .map((t) => t.replace('Appearance, Text input, Mapper,', 'Appearance, Text, Mapper,'))
      .map((t) => t.replace(/Drop the files on its page or choose them, .* files it #reads; a receipt then shows .*$/, 'Name the file there; Tab completes its path. A file it #reads is imported on its own. The page then says how much was translated, kept as #nop or skipped.')),
  }));
  const commands = [...web.filter((q) => q.group === 'commands'), ...OWN].sort((a, b) => (a.heading < b.heading ? -1 : 1));
  return [...web.filter((q) => q.group !== 'commands'), ...commands];
}

/** What `#help <arg>` prints: rows, or one line for a message. */
export function help(arg: string, cols: number): StyledRow[] | string {
  const word = arg.trim().replace(/^\{\s*(.*?)\s*\}$/, '$1').split(/\s+/)[0]!.toLowerCase().replace(/^#/, '');
  if (LACKS.includes(`#${word}`)) return `#${word} is not in this app.`;
  const own = OWN.find((q) => q.heading === `#${word}`);
  // (The shared code finds a section by the web's commands, or by a topic.)
  return own ? helpOutput(word, cols, [{ ...own, topics: [word] }]) : helpOutput(arg, cols, manual());
}
