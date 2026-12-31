// Billboards: the advice for drivers, the size of a board and where it goes on the output.
const b = require('../ui/billboard.js'), p = require('../ui/player.js'), a = require('assert'), lv = m => b.advice(m).map(x => x[0]).join();
const good = { words: 4, small: 260, high: 1080, dots: 400, tall: 0, secs: 15, pale: false, moves: false };
a.equal(lv(good), 'ok'); a.equal(lv({ ...good, words: 9 }), 'wait'); a.equal(lv({ ...good, small: 60, dots: 144 }), 'bad'); a.equal(lv({ ...good, moves: true }), 'ok'); a.equal(lv({ ...good, moves: true, still: true }), 'bad');
a.equal(lv({ ...good, pale: true }), 'warn'); a.equal(lv({ ...good, words: 0, small: 1e9 }), 'ok'); a.equal(lv({ ...good, empty: true }), 'warn'); a.equal(lv({ ...good, asked: 10 }), 'warn');
// Fixing: the empty box goes and the words take its room; nothing to do gives null; the card itself is never touched.
const card = { id: 'a', secs: 8, els: [{ type: 'text', x: 4, y: 10, w: 58, h: 40, color: 'accent', loop: 'pulse' }, { type: 'media', x: 66, y: 0, w: 34, h: 100 }] }, before = JSON.stringify(card), fixed = b.fix(card, { ...good, empty: true, asked: 10, still: true, pale: true });
a.equal(JSON.stringify(card), before); a.equal(fixed.els.length, 1); a.deepEqual([fixed.els[0].x, fixed.els[0].w, fixed.secs, fixed.els[0].color, fixed.els[0].loop], [4, 92, 10, undefined, undefined]); a.equal(b.fix(fixed, { ...good, asked: 10, still: true }), null); a.equal(b.fix(card, good), null);
a.equal(b.fix({ id: 'b', secs: 8, els: [{ type: 'media', x: 0, y: 0, w: 100, h: 100 }] }, { ...good, words: 0, empty: true }), null);
Object.values(b.screens).flat().forEach(x => { a(x[1] >= 64 && x[2] >= 64 && (!x[6] || x[7] < x[8])); if (x[3]) a(Math.abs(x[1] / x[2] / (x[3] / x[4]) - 1) < .1, x[0]); });
a.deepEqual(p.baseOf({ shape: 'wide' }), [1920, 1080]); a.deepEqual(p.baseOf({ shape: 'turned' }), [1080, 1920]); a.deepEqual(p.baseOf({ shape: 'wide', bill: { w: 1400, h: 400 } }), [3780, 1080]); a.deepEqual(p.baseOf({ shape: 'tall', bill: { w: 400, h: 800 } }), [1080, 2160]);
a.deepEqual(p.fitTo({ shape: 'wide', bill: { w: 1400, h: 400 }, keep: true }, 1920, 1080, true), { tall: false, w: 3780, h: 1080 }); a.deepEqual(p.fitTo({ shape: 'wide' }, 1400, 400, true), { tall: false, w: 3780, h: 1080 });
a.deepEqual(p.areaOf('dots:1400x400+10+20'), { w: 1400, h: 400, x: 10, y: 20, fill: false }); a.deepEqual(p.areaOf('fill:400x800'), { w: 400, h: 800, x: 0, y: 0, fill: true }); a.equal(p.areaOf('right'), null); a.equal(p.areaOf(''), null);
a.equal(p.turnOf({ turn: 'dots:1400x400' }, { shape: 'turned' }, 1920, 1080), 0);
a.deepEqual([b.dots(6, 5), b.dots(3, 5), b.dots(12, 10), b.dots(3, 2.5)], [1200, 600, 1200, 1200]);
a.equal(lv({ ...good, tall: 3 }), 'ok');
console.log('billboard ok');
