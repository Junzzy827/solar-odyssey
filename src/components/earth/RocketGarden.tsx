import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { ui } from '../../i18n'
import { earthNow, useEarthTown, type RocketId } from '../../state/earthTown'
import { buildEarlyRocket, buildReusableRocket } from './earthRockets'
import { GARDEN, LANE, PLINTH, ROCKETS } from './townLayout'
import { signTexture } from './earthSigns'

// ロケットの庭（博物館の裏）：実物大のロケットが 4 本。足もとに立って見上げると、人の小ささがわかる。
// サターンV（110 m）とスペースシャトル（56 m）は NASA の模型、ほかの 2 本はこの町のために作った形。

const base = import.meta.env.BASE_URL
const SATURN_URL = `${base}models/saturn.glb`
const STACK_URL = `${base}models/shuttle-stack.glb`

function shadowAll(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
    }
  })
}

function Saturn() {
  const g = useGLTF(SATURN_URL)
  const obj = useMemo(() => {
    const o = g.scene.clone(true)
    shadowAll(o)
    return o
  }, [g])
  return <primitive object={obj} />
}

function Stack() {
  const g = useGLTF(STACK_URL)
  const obj = useMemo(() => {
    const o = g.scene.clone(true)
    const box = new THREE.Box3().setFromObject(o)
    const c = box.getCenter(new THREE.Vector3())
    o.position.set(-c.x, -box.min.y, -c.z)
    const w = new THREE.Group()
    w.add(o)
    shadowAll(w)
    return w
  }, [g])
  return <primitive object={obj} />
}

function Made({ id }: { id: 'early' | 'reuse' }) {
  const obj = useMemo(() => (id === 'early' ? buildEarlyRocket() : buildReusableRocket()), [id])
  useEffect(
    () => () =>
      obj.traverse((c) => {
        const m = c as THREE.Mesh
        if (!m.isMesh) return
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }),
    [obj],
  )
  return <primitive object={obj} />
}

/** ロケット 1 本：石の台、足もとの光る輪、名前と高さの札 */
function Rocket({ id, x, z, h, r }: { id: RocketId; x: number; z: number; h: number; r: number }) {
  const near = useEarthTown((s) => s.near === id)
  // シャトル（2.4 MB）は主人公が出てから読む
  const heroShown = useEarthTown((s) => s.heroShown)
  const ring = useRef<THREE.MeshBasicMaterial>(null)
  const plate = useMemo(() => {
    const t = ui().earthTown.world.rocket[id]
    return signTexture(
      [
        { text: t.name, size: 80, track: 0.08, gap: 0.8 },
        { text: `${h} m`, size: 110, color: '#b4532a', gap: 0.3 },
        { text: t.year, size: 40, color: '#5b5040', track: 0.03 },
      ],
      1024,
      512,
      '#f4efe4',
      '#24211d',
      { serif: true, align: 'left', pad: 70, ruleAfter: 0, ruleColor: '#b4532a', grain: 0.5 },
    )
  }, [id, h])
  useEffect(() => () => plate.dispose(), [plate])
  useFrame(() => {
    if (ring.current) ring.current.opacity = near ? 0.6 + 0.3 * Math.sin(earthNow() * 4) : 0.25
  })
  // 札は庭の入口（南東）のほうを向く
  const face = Math.atan2(GARDEN.gate.x - x, GARDEN.gate.z + 30 - z)
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, PLINTH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r + 0.25, PLINTH, 48]} />
        <meshStandardMaterial color="#cfc9bd" roughness={0.9} />
      </mesh>
      <mesh position={[0, PLINTH + 0.02, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[r - 0.9, r - 0.5, 64]} />
        <meshBasicMaterial ref={ring} color="#ffb347" transparent opacity={0.25} toneMapped={false} />
      </mesh>
      <group position={[0, PLINTH, 0]}>
        {id === 'saturn' && <Saturn />}
        {id === 'shuttle' && heroShown && (
          <Suspense fallback={null}>
            <Stack />
          </Suspense>
        )}
        {(id === 'early' || id === 'reuse') && <Made id={id} />}
      </group>
      {/* 名前と高さの札（台の前） */}
      <group position={[Math.sin(face) * (r + 2.4), 0, Math.cos(face) * (r + 2.4)]} rotation-y={face}>
        {[-1.3, 1.3].map((px) => (
          <mesh key={px} position={[px, 0.8, -0.16]} castShadow>
            <boxGeometry args={[0.14, 1.6, 0.14]} />
            <meshStandardMaterial color="#4a4a4a" />
          </mesh>
        ))}
        <mesh position={[0, 1.75, 0.02]} rotation-x={-0.22}>
          <planeGeometry args={[3.4, 1.7]} />
          <meshBasicMaterial map={plate} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.75, -0.03]} rotation-x={-0.22}>
          <boxGeometry args={[3.6, 1.86, 0.06]} />
          <meshStandardMaterial color="#3d4350" />
        </mesh>
      </group>
    </group>
  )
}

/** 庭の入口の門（上に名前） */
function Gate() {
  const sign = useMemo(() => signTexture([{ text: ui().earthTown.world.garden, size: 104, color: '#e9dcc0', track: 0.22 }], 1024, 200, '#2b2f35', '#e9dcc0', { serif: true, frame: '#a88a52', grain: 0.8 }), [])
  useEffect(() => () => sign.dispose(), [sign])
  const g = GARDEN.gate
  return (
    <group position={[g.x, 0, g.z + 3]}>
      {[-4.4, 4.4].map((x) => (
        <mesh key={x} position={[x, 2.6, 0]} castShadow>
          <boxGeometry args={[0.7, 5.2, 0.7]} />
          <meshStandardMaterial color="#e9e2d4" roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 5.5, 0]} castShadow>
        <boxGeometry args={[10.2, 1.5, 0.5]} />
        <meshStandardMaterial color="#2d4a6e" roughness={0.7} />
      </mesh>
      <mesh position={[0, 5.5, 0.26]}>
        <planeGeometry args={[7.4, 1.3]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </group>
  )
}

export function RocketGarden({ paving }: { paving: THREE.Texture }) {
  const W = GARDEN.x1 - GARDEN.x0
  const D = GARDEN.z1 - GARDEN.z0
  const floor = useMemo(() => {
    const t = paving.clone()
    t.repeat.set(W / 3, D / 3)
    t.needsUpdate = true
    return t
  }, [paving, W, D])
  const lane = useMemo(() => {
    const t = paving.clone()
    t.repeat.set((LANE.x1 - LANE.x0) / 3, (LANE.z1 - LANE.z0 + 6) / 3)
    t.needsUpdate = true
    return t
  }, [paving])
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[(GARDEN.x0 + GARDEN.x1) / 2, 0.035, (GARDEN.z0 + GARDEN.z1) / 2]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={floor} color="#e2d9c8" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(LANE.x0 + LANE.x1) / 2, 0.045, (LANE.z0 + LANE.z1) / 2 + 3]} receiveShadow>
        <planeGeometry args={[LANE.x1 - LANE.x0, LANE.z1 - LANE.z0 + 6]} />
        <meshStandardMaterial map={lane} color="#d8ccb4" roughness={0.9} />
      </mesh>
      <Gate />
      {ROCKETS.map((r) => (
        <Rocket key={r.id} {...r} />
      ))}
    </group>
  )
}

useGLTF.preload(SATURN_URL)
