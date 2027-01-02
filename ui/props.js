'use strict';
// The properties of what is chosen: type, font, size, style, times. And the timeline of a page.
var TYPES = [['Words', WHAT.map(function (w) { return ['text:' + w[0], w[1]]; })], ['Changes by itself', [['clock', 'Clock and date'], ['countdown', 'Countdown'], ['ticker', 'Moving news line']]], ['Other', [['qr', 'QR code']]]];
// d: {change, again, icon, show, schedule, toast, page, pick, track, play, open}
function propsPart(d) {
  function f(t, x) { return h('label.f', null, h('span', null, t), x); }
  function group(t, open, body) { return h('details.group', { open: open }, h('summary', null, t), body); }
  // Turns one kind of element into another and keeps its words.
  function turn(e, v) {
    var p = v.split(':'), t = p[0]; d.change(function () {
      if (t !== e.type) { delete e.data; if (t === 'countdown' && !e.time) { e.time = '17:00'; e.after = e.after || ''; } if (t === 'qr') { e.text = /^https?:/.test(e.text || '') ? e.text : 'https://example.com'; } if (t === 'text' && !e.text) e.text = 'Your words'; e.type = t; }
      if (t === 'text') become(e, p[1]);
    }); d.again();
  }
  function type(e) {
    var now = e.type === 'text' ? 'text:' + (e.is || '') : e.type, mine = TYPES.some(function (g) { return g[1].some(function (x) { return x[0] === now; }); });
    if (mine) return f('Element type', h('select', { onchange: function () { turn(e, this.value); } }, TYPES.map(function (g) { return h('optgroup', { label: g[0] }, g[1].map(function (x) { return h('option', { value: x[0], selected: x[0] === now }, x[1]); })); })));
    return f('Element type', h('select', { disabled: true }, h('option', null, ELEMENTS[e.type][0])));
  }
  // o keeps {font, size or scale, bold, italic, under, align, color}. how: 'words' (size in dots), 'part' (size in %), 'list' (font only)
  function font(o, how, colours) {
    function set(fn) { d.change(fn); d.again(); }
    function flag(k, sign, tip, on, off) { var b = h('button.sign.' + k + (on ? '.on' : ''), { title: tip, 'aria-label': tip, 'aria-pressed': String(on), onclick: function () { set(function () { if (off !== undefined && on) o[k] = off; else if (on) delete o[k]; else o[k] = true; }); } }, sign); return b; }
    var sized = how === 'words' ? 'size' : 'scale', sizes = how === 'words' ? [20, 24, 28, 32, 36, 44, 54, 66, 80, 96, 110, 130, 160, 200, 260] : [50, 70, 80, 90, 100, 110, 125, 150, 175, 200], id = 'sizes' + how;
    return h('div.fontbox', null, h('div.two', null, f('Font', h('select', { onchange: function () { var v = this.value; set(function () { if (v) o.font = v; else delete o.font; }); } }, FONTS.map(function (x) { var q = h('option', { value: x[0], selected: x[0] === (o.font || '') }, x[0] ? x[1] : 'Same as the board'); q.style.fontFamily = x[2]; return q; }))),
      how !== 'list' && f(how === 'words' ? 'Size' : 'Size in %', h('input', { type: 'number', list: id, min: how === 'words' ? 12 : 30, max: how === 'words' ? 600 : 300, value: o[sized] || '', placeholder: how === 'words' ? 'As large as fits' : '100', onchange: function () { var v = Math.round(+this.value); set(function () { if (v > 0) o[sized] = Math.max(how === 'words' ? 12 : 30, Math.min(how === 'words' ? 600 : 300, v)); else delete o[sized]; }); } })), h('datalist', { id: id }, sizes.map(function (n) { return h('option', { value: n }); }))),
      h('div.signs', null, flag('bold', 'B', 'Bold', how === 'words' ? o.bold !== false : !!o.bold, how === 'words' ? false : undefined), flag('italic', 'I', 'Italic', !!o.italic), flag('under', 'U', 'Underlined', !!o.under),
        how === 'words' && [['', 'Left'], ['center', 'Middle'], ['right', 'Right']].map(function (a) { return h('button.sign' + ((o.align || '') === a[0] ? '.on' : ''), { 'aria-pressed': String((o.align || '') === a[0]), onclick: function () { set(function () { if (a[0]) o.align = a[0]; else delete o.align; }); } }, a[1]); })), colours);
  }
  // When something shows: always, a time of day, or times of its own.
  function when(o, what) {
    var w = o.when; function time(k) { return timeField('time', w[k], k, function (v) { d.change(function () { w[k] = v; delete w.part; }); }, d.again); }
    return h('div.timing', null, h('div.seg.whens', null, d.schedule().choices(o, d.again)), w && d.schedule().dates(w, d.again), w && h('div.when', null, !(w.dates && w.from === w.to) && h('div.secs', null, 'From', time('from'), 'to', time('to')), h('div.days', null, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (n, i) {
      var l = w.days || [], all = !l.length, on = all || l.indexOf(i) >= 0; return h('button' + (on ? '.on' : ''), { 'aria-pressed': String(on), onclick: function () { d.change(function () { var x = all ? [0, 1, 2, 3, 4, 5, 6] : l; x = on ? x.filter(function (q) { return q !== i; }) : x.concat(i); w.days = x.length === 7 ? [] : x.length ? x : l; }); d.again(); } }, n);
    }))), what && h('p.soft', null, w ? 'Outside these times the screen leaves ' + what + ' out.' : ''));
  }
  function place(e) {
    var W = baseOf(d.show())[0], H = baseOf(d.show())[1];
    function n(k, t, all) { return f(t, h('input', { type: 'number', value: Math.round(e[k] / 100 * all), step: 10, onchange: function () { var v = +this.value / all * 100; if (isNaN(v)) return; d.change(function () { e[k] = Math.round((k === 'w' || k === 'h' ? Math.max(2, Math.min(100, v)) : Math.max(-20, Math.min(98, v))) * 1000) / 1000; }); d.again(); } })); }
    return h('div.four', null, n('x', 'Left', W), n('y', 'Top', H), n('w', 'Width', W), n('h', 'Height', H), f('Turned, °', h('input', { type: 'number', value: e.turned || 0, step: 5, min: -360, max: 360, onchange: function () { var v = Math.max(-360, Math.min(360, Math.round(+this.value || 0))); d.change(function () { if (v) e.turned = v; else delete e.turned; }); d.again(); } })));
  }

  // ---- The timeline: one line per element, with the seconds it is there
  function strip(box, pg, chosen) {
    var secs = Math.max(2, pg.secs || 10), step = Math.max(1, Math.ceil(secs / 12)), marks = [], top = box.scrollTop; for (var i = 0; i <= secs; i += step) marks.push(i);
    function at(n) { return n / secs * 100 + '%'; } function say(n) { return String(Math.round(n * 10) / 10); }
    box.textContent = ''; box.appendChild(h('div.srow.shead', null, h('div.sname', null, h('b', null, 'Timeline'), h('button.quiet', { onclick: d.play }, 'Play')), h('div.sbar', null, marks.map(function (n) { return h('i', { style: 'left:' + at(n) }, n + ' s'); })), h('div.swhen', null, 'Time of day')));
    pg.els.slice().reverse().forEach(function (e) {
      var from = Math.min(+e.wait || 0, secs - .5), to = Math.min(+e.till || secs, secs), bar = h('div.life', { tabindex: 0, 'aria-label': 'From second ' + say(from) + ' to ' + say(to) }, h('i.l'), h('span'), h('i.r')), line = h('div.sbar', null, bar, d.marks && d.marks(e, secs));
      function put() { bar.style.left = at(from); bar.style.width = at(to - from); bar.children[1].textContent = from <= 0 && to >= secs ? 'the whole time' : say(from) + ' to ' + say(to) + ' s'; } put();
      function store() { d.change(function () { if (from > 0) e.wait = Math.round(from * 10) / 10; else delete e.wait; if (to < secs) { e.till = Math.round(to * 10) / 10; delete e.leave; } else delete e.till; }); d.again(); }
      bar.onpointerdown = function (v) {
        if (v.button) return; v.preventDefault(); v.stopPropagation(); var x0 = v.clientX, w = line.getBoundingClientRect().width, a = from, b = to, how = v.target.className, moved = false;
        d.track(v, function (m) {
          var n = Math.round((m.clientX - x0) / w * secs * 2) / 2; if (!n && !moved) return; moved = true;
          if (how === 'l') from = Math.max(0, Math.min(b - .5, a + n)); else if (how === 'r') to = Math.min(secs, Math.max(a + .5, b + n)); else { n = Math.max(-a, Math.min(secs - b, n)); from = a + n; to = b + n; } put();
        }, function (m, c) { if (c) { from = a; to = b; put(); } else if (moved) store(); else d.pick(e.id); });
      };
      bar.onkeydown = function (v) { var n = { ArrowLeft: -.5, ArrowRight: .5 }[v.key]; if (!n) return; v.preventDefault(); if (v.shiftKey) to = Math.max(from + .5, Math.min(secs, to + n)); else from = Math.max(0, Math.min(to - .5, from + n)); store(); };
      var due = h('button.swhen' + (e.when ? '.set' : ''), { title: 'Show it only at set times', onclick: function () { d.pick(e.id); d.open('when'); } }, e.when ? d.schedule().text(e.when) : 'Always');
      box.appendChild(h('div.srow' + (e.id === chosen ? '.on' : ''), null, h('button.sname', { onclick: function () { d.pick(e.id); } }, e.type === 'text' ? (e.text || 'Words').split('\n')[0] : ELEMENTS[e.type][0]), line, due));
    });
    if (!pg.els.length) box.appendChild(h('p.soft', null, 'Add a block, and set here when it comes and goes.')); box.scrollTop = top;
  }
  return { type: type, font: font, when: when, place: place, strip: strip, group: group };
}
// A list card as a page on which everything can be moved.
function asPage(s, show, uid) {
  var els = [], photo = s.type === 'menu' && s.photo, wide = show.shape === 'wide', W = photo && wide ? 52 : 92, y = 5;
  function put(type, x, y1, w, hh, more) { els.push(Object.assign({ id: uid(), type: type, x: x, y: y1, w: w, h: hh }, more)); }
  if (photo) put('media', wide ? 60 : 0, wide ? 0 : 70, wide ? 40 : 100, wide ? 100 : 30, { media: s.photo });
  if (s.title) { put('text', 4, y, W, 12, Object.assign({ text: s.title, is: 'header', size: 104, bold: true }, s.ts)); y += 13; }
  if (s.sub) { put('text', 4, y, W, 7, { text: s.sub, is: 'words', size: 42, bold: false }); y += 8; }
  y += 2; var end = photo && !wide ? 68 : 95, cols = s.type === 'menu' && !(s.link && s.link.on) ? menuCols(s, !wide) : [s.rows || []], w = (W - 4 * (cols.length - 1)) / cols.length;
  cols.forEach(function (c, i) { var m = { rows: c.map(function (r) { r = Object.assign({}, r); delete r.col; return r; }) }; ['link', 'pc', 'every', 'font'].forEach(function (k) { if (s[k] !== undefined) m[k] = s[k]; }); put(s.type, 4 + i * (w + 4), y, w, end - y, m); });
  ['rows', 'title', 'sub', 'photo', 'columns', 'link', 'pc', 'every', 'ts', 'font'].forEach(function (k) { delete s[k]; }); s.type = 'page'; s.els = els; return s;
}
