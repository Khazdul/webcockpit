// The words that open something which takes the keys (the map's search, a menu):
// the window lets the keys after such a line wait until the core has done with
// it. Any other command is sent and forgotten.

interface Said {
  readonly pattern: string;
  readonly body: string;
}
const SEARCH = 'mapsearch';
const MENUS = ['#exit', '#settings', '#scripts', '#profile'];
const plain = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Which of the player's words these are, and whether something else (a macro's body) says one of them. */
export function openersOf(aliases: readonly Said[]): { words: string[]; says(body: string): boolean } {
  // (An alias of the player's own by that name goes before the search's.)
  const words = aliases.some((a) => a.pattern === SEARCH) ? [] : [SEARCH];
  let any = /$^/;
  const learn = (): void => void (any = new RegExp(`(?:^|[;{])\\s*(?:${[...MENUS, ...words].map(plain).join('|')})(?=[\\s;}]|$)`, 'i'));
  learn();
  // An alias may say another alias.
  for (let more = true; more; ) {
    more = false;
    for (const { pattern, body } of aliases) {
      const word = /^\^?([^\s%^$&{}\\;]+)(?:\s|\$?$)/.exec(pattern)?.[1];
      if (!word || words.includes(word) || !any.test(body)) continue;
      words.push(word);
      more = true;
    }
    if (more) learn();
  }
  return { words, says: (body) => any.test(body) };
}
