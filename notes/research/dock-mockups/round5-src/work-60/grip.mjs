// node work-60/grip.mjs : prints the CSS block of 60's grip (light.css's `--grip-tex` inked as
// texture.ts `inkedImage` inks it: the light ink per tint at 34 %, the shade at 45 %).
// The inks are read from the mock with work-60/inks.mjs.
const INK = {
  black: [0.753375, 0.650108, 0.534737], red: [0.786812, 0.627916, 0.582315], green: [0.655091, 0.687962, 0.561608],
  blue: [0.649123, 0.670591, 0.710387], grey: [0.753374, 0.650108, 0.534739], orange: [0.758768, 0.649409, 0.51791],
  purple: [0.726114, 0.641741, 0.690862],
};
const svg = (flood) => `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='76'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.42 .5' numOctaves='2' seed='11' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 4 -1.75'/><feMerge result='o'><feMergeNode/></feMerge><feFlood color-interpolation-filters='sRGB' flood-color='${flood}'/><feComposite color-interpolation-filters='sRGB' operator='in' in2='o'/></filter><rect width='240' height='76' filter='url(#g)'/></svg>`;
const uri = (s) => `url("data:image/svg+xml,${encodeURIComponent(s).replace(/'/g, '%27')}")`;
const pc = (v) => Math.round(v * 255);
let css = `.V .dkf { --grip-b: ${uri(svg('rgba(0,0,0,0.45)'))}; }\n`;
for (const [t, [r, g, b]] of Object.entries(INK)) css += `.V[data-tint="${t}"] .dkf { --grip-a: ${uri(svg(`rgba(${pc(r)},${pc(g)},${pc(b)},0.34)`))}; }\n`;
process.stdout.write(css.replaceAll('.V', `.v${process.argv[2] ?? '60'}`));
