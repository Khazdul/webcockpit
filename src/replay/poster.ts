// The shared run's poster (stage 73 point 11, ADR 0162 and its round 1
// addendum): a presentation layer over the replay while it waits paused at
// its start. A pane of frosted glass edge to edge over the player's whole
// area (no rim, no inset: it melts into the player; CSS only,
// src/replay/poster.css), in white: the publication's title in the pane
// title's face (Cinzel Bold, in the frame and in the exported file
// already), large and widely spaced at the top, its description under it
// (a centred block of left-aligned lines), a large play key in the middle,
// and at the foot a small line with the character, the date and the played
// length beside the MUME Cockpit wordmark. While it is up the player's
// control box is hidden (`data-poster-up` on `<html>`); it comes back when
// the run starts.
//
// A click or tap anywhere on it, or Enter or Space, takes it away and
// starts the run (`onStart`). While it is up no other key reaches the
// player: a capture listener on the window, registered before the
// player's own (src/player/view.ts), swallows them (Tab moves the focus).
// Pointer and wheel events stop at the layer, so the player's stage under
// it never sees them.
//
// Everything is built with DOM calls and SVG presentation attributes, no
// markup strings and no `style` attributes: the watch page's frame
// (ADR 0154) has a hash in `style-src`, which voids `'unsafe-inline'` for
// style attributes; CSSOM is not covered by CSP. The wordmark is the
// start page's glyph outlines (src/start/wordmark-glyphs.ts) drawn as a
// flat version of ADR 0126's mark: no fetch, no image file.

import { COCKPIT, MUME } from "../start/wordmark-glyphs";
import { INLAY_TOKENS } from "../start/wordmark-svg";
import { type StepPick, startQuietPage } from "../core/quiet-page";
import { fmtDate } from "./title";

const SVG_NS = "http://www.w3.org/2000/svg";

/** What the poster shows. */
export interface PosterInfo {
  /** The run's title ('' when it has none: the character takes its place). */
  title: string;
  character: string;
  /** The first run's start, µs. */
  startUs: number;
  /** The played length, ms (0: unknown, not shown). */
  durationMs: number;
  /** The publication's description (the watch page's meta; '' or none: not shown). */
  description?: string;
}

/** "1 h 15 min", "42 min", "50 s". */
export function posterLength(ms: number): string {
  const t = Math.max(0, Math.round(Number.isFinite(ms) ? ms / 1000 : 0));
  if (t < 60) return `${t} s`;
  const min = Math.round(t / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * The poster's words: the title (the publication's, else the run's, else
 * the character), the description, and the small line at the foot: the
 * character, the date and the played length (each its own item).
 */
export function posterText(i: PosterInfo): {
  title: string;
  description: string;
  meta: string[];
} {
  const who = i.character.trim();
  const title = i.title.trim() || who || "MUME";
  const meta: string[] = [];
  if (who) meta.push(who);
  if (Number.isFinite(i.startUs) && i.startUs > 0) meta.push(fmtDate(i.startUs));
  if (i.durationMs > 0) meta.push(posterLength(i.durationMs));
  return { title, description: (i.description ?? "").trim(), meta };
}

/** Long titles get a smaller face (`data-len`). */
export function titleSize(title: string): "short" | "mid" | "long" {
  const n = [...title].length;
  return n <= 28 ? "short" : n <= 56 ? "mid" : "long";
}

function svg(
  doc: Document,
  tag: string,
  attrs: Record<string, string | number>,
): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

let seq = 0;

/** The MUME Cockpit wordmark: iron MUME with a mithril inlay, COCKPIT under it. */
export function posterLogo(doc: Document): SVGElement {
  const id = `wcpl${++seq}`;
  const pad = 60;
  const w = MUME.x1 - MUME.x0 + 2 * pad;
  // COCKPIT is scaled to MUME's width less the rules' room, under it.
  const cw = COCKPIT.x1 - COCKPIT.x0;
  const cs = (w * 0.62) / cw;
  const cTop = MUME.bottom + 150;
  const cH = (COCKPIT.bottom - COCKPIT.top) * cs;
  const h = cTop + cH + pad - (MUME.top - pad);
  const root = svg(doc, "svg", {
    viewBox: `${MUME.x0 - pad} ${MUME.top - pad} ${w} ${h}`,
    class: "wc-poster-logo",
    role: "img",
    "aria-label": "MUME Cockpit",
  });
  const defs = svg(doc, "defs", {});
  defs.appendChild(svg(doc, "path", { id: `${id}-m`, d: MUME.d }));
  const face = svg(doc, "linearGradient", {
    id: `${id}-f`,
    gradientUnits: "userSpaceOnUse",
    x1: 0,
    y1: -720,
    x2: 0,
    y2: 0,
  });
  for (const [o, c] of [
    [0, "#7a6a5a"],
    [0.2, "#463b31"],
    [0.65, "#2a221c"],
    [1, "#16110e"],
  ] as const) {
    face.appendChild(svg(doc, "stop", { offset: o, "stop-color": c }));
  }
  const inlay = svg(doc, "linearGradient", {
    id: `${id}-i`,
    gradientUnits: "userSpaceOnUse",
    x1: 0,
    y1: -720,
    x2: 0,
    y2: 0,
  });
  for (const [o, c] of INLAY_TOKENS.day)
    inlay.appendChild(svg(doc, "stop", { offset: o, "stop-color": c }));
  const area = {
    x: MUME.x0 - pad,
    y: MUME.top - pad,
    width: w,
    height: MUME.bottom - MUME.top + 2 * pad,
  };
  const mask = svg(doc, "mask", {
    id: `${id}-c`,
    maskUnits: "userSpaceOnUse",
    ...area,
  });
  mask.appendChild(
    svg(doc, "use", {
      href: `#${id}-m`,
      fill: "#fff",
      stroke: "#000",
      "stroke-width": 98,
      "stroke-linejoin": "round",
    }),
  );
  defs.append(face, inlay, mask);
  root.appendChild(defs);
  root.appendChild(
    svg(doc, "use", { href: `#${id}-m`, y: 28, fill: "#000", opacity: 0.7 }),
  );
  root.appendChild(
    svg(doc, "use", {
      href: `#${id}-m`,
      fill: "none",
      stroke: "#0b0807",
      "stroke-width": 26,
      "stroke-linejoin": "round",
    }),
  );
  root.appendChild(
    svg(doc, "use", { href: `#${id}-m`, fill: `url(#${id}-f)` }),
  );
  root.appendChild(
    svg(doc, "rect", { mask: `url(#${id}-c)`, ...area, fill: `url(#${id}-i)` }),
  );
  // COCKPIT between two thin rules.
  const cx = MUME.x0 - pad + (w - cw * cs) / 2;
  const ruleY = cTop + cH / 2;
  const ruleW = (w - cw * cs) / 2 - 110;
  root.appendChild(
    svg(doc, "rect", {
      x: MUME.x0,
      y: ruleY - 9,
      width: ruleW,
      height: 18,
      rx: 9,
      fill: "#6b5d50",
    }),
  );
  root.appendChild(
    svg(doc, "rect", {
      x: MUME.x1 - ruleW,
      y: ruleY - 9,
      width: ruleW,
      height: 18,
      rx: 9,
      fill: "#6b5d50",
    }),
  );
  root.appendChild(
    svg(doc, "path", {
      d: COCKPIT.d,
      fill: INLAY_TOKENS.ink,
      transform: `translate(${cx - COCKPIT.x0 * cs} ${cTop - COCKPIT.top * cs}) scale(${cs})`,
    }),
  );
  return root;
}

/** The play key's glyph: a ring and a triangle. */
function playGlyph(doc: Document): SVGElement {
  const g = svg(doc, "svg", {
    viewBox: "0 0 100 100",
    class: "wc-poster-glyph",
    "aria-hidden": "true",
  });
  g.appendChild(
    svg(doc, "circle", { cx: 50, cy: 50, r: 46, class: "wc-poster-ring" }),
  );
  g.appendChild(
    svg(doc, "path", { d: "M40 31 L71 50 L40 69 Z", class: "wc-poster-tri" }),
  );
  return g;
}

export interface Poster {
  readonly el: HTMLElement;
  /** Whether the poster is still up. */
  readonly up: boolean;
  /** Takes the poster away and calls `onStart` (once). */
  start(): void;
  /** Takes it away without starting (the page goes). */
  dispose(): void;
  /** Sets the played length (ms) once the player knows it. */
  setLength(ms: number): void;
}

/** The attribute on `<html>` while the poster is up (it hides the player's control box). */
export const POSTER_UP = "data-poster-up";

/**
 * The poster's own quiet page steps its ring's glow (poster.css
 * `wc-poster-breathe`, a CSS animation of the circle's `fill`) at 20 Hz
 * while it is up (ADR 0203, stage 101): the HTML replay and the watch
 * frame start no page-wide quiet page, so the poster starts one of its own
 * (`global: false`) that picks the ring alone, and stops it when the
 * poster goes. Under reduced motion the ring does not animate and nothing
 * is taken.
 */
export const POSTER_PICK: StepPick = (_t, kind, name) =>
  kind === "animation" && name === "wc-poster-breathe";

/** Ms of the fade when the poster goes (none with reduced motion). */
export const POSTER_FADE_MS = 260;

/**
 * Shows the poster over the page: a fixed layer as the last child of
 * `doc.body`. Call it before the player is made, so its key listener runs
 * first.
 */
export function mountPoster(
  doc: Document,
  info: PosterInfo,
  onStart: () => void,
): Poster {
  const win = doc.defaultView;
  const text = posterText(info);
  const el = doc.createElement("div");
  el.className = "wc-poster";
  el.setAttribute("data-poster", "");

  const screen = doc.createElement("div");
  screen.className = "wc-poster-screen";
  const top = doc.createElement("header");
  top.className = "wc-poster-top";
  const h = doc.createElement("h1");
  h.className = "wc-poster-title";
  h.setAttribute("data-len", titleSize(text.title));
  h.textContent = text.title;
  top.appendChild(h);
  const sub = doc.createElement("p");
  sub.className = "wc-poster-sub";
  const fillSub = (parts: readonly string[]): void => {
    sub.textContent = "";
    for (const s of parts) {
      const span = doc.createElement("span");
      span.textContent = s;
      sub.appendChild(span);
    }
    sub.hidden = parts.length === 0;
  };
  fillSub(text.meta);
  // The description under the title: a centred block, its lines left-aligned.
  if (text.description) {
    const d = doc.createElement("p");
    d.className = "wc-poster-desc";
    d.textContent = text.description;
    top.appendChild(d);
  }

  const play = doc.createElement("button");
  play.type = "button";
  play.className = "wc-poster-play";
  play.setAttribute("aria-label", `Play ${text.title}`);
  play.appendChild(playGlyph(doc));
  const hint = doc.createElement("span");
  hint.className = "wc-poster-hint";
  hint.textContent = "Play";
  play.appendChild(hint);

  const logo = doc.createElement("div");
  logo.className = "wc-poster-mark";
  logo.appendChild(posterLogo(doc));

  const glass = doc.createElement("div");
  glass.className = "wc-poster-glass";
  glass.setAttribute("aria-hidden", "true");

  // The small line at the foot, beside the wordmark.
  const foot = doc.createElement("footer");
  foot.className = "wc-poster-foot";
  foot.append(sub, logo);
  screen.append(top, play, foot, glass);
  el.appendChild(screen);

  let up = true;
  const stop = (e: Event): void => e.stopPropagation();
  const STOPPED = [
    "pointerdown",
    "pointerup",
    "pointermove",
    "mousedown",
    "touchstart",
    "touchmove",
    "dblclick",
    "contextmenu",
  ];
  for (const t of STOPPED) el.addEventListener(t, stop);
  el.addEventListener(
    "wheel",
    (e) => {
      e.stopPropagation();
      e.preventDefault();
    },
    { passive: false },
  );
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();
    start();
  });
  // The key that started the run, while it is still held (stage 73 review
  // fix): its auto-repeats are swallowed until its keyup, so a held Space
  // or Enter does not reach the player and pause the run it just started.
  // The same capture listener as the poster's keys (it was added before the
  // player's, so it comes first), kept until then.
  let held: string | null = null;
  const keyOf = (k: string): string => (k === "Spacebar" ? " " : k);
  const onKey = (e: KeyboardEvent): void => {
    if (!up) {
      if (held === null || keyOf(e.key) !== held) return;
      if (!e.repeat) {
        unhold();
        return;
      }
      e.stopImmediatePropagation();
      e.preventDefault();
      return;
    }
    if (e.key === "Tab") return;
    e.stopImmediatePropagation();
    const go =
      (e.key === "Enter" || e.key === " " || e.key === "Spacebar") &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey;
    if (go) {
      e.preventDefault();
      if (!e.repeat) {
        held = keyOf(e.key);
        start();
      }
    }
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (held !== null && keyOf(e.key) === held) unhold();
  };
  win?.addEventListener("keydown", onKey, true);
  win?.addEventListener("keyup", onKeyUp, true);
  function unhold(): void {
    held = null;
    if (up) return;
    win?.removeEventListener("keydown", onKey, true);
    win?.removeEventListener("keyup", onKeyUp, true);
  }

  // The player's control box is hidden while the poster is up (poster.css).
  const html = doc.documentElement;
  html.setAttribute(POSTER_UP, "");
  const remove = (fade: boolean): void => {
    html.removeAttribute(POSTER_UP);
    if (held === null) unhold();
    const reduced =
      win?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
    if (!fade || reduced) {
      el.remove();
      steps?.destroy();
      return;
    }
    el.setAttribute("data-going", "");
    win!.setTimeout(() => {
      el.remove();
      steps?.destroy();
    }, POSTER_FADE_MS);
  };
  function start(): void {
    if (!up) return;
    up = false;
    remove(true);
    onStart();
  }

  // Before the layer goes in, so the ring's `animationstart` is seen.
  const steps = win
    ? startQuietPage(win, { pick: POSTER_PICK, global: false })
    : null;
  doc.body.appendChild(el);
  try {
    play.focus({ preventScroll: true });
  } catch {
    /* no focus here (a frame the page has not focused): the keys still work once it is */
  }
  return {
    el,
    get up() {
      return up;
    },
    start,
    dispose: () => {
      unhold();
      if (!up) return;
      up = false;
      remove(false);
    },
    setLength: (ms) => fillSub(posterText({ ...info, durationMs: ms }).meta),
  };
}
