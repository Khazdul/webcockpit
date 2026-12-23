// Which characters a tab of History tells of: All, or those chosen. Each tab
// has its own choice; it begins at All with the program and is not saved.

import type { SpotlightSettings } from '../../../src/settings/types';

export class Chosen {
  private chosen: readonly string[] = [];

  /** Those chosen of `names`; none: All. */
  on(names: readonly string[]): string[] {
    return names.filter((n) => this.chosen.includes(n));
  }
  /** All (null) is all. A name alone when All was on, else it comes or goes; without the last one it is All again. */
  press(name: string | null, names: readonly string[]): void {
    const now = this.on(names);
    this.chosen = name === null ? [] : now.includes(name) ? now.filter((n) => n !== name) : [...now, name];
  }
  /** `f` for these characters, whatever it says of them itself. */
  over(f: SpotlightSettings, names: readonly string[]): SpotlightSettings {
    const characters = this.on(names);
    return { ...f, allCharacters: !characters.length, characters };
  }
}
