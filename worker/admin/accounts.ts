// The admin page's Accounts (stage 66, ADR 0157; a page of rows since stage
// 105, ADR 0209): every account with a search, a state, an order and pages
// of 50; a row unfolds to the account: what it uses of its limits, its place
// in the community, its own limits, its log, and Suspend, Log out everywhere
// and Delete, each asked first. #accounts/<name> opens it, on any page.

export const ACCOUNTS_JS = String.raw`
  // --- Accounts ---
  var ACC = { typed: '', q: '', state: 'all', client: 'all', sort: 'seen', dir: 'desc', page: 1 };
  /** key → [name, first direction, what a row says of it when no column shows it] */
  var SORTS = {
    seen: ['Last seen', 'desc'],
    name: ['Name', 'asc'],
    bytes: ['Storage', 'desc'],
    pubs: ['Published logs', 'desc'],
    runs: ['Saved logs', 'desc', function (a) { return plural(a.runs, 'saved log'); }],
    items: ['Synced items', 'desc', function (a) { return plural(a.items, 'synced item'); }],
    created: ['Created', 'desc', function (a) { return ['created ', when(a.created, 'day')]; }],
    state: ['State', 'asc'],
  };
  var CLIENTS = [['all', 'Browser or app'], ['app', 'Logged in in the app'], ['web', 'Only in a browser']];
  function accountPath(name) { return '/api/admin/account/' + encodeURIComponent(name); }
  function accountsPath() {
    return '/api/admin/accounts?' + (ACC.q ? 'q=' + encodeURIComponent(ACC.q) + '&' : '') + 'state=' + ACC.state + (ACC.client === 'all' ? '' : '&client=' + ACC.client) + '&sort=' + ACC.sort + '&dir=' + ACC.dir + '&page=' + ACC.page;
  }

  function accountsView(main) {
    var timer = 0;
    var search = el('input', { type: 'search', name: 'q', class: 'search', maxlength: 20, placeholder: 'Find a name', 'aria-label': 'Find a name', autocomplete: 'off', spellcheck: 'false', 'data-k': 'find', oninput: function () {
      ACC.typed = search.value;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var q = ACC.typed.trim();
        if (q === ACC.q) return;
        ACC.q = q;
        again();
      }, 300);
    } });
    search.value = ACC.typed;
    var order = el('select', { name: 'sort', class: 'pick', 'aria-label': 'Order by', 'data-k': 'sort', onchange: function () { sortBy(order.value, SORTS[order.value][1]); } }, Object.keys(SORTS).map(function (k) { return el('option', { value: k }, SORTS[k][0]); }));
    var client = el('select', { name: 'client', class: 'pick', 'aria-label': 'Where they are logged in', 'data-k': 'client', onchange: function () { ACC.client = client.value; again(); } }, CLIENTS.map(function (c) { return el('option', { value: c[0] }, c[1]); }));
    client.value = ACC.client;
    var turn = el('button', { type: 'button', class: 'btn turn', 'data-k': 'turn', onclick: function () { sortBy(ACC.sort, ACC.dir === 'asc' ? 'desc' : 'asc'); } });
    function tellOrder() {
      order.value = ACC.sort;
      turn.replaceChildren(icon(ACC.dir === 'asc' ? 'up' : 'sink', 16));
      turn.title = ACC.dir === 'asc' ? 'Lowest first' : 'Highest first';
      turn.setAttribute('aria-label', turn.title + '. Turn the order');
    }
    function sortBy(k, dir) {
      ACC.sort = k;
      ACC.dir = dir;
      tellOrder();
      again();
    }
    function again() {
      ACC.page = 1;
      setOpened('');
      redrawPart(body);
    }
    tellOrder();
    var body = part(function () { return [accountsPath()]; }, function (d) {
      var rows = d.accounts, at = rows.some(function (a) { return a.name.toLowerCase() === opened.toLowerCase(); });
      // The address names an account that is not on this page of the list: it stands over it.
      if (at) opened = rows.filter(function (a) { return a.name.toLowerCase() === opened.toLowerCase(); })[0].name;
      var all = !ACC.q && ACC.state === 'all' && ACC.client === 'all', pages = Math.max(1, Math.ceil(d.total / d.pageSize)), from = (d.page - 1) * d.pageSize;
      function turnTo(n) { return function () { ACC.page = n; setOpened(''); redrawPart(body); }; }
      return [
        opened && !at && el('section', { class: 'list' }, el('div', { class: 'panel' }, theOne(opened))),
        list(all ? plural(d.totals.accounts, 'account') + ', ' + size(d.totals.bytes) + ' in all' : fmt(d.total) + ' of ' + plural(d.totals.accounts, 'account'),
          [cell('Last seen', 'desk'), cell('Published', 'desk'), cell('Storage'), el('span', { class: 'nochev' })],
          rows.length ? rows.map(accountRow) : none(all ? 'No accounts yet.' : 'No account matches.')),
        d.total > d.pageSize && el('div', { class: 'pager' },
          el('span', null, (rows.length ? fmt(from + 1) + '–' + fmt(from + rows.length) : '0') + ' of ' + fmt(d.total)),
          el('button', { type: 'button', class: 'btn', 'data-k': 'prev', disabled: d.page <= 1, onclick: turnTo(d.page - 1) }, 'Previous'),
          el('button', { type: 'button', class: 'btn', 'data-k': 'next', disabled: d.page >= pages, onclick: turnTo(d.page + 1) }, 'Next')),
      ];
    }, { frame: function (x) { return list('', null, x); } });
    add(main, [head('Accounts', { tools: [search, segment('Which accounts', [['all', 'All'], ['active', 'Active'], ['suspended', 'Suspended']], ACC.state, function (s) { ACC.state = s; again(); }, 'state'), client, el('span', { class: 'order' }, order, turn)] }), body]);
  }

  function accountRow(a) {
    var sus = a.state === 'suspended', more = SORTS[ACC.sort][2];
    var said = [sus && el('span', { class: 'warn' }, 'Suspended'), a.appSessions > 0 && 'desktop app', a.ownLimits && 'own limits', more && more(a)].filter(Boolean), out = [];
    said.forEach(function (x, i) {
      if (i) out.push(', ');
      out.push(i || typeof x !== 'string' ? x : capital(x));
    });
    return fold(a.name, a.name, detail('', out, el('span', { class: 'phone' }, said.length ? ', seen ' : 'Seen ', when(a.lastSeen, 'seen'))),
      [cell(when(a.lastSeen, 'seen'), 'mut desk'), cell(fmt(a.pubs), 'desk'), cell(size(a.bytes))], function () { return accountBody(a.name); });
  }
  /** One account outside the list's page, or the word that there is none. */
  function theOne(name) {
    return part([accountPath(name)], function (e) {
      if (e.err && e.err.status === 404) return el('p', { class: 'row none', role: 'status' }, 'No account is named ' + quoted(name) + '.');
      if (e.v) { opened = e.v.account.name; return accountRow(e.v.account); }
      return e.err ? failRow('Could not read the account: ' + e.err.message + '.', [accountPath(name)]) : el('p', { class: 'row none' }, 'Loading…');
    }, { soft: true });
  }

  /** Where the logins are: ' (1 in a browser, 2 in the desktop app)'. */
  function loginWords(n, app) {
    return !n ? '' : ' (' + (!app ? 'in a browser' : app >= n ? 'in the desktop app' : fmt(n - app) + ' in a browser, ' + fmt(app) + ' in the desktop app') + ')';
  }

  /** What has an editor or a list shown under an open account. */
  var ACC_MORE = { limits: '', log: '' };
  function accountBody(name) {
    var box = part([accountPath(name)], function (d) {
      var a = d.account, lim = d.limits, c = d.community, log = Array.isArray(d.log) ? d.log : [];
      function use(title, v, max, kind) {
        return el('div', null, el('p', null, el('span', { class: 'mut' }, title), el('span', { class: v > max ? 'warn' : null }, useText(kind, v) + ' of ' + useText(kind, max))), meter(title, v, max));
      }
      var own = LIMITS.filter(function (l) { return has(lim.own, l.key); }).map(function (l) { return l.name + ' ' + limitText(l.kind, lim.own[l.key]); });
      var editing = ACC_MORE.limits === a.name, logs = ACC_MORE.log === a.name;
      function toggle(what) {
        return function () {
          ACC_MORE[what] = ACC_MORE[what] === a.name ? '' : a.name;
          redrawPart(box);
        };
      }
      function more(what, on, text) {
        var b = linkish(on ? 'Close' : text, toggle(what), what + ':' + a.name, (on ? 'Close: ' : text + ': ') + what + ' of ' + a.name);
        b.setAttribute('aria-expanded', String(on));
        return b;
      }
      return [
        el('div', { class: 'use' }, use('Saved logs', a.runBytes, lim.effective.runBytes, 'b'), use('Synced items', a.items, lim.effective.items, 'n'), use('Published logs', a.pubs, lim.effective.sharedRuns, 'n'), use('Own images', a.lookImages, lim.effective.lookImages, 'n')),
        facts([
          ['Account', a.state === 'suspended' ? el('span', { class: 'warn' }, 'Suspended') : 'Active', ', created ', when(a.created, 'day'), ', last seen ', when(a.lastSeen, 'seen'), ', ' + plural(d.sessions.count, 'login') + loginWords(d.sessions.count, a.appSessions), d.sessions.lastUsed ? [', used ', when(d.sessions.lastUsed, 'seen')] : ''],
          ['Storage', size(a.bytes) + ': ' + plural(a.runs, 'saved log') + ' ' + size(a.runBytes) + ', ' + plural(a.pubs, 'published log') + ' ' + size(a.pubBytes) + ', synced items ' + size(a.itemBytes) + ', own images ' + size(a.lookBytes)],
          ['Community', fmt(c.listed) + ' in the Hall of Fame, ' + plural(c.votes, 'vote') + ' given, ' + plural(c.comments, 'comment') + ', ' + plural(c.notes, 'note') + ', ' + plural(c.reportsMade, 'report') + ' made, ', c.reportsOpen ? link('#reports', '', plural(c.reportsOpen, 'open report')) : 'no open report', ' on it'],
          ['Log', log.length ? [logWords(log[0]) + ' ', when(log[0].ts, 'ago'), '. ', more('log', logs, log.length > 1 ? 'Show ' + fmt(log.length) + ' entries' : 'Show the entry')] : 'Nothing about it.'],
          logs && log.length > 0 && ['', el('ul', { class: 'entries' }, log.map(function (e) { return el('li', null, when(e.ts, 'full'), ' ' + logWords(e) + (e.note ? '. Note: ' + noteWords(e) : '')); }))],
          ['Limits', own.length ? own.join(', ') + '. Otherwise the defaults. ' : 'The defaults. ', more('limits', editing, 'Change')],
        ]),
        editing && ownLimits(a, lim),
        el('div', { class: 'acts' },
          a.state === 'suspended' ? button('Restore account', function () { accountAction(a.name, 'restore'); }, '', 'act:restore:' + a.name, 'Restore account ' + a.name)
            : button('Suspend', function () { accountAction(a.name, 'suspend'); }, '', 'act:suspend:' + a.name, 'Suspend ' + a.name),
          d.sessions.count > 0 && button('Log out everywhere', function () { accountAction(a.name, 'end-sessions'); }, '', 'act:logout:' + a.name, 'Log out ' + a.name + ' everywhere'),
          button('Delete account', function () { accountAction(a.name, 'delete'); }, 'is-danger quiet far', 'act:delete:' + a.name, 'Delete account ' + a.name)),
      ];
    });
    return box;
  }

  /** The limits of one account: a value equal to the default follows the default (A41). */
  function ownLimits(a, lim) {
    var path = accountPath(a.name) + '/limits';
    function put(own, title, body, ok, done) {
      ask({
        title: title, body: body, ok: ok, done: done,
        after: function () { delete drafts[a.name]; ACC_MORE.limits = ''; redrawAll(); },
        run: function (note) { return write('PUT', path, withNote({ limits: own }, note)); },
      });
    }
    var e = limitEditor({ scope: a.name, now: lim.effective, base: lim.defaults, builtIn: lim.builtIn, save: function (after) {
      var own = unlike(after, lim.defaults), body = [changeList(limitChanges(lim.effective, after))];
      LIMITS.forEach(function (l) {
        if (l.use && after[l.key] < a[l.use] && after[l.key] !== lim.effective[l.key]) body.push(el('p', { class: 'note' }, l.name + ': ' + a.name + ' uses ' + useText(l.kind, a[l.use]) + ', more than ' + limitText(l.kind, after[l.key]) + '. Nothing is deleted; what would grow past the limit is refused.'));
      });
      put(isEmpty(own) ? null : own, 'Change the limits of ' + a.name + '?', body, 'Save', 'The limits of ' + a.name + ' are saved.');
    } });
    var out = el('div', { class: 'own' }, LIMITS.map(function (l) {
      return el('label', null, el('span', null, l.name, has(lim.own, l.key) && el('span', { class: 'mut' }, ' (default ' + limitText(l.kind, lim.defaults[l.key]) + ')')), e.field(l));
    }));
    e.ready();
    return [
      out, el('p', { class: 'small' }, 'A value equal to the default, or an empty field, follows the default, also when it changes. ' + SIZES_HELP), e.bar,
      !isEmpty(lim.own) && el('div', { class: 'acts' }, button('Back to the defaults', function () {
        put(null, 'Give ' + a.name + ' the default limits?', ['It follows the defaults from now on:', changeList(limitChanges(lim.effective, lim.defaults))], 'Back to the defaults', a.name + ' has the default limits again.');
      }, '', 'own-reset:' + a.name)),
    ];
  }

  /** Suspend, Restore, Log out everywhere, Delete (the name typed, any case). */
  function accountAction(name, what) {
    function b() { return el('b', null, name); }
    var o = {
      suspend: { title: 'Suspend ' + name + '?', ok: 'Suspend', done: 'Suspended ' + name + '.', text: [b(), ' can still log in, play and sync. Until you restore it, it cannot publish, edit its logs, vote, comment, write notes or report. Its votes stop counting and its comments and notes are not shown. Its published logs stay up. Nothing is deleted.'] },
      restore: { title: 'Restore ' + name + '?', ok: 'Restore', done: 'Restored ' + name + '.', text: [b(), ' can publish, vote, comment, write notes and report again. Its votes, comments and notes show again.'] },
      'end-sessions': { title: 'Log out ' + name + ' everywhere?', ok: 'Log out', done: 'Logged out ' + name + ' everywhere.', text: [b(), ' is logged out on every device, for a lost device or a shared password. Nothing on the server changes. Changes on a device that are not synced wait there until the next login.'] },
      delete: { title: 'Delete the account ' + name + '?', ok: 'Delete account', done: 'Deleted the account ' + name + '.', text: ['Everything ', b(), ' has on the server is deleted: settings, scripts, saved logs, images, published logs (their links say removed), votes, comments and notes. Its devices remove their copy at the next contact. The name can never be used again. This cannot be undone.'] },
    }[what];
    var gone = what === 'delete';
    ask({
      title: o.title, body: [el('p', null, o.text)], ok: o.ok, done: o.done, danger: gone,
      typed: gone ? name : null, typedLabel: 'Type ' + name + ' to confirm', fold: true,
      after: gone ? leaveRow : null,
      run: function (note, typed) {
        var body = { action: what };
        if (typed !== undefined) body.confirm = typed;
        return write('POST', accountPath(name), withNote(body, note));
      },
    });
  }

  registerView('accounts', { title: 'Accounts', render: accountsView });
`;
