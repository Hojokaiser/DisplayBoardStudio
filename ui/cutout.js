'use strict';
// Cutting something out of a photo: the rest becomes transparent.
// cutout.auto(ImageData) guesses what the photo is about and gives an alpha value (0 to 255) per pixel.
var cutout = (function () {
  var MOST = 2000;
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Halves of averaging: a box of (2r+1) x (2r+1), in time that doesn't depend on r.
  function blur(a, w, h, r) {
    var t = new Float32Array(a.length), o = new Float32Array(a.length), x, y, s, n;
    for (y = 0; y < h; y++) for (s = 0, n = 0, x = -r; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = s / n; }
    for (x = 0; x < w; x++) for (s = 0, n = 0, y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = s / n; }
    return o;
  }
  // Colours as people see differences: brightness counts for less than the colour itself.
  function tones(d, n) {
    var o = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { var r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; o[i * 3] = (.3 * r + .59 * g + .11 * b) * .8; o[i * 3 + 1] = (r - g) * .9; o[i * 3 + 2] = (.5 * (r + g) - b) * .7; }
    return o;
  }
  function near(c, k, t, i) { var best = 1e9, at = 0; for (var j = 0; j < k; j++) { var a = t[i] - c[j * 3], b = t[i + 1] - c[j * 3 + 1], e = t[i + 2] - c[j * 3 + 2], q = a * a + b * b + e * e; if (q < best) { best = q; at = j; } } return at; }
  function groups(t, n, k) {
    var c = new Float32Array(k * 3), i, j, round, to = new Uint8Array(n), far = new Float32Array(n).fill(1e9), at = n >> 1;
    for (j = 0; j < k; j++) { // each start is the colour least like those before it
      for (i = 0; i < 3; i++) c[j * 3 + i] = t[at * 3 + i];
      for (var m = -1, x = 0; x < n; x += 3) { var a = t[x * 3] - c[j * 3], b = t[x * 3 + 1] - c[j * 3 + 1], e = t[x * 3 + 2] - c[j * 3 + 2], q = a * a + b * b + e * e; if (q < far[x]) far[x] = q; if (far[x] > m) { m = far[x]; at = x; } }
    }
    for (round = 0; round < 8; round++) {
      var s = new Float64Array(k * 4); for (i = 0; i < n; i++) { j = to[i] = near(c, k, t, i * 3); s[j * 4]++; s[j * 4 + 1] += t[i * 3]; s[j * 4 + 2] += t[i * 3 + 1]; s[j * 4 + 3] += t[i * 3 + 2]; }
      for (j = 0; j < k; j++) if (s[j * 4]) for (i = 0; i < 3; i++) c[j * 3 + i] = s[j * 4 + 1 + i] / s[j * 4];
    }
    return to;
  }
  // The first guess says the edge of the photo is background. Then colours and neighbours correct it, round by round.
  function guess(d, w, h) {
    var n = w * h, t = tones(d, n), K = 24, to = groups(t, n, K), p = new Float32Array(n), i, x, y, j, round, edge = Math.max(2, Math.round(Math.min(w, h) * .03)), middle = new Float32Array(n), rim = new Uint8Array(n);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; var dx = (x / w - .5) * 2, dy = (y / h - .5) * 2, r = dx * dx + dy * dy; middle[i] = 1.1 - 2 * r;
      rim[i] = x < edge || x >= w - edge || y < edge ? 1 : 0; p[i] = rim[i] || y >= h - edge ? 0 : r < .5 ? .75 : .4;
    }
    var sum = 0, R = new Float32Array(n), D = new Float32Array(n);
    for (i = 0; i < n; i++) { var a = 0, b = 0; for (j = 0; j < 3; j++) { if ((i + 1) % w) a += Math.pow(t[i * 3 + j] - t[i * 3 + 3 + j], 2); if (i + w < n) b += Math.pow(t[i * 3 + j] - t[(i + w) * 3 + j], 2); } R[i] = a; D[i] = b; sum += a + b; }
    var beta = 1 / (sum / n + 1e-3); for (i = 0; i < n; i++) { R[i] = (i + 1) % w ? Math.exp(-R[i] * beta) : 0; D[i] = i + w < n ? Math.exp(-D[i] * beta) : 0; }
    for (round = 0; round < 6; round++) {
      var F = new Float64Array(K).fill(1), B = new Float64Array(K).fill(1), f = K, g = K, U = new Float32Array(n);
      for (i = 0; i < n; i++) { var q = p[i], back = (1 - q) * (rim[i] ? 20 : 1); F[to[i]] += q; f += q; B[to[i]] += back; g += back; }
      for (i = 0; i < n; i++) U[i] = Math.max(-3, Math.min(3, Math.log(F[to[i]] / f / (B[to[i]] / g)))) + middle[i] * (round < 2 ? .8 : .2) - (rim[i] ? 1.5 : 0);
      for (var s = 0; s < 40; s++) for (var odd = 0; odd < 2; odd++) for (y = 0; y < h; y++) for (x = (y + odd) % 2; x < w; x += 2) {
        i = y * w + x; var v = U[i];
        if (x + 1 < w) v += 3 * R[i] * (2 * p[i + 1] - 1); if (x) v += 3 * R[i - 1] * (2 * p[i - 1] - 1); if (y + 1 < h) v += 3 * D[i] * (2 * p[i + w] - 1); if (y) v += 3 * D[i - w] * (2 * p[i - w] - 1);
        p[i] = 1 / (1 + Math.exp(-v));
      }
    }
    // Small loose bits go, holes that don't reach the edge are filled.
    function areas(on) {
      var id = new Int32Array(n), size = [0], out = [false], st = [];
      for (var q = 0; q < n; q++) { if (id[q] || p[q] > .5 !== on) continue; var k = size.length; size.push(0); out.push(false); id[q] = k; st.push(q);
        while (st.length) { var c = st.pop(), cx = c % w; size[k]++; if (!cx || cx === w - 1 || c < w || c >= n - w) out[k] = true;
          [cx ? c - 1 : -1, cx < w - 1 ? c + 1 : -1, c - w, c + w].forEach(function (z) { if (z >= 0 && z < n && !id[z] && p[z] > .5 === on) { id[z] = k; st.push(z); } }); } }
      return { id: id, size: size, out: out };
    }
    var A = areas(true), big = Math.max.apply(null, A.size); for (i = 0; i < n; i++) if (A.id[i] && A.size[A.id[i]] < big * .12) p[i] = 0;
    A = areas(false); for (i = 0; i < n; i++) if (A.id[i] && !A.out[A.id[i]] && A.size[A.id[i]] < n * .02) p[i] = 1;
    return p;
  }
  function auto(img) {
    var W = img.width, H = img.height, k = Math.min(1, 300 / Math.max(W, H)), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), n = w * h, i, x, y;
    var big = canvas(W, H), small = canvas(w, h), X = small.getContext('2d'); big.getContext('2d').putImageData(img, 0, 0); X.imageSmoothingQuality = 'high'; X.drawImage(big, 0, 0, w, h);
    var d = X.getImageData(0, 0, w, h).data, p = guess(d, w, h), hard = new Float32Array(n); for (i = 0; i < n; i++) hard[i] = p[i] > .5 ? 1 : 0;
    // Carries the rough outline over to the real edges in the full photo (a guided filter).
    var I = new Float32Array(n), Ip = new Float32Array(n), II = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), r = 2; for (i = 0; i < n; i++) { I[i] = (.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]) / 255; Ip[i] = I[i] * hard[i]; II[i] = I[i] * I[i]; }
    var mI = blur(I, w, h, r), mp = blur(hard, w, h, r), mIp = blur(Ip, w, h, r), mII = blur(II, w, h, r); for (i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + 4e-4); b[i] = mp[i] - a[i] * mI[i]; }
    a = blur(a, w, h, r); b = blur(b, w, h, r);
    var o = new Uint8ClampedArray(W * H), D = img.data;
    for (y = 0; y < H; y++) { var v = Math.max(0, Math.min(h - 1.001, (y + .5) * h / H - .5)), y0 = v | 0, fy = v - y0;
      for (x = 0; x < W; x++) { var u = Math.max(0, Math.min(w - 1.001, (x + .5) * w / W - .5)), x0 = u | 0, fx = u - x0, q = y0 * w + x0, j = (y * W + x) * 4, m = function (z) { return (z[q] * (1 - fx) + z[q + 1] * fx) * (1 - fy) + (z[q + w] * (1 - fx) + z[q + w + 1] * fx) * fy; };
        var e = Math.max(0, Math.min(1, (m(a) * (.3 * D[j] + .59 * D[j + 1] + .11 * D[j + 2]) / 255 + m(b) - .35) / .4)); o[y * W + x] = e * e * (3 - 2 * e) * D[j + 3]; } }
    return o;
  }
  // Every pixel joined to the pressed one that has nearly its colour.
  function same(img, x, y, much) {
    var w = img.width, h = img.height, d = img.data, on = new Uint8Array(w * h), s = (y * w + x) * 4, st = [y * w + x], r = d[s], g = d[s + 1], b = d[s + 2], lim = much * much * 3; on[st[0]] = 1;
    while (st.length) { var c = st.pop(), cx = c % w; for (var k = 0; k < 4; k++) { var z = k === 0 ? (cx ? c - 1 : -1) : k === 1 ? (cx < w - 1 ? c + 1 : -1) : k === 2 ? c - w : c + w; if (z < 0 || z >= on.length || on[z]) continue; var j = z * 4, a = d[j] - r, e = d[j + 1] - g, f = d[j + 2] - b; if (a * a + e * e + f * f <= lim) { on[z] = 1; st.push(z); } } }
    return on;
  }

  // The window with the tools. file: the picture; done(blob, ratio, part) gets the result, part = what is left of [w, h].
  function open(file, dialog, track, done) {
    var img = new Image(); img.onload = function () {
      var k = Math.min(1, MOST / Math.max(img.naturalWidth, img.naturalHeight)), W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
      var src = canvas(W, H), S = src.getContext('2d', { willReadFrequently: true }), mask = canvas(W, H), M = mask.getContext('2d'), view = canvas(W, H), V = view.getContext('2d'), tool = 'erase', size = 6, much = 32, past = [], pen = null, path = null;
      S.drawImage(img, 0, 0, W, H); M.fillRect(0, 0, W, H); var data = S.getImageData(0, 0, W, H);
      function show() {
        V.globalCompositeOperation = 'copy'; V.globalAlpha = 1; V.drawImage(mask, 0, 0); V.globalCompositeOperation = 'source-in'; V.drawImage(src, 0, 0);
        if (tool === 'back') { V.globalCompositeOperation = 'destination-over'; V.globalAlpha = .3; V.drawImage(src, 0, 0); V.globalAlpha = 1; }
        V.globalCompositeOperation = 'source-over';
        if (path) { V.beginPath(); path.forEach(function (p, i) { V[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); var t = W / view.clientWidth; V.lineWidth = 5 * t; V.strokeStyle = '#fff'; V.stroke(); V.lineWidth = 2.5 * t; V.strokeStyle = '#14181f'; V.stroke(); }
      }
      function keep() { var c = canvas(W, H); c.getContext('2d').drawImage(mask, 0, 0); past.push(c); if (past.length > Math.max(2, Math.min(12, 1e8 / (W * H * 4)))) past.shift().width = 0; // at most about 100 MB
        undo.disabled = false; note.textContent = ''; }
      function at(e) { var b = view.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; }
      function stroke(p) { // a line of soft dots
        var r = Math.max(W, H) * size / 200, from = pen || p, l = Math.hypot(p[0] - from[0], p[1] - from[1]), n = Math.max(1, Math.ceil(l / (r / 4)));
        M.globalCompositeOperation = tool === 'back' ? 'source-over' : 'destination-out';
        for (var i = 1; i <= n; i++) { var x = from[0] + (p[0] - from[0]) * i / n, y = from[1] + (p[1] - from[1]) * i / n, g = M.createRadialGradient(x, y, r * .75, x, y, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); M.fillStyle = g; M.fillRect(x - r, y - r, r * 2, r * 2); }
        pen = p; show();
      }
      function down(e) {
        e.preventDefault(); var p = at(e);
        if (tool === 'colour') {
          keep(); var on = same(data, Math.max(0, Math.min(W - 1, p[0] | 0)), Math.max(0, Math.min(H - 1, p[1] | 0)), much), c = canvas(W, H), x = c.getContext('2d'), d = x.createImageData(W, H); for (var i = 0; i < on.length; i++) d.data[i * 4 + 3] = on[i] * 255;
          x.putImageData(d, 0, 0); M.globalCompositeOperation = 'destination-out'; M.drawImage(c, 0, 0); M.filter = 'blur(1.200px)'; M.drawImage(c, 0, 0); M.filter = 'none'; return show();
        }
        if (tool === 'around') { path = [p]; return track(e, function (v) { path.push(at(v)); show(); }, function (v, stopped) {
          var l = path; path = null; if (stopped || l.length < 8) return show(); keep(); M.globalCompositeOperation = 'destination-in'; M.fillStyle = '#000'; M.beginPath(); l.forEach(function (q, i) { M[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); M.closePath(); M.fill(); show();
        }); }
        keep(); pen = null; stroke(p); track(e, function (v) { stroke(at(v)); }, function () { pen = null; });
      }
      function left() { // what remains: [x, y, w, h], or nothing
        var d = M.getImageData(0, 0, W, H).data, a = W, b = H, c = -1, e = -1; for (var i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 12) { var x = n % W, y = n / W | 0; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; }
        return c < 0 ? null : [a, b, c - a + 1, e - b + 1];
      }
      view.className = 'cutview'; view.onpointerdown = down; view.setAttribute('aria-label', 'The photo');
      var note = h('p.cutnote', { role: 'status' }), undo = h('button', { disabled: true, onclick: function () { var c = past.pop(); M.globalCompositeOperation = 'copy'; M.drawImage(c, 0, 0); undo.disabled = !past.length; show(); } }, 'Undo'), hint = h('p.soft'), seg = h('div.seg'), slide = h('div');
      var TOOLS = { erase: ['Erase', 'Rub over what should go.'], back: ['Bring back', 'Rub over what should come back. Removed parts show faintly.'], around: ['Cut around', 'Draw a line around what you want to keep.'], colour: ['Remove a colour', 'Press the background. Everything joined to it with nearly the same colour goes.'] };
      function draw() {
        seg.textContent = ''; Object.keys(TOOLS).forEach(function (t) { seg.appendChild(h('button' + (t === tool ? '.on' : ''), { 'aria-pressed': String(t === tool), onclick: function () { tool = t; draw(); show(); } }, TOOLS[t][0])); }); hint.textContent = TOOLS[tool][1]; slide.textContent = '';
        if (tool !== 'around') slide.appendChild(h('label.f', null, h('span', null, tool === 'colour' ? 'How much' : 'Brush size'), h('input', { type: 'range', min: tool === 'colour' ? 6 : 1, max: tool === 'colour' ? 90 : 25, value: tool === 'colour' ? much : size, oninput: function () { if (tool === 'colour') much = +this.value; else size = +this.value; } })));
      }
      var go = h('button.primary', { onclick: function () {
        note.className = 'cutnote soft'; note.textContent = 'Looking for the edges…'; go.disabled = true;
        setTimeout(function () {
          var a = auto(data), d = new ImageData(W, H), sum = 0; for (var i = 0; i < a.length; i++) { d.data[i * 4 + 3] = a[i]; sum += a[i]; } go.disabled = false; sum /= a.length * 255;
          if (sum < .01 || sum > .985) { note.className = 'cutnote error'; note.textContent = 'The background is too much like the rest. Use “Cut around” or “Erase” instead.'; return; }
          keep(); M.putImageData(d, 0, 0); note.className = 'cutnote good'; note.textContent = 'Done. Touch it up with “Erase” and “Bring back” if needed.'; tool = 'back'; draw(); tool = 'erase'; draw(); show();
        }, 60);
      } }, 'Remove background');
      var use = h('button.primary', { onclick: function () {
        var r = left(); if (!r) { note.className = 'cutnote error'; note.textContent = 'Nothing is left. Press Undo.'; return; }
        path = null; tool = 'erase'; show(); var c = canvas(r[2], r[3]); c.getContext('2d').drawImage(view, -r[0], -r[1]); use.disabled = true; use.textContent = 'Saving…';
        c.toBlob(function (b) { close(); done(b, r[2] / r[3], [r[2] / W, r[3] / H]); }, 'image/png');
      } }, 'Use this');
      var body = h('div.cutout', null, h('div.buttons', null, go, undo, h('span.gap'), use), h('div.cutwrap', null, view), note, seg, hint, slide);
      body.gone = function () { [src, mask, view].concat(past).forEach(function (c) { c.width = c.height = 0; }); };
      var close = dialog('Cut out', body, true);
      draw(); show();
    }; img.src = 'media/' + file;
  }
  return { open: open, auto: auto };
})();
