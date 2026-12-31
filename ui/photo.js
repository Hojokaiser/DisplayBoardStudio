'use strict';
// Turns any picture into one that every screen can show: photo.ready(file) gives {blob, ext}, or fails with the reason.
// Photos are made no bigger than a 4K screen needs. Making them anew also drops the place where they were taken.
var photo = (function () {
  var MOST = 3840, PIXELS = 1.2e8;
  var EXTRA = '.heic,.heif,.tif,.tiff,.psd,.svg,.ico,.jfif,.dng,.cr2,.cr3,.nef,.nrw,.arw,.orf,.rw2,.raf,.pef,.srw';
  function fail(why) { return Promise.reject(new Error(why)); }
  function bytes(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(new Uint8Array(r.result)); }; r.onerror = no; r.readAsArrayBuffer(blob); }); }
  function str(b, at, n) { return String.fromCharCode.apply(null, b.subarray(at, at + n)); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function out(c, type, ext) { return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok({ blob: b, ext: ext }); else no(new Error('big')); }, type, .9); }); }
  function clear(c) { // does anything show through, even one small corner?
    var x = c.getContext('2d'), n = Math.max(1, Math.floor(1e6 / c.width));
    for (var y = 0; y < c.height; y += n) { var d = x.getImageData(0, y, c.width, Math.min(n, c.height - y)).data; for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true; }
    return false;
  }
  // solid: it was a JPEG, so nothing shows through.
  function finish(c, solid) { return !solid && clear(c) ? out(c, 'image/png', 'png') : out(c, 'image/jpeg', 'jpg'); }
  // Draws something of w x h, turned the way the camera was held (1 to 8, as cameras write it).
  function fit(img, w, h, turn) {
    var k = Math.min(1, MOST / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), side = turn > 4, c = canvas(side ? H : W, side ? W : H), x = c.getContext('2d');
    var m = { 2: [-1, 0, 0, 1, W, 0], 3: [-1, 0, 0, -1, W, H], 4: [1, 0, 0, -1, 0, H], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, H, 0], 7: [0, -1, -1, 0, H, W], 8: [0, -1, 1, 0, 0, W] }[turn];
    if (m) x.setTransform.apply(x, m); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, W, H); return c;
  }
  function load(blob) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(blob), i = new Image(), t = setTimeout(function () { no(new Error('type')); }, 20000);
      i.onload = function () { clearTimeout(t); ok(i); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); };
      i.onerror = function () { clearTimeout(t); URL.revokeObjectURL(u); no(new Error('type')); };
      i.src = u;
    });
  }
  function redraw(blob, turn, solid) { return load(blob).then(function (i) { return finish(fit(i, i.naturalWidth, i.naturalHeight, turn), solid); }); }
  function plain(rgba, w, h, turn) { var c = canvas(w, h); c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0); return finish(fit(c, w, h, turn)); }

  function svg(blob) {
    return bytes(blob).then(function (b) {
      var d = new DOMParser().parseFromString(new TextDecoder().decode(b), 'image/svg+xml'), r = d.documentElement; if (r.nodeName.replace(/.*:/, '') !== 'svg') return fail('type');
      var v = (r.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), w = parseFloat(r.getAttribute('width')), h = parseFloat(r.getAttribute('height'));
      if (v.length === 4 && v[2] > 0 && v[3] > 0) { w = v[2]; h = v[3]; } else if (w > 0 && h > 0) r.setAttribute('viewBox', '0 0 ' + w + ' ' + h); else { w = 300; h = 150; }
      var k = 2000 / Math.max(w, h); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); r.setAttribute('width', w); r.setAttribute('height', h);
      return load(new Blob([new XMLSerializer().serializeToString(d)], { type: 'image/svg+xml' })).then(function (i) { return out(fit(i, w, h), 'image/png', 'png'); });
    });
  }

  // ---- Reading what browsers can't
  function unpackBits(b, size) {
    var o = new Uint8Array(size), i = 0, p = 0;
    while (i < b.length && p < size) { var n = b[i++]; if (n < 128) { for (n++; n-- && p < size;) o[p++] = b[i++]; } else if (n > 128) { var v = b[i++]; for (n = 257 - n; n-- && p < size;) o[p++] = v; } }
    return o;
  }
  function lzw(b, size) {
    var o = new Uint8Array(size), p = 0, bits = 0, have = 0, i = 0, wide = 9, next = 258, from = new Int32Array(4097), len = new Int32Array(4097);
    while (p < size) {
      while (have < wide) { if (i >= b.length) return o; bits = (bits << 8 | b[i++]) & 0xffffff; have += 8; }
      var c = bits >> have - wide & (1 << wide) - 1; have -= wide;
      if (c === 257) break;
      if (c === 256) { wide = 9; next = 258; continue; }
      var start = p, n, at;
      if (c < 256) o[p++] = c;
      else if (c < next) { at = from[c]; n = len[c]; while (n-- && p < size) o[p++] = o[at++]; }
      else return o;
      // The next entry is this output and the first byte that follows it: they already lie side by side.
      if (next < 4096) { from[next] = start; len[next] = p - start + 1; next++; }
      if (next >= 1 << wide && wide < 12) wide++;
    }
    return o;
  }
  function inflate(b) { return typeof DecompressionStream === 'undefined' ? fail('type') : new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer().then(function (a) { return new Uint8Array(a); }); }

  function tiffTags(b) {
    var le = b[0] === 0x49, v = new DataView(b.buffer, b.byteOffset, b.byteLength), at = v.getUint32(4, le), n = v.getUint16(at, le), t = {};
    for (var i = 0; i < n; i++) {
      var e = at + 2 + i * 12, type = v.getUint16(e + 2, le), count = v.getUint32(e + 4, le), size = { 1: 1, 3: 2, 4: 4, 7: 1 }[type]; if (!size || count > 1e6) continue;
      var p = size * count > 4 ? v.getUint32(e + 8, le) : e + 8, l = []; if (p + size * count > b.length) continue;
      for (var j = 0; j < count; j++) l.push(size === 1 ? b[p + j] : size === 2 ? v.getUint16(p + j * 2, le) : v.getUint32(p + j * 4, le));
      t[v.getUint16(e, le)] = l;
    }
    t.le = le; return t;
  }
  function tiff(b) {
    var t = tiffTags(b), g = function (n, d) { return t[n] ? t[n][0] : d; }, w = g(256), h = g(257), bits = g(258, 1), n = g(277, 1), how = g(259, 1), ink = g(262, 1), split = g(284, 1) === 2, tiled = !!t[322];
    if (!w || !h || w * h > PIXELS) return fail(w ? 'big' : 'type');
    if (how === 7 && !split && offsOf()) return jpegs();
    if ([1, 5, 8, 32773, 32946].indexOf(how) < 0 || [1, 8, 16].indexOf(bits) < 0 || [0, 1, 2, 3, 5].indexOf(ink) < 0 || (bits === 1 && n > 1) || g(339, 1) !== 1 || g(266, 1) !== 1) return fail('type');
    var cw = tiled ? g(322) : w, ch = tiled ? g(323) : Math.min(h, g(278, h)), offs = t[324] || t[273], lens = t[325] || t[279], across = Math.ceil(w / cw), per = across * Math.ceil(h / ch), chans = split ? 1 : n, line = Math.ceil(cw * chans * bits / 8);
    function offsOf() { return (t[324] || t[273]) && (t[325] || t[279]); }
    // JPEG inside a TIFF: every part is a JPEG that lacks its common tables.
    function jpegs() {
      var tw = tiled ? g(322) : w, th = tiled ? g(323) : Math.min(h, g(278, h)), row = Math.ceil(w / tw), O = t[324] || t[273], L = t[325] || t[279], tab = t[347], c = canvas(w, h), x = c.getContext('2d');
      var common = tab ? new Uint8Array(tab.slice(2, -2)) : new Uint8Array(0), rgb = ink === 2 ? new Uint8Array([0xff, 0xee, 0, 14, 65, 100, 111, 98, 101, 0, 100, 0, 0, 0, 0, 0]) : new Uint8Array(0);
      return O.reduce(function (p, o, i) { return p.then(function () { return load(new Blob([new Uint8Array([0xff, 0xd8]), rgb, common, b.subarray(o + 2, o + L[i])], { type: 'image/jpeg' })); }).then(function (m) { x.drawImage(m, i % row * tw, Math.floor(i / row) * th); }); }, Promise.resolve()).then(function () { return finish(fit(c, w, h, g(274, 1))); });
    }
    if (!offs || !lens) return fail('type');
    var px = new Uint8ClampedArray(w * h * 4), raw = new Uint8Array(w * h * n), hi = t.le ? 1 : 0, step = bits === 16 ? 2 : 1;
    function put(k, d) {
      var plane = split ? Math.floor(k / per) : 0, q = k % per, X = q % across * cw, Y = Math.floor(q / across) * ch, i, y, x, c;
      if (g(317, 1) === 2 && bits > 1) for (y = 0; y < ch; y++) for (i = y * line + chans * step; i < (y + 1) * line && i < d.length; i += step) {
        if (step === 1) d[i] += d[i - chans];
        else { var a = i + 1 - hi, z = i + hi, a0 = a - chans * 2, z0 = z - chans * 2, sum = d[a] + d[a0] + (d[z] + d[z0] << 8); d[a] = sum; d[z] = sum >> 8; }
      }
      for (y = 0; y < ch && Y + y < h; y++) for (x = 0; x < cw && X + x < w; x++) for (c = 0; c < chans; c++)
        raw[((Y + y) * w + X + x) * n + (split ? plane : c)] = bits === 1 ? (d[y * line + (x >> 3)] >> 7 - (x & 7) & 1) * 255 : d[y * line + (x * chans + c) * step + (step === 2 ? hi : 0)];
    }
    return offs.reduce(function (p, o, k) {
      return p.then(function () {
        var part = b.subarray(o, o + lens[k]), size = line * ch;
        return how === 1 ? part.slice() : how === 5 ? lzw(part, size) : how === 32773 ? unpackBits(part, size) : inflate(part);
      }).then(function (d) { put(k, d); });
    }, Promise.resolve()).then(function () {
      var map = t[320], col = map && map.length / 3, extra = g(338, 0);
      for (var i = 0, j = 0, s = 0; i < w * h; i++, j += 4, s += n) {
        var A = 255, r = raw[s], G = raw[s + 1], B = raw[s + 2];
        if (ink === 2) { if (n > 3 && extra) A = raw[s + 3]; }
        else if (ink === 5) { var K = 255 - raw[s + 3]; r = (255 - r) * K / 255; G = (255 - G) * K / 255; B = (255 - B) * K / 255; }
        else if (ink === 3 && map) { G = map[r + col] >> 8; B = map[r + 2 * col] >> 8; r = map[r] >> 8; }
        else { if (ink === 0) r = 255 - r; G = B = r; }
        px[j] = r; px[j + 1] = G; px[j + 2] = B; px[j + 3] = A;
      }
      return plain(px, w, h, g(274, 1));
    });
  }
  function psd(b) {
    var v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(12), h = v.getUint32(14), w = v.getUint32(18), bits = v.getUint16(22), mode = v.getUint16(24), p = 26, i, c;
    if (v.getUint16(4) !== 1 || bits !== 8 || [1, 3, 4].indexOf(mode) < 0) return fail('type'); if (w * h > PIXELS) return fail('big');
    for (i = 0; i < 3; i++) p += 4 + v.getUint32(p);
    var how = v.getUint16(p), use = mode === 1 ? 1 : mode === 4 ? 4 : 3, px = new Uint8ClampedArray(w * h * 4).fill(255), size = w * h, plane = []; p += 2;
    if (how > 1) return fail('type');
    var at = p + n * h * 2;
    for (c = 0; c < use; c++) {
      if (how === 0) { plane.push(b.subarray(p + c * size, p + (c + 1) * size)); continue; }
      var o = new Uint8Array(size); for (i = 0; i < h; i++) { var l = v.getUint16(p + (c * h + i) * 2); o.set(unpackBits(b.subarray(at, at + l), w), i * w); at += l; } plane.push(o);
    }
    for (i = 0; i < size; i++) for (c = 0; c < 3; c++) px[i * 4 + c] = use === 1 ? plane[0][i] : use === 4 ? plane[c][i] * plane[3][i] / 255 : plane[c][i];
    return plain(px, w, h, 1);
  }
  // Camera files carry a finished JPEG for the camera's own display: the biggest one is the photo.
  function inside(b) {
    var found = [], turn = 1; if ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d)) try { turn = (tiffTags(b)[274] || [1])[0]; } catch (e) { /* as it is */ }
    for (var i = b.indexOf(0xff); i >= 0 && i < b.length - 4; i = b.indexOf(0xff, i + 1)) {
      if (b[i + 1] !== 0xd8 || b[i + 2] !== 0xff || b[i + 3] < 0xc0) continue;
      var p = i + 2, w = 0, h = 0, own = false;
      while (p < b.length - 9 && b[p] === 0xff) {
        var m = b[p + 1]; if (m === 0xff) { p++; continue; } if (m === 0xda) break;
        if (m >= 0xc0 && m <= 0xc2) { h = b[p + 5] << 8 | b[p + 6]; w = b[p + 7] << 8 | b[p + 8]; } if (m === 0xc3) { w = 0; break; } // c3: the sensor's own data
        if (m === 0xe1 && str(b, p + 4, 4) === 'Exif') own = true;
        p += 2 + (b[p + 2] << 8 | b[p + 3]);
      }
      if (w > 300 && h > 200) found.push({ at: i, size: w * h, own: own });
    }
    found.sort(function (a, c) { return c.size - a.size; });
    return found.slice(0, 3).reduce(function (p, f) { return p.catch(function () { return redraw(new Blob([b.subarray(f.at)], { type: 'image/jpeg' }), f.own ? 1 : turn, true); }); }, fail('type'));
  }

  function ready(f) {
    var end = (f.name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
    return bytes(f.slice(0, 4096)).then(function (b) {
      var a = str(b, 0, 4), brand = str(b, 4, 4) === 'ftyp' ? str(b, 8, 4) : '', text = str(b, 0, Math.min(b.length, 1000));
      if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand) && !(brand === 'mif1' && /avif/.test(str(b, 16, 24)))) return fail('heic');
      if (brand === 'crx ') return bytes(f).then(inside);
      var e = host.kind(f); if (VIDEO.test('.' + e) || (brand && !/^avi[fs]|^mif1/.test(brand)) || /^video\//.test(f.type)) return e ? { blob: f, ext: e } : fail('type');
      if (/^GIF8/.test(a)) return { blob: f, ext: 'gif' }; // may move
      if (a === 'RIFF' && str(b, 8, 4) === 'WEBP' && str(b, 12, 4) === 'VP8X' && b[20] & 2) return { blob: f, ext: 'webp' };
      if (/^\x89PNG/.test(a) && /acTL/.test(str(b, 0, b.length))) return { blob: f, ext: 'png' };
      if (a === '8BPS') return bytes(f).then(psd);
      if (/^II\*\0|^MM\0\*/.test(a) && /^tiff?$/.test(end)) return bytes(f).then(function (all) { return tiff(all).catch(function (x) { return inside(all).catch(function () { throw x; }); }); });
      if (/^II|^MM\0|^FUJI/.test(a)) return bytes(f).then(inside);
      if (/<svg[\s>]/i.test(text) || end === 'svg' || f.type === 'image/svg+xml') return svg(f);
      return redraw(f, 1, b[0] === 0xff && b[1] === 0xd8);
    });
  }
  var WHY = {
    heic: 'is an iPhone photo (HEIC), which this version can’t open yet. On the iPhone, choose Settings > Camera > Formats > Most Compatible, or send the photo by mail or WhatsApp: it then arrives as a JPG.',
    big: 'is too big. Make it smaller first.', type: 'can’t be opened. Save it as a JPG picture or an MP4 video first.'
  };
  // A smaller copy of a picture whose longest side is over most, or nothing if it is small enough.
  function smaller(src, most) {
    return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }).then(function (i) {
      var w = i.naturalWidth, h = i.naturalHeight, k = most / Math.max(w, h); if (k >= 1) return null;
      var c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return finish(c, /\.jpe?g$/i.test(src)).then(function (b) { c.width = c.height = 0; return b; });
    });
  }
  return { ready: ready, save: function (c) { return finish(c); }, smaller: smaller, extra: EXTRA, why: function (e) { return WHY[e] || WHY.type; }, lzw: lzw, unpackBits: unpackBits };
})();
if (typeof module !== 'undefined') module.exports = photo;
