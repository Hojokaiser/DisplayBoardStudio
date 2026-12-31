'use strict';
// Editing on the page itself: press a block twice to type in it, a small bar says what it is.
// Everything that shows words carries node.src = {o: object, k: key} (see mark() in slides.js).

// What a block of words can be. Size is in dots of a 1920 wide board; the words still shrink to fit their box.
var WHAT = [['header', 'Header', { size: 110, bold: true }], ['sub', 'Subheader', { size: 66, bold: true }], ['words', 'Text', { size: 44, bold: false }], ['small', 'Small print', { size: 28, bold: false }],
  ['price', 'Price', { size: 96, bold: true, color: 'accent' }], ['time', 'Time', { size: 80, bold: true, color: 'accent' }], ['', 'As large as fits', {}]];
var BLOCKS = [['Header', 'text', { is: 'header', text: 'Your header', w: 60, h: 14 }], ['Text', 'text', { is: 'words', text: 'Your text', w: 40, h: 14 }], ['Price', 'text', { is: 'price', text: '95.00', w: 26, h: 14 }], ['Time', 'text', { is: 'time', text: '09:00', w: 24, h: 12 }],
  ['Live number', 'text', { is: 'price', text: '–', w: 30, h: 14 }, true], ['Picture or video', 'media'], ['Menu list', 'menu'], ['Numbers', 'numbers'], ['Clock and date', 'clock'], ['Countdown', 'countdown'], ['News line', 'ticker'], ['QR code', 'qr'], ['Colour block', 'box'], ['Workload', 'workload'], ['Server check', 'servers']];
function become(o, id) { var w = WHAT.filter(function (x) { return x[0] === id; })[0]; ['is', 'size', 'bold', 'color'].forEach(function (k) { delete o[k]; }); if (id) o.is = id; Object.assign(o, w[2]); }

// d: {change, again, toast, dialog, icon, busy, track, show, tags, connect, photo, media, remove, more, add, colours}
function inlinePart(d) {
  var ed = null, last = null, ctx = null, $bar = null, pop = null;
  function attach(stage) {
    stage.addEventListener('pointerdown', function (e) {
      if (e.button || (ed && ed.n === e.target)) return;
      if (ed) finish();
      var now = Date.now(), twice = last && now - last.t < 450 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 9;
      last = twice ? null : { t: now, x: e.clientX, y: e.clientY }; if (!twice) return;
      e.stopPropagation(); e.preventDefault(); var x = e.clientX, y = e.clientY;
      d.track(e, function () {}, function (v, c) { if (!c && stage.isConnected) press(stage, x, y); });
    }, true);
  }
  function inside(n, x, y) { var r = n.getBoundingClientRect(); return r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? r.width * r.height : 0; }
  function marks(stage) { return [].filter.call(stage.querySelectorAll('.slide *'), function (n) { return n.src; }); }
  function smallest(l, x, y) { var best = null, size = 1e12; l.forEach(function (n) { var a = inside(n, x, y); if (a && a <= size) { size = a; best = n; } }); return best; }
  function press(stage, x, y) {
    var n = smallest(marks(stage), x, y), el = [].filter.call(stage.querySelectorAll('.el'), function (q) { return inside(q, x, y); }).pop(), e = el && d.element(el.getAttribute('data-id'));
    if (el && n && !el.contains(n)) n = null;
    if (!n && e && (e.type === 'text' || e.type === 'ticker')) n = marks(el)[0];
    if (n) return edit(stage, n);
    if (e && e.type === 'media') d.media(e); else if (e) d.more(true);
  }
  function edit(stage, n) {
    var o = n.src.o, k = n.src.k, own = d.owner(o);
    if (o.data && k === dataKey(o)) return d.connect(o);
    if (own && own !== o && own.link && own.link.on) return d.toast('This comes from a link. Change it there, and the board follows.');
    if (own === undefined) return d.toast('This comes from a link. Change it there, and the board follows.');
    finish();
    var cs = getComputedStyle(n), r = n.getBoundingClientRect(), b = stage.getBoundingClientRect(), z = r.width / (n.offsetWidth || r.width) || 1, long = k === 'text', tick = o.type === 'ticker', right = k === 'price';
    if (tick) r = n.parentNode.getBoundingClientRect();
    var w = Math.max(r.width + 26, right ? 110 : 150), left = right ? r.right - w + 8 : r.left - 9, size = Math.max(13, parseFloat(cs.fontSize) * z), t = document.createElement(long ? 'textarea' : 'input');
    left = Math.max(b.left, Math.min(left, b.right - w)); w = Math.min(w, b.right - left);
    t.className = 'typing'; t.value = o[k] === undefined ? '' : o[k]; t.setAttribute('aria-label', 'Type here');
    t.style.cssText = 'left:' + (left - b.left) + 'px;top:' + (r.top - b.top - 5) + 'px;width:' + w + 'px;height:' + Math.max(r.height + 10, size * 1.35 + 8) + 'px;font-size:' + size + 'px;font-weight:' + cs.fontWeight + ';text-align:' + (right ? 'right' : cs.textAlign) + ';line-height:' + (long ? 1.15 : 'normal');
    ed = { n: t, o: o, k: k, stage: stage }; d.busy(true); stage.appendChild(t); t.focus(); t.select();
    d.picked(o, own); showBar(stage);
    t.onpointerdown = function (e) { e.stopPropagation(); };
    t.oninput = function () { if (long && t.scrollHeight > t.clientHeight) t.style.height = Math.min(t.scrollHeight + 4, b.bottom - t.getBoundingClientRect().top) + 'px'; };
    t.onkeydown = function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); finish(true); }
      else if (e.key === 'Enter' && (!long || e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(); }
      else if (e.key === 'Tab') { e.preventDefault(); step(stage, e.shiftKey ? -1 : 1); }
    };
    t.onblur = function (e) { if (ed && ed.n === t && !($bar && e.relatedTarget && $bar.contains(e.relatedTarget)) && !pop) finish(); };
  }
  function step(stage, by) { // on to the next words
    var o = ed.o, k = ed.k, all = marks(stage), i = all.map(function (n) { return n.src.o === o && n.src.k === k; }).indexOf(true), to = all[i + by] && all[i + by].src; finish(); if (to) at(stage, to.o, to.k);
  }
  function at(stage, o, k) { d.now(); var n = marks(stage).filter(function (m) { return m.src.o === o && m.src.k === k; })[0]; if (n) edit(stage, n); return !!n; }
  // Ends typing. quiet: the caller draws the page itself.
  function finish(drop, quiet) {
    if (!ed) return; var e = ed, v = e.n.value; ed = null; d.busy(false); e.n.onblur = null; e.n.remove();
    var was = e.o[e.k] === undefined ? '' : String(e.o[e.k]), whole = e.k === 'text' || e.k === 'title' || e.k === 'sub' ? v.replace(/\s+$/, '') : v.trim();
    if (!drop && whole !== was) {
      if (!whole && e.k === 'name') d.toast('Press Delete in the bar to remove it.'); else d.change(function () { e.o[e.k] = whole; });
    }
    if (!quiet) d.again();
  }

  // ---- The bar above what is chosen
  // c: {stage, box: [x, y, w, h] in dots of the stage, o, kind: 'text' | 'row' | 'element', s: the list of a row}
  function bar(c) { ctx = c; if (!ed) showBar(c && c.stage); }
  function act(fn) { return function (v) { finish(false, true); closePop(); fn.call(this, v); }; }
  function btn(text, tip, fn, on) { return h('button' + (on ? '.on' : ''), { title: tip, 'aria-label': tip, 'aria-pressed': on === undefined ? undefined : String(!!on), onpointerdown: function (e) { e.preventDefault(); e.stopPropagation(); }, onclick: fn }, text); }
  function showBar(stage) {
    if ($bar) { $bar.remove(); $bar = null; } if (!pop || !ctx) closePop(); if (!ctx || !stage || !stage.isConnected || d.moreOn() || window.innerWidth <= 900) return; // the panel beside the page shows all of this
    var o = ctx.o, set = function (fn) { return act(function (v) { var x = this; d.change(function () { fn(x, v); }); d.again(); }); }, l = [], row = ctx.kind === 'row', text = ctx.kind === 'text';
    if (text) l.push(pickList(WHAT.map(function (w) { return [w[0], w[1]]; }), o.is || '', 'What is it?', set(function (x) { become(o, x.value); })));
    if (row && ctx.s.type === 'menu') l.push(pickList([['', 'Item'], ['head', 'Heading']], o.head ? 'head' : '', 'What is it?', set(function (x) { if (x.value) { o.head = true; delete o.data; } else { delete o.head; o.price = o.price || '0.00'; } })));
    if (row && ctx.s.type === 'menu' && !o.head) l.push(pickList([['', ({ price: 'Price', time: 'Time' }[kindOf(o.price, true)] || 'Words') + ' (automatic)'], ['price', 'Price'], ['time', 'Time'], ['none', 'Only words']], o.kind || '', 'What is the value on the right?', set(function (x) { if (x.value) o.kind = x.value; else delete o.kind; })));
    if (text) { l.push(btn('A−', 'Smaller', set(function () { size(o, .87); })), btn('A+', 'Larger', set(function () { size(o, 1.15); })), btn(h('b', null, 'B'), 'Bold', set(function () { o.bold = o.bold === false; }), o.bold !== false),
      btn({ center: 'Middle', right: 'Right' }[o.align] || 'Left', 'Where the words stand', set(function () { o.align = { '': 'center', center: 'right', right: '' }[o.align || '']; }))); }
    if (text || row || ['clock', 'countdown', 'ticker', 'box'].indexOf(o.type) >= 0) { var key = o.type === 'box' ? 'back' : 'color', dot = h('i.ink'); dot.style.background = paint(stage, o[key]) || paint(stage, 'ink'); l.push(btn(dot, 'Colour', act(function () { d.now(); colourPop(this, o, key); }))); }
    if (row && ctx.s.type === 'menu' && !o.head) { l.push(!o.desc && btn('+ Description', 'Add a description', act(function () { d.change(function () { o.desc = 'Description'; }); d.again(); at(stage, o, 'desc'); })), btn(o.photo ? 'Photo' : '+ Photo', 'Photo', act(function () { d.photo(o); })), btn('Sold out', 'Sold out', set(function () { o.off = !o.off; }), !!o.off)); }
    if (o.type === 'media') l.push(btn(o.media ? 'Change picture' : 'Choose a picture', 'Picture or video', act(function () { d.media(o); })));
    if (text || row) l.push(btn([d.icon('tag'), o.tags && o.tags.length ? String(o.tags.length) : ''], 'Tags', act(function () { d.now(); tagPop(this, o); })));
    if (text || (row && !o.head && (ctx.s.type === 'menu' || ctx.s.type === 'numbers'))) l.push(btn([d.icon('link'), o.data ? 'Live' : ''], 'Get it from a link or API', act(function () { d.connect(o); }), !!o.data));
    l.push(btn('More', 'All settings', act(function () { d.more(); }), d.moreOn()), btn('✕', 'Delete', act(function () { d.remove(o, row && ctx.s); })));
    $bar = h('div.fbar', { onpointerdown: function (e) { e.stopPropagation(); } }, l);
    var b = stage.parentNode, q = ctx.box; b.appendChild($bar);
    var x = stage.offsetLeft + q[0] + q[2] / 2 - $bar.offsetWidth / 2, y = stage.offsetTop + q[1] - $bar.offsetHeight - 12, low = stage.offsetTop + q[1] + q[3] + 12;
    if (y < 4) y = low + $bar.offsetHeight < b.clientHeight ? low : 4;
    $bar.style.left = Math.max(6, Math.min(x, b.clientWidth - $bar.offsetWidth - 6)) + 'px'; $bar.style.top = y + 'px';
  }
  function size(o, by) {
    var n = $bar && ctx.stage.querySelector('.el[data-id="' + o.id + '"] .s-fitbox'), now = n ? 40 * parseFloat(n.style.getPropertyValue('--k') || 1) : 60, want = Math.max(16, Math.min(480, Math.round(now * by)));
    o.size = want; if (by > 1) d.grow(o, by);
  }
  function pickList(l, v, tip, fn) { return h('select', { title: tip, 'aria-label': tip, onchange: fn }, l.map(function (x) { return h('option', { value: x[0], selected: x[0] === v }, x[1]); })); }
  function paint(stage, c) { if (!c) return ''; if (c[0] === '#') return c; var s = stage.querySelector('.slide'); return s ? getComputedStyle(s).getPropertyValue('--' + c) : ''; }
  function closePop() { if (!pop) return; document.removeEventListener('pointerdown', pop.out, true); document.removeEventListener('keydown', pop.key, true); pop.n.remove(); pop = null; }
  function open(by, body) {
    closePop(); var r = (by && by.isConnected ? by : $bar).getBoundingClientRect(), n = h('div.pop', null, body); document.body.appendChild(n);
    n.style.left = Math.max(6, Math.min(r.left, window.innerWidth - n.offsetWidth - 6)) + 'px'; n.style.top = Math.max(6, r.bottom + 8 + n.offsetHeight > window.innerHeight ? r.top - n.offsetHeight - 8 : r.bottom + 8) + 'px';
    pop = { n: n, out: function (e) { if (!n.contains(e.target)) closePop(); }, key: function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); } } }; document.addEventListener('pointerdown', pop.out, true); document.addEventListener('keydown', pop.key, true);
  }
  function colourPop(by, o, k) {
    var st = ctx.stage; function use(c) { closePop(); d.change(function () { if (c) o[k] = c; else delete o[k]; }); d.again(); }
    open(by, h('div.dots', null, [['', 'Normal'], ['accent', 'Accent'], ['ink', 'Words'], ['bg', 'Page colour'], ['#ffffff', 'White'], ['#14181f', 'Black'], ['#d03b3b', 'Red'], ['#0c8a3e', 'Green'], ['#1c62c4', 'Blue'], ['#f28c28', 'Orange']].map(function (c) {
      var b = h('button.dot' + ((o[k] || '') === c[0] ? '.on' : '') + (c[0] ? '' : '.none'), { title: c[1], 'aria-label': c[1], onclick: function () { use(c[0]); } }); b.style.background = c[0] ? paint(st, c[0]) : ''; return b;
    }), h('input', { type: 'color', title: 'Any colour', 'aria-label': 'Any colour', value: o[k] && o[k][0] === '#' ? o[k] : '#1c62c4', onchange: function () { use(this.value); } })));
  }
  // The same choice of tags, for the panel.
  function tagBox(o) {
    var box = h('div.tags'), given = d.given(o), input = h('input', { placeholder: 'Add a tag, like food', 'aria-label': 'Add a tag', maxlength: 30, list: 'alltags' });
    function draw() {
      box.textContent = ''; given.forEach(function (t) { box.appendChild(h('span.tag.given', { title: 'From its heading' }, t)); });
      (o.tags || []).forEach(function (t) { box.appendChild(h('span.tag', null, t, h('button', { 'aria-label': 'Remove ' + t, onclick: function () { d.change(function () { o.tags = o.tags.filter(function (x) { return x !== t; }); if (!o.tags.length) delete o.tags; }); draw(); } }, '×'))); });
      if (!box.firstChild) box.appendChild(h('span.soft', null, 'No tags yet'));
    }
    function add() { var t = tagName(input.value); input.value = ''; if (t && (o.tags || []).concat(given).indexOf(t) < 0) d.change(function () { o.tags = (o.tags || []).concat(t); }); draw(); input.focus(); }
    draw(); return h('div.tagbox', null, h('b', null, 'Tags'), box, h('form.linkrow', { onsubmit: function (e) { e.preventDefault(); add(); } }, input, h('button.primary', { type: 'submit' }, 'Add')), h('datalist', { id: 'alltags' }, d.tags().map(function (t) { return h('option', { value: t }); })),
      h('p.soft', null, 'With “Change many” you change everything with the same tag at once.'));
  }
  function tagPop(by, o) { open(by, tagBox(o)); pop.n.querySelector('input').focus(); }
  function blockMenu(by, use, list) { open(by, h('div.blocks', null, (list || BLOCKS).map(function (b) { return h('button', { onclick: function () { closePop(); use(b); } }, b[0]); }))); }
  return { tags: tagBox, attach: attach, bar: bar, finish: finish, at: at, blocks: blockMenu, typing: function () { return !!ed; }, close: function () { finish(false, true); closePop(); ctx = null; if ($bar) $bar.remove(); $bar = null; } };
}

// ---- One value from a link or API
var RATES = 'AUD BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR'.split(' ');
function connectDialog(o, d) {
  var x = JSON.parse(JSON.stringify(o.data || {})), key = o.data ? dataKey(o) : o.type ? 'text' : 'price' in o || !('value' in o) ? 'price' : 'value', found = null, mode = x.rate ? 'rate' : 'link', busy = false, bad = '';
  var box = h('div'), close = d.dialog('Get it from the internet', box, true); draw();
  function fetchIt() {
    if (!x.url) return; busy = true; bad = ''; found = null; draw(); var url = x.url;
    host.fetch(dataUrl(url)).then(function (t) { if (url !== x.url) return; found = valuesIn(t); if (!found.length) throw new Error('The link works, but there is no value in it.'); }).catch(function (e) { bad = e.message; }).then(function () { busy = false; if (box.isConnected) draw(); });
  }
  function hit() { return found && x.path && found.filter(function (f) { return JSON.stringify(f.path) === JSON.stringify(x.path); })[0]; }
  function setRate() { var r = x.rate; x.url = 'https://api.frankfurter.dev/v1/latest?base=' + r[0] + '&symbols=' + r[1]; x.path = ['rates', r[1]]; x.digits = '2'; x.every = 3600; fetchIt(); }
  function sel(v, l, fn, t) { return h('label.f', null, h('span', null, t), h('select', { onchange: function () { fn(this.value); } }, l.map(function (q) { return h('option', { value: q[0], selected: String(q[0]) === String(v === undefined ? '' : v) }, q[1]); }))); }
  function txt(k, t, hint) { return h('label.f', null, h('span', null, t), h('input', { value: x[k] || '', placeholder: hint, maxlength: 40, oninput: function () { x[k] = this.value; look(); } })); }
  var out; function look() { var f = hit(); if (out && f) out.textContent = dataText(Object.assign({}, x, { last: { v: f.v } })); }
  function draw() {
    var f = hit(), list = h('div.values'), money = RATES.map(function (r) { return [r, r]; });
    function fill(q) { list.textContent = ''; var l = found.filter(function (v) { return (v.label + ' ' + v.v).toLowerCase().indexOf(q.toLowerCase()) >= 0; }); l.slice(0, 60).forEach(function (v) { list.appendChild(h('button' + (f === v ? '.on' : ''), { onclick: function () { x.path = v.path; draw(); } }, h('span', null, v.label), h('b', null, v.v))); }); if (l.length > 60) list.appendChild(h('p.soft', null, 'And ' + (l.length - 60) + ' more. Search to find them.')); if (!l.length) list.appendChild(h('p.soft', null, 'Nothing found')); }
    box.textContent = ''; out = h('strong.live');
    var url = h('input', { type: 'text', inputmode: 'url', value: mode === 'link' && !x.rate ? x.url || '' : '', placeholder: 'https://…', 'aria-label': 'Link' });
    [h('div.seg', null, [['link', 'Link or API'], ['rate', 'Exchange rate']].map(function (m) { return h('button' + (mode === m[0] ? '.on' : ''), { onclick: function () { mode = m[0]; found = null; bad = ''; if (mode === 'rate') { x.rate = x.rate || ['USD', 'ZAR']; setRate(); } else { if (x.rate) { delete x.rate; x.url = ''; x.path = null; x.every = 60; } draw(); } } }, m[1]); })),
      mode === 'link' ? h('div', null, h('p.soft', null, 'Paste the address of a Google Sheet, a CSV or JSON file, or an API. Then press the value you want.'), h('form.linkrow', { onsubmit: function (e) { e.preventDefault(); if (x.url !== url.value.trim()) x.path = null; x.url = url.value.trim(); fetchIt(); } }, url, h('button.primary', { type: 'submit' }, 'Read it')))
        : h('div', null, h('div.two', null, sel(x.rate[0], money, function (v) { x.rate[0] = v; setRate(); }, 'What 1'), sel(x.rate[1], money, function (v) { x.rate[1] = v; setRate(); }, 'costs in')), h('p.soft', null, 'Rates of the European Central Bank, new once every working day, through frankfurter.dev.')),
      busy && h('p.soft', null, 'Reading…'), bad && h('p.error', null, bad),
      found && mode === 'link' && [found.length > 8 && h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search', oninput: function () { fill(this.value); } }), list],
      f && [h('p', null, 'Shows: ', out), h('div.two', null, txt('before', 'Words before', 'like R'), txt('after', 'Words after', 'like per kg')), h('div.two', null, sel(x.digits, [['', 'As it comes'], ['0', 'None'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], function (v) { x.digits = v; look(); }, 'Decimals'),
        sel(x.every || 60, [[30, 'Every 30 seconds'], [60, 'Every minute'], [300, 'Every 5 minutes'], [900, 'Every 15 minutes'], [3600, 'Every hour']], function (v) { x.every = +v; }, 'Look for a new value'))],
      h('div.buttons', null, f && h('button.primary', { onclick: function () {
        var v = f.v; close(); d.change(function () { x.key = key; x.last = { v: v, at: Date.now() }; if (!o.id) o.id = d.uid(); delete live[o.id]; o.data = x; o[key] = dataText(x); }); d.again(); d.toast('Connected. It follows the link by itself.');
      } }, 'Use this value'), o.data && h('button.danger', { onclick: function () { close(); d.change(function () { delete o.data; }); d.again(); d.toast('Not connected any more. The last value stays.'); } }, 'Disconnect')),
      mode === 'link' && h('p.soft', null, 'If the address contains a private key, everyone who gets the board file can read it.')
    ].forEach(function add(n) { if (Array.isArray(n)) n.forEach(add); else if (n) box.appendChild(n); });
    if (found && mode === 'link') fill(''); look();
  }
  if (x.url) fetchIt();
}
