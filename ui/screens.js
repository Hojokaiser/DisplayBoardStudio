'use strict';
// Board maker: the screens it knows, how they are, sending to them, notices, and the quick page for staff.
// d gives access to the board maker: state(), show(), save(), change(fn, key), dialog(title, body, wide), toast(text, bad), uid(), pick(id), locked().
function screensPart(d) {
  var stat = {}, found = {}, flags = [], polling = false;
  function known() { var s = d.state(); return s.screens = s.screens || {}; }
  function ids() { return Object.keys(known()).filter(function (id) { return known()[id].key; }); }
  function name(id) { return known()[id].label || known()[id].name || 'Screen'; }
  function alerts(k) { return k.alerts === undefined ? 'optv' : k.alerts; } // o: offline, p: not playing, t: trouble with a server or link, v: a watched number

  // ---- How they are
  // The answer's lines are described at Screen::status in src/screens.rs.
  function read(t) {
    var l = t.split('\n'); if (l[0] !== 'VFLOWBOARD') return null;
    var link = (l[4] || '').split('\t');
    return { id: l[1], name: l[2], age: +l[3], url: link[0] || '', link: link[1] || '', playing: l[5] === 'playing' && +l[3] >= 0 && +l[3] <= 60, board: l[6] || '', card: (l[7] || '').split('\t')[0], size: (l[7] || '').split('\t')[1] || '', turn: (l[7] || '').split('\t')[2] || '', place: (l[7] || '').split('\t')[3] || '', problems: l.slice(8).filter(Boolean).map(function (x) { return x.split('\t')[0]; }), kinds: l.slice(8).filter(Boolean).map(function (x) { return x.split('\t')[1] === 'v' ? 'v' : 't'; }) };
  }
  function askOne(id) {
    var k = known()[id];
    return host.ask('status', k.addr, k.key).then(function (t) {
      if (!known()[id]) return;
      var s = read(t);
      if (t === 'key') stat[id] = { state: 'key' };
      else if (!s || s.id !== id) stat[id] = { state: 'off' };
      else { stat[id] = { state: 'on', s: s }; k.name = s.name; k.seen = Date.now(); if (s.size) { k.size = s.size; k.turn = s.turn; } }
    });
  }
  function find() {
    return host.screens('').then(function (l) {
      var moved = false;
      l.forEach(function (s) { found[s.id] = s; var k = known()[s.id]; if (k && k.addr !== s.addr) { k.addr = s.addr; moved = true; } });
      if (moved) { d.save(); syncWatch(false); }
      return moved;
    }, function () { return false; });
  }
  function askAll() {
    return Promise.all(ids().map(askOne)).then(function () {
      // One that is silent may have a new address.
      if (!ids().some(function (id) { return stat[id] && stat[id].state === 'off'; })) return;
      return find().then(function (moved) { if (moved) return Promise.all(ids().map(askOne)); });
    }).then(function () { flags.forEach(function (f) { f(); }); tellHere(); });
  }
  function poll() { if (polling || document.hidden || !ids().length) return; polling = true; askAll().then(function () { polling = false; }, function () { polling = false; }); }
  // {lv, text} for one screen.
  function word(id) {
    var x = stat[id], k = known()[id];
    if (!x) return { lv: 'wait', text: 'Checking' };
    if (x.state === 'key') return { lv: 'warn', text: 'Needs its code again' };
    if (x.state === 'off') return { lv: 'bad', text: 'Offline' + (k.seen ? '. Last seen ' + when(k.seen) : '') };
    if (!x.s.playing) return { lv: 'warn', text: 'On, but not playing' };
    if (x.s.problems.length) return { lv: 'warn', text: x.s.problems.join(' ') };
    return { lv: 'ok', text: 'Playing' + (x.s.board ? ' “' + x.s.board + '”' : '') };
  }
  function when(t) { var x = new Date(t), today = new Date().toDateString() === x.toDateString(); return (today ? '' : x.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ') + clock(t); }
  function summary() {
    var a = ids(), off = 0, bad = 0; a.forEach(function (id) { var x = stat[id]; if (!x) return; if (x.state === 'off') off++; else if (word(id).lv !== 'ok') bad++; });
    return !a.length ? '' : off ? off + (off === 1 ? ' screen offline' : ' screens offline') : bad ? bad + (bad === 1 ? ' screen needs a look' : ' screens need a look') : '';
  }
  // [width, height] as people see it: a TV on its side is tall even if it says 1920 x 1080.
  function seen(k) { var m = /^(\d+)x(\d+)$/.exec(k.size || ''); if (!m) return null; return /right|left/.test(k.turn || '') ? [+m[2], +m[1]] : [+m[1], +m[2]]; }
  function sizeText(k) {
    var s = seen(k); if (!s) return 'Size not known yet';
    return k.size.replace('x', ' × ') + (areaOf(k.turn) ? ', billboard' : s[1] > s[0] ? (/right|left/.test(k.turn || '') ? ', hangs on its side' : ', tall') : ', wide');
  }
  function fits(k, show) { show = show || d.show(); var s = seen(k), tall = show.shape !== 'wide'; return !s ? '' : s[1] > s[0] * 1.05 === tall ? 'Fits this board.' : show.keep ? 'This board keeps its ' + (tall ? 'tall' : 'wide') + ' layout, with empty edges.' : 'This board is ' + (tall ? 'tall' : 'wide') + ', so it is rearranged to fill the screen.'; }
  // A small button that only shows when something is wrong.
  function flag(quiet) {
    var b = h('button.flag', { onclick: function () { if (d.role() === 'staff') dialog(); else manage(); } }, 'Screens');
    flags.push(function () { if (!b.isConnected) return; var t = summary(); b.textContent = t || 'Screens'; b.classList.toggle('danger', !!t); b.hidden = quiet && !t; }); b.hidden = !!quiet;
    return b;
  }

  // ---- This computer: a message while the app is open
  var said1 = {}, missed = {};
  function tellHere() {
    if (host.android || !d.state().tell || !('Notification' in window) || Notification.permission !== 'granted') return;
    ids().forEach(function (id) {
      var x = stat[id], a = alerts(known()[id]), w = word(id), t = ''; if (!x) return; missed[id] = x.state === 'off' ? (missed[id] || 0) + 1 : 0;
      if (x.state === 'off') { if (missed[id] < 2) return; if (/o/.test(a)) t = 'This screen is offline.'; } else if (x.state === 'on' && !x.s.playing) { if (/p/.test(a)) t = 'It is on, but the board isn’t playing.'; } else if (x.state === 'on') t = x.s.problems.filter(function (p, i) { return a.indexOf(x.s.kinds[i]) >= 0; }).join('\n');
      if (t === (said1[id] || '')) return; said1[id] = t; if (t) try { new Notification(name(id), { body: t, tag: id, renotify: true, icon: 'icon.svg' }); } catch (e) { /* not possible here */ }
    });
  }
  // ---- The phone's own watcher
  function syncWatch(ask) {
    var s = d.state(); if (!host.android) return Promise.resolve('none');
    return host.watch(s.watch ? ids().map(function (id) { var k = known()[id]; return [id, k.addr, k.key, name(id).replace(/\s+/g, ' '), alerts(k) || '-'].join('\t'); }).join('\n') : '', ask);
  }

  // ---- Sending
  function withLock(show) { var p = d.state().pins; return Object.assign({}, show, { lock: (p && p.manager) || null }); }
  // What a board is, without what changes by itself: tells whether a screen has the newest version.
  function print(show) {
    var t = JSON.stringify(show, function (k, v) { if (k === 'last' || k === 'x0' || k === 'tillId') return undefined; if (v && v.data && v.data.key) { v = Object.assign({}, v); delete v[v.data.key]; } return v; }), n = 5381; for (var i = 0; i < t.length; i++) n = (n * 33 ^ t.charCodeAt(i)) >>> 0; return n.toString(36) + t.length;
  }
  // One board after another to each screen, so that the one sent last is the one that stays. Gives 'ok', 'key', 'failed', or 'gone' if the screen was forgotten.
  var line = {}, onWay = {};
  function send(id, show) {
    show = show || d.show(); var p = (line[id] || Promise.resolve()).then(function () { return sendNow(id, show); }); line[id] = p;
    p.then(function () { if (line[id] === p) delete line[id]; }); return p;
  }
  function sendNow(id, show) {
    var k = known()[id]; if (!k || !k.key) return 'gone'; var p = print(show); onWay[id] = show.id + p; // it may change while it is on its way
    return host.send(k.addr, k.key, withLock(show), mediaOf(show)).then(function (r) { if (r === 'key') stat[id] = { state: 'key' }; if (r === 'ok') { k.board = show.id; k.print = p; d.save(); } return r; }, function () { return 'failed'; }).then(function (r) { delete onWay[id]; return r; });
  }
  function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }

  function dialog() {
    var staff = d.role() === 'staff', show = d.show(), empty = !flowOrder(show).length, rows = {}, box = h('div.screens'), result = h('div.result', { role: 'status' }), all = h('button.primary.all'), near = h('div');
    var going = {}, done1 = {}, drawn = ''; // the screens that are being sent to, and what came of those since then
    function sendTo(list1) {
      list1 = list1.filter(function (id) { return !going[id]; }); if (!list1.length) return; if (!Object.keys(going).length) done1 = {};
      list1.forEach(function (id) { going[id] = true; }); result.className = 'result'; result.textContent = 'Sending…';
      Promise.all(list1.map(function (id) { rows[id].note.textContent = 'Sending…'; return send(id).then(function (r) { delete going[id]; if (r !== 'gone') done1[id] = r; if (rows[id]) rows[id].note.textContent = r === 'ok' ? 'Sent' : ''; }); })).then(function () {
        if (Object.keys(going).length) return; // the last one says how it went
        var l = Object.keys(done1).filter(function (id) { return known()[id]; }).map(function (id) { return [id, done1[id]]; }), ok = l.filter(function (x) { return x[1] === 'ok'; }), no = l.filter(function (x) { return x[1] !== 'ok'; }).map(function (x) { return name(x[0]); });
        result.className = 'result ' + (no.length ? 'bad' : 'good');
        result.textContent = (ok.length ? 'Sent to ' + (ok.length === 1 ? name(ok[0][0]) : ok.length + ' screens') + '. ' : '') + (no.length ? list(no) + ' did not get it and still ' + (no.length === 1 ? 'shows' : 'show') + ' the old board. Send again when ' + (no.length === 1 ? 'it is' : 'they are') + ' back.' : '');
        askAll().then(draw);
      });
    }
    function connect(addr, id, note, code) {
      note.textContent = 'Connecting…'; note.className = 'note';
      return host.pair(addr, code.replace(/\D/g, '')).then(function (r) {
        if (!/^[0-9a-f]{64}$/.test(r)) { note.textContent = r === 'wrong' ? 'That code isn’t right. Look at the screen again, it may have changed.' : 'The screen didn’t answer.'; note.className = 'note bad'; return; }
        var old = known()[id] || {}; known()[id] = Object.assign({}, old, { name: (found[id] || old).name || 'Screen', addr: addr, key: r, seen: Date.now() }); delete known()[id].print; delete stat[id]; d.save(); syncWatch(false); said.textContent = '';
        draw(); askOne(id).then(function () { draw(); if (!empty) sendTo([id]); });
      });
    }
    function codeForm(s, note) {
      var code = h('input', { placeholder: 'Code', inputmode: 'numeric', maxlength: 7, 'aria-label': 'Code shown on ' + s.name });
      return h('form.connect', { onsubmit: function (e) { e.preventDefault(); connect(s.addr, s.id, note, code.value); } }, code, h('button.primary', { type: 'submit' }, 'Connect'), h('span.soft', null, 'Enter the 6 numbers on that screen. Only needed once.'));
    }
    function draw() {
      var mine = ids(), fresh1 = staff ? [] : Object.keys(found).filter(function (id) { return !(known()[id] && known()[id].key); }), key = mine.map(function (id) { return id + (stat[id] && stat[id].state === 'key'); }).concat('|', fresh1).join();
      if (key !== drawn) { // rows are only made again when there are other screens: someone may be typing
        drawn = key; box.textContent = ''; rows = {};
        mine.forEach(function (id) {
          var r = rows[id] = { size: h('div.size'), state: h('div.how'), note: h('span.note'), name: h('b') };
          var gone = stat[id] && stat[id].state === 'key';
          box.appendChild(h('div.screen', null, r.name, !empty && !gone && h('button', { onclick: function () { sendTo([id]); } }, 'Send'), !staff && h('button.quiet', { onclick: function () { more(id); } }, 'More'), r.state, r.size, r.note, gone && !staff && codeForm({ id: id, addr: known()[id].addr, name: name(id) }, r.note)));
        });
        fresh1.forEach(function (id) { var s = found[id], note = h('span.note'); box.appendChild(h('div.screen', null, h('b', null, s.name), h('span.new', null, 'New'), h('div.size', null, sizeText({ size: (s.size || '').split(' ')[0], turn: (s.size || '').split(' ')[1] })), codeForm(s, note), note)); });
      }
      mine.forEach(function (id) { var r = rows[id], w = word(id); if (!r) return; r.name.textContent = name(id); r.state.textContent = ''; r.state.appendChild(statusLine(w.lv, w.text));
        var t = sizeText(known()[id]) + '|' + fits(known()[id]) + show.keep; if (r.size.t === t) return; r.size.t = t; r.size.textContent = ''; r.size.appendChild(document.createTextNode(sizeText(known()[id]) + '. ' + fits(known()[id]))); if (!empty && seen(known()[id])) r.size.appendChild(h('button.quiet', { onclick: function () { d.preview(seen(known()[id])); } }, 'Preview')); });
      near.textContent = mine.length || fresh1.length ? '' : staff ? 'No screen is connected yet. The manager can connect one.' : 'Looking for screens… Open Display Board Studio on the TV and choose “Use this as the screen”.';
      all.hidden = empty || !mine.length; all.textContent = mine.length === 1 ? 'Send “' + show.name + '” to ' + name(mine[0]) : 'Send “' + show.name + '” to all ' + mine.length + ' screens';
    }
    all.onclick = function () { sendTo(ids()); };
    var addr = h('input', { placeholder: 'For example 192.168.1.20', 'aria-label': 'IP address of the screen', autocapitalize: 'off' }), said = h('span.note');
    var body = h('div', null, empty && h('p.soft', null, 'This board has no cards yet, so there is nothing to send.'), all, result, box, near,
      !staff && [h('h3', null, 'Add a screen by its IP address'), h('form.connect', { onsubmit: function (e) {
        e.preventDefault(); var a = addr.value.trim(); if (!a) return; said.textContent = 'Looking…'; said.className = 'note';
        host.screens(a).then(function (l) {
          if (!l.length) { said.textContent = 'Nothing answered there. Is Display Board Studio open on that screen?'; said.className = 'note bad'; return; }
          found[l[0].id] = l[0]; if (known()[l[0].id]) known()[l[0].id].addr = l[0].addr; said.textContent = known()[l[0].id] ? l[0].name + ' is already in the list.' : 'Found ' + l[0].name + '. Enter its code above.'; draw();
        });
      } }, addr, h('button', { type: 'submit' }, 'Find'), said, h('span.soft', null, 'The screen shows its address and its code on its first page.'))],
      !staff && h('div.buttons', null, h('button', { onclick: manage }, 'Manage displays'), h('button', { onclick: d.share }, 'Phone version with QR code')),
      host.android && !staff && h('label.check', null, h('input', { type: 'checkbox', checked: !!d.state().watch, onchange: function () {
        var me = this; d.state().watch = me.checked; d.save();
        syncWatch(me.checked).then(function (r) { if (me.checked && r !== 'ok') { me.checked = false; d.state().watch = false; d.save(); syncWatch(false); d.toast('Notifications are switched off for this app. Allow them in the phone’s settings.', true); } });
      } }), 'Send this phone a notification when something is wrong'));
    draw(); d.dialog('Screens', body);
    (function again() { if (!body.isConnected) return; Promise.all([find(), askAll()]).then(function () { draw(); setTimeout(again, 3000); }); })();
  }

  // ---- One screen: the internet link, and forgetting it
  var LINK = { wait: 'The screen is looking at the link now.', ok: 'The screen reads this link once a minute.', gone: 'There is no file at that link.', 'private': 'That link is private. It must be open to anyone who has it.', bad: 'The link works, but it isn’t a Display Board Studio file. Many sites give a page instead of the file: use the direct link.',
    dns: 'The screen can’t find that address. Is it on the internet?', connect: 'The screen can’t reach that address.', timeout: 'That address takes too long to answer.', cert: 'The security certificate there isn’t trusted.', big: 'That file is too big (the limit is 300 MB).', http: 'The other side reported an error.' };
  // Sharing links of well-known places open a page; this makes them give the file itself.
  function direct(u) {
    u = u.trim(); if (u && !/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
    var m = u.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)/);
    if (m) return 'https://drive.google.com/uc?export=download&id=' + m[1];
    if (/^https:\/\/(www\.)?dropbox\.com\//.test(u)) return /[?&]dl=0/.test(u) ? u.replace(/([?&])dl=0/, '$1dl=1') : /[?&]dl=1/.test(u) ? u : u + (u.indexOf('?') < 0 ? '?' : '&') + 'dl=1';
    if (/\/(index\.php\/)?s\/[A-Za-z0-9]{10,}$/.test(u)) return u + '/download'; // Nextcloud
    return u;
  }
  function more(id) {
    var k = known()[id], s = stat[id] && stat[id].s, input = h('input', { inputmode: 'url', autocapitalize: 'off', value: s ? s.url : '', placeholder: 'https://…', 'aria-label': 'Link to the board file' }), note = h('p.soft', { role: 'status' }, s && s.url ? LINK[s.link] || '' : '');
    function set(u) {
      note.textContent = 'Telling the screen…'; note.className = 'soft';
      host.ask('link', k.addr, k.key, u).then(function (r) {
        if (r !== 'ok') { note.textContent = 'The screen didn’t answer. It must be on this network when you set this up.'; note.className = 'error'; return; }
        if (!u) { input.value = ''; note.textContent = 'Switched off. The screen keeps the board it has.'; return; }
        input.value = u; var n = 0;
        (function look() { if (!body.isConnected || n++ > 40) return; askOne(id).then(function () { var x = stat[id] && stat[id].s; if (!x) return; note.textContent = LINK[x.link] || ''; note.className = x.link === 'ok' ? 'good' : x.link === 'wait' ? 'soft' : 'error'; if (x.link === 'wait') setTimeout(look, 1500); }); })();
      });
    }
    var sized = h('p', null, sizeText(k)), hang = h('select', { 'aria-label': 'How it hangs', onchange: function () {
      if (this.value === 'bill') { form.hidden = false; return; } form.hidden = true; tellTurn(this.value);
    } }, hangOptions(k.turn)), form = areaForm(k.turn, tellTurn, d.show().bill);
    function tellTurn(v) {
      told.textContent = 'Telling the screen…'; told.className = 'soft';
      host.ask('turn', k.addr, k.key, v).then(function (r) { told.textContent = r === 'ok' ? areaOf(v) ? 'Done. Look at the billboard: the board must fill it exactly.' : 'Done. Look at the screen: if the board is upside down, choose the other side.' : r === '' ? '' : 'The screen didn’t answer. Is it on, with the newest version?'; told.className = r === 'ok' ? 'good' : 'error'; setTimeout(function () { askOne(id).then(function () { sized.textContent = sizeText(k); }); }, 1500); });
    }
    var told = h('p.soft', { role: 'status' }, 'Only needed if the TV hangs on its side and shows the board lying down. Boards then fit the tall screen by themselves.');
    var body = h('div', null, h('h3', null, 'How it hangs'), sized, hang, form, told, h('h3', null, 'Update it over the internet'),
      h('p', null, 'Change the board from anywhere, also when nobody is there. The screen reads a file at a link you choose and plays it when it changes.'),
      h('ol', null, h('li', null, 'Save the board as a file: ', h('button.quiet', { onclick: function () { d.exportBoard(); } }, 'Save “' + d.show().name + '”')),
        h('li', null, 'Put the file on your website, Dropbox, Nextcloud or company server, and copy its link.'), h('li', null, 'Paste the link here.')),
      h('form.connect', { onsubmit: function (e) {
        e.preventDefault(); var u = direct(input.value); if (!u) return set('');
        if (!/^https:\/\/[^\s]+$/.test(u) && !/^http:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[^\s]*$/.test(u)) { note.textContent = 'Use a link that starts with https://'; note.className = 'error'; return; }
        set(u);
      } }, input, h('button.primary', { type: 'submit' }, 'Use this link')), note,
      s && s.url && h('button.quiet', { onclick: function () { set(''); } }, 'Stop using a link'),
      h('p.soft', null, 'Later, save the board again and replace that file. The screen changes within a minute or two; if the site can’t say when a file changed, within 15 minutes. Anyone who has the link can open the file.'),
      h('div.end', null, h('button.danger', { onclick: function () { delete known()[id]; delete stat[id]; d.save(); syncWatch(false); if (d.dialog.close) d.dialog.close(); if (!board.on()) dialog(); } }, 'Forget this screen')));
    d.dialog(name(id), body);
  }

  // ---- Notices
  function local(t) { var x = new Date(t - new Date(t).getTimezoneOffset() * 60000); return x.toISOString().slice(0, 16); }
  function notices(only) {
    var mine = ids(); only = typeof only === 'string' ? only : null; if (!mine.length) { d.toast('Connect a screen first.', true); return dialog(); }
    var look = 'strip', time = 'now', picked = {}, now = Date.now(); mine.forEach(function (id) { picked[id] = !only || id === only; });
    var text = h('input', { maxlength: 120, 'aria-label': 'Notice', placeholder: 'For example: Closed today' }), extra = h('textarea', { maxlength: 300, rows: 2, 'aria-label': 'More words', placeholder: 'More words, if you like' });
    var from = h('input', { type: 'datetime-local', value: local(now + 3600000), 'aria-label': 'From' }), to = h('input', { type: 'datetime-local', value: local(now + 7200000), 'aria-label': 'Until' });
    var until = h('select', { 'aria-label': 'Until' }, [['0', 'Until I take it off'], ['15', 'For 15 minutes'], ['60', 'For 1 hour'], ['240', 'For 4 hours']].map(function (x) { return h('option', { value: x[0] }, x[1]); }));
    var note = h('p', { role: 'status' }), listed = h('div'), go = h('button.primary.all', { onclick: put }), looks = h('div.seg'), times = h('div.seg'), whenBox = h('div');
    function seg(box, items, get, set) { box.textContent = ''; items.forEach(function (x) { box.appendChild(h('button' + (get() === x[0] ? '.on' : ''), { onclick: function () { set(x[0]); draw(); } }, x[1])); }); }
    function draw() {
      seg(looks, [['strip', 'Notice: strip at the bottom'], ['alert', 'Emergency: whole screen, red']], function () { return look; }, function (v) { look = v; });
      seg(times, [['now', 'Now'], ['later', 'At a set time']], function () { return time; }, function (v) { time = v; });
      whenBox.textContent = ''; if (time === 'now') whenBox.appendChild(until); else whenBox.appendChild(h('div.two', null, h('label.f', null, h('span', null, 'From'), from), h('label.f', null, h('span', null, 'Until'), to)));
      go.textContent = time === 'now' ? 'Show it now' : 'Plan it';
    }
    function say(t, bad) { note.textContent = t; note.className = bad ? 'error' : 'good'; }
    // The same words to several screens; says which ones did not get them.
    function each(list1, body, done) {
      return Promise.all(list1.map(function (id) { var k = known()[id]; return host.ask('notice', k.addr, k.key, body).then(function (r) { return r === 'ok' ? null : name(id); }); })).then(function (l) {
        l = l.filter(Boolean); say((l.length < list1.length ? done : '') + (l.length ? ' ' + list(l) + ' did not answer.' : ''), l.length); return load();
      });
    }
    function put() {
      var n = { id: d.uid(), text: text.value.trim(), more: extra.value.trim(), look: look, from: 0, to: 0 }, on = mine.filter(function (id) { return picked[id]; });
      if (!n.text) { say('Write the notice first.', true); text.focus(); return; }
      if (!on.length) return say('Choose at least one screen.', true);
      if (time === 'now') n.to = +until.value ? Date.now() + until.value * 60000 : 0;
      else { n.from = new Date(from.value).getTime(); n.to = new Date(to.value).getTime(); if (!(n.from < n.to)) return say('The end must be after the start.', true); if (n.to < Date.now()) return say('That time is already over.', true); }
      say('Sending…'); each(on, n.id + '\n' + JSON.stringify(n), time === 'now' ? 'It is on the screen now.' : 'Planned. The screen shows it at that time by itself.');
    }
    function load() {
      return Promise.all(mine.map(function (id) { var k = known()[id]; return host.ask('notice', k.addr, k.key, '').then(function (t) { return [id, t]; }); })).then(function (l) {
        var by = {};
        l.forEach(function (x) { if (x[1].slice(0, 4) !== 'list') return; x[1].split('\n').slice(1).forEach(function (line) { try { var n = JSON.parse(line.slice(line.indexOf('\t') + 1)); if (!n.to || n.to > Date.now()) (by[n.id] = by[n.id] || { n: n, on: [] }).on.push(x[0]); } catch (e) { /* not one of ours */ } }); });
        listed.textContent = '';
        var all1 = Object.keys(by).map(function (k) { return by[k]; }); if (all1.length) listed.appendChild(h('h3', null, 'On your screens'));
        all1.forEach(function (x) {
          var n = x.n, live1 = noticeOn(n);
          listed.appendChild(h('div.screen', null, h('b', null, n.text), h('button' + (live1 ? '.primary' : ''), { onclick: function () { say('Sending…'); each(x.on, n.id + '\n', 'Taken off.'); } }, 'Take it off'),
            h('span.soft', null, (live1 ? 'Showing now' : 'From ' + when(n.from)) + (n.to ? ', until ' + when(n.to) : '') + (mine.length > 1 ? ', on ' + list(x.on.map(name)) : ''))));
        });
      });
    }
    draw(); load();
    d.dialog('Notice', h('div', null, listed, h('h3', null, 'New notice'), h('div.buttons', null, ['Closed today', 'Back in 10 minutes', 'Please leave the building'].map(function (t) { return h('button', { onclick: function () { text.value = t; if (/leave/.test(t)) { look = 'alert'; draw(); } } }, t); })),
      h('div.f', null, text), h('div.f', null, extra), looks, times, whenBox,
      mine.length > 1 && h('div', null, h('h3', null, 'Where'), mine.map(function (id) { return h('label.check', null, h('input', { type: 'checkbox', checked: picked[id], onchange: function () { picked[id] = this.checked; } }), name(id)); })), go, note));
  }

  // ---- The quick page for staff: prices, sold out and numbers, nothing else
  function staff() {
    var old = document.querySelector('.home'); if (old) old.remove();
    var show = d.show(), state = d.state(), body = h('div.v-page.quick'), page = h('div.home.viewer', null, body);
    function row(r, type) {
      if (r.head) return h('h3', null, r.name);
      var k = type === 'menu' ? 'price' : 'value';
      return h('div.qrow', null, h('span', null, r.name || r.address), h('input', { value: r[k] || '', 'aria-label': (type === 'menu' ? 'Price of ' : '') + r.name, inputmode: type === 'menu' ? 'decimal' : 'text', oninput: function () { var v = this.value; d.change(function () { r[k] = v; }, 'q' + k + r.name); } }),
        type === 'menu' && h('label.check', null, h('input', { type: 'checkbox', checked: !!r.off, onchange: function () { var v = this.checked; d.change(function () { r.off = v; }); } }), 'Sold out'));
    }
    var parts = liveParts(show.slides).filter(function (s) { return /^(menu|numbers|workload)$/.test(s.type); });
    body.appendChild(h('div.brand', null, h('img', { src: 'icon.svg', alt: '' }), 'Display Board Studio', h('button.plain', { onclick: d.lockNow }, 'Lock')));
    body.appendChild(h('h1', null, 'Quick update'));
    if (state.shows.length > 1) body.appendChild(h('select', { 'aria-label': 'Board', onchange: function () { d.pick(this.value); staff(); } }, state.shows.map(function (s) { return h('option', { value: s.id, selected: s === show }, s.name); })));
    parts.forEach(function (s) {
      body.appendChild(h('section', null, h('h2', null, s.title || s.name || 'List'), linkOn(s) ? h('p', null, 'This list comes from a link. Change it there.') : (s.rows || []).map(function (r) { return row(r, s.type); })));
    });
    if (!parts.length) body.appendChild(h('p', null, 'This board has no prices or numbers to change.'));
    body.appendChild(h('div.v-actions', null, h('button.primary', { onclick: dialog }, 'Send to screens'), h('button', { onclick: notices }, 'Notice'), flag()));
    document.body.appendChild(page); flags.forEach(function (f) { f(); });
  }
  var board = managePart({ d: d, ids: ids, known: known, found: found, stat: stat, name: name, alerts: alerts, word: word, find: find, askAll: askAll, askOne: askOne, send: send, print: print, sizeText: sizeText, seen: seen, fits: fits, more: more, notices: notices, sync: syncWatch, list: list, phone: function (on) { return syncWatch(on); } });
  function manage() { if (d.dialog.close) d.dialog.close(); board.open(); }
  setInterval(poll, 30000);
  return { print: print, send: send, having: function (show) { var p = print(show); return ids().filter(function (id) { return onWay[id] === show.id + p || (known()[id].board === show.id && known()[id].print === p); }); }, manage: manage, back: board.close, dialog: dialog, notices: notices, staff: staff, flag: flag, poll: poll, sync: syncWatch, any: function () { return ids().length > 0; }, count: function () { return ids().length; } };
}
