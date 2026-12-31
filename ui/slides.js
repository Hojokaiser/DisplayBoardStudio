'use strict';
// Small helper: h('div.card', {onclick: f}, 'text', child). Text is always text, never HTML.
function h(tag, props) {
  var p = tag.split('.'), el = document.createElement(p[0]);
  if (p.length > 1) el.className = p.slice(1).join(' ');
  Object.keys(props || {}).forEach(function (k) {
    var v = props[k];
    if (v === undefined || v === null || v === false) return;
    if (k.slice(0, 2) === 'on') el[k] = v;
    else if (k === 'value' || k === 'checked' || k === 'muted' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  [].slice.call(arguments, 2).forEach(function add(c) {
    if (Array.isArray(c)) c.forEach(add);
    else if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === 'object' ? c : document.createTextNode(c));
  });
  return el;
}

// A time or day someone may type. Browsers tell of a change after every digit, so what is around it is only
// drawn again (done) when they are finished with it: a new field under their fingers would lose the rest.
function timeField(type, value, label, keep, done) {
  var last = value, el = h('input', { type: type, value: value, 'aria-label': label, onchange: function () { if (this.value && this.value !== last) { last = this.value; keep(last); el.fresh = true; } },
    onkeydown: function (e) { if (e.key === 'Enter' && el.fresh) { e.preventDefault(); finish(); } }, onblur: later });
  function finish() { if (!el.fresh || !el.isConnected) return; el.fresh = false; done(); }
  function later() { // not under a press that is still going on, nor while they type in the field beside it
    setTimeout(function () {
      if (!el.fresh || !el.isConnected) return; var a = document.activeElement;
      if (a === el) return; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return a.addEventListener('blur', later, { once: true });
      finish();
    }, 300);
  }
  return el;
}

var LEVELS = { ok: ['#0ca30c', 'Good', 'M5 10.500l3.500 3.500L15 7'], warn: ['#fab219', 'Watch', 'M10 5v6M10 14.500v.1'],
  bad: ['#d03b3b', 'Problem', 'M6.500 6.500l7 7M13.500 6.500l-7 7'], wait: ['#8a929e', 'Checking', 'M6 10h.1M10 10h.1M14 10h.1'] };
function statusLine(lv, text) {
  var L = LEVELS[lv], box = h('div.st'), ns = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(ns, 'svg'), c = document.createElementNS(ns, 'circle'), p = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 20 20'); svg.setAttribute('aria-hidden', 'true');
  c.setAttribute('cx', 10); c.setAttribute('cy', 10); c.setAttribute('r', 10); c.setAttribute('fill', L[0]);
  p.setAttribute('d', L[2]); p.setAttribute('stroke', lv === 'warn' ? '#14181f' : '#fff'); p.setAttribute('stroke-width', 2.4);
  p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); p.setAttribute('fill', 'none');
  svg.appendChild(c); svg.appendChild(p); box.appendChild(svg);
  box.appendChild(document.createTextNode(text || L[1]));
  return box;
}

// "95.00" becomes "R95.00" when the board has a currency; words stay as they are.
var coin = null;
function money(p) { return coin && coin.sign && /^\d[\d.,\s]*$/.test(p) ? (coin.after ? p + ' ' + coin.sign : coin.sign + p) : p; }

// How a screen can hang. The device itself mostly can't tell.
var HANGS = [['', 'Automatic'], ['no', 'Normal'], ['right', 'Turned on its side'], ['left', 'Turned on its other side'], ['over', 'Upside down']];
function hangOptions(now) { return HANGS.concat([['bill', 'Billboard']]).map(function (x) { return h('option', { value: x[0], selected: x[0] === (areaOf(now) ? 'bill' : now || '') }, x[1]); }); }
// The settings of a screen that feeds a billboard. go gets what areaOf reads.
function areaForm(now, go, bill) {
  var a = areaOf(now), v = a || { w: bill ? bill.w : 1400, h: bill ? bill.h : 400, x: 0, y: 0, fill: false }, box = h('div.areaform', { hidden: !a });
  function num(k, t, least) { return h('label', null, t, h('input', { type: 'number', min: least, max: 8000, value: v[k], onchange: function () { v[k] = Math.max(least, Math.min(8000, Math.round(+this.value) || 0)); this.value = v[k]; } })); }
  function draw() {
    box.textContent = ''; [h('div.billsize', null, num('w', 'Width', 64), h('span', null, '×'), num('h', 'Height', 64)),
      h('div.seg', null, [[false, 'Dot for dot'], [true, 'Fill the whole output']].map(function (x) { return h('button' + (v.fill === x[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(v.fill === x[0]), onclick: function () { v.fill = x[0]; draw(); } }, x[1]); })),
      h('p.soft', null, v.fill ? 'For a billboard that stretches the whole picture of this device over itself.' : 'For a billboard that shows a part of this device’s picture, usually the top left corner.'),
      !v.fill && h('div.billsize', null, num('x', 'From the left', 0), h('span', null, ''), num('y', 'From the top', 0)),
      h('button.primary', { type: 'button', onclick: function () { go((v.fill ? 'fill:' : 'dots:') + v.w + 'x' + v.h + (v.fill ? '' : '+' + v.x + '+' + v.y)); } }, 'Use these')].forEach(function (x) { if (x) box.appendChild(x); });
  }
  draw(); return box;
}

var clock = function (t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };

// ---- Live data. live[slide id] = {rows, at, error, key}
var live = {}, liveChanged = function () {};
function linkOn(s) { return !!(s.link && s.link.on && s.link.url); }
var drawAt = null; // while drawing for a screen: the moment, so that rows and elements keep to their times
function isThere(o) { return !drawAt || (!o.hidden && isDue(o.when, drawAt) && !isAway(o)); }
function during(show, playing, fn) { var old = drawAt; drawAt = playing ? show.at || new Date() : null; try { return fn(); } finally { drawAt = old; } }
function rowsOf(s) {
  if (!s.link || !s.link.on) {
    var l1 = s.rows || []; if (!drawAt || !l1.some(function (r) { return r.when || r.hidden || r.unless; })) return l1;
    var all = l1.filter(isThere); return all.filter(function (r, i) { return !r.head || (all[i + 1] && !all[i + 1].head) || l1.indexOf(r) === l1.length - 1; }); // no heading without anything below it
  }
  var l = live[s.id];
  return l && l.rows ? l.rows : (s.link.last && s.link.last.rows) || [];
}
function refresh(s) {
  var l = live[s.id] = live[s.id] || {};
  if (l.busy) return Promise.resolve();
  l.busy = true; l.tried = Date.now();
  var work;
  if (s.type === 'servers') {
    var jobs = (s.rows || []).filter(function (r) { return r.address; }).map(function (r) {
      return host.check(r.address.trim()).then(function (x) { return x; }, function () { return null; }).then(function (x) {
        l.checks = l.checks || {};
        if (!x) return;
        var old = l.checks[r.address.trim()] || {};
        x.since = x.state === 'down' ? (old.state === 'down' ? old.since : Date.now()) : 0;
        l.checks[r.address.trim()] = x;
      });
    });
    if (s.pc) jobs.push(host.stats().then(function (x) { l.pc = x; }, function () { l.pc = null; }));
    work = Promise.all(jobs).then(function () { l.at = Date.now(); });
  } else if (s.data && s.data.url) {
    var from = s.data; work = readOnce(dataUrl(from.url)).then(function (t) {
      if (s.data !== from) return; var v = valueAt(t, from.path); if (v === null) throw new Error('That value is no longer in the link.');
      from.last = { v: v, at: Date.now() }; s[dataKey(s)] = dataText(from); l.at = Date.now(); l.error = '';
    });
  } else {
    var url = s.link.url;
    work = readOnce(dataUrl(url)).then(function (t) {
      if (s.link.url !== url) return;
      var table = parseTable(t);
      l.cols = table.cols;
      // Columns that someone chose stay: an answer without any of them is an error page or another list.
      if (!s.link.map) s.link.map = guessMap(s.type, table.cols); else if (!Object.keys(s.link.map).some(function (k) { return table.cols.indexOf(s.link.map[k]) >= 0; })) throw new Error('The list at that link has other columns now. Choose them again.');
      var rows = applyMap(s.type, table, s.link.map);
      if (!rows.length) throw new Error('The link works, but the list is empty.');
      l.rows = rows; l.at = Date.now(); l.error = '';
      s.link.last = { rows: rows, at: l.at };
    });
  }
  return work.catch(function (e) { l.error = e.message; }).then(function () { l.busy = false; liveChanged(owners[s.id] || s); });
}
var owners = {}; // rows of a list with a value of their own from a link: the list they are in
// Many prices can come from one sheet: it is then read once for all of them.
var reading = {}; function readOnce(url) { function end() { delete reading[url]; } if (!reading[url]) { reading[url] = host.fetch(url); reading[url].then(end, end); } return reading[url]; }
function needsLive(s) { if (s.data && s.data.url) return true; if (!FIELDS[s.type]) return false; return s.type === 'servers' ? (s.rows || []).some(function (r) { return r.address; }) || s.pc : linkOn(s); }
// Everything with live data on these cards; the elements of a page count one by one.
function liveParts(slides) {
  var out = [];
  slides.forEach(function (s) { if (s.hidden) return; if (s.type === 'page') out = out.concat(s.els || []); else out.push(s); });
  out.slice().forEach(function (s) { if (!(s.link && s.link.on)) (s.rows || []).forEach(function (r) { if (r.data && r.id) { owners[r.id] = s; out.push(r); } }); });
  return out;
}
// ---- What is watched quietly: see watch.js. Never drawn; it only takes things off the board and tells staff.
var watched = [];
function watchOver(show) { watched = show && show.watch || []; return (show ? show.slides : []).concat(watched); }
// What is wrong with it in words for staff, or ''
function watchText(w) {
  var name = w.name || (w.rows && w.rows[0].address) || 'A number';
  if (w.type === 'servers') { var l = live[w.id], c = l && l.checks && l.checks[(w.rows[0].address || '').trim()]; return c && c.state === 'down' && Date.now() - c.since > 60000 ? name + ' is not working.' : ''; }
  var v = w.data && w.data.last ? w.data.last.v : '', n = toNum(v), m = toNum(w.limit); if (isNaN(n) || isNaN(m)) return '';
  return w.op === 'above' ? n > m ? name + ': ' + v + ', above ' + w.limit : '' : n < m ? name + ': ' + v + ', below ' + w.limit : '';
}
function watchBad(id) { return watched.some(function (w) { return w.id === id && watchText(w) !== ''; }); }
function isAway(o) { return !!o.unless && watchBad(o.unless); }
function tickLive(slides) {
  liveParts(slides).forEach(function (s) {
    if (!needsLive(s) || s.hidden) return;
    var every = (s.type === 'servers' ? s.every || 30 : s.data && s.data.url ? s.data.every || 60 : s.link.every || 60) * 1000, l = live[s.id];
    // An address that was just typed in is checked soon.
    if (s.type === 'servers' && l && l.checks && s.rows.some(function (r) { return r.address && !l.checks[r.address.trim()]; })) every = 2500;
    var gone = l && l.tried ? Date.now() - l.tried : every; if (gone >= every || gone < 0) refresh(s); // below 0: the clock was put back
  });
}

// ---- Drawing
function luminance(hex) {
  var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
function contrast(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

// The fonts in the app. Every screen has them too.
var FONTS = [['', 'Inter', 'Inter,system-ui,sans-serif'], ['inter', 'Inter', 'Inter,system-ui,sans-serif'], ['open', 'Open Sans', "'Open Sans',sans-serif"], ['serif', 'Source Serif', "'Source Serif 4',Georgia,serif"], ['caladea', 'Caladea', 'Caladea,Cambria,serif'], ['code', 'Source Code Pro', "'Source Code Pro',monospace"]];
function fontOf(k) { var f = k && FONTS.filter(function (x) { return x[0] === k; })[0]; return f ? f[2] : ''; }
// Font, style and size of a row or a title, as chosen in the properties.
function styled(n, o, words) {
  if (!o) return n; if (fontOf(o.font)) n.style.fontFamily = fontOf(o.font); if (o.italic) n.style.fontStyle = 'italic'; if (o.scale) n.style.setProperty('--sz', o.scale / 100);
  var w = words || n; if (o.bold) w.style.fontWeight = 800; if (o.under) w.style.textDecoration = 'underline'; if (words === undefined && o.color) n.style.color = o.color[0] === '#' ? o.color : 'var(--' + o.color + ')'; return n;
}
// Remembers where words come from, so that the editor can change them on the page itself.
// Says what a board was made with. The licence asks to leave it on. White letters with a black edge, so that nothing behind them can hide them.
// The words, the icon and the addresses come from credit.js, which its maker sealed: without that file nothing is drawn, played or exported.
var MADE = CREDIT.words, LOGO = CREDIT.logo, PAGE = CREDIT.page, THANKS = CREDIT.thanks;
var INNER = [5.48, 3.28, .88]; // all but the yellow square sit a little smaller
// The QR code beside the line: rows of booleans, made once.
var MADE_EDGE = 2, MADE_WHITE = '#ddd'; // its light edge, in squares, and a white that doesn't shine
var pageQr; function madeQr() { return pageQr = pageQr || qrCode(THANKS); }
// The line for a page: the icon, the words and the QR code. On a phone page the line is a link instead, as nobody can scan the phone they hold.
function madeLine(tag, link) {
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 144 144">' + LOGO.map(function (p, i) { return '<path d="' + p[0] + '"' + (i ? ' transform="translate(' + INNER[0] + ' ' + INNER[1] + ') scale(' + INNER[2] + ')"' : '') + (p[2] ? ' fill="none" stroke="' + p[1] + '" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"' : ' fill="' + p[1] + '"' + (i ? '' : ' stroke="#000" stroke-width="15"')) + '/>'; }).join('') + '</svg>';
  var words = [h('span.made-a', null, MADE[0] + ' '), h('span.made-b', null, h('img', { src: 'data:image/svg+xml,' + encodeURIComponent(svg), alt: '' }), MADE[1])];
  if (link) return h(tag, null, h('a', { href: THANKS, target: '_blank', rel: 'noopener' }, words));
  var q = madeQr(), n = q.length + MADE_EDGE * 2, d = q.map(function (r, y) { return r.map(function (on, x) { return on ? 'M' + (x + MADE_EDGE) + ' ' + (y + MADE_EDGE) + 'h1v1h-1z' : ''; }).join(''); }).join('');
  return h(tag, null, h('span.made-words', null, words), h('img.made-qr', { src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><path fill="' + MADE_WHITE + '" d="M0 0h' + n + 'v' + n + 'H0z"/><path d="' + d + '"/></svg>'), alt: '' }));
}
// Its two rows together are as high as the QR code: MROWS letters, as in .made-a and .made-b in slides.css.
var MROWS = .8 + .5 + 1.35 * 1.35;
// k, below: how many real dots of the screen or file one dot of the board gets. 1 when that isn't known.
function realDots(show) { return show.k || (show.bill ? show.bill.w / baseOf(show)[0] : 1); }
// The line must never stand out: about a tenth of a small sign's height at most, and less on a TV.
// How large its letters are on a board of this size. It always fits, however narrow the board is.
function madeSize(w, h1, k) { var c = madeCode(w, h1, k), low = Math.min(w, h1); return Math.min(c ? c / MROWS : Math.min(Math.max(low * .02, 7 / (k || 1)), low * .11 / MROWS), (w * .96 - c) / 21); }
// How wide the QR code is, with its white edge. Each of its squares is a whole number of real dots: at least 2 on a TV or in a file, and 1 on
// an electronic billboard, whose dots are large. 0 on a sign under about 285 dots, where even that would take over the advert.
function madeCode(w, h1, k) { k = k || 1; var n = madeQr().length + MADE_EDGE * 2, low = Math.min(w, h1) * k, dot = low * .11 >= n * 2 ? Math.max(2, Math.round((w + h1) * .0005 * k)) : 1; return n > low * .13 || n / k > w * .3 ? 0 : dot * n / k; }
function sizeMade(n, w, h1, k) {
  var q = madeCode(w, h1, k), z = madeSize(w, h1, k), i = n.lastChild, whole = function (v) { return Math.round(v * (k || 1)) / (k || 1); }; // on whole dots, or the code gets blurred
  n.style.cssText = 'font-size:' + z + 'px!important;right:' + whole(z * .6) + 'px!important;bottom:' + whole(z * .45) + 'px!important';
  i.style.cssText = q ? 'width:' + q + 'px!important;height:' + q + 'px!important' : 'display:none!important'; return n;
}
// The same in the corner of a picture or video. w, h1: its size.
function madeWith(g, w, h1, k) {
  var z = madeSize(w, h1, k), big = z * 1.35, icon = big * 1.35, gap = big * .25, code = madeCode(w, h1, k), high = z * MROWS, mid = h1 - z * .45 - Math.max(code, high) / 2;
  g.save(); g.globalAlpha = 1; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round';
  function font(k) { g.font = '700 ' + k + 'px Inter, sans-serif'; }
  font(z); var a = g.measureText(MADE[0]).width; font(big); var b = g.measureText(MADE[1]).width, x = w - Math.max(a, icon + gap + b) - z * .6 - (code && code + z * .5), y1 = mid - high / 2 + z * .4, y2 = mid + high / 2 - icon / 2;
  if (code) { var m = madeQr(), dot = code / (m.length + MADE_EDGE * 2), at = function (v) { return Math.round(v * (k || 1)) / (k || 1); }, qx = at(w - z * .6 - code), qy = at(mid - code / 2); g.fillStyle = MADE_WHITE; g.fillRect(qx, qy, code, code); g.fillStyle = '#000'; m.forEach(function (r, j) { r.forEach(function (on, i) { if (on) g.fillRect(qx + (i + MADE_EDGE) * dot, qy + (j + MADE_EDGE) * dot, dot, dot); }); }); }
  [[MADE[0], x, y1, z], [MADE[1], x + icon + gap, y2, big]].forEach(function (t) { font(t[3]); g.lineWidth = z * .16; g.strokeStyle = '#000'; g.strokeText(t[0], t[1], t[2]); g.fillStyle = MADE_WHITE; g.fillText(t[0], t[1], t[2]); });
  g.translate(x, y2 - icon / 2); g.scale(icon / 144, icon / 144); g.translate(8, 8);
  LOGO.forEach(function (p, i) { if (i === 1) { g.translate(INNER[0], INNER[1]); g.scale(INNER[2], INNER[2]); } var s = new Path2D(p[0]); if (p[2]) { g.lineWidth = 9; g.strokeStyle = p[1]; g.stroke(s); } else { if (!i) { g.lineWidth = 15; g.strokeStyle = '#000'; g.stroke(s); } g.fillStyle = p[1]; g.fill(s); } });
  g.restore();
}
function mark(n, o, k) { n.src = { o: o.of || o, k: k }; if (o.color && k !== 'desc' && !o.type) n.style.color = o.color[0] === '#' ? o.color : 'var(--' + o.color + ')'; return n; }
function head(s) { return h('div.s-head', null, s.title && styled(mark(h('h1', null, s.title), s, 'title'), s.ts), s.sub && mark(h('p', null, s.sub), s, 'sub')); }
function foot(s) {
  if (!s.link || !s.link.on) return null;
  var l = live[s.id] || {}, at = l.at || (s.link.last && s.link.last.at);
  if (!at) return null;
  if (l.error) return h('div.s-foot.stale', null, 'Not updated since ' + clock(at));
  return s.type === 'menu' ? null : h('div.s-foot', null, 'Updated ' + clock(at));
}
function grid(n, tall) { return tall ? (n > 8 ? 2 : n > 4 ? 2 : 1) : n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : 5; }

// The rows of a menu by column. s.columns: how many the user chose; each row then knows its column in r.col.
function menuCols(s, tall, count) {
  var rows = rowsOf(s).filter(function (r) { return r.name; }), wide = !tall && !s.photo, pics = rows.some(function (r) { return r.photo; });
  if (s.columns && wide && !(s.link && s.link.on)) {
    var now = 0, own = [[], [], []].slice(0, s.columns);
    rows.forEach(function (r) { if (r.col) now = 'abc'.indexOf(r.col); own[Math.min(now, own.length - 1)].push(r); });
    own = own.filter(function (c) { return c.length || s.showEmpty; }); return own.length ? own : [[]];
  }
  var n = count || (wide ? (rows.length > 26 ? 3 : rows.length > 6 ? 2 : 1) : rows.length > 22 ? 2 : 1);
  var weight = function (r) { return r.head ? 1.5 : pics ? 2.6 : r.desc ? 1.75 : 1; }, total = rows.reduce(function (a, r) { return a + weight(r); }, 0);
  var cols = [[]], sum = 0;
  rows.forEach(function (r, i) {
    var w = weight(r), edge = total * cols.length / n;
    if (cols.length < n && cols[cols.length - 1].length && (sum + w / 2 > edge || (r.head && sum + w + weight(rows[i + 1] || r) > edge + .5))) cols.push([]);
    sum += w; cols[cols.length - 1].push(r);
  });
  return cols;
}
function drawMenu(s, tall) {
  var cols = menuCols(s, tall);
  return h('div.m-cols', { style: 'grid-template-columns:repeat(' + cols.length + ',minmax(0,1fr))' }, cols.map(function (c) {
    var shown = c.some(function (r) { return r.photo; });
    return h('div', null, c.map(function (r) {
      if (r.head) return styled(mark(h('div.m-head', null, r.name), r, 'name'), r, null);
      var name1 = mark(h('span', null, r.name), r, 'name');
      return styled(h('div.m-row' + (r.off ? '.off' : '') + (shown ? '.dished' : ''), null, r.photo && seenAt(h('img.m-pic', { src: 'media/' + r.photo.file, alt: '' }), r.photo),
        h('div.m-line', null, name1, h('i'), r.off ? h('b', null, 'Sold out') : r.price && mark(h('b', null, r.data ? r.price : money(r.price)), r, 'price')),
        r.desc && mark(h('small', null, r.desc), r, 'desc')), r, name1);
    }));
  }));
}
function drawNumbers(s, tall) {
  var rows = rowsOf(s).filter(function (r) { return r.name || r.value; }).slice(0, 20);
  return h('div.n-grid', { style: 'grid-template-columns:repeat(' + grid(rows.length, tall) + ',minmax(0,1fr))' }, rows.map(function (r) {
    var lv = level(r.value, r.warn, r.bad);
    return styled(h('div.n-tile', null, mark(h('span', null, r.name), r, 'name'), mark(h('strong', null, r.value || '–', r.unit && mark(h('small', null, r.unit), r, 'unit')), r, 'value'), lv && statusLine(lv)), r, null);
  }));
}
function drawWorkload(s) {
  var rows = rowsOf(s).filter(function (r) { return r.name; });
  var top = rows.reduce(function (m, r) { return Math.max(m, toNum(r.value) || 0); }, 0) || 1;
  return h('div', null, rows.map(function (r) {
    var v = toNum(r.value) || 0, max = toNum(r.max), has = max > 0, part = v / (has ? max : top);
    var lv = !has ? '' : part >= 1 ? 'bad' : part >= .8 ? 'warn' : 'ok';
    return styled(h('div.w-row', null, mark(h('span', null, r.name), r, 'name'),
      h('div.w-bar', null, h('i', { style: 'width:' + Math.max(0, Math.min(100, part * 100)) + '%' })),
      mark(h('em', null, has ? v + ' of ' + max : String(v)), r, 'value'),
      lv ? statusLine(lv, { ok: 'Has room', warn: 'Nearly full', bad: part > 1 ? 'Overloaded' : 'Full' }[lv]) : h('div')), r, null);
  }));
}
var CHECK = { up: ['ok', 'Working'], warn: ['warn', 'Check it'], down: ['bad', 'Not working'] };
function drawServers(s, tall) {
  var l = live[s.id] || {}, tiles = rowsOf(s).filter(function (r) { return r.name || r.address; }).map(function (r) {
    var c = (l.checks || {})[(r.address || '').trim()], k = c && CHECK[c.state];
    var note = !c ? (r.address ? '' : 'No address yet') : c.state === 'down' ? 'Since ' + clock(c.since) + (c.code ? ', error ' + c.code : '')
      : c.err === 'cert' ? 'Security certificate problem' : c.state === 'warn' ? 'Answers with error ' + c.code : 'Answered in ' + c.ms + ' ms';
    return h('div.v-tile', null, mark(h('span', null, r.name || r.address), r, 'name'), statusLine(k ? k[0] : 'wait', k ? k[1] : 'Checking'), h('small', null, note));
  });
  if (s.pc) [['cpu', 'Processor'], ['mem', 'Memory'], ['disk', 'Storage']].forEach(function (f) {
    var v = l.pc && l.pc[f[0]];
    if (l.pc && (v === null || v === undefined || v < 0)) return;
    var lv = !l.pc ? 'wait' : v >= 95 ? 'bad' : v >= 80 ? 'warn' : 'ok';
    tiles.push(h('div.v-tile', null, h('span', null, 'This device: ' + f[1]), statusLine(lv, l.pc ? v + '% used' : 'Checking'), h('small')));
  });
  return tiles.length ? h('div.v-grid', { style: 'grid-template-columns:repeat(' + grid(tiles.length, tall) + ',minmax(0,1fr))' }, tiles) : null;
}

// Every card is drawn here, so every preview, screen, picture and video has the line that says what made it, above all else.
function drawSlide(s, show, playing) {
  var el = during(show, playing, function () { return drawCardNow(s, show, playing); }), px = baseOf(show), k = realDots(show);
  el.style.setProperty('--made', Math.max(show.shape === 'wide' ? 72 : 88, Math.ceil(Math.max(madeCode(px[0], px[1], k), madeSize(px[0], px[1], k) * MROWS) + madeSize(px[0], px[1], k) * .9)) + 'px'); // keeps that corner free
  el.appendChild(sizeMade(madeLine('div.madewith'), px[0], px[1], k)); return el;
}
// Without it, where it is drawn in another way: by madeWith() in pictures and videos, or under the pages for phones.
function bareSlide(s, show, playing) { var el = drawSlide(s, show, playing), n = el.lastChild; el.removeChild(n); return el; }
function drawCardNow(s, show, playing) {
  coin = show.currency;
  var tall = show.shape !== 'wide', el = h('div.slide.t-' + (show.theme === 'own' ? 'slate' : show.theme) + (tall ? '.tall' : ''));
  if (fontOf(s.font || show.font)) el.style.fontFamily = fontOf(s.font || show.font);
  if (show.theme === 'own' && show.own) {
    var bg = show.own.bg, dark = contrast(bg, '#ffffff') >= contrast(bg, '#14181f'), ink = dark ? '#ffffff' : '#14181f';
    var o = { bg: bg, ink: ink, soft: dark ? 'rgba(255,255,255,.8)' : 'rgba(20,24,31,.78)', card: dark ? 'rgba(255,255,255,.12)' : 'rgba(20,24,31,.08)',
      accent: contrast(bg, show.own.accent) >= 3 ? show.own.accent : ink };
    Object.keys(o).forEach(function (k) { el.style.setProperty('--' + k, o[k]); });
  }
  if (s.type === 'choice') return el; // never on a screen
  if (s.type === 'page') { drawPage(s, show, playing, el); return el; }
  if (s.type === 'advert') {
    if (playing) el.classList.add('moving');
    if (s.media) {
      var cls = 'a-media' + (s.fit === 'contain' ? '.contain' : '') + (s.zoom ? '.mv-zoom' : ''), src = 'media/' + s.media.file;
      if (VIDEO.test(s.media.file)) el.appendChild(h('video.' + cls, { src: playing ? src : src + '#t=0.5', muted: true, playsinline: true, preload: playing ? 'auto' : 'metadata' }));
      else el.appendChild(seenAt(h('img.' + cls, { src: src, alt: '' }), s.media));
      if (s.title || s.text) el.appendChild(h('div.a-text', null, s.title && mark(h('h1', null, s.title), s, 'title'), s.text && mark(h('p', null, s.text), s, 'text')));
    } else el.appendChild(h('div.a-only.s-fitbox', null, s.title || s.text ? [s.title && mark(h('h1', null, s.title), s, 'title'), s.text && mark(h('p', null, s.text), s, 'text')]
      : h('p', null, 'Add a picture, a video or some words.')));
    return el;
  }
  if (s.type === 'menu' && s.photo) { el.classList.add('has-photo'); el.appendChild(seenAt(h('img.s-photo', { src: 'media/' + s.photo.file, alt: '' }), s.photo)); }
  if (show.logo && !(s.type === 'menu' && s.photo)) { el.classList.add('has-logo'); el.appendChild(h('img.s-logo', { src: 'media/' + show.logo.file, alt: '' })); }
  var draw = { menu: drawMenu, numbers: drawNumbers, workload: drawWorkload, servers: drawServers }[s.type]; if (!draw) { if (!playing) el.appendChild(h('div.s-body', null, h('div.s-empty', null, 'This card comes from a newer version. Update the app to see it.'))); return el; }
  var body = draw(s, tall);
  if (s.type !== 'servers' && !rowsOf(s).length) {
    var l = live[s.id] || {};
    body = h('div.s-empty', null, linkOn(s) ? (l.error ? 'No data yet. Display Board Studio keeps trying.' : 'Getting the data…') : 'Nothing here yet.');
  }
  el.appendChild(h('div.s-body', null, head(s), h('div.s-fit.s-fitbox', null, body || h('div.s-empty', null, 'Nothing here yet.')), foot(s)));
  return el;
}
// Makes the text as large as fits. The slide must already be on the page. False: too much, even at the smallest size.
function fitSlide(el) {
  var fine = true;
  [].forEach.call(el.querySelectorAll('.s-fitbox'), function (b) { if (!fitBox(b)) fine = false; });
  runTickers(el);
  return fine;
}
// A clock or countdown is measured with the widest digits, so that it still fits a second later.
function fitBox(box) {
  var t = box.firstChild, was = t && t.tick && t.textContent, fine;
  if (was) t.textContent = was.replace(/\d/g, '4');
  if (box.classList.contains('e-text')) box.style.overflowWrap = 'normal'; // smaller letters are better than a word cut in two
  fine = fitWords(box);
  if (!fine && box.style.overflowWrap) { box.style.overflowWrap = ''; fine = fitWords(box); }
  if (was) t.textContent = was;
  return fine;
}
var fits = {}, fitCount = 0, fitLast = {}; // what fitted before: most cards come back, and then two looks are enough instead of eleven
function fitWords(box) {
  function ok(k) { box.style.setProperty('--k', k); return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1 && !tooWide() && !(k > .8 && wraps()); }
  // Large letters are only better while names stay on one line.
  function wraps() { return [].some.call(box.querySelectorAll('.m-line span,.w-row>span'), function (x) { return x.offsetHeight > parseFloat(getComputedStyle(x).fontSize) * 1.6; }); }
  function tooWide() { return [].some.call(box.querySelectorAll('.n-tile strong,.st,.w-row em'), function (x) { return x.scrollWidth > x.parentNode.clientWidth + 1 || (x.tagName === 'EM' && x.scrollWidth > x.clientWidth + 1); }); }
  var lo = +box.getAttribute('data-max') ? .2 : .4, hi = +box.getAttribute('data-max') || 1.8;
  if (ok(hi)) return true;
  var kind = hi + '|' + box.clientWidth + 'x' + box.clientHeight, key = kind + '|' + box.childElementCount + box.textContent, was = fits[key] || fitLast[kind];
  if (was && ok(was[0]) && !ok(was[1])) { lo = was[0]; hi = was[1]; }
  else {
    if (!ok(lo)) return false;
    for (var i = 0; i < 9; i++) { var m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  }
  if (!fits[key] && ++fitCount > 300) { fits = {}; fitCount = 1; }
  fits[key] = fitLast[kind] = [lo, hi];
  box.style.setProperty('--k', lo);
  return true;
}
// Puts a slide into a box on the page, scaled to the box's width.
function mount(box, s, show) {
  var el = drawSlide(s, show, false), px = baseOf(show), w = px[0]; el.style.width = w + 'px'; el.style.height = px[1] + 'px';
  el.style.transform = 'scale(' + box.clientWidth / w + ')'; el.style.transformOrigin = '0 0';
  box.textContent = ''; box.appendChild(el);
  return fitSlide(el);
}

// Every picture and video a show uses.
// A picture with, if it was chosen, the part of it that must stay in view.
function seenAt(el, m) { if (m && m.at) el.style.objectPosition = m.at[0] + '% ' + m.at[1] + '%'; return el; }
// all: also the originals of photos with an effect, which only the editor needs.
function mediaOf(show, all) {
  var out = [];
  function add(m) { if (m && m.file && out.indexOf(m.file) < 0) out.push(m.file); if (all && m && m.fx) add({ file: m.fx.from }); }
  add(show.logo); add(show.music); show.slides.forEach(function (s) { add(s.media); add(s.photo); [s].concat(s.els || []).forEach(function (e) { add(e.media); if (e.type === 'menu') (e.rows || []).forEach(function (r) { add(r.photo); }); }); });
  return out;
}
// Letters must be there before sizes are measured.
function fontsReady() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  return Promise.race([Promise.all(['400 20px Inter', '600 20px Inter', '800 20px Inter'].concat(FONTS.slice(2).reduce(function (l, f) { return l.concat('400 20px ' + f[2], '700 20px ' + f[2], 'italic 400 20px ' + f[2]); }, [])).map(function (f) { return document.fonts.load(f); })), new Promise(function (ok) { setTimeout(ok, 3000); })]).catch(function () {});
}
