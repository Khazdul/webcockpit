// The admin page's limits (stage 66, ADR 0157; stage 105, ADR 0209): the
// defaults for every account (the Limits page) and one account's own
// (accounts.ts) share one editor. The names and what a player meets come
// from shared/cloud/admin-texts.ts. Shown and typed in human units, read
// back to whole numbers, and checked against 0 … 20 × the built-in value
// before anything is sent.
//
// Byte limits are binary (50 MB = 50 × 1 048 576 bytes), as the Worker's
// defaults are, and shown exactly (shell.ts `exactSize`); a bare number in
// a byte field means MB; B, KB, MB and GB are understood.
import { LIMIT_GROUPS, LIMIT_TEXTS, LIMITS_NOTE } from '../../shared/cloud/admin-texts.ts';
import { type AccountLimits, COMMENTS_PER_RUN, LOOK_NAMES_PER_OWNER, REPORTS_PER_DAY, REPORTS_TO_HIDE } from '../../shared/cloud/api.ts';

/** n: a count, b: bytes. A new limit without its kind does not compile. */
const KINDS: Record<keyof AccountLimits, 'n' | 'b'> = {
  items: 'n', itemBytes: 'b', itemMaxBytes: 'b', runBytes: 'b', runMaxBytes: 'b', payloadMaxBytes: 'b', sharedRuns: 'n',
  commentsPerHour: 'n', votesPerHour: 'n', notesPerDay: 'n', listingsPerDay: 'n', lookImages: 'n', lookImageMaxBytes: 'b', lookBytes: 'b',
};
/** The field of `AdminAccountRow` that says how much of it is used. */
const USES: Partial<Record<keyof AccountLimits, string>> = { items: 'items', itemBytes: 'itemBytes', runBytes: 'runBytes', sharedRuns: 'pubs', lookImages: 'lookImages', lookBytes: 'lookBytes' };
const LIMITS = (Object.keys(LIMIT_TEXTS) as (keyof AccountLimits)[]).map((key) => ({ key, ...LIMIT_TEXTS[key], kind: KINDS[key], use: USES[key] ?? null }));
/** What cannot be changed here, so that nobody looks for it (A37). */
const FIXED = [
  ['Reports that hide a thing', `From different accounts, each at least 7 days old and not suspended.`, REPORTS_TO_HIDE],
  ['Reports a day', 'For each account. A day is a UTC day.', REPORTS_PER_DAY],
  ['Comments on one log', 'The log takes no more comments.', COMMENTS_PER_RUN],
  ['Characters a player has in the directory', 'The player’s client shares no more names.', LOOK_NAMES_PER_OWNER],
];

export const LIMITS_JS = String.raw`
  // --- Limits: the fields, reading and checking ---
  var LIMITS = ${JSON.stringify(LIMITS)};
  var LIMIT_GROUPS = ${JSON.stringify(LIMIT_GROUPS)};
  var LIMITS_NOTE = ${JSON.stringify(LIMITS_NOTE)};
  var FIXED = ${JSON.stringify(FIXED)};
  var LIMIT_MAX = 20;
  var UNITS = { b: 1, kb: KIB, mb: MIB, gb: GIB };
  var LIMITS_PATH = '/api/admin/limits';
  var SIZES_HELP = 'Sizes as 200 MB or 512 KB; a number alone is MB. 0 allows none, and 20 times the built-in value is the most.';

  /** A limit's value in its unit, exactly: '2,000', '50 MB', '1,000 B'. parseLimit reads it back to the same number. */
  function limitText(kind, v) {
    if (typeof v !== 'number') return '';
    return kind === 'b' ? exactSize(v) : fmt(v);
  }
  /** What an account uses, rounded for reading. */
  function useText(kind, v) { return kind === 'b' ? size(v) : fmt(v); }
  /** Typed text → {value} or {error}; '' → {value: null}. */
  function parseLimit(kind, text) {
    var s = String(text).replace(/[\s,_]/g, '').toLowerCase();
    if (s === '') return { value: null };
    var m = /^(\d+(?:\.\d+)?)(b|kb|mb|gb)?$/.exec(s);
    if (!m || (kind !== 'b' && m[2])) return { error: kind === 'b' ? 'write a size such as 200 MB' : 'write a whole number' };
    var n = Number(m[1]) * (kind === 'b' ? UNITS[m[2] || 'mb'] : 1);
    if (kind !== 'b' && n !== Math.floor(n)) return { error: 'write a whole number' };
    return { value: Math.round(n) };
  }
  /** '50 MB → 200 MB' for every field whose value changes: [name and change]. */
  function limitChanges(before, after) {
    return LIMITS.filter(function (l) { return before[l.key] !== after[l.key]; }).map(function (l) {
      return l.name + ': ' + limitText(l.kind, before[l.key]) + ' → ' + limitText(l.kind, after[l.key]) + (after[l.key] === 0 ? ' (none allowed)' : '');
    });
  }
  function changeList(lines) { return el('ul', { class: 'changes' }, lines.map(function (t) { return el('li', null, t); })); }

  /** What is typed and not saved: for '' (the defaults) and for each account, so that no refresh takes it. */
  var drafts = Object.create(null);

  /**
   * The editor of a set of limits. o: {scope, now: what holds, base: what an
   * emptied field goes back to, builtIn, save(after)}. → {field(limit), bar}.
   */
  function limitEditor(o) {
    var draft = drafts[o.scope] || (drafts[o.scope] = Object.create(null));
    var fields = Object.create(null);
    var text = el('p', { class: 'save-t', role: 'alert' });
    var bar = el('div', { class: 'save' }, text,
      button('Undo', function () {
        delete drafts[o.scope];
        redrawAll();
      }, '', 'undo:' + o.scope),
      button('Save…', save, 'is-primary', 'save:' + o.scope));

    function valueOf(l, r) { return r.value === null ? o.base[l.key] : r.value; }
    /** Whether the typed text says anything else than what holds. */
    function changed(l) {
      if (!(l.key in draft)) return false;
      var r = parseLimit(l.kind, draft[l.key]);
      return !!r.error || valueOf(l, r) !== o.now[l.key];
    }
    function tell() {
      var n = 0;
      LIMITS.forEach(function (l) {
        var c = changed(l);
        if (c) n++;
        if (fields[l.key]) fields[l.key].classList.toggle('is-changed', c);
      });
      bar.hidden = !n;
      text.className = 'save-t';
      text.textContent = plural(n, 'change') + ' not saved';
    }
    function field(l) {
      var i = el('input', { type: 'text', name: l.key, class: 'lim', 'aria-label': l.name, autocomplete: 'off', spellcheck: 'false', placeholder: limitText(l.kind, o.base[l.key]), 'data-k': 'limit:' + o.scope + ':' + l.key, oninput: function () {
        draft[l.key] = i.value;
        i.removeAttribute('aria-invalid');
        tell();
      } });
      i.value = l.key in draft ? draft[l.key] : limitText(l.kind, o.now[l.key]);
      fields[l.key] = i;
      return i;
    }
    function save() {
      var after = {}, errors = [], first = null;
      LIMITS.forEach(function (l) {
        after[l.key] = o.now[l.key];
        if (!changed(l)) return;
        var r = parseLimit(l.kind, draft[l.key]), max = LIMIT_MAX * o.builtIn[l.key];
        var bad = r.error || (r.value !== null && r.value > max ? 'at most ' + limitText(l.kind, max) + ', 20 times the built-in ' + limitText(l.kind, o.builtIn[l.key]) : '');
        if (!bad) { after[l.key] = valueOf(l, r); return; }
        errors.push(l.name + ': ' + bad + '.');
        fields[l.key].setAttribute('aria-invalid', 'true');
        first = first || fields[l.key];
      });
      if (errors.length) {
        text.className = 'save-t warn';
        text.textContent = errors.join(' ');
        first.focus();
        return;
      }
      o.save(after);
    }
    return { field: field, bar: bar, ready: tell };
  }
  /** The fields of after that are not as in base: what is stored. */
  function unlike(after, base) {
    var out = {};
    LIMITS.forEach(function (l) { if (after[l.key] !== base[l.key]) out[l.key] = after[l.key]; });
    return out;
  }

  // --- The defaults ---
  function limitsView(main) {
    add(main, [
      head('Limits', { sub: 'features' }),
      el('p', { class: 'lead' }, LIMITS_NOTE + ' ' + SIZES_HELP),
      part([LIMITS_PATH], function (lim) {
        var e = limitEditor({ scope: '', now: lim.defaults, base: lim.builtIn, builtIn: lim.builtIn, save: function (after) {
          var own = unlike(after, lim.builtIn);
          ask({
            title: 'Change the default limits?',
            body: ['For every account without a limit of its own:', changeList(limitChanges(lim.defaults, after)), 'Nothing stored is deleted. A lower limit refuses what would grow past it.'],
            ok: 'Save',
            done: 'The default limits are saved.',
            after: function () { delete drafts['']; redrawAll(); },
            run: function (note) { return write('PUT', LIMITS_PATH, withNote({ defaults: isEmpty(own) ? null : own }, note)); },
          });
        } });
        var out = LIMIT_GROUPS.map(function (g) {
          return list(g, null, LIMITS.filter(function (l) { return l.group === g; }).map(function (l) {
            var own = lim.defaults[l.key] !== lim.builtIn[l.key];
            return plain(l.name, l.help, [own && el('span', { class: 'def' }, 'Built in: ' + limitText(l.kind, lim.builtIn[l.key])), e.field(l)]);
          }), 'wrap');
        });
        e.ready();
        var other = limitChanges(lim.defaults, lim.builtIn);
        return [out, e.bar,
          other.length > 0 && el('div', { class: 'acts' }, button('Back to the built-in limits', function () {
            ask({
              title: 'Back to the built-in limits?',
              body: ['Every default goes back to what is built in:', changeList(other)],
              ok: 'Back to built in',
              done: 'The default limits are the built-in ones again.',
              after: function () { delete drafts['']; redrawAll(); },
              run: function (note) { return write('PUT', LIMITS_PATH, withNote({ defaults: null }, note)); },
            });
          }, '', 'limits-reset')),
          list('Fixed, changed only by a release', null, FIXED.map(function (f) { return plain(f[0], f[1], cell(fmt(f[2]))); }), 'wrap')];
      }, { frame: function (x) { return list('', null, x); } }),
    ]);
  }
  registerView('limits', { title: 'Limits', render: limitsView });
`;
