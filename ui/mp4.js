'use strict';
// Writes MP4 files: H.264 pictures and, if there is any, AAC sound. Everything about the file comes first, so TVs can start at once.
// video: {w, h, rate, config, frames: [{data, key}]}, audio: {rate, channels, config, frames: [data]} or null.
function mp4(video, audio, times) {
  function join(list) { var n = 0, at = 0, o; list.forEach(function (b) { n += b.length; }); o = new Uint8Array(n); list.forEach(function (b) { o.set(b, at); at += b.length; }); return o; }
  function n32() { var a = arguments, o = new Uint8Array(a.length * 4), v = new DataView(o.buffer); for (var i = 0; i < a.length; i++) v.setUint32(i * 4, a[i]); return o; }
  function n16() { var a = arguments, o = new Uint8Array(a.length * 2), v = new DataView(o.buffer); for (var i = 0; i < a.length; i++) v.setUint16(i * 2, a[i]); return o; }
  function text(t) { return Uint8Array.from(t, function (c) { return c.charCodeAt(0); }); }
  function box(name) { var body = join([].slice.call(arguments, 1)); return join([n32(body.length + 8), text(name), body]); }
  function table(list, one) { var o = new Uint8Array(4 + list.length * one), v = new DataView(o.buffer); v.setUint32(0, list.length); return { o: o, v: v }; }
  var matrix = n32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), T = 90000, rounds = times || 1;
  var tracks = [{ kind: 'vide', scale: video.rate * 1000, step: 1000, frames: video.frames.map(function (f) { return f.data; }) }];
  if (audio) tracks.push({ kind: 'soun', scale: audio.rate, step: 1024, frames: audio.frames });
  // Every round the sound is cut to the pictures' length, so that the two never drift apart.
  var roundSecs = video.frames.length / video.rate;
  tracks.forEach(function (t) {
    t.list = [];
    for (var r = 0; r < rounds; r++) {
      var want = t.kind === 'vide' ? t.frames.length : Math.min(t.frames.length, Math.round((r + 1) * roundSecs * t.scale / t.step) - t.list.length);
      for (var i = 0; i < want; i++) t.list.push(i);
    }
    t.secs = t.list.length * t.step / t.scale; t.chunks = []; t.at = 0;
  });
  // One second of pictures, then the second of sound that belongs to it.
  var data = [], size = 0, end = Math.ceil(Math.max.apply(null, tracks.map(function (t) { return t.secs; })));
  for (var s = 1; s <= end; s++) tracks.forEach(function (t) {
    var to = s === end ? t.list.length : Math.min(t.list.length, Math.floor(s * t.scale / t.step)); if (to <= t.at) return;
    t.chunks.push({ at: size, n: to - t.at });
    for (; t.at < to; t.at++) { var f = t.frames[t.list[t.at]]; data.push(f); size += f.length; }
  });
  function esds(c) {
    function d(tag, b) { return join([new Uint8Array([tag, 128, 128, 128, b.length]), b]); }
    return box('esds', n32(0), d(3, join([n16(1), new Uint8Array([0]), d(4, join([new Uint8Array([0x40, 0x15, 0, 0, 0]), n32(audio.bits || 128000, audio.bits || 128000), d(5, c)])), d(6, new Uint8Array([2]))])));
  }
  function track(t, i, base) {
    var v = t.kind === 'vide', len = t.list.length, big = base + size > 0xfffffff0;
    var sizes = new Uint8Array(12 + len * 4), sv = new DataView(sizes.buffer); sv.setUint32(8, len); t.list.forEach(function (f, k) { sv.setUint32(12 + k * 4, t.frames[f].length); });
    var co = table(t.chunks, big ? 8 : 4); t.chunks.forEach(function (c, k) { var p = base + c.at; if (big) { co.v.setUint32(4 + k * 8, Math.floor(p / 4294967296)); co.v.setUint32(8 + k * 8, p >>> 0); } else co.v.setUint32(4 + k * 4, p); });
    var runs = []; t.chunks.forEach(function (c, k) { if (!k || c.n !== t.chunks[k - 1].n) runs.push([k + 1, c.n, 1]); });
    var sc = table(runs, 12); runs.forEach(function (r, k) { r.forEach(function (x, j) { sc.v.setUint32(4 + k * 12 + j * 4, x); }); });
    var keys = []; if (v) t.list.forEach(function (f, k) { if (video.frames[f].key) keys.push(k + 1); });
    var entry = v ? box('avc1', n32(0), n16(0, 1), n32(0, 0, 0, 0), n16(video.w, video.h), n32(0x480000, 0x480000, 0), n16(1), new Uint8Array(32), n16(24, 65535), box('avcC', video.config), box('colr', text('nclx'), n16.apply(null, video.colour || [1, 1, 1]), new Uint8Array([0])))
      : box('mp4a', n32(0), n16(0, 1), n32(0, 0), n16(audio.channels, 16, 0, 0), n32(audio.rate * 65536), esds(audio.config));
    return box('trak', box('tkhd', n32(7 /* on */, 0, 0, i + 1, 0, Math.round(t.secs * T), 0, 0), n16(0, 0, v ? 0 : 256, 0), matrix, n32(v ? video.w * 65536 : 0, v ? video.h * 65536 : 0)),
      box('mdia', box('mdhd', n32(0, 0, 0, t.scale, len * t.step), n16(0x55c4, 0)), box('hdlr', n32(0, 0), text(t.kind), n32(0, 0, 0), text(v ? 'Pictures\0' : 'Sound\0')),
        box('minf', v ? box('vmhd', n32(1, 0, 0)) : box('smhd', n32(0, 0)), box('dinf', box('dref', n32(0, 1), box('url ', n32(1)))),
          box.apply(null, ['stbl', box('stsd', n32(0, 1), entry), box('stts', n32(0, 1, len, t.step))].concat(keys.length ? box('stss', n32(0), join([n32(keys.length), n32.apply(null, keys)])) : [], box('stsc', n32(0), sc.o), box('stsz', sizes), box(big ? 'co64' : 'stco', n32(0), co.o))))));
  }
  var type = box('ftyp', text('isom'), n32(512), text('isomiso2avc1mp41'));
  function moov(base) { return box.apply(null, ['moov', box('mvhd', n32(0, 0, 0, T, Math.round(tracks[0].secs * T), 0x10000), n16(256, 0), n32(0, 0), matrix, n32(0, 0, 0, 0, 0, 0, tracks.length + 1))].concat(tracks.map(function (t, i) { return track(t, i, base); }))); }
  var wide = size > 0xffffff00, headLen = wide ? 16 : 8, base = type.length + moov(size).length + headLen, m = moov(base);
  if (type.length + m.length + headLen !== base) { base = type.length + m.length + headLen; m = moov(base); }
  var head = wide ? join([n32(1), text('mdat'), n32(Math.floor((size + 16) / 4294967296), (size + 16) >>> 0)]) : join([n32(size + 8), text('mdat')]);
  return [type, m, head].concat(data);
}
// Shares cards out over videos of at most `most` seconds. Cuts fall between cards; only a card that is longer than that is cut itself.
// secs: how long each card takes. Gives [[{card, from, secs}]]: as few videos as possible, all about equally long.
function cutParts(secs, most) {
  var bits = [];
  secs.forEach(function (s, i) { var n = Math.max(1, Math.ceil(s / most - 1e-6)); for (var k = 0; k < n; k++) bits.push({ card: i, from: s * k / n, secs: s / n }); });
  // best[i]: the best way to share out everything from bit i on
  var best = []; best[bits.length] = { n: 0, cost: 0 };
  for (var i = bits.length - 1; i >= 0; i--) {
    for (var j = i, t = 0; j < bits.length && (t += bits[j].secs) <= most + 1e-6; j++) {
      var n = best[j + 1].n + 1, cost = best[j + 1].cost + t * t;
      if (!best[i] || n < best[i].n || (n === best[i].n && cost < best[i].cost)) best[i] = { n: n, cost: cost, to: j + 1 };
    }
  }
  var out = []; for (var at = 0; at < bits.length; at = best[at].to) out.push(bits.slice(at, best[at].to));
  return out;
}
if (typeof module !== 'undefined') module.exports = { mp4: mp4, cutParts: cutParts };
