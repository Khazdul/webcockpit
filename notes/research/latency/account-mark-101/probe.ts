// The account mark's probe (stage 101, the owner's addition): watts, CPU and what Firefox paints over a window.
// Shared by diag.spec.ts (Playwright) and, as plain strings, the Marionette harness. Not a spec.
import fs from 'node:fs';
import type { Page } from '@playwright/test';

const energy = (): number => Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/energy_uj', 'utf8')) / 1e6;
const RANGE = Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/max_energy_range_uj', 'utf8')) / 1e6;

/** CPU seconds of every process whose command line matches `re` (Playwright's Firefox: `ms-playwright`). */
export function cpuSecs(re: RegExp): number {
  let sum = 0;
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'latin1');
      if (!re.test(cmd)) continue;
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
      const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      sum += (Number(f[11]) + Number(f[12])) / 100;
    } catch {
      /* gone */
    }
  }
  return sum;
}

/** In the page: MozAfterPaint counted, with the painted area (CSS px²) and the union box. */
export const INSTALL = `(() => { if (window.__amN) return; const n = (window.__amN = { paint: 0, area: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, big: 0, rects: [] });
  window.addEventListener('MozAfterPaint', (e) => { n.paint++; const rs = e.clientRects ? [...e.clientRects] : []; let a = 0;
    for (const r of rs) { a += r.width * r.height; n.x0 = Math.min(n.x0, r.left); n.y0 = Math.min(n.y0, r.top); n.x1 = Math.max(n.x1, r.right); n.y1 = Math.max(n.y1, r.bottom); }
    n.area += a; if (a > 10000) n.big++; if (n.rects.length < 40) n.rects.push(rs.slice(0, 4).map((r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)])); }); })()`;
export const RESET = `(() => { const n = window.__amN; Object.assign(n, { paint: 0, area: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, big: 0, rects: [] }); })()`;
export const READ = `(() => { const n = window.__amN; const q = window.__wcQuiet; const m = document.querySelector('.wc-so-mark.is-pulse');
  const an = m ? m.getAnimations({ subtree: true }).map((a) => a.animationName + ':' + a.playState) : [];
  return { paint: n.paint, area: Math.round(n.area), box: n.paint ? [Math.round(n.x0), Math.round(n.y0), Math.round(n.x1 - n.x0), Math.round(n.y1 - n.y0)] : null, big: n.big, rects: n.rects.slice(0, 12), quiet: q ? { stepped: q.stepped(), steps: q.steps() } : null, mark: !!m, marks: document.querySelectorAll('.wc-so-mark.is-pulse').length, sky: (document.querySelector('[data-sky-mode]') || {dataset:{}}).dataset.skyMode || null, url: location.search, an, size: innerWidth + 'x' + innerHeight + '@' + devicePixelRatio }; })()`;

export interface Window {
  label: string;
  secs: number;
  watts: number;
  cpu: number;
  paints: number;
  areaPerPaint: number;
  read: unknown;
}

/** Measures `secs` on `page` after `settle`: W, CPU % (processes matching `re`), paints/s and their area. */
export async function measure(page: Page, label: string, secs: number, settle: number, re = /ms-playwright/): Promise<Window> {
  await page.evaluate(INSTALL);
  await page.waitForTimeout(settle * 1000);
  await page.evaluate(RESET);
  const e0 = energy(), c0 = cpuSecs(re), t0 = performance.now();
  await page.waitForTimeout(secs * 1000);
  const e1 = energy(), c1 = cpuSecs(re), t1 = performance.now();
  const read = (await page.evaluate(READ)) as { paint: number; area: number };
  const s = (t1 - t0) / 1000;
  let de = e1 - e0;
  if (de < 0) de += RANGE;
  const w: Window = { label, secs: Math.round(s), watts: +(de / s).toFixed(2), cpu: +(((c1 - c0) / s) * 100).toFixed(1), paints: +(read.paint / s).toFixed(1), areaPerPaint: read.paint ? Math.round(read.area / read.paint) : 0, read };
  console.log(`${label.padEnd(28)} ${w.secs}s ${w.watts} W cpu ${w.cpu} % paints ${w.paints}/s area/paint ${w.areaPerPaint} px² ${JSON.stringify(read).slice(0, 600)}`);
  return w;
}
