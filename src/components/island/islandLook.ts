import * as THREE from 'three'

// 島の町の色と、シェーダーで共通に使うノイズ。色の目安は refs/OBSERVATIONS.md の「空と大気」。

const srgb = (hex: string) => new THREE.Color(hex)
/** 天頂（午後の濃い青。地平線へ白っぽくなる差を強く） */
export const SKY_ZENITH = srgb('#2a74e6')
/** 地平線（#aad1fc〜#d4e7fb：ほぼ白に近い水色） */
export const SKY_HORIZON = srgb('#cfe4fa')
/** 遠くのかすみ（地平線の空と同じ色に溶ける） */
export const FOG_COLOR = srgb('#c3dcf6')
/** かすみの濃さ（FogExp2）。1 km で約 2 割、2 km で約 5.5 割、4 km で約 9.5 割 */
export const FOG_DENSITY = 0.00045

/** 太陽の光（午後の少し暖かい白）と、空からの光（青）・地面からの照り返し（緑がかった土色）。
 * three.js の光は拡散面で 1/π になるので、晴れた昼の明るさになるよう π 倍くらいにしてある（日なた：日かげ ≈ 4：1） */
export const SUN_COLOR = srgb('#fff3e2')
export const SUN_INTENSITY = 11
export const HEMI_SKY = srgb('#8fb8f8')
export const HEMI_GROUND = srgb('#6f7458')
export const HEMI_INTENSITY = 1.3

export const GLSL_NOISE = /* glsl */ `
float isl_hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float isl_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(isl_hash(i), isl_hash(i + vec2(1.0, 0.0)), f.x), mix(isl_hash(i + vec2(0.0, 1.0)), isl_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float isl_fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * isl_noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1;
    a *= 0.5;
  }
  return s;
}
`
