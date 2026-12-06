import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CHEST_SPOTS, useEarthTown } from '../../state/earthTown'
import { radialGlowTexture } from '../radialGlow'
import { CHEST_AT, OLD_FURNITURE, groundAt } from './townLayout'

// 宇宙VRラリー 段階 3b：町の宝箱（遊ぶたびに場所が変わる）と、古い天文台の星図の光。
// 宝箱は、6 つの答えがそろって場所が決まってから出る。開けるとふたが開いたまま。
// 星図は、カギを持っているあいだは金色にゆっくり光り、合言葉を言えたら明るく光ったままになる。

function useGlow() {
  const tex = useMemo(() => radialGlowTexture([[0, 1, 0.85, 0.45, 0.9], [0.45, 1, 0.75, 0.3, 0.32], [1, 1, 0.6, 0.2, 0]]), [])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/** 宝箱（木の箱に、金の帯と錠前。ふたは奥のちょうつがいで開く） */
function Chest({ spot, open }: { spot: (typeof CHEST_SPOTS)[number]; open: boolean }) {
  const c = CHEST_AT[spot]
  const y = groundAt(c.x, c.z)
  const glow = useGlow()
  const lid = useRef<THREE.Group>(null)
  const halo = useRef<THREE.Sprite>(null)
  const m = useMemo(
    () => ({
      wood: new THREE.MeshStandardMaterial({ color: '#7a4a22', roughness: 0.75 }),
      band: new THREE.MeshStandardMaterial({ color: '#d9a640', roughness: 0.35, metalness: 0.85 }),
      inside: new THREE.MeshStandardMaterial({ color: '#2a170b', roughness: 0.9 }),
      gold: new THREE.MeshStandardMaterial({ color: '#ffd36a', emissive: '#ffb02e', emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.8 }),
    }),
    [],
  )
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m])
  useFrame(({ clock }, dt) => {
    const want = open ? -1.9 : 0
    if (lid.current) lid.current.rotation.x += (want - lid.current.rotation.x) * Math.min(1, dt * 3)
    if (halo.current) {
      const k = 0.75 + Math.sin(clock.elapsedTime * 2.4) * 0.25
      halo.current.scale.setScalar((open ? 1.4 : 2.2) * k)
      ;(halo.current.material as THREE.SpriteMaterial).opacity = open ? 0.35 : 0.75
    }
  })
  const W = 0.8
  const D = 0.5
  const H = 0.42
  return (
    <group position={[c.x, y, c.z]} rotation-y={c.yaw}>
      {/* 箱 */}
      <mesh position={[0, H / 2, 0]} material={m.wood} castShadow>
        <boxGeometry args={[W, H, D]} />
      </mesh>
      <mesh position={[0, H - 0.005, 0]} rotation-x={-Math.PI / 2} material={m.inside}>
        <planeGeometry args={[W - 0.06, D - 0.06]} />
      </mesh>
      {/* 金の帯（左右）と錠前 */}
      {[-W / 2 + 0.1, W / 2 - 0.1].map((x) => (
        <mesh key={x} position={[x, H / 2, 0]} material={m.band}>
          <boxGeometry args={[0.06, H + 0.01, D + 0.01]} />
        </mesh>
      ))}
      <mesh position={[0, H - 0.08, D / 2 + 0.012]} material={m.band}>
        <boxGeometry args={[0.12, 0.14, 0.03]} />
      </mesh>
      {/* ふた（奥のふちを軸に開く。半円柱） */}
      <group ref={lid} position={[0, H, -D / 2]}>
        <group position={[0, 0, D / 2]}>
          <mesh rotation-z={Math.PI / 2} material={m.wood} castShadow>
            <cylinderGeometry args={[D / 2, D / 2, W, 16, 1, false, 0, Math.PI]} />
          </mesh>
          {[-W / 2 + 0.1, W / 2 - 0.1].map((x) => (
            <mesh key={x} position={[x, 0, 0]} rotation-z={Math.PI / 2} material={m.band}>
              <cylinderGeometry args={[D / 2 + 0.008, D / 2 + 0.008, 0.06, 16, 1, false, 0, Math.PI]} />
            </mesh>
          ))}
        </group>
      </group>
      {/* 開けたら：中の金色のカギ */}
      {open && (
        <mesh position={[0, H - 0.04, 0]} rotation={[-Math.PI / 2, 0, 0.5]} material={m.gold}>
          <torusGeometry args={[0.06, 0.018, 8, 20]} />
        </mesh>
      )}
      {/* 遠くからも見つけやすい光 */}
      <sprite ref={halo} position={[0, H + 0.35, 0]}>
        <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

/** 古い天文台の机の上の星図が光る（カギを持っている・合言葉を言えた） */
function ChartGlow({ lit }: { lit: boolean }) {
  const glow = useGlow()
  const ref = useRef<THREE.Mesh>(null)
  const tb = OLD_FURNITURE.table
  useFrame(({ clock }) => {
    if (!ref.current) return
    const mat = ref.current.material as THREE.MeshBasicMaterial
    mat.opacity = lit ? 0.85 : 0.35 + Math.sin(clock.elapsedTime * 2) * 0.2
  })
  return (
    <mesh ref={ref} position={[tb.x - 0.05, 0.968, tb.z + 0.02]} rotation={[-Math.PI / 2, 0, 0.08]}>
      <planeGeometry args={[1.8, 1.5]} />
      <meshBasicMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

export function EarthTreasure() {
  const chest = useEarthTown((s) => s.chest)
  const key = useEarthTown((s) => s.key)
  const chart = useEarthTown((s) => s.chart)
  return (
    <>
      {chest >= 0 && <Chest spot={CHEST_SPOTS[chest]} open={key} />}
      {key && <ChartGlow lit={chart} />}
    </>
  )
}
