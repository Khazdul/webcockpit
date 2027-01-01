// What the in-game look picker is told about the character (stage 84 part
// E): the game's state read into the picker's plain `PickerSubject` and
// `PickerMember` (src/looks/picker.tsx), so the picker itself needs no
// GameState and the start page's "Look for <Name>" can share it.

import type { GameState } from '../gmcp/state';
import type { PickerMember, PickerSubject } from './picker';
import { lookName } from './types';

/** Yourself as the game knows you now (read at every render of the picker: the bars stay live). */
export function gameSubject(game: GameState): () => PickerSubject {
  return () => {
    const v = game.char.view();
    const vit = (k: 'hp' | 'mana' | 'mp'): number => {
      const x = v.vitals[k];
      return x.value !== null && x.max ? Math.max(0, Math.min(1, x.value / x.max)) : 1;
    };
    return {
      name: v.name,
      race: v.race,
      subrace: v.subrace,
      sex: game.sex,
      level: v.level,
      vitals: { hp: vit('hp'), mana: v.mana ? vit('mana') : null, mv: vit('mp') },
    };
  };
}

/** The group member called `name` (labelled or not), or null. */
export function gameMember(game: GameState, name: string): PickerMember | null {
  const m = [...game.group.list(), ...game.group.unlabeled()].find((x) => lookName(x.name) === lookName(name));
  return m ? { name: m.name, npc: m.type === 'npc' } : null;
}
