import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLAND_PHOTO, PHOTO_FOG_COLOR } from './IslandPhoto'
import { FOG_COLOR, FOG_DENSITY, GLSL_NOISE, SKY_HORIZON, SKY_ZENITH, SUN_COLOR } from './islandLook'
import { SUN_DIR, heightAt } from './islandLayout'

// 海：深さで色が変わる（岸の近くは少し緑がかった水色、沖は濃い青）。空を映し（遠いほど強く）、
// 岸と岩礁で細い白い波が立つ。深さは地形から 1 回だけ作った絵（20 m ごと）で読む。

const DEPTH = { x0: -3200, x1: 3400, z0: -5000, z1: 4200, nx: 330, nz: 460 }

function depthTexture() {
  const { x0, x1, z0, z1, nx, nz } = DEPTH
  const data = new Uint8Array(nx * nz * 4)
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + ((i + 0.5) / nx) * (x1 - x0)
      const z = z0 + ((j + 0.5) / nz) * (z1 - z0)
      const h = heightAt(x, z)
      const k = (j * nx + i) * 4
      // R：深さ（0..51 m を 0.2 m ごと）。陸は 0
      data[k] = Math.max(0, Math.min(255, Math.round(-h * 5)))
      data[k + 1] = h > 0 ? 255 : 0
      data[k + 3] = 255
    }
  }
  const t = new THREE.DataTexture(data, nx, nz)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

const vert = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}
`
const frag = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D depthMap;
uniform vec4 depthRect;
uniform float time;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 fogCol;
uniform float fogDensity;
varying vec3 vW;
${GLSL_NOISE}
vec2 waveGrad(vec2 p, float t) {
  float e = 0.15;
  float h0 = isl_noise(p * 0.18 + vec2(t * 0.05, t * 0.03)) + 0.5 * isl_noise(p * 0.5 - vec2(t * 0.09, -t * 0.06)) + 0.25 * isl_noise(p * 1.6 + vec2(-t * 0.2, t * 0.15));
  float hx = isl_noise((p + vec2(e, 0.0)) * 0.18 + vec2(t * 0.05, t * 0.03)) + 0.5 * isl_noise((p + vec2(e, 0.0)) * 0.5 - vec2(t * 0.09, -t * 0.06)) + 0.25 * isl_noise((p + vec2(e, 0.0)) * 1.6 + vec2(-t * 0.2, t * 0.15));
  float hz = isl_noise((p + vec2(0.0, e)) * 0.18 + vec2(t * 0.05, t * 0.03)) + 0.5 * isl_noise((p + vec2(0.0, e)) * 0.5 - vec2(t * 0.09, -t * 0.06)) + 0.25 * isl_noise((p + vec2(0.0, e)) * 1.6 + vec2(-t * 0.2, t * 0.15));
  return vec2(hx - h0, hz - h0) / e;
}
vec3 skyCol(vec3 d) {
  float t = pow(smoothstep(0.0, 0.62, max(d.y, 0.0)), 0.55);
  return mix(horizon, zenith, t);
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 V = cameraPosition - vW;
  float dist = length(V);
  V /= dist;
  vec2 uv = (vW.xz - depthRect.xy) / (depthRect.zw - depthRect.xy);
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  vec4 dm = texture2D(depthMap, clamp(uv, 0.0, 1.0));
  float depth = mix(60.0, dm.r * 51.0, inside);
  // 波の向き：遠くほど弱く（遠くは平らな鏡に近づき、ちらつかない）
  float fade = 1.0 - smoothstep(300.0, 4000.0, dist);
  vec2 g = waveGrad(vW.xz, time) * 0.16 * fade + waveGrad(vW.xz * 6.0, time * 1.7) * 0.05 * (1.0 - smoothstep(40.0, 400.0, dist));
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  // 水の色：浅い所は緑がかった水色、深い所は濃い青。沖ほど少し明るい青
  vec3 shallow = vec3(0.10, 0.42, 0.42);
  vec3 mid = vec3(0.03, 0.22, 0.42);
  vec3 deep = vec3(0.012, 0.12, 0.33);
  vec3 body = mix(shallow, mid, smoothstep(0.5, 7.0, depth));
  body = mix(body, deep, smoothstep(7.0, 30.0, depth));
  // とても浅い所は底の砂が透ける
  body = mix(vec3(0.38, 0.40, 0.30), body, smoothstep(0.0, 1.4, depth));
  float NdV = max(dot(N, V), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 refl = skyCol(R);
  // 日の当たる水の色（太陽の光 × 空の光）
  vec3 lit = body * (0.55 + 0.6 * max(dot(N, sunDir), 0.0));
  vec3 c = mix(lit, refl, F * 0.9);
  // 太陽のきらめき
  vec3 H = normalize(sunDir + V);
  c += sunColor * pow(max(dot(N, H), 0.0), 600.0) * 2.5;
  // 白い波：岸（深さ 0〜0.8 m）と、沖の岩礁（深さ 1.6〜3 m のあたり）で細い線
  float wob = isl_noise(vW.xz * 0.08 + time * 0.05);
  float shore = (1.0 - smoothstep(0.1, 0.9, depth)) * smoothstep(0.45, 0.65, isl_noise(vW.xz * 0.35 + vec2(time * 0.4, 0.0)) + 0.3 * sin(time * 0.9 + depth * 6.0));
  float reef = smoothstep(0.8, 0.0, abs(depth - 2.2 - wob)) * smoothstep(0.55, 0.75, isl_noise(vW.xz * vec2(0.05, 0.4) + time * 0.06));
  float foam = clamp(shore * (1.0 - dm.g) + reef * 0.85, 0.0, 1.0) * inside;
  c = mix(c, vec3(0.82, 0.86, 0.9), foam);
  // 遠くは空の地平線の色に溶ける
  float fog = 1.0 - exp(-pow(dist * fogDensity, 2.0));
  c = mix(c, fogCol, fog);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export function IslandSea() {
  const tex = useMemo(depthTexture, [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          depthMap: { value: tex },
          depthRect: { value: new THREE.Vector4(DEPTH.x0, DEPTH.z0, DEPTH.x1, DEPTH.z1) },
          time: { value: 0 },
          sunDir: { value: SUN_DIR.clone() },
          sunColor: { value: SUN_COLOR.clone() },
          zenith: { value: ISLAND_PHOTO ? new THREE.Color().setRGB(0.06, 0.2, 0.55, THREE.LinearSRGBColorSpace) : SKY_ZENITH.clone() },
          // 写真の質感：映る空の地平線を濃いめの青に（参照の海は沖まで濃い青）
          horizon: { value: ISLAND_PHOTO ? new THREE.Color().setRGB(0.2, 0.38, 0.7, THREE.LinearSRGBColorSpace) : SKY_HORIZON.clone() },
          fogCol: { value: (ISLAND_PHOTO ? PHOTO_FOG_COLOR : FOG_COLOR).clone() },
          // 写真の質感：沖の青が白くかすまないよう、海だけかすみを弱く（参照の濃い青い海）
          fogDensity: { value: FOG_DENSITY * (ISLAND_PHOTO ? 0.22 : 1) },
        },
        vertexShader: vert,
        fragmentShader: frag,
      }),
    [tex],
  )
  useEffect(
    () => () => {
      mat.dispose()
      tex.dispose()
    },
    [mat, tex],
  )
  useFrame((_, dt) => {
    mat.uniforms.time.value += Math.min(dt, 0.1)
  })
  return (
    <mesh material={mat} rotation-x={-Math.PI / 2} position-y={0} renderOrder={-1}>
      <planeGeometry args={[60000, 60000, 1, 1]} />
    </mesh>
  )
}
