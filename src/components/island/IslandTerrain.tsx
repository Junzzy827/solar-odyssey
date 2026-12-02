import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLSL_NOISE } from './islandLook'
import { cliffness, fieldAt, forestAt, heightAt, lawnAt } from './islandLayout'

// 島の地面：島全体の粗い網（12 m）と、今のカットのまわりだけの細かい網（約 1.2 m）。
// 色はシェーダーで：草（日なたの黄緑・かげの濃い緑・枯れた黄）、森（暗い緑のでこぼこ）、崖の岩（黄土〜茶の縦の層）、
// 浜の砂、畑の土。遠くの森は、カメラから離れるほど網を持ち上げて木の頭のでこぼこを作る（近くは本物の木を置く）。

const BIG = { x0: -2700, x1: 2900, z0: -4400, z1: 3700, step: 12 }
export const PATCH_HALF = 320
const PATCH_STEP = 1.5

/** 森の木の頭の高さ（遠くだけ持ち上げる量） */
const canopy = (x: number, z: number, f: number) => f * (9 + 7 * Math.sin(x * 0.11 + Math.cos(z * 0.13) * 2) * Math.cos(z * 0.09 + x * 0.02))

function buildGrid(x0: number, z0: number, nx: number, nz: number, step: number) {
  const n = (nx + 1) * (nz + 1)
  const pos = new Float32Array(n * 3)
  const mask = new Float32Array(n * 4)
  let k = 0
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step
      const z = z0 + j * step
      const h = heightAt(x, z)
      pos[k * 3] = x
      pos[k * 3 + 1] = h
      pos[k * 3 + 2] = z
      const f = h > 1 ? forestAt(x, z) : 0
      mask[k * 4] = cliffness(x, z)
      mask[k * 4 + 1] = f
      mask[k * 4 + 2] = fieldAt(x, z) ? 1 : 0
      mask[k * 4 + 3] = lawnAt(x, z) ? 1 : 0
      k++
    }
  }
  const idx = new Uint32Array(nx * nz * 6)
  k = 0
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i
      const b = a + 1
      const c = a + nx + 1
      const d = c + 1
      idx[k++] = a
      idx[k++] = c
      idx[k++] = b
      idx[k++] = b
      idx[k++] = c
      idx[k++] = d
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('islMask', new THREE.BufferAttribute(mask, 4))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.computeVertexNormals()
  const canopyH = new Float32Array(n)
  for (let v = 0; v < n; v++) canopyH[v] = canopy(pos[v * 3], pos[v * 3 + 2], mask[v * 4 + 1])
  g.setAttribute('islCanopy', new THREE.BufferAttribute(canopyH, 1))
  g.computeBoundingSphere()
  return g
}

/** 地面の材質。patch：細かい網か（粗い網は細かい網の範囲を描かない） */
export function makeGroundMaterial(uniforms: { camPos: { value: THREE.Vector3 }; patch: { value: THREE.Vector4 } }, isPatch: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.6 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.islCam = uniforms.camPos
    sh.uniforms.islPatch = uniforms.patch
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 islMask;
attribute float islCanopy;
uniform vec3 islCam;
varying vec4 vIslMask;
varying vec3 vIslW;
varying vec3 vIslN;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float islFar = smoothstep(160.0, 420.0, distance(position.xz, islCam.xz));
transformed.y += islCanopy * islFar;
vIslMask = islMask;
vIslW = transformed;
vIslN = normal;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 islPatch;
varying vec4 vIslMask;
varying vec3 vIslW;
varying vec3 vIslN;
${GLSL_NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${isPatch ? '' : 'if (vIslW.x > islPatch.x && vIslW.x < islPatch.z && vIslW.z > islPatch.y && vIslW.z < islPatch.w) discard;'}
{
  vec3 W = vIslW;
  float slope = 1.0 - clamp(normalize(vIslN).y, 0.0, 1.0);
  // 急な斜面（崖）では、模様を横（x+z）と縦（y）で取る：上から写した模様が縦にのびないように
  float kV = smoothstep(0.35, 0.6, slope);
  vec2 PV = vec2(W.x + W.z, W.y * 1.4);
  #define TN(f) mix(isl_noise(W.xz * (f)), isl_noise(PV * (f)), kV)
  float n1 = mix(isl_fbm(W.xz * 0.012), isl_fbm(PV * 0.012), kV);
  float n2 = TN(0.21);
  float n3 = TN(1.9);
  float n4 = TN(7.0);
  // 草：日なたの黄緑、濃い緑、枯れた黄が、まだらに混ざる
  vec3 gLit = vec3(0.11, 0.19, 0.03);
  vec3 gDark = vec3(0.06, 0.11, 0.025);
  vec3 gDry = vec3(0.16, 0.15, 0.06);
  vec3 g = mix(gLit, gDark, smoothstep(0.3, 0.72, n1));
  g = mix(g, gDry, smoothstep(0.6, 0.85, n2) * 0.45);
  g *= 0.82 + 0.3 * n3 + 0.12 * n4;
  // 刈った芝（公園）：明るく、むらが少ない
  vec3 lawn = mix(vec3(0.15, 0.215, 0.032), vec3(0.09, 0.16, 0.026), smoothstep(0.35, 0.7, n2)) * (0.9 + 0.16 * n4) * (0.94 + 0.06 * sin(W.x * 0.9));
  g = mix(g, lawn, vIslMask.w);
  // 森：暗い緑。木の頭の明るい所と、すき間の暗い所
  float crown = TN(0.16) * 0.6 + TN(0.55) * 0.4;
  // 木の頭の明るい所と、すき間の深い影（はっきり分ける：遠くの森がのっぺりしないように）
  vec3 fo = mix(vec3(0.006, 0.012, 0.005), vec3(0.045, 0.072, 0.022), smoothstep(0.38, 0.72, crown));
  fo = mix(fo, vec3(0.07, 0.09, 0.035), smoothstep(0.7, 0.9, n1) * 0.4);
  // 崖の岩：黄土〜茶の層（縦の割れ目）
  float band = isl_noise(vec2(W.y * 0.28 + n2 * 2.0, (W.x + W.z) * 0.015));
  float crack = smoothstep(0.42, 0.5, isl_noise(vec2((W.x - W.z) * 0.35, W.y * 0.05)));
  vec3 rock = mix(vec3(0.1, 0.085, 0.05), vec3(0.24, 0.2, 0.12), band) * (0.75 + 0.4 * n3) * mix(0.7, 1.0, crack);
  // 砂・畑の土・海の底
  vec3 sand = mix(vec3(0.42, 0.37, 0.25), vec3(0.52, 0.47, 0.34), n3);
  vec3 soil = mix(vec3(0.14, 0.085, 0.05), vec3(0.2, 0.13, 0.075), n4);
  vec3 bed = mix(vec3(0.30, 0.28, 0.2), vec3(0.18, 0.2, 0.16), smoothstep(-1.0, -8.0, W.y));
  float rockAmt = smoothstep(0.52, 0.72, slope + (n2 - 0.5) * 0.25) * mix(0.25, 1.0, vIslMask.x);
  // 崖はほとんどが木に覆われ、岩は所々だけ見える
  rockAmt *= mix(1.0, smoothstep(0.52, 0.64, isl_noise(W.xz * 0.025 + W.y * 0.03)), vIslMask.y);
  float sandAmt = (1.0 - smoothstep(2.6, 5.0 + 2.5 * n2, W.y)) * (1.0 - vIslMask.x * 0.85) * (1.0 - smoothstep(0.25, 0.45, slope));
  float forestAmt = vIslMask.y * (1.0 - rockAmt);
  vec3 c = g;
  c = mix(c, soil, vIslMask.z * smoothstep(0.3, 0.6, fract(W.x * 0.9) * 0.5 + n4 * 0.5));
  c = mix(c, fo, smoothstep(0.2, 0.6, forestAmt));
  c = mix(c, rock, rockAmt);
  c = mix(c, sand, sandAmt);
  c = mix(c, bed, smoothstep(0.2, -0.6, W.y));
  diffuseColor.rgb = c;
}`,
      )
  }
  m.customProgramCacheKey = () => `isl-ground-${isPatch}`
  return m
}

export function IslandTerrain({ center }: { center: [number, number] }) {
  const uniforms = useMemo(() => ({ camPos: { value: new THREE.Vector3() }, patch: { value: new THREE.Vector4() } }), [])
  const big = useMemo(() => {
    const nx = Math.round((BIG.x1 - BIG.x0) / BIG.step)
    const nz = Math.round((BIG.z1 - BIG.z0) / BIG.step)
    return buildGrid(BIG.x0, BIG.z0, nx, nz, BIG.step)
  }, [])
  const patch = useMemo(() => {
    const n = Math.round((PATCH_HALF * 2) / PATCH_STEP)
    return buildGrid(center[0] - PATCH_HALF, center[1] - PATCH_HALF, n, n, PATCH_STEP)
  }, [center])
  const bigMat = useMemo(() => makeGroundMaterial(uniforms, false), [uniforms])
  const patchMat = useMemo(() => makeGroundMaterial(uniforms, true), [uniforms])
  useEffect(() => {
    // 細かい網より 6 m 内側だけ粗い網を消す（ふちで少し重ねて、すき間をなくす）
    const e = PATCH_HALF - 6
    uniforms.patch.value.set(center[0] - e, center[1] - e, center[0] + e, center[1] + e)
  }, [center, uniforms])
  useEffect(() => () => patch.dispose(), [patch])
  useEffect(
    () => () => {
      big.dispose()
      bigMat.dispose()
      patchMat.dispose()
    },
    [big, bigMat, patchMat],
  )
  useFrame(({ camera }) => uniforms.camPos.value.copy(camera.position))
  return (
    <>
      {/* 粗い網は影を落とさない（細かい網の上に浮いた所が、近くを全部かげにしてしまう） */}
      <mesh geometry={big} material={bigMat} receiveShadow />
      <mesh geometry={patch} material={patchMat} receiveShadow castShadow />
    </>
  )
}
