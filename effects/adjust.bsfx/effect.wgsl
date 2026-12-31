fn to_srgb(c: vec3<f32>) -> vec3<f32> { return select(1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3<f32>(0.0031308)); }
fn to_lin(c: vec3<f32>) -> vec3<f32> { return select(pow((max(c, vec3<f32>(0.0)) + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045)); }
// As FFmpeg's eq (same numbers mean the same change): on the sRGB values, split into brightness (Y) and colour (Cb, Cr,
// Rec. 601, as the engine turns video into RGB); contrast around middle grey and brightness change Y, saturation scales the colour.
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!bsfx_inside(id)) { return; }
  let c = textureLoad(src, vec2<i32>(id.xy), 0);
  if (c.a <= 0.0) { textureStore(dst, vec2<i32>(id.xy), c); return; }
  let s = to_srgb(c.rgb / c.a);
  var y = dot(s, vec3<f32>(0.299, 0.587, 0.114));
  var cb = (s.b - y) / 1.772;
  var cr = (s.r - y) / 1.402;
  // eq works on the TV-range byte (16..235) as if it were 0..255
  var yb = (16.0 + 219.0 * y) / 255.0;
  yb = (yb - 0.5) * P.contrast + 0.5 + P.brightness;
  y = (clamp(yb, 0.0, 1.0) * 255.0 - 16.0) / 219.0;
  cb *= P.saturation;
  cr *= P.saturation;
  // as eq, colour stops where its TV-range byte does (0..255 around 128, 224 steps per unit)
  cb = clamp(cb, -128.0 / 224.0, 127.0 / 224.0);
  cr = clamp(cr, -128.0 / 224.0, 127.0 / 224.0);
  let r = y + 1.402 * cr;
  let b = y + 1.772 * cb;
  let g = (y - 0.299 * r - 0.114 * b) / 0.587;
  let o = clamp(vec3<f32>(r, g, b), vec3<f32>(0.0), vec3<f32>(1.0));
  textureStore(dst, vec2<i32>(id.xy), vec4<f32>(to_lin(o) * c.a, c.a));
}
