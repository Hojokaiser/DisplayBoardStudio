fn to_srgb(c: vec3<f32>) -> vec3<f32> { return select(1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3<f32>(0.0031308)); }
fn to_lin(c: vec3<f32>) -> vec3<f32> { return select(pow((max(c, vec3<f32>(0.0)) + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045)); }
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let c = textureLoad(src, vec2<i32>(id.xy), 0);
  let y = dot(c.rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
  textureStore(dst, vec2<i32>(id.xy), vec4<f32>(mix(c.rgb, vec3<f32>(y), P.amount), c.a));
}
