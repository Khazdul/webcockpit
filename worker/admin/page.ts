// The admin page (spec §7.9, ADR 0148 "The admin page", ADR 0157, ADR 0209):
// its own small page, served by the Worker only after the Access check
// (access.ts). A tool, not part of the TUI: nothing from the app, no library,
// no external scripts. Three files, so the CSP can be `'self'` without inline
// code: /admin (this HTML), /admin/admin.css, /admin/admin.js. They are
// strings because the router also runs under Node (the static server),
// where a text import of an .html file does not exist.
//
// The script is string modules joined here into one IIFE: the shell
// (helpers, reads, the parts of a page), the widgets and the graphs, the
// places in the menu's order, and the frame with the start last. Every text
// from the API goes in by textContent; nothing is ever parsed as HTML.

import { ACCOUNTS_JS } from './accounts.ts';
import { CHARTS_JS } from './charts.ts';
import { FEATURES_JS } from './features.ts';
import { FRAME_JS } from './frame.ts';
import { IMAGES_JS } from './images.ts';
import { LIMITS_JS } from './limits.ts';
import { LOG_JS } from './log.ts';
import { ADMIN_LOOK } from './look.ts';
import { NUMBERS_JS } from './numbers.ts';
import { OVERVIEW_JS } from './overview.ts';
import { REPORTS_JS } from './reports.ts';
import { SHELL_JS } from './shell.ts';
import { WIDGETS_JS } from './widgets.ts';

export const ADMIN_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export const ADMIN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>WebCockpit admin</title>
<link rel="stylesheet" href="/admin/admin.css">
<script src="/admin/admin.js" defer></script>
</head>
<body>
<div id="app"></div>
<p id="said" role="status"></p>
</body>
</html>
`;

export const ADMIN_CSS = ADMIN_LOOK;

/** The script's modules in their order inside the one IIFE (the sink checks walk them all). */
export const ADMIN_JS_MODULES = {
  shell: SHELL_JS, widgets: WIDGETS_JS, charts: CHARTS_JS, overview: OVERVIEW_JS, reports: REPORTS_JS, images: IMAGES_JS,
  accounts: ACCOUNTS_JS, numbers: NUMBERS_JS, features: FEATURES_JS, limits: LIMITS_JS, log: LOG_JS, frame: FRAME_JS,
};

export const ADMIN_JS = `'use strict';
(function () {
${Object.values(ADMIN_JS_MODULES).join('')}
})();
`;
