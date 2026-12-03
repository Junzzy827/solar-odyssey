import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { IslandCut } from '../../state/island'
import { broadTree, grassClump, leafTexture, palm, pine, windShrub, type PlantGeo } from './plantGeometry'
import { PATCH_HALF, canopy } from './IslandTerrain'
import { ISLAND_PHOTO, photoLeafTexture, usePhotoGrass } from './IslandPhoto'
import { LIGHTHOUSE, ROADS, SUN_DIR, cutPose, fbm, fieldAt, forestAt, heightAt, lawnAt, onRoad, seeded, slopeAt } from './islandLayout'
import { HOUSES, TOWN_TREES } from './islandTown'

// 島の植物：草・風で傾いた低木・黒松・広葉樹・ヤシ。今のカットの細かい地面の上にだけ置く（遠くは地面の色と木の頭のでこぼこ）。
// 緑は最低 3 種類（観察メモ 3）：草の黄緑・低木の緑・松の濃い緑・森の暗い緑。株ごとに色と大きさを変える。

const time = { value: 0 }
/** 近くの木の葉の束の多さ（遠くの木の何倍か）と、近くとみなす距離（m） */
const NEAR_DENSE = 3
const NEAR_DIST = 75

/** 風で揺らす（上の頂点ほど大きく。株ごとに位相をずらす：同期して揺れない） */
function addWind(m: THREE.Material, amp: number, key: string) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.islTime = time
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float islSway;
uniform float islTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec3 ip = vec3(0.0);
  #ifdef USE_INSTANCING
  ip = instanceMatrix[3].xyz;
  #endif
  float ph = ip.x * 0.37 + ip.z * 0.21;
  float w = sin(islTime * 1.7 + ph) * 0.6 + sin(islTime * 2.9 + ph * 1.7 + position.y) * 0.4;
  transformed.x += w * islSway * ${amp.toFixed(3)};
  transformed.z += cos(islTime * 1.3 + ph) * islSway * ${(amp * 0.4).toFixed(3)};
}`,
      )
  }
  m.customProgramCacheKey = () => `isl-wind-${key}`
}

/** 葉の材質。
 * ・遠くで透明度が平均されて葉が消えないように、ミップの段に合わせて透明度を上げ、ふちを 1 画素にとがらせる
 * ・太陽の向きを見たとき、葉を透けた光（黄緑）が見える。日の当たらない側にも少し回り込む。影の中では消える
 * （どちらも Golden Line / world-taste の葉の作り方を WebGL に移したもの。MIT, Prasenjit Nayak） */
function leafMaterial(tex: THREE.Texture, amp: number, key: string) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, envMapIntensity: 0.5 })
  addWind(m, amp, key)
  const wind = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    wind(sh, r)
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 tx = vMapUv * vec2(textureSize(map, 0));
  float mip = max(log2(max(length(dFdx(tx)), length(dFdy(tx)))), 0.0);
  float a = diffuseColor.a * (1.0 + mip * 0.3);
  diffuseColor.a = clamp((a - 0.45) / max(fwidth(a), 0.03) + 0.5, 0.0, 1.0);
}
#endif`,
      )
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float into = pow( saturate( dot( -geometryViewDir, directLight.direction ) ), 3.0 );
  float away = 1.0 - 0.6 * saturate( dot( geometryNormal, directLight.direction ) );
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * RECIPROCAL_PI * vec3( 1.4, 1.25, 0.6 ) * 0.5 * ( 0.3 + 0.7 * into ) * away;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`,
      )
  }
  m.customProgramCacheKey = () => `isl-leaf-${key}`
  // 影：葉の絵の透明度で（ふつうの depth 材質は透明度 0.5 で切るので、小さい葉の束だと影がほとんど消える）
  ;(m as THREE.MeshStandardMaterial & { customDepth?: THREE.Material }).customDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.2 })
  return m
}

type Inst = { geo: THREE.BufferGeometry; mat: THREE.Material; items: { x: number; y: number; z: number; s: number; rot: number; col: THREE.Color }[]; shadow: boolean }

function Instanced({ inst }: { inst: Inst }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(inst.geo, inst.mat, Math.max(1, inst.items.length))
    const o = new THREE.Object3D()
    inst.items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z)
      o.rotation.set(0, it.rot, 0)
      o.scale.setScalar(it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, it.col)
    })
    m.count = inst.items.length
    m.castShadow = inst.shadow
    const cd = (inst.mat as THREE.Material & { customDepth?: THREE.Material }).customDepth
    if (cd) m.customDepthMaterial = cd
    m.receiveShadow = true
    m.frustumCulled = false
    return m
  }, [inst])
  useEffect(() => () => mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

/** 植物の形と材質（一度だけ作る） */
function usePlantKit() {
  return useMemo(() => {
    // 写真の質感では、本物の葉の写真を重ねた葉の束（tools/island/make_leaf_spray.py）
    const broadTex = ISLAND_PHOTO ? photoLeafTexture() : leafTexture('broad', 3)
    const needleTex = leafTexture('needle', 5)
    const frondTex = leafTexture('frond', 7)
    const bark = new THREE.MeshStandardMaterial({ color: '#5a4a3c', roughness: 0.95, vertexColors: true })
    addWind(bark, 0.15, 'bark')
    const palmBark = new THREE.MeshStandardMaterial({ color: '#8a7c68', roughness: 0.9, vertexColors: true })
    addWind(palmBark, 0.15, 'palmbark')
    const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.4 })
    addWind(grassMat, 0.09, 'grass')
    const kit = {
      broad: leafMaterial(broadTex, 0.12, 'broad'),
      needle: leafMaterial(needleTex, 0.1, 'needle'),
      frond: leafMaterial(frondTex, 0.25, 'frond'),
      bark,
      palmBark,
      grassMat,
      grass: [grassClump(11, 9, 0.38), grassClump(12, 12, 0.55, 0.22), grassClump(13, 7, 0.22, 0.12), grassClump(14, 10, 0.75, 0.25)],
      shrubs: [windShrub(21), windShrub(22), windShrub(23), windShrub(24)],
      pines: [pine(31), pine(32), pine(33), pine(34)],
      trees: [broadTree(41), broadTree(42), broadTree(43), broadTree(44)],
      bigTrees: [broadTree(51, true), broadTree(52, true)],
      // 近くの木：同じ形で、小さい葉の束を 3 倍
      shrubsNear: [windShrub(21, NEAR_DENSE), windShrub(22, NEAR_DENSE), windShrub(23, NEAR_DENSE), windShrub(24, NEAR_DENSE)],
      pinesNear: [pine(31, NEAR_DENSE), pine(32, NEAR_DENSE), pine(33, NEAR_DENSE), pine(34, NEAR_DENSE)],
      treesNear: [broadTree(41, false, NEAR_DENSE), broadTree(42, false, NEAR_DENSE), broadTree(43, false, NEAR_DENSE), broadTree(44, false, NEAR_DENSE)],
      bigTreesNear: [broadTree(51, true, NEAR_DENSE), broadTree(52, true, NEAR_DENSE)],
      palms: [palm(61), palm(62), palm(63)],
    }
    return kit
  }, [])
}

type Kit = ReturnType<typeof usePlantKit>

/** 木（葉と幹の 2 つの InstancedMesh）。カメラから NEAR_DIST m 以内は葉の多い形（near） */
function treeInsts(kinds: PlantGeo[], nearKinds: PlantGeo[], leafMat: THREE.Material, barkMat: THREE.Material, items: Inst['items'][], cam: THREE.Vector3): Inst[] {
  const out: Inst[] = []
  kinds.forEach((k, i) => {
    const its = items[i]
    if (!its?.length) return
    const isNear = (it: Inst['items'][number]) => Math.hypot(it.x - cam.x, it.z - cam.z) < NEAR_DIST
    const near = its.filter(isNear)
    const far = its.filter((it) => !isNear(it))
    if (near.length) out.push({ geo: nearKinds[i].leaves, mat: leafMat, items: near, shadow: true })
    if (far.length) out.push({ geo: k.leaves, mat: leafMat, items: far, shadow: true })
    if (k.wood) out.push({ geo: k.wood, mat: barkMat, items: its, shadow: true })
  })
  return out
}

/** 色のばらつき（株ごと） */
function tint(r: () => number, base: [number, number, number], vary = 0.18) {
  const k = 1 - vary / 2 + r() * vary
  return new THREE.Color(base[0] * k * (0.95 + r() * 0.1), base[1] * k, base[2] * k * (0.9 + r() * 0.2))
}

function scatter(kit: Kit, cut: IslandCut, center: [number, number], photo: PhotoGrass | null = null) {
  const { pos } = cutPose(cut)
  const r = seeded(9000 + center[0] * 7 + center[1])
  const grass: Inst['items'][] = kit.grass.map(() => [])
  const shrubs: Inst['items'][] = kit.shrubs.map(() => [])
  const pines: Inst['items'][] = kit.pines.map(() => [])
  const trees: Inst['items'][] = kit.trees.map(() => [])
  const bigTrees: Inst['items'][] = kit.bigTrees.map(() => [])
  const palms: Inst['items'][] = kit.palms.map(() => [])
  const x0 = center[0] - PATCH_HALF + 4
  const z0 = center[1] - PATCH_HALF + 4
  const span = PATCH_HALF * 2 - 8
  const near = (x: number, z: number) => Math.hypot(x - pos.x, z - pos.z)
  // 草：カメラの近くほど多く（遠くは地面の色で十分）
  const nGrass = 70000
  for (let i = 0; i < nGrass; i++) {
    // 近くに集める：距離を 2 乗で寄せる
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 1.7) * 200
    const x = pos.x + Math.cos(a) * d
    const z = pos.z + Math.sin(a) * d
    if (Math.abs(x - center[0]) > PATCH_HALF - 2 || Math.abs(z - center[1]) > PATCH_HALF - 2) continue
    const h = heightAt(x, z)
    if (h < 1.5 || onRoad(x, z, 0.15) || fieldAt(x, z)) continue
    if (cut === 'bay' && d < 6) continue
    const lawn = lawnAt(x, z)
    // 芝生：カメラの近くだけ、短く刈った草の葉（遠くは地面の色で十分）
    if (lawn && d > 30) continue
    const f = forestAt(x, z)
    if (r() < f * 0.8) continue
    if (slopeAt(x, z) > 0.75) continue
    // 道ばたは長く伸びた草（不ぞろい）
    const k = lawn ? 2 : onRoad(x, z, 3) ? (r() < 0.6 ? 3 : 1) : Math.floor(r() * 4)
    // 長さはばらばら（短い株が多く、ときどき長い株）
    const tall = Math.pow(r(), 2.2)
    const s = lawn ? 0.2 + r() * 0.12 : cut === 'town' ? 0.18 + tall * 0.45 : cut === 'lighthouse' ? 0.22 + tall * 0.85 : 0.5 + tall * 0.9
    // 色：青い草、オリーブ色、枯れた黄色の株がまざる（ひと色の壁に見えないように）
    // 10〜30 m のまだら：乾いた所は麦わら色、湿った所は濃いオリーブ
    const patch = Math.min(1, Math.max(0, 0.5 + (fbm(x / 22, z / 22, 2) * 0.6 + fbm(x / 7, z / 7, 2) * 0.5) * 1.6))
    const kind = r() * 0.5 + (1 - patch) * 0.5
    const base: [number, number, number] = lawn ? [1.2, 1.25, 0.9] : kind < 0.3 ? [1.6, 1.2, 0.4] : kind < 0.5 ? [1.1, 0.95, 0.48] : kind > 0.72 ? [0.42, 0.52, 0.36] : [0.82, 0.84, 0.7]
    grass[k].push({ x, y: h - 0.02, z, s, rot: r() * 6.28, col: tint(r, base, 0.35) })
  }
  // 低木・森の木（地面を 3 m ごとに見て、森の濃さで置く。カメラから 170 m まで）
  for (let gx = x0; gx < x0 + span; gx += 3.2) {
    for (let gz = z0; gz < z0 + span; gz += 3.2) {
      const x = gx + (r() - 0.5) * 3
      const z = gz + (r() - 0.5) * 3
      const d = near(x, z)
      if (d > 190) continue
      const h = heightAt(x, z)
      if (h < 1.8 || onRoad(x, z, 1.2) || lawnAt(x, z) || fieldAt(x, z)) continue
      if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 30) continue
      const f = forestAt(x, z)
      const sl = slopeAt(x, z)
      if (sl > 0.62) continue
      const roll = r()
      // 町の坂：カメラの前 45 m は木で景色をふさがない（低い草だけ）
      if (cut === 'town' && d < 45) continue
      // 湾の手前 25 m は大きな葉の茂みを置かない（細かい葉の木の頭で埋めてある）
      if (cut === 'bay' && d < 25) continue
      if (f > 0.25 && roll < f * 0.5) {
        // 森：広葉樹と低木が混ざる、ときどき松
        const t = r()
        if (t < 0.15) pines[Math.floor(r() * 4)].push({ x, y: h - 0.2, z, s: 0.7 + r() * 0.5, rot: r() * 6.28, col: tint(r, [0.62, 0.72, 0.55]) })
        else if (t < 0.55) trees[Math.floor(r() * 4)].push({ x, y: h - 0.2, z, s: 0.9 + r() * 0.8, rot: r() * 6.28, col: tint(r, [0.55, 0.68, 0.45], 0.3) })
        else shrubs[Math.floor(r() * 4)].push({ x, y: h - 0.3, z, s: 0.9 + r() * 0.9, rot: (r() - 0.5) * 0.5, col: tint(r, [0.62, 0.78, 0.5], 0.3) })
      } else if (roll < 0.018 + f * 0.1) {
        // 草地の中の、ぽつんとした低木（風下へ傾く：回転はほぼ同じ向き）
        shrubs[Math.floor(r() * 4)].push({ x, y: h - 0.3, z, s: 0.6 + r() * 0.7, rot: (r() - 0.5) * 0.4, col: tint(r, [0.7, 0.85, 0.5], 0.3) })
      }
    }
  }
  // 湾：向こうの崖の森を本物の木の頭で埋める（地面のこぶだけでは、日なたと影の木のかたまりにならない）。
  // 近くの木（190 m まで）より先を、間を広くとって大きめの木で
  if (cut === 'bay') {
    const rb = seeded(4242)
    // 細かい網の外（崖の奥、北の方）も：その地面はシェーダーで木の頭の高さだけ持ち上がるので、その分上げて置く
    const bx0 = Math.min(x0, 450)
    const bx1 = Math.max(x0 + span, 1350)
    const bz0 = Math.min(z0, -1350)
    const bz1 = z0 + span
    for (let gx = bx0; gx < bx1; gx += 6.5) {
      for (let gz = bz0; gz < bz1; gz += 6.5) {
        const x = gx + (rb() - 0.5) * 6
        const z = gz + (rb() - 0.5) * 6
        const d = near(x, z)
        if (d <= 190 || d > 700) continue
        const h = heightAt(x, z)
        if (h < 3) continue
        const f = forestAt(x, z)
        if (rb() > f * 0.9) continue
        // 岩の見える急な所はあける（崖の面はところどころ岩）
        const sl = slopeAt(x, z)
        if (sl > 0.8 || (sl > 0.6 && rb() < 0.5)) continue
        // 崖の上の灯台が木にかくれないように、カメラから灯台への見通しにかかる木は置かない
        {
          const lx = LIGHTHOUSE.x - pos.x
          const lz = LIGHTHOUSE.z - pos.z
          const L2 = lx * lx + lz * lz
          const tt = Math.max(0, Math.min(1, ((x - pos.x) * lx + (z - pos.z) * lz) / L2))
          const pd = Math.hypot(x - pos.x - lx * tt, z - pos.z - lz * tt)
          const lineY = pos.y + (heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z) + 4 - pos.y) * tt
          if (pd < 40 && h + 18 > lineY) continue
        }
        const inPatch = Math.abs(x - center[0]) < PATCH_HALF - 6 && Math.abs(z - center[1]) < PATCH_HALF - 6
        const lift = inPatch ? 0 : canopy(x, z, f)
        // 木の大きさは場所ごとにまとまってばらつく（大木の森、若い木の帯）。遠いほど青みがかって色がうすい（空気のかすみ）
        // fbm はおよそ -0.7〜0.7：0〜1 にならす
        const grove = Math.min(1, Math.max(0, 0.5 + fbm(x / 45, z / 45, 2) * 1.2))
        if (grove < 0.2 && rb() < 0.4) continue
        const t = rb()
        const haze = Math.min(1, Math.max(0, (d - 200) / 300))
        const col = tint(rb, [0.55 + 0.3 * haze, 0.68 + 0.2 * haze, 0.45 + 0.6 * haze], 0.3 - 0.15 * haze)
        const item = { x, y: h - 0.5 + lift * 0.8, z, s: 0.9 + 1.2 * grove + rb() * 0.3, rot: rb() * 6.28, col }
        if (t < 0.2) pines[Math.floor(rb() * 4)].push(item)
        else trees[Math.floor(rb() * 4)].push(item)
      }
    }
  }
  // 灯台の坂：道の左（西）に松の木立（参照：左の中ほどに松）
  if (cut === 'lighthouse' || cut === 'bay') {
    const r2 = seeded(77)
    const pts = ROADS[0].pts
    for (let i = 0; i < 30; i++) {
      // 道の左（西、海の側）へ 12〜45 m、坂の中ほどから上
      const t = 0.25 + r2() * 0.6
      const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)))
      const f = t * (pts.length - 1) - k
      const cx = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f
      const cz = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f
      const dx = pts[k + 1][0] - pts[k][0]
      const dz = pts[k + 1][1] - pts[k][1]
      const L = Math.hypot(dx, dz)
      const off = 12 + r2() * 33
      const x = cx + (dz / L) * off
      const z = cz - (dx / L) * off
      const h = heightAt(x, z)
      if (onRoad(x, z, 4) || h < 3) continue
      pines[Math.floor(r2() * 4)].push({ x, y: h - 0.2, z, s: 0.55 + r2() * 0.5, rot: r2() * 6.28, col: tint(r2, [0.6, 0.7, 0.52]) })
    }
  }
  if (cut === 'lighthouse') {
    // 灯台の丘の左の肩（柵の下）に、濃い低い茂みのかたまりを点々と（一色の黄緑の丘にしない）
    const r5 = seeded(79)
    const pts = ROADS[0].pts
    for (let i = 0; i < 40; i++) {
      const t = 0.72 + r5() * 0.25
      const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)))
      const f = t * (pts.length - 1) - k
      const cx = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f
      const cz = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f
      const dx = pts[k + 1][0] - pts[k][0]
      const dz = pts[k + 1][1] - pts[k][1]
      const L = Math.hypot(dx, dz)
      const off = 6 + r5() * 22
      const x = cx + (dz / L) * off
      const z = cz - (dx / L) * off
      if (onRoad(x, z, 3) || Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 9) continue
      shrubs[Math.floor(r5() * 4)].push({ x, y: heightAt(x, z) - 0.35, z, s: 0.5 + r5() * 0.6, rot: (r5() - 0.5) * 0.4, col: tint(r5, [0.45, 0.55, 0.35], 0.25) })
    }
  }
  if (cut === 'lighthouse') {
    // 灯台の坂：右の土手の上に、風で傾いた低木の帯（参照：右の石垣の上は低木）
    const r3 = seeded(78)
    const pts = ROADS[0].pts
    for (let i = 0; i < 160; i++) {
      const t = 0.5 + r3() * 0.42
      const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)))
      const f = t * (pts.length - 1) - k
      const cx = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f
      const cz = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f
      const dx = pts[k + 1][0] - pts[k][0]
      const dz = pts[k + 1][1] - pts[k][1]
      const L = Math.hypot(dx, dz)
      const off = 4.6 + Math.pow(r3(), 1.5) * 22
      const x = cx - (dz / L) * off
      const z = cz + (dx / L) * off
      // 道に近い所ほど大きな茂み（参照：石垣の上に、風で傾いた背の高い茂みが盛り上がる）
      const big = off < 12 && r3() < 0.55
      shrubs[Math.floor(r3() * 4)].push({ x, y: heightAt(x, z) - 0.3, z, s: big ? 1.5 + r3() * 1.0 : 0.7 + r3() * 0.8, rot: (r3() - 0.5) * 0.4, col: tint(r3, [0.95, 1.1, 0.6], 0.3) })
    }
    // カメラの左うしろの木：手前の道に木の影を落とす（参照の手前の影）
    const cam = cutPose('lighthouse').pos
    for (const [dx, dz, s] of [
      [-8, 6, 1.5],
      [-12, -5, 1.3],
      [-14, 14, 1.6],
    ]) {
      const x = cam.x + dx
      const z = cam.z + dz
      trees[Math.floor(r3() * 4)].push({ x, y: heightAt(x, z) - 0.2, z, s, rot: r3() * 6.28, col: tint(r3, [0.6, 0.72, 0.5]) })
    }
  }
  if (cut === 'bay') {
    // 湾：カメラの前の斜面の茂み（参照の手前の濃い緑）
    const r4 = seeded(91)
    const cam = cutPose('bay')
    const fwd = cam.look.clone().sub(cam.pos).setY(0).normalize()
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x)
    for (let i = 0; i < 620; i++) {
      // 下の 1/3 を細かい葉の木の頭でぎっしり埋める（すき間から海が見えないように）
      const d = 2.5 + Math.pow(r4(), 1.15) * 38
      const l = (r4() - 0.58) * (d + 5) * 1.8
      const x = cam.pos.x + fwd.x * d + side.x * l
      const z = cam.pos.z + fwd.z * d + side.z * l
      const y = heightAt(x, z)
      const sc = d < 9 ? 0.5 + r4() * 0.3 : 0.75 + r4() * 0.5
      if (d > 9 && y + 3.4 * sc > cam.pos.y - 0.3 - d * 0.075) continue
      // 中は暗い青緑、上（日なた）は黄緑：色の幅を大きめに
      const sun = r4() < 0.35
      trees[Math.floor(r4() * 4)].push({ x, y: y - 2.9 * sc, z, s: sc * 0.58, rot: r4() * 6.28, col: tint(r4, sun ? [0.75, 0.88, 0.45] : [0.42, 0.58, 0.46], 0.3) })
    }
  }
  if (cut === 'town') {
    // 町の坂：カメラの左うしろ（南西＝太陽の側）の木。手前の道に木の影を落とす（参照の手前の青い影）
    const cam = cutPose('town').pos
    const r5 = seeded(55)
    for (const [dx, dz, s] of [
      [-14, 10, 1.6],
      [-20, -2, 1.4],
      [-9, 22, 1.7],
      [-24, 18, 1.5],
    ]) {
      const x = cam.x + dx
      const z = cam.z + dz
      bigTrees[Math.floor(r5() * 2)].push({ x, y: heightAt(x, z) - 0.2, z, s: s * 0.75, rot: r5() * 6.28, col: tint(r5, [0.6, 0.72, 0.5]) })
    }
  }
  // 画面の外（太陽の側、カメラのうしろ）の木：手前の地面に木の影の帯を落とす（参照は手前の 3〜4 割が影）。
  // 影を落としたい所 [前へ d m, 右へ l m] から、太陽の方へ（木の頭の高さ / tan 高度）ずらした所に木を置く
  const casters: Partial<Record<IslandCut, [number, number][]>> = {
    lighthouse: [[6, 5]],
    park: [
      [2, -9],
      [4, 3],
      [5, 15],
      [3, -18],
    ],
  }
  const cs = casters[cut]
  if (cs) {
    const cp = cutPose(cut)
    const fwd = cp.look.clone().sub(cp.pos).setY(0).normalize()
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x)
    const sunH = new THREE.Vector3(SUN_DIR.x, 0, SUN_DIR.z).normalize()
    const back = 8 / Math.tan(Math.asin(SUN_DIR.y))
    const r6 = seeded(66)
    for (const [d, l] of cs) {
      // 木がカメラの前に来ないように（前へ 1 m より先になる所は置かない）
      if (fwd.dot(sunH) * back + d > -1) continue
      const x = cp.pos.x + fwd.x * d + right.x * l + sunH.x * back
      const z = cp.pos.z + fwd.z * d + right.z * l + sunH.z * back
      bigTrees[Math.floor(r6() * 2)].push({ x, y: heightAt(x, z) - 0.2, z, s: 0.75 + r6() * 0.15, rot: r6() * 6.28, col: tint(r6, [0.6, 0.72, 0.5]) })
    }
  }
  // 公園：カメラの近く（20 m まで）の芝を密に。日なたの葉先は黄緑（参照の手前の芝）
  if (cut === 'park') {
    const rl = seeded(515)
    for (let i = 0; i < 40000; i++) {
      const a = rl() * Math.PI * 2
      const d = 0.8 + Math.pow(rl(), 1.3) * 20
      const x = pos.x + Math.cos(a) * d
      const z = pos.z + Math.sin(a) * d
      if (!lawnAt(x, z)) continue
      grass[2].push({ x, y: heightAt(x, z) - 0.02, z, s: 0.22 + rl() * 0.2, rot: rl() * 6.28, col: tint(rl, rl() < 0.35 ? [1.45, 1.4, 0.75] : [1.2, 1.25, 0.9], 0.3) })
    }
  }
  // 町の坂：道ばたの雑草（ふちに沿って密に、長さも色もばらばら）
  if (cut === 'town') {
    const rv = seeded(313)
    const road = ROADS[1]
    for (let i = 0; i < 5000; i++) {
      const t = rv()
      const k = Math.min(road.pts.length - 2, Math.floor(t * (road.pts.length - 1)))
      const f = t * (road.pts.length - 1) - k
      const a = road.pts[k]
      const b = road.pts[k + 1]
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const L = Math.hypot(dx, dz)
      const side = rv() < 0.5 ? -1 : 1
      const off = road.w / 2 + 0.25 + Math.pow(rv(), 1.6) * 2.6
      const x = a[0] + dx * f + (dz / L) * off * side
      const z = a[1] + dz * f - (dx / L) * off * side
      if (near(x, z) > 70 || onRoad(x, z, 0.1)) continue
      const kind = rv()
      const base: [number, number, number] = kind < 0.2 ? [1.25, 1.05, 0.5] : kind < 0.45 ? [1.0, 0.92, 0.55] : [0.85, 0.9, 0.7]
      grass[rv() < 0.6 ? 3 : 1].push({ x, y: heightAt(x, z) - 0.02, z, s: 0.3 + Math.pow(rv(), 1.5) * 0.6, rot: rv() * 6.28, col: tint(rv, base, 0.35) })
    }
  }
  // 家の前の生け垣と庭木（家が地面から生えたように見えないように、足元に緑のかたまり）
  if (cut === 'town') {
    for (const hs of HOUSES) {
      if (hs.kind !== 'house') continue
      if (Math.abs(hs.x - center[0]) > PATCH_HALF || Math.abs(hs.z - center[1]) > PATCH_HALF) continue
      const rh = seeded(Math.round(hs.x * 5 + hs.z * 11))
      const c = Math.cos(hs.rot)
      const sn = Math.sin(hs.rot)
      // 庭木：家の角に 1〜2 本（家が緑に半分うもれる、参照の町並み）
      for (let k = 0; k < 2; k++) {
        if (rh() < 0.45) continue
        const lx = (rh() < 0.5 ? -1 : 1) * (hs.w / 2 + 1.5 + rh() * 2)
        const lz = (rh() - 0.3) * hs.d * 1.2
        const x = hs.x + lx * c + lz * sn
        const z = hs.z - lx * sn + lz * c
        if (onRoad(x, z, 2) || near(x, z) < 40) continue
        trees[Math.floor(rh() * 4)].push({ x, y: heightAt(x, z) - 0.2, z, s: 0.7 + rh() * 0.45, rot: rh() * 6.28, col: tint(rh, [0.58, 0.72, 0.48], 0.3) })
      }
      // 前（+z）と横（±x）のどちらかに、低い茂みの列
      for (const side of [0, rh() < 0.5 ? 1 : 3]) {
        if (rh() < 0.25) continue
        const L = side === 0 ? hs.w + 2 : hs.d + 2
        const n = Math.max(3, Math.round(L / 1.6))
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n - 0.5
          let lx = t * L
          let lz = hs.d / 2 + 2.2
          if (side === 1) [lx, lz] = [hs.w / 2 + 2.0, t * L]
          if (side === 3) [lx, lz] = [-hs.w / 2 - 2.0, t * L]
          const x = hs.x + lx * c + lz * sn
          const z = hs.z - lx * sn + lz * c
          if (onRoad(x, z, 0.6)) continue
          shrubs[Math.floor(rh() * 4)].push({ x, y: heightAt(x, z) - 0.25, z, s: 0.38 + rh() * 0.18, rot: rh() * 6.28, col: tint(rh, [0.55, 0.72, 0.42], 0.25) })
        }
      }
    }
  }
  // 町と公園の木（配置は islandTown の TOWN_TREES）
  for (const t of TOWN_TREES) {
    if (Math.abs(t.x - center[0]) > PATCH_HALF || Math.abs(t.z - center[1]) > PATCH_HALF) continue
    // 町の坂：カメラのすぐ前の庭木は、景色をふさぐので置かない
    if (cut === 'town' && t.kind !== 'big' && near(t.x, t.z) < 40) continue
    const h = heightAt(t.x, t.z)
    const rr = seeded(Math.round(t.x * 13 + t.z * 7))
    const item = { x: t.x, y: h - 0.15, z: t.z, s: t.s, rot: rr() * 6.28, col: tint(rr, [0.6, 0.72, 0.52], 0.25) }
    if (t.kind === 'palm') palms[Math.floor(rr() * 3)].push(item)
    else if (t.kind === 'pine') pines[Math.floor(rr() * 4)].push(item)
    else if (t.kind === 'big') bigTrees[Math.floor(rr() * 2)].push(item)
    else if (t.kind === 'shrub') shrubs[Math.floor(rr() * 4)].push({ ...item, rot: (rr() - 0.5) * 0.4, col: tint(rr, [0.62, 0.78, 0.5], 0.25) })
    else trees[Math.floor(rr() * 4)].push(item)
  }
  const out: Inst[] = []
  if (photo) {
    // 実写スキャンの草：株の高さ（m）＝ 今の株の大きさ × 0.9。色は写真のまま（少しだけ明るさをばらす）
    const n = photo.geos.length
    const per: Inst['items'][] = photo.geos.map(() => [])
    const rp = seeded(606)
    grass.forEach((list, gi) =>
      list.forEach((it) => {
        const v = 0.85 + rp() * 0.3
        const dry = it.col.r > it.col.g * 1.12
        per[Math.floor(rp() * n)].push({ ...it, s: it.s * (gi === 2 ? 0.5 : 0.9), col: dry ? new THREE.Color(v * 1.15, v * 1.0, v * 0.7) : new THREE.Color(v, v, v) })
      }),
    )
    photo.geos.forEach((g, i) => per[i].length && out.push({ geo: g, mat: photo.mat, items: per[i], shadow: false }))
    // 背の高い葉（今までの株）も重ねる：参照の草は細長い葉が日に照る。太陽が弱いぶん色を明るく
    const k = 1.55
    kit.grass.forEach((g, i) => {
      if (!grass[i].length || i === 2) return
      const items = grass[i].filter(() => rp() < 0.7).map((it) => ({ ...it, s: it.s * 1.1, col: new THREE.Color(it.col.r * k * 1.05, it.col.g * k, it.col.b * k * 0.8) }))
      out.push({ geo: g, mat: kit.grassMat, items, shadow: false })
    })
  } else kit.grass.forEach((g, i) => grass[i].length && out.push({ geo: g, mat: kit.grassMat, items: grass[i], shadow: false }))
  out.push(...treeInsts(kit.shrubs, kit.shrubsNear, kit.broad, kit.bark, shrubs, pos))
  out.push(...treeInsts(kit.pines, kit.pinesNear, kit.needle, kit.bark, pines, pos))
  out.push(...treeInsts(kit.trees, kit.treesNear, kit.broad, kit.bark, trees, pos))
  out.push(...treeInsts(kit.bigTrees, kit.bigTreesNear, kit.broad, kit.bark, bigTrees, pos))
  kit.palms.forEach((p, i) => {
    if (!palms[i].length) return
    out.push({ geo: p.fronds, mat: kit.frond, items: palms[i], shadow: true })
    out.push({ geo: p.wood, mat: kit.palmBark, items: palms[i], shadow: true })
  })
  return out
}

export function IslandPlants({ center, cut }: { center: [number, number]; cut: IslandCut }) {
  return ISLAND_PHOTO ? <PhotoPlants center={center} cut={cut} /> : <Plants center={center} cut={cut} photo={null} />
}

function PhotoPlants({ center, cut }: { center: [number, number]; cut: IslandCut }) {
  const photo = usePhotoGrass()
  return <Plants center={center} cut={cut} photo={photo} />
}

type PhotoGrass = ReturnType<typeof usePhotoGrass>

function Plants({ center, cut, photo }: { center: [number, number]; cut: IslandCut; photo: PhotoGrass | null }) {
  const kit = usePlantKit()
  const insts = useMemo(() => scatter(kit, cut, center, photo), [kit, cut, center, photo])
  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1)
  })
  return (
    <>
      {insts.map((inst, i) => (
        <Instanced key={`${cut}-${i}`} inst={inst} />
      ))}
    </>
  )
}
