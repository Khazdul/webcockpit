// The core's one set of switches being tried (lab.ts). Only for the core's
// thread: the map's and the weather's are told by message.

import { keeper } from './disk';
import { LabStore, NEW_MAP, fromBefore } from './lab';

// (A unit test has no window's side to read from.)
const there = typeof host !== 'undefined' && typeof host.read === 'function';
export const lab = new LabStore(there ? host.read('lab.json') : null, (text) => there && keeper.write('lab.json', text));
let before = there && fromBefore((f) => host.read(f));
// (The file is there from the first start on: that one is not from before.)
if (there && !before && host.read('lab.json') === null) lab.update({});
/** Once: what is to be told of the new map, or null. */
export const newMap = (): string | null => {
  if (!before) return null;
  before = false;
  lab.update({});
  return lab.get().map.style === 'flat' ? null : NEW_MAP;
};
