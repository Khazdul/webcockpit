// The admin page's Reports and Hidden (stage 64 C3, stage 65 C4; a page of
// rows since stage 105, ADR 0209). Reports holds what waits for a decision;
// Hidden (A1) everything that is hidden, so that nothing hidden is lost.
// The confirmations' words are the audit's (A1, A6, A11, A13).
import { REPORTS_TO_HIDE } from '../../shared/cloud/api.ts';

/** The most items the queue holds (`QUEUE_MAX` in worker/moderation.ts; a test compares). */
export const QUEUE_SHOWN = 200;

export const REPORTS_JS = String.raw`
  // --- Reports ---
  var REPORTS_PATH = '/api/admin/reports';
  var HIDDEN_PATH = '/api/admin/hidden';
  var QUEUE_SHOWN = ${QUEUE_SHOWN};
  var TO_HIDE = ${REPORTS_TO_HIDE};
  var REASONS = [
    ['harassment', 'Harassment'],
    ['real_life', 'Real-life information about someone'],
    ['rules', 'Breaks MUME’s rules'],
    ['other', 'Other'],
  ];
  var KINDS = { run: ['Log', 'log', 'pub'], comment: ['Comment', 'comment', 'comment'], note: ['Note', 'note', 'note'] };
  function kindOf(it) { return has(KINDS, it.kind) ? it.kind : 'run'; }
  function thing(it) {
    var k = kindOf(it);
    return k === 'run' ? 'Log ' + quoted(it.title || 'without a title') : k === 'comment' ? 'Comment on ' + quoted(it.title || 'a log without a title') : 'Note on Random Runes';
  }
  /** Its name inside a sentence: the log “Orc raid”, the comment on “Orc raid”. */
  function theThing(it) { var t = thing(it); return (kindOf(it) === 'run' ? '' : 'the ') + (kindOf(it) === 'run' ? quoted(it.title || 'a log without a title') : t.charAt(0).toLowerCase() + t.slice(1)); }
  /** The queue's length in words; at its cap there may be more (A37). */
  function countWords(n) { return n >= QUEUE_SHOWN ? fmt(QUEUE_SHOWN) + ' or more' : fmt(n); }
  function whyHidden(it) {
    return it.hiddenReason === 'reports' ? 'Hidden after ' + TO_HIDE + ' reports' : it.hiddenReason === 'admin' ? 'Hidden by you' : 'Hidden';
  }
  function reasonsOf(it) {
    return REASONS.map(function (r) { return [r[1], Number((it.reasons || {})[r[0]] || 0)]; }).filter(function (r) { return r[1] > 0; });
  }
  function openCount(it) {
    return typeof it.openReports === 'number' ? it.openReports : reasonsOf(it).reduce(function (n, r) { return n + r[1]; }, 0);
  }

  /** Who wrote it, with the way to the account and to its suspension. */
  function byLine(name) {
    if (!name) return 'An account that is gone';
    // Whether it is suspended already: from the account itself, and silent when that cannot be read.
    return part([accountPath(name)], function (a) {
      var sus = a.v && a.v.account.state === 'suspended';
      return [accountLink(name), sus && el('span', { class: 'warn' }, ' Suspended'), ' ',
        linkish(sus ? 'Restore the account' : 'Suspend', function () { accountAction(name, sus ? 'restore' : 'suspend'); }, 'suspend:' + name, (sus ? 'Restore ' : 'Suspend ') + name)];
    }, { soft: true });
  }
  /** What is known of a log: its character, when it was published, its size and views, and the way to watch it. */
  function aboutLog(id) {
    return part(['/api/admin/pub/' + encodeURIComponent(id)], function (m) {
      var v = m.v;
      return [v && [v.character ? v.character + (typeof v.level === 'number' ? ' (level ' + v.level + ')' : '') + ', published ' : 'Published ', when(v.created, 'day'), ', ' + size(v.bytes) + ', ' + plural(v.views, 'view') + '. '], watchLink(id, 'Watch it')];
    }, { soft: true });
  }
  function factsOf(it) {
    var k = kindOf(it);
    return [
      it.content && ['The ' + KINDS[k][1], el('span', { class: 'quote' }, it.content)],
      it.text && ['A reporter wrote', el('span', { class: 'quote' }, quoted(it.text))],
      ['By', byLine(it.sender)],
      k === 'run' ? ['About it', aboutLog(it.target)] : k === 'comment' && it.pub ? ['The log', watchLink(it.pub, 'Watch it')] : null,
    ];
  }
  function actions(it) {
    var name = thing(it), hidden = it.state === 'hidden' || it.hiddenAt !== undefined;
    function act(what, text, cls) { return button(text, function () { itemAction(it, what); }, cls, 'act:' + what + ':' + it.target, text + ': ' + name); }
    return el('div', { class: 'acts' },
      hidden ? act('restore', 'Show again') : act('hide', 'Hide'),
      openCount(it) > 0 && act('dismiss', 'Dismiss reports'),
      act('delete', 'Delete', 'is-danger quiet far'));
  }
  /** prefix: the key's on the overview. */
  function reportRow(it, prefix) {
    var rs = reasonsOf(it), hidden = it.state === 'hidden';
    var more = detail('', hidden ? whyHidden(it) : 'Still shown, ' + plural(openCount(it), 'report'), el('span', { class: 'phone' }, ', ', when(it.newest, 'ago')), '. ' + rs.map(function (r) { return r[0]; }).join(', ') + '.');
    return fold(prefix + kindOf(it) + '/' + it.target, thing(it), more, cell(when(it.newest, 'ago'), 'mut desk'), function () {
      return [facts([
        [rs.length > 1 ? 'Reasons' : 'Reason', rs.map(function (r) { return r[0] + (openCount(it) > 1 ? ' (' + fmt(r[1]) + ')' : ''); }).join(', ')],
        ['Reported', 'by ' + plural(it.reporters, 'account') + ', last ', when(it.newest, 'full')],
      ].concat(factsOf(it))), actions(it)];
    });
  }

  /** The address names something that is not in the list: said, instead of a page that looks as if nothing was asked for. */
  function notListed(items, text) {
    return opened && !items.some(function (it) { return kindOf(it) + '/' + it.target === opened; }) && el('p', { class: 'note', role: 'status' }, text);
  }

  function reportsView(main) {
    add(main, [
      head('Reports', { sub: 'reports' }),
      el('p', { class: 'lead' }, capital(['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][TO_HIDE] || fmt(TO_HIDE)) + ' reports from different accounts, each at least 7 days old, hide a thing until you decide.'),
      part([REPORTS_PATH], function (d) {
        return [
          d.items.length >= QUEUE_SHOWN && el('p', { class: 'note' }, 'Only ' + fmt(QUEUE_SHOWN) + ' are listed, those that most accounts reported first. The others follow as you decide.'),
          notListed(d.items, ['What this address points at is not among the open reports. It may be decided already: see ', link('#hidden', '', 'Hidden'), ' and the ', link('#log', '', 'Log'), '.']),
          list('', null, d.items.length ? d.items.map(function (it) { return reportRow(it, ''); }) : none('No open reports.'), 'reps'),
        ];
      }, { frame: function (x) { return list('', null, x); } }),
    ]);
  }
  registerView('reports', { title: 'Reports', render: reportsView });

  // --- Hidden ---
  function hiddenRow(it) {
    var why = whyHidden(it);
    return fold(kindOf(it) + '/' + it.target, thing(it), why + (it.note ? '. Note: ' + it.note : ''), cell(it.hiddenAt ? when(it.hiddenAt, 'day') : '–', 'mut', it.hiddenAt ? '' : 'It is not known when'), function () {
      return [facts([
        ['Hidden', why.replace(/^Hidden ?/, '') + (why === 'Hidden' ? '' : ', '), it.hiddenAt ? when(it.hiddenAt, 'full') : 'it is not known when'],
        it.note && ['Your note', it.note],
        it.openReports > 0 && ['Open reports', link('#reports/' + kindOf(it) + '/' + encodeURIComponent(it.target), '', fmt(it.openReports))],
      ].concat(factsOf(it), kindOf(it) === 'run' ? [] : [['Written', when(it.created, 'full')]])), actions(it)];
    });
  }
  function hiddenView(main) {
    add(main, [
      head('Hidden', { sub: 'reports' }),
      el('p', { class: 'lead' }, 'A hidden log can be opened only by its sender, a hidden comment or note by nobody. You can show each again.'),
      part([HIDDEN_PATH], function (d) {
        return [
          d.total > d.items.length && el('p', { class: 'note' }, 'The ' + fmt(d.items.length) + ' hidden last, of ' + fmt(d.total) + '.'),
          notListed(d.items, ['What this address points at is not ' + (d.total > d.items.length ? 'among those listed here' : 'hidden any more') + '. The ', link('#log', '', 'Log'), ' says what was done.']),
          list('', null, d.items.length ? d.items.map(hiddenRow) : none('Nothing is hidden.'), 'reps'),
        ];
      }, { frame: function (x) { return list('', null, x); } }),
    ]);
  }
  registerView('hidden', { title: 'Hidden', render: hiddenView });

  // --- The actions, each asked first ---
  function itemAction(it, what) {
    var k = kindOf(it), run = k === 'run', hidden = it.state === 'hidden' || it.hiddenAt !== undefined, n = openCount(it), name = theThing(it);
    var later = 'New reports reach you but no longer hide it.';
    function count(dir) { return k === 'comment' ? ' The log’s number of comments goes ' + dir + ' by one.' : ''; }
    var o = {
      hide: {
        title: 'Hide ' + name + '?', ok: 'Hide', done: 'Hid ' + name + '. It is under Hidden now.',
        text: run ? 'Nobody but its sender can watch it; its link says it is hidden. It leaves the Hall of Fame and its Discord post is removed. It moves to Hidden, where you can show it again.'
          : 'It disappears for everyone, its writer too. It moves to Hidden, where you can show it again.' + count('down'),
      },
      restore: {
        title: 'Show ' + name + ' again?', ok: 'Show again', done: capital(name) + ' is shown again.',
        text: (run ? 'Everyone can watch it again. It returns to the Hall of Fame if it was listed, and may be posted to Discord again. ' : 'Everyone can see it again. ') + later + count('up'),
      },
      dismiss: {
        title: 'Dismiss the reports on ' + name + '?', ok: 'Dismiss reports', done: 'Dismissed the reports on ' + name + '.',
        text: (hidden ? 'It stays hidden, and you find it under Hidden. ' : 'It stays as it is. ') + later,
      },
      delete: {
        title: 'Delete ' + name + '?', ok: 'Delete', done: 'Deleted ' + name + '.',
        text: run ? 'The log, its votes, comments and preview are deleted, and its Discord post. Its link says it was removed. This cannot be undone.'
          : 'The ' + KINDS[k][1] + ' is deleted, and no text is kept.' + (hidden ? '' : count('down')) + ' This cannot be undone.',
      },
    }[what];
    ask({
      title: o.title,
      body: [!run && it.content && el('p', { class: 'quote' }, it.content), o.text, n > 0 && (n === 1 ? 'Its open report is' : 'Its ' + fmt(n) + ' open reports are') + ' marked as handled.'].filter(Boolean),
      typed: run && what === 'delete' ? it.target : null,
      typedLabel: 'Type ' + it.target + ' to confirm',
      ok: o.ok,
      danger: what === 'delete',
      done: o.done,
      after: leaveRow,
      run: function (note) { return write('POST', '/api/admin/' + KINDS[k][2] + '/' + encodeURIComponent(it.target), withNote({ action: what }, note)); },
    });
  }
`;
