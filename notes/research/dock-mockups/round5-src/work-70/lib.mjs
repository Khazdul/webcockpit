// Shared helper for work-70..74/gen.mjs: an SVG string as a CSS url() data URI.
import fs from 'node:fs';
import path from 'node:path';
export const svg = (body, w, h, extra = '') =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'${extra}>${body}</svg>`).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;
export const write = (id, css) => {
  const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'variants', `${id}.css`);
  fs.writeFileSync(out, css);
  console.log('wrote', out);
};
