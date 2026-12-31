'use strict';
// Reading lists: pasted text, CSV, Google Sheets and JSON all become {cols, rows}.
var FIELDS = {
  menu: [['name', 'Item', /name|item|dish|product|title/i], ['price', 'Price', /price|cost|amount/i],
    ['desc', 'Description', /desc|detail|ingredient|note/i], ['off', 'Sold out', /sold|out of stock/i]],
  numbers: [['name', 'Label', /name|label|metric|title|kpi|measure/i], ['value', 'Number', /value|count|total|amount|number|result/i],
    ['unit', 'Unit', /unit/i], ['warn', 'Warning at', /warn/i], ['bad', 'Problem at', /bad|crit|problem/i]],
  workload: [['name', 'Name', /name|person|team|who|agent|queue|assign/i], ['value', 'Current work', /value|open|task|count|load|active|current|ticket/i],
    ['max', 'Most they can take', /max|limit|capacity|target/i]],
  servers: [['name', 'Name', /name|label|title|server/i], ['address', 'Address', /address|url|host|ip|link/i]]
};

function splitCsv(text) {
  var best = ',', most = 0, said = /^\s*"?sep=(.)"?[ \t]*\r?\n/i.exec(text); if (said) text = text.slice(said[0].length); // Excel writes this first
  // What stands between the cells is in every line; a comma in a name isn't.
  var top = text.split(/\r?\n/, 12).filter(function (l) { return l.trim(); }).slice(0, 6);
  [',', ';', '\t'].forEach(function (d) { var n = top.map(function (l) { return l.replace(/"[^"]*"/g, '').split(d).length; }), v = Math.min.apply(null, n) * 100 + (n[0] || 0); if (v > most) { most = v; best = d; } });
  if (said) best = said[1];
  var out = [], row = [], cell = '', quoted = false;
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === best) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row); }
  return out.map(function (r) { return r.map(function (x) { return x.trim(); }); })
    .filter(function (r) { return r.some(function (x) { return x !== ''; }); });
}

function flatten(o, prefix, out) {
  Object.keys(o).forEach(function (k) {
    var v = o[k], key = prefix + k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key + '.', out);
    else if (!Array.isArray(v)) out[key] = v === null || v === undefined ? '' : String(v);
  });
  return out;
}

function findArray(o, depth) {
  if (Array.isArray(o)) return o.length && typeof o[0] === 'object' ? o : null;
  if (!o || typeof o !== 'object' || depth > 3) return null;
  var ks = Object.keys(o);
  for (var i = 0; i < ks.length; i++) { var a = findArray(o[ks[i]], depth + 1); if (a) return a; }
  return null;
}

function fromGrid(grid) {
  var cols = grid[0].map(function (c, i) { return c || 'Column ' + (i + 1); });
  cols = cols.map(function (c, i) { return cols.indexOf(c) === i ? c : c + ' ' + (i + 1); });
  return { cols: cols, rows: grid.slice(1).map(function (r) {
    var o = {}; cols.forEach(function (c, i) { o[c] = r[i] === undefined ? '' : r[i]; }); return o;
  }) };
}

function parseTable(text) {
  text = text.replace(/^\uFEFF/, '');
  var t = text.trim();
  if (!t) throw new Error('That link is empty.');
  if (/^<(!doctype|html|\?xml)/i.test(t))
    throw new Error('That link opens a web page, not a list. For Google Sheets: click Share, choose “Anyone with the link”, then copy the link again.');
  if (t[0] === '{' || t[0] === '[') {
    var j;
    try { j = JSON.parse(t); } catch (e) { throw new Error('The data at that link is damaged and can’t be read.'); }
    if (Array.isArray(j) && Array.isArray(j[0])) return fromGrid(j.map(function (r) { return r.map(String); }));
    var arr = findArray(j, 0), rows;
    if (arr) rows = arr.filter(function (x) { return x && typeof x === 'object'; }).map(function (x) { return flatten(x, '', {}); });
    else {
      var flat = flatten(Array.isArray(j) ? Object.assign({}, j) : j, '', {});
      rows = Object.keys(flat).map(function (k) { return { name: k, value: flat[k] }; });
    }
    var cols = [];
    rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
    return { cols: cols, rows: rows };
  }
  return fromGrid(splitCsv(text));
}

function guessMap(type, cols) {
  var map = {}, used = {};
  FIELDS[type].forEach(function (f) {
    var c = cols.filter(function (x) { return !used[x] && f[2].test(x); })[0];
    if (c) { map[f[0]] = c; used[c] = 1; }
  });
  FIELDS[type].slice(0, 2).forEach(function (f) { // the first two fields are always needed
    if (map[f[0]]) return;
    var c = cols.filter(function (x) { return !used[x]; })[0];
    if (c) { map[f[0]] = c; used[c] = 1; }
  });
  return map;
}

function applyMap(type, table, map) {
  return table.rows.map(function (r) {
    var o = {};
    FIELDS[type].forEach(function (f) { o[f[0]] = map[f[0]] ? (r[map[f[0]]] || '') : ''; });
    if (type === 'menu') {
      o.off = /^(yes|y|true|1|x|sold ?out)$/i.test(o.off);
      if (o.name && !o.price && !o.desc && !o.off) o.head = true;
    }
    return o;
  }).filter(function (o) { return o.name !== ''; }).slice(0, 200);
}

// A normal Google Sheets link becomes its CSV download.
function dataUrl(url) {
  url = url.trim();
  if (url && !/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
  var m = url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/);
  if (m && !/\/d\/e\/|\/pub|export\?/.test(url)) {
    var g = url.match(/[#&?]gid=(\d+)/);
    return 'https://docs.google.com/spreadsheets/d/' + m[1] + '/export?format=csv' + (g ? '&gid=' + g[1] : '');
  }
  return url;
}

// "Burger 89.90", "Burger - R89", tab-separated cells from Excel. Lines without a price are headings.
function parsePaste(type, text) {
  return text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
    var c = l.indexOf('\t') >= 0 ? l.split('\t').map(function (x) { return x.trim(); }) : null;
    if (type === 'servers') {
      if (!c) { var p = l.split(/[\s,]+/), a = p.pop(); c = [p.join(' ') || a, a]; }
      return { name: c[0], address: c[1] || c[0] };
    }
    var num = /^(.*?)[\s.:=,–-]*\s((?:(?:R|[$€£¥₹₩₪₺₽฿]|[A-Z]{2,3}\$?|kr|zł)\s?[1-9]\d{0,2}(?: \d{3})+(?:[.,]\d{1,2})?)|(?:[^\d\s.,-]{1,4}|[R$€£¥₹]\s)?-?\d[\d.,]*\s?[%€$£¥₹]?)$/;
    if (type === 'workload') {
      if (!c) { var w = l.match(/^(.*?)[\s:,–-]+(\d[\d.]*)(?:\s*(?:\/|of|,|\s)\s*(\d[\d.]*))?$/); c = w ? [w[1], w[2], w[3] || ''] : [l, '0']; }
      return { name: c[0], value: c[1] || '0', max: c[2] || '' };
    }
    if (!c) { var m = l.match(num); c = m ? [m[1].trim(), m[2].trim()] : [l]; }
    if (type === 'numbers') return { name: c[0], value: c[1] || '', unit: c[2] || '' };
    if (c.length === 1 || !c.slice(1).some(Boolean)) return { name: c[0].replace(/:$/, ''), head: true };
    var last = c.length > 2 ? c.length - 1 : 1;
    return { name: c[0], price: c[last], desc: last > 1 ? c.slice(1, last).join(' ') : '' };
  });
}

// ---- What a value is, and changing it
function tagName(t) { return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 30); }
var TIME = /(\d{1,2})[:h](\d{2})(\s?[ap]\.?m\.?)?|(\d{1,2})(\s?[ap]\.?m\.?)/gi;
// 'price', 'time' or ''. loose: it stands in a price column, so any plain number is a price.
function kindOf(t, loose) {
  t = String(t === undefined || t === null ? '' : t).trim(); if (!t) return '';
  if (/^(\d{1,2}[:h]\d{2}(\s?[ap]\.?m\.?)?|\d{1,2}\s?[ap]\.?m\.?)(\s?([-–]|to)\s?(\d{1,2}[:h]\d{2}(\s?[ap]\.?m\.?)?|\d{1,2}\s?[ap]\.?m\.?))?$/i.test(t)) return 'time';
  var sign = '(?:R|[$€£¥₹₩₪₺₽฿]|[A-Z]{2,3}\\$?|kr|zł)', m = t.match(new RegExp('^(' + sign + '\\s?)?(\\d[\\d.,\\s]*)(\\s?' + sign + ')?$')); if (/^0\d\d/.test(t)) return ''; if (!m) return loose && t !== '24/7' && amounts(t).length ? 'price' : '';
  return loose || m[1] || m[3] || /[.,]\d{2}$/.test(m[2].trim()) ? 'price' : '';
}
// The amounts of money in a price: two in "45 / 80" and "R95 – R120", the last one in "2 for 100", the first one in "R95/100 g". Gives [[from, to]].
function amounts(t) {
  t = String(t === undefined || t === null ? '' : t); var l = [], m, re = /\d{1,3}(?:[\s'’.,]\d{3})+(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)*/g, sign = '(?:R|[$€£¥₹₩₪₺₽฿]|[A-Z]{2,3}\\$?|kr|zł)', before = new RegExp(sign + '\\s?$'), after = new RegExp('^\\s?' + sign + '(?![a-z])');
  while ((m = re.exec(t))) {
    var a = m.index, b = a + m[0].length, x = { a: a, b: b, n: toNum(m[0]), sure: before.test(t.slice(0, a)) || after.test(t.slice(b)) || /[.,]\d{2}$/.test(m[0]), of: /^\s?(?:for|voor|für|pour|por|per)\s?\D{0,3}\d/i.test(t.slice(b)) };
    if (!before.test(t.slice(0, a)) && /^\s?(?:[x×%"”:]|(?:g|gr|kg|mg|ml|cl|dl|l|lt|ltr|litres?|liters?|oz|lbs?|cm|mm|m|km|inch|pcs?|pieces?|packs?|slices?|persons?|people|pax|portions?|mins?|minutes?|h|hrs?|hours?|days?|st|stk|stück)(?![a-zà-ÿ]))/i.test(t.slice(b))) continue; // how much of it, not what it costs
    if (/^0\d\d/.test(m[0])) return []; // a telephone number or the like
    l.push(x);
  }
  // "2 for 100", "R100 for 2": the one that is surely money, or else the bigger one.
  l.forEach(function (x, i) { var y = l[i + 1]; if (x.of && y) ((x.sure !== y.sure ? x.sure : x.n > y.n) ? y : x).no = true; });
  return l.filter(function (x) { return !x.no; }).map(function (x) { return [x.a, x.b]; });
}
// "1.500" as a price is one thousand five hundred, "0.500" is a half.
var THOUSANDS = /^[1-9]\d{0,2}(\.\d{3})+$/;
// Changes the amounts in a price, or only the first one, and keeps how they are written. round: '', '0.5', '1', '5', '10' or '.99'
function shiftPrice(text, fn, round, first) {
  text = String(text); var l = amounts(text), m = text.match(/\d(?:[\d.,]*\d)?/); if (!l.length && m) l = [[m.index, m.index + m[0].length]]; if (first) l = l.slice(0, 1);
  return l.length ? l.reverse().reduce(function (t, x) { var s = t !== null ? shiftAmount(t.slice(x[0], x[1]), fn, round) : null; return s === null ? null : t.slice(0, x[0]) + s + t.slice(x[1]); }, text) : null;
}
function shiftAmount(raw, fn, round) {
  var v = toNum(THOUSANDS.test(raw) ? raw.replace(/\./g, '') : raw), dec = raw.match(/[.,](\d{1,2})$/) || raw.match(/^0[.,](\d{3})$/), n = Math.max(0, fn(v)), step = parseFloat(round), least = dec && dec[1].length === 3 ? 1000 : 100; if (isNaN(v)) return null;
  if (round === '.99') n = Math.max(1, Math.ceil(Math.round(n * 100) / 100)) - .01; else if (step) n = v > 0 && n > 0 ? Math.max(step, Math.round(n / step + 1e-9) * step) : 0;
  n = Math.round(n * least + 1e-7) / least;
  var s = n.toFixed(dec ? Math.max(dec[1].length, Math.round(n * 10) !== n * 10 && Math.abs(n * 10 - Math.round(n * 10)) > 1e-6 ? 2 : 1) : n % 1 ? 2 : 0), comma = dec && dec[0][0] === ',';
  var p = s.split('.'), group = (raw.replace(/[.,]\d{1,2}$/, '').match(/[.,\s'’]/) || [''])[0]; if (raw[0] === '0') group = ''; if (group) p[0] = p[0].replace(/\B(?=(\d{3})+$)/g, group);
  return p.join(comma || group === '.' ? ',' : '.');
}
function shiftTime(text, mins) {
  var any = false, out = String(text).replace(TIME, function (all, a, b, ap, c, cp) {
    any = true; var hour = +(a || c), half = ap || cp || '', t, h2, m2; if (half) hour = hour % 12 + (/p/i.test(half) ? 12 : 0);
    t = ((hour * 60 + +(b || 0) + mins) % 1440 + 1440) % 1440; h2 = Math.floor(t / 60); m2 = ('0' + t % 60).slice(-2);
    if (half) { half = half.replace(/[ap]/i, function (x) { var y = h2 >= 12 ? 'p' : 'a'; return x < 'a' ? y.toUpperCase() : y; }); h2 = h2 % 12 || 12; return (a && a.length > 1 && a[0] === '0' && h2 < 10 ? '0' : '') + h2 + (c && m2 === '00' ? '' : ':' + m2) + half; }
    return ((a.length > 1 ? '0' : '') + h2).slice(h2 > 9 ? -2 : -a.length) + (/h/i.test(all) ? 'h' : ':') + m2;
  });
  return any ? out : null;
}

// ---- One value out of a link: o.data = {url, path, before, after, digits, every, key, last: {v, at}}
// Steps of a path: a name, a place in a list, or {k, v}: the entry whose k is v, wherever it stands.
function valuesIn(text) {
  var out = [], t = text.replace(/^\uFEFF/, '').trim(), j;
  function put(path, label, v) { if (out.length < 800) out.push({ path: path, label: label.join(' › ') || 'Value', v: String(v) }); }
  function walk(o, path, label) {
    if (o === null || o === undefined || o === '') return; if (typeof o !== 'object') return put(path, label, o);
    if (Array.isArray(o)) return o.slice(0, 200).forEach(function (x, i) {
      var k = x && typeof x === 'object' && !Array.isArray(x) && ['id', 'symbol', 'code', 'name', 'title', 'key'].filter(function (n) { return (typeof x[n] === 'string' || typeof x[n] === 'number') && o.filter(function (y) { return y && y[n] === x[n]; }).length === 1; })[0];
      walk(x, path.concat(k ? { k: k, v: x[k] } : i), label.concat(k ? String(x.name || x.title || x[k]) : String(i + 1)));
    });
    Object.keys(o).forEach(function (k) { walk(o[k], path.concat(k), label.concat(k)); });
  }
  if (/^[{[]/.test(t)) { try { j = JSON.parse(t); } catch (e) { throw new Error('The data at that link is damaged and can’t be read.'); } walk(j, [], []); return out; }
  if (/^-?[\d.,]+$/.test(t)) return [{ path: [], label: 'Value', v: t }];
  var g = parseTable(text), first = g.cols[0];
  g.rows.slice(0, 200).forEach(function (r) { var one = g.rows.filter(function (q) { return q[first] === r[first]; }).length === 1; g.cols.slice(g.cols.length > 1 ? 1 : 0).forEach(function (c) { if (r[c] !== '') put([one ? { k: first, v: r[first] } : g.rows.indexOf(r), c], [r[first] || '–', c], r[c]); }); });
  return out;
}
function valueAt(text, path) {
  var t = text.replace(/^\uFEFF/, '').trim(), o, p = path || []; if (t[0] === '<') return null; // a web page, not a value
  if (/^[{[]/.test(t)) o = JSON.parse(t); else if (!p.length) return t; else o = parseTable(text).rows;
  p.forEach(function (s) { if (o === null || o === undefined) return; o = s && typeof s === 'object' ? (Array.isArray(o) ? o.filter(function (x) { return x && x[s.k] === s.v; })[0] : undefined) : o[s]; });
  return o === null || o === undefined || typeof o === 'object' ? null : String(o);
}
function dataKey(o) { return (o.data && o.data.key) || 'text'; }
function dataText(d) { var v = d.last ? String(d.last.v) : '–', n = d.digits === undefined || d.digits === '' ? NaN : /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(v) ? parseFloat(v) : toNum(v); return (d.before || '') + (isNaN(n) ? v : n.toFixed(+d.digits)) + (d.after ? (/^[\s%°]/.test(d.after) ? '' : ' ') + d.after : ''); }

function toNum(v) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[^\d.,-]/g, '');
  if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, ''); else if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  return s === '' || s === '-' ? NaN : parseFloat(s);
}

// 'ok' | 'warn' | 'bad' | ''. If the problem limit is below the warning limit, low numbers are the problem.
function level(value, warn, bad) {
  var v = toNum(value), w = toNum(warn), b = toNum(bad);
  if (isNaN(v) || (isNaN(w) && isNaN(b))) return '';
  var low = !isNaN(w) && !isNaN(b) && b < w;
  function past(x) { return !isNaN(x) && (low ? v <= x : v >= x); }
  return past(b) ? 'bad' : past(w) ? 'warn' : 'ok';
}

// Is a slide due now? Times may run past midnight (22:00 to 02:00); that night belongs to the day it began.
function isDue(when, d) {
  if (!when) return true;
  var now = d.getHours() * 60 + d.getMinutes(), day = d.getDay();
  function mins(s) { var p = String(s || '').split(':'); return p.length > 1 ? p[0] * 60 + +p[1] : NaN; }
  var a = mins(when.from), b = mins(when.to);
  if (isNaN(a)) a = 0;
  if (isNaN(b)) b = 1440;
  var inside = a < b ? now >= a && now < b : a === b ? true : now >= a || now < b;
  if (a > b && now < b) day = (day + 6) % 7;
  if (inside && when.dates && !onDates(when.dates, a > b && now < b ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1) : d)) return false;
  return inside && (!when.days || !when.days.length || when.days.indexOf(day) >= 0);
}
// dates: {from: '2026-12-20', to: '2027-01-02', yearly}. Both days count.
function dayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function onDates(r, d) {
  var k = dayKey(d), a = r.from || '', b = r.to || '9999-12-31'; if (!r.yearly || !r.from || !r.to) return k >= a && k <= b;
  k = k.slice(5); a = a.slice(5); b = b.slice(5); return a <= b ? k >= a && k <= b : k >= a || k <= b;
}

// Everything on a board that can have times: cards, elements and rows.
function timedOf(show) { var l = []; show.slides.forEach(function (s) { [s].concat(s.els || []).forEach(function (e) { l.push(e); (e.rows || []).forEach(function (r) { l.push(r); }); }); (s.paths || []).forEach(function (p) { l.push(p); }); }); return l; }
// What of a card is there at this moment. Changes when something comes or goes.
function dueKey(s, d, away) { return timedOf({ slides: [s] }).slice(1).map(function (o) { return o.when || o.hidden || o.unless ? (o.hidden || !isDue(o.when, d) || (away && away(o)) ? '0' : '1') : ''; }).join(''); }
// Whether all that is on this card has times of its own, and none of them is now: then the card is left out.
function nothingOn(s, d, away) {
  function off(o) { return !!o.hidden || !isDue(o.when, d) || !!(away && away(o)); }
  if (!FIELDS[s.type] && s.type !== 'page' && s.type !== 'advert') return true; // from a newer version
  if (s.type === 'page') return !s.media && !!(s.els && s.els.length) && s.els.every(off);
  var l = FIELDS[s.type] && !(s.link && s.link.on) && !s.pc ? (s.rows || []).filter(function (r) { return !r.head; }) : []; return l.length > 0 && l.every(off);
}
// The times of day a board knows. Cards keep a copy of the times, so a screen needs nothing else.
function partsOf(show) {
  return show.parts || [{ id: 'morning', name: 'Breakfast', from: '06:00', to: '11:00' }, { id: 'noon', name: 'Lunch', from: '11:00', to: '16:00' }, { id: 'evening', name: 'Dinner', from: '16:00', to: '22:00' }];
}
// Times at which no card shows: [{from: minutes, to: minutes, days: [0..6]}]
function gapsOf(slides, ok) {
  var found = {}, list = [], dated = slides.some(function (s) { return s.when && s.when.dates; }), t0 = new Date();
  for (var day = 0; day < 7; day++) {
    var start = -1;
    for (var m = 0; m <= 1440; m += 5) {
      var d = dated ? new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + (day - t0.getDay() + 7) % 7, 0, m) : new Date(2023, 0, 1 + day, 0, m), on = m === 1440 || slides.some(function (s) { return !s.hidden && isDue(s.when, d) && (!ok || ok(s, d)); });
      if (!on && start < 0) start = m;
      if (on && start >= 0) { var k = start + '-' + m; if (!found[k]) list.push(found[k] = { from: start, to: m, days: [] }); found[k].days.push(day); start = -1; }
    }
  }
  return list;
}
if (typeof module !== 'undefined') module.exports = { nothingOn: nothingOn, dueKey: dueKey, timedOf: timedOf, kindOf: kindOf, shiftPrice: shiftPrice, shiftTime: shiftTime, valuesIn: valuesIn, valueAt: valueAt, dataText: dataText, gapsOf: gapsOf, parseTable: parseTable, guessMap: guessMap, applyMap: applyMap, dataUrl: dataUrl, parsePaste: parsePaste, toNum: toNum, level: level, isDue: isDue, onDates: onDates };
