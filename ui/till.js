'use strict';
// Prices from the shop's till: a price file, or a system that a JSON file describes (ui/till-*.json; more can be added later).
// The till's keys stay with the program (src/till.rs).
// state.till = {kind: 'file', 'link' or the system's id, url, map, org, rules: {category: {how: 'auto' | 'ask' | 'time' | 'never', at: '06:00', done: day}}, no: {item: price refused}, due: {screen: print}, at}
// A line of a menu that follows an item has its id in tillId.
var TILLCOLS = [['name', 'Item', /name|item|product|title|desc/i], ['price', 'Price', /price|sell|retail|rate|amount/i], ['cat', 'Category', /cat|group|depart|section/i], ['id', 'Code', /sku|code|plu|barcode|^id$/i]];

function priceNum(t) { t = String(t || ''); var x = amounts(t)[0], m = x ? t.slice(x[0], x[1]) : (t.match(/\d(?:[\d.,]*\d)?/) || [''])[0]; return m ? toNum(THOUSANDS.test(m) ? m.replace(/\./g, '') : m) : NaN; }
// "1.250" is mostly one thousand two hundred and fifty, but one and a quarter where money has three decimals. What the till says, n, tells which. Gives that number, or 0.
function threeOf(t, n) { var m = /(?:^|[^\d.,])([1-9]\d{0,2})[.,](\d{3})(?![\d.,])/.exec(String(t || '')), v = m ? +(m[1] + '.' + m[2]) : 0; return v && n > 0 && Math.abs(Math.log(v / n)) < Math.abs(Math.log(v * 1000 / n)) ? v : 0; }
function priceText(was, n) { return isNaN(priceNum(was)) ? n.toFixed(2) : threeOf(was, n) ? was.replace(/\d+([.,])\d{3}/, function (x, p) { return n.toFixed(3).replace('.', p); }) : shiftPrice(was, function () { return n; }, '', true); }
// The day on which something for this time of day was last due.
function tillDay(at, now) { var c = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2); return dayKey(c >= at ? now : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)); }
function tillKey(s) { return String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ''); }
// How well a column's name fits the price that customers pay; 0: not at all.
function sellRank(x) {
  if (/cost|purchase|supply|wholesale|buy|compare|margin|discount/i.test(x) || (/tax|vat|gst/i.test(x) && !/pric|sell|retail/i.test(x))) return 0;
  return (/sell|retail/i.test(x) ? 6 : /pric/i.test(x) ? 4 : /rate|amount/i.test(x) ? 2 : 0) + (/incl/i.test(x) ? 1 : /excl/i.test(x) ? -1 : 0);
}
function tillGuess(cols) {
  var used = {}, m = {}; [1, 3, 2, 0].forEach(function (i) {
    var f = TILLCOLS[i], l = cols.filter(function (x) { return !used[x] && f[2].test(x) && (i !== 1 || sellRank(x) > 0); }), c = i === 1 ? l.slice().sort(function (a, b) { return sellRank(b) - sellRank(a) || l.indexOf(a) - l.indexOf(b); })[0] : l[0]; if (c) { m[f[0]] = c; used[c] = 1; }
  }); return m;
}
// Items are {id, name, cat, price}. A code or name that comes twice can't be told apart, so only the first counts.
function tillRows(table, m) {
  var seen = {}; return table.rows.map(function (r) { return { id: String(r[m.id] || r[m.name] || ''), name: r[m.name] || '', cat: r[m.cat] || '', price: priceNum(r[m.price]) }; }).filter(function (x) { var k = '=' + x.id; if (!x.name || !x.id || isNaN(x.price) || seen[k]) return false; return seen[k] = true; });
}
// What a system's file says about its answers: "a.0.b" is a place in them.
function tillAt(o, path) { return String(path || '').split('.').reduce(function (x, k) { return x === null || x === undefined ? undefined : x[k]; }, o); }
// The items of an answer. cats: names by category id; own: names by item id.
function tillItems(sys, list, cats, own) {
  var f = sys.item, out = [], seen = {}; list.forEach(function (p) { (sys.each ? tillAt(p, sys.each) || [] : [p]).forEach(function (v) {
    function at(path) { var x = v === p ? undefined : tillAt(v, path); return x === undefined || x === null ? tillAt(p, path) : x; }
    var n = f.price.map(at).map(function (x) { return typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x) : NaN; }).filter(function (x) { return isFinite(x); })[0], id = at(f.id);
    if (n === undefined || id === undefined || id === null || seen['=' + id] || (f.gone && at(f.gone)) || Object.keys(f.off || {}).some(function (k) { return at(k) === f.off[k]; })) return; seen['=' + id] = 1;
    out.push({ id: String(id), name: f.name.map(at).filter(Boolean).join(' '), cat: String((f.cat && at(f.cat)) || cats[at(f.catId)] || own[id] || ''), price: f.cents ? n / 100 : n });
  }); }); return out;
}
// Whether this page can use a system's file: a wrong one must not stop the others.
function tillGood(s) { return !!s && s.api === 1 && typeof s.name === 'string' && Array.isArray(s.fields) && !!s.items && !!s.items.path && !!s.items.list && !!s.item && !!s.item.id && Array.isArray(s.item.name) && Array.isArray(s.item.price); }
// Every line of a menu whose price is typed here: {row, owner, show}
function tillLines(shows) {
  var l = []; shows.forEach(function (show) { show.slides.forEach(function (c) { [c].concat(c.els || []).forEach(function (s) { if (s.type === 'menu' && !(s.link && s.link.on)) (s.rows || []).forEach(function (r) { if (!r.head && r.name) l.push({ row: r, owner: s, show: show }); }); }); }); }); return l;
}
// What the till's prices mean now: go may change by itself, ask waits for a yes, later waits for its time.
function tillPlan(t, lines, items, now) {
  var by = {}, out = { go: [], ask: [], later: [], times: [] }, rules = t.rules || {};
  items.forEach(function (i) { by['=' + i.id] = i; });
  // Its time has come once since the last look, even if the app was closed then.
  Object.keys(rules).forEach(function (c) { var r = rules[c], due = r.how === 'time' && tillDay(r.at, now); if (due && r.done !== due && (r.done || due === dayKey(now))) out.times.push(c); });
  lines.forEach(function (l) {
    var i = l.row.tillId && by['=' + l.row.tillId], was = i ? threeOf(l.row.price, i.price) || priceNum(l.row.price) : 0, how; if (!i || Math.abs(was - i.price) < .0005) return;
    how = (rules[i.cat] || {}).how || 'ask'; if (how === 'never') return;
    var x = { row: l.row, owner: l.owner, show: l.show, item: i, from: l.row.price || '', to: priceText(l.row.price, i.price), odd: i.price <= 0 || (was > 0 && Math.abs(i.price - was) > was / 2) }; if (x.to === x.from) return; // less than the board can show
    if (how === 'time' && !x.odd && out.times.indexOf(i.cat) < 0) return out.later.push(x);
    if (how === 'ask' || x.odd) { if (!t.no || t.no[i.id] !== i.price) out.ask.push(x); } else out.go.push(x);
  }); return out;
}

// d: {state, save, change(fn), again, shown(owners), busy, dialog, toast, screens}
function tillPart(d) {
  var items = [], cols = null, cats = {}, names = {}, known = 0, all = null, error = '', timer = 0, soon = 0, waiting = [], later = [], btn, body = null, pause = 0, running = null, sending = {};
  var WHYT = { none: 'The till isn’t connected any more. Connect it again.', key: 'The till did not accept that key. Make a new one and try again.', path: 'Give the whole path of the file, for example C:\\Till\\prices.csv', ending: 'The file must be a CSV, TXT or JSON file.', file: 'That file can’t be found or opened.', big: 'That file is too big (the limit is 5 MB).', save: 'The key could not be saved. Is the disk full?', sign: 'That file isn’t signed by the makers of Display Board Studio, so it was not used.', old: 'You already have it.', app: 'It needs a newer Display Board Studio.', room: 'There isn’t enough free space.' };
  function T() { return d.state().till; }
  function ask(l) { return host.till(l).catch(function (e) { var m = e.message; throw new Error(WHYT[m] || WHY[m] || m); }); }
  function json(kind, path) { return ask(['get', kind, path]).then(JSON.parse); }
  // The systems this copy knows, by id.
  function systems() { return all ? Promise.resolve(all) : ask(['list']).then(function (t) { all = {}; JSON.parse(t).filter(tillGood).forEach(function (s) { all[s.id] = s; }); return all; }); }
  function fill(path, more) { return path.replace(/\{(\w+)\}/g, function (x, k) { return encodeURIComponent(k in more ? more[k] : T()[k] || ''); }); }
  // Every page of a list. p: {path, list, cursor} or {path, list, page, more}
  function pages(kind, p, path) {
    var out = [], n = 1; path = fill(path || p.path, {}); function url(k, v) { return path + (path.indexOf('?') < 0 ? '?' : '&') + k + '=' + encodeURIComponent(v); }
    return (function next(u) { return json(kind, u).then(function (j) { var l = tillAt(j, p.list) || [], c = p.cursor && tillAt(j, p.cursor); out = out.concat(l); if (!l.length || out.length >= 20000) return out; return c ? next(url(p.cursor, c)) : p.page && tillAt(j, p.more) ? next(url(p.page, ++n)) : out; }); })(p.page ? url(p.page, 1) : path);
  }
  function read() {
    var t = T(); if (t.kind === 'link' || t.kind === 'file') return (t.kind === 'link' ? host.fetch(dataUrl(t.url)) : ask(['get', 'file'])).then(function (x) {
      var g = parseTable(x); cols = g.cols; if (!t.map) t.map = tillGuess(cols); return tillRows(g, t.map);
    });
    return systems().then(function (a) {
      var s = a[t.kind], f = s && s.first; if (!s) throw new Error('This copy of the app doesn’t know that till system. Disconnect it and choose again.');
      return (!f || t[f.as] ? Promise.resolve() : json(t.kind, f.path).then(function (j) { var l = tillAt(j, f.list) || [], one = l.filter(function (x) { return tillAt(x, f.want); })[0] || l[0]; if (!one) throw new Error('No business was found in that account.'); t[f.as] = String(tillAt(one, f.take)); }))
        .then(function () { return pages(t.kind, s.items); }).then(function (l) { return categories(s, l).then(function () { return tillItems(s, l, names, cats); }); });
    });
  }
  // The names of categories, at most once an hour: some systems limit questions per day. Some must be asked per category.
  function categories(s, l) {
    var c = s.cats, t = T(), i = s.item; if (!c || Date.now() - known < 3600000 || !l.length || (i.cat && l.some(function (x) { return tillAt(x, i.cat); }))) return Promise.resolve(); known = Date.now();
    return pages(t.kind, c).then(function (m) {
      names = {}; m.forEach(function (x) { names[tillAt(x, c.id)] = tillAt(x, c.name); }); if (!c.each) return; var found = {};
      return m.slice(0, 40).reduce(function (p, x) { return p.then(function () { return pages(t.kind, s.items, fill(c.each, { id: tillAt(x, c.id) })); }).then(function (o) { o.forEach(function (y) { found[tillAt(y, i.id)] = tillAt(x, c.name); }); }); }, Promise.resolve()).then(function () { cats = found; });
    }).catch(function () { known = Date.now() - 3000000; }); // tried again in ten minutes
  }
  function every() { var s = all && all[T().kind], n = Math.max(1, Math.ceil(items.length / 200)); return s ? Math.max(30, +s.secs || 60) * 1000 * n : 60000; }
  // One look at the till. There is only ever one timer and one look at a time.
  function look() {
    clearTimeout(timer); timer = 0; var t = T(); if (!t || !t.kind || d.busy() === 'away') return Promise.resolve(); if (running) return running;
    return running = read().then(function (l) { if (T() !== t) return; items = l; error = l.length ? '' : 'No items with a price were found there.'; t.at = Date.now(); pause = 0; use(); }).catch(function (e) { error = e.message; pause = Math.min(900000, (pause || 60000) * 2); }).then(function () { running = null; draw(); plan1(pause || every()); });
  }
  function plan1(ms) { clearTimeout(timer); if (T() && T().kind) timer = setTimeout(look, ms); }
  function use() {
    clearTimeout(soon); soon = 0; var b = d.busy(), t = T(); if (!t || b === 'away') return; if (b) { soon = setTimeout(use, 5000); return; }
    var p = tillPlan(t, tillLines(d.state().shows), items, new Date()); waiting = p.ask; later = p.later;
    p.times.forEach(function (c) { t.rules[c].done = tillDay(t.rules[c].at, new Date()); });
    if (p.go.length) put(p.go); else if (p.times.length) d.save(); resend(); flag();
  }
  // Changes the prices, and sends the board again to screens that had the newest version.
  function put(l, asked) {
    var t = T(), shows = [], before = {}; l.forEach(function (x) { if (shows.indexOf(x.show) < 0) shows.push(x.show); }); t.due = t.due || {};
    shows.forEach(function (s) { before[s.id] = d.screens.having(s).concat(Object.keys(t.due).filter(function (id) { return t.due[id] === s.id + d.screens.print(s); })); });
    function write() { l.forEach(function (x) { x.row.price = x.to; }); } if (asked) d.change(write); else write();
    shows.forEach(function (s) { before[s.id].forEach(function (id) { t.due[id] = s.id + d.screens.print(s); }); }); d.save(); d.shown(l.map(function (x) { return x.owner; }));
  }
  function resend() {
    var t = T(); Object.keys(t.due || {}).forEach(function (id) {
      var s = d.state().shows.filter(function (b) { return t.due[id] === b.id + d.screens.print(b); })[0]; if (!s) { delete t.due[id]; return; } // changed by hand since: that is sent by hand
      if (sending[id]) return; sending[id] = true; var was = t.due[id];
      d.screens.send(id, s).then(function (r) {
        delete sending[id]; if (T() !== t || !t.due[id] || (r !== 'ok' && r !== 'gone')) return; // gone: someone forgot that screen
        if (t.due[id] === was || r === 'gone') { delete t.due[id]; d.save(); draw(); } else resend(); // prices changed again meanwhile
      });
    });
  }
  function flag() { if (btn) { btn.lastChild.textContent = 'Till' + (waiting.length ? ' (' + waiting.length + ')' : ''); btn.classList.toggle('danger', !!error); } }

  // ---- The window
  function open() { body = h('div.till'); d.dialog('Prices from your till', body, true); draw(true); if (T() && T().kind && !items.length) look(); }
  function draw(force) {
    flag(); if (!body || !body.isConnected && !force) { body = null; return; }
    if (!force && body.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return; // someone is choosing
    var t = T(), top = body.parentNode ? body.parentNode.scrollTop : 0; body.textContent = ''; (t && t.kind ? shown() : choose()).forEach(function (x) { if (x) body.appendChild(x); }); if (body.parentNode) body.parentNode.scrollTop = top;
  }
  function connect(kind, more, first, note, b) {
    note.className = 'soft'; note.textContent = 'Connecting…'; b.disabled = true; var old = d.state().till;
    return first.then(function () { d.state().till = Object.assign({ kind: kind, rules: {}, no: {} }, more); items = []; cols = null; cats = {}; names = {}; known = 0; error = ''; return running || null; }).then(read).then(function (l) {
      if (!l.length && !cols) throw new Error('It is connected, but no items with a price were found.'); items = l; T().at = Date.now(); d.save(); use(); draw(true); plan1(every());
    }).catch(function (e) { d.state().till = old; note.className = 'error'; note.textContent = e.message; b.disabled = false; });
  }
  function form(kind, fields, words, go) {
    var note = h('p', { role: 'status' }), b = h('button.primary', { type: 'submit' }, 'Connect'), inputs = fields.map(function (f) { return f[2] ? h('select', { 'aria-label': f[1] }, f[2].map(function (o) { return h('option', { value: o[0] }, o[1]); })) : h('input', { type: f[0] === 'secret' ? 'password' : 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': f[1], placeholder: f[3] || '' }); });
    return h('details.tillway', null, h('summary', null, kind), words, h('form', { onsubmit: function (e) { e.preventDefault(); var v = inputs.map(function (i) { return i.value.trim(); }); if (v.some(function (x) { return !x; })) { note.className = 'error'; note.textContent = 'Fill in every field.'; return; } go(v, note, b); } }, inputs.map(function (i, n) { return h('label.f', null, h('span', null, fields[n][1]), i); }), b, note));
  }
  function system(s) {
    var help = h('div', null, h('ol', null, (s.help || []).map(function (t) { return h('li', null, String(t)); })), /^https:\/\//.test(s.link || '') && h('p', null, h('a', { href: s.link, target: '_blank', rel: 'noopener' }, s.link)), s.copy && h('p', null, 'Scope: ', h('code', null, s.copy)), h('p.soft', null, 'What you type here stays on this device.'));
    return form(s.name, s.fields.map(function (f) { return [f.secret ? 'secret' : 'text', f.name, f.choose && Object.keys(f.choose).map(function (k) { return [k, f.choose[k]]; }), f.example]; }), help, function (v, n, b) { connect(s.id, {}, ask(['set', s.id].concat(s.fields.map(function (f, i) { return f.id + '=' + v[i]; }))), n, b); });
  }
  // Systems that came out later: one small signed JSON file each, from the same place as the app's updates.
  function more(have) {
    var box = h('div'), note = h('p.soft', { role: 'status' });
    function get(n) { note.textContent = 'Getting it…'; note.className = 'soft'; d.updates.till(n).then(function () { all = null; draw(true); d.toast(n.name + ' added'); }, function (e) { note.className = 'error'; note.textContent = WHYT[e.message] || e.message; }); }
    box.appendChild(h('div.buttons', null, h('button', { onclick: function () {
      note.textContent = 'Looking…'; note.className = 'soft'; d.updates.tills().then(function (l) {
        l = l.filter(function (n) { return !have[n.id]; }); note.textContent = l.length ? '' : 'There are no other till systems yet.';
        [].slice.call(box.querySelectorAll('.partline')).forEach(function (x) { x.remove(); }); l.forEach(function (n) { box.appendChild(h('div.partline', null, h('b', null, n.name), h('button', { onclick: function () { get(n); } }, 'Add'))); });
      }, function (e) { note.className = 'error'; note.textContent = 'More systems can’t be looked up right now. ' + e.message; });
    } }, 'Look for more till systems'), h('button.quiet', { onclick: function () { host.pickPart('.till').then(function (l) { if (l.length) return l[0].text().then(function (t) { return ask(['add', t]); }).then(function () { all = null; draw(true); d.toast('Added'); }); }).catch(function (e) { note.className = 'error'; note.textContent = e.message; }); } }, 'Use a file'))); box.appendChild(note); return box;
  }
  function choose() {
    var p = function (t) { return h('p.soft', null, t); };
    var list = h('div', null, p('Looking for till systems…'));
    systems().then(function (a) {
      list.textContent = ''; Object.keys(a).map(function (k) { return a[k]; }).sort(function (x, y) { return x.name < y.name ? -1 : 1; }).forEach(function (s) { list.appendChild(system(s)); }); list.appendChild(more(a));
    }).catch(function (e) { list.textContent = e.message; });
    return [h('p', null, 'Change a price on your till and your boards follow. You choose per category what may change by itself. The app only reads: it never changes anything on the till.'), h('h3', null, 'Where do your prices come from?'),
      !host.android && form('A price file from any till', [['path', 'Where the file is', null, 'C:\\Till\\prices.csv']], p('Let the till save its price list as a CSV file, always with the same name. On Windows: hold Shift, right-click the file, choose “Copy as path” and paste it here.'), function (v, n, b) { connect('file', {}, ask(['set', 'file', v[0]]), n, b); }),
      form('A link to a price list', [['url', 'Link', null, 'https://…']], p('A Google Sheet shared with “Anyone with the link”, or any link that gives a CSV or JSON list.'), function (v, n, b) { connect('link', { url: v[0] }, Promise.resolve(), n, b); }),
      list];
  }
  function changes(l) {
    var off = [], go = h('button.primary', { onclick: function () { var y = l.filter(function (x) { return off.indexOf(x) < 0; }); put(y, true); resend(); use(); draw(true); d.again(); d.toast(y.length + (y.length === 1 ? ' price changed' : ' prices changed')); } });
    function count() { var n = l.length - off.length; go.disabled = !n; go.textContent = n ? 'Change ' + n + (n === 1 ? ' price' : ' prices') : 'Nothing chosen'; } count();
    return h('div', null, h('h3', null, 'Waiting for your OK'), h('div.changes', null, l.map(function (x) { return h('label.changed', null, h('input', { type: 'checkbox', checked: true, onchange: function () { if (this.checked) off.splice(off.indexOf(x), 1); else off.push(x); count(); } }), h('span', null, h('b', null, x.row.name), h('small', null, x.show.name + (x.item.cat ? ' · ' + x.item.cat : '') + (x.odd ? ' · Big change, please check' : ''))), h('span.was', null, x.from || '–'), h('i', null, '→'), h('strong', null, x.to)); })),
      h('div.buttons', null, go, h('button', { onclick: function () { var t = T(); t.no = t.no || {}; l.forEach(function (x) { t.no[x.item.id] = x.item.price; }); d.save(); use(); draw(true); } }, 'Keep my prices')));
  }
  function shown() {
    var t = T(), lines = tillLines(d.state().shows), now = tillPlan(t, lines, items, new Date()); waiting = now.ask; later = now.later; flag();
    var by = {}, labels = {}, names = {}, used = {}, all = [], due = Object.keys(t.due || {}).length;
    items.forEach(function (i) { var n = i.name + (i.cat ? ' (' + i.cat + ')' : ''); if (labels[n]) n += ' #' + i.id; labels[n] = i; names['=' + i.id] = n; by['=' + i.id] = i; if (!used['=' + i.cat]) { used['=' + i.cat] = 1; all.push(i.cat); } }); all.sort();
    var linked = lines.filter(function (l) { return l.row.tillId; }).length, sure = {}; items.forEach(function (i) { var k = '=' + tillKey(i.name); sure[k] = sure[k] === undefined ? i : null; });
    var free = lines.filter(function (l) { return !l.row.tillId && sure['=' + tillKey(l.row.name)]; });
    return [h('p' + (error ? '.error' : '.good'), { role: 'status' }, error || ({ file: 'Price file', link: 'Price list' }[t.kind] || ((all || {})[t.kind] || {}).name || 'Till') + ' connected: ' + items.length + ' items' + (t.at ? ', read at ' + clock(t.at) : '')),
      due ? h('p.soft', null, due + (due === 1 ? ' screen still has' : ' screens still have') + ' old prices. The app keeps trying.') : null, waiting.length ? changes(waiting) : null, later.length ? h('p.soft', null, later.length + (later.length === 1 ? ' price waits' : ' prices wait') + ' for the time you set.') : null,
      cols && h('div.maps', null, h('h3', null, 'Which column is which?'), TILLCOLS.map(function (f) { return h('label.f', null, h('span', null, f[1]), h('select', { onchange: function () { t.map[f[0]] = this.value; d.save(); this.blur(); look().then(function () { draw(true); }); } }, h('option', { value: '', selected: !t.map[f[0]] }, '(none)'), cols.map(function (c) { return h('option', { value: c, selected: t.map[f[0]] === c }, c); }))); })),
      h('h3', null, 'Which menu item is which till item?'), h('p.soft', null, linked + ' of ' + lines.length + ' menu items follow the till. Empty the field to let one go.'),
      free.length ? h('div.buttons', null, h('button.primary', { onclick: function () { d.change(function () { free.forEach(function (l) { l.row.tillId = sure['=' + tillKey(l.row.name)].id; }); }); use(); draw(true); } }, 'Match ' + free.length + ' with the same name')) : null,
      h('datalist', { id: 'tillitems' }, Object.keys(labels).map(function (n) { return h('option', { value: n }); })),
      h('div.changes', null, lines.map(function (l) { var id = l.row.tillId; return h('label.changed.tillrow', null, h('span', null, h('b', null, l.row.name), h('small', null, l.show.name + ' · ' + (l.row.price || 'no price'))), h('input', { list: 'tillitems', 'aria-label': 'Till item for ' + l.row.name, placeholder: 'Choose', value: id ? names['=' + id] || 'No longer on the till' : '', onchange: function () { var i = labels[this.value]; if (!i && this.value) { this.value = ''; return d.toast('Choose an item from the list.', true); } d.change(function () { if (i) l.row.tillId = i.id; else delete l.row.tillId; }); use(); } })); })),
      h('h3', null, 'What may change by itself?'), h('div.changes', null, all.map(function (c) {
        var r = (t.rules || {})[c] || { how: 'ask' }, at = timeField('time', r.at || '06:00', 'Time for ' + (c || 'items without a category'), function (v) { set({ how: 'time', at: v || '06:00' }); }, function () { use(); });
        function set(n) { if (n.how === 'time') n.done = tillDay(n.at, new Date()); t.rules = t.rules || {}; t.rules[c] = n; d.save(); } // for the first time when that time comes
        at.hidden = r.how !== 'time';
        return h('div.changed.tillrow', null, h('span', null, h('b', null, c || 'No category')), h('select', { 'aria-label': 'Rule for ' + (c || 'items without a category'), onchange: function () { set(this.value === 'time' ? { how: 'time', at: '06:00' } : { how: this.value }); at.hidden = this.value !== 'time'; use(); this.blur(); draw(true); } }, [['ask', 'Ask me first'], ['auto', 'Change by itself'], ['time', 'Every day at'], ['never', 'Never change']].map(function (o) { return h('option', { value: o[0], selected: r.how === o[0] }, o[1]); })), at);
      })), h('p.soft', null, 'A price of 0, or one that jumps by more than half, always waits for your OK. Screens that had the newest board get new prices by themselves while this app is open.'),
      h('div.buttons', null, h('button', { onclick: function () { this.disabled = true; look().then(function () { draw(true); }); } }, 'Read the till now'), h('button.quiet', { onclick: function () { var k = t.kind; clearTimeout(timer); delete d.state().till; items = []; waiting = []; later = []; error = ''; d.save(); if (k !== 'link') host.till(['drop', k]).catch(function () {}); draw(true); d.toast('Disconnected. The prices on your boards stay as they are.'); } }, 'Disconnect'))];
  }
  return { open: open, renew: function () { all = null; }, start: function () { plan1(3000); }, button: function (b) { btn = b; return b; }, look: look };
}
if (typeof module !== 'undefined') module.exports = { threeOf: threeOf, tillDay: tillDay, tillKey: tillKey, priceNum: priceNum, priceText: priceText, tillGuess: tillGuess, tillRows: tillRows, tillAt: tillAt, tillItems: tillItems, tillGood: tillGood, tillLines: tillLines, tillPlan: tillPlan };
