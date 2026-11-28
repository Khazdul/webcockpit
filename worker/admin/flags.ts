// The admin page's "Flags and limits" view (stage 66, ADR 0157; the
// owner's pick 4b): today's flags and their switches (stage 59), and the
// default limits for every account, edited without a release. An account
// with a limit of its own keeps it. Stage 80 part E: the directory of
// shared looks (its rows' count, a row by name and its removal). Stage 81
// part F (ADR 0177): the row's shared image, its blocks and the list of
// blocked images with their unblock.

export const FLAGS_CSS = `.flags { width: auto; min-width: 28em; }
.flags-sec, .defaults-sec { margin-bottom: 24px; }
@media (max-width: 900px) { .flags { min-width: 0; width: 100%; } }
.looks-sec, .blocks-sec { margin-bottom: 24px; }
.look-img { display: flex; align-items: center; gap: 12px; margin: 8px 0; }
.look-img img { width: 96px; height: 96px; border-radius: 50%; object-fit: cover; background: var(--track); }
`;

export const FLAGS_JS = String.raw`
  // --- Flags and limits ---

  function renderFlagsView(root) {
    var head = el('div', null, 'vhead');
    head.append(el('h2', 'Flags and limits'), reloadButton());
    root.append(head);

    var fsec = el('section', null, 'card flags-sec');
    fsec.append(el('h3', 'Flags'));
    var fmsg = el('p', '', 'err');
    fmsg.setAttribute('role', 'alert');
    var ft = el('table', null, 'flags');
    ft.id = 'flags';
    var fhr = el('tr');
    ['Flag', 'Now', 'Default', ''].forEach(function (h) { fhr.append(el('th', h)); });
    var fthead = el('thead');
    fthead.append(fhr);
    var ftbody = el('tbody');
    ft.append(fthead, ftbody);
    fsec.append(ft, fmsg, el('p', 'A switch takes effect within 30 seconds and goes to the admin log.', 'muted small'));

    var dsec = el('section', null, 'card defaults-sec');
    dsec.append(el('h3', 'Default limits for every account'), el('p', 'An account with a limit of its own keeps it. A changed default reaches every other account within a minute; nothing stored is removed.', 'muted small'));
    var dbody = el('div');
    dbody.append(el('p', 'Loading…', 'muted'));
    dsec.append(dbody);
    var lsec = el('section', null, 'card looks-sec');
    lsec.append(el('h3', 'Shared looks'));
    var lcount = el('p', '…', 'muted');
    lcount.id = 'looks-count';
    var lname = el('input');
    lname.type = 'text';
    lname.id = 'look-name';
    lname.maxLength = 20;
    lname.setAttribute('aria-label', 'Character name');
    lname.placeholder = 'Character name';
    var lout = el('div');
    var lmsg = el('p', '', 'err');
    lmsg.setAttribute('role', 'alert');
    var lfind = button('Look up', '', function () {
      lmsg.textContent = '';
      lout.replaceChildren();
      var name = lname.value.trim();
      if (!/^[A-Za-z]{2,20}$/.test(name)) {
        lmsg.textContent = 'A character name is 2 to 20 letters.';
        return;
      }
      api('/api/admin/look/' + encodeURIComponent(name)).then(function (r) {
        var line = [r.race || 'race unknown', r.subrace || '', r.sex || 'sex unknown', r.token ? 'token ' + r.token : 'no token'].filter(Boolean).join(' · ');
        var rm = button('Remove', 'danger', function () {
          confirmModal({
            title: 'Remove ' + r.name + ' from the directory?',
            body: [el('p', 'The row goes now. The player’s client reports again when it next plays, and the name is then its own.')],
            ok: 'Remove',
            done: r.name + ' removed from the directory.',
            after: rerender,
            run: function (note) { return write('DELETE', '/api/admin/look/' + encodeURIComponent(r.name), withNote({}, note)); },
          });
        });
        var row = el('p');
        row.append(el('b', r.name), document.createTextNode(' — ' + line + ' · updated ' + utc(r.updated) + ' UTC'));
        // Stage 81 part F: the shared image, and its lasting blocks.
        var img = el('div', null, 'look-img');
        img.id = 'look-image';
        if (r.image) {
          var pic = el('img');
          pic.src = '/api/admin/look-img/' + encodeURIComponent(r.image);
          pic.alt = 'The image ' + r.name + ' shares';
          pic.width = 96;
          pic.height = 96;
          img.append(pic, el('span', 'Shared image ' + r.image, 'muted small'));
        } else {
          img.append(el('span', r.imagesBlocked ? 'No shared image: this player’s images are blocked.' : 'No shared image.', 'muted small'));
        }
        var acts = el('div', null, 'acts');
        if (r.image) {
          acts.append(button('Block image', 'danger', function () {
            confirmModal({
              title: 'Block the image of ' + r.name + '?',
              body: [el('p', 'The image goes now: no other player sees it as the token of any character. The same image sent again is refused, so it does not come back. The player still sees it on their own device.')],
              ok: 'Block image',
              done: 'The image of ' + r.name + ' is blocked.',
              after: rerender,
              run: function (note) { return post('/api/admin/look-blocks', withNote({ kind: 'image', name: r.name }, note)); },
            });
          }));
        }
        if (!r.imagesBlocked) {
          acts.append(button('Block all images of this player', 'danger', function () {
            confirmModal({
              title: 'Block every image of the player behind ' + r.name + '?',
              body: [el('p', 'Every image this player shares goes now, for all their characters, and any image they send later is refused. Their race, sex and library token are still shared.')],
              ok: 'Block all images',
              done: 'The images of the player behind ' + r.name + ' are blocked.',
              after: rerender,
              run: function (note) { return post('/api/admin/look-blocks', withNote({ kind: 'owner', name: r.name }, note)); },
            });
          }));
        }
        acts.append(rm);
        lout.replaceChildren(row, img, acts);
      }, function (e) {
        lmsg.textContent = /not_found|404/.test(String(e.message)) ? 'No row for that name.' : 'Could not read it: ' + e.message;
      });
    });
    var lform = el('div', null, 'acts');
    lform.append(lname, lfind);
    lsec.append(lcount, el('p', 'What a player’s client reported for a character name (race, sex, a library token, a shared image). Removal is the remedy when a stranger holds a name its player never reported; a block keeps an image from being shown again. Both go to the admin log.', 'muted small'), lform, lmsg, lout);

    // Stage 81 part F: the blocked images and their unblock.
    var bsec = el('section', null, 'card blocks-sec');
    bsec.append(el('h3', 'Blocked images'));
    var bbody = el('div');
    bbody.id = 'look-blocks';
    bbody.append(el('p', 'Loading…', 'muted'));
    bsec.append(el('p', 'An image block covers one image; a player block covers every image of the player behind a name. A blocked image is deleted; unblocking lets the player’s client send it again in a later session.', 'muted small'), bbody);
    root.append(fsec, dsec, lsec, bsec);

    function loadBlocks() {
      return api('/api/admin/look-blocks').then(function (b) {
        if (!b.blocks.length) {
          bbody.replaceChildren(el('p', 'No blocked images.', 'muted'));
          return;
        }
        var t = el('table', null, 'blocks');
        var hr = el('tr');
        ['Block', 'Name', 'Since', 'Note', ''].forEach(function (h) { hr.append(el('th', h)); });
        var thead = el('thead');
        thead.append(hr);
        var tbody = el('tbody');
        b.blocks.forEach(function (k) {
          var what = k.kind === 'owner' ? 'All images of the player' : 'Image ' + k.id;
          var un = button('Unblock', '', function () {
            confirmModal({
              title: 'Unblock ' + (k.kind === 'owner' ? 'the images of the player behind ' : 'the image of ') + (k.name || k.id) + '?',
              body: [el('p', k.kind === 'owner' ? 'The player’s client may send their images again; they show from its next session.' : 'The player’s client may send this image again; it shows from its next session.')],
              ok: 'Unblock',
              done: 'Unblocked.',
              after: rerender,
              run: function (note) { return write('DELETE', '/api/admin/look-blocks/' + encodeURIComponent(k.kind) + '/' + encodeURIComponent(k.id), withNote({}, note)); },
            });
          });
          var td = el('td');
          td.append(un);
          var tr = el('tr');
          tr.dataset.kind = k.kind;
          tr.append(el('td', what), el('td', k.name || '—'), el('td', utc(k.created) + ' UTC'), el('td', k.note || ''), td);
          tbody.append(tr);
        });
        t.append(thead, tbody);
        var box = el('div', null, 'tbox');
        box.append(t);
        bbody.replaceChildren(box);
      }, function (e) {
        bbody.replaceChildren(el('p', 'Could not read the blocks: ' + e.message, 'err'));
      });
    }


    function loadFlags() {
      return api('/api/admin/stats').then(function (s) {
        ftbody.replaceChildren();
        Object.keys(s.flags).forEach(function (name) {
          var f = s.flags[name];
          var tr = el('tr');
          var b = button(f.value ? 'Turn off' : 'Turn on', '', function () {
            b.disabled = true;
            fmsg.textContent = '';
            write('PUT', '/api/admin/flags/' + encodeURIComponent(name), { value: !f.value }).then(loadFlags, function (e) {
              fmsg.textContent = 'Could not set ' + name + ': ' + e.message;
              b.disabled = false;
            });
          });
          var td = el('td');
          td.append(b);
          tr.append(el('td', name), el('td', f.value ? 'on' : 'off'), el('td', (f.default ? 'on' : 'off') + (f.override === null ? '' : ' (overridden)')), td);
          ftbody.append(tr);
        });
        lcount.textContent = (typeof s.looks === 'number' ? s.looks : 0) + ' names in the directory.';
      }, function (e) {
        fmsg.textContent = 'Could not read the flags: ' + e.message;
      });
    }

    function loadDefaults() {
      return api('/api/admin/limits').then(function (lim) { drawDefaults(lim); }, function (e) {
        dbody.replaceChildren(el('p', 'Could not read the default limits: ' + e.message, 'err'));
      });
    }

    function drawDefaults(lim) {
      var t = el('table', null, 'limits');
      var hr = el('tr');
      ['Limit', 'Built in', 'Default now'].forEach(function (h) { hr.append(el('th', h)); });
      var thead = el('thead');
      thead.append(hr);
      var tbody = el('tbody');
      var inputs = {};
      LIMITS.forEach(function (def) {
        var f = def[0];
        var input = limitInput(def, lim.defaults[f] !== lim.builtIn[f] ? lim.defaults[f] : null, lim.builtIn[f]);
        inputs[f] = input;
        var td = el('td');
        td.append(input);
        var tr = el('tr');
        tr.append(el('td', def[1]), el('td', limitText(def[2], lim.builtIn[f])), td);
        tbody.append(tr);
      });
      t.append(thead, tbody);
      var msg = el('p', '', 'err');
      msg.setAttribute('role', 'alert');
      var overridden = LIMITS.some(function (def) { return lim.defaults[def[0]] !== lim.builtIn[def[0]]; });

      var save = button('Save defaults', 'primary', function () {
        msg.textContent = '';
        var r = readLimits(inputs, lim.builtIn);
        if (r.errors.length) {
          msg.textContent = r.errors.join(' ');
          return;
        }
        var defaults = {};
        var after = {};
        LIMITS.forEach(function (def) {
          var f = def[0];
          if (f in r.values && r.values[f] !== lim.builtIn[f]) defaults[f] = r.values[f];
          after[f] = f in defaults ? defaults[f] : lim.builtIn[f];
        });
        var lines = limitChanges(lim.defaults, after);
        if (!lines.length) {
          msg.textContent = 'Nothing to save: the defaults are as they are.';
          return;
        }
        confirmModal({
          title: 'Change the default limits?',
          body: [el('p', 'For every account without a limit of its own:'), changeList(lines), el('p', 'Nothing stored is removed; a lower limit refuses the writes that would grow past it.')],
          ok: 'Save defaults',
          done: 'Default limits saved.',
          after: rerender,
          run: function (note) { return write('PUT', '/api/admin/limits', withNote({ defaults: isEmpty(defaults) ? null : defaults }, note)); },
        });
      });
      var reset = button('Back to built in', '', function () {
        confirmModal({
          title: 'Back to the built-in limits?',
          body: [el('p', 'Every default goes back to the value built into the Worker:'), changeList(limitChanges(lim.defaults, lim.builtIn))],
          ok: 'Back to built in',
          done: 'Default limits back to built in.',
          after: rerender,
          run: function (note) { return write('PUT', '/api/admin/limits', withNote({ defaults: null }, note)); },
        });
      });
      reset.disabled = !overridden;
      var acts = el('div', null, 'acts');
      acts.append(save, reset);
      var box = el('div', null, 'tbox');
      box.append(t);
      dbody.replaceChildren(box, el('p', 'Empty: the built-in value holds. Sizes in MB (1 MB = 1,048,576 bytes, as everywhere on this page); B, KB and GB work too. At most 20 × the built-in value.', 'muted small limits-help'), msg, acts);
    }

    loadFlags();
    loadDefaults();
    loadBlocks();
  }

  registerView('flags', { title: 'Flags and limits', group: 'site', render: renderFlagsView });
`;
