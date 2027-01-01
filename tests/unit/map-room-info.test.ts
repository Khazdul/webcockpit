import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { factsOf, roomInfo } from '../../src/map/room-info';
import { FLAGS, badgesOf } from '../../src/map/signs';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const signs = (r: number) => badgesOf(map.mobFlags[r]!, map.loadFlags[r]!).map((k) => FLAGS[k]!);

it('says at the herbs which herb it is, at the quest which quest', () => {
  expect(factsOf('Herb: sage', ['herb', 'water'], 'herb')[0]).toEqual({ icon: 'herb', says: 'Herbs', text: 'sage' });
  expect(factsOf('Herb: sage\nHerb: mint\nHebr: rue', ['herb'])[0]!.text).toBe('sage, mint, rue');
  expect(factsOf('Quest: Arrowhead hunt', ['quest_mob', 'shop'], 'shop').map((f) => [f.icon, f.text])).toEqual([['shop', ''], ['quest_mob', 'Arrowhead hunt']]);
  // Words of no kind: at the sign they are about, else as the map's note.
  expect(factsOf('reveal key', ['key'])).toMatchObject([{ icon: 'key', text: 'reveal key' }]);
  expect(factsOf('notrack', ['water'])).toMatchObject([{ icon: 'map', says: 'Map note', text: 'notrack' }, { icon: 'water', text: '' }]);
  expect(factsOf('', ['herb'])[0]!.text).toContain('does not say');
});

it('no note of the map is lost, and no sign tells nothing', () => {
  const plain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  for (let r = 0; r < map.roomCount; r++) {
    const kinds = signs(r);
    const note = map.notes[r]!;
    if (!note && !kinds.length) continue;
    const { facts } = roomInfo(map, r);
    const said = plain(facts.map((f) => f.text).join(' '));
    for (const l of note.split(/[\n;]/).map((w) => plain(w.replace(/^\s*(herbs?|hebr|quests?|item|eq|equipment|load|hidden)\s*:/i, '')))) if (l && !said.includes(l)) throw new Error(`${r}: ${l} is not in ${said}`);
    for (const flag of kinds) {
      const [first] = roomInfo(map, r, { flag }).facts;
      if (first!.icon !== flag || !first!.says) throw new Error(`${r}: ${flag} tells nothing`);
    }
  }
});
