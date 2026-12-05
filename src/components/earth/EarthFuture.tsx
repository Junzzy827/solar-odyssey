import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { ui } from '../../i18n'
import { shipSpec } from '../../data/ships'
import { lowMemory } from '../../state/quality'
import { useEarthTown } from '../../state/earthTown'
import { ShipModel } from '../ship/ShipModel'
import { VariantModel } from '../ship/VariantModel'
import { radialGlowTexture } from '../radialGlow'
import { earthWalker } from './EarthActors'
import { INDOOR_ENV, museumModels } from './EarthHangar'
import { FUTURE, FUTURE_SHIPS, MUSEUM_IN, PED_R } from './townLayout'
import { SERIF, signTexture } from './earthSigns'

// 未来のコーナー（格納庫の東の壁ぞい、シャトルの右）。
// 「過去 → 今 → 未来」の最後：このアプリの宇宙船の模型を、星空の幕の前の低い台に並べる。
// まん中に SV-01、まわりに 4 そう。模型はゆっくり回る台の上。前に立つと「この船で宇宙へ」（EarthTownView）。

const TOP = 0.1 + FUTURE.h

/** うしろの幕：深い宇宙の色、星、うすい軌道の線、左上に題 */
function backdropTex() {
  const w = 2048
  const h = 680
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#04070f')
  bg.addColorStop(0.7, '#0b1530')
  bg.addColorStop(1, '#121d3d')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  let s = 9
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  // 天の川のようなうすい帯
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w
    const y = h * 0.62 - x * 0.12 + (rnd() - 0.5) * 140
    const r = 20 + rnd() * 80
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, `rgba(120,140,200,${0.03 + rnd() * 0.04})`)
    gr.addColorStop(1, 'rgba(120,140,200,0)')
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 1600; i++) {
    const b = rnd()
    g.fillStyle = `rgba(${210 + rnd() * 45},${220 + rnd() * 35},255,${0.2 + b * 0.8})`
    g.fillRect(rnd() * w, rnd() * h, b > 0.96 ? 2.4 : 1.2, b > 0.96 ? 2.4 : 1.2)
  }
  // 太陽と惑星の軌道（右のほうに、ななめの楕円）
  g.save()
  g.translate(w * 0.72, h * 0.55)
  g.scale(1, 0.28)
  g.strokeStyle = 'rgba(200,170,110,0.28)'
  g.lineWidth = 2
  for (const r of [120, 200, 300, 430, 600, 800]) {
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.stroke()
  }
  g.restore()
  const sun = g.createRadialGradient(w * 0.72, h * 0.55, 0, w * 0.72, h * 0.55, 60)
  sun.addColorStop(0, 'rgba(255,236,190,1)')
  sun.addColorStop(0.3, 'rgba(255,200,120,0.6)')
  sun.addColorStop(1, 'rgba(255,170,80,0)')
  g.fillStyle = sun
  g.fillRect(w * 0.72 - 60, h * 0.55 - 60, 120, 120)
  // 題（左上）
  const t = ui().earthTown.world.future
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#c9a45a'
  g.font = `400 40px ${SERIF}`
  let x = 110
  for (const ch of t.kicker) {
    g.fillText(ch, x, 150)
    x += g.measureText(ch).width + 40 * 0.32
  }
  g.fillStyle = '#efe7d6'
  g.font = `400 110px ${SERIF}`
  x = 104
  for (const ch of t.title) {
    g.fillText(ch, x, 270)
    x += g.measureText(ch).width + 110 * 0.04
  }
  g.fillStyle = '#c9a45a'
  g.fillRect(110, 305, 140, 3)
  g.fillStyle = '#cfc8b8'
  g.font = `italic 400 40px ${SERIF}`
  g.fillText(t.sub, 110, 370, w * 0.5)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** 模型を、指定の長さ（m）に合わせて、台の上のまん中に置く（読みこみ後の大きさを測る） */
export function Fit({ len, children }: { len: number; children: React.ReactNode }) {
  const inner = useRef<THREE.Group>(null)
  const done = useRef(false)
  useFrame(() => {
    const g = inner.current
    if (done.current || !g) return
    g.scale.setScalar(1)
    g.position.set(0, 0, 0)
    g.updateMatrixWorld(true)
    const box = new THREE.Box3()
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || !m.geometry) return
      if ((m.material as THREE.Material).blending === THREE.AdditiveBlending) return
      m.geometry.computeBoundingBox()
      box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld))
    })
    if (box.isEmpty()) return
    // 親（回る台）の位置を引いて、模型だけの大きさ
    const parent = g.parent!
    parent.updateMatrixWorld(true)
    const inv = parent.matrixWorld.clone().invert()
    box.applyMatrix4(inv)
    const size = box.getSize(new THREE.Vector3())
    const k = len / Math.max(size.x, size.z, 1e-6)
    const c = box.getCenter(new THREE.Vector3())
    g.scale.setScalar(k)
    g.position.set(-c.x * k, -box.min.y * k, -c.z * k)
    done.current = true
  })
  return <group ref={inner}>{children}</group>
}

function ShipOnPedestal({ ship, show }: { ship: (typeof FUTURE_SHIPS)[number]; show: boolean }) {
  const spin = useRef<THREE.Group>(null)
  const plate = useMemo(() => {
    const spec = shipSpec(ship.id)
    const [name, line] = ui().earthTown.world.futureShips[ship.id]
    return signTexture(
      [
        { text: `${spec.registry}  ${name}`, size: 54, track: 0.08, gap: 0.5 },
        { text: line, size: 30, color: '#b8b2a4', track: 0.02 },
      ],
      1024,
      200,
      '#151a24',
      '#efe7d6',
      { serif: true, align: 'left', pad: 44, ruleAfter: 0, ruleColor: '#c9a45a', grain: 0.4 },
    )
  }, [ship.id])
  useEffect(() => () => plate.dispose(), [plate])
  useFrame((_, dt) => {
    // 1 分に 1 回、ゆっくり回る
    if (spin.current) spin.current.rotation.y += dt * ((Math.PI * 2) / 60)
  })
  const hover = 0.32
  return (
    <group position={[ship.x, TOP, ship.z]}>
      {/* 台：白い円柱と、黒いガラスの天板 */}
      <mesh position={[0, ship.ped / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[PED_R * 0.86, PED_R, ship.ped, 32]} />
        <meshStandardMaterial color="#e9e7e2" roughness={0.5} envMapIntensity={INDOOR_ENV} />
      </mesh>
      <mesh position={[0, ship.ped + 0.015, 0]}>
        <cylinderGeometry args={[PED_R * 0.88, PED_R * 0.88, 0.03, 32]} />
        <meshStandardMaterial color="#10141c" roughness={0.12} metalness={0.3} envMapIntensity={0.6} />
      </mesh>
      {/* 細い支柱（模型を浮かせる） */}
      <mesh position={[0, ship.ped + hover / 2 + 0.02, 0]}>
        <cylinderGeometry args={[0.012, 0.012, hover, 8]} />
        <meshStandardMaterial color="#bfc4ca" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* 名札（台の前、通路のほう＝西） */}
      <group position={[-PED_R - 0.02, ship.ped * 0.72, 0]} rotation-y={-Math.PI / 2}>
        <mesh rotation-x={-0.35}>
          <planeGeometry args={[0.95, 0.19]} />
          <meshBasicMaterial map={plate} toneMapped={false} />
        </mesh>
      </group>
      <group ref={spin} position={[0, ship.ped + hover + 0.02, 0]} rotation-y={ship.yaw}>
        {show && (
          <Suspense fallback={null}>
            <Fit len={ship.len}>
              {ship.id === 'sv01' ? <ShipModel floods={false} env={false} /> : <VariantModel spec={shipSpec(ship.id)} floods={false} env={false} />}
            </Fit>
          </Suspense>
        )}
      </group>
    </group>
  )
}

export function FutureCorner() {
  const ready = useEarthTown(museumModels)
  const inside = useEarthTown((s) => s.inside)
  const small = lowMemory()
  // 模型は、館の中にいて近づいたら読む（スマホでは近くの 3 そうだけ）
  const [near, setNear] = useState(false)
  useFrame(() => {
    if (!near && inside && Math.hypot(earthWalker.x - FUTURE.x, earthWalker.z - FUTURE.z) < 45) setNear(true)
  })
  const back = useMemo(() => backdropTex(), [])
  useEffect(() => () => back.dispose(), [back])
  const glow = useMemo(() => radialGlowTexture([[0, 0.75, 0.85, 1, 0.55], [0.5, 0.5, 0.65, 1, 0.16], [1, 0.4, 0.5, 1, 0]]), [])
  const cone = useMemo(() => {
    // 天井からの光の筋（上がうすく、下で広がる円すい。足し算の光）
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 128
    const g = c.getContext('2d')!
    const gr = g.createLinearGradient(0, 0, 0, 128)
    gr.addColorStop(0, 'rgba(255,248,235,0)')
    gr.addColorStop(0.5, 'rgba(255,248,235,0.025)')
    gr.addColorStop(1, 'rgba(255,248,235,0.075)')
    g.fillStyle = gr
    g.fillRect(0, 0, 4, 128)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  const show = ready && near
  const x = MUSEUM_IN.x1 - 0.5
  const L = FUTURE.depth * 2
  return (
    <group>
      {/* 低い台（黒っぽい紺のつや）と、ふちの細い光 */}
      <mesh position={[FUTURE.x, 0.1 + FUTURE.h / 2, FUTURE.z]} receiveShadow>
        <boxGeometry args={[FUTURE.half * 2, FUTURE.h, L]} />
        <meshStandardMaterial color="#0c0f16" roughness={0.32} metalness={0.15} envMapIntensity={0.35} />
      </mesh>
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[FUTURE.x, TOP - 0.03, FUTURE.z + sz * (FUTURE.depth + 0.004)]}>
          <boxGeometry args={[FUTURE.half * 2, 0.018, 0.012]} />
          <meshBasicMaterial color="#9fc4ff" toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[FUTURE.x - FUTURE.half - 0.004, TOP - 0.03, FUTURE.z]}>
        <boxGeometry args={[0.012, 0.018, L]} />
        <meshBasicMaterial color="#9fc4ff" toneMapped={false} />
      </mesh>
      {/* うしろの星空の幕（東の壁の前に立つ、低い仕切り） */}
      <mesh position={[x - 0.2, 2.5, FUTURE.z]} castShadow>
        <boxGeometry args={[0.3, 5, L + 0.4]} />
        <meshStandardMaterial color="#1b1f27" roughness={0.6} envMapIntensity={INDOOR_ENV} />
      </mesh>
      <mesh position={[x - 0.36, 2.7, FUTURE.z]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[L, L * (680 / 2048)]} />
        <meshBasicMaterial map={back} toneMapped={false} color="#d8dce6" />
      </mesh>
      {FUTURE_SHIPS.map((s) => (
        <group key={s.id}>
          <ShipOnPedestal ship={s} show={show && (!small || s.id === 'sv01' || s.id === 'sorakaze' || s.id === 'meguri')} />
          {/* 台の下の、床のうすい光 */}
          <mesh rotation-x={-Math.PI / 2} position={[s.x, TOP + 0.004, s.z]}>
            <planeGeometry args={[2.4, 2.4]} />
            <meshBasicMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
          {/* 天井からの光の筋 */}
          <mesh position={[s.x, TOP + s.ped + 3.4, s.z]}>
            <cylinderGeometry args={[0.12, s.len * 0.36, 6.8, 24, 1, true]} />
            <meshBasicMaterial map={cone} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
