import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, useTexture } from '@react-three/drei'
import { EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { lowMemory, useLevel } from '../../state/quality'

// 地球の町の「写真の空」：本物の空の写真（Poly Haven「Kloofendal 48d Partly Cloudy (Pure Sky)」CC0）で、
// 背景の空と、町を照らす空の光（環境マップ）の両方を作る。?look=old で前の空（計算の空＋板の雲）に戻せる。
// 写真は tools/earth/sky/make_sky.py で、太陽が PHOTO_SUN の向きに来るよう回してある。

export const PHOTO_LOOK = typeof location === 'undefined' || !/[?&]look=old\b/.test(location.search)

/** 写真の太陽の向き（高さ 48°）。影もこの向きに落とす */
export const PHOTO_SUN = new THREE.Vector3(0.2896, 0.743, 0.603).normalize()

const BASE = import.meta.env.BASE_URL + 'earth/sky/'
/** 背景の写真は明るさを 1/3 にして jpg にしてある（雲の白が飛ばないように）。描くときに 3 倍に戻す */
const SKY_GAIN = 3
/** 写真が上から何割までを切り出しているか（地平線の少し下まで） */
const SKY_CROP = 0.54

/** 色の決め方（Khronos PBR Neutral：AgX より色があせにくい）と明るさ。町にいるあいだだけ（この Canvas は町専用） */
export const PHOTO_EXPOSURE = 1.05
/** 太陽の明るさ（空の光の約 4 倍：晴れた昼の日なたと日かげの差） */
export const PHOTO_SUN_INTENSITY = 5.2
/** 遠くのかすみの色：地平線の空と同じ色に見えるように、描いた空の地平線の色から決めた */
export const PHOTO_FOG = new THREE.Color().setRGB(0.72, 0.76, 0.84, THREE.LinearSRGBColorSpace)

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`
const frag = /* glsl */ `
uniform sampler2D map;
uniform float gain;
uniform float crop;
varying vec3 vDir;
#define PI 3.141592653589793
void main() {
  vec3 d = normalize(vDir);
  float u = atan(d.z, d.x) * (0.5 / PI) + 0.5;
  float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
  float row = min((1.0 - v) / crop, 0.999);
  vec3 c = texture2D(map, vec2(u, 1.0 - row)).rgb;
  gl_FragColor = vec4(c * gain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/** 背景の空（カメラについて動く大きな球。霧はかけない） */
function SkyDome() {
  const small = lowMemory()
  const tex = useTexture(BASE + (small ? 'sky-2k.jpg' : 'sky-4k.jpg'))
  const mat = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    // 継ぎ目（atan が 1 周する所）に線が出ないよう、ミップマップは使わない（空は常に拡大して見える）
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter
    tex.wrapS = THREE.RepeatWrapping
    tex.needsUpdate = true
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, gain: { value: SKY_GAIN }, crop: { value: SKY_CROP } },
      vertexShader: vert,
      fragmentShader: frag,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  }, [tex])
  useEffect(() => () => mat.dispose(), [mat])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1000, 48, 24]} />
    </mesh>
  )
}

/** 写真の空（背景＋空の光）と、色の決め方。昼だけ（夜は天文台の夜空） */
export function PhotoSky() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const was = [gl.toneMapping, gl.toneMappingExposure] as const
    gl.toneMapping = THREE.NeutralToneMapping
    gl.toneMappingExposure = PHOTO_EXPOSURE
    return () => {
      gl.toneMapping = was[0]
      gl.toneMappingExposure = was[1]
    }
  }, [gl])
  return (
    <>
      <SkyDome />
      <Environment files={BASE + 'env.hdr'} environmentIntensity={0.8} />
    </>
  )
}

/**
 * すき間の暗がり（N8AO）：壁の根もと・軒下・ポーチの下・木の根もとが暗く締まり、物が地面に「置いてある」感じが消える。
 * 画質「高」の PC だけ（全画面の処理が重いので、スマホ・標準以下では使わない）。
 * 後処理を通すとレンダラーの色の決め方が掛からないので、最後に同じ Neutral を掛ける
 */
export function EarthAO() {
  const level = useLevel()
  if (level !== 'high' || lowMemory()) return null
  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <N8AO aoRadius={1.6} distanceFalloff={0.8} intensity={2.4} quality="medium" depthAwareUpsampling />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  )
}

/**
 * 地面の画像のくり返しを目立たなくする：同じ画像を、少し回して大きさを変えたものと、ゆっくり変わる模様で混ぜ、
 * さらに数十 m ごとの明るさ・色のむらを足す（調査の「ヘックス・タイリング」を軽くしたもの）
 */
export function breakTiling(mat: THREE.MeshStandardMaterial, macro = 0.04, mix = 0.15) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
float sv_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sv_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sv_hash(i), sv_hash(i + vec2(1.0, 0.0)), f.x), mix(sv_hash(i + vec2(0.0, 1.0)), sv_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec2 sv_uv = vMapUv;
  vec2 sv_uv2 = mat2(0.80, -0.60, 0.60, 0.80) * sv_uv * 0.61 + vec2(0.37, 0.71);
  vec4 sv_a = texture2D(map, sv_uv);
  vec4 sv_b = texture2D(map, sv_uv2);
  float sv_n = sv_noise(sv_uv * ${mix.toFixed(3)}) * 0.7 + sv_noise(sv_uv * ${(mix * 3.1).toFixed(3)}) * 0.3;
  vec4 sampledDiffuseColor = mix(sv_a, sv_b, smoothstep(0.38, 0.62, sv_n));
  float sv_m = sv_noise(sv_uv * ${macro.toFixed(3)}) * 0.65 + sv_noise(sv_uv * ${(macro * 2.7).toFixed(3)}) * 0.35;
  sampledDiffuseColor.rgb *= mix(vec3(0.8, 0.82, 0.78), vec3(1.12, 1.08, 1.02), sv_m);
  diffuseColor *= sampledDiffuseColor;
#endif`,
      )
  }
  mat.customProgramCacheKey = () => `earth-tiling-${macro}-${mix}`
  return mat
}

/**
 * 何 km も先の物のかすみ（発射台・組み立て工場など）：町のかすみ（数百 m〜4 km で空の色に消える）のかわりに、
 * 本物の晴れた日の空気のように、km 単位でゆっくり空の色に近づける（6 km で約 3 割、15 km で約 6 割）
 */
export function farHaze<M extends THREE.Material>(mat: M, scale = 18000, max = 0.85) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
  float sv_haze = (1.0 - exp(-vFogDepth / ${scale.toFixed(1)})) * ${max.toFixed(3)};
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, sv_haze);
#endif`,
    )
  }
  mat.customProgramCacheKey = () => `earth-far-haze-${scale}-${max}`
  return mat
}

/** まとめて：物の中のすべての材質に farHaze をかける */
export function farHazeAll(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material
    if (!m) return
    for (const x of Array.isArray(m) ? m : [m]) if ((x as THREE.Material & { fog?: boolean }).fog !== false) farHaze(x)
  })
  return o
}
