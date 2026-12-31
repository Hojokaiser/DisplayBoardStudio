// Only works whose own record says CC0 are ever offered.
const a = require('assert'), fs = require('fs'); global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const load = answer => { global.host = { fetch: u => answer(u) }; return new Function('host', fs.readFileSync(__dirname + '/../ui/free.js', 'utf8') + ';return freePart({})')(global.host); };
const pic = (t, license) => ({ title: t, license, url: 'https://x.test/' + t + '.jpg', creator: 'Ann' }), wiki = (t, l, i) => ({ index: i, title: 'File:' + t + '.jpg', imageinfo: [{ mime: 'image/jpeg', width: 2000, url: 'https://w.test/' + t, descriptionurl: 'https://w.test/p', extmetadata: l ? { LicenseShortName: { value: l }, Artist: { value: '<a href="x">Bob</a>' } } : {} }] });
(async () => {
  let f = load(async () => JSON.stringify({ results: [pic('good', 'cc0'), pic('by', 'by'), pic('nc', 'by-nc'), pic('none')] })); a.deepEqual((await f.search('image', 'q', 1)).map(r => r.title), ['good']);
  f = load(async u => { if (/openverse/.test(u)) throw new Error('error 429'); return JSON.stringify({ query: { pages: { 1: wiki('good', 'CC0', 1), 2: wiki('sa', 'CC BY-SA 4.0', 2), 3: wiki('none', '', 3) } } }); });
  const l = await f.search('image', 'q', 1); a.deepEqual(l.map(r => [r.title, r.by]), [['good', 'Bob']]);
  const m = { file: 'a.jpg' }; a.equal(f.used({ logo: m, slides: [{ media: m }, { els: [{ media: { file: 'b.png' } }] }], music: { file: 'c.mp3' } }).length, 3); console.log('free ok');
})();
