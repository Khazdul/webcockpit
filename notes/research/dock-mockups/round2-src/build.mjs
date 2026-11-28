// node build.mjs <out.html> [NN ...]
// Assembles one standalone page: base.html + the captured app (capture/app.css, capture/capture.json,
// capture/img/*.webp) + variants/NN.css and variants/NN.json (all of them, or only the given ids).
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
const [out, ...only] = process.argv.slice(2);
if (!out) { console.error('usage: node build.mjs <out.html> [NN ...]'); process.exit(1); }
const read = (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8');

const ids = fs.readdirSync(path.join(dir, 'variants')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => !only.length || only.includes(id)).sort();
let css = '';
const metas = [];
for (const id of ids) {
  const meta = JSON.parse(read('variants', `${id}.json`));
  if (meta.id !== id) throw new Error(`variants/${id}.json: "id" must be "${id}"`);
  metas.push(meta);
  if (fs.existsSync(path.join(dir, 'variants', `${id}.css`))) css += `\n/* ===================================================== ${id} */\n${read('variants', `${id}.css`)}`;
}
const images = {};
for (const f of fs.readdirSync(path.join(dir, 'capture', 'img')).filter((f) => f.endsWith('.webp'))) {
  images[f.slice(0, -5)] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, 'capture', 'img', f)).toString('base64')}`;
}
// "</" inside a script element would end it: escape it in the JSON.
const json = (v) => JSON.stringify(v).replace(/<\//g, '<\\/');
const html = read('base.html')
  .replace('/*APP_CSS*/', () => read('capture', 'app.css'))
  .replace('/*VARIANT_CSS*/', () => css)
  .replace('/*CAPTURE*/null', () => json(JSON.parse(read('capture', 'capture.json'))))
  .replace('/*IMAGES*/{}', () => json(images))
  .replace('/*VARIANT_META*/[]', () => json(metas));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, html);
console.log('built', out, `${(html.length / 1024 / 1024).toFixed(2)} MB`, ids.join(',') || '(no variants)');
