import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { shipSpec } from '../../data/ships'
import { ARRIVE, DEPART, earthNow, useEarthTown, type FutureShipId } from '../../state/earthTown'
import { ShipModel } from '../ship/ShipModel'
import { VariantModel } from '../ship/VariantModel'
import { radialGlowTexture } from '../radialGlow'
import { Fit } from './EarthFuture'
import { LAUNCH_PAD, START } from './townLayout'
import { signTexture } from './earthSigns'
import { ui } from '../../i18n'

const START_X = START.street.x

// 旅立ちの場面（段階 3、2026-12-05）：未来のコーナーでえらんだ船が、町から見える発射台（6 km 先）に本物の大きさで立ち、
// 秒読みのあと、ゆっくり浮かんで空へ上がる。カメラは通りの端から（近所の子が見送る）→ 望遠で発射台 → また広く。
// カメラと近所の子は EarthActors が departCam / departKid で動かす。

/** カメラを置く所：通りの端（発射台の方向に、博物館も木もかからない所。光線で確かめた） */
export const DEPART_CAM = new THREE.Vector3(-3.4, 1.65, 40.5)
const toPad = new THREE.Vector3(LAUNCH_PAD.x - DEPART_CAM.x, 0, LAUNCH_PAD.z - DEPART_CAM.z).normalize()
const right = new THREE.Vector3(-toPad.z, 0, toPad.x)
/** 見送る近所の子の立つ所（カメラの前、少し右） */
export const DEPART_KID = DEPART_CAM.clone().addScaledVector(toPad, 6.5).addScaledVector(right, 1.9).setY(0)
export const DEPART_KID_YAW = Math.atan2(-toPad.x, -toPad.z)

/** 点火からの高さ（m）：はじめはそっと、だんだん速く */
export const departHeight = (t: number) => {
  const k = Math.max(0, t - DEPART.up)
  return 6 * k * k + 1.2 * k * k * k
}

/** 場面の今の値（カメラ・音が読む） */
export const departView = { ship: new THREE.Vector3(LAUNCH_PAD.x, 60, LAUNCH_PAD.z), rumble: 0, len: 600 }

/** 旅立ち（up）・おかえり（down）の場面の何秒目か（出ていなければ null） */
export function sceneT(): { mode: 'up' | 'down'; t: number } | null {
  const s = useEarthTown.getState()
  if (s.depart) return { mode: 'up', t: earthNow() - s.depart }
  if (s.arrive) return { mode: 'down', t: earthNow() - s.arrive }
  return null
}
/** 旅立ちの場面の何秒目か（出ていなければ -1） */
export const departT = () => {
  const at = useEarthTown.getState().depart
  return at ? earthNow() - at : -1
}
/** おかえり：降りてくる高さ（着く時刻に 0。終わりはそっと） */
export const arriveHeight = (t: number) => {
  const k = Math.max(0, ARRIVE.land - t)
  return 5 * k * k + 1.1 * k * k * k
}
/** 広いカットか（町と、見送り・出むかえの子が入る） */
const wideCut = (mode: 'up' | 'down', t: number) => (mode === 'up' ? t < 3.4 || t >= 13.5 : t >= ARRIVE.wide)
const cutAt = (mode: 'up' | 'down', t: number) => (mode === 'up' ? Math.abs(t - 3.4) < 0.05 || Math.abs(t - 13.5) < 0.05 : Math.abs(t - ARRIVE.wide) < 0.05)

/** 望遠：船が画面の横はばの 3 分の 1 ほどになるように（小さい船ほど、強い望遠） */
function teleFov() {
  const d = Math.hypot(LAUNCH_PAD.x - DEPART_CAM.x, LAUNCH_PAD.z - DEPART_CAM.z)
  const h = 2 * Math.atan((1.5 * departView.len) / d) * (180 / Math.PI)
  return Math.min(16, Math.max(3.5, h / 1.78))
}
/** 画角（度）：旅立ちは、はじめ広く → 望遠 → 広く。おかえりは、望遠 → 広く */
export function departFov(mode: 'up' | 'down', t: number) {
  if (mode === 'up') return t < 3.4 ? 50 : t < 13.5 ? teleFov() : 46
  return t < ARRIVE.wide ? teleFov() : 50
}

const look = new THREE.Vector3()
let lookInit = false
/** カメラ：通りの端から、発射台の船を見る（カットの切りかわりで、すぐ向く） */
export function departCam(cam: THREE.PerspectiveCamera, mode: 'up' | 'down', t: number, dt: number) {
  cam.position.copy(DEPART_CAM)
  const want = departView.ship
  const cut = t < 0.1 || cutAt(mode, t)
  if (!lookInit || cut) {
    look.copy(want)
    lookInit = true
  } else look.lerp(want, Math.min(1, dt * 3))
  // 広いカットでは、少し下（町と子）も入れる
  const wide = wideCut(mode, t)
  cam.lookAt(look.x, wide ? look.y * 0.55 : look.y, look.z)
  if (departView.rumble > 0) {
    const k = departView.rumble * 0.03
    cam.position.x += (Math.random() - 0.5) * k
    cam.position.y += (Math.random() - 0.5) * k
  }
}
export const resetDepartCam = () => (lookInit = false)

function DepartShip({ id, at, mode }: { id: FutureShipId; at: number; mode: 'up' | 'down' }) {
  const g = useRef<THREE.Group>(null)
  const glow = useRef<THREE.Sprite>(null)
  const dust = useRef<THREE.Sprite>(null)
  const spec = shipSpec(id)
  const len = spec.lengthM
  const tex = useMemo(() => radialGlowTexture([[0, 1, 0.95, 0.85, 1], [0.35, 0.75, 0.85, 1, 0.45], [1, 0.4, 0.55, 1, 0]]), [])
  const dustTex = useMemo(() => radialGlowTexture([[0, 0.92, 0.9, 0.86, 0.8], [0.6, 0.85, 0.84, 0.82, 0.3], [1, 0.8, 0.8, 0.8, 0]]), [])
  // 船を、カメラから見て横向きに（いちばん形がわかる）
  const yaw = Math.atan2(toPad.x, toPad.z) + Math.PI / 2
  // 6 km 先でも船の形がわかるように、船には霧をかけない（楽しさを先に。2026-12-05）
  const noFog = useRef(false)
  useFrame(() => {
    const grp0 = g.current
    if (grp0 && !noFog.current) {
      let n = 0
      grp0.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
        if (!m) return
        for (const x of Array.isArray(m) ? m : [m]) if ('fog' in x && (x as THREE.MeshStandardMaterial).fog) {
          ;(x as THREE.MeshStandardMaterial).fog = false
          x.needsUpdate = true
          n++
        }
      })
      if (n > 4) noFog.current = true
    }
    const t = earthNow() - at
    const h = mode === 'up' ? departHeight(t) : arriveHeight(t)
    const grp = g.current
    if (!grp) return
    // 上がるにつれて、船首を少し上へ
    const tilt = mode === 'up' ? Math.min(0.5, Math.max(0, (t - DEPART.up - 3) * 0.08)) : Math.min(0.35, h / 3000)
    grp.position.set(LAUNCH_PAD.x, 1 + h, LAUNCH_PAD.z)
    grp.rotation.set(0, yaw, 0)
    grp.rotateZ(tilt)
    departView.len = len
    departView.ship.set(LAUNCH_PAD.x, 1 + h + len * 0.12, LAUNCH_PAD.z)
    // 光：旅立ちは点火から強く。おかえりは降りるあいだ強く、着いたら弱く
    const lit = mode === 'up' ? (t < DEPART.ignite ? 0.18 : Math.min(1, 0.18 + (t - DEPART.ignite) * 0.6)) : t < ARRIVE.land ? 0.85 : Math.max(0.15, 0.85 - (t - ARRIVE.land) * 0.5)
    if (glow.current) {
      glow.current.scale.setScalar(len * (0.55 + lit * 0.9))
      ;(glow.current.material as THREE.SpriteMaterial).opacity = lit
    }
    // 地面のけむり：点火で広がり、船が上がるとうすれる
    if (dust.current) {
      const k = mode === 'up' ? (t < DEPART.ignite ? 0 : Math.min(1, (t - DEPART.ignite) / 3)) : Math.max(0, Math.min(1, 1 - h / 900)) * Math.max(0, 1 - Math.max(0, t - ARRIVE.land - 1) / 3)
      dust.current.position.set(LAUNCH_PAD.x, 20 + k * 60, LAUNCH_PAD.z)
      dust.current.scale.set(len * (0.6 + k * 2.2), len * (0.25 + k * 0.6), 1)
      ;(dust.current.material as THREE.SpriteMaterial).opacity = k * Math.max(0, 1 - h / 1500) * 0.85
    }
    // 町のごう音（光より少しおくれて）
    if (mode === 'up') {
      const ts = t - DEPART.ignite - 1.2
      departView.rumble = ts < 0 ? 0 : Math.min(1, ts / 1.5) * Math.max(0, 1 - Math.max(0, t - DEPART.out + 1.5) / 1.5) * (1 / (1 + h / 4000))
    } else departView.rumble = t < 1.5 || t > ARRIVE.land + 1 ? 0 : 0.5 / (1 + h / 2000)
  })
  return (
    <>
      <group ref={g}>
        <Fit len={len}>{id === 'sv01' ? <ShipModel floods={false} env={false} /> : <VariantModel spec={spec} floods={false} env={false} />}</Fit>
        <sprite ref={glow} position={[0, -len * 0.02, 0]}>
          <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0} fog={false} />
        </sprite>
      </group>
      <sprite ref={dust}>
        <spriteMaterial map={dustTex} transparent depthWrite={false} opacity={0} />
      </sprite>
    </>
  )
}

/** 旅立ち・おかえりの場面の船（場面のあいだだけ読む） */
export function EarthDeparture() {
  const id = useEarthTown((s) => s.departShip)
  const depart = useEarthTown((s) => s.depart)
  const arrive = useEarthTown((s) => s.arrive)
  const at = depart || arrive
  if (!id || !at) {
    departView.rumble = 0
    return null
  }
  return (
    <Suspense fallback={null}>
      <DepartShip key={depart ? 'up' : 'down'} id={id} at={at} mode={depart ? 'up' : 'down'} />
    </Suspense>
  )
}

/** 宇宙から帰ってきたとき、通りの端にわたす「WELCOME HOME」の幕（帰ってきた人が最初に見る所） */
export function WelcomeHome() {
  const home = useEarthTown((s) => s.homeAt > 0)
  const tex = useMemo(() => {
    if (!home) return null
    const w = ui().earthTown.world
    return signTexture(
      [
        { text: w.welcomeHome, size: 120, color: '#fff4dc', track: 0.18 },
        { text: w.welcomeHomeSub, size: 40, color: '#ffd796', track: 0.24 },
      ],
      1024,
      256,
      '#a3322a',
      '#fff4dc',
      { serif: true, frame: '#e9c77a' },
    )
  }, [home])
  if (!home || !tex) return null
  const x = START_X
  const z = 25
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 4.3, 0]} castShadow>
        <planeGeometry args={[8.4, 2.1]} />
        <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.85} />
      </mesh>
      {[-4.35, 4.35].map((px) => (
        <mesh key={px} position={[px, 2.7, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.08, 5.4, 10]} />
          <meshStandardMaterial color="#e8e2d4" roughness={0.6} metalness={0.2} />
        </mesh>
      ))}
    </group>
  )
}
