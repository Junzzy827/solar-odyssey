import * as THREE from 'three'

// 主人公（Tripo の 2 人）だけの見た目：町の人（モブ）と同じ 1 つの材質で光っていたのを、髪・肌・目で光り方を変える。
// 2026-12-04 junji さん「ベタ塗りな顔と髪を、イキイキした主人公らしく。モブからの脱却」の段階 1（光と材質）。
// どこが髪・目かは、書き出しのとき（tools/earth/hero/export_hero.py）に orm の絵に入れてある：
//   R = 髪の重み、G = ざらつき、B = 目の重み（金属感は使わないので B は空いていた）
// 肌は色（だいだい系で、明るさとこさがほどほど）から見分ける。
//  - 髪：毛の流れ（頭の上から下へ）に沿った、輪になるつや（天使の輪）。白い強いつやと、髪の色の弱いつやの 2 本
//  - 肌：明暗の境目が赤く光る（光が肌の中で散る）。影の側を少し温かく
//  - 目：つるつるにする（法線の絵に丸い目玉のふくらみがあるので、光が点になって映る）
//  - 縁の光：輪郭に日の光が回りこむ（主人公が背景から浮き出る）
// ?herolook=off で元のまま、?herolook=region で髪（赤）・肌（緑）・目（青）の見分けを表示

const MODE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('herolook') : null

export type HeroLook = { hair: number; skin: number; rim: number; eyeRough: number }
export const HERO_LOOK: HeroLook = { hair: 1, skin: 1, rim: 1, eyeRough: 0.05 }

export function applyHeroLook(mat: THREE.MeshStandardMaterial, look: HeroLook = HERO_LOOK) {
  if (MODE === 'off' || !mat.roughnessMap) return
  // 金属感は使わない（B は目の重み）
  mat.metalness = 0
  mat.metalnessMap = null
  const uniforms = {
    uHair: { value: look.hair },
    uSkin: { value: look.skin },
    uRim: { value: look.rim },
    uEyeRough: { value: look.eyeRough },
  }
  mat.userData.heroLook = uniforms
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uHair;
uniform float uSkin;
uniform float uRim;
uniform float uEyeRough;
float heroHairW;
float heroEyeW;
float heroSkinW;
// 髪のつや（Kajiya-Kay）：毛の向き t と半ベクトル h の角度の sin のべき
float heroStrand( vec3 t, vec3 h, float p ) {
  float th = dot( t, h );
  return pow( max( sqrt( max( 1.0 - th * th, 0.0 ) ), 0.0 ), p ) * smoothstep( - 1.0, 0.0, th );
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  {
    vec4 heroOrm = texture2D( roughnessMap, vRoughnessMapUv );
    heroHairW = heroOrm.r;
    heroEyeW = smoothstep( 0.15, 0.6, heroOrm.b );
    // 肌：だいだい系（色相 5〜35 度）、こさ 0.2〜0.6、明るい
    vec3 c = diffuseColor.rgb;
    float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) );
    float sat = ( mx - mn ) / max( mx, 1e-4 );
    float hue = degrees( atan( sqrt( 3.0 ) * ( c.g - c.b ), 2.0 * c.r - c.g - c.b ) );
    heroSkinW = smoothstep( 4.0, 14.0, hue ) * ( 1.0 - smoothstep( 30.0, 40.0, hue ) ) * smoothstep( 0.08, 0.2, sat ) * ( 1.0 - smoothstep( 0.62, 0.75, sat ) )
      * smoothstep( 0.1, 0.3, mx ) * ( 1.0 - heroHairW );
    // 目の印はまぶたのふちにもかかる：肌の色のところ（まばたきで閉じたまぶた）はつやを出さない
    heroEyeW *= 1.0 - heroSkinW;
    heroSkinW *= 1.0 - heroEyeW;
    roughnessFactor = mix( roughnessFactor, uEyeRough, heroEyeW );
    // 髪は肌より少しなめらか（つやの輪は下で足す）
    roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.55 ), heroHairW * uHair );
  }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  {
    vec3 N = normalize( geometryNormal );
    vec3 V = normalize( geometryViewDir );
    float nv = clamp( dot( N, V ), 0.0, 1.0 );
    #if NUM_DIR_LIGHTS > 0
      vec3 L = directionalLights[ 0 ].direction;
      vec3 Lc = directionalLights[ 0 ].color;
      float nl = dot( N, L );
      // 髪：毛は頭の上から下へ流れる → 毛の向き = 真上を面に沿わせた向き
      vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
      vec3 T = normalize( up - N * dot( N, up ) + 1e-5 );
      vec3 H = normalize( L + V );
      float s1 = heroStrand( normalize( T + N * 0.12 ), H, 110.0 );
      float s2 = heroStrand( normalize( T - N * 0.18 ), H, 24.0 );
      float vis = smoothstep( -0.05, 0.35, nl );
      // つやは髪の色を帯び、明るい毛筋ほど強く（一様な帯にしない）
      float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
      float strandVar = clamp( lum / 0.22, 0.35, 1.5 );
      vec3 tint = clamp( mix( vec3( 1.0 ), diffuseColor.rgb * 3.0, 0.65 ), 0.0, 1.2 );
      vec3 hairSpec = ( tint * 0.24 * s1 + diffuseColor.rgb * 0.5 * s2 ) * Lc * vis * strandVar;
      reflectedLight.directSpecular += hairSpec * heroHairW * uHair;
      // 肌：明暗の境目の赤み
      // （日が高いと顔の正面も境目近くになるので、明るさは足さず色だけ少し赤へずらす）
      float band = smoothstep( -0.2, 0.0, nl ) * ( 1.0 - smoothstep( 0.0, 0.15, nl ) );
      reflectedLight.directDiffuse *= mix( vec3( 1.0 ), vec3( 1.1, 0.95, 0.9 ), band * heroSkinW * uSkin );
      // 縁の光：日の光が輪郭に回りこむ（日の当たる側ほど強く）
      // 縁の光：空の青い光が輪郭に回りこむ（日の当たる側ほど強く）。肌の暖かさとけんかしない色
      float rim = pow( 1.0 - nv, 3.0 ) * ( 0.35 + 0.65 * smoothstep( -0.4, 0.4, nl ) );
      reflectedLight.directDiffuse += Lc * vec3( 0.72, 0.84, 1.0 ) * ( diffuseColor.rgb * 0.6 + 0.12 ) * rim * 0.5 * uRim * ( 1.0 - heroEyeW );
    #endif
    // 目のキャッチライト：カメラの左上にある見えない明かり（目の丸みの法線で、黒目の上の方に小さく光る）
    {
      vec3 Lk = normalize( vec3( -0.45, 0.55, 1.0 ) );
      float ck = pow( max( dot( normalize( normal ), normalize( Lk + V ) ), 0.0 ), 350.0 );
      reflectedLight.directSpecular += vec3( 1.2 ) * ck * smoothstep( 0.6, 0.95, heroEyeW ) * uRim;
    }
    // 肌の影の側をほんの少し温かく
    reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), vec3( 1.04, 0.98, 0.97 ), heroSkinW * uSkin );
  }`,
      )
    if (MODE === 'region')
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor = vec4( heroHairW, heroSkinW, heroEyeW, 1.0 );')
  }
  mat.customProgramCacheKey = () => 'hero-look-6' + (MODE ?? '')
  mat.needsUpdate = true
}
