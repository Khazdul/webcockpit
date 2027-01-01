// What the README's pictures say in the place of what the fixtures say: no place,
// people or person by name but made-up ones. (Apart from plain-names.ts, so that Node alone can read it.)

/** In this order; a word with a capital has its own row where both are said. */
const WORDS: readonly (readonly [RegExp, string])[] = [
  [/Sign of the Prancing Pony Inn/g, 'Sign of the Grey Goose'],
  [/Old East Road/g, 'Long Road'],
  [/at the Pony/g, 'at the Goose'],
  [/the Ford of Bruinen/g, 'the Old Ford'],
  [/Bree/g, 'Millford'],
  [/Rivendell/g, 'the lake'],
  [/half-orc ruffian/g, 'masked ruffian'],
  [/ in (Orkish|Khuzdul)/g, ''],
  [/orcs/g, 'wolves'],
  [/2 trolls/g, '2 bears'],
  [/\bAn orc\b/g, 'A wolf'],
  [/\ban orc\b/g, 'a wolf'],
  [/Throzghul/g, 'Ragnulf'],
  [/\bDori\b/g, 'Signe'],
  [/\bLindir\b/g, 'Torvald'],
  [/\bEcthel\b/g, 'Ingrid'],
  [/\bgaldor\b/g, 'halvard'],
  [/Ibuki the Half-Elf/g, 'Ibuki the Fox'],
  [/Half-Elf/g, 'Fox'],
  [/A round green/g, 'A small green'],
  [/wight-noble/g, 'pale knight'],
  [/barrow-wight/g, 'restless knight'],
  [/stone-troll/g, 'stone giant'],
  [/\b([Aa])n elven acolyte/g, '$1 hooded acolyte'],
  [/elven acolyte/g, 'hooded acolyte'],
];
export const plain = (text: string): string => WORDS.reduce((t, [from, to]) => t.replace(from, to), text);
