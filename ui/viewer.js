'use strict';
// This device as a screen: only a page view. Plays the show it was sent, for as long as it is open.
(function () {
  host.screen = true;
  var app = document.getElementById('app'), show = null, info = {}, note = '', notices = [], locked = null;
  function read() {
    return host.load().then(function (t) { var old = locked; show = t ? JSON.parse(t) : null; if (show) { window.live = live = {}; owners = {}; }
      if (!show) return;
      // A board from a file or the internet says nothing about the PIN: then the one from before still counts.
      if (show.lock === undefined && old) { show.lock = old; host.save(JSON.stringify(show)); }
      locked = show.lock || null; });
  }
  function readNotices() {
    return host.notices().then(function (t) {
      notices = t.split('\n').map(function (l) { try { return JSON.parse(l.slice(l.indexOf('\t') + 1)); } catch (e) { return null; } }).filter(function (n) { return n && n.id && n.text; });
      player.notices(notices);
    });
  }
  // "3/6": the number this card has on the board, and how many there are.
  function place(s) { var l = show ? flowOrder(show) : [], i = l.indexOf(s); return i < 0 ? '' : i + 1 + '/' + l.length; }
  // Tells the board makers how it goes: see Screen::report in src/screens.rs.
  function report() {
    var out = [player.on() ? 'playing' : 'open', show ? show.name : '', ''], now = player.now(), t = Date.now();
    if (now) out[2] = now.name || now.title || '';
    if (show) (show.watch || []).forEach(function (w) { // the letter after the tab: v for numbers, so that everyone can choose what to hear about
      var t1 = watchText(w), l = live[w.id], at = w.data && w.data.last && w.data.last.at; if (t1) out.push(t1 + (w.type === 'text' ? '\tv' : ''));
      else if (w.type === 'text' && l && l.error && at && t - at > 900000) out.push((w.name || 'A number') + ' could not be read since ' + clock(at) + '.');
    });
    if (show) liveParts(show.slides).forEach(function (s) {
      var l = live[s.id]; if (!l) return;
      if (s.type === 'servers') (s.rows || []).forEach(function (r) {
        var c = l.checks && l.checks[(r.address || '').trim()];
        if (c && c.state === 'down' && t - c.since > 60000) out.push((r.name || r.address) + ' is not working.');
      });
      var at = l.at || (s.link && s.link.last && s.link.last.at);
      if (linkOn(s) && l.error && at && t - at > 900000) out.push('“' + (s.title || 'A list') + '” has not been updated since ' + clock(at) + '.');
    });
    var dots = window.devicePixelRatio || 1, area = areaOf(info.turn); out[2] = String(out[2]).replace(/\s+/g, ' ') + '\t' + (area ? area.w + 'x' + area.h : Math.round(screen.width * dots) + 'x' + Math.round(screen.height * dots)) + '\t' + (info.turn || (show && show.shape === 'turned' && screen.width > screen.height ? 'right' : '')) + '\t' + place(now);
    host.report(out.map(function (x) { return String(x).replace(/[^\S\t]+/g, ' '); }).join('\n')).catch(function () {});
  }
  function play(noFull) { player.start(show || { id: 'none', name: '', shape: 'wide', theme: 'slate', first: null, slides: [] }, null, stopped, noFull, 'Screen settings', null, { fit: true, turn: info.turn }); report(); }
  // Pictures and videos of boards before this one go away.
  function tidy() { if (show) host.clean(mediaOf(show)).catch(function () {}); }
  // How this screen hangs: the pages turn with it.
  function hang() { return host.info().then(function (i) { info = i; ['right', 'left', 'over'].forEach(function (t) { document.body.classList.toggle('turn-' + t, i.turn === t); }); if (player.on()) player.turn(i.turn); }); }
  function stopped() {
    report();
    if (!locked) return home();
    app.textContent = ''; lock.page('Enter the manager PIN', { manager: locked }, home, function () { play(); });
  }
  function home() {
    return host.info().then(function (i) {
      info = i;
      var field = h('input', { value: i.name, maxlength: 40, 'aria-label': 'Name of this screen', onchange: function () { host.rename(this.value.trim() || 'Screen').then(home); } });
      function hangs(v) { host.hang(v).then(hang).then(home).then(report); }
      var form = areaForm(i.turn, hangs, show && show.bill);
      app.className = 'viewer'; app.textContent = '';
      app.appendChild(h('div.v-page', null,
        h('div.brand', null, h('img', { src: 'icon.svg', alt: '' }), 'Display Board Studio'),
        h('h1', null, show ? 'Ready to play “' + show.name + '”' : 'Waiting for your first board'),
        h('div.v-actions', null,
          show && h('button.primary', { onclick: function () { play(); } }, 'Play'),
          h('button', { onclick: open }, 'Open a file')),
        note && h('p.error', null, note),
        h('div.v-pair', null,
          h('p', null, 'To send to this screen, open Display Board Studio on your phone or computer, on the same Wi‑Fi. Press “Send to screen” there and enter this code:'),
          h('strong', null, i.code.slice(0, 3) + ' ' + i.code.slice(3)),
          h('p.soft', null, i.address ? 'Address, if it is asked for: ' + i.address : 'This device isn’t connected to a network.')),
        h('label.v-name', null, 'Name of this screen', field),
        h('label.v-name', null, 'How this screen hangs', h('select', { onchange: function () { form.hidden = this.value !== 'bill'; if (form.hidden) hangs(this.value); } }, hangOptions(i.turn))), form,
        h('p.soft', null, h('button.plain', { onclick: function () { host.mode('board'); } }, 'Make or edit boards on this device'))));
      if (note) note = '';
      var b = app.querySelector('button'); if (b) b.focus();
    });
  }
  function open() {
    host.importShow(function () {}).then(function (s) {
      if (!s) return;
      return host.save(JSON.stringify(s)).then(read).then(function () { play(); });
    }).catch(function (e) { note = e.message; home(); });
  }
  liveChanged = function (s) { player.redraw(s); };
  host.listen(function () {
    read().then(function () { var p = document.querySelector('.lockpage'); if (p) p.remove(); if (player.on()) player.swap(show); else play(true); report(); tidy(); });
  }, function (lost) { document.getElementById('toast').textContent = lost && !player.on() ? 'Display Board Studio was closed. Open it again.' : ''; }, function () {
    hang().then(report); readNotices().then(function () { if (!player.on() && notices.some(noticeOn)) { var p = document.querySelector('.lockpage'); if (p) p.remove(); play(true); } });
  });
  setInterval(report, 10000);
  // Another card came up: say so at once.
  var last = null; setInterval(function () { var s = player.now(); if (s !== last) { last = s; if (s) report(); } }, 500);
  // A new code replaces the old one after wrong guesses.
  setInterval(function () { if (!player.on() && !document.querySelector('.lockpage') && document.activeElement.tagName !== 'INPUT') host.info().then(function (i) { if (i.code !== info.code || i.address !== info.address) home(); }, function () {}); }, 5000);
  fontsReady().then(hang).then(readNotices).catch(function () {}).then(read).catch(function () { note = 'The saved board could not be read. Send it again.'; }).then(function () {
    boot.works();
    tidy();
    if (show || notices.some(noticeOn)) play(true); else home();
    report();
  });
})();
