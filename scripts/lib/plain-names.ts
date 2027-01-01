// The pictures of the README tell of no place, people or person by name but
// made-up ones: what the fixtures say is said in other words (`plain`), and
// the bundled map is without its written marks (`plainMap`).
// For scripts/screenshots.ts and native/tools/pictures/take.sh.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, gunzipSync, gzipSync, inflateSync } from 'node:zlib';
import type { BrowserContext } from '@playwright/test';
import { buildSync } from 'esbuild';
import type { MapData } from '../../src/map/model.ts';
import { plain } from './plain-words.ts';
import type { Step } from './mume-feed.ts';

const ROOT = new URL('../../', import.meta.url);

/** A feed's steps in those words (byte for byte but for them: the words are ASCII). */
export const plainSteps = (steps: readonly Step[]): Step[] =>
  steps.map((s) => ('out' in s ? { ...s, out: Buffer.from(plain(s.out.toString('latin1')), 'latin1') } : { ...s, cmd: plain(s.cmd) }));

/** The map's own code (bundled: its files name each other without their endings). */
async function mapCode(): Promise<typeof import('../../src/map/mm2.ts') & typeof import('../../src/map/mm2-write.ts') & typeof import('../../src/map/model.ts')> {
  const contents = ['mm2', 'mm2-write', 'model'].map((f) => `export * from './src/map/${f}';`).join('\n');
  const { outputFiles } = buildSync({ stdin: { contents, resolveDir: fileURLToPath(ROOT) }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0]!.contents).toString('base64')}`);
}

/** `map` without the names that are written on it (an empty text would be called a new marker). */
function plainMap(map: MapData, text: number): MapData {
  const im = map.infomarks;
  return { ...map, infomarks: { ...im, text: im.text.map((t, i) => (im.type[i] !== text ? t : /^to /.test(t) ? 'to the hills' : '·')) } };
}

let files: Promise<{ map: Buffer; runs: Buffer }> | null = null;
const made = async (): Promise<{ map: Buffer; runs: Buffer }> => {
  const { readMm2, writeMm2, INFOMARK_TYPE } = await mapCode();
  const map = await readMm2(new Uint8Array(readFileSync(new URL('public/map/arda.mm2', ROOT))), async (z) => new Uint8Array(inflateSync(z)));
  const runs = gunzipSync(readFileSync(new URL('tests/fixtures/runs-demo.jsonl.gz', ROOT))).toString('utf8');
  return { map: Buffer.from(await writeMm2(plainMap(map, INFOMARK_TYPE.TEXT), async (raw) => new Uint8Array(deflateSync(raw)))), runs: gzipSync(plain(runs)) };
};

/** The pages of `ctx` get the map and the demo runs so, and the start page does not say the date. */
export async function plainPages(ctx: BrowserContext): Promise<void> {
  const { map, runs } = await (files ??= made());
  await ctx.route(/\/map\/arda\.mm2/, (r) => r.fulfill({ body: map, contentType: 'application/octet-stream' }));
  await ctx.route(/\/__fixtures\/runs-demo\.jsonl\.gz/, (r) => r.fulfill({ body: runs, contentType: 'application/octet-stream' }));
}
