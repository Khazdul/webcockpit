// The admin page's Log (stage 66, ADR 0157 "The audit log cannot be changed
// afterwards"; stage 105, ADR 0209): every action as a sentence (A26),
// newest first, 100 a page and older ones on asking, a filter by kind and a
// search by name or id, and whether an entry has been altered. A row
// unfolds to its note, what it was done to, and who did it.

export const LOG_JS = String.raw`
  // --- Log ---
  var LOG = { kind: '', typed: '', q: '', more: [] };
  var LOG_KINDS = [['', 'All'], ['moderation', 'Moderation'], ['accounts', 'Accounts'], ['limits', 'Limits'], ['flags', 'Features']];
  var ITEM_DONE = { hide: 'Hid', restore: 'Showed again', dismiss: 'Dismissed the reports on', delete: 'Deleted' };
  var ACCOUNT_DONE = { suspend: 'Suspended ', restore: 'Restored ', delete: 'Deleted the account ', limits: 'Changed the limits of ', 'end-sessions': 'Logged out everywhere: ' };

  function actionOf(e) { var a = String(e.action), i = a.indexOf('.'); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)]; }
  /** An entry as a sentence; one this page does not know, as it is written. */
  function logWords(e) {
    var a = actionOf(e), p = a[0], w = a[1], t = String(e.target);
    if (p === 'flag') return w === 'on' || w === 'off' ? 'Turned ' + w + ' ' + flagName(t) : w === 'default' ? flagName(t) + ' follows the default again' : e.action + ' ' + t;
    if ((p === 'pub' || p === 'comment' || p === 'note') && has(ITEM_DONE, w)) return ITEM_DONE[w] + ' the ' + (p === 'pub' ? 'log' : p) + ' ' + t;
    if (p === 'account' && has(ACCOUNT_DONE, w)) return ACCOUNT_DONE[w] + t;
    if (p === 'limits') return 'Changed the default limits';
    if (p === 'look') {
      var n = capital(t), m = /^(un)?block-(image|owner)$/.exec(w);
      if (w === 'remove') return 'Removed ' + n + ' from the directory';
      if (m) return (m[1] ? 'Unblocked ' : 'Blocked ') + (m[2] === 'image' ? 'the picture of ' : 'every picture of the player behind ') + n;
    }
    return e.action + ' ' + t;
  }
  /** The note; a change of limits with the limits' names instead of their keys. */
  function noteWords(e) {
    var t = String(e.note || '');
    if (e.action !== 'account.limits' && e.action !== 'limits.default') return t;
    var cut = t.indexOf(' — '), changes = cut < 0 ? t : t.slice(0, cut);
    LIMITS.forEach(function (l) { changes = changes.replace(new RegExp('(^|, )' + l.key + ' ', 'g'), function (all, before) { return before + l.name + ' '; }); });
    return changes + (cut < 0 ? '' : t.slice(cut));
  }
  function logKind(e) {
    var p = actionOf(e)[0];
    return e.action === 'account.limits' || p === 'limits' ? 'Limits' : p === 'account' ? 'Accounts' : p === 'flag' ? 'Features' : p === 'pub' || p === 'comment' || p === 'note' || p === 'look' ? 'Moderation' : '';
  }

  function logPath(before) {
    var q = [];
    if (before) q.push('before=' + encodeURIComponent(before));
    if (LOG.kind) q.push('kind=' + encodeURIComponent(LOG.kind));
    if (LOG.q) q.push('q=' + encodeURIComponent(LOG.q));
    return '/api/admin/log' + (q.length ? '?' + q.join('&') : '');
  }

  function logRow(e) {
    var note = noteWords(e);
    return fold(String(e.id), [el('span', { class: 'desk at' }, when(e.ts, 'full')), el('span', { class: 't' }, logWords(e))],
      detail('', el('span', { class: 'phone' }, when(e.ts, 'full'), note ? '. ' : ''), note && 'Note: ' + note),
      cell(logKind(e), 'mut desk'), function () {
        var a = actionOf(e);
        return facts([
          note && ['Note', note],
          ['Done to', a[0] === 'account' && a[1] !== 'delete' ? accountLink(e.target) : a[0] === 'pub' && a[1] !== 'delete' ? watchLink(e.target, 'log ' + e.target) : e.target],
          ['When', utcText(e.ts)],
          ['In the log', e.action + ', entry ' + e.id + (e.by ? ', by ' + e.by : '')],
          e.sealed === false && ['Seal', 'None: the entry is older than the seal (November 2026).'],
        ]);
      });
  }

  /** Whether the log is whole (A18, A23): a mark when none is altered, else a note that cannot be missed. */
  function sealWords(c) {
    if (!c) return null;
    if (c.state === 'intact') return el('span', { class: 'ok' }, icon('check', 16), 'None altered');
    return el('span', { class: 'warn' }, c.state === 'unkeyed' ? 'Not checked' : 'Altered');
  }
  function sealNote(c) {
    if (!c || c.state === 'intact') return null;
    if (c.state === 'unkeyed') return el('p', { class: 'note is-bad', role: 'alert' }, 'The log cannot be checked: a server secret is missing (AUTH_PEPPER).');
    var ids = Array.isArray(c.broken) && c.broken.length ? c.broken : c.brokenAt ? [c.brokenAt] : [], n = typeof c.brokenCount === 'number' ? c.brokenCount : ids.length;
    return el('p', { class: 'note is-bad', role: 'alert' }, plural(n, 'entry has', 'entries have') + ' been altered or removed outside this page' + (ids.length ? ': ' + ids.map(function (i) { return 'entry ' + i; }).join(', ') + (n > ids.length ? ' and more' : '') : '') + '.');
  }
  function sealInfo() {
    return info('seal', 'How the log is checked', function () {
      var e = entry(logPath()), c = e.v && e.v.chain;
      function row(k, v) { return el('div', { class: 'fi-row' }, el('dt', null, k), el('dd', null, v)); }
      return el('div', { class: 'fi' }, el('h3', null, 'How the log is checked'), el('dl', null,
        row('Seal', 'Each entry carries a seal made from itself and the entry before it. An entry altered or taken out of the middle shows. One taken off the end does not.'),
        row('Not listed', 'What is changed straight in the database, past this page.'),
        c && row('Sealed', plural(c.sealed, 'entry', 'entries')),
        c && c.unsealed > 0 && row('Not sealed', fmt(c.unsealed) + ', older than the seal (November 2026)'),
        c && c.head && row('Newest seal', c.head)));
    });
  }

  function logView(main) {
    var timer = 0;
    LOG.more = [];
    var search = el('input', { type: 'search', name: 'q', class: 'search', maxlength: 64, placeholder: 'Name or id', 'aria-label': 'Find by name or id', autocomplete: 'off', spellcheck: 'false', 'data-k': 'find', oninput: function () {
      LOG.typed = search.value;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var q = LOG.typed.trim();
        if (q === LOG.q) return;
        LOG.q = q;
        again();
      }, 300);
    } });
    search.value = LOG.typed;
    var kind = el('select', { name: 'kind', class: 'pick', 'aria-label': 'Which entries', 'data-k': 'kind', onchange: function () { LOG.kind = kind.value; again(); } }, LOG_KINDS.map(function (k) { return el('option', { value: k[0] }, k[1]); }));
    kind.value = LOG.kind;
    function again() {
      LOG.more = [];
      setOpened('');
      redrawPart(body);
    }
    var body = part(function () { return [logPath()].concat(LOG.more); }, function () {
      var pages = Array.prototype.slice.call(arguments), first = pages[0], end = pages[pages.length - 1], seen = Object.create(null), all = [];
      // A new entry moves the pages: none is shown twice.
      pages.forEach(function (p) { p.entries.forEach(function (e) { if (!seen[e.id]) { seen[e.id] = true; all.push(e); } }); });
      return [
        sealNote(first.chain),
        opened && !seen[opened] && el('p', { class: 'note', role: 'status' }, 'Entry ' + opened + ' is not among the entries listed here.' + (end.next ? ' It may be older: press Show older below.' : '')),
        list('', null, all.length ? all.map(logRow) : none(LOG.kind || LOG.q ? 'No entry matches.' : 'Nothing in the log yet.'), 'logs'),
        all.length > 0 && el('div', { class: 'pager' }, el('span', null, '1–' + fmt(all.length) + ' of ' + fmt(first.total)),
          end.next ? button('Show older', function () { LOG.more.push(logPath(end.next)); redrawPart(body); }, '', 'older') : null),
      ];
    }, { frame: function (x) { return list('', null, x); } });
    add(main, [
      head('Log', { tools: [search, kind] }),
      el('p', { class: 'lead' }, 'Everything done on this page is listed here. Entries cannot be edited; the check mark means none has been altered. ',
        part(function () { return [logPath()]; }, function (e) { return e.v ? sealWords(e.v.chain) : null; }, { soft: true }), sealInfo()),
      body,
    ]);
  }
  registerView('log', { title: 'Log', render: logView });
`;
