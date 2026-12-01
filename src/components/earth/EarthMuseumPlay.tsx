import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { EXHIBITS, earthGoal, earthNow, useEarthTown } from '../../state/earthTown'
import { ui } from '../../i18n'
import { CASE, ROCKETS, caseSpot, goalAt, groundAt } from './townLayout'
import { signTexture } from './earthSigns'

// 地球の町 第 2 段：さわれる展示（段を切りはなす・荷物室のとびらを開ける・部屋を光らせる）、
// きみの展示ケース（持ち帰った物がならぶ）、行き先の印、やりとげた機体に立つ旗。

const base = import.meta.env.BASE_URL
const SATURN_URL = `${base}models/saturn.glb`
const ORBITER_URL = `${base}models/shuttle-orbiter.glb`

const ease = (cur: number, to: number, dt: number, k = 4) => cur + (to - cur) * (1 - Math.exp(-k * dt))

function shadowAll(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
    }
  })
}

/** さわる回数 → いまの段階（0 = もとの形） */
export const TOUCH_STEPS = { apollo17: 4, shuttle: 2, iss: 5 } as const
export const touchStep = (id: keyof typeof TOUCH_STEPS, n: number) => n % TOUCH_STEPS[id]

// ---- サターンV：さわるたびに、下の段から切りはなされる（本物と同じ順） ----
// 段ごとのすき間（m、本物の大きさ）。切りはなすと全体が高くなるので、模型を少し小さくして天井に当たらないようにする
const SATURN_GAPS = [12, 12, 10]
export function SaturnPlay() {
  const g = useGLTF(SATURN_URL)
  const obj = useMemo(() => g.scene.clone(true), [g])
  useMemo(() => shadowAll(obj), [obj])
  const parts = useMemo(() => {
    const by: Record<string, THREE.Object3D> = {}
    obj.traverse((o) => (by[o.name] = o))
    // その部品が、下から何番目のすき間より上にあるか
    return (
      [
        ['Ring', 1],
        ['S2', 1],
        ['S3', 2],
        ['CSM', 3],
        ['LES', 3],
      ] as const
    ).flatMap(([name, level]) => (by[name] ? [{ o: by[name], level, y0: by[name].position.y }] : []))
  }, [obj])
  const gaps = useRef([0, 0, 0])
  const scale = useRef(0.095)
  useFrame((_, dt) => {
    const step = touchStep('apollo17', useEarthTown.getState().touch.apollo17)
    for (let i = 0; i < 3; i++) gaps.current[i] = ease(gaps.current[i], step > i ? SATURN_GAPS[i] : 0, dt, 3)
    for (const p of parts) {
      let up = 0
      for (let i = 0; i < p.level; i++) up += gaps.current[i]
      p.o.position.y = p.y0 + up
    }
    scale.current = ease(scale.current, step > 0 ? 0.074 : 0.095, dt, 3)
    obj.scale.setScalar(scale.current)
  })
  // 本物 110.6 m → 約 10.5 m
  return <primitive object={obj} position={[0, 0.6, 0]} scale={0.095} />
}

// ---- スペースシャトル：軌道の上の形。さわると、荷物室のとびらが開く ----
const DOOR_OPEN = THREE.MathUtils.degToRad(165)
export function ShuttlePlay() {
  const g = useGLTF(ORBITER_URL)
  const { obj, doors } = useMemo(() => {
    const o = g.scene.clone(true)
    const doors: { o: THREE.Object3D; sign: number }[] = []
    o.traverse((c) => {
      // 素材が 2 つある扉は「組＋中の形」になる。組だけを回す（components/shuttle/ShuttleWorld.tsx と同じ）
      if (c.name.startsWith('door_') && !c.parent?.name.startsWith('door_')) doors.push({ o: c, sign: c.name.includes('port') ? 1 : -1 })
    })
    const box = new THREE.Box3().setFromObject(o)
    const c = box.getCenter(new THREE.Vector3())
    o.position.set(-c.x, -c.y, -c.z)
    const w = new THREE.Group()
    w.add(o)
    shadowAll(w)
    return { obj: w, doors }
  }, [g])
  const k = useRef(0)
  useFrame((_, dt) => {
    const open = touchStep('shuttle', useEarthTown.getState().touch.shuttle) === 1
    k.current = ease(k.current, open ? 1 : 0, dt, 1.6)
    for (const d of doors) d.o.rotation.z = d.sign * DOOR_OPEN * k.current
  })
  // 本物 約 37 m → 約 7 m。機首を左に、荷物室を見る人の側へかたむけて、支柱の上に
  return (
    <group>
      {[-1.6, 1.6].map((x) => (
        <mesh key={x} position={[x, 1.5, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.14, 1.9, 10]} />
          <meshStandardMaterial color="#8a8f98" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      <group position={[0, 3.5, 0]} rotation={[0.75, 0, 0]}>
        <primitive object={obj} rotation-y={Math.PI / 2} scale={0.19} />
      </group>
    </group>
  )
}

// ---- ISS：さわるたびに、部屋が 1 つずつ光る ----
const ISS_PARTS = [
  [0, -0.9, 1.6],
  [0, 0.7, 1.4],
  [0, 2.0, 1.2],
  [0, -2.3, 1.2],
] as const
export function IssPlay() {
  const g = useRef<THREE.Group>(null)
  const panel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a3f6a', metalness: 0.4, roughness: 0.35, emissive: '#0a1528' }), [])
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d8d6d0', metalness: 0.3, roughness: 0.5 }), [])
  const mods = useMemo(() => ISS_PARTS.map((_, i) => new THREE.MeshStandardMaterial({ color: i === 1 ? '#c9a45a' : '#d8d6d0', metalness: i === 1 ? 0.6 : 0.3, roughness: 0.45, emissive: '#ffb347', emissiveIntensity: 0 })), [])
  useFrame((_, dt) => {
    const step = touchStep('iss', useEarthTown.getState().touch.iss)
    // 光らせているあいだは、ゆっくり止めて見やすくする
    if (g.current) g.current.rotation.y += dt * (step > 0 ? 0.02 : 0.08)
    mods.forEach((m, i) => (m.emissiveIntensity = ease(m.emissiveIntensity, step === i + 1 ? 1.6 + 0.5 * Math.sin(earthNow() * 5) : 0, dt, 6)))
  })
  return (
    <group position={[0, 5.2, 0]}>
      {/* つり下げのワイヤ */}
      {[-2.5, 2.5].map((x) => (
        <mesh key={x} position={[x, 3.4, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 6.8, 4]} />
          <meshBasicMaterial color="#555" />
        </mesh>
      ))}
      <group ref={g} scale={0.9}>
        {/* トラス */}
        <mesh material={metal} castShadow>
          <boxGeometry args={[9, 0.32, 0.32]} />
        </mesh>
        {/* 太陽電池の翼（左右 4 枚ずつ） */}
        {[-4, -3.1, 3.1, 4].map((x) =>
          [-1, 1].map((s) => (
            <mesh key={`${x}${s}`} position={[x, 0, s * 1.75]} material={panel} castShadow>
              <boxGeometry args={[0.7, 0.03, 3.2]} />
            </mesh>
          )),
        )}
        {/* モジュール（前後に並ぶ筒） */}
        {ISS_PARTS.map(([x, z, l], i) => (
          <mesh key={i} position={[x, -0.55, z]} rotation-x={Math.PI / 2} material={mods[i]} castShadow>
            <cylinderGeometry args={[0.32, 0.32, l, 18]} />
          </mesh>
        ))}
        {/* ラジエータ（白い板） */}
        {[-1.4, 1.4].map((x) => (
          <mesh key={x} position={[x, -0.4, 0]} material={metal}>
            <boxGeometry args={[0.9, 0.02, 1.6]} />
          </mesh>
        ))}
      </group>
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

useGLTF.preload(ORBITER_URL)
