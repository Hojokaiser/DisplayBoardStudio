// Cutting a board into short videos, and the MP4 file itself.
const { cutParts, mp4 } = require('../ui/mp4.js'), a = require('assert'), show = (s, m) => cutParts(s, m).map(p => p.map(b => b.card).join('')).join(' ');
a.equal(show([10, 10, 10, 10], 30), '01 23'); a.equal(show([20, 15, 10, 5, 12], 30), '0 12 34'); a.equal(show([30], 30), '0'); a.equal(show([], 30), '');
a.deepEqual(cutParts([75, 10], 30).map(p => p[0].from), [0, 25, 50, 0]);
let x = 5; const rnd = n => (x = x * 1103515245 + 12345 & 0x7fffffff) % n;
for (let i = 0; i < 300; i++) { const s = Array.from({ length: 1 + rnd(9) }, () => 2 + rnd(29)), p = cutParts(s, 30); a.ok(p.every(q => q.reduce((n, b) => n + b.secs, 0) <= 30.001)); a.deepEqual(p.flat().map(b => b.card), s.map((_, i) => i)); // never cut inside a card, never out of order
  let g = 1, t = 0; for (const v of s) { if (t + v > 30) { g++; t = 0; } t += v; } a.equal(p.length, g); } // as few as possible
const f = (n, c) => Array.from({ length: n }, (_, i) => ({ data: new Uint8Array(3 + i % 4).fill(c), key: i % 60 === 0 })), au = { rate: 48000, channels: 2, config: new Uint8Array([0x11, 0x90]), frames: f(95, 9).map(q => q.data) };
const file = Buffer.concat(mp4({ w: 1920, h: 1080, rate: 30, config: new Uint8Array([1, 100, 0, 40]), frames: f(60, 7) }, au, 2));
const boxes = (b, at, end) => { const o = []; while (at < end) { const n = b.readUInt32BE(at); a.ok(n >= 8); o.push([b.toString('latin1', at + 4, at + 8), at, at + n]); at += n; } a.equal(at, end); return o; };
const top = boxes(file, 0, file.length); a.deepEqual(top.map(b => b[0]), ['ftyp', 'moov', 'mdat']);
const walk = (n, from) => n.reduce((l, k) => l.flatMap(b => boxes(file, b[1] + 8, b[2]).filter(c => c[0] === k)), [from]);
walk(['trak', 'mdia', 'minf', 'stbl'], top[1]).forEach((s, i) => { const p = boxes(file, s[1] + 8, s[2]), co = p.find(b => b[0] === 'stco')[1] + 12, n = file.readUInt32BE(co); for (let k = 0; k < n; k++) a.equal(file[file.readUInt32BE(co + 4 + k * 4)], i ? 9 : 7); }); // every piece is where the file says it is
console.log('video ok');
