// Draws the Characters mockups (round 2: variant B only) into the captured start page
// (build/skel/*). Runs inside the stage's <iframe srcdoc>. window.MK holds
// { screen, variant, view, char, tab, sky, P (portraits), T (token thumbs),
// TP (token pictures), map }. Throwaway mockup code: none of it goes to src/.
(function () {
  const MK = window.MK;
  const CH = window.MK_CHARS.slice().sort((a, b) => b.last - a.last);
  const NOW = window.MK_NOW;
  const AB = ['str', 'int', 'wis', 'dex', 'con', 'wil', 'per'];
  const ABL = ['Str', 'Int', 'Wis', 'Dex', 'Con', 'Wil', 'Per'];
  const ABN = ['Strength', 'Intelligence', 'Wisdom', 'Dexterity', 'Constitution', 'Willpower', 'Perception'];
  const phone = MK.view === 'p';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const n = (x) => x.toLocaleString('en-US');
  const sign = (x, d = 0) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(x).toFixed(d);
  const dir = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');

  // ------------------------------------------------------------ age (src/gmcp/age.ts's table, `help age`)
  const BR = { 1: [18, 24, 32, 40, 50, 65, 90], 1.5: [27, 36, 48, 60, 75, 97, 135], 2: [36, 48, 64, 80, 100, 130, 180], 2.5: [45, 60, 80, 100, 125, 162, 225], 3: [54, 72, 96, 120, 150, 195, 270], 3.5: [63, 84, 112, 140, 175, 227, 315] };
  const MODS = {
    points: { hp: [14, 16, 12, 10, 8, 4, -6], mana: [-5, -3, 0, 3, 7, 15, 10], mp: [10, 10, 5, 0, -5, -12, -15] },
    regen: { hp: [3, 2, 1, 0, -1, -2, -5], mana: [0, 1, 3, 6, 8, 10, 6], mp: [3, 3, 2, 1, -3, -6, -9] },
  };
  const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
  function ageOf(c) {
    const [y, m, d] = c.age;
    const age = y + (m + d / 30) / 12;
    const yrs = BR[c.factor];
    let i = 0;
    while (i < 6 && age >= yrs[i + 1]) i++;
    const to = yrs[i + 1];
    const f = to === undefined ? 0 : Math.max(0, (age - yrs[i]) / (to - yrs[i]));
    const at = (row) => row[i] + ((row[i + 1] ?? row[i]) - row[i]) * f;
    return {
      i, f, name: `${NTH[i]} age`, next: to === undefined ? '' : `${NTH[i + 1]} at ${to}`,
      pos: (i + f) / 7,
      points: ['hp', 'mana', 'mp'].map((k) => Math.round(at(MODS.points[k]))),
      regen: ['hp', 'mana', 'mp'].map((k) => Math.round(at(MODS.regen[k]) * 10) / 10),
      birthday: m === 0 && d === 0 ? 'today' : `in ${12 - m} month${12 - m === 1 ? '' : 's'}`,
    };
  }

  // ------------------------------------------------------------ time words
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (t) => { const d = new Date(t); return `${d.getDate()} ${MON[d.getMonth()]}`; };
  const hm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function ago(t) {
    const m = Math.round((NOW - t) / 60000);
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 20) return `${h} h ago`;
    const d = Math.round((new Date(NOW).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
    if (d <= 1) return 'yesterday';
    if (d < 7) return `${d} days ago`;
    return day(t);
  }
  const lastWords = (c) => `last played ${ago(c.last)}`;
  /** The snapshot's age in words that never repeat the date: "1 h ago", "15 days ago". */
  function agoLong(t) {
    const w = ago(t);
    if (!/^\d+ [A-Z]/.test(w)) return w;
    return `${Math.round((new Date(NOW).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000)} days ago`;
  }
  const pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;

  // ------------------------------------------------------------ pictures
  const pic = (c) => (c.look === 'lib' ? MK.TP[c.token] : MK.P[c.portrait]);
  const coin = (k) => `<i class="mk-coin is-${k}"></i>`;
  const purse = (p, cls = '') => `<span class="mk-purse ${cls}">${p.map((v, i) => (v || i === 0 ? `<b>${n(v)}</b>${coin(['g', 's', 'c'][i])}` : '')).join('')}</span>`;
  const purseText = (p) => [p[0] && `${n(p[0])} gold`, p[1] && `${p[1]} silver`, p[2] && `${p[2]} copper`].filter(Boolean).join(', ') || 'no coins';
  const xpPct = (c) => Math.max(0.02, Math.min(1, (c.xp - c.lvlFrom) / (c.xp + c.needXp - c.lvlFrom)));
  const tpPct = (c) => (c.needTp === 0 ? 1 : Math.max(0.05, 1 - c.needTp / (c.needTp + 30000)));

  /** The Character pane's level ring (character.css `.wc-cc-ring`): the xp arc, the tp arc inside, the level. */
  function ring(c, px, cls = 'mka-ring') {
    const r1 = 16.2, r2 = 13.4, L1 = 2 * Math.PI * r1, L2 = 2 * Math.PI * r2;
    return `<span class="${cls}" style="--ring:${px}px" title="Level ${c.level}: ${n(c.needXp)} xp and ${n(c.needTp)} tp to the next">
      <svg viewBox="0 0 36 36"><circle class="t" cx="18" cy="18" r="${r1}"/><circle class="x" cx="18" cy="18" r="${r1}" stroke-dasharray="${L1 * xpPct(c)} ${L1}"/>
      <circle class="tt" cx="18" cy="18" r="${r2}"/><circle class="p" cx="18" cy="18" r="${r2}" stroke-dasharray="${L2 * tpPct(c)} ${L2}"/></svg>
      <b${c.level > 99 ? ' data-long' : ''}>${c.level}</b></span>`;
  }

  // ============================================================ the frame
  function frameBox(title, page) {
    const sec = $('.wc-frame[data-frame="2"] section.wc-lk-box');
    sec.setAttribute('aria-label', title);
    sec.classList.remove('wc-hist');
    sec.classList.add('mk-box', 'mk-b');
    $('.wc-lk-hood-t', sec).textContent = title;
    const back = $('.wc-lk-back', sec);
    back.onclick = () => go({ screen: page === 'overview' ? 'start' : 'overview' });
    const old = $('.wc-lk-win', sec);
    const win = document.createElement('div');
    win.className = `wc-lk-win mk-win mk-win-${page}`;
    old.replaceWith(win);
    return win;
  }

  function go(to) {
    const next = Object.assign({}, MK, to);
    try {
      parent.postMessage({ mkGo: { screen: next.screen, char: next.char, tab: next.tab, view: MK.view, slot: MK.slot } }, '*');
    } catch (_) {}
  }

  // ============================================================ the start menu
  function startMenu() {
    const owner = $('.wc-sm-item[data-key="owner"]');
    for (const li of document.querySelectorAll('.wc-sm-item.is-sel')) li.classList.remove('is-sel'), li.removeAttribute('aria-current');
    const li = document.createElement('li');
    li.className = 'wc-sm-item is-sel mk-sm-chars';
    li.setAttribute('role', 'menuitem');
    li.dataset.key = 'characters';
    li.setAttribute('aria-keyshortcuts', 'R');
    li.innerHTML = `<svg class="wc-lk-ic wc-sm-ic" viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="1.75" width="13" height="14.5" rx="2"/><circle cx="9" cy="7" r="2.6"/><path d="M4.6 16.2c.4-2.9 2.2-4.4 4.4-4.4s4 1.5 4.4 4.4"/></svg><span class="wc-sm-label">Cha<u class="wc-sk">r</u>acters</span><span class="wc-sm-note">(${CH.length})</span>`;
    li.onclick = () => go({ screen: 'overview' });
    owner.after(li);
  }

  // ============================================================ round 2: variant B only
  // `help age`'s ability rows (src/gmcp/age.ts AGE_MODIFIERS.abilities), linear between brackets.
  const AGE_AB = [[0, 1, 1, 0, -1, -1, -2], [1, 1, 1, 0, 0, 0, -1], [-1, 0, 0, 1, 1, 2, 2], [1, 1, 0, 0, -1, -2, -3], [0, 1, 1, 0, 0, -1, -2], [1, 1, 1, 1, 1, 0, 0], [1, 1, 0, 0, -1, -2, -3]];
  const ageAbil = (c) => { const a = ageOf(c); return AGE_AB.map((r) => r[a.i] + ((r[a.i + 1] ?? r[a.i]) - r[a.i]) * a.f); };
  const strip = (c) => `<div class="mkb-strip">${AB.map((k, i) => `<span title="${ABN[i]} ${c.G[i]}"><i>${ABL[i]}</i><b>${c.G[i]}</b></span>`).join('')}</div>`;
  const portraitB = (c, cls = '') => `<span class="mkb-por ${cls}"><img src="${pic(c)}" alt=""></span>`;
  const rule = (t) => `<div class="wc-lk-rule"><h3 class="wc-lk-sec">${t}</h3><i class="wc-lk-hair" aria-hidden="true"></i></div>`;

  function overviewB(win) {
    const runs = CH.reduce((s, c) => s + c.runs, 0);
    win.innerHTML = `
      <div class="wc-lk-bbody wc-lk-scroll mkb-body">
        <div class="mkb-ohead">
          <div class="wc-ac-head"><span class="wc-ac-head-name">olorin</span><span class="wc-ac-head-since">${CH.length} characters</span></div>
          <div class="wc-lk-seg is-pills" role="radiogroup" aria-label="Sort"><button type="button" class="wc-lk-opt is-on" role="radio" aria-checked="true"><span>Last played</span></button><button type="button" class="wc-lk-opt" role="radio" aria-checked="false"><span>Level</span></button><button type="button" class="wc-lk-opt" role="radio" aria-checked="false"><span>Name</span></button></div>
        </div>
        <div class="mkb-grid">${CH.map((c) => {
          const a = ageOf(c);
          return `<article class="mkb-slip${c.id === 'rasta' ? ' is-sel' : ''}" data-char="${c.id}" tabindex="0">
            <i class="mkb-c c1"></i><i class="mkb-c c2"></i><i class="mkb-c c3"></i><i class="mkb-c c4"></i>
            ${portraitB(c)}
            <div class="mkb-sbody">
              <div class="mkb-l1"><span class="mkb-name">${esc(c.name)}</span><span class="mkb-lvl"><small>L</small>${c.level}</span></div>
              <div class="mkb-l2">${esc(c.subrace)} · ${c.age[0]}, ${a.name}</div>
              ${strip(c)}
              <div class="mkb-l4"><span>played ${ago(c.last)}</span><span>${c.citizen[0] ? esc(c.citizen[0]) : ''}</span></div>
            </div>
          </article>`;
        }).join('')}</div>
      </div>
      <div class="mkb-ofoot"><span></span><span>${runs} runs in History · kept with your account</span></div>`;
    for (const el of win.querySelectorAll('.mkb-slip')) el.onclick = () => go({ screen: 'page', char: el.dataset.char });
  }

  function pageB(win, c) {
    const a = ageOf(c);
    const m = ageAbil(c);
    const lead = (k, v, cls = '') => `<li class="${cls}"><span class="mkb-k">${k}</span><i></i><span class="mkb-v">${v}</span></li>`;
    const r = c.rent;
    const ageTxt = (x) => (Math.abs(x) < 0.05 ? '<span class="mk-nil">·</span>' : sign(x, 1));
    const rows = AB.map((k, i) => {
      const t = Math.round(c.G[i] - m[i]);
      return `<tr><th>${ABL[i]}</th><td>${c.B[i]}</td><td class="${c.b[i] !== c.B[i] ? 'is-ch' : ''}">${c.b[i]}</td><td class="${t !== c.b[i] ? 'is-ch' : ''}">${t}</td><td class="is-age">${ageTxt(m[i])}</td><td><b>${c.G[i]}</b></td></tr>`;
    }).join('');
    win.innerHTML = `
      <div class="wc-lk-bbody wc-lk-scroll mkb-body">
        <div class="mkb-p2">
          <div class="mkb-left">
            <header class="mkb-phead">
              <span class="mkb-pwrap">${portraitB(c, 'is-big')}${ring(c, phone ? 50 : 60, 'mkb-ring')}</span>
              <div class="mkb-id">
                <span class="wc-ac-head-name">${esc(c.name)}</span>
                <span class="mkb-full">${esc(c.full)}</span>
                <span class="mkb-who">${c.sex} ${esc(c.subrace)}${c.subclass ? ` · ${c.subclass}` : ''}</span>
                <span class="mkb-align" data-tone="${c.alignTone}">${esc(c.align[0].toUpperCase() + c.align.slice(1))}.</span>
                <div class="wc-lk-btns mkb-btns">
                  <button type="button" class="wc-lk-btn is-small" data-btn="LOOK"><svg class="wc-lk-ic" viewBox="0 0 18 18"><rect x="2.5" y="2.5" width="13" height="13" rx="2"/><circle cx="9" cy="7.5" r="2.3"/><path d="M5 15c.5-2.2 2-3.4 4-3.4s3.5 1.2 4 3.4"/></svg><span>Change portrait</span></button>
                  <button type="button" class="wc-lk-btn is-small" data-btn="RUNS"><svg class="wc-lk-ic" viewBox="0 0 18 18"><path d="M4.5 2h9M4.5 16h9M5.5 2c0 4 7 5 7 7s-7 3-7 7M12.5 2c0 4-7 5-7 7s7 3 7 7"/></svg><span>Runs with ${esc(c.name)} · ${c.runs}</span></button>
                </div>
              </div>
            </header>
            <div class="mkb-cols2">
              <section>
                ${rule('Age')}
                <div class="mkb-age"><b>${c.age[0]}</b><span>y</span><b>${c.age[1]}</b><span>m</span><b>${c.age[2]}</b><span>d</span><em>${a.name}${a.next ? ` · ${a.next}` : ''}</em></div>
                <div class="mkb-ages">${NTH.map((x, i) => `<span class="${i < a.i ? 'is-past' : i === a.i ? 'is-now' : ''}">${i === a.i ? `<i style="left:${(a.f * 100).toFixed(0)}%"></i>` : ''}${x}</span>`).join('')}</div>
                <table class="mkb-tbl mkb-mods"><tr><th></th><th>HP</th><th>Mana</th><th>Moves</th></tr>
                  <tr><th>Points</th>${a.points.map((v) => `<td>${sign(v)}</td>`).join('')}</tr>
                  <tr><th>Regen</th>${a.regen.map((v) => `<td>${sign(v, 1)}</td>`).join('')}</tr></table>
                ${rule('Stats')}
                <table class="mkb-tbl mkb-abil">
                  <tr><th></th><th>Base<small>%B</small></th><th>Rerolled<small>%b</small></th><th>Trained</th><th>Age</th><th>Current<small>%G</small></th></tr>
                  ${rows}
                </table>
                <p class="mkb-legend">Base: at creation. Rerolled: after a reroll. Trained: current less age. Age: what <i>help age</i> gives now. Current: what the game uses.</p>
              </section>
              <section>
                ${rule('Life and belongings')}
                <ul class="mkb-leads">
                  ${lead('Purse', purse(c.purse, 'is-flat'))}
                  ${lead('Citizen', c.citizen.length ? c.citizen.map(esc).join(', ') : '<span class="mk-nil">nowhere</span>')}
                  ${lead('Height · weight', `${c.height} · ${c.weight}`)}
                  ${lead('Played', c.played)}
                  ${lead('Experience', n(c.xp))}
                  ${lead('Travel points', n(c.tp))}
                  ${lead('War fame', `${esc(c.fame.short)} · ${c.fame.wp} wp`)}
                </ul>
                ${rule('Whereabouts')}
                <ul class="mkb-leads">
                  ${lead('Last room', esc(c.room))}
                  ${lead('Area', esc(c.area))}
                  ${r ? lead('Rented at', `${esc(r.where)}, ${esc(r.area)}`) + lead('Rent a day', purse(r.day, 'is-flat')) + lead('Money lasts', r.enough, /day|week/.test(r.enough) ? 'is-warn' : '') : lead('Rented at', '<span class="mk-nil">not yet seen</span>')}
                </ul>
              </section>
            </div>
          </div>
          <aside class="mkb-right">
            ${rule('Timeline')}
            <ol class="mkb-tl">${c.timeline.map(([t, text]) => `<li><time>${day(t)}</time><span>${esc(text)}</span></li>`).join('')}</ol>
            ${rule('Notes')}
            <textarea class="mkb-notes" spellcheck="false" placeholder="Anything about ${esc(c.name)}…">${esc(c.notes)}</textarea>
            <div class="mkb-leave"><span>The runs stay in History.</span><button type="button" class="wc-lk-btn is-danger is-small" data-btn="REMOVE"><span>Remove from my characters</span></button></div>
          </aside>
        </div>
        <p class="mkb-asof">As of ${day(c.last)} ${hm(c.last)}</p>
      </div>`;
    $('[data-btn="LOOK"]', win).onclick = () => go({ screen: 'picker', char: c.id });
  }

  // ============================================================ the look picker (stage 80, the real classes)
  const ORCS = ['orc-f-mohruuk', 'orc-f-scarred', 'orc-f-scout', 'orc-f-shaman', 'orc-f-snaga', 'orc-f-stabber', 'orc-f-warrior', 'orc-m-mohruuk', 'orc-m-renegade', 'orc-m-scarred', 'orc-m-shaman', 'orc-m-snaga', 'orc-m-stabber', 'orc-m-warrior', 'orc-m-warrior-2'];
  const label = (id) => id.replace(/(^|-)([a-z])/g, (m, s, ch) => s + ch.toUpperCase()).replace(/-F-|-M-/, (x) => x);
  function picker(c) {
    const RING = '#c9b23a';
    let tab = 'lib';
    let sel = 'orc-m-renegade';
    let share = true;
    const host = document.createElement('div');
    host.className = 'wc-looks-host mk-picker';
    document.body.append(host);
    const shownSrc = () => (tab === 'auto' || sel === 'auto' ? pic(c) : MK.T[sel]);
    const tk = (src, d, lib) => `<span class="wc-looks-tk ${lib ? 'is-lib' : 'is-por'}" style="--d:${d}px;--c:${RING}"><img src="${src}" alt=""></span>`;
    function draw() {
      const lib = tab !== 'auto' && sel !== 'auto' && tab !== 'mine';
      const big = lib ? MK.T[sel] : pic(c);
      const chip = (l, k, on) => `<button type="button" class="wc-looks-chip" aria-pressed="${on}">${l}<i>${k}</i></button>`;
      const pane =
        tab === 'auto'
          ? `<button type="button" class="wc-looks-auto" aria-pressed="true"><span class="wc-looks-autoimg"><img src="${pic(c)}" alt=""></span><span><b>Engraved drawing</b><span class="wc-looks-d">Follows your race and sex (${esc(c.subrace)}, ${c.sex})</span></span></button>`
          : tab === 'lib'
            ? `<div class="wc-looks-chips">${chip('All', 125)}${chip('Men', 20)}${chip('Elves', 13)}${chip('Dwarves', 4)}${chip('Hobbits', 15)}${chip('Orcs', 15, true)}${chip('Trolls', 8)}${chip('Other', 13)}</div>
               <div class="wc-looks-chips">${chip('Male', 44)}${chip('Female', 38)}<span class="wc-looks-sep"></span>${chip('Mounts', 15)}${chip('Mobs', 22)}</div>
               <input class="wc-looks-search" type="search" placeholder="Search the library">
               <div class="wc-looks-grid" role="listbox">${ORCS.map((id) => `<button type="button" class="wc-looks-it" data-id="${id}" aria-pressed="${id === sel}">${tk(MK.T[id], 64, true)}<span class="wc-looks-n">${label(id)}</span></button>`).join('')}</div>
               <p class="wc-looks-hint">125 pictures in the community library, by Sunnyl75.</p>`
            : `<div class="wc-looks-mine"><div class="wc-looks-shelfbox"><div class="wc-looks-shelf" role="listbox"><button type="button" class="wc-looks-it wc-looks-slot is-add"><svg viewBox="0 0 24 24"><path d="M12 5v14 M5 12h14"/></svg>Add image</button>${'<span class="wc-looks-slot"></span>'.repeat(7)}</div><div class="wc-looks-count"><span><b>0</b> of 8 images</span></div></div></div>`;
      host.innerHTML = `<div class="wc-lk-veil"><div class="wc-lk-dslot"><section class="wc-lk-dialog" data-dlg="look" role="dialog" style="width:min(780px, 100%)">
        <i class="wc-lk-br wc-lk-b1"></i><i class="wc-lk-br wc-lk-b2"></i><i class="wc-lk-br wc-lk-b3"></i><i class="wc-lk-br wc-lk-b4"></i>
        <div class="wc-lk-hood"><span class="wc-lk-hood-t">Look for ${esc(c.name)}</span></div>
        <div class="wc-lk-dwin"><div class="wc-lk-dialog-b"><div class="wc-looks">
          <div class="wc-looks-body">
            <div class="wc-looks-prev" aria-hidden="true">
              <span class="wc-looks-sub">Portrait</span>
              <div class="wc-looks-frame${lib ? ' is-lib' : ''}"><div class="wc-looks-pimg"><img src="${big}" alt=""></div><span class="wc-looks-plate">${esc(c.name)}</span></div>
              <span class="wc-looks-sub">Token on the map</span>
              <div class="wc-looks-mapbit" style="background-image:url('${MK.map}')">${tk(big, 35, lib)}</div>
              <span class="wc-looks-sub">In the Group pane</span>
              <div class="wc-looks-row">${tk(big, 26, lib)}<span class="wc-looks-row-b"><b>${esc(c.name)}</b><span class="wc-looks-bars"><span class="wc-looks-bar is-hp"><i style="width:100%"></i></span><span class="wc-looks-bar is-ma"><i style="width:100%"></i></span><span class="wc-looks-bar is-mv"><i style="width:100%"></i></span></span></span></div>
            </div>
            <div class="wc-looks-main">
              <div class="wc-looks-tabs" role="tablist">${[['auto', 'Automatic'], ['lib', 'Library'], ['mine', 'My images']].map(([id, l]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${id === tab}">${l}</button>`).join('')}</div>
              <div class="wc-looks-pane" role="tabpanel" data-pane="${tab}">${pane}</div>
            </div>
          </div>
          <div class="wc-looks-share"><button type="button" class="wc-looks-sw" role="switch" aria-checked="${share}"></button><div><b>Show my look to other MUME Cockpit players</b><span class="wc-looks-d">${share ? (lib ? `Others see the library token ${label(sel)}.` : 'Others see the automatic drawing for your race and sex.') : 'Off: nothing about your character is sent. Others see the neutral figure.'}</span></div></div>
        </div></div>
        <div class="wc-lk-btns wc-lk-dialog-btns"><button type="button" class="wc-lk-btn" data-btn="CANCEL"><span>Cancel</span></button><button type="button" class="wc-lk-btn is-primary" data-btn="USE"><span>Use this look</span></button></div>
        </div></section></div></div>`;
      for (const b of host.querySelectorAll('[role="tab"]')) b.onclick = () => ((tab = b.dataset.tab), draw());
      for (const b of host.querySelectorAll('.wc-looks-it[data-id]')) b.onclick = () => ((sel = b.dataset.id), draw());
      $('.wc-looks-sw', host).onclick = () => ((share = !share), draw());
      for (const b of host.querySelectorAll('[data-btn="CANCEL"],[data-btn="USE"]')) b.onclick = () => go({ screen: 'page', char: c.id });
    }
    draw();
  }

  // ============================================================ go
  const sky = $('.wc-start-skyhost');
  if (sky) sky.style.background = `#1b2340 url(${MK.sky}) center / cover no-repeat`;
  document.documentElement.dataset.mkVariant = 'b';
  if (MK.screen === 'start') {
    startMenu();
    return;
  }
  const c = CH.find((x) => x.id === MK.char) || CH[0];
  const win = frameBox('Characters', MK.screen);
  MK.screen === 'overview' ? overviewB(win) : pageB(win, c);
  if (MK.screen === 'picker') picker(c);
})();
