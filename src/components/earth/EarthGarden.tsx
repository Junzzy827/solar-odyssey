import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useTexture } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ui } from '../../i18n'
import { lowMemory } from '../../state/quality'
import { useEarthTown } from '../../state/earthTown'
import { radialGlowTexture } from '../radialGlow'
import { earthWalker } from './EarthActors'
import { INDOOR_ENV } from './EarthHangar'
import { OakTrees } from './EarthOldTown'
import { signTexture } from './earthSigns'
import { shrinkMaterial } from './phoneTex'
import { GARDEN_ARMILLARY, GARDEN_BENCHES, GARDEN_BOLLARDS, GARDEN_POTS, GARDEN_SCOPE, GARDEN_SUNDIAL, GARDEN_TREES, OLD_GARDEN, OLD_TOWER, inGardenBed, towerAt } from './townLayout'

// 昔の天文台のまわりの庭（junji 2026-12-03 夜）。建物が主役：
// 石の床の丸い広場、塔をかこむ石の縁の花だん（花と木）、外まわりの鉢植え、南へ続く石だたみの道、
// 花だんの角の日時計と古い望遠鏡、道のわきのベンチと足もとの灯り。上はガラスの屋根（EarthHangar）。
// 植物は Poly Haven（CC0）の本物をスキャンした鉢植えと花（public/models/garden-kit.glb、tools/earth/garden-bake.mjs）。

const T = OLD_TOWER
const G = OLD_GARDEN
const BASE = import.meta.env.BASE_URL
/** 花だんの笠石：厚さ・幅・外へ出る分 */
const CAP = 0.09
const CAPW = 0.3
const OVER = 0.045
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

/** 写真の材質（色・凹凸・ざらつき）。一辺 tile m で 1 枚 */
function usePhoto(name: 'plaza' | 'wall', tile: number) {
  // パソコンでは 2k（近くで見てもぼやけない）。スマホは 1k
  const hi = lowMemory() ? '' : '_2k'
  const [map, normalMap, arm] = useTexture([`${BASE}earth/oldobs/${name}_diff${hi}.jpg`, `${BASE}earth/oldobs/${name}_nor${hi}.jpg`, `${BASE}earth/oldobs/${name}_arm${hi}.jpg`])
  return useMemo(() => {
    const out = [map, normalMap, arm].map((t) => {
      const c = t.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(1 / tile, 1 / tile)
      c.anisotropy = 16
      c.needsUpdate = true
      return c
    })
    out[0].colorSpace = THREE.SRGBColorSpace
    return { map: out[0], normalMap: out[1], roughnessMap: out[2], aoMap: out[2] }
  }, [map, normalMap, arm, tile])
}

/**
 * 花だんの石の縁（扇形のかたまり）：上・外・内・両はし。uv は m（写真をそのままの大きさで）。
 * 角度 a は towerAt と同じ（0 = 南、+ = 東）。塔のまん中が原点
 */
function sectorBlock(r0: number, r1: number, a0: number, a1: number, y0: number, y1: number, seg: number, top = true) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const P = (a: number, r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r]
  const quad = (p: number[][], n: number[][], t: number[][]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[k])
      nor.push(...n[k])
      uv.push(...t[k])
    }
  }
  for (let i = 0; i < seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg
    const b = a0 + ((a1 - a0) * (i + 1)) / seg
    const no = (x: number, s: number) => [Math.sin(x) * s, 0, Math.cos(x) * s]
    // 外（外向き）・内（内向き）
    quad([P(a, r1, y0), P(b, r1, y0), P(b, r1, y1), P(a, r1, y1)], [no(a, 1), no(b, 1), no(b, 1), no(a, 1)], [[a * r1, y0], [b * r1, y0], [b * r1, y1], [a * r1, y1]])
    quad([P(b, r0, y0), P(a, r0, y0), P(a, r0, y1), P(b, r0, y1)], [no(b, -1), no(a, -1), no(a, -1), no(b, -1)], [[-b * r0, y0], [-a * r0, y0], [-a * r0, y1], [-b * r0, y1]])
    if (top) {
      const t = (x: number, r: number) => [Math.sin(x) * r, Math.cos(x) * r]
      quad([P(a, r1, y1), P(b, r1, y1), P(b, r0, y1), P(a, r0, y1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], [t(a, r1), t(b, r1), t(b, r0), t(a, r0)])
    }
  }
  // 両はし
  for (const [x, s] of [[a0, -1], [a1, 1]] as const) {
    const n = [Math.cos(x) * s, 0, -Math.sin(x) * s]
    const p = s < 0 ? [P(x, r1, y0), P(x, r0, y0), P(x, r0, y1), P(x, r1, y1)] : [P(x, r0, y0), P(x, r1, y0), P(x, r1, y1), P(x, r0, y1)]
    quad(p, [n, n, n, n], [[0, y0], [r1 - r0, y0], [r1 - r0, y1], [0, y1]])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/** 扇形の平らな面（花だんの土と芝）。uv は m */
function sectorTop(r0: number, r1: number, a0: number, a1: number, y: number, seg: number) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg
    for (const r of [r0, r1]) {
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r)
      uv.push(Math.sin(a) * r, Math.cos(a) * r)
    }
    if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** 日時計の文字盤：放射状の時の線とローマ数字（6 時〜18 時） */
function dialTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(256, 256, 40, 256, 256, 256)
  gr.addColorStop(0, '#a8834a')
  gr.addColorStop(1, '#6e5228')
  g.fillStyle = gr
  g.fillRect(0, 0, 512, 512)
  g.strokeStyle = '#3a2a12'
  g.fillStyle = '#2e2010'
  g.lineWidth = 6
  g.beginPath()
  g.arc(256, 256, 236, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.arc(256, 256, 170, 0, Math.PI * 2)
  g.stroke()
  const roman = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'I', 'II', 'III', 'IV', 'V', 'VI']
  g.font = 'bold 30px Georgia, serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let h = 0; h <= 12; h++) {
    // 北（上）が 12 時。6 時と 18 時は東西
    const ang = -Math.PI + (h / 12) * Math.PI
    const [s, co] = [Math.sin(ang), -Math.cos(ang)]
    g.lineWidth = h % 3 === 0 ? 4 : 2
    g.beginPath()
    g.moveTo(256 + s * 60, 256 - co * 60)
    g.lineTo(256 + s * 170, 256 - co * 170)
    g.stroke()
    g.save()
    g.translate(256 + s * 204, 256 - co * 204)
    g.rotate(ang + Math.PI)
    g.fillText(roman[h], 0, 0)
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function plaqueTex(title: string, l1: string, l2: string) {
  return signTexture(
    [
      { text: title, size: 54, track: 0.06, gap: 0.5 },
      { text: l1, size: 30, color: '#cfc8b8' },
      { text: l2, size: 30, color: '#cfc8b8' },
    ],
    1024,
    360,
    '#23262b',
    '#f3eee2',
    { serif: true, align: 'left', pad: 56, ruleAfter: 0, ruleColor: '#c9a050', grain: 0.25 },
  )
}

/** 説明板（斜めの台）：前（+z）を見る人に向ける */
export function Lectern({ tex, x, z, yaw }: { tex: THREE.Texture; x: number; z: number; yaw: number }) {
  return (
    <group position={[x, 0, z]} rotation-y={yaw}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[0.1, 1.0, 0.1]} />
        <meshStandardMaterial color="#3a3d42" />
      </mesh>
      <mesh position={[0, 1.08, 0.04]} rotation-x={-0.55} castShadow>
        <boxGeometry args={[1.5, 0.55, 0.04]} />
        <meshStandardMaterial color="#3a3d42" />
      </mesh>
      <mesh position={[0, 1.1, 0.075]} rotation-x={-0.55}>
        <planeGeometry args={[1.42, 0.5]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

export function ObservatoryGarden() {
  const small = lowMemory()
  const plaza = usePhoto('plaza', 3.0)
  const stone = usePhoto('wall', 2.0)
  const woodMap = useTexture(`${BASE}earth/oldobs/floor_diff.jpg`)
  const mats = useMemo(() => {
    const grass = new THREE.TextureLoader().load(`${BASE}textures/park/grass.jpg`)
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping
    grass.repeat.set(1 / 2.5, 1 / 2.5)
    grass.colorSpace = THREE.SRGBColorSpace
    const brushed = brushedTex()
    const wood = woodMap.clone()
    wood.colorSpace = THREE.SRGBColorSpace
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping
    wood.repeat.set(1, 0.12)
    wood.needsUpdate = true
    const mats = {
      // 敷石：明るい石。少しつやがあって、ガラスの屋根の空と灯りが映る
      // みがいた石のタイル（写真の粗さの絵のまま：つやがあって、空と灯りがうっすら映る）
      plaza: new THREE.MeshStandardMaterial({ ...plaza, color: '#dcdfe1', roughness: 0.95, envMapIntensity: 1.0 }),
      // 花だんのふちと台：石づみ（塔と同じ石）。上は平らな笠石
      curb: new THREE.MeshStandardMaterial({ ...stone, color: '#dedad2', envMapIntensity: INDOOR_ENV, normalScale: new THREE.Vector2(1.4, 1.4) }),
      cap: new THREE.MeshStandardMaterial({ ...plaza, color: '#d9cdb8', roughness: 1, envMapIntensity: INDOOR_ENV }),
      soil: new THREE.MeshStandardMaterial({ map: grass, color: '#9db56c', roughness: 1, envMapIntensity: INDOOR_ENV }),
      bronze: new THREE.MeshStandardMaterial({ map: brushed, color: '#8a6a38', metalness: 0.85, roughness: 0.38, envMapIntensity: 0.7 }),
      brass: new THREE.MeshStandardMaterial({ map: brushed, color: '#c4963f', metalness: 0.95, roughness: 0.3, envMapIntensity: 0.9 }),
      gold: new THREE.MeshStandardMaterial({ map: brushed, color: '#e0ac4a', metalness: 1, roughness: 0.26, envMapIntensity: 1.3 }),
      band: new THREE.MeshStandardMaterial({ map: bandTex(), color: '#f2c460', metalness: 1, roughness: 0.3, envMapIntensity: 1.3, side: THREE.DoubleSide }),
      door: new THREE.MeshStandardMaterial({ color: '#4a2e1c', roughness: 0.6, envMapIntensity: INDOOR_ENV }),
      banner: new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: INDOOR_ENV }),
      wood: new THREE.MeshStandardMaterial({ map: wood, color: '#8a5c3a', roughness: 0.5, envMapIntensity: INDOOR_ENV * 1.3 }),
      dial: new THREE.MeshStandardMaterial({ map: dialTex(), metalness: 0.6, roughness: 0.45, envMapIntensity: 0.6 }),
      iron: new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.55, metalness: 0.5, envMapIntensity: INDOOR_ENV }),
      slat: new THREE.MeshStandardMaterial({ map: wood, color: '#c79a6c', roughness: 0.6, envMapIntensity: INDOOR_ENV * 1.3 }),
      lamp: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
    }
    // スマホでは画像を小さく（iPhone のメモリ不足でページが落ちないように）
    if (lowMemory()) for (const m of Object.values(mats)) shrinkMaterial(m)
    return mats
  }, [plaza, stone, woodMap])
  useEffect(() => () => Object.values(mats).forEach((m) => ((m as THREE.MeshStandardMaterial).map?.dispose?.(), m.dispose())), [mats])

  const geos = useMemo(() => {
    const beds = G.beds.map(({ r0, r1, a0, a1 }) => {
      const seg = Math.ceil((a1 - a0) * r1 * 2.4)
      const rim = 0.22
      return {
        curb: sectorBlock(r0, r1, a0, a1, 0, G.curb - CAP, seg, false),
        // 笠石：ふちの上をぐるりと 1 周（少し外へ出す）
        cap: mergeGeometries([
          sectorBlock(r1 - CAPW, r1 + OVER, a0 - OVER / r1, a1 + OVER / r1, G.curb - CAP, G.curb + 0.02, seg),
          sectorBlock(r0 - OVER, r0 + CAPW, a0 - OVER / r0, a1 + OVER / r0, G.curb - CAP, G.curb + 0.02, seg),
          sectorBlock(r0 + CAPW, r1 - CAPW, a0 - OVER / r1, a0 + CAPW / ((r0 + r1) / 2), G.curb - CAP, G.curb + 0.02, 1),
          sectorBlock(r0 + CAPW, r1 - CAPW, a1 - CAPW / ((r0 + r1) / 2), a1 + OVER / r1, G.curb - CAP, G.curb + 0.02, 1),
        ]),
        // 芝と土：縁の内側を少し低く
        soil: sectorTop(r0 + rim, r1 - rim, a0 + rim / r0, a1 - rim / r0, G.curb + 0.012, seg),
      }
    })
    // 広場は塔の外だけ（塔の中の板の床をおおわないように、輪にする）
    const plazaGeo = new THREE.RingGeometry(T.r - 0.15, G.r, 96, 2)
    plazaGeo.rotateX(-Math.PI / 2)
    const pp = plazaGeo.attributes.position
    const uv = plazaGeo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i), -pp.getZ(i))
    // 前庭と塔の北：西の壁（高い通路の下）からシャトルのさくの手前まで、同じ敷石に。塔の所はあける
    const rect = (x0: number, x1: number, z0: number, z1: number) => {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0)
      g.rotateX(-Math.PI / 2)
      g.translate((x0 + x1) / 2 - T.x, 0, (z0 + z1) / 2 - T.z)
      const fp = g.attributes.position
      const fuv = g.attributes.uv
      for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fp.getX(i), -fp.getZ(i))
      return g
    }
    const front = mergeGeometries([rect(-24, -9.7, T.z + T.r - 0.15, -36.5), rect(-24, -9.7, -71.5, T.z - T.r + 0.15)])
    return { beds, plaza: plazaGeo, front }
  }, [])
  useEffect(() => () => {
    for (const b of geos.beds) (b.curb.dispose(), b.cap.dispose(), b.soil.dispose())
    geos.plaza.dispose()
    geos.front.dispose()
  }, [geos])

  const plaques = useMemo(() => {
    const t = ui().earthTown.world.oldGarden
    return { sundial: plaqueTex(t.sundialTitle, t.sundial1, t.sundial2), scope: plaqueTex(t.scopeTitle, t.scope1, t.scope2), arm: plaqueTex(t.armTitle, t.arm1, t.arm2) }
  }, [])
  useEffect(() => () => (plaques.sundial.dispose(), plaques.scope.dispose(), plaques.arm.dispose()), [plaques])
  const glow = useMemo(() => radialGlowTexture([[0, 1, 0.85, 0.6, 0.9], [0.4, 1, 0.7, 0.4, 0.25], [1, 1, 0.6, 0.3, 0]]), [])
  useEffect(() => () => glow.dispose(), [glow])

  // 説明板：前庭の花だんのかど（前庭を来る人のほうを向く）と、扉の右
  const armPlaque = towerAt(-0.165, 12.9)
  const scopePlaque = towerAt(0.165, 12.9)
  const sundialPlaque = towerAt(0.2, 7.75)
  // 光だまり（足もとの灯りの下の床と、植えこみの中）
  const pool = useMemo(() => radialGlowTexture([[0, 1, 0.82, 0.55, 0.55], [0.45, 1, 0.75, 0.45, 0.2], [1, 1, 0.7, 0.4, 0]]), [])
  useEffect(() => () => pool.dispose(), [pool])
  const inside = useEarthTown((st) => st.inside)

  return (
    <group>
      <group position={[T.x, 0, T.z]}>
        {/* 広場（みがいた石のタイル） */}
        <mesh geometry={geos.plaza} position-y={0.112} material={mats.plaza} receiveShadow />
        <mesh geometry={geos.front} position-y={0.112} material={mats.plaza} receiveShadow />
        {/* 花だん：石の縁と芝 */}
        {geos.beds.map((b, i) => (
          <group key={i}>
            <mesh geometry={b.curb} material={mats.curb} castShadow receiveShadow />
            <mesh geometry={b.cap} material={mats.cap} castShadow receiveShadow />
            <mesh name="garden-soil" geometry={b.soil} material={mats.soil} receiveShadow />
          </group>
        ))}
      </group>
      <Sundial mats={mats} />
      <OldScope mats={mats} />
      <Armillary mats={mats} />
      <Lectern tex={plaques.arm} x={armPlaque.x} z={armPlaque.z} yaw={0.7} />
      <Lectern tex={plaques.scope} x={scopePlaque.x} z={scopePlaque.z} yaw={-0.7} />
      <Lectern tex={plaques.sundial} x={sundialPlaque.x} z={sundialPlaque.z} yaw={-0.35} />
      <GardenBanners mats={mats} />
      {/* 光だまり：足もとの灯りの下の床（足し算の光） */}
      {GARDEN_BOLLARDS.map((b, i) => (
        <mesh key={i} position={[b.x, 0.125, b.z]} rotation-x={-Math.PI / 2} renderOrder={1}>
          <planeGeometry args={[2.6, 2.6]} />
          <meshBasicMaterial map={pool} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
      {/* 植えこみを下から照らす暖かい光（館の中にいるときだけ。スマホでは点けない） */}
      {inside && !small && (
        <>
          <pointLight position={[T.x - 3.4, 1.6, T.z + 11.6]} intensity={18} distance={11} decay={1.6} color="#ffc98a" />
          <pointLight position={[T.x + 4.4, 1.6, T.z + 11.4]} intensity={20} distance={12} decay={1.6} color="#ffc98a" />
          <pointLight position={[T.x, 2.6, T.z + 7.4]} intensity={15} distance={10} decay={1.6} color="#ffd29a" />
        </>
      )}
      {GARDEN_BENCHES.map((b, i) => (
        <Bench key={i} {...b} mats={mats} />
      ))}
      <Bollards mats={mats} glow={glow} />
      <OakTrees spots={GARDEN_TREES} seed={17} />
      <Plants small={small} />
    </group>
  )
}

type Mats = { gold: THREE.Material; band: THREE.Material; cap: THREE.Material; door: THREE.Material; banner: THREE.Material; bronze: THREE.Material; brass: THREE.Material; wood: THREE.Material; dial: THREE.Material; iron: THREE.Material; slat: THREE.Material; lamp: THREE.Material; curb: THREE.Material }

/** 小さな旗の絵：紺の地に金の星と輪（文字なし） */
function bannerTex() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 384
  const g = c.getContext('2d')!
  const gr = g.createLinearGradient(0, 0, 0, 384)
  gr.addColorStop(0, '#1c2c55')
  gr.addColorStop(1, '#0f1a3a')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 384)
  g.strokeStyle = '#d9b560'
  g.lineWidth = 3
  g.strokeRect(8, 8, 112, 368)
  g.beginPath()
  g.arc(64, 130, 34, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.ellipse(64, 130, 48, 14, -0.4, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = '#d9b560'
  for (const [x, y, r] of [[64, 130, 7], [30, 60, 3], [98, 78, 2.5], [40, 210, 2.5], [92, 236, 3.5], [64, 290, 2.5], [28, 320, 2], [100, 330, 2.5]]) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 花だんに立つ、小さな紺の旗（黒い柱から下げる） */
function GardenBanners({ mats }: { mats: Mats }) {
  const spots = [towerAt(-0.33, 13.9), towerAt(0.56, 13.6), towerAt(0.26, 11.0)]
  return (
    <>
      {spots.map((p, i) => (
        <group key={i} position={[p.x, G.curb, p.z]} rotation-y={i === 0 ? 0.25 : -0.3}>
          <mesh position={[0, 1.35, 0]} material={mats.iron} castShadow>
            <cylinderGeometry args={[0.03, 0.035, 2.7, 8]} />
          </mesh>
          <mesh position={[0.3, 2.62, 0]} rotation-z={Math.PI / 2} material={mats.iron}>
            <cylinderGeometry args={[0.018, 0.018, 0.66, 6]} />
          </mesh>
          <mesh position={[0.33, 1.9, 0]} material={mats.banner} castShadow>
            <planeGeometry args={[0.5, 1.4]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

/** みがいた金属のむら（細い横すじ）。金や真鍮がプラスチックに見えないように */
function brushedTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  const rnd = rand(3)
  for (let i = 0; i < 900; i++) {
    const v = rnd() < 0.5 ? 255 : 90
    g.fillStyle = `rgba(${v},${v * 0.9},${v * 0.7},${0.03 + rnd() * 0.07})`
    g.fillRect(rnd() * 256 - 40, rnd() * 256, 30 + rnd() * 120, 1 + rnd() * 2)
  }
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(70,50,20,${0.05 + rnd() * 0.06})`
    g.beginPath()
    g.ellipse(rnd() * 256, rnd() * 256, 20 + rnd() * 40, 8 + rnd() * 18, rnd() * 3, 0, Math.PI * 2)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2, 2)
  return t
}

/** 渾天儀の輪の絵：金の地に、目もりの刻み（外の面をぐるりと 1 周） */
function bandTex() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 2048, 64)
  // ふちの細い線と、5 度・10 度ごとの目もり
  g.fillStyle = '#8a6a3c'
  g.fillRect(0, 5, 2048, 3)
  g.fillRect(0, 56, 2048, 3)
  for (let i = 0; i < 360; i++) {
    const x = (i / 360) * 2048
    const h = i % 10 === 0 ? 30 : i % 5 === 0 ? 20 : 11
    g.fillStyle = i % 10 === 0 ? '#6e5228' : '#9a7a44'
    g.fillRect(x, 10, i % 10 === 0 ? 3 : 2, h)
  }
  // みがきむら
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(120,90,40,${0.04 + Math.random() * 0.06})`
    g.fillRect(Math.random() * 2048, 0, 20 + Math.random() * 90, 64)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** 平たい帯の輪（軸は z。半径 r、帯の幅 w（軸の向き）、厚さ t（半径の向き））。角はくっきり */
function bandGeo(r: number, w: number, t: number, seg = 72) {
  const strip = (r0: number, y0: number, r1: number, y1: number) => new THREE.LatheGeometry([new THREE.Vector2(r0, y0), new THREE.Vector2(r1, y1)], seg)
  const parts = [strip(r + t / 2, -w / 2, r + t / 2, w / 2), strip(r - t / 2, w / 2, r - t / 2, -w / 2), strip(r + t / 2, w / 2, r - t / 2, w / 2), strip(r - t / 2, -w / 2, r + t / 2, -w / 2)]
  const g = mergeGeometries(parts)
  for (const x of parts) x.dispose()
  g.rotateX(Math.PI / 2)
  return g
}

/** 金色の渾天儀：石の台の上の、目もりを刻んだ帯の輪の組み合わせ（中の輪はゆっくり回る） */
function Armillary({ mats }: { mats: Mats }) {
  const spin = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.y += dt * 0.12
  })
  const p = GARDEN_ARMILLARY
  const R = 0.92
  const H = 0.85
  const geo = useMemo(() => {
    const ri = R - 0.1
    return {
      horizon: bandGeo(R + 0.1, 0.035, 0.17),
      meridian: bandGeo(R + 0.015, 0.06, 0.075),
      big: bandGeo(ri, 0.045, 0.055),
      ecl: bandGeo(ri - 0.002, 0.09, 0.03),
      small: bandGeo(ri * 0.915, 0.03, 0.035, 56),
      // 脚：ろくろで引いた形
      foot: new THREE.LatheGeometry(
        [[0, 0], [0.46, 0], [0.47, 0.035], [0.4, 0.06], [0.3, 0.075], [0.2, 0.11], [0.12, 0.17], [0.085, 0.25], [0.075, 0.33], [0.13, 0.385], [0.15, 0.42], [0.1, 0.46], [0.07, 0.52], [0.06, 0.58]].map(([x, y]) => new THREE.Vector2(x, y)),
        32,
      ),
    }
  }, [])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])
  const ring = (g: THREE.BufferGeometry, rot: [number, number, number], key: string, pos: [number, number, number] = [0, 0, 0]) => <mesh key={key} geometry={g} rotation={rot} position={pos} material={mats.band} castShadow />
  const ri = R - 0.1
  return (
    <group position={[p.x, 0, p.z]}>
      {/* 石の台（石づみと、上下の笠石） */}
      <mesh position={[0, 0.06, 0]} material={mats.cap} castShadow receiveShadow>
        <boxGeometry args={[1.72, 0.12, 1.72]} />
      </mesh>
      <mesh position={[0, H / 2 + 0.03, 0]} material={mats.curb} castShadow receiveShadow>
        <boxGeometry args={[1.5, H - 0.06, 1.5]} />
      </mesh>
      <mesh position={[0, H + 0.06, 0]} material={mats.cap} castShadow receiveShadow>
        <boxGeometry args={[1.7, 0.12, 1.7]} />
      </mesh>
      <group position={[0, H + 0.12, 0]}>
        <mesh geometry={geo.foot} material={mats.gold} castShadow />
        {/* 地平の輪を下から支える、半円の受け */}
        <mesh position={[0, 0.56 + R, 0]} rotation-z={Math.PI} material={mats.gold} castShadow>
          <torusGeometry args={[R + 0.05, 0.03, 10, 40, Math.PI]} />
        </mesh>
        <mesh position={[0, 0.56 + R, 0]} rotation={[0, Math.PI / 2, Math.PI]} material={mats.gold} castShadow>
          <torusGeometry args={[R + 0.05, 0.03, 10, 40, Math.PI]} />
        </mesh>
        <group position={[0, 0.56 + R, 0]}>
          {/* 地平の輪（広い平らな帯。動かない）と子午線の輪 */}
          {ring(geo.horizon, [Math.PI / 2, 0, 0], 'horizon')}
          {ring(geo.meridian, [0, 0, 0], 'meridian')}
          {/* 中の輪（天の赤道・黄道・回帰線）は、かたむいた軸のまわりを回る */}
          <group rotation-z={0.5}>
            <group ref={spin}>
              {ring(geo.big, [Math.PI / 2, 0, 0], 'equator')}
              {ring(geo.ecl, [Math.PI / 2 - 0.41, 0, 0], 'ecliptic')}
              {ring(geo.big, [0, Math.PI / 2, 0], 'colure')}
              {ring(geo.big, [0, 0, 0], 'colure2')}
              {ring(geo.small, [Math.PI / 2, 0, 0], 'tropic1', [0, ri * 0.4, 0])}
              {ring(geo.small, [Math.PI / 2, 0, 0], 'tropic2', [0, -ri * 0.4, 0])}
            </group>
            {/* 軸と、まん中の地球 */}
            <mesh material={mats.gold}>
              <cylinderGeometry args={[0.018, 0.018, R * 2 + 0.34, 8]} />
            </mesh>
            {[1, -1].map((sg) => (
              <mesh key={sg} position={[0, sg * (R + 0.17), 0]} material={mats.gold}>
                <sphereGeometry args={[0.045, 12, 8]} />
              </mesh>
            ))}
            <mesh material={mats.bronze}>
              <sphereGeometry args={[0.14, 24, 16]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

/** 日時計：石の柱の上の、青銅の文字盤と三角の針（北を向き、緯度の角度で立つ） */
function Sundial({ mats }: { mats: Mats }) {
  const gnomon = useMemo(() => {
    const s = new THREE.Shape()
    const L = 0.46
    const lat = (28.5 * Math.PI) / 180
    s.moveTo(0, 0)
    s.lineTo(L, 0)
    s.lineTo(0, Math.tan(lat) * L)
    s.lineTo(0, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false })
    // 針は南（+z）から北（-z）へ高くなる
    g.translate(-L / 2, 0, -0.009)
    g.rotateY(Math.PI / 2)
    return g
  }, [])
  useEffect(() => () => gnomon.dispose(), [gnomon])
  const p = GARDEN_SUNDIAL
  return (
    <group position={[p.x, G.curb, p.z]}>
      <mesh position={[0, 0.06, 0]} material={mats.cap} castShadow receiveShadow>
        <boxGeometry args={[0.8, 0.12, 0.8]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={mats.cap} castShadow>
        <cylinderGeometry args={[0.15, 0.2, 0.76, 16]} />
      </mesh>
      <mesh position={[0, 0.91, 0]} material={mats.cap} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.3, 0.08, 24]} />
      </mesh>
      <mesh position={[0, 0.965, 0]} material={mats.bronze} castShadow receiveShadow>
        <cylinderGeometry args={[0.31, 0.31, 0.03, 40]} />
      </mesh>
      <mesh position={[0, 0.982, 0]} rotation-x={-Math.PI / 2} material={mats.dial} receiveShadow>
        <circleGeometry args={[0.3, 40]} />
      </mesh>
      <mesh geometry={gnomon} position={[0, 0.98, 0]} rotation-y={Math.PI} material={mats.bronze} castShadow />
    </group>
  )
}

/** 古い望遠鏡：石の台の上の、木の三脚と真鍮の長い筒（ガラスの屋根の空を向く） */
function OldScope({ mats }: { mats: Mats }) {
  const p = GARDEN_SCOPE
  const H = 0.62
  return (
    <group position={[p.x, 0, p.z]} rotation-y={2.3} scale={1.4}>
      <mesh position={[0, 0.04, 0]} material={mats.cap} castShadow receiveShadow>
        <boxGeometry args={[1.2, 0.08, 1.2]} />
      </mesh>
      <mesh position={[0, H / 2, 0]} material={mats.curb} castShadow receiveShadow>
        <boxGeometry args={[1.05, H, 1.05]} />
      </mesh>
      <mesh position={[0, H + 0.04, 0]} material={mats.cap} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.08, 1.18]} />
      </mesh>
      <group position={[0, H + 0.08, 0]}>
        {[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3 + 0.3
          return (
            <mesh key={i} position={[Math.cos(a) * 0.22, 0.55, Math.sin(a) * 0.22]} rotation={[Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36]} material={mats.wood} castShadow>
              <cylinderGeometry args={[0.022, 0.032, 1.18, 8]} />
            </mesh>
          )
        })}
        <mesh position={[0, 1.12, 0]} material={mats.brass} castShadow>
          <cylinderGeometry args={[0.06, 0.08, 0.1, 12]} />
        </mesh>
        {/* 筒：35 度上を向く */}
        <group position={[0, 1.24, 0]} rotation-x={-0.62}>
          <mesh position={[0, 0, -0.35]} rotation-x={Math.PI / 2} material={mats.brass} castShadow>
            <cylinderGeometry args={[0.085, 0.065, 1.9, 20]} />
          </mesh>
          {[-1.25, -0.5, 0.3].map((z) => (
            <mesh key={z} position={[0, 0, z]} rotation-x={Math.PI / 2} material={mats.bronze}>
              <cylinderGeometry args={[0.095, 0.095, 0.05, 20]} />
            </mesh>
          ))}
          {/* 先のつば・のぞき口・小さなファインダー */}
          <mesh position={[0, 0, -1.33]} rotation-x={Math.PI / 2} material={mats.brass}>
            <cylinderGeometry args={[0.1, 0.09, 0.12, 20]} />
          </mesh>
          <mesh position={[0, 0, 0.66]} rotation-x={Math.PI / 2} material={mats.bronze}>
            <cylinderGeometry args={[0.03, 0.045, 0.16, 12]} />
          </mesh>
          <mesh position={[0, 0.13, -0.2]} rotation-x={Math.PI / 2} material={mats.brass}>
            <cylinderGeometry args={[0.022, 0.022, 0.42, 10]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/** 公園のベンチ：木の板と、鋳物の脚 */
function Bench({ x, z, yaw, mats }: { x: number; z: number; yaw: number; mats: Mats }) {
  return (
    <group position={[x, 0.12, z]} rotation-y={yaw}>
      {[-0.2, -0.1, 0, 0.1, 0.2].map((dz) => (
        <mesh key={dz} position={[0, 0.45, dz]} material={mats.slat} castShadow receiveShadow>
          <boxGeometry args={[1.8, 0.04, 0.085]} />
        </mesh>
      ))}
      {[0.58, 0.7, 0.82].map((y, i) => (
        <mesh key={y} position={[0, y, 0.285 + i * 0.022]} rotation-x={-0.18} material={mats.slat} castShadow>
          <boxGeometry args={[1.8, 0.095, 0.032]} />
        </mesh>
      ))}
      {[-0.82, 0.82].map((bx) => (
        <group key={bx} position={[bx, 0, 0]}>
          <mesh position={[0, 0.22, -0.18]} material={mats.iron} castShadow>
            <boxGeometry args={[0.06, 0.44, 0.06]} />
          </mesh>
          <mesh position={[0, 0.45, 0.24]} rotation-x={-0.18} material={mats.iron} castShadow>
            <boxGeometry args={[0.06, 0.9, 0.06]} />
          </mesh>
          <mesh position={[0, 0.43, 0.02]} material={mats.iron}>
            <boxGeometry args={[0.06, 0.05, 0.5]} />
          </mesh>
          {/* ひじかけ */}
          <mesh position={[0, 0.64, -0.02]} material={mats.iron} castShadow>
            <boxGeometry args={[0.07, 0.05, 0.48]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 足もとの灯り（黒い柱の上の、暖かい色の灯り。光は出さず、光って見えるだけ） */
function Bollards({ mats, glow }: { mats: Mats; glow: THREE.Texture }) {
  const list = GARDEN_BOLLARDS
  const { post, head, cap } = useMemo(() => {
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length)
      const m = new THREE.Matrix4()
      list.forEach((p, i) => im.setMatrixAt(i, m.makeTranslation(p.x, y, p.z)))
      im.castShadow = true
      return im
    }
    return {
      post: mk(new THREE.CylinderGeometry(0.095, 0.1, 0.56, 16), mats.iron, 0.39),
      head: mk(new THREE.CylinderGeometry(0.088, 0.088, 0.24, 16), mats.lamp, 0.79),
      cap: mk(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 16), mats.iron, 0.93),
    }
  }, [list, mats])
  useEffect(() => () => [post, head, cap].forEach((im) => (im.geometry.dispose(), im.dispose())), [post, head, cap])
  return (
    <group>
      <primitive object={post} />
      <primitive object={head} />
      <primitive object={cap} />
      {list.map((p, i) => (
        <sprite key={i} position={[p.x, 0.79, p.z]} scale={0.95}>
          <spriteMaterial map={glow} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </group>
  )
}

/** アジサイの小花 1 つの絵：白い 4 枚の花びら（まわりは透明） */
function floretTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.4
    const [x, y] = [64 + Math.cos(a) * 27, 64 + Math.sin(a) * 27]
    const gr = g.createRadialGradient(64, 64, 4, x, y, 40)
    gr.addColorStop(0, '#d5dcf2')
    gr.addColorStop(0.45, '#ffffff')
    gr.addColorStop(1, '#eef1ff')
    g.fillStyle = gr
    g.beginPath()
    g.ellipse(x, y, 33, 28, a, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = '#b9c486'
  g.beginPath()
  g.arc(64, 64, 6, 0, Math.PI * 2)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** アジサイの花の玉 1 つ（半径 1）：小花の板を、玉の表面に外向きにならべる。法線は玉の外向き（やわらかい影に） */
function hydrangeaHead(rnd: () => number, n = 44) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const v = new THREE.Vector3()
  const t1 = new THREE.Vector3()
  const t2 = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    // 玉の上 3/4 に、まんべんなく
    const y = 1 - (i + 0.5) / n * 1.55
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const ph = i * 2.39996 + rnd() * 0.3
    v.set(Math.cos(ph) * rr, y, Math.sin(ph) * rr)
    t1.set(-v.z, 0, v.x)
    if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0)
    t1.normalize()
    t2.crossVectors(v, t1).normalize()
    const roll = rnd() * 6.3
    const sz = 0.3 + rnd() * 0.1
    const rad = 0.88 + rnd() * 0.2
    const base = pos.length / 3
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = (cx * Math.cos(roll) - cy * Math.sin(roll)) * sz
      const z = (cx * Math.sin(roll) + cy * Math.cos(roll)) * sz
      pos.push(v.x * rad + t1.x * x + t2.x * z, v.y * rad + t1.y * x + t2.y * z, v.z * rad + t1.z * x + t2.z * z)
      nor.push(v.x, v.y, v.z)
      uv.push((cx + 1) / 2, (cy + 1) / 2)
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** ラベンダー風の 1 株：細い緑の茎の先に、紫の穂（頂点の色） */
function lavenderClump(rnd: () => number) {
  const parts: THREE.BufferGeometry[] = []
  const paint = (g: THREE.BufferGeometry, col: string, col2 = col) => {
    const c1 = new THREE.Color(col)
    const c2 = new THREE.Color(col2)
    const pos = g.attributes.position
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    const arr = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) - min.y) / Math.max(0.001, max.y - min.y)
      arr.set([c1.r + (c2.r - c1.r) * t, c1.g + (c2.g - c1.g) * t, c1.b + (c2.b - c1.b) * t], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  }
  const purples = ['#6f52c8', '#8263dc', '#6248b8', '#8f72e2', '#5a5fd0']
  // 花の穂：細い茎の先に、小さなつぶを重ねた細長い穂
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.3
    const d = rnd() * 0.16
    const lean = 0.06 + rnd() * 0.3
    const h = 0.28 + rnd() * 0.24
    const stem = paint(new THREE.CylinderGeometry(0.004, 0.007, h, 4), '#4c7a3c', '#7fa25c')
    stem.translate(0, h / 2, 0)
    const col = purples[i % purples.length]
    const bits: THREE.BufferGeometry[] = [stem]
    const n = 5
    for (let k = 0; k < n; k++) {
      const rr = 0.017 * (1 - (k / n) * 0.55)
      const bead = paint(new THREE.OctahedronGeometry(rr, 0), col, k > 2 ? '#b9a6f4' : '#9a82ea')
      bead.scale(1, 1.5, 1)
      bead.rotateY(k * 1.3)
      bead.translate(0, h + 0.012 + k * 0.034, 0)
      bits.push(bead)
    }
    for (const g of bits) {
      g.rotateZ(-lean)
      g.rotateY(a)
      g.translate(Math.cos(a) * d, 0, -Math.sin(a) * d)
      parts.push(g)
    }
  }
  // 根もとの細い葉（緑の細い板を放射状に）
  for (let i = 0; i < 22; i++) {
    const a = rnd() * 6.3
    const len = 0.16 + rnd() * 0.14
    const leaf = paint(new THREE.ConeGeometry(0.012, len, 3), '#3f6a38', '#8fae6c')
    leaf.translate(0, len / 2, 0)
    leaf.rotateZ(-(0.35 + rnd() * 0.75))
    leaf.rotateY(a)
    leaf.translate(Math.cos(a) * 0.03, 0, -Math.sin(a) * 0.03)
    parts.push(leaf)
  }
  const out = mergeGeometries(parts.map((g) => g.toNonIndexed()))
  for (const g of parts) g.dispose()
  return out
}

/** 植物：鉢植え（大 2 種）と、花だんの花（3 種）。館に入ったら読む */
type KitName = 'pot1' | 'pot1_leaves' | 'pot2' | 'pot2_leaves' | 'peri_a' | 'peri_b' | 'peri_c' | 'gaz_a' | 'gaz_b' | 'urs_a' | 'urs_b' | 'clay' | 'calathea_a' | 'anthurium_a' | 'fern_a' | 'arrow' | 'rock_a' | 'rock_b'
function Plants({ small }: { small: boolean }) {
  const inside = useEarthTown((s) => s.inside)
  const [go, setGo] = useState(false)
  useFrame(() => {
    if (!go && inside && Math.hypot(earthWalker.x - T.x, earthWalker.z - T.z) < 60) setGo(true)
  })
  const group = useRef<THREE.Group>(null)
  useEffect(() => {
    if (!go) return
    let dead = false
    const made: THREE.InstancedMesh[] = []
    void Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')])
      .then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        const texLoader = new THREE.TextureLoader()
        const leafTex = (name: string) =>
          texLoader.loadAsync(`${BASE}textures/forest/${name}${small ? '.half' : ''}.webp`).then((t) => {
            t.flipY = false
            t.colorSpace = THREE.SRGBColorSpace
            t.anisotropy = 4
            return t
          })
        const [gltf, forest, leavesA, leavesB, props] = await Promise.all([loader.loadAsync(`${BASE}models/garden-kit.glb`), loader.loadAsync(`${BASE}models/forest-kit.glb`), leafTex('leavesA'), leafTex('leavesB'), leafTex('props')])
        if (dead) return (leavesA.dispose(), leavesB.dispose(), props.dispose())
        // 森の部品（カラテア・アンスリウム・シダ・矢じりの葉）：画像は別のファイル。根元が暗い頂点の色つき
        const forestMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8, envMapIntensity: INDOOR_ENV })
        const fMats = { leavesA: forestMat(leavesA), leavesB: forestMat(leavesB), props: new THREE.MeshStandardMaterial({ map: props, vertexColors: true, roughness: 0.95, color: '#d9d2c6', envMapIntensity: INDOOR_ENV }) }
        // 形は量子化されている（大きさは部品の変換に入っている）ので、ふつうの数に戻して変換を焼きこむ
        const parts = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material }>()
        const take = (root: THREE.Object3D, keep: (name: string) => boolean, mat?: (m: THREE.Mesh) => THREE.Material) => {
          root.updateMatrixWorld(true)
          root.traverse((o) => {
            const m = o as THREE.Mesh
            const name = m.name || m.parent?.name || ''
            if (!m.isMesh || !keep(name)) return
            const geo = new THREE.BufferGeometry()
            for (const an of ['position', 'normal', 'uv', 'color'] as const) {
              const at = m.geometry.attributes[an] as THREE.BufferAttribute | undefined
              if (!at) continue
              const size = an === 'color' ? 3 : at.itemSize
              const arr = new Float32Array(at.count * size)
              const get = [at.getX, at.getY, at.getZ].map((f) => f.bind(at))
              for (let i = 0; i < at.count; i++) for (let k = 0; k < size; k++) arr[i * size + k] = get[k](i)
              geo.setAttribute(an, new THREE.BufferAttribute(arr, size))
            }
            geo.setIndex(m.geometry.index)
            geo.applyMatrix4(m.matrixWorld)
            parts.set(name, { geometry: geo, material: mat ? mat(m) : (m.material as THREE.Material) })
          })
        }
        take(gltf.scene, () => true)
        const FOREST = ['calathea_a', 'anthurium_a', 'fern_a', 'arrow', 'rock_a', 'rock_b']
        take(forest.scene, (n) => FOREST.includes(n), (m) => fMats[((m.material as THREE.Material).name as keyof typeof fMats) in fMats ? ((m.material as THREE.Material).name as keyof typeof fMats) : 'leavesA'])
        // 使わない森の部品と、元の形は捨てる
        for (const root of [gltf.scene, forest.scene])
          root.traverse((o) => {
            const m = o as THREE.Mesh
            if (m.isMesh) m.geometry.dispose()
          })
        forest.scene.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) (m.material as THREE.Material).dispose()
        })
        const find = (n: KitName) => parts.get(n) ?? [...parts.entries()].find(([k]) => k.startsWith(n))?.[1]
        // 置く所：[部品, x, z, 大きさ, 向き]
        const spots = new Map<KitName, [number, number, number, number, number][]>()
        const add = (n: KitName, x: number, z: number, s: number, yaw: number, dy = 0) => spots.set(n, [...(spots.get(n) ?? []), [x, z, s, yaw, dy]])
        const r = rand(31)
        // 鉢植え：大きな鉢（植木の鉢 1）と、矢じりの葉の鉢（2）
        for (const p of GARDEN_POTS) {
          const yaw = r() * 6.3
          const [pot, leaves, s] = p.kind === 0 ? (['pot1', 'pot1_leaves', 1.2] as const) : (['pot2', 'pot2_leaves', 1.35] as const)
          add(pot, p.x, p.z, s, yaw)
          add(leaves, p.x, p.z, s, yaw)
        }
        // 花だんの茂み：奥（外側）に、鉢植えの葉の株をそのまま植える（鉢は使わない）
        const leafLift = (n: KitName) => {
          const g = find(n)?.geometry
          if (!g) return 0
          g.computeBoundingBox()
          return g.boundingBox!.min.y
        }
        const avoidBush = [...GARDEN_TREES.map((t) => ({ ...t, r: 0.45 })), { ...GARDEN_SUNDIAL, r: 0.95 }, { ...GARDEN_SCOPE, r: 1.05 }, { ...GARDEN_ARMILLARY, r: 1.35 }]
        // 奥の列：大きな葉の株（鉢植えの葉、森のアンスリウム・矢じりの葉）。手前の列：カラテアとシダ
        const rows: { at: (b: (typeof G.beds)[number]) => number; step: number; kinds: KitName[]; sc: [number, number] }[] = [
          { at: (b) => b.r1 - 0.7, step: small ? 1.6 : 0.95, kinds: ['pot2_leaves', 'anthurium_a', 'arrow', 'pot1_leaves', 'anthurium_a', 'arrow'], sc: [1.5, 2.1] },
          { at: (b) => (b.r0 + b.r1) / 2, step: small ? 2.4 : 1.3, kinds: ['calathea_a', 'fern_a', 'calathea_a', 'arrow'], sc: [1.7, 2.3] },
          // 広い花だん（前庭）は、もう 1 列
          { at: (b) => (b.r1 - b.r0 > 3 ? b.r0 + 1.0 : 0), step: small ? 2.4 : 1.4, kinds: ['calathea_a', 'fern_a', 'anthurium_a'], sc: [1.5, 2.0] },
        ]
        for (const row of rows)
          for (const b of G.beds) {
            const rb = row.at(b)
            if (!rb) continue
            const n = Math.max(1, Math.round(((b.a1 - b.a0) * rb) / row.step))
            for (let i = 0; i < n; i++) {
              const a = b.a0 + ((b.a1 - b.a0) * (i + 0.2 + r() * 0.6)) / n
              const p = towerAt(a, rb + (r() - 0.5) * 0.35)
              if (avoidBush.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r)) continue
              const kind = row.kinds[Math.floor(r() * row.kinds.length)]
              const sc = (row.sc[0] + (row.sc[1] - row.sc[0]) * r()) * (kind.startsWith('pot') ? 0.8 : 1)
              const lift = kind.startsWith('pot') ? leafLift(kind) : 0
              add(kind, p.x, p.z, sc, r() * 6.3, -lift * sc - 0.06)
            }
          }
        // 花だんの花：縁の内側に、すきまを空けて（木・台のまわりはよける）
        const avoid = [...GARDEN_TREES.map((t) => ({ ...t, r: 0.7 })), { ...GARDEN_SUNDIAL, r: 0.65 }, { ...GARDEN_SCOPE, r: 0.85 }, { ...GARDEN_ARMILLARY, r: 1.2 }]
        const placed: [number, number][] = []
        const want = small ? 130 : 520
        const gap = small ? 0.48 : 0.26
        for (let k = 0; k < want * 12 && placed.length < want; k++) {
          const { r0, r1, a0, a1 } = G.beds[Math.floor(r() * G.beds.length * 0.999)]
          // 広い花だんほど多く（広さで選び直す）
          if (r() > ((a1 - a0) * (r1 * r1 - r0 * r0)) / 2 / 34) continue
          const a = a0 + (a1 - a0) * r()
          const rr = r0 + 0.35 + (r1 - r0 - 0.7) * r()
          const p = towerAt(a, rr)
          if (!inGardenBed(p.x, p.z, -0.3)) continue
          if (avoid.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r)) continue
          if (placed.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < gap)) continue
          placed.push([p.x, p.z])
          // 手前（塔の側と外側のふち）は低い花、奥はツルニチニチソウ
          const edge = Math.min(rr - r0, r1 - rr) < 0.55
          const pick = r()
          const n: KitName = edge ? (pick < 0.5 ? 'gaz_a' : pick < 0.8 ? 'gaz_b' : 'urs_a') : pick < 0.4 ? 'peri_a' : pick < 0.7 ? 'peri_b' : pick < 0.85 ? 'urs_b' : 'peri_c'
          add(n, p.x, p.z, (n.startsWith('peri') ? 3.0 : 3.2) * (0.85 + r() * 0.35), r() * 6.3)
        }
        // 石：花だんの手前のふちに
        for (const b of G.beds) {
          const n = Math.max(1, Math.round(((b.a1 - b.a0) * b.r0) / 3.2))
          for (let i = 0; i < n; i++) {
            const front = b.r1 - b.r0 > 3 ? (i % 2 ? b.r1 - 0.55 : b.r0 + 0.55) : b.r0 + 0.5
            const p = towerAt(b.a0 + (b.a1 - b.a0) * (0.12 + 0.76 * r()), front)
            if (avoid.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r)) continue
            add(r() < 0.5 ? 'rock_a' : 'rock_b', p.x, p.z, 0.2 + r() * 0.16, r() * 6.3, -0.05)
          }
        }
        const m = new THREE.Matrix4()
        const q = new THREE.Quaternion()
        const up = new THREE.Vector3(0, 1, 0)
        // アジサイ風の白い花の玉と、ラベンダー風の紫の穂（イメージ画像の白と紫のかたまり）
        {
          const headTex = floretTex()
          const headMat = new THREE.MeshStandardMaterial({ map: headTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: INDOOR_ENV * 1.8 })
          const heads: [number, number, number, number, THREE.Color][] = []
          const clumps: [number, number, number, number][] = []
          const tints = ['#ffffff', '#ffffff', '#f4f6ff', '#eef1ff', '#f7efff', '#e4e8ff']
          const nb = small ? 12 : 38
          const nl = small ? 14 : 60
          const spotIn = (edge: boolean) => {
            for (let k = 0; k < 60; k++) {
              const b = G.beds[Math.floor(r() * G.beds.length * 0.999)]
              if (r() > ((b.a1 - b.a0) * (b.r1 * b.r1 - b.r0 * b.r0)) / 2 / 34) continue
              const w = b.r1 - b.r0
              const rr = edge ? (r() < 0.5 ? b.r0 + 0.45 + r() * 0.25 : b.r1 - 0.45 - r() * 0.25) : b.r0 + 0.8 + (w - 1.6) * r()
              const p = towerAt(b.a0 + (b.a1 - b.a0) * (0.06 + 0.88 * r()), rr)
              if (!inGardenBed(p.x, p.z, -0.3)) continue
              if (avoid.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r)) continue
              return p
            }
            return null
          }
          for (let i = 0; i < nb; i++) {
            const p = spotIn(false)
            if (!p) continue
            // 緑の株の上に、花の玉を 6〜9 こ
            add('arrow', p.x, p.z, 1.5 + r() * 0.4, r() * 6.3, -0.1)
            const tint = new THREE.Color(tints[Math.floor(r() * tints.length)])
            const n = 6 + Math.floor(r() * 4)
            for (let k = 0; k < n; k++) {
              const a = r() * 6.3
              const d = 0.12 + r() * 0.42
              heads.push([p.x + Math.cos(a) * d, G.curb + 0.5 + r() * 0.3 - d * 0.35, p.z + Math.sin(a) * d, 0.15 + r() * 0.07, tint])
            }
          }
          for (let i = 0; i < nl; i++) {
            const p = spotIn(true)
            if (p) clumps.push([p.x, p.z, 0.65 + r() * 0.35, r() * 6.3])
          }
          const headGeo = hydrangeaHead(rand(9), small ? 26 : 44)
          const hm = new THREE.InstancedMesh(headGeo, headMat, heads.length)
          // 花の玉の芯（小花のすきまから見える、うすい緑）
          const coreGeo = new THREE.IcosahedronGeometry(0.8, 1)
          const core = new THREE.InstancedMesh(coreGeo, new THREE.MeshStandardMaterial({ color: '#c9d6b4', roughness: 0.9, envMapIntensity: INDOOR_ENV * 1.4 }), heads.length)
          heads.forEach(([x, y, z, sc, tint], i) => {
            m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7)), new THREE.Vector3(sc, sc * 0.85, sc))
            hm.setMatrixAt(i, m)
            hm.setColorAt(i, tint)
            core.setMatrixAt(i, m)
          })
          core.computeBoundingSphere()
          made.push(core)
          group.current?.add(core)
          if (hm.instanceColor) hm.instanceColor.needsUpdate = true
          const clumpGeo = lavenderClump(rand(77))
          const cm = new THREE.InstancedMesh(clumpGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: INDOOR_ENV * 1.3 }), clumps.length)
          clumps.forEach(([x, z, sc, yaw], i) => {
            m.compose(new THREE.Vector3(x, G.curb, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(sc, sc, sc))
            cm.setMatrixAt(i, m)
          })
          for (const im of [hm, cm]) {
            im.receiveShadow = true
            im.computeBoundingSphere()
            made.push(im)
            group.current?.add(im)
          }
        }
        for (const [n, list] of spots) {
          const src = find(n)
          if (!src) continue
          const mat = src.material as THREE.MeshStandardMaterial
          mat.envMapIntensity = INDOOR_ENV
          const im = new THREE.InstancedMesh(src.geometry, mat, list.length)
          list.forEach(([x, z, s, yaw, dy], i) => {
            const bed = inGardenBed(x, z) ? G.curb : 0.11
            m.compose(new THREE.Vector3(x, bed + dy, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(s, s, s))
            im.setMatrixAt(i, m)
          })
          im.castShadow = (n.startsWith('pot') && !n.endsWith('leaves')) || n.startsWith('rock')
          im.receiveShadow = true
          im.computeBoundingSphere()
          made.push(im)
          group.current?.add(im)
        }
      })
      .catch((e) => console.error('[earth] garden plants failed', e))
    return () => {
      dead = true
      for (const im of made) {
        im.removeFromParent()
        im.geometry.dispose()
        const mt = im.material as THREE.MeshStandardMaterial
        mt.map?.dispose()
        mt.dispose()
        im.dispose()
      }
    }
  }, [go, small])
  return <group ref={group} />
}
