import * as THREE from 'three'

// 主人公（Tripo の 2 人）だけの見た目：町の人（モブ）と同じ 1 つの材質で光っていたのを、髪・肌・目で光り方を変える。
// 2026-12-04 junji さん「ベタ塗りな顔と髪を、イキイキした主人公らしく。モブからの脱却」の段階 1（光と材質）。
// どこが髪・目かは、書き出しのとき（tools/earth/hero/export_hero.py）に orm の絵に入れてある：
//   R = 髪の重み、G = ざらつき、B = 目の重み（金属感は使わないので B は空いていた）
// 肌は色（だいだい系で、明るさとこさがほどほど）から見分ける。
//  - 髪：毛の流れ（頭の上から下へ）に沿った、輪になるつや（天使の輪）。白い強いつやと、髪の色の弱いつやの 2 本
//  - 肌：明暗の境目が赤く光る（光が肌の中で散る）。影の側を少し温かく
//  - 目：つるつるにする（法線の絵に丸い目玉のふくらみがあるので、光が点になって映る）
//  - 縁の光：髪の輪郭に空の光が回りこむ（主人公が背景から浮き出る）
// 段階 2：顔の細かい絵（{名前}-face.webp）。体の絵（2048 の 1 枚）では顔が 2〜3 % しかなく目やまつげがにじむので、
//   顔を正面から写した 2 つめの UV（属性 _faceuv、使える所の重み _facew）で、元の 4096 から取り直した 1024 の絵をのせる（頬の赤み入り）
// ?herolook=off で元のまま、?herolook=region で髪（赤）・肌（緑）・目（青）の見分けを表示、?herolook=noface で顔の絵だけ外す

const MODE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('herolook') : null

export type HeroLook = { hair: number; skin: number; rim: number; eyeRough: number; face: number }
export const HERO_LOOK: HeroLook = { hair: 1, skin: 1, rim: 1, eyeRough: 0.22, face: 1 }  // 目：つるつるすぎると斜めから空が映って黒目が青く見えた（キャッチライトは別に足す）

export function applyHeroLook(mat: THREE.MeshStandardMaterial, faceTex: THREE.Texture | null = null, look: HeroLook = HERO_LOOK) {
  if (MODE === 'off' || !mat.roughnessMap) return
  // 金属感は使わない（B は目の重み）
  mat.metalness = 0
  mat.metalnessMap = null
  const uniforms = {
    uHair: { value: look.hair },
    uSkin: { value: look.skin },
    uRim: { value: look.rim },
    uEyeRough: { value: look.eyeRough },
    uFace: { value: faceTex && MODE !== 'noface' ? look.face : 0 },
    uFaceMap: { value: faceTex },
  }
  mat.userData.heroLook = uniforms
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    if (faceTex)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 _faceuv;\nattribute float _facew;\nvarying vec2 vFaceUv;\nvarying float vFaceW;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vFaceUv = _faceuv;\n  vFaceW = _facew;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uHair;
uniform float uSkin;
uniform float uRim;
uniform float uEyeRough;
uniform float uFace;
#ifdef HERO_FACE
uniform sampler2D uFaceMap;
varying vec2 vFaceUv;
varying float vFaceW;
#endif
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
        '#include <map_fragment>',
        `#include <map_fragment>
  #ifdef HERO_FACE
  {
    vec4 fc = texture2D( uFaceMap, vFaceUv );
    diffuseColor.rgb = mix( diffuseColor.rgb, fc.rgb, fc.a * clamp( vFaceW, 0.0, 1.0 ) * uFace );
  }
  #endif`,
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
      vec3 hairSpec = ( tint * 0.16 * s1 + diffuseColor.rgb * 0.5 * s2 ) * Lc * vis * strandVar;
      reflectedLight.directSpecular += hairSpec * heroHairW * uHair;
      // 肌：明暗の境目の赤み
      // （日が高いと顔の正面も境目近くになるので、明るさは足さず色だけ少し赤へずらす）
      float band = smoothstep( -0.2, 0.0, nl ) * ( 1.0 - smoothstep( 0.0, 0.15, nl ) );
      reflectedLight.directDiffuse *= mix( vec3( 1.0 ), vec3( 1.1, 0.95, 0.9 ), band * heroSkinW * uSkin );
      // 縁の光：空の青い光が髪の輪郭に回りこむ（日の当たる側ほど強く）。肌にかけると鼻のわきやあごに白いふちが出たので髪だけ
      float rim = pow( 1.0 - nv, 4.0 ) * ( 0.35 + 0.65 * smoothstep( -0.4, 0.4, nl ) );
      reflectedLight.directDiffuse += Lc * vec3( 0.72, 0.84, 1.0 ) * ( diffuseColor.rgb * 0.6 + 0.12 ) * rim * 0.3 * uRim * heroHairW;
    #endif
    // 目のキャッチライト：カメラの左上にある見えない明かり（目の丸みの法線で、黒目の上の方に小さく光る）
    {
      vec3 Lk = normalize( vec3( -0.45, 0.55, 1.0 ) );
      float ck = pow( max( dot( normalize( normal ), normalize( Lk + V ) ), 0.0 ), 350.0 );
      reflectedLight.directSpecular += vec3( 1.2 ) * ck * smoothstep( 0.6, 0.95, heroEyeW ) * uSkin;
    }
    // 目に映る空（環境の映りこみ）は弱く：斜めから見ると空の青が黒目にのって、目の色が青く変わって見えた
    reflectedLight.indirectSpecular *= 1.0 - 0.8 * heroEyeW;
    // 肌の影の側をほんの少し温かく
    reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), vec3( 1.04, 0.98, 0.97 ), heroSkinW * uSkin );
  }`,
      )
    if (MODE === 'region')
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor = vec4( heroHairW, heroSkinW, heroEyeW, 1.0 );')
  }
  if (faceTex) mat.defines = { ...(mat.defines ?? {}), HERO_FACE: '' }
  mat.customProgramCacheKey = () => 'hero-look-10' + (MODE ?? '') + (faceTex ? 'f' : '')
  mat.needsUpdate = true
}
