'use strict';
// Social media export: slides of a board as pictures or short videos, with a message and days to share them.
// The person always shares it: nothing here posts or sends by itself.
var campaignPlan = (function () {
  var DAY = 86400000;
  function day0(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
  // plan: {kind: 'once', date, time} or {kind: 'week', days: [0..6], time, till}. The next times after "after", at most "most".
  function times(p, after, most) {
    var out = [], c = p && /^(\d\d?):(\d\d)/.exec(p.time || ''); if (!c) return out;
    if (p.kind === 'once') { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(p.date || ''); if (m) { var t = new Date(+m[1], m[2] - 1, +m[3], +c[1], +c[2]).getTime(); if (t > after) out.push(t); } return out; }
    if (p.kind !== 'week' || !(p.days || []).length) return out;
    var e = /^(\d{4})-(\d\d)-(\d\d)$/.exec(p.till || ''), end = e ? new Date(+e[1], e[2] - 1, +e[3], 23, 59).getTime() : Infinity, d = day0(after);
    for (var i = 0; i < 400 && out.length < most; i++) {
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, +c[1], +c[2]).getTime(); if (x > end) break;
      if (x > after && p.days.indexOf(new Date(x).getDay()) >= 0) out.push(x);
    }
    return out;
  }
  // Sent already today? Then that day is done, also when it was sent before its time.
  function next(c, now, most) { var d = c.done ? new Date(c.done) : null, end = d ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1 : 0; return times(c.plan, Math.max(now, end), most); }
  // The time that has come and is not dealt with yet, or 0. A weekly one is forgotten after two days, one date after a week.
  function due(c, now) {
    var p = c.plan; if (!p) return 0;
    var from = Math.max(c.done || 0, c.set || 0, now - (p.kind === 'week' ? 2 : 7) * DAY), l = next(c, from, 9).filter(function (t) { return t <= now; });
    return l.length ? l[l.length - 1] : 0;
  }
  function message(c) { return [(c.text || '').trim(), c.code && 'Show this code: *' + c.code + '*', c.link].filter(Boolean).join('\n\n'); }
  // Only WhatsApp turns *stars* and _lines_ into bold and italic. Everywhere else they would just be seen.
  function plain(t) { return t.split(/(https?:\/\/\S+)/).map(function (x, i) { return i % 2 ? x : x.replace(/\*([^*\n]+)\*/g, '$1').replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:;])/gm, '$1$2'); }).join(''); }
  return { times: times, next: next, due: due, message: message, plain: plain };
})();
if (typeof module !== 'undefined') module.exports = campaignPlan;

function campaignPart(d) {
  var page = null, alarm = null, told = {}, DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']],
    // Only X and WhatsApp take the words along; the others open and the words are pasted.
    APPS = [['WhatsApp', 'https://wa.me/', '?text='], ['Facebook', 'https://www.facebook.com/'], ['Instagram', 'https://www.instagram.com/'], ['TikTok', 'https://www.tiktok.com/upload'], ['X', 'https://x.com/intent/post', '?text='], ['LinkedIn', 'https://www.linkedin.com/feed/'], ['YouTube', 'https://studio.youtube.com/'], ['Threads', 'https://www.threads.net/intent/post', '?text='], ['Pinterest', 'https://www.pinterest.com/pin-creation-tool/'], ['Google Business', 'https://business.google.com/']],
    PICTURE = ['Instagram', 'TikTok', 'YouTube', 'Pinterest'], formats = formatsPart({ state: d.state, save: d.save, dialog: d.dialog, uid: d.uid, toast: d.toast });
  function goals(c) { return formats.all().filter(function (f) { return c.formats.indexOf(f.id) >= 0; }); }
  function setsOf(c) { return formatList.groups(goals(c), c.kind === 'video', c.most === undefined ? 30 : c.most); }
  function names(g) { return g.formats.map(function (f) { return f.app + ' ' + f.name; }).join(', '); }
  function all() { var s = d.state(), l = s.campaigns || (s.campaigns = []); l.forEach(function (c) { if (!Array.isArray(c.formats)) { c.formats = formatList.old(c.tall); delete c.tall; } }); return l; }
  function on() { return !!(page && page.isConnected); }
  function close() { if (!on()) return false; page.remove(); page = null; look(); return true; }
  function boardOf(c) { return d.state().shows.filter(function (b) { return b.id === c.board; })[0]; }
  function usable(b) { return b ? flowOrder(b).filter(function (s) { return !s.hidden; }) : []; }
  function chosen(c) { var b = boardOf(c); return usable(b).filter(function (s) { return c.cards.indexOf(s.id) >= 0; }); }
  function when(t) { var x = new Date(t), today = new Date(), next = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1); return (x.toDateString() === today.toDateString() ? 'today' : x.toDateString() === next.toDateString() ? 'tomorrow' : x.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })) + ', ' + clock(t); }
  function state(c) {
    if (!boardOf(c)) return { lv: 'warn', text: 'Its board was deleted. Choose another one.' };
    var t = campaignPlan.due(c, Date.now()); if (t) return { lv: 'warn', text: 'Time to share it' };
    var n = campaignPlan.next(c, Date.now(), 1)[0]; if (n) return { lv: 'ok', text: 'Next: ' + when(n) };
    return { lv: 'wait', text: c.done ? 'Shared ' + when(c.done) : 'No day chosen' };
  }
  // The board as it goes out: these slides, also when a card only shows at certain times, as it looks at the time of sending.
  function out(c) {
    var b = boardOf(c), at = campaignPlan.due(c, Date.now()) || campaignPlan.next(c, Date.now(), 1)[0] || Date.now();
    b = flowFlat(Object.assign({}, b, { at: new Date(at) })); return Object.assign({}, b, { slides: b.slides.map(function (s) { return s.when ? Object.assign({}, s, { when: undefined }) : s; }) });
  }
  // The phone reminds by itself, also when the app is closed. It gets the times of the coming months.
  function sync(ask) {
    var l = []; if (d.state().remind) all().forEach(function (c) { if (boardOf(c)) campaignPlan.next(c, Date.now(), 60).forEach(function (t) { l.push([t, c.id, c.name.replace(/\s+/g, ' ')]); }); });
    l.sort(function (a, b) { return a[0] - b[0]; }); return host.remind(l.slice(0, 300).map(function (x) { return x.join('\t'); }).join('\n'), ask);
  }
  // Switches reminders on or off. Gives whether they are on now.
  function remind(on1) {
    var st = d.state(); function done(ok) { st.remind = ok; d.save(); if (on1 && !ok) d.toast('Notifications are blocked. Allow them for Display Board Studio in the settings.', true); return ok; }
    if (!on1) { done(false); sync(false); return Promise.resolve(false); }
    st.remind = true; if (host.android) return sync(true).then(function (r) { return done(r === 'ok'); }, function () { return done(false); });
    if (!('Notification' in window)) return Promise.resolve(done(false)); return Promise.resolve(Notification.requestPermission()).then(function (r) { return done(r === 'granted'); });
  }
  // Something to send? A bar at the bottom says so, and on a PC a notification.
  function look() {
    var l = all().filter(function (c) { return boardOf(c) && campaignPlan.due(c, Date.now()); }), c = l[0], ok = c && d.free() && !on();
    if (alarm && (!ok || alarm.cid !== c.id)) { alarm.remove(); alarm = null; }
    if (!host.android && d.state().remind && 'Notification' in window && Notification.permission === 'granted') l.forEach(function (x) {
      var k = x.id + campaignPlan.due(x, Date.now()); if (told[k]) return; told[k] = true; try { new Notification('Time to share “' + x.name + '”', { body: 'Open Display Board Studio to share it.', tag: x.id, icon: 'icon.svg' }); } catch (e) { /* not possible here */ }
    });
    if (!ok || alarm) return;
    alarm = h('div.due', { role: 'status' }, h('b', null, 'Time to share “' + c.name + '”'), h('button.primary', { onclick: function () { open(); send(c); } }, 'Share it'), h('button', { onclick: function () { c.done = Date.now(); d.save(); look(); } }, 'Not this time')); alarm.cid = c.id; document.body.appendChild(alarm);
  }
  // A first message from what is on the slides.
  function write(c) {
    var b = boardOf(c), l = []; coin = b.currency;
    function rows(s) { rowsOf(s).slice(0, 8).forEach(function (r) { if (r.name) l.push(r.head ? '\n*' + r.name + '*' : '• ' + r.name + (r.price ? ', ' + money(String(r.price)) : '')); }); }
    chosen(c).forEach(function (s) {
      if (s.type === 'page') { (s.els || []).forEach(function (e) { if (e.type === 'text' && e.text) l.push(e.text.replace(/\s*\n\s*/g, ' ')); else if (e.type === 'menu') rows(e); }); return; }
      if (s.title) l.push('*' + s.title + '*'); if (s.type === 'advert' && s.text) l.push(s.text); if (s.type === 'menu') rows(s); l.push('');
    });
    return l.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 900);
  }
  // *bold* and _italic_, as WhatsApp shows them.
  function chat(t) {
    var p = h('div.words'); t.split(/(\*[^*\n]+\*|_[^_\n]+_|https?:\/\/\S+)/).forEach(function (x) { if (!x) return; p.appendChild(/^\*[^*]+\*$/.test(x) ? h('b', null, x.slice(1, -1)) : /^_[^_]+_$/.test(x) ? h('i', null, x.slice(1, -1)) : /^https?:/.test(x) ? h('span.lnk', null, x) : document.createTextNode(x)); }); return p;
  }

  function open() {
    if (on()) page.remove(); formats.fresh();
    var l = all(), t = h('input', { type: 'checkbox', checked: !!d.state().remind, onchange: function () {
      var me = this; remind(me.checked).then(function (r) { me.checked = r; });
    } });
    page = h('div.manage.camp', { role: 'region', 'aria-label': 'Social media export' }, h('div.mtop', null, h('button', { onclick: close }, 'Back'), h('h1', null, 'Social media export'), h('button.primary', { onclick: create }, 'New post')),
      h('div.mbody', null, !l.length && h('div.none', null, h('h2', null, 'Turn your slides into social media posts'), h('p', null, 'Choose slides you already have, add a message and pick the days. When it is time, everything is ready and you share it yourself on Facebook, Instagram, TikTok, WhatsApp or another app.'), h('button.primary', { onclick: create }, 'Make the first post')),
        l.map(function (c) {
          var w = state(c), del = h('button.quiet', { onclick: function () { if (!del.sure) { del.sure = true; del.textContent = 'Really delete?'; return; } l.splice(l.indexOf(c), 1); d.save(); sync(false); open(); } }, 'Delete');
          return h('div.crow', null, h('div.dpic', { 'aria-hidden': 'true', 'data-c': c.id }), h('div.ctext', null, h('b', null, c.name), statusLine(w.lv, w.text), h('small', null, chosen(c).length + (chosen(c).length === 1 ? ' slide' : ' slides') + (c.sent ? '. Shared ' + c.sent + (c.sent === 1 ? ' time' : ' times') : ''))), h('button.primary', { onclick: function () { send(c); } }, 'Share'), h('button', { onclick: function () { edit(c); } }, 'Edit'), del);
        }),
        l.length ? h('label.check', null, t, host.android ? 'Remind me on this phone' : 'Remind me on this computer, while the app is open') : null,
        h('p.soft', null, 'The app never posts by itself. In chat apps, send only to people who want to hear from you: WhatsApp can block a number that sends unwanted messages.'), h('p.cline', null, coffeeLink())));
    document.body.appendChild(page); l.forEach(function (c) { var p = page.querySelector('[data-c="' + c.id + '"]'), s = chosen(c)[0], b = boardOf(c); if (s) { if (b.shape !== 'wide') p.classList.add('tall'); mount(p, s, b); } });
    if (alarm) { alarm.remove(); alarm = null; }
  }
  function create() {
    var b = d.show(); if (!usable(b).length) b = d.state().shows.filter(function (x) { return usable(x).length; })[0];
    if (!b) return d.toast('Make a board with at least one card first.', true);
    var c = { id: d.uid(), name: b.name, board: b.id, cards: usable(b).slice(0, 1).map(function (s) { return s.id; }), kind: 'pic', formats: formatList.old(true), text: '', link: b.web || '', code: '', plan: null, set: Date.now() };
    c.text = write(c); all().unshift(c); d.save(); edit(c);
  }

  function edit(c) {
    if (c.most === undefined) c.most = 30;
    if (!on()) open();
    var body = page.querySelector('.mbody'), pics = h('div.psets'), words = h('div'), next = h('p.soft', { role: 'status' }), turn = 0;
    page.querySelector('.mtop').textContent = ''; [h('button', { onclick: function () { sync(false); open(); } }, 'Back'), h('h1', null, c.name), h('button.primary', { onclick: function () { send(c); } }, 'Share')].forEach(function (x) { page.querySelector('.mtop').appendChild(x); });
    function keep(fn) { return function () { fn.call(this); d.save(); talk(); }; }
    function talk() { words.textContent = ''; var m = campaignPlan.message(c); if (m) words.appendChild(chat(m)); }
    function plan(fn) { return function () { fn.call(this); c.set = Date.now(); d.save(); sync(false); said(); }; }
    function said() { var n = campaignPlan.next(c, Date.now(), 1)[0]; next.textContent = !c.plan ? '' : n ? (d.state().remind ? 'You get a reminder ' : 'The app shows “Time to share” ') + when(n) + '.' + (d.state().remind && !host.android ? ' On a computer, only while the app is open.' : '') : c.plan.kind === 'week' && !c.plan.days.length ? 'Choose at least one day.' : 'That time has passed. Choose a later one.'; }
    function seg(k, list) { return h('div.seg', null, list.map(function (x) { return h('button' + (c[k] === x[0] ? '.on' : ''), { 'aria-pressed': String(c[k] === x[0]), onclick: function () { c[k] = x[0]; d.save(); edit(c); } }, x[1]); })); }
    // Pictures of the slides, exactly as they are sent.
    function draw() {
      var me = ++turn, b = boardOf(c), l = chosen(c); pics.textContent = ''; if (c.kind === 'text') return;
      if (!l.length) { pics.appendChild(h('p.soft', null, 'Choose a slide.')); return; }
      var sets = setsOf(Object.assign({}, c, { kind: 'pic' })), few = sets.length > 1 ? 1 : 4; if (!sets.length) { pics.appendChild(h('p.soft', null, 'Choose where it goes.')); return; }
      sets.reduce(function (p, g) {
        var box = h('div.pset'), row = h('div.pics'); return l.slice(0, few).reduce(function (p, s) { return p.then(function () { return me === turn && pics.isConnected ? d.video.picture(out(c), s, [g.w, g.h]) : null; }).then(function (v) { if (v && me === turn) { if (!box.isConnected) { box.appendChild(h('small', null, names(g))); box.appendChild(row); pics.appendChild(box); } row.appendChild(v); } }); }, p);
      }, Promise.resolve()).then(function () { if (me === turn && l.length > few) pics.appendChild(h('p.soft', null, 'and ' + (l.length - few) + (l.length - few === 1 ? ' more slide' : ' more slides'))); }, function () { if (me === turn) pics.appendChild(h('p.soft', null, 'No preview here.')); });
    }
    var b = boardOf(c), cards = usable(b), text = h('textarea', { rows: 8, maxlength: 1000, 'aria-label': 'Message', oninput: keep(function () { c.text = this.value; }) }); text.value = c.text;
    function check(s) { return h('label.check', null, h('input', { type: 'checkbox', checked: c.cards.indexOf(s.id) >= 0, onchange: function () { var id = s.id; c.cards = c.cards.filter(function (x) { return x !== id; }); if (this.checked) c.cards.push(id); d.save(); draw(); } }), d.label(s)); }
    var p = c.plan, kinds = [[null, 'No reminder'], ['once', 'One day'], ['week', 'Every week']], tomorrow = new Date(Date.now() + 86400000), iso = tomorrow.getFullYear() + '-' + ('0' + (tomorrow.getMonth() + 1)).slice(-2) + '-' + ('0' + tomorrow.getDate()).slice(-2);
    body.textContent = '';
    body.appendChild(h('div.cedit', null, h('div.cform', null,
      h('h3', null, 'Name'), h('input', { value: c.name, maxlength: 50, 'aria-label': 'Name of the post', oninput: function () { c.name = this.value.trim() || 'Post'; page.querySelector('h1').textContent = c.name; d.save(); } }),
      h('h3', null, 'Slides'), h('select', { 'aria-label': 'Board', onchange: function () { c.board = this.value; c.cards = usable(boardOf(c)).slice(0, 1).map(function (s) { return s.id; }); d.save(); edit(c); } }, !b && h('option', { value: '', selected: true }, 'Choose a board'), d.state().shows.filter(function (x) { return usable(x).length; }).map(function (x) { return h('option', { value: x.id, selected: x === b }, x.name); })), cards.map(check),
      h('h3', null, 'Share them as'), seg('kind', [['pic', 'Pictures'], ['video', 'Video'], ['text', 'Only the message']]),
      c.kind === 'video' && h('div', null, h('p.soft', null, 'With movement and music. Parts are cut between slides.'), h('h3', null, 'Longest video'), seg('most', [[30, '30 seconds'], [60, '60 seconds'], [0, 'As long as each app takes']])),
      c.kind !== 'text' && h('div', null, h('h3', null, 'Where it goes'), h('p.soft', null, 'Choose as many as you like. Each one gets its own size.'), formats.chooser(c.formats, function () { d.save(); draw(); }), h('div.buttons', null, h('button', { onclick: function () { formats.manage(function () { edit(c); }); } }, 'Change this list'))),
      h('h3', null, 'Message'), text, h('p.soft', null, 'Words between *stars* are bold in WhatsApp. Other apps get them without the stars.'), h('div.buttons', null, h('button', { onclick: function () { if (!boardOf(c)) return; c.text = write(c); text.value = c.text; d.save(); talk(); } }, 'Write it from the slides')),
      h('h3', null, 'Link (optional)'), h('input', { value: c.link, inputmode: 'url', autocapitalize: 'off', placeholder: 'For example your menu online', 'aria-label': 'Link', onchange: keep(function () { var v = this.value.trim(); if (v && !/^[a-z]+:\/\//i.test(v)) v = 'https://' + v; this.value = c.link = v; }) }),
      h('h3', null, 'Code (optional)'), h('input', { value: c.code, maxlength: 20, autocapitalize: 'characters', placeholder: 'For example FRIDAY10', 'aria-label': 'Code', oninput: keep(function () { c.code = this.value.trim().replace(/\*/g, ''); }) }), h('p.soft', null, 'Customers show it at the till, so you can count how many came because of this post.'),
      h('h3', null, 'When'), h('div.seg', null, kinds.map(function (x) { var mine = (p ? p.kind : null) === x[0]; return h('button' + (mine ? '.on' : ''), { 'aria-pressed': String(mine), onclick: function () { c.plan = x[0] ? Object.assign({ date: iso, days: [5], time: '11:00' }, p || {}, { kind: x[0] }) : null; c.set = Date.now(); d.save(); edit(c); if (x[0] && !d.state().remind) remind(true).then(said); else sync(false); } }, x[1]); })),
      p && h('div.cwhen', null, p.kind === 'once' ? h('label', null, 'Day', h('input', { type: 'date', value: p.date, onchange: plan(function () { p.date = this.value; }) })) : h('div.cdays', { role: 'group', 'aria-label': 'Days' }, DAYS.map(function (x) { return h('button' + (p.days.indexOf(x[0]) >= 0 ? '.on' : ''), { 'aria-pressed': String(p.days.indexOf(x[0]) >= 0), onclick: plan(function () { var i = p.days.indexOf(x[0]); if (i < 0) p.days.push(x[0]); else p.days.splice(i, 1); this.classList.toggle('on', i < 0); this.setAttribute('aria-pressed', String(i < 0)); }) }, x[1]); })),
        h('label', null, 'Time', h('input', { type: 'time', value: p.time, onchange: plan(function () { if (this.value) p.time = this.value; }) })), p.kind === 'week' && h('label', null, 'Until (optional)', h('input', { type: 'date', value: p.till || '', onchange: plan(function () { p.till = this.value; }) }))),
      next), h('div.cview', null, h('span.lab', null, 'What people get'), h('div.bubble', null, pics, words))));
    draw(); talk(); said(); page.scrollTop = 0;
  }

  // Makes the pictures or videos, then hands them to the app that the person chooses.
  function send(c) {
    var b = boardOf(c), cards = chosen(c), msg = campaignPlan.message(c), job = { stop: false }, note = h('p.soft', { role: 'status' }, 'Getting it ready…'), bar = h('progress', { max: 1, value: 0 }), box = h('div'), base = (c.name.replace(/[^\w \-]+/g, '').trim() || 'post').slice(0, 60);
    if (!b) { edit(c); return d.toast('Choose a board first.', true); }
    if (c.kind !== 'text' && !cards.length) { edit(c); return d.toast('Choose at least one slide.', true); }
    if (c.kind !== 'text' && !goals(c).length) { edit(c); return d.toast('Choose where it goes.', true); }
    if (c.kind === 'text' && !msg) { edit(c); return d.toast('Write a message first.', true); }
    d.dialog('Share “' + c.name + '”', h('div.csend', null, note, bar, box), true);
    (function watch() { if (!note.isConnected) { job.stop = true; return; } setTimeout(watch, 500); })();
    var sets = c.kind === 'text' ? [] : setsOf(c);
    function named(g, i, n, end) { return base + (sets.length > 1 ? ' ' + g.tag : '') + (n > 1 ? ' ' + (i + 1) + ' of ' + n : '') + end; }
    // Every set of the same size is made once, one after the other.
    function each(make) { return sets.reduce(function (p, g, i) { return p.then(function (l) { if (job.stop) throw new Error('stop'); return make(g, i).then(function (f) { return l.concat([{ set: g, files: f }]); }); }); }, Promise.resolve([])); }
    function pictures() {
      var show = out(c), n = 0, of = cards.length * sets.length;
      return each(function (g) { return cards.reduce(function (p, s, i) { return p.then(function (l) { if (job.stop) throw new Error('stop'); return d.video.picture(show, s, [g.w, g.h]).then(function (v) { return new Promise(function (ok) { v.toBlob(function (x) { bar.value = ++n / of; l.push({ blob: x, name: named(g, i, cards.length, '.jpg'), view: v }); ok(l); }, 'image/jpeg', .92); }); }); }); }, Promise.resolve([])); });
    }
    function videos() {
      if (typeof VideoEncoder === 'undefined') throw new Error('This device can’t make videos. Choose Pictures instead.');
      var show = out(c); return d.video.round(show, c.cards, show.at).then(function (r) { return d.video.sound().then(function (snd) {
        var total = 0; r.forEach(function (x) { total += x.secs; }); sets = formatList.groups(goals(c), true, c.most === undefined ? 30 : c.most, total);
        return each(function (g, i) { return d.video.make(show, r, { tall: [g.w, g.h], turn: 0, most: g.secs, bits: 3e6, mark: true, times: 0, sound: snd }, function (f) { bar.value = (i + f) / sets.length; note.textContent = 'Making ' + (sets.length > 1 ? 'video ' + (i + 1) + ' of ' + sets.length : 'the video') + ', ' + Math.round(f * 100) + ' %. Keep this window open.'; }, job).then(function (l) { return l.map(function (v, k) { return { blob: v.blob, name: named(g, k, l.length, '.mp4') }; }); }); });
      }); });
    }
    Promise.resolve().then(function () { return fontsReady(); }).then(function () { return c.kind === 'pic' ? pictures() : c.kind === 'video' ? videos() : []; }).then(function (made) { bar.hidden = true; if (!job.stop) ready(made); }).catch(function (e) { bar.hidden = true; if (e.message === 'stop') return; note.className = 'error'; note.textContent = e.message === 'codec' ? 'This device can’t write MP4 videos. Choose Pictures instead.' : /^This/.test(e.message) ? e.message : 'It could not be made. ' + (e.message || ''); });
    function copy(what, blob) {
      var done = function () { d.toast('Copied. Now paste it in your app.'); }, no = function () { d.toast(blob ? 'Copying is not possible here. Press Save instead.' : 'Copying is not possible here. Select the message and copy it.', true); };
      if (!navigator.clipboard) return no();
      if (!blob) return navigator.clipboard.writeText(what).then(done, no);
      if (!window.ClipboardItem) return no(); try { navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise(function (ok) { what.toBlob(ok, 'image/png'); }) })]).then(done, no); } catch (e) { no(); }
    }
    function ready(made) {
      note.textContent = host.canSend ? 'Everything is ready. Choose the app, and post it there.' : 'Everything is ready. You post it yourself, in the app you choose.';
      var mine = goals(c).map(function (f) { return f.app; }), apps = APPS.filter(function (a) { return c.kind === 'text' || mine.indexOf(a[0]) >= 0; }); if (!apps.length) apps = APPS;
      function rows(files) { return files.map(function (f) { var u = URL.createObjectURL(f.blob); return h('div.vidrow', null, f.view ? h('img', { src: u, alt: '' }) : h('video', { src: u, controls: true, playsinline: true, preload: 'metadata' }), h('div', null, h('b', null, f.name), f.view && !host.canSend && h('button', { onclick: function () { copy(f.view, true); } }, 'Copy the picture'), h('button', { onclick: function () { host.saveVideo(f.blob, f.name).then(function (r) { if (r === 'ok') d.toast('Saved'); else if (r === 'error') d.toast('The file could not be saved.', true); }); } }, 'Save'))); }); }
      var sent = h('button' + (host.canSend ? '' : '.primary'), { onclick: function () { c.done = Date.now(); c.sent = (c.sent || 0) + 1; d.save(); sync(false); d.close(); d.toast('Noted as shared.'); open(); } }, 'It is shared');
      var bare = campaignPlan.plain(msg), step = h('div'), list = h('div');
      function hand(files, t) { return function () { host.sendFiles(files, t).then(function (r) { if (r !== 'ok') d.toast('There is no app here to share it with.', true); }); }; }
      function set(m) { return h('div.pset', null, made.length > 1 ? h('h4', null, names(m.set)) : null, host.canSend ? h('div.buttons', null, h('button.primary', { onclick: hand(m.files, bare) }, 'Share to an app'), msg && msg !== bare && m.set.formats.some(function (f) { return f.app === 'WhatsApp'; }) && h('button', { onclick: hand(m.files, msg) }, 'Share to WhatsApp')) : null, rows(m.files)); }
      function app(i) {
        var a = apps[i], wa = a[0] === 'WhatsApp', t = wa ? msg : bare, n = c.kind === 'pic' ? 'picture' : 'video', mineOnly = made.filter(function (m) { return m.set.formats.some(function (f) { return f.app === a[0]; }); }); if (!mineOnly.length) mineOnly = made; step.textContent = ''; list.textContent = '';
        [apps.length > 1 ? h('div.seg.apps', { role: 'group', 'aria-label': 'App' }, apps.map(function (x, k) { return h('button' + (k === i ? '.on' : ''), { 'aria-pressed': String(k === i), onclick: function () { app(k); } }, x[0]); })) : null,
          h('div.buttons', null, h('a.btn', { href: a[1] + (a[2] && t ? a[2] + encodeURIComponent(t) : ''), target: '_blank', rel: 'noopener noreferrer' }, 'Open ' + a[0] + (a[2] && t ? ' with the message' : '')), t && h('button', { onclick: function () { copy(t); } }, 'Copy the message')),
          t && !a[2] ? h('p.soft', null, 'Copy the message first, then paste it in ' + a[0] + '.') : null, a[0] === 'X' && t.length > 280 ? h('p.error', null, 'This message has ' + t.length + ' characters. Without a paid account, X takes 280.') : null, a[0] === 'Threads' && t.length > 500 ? h('p.error', null, 'This message has ' + t.length + ' characters. Threads takes 500.') : null,
          c.kind === 'text' && PICTURE.indexOf(a[0]) >= 0 ? h('p.error', null, a[0] + ' needs a picture or a video.') : null, t && h('div.bubble', null, wa ? chat(t) : h('div.words', null, t))].forEach(function (x) { if (x) step.appendChild(x); });
        if (mineOnly.length) [h('h3', null, '2. Add the ' + n + (mineOnly.length > 1 || mineOnly[0].files.length > 1 ? 's' : '')), h('p.soft', null, c.kind === 'pic' ? 'Copy it here and paste it there, or save it and attach the file.' : 'Save it here and attach the file there.'), mineOnly.map(function (m) { return h('div.pset', null, mineOnly.length > 1 ? h('h4', null, names(m.set)) : null, rows(m.files)); })].forEach(function put(x) { if (Array.isArray(x)) x.forEach(put); else list.appendChild(x); });
      }
      if (host.canSend) [c.kind === 'text' ? h('div.buttons', null, h('button.primary', { onclick: hand([], bare) }, 'Share to an app'), msg && msg !== bare && h('button', { onclick: hand([], msg) }, 'Share to WhatsApp')) : null, msg && made.length ? h('p.soft', null, 'The message is copied too. If the app leaves it out, press long in the text field and choose Paste.') : null, made.map(set), msg && h('div.bubble', null, chat(msg))].forEach(add);
      else { app(0); [h('h3', null, '1. Choose where to share it'), step, list].forEach(add); }
      add(h('h3', null, 'Done?')); add(h('div.buttons', null, sent));
    }
    function add(x) { if (Array.isArray(x)) x.forEach(add); else if (x) box.appendChild(x); }
  }
  setInterval(look, 15000);
  return { open: open, close: close, look: look, sync: sync };
}
