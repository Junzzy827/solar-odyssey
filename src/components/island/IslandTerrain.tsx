import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLSL_NOISE } from './islandLook'
import { ISLAND_PHOTO, photoSet } from './IslandPhoto'
import { cliffness, fieldAt, forestAt, heightAt, lawnAt } from './islandLayout'

// 島の地面：島全体の粗い網（12 m）と、今のカットのまわりだけの細かい網（約 1.2 m）。
// 色はシェーダーで：草（日なたの黄緑・かげの濃い緑・枯れた黄）、森（暗い緑のでこぼこ）、崖の岩（黄土〜茶の縦の層）、
// 浜の砂、畑の土。遠くの森は、カメラから離れるほど網を持ち上げて木の頭のでこぼこを作る（近くは本物の木を置く）。

const BIG = { x0: -2700, x1: 2900, z0: -4400, z1: 3700, step: 12 }
export const PATCH_HALF = 320
const PATCH_STEP = 1.5

/** 森の木の頭の高さ（遠くだけ持ち上げる量） */
export const canopy = (x: number, z: number, f: number) => f * (9 + 7 * Math.sin(x * 0.11 + Math.cos(z * 0.13) * 2) * Math.cos(z * 0.09 + x * 0.02))

/** 木の頭のこぶ（m）：ゆがんだ格子に置いた半球。森の度合い f で高さが変わる */
function crownBump(x: number, z: number, f: number) {
  if (f < 0.05) return 0
  const C = 7.5
  const gx = Math.floor(x / C)
  const gz = Math.floor(z / C)
  let best = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i
      const cz = gz + j
      let hsh = Math.imul((cx * 73856093) ^ (cz * 19349663), 2654435761) >>> 0
      const r1 = (hsh & 1023) / 1023
      hsh = Math.imul(hsh ^ (hsh >>> 15), 2246822519) >>> 0
      const r2 = (hsh & 1023) / 1023
      const r3 = ((hsh >>> 10) & 1023) / 1023
      const px = (cx + 0.15 + 0.7 * r1) * C
      const pz = (cz + 0.15 + 0.7 * r2) * C
      const R = C * (0.62 + 0.45 * r3)
      const d = Math.hypot(x - px, z - pz) / R
      if (d < 1) best = Math.max(best, (2.5 + 3.5 * r3) * Math.sqrt(1 - d * d))
    }
  }
  return best * Math.min(1, f * 1.5)
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** eye：カットのカメラ（x, z）。本物の木を置かない遠く（190 m より先）の森は、木の頭のこぶを網の形にする（法線で日なたと影ができる） */
function buildGrid(x0: number, z0: number, nx: number, nz: number, step: number, eye?: [number, number]) {
  const n = (nx + 1) * (nz + 1)
  const pos = new Float32Array(n * 3)
  const mask = new Float32Array(n * 4)
  const wts = new Float32Array(n)
  let k = 0
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step
      const z = z0 + j * step
      let h = heightAt(x, z)
      const f = h > 1 ? forestAt(x, z) : 0
      const w = eye ? smoothstep(185, 235, Math.hypot(x - eye[0], z - eye[1])) : 0
      if (w > 0) h += w * (crownBump(x, z, f) + 0.5 * canopy(x, z, f))
      pos[k * 3] = x
      pos[k * 3 + 1] = h
      pos[k * 3 + 2] = z
      wts[k] = w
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
  for (let v = 0; v < n; v++) canopyH[v] = canopy(pos[v * 3], pos[v * 3 + 2], mask[v * 4 + 1]) * (1 - wts[v])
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
    if (ISLAND_PHOTO) sh.uniforms.phGrass = { value: photoSet('sparse_grass', 1).map }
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
${ISLAND_PHOTO ? 'uniform sampler2D phGrass;' : ''}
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
  // 縦の面は 2 方向から写して、面の向きでまぜる（1 方向だと、その向きに走る崖で模様が横すじになる）
  vec2 PX = vec2(W.z, W.y * 1.4);
  vec2 PZ = vec2(W.x, W.y * 1.4);
  float bz = smoothstep(0.3, 0.7, abs(normalize(vIslN).z) / (abs(normalize(vIslN).x) + abs(normalize(vIslN).z) + 1e-4));
  #define TN(f) mix(isl_noise(W.xz * (f)), mix(isl_noise(PX * (f)), isl_noise(PZ * (f)), bz), kV)
  float n1 = mix(isl_fbm(W.xz * 0.012), mix(isl_fbm(PX * 0.012), isl_fbm(PZ * 0.012), bz), kV);
  float n2 = TN(0.21);
  float n3 = TN(1.9);
  float n4 = TN(7.0);
  // 草：日なたの黄緑、濃い緑、枯れた黄が、まだらに混ざる
  vec3 gLit = vec3(0.12, 0.175, 0.042);
  vec3 gDark = vec3(0.06, 0.11, 0.025);
  vec3 gDry = vec3(0.16, 0.15, 0.06);
  vec3 g = mix(gLit, gDark, smoothstep(0.3, 0.72, n1));
  g = mix(g, gDry, smoothstep(0.6, 0.85, n2) * 0.45);
  g *= 0.82 + 0.3 * n3 + 0.12 * n4;
  // 草地の大きなまだら（5〜20 m）：枯れた黄色とオリーブ色
  // 10〜30 m のはっきりしたまだら：乾いた所は麦わら色、湿った所は濃いオリーブ（遠くからも見える強さ）
  float pt = isl_fbm(W.xz * 0.035 + 3.0);
  g = mix(g, vec3(0.21, 0.175, 0.075) * (0.9 + 0.2 * n3), smoothstep(0.55, 0.72, pt) * 0.8);
  g = mix(g, vec3(0.065, 0.085, 0.028) * (0.9 + 0.2 * n3), smoothstep(0.42, 0.28, pt) * 0.75);
  g = mix(g, g * vec3(1.25, 1.08, 0.72), smoothstep(0.55, 0.8, isl_noise(W.xz * 0.06 + 3.0)) * 0.4);
  // もう一段細かいまだら（5〜10 m）：近くの丘でも色むらが読めるように
  float pt2 = isl_noise(W.xz * 0.11 + 17.0);
  g = mix(g, vec3(0.25, 0.2, 0.08) * (0.85 + 0.3 * n3), smoothstep(0.52, 0.7, pt2) * 0.75);
  g = mix(g, vec3(0.055, 0.078, 0.03) * (0.85 + 0.3 * n3), smoothstep(0.42, 0.26, pt2) * 0.7);
  // 刈った芝（公園）：明るく、むらが少ない
  vec3 lawn = mix(vec3(0.205, 0.25, 0.035), vec3(0.11, 0.17, 0.03), smoothstep(0.35, 0.7, n2)) * (0.9 + 0.16 * n4) * (0.94 + 0.06 * sin(W.x * 0.9));
  // 芝の大きなむら（5〜20 m）：オリーブ色、黄緑、濃い緑のまだら
  lawn = mix(lawn, lawn * vec3(1.12, 1.0, 0.7), smoothstep(0.55, 0.8, isl_noise(W.xz * 0.07)) * 0.6);
  lawn = mix(lawn, lawn * vec3(0.75, 0.85, 0.8), smoothstep(0.55, 0.8, isl_noise(W.xz * 0.11 + 13.0)) * 0.5);
  // 近くの芝：細かい葉のむら（黄緑の葉先と、根元の濃い緑）。遠くは画素より細かいので消す
  {
    vec2 bp = W.xz * vec2(38.0, 52.0);
    float fade = 1.0 - smoothstep(0.25, 0.9, length(fwidth(bp)));
    float b1 = isl_noise(bp);
    float b2 = isl_noise(bp * 2.3 + 7.0);
    float blade = b1 * 0.6 + b2 * 0.4;
    vec3 tip = vec3(0.23, 0.27, 0.05);
    vec3 lawnN = lawn * (0.78 + 0.4 * blade);
    lawnN = mix(lawnN, tip, smoothstep(0.62, 0.85, blade) * 0.45);
    lawn = mix(lawn, lawnN, fade);
  }
  g = mix(g, lawn, vIslMask.w);
  // 森：暗い緑。木の頭の明るい所と、すき間の暗い所
  float crown = TN(0.16) * 0.6 + TN(0.55) * 0.4;
  // 木の頭の明るい所と、すき間の深い影（はっきり分ける：遠くの森がのっぺりしないように）
  vec3 fo = mix(vec3(0.006, 0.012, 0.005), vec3(0.045, 0.072, 0.022), smoothstep(0.38, 0.72, crown));
  fo = mix(fo, vec3(0.07, 0.09, 0.035), smoothstep(0.7, 0.9, n1) * 0.4);
  // 崖の岩：黄土〜茶の層（縦の割れ目）
  float band = isl_noise(vec2(W.y * 0.28 + n2 * 2.0, mix(W.z, W.x, bz) * 0.015));
  float crack = smoothstep(0.42, 0.5, isl_noise(vec2(mix(W.z, W.x, bz) * 0.35, W.y * 0.05)));
  vec3 rock = mix(vec3(0.12, 0.075, 0.04), vec3(0.3, 0.19, 0.1), band) * (0.75 + 0.4 * n3) * mix(0.7, 1.0, crack);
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
  c = mix(c, soil * vec3(1.25, 1.15, 1.0), vIslMask.z * (0.75 + 0.25 * smoothstep(0.3, 0.6, n4)));
  c = mix(c, fo, smoothstep(0.2, 0.6, forestAmt));
  c = mix(c, rock, rockAmt);
  c = mix(c, sand, sandAmt);
  c = mix(c, bed, smoothstep(0.2, -0.6, W.y));
${
  ISLAND_PHOTO
    ? `  // 写真の質感：太陽が弱い（空の光で照らす）ぶん明るく、草地は実写の草の絵（2 つの大きさで混ぜてくり返しを消す）
  c *= 2.1;
  vec3 pa = texture2D(phGrass, W.xz / 2.6).rgb;
  vec3 pb = texture2D(phGrass, mat2(0.8, -0.6, 0.6, 0.8) * W.xz / 9.0 + 0.37).rgb;
  vec3 ph = mix(pa, pb, 0.4 + 0.3 * n2);
  float gl = dot(g, vec3(0.3, 0.6, 0.1)) / 0.15;
  ph *= vec3(0.95, 1.4, 0.62) * clamp(gl, 0.6, 1.5);
  float grassAmt = (1.0 - vIslMask.z) * (1.0 - smoothstep(0.2, 0.6, forestAmt)) * (1.0 - rockAmt) * (1.0 - sandAmt) * (1.0 - vIslMask.w * 0.6);
  c = mix(c, ph * 1.7, grassAmt);`
    : ''
}
  diffuseColor.rgb = c;
}`,
      )
  }
  m.customProgramCacheKey = () => `isl-ground-${isPatch}-${ISLAND_PHOTO}`
  return m
}

export function IslandTerrain({ center, eye }: { center: [number, number]; eye: [number, number] }) {
  const uniforms = useMemo(() => ({ camPos: { value: new THREE.Vector3() }, patch: { value: new THREE.Vector4() } }), [])
  const big = useMemo(() => {
    const nx = Math.round((BIG.x1 - BIG.x0) / BIG.step)
    const nz = Math.round((BIG.z1 - BIG.z0) / BIG.step)
    return buildGrid(BIG.x0, BIG.z0, nx, nz, BIG.step)
  }, [])
  const patch = useMemo(() => {
    const n = Math.round((PATCH_HALF * 2) / PATCH_STEP)
    return buildGrid(center[0] - PATCH_HALF, center[1] - PATCH_HALF, n, n, PATCH_STEP, eye)
  }, [center, eye[0], eye[1]])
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
