import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { lowMemory } from '../../state/quality'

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
