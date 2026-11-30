import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { earthNow, useEarthTown } from '../../state/earthTown'
import { radialGlowTexture } from '../radialGlow'
import { buildLaunchStand, buildReusableRocket } from './earthRockets'
import { HOLD, launch, stepLaunch } from './earthLaunch'
import { LAUNCH_PAD } from './townLayout'

// 町はずれの発射台と、今の再使用ロケットの打ち上げ。
// 町に入ってすぐ 1 回目（空気がふるえ、町の人が見上げる）。そのあとは数分おき。

const PUFFS = 56

export function EarthLaunch() {
  const stand = useMemo(() => buildLaunchStand(), [])
  const rocket = useMemo(() => buildReusableRocket(), [])
  const rocketG = useRef<THREE.Group>(null)
  const flame = useRef<THREE.Mesh>(null)
  const core = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Sprite>(null)
  const smoke = useRef<THREE.Group>(null)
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
  const last = useRef({ puff: 0, noted: -1 })
  useEffect(
    () => () => {
      glowTex.dispose()
      puffTex.dispose()
      geo.flame.dispose()
      geo.core.dispose()
      for (const o of [stand, rocket])
        o.traverse((c) => {
          const m = c as THREE.Mesh
          if (!m.isMesh) return
          m.geometry.dispose()
          ;(m.material as THREE.Material).dispose()
        })
    },
    [glowTex, puffTex, stand, rocket, geo],
  )
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    stepLaunch()
    const t = launch.t
    const flying = t >= 0
    if (flying && last.current.noted !== launch.count) {
      last.current.noted = launch.count
      last.current.puff = 0
      useEarthTown.setState({ launchNote: earthNow() })
    }
    const g = rocketG.current
    if (!g) return
    // 上がるにつれて、町から遠ざかるほう（北西）へ倒れていく
    const lift = Math.max(0, t - HOLD)
    const tilt = flying ? Math.min(1.05, (lift / 62) ** 2 * 1.2) : 0
    g.rotation.set(-tilt * 0.75, 0, tilt * 0.55)
    // 倒れたぶん、横へも進む
    const drift = flying ? launch.h * Math.min(1.2, tilt * 0.9) : 0
    g.position.set(-drift * 0.55, 4 + launch.h, -drift * 0.75)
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
      glow.current.scale.setScalar((46 + 40 * on) * flick + Math.min(260, launch.h * 0.035))
    }
    // 煙：点火のときは発射台のまわりに広がる雲、上がってからは後ろに残る柱
    if (flying && t - last.current.puff > (t < HOLD + 4 ? 0.14 : 0.22)) {
      last.current.puff = t
      const p = puffs.find((q) => q.age < 0) ?? puffs.reduce((a, b) => (a.age > b.age ? a : b))
      if (launch.h < 60) {
        const a = Math.random() * Math.PI * 2
        Object.assign(p, { age: 0, x: 0, y: 5 + Math.random() * 6, z: 0, vx: Math.cos(a) * (7 + Math.random() * 8), vy: 2 + Math.random() * 2.5, vz: Math.sin(a) * (7 + Math.random() * 8), s: 26 + Math.random() * 16, life: 50, tone: 0.9 + Math.random() * 0.1 })
      } else {
        // 炎の先（機体の 50 m ほど下）から、少しずつずれて残る
        const j = () => (Math.random() - 0.5) * 9
        Object.assign(p, { age: 0, x: g.position.x + j(), y: g.position.y - 52 + j(), z: g.position.z + j(), vx: 1.2 + Math.random() * 1.6, vy: 0.2 + Math.random() * 0.6, vz: 0.3 + Math.random(), s: 20 + Math.random() * 14, life: 75, tone: 0.86 + Math.random() * 0.14 })
      }
    }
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
  return (
    <group position={[LAUNCH_PAD.x, 0, LAUNCH_PAD.z]}>
      <primitive object={stand} />
      <group ref={rocketG} position={[0, 4, 0]}>
        <primitive object={rocket} />
        {/* 炎：外の橙と、中の白い芯 */}
        <mesh ref={flame} position={[0, 1, 0]} geometry={geo.flame} visible={false}>
          <meshBasicMaterial color="#ffb45a" transparent opacity={0.8} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={core} position={[0, 1.5, 0]} geometry={geo.core} visible={false}>
          <meshBasicMaterial color="#fff6dc" transparent opacity={0.95} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <sprite ref={glow} position={[0, -6, 0]} visible={false}>
          <spriteMaterial map={glowTex} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
      </group>
      <group ref={smoke}>
        {puffs.map((_, i) => (
          <sprite key={i} visible={false}>
            <spriteMaterial map={puffTex} transparent depthWrite={false} opacity={0} rotation={i * 1.3} />
          </sprite>
        ))}
      </group>
    </group>
  )
}
