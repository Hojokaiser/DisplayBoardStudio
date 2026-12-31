'use strict';
// Watching quietly: servers and numbers that staff hear about and customers never see. show.watch is a list of
// {id, type: 'servers', name, rows: [{address}]} or {id, type: 'text', name, data, op: 'below' | 'above', limit}.
// d: {show, change, dialog, toast, uid, again, phone}
function watchPart(d) {
  function list() { return d.show().watch || []; }
  function add(w) { d.change(function () { var s = d.show(); (s.watch = s.watch || []).push(Object.assign({ id: d.uid() }, w)); }); open(); }
  // What may go off the board: cards, and dishes that were typed in
  function things() {
    var out = []; d.show().slides.forEach(function (c) {
      if (isChoice(c)) return; out.push([c, 'Card “' + (c.name || c.title || 'without a name') + '”']);
      [c].concat(c.els || []).forEach(function (s) { if (s.type === 'menu' && !(s.link && s.link.on)) (s.rows || []).forEach(function (r) { if (!r.head && r.name) out.push([r, r.name]); }); });
    }); return out;
  }
  function box(w) {
    var srv = w.type === 'servers', now = h('p.soft', { role: 'status' }), hid = things(), n = hid.filter(function (t) { return t[0].unless === w.id; }).length;
    function text(o, k, label, more) { return h('label.f', null, h('span', null, label), h('input', Object.assign({ value: o[k] || '', maxlength: 200, oninput: function () { var v = this.value; d.change(function () { o[k] = v; }, k + w.id); } }, more || {}))); }
    (function look() {
      var t = watchText(w), l = live[w.id] || {}, v = w.data && w.data.last;
      now.className = t ? 'error' : 'soft'; now.textContent = t ? 'Now: ' + t : srv ? !w.rows[0].address ? 'Enter an address.' : l.checks && l.checks[w.rows[0].address.trim()] ? 'Now: ' + (l.checks[w.rows[0].address.trim()].state === 'down' ? 'no answer. It counts after one minute.' : 'working.') : 'Checking…'
        : !w.data ? 'Choose where the number comes from.' : isNaN(toNum(v && v.v)) ? 'That value is not a number.' : 'Now: ' + v.v + '.' + (l.error ? ' The link can’t be read at the moment.' : '');
      setTimeout(function () { if (now.isConnected) look(); }, 1000);
    })();
    return h('div.lanebox', null, h('div.lanetop', null, h('input', { value: w.name || '', placeholder: srv ? 'Name, like Till server' : 'Name, like Burger buns', 'aria-label': 'Name', maxlength: 60, oninput: function () { var v = this.value; d.change(function () { w.name = v; }, 'n' + w.id); } }),
        h('button.quiet', { 'aria-label': 'Stop watching', title: 'Stop watching', onclick: function () { d.change(function () { list().splice(list().indexOf(w), 1); things().forEach(function (t) { if (t[0].unless === w.id) delete t[0].unless; }); }); d.again(); open(); } }, '×')),
      srv ? text(w.rows[0], 'address', 'Address', { placeholder: 'example.com or 192.168.1.10', autocapitalize: 'off' })
        : h('div', null, h('div.buttons', null, h('button' + (w.data ? '' : '.primary'), { onclick: function () { d.connect(w, open); } }, w.data ? 'Change the link' : 'Choose the number')), h('div.two', null, h('label.f', null, h('span', null, 'Tell staff when it is'), h('select', { onchange: function () { var v = this.value; d.change(function () { w.op = v; }); } }, [['below', 'below'], ['above', 'above']].map(function (o) { return h('option', { value: o[0], selected: (w.op || 'below') === o[0] }, o[1]); }))), text(w, 'limit', 'This number', { inputmode: 'decimal' }))),
      now, h('details', null, h('summary', null, 'Quietly take off the board meanwhile' + (n ? ': ' + n : '')), h('p.soft', null, 'Customers see the other things, without a message. It comes back by itself.'), hid.map(function (t) {
        return h('label.check', null, h('input', { type: 'checkbox', checked: t[0].unless === w.id, onchange: function () { var on = this.checked; d.change(function () { if (on) t[0].unless = w.id; else delete t[0].unless; }); d.again(); } }), t[1]);
      })));
  }
  function open() {
    d.dialog('Watch quietly', h('div', null, h('p.okbox', null, 'Customers see nothing of this. Staff phones get a notification.'), list().map(box),
      h('div.buttons', null, h('button.primary', { onclick: function () { add({ type: 'servers', name: '', every: 30, rows: [{ name: '', address: '' }] }); } }, 'Watch a server or website'), h('button', { onclick: function () { add({ type: 'text', name: '', text: '', op: 'below', limit: '10' }); } }, 'Watch a number, like stock')),
      list().length ? h('p.soft', null, 'The screens do the watching. Send the board to them after a change.') : null, h('div.buttons', null, h('button', { onclick: d.phone }, 'Who gets the notifications'))));
  }
  return { open: open, list: list };
}
