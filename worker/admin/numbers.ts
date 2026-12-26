// The admin page's Numbers (stage 66's Use, Storage and Sharing in one page
// of rows, stage 105, ADR 0209): each row a figure with its small graph, and
// unfolded the graph and its table. The range stands in the address
// (#numbers/90d). 24 h is only for Online (P9): a day's figure has no hours.
//
// Cloudflare's own figures against the free plan (A5) are the last list, and
// what is wrong with them a line on the overview.

import { CLOUDFLARE_WARN_SHARE } from '../../shared/cloud/api.ts';

export const NUMBERS_JS = String.raw`
  // --- Numbers ---
  var WARN_SHARE = ${CLOUDFLARE_WARN_SHARE};
  var STATS = '/api/admin/stats';
  var CLOUD = '/api/admin/cloudflare';
  function graphsPath(range) { return '/api/admin/graphs?range=' + range; }
  /** The online graph alone: a small part of the whole answer's cost ('all' is made of the days' figures). */
  function onlinePath(range) { return graphsPath(range) + (range === 'all' ? '' : '&only=online'); }
  var RANGES = [['24h', '24 h', 'Last 24 hours'], ['7d', '7 days', 'Last 7 days'], ['30d', '30 days', 'Last 30 days'], ['90d', '90 days', 'Last 90 days'], ['all', 'All', 'All days']];
  function rangeName(r) { return RANGES.filter(function (x) { return x[0] === r; })[0][2]; }
  /** range: of the daily figures; online: of the online graph; table: the row whose table shows instead of its graph. */
  var NUM = { range: '30d', online: '24h', table: '' };

  function hoursText(v) { return (v > 0 && v < 10 ? r1(v).toLocaleString('en-GB') : fmt(Math.round(v))) + ' h'; }
  function storedBytes(m) {
    // The own images came with stage 105: a day from before leaves them out (A7).
    var all = [m.run_bytes, m.pub_bytes, m.item_bytes].map(numOf);
    return all.every(function (v) { return v === null; }) ? null : all.concat(numOf(m.look_bytes)).reduce(function (a, v) { return a + (v || 0); }, 0);
  }
  function metric(k) { return function (m) { return numOf(m[k]); }; }
  /** A figure of the desktop app's: null before the app was told from the browsers (ADR 0216). */
  function appOf(k, f) { return function (m) { var v = numOf(m[k + '_app']); return v === null ? null : f ? f(v) : v; }; }
  function hoursOf(v) { return v / 60; }
  /** Every daily figure: its name, what it says, and where it is in a day's figures; app: the desktop app's part of it. */
  var SERIES = {
    devices: { title: 'Devices a day', help: 'Different browsers and desktop apps seen that day.', get: metric('devices'), app: appOf('devices') },
    'new-devices': { title: 'New devices a day', help: 'Browsers and desktop apps not seen in the 35 days before. A cleared browser counts as new.', get: metric('new_devices'), app: appOf('new_devices') },
    'play-time': { title: 'Play time a day (estimate)', help: 'Time in the game on all devices, from a sign of life every 5 minutes.', f: hoursText, get: function (m) { var v = numOf(m.play_minutes); return v === null ? null : v / 60; }, app: appOf('play_minutes', hoursOf) },
    'new-accounts': { title: 'New accounts a day', help: 'Accounts created that day.', get: metric('new_accounts') },
    'devices-7': { title: 'Devices, last 7 days', help: 'Different browsers and desktop apps seen in the 7 days up to each day.', line: true, get: metric('devices_7d'), app: appOf('devices_7d') },
    'devices-30': { title: 'Devices, last 30 days', help: 'Different browsers and desktop apps seen in the 30 days up to each day.', line: true, get: metric('devices_30d'), app: appOf('devices_30d') },
    'storage-total': {
      title: 'Storage in total', help: 'Everything accounts store, at the end of each day.', line: true, f: size, get: storedBytes,
      parts: [['Saved logs', metric('run_bytes')], ['Published logs', metric('pub_bytes')], ['Synced items', metric('item_bytes')], ['Own images', metric('look_bytes')]],
    },
    accounts: { title: 'Accounts', help: 'Accounts at the end of each day.', line: true, get: metric('accounts') },
    views: { title: 'Views a day', help: 'Published logs opened, at most once per viewer, log and day.', get: metric('views'), metric: 'views' },
    'new-links': { title: 'Logs published a day', help: 'By a link or to the Hall of Fame.', get: metric('pubs_new') },
    listed: { title: 'Added to the Hall of Fame a day', help: 'Logs listed that day, also ones published earlier.', get: metric('listed_new') },
    votes: { title: 'Votes a day', help: 'Votes given or changed that day.', get: metric('votes') },
    comments: { title: 'Comments a day', help: 'Comments written that day.', get: metric('comments') },
    notes: { title: 'Random Runes notes a day', help: 'Notes written that day.', get: metric('notes') },
    reports: { title: 'Reports a day', help: 'Reports sent that day.', get: metric('reports') },
  };
  function daysOf(g) { return Array.isArray(g.days) ? g.days : []; }
  /** Every UTC day from the first to the last: a missing one is a gap, not a shorter time. */
  function everyDay(days) {
    if (!days.length) return [];
    var by = Object.create(null), out = [];
    days.forEach(function (d) { by[d.day] = d; });
    for (var t = Date.parse(days[0].day), end = Date.parse(days[days.length - 1].day); t <= end; t += DAY) {
      var iso = new Date(t).toISOString().slice(0, 10);
      out.push(by[iso] || { day: iso, final: true, m: {} });
    }
    return out;
  }
  function estimated(s, d) { return !!s.metric && (d.estimated || []).indexOf(s.metric) >= 0; }
  function dayModel(key, g) {
    var s = SERIES[key], days = everyDay(daysOf(g));
    return {
      title: s.title, kind: s.line ? 'line' : 'bars', f: s.f || fmt,
      xs: days.map(function (d) { return { axis: isoDay(d.day), label: isoDay(d.day) + (d.final ? '' : ', so far'), partial: !d.final, est: estimated(s, d) }; }),
      series: [{ name: s.title, vals: days.map(function (d) { return s.get(d.m || {}); }) }].concat(s.app ? [{ name: APP_NAME, app: true, vals: days.map(function (d) { return s.app(d.m || {}); }) }] : []),
      days: days,
    };
  }
  var APP_NAME = 'Desktop app';
  /** What is left of a figure when the app's part is taken away; null when either is not known. */
  function webOf(s) { return function (m) { var all = s.get(m), a = s.app(m); return all === null || a === null ? null : Math.max(0, all - a); }; }
  /** The parts of a figure as columns: [name, get(m)]. */
  function partsOf(s) { return s.parts || (s.app ? [['In a browser', webOf(s)], [APP_NAME, s.app]] : null); }
  /** The first day whose figures tell the app from the browsers, or null. */
  function appSince(days) { return days.filter(function (d) { return numOf((d.m || {}).devices_app) !== null; })[0] || null; }
  function clientLegend() { return el('span', { class: 'legend' }, el('span', { class: 'app' }, el('i'), APP_NAME)); }
  /** What a graph with days from before the app was told apart says under it. */
  function beforeApp(days, what) {
    var first = appSince(days);
    return days.length > 0 && first !== days[0] && el('p', { class: 'small' }, first ? 'Before ' + isoDay(first.day) + ' ' + what : 'In this time ' + what);
  }
  function known(m) { return m.series[0].vals.some(function (v) { return v !== null; }); }
  var NO_DAYS = 'No history yet. The first day is added after midnight UTC.';

  /** What a figure's row unfolds to: what it counts, its graph, or its table. */
  function seriesBody(key, g) {
    var s = SERIES[key], m = dayModel(key, g);
    if (!known(m)) return [el('p', { class: 'about' }, s.help), el('p', { class: 'none' }, daysOf(g).length > 1 ? 'No figures in this time.' : NO_DAYS)];
    var last = m.xs.length - 1, v = m.series[0].vals[last];
    var est = m.xs.filter(function (x) { return x.est; }), parts = partsOf(s);
    return [
      figure(key, s.app ? [clientLegend(), ' ' + s.help] : s.help, m, m.xs[last].partial ? 'Today so far: ' + sayAt(m, last).slice(m.xs[last].label.length + 2) : sayAt(m, last), function () {
        var heads = ['Day'].concat(parts ? parts.map(function (p) { return p[0]; }).concat('In all') : [s.title]);
        return tableBox(heads, m.days.map(function (d, i) {
          var all = m.series[0].vals[i];
          function text(x) { return x === null ? '–' : (m.xs[i].est ? 'about ' : '') + m.f(x); }
          return [d.day + (d.final ? '' : ', so far')].concat(parts ? parts.map(function (p) { return text(p[1](d.m || {})); }) : [], text(all));
        }).reverse(), s.title);
      }),
      est.length > 0 && el('p', { class: 'small' }, 'The paler days, up to ' + est[est.length - 1].axis + ', are an estimate: half of what was counted then.'),
      s.app && beforeApp(m.days, 'the app was counted among the browsers, and its part is not known.'),
    ];
  }
  /** The line over a graph (what it is, the figure read, Table) and the graph or the table. */
  function figure(key, about, m, rest, table) {
    var read = el('span', { class: 'read', 'aria-live': 'polite' }), box = el('div');
    var t = linkish('', function () {
      NUM.table = NUM.table === key ? '' : key;
      draw();
      drawPlots();
    }, 'table:' + key);
    function draw() {
      var on = NUM.table === key;
      t.textContent = on ? 'Graph' : 'Table';
      t.setAttribute('aria-label', (on ? 'Show the graph: ' : 'Show the table: ') + m.title);
      read.hidden = on;
      box.replaceChildren(on ? table() : graph(m, { h: function () { return 132; }, read: read, rest: rest, key: 'plot:' + key }));
    }
    draw();
    return [el('div', { class: 'about' }, el('span', null, about), read, t), box];
  }

  // --- Online ---
  function onlineModel(g) {
    var pts = Array.isArray(g.online) ? g.online : [], b = g.bucketMinutes || 5, n = pts.length, daily = b >= 1440;
    var t0 = n ? pts[0].ts : 0, span = n ? pts[n - 1].ts - t0 : 0;
    return {
      title: 'Online and playing', kind: 'line', f: fmt,
      xs: pts.map(function (p) {
        // A day's peak belongs to a UTC day; a sample to a moment, in local time.
        var day = daily ? isoDay(new Date(p.ts).toISOString().slice(0, 10)) : localDay(p.ts);
        return { axis: daily || span > 1.5 * DAY ? day : localTime(p.ts), label: daily ? day : span > 1.5 * DAY ? TIMES.full(p.ts) : localTime(p.ts) };
      }),
      series: [{ name: 'Online', vals: pts.map(function (p) { return numOf(p.online); }) }, { name: 'Playing', vals: pts.map(function (p) { return numOf(p.playing); }) }]
        .concat(pts.some(function (p) { return p.app > 0; }) ? [{ name: APP_NAME, app: true, vals: pts.map(function (p) { return numOf(p.app); }) }] : []),
      say: function (i) { return fmt(pts[i].online || 0) + ' online, ' + fmt(pts[i].playing || 0) + ' playing' + (pts[i].app > 0 ? ', ' + fmt(pts[i].app) + ' in the app' : ''); },
      pos: span ? function (i) { return (pts[i].ts - t0) / span; } : null,
      brk: function (i) { return i > 0 && pts[i].ts - pts[i - 1].ts > 2.5 * b * 60000; },
      times: pts.map(function (p) { return daily ? new Date(p.ts).toISOString().slice(0, 10) : TIMES.full(p.ts); }),
      each: b <= 5 ? 'A sample every 5 minutes.' : daily ? 'The most at once each day (UTC).' : 'The most at once in each ' + (b < 60 ? b + ' minutes' : b === 60 ? 'hour' : b / 60 + ' hours') + '.',
    };
  }
  function legend(m) {
    return el('span', { class: 'legend' }, el('span', null, el('i'), 'Online'), el('span', { class: 'two' }, el('i'), 'Playing'), m.series.length > 2 && el('span', { class: 'app' }, el('i'), APP_NAME));
  }
  function onlineBody() {
    var seg = segment('The time the graph shows', RANGES.map(function (r) { return [r[0], r[1]]; }), NUM.online, function (r) {
      NUM.online = r;
      redrawAll();
    }, 'online');
    return [
      seg,
      part(function () { return [onlinePath(NUM.online), STATS]; }, function (g, s) {
        var m = onlineModel(g);
        if (!m.xs.length) return el('p', { class: 'none' }, 'No samples in this time.');
        return [
          figure('online', [legend(m), ' ' + m.each], m, rangeName(NUM.online), function () {
            return tableBox(['When'].concat(m.series.map(function (x) { return x.name; })), m.times.map(function (t, i) { return [t].concat(m.series.map(function (x) { return x.vals[i] === null ? '–' : fmt(x.vals[i]); })); }).reverse(), m.title);
          }),
          el('p', { class: 'small' }, 'Today at most ' + fmt(s.today.peakOnline) + ' online and ' + fmt(s.today.peakPlaying) + ' playing at once.'),
        ];
      }),
    ];
  }
  function onlineWords(o) {
    return fmt(o.playing) + ' playing, ' + fmt(o.menu) + ' on the start page' + (o.replay ? ', ' + fmt(o.replay) + ' watching a replay' : '') + (o.total ? '. ' + whereWords(o) : '');
  }
  function whereWords(o) {
    var a = numOf(o.app) || 0;
    return a === o.total ? 'All in the desktop app' : !a ? 'All in a browser' : fmt(o.total - a) + ' in a browser, ' + fmt(a) + ' in the desktop app';
  }

  // --- Splits and lists of bars ---
  function barsList(rows) {
    return el('div', { class: 'bars-list' }, rows.map(function (r) {
      var fill = el('i');
      fill.style.width = Math.min(100, r[1]).toFixed(1) + '%';
      return [el('span', { class: 't', title: typeof r[0] === 'string' ? r[0] : null }, r[0]), el('div', { class: 'meter', 'aria-hidden': 'true' }, fill), el('span', null, r[2])];
    }));
  }
  function share(v, total) {
    var p = total ? (100 * v) / total : 0;
    return p > 0 && p < 1 ? '<1%' : Math.round(p) + '%';
  }
  var OLD_APP = 'the desktop app is not told apart: it stands ';
  /** [key, title, its part of the range's splits: key → number, what is said of the days before the app was told apart] */
  var SPLITS = [
    ['client', 'Browser or desktop app', function (g) {
      // Only the days that know the app: the rest of them is browsers, and nothing else is.
      var out = Object.create(null);
      daysOf(g).forEach(function (d) {
        var a = SERIES.devices.app(d.m || {}), web = webOf(SERIES.devices)(d.m || {});
        if (web === null) return;
        out['In a browser'] = (out['In a browser'] || 0) + web;
        out[APP_NAME] = (out[APP_NAME] || 0) + a;
      });
      return out;
    }, 'the desktop app is not told apart: those days are left out.'],
    ['type', 'Device types', function (g) { return named(g.split.type, function (k) { return k === 'desktop' ? 'Computer' : capital(k); }); }],
    ['browser', 'Browsers', function (g) { return named(g.split.browser, function (k) { return k === 'app' ? '' : capital(k); }); }, OLD_APP + 'under Other.'],
    ['version', 'Web client versions', function (g) { return named(g.split.version, function (k) { return k.indexOf('app ') === 0 ? '' : k; }); }, OLD_APP + 'under the version of the web client it was built with.'],
    ['app', 'Desktop app versions', function (g) { return named(g.split.version, function (k) { return k.indexOf('app ') === 0 ? k.slice(4) : ''; }); }, 'the app’s versions were not counted.'],
    ['system', 'Desktop app systems', function (g) { return named(g.split.system, function (k) { return { linux: 'Linux', macos: 'macOS', windows: 'Windows' }[k] || 'Not known'; }); }, 'the app’s systems were not counted.'],
  ];
  /** A split under the names it is shown by; '' leaves a key out. */
  function named(split, name) {
    var out = Object.create(null);
    Object.keys(split || {}).forEach(function (k) { var n = name(k); if (n) out[n] = split[k]; });
    return out;
  }
  function splitRow(def, g) {
    var split = def[2](g);
    var all = Object.keys(split).map(function (k) { return [k, Number(split[k]) || 0]; }).filter(function (r) { return r[1] > 0; });
    var total = all.reduce(function (n, r) { return n + r[1]; }, 0), key = 'split-' + def[0];
    all.sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); });
    if (!all.length) return flat(def[1], null, cell('–', 'mut'));
    var rows = all.length > 7 ? all.slice(0, 6).concat([['Other', all.slice(6).reduce(function (n, r) { return n + r[1]; }, 0)]]) : all;
    return fold(key, def[1], null, cell(def[0] === 'client' ? all.map(function (r) { return r[0] + ' ' + share(r[1], total); }).join(', ') : all[0][0] + ' ' + share(all[0][1], total), 'wide'), function () {
      var box = el('div');
      var t = linkish('', function () { NUM.table = NUM.table === key ? '' : key; draw(); }, 'table:' + key);
      function draw() {
        var on = NUM.table === key;
        t.textContent = on ? 'Graph' : 'Table';
        t.setAttribute('aria-label', (on ? 'Show the graph: ' : 'Show the table: ') + def[1]);
        box.replaceChildren(on
          ? tableBox([def[1], 'Device-days', 'Share'], all.map(function (r) { return [r[0], fmt(r[1]), share(r[1], total)]; }), def[1])
          : barsList(rows.map(function (r) { return [r[0], (100 * r[1]) / total, share(r[1], total)]; })));
      }
      draw();
      return [el('div', { class: 'about' }, el('span', null, 'Each device counts once for every day it was seen.' + (def[0] === 'type' ? ' Computer is a browser or the desktop app.' : def[0] === 'system' ? ' The app says its system from the version after 0.2.0; older ones are Not known.' : '')), t), box, def[3] && beforeApp(daysOf(g), def[3])];
    });
  }

  function countedInfo() {
    return info('counted', 'How this is counted', function () {
      return el('div', { class: 'fi' }, el('h3', null, 'How this is counted'), el('dl', null, [
        ['Devices', 'One browser on one device, or one desktop app. Two browsers count as two, so do a browser and the app, and a cleared or private browser is a new one.'],
        ['Desktop app', 'Known by the name the app gives with each request. From the version after 0.2.0 it also says whether it runs on Linux, macOS or Windows.'],
        ['New devices', 'Not seen in the 35 days before. One that comes back later counts as new again.'],
        ['Online', 'A sign of life in the last 6 minutes. A page or an app in use sends one every 5 minutes.'],
        ['Play time', 'An estimate: the signs of life from the game, 5 minutes each.'],
        ['A day', 'A UTC day. Times of day are your own; rest the pointer on one to see it in UTC.'],
        ['History', 'Counted since November 2026. A gap is a day without figures.'],
      ].map(function (r) { return el('div', { class: 'fi-row' }, el('dt', null, r[0]), el('dd', null, r[1])); })));
    });
  }
  /** The line where the figures stand when nothing is counted (A14). */
  function notCounting(s) {
    return !s.flags.stats || s.flags.stats.value ? null
      : el('p', { class: 'note' }, 'Usage counting is off, so online, devices and play time are not collected. ', link('#features', '', 'Turn on Usage counting'), '.');
  }

  function seriesRow(key, g) {
    var m = dayModel(key, g), n = m.xs.length - 1, s = SERIES[key];
    // The small line: whole days only, so that it does not fall at its end every morning.
    var cut = !s.line && n >= 0 && m.xs[n].partial ? n : n + 1;
    var whole = { title: m.title, kind: 'line', f: m.f, xs: m.xs.slice(0, cut), series: [{ name: '', vals: m.series[0].vals.slice(0, cut) }] };
    var v = n >= 0 ? m.series[0].vals[n] : null;
    return fold(key, s.title, null, [
      el('span', { class: 'spark' }, cut > 1 && known(whole) && spark(whole)),
      cell(v === null ? '–' : m.f(v)),
    ], function () { return seriesBody(key, g); });
  }
  function heads(right) {
    return [cell(rangeName(NUM.range), 'desk spark'), cell(right), el('span', { class: 'nochev' })];
  }

  function numbersView(main) {
    var range = segment('The days shown', RANGES.slice(1).map(function (r) { return [r[0], r[1]]; }), NUM.range, function (r) {
      NUM.range = r;
      setOpened(opened);
      redrawAll();
    }, 'range');
    add(main, [
      head('Numbers', { after: countedInfo(), tools: range }),
      part([STATS], notCounting, { frame: function () { return null; } }),
      part(function () { return [graphsPath(NUM.range)]; }, function (g) {
        return el('section', { class: 'list', id: 'at-use' }, el('div', { class: 'cap' }, el('h2', null, 'Use'), heads('Today so far')), el('div', { class: 'panel' },
          part([STATS], function (s) { return fold('online', 'Online now', onlineWords(s.online), cell(fmt(s.online.total)), onlineBody); }, { frame: function (x) { return el('div', { class: 'item' }, x); } }),
          ['devices', 'new-devices', 'play-time', 'new-accounts', 'devices-7', 'devices-30'].map(function (k) { return seriesRow(k, g); }),
          SPLITS.map(function (d) { return splitRow(d, g); })));
      }, { frame: function (x) { return list('Use', null, x); } }),
      part(function () { return [graphsPath(NUM.range)]; }, function (g) {
        var s = g.storage, all = [['Saved logs', s.runBytes], ['Published logs', s.pubBytes], ['Synced items', s.itemBytes], ['Own images', s.lookBytes]].map(function (p) { return [p[0], numOf(p[1]) || 0]; });
        all.sort(function (a, b) { return b[1] - a[1]; });
        var total = all.reduce(function (n, p) { return n + p[1]; }, 0), big = Array.isArray(g.largest) ? g.largest : [];
        return el('div', { id: 'at-storage' }, list('Storage', heads('Now'), [
          seriesRow('storage-total', g),
          total > 0 ? fold('parts', 'What is stored', null, cell(all[0][0] + ' ' + size(all[0][1]), 'wide'), function () {
            return barsList(all.map(function (p) { return [p[0], (100 * p[1]) / total, size(p[1])]; }));
          }) : flat('What is stored', null, cell('Nothing yet', 'mut wide')),
          big.length ? fold('largest', 'The ten largest accounts', null, cell(big[0].name + ' ' + size(bytesOf(big[0])), 'wide t'), function () {
            return barsList(big.map(function (a) { return [accountLink(a.name), (100 * bytesOf(a)) / (bytesOf(big[0]) || 1), size(bytesOf(a))]; }));
          }) : flat('The ten largest accounts', null, cell('None yet', 'mut wide')),
          seriesRow('accounts', g),
        ]));
      }, { frame: function (x) { return list('Storage', null, x); } }),
      part(function () { return [graphsPath(NUM.range)]; }, function (g) {
        var s = g.sharing;
        return el('div', { id: 'at-sharing' }, list('Sharing', heads('Today so far'), [
          ['views', 'new-links', 'listed', 'votes', 'comments', 'notes', 'reports'].map(function (k) { return seriesRow(k, g); }),
          fold('in-all', 'In all, now', null, cell(plural(s.pubs, 'published log'), 'wide'), function () {
            return [facts([
              ['Published logs', fmt(s.pubs)], ['In the Hall of Fame', fmt(s.listed)], ['Hidden logs', s.hidden ? link('#hidden', '', fmt(s.hidden)) : '0'],
              ['Votes', fmt(s.votes)], ['Comments', fmt(s.comments)], ['Notes', fmt(s.notes)], ['Open reports', s.openReports ? link('#reports', '', plural(s.openReports, 'report') + ' on ' + plural(s.reportedThings, 'thing')) : 'None'],
            ]), el('p', { class: 'small' }, 'Votes, comments and notes as visitors see them now.')];
          }),
        ]));
      }, { frame: function (x) { return list('Sharing', null, x); } }),
      part([CLOUD], function (c) {
        return el('div', { id: 'at-plan' }, list('Cloudflare’s free plan', c.state === 'ok' ? [el('span', null, 'Today so far, read ', when(c.at, 'clock'))] : null, cloudRows(c)));
      }, { frame: function (x) { return list('Cloudflare’s free plan', null, x); } }),
    ]);
  }
  function bytesOf(a) { return (numOf(a.itemBytes) || 0) + (numOf(a.runBytes) || 0) + (numOf(a.pubBytes) || 0) + (numOf(a.lookBytes) || 0); }

  // --- Cloudflare's own figures ---
  var CLOUD_WHY = {
    refused: 'Cloudflare refused the token: it is wrong, expired, for another account or without the permission to read this',
    busy: 'Cloudflare asks us to wait',
    unreachable: 'Cloudflare did not answer',
    answer: 'Cloudflare’s answer could not be read',
    none: 'Cloudflare gave no figure',
  };
  function cloudWhy(why) { return has(CLOUD_WHY, why) ? CLOUD_WHY[why] : CLOUD_WHY.answer; }
  /** [name, use or {missing: why}, format, whether it is a day's limit]: each figure is asked for apart. */
  function cloudAll(c) {
    return [['Requests to the server', c.requests, fmt, true], ['Database writes', c.rowsWritten, fmt, true], ['Database reads', c.rowsRead, fmt, true], ['File storage', c.files, size, false]];
  }
  /** What Cloudflare gave. */
  function cloudUse(c) { return cloudAll(c).filter(function (u) { return u[1].missing === undefined; }); }
  /** Which limits nobody watches now, or ''. */
  function cloudBlind(c) {
    var lost = cloudAll(c).filter(function (u) { return u[1].missing !== undefined; });
    return lost.length ? 'Not watched now: ' + andList(lost.map(function (u) { return u[0].toLowerCase(); })) + '. ' + cloudWhy(lost[0][1].missing) + '.' : '';
  }
  function cloudShare(u) { return u[1].limit ? u[1].used / u[1].limit : 0; }
  function percent(x) { return x > 0 && x < 0.01 ? '<1%' : Math.floor(100 * x) + '%'; }
  function cloudRows(c) {
    if (c.state === 'off') {
      return el('div', { class: 'item' }, el('p', { class: 'row none' }, 'Not set up, so nobody watches the free limits. The server needs ' + andList(c.missing) + '.'));
    }
    if (c.state !== 'ok') return failRow('No figures now: ' + cloudWhy(c.why) + '.', [CLOUD]);
    return [cloudAll(c).map(function (u) {
      if (u[1].missing !== undefined) return plain(u[0], cloudWhy(u[1].missing), cell('–', 'mut'));
      var x = cloudShare(u);
      // The plan's 10 GB are Cloudflare's decimal ones; our own sizes are binary, as everywhere here.
      var of = u[3] ? u[2](u[1].used) + ' of ' + u[2](u[1].limit) : size(u[1].used) + ' of ' + fmt(u[1].limit / 1e9) + ' GB';
      return plain(u[0], of, [el('span', { class: 'spark' }, meter(u[0], u[1].used, u[1].limit)), cell(percent(x), x >= WARN_SHARE ? 'warn' : '')]);
    }),
    el('div', { class: 'item' }, el('p', { class: 'row small' }, 'The whole Cloudflare account, staging too. A day ends at midnight UTC. File storage is every file Cloudflare keeps for the account. It differs from Storage in total, which is what the accounts here store: their synced items are in the database, not in files.'))];
  }

  registerView('numbers', {
    title: 'Numbers',
    render: numbersView,
    poll: function () { return opened === 'online' && NUM.online === '24h' ? [STATS, onlinePath('24h')] : [STATS]; },
    prefix: function () { return NUM.range === '30d' ? '' : NUM.range; },
    take: function (item) {
      var p = item.split('/'), daily = RANGES.slice(1).some(function (r) { return r[0] === p[0]; });
      NUM.range = daily ? p.shift() : '30d';
      return p.join('/');
    },
  });
`;
