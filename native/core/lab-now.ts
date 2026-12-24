// The core's one set of switches being tried (lab.ts), and the one watch of
// where the character is (place.ts). Only for the core's thread: the map's
// and the weather's are told by message.

import { LabStore } from './lab';

export const lab = new LabStore(host.read('lab.json'), (text) => host.write('lab.json', text));
