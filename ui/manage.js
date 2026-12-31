'use strict';
// One page for all screens: where they are, how they are, what each one shows and what to tell about it.
function managePart(s) {
  var page = null, d = s.d;
  function on() { return !!(page && page.isConnected); }
  function close() { if (!on()) return false; page.remove(); page = null; return true; }
  function boardOf(id) { var k = s.known()[id]; return d.state().shows.filter(function (b) { return b.id === k.board; })[0]; }
  function open() {
    close(); var box = h('div.dtable', { role: 'table', 'aria-label': 'Displays' }), near = h('div'), rows = {}, wide = {}, drawn = null, count = h('div.sums', { role: 'status' }), all = h('button.primary', { onclick: updateAll }), addr = h('input', { placeholder: 'For example 192.168.1.20', 'aria-label': 'IP address', autocapitalize: 'off' }), said = h('span.note', { role: 'status' });
    // 'new', 'old', 'none' (nothing sent from here) or 'gone' (the board was deleted)
    function state(id) { var k = s.known()[id], b = boardOf(id); return !k.board ? 'none' : !b ? 'gone' : k.print === s.print(b) ? 'new' : 'old'; }
    function sendTo(id, b) {
      var r = rows[id]; r.busy = true; r.told.textContent = 'Sending…'; r.told.className = 'state1';
      return s.send(id, b).then(function (x) { r.busy = false; if (x === 'gone' || !s.known()[id]) return x; r.fail = x === 'ok' ? '' : x === 'key' ? 'Needs its code again.' : 'Not sent: the screen did not answer. Press Update when it is back.'; if (x !== 'ok' && x !== 'key') { s.known()[id].board = b.id; delete s.known()[id].print; d.save(); } fill(); return x; });
    }
    function updateAll() { s.ids().filter(function (id) { return state(id) === 'old'; }).forEach(function (id) { sendTo(id, boardOf(id)); }); }
    function row(id) {
      var k = s.known()[id], r = rows[id] = { told: h('p.state1', { role: 'status' }), up: h('button.primary', { onclick: function () { sendTo(id, boardOf(id)); } }, 'Update') };
      r.pick = h('select', { 'aria-label': 'Board on this screen', onchange: function () { var v = this.value, b = d.state().shows.filter(function (x) { return x.id === v; })[0]; if (b) sendTo(id, b); } });
      r.code = h('div');
      function alert(c, t) { return h('label.check', null, h('input', { type: 'checkbox', checked: s.alerts(k).indexOf(c) >= 0, onchange: function () { var a = s.alerts(k).replace(c, ''); k.alerts = this.checked ? a + c : a; d.save(); s.sync(false); } }), t); }
      r.name = h('b'); r.size = h('span'); r.ip = h('span'); r.pic = h('div.dpic', { 'aria-hidden': 'true' }); r.slide = h('div'); r.st = h('div');
      r.more = h('button', { 'aria-expanded': String(!!wide[id]) }, wide[id] ? 'Close' : 'Manage'); r.body = h('div.scr', { hidden: !wide[id] });
      function toggle() { wide[id] = !wide[id]; r.body.hidden = !wide[id]; r.more.textContent = wide[id] ? 'Close' : 'Manage'; r.more.setAttribute('aria-expanded', String(!!wide[id])); r.line.classList.toggle('open', wide[id]); }
      r.line = h('div.drow' + (wide[id] ? '.open' : ''), { role: 'row', onclick: toggle }, cell('Device name', r.name), cell('Resolution', r.size), cell('IP address', r.ip), cell('Slide', h('div.dslide', null, r.pic, r.slide)), cell('Status', r.st), h('div.dc.dm', { role: 'cell' }, r.more));
      [h('div', null, h('span.lab', null, 'Device name'), h('input.nm', { value: s.name(id), maxlength: 40, 'aria-label': 'Name of the screen', onchange: function () { var v = this.value.trim(); if (v) k.label = v; else delete k.label; this.value = s.name(id); d.save(); s.sync(false); fill(); } })),
        h('div', null, h('span.lab', null, 'Shows'), r.pick, r.told, r.code), h('div', null, h('span.lab', null, 'Tell me when'), alert('o', 'it is offline'), alert('p', 'the board is not playing'), alert('t', 'a server or link has trouble'), alert('v', 'a number is too low or too high, like stock')),
        h('div.acts', null, r.up, h('button', { onclick: function () { s.notices(id); } }, 'Notice'), h('button', { onclick: function () { s.more(id); } }, 'Settings'))].forEach(function (x) { r.body.appendChild(x); });
      return h('div.dev', { role: 'rowgroup' }, r.line, r.body);
    }
    // A small picture of the slide that is on there now.
    function picture(r, c, b) {
      var id = c ? c.id + s.print(b) : ''; if (r.shown === id) return; r.shown = id; r.pic.textContent = ''; r.pic.className = 'dpic' + (c ? b.shape !== 'wide' ? ' tall' : '' : ' none1'); if (c) mount(r.pic, c, b);
    }
    function tile(n, t, lv) { return h('div.sum1' + (n ? '.' + lv : ''), null, h('b', null, String(n)), h('span', null, t)); }
    function cell(what, x) { return h('div.dc', { role: 'cell' }, h('span.dl', { 'aria-hidden': 'true' }, what), x); }
    function codeForm(id, a, n) {
      var code = h('input', { placeholder: 'Code', inputmode: 'numeric', maxlength: 7, 'aria-label': 'Code shown on ' + n }), note = h('span.note');
      return h('form.connect', { onsubmit: function (e) { e.preventDefault(); note.textContent = 'Connecting…'; host.pair(a, code.value.replace(/\D/g, '')).then(function (r) {
        if (!/^[0-9a-f]{64}$/.test(r)) { note.textContent = r === 'wrong' ? 'That code isn’t right. Look at the screen again, it may have changed.' : 'The screen didn’t answer.'; note.className = 'note bad'; return; }
        var old = s.known()[id] || {}; s.known()[id] = Object.assign({}, old, { name: (s.found[id] || old).name || 'Screen', addr: a, key: r, seen: Date.now() }); delete s.known()[id].print; delete s.stat[id]; d.save(); s.sync(false); fill(); s.askOne(id).then(fill);
      }); } }, code, h('button.primary', { type: 'submit' }, 'Connect'), h('span.soft', null, 'Enter the 6 numbers on that screen. Only needed once.'), note);
    }
    function fill() {
      if (!on()) return; var mine = s.ids(), other = Object.keys(s.found).filter(function (id) { return mine.indexOf(id) < 0; }), key = mine.map(function (id) { return id + ((s.stat[id] || {}).state === 'key'); }).concat('|', other, d.state().shows.map(function (b) { return b.name; })).join();
      if (key !== drawn) { // only when there is another screen: someone may be typing
        drawn = key; rows = {}; box.textContent = ''; near.textContent = ''; if (mine.length) box.appendChild(h('div.drow.dhd', { role: 'row' }, ['Device name', 'Resolution', 'IP address', 'Slide', 'Status', ''].map(function (t) { return h('div', { role: 'columnheader' }, t); }))); mine.forEach(function (id) { box.appendChild(row(id)); });
        if (!mine.length) box.appendChild(h('p.soft', null, 'No screen is connected yet. Open Display Board Studio on the TV, choose “Use this as the screen”, and it appears here.'));
        if (other.length) near.appendChild(h('h2', null, 'Also on this network'));
        other.forEach(function (id) { var f = s.found[id], z = (f.size || '').split(' '); near.appendChild(h('div.scr', null, h('div', null, h('b', null, f.name), h('div.ip', null, f.addr + '. ' + s.sizeText({ size: z[0], turn: z[1] }))), codeForm(id, f.addr, f.name))); });
      }
      var old = 0, plays = 0, off = 0;
      mine.forEach(function (id) {
        var r = rows[id], k = s.known()[id], w = s.word(id), q = state(id), b = boardOf(id), x = s.stat[id]; if (!r) return; if (q === 'old') old++;
        r.name.textContent = s.name(id); r.size.textContent = k.size ? s.sizeText(k) : 'Not known yet'; r.ip.textContent = k.addr;
        r.st.textContent = ''; r.st.appendChild(statusLine(w.lv, w.text)); if (q === 'old') r.st.appendChild(h('small', null, 'Has an older version of its board'));
        var live1 = x && x.state === 'on' && x.s.playing ? x.s : null, at = live1 && /^(\d+)\/(\d+)$/.exec(live1.place); if (live1) plays++; if (x && x.state === 'off') off++;
        r.slide.textContent = ''; r.slide.appendChild(h('b', null, at ? at[1] + ' of ' + at[2] : live1 && live1.card ? live1.card : '–')); if (at && live1.card) r.slide.appendChild(h('small', null, live1.card));
        picture(r, b && at && live1.board === b.name ? flowOrder(b)[at[1] - 1] : null, b);
        if (document.activeElement !== r.pick) { r.pick.textContent = ''; if (!b) r.pick.appendChild(h('option', { value: '', selected: true }, x && x.s && x.s.board ? x.s.board + ' (sent from elsewhere)' : 'Choose a board')); d.state().shows.filter(function (v) { return v.slides.length || v === b; }).forEach(function (v) { r.pick.appendChild(h('option', { value: v.id, selected: v === b }, v.name)); }); }
        r.up.hidden = q !== 'old'; if ((x || {}).state === 'key') { if (!r.code.firstChild) r.code.appendChild(codeForm(id, k.addr, s.name(id))); } else r.code.textContent = '';
        if (!r.busy) { r.told.textContent = r.fail && q !== 'new' ? r.fail : q === 'new' ? 'Has the newest version. ' + s.fits(k, b) : q === 'old' ? 'You changed this board. The screen has an older version.' : ''; r.told.className = 'state1' + (q === 'new' ? ' good' : r.fail ? ' error' : ''); }
      });
      var sum = [plays, mine.length - plays - off, off].join(); if (count.sum !== sum + mine.length) { count.sum = sum + mine.length; count.textContent = ''; if (mine.length) [tile(mine.length, mine.length === 1 ? 'display' : 'displays', 'sumall'), tile(plays, 'playing', 'ok'), tile(mine.length - plays - off, 'not playing', 'warn'), tile(off, 'offline', 'bad')].forEach(function (x) { count.appendChild(x); }); }
      all.hidden = !old; all.textContent = old === 1 ? 'Update 1 screen' : 'Update ' + old + ' screens';
    }
    var st = d.state(), tell = h('input', { type: 'checkbox', checked: host.android ? !!st.watch : !!st.tell && 'Notification' in window && Notification.permission === 'granted', onchange: function () {
      var me = this, no = function () { me.checked = false; if (host.android) { st.watch = false; s.sync(false); } else st.tell = false; d.save(); d.toast('Notifications are blocked. Allow them for Display Board Studio in the settings.', true); };
      if (host.android) { st.watch = me.checked; d.save(); s.phone(me.checked).then(function (r) { if (me.checked && r !== 'ok') no(); }); return; }
      st.tell = me.checked; d.save(); if (!me.checked) return; if (!('Notification' in window)) return no(); Notification.requestPermission().then(function (r) { if (r !== 'granted') no(); });
    } });
    page = h('div.manage', { role: 'region', 'aria-label': 'Displays' }, h('div.mtop', null, h('button', { onclick: close }, 'Back'), h('h1', null, 'Displays'), all, h('button', { onclick: function () { s.notices(); } }, 'Notice on all')),
      h('div.mbody', null, count, box, near, h('h2', null, 'Add a screen by its IP address'), h('form.connect', { onsubmit: function (e) {
        e.preventDefault(); var a = addr.value.trim(); if (!a) return; said.textContent = 'Looking…'; said.className = 'note';
        host.screens(a).then(function (l) { if (!l.length) { said.textContent = 'Nothing answered there. Is Display Board Studio open on that screen?'; said.className = 'note bad'; return; } var f = l[0], k = s.known()[f.id]; s.found[f.id] = f; if (k) { k.addr = f.addr; d.save(); } said.textContent = k && k.key ? s.name(f.id) + ' is already in the list.' : 'Found ' + f.name + '. Enter its code above.'; fill(); });
      } }, addr, h('button', { type: 'submit' }, 'Find'), said), h('h2', null, 'Notifications'), h('label.check', null, tell, host.android ? 'Send notifications to this phone' : 'Send notifications to this computer, while the app is open'), h('div.buttons', null, h('button', { onclick: function () { close(); d.watch(); } }, 'Watch servers and stock quietly'), host.sounds && h('button', { onclick: function () { host.sounds(); } }, 'Choose the sound')), h('p.soft', null, (host.android ? 'They follow your phone’s own sound profile, like any message. ' : '') + 'Every person chooses this on their own phone. Press Manage at a display to choose what you want to hear about.' + (host.android ? '' : ' To hear about it when the app is closed, turn this on in the app on your phone.')), h('p.cline', null, coffeeLink())));
    document.body.appendChild(page); fill();
    (function again() { if (!on()) return; if (document.hidden) return setTimeout(again, 3000); Promise.all([s.find(), s.askAll()]).then(function () { fill(); setTimeout(again, 3000); }); })();
  }
  return { open: open, close: close, on: on };
}
