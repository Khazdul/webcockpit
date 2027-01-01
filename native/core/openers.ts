// The words that open something which takes the keys (the map's search, a menu):
// the window lets the keys after such a line wait until the core has done with
// it. Any other command is sent and forgotten.

interface Said {
  readonly pattern: string;
  readonly body: string;
}
const SEARCH = 'mapsearch';
const MENUS = ['#exit', '#settings', '#scripts', '#profile'];
/** An alias that begins with a word of its own. */
const WORD = /^\^?([^\s%^$&{}\\;]+)(?:\s|\$?$)/;
const plain = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Which of the player's words these are, and whether something else (a macro's body) says one of them. */
export function openersOf(aliases: readonly Said[]): { words: string[]; shapes: string[]; says(body: string): boolean } {
  // (An alias of the player's own by that name goes before the search's.)
  const words = aliases.some((a) => a.pattern === SEARCH) ? [] : [SEARCH];
  let any = /$^/;
  const learn = (): void => void (any = new RegExp(`(?:^|[;{])\\s*(?:${[...MENUS, ...words].map(plain).join('|')})(?=[\\s;}]|$)`, 'i'));
  learn();
  // An alias may say another alias.
  for (let more = true; more; ) {
    more = false;
    for (const { pattern, body } of aliases) {
      const word = WORD.exec(pattern)?.[1];
      if (!word || words.includes(word) || !any.test(body)) continue;
      words.push(word);
      more = true;
    }
    if (more) learn();
  }
  // One that begins with anything (`%1 inn`) is known by its plain parts, `~$` (`~` with no `$` at its end) and then those (app/src/keys.rs `Shape`).
  // Only text and `%1`: other patterns the window cannot read, nor one that is all wildcard, which would hold every line.
  const shapes = aliases.flatMap(({ pattern, body }) => {
    const [, inner, end] = /^\^?((?:[^%{}\\$&~]|%\d\d?)*)(\$?)$/.exec(pattern) ?? [];
    if (!inner || WORD.test(pattern) || !/%\d/.test(inner) || !any.test(body)) return [];
    const parts = inner.split(/%\d\d?/);
    return parts.some((p) => p.trim()) ? [`~${end}\0${parts.join('\0')}`] : [];
  });
  return { words, shapes, says: (body) => any.test(body) };
}
