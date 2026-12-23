// A clean folder for the desktop app (its --dir) in a known state, for the bench (series-107-m71.sh):
//   node native-seed.mjs <dir> <template dir> <default-settings.json> <weather on|off> <clock day|night> <panes default|all>
// The settings record is the build's own defaults (series-93-lib.sh defaults_json) with the weather's switch and, for
// `all`, Timers, Statistics and Map search on too. The game clock is the one series-93-lib.sh clock_script gives a
// browser: 12 Astron 2973, 12:00 or 23:00 now, and it runs on from there.
// The template is a folder the same app made at a first start (its databases' versions are in it).
// The app keeps IndexedDB and localStorage in SQLite, the values as V8 serializes them (native/core/idb.ts).
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { DatabaseSync } from 'node:sqlite';

const [dir, template, defaults, weather, clock, panes] = process.argv.slice(2);
if (!['on', 'off'].includes(weather) || !['day', 'night'].includes(clock) || !['default', 'all'].includes(panes)) { console.error('usage: see the header'); process.exit(2); }
fs.rmSync(dir, { recursive: true, force: true });
fs.cpSync(template, dir, { recursive: true });
const s = JSON.parse(fs.readFileSync(defaults, 'utf8'));
s.weather.enabled = weather === 'on';
if (panes === 'all') for (const p of ['timers', 'statistics', 'mapsearch/main']) s.panes[p].on = true;
const now = Math.floor(Date.now() / 1000);
const at = 2973 * 518400 + 3 * 43200 + 11 * 1440 + (clock === 'day' ? 12 : 23) * 60;
const db = new DatabaseSync(path.join(dir, 'data.sqlite'));
const put = db.prepare('INSERT OR REPLACE INTO records VALUES (?, ?, ?, ?)');
put.run('', 'local', 'swc.clock', v8.serialize(['wc.clock', JSON.stringify({ epoch: now - at, precision: 'minute', lastSync: now, reason: null })]));
put.run('webcockpit', 'settings', 'smain', v8.serialize(['main', s]));
db.close();
