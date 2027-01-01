// The admin page's overview (stage 105, ADR 0209, the drawing m9): a board
// of boxes on one desktop screen. Is anything waiting, who is online, how
// does it go against last week. A row unfolds in its box; a box's heading
// leads to its page. On the phone everything but the reports is one line
// each. A line over the board only when something needs to be known.

export const OVERVIEW_JS = String.raw`
  // --- Overview ---
  var ACCOUNTS_NEWEST = '/api/admin/accounts?state=all&sort=seen&dir=desc&page=1';
  var ACCOUNTS_SUSPENDED = '/api/admin/accounts?state=suspended&sort=seen&dir=desc&page=1';
  var LOG_NEWEST = '/api/admin/log?chain=0&limit=4';

  /** A box of the board: its heading leads to its page. build(…) → [sum, right, content]. */
  function box(title, hash, paths, build) {
    function frame(sum, right, kids) {
      return el('section', { class: 'bx' }, el('div', { class: 'bh' }, el('h2', null, link(hash, '', title)), el('span', { class: 'sum' }, sum), right, icon('right', 16, 'go')), el('div', { class: 'bb' }, kids));
    }
    return part(paths, function () {
      return frame.apply(null, build.apply(null, arguments));
    }, { frame: function (x) { return frame('', null, x); } });
  }
  /** A box on the phone: one thing said, and the way to its page. */
  function tell(title, hash, paths, build) {
    function frame(kids) { return el('section', { class: 'bx' }, kids); }
    return part(paths, function () {
      var r = build.apply(null, arguments);
      return frame(el('a', { href: hash, class: 'tell', 'data-k': 'to:' + hash }, el('div', null, el('h2', null, title), el('p', null, r[0]), r[1] && el('p', null, r[1])), r[2], icon('right', 16, 'go')));
    }, { frame: function (x) { return frame([el('h2', { class: 'tell-h' }, link(hash, '', title)), x]); } });
  }

  /**
   * The last seven whole days against the seven before, up to yesterday.
   * Only whole weeks are compared: a week with a missing day has no figure,
   * and no comparison is made up (why says what is missing).
   */
  function weekOf(key, how, g, app) {
    var s = app ? { get: SERIES[key].app, f: SERIES[key].f } : SERIES[key], by = Object.create(null), today = '';
    daysOf(g).forEach(function (d) { if (d.final) by[d.day] = d; else today = d.day; });
    var end = Date.parse(today || new Date(g.now).toISOString().slice(0, 10)), est = false;
    function day(i) { return by[new Date(end - i * DAY).toISOString().slice(0, 10)]; }
    function val(i) { var d = day(i); if (d && estimated(s, d)) est = true; return d ? s.get(d.m || {}) : null; }
    function week(from) {
      var sum = 0, n = 0;
      if (how === 'last') return { v: val(from), n: val(from) === null ? 0 : 7 };
      for (var i = from; i < from + 7; i++) { var v = val(i); if (v !== null) { sum += v; n++; } }
      return { v: n === 7 ? (how === 'mean' ? Math.round(sum / 7) : sum) : null, n: n };
    }
    var a = week(1), b = week(8), f = s.f || fmt, why = '', change = '–';
    if (a.v === null) why = how === 'last' ? 'No figure for yesterday yet.' : 'Only ' + a.n + ' of the last 7 days have a figure.';
    else if (b.v === null) why = how === 'last' ? 'No figure from a week before.' : 'Only ' + b.n + ' of the 7 days before have a figure.';
    else if (key === 'storage-total' && ((day(1).m.look_bytes || 0) > 0) && numOf(day(8).m.look_bytes) === null) why = 'A week ago own images were not counted.';
    else if (a.v === b.v) change = 'same';
    else if (!b.v) change = 'from 0';
    else {
      var pct = Math.round((100 * (a.v - b.v)) / b.v);
      change = pct ? (pct > 0 ? '+' : '−') + fmt(Math.abs(pct)) + '%' : '0%';
    }
    function text(w) { return w.v === null ? '–' : f(w.v); }
    return { now: text(a), was: text(b), change: change, why: why, est: est };
  }
  var WEEK = [
    ['devices', 'Devices a day, average', 'mean'], ['play-time', 'Play time (estimate)', 'sum'], ['new-accounts', 'New accounts', 'sum'], ['new-links', 'Logs published', 'sum'],
    ['views', 'Views of published logs', 'sum'], ['comments', 'Comments', 'sum'], ['storage-total', 'Storage in total', 'last'],
  ];

  /** Only what needs to be known: a limit near, counting off, features without effect. */
  function warnings(stats, cloud) {
    var out = [];
    function sign() { return icon('warn', 18); }
    if (cloud.v && cloud.v.state === 'ok') {
      var near = cloudUse(cloud.v).filter(function (u) { return cloudShare(u) >= WARN_SHARE; });
      near.forEach(function (u) {
        var p = percent(cloudShare(u));
        out.push(link('#numbers/plan', '', sign(), el('span', null, u[3]
          ? u[0] + ' are at ' + p + ' of today’s free limit. ' + (cloudShare(u) >= 1 ? 'Login, sync, the Community, shared links and this page stop until midnight UTC.' : 'At 100% login, sync, the Community, shared links and this page stop until midnight UTC.')
          : 'File storage is at ' + p + ' of what is free.'), icon('right', 16, 'go')));
      });
    }
    var s = stats.v;
    if (s) {
      if (s.flags.stats && !s.flags.stats.value) out.push(link('#features', '', sign(), el('span', null, 'Usage counting is off: online, devices and play time are not counted.'), icon('right', 16, 'go')));
      var idle = flagNames(s).filter(function (k) { return s.flags[k].value && missingNeeds(k, s).length; });
      if (idle.length) out.push(link('#features', '', sign(), el('span', null, idle.length === 1
        ? FLAG_TEXTS[idle[0]].name + ': ' + idleWords(idle[0]).toLowerCase() + ' while ' + needWords(missingNeeds(idle[0], s)) + ' off.'
        : 'Players see nothing of ' + idle.length + ' features that are on: ' + idle.map(function (k) { return FLAG_TEXTS[k].name; }).join(', ') + '.'), icon('right', 16, 'go')));
    }
    // Nobody watches the limits: said quietly, not as a fault of the site.
    var blind = cloud.err ? 'Cloudflare’s figures could not be read, so the free limits are not watched now.'
      : cloud.v && cloud.v.state === 'off' ? 'The free limits are not watched: Cloudflare’s figures are not set up.'
      : cloud.v && cloud.v.state !== 'ok' ? 'The free limits are not watched now: ' + cloudWhy(cloud.v.why) + '.'
      : cloud.v ? cloudBlind(cloud.v) : '';
    return [
      out.length > 0 && el('div', { class: 'warns', role: 'status' }, out),
      blind && el('div', { class: 'warns is-quiet' }, link('#numbers/plan', '', icon('info', 18), el('span', null, blind), icon('right', 16, 'go'))),
    ];
  }

  function waitWords(n) { return n ? (n === 1 ? '1 waits' : countWords(n) + ' wait') + ' for a decision' : ''; }
  function reportsBox() {
    return box('Reports', '#reports', [REPORTS_PATH], function (d) {
      var n = d.items.length;
      return [waitWords(n), null, el('div', { class: 'reps' },
        n ? d.items.slice(0, n > 6 ? 5 : 6).map(function (it) { return reportRow(it, 'report/'); }) : none('Nothing waits for you.'),
        n > 6 && el('div', { class: 'item' }, el('a', { href: '#reports', class: 'row', 'data-k': 'more-reports' }, el('span', { class: 'tx' }, fmt(n - 5) + ' more'), icon('right', 16, 'go'))))];
    });
  }
  function boardOnline() {
    var read = el('span', { 'aria-live': 'polite' });
    return box('Online now', '#numbers/online', [STATS, onlinePath('24h')], function (s, g) {
      var o = s.online, t = s.today, m = onlineModel(g);
      function key(cls, text) { return el('p', { class: 'key ' + cls }, el('i'), text); }
      if (s.flags.stats && !s.flags.stats.value) return ['', null, el('div', { class: 'off' }, notCounting(s))];
      read.textContent = 'Last 24 hours';
      return [read, null, [
        el('div', { class: 'now' },
          el('div', null, el('div', { class: 'top' }, el('p', { class: 'big' }, fmt(o.total)), key('', 'online')), key('two', fmt(o.playing) + ' playing'), key('no', fmt(o.menu) + ' on the start page'), numOf(o.app) !== null && o.total > 0 && key(o.app ? 'app' : 'no', fmt(o.app) + ' in the app'), o.replay > 0 && key('no', fmt(o.replay) + ' watching a replay')),
          m.xs.length ? graph(m, { h: function () { return lowScreen.matches ? 118 : 142; }, read: read, rest: 'Last 24 hours', key: 'plot:board' }) : el('p', { class: 'none' }, 'No samples yet.')),
        el('p', { class: 'today' }, 'Today: at most ' + fmt(t.peakOnline) + ' at once, ' + plural(t.devices, 'device') + ' (' + fmt(t.newDevices) + ' new' + (t.devicesApp ? ', ' + fmt(t.devicesApp) + ' app' : '') + '), ' + hoursText(t.playMinutes / 60) + ' played'),
      ]];
    });
  }
  function boardNumbers() {
    return box('Numbers', '#numbers', [graphsPath('30d')], function (g) {
      return ['Whole weeks, up to yesterday', [cell('This week'), cell('Last week'), cell('Change')], WEEK.map(function (w) {
        var x = weekOf(w[0], w[2], g);
        // The app's own part of the week, once a whole week knows it.
        var a = SERIES[w[0]].app ? weekOf(w[0], w[2], g, true) : null;
        return fold('number/' + w[0], w[1], a && a.now !== '–' ? a.now + ' in the app' : null, [cell(x.now), cell(x.was, 'mut'), cell([x.est && '≈ ', x.change], x.why ? 'mut' : '', x.why || (x.est ? 'Some of these days are an estimate.' : ''))], function () {
          return [x.why && el('p', { class: 'small' }, x.why), seriesBody(w[0], g)];
        });
      })];
    });
  }
  function boardFeatures() {
    return box('Features', '#features', [STATS], function (s) {
      var names = flagNames(s), own = names.filter(function (k) { return s.flags[k].value !== s.flags[k].default; }).length;
      var grid = el('div', { class: 'flags' }, names.map(function (k) { return flagLine(k, s); }));
      grid.style.gridTemplateRows = 'repeat(' + Math.ceil(names.length / 2) + ', auto)';
      return [onWords(s), own > 0 && el('span', { class: 'tip', 'aria-hidden': 'true' }, el('i', { class: 'dot' }), 'Not the default'), grid];
    });
  }
  function accountsWords(d, sus) {
    var n = sus.v ? sus.v.total : 0;
    return fmt(d.totals.accounts) + (n ? ', ' + fmt(n) + ' suspended' : '');
  }
  function boardAccounts() {
    return box('Accounts', '#accounts', [ACCOUNTS_NEWEST], function (d) {
      return [part([ACCOUNTS_SUSPENDED], function (sus) { return accountsWords(d, sus); }, { soft: true }), [cell('Last seen'), cell('Storage')],
        d.accounts.length ? d.accounts.slice(0, 6).map(function (a) {
          return fold('account/' + a.name, a.name, a.state === 'suspended' ? detail('warn', 'Suspended') : a.appSessions > 0 && 'desktop app', [cell(when(a.lastSeen, 'seen'), 'mut'), cell(size(a.bytes))], function () { return accountBody(a.name); });
        }) : none('No accounts yet.')];
    });
  }
  function boardLog() {
    return box('Log', '#log', [LOG_NEWEST], function (d) {
      return ['Latest', null, d.entries.length ? d.entries.slice(0, 4).map(function (e) { return flat(logWords(e), null, cell(when(e.ts, 'ago'), 'mut')); }) : none('Nothing in the log yet.')];
    });
  }

  function overviewView(main) {
    add(main, [head('Overview'), part([STATS, CLOUD], warnings, { soft: true })]);
    if (narrow.matches) {
      add(main, el('div', { class: 'board' }, reportsBox(),
        tell('Online now', '#numbers/online', [STATS, onlinePath('24h')], function (s, g) {
          if (s.flags.stats && !s.flags.stats.value) return ['Not counted', 'Usage counting is off'];
          var m = onlineModel(g);
          return [fmt(s.online.total) + ' online, ' + fmt(s.online.playing) + ' playing' + (s.online.app ? ', ' + fmt(s.online.app) + ' in the app' : ''), 'At most ' + fmt(s.today.peakOnline) + ' at once today', el('span', { class: 'spark' }, m.xs.length > 1 && spark(m))];
        }),
        tell('Numbers', '#numbers', [graphsPath('30d')], function (g) {
          var d = weekOf('devices', 'mean', g), p = weekOf('play-time', 'sum', g);
          if (d.why || p.why) return d.now === '–' || p.now === '–' ? ['No whole week of figures yet'] : [d.now + ' devices a day, ' + p.now + ' played this week', 'No whole week to compare with yet'];
          return ['Devices ' + d.change + ', play time ' + p.change + ' this week', d.now + ' devices a day, ' + p.now + ' played'];
        }),
        tell('Accounts', '#accounts', [ACCOUNTS_NEWEST], function (d) {
          return [[part([ACCOUNTS_SUSPENDED], function (sus) { return accountsWords(d, sus); }, { soft: true })], d.accounts.length > 0 && 'Latest seen: ' + d.accounts.slice(0, 2).map(function (a) { return a.name; }).join(', ')];
        }),
        tell('Features', '#features', [STATS], function (s) {
          var own = flagNames(s).filter(function (k) { return s.flags[k].value !== s.flags[k].default; }).length;
          return [onWords(s), own > 0 && fmt(own) + ' not at the default'];
        }),
        tell('Log', '#log', [LOG_NEWEST], function (d) {
          var e = d.entries[0];
          return e ? [logWords(e), when(e.ts, 'ago')] : ['Nothing in the log yet'];
        })));
      return;
    }
    add(main, el('div', { class: 'board' },
      el('div', { class: 'col' }, reportsBox(), boardNumbers(), boardFeatures()),
      el('div', { class: 'col' }, boardOnline(), boardAccounts(), boardLog())));
  }

  registerView('overview', { title: 'Overview', render: overviewView, board: true, poll: function () { return [STATS, LOG_NEWEST, CLOUD, onlinePath('24h')]; } });
`;
