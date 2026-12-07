import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { ARRIVE, DEPART, SHOW_TITLE, earthNow, useEarthTown } from '../../state/earthTown'
import { radialGlowTexture } from '../radialGlow'
import { launch, scheduleLaunch } from './earthLaunch'
import { LAUNCH_PAD, START } from './townLayout'
import { signTexture } from './earthSigns'
import { ui } from '../../i18n'

const START_X = START.street.x

// 旅立ちの場面（段階 3、2026-12-05 作り直し）：大きな宇宙船は地上から飛ばない（junji「ソーラーボイジャーが地上から飛び立つのはおかしい」）。
// 町の発射台（6 km 先）の再使用ロケットに乗って軌道へ上がり、軌道で待つ船に乗りかえる。はじめに町で見上げたのと同じロケットに、こんどは自分が乗る。
// おかえりは、カプセルがパラシュートで、発射台の手前の野原に降りてくる。
// カメラは通りの端から（近所の子が見送る）→ 望遠で発射台 → また広く。カメラと近所の子は EarthActors が departCam / DEPART_KID で動かす。

/** カメラを置く所：通りの端（発射台の方向に、博物館も木もかからない所。光線で確かめた） */
export const DEPART_CAM = new THREE.Vector3(-3.4, 1.65, 40.5)
const toPad = new THREE.Vector3(LAUNCH_PAD.x - DEPART_CAM.x, 0, LAUNCH_PAD.z - DEPART_CAM.z).normalize()
const right = new THREE.Vector3(-toPad.z, 0, toPad.x)
/** 見送る近所の子の立つ所（カメラの前、少し右） */
export const DEPART_KID = DEPART_CAM.clone().addScaledVector(toPad, 6.5).addScaledVector(right, 1.9).setY(0)
export const DEPART_KID_YAW = Math.atan2(-toPad.x, -toPad.z)

/** 旅立ちのロケットの時間の速さ（短い場面のうちに、空高くまで上がるように） */
const DEPART_RATE = 2.4
/** おかえりのカプセルが降りる所：発射台の少し右の方向、町から 2.6 km の野原（パラシュートの形が見える近さ。
 *  望遠の画面に、手前の街灯と柱が入らない向き。写真で確かめた） */
const SPLASH_D = 2600
const SPLASH_TURN = -0.8 * (Math.PI / 180)
const toSplash = toPad.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), SPLASH_TURN)
export const SPLASH = { x: DEPART_CAM.x + toSplash.x * SPLASH_D, z: DEPART_CAM.z + toSplash.z * SPLASH_D }
/** パラシュート 3 つの広がり（m）。望遠の画角を決める */
const CHUTE_SPAN = 62

/** 場面の今の値（カメラ・音が読む）。at = カメラが見る所、dist = そこまでの距離、span = 画面に入れたい大きさ（m） */
export const departView = { ship: new THREE.Vector3(LAUNCH_PAD.x, 40, LAUNCH_PAD.z), rumble: 0, span: 75, dist: 6000 }

/** 旅立ち（up）・おかえり（down）の場面の何秒目か（出ていなければ null） */
export function sceneT(): { mode: 'up' | 'down'; t: number } | null {
  const s = useEarthTown.getState()
  if (s.depart) return { mode: 'up', t: earthNow() - s.depart }
  // 打ち上げの日：「3 日後」の幕のあと、旅立ちと同じ時間割で発射台のロケットが上がる（幕のあいだは負の時刻）
  if (s.show) return { mode: 'up', t: earthNow() - s.show - SHOW_TITLE }
  if (s.arrive) return { mode: 'down', t: earthNow() - s.arrive }
  return null
}
/** 旅立ちの場面の何秒目か（出ていなければ -1） */
export const departT = () => {
  const at = useEarthTown.getState().depart
  return at ? earthNow() - at : -1
}
/** 打ち上げの日の場面の、ロケットの時間割での時刻（「3 日後」の幕のあいだは負。出ていなければ null） */
export const showT = () => {
  const at = useEarthTown.getState().show
  return at ? earthNow() - at - SHOW_TITLE : null
}
/** 打ち上げの日：2 人（主人公と相棒）が見る所。招待席（いちばん前）、カメラの前。主人公は左、相棒は右 */
export const SHOW_ME = DEPART_KID.clone().addScaledVector(right, -1.25)
export const SHOW_PARTNER = DEPART_KID.clone().addScaledVector(right, -0.15)
const showAt = (side: number, fwd: number) => DEPART_KID.clone().addScaledVector(right, side).addScaledVector(toPad, fwd)
/** 打ち上げの日：見に来た町の人の立つ所（2 人のうしろと横。カメラと 2 人のあいだは空ける）と、リナ */
export const SHOW_CROWD = [
  [2.4, -1.4], [3.7, -0.8], [5.0, -1.7], [1.9, -2.9], [3.3, -3.1], [6.3, -0.9],
  [-4.6, -1.0], [-5.8, -1.8], [-7.0, -0.9], [-5.2, -3.0], [-6.6, -3.1], [-8.2, -1.9],
].map(([a, b]) => showAt(a, b))
export const SHOW_GUIDE = showAt(1.25, -0.5)
/** 記念写真：カメラが見る所（2 人の頭の少し上。うしろの空に、のぼっていくロケットの光が入る） */
export const SHOW_PHOTO_AT = showAt(-0.7, 0).setY(1.5)
/** 記念写真のカメラ：2 人の 3.4 m 手前、子どもの目の高さ（見上げぎみに、うしろの空を広く） */
export const SHOW_PHOTO_CAM = showAt(-0.7, -2.7).setY(1.0)
const SEAT_LIGHT = showAt(-0.7, -2.2).setY(3.2)
/** 招待席の柵（2 人の前） */
const SEAT = { mid: showAt(-0.7, 1.5), half: 2.3 }

/** 打ち上げの日：招待席のしるし（ロープの柵と、小さな立て札） */
export function ShowSeats() {
  const show = useEarthTown((s) => s.show)
  const tex = useMemo(
    () =>
      show
        ? signTexture(
            [
              { text: 'LAUNCH DAY', size: 86, color: '#fff4dc', track: 0.2 },
              { text: 'GUEST SEATS', size: 46, color: '#ffd796', track: 0.26 },
            ],
            512,
            256,
            '#1d2a44',
            '#fff4dc',
            { serif: true, frame: '#e9c77a' },
          )
        : null,
    [show],
  )
  useEffect(() => () => tex?.dispose(), [tex])
  if (!show || !tex) return null
  const yaw = Math.atan2(right.x, right.z) - Math.PI / 2
  const posts = [-1, -0.33, 0.33, 1].map((k) => SEAT.mid.clone().addScaledVector(right, k * SEAT.half))
  return (
    <group>
      {/* 招待席の明かり：夜でも、2 人の顔と背中が見えるように（記念写真のフラッシュ代わりにもなる） */}
      <pointLight position={SEAT_LIGHT} color="#ffe2b8" intensity={26} distance={16} decay={1.6} />
      {posts.map((p, i) => (
        <mesh key={i} position={[p.x, 0.5, p.z]} castShadow>
          <cylinderGeometry args={[0.035, 0.05, 1, 10]} />
          <meshStandardMaterial color="#d8c27a" roughness={0.4} metalness={0.7} />
        </mesh>
      ))}
      <mesh position={[SEAT.mid.x, 0.9, SEAT.mid.z]} rotation={[0, yaw, Math.PI / 2]}>
        <cylinderGeometry args={[0.018, 0.018, SEAT.half * 2, 6]} />
        <meshStandardMaterial color="#a3322a" roughness={0.8} />
      </mesh>
      <mesh position={[posts[3].x + right.x * 0.9, 0.75, posts[3].z + right.z * 0.9]} rotation={[0, Math.atan2(-toPad.x, -toPad.z), 0]}>
        <planeGeometry args={[1.1, 0.55]} />
        <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.35} side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
    </group>
  )
}
/** おかえり：カプセルの高さ（着く時刻に 0。パラシュートで、ほぼ同じ速さ） */
export const arriveHeight = (t: number) => {
  const k = Math.max(0, ARRIVE.land - t)
  return 9 * k + 0.3 * k * k
}
/** 広いカットか（町と、見送り・出むかえの子が入る） */
const wideCut = (mode: 'up' | 'down', t: number) => (mode === 'up' ? t < DEPART.tele || t >= DEPART.wide : t >= ARRIVE.wide)
const cutAt = (mode: 'up' | 'down', t: number) => (mode === 'up' ? Math.abs(t - DEPART.tele) < 0.05 || Math.abs(t - DEPART.wide) < 0.05 : Math.abs(t - ARRIVE.wide) < 0.05)

/** 望遠：見る物が画面の高さの 3 分の 1 ほどになるように */
function teleFov() {
  const h = 2 * Math.atan((1.45 * departView.span) / departView.dist) * (180 / Math.PI)
  return Math.min(16, Math.max(2, h))
}
/** 画角（度）：旅立ちは、はじめ広く → 望遠 → 広く。おかえりは、望遠 → 広く */
export function departFov(mode: 'up' | 'down', t: number) {
  if (mode === 'up') return t < DEPART.tele ? 50 : t < DEPART.wide ? teleFov() : 46
  return t < ARRIVE.wide ? teleFov() : 50
}

const look = new THREE.Vector3()
let lookInit = false
/** カメラ：通りの端から、発射台のロケット（おかえりはカプセル）を見る（カットの切りかわりで、すぐ向く） */
export function departCam(cam: THREE.PerspectiveCamera, mode: 'up' | 'down', t: number, dt: number) {
  cam.position.copy(DEPART_CAM)
  const want = departView.ship
  // はじめの 0.5 秒（暗転のあいだ）は、すぐ向く（場面の的が決まる前の向きを引きずらない）
  const cut = t < 0.5 || cutAt(mode, t)
  // 望遠のあいだは、的をそのまま追う（せまい画角では、少しのおくれで画面から外れる）。広いカットでは、なめらかに
  const wide = wideCut(mode, t)
  if (!lookInit || cut || !wide) {
    look.copy(want)
    lookInit = true
  } else look.lerp(want, Math.min(1, dt * 4))
  // 広いカットでは、少し下（町と子）も入れる
  cam.lookAt(look.x, wide ? Math.max(look.y * 0.55, 60) : look.y, look.z)
  if (departView.rumble > 0) {
    const k = departView.rumble * 0.03
    cam.position.x += (Math.random() - 0.5) * k
    cam.position.y += (Math.random() - 0.5) * k
  }
}
export const resetDepartCam = () => (lookInit = false)

/** 旅立ち：発射台のロケットを、場面の時刻に合わせて点火する（絵は EarthLaunch。ここは時刻とカメラの的だけ） */
function DepartRocket({ at }: { at: number }) {
  useEffect(() => {
    scheduleLaunch(Math.max(0.1, DEPART.ignite - (earthNow() - at)))
    launch.rate = DEPART_RATE
    return () => {
      departView.rumble = 0
    }
  }, [at])
  useFrame(() => {
    departView.span = 75
    departView.dist = 6000
    departView.ship.copy(launch.pos)
    // 望遠では、機体のまん中より少し上（炎より機体を画面のまん中に）
    departView.rumble = launch.rumble
  })
  return null
}

/** パラシュートの布：オレンジと白の、たてじま */
function chuteTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 16
  const g = c.getContext('2d')!
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#f4f1ea' : '#e8622a'
    g.fillRect(i * 16, 0, 16, 16)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** おかえり：カプセルが、3 つのパラシュートで野原に降りる */
function ArriveCapsule({ at }: { at: number }) {
  const g = useRef<THREE.Group>(null)
  const chutes = useRef<THREE.Group>(null)
  const splash = useRef<THREE.Sprite>(null)
  const parts = useMemo(() => {
    const tex = chuteTexture()
    const cloth = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9, fog: false })
    const body = new THREE.MeshStandardMaterial({ color: '#e9e7e1', roughness: 0.5, metalness: 0.2, fog: false })
    const shield = new THREE.MeshStandardMaterial({ color: '#3a3532', roughness: 0.8, fog: false })
    const line = new THREE.LineBasicMaterial({ color: '#d8d4cc', transparent: true, opacity: 0.7, fog: false })
    // かさ：半球より少し浅い
    const dome = new THREE.SphereGeometry(17, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.42)
    // カプセル：円すい台（本物の 2 倍ほど。遠くからでも形がわかるように）
    const cap = new THREE.CylinderGeometry(2.2, 4.4, 6.4, 20)
    const base = new THREE.SphereGeometry(4.4, 20, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5).scale(1, 0.25, 1)
    // 着いたときの土けむり
    const splashTex = radialGlowTexture([[0, 0.86, 0.8, 0.68, 0.9], [0.5, 0.84, 0.78, 0.66, 0.5], [1, 0.82, 0.76, 0.64, 0]])
    // 3 つのかさの位置と、ひも
    const spots = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2 + 0.5
      return { x: Math.cos(a) * 17, z: Math.sin(a) * 17, a }
    })
    const pts: number[] = []
    for (const s of spots)
      for (let k = 0; k < 8; k++) {
        const b = (k / 8) * Math.PI * 2
        pts.push(0, 4, 0, s.x + Math.cos(b) * 15.5, 46, s.z + Math.sin(b) * 15.5)
      }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return { tex, cloth, body, shield, line, dome, cap, base, splashTex, spots, lines }
  }, [])
  useEffect(
    () => () => {
      for (const k of ['tex', 'cloth', 'body', 'shield', 'line', 'dome', 'cap', 'base', 'splashTex', 'lines'] as const) parts[k].dispose()
      departView.rumble = 0
    },
    [parts],
  )
  useFrame(() => {
    const t = earthNow() - at
    const h = arriveHeight(t)
    const grp = g.current
    if (!grp) return
    // ゆっくり、ゆれながら降りる
    grp.position.set(SPLASH.x + Math.sin(t * 0.7) * 3, h, SPLASH.z)
    grp.rotation.set(Math.sin(t * 0.9) * 0.05, t * 0.08, Math.cos(t * 0.8) * 0.05)
    // 着いたら、かさがしぼんで地面に落ちる
    const down = Math.max(0, t - ARRIVE.land)
    if (chutes.current) {
      const k = Math.max(0, 1 - down / 2.2)
      chutes.current.scale.set(1 + (1 - k) * 0.25, 0.08 + 0.92 * k, 1 + (1 - k) * 0.25)
      chutes.current.rotation.z = (1 - k) * 0.5
    }
    if (splash.current) {
      const k = down <= 0 ? 0 : Math.min(1, down / 0.5) * Math.max(0, 1 - (down - 0.5) / 2.5)
      splash.current.scale.set(30 + down * 34, 12 + down * 16, 1)
      ;(splash.current.material as THREE.SpriteMaterial).opacity = k * 0.9
    }
    departView.span = CHUTE_SPAN
    departView.dist = SPLASH_D
    departView.ship.set(grp.position.x, h + (down > 0 ? 8 : 26), SPLASH.z)
    departView.rumble = 0
  })
  return (
    <>
      <group ref={g}>
        <mesh geometry={parts.cap} material={parts.body} position={[0, 3.2, 0]} />
        <mesh geometry={parts.base} material={parts.shield} />
        <group ref={chutes}>
          <lineSegments geometry={parts.lines} material={parts.line} />
          {parts.spots.map((s, i) => (
            <mesh key={i} geometry={parts.dome} material={parts.cloth} position={[s.x * 0.92, 39, s.z * 0.92]} rotation={[Math.sin(s.a) * 0.32, 0, -Math.cos(s.a) * 0.32]} />
          ))}
        </group>
      </group>
      <sprite ref={splash} position={[SPLASH.x, 5, SPLASH.z]}>
        <spriteMaterial map={parts.splashTex} transparent depthWrite={false} opacity={0} fog={false} />
      </sprite>
    </>
  )
}

/** 旅立ち・おかえりの場面（場面のあいだだけ） */
export function EarthDeparture() {
  const depart = useEarthTown((s) => s.depart)
  const arrive = useEarthTown((s) => s.arrive)
  const show = useEarthTown((s) => s.show)
  if (depart) return <DepartRocket at={depart} />
  if (show) return <DepartRocket at={show + SHOW_TITLE} />
  if (arrive) return <ArriveCapsule at={arrive} />
  return null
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
