'use strict';
// Runs a transition (BSFX 0.2) on the card, for tests/morph.window.js and as an example of a host. Needs ui/effects.js.
// ---- From one picture to another (BSFX 0.2). Two canvases of the same size go to the card once; then at(progress, g) draws each moment on g.
// Everything else here waits for the one before, so a caller must too. close() frees it. Fails with "card" where there is none.
function between(g, look, P, a, b) {
  var D = g && !g.lost && g.dev, W = a.width, H = a.height, all = []; if (!D || W !== b.width || H !== b.height || W * H * 48 > 536870912) return Promise.reject(new Error('card'));
  function close() { all.forEach(function (x) { x.destroy(); }); all = []; }
  function tex(f, use) { var t = D.createTexture({ size: [W, H], format: f, usage: use }); all.push(t); return t; }
  function buf(size, usage) { var x = D.createBuffer({ size: size, usage: usage }); all.push(x); return x; }
  function v(x) { return x.createView(); }
  D.pushErrorScope('validation'); D.pushErrorScope('out-of-memory');
  var ps, two, out, read, set, samp, pics, row = Math.ceil(W * 4 / 256) * 256, pix = new ImageData(W, H);
  function pass(e, pl, layout, l) { var c = e.beginComputePass(); c.setPipeline(pl); c.setBindGroup(0, D.createBindGroup({ layout: layout, entries: l.map(function (r, n) { return { binding: n, resource: r }; }) })); c.dispatchWorkgroups(Math.ceil(W / 8), Math.ceil(H / 8)); c.end(); }
  try {
    ps = effects.pipe(g, look); two = [tex('rgba16float', 12), tex('rgba16float', 12)]; out = tex('rgba8unorm', 9); read = buf(row * H, 9); set = buf(4096, 72); samp = D.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    pics = [a, b].map(function (c) {
      var raw = tex('rgba8unorm', 6), t = tex('rgba16float', 12), e = D.createCommandEncoder(); D.queue.writeTexture({ texture: raw }, c.getContext('2d').getImageData(0, 0, W, H).data, { bytesPerRow: W * 4 }, [W, H]);
      pass(e, g.made.turn[0], g.made.turn[0].getBindGroupLayout(0), [v(raw), v(t)]); D.queue.submit([e.finish()]); return t;
    });
  } catch (x) { D.popErrorScope(); D.popErrorScope(); close(); return Promise.reject(new Error('card')); }
  function check() { return Promise.all([D.popErrorScope(), D.popErrorScope()]).then(function (r) { if (r[0] || r[1] || g.lost) { close(); var x = new Error('card'); x.why = (r[0] || r[1] || {}).message; throw x; } }); }
  return check().then(function () {
    return { close: close, at: function (progress, x) {
      D.pushErrorScope('validation'); D.pushErrorScope('out-of-memory'); D.queue.writeBuffer(set, 0, effects.settings(look, P, W, H, { W: W, H: H, x: 0, y: 0, progress: progress })); var e = D.createCommandEncoder();
      ps.forEach(function (p, n) { pass(e, p, g.made.group, [v(pics[0]), v(two[n % 2]), samp, { buffer: set }, v(n ? two[(n + 1) % 2] : pics[0]), v(pics[1])]); });
      pass(e, g.made.turn[1], g.made.turn[1].getBindGroupLayout(0), [v(two[(ps.length - 1) % 2]), v(out)]); e.copyTextureToBuffer({ texture: out }, { buffer: read, bytesPerRow: row }, [W, H]); D.queue.submit([e.finish()]);
      return Promise.all([check(), read.mapAsync(1)]).then(function () { var b = new Uint8Array(read.getMappedRange()); for (var y = 0; y < H; y++) pix.data.set(b.subarray(y * row, y * row + W * 4), y * W * 4); read.unmap(); x.putImageData(pix, 0, 0); }, function () { close(); throw new Error('card'); });
    } };
  });
}

