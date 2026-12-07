import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FIND_COLOR, FIND_IDS, findRocket, useEarthTown, type FindId } from '../../state/earthTown'
import { earthWalker } from './EarthActors'
import { chime } from './earthSound'
import { FIND_AT, groundAt } from './townLayout'

// 段階 5：道中の小さな発見。ラリーで通る道のそばに、ミニロケット（高さ 45 cm のおもちゃ）が 6 つかくれている。
// そばを通ると拾って、謎解き用紙に並ぶ。印や光は付けない（物のかげから色がのぞくだけ）。

/** 拾える近さ（m） */
export const FIND_REACH = 1.25

function MiniRocket({ id, white, dark }: { id: FindId; white: THREE.Material; dark: THREE.Material }) {
  const at = FIND_AT[id]
  const color = useMemo(() => new THREE.MeshStandardMaterial({ color: FIND_COLOR[id], roughness: 0.45 }), [id])
  useEffect(() => () => color.dispose(), [color])
  return (
    <group position={[at.x, groundAt(at.x, at.z), at.z]}>
      {/* 胴・先・帯・窓・3 枚の羽根・噴射口 */}
      <mesh position={[0, 0.2, 0]} material={white} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.24, 14]} />
      </mesh>
      <mesh position={[0, 0.385, 0]} material={color} castShadow>
        <coneGeometry args={[0.055, 0.13, 14]} />
      </mesh>
      <mesh position={[0, 0.13, 0]} material={color}>
        <cylinderGeometry args={[0.057, 0.057, 0.04, 14]} />
      </mesh>
      <mesh position={[0, 0.25, 0.05]} material={dark}>
        <sphereGeometry args={[0.02, 8, 6]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} rotation-y={(i * Math.PI * 2) / 3 + 0.5}>
          <mesh position={[0.085, 0.1, 0]} rotation-z={-0.35} material={color} castShadow>
            <boxGeometry args={[0.07, 0.13, 0.012]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.06, 0]} material={dark}>
        <cylinderGeometry args={[0.03, 0.045, 0.05, 10]} />
      </mesh>
    </group>
  )
}

export function EarthFinds() {
  const finds = useEarthTown((s) => s.finds)
  const m = useMemo(
    () => ({
      white: new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2a3140', roughness: 0.6 }),
    }),
    [],
  )
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m])
  useFrame(() => {
    const s = useEarthTown.getState()
    // ラリーカードをもらってから。場面（はじまり・表彰式・打ち上げの日）のあいだは拾わない
    if (s.phase !== 'town' || !s.passport || s.intro || s.cere || s.show || s.vrOn) return
    for (const id of FIND_IDS) {
      if (s.finds[id]) continue
      const at = FIND_AT[id]
      if (Math.hypot(earthWalker.x - at.x, earthWalker.z - at.z) < FIND_REACH) {
        findRocket(id)
        chime()
        break
      }
    }
  })
  return (
    <>
      {FIND_IDS.map((id) => (finds[id] ? null : <MiniRocket key={id} id={id} white={m.white} dark={m.dark} />))}
    </>
  )
}
