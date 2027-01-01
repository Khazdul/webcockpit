// What the game's text says of the ground: snow that lies, frost, ice on the
// water. The room's own text has the snow every time, frost and ice when they
// are others than where one came from. It is of the place where one stands:
// told in a house or a cave it says nothing of the land, so what is heard is
// taken in a moment later, when Char.Vitals has come and there is a sky.
// Trusted for a while, since much of it is told only once. Pure.

export type OnGround = 'snow' | 'frost' | 'ice';

/** Every line here has been seen in the owner's saved runs (28 December 2026), letter for letter. How much, 0..1. */
const LINES: ReadonlyMap<string, readonly [OnGround, number]> = new Map([
  ["You don't see any more snow here.", ['snow', 0]],
  ['There is some snow on the ground.', ['snow', 0.5]],
  ['There is some snow on the ice.', ['snow', 0.5]],
  ['There is a lot of snow on the ground.', ['snow', 1]],

  ['The ground no longer feels frosty.', ['frost', 0]],
  ['You see some frost on the ground now.', ['frost', 0.25]],
  ['The ground is slightly frosty.', ['frost', 0.25]],
  // (After "starting to soften" comes "leaving its hold", then "slightly frosty".)
  ['The frost is leaving its hold of the ground.', ['frost', 0.35]],
  ['The ground is hardening with frost.', ['frost', 0.5]],
  ['The frosty ground is starting to soften.', ['frost', 0.6]],
  ['The ground is very frosty.', ['frost', 0.75]],
  ['The frost is making the ground feel solid.', ['frost', 1]],
  ['The ground is frozen solid.', ['frost', 1]],

  ['There is no longer any ice here.', ['ice', 0]],
  ['There is a thin film of ice on the water.', ['ice', 0.25]],
  ['Thick ice covers the water.', ['ice', 0.75]],
  ['The water is frozen solid.', ['ice', 1]],
]);
// Told of by others and never seen in those runs, so not listened for: "There is snow on the ground.", "The snow is so deep that
// it is almost impossible to move.", "The ground is frosty.", "There is some ice on the water.", "The ice is getting thick.",
// "The ice is slowly starting to melt.", "The ice is becoming very unstable."

/** So long it is trusted, ms. */
export const TRUST_MS = 15 * 60_000;
/** What comes with a room is there within this, ms. */
const ROOM_MS = 50;

export class HeardGround {
  private readonly known = new Map<OnGround, { much: number; at: number }>();
  /** Told of the room one has just come to. */
  private fresh = new Map<OnGround, number>();
  private at = 0;

  /** `sky`: there is one where the character is, by the last Char.Vitals. */
  hear(text: string, now: number, sky: boolean): void {
    const l = LINES.get(text);
    if (!l) return;
    this.settle(now, sky);
    this.fresh.set(...l);
    this.at = now;
  }
  settle(now: number, sky: boolean): void {
    if (!this.fresh.size || now - this.at < ROOM_MS) return;
    if (sky) for (const [what, much] of this.fresh) this.known.set(what, { much, at: this.at });
    this.fresh.clear();
  }
  much(what: OnGround, now: number): number {
    const k = this.known.get(what);
    return k && now - k.at < TRUST_MS ? k.much : 0;
  }
  /** Another character, or the game anew: another place. */
  forget(): void {
    this.known.clear();
    this.fresh.clear();
  }
}
