// For lab-try.sh ready: in a copy of the owner's data, never in their own, the weather, Scenery and Life are turned on, so that what is new is there to be seen.
// node tools/lab-ready.mjs <the copy's folder>
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import v8 from 'node:v8';

const dir = process.argv[2];
if (!dir?.includes('/.cache/')) throw new Error('a copy only');
const db = new DatabaseSync(`${dir}/data.sqlite`);
const on = { scenery: true, life: true };
const spaces = { device: on };
for (const { db: name, key, v } of db.prepare("select db, key, v from records where store = 'settings'").all()) {
  if (name.startsWith('webcockpit-u-')) spaces[`account ${name.slice(13)}`] = on;
  // (The app's V8 is a version of its form ahead of Node's: the same but for the number.)
  const b = Buffer.from(v);
  const form = b[1];
  b[1] = Math.min(form, 15);
  const kept = v8.deserialize(b); // [its key, the settings]
  const s = kept[1];
  if (!s?.weather) throw new Error('the settings are not as this knows them');
  console.log(`before: ${JSON.stringify(s.weather)}`);
  s.weather = { ...s.weather, ...on, enabled: true, rested: true, woken: true };
  const out = v8.serialize(kept);
  out[1] = form;
  db.prepare("update records set v = ? where store = 'settings' and db = ? and key = ?").run(out, name, key);
  console.log(`${name}: weather, scenery and life are on`);
}
db.close();
// (What an older app would drop from the settings is remembered here: core/weather-more.ts.)
writeFileSync(`${dir}/weather-more.json`, JSON.stringify(spaces, null, 2));
