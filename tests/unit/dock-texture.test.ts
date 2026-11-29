// @vitest-environment happy-dom
// Stage 83 part H: the docks' noise textures as tinted background images
// (dock-themes/texture.ts), and where the dock layer writes what changes
// at every step of a resize (dock-layer.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dockFrame } from '../../src/layout/dock-frame';
import { dockLayer } from '../../src/layout/dock-layer';
import { NOISE_TILE, inkedImage, noInk, noiseImage, noiseSvg } from '../../src/layout/dock-themes/texture';
import { allocate } from '../../src/layout/allocate';
import { defaultSettings } from '../../src/settings/types';

describe('noise textures', () => {
  it('an SVG tile of the kind, the colour flooded in at the noise alpha', () => {
    const svg = noiseSvg('fibres', 'oklab(0.78 0.0291 0.0799)');
    expect(svg).toContain(`width='${NOISE_TILE.fibres}' height='${NOISE_TILE.fibres}'`);
    expect(svg).toContain("baseFrequency='.016 .1'");
    expect(svg).toContain("<feFlood flood-color='oklab(0.78 0.0291 0.0799)'/><feComposite operator='in' in2='n'/>");
    const wash = noiseSvg('wash', 'rgb(0, 0, 0)');
    expect(wash).toContain(`width='${NOISE_TILE.wash}'`);
    expect(wash).toContain("baseFrequency='.0022 .003'");
    expect(wash).toContain("result='n'/><feFlood flood-color='rgb(0, 0, 0)'/>");
  });

  it('nothing in a colour can close the attribute or the element', () => {
    const svg = noiseSvg('wash', `red'/><script>"&x`);
    expect(svg).toContain("flood-color='red/scriptx'");
  });

  it('as a CSS url: one double-quoted data URL, nothing unescaped that ends it', () => {
    const url = noiseImage('fibres', 'color(srgb 0.1 0.2 0.3 / 50%)');
    expect(url.startsWith('url("data:image/svg+xml,%3Csvg')).toBe(true);
    expect(url.endsWith('%3C%2Fsvg%3E")')).toBe(true);
    expect(url.slice(5, -2)).not.toMatch(/["#\s<>]/);
    expect(decodeURIComponent(url.slice('url("data:image/svg+xml,'.length, -2))).toBe(noiseSvg('fibres', 'color(srgb 0.1 0.2 0.3 / 50%)'));
  });

  it('no ink: empty, transparent, zero alpha', () => {
    for (const c of ['', 'transparent', 'rgba(0, 0, 0, 0)', 'rgba(0,0,0,0)', 'color(srgb 0 0 0 / 0)', 'oklab(0.5 0 0 / 0)']) expect(noInk(c)).toBe(true);
    for (const c of ['rgb(0, 0, 0)', 'oklab(0.78 0.03 0.08)', 'rgba(0, 0, 0, 0.5)', 'color(srgb 0 0 0 / 0.05)']) expect(noInk(c)).toBe(false);
  });
});

describe("Braid's drawings, inked", () => {
  // From the repository's root (vitest's working directory): this file's URL is not a file URL in happy-dom.
  const css = readFileSync('src/layout/dock-themes/braid.gen.css', 'utf8');
  const drawing = (name: string): string => css.match(new RegExp(`${name}: (url\\("[^"]*"\\));`))![1]!;

  it('every generated drawing takes the ink: the colour flooded in after its filter, the rest untouched', () => {
    for (const name of ['--braid-band', '--braid-corner', '--braid-elbow']) {
      const src = drawing(name);
      const out = inkedImage(src, 'oklch(0.75 0.05 80)')!;
      expect(out).not.toBeNull();
      const svg = decodeURIComponent(out.slice('url("data:image/svg+xml,'.length, -2));
      expect(svg).toContain("operator='out' result='o'/><feFlood flood-color='oklch(0.75 0.05 80)'/><feComposite operator='in' in2='o'/></filter>");
      expect(svg.match(/<feFlood/g)).toHaveLength(1);
      // Only the filter's end differs.
      const plain = decodeURIComponent(src.slice('url("data:image/svg+xml,'.length, -2));
      expect(svg.replace(" result='o'/><feFlood flood-color='oklch(0.75 0.05 80)'/><feComposite operator='in' in2='o'/>", '/>')).toBe(plain);
    }
  });

  it("a drawing with one filter of another kind (the headings' grip): its last result named, then flooded in sRGB", () => {
    const tex = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='76'%3E%3Cfilter id='g'%3E%3CfeTurbulence baseFrequency='.008 .55'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 -1.05'/%3E%3C/filter%3E%3Crect width='400' height='76' filter='url(%23g)'/%3E%3C/svg%3E")`;
    const svg = decodeURIComponent(inkedImage(tex, 'rgba(0, 0, 0, 0.4)')!.slice('url("data:image/svg+xml,'.length, -2));
    expect(svg).toContain("-1.05'/><feMerge result='o'><feMergeNode/></feMerge><feFlood color-interpolation-filters='sRGB' flood-color='rgba(0, 0, 0, 0.4)'/><feComposite color-interpolation-filters='sRGB' operator='in' in2='o'/></filter><rect");
    // Two filters: not a drawing this knows how to ink.
    expect(inkedImage(tex.replace('%3Crect', "%3Cfilter id='h'%3E%3C/filter%3E%3Crect"), 'rgb(1, 2, 3)')).toBeNull();
  });

  it("the themes' grip textures take the ink", () => {
    // Only the themes that still declare a grip texture (stage 85 C: Light's grip is its studs, a gradient).
    for (const file of ['iron', 'braid', 'light']) {
      const css = readFileSync(`src/layout/dock-themes/${file}.css`, 'utf8');
      const m = css.match(/--grip-tex: (url\("[^"]*"\));/);
      if (!m) continue;
      const tex = m[1]!;
      expect(inkedImage(tex, 'rgb(1, 2, 3)'), file).toContain("flood-color='rgb%281%2C%202%2C%203%29'");
    }
  });

  it('no drawing, no ink: null', () => {
    expect(inkedImage('', 'rgb(1, 2, 3)')).toBeNull();
    expect(inkedImage('none', 'rgb(1, 2, 3)')).toBeNull();
    expect(inkedImage('url("data:image/svg+xml,%3Csvg/%3E")', 'rgb(1, 2, 3)')).toBeNull();
    expect(inkedImage(drawing('--braid-band'), 'rgba(0, 0, 0, 0)')).toBeNull();
  });
});

describe('dock layer: what a resize step writes', () => {
  const cell = { w: 8, h: 16 };
  const view = { W: 1280, H: 800, dpr: 1 };
  function layer() {
    const root = document.createElement('div');
    document.body.append(root);
    const s = defaultSettings();
    const frame = (size: number) => {
      const layout = structuredClone(s.layout);
      layout.docks.right.tracks[0]!.size = size;
      const r = allocate({ layout, panes: s.panes, present: new Set(), cols: 160, rows: 50, barCells: 0 });
      return dockFrame(r);
    };
    const l = dockLayer(root, () => null);
    return { root, s, frame, l };
  }

  it("the dock's box is on its surface, never on the dock (a custom property restyles every descendant)", () => {
    const { root, s, frame, l } = layer();
    l.sync(frame(25), s.dockLook, cell, s, view);
    const dock = root.querySelector<HTMLElement>('.wc-dock')!;
    const surface = dock.querySelector<HTMLElement>('.wc-dock-surface')!;
    expect(dock.style.getPropertyValue('--dock-x')).toBe('');
    expect(dock.style.getPropertyValue('--dock-w')).toBe('');
    const x0 = surface.style.getPropertyValue('--dock-x');
    expect(x0).toMatch(/px$/);
    expect(surface.style.getPropertyValue('--dock-y')).toBe('0px');
    l.sync(frame(30), s.dockLook, cell, s, view);
    expect(parseFloat(surface.style.getPropertyValue('--dock-x'))).toBe(parseFloat(x0) - 5 * cell.w);
    expect(dock.style.getPropertyValue('--dock-x')).toBe('');
  });
});
