'use strict';
// Electronic billboards: a board of any size in dots, files of exactly that size, and a check whether drivers can read it.
var BILL = { least: 64, most: 8000 };
// Where it stands: name, usual pixel pitch in mm (from, to), where. The pitch is the distance between two dots; in metres it is also about the nearest distance to look from.
var PLACES = {
  indoor: ['Indoors, close up', 1.5, 3, 'Malls, airports, shops and lobbies'],
  street: ['Streets and taxi ranks', 4, 6, 'Busy places, slower roads and building fronts'],
  highway: ['Highways', 8, 10, 'Large billboards and gantries beside fast roads']
};
// Real screens, from the material specifications JCDecaux South Africa publishes (jcdecauxafrica.com/media-specifications-0, read 2026-12-25).
// Name, dots across, dots down, metres across, metres down (0 = the sheet doesn't say), only still pictures, seconds for each advert, video kbit/s from, to.
var SCREENS = {
  'South Africa, beside the road': [
    ['3 × 6 m, various sites', 576, 288, 6, 3, 0, 10, 2000, 5000], ['3 × 6 m, Cape Town', 576, 288, 6, 3, 1, 30, 2000, 5000],
    ['4 × 10 m, Grosvenor Crossing and N2 Cape Town', 960, 384, 10, 4, 0, 10, 2000, 5000], ['4 × 10 m, Cape Town airport', 960, 360, 10, 4, 1, 10, 2000, 5000],
    ['4.5 × 18 m, Woodmead, N3 Bedfordview, N1 Malibongwe', 1800, 456, 18, 4.5, 1, 10, 2000, 5000], ['6 × 24 m, Atterbury and Zambezi', 2400, 600, 24, 6, 0, 10, 2000, 5000],
    ['7.5 × 5 m tall, Randburg', 480, 720, 5, 7.5, 0, 10, 2000, 5000], ['7.5 × 5 m tall, Hyde Park and Witkoppen', 480, 768, 5, 7.5, 0, 10, 2000, 5000], ['7.5 × 5 m tall, BD11, BD13 and 5660', 504, 744, 5, 7.5, 0, 10, 2000, 5000]],
  'South Africa, malls and trains': [
    ['Sandton City food court, SC149', 1920, 1152, 0, 0, 0, 10, 5000, 15000], ['Sandton City, SC154', 1920, 960, 0, 0, 0, 10, 5000, 15000], ['Sandton City upper level, SC70 and SC77', 1344, 1792, 0, 0, 0, 10, 5000, 15000],
    ['Sandton City upper level, SC78', 1344, 1536, 0, 0, 0, 10, 5000, 15000], ['Sandton City centre court, SC31', 2196, 216, 0, 0, 0, 10, 5000, 15000], ['Sandton Protea Court pillars, SC40 and SC41', 3456, 1856, 0, 0, 0, 10, 5000, 15000],
    ['Nelson Mandela Square, SC83 and SC84', 3360, 810, 0, 0, 0, 10, 5000, 15000], ['Eastgate, EG16, EG75 and EG78', 1440, 2160, 0, 0, 0, 10, 5000, 15000], ['Gateway, GAT24 and GAT47', 1920, 1080, 0, 0, 0, 10, 5000, 15000],
    ['Mall i-Vision 85 inch, all sites', 1080, 1920, 0, 0, 0, 10, 4000, 10000], ['Gautrain Sandton and airport line', 1600, 800, 0, 0, 0, 10, 2000, 5000], ['Gautrain escalators and pods', 1080, 1920, 0, 0, 0, 10, 2000, 5000]],
  'Common sizes': [['Very wide', 1400, 400], ['Wide', 1200, 600], ['Like a TV', 1920, 1080], ['Tall', 1080, 1920], ['Square', 960, 960]]
};
function billDots(metres, pitch) { return Math.round(metres * 1000 / pitch); }
// Checks one card. m: {words: how many, small (height of the smallest letters in the board's own dots), high (height of the board), dots (real height), tall (height in metres, 0 = not known), secs, still, asked (seconds the owner asks for), pale, moves, empty}
function billAdvice(m) {
  var out = [], real = Math.round(m.small * .72 * m.dots / m.high), cm = m.tall ? m.small * .72 / m.high * m.tall * 100 : 0;
  if (!m.words) out.push(['ok', 'No words, only a picture.']);
  else {
    if (real < 15) out.push(['bad', 'The smallest letters are ' + Math.max(1, real) + ' dots high. Use at least 15, or they are hard to read.']);
    if (cm) out.push(['ok', 'The smallest letters are ' + (cm < 10 ? cm.toFixed(1) : Math.round(cm)) + ' cm high.']);
    if (m.words > 7) out.push(['wait', m.words + ' words. A tip: 7 or fewer is easier to read while driving.']);
  }
  if (m.moves && m.still) out.push(['bad', 'Something moves or changes, but this screen only shows still pictures.']);
  if (m.asked && m.secs !== m.asked) out.push(['warn', 'Shows for ' + m.secs + ' seconds. This screen asks for ' + m.asked + '.']);
  if (m.pale) out.push(['warn', 'Some words hardly stand out from their background.']);
  if (m.empty) out.push(['warn', 'There is an empty picture box.']);
  return out.length ? out : [['ok', 'Looks good.']];
}
// Puts right what can be put right without asking. Gives a new card, or null if there is nothing to do.
function billFix(s, m) {
  var n = JSON.parse(JSON.stringify(s)), els = n.els || [];
  if (m.asked) n.secs = m.asked;
  if (m.still) { delete n.zoom; els.forEach(function (e) { ['enter', 'loop', 'exit', 'leave', 'till', 'steps', 'begin', 'again'].forEach(function (k) { delete e[k]; }); }); }
  if (m.empty) {
    var left = els.filter(function (e) { return e.type !== 'media' || e.media; });
    if (left.length) { // what stays takes over the room of the empty box
      var a = Math.min.apply(null, left.map(function (e) { return e.x; })), z = Math.max.apply(null, left.map(function (e) { return e.x + e.w; })), k = (100 - 2 * Math.min(a, 6) ) / (z - a), from = Math.min(a, 6);
      if (k > 1) left.forEach(function (e) { e.x = +(from + (e.x - a) * k).toFixed(2); e.w = +(e.w * k).toFixed(2); });
      n.els = els = left;
    }
  }
  if (m.pale) els.forEach(function (e) { if (e.type !== 'media' && e.type !== 'box' && !e.back) delete e.color; });
  if (m.words && m.small * .72 * m.dots / m.high < 15) els.forEach(function (e) { delete e.size; });
  return JSON.stringify(n) === JSON.stringify(s) ? null : n;
}
if (typeof module !== 'undefined') module.exports = { advice: billAdvice, fix: billFix, dots: billDots, places: PLACES, screens: SCREENS };

function billboardPart(d) {
  var kind = 'jpg';
  function cards() { return flowOrder(d.show()).filter(function (s) { return !s.hidden; }); }
  function set(w, h1, real) { d.resize(function (b) { b.bill = hard(Object.assign({ w: w, h: h1 }, real)); b.shape = h1 > w * 1.05 ? 'tall' : 'wide'; }); open(); }
  function hex(c) { var m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(c); return !m || m[4] !== undefined && +m[4] < .5 ? '' : '#' + [1, 2, 3].map(function (i) { return ('0' + (+m[i]).toString(16)).slice(-2); }).join(''); }
  // A screen for still pictures changes cards at once.
  function hard(b) { b.cut = !!b.still; return b; }
  function tallOf(b) { return b.mh || (b.pitch ? b.h * b.pitch / 1000 : 0); }
  // Draws the card out of sight and looks at its words.
  function measure(s) {
    var show = d.show(), px = baseOf(show), stage = h('div.p-stage'), b = show.bill, tall = tallOf(b), out = { words: 0, small: 1e9, high: px[1], dots: b.h, tall: tall, secs: Math.max(2, s.secs || 10), still: b.still, asked: b.secs, pale: false, moves: false };
    stage.style.cssText = 'position:fixed;left:-30000px;top:0;width:' + px[0] + 'px;height:' + px[1] + 'px;transform:none;pointer-events:none'; document.body.appendChild(stage);
    var el = bareSlide(s, show, false); stage.appendChild(el); fitSlide(el);
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, photo = !!el.querySelector('img,video');
    while ((n = walk.nextNode())) {
      var t = n.nodeValue.trim(), p = n.parentNode; if (!t || p.closest('.e-none') || !p.offsetWidth) continue;
      var c = getComputedStyle(p); out.words += t.split(/\s+/).filter(function (w) { return /[^\W_]|[^\x00-\x7f]/.test(w); }).length; out.small = Math.min(out.small, parseFloat(c.fontSize));
      if (photo) continue; // what lies behind words on a photo can't be told
      var back = '', q = p; while (!back && q && q !== stage) { back = hex(getComputedStyle(q).backgroundColor); q = q.parentNode; }
      if (back && hex(c.color) && contrast(hex(c.color), back) < 4.5 && !el.querySelector('.e-box')) out.pale = true;
    }
    stage.remove(); out.empty = (s.els || []).some(function (e) { return e.type === 'media' && !e.media; });
    out.moves = !!(s.media && VIDEO.test(s.media.file)) || !!s.zoom || (s.els || []).some(function (e) { return e.enter || e.loop || e.steps && e.steps.length || e.exit || e.leave || e.till || e.type === 'ticker' || e.type === 'clock' || e.type === 'countdown' || e.media && VIDEO.test(e.media.file); });
    return out;
  }
  // For who knows the size in metres and the pitch, or only where it stands.
  function metresForm(b, go) {
    var place = b && b.place || 'street', p = b && b.pitch || '', said = h('p.soft', { role: 'status' }), about = h('p.soft');
    function n(k, v, step) { return h('input', { type: 'number', min: step, step: step, value: v, 'aria-label': k, oninput: sums }); }
    var mw = n('Width in metres', b && b.pitch ? +(b.w * b.pitch / 1000).toFixed(2) : 6, .1), mh = n('Height in metres', b && b.pitch ? +(b.h * b.pitch / 1000).toFixed(2) : 3, .1), pp = n('Pixel pitch in millimetres', p, .1),
      where = h('select', { 'aria-label': 'Where it stands', onchange: function () { place = this.value; sums(); } }, Object.keys(PLACES).map(function (k) { return h('option', { value: k, selected: k === place }, PLACES[k][0]); }));
    function got() { var a = +mw.value, c = +mh.value, q = +pp.value; return a > 0 && c > 0 && q > 0 ? { w: billDots(a, q), h: billDots(c, q), pitch: q, place: place } : null; }
    function sums() {
      var r = got(), P = PLACES[place]; pp.placeholder = P[1] + ' to ' + P[2]; about.textContent = P[3] + '. Usually P' + P[1] + ' to P' + P[2] + (place === 'highway' ? ' or more' : '') + '.';
      said.textContent = !r ? 'Fill in all three. The owner or installer knows the pitch.' : 'That is about ' + r.w + ' × ' + r.h + ' dots. Best seen from ' + r.pitch + ' m or further away.' + (r.pitch > P[2] && place !== 'highway' ? ' This pitch is coarse for this place: people close by will see the dots.' : '');
    }
    sums();
    return h('details.metres', { open: !!(b && b.pitch) }, h('summary', null, 'I only know the size in metres'), h('label.f', null, h('span', null, 'Where it stands'), where), about,
      h('div.billsize', null, h('label', null, 'Width (m)', mw), h('span', null, '×'), h('label', null, 'Height (m)', mh), h('label', null, 'Pitch (P, in mm)', pp)), said, h('button', { onclick: function () { var r = got(); if (r) go(r); } }, 'Use this size'),
      h('p.soft', null, 'The pitch is the distance between two dots. Real screens differ a little: one of 4 × 10 m has 960 × 384 dots, another 960 × 360. Always ask the owner for the size in dots before you deliver files.'));
  }
  function open() {
    var show = d.show(), b = show.bill, w = h('input', { type: 'number', min: BILL.least, max: BILL.most, value: b ? b.w : 1400, 'aria-label': 'Width in dots' }), t = h('input', { type: 'number', min: BILL.least, max: BILL.most, value: b ? b.h : 400, 'aria-label': 'Height in dots' }), wrong = h('p.error', { role: 'alert', hidden: true });
    function use() { var x = Math.round(+w.value), y = Math.round(+t.value); if (!(x >= BILL.least && y >= BILL.least && x <= BILL.most && y <= BILL.most)) { wrong.hidden = false; wrong.textContent = 'Use sizes from ' + BILL.least + ' to ' + BILL.most + ' dots.'; return; } if (Math.max(x / y, y / x) > 12) { wrong.hidden = false; wrong.textContent = 'One side can be at most 12 times the other.'; return; } set(x, y, real && real.w === x && real.h === y ? { pitch: real.pitch, place: real.place } : b && b.w === x && b.h === y ? Object.assign({}, b) : null); }
    // Changes the cards themselves, as one of them may be open.
    function repair() { d.resize(function (x) { x.slides.forEach(function (s) { var n = seen[s.id] && billFix(s, seen[s.id]); if (!n || n === s) return; Object.keys(s).forEach(function (k) { if (!(k in n)) delete s[k]; }); Object.assign(s, n); }); }); open(); d.toast('Done. Undo takes it back.'); }
    var real = null, metres = metresForm(b, function (r) { real = r; w.value = r.w; t.value = r.h; use(); });
    var l = b ? cards() : [], seen = {}, fixes = l.filter(function (s) { return billFix(s, seen[s.id] = measure(s)); }).length, body = h('div.billb', null, h('p.soft', null, 'Ask the owner of the billboard for its size in dots (pixels), and whether pictures may move. The board then fits it exactly.'),
      h('div.billsize', null, h('label', null, 'Width', w), h('span', null, '×'), h('label', null, 'Height', t), h('button.primary', { onclick: use }, b ? 'Change the size' : 'Use this size')), wrong,
      h('label.f', null, h('span', null, 'Or choose a screen'), h('select', { onchange: function () { var p = this.value.split('|'), x = p[1] && SCREENS[p[0]][+p[1]]; if (x) set(x[1], x[2], x[6] ? { screen: x[0], mw: x[3], mh: x[4], still: !!x[5], secs: x[6], rate: [x[7], x[8]] } : null); } }, h('option', { value: '' }, 'Choose a screen'), Object.keys(SCREENS).map(function (g) { return h('optgroup', { label: g }, SCREENS[g].map(function (x, i) { return h('option', { value: g + '|' + i, selected: !!b && (b.screen === x[0] || !x[6] && !b.screen && b.w === x[1] && b.h === x[2]) }, x[0] + ' (' + x[1] + ' × ' + x[2] + ')'); })); }))),
      b && b.screen && h('p.soft', null, 'From the owner’s published sheet (JCDecaux). Sizes can change, so check with them.'),
      metres, b && h('button.quiet', { onclick: function () { d.resize(function (s) { delete s.bill; }); open(); } }, 'Back to a normal screen'));
    if (b) {
      var out = h('div'), bar = h('progress', { max: 1, value: 0, hidden: true }), note = h('p.soft', { role: 'status' }), go = h('button.primary', { onclick: function () { make(out, bar, note, go); } }, 'Make the files');
      [h('h3', null, 'What the owner asks for'), h('div.asks', null, h('label', null, h('input', { type: 'checkbox', checked: !!b.still, onchange: function () { var v = this.checked; d.resize(function (x) { x.bill.still = v; hard(x.bill); }); open(); } }), 'Only still pictures'),
        h('label', null, 'Seconds for each advert', h('input', { type: 'number', min: 2, max: 600, value: b.secs || '', placeholder: 'Any', onchange: function () { var v = Math.round(+this.value) || 0; d.resize(function (x) { x.bill.secs = v ? Math.max(2, Math.min(600, v)) : 0; }); open(); } }))),
      h('h3', null, 'Your adverts'), fixes ? h('div.buttons', null, h('button.primary', { onclick: repair }, 'Fix it for me')) : null, l.length ? l.map(function (s) {
        var pic = h('div.billpic'), px = baseOf(show); pic.style.width = Math.min(220, 120 * px[0] / px[1]) + 'px'; pic.style.height = Math.min(120, 220 * px[1] / px[0]) + 'px';
        return h('div.billrow', { 'data-s': s.id }, pic, h('div', null, h('b', null, d.label(s)), billAdvice(seen[s.id]).map(function (a) { return statusLine(a[0], a[1]); })));
      }) : h('p.soft', null, 'Add a card first.'), h('p.soft', null, 'You are responsible for the rules for adverts where the screen stands.'),
      l.length ? [h('h3', null, 'Files for the owner of the billboard'), h('div.seg', null, [['jpg', 'Pictures (JPG)'], ['png', 'Pictures (PNG)'], ['mp4', 'Video (MP4)']].map(function (x) { return h('button' + (kind === x[0] ? '.on' : ''), { 'aria-pressed': String(kind === x[0]), onclick: function () { kind = x[0]; open(); } }, x[1]); })),
        h('p.soft', null, 'Exactly ' + b.w + ' × ' + b.h + ' dots' + (kind === 'mp4' && !b.screen ? '.' : ', one for each card.') + (kind === 'mp4' ? (b.screen ? ' Each video as long as its card, 25 pictures a second.' : ' All cards in one video, each as long as you set it.') + (b.w % 2 || b.h % 2 ? ' A video needs even sizes, so it gets one dot more.' : '') : '')), h('div.buttons', null, go), bar, note, out] : null,
      h('h3', null, 'Show it live'), h('p.soft', null, 'Connect a small PC or Android box with this app to the billboard. Send this board to it like to any screen. Then choose “Billboard” in its settings under Manage displays, and enter the same size.')].forEach(function add(x) { if (Array.isArray(x)) x.forEach(add); else if (x) body.appendChild(x); });
    }
    d.dialog('Billboard', body, true);
    if (b) [].forEach.call(body.querySelectorAll('.billrow'), function (r, i) { mount(r.firstChild, l[i], show); });
  }
  function make(out, bar, note, go) {
    var show = d.show(), b = show.bill, l = cards(), base = (show.name.replace(/[^\w \-]+/g, '').trim() || 'billboard').slice(0, 50) + ' ' + b.w + 'x' + b.h, job = { stop: false }, flat = flowFlat(Object.assign({}, show, { at: new Date() })), still = Object.assign({}, flat, { slides: flat.slides.map(function (s) { return s.when ? Object.assign({}, s, { when: undefined }) : s; }) });
    go.disabled = true; out.textContent = ''; bar.hidden = false; bar.value = 0; note.className = 'soft'; note.textContent = 'Making the files…';
    (function watch() { if (!note.isConnected) { job.stop = true; return; } setTimeout(watch, 500); })();
    function row(blob, name, view) {
      var u = URL.createObjectURL(blob); out.appendChild(h('div.vidrow', null, view ? h('img', { src: u, alt: '' }) : h('video', { src: u, controls: true, playsinline: true }), h('div', null, h('b', null, name), h('span.soft', null, blob.size > 1e6 ? (blob.size / 1e6).toFixed(1) + ' MB' : Math.ceil(blob.size / 1e3) + ' KB'), h('button', { onclick: function () { host.saveVideo(blob, name).then(function (r) { if (r === 'ok') d.toast('Saved'); else if (r === 'error') d.toast('The file could not be saved.', true); }); } }, 'Save'))));
    }
    function pictures() {
      return l.reduce(function (p, s, i) { return p.then(function () { if (job.stop) throw new Error('stop'); return d.video.picture(still, l.length ? still.slides.filter(function (x) { return x.id === s.id; })[0] : s, [b.w, b.h]).then(function (c) { return new Promise(function (ok, no) { c.toBlob(function (x) { if (!x) return no(new Error('')); row(x, base + (l.length > 1 ? ' ' + (i + 1) : '') + '.' + kind, true); bar.value = (i + 1) / l.length; ok(); }, kind === 'png' ? 'image/png' : 'image/jpeg', .95); }); }); }); }, Promise.resolve());
    }
    function film() {
      if (typeof VideoEncoder === 'undefined') throw new Error('codec'); var W = b.w + b.w % 2, H = b.h + b.h % 2;
      var sets = b.screen ? l.map(function (s) { return [s.id]; }) : [l.map(function (s) { return s.id; })], bits = Math.max(3e6, Math.min(2e7, W * H * 3)); if (b.rate) bits = Math.max(b.rate[0] * 1000, Math.min(b.rate[1] * 900, bits));
      return sets.reduce(function (p, ids, i) { return p.then(function () { return d.video.round(still, ids, still.at); }).then(function (r) { return d.video.make(still, r, { tall: [W, H], turn: 0, most: 0, bits: bits, rate: b.screen ? 25 : 30, mark: false, times: 0, sound: null }, function (f) { f = (i + f) / sets.length; bar.value = f; note.textContent = 'Making the video, ' + Math.round(f * 100) + ' %. Keep this window open.'; }, job); }).then(function (v) { row(v[0].blob, base + (sets.length > 1 ? ' ' + (i + 1) : '') + '.mp4'); }); }, Promise.resolve());
    }
    fontsReady().then(function () { return kind === 'mp4' ? film() : pictures(); }).then(function () { note.textContent = 'Ready.'; }).catch(function (e) { if (e.message === 'stop') return; note.className = 'error'; note.textContent = e.message === 'codec' ? 'This device can’t make a video of this size. Choose pictures instead.' : 'It could not be made. ' + (e.message || ''); }).then(function () { bar.hidden = true; go.disabled = false; });
  }
  // A new board with one advert to change.
  function create() {
    d.start({ id: d.uid(), name: 'Billboard', shape: 'wide', bill: { w: 1400, h: 400 }, theme: 'contrast', first: null, slides: [] }, [['text', 4, 12, 58, 48, { text: 'Fresh burgers' }], ['text', 4, 62, 58, 28, { text: 'Next exit', color: 'accent' }], ['media', 66, 0, 34, 100]]); open();
  }
  return { open: open, create: create };
}
