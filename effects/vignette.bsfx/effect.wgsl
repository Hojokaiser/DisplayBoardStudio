fn to_srgb(c: vec3<f32>) -> vec3<f32> { return select(1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3<f32>(0.0031308)); }
fn to_lin(c: vec3<f32>) -> vec3<f32> { return select(pow((max(c, vec3<f32>(0.0)) + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045)); }
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let c = textureLoad(src, vec2<i32>(id.xy), 0);
  // distance from the centre, 1 = half the picture's diagonal
  let d = (bsfx_pos(id) - P.centre * P.size) / (0.5 * length(P.size));
  let k = 1.0 - P.amount * smoothstep(P.reach - P.softness * 0.5, P.reach + P.softness * 0.5, length(d));
  textureStore(dst, vec2<i32>(id.xy), vec4<f32>(c.rgb * k, c.a));
}
