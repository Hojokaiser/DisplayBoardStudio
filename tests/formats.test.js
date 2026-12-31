// Social media formats: the list on the web page is the one in the app, bad lists are refused, deleted stays deleted.
const a = require('assert'), fs = require('fs'), { FORMATS: F, formatList: L } = require('../ui/formats.js'), web = fs.readFileSync(__dirname + '/../docs/formats.json', 'utf8');
a.deepEqual(L.read(web), F); a(F.list.every(L.good)); a.equal(new Set(F.list.map(f => f.id)).size, F.list.length);
for (const t of ['', '<html>', '{}', 'null', '{"on":"2027-01-01","list":[]}', '{"on":"x","list":[{}]}']) a.equal(L.read(t), null);
const f = { id: 'new-one', app: 'New', name: 'Post', w: 1000, h: 1000, secs: 0 }, n = L.read(JSON.stringify({ on: '2027-01-01', list: [f, f, null, { ...f, id: 'huge', w: 99999 }, { ...f, id: 'odd', h: 1001 }, { ...f, id: 'txt', w: '<b>' }, ...F.list] }));
a.equal(n.list.length, F.list.length + 1);
a.equal(L.all(null).length, F.list.length); a.equal(L.all({ web: n })[0].id, 'new-one'); a.equal(L.all({ web: { ...n, on: '2020-01-01' } }).length, F.list.length);
const m = { web: n, gone: ['ig-post', 'new-one'], own: [{ ...f, id: 'own-1' }] }; a(!L.all(m).some(x => m.gone.includes(x.id))); a.equal(L.all(m).pop().id, 'own-1'); a.equal(L.hidden(m).length, 2);
const by = (...ids) => F.list.filter(x => ids.includes(x.id)), nine = by('wa-status', 'ig-story', 'yt-short', 'tt-post');
a.equal(L.groups(nine, false, 30).length, 1); a.equal(L.groups(nine, true, 30).length, 1); a.deepEqual(L.groups(nine, true, 60).map(g => g.secs), [30, 60]); a.deepEqual(L.groups(nine, true, 0).map(g => g.tag), ['9x16 30s', '9x16 60s', '9x16 full', '9x16 180s']);
a.deepEqual(L.groups(nine, true, 0, 20).map(g => g.tag), ['9x16']); a.deepEqual(L.groups(nine, true, 0, 45).map(g => g.tag), ['9x16 30s', '9x16 full']);
a.deepEqual(L.groups(by('ig-post', 'fb-post', 'gb-photo'), false, 0).map(g => g.tag), ['4x5', '1x1']);
a.equal(L.ratio(1600, 900), '16:9'); a.equal(L.ratio(1000, 1500), '2:3'); a.equal(L.ratio(1000, 420), '1000 × 420');
for (const t of [true, 'post', false, undefined]) a(L.old(t).every(id => F.list.some(x => x.id === id)));
console.log('formats ok');
