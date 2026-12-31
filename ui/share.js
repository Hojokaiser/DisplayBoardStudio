'use strict';
// The phone version: makes one web file of a board, and a card with its QR code. d as in screens.js, with addPage(name, els).
function sharePart(d) {
  var MOST = 25e6; // a phone on mobile data should not load more than this
  function blobText(b) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(b); }); }
  // Pictures become as small as a phone needs; videos stay as they are.
  function inside(file) {
    return fetch('media/' + file).then(function (r) { if (!r.ok) throw new Error('gone'); return r.blob(); }).then(function (b) {
      if (VIDEO.test(file) || /\.gif$/i.test(file)) return blobText(b);
      return new Promise(function (ok, no) {
        var i = new Image();
        i.onload = function () {
          var k = Math.min(1, 1400 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
          c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ok(c.toDataURL(/\.(png|webp|avif)$/i.test(file) ? 'image/webp' : 'image/jpeg', .84));
        };
        i.onerror = no; i.src = 'media/' + file;
      });
    });
  }
  // Only what guests may see goes into the file: no links, no addresses of servers, no PINs.
  function cleaned(show, ids) {
    function tidy(s) { var c = JSON.parse(JSON.stringify(s)); if (FIELDS[c.type]) { c.rows = JSON.parse(JSON.stringify(rowsOf(s))); c.rows.forEach(function (r) { delete r.data; delete r.tags; delete r.id; delete r.unless; }); } delete c.data; delete c.tags; delete c.link; delete c.next; delete c.x0; delete c.unless; return c; }
    var out = { name: show.name, shape: show.shape, theme: show.theme, own: show.own, logo: show.logo, currency: show.currency };
    out.slides = flowOrder(show).filter(function (s) { return ids.indexOf(s.id) >= 0; }).map(function (s0) { var s = steady(show, s0), c = tidy(s), only = pathRules(show, s0); if (only.length) { c.only = calmRules(only); if (!c.only.length) return null; } if (c.els) c.els = s.els.filter(function (e) { return e.type !== 'servers'; }).map(tidy); return c; }).filter(Boolean);
    return out;
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function build(show, ids) {
    var s = cleaned(show, ids), media = {}, big = [], total = 0, parts = ['slides.css', 'web.css', 'data.js', 'credit.js', 'qr.js', 'slides.js', 'page.js', 'player.js', 'web.js'];
    return mediaOf(s).reduce(function (p, f) {
      return p.then(function () { return inside(f); }).then(function (t) { if (total + t.length > MOST) { big.push(f); return; } total += t.length; media[f] = t; }, function () { big.push(f); });
    }, Promise.resolve()).then(function () {
      var lost = []; s.slides = s.slides.filter(function (c) { var no = c.type === 'advert' && c.media && big.indexOf(c.media.file) >= 0; if (no) lost.push(c.name || c.title || 'A card'); return !no; });
      return Promise.all(parts.map(function (f) { return fetch(f).then(function (r) { if (!r.ok) throw new Error('gone'); return r.text(); }); })).then(function (t) {
        function all(end) { return t.filter(function (x, i) { return parts[i].slice(-end.length) === end; }).join('\n'); }
        var css = all('.css').replace(/@font-face\{[^}]*\}/g, ''), js = 'var VIDEO = ' + VIDEO + ';\n' + all('.js').replace(/<\/script/g, '<\\/script');
        var data = JSON.stringify({ show: s, media: media }).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
        return { lost: lost, big: big.length, count: s.slides.length, text: '<!DOCTYPE html>\n<html lang="">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>' + esc(show.name) + '</title>\n<style>' + css + '</style>\n</head>\n<body>\n<main id="pages"></main>\n<nav id="nav"><button id="back" aria-label="Back">‹</button><div id="dots"></div><button id="next" aria-label="Next">›</button></nav>\n<script>\nvar WEB = ' + data + ';\n' + js + '\n</script>\n</body>\n</html>\n' };
      });
    });
  }
  function dialog() {
    var show = d.show(), cards = flowOrder(show).filter(function (s) { return !s.hidden && s.type !== 'servers'; }), picked = {}, note = h('p', { role: 'status' });
    // What is meant for the team stays out unless someone ticks it.
    cards.forEach(function (s) { picked[s.id] = /^(menu|advert|page)$/.test(s.type); });
    var link = h('input', { inputmode: 'url', autocapitalize: 'off', value: show.web || '', placeholder: 'https://…', 'aria-label': 'Link to the phone version' });
    function say(t, bad) { note.textContent = t; note.className = bad ? 'error' : 'good'; }
    function save(look) {
      var ids = cards.filter(function (s) { return picked[s.id]; }).map(function (s) { return s.id; }); if (!ids.length) return say('Choose at least one card.', true);
      say('Making it…');
      build(show, ids).then(function (r) {
        var more = r.lost.length ? ' Too big for phones, so left out: ' + r.lost.join(', ') + '.' : r.big ? ' Some pictures or videos were too big and are left out.' : '';
        if (look) { say(more.trim(), !!more); return preview(r.text); }
        return host.saveFile(r.text, (show.name.replace(/[^\w \-]+/g, '').trim() || 'menu') + '.html').then(function (a) { if (a === 'ok') say('Saved.' + more, !!more); else say(a === 'error' ? 'The file could not be saved.' : '', true); });
      }).catch(function () { say('That did not work. Is there enough free space?', true); });
    }
    function preview(text) {
      return host.prepareFile(text).then(function () {
        var f = h('iframe', { src: 'api/web', title: 'Phone version', sandbox: 'allow-scripts' });
        var s = h('div.shade.phone', { onclick: function (e) { if (e.target === s) s.remove(); } }, h('div', null, f, h('button', { onclick: function () { s.remove(); } }, 'Close'))); document.body.appendChild(s);
      });
    }
    d.dialog('Phone version', h('div', null, h('p', null, 'Guests scan a QR code and swipe through your board on their own phone. It is the same board, so there is nothing to design twice.'),
      h('h3', null, '1. Choose what guests may see'), cards.length ? cards.map(function (s) { return h('label.check', null, h('input', { type: 'checkbox', checked: picked[s.id], onchange: function () { picked[s.id] = this.checked; } }), s.title || s.name || 'Card'); }) : h('p.soft', null, 'Add a card first.'),
      h('div.buttons', null, h('button', { onclick: function () { save(true); } }, 'See it'), h('button.primary', { onclick: function () { save(false); } }, 'Save the web file')), note,
      h('h3', null, '2. Put the file online'), h('p.soft', null, 'Upload it to your website or any web hosting. It is one file with everything inside. A shared folder such as Dropbox mostly shows a download instead of the page. Anyone who has the link can see it.'),
      h('h3', null, '3. Show the QR code'), h('form.connect', { onsubmit: function (e) {
        e.preventDefault(); var u = link.value.trim(); if (u && !/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
        if (!/^https?:\/\/[^\s]+\.[^\s]+$/.test(u)) return say('Paste the link of the file first.', true);
        if (!qrCode(u)) return say('That link is too long for a QR code.', true);
        d.addQr(u);
      } }, link, h('button', { type: 'submit' }, 'Add a card with the code')),
      h('p.soft', null, 'When prices change, save the file again and replace it online. The QR code stays the same.')));
  }
  return { dialog: dialog, build: build };
}
