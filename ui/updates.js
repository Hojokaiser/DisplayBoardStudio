'use strict';
// The list of parts, and updating them one at a time or all at once. d: {dialog, toast, screens: () => [{name, addr, key}]}
function updatesPart(d) {
  var looked = 0, PAGE = 'https://hojokaiser.github.io/DisplayBoardStudio/#get';
  var WHY1 = { file: 'That isn’t an update for Display Board Studio, or it is damaged.', sign: 'That update isn’t signed by the makers of Display Board Studio, so it was not used.', old: 'You already have this version or a newer one.', app: 'That update needs a newer Display Board Studio. Please install the whole app again.', needs: 'That update needs other updates first. Use “Update everything”.', room: 'There isn’t enough free space.' };
  function read() {
    return host.parts().then(function (t) {
      var l = t.replace(/\n+$/, '').split('\n').map(function (x) { return x.split('\t'); }), a = l.shift();
      return { address: a[0], api: +a[1], version: a[2], failed: a[3] || '', parts: l.map(function (p) { return { id: p[0], name: p[1], version: +p[2], own: +p[3], note: p[4] || '' }; }) };
    });
  }
  // The list at the update address. A line is a part; a till system, "till:" and its id; or "app", the whole app.
  function lines(me) { return !me.address ? Promise.reject(new Error('This copy has no update address.')) : host.fetch(me.address + 'list.txt').then(function (t) { return t.split('\n'); }); }
  function known() { return host.till(['list']).then(function (t) { var o = {}; JSON.parse(t).forEach(function (s) { o[s.id] = +s.version; }); return o; }).catch(function () { return {}; }); }
  // Till systems that can be added or are newer: [{id, version, file, name}]
  function tillsIn(l) { return l.map(function (x) { return x.split('\t'); }).filter(function (p) { return /^till:[a-z0-9-]+$/.test(p[0]) && p[2] === '1' && /^[\w.\-]+\.till$/.test(p[3] || ''); }).map(function (p) { return { id: p[0].slice(5), version: +p[1], file: p[3], name: p[4] || p[0].slice(5) }; }); }
  function tills() { return read().then(lines).then(tillsIn); }
  function till(n) { return read().then(function (me) { return host.fetch(me.address + n.file); }).then(function (t) { return host.till(['add', t]); }); }
  // What is newer at the update address: [{id, version, file, note, name?, till?}]. With .app: the whole app is newer.
  function look(me) {
    return Promise.all([lines(me), known()]).then(function (r) {
      var t = r[0], app = t.map(function (l) { return l.split('\t'); }).filter(function (p) { return p[0] === 'app' && /^[\d.]{8,20}$/.test(p[1]) && p[1] > me.version; })[0];
      var out = t.map(function (l) { var p = l.split('\t'); return { id: p[0], version: +p[1], api: +p[2], file: p[3], note: p[4] || '' }; }).filter(function (n) {
        return n.api === me.api && /^[\w.\-]+\.flowpart$/.test(n.file || '') && me.parts.some(function (p) { return p.id === n.id && p.version < n.version; });
      }).concat(tillsIn(t).filter(function (n) { return r[1][n.id] < n.version; }).map(function (n) { n.till = true; return n; }));
      if (app) out.app = app[1]; return out;
    });
  }
  function dialog() {
    read().then(function (me) {
      var note = h('p', { role: 'status' }), news = h('div'), tvs = d.screens();
      function say(t, bad) { note.textContent = t; note.className = bad ? 'error' : 'good'; }
      function put(blob) { return host.addPart(blob).catch(function (e) { throw new Error(WHY1[e.message] || 'The update did not work.'); }); }
      function finish() { sessionStorage.setItem('updated', '1'); location.reload(); }
      function name(id) { return me.parts.filter(function (p) { return p.id === id; })[0].name; }
      function check() {
        say('Looking for updates…');
        look(me).then(function (l) {
          news.textContent = ''; if (l.app) news.appendChild(whole(l.app)); if (!l.length) return say(l.app ? '' : 'Everything is up to date.');
          say(l.length === 1 ? 'There is 1 update.' : 'There are ' + l.length + ' updates.');
          var go = h('button.primary', { onclick: function () {
            go.disabled = true; l.reduce(function (p, n) { return p.then(function () { say('Updating ' + (n.name || name(n.id)) + '…'); return n.till ? till(n) : host.grab(me.address + n.file).then(put); }); }, Promise.resolve()).then(finish, function (e) { go.disabled = false; say(e.message, true); });
          } }, l.length === 1 ? 'Update now' : 'Update everything');
          l.forEach(function (n) { news.appendChild(h('div.partline', null, h('b', null, n.name || name(n.id)), h('span.soft', null, 'New: version ' + n.version + (n.note ? ' · ' + n.note : '')))); }); news.appendChild(go);
        }, function (e) { say('Updates can’t be checked right now. ' + e.message, true); });
      }
      d.dialog('Updates', h('div', null, h('p.soft', null, 'Display Board Studio ' + me.version + '. It is made of parts, and each can be updated without the others.'),
        me.failed && h('p.warnbox', null, 'The last update of ' + me.failed.split(' ').map(name).join(', ') + ' did not start, so the version before is back.'),
        h('div.buttons', null, me.address && h('button.primary', { onclick: check }, 'Check for updates'), h('button', { onclick: function () {
          host.pickPart().then(function (l) { if (!l.length) return; say('Updating…'); return l.reduce(function (p, f) { return p.then(function () { return /\.till$/i.test(f.name) ? f.text().then(function (t) { return host.till(['add', t]); }).catch(function (e) { throw new Error(WHY1[e.message] || e.message); }) : put(f); }); }, Promise.resolve()).then(finish); }).catch(function (e) { say(e.message, true); });
        } }, 'Use an update file')), note, news,
        h('h3', null, 'Parts'), me.parts.map(function (p) {
          var changed = p.version > p.own;
          return h('div.partline', null, h('b', null, p.name), h('span.soft', null, 'Version ' + p.version + (p.note && changed ? ' · ' + p.note : '')), changed && h('button.quiet', { onclick: function () { host.undoPart(p.id).then(finish); } }, 'Go back'));
        }),
        me.parts.some(function (p) { return p.version > p.own; }) && tvs.length > 0 && h('div', null, h('h3', null, 'Your screens'), h('p.soft', null, 'Screens show your boards with their own copy of the app. Give them the same updates.'), h('button', { onclick: function () {
          say('Updating the screens…');
          Promise.all(tvs.map(function (k) { return host.sendParts(k.addr, k.key).then(function (r) { return [k.name, r]; }); })).then(function (l) {
            var bad = l.filter(function (x) { return x[1] !== 'ok'; });
            say(bad.length ? 'Not updated: ' + bad.map(function (x) { return x[0] + (x[1] === 'none' ? ' (no answer)' : x[1] === 'key' ? ' (connect it again)' : ' (install the whole app there)'); }).join(', ') + '.' : 'All your screens are up to date.', bad.length > 0);
          });
        } }, 'Update my screens too'))));
    });
  }
  // Some changes need the program itself: then the whole app is installed again. Boards stay.
  function whole(v) { return h('p.warnbox', null, 'Version ' + v + ' of the whole app is ready. Your boards stay when you install it. ', h('a', { href: PAGE, target: '_blank', rel: 'noopener' }, 'Open the download page')); }
  // Once a day, quietly. Gives {n: how many updates there are, key: which}.
  function quietly() {
    return read().then(function (me) {
      if (me.failed) d.toast('An update did not start, so the version before is back.', true);
      if (!me.address || Date.now() - looked < 864e5) return null;
      return look(me).then(function (l) { looked = Date.now(); return { n: l.length + (l.app ? 1 : 0), key: l.map(function (n) { return n.id + n.version; }).concat(l.app || []).join() }; });
    }).catch(function () { return null; });
  }
  if (sessionStorage.getItem('updated')) { sessionStorage.removeItem('updated'); setTimeout(function () { d.toast('Updated'); }, 600); }
  return { dialog: dialog, quietly: quietly, tills: tills, till: till };
}
