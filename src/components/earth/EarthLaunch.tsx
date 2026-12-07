import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { earthNow, useEarthTown } from '../../state/earthTown'
import { radialGlowTexture } from '../radialGlow'
import { buildLaunchStand, buildReusableRocket } from './earthRockets'
import { FLIGHT, HOLD, launch, launchHeight, stepLaunch } from './earthLaunch'
import { LAUNCH_PAD } from './townLayout'
import { farHaze, farHazeAll } from './EarthPhotoSky'

// 6 km 先の発射台と、今の再使用ロケットの打ち上げ（遠いので、町のかすみでなく farHaze で薄くかすむ）。
// 町に入ってすぐ 1 回目（空気がふるえ、町の人が見上げる）。そのあとは数分おき。

const PUFFS = 56
/** 飛んだあとの煙の帯の点の数 */
const TRAIL = 90
/** 煙の帯が流される風（m/秒、+x へ） */
const WIND = 2.2

/** 点火から t 秒の機体の位置（発射台から見た、機体の根もと）。上がるにつれて、町から遠ざかるほう（北西）へ倒れていく */
function pathAt(t: number, out: THREE.Vector3) {
  const lift = Math.max(0, t - HOLD)
  const tilt = Math.min(1.05, (lift / 62) ** 2 * 1.2)
  const h = launchHeight(t)
  const drift = h * Math.min(1.2, tilt * 0.9)
  return out.set(-drift * 0.55, 4 + h, -drift * 0.75)
}
const tiltAt = (t: number) => Math.min(1.05, (Math.max(0, t - HOLD) / 62) ** 2 * 1.2)

export function EarthLaunch() {
  const stand = useMemo(() => farHazeAll(buildLaunchStand()), [])
  const rocket = useMemo(() => farHazeAll(buildReusableRocket()), [])
  // 夜（打ち上げの日）：発射台の投光器に照らされて、機体と塔が白くうかぶ。光のすじが、空で交わる
  const night = useEarthTown((s) => s.night)
  useEffect(() => {
    for (const o of [stand, rocket])
      o.traverse((c) => {
        const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
        if (!m || !m.emissive) return
        if (m.userData.dayEmissive === undefined) m.userData.dayEmissive = { c: m.emissive.getHex(), k: m.emissiveIntensity }
        const day = m.userData.dayEmissive as { c: number; k: number }
        if (night) {
          m.emissive.copy(m.color).multiplyScalar(o === rocket ? 0.55 : 0.3)
          m.emissiveIntensity = 1
        } else {
          m.emissive.setHex(day.c)
          m.emissiveIntensity = day.k
        }
      })
  }, [night, stand, rocket])
  const beams = useMemo(() => {
    // 細い光の柱：地面の投光器から、機体のほうへ。上ほど広がって、うすくなる
    const g = new THREE.CylinderGeometry(26, 2.5, 520, 14, 1, true).translate(0, 260, 0)
    const spots = [
      { x: -150, z: 60, a: 0 },
      { x: 150, z: 70, a: 0 },
      { x: -70, z: 160, a: 0 },
      { x: 90, z: -150, a: 0 },
    ].map((b) => {
      // 機体の高さ 60 m あたりを通るように、かたむける
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-b.x, 170, -b.z).normalize())
      return { ...b, q }
    })
    return { g, spots }
  }, [])
  useEffect(() => () => beams.g.dispose(), [beams])
  const rocketG = useRef<THREE.Group>(null)
  const flame = useRef<THREE.Mesh>(null)
  const core = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Sprite>(null)
  const smoke = useRef<THREE.Group>(null)
  const trailMesh = useRef<THREE.Mesh>(null)
  const glowTex = useMemo(
    () =>
      radialGlowTexture(
        [
          [0, 255, 250, 225, 1],
          [0.25, 255, 200, 110, 0.75],
          [0.6, 255, 140, 50, 0.22],
          [1, 255, 110, 30, 0],
        ],
        64,
        true,
      ),
    [],
  )
  // 炎の形：機体の下が太く、先が細い（上の端が噴き出し口）
  const geo = useMemo(
    () => ({
      flame: new THREE.ConeGeometry(3.4, 44, 18, 1, true).rotateX(Math.PI).translate(0, -22, 0),
      core: new THREE.ConeGeometry(1.7, 26, 14, 1, true).rotateX(Math.PI).translate(0, -13, 0),
    }),
    [],
  )
  // 煙の絵：ふちがやわらかく消える白い丸（重ねると、もくもくした雲になる）
  const puffTex = useMemo(
    () =>
      radialGlowTexture([
        [0, 255, 255, 255, 0.95],
        [0.45, 255, 255, 255, 0.8],
        [0.8, 255, 255, 255, 0.25],
        [1, 255, 255, 255, 0],
      ]),
    [],
  )
  const puffs = useMemo(() => Array.from({ length: PUFFS }, () => ({ age: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, life: 60, tone: 1 })), [])
  const last = useRef({ puff: 0, noted: -1, resets: launch.resets })
  // 飛んだあとに残る煙の帯：機体の通り道を毎フレーム計算しなおし、古い所ほど太く、風に流れ、薄くなる。カメラのほうを向いた帯
  const trail = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 8), 4))
    const uv = new Float32Array(TRAIL * 4)
    for (let i = 0; i < TRAIL; i++) uv.set([0, 0.5, 1, 0.5], i * 4)
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    const idx: number[] = []
    for (let i = 0; i < TRAIL - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    geo.setIndex(idx)
    return { geo, pts: Array.from({ length: TRAIL }, () => new THREE.Vector3()), side: new THREE.Vector3(), tan: new THREE.Vector3(), eye: new THREE.Vector3() }
  }, [])
  useEffect(
    () => () => {
      glowTex.dispose()
      puffTex.dispose()
      geo.flame.dispose()
      trail.geo.dispose()
      geo.core.dispose()
      for (const o of [stand, rocket])
        o.traverse((c) => {
          const m = c as THREE.Mesh
          if (!m.isMesh) return
          m.geometry.dispose()
          ;(m.material as THREE.Material).dispose()
        })
    },
    [glowTex, puffTex, stand, rocket, geo, trail],
  )
  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    stepLaunch()
    // 予約しなおしたら（旅立ちの場面など）、前の打ち上げの煙は消す
    if (last.current.resets !== launch.resets) {
      last.current.resets = launch.resets
      for (const q of puffs) q.age = -1
    }
    const t = launch.t
    const flying = t >= 0
    if (flying && last.current.noted !== launch.count) {
      last.current.noted = launch.count
      last.current.puff = 0
      useEarthTown.setState({ launchNote: earthNow() })
    }
    const g = rocketG.current
    if (!g) return
    const tilt = flying ? tiltAt(t) : 0
    g.rotation.set(-tilt * 0.75, 0, tilt * 0.55)
    if (flying) pathAt(t, g.position)
    else g.position.set(0, 4, 0)
    launch.pos.set(LAUNCH_PAD.x + g.position.x, g.position.y + 35, LAUNCH_PAD.z + g.position.z)
    const on = flying ? Math.min(1, t / 1.2) : 0
    const flick = 1 + Math.sin(earthNow() * 37) * 0.06 + Math.sin(earthNow() * 91) * 0.04
    if (flame.current && core.current) {
      flame.current.visible = core.current.visible = on > 0
      const long = launch.h > 150 ? 1.7 : 1
      flame.current.scale.set(1, on * flick * long, 1)
      core.current.scale.set(1, on * flick * long, 1)
    }
    if (glow.current) {
      glow.current.visible = on > 0
      // 遠くからでも光の玉に見えるように、高くなるほど大きく
      glow.current.scale.setScalar((110 + 90 * on) * flick + Math.min(420, launch.h * 0.04))
    }
    // 煙：点火のときは発射台のまわりに広がる雲、上がってからは後ろに残る柱
    // 点火のときの、発射台のまわりに広がる雲（上がってからの煙は、下の帯）
    if (flying && launch.h < 90 && t - last.current.puff > 0.14) {
      last.current.puff = t
      const p = puffs.find((q) => q.age < 0) ?? puffs.reduce((a, b) => (a.age > b.age ? a : b))
      const a = Math.random() * Math.PI * 2
      Object.assign(p, { age: 0, x: 0, y: 3 + Math.random() * 5, z: 0, vx: Math.cos(a) * (16 + Math.random() * 18), vy: 4 + Math.random() * 5, vz: Math.sin(a) * (16 + Math.random() * 18), s: 30 + Math.random() * 26, life: 50, tone: 0.9 + Math.random() * 0.1 })
    }
    updateTrail(t, camera)
    if (smoke.current)
      smoke.current.children.forEach((c, i) => {
        const p = puffs[i]
        if (p.age >= 0) p.age += dt
        if (p.age > p.life) p.age = -1
        c.visible = p.age >= 0
        if (!c.visible) return
        const slow = 1 / (1 + p.age * 0.35)
        p.x += p.vx * slow * dt
        p.y += p.vy * dt
        p.z += p.vz * slow * dt
        c.position.set(p.x, p.y, p.z)
        c.scale.setScalar(p.s * (1 + p.age * 0.13))
        const m = (c as THREE.Sprite).material
        m.opacity = Math.max(0, 0.9 * Math.min(1, p.age * 3) * (1 - p.age / p.life))
        m.color.setScalar(p.tone)
      })
  })
  function updateTrail(t: number, camera: THREE.Camera) {
    const { geo, pts, side, tan, eye } = trail
    const lift = t - HOLD
    trailMesh.current && (trailMesh.current.visible = lift > 0.5)
    if (lift <= 0.5) return
    eye.set(camera.position.x - LAUNCH_PAD.x, camera.position.y, camera.position.z - LAUNCH_PAD.z)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const col = geo.attributes.color as THREE.BufferAttribute
    const end = Math.min(1, Math.max(0, (FLIGHT - t) / 15))
    for (let i = 0; i < TRAIL; i++) {
      // i = 0 が発射台の上、i = TRAIL - 1 が今の機体
      const tau = HOLD + lift * (i / (TRAIL - 1)) ** 0.8
      const age = t - tau
      pathAt(tau, pts[i])
      pts[i].x += WIND * age
      pts[i].y += 0.4 * age
    }
    for (let i = 0; i < TRAIL; i++) {
      const tau = HOLD + lift * (i / (TRAIL - 1)) ** 0.8
      const age = t - tau
      const h = launchHeight(tau)
      tan.subVectors(pts[Math.min(TRAIL - 1, i + 1)], pts[Math.max(0, i - 1)])
      side.subVectors(eye, pts[i]).cross(tan).normalize()
      // 太さ：噴き出したばかりは機体ほど、時間がたつと広がる。高い所ほど空気が薄く、大きくふくらむ
      const w = 7 + age * 2.4 + Math.min(60, h * 0.004)
      pos.setXYZ(i * 2, pts[i].x - side.x * w, pts[i].y - side.y * w, pts[i].z - side.z * w)
      pos.setXYZ(i * 2 + 1, pts[i].x + side.x * w, pts[i].y + side.y * w, pts[i].z + side.z * w)
      // 濃さ：古いほど・高いほど薄く。機体のすぐ後ろ（炎の中）は描かない
      const a = Math.max(0, 1 - age / 100) * (1 / (1 + h / 9000)) * Math.min(1, age / 0.6) * end * 0.85
      const tone = 0.9 + 0.08 * Math.min(1, age / 20)
      col.setXYZW(i * 2, tone, tone, tone, a)
      col.setXYZW(i * 2 + 1, tone, tone, tone, a)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    geo.computeBoundingSphere()
  }
  return (
    <group position={[LAUNCH_PAD.x, 0, LAUNCH_PAD.z]}>
      <mesh ref={trailMesh} geometry={trail.geo} visible={false} frustumCulled={false}>
        <meshBasicMaterial onUpdate={(m: THREE.Material) => farHaze(m)} map={puffTex} vertexColors transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <primitive object={stand} />
      {night &&
        beams.spots.map((b, i) => (
          <group key={i} position={[b.x, 0, b.z]}>
            <mesh geometry={beams.g} quaternion={b.q}>
              <meshBasicMaterial color="#cfe0ff" transparent opacity={0.07} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} fog={false} />
            </mesh>
            <sprite position={[0, 6, 0]} scale={[46, 46, 1]}>
              <spriteMaterial map={puffTex} color="#e8f0ff" transparent opacity={0.9} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} fog={false} />
            </sprite>
          </group>
        ))}
      <group ref={rocketG} position={[0, 4, 0]}>
        <primitive object={rocket} />
        {/* 炎：外の橙と、中の白い芯 */}
        <mesh ref={flame} position={[0, 1, 0]} geometry={geo.flame} visible={false}>
          <meshBasicMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color="#ffb45a" transparent opacity={0.8} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={core} position={[0, 1.5, 0]} geometry={geo.core} visible={false}>
          <meshBasicMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color="#fff6dc" transparent opacity={0.95} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <sprite ref={glow} position={[0, -6, 0]} visible={false}>
          <spriteMaterial map={glowTex} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
      </group>
      <group ref={smoke}>
        {puffs.map((_, i) => (
          <sprite key={i} visible={false}>
            <spriteMaterial onUpdate={(m: THREE.Material) => farHaze(m)} map={puffTex} transparent depthWrite={false} opacity={0} rotation={i * 1.3} />
          </sprite>
        ))}
      </group>
    </group>
  )
}
