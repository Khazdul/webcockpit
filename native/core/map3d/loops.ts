// Direct3D's compiler (Windows) writes out every turn of a loop whose number of
// turns it knows, and then works on the whole: some of the Landscape's programs took
// it 10 to 40 s so, and one never ended. Here the number is times a one that
// only the card is told of: the loop stays a loop, some seconds at most, and
// the picture is the same (tests/loops.test.ts). Elsewhere nothing is changed: a loop written out draws quicker.

// One thing that compiler cannot have in such a loop: a place of an array or a vector written by a number
// worked out (`w[j] = …`): it would have to write the loop out, and gives up. tests/loops.test.ts looks for them.

/** Always 1: whoever links the program says so (app/src/map.rs `build`, gl.ts). */
export const ONE = 'uOne';

export function loosened(glsl: string): string {
  const out = glsl.replace(/for \(int (\w+) = (-?\d+); \1 (<=?) ([\w* ]+); \1\+\+\)/g, (_, i, from, less, n) => `for (int ${i} = ${from}; ${i} ${less} (${n}) * ${ONE}; ${i}++)`);
  return out === glsl ? glsl : out.replace('\n', `\nuniform int ${ONE};\n`);
}
