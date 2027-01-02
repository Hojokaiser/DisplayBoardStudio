'use strict';
// Morph: when a page comes after another page, what is on both moves from its old place, size and angle to the new one.
// A card says so itself: come: 'morph' (or 'cut': at once), comeSecs: how long it takes. The elements themselves move, so words stay
// sharp and no graphics card is needed.
function comeSecs(s) { return s.come === 'morph' ? Math.max(.3, Math.min(10, +s.comeSecs || 1.2)) : .6; }
// Which elements are the same thing: [[old, new]]. First those with the same name (e.morph, from PowerPoint), then the same
// contents, the nearest first, then one of the same kind in the same place or of the same size.
function morphPairs(a, b) {
  var left = a.slice(), out = [], open;
  function key(e) { return e.type + '|' + (e.type === 'text' || e.type === 'ticker' || e.type === 'qr' ? e.text : e.type === 'media' ? e.media && e.media.file : e.type === 'box' ? e.back + !!e.circle : JSON.stringify(e.rows || e.link || e.time || '')); }
  function far(x, y) { return Math.abs(x.x + x.w / 2 - y.x - y.w / 2) + Math.abs(x.y + x.h / 2 - y.y - y.h / 2) + Math.abs(x.w - y.w) + Math.abs(x.h - y.h); }
  function near(x, y) { return Math.abs(x - y) < 1.5; }
  function round(same) {
    var all = []; open.forEach(function (n) { left.forEach(function (o) { if (same(o, n)) all.push([o, n, far(o, n)]); }); });
    all.sort(function (p, q) { return p[2] - q[2]; }).forEach(function (p) { var i = left.indexOf(p[0]), j = open.indexOf(p[1]); if (i < 0 || j < 0) return; left.splice(i, 1); open.splice(j, 1); out.push([p[0], p[1]]); });
  }
  open = b.slice();
  round(function (o, n) { return !!n.morph && o.morph === n.morph; });
  round(function (o, n) { return key(o) === key(n); });
  round(function (o, n) { return o.type === n.type && (near(o.x, n.x) && near(o.y, n.y) || near(o.w, n.w) && near(o.h, n.h)); });
  return out;
}
// old and el: two drawn pages in the same stage; a and b: their elements. Starts the movement and gives {back: the new background, which
// fades in behind everything that moves, end: puts everything in order; the old page can go then}. Null when this browser can't.
function morphInto(old, el, a, b, secs) {
  if (!el.animate || typeof DOMMatrix === 'undefined') return null;
  var ms = secs * 1000, going = [], SOFT1 = 'cubic-bezier(.45,0,.3,1)';
  function run(n, from, to, o) { var x = n.animate([from, to], Object.assign({ duration: ms, easing: SOFT1, fill: 'both' }, o)); going.push(x); return x; }
  function of(page, id) { return [].filter.call(page.children, function (n) { return n.getAttribute('data-id') === id; })[0]; }
  // How an element stands now: its box, and how its own animations have moved it
  function state(n) {
    var m = new DOMMatrix(), b1 = n.firstChild, see = 1;
    while (b1) { var cs = getComputedStyle(b1); if (cs.transform !== 'none') m = m.multiply(new DOMMatrix(cs.transform)); see *= +cs.opacity; if (b1.classList.contains('e-in')) break; b1 = b1.firstChild; }
    var s = { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight, m: m, see: see }, t = n.querySelector('.e-in>.e-text');
    if (t) { var c = getComputedStyle(t); s.font = parseFloat(c.fontSize); s.align = c.textAlign; } return s;
  }
  // The transform that makes p look like q, seen from the middle of p
  function like(p, q, pm, qm) {
    var kx = q.w / p.w, ky = q.h / p.h, px = 0, py = 0, qx = 0, qy = 0;
    if (p.font && q.font) { // letters keep their shape: they grow evenly from where the words begin
      kx = ky = q.font / p.font; px = { center: 0, right: p.w / 2 }[p.align]; if (px === undefined) px = -p.w / 2; qx = { center: 0, right: q.w / 2 }[q.align]; if (qx === undefined) qx = -q.w / 2; py = -p.h / 2; qy = -q.h / 2;
    }
    return new DOMMatrix().translate(q.x + q.w / 2 - p.x - p.w / 2, q.y + q.h / 2 - p.y - p.h / 2).multiply(qm).translate(qx, qy).scale(kx, ky).translate(-px, -py).multiply(pm.inverse());
  }
  function text(m) { return 'matrix(' + [m.a, m.b, m.c, m.d, m.e, m.f].map(function (v) { return Math.round(v * 1e5) / 1e5; }).join(',') + ')'; }
  var pairs = morphPairs(a.filter(function (e) { return of(old, e.id); }), b.filter(function (e) { return of(el, e.id); })), done = [];
  // The new background, with its picture, comes behind all that moves
  var back = h('div.morphback'), look = getComputedStyle(el), before = getComputedStyle(old), pic = el.querySelector('.slide>.a-media'), was = old.querySelector('.slide>.a-media'), colour = look.background === before.background;
  back.style.background = look.background; if (pic && pic.tagName === 'IMG') { back.appendChild(pic.cloneNode()); pic.style.visibility = 'hidden'; }
  var own = el.style.background; el.style.background = 'none';
  var same = colour && (pic ? !!was && was.getAttribute('src') === pic.getAttribute('src') : !was); if (same) run(back, { opacity: 0 }, { opacity: 0 }); else run(back, { opacity: 0 }, { opacity: 1 });
  pairs.forEach(function (p) {
    var o = of(old, p[0].id), n = of(el, p[1].id), e = p[1]; if (!o || !n || !o.offsetWidth || !n.offsetWidth || !n.offsetHeight || !o.offsetHeight) return;
    var s = state(o); if (s.see < .05 || Math.abs(s.m.a * s.m.d - s.m.b * s.m.c) < 1e-4) return; // gone already
    var i = n.querySelector('.an-enter'); if (i) i.style.setProperty('--an', 'none'); // it is there already: it doesn't come in once more
    var t = state(n); if (Math.abs(t.m.a * t.m.d - t.m.b * t.m.c) < 1e-4) return;
    done.push(o, n);
    run(n, { transform: text(like(t, s, t.m, s.m)) }, { transform: 'none' });
    run(o, { transform: 'none' }, { transform: text(like(s, t, s.m, t.m)) });
    var equal = e.type === p[0].type && ['text', 'color', 'back', 'font', 'bold', 'italic', 'under', 'round', 'circle', 'shadow'].every(function (k) { return (e[k] || '') === (p[0][k] || ''); }) && (e.media ? e.media.file : '') === (p[0].media ? p[0].media.file : '') && !e.rows;
    if (equal) run(o, { opacity: 0 }, { opacity: 0 });
    else { run(n, { opacity: 0 }, { opacity: 1 }); if (e.type === 'text' || !e.back && e.type !== 'media') run(o, { opacity: 1 }, { opacity: 0 }); else run(o, { opacity: 1 }, { opacity: 1 }); }
  });
  [].forEach.call(old.children, function (n) { if (n.classList.contains('el') && done.indexOf(n) < 0) run(n, { opacity: 1 }, { opacity: 0 }, { duration: ms * .5 }); });
  [].forEach.call(el.children, function (n) { if (n.classList.contains('el') && done.indexOf(n) < 0 && !n.querySelector('.an-enter')) run(n, { opacity: 0 }, { opacity: 1 }, { duration: ms * .5, delay: ms * .5 }); });
  var first = old.firstElementChild; old.insertBefore(back, first && first.classList.contains('a-media') ? first.nextSibling : first);
  return { back: back, pic: pic, end: function () { going.forEach(function (x) { x.cancel(); }); going = []; el.style.background = own; if (pic) pic.style.visibility = ''; } };
}
if (typeof module !== 'undefined') module.exports = { morphPairs: morphPairs, comeSecs: comeSecs };
