import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { radialGlowTexture } from '../radialGlow'
import { LAMPS, MUSEUM, ROAD } from './townLayout'

// 地球の町のかざり：道のふち石・横断歩道・街灯・花だん・博物館の旗、遠くの丘と天文台、雲。

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: { p: [number, number, number]; s?: [number, number, number]; yaw?: number; color?: THREE.ColorRepresentation }[], shadow = true) {
  const im = new THREE.InstancedMesh(geo, mat, items.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  const up = new THREE.Vector3(0, 1, 0)
  items.forEach((it, i) => {
    q.setFromAxisAngle(up, it.yaw ?? 0)
    m.compose(new THREE.Vector3(...it.p), q, new THREE.Vector3(...(it.s ?? [1, 1, 1])))
    im.setMatrixAt(i, m)
    if (it.color !== undefined) im.setColorAt(i, c.set(it.color))
  })
  im.castShadow = shadow
  im.receiveShadow = true
  im.computeBoundingSphere()
  return im
}

function Street() {
  const objs = useMemo(() => {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const L = ROAD.x1 - ROAD.x0
    const stone = new THREE.MeshStandardMaterial({ color: '#cfc9bd', roughness: 0.9 })
    const curbs = instanced(box, stone, [
      { p: [0, 0, ROAD.z - ROAD.half - 0.12], s: [L, 0.14, 0.24] },
      { p: [0, 0, ROAD.z + ROAD.half + 0.12], s: [L, 0.14, 0.24] },
    ])
    // 横断歩道（博物館の前）
    const white = new THREE.MeshBasicMaterial({ color: '#ece7d8' })
    const stripes = instanced(
      new THREE.PlaneGeometry(0.55, ROAD.half * 2 - 0.6).rotateX(-Math.PI / 2),
      white,
      Array.from({ length: 9 }, (_, i) => ({ p: [-4.4 + i * 1.1, 0.034, ROAD.z] as [number, number, number] })),
      false,
    )
    // 街灯：柱・うで・明かり
    const metal = new THREE.MeshStandardMaterial({ color: '#39424d', roughness: 0.5, metalness: 0.6 })
    const poles = instanced(
      new THREE.CylinderGeometry(0.07, 0.1, 5.2, 8).translate(0, 2.6, 0),
      metal,
      LAMPS.map((l) => ({ p: [l.x, 0, l.z] as [number, number, number] })),
    )
    const arms = instanced(
      box,
      metal,
      LAMPS.map((l) => ({ p: [l.x, 5.1, l.z + (l.z < ROAD.z ? 0.5 : -0.5)] as [number, number, number], s: [0.08, 0.08, 1.1] as [number, number, number] })),
    )
    const lampMat = new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffe9b0', emissiveIntensity: 0.35, roughness: 0.4 })
    const heads = instanced(
      new THREE.SphereGeometry(0.2, 12, 8),
      lampMat,
      LAMPS.map((l) => ({ p: [l.x, 5.02, l.z + (l.z < ROAD.z ? 1.0 : -1.0)] as [number, number, number], s: [1.4, 0.6, 1.4] as [number, number, number] })),
      false,
    )
    // 花だん（博物館の前の広場の両側）と、花
    const soil = new THREE.MeshStandardMaterial({ color: '#6b5440', roughness: 1 })
    const beds: { p: [number, number, number]; s: [number, number, number] }[] = []
    const flowers: { p: [number, number, number]; s: [number, number, number]; color: string }[] = []
    const cols = ['#e2543a', '#f2c14e', '#e88bb0', '#ffffff', '#b58be8', '#ff8f4f']
    let n = 0
    for (const bx of [-17, -9, 9, 17]) {
      beds.push({ p: [bx, 0, 4], s: [5, 0.35, 2.2] })
      for (let i = 0; i < 26; i++) {
        const fx = bx - 2.2 + ((i * 37) % 44) / 10
        const fz = 3.2 + ((i * 53) % 17) / 10
        const sc = 0.22 + ((i * 7) % 5) * 0.03
        flowers.push({ p: [fx, 0.42 + ((i * 3) % 4) * 0.05, fz], s: [sc, sc * 0.8, sc], color: cols[(n++ + (bx > 0 ? 2 : 0)) % cols.length] })
      }
    }
    const bedMesh = instanced(box, soil, beds)
    const flowerMesh = instanced(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), flowers, false)
    const leaves = instanced(
      box,
      new THREE.MeshStandardMaterial({ color: '#4f7d3a', roughness: 1 }),
      [-17, -9, 9, 17].map((bx) => ({ p: [bx, 0.3, 4] as [number, number, number], s: [4.8, 0.14, 2.0] as [number, number, number] })),
      false,
    )
    return [curbs, stripes, poles, arms, heads, bedMesh, flowerMesh, leaves]
  }, [])
  useEffect(
    () => () => {
      for (const o of objs) {
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
      }
    },
    [objs],
  )
  return (
    <>
      {objs.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </>
  )
}

/** 博物館の正面の段と、柱のあいだの旗（ロケット・月・土星・星の絵） */
function MuseumFront() {
  const m = MUSEUM
  const W = m.x1 - m.x0
  const porchZ = m.z1 + m.porch
  const banners = useMemo(() => {
    const draw = (bg: string, icon: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 768
      const g = c.getContext('2d')!
      g.fillStyle = bg
      g.fillRect(0, 0, 256, 768)
      g.fillStyle = 'rgba(255,255,255,0.14)'
      for (let i = 0; i < 40; i++) {
        g.beginPath()
        g.arc(((i * 97) % 240) + 8, ((i * 211) % 740) + 14, 1.5 + (i % 3), 0, Math.PI * 2)
        g.fill()
      }
      g.save()
      g.translate(128, 330)
      icon(g)
      g.restore()
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      return t
    }
    return [
      draw('#b4432c', (g) => {
        // ロケット
        g.fillStyle = '#fff6e6'
        g.beginPath()
        g.moveTo(0, -150)
        g.quadraticCurveTo(52, -60, 40, 90)
        g.lineTo(-40, 90)
        g.quadraticCurveTo(-52, -60, 0, -150)
        g.fill()
        g.fillStyle = '#ffd27a'
        g.beginPath()
        g.moveTo(-40, 50)
        g.lineTo(-84, 120)
        g.lineTo(-40, 100)
        g.moveTo(40, 50)
        g.lineTo(84, 120)
        g.lineTo(40, 100)
        g.fill()
        g.fillStyle = '#2d4a6e'
        g.beginPath()
        g.arc(0, -40, 20, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#ffb347'
        g.beginPath()
        g.moveTo(-26, 96)
        g.lineTo(0, 190)
        g.lineTo(26, 96)
        g.fill()
      }),
      draw('#2d4a6e', (g) => {
        // 月
        g.fillStyle = '#f2ecd8'
        g.beginPath()
        g.arc(0, 0, 86, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#2d4a6e'
        g.beginPath()
        g.arc(36, -22, 74, 0, Math.PI * 2)
        g.fill()
      }),
      draw('#2f6d62', (g) => {
        // 輪のある星
        g.fillStyle = '#f2d79a'
        g.beginPath()
        g.arc(0, 0, 62, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = '#fff6e6'
        g.lineWidth = 12
        g.beginPath()
        g.ellipse(0, 0, 112, 30, -0.35, 0, Math.PI * 2)
        g.stroke()
      }),
      draw('#c08a2a', (g) => {
        // 星
        g.fillStyle = '#fff6e6'
        g.beginPath()
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 40 : 96
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        g.fill()
      }),
    ]
  }, [])
  useEffect(() => () => banners.forEach((b) => b.dispose()), [banners])
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6dfd2', roughness: 0.9 }), [])
  return (
    <group>
      {/* 柱廊の前の、低い石の段 */}
      <mesh position={[0, 0.035, porchZ + 0.9]} receiveShadow material={stone}>
        <boxGeometry args={[W + 3, 0.07, 1.8]} />
      </mesh>
      {/* 旗（壁の前、柱のあいだ） */}
      {[-19.5, -12, 12, 19.5].map((x, i) => (
        <group key={x} position={[x, 0, m.z1 + 0.12]}>
          <mesh position={[0, 6.2, 0]}>
            <planeGeometry args={[2.3, 6.9]} />
            <meshStandardMaterial map={banners[i]} roughness={0.9} />
          </mesh>
          <mesh position={[0, 9.75, 0.03]}>
            <boxGeometry args={[2.6, 0.12, 0.12]} />
            <meshStandardMaterial color="#5b4a36" />
          </mesh>
        </group>
      ))}
      {/* 入口のガラスのとびら（開いたまま）とわく */}
      {[-1, 1].map((sd) => (
        <group key={sd} position={[sd * (m.door / 2 - 0.05), 0, m.z1 + 0.05]} rotation-y={sd * -1.25}>
          <mesh position={[sd * -0.75, 2.5, 0]}>
            <boxGeometry args={[1.5, 4.9, 0.06]} />
            <meshStandardMaterial color="#9fc4d8" transparent opacity={0.28} roughness={0.1} metalness={0.3} />
          </mesh>
          <mesh position={[sd * -0.75, 4.98, 0]}>
            <boxGeometry args={[1.56, 0.1, 0.1]} />
            <meshStandardMaterial color="#3d4350" />
          </mesh>
          <mesh position={[sd * -1.5, 2.5, 0]}>
            <boxGeometry args={[0.08, 5, 0.1]} />
            <meshStandardMaterial color="#3d4350" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 遠くの丘（2 重）と、丘の上の天文台（あとで行ける場所）、町はずれの工場 */
function Far() {
  const hills = useMemo(() => {
    const ring = (R: number, lo: number, hi: number, f1: number, f2: number, ph: number) => {
      const g = new THREE.CylinderGeometry(R, R, 1, 120, 1, true)
      const pos = g.attributes.position
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 0) {
          pos.setY(i, -4)
          continue
        }
        const a = Math.atan2(pos.getZ(i), pos.getX(i))
        const n = 0.5 + 0.5 * Math.sin(a * f1 + ph)
        pos.setY(i, lo + (hi - lo) * n * (0.55 + 0.45 * Math.sin(a * f2 + ph * 2)))
      }
      g.computeVertexNormals()
      return g
    }
    return { near: ring(1250, 30, 150, 4, 11, 0.7), far: ring(2300, 90, 330, 3, 7, 2.1) }
  }, [])
  useEffect(
    () => () => {
      hills.near.dispose()
      hills.far.dispose()
    },
    [hills],
  )
  return (
    <group>
      <mesh geometry={hills.far}>
        <meshBasicMaterial color="#a9bfd0" side={THREE.BackSide} fog={false} />
      </mesh>
      <mesh geometry={hills.near}>
        <meshStandardMaterial color="#7f9a70" side={THREE.BackSide} roughness={1} />
      </mesh>
      {/* 丘の上の天文台（北東） */}
      <group position={[430, 0, -330]}>
        <mesh position={[0, 14, 0]} scale={[1, 0.34, 1]} receiveShadow>
          <sphereGeometry args={[150, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#86a372" roughness={1} />
        </mesh>
        <mesh position={[0, 68, 0]}>
          <cylinderGeometry args={[11, 11, 9, 24]} />
          <meshStandardMaterial color="#efe9dc" roughness={0.8} />
        </mesh>
        <mesh position={[0, 72.5, 0]}>
          <sphereGeometry args={[11, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#f8f8f4" roughness={0.35} metalness={0.2} />
        </mesh>
        <mesh position={[0, 78, 6]} rotation-x={0.6}>
          <boxGeometry args={[3, 9, 0.6]} />
          <meshStandardMaterial color="#39424d" />
        </mesh>
      </group>
      {/* 発射台のそばの組み立て工場（大きな箱の建物） */}
      <group position={[-470, 0, -360]} rotation-y={0.5}>
        <mesh position={[0, 26, 0]}>
          <boxGeometry args={[70, 52, 46]} />
          <meshStandardMaterial color="#e3e6ea" roughness={0.8} />
        </mesh>
        <mesh position={[0, 30, 23.1]}>
          <planeGeometry args={[18, 44]} />
          <meshStandardMaterial color="#8a97a6" roughness={0.6} />
        </mesh>
        <mesh position={[-52, 9, 4]}>
          <boxGeometry args={[34, 18, 38]} />
          <meshStandardMaterial color="#cfd4da" roughness={0.8} />
        </mesh>
        <mesh position={[0, 46, 23.2]}>
          <planeGeometry args={[60, 5]} />
          <meshStandardMaterial color="#1d8f9c" />
        </mesh>
      </group>
    </group>
  )
}

/** 雲（やわらかい白い丸を、いくつか重ねて高い空に） */
function Clouds() {
  const tex = useMemo(
    () =>
      radialGlowTexture([
        [0, 255, 255, 255, 0.95],
        [0.5, 255, 255, 255, 0.7],
        [1, 255, 255, 255, 0],
      ]),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  const puffs = useMemo(() => {
    const out: { p: [number, number, number]; s: [number, number] }[] = []
    let seed = 7
    const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    for (let c = 0; c < 9; c++) {
      const a = r() * Math.PI * 2
      const R = 900 + r() * 900
      const cx = Math.cos(a) * R
      const cz = Math.sin(a) * R
      const cy = 420 + r() * 260
      const n = 4 + Math.floor(r() * 4)
      for (let i = 0; i < n; i++) {
        const s = 170 + r() * 190
        out.push({ p: [cx + (i - n / 2) * 110 + r() * 40, cy + r() * 50, cz + r() * 60], s: [s * 1.5, s * 0.72] })
      }
    }
    return out
  }, [])
  return (
    <group>
      {puffs.map((c, i) => (
        <sprite key={i} position={c.p} scale={[c.s[0], c.s[1], 1]}>
          <spriteMaterial map={tex} transparent depthWrite={false} fog={false} opacity={0.85} />
        </sprite>
      ))}
    </group>
  )
}

export function EarthDecor() {
  return (
    <>
      <Street />
      <MuseumFront />
      <Far />
      <Clouds />
    </>
  )
}
