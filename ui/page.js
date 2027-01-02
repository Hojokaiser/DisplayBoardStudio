'use strict';
// Pages people build themselves: elements placed freely. Places and sizes are percent of the page.
// Animations: [name, words, seconds it takes, easing, how often]
var EASE = 'cubic-bezier(.2,.8,.3,1)', SOFT = 'ease-in-out';
var ENTER = [['', 'Just there'], ['fade', 'Fade in', 1.1, 'ease'], ['left', 'From the left', .9, EASE], ['right', 'From the right', .9, EASE], ['up', 'From below', .9, EASE], ['down', 'From above', .9, EASE], ['pop', 'Pop in', .6, 'ease-out'], ['wipe', 'Wipe in', 1, SOFT], ['turn', 'Turn in', .9, EASE]];
var LOOP = [['', 'Stand still'], ['travel', 'Move to a spot'], ['pulse', 'Pulse', 1.8, SOFT, 'infinite'], ['float', 'Float', 4, SOFT, 'infinite'], ['sway', 'Sway', 3, SOFT, 'infinite'], ['shake', 'Shake', 3, SOFT, 'infinite'], ['blink', 'Blink slowly', 2.6, SOFT, 'infinite'], ['spin', 'Spin', 8, 'linear', 'infinite'], ['zoom', 'Slow zoom', 14, 'ease-out', 1]];
var EXIT = [['', 'Stays'], ['fade', 'Fade out', .8, 'ease'], ['left', 'To the left', .8, 'ease-in'], ['right', 'To the right', .8, 'ease-in'], ['up', 'Upwards', .8, 'ease-in'], ['down', 'Downwards', .8, 'ease-in'], ['pop', 'Shrink away', .5, 'ease-in'], ['wipe', 'Wipe out', .8, SOFT]];
function moveOf(list, name) { return name ? list.filter(function (m) { return m[0] === name; })[0] : null; }
// Pages from before animations came in three parts had one "move".
function modern(e) { if (e.move) { e[moveOf(LOOP, e.move) ? 'loop' : 'enter'] = e.move; delete e.move; } return e; }
// Steps, one after the other: {secs, dx, dy, turn, size, see}. Each says how the element is at its end: moved by dx, dy percent
// of the page, turned by degrees, its size and how clearly it is seen in percent. e.begin is how it is before the first.
var STILL = { dx: 0, dy: 0, turn: 0, size: 100, see: 100 };
function stepSecs(e) { return (e.steps || []).reduce(function (n, s) { return n + Math.max(.1, +s.secs || 1); }, 0); }
function stepFrames(e, px) {
  var all = stepSecs(e), t = 0;
  function at(p, s, next) { s = Object.assign({}, STILL, s); return Math.round(p * 1e4) / 100 + '%{transform:translate(' + Math.round(s.dx * px[0]) / 100 + 'px,' + Math.round(s.dy * px[1]) / 100 + 'px) rotate(' + s.turn + 'deg) scale(' + s.size / 100 + ');opacity:' + s.see / 100 + ';animation-timing-function:' + (next && next.even ? 'linear' : 'ease-in-out') + '}'; }
  return at(0, e.begin, e.steps[0]) + e.steps.map(function (s, i) { t += Math.max(.1, +s.secs || 1); return at(Math.min(1, t / all), s, e.steps[i + 1]); }).join('');
}
// The style sheet gets each chain of steps once.
var chains = {}, chainNo = 0, chainBox;
function chainName(frames) {
  if (chains[frames]) return chains[frames];
  if (!chainBox) { chainBox = document.createElement('style'); document.head.appendChild(chainBox); }
  var n = chains[frames] = 'k-' + ++chainNo; chainBox.appendChild(document.createTextNode('@keyframes ' + n + '{' + frames + '}')); return n;
}
// The animations of one element, ready for the style sheet. secs: how long its page shows.
function motion(e, secs, show) {
  var k = { slow: 2, fast: .5 }[e.pace] || 1, wait = +e.wait || 0, m = { start: wait }, i = moveOf(ENTER, e.enter), l = moveOf(LOOP, e.loop), x = moveOf(EXIT, e.exit);
  function css(name, d, ease, delay, times) { return name + ' ' + d.toFixed(2) + 's ' + ease + ' ' + delay.toFixed(2) + 's ' + (times || 1) + ' both'; }
  if (i) { m.enter = css('m-' + i[0], i[2] * k, i[3], wait); m.start += i[2] * k; }
  else if (wait) m.enter = css('m-fade', .25, 'ease', wait);
  if (!x && e.till) x = moveOf(EXIT, 'fade');
  if (e.steps && e.steps.length) {
    var all = stepSecs(e); m.steps = css(chainName(stepFrames(e, baseOf(show))), all, 'linear', m.start, e.again === 'loop' ? 'infinite' : e.again === 'back' ? 'infinite alternate' : 1);
    if (!e.again) m.start += all; // what it does by itself comes after the last step
  }
  if (e.loop === 'travel' && e.to) {
    var px = baseOf(show);
    m.dx = (e.to.x - e.x) / 100 * px[0]; m.dy = (e.to.y - e.y) / 100 * px[1];
    m.travel = css('m-travel', (+e.takes || 3) * k, SOFT, m.start, e.once ? 1 : 'infinite alternate');
  } else if (l && l[2]) m.loop = css('m-' + l[0], l[2] * k, l[3], m.start, l[4]);
  if (x) { var at = e.till ? Math.max(m.start + .1, +e.till) : e.leave ? m.start + +e.leave : Math.max(m.start + .3, secs - x[2] * k); m.exit = css('x-' + x[0], x[2] * k, x[3], at); }
  return m;
}
// Whether something on this page goes away again before the page does: then it must be drawn anew for its next round.
function leaves(s) { return s.type === 'page' && (s.els || []).some(function (e) { return e.exit || e.till || (e.steps && e.steps.length && !e.again && e.steps[e.steps.length - 1].see === 0); }); }
function two(n) { return ('0' + n).slice(-2); }
function clockText(e, now) {
  var DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var h = now.getHours(), time = e.h12 ? (h % 12 || 12) + ':' + two(now.getMinutes()) + (h < 12 ? ' am' : ' pm') : two(h) + ':' + two(now.getMinutes());
  var date = DAY[now.getDay()] + ' ' + now.getDate() + ' ' + MON[now.getMonth()];
  return e.show === 'date' ? date : e.show === 'both' ? time + '\n' + date : time;
}
// To a moment ("2026-12-31T23:59") or to a time every day ("17:00").
function countText(e, now, ends) {
  var t = ends ? nextOf(ends, now) || NaN : e.daily !== false ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), +(e.time || '17:00').slice(0, 2), +(e.time || '17:00').slice(3, 5)) : new Date(e.date || NaN);
  var s = Math.ceil((t - now) / 1000);
  if (isNaN(s)) return '–';
  if (s <= 0) return e.after || '';
  var d = Math.floor(s / 86400), r = two(Math.floor(s / 3600) % 24) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
  return d ? d + (d === 1 ? ' day ' : ' days ') + r : r;
}
function inkFor(e, base) { return !e.color ? base : e.color[0] === '#' ? e.color : 'var(--' + e.color + ')'; }

function drawElement(e, show, playing, secs) {
  modern(e);
  var tall = show.shape !== 'wide', el = h('div.el.e-' + e.type + (e.round ? '.round' : '') + (e.circle ? '.circle' : '') + (e.shadow ? '.shadow' : ''), { 'data-id': e.id }), body = h('div.e-in'), top = body;
  el.style.cssText = 'left:' + e.x + '%;top:' + e.y + '%;width:' + e.w + '%;height:' + e.h + '%';
  body.style.color = inkFor(e, 'var(--ink)'); if (fontOf(e.font)) body.style.fontFamily = fontOf(e.font); if (e.italic) body.style.fontStyle = 'italic'; if (e.type === 'ticker') { if (e.bold === false) body.style.fontWeight = 400; if (e.under) body.style.textDecoration = 'underline'; }
  if (e.back) body.style.background = e.back[0] === '#' ? e.back : 'var(--' + e.back + ')';
  if (e.back && e.type !== 'box') body.classList.add('padded');
  if (playing) {
    var m = motion(e, secs || 10, show);
    if (m.loop) { body.classList.add(e.loop === 'zoom' ? 'an-zoom' : 'an'); body.style.setProperty('--an', m.loop); }
    ['steps', 'enter', 'exit', 'travel'].forEach(function (k) { // one box around another, so that they never disturb each other
      if (!m[k]) return;
      top = h('div.an.an-' + k, null, top); top.style.setProperty('--an', m[k]);
      if (k === 'travel') { top.style.setProperty('--dx', m.dx + 'px'); top.style.setProperty('--dy', m.dy + 'px'); }
    });
  }
  if (e.turned) { top = h('div.e-turn', { style: 'transform:rotate(' + e.turned + 'deg)' }, top); }
  el.appendChild(top); fillElement(body, e, show, playing, tall);
  return el;
}
function fillElement(body, e, show, playing, tall) { return during(show, playing, function () { fillNow(body, e, show, playing, tall); }); }
function fillNow(body, e, show, playing, tall) { coin = show.currency;
  function words(t) { return h('div.e-text.s-fitbox', { 'data-max': e.size ? e.size / 40 : 12, style: 'text-align:' + (e.align || 'left') + ';font-weight:' + (e.bold === false ? 400 : 800) + (e.italic ? ';font-style:italic' : '') + (e.under ? ';text-decoration:underline' : '') }, h('span', null, t)); }
  var c;
  if (e.type === 'text') { c = words(e.text || 'Your words'); mark(c.firstChild, e, 'text'); }
  else if (e.type === 'clock') { c = words(clockText(e, new Date())); c.firstChild.tick = function (d) { return clockText(e, d); }; }
  else if (e.type === 'countdown') { var ends = e.follow ? endsOf(show, e) : null, ahead = show.at ? show.at - Date.now() : 0, left = function (d) { if (ends && !ends.length) return playing ? e.after || '' : '00:00:00'; return countText(e, new Date(+d + ahead), ends); }; c = words(left(new Date())); c.firstChild.tick = left; }
  else if (e.type === 'ticker') c = h('div.e-ticker', { 'data-speed': e.speed || 2 }, h('span', null, (e.text || 'Your news here').replace(/\s*\n\s*/g, '     •     '))), mark(c.firstChild, e, 'text');
  else if (e.type === 'media') {
    if (!e.media) c = playing ? null : h('div.e-none', null, 'Picture or video'); // an empty box is only for the person who makes the page
    else if (VIDEO.test(e.media.file)) { c = h('video', { src: 'media/' + e.media.file + (playing ? '' : '#t=0.5'), muted: true, loop: true, playsinline: true, preload: playing ? 'auto' : 'metadata' }); c.loop = true; }
    else c = seenAt(h('img', { src: 'media/' + e.media.file, alt: '' }), e.media);
    if (e.media) c.style.objectFit = e.fit || 'cover';
  } else if (e.type === 'qr') {
    var m = qrCode(e.text || 'https://example.com');
    if (!m) c = h('div.e-none', null, 'Too long for a QR code');
    else {
      var ns = 'http://www.w3.org/2000/svg', n = m.length, p = document.createElementNS(ns, 'path'), d = '';
      c = document.createElementNS(ns, 'svg'); c.setAttribute('viewBox', '-4 -4 ' + (n + 8) + ' ' + (n + 8)); c.setAttribute('shape-rendering', 'crispEdges');
      m.forEach(function (r, y) { r.forEach(function (on, x) { if (on) d += 'M' + x + ' ' + y + 'h1v1h-1z'; }); });
      p.setAttribute('d', d); c.appendChild(p);
    }
  } else if (e.type !== 'box') {
    var draw = { menu: drawMenu, numbers: drawNumbers, workload: drawWorkload, servers: drawServers }[e.type];
    c = draw ? h('div.e-list.s-fitbox', null, draw(e, tall || e.w < 60) || h('div.s-empty', null, 'Nothing here yet.')) : playing ? null : h('div.e-none', null, 'From a newer version');
  }
  body.textContent = ''; if (c) body.appendChild(c);
}
// The elements of a page for a screen of the other shape. On a tall one, things that stood side by side go under each
// other; on a wide one, the upper and the lower half go side by side. What belongs together stays together.
function otherShape(els, toTall) {
  function whole(e) { return e.w >= 95 && e.h >= 95; }
  // Places where a straight cut touches nothing. a and s are the names of the edge and the size: x and w, or y and h.
  function cuts(l, a, s) {
    var out = [];
    l.forEach(function (e) {
      var c = e[a] + e[s], before = l.filter(function (o) { return o[a] + o[s] <= c + 1; }), after = l.filter(function (o) { return o[a] >= c - 1 && before.indexOf(o) < 0; });
      if (after.length && before.length + after.length === l.length) out.push((c + Math.min.apply(null, after.map(function (o) { return o[a]; }))) / 2);
    });
    return out.sort(function (p, q) { return p - q; }).filter(function (c, i, all) { return !i || c > all[i - 1]; });
  }
  function middle(l) { return l.filter(function (c) { return c >= 20 && c <= 80; }).sort(function (p, q) { return Math.abs(p - 50) - Math.abs(q - 50); })[0]; }
  // Copies what lies in the box f = [x, y, w, h] into the box t.
  function move(l, f, t) {
    function at(p) { return { x: t[0] + (p.x - f[0]) / f[2] * t[2], y: t[1] + (p.y - f[1]) / f[3] * t[3] }; }
    return l.map(function (e) {
      var n = Object.assign({}, e, at(e), { w: e.w / f[2] * t[2], h: e.h / f[3] * t[3] }); if (e.to) n.to = at(e.to);
      if (e.steps) { var far = function (s) { return Object.assign({}, s, { dx: (s.dx || 0) / f[2] * t[2], dy: (s.dy || 0) / f[3] * t[3] }); }; n.steps = e.steps.map(far); if (e.begin) n.begin = far(e.begin); }
      // A panel or picture that filled its half from the edge fills the new place too.
      if ((e.type === 'box' || e.type === 'media') && e.w >= f[2] * .86 && e.h >= f[3] * .86 && (e.x <= 1 || e.y <= 1 || e.x + e.w >= 99 || e.y + e.h >= 99)) { n.x = t[0]; n.y = t[1]; n.w = t[2]; n.h = t[3]; }
      if (e.type === 'qr') { var k = toTall ? 9 / 16 : 16 / 9, w = Math.min(n.w, n.h / k); n.x += (n.w - w) / 2; n.y += (n.h - w * k) / 2; n.w = w; n.h = w * k; } // stays square
      return n;
    });
  }
  function side(l, a, s, c, first) { return l.filter(function (e) { return (e[a] + e[s] / 2 < c) === first; }); }
  var rest = els.filter(function (e) { return !whole(e); }), out = [], c;
  if (!toTall) {
    c = middle(cuts(rest, 'y', 'h')); if (!c) return els;
    out = move(side(rest, 'y', 'h', c, true), [0, 0, 100, c], [0, 0, 50, 100]).concat(move(side(rest, 'y', 'h', c, false), [0, c, 100, 100 - c], [50, 0, 50, 100]));
  } else {
    var parts = [], bands = middle(cuts(rest, 'x', 'w')) ? [0, 100] : [0].concat(cuts(rest, 'y', 'h'), 100), total = 0, y = 0;
    bands.slice(1).forEach(function (end, i) {
      var top = bands[i], l = rest.filter(function (e) { var m = e.y + e.h / 2; return bands.length === 2 || m >= top && m < end; }), high = end - top, cut = high >= 30 && middle(cuts(l, 'x', 'w'));
      if (cut) parts.push([side(l, 'x', 'w', cut, true), [0, top, cut, high]], [side(l, 'x', 'w', cut, false), [cut, top, 100 - cut, high]]); else parts.push([l, [0, top, 100, high]]);
    });
    parts.forEach(function (p) { total += p[1][3]; });
    parts.forEach(function (p) { var h1 = p[1][3] / total * 100; out = out.concat(move(p[0], p[1], [0, y, 100, h1])); y += h1; });
  }
  var by = {}; out.forEach(function (e) { by[e.id] = e; });
  return els.map(function (e) { return by[e.id] || e; }); // the same order: what lay on top still does
}
function drawPage(s, show, playing, el) {
  el.classList.add('page');
  if (playing) el.classList.add('moving');
  if (s.back) el.style.background = s.back[0] === '#' ? s.back : 'var(--' + s.back + ')';
  if (s.media) {
    var v = VIDEO.test(s.media.file), m = seenAt(h((v ? 'video' : 'img') + '.a-media', v ? { src: 'media/' + s.media.file + (playing ? '' : '#t=0.5'), muted: true, playsinline: true } : { src: 'media/' + s.media.file, alt: '' }), s.media);
    if (v) m.loop = true; el.appendChild(m);
  }
  (show.other ? otherShape(s.els || [], show.shape !== 'wide') : s.els || []).filter(isThere).forEach(function (e) { el.appendChild(drawElement(e, show, playing, Math.max(2, s.secs || 10))); });
}
function runTickers(el) {
  [].forEach.call(el.querySelectorAll('.e-in>.e-ticker'), function (t) {
    var i = t.firstChild, H = t.clientHeight; i.style.fontSize = H * .6 + 'px'; i.style.lineHeight = H + 'px';
    var w = i.offsetWidth, W = t.clientWidth;
    t.style.setProperty('--from', W + 'px'); t.style.setProperty('--to', -w + 'px');
    i.style.animationDuration = (W + w) / [90, 170, 280][t.getAttribute('data-speed') - 1] + 's';
  });
}
setInterval(function () {
  var now = new Date();
  [].forEach.call(document.querySelectorAll('.e-text span'), function (n) {
    if (!n.tick) return;
    var t = n.tick(now); if (n.textContent === t) return;
    var len = n.textContent.length; n.textContent = t;
    if (t.length !== len) fitBox(n.parentNode);
  });
}, 500);

// Whole pages animated with one press. Each gets an element, its place in the order and where it is.
var ANIMATE = {
  'Calm': ['Everything fades in, one after the other', function (e, i) { e.enter = 'fade'; e.wait = i * .4; }],
  'Lively': ['Things slide in from both sides', function (e, i) { e.enter = e.x + e.w / 2 < 50 ? 'left' : 'right'; e.wait = i * .25; }],
  'Playful': ['Things pop in, then float and sway', function (e, i) { e.enter = 'pop'; e.wait = i * .3; if (e.type === 'text' || e.type === 'media' || e.type === 'qr') e.loop = i % 2 ? 'sway' : 'float'; }],
  'Grand': ['Words wipe in, pictures zoom slowly', function (e, i) { e.enter = e.type === 'text' ? 'wipe' : e.type === 'media' ? 'fade' : 'up'; e.wait = i * .4; e.pace = 'slow'; if (e.type === 'media') e.loop = 'zoom'; }],
  'In and out': ['Things rise in, and leave before the next card', function (e, i) { e.enter = 'up'; e.exit = 'fade'; e.wait = i * .25; }],
  'No animation': ['Everything stands still', function () {}]
};
function animateAll(els, name) {
  els.filter(function (e) { return e.type !== 'ticker'; }).sort(function (a, b) { return (b.type === 'box') - (a.type === 'box') || a.y - b.y || a.x - b.x; }).forEach(function (e, i) {
    ['move', 'enter', 'loop', 'exit', 'wait', 'pace', 'leave', 'to', 'once', 'takes', 'steps', 'begin', 'again'].forEach(function (k) { delete e[k]; });
    ANIMATE[name][1](e, i); if (e.wait) e.wait = Math.round(e.wait * 100) / 100; else delete e.wait;
  });
}

var ELEMENTS = {
  text: ['Words', { w: 40, h: 16, text: 'Your words' }], media: ['Picture or video', { w: 34, h: 45 }], menu: ['Menu list', { w: 44, h: 60 }],
  numbers: ['Numbers', { w: 44, h: 40 }], ticker: ['Moving news line', { w: 100, h: 10, x: 0, y: 90, back: 'accent', color: 'bg', text: 'Welcome!\nFree Wi‑Fi: ask us\nOpen until 9 tonight' }],
  clock: ['Clock and date', { w: 22, h: 14, show: 'time', align: 'right' }], countdown: ['Countdown', { w: 34, h: 16, time: '17:00', after: 'Too late for today', color: 'accent' }],
  qr: ['QR code', { w: 16, h: 28.4, text: 'https://example.com' }], box: ['Colour block', { w: 40, h: 30, back: 'accent' }],
  workload: ['Workload', { w: 60, h: 45 }], servers: ['Server check', { w: 60, h: 45 }]
};
// Ready-made pages: [type, x, y, w, h, more]
var LAYOUTS = {
  'Big photo': [['media', 0, 0, 100, 100, {}], ['box', 0, 76, 100, 24, { back: 'bg', enter: 'up' }], ['text', 5, 79, 62, 11, { text: 'Our team', enter: 'fade', wait: .6 }], ['text', 5, 90, 62, 6, { text: 'A great day of team building', bold: false, color: 'soft', enter: 'fade', wait: .8 }]],
  'Photo wall': [['text', 5, 5, 90, 12, { text: 'Team building' }], ['media', 5, 21, 44, 35, { enter: 'pop' }], ['media', 51, 21, 44, 35, { enter: 'pop', wait: .3 }], ['media', 5, 60, 44, 35, { enter: 'pop', wait: .6 }], ['media', 51, 60, 44, 35, { enter: 'pop', wait: .9 }]],
  'Three dishes': [['text', 5, 6, 90, 13, { text: 'Fresh today', align: 'center' }]].concat([0, 1, 2].reduce(function (l, i) { return l.concat([['media', 5 + i * 31, 24, 28, 46, { round: true, enter: 'up', wait: i * .3 }], ['text', 5 + i * 31, 73, 28, 9, { text: ['First dish', 'Second dish', 'Third dish'][i], align: 'center' }], ['text', 5 + i * 31, 83, 28, 9, { text: '95.00', align: 'center', color: 'accent' }]]); }, [])),
  'Special offer': [['box', 0, 0, 48, 100, { back: 'accent', enter: 'left' }], ['text', 5, 14, 38, 34, { text: 'Two for one', color: 'bg', enter: 'fade', wait: .5 }], ['text', 5, 52, 38, 12, { text: 'Every Tuesday, all day', color: 'bg', bold: false, enter: 'fade', wait: .8 }],
    ['text', 5, 70, 30, 18, { text: 'Only 95.00', color: 'bg', loop: 'pulse' }], ['media', 52, 8, 43, 84, { loop: 'zoom' }]],
  'Menu with extras': [['text', 5, 6, 50, 13, { text: 'Today’s menu' }], ['clock', 73, 7, 22, 9, { show: 'time', align: 'right' }], ['menu', 5, 23, 52, 62, {}], ['media', 62, 23, 33, 60, {}], ['ticker', 0, 90, 100, 10, { text: 'Ask about today’s dessert\nWe do takeaways' }]],
  'Notice': [['text', 8, 14, 84, 26, { text: 'Please note', align: 'center', color: 'accent', enter: 'down' }], ['text', 12, 44, 76, 28, { text: 'We close early on Friday', align: 'center', bold: false, enter: 'fade', wait: .5 }], ['clock', 33, 82, 34, 8, { show: 'both', align: 'center', color: 'soft' }]],
  'Countdown': [['text', 8, 10, 84, 20, { text: 'Lunch special ends in', align: 'center' }], ['countdown', 15, 34, 70, 34, { align: 'center', loop: 'pulse' }], ['text', 15, 76, 70, 12, { text: 'Order at the counter', align: 'center', bold: false, color: 'soft' }]],
  'Scan me': [['text', 6, 16, 44, 40, { text: 'See our full menu on your phone' }], ['text', 6, 62, 44, 12, { text: 'Point your camera at the code', bold: false, color: 'soft' }], ['qr', 54, 14, 40.5, 72, { enter: 'pop' }]],
  'Team page': [['text', 5, 6, 60, 13, { text: 'Team today' }], ['clock', 73, 7, 22, 9, { show: 'time', align: 'right' }], ['numbers', 5, 24, 40, 62, {}], ['workload', 49, 24, 46, 62, {}]],
  'Empty page': []
};
