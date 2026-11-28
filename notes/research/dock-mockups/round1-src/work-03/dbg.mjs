// node dbg.mjs NN : renders the edge layers of variants/NN.css big, for looking at the drawing.
import fs from 'node:fs'; import path from 'node:path'; import { chromium } from '@playwright/test';
const dir = path.dirname(new URL(import.meta.url).pathname);
const [html, out, w = 1500, h = 400] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
await p.goto('file://' + path.resolve(html)); await p.screenshot({ path: out }); await b.close();
