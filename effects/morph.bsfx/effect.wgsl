// Passes 1 to 7 find the movement on a small copy, kept in the top left corner of the working picture:
//   place 0: both pictures, one cell for `cell()` pixels: brightness and tint of Source, then of Target
//   place 1: the movement of each cell in pixels: from Source to Target (xy), and back (zw)
//   place 2: both pictures once more four times smaller, then the first rough movement, then (2 x 2 cells each) the
//            movement that leads to this place at this moment: from Source (xy) and from Target (zw)
// Pass 8 draws the picture.
fn cell() -> f32 { return max(5.0, ceil(max(P.size.x, P.size.y) / 240.0)); }
fn cells() -> vec2<i32> { return vec2<i32>(ceil(P.size / cell())); }
fn few() -> vec2<i32> { return (cells() + vec2<i32>(3)) / 4; }
fn in_cells(p: vec2<i32>, n: i32) -> bool { return p.x >= cells().x * n && p.x < cells().x * (n + 1) && p.y < cells().y; }
fn in_few(p: vec2<i32>) -> bool { let q = p - vec2<i32>(cells().x * 2, 0); return q.x >= 0 && all(q < few()); }
fn eye(c: vec4<f32>) -> vec2<f32> { let s = sqrt(max(c.rgb, vec3<f32>(0.0))); return vec2<f32>(dot(s, vec3<f32>(0.3, 0.55, 0.15)) + c.a * 0.2, (s.r - s.b) * 0.5); }
fn both(p: vec2<f32>) -> vec4<f32> { let u = p / P.size; return vec4<f32>(eye(textureSampleLevel(src, samp, u, 0.0)), eye(textureSampleLevel(next, samp, u, 0.0))); }
fn small(p: vec2<i32>) -> vec4<f32> { return textureLoad(prev, clamp(p, vec2<i32>(0), cells() - vec2<i32>(1)), 0); }
fn tiny(p: vec2<i32>) -> vec4<f32> { return textureLoad(prev, clamp(p, vec2<i32>(0), few() - vec2<i32>(1)) + vec2<i32>(cells().x * 2, 0), 0); }
fn flow(p: vec2<i32>) -> vec4<f32> { return textureLoad(prev, clamp(p, vec2<i32>(0), cells() - vec2<i32>(1)) + vec2<i32>(cells().x, 0), 0); }
fn off(d: vec2<f32>) -> f32 { return min(dot(abs(d), vec2<f32>(1.0, 1.0)), 0.5); }

@compute @workgroup_size(8, 8)
fn shrink(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy); let big = in_few(p);
  if (!bsfx_inside(id) || !(in_cells(p, 0) || big)) { return; }
  let wide = select(cell(), cell() * 4.0, big); let q = vec2<f32>(p - select(vec2<i32>(0), vec2<i32>(cells().x * 2, 0), big));
  let n = select(4, 8, big); var sum = vec4<f32>(0.0);
  for (var y = 0; y < n; y++) { for (var x = 0; x < n; x++) { sum += both((q + (vec2<f32>(f32(x), f32(y)) + 0.5) / f32(n)) * wide); } }
  textureStore(dst, p, sum / f32(n * n));
}

// How badly the surroundings of a in one picture and of a + d in the other fit. way 0: Source to Target.
// The pattern counts most and how bright it is as a whole counts less: behind a thing that moved there is something else now.
fn tiny_cost(a: vec2<i32>, d: vec2<i32>, way: i32) -> f32 {
  var o: array<vec2<f32>, 9>; var mean = vec2<f32>(0.0);
  for (var i = 0; i < 9; i++) { let q = a + vec2<i32>(i % 3 - 1, i / 3 - 1); let s = tiny(q); let t = tiny(q + d); o[i] = select(s.zw - t.xy, s.xy - t.zw, way == 0); mean += o[i] / 9.0; }
  var sum = off(mean) * 9.0 * 0.35;
  for (var i = 0; i < 9; i++) { sum += off(o[i] - mean); }
  return sum;
}
fn small_cost(a: vec2<i32>, d: vec2<i32>, way: i32) -> f32 {
  var o: array<vec2<f32>, 13>; var mean = vec2<f32>(0.0);
  for (var i = 0; i < 13; i++) { let q = a + vec2<i32>((i * 2) % 5 - 2, (i * 2) / 5 - 2); let s = small(q); let t = small(q + d); o[i] = select(s.zw - t.xy, s.xy - t.zw, way == 0); mean += o[i] / 13.0; }
  var sum = off(mean) * 13.0 * 0.35;
  for (var i = 0; i < 13; i++) { sum += off(o[i] - mean); }
  return sum;
}

@compute @workgroup_size(8, 8)
fn wide(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy);
  if (!bsfx_inside(id)) { return; }
  if (in_cells(p, 0)) { textureStore(dst, p, textureLoad(prev, p, 0)); return; }
  if (!in_few(p)) { return; }
  let a = p - vec2<i32>(cells().x * 2, 0);
  let n = i32(min(48.0, ceil(P.reach * f32(max(few().x, few().y)))));
  var best = vec2<f32>(1e9); var shift = vec4<f32>(0.0);
  for (var y = -n; y <= n; y++) { for (var x = -n; x <= n; x++) {
    let d = vec2<i32>(x, y); let q = a + d;
    if (any(q < vec2<i32>(0)) || any(q >= few())) { continue; }
    let far = length(vec2<f32>(d)) * 0.002; // of two that fit as well, the nearer one
    let f = tiny_cost(a, d, 0) + far; let b = tiny_cost(a, d, 1) + far;
    if (f < best.x) { best.x = f; shift = vec4<f32>(vec2<f32>(d), shift.zw); }
    if (b < best.y) { best.y = b; shift = vec4<f32>(shift.xy, vec2<f32>(d)); }
  } }
  textureStore(dst, p, shift);
}

@compute @workgroup_size(8, 8)
fn near(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy);
  if (!bsfx_inside(id)) { return; }
  if (in_cells(p, 0)) { textureStore(dst, p, textureLoad(prev, p, 0)); return; }
  if (!in_cells(p, 1)) { return; }
  let a = p - vec2<i32>(cells().x, 0);
  var out = vec4<f32>(0.0);
  for (var way = 0; way < 2; way++) {
    var best = small_cost(a, vec2<i32>(0), way) + 0.1; var shift = vec2<i32>(0);
    for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { // what the cells around found
      let m = tiny(a / 4 + vec2<i32>(x, y)); let d = vec2<i32>(select(m.zw, m.xy, way == 0)) * 4; let c = small_cost(a, d, way);
      if (c < best) { best = c; shift = d; }
    } }
    let start = shift;
    for (var y = -3; y <= 3; y++) { for (var x = -3; x <= 3; x++) {
      let d = start + vec2<i32>(x, y); let c = small_cost(a, d, way) + length(vec2<f32>(f32(x), f32(y))) * 0.003;
      if (c < best) { best = c; shift = d; }
    } }
    if (way == 0) { out = vec4<f32>(vec2<f32>(shift), out.zw); } else { out = vec4<f32>(out.xy, vec2<f32>(shift)); }
  }
  textureStore(dst, p, out * cell());
}

// How different both pictures are around a cell: where nothing changed, nothing moved.
fn changed(a: vec2<i32>) -> f32 { let s = small(a); return off(s.xy - s.zw); }
// The cells around decide together: what most of them say and what fits here. Only those count where something changed.
@compute @workgroup_size(8, 8)
fn agree(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy);
  if (!bsfx_inside(id)) { return; }
  if (in_cells(p, 0)) { textureStore(dst, p, textureLoad(prev, p, 0)); return; }
  if (!in_cells(p, 1)) { return; }
  let a = p - vec2<i32>(cells().x, 0);
  var all: array<vec4<f32>, 49>; var say: array<f32, 49>; var most = 0.0;
  for (var i = 0; i < 49; i++) { let q = a + vec2<i32>(i % 7 - 3, i / 7 - 3); all[i] = flow(q); say[i] = smoothstep(0.01, 0.06, changed(q)); most = max(most, say[i]); }
  if (most < 0.1) { textureStore(dst, p, vec4<f32>(0.0)); return; }
  var best = vec2<f32>(1e9); var out = vec4<f32>(0.0);
  for (var j = 0; j < 50; j += 2) {
    var m = vec4<f32>(0.0); if (j < 49) { m = all[j]; } if (j == 48) { m = all[24]; }
    var votes = vec2<f32>(0.0);
    for (var i = 0; i < 49; i++) { votes += say[i] * vec2<f32>(max(0.0, 1.0 - length(m.xy - all[i].xy) / cell() / 2.0), max(0.0, 1.0 - length(m.zw - all[i].zw) / cell() / 2.0)); }
    let cost = vec2<f32>(small_cost(a, vec2<i32>(round(m.xy / cell())), 0), small_cost(a, vec2<i32>(round(m.zw / cell())), 1)) - votes * 0.06;
    if (cost.x < best.x) { best.x = cost.x; out = vec4<f32>(m.xy, out.zw); }
    if (cost.y < best.y) { best.y = cost.y; out = vec4<f32>(out.xy, m.zw); }
  }
  textureStore(dst, p, out);
}

// To the pixel, on the pictures themselves.
@compute @workgroup_size(8, 8)
fn fine(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy);
  if (!bsfx_inside(id)) { return; }
  if (in_cells(p, 0)) { textureStore(dst, p, textureLoad(prev, p, 0)); return; }
  if (!in_cells(p, 1)) { return; }
  let a = p - vec2<i32>(cells().x, 0); let c = (vec2<f32>(a) + 0.5) * cell(); var out = flow(a);
  var s: array<vec4<f32>, 25>;
  for (var i = 0; i < 25; i++) { s[i] = both(c + vec2<f32>(f32(i % 5 - 2), f32(i / 5 - 2)) * cell() * 0.6); }
  for (var k = 0; k < 2; k++) {
    let step = select(cell() / 16.0, cell() / 4.0, k == 0); let start = out; var best = vec2<f32>(1e9);
    for (var j = 0; j < 25; j++) {
      let d = vec2<f32>(f32(j % 5 - 2), f32(j / 5 - 2)) * step; var sum = vec2<f32>(length(d) * 0.001 / cell());
      for (var i = 0; i < 25; i++) {
        let q = c + vec2<f32>(f32(i % 5 - 2), f32(i / 5 - 2)) * cell() * 0.6;
        sum += vec2<f32>(off(s[i].xy - eye(textureSampleLevel(next, samp, (q + start.xy + d) / P.size, 0.0))), off(s[i].zw - eye(textureSampleLevel(src, samp, (q + start.zw + d) / P.size, 0.0))));
      }
      if (sum.x < best.x) { best.x = sum.x; out = vec4<f32>(start.xy + d, out.zw); }
      if (sum.y < best.y) { best.y = sum.y; out = vec4<f32>(out.xy, start.zw + d); }
    }
  }
  textureStore(dst, p, out);
}

// The vote once more, wider, and then the average of all who agree with the winner: smooth inside a thing, sharp at its edge.
@compute @workgroup_size(8, 8)
fn soften(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy);
  if (!bsfx_inside(id) || !in_cells(p, 1)) { return; }
  let a = p - vec2<i32>(cells().x, 0);
  var all: array<vec4<f32>, 49>; var say: array<vec2<f32>, 49>; var most = 0.0;
  for (var i = 0; i < 49; i++) {
    let o = vec2<i32>(i % 7 - 3, i / 7 - 3) * 3; let q = a / 3 * 3 + o; all[i] = flow(q); let c = (vec2<f32>(q) + 0.5) * cell();
    let sure = exp(-vec2<f32>(lost(c, all[i].xy, 0), lost(c, all[i].zw, 1)) / cell());
    say[i] = (0.05 + sure) * smoothstep(0.01, 0.06, changed(q)) * exp(-dot(vec2<f32>(o), vec2<f32>(o)) / 200.0); most = max(most, changed(q));
  }
  if (most < 0.02) { textureStore(dst, p, vec4<f32>(0.0)); return; }
  var best = vec2<f32>(1e9); var win = vec4<f32>(0.0);
  for (var j = 0; j < 49; j++) {
    let m = all[j]; var votes = vec2<f32>(0.0);
    for (var i = 0; i < 49; i++) { votes += say[i] * vec2<f32>(max(0.0, 1.0 - length(m.xy - all[i].xy) / cell() / 2.0), max(0.0, 1.0 - length(m.zw - all[i].zw) / cell() / 2.0)); }
    let cost = vec2<f32>(small_cost(a, vec2<i32>(round(m.xy / cell())), 0), small_cost(a, vec2<i32>(round(m.zw / cell())), 1)) - votes * 0.35;
    if (cost.x < best.x) { best.x = cost.x; win = vec4<f32>(m.xy, win.zw); }
    if (cost.y < best.y) { best.y = cost.y; win = vec4<f32>(win.xy, m.zw); }
  }
  var sum = win * 0.01; var n = vec2<f32>(0.01);
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let m = flow(a + vec2<i32>(x, y)); let w = max(vec2<f32>(0.0), 1.0 - vec2<f32>(length(m.xy - win.xy), length(m.zw - win.zw)) / cell() / 1.5);
    sum += m * w.xxyy; n += w;
  } }
  textureStore(dst, p, sum / n.xxyy);
}

@compute @workgroup_size(8, 8)
fn lead(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = vec2<i32>(id.xy);
  if (!bsfx_inside(id)) { return; }
  if (in_cells(p, 1)) { textureStore(dst, p, textureLoad(prev, p, 0)); return; }
  let q = p - vec2<i32>(cells().x * 2, 0); let half = (cells() + vec2<i32>(1)) / 2;
  if (q.x < 0 || any(q >= half)) { return; }
  let t = moment(); let x = (vec2<f32>(q) * 2.0 + 1.0) * cell(); let near = cell() * 2.5;
  var best = vec2<f32>(1e9); var out = vec4<f32>(0.0);
  for (var j = 0; j < half.y; j++) { for (var i = 0; i < half.x; i++) { // every second cell of the whole picture
    let c = vec2<i32>(i * 2 + (j & 1), j * 2); let m = flow(c); let a = (vec2<f32>(c) + 0.5) * cell();
    let miss = vec2<f32>(length(a + m.xy * t - x), length(a + m.zw * (1.0 - t) - x));
    if (miss.x < near) { let s = miss.x + worth(a, m.xy, 0); if (s < best.x) { best.x = s; out = vec4<f32>(m.xy, out.zw); } }
    if (miss.y < near) { let s = miss.y + worth(a, m.zw, 1); if (s < best.y) { best.y = s; out = vec4<f32>(out.xy, m.zw); } }
  } }
  textureStore(dst, p, out);
}

fn moment() -> f32 { let t = clamp(P.progress, 0.0, 1.0); return select(t, t * t * (3.0 - 2.0 * t), P.gentle > 0.5); }
fn place(a: vec2<f32>) -> vec2<i32> { return vec2<i32>(floor(clamp(a, vec2<f32>(0.0), P.size - 1.0) / cell())); }
// How far from the same place one ends, there and back again
fn lost(a: vec2<f32>, m: vec2<f32>, way: i32) -> f32 { let b = flow(place(a + m)); return length(m + select(b.xy, b.zw, way == 0)); }
// What moves passes in front of what stands still; what is not sure goes last.
fn worth(a: vec2<f32>, m: vec2<f32>, way: i32) -> f32 { let l = lost(a, m, way) / cell(); return select(min(l, 20.0) * cell() * 4.0, -min(length(m) / cell(), 4.0) * cell(), l < 1.5); }
fn flow_at(p: vec2<f32>) -> vec4<f32> {
  let q = clamp(p, vec2<f32>(0.0), P.size) / cell() - 0.5; let i = vec2<i32>(floor(q)); let f = q - floor(q);
  return mix(mix(flow(i), flow(i + vec2<i32>(1, 0)), f.x), mix(flow(i + vec2<i32>(0, 1)), flow(i + vec2<i32>(1, 1)), f.x), f.y);
}
// The place in the picture that goes (way 0) or comes (way 1) whose movement leads through x, and how well it does.
fn through(x: vec2<f32>, t: f32, way: i32) -> vec3<f32> {
  let share = select(1.0 - t, t, way == 0); var best = vec4<f32>(x, 1e9, 0.0); let half = (cells() + vec2<i32>(1)) / 2;
  for (var k = 0; k < 10; k++) {
    let q = clamp(vec2<i32>(floor(x / cell() / 2.0)) + vec2<i32>(k % 3 - 1, (k / 3) % 3 - 1), vec2<i32>(0), half - vec2<i32>(1));
    let l = textureLoad(prev, q + vec2<i32>(cells().x * 2, 0), 0); var m = select(l.zw, l.xy, way == 0); if (k == 9) { m = vec2<f32>(0.0); }
    var a = x - m * share; let f = flow(place(a)); let own = select(f.zw, f.xy, way == 0); a = x - own * share;
    let g = flow(place(a)); let now = select(g.zw, g.xy, way == 0); let miss = length(a + now * share - x);
    let score = miss * 2.0 + worth(a, now, way);
    if (score < best.z) { best = vec4<f32>(a, score, miss); }
  }
  let m = flow_at(best.xy); let go = select(m.zw, m.xy, way == 0); var a = best.xy;
  if (length(x - go * share - a) < cell()) { a = x - go * share; } // smoothly from cell to cell
  let gone = any(a < vec2<f32>(-1.0)) || any(a > P.size + vec2<f32>(1.0));
  return vec3<f32>(a, select(exp(-best.w / cell()) * exp(-lost(a, go, way) / cell() * 2.0), 0.0, gone));
}

@compute @workgroup_size(8, 8)
fn morph(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let p = vec2<i32>(id.xy); let x = bsfx_pos(id); var t = clamp(P.progress, 0.0, 1.0);
  if (t <= 0.0) { textureStore(dst, p, textureLoad(src, p, 0)); return; }
  if (t >= 1.0) { textureStore(dst, p, textureLoad(next, p, 0)); return; }
  t = moment();
  let a = through(x, t, 0); let b = through(x, t, 1);
  let s = textureSampleLevel(src, samp, a.xy / P.size, 0.0); let e = textureSampleLevel(next, samp, b.xy / P.size, 0.0);
  let wa = a.z * (1.0 - t); let wb = b.z * t;
  // Where nothing fits: what is here in both pictures, but not what surely went away from here or surely came from elsewhere.
  let f = flow(place(x)); let went = left(x, f.xy, 0); let came = left(x, f.zw, 1); let ra = (1.0 - t) * went + 1e-4; let rb = t * came + 1e-4; let rest = 0.02;
  textureStore(dst, p, (s * wa + e * wb + (textureLoad(src, p, 0) * ra + textureLoad(next, p, 0) * rb) / (ra + rb) * rest) / (wa + wb + rest));
}
// 1: it stays or nobody knows, 0: it surely moves
fn left(a: vec2<f32>, m: vec2<f32>, way: i32) -> f32 { return 1.0 - smoothstep(0.5, 1.5, length(m) / cell()) * (1.0 - smoothstep(1.0, 3.0, lost(a, m, way) / cell())); }
