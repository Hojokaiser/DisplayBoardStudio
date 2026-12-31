// Unpacking TIFF and Photoshop data.
global.document = {}; const photo = require('../ui/photo.js'), assert = require('assert');
function pack(data) { // plain LZW, as TIFF has it
  const out = []; let bits = 0, have = 0, wide = 9, table = new Map(), next = 258, w = '';
  const put = c => { bits = (bits << wide | c) >>> 0; have += wide; while (have >= 8) { out.push(bits >>> have - 8 & 255); have -= 8; } bits &= (1 << have) - 1; };
  const code = s => s.length === 1 ? s.charCodeAt(0) : table.get(s);
  put(256);
  for (const b of data) { const c = String.fromCharCode(b); if (!w || table.has(w + c)) { w += c; continue; } put(code(w)); table.set(w + c, next++); if (next === (1 << wide) && wide < 12) wide++; if (next === 4094) { put(256); table = new Map(); next = 258; wide = 9; } w = c; }
  put(code(w)); if (++next === (1 << wide) && wide < 12) wide++; put(257); if (have) out.push(bits << 8 - have & 255); return new Uint8Array(out);
}
let x = 7; const noise = Uint8Array.from({ length: 60000 }, () => (x = x * 1103515245 + 12345 & 0x7fffffff) >> 16 & 255), flat = new Uint8Array(60000).fill(9);
for (const d of [noise, flat, noise.map(v => v & 3)]) assert.deepEqual(photo.lzw(pack(d), d.length), d);
assert.deepEqual([...photo.unpackBits(new Uint8Array([2, 1, 2, 3, 254, 9, 128, 0, 5]), 7)], [1, 2, 3, 9, 9, 9, 5]);
console.log('photo ok');
