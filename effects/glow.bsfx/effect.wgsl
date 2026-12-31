// 1: keep what is brighter than the threshold; 2, 3: blur it across, then down; 4: add it back.
fn px(id: vec3<u32>) -> vec2<i32> { return vec2<i32>(id.xy); }

@compute @workgroup_size(8, 8)
fn bright(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let c = textureLoad(src, px(id), 0);
  let l = dot(c.rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
  let k = smoothstep(P.threshold, P.threshold + 0.1, l);
  textureStore(dst, px(id), vec4<f32>(c.rgb * k, 0.0));
}

fn blur(id: vec3<u32>, step: vec2<i32>) {
  let r = i32(P.radius);
  let sigma = max(P.radius / 2.5, 0.5);
  var sum = vec3<f32>(0.0);
  var wsum = 0.0;
  let last = bsfx_last();
  for (var i = -r; i <= r; i++) {
    let w = exp(-f32(i * i) / (2.0 * sigma * sigma));
    let p = clamp(px(id) + step * i, vec2<i32>(0), last);
    sum += textureLoad(prev, p, 0).rgb * w;
    wsum += w;
  }
  textureStore(dst, px(id), vec4<f32>(sum / wsum, 0.0));
}

@compute @workgroup_size(8, 8)
fn blur_h(@builtin(global_invocation_id) id: vec3<u32>) { if (bsfx_inside(id)) { blur(id, vec2<i32>(1, 0)); } }

@compute @workgroup_size(8, 8)
fn blur_v(@builtin(global_invocation_id) id: vec3<u32>) { if (bsfx_inside(id)) { blur(id, vec2<i32>(0, 1)); } }

@compute @workgroup_size(8, 8)
fn add(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let c = textureLoad(src, px(id), 0);
  let g = textureLoad(prev, px(id), 0).rgb * P.strength * P.tint.rgb;
  textureStore(dst, px(id), vec4<f32>(c.rgb + g * c.a, c.a));
}
