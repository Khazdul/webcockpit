// The admin page's Features (the server flags, stage 59; stage 105, ADR
// 0209): each with its name, one line, a switch and an info box that says
// what it does on and off. Every word of it is shared/cloud/admin-texts.ts.
// Turning off one that players notice (risk 1 or 2) asks first.
import { FLAG_GROUPS, FLAG_TEXTS, FLAGS_NOTE } from '../../shared/cloud/admin-texts.ts';

export const FEATURES_JS = String.raw`
  // --- Features ---
  var FLAG_TEXTS = ${JSON.stringify(FLAG_TEXTS)};
  var FLAG_GROUPS = ${JSON.stringify(FLAG_GROUPS)};
  var FLAGS_NOTE = ${JSON.stringify(FLAGS_NOTE)};

  /** The flags of an answer, in the order of the texts. */
  function flagNames(s) { return Object.keys(FLAG_TEXTS).filter(function (k) { return has(s.flags, k); }); }
  /** What a flag needs and is off: it has no effect then. */
  function missingNeeds(k, s) { return FLAG_TEXTS[k].needs.filter(function (n) { return has(s.flags, n) && !s.flags[n].value; }); }
  function flagName(k) { return has(FLAG_TEXTS, k) ? FLAG_TEXTS[k].name : k; }
  /** 'Share links is', 'Accounts and Sync are' (off). */
  function needWords(names) { return andList(names.map(flagName)) + (names.length > 1 ? ' are' : ' is'); }
  /** What being on without what it needs comes to: nothing, or only nothing a player sees. */
  function idleWords(k) { return FLAG_TEXTS[k].unseen ? 'Not shown' : 'No effect'; }
  function onOff(v) { return v ? 'on' : 'off'; }
  function onWords(s) {
    var n = flagNames(s);
    return fmt(n.filter(function (k) { return s.flags[k].value; }).length) + ' of ' + fmt(n.length) + ' on';
  }

  function flagInfo(k, f, s) {
    var t = FLAG_TEXTS[k], off = missingNeeds(k, s);
    var own = f.override !== null && f.override !== undefined;
    function row(name, text, cls) { return text && el('div', { class: 'fi-row ' + (cls || '') }, el('dt', null, name), el('dd', null, text)); }
    var part_ = t.partly && has(s.flags, t.partly.flag) ? t.partly : null;
    return el('div', { class: 'fi' },
      el('h3', null, t.name),
      el('dl', null,
        row('On', t.on, f.value ? 'is-now' : ''), row('Off', t.off, f.value ? '' : 'is-now'),
        row('Stored data', t.stored), row('Turned on again', t.back), row('Watch out', t.danger, 'is-danger'),
        t.needs.length > 0 && row('Needs', andList(t.needs.map(flagName)) + '.' + (off.length ? ' ' + needWords(off) + ' off now, so ' + (t.unseen || 'this has no effect') + '.' : '')),
        part_ && row(t.needs.length ? 'And partly' : 'Partly needs', flagName(part_.flag) + '. ' + part_.what + (s.flags[part_.flag].value ? '' : ' It is off now.'))),
      el('div', { class: 'fi-foot' },
        el('p', null, !own ? 'Follows the built-in default, ' + onOff(f.default) + '. ' : f.value === f.default ? 'Set by you to ' + onOff(f.value) + ', the same as the default now. ' : 'Set by you. The built-in default is ' + onOff(f.default) + '. ',
          f.changed ? ['Changed ', when(f.changed, 'full'), '. '] : '', 'Its name in the log is ' + k + '.'),
        own && button('Follow the default', function () { followDefault(k, f); }, '', 'default:' + k)));
  }
  function flagInfoButton(k, s) {
    return info(k, 'What ' + FLAG_TEXTS[k].name + ' does', function () {
      var now = entry(STATS).v || s;
      return flagInfo(k, now.flags[k], now);
    });
  }
  function flagSwitch(k, s) {
    var f = s.flags[k];
    return el('button', { type: 'button', role: 'switch', class: 'switch' + (f.value ? ' is-on' : ''), 'aria-checked': String(f.value), 'aria-label': FLAG_TEXTS[k].name, 'data-k': 'switch:' + k, onclick: function (e) {
      setFlag(k, f, !f.value, e.currentTarget, function () { return write('PUT', '/api/admin/flags/' + encodeURIComponent(k), { value: !f.value }); }, ' is ' + onOff(!f.value) + '.');
    } }, el('i'));
  }
  function followDefault(k, f) {
    closePop(true);
    setFlag(k, f, f.default, byKey('switch:' + k), function () { return write('DELETE', '/api/admin/flags/' + encodeURIComponent(k), {}); }, ' follows the default, ' + onOff(f.default) + '.');
  }
  /** Sets a flag; on its way off it asks first when players notice. */
  function setFlag(k, f, to, b, send, done) {
    var t = FLAG_TEXTS[k];
    function idle() {
      // On, and still without effect: said at once.
      var s = entry(STATS).v, off = s && to ? missingNeeds(k, s) : [];
      return off.length ? (t.unseen ? ' It is not shown while ' : ' It has no effect while ') + needWords(off) + ' off.' : '';
    }
    function took(answer) {
      var s = entry(STATS).v;
      if (s && answer && typeof answer.value === 'boolean') s.flags[k] = answer;
      redraw(live().filter(function (p) { return p.paths().indexOf(STATS) >= 0; }));
    }
    if (f.value && !to && t.risk) {
      ask({ title: 'Turn off ' + t.name + '?', body: [t.off, t.danger && el('p', { class: 'warn' }, t.danger), 'Stored data: ' + t.stored].filter(Boolean), ok: 'Turn off', danger: t.risk === 2, noNote: true, done: t.name + done, run: function () { return send().then(took); } });
      return;
    }
    if (b) { b.disabled = true; b.setAttribute('aria-busy', 'true'); }
    send().then(function (answer) {
      say(t.name + done + idle());
      if (b) b.disabled = false;
      took(answer);
      refresh();
    }, function (e) {
      if (b) { b.disabled = false; b.removeAttribute('aria-busy'); }
      say('Could not switch ' + t.name + ': ' + e.message + '.', true);
    });
  }

  /** A flag on the board: its name, a dot when it is not the default, the info box and the switch. */
  function flagLine(k, s) {
    var f = s.flags[k], not = 'Default is ' + onOff(f.default);
    return el('div', { class: 'fl' }, el('span', { class: 't', title: FLAG_TEXTS[k].name }, FLAG_TEXTS[k].name),
      f.value !== f.default && el('span', { class: 'dot', title: not }, sr(not)),
      f.value && missingNeeds(k, s).length > 0 && el('span', { class: 'warn' }, idleWords(k)),
      flagInfoButton(k, s), flagSwitch(k, s));
  }

  function featuresView(main) {
    add(main, [
      head('Features', { sub: 'features' }),
      el('p', { class: 'lead' }, FLAGS_NOTE),
      part([STATS], function (s) {
        return FLAG_GROUPS.map(function (g) {
          var names = flagNames(s).filter(function (k) { return FLAG_TEXTS[k].group === g; });
          return names.length > 0 && list(g, null, names.map(function (k) {
            var f = s.flags[k], t = FLAG_TEXTS[k], off = f.value ? missingNeeds(k, s) : [], not = f.value !== f.default && 'Default is ' + onOff(f.default);
            return plain([el('span', { class: 't' }, t.name), flagInfoButton(k, s)],
              detail(off.length ? 'warn' : '', off.length ? idleWords(k) + ' while ' + needWords(off) + ' off' : t.line, not && el('span', { class: 'phone mut' }, '. ' + not)),
              [not && el('span', { class: 'def desk' }, not), flagSwitch(k, s)], 'feat');
          }));
        });
      }, { frame: function (x) { return list('', null, x); } }),
    ]);
  }
  registerView('features', { title: 'Features', render: featuresView });
`;
