// Long work in small pieces, so that the map goes on living beside it: a
// generator that stops at each `yield` (a millisecond or so apart), and
// something that goes on with it for as long as there is time.

/** For checks: told as each part of a long work begins. */
export const clock: { said: ((part: string) => void) | null } = { said: null };
export const part = (name: string): void => clock.said?.(name);

/** `yield true`: nothing more can be done just now (something is made elsewhere). */
export type Slow<T = void> = Generator<boolean | undefined, T, undefined>;

/** All of it at once. */
export function whole<T>(g: Slow<T>): T {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/** Goes on for so many ms, or until it has to wait; true: it is done. */
export function some(g: Slow<unknown>, ms: number): boolean {
  const end = performance.now() + ms;
  do {
    const r = g.next();
    if (r.done) return true;
    if (r.value) return false;
  } while (performance.now() < end);
  return false;
}

/** Stops until `ready` says so. */
export function* until(ready: () => boolean): Slow {
  while (!ready()) yield true;
}
