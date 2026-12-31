'use strict';
// Automatic order: things on a page and rows of a list go into columns and are spaced by themselves.

// ---- Pages. Every element has a zone: top, a, b, foot, or back for what lies behind everything.
var ZONES = { top: 'Top', a: 'Column A', b: 'Column B', foot: 'Bottom' };
function isBack(e) { return (e.type === 'box' && (e.w >= 95 || e.h >= 95)) || (e.type === 'media' && e.w >= 95 && e.h >= 95); }
// A coloured half keeps its place, so the columns meet at its edge.
function splitOf(els) {
  var at = 50; els.forEach(function (e) { if (e.type === 'box' && e.h >= 95 && e.w < 95) { var x = e.x > 5 ? e.x : e.x + e.w; if (x > 20 && x < 80) at = x; } }); return at;
}
function autoAssign(els) {
  var mid = splitOf(els);
  els.forEach(function (e) {
    var cy = e.y + e.h / 2, wide = e.x < mid - 8 && e.x + e.w > mid + 8;
    e.zone = isBack(e) ? 'back' : e.type === 'ticker' ? 'foot' : e.type === 'clock' && cy < 25 ? 'top' : wide ? (cy < 55 ? 'top' : 'foot') : e.x + e.w / 2 < mid ? 'a' : 'b';
  });
  var order = els.slice().sort(function (p, q) { return p.y - q.y; }); els.length = 0;
  order.filter(function (e) { return e.zone === 'back'; }).concat(order.filter(function (e) { return e.zone !== 'back'; })).forEach(function (e) { els.push(e); });
}
function inZone(els, z) { return els.filter(function (e) { return e.zone === z; }); }
// Gives every element its place and returns where the zones are: {top: [x, y, w, h], ...}
function autoPlace(els, wide) {
  var mx = wide ? 4 : 6, my = wide ? 5 : 3.5, gap = wide ? 3 : 2, mid = splitOf(els), r = function (n) { return Math.round(n * 1000) / 1000; };
  function put(e, x, y, w, h) { if (e.type === 'qr') { var k = wide ? 16 / 9 : 9 / 16, q = Math.min(w, h / k); x += (w - q) / 2; y += (h - q * k) / 2; w = q; h = q * k; } e.x = r(x); e.y = r(y); e.w = r(w); e.h = r(h); }
  function stack(l, x, w, y0, y1) {
    var room = y1 - y0 - gap * (l.length - 1), want = l.reduce(function (a, e) { return a + e.h; }, 0), k = Math.min(room / want, 1.6), y = y0 + (room - want * k) / 2;
    l.forEach(function (e) { var h = e.h * k; put(e, x, y, w, h); y += h + gap; });
  }
  var top = inZone(els, 'top'), foot = inZone(els, 'foot'), news = foot.filter(function (e) { return e.type === 'ticker'; }), rest = foot.filter(function (e) { return e.type !== 'ticker'; });
  var clock = top.length > 1 && top.filter(function (e) { return e.type === 'clock'; })[0], lines = top.filter(function (e) { return e !== clock; });
  function height(l, most) { var s = l.reduce(function (a, e) { return a + e.h; }, 0); return l.length ? Math.min(s + gap * (l.length - 1), most) : 0; }
  var y = 0, body = inZone(els, 'a').concat(inZone(els, 'b')).length, th = height(lines, body ? 34 : 46), end = 100, fh;
  if (top.length) { stack(lines, mx, 100 - 2 * mx - (clock ? 25 : 0), my, my + th); if (clock) put(clock, 100 - mx - 22, my, 22, Math.min(th, 11)); y = my + th; }
  news.slice().reverse().forEach(function (e) { var h = Math.min(e.h, 11, 20 / news.length); end -= h; put(e, 0, end, 100, h); });
  if (rest.length) { fh = Math.min(height(rest, body ? 26 : 36), (end - y) * (body ? .45 : .9) - 2 * gap); stack(rest, mx, 100 - 2 * mx, end - gap - fh, end - gap); end -= fh + gap; }
  var y0 = top.length ? y + gap + 1 : my, y1 = foot.length ? end - gap - 1 : 100 - my;
  stack(inZone(els, 'a'), mx, mid - mx - gap / 2 - (mid === 50 ? 0 : 1.5), y0, y1); stack(inZone(els, 'b'), mid + gap / 2 + (mid === 50 ? 0 : 1.5), 100 - mid - mx - gap / 2 - (mid === 50 ? 0 : 1.5), y0, y1);
  var t = top.length ? y0 - gap / 2 : 9, f = foot.length ? y1 + gap / 2 : 91;
  return { top: [0, 0, 100, t], a: [0, t, mid, f - t], b: [mid, t, 100 - mid, f - t], foot: [0, f, 100, 100 - f] };
}
function zoneAt(z, p) { return p.y < z.top[3] ? 'top' : p.y > z.foot[1] ? 'foot' : p.x < z.b[0] ? 'a' : 'b'; }
// Puts e into a zone, above what lies below y. Without y: at the end.
function intoZone(els, e, zone, y) {
  var i = els.indexOf(e); if (i >= 0) els.splice(i, 1);
  e.zone = zone; var next = y === undefined ? null : inZone(els, zone).filter(function (o) { return o.y + o.h / 2 > y; })[0];
  if (next) els.splice(els.indexOf(next), 0, e); else els.push(e);
}

// Names above the page, so that they cover nothing. l: [[x, width, text]] in dots of the stage.
function nameColumns(stage, l) {
  var b = stage.parentNode; [].forEach.call(b.querySelectorAll('.coltag'), function (n) { n.remove(); });
  l.forEach(function (c) { b.appendChild(h('div.coltag', { style: 'left:' + (stage.offsetLeft + c[0]) + 'px;width:' + c[1] + 'px;top:' + (stage.offsetTop - 32) + 'px' }, h('span', null, c[2]))); });
}

// ---- Lists: a card opened large, with items to drag into its columns
function sortCols(s) { // rows without a column belong to the one above them
  var now = 'a', last = 'abc'[s.columns - 1]; s.rows.forEach(function (r) { now = r.col || now; if (now > last) now = last; r.col = now; });
  s.rows = ['a', 'b', 'c'].reduce(function (l, c) { return l.concat(s.rows.filter(function (r) { return r.col === c; })); }, []);
}
function spreadCols(s, n) { // n columns of about the same length
  delete s.columns; var cols = menuCols(s, false, n); s.columns = n || cols.length;
  cols.forEach(function (c, i) { c.forEach(function (r) { r.col = 'abc'[i]; }); }); var now = 'a'; s.rows.forEach(function (r) { if (r.name) now = r.col; else r.col = now; }); sortCols(s);
}
// d: {app, show, change, again, before, undo, save, track, toast, icon, photo, done}
function listPart(d) {
  var PARTS = { menu: [['Heading', function () { return { head: true, name: 'New heading' }; }], ['Dish', function () { return { name: 'New dish', price: '0.00' }; }], ['Dish with photo', function () { return { name: 'New dish', price: '0.00' }; }, true]],
    numbers: [['Number', function () { return { name: 'New number', value: '0' }; }]], workload: [['Person or team', function () { return { name: 'New person', value: '0', max: '10' }; }]], servers: [['Server or website', function () { return { name: 'New server' }; }]] };
  var s = null, $box, $stage, $tools, $tabs, $outline, $status, frames = [], zones = [], marked = null;
  function byCols() { return s.type === 'menu' && !s.photo && d.show().shape === 'wide'; }
  function open(card) {
    if (s) close(); if (document.activeElement) document.activeElement.blur(); s = card; s.rows = s.rows || []; marked = null;
    if (byCols()) { if (s.columns) sortCols(s); else spreadCols(s); }
    $stage = h('div.stage'); $tools = h('div.dtools'); $tabs = h('div.tabs'); $outline = h('div.outline'); $status = h('div.statusbar'); d.inline.attach($stage);
    $box = h('div.design.listing', { onpointerdown: function (e) { if (e.target.closest('.bench') && !e.target.closest('.frame,.plus,.fbar,.typing')) { marked = null; draw(); d.panel(); } } }, $tabs, $tools, d.studio.side('Toolbox', function () {
      return [{ name: 'Lines', colour: '#a85f00', items: PARTS[s.type].map(function (p) { return { name: p[0], tip: 'Drag it to its place, or press it', path: p[2] ? TOOLS[1][2][0][2] : p[0] === 'Heading' ? TOOLS[0][2][0][2] : d.icon(s.type).firstChild.getAttribute('d'), down: function (e, i, press) { newDown(e, p, i, press); }, add: function () { add(p); } }; }) }];
    }, null, $outline), h('div.bench', null, $stage), $status); d.studio.wheel($box.querySelector('.bench'));
    d.app.appendChild($box); document.body.classList.add('designing', 'arranging'); draw();
  }
  function close() { if (!s) return; d.inline.close(); d.studio.shut(); s = null; $box.remove(); document.body.classList.remove('designing', 'arranging'); }
  function tools() {
    $tools.textContent = ''; $tools.appendChild(h('button.primary', { onclick: d.done }, 'Done')); $tools.appendChild(h('b', null, s.title || s.name || ''));
    $tools.appendChild(h('button' + (d.moreOn() ? '.on' : ''), { onclick: function () { d.more(); } }, 'Card settings'));
    $tools.appendChild(h('button', { title: 'Turns this card into a page on which everything can be moved', onclick: d.free }, 'Free layout'));
    if (!byCols()) return;
    $tools.appendChild(h('span.colpick', null, 'Columns', h('span.seg', null, [1, 2, 3].map(function (n) { return h('button' + (s.columns === n ? '.on' : ''), { 'aria-pressed': String(s.columns === n), 'aria-label': n + (n === 1 ? ' column' : ' columns'), onclick: function () { d.change(function () { spreadCols(s, n); }); d.again(); } }, String(n)); }))));
    $tools.appendChild(h('button', { title: 'Shares the list out evenly', onclick: function () { d.change(function () { spreadCols(s, s.columns); }); d.again(); d.toast('The columns are even now'); } }, d.icon('tidy'), 'Even out'));
  }
  function draw() {
    if (!s) return; d.inline.finish(false, true); tools();
    var show = d.show(), px = baseOf(show), W = px[0], H = px[1], b = $stage.parentNode, k = d.studio.zoomed(Math.max(.05, Math.min((b.offsetWidth - 48) / W, (b.offsetHeight - 84) / H)));
    $stage.style.width = W * k + 'px'; $stage.style.height = H * k + 'px';
    var view = Object.assign({}, s, { of: s, showEmpty: true, rows: s.rows.map(function (r) { return Object.assign({}, r, { of: r, name: r.name || '…' }); }) });
    mount($stage, view, show);
    var o = $stage.getBoundingClientRect(), box = function (n) { var q = n.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.width, q.height]; };
    zones = []; frames = [];
    if (byCols()) [].forEach.call($stage.querySelectorAll('.m-cols>div'), function (n, i) {
      var q = box(n), z = [q[0] - 10, q[1] - 8, q[2] + 20, o.height - q[1] - 6]; zones.push(z);
      $stage.appendChild(h('div.zone', { style: at(z) }, !s.rows.some(function (r) { return r.col === 'abc'[i]; }) && h('p', null, 'Drag something here')));
    });
    nameColumns($stage, zones.map(function (z, i) { return [z[0], z[2], 'Column ' + 'ABC'[i]]; }));
    [].forEach.call($stage.querySelectorAll('.m-head,.m-row,.n-tile,.w-row,.v-tile'), function (n, i) {
      var r = s.rows[i]; if (!r) return; var q = box(n), f = h('div.frame' + (marked === r ? '.on' : ''), { tabindex: 0, 'aria-label': r.name || 'Empty', style: at([q[0] - 5, q[1] - 1, q[2] + 10, q[3] + 2]) });
      f.onpointerdown = function (e) { rowDown(e, i, f); };
      f.onkeydown = function (e) {
        var step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        if (step && s.rows[i + step]) { e.preventDefault(); d.change(function () { var o = s.rows[i + step]; s.rows.splice(i, 1); r.col = o.col; s.rows.splice(i + step, 0, r); }); d.again(); draw(); frames[i + step].n.focus(); }
        else if (e.key === 'Delete') { e.preventDefault(); d.change(function () { s.rows.splice(i, 1); }); d.again(); } else if (e.key === 'Enter') { e.preventDefault(); choose(i); d.inline.at($stage, r, 'name'); }
      };
      frames.push({ q: q, n: f, r: r }); $stage.appendChild(f);
    });
    if (zones.length) zones.forEach(function (z, i) { var c = 'abc'[i], mine = frames.filter(function (f) { return f.r.col === c; }).pop(), y = mine ? mine.q[1] + mine.q[3] + 22 : z[1] + z[3] * .65; plus([z[0] + z[2] / 2, Math.min(y, o.height - 18)], c); });
    else { var end = frames[frames.length - 1]; plus([o.width / 2, Math.min(o.height - 20, end ? end.q[1] + end.q[3] + 24 : o.height / 2)]); }
    [].forEach.call($stage.querySelectorAll('.s-head h1'), function (n) { var q = box(n), f = h('div.frame' + (marked === s ? '.on' : ''), { tabindex: 0, 'aria-label': 'Title', style: at([q[0] - 5, q[1], Math.min(q[2], n.scrollWidth) + 10, q[3]]) }); f.style.cursor = 'pointer'; f.onpointerdown = function (e) { e.stopPropagation(); marked = s; draw(); d.panel(); }; $stage.appendChild(f); });
    if (marked && marked !== s && s.rows.indexOf(marked) < 0) marked = null;
    var on = frames.filter(function (f) { return f.r === marked; })[0]; d.inline.bar(on ? { stage: $stage, box: on.q, o: marked, kind: 'row', s: s } : null);
    d.studio.tabs($tabs, s); d.studio.status($status, s.rows.length + (s.rows.length === 1 ? ' line' : ' lines') + (marked && marked !== s ? '     Chosen: ' + (marked.name || 'Empty') : ''));
    var items = s.title ? [{ name: s.title, icon: 'text', on: marked === s, pick: function () { marked = s; draw(); d.panel(); } }] : [], now = null;
    s.rows.forEach(function (r, i) { if (byCols() && s.columns > 1 && r.col !== now) { now = r.col; items.push({ head: true, name: 'Column ' + now.toUpperCase() }); } items.push({ name: r.name || 'Empty', icon: r.head ? 'text' : s.type, deep: !r.head, on: marked === r, pick: function () { choose(i); } }); });
    d.studio.outline($outline, items, null);
  }
  function plus(p, col) {
    $stage.appendChild(h('button.plus', { title: 'Add something here', 'aria-label': 'Add something here', style: 'left:' + p[0] + 'px;top:' + p[1] + 'px', onpointerdown: function (e) { e.stopPropagation(); }, onclick: function () {
      var to = col ? { col: col, at: s.rows.filter(function (r) { return r.col <= col; }).length } : undefined; if (PARTS[s.type].length < 2) return add(PARTS[s.type][0], to); d.inline.blocks(this, function (p) { add(p, to); }, PARTS[s.type]);
    } }, '+'));
  }
  function at(q) { return 'left:' + q[0] + 'px;top:' + q[1] + 'px;width:' + q[2] + 'px;height:' + q[3] + 'px'; }
  function drop() { var i = s.rows.indexOf(marked); if (i < 0) return; d.change(function () { s.rows.splice(i, 1); }); marked = null; d.again(); draw(); }
  function choose(i) { marked = s.rows[i]; draw(); d.panel(); }
  // Where something dropped here goes: {col, at: index, line: [x, y, w, h]}
  function target(e, skip) {
    var o = $stage.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top, l = frames.filter(function (f) { return f.r !== skip; }), z = 0;
    if (x < -20 || y < -20 || x > o.width + 20 || y > o.height + 20) return null;
    if (zones.length) {
      zones.forEach(function (q, i) { if (x > q[0]) z = i; }); var col = 'abc'[z], mine = l.filter(function (f) { return f.r.col === col; }), next = mine.filter(function (f) { return f.q[1] + f.q[3] / 2 > y; })[0], end = mine[mine.length - 1];
      var up = l.filter(function (f) { return f.r.col <= col; });
      return { zone: z, col: col, at: next ? l.indexOf(next) : up.length, line: [zones[z][0] + 6, next ? next.q[1] - 2 : end ? end.q[1] + end.q[3] + 1 : zones[z][1] + 10, zones[z][2] - 12, 4] };
    }
    var flat = s.type === 'numbers' || s.type === 'servers', n = l.filter(function (f) { var q = f.q; return flat ? y < q[1] || (y < q[1] + q[3] && x < q[0] + q[2] / 2) : y < q[1] + q[3] / 2; })[0], last = l[l.length - 1];
    return { at: n ? l.indexOf(n) : l.length, line: !last ? [10, 10, 60, 4] : flat ? (n ? [n.q[0] - 8, n.q[1], 4, n.q[3]] : [last.q[0] + last.q[2] + 4, last.q[1], 4, last.q[3]]) : n ? [n.q[0], n.q[1] - 2, n.q[2], 4] : [last.q[0], last.q[1] + last.q[3], last.q[2], 4] };
  }
  function show(t) {
    var old = $stage.querySelector('.dropline'); if (old) old.remove();
    [].forEach.call($stage.querySelectorAll('.zone'), function (n, i) { n.classList.toggle('hot', !!t && t.zone === i); });
    if (t) $stage.appendChild(h('div.dropline', { style: at(t.line) }));
  }
  function drag(e, node, text, skip, tap, drop) {
    if (e.button) return; e.stopPropagation(); e.preventDefault();
    var x0 = e.clientX, y0 = e.clientY, ghost = null, t = null;
    d.track(e, function (m) {
      if (!ghost) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return; ghost = h('div.ghost', null, node && node.cloneNode(true), text); document.body.appendChild(ghost); }
      ghost.style.left = m.clientX + 'px'; ghost.style.top = m.clientY + 'px'; t = target(m, skip); show(t);
    }, function (m, cancelled) { if (ghost) ghost.remove(); if (!s) return; show(null); if (cancelled) return; if (!ghost) tap(); else if (t) drop(t); });
  }
  function rowDown(e, i, f) {
    var r = s.rows[i]; f.classList.add('lifted');
    drag(e, null, r.name || 'Empty', r, function () { choose(i); }, function (t) { d.change(function () { s.rows.splice(i, 1); if (t.col) r.col = t.col; s.rows.splice(t.at, 0, r); }); marked = r; d.again(); });
    window.addEventListener('pointerup', function off() { window.removeEventListener('pointerup', off); f.classList.remove('lifted'); });
  }
  function newDown(e, p, i, press) { drag(e, i, p[0], null, press, function (t) { add(p, t); }); }
  function add(p, t) {
    var r = p[1](), i = t ? t.at : s.rows.length; if (byCols()) r.col = t ? t.col : (s.rows[i - 1] || { col: 'a' }).col;
    d.change(function () { s.rows.splice(i, 0, r); }); marked = r; d.again(); if (p[2]) d.photo(r); else d.inline.at($stage, r, 'name');
  }
  return { open: open, close: close, draw: draw, drop: drop, pick: function (r) { marked = r; }, chosen: function () { return s && marked; }, card: function () { return s; } };
}
