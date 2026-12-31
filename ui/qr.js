'use strict';
// QR codes (bytes, error correction M, versions 1 to 10). Gives rows of booleans, or null if the text is too long.
function qrCode(text) {
  var data = [], ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], RAW = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
  var ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  unescape(encodeURIComponent(text)).split('').forEach(function (c) { data.push(c.charCodeAt(0)); });
  var v = 1, room;
  for (; v <= 10; v++) { room = RAW[v - 1] - ECC[v - 1] * BLOCKS[v - 1]; if (data.length * 8 + (/[^\x00-\x7f]/.test(text) ? 16 : 4) + (v < 10 ? 8 : 16) <= room * 8) break; }
  if (v > 10) return null;
  var bits = [], wide = /[^\x00-\x7f]/.test(text);
  function put(x, n) { for (var i = n - 1; i >= 0; i--) bits.push(x >>> i & 1); }
  if (wide) { put(7, 4); put(26, 8); } // the text is UTF-8
  put(4, 4); put(data.length, v < 10 ? 8 : 16); data.forEach(function (b) { put(b, 8); });
  put(0, Math.min(4, room * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  for (var pad = 236; bits.length < room * 8; pad ^= 236 ^ 17) put(pad, 8);
  var bytes = []; for (var i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  function mul(a, b) { var r = 0; for (var i = 7; i >= 0; i--) { r = r << 1 ^ (r >>> 7) * 0x11D; r ^= (b >>> i & 1) * a; } return r; }
  var n = ECC[v - 1], nb = BLOCKS[v - 1], gen = [], root = 1, k, j;
  for (i = 0; i < n; i++) gen.push(0); gen[n - 1] = 1;
  for (i = 0; i < n; i++) { for (j = 0; j < n; j++) { gen[j] = mul(gen[j], root); if (j + 1 < n) gen[j] ^= gen[j + 1]; } root = mul(root, 2); }
  var short = nb - RAW[v - 1] % nb, len = Math.floor(RAW[v - 1] / nb) - n, blocks = [], at = 0;
  for (i = 0; i < nb; i++) {
    var d = bytes.slice(at, at + len + (i < short ? 0 : 1)), rem = gen.map(function () { return 0; }); at += d.length;
    d.forEach(function (b) { var f = b ^ rem.shift(); rem.push(0); gen.forEach(function (g, q) { rem[q] ^= mul(g, f); }); });
    blocks.push([d, rem]);
  }
  var out = [];
  for (i = 0; i <= len; i++) blocks.forEach(function (b) { if (i < b[0].length) out.push(b[0][i]); });
  for (i = 0; i < n; i++) blocks.forEach(function (b) { out.push(b[1][i]); });
  var S = v * 4 + 17, m = [], fixed = [];
  for (i = 0; i < S; i++) { m.push([]); fixed.push([]); for (j = 0; j < S; j++) { m[i].push(false); fixed[i].push(false); } }
  function set(x, y, on) { if (x >= 0 && y >= 0 && x < S && y < S) { m[y][x] = !!on; fixed[y][x] = true; } }
  for (i = 0; i < S; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  [[3, 3], [S - 4, 3], [3, S - 4]].forEach(function (c) { for (var y = -4; y <= 4; y++) for (var x = -4; x <= 4; x++) { var r = Math.max(Math.abs(x), Math.abs(y)); set(c[0] + x, c[1] + y, r !== 2 && r !== 4); } });
  var A = ALIGN[v - 1];
  A.forEach(function (x, a) { A.forEach(function (y, b) {
    if ((a === 0 && b === 0) || (a === 0 && b === A.length - 1) || (a === A.length - 1 && b === 0)) return;
    for (var q = -2; q <= 2; q++) for (var p = -2; p <= 2; p++) set(x + p, y + q, Math.max(Math.abs(p), Math.abs(q)) !== 1);
  }); });
  function format(mask) {
    var d = 0 << 3 | mask, r = d, i; for (i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537;
    var b = (d << 10 | r) ^ 0x5412, bit = function (i) { return b >>> i & 1; };
    for (i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (i = 0; i < 8; i++) set(S - 1 - i, 8, bit(i)); for (i = 8; i < 15; i++) set(8, S - 15 + i, bit(i)); set(8, S - 8, 1);
  }
  format(0);
  if (v >= 7) { var r = v; for (i = 0; i < 12; i++) r = r << 1 ^ (r >>> 11) * 0x1F25; var vb = v << 12 | r; for (i = 0; i < 18; i++) { var a = S - 11 + i % 3, b = Math.floor(i / 3); set(a, b, vb >>> i & 1); set(b, a, vb >>> i & 1); } }
  k = 0;
  for (var right = S - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (var w = 0; w < S; w++) for (j = 0; j < 2; j++) { var x = right - j, y = (right + 1 & 2) === 0 ? S - 1 - w : w; if (!fixed[y][x] && k < out.length * 8) { m[y][x] = !!(out[k >>> 3] >>> (7 - (k & 7)) & 1); k++; } }
  }
  var MASK = [function (x, y) { return (x + y) % 2; }, function (x, y) { return y % 2; }, function (x) { return x % 3; }, function (x, y) { return (x + y) % 3; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2; },
    function (x, y) { return x * y % 2 + x * y % 3; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2; }];
  function flip(q) { for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) if (!fixed[y][x] && MASK[q](x, y) === 0) m[y][x] = !m[y][x]; }
  function penalty() {
    var p = 0, dark = 0;
    [0, 1].forEach(function (t) { for (var y = 0; y < S; y++) { var line = ''; for (var x = 0; x < S; x++) line += (t ? m[x][y] : m[y][x]) ? '1' : '0';
      (line.match(/0{5,}|1{5,}/g) || []).forEach(function (r) { p += r.length - 2; });
      for (x = 0; x < S - 10; x++) { var z = line.substr(x, 11); if (z === '10111010000' || z === '00001011101') p += 40; } } });
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3; }
    return p + Math.floor(Math.abs(dark * 20 - S * S * 10) / (S * S)) * 10;
  }
  var best = 0, low = Infinity;
  for (i = 0; i < 8; i++) { flip(i); format(i); var c = penalty(); if (c < low) { low = c; best = i; } flip(i); }
  flip(best); format(best);
  return m;
}
if (typeof module !== 'undefined') module.exports = qrCode;
