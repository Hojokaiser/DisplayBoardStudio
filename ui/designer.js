'use strict';
// Making boards: drag cards onto the flow, fill them in, send them to a screen.
(function () {
  var $app = document.getElementById('app'), $toast = document.getElementById('toast');
  var state, show, sel = null, view = { x: 60, y: 90, z: 1 }, undo = [], redo = [], lastKey = '', saveTimer, saveState = 'Saved';
  var $canvas, $world, $lines, $panel, $preview, $save, $undo, $redo, $empty, cards = {};
  var KINDS = {
    page: ['Build a page', 'Your own layout, with movement', '#ff8fb8'],
    menu: ['Menu', 'Dishes and prices', '#ffc21a'], advert: ['Picture or video', 'Adverts and messages', '#5cb8ff'],
    numbers: ['Numbers', 'Sales, targets, any figures', '#8fd16a'], workload: ['Workload', 'Who has how much to do', '#ff9a6b'],
    servers: ['Server check', 'What is working, what isn’t', '#c3a5ff'],
    choice: ['Choice', 'Other cards at other times. Customers don’t see it', '#5fd6c4']
  };
  var ICON = { till: 'M4 10h16v10H4zM7 10V4h10v6M8 14h2M12 14h4M8 17h8', tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.1', link: 'M10 14a4 4 0 005.600 0l3-3a4 4 0 00-5.600-5.600L12 6.500M14 10a4 4 0 00-5.600 0l-3 3A4 4 0 0011 18.600l1-1', page: 'M4 4h16v16H4zM4 10h16M11 10v10', menu: 'M5 6h9M5 12h9M5 18h9M18 6h1M18 12h1M18 18h1', advert: 'M4 5h16v14H4zM10 9l5 3-5 3z', numbers: 'M5 19V11M12 19V5M19 19v-6',
    workload: 'M4 6h14M4 12h9M4 18h16', servers: 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.1M8 16h.1',
    boards: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', schedule: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', look: 'M12 4a8 8 0 100 16c2 0 2-1.500 1.400-2.600C12.800 16 13.500 15 15 15h2a3 3 0 003-3c0-4.500-3.600-8-8-8zM8 11h.1M11 8h.1M15 8.500h.1',
    undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10H9', notice: 'M4 10v4h3l7 4V6l-7 4zM17.500 9.500a4 4 0 010 5', video: 'M4 6h11v12H4zM15 11l5-3v8l-5-3', play: 'M8 5l11 7-11 7z', send: 'M4 5h16v11H4zM9 20h6M12 13V8M9.500 10.500L12 8l2.500 2.500',
    redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 000 10h5', animate: 'M4 17c4 0 4-10 8-10s4 10 8 10', tidy: 'M4 4v16M8 7h12M8 12h7M8 17h10' };

  // New ids for a copy and everything in it: live values and countdowns are kept by id.
  function renew(c) { c.id = uid(); (c.els || []).forEach(renew); (c.rows || []).forEach(function (r) { if (r.id) r.id = uid(); }); return c; }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3); }
  ICON.choice = 'M3 12h6M9 12l6-6h5M9 12h11M9 12l6 6h5'; ICON.campaign = 'M5 20l1.300-4A8 8 0 119 18.700zM9 10h6M9 13h4';
  function icon(kind) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[kind] || EICON[kind]); s.appendChild(p); return s;
  }
  function toast(t, bad) { $toast.textContent = t; $toast.className = bad ? 'bad on' : 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { $toast.className = ''; }, bad ? 7000 : 3000); }

  // ---- Examples, so that nothing starts empty
  function sample(type) {
    var s = { id: uid(), type: type, secs: 12, x: 0, y: 0, next: null };
    if (type === 'page') { s.name = 'New page'; s.els = layout('Special offer'); }
    if (type === 'menu') { s.title = 'Today’s menu'; s.rows = [{ name: 'Mains', head: true }, { name: 'Beef burger', desc: 'With chips and salad', price: '95.00' },
      { name: 'Grilled chicken', desc: 'Lemon and herb', price: '110.00' }, { name: 'Garden pasta', desc: '', price: '85.00' }, { name: 'Drinks', head: true },
      { name: 'Coffee', desc: '', price: '28.00' }, { name: 'Fresh juice', desc: '', price: '35.00' }]; }
    if (type === 'advert') { s.title = 'Your advert here'; s.text = 'Add a picture or video, or just use words'; }
    if (type === 'numbers') { s.title = 'Today'; s.rows = [{ name: 'Sales', value: '128' }, { name: 'New customers', value: '14' }, { name: 'Open tickets', value: '23', warn: '20', bad: '40' }, { name: 'On time', value: '97', unit: '%', warn: '95', bad: '90' }]; }
    if (type === 'workload') { s.title = 'Team workload'; s.rows = [{ name: 'Person 1', value: '6', max: '10' }, { name: 'Person 2', value: '9', max: '10' }, { name: 'Person 3', value: '12', max: '10' }]; }
    if (type === 'choice') { delete s.secs; s.other = null; s.paths = partsOf(show).slice(0, 3).map(function (p) { return { id: uid(), name: p.name, when: { part: p.id, from: p.from, to: p.to, days: [] }, to: null }; }); }
    if (type === 'servers') { s.title = 'Server check'; s.pc = true; s.rows = [{ name: 'Website', address: '' }]; s.every = 30; }
    return s;
  }
  // Elements with a list start with the same examples as the cards.
  function element(type, more) {
    var e = Object.assign({ id: uid(), type: type, x: 30, y: 30 }, JSON.parse(JSON.stringify(ELEMENTS[type][1])), more || {});
    if (FIELDS[type]) { var ex = sample(type); e.rows = ex.rows; if (type === 'servers') { e.pc = true; e.every = 30; } }
    return e;
  }
  function elements(list) { return list.map(function (l) { return element(l[0], Object.assign({ x: l[1], y: l[2], w: l[3], h: l[4] }, l[5])); }); }
  function layout(name) { return elements(LAYOUTS[name]); }
  // A board from a newer version can have cards and things that this one doesn't know. They stay on it as they are, and show nothing here.
  function meet(s) {
    function add(o, t, v) { if (!o[t]) Object.defineProperty(o, t, { value: v }); } // not in the lists to choose from
    s.slides = s.slides.filter(function (c) { return c && c.type; });
    s.slides.forEach(function (c) { if (!c.id) c.id = uid(); add(KINDS, c.type, ['From a newer version', '', '#7a8699']); add(ICON, c.type, ICON.page); if (c.els) c.els = c.els.filter(function (e) { return e && e.type; }); (c.els || []).forEach(function (e) { if (!e.id) e.id = uid(); add(ELEMENTS, e.type, ['From a newer version', {}]); add(ICON, e.type, EICON[e.type] || ICON.page); }); });
  }
  function newShow(name) { return useBrand({ id: uid(), name: name, shape: 'wide', theme: 'slate', first: null, slides: [] }); }

  // ---- Changing things: every change can be undone and is saved by itself
  function before(key) {
    if (key && key === lastKey) return;
    lastKey = key || '';
    undo.push(JSON.stringify(state)); var all = undo.reduce(function (n, t) { return n + t.length; }, 0); while (undo.length > 60 || (all > 2e7 && undo.length > 5)) all -= undo.shift().length; redo = [];
    $undo.disabled = false; $redo.disabled = true;
  }
  // dirty: something isn't on its way to the disk yet. Saves go one after the other, so an older one can't win.
  var dirty = false, saving = null, saveAt = 0, away = false;
  function save(quiet) {
    if (away) return;
    if (!quiet) { saveState = 'Saving…'; $save.textContent = saveState; }
    var at = Date.now() + (quiet ? 1500 : 350); dirty = true;
    if (quiet && saveTimer && saveAt <= at) return; // live values never hold up a real change
    clearTimeout(saveTimer); saveAt = at; saveTimer = setTimeout(flush, at - Date.now());
  }
  function flush(last) {
    last = last === true; clearTimeout(saveTimer); saveTimer = 0;
    if (away || !state || !(dirty || (last && saving))) return saving || Promise.resolve();
    if (saving && !last) return saving.then(flush);
    dirty = false;
    var p = saving = host.save(JSON.stringify(state), last).then(function () { if (!dirty) { $save.textContent = 'Saved'; $save.className = 'saved'; } },
      function () { dirty = true; $save.textContent = 'Not saved'; $save.className = 'saved bad'; toast('Your changes could not be saved. Is the disk full, or was Display Board Studio closed?', true); }).then(function () { if (saving === p) saving = null; });
    return p;
  }
  // Closing the window must not lose the last change. A board too big to send while closing asks first, and is saved meanwhile.
  function leaving(e) {
    if (away) return; if (inline.typing()) inline.finish();
    if (!(dirty || saving)) return; var big = new Blob([JSON.stringify(state)]).size > 60000; flush(!big); if (big) { e.preventDefault(); e.returnValue = ''; }
  }
  // Only one window makes boards at a time: the newest. The others save what they have and wait.
  var others = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('display-board-studio');
  function takeOver() {
    if (!others) return Promise.resolve();
    return new Promise(function (ok) {
      var end = setTimeout(ok, 250);
      others.onmessage = function (e) {
        if (e.data === 'wait') { clearTimeout(end); end = setTimeout(ok, 5000); } else if (e.data === 'yours') { clearTimeout(end); ok(); } else if (e.data === 'mine') giveUp();
      };
      others.postMessage('mine');
    });
  }
  function giveUp() {
    if (away || !state) return; others.postMessage('wait'); if (inline.typing()) inline.finish();
    flush().then(function () { return dirty ? flush() : null; }).then(function () {
      away = true; others.postMessage('yours');
      document.body.appendChild(h('div.elsewhere', { role: 'alertdialog', 'aria-label': 'Open in another window' }, h('div', null, h('h2', null, 'Your boards are open in another window'), h('p', null, dirty ? 'The last change here could not be saved. Close this window, or carry on here with what was saved before.' : 'Everything from this window is saved. Close it, or carry on here.'), h('button.primary', { onclick: function () { location.reload(); } }, 'Carry on here'))));
    });
  }
  function change(fn, key) { before(key); fn(); save(); }
  function goBack() { step(undo, redo); }
  function goOn() { step(redo, undo); }
  function step(a, b) {
    if (!a.length) return; b.push(JSON.stringify(state));
    // Screens, PINs and the like are not part of what Undo takes back.
    var was = state; state = JSON.parse(a.pop()); ['tools', 'mine', 'grid', 'strip', 'tell', 'screens', 'pins', 'brand', 'watch', 'campaigns', 'formats', 'remind', 'till', 'told'].forEach(function (k) { if (was[k] !== undefined) state[k] = was[k]; else delete state[k]; }); lastKey = ''; var back = pg && [pg.id, pel], list = lists.card() && lists.card().id; pickShow(state.current, true);
    if (back && card(back[0])) { if (card(back[0]).type === 'page') { design(card(back[0])); if (part(back[1])) pick(back[1]); } else openCard(card(back[0])); }
    if (list && card(list)) openCard(card(list));
    $undo.disabled = !undo.length; $redo.disabled = !redo.length; save();
  }

  // ---- Flow
  function size() { var r = ratio(); if (show.bill) return r >= 1 ? { w: 264, t: Math.max(40, 264 / r) } : { w: Math.max(110, 277.3 * r), t: 277.3 }; return show.shape === 'wide' ? { w: 264, t: 148.5 } : { w: 156, t: 277.3 }; }
  function ratio() { var p = baseOf(show); return p[0] / p[1]; }
  var FOOT = 70, GAP = 64;
  function port() { return size().t / 2; }
  function card(id) { return slideOf(show, id); }
  function into(id) { return show.slides.filter(function (s) { return s.next === id; }); }
  function lane(x) { return x && x.of ? x : null; } // a place in the flow is a card, the start of a path {of: choice, lane: n}, or null for the start
  function detach(s) { // take a card out of the flow and close the gap
    show.slides.filter(isChoice).forEach(function (c) { lanesOf(c).forEach(function (l, i) { if (l.to === s.id) setLane(c, i, s.next === s.id ? null : s.next); }); });
    into(s.id).forEach(function (p) { p.next = s.next === p.id ? null : s.next; });
    if (show.first === s.id) show.first = s.next;
    s.next = null;
  }
  function insertAfter(s, prev) { // prev: a card, or null for the start
    if (lane(prev)) { s.next = lanesOf(prev.of)[prev.lane].to; return setLane(prev.of, prev.lane, s.id); }
    s.next = prev ? prev.next : show.first;
    if (prev) prev.next = s.id; else show.first = s.id;
  }
  function last() { var o = flowRows(show), l = o[o.length - 1]; return l ? l.s : null; }
  function append(s) { var l = last(); if (l && l.next) { insertAfter(s, l); } else if (l) l.next = s.id; else show.first = s.id; }
  function tidy() {
    var x = 0, o = flowAll(show), w = size().w, low = layFlow(show, { w: w, t: size().t, foot: FOOT, gap: GAP }).low;
    show.slides.forEach(function (s) { if (o.indexOf(s) < 0) { s.x = x; s.y = low + 120; x += wideOf(s) + 40; } });
  }
  function wideOf(s) { return isChoice(s) ? Math.max(size().w, CHOICE.wide) : size().w; }
  function tallOf(s) { return isChoice(s) ? choiceTall(s) : size().t + FOOT; }
  function add(type, extra, where) {
    var s = Object.assign(sample(type), extra || {});
    show.slides.push(s);
    if (where && where.line !== undefined) insertAfter(s, where.line); else append(s);
    tidy();
    return s;
  }
  function addNew(type, where) {
    var s; change(function () { s = add(type, null, where); });
    drawFlow(); select(s.id); if (type === 'choice') fitAll(); else reveal(s);
    if (type === 'page') { design(s); layoutDialog(); }
  }

  // Cards play from left to right: the card that one dropped at x comes after, or null to be the first.
  function dropAfter(x, y, skip) {
    var prev = null, w = size().w, playing = flowAll(show);
    if (show.slides.some(isChoice)) { // the nearest line, but none inside the choice that is being moved
      var no = [], best = 1e9, end = last(), l = links(); if (skip) (function find(c) { c.forEach(function (n) { if (n.s === skip) (function all(q) { q.forEach(function (m) { no.push(m.s); (m.lanes || []).forEach(all); }); })([n]); else (n.lanes || []).forEach(find); }); })(flowRows(show));
      if (end && end !== skip && !end.next) l.push({ from: end, px: isChoice(end) ? end.jx + 40 : end.x + w + GAP / 2, py: end.y + port() });
      l.forEach(function (k) { var f = lane(k.from) ? k.from.of : k.from; if (f && (f === skip || no.indexOf(f) >= 0 || playing.indexOf(f) < 0)) return; var n = Math.hypot(k.px - x, (k.py - y) * 1.5); if (n < best) { best = n; prev = k.from; } });
      return prev;
    }
    flowOrder(show).forEach(function (s) { if (s !== skip && s.x + w / 2 < x) prev = s; });
    return prev;
  }
  function gapAt(x, y, skip) { // the same as a line to light up
    var prev = dropAfter(x, y, skip), n = lane(prev) ? null : prev ? card(prev.next) : card(show.first);
    if (n === skip && n) n = card(n.next);
    return { from: prev, to: n };
  }
  function curve(x1, y1, x2, y2) {
    var d = Math.max(45, Math.abs(x2 - x1) / 2);
    if (x2 < x1) d = Math.max(90, Math.min(260, (x1 - x2) / 2));
    return 'M' + x1 + ' ' + y1 + ' C' + (x1 + d) + ' ' + y1 + ' ' + (x2 - d) + ' ' + y2 + ' ' + x2 + ' ' + y2;
  }
  function links() { // every line: from (card or null for the start) to card
    var out = [], p = port(), w = size().w, f = card(show.first);
    if (f) out.push({ from: null, x1: f.x - 56, y1: f.y + p, x2: f.x, y2: f.y + p });
    show.slides.forEach(function (s) { var n = card(s.next), c = isChoice(s); if (n) out.push({ from: s, to: n, x1: c ? s.jx : s.x + w, y1: s.y + p, x2: n.x, y2: n.y + p }); });
    (function find(chain, up) { chain.forEach(function (n, k) {
      var c = n.s; if (up && k === chain.length - 1 && !card(c.next)) out.push({ from: c, join: up, x1: n.lanes ? c.jx : c.x + w, y1: c.y + p, x2: up.jx, y2: up.jy + p });
      if (n.lanes) lanesOf(c).forEach(function (l, i) {
        var t = card(l.to), y = c.y + CHOICE.head + i * CHOICE.row + CHOICE.row / 2; find(n.lanes[i], c);
        out.push({ from: { of: c, lane: i }, to: t, join: t ? null : c, none: !t, x1: c.x + wideOf(c), y1: y, x2: t ? t.x : c.jx, y2: t ? t.y + p : c.jy + p });
      });
    }); })(flowRows(show), null);
    out.forEach(function (l) { // where its + is, and where a card must be dropped
      var row = lane(l.from), low = row && l.none && rowOf(row); if (low) l.via = low; l.px = l.via ? l.x1 + 110 : l.join ? l.x1 + GAP / 2 : (l.x1 + l.x2) / 2; l.py = l.via || (l.join ? l.y1 : (l.y1 + l.y2) / 2);
    });
    return out;
  }
  function rowOf(p) { // the height at which an empty path runs: below the path before it
    var y = p.of.y; (function find(chain) { chain.forEach(function (n) { if (!n.lanes) return; if (n.s !== p.of) return n.lanes.forEach(find);
      n.lanes.slice(0, p.lane).forEach(function (l) { y = (l.length ? (function deep(c) { return c.reduce(function (m, k) { return Math.max(m, k.s.y + tallOf(k.s), k.s.jb && k.lanes ? k.s.jb : 0); }, 0); })(l) : y + 80) + 70; }); }); })(flowRows(show));
    return y + 40;
  }
  function floor() { return Math.max.apply(null, show.slides.map(function (s) { return Math.max(s.y + tallOf(s), isChoice(s) && s.jb || 0); })); }
  function svg(tag, a) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); return e; }
  // A line to an earlier card runs underneath the cards, so that it can be seen. Gives the middle of that line.
  function wayBack(a, b, cls, words, n) {
    var p = port(), low = floor() + 46 + n * 44, x1 = a.x + size().w, x2 = b.x;
    $lines.appendChild(svg('path', { 'class': cls, d: 'M' + x1 + ' ' + (a.y + p) + ' h26 q18 0 18 18 V' + (low - 18) + ' q0 18 -18 18 H' + (x2 - 26) + ' q-18 0 -18 -18 V' + (b.y + p + 18) + ' q0 -18 18 -18 h26' }));
    var t = svg('text', { x: (x1 + x2) / 2, y: low - 24, 'class': 'backtext' }); t.textContent = words; $lines.appendChild(t);
    return { x: (x1 + x2) / 2, y: low };
  }
  function drawLines(hot, loose) {
    var backs = 0, order = flowOrder(show), own = flowOwn(show);
    $lines.textContent = '';
    [].forEach.call($world.querySelectorAll('.plus'), function (e) { e.remove(); });
    links().forEach(function (l) {
      var on = !!hot && (hot.from === l.from || !!lane(hot.from) && !!lane(l.from) && hot.from.of === l.from.of && hot.from.lane === l.from.lane);
      var mx = l.px, my = l.py, cls = 'line' + (on ? ' hot' : '');
      if (l.via) {
        $lines.appendChild(svg('path', { 'class': cls + ' none', d: 'M' + l.x1 + ' ' + l.y1 + ' C' + (l.x1 + 50) + ' ' + l.y1 + ' ' + (l.x1 + 40) + ' ' + l.via + ' ' + (l.x1 + 90) + ' ' + l.via + ' H' + (l.x2 - 60) + ' C' + (l.x2 - 10) + ' ' + l.via + ' ' + (l.x2 - 40) + ' ' + l.y2 + ' ' + l.x2 + ' ' + l.y2 }));
        var t0 = svg('text', { x: l.x1 + 140, y: l.via - 12, 'class': 'backtext nonetext' }); t0.textContent = 'shows nothing'; $lines.appendChild(t0);
      } else if (l.to && l.from && l.x2 < l.x1) {
        var to = l.to, a = lane(l.from) ? { x: l.x1 - size().w, y: l.y1 - port() } : isChoice(l.from) ? { x: l.from.jx - size().w, y: l.from.jy } : l.from, both = !lane(l.from) && own[l.from.id] && own[to.id] && own[l.from.id][0], self = both && lanesOf(both.c)[both.i].to === to.id;
        var m = wayBack(a, to, cls, self ? 'repeats while “' + (lanesOf(both.c)[both.i].name || 'Otherwise') + '” fits' : isChoice(to) ? 'then back to the choice' : order.indexOf(to) < 0 ? 'then back' : 'then back to ' + (order.indexOf(to) + 1), backs++);
        mx = m.x; my = m.y;
      } else $lines.appendChild(svg('path', { d: l.join && !lane(l.from) && Math.abs(l.y1 - l.y2) > 5 ? 'M' + l.x1 + ' ' + l.y1 + ' H' + Math.max(l.x1, l.x2 - 60) + ' C' + (l.x2 - 10) + ' ' + l.y1 + ' ' + (l.x2 - 40) + ' ' + l.y2 + ' ' + l.x2 + ' ' + l.y2 : curve(l.x1, l.y1, l.x2, l.y2), 'class': cls }));
      $world.appendChild(h('button.plus' + (on ? '.hot' : ''), { title: 'Add a card here', 'aria-label': 'Add a card here', style: 'left:' + mx + 'px;top:' + my + 'px',
        onclick: function (e) { e.stopPropagation(); chooser(l.from); } }, '+'));
    });
    show.slides.forEach(function (c) { if (isChoice(c) && flowAll(show).indexOf(c) >= 0) $lines.appendChild(svg('circle', { cx: c.jx, cy: c.jy + port(), r: 9, 'class': 'joindot' })); });
    var o = flowRows(show).map(function (n) { return n.s; }), e = o[o.length - 1];
    if (e && !e.next) wayBack(isChoice(e) ? { x: e.jx - size().w, y: e.jy } : e, o[0], 'line back', 'then it starts again', backs);
    if (loose) $lines.appendChild(svg('path', { d: curve(loose[0], loose[1], loose[2], loose[3]), 'class': 'line hot' }));
  }
  function label(s) { return s.name || s.title || KINDS[s.type][0]; }
  function info(s) {
    var t = s.type === 'advert' && s.media && VIDEO.test(s.media.file) && s.full !== false ? 'Whole video' : (s.secs || 10) + ' seconds';
    if (s.hidden) return 'Switched off';
    return t + (s.when ? ', ' + schedule.text(s.when) : '');
  }
  function drawCard(s) {
    var c = cards[s.id], z = size(); if (isChoice(s)) return drawChoice(s);
    if (!c) {
      c = cards[s.id] = h('div.card', { tabindex: 0, role: 'button' }, h('div.thumb'), h('div.num'), h('div.cfoot', null, h('b'), h('span')), h('div.port.in', { title: 'In' }), h('div.port.out', { title: 'Out: drag to another card' }));
      c.onpointerdown = function (e) { cardDown(e, s.id); };
      c.onkeydown = function (e) { if (e.target !== c || pg || lists.card()) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(s.id); } if (e.key === 'Delete' && !pg && !lists.card()) remove(card(s.id)); };
      $world.appendChild(c);
    }
    var inFlow = flowOrder(show).indexOf(s) >= 0;
    c.className = 'card' + (sel === s.id ? ' sel' : '') + (inFlow ? '' : ' loose') + (s.hidden ? ' off' : '');
    c.style.width = z.w + 'px'; place(s);
    c.style.setProperty('--port', z.t / 2 + 'px'); c.style.setProperty('--kind', KINDS[s.type][2]);
    c.children[0].style.height = z.t + 'px';
    c.children[1].textContent = inFlow ? flowOrder(show).indexOf(s) + 1 : '–';
    c.children[2].children[0].textContent = label(s);
    c.children[2].children[1].textContent = inFlow ? info(s) : 'Not playing. Drag it to put it back.';
    c.setAttribute('aria-label', KINDS[s.type][0] + ': ' + label(s));
    var pic = looks(s); if (pic && c.pic === pic) return; // looks the same as before
    if (drawEnd && Date.now() > drawEnd) { c.pic = ''; if (later.indexOf(s.id) < 0) later.push(s.id); return; }
    mount(c.children[0], s, show); c.pic = pic;
  }
  // All that the picture of a card depends on, or '' when it also depends on the time or on data from elsewhere.
  function looks(s) {
    var t = JSON.stringify([Object.assign({}, s, { x: 0, y: 0, next: 0 }), Object.assign({}, show, { slides: 0, name: 0, first: 0 })]);
    return /^(menu|advert|numbers|page)$/.test(s.type) && !/"(link|data|when|unless|hosts|pc)":|"type":"(?!(text|media|menu|numbers|qr|box|page|advert)")/.test(t) ? t : '';
  }
  // A large board is drawn in pieces, so that the window answers meanwhile.
  var later = [], drawEnd = 0, drawing;
  function drawLater() {
    clearTimeout(drawing); if (!later.length) return;
    drawing = setTimeout(function () { var l = later; later = []; inPieces(l.map(card).filter(Boolean)); }, 15);
  }
  function inPieces(l) { drawEnd = Date.now() + 60; try { l.forEach(drawCard); } finally { drawEnd = 0; } drawLater(); }
  function drawChoice(s) {
    var c = cards[s.id], inFlow = flowAll(show).indexOf(s) >= 0;
    if (!c) {
      c = cards[s.id] = h('div.card', { tabindex: 0, role: 'button' }); c.onpointerdown = function (e) { cardDown(e, s.id); };
      c.onkeydown = function (e) { if (e.target !== c || pg || lists.card()) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(s.id); } if (e.key === 'Delete' && !pg && !lists.card()) remove(card(s.id)); };
      $world.appendChild(c);
    }
    c.className = 'card choicecard' + (sel === s.id ? ' sel' : '') + (inFlow ? '' : ' loose'); c.style.width = wideOf(s) + 'px'; c.style.height = tallOf(s) + 'px'; c.style.setProperty('--port', size().t / 2 + 'px'); place(s);
    c.textContent = ''; c.setAttribute('aria-label', 'Choice: ' + label(s)); choice.face(s, label(s)).concat(h('div.port.in', { title: 'In' })).forEach(function (n) { c.appendChild(n); });
  }
  function place(s) { var c = cards[s.id]; if (c) { c.style.left = s.x + 'px'; c.style.top = s.y + 'px'; } }
  function drawFlow() {
    Object.keys(cards).forEach(function (id) { if (!card(id)) { cards[id].remove(); delete cards[id]; } });
    later = []; inPieces(show.slides);
    $empty.hidden = show.slides.length > 0;
    drawLines(); pan();
  }
  function pan() { $world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')'; }
  function world(e) { var r = $canvas.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.z, y: (e.clientY - r.top - view.y) / view.z }; }
  function zoom(k, cx, cy) {
    var z = Math.max(.25, Math.min(1.6, view.z * k)); k = z / view.z;
    view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.z = z; pan();
  }
  function fitAll() {
    var W = $canvas.clientWidth, H = $canvas.clientHeight, z = size(), l = -80, r = z.w + 40, b = z.t + FOOT + 70, t = -44;
    show.slides.forEach(function (s) { l = Math.min(l, s.x); r = Math.max(r, s.x + wideOf(s) + 40, isChoice(s) && s.jx + 60 || 0); t = Math.min(t, s.y - 44); b = Math.max(b, s.y + tallOf(s) + 70, isChoice(s) && s.jb + 70 || 0); });
    view.z = Math.max(.25, Math.min(1.1, (W - 40) / (r - l), (H - 40) / (b - t)));
    view.x = Math.max(20, (W - (r - l) * view.z) / 2) - l * view.z; view.y = (H - (b - t) * view.z) / 2 - t * view.z; pan();
  }
  // Plays on this device. "Edit this card" opens the form beside the running board.
  function playHere(from, noFull, how) {
    if (!flowOrder(show).length) return toast('Add a card first.', true);
    player.start(show, from, function () { document.body.classList.remove('live'); drawFlow(); drawPanel(); if (!role) enter(); }, noFull, null, role === 'manager' && !how && function (s) {
      document.body.classList.add('live'); select(s.id);
    }, how);
  }
  function reveal(s) {
    var x = s.x * view.z + view.x, w = size().w * view.z, W = $canvas.clientWidth;
    if (x < 30) view.x += 30 - x; else if (x + w > W - 60) view.x -= x + w - W + 60;
    pan();
  }
  function cardAt(p, skip) { return show.slides.filter(function (s) { return s.id !== skip && p.x > s.x - 26 && p.x < s.x + wideOf(s) + 10 && p.y > s.y - 10 && p.y < s.y + tallOf(s) + 10; })[0]; }

  // Follows one finger or the mouse until it is lifted.
  function track(e, move, up) {
    var id = e.pointerId;
    function m(v) { if (v.pointerId === id) move(v); }
    function u(v) {
      if (v.pointerId !== id) return;
      window.removeEventListener('pointermove', m); window.removeEventListener('pointerup', u); window.removeEventListener('pointercancel', u);
      up(v, v.type === 'pointercancel');
    }
    window.addEventListener('pointermove', m); window.addEventListener('pointerup', u); window.addEventListener('pointercancel', u);
  }
  function cardDown(e, id) {
    if (e.button) return;
    e.stopPropagation();
    var s = card(id), p0 = world(e), z = size();
    if (e.target.classList.contains('port')) return e.target.classList.contains('out') ? drawOut(e, s) : drawIn(e, s);
    var ox = s.x, oy = s.y, moved = false, hot = null;
    track(e, function (v) {
      var p = world(v);
      if (!moved && Math.hypot(p.x - p0.x, p.y - p0.y) * view.z < 6) return;
      if (!moved) { moved = true; before(); cards[id].classList.add('drag'); }
      s.x = ox + p.x - p0.x; s.y = oy + p.y - p0.y; place(s);
      hot = gapAt(s.x + z.w / 2, s.y + z.t / 2, s); drawLines(hot);
    }, function (v, cancelled) {
      cards[id].classList.remove('drag');
      if (!moved) return cancelled ? null : tap(id, v);
      if (cancelled) { s.x = ox; s.y = oy; undo.pop(); return drawFlow(); }
      detach(s); insertAfter(s, hot.from); tidy();
      drawFlow(); drawPanel(); save(); // an open Choice tells what is on its paths
    });
  }
  // One press opens the card's form, two open the card itself, large, with things to drag onto it.
  function tap(id, v) {
    var now = Date.now(), covered = !sel && window.innerWidth > 900 && v.clientX > window.innerWidth - 430; // the form would slide under the second press
    clearTimeout(tap.t);
    if (tap.id === id && now - tap.at < 450) { tap.id = null; return openCard(card(id)); }
    tap.id = id; tap.at = now; if (covered) tap.t = setTimeout(function () { select(id); }, 330); else select(id);
  }
  function openCard(s) {
    if (!s) return; if (sel !== s.id) select(s.id);
    if (s.type === 'page') return design(s);
    if (FIELDS[s.type] && !(s.link && s.link.on)) { lists.open(s); drawPanel(); }
  }
  // Lines can also be drawn by hand: from a card's right dot to the left dot of the card that comes next.
  function drawOut(e, s) {
    var n = e.target.getAttribute('data-lane'), x = s.x + wideOf(s), y = n === null ? s.y + port() : s.y + CHOICE.head + n * CHOICE.row + CHOICE.row / 2, over = null, may = !!flowOwn(show)[s.id];
    function under(p) { return cardAt(p, s.id) || (may && Math.hypot(p.x - x, p.y - y) > 60 && p.x < s.x + wideOf(s) * .6 && cardAt(p)) || null; } // a card on a path may also go to itself
    track(e, function (v) {
      var p = world(v); over = under(p); drawLines(null, [x, y, over ? over.x : p.x, over ? over.y + port() : p.y]);
    }, function (v, cancelled) {
      var p = world(v);
      if (!cancelled && Math.hypot(p.x - x, p.y - y) > 20) { change(function () { if (n === null) s.next = over ? over.id : null; else setLane(s, +n, over ? over.id : null); tidy(); }); drawPanel(); }
      drawFlow();
    });
  }
  function drawIn(e, s) {
    var over = null, x = s.x, y = s.y + port();
    track(e, function (v) {
      var p = world(v); over = cardAt(p, s.id);
      drawLines(null, [over ? over.x + size().w : p.x, over ? over.y + port() : p.y, x, y]);
    }, function (v, cancelled) { if (!cancelled && over) { change(function () { over.next = s.id; tidy(); }); drawPanel(); } drawFlow(); });
  }
  function canvasDown(e) {
    if (e.target.closest('button,.card')) return;
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var moved = false;
    track(e, function (v) {
      var ids = Object.keys(fingers), f = fingers[v.pointerId], r = $canvas.getBoundingClientRect();
      if (ids.length === 2) {
        var o = fingers[ids[0] === String(v.pointerId) ? ids[1] : ids[0]], a = Math.hypot(f.x - o.x, f.y - o.y), b = Math.hypot(v.clientX - o.x, v.clientY - o.y);
        if (a > 10) zoom(b / a, (v.clientX + o.x) / 2 - r.left, (v.clientY + o.y) / 2 - r.top);
      } else { view.x += v.clientX - f.x; view.y += v.clientY - f.y; pan(); }
      if (Math.abs(v.clientX - f.x) + Math.abs(v.clientY - f.y) > 2) moved = true;
      f.x = v.clientX; f.y = v.clientY;
    }, function (v) { delete fingers[v.pointerId]; if (!moved) select(null); });
  }
  var fingers = {};
  function paletteDown(e, type) {
    if (e.button) return;
    var x0 = e.clientX, y0 = e.clientY, ghost = null, hot = null, touch = e.pointerType === 'touch';
    track(e, function (v) {
      if (!ghost) {
        if (Math.hypot(v.clientX - x0, v.clientY - y0) < 8) return;
        ghost = h('div.ghost', { style: 'border-color:' + KINDS[type][2] }, icon(type), KINDS[type][0]); document.body.appendChild(ghost);
      }
      ghost.style.left = v.clientX + 'px'; ghost.style.top = v.clientY + 'px';
      hot = gapAt(world(v).x, world(v).y); drawLines(hot);
    }, function (v, cancelled) {
      if (!ghost) { if (!cancelled) addNew(type); return; }
      ghost.remove(); drawLines();
      var r = $canvas.getBoundingClientRect(), p = world(v);
      if (cancelled || v.clientX < r.left || v.clientX > r.right || v.clientY < r.top || v.clientY > r.bottom) return;
      addNew(type, { line: dropAfter(p.x, p.y) });
    });
  }
  function dropFiles(e) {
    e.preventDefault(); $canvas.classList.remove('dropping'); drawLines();
    var fs = [].slice.call(e.dataTransfer.files); if (!fs.length) return;
    var after = dropAfter(world(e).x, world(e).y), still = sameBoard();
    host.addFiles(fs, function () { toast('Adding…'); }).then(function (l) { return addMedia(l, { line: after }, still); }).catch(function () { toast('That could not be added. Is there enough free space?', true); });
  }
  // Checks that this device can show each file, then makes a card for each.
  function usable(m) {
    return new Promise(function (ok) {
      if (m.error) return ok(false);
      var v = VIDEO.test(m.file), e = document.createElement(v ? 'video' : 'img'), t = setTimeout(ok, 8000, false);
      e[v ? 'onloadeddata' : 'onload'] = function () { clearTimeout(t); m.r = v ? e.videoWidth / e.videoHeight : e.naturalWidth / e.naturalHeight; ok(!v || e.videoWidth > 0); };
      e.onerror = function () { clearTimeout(t); ok(false); };
      if (v) { e.muted = true; e.preload = 'auto'; }
      e.src = 'media/' + m.file;
    });
  }
  function good(list) {
    return Promise.all(list.map(usable)).then(function (r) {
      var no = list.filter(function (m, i) { return !r[i]; });
      if (no.length) toast(no.length === 1 || no[0].error === 'heic' ? '“' + no[0].name + '” ' + photo.why(no[0].error) : no.map(function (m) { return m.name; }).join(', ') + ': these can’t be opened. Save them as JPG pictures or MP4 videos first.', true);
      return list.filter(function (m, i) { return r[i]; }).map(function (m) { var o = { file: m.file, name: m.name, r: Math.round(m.r * 1000) / 1000 || 1 }; if (m.src) o.src = m.src; return o; });
    });
  }
  // Finds this card, thing or line again when its file has arrived. Gives null, and says so, if it is gone.
  function hold(o) {
    var still = sameBoard(), at = seek(o); at = at && at.concat(o.name);
    function seek(o) { var r = null; show.slides.forEach(function (c) { [c].concat(c.els || []).forEach(function (s) { var i = (s.rows || []).indexOf(o); if (s === o || i >= 0) r = [c.id, s.id, i]; }); }); return r; }
    return function () {
      if (!still()) return null; if (seek(o)) return o; var c = at && card(at[0]), s = c && [c].concat(c.els || []).filter(function (x) { return x.id === at[1]; })[0], r = s && at[2] >= 0 ? (s.rows || [])[at[2]] : s;
      if (r && (at[2] < 0 || r.name === at[3])) return r; toast('Not added, because the place for it is gone. Add it again.', true); return null;
    };
  }
  // Files take a while. Meanwhile another board may be opened, or Undo pressed, which makes new cards of all of them.
  function sameBoard() { var id = show.id; return function () { if (show.id === id) return true; toast('Not added, because another board was opened meanwhile. Add it again there.', true); return false; }; }
  function placeNow(line) { // undefined: at the end
    if (line === null || line === undefined) return line; var c = card(lane(line) ? line.of.id : line.id); if (!c) return undefined;
    return !lane(line) ? c : lanesOf(c)[line.lane] ? { of: c, lane: line.lane } : undefined;
  }
  function addMedia(list, where, still) {
    return good(list).then(function (l) {
      if (!l.length || !still()) return; where = { line: placeNow(where.line) };
      var s; change(function () { l.forEach(function (m) { s = add('advert', { media: m, title: '', text: '', name: m.name.replace(/\.[^.]+$/, '') }, where); where = { line: s }; }); });
      drawFlow(); select(s.id); reveal(s); if (l.length === list.length) toast(l.length > 1 ? l.length + ' cards added' : 'Added');
    });
  }
  function remove(s) { if (!s) return; if (player.on()) player.stop(); if (lists.card() === s) lists.close(); if (pg === s) closeDesign(); change(function () { detach(s); show.slides.splice(show.slides.indexOf(s), 1); tidy(); }); if (sel === s.id) sel = null; drawFlow(); drawPanel(); toast('Deleted. Press Undo to get it back.'); }

  // ---- Windows on top
  // The same window again: only its contents change, without closing, jumping or losing your place.
  function isOpen(title) { return !!dialog.now && dialog.now.title === title; }
  function dialog(title, body, wide) {
    var now = dialog.now;
    if (now && now.title === title && now.wide === !!wide && now.d.parentNode) {
      var box = now.box, top = box.scrollTop, was = box.lastChild, i = [].indexOf.call(was.querySelectorAll('input,textarea,select,button'), document.activeElement);
      box.replaceChild(body, was); var same = body.querySelectorAll('input,textarea,select,button')[i];
      box.scrollTop = body.getAttribute('data-top') ? 0 : top; if (i >= 0) { if (!same || same.disabled) { box.tabIndex = -1; same = box; } same.focus({ preventScroll: true }); }
      return now.close;
    }
    var old = document.activeElement, began, born = Date.now(), d = h('div.shade', { onpointerdown: function (e) { began = Date.now() - born > 400 && e.target; }, onclick: function (e) { if (e.target === d && began === d) close(); } }, // not the second click of a double click
      h('div.dialog' + (wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div.dhead', null, h('h2', null, title), h('button.quiet', { onclick: function () { close(); } }, 'Close')), body));
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    function close() { if (!d.parentNode) return; var b = d.firstChild.lastChild; if (b.gone) b.gone(); document.removeEventListener('keydown', key, true); d.remove(); dialog.close = dialog.now = null; if (old && old.focus) old.focus(); }
    if (dialog.close) { d.classList.add('next'); dialog.close(); } // straight from one window to the next
    document.addEventListener('keydown', key, true); document.body.appendChild(d); dialog.close = close; dialog.now = { d: d, box: d.firstChild, title: title, wide: !!wide, close: close };
    var f = d.querySelector('input,textarea,.dialog>:last-child button'); if (f) f.focus();
    return close;
  }
  function chooser(line) {
    var close = dialog('What comes here?', h('div.kinds', null, Object.keys(KINDS).map(function (k) {
      return h('button.kind', { onclick: function () { close(); addNew(k, { line: line }); } }, icon(k), h('b', null, KINDS[k][0]), h('span', null, KINDS[k][1]));
    })));
  }
  // A small line at the bottom when there are updates: never while a board plays, and not again for the same ones.
  var news = 0, $news = null;
  function hear() {
    if (role === 'staff' || player.on()) return; updates.quietly().then(function (r) {
      if (!r) return; news = r.n; if ($news) $news.remove(); $news = null; if (!r.n || state.told === r.key || player.on()) return;
      function done() { state.told = r.key; save(true); $news.remove(); $news = null; }
      $news = h('div.news', { role: 'status' }, h('span', null, r.n === 1 ? '1 update is ready' : r.n + ' updates are ready'), h('button.quiet', { onclick: function () { done(); updates.dialog(); } }, 'See it'), h('button.quiet', { onclick: done }, 'Later')); document.body.appendChild($news);
    });
  }
  // The second click of a double click must not take away the next one, which is in its place by then.
  function once() { var t = Date.now(); if (t - once.at < 450) return false; once.at = t; return true; } once.at = 0;
  function showsDialog() {
    var $upd = h('button' + (news ? '.primary' : ''), { onclick: updates.dialog }, news ? 'Updates (' + news + ')' : 'Updates');
    var close = dialog('Your boards', h('div', null, state.shows.map(function (s) {
      return h('div.showrow', null, h('button' + (s === show ? '.on' : ''), { onclick: function () { close(); state.current = s.id; pickShow(s.id); save(); } }, h('b', null, s.name), h('span', null, s.slides.length + (s.slides.length === 1 ? ' card' : ' cards'))),
        h('button.quiet', { onclick: function () { if (!once()) return; change(function () { var c = JSON.parse(JSON.stringify(s)); c.id = uid(); c.name = s.name + ' (copy)'; state.shows.push(c); }); showsDialog(); } }, 'Copy'),
        h('button.quiet', { onclick: function () {
          if (!once()) return; change(function () { state.shows.splice(state.shows.indexOf(s), 1); if (!state.shows.length) state.shows.push(newShow('My board')); if (s === show) state.current = state.shows[0].id; });
          pickShow(state.current); showsDialog(); toast('Deleted. Press Undo to get it back.');
        } }, 'Delete'));
    }), h('div.buttons', null, h('button.primary', { onclick: templates.open }, 'Make a new board'),
      h('button', { onclick: function () { openFile(close); } }, 'Open a file or PowerPoint'),
      h('button', { onclick: exportBoard }, 'Save this board as a file')), h('label.check', null, h('input', { type: 'checkbox', checked: !!state.autoplay, onchange: function () { var v = this.checked; change(function () { state.autoplay = v; }); } }), 'Play this board by itself when Display Board Studio opens'),
      h('div.buttons', null, h('button', { onclick: brandDialog }, 'Your brand'), h('button', { onclick: pinDialog }, 'Roles and PINs'), h('button', { onclick: share.dialog }, 'Phone version'), h('button', { onclick: watch.open }, 'Watch quietly'), h('button', { onclick: free.licences }, 'Licences'), h('button', { onclick: about.open }, 'About'), $upd),
      h('p.soft', null, 'Is this device going to hang on the wall? ', h('button.quiet', { onclick: function () { host.mode('screen'); } }, 'Use it as the screen'))));
  }
  function exportBoard() {
    host.exportShow(show, mediaOf(show, true), show.name.replace(/[^\w \-]+/g, '').trim().replace(/^$/, 'board') + '.displayboard').then(function (r) { if (r === 'ok') toast('File saved'); else if (r === 'error') toast('The file could not be saved.', true); }).catch(function (e) { toast(e.message, true); });
  }

  // ---- Roles: the manager may do everything, staff only what the quick page offers
  var role = '', idle = 0, screens = screensPart({ state: function () { return state; }, show: function () { return show; }, save: save, change: change, dialog: dialog, toast: toast, uid: uid, role: function () { return role; },
    pick: function (id) { state.current = id; pickShow(id); save(); }, lockNow: function () { enter(); }, exportBoard: exportBoard, share: function () { share.dialog(); },
    watch: function () { watch.open(); }, preview: function (size) { if (dialog.close) dialog.close(); playHere(null, true, { frame: size }); } });
  var share = sharePart({ show: function () { return show; }, dialog: dialog, addQr: function (url) {
    var s; change(function () { show.web = url; s = add('page', { name: 'Scan me', els: layout('Scan me').map(function (e) { if (e.type === 'qr') e.text = url; return e; }) }); });
    var old = document.querySelector('.home'); if (old) old.remove(); dialog.close(); drawFlow(); select(s.id); reveal(s); toast('The card with your QR code is added');
  } });
  var schedule = schedulePart({ show: function () { return show; }, change: change, dialog: dialog, draw: function () { drawFlow(); drawPanel(); }, play: playHere, label: label, uid: uid });
  var watch = watchPart({ show: function () { return show; }, change: change, dialog: dialog, toast: toast, uid: uid, again: function () { drawFlow(); drawPanel(); }, phone: function () { dialog.close(); screens.manage(); },
    connect: function (o, then) { connectDialog(o, { dialog: dialog, toast: toast, change: change, again: function () { setTimeout(then, 0); }, uid: uid }); } });
  var choice = choicePart({ watch: function () { return show.watch || []; }, show: function () { return show; }, change: change, uid: uid, toast: toast, choices: schedule.choices, days: function (w) { return days(w); }, chooser: chooser,
    field: function (o, k, t) { return field(o, k, t); }, again: function () { tidy(); drawFlow(); drawPanel(); },
    play: function (s, at) { playHere(s, false, { at: at }); },
    timer: function (spot, name) { // a card that customers see: how long this path still lasts
      var s; change(function () { s = add('page', { name: name + ' ends in', els: layout('Countdown').slice(0, 2).map(function (e) { if (e.type === 'countdown') { e.follow = true; e.after = ''; } else e.text = name + ' ends in'; return e; }) }, { line: spot }); });
      drawFlow(); select(s.id); reveal(s); toast('Customers see “' + name + ' ends in” and the time that is left');
    } });
  // A ready-made board takes the place of an empty one, so that no empty boards pile up.
  function startBoard(s) {
    change(function () {
      var empty = state.shows.filter(function (x) { return !x.slides.length; })[0];
      if (!s) { if (empty) { state.current = empty.id; return; } s = newShow(freeName()); }
      else { var n = 1, name = s.name; while (state.shows.some(function (x) { return x.name === s.name; })) s.name = name + ' ' + (++n); }
      if (empty) state.shows.splice(state.shows.indexOf(empty), 1); state.shows.push(s); state.current = s.id;
    });
    var first = document.querySelector('.home'); if (first) first.remove();
    pickShow(state.current); save();
  }
  var templates = templatesPart({ dialog: dialog, toast: toast, uid: uid, elements: elements, brand: useBrand, hasBrand: function () { return !!state.brand; }, start: startBoard, blank: function () { startBoard(null); } });
  // Editing on the page itself. The form with all settings stays shut on a wide window until someone asks for it.
  var moreOn = true, row = null;
  function setMore(on) { moreOn = on === undefined ? !moreOn : on; document.body.classList.toggle('plain', !moreOn); inline.finish(false, true); drawPanel(); if (pg) drawStage(); lists.draw(); }
  var opened = { when: false, anim: false, more: false };
  var props = propsPart({ marks: function (e, secs) { return steps.marks(e, secs, track, function (id) { part3 = 'steps'; opened.anim = true; pick(id); }); }, change: change, again: function () { again(); if (pg) drawStage(); lists.draw(); }, icon: icon, show: function () { return show; }, schedule: function () { return schedule; }, toast: toast, track: track, play: function () { showMoves(); }, pick: function (id) { pick(id); }, open: function (k) { opened[k] = true; if (!moreOn) setMore(true); else drawPanel(); var x = $panel.querySelector('.g-' + k); if (x) x.scrollIntoView(); } });
  function group(k, t, body) { var g = props.group(t, opened[k], body); g.classList.add('g-' + k); g.ontoggle = function () { opened[k] = g.open; }; return g; }
  // Properties of one line of a list, or of a card's title.
  function drawRowPanel(o, s) {
    var top = $panel.scrollTop, title = o === s, words = title ? null : ROW[s.type];
    var keep = function (fn) { return function () { var v = this.type === 'checkbox' ? this.checked : this.value; change(function () { fn(v); }); again(); if (pg) drawStage(); lists.draw(); }; };
    document.body.classList.add('editing'); $panel.textContent = ''; $preview = null;
    var type = title ? h('select', { disabled: true }, h('option', null, 'Title')) : s.type === 'menu' ? h('select', { onchange: keep(function (v) { if (v) { o.head = true; delete o.data; } else { delete o.head; o.price = o.price || '0.00'; } }) }, h('option', { value: '', selected: !o.head }, 'Item'), h('option', { value: 'head', selected: !!o.head }, 'Heading')) : h('select', { disabled: true }, h('option', null, WORD[s.type][0].toUpperCase() + WORD[s.type].slice(1)));
    var kind = !title && !o.head && s.type === 'menu' && labelled('The value is', h('select', { onchange: keep(function (v) { if (v) o.kind = v; else delete o.kind; }) }, [['', ({ price: 'Price', time: 'Time' }[kindOf(o.price, true)] || 'Words') + ' (automatic)'], ['price', 'Price'], ['time', 'Time'], ['none', 'Only words']].map(function (x) { return h('option', { value: x[0], selected: x[0] === (o.kind || '') }, x[1]); })));
    var live1 = title ? (s.ts = s.ts || {}) : o;
    var theme = show.theme; $panel.appendChild(h('div.phead.rowhead', null, h('h2', null, 'Properties'), h('button', { onclick: function () { row = null; lists.pick(null); drawPanel(); if (pg) drawStage(); lists.draw(); } }, 'Back')));
    $panel.appendChild(h('div.form.t-' + theme, null, labelled('Element type', type), title ? labelled('Words', field(s, 'title', 'Title')) : o.head ? labelled('Words', field(o, 'name', 'Heading')) : words.map(function (w) { return labelled(w[1], o.data && dataKey(o) === w[0] ? h('input', { value: o[w[0]] || '', disabled: true }) : field(o, w[0], w[1])); }), kind,
      !title && !o.head && s.type === 'menu' && [labelled('Description', field(o, 'desc', 'Optional')), h('label.check', null, h('input', { type: 'checkbox', checked: !!o.off, onchange: keep(function (v) { o.off = v; }) }), 'Sold out')],
      h('h3', null, 'Text style'), props.font(live1, 'part', colours(live1, 'color', 'Colour')),
      !title && [group('when', 'When it shows' + (o.when ? ': ' + schedule.text(o.when) : ''), props.when(o, o.head ? 'this heading' : 'this line')),
        group('more', 'Tags, photo and data', h('div', null, s.type === 'menu' && !o.head && dishPhoto(o), inline.tags(o), !o.head && (s.type === 'menu' || s.type === 'numbers') && h('div.buttons', null, h('button', { onclick: function () { connectDialog(o, linkTools()); } }, o.data ? 'Live value: change it' : 'Get the value from a link or API')))),
        h('div.buttons.end', null, h('button.danger', { onclick: function () { change(function () { s.rows.splice(s.rows.indexOf(o), 1); }); row = null; lists.pick(null); again(); if (pg) drawStage(); lists.draw(); } }, 'Delete'))]));
    ownColours(); $panel.scrollTop = top;
  }
  function ownColours() { if (show.theme !== 'own') return; var css = drawSlide({ type: 'page', els: [] }, show).style; ['bg', 'ink', 'accent', 'card'].forEach(function (k) { $panel.lastChild.style.setProperty('--' + k, css.getPropertyValue('--' + k)); }); }
  function linkTools() { return { dialog: dialog, toast: toast, change: change, again: function () { drawPanel(); fresh(); if (pg) drawStage(); lists.draw(); }, uid: uid }; }
  function listOf(o) { var s = pg || lists.card(); return s ? [s].concat(s.els || []).filter(function (x) { return x === o || (x.rows || []).indexOf(o) >= 0; })[0] : undefined; }
  var many = manyPart({ dialog: dialog, toast: toast, change: change, again: function () { drawFlow(); show.slides.forEach(drawCard); again(); }, shows: function () { return state.shows; }, show: function () { return show; } });
  // Someone is typing or dragging: new prices wait. Text left open for a while is taken as it is.
  var till = tillPart({ state: function () { return state; }, save: save, change: change, dialog: dialog, toast: toast, screens: screens, updates: { tills: function () { return updates.tills(); }, till: function (n) { return updates.till(n); } }, again: function () { drawFlow(); show.slides.forEach(drawCard); again(); if (pg) drawStage(); lists.draw(); },
    busy: function () { if (away) return 'away'; if (busy) return true; var a = document.activeElement, on = inline.typing() || (a && /INPUT|TEXTAREA/.test(a.tagName) && !a.closest('.till')); if (on && Date.now() - idle < 15000) return true; if (inline.typing()) inline.finish(); return false; },
    shown: function (l) { if (player.on()) l.forEach(liveChanged); if (!document.querySelector('.home')) this.again(); } });
  var inline = inlinePart({ change: change, again: function () { drawPanel(); fresh(); if (pg) drawStage(); lists.draw(); }, now: function () { if (pg) drawStage(); lists.draw(); }, toast: toast, track: track, icon: icon, busy: function (v) { busy = v; },
    element: function (id) { return pg && part(id); }, owner: listOf, media: function (e) { pel = e.id; mediaDialog(e); }, more: setMore, moreOn: function () { return moreOn; }, given: many.given, tags: many.tags,
    connect: function (o) { connectDialog(o, { dialog: dialog, toast: toast, change: change, again: function () { drawPanel(); fresh(); if (pg) drawStage(); lists.draw(); }, uid: uid }); }, photo: photoDialog,
    picked: function (o, own) { if (pg) { row = own !== o ? o : null; if (own && own !== pg) pel = own.id; frameBar(); } else lists.pick(o === own ? null : o); },
    grow: function (e, by) { if (pg.auto) { e.h = Math.min(60, e.h * by); inOrder(); return; } var w = Math.min(100 - e.x, e.w * by), t = Math.min(100 - e.y, e.h * by); e.w = cut(Math.max(e.w, w)); e.h = cut(Math.max(e.h, t)); },
    remove: function (o, s) { if (!s) return removeElement(o); row = null; change(function () { s.rows.splice(s.rows.indexOf(o), 1); }); drawPanel(); fresh(); if (pg) drawStage(); lists.draw(); } });
  function mediaDialog(e) { var close = dialog('Picture or video', h('div.buttons', null, h('button.primary', { onclick: function () { close(); use(host.pick(false, adding)); } }, 'From this device'), h('button', { onclick: function () { use(free.pictures()); } }, 'Free pictures'))); function use(files) { putMedia(e, files); } }
  function putMedia(e, files) { var at = hold(e); files.then(good).then(function (l) { var q = l.length && at(); if (q) { change(function () { q.media = l[0]; }); again(); } }).catch(noRoom); }
  function frameBar() { // the bar for the chosen element, or for a row in it
    var e = pel && part(pel), W = $stage.clientWidth, H = $stage.clientHeight; if (!e) { row = null; return inline.bar(null); } if (row && (e.rows || []).indexOf(row) < 0) row = null;
    inline.bar({ stage: $stage, box: [e.x * W / 100, e.y * H / 100, e.w * W / 100, e.h * H / 100], o: row || e, kind: row ? 'row' : e.type === 'text' ? 'text' : 'element', s: row && e });
  }
  function addBlock(b, more) {
    var e = addElement(b[1], Object.assign({}, b[2] || {}, more || {}), b[2] && function (e) { become(e, b[2].is); });
    if (b[3]) connectDialog(e, { dialog: dialog, toast: toast, change: change, again: again, uid: uid }); else if (b[1] === 'text') inline.at($stage, e, 'text'); else if (b[1] === 'media') mediaDialog(e);
  }
  function plus(p, zone, last) {
    $stage.appendChild(h('button.plus', { title: 'Add a block', 'aria-label': 'Add a block', style: 'left:' + p[0] + '%;top:' + p[1] + '%', onpointerdown: function (e) { e.stopPropagation(); }, onclick: function () { inline.blocks(this, function (b) { addBlock(b, zone ? { at: { x: p[0], y: last }, x: p[0], y: last } : {}); }); } }, '+'));
  }
  var studio = studioPart({ icon: icon, track: track, cards: function () { var o = flowOrder(show); return o.concat(show.slides.filter(function (s) { return !isChoice(s) && o.indexOf(s) < 0; })); }, label: label, go: goTo, colour: function (k) { return KINDS[k][2]; }, redraw: function () { if (pg) drawStage(); lists.draw(); },
    mem: function () { return state.tools = state.tools || {}; }, save: function () { save(true); }, aim: function (a) { if (!pg) return; $design.classList.toggle('aiming', !!a); if (a && pel) pick(null); else where(); } });
  var lists = listPart({ studio: studio, panel: function () { drawPanel(); }, free: function () { var s = lists.card(); lists.close(); change(function () { asPage(s, show, uid); }); drawCard(s); design(s); toast('Now you can move everything. Undo brings the list back.'); }, inline: inline, more: setMore, moreOn: function () { return moreOn; }, get app() { return $app; }, show: function () { return show; }, change: change, again: again, track: track, toast: toast, icon: icon, colour: function (k) { return KINDS[k][2]; },
    photo: function (r) { photoDialog(r); }, done: function () { var s = lists.card(); lists.close(); drawCard(s); drawPanel(); },
    focus: function (i) { var x = $panel.querySelectorAll('.row')[i]; if (!x) return; x.scrollIntoView({ block: 'center' }); } });
  var updates = updatesPart({ dialog: dialog, toast: toast, screens: function () { var k = state.screens || {}; return Object.keys(k).map(function (i) { return k[i]; }); } });
  var free = freePart({ dialog: dialog, toast: toast, show: function () { return show; } }), video = videoPart({ show: function () { return show; }, dialog: dialog, toast: toast, label: label, music: musicBox, time: schedule.time, billboard: function () { billboard.open(); } });
  // Music for videos, and for the screen if someone wants it there.
  function musicBox(then) {
    var m = show.music; function use(p, back) { var still = sameBoard(), was = dialog.now; p.then(function (x) { if (x && !still()) return; if (x) change(function () { show.music = { file: x.file, name: x.name, vol: 60 }; if (x.src) show.music.src = x.src; }); if (back || dialog.now === was) then(); }).catch(noRoom); }
    if (!m) return h('div.buttons', null, h('button', { onclick: function () { use(free.music().then(function (l) { return l[0]; }), true); } }, 'Free music'), h('button', { onclick: function () { use(host.pickSound()); } }, 'From this device'));
    var a = h('audio', { src: 'media/' + m.file, controls: true, preload: 'metadata' }); a.volume = (m.vol === undefined ? 60 : m.vol) / 100;
    return h('div.musicbox', null, h('b', null, m.name), a, h('label.secs', null, 'Volume', h('input', { type: 'range', min: 5, max: 100, value: m.vol === undefined ? 60 : m.vol, oninput: function () { var v = +this.value; a.volume = v / 100; change(function () { m.vol = v; }, 'vol'); } })),
      h('label.check', null, h('input', { type: 'checkbox', checked: !!m.screen, onchange: function () { var v = this.checked; change(function () { m.screen = v; }); } }), 'Also play it on the screen'), h('button.quiet', { onclick: function () { change(function () { delete show.music; }); then(); } }, 'Remove'));
  }
  function pins() { return state.pins && state.pins.manager ? state.pins : null; }
  // Where everyone starts, and comes back to after ten quiet minutes.
  function enter() {
    var old = document.querySelector('.home'); if (old) old.remove();
    if (dialog.close) dialog.close();
    if (!pins()) { role = 'manager'; document.body.classList.remove('locked'); return home(false); }
    role = ''; document.body.classList.add('locked');
    lock.page('Enter your PIN', { manager: state.pins.manager, staff: state.pins.staff }, function (r) {
      role = r; idle = Date.now(); if (r === 'staff') return screens.staff();
      document.body.classList.remove('locked'); home(false);
    });
  }
  function pinDialog() {
    function part(r, title, text) {
      var has = state.pins && state.pins[r], input = h('input', { maxlength: 40, autocomplete: 'off', placeholder: has ? 'New PIN' : 'PIN or password', 'aria-label': title + ' PIN' });
      return h('form.connect', { onsubmit: function (e) {
        e.preventDefault(); var v = input.value.trim(); if (v.length < 4) return toast('Use at least 4 numbers or letters.', true);
        if (r === 'staff' && !pins()) return toast('Set the manager PIN first.', true);
        lock.test(v, state.pins && state.pins[r === 'staff' ? 'manager' : 'staff']).then(function (same) {
          if (same) return toast('Manager and staff need different PINs.', true);
          return lock.make(v).then(function (rec) { state.pins = state.pins || {}; state.pins[r] = rec; save(); toast(title + ' PIN saved. Write it down: it can’t be looked up.'); pinDialog(); });
        });
      } }, h('b', null, title), h('span.soft', null, text), input, h('button.primary', { type: 'submit' }, has ? 'Change' : 'Set'), has && h('button.quiet', { type: 'button', onclick: function () { if (r === 'manager') delete state.pins; else delete state.pins.staff; save(); toast('Removed'); pinDialog(); } }, 'Remove'));
    }
    dialog('Roles and PINs', h('div', null, part('manager', 'Manager', 'Can do everything.'), part('staff', 'Staff', 'Can only change prices, sold out and numbers, send boards and show notices.'),
      h('p.soft', null, 'The app asks for a PIN when it opens and after 10 quiet minutes. Screens ask for the manager PIN before anyone can leave the board there; send the board again so they know it. Each phone or computer has its own PINs.')));
  }

  // ---- Your brand: set once, used by every new board
  function useBrand(s) {
    var b = state && state.brand; if (!b) return s;
    s.theme = 'own'; s.own = { bg: b.bg, accent: b.accent }; if (b.logo) s.logo = b.logo; else delete s.logo;
    s.currency = b.sign ? { sign: b.sign, after: !!b.after } : null; return s;
  }
  var billboard = billboardPart({ show: function () { return show; }, resize: function (fn) { change(function () { fn(show); tidy(); }); drawFlow(); drawPanel(); fitAll(); if (pg) drawStage(); lists.draw(); }, start: function (s, els) {
    var c = { id: uid(), type: 'page', name: 'Advert', secs: 8, x: 0, y: 0, next: null, els: elements(els) }; s = useBrand(s); s.slides = [c]; s.first = c.id; startBoard(s); }, uid: uid, dialog: dialog, toast: toast, label: label, video: video });
  var campaign = campaignPart({ state: function () { return state; }, show: function () { return show; }, save: save, dialog: dialog, close: function () { if (dialog.close) dialog.close(); }, toast: toast, uid: uid, label: label, video: video, free: function () { return role === 'manager' && !player.on(); } });
  var about = aboutPart({ dialog: dialog });
  function brandDialog() {
    var b = state.brand || { bg: '#24344d', accent: '#ffc21a', sign: '', after: false };
    function set(k, v) { state.brand = Object.assign({}, b, state.brand); if (v === undefined) delete state.brand[k]; else state.brand[k] = v; save(); }
    function colour(k, t) { return h('label.colour', null, t, h('input', { type: 'color', value: b[k], onchange: function () { set(k, this.value); brandDialog(); } })); }
    var look1 = h('div.brandpic'), sample1 = { type: 'menu', title: 'Today’s menu', rows: [{ name: 'Beef burger', price: '95.00' }, { name: 'Coffee', price: '28.00' }] };
    function use(all) { set('bg', b.bg); change(function () { (all ? state.shows : [show]).forEach(useBrand); }); drawFlow(); drawPanel(); toast(all ? 'All boards use your brand now' : '“' + show.name + '” uses your brand now'); }
    dialog('Your brand', h('div', null, h('p', null, 'Set this once. Every new board starts with it.'), look1,
      h('div.buttons', null, b.logo && h('img.logo', { src: 'media/' + b.logo.file, alt: 'Your logo' }), h('button', { onclick: function () {
        host.pick(false, function () { toast('Adding…'); }).then(good).then(function (l) { l = l.filter(function (m) { return !VIDEO.test(m.file); }); if (l.length) { set('logo', l[0]); if (isOpen('Your brand')) brandDialog(); } }).catch(noRoom);
      } }, b.logo ? 'Change logo' : 'Add a logo'), b.logo && h('button.quiet', { onclick: function () { set('logo'); brandDialog(); } }, 'Remove')),
      h('div.buttons', null, colour('bg', 'Background'), colour('accent', 'Prices and bars')),
      h('div.buttons', null, h('label.colour', null, 'Currency', h('input.sign', { value: b.sign || '', maxlength: 5, placeholder: 'R, €, $', onchange: function () { set('sign', this.value.trim()); brandDialog(); } })), b.sign && h('label.check', null, h('input', { type: 'checkbox', checked: !!b.after, onchange: function () { set('after', this.checked); brandDialog(); } }), 'After the price')),
      h('div.buttons', null, h('button.primary', { onclick: function () { use(true); } }, 'Use it on all my boards'), h('button', { onclick: function () { use(false); } }, 'Only on “' + show.name + '”'))));
    var keep = state.brand; if (!keep) state.brand = b;
    look1.style.height = look1.clientWidth * 9 / 16 + 'px'; mount(look1, sample1, useBrand({ shape: 'wide', slides: [] })); if (!keep) delete state.brand;
  }
  function freeName() {
    var n = 1, name = 'My board';
    while (state.shows.some(function (s) { return s.name === name; })) name = 'My board ' + (++n);
    return name;
  }
  function openFile(done) {
    host.importShow(function () { toast('Opening…'); }, true).then(function (s) {
      if (!s) return; if (s.slideshow) return fromSlides(s.slideshow); if (!Array.isArray(s.slides)) throw new Error('That isn’t a Display Board Studio file.');
      meet(s); s.id = uid(); s.name = String(s.name || 'My board'); change(function () { state.shows.push(s); state.current = s.id; }); done(); pickShow(s.id);
    }).catch(function (e) { toast(e.message, true); });
  }
  // A PowerPoint file becomes a board of its own; what could not come along is said in one window.
  function fromSlides(f) {
    if (typeof DecompressionStream === 'undefined') return toast('This device is too old to open PowerPoint files. Use a newer Chrome or Edge.', true);
    return lazy(['pptx.js']).then(function () {
      return pptx.open(f, { uid: uid, newShow: newShow, name: f.name.replace(/\.[^.]+$/, '') || 'Slides', tell: function (n, of) { toast('Opening slide ' + n + ' of ' + of + '…'); } });
    }).then(function (r) {
      if (dialog.close) dialog.close(); startBoard(r.show); var n = r.show.slides.length; toast(n + (n === 1 ? ' slide' : ' slides') + ' opened');
      if (r.notes.length) dialog('From PowerPoint', h('div', null, h('p', null, 'The slides are cards now. They play by themselves, without clicks. Please look at these:'), h('ul.ppnotes', null, r.notes.map(function (x) { return h('li', null, x[0] + '.', x[1].length ? h('span.soft', null, ' Slide ' + x[1].join(', ')) : null); })), h('p.soft', null, 'Check the seconds of each card, and the fonts: the app uses its own.')));
    }, function (e) { toast(window.pptx ? pptx.why(e) : 'The PowerPoint part could not be loaded.', true); });
  }
  // Small drawings for the first page. "Edit" shows the user's own board as soon as there is one.
  var ART = {
    make: '<svg viewBox="0 0 280 130" aria-hidden="true"><g fill="none" stroke="#171b24" stroke-width="4" stroke-linecap="round"><path d="M80 52h28M172 52h28"/><path d="M264 52h4q8 0 8 8v44q0 8-8 8H12q-8 0-8-8V60q0-8 8-8h2" stroke-dasharray="1 9"/></g><rect x="16" y="28" width="64" height="48" rx="8" fill="#171b24"/><rect x="108" y="28" width="64" height="48" rx="8" fill="#fff"/><rect x="200" y="28" width="64" height="48" rx="8" fill="#171b24"/><path d="M28 42h24M28 52h32M28 62h18" stroke="#ffc21a" stroke-width="4" stroke-linecap="round"/><path d="M140 41v22M129 52h22" stroke="#171b24" stroke-width="5" stroke-linecap="round"/><path d="M226 42l14 10-14 10z" fill="#ffc21a"/></svg>',
    edit: '<svg viewBox="0 0 280 130" aria-hidden="true"><rect x="70" y="20" width="140" height="90" rx="9" fill="#fff"/><path d="M88 44h50M88 62h70M88 80h38" stroke="#171b24" stroke-width="6" stroke-linecap="round"/><path d="M190 44h.1M190 62h.1" stroke="#1c62c4" stroke-width="10" stroke-linecap="round"/></svg>',
    tv: '<svg viewBox="0 0 280 130" aria-hidden="true"><path d="M140 100v14M108 116h64" stroke="#8c98ab" stroke-width="6" stroke-linecap="round"/><rect x="58" y="10" width="164" height="94" rx="9" fill="#0d1016" stroke="#8c98ab" stroke-width="4"/><rect x="70" y="22" width="66" height="70" rx="4" fill="#ffc21a"/><path d="M80 40h38M80 52h28" stroke="#171b24" stroke-width="5" stroke-linecap="round"/><path d="M150 36h54M150 52h54M150 68h36" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>'
  };
  // The first page: make a board, edit one, or be the screen.
  function home(editing) {
    var old = document.querySelector('.home'); if (old) old.remove();
    var saved = state.shows.filter(function (s) { return s.slides.length; }), page;
    function close() { page.remove(); }
    function choice(cls, title, text, go) {
      var p = h('div.art'); if (ART[cls]) p.innerHTML = ART[cls];
      return h('button.choice.' + cls, { onclick: go }, p, h('div.say', null, h('b', null, title), h('span', null, text)));
    }
    function thumb(p, b, wide) { // a small picture of the first card
      var s = flowOrder(b)[0] || b.slides.filter(function (x) { return !isChoice(x); })[0] || b.slides[0], p1 = baseOf(b), W = Math.min(wide, wide * 9 / 16 * p1[0] / p1[1]), w = h('div', { style: 'overflow:hidden;margin:0 auto;height:' + wide * 9 / 16 + 'px;width:' + W + 'px' });
      p.appendChild(w); mount(w, s, b);
    }
    var boards = h('div.boards', null, saved.map(function (s) {
      return h('button.board', { onclick: function () { close(); state.current = s.id; pickShow(s.id); save(); } }, h('div.pic'), h('b', null, s.name), h('span', null, s.slides.length + (s.slides.length === 1 ? ' card' : ' cards')));
    }));
    page = h('div.home.viewer', null, h('div.v-page.first', null, h('div.brand', null, h('img', { src: 'icon.svg', alt: '' }), h('span.names', null, 'Display Board Studio', h('small', null, 'Illuminate your displays with menus, adverts and live data'))),
      editing ? [h('h1', null, 'Which board do you want to edit?'), saved.length ? boards : h('p', null, 'There are no saved boards on this device yet.'),
        h('div.v-actions', null, h('button', { onclick: function () { home(false); } }, 'Back'), h('button', { onclick: function () { openFile(close); } }, 'Open a board or PowerPoint file')), h('p.cline', null, coffeeLink())]
      : [h('h1', null, 'What would you like to do?'), h('div.choices', null,
        choice('make', 'Make a board', 'Pick a ready-made menu, advert or info board and change the words.', templates.open),
        choice('edit', 'Edit a board', saved.length ? 'Change prices, adverts or the order on a board you already made.' : 'Open a board you made before.', function () { home(true); }),
        choice('tv', 'Use this as the screen', 'For the TV on the wall. It only shows the board; you change it from your phone or computer.', function () { host.mode('screen'); })),
        h('div.v-actions', null, screens.any() && h('button', { onclick: screens.notices }, 'Notice'), h('button', { onclick: screens.manage }, 'Manage displays'), h('button', { onclick: campaign.open }, 'Social media export'), h('button', { onclick: billboard.create }, 'Make a billboard'), pins() && h('button.plain', { onclick: enter }, 'Lock'), screens.flag(true)), h('p.cline', null, h('button.foot', { onclick: about.open }, 'Free and open source · About'), coffeeLink())]));
    document.body.appendChild(page);
    [].forEach.call(boards.querySelectorAll('.pic'), function (p, i) {
      p.style.height = p.clientWidth * 9 / 16 + 'px'; thumb(p, saved[i], p.clientWidth);
    });
    var art = page.querySelector('.choice.edit .art'), mine = saved.filter(function (s) { return s.id === state.current; })[0] || saved[0];
    if (art && mine) { art.textContent = ''; art.appendChild(h('div.mini')); thumb(art.firstChild, mine, art.firstChild.clientWidth); }
    page.querySelector('.choice,.board,button').focus();
  }
  function lookDialog() {
    var still = sameBoard(); function set(fn) { change(fn); drawFlow(); drawPanel(); if (pg) drawStage(); lists.draw(); if (isOpen('Look')) lookDialog(); }
    function swatch(id, name) { return h('button.swatch.t-' + id + (show.theme === id ? '.on' : ''), { onclick: function () { set(function () { show.theme = id; if (id === 'own' && !show.own) show.own = { bg: '#24344d', accent: '#ffc21a' }; }); } }, h('b', null, name), h('i')); }
    var own = show.own || { bg: '#24344d', accent: '#ffc21a' }, o = swatch('own', 'Your colours'); o.style.cssText = '--bg:' + own.bg + ';--accent:' + own.accent + ';--ink:' + (contrast(own.bg, '#ffffff') > contrast(own.bg, '#14181f') ? '#fff' : '#14181f');
    function colour(k, t) { return h('label.colour', null, t, h('input', { type: 'color', value: own[k], onchange: function () { var v = this.value; set(function () { show.own[k] = v; }); } })); }
    dialog('Look', h('div', null, h('div.buttons', null, h('button', { onclick: brandDialog }, 'Your brand')), labelled('Font of the whole board', h('select', { onchange: function () { var v = this.value; set(function () { if (v) show.font = v; else delete show.font; }); } }, FONTS.slice(1).map(function (f) { var o = h('option', { value: f[0] === 'inter' ? '' : f[0], selected: (show.font || 'inter') === f[0] }, f[1]); o.style.fontFamily = f[2]; return o; }))), h('div.swatches', null, swatch('slate', 'Slate'), swatch('paper', 'Paper'), swatch('chili', 'Chili'), swatch('garden', 'Garden'), swatch('navy', 'Navy'), swatch('contrast', 'High contrast'), o),
      show.theme === 'own' && h('div.buttons', null, colour('bg', 'Background'), colour('accent', 'Prices and bars')),
      h('h3', null, 'Music'), musicBox(lookDialog), h('h3', null, 'Screen'), h('div.seg', null, [['wide', 'Wide'], ['tall', 'Tall'], ['turned', 'Tall, on a TV turned on its side']].map(function (x) {
        return h('button' + (!show.bill && show.shape === x[0] ? '.on' : ''), { onclick: function () { set(function () { show.shape = x[0]; delete show.bill; tidy(); }); fitAll(); } }, x[1]);
      }), h('button' + (show.bill ? '.on' : ''), { onclick: billboard.open }, show.bill ? 'Billboard, ' + show.bill.w + ' × ' + show.bill.h : 'Billboard')), h('label.check', null, h('input', { type: 'checkbox', checked: !show.keep, onchange: function () { var v = this.checked; set(function () { if (v) delete show.keep; else show.keep = true; }); } }), 'Rearrange this board to fill screens of another shape'), h('h3', null, 'Logo'), h('div.buttons', null, show.logo && h('img.logo', { src: 'media/' + show.logo.file, alt: 'Your logo' }), h('button', { onclick: function () {
        host.pick(false, function () { toast('Adding…'); }).then(good).then(function (l) { l = l.filter(function (m) { return !VIDEO.test(m.file); }); if (l.length && still()) set(function () { show.logo = l[0]; }); }).catch(noRoom);
      } }, show.logo ? 'Change logo' : 'Add a logo'), show.logo && h('button.quiet', { onclick: function () { set(function () { delete show.logo; }); } }, 'Remove'))));
  }

  // ---- The form for the selected card
  function select(id) {
    if (lists.card() && lists.card().id !== id) lists.close();
    sel = id; lastKey = '';
    show.slides.forEach(function (s) { if (cards[s.id]) cards[s.id].classList.toggle('sel', s.id === id); });
    drawPanel(); if (id) tickLive([card(id)]);
  }
  function fresh() { // after a change: this card's picture and the large preview
    clearTimeout(fresh.t);
    fresh.t = setTimeout(function () {
      var s = card(sel); if (!s) return; drawCard(s); preview(s); if (!inline.typing()) { if (pg) drawStage(); if (lists.card()) lists.draw(); }
      if (!player.on()) return;
      if (s.type === 'advert' || s.type === 'page') player.put(s); else player.redraw(s);
    }, 120);
  }
  function preview(s) {
    if (!$preview || !$preview.isConnected) return;
    $preview.style.height = $preview.clientWidth * 1 / ratio() + 'px';
    var ok = mount($preview, s, show), w = $panel.querySelector('.toomuch'); if (w) w.hidden = ok;
  }
  function field(s, k, text, more) {
    var a = Object.assign({ value: s[k] || '', placeholder: text, 'aria-label': text, oninput: function () { var v = this.value; change(function () { s[k] = v; }, k + (s.id || rowKey(s))); fresh(); } }, more || {});
    return h('input', a);
  }
  var rowIds = 0; function rowKey(r) { if (!r.k) Object.defineProperty(r, 'k', { value: ++rowIds }); return r.k; }
  function labelled(t, el) { return h('label.f', null, h('span', null, t), el); }
  function again() { fresh(); drawPanel(); }

  var ROW = { menu: [['name', 'Item'], ['price', 'Price']], numbers: [['name', 'Label'], ['value', 'Number'], ['unit', 'Unit']], workload: [['name', 'Name'], ['value', 'Has'], ['max', 'Can take']], servers: [['name', 'Name'], ['address', 'Address, like shop.com or 192.168.1.5']] };
  var WORD = { menu: 'item', numbers: 'number', workload: 'person or team', servers: 'server or website' };
  function rowEditor(s) {
    if (s.type === 'menu' && s.columns) sortCols(s);
    var rows = s.rows = s.rows || [], list = h('div.rows'), cols = s.type === 'menu' && !pg && !s.photo && show.shape === 'wide' ? menuCols(s) : [];
    function follow(r) { if (!s.columns) return; var i = rows.indexOf(r), o = rows[i - 1] || rows[i + 1]; if (o) r.col = o.col; } // a moved row joins the column it lands in
    function addRow(r, at) { change(function () { rows.splice(at === undefined ? rows.length : at, 0, r); follow(r); }); again(); var x = $panel.querySelectorAll('.row')[at === undefined ? rows.length - 1 : at]; if (x) x.querySelector('input').focus(); }
    rows.forEach(function (r, i) {
      var parts = r.head ? [field(r, 'name', 'Heading', { 'class': 'head' })] : ROW[s.type].map(function (f) {
        return field(r, f[0], f[1], { 'class': 'c-' + f[0], onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); addRow({}, i + 1); } } });
      });
      var grip = h('button.grip', { title: 'Drag to move', 'aria-label': 'Move: drag, or use the up and down keys', onkeydown: function (e) {
        var d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!d || !rows[i + d]) return; e.preventDefault();
        change(function () { rows.splice(i, 1); rows.splice(i + d, 0, r); if (s.columns) r.col = rows[i].col; }); again(); $panel.querySelectorAll('.grip')[i + d].focus();
      }, onpointerdown: function (e) {
        e.preventDefault(); var to = i, all = [].slice.call(list.querySelectorAll('.row')); all[i].classList.add('moving');
        track(e, function (v) {
          to = all.length - 1; for (var j = 0; j < all.length; j++) { var b = all[j].getBoundingClientRect(); if (v.clientY < b.top + b.height / 2) { to = j > i ? j - 1 : j; break; } }
          all.forEach(function (x, j) { x.classList.toggle('over', j === to && to !== i); });
        }, function (v, c) { if (!c && to !== i) change(function () { rows.splice(i, 1); rows.splice(to, 0, r); follow(r); }); again(); });
      } }, '⠿');
      cols.forEach(function (c, n) { if (cols.length > 1 && c[0] === r) list.appendChild(h('div.colname', null, 'Column ' + 'ABC'[n])); });
      list.appendChild(h('div.row' + (r.head ? '.ishead' : ''), { ondragover: function (e) { if (s.type === 'menu') e.preventDefault(); }, ondrop: function (e) { if (s.type !== 'menu' || r.head || !e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); setPhoto(r, host.addFiles([e.dataTransfer.files[0]], adding)); } }, h('div.r1', null, grip, parts, h('button.x', { title: 'Remove', 'aria-label': 'Remove', onclick: function () { if (!once()) return; change(function () { rows.splice(i, 1); }); again(); } }, '✕')),
        s.type === 'menu' && !r.head && h('div.r2', null, dishPhoto(r), field(r, 'desc', 'Description (optional)'), h('label.check', null, h('input', { type: 'checkbox', checked: !!r.off, onchange: function () { var v = this.checked; change(function () { r.off = v; }); fresh(); } }), 'Sold out')),
        s.type === 'numbers' && h('details.r3', { open: !!(r.warn || r.bad) }, h('summary', null, 'Show a warning'), h('div', null, labelled('Watch at', field(r, 'warn', '20', { inputmode: 'decimal' })), labelled('Problem at', field(r, 'bad', '40', { inputmode: 'decimal' }))))));
    });
    return h('div', null, list, h('div.buttons', null, h('button', { onclick: function () { addRow({}); } }, 'Add ' + WORD[s.type]),
      s.type === 'menu' && h('button', { onclick: function () { addRow({ head: true, name: '' }); } }, 'Add heading'), h('button', { onclick: function () { pasteDialog(s); } }, 'Paste a list')));
  }
  // ---- Photos
  function adding() { toast('Adding…'); }
  function noRoom() { toast('That could not be added. Is there enough free space?', true); }
  // A photo beside a dish is shown small. Kept at full size, a menu with many would need hundreds of MB of memory on every screen.
  function setPhoto(r, files) {
    var at = hold(r);
    files.then(good).then(function (l) { var m = l.filter(function (x) { return !VIDEO.test(x.file); })[0]; return m && photo.smaller('media/' + m.file, r.type === 'menu' ? 2160 : 1280).then(function (b) { return b ? host.put(b.blob, b.ext) : m.file; }, function () { return m.file; }).then(function (f) { m.file = f; return m; }); })
      .then(function (m) { var q = m && at(); if (!q) return; change(function () { q.photo = m; }); again(); toast('Added'); }).catch(noRoom);
  }
  function dishPhoto(r) {
    return h('button.dish', { title: r.photo ? 'Change the photo' : 'Add a photo of this', 'aria-label': (r.photo ? 'Change the photo of ' : 'Add a photo of ') + (r.name || 'this item'), onclick: function () { photoDialog(r); } }, r.photo ? h('img', { src: 'media/' + r.photo.file, alt: '' }) : 'Photo');
  }
  function photoDialog(r) {
      if (!r.photo) { var c1 = dialog('Photo of ' + (r.name || 'this item'), h('div.buttons', null, h('button.primary', { onclick: function () { c1(); setPhoto(r, host.pick(false, adding)); } }, 'From this device'), h('button', { onclick: function () { setPhoto(r, free.pictures()); } }, 'Free pictures'))); return; }
      var close = dialog(r.name || 'Photo', h('div', null, partPicker(r.photo), cutButton(r, 'photo'), h('div.buttons', null, h('button.primary', { onclick: function () { close(); setPhoto(r, host.pick(false, adding)); } }, 'Change photo'), h('button', { onclick: function () { setPhoto(r, free.pictures()); } }, 'Free pictures'), h('button.danger', { onclick: function () { close(); change(function () { delete r.photo; }); again(); } }, 'Remove photo'))));
  }
  // o[key] is the picture; after(o, r) may fit its box to what is left.
  function other() { toast('The photo was changed meanwhile, so this was not used.', true); }
  function cutButton(o, key, after) {
    var m = o[key]; if (!m || /\.gif$|\.(mp4|m4v|webm|mov|mkv|ogv)$/i.test(m.file)) return null;
    return h('div.buttons', null, h('button', { onclick: function () { effectsFor(o, key); } }, m.fx ? 'Change the effect' : 'Effects'), h('button', { onclick: function () {
      var at = hold(o); cutout.open(m.file, dialog, track, function (blob, r) {
        host.put(blob, 'png').then(function (file) { var q = at(); if (!q) return; if (!q[key] || q[key].file !== m.file) return other(); change(function () { q[key] = { file: file, name: m.name, r: Math.round(r * 1000) / 1000, cut: true }; if (m.src) q[key].src = m.src; if (after) after(q, r); }); again(); toast('Cut out. Undo brings the background back.'); }).catch(noRoom);
      });
    } }, 'Cut out, remove background'));
  }
  // Scripts that few people need are read when they are.
  function lazy(l) {
    return l.reduce(function (p, f) { return p.then(function () { return lazy[f] = lazy[f] || new Promise(function (ok, no) { var s = h('script', { src: f }); s.onload = ok; s.onerror = function () { s.remove(); delete lazy[f]; no(); }; document.body.appendChild(s); }); }); }, Promise.resolve());
  }
  // The photo with the effect is a new picture; the original stays, to change the effect or to go back.
  function effectsFor(o, key) {
    var m = o[key], from = m.fx ? m.fx.from : m.file;
    var at = hold(o); function put(file, fx) { var q = at(); if (!q) return; if (!q[key] || q[key].file !== m.file) return other(); change(function () { var n = Object.assign({}, m, { file: file }); if (fx) n.fx = fx; else delete n.fx; q[key] = n; }); again(); toast(fx ? 'Effect added. Undo takes it away.' : 'The original photo is back.'); }
    lazy(['looks.js', 'effects.js']).then(function () { effects.open(m, dialog, function (blob, ext, fx) { if (!blob) return put(from); host.put(blob, ext).then(function (file) { fx.from = from; put(file, fx); }).catch(noRoom); }); }, function () { toast('Effects could not be opened. Open the app again.', true); });
  }
  // Keeps what is left of the picture as big as it was.
  function fitCut(e, r) {
    var px = ratio(), w = e.w, H = w * px / r; if (H > e.h) { H = e.h; w = H * r / px; }
    e.x = cut(e.x + (e.w - w) / 2); e.y = cut(e.y + (e.h - H) / 2); e.w = cut(w); e.h = cut(H); e.fit = 'contain';
  }
  // Press the face or the food: that part stays in view, whatever shape the picture gets.
  function partPicker(m) {
    var at = m.at || [50, 50], dot = h('i'), box;
    function show1() { dot.style.left = at[0] + '%'; dot.style.top = at[1] + '%'; }
    function set1(x, y) { at = [x, y].map(function (n) { return Math.max(0, Math.min(100, Math.round(n))); }); change(function () { m.at = at; }, 'at' + m.file); show1(); fresh(); }
    function to(e) { var b = box.getBoundingClientRect(); set1((e.clientX - b.left) / b.width * 100, (e.clientY - b.top) / b.height * 100); }
    box = h('div.partpick', { tabindex: 0, role: 'group', 'aria-label': 'What must stay in view: press it, or use the arrow keys', onpointerdown: function (e) { e.preventDefault(); to(e); track(e, to, function () { lastKey = ''; }); },
      onkeydown: function (e) { var d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key]; if (d) { e.preventDefault(); set1(at[0] + d[0], at[1] + d[1]); } } }, h('img', { src: 'media/' + m.file, alt: '', draggable: 'false' }), dot);
    show1(); return h('div.f', null, h('span', null, 'Press what must stay in view'), box);
  }
  // Puts pictures on the page being built, in their own shape. On an empty picture box, the first one fills it.
  function placeMedia(l, p) {
    var hit = p ? pg.els.filter(function (e) { return e.type === 'media' && p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h; }).pop() : null, free = pg.els.filter(function (e) { return e.type === 'media' && !e.media; }), px = ratio();
    if (hit && !hit.media) { free.splice(free.indexOf(hit), 1); free.unshift(hit); } else if (p) free = [];
    change(function () {
      l.forEach(function (m, i) {
        var e = free.shift(); if (e) { e.media = m; pel = e.id; return; }
        var w = 40, H = w * px / m.r; if (H > 60) { w *= 60 / H; H = 60; }
        var c = p || { x: 50, y: 50 }; e = element('media', { media: m, w: cut(w), h: cut(H), x: cut(Math.max(0, Math.min(100 - w, c.x - w / 2 + i * 4))), y: cut(Math.max(0, Math.min(100 - H, c.y - H / 2 + i * 4))) }); pel = e.id;
        if (!pg.auto) pg.els.push(e); else intoZone(pg.els, e, zoneAt(zones, c) || 'a', c.y);
      });
      inOrder();
    });
    pick(pel); fresh(); toast('Added');
  }
  function toPage(p) { // files take a while: only for the page that is open now
    var on = pg.id, still = sameBoard(); return function (l) { if (!l.length || !still()) return; if (pg && pg.id === on) placeMedia(l, p); else toast('Not added, because the page was closed meanwhile.', true); };
  }
  function pasted(e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) && [].indexOf.call(e.clipboardData && e.clipboardData.types || [], 'text/plain') >= 0) return; // words with a picture of them, as from Excel
    var fs = [].slice.call(e.clipboardData && e.clipboardData.files || []).filter(function (f) { return /^(image|video)\//.test(f.type) || !f.type; }); if (!fs.length && pg && clip && !/INPUT|TEXTAREA/.test(e.target.tagName) && !document.querySelector('.shade,.home')) { e.preventDefault(); return putIn(clip); } if (!fs.length || !role || document.querySelector('.shade,.home') || player.on()) return;
    e.preventDefault(); var still = sameBoard(), put = pg && toPage(); host.addFiles(fs, adding).then(function (l) { return put ? good(l).then(put) : addMedia(l, {}, still); }).catch(noRoom);
  }
  function pasteDialog(s) {
    var hint = { menu: 'Mains:\nBeef burger 95.00\nGrilled chicken 110.00', numbers: 'Sales 128\nOpen tickets 23', workload: 'Person 1  6/10\nPerson 2  9/10', servers: 'Website shop.com\nTill 192.168.1.5' }[s.type];
    var t = h('textarea', { rows: 9, placeholder: hint, 'aria-label': 'Your list' });
    function use(all) { var r = parsePaste(s.type, t.value); if (!r.length) return; close(); change(function () { s.rows = all ? r : s.rows.concat(r); }); again(); }
    var close = dialog('Paste a list', h('div', null, h('p', null, 'One per line. Copying from Excel, Word or a message works too.'), t, h('div.buttons', null, h('button.primary', { onclick: function () { use(true); } }, 'Replace the list'), h('button', { onclick: function () { use(false); } }, 'Add to the list'))));
  }
  function linkEditor(s) {
    var L = s.link, l = live[s.id] || {}, box = h('input', { type: 'url', value: L.url || '', placeholder: 'Paste a link', 'aria-label': 'Link' });
    function connect(e) {
      e.preventDefault(); var u = box.value.trim(); if (!u) return;
      change(function () { if (u !== L.url) { L.url = u; delete L.map; delete L.last; } }); live[s.id] = null;
      b.textContent = 'Connecting…'; refresh(s).then(function () { save(); again(); });
    }
    var b = h('button.primary', { type: 'submit' }, 'Connect');
    return h('div', null, h('p.soft', null, 'Works with a Google Sheet (shared with “Anyone with the link”), or any link that gives a CSV or JSON list. Change the sheet, and the screen follows.'),
      h('form.linkrow', { onsubmit: connect }, box, b),
      l.error ? h('p.error', null, l.error) : l.rows && h('p.good', null, 'Connected: ' + l.rows.length + (l.rows.length === 1 ? ' line' : ' lines')),
      l.cols && L.map && h('div.maps', null, h('h3', null, 'Which column is which?'), FIELDS[s.type].map(function (f) {
        return labelled(f[1], h('select', { onchange: function () { var v = this.value; change(function () { L.map[f[0]] = v; }); refresh(s).then(again); } },
          h('option', { value: '', selected: !L.map[f[0]] }, '(none)'), l.cols.map(function (c) { return h('option', { value: c, selected: L.map[f[0]] === c }, c); })));
      })), every(L, 60, 'Check for changes every'));
  }
  function every(o, def, text) {
    return labelled(text, h('select', { onchange: function () { var v = +this.value; change(function () { o.every = v; }); } }, [[10, '10 seconds'], [30, '30 seconds'], [60, 'minute'], [300, '5 minutes'], [900, '15 minutes']].map(function (x) { return h('option', { value: x[0], selected: (o.every || def) === x[0] }, x[1]); })));
  }
  function content(s) {
    if (!KINDS.propertyIsEnumerable(s.type) && !pg) return [h('p.soft', null, 'This card was made with a newer version of Display Board Studio. Update the app to change it.')];
    if (s.type === 'page') return [labelled('Name', field(s, 'name', 'Name of this page')), h('div.buttons', null, h('button.primary', { onclick: function () { design(s); } }, 'Open the page builder'))];
    if (s.type === 'advert') {
      var vid = s.media && VIDEO.test(s.media.file);
      var use = function (files) {
        var still = sameBoard(), id = s.id;
        files.then(good).then(function (l) {
          if (!l.length || !still()) return; var s = card(id); if (!s) return;
          change(function () { var ex = s.title === 'Your advert here'; s.media = l[0]; s.name = l[0].name.replace(/\.[^.]+$/, ''); if (ex) { s.title = ''; s.text = ''; }
            var prev = s; l.slice(1).forEach(function (m) { prev = add('advert', { media: m, title: '', text: '', name: m.name.replace(/\.[^.]+$/, '') }, { line: prev }); }); });
          drawFlow(); again();
        }).catch(noRoom);
      };
      return [h('div.buttons', null, h('button.primary', { onclick: function () { use(host.pick(!s.media, adding)); } }, s.media ? 'Change picture or video' : 'Add picture or video'), h('button', { onclick: function () { use(free.pictures()); } }, 'Free pictures'), s.media && h('button.quiet', { onclick: function () { change(function () { delete s.media; }); again(); } }, 'Remove')),
        s.media && h('div.seg', null, [['cover', 'Fill the screen'], ['contain', 'Show all of it']].map(function (x) { return h('button' + ((s.fit || 'cover') === x[0] ? '.on' : ''), { onclick: function () { change(function () { s.fit = x[0]; }); again(); } }, x[1]); })),
        labelled('Big words', field(s, 'title', s.media ? 'Optional' : 'For example: Two for one today')), labelled('Small words', field(s, 'text', 'Optional')),
        vid && tick('Play the whole video', s.full !== false, function (v) { s.full = v; }), vid && tick('Play its sound', !!s.sound, function (v) { s.sound = v; }),
        s.media && !vid && s.fit !== 'contain' && partPicker(s.media), s.media && !vid && cutButton(s, 'media', function (q) { q.fit = 'contain'; }), s.media && !vid && tick('Slow zoom', !!s.zoom, function (v) { s.zoom = v; })];
    }
    var el = !!pg, linkable = s.type !== 'servers', on = s.link && s.link.on;
    return [!el && !on && !player.on() && !lists.card() && h('div.buttons', null, h('button.primary', { onclick: function () { openCard(s); } }, icon('page'), 'Open it large and drag')), !el && labelled('Title', field(s, 'title', 'Title')), !el && labelled('Line below the title', field(s, 'sub', 'Optional')),
      linkable && h('div.seg', null, h('button' + (on ? '' : '.on'), { onclick: function () { change(function () { if (s.link) s.link.on = false; }); again(); } }, 'Type it here'),
        h('button' + (on ? '.on' : ''), { onclick: function () { change(function () { s.link = s.link || {}; s.link.on = true; }); again(); } }, 'Get it from a link')),
      on ? linkEditor(s) : rowEditor(s),
      s.type === 'servers' && [tick('Also show the device that plays this', !!s.pc, function (v) { s.pc = v; }), every(s, 30, 'Check every')],
      s.type === 'menu' && !el && h('div.buttons', null, h('button', { onclick: function () { setPhoto(s, host.pick(false, adding)); } }, s.photo ? 'Change photo' : 'Add a photo beside it'), h('button', { onclick: function () { setPhoto(s, free.pictures()); } }, 'Free pictures'), s.photo && h('button.quiet', { onclick: function () { change(function () { delete s.photo; }); again(); } }, 'Remove photo')), s.type === 'menu' && !el && s.photo && partPicker(s.photo)];
  }
  function tick(t, on, fn) { return h('label.check', null, h('input', { type: 'checkbox', checked: on, onchange: function () { var v = this.checked; change(function () { fn(v); }); again(); live[pel || sel] = null; tickLive([card(sel)]); } }), t); }
  function timing(s) {
    var w = s.when, whole = s.type === 'advert' && s.media && VIDEO.test(s.media.file) && s.full !== false;
    return h('div.timing', null, h('h3', null, 'When it shows'), !whole && h('label.secs', null, 'Show for', h('input', { type: 'number', min: 2, max: 3600, value: s.secs || 10, oninput: function () { var v = Math.max(2, Math.min(3600, +this.value || 10)); change(function () { s.secs = v; }, 'secs' + s.id); fresh(); } }), 'seconds'),
      h('div.seg.whens', null, schedule.choices(s, function () { again(); drawFlow(); })),
      w && days(w), comes(s), tick('Switch this card off for now', !!s.hidden, function (v) { s.hidden = v; }));
  }
  // How this card takes the place of the one before
  function comes(s) {
    return h('div', null, labelled('How it comes', h('select', { onchange: function () { var v = this.value; change(function () { if (v) s.come = v; else delete s.come; }); again(); } }, [['', 'Fades in'], ['cut', 'At once'], s.type === 'page' && ['morph', 'Morph: things move to their new place']].filter(Boolean).map(function (x) { return h('option', { value: x[0], selected: x[0] === (s.come || '') }, x[1]); }))),
      s.come === 'morph' && [h('label.secs', null, 'Takes', h('input', { type: 'number', min: .3, max: 10, step: .1, value: comeSecs(s), onchange: function () { var v = Math.max(.3, Math.min(10, +this.value || 1.2)); change(function () { s.comeSecs = v; }); again(); } }), 'seconds'), h('p.soft', null, 'Copy the page before this one, then move, turn or resize things on the copy. What is on both pages moves there.')]);
  }
  function days(w) {
    return h('div.when', null, schedule.dates(w, function () { again(); drawFlow(); }), !(w.dates && w.from === w.to) && h('div.secs', null, 'From', time(w, 'from'), 'to', time(w, 'to')), h('div.days', null, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (d, i) {
        var all = !w.days.length, on = all || w.days.indexOf(i) >= 0;
        return h('button' + (on ? '.on' : ''), { 'aria-pressed': String(on), onclick: function () { change(function () { var l = all ? [0, 1, 2, 3, 4, 5, 6] : w.days; l = on ? l.filter(function (x) { return x !== i; }) : l.concat(i); w.days = l.length === 7 ? [] : l.length ? l : w.days; }); again(); } }, d);
      })));
  }
  function time(w, k) { return timeField('time', w[k], k, function (v) { change(function () { w[k] = v; if (w.part) delete w.part; }); }, again); }
  // A field tells of its change when it is left. Drawing the panel at once would take away the field or the button that is just being pressed,
  // so that waits until the press or the Tab has arrived. Then the same field has the focus again.
  var late = false, pressed = false, keys = '';
  function lateNow() { if (late && !pressed) drawPanel(); }
  ['pointerdown', 'pointerup', 'pointercancel'].forEach(function (t) { window.addEventListener(t, function () { pressed = t === 'pointerdown'; keys = ''; if (late) setTimeout(lateNow); }, true); });
  window.addEventListener('keydown', function (e) { pressed = false; keys = e.key; }, true);
  function controls() { return [].slice.call($panel.querySelectorAll('input,select,textarea,button,summary')); }
  function called(x) { var l = x.closest('label,.f'); return x.tagName + (x.getAttribute('aria-label') || x.title || (l && l.firstChild && x.tagName !== 'BUTTON' ? l.firstChild : x).textContent).slice(0, 60); }
  function drawPanel() {
    var ev = window.event, a = document.activeElement, all, n, nth, from, to;
    if (ev && ev.type === 'change' && $panel.contains(ev.target)) {
      if (!/^(text|search|url|number|time|date|datetime-local|textarea)$/.test(ev.target.type)) pressed = false; // chosen, not left
      late = true; setTimeout(lateNow); setTimeout(function () { pressed = false; lateNow(); }, 700); return;
    }
    late = false;
    if (a && $panel.contains(a) && (keys || a.tagName !== 'BUTTON')) { all = controls(); n = called(a); nth = all.slice(0, all.indexOf(a)).filter(function (x) { return called(x) === n; }).length; try { from = a.selectionStart; to = a.selectionEnd; } catch (e) {} }
    panelNow();
    if (!n || document.activeElement !== document.body) return; a = controls().filter(function (x) { return called(x) === n; })[nth]; if (!a || a.disabled) return;
    a.focus({ preventScroll: true }); if (keys === 'Tab' && a.select) a.select(); else if (typeof from === 'number') try { a.setSelectionRange(from, to); } catch (e) {}
  }
  function panelNow() {
    if (pg) { var e0 = pel && part(pel); if (row && e0 && (e0.rows || []).indexOf(row) >= 0) return drawRowPanel(row, e0); return drawElPanel(); }
    if (lists.chosen()) return drawRowPanel(lists.chosen(), lists.card());
    var s = sel && card(sel), top = $panel.scrollTop;
    document.body.classList.toggle('editing', !!s);
    $panel.textContent = ''; $preview = null; if (!s) return;
    if (isChoice(s)) {
      $panel.appendChild(h('div.phead', null, h('h2', null, 'Choice'), h('button', { onclick: function () { select(null); } }, 'Done')));
      $panel.appendChild(h('div.form', null, choice.form(s), h('div.buttons.end', null, h('button.danger', { onclick: function () { remove(s); } }, 'Delete')))); $panel.scrollTop = top; return;
    }
    $preview = h('div.preview');
    $panel.appendChild(h('div.phead', null, h('h2', null, KINDS[s.type][0]), h('button', { onclick: function () { if (lists.card()) lists.close(); if (player.on()) { document.body.classList.remove('live'); player.hold(false); } select(null); } }, player.on() ? 'Done, keep playing' : 'Done')));
    $panel.appendChild($preview);
    $panel.appendChild(h('p.toomuch.error', { hidden: true }, 'This is too much for one card. Split it over two cards so people can read it.'));
    $panel.appendChild(h('div.form', null, content(s), timing(s), h('div.buttons.end', null,
      h('button', { onclick: function () { var c; change(function () { c = renew(JSON.parse(JSON.stringify(s))); show.slides.push(c); insertAfter(c, s); tidy(); }); drawFlow(); select(c.id); reveal(c); } }, 'Copy this card'),
      h('button.danger', { onclick: function () { remove(s); } }, 'Delete'))));
    preview(s); $panel.scrollTop = top;
  }
  function pickShow(id, keep) {
    if (pg) closeDesign(); lists.close();
    show = state.shows.filter(function (s) { return s.id === id; })[0] || state.shows[0]; state.current = show.id;
    if (!keep || !card(sel)) sel = null; if (!keep) { live = {}; kept = {}; owners = {}; } // a copied board has the same ids
    if (!keep) { Object.keys(cards).forEach(function (k) { cards[k].remove(); }); cards = {}; }
    $app.querySelector('.showname').value = show.name; if (!keep) tidy();
    drawFlow(); drawPanel(); if (!keep) fitAll();
  }

  // ---- The page builder: drag elements onto the page, move them, pull their corners
  var $strip, $tabs, $outline, $status, $aligns, also = [], clip = null, pg = null, pel = null, busy = false, $design, $stage, $guides, scale = 1, part3 = 'enter', showing;
  var EICON = { text: 'M5 6h14M12 6v13', media: ICON.advert, menu: ICON.menu, numbers: ICON.numbers, workload: ICON.workload, servers: ICON.servers, ticker: 'M3 8h18v8H3zM7 12h7M17 10l2 2-2 2',
    clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', countdown: 'M7 4h10M7 20h10M8 4c0 5 8 6 8 16M16 4c0 5-8 6-8 16', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2M20 14v2M14 20h6', box: 'M5 7h14v10H5z' };
  function part(id) { return (pg.els || []).filter(function (e) { return e.id === id; })[0]; }
  function design(s) {
    if (pg) closeDesign(); if (document.activeElement) document.activeElement.blur(); // keys are for the page now
    if (player.on()) player.stop(); row = null;
    pg = s; pel = null; also = []; s.els = s.els || [];
    $stage = h('div.stage'); inline.attach($stage); $guides = h('div.guides');
    $strip = h('div.tline'); $tabs = h('div.tabs'); $outline = h('div.outline'); $status = h('div.statusbar'); $aligns = studio.aligners(lineUp);
    $design = h('div.design', null, $tabs, h('div.dtools', null, h('button.primary', { onclick: closeDesign }, 'Done'), h('b', null, s.name || 'Page'), h('button.autob', { title: 'Puts things in columns and spaces them by itself', onclick: function () { setAuto(!pg.auto); } }, icon('boards'), 'Auto order'), h('button', { onclick: layoutDialog }, icon('page'), 'Layouts'), h('button', { onclick: animateDialog }, icon('animate'), 'Animate'), $aligns,
        h('label.gridpick', { title: 'Things snap to the grid' }, 'Grid', h('select', { onchange: function () { state.grid = +this.value; save(); drawStage(); } }, [[0, 'Off'], [40, 'Fine'], [60, 'Normal'], [120, 'Big']].map(function (g) { return h('option', { value: g[0], selected: gridSize() === g[0] }, g[1]); }))),
        h('button', { onclick: tidyPage, title: 'Puts everything on the page neatly on the grid' }, icon('tidy'), 'Tidy up'), h('div.gap'), h('button.playb', { onclick: showMoves }, icon('play'), 'Play page'), h('button.timeb' + (state.strip !== false ? '.on' : ''), { title: 'When each thing comes and goes', onclick: function () { state.strip = state.strip === false; save(); $design.classList.toggle('timed', state.strip); this.classList.toggle('on', state.strip); drawStage(); } }, 'Timeline'), h('button.setb', { onclick: function () { pick(null); setMore(true); } }, 'Page')),
      studio.side('Toolbox', toolGroups, null, $outline),
      h('div.bench', { onpointerdown: benchDown, oncontextmenu: function (e) { benchMenu(e); } }, $stage), $strip, $status); studio.wheel($design.querySelector('.bench')); $design.classList.toggle('timed', state.strip !== false);
    $app.appendChild($design); document.body.classList.add('designing');
    $design.ondragover = function (e) { e.preventDefault(); };
    $design.ondrop = function (e) {
      e.preventDefault(); e.stopPropagation(); if (!e.dataTransfer.files.length) return;
      host.addFiles([].slice.call(e.dataTransfer.files), adding).then(good).then(toPage(spot(e))).catch(noRoom);
    };
    drawPanel(); drawStage();
  }
  function closeDesign() { var s = pg; if (!s) return; inline.close(); studio.shut(); if (studio.armed()) studio.arm(null); pg = pel = null; also = []; $design.remove(); document.body.classList.remove('designing'); drawCard(s); select(s.id); }
  function spot(e) { var r = $stage.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }; }
  // ---- Automatic order: columns A and B, spaced by themselves
  var zones = null;
  function inOrder() { if (pg.auto) zones = autoPlace(pg.els, show.shape === 'wide'); }
  function setAuto(on) { change(function () { if (on) { pg.auto = true; autoAssign(pg.els); inOrder(); } else delete pg.auto; }); drawPanel(); fresh(); drawStage(); toast(on ? 'Everything is in order. Drag things into column A or B.' : 'Place things anywhere you like'); }
  function drawZones(p, skip) {
    [].forEach.call($stage.querySelectorAll('.zone,.dropline'), function (n) { n.remove(); });
    var at = p && p.x > -4 && p.x < 104 && p.y > -4 && p.y < 104 ? zoneAt(zones, p) : null, first = $stage.querySelector('.frame');
    Object.keys(ZONES).forEach(function (k) {
      var z = zones[k].slice(), empty = !inZone(pg.els, k).length; if (!p && k !== 'a' && k !== 'b') return;
      if (!p) { if (!inZone(pg.els, 'top').length) { z[3] += z[1]; z[1] = 0; } if (!inZone(pg.els, 'foot').length) z[3] = 100 - z[1]; }
      $stage.insertBefore(h('div.zone' + (at === k ? '.hot' : ''), { style: 'left:' + z[0] + '%;top:' + z[1] + '%;width:' + z[2] + '%;height:' + z[3] + '%' }, p && h('span', null, ZONES[k]), empty && (k === 'a' || k === 'b') && h('p', null, 'Drag something here')), first);
    });
    if (!at) return null;
    var l = inZone(pg.els, at).filter(function (e) { return e !== skip; }), n = l.filter(function (e) { return e.y + e.h / 2 > p.y; })[0], z = zones[at], y = n ? n.y - 1 : l.length ? l[l.length - 1].y + l[l.length - 1].h + 1 : z[1] + z[3] / 2;
    $stage.appendChild(h('div.dropline', { style: 'left:' + (z[0] + 2) + '%;width:' + (z[2] - 4) + '%;top:' + Math.max(.5, Math.min(99, y)) + '%;height:4px' }));
    return at;
  }
  function autoMove(v, e) { // dragging one element into another place in the order
    var p0 = spot(v), f = frameOf(e.id), at = null, p = null, moved = false;
    track(v, function (m) {
      p = spot(m); if (!moved) { if (Math.hypot(p.x - p0.x, p.y - p0.y) < .8) return; moved = busy = true; f = frameOf(e.id); }
      var el = $stage.querySelector('.el[data-id="' + e.id + '"]'); [f, el].forEach(function (n) { n.style.left = e.x + p.x - p0.x + '%'; n.style.top = e.y + p.y - p0.y + '%'; }); el.style.opacity = .6; at = drawZones(p, e);
    }, function (m, cancelled) { busy = false; if (!moved) return; if (!cancelled && at) change(function () { intoZone(pg.els, e, at, p.y); inOrder(); }); drawStage(); fresh(); });
  }
  // ---- The grid: square cells, counted in the 1920 x 1080 dots of a page
  function gridSize() { return state.grid === undefined ? 60 : state.grid; }
  function cell(g) { var p = baseOf(show); g = g === undefined ? gridSize() : g; return g ? { x: g / p[0] * 100, y: g / p[1] * 100 } : null; }
  function cut(n) { return Math.round(n * 1000) / 1000; }
  function tidyPage() {
    if (pg.auto) { change(inOrder); drawStage(); fresh(); return; }
    var c = cell() || cell(60);
    function near(v, s) { return cut(Math.round(v / s) * s); }
    change(function () { pg.els.forEach(function (e) {
      var r = near(e.x + e.w, c.x), b = near(e.y + e.h, c.y);
      e.x = near(e.x, c.x); e.y = near(e.y, c.y); e.w = cut(Math.max(c.x, r - e.x)); e.h = cut(Math.max(c.y, b - e.y));
      if (e.type === 'qr') e.h = cut(e.w * c.y / c.x);
      if (e.to) { e.to.x = near(e.to.x, c.x); e.to.y = near(e.to.y, c.y); }
    }); });
    drawStage(); fresh(); toast('Everything is on the grid');
  }
  // To a side of the page with a small margin; pressed again, to the very edge.
  function placeAt(e, side) {
    var m = cell(60);
    function to(k, size, far, gap) { var a = far ? 100 - size - gap : gap; e[k] = cut(Math.abs(e[k] - a) < .1 ? (far ? 100 - size : 0) : a); }
    change(function () {
      if (side === 'left' || side === 'right') to('x', e.w, side === 'right', m.x); else if (side === 'centre') e.x = cut((100 - e.w) / 2);
      else if (side === 'top' || side === 'bottom') to('y', e.h, side === 'bottom', m.y); else e.y = cut((100 - e.h) / 2);
    });
    drawStage(); fresh();
  }
  function drawStage() {
    if (!pg) return;
    inline.finish(false, true); clearTimeout(showing); $stage.classList.remove('showing');
    var wide = show.shape === 'wide', px = baseOf(show), W = px[0], H = px[1], b = $stage.parentNode;
    var room = window.innerWidth > 900 ? 84 : 76; scale = studio.zoomed(Math.max(.05, Math.min((b.offsetWidth - (room > 76 ? 96 : 36)) / W, (b.offsetHeight - room) / H)));
    $stage.style.width = W * scale + 'px'; $stage.style.height = H * scale + 'px';
    mount($stage, pg, show); 
    var on = !!pg.auto; $design.classList.toggle('ordered', on); $design.querySelector('.autob').classList.toggle('on', on); $design.querySelector('.autob').setAttribute('aria-pressed', String(on));
    var c = !on && cell(); if (c) { var net = h('div.net'), gx = W * scale * c.x / 100, gy = H * scale * c.y / 100, two = function (n) { return gx * n + 'px ' + gy * n + 'px'; }; net.style.backgroundSize = [two(4), two(4), two(1), two(1)].join(','); $stage.appendChild(net); }
    $stage.appendChild($guides); $guides.textContent = '';
    pg.els.forEach(function (e) {
      var f = h('div.frame' + (e.id === pel ? '.on' : also.indexOf(e.id) >= 0 ? '.on.also' : '') + (e.lock ? '.fixed' : ''), { tabindex: 0, 'data-f': e.id, 'aria-label': ELEMENTS[e.type][0] });
      f.style.cssText = 'left:' + e.x + '%;top:' + e.y + '%;width:' + e.w + '%;height:' + e.h + '%';
      f.onpointerdown = function (v) { frameDown(v, e, 'move'); };
      f.onkeydown = function (v) { frameKey(v, e); }; f.oncontextmenu = function (v) { frameMenu(v, e); };
      if (e.id === pel && !e.lock && !also.length) ['nw', 'ne', 'sw', 'se'].forEach(function (c) { var k = h('div.corner.' + c); k.onpointerdown = function (v) { frameDown(v, e, c); }; f.appendChild(k); });
      $stage.appendChild(f);
    });
    if (on) { zones = autoPlace(JSON.parse(JSON.stringify(pg.els)), wide); drawZones(); }
    nameColumns($stage, on ? ['a', 'b'].map(function (k) { return [zones[k][0] * W * scale / 100, zones[k][2] * W * scale / 100, ZONES[k]]; }) : []);
    var t = pel && part(pel); if (t && part3 === 'steps' && (t.steps || []).length) steps.goal(t); else if (t && t.loop === 'travel' && t.to) drawGoal(t);
    if (on) ['a', 'b'].forEach(function (k) { var z = zones[k], l = inZone(pg.els, k), e = l[l.length - 1]; plus([z[0] + z[2] / 2, e ? Math.min(97, e.y + e.h + 1) : z[1] + z[3] * .72], k, 99.500 > z[1] + z[3] ? z[1] + z[3] - .5 : 99); });
    else plus([50, 96]);
    props.strip($strip, pg, pel);
    pg.els.forEach(function (e) { if (e.when) { var f = frameOf(e.id); if (f) f.appendChild(h('span.clockmark', { title: schedule.text(e.when) }, icon('clock'))); } });
    if (also.length) inline.bar(null); else frameBar(); around();
  }
  // Where a moving element goes: a second box to drag, with a line to it. how: for a step, {to, from, text, look, put}
  function drawGoal(e, how) {
    var to = how ? how.to : e.to, a = how ? how.from : e, name = how ? how.text : 'Moves to here';
    var f = h('div.goal', { 'aria-label': name, tabindex: 0 }, h('span', null, name)), ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'svg'), l = document.createElementNS(ns, 'line');
    g.setAttribute('class', 'way'); g.appendChild(l);
    function put() {
      f.style.cssText = 'left:' + to.x + '%;top:' + to.y + '%;width:' + e.w + '%;height:' + e.h + '%' + (how ? ';transform:' + how.look : '');
      [['x1', a.x + e.w / 2], ['y1', a.y + e.h / 2], ['x2', to.x + e.w / 2], ['y2', to.y + e.h / 2]].forEach(function (p) { l.setAttribute(p[0], p[1] + '%'); });
    }
    function store() { if (how) how.put(to); }
    put(); $stage.appendChild(g); $stage.appendChild(f);
    f.onkeydown = function (v) { var d = arrow(v); if (d) { v.preventDefault(); change(function () { to.x = cut(to.x + d[0]); to.y = cut(to.y + d[1]); store(); }, 'goal' + e.id); put(); } };
    f.onpointerdown = function (v) {
      if (v.button) return; v.stopPropagation(); v.preventDefault();
      var p0 = spot(v), o = { x: to.x, y: to.y }, moved = false;
      track(v, function (m) {
        var p = spot(m), c = m.altKey ? null : cell(); if (!moved) { moved = busy = true; before(); }
        to.x = cut(Math.max(-e.w, Math.min(100, snap(o.x + p.x - p0.x, 0, m.altKey ? [] : [e.x], c && c.x).v))); to.y = cut(Math.max(-e.h, Math.min(100, snap(o.y + p.y - p0.y, 0, m.altKey ? [] : [e.y], c && c.y).v))); store(); put();
      }, function (m, cancelled) { busy = false; if (!moved) return; if (cancelled) { to.x = o.x; to.y = o.y; store(); undo.pop(); } save(); if (how) drawPanel(); playOne(e); });
    };
  }
  var steps = stepsPart({ change: change, again: function () { again(); drawStage(); }, play: playOne, goal: drawGoal, page: function () { return pg; }, cut: cut });
  function arrow(v) {
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[v.key], c = v.shiftKey ? null : cell();
    return d && [d[0] * (c ? c.x : .25), d[1] * (c ? c.y : .25)];
  }
  function frameOf(id) { return $stage.querySelector('[data-f="' + id + '"]'); }
  function pick(id, more) { if (pel !== id || row) row = null; also = more || []; pel = id; lastKey = ''; drawPanel(); drawStage(); }
  // Near an edge or the middle of something: jump to it. Otherwise to the grid.
  function snap(v, size, lines, grid) {
    var best = grid ? .6 : 1.1, out = null;
    lines.forEach(function (l) { for (var j = 0; j < 3; j++) { var d = l - (v + size * j / 2); if (Math.abs(d) < best) { best = Math.abs(d); out = { v: v + d, at: l }; } } });
    return out || { v: grid ? Math.round(v / grid) * grid : v };
  }
  function frameDown(v, e, how) {
    if (v.button) return;
    v.stopPropagation(); v.preventDefault(); if (document.activeElement) document.activeElement.blur(); // keys are for the page now
    var hit = how === 'move' && FIELDS[e.type] && !(e.link && e.link.on) && [].filter.call($stage.querySelectorAll('.el[data-id="' + e.id + '"] .m-row,.el[data-id="' + e.id + '"] .m-head,.el[data-id="' + e.id + '"] .n-tile,.el[data-id="' + e.id + '"] .w-row'), function (n) { var r = n.getBoundingClientRect(); return v.clientX >= r.left && v.clientX <= r.right && v.clientY >= r.top && v.clientY <= r.bottom; })[0], line = hit && (hit.src || (hit.querySelector('span') || {}).src);
    if (v.ctrlKey || v.metaKey || v.shiftKey) return how === 'move' && toggle(e);
    var group = how === 'move' && also.length && chosen().indexOf(e) >= 0 && !pg.auto ? chosen().filter(function (q) { return q !== e && !q.lock; }).map(function (q) { return [q, q.x, q.y]; }) : null;
    if (group) line = null; else if (pel !== e.id || also.length) pick(e.id); else if ((line ? line.o : null) !== row) { row = line ? line.o : null; drawPanel(); }
    if (e.lock) return; if (pg.auto && how === 'move' && e.zone !== 'back') return autoMove(v, e);
    var p0 = spot(v), o = { x: e.x, y: e.y, w: e.w, h: e.h }, moved = false;
    var c = cell(), lx = c ? [0, 50, 100] : [0, 5, 50, 95, 100], ly = c ? [0, 50, 100] : [0, 6, 50, 94, 100], none = []; pg.els.forEach(function (q) { if (q !== e && !(group && group.some(function (z) { return z[0] === q; }))) { lx.push(q.x, q.x + q.w / 2, q.x + q.w); ly.push(q.y, q.y + q.h / 2, q.y + q.h); } });
    track(v, function (m) {
      var p = spot(m), dx = p.x - p0.x, dy = p.y - p0.y, g = [], free = m.altKey, X = free ? none : lx, Y = free ? none : ly, cx = !free && c && c.x, cy = !free && c && c.y; // Alt: place it freely
      if (!moved) { if (Math.hypot(dx, dy) < .5) return; moved = busy = true; before(); }
      if (how === 'move') {
        var a = snap(o.x + dx, o.w, X, cx), b = snap(o.y + dy, o.h, Y, cy);
        e.x = Math.max(4 - o.w, Math.min(96, a.v)); e.y = Math.max(4 - o.h, Math.min(96, b.v)); g = [a.at, b.at];
      } else {
        var west = how[1] === 'w', north = how[0] === 'n', x = snap(west ? o.x + dx : o.x + o.w + dx, 0, X, cx), y = snap(north ? o.y + dy : o.y + o.h + dy, 0, Y, cy);
        if (west) { e.x = Math.min(o.x + o.w - 4, x.v); e.w = o.x + o.w - e.x; } else e.w = Math.max(4, x.v - o.x);
        if (north) { e.y = Math.min(o.y + o.h - 4, y.v); e.h = o.y + o.h - e.y; } else e.h = Math.max(4, y.v - o.y);
        g = [x.at, y.at];
        if (e.type === 'qr') { var k = ratio(); if (north) e.y = o.y + o.h - e.w * k; e.h = e.w * k; }
      }
      $guides.textContent = '';
      if (g[0] !== undefined) $guides.appendChild(h('i', { style: 'left:' + g[0] + '%;top:0;width:2px;height:100%' }));
      if (g[1] !== undefined) $guides.appendChild(h('i', { style: 'top:' + g[1] + '%;left:0;height:2px;width:100%' }));
      [frameOf(e.id), $stage.querySelector('.el[data-id="' + e.id + '"]')].forEach(function (n) { if (n) { n.style.left = e.x + '%'; n.style.top = e.y + '%'; n.style.width = e.w + '%'; n.style.height = e.h + '%'; } });
      if (how !== 'move') fitSlide($stage.querySelector('.el[data-id="' + e.id + '"]'));
      (group || []).forEach(function (q) { q[0].x = cut(q[1] + e.x - o.x); q[0].y = cut(q[2] + e.y - o.y); [frameOf(q[0].id), $stage.querySelector('.el[data-id="' + q[0].id + '"]')].forEach(function (n) { n.style.left = q[0].x + '%'; n.style.top = q[0].y + '%'; }); });
      where();
    }, function (m, cancelled) {
      busy = false; if (!moved) { if (group && !cancelled) pick(e.id); return; }
      if (cancelled) { Object.assign(e, o); (group || []).forEach(function (q) { q[0].x = q[1]; q[0].y = q[2]; }); undo.pop(); }
      ['x', 'y', 'w', 'h'].forEach(function (k) { e[k] = cut(e[k]); }); inOrder();
      drawStage(); save();
    });
  }
  function frameKey(v, e) {
    var d = arrow(v), l = chosen().indexOf(e) >= 0 ? chosen() : [e]; if (d && e.lock) return v.preventDefault();
    if (d && pg.auto && e.zone !== 'back') {
      v.preventDefault(); change(function () {
        if (v.key === 'ArrowLeft' || v.key === 'ArrowRight') intoZone(pg.els, e, v.key === 'ArrowLeft' ? 'a' : 'b', e.y + e.h / 2);
        else { var l = inZone(pg.els, e.zone), o = l[l.indexOf(e) + (v.key === 'ArrowUp' ? -1 : 1)]; if (o) { var i = pg.els.indexOf(e), j = pg.els.indexOf(o); pg.els[i] = o; pg.els[j] = e; } }
        inOrder();
      }); drawStage(); fresh(); frameOf(e.id).focus();
    } else if (d) { v.preventDefault(); change(function () { l.forEach(function (q) { if (q.lock) return; q.x = cut(q.x + d[0]); q.y = cut(q.y + d[1]); }); }, 'nudge' + e.id); drawStage(); frameOf(e.id).focus(); }
    else if (v.key === 'Delete' || v.key === 'Backspace') { v.preventDefault(); v.stopPropagation(); if (l.length > 1) wipe(); else if (!(row && e.id === pel && dropRow())) removeElement(e); }
    else if (v.key === 'Enter') { v.preventDefault(); pick(e.id); if (e.type === 'text' || e.type === 'ticker') inline.at($stage, e, 'text'); }
  }
  function elementDown(v, b, i, press) { // b: from BLOCKS, or one of the person's own
    if (v.button) return;
    var x0 = v.clientX, y0 = v.clientY, ghost = null, k = b[1];
    track(v, function (m) {
      if (!ghost) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 8) return; ghost = h('div.ghost', null, i.cloneNode(true), b[0]); document.body.appendChild(ghost); }
      ghost.style.left = m.clientX + 'px'; ghost.style.top = m.clientY + 'px'; if (pg.auto) drawZones(spot(m));
    }, function (m, cancelled) {
      if (!ghost) { if (!cancelled) press(m); return; }
      if (cancelled && pg.auto) drawZones();
      ghost.remove(); var p = spot(m); if (b.mine) { if (!cancelled && p.x > -5 && p.x < 105 && p.y > -5 && p.y < 105) putMine(b.mine, p); return; } var d = Object.assign({}, ELEMENTS[k][1], b[2]);
      if (!cancelled && p.x > -5 && p.x < 105 && p.y > -5 && p.y < 105) addBlock(b, k === 'ticker' ? { y: Math.max(0, Math.min(90, p.y - 5)) } : { at: pg.auto ? p : undefined, x: Math.max(0, Math.min(100 - d.w, p.x - d.w / 2)), y: Math.max(0, Math.min(100 - d.h, p.y - d.h / 2)) });
    });
  }
  function addElement(k, more, dress) {
    var e = element(k, more), n = pg.els.length % 5; if (!more && k !== 'ticker') { e.x += n * 3 - 8; e.y += n * 4 - 8; } else if (more && more.x === undefined && more.y === undefined) { e.x = cut(Math.max(2, Math.min(98 - e.w, 50 - e.w / 2 + n * 3 - 6))); e.y = cut(Math.max(2, Math.min(98 - e.h, 50 - e.h / 2 + n * 4 - 8))); }
    if (more && more.drawn) delete e.drawn; else if (k === 'qr' && show.bill) { e.h = Math.min(60, 40 * ratio()); e.w = e.h / ratio(); } else if (k === 'qr' && show.shape !== 'wide') { e.w = 30; e.h = 16.9; }
    change(function () {
      if (dress) dress(e); if (!pg.auto) return pg.els.push(e);
      var len = function (z) { return inZone(pg.els, z).length; }, p = more && more.x !== undefined ? { x: more.at ? more.at.x : e.x + e.w / 2, y: more.at ? more.at.y : e.y + e.h / 2 } : null; delete e.at;
      if (isBack(e)) { e.zone = 'back'; return pg.els.unshift(e); }
      if (k === 'ticker') intoZone(pg.els, e, 'foot'); else if (p) intoZone(pg.els, e, zoneAt(zones, p), p.y); else intoZone(pg.els, e, k === 'text' && !len('top') ? 'top' : len('a') <= len('b') ? 'a' : 'b');
      inOrder();
    }); pick(e.id); tickLive([pg]); fresh(); return e;
  }
  function removeElement(e) { change(function () { pg.els.splice(pg.els.indexOf(e), 1); inOrder(); }); pick(null); fresh(); }
  // Plays the page as the screen will, until it is over or someone presses it.
  function showMoves() {
    if (!pg) return; drawStage();
    var secs = Math.max(2, Math.min(pg.secs || 10, 20)), s = drawSlide(Object.assign({}, pg, { secs: secs }), show, true), old = $stage.querySelector('.slide');
    s.style.transform = old.style.transform; s.style.transformOrigin = '0 0'; $stage.replaceChild(s, old); fitSlide(s); began(s, secs);
  }
  function began(s, secs) {
    $stage.classList.add('showing'); s.onpointerdown = drawStage;
    [].forEach.call(s.querySelectorAll('video'), function (x) { x.muted = true; x.play().catch(function () {}); });
    showing = setTimeout(drawStage, secs * 1000);
  }
  // Shows what one element does, right after it was chosen.
  function playOne(e) {
    clearTimeout(playOne.t);
    playOne.t = setTimeout(function () {
      if (!pg || busy || part(e.id) !== e) return; drawStage();
      var c = Object.assign({}, e, { wait: 0, leave: '' }), k = { slow: 2, fast: .5 }[e.pace] || 1, secs = motion(c, 9, show).start + (e.steps && e.steps.length && e.again ? stepSecs(e) * (e.again === 'back' ? 2 : 1) : 0) + (e.loop === 'travel' ? (+e.takes || 3) * k * (e.once ? 1 : 2) + .3 : e.loop ? 4 : e.exit ? 1.6 * k : .5);
      var n = drawElement(c, show, true, secs), old = $stage.querySelector('.el[data-id="' + e.id + '"]');
      n.classList.add('moving'); old.parentNode.replaceChild(n, old); fitSlide(n); began(n, secs + .3);
    }, 220);
  }
  function animateDialog() {
    var close = dialog('Animate the whole page', h('div', null, h('p.soft', null, 'Pick a style. You can still change each thing afterwards.'), h('div.kinds', null, Object.keys(ANIMATE).map(function (n) {
      return h('button.kind.style', { onclick: function () { change(function () { animateAll(pg.els, n); }); close(); drawPanel(); fresh(); setTimeout(showMoves, 260); } }, h('b', null, n), h('span', null, ANIMATE[n][0]));
    }))));
  }
  function animation(e) {
    var list = { enter: ENTER, loop: LOOP, exit: EXIT }[part3], any = e.enter || e.loop || e.exit || (e.steps || []).length;
    function set(fn) { change(fn); again(); playOne(e); }
    function pickOne(k, l, text) { return labelled(text, h('select', { onchange: function () { var v = this.value; set(function () { if (v) e[k] = v; else delete e[k]; }); } }, l.map(function (x) { return h('option', { value: x[0], selected: String(e[k] || '') === x[0] }, x[1]); }))); }
    var wait = +e.wait || 0, out = h('output', null, wait ? wait + ' s' : 'at once');
    return h('div.anim', null,
      h('div.seg', null, [['enter', 'Comes in'], ['steps', 'Steps'], ['loop', 'By itself'], ['exit', 'Leaves']].map(function (t) { return h('button' + (part3 === t[0] ? '.on' : ''), { onclick: function () { part3 = t[0]; drawPanel(); drawStage(); } }, t[1] + (e[t[0]] && e[t[0]].length ? ' •' : '')); })),
      part3 === 'steps' ? steps.panel(e) : h('div.tiles', null, list.map(function (m) {
        var dot = h('i'), name = m[0] === 'travel' ? 'm-travel' : (part3 === 'exit' ? 'x-' : 'm-') + m[0];
        if (m[0]) dot.style.setProperty('--an', name + ' ' + (part3 === 'loop' ? '1.6s' : '1.1s') + ' ease-in-out infinite' + (m[0] === 'travel' ? ' alternate' : ''));
        return h('button.tile' + ((e[part3] || '') === m[0] ? '.on' : ''), { 'aria-pressed': String((e[part3] || '') === m[0]), onclick: function () { set(function () {
          if (m[0]) e[part3] = m[0]; else delete e[part3];
          if (m[0] === 'travel' && !e.to) { var c = cell(60), d = c.x * 6; e.to = { x: cut(e.x + e.w / 2 < 50 ? e.x + d : e.x - d), y: e.y }; }
        }); } }, h('span.demo', null, dot), m[1]);
      })),
      part3 === 'loop' && e.loop === 'travel' && [h('p.soft', null, 'Drag the orange box to where it should go.'), pickOne('takes', [['1', '1 second'], ['', '3 seconds'], ['6', '6 seconds'], ['12', '12 seconds']], 'The way takes'), tick('Come back again', !e.once, function (v) { e.once = !v; playOne(e); })],
      part3 === 'exit' && e.exit && pickOne('leave', [['', 'At the end of the page'], ['2', 'After 2 seconds'], ['4', 'After 4 seconds'], ['8', 'After 8 seconds']], 'When'),
      any && [pickOne('pace', [['slow', 'Slow'], ['', 'Normal'], ['fast', 'Fast']], 'Speed'),
        h('label.f', null, h('span', null, 'Starts ', out), h('input', { type: 'range', min: 0, max: 10, step: .1, value: wait, oninput: function () { var v = +this.value; out.textContent = v ? v + ' s' : 'at once'; change(function () { if (v) e.wait = v; else delete e.wait; }, 'wait' + e.id); } })),
        h('div.buttons', null, h('button', { onclick: function () { playOne(e); } }, 'Play this'))]);
  }
  function layoutDialog() {
    if (!pg) return;
    var box = h('div.boards'), close = dialog('Start from a layout', h('div', null, h('p.soft', null, pg.els.length ? 'This replaces what is on the page. Undo brings it back.' : ''), box), true);
    Object.keys(LAYOUTS).forEach(function (n) {
      var pic = h('div.pic'), els = layout(n); box.appendChild(h('button.board', { onclick: function () { change(function () { pg.els = els; delete pg.auto; if (pg.name === 'New page' || LAYOUTS[pg.name]) pg.name = n; }); close(); design(pg); fresh(); } }, pic, h('b', null, n)));
      var w = h('div', { style: 'overflow:hidden;margin:0 auto;height:100%;width:' + Math.min(pic.clientWidth, pic.clientWidth * 9 / 16 * ratio()) + 'px' });
      pic.style.height = pic.clientWidth * 9 / 16 + 'px'; pic.appendChild(w); mount(w, { type: 'page', els: els }, show);
    });
  }
  function colours(e, k, text, none) {
    var own = e[k] && e[k][0] === '#';
    return h('div.f', null, h('span', null, text), h('div.dots', null, (none ? [['', none]] : [['', 'Text colour']]).concat([['accent', 'Accent'], ['card', 'Quiet'], ['bg', 'Page colour'], ['#ffffff', 'White'], ['#14181f', 'Black']]).map(function (c) {
      var b = h('button.dot' + ((e[k] || '') === c[0] ? '.on' : '') + (!c[0] && none ? '.none' : ''), { title: c[1], 'aria-label': c[1], onclick: function () { change(function () { if (c[0]) e[k] = c[0]; else delete e[k]; }); again(); } });
      b.style.background = !c[0] ? (none ? '' : 'var(--ink)') : c[0][0] === '#' ? c[0] : 'var(--' + c[0] + ')'; return b;
    }), h('input', { type: 'color', title: 'Any colour', 'aria-label': 'Any colour', value: own ? e[k] : '#1c62c4', onchange: function () { var v = this.value; change(function () { e[k] = v; }); again(); } })));
  }
  function choose(e, k, list, text) { return labelled(text, h('select', { onchange: function () { var v = this.value; change(function () { if (v) e[k] = v; else delete e[k]; }); again(); } }, list.map(function (x) { return h('option', { value: x[0], selected: String(e[k] || '') === String(x[0]) }, x[1]); }))); }
  function mediaButtons(e) {
    function use(files) { putMedia(e, files); }
    return h('div.buttons', null, h('button' + (e.media ? '' : '.primary'), { onclick: function () { use(host.pick(false, adding)); } }, e.media ? 'Change' : 'Choose a picture or video'), h('button', { onclick: function () { use(free.pictures()); } }, 'Free pictures'), e.media && h('button.quiet', { onclick: function () { change(function () { delete e.media; }); again(); } }, 'Remove'));
  }
  function words(e, label) { return labelled(label, h('textarea', { rows: 3, value: e.text || '', oninput: function () { var v = this.value; change(function () { e.text = v; }, 'text' + e.id); fresh(); } })); }
  function drawElPanel() {
    var e = pel && part(pel), top = $panel.scrollTop, body; if (e && also.length) return drawGroupPanel(); if (e) modern(e);
    var theme = show.theme === 'own' ? 'slate' : show.theme;
    document.body.classList.add('editing'); $panel.textContent = ''; $preview = null;
    if (!e) body = [h('p.soft', null, 'Drag things onto the page. Press one to change it, pull its corners to resize it. Things line up with the grid; hold Alt to place them freely. Words grow to fill their box.'), h('h3', null, 'Behind everything'), colours(pg, 'back', 'Colour', 'Theme colour'), mediaButtons(pg), timing(pg)];
    else {
      var list = !!FIELDS[e.type], w = e.type === 'text' || e.type === 'clock' || e.type === 'countdown', at = pg.els.indexOf(e);
      body = [labelled('Name', field(e, 'name', nameOf(e, true))), props.type(e), e.type === 'text' && (e.data ? h('p.soft', null, 'Live value: ' + e.text) : words(e, 'Words')), e.type === 'ticker' && words(e, 'News, one per line'), e.type === 'qr' && words(e, 'Link or words in the code'), e.type === 'media' && mediaButtons(e), list && content(e),
        e.type === 'media' && [choose(e, 'fit', [['', 'Fill the box'], ['contain', 'Show all of it']], 'Size'), e.media && e.fit !== 'contain' && !VIDEO.test(e.media.file) && partPicker(e.media), cutButton(e, 'media', fitCut), tick('Soft shadow', !!e.shadow, function (v) { e.shadow = v; }), tick('Show as a circle', !!e.circle, function (v) { e.circle = v; })], e.type === 'ticker' && choose(e, 'speed', [[1, 'Slow'], ['', 'Normal'], [3, 'Fast']], 'Speed'),
        e.type === 'clock' && [choose(e, 'show', [['time', 'Time'], ['date', 'Date'], ['both', 'Time and date']], 'Shows'), tick('Use am and pm', !!e.h12, function (v) { e.h12 = v; })],
        e.type === 'countdown' && [tick('Until this card or its path ends', !!e.follow, function (v) { if (v) e.follow = true; else delete e.follow; }), e.follow ? h('p.soft', null, endsOf(show, e).length ? 'Counts down to ' + endsOf(show, e).join(' or ') + '.' : 'This card has no end time yet. Put it on a path of a Choice, or give it times.') : [tick('Count down to the same time every day', e.daily !== false, function (v) { e.daily = v; }), labelled(e.daily !== false ? 'Until' : 'Until this moment', h('input', { type: e.daily !== false ? 'time' : 'datetime-local', value: (e.daily !== false ? e.time : e.date) || '', onchange: function () { var v = this.value; change(function () { e[e.daily !== false ? 'time' : 'date'] = v; }); fresh(); } }))], labelled('Afterwards, show', field(e, 'after', 'Nothing'))],
        e.type !== 'media' && e.type !== 'qr' && e.type !== 'box' && [h('h3', null, 'Text style'), props.font(e, w ? 'words' : 'list', colours(e, 'color', 'Colour'))], h('h3', null, 'Look'), e.type !== 'media' && e.type !== 'qr' && colours(e, 'back', 'Background', 'None'),
        tick('Round corners', !!e.round, function (v) { e.round = v; }), h('h3', null, 'Place'), tick('Fixed in place', !!e.lock, function (v) { if (v) e.lock = true; else delete e.lock; }), h('div.f', null, h('span', null, 'Place on the page'), pg.auto && e.zone !== 'back' ? h('div.seg', null, Object.keys(ZONES).map(function (z) { return h('button' + (e.zone === z ? '.on' : ''), { onclick: function () { change(function () { intoZone(pg.els, e, z); inOrder(); }); again(); } }, ZONES[z]); })) : [props.place(e), [['left', 'Left', 'centre', 'Centre', 'right', 'Right'], ['top', 'Top', 'middle', 'Middle', 'bottom', 'Bottom']].map(function (l) {
          return h('div.seg', null, [0, 2, 4].map(function (i) { return h('button', { onclick: function () { placeAt(e, l[i]); } }, l[i + 1]); })); })]), group('when', 'When it shows' + (e.when ? ': ' + schedule.text(e.when) : ''), props.when(e, 'this')), group('anim', 'Animation' + (e.enter || e.loop || e.exit || (e.steps || []).length ? ' •' : ''), animation(e)),
        (e.type === 'text') && group('more', 'Tags and data', h('div', null, inline.tags(e), h('div.buttons', null, h('button', { onclick: function () { connectDialog(e, linkTools()); } }, e.data ? 'Live value: change it' : 'Get it from a link or API')))),
        h('div.buttons.end', null, h('button', { disabled: at === pg.els.length - 1, onclick: function () { change(function () { pg.els.push(pg.els.splice(at, 1)[0]); }); again(); } }, 'To the front'), h('button', { disabled: at === 0, onclick: function () { change(function () { pg.els.unshift(pg.els.splice(at, 1)[0]); }); again(); } }, 'To the back'),
          h('button', { onclick: function () { putIn([e]); } }, 'Duplicate'), h('button', { onclick: function () { saveMine([e]); } }, 'Save to Toolbox'), h('button.danger', { onclick: function () { removeElement(e); } }, 'Delete'))];
    }
    $panel.appendChild(h('div.phead.t-' + theme, null, h('h2', null, e ? 'Properties' : 'This page'), e && siftBox(), h('button', { onclick: function () { if (moreOn && window.innerWidth > 900) setMore(false); else pick(null); } }, 'Close')));
    $panel.appendChild(h('div.form.t-' + theme, null, body));
    ownColours(); if (e && sought) studio.sift($panel, sought);
    $panel.scrollTop = top;
  }
  // ---- The workspace around the page
  function eicon(e) { return e.type; }
  function nameOf(e, plain) { return !plain && e.name || (e.type === 'text' && (e.text || '').trim().split('\n')[0].slice(0, 40)) || (e.type === 'text' ? 'Words' : ELEMENTS[e.type][0]); }
  function chosen() { return pg ? pg.els.filter(function (e) { return e.id === pel || also.indexOf(e.id) >= 0; }) : []; }
  function toggle(e) { var l = chosen().map(function (q) { return q.id; }), i = l.indexOf(e.id); if (i >= 0) l.splice(i, 1); else l.unshift(e.id); pick(l[0] || null, l.slice(1)); }
  function around() { // everything that says what is on the page and what is chosen
    studio.tabs($tabs, pg); studio.able($aligns, pg.auto ? 0 : chosen().filter(function (e) { return !e.lock; }).length); where();
    var items = [], line = function (e) {
      items.push({ key: e.id, name: nameOf(e), icon: eicon(e), on: (e.id === pel && !row) || also.indexOf(e.id) >= 0, lock: e.lock, pick: function (v) { if (v.ctrlKey || v.metaKey || v.shiftKey) toggle(e); else { row = null; pick(e.id); } }, setLock: function () { change(function () { if (e.lock) delete e.lock; else e.lock = true; }); drawPanel(); drawStage(); } });
      if (e.id === pel && !also.length && FIELDS[e.type] && !(e.link && e.link.on)) (e.rows || []).forEach(function (r) { items.push({ name: r.name || 'Empty', icon: r.head ? 'text' : e.type, deep: true, on: r === row, pick: function () { row = r; drawPanel(); drawStage(); } }); });
    };
    if (pg.auto) Object.keys(ZONES).concat('back').forEach(function (k) { var l = inZone(pg.els, k); if (l.length) items.push({ head: true, name: ZONES[k] || 'Behind everything' }); l.forEach(line); });
    else pg.els.slice().reverse().forEach(line);
    studio.outline($outline, items, pg.auto ? null : function (id, before1) { var e = part(id); change(function () { pg.els.splice(pg.els.indexOf(e), 1); if (before1 === null) pg.els.unshift(e); else pg.els.splice(before1 === id ? pg.els.length : pg.els.indexOf(part(before1)) + 1, 0, e); }); drawStage(); fresh(); });
  }
  function where() { // the line at the bottom and the rulers
    var l = chosen(), px = baseOf(show), e = l[0], t = px[0] + ' × ' + px[1] + ' dots', box = null, a = studio.armed();
    if (a) t = a.name + ':  draw it on the page, or press where it should go.  Esc stops.'; else if (l.length) { var x = Math.min.apply(null, l.map(function (q) { return q.x; })), y = Math.min.apply(null, l.map(function (q) { return q.y; })), r = Math.max.apply(null, l.map(function (q) { return q.x + q.w; })), b = Math.max.apply(null, l.map(function (q) { return q.y + q.h; })), n = function (v, i) { return Math.round(v / 100 * px[i]); }; box = [x, y, r - x, b - y];
      t = (l.length > 1 ? l.length + ' things' : nameOf(e)) + '     Left ' + n(x, 0) + '   Top ' + n(y, 1) + '   Width ' + n(r - x, 0) + '   Height ' + n(b - y, 1); }
    studio.status($status, t, toCheck(pg.els).map(function (c) { return [c[0], c[1], nameOf(c[0])]; }), function (e) { row = null; pick(e.id); }); studio.rulers($stage, !pg.auto && window.innerWidth > 900 && px, box);
  }
  // ---- What the toolbox holds
  function toolGroups() {
    return TOOLS.map(function (g) {
      return { name: g[0], colour: g[1], items: g[2].map(function (t) {
        var b = BLOCKS.filter(function (x) { return x[0] === t[0]; })[0];
        return { name: t[0], tip: t[1], path: t[2], down: function (e, i, press) { elementDown(e, b, i, press); }, add: function () { addBlock(b); }, arm: function (a, p) { drawBlock(b, a, p); } };
      }) };
    }).concat([{ name: 'My blocks', colour: '#b3325f', note: 'Right-click something on the page and choose Save to Toolbox. Then use it on any board.', items: (state.mine || []).map(function (m) {
      return { name: m.name, tip: 'Your own block', path: 'M12 4l2.400 5 5.600.700-4.100 3.800 1 5.500-4.900-2.700L7.100 19l1-5.500L4 9.700 9.600 9z', down: function (e, i, press) { elementDown(e, { 0: m.name, mine: m }, i, press); }, add: function () { putMine(m); }, arm: function (a, p) { putMine(m, p, a); },
        own: [['Rename…', function () { askName('Rename this block', m.name, function (t) { m.name = t; }); }], ['Remove from Toolbox', function () { state.mine.splice(state.mine.indexOf(m), 1); save(); studio.fill(); toast('Removed. Boards that use it stay as they are.'); }]] };
    }) }]);
  }
  function askName(title, name, use) {
    var t = h('input', { value: name, maxlength: 40, 'aria-label': 'Name', onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); ok(); } } });
    function ok() { var v = t.value.trim(); if (!v) return t.focus(); close(); use(v); save(); studio.fill(); }
    var close = dialog(title, h('div', null, labelled('Name', t), h('div.buttons', null, h('button.primary', { onclick: ok }, 'Save')))); t.focus(); t.select();
  }
  function saveMine(l) {
    askName('Save to Toolbox', nameOf(l[0]).slice(0, 40), function (name) {
      var els = JSON.parse(JSON.stringify(pg.els.filter(function (e) { return l.indexOf(e) >= 0; }))); els.forEach(function (e) { delete e.id; delete e.lock; delete e.zone; });
      state.mine = (state.mine || []).concat([{ id: uid(), name: name, els: els }]); if (state.tools && state.tools.shut) delete state.tools.shut['My blocks']; toast('“' + name + '” is in the Toolbox under My blocks');
    });
  }
  // One of the person's own blocks. p: its middle; a: [x, y, x2, y2], the size it was drawn in
  function putMine(m, p, a) {
    var l = JSON.parse(JSON.stringify(m.els)), b = [1e9, 1e9, -1e9, -1e9]; if (!l.length) return;
    l.forEach(function (e) { b = [Math.min(b[0], e.x), Math.min(b[1], e.y), Math.max(b[2], e.x + e.w), Math.max(b[3], e.y + e.h)]; });
    var w = b[2] - b[0], t = b[3] - b[1], kx = a ? (a[2] - a[0]) / w : 1, ky = a ? (a[3] - a[1]) / t : 1, x = a ? a[0] : p ? Math.max(0, Math.min(100 - w, p.x - w / 2)) : b[0], y = a ? a[1] : p ? Math.max(0, Math.min(100 - t, p.y - t / 2)) : b[1];
    function move(e) { e.x = cut(x + (e.x - b[0]) * kx); e.y = cut(y + (e.y - b[1]) * ky); }
    l.forEach(function (e) { renew(e); move(e); if (e.to) move(e.to); (e.steps || []).concat(e.begin || []).forEach(function (q) { q.dx = cut((q.dx || 0) * kx); q.dy = cut((q.dy || 0) * ky); }); e.w = cut(e.w * kx); e.h = e.type === 'qr' ? cut(e.w * ratio()) : cut(e.h * ky); });
    change(function () {
      l.forEach(function (e) { if (!pg.auto) return pg.els.push(e); if (isBack(e)) { e.zone = 'back'; return pg.els.unshift(e); } intoZone(pg.els, e, zoneAt(zones, p || { x: e.x + e.w / 2, y: e.y + e.h / 2 }) || 'a', (p || e).y); }); inOrder();
    }); pick(l[0].id, l.slice(1).map(function (e) { return e.id; })); tickLive([pg]); fresh();
  }
  function drawBlock(b, a, p) { // a: the size it was drawn in, or p: the place that was pressed
    var d = Object.assign({}, ELEMENTS[b[1]][1], b[2]);
    if (a) return addBlock(b, { drawn: true, x: cut(a[0]), y: cut(a[1]), w: cut(a[2] - a[0]), h: cut(b[1] === 'qr' ? (a[2] - a[0]) * ratio() : a[3] - a[1]), at: pg.auto ? p : undefined });
    addBlock(b, b[1] === 'ticker' ? { y: Math.max(0, Math.min(90, p.y - 5)) } : { at: pg.auto ? p : undefined, x: cut(Math.max(0, Math.min(100 - d.w, p.x - d.w / 2))), y: cut(Math.max(0, Math.min(100 - d.h, p.y - d.h / 2))) });
  }
  function drawNew(v) { // a block was picked in the toolbox: draw where it should be
    var tool = studio.armed(), g = !v.altKey && cell(), snap = function (p) { var q = { x: Math.max(0, Math.min(100, p.x)), y: Math.max(0, Math.min(100, p.y)) }; return g ? { x: Math.min(100, Math.round(q.x / g.x) * g.x), y: Math.min(100, Math.round(q.y / g.y) * g.y) } : q; };
    var p0 = snap(spot(v)), net = null, a = null; v.preventDefault();
    track(v, function (m) {
      if (!net) { if (Math.hypot(m.clientX - v.clientX, m.clientY - v.clientY) < 5) return; net = h('div.catch.new', null, tool.name); $stage.appendChild(net); }
      var p = snap(spot(m)); a = [Math.min(p.x, p0.x), Math.min(p.y, p0.y), Math.max(p.x, p0.x), Math.max(p.y, p0.y)]; net.style.cssText = 'left:' + a[0] + '%;top:' + a[1] + '%;width:' + (a[2] - a[0]) + '%;height:' + (a[3] - a[1]) + '%';
    }, function (m, cancelled) {
      if (net) net.remove(); if (cancelled || !pg) return; if (!m.ctrlKey) studio.arm(null);
      tool.put(a && a[2] - a[0] > 1.5 && a[3] - a[1] > 1.5 ? a : null, a ? { x: (a[0] + a[2]) / 2, y: (a[1] + a[3]) / 2 } : spot(v));
    });
  }
  // Dragging over the empty page chooses everything it touches.
  function benchDown(v) {
    var bench = v.currentTarget; if (v.button || v.target.closest('.frame,.plus,.fbar,.typing,.goal,.pop')) return; var r0 = bench.getBoundingClientRect(); if (v.clientX > r0.left + bench.clientWidth || v.clientY > r0.top + bench.clientHeight) return;
    if (studio.armed()) return drawNew(v); if (v.pointerType === 'touch') { pick(null); return; }
    var p0 = spot(v), old = v.ctrlKey || v.metaKey || v.shiftKey ? chosen().map(function (e) { return e.id; }) : [], net = null, a = null;
    track(v, function (m) {
      var p = spot(m); if (!net) { if (Math.hypot(m.clientX - v.clientX, m.clientY - v.clientY) < 5) return; net = h('div.catch'); $stage.appendChild(net); }
      a = [Math.min(p.x, p0.x), Math.min(p.y, p0.y), Math.max(p.x, p0.x), Math.max(p.y, p0.y)]; net.style.cssText = 'left:' + a[0] + '%;top:' + a[1] + '%;width:' + (a[2] - a[0]) + '%;height:' + (a[3] - a[1]) + '%';
    }, function (m, cancelled) {
      if (net) net.remove(); if (cancelled || !pg) return; if (!a) return old.length ? null : pick(null);
      var l = pg.els.filter(function (e) { return !e.lock && old.indexOf(e.id) < 0 && e.x < a[2] && e.x + e.w > a[0] && e.y < a[3] && e.y + e.h > a[1] && !(e.x <= a[0] && e.y <= a[1] && e.x + e.w >= a[2] && e.y + e.h >= a[3]); }).map(function (e) { return e.id; }).concat(old); pick(l[0] || null, l.slice(1));
    });
  }
  function lineUp(how) { // the first one chosen gives the size
    var l = chosen().filter(function (e) { return !e.lock; }); if (!l.length || pg.auto) return; if (l.length === 1) return placeAt(l[0], how);
    l.sort(function (a, b) { return (b.id === pel) - (a.id === pel); }); change(function () { alignTo(l, how); }); drawPanel(); drawStage(); fresh();
  }
  function dropRow() { var e = part(pel), i = e ? (e.rows || []).indexOf(row) : -1; if (i < 0) return false; change(function () { e.rows.splice(i, 1); }); row = null; drawPanel(); drawStage(); fresh(); return true; }
  function wipe() { var l = chosen(); if (!l.length) return; change(function () { pg.els = pg.els.filter(function (e) { return l.indexOf(e) < 0; }); inOrder(); }); pick(null); fresh(); }
  function putIn(list) { // copies of these, a little further on the same page, or in the same place on another one
    var here = list.some(function (e) { return pg.els.some(function (q) { return Math.abs(q.x - e.x) < .1 && Math.abs(q.y - e.y) < .1 && q.type === e.type; }); }), g = here ? cell() || { x: 3, y: 4 } : { x: 0, y: 0 };
    var l = JSON.parse(JSON.stringify(list)); l.forEach(function (c) { renew(c); delete c.lock; c.x = cut(c.x + g.x); c.y = cut(c.y + g.y); if (c.to) { c.to.x = cut(c.to.x + g.x); c.to.y = cut(c.to.y + g.y); } if (pg.auto && !c.zone) c.zone = 'a'; });
    change(function () { l.forEach(function (c) { pg.els.push(c); }); inOrder(); }); if (clip) clip = JSON.parse(JSON.stringify(l)); pick(l[0].id, l.slice(1).map(function (c) { return c.id; })); fresh();
  }
  function copy() { var l = chosen(); if (l.length) { clip = JSON.parse(JSON.stringify(l)); toast(l.length > 1 ? l.length + ' things copied' : 'Copied'); } }
  function order(e, how) { change(function () { var i = pg.els.indexOf(e); pg.els.splice(i, 1); pg.els.splice(how === 'front' ? pg.els.length : how === 'back' ? 0 : Math.max(0, i + (how === 'up' ? 1 : -1)), 0, e); }); drawPanel(); drawStage(); fresh(); }
  function all() { var l = pg.els.filter(function (e) { return !e.lock; }).map(function (e) { return e.id; }); pick(l[0] || null, l.slice(1)); }
  // The letter of a shortcut. On keyboards with other letters, such as Greek ones, the place of the key counts.
  function keyOf(e) { return (e.ctrlKey || e.metaKey) && !/^[ -~]+$/.test(e.key) && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase(); }
  function designKey(e, k, c) {
    var l = chosen(), go = function (fn) { e.preventDefault(); fn(); }; if (e.defaultPrevented) return;
    if (!c && l.length && (arrow(e) || (k === 'enter' && e.target === document.body))) return frameKey(e, part(pel) || l[0]); // chosen with the mouse
    if (c && k === 'c' && l.length) go(copy); else if (c && k === 'x' && l.length) go(function () { copy(); wipe(); }); else if (c && k === 'd') go(function () { if (l.length) putIn(l); }); else if (c && k === 'a') go(all);
    else if (c && (k === '=' || k === '+')) go(function () { studio.zoomBy(1.25); }); else if (c && k === '-') go(function () { studio.zoomBy(.8); }); else if (c && k === '0') go(function () { studio.setZoom(0); });
    else if (k === 'f5') go(showMoves); else if (k === 'escape' && studio.armed()) go(function () { studio.arm(null); }); else if (k === 'escape' && l.length) go(function () { pick(null); }); else if ((k === 'delete' || k === 'backspace') && l.length) go(function () { if (!(row && dropRow())) wipe(); });
  }
  function frameMenu(v, e) {
    v.preventDefault(); v.stopPropagation(); if (chosen().indexOf(e) < 0) pick(e.id); var l = chosen(), one = l.length === 1, i = pg.els.indexOf(e), n = pg.els.length - 1;
    studio.menu(v, [one && (e.type === 'text' || e.type === 'ticker') && !e.data ? ['Change the words', function () { inline.at($stage, e, 'text'); }, 'Enter'] : one && e.type === 'media' ? ['Choose a picture', function () { mediaDialog(e); }] : 0, ['Cut', function () { copy(); wipe(); }, 'Ctrl+X'], ['Copy', copy, 'Ctrl+C'], ['Paste', function () { putIn(clip); }, 'Ctrl+V', !clip], ['Duplicate', function () { putIn(l); }, 'Ctrl+D'], ['Save to Toolbox…', function () { saveMine(l); }], null]
      .concat(pg.auto || !one ? [] : [['To the front', function () { order(e, 'front'); }, '', i === n], ['One forward', function () { order(e, 'up'); }, '', i === n], ['One back', function () { order(e, 'down'); }, '', i === 0], ['To the back', function () { order(e, 'back'); }, '', i === 0], null])
      .concat([[e.lock ? 'Let it move' : 'Fix it in place', function () { var on = !e.lock; change(function () { l.forEach(function (q) { if (on) q.lock = true; else delete q.lock; }); }); drawPanel(); drawStage(); }], one ? ['Animation…', function () { openGroup('anim'); }] : 0, one ? ['When it shows…', function () { openGroup('when'); }] : 0, null, ['Delete', wipe, 'Del']]).filter(function (x) { return x !== 0; }));
  }
  function openGroup(k) { opened[k] = true; if (!moreOn) setMore(true); else drawPanel(); var x = $panel.querySelector('.g-' + k); if (x) x.scrollIntoView(); }
  function benchMenu(v) { if (v.target.closest('.typing')) return; v.preventDefault(); studio.menu(v, [['Paste', function () { putIn(clip); }, 'Ctrl+V', !clip], ['Choose everything', all, 'Ctrl+A', !pg.els.length], null, ['Play this page', showMoves, 'F5'], ['Tidy up', tidyPage], ['Show the whole page', function () { studio.setZoom(0); }, 'Ctrl+0'], null, ['Page settings', function () { pick(null); setMore(true); }]]); }
  var sought = '';
  function siftBox() { return h('input.pfind', { type: 'search', placeholder: 'Find', 'aria-label': 'Find a property', value: sought, oninput: function () { sought = this.value; studio.sift($panel, sought); } }); }
  function drawGroupPanel() {
    var l = chosen(); document.body.classList.add('editing'); $panel.textContent = ''; $preview = null;
    function tellAll(fn) { return function () { change(function () { l.forEach(fn); }); drawPanel(); drawStage(); fresh(); }; }
    $panel.appendChild(h('div.phead', null, h('h2', null, l.length + ' things chosen'), h('button', { onclick: function () { pick(null); } }, 'Close')));
    $panel.appendChild(h('div.form', null, h('p.soft', null, 'Move, line up or delete them together. Hold Ctrl and press a thing to add it or leave it out.'), !pg.auto && [h('h3', null, 'Line up'), ALIGN.map(function (a) { return a; }) && studio.aligners(lineUp)],
      h('h3', null, 'All of them'), h('div.buttons', null, h('button', { onclick: tellAll(function (e) { e.round = true; }) }, 'Round corners'), h('button', { onclick: tellAll(function (e) { delete e.round; }) }, 'Square corners'), h('button', { onclick: tellAll(function (e) { e.lock = true; }) }, 'Fix in place')),
      h('div.buttons.end', null, h('button', { onclick: function () { putIn(l); } }, 'Duplicate'), h('button', { onclick: function () { saveMine(l); } }, 'Save to Toolbox'), h('button.danger', { onclick: wipe }, 'Delete'))));
    var a = $panel.querySelector('.aligns'); if (a) studio.able(a, l.filter(function (e) { return !e.lock; }).length);
  }
  function goTo(s) { // another tab
    if (pg) closeDesign(); if (lists.card()) { var o = lists.card(); lists.close(); drawCard(o); }
    if (!s) { select(null); return fitAll(); } openCard(s); if (!pg && !lists.card()) reveal(s);
  }
  function build() {
    $app.className = 'designer';
    $save = h('span.saved', { role: 'status' }, 'Saved');
    $undo = h('button', { disabled: true, onclick: goBack }, icon('undo'), 'Undo');
    $redo = h('button.redo', { disabled: true, title: 'Do it again', onclick: goOn }, icon('redo'), 'Redo');
    $lines = svg('svg', { 'class': 'lines' });
    $world = h('div.world', null, $lines);
    $empty = h('div.empty', { hidden: true }, h('h2', null, 'What goes on your screen?'), h('p', null, 'Drag a card here, or press one to add it. You can also drop pictures and videos straight in.'), h('button.primary', { onclick: templates.open }, 'Pick a ready-made board'));
    $canvas = h('div.canvas', null, $world, $empty, coffeeLink(), h('div.zoom', null, h('button', { 'aria-label': 'Smaller', onclick: function () { zoom(.8, $canvas.clientWidth / 2, $canvas.clientHeight / 2); } }, '−'),
      h('button', { 'aria-label': 'Larger', onclick: function () { zoom(1.25, $canvas.clientWidth / 2, $canvas.clientHeight / 2); } }, '+'),
      h('button', { onclick: function () { change(tidy); drawFlow(); fitAll(); } }, icon('tidy'), 'Tidy up')));
    $panel = h('div.panel');
    $app.appendChild(h('div.top', null, h('button.brand', { title: 'First page', onclick: function () { home(false); } }, h('img', { src: 'icon.svg', alt: 'First page' })),
      h('input.showname', { 'aria-label': 'Name of this board', maxlength: 60, oninput: function () { var v = this.value; change(function () { show.name = v || 'My board'; }, 'show'); } }),
      h('button', { onclick: showsDialog }, icon('boards'), 'Boards'), h('button', { onclick: schedule.open }, icon('schedule'), 'Schedule'), h('button', { onclick: lookDialog }, icon('look'), 'Look'), h('button', { title: 'Change all prices or times with a tag', onclick: function () { inline.finish(false, true); many.open(); } }, icon('tag'), 'Change many'), till.button(h('button', { title: 'Take prices from your till or a price list', onclick: function () { inline.finish(false, true); till.open(); } }, icon('till'), 'Till')), $undo, $redo, $save, h('div.gap'), screens.flag(),
      h('button', { onclick: screens.notices }, icon('notice'), 'Notice'), h('button', { onclick: function () { if (pg) closeDesign(); video.dialog(); } }, icon('video'), 'Video'), h('button', { title: 'Social media export: share slides as posts', onclick: function () { inline.finish(false, true); campaign.open(); } }, icon('campaign'), 'Social media'),
      h('button', { onclick: function () { if (pg) closeDesign(); playHere(card(sel)); } }, icon('play'), 'Play here'),
      h('button.primary', { onclick: function () { if (pg) closeDesign(); screens.dialog(); } }, icon('send'), 'Send to screen')));
    $app.appendChild(h('div.palette', null, Object.keys(KINDS).map(function (k) {
      var b = h('button.kind', { title: KINDS[k][1] }, icon(k), h('b', null, KINDS[k][0]), h('span', null, KINDS[k][1]));
      b.style.setProperty('--kind', KINDS[k][2]);
      b.onpointerdown = function (e) { paletteDown(e, k); };
      b.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addNew(k); } };
      return b;
    })));
    $app.appendChild($canvas); $app.appendChild($panel);
    $canvas.onpointerdown = canvasDown;
    $canvas.addEventListener('wheel', function (e) {
      e.preventDefault(); var r = $canvas.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
      else { view.x -= e.shiftKey ? e.deltaY : e.deltaX; view.y -= e.shiftKey ? 0 : e.deltaY; pan(); }
    }, { passive: false });
    $canvas.ondragover = function (e) { e.preventDefault(); $canvas.classList.add('dropping'); drawLines(gapAt(world(e).x)); };
    $canvas.ondragleave = function () { $canvas.classList.remove('dropping'); drawLines(); };
    $canvas.ondrop = dropFiles; document.addEventListener('paste', pasted);
    window.ondragover = window.ondrop = function (e) { e.preventDefault(); };
    window.addEventListener('resize', function () { var s = card(sel); if (s) preview(s); if (inline.typing()) return; if (pg) drawStage(); lists.draw(); }); // a phone's keyboard makes the window smaller
    window.addEventListener('beforeunload', leaving); window.addEventListener('pagehide', function () { if (!away && (dirty || saving)) flush(true); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && dirty) flush(); });
    document.addEventListener('keydown', function (e) {
      if (document.querySelector('.home,.shade,.manage') || player.on() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; var k = keyOf(e), c = e.ctrlKey || e.metaKey;
      if (c && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); goOn(); } else if (c && k === 'z') { e.preventDefault(); goBack(); } else if (pg) designKey(e, k, c); else if (k === 'delete' && !e.defaultPrevented && lists.chosen()) { e.preventDefault(); lists.drop(); }
    });
  }
  var kept = {};
  liveChanged = function (s) {
    player.redraw(s);
    if (cards[s.id] && card(s.id) === s && !player.on()) { drawCard(s); if (sel === s.id) preview(s); }
    var page = !cards[s.id] && !player.on() && show.slides.filter(function (c) { return (c.els || []).indexOf(s) >= 0; })[0];
    if (page) { drawCard(page); if (pg === page && !busy) drawStage(); }
    // What a link gave is kept for the next start: when it is something new, and now and then for the time it came.
    var got = [s.link && s.link.last && s.link.last.rows, s.data && s.data.last && s.data.last.v].concat((s.rows || []).map(function (r) { return r.data && r.data.last && r.data.last.v; })).filter(function (x) { return x !== undefined && x !== null; }), t = JSON.stringify(got), k = kept[s.id];
    if (got.length && (!k || k.t !== t || Date.now() - k.at > 600000)) { kept[s.id] = { t: t, at: Date.now() }; save(true); }
  };
  var back = window.androidBack;
  window.androidBack = function () { if (back()) return true; if (dialog.close) { dialog.close(); return true; } if (screens.back()) return true; if (campaign.close()) return true; if (pg) { closeDesign(); return true; } if (lists.card()) { lists.close(); return true; } if (sel) { select(null); return true; } return false; };
  host.listen(function () {}, function (lost) { if (lost) toast('Display Board Studio was closed, so changes can’t be saved. Open it again.', true); });
  setInterval(function () { if (!player.on() && !document.hidden) tickLive(watchOver(show)); }, 2000);

  Promise.all([takeOver(), fontsReady()]).then(host.load).then(function (t) {
    state = t ? JSON.parse(t) : null; if (state) state.shows = (state.shows || []).filter(function (s) { return s && Array.isArray(s.slides); });
    if (!state || !state.shows.length) { state = { v: 1, shows: [newShow('My board')], screens: {} }; state.current = state.shows[0].id; }
    state.shows.forEach(meet); build(); pickShow(state.current);
    var keep = []; state.shows.forEach(function (s) { keep = keep.concat(mediaOf(s, true)); }); (state.mine || []).forEach(function (m) { keep = keep.concat(mediaOf({ slides: [{ type: 'page', els: m.els }] }, true)); }); if (state.brand && state.brand.logo) keep.push(state.brand.logo.file); host.clean(keep);
    if (!pins()) role = 'manager'; else document.body.classList.add('locked');
    if (state.autoplay && flowOrder(show).length) playHere(null, true, { fit: true }); else enter();
    boot.works(); hear(); setInterval(hear, 3600000);
    screens.poll(); campaign.sync(false); campaign.look(); till.start(); idle = Date.now();
    ['pointerdown', 'keydown'].forEach(function (k) { document.addEventListener(k, function () { idle = Date.now(); }, true); });
    setInterval(function () { if (role && pins() && !player.on() && Date.now() - idle > 600000) enter(); }, 5000);
  }).catch(function (e) { $app.textContent = 'Display Board Studio could not open your boards. ' + e.message; });
})();
