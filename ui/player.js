'use strict';
// Plays a show in a loop until someone stops it.
function slideOf(show, id) { return show.slides.filter(function (s) { return s.id === id; })[0] || null; }
// ---- Choices. A choice is a card that never shows: {type: 'choice', paths: [{name, when, to}], other}. The first path whose time
// fits is played, then the card after the choice (next). "other" is the path for when none fits; a path without a card shows nothing.
function isChoice(s) { return !!s && s.type === 'choice'; }
function lanesOf(c) { return (c.paths || []).concat({ to: c.other || null }); }
function setLane(c, i, id) { if (i < (c.paths || []).length) c.paths[i].to = id; else c.other = id; }
function laneNow(c, at) { var l = c.paths || []; for (var i = 0; i < l.length; i++) if (l[i].when && dueNow(l[i].when, at)) return i; return l.length; }
function dueNow(w, at) { if (w.bad) return typeof watchBad === 'function' && watchBad(w.bad); return (typeof isDue === 'function' ? isDue : require('./data.js').isDue)(w, at); }
// Which cards belong to which paths: {id: [{c: choice, i: path}]}. A path that is linked to another path has the cards of both.
function flowOwn(show) {
  var main = {}, own = {}, todo = [], done = {}, s;
  if (!show.slides.some(isChoice)) return own;
  for (s = slideOf(show, show.first); s && !main[s.id]; s = slideOf(show, s.next)) { main[s.id] = 1; if (isChoice(s)) todo.push(s); }
  while (todo.length) {
    var c = todo.shift(); if (done[c.id]) continue; done[c.id] = 1;
    lanesOf(c).forEach(function (l, i) {
      for (var seen = {}, k = slideOf(show, l.to); k && !main[k.id] && !seen[k.id]; k = slideOf(show, k.next)) { seen[k.id] = 1; (own[k.id] = own[k.id] || []).push({ c: c, i: i }); if (isChoice(k)) todo.push(k); }
    });
  }
  return own;
}
function justTimes(w) { if (!w) return null; if (w.bad) return { bad: w.bad }; var t = { from: w.from, to: w.to, days: w.days || [] }; if (w.dates) t.dates = w.dates; return t; }
// The same rules for places that watch nothing: trouble never happens there.
function calmRules(l) { return l.filter(function (r) { return !(r.when && r.when.bad); }).map(function (r) { return { when: r.when, not: r.not.filter(function (w) { return !w.bad; }), up: calmRules(r.up) }; }); }
// When a card's paths fit: a list of ways to reach it, [{when, not: [times that go first], up}]. Empty: always.
function pathRules(show, s, own, stack) {
  own = own || flowOwn(show); stack = stack || [];
  return (own[s.id] || []).filter(function (o) { return stack.indexOf(o.c.id) < 0; }).map(function (o) {
    var l = lanesOf(o.c), up = pathRules(show, o.c, own, stack.concat(s.id));
    return { when: justTimes(l[o.i].when), not: l.slice(0, o.i).filter(function (x) { return x.when; }).map(function (x) { return justTimes(x.when); }), up: up };
  });
}
function ruleOk(rules, at) {
  return !rules || !rules.length || rules.some(function (r) { return (!r.when || dueNow(r.when, at)) && !r.not.some(function (w) { return dueNow(w, at); }) && ruleOk(r.up, at); });
}
// Where a path goes on when its last card is done: after its choice.
function flowAfter(show, s, own, at, seen) {
  var l = own[s.id] || []; seen = seen || []; if (!l.length || seen.indexOf(s.id) >= 0) return null;
  var o = l.filter(function (x) { return laneNow(x.c, at) === x.i; })[0] || l[0];
  return slideOf(show, o.c.next) || flowAfter(show, o.c, own, at, seen.concat(s.id));
}
function flowNext(show, s, at, own) {
  var first = slideOf(show, show.first), l = own[s.id];
  if (l && !ruleOk(pathRules(show, s, own), at)) return l[0].c; // its time is over: choose again
  return slideOf(show, isChoice(s) ? lanesOf(s)[laneNow(s, at)].to || s.next : s.next) || flowAfter(show, s, own, at) || first;
}
// The flow as it is drawn: [{s: card, lanes: [the same for each path]}]. Every card is in it once.
function flowRows(show) {
  var seen = {};
  function chain(id, stop) {
    var l = [], s = slideOf(show, id);
    while (s && !seen[s.id] && !(l.length && stop.indexOf(s.id) >= 0)) { seen[s.id] = 1; l.push({ s: s }); s = slideOf(show, s.next); }
    l.forEach(function (n) { if (isChoice(n.s)) { var t = lanesOf(n.s).map(function (x) { return x.to; }); n.lanes = t.map(function (x) { return chain(x, t); }); } });
    return l;
  }
  return chain(show.first, []);
}
// All cards in the flow, choices too; and only the cards that people can see, in order.
function flowAll(show) { var out = []; (function add(l) { l.forEach(function (n) { out.push(n.s); (n.lanes || []).forEach(add); }); })(flowRows(show)); return out; }
function flowOrder(show) { return flowAll(show).filter(function (s) { return !isChoice(s); }); }
// The next card that may play, along the lines. After the last card it goes where its line leads, or back to card 1.
// If the lines only go round among cards that are off now, it starts again at card 1.
function flowStep(show, from, may, at) { at = at || new Date(); return flowWalk(show, from, may, at) || (from ? flowWalk(show, null, may, at) : null); }
function flowWalk(show, from, may, at) {
  var s = from, own = flowOwn(show), seen = {};
  for (var k = 0; k <= show.slides.length * 2 + 2; k++) {
    s = s ? flowNext(show, s, at, own) : slideOf(show, show.first);
    if (!s) return null;
    if (!isChoice(s) && may(s) && ruleOk(pathRules(show, s, own), at)) return s;
    if (seen[s.id] && own[s.id]) { s = flowAfter(show, s, own, at) || slideOf(show, show.first); if (seen[s.id] > 1) return null; if (!isChoice(s) && may(s)) return s; } // a path that only repeats itself, with nothing to show
    seen[s.id] = (seen[s.id] || 0) + 1;
  }
  return null;
}
// ---- Timers that follow the end of what they are on: their own times, their card's, or those of its path
function endsOf(show, e) {
  var s = show.slides.filter(function (x) { return x === e || (x.els || []).some(function (y) { return y === e || y.id && y.id === e.id; }); })[0], l = [e.when];
  if (s) { l.push(s.when); var own = flowOwn(show), at = show.at || new Date(), seen = []; while (own[s.id] && seen.indexOf(s.id) < 0) { seen.push(s.id); var o = own[s.id].filter(function (x) { return laneNow(x.c, at) === x.i; })[0] || own[s.id][0]; l.push(lanesOf(o.c)[o.i].when); s = o.c; } }
  return l.filter(function (w) { return w && w.to && w.from !== w.to; }).map(function (w) { return w.to; });
}
// The next of these times of day, or null
function nextOf(times, now) {
  var l = times.map(function (t) { var p = t.split(':'), d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +p[0], +p[1]); if (d <= now) d.setDate(d.getDate() + 1); return d; }).sort(function (a, b) { return a - b; }); return l[0] || null;
}
// A card for places that don't know the paths: its timers get the time itself.
function steady(show, s) {
  if (!(s.els || []).some(function (e) { return e.follow; })) return s;
  return Object.assign({}, s, { els: s.els.map(function (e) { if (!e.follow) return e; var t = nextOf(endsOf(show, e), show.at || new Date()), c = Object.assign({}, e, { daily: true, time: t ? ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2) : '00:00' }); delete c.follow; if (!t) c.hidden = true; return c; }) });
}
// The same board with all cards one after another, without choices: for files where someone picks the cards.
function flowFlat(show) {
  if (!show.slides.some(isChoice) && !show.slides.some(function (s) { return (s.els || []).some(function (e) { return e.follow; }); })) return show;
  var l = flowOrder(show).map(function (s, i, all) { return Object.assign({}, steady(show, s), { next: show.slides.some(isChoice) ? all[i + 1] ? all[i + 1].id : null : s.next }); });
  return Object.assign({}, show, { first: l.length ? l[0].id : null, slides: l });
}
// ---- Every different round a board plays in the coming week, for files that can't choose a path by themselves.
// The board without its "trouble" paths: a file watches nothing, and customers must not see them.
function calmBoard(show) { return Object.assign({}, show, { slides: show.slides.map(function (s) { return isChoice(s) ? Object.assign({}, s, { paths: (s.paths || []).filter(function (p) { return !(p.when && p.when.bad); }) }) : s; }) }); }
function roundIds(show, ok, at) { var out = [], s = null; while ((s = flowStep(show, s, function (x) { return ok(x) && isDue(x.when, at) && !nothingOn(x, at); }, at)) && out.indexOf(s) < 0) out.push(s); return out; }
// ok(card): may it be in the file. Gives [{at: a moment in it, cards, name: the paths, text: '06:00 to 11:00, Mon to Fri'}], one for each different round.
function roundsOf(show, ok, from) {
  show = calmBoard(show); var t0 = from || new Date(), marks = { 0: 1 }, days = [], found = {}, list = [], own = flowOwn(show), NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function add(d) { if (!days.some(function (x) { return x.getTime() === d.getTime(); })) days.push(d); }
  for (var i = 0; i < 7; i++) add(new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i));
  timedOf(show).forEach(function (o) {
    [o.when, o.unless && o.unless.from ? o.unless : null].forEach(function (w) {
      if (!w) return; [w.from, w.to].forEach(function (t) { var p = String(t || '').split(':'); if (p.length > 1) marks[p[0] * 60 + +p[1]] = 1; });
      if (w.dates && w.dates.from) { var d = new Date(w.dates.from + 'T00:00'); if (w.dates.yearly) { d.setFullYear(t0.getFullYear()); if (d < days[0]) d.setFullYear(d.getFullYear() + 1); } if (d >= days[0]) add(d); }
    });
  });
  marks = Object.keys(marks).map(Number).filter(function (m) { return m < 1440; }).sort(function (a, b) { return a - b; });
  days.forEach(function (day, n) {
    marks.forEach(function (m, k) {
      var at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, m), cards = roundIds(show, ok, at); if (!cards.length) return;
      var key = cards.map(function (s) { return s.id + ':' + dueKey(s, at); }).join(), r = found[key], end = marks[k + 1] || 1440;
      if (!r) list.push(r = found[key] = { at: at, cards: cards, name: '', days: {} });
      var spans = r.days[n] = r.days[n] || [], last = spans[spans.length - 1]; if (last && last[1] === m) last[1] = end; else spans.push([m, end]);
      if (r.name) return; var names = []; cards.forEach(function (s) { (own[s.id] || []).forEach(function (o) { var l = lanesOf(o.c)[o.i], t = o.i < (o.c.paths || []).length ? l.name : 'Otherwise'; if (laneNow(o.c, at) === o.i && t && names.indexOf(t) < 0) names.push(t); }); }); r.name = names.join(', ');
    });
  });
  function hm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function daysText(l) {
    var week = l.filter(function (n) { return n < 7; }).map(function (n) { return days[n].getDay(); }).sort(function (a, b) { return (a + 6) % 7 - (b + 6) % 7; }); if (!week.length) return days[l[0]].getDate() + ' ' + days[l[0]].toLocaleDateString('en', { month: 'long' });
    if (week.length === 7) return ''; var row = week.every(function (d, i) { return !i || (d + 6) % 7 === (week[i - 1] + 6) % 7 + 1; });
    return week.length > 2 && row ? NAMES[week[0]] + ' to ' + NAMES[week[week.length - 1]] : week.map(function (d) { return NAMES[d]; }).join(', ');
  }
  list.forEach(function (r) {
    var by = {}; Object.keys(r.days).forEach(function (n) {
      var l = r.days[n]; if (l.length > 1 && l[0][0] === 0 && l[l.length - 1][1] === 1440) { l.push([l.pop()[0], l.shift()[1]]); } // over midnight
      var t = l.map(function (x) { return x[0] === 0 && x[1] === 1440 ? 'all day' : hm(x[0]) + ' to ' + hm(x[1] % 1440); }).join(' and '); (by[t] = by[t] || []).push(+n);
    });
    r.text = Object.keys(by).map(function (t) { var d = daysText(by[t]); return d ? t + ', ' + d : t; }).join('; '); delete r.days;
  });
  return list;
}
// The dots a board is made with: 1080 on the short side. A billboard has the shape of its own size, b.bill = {w, h}.
function baseOf(b) {
  if (b.px) return b.px;
  if (b.bill) return b.bill.w >= b.bill.h ? [Math.round(1080 * b.bill.w / b.bill.h), 1080] : [1080, Math.round(1080 * b.bill.h / b.bill.w)];
  return b.shape === 'wide' ? [1920, 1080] : [1080, 1920];
}
// How a screen feeds a billboard: "dots:1400x400+0+0" draws dot for dot at that place, "fill:1400x400" stretches it over the whole output.
function areaOf(t) { var m = /^(dots|fill):(\d+)x(\d+)(?:\+(\d+)\+(\d+))?$/.exec(t || ''); return m ? { w: +m[2], h: +m[3], x: +m[4] || 0, y: +m[5] || 0, fill: m[1] === 'fill' } : null; }
// How far the picture is turned. Automatic: only a board made for a turned TV, on a screen that doesn't know it hangs that way.
function turnOf(view, show, W, H) { if (areaOf(view.turn)) return 0; return { right: 90, left: -90, over: 180, no: 0 }[view.turn] !== undefined ? { right: 90, left: -90, over: 180, no: 0 }[view.turn] : show.shape === 'turned' && W > H && !view.frame ? 90 : 0; }
// The dots a board is drawn with. When it may fit itself, it takes the screen's shape: 1080 dots on the short side.
function fitTo(show, W, H, fit) {
  var tall = show.shape !== 'wide'; if (!fit || show.keep || !W || !H) { var p = baseOf(show); return { tall: tall, w: p[0], h: p[1] }; }
  tall = H > W * 1.05; var r = Math.max(1, Math.min(12, tall ? H / W : W / H)), long = Math.round(1080 * r);
  return { tall: tall, w: tall ? 1080 : long, h: tall ? long : 1080 };
}
function noticeOn(n) { var t = Date.now(); return t >= (n.from || 0) && (!n.to || t < n.to); }
var player = (function () {
  if (typeof document === 'undefined') return null;
  var box = document.getElementById('player'), show, stage, bar, at, layer, timer, ticker, lock, paused, onStop, idleTimer, ends, left, past, stopLabel, onEdit, held, notices = [], view = {}, eff, again, tune;

  function playable(s) {
    if (s.hidden || isChoice(s) || isAway(s) || !isDue(s.when, view.at || new Date()) || !ruleOk(pathRules(show, s), view.at || new Date())) return false;
    if (nothingOn(s, view.at || new Date(), isAway)) return false;
    return s.type !== 'advert' || !!(s.media || s.title || s.text);
  }
  function step() { return flowStep(show, at, playable, view.at || new Date()); }
  function go(dir) {
    var s = null;
    if (dir < 0) { while (past.length && !s) { s = slideOf(show, past.pop()); if (s && !playable(s)) s = null; } if (!s) return; }
    else {
      s = step();
      if (!s) return blank();
      if (s === at && layer && !leaves(s) && !(layer.video && layer.video.ended)) { [].forEach.call(layer.querySelectorAll('video'), revive); return wait(seconds()); } // the only card: leave it on
      if (s !== at) fails = 0;
      if (at && s !== at) { past.push(at.id); if (past.length > 50) past.shift(); }
    }
    at = s; put(s);
  }
  // A video that broke off or stands still since the last look is loaded again. fails: how often in a row that happened to the card that is on.
  var fails = 0;
  function revive(v) { var was = v.was; v.was = v.currentTime; if (!v.error && was !== v.currentTime) return; v.was = -1; v.load(); var p = v.play(); if (p) p.catch(function () {}); }
  function seconds() { return Math.max(2, at.secs || 10); }
  function wait(s) { clearTimeout(timer); if (held) return; left = s * 1000; ends = Date.now() + left; if (!paused) timer = setTimeout(go, left, 1); }
  // s: the card that comes, if it may say how
  var morphing = null;
  function swap(el, s) {
    var old = layer, last = was; was = s || null; if (morphing) morphing();
    layer = el; el.className += ' p-layer'; if (show.bill && show.bill.cut) el.style.transition = 'none';
    stage.appendChild(el); fitSlide(el);
    var cut = s && s.come === 'cut', m = null; if (cut) el.style.transition = 'none';
    if (s && s.come === 'morph' && last && last !== s && last.type === 'page' && s.type === 'page' && old && old.px === el.px && !(show.bill && show.bill.cut) && typeof morphInto === 'function') {
      el.style.transition = 'none'; el.style.opacity = 1; m = morphInto(old, el, shownEls(last), shownEls(s), comeSecs(s));
    }
    if (!m) { el.style.opacity = 0; el.style.transition = cut || show.bill && show.bill.cut ? 'none' : ''; }
    el.getBoundingClientRect(); el.style.opacity = 1;
    function away() { if (!old) return; [].forEach.call(old.querySelectorAll('video'), function (x) { x.removeAttribute('src'); x.load(); }); old.remove(); old = null; }
    if (!m) { if (old) setTimeout(away, 700); return; }
    var t = setTimeout(function () { morphing(); }, comeSecs(s) * 1000); morphing = function () { clearTimeout(t); morphing = null; m.end(); away(); };
  }
  var was = null; function shownEls(s) { return eff.other ? otherShape(s.els || [], eff.shape !== 'wide') : s.els || []; }
  function blank() {
    if (!layer || layer.kind !== 'blank') {
      var el = h('div.slide.t-' + (show.theme === 'own' ? 'slate' : show.theme) + (eff.shape === 'wide' ? '' : '.tall'));
      el.kind = 'blank'; at = null; swap(el);
    }
    clearTimeout(timer); timer = setTimeout(go, 5000, 1);
  }
  // Stays on the screen as long as the board does, above cards, notices and emergencies.
  var made = null;
  function sayMade() { if (!stage || !eff) return; if (!made || made.parentNode !== stage || made.textContent !== MADE[0] + ' ' + MADE[1]) { if (made && made.parentNode) made.remove(); made = madeLine('div.madewith'); stage.appendChild(made); } sizeMade(made, eff.px[0], eff.px[1], eff.k); }
  function put(s) {
    sayMade();
    var el = drawSlide(s, eff, true), v = el.querySelector('video');
    el.sid = s.id; el.due = dueKey(s, view.at || new Date(), isAway); el.px = eff.px.join();
    if (s.type === 'page') {
      swap(el, s);
      [].forEach.call(el.querySelectorAll('video'), function (x) { x.muted = true; var p = x.play(); if (p) p.catch(function () {}); });
      return wait(seconds());
    }
    if (!v) { swap(el, s); return wait(seconds()); }
    el.video = v; v.muted = !s.sound;
    var full = s.full !== false, failed = function () { if (layer === el) wait(Math.min(30, 1.5 * ++fails)); };
    v.onplaying = function () { fails = 0; };
    v.onended = function () { if (layer !== el) return; if (full) { if (held || step() === at) { v.currentTime = 0; v.play(); } else go(1); } else { v.currentTime = 0; v.play(); } };
    v.onerror = failed;
    swap(el, s);
    clearTimeout(timer);
    var p = v.play();
    if (p) p.catch(function () { v.muted = true; v.play().catch(failed); }); // no sound allowed yet: play without it
    if (!full) return wait(seconds());
    // Watchdog: a video that stops moving must not stop the loop.
    el.watch = setInterval(function () {
      if (layer !== el) return clearInterval(el.watch);
      if (!paused && !held && !v.error && v.currentTime === v.was) go(1); else v.was = v.currentTime;
    }, 12000);
  }
  // Music under the whole board, if someone wants it on the screen. It gets out of the way of videos with sound.
  function music() {
    var m = show.music && show.music.screen ? show.music : null, src = m ? 'media/' + m.file : '';
    if (tune && tune.getAttribute('src') !== src) { tune.pause(); tune.removeAttribute('src'); tune = null; }
    if (!m) return;
    if (!tune) { tune = new Audio(); tune.setAttribute('src', src); tune.loop = true; }
    tune.volume = (m.vol === undefined ? 60 : m.vol) / 100 * (layer && layer.video && !layer.video.muted ? .2 : 1);
    if (paused) tune.pause(); else if (tune.paused) { var p = tune.play(); if (p) p.catch(function () {}); }
  }
  // An emergency covers the whole screen; other notices are a strip at the bottom.
  function drawNotice() {
    if (!stage) return;
    var on = notices.filter(noticeOn), n = on.filter(function (x) { return x.look === 'alert'; }).pop() || on.pop() || null, old = stage.querySelector('.notice'), id = n ? n.id + n.text : '';
    if ((old ? old.nid : '') === id) return;
    if (old) old.remove();
    if (!n) return;
    var el = h('div.notice.' + (n.look === 'alert' ? 'alert' : 'strip'), { role: 'alert' }, h('div.s-fitbox', { 'data-max': n.look === 'alert' ? 1.8 : 1 }, h('div', null, h('h1', null, n.text), n.more && h('p', null, n.more))));
    el.nid = id; stage.appendChild(el); fitSlide(el);
  }
  function size() {
    if (!stage) return;
    var W = box.clientWidth, H = box.clientHeight, deg = turnOf(view, show, W, H), side = deg === 90 || deg === -90, aw = side ? H : W, ah = side ? W : H;
    var area = !view.frame && areaOf(view.turn), dots = window.devicePixelRatio || 1; if (area) { aw = area.w; ah = area.h; }
    var f = fitTo(show, view.frame ? view.frame[0] : aw, view.frame ? view.frame[1] : ah, view.fit || view.frame), k = Math.min(aw / f.w, ah / f.h);
    stage.style.width = f.w + 'px'; stage.style.height = f.h + 'px';
    if (area) stage.style.transform = 'translate(-50%,-50%) ' + (area.fill ? 'scale(' + k * W / aw + ',' + k * H / ah + ')' : 'translate(' + ((area.x + aw / 2) / dots - W / 2) + 'px,' + ((area.y + ah / 2) / dots - H / 2) + 'px) scale(' + k / dots + ')');
    else stage.style.transform = 'translate(-50%,-50%) ' + (deg ? 'rotate(' + deg + 'deg) ' : '') + 'scale(' + k + ')';
    var real = area ? k : Math.max(.66, view.frame ? Math.min(view.frame[0] / f.w, view.frame[1] / f.h) : k * dots); // a small window is no reason for a huge QR code
    var old = eff && eff.px.concat(eff.k).join(); eff = Object.assign({}, show, { shape: f.tall ? 'tall' : 'wide', px: [f.w, f.h], k: real, at: view.at, other: f.tall !== (show.shape !== 'wide') }); sayMade();
    if (layer && old !== eff.px.concat(eff.k).join()) { clearTimeout(again); again = setTimeout(function () { if (!stage) return; var n = stage.querySelector('.notice'); if (n) n.remove(); drawNotice(); if (at) put(at); else { layer.kind = ''; blank(); } }, 250); }
  }
  function wake() {
    if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then(function (l) { if (stage) lock = l; else l.release(); }, function () {});
  }
  function pause() {
    paused = !paused;
    if (paused) { clearTimeout(timer); left = Math.max(500, ends - Date.now()); if (layer.video) layer.video.pause(); }
    else { if (layer.video) layer.video.play(); if (at && (!layer.video || at.full === false)) wait(left / 1000); }
    drawBar();
  }
  function drawBar() {
    bar.textContent = ''; box.classList.toggle('still', paused); if (tune) music();
    bar.appendChild(h('button', { onclick: stop }, stopLabel));
    if (stopLabel !== 'Stop') return; // the Viewer is only a page view
    bar.appendChild(h('button', { onclick: function () { paused = false; go(-1); drawBar(); } }, 'Back'));
    bar.appendChild(h('button', { onclick: pause }, paused ? 'Continue' : 'Pause'));
    bar.appendChild(h('button', { onclick: function () { paused = false; go(1); drawBar(); } }, 'Next'));
    if (onEdit) bar.insertBefore(h('button.primary', { onclick: function () { if (at) { hold(true); onEdit(at); } } }, 'Edit this card'), bar.firstChild);
    if (!document.fullscreenElement && !host.android && document.fullscreenEnabled) bar.appendChild(h('button', { onclick: full }, 'Fill the screen'));
  }
  function full() { if (!host.android && box.requestFullscreen) box.requestFullscreen().catch(function () {}); }
  function awake() { box.classList.remove('quiet'); clearTimeout(idleTimer); idleTimer = setTimeout(function () { box.classList.add('quiet'); }, 2500); }
  // While its card is being edited, the board stays on that card.
  function hold(on) { if (!stage) return; held = on; box.classList.toggle('held', on); size(); if (on) clearTimeout(timer); else if (at && !(layer.video && at.full !== false)) wait(seconds()); }
  function show1(s) { if (stage) { at = s; put(s); } }
  function key(e) {
    if (held) { if (e.key === 'Escape') stop(); return; }
    awake();
    if (e.key === 'Escape') stop();
    else if (e.key === 'ArrowRight') { paused = false; go(1); drawBar(); }
    else if (e.key === 'ArrowLeft') { paused = false; go(-1); drawBar(); }
    else if (e.key === ' ') { e.preventDefault(); pause(); }
  }
  var wasFull;
  function fsChange() { if (document.fullscreenElement) wasFull = true; else if (wasFull) return stop(); if (stage) drawBar(); }
  function visible() { if (!document.hidden) wake(); }

  // how: {fit: true} lays the board out for this screen's own shape, turn: how the screen hangs, frame: [w, h] shows it as on a screen of that size.
  function start(s, from, done, noFull, label, edit, how) {
    if (stage) return; made = null;
    view = how || {}; eff = null;
    show = s; onStop = done; stopLabel = label || 'Stop'; past = []; onEdit = edit; held = false; paused = false; wasFull = false; layer = null;
    stage = h('div.p-stage'); bar = h('div.p-bar');
    box.textContent = ''; box.appendChild(stage); box.appendChild(bar); box.hidden = false;
    document.addEventListener('keydown', key); document.addEventListener('fullscreenchange', fsChange);
    document.addEventListener('visibilitychange', visible); window.addEventListener('resize', size);
    box.onmousemove = box.ontouchstart = awake; awake();
    if (!noFull) full();
    watchOver(show); host.playing(true); wake(); size(); drawBar();
    at = null;
    if (from && playable(from)) { at = from; put(from); } else go(1);
    drawNotice(); music();
    ticker = setInterval(function () {
      sayMade(); drawNotice(); music();
      tickLive(watchOver(show));
      if (at && !paused && !held && !playable(at)) go(1); // its time is over
      else if (at && !paused && !held && layer && layer.due !== undefined && layer.due !== dueKey(at, view.at || new Date(), isAway)) put(at); // something on it comes or goes
    }, 1000);
    tickLive(watchOver(show));
  }
  function stop() {
    if (!stage) return;
    if (tune) { tune.pause(); tune.removeAttribute('src'); tune = null; }
    clearTimeout(timer); clearTimeout(again); clearInterval(ticker); clearTimeout(idleTimer);
    document.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fsChange);
    document.removeEventListener('visibilitychange', visible); window.removeEventListener('resize', size);
    if (lock) { lock.release(); lock = null; }
    held = false; box.classList.remove('held'); if (morphing) morphing(); was = null;
    stage = null; layer = null; box.textContent = ''; box.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen();
    host.playing(false);
    if (onStop) onStop();
  }
  // New live data for the slide on screen: redraw it in place.
  function redraw(s) {
    if (!stage || !layer || !show.slides.some(function (c) { return c === s || (c.els || []).indexOf(s) >= 0; })) return; // late news for the board before this one
    var part = layer.classList.contains('page') && layer.querySelector('[data-id="' + s.id + '"] .e-in');
    if (part) { fillElement(part, s, eff, true, eff.shape !== 'wide'); return fitSlide(part); }
    if (layer.sid !== s.id || s.type === 'advert' || s.type === 'page') return;
    var el = drawSlide(s, eff, true);
    el.sid = s.id; el.due = dueKey(s, view.at || new Date(), isAway); el.className += ' p-layer'; el.style.transition = 'none'; el.style.opacity = 1;
    stage.replaceChild(el, layer); layer = el; fitSlide(el); el.style.transition = '';
  }
  // A new version of the show arrived while playing: carry on with that one.
  function change(s) { show = s; watchOver(s); music(); past = []; at = null; paused = false; if (layer && layer.watch) clearInterval(layer.watch); eff = null; size(); clearTimeout(again); drawBar(); go(1); }
  window.androidBack = function () { if (stage) { stop(); return true; } return false; };
  return { start: start, stop: stop, redraw: redraw, swap: change, hold: hold, turn: function (t) { view.turn = t; size(); }, notices: function (l) { notices = l; drawNotice(); }, now: function () { return stage ? at : null; }, put: show1, on: function () { return !!stage; } };
})();
if (typeof module !== 'undefined') module.exports = { roundsOf: roundsOf, isChoice: isChoice, calmRules: calmRules, flowRows: flowRows, flowAll: flowAll, flowFlat: flowFlat, flowOwn: flowOwn, pathRules: pathRules, ruleOk: ruleOk, laneNow: laneNow, lanesOf: lanesOf, slideOf: slideOf, setLane: setLane, endsOf: endsOf, nextOf: nextOf, steady: steady, flowOrder: flowOrder, flowStep: flowStep, turnOf: turnOf, fitTo: fitTo, baseOf: baseOf, areaOf: areaOf };
