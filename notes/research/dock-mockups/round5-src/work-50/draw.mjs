// The new drawings of 51–54. Filterless SVG used as masks over a CSS colour (so the pen is the
// tint's), except the leather's grain (53), a filter noise used as a background image (baked in
// black and white, as texture.ts does). Over-and-under is drawn with an SVG <mask> inside the image:
// the strands in white, the gaps round a strand passing over in black.

export function drawings({ svgUrl, num }) {
  const out = {};
  const svg = (vb, body, extra = '') => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${vb}' preserveAspectRatio='none'${extra}>${body}</svg>`;
  /** White drawing through an inner luminance mask (black there cuts), so the image's alpha is the drawing. */
  const masked = (vb, [x, y, w, h], body) => svg(vb, `<defs><mask id='m' maskUnits='userSpaceOnUse' x='${x}' y='${y}' width='${w}' height='${h}'><rect x='${x}' y='${y}' width='${w}' height='${h}' fill='#000'/>${body}</mask></defs><rect x='${x}' y='${y}' width='${w}' height='${h}' fill='#fff' mask='url(#m)'/>`);

  // ------------------------------------------------------------ 52: the cord round the title
  // A cap 10 × 19 (the row): the cord's two runs (y 3.5 and 15.5) come in from the right, close
  // to a point at the left, and the cord ends in a small round loop there: the knot.
  const cap = (sw) => svg('0 0 10 19', `<g fill='none' stroke='#fff' stroke-width='${sw}' stroke-linecap='round'><path d='M10.5,3.5C6.5,3.5 5.4,6 4.4,9.5C5.4,13 6.5,15.5 10.5,15.5'/><circle cx='2.6' cy='9.5' r='1.65'/></g><path d='M3.3,8.2L5.3,9.5L3.3,10.8Z' fill='#fff'/>`, " width='10' height='19'");
  out.CARTOUCHE_L = svgUrl(cap(1));
  out.CARTOUCHE_L_HOT = svgUrl(cap(1.45));
  out.CARTOUCHE_R = svgUrl(cap(1).replace("viewBox='0 0 10 19'", "viewBox='0 0 10 19'").replace('<g ', "<g transform='translate(10 0) scale(-1 1)' ").replace("<path d='M3.3", "<path transform='translate(10 0) scale(-1 1)' d='M3.3"));
  out.CARTOUCHE_R_HOT = svgUrl(cap(1.45).replace('<g ', "<g transform='translate(10 0) scale(-1 1)' ").replace("<path d='M3.3", "<path transform='translate(10 0) scale(-1 1)' d='M3.3"));
  // The fill inside the cord: the lens the cord draws.
  const fillCap = svg('0 0 10 19', `<path d='M10.5,3.5C6.5,3.5 5.4,6 4.4,9.5C5.4,13 6.5,15.5 10.5,15.5Z' fill='#fff'/>`, " width='10' height='19'");
  out.CARTOUCHE_FILL_L = svgUrl(fillCap);
  out.CARTOUCHE_FILL_R = svgUrl(fillCap.replace("<path ", "<path transform='translate(10 0) scale(-1 1)' "));
  // The separator's knot (52): one eye of the braid, two strands crossing round a lozenge, 18 × 7.
  out.SEP_KNOT = svgUrl(masked('0 0 18 7', [0, 0, 18, 7],
    `<g fill='none' stroke-linecap='round'><path d='M0.5,3.5C4,3.5 6,0.9 9,0.9S14,3.5 17.5,3.5' stroke='#fff' stroke-width='1.1'/><path d='M0.5,3.5C4,3.5 6,6.1 9,6.1S14,3.5 17.5,3.5' stroke='#fff' stroke-width='1.1'/></g><path d='M7,3.5L9,2.3L11,3.5L9,4.7Z' fill='#fff'/>`));

  // ------------------------------------------------------------ 53: the ribbon's swallowtail ends
  // A cap 7 × 13: the ribbon's end, notched.
  const tail = svg('0 0 7 13', `<path d='M0,0H7V13H0L3.2,6.5Z' fill='#fff'/>`, " width='7' height='13'");
  out.RIBBON_L = svgUrl(tail);
  out.RIBBON_R = svgUrl(tail.replace('<path ', "<path transform='translate(7 0) scale(-1 1)' "));
  // The leather's grain: pores (black) and their lit rims (white), 240 px tiles, as background images.
  const grain = (seed, matrix, color) => svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.3' numOctaves='2' seed='${seed}' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${matrix}'/><feGaussianBlur stdDeviation='.45' result='n'/><feFlood flood-color='${color}'/><feComposite operator='in' in2='n'/></filter><rect width='240' height='240' filter='url(%23g)'/></svg>`.replace('url(%23g)', 'url(#g)'));
  out.LEATHER_PORES = grain(5, '0 0 0 -2.2 1.25', '#000');
  out.LEATHER_RIMS = grain(5, '0 0 0 2.4 -1.45', '#fff');
  // A slow mottling of the hide: low noise in black.
  out.LEATHER_MOTTLE = svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.006 .009' numOctaves='3' seed='33' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 -1.1' result='n'/><feFlood flood-color='#000'/><feComposite operator='in' in2='n'/></filter><rect width='600' height='600' filter='url(#g)'/></svg>`);

  // ------------------------------------------------------------ 54: the four-strand plait
  // Four strands zigzag between the band's two borders (y M and M + 4u) at 45°: each is the same
  // zigzag, 8u long, shifted by 2u. They cross in three rows; a strand goes over and under in turn.
  const plait = ({ u, M, H, w, gap, periods }) => {
    const per = 2 * u; // the pattern repeats every 2u
    const W = per * periods;
    const top = M;
    const bot = M + 4 * u;
    const r = 0.75 * u; // the turn's rounding, along each leg
    // One strand: a zigzag with top vertices at x0 + 8u·k and bottom ones at x0 + 4u + 8u·k, its
    // turns rounded (a quadratic through the vertex), sampled as points.
    const zigPts = (x0, from, to) => {
      const v = [];
      for (let x = x0 - 8 * u * Math.ceil((x0 - from) / (8 * u) + 1); x <= to + 8 * u; x += 4 * u) v.push([x, Math.round((x - x0) / (4 * u)) % 2 === 0 ? top : bot]);
      const pts = [v[0]];
      for (let i = 1; i < v.length - 1; i++) {
        const [px, py] = v[i - 1], [x, y] = v[i], [nx, ny] = v[i + 1];
        const a = r / Math.hypot(x - px, y - py), b = r / Math.hypot(nx - x, ny - y);
        const p0 = [x - (x - px) * a, y - (y - py) * a], p2 = [x + (nx - x) * b, y + (ny - y) * b];
        for (let t = 0; t <= 1.0001; t += 0.125) pts.push([(1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * x + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * y + t * t * p2[1]]);
      }
      pts.push(v.at(-1));
      return pts;
    };
    const all = [];
    let strands = '';
    for (let k = 0; k < 4; k++) {
      const p = zigPts(2 * u * k, -2 * W, 3 * W);
      for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i]; const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.25); for (let j = 0; j < n; j++) all.push([x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n]); }
      strands += 'M' + p.map(([x, y]) => `${num(x)},${num(y)}`).join('L');
    }
    // crossings: rows m = 1, 2, 3 at y = top + m·u, x ≡ m (mod 2) in units of u; over and under in turn
    let over = '';
    const a = 0.55 * u;
    for (let m = 1; m <= 3; m++) {
      for (let xi = -4; xi * u <= W + 4 * u; xi++) {
        if ((((xi - m) % 2) + 2) % 2) continue;
        const x = xi * u, y = top + m * u;
        const s = (((xi % 2) + 2) % 2) === 0 ? 1 : -1; // the over strand's slope (y down)
        over += `M${num(x - a)},${num(y - a * s)}L${num(x + a)},${num(y + a * s)}`;
      }
    }
    const body = `<g fill='none' stroke-linejoin='round'><path d='${strands}' stroke='#fff' stroke-width='${w}'/><path d='${over}' stroke='#000' stroke-width='${w + 2 * gap}'/><path d='${over}' stroke='#fff' stroke-width='${w}'/></g>`;
    // The outer contour toward the game (y = H): the plait's lower edge, a hair inside it.
    const depth = [];
    for (let x = 0; x < W; x += 0.5) {
      let m = -Infinity;
      for (const [px, py] of all) { const dx = Math.abs(px - x); if (dx < w / 2 + 0.6) m = Math.max(m, py + Math.sqrt(Math.max(0, (w / 2) ** 2 - Math.min(dx, w / 2) ** 2))); }
      depth.push(Math.max(0, H - m + 0.35));
    }
    return { W, body, depth };
  };
  const band = plait({ u: 4, M: 2, H: 20, w: 2.3, gap: 1.0, periods: 8 });
  out.PLAIT = svgUrl(masked(`0 0 ${band.W} 20`, [-10, -10, band.W + 20, 40], band.body).replace("preserveAspectRatio='none'", `preserveAspectRatio='none' width='${band.W}' height='20'`));
  {
    const pts = band.depth.map((v, i) => `${num(i * 0.5)},${num(20 - v)}`);
    pts.push(`${num(band.W)},${num(20 - band.depth[0])}`);
    out.PLAIT_CONTOUR = svgUrl(svg(`0 0 ${band.W} 20`, `<path d='M0,0L${band.W},0L${pts.reverse().join('L')}Z'/>`, ` width='${band.W}' height='20'`));
  }
  // The grip (54): the same plait at the row's height, a little finer.
  const grip = plait({ u: 4, M: 1.5, H: 19, w: 2, gap: 0.9, periods: 8 });
  out.PLAIT_GRIP = svgUrl(masked(`0 0 ${grip.W} 19`, [-10, -10, grip.W + 20, 40], grip.body).replace("preserveAspectRatio='none'", `preserveAspectRatio='none' width='${grip.W}' height='19'`));

  // Solomon's knot for the joints (54): two loops, one lying and one standing, interlaced.
  {
    const st = 1.9, g = 0.95;
    const A = `M4.2,7.2H15.8A2.8,2.8 0 0 1 15.8,12.8H4.2A2.8,2.8 0 0 1 4.2,7.2Z`; // lying
    const B = `M7.2,4.2V15.8A2.8,2.8 0 0 0 12.8,15.8V4.2A2.8,2.8 0 0 0 7.2,4.2Z`; // standing
    // crossings at (7.2, 7.2) (12.8, 7.2) (12.8, 12.8) (7.2, 12.8): A over at the first and third, B at the others
    const aOver = 'M5.6,7.2H8.8M11.2,12.8H14.4';
    const bOver = 'M12.8,5.6V8.8M7.2,11.2V14.4';
    const ring = `<circle cx='10' cy='10' r='9.1' fill='none' stroke='#fff' stroke-width='.9'/>`;
    const body = `<g fill='none'><path d='${A}${B}' stroke='#fff' stroke-width='${st}'/><path d='${aOver}${bOver}' stroke='#000' stroke-width='${st + 2 * g}'/><path d='${aOver}${bOver}' stroke='#fff' stroke-width='${st}'/></g>${ring}<circle cx='10' cy='10' r='1' fill='#fff'/>`;
    out.SOLOMON = svgUrl(masked('0 0 20 20', [-1, -1, 22, 22], body));
    out.DISC = svgUrl(svg('0 0 20 20', `<circle cx='10' cy='10' r='9.8' fill='#fff'/>`));
  }
  // The knotwork lattice of the page (54): the plait without borders, every strand at 45°, thin.
  // Lines x - y = kT/2 and x + y = lT/2 cross at ((k + l)T/4, (l - k)T/4); over and under in turn.
  {
    const T = 36, s = 1.1, g = 0.9, a = 2.6;
    let lines = '';
    for (let k = -4; k <= 4; k++) lines += `M${(k * T) / 2 - T},${-T}l${3 * T},${3 * T}`;
    for (let l = -2; l <= 6; l++) lines += `M${(l * T) / 2 + T},${-T}l${-3 * T},${3 * T}`;
    let ov = '';
    for (let k = -6; k <= 6; k++) for (let l = -6; l <= 10; l++) {
      const x = ((k + l) * T) / 4, y = ((l - k) * T) / 4;
      if (x < -4 || x > T + 4 || y < -4 || y > T + 4) continue;
      const sl = (((k + l) % 2) + 2) % 2 === 0 ? 1 : -1;
      ov += `M${num(x - a)},${num(y - a * sl)}L${num(x + a)},${num(y + a * sl)}`;
    }
    const body = `<g fill='none'><path d='${lines}' stroke='#fff' stroke-width='${s}'/><path d='${ov}' stroke='#000' stroke-width='${s + 2 * g}'/><path d='${ov}' stroke='#fff' stroke-width='${s}'/></g>`;
    out.LATTICE = svgUrl(masked(`0 0 ${T} ${T}`, [-1, -1, T + 2, T + 2], body).replace("preserveAspectRatio='none'", `width='${T}' height='${T}'`));
  }
  return out;
}
