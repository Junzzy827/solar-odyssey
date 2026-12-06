import { Suspense, useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { ui } from '../../i18n'
import { lowMemory } from '../../state/quality'
import { signTexture } from './earthSigns'
import { indoor } from './EarthHangar'
import { shrinkMaterial, shrinkTex } from './phoneTex'
import { GOGGLE_STANDS, VR_AT, goggleStandAt, type ExhibitSpot } from './townLayout'

// 宇宙VRラリー 段階 3：VR コーナー 2 つ（探査車・太陽系の部屋）と、6 つの VR の前に置く「VR ゴーグルの台」。
// ゴーグルは、使える素材が見つからなかったので形を組んで作った（白い本体・黒いガラスの前面・灰色のクッション・ベルト）。

const base = import.meta.env.BASE_URL
const ROVER_URL = `${base}models/rover-orv7.glb`
const DECK_H = 0.32

/** 丸い台（低い円柱）。上の面の色や画像は top で */
function Deck({ spot, top }: { spot: ExhibitSpot; top: THREE.Material }) {
  const side = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.6, metalness: 0.2 }), [])
  useEffect(() => () => side.dispose(), [side])
  return (
    <group position={[spot.x, 0, spot.z]}>
      <mesh position={[0, DECK_H / 2, 0]} material={side} receiveShadow>
        <cylinderGeometry args={[spot.r, spot.r + 0.06, DECK_H, 48]} />
      </mesh>
      <mesh position={[0, DECK_H + 0.002, 0]} rotation-x={-Math.PI / 2} material={top} receiveShadow>
        <circleGeometry args={[spot.r - 0.05, 48]} />
      </mesh>
    </group>
  )
}

/** 説明の札（台のふち、見る人の側） */
function Plate({ id, spot }: { id: 'rover' | 'planets'; spot: ExhibitSpot }) {
  const tex = useMemo(() => {
    const [title, line] = ui().earthTown.world.vrCorner[id]
    return signTexture([{ text: title, size: 64, track: 0.06, gap: 0.55 }, { text: line, size: 34, color: '#5b5040', track: 0.03 }], 1024, 256, '#f4efe4', '#24211d', { serif: true, align: 'left', pad: 52, ruleAfter: 0, ruleColor: '#b4532a', grain: 0.5 })
  }, [id])
  useEffect(() => () => tex.dispose(), [tex])
  const d = spot.r + 0.45
  const x = spot.x + Math.sin(spot.yaw) * d + Math.cos(spot.yaw) * 1.6
  const z = spot.z + Math.cos(spot.yaw) * d - Math.sin(spot.yaw) * 1.6
  return (
    <group position={[x, 0, z]} rotation-y={spot.yaw}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.06, 1, 0.06]} />
        <meshStandardMaterial color="#2a2d31" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.02, 0.02]} rotation-x={-0.5}>
        <planeGeometry args={[0.9, 0.225]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
    </group>
  )
}

/** エウロパの氷の地面（クリーム色の氷に、赤茶色の割れ目の筋） */
function iceTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#e6e0d4'
  g.fillRect(0, 0, 512, 512)
  let seed = 7
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '150,120,90'},${0.04 + r() * 0.05})`
    g.fillRect(r() * 512, r() * 512, 3 + r() * 14, 3 + r() * 14)
  }
  // 割れ目の筋（二重の線：エウロパの「リネア」）
  for (let i = 0; i < 16; i++) {
    let x = r() * 512
    let y = r() * 512
    const a0 = r() * Math.PI
    g.strokeStyle = `rgba(${120 + r() * 40},${62 + r() * 20},${40},${0.35 + r() * 0.35})`
    g.lineWidth = 1.5 + r() * 4
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 10; k++) {
      const a = a0 + (r() - 0.5) * 0.5
      x += Math.cos(a) * 40
      y += Math.sin(a) * 40
      g.lineTo(x, y)
    }
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function RoverModel({ spot }: { spot: ExhibitSpot }) {
  const g = useGLTF(ROVER_URL)
  const obj = useMemo(() => {
    const o = indoor(g.scene.clone(true), 0.5)
    if (lowMemory()) o.traverse((c) => (c as THREE.Mesh).isMesh && [(c as THREE.Mesh).material].flat().forEach((m) => shrinkMaterial(m, 512, 256)))
    // 床に置く（模型の一番下を台の上に）
    const box = new THREE.Box3().setFromObject(o)
    o.position.y -= box.min.y
    return o
  }, [g])
  return <primitive object={obj} position={[spot.x - 0.2, DECK_H, spot.z + 0.3]} rotation-y={spot.yaw - 0.7} />
}

function RoverCorner() {
  const spot = VR_AT.rover
  const top = useMemo(() => new THREE.MeshStandardMaterial({ map: iceTexture(), roughness: 0.55, color: '#ffffff' }), [])
  useEffect(
    () => () => {
      top.map?.dispose()
      top.dispose()
    },
    [top],
  )
  return (
    <group>
      <Deck spot={spot} top={top} />
      <Suspense fallback={null}>
        <RoverModel spot={spot} />
      </Suspense>
      <Plate id="rover" spot={spot} />
    </group>
  )
}

/** 太陽系の部屋：本当の大きさの比で、木星・土星・地球・火星（木星の半径 1.1 m） */
const PLANETS: { tex: string; r: number; x: number; z: number; ring?: boolean }[] = [
  { tex: '2k_jupiter.jpg', r: 1.1, x: -1.5, z: -0.9 },
  { tex: '2k_saturn.jpg', r: 0.92, x: 1.5, z: -0.5, ring: true },
  { tex: '2k_earth_daymap.jpg', r: 0.098, x: -0.1, z: 1.7 },
  { tex: '2k_mars.jpg', r: 0.052, x: 0.35, z: 1.95 },
]
function PlanetsCorner() {
  const spot = VR_AT.planets
  const top = useMemo(() => new THREE.MeshStandardMaterial({ color: '#141a2c', roughness: 0.4, metalness: 0.1 }), [])
  const mats = useMemo(() => {
    const loader = new THREE.TextureLoader()
    return PLANETS.map((p) => {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.9 })
      loader.load(`${base}textures/${p.tex}`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace
        shrinkTex(t, lowMemory() ? 256 : p.r > 0.5 ? 1024 : 256)
        m.map = t
        m.needsUpdate = true
      })
      return m
    })
  }, [])
  const ring = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false })
    new THREE.TextureLoader().load(`${base}textures/2k_saturn_ring_alpha.png`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace
      m.map = t
      m.needsUpdate = true
    })
    // 輪の画像は、内から外へ（横の 1 行）。輪の UV を半径に合わせる
    const geo = new THREE.RingGeometry(1.2, 2.25, 64, 1)
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      const l = Math.hypot(pos.getX(i), pos.getY(i))
      uv.setXY(i, (l - 1.2) / 1.05, 0.5)
    }
    return { m, geo }
  }, [])
  useEffect(
    () => () => {
      top.dispose()
      for (const m of [...mats, ring.m]) {
        m.map?.dispose()
        m.dispose()
      }
      ring.geo.dispose()
    },
    [top, mats, ring],
  )
  // 台の上の座標（spot.yaw の向きにそろえる：+z が見る人の側）
  return (
    <group>
      <Deck spot={spot} top={top} />
      <group position={[spot.x, DECK_H, spot.z]} rotation-y={spot.yaw}>
        {PLANETS.map((p, i) => {
          const lift = p.r > 0.5 ? 0.25 : 0.75
          return (
            <group key={p.tex} position={[p.x, 0, p.z]}>
              {/* 細い支え */}
              <mesh position={[0, lift / 2, 0]}>
                <cylinderGeometry args={[0.025, 0.05, lift, 8]} />
                <meshStandardMaterial color="#9aa2ad" metalness={0.7} roughness={0.35} />
              </mesh>
              <mesh position={[0, lift + p.r, 0]} rotation={[0.1, i * 0.7, p.ring ? 0.45 : 0.05]} material={mats[i]}>
                <sphereGeometry args={[p.r, p.r > 0.5 ? 48 : 20, p.r > 0.5 ? 32 : 14]} />
                {p.ring && <mesh rotation-x={-Math.PI / 2} geometry={ring.geo} material={ring.m} scale={p.r} />}
              </mesh>
            </group>
          )
        })}
      </group>
      <Plate id="planets" spot={spot} />
    </group>
  )
}

/** VR ゴーグル 1 つ（形を組んで作る。長さの単位は m、正面は +z） */
function Goggles() {
  const m = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: '#f2f3f5', roughness: 0.35, metalness: 0.05 }),
      glass: new THREE.MeshStandardMaterial({ color: '#0c0f14', roughness: 0.08, metalness: 0.6 }),
      foam: new THREE.MeshStandardMaterial({ color: '#3a3d44', roughness: 0.95 }),
      strap: new THREE.MeshStandardMaterial({ color: '#25282e', roughness: 0.8 }),
      glow: new THREE.MeshBasicMaterial({ color: '#7fd4ff' }),
    }),
    [],
  )
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m])
  return (
    <group>
      {/* 本体（角の丸い箱を、球を平たくしてまねる） */}
      <mesh material={m.body} scale={[0.1, 0.062, 0.052]}>
        <sphereGeometry args={[1, 24, 16]} />
      </mesh>
      {/* 前面の黒いガラス */}
      <mesh material={m.glass} position={[0, 0, 0.02]} scale={[0.094, 0.056, 0.036]}>
        <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 小さな光（センサー） */}
      {[-0.05, 0.05].map((x) => (
        <mesh key={x} material={m.glow} position={[x, 0.012, 0.056]}>
          <circleGeometry args={[0.006, 10]} />
        </mesh>
      ))}
      {/* 顔に当たるクッション */}
      <mesh material={m.foam} position={[0, 0, -0.045]} scale={[0.092, 0.054, 0.02]}>
        <sphereGeometry args={[1, 20, 12]} />
      </mesh>
      {/* ベルト（うしろへ回る輪） */}
      <mesh material={m.strap} position={[0, 0, -0.1]} scale={[1, 0.55, 1.15]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.092, 0.011, 8, 32, Math.PI]} />
      </mesh>
      <mesh material={m.strap} position={[0, 0.02, -0.1]} rotation-z={Math.PI / 2} rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.09, 0.009, 8, 24, Math.PI]} />
      </mesh>
    </group>
  )
}

/** VR ゴーグルの台：細い柱の上に、少し傾けたゴーグルと「VR」の札 */
function GoggleStand({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  const tex = useMemo(() => signTexture([{ text: ui().earthTown.world.vrStand, size: 92, track: 0.1, bold: true }], 512, 160, '#1d2a44', '#e8f4ff', { pad: 24 }), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group position={[x, 0, z]} rotation-y={yaw}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.24, 0.26, 0.06, 24]} />
        <meshStandardMaterial color="#2a2d31" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.045, 0.06, 0.95, 12]} />
        <meshStandardMaterial color="#c9ced6" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* ゴーグルを置く小さな皿 */}
      <mesh position={[0, 0.99, 0]}>
        <cylinderGeometry args={[0.23, 0.14, 0.05, 24]} />
        <meshStandardMaterial color="#2a2d31" metalness={0.4} roughness={0.5} />
      </mesh>
      <group position={[0, 1.1, 0]} rotation-x={-0.3} scale={1.7}>
        <Goggles />
      </group>
      {/* 皿のふちの光る輪（遠くからも「ここで VR」と分かるように） */}
      <mesh position={[0, 1.012, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.2, 0.23, 32]} />
        <meshBasicMaterial color="#7fd4ff" />
      </mesh>
      {/* 柱の前の「VR」の札 */}
      <mesh position={[0, 0.74, 0.07]}>
        <planeGeometry args={[0.42, 0.13]} />
        <meshStandardMaterial map={tex} roughness={0.6} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.25} />
      </mesh>
    </group>
  )
}

export function EarthVrCorners() {
  const stands = useMemo(() => GOGGLE_STANDS.map((id) => ({ id, ...goggleStandAt(id) })), [])
  return (
    <group>
      <RoverCorner />
      <PlanetsCorner />
      {stands.map((s) => (
        <GoggleStand key={s.id} x={s.x} z={s.z} yaw={s.yaw} />
      ))}
    </group>
  )
}
