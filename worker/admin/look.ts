// How the admin page looks (stage 105, ADR 0209, the drawing m9): light and
// dark by one set of colours, a narrow menu at the left, rows in one panel,
// a board on one desktop screen, and under 700 px the phone's page with its
// bar. No inline styles anywhere (the CSP); the few widths that follow a
// figure are set by the script through CSSOM.

export const ADMIN_LOOK = `
:root {
  color-scheme: light dark;
  --bg: light-dark(#f4f6f4, #131614);
  --surface: light-dark(#ffffff, #1b1f1c);
  --sunk: light-dark(#e8ece8, #0e110f);
  --over: light-dark(#f8faf8, #202521);
  --ink: light-dark(#1b211d, #e7ebe8);
  --muted: light-dark(#56605a, #a3ada6);
  --line: light-dark(#dfe4df, #2d332f);
  --edge: light-dark(#7d8881, #77827b);
  --accent: light-dark(#0f6e47, #5cc493);
  --on-accent: light-dark(#ffffff, #0b1c13);
  --soft: light-dark(#e2efe8, #20352a);
  --mark: light-dark(#158257, #3fa37d);
  --app: light-dark(#b35a00, #e8a04c);
  --warn: light-dark(#ad2b23, #f39a90);
  --on-warn: light-dark(#ffffff, #2b0d0a);
  --warn-soft: light-dark(#fbebe9, #38211f);
  --shade: light-dark(rgb(20 30 24 / .14), rgb(0 0 0 / .55));
  --veil: rgb(8 14 10 / .45);
  --r: 10px;
}
:root[data-theme=light] { color-scheme: light; }
:root[data-theme=dark] { color-scheme: dark; }
* { box-sizing: border-box; }
/* The script keeps what is read in its place when a part is drawn again. */
html { -webkit-text-size-adjust: 100%; overflow-anchor: none; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
h1, h2, h3, p, dl, dd, ul { margin: 0; }
button, input, select { font: inherit; color: inherit; }
button { cursor: pointer; }
a { color: var(--accent); text-underline-offset: 3px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
h1:focus, .pop-in:focus { outline: none; }
svg { display: block; }
.i { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
[hidden] { display: none !important; }
.part { display: contents; }
.part[aria-busy=true] > * { opacity: .6; }
.mut { color: var(--muted); }
.warn { color: var(--warn); }
.small { color: var(--muted); font-size: 13px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.phone { display: none; }

/* --- buttons and fields */
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 32px; padding: 4px 12px; border-radius: 8px; border: 1px solid var(--edge); background: var(--surface); font-size: 14px; font-weight: 550; white-space: nowrap; }
.btn:hover { border-color: var(--ink); }
.btn.is-danger { color: var(--warn); }
.btn.quiet { border-color: transparent; background: none; }
.btn.quiet:hover { background: var(--warn-soft); }
.btn.is-primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.btn.is-primary.is-danger { background: var(--warn); border-color: var(--warn); color: var(--on-warn); }
.btn:disabled { opacity: .45; cursor: default; }
.linkish { border: 0; background: none; padding: 0; color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
.field, .search, .lim, .pick { border: 1px solid var(--edge); background: var(--surface); border-radius: 8px; padding: 4px 10px; min-height: 32px; font-size: 14px; }
.field { width: 100%; }
.search { flex: 0 1 200px; width: 200px; min-width: 0; }
.lim { width: 96px; text-align: right; flex: none; }
.lim.is-changed { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.lim[aria-invalid] { border-color: var(--warn); box-shadow: inset 0 0 0 1px var(--warn); }
.order { display: inline-flex; gap: 6px; }
.turn { padding: 0 8px; }
.def { color: var(--muted); font-size: 13px; white-space: nowrap; }
/* The switch: the button is the touch target, ::before the track, i the knob. */
.switch { flex: none; position: relative; width: 44px; height: 32px; border: 0; padding: 0; background: none; border-radius: 8px; }
.switch::before { content: ''; position: absolute; left: 2px; right: 2px; top: 50%; height: 22px; margin-top: -11px; border-radius: 11px; background: var(--surface); border: 1.5px solid var(--edge); transition: background .15s; }
.switch i { position: absolute; left: 7px; top: 50%; width: 12px; height: 12px; margin-top: -6px; border-radius: 50%; background: var(--edge); transition: translate .15s; }
.switch.is-on::before { background: var(--accent); border-color: var(--accent); }
.switch.is-on i { translate: 18px 0; background: var(--on-accent); }
.switch:disabled { opacity: .5; }

/* --- the info box */
.info { flex: none; width: 28px; height: 28px; display: inline-grid; place-items: center; border: 0; background: none; color: var(--muted); border-radius: 50%; padding: 0; vertical-align: middle; }
.info:hover, .info[aria-expanded=true] { color: var(--accent); background: var(--soft); }
.pop { position: fixed; z-index: 30; width: 400px; }
.pop-in { position: relative; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 10px 36px var(--shade); padding: 16px 18px; font-size: 14px; max-height: calc(100vh - 16px); overflow: auto; }
.fi h3 { font-size: 16px; font-weight: 650; margin-bottom: 10px; }
.fi dl { display: grid; gap: 10px; }
.fi-row { display: grid; grid-template-columns: 82px minmax(0, 1fr); gap: 12px; }
.fi-row dt { color: var(--muted); }
.fi-row dd { overflow-wrap: anywhere; }
.fi-row.is-now dt { color: var(--accent); font-weight: 650; }
.fi-row.is-now dt::after { content: ' (now)'; font-weight: 400; }
.fi-row.is-danger dt { color: var(--warn); font-weight: 600; }
.fi-foot { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; }
.fi-foot .btn { margin-top: 8px; color: var(--ink); }

/* --- the confirmation, and the line after it */
.veil { position: fixed; inset: 0; z-index: 40; background: var(--veil); display: grid; place-items: center; padding: 16px; }
.ask { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 22px; width: 100%; max-width: 460px; max-height: 100%; overflow: auto; box-shadow: 0 16px 48px var(--shade); }
.ask h2 { font-size: 18px; line-height: 1.35; font-weight: 650; overflow-wrap: anywhere; }
.ask p { margin-top: 8px; color: var(--muted); overflow-wrap: anywhere; }
.ask p b { color: var(--ink); }
.ask p.warn, .ask .ask-err { color: var(--warn); }
.ask-err:empty { display: none; }
.ask label { display: block; font-size: 14px; margin-top: 14px; overflow-wrap: anywhere; }
.ask .field { margin-top: 5px; }
.ask .note { background: var(--warn-soft); color: var(--ink); }
.ask-btns { display: flex; justify-content: flex-end; gap: 10px; margin-top: 22px; }
.ask-btns .btn { min-height: 36px; padding-inline: 14px; }
.changes { margin-top: 8px; padding-left: 20px; overflow-wrap: anywhere; }
.toast { pointer-events: none; position: fixed; z-index: 50; left: 50%; bottom: 28px; translate: -50% 0; background: var(--ink); color: var(--bg); border-radius: 8px; padding: 9px 16px; width: max-content; max-width: calc(100vw - 32px); overflow-wrap: anywhere; }
.toast.is-bad { background: var(--warn); color: var(--on-warn); }

/* --- graphs */
.plot { border-radius: 6px; min-width: 0; }
.chart { overflow: visible; touch-action: pan-y; max-width: 100%; }
.grid { stroke: var(--line); stroke-width: 1; }
.axis { fill: var(--muted); font-size: 12px; }
.line { stroke: var(--mark); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
.line.is-2 { stroke: var(--edge); stroke-width: 1.5; }
.line.is-app { stroke: var(--app); stroke-width: 1.75; }
.area { fill: var(--mark); opacity: .09; }
.bar-v { fill: var(--mark); opacity: .85; }
.bar-v.is-today, .bar-v.is-est { opacity: .45; }
.bar-v.is-hot { opacity: 1; fill: var(--ink); }
.bar-app { fill: var(--app); }
.bar-app.is-today { opacity: .55; }
.dot-v { fill: var(--mark); }
.dot-v.is-2 { fill: var(--edge); }
.dot-v.is-app { fill: var(--app); }
.mark { stroke: var(--edge); stroke-width: 1; }
.legend { display: inline-flex; gap: 4px 16px; margin-right: 12px; }
.legend span { display: flex; align-items: center; gap: 7px; }
.legend i, .key i { flex: none; width: 16px; height: 2px; background: var(--mark); }
.legend .two i, .key.two i { background: var(--edge); }
.legend .app i, .key.app i { background: var(--app); }
.key.no i { background: none; }
.tbox { max-height: 260px; overflow: auto; }
table { border-collapse: collapse; width: 100%; font-size: 14px; }
th, td { text-align: right; padding: 3px 0 3px 14px; white-space: nowrap; }
th:first-child, td:first-child { text-align: left; padding-left: 0; }
th { position: sticky; top: 0; background: var(--surface); color: var(--muted); font-weight: 400; }
.bb th { background: var(--bg); }
td { border-top: 1px solid var(--line); }

/* --- the frame: one slim menu, one column */
.rail { position: fixed; z-index: 20; inset: 0 auto 0 0; width: 84px; overflow: hidden auto; scrollbar-width: none; background: var(--surface); border-right: 1px solid var(--line); padding: 10px 8px; display: flex; flex-direction: column; }
.group + .group { margin-top: 10px; }
.place { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; width: 100%; min-height: 48px; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--muted); font-size: 12px; line-height: 16px; text-decoration: none; }
.place:hover { color: var(--ink); background: var(--bg); }
.place[aria-current] { color: var(--accent); background: var(--soft); font-weight: 600; }
.place:focus-visible { outline-offset: -2px; }
.badge { background: var(--warn); color: var(--on-warn); font-size: 12px; font-weight: 650; line-height: 18px; min-width: 18px; padding: 0 5px; border-radius: 9px; text-align: center; }
.place .badge { position: absolute; top: 2px; left: calc(50% + 6px); }
.foot { margin-top: auto; padding-top: 10px; }
.env { color: var(--muted); font-size: 12px; line-height: 16px; text-align: center; margin-top: 6px; display: grid; gap: 2px; justify-items: center; overflow-wrap: anywhere; }
.env.is-test > :first-child { background: var(--warn); color: var(--on-warn); font-weight: 650; border-radius: 6px; padding: 1px 7px; }
.bar { display: none; }
main { margin-left: 84px; padding: 14px 24px 40px; }
.in { max-width: 1280px; margin: 0 auto; }
.in:not(.is-board) { padding-right: max(0px, calc(min(100%, 1280px) - 1080px)); }
main:has(> .is-board) { padding-bottom: 18px; }
.head { display: flex; align-items: center; gap: 12px; min-height: 36px; }
.is-board .head { margin-bottom: 6px; }
h1 { flex: none; font-size: 22px; line-height: 1.3; font-weight: 650; letter-spacing: -.01em; }
.head .info { margin-left: -8px; }
.again { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; min-height: 32px; border: 0; border-radius: 8px; background: none; color: var(--muted); padding: 0 6px; font-size: 13px; }
.again:hover { color: var(--ink); background: var(--sunk); }
.again.is-busy .i { animation: turn 1s linear infinite; }
@keyframes turn { to { rotate: 360deg; } }
.tools { display: flex; align-items: center; gap: 12px; }
.lead { color: var(--muted); font-size: 14px; }
.ok { display: inline-flex; gap: 4px; align-items: center; color: var(--accent); white-space: nowrap; vertical-align: middle; }
.note { background: var(--sunk); border-radius: 8px; padding: 8px 14px; margin-top: 12px; font-size: 14px; overflow-wrap: anywhere; }
.note.is-bad { background: var(--warn-soft); color: var(--warn); }
.seg { display: inline-flex; background: var(--sunk); border-radius: 8px; padding: 3px; gap: 2px; }
.seg > * { border: 0; background: none; color: var(--muted); text-decoration: none; padding: 3px 12px; border-radius: 6px; text-align: center; font-size: 14px; white-space: nowrap; }
.seg > *:hover { color: var(--ink); }
.seg > [aria-pressed=true], .seg > [aria-current] { background: var(--surface); color: var(--ink); font-weight: 600; box-shadow: 0 1px 2px var(--shade); }
.seg.sub { display: none; }

/* --- a list: a heading line with the names of the columns, then rows of one line */
.list { margin-top: 18px; scroll-margin-top: 12px; }
.in > [id], .in .part > [id] { scroll-margin-top: 4px; }
.cap { display: flex; align-items: center; gap: 14px; padding: 0 17px 6px 0; }
.cap h2 { flex: 1; min-width: 0; font-size: 14px; }
.cap > span { color: var(--muted); font-size: 13px; }
.panel { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); min-width: 0; }
.item { border-top: 1px solid var(--line); scroll-margin-top: 12px; }
.panel > .item:first-child, .panel > .part:first-child > .item:first-child { border-top: 0; }
.row { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 42px; padding: 4px 16px; border: 0; background: none; text-align: left; color: inherit; text-decoration: none; border-radius: calc(var(--r) - 1px); }
button.row:hover, a.row:hover { background: var(--over); }
button.row:focus-visible, a.row:focus-visible { outline-offset: -2px; }
.tx { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; }
.nm { flex: 0 1 auto; min-width: 260px; max-width: 62%; font-weight: 500; display: flex; align-items: center; gap: 2px; }
.t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.d { flex: 1 1 0; min-width: 0; color: var(--muted); font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.d.warn { color: var(--warn); }
.wrap .d { white-space: normal; line-height: 1.35; overflow-wrap: anywhere; }
.c { flex: none; text-align: right; white-space: nowrap; min-width: 76px; }
.c.mut { font-size: 14px; }
.c.wide { max-width: 46%; overflow: hidden; text-overflow: ellipsis; }
.cap .spark { text-align: right; }
.chev, .nochev { flex: none; width: 16px; color: var(--muted); transition: rotate .14s; }
[aria-expanded=true] > .chev { rotate: 180deg; }
[aria-expanded=true] .nm > .t { white-space: normal; overflow-wrap: anywhere; }
button.row:hover .chev, .bh:hover .go, .tell:hover .go { color: var(--accent); }
.go { flex: none; width: 16px; color: var(--muted); }
.spark { flex: none; width: 128px; pointer-events: none; }
.spark .line { stroke-width: 1.4; }
.spark .meter { margin: 0; }
#at-plan .spark + .c { min-width: 40px; }
.none { color: var(--muted); }
p.row { margin: 0; }
p.none { font-size: 14px; }
.at { display: inline-block; min-width: 118px; color: var(--muted); font-size: 14px; font-weight: 400; flex: none; }
.logs .nm { min-width: 380px; }
.fail { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 8px 16px; color: var(--warn); font-size: 14px; overflow-wrap: anywhere; }
.fail .btn { color: var(--ink); }
.body .fail, .bb .fail { padding-inline: 8px; }
.look-up { flex-wrap: wrap; }
.look { display: flex; gap: 20px; padding-top: 10px; }
.look > div { flex: 1; min-width: 0; }
.look img { flex: none; border-radius: 8px; object-fit: cover; background: var(--sunk); }
.pager { display: flex; align-items: center; gap: 10px; margin-top: 12px; color: var(--muted); font-size: 14px; }
.pager span { margin-right: auto; }
.pager .btn { color: var(--ink); }

/* --- what a row unfolds to */
.body { padding: 2px 16px 14px; }
.body.is-new { animation: show .14s ease-out; }
@keyframes show { from { opacity: 0; } }
.facts { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 3px 14px; font-size: 14px; }
.facts dt { color: var(--muted); }
.facts dd { overflow-wrap: anywhere; }
.quote { white-space: pre-wrap; overflow-wrap: anywhere; }
.entries { list-style: none; padding: 0; max-height: 220px; overflow: auto; }
.entries time { color: var(--muted); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.acts .far { margin-left: auto; margin-right: -12px; }
.use { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0 24px; font-size: 14px; margin-bottom: 12px; }
.use p { display: flex; justify-content: space-between; gap: 8px; white-space: nowrap; }
.meter { height: 4px; border-radius: 2px; background: var(--soft); margin-top: 4px; overflow: hidden; }
.meter i { display: block; height: 100%; background: var(--mark); border-radius: 2px; }
.meter.is-near { background: var(--warn-soft); }
.meter.is-near i { background: var(--warn); }
.own { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 32px; margin: 12px 0 8px; font-size: 14px; }
.own label { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.save { position: sticky; z-index: 5; bottom: 16px; margin-top: 16px; display: flex; align-items: center; gap: 10px; background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); padding: 8px 8px 8px 16px; box-shadow: 0 6px 24px var(--shade); }
.save-t { flex: 1; min-width: 0; font-size: 14px; overflow-wrap: anywhere; }
.body .save { position: static; box-shadow: none; border: 0; padding: 0; margin-top: 10px; background: none; }
.bars-list { display: grid; grid-template-columns: minmax(90px, auto) minmax(0, 1fr) minmax(48px, auto); gap: 4px 14px; align-items: center; font-size: 14px; }
.bars-list .meter { margin: 0; }
.bars-list > :nth-child(3n) { text-align: right; white-space: nowrap; }
.bars-list > :nth-child(3n + 1) { max-width: 260px; }
.about { display: flex; align-items: baseline; gap: 4px 18px; flex-wrap: wrap; font-size: 14px; color: var(--muted); margin-bottom: 6px; }
.about > :first-child { flex: 1 1 auto; }
.read { color: var(--ink); }
.body > .seg { margin-bottom: 8px; }

/* --- the board: --row is the height of every line, so that the two columns end level */
.board { --row: 38px; display: grid; grid-template-columns: minmax(0, 1.36fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.col { display: grid; gap: 14px; min-width: 0; }
.bx { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); min-width: 0; }
.bh { position: relative; display: flex; align-items: center; gap: 14px; min-height: 42px; padding: 0 16px; border-radius: calc(var(--r) - 1px); }
.bh h2 { flex: none; font-size: 15px; line-height: 1.4; font-weight: 650; }
.bh h2 a { color: inherit; text-decoration: none; }
.bh h2 a::after { content: ''; position: absolute; inset: 0; border-radius: inherit; }
.bh:hover h2 { color: var(--accent); }
.bh h2 a:focus-visible { outline: none; }
.bh h2 a:focus-visible::after { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: calc(var(--r) - 1px); }
.sum { flex: 1; min-width: 0; color: var(--muted); font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bh .c, .tip { position: relative; top: 1px; font-size: 13px; color: var(--muted); white-space: nowrap; }
.bb { padding: 0 8px 8px; }
.bb .item { border: 0; }
.bb .row { min-height: var(--row); padding: 0 8px; border-radius: 7px; }
.bb .nm { min-width: 0; max-width: none; font-weight: 400; }
.bb .reps .nm { min-width: 236px; max-width: 62%; font-weight: 500; }
.bb .item:has(> [aria-expanded=true]) { background: var(--bg); border-radius: 7px; }
.bb .item:has(> [aria-expanded=true]) .nm { font-weight: 600; }
.bb [aria-expanded=true]:hover { background: none; }
.bb .body { padding: 2px 8px 12px; }
.bb .facts { grid-template-columns: 110px minmax(0, 1fr); }
.bb .use { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 24px; }
.bb .own { grid-template-columns: minmax(0, 1fr); }
.now { display: grid; grid-template-columns: 136px minmax(0, 1fr); gap: 14px; align-items: center; min-height: calc(var(--row) * 4); padding: 0 8px; }
.big { font-size: 42px; line-height: 1; font-weight: 600; letter-spacing: -.02em; }
.top { display: flex; align-items: flex-end; gap: 10px; margin-bottom: 8px; }
.key { display: flex; align-items: center; gap: 8px; font-size: 14px; line-height: 20px; color: var(--muted); white-space: nowrap; }
.today { display: flex; align-items: center; min-height: var(--row); padding: 0 8px; font-size: 14px; color: var(--muted); }
.off { padding: 0 8px 4px; }
.off .note { margin-top: 0; }
.flags { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: column; gap: 0 28px; }
.fl { display: flex; align-items: center; gap: 4px; height: var(--row); padding: 0 6px 0 8px; min-width: 0; }
.fl > .warn { font-size: 13px; white-space: nowrap; margin-left: 6px; }
.fl .info { margin-left: auto; }
.dot { flex: none; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--mark); margin: 0 6px; }
.warns { background: var(--warn-soft); border-radius: var(--r); margin-bottom: 14px; padding: 4px 16px; font-size: 14px; }
.warns > * { display: flex; align-items: center; gap: 10px; min-height: 30px; color: inherit; text-decoration: none; }
.warns > * > :first-child { flex: none; color: var(--warn); }
.warns .go { margin-left: auto; }
.warns a:hover .go { color: var(--ink); }
.warns.is-quiet { background: var(--sunk); color: var(--muted); }
.warns.is-quiet > * > :first-child { color: var(--muted); }
.tell { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 10px 14px; color: inherit; text-decoration: none; border-radius: calc(var(--r) - 1px); line-height: 1.4; }
.tell-h { font-size: 14px; padding: 10px 14px 0; }
.tell-h a { color: inherit; text-decoration: none; }
@media (min-width: 1041px) and (max-height: 860px) {
  .board { --row: 31px; gap: 12px; }
  .col { gap: 12px; }
  .bh { min-height: 38px; }
  .bb { padding-bottom: 6px; }
  .is-board .head { margin-bottom: 2px; }
  main { padding-top: 8px; }
  main:has(> .is-board) { padding-bottom: 12px; }
  .flags { column-gap: 16px; }
  .fl { gap: 2px; }
  .fl .dot { margin: 0 4px; }
  .big { font-size: 36px; }
  .top { margin-bottom: 6px; }
  .warns { margin-bottom: 12px; padding-block: 1px; }
}
@media (max-width: 1040px) {
  .board { grid-template-columns: minmax(0, 1fr); }
  .head { flex-wrap: wrap; }
}
.veil.is-low { z-index: 25; display: flex; align-items: flex-end; padding: 0; }
.sheet { width: 100%; background: var(--surface); border-radius: 16px 16px 0 0; padding: 8px 8px calc(8px + env(safe-area-inset-bottom)); animation: up .15s ease-out; }
.sheet > a, .sheet > button { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 50px; padding: 0 12px; border: 0; background: none; border-radius: 10px; color: inherit; text-decoration: none; text-align: left; }
.sheet > [aria-current] { background: var(--soft); font-weight: 600; }
.sheet .env { display: flex; justify-content: flex-start; gap: 10px; font-size: 14px; line-height: 1.5; padding: 12px 12px 8px; border-top: 1px solid var(--line); }

@media (max-width: 1000px) and (min-width: 700px) {
  .use { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 24px; }
  .tx { flex-direction: column; align-items: stretch; gap: 0; line-height: 1.35; }
  .nm, .logs .nm { min-width: 0; max-width: none; }
  .d { flex: none; }
  .row { min-height: 48px; }
  .bb .tx { flex-direction: row; align-items: center; gap: 14px; }
  .bb .d { flex: 1 1 0; }
  .logs .d { padding-left: 120px; }
  .facts { grid-template-columns: 150px minmax(0, 1fr); }
}
@media (max-width: 699px) {
  body { font-size: 16px; padding-bottom: calc(60px + env(safe-area-inset-bottom)); }
  .rail, .desk { display: none !important; }
  .phone { display: inline; }
  main, main:has(> .is-board) { padding: 14px 12px 20px; margin: 0; }
  .in:not(.is-board) { padding-right: 0; }
  .head { gap: 8px 12px; padding: 0 4px; }
  .has-sub { padding: 0; gap: 8px 4px; }
  .has-sub h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .seg.sub { display: flex; flex: 1; min-width: 0; }
  .seg > * { flex: 1; min-width: 0; min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 5px; padding: 0 6px; font-size: 15px; }
  .again { min-height: 44px; min-width: 44px; justify-content: center; font-size: 14px; }
  .has-sub .again { flex-direction: column; gap: 0; font-size: 12px; line-height: 14px; padding: 0 4px; }
  .tools { flex: 1 0 100%; flex-wrap: wrap; gap: 8px; }
  .tools .seg { width: 100%; }
  .tools .search { flex: 1 0 100%; }
  .order { width: 100%; }
  .order .pick, .tools > .pick { flex: 1; }
  .btn, .field, .search, .lim, .pick { min-height: 44px; font-size: 16px; }
  .lim { width: 108px; }
  .turn { min-width: 48px; }
  .lead { padding: 0 4px; margin-top: 8px; }
  .list { margin-top: 16px; }
  .cap { padding: 0 15px 5px 4px; }
  .cap h2 { font-size: 15px; }
  .row { min-height: 54px; padding: 5px 14px; gap: 12px; }
  .tx { flex-direction: column; align-items: stretch; gap: 0; line-height: 1.35; }
  .nm, .bb .reps .nm, .logs .nm { min-width: 0; max-width: none; }
  .nm > .t, .d { overflow-wrap: anywhere; }
  .d { flex: none; }
  .t { white-space: normal; }
  .c { min-width: 0; }
  .spark { width: 64px; }
  .spark .chart { width: 100%; height: auto; }
  .feat .d { white-space: normal; }
  .feat .nm { min-height: 24px; }
  .look-up .search { flex: 1 1 100%; }
  .look { flex-direction: column; gap: 12px; }
  .body { padding: 0 14px 14px; }
  .facts { grid-template-columns: 104px minmax(0, 1fr); gap: 4px 12px; font-size: 15px; }
  /* A touch target of 44 px without moving the lines of text. */
  .facts a, .linkish, .bars-list a, .lead a, .note a { padding: 12px 4px; margin: -12px -4px; }
  .acts .btn { flex: 1 1 40%; }
  .acts .far { flex: 1 1 100%; margin: 6px 0 0; }
  .use { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 20px; }
  .use p { display: block; }
  .use p span { display: block; overflow: hidden; text-overflow: ellipsis; }
  .own { grid-template-columns: minmax(0, 1fr); font-size: 15px; }
  .bars-list { font-size: 15px; gap: 8px 12px; }
  .bars-list > :nth-child(3n + 1) { max-width: 40vw; }
  .about > :first-child { flex: 1 1 100%; }
  .about .read { flex: 1; }
  .info { width: 44px; height: 44px; margin: -10px -8px; }
  .switch { width: 48px; height: 44px; }
  .switch::before { left: 4px; right: 2px; }
  .switch i { left: 9px; }
  .save { bottom: calc(70px + env(safe-area-inset-bottom)); }
  .board, .col { gap: 10px; }
  .bh { min-height: 48px; padding: 0 14px; }
  .bh h2 { font-size: 16px; }
  .bb { padding: 0 6px 6px; }
  .bb .row { min-height: 54px; padding: 5px 8px; }
  .bb .facts { grid-template-columns: 104px minmax(0, 1fr); }
  .tell:focus-visible { outline-offset: -2px; }
  .tell > :first-child { flex: 1; min-width: 0; }
  .tell h2 { font-size: 14px; font-weight: 550; color: var(--muted); }
  .tell p { overflow-wrap: anywhere; }
  .tell p + p { font-size: 14px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tell .spark { width: 88px; }
  .warns { padding: 8px 14px; margin-bottom: 10px; line-height: 1.4; }
  .warns a { min-height: 44px; }
  .bar { position: fixed; z-index: 20; bottom: 0; left: 0; right: 0; display: flex; background: var(--surface); border-top: 1px solid var(--line); padding-bottom: env(safe-area-inset-bottom); }
  .bar > * { flex: 1 1 0; min-width: 0; height: 59px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; position: relative; border: 0; background: none; padding: 0; color: var(--muted); font-size: 12px; text-decoration: none; }
  .bar > [aria-current] { color: var(--accent); font-weight: 600; }
  .bar > :focus-visible { outline-offset: -3px; }
  .bar .badge { position: absolute; top: 4px; left: calc(50% + 6px); }
  /* Over the bar, not over the choice of places, which is what one presses next. */
  .toast { bottom: calc(72px + env(safe-area-inset-bottom)); }
  .pop.is-sheet { inset: 0; width: auto; display: flex; align-items: flex-end; }
  .scrim { position: absolute; inset: 0; background: var(--veil); }
  .is-sheet .pop-in { width: 100%; border-radius: 16px 16px 0 0; border-width: 1px 0 0; padding: 18px 18px calc(16px + env(safe-area-inset-bottom)); font-size: 15px; max-height: 82vh; animation: up .15s ease-out; }
  .is-sheet .pop-x { width: 100%; margin-top: 14px; }
  .veil { place-items: end center; padding: 0; }
  .ask { border-radius: 16px 16px 0 0; max-width: none; padding-bottom: calc(20px + env(safe-area-inset-bottom)); }
  .ask-btns > .btn { flex: 1; min-height: 44px; }
}
@keyframes up { from { translate: 0 20px; opacity: 0; } }
@media (prefers-reduced-motion: reduce) { *, *::before { animation: none !important; transition: none !important; } }
`;
