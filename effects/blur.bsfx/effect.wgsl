fn to_srgb(c: vec3<f32>) -> vec3<f32> { return select(1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3<f32>(0.0031308)); }
fn to_lin(c: vec3<f32>) -> vec3<f32> { return select(pow((max(c, vec3<f32>(0.0)) + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045)); }
// sigma = radius / 3; taps reach 3 sigma either side
fn blur(id: vec3<u32>, step: vec2<i32>, img: texture_2d<f32>) {
  let sigma = max(P.radius / 3.0, 0.01);
  let r = i32(ceil(sigma * 3.0));
  var sum = vec4<f32>(0.0);
  var wsum = 0.0;
  let last = bsfx_last();
  for (var i = -r; i <= r; i++) {
    let w = exp(-f32(i * i) / (2.0 * sigma * sigma));
    sum += textureLoad(img, clamp(vec2<i32>(id.xy) + step * i, vec2<i32>(0), last), 0) * w;
    wsum += w;
  }
  textureStore(dst, vec2<i32>(id.xy), sum / wsum);
}
@compute @workgroup_size(8, 8)
fn blur_h(@builtin(global_invocation_id) id: vec3<u32>) { if (bsfx_inside(id)) { blur(id, vec2<i32>(1, 0), src); } }
@compute @workgroup_size(8, 8)
fn blur_v(@builtin(global_invocation_id) id: vec3<u32>) { if (bsfx_inside(id)) { blur(id, vec2<i32>(0, 1), prev); } }
