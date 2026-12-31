'use strict';
// Change many at once: all prices or times with a tag.
// Every price and time on these boards: {o, k, kind, tags, show, card, off: comes from a link}
function valuesOf(shows) {
  var out = [];
  shows.forEach(function (show) {
    function put(o, k, kind, tags, card, off) { if (kind === 'price' || kind === 'time') out.push({ o: o, k: k, kind: kind, tags: tags.concat(o.tags || []), show: show, card: card, off: !!off || !!o.data }); }
    function list(s, card) {
      var on = s.link && s.link.on, under = [], rows = on ? rowsOf(s) : s.rows || [];
      rows.forEach(function (r) {
        if (r.head) { under = [tagName(r.name)].filter(Boolean).concat(r.tags || []); return; }
        if (s.type === 'menu') put(r, 'price', r.kind || kindOf(r.price, true), under, card, on); else if (s.type === 'numbers') put(r, 'value', r.kind || kindOf(r.value), [], card, on);
      });
    }
    show.slides.forEach(function (c) {
      if (c.type === 'menu' || c.type === 'numbers') list(c, c);
      (c.els || []).forEach(function (e) {
        if (e.type === 'menu' || e.type === 'numbers') list(e, c);
        else if (e.type === 'text') put(e, 'text', e.is === 'price' || e.is === 'time' ? e.is : kindOf(e.text), [], c);
        else if (e.type === 'countdown' && e.daily !== false && !e.follow) put(e, 'time', 'time', [], c);
      });
    });
  });
  return out;
}
// d: {dialog, toast, change, again, shows, show}
function manyPart(d) {
  var all = false, tag = '', kind = 'price', how = 'up', unit = '%', amount = '5', round = '', skip = [];
  function given(o) { var t = []; d.shows().forEach(function (show) { show.slides.forEach(function (c) { [c].concat(c.els || []).forEach(function (s) { if (!s.rows || s.rows.indexOf(o) < 0 || o.head) return; s.rows.slice(0, s.rows.indexOf(o)).forEach(function (r) { if (r.head) t = [tagName(r.name)].filter(Boolean).concat(r.tags || []); }); }); }); }); return t; }
  function tags(l) { var n = {}; (l || valuesOf(d.shows())).forEach(function (v) { v.tags.forEach(function (t, i) { if (v.tags.indexOf(t) === i) n[t] = (n[t] || 0) + 1; }); }); return n; }
  function next(v) {
    var n = parseFloat(String(amount).replace(',', '.')); if (isNaN(n) || n < 0) return null; if (how === 'down') n = -n;
    var was = String(v.o[v.k] || ''); return kind === 'time' ? shiftTime(was, Math.round(n)) : shiftPrice(was, function (p) { return unit === '%' ? p * (1 + n / 100) : p + n; }, round);
  }
  function open() {
    skip = []; var box = h('div.many'), close = d.dialog('Change many at once', box, true), table = h('div.changes'), go = h('button.primary', { onclick: apply }), note = h('p.soft');
    function mine() { return valuesOf(all ? d.shows() : [d.show()]).filter(function (v) { return v.kind === kind; }); }
    function picked() { return mine().filter(function (v) { return !tag || v.tags.indexOf(tag) >= 0; }); }
    function seg(l, v, fn) { return h('div.seg', null, l.map(function (x) { return h('button' + (x[0] === v ? '.on' : ''), { 'aria-pressed': String(x[0] === v), onclick: function () { fn(x[0]); draw(); } }, x[1]); })); }
    function list() {
      var l = picked(), n = 0, off = l.filter(function (v) { return v.off; }).length; table.textContent = '';
      l.forEach(function (v) {
        if (v.off) return; var to = next(v), was = v.o[v.k] || '', on = skip.indexOf(v.o) < 0, same = to === null || to === was; if (on && !same) n++;
        table.appendChild(h('label.changed', null, h('input', { type: 'checkbox', checked: on, disabled: same, onchange: function () { if (this.checked) skip.splice(skip.indexOf(v.o), 1); else skip.push(v.o); list(); } }), h('span', null, h('b', null, v.o.name || v.card.title || v.card.name || 'Text'), h('small', null, (all ? v.show.name + ' · ' : '') + (v.tags.join(', ') || 'no tags'))), h('span.was', null, was), h('i', null, '→'), h('strong', null, same ? was : to)));
      });
      if (!table.firstChild) table.appendChild(h('p.soft', null, kind === 'price' ? 'No prices found here.' : 'No times found here.'));
      note.textContent = off ? off + (off === 1 ? ' value comes' : ' values come') + ' from a link and must be changed there.' : ''; go.disabled = !n; go.textContent = n ? 'Change ' + n + (kind === 'price' ? (n === 1 ? ' price' : ' prices') : n === 1 ? ' time' : ' times') : 'Nothing to change';
    }
    function draw() {
      var n = tags(mine()), names = Object.keys(n).sort(); if (tag && !n[tag]) tag = '';
      box.textContent = '';
      [seg([['price', 'Prices'], ['time', 'Times']], kind, function (v) { kind = v; amount = v === 'price' ? '5' : '15'; unit = '%'; skip = []; }), d.shows().length > 1 && seg([[false, 'This board'], [true, 'All boards']], all, function (v) { all = v; }),
        h('h3', null, 'Which ones'), h('div.tags', null, [['', 'All']].concat(names.map(function (t) { return [t, t + ' (' + n[t] + ')']; })).map(function (t) { return h('button.tag' + (tag === t[0] ? '.on' : ''), { 'aria-pressed': String(tag === t[0]), onclick: function () { tag = t[0]; draw(); } }, t[1]); })),
        h('h3', null, 'How'), h('div.how', null, seg(kind === 'price' ? [['up', 'Increase'], ['down', 'Decrease']] : [['up', 'Later'], ['down', 'Earlier']], how, function (v) { how = v; }),
          h('input', { value: amount, inputmode: 'decimal', 'aria-label': 'How much', oninput: function () { amount = this.value; list(); } }), kind === 'price' ? seg([['%', '%'], ['+', (d.show().currency || {}).sign || 'Amount']], unit, function (v) { unit = v; }) : h('span', null, 'minutes'),
          kind === 'price' && h('select', { 'aria-label': 'Round to', onchange: function () { round = this.value; list(); } }, [['', 'Do not round'], ['0.5', 'Round to 0.50'], ['1', 'Round to 1'], ['5', 'Round to 5'], ['10', 'Round to 10'], ['.99', 'End in .99']].map(function (r) { return h('option', { value: r[0], selected: round === r[0] }, r[1]); }))),
        table, note, h('div.buttons', null, go)].forEach(function (x) { if (x) box.appendChild(x); }); list();
    }
    function apply() {
      var l = picked().filter(function (v) { return !v.off && skip.indexOf(v.o) < 0; }).map(function (v) { return [v, next(v)]; }).filter(function (x) { return x[1] !== null && x[1] !== x[0].o[x[0].k]; });
      close(); d.change(function () { l.forEach(function (x) { x[0].o[x[0].k] = x[1]; }); }); d.again(); d.toast(l.length + ' changed. Undo takes it back. Send the board to update your screens.');
    }
    draw();
  }
  return { open: open, given: given, tags: function () { return Object.keys(tags()).sort(); } };
}
