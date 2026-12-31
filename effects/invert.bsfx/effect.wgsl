// Inverted as the eye sees brightness (in sRGB), then back to linear light.
fn to_srgb(c: vec3<f32>) -> vec3<f32> { return select(1.055 * pow(c, vec3<f32>(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3<f32>(0.0031308)); }
fn to_lin(c: vec3<f32>) -> vec3<f32> { return select(pow((c + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045)); }

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let c = textureLoad(src, vec2<i32>(id.xy), 0);
  if (c.a <= 0.0) { textureStore(dst, vec2<i32>(id.xy), c); return; }
  let s = to_srgb(clamp(c.rgb / c.a, vec3<f32>(0.0), vec3<f32>(1.0)));
  let o = mix(s, vec3<f32>(1.0) - s, P.amount);
  textureStore(dst, vec2<i32>(id.xy), vec4<f32>(to_lin(o) * c.a, c.a));
}
