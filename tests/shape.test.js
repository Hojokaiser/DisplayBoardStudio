// A board on a screen of another shape: nothing may leave the page or lie on something it did not lie on before.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert'), read = f => fs.readFileSync(path.join(__dirname, '../ui', f), 'utf8');
const page = read('page.js'), player = read('player.js');
vm.runInThisContext(page.slice(page.indexOf('function otherShape'), page.indexOf('function drawPage(')));
vm.runInThisContext(player.slice(player.indexOf('function baseOf'), player.indexOf('function noticeOn')));
const start = page.indexOf('LAYOUTS = '); vm.runInThisContext('var LAYOUTS = ' + page.slice(start + 10, page.indexOf('\n};', start) + 3));
const hits = (a, b) => a.x + a.w > b.x + .1 && b.x + b.w > a.x + .1 && a.y + a.h > b.y + .1 && b.y + b.h > a.y + .1;
for (const name in LAYOUTS) for (const tall of [true, false]) {
  const els = LAYOUTS[name].map((l, i) => Object.assign({ id: 'e' + i, type: l[0], x: l[1], y: l[2], w: l[3], h: l[4] }, l[5])), out = otherShape(els, tall);
  assert.equal(out.length, els.length);
  out.forEach((e, i) => {
    assert(e.x >= -.6 && e.y >= -.6 && e.x + e.w <= 101 && e.y + e.h <= 101, name + ' leaves the page: ' + JSON.stringify(e));
    out.forEach((o, j) => { if (j > i && hits(e, o)) assert(hits(els[i], els[j]), name + ' overlaps now: ' + e.type + ' ' + o.type); });
    if (e.type === 'qr' && e !== els[i]) assert(Math.abs(e.h / e.w - (tall ? 9 / 16 : 16 / 9)) < .01, 'QR code is square');
  });
}
assert.equal(turnOf({ turn: 'right' }, { shape: 'wide' }, 1920, 1080), 90); assert.equal(turnOf({ turn: '' }, { shape: 'turned' }, 1920, 1080), 90);
assert.equal(turnOf({ turn: 'no' }, { shape: 'turned' }, 1920, 1080), 0); assert.equal(turnOf({ turn: '' }, { shape: 'tall' }, 1080, 1920), 0);
assert.deepEqual(fitTo({ shape: 'wide' }, 1080, 1920, true), { tall: true, w: 1080, h: 1920 }); assert.equal(fitTo({ shape: 'wide', keep: true }, 1080, 1920, true).tall, false);
console.log('shapes ok');
