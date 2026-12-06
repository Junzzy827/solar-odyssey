import { useEffect, useMemo } from 'react'
import { PHOTO_LOOK, farHaze } from './EarthPhotoSky'
import { drawSign } from './earthSigns'
import { ui } from '../../i18n'
import * as THREE from 'three'
import { useEarthTown } from '../../state/earthTown'
import { radialGlowTexture } from '../radialGlow'
import { ASSEMBLY, LAMPS, LAUNCH_PAD, MUSEUM, ROAD } from './townLayout'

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

/** 打ち上げウィーク（町の一大イベント）：通りの上のガーランド（三角の小旗）と、街灯の柱のたての旗。junji 2026-12-06 */
function LaunchWeek() {
  const objs = useMemo(() => {
    const out: THREE.Object3D[] = []
    // ガーランド：南の街灯 → 北の街灯 → 南の街灯…と、通りの上をジグザグに渡す
    const south = LAMPS.filter((l) => l.z < ROAD.z && Math.abs(l.x) <= 84).sort((a, b) => a.x - b.x)
    const north = LAMPS.filter((l) => l.z > ROAD.z && Math.abs(l.x) <= 84).sort((a, b) => a.x - b.x)
    const ends: THREE.Vector3[] = []
    for (const l of [...south, ...north].sort((a, b) => a.x - b.x)) ends.push(new THREE.Vector3(l.x, 4.75, l.z))
    const cord: number[] = []
    const flags: { p: THREE.Vector3; yaw: number; c: string }[] = []
    const cols = ['#c8352b', '#f3efe2', '#2a4f8f', '#e9b93a']
    const SAG = 0.85
    const at = (a: THREE.Vector3, b: THREE.Vector3, t: number) => new THREE.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - SAG * 4 * t * (1 - t))
    let n = 0
    for (let i = 0; i + 1 < ends.length; i++) {
      const a = ends[i]
      const b = ends[i + 1]
      const N = 24
      for (let k = 0; k < N; k++) {
        const p = at(a, b, k / N)
        const q = at(a, b, (k + 1) / N)
        cord.push(p.x, p.y, p.z, q.x, q.y, q.z)
      }
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      const yaw = Math.atan2(-(b.z - a.z), b.x - a.x)
      const count = Math.floor((len - 1.2) / 0.62)
      for (let k = 0; k < count; k++) {
        const t = (0.6 + k * 0.62) / len
        flags.push({ p: at(a, b, t), yaw, c: cols[n++ % cols.length] })
      }
    }
    const line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cord, 3)), new THREE.LineBasicMaterial({ color: '#3b3a36' }))
    out.push(line)
    // 小旗：上の辺が縄にそう、下向きの三角
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.46, 0], 3))
    tri.computeVertexNormals()
    const flagMesh = instanced(
      tri,
      new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }),
      flags.map((f) => ({ p: [f.p.x, f.p.y, f.p.z] as [number, number, number], yaw: f.yaw, color: f.c })),
      false,
    )
    flagMesh.receiveShadow = false
    out.push(flagMesh)
    // 街灯の柱のたての旗（2 種類を交互に）。通りに向かって張り出す
    const words = ui().earthTown.world.launchWeek
    const flagTex = (i: number) => {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 640
      const g = c.getContext('2d')!
      g.fillStyle = i ? '#1f3d73' : '#b8322a'
      g.fillRect(0, 0, 256, 640)
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.fillRect(0, 0, 256, 18)
      g.fillRect(0, 622, 256, 18)
      // 星 or ロケット
      g.save()
      g.translate(128, 200)
      g.fillStyle = '#f6efdc'
      if (i) {
        for (let k = 0; k < 5; k++) {
          const r = k ? 34 : 70
          const x = k ? Math.cos(k * 1.3) * 72 : 0
          const y = k ? Math.sin(k * 1.3) * 60 : 0
          g.beginPath()
          for (let j = 0; j < 10; j++) {
            const a = -Math.PI / 2 + (j * Math.PI) / 5
            const rr = j % 2 ? r * 0.42 : r
            g.lineTo(x + Math.cos(a) * rr * (k ? 0.45 : 1), y + Math.sin(a) * rr * (k ? 0.45 : 1))
          }
          g.fill()
        }
      } else {
        g.beginPath()
        g.moveTo(0, -110)
        g.quadraticCurveTo(34, -50, 28, 60)
        g.lineTo(-28, 60)
        g.quadraticCurveTo(-34, -50, 0, -110)
        g.fill()
        g.beginPath()
        g.moveTo(-28, 20)
        g.lineTo(-58, 84)
        g.lineTo(-28, 70)
        g.moveTo(28, 20)
        g.lineTo(58, 84)
        g.lineTo(28, 70)
        g.fill()
        g.fillStyle = '#f2b13c'
        g.beginPath()
        g.moveTo(-18, 66)
        g.quadraticCurveTo(0, 130, 18, 66)
        g.fill()
      }
      g.restore()
      g.save()
      g.translate(0, 360)
      drawSign(g, [{ text: words[i][0], size: 46, track: 0.06, gap: 0.5, bold: true }, { text: words[i][1], size: 22, track: 0.16 }], 256, 230, null, '#f6efdc', { pad: 18 })
      g.restore()
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      return t
    }
    const plane = new THREE.PlaneGeometry(0.9, 2.25)
    const near = LAMPS.filter((l) => Math.abs(l.x) <= 108)
    for (const i of [0, 1]) {
      const mat = new THREE.MeshStandardMaterial({ map: flagTex(i), roughness: 0.9, side: THREE.DoubleSide })
      const mine = near.filter((_, k) => k % 2 === i)
      // 柱から、通りのほうへ 0.55 m 張り出す。面は通りを横切る向き（通りを歩くと正面に見える）
      out.push(instanced(plane, mat, mine.map((l) => ({ p: [l.x, 3.35, l.z + (l.z < ROAD.z ? 0.55 : -0.55)] as [number, number, number], yaw: Math.PI / 2 }))))
    }
    return out
  }, [])
  useEffect(
    () => () => {
      for (const o of objs) {
        const m = o as THREE.Mesh
        m.geometry.dispose()
        const mat = m.material as THREE.MeshStandardMaterial
        mat.map?.dispose()
        mat.dispose()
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

/** 博物館の前の広場の、柱の旗（ロケット・月・土星・星の絵） */
function MuseumFront() {
  const m = MUSEUM
  // 博物館の横断幕：落ち着いた色の布に、細い線の絵（線画）と、セリフ体の題と年。むかしの博物館の幕のように
  const banners = useMemo(() => {
    const words = ui().earthTown.world.banners
    const draw = (i: number, bg: string, icon: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 768
      const g = c.getContext('2d')!
      g.fillStyle = bg
      g.fillRect(0, 0, 256, 768)
      // 布のたて糸のような、ごく弱いすじ
      g.fillStyle = 'rgba(255,255,255,0.035)'
      for (let x = 0; x < 256; x += 6) g.fillRect(x, 0, 2, 768)
      g.strokeStyle = 'rgba(240,228,204,0.55)'
      g.lineWidth = 3
      g.strokeRect(16, 16, 224, 736)
      g.save()
      g.translate(128, 270)
      g.strokeStyle = '#f0e4cc'
      g.fillStyle = '#f0e4cc'
      g.lineWidth = 5
      g.lineJoin = 'round'
      icon(g)
      g.restore()
      g.fillStyle = '#f0e4cc'
      g.fillRect(98, 470, 60, 3)
      // 題と年（線の下）
      g.save()
      g.translate(0, 490)
      drawSign(g, [{ text: words[i][0], size: 40, track: 0.14, gap: 0.6 }, { text: words[i][1], size: 20, track: 0.2 }], 256, 160, null, '#f0e4cc', { serif: true, pad: 22 })
      g.restore()
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      return t
    }
    return [
      draw(0, '#7e3a2c', (g) => {
        // ロケット（線画）
        g.beginPath()
        g.moveTo(0, -130)
        g.quadraticCurveTo(40, -60, 32, 80)
        g.lineTo(-32, 80)
        g.quadraticCurveTo(-40, -60, 0, -130)
        g.stroke()
        g.beginPath()
        g.moveTo(-32, 40)
        g.lineTo(-66, 104)
        g.lineTo(-32, 92)
        g.moveTo(32, 40)
        g.lineTo(66, 104)
        g.lineTo(32, 92)
        g.stroke()
        g.beginPath()
        g.arc(0, -30, 14, 0, Math.PI * 2)
        g.stroke()
      }),
      draw(1, '#243650', (g) => {
        // 月（細い輪と、欠けた部分の線）
        g.beginPath()
        g.arc(0, 0, 84, 0, Math.PI * 2)
        g.stroke()
        g.beginPath()
        g.arc(-30, -20, 14, 0, Math.PI * 2)
        g.moveTo(40, 30)
        g.arc(28, 30, 12, 0, Math.PI * 2)
        g.moveTo(10, -46)
        g.arc(4, -46, 6, 0, Math.PI * 2)
        g.stroke()
      }),
      draw(2, '#34574f', (g) => {
        // 輪のある星
        g.beginPath()
        g.arc(0, 0, 54, 0, Math.PI * 2)
        g.stroke()
        g.beginPath()
        g.ellipse(0, 0, 104, 26, -0.35, 0, Math.PI * 2)
        g.stroke()
      }),
      draw(3, '#8a6a2e', (g) => {
        // 星（細い線の 8 本の光）
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2
          const r = i % 2 ? 46 : 92
          g.beginPath()
          g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12)
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
          g.stroke()
        }
      }),
    ]
  }, [])
  useEffect(() => () => banners.forEach((b) => b.dispose()), [banners])
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3e44', metalness: 0.6, roughness: 0.4 }), [])
  // 広場の街灯の柱に、たての旗（アメリカの博物館の前によくある、柱の旗）
  return (
    <group>
      {[-22, -13, 13, 22].map((x, i) => (
        <group key={x} position={[x, 0, m.z1 + 9]}>
          <mesh position={[0, 3.6, 0]} castShadow material={steel}>
            <cylinderGeometry args={[0.08, 0.11, 7.2, 10]} />
          </mesh>
          {[3.0, 6.7].map((y) => (
            <mesh key={y} position={[0.42, y, 0]} rotation-z={Math.PI / 2} material={steel}>
              <cylinderGeometry args={[0.025, 0.025, 0.85, 6]} />
            </mesh>
          ))}
          <mesh position={[0.62, 4.85, 0]} castShadow>
            <planeGeometry args={[1.2, 3.6]} />
            <meshStandardMaterial map={banners[i]} roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
          {/* 柱のてっぺんの灯 */}
          <mesh position={[0, 7.3, 0]} material={steel}>
            <cylinderGeometry args={[0.22, 0.12, 0.3, 12]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 遠くの低い林（フロリダは平らなので丘はない。北の陸側だけ。南は海）と、町はずれの工場 */
/** 町から見た発射台の方角（CylinderGeometry の頂点の角度 atan2(z, x) と同じ測り方） */
const PAD_DIR = Math.atan2(LAUNCH_PAD.z, LAUNCH_PAD.x)

function Far() {
  const night = useEarthTown((s) => s.night)
  const ring = useMemo(() => {
    const R = 1250
    const g = new THREE.CylinderGeometry(R, R, 1, 160, 1, true)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      // 南（+z、海のほう）は地面の下へかくす
      const land = pos.getZ(i) < R * 0.05
      if (pos.getY(i) < 0 || !land) {
        pos.setY(i, -6)
        continue
      }
      const hill = 14 + 10 * (0.5 + 0.5 * Math.sin(a * 23)) * (0.6 + 0.4 * Math.sin(a * 61 + 1))
      // 発射台の方角だけ木々が切れて、入り江（ラグーン）ごしに発射台が見える（本物の宇宙の海岸の町も、入り江ごしに見る）
      const off = Math.abs(Math.atan2(Math.sin(a - PAD_DIR), Math.cos(a - PAD_DIR)))
      pos.setY(i, THREE.MathUtils.lerp(3, hill, THREE.MathUtils.smoothstep(off, 0.035, 0.09)))
    }
    g.computeVertexNormals()
    return g
  }, [])
  useEffect(() => () => ring.dispose(), [ring])
  return (
    <group>
      <mesh geometry={ring}>
        <meshStandardMaterial color={night ? '#0e1528' : '#5f7a4f'} side={THREE.BackSide} roughness={1} />
      </mesh>
      {/* 木々の向こうの、平らな土地と入り江（発射場まで 15 km ほど。遠いので farHaze で空の色に近づく） */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.6, 0]}>
        <circleGeometry args={[15000, 64]} />
        <meshStandardMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color={night ? '#0b1222' : '#5a7148'} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} rotation-z={-PAD_DIR - Math.PI / 2} position={[LAUNCH_PAD.x * 0.55, -0.4, LAUNCH_PAD.z * 0.55]}>
        <planeGeometry args={[2600, 3200]} />
        <meshStandardMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color={night ? '#0a1424' : '#2f6177'} roughness={0.12} />
      </mesh>
      {/* 発射台のそばの組み立て工場：本物の大きさ（高さ 160 m）。4 km 先でも木々の上に大きく見える */}
      <group position={[ASSEMBLY.x, 0, ASSEMBLY.z]} rotation-y={ASSEMBLY.yaw}>
        <mesh position={[0, ASSEMBLY.h / 2, 0]}>
          <boxGeometry args={[ASSEMBLY.w, ASSEMBLY.h, ASSEMBLY.d]} />
          <meshStandardMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color="#dfe2e6" roughness={0.85} />
        </mesh>
        {/* 機体を出し入れする縦長の大扉（町のほうを向く面） */}
        {[-52, 52].map((x) => (
          <mesh key={x} position={[x, 66, ASSEMBLY.d / 2 + 0.5]}>
            <planeGeometry args={[30, 130]} />
            <meshStandardMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color="#8d98a5" roughness={0.6} />
          </mesh>
        ))}
        {/* となりの低い建物 */}
        <mesh position={[-ASSEMBLY.w / 2 - 50, 25, 10]}>
          <boxGeometry args={[100, 50, 110]} />
          <meshStandardMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color="#cdd2d8" roughness={0.85} />
        </mesh>
        {/* 上のほうの青緑の帯 */}
        <mesh position={[0, ASSEMBLY.h - 14, ASSEMBLY.d / 2 + 0.6]}>
          <planeGeometry args={[ASSEMBLY.w - 20, 12]} />
          <meshStandardMaterial onUpdate={(m: THREE.Material) => farHaze(m)} color="#1d8f9c" />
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
  const night = useEarthTown((s) => s.night)
  // 写真の空には本物の雲が写っているので、板の雲は出さない
  if (night || PHOTO_LOOK) return null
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
      <LaunchWeek />
      <MuseumFront />
      <Far />
      <Clouds />
    </>
  )
}
