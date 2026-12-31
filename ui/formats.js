'use strict';
// The sizes that social media apps want. The list comes with the app; a newer one is fetched from the app's web page
// (docs/formats.json) when the person opens Social media export. What the person deletes stays deleted, what they add stays.
// secs: the longest video we cut for it, on the careful side; 0: no limit known.
var FORMATS = { on: '2026-12-26', list: [
  { id: 'wa-status', app: 'WhatsApp', name: 'Status', w: 1080, h: 1920, secs: 30 },
  { id: 'ig-post', app: 'Instagram', name: 'Post', w: 1080, h: 1350, secs: 0 },
  { id: 'ig-tall', app: 'Instagram', name: 'Tall post', w: 1080, h: 1440, secs: 0 },
  { id: 'ig-story', app: 'Instagram', name: 'Story and Reel', w: 1080, h: 1920, secs: 60 },
  { id: 'fb-post', app: 'Facebook', name: 'Post', w: 1080, h: 1350, secs: 0 },
  { id: 'fb-story', app: 'Facebook', name: 'Story and Reel', w: 1080, h: 1920, secs: 60 },
  { id: 'tt-post', app: 'TikTok', name: 'Video or photo', w: 1080, h: 1920, secs: 0 },
  { id: 'yt-short', app: 'YouTube', name: 'Short', w: 1080, h: 1920, secs: 180 },
  { id: 'yt-video', app: 'YouTube', name: 'Video', w: 1920, h: 1080, secs: 0 },
  { id: 'x-post', app: 'X', name: 'Post', w: 1920, h: 1080, secs: 140 },
  { id: 'li-post', app: 'LinkedIn', name: 'Post', w: 1080, h: 1350, secs: 900 },
  { id: 'th-post', app: 'Threads', name: 'Post', w: 1080, h: 1350, secs: 0 },
  { id: 'pi-pin', app: 'Pinterest', name: 'Pin', w: 1000, h: 1500, secs: 0 },
  { id: 'gb-photo', app: 'Google Business', name: 'Photo', w: 1080, h: 1080, secs: 30 }
] };
var formatList = (function () {
  function good(f) { return !!f && /^[a-z0-9-]{1,40}$/.test(f.id) && [f.app, f.name].every(function (x) { return typeof x === 'string' && x.trim() && x.length <= 40; }) && [f.w, f.h].every(function (n) { return n % 2 === 0 && n >= 200 && n <= 3840; }) && f.w / f.h >= .3 && f.w / f.h <= 3.4 && f.secs >= 0 && f.secs <= 36000; }
  // A fetched list, checked line by line. Nothing usable gives null.
  function read(t) {
    var x; try { x = JSON.parse(t); } catch (e) { return null; } if (!x || !/^\d{4}-\d\d-\d\d$/.test(x.on) || !Array.isArray(x.list)) return null;
    var seen = {}, l = x.list.slice(0, 100).filter(function (f) { return good(f) && !seen[f.id] && (seen[f.id] = true); }).map(function (f) { return { id: f.id, app: f.app.trim(), name: f.name.trim(), w: f.w, h: f.h, secs: f.secs }; });
    return l.length ? { on: x.on, list: l } : null;
  }
  // mine: {gone: [ids], own: [formats], web: list, at}
  function base(mine) { var w = mine && mine.web; return w && w.on > FORMATS.on ? w : FORMATS; }
  function all(mine) { mine = mine || {}; return base(mine).list.filter(function (f) { return (mine.gone || []).indexOf(f.id) < 0; }).concat(mine.own || []); }
  function hidden(mine) { return base(mine).list.filter(function (f) { return ((mine || {}).gone || []).indexOf(f.id) >= 0; }); }
  function ratio(w, h) { var best = null; [[9, 16], [4, 5], [3, 4], [2, 3], [1, 1], [5, 4], [4, 3], [3, 2], [16, 9]].forEach(function (r) { if (Math.abs(w / h / (r[0] / r[1]) - 1) < .012) best = r[0] + ':' + r[1]; }); return best || w + ' × ' + h; }
  // The files to make: one set for all formats that want the same. most: the person's own longest video, 0: as long as allowed.
  // total: how long the whole video is, when known. A limit it never reaches makes no difference.
  function groups(l, video, most, total) {
    var out = []; l.forEach(function (f) {
      var s = !video ? 0 : f.secs && most ? Math.min(f.secs, most) : f.secs || most || 0; if (total && total <= s) s = 0; var g = out.filter(function (x) { return x.w === f.w && x.h === f.h && x.secs === s; })[0];
      if (g) g.formats.push(f); else out.push({ w: f.w, h: f.h, secs: s, formats: [f] });
    });
    out.forEach(function (g) { var r = ratio(g.w, g.h).replace(/ × |:/, 'x'), twin = out.some(function (x) { return x !== g && x.w === g.w && x.h === g.h; }); g.tag = r + (twin ? g.secs ? ' ' + g.secs + 's' : ' full' : ''); });
    return out;
  }
  // Posts from before this list had only a shape.
  function old(tall) { return tall === 'post' ? ['ig-post', 'fb-post'] : tall === false ? ['yt-video'] : ['wa-status', 'ig-story']; }
  return { read: read, good: good, all: all, hidden: hidden, ratio: ratio, groups: groups, old: old, base: base };
})();
if (typeof module !== 'undefined') module.exports = { FORMATS: FORMATS, formatList: formatList };

// d: {state, save, dialog, uid, toast}
function formatsPart(d) {
  var FROM = 'https://hojokaiser.github.io/DisplayBoardStudio/formats.json', DAY = 86400000;
  function mine() { var s = d.state(); return s.formats || (s.formats = {}); }
  function all() { return formatList.all(d.state().formats); }
  // Looks for a newer list. Nothing about the person or the boards is sent. Gives 'new', 'same' or 'none'.
  function fresh(now) {
    var m = mine(); if (!now && Date.now() - (m.at || 0) < DAY) return Promise.resolve('same');
    return host.fetch(FROM).then(function (t) {
      var l = formatList.read(t); if (!l) return 'none'; m = mine(); var was = JSON.stringify(formatList.base(m)); m.at = Date.now(); if (l.on > formatList.base(m).on) m.web = l; d.save(true); return JSON.stringify(formatList.base(m)) === was ? 'same' : 'new';
    }).catch(function () { return 'none'; });
  }
  function shape(f) { var k = 22 / Math.max(f.w, f.h); return h('span.fbox', { 'aria-hidden': 'true' }, h('i.fshape', { style: 'width:' + Math.round(f.w * k) + 'px;height:' + Math.round(f.h * k) + 'px' })); }
  function long(s) { return !s ? '' : s % 60 ? s + ' seconds' : s / 60 + (s === 60 ? ' minute' : ' minutes'); }
  // Buttons to choose formats. ids: the chosen ones, changed in place.
  function chooser(ids, changed) {
    var apps = {}, box = h('div.fmts'); all().forEach(function (f) { (apps[f.app] = apps[f.app] || []).push(f); });
    Object.keys(apps).forEach(function (a) {
      box.appendChild(h('div.fapp', { role: 'group', 'aria-label': a }, h('b', null, a), h('div', null, apps[a].map(function (f) {
        var on = ids.indexOf(f.id) >= 0;
        return h('button' + (on ? '.on' : ''), { 'aria-pressed': String(on), title: f.w + ' × ' + f.h + (f.secs ? ', videos up to ' + long(f.secs) : ''), onclick: function () { var i = ids.indexOf(f.id); if (i < 0) ids.push(f.id); else ids.splice(i, 1); this.classList.toggle('on', i < 0); this.setAttribute('aria-pressed', String(i < 0)); changed(); } }, shape(f), f.name + ' ', h('small', null, formatList.ratio(f.w, f.h)));
      }))));
    });
    return box;
  }
  function manage(done) {
    var box = h('div'), note = h('p.soft', { role: 'status' }); d.dialog('Social media formats', box, true); draw();
    function keep() { d.save(); draw(); done(); }
    function draw() {
      var m = mine(), gone = formatList.hidden(m), app = h('input', { maxlength: 40, placeholder: 'For example Telegram', 'aria-label': 'App' }), name = h('input', { maxlength: 40, placeholder: 'For example Channel post', 'aria-label': 'Name of the format' }), w = h('input', { type: 'number', min: 200, max: 3840, value: 1080, 'aria-label': 'Width in pixels' }), t = h('input', { type: 'number', min: 200, max: 3840, value: 1080, 'aria-label': 'Height in pixels' });
      box.textContent = ''; [h('p.soft', null, 'Delete what you don’t use. New sizes come in by themselves when an app changes them. List of ' + formatList.base(m).on + '.'),
        all().map(function (f) { return h('div.frow', null, shape(f), h('span', null, h('b', null, f.app + ' ' + f.name), h('small', null, f.w + ' × ' + f.h + (f.secs ? ', video up to ' + long(f.secs) : ''))), h('button.quiet', { 'aria-label': 'Delete ' + f.app + ' ' + f.name, onclick: function () { m = mine(); var i = (m.own || []).indexOf(f); if (i >= 0) m.own.splice(i, 1); else (m.gone = m.gone || []).push(f.id); keep(); } }, 'Delete')); }),
        !all().length && h('p', null, 'You deleted all formats.'),
        h('div.buttons', null, gone.length ? h('button', { onclick: function () { mine().gone = []; keep(); } }, 'Bring back ' + gone.length + ' deleted') : null, h('button', { onclick: function () { note.textContent = 'Looking…'; fresh(true).then(function (r) { if (r === 'new') { draw(); done(); } note.textContent = r === 'new' ? 'The list is up to date now.' : r === 'same' ? 'You have the newest list.' : 'The list could not be reached. The one you have still works.'; }); } }, 'Check for new formats')), note,
        h('h3', null, 'Add your own'), h('div.fadd', null, h('label', null, 'App', app), h('label', null, 'Name', name), h('label', null, 'Width', w), h('label', null, 'Height', t)),
        h('div.buttons', null, h('button.primary', { onclick: function () {
          var f = { id: 'own-' + String(d.uid()).toLowerCase().replace(/[^a-z0-9]/g, ''), app: app.value.trim(), name: name.value.trim() || 'Post', w: 2 * Math.round(w.value / 2), h: 2 * Math.round(t.value / 2), secs: 0 };
          if (!f.app) { app.focus(); return d.toast('Write which app it is for.', true); } if (!formatList.good(f)) return d.toast('Use a width and height from 200 to 3840, not longer than about three times the other side.', true);
          (mine().own = mine().own || []).push(f); note.textContent = ''; keep(); d.toast('Added');
        } }, 'Add'))].forEach(function add(x) { if (Array.isArray(x)) x.forEach(add); else if (x) box.appendChild(x); });
    }
  }
  return { all: all, fresh: fresh, chooser: chooser, manage: manage };
}
