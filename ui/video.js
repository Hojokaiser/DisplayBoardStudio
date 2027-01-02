'use strict';
// Makes MP4 videos of a board: for TVs that only play files, and in short parts for social media.
// d: {show, dialog, change, toast, freeMusic}
function videoPart(d) {
  var RATE = 30, styles;
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function dataUrl1(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('gone'); return r.blob(); }).then(function (b) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(b); }); }); }
  // The styles with the letters inside: a picture made of HTML cannot load anything.
  function css() {
    if (!styles) styles = fetch('slides.css').then(function (r) { return r.text(); }).then(function (t) {
      return ['Inter-Regular.woff2', 'Inter-SemiBold.woff2', 'Inter-ExtraBold.woff2'].reduce(function (p, f) { return p.then(function (t) { return dataUrl1(f).then(function (u) { return t.replace(f, u); }); }); }, Promise.resolve(t));
    }).then(function (t) { return t + '*{animation:none!important;transition:none!important}.e-turn{transform:none!important}.p-stage{position:relative;overflow:visible}'; });
    return styles;
  }
  // Only the fonts that this slide uses go into its picture.
  var letters = {};
  function cssFor(slide) {
    var used = slide.outerHTML; return css().then(function (t) {
      var faces = (t.match(/@font-face\{[^}]*\}/g) || []).filter(function (f) { return !/Inter/.test(f); }), rest = faces.reduce(function (x, f) { return x.replace(f, ''); }, t);
      return Promise.all(faces.filter(function (f) { return used.indexOf(/font-family:'?([^';]+)/.exec(f)[1]) >= 0; }).map(function (f) { var file = /url\(([^)]+)\)/.exec(f)[1]; return letters[file] = letters[file] || dataUrl1(file).then(function (u) { return f.replace(file, u); }); })).then(function (l) { return rest + l.join(''); });
    });
  }
  // Draws what `only` lets through of a slide into a picture of its own.
  function raster(slide, w, h1, prepare, urls) {
    var copy = slide.cloneNode(true), box = document.createElement('div');
    box.className = 'p-stage'; box.style.cssText = 'width:' + w + 'px;height:' + h1 + 'px'; box.appendChild(copy); prepare(copy);
    [].forEach.call(copy.querySelectorAll('video,canvas'), function (v) { var e = document.createElement('div'); e.className = v.className; e.style.cssText = v.style.cssText; v.parentNode.replaceChild(e, v); });
    [].forEach.call(copy.querySelectorAll('img'), function (i) { i.setAttribute('src', urls[i.getAttribute('src')] || ''); });
    return cssFor(slide).then(function (t) {
      var x = new XMLSerializer().serializeToString(box), i = new Image();
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h1 + '"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</style>' + x + '</div></foreignObject></svg>');
      return i.decode().then(function () { var c = document.createElement('canvas'); c.width = w; c.height = h1; c.getContext('2d').drawImage(i, 0, 0); return c; });
    });
  }
  function hide(e) { e.style.visibility = 'hidden'; [].forEach.call(e.querySelectorAll('*'), function (x) { x.style.visibility = 'hidden'; }); }
  function kids(e) { return [].slice.call(e.children); }
  // A slide as layers, each with the boxes that move it.
  function layersOf(slide, W, H) {
    var urls = {}, split = slide.classList.contains('page') || slide.classList.contains('moving'), out = [];
    function shot(prepare, more) { return raster(slide, W, H, prepare, urls).then(function (c) { out.push(Object.assign({ pic: c, chain: [], rect: [0, 0, W, H] }, more)); }); }
    // Everything but child n is hidden, and the slide has no background of its own.
    function only(n, inner) { return function (copy) { copy.style.background = 'none'; kids(copy).forEach(function (k, i) { if (i !== n) hide(k); }); if (inner) inner(kids(copy)[n]); }; }
    var srcs = [].map.call(slide.querySelectorAll('img'), function (i) { return i.getAttribute('src'); });
    return srcs.reduce(function (p, u) { return p.then(function () { return urls[u] || dataUrl1(u).then(function (t) { urls[u] = t; }, function () {}); }); }, Promise.resolve()).then(function () {
      if (!split) return shot(function () {});
      return kids(slide).reduce(function (p, k, n) {
        return p.then(function () {
          var all = { rect: [0, 0, W, H] };
          if (!k.classList.contains('el')) {
            if (k.tagName === 'VIDEO' || k.tagName === 'CANVAS') { out.push({ video: k, chain: k.tagName === 'CANVAS' ? [k] : [], rect: [0, 0, W, H], clip: null, pic1: k.classList.contains('a-media') }); return; }
            return shot(only(n), { chain: k.classList.contains('a-media') ? [k] : [], rect: all.rect, pic1: k.classList.contains('a-media') });
          }
          if (/\be-(clock|countdown)\b/.test(k.className)) return; // a video cannot know the time
          var rect = [k.offsetLeft, k.offsetTop, k.offsetWidth, k.offsetHeight], chain = [k], b = k.firstChild;
          while (b) { chain.push(b); if (b.classList.contains('e-in')) break; b = b.firstChild; }
          var c = b.firstChild, clip = { rect: rect, circle: k.classList.contains('circle'), round: k.classList.contains('round') ? 36 : 0 };
          var video = c && /^(VIDEO|CANVAS)$/.test(c.tagName), ticker = c && c.classList.contains('e-ticker'), zoom = b.classList.contains('an-zoom');
          if (!video && !ticker && !zoom) return shot(only(n), { chain: chain, rect: rect });
          return shot(only(n, function (x) { hide(x.querySelector('.e-in').firstChild); }), { chain: chain, rect: rect }).then(function () {
            if (video) { out.push({ video: c, chain: chain, rect: rect, clip: clip, zoom: zoom ? c : null }); return; }
            if (zoom) return shot(only(n, function (x) { x.querySelector('.e-in').style.background = 'none'; }), { chain: chain, rect: rect, clip: clip, zoom: c });
            var i = c.firstChild, cs = getComputedStyle(i), t = document.createElement('canvas'), g; t.width = Math.min(16000, i.offsetWidth + 4); t.height = rect[3];
            g = t.getContext('2d'); g.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; if (cs.fontStyle === 'italic') g.font = 'italic ' + g.font; g.fillStyle = cs.color; g.textBaseline = 'middle'; g.fillText(i.textContent, 0, rect[3] / 2 + parseFloat(cs.fontSize) * .04);
            out.push({ ticker: t, move: i, chain: chain, rect: rect, clip: clip });
          });
        });
      }, shot(function (copy) { kids(copy).forEach(hide); }));
    }).then(function () { return out; });
  }
  // Moves the drawing as the box e is moved right now.
  function moved(g, e, r) {
    var cs = getComputedStyle(e), o = cs.transformOrigin.split(' ').map(parseFloat), m = cs.transform !== 'none' && new DOMMatrixReadOnly(cs.transform);
    g.globalAlpha *= +cs.opacity;
    if (m) { g.translate(r[0] + o[0], r[1] + o[1]); g.transform(m.a, m.b, m.c, m.d, m.e, m.f); g.translate(-r[0] - o[0], -r[1] - o[1]); }
    var c = /^inset\(([^)]*)\)/.exec(cs.clipPath); if (!c) return;
    var v = c[1].split(' round')[0].trim().split(/\s+/); v = [v[0], v[1] || v[0], v[2] || v[0], v[3] || v[1] || v[0]].map(function (x, i) { return parseFloat(x) * (/%/.test(x) ? (i % 2 ? r[2] : r[3]) / 100 : 1); });
    g.beginPath(); g.rect(r[0] + v[3], r[1] + v[0], Math.max(0, r[2] - v[1] - v[3]), Math.max(0, r[3] - v[0] - v[2])); g.clip();
  }
  function clipTo(g, c) {
    var r = c.rect; g.beginPath();
    if (c.circle) g.arc(r[0] + r[2] / 2, r[1] + r[3] / 2, Math.min(r[2], r[3]) / 2, 0, 7);
    else if (c.round && g.roundRect) g.roundRect(r[0], r[1], r[2], r[3], c.round); else g.rect(r[0], r[1], r[2], r[3]);
    g.clip();
  }
  function drawVideo(g, v, r) {
    var w = v.videoWidth || v.width, h1 = v.videoHeight || v.height; if (!w) return;
    var cs = getComputedStyle(v), whole = cs.objectFit === 'contain', k = (whole ? Math.min : Math.max)(r[2] / w, r[3] / h1), at = cs.objectPosition.split(' ').map(function (x) { return parseFloat(x) / 100; });
    g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip();
    g.drawImage(v, r[0] + (r[2] - w * k) * at[0], r[1] + (r[3] - h1 * k) * at[1], w * k, h1 * k);
  }
  function draw(g, layers) {
    layers.forEach(function (l) {
      g.save();
      l.chain.forEach(function (e) { moved(g, e, l.rect); });
      if (l.clip) clipTo(g, l.clip);
      if (l.zoom) moved(g, l.zoom, l.rect);
      if (l.pic) g.drawImage(l.pic, 0, 0);
      else if (l.ticker) g.drawImage(l.ticker, l.rect[0] + new DOMMatrixReadOnly(getComputedStyle(l.move).transform).e, l.rect[1]);
      else drawVideo(g, l.video, l.rect);
      g.restore();
    });
  }
  // Pictures that move by themselves (GIF, WebP, APNG) become canvases whose picture of any moment can be asked for.
  function reels(el) {
    if (typeof ImageDecoder === 'undefined') return Promise.resolve([]);
    return Promise.all([].map.call(el.querySelectorAll('img.a-media,.e-in>img'), function (i) {
      var dec, ends = [], sum = 0, at = -1, c = document.createElement('canvas');
      function put(n) { return dec.decode({ frameIndex: n }).then(function (r) { c.getContext('2d').clearRect(0, 0, c.width, c.height); c.getContext('2d').drawImage(r.image, 0, 0); r.image.close(); at = n; }); }
      return fetch(i.getAttribute('src')).then(function (r) { var type = r.headers.get('Content-Type'); return /gif|webp|png/.test(type) ? r.arrayBuffer().then(function (b) { dec = new ImageDecoder({ data: b, type: type }); return dec.tracks.ready; }) : Promise.reject(); }).then(function () {
        var n = dec.tracks.selectedTrack.frameCount; if (n < 2) throw 0;
        function look(k) { return k === n ? null : dec.decode({ frameIndex: k }).then(function (r) { if (!k) { c.width = r.image.displayWidth; c.height = r.image.displayHeight; } sum += (r.image.duration || 100000) / 1e6; ends.push(sum); r.image.close(); return look(k + 1); }); }
        return look(0);
      }).then(function () { return put(0); }).then(function () {
        c.className = i.className; c.style.cssText = i.style.cssText + ';display:block;width:100%;height:100%'; i.parentNode.replaceChild(c, i);
        return { to: function (t) { t = t % sum; var n = 0; while (n < ends.length - 1 && ends[n] <= t) n++; return n === at ? null : put(n); }, close: function () { dec.close(); } };
      }).catch(function () { if (dec) dec.close(); return null; });
    })).then(function (l) { return l.filter(Boolean); });
  }
  function seek(v, t) {
    if (!v.duration || v.error) return Promise.resolve();
    if (v.loop) t = t % v.duration;
    t = Math.min(t, Math.max(0, v.duration - .01)); if (Math.abs(v.currentTime - t) < .001 && v.readyState > 1) return Promise.resolve();
    return new Promise(function (ok) { var end = setTimeout(done, 4000); function done() { clearTimeout(end); v.removeEventListener('seeked', done); ok(); } v.addEventListener('seeked', done); v.currentTime = t; });
  }
  function loaded(v) { return new Promise(function (ok) { if (v.readyState > 1 || v.error) return ok(); var end = setTimeout(ok, 8000); v.onloadeddata = v.onerror = function () { clearTimeout(end); ok(); }; v.load(); }); }
  function fits(ids) { return function (s) { return !s.hidden && ids.indexOf(s.id) >= 0 && (s.type !== 'advert' || !!(s.media || s.title || s.text)); }; }
  // The cards of one round, in their order, with how long each takes.
  function round(show, ids, at) {
    return roundIds(calmBoard(show), fits(ids), at).reduce(function (p, s) {
      return p.then(function (l) {
        if (!(s.type === 'advert' && s.media && VIDEO.test(s.media.file) && s.full !== false)) { l.push({ s: s, secs: Math.max(2, s.secs || 10) }); return l; }
        var v = document.createElement('video'); v.preload = 'metadata'; v.src = 'media/' + s.media.file;
        return new Promise(function (ok) { var end = setTimeout(ok, 8000); v.onloadedmetadata = v.onerror = function () { clearTimeout(end); ok(); }; }).then(function () { l.push({ s: s, secs: isFinite(v.duration) && v.duration > 0 ? v.duration : 10 }); return l; });
      });
    }, Promise.resolve([]));
  }
  function picker(w, h1, bits) {
    var list = ['avc1.640028', 'avc1.4d0028', 'avc1.420028', 'avc1.640033'];
    return list.reduce(function (p, c) { return p.then(function (got) { if (got) return got; var o = { codec: c, width: w, height: h1, bitrate: bits, framerate: RATE, avc: { format: 'avc' }, latencyMode: 'quality' }; return VideoEncoder.isConfigSupported(o).then(function (r) { return r.supported ? o : null; }, function () { return null; }); }); }, Promise.resolve(null));
  }
  // The sound of one video: music under everything, and the cards' own sound.
  function soundOf(show, bits, start, total) {
    var own = bits.filter(function (b) { return b.c.s.sound && b.c.s.type === 'advert' && b.c.s.media && VIDEO.test(b.c.s.media.file); }), m = show.music;
    if (!m && !own.length) return Promise.resolve(null);
    var ctx = new OfflineAudioContext(2, Math.ceil(total * 48000), 48000);
    function load(f) { return fetch('media/' + f).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return ctx.decodeAudioData(b); }).catch(function () { return null; }); }
    var bus = ctx.createGain(); bus.connect(ctx.destination);
    var jobs = [m ? load(m.file).then(function (b) {
      if (!b) return; var s = ctx.createBufferSource(), v = (m.vol === undefined ? 60 : m.vol) / 100; s.buffer = b; s.loop = true; s.connect(bus); s.start(0, start % b.duration);
      bus.gain.setValueAtTime(0, 0); bus.gain.linearRampToValueAtTime(v, .3);
      var t = 0; bits.forEach(function (b) { if (own.indexOf(b) >= 0 && t > .3) { bus.gain.setValueAtTime(v, t); } if (own.indexOf(b) >= 0) { bus.gain.linearRampToValueAtTime(v * .2, t + .4); bus.gain.setValueAtTime(v * .2, Math.max(t + .4, t + b.secs - .3)); bus.gain.linearRampToValueAtTime(v, t + b.secs + .1); } t += b.secs; });
      bus.gain.setValueAtTime(own.indexOf(bits[bits.length - 1]) >= 0 ? v * .2 : v, Math.max(.3, total - .8)); bus.gain.linearRampToValueAtTime(0, total);
    }) : null], t0 = 0;
    bits.forEach(function (b) { var t = t0; t0 += b.secs; if (own.indexOf(b) < 0) return; jobs.push(load(b.c.s.media.file).then(function (a) { if (!a) return; var s = ctx.createBufferSource(); s.buffer = a; s.loop = b.c.s.full === false; s.connect(ctx.destination); s.start(t, b.from % a.duration, b.secs); })); });
    return Promise.all(jobs).then(function () { return ctx.startRendering(); });
  }
  var AAC = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 };
  function canSound() { return typeof AudioEncoder === 'undefined' ? Promise.resolve(false) : AudioEncoder.isConfigSupported(AAC).then(function (r) { return r.supported; }, function () { return false; }); }
  function encodeSound(pcm) {
    if (!pcm) return Promise.resolve(null);
    return new Promise(function (ok, no) {
      var out = { rate: 48000, channels: 2, bits: 128000, frames: [], config: null }, e = new AudioEncoder({ error: no, output: function (c, meta) { var b = new Uint8Array(c.byteLength); c.copyTo(b); out.frames.push(b); if (meta && meta.decoderConfig && meta.decoderConfig.description && !out.config) out.config = bytes(meta.decoderConfig.description); } });
      e.configure(AAC); var l = pcm.getChannelData(0), r = pcm.getChannelData(1), N = 4800;
      for (var i = 0; i < l.length; i += N) { var n = Math.min(N, l.length - i), b = new Float32Array(n * 2); b.set(l.subarray(i, i + n)); b.set(r.subarray(i, i + n), n); var a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / .048), data: b }); e.encode(a); a.close(); }
      e.flush().then(function () { e.close(); if (!out.config) out.config = new Uint8Array([0x11, 0x90]); ok(out); }, no);
    });
  }
  function bytes(b) { return new Uint8Array(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0)); }

  // tall: true (9:16), 'post' (4:5), false (16:9) or the size itself, [w, h].
  function sizeOf(tall) { return Array.isArray(tall) ? tall : tall === 'post' ? [1080, 1350] : tall ? [1080, 1920] : [1920, 1080]; }
  // o: {tall, turn, most, bits, mark, times, sound}. Gives [{blob, secs}].
  function make(show, cards, o, tell, job) {
    RATE = o.rate || 30; var z = sizeOf(o.tall), W = z[0], H = z[1], oW = o.turn ? H : W, oH = o.turn ? W : H;
    var f = fitTo(show, W, H, true), k = Math.min(W / f.w, H / f.h), eff = Object.assign({}, show, { shape: f.tall ? 'tall' : 'wide', px: [f.w, f.h], k: k, other: f.tall !== (show.shape !== 'wide') });
    var parts = o.most ? cutParts(cards.map(function (c) { return c.secs; }), o.most) : [cards.map(function (c, i) { return { card: i, from: 0, secs: c.secs }; })];
    parts.forEach(function (p) { p.forEach(function (b) { b.c = cards[b.card]; }); });
    var stage = h('div.p-stage'), c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }), count = 0, all = 0, done = [], started = 0;
    stage.style.cssText = 'position:fixed;left:-30000px;top:0;width:' + f.w + 'px;height:' + f.h + 'px;transform:none;pointer-events:none'; document.body.appendChild(stage);
    c.width = oW; c.height = oH;
    parts.forEach(function (p) { p.forEach(function (b) { all += Math.round(b.secs * RATE); }); });
    // prev: the card before, when this one grows out of it: its page stays on the stage until then
    function open(b, prev) { // puts a card on the hidden stage and takes it apart
      if (!prev) stage.textContent = ''; var el = bareSlide(b.c.s, eff, true); stage.appendChild(el); fitSlide(el);
      var vids = [].slice.call(el.querySelectorAll('video')); vids.forEach(function (v) { v.muted = true; v.pause(); if (b.c.s.full === false) v.loop = true; });
      var turns = []; return Promise.all(vids.map(loaded)).then(function () { return reels(el); }).then(function (r) { turns = r; return layersOf(el, f.w, f.h); }).then(function (l) {
        var moves = el.getAnimations ? el.getAnimations({ subtree: true }) : []; moves.forEach(function (a) { a.pause(); });
        var own = function (s) { return eff.other ? otherShape(s.els || [], eff.shape !== 'wide') : s.els || []; }, secs = comeSecs(b.c.s), m = prev ? morphInto(prev.el, el, own(prev.s), own(b.c.s), secs) : null;
        if (m) {
          moves = moves.concat(stage.getAnimations({ subtree: true }).filter(function (a) { return moves.indexOf(a) < 0 && prev.moves.indexOf(a) < 0; })); moves.forEach(function (a) { a.pause(); });
          l.forEach(function (x, i) { if (!i) x.chain = [m.back]; else if (x.pic1) x.chain = x.chain.concat(m.back); });
          var under = l.filter(function (x, i) { return !i || x.pic1; }), first = prev.layers.filter(function (x, i) { return !i || x.pic1; });
          l.together = first.concat(under, prev.layers.filter(function (x) { return first.indexOf(x) < 0; }), l.filter(function (x) { return under.indexOf(x) < 0; }));
        } else if (prev) { while (stage.firstChild !== el) stage.removeChild(stage.firstChild); }
        return { layers: l, moves: moves, videos: vids, reels: turns, still: !moves.length && !vids.length && !turns.length, el: el, s: b.c.s, morph: m ? secs : 0, end: function () { if (m) { l.forEach(function (x) { x.chain = x.chain.filter(function (n) { return n !== m.back; }); }); m.end(); m = null; while (stage.firstChild !== el) stage.removeChild(stage.firstChild); } } };
      });
    }
    function onePart(p, n) {
      var secs = 0, frames = [], conf, colour, bad, enc, at = 0, last = null, prev = null; p.forEach(function (b) { secs += b.secs; });
      return picker(oW, oH, o.bits).then(function (cfg) {
        if (!cfg) throw new Error('codec');
        enc = new VideoEncoder({ error: function (e) { bad = e; }, output: function (x, meta) { var b = new Uint8Array(x.byteLength); x.copyTo(b); frames.push({ data: b, key: x.type === 'key' }); var dc = meta && meta.decoderConfig; if (dc && dc.description && !conf) { conf = bytes(dc.description); colour = dc.colorSpace; } } });
        enc.configure(cfg);
        return p.reduce(function (q, b, bi) {
          return q.then(function () { if (job.stop) throw new Error('stop'); return open(b, prev && b.c.s.come === 'morph' && b.c.s.type === 'page' && prev.s.type === 'page' && prev.s !== b.c.s && b.from === 0 && !(show.bill && show.bill.cut) ? prev : null); }).then(function (card) {
            var N = Math.round(b.secs * RATE), i = 0; prev = null;
            function next() {
              if (job.stop) throw new Error('stop'); if (bad) throw bad;
              if (i >= N) { last = document.createElement('canvas'); last.width = oW; last.height = oH; last.getContext('2d').drawImage(c, 0, 0); card.reels.forEach(function (r) { r.close(); }); card.end(); prev = card; return; }
              var t = b.from + i / RATE, blend = bi && last && i < RATE / 2 && b.c.s.come !== 'cut' && !card.morph && !(show.bill && show.bill.cut); if (card.morph && t >= card.morph) { card.end(); card.morph = 0; }
              return Promise.all(card.videos.map(function (v) { return seek(v, t + .25 / RATE); }).concat(card.reels.map(function (r) { return r.to(t + .25 / RATE); }))).then(function () { // not right on the border between two pictures
                if (!card.still || i === 0 || blend || i === Math.ceil(RATE / 2)) {
                  card.moves.forEach(function (a) { a.currentTime = t * 1000; });
                  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, oW, oH);
                  if (o.turn) { g.translate(oW / 2, oH / 2); g.rotate(o.turn * Math.PI / 180); g.translate(-W / 2, -H / 2); }
                  g.translate((W - f.w * k) / 2, (H - f.h * k) / 2); g.scale(k, k);
                  g.save(); g.beginPath(); g.rect(0, 0, f.w, f.h); g.clip(); draw(g, card.morph ? card.layers.together : card.layers); g.restore();
                  madeWith(g, f.w, f.h, k); if (o.mark && parts.length > 1) mark(n + 1 + '/' + parts.length, f);
                  if (blend) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1 - (i + 1) / (RATE / 2); g.drawImage(last, 0, 0); g.globalAlpha = 1; }
                }
                var fr = new VideoFrame(c, { timestamp: Math.round(at * 1e6 / RATE), duration: Math.round(1e6 / RATE) }); enc.encode(fr, { keyFrame: at % (RATE * 2) === 0 }); fr.close(); i++; at++; count++;
                if (count % 10 === 0) tell(count / all, n + 1, parts.length);
                return enc.encodeQueueSize > 8 || count % 15 === 0 ? rest() : null;
              }).then(next);
            }
            function rest() { return wait(0).then(function () { return enc.encodeQueueSize > 8 && !bad ? wait(8).then(rest) : null; }); }
            return next();
          });
        }, Promise.resolve());
      }).then(function () { return enc.flush(); }).then(function () { if (bad) throw bad; enc.close(); return o.sound ? soundOf(show, p, started, secs).then(encodeSound) : null; }).then(function (a) {
        started += secs; var P = { bt709: 1, smpte170m: 6, bt470bg: 5 }, X = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, M = { bt709: 1, smpte170m: 6, bt470bg: 5 }, cs = colour || {};
        var blob = new Blob(mp4({ w: oW, h: oH, rate: RATE, config: conf, colour: [P[cs.primaries] || 1, X[cs.transfer] || 1, M[cs.matrix] || 1], frames: frames }, a, o.times && Math.max(1, Math.round(o.times / secs))), { type: 'video/mp4' });
        done.push({ blob: blob, secs: secs * (o.times ? Math.max(1, Math.round(o.times / secs)) : 1) });
      }).catch(function (e) { try { enc.close(); } catch (x) { /* closed already */ } throw e; });
    }
    function mark(t, f) { g.save(); g.font = '800 34px Inter, sans-serif'; var w = g.measureText(t).width + 36; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(f.w - w - 30, 30, w, 56); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(t, f.w - w - 12, 59); g.restore(); }
    return fontsReady().then(function () { return parts.reduce(function (p, x, n) { return p.then(function () { return onePart(x, n); }); }, Promise.resolve()); }).then(function () { stage.remove(); return done; }, function (e) { stage.remove(); throw e; });
  }

  // One slide as a picture, in the middle of its time, when everything has come in.
  function picture(show, s, tall) {
    var z = sizeOf(tall), W = z[0], H = z[1], f = fitTo(show, W, H, true), k = Math.min(W / f.w, H / f.h), eff = Object.assign({}, show, { shape: f.tall ? 'tall' : 'wide', px: [f.w, f.h], k: k, other: f.tall !== (show.shape !== 'wide') });
    var stage = h('div.p-stage'), c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }); c.width = W; c.height = H;
    stage.style.cssText = 'position:fixed;left:-30000px;top:0;width:' + f.w + 'px;height:' + f.h + 'px;transform:none;pointer-events:none'; document.body.appendChild(stage);
    return fontsReady().then(function () {
      var el = bareSlide(s, eff, true); stage.appendChild(el); fitSlide(el);
      var vids = [].slice.call(el.querySelectorAll('video')), t = Math.max(2, s.secs || 10) / 2; vids.forEach(function (v) { v.muted = true; v.pause(); });
      return Promise.all(vids.map(loaded)).then(function () { return Promise.all(vids.map(function (v) { return seek(v, 1); })); }).then(function () { return layersOf(el, f.w, f.h); }).then(function (l) {
        (el.getAnimations ? el.getAnimations({ subtree: true }) : []).forEach(function (a) { a.pause(); a.currentTime = t * 1000; });
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.translate((W - f.w * k) / 2, (H - f.h * k) / 2); g.scale(k, k); g.beginPath(); g.rect(0, 0, f.w, f.h); g.clip(); draw(g, l); madeWith(g, f.w, f.h, k);
      });
    }).then(function () { stage.remove(); return c; }, function (e) { stage.remove(); throw e; });
  }

  function time(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  var how = { use: 'tv', most: 30, tall: true, turn: 0, times: 0, mark: true, tvEach: true, chatEach: false };
  function dialog() {
    var show = d.show(), cards = flowOrder(show).filter(function (s) { return !s.hidden; }), picked = {}, job = null, note = h('p', { role: 'status' }), out = h('div'), bar = h('progress', { max: 1, value: 0, hidden: true });
    if (!cards.length) return d.toast('Add a card first.', true);
    if (typeof VideoEncoder === 'undefined') return d.dialog('Make a video', h('p', null, 'This device can’t make videos. On a PC, open Display Board Studio with Chrome or Edge. On Android, update “Android System WebView” in the Play Store.'));
    cards.forEach(function (s) { picked[s.id] = how.off ? how.off.indexOf(s.id) < 0 : !(s.els || []).some(function (e) { return e.type === 'countdown'; }); });
    var tv = how.use === 'tv', old = d.time(), plan = h('p.soft'), at = h('input', { type: 'time', value: old, 'aria-label': 'Time of day', onchange: function () { if (this.value) { d.time(this.value); sums(); } } });
    function when() { var p = at.value.split(':'), x = new Date(); x.setHours(+p[0], +p[1], 0, 0); return x; }
    function ids() { return cards.filter(function (s) { return picked[s.id]; }).map(function (s) { return s.id; }); }
    function set(k, v) { return function () { if (job) return; how[k] = v; dialog(); }; }
    function seg(k, list) { return h('div.seg', null, list.map(function (x) { return h('button' + (how[k] === x[0] ? '.on' : ''), { 'aria-pressed': String(how[k] === x[0]), onclick: set(k, x[0]) }, x[1]); })); }
    function say(t, bad) { note.textContent = t; note.className = bad ? 'error' : 'soft'; }
    var KEY = tv ? 'tvEach' : 'chatEach', turnNow = 0;
    var paths = h('div'), once = h('label.secs', null, 'As it plays at', at), each = h('div', { hidden: true }, h('h3', null, 'This board changes with the time'), seg(KEY, [[true, 'A video for each time'], [false, 'Only one time']]));
    // What to make: [{at, text, name, cards: [{s, secs}]}]. With paths or times, one for each different round.
    function sums() {
      var l = timed ? roundsOf(show, fits(ids())) : [], my = ++turnNow; each.hidden = l.length < 2; once.hidden = !timed || l.length > 1 && how[KEY];
      if (!(how[KEY] && l.length > 1)) l = [{ at: when(), text: '', name: '' }];
      return l.reduce(function (p, x) { return p.then(function () { return round(show, ids(), x.at); }).then(function (r) { x.cards = r; }); }, Promise.resolve()).then(function () {
        if (my !== turnNow) return l; paths.textContent = '';
        if (l.length > 1) { l.forEach(function (x) { paths.appendChild(h('div.partline', null, h('b', null, x.name || x.text), h('span.soft', null, (x.name ? x.text + ' · ' : '') + x.cards.length + (x.cards.length === 1 ? ' card · ' : ' cards · ') + time(x.cards.reduce(function (n, c) { return n + c.secs; }, 0))))); }); plan.textContent = 'Becomes ' + l.length + (tv ? ' videos, one for each time. A TV can’t choose from a USB stick by itself: start the one for that time.' : ' sets of videos, one for each time.'); return l; }
        var r = l[0].cards, t = r.reduce(function (n, c) { return n + c.secs; }, 0), n = tv || !how.most ? 1 : cutParts(r.map(function (c) { return c.secs; }), how.most).length;
        plan.textContent = !r.length ? 'No card shows at ' + at.value + '. Choose another time.' : tv ? 'One round takes ' + time(t) + '.' : n === 1 ? 'Fits in one video of ' + time(t) + '.' : 'Becomes ' + n + ' videos. They are cut between cards, never in the middle of one' + (r.some(function (c) { return c.secs > how.most; }) ? ', except where a card is longer than ' + how.most + ' seconds.' : '.');
        return l;
      });
    }
    var timed = show.slides.some(function (s) { return s.when || isChoice(s); }), clocks = cards.some(function (s) { return (s.els || []).some(function (e) { return e.type === 'clock' || e.type === 'countdown'; }); });
    var go = h('button.primary', { onclick: function () {
      if (job) { job.stop = true; return; }
      out.textContent = '';
      Promise.all([sums(), canSound()]).then(function (r) {
        var l = r[0].filter(function (x) { return x.cards.length; }), all = [], secs = 0, before = 0; if (!l.length) return;
        l.forEach(function (x) { x.secs = x.cards.reduce(function (n, c) { return n + c.secs; }, 0); secs += x.secs; });
        var own = l.some(function (x) { return x.cards.some(function (c) { return c.s.sound; }); }), quiet = (show.music || own) && !r[1];
        job = { stop: false }; go.textContent = 'Stop'; bar.hidden = false; bar.value = 0; say('Starting…'); var began = Date.now();
        return l.reduce(function (p, x, i) { return p.then(function () { return make(Object.assign({}, show, { at: x.at }), x.cards, { tall: tv ? show.shape !== 'wide' : how.tall, turn: tv && show.shape !== 'wide' ? how.turn : 0, most: tv ? 0 : how.most, bits: tv ? 6e6 : 3e6, mark: how.mark, times: tv ? how.times : 0, sound: r[1] }, function (f, n, of) {
          f = (before + f * x.secs) / secs; bar.value = f; var left = (Date.now() - began) / f * (1 - f) / 1000; say((l.length > 1 ? (x.name || x.text) + ' · ' : '') + (of > 1 ? 'Video ' + n + ' of ' + of + ' · ' : '') + Math.round(f * 100) + ' %' + (f > .05 ? ' · about ' + (left < 60 ? Math.max(1, Math.round(left)) + ' seconds' : Math.round(left / 60) + ' minutes') + ' left' : '') + '. Keep this window open.');
        }, job); }).then(function (done) { before += x.secs; done.forEach(function (v, k) { v.of = l.length > 1 ? ' - ' + (x.name ? x.name + ' ' : '') + x.text : ''; v.nr = done.length > 1 ? ' ' + (k + 1) + ' of ' + done.length : ''; all.push(v); }); }); }, Promise.resolve()).then(function () { return ready(all, quiet); });
      }).catch(function (e) { say(e.message === 'stop' ? 'Stopped.' : e.message === 'codec' ? 'This device can’t write MP4 videos.' : 'The video could not be made. ' + (e.message || ''), e.message !== 'stop'); }).then(function () { job = null; go.textContent = 'Make the video'; bar.hidden = true; });
    } }, 'Make the video');
    function ready(list, quiet) {
      var name = show.name.replace(/[^\w \-]+/g, '').trim() || 'board', many = list.length > 1;
      say((many ? list.length + ' videos are ready.' : 'The video is ready.') + (quiet ? ' It has no sound, because this device can’t add sound to MP4 yet.' : ''), quiet);
      var files = list.map(function (v, i) { return { blob: v.blob, name: (name + v.of + v.nr).replace(/:/g, '.').replace(/[;,]/g, '').replace(/[\\/*?"<>|]+/g, ' ').slice(0, 110) + '.mp4', secs: v.secs }; });
      files.forEach(function (f) {
        var url = URL.createObjectURL(f.blob);
        out.appendChild(h('div.vidrow', null, h('video', { src: url, controls: true, playsinline: true, preload: 'metadata' }), h('div', null, h('b', null, f.name), h('span.soft', null, time(f.secs) + ' · ' + (f.blob.size / 1e6).toFixed(1) + ' MB'), h('button', { onclick: function () { host.saveVideo(f.blob, f.name).then(function (r) { if (r === 'ok') d.toast('Saved'); else if (r === 'error') d.toast('The file could not be saved.', true); }); } }, 'Save'))));
      });
      if (host.canShare) out.insertBefore(h('button.primary', { onclick: function () { host.shareVideos(files).then(function (r) { if (r !== 'ok') d.toast('The videos could not be shared.', true); }); } }, 'Share to an app'), out.firstChild);
      else out.appendChild(h('p.soft', null, tv ? (many ? 'Copy the files to a USB stick. The name says when to play each one. To switch by itself, use the app on the screen.' : 'Copy the file to a USB stick, plug it into the TV and switch on “repeat”.') : 'Post the videos in this order, on the website of your app or from your phone.'));
    }
    d.dialog('Make a video', h('div', null, seg('use', [['tv', 'For a TV (USB stick)'], ['chat', 'For social media']]), h('button.quiet', { onclick: d.billboard }, 'For a billboard'),
      tv ? h('div', null, h('p.soft', null, 'For TVs that can’t run the app. It makes MP4 files that nearly every TV can play.'), show.shape !== 'wide' && h('div', null, h('h3', null, 'The TV hangs on its side'), seg('turn', [[0, 'No'], [90, 'Turned one way'], [-90, 'The other way']])), h('h3', null, 'Length'), seg('times', [[0, 'One round'], [600, 'About 10 min'], [1800, 'About 30 min']]), h('p.soft', null, 'Choose a longer one if your TV stops after each file.'))
        : h('div', null, h('p.soft', null, 'For Instagram, Facebook, TikTok, WhatsApp and others.'), h('h3', null, 'Longest video'), seg('most', [[30, '30 seconds'], [60, '60 seconds'], [0, 'One whole video']]), h('h3', null, 'Shape'), seg('tall', [[true, 'Tall, for Stories and Reels'], ['post', 'Post'], [false, 'Wide']]), h('label.check', null, h('input', { type: 'checkbox', checked: how.mark, onchange: function () { how.mark = this.checked; } }), 'Show “1/3” in the corner when there are more parts')),
      h('h3', null, 'Cards'), cards.map(function (s) { return h('label.check', null, h('input', { type: 'checkbox', checked: picked[s.id], onchange: function () { picked[s.id] = this.checked; how.off = cards.filter(function (x) { return !picked[x.id]; }).map(function (x) { return x.id; }); sums(); } }), d.label(s)); }),
      each, paths, once, clocks && h('p.soft', null, 'Clocks and countdowns are left out, because a video can’t know the time.'),
      h('h3', null, 'Music'), d.music(dialog), plan, h('div.buttons', null, go), bar, note, out), true);
    sums();
    // Closing the window also stops the work.
    var root = go; (function watch() { if (!root.isConnected) { if (job) job.stop = true; return; } setTimeout(watch, 500); })();
  }
  return { dialog: dialog, make: make, round: round, picture: picture, sound: canSound };
}
