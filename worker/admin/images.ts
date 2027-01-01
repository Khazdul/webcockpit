// The admin page's Images (stage 80 part E, stage 81 part F, ADR 0177;
// beside Reports since stage 105, A20): a character looked up in the
// directory of shared looks with its picture, its removal and its blocks,
// and the blocked images with their unblock.

export const IMAGES_JS = String.raw`
  // --- Images ---
  var BLOCKS_PATH = '/api/admin/look-blocks';
  /** typed: the field; name: the character looked up, '' for none. */
  var LOOK = { typed: '', name: '', error: '' };
  function lookPath(name) { return '/api/admin/look/' + encodeURIComponent(name); }

  function imagesView(main) {
    add(main, [
      head('Images', { sub: 'reports' }),
      el('p', { class: 'lead' }, 'What players’ clients share of their characters: race, sex and a picture. A block keeps a picture from being shown again.'),
      lookUp(),
      part([BLOCKS_PATH], function (d) {
        return list('Blocked', null, d.blocks.length ? d.blocks.map(blockRow) : none('Nothing is blocked.'), 'wrap');
      }, { frame: function (x) { return list('Blocked', null, x); } }),
    ]);
  }

  function lookUp() {
    var input = el('input', { type: 'search', class: 'search', name: 'look', maxlength: 20, placeholder: 'A character’s name', 'aria-label': 'A character’s name', autocomplete: 'off', spellcheck: 'false', 'data-k': 'look', oninput: function () { LOOK.typed = input.value; } });
    input.value = LOOK.typed;
    var out = el('div');
    function draw() {
      out.replaceChildren();
      add(out, LOOK.error ? el('p', { class: 'row warn', role: 'alert' }, LOOK.error) : LOOK.name ? found(LOOK.name) : null);
    }
    var form = el('form', { class: 'row look-up', onsubmit: function (e) {
      e.preventDefault();
      var name = input.value.trim(), good = /^\p{L}{2,20}$/u.test(name);
      LOOK.error = good ? '' : 'A character’s name is 2 to 20 letters.';
      LOOK.name = good ? name : '';
      if (good) entry(lookPath(name)).at = 0;
      draw();
    } }, input, el('button', { type: 'submit', class: 'btn', 'data-k': 'look-go' }, 'Look up'),
    part([BLOCKS_PATH], function (b) { return b.v && typeof b.v.directory === 'number' ? el('span', { class: 'd' }, plural(b.v.directory, 'character') + ' in the directory') : null; }, { soft: true }));
    draw();
    return list('Look up a character', null, [el('div', { class: 'item' }, form), out]);
  }

  function found(name) {
    return part([lookPath(name)], function (e) {
      if (e.err && e.err.status === 404) return el('p', { class: 'row none', role: 'status' }, 'Nothing is shared for that name.');
      if (e.err) return failRow('Could not read it: ' + e.err.message + '.', [lookPath(name)]);
      if (!e.v) return el('p', { class: 'row none' }, 'Loading…');
      var r = e.v;
      var pic = r.image ? el('img', { src: '/api/admin/look-img/' + encodeURIComponent(r.image), alt: 'The picture ' + r.name + ' shares', width: 96, height: 96 }) : null;
      return el('div', { class: 'item' }, el('div', { class: 'body look' }, pic, el('div', null,
        facts([
          ['Name', capital(r.name)],
          ['Shared', [r.race || 'race not known', r.subrace, r.sex || 'sex not known', r.token && 'library picture ' + r.token].filter(Boolean).join(', ')],
          ['Own picture', r.image ? 'Yes' : r.imagesBlocked ? 'None: this player’s pictures are blocked' : 'None'],
          ['Updated', when(r.updated, 'full')],
        ]),
        el('div', { class: 'acts' },
          r.image && button('Block the picture', function () { lookAction(r, 'image'); }, '', 'look:image'),
          !r.imagesBlocked && button('Block all of the player’s', function () { lookAction(r, 'owner'); }, '', 'look:owner', 'Block every picture of this player'),
          button('Remove', function () { lookAction(r, 'remove'); }, 'is-danger quiet far', 'look:remove', 'Remove ' + capital(r.name) + ' from the directory')))));
    }, { soft: true });
  }

  function lookAction(r, what) {
    var name = capital(r.name), late = ' Players who have already loaded it may see it for up to a day.';
    var o = {
      remove: {
        title: 'Remove ' + name + ' from the directory?', ok: 'Remove', done: 'Removed ' + name + ' from the directory.',
        text: 'The entry goes now. The next client to report this name takes it. If the wrong player takes it back, remove it again when the right one is playing.',
        run: function (note) { return write('DELETE', lookPath(r.name), withNote({}, note)); },
      },
      image: {
        title: 'Block the picture of ' + name + '?', ok: 'Block', done: 'Blocked the picture of ' + name + '.',
        text: 'It is deleted now, for every character that shows it, and the same picture is refused if it is sent again. The player still sees it on their own device.' + late,
        run: function (note) { return write('POST', BLOCKS_PATH, withNote({ kind: 'image', name: r.name }, note)); },
      },
      owner: {
        title: 'Block every picture of the player behind ' + name + '?', ok: 'Block all', done: 'Blocked every picture of the player behind ' + name + '.',
        text: 'Every picture this player shares is deleted now, for all their characters, and those they send later are refused. Race, sex and library pictures are still shared.' + late,
        run: function (note) { return write('POST', BLOCKS_PATH, withNote({ kind: 'owner', name: r.name }, note)); },
      },
    }[what];
    ask({ title: o.title, body: [o.text], ok: o.ok, danger: what === 'remove', done: o.done, run: o.run });
  }

  function blockRow(k) {
    var all = k.kind === 'owner', name = k.name ? capital(k.name) : 'Picture ' + k.id;
    return plain(name, detail('', all ? 'Every picture of the player' : 'One picture', ', since ', when(k.created, 'day'), k.note ? '. Note: ' + k.note : ''), button('Unblock', function () {
      ask({
        title: all ? 'Unblock the pictures of the player behind ' + name + '?' : k.name ? 'Unblock the picture of ' + name + '?' : 'Unblock this picture?',
        body: [all ? 'The player’s client can send their pictures again. They show from its next session.' : 'The player’s client can send it again. It shows from its next session.'],
        ok: 'Unblock',
        done: 'Unblocked ' + (all ? 'the pictures of the player behind ' : k.name ? 'the picture of ' : '') + name + '.',
        run: function (note) { return write('DELETE', BLOCKS_PATH + '/' + encodeURIComponent(k.kind) + '/' + encodeURIComponent(k.id), withNote({}, note)); },
      });
    }, '', 'unblock:' + k.kind + ':' + k.id, 'Unblock ' + name));
  }

  registerView('images', { title: 'Images', render: imagesView });
`;
