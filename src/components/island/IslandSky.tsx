import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import * as THREE from 'three'
import { GLSL_NOISE, SKY_HORIZON, SKY_ZENITH } from './islandLook'
import { SUN_DIR } from './islandLayout'

// 島の空：上は濃い青、地平線はほぼ白の水色（観察メモ 1）。雲は薄くちぎれた巻雲と、小さい積雲だけ。
// 同じ空を、町を照らす空の光（環境マップ：海・ガラス・白い壁に映る）にも使う。

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`
const frag = /* glsl */ `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sunDir;
uniform float clouds;
varying vec3 vDir;
${GLSL_NOISE}
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  // 地平線の近くで急に白くなる（明るさ 150 → 200〜230）
  float t = 1.0 - pow(1.0 - smoothstep(0.0, 0.62, up), 1.0) ;
  t = pow(t, 0.55);
  vec3 c = mix(horizon, zenith, t);
  // 太陽のまわりの明るさ（後ろにあることが多いので弱め）
  float s = max(dot(d, sunDir), 0.0);
  c += vec3(1.0, 0.96, 0.88) * (pow(s, 12.0) * 0.12 + pow(s, 900.0) * 3.0);
  // 雲：空を平面に写して、風の向きに引きのばした薄い巻雲 + 地平線寄りの小さな積雲
  if (clouds > 0.5 && d.y > 0.01) {
    vec2 p = d.xz / (d.y + 0.08);
    vec2 q = mat2(0.94, 0.34, -0.34, 0.94) * p;
    float ci = isl_fbm(vec2(q.x * 0.55, q.y * 2.6) + 3.0);
    ci = smoothstep(0.56, 0.86, ci) * smoothstep(0.35, 0.75, isl_fbm(p * 0.35 + 9.0));
    float cu = isl_fbm(p * 1.7 + 21.0);
    cu = smoothstep(0.64, 0.8, cu) * smoothstep(0.42, 0.12, d.y) * smoothstep(0.5, 0.7, isl_fbm(p * 0.4 - 4.0));
    float a = clamp(ci * 0.55 + cu * 0.75, 0.0, 0.85) * smoothstep(0.01, 0.08, d.y);
    vec3 cloud = mix(vec3(0.86, 0.9, 0.97), vec3(1.0), smoothstep(0.0, 1.0, cu));
    c = mix(c, cloud, a);
  }
  // 地平線より下（海の向こうの遠く）：地平線の色のまま少しだけ暗く
  if (d.y < 0.0) c = horizon * mix(1.0, 0.92, smoothstep(0.0, -0.3, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`

function useSkyMaterial(clouds: boolean) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          zenith: { value: SKY_ZENITH.clone() },
          horizon: { value: SKY_HORIZON.clone() },
          sunDir: { value: SUN_DIR.clone() },
          clouds: { value: clouds ? 1 : 0 },
        },
        vertexShader: vert,
        fragmentShader: frag,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [clouds],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return mat
}

/** 背景の空（カメラについて動く） */
function SkyDome() {
  const mat = useSkyMaterial(true)
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1000, 64, 32]} />
    </mesh>
  )
}

/** 空の光（雲なしの空を 1 回だけ環境マップに写す） */
function SkyLight() {
  const mat = useSkyMaterial(false)
  return (
    <Environment frames={1} resolution={128} environmentIntensity={0.55}>
      <mesh material={mat}>
        <sphereGeometry args={[100, 32, 16]} />
      </mesh>
      {/* 地面の照り返し（下半分を緑がかった土色に） */}
      <mesh rotation-x={Math.PI / 2} position-y={-2}>
        <circleGeometry args={[200, 24]} />
        <meshBasicMaterial color="#59613f" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </Environment>
  )
}

export function IslandSky() {
  return (
    <>
      <SkyDome />
      <SkyLight />
    </>
  )
}
