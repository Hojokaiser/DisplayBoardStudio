'use strict';
// The workspace around a page being made: tabs, toolbox, outline, rulers, zoom, right-click menu and what still needs a look.
// [group, colour, [[block, what it is for, drawing]]]. The names are those of BLOCKS in inline.js.
var TOOLS = [
  ['Words', '#1c62c4', [['Header', 'Large words at the top', 'M6 5v14M18 5v14M6 12h12'], ['Text', 'A few words or a sentence', 'M4 6h16M4 10h16M4 14h16M4 18h9'], ['Price', 'A price that Change many can find', 'M4 4h8l8 8-8 8-8-8zM8 8h.1'], ['Time', 'A time that Change many can move', 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2'], ['Live number', 'A value from a link, a sheet or an exchange rate', 'M3 13h4l3-8 4 14 3-6h4']]],
  ['Pictures and shapes', '#8a3fb0', [['Picture or video', 'From this device, or a free one', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.1'], ['Colour block', 'A coloured area behind other things', 'M4 6h16v12H4zM4 12l6-6M4 18L16 6M10 18L20 8M16 18l4-4'], ['QR code', 'Opens a web page on a phone', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2M20 14v2M14 20h6']]],
  ['Lists', '#a85f00', [['Menu list', 'Dishes and prices', 'M5 6h9M5 12h9M5 18h9M18 6h1M18 12h1M18 18h1'], ['Numbers', 'Sales, targets, any figures', 'M5 19V11M12 19V5M19 19v-6'], ['Workload', 'Who has how much to do', 'M4 6h14M4 12h9M4 18h16'], ['Server check', 'What is working, what isn’t', 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.1M8 16h.1']]],
  ['Changes by itself', '#18803a', [['Clock and date', 'The time, the date, or both', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15h6'], ['Countdown', 'Counts down to a time', 'M7 4h10M7 20h10M8 4c0 5 8 6 8 16M16 4c0 5-8 6-8 16'], ['News line', 'Words that move along the bottom', 'M3 8h18v8H3zM7 12h7M17 10l2 2-2 2']]]
];
var POINTER = 'M6 3l12 10h-6l3 7-3 1-3-7-3 3z';
var ALIGN = [['left', 'Align left', 'M4 4v16M8 8h11M8 16h7'], ['centre', 'Centre', 'M12 4v3M12 17v3M12 10v4M5 7h14v3H5zM8 14h8v3H8z'], ['right', 'Align right', 'M20 4v16M5 8h11M9 16h7'], ['top', 'Align to the top', 'M4 4h16M8 8v11M16 8v7'], ['middle', 'Middle', 'M4 12h3M17 12h3M10 12h4M7 5h3v14H7zM14 8h3v8h-3z'], ['bottom', 'Align to the bottom', 'M4 20h16M8 5v11M16 9v7'],
  ['across', 'Same space between, left to right', 'M4 4v16M20 4v16M10 8h4v8h-4z', 3], ['down', 'Same space between, top to bottom', 'M4 4h16M4 20h16M8 10h8v4H8z', 3], ['wide', 'Make the same width', 'M4 6v12M20 6v12M8 12h8M10 9l-3 3 3 3M14 9l3 3-3 3', 2], ['high', 'Make the same height', 'M6 4h12M6 20h12M12 8v8M9 10l3-3 3 3M9 14l3 3 3-3', 2]];

// Lines things up: one of them with the page, several with each other. l: elements with x, y, w, h in % of the page.
function alignTo(l, how) {
  var r = function (n) { return Math.round(n * 1000) / 1000; }, edge = function (k, s, f) { return f.apply(null, l.map(function (e) { return e[k] + (s ? e[s] : 0); })); };
  var x0 = edge('x', '', Math.min), x1 = edge('x', 'w', Math.max), y0 = edge('y', '', Math.min), y1 = edge('y', 'h', Math.max);
  function spread(k, s, a, b) {
    var o = l.slice().sort(function (p, q) { return p[k] + p[s] / 2 - q[k] - q[s] / 2; }), gap = (b - a - o.reduce(function (n, e) { return n + e[s]; }, 0)) / (o.length - 1), at = a;
    o.forEach(function (e) { e[k] = r(at); at += e[s] + gap; });
  }
  if (how === 'across') return spread('x', 'w', x0, x1); if (how === 'down') return spread('y', 'h', y0, y1);
  l.forEach(function (e) {
    if (how === 'left') e.x = x0; else if (how === 'right') e.x = r(x1 - e.w); else if (how === 'centre') e.x = r((x0 + x1 - e.w) / 2);
    else if (how === 'top') e.y = y0; else if (how === 'bottom') e.y = r(y1 - e.h); else if (how === 'middle') e.y = r((y0 + y1 - e.h) / 2);
    else if (how === 'wide' && e.type !== 'qr') e.w = l[0].w; else if (how === 'high' && e.type !== 'qr') e.h = l[0].h;
  });
}
// What people would see as a mistake on this page: [[element, words]]
function toCheck(els) {
  var out = [], seen = [];
  els.forEach(function (e) {
    if (e.type === 'media' && !e.media) out.push([e, 'This picture box is empty']);
    if (e.type === 'text' && !e.data && /^(Your words|Your header|Your text)$/.test(e.text || '')) out.push([e, 'Still has the example words']);
    if (e.type === 'text' && !e.data && !(e.text || '').trim()) out.push([e, 'Has no words']);
    if (e.type === 'qr' && e.text === 'https://example.com') out.push([e, 'The QR code still opens an example']);
    if (e.x + e.w < 1 || e.y + e.h < 1 || e.x > 99 || e.y > 99) out.push([e, 'Lies outside the page']);
    else if (e.type !== 'box' && e.type !== 'media' && (e.x < -1 || e.y < -1 || e.x + e.w > 101 || e.y + e.h > 101)) out.push([e, 'A part of it is off the page']);
    if (e.type === 'text' && e.size && e.size < 24) out.push([e, 'The letters are very small']);
    if (seen.some(function (q) { return q.type === e.type && Math.abs(q.x - e.x) < .1 && Math.abs(q.y - e.y) < .1 && Math.abs(q.w - e.w) < .1 && Math.abs(q.h - e.h) < .1; })) out.push([e, 'Lies exactly on another one like it']);
    seen.push(e);
  });
  return out;
}

// d: {icon, track, cards, label, go, colour, redraw, mem, save}. mem(): what the person chose for the toolbox
function studioPart(d) {
  var z = 0, fit = 1, pop = null, find = '';
  function glyph(p) { var i = d.icon('menu'); i.firstChild.setAttribute('d', p); return i; }

  // ---- Tabs: all cards of the board, in the order they play
  function tabs(box, current) {
    var left = box.scrollLeft; box.textContent = '';
    box.appendChild(h('button.tab.all', { title: 'Back to all cards and their order', onclick: function () { d.go(null); } }, d.icon('boards'), 'All cards'));
    d.cards().forEach(function (s, i) {
      var on = s === current, b = h('button.tab' + (on ? '.on' : ''), { title: d.label(s), 'aria-current': on ? 'page' : null, onclick: function () { if (!on) d.go(s); } }, d.icon(s.type), h('span', null, (i + 1) + '  ' + d.label(s))); if (!on) b.removeAttribute('aria-current');
      b.style.setProperty('--kind', d.colour(s.type)); box.appendChild(b); if (on) box.now = b;
    });
    box.scrollLeft = left; if (box.now && box.now !== box.seen) { box.seen = box.now; if (box.now.scrollIntoView) box.now.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }

  // ---- Toolbox. groups(): [{name, colour, note, items: [{name, tip, path, down(e, icon, press), add, arm, own: [[words, fn]]}]}]
  // One press picks a block to draw it on the page, two put it there, or it is dragged. By finger, one press puts it there.
  var refill = null, armed = null;
  function side(title, groups, note, outlineBox) {
    var m = d.mem(), box = h('div.palette.tools'), wrap, rows = [], heads = [], none, look, last = null, shutT;
    function keep(k, v) { if (v) m[k] = v; else delete m[k]; d.save(); fill(); }
    function sift() {
      var t = find.trim().toLowerCase(), any = 0;
      rows.forEach(function (r) { r.n.hidden = !!t && (r.pointer || (r.name + ' ' + r.tip).toLowerCase().indexOf(t) < 0); r.n.classList.toggle('folded', !t && !!(m.shut || {})[r.group]); if (!r.n.hidden) any++; });
      heads.forEach(function (g) { g.n.hidden = !!t && rows.every(function (r) { return r.group !== g.name || r.n.hidden; }); }); none.hidden = !t || any > 0;
    }
    function fold(name, on) { m.shut = m.shut || {}; if (on) m.shut[name] = 1; else delete m.shut[name]; d.save(); }
    function options(e, x) {
      e.preventDefault(); e.stopPropagation(); var all = groups().map(function (g) { return g.name; });
      menu(e.type === 'click' ? e.currentTarget : e, (x ? [['Put it on the page', x.add, 'Enter']].concat(x.own || [], null) : []).concat([[(m.icons ? '' : '✓  ') + 'List', function () { keep('icons', 0); }], [(m.icons ? '✓  ' : '') + 'Icons only', function () { keep('icons', 1); }], [(m.sort ? '✓  ' : '') + 'Sort A to Z', function () { keep('sort', m.sort ? 0 : 1); }], null,
        ['Open all groups', function () { delete m.shut; d.save(); fill(); }], ['Close all groups', function () { all.forEach(function (n) { fold(n, true); }); fill(); }], [m.hide ? 'Keep it open' : 'Hide it by itself', pin], null, ['Back to normal', function () { ['shut', 'icons', 'sort', 'hide'].forEach(function (k) { delete m[k]; }); find = look.value = ''; d.save(); fill(); place(); }]]));
    }
    function tool(g, x) {
      var i = glyph(x.path), b = h('button.kind.tool' + (x.pointer ? '.pointer' : ''), { title: x.name + (x.tip ? '\n' + x.tip : ''), 'aria-label': x.name }, i, h('b', null, x.name)); b.style.setProperty('--kind', g.colour);
      b.onpointerdown = function (e) {
        if (x.pointer) { if (!e.button) arm(null); return; }
        x.down(e, i, function (v) { // pressed, not dragged
          if (!x.arm || v.pointerType === 'touch' || window.innerWidth <= 900) return x.add();
          var now = Date.now(), twice = last && last.x === x.name && now - last.t < 450; last = twice ? null : { x: x.name, t: now }; if (twice) { arm(null); x.add(); } else arm(armed && armed.name === x.name ? null : { name: x.name, put: x.arm });
        });
      };
      b.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (x.pointer) arm(null); else x.add(); } else if ((e.key === 'Delete' || e.key === 'Backspace') && x.own) { e.preventDefault(); e.stopPropagation(); x.own[x.own.length - 1][1](); } };
      b.oncontextmenu = function (e) { options(e, x.pointer ? null : x); };
      rows.push({ n: b, name: x.name, tip: x.tip || '', group: g.name, pointer: x.pointer }); return b;
    }
    function fill() {
      var top = box.scrollTop; box.textContent = ''; rows = []; heads = []; box.classList.toggle('icons', !!m.icons); if (note) box.appendChild(h('p.soft', null, note));
      var all = groups(); if (all.some(function (g) { return g.items.some(function (x) { return x.arm; }); })) box.appendChild(tool({ name: '', colour: '#26303f' }, { name: 'Pointer', tip: 'Choose and move things on the page', path: POINTER, pointer: true }));
      all.forEach(function (g) {
        var open = !(m.shut || {})[g.name], t = h('button.tgroup', { 'aria-expanded': String(open), onclick: function () { open = !open; fold(g.name, !open); t.setAttribute('aria-expanded', String(open)); sift(); }, oncontextmenu: function (e) { options(e); } }, g.name);
        heads.push({ n: t, name: g.name }); box.appendChild(t); var l = g.items.slice(); if (m.sort) l.sort(function (a, b) { return a.name.localeCompare(b.name); });
        l.forEach(function (x) { box.appendChild(tool(g, x)); });
        if (!l.length && g.note) { var p = h('p.soft.tnote', null, g.note); rows.push({ n: p, name: '', tip: '', group: g.name, pointer: true }); box.appendChild(p); }
      });
      none = h('p.soft', { hidden: true }, 'Nothing with that name'); box.appendChild(none); sift(); mark(); box.scrollTop = top;
    }
    function mark() { rows.forEach(function (r) { var on = r.pointer ? !armed && r.n.tagName === 'BUTTON' : !!armed && armed.name === r.name; r.n.classList.toggle('on', on); if (r.n.tagName === 'BUTTON') r.n.setAttribute('aria-pressed', String(on)); }); }
    function pin() { m.hide = !m.hide; if (!m.hide) delete m.hide; d.save(); place(); d.redraw(); }
    function place() { wrap.classList.toggle('away', !!m.hide); wrap.classList.remove('out'); $pin.title = m.hide ? 'Keep it open' : 'Hide it by itself'; $pin.setAttribute('aria-label', $pin.title); $pin.setAttribute('aria-pressed', String(!m.hide)); }
    look = h('input.tfind', { type: 'search', placeholder: 'Search ' + title, 'aria-label': 'Search ' + title, value: find, oninput: function () { find = this.value; sift(); }, onkeydown: function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); hop(1); } } });
    function hop(n) { var l = [].filter.call(box.querySelectorAll('button'), function (b) { return b.offsetParent; }), i = l.indexOf(document.activeElement); i += n; if (i < 0) look.focus(); else if (l[i]) l[i].focus(); }
    box.addEventListener('keydown', function (e) {
      var t = document.activeElement, g = t.classList.contains('tgroup'); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hop(e.key === 'ArrowDown' ? 1 : -1); }
      else if (g && ((e.key === 'ArrowLeft') === (t.getAttribute('aria-expanded') === 'true')) && /^Arrow/.test(e.key)) { e.preventDefault(); t.click(); }
    });
    var $pin = h('button.tpin', { onclick: pin }, glyph('M9 4h6v7l3 3H6l3-3zM12 14v6'));
    wrap = h('div.side', null, h('button.tstrip', { onclick: function () { wrap.classList.toggle('out'); } }, title), h('div.sidebox', null, h('div.ttitle', null, h('b', null, title), h('button.tmore', { title: 'More', 'aria-label': 'More', onclick: function (e) { options(e); } }, '⋮'), $pin), look, box, outlineBox));
    // Hidden by itself: comes out when it is touched, and goes when the mouse has left it.
    wrap.onpointerenter = function (e) { clearTimeout(shutT); if (m.hide && e.pointerType === 'mouse') wrap.classList.add('out'); };
    wrap.onpointerleave = function () { clearTimeout(shutT); if (m.hide) shutT = setTimeout(function () { if (!pop && !wrap.contains(document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement : null)) wrap.classList.remove('out'); }, 350); };
    refill = { fill: fill, mark: mark, box: wrap }; fill(); place(); return wrap;
  }
  function arm(a) { armed = a; if (refill) { refill.mark(); if (a) refill.box.classList.remove('out'); } d.aim(a); }

  // ---- Outline: everything on the page, the front one first. items: [{key, name, icon, on, deep, head, lock, pick, setLock}]; move(from, to): puts one in another place
  function outline(box, items, move) {
    var body = box.lastChild && box.lastChild.classList && box.lastChild.classList.contains('obody') ? box.lastChild : null, top = body ? body.scrollTop : 0;
    box.textContent = ''; box.appendChild(h('div.ohead', null, 'On this page')); body = h('div.obody'); box.appendChild(body);
    if (!items.length) body.appendChild(h('p.soft', null, 'Nothing yet. Drag a block onto the page.'));
    var rows = items.map(function (x) {
      if (x.head) { var t = h('div.ozone', null, x.name); body.appendChild(t); return t; }
      var b = h('button.oname', { title: x.name, onclick: function (e) { if (b.moved) { b.moved = false; return; } x.pick(e); } }, d.icon(x.icon), h('span', null, x.name));
      var r = h('div.orow' + (x.on ? '.on' : '') + (x.deep ? '.deep' : ''), null, b, x.setLock && h('button.olock' + (x.lock ? '.set' : ''), { title: x.lock ? 'Fixed in place. Press to let it move' : 'Fix it in place', 'aria-label': x.lock ? 'Let it move' : 'Fix it in place', 'aria-pressed': String(!!x.lock), onclick: x.setLock }, glyph(x.lock ? 'M6 11h12v9H6zM9 11V7a3 3 0 016 0v4' : 'M6 11h12v9H6zM9 11V6a3 3 0 015.6-1.4')));
      if (move && x.key) b.onpointerdown = function (e) {
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; var y0 = e.clientY, to = null;
        d.track(e, function (m) {
          if (!b.moved) { if (Math.abs(m.clientY - y0) < 6) return; b.moved = true; r.classList.add('lifted'); }
          to = null; rows.forEach(function (n, i) { n.classList.remove('into'); if (to === null && items[i].key && m.clientY < n.getBoundingClientRect().top + n.offsetHeight / 2) to = i; }); if (to !== null) rows[to].classList.add('into');
        }, function (m, c) { r.classList.remove('lifted'); rows.forEach(function (n) { n.classList.remove('into'); }); setTimeout(function () { b.moved = false; }, 0); if (b.moved && !c) move(x.key, to === null ? null : items[to].key); });
      };
      body.appendChild(r); return r;
    });
    body.scrollTop = top; var on = body.querySelector('.orow.on'); if (on && (on.offsetTop < body.scrollTop || on.offsetTop + on.offsetHeight > body.scrollTop + body.clientHeight)) body.scrollTop = on.offsetTop - body.clientHeight / 2;
  }

  // ---- Zoom: 0 means that the whole page fits
  function zoomed(k) { fit = k; return z || k; }
  function setZoom(n) { z = n ? Math.max(.1, Math.min(4, n)) : 0; d.redraw(); }
  function zoomBy(k) { setZoom((z || fit) * k); }
  function wheel(bench) { bench.addEventListener('wheel', function (e) { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY / 400)); }, { passive: false }); }

  // ---- Rulers in dots of the page, with a mark where the chosen thing is. sel: [x, y, w, h] in %
  function rulers(stage, px, sel) {
    var b = stage.parentNode; [].forEach.call(b.querySelectorAll('.ruler'), function (n) { n.remove(); }); if (!px) return;
    var W = stage.offsetWidth, H = stage.offsetHeight, k = W / px[0], step = [50, 100, 200, 500, 1000].filter(function (n) { return n * k >= 46; })[0] || 2000;
    function one(cls, size, all, at, len, css) {
      var n = h('div.ruler.' + cls); n.style.cssText = css; n.style.backgroundSize = cls === 'rx' ? step * k / 5 + 'px 5px' : '5px ' + step * k / 5 + 'px';
      if (sel) n.appendChild(h('b', { style: cls === 'rx' ? 'left:' + at + '%;width:' + len + '%' : 'top:' + at + '%;height:' + len + '%' }));
      for (var i = 0; i < all; i += step) n.appendChild(h('i', { style: (cls === 'rx' ? 'left:' : 'top:') + i * k + 'px' }, String(i))); b.appendChild(n);
    }
    one('rx', W, px[0], sel && sel[0], sel && sel[2], 'left:' + stage.offsetLeft + 'px;top:' + (stage.offsetTop - 24) + 'px;width:' + W + 'px');
    one('ry', H, px[1], sel && sel[1], sel && sel[3], 'top:' + stage.offsetTop + 'px;left:' + (stage.offsetLeft - 24) + 'px;height:' + H + 'px');
  }

  // ---- The line at the bottom. list: from toCheck, pick(element)
  function status(box, text, list, pick) {
    var c = coffeeLink(); box.textContent = ''; box.appendChild(h('span.swhat', null, text)); if (c) box.appendChild(c);
    if (list) box.appendChild(h('button.scheck' + (list.length ? '.some' : ''), { disabled: !list.length, onclick: function () { menu(this, list.map(function (x) { return [x[2] + ': ' + x[1], function () { pick(x[0]); }]; }), true); } }, list.length ? list.length + (list.length === 1 ? ' thing to check' : ' things to check') : 'Nothing to check'));
    box.appendChild(h('div.szoom', null, h('button', { 'aria-label': 'Smaller', onclick: function () { zoomBy(.8); } }, '−'), h('button.spct', { title: 'Show the whole page', onclick: function () { setZoom(0); } }, z ? Math.round(z * 100) + ' %' : 'Fits: ' + Math.round(fit * 100) + ' %'), h('button', { 'aria-label': 'Larger', onclick: function () { zoomBy(1.25); } }, '+')));
  }

  // ---- A menu at the mouse, or above a button. items: [[words, fn, keys, off]] or null for a line
  function shut() { if (!pop) return; pop.remove(); pop = null; window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); }
  function away(e) { if (pop && !pop.contains(e.target)) shut(); }
  function key(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return shut(); } if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); e.stopPropagation(); var l = [].filter.call(pop.querySelectorAll('button'), function (b) { return !b.disabled; }), i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1) + (i < 0 && e.key === 'ArrowUp' ? 1 : 0)) % l.length].focus();
  }
  function menu(at, items, up) {
    shut(); pop = h('div.cmenu', { role: 'menu' }, items.map(function (x) { return x ? h('button', { role: 'menuitem', disabled: !!x[3], onclick: function () { shut(); x[1](); } }, h('span', null, x[0]), x[2] && h('kbd', null, x[2])) : h('hr'); }));
    document.body.appendChild(pop); var q = at.getBoundingClientRect ? at.getBoundingClientRect() : null, x = q ? q.left : at.clientX, y = q ? (up ? q.top - pop.offsetHeight - 4 : q.bottom + 4) : at.clientY;
    pop.style.left = Math.max(6, Math.min(x, window.innerWidth - pop.offsetWidth - 6)) + 'px'; pop.style.top = Math.max(6, Math.min(y, window.innerHeight - pop.offsetHeight - 6)) + 'px';
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true); var f = pop.querySelector('button:not(:disabled)'); if (f) f.focus();
  }

  function aligners(fn) { return h('div.aligns', { role: 'group', 'aria-label': 'Line up' }, ALIGN.map(function (a) { return h('button.al', { title: a[1], 'aria-label': a[1], 'data-n': a[3] || 1, onclick: function () { fn(a[0]); } }, glyph(a[2])); })); }
  function able(box, n) { [].forEach.call(box.querySelectorAll('.al'), function (b) { b.disabled = n < +b.getAttribute('data-n'); }); }
  // The properties panel: hides what does not have these letters
  function sift(panel, t) {
    t = t.trim().toLowerCase(); panel.classList.toggle('sifted', !!t);
    [].forEach.call(panel.querySelectorAll('.form .f,.form .check'), function (n) { var own = (n.firstChild && n.firstChild.tagName === 'SPAN' ? n.firstChild.textContent : n.textContent).toLowerCase(); n.classList.toggle('hit', !!t && own.indexOf(t) >= 0); });
    [].forEach.call(panel.querySelectorAll('.has'), function (n) { n.classList.remove('has'); }); // what a found thing is in
    [].forEach.call(panel.querySelectorAll('.hit'), function (n) { while ((n = n.parentNode) && n !== panel) n.classList.add('has'); });
    if (t) [].forEach.call(panel.querySelectorAll('.form details'), function (n) { if (n.querySelector('.hit')) n.open = true; });
  }
  return { tabs: tabs, side: side, fill: function () { if (refill) refill.fill(); }, arm: arm, armed: function () { return armed; }, outline: outline, zoomed: zoomed, setZoom: setZoom, zoomBy: zoomBy, wheel: wheel, rulers: rulers, status: status, menu: menu, shut: shut, aligners: aligners, able: able, sift: sift };
}
