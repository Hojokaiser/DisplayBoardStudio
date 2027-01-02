'use strict';
// Effects on photos: BSFX effects (looks.js) on the graphics card, or on the processor when the card can't, as on many older PCs.
// Loaded only when someone opens Effects. A photo is worked on in tiles, so that a big one needs little memory; closing frees everything.
var effects = (function () {
  var LIN = new Float32Array(256), SRGB = new Uint8Array(65536), i;
  for (i = 0; i < 256; i++) LIN[i] = i / 255 <= .04045 ? i / 255 / 12.92 : Math.pow((i / 255 + .055) / 1.055, 2.4);
  for (i = 0; i < 65536; i++) SRGB[i] = Math.round(255 * (i / 65535 <= .0031308 ? i / 65535 * 12.92 : 1.055 * Math.pow(i / 65535, 1 / 2.4) - .055));
  function back(v) { return SRGB[v <= 0 ? 0 : v >= 1 ? 65535 : v * 65535 + .5 | 0]; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function free(c) { if (c) c.width = c.height = 0; }

  // ---- On the processor. d: the tile's pixels, changed in place; w x h: its size; t: {x, y, W, H}, where it is in the whole picture
  // A soft blur of n numbers per pixel. A wide one works on a smaller copy: hardly any difference, and many times faster.
  function blur(a, w, h, n, r, sigma) {
    var f = 1; while (r / f > 24 && f < 8) f *= 2;
    var sw = w, sh = h, s = a, x, y, k, j;
    if (f > 1) {
      sw = Math.ceil(w / f) + 2; sh = Math.ceil(h / f) + 2; s = new Float32Array(sw * sh * n); // one more all round, with the outermost pixels
      for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) {
        var o = (y * sw + x) * n, c = 1 / (f * f);
        for (var v = 0; v < f; v++) for (var u = 0, at = Math.max(0, Math.min(h - 1, (y - 1) * f + v)) * w; u < f; u++) for (k = 0; k < n; k++) s[o + k] += a[(at + Math.max(0, Math.min(w - 1, (x - 1) * f + u))) * n + k] * c;
      }
      sigma = Math.sqrt(sigma * sigma - f * f / 4);
    }
    var R = Math.floor(r / f), W = new Float32Array(R + 1), sum = 0; for (j = 0; j <= R; j++) { W[j] = Math.exp(-j * j * f * f / (2 * sigma * sigma)); sum += j ? 2 * W[j] : W[j]; } for (j = 0; j <= R; j++) W[j] /= sum;
    s = line(line(s, sw, sh, n, W, R, true), sw, sh, n, W, R, false);
    if (f === 1) return s;
    var out = new Float32Array(w * h * n);
    for (y = 0; y < h; y++) {
      var fy = (y + .5) / f + .5, y0 = fy | 0, yb = y0 + 1; fy -= y0;
      for (x = 0; x < w; x++) {
        var fx = (x + .5) / f + .5, x0 = fx | 0, xb = x0 + 1; fx -= x0;
        for (k = 0; k < n; k++) out[(y * w + x) * n + k] = (s[(y0 * sw + x0) * n + k] * (1 - fx) + s[(y0 * sw + xb) * n + k] * fx) * (1 - fy) + (s[(yb * sw + x0) * n + k] * (1 - fx) + s[(yb * sw + xb) * n + k] * fx) * fy;
      }
    }
    return out;
  }
  function line(a, w, h, n, W, R, across) {
    var out = new Float32Array(a.length), len = across ? w : h, rows = across ? h : w, step = (across ? 1 : w) * n, next = (across ? w : 1) * n;
    for (var r = 0; r < rows; r++) for (var p = 0; p < len; p++) for (var k = 0; k < n; k++) {
      var at = r * next + k, v = a[at + p * step] * W[0];
      for (var j = 1; j <= R; j++) v += (a[at + (p < j ? 0 : p - j) * step] + a[at + (p + j >= len ? len - 1 : p + j) * step]) * W[j];
      out[at + p * step] = v;
    }
    return out;
  }
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  var CPU = {
    'org.lumasonus.invert': function (d, w, h, P) { for (var i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = d[i] + (255 - 2 * d[i]) * P.amount; },
    'org.lumasonus.adjust': function (d, w, h, P) {
      var lo = -128 / 224, hi = 127 / 224;
      for (var i = 0; i < d.length; i += 4) {
        var r = d[i] / 255, b = d[i + 2] / 255, y = .299 * r + .587 * d[i + 1] / 255 + .114 * b, cb = Math.max(lo, Math.min(hi, (b - y) / 1.772 * P.saturation)), cr = Math.max(lo, Math.min(hi, (r - y) / 1.402 * P.saturation));
        y = (Math.max(0, Math.min(1, ((16 + 219 * y) / 255 - .5) * P.contrast + .5 + P.brightness)) * 255 - 16) / 219; r = y + 1.402 * cr; b = y + 1.772 * cb;
        d[i] = r * 255; d[i + 1] = (y - .299 * r - .114 * b) / .587 * 255; d[i + 2] = b * 255;
      }
    },
    'org.lumasonus.grayscale': function (d, w, h, P) {
      for (var i = 0; i < d.length; i += 4) { var r = LIN[d[i]], g = LIN[d[i + 1]], b = LIN[d[i + 2]], y = .2126 * r + .7152 * g + .0722 * b; d[i] = back(r + (y - r) * P.amount); d[i + 1] = back(g + (y - g) * P.amount); d[i + 2] = back(b + (y - b) * P.amount); }
    },
    'org.lumasonus.vignette': function (d, w, h, P, t) {
      var half = Math.hypot(t.W, t.H) / 2, a = P.reach - P.softness / 2, b = P.reach + P.softness / 2;
      for (var i = 0, n = 0; i < d.length; i += 4, n++) { var x = t.x + n % w + .5 - P.centre[0] * t.W, y = t.y + (n / w | 0) + .5 - P.centre[1] * t.H, k = 1 - P.amount * smooth(a, b, Math.sqrt(x * x + y * y) / half); for (var c = 0; c < 3; c++) d[i + c] = back(LIN[d[i + c]] * k); }
    },
    'org.lumasonus.blur': function (d, w, h, P) {
      var a = new Float32Array(d.length), s = Math.max(P.radius / 3, .01), i, c; for (i = 0; i < d.length; i += 4) { a[i + 3] = d[i + 3] / 255; for (c = 0; c < 3; c++) a[i + c] = LIN[d[i + c]] * a[i + 3]; }
      a = blur(a, w, h, 4, Math.ceil(s * 3 - 1e-6), s); for (i = 0; i < d.length; i += 4) { var o = a[i + 3]; d[i + 3] = o * 255; for (c = 0; c < 3; c++) d[i + c] = o > 0 ? back(a[i + c] / o) : 0; }
    },
    'org.lumasonus.glow': function (d, w, h, P) {
      var a = new Float32Array(w * h * 3), i, n, c;
      for (i = n = 0; i < d.length; i += 4, n += 3) { var o = d[i + 3] / 255, r = LIN[d[i]] * o, g = LIN[d[i + 1]] * o, b = LIN[d[i + 2]] * o, k = smooth(P.threshold, P.threshold + .1, .2126 * r + .7152 * g + .0722 * b); a[n] = r * k; a[n + 1] = g * k; a[n + 2] = b * k; }
      a = blur(a, w, h, 3, Math.floor(P.radius), Math.max(P.radius / 2.5, .5)); for (i = n = 0; i < d.length; i += 4, n += 3) for (c = 0; c < 3; c++) d[i + c] = back(LIN[d[i + c]] + a[n + c] * P.strength * P.tint[c]);
    }
  };

  // ---- On the graphics card, as the BSFX format says
  var PRE = 'struct Params { size: vec2<f32>, origin: vec2<f32>, tile: vec2<f32>, time: f32, frame: f32,', BIND = '}\n@group(0) @binding(0) var src: texture_2d<f32>;\n@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;\n@group(0) @binding(2) var samp: sampler;\n@group(0) @binding(3) var<uniform> P: Params;\n@group(0) @binding(4) var prev: texture_2d<f32>;\n@group(0) @binding(5) var mask: texture_2d<f32>;\n' +
    'fn bsfx_inside(id: vec3<u32>) -> bool { return all(vec2<f32>(id.xy) < P.tile); }\nfn bsfx_last() -> vec2<i32> { return vec2<i32>(P.tile) - vec2<i32>(1); }\nfn bsfx_pos(id: vec3<u32>) -> vec2<f32> { return P.origin + vec2<f32>(id.xy) + vec2<f32>(0.5); }\n';
  function turn(format, sum) { return '@group(0) @binding(0) var a: texture_2d<f32>;\n@group(0) @binding(1) var b: texture_storage_2d<' + format + ', write>;\n@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3<u32>) { if (any(id.xy >= textureDimensions(b))) { return; } let c = textureLoad(a, vec2<i32>(id.xy), 0); ' + sum + ' }'; }
  var IN = turn('rgba16float', 'textureStore(b, vec2<i32>(id.xy), vec4<f32>(select(pow((c.rgb + 0.055) / 1.055, vec3<f32>(2.4)), c.rgb / 12.92, c.rgb <= vec3<f32>(0.04045)) * c.a, c.a));');
  var OUT = turn('rgba8unorm', 'let l = clamp(c.rgb / max(c.a, 0.00001), vec3<f32>(0.0), vec3<f32>(1.0)); textureStore(b, vec2<i32>(id.xy), clamp(vec4<f32>(select(1.055 * pow(l, vec3<f32>(1.0 / 2.4)) - 0.055, l * 12.92, l <= vec3<f32>(0.0031308)), c.a), vec4<f32>(0.0), vec4<f32>(1.0)));');
  // slow: also take a card that is only imitated by the processor; for the tests, as our own way is faster there
  function openCard(slow) {
    if (!navigator.gpu) return Promise.resolve(null);
    return navigator.gpu.requestAdapter().then(function (a) {
      if (!a || (!slow && (a.isFallbackAdapter || (a.info && a.info.isFallbackAdapter)))) return null;
      return a.requestDevice().then(function (dev) { var g = { dev: dev, made: {}, tiles: null, lost: false }; dev.lost.then(function () { g.lost = true; }); return g; });
    }).catch(function () { return null; });
  }
  function closeCard(g) { if (g) { g.lost = true; clearTiles(g); g.made = {}; g.dev.destroy(); } }
  function clearTiles(g) { if (g.tiles) { g.tiles.all.forEach(function (x) { x.destroy(); }); g.tiles = null; } }
  function pipe(g, look) { // compiled once while the window is open
    if (g.made[look.id]) return g.made[look.id];
    var D = g.dev, T = { rgba: 'vec4<f32>', point2d: 'vec2<f32>' };
    function shader(code) { return D.createShaderModule({ code: code }); }
    if (!g.made.turn) { g.made.turn = [IN, OUT].map(function (c) { return D.createComputePipeline({ layout: 'auto', compute: { module: shader(c), entryPoint: 'main' } }); }); }
    var C = 4, tex = { sampleType: 'float' }, group = g.made.group = g.made.group || D.createBindGroupLayout({ entries: [{ binding: 0, visibility: C, texture: tex }, { binding: 1, visibility: C, storageTexture: { format: 'rgba16float' } }, { binding: 2, visibility: C, sampler: {} }, { binding: 3, visibility: C, buffer: {} }, { binding: 4, visibility: C, texture: tex }, { binding: 5, visibility: C, texture: tex }] });
    var mix = look.kind === 'transition', m = shader(PRE + (mix ? ' progress: f32,' : '') + (look.params || []).map(function (p) { return p.id + ': ' + (T[p.type] || 'f32') + ','; }).join(' ') + (mix ? BIND.replace('var mask', 'var next') : BIND) + look.code), layout = D.createPipelineLayout({ bindGroupLayouts: [group] });
    return g.made[look.id] = (look.passes || ['main']).map(function (p) { return D.createComputePipeline({ layout: layout, compute: { module: m, entryPoint: p } }); });
  }
  function tilesOf(g, w, h) {
    if (g.tiles && g.tiles.w === w && g.tiles.h === h) return g.tiles;
    clearTiles(g); var D = g.dev, all = [], row = Math.ceil(w * 4 / 256) * 256; // 1: may be copied from, 2: copied to, 4: read, 8: written
    function tex(f, use, a, b) { var t = D.createTexture({ size: [a || w, b || h], format: f, usage: use }); all.push(t); return t; }
    function buf(size, usage) { var b = D.createBuffer({ size: size, usage: usage }); all.push(b); return b; }
    var t = { w: w, h: h, row: row, all: all, pic: tex('rgba8unorm', 6), src: tex('rgba16float', 12), two: [tex('rgba16float', 12), tex('rgba16float', 12)], out: tex('rgba8unorm', 9), mask: tex('rgba8unorm', 6, 1, 1), read: buf(row * h, 9), set: buf(4096, 72), samp: D.createSampler({ magFilter: 'linear', minFilter: 'linear' }) };
    D.queue.writeTexture({ texture: t.mask }, new Uint8Array([255, 255, 255, 255]), {}, [1, 1]); return g.tiles = t;
  }
  function settings(look, P, w, h, t) {
    var f = [t.W, t.H, t.x, t.y, w, h, 0, 0].concat(look.kind === 'transition' ? t.progress : []);
    (look.params || []).forEach(function (p) { var v = P[p.id], n = Array.isArray(v) ? v : [+v]; while (f.length % n.length) f.push(0); f.push.apply(f, n); });
    while (f.length % 4) f.push(0); return new Float32Array(f);
  }
  function onCard(g, look, P, d, w, h, t) {
    var D = g.dev; D.pushErrorScope('validation'); D.pushErrorScope('out-of-memory');
    var ps = pipe(g, look), T = tilesOf(g, w, h), e, mapped;
    function go(pl, layout, l) { var c = e.beginComputePass(); c.setPipeline(pl); c.setBindGroup(0, D.createBindGroup({ layout: layout, entries: l.map(function (r, n) { return { binding: n, resource: r }; }) })); c.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); c.end(); }
    function v(x) { return x.createView(); }
    D.queue.writeTexture({ texture: T.pic }, d, { bytesPerRow: w * 4 }, [w, h]); D.queue.writeBuffer(T.set, 0, settings(look, P, w, h, t)); e = D.createCommandEncoder();
    go(g.made.turn[0], g.made.turn[0].getBindGroupLayout(0), [v(T.pic), v(T.src)]);
    ps.forEach(function (p, n) { go(p, g.made.group, [v(T.src), v(T.two[n % 2]), T.samp, { buffer: T.set }, v(n ? T.two[(n + 1) % 2] : T.src), v(T.mask)]); });
    go(g.made.turn[1], g.made.turn[1].getBindGroupLayout(0), [v(T.two[(ps.length - 1) % 2]), v(T.out)]);
    e.copyTextureToBuffer({ texture: T.out }, { buffer: T.read, bytesPerRow: T.row }, [w, h]); D.queue.submit([e.finish()]);
    mapped = T.read.mapAsync(1).then(function () { return true; }, function () { return false; });
    return Promise.all([D.popErrorScope(), D.popErrorScope(), mapped]).then(function (r) {
      if (r[0] || r[1] || !r[2] || g.lost) throw new Error((r[0] || r[1] || { message: 'lost' }).message);
      var b = new Uint8Array(T.read.getMappedRange()); for (var y = 0; y < h; y++) d.set(b.subarray(y * T.row, y * T.row + w * 4), y * w * 4); T.read.unmap();
    });
  }

  // ---- One picture. go: {card, stopped(), says(share)}. Gives a new canvas; the one that came in stays as it is.
  // ---- Effects of the BSFX component (Luma & Sonus Studio's library, downloaded once): the program runs them, see src/bsfx.rs
  // The whole picture goes at once; the library cuts it into tiles itself.
  function byCore(look, P, from) {
    var W = from.width, H = from.height, d = from.getContext('2d').getImageData(0, 0, W, H), head = W + ' ' + H + '\n';
    (look.params || []).forEach(function (p) { var v = P[p.id]; v = Array.isArray(v) ? v : [typeof v === 'boolean' ? +v : p.type === 'int' ? Math.round(v) : +v]; head += p.id + ' ' + v.join(' ') + '\n'; });
    return fetch('api/bsfx/run?' + look.core, { method: 'POST', body: new Blob([head + '\n', d.data]) }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(t === 'none' || t === 'old' ? t : 'card'); });
      return r.arrayBuffer().then(function (b) { if (b.byteLength !== W * H * 4) throw new Error('card'); var out = canvas(W, H); d.data.set(new Uint8Array(b)); out.getContext('2d').putImageData(d, 0, 0); return out; });
    });
  }
  // What the component offers here: {offered, size, have, effects: [look]}. Nothing (offered "") where the program has none, as on Android.
  function component() {
    return fetch('api/bsfx').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (c) {
      c = c && typeof c.offered === 'string' ? c : { offered: '', have: '', effects: [] };
      c.effects = c.effects.filter(function (x) { return x.e && x.e.format === 'bsfx 0.1' && !LOOKS.some(function (l) { return l.id === x.e.id; }); }).map(function (x) { var l = x.e; l.core = x.name; return l; });
      return c;
    });
  }
  function get(file) { // the component, from the internet or from the same file kept somewhere
    return fetch('api/bsfx/' + (file ? 'file' : 'get'), { method: 'POST', body: file || '' }).then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error(t); return t; }); });
  }
  var GOT = { sum: 'That is not the right file for these effects.', none: 'These effects are not made for this computer yet.', http: 'The effects could not be downloaded. Try again later.', write: 'There is no room to keep them.', broken: 'The download was damaged. Try again.' };

  function run(look, P, from, go) {
    if (look.core) return byCore(look, P, from);
    var W = from.width, H = from.height, x = from.getContext('2d'), g = go.card && !go.card.lost ? go.card : null, own = CPU[look.id], m = look.margin; if (!g && !own) return Promise.reject(new Error('card'));
    m = m === 'all' ? Math.max(W, H) : Math.ceil(typeof m === 'string' ? P[m] : m || 0); m = Math.ceil(m / 8) * 8;
    var core = look.margin === 'all' ? m : g ? 1024 : 512, out = canvas(W, H), o = out.getContext('2d'), list = [], done = 0; if (look.margin === 'all' && W * H * 36 > 268435456) return Promise.reject(new Error('big'));
    for (var y = 0; y < H; y += core) for (var a = 0; a < W; a += core) list.push([a, y]);
    return list.reduce(function (p, c) {
      return p.then(function () {
        if (go.stopped && go.stopped()) throw new Error('stopped');
        var x0 = Math.max(0, c[0] - m), y0 = Math.max(0, c[1] - m), w = Math.min(W, c[0] + core + m) - x0, h1 = Math.min(H, c[1] + core + m) - y0, d = x.getImageData(x0, y0, w, h1), t = { x: x0, y: y0, W: W, H: H };
        return Promise.resolve(g ? onCard(g, look, P, d.data, w, h1, t).catch(function (e) { if (!own) throw e; g = null; own(d.data, w, h1, P, t); }) : own(d.data, w, h1, P, t)).then(function () {
          o.putImageData(d, x0, y0, c[0] - x0, c[1] - y0, core, core); if (go.says) go.says(++done / list.length);
          return list.length > 1 ? new Promise(function (k) { setTimeout(k, 0); }) : null; // the window keeps answering
        });
      });
    }, Promise.resolve()).then(function () { return out; }, function (e) { free(out); throw e; });
  }
  function start(look) { var P = {}; (look.params || []).forEach(function (p) { P[p.id] = Array.isArray(p.default) ? p.default.slice() : p.default; }); return P; }
  // Sizes in "px" are meant for a picture 1000 wide or high, so that a slider does the same on a small and on a big photo. small: how much smaller the picture worked on is.
  function sized(look, P, big, small) { var o = {}; (look.params || []).forEach(function (p) { o[p.id] = p.unit === 'px' ? Math.min(p.max, P[p.id] * big / 1000) * small : P[p.id]; }); return o; }

  // m: the photo; done(blob, ext, fx) gets the finished one and how it was made, or nothing to go back to the original.
  function open(m, dialog, done) {
    var list = LOOKS, was = m.fx, img = new Image(), look = null, P = {}, closed = false, card = null, view = canvas(1, 1), small, tiny, big, busy = false, more = false;
    var note = h('p.cutnote.soft', { role: 'status' }, 'Opening the photo…'), row = h('div.fxs'), extra = h('p.fxmore'), set = h('div.fxset'), use = h('button.primary', { disabled: true, onclick: save }, 'Use this'), body = h('div.effects', null, h('div.buttons', null, use, note), h('div.cutwrap', null, view), row, extra, set);
    view.className = 'cutview'; view.style.cursor = 'default'; view.setAttribute('role', 'img'); view.setAttribute('aria-label', 'The photo with the effect');
    body.gone = function () { closed = true; img.onload = img.onerror = null; img.src = ''; [small, tiny, view].concat([].slice.call(row.querySelectorAll('canvas'))).forEach(free); closeCard(card); card = null; };
    var close = dialog('Effects', body, true);
    function go() { return { card: card, stopped: function () { return closed; } }; }
    function copy(most) { var k = Math.min(1, most / big), c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k)), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c; }
    function show(c) { view.width = c.width; view.height = c.height; view.getContext('2d').drawImage(c, 0, 0); }
    function draw() { // the newest setting wins
      if (closed) return; if (!look) return show(small); if (busy) { more = true; return; } busy = true;
      run(look, sized(look, P, big, Math.max(small.width, small.height) / big), small, go()).then(function (c) { if (!closed) show(c); free(c); note.textContent = ''; }, fail).then(function () { busy = false; if (more) { more = false; draw(); } });
    }
    function fail(e) { if (closed) return; note.className = 'cutnote error'; note.textContent = e.message === 'card' ? 'This effect needs a newer graphics card or browser. The others work here.' : e.message === 'big' ? 'This photo is too big for this effect.' : e.message === 'none' ? 'This effect is not on this computer any more. Get the BSFX effects again.' : e.message === 'old' ? 'These BSFX effects need a newer Display Board Studio.' : 'This effect did not work here.'; }
    function thumb(l) { var c = tile(l); return function () { return closed ? null : run(l, sized(l, start(l), big, 110 / big), tiny, go()).then(function (r) { if (!closed) c.getContext('2d').drawImage(r, 0, 0); free(r); }, function () { c.style.opacity = .3; }); }; }
    function thumbs(l) { return l.map(thumb).reduce(function (q, f) { return q.then(f); }, Promise.resolve()); }
    // The BSFX component: its effects as more tiles, or a button to get them
    function offer(c) {
      extra.textContent = ''; if (closed || c.have || !c.offered) return;
      var say = h('span.soft', null, 'More effects (sepia, posterize, levels and others): BSFX effects, ' + Math.max(1, Math.round(c.size / 1e6)) + ' MB. '), pick = h('input', { type: 'file', accept: '.gz,.tgz', hidden: true });
      function got(p) {
        btn.disabled = from.disabled = true; say.textContent = 'Getting the BSFX effects…';
        p.then(component).then(function (n) { if (closed) return; list = LOOKS.concat(n.effects); offer(n); thumbs(n.effects); },
          function (e) { if (closed) return; say.textContent = (GOT[e.message] || 'There is no connection to the internet.') + ' '; btn.disabled = from.disabled = false; });
      }
      var btn = h('button', { onclick: function () { got(get()); } }, 'Get them'), from = h('button.quiet', { onclick: function () { pick.click(); } }, 'From a file');
      pick.onchange = function () { if (pick.files[0]) got(get(pick.files[0])); };
      extra.append(say, btn, ' ', from, pick);
    }
    function pick(l, b) { look = l; P = l ? start(l) : {}; note.className = 'cutnote soft'; note.textContent = ''; mark(); knobs(); draw(); }
    function mark() { [].forEach.call(row.children, function (b) { var on = b.look === look; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); use.disabled = !look && !was; use.textContent = look || !was ? 'Use this' : 'Use the original'; }
    function tile(l) { var c = canvas(tiny.width, tiny.height), b = h('button.fx', { title: l ? l.description || '' : '', onclick: function () { pick(l); } }, c, h('span', null, l ? l.name : 'Original')); b.look = l; c.getContext('2d').drawImage(tiny, 0, 0); row.appendChild(b); return c; }
    function knob(label, v, lo, hi, step, to) { return h('label.f', null, h('span', null, label), h('input', { type: 'range', min: lo, max: hi, step: step, value: v, oninput: function () { to(+this.value); draw(); } })); }
    function knobs() {
      set.textContent = ''; if (look) (look.params || []).forEach(function (p) {
        var v = P[p.id], top = p.unit === 'px' ? Math.min(p.max, p.max * 1000 / big) : p.max;
        if (p.type === 'double' || p.type === 'int') set.appendChild(knob(p.name, v, p.min, top, p.type === 'int' ? 1 : (top - p.min) / 200, function (n) { P[p.id] = n; }));
        else if (p.type === 'point2d') ['across', 'down'].forEach(function (w, n) { set.appendChild(knob(p.name + ', ' + w, v[n], 0, 1, .01, function (x) { v[n] = x; })); });
        else if (p.type === 'bool') set.appendChild(h('label.check', null, h('input', { type: 'checkbox', checked: v, onchange: function () { P[p.id] = this.checked; draw(); } }), p.name));
        else if (p.type === 'choice') set.appendChild(h('label.f', null, h('span', null, p.name), h('select', { onchange: function () { P[p.id] = +this.value; draw(); } }, p.choices.map(function (c, n) { return h('option', { value: n, selected: n === v }, c); }))));
        else set.appendChild(h('label.f', null, h('span', null, p.name), h('input', { type: 'color', value: '#' + v.slice(0, 3).map(function (c) { return ('0' + back(c).toString(16)).slice(-2); }).join(''), oninput: function () { for (var n = 0; n < 3; n++) v[n] = LIN[parseInt(this.value.substr(1 + n * 2, 2), 16)]; draw(); } })));
      });
    }
    function save() {
      if (!look) { close(); return done(); }
      var l = look, p = P, full = copy(big), g = go(); use.disabled = true; row.style.pointerEvents = set.style.pointerEvents = 'none'; set.style.opacity = .5; note.className = 'cutnote soft'; note.textContent = 'Working…'; g.says = function (n) { note.textContent = 'Working… ' + Math.round(n * 100) + '%'; };
      run(l, sized(l, p, big, 1), full, g).then(function (c) { return photo.save(c).then(function (b) { free(c); return b; }, function (e) { free(c); throw e; }); }).then(function (b) { free(full); if (closed) return; close(); done(b.blob, b.ext, { id: l.id, p: p }); }, function (e) { free(full); fail(e); use.disabled = false; row.style.pointerEvents = set.style.pointerEvents = set.style.opacity = ''; });
    }
    img.onerror = function () { note.className = 'cutnote error'; note.textContent = 'The photo could not be opened.'; };
    img.onload = function () {
      big = Math.max(img.naturalWidth, img.naturalHeight);
      Promise.all([openCard(effects.slow), component()]).then(function (a) {
        var g = a[0]; if (closed) return closeCard(g); card = g; small = copy(640); tiny = copy(110); note.textContent = ''; tile(null);
        list = LOOKS.concat(a[1].effects); look = was && list.filter(function (l) { return l.id === was.id; })[0] || null; P = look ? Object.assign(start(look), was.p) : {};
        thumbs(list).then(draw);
        mark(); knobs(); show(small); offer(a[1]);
      });
    };
    img.src = 'media/' + (was ? was.from : m.file);
  }
  return { pipe: pipe, settings: settings, open: open, component: component, get: get, run: run, start: start, sized: sized, openCard: openCard, closeCard: closeCard, own: CPU };
})();
if (typeof module !== 'undefined') module.exports = effects;
