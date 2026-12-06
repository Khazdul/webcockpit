// The series' validity check of review r6: the share of sends (the first dropped) with no commit of the main surface
// before the next send. Prints "<share> <sends without> <sends>"; the lib marks the run INVALID above 0.05.
//   node notes/research/latency/nocommit.mjs <dump.json>
import fs from 'node:fs';
import { sends } from './review/scripts/r6/lib.mjs';
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const ss = sends(d), none = ss.filter((s) => !s.cs.length).length;
console.log(`${ss.length ? (none / ss.length).toFixed(3) : 'NaN'} ${none} ${ss.length}`);
