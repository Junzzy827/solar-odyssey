import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GLSL_NOISE } from './islandLook'
import { FIELDS, MUSEUM, ROADS, heightAt, seeded } from './islandLayout'
import { HOUSES, POLES, type House } from './islandTown'
import { leafClump } from './plantGeometry'
import { roadSamples } from './IslandProps'
import { islandSurfaces, metricBoxUv } from './islandTextures'

// 島の動かない物（2）：町の家（瓦の寄棟屋根）・小屋（トタン）・ブロック塀・ガードレール・電柱と電線・畑、
// 公園の宇宙の博物館（白とガラスの丸い館、ドーム、ロケットの塔）。形はこのアプリのオリジナル。

/** 頂点の色を 1 色で塗る（まとめて 1 つの材質で描くため） */
function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const ng = g.index ? g.toNonIndexed() : g
  const n = ng.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3))
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
  return ng
}

/** 寄棟屋根（w × d、高さ rh、軒の出 o）。UV：軒にそって m、斜面を上へ m */
function hipRoof(w: number, d: number, rh: number, o: number) {
  const W = w / 2 + o
  const D = d / 2 + o
  const ridge = Math.max(0, W - D)
  const pos: number[] = []
  const uv: number[] = []
  const slope = Math.hypot(D, rh)
  const quad = (a: number[], b: number[], c: number[], dd: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...dd)
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud)
  }
  // 前と後ろ（台形）
  for (const s of [1, -1]) {
    const a = [-W, 0, s * D]
    const b = [W, 0, s * D]
    const c = [ridge, rh, 0]
    const dd = [-ridge, rh, 0]
    if (s > 0) quad(a, b, c, dd, [0, 0], [2 * W, 0], [W + ridge, slope], [W - ridge, slope])
    else quad(b, a, dd, c, [0, 0], [2 * W, 0], [W + ridge, slope], [W - ridge, slope])
  }
  // 左右（三角）
  for (const s of [1, -1]) {
    const a = [s * W, 0, D]
    const b = [s * W, 0, -D]
    const c = [s * ridge, rh, 0]
    const sl = Math.hypot(W - ridge, rh)
    if (s > 0) pos.push(...a, ...b, ...c)
    else pos.push(...b, ...a, ...c)
    uv.push(0, 0, 2 * D, 0, D, sl)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** 切妻のトタン屋根 */
function gableRoof(w: number, d: number, rh: number, o: number) {
  const W = w / 2 + o
  const D = d / 2 + o
  const pos = [-W, 0, D, W, 0, D, W, rh, 0, -W, 0, D, W, rh, 0, -W, rh, 0, W, 0, -D, -W, 0, -D, -W, rh, 0, W, 0, -D, -W, rh, 0, W, rh, 0]
  const s = Math.hypot(D, rh)
  const uv = [0, 0, 2 * W, 0, 2 * W, s, 0, 0, 2 * W, s, 0, s, 0, 0, 2 * W, 0, 2 * W, s, 0, 0, 2 * W, s, 0, s]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** 屋根の材質：瓦（青みの暗い灰、段の線）またはトタン（縦のすじ） */
function roofMaterial(kind: 'tile' | 'metal') {
  const m = new THREE.MeshStandardMaterial({ roughness: kind === 'tile' ? 0.55 : 0.5, metalness: kind === 'metal' ? 0.3 : 0.05, envMapIntensity: 0.9, side: THREE.DoubleSide, vertexColors: kind === 'tile' })
  // 瓦の波と段の凹凸（焼いた高さの絵）。日の当たる山と、段の下の影ができる
  if (kind === 'tile') {
    m.bumpMap = islandSurfaces().kawara.bump
    m.bumpScale = 3
  }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRf;\nvarying vec3 vRw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRf = uv;\nvRw = (modelMatrix * vec4(position, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRf;\nvarying vec3 vRw;\n${GLSL_NOISE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float n = isl_noise(vRw.xz * 0.6) * 0.5 + isl_noise(vRw.xz * 3.0) * 0.5;
${
  kind === 'tile'
    ? `  // 瓦：段（斜面を上へ 0.3 m ごと）と、縦の波（0.3 m ごと）
  float row = fract(vRf.y / 0.3);
  float wave = 0.5 + 0.5 * sin(vRf.x / 0.3 * 6.2831);
  vec3 c = vec3(0.055, 0.065, 0.09) * (0.85 + 0.3 * wave) * (0.9 + 0.2 * n);
  c *= mix(0.55, 1.0, smoothstep(0.0, 0.12, row));
  c = mix(c, vec3(0.1, 0.1, 0.1), smoothstep(0.7, 0.9, isl_noise(vRw.xz * 0.25)) * 0.3);
#ifdef USE_COLOR
  c *= vColor.rgb;
#endif`
    : `  // トタン：縦のすじ、さび
  float rib = 0.5 + 0.5 * sin(vRf.x / 0.12 * 6.2831);
  vec3 c = vec3(0.2, 0.22, 0.25) * (0.8 + 0.3 * rib) * (0.9 + 0.2 * n);
  c = mix(c, vec3(0.22, 0.12, 0.06), smoothstep(0.65, 0.85, isl_noise(vRw.xz * 0.8 + 5.0)) * 0.5);`
}
  diffuseColor.rgb = c;
}`,
    )
  }
  m.customProgramCacheKey = () => `isl-roof-${kind}`
  return m
}

/** 壁の材質：暖かいベージュのしっくい・板壁に、窓の段（シェーダーで面のメートル座標から） */
function wallMaterial(siding: boolean) {
  // 焼いた絵：しっくいの吹きつけ、または横張りの板（色のむらと凹凸。日の向きで陰ができる）
  const sf = siding ? islandSurfaces().siding : islandSurfaces().plaster
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, envMapIntensity: 0.6, map: sf.map, bumpMap: sf.bump, bumpScale: siding ? 2.2 : 1.2 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;\nvarying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWw = (modelMatrix * vec4(position, 1.0)).xyz;\nvWn = normalize(mat3(modelMatrix) * normal);')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWw;\nvarying vec3 vWn;\n${GLSL_NOISE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  // 壁の横の座標（法線に直角な向き）
  vec3 t = normalize(vec3(-vWn.z, 0.0, vWn.x));
  float u = dot(vWw, t);
  float y = vWw.y;
  float n = isl_noise(vec2(u, y) * 0.8) * 0.5 + isl_noise(vec2(u, y) * 6.0) * 0.5;
  diffuseColor.rgb *= 0.88 + 0.2 * n;
  // 雨だれの汚れ（上から下へ）
  diffuseColor.rgb *= 1.0 - 0.18 * smoothstep(0.55, 0.8, isl_noise(vec2(u * 1.5, y * 0.08)));
}`,
    )
  }
  m.customProgramCacheKey = () => `isl-wall-${siding}`
  return m
}

type HouseGeo = { walls: THREE.BufferGeometry[]; siding: THREE.BufferGeometry[]; tiles: THREE.BufferGeometry[]; metal: THREE.BufferGeometry[]; trim: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[] }

/** 箱（中心 x,y,z、大きさ w,h,d）を色で塗って list へ */
function box(list: THREE.BufferGeometry[], c: THREE.Color, x: number, y: number, z: number, w: number, h: number, d: number, rotY = 0) {
  const g = metricBoxUv(new THREE.BoxGeometry(w, h, d), w, h, d)
  if (rotY) g.rotateY(rotY)
  list.push(paint(g.translate(x, y, z), c))
}

const ALUMI = new THREE.Color(0.42, 0.43, 0.44)
const DARK = new THREE.Color(0.06, 0.065, 0.07)
const CONCRETE = new THREE.Color(0.25, 0.25, 0.24)

/** 壁の 1 面に窓を並べる。face：0 前(+z) 1 右(+x) 2 後ろ(-z) 3 左(-x)。L：面の長さ、off：中心から面までの距離 */
function windows(o: HouseGeo, r: () => number, face: number, L: number, off: number, floorsY: number[], wallC: THREE.Color) {
  const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face]
  const nx = [0, 1, 0, -1][face]
  const nz = [1, 0, -1, 0][face]
  const tx = -nz
  const tz = nx
  const slots = Math.max(1, Math.floor((L - 1.2) / 2.5))
  const shutterC = wallC.clone().multiplyScalar(0.82)
  for (const fy of floorsY) {
    for (let k = 0; k < slots; k++) {
      if (r() < 0.3) continue
      const u = -L / 2 + 0.6 + (k + 0.5) * ((L - 1.2) / slots)
      const big = r() < 0.6
      const w = big ? 1.65 : 0.8
      const h = big ? 1.15 : 0.9
      const cy = fy + (big ? 1.45 : 1.6)
      const px = (t: number, n: number) => [tx * t + nx * (off + n), tz * t + nz * (off + n)]
      // ガラス（少し奥）と、アルミの枠・真ん中の桟
      const [gx, gz] = px(u, 0.02)
      box(o.glass, DARK, gx, cy, gz, w, h, 0.02, rot)
      for (const [du, dy, bw, bh] of [
        [0, h / 2, w + 0.1, 0.07],
        [0, -h / 2, w + 0.16, 0.08],
        [-w / 2, 0, 0.07, h],
        [w / 2, 0, 0.07, h],
        [0, 0, 0.05, h],
      ]) {
        const [fx, fz] = px(u + du, 0.05)
        box(o.trim, ALUMI, fx, cy + dy, fz, bw, bh, 0.06, rot)
      }
      // 窓の上の小さなひさし（霧よけ）
      if (r() < 0.6) {
        const [hx, hz] = px(u, 0.2)
        box(o.trim, DARK, hx, cy + h / 2 + 0.22, hz, w + 0.3, 0.05, 0.4, rot)
      }
      // 雨戸の戸袋（窓の横の箱）
      if (big && r() < 0.5) {
        const [sx, sz] = px(u + (w / 2 + 0.5) * (r() < 0.5 ? 1 : -1), 0.08)
        box(o.trim, shutterC, sx, cy, sz, 0.9, h + 0.2, 0.16, rot)
      }
    }
  }
}

function houseParts(h: House): HouseGeo {
  const o: HouseGeo = { walls: [], siding: [], tiles: [], metal: [], trim: [], glass: [] }
  const r = seeded(Math.round(h.x * 31 + h.z * 17))
  const base = Math.min(heightAt(h.x - h.w / 2, h.z - h.d / 2), heightAt(h.x + h.w / 2, h.z + h.d / 2), heightAt(h.x, h.z)) - 0.3
  const m = new THREE.Matrix4().makeRotationY(h.rot).setPosition(h.x, base, h.z)
  // 壁の色：暖かいベージュ〜白っぽい灰。半分くらいの家は横張りの板（サイディング）
  const beige = new THREE.Color().setRGB(0.42 + r() * 0.08, 0.39 + r() * 0.06, 0.33 + r() * 0.05)
  const sidingWall = r() < 0.5
  if (h.kind === 'shed') {
    const H = 3.2
    o.walls.push(paint(metricBoxUv(new THREE.BoxGeometry(h.w, H, h.d), h.w, H, h.d).translate(0, H / 2, 0), new THREE.Color(0.3, 0.32, 0.34)))
    const roof = gableRoof(h.w, h.d, 1.0, 0.35)
    roof.translate(0, H, 0)
    o.metal.push(roof)
    // 大きな引き戸
    box(o.trim, new THREE.Color(0.22, 0.23, 0.24), 0, 1.25, h.d / 2 + 0.04, h.w * 0.45, 2.5, 0.06)
  } else {
    const H = h.floors === 2 ? 5.8 : 3.0
    const foot = 0.5
    box(o.walls, CONCRETE, 0, foot / 2, 0, h.w + 0.1, foot, h.d + 0.1)
    ;(sidingWall ? o.siding : o.walls).push(paint(metricBoxUv(new THREE.BoxGeometry(h.w, H, h.d), h.w, H, h.d).translate(0, foot + H / 2, 0), beige))
    const rh = h.d * 0.32
    // 瓦の色は家ごとに：青みの灰（いちばん多い）、黒っぽい灰、茶色（シェーダーの色にかける）
    const rk = r()
    const roofC = rk < 0.5 ? new THREE.Color(1, 1, 1) : rk < 0.8 ? new THREE.Color(1.25, 1.12, 0.85) : new THREE.Color(2.3, 1.45, 0.82)
    roofC.multiplyScalar(0.9 + r() * 0.2)
    const roof = paint(hipRoof(h.w, h.d, rh, 0.75), roofC)
    roof.translate(0, foot + H, 0)
    o.tiles.push(roof)
    // 棟（屋根のてっぺんの太い瓦）
    const ridge = Math.max(0.4, h.w - h.d)
    box(o.tiles, roofC.clone().multiplyScalar(0.75), 0, foot + H + rh + 0.12, 0, ridge + 0.5, 0.32, 0.38)
    // 軒の下の板（鼻隠し）：屋根のふちに厚み
    for (const [w, d, z, x] of [
      [h.w + 1.5, 0.08, h.d / 2 + 0.75, 0],
      [h.w + 1.5, 0.08, -h.d / 2 - 0.75, 0],
      [0.08, h.d + 1.5, 0, h.w / 2 + 0.75],
      [0.08, h.d + 1.5, 0, -h.w / 2 - 0.75],
    ]) box(o.trim, new THREE.Color(0.2, 0.2, 0.2), x, foot + H - 0.08, z, w, 0.16, d)
    const floorsY = h.floors === 2 ? [foot, foot + 2.9] : [foot]
    windows(o, r, 0, h.w, h.d / 2, floorsY, beige)
    windows(o, r, 1, h.d, h.w / 2, floorsY, beige)
    windows(o, r, 2, h.w, h.d / 2, floorsY, beige)
    windows(o, r, 3, h.d, h.w / 2, floorsY, beige)
    if (h.floors === 2) {
      // 2 階の家：1 階の上に、まわりの小さな屋根（ひさし）
      const skirt = paint(hipRoof(h.w + 0.2, h.d + 0.2, 0.55, 0.9), roofC)
      skirt.translate(0, foot + 2.9, 0)
      o.tiles.push(skirt)
      // ベランダ（床・手すりの板・物干し）
      if (r() < 0.75) {
        const bw = h.w * (0.45 + r() * 0.25)
        const bx = (r() - 0.5) * (h.w - bw)
        const y = foot + 3.05
        box(o.trim, new THREE.Color(0.5, 0.5, 0.48), bx, y, h.d / 2 + 1.0, bw, 0.15, 1.6)
        box(o.trim, new THREE.Color(0.55, 0.55, 0.53), bx, y + 0.55, h.d / 2 + 1.78, bw, 0.95, 0.05)
        for (const sx of [-1, 1]) box(o.trim, new THREE.Color(0.55, 0.55, 0.53), bx + (sx * bw) / 2, y + 0.55, h.d / 2 + 1.0, 0.05, 0.95, 1.6)
        box(o.trim, ALUMI, bx, y + 1.6, h.d / 2 + 1.3, bw * 0.9, 0.03, 0.03)
      }
    }
    // 玄関：ドアと、小さな屋根
    const ex = (r() - 0.5) * (h.w - 2.5)
    box(o.trim, new THREE.Color(0.16, 0.12, 0.09), ex, foot + 1.0, h.d / 2 + 0.04, 0.95, 2.0, 0.06)
    box(o.trim, DARK, ex, foot + 2.35, h.d / 2 + 0.5, 1.8, 0.06, 1.0)
    box(o.walls, CONCRETE, ex, 0.15, h.d / 2 + 0.7, 1.6, 0.3, 1.2)
    // エアコンの室外機（横の壁ぎわ）と、雨どい（角の縦の管）
    const sx = r() < 0.5 ? 1 : -1
    box(o.trim, new THREE.Color(0.6, 0.6, 0.57), sx * (h.w / 2 + 0.25), foot + 0.3, (r() - 0.5) * h.d * 0.6, 0.32, 0.58, 0.8)
    for (const [cx, cz] of [
      [h.w / 2 + 0.06, h.d / 2 + 0.06],
      [-h.w / 2 - 0.06, -h.d / 2 - 0.06],
    ]) box(o.trim, new THREE.Color(0.3, 0.29, 0.27), cx, foot + H / 2, cz, 0.08, H, 0.08)
  }
  for (const list of Object.values(o)) for (const g of list) g.applyMatrix4(m)
  return o
}

function Houses() {
  const parts = useMemo(() => {
    const all: HouseGeo = { walls: [], siding: [], tiles: [], metal: [], trim: [], glass: [] }
    for (const h of HOUSES) {
      const p = houseParts(h)
      for (const k of Object.keys(all) as (keyof HouseGeo)[]) all[k].push(...p[k])
    }
    // まとめる前に、どの形にも同じ属性（位置・法線・UV・色）をそろえる
    const norm = (g0: THREE.BufferGeometry) => {
      const g = g0.index ? g0.toNonIndexed() : g0
      const n = g.attributes.position.count
      if (!g.attributes.normal) g.computeVertexNormals()
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
      if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
      return g
    }
    const merge = (l: THREE.BufferGeometry[]) => (l.length ? mergeGeometries(l.map(norm))! : new THREE.BufferGeometry())
    return {
      walls: merge(all.walls),
      siding: merge(all.siding),
      tiles: merge(all.tiles),
      metal: merge(all.metal),
      trim: merge(all.trim),
      glass: merge(all.glass),
      wallMat: wallMaterial(false),
      sidingMat: wallMaterial(true),
      tileMat: roofMaterial('tile'),
      metalMat: roofMaterial('metal'),
      trimMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.7 }),
      glassMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6 }),
    }
  }, [])
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts])
  return (
    <>
      <mesh geometry={parts.walls} material={parts.wallMat} castShadow receiveShadow />
      <mesh geometry={parts.siding} material={parts.sidingMat} castShadow receiveShadow />
      <mesh geometry={parts.tiles} material={parts.tileMat} castShadow receiveShadow />
      <mesh geometry={parts.metal} material={parts.metalMat} castShadow receiveShadow />
      <mesh geometry={parts.trim} material={parts.trimMat} castShadow receiveShadow />
      <mesh geometry={parts.glass} material={parts.glassMat} receiveShadow />
    </>
  )
}

/** 町の坂道：左にガードレール、右にブロック塀（ところどころ） */
function RoadSide() {
  const geo = useMemo(() => {
    const road = ROADS[1]
    const s = roadSamples(road, 1)
    const rail: THREE.BufferGeometry[] = []
    const posts: THREE.BufferGeometry[] = []
    const block: THREE.BufferGeometry[] = []
    const galv = new THREE.Color(0.52, 0.53, 0.52)
    const conc = new THREE.Color(0.36, 0.35, 0.32)
    // ガードレール（左：道の西）。波形の板を 1 m ごとの箱でつなぐ
    for (let i = 2; i < s.length - 30; i++) {
      const a = s[i]
      const off = -(road.w / 2 + 0.5)
      const x = a.p.x + a.right.x * off
      const z = a.p.z + a.right.z * off
      const y = heightAt(x, z)
      const yaw = Math.atan2(a.dir.x, a.dir.z)
      for (const [dy, hh] of [
        [0.6, 0.07],
        [0.67, 0.045],
        [0.73, 0.07],
      ]) {
        const g = new THREE.BoxGeometry(0.03, hh, 1.02)
        g.rotateY(yaw)
        g.translate(x, y + dy, z)
        rail.push(paint(g, galv))
      }
      if (i % 4 === 0) {
        const p = new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8)
        p.translate(x - a.right.x * 0.12, y + 0.42, z - a.right.z * 0.12)
        posts.push(paint(p, galv))
      }
    }
    // ブロック塀（右）：家の前だけ、ところどころ
    const r = seeded(99)
    for (let i = 40; i < s.length - 5; i++) {
      if (Math.floor(i / 22) % 2 === 1) continue
      const a = s[i]
      const off = road.w / 2 + 1.3
      const x = a.p.x + a.right.x * off
      const z = a.p.z + a.right.z * off
      const y = heightAt(x, z)
      const hh = 1.2 + (Math.floor(i / 22) % 3) * 0.2
      const g = metricBoxUv(new THREE.BoxGeometry(0.18, hh, 1.02), 0.18, hh, 1.02)
      // 塀の横の位置（m）を UV に足す：ブロックの並びが 1 m ごとに切れないように
      const uvA = g.attributes.uv as THREE.BufferAttribute
      for (let k = 0; k < uvA.count; k++) uvA.setX(k, uvA.getX(k) + i * 1.0)
      g.rotateY(Math.atan2(a.dir.x, a.dir.z))
      g.translate(x, y + hh / 2 - 0.1, z)
      block.push(paint(g, conc.clone().multiplyScalar(0.92 + r() * 0.1)))
    }
    return { rails: mergeGeometries([...rail, ...posts])!, blocks: mergeGeometries(block)! }
  }, [])
  const blockMat = useMemo(() => {
    const b = islandSurfaces().blocks
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.4, map: b.map, bumpMap: b.bump, bumpScale: 2.5 })
  }, [])
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.6 })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBw = (modelMatrix * vec4(position, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBw;\n${GLSL_NOISE}`).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  // よごれ・さびの点（ブロック塀は目地）
  diffuseColor.rgb *= 0.85 + 0.25 * isl_noise(vBw.xz * 2.0 + vBw.y * 3.0);
`,
      )
    }
    m.customProgramCacheKey = () => 'isl-roadside'
    return m
  }, [])
  useEffect(
    () => () => {
      geo.rails.dispose()
      geo.blocks.dispose()
      mat.dispose()
      blockMat.dispose()
    },
    [geo, mat, blockMat],
  )
  return (
    <>
      <mesh geometry={geo.rails} material={mat} castShadow receiveShadow />
      <mesh geometry={geo.blocks} material={blockMat} castShadow receiveShadow />
    </>
  )
}

/** 電柱と電線 */
function Poles() {
  const data = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const tops: THREE.Vector3[][] = []
    const c = new THREE.Color(0.42, 0.41, 0.38)
    for (const [x, z] of POLES) {
      const y = heightAt(x, z)
      parts.push(paint(new THREE.CylinderGeometry(0.13, 0.19, 12, 8).translate(x, y + 6, z), c))
      // 腕木 2 本と、がいし
      for (const [h, w] of [
        [11.3, 1.6],
        [10.2, 1.2],
      ]) {
        parts.push(paint(new THREE.BoxGeometry(w, 0.1, 0.1).translate(x, y + h, z), c.clone().multiplyScalar(0.8)))
      }
      // ところどころの柱に、変圧器（灰色の筒 2 つ）
      if (POLES.indexOf(POLES.find((q) => q[0] === x && q[1] === z)!) % 2 === 1) {
        for (const k of [-0.32, 0.32]) parts.push(paint(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 10).translate(x + k, y + 8.6, z + 0.38), new THREE.Color(0.5, 0.51, 0.5)))
        parts.push(paint(new THREE.BoxGeometry(1.1, 0.08, 0.5).translate(x, y + 8.1, z + 0.3), c.clone().multiplyScalar(0.8)))
      }
      tops.push([-0.7, 0, 0.7].map((k) => new THREE.Vector3(x + k, y + 11.45, z)))
      tops[tops.length - 1].push(new THREE.Vector3(x, y + 10.3, z))
    }
    // 電線：となりの柱をたるませてつなぐ
    const wires: number[] = []
    for (let i = 0; i < tops.length - 1; i++) {
      for (let k = 0; k < tops[i].length; k++) {
        const a = tops[i][k]
        const b = tops[i + 1][k]
        const sag = a.distanceTo(b) * 0.025
        const n = 12
        for (let j = 0; j < n; j++) {
          const t0 = j / n
          const t1 = (j + 1) / n
          const p0 = a.clone().lerp(b, t0)
          const p1 = a.clone().lerp(b, t1)
          p0.y -= Math.sin(Math.PI * t0) * sag
          p1.y -= Math.sin(Math.PI * t1) * sag
          wires.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z)
        }
      }
    }
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3))
    return { poles: mergeGeometries(parts)!, wires: wg }
  }, [])
  useEffect(
    () => () => {
      data.poles.dispose()
      data.wires.dispose()
    },
    [data],
  )
  return (
    <>
      <mesh geometry={data.poles} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <lineSegments geometry={data.wires}>
        <lineBasicMaterial color="#2c2f33" transparent opacity={0.75} />
      </lineSegments>
    </>
  )
}

/** 畑：うねに並んだ野菜（葉の小さな株） */
function Crops() {
  const mesh = useMemo(() => {
    const geo = leafClump({ rx: 0.35, ry: 0.22, rz: 0.35, cy: 0.18, n: 10, size: 0.32, seed: 5, flat: 0.4 })
    const tex = (() => {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const g = c.getContext('2d')!
      g.fillStyle = 'rgb(120,170,80)'
      g.beginPath()
      g.ellipse(32, 32, 28, 18, 0.3, 0, Math.PI * 2)
      g.fill()
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    })()
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 })
    const items: THREE.Matrix4[] = []
    const r = seeded(31)
    const o = new THREE.Object3D()
    for (const f of FIELDS.slice(0, 2)) {
      const c = Math.cos(f.rot)
      const s = Math.sin(f.rot)
      // うねは 1.25 m ごと。株は小さめにして、うねの間の茶色い土が見えるように
      for (let lx = -f.w / 2 + 1; lx < f.w / 2 - 1; lx += 1.25) {
        // 半分ほどのうねは何も植わっていない（土が見える）
        if (Math.floor(lx / 8 + f.x) % 3 === 0) continue
        for (let lz = -f.d / 2 + 1; lz < f.d / 2 - 1; lz += 0.55) {
          const x = f.x + lx * c - lz * s
          const z = f.z + lx * s + lz * c
          o.position.set(x + (r() - 0.5) * 0.1, heightAt(x, z) - 0.05, z)
          o.rotation.set(0, r() * 6.28, 0)
          o.scale.setScalar(0.75 + r() * 0.35)
          o.updateMatrix()
          items.push(o.matrix.clone())
        }
      }
    }
    const m = new THREE.InstancedMesh(geo, mat, items.length)
    items.forEach((mm, i) => {
      m.setMatrixAt(i, mm)
      m.setColorAt(i, new THREE.Color().setRGB(0.3 + r() * 0.12, 0.45 + r() * 0.15, 0.33 + r() * 0.08))
    })
    m.receiveShadow = true
    m.castShadow = true
    return m
  }, [])
  useEffect(() => () => mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

// ---- 宇宙の博物館 ----
/** 足元の陰（建物が地面に接する所の暗いにじみ）：ぼかした形を透明度にした板 */
function contactShadowTexture(round: boolean) {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.filter = 'blur(22px)'
  g.fillStyle = '#fff'
  if (round) {
    g.beginPath()
    g.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2)
    g.fill()
  } else g.fillRect(S * 0.16, S * 0.16, S * 0.68, S * 0.68)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  return t
}

function ContactShadow({ x, z, w, d, round = false, y = 0.06, k = 0.5 }: { x: number; z: number; w: number; d: number; round?: boolean; y?: number; k?: number }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#0b1220', alphaMap: contactShadowTexture(round), transparent: true, opacity: k, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [round, k])
  useEffect(() => () => {
    mat.alphaMap?.dispose()
    mat.dispose()
  }, [mat])
  // 板の大きさは形の 1 / 0.68 倍（ぼかしの分、外へにじむ）
  return (
    <mesh position={[x, y, z]} rotation-x={-Math.PI / 2} material={mat} renderOrder={1}>
      <planeGeometry args={[w / 0.68, d / 0.68]} />
    </mesh>
  )
}

/** 博物館の白い面：しっくいの絵を、この形の UV（0〜1）に合わせて何回くり返すか */
function museumWhite(color: string, ru: number, rv: number) {
  const sf = islandSurfaces().plaster
  const map = sf.map.clone()
  const bump = sf.bump.clone()
  for (const t of [map, bump]) {
    t.repeat.set(ru, rv)
    t.needsUpdate = true
  }
  return new THREE.MeshStandardMaterial({ color, map, bumpMap: bump, bumpScale: 1.5, roughness: 0.78, envMapIntensity: 0.7 })
}

/** 横長の窓の帯：縦の枠（1.6 m ごと）と、ガラスの上は空が明るく映り下は室内で暗い */
function windowBand(width: number) {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 64)
  grad.addColorStop(0, '#d6e6f3')
  grad.addColorStop(0.45, '#8fb2cd')
  grad.addColorStop(1, '#4b6a84')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 64)
  g.fillStyle = '#c9ced2'
  g.fillRect(0, 0, 6, 64)
  g.fillRect(0, 0, 128, 3)
  g.fillRect(0, 61, 128, 3)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.repeat.set(width / 1.6, 1)
  t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.15, metalness: 0.3, envMapIntensity: 0.8 })
}

function Museum() {
  const h = useMemo(() => heightAt(MUSEUM.x, MUSEUM.z), [])
  const mats = useMemo(
    () => ({
      // 白は純白でなく、少しあたたかいコンクリートの白。吹きつけの凹凸と色のむら（プラスチックに見えないように）
      white: museumWhite('#dedbd3', 6, 2),
      panel: museumWhite('#d3d4d0', 10, 3),
      // ガラス：空を映して青い（#5e8db2）
      glass: new THREE.MeshStandardMaterial({ color: '#7aa6c8', roughness: 0.05, metalness: 0.6, envMapIntensity: 1.6 }),
      frame: new THREE.MeshStandardMaterial({ color: '#c9d0d6', roughness: 0.4, metalness: 0.4 }),
      dome: new THREE.MeshStandardMaterial({ color: '#cdd5dd', roughness: 0.3, metalness: 0.5, envMapIntensity: 1.2 }),
      rocket: new THREE.MeshStandardMaterial({ color: '#eef0f0', roughness: 0.4, envMapIntensity: 1.0 }),
      band72: windowBand(72),
      band60: windowBand(60),
      band30: windowBand(30),
    }),
    [],
  )
  const frames = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const R = MUSEUM.r + 0.15
    const n = 60
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      parts.push(new THREE.BoxGeometry(0.22, 13, 0.22).translate(Math.cos(a) * R, 6.5, Math.sin(a) * R).toNonIndexed())
    }
    for (const y of [4.3, 8.6]) {
      const t = new THREE.TorusGeometry(R, 0.14, 4, 90)
      t.rotateX(Math.PI / 2)
      t.translate(0, y, 0)
      parts.push(t.toNonIndexed())
    }
    return mergeGeometries(parts)!
  }, [])
  useEffect(
    () => () => {
      frames.dispose()
      Object.values(mats).forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
    },
    [frames, mats],
  )
  const R = MUSEUM.r
  return (
    <group position={[MUSEUM.x, h - 0.2, MUSEUM.z]}>
      {/* 足元の陰：丸い館、東の棟、西の棟 */}
      <ContactShadow x={0} z={0} w={(R + 5) * 2} d={(R + 5) * 2} round y={0.25} k={0.55} />
      <ContactShadow x={R + 48} z={-12} w={84} d={44} y={0.25} k={0.5} />
      <ContactShadow x={-R - 20} z={6} w={39} d={29} y={0.25} k={0.5} />
      {/* 1 階の白い台 */}
      <mesh position-y={1.2} material={mats.white} castShadow receiveShadow>
        <cylinderGeometry args={[R + 3, R + 3, 2.4, 64]} />
      </mesh>
      {/* 丸いガラスの館と枠 */}
      <mesh position-y={2.4 + 3.1} material={mats.glass} castShadow receiveShadow>
        <cylinderGeometry args={[R, R, 6.2, 64, 1, true]} />
      </mesh>
      {/* 2 階：外へ少し開いたガラス（上ほど広い）と、階の間の白い帯 */}
      <mesh position-y={2.4 + 6.2 + 3.4} material={mats.glass} castShadow receiveShadow>
        <cylinderGeometry args={[R + 1.6, R, 6.8, 64, 1, true]} />
      </mesh>
      <mesh position-y={2.4 + 6.2} material={mats.white} castShadow receiveShadow>
        <cylinderGeometry args={[R + 2.2, R + 2.0, 0.9, 64]} />
      </mesh>
      <mesh position-y={2.4} geometry={frames} material={mats.frame} castShadow receiveShadow />
      {/* 白い輪の屋根と、ドーム */}
      <mesh position-y={2.4 + 13.6} material={mats.white} castShadow receiveShadow>
        <cylinderGeometry args={[R + 5, R + 3.5, 1.8, 64]} />
      </mesh>
      <mesh position-y={2.4 + 14.4} material={mats.white} castShadow>
        <cylinderGeometry args={[R * 0.6, R * 0.7, 1.2, 48]} />
      </mesh>
      <mesh position-y={2.4 + 15.0} scale={[1, 0.6, 1]} material={mats.dome} castShadow>
        <sphereGeometry args={[R * 0.48, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 右（東）の白い棟：窓の帯 */}
      <group position={[R + 48, 0, -12]}>
        <mesh position-y={8} material={mats.panel} castShadow receiveShadow>
          <boxGeometry args={[80, 16, 40]} />
        </mesh>
        <mesh position={[0, 11.5, 20.05]} material={mats.band72} receiveShadow>
          <planeGeometry args={[72, 2.6]} />
        </mesh>
        <mesh position={[0, 4, 20.05]} material={mats.band60} receiveShadow>
          <planeGeometry args={[60, 3.2]} />
        </mesh>
      </group>
      {/* 左（西）の低い棟 */}
      <mesh position={[-R - 20, 3.5, 6]} material={mats.white} castShadow receiveShadow>
        <boxGeometry args={[36, 7, 26]} />
      </mesh>
      <mesh position={[-R - 20, 3.4, 19.05]} material={mats.band30} receiveShadow>
        <planeGeometry args={[30, 3.6]} />
      </mesh>
      {/* 入口のひさしと柱 */}
      <mesh position={[0, 5.2, R + 8]} material={mats.white} castShadow>
        <boxGeometry args={[22, 0.7, 11]} />
      </mesh>
      {[-9, -3, 3, 9].map((x) => (
        <mesh key={x} position={[x, 2.6, R + 12.8]} material={mats.white} castShadow>
          <cylinderGeometry args={[0.35, 0.35, 5.2, 12]} />
        </mesh>
      ))}
      {/* ロケットの塔（博物館の右奥に立つ記念の実物大の模型。形はこのアプリのオリジナル） */}
      <group position={[R + 10, 0, -14]}>
        <mesh position-y={10} material={mats.white} castShadow>
          <cylinderGeometry args={[5, 6, 20, 24]} />
        </mesh>
        <mesh position-y={20 + 24} material={mats.rocket} castShadow>
          <cylinderGeometry args={[2.6, 2.8, 48, 20]} />
        </mesh>
        <mesh position-y={20 + 48 + 7} material={mats.rocket} castShadow>
          <coneGeometry args={[2.6, 14, 20]} />
        </mesh>
        {[0, 1, 2, 3].map((k) => (
          <group key={k} rotation-y={(k * Math.PI) / 2 + 0.6}>
            <mesh position={[3.6, 20 + 9, 0]} material={mats.rocket} castShadow>
              <cylinderGeometry args={[0.9, 1.1, 16, 12]} />
            </mesh>
            <mesh position={[3.6, 20 + 18.5, 0]} material={mats.rocket}>
              <coneGeometry args={[0.9, 3, 12]} />
            </mesh>
            <mesh position={[5.2, 20 + 3, 0]} material={mats.white} castShadow>
              <boxGeometry args={[2.4, 5, 0.3]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

export function IslandBuildings() {
  return (
    <>
      <Houses />
      <RoadSide />
      <Poles />
      <Crops />
      <Museum />
    </>
  )
}
