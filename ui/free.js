'use strict';
// Free pictures and music, found through Openverse and, when that is busy, Wikimedia Commons.
// Only works that anyone may use for anything without naming the maker (CC0) are asked for.
// What is taken keeps a record of its licence: src {from, by, lic, lib, on}. d: {dialog, show, toast}
function freePart(d) {
  var DAY = 864e5, IDEAS = { image: ['Burger', 'Coffee', 'Breakfast', 'Pizza', 'Salad', 'Cake', 'Beer', 'Team', 'Office', 'Shop', 'Flowers', 'Nature'], audio: ['Happy', 'Piano', 'Guitar', 'Jazz', 'Lofi', 'Upbeat', 'Christmas', 'Calm'] };
  // The same search again within a week is answered from here: the libraries allow only a few a day.
  function kept() { try { return JSON.parse(localStorage.getItem('free') || '{}'); } catch (e) { return {}; } }
  function keep(k, list) { var a = kept(); Object.keys(a).forEach(function (x) { if (Date.now() - a[x].at > 7 * DAY) delete a[x]; }); a[k] = { at: Date.now(), list: list }; try { localStorage.setItem('free', JSON.stringify(a)); } catch (e) { try { localStorage.removeItem('free'); } catch (x) { /* no room: search again next time */ } } }
  function plain(t) { return String(t || '').replace(/<[^>]*>/g, ' ').replace(/^File:|\.(jpe?g|png|webp|gif|tiff?|wav|ogg|oga|mp3|flac|opus|aiff?)$/gi, '').replace(/[_\s]+/g, ' ').trim().slice(0, 80); }
  function openverse(kind, q, page) {
    return host.fetch('https://api.openverse.org/v1/' + (kind === 'image' ? 'images' : 'audio') + '/?q=' + encodeURIComponent(q) + '&page_size=20&page=' + page + '&license=' + (kind === 'image' ? 'cc0&size=large,medium' : 'cc0&length=short,medium')).then(function (t) {
      return JSON.parse(t).results.map(function (r) {
        var u = r.url || ''; if (!/^https:\/\//.test(u) || r.license !== 'cc0') return null; // never trust the question alone
        return kind === 'image' ? { url: u, small: /staticflickr\.com/.test(u) ? u.replace(/(_[a-z])?\.jpg$/, '_n.jpg') : r.thumbnail || u, title: plain(r.title), by: plain(r.creator), from: r.foreign_landing_url }
          : (r.duration || 0) >= 12000 && { url: u, title: plain(r.title), by: plain(r.creator), secs: r.duration / 1000, from: r.foreign_landing_url };
      }).filter(Boolean);
    });
  }
  function commons(kind, q, page) {
    return host.fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20&gsroffset=' + (page - 1) * 20 + '&gsrsearch=' + encodeURIComponent(q + ' filetype:' + (kind === 'image' ? 'bitmap' : 'audio') + ' haswbstatement:P275=Q6938433') + '&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiextmetadatafilter=LicenseShortName%7CArtist&iiurlwidth=1920').then(function (t) {
      var a = JSON.parse(t); if (a.error) throw new Error('busy');
      var p = a.query && a.query.pages || {};
      return Object.keys(p).map(function (k) { return p[k]; }).sort(function (x, y) { return x.index - y.index; }).map(function (x) {
        var i = x.imageinfo && x.imageinfo[0], m = i && i.extmetadata || {}; if (!i || !/^CC0/.test((m.LicenseShortName || {}).value || '')) return null; var by = plain((m.Artist || {}).value);
        if (kind === 'image') return /jpeg|png|webp/.test(i.mime) && i.width >= 800 ? { url: i.thumburl || i.url, small: (i.thumburl || i.url).replace(/\/\d+px-/, '/330px-'), title: plain(x.title), by: by, from: i.descriptionurl } : null;
        return !/midi/.test(i.mime) && i.duration >= 12 && i.duration < 600 && i.size < 25e6 ? { url: i.url, title: plain(x.title), by: by, secs: i.duration, from: i.descriptionurl } : null;
      }).filter(Boolean);
    });
  }
  function search(kind, q, page) {
    var k = 'cc0 ' + kind + ' ' + page + ' ' + q.toLowerCase(), old = kept()[k]; if (old && Date.now() - old.at < 7 * DAY) return Promise.resolve(old.list);
    return openverse(kind, q, page).catch(function (e) { return commons(kind, q, page).catch(function () { throw e; }); }).then(function (l) { keep(k, l); return l; });
  }
  var ENDS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'application/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'audio/mp4': 'm4a' };
  // The first bytes tell what a file really is.
  function endOf(b, kind) {
    return b.slice(0, 12).arrayBuffer().then(function (a) {
      var s = String.fromCharCode.apply(null, new Uint8Array(a));
      var e = /^\xff\xd8/.test(s) ? 'jpg' : /^\x89PNG/.test(s) ? 'png' : /^GIF8/.test(s) ? 'gif' : /^RIFF.{4}WEBP/.test(s.replace(/[\r\n]/g, '.')) ? 'webp' : /^OggS/.test(s) ? 'ogg' : /^RIFF/.test(s) ? 'wav' : /^fLaC/.test(s) ? 'flac' : /^ID3|^\xff[\xe2-\xff]/.test(s) ? 'mp3' : s.slice(4, 8) === 'ftyp' ? 'm4a' : '';
      if (!e || /jpg|png|gif|webp/.test(e) !== (kind === 'image')) throw new Error('type'); return e;
    });
  }
  function get(kind, r) { return host.grab(r.url).then(function (b) { return endOf(b, kind).then(function (e) { return new File([b], (r.title || 'free') + '.' + e, { type: b.type }); }); }); }
  // Gives [{file, name}] as host.pick does; an empty list if the window is closed.
  function open(kind) {
    return new Promise(function (ok) {
      var audio = kind === 'audio', words = h('input', { type: 'search', placeholder: audio ? 'Happy, piano, jazz…' : 'Burger, coffee, team…', 'aria-label': 'What are you looking for?', enterkeyhint: 'search' }), list = h('div.' + (audio ? 'tracks' : 'pics')), note = h('p.soft', { role: 'status' }), more = h('button', { hidden: true, onclick: function () { run(at + 1); } }, 'Show more');
      var at = 1, asked = '', turn = 0, player1 = null, busy = false, urls = [];
      function quiet() { if (player1) { player1.pause(); player1 = null; } [].forEach.call(list.querySelectorAll('.playing'), function (b) { b.classList.remove('playing'); b.textContent = 'Listen'; }); }
      function say(t, bad) { note.textContent = t; note.className = bad ? 'error' : 'soft'; }
      function take(r, el) {
        if (busy) return; busy = true; quiet(); el.classList.add('busy'); say('Getting it…');
        get(kind, r).then(function (f) { return audio ? host.putSound(f, f.name.replace(/^.*\./, '')).then(function (file) { return [{ file: file, name: r.title }]; }) : host.addFiles([f], function () {}); }).then(function (l) { return l.map(function (m) { if (m.file) m.src = { from: r.from || r.url, by: r.by || '', lic: 'CC0 1.0', lib: /wikimedia/.test(r.url) ? 'Wikimedia Commons' : 'Openverse', on: today() }; return m; }); })
          .then(function (l) { ok(l); close(); }, function () { say('That one could not be loaded. Please try another.', true); }).then(function () { busy = false; el.classList.remove('busy'); });
      }
      function row(r) {
        if (!audio) {
          var b = h('button.pic', { title: r.title, 'aria-label': r.title || 'Picture', onclick: function () { take(r, b); } });
          host.grab(r.small).then(function (x) { if (!b.isConnected) return; var u = URL.createObjectURL(x), i = h('img', { alt: '' }); urls.push(u); i.onerror = function () { b.remove(); }; i.src = u; b.appendChild(i); }).catch(function () { b.remove(); });
          return b;
        }
        var play = h('button', { onclick: function () {
          var on = play.classList.contains('playing'); quiet(); if (on) return;
          play.classList.add('playing'); play.textContent = 'Stop'; var a = player1 = new Audio();
          host.grab(r.url).then(function (x) { if (player1 !== a) return; var u = URL.createObjectURL(x); urls.push(u); a.src = u; a.onended = quiet; return a.play(); }).catch(function () { if (player1 === a) { quiet(); say('That one could not be loaded. Please try another.', true); } });
        } }, 'Listen'), t = h('div.track', null, play, h('div', null, h('b', null, r.title || 'Without a name'), h('span.soft', null, Math.floor(r.secs / 60) + ':' + ('0' + Math.round(r.secs % 60)).slice(-2) + (r.by ? ' · ' + r.by : ''))), h('button.primary', { onclick: function () { take(r, t); } }, 'Use it'));
        return t;
      }
      function run(page) {
        var q = page > 1 ? asked : words.value.trim(); if (!q) return; asked = q; at = page; var mine = ++turn;
        if (page === 1) { quiet(); list.textContent = ''; } more.hidden = true; say('Searching…');
        search(kind, q, page).then(function (l) {
          if (mine !== turn) return; l.forEach(function (r) { list.appendChild(row(r)); }); more.hidden = l.length < 8 || page > 5;
          say(l.length ? audio ? 'Listen first, then press “Use it”.' : 'Press a picture to use it.' : page > 1 ? 'That is all.' : 'Nothing found. Try another word, in English if you can.');
        }, function (e) { if (mine === turn) say(/error 429|error 403/.test(e.message) ? 'The free library has had enough searches from this internet connection today. Please try again tomorrow, or use the ideas you searched before.' : e.message === 'busy' ? 'The free library is busy. Please try again in a minute.' : 'The free library can’t be reached. ' + e.message, true); });
      }
      var close = d.dialog(audio ? 'Free music' : 'Free pictures', h('div', null, h('form.find', { onsubmit: function (e) { e.preventDefault(); run(1); } }, words, h('button.primary', null, 'Search')),
        h('div.ideas', null, IDEAS[kind].map(function (w) { return h('button', { onclick: function () { words.value = w; run(1); } }, w); })), note, list, more,
        h('p.soft', null, 'All of these are royalty-free: their makers released them (CC0) for any use, also in adverts, without paying or naming anyone. The app keeps the source of each one under Boards, Licences. People or brand names in a picture can still have rights of their own. Your search words go to openverse.org or wikimedia.org.')), true);
      (function watch() { if (!list.isConnected) { quiet(); urls.forEach(function (u) { URL.revokeObjectURL(u); }); return ok([]); } setTimeout(watch, 400); })();
    });
  }
  function today() { var t = new Date(); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  // Every picture, video and song of a board, once.
  function used(show) {
    var out = [], seen = {};
    (function walk(o) { if (!o || typeof o !== 'object') return; if (typeof o.file === 'string' && !seen[o.file]) { seen[o.file] = true; out.push(o); } Object.keys(o).forEach(function (k) { walk(o[k]); }); })(show);
    return out;
  }
  function words(show) {
    return 'Pictures and music in “' + show.name + '”, ' + today() + '\n\n' + used(show).map(function (m) { return (m.name || 'Without a name') + '\n' + (m.src ? (m.src.by ? 'By ' + m.src.by + '\n' : '') + 'Licence: ' + m.src.lic + ' (https://creativecommons.org/publicdomain/zero/1.0/)\n' + m.src.from + '\nFound through ' + m.src.lib + ' on ' + m.src.on : 'Added from your own device'); }).join('\n\n') + '\n';
  }
  function licences() {
    var show = d.show(), l = used(show), own = l.filter(function (m) { return !m.src; }).length, area = h('textarea', { readonly: true, rows: 6, hidden: true, 'aria-label': 'The list as text' });
    d.dialog('Licences', h('div', null, h('p.soft', null, 'Where the pictures and music in “' + show.name + '” come from. Keep this list if someone ever asks.'),
      !l.length && h('p', null, 'This board has no pictures or music.'),
      l.map(function (m) { return h('div.partline', null, h('b', null, m.name || 'Without a name'), m.src ? h('span.soft', null, 'Royalty-free (' + m.src.lic + ')' + (m.src.by ? ' · by ' + m.src.by : '') + ' · ', host.android ? m.src.from : /^https?:/.test(m.src.from) && h('a', { href: m.src.from, target: '_blank', rel: 'noopener noreferrer' }, 'source')) : h('span.soft', null, 'Your own file')); }),
      own > 0 && h('p.warnbox', null, 'For your own files, make sure that you may use them in public. Songs from the radio, streaming or a CD usually need a licence.'),
      l.length > 0 && h('div.buttons', null, h('button', { onclick: function () {
        function byHand() { area.hidden = false; area.value = words(show); area.focus(); area.select(); d.toast('Press Ctrl+C to copy the list.'); }
        if (navigator.clipboard) navigator.clipboard.writeText(words(show)).then(function () { d.toast('Copied. Paste it into a letter or an e-mail.'); }, byHand); else byHand();
      } }, 'Copy the list')), area, h('button.quiet', { onclick: function () { fetch('licenses.txt').then(function (r) { return r.text(); }).then(function (t) { area.hidden = false; area.rows = 14; area.value = t; area.scrollTop = 0; area.scrollIntoView({ block: 'nearest' }); }); } }, 'Licences of Display Board Studio itself')), true);
  }
  return { licences: licences, used: used, pictures: function () { return open('image'); }, music: function () { return open('audio'); }, search: search };
}
