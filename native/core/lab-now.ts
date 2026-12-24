// The core's one set of switches being tried (lab.ts). Only for the core's
// thread: the map's and the weather's are told by message.

import { LabStore } from './lab';

// (A unit test has no window's side to read from.)
const there = typeof host !== 'undefined' && typeof host.read === 'function';
export const lab = new LabStore(there ? host.read('lab.json') : null, (text) => there && host.write('lab.json', text));
