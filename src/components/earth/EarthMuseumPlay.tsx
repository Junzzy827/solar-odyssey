import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { EXHIBITS, earthGoal, earthNow, useEarthTown, type ExhibitId } from '../../state/earthTown'
import { ui } from '../../i18n'
import { CASE, DIORAMA, ISS_LINE, ORBITER, ROCKETS, archY, caseSpot, goalAt, groundAt } from './townLayout'
import { INDOOR_ENV, indoor, museumModels } from './EarthHangar'
import { lowMemory } from '../../state/quality'
import { setLegs, useCraft } from '../moonMission/craft'
import { signTexture } from './earthSigns'

// 地球の町 第 2 段：さわれる展示（段を切りはなす・荷物室のとびらを開ける・部屋を光らせる）、
// きみの展示ケース（持ち帰った物がならぶ）、行き先の印、やりとげた機体に立つ旗。

const base = import.meta.env.BASE_URL
const ORBITER_URL = `${base}models/shuttle-orbiter.glb`
/** NASA 3D Resources の写真の絵つきオービター（発射の場面と同じファイル）。外板だけ使う */
const STACK_URL = `${base}models/shuttle-stack.glb`
/** 自作の模型の外板（NASA の外板に置きかえる所） */
const OWN_SKIN = /^(nose|mid_skin|aft_body|wing_|fin|rudder|body_flap|elevon_|oms_pod_|oms_[lr]$|ssme_|sill_)/
/** NASA のモデルの座標（機首 +y、背中 −x、左 −z）→ 自作の模型の座標（機首 −z、背中 +y、左 −x） */
const NASA_TO_OWN = new THREE.Matrix4().set(0, 0, 1, 0, -1, 0, 0, -7.21, 0, -1, 0, 31.0, 0, 0, 0, 1)

const ease = (cur: number, to: number, dt: number, k = 4) => cur + (to - cur) * (1 - Math.exp(-k * dt))

/** さわる回数 → いまの段階（0 = もとの形） */
export const TOUCH_STEPS = { apollo17: 2, shuttle: 2, iss: 5 } as const
export const touchStep = (id: keyof typeof TOUCH_STEPS, n: number) => n % TOUCH_STEPS[id]

/** 展示の説明板（前に立つ所のそば、低い台に斜めに） */
function ExhibitPlate({ id, x, z, yaw }: { id: ExhibitId; x: number; z: number; yaw: number }) {
  const tex = useMemo(() => {
    const t = ui().earthTown.world.exhibit[id]
    return signTexture([{ text: t.title, size: 76, track: 0.06, gap: 0.5 }, { text: t.year, size: 38, color: '#5b5040', track: 0.03 }], 1024, 256, '#f4efe4', '#24211d', { serif: true, align: 'left', pad: 56, ruleAfter: 0, ruleColor: '#b4532a', grain: 0.5 })
  }, [id])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group position={[x, 0, z]} rotation-y={yaw}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.1, 1.0, 0.1]} />
        <meshStandardMaterial color="#3a3d42" />
      </mesh>
      <mesh position={[0, 1.1, 0.04]} rotation-x={-0.55}>
        <boxGeometry args={[2.3, 0.6, 0.04]} />
        <meshStandardMaterial color="#3a3d42" />
      </mesh>
      <mesh position={[0, 1.12, 0.075]} rotation-x={-0.55}>
        <planeGeometry args={[2.2, 0.55]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ---- スペースシャトル：実物大のオービター。ケネディ宇宙センターのアトランティスと同じく、
// 43.21 度かたむけて宙に浮かべ、荷物室のとびらを開けた姿（高い通路から荷物室をのぞきこめる）。
// さわると、ロボットアーム（長さ 15 m）が持ち上がる ----
const DOOR_OPEN = THREE.MathUtils.degToRad(165)
const ORBITER_TILT = THREE.MathUtils.degToRad(43.21)
/** いちばん低い所（翼の先）の床からの高さ（本物：2.3 m） */
const ORBITER_LOW = 2.4
/**
 * 腹の黒い耐熱タイル（HRSI、1 枚 約 15 cm 角）。NASA の絵は腹が一色の黒なので、形の座標から目地と 1 枚ずつの色むら・
 * 大きなすすけを描く。本物の腹は真っ黒ではなく、すすけた炭の色で、タイルごとに少しずつ色がちがう
 */
function bellyTiles(m: THREE.MeshStandardMaterial) {
  m.map = null
  m.color.set('#ffffff')
  m.roughness = 0.85
  m.metalness = 0
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTile;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTile;\nfloat tHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // NASA の座標：y が機首の向き、z が翼の向き。腹は +x を向く
        vec2 tp = vTile.yz / 0.152;
        vec2 cell = floor(tp);
        vec2 f = fract(tp);
        float h = tHash(cell);
        // 遠くでタイルが画面の 1 点より小さくなると模様がちらつくので、目地と色むらを消していく
        float tAa = clamp(1.6 - length(fwidth(tp)) * 3.0, 0.0, 1.0);
        float grout = (1.0 - smoothstep(0.0, 0.05, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)))) * tAa;
        h = mix(0.5, h, tAa);
        // 大きなすすけ（大気圏に入るときの熱の流れにそって、前から後ろへのびる）
        float soot = 0.5 + 0.5 * sin(vTile.y * 0.35 + sin(vTile.z * 0.8) * 1.6) * sin(vTile.z * 0.55 + 0.7);
        vec3 tile = vec3(0.085, 0.085, 0.09) * (0.72 + 0.6 * h) * (0.8 + 0.4 * soot);
        // ところどころ、取りかえた新しいタイル（少し明るい）
        tile = mix(tile, vec3(0.16, 0.16, 0.165), step(0.985, h));
        diffuseColor.rgb = mix(tile, vec3(0.2, 0.2, 0.2), grout * 0.55);`,
      )
  }
  m.customProgramCacheKey = () => 'belly-tiles'
  m.needsUpdate = true
}

function OrbiterModel() {
  const g = useGLTF(ORBITER_URL)
  const nasa = useGLTF(STACK_URL)
  const { obj, arm } = useMemo(() => {
    const o = indoor(g.scene.clone(true))
    // 外板は NASA の写真の絵つきのもの。荷物室の中・扉・アームは自作のまま（扉を開けて見せるため）
    const hide: THREE.Object3D[] = []
    o.traverse((c) => {
      if (OWN_SKIN.test(c.name) && !OWN_SKIN.test(c.parent?.name ?? '')) hide.push(c)
    })
    hide.forEach((c) => c.removeFromParent())
    const skin = new THREE.Group()
    skin.matrixAutoUpdate = false
    skin.matrix.copy(NASA_TO_OWN)
    for (const name of ['Orbiter', 'SSME_1', 'SSME_2', 'SSME_3', 'OMS_L', 'OMS_R']) {
      const n = nasa.scene.getObjectByName(name)
      if (n) skin.add(n.clone(true))
    }
    o.add(indoor(skin))
    skin.traverse((c) => {
      const m = c as THREE.Mesh
      if (!m.isMesh) return
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      mats.forEach((mm) => {
        if (/^belly/.test(mm.name)) bellyTiles(mm as THREE.MeshStandardMaterial)
      })
    })
    o.traverse((c) => {
      // 素材が 2 つある扉は「組＋中の形」になる。組だけを回す（components/shuttle/ShuttleWorld.tsx と同じ）
      if (c.name.startsWith('door_') && !c.parent?.name.startsWith('door_')) c.rotation.z = (c.name.includes('port') ? 1 : -1) * DOOR_OPEN
    })
    // ロボットアーム：付け根（左の荷物室のふち、前より）を軸に回す
    let arm: THREE.Group | null = null
    const rms = o.getObjectByName('rms_yaw')
    if (rms) {
      o.updateMatrixWorld(true)
      arm = new THREE.Group()
      arm.position.set(-2.45, 2.25, 1.2)
      o.add(arm)
      arm.updateMatrixWorld(true)
      arm.attach(rms)
    }
    // 機首を入口（+z）へ向け、荷物室を西（高い通路のほう）へ向けてかたむける
    const roll = new THREE.Group()
    roll.rotation.z = -ORBITER_TILT
    o.position.z = -9.3
    roll.add(o)
    const yaw = new THREE.Group()
    yaw.rotation.y = Math.PI
    yaw.add(roll)
    yaw.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(yaw)
    const c = box.getCenter(new THREE.Vector3())
    const w = new THREE.Group()
    yaw.position.set(-c.x, ORBITER_LOW - box.min.y, -c.z)
    w.add(yaw)
    return { obj: w, arm }
  }, [g])
  const k = useRef(0)
  useFrame((_, dt) => {
    const up = touchStep('shuttle', useEarthTown.getState().touch.shuttle) === 1
    k.current = ease(k.current, up ? 1 : 0, dt, 1.2)
    if (arm) {
      arm.rotation.x = -0.55 * k.current
      arm.rotation.y = -0.35 * k.current
    }
  })
  return <primitive object={obj} />
}

export function OrbiterExhibit() {
  const heroShown = useEarthTown(museumModels)
  const r = ORBITER.rail
  return (
    <group>
      {heroShown && (
        <Suspense fallback={null}>
          <group position={[ORBITER.x, 0, ORBITER.z]}>
            <OrbiterModel />
          </group>
        </Suspense>
      )}
      {/* 支え（下から 3 本の太い鉄の柱。本物も、下から支えている） */}
      {[
        [ORBITER.x + 1.5, ORBITER.z - 9, 6.5],
        [ORBITER.x + 1.5, ORBITER.z + 6, 6.5],
        [ORBITER.x + 4.5, ORBITER.z - 1.5, 5.5],
      ].map(([x, z, h], i) => (
        <mesh key={i} position={[x, h / 2, z]}>
          <cylinderGeometry args={[0.3, 0.4, h, 14]} />
          <meshStandardMaterial color="#3a3e44" metalness={0.5} roughness={0.45} envMapIntensity={INDOOR_ENV} />
        </mesh>
      ))}
      {/* 下からのあかり（床に置いた投光器）：黒い腹のタイルが見えるように */}
      <pointLight position={[ORBITER.x + 2, 1.0, ORBITER.z]} intensity={70} distance={18} decay={1.5} color="#ffe9cc" />
      {/* ガラスのさく（低い） */}
      <GlassRail x0={r.x0} x1={r.x1} z0={r.z0} z1={r.z1} />
      <ExhibitPlate id="shuttle" x={ORBITER.x + 3.4} z={r.z1 + 0.8} yaw={0} />
    </group>
  )
}

function GlassRail({ x0, x1, z0, z1 }: { x0: number; x1: number; z0: number; z1: number }) {
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9fb8c6', metalness: 0.6, roughness: 0.08, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }), [])
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.8, roughness: 0.3 }), [])
  const sides: [number, number, number, number][] = [
    [(x0 + x1) / 2, z0, x1 - x0, 0],
    [(x0 + x1) / 2, z1, x1 - x0, 0],
    [x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
    [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
  ]
  return (
    <group>
      {sides.map(([x, z, len, yaw], i) => (
        <group key={i} position={[x, 0, z]} rotation-y={yaw}>
          <mesh position={[0, 0.62, 0]} material={glass}>
            <planeGeometry args={[len, 1.0]} />
          </mesh>
          <mesh position={[0, 1.13, 0]} rotation-z={Math.PI / 2} material={steel}>
            <cylinderGeometry args={[0.035, 0.035, len, 8]} />
          </mesh>
          <mesh position={[0, 0.12, 0]} rotation-z={Math.PI / 2} material={steel}>
            <cylinderGeometry args={[0.03, 0.03, len, 6]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ---- アポロ17号：月面のジオラマに立つ着陸船（ケネディ宇宙センターの LM-9 と同じ見せ方）と、
// 上に吊った司令船・機械船。さわると、着陸船の上の段が飛び立つ（下の段は発射台として月に残る） ----
function moonGroundTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#8e8a84'
  g.fillRect(0, 0, 512, 512)
  let seed = 5
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 5000; i++) {
    const v = 90 + rnd() * 80
    g.fillStyle = `rgba(${v},${v - 3},${v - 7},0.35)`
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2)
  }
  // 小さなくぼみ（クレーター）と、足あと
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 512
    const y = rnd() * 512
    const r = 4 + rnd() * 18
    g.strokeStyle = 'rgba(60,58,55,0.45)'
    g.lineWidth = 2
    g.beginPath()
    g.arc(x, y, r, 0.3, 3.6)
    g.stroke()
    g.strokeStyle = 'rgba(200,196,188,0.35)'
    g.beginPath()
    g.arc(x, y, r, 3.6, 6.6)
    g.stroke()
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(70,68,64,0.4)'
    const t = i / 40
    g.fillRect(250 + Math.sin(t * 6) * 60 + (i % 2) * 6, 260 + t * 200, 5, 9)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const LRV_URL = `${base}models/lrv.glb`

/** 月面車 LRV（アポロ 17 号も使った。全長 3.1 m）。月着陸船のそば、見る人のほうへ向けて */
function MuseumLrv() {
  const { scene } = useGLTF(LRV_URL)
  const obj = useMemo(() => indoor(scene.clone(true), 0.4), [scene])
  return <primitive object={obj} position={[-1.2, DIORAMA.h, -3.9]} rotation-y={1.15} />
}

/** でこぼこの岩（正二十面体の頂点を、まとまった向きにずらす。サイコロに見えないように） */
function rockGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const a = Math.sin(seed * 12.9898) * 43758.5453
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = Math.sin(v.x * 2.1 + a) * Math.sin(v.y * 2.7 + a * 0.7) * Math.sin(v.z * 1.9 + a * 1.3)
    v.multiplyScalar(0.82 + n * 0.3)
    v.y *= 0.62
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function ApolloModels() {
  const craft = useCraft()
  const ascent = useMemo(() => craft.lm.getObjectByName('LMAscent') ?? null, [craft])
  const y0 = useMemo(() => ascent?.position.y ?? 0, [ascent])
  useMemo(() => {
    setLegs(craft, 1)
    indoor(craft.lm, 0.4)
    indoor(craft.csm, 0.4)
  }, [craft])
  const k = useRef(0)
  useFrame((_, dt) => {
    const up = touchStep('apollo17', useEarthTown.getState().touch.apollo17) === 1
    k.current = ease(k.current, up ? 1 : 0, dt, 1.1)
    if (ascent) ascent.position.y = y0 + 3.2 * k.current
  })
  return (
    <group>
      <primitive object={craft.lm} position={[0, DIORAMA.h, 0]} rotation-y={-2.3} />
      {/* 司令船・機械船：ジオラマの上、通路の高さより上に、月をまわる向きで */}
      <group position={[-5.5, 12.5, 4]} rotation={[0, 0.5, Math.PI / 2 - 0.12]}>
        <primitive object={craft.csm} position={[0, 4.6, 0]} />
      </group>
    </group>
  )
}

export function ApolloExhibit() {
  const heroShown = useEarthTown(museumModels)
  const ground = useMemo(() => moonGroundTexture(), [])
  const rockGeos = useMemo(() => [1, 2, 3, 4, 5].map(rockGeometry), [])
  useEffect(() => () => ground.dispose(), [ground])
  const rocks = useMemo(() => {
    const out: [number, number, number, number][] = []
    let s = 17
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 18; i++) {
      const a = rnd() * Math.PI * 2
      const r = 2.5 + rnd() * (DIORAMA.r - 3)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const size = 0.08 + rnd() * 0.3
      const ang = rnd() * 3
      // 月面車の下には置かない
      if (Math.hypot(x + 1.2, z + 3.9) < 2.4) continue
      out.push([x, z, size, ang])
    }
    return out
  }, [])
  return (
    <group position={[DIORAMA.x, 0, DIORAMA.z]}>
      {/* ジオラマの台（低い黒いふち）と月の地面 */}
      <mesh position={[0, DIORAMA.h / 2, 0]}>
        <cylinderGeometry args={[DIORAMA.r + 0.2, DIORAMA.r + 0.25, DIORAMA.h, 56]} />
        <meshStandardMaterial color="#1e2024" roughness={0.6} envMapIntensity={INDOOR_ENV} />
      </mesh>
      <mesh position={[0, DIORAMA.h + 0.01, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[DIORAMA.r, 56]} />
        <meshStandardMaterial map={ground} color="#d6d2ca" roughness={1} envMapIntensity={0.25} />
      </mesh>
      {rocks.map(([x, z, r, a], i) => (
        <mesh key={i} geometry={rockGeos[i % rockGeos.length]} position={[x, DIORAMA.h + r * 0.25, z]} rotation-y={a} scale={r}>
          <meshStandardMaterial color="#77736c" roughness={1} envMapIntensity={0.25} />
        </mesh>
      ))}
      {/* ジオラマの上のスポットライトの光（月の昼の、強い一方からの光） */}
      <pointLight position={[-6, 9, 3]} intensity={120} distance={22} decay={1.4} color="#fff7ea" />
      {heroShown && (
        <Suspense fallback={null}>
          <ApolloModels />
          {!lowMemory() && <MuseumLrv />}
        </Suspense>
      )}
      <ExhibitPlate id="apollo17" x={-DIORAMA.r - 0.9} z={2.6} yaw={-Math.PI / 2} />
    </group>
  )
}

// ---- ISS：実物大のモジュールの列（ズヴェズダ・ザーリャ・ユニティ・デスティニー・ハーモニー）を天井から。
// 外側は、白い宇宙ごみよけの板。さわるたびに、1 つずつ照らして説明する ----
type Mod = { name: string; len: number; d: number; tint: string; glow?: number }
/** 太陽電池の翼を立てる角度（水平から） */
const ARRAY_UP = THREE.MathUtils.degToRad(63)
const MODS: Mod[] = [
  { name: 'zvezda', len: 13.1, d: 4.15, tint: '#eceae6', glow: 2 },
  { name: 'zarya', len: 12.6, d: 4.1, tint: '#eceae6', glow: 4 },
  { name: 'unity', len: 5.5, d: 4.57, tint: '#eceae6' },
  { name: 'destiny', len: 8.5, d: 4.27, tint: '#eceae6', glow: 1 },
  { name: 'harmony', len: 7.2, d: 4.4, tint: '#eceae6', glow: 3 },
]
/**
 * モジュールの外側（1 枚 = まわり 4 m × 長さ 4 m）：宇宙ごみよけの板（バンパー）が、大きさの少しちがう四角で並ぶ。
 * 板は白い布張りで、ふちが少し沈み、1 枚ずつ色がちがう（新しい白〜日に焼けたクリーム色）。
 * 長さの向きに黄色い手すり（船外活動でつかまる）が、短い足で板から浮いて通る
 */
function panelTexture() {
  const S = 512
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#b9bab8'
  g.fillRect(0, 0, S, S)
  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  // 長さの向きに 5 段。段ごとに、まわりの向きの分け方を変える
  const rows = [0, 0.22, 0.41, 0.6, 0.8, 1].map((v) => v * S)
  for (let r = 0; r < 5; r++) {
    const y0 = rows[r]
    const y1 = rows[r + 1]
    const n = 3 + Math.floor(rnd() * 3)
    let x = 0
    for (let k = 0; k < n; k++) {
      const w = k === n - 1 ? S - x : (S / n) * (0.8 + rnd() * 0.4)
      const warm = rnd()
      const v = 222 + rnd() * 18
      const base = `rgb(${v},${v - warm * 6},${v - warm * 16})`
      // 布張りのふくらみ：まん中が明るく、ふちが沈む
      const grd = g.createRadialGradient(x + w / 2, (y0 + y1) / 2, 4, x + w / 2, (y0 + y1) / 2, Math.max(w, y1 - y0) * 0.7)
      grd.addColorStop(0, base)
      grd.addColorStop(1, `rgb(${v - 12},${v - 13 - warm * 6},${v - 15 - warm * 16})`)
      g.fillStyle = grd
      g.fillRect(x + 1.5, y0 + 1.5, w - 3, y1 - y0 - 3)
      // 縫い目（布の継ぎ）とボルト
      g.fillStyle = 'rgba(90,90,90,0.18)'
      g.fillRect(x + 2, (y0 + y1) / 2, w - 4, 1)
      g.fillStyle = 'rgba(70,70,70,0.45)'
      for (const [bx, by] of [
        [x + 7, y0 + 7],
        [x + w - 9, y0 + 7],
        [x + 7, y1 - 9],
        [x + w - 9, y1 - 9],
      ])
        g.fillRect(bx, by, 2.5, 2.5)
      // ところどころ、小さな汚れ・こすれ
      if (rnd() < 0.35) {
        g.fillStyle = `rgba(120,110,90,${0.05 + rnd() * 0.08})`
        g.beginPath()
        g.ellipse(x + rnd() * w, y0 + rnd() * (y1 - y0), 6 + rnd() * 18, 3 + rnd() * 8, rnd() * 3, 0, 7)
        g.fill()
      }
      x += w
    }
  }
  // 黄色い手すり（長さの向き）。影・足
  const hx = S * 0.31
  g.fillStyle = 'rgba(30,30,30,0.28)'
  g.fillRect(hx + 4, 0, 6, S)
  g.fillStyle = '#d6a43e'
  g.fillRect(hx, 0, 6, S)
  g.fillStyle = '#f0c766'
  g.fillRect(hx + 1, 0, 2, S)
  g.fillStyle = '#9c7428'
  for (let y = 24; y < S; y += 128) g.fillRect(hx - 3, y, 12, 8)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function IssExhibit() {
  const L = ISS_LINE
  const panel = useMemo(() => panelTexture(), [])
  useEffect(() => () => panel.dispose(), [panel])
  const mats = useMemo(
    () =>
      MODS.map((md) => {
        const t = panel.clone()
        t.repeat.set(Math.round((Math.PI * md.d) / 4), Math.max(1, Math.round(md.len / 4)))
        t.needsUpdate = true
        return new THREE.MeshStandardMaterial({ map: t, color: md.tint, roughness: 0.7, metalness: 0.05, envMapIntensity: 0.4, emissive: '#ffcf8a', emissiveIntensity: 0 })
      }),
    [panel],
  )
  const ring = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.7, roughness: 0.35, envMapIntensity: 0.4 }), [])
  const solar = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b3b63', metalness: 0.5, roughness: 0.3, envMapIntensity: 0.5, emissive: '#0b1430' }), [])
  const spot = useRef<THREE.PointLight>(null)
  const layout = useMemo(() => {
    let x = L.x0
    return MODS.map((md) => {
      const c = x + md.len / 2
      x += md.len
      return { ...md, c }
    })
  }, [L])
  useFrame((_, dt) => {
    const step = touchStep('iss', useEarthTown.getState().touch.iss)
    layout.forEach((md, i) => {
      const on = md.glow === step
      mats[i].emissiveIntensity = ease(mats[i].emissiveIntensity, on ? 0.35 + 0.12 * Math.sin(earthNow() * 4) : 0, dt, 5)
    })
    const lit = layout.find((md) => md.glow === step)
    if (spot.current) {
      spot.current.intensity = ease(spot.current.intensity, lit ? 160 : 0, dt, 5)
      if (lit) spot.current.position.set(lit.c, L.y - 5, L.z + 5)
    }
  })
  const zv = layout[0]
  return (
    <group>
      <group position={[0, L.y, L.z]}>
        {layout.map((md, i) => (
          <group key={md.name} position={[md.c, 0, 0]}>
            <mesh rotation-z={Math.PI / 2} material={mats[i]}>
              <cylinderGeometry args={[md.d / 2, md.d / 2, md.len - 0.5, 28, 1]} />
            </mesh>
            {/* つなぎ目の輪 */}
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * (md.len / 2 - 0.25), 0, 0]} rotation-z={Math.PI / 2} material={ring}>
                <cylinderGeometry args={[md.d / 2 - 0.5, md.d / 2 - 0.2, 0.5, 24, 1]} />
              </mesh>
            ))}
            {/* 吊りワイヤ */}
            {[-md.len / 3, md.len / 3].map((dx) => (
              <mesh key={dx} position={[dx, (archY(md.c + dx) - 1.6 - L.y + md.d / 2) / 2, 0]}>
                <cylinderGeometry args={[0.012, 0.012, Math.max(0.1, archY(md.c + dx) - 1.6 - L.y - md.d / 2), 4]} />
                <meshBasicMaterial color="#505458" />
              </mesh>
            ))}
          </group>
        ))}
        {/* ズヴェズダの太陽電池の翼（南北に 2 枚）。館の中では、奥の壁に当たらないように V の字に立てて吊る */}
        {[-1, 1].map((s) => (
          <group key={s} position={[zv.c - 3, 0, s * (zv.d / 2)]} rotation-x={s * -ARRAY_UP}>
            <mesh position={[0, 0, s * 5.9]} material={solar}>
              <boxGeometry args={[3.3, 0.05, 10.6]} />
            </mesh>
            <mesh position={[0, 0, s * 0.3]} rotation-x={Math.PI / 2} material={ring}>
              <cylinderGeometry args={[0.08, 0.08, 0.8, 6]} />
            </mesh>
          </group>
        ))}
      </group>
      <pointLight ref={spot} position={[0, L.y - 5, L.z + 5]} intensity={0} distance={18} decay={1.4} color="#ffe7c2" />
      <ExhibitPlate id="iss" x={(L.x0 + L.x1) / 2 + 3} z={L.z + 3.4} yaw={0} />
    </group>
  )
}

// ---- きみの展示ケース ------------------------------------------------------------------

/** ハッブルの写真（うずまき銀河の絵。実際の写真ではない） */
function galaxyTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#05060f'
  g.fillRect(0, 0, 256, 256)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`
    g.fillRect(rnd() * 256, rnd() * 256, 1.2, 1.2)
  }
  for (let arm = 0; arm < 2; arm++)
    for (let i = 0; i < 520; i++) {
      const t = i / 520
      const a = arm * Math.PI + t * 7.2
      const r = 8 + t * 104 + (rnd() - 0.5) * 16
      const x = 128 + Math.cos(a) * r
      const y = 128 + Math.sin(a) * r * 0.62
      g.fillStyle = `hsla(${200 + rnd() * 70 - t * 40},80%,${62 + rnd() * 25}%,${0.5 - t * 0.3})`
      g.beginPath()
      g.arc(x, y, 1 + rnd() * 2.6 * (1 - t * 0.5), 0, 7)
      g.fill()
    }
  for (let i = 0; i < 160; i++) {
    const a = rnd() * 7
    const r = rnd() * rnd() * 22
    g.fillStyle = `rgba(255,${225 + rnd() * 30},${170 + rnd() * 60},0.55)`
    g.beginPath()
    g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.62, 1.5 + rnd() * 2.5, 0, 7)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function questionTexture() {
  return signTexture([{ text: '?', size: 120, color: '#8d97a8' }], 256, 256, '#232b3a', '#8d97a8', { serif: true })
}

/** 持ち帰った物：月の石・ハッブルの写真・宇宙食 */
function CaseItem({ i, have }: { i: number; have: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const galaxy = useMemo(() => (i === 1 ? galaxyTexture() : null), [i])
  const q = useMemo(() => questionTexture(), [])
  const rock = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(0.3, 1)
    const p = geo.attributes.position
    for (let k = 0; k < p.count; k++) {
      const n = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(k) * 9.1 + p.getY(k) * 5.3 + p.getZ(k) * 7.7))
      p.setXYZ(k, p.getX(k) * n, p.getY(k) * n * 0.8, p.getZ(k) * n)
    }
    geo.computeVertexNormals()
    return geo
  }, [])
  useEffect(() => () => (galaxy?.dispose(), q.dispose(), rock.dispose()), [galaxy, q, rock])
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = have ? earthNow() * 0.5 : 0
  })
  if (!have)
    return (
      <mesh position={[0, 1.75, 0]}>
        <planeGeometry args={[0.7, 0.7]} />
        <meshBasicMaterial map={q} transparent opacity={0.75} toneMapped={false} />
      </mesh>
    )
  return (
    <group ref={ref} position={[0, 1.7, 0]}>
      {i === 0 && (
        <mesh geometry={rock} castShadow>
          <meshStandardMaterial color="#8b8780" roughness={0.95} flatShading />
        </mesh>
      )}
      {i === 1 && (
        <group>
          <mesh>
            <boxGeometry args={[0.86, 0.86, 0.04]} />
            <meshStandardMaterial color="#2b2118" roughness={0.6} />
          </mesh>
          {[0.025, -0.025].map((z) => (
            <mesh key={z} position={[0, 0, z]} rotation-y={z < 0 ? Math.PI : 0}>
              <planeGeometry args={[0.74, 0.74]} />
              <meshBasicMaterial map={galaxy} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}
      {i === 2 && (
        <group rotation-z={0.25}>
          <mesh castShadow>
            <boxGeometry args={[0.5, 0.62, 0.1]} />
            <meshStandardMaterial color="#cfd3d8" metalness={0.85} roughness={0.28} />
          </mesh>
          {[0.052, -0.052].map((z) => (
            <mesh key={z} position={[0, -0.04, z]}>
              <boxGeometry args={[0.36, 0.26, 0.004]} />
              <meshStandardMaterial color="#e2733a" roughness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.36, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.1, 10]} />
            <meshStandardMaterial color="#f1f1f1" roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  )
}

export function DisplayCase() {
  const stamps = useEarthTown((s) => s.stamps)
  const fresh = useEarthTown((s) => EXHIBITS.filter((id) => s.stamps[id]).length > s.caseSeen)
  const sign = useMemo(() => signTexture([{ text: ui().earthTown.world.caseTitle, size: 84, color: '#e8dcc0', track: 0.24 }], 1024, 200, '#1c2638', '#e8dcc0', { serif: true, frame: '#c9a25a' }), [])
  const tags = useMemo(() => EXHIBITS.map((id) => signTexture([{ text: ui().earthTown.world.caseItem[id], size: 54, track: 0.04 }], 512, 128, '#f4efe4', '#24211d', { serif: true })), [])
  useEffect(() => () => (sign.dispose(), tags.forEach((t) => t.dispose())), [sign, tags])
  const glow = useRef<THREE.PointLight>(null)
  useFrame(() => {
    if (glow.current) glow.current.intensity = fresh ? 14 + 8 * Math.sin(earthNow() * 4) : 6
  })
  return (
    <group>
      {/* 壁の看板 */}
      <mesh position={[CASE.x, 4.6, CASE.z - 2.1]}>
        <planeGeometry args={[7.2, 1.4]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      <pointLight ref={glow} position={[CASE.x, 3.6, CASE.z + 0.6]} distance={9} decay={1.5} color="#ffe6b8" />
      {EXHIBITS.map((id, i) => {
        const p = caseSpot(i)
        const have = !!stamps[id]
        return (
          <group key={id} position={[p.x, 0, p.z]}>
            {/* 台 */}
            <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.1, 1.2, 1.1]} />
              <meshStandardMaterial color="#3d4350" roughness={0.6} />
            </mesh>
            {/* ガラスのおおい */}
            <mesh position={[0, 1.8, 0]}>
              <boxGeometry args={[1.0, 1.2, 1.0]} />
              <meshStandardMaterial color="#bfe4ff" transparent opacity={0.13} roughness={0.05} metalness={0.2} depthWrite={false} />
            </mesh>
            {/* 名札 */}
            <mesh position={[0, 0.78, 0.56]}>
              <planeGeometry args={[0.92, 0.23]} />
              <meshBasicMaterial map={tags[i]} toneMapped={false} color={have ? '#ffffff' : '#8d8d8d'} />
            </mesh>
            <CaseItem i={i} have={have} />
          </group>
        )
      })}
    </group>
  )
}

// ---- 行き先の印（地面に、光の輪が静かに広がって消える。宙に浮くひし形はやめた） ---------------

export function GoalMarker() {
  const ref = useRef<THREE.Group>(null)
  const rings = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  const scales = useRef<(THREE.Mesh | null)[]>([])
  useFrame(() => {
    const s = useEarthTown.getState()
    const goal = s.talk !== null || s.card || s.celebrate || s.gift ? null : earthGoal(s)
    const g = ref.current
    if (!g) return
    g.visible = !!goal
    if (!goal) return
    const at = goalAt(goal)
    const big = goal === 'garden' ? 2.4 : 1
    g.position.set(at.x, groundAt(at.x, at.z) + 0.03, at.z)
    g.scale.setScalar(big)
    const t = earthNow()
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.45 + i * 0.5) % 1
      scales.current[i]?.scale.setScalar(0.5 + k * 1.1)
      const m = rings.current[i]
      if (m) m.opacity = 0.55 * (1 - k) * Math.min(1, k * 6)
    }
  })
  return (
    <group ref={ref} visible={false}>
      {/* まん中の小さな点 */}
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.16, 24]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0.85} toneMapped={false} depthWrite={false} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} ref={(m) => (scales.current[i] = m)}>
          <ringGeometry args={[0.82, 0.9, 48]} />
          <meshBasicMaterial ref={(m) => (rings.current[i] = m)} color="#ffd9a0" transparent opacity={0} toneMapped={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

// ---- やりとげた機体に立つ旗（ロケットの庭） ---------------------------------------------------

const FLAG_AT = { apollo17: 'saturn', shuttle: 'shuttle' } as const
export function StampFlags() {
  const stamps = useEarthTown((s) => s.stamps)
  const cloth = useRef<(THREE.Mesh | null)[]>([])
  useFrame(() => {
    const t = earthNow()
    cloth.current.forEach((m, i) => m && (m.rotation.y = Math.sin(t * 1.7 + i) * 0.25))
  })
  return (
    <group>
      {(Object.keys(FLAG_AT) as (keyof typeof FLAG_AT)[]).map((id, i) => {
        if (!stamps[id]) return null
        const k = ROCKETS.find((r) => r.id === FLAG_AT[id])!
        return (
          <group key={id} position={[k.x + k.r + 3, 0, k.z + k.r + 5]}>
            <mesh position={[0, 4, 0]} castShadow>
              <cylinderGeometry args={[0.07, 0.09, 8, 8]} />
              <meshStandardMaterial color="#e9e9e9" metalness={0.4} roughness={0.4} />
            </mesh>
            <group position={[0, 7.1, 0]} ref={(m) => (cloth.current[i] = m as unknown as THREE.Mesh)}>
              <mesh position={[1.1, 0, 0]}>
                <planeGeometry args={[2.2, 1.4]} />
                <meshStandardMaterial color={id === 'apollo17' ? '#f2b84b' : '#4aa3e0'} side={THREE.DoubleSide} roughness={0.8} />
              </mesh>
              {/* 星の印 */}
              {[0.01, -0.01].map((z) => (
                <mesh key={z} position={[1.1, 0, z]} rotation-y={z < 0 ? Math.PI : 0}>
                  <circleGeometry args={[0.42, 5]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
              ))}
            </group>
          </group>
        )
      })}
    </group>
  )
}

