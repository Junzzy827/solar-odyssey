import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Environment, useTexture } from '@react-three/drei'
import { EffectComposer, N8AO, ToneMapping, BrightnessContrast, HueSaturation, SMAA } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// 島の「写真の質感」試作（?island=sample&look=photo）。作り方を変える試し：
//  - 空と空の光：本物の空の写真（Poly Haven「Autumn Field (Pure Sky)」CC0。深い青に薄いすじ雲）
//  - 地面・道・石：Poly Haven の実写テクスチャ（CC0）：brushed_concrete、rock_boulder_dry、sparse_grass
//  - 草：Poly Haven の実写スキャンの草の株（grass_medium_01 / 02、CC0）
//  - 仕上げ：すき間の暗がり（N8AO）、色の決め方（Khronos Neutral）、わずかなコントラスト
// 素材は public/island/ph/（CREDITS.md）

export const ISLAND_PHOTO = typeof location !== 'undefined' && /[?&]look=photo\b/.test(location.search)

const SKY = import.meta.env.BASE_URL + 'island/sky/'
const PH = import.meta.env.BASE_URL + 'island/ph/'

/** 写真はすでに太陽が島の SUN_DIR の方位に来るよう回してある（tools/island/make_sky.py） */
const YAW = 0

/** 太陽の明るさ（空の光に対して） */
export const PHOTO_SUN_I = 6.5
export const PHOTO_EXPOSURE = 1.12
/** 写真の空の地平線に合わせた、かすみの色 */
export const PHOTO_FOG_COLOR = new THREE.Color().setRGB(0.68, 0.76, 0.88, THREE.LinearSRGBColorSpace)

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
uniform float yaw;
varying vec3 vDir;
#define PI 3.141592653589793
void main() {
  vec3 d = normalize(vDir);
  float u = (atan(d.z, d.x) - yaw) * (0.5 / PI) + 0.5;
  float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
  // 写真は上から 54% まで（地平線の少し下）を切り出し、明るさを 1/3 にしてある
  float row = min((1.0 - v) / 0.54, 0.999);
  vec3 c = texture2D(map, vec2(fract(u), 1.0 - row)).rgb;
  gl_FragColor = vec4(c * 3.0, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function SkyDome() {
  const tex = useTexture(SKY + 'sky-4k.jpg')
  const mat = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter
    tex.wrapS = THREE.RepeatWrapping
    tex.needsUpdate = true
    return new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, yaw: { value: YAW } }, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, fog: false })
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

/** 写真の空（背景）と、空の光（環境マップ）と、色の決め方 */
export function IslandPhotoSky() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.toneMapping = THREE.NeutralToneMapping
    gl.toneMappingExposure = PHOTO_EXPOSURE
  }, [gl])
  return (
    <>
      <SkyDome />
      <Environment files={SKY + 'env.hdr'} environmentIntensity={0.9} environmentRotation={[0, YAW, 0]} />
    </>
  )
}

/** 仕上げ：すき間の暗がり・色の決め方・わずかなコントラストと彩度 */
export function IslandPhotoPost() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={1.2} distanceFalloff={0.6} intensity={2.2} quality="medium" depthAwareUpsampling />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <BrightnessContrast contrast={0.06} />
      <HueSaturation saturation={0.06} />
      <SMAA />
    </EffectComposer>
  )
}

// ---- 実写テクスチャ ----
type PhotoSet = { map: THREE.Texture; normalMap: THREE.Texture; arm: THREE.Texture }
const sets = new Map<string, PhotoSet>()
/** Poly Haven のテクスチャ一式（色・法線・AO/粗さ/金属）。meters = 絵 1 枚が何 m か（UV がメートルのとき） */
export function photoSet(name: string, meters: number): PhotoSet {
  const key = `${name}-${meters}`
  const had = sets.get(key)
  if (had) return had
  const L = new THREE.TextureLoader()
  const load = (suffix: string, srgb: boolean) => {
    const t = L.load(`${PH}tex/${name}_${suffix}.jpg`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / meters, 1 / meters)
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const s = { map: load('diff', true), normalMap: load('nor_gl', false), arm: load('arm', false) }
  sets.set(key, s)
  return s
}

/** 実写テクスチャの材質（UV はメートル） */
export function photoMaterial(name: string, meters: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const s = photoSet(name, meters)
  return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, aoMap: s.arm, roughnessMap: s.arm, roughness: 1, metalness: 0, ...extra })
}

// ---- 実写スキャンの草 ----
/** 草の株（Poly Haven grass_medium_01 / 02）。大きい株を選び、形ごとの BufferGeometry と材質を返す */
export function usePhotoGrass() {
  const a = useLoader(GLTFLoader, PH + 'grass_medium_01/grass_medium_01.gltf')
  const b = useLoader(GLTFLoader, PH + 'grass_medium_02/grass_medium_02.gltf')
  return useMemo(() => {
    const geos: THREE.BufferGeometry[] = []
    let mat: THREE.MeshStandardMaterial | null = null
    for (const g of [a, b]) {
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        // 低い株（tiny / small）は使わない
        if (/tiny|small/.test(m.name)) return
        const geo = m.geometry.clone()
        geo.computeBoundingBox()
        const h = geo.boundingBox!.max.y
        // 高さ 1 にそろえる（置くときの大きさ s = 株の高さ m）
        geo.scale(1 / h, 1 / h, 1 / h)
        geos.push(geo)
        if (!mat) {
          const src = m.material as THREE.MeshStandardMaterial
          mat = src.clone()
        }
      })
    }
    const m = mat as unknown as THREE.MeshStandardMaterial
    // 半透明の重なり順の乱れを避ける：切り抜き（alphaTest）にする
    m.transparent = false
    m.alphaTest = 0.5
    m.side = THREE.DoubleSide
    m.envMapIntensity = 0.7
    // 写真の株は暗めに写っている：日なたの黄緑（参照の草）に近づける
    m.color.setRGB(1.85, 2.1, 1.05)
    m.vertexColors = false
    return { geos, mat: m }
  }, [a, b])
}
