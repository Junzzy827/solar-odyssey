import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Sky, useGLTF } from '@react-three/drei'
import { ui } from '../../i18n'
import { lowMemory } from '../../state/quality'
import { EXHIBITS, earthNow, useEarthTown, type ExhibitId } from '../../state/earthTown'
import { BENCHES, COLUMNS, EXHIBIT_AT, LAUNCH_PAD, MUSEUM, MUSEUM_IN, ROAD, WALK_W, houses, trees, walls } from './townLayout'

// 地球の町の動かない物：空・地面・通り・家・木・宇宙の博物館（中の展示）と、遠くの発射台のロケット。

const base = import.meta.env.BASE_URL
const SATURN_URL = `${base}models/saturn.glb`
const STACK_URL = `${base}models/shuttle-stack.glb`
const PAD_URL = `${base}models/launchpad.glb`

/** 太陽の向き（午前、南東の高め） */
export const SUN_DIR = new THREE.Vector3(0.45, 0.78, 0.42).normalize()

const texCache = new Map<string, THREE.Texture>()
function parkTex(name: string, repeat: number) {
  const key = `${name}:${repeat}`
  let t = texCache.get(key)
  if (!t) {
    t = new THREE.TextureLoader().load(`${base}textures/park/${name}.jpg`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat, repeat)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    texCache.set(key, t)
  }
  return t
}

/** 文字の看板の画像（canvas） */
function signTexture(lines: { text: string; size: number; color?: string; bold?: boolean }[], w = 1024, h = 256, bg = '#f4efe4', fg = '#2b2620') {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const total = lines.reduce((a, l) => a + l.size * 1.25, 0)
  let y = (h - total) / 2
  for (const l of lines) {
    y += l.size * 0.625
    g.fillStyle = l.color ?? fg
    g.font = `${l.bold ? '700' : '500'} ${l.size}px "Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif`
    g.fillText(l.text, w / 2, y, w - 40)
    y += l.size * 0.625
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** 家の壁の画像（窓 2 つ・下にドア。どの面にも同じ絵） */
function houseTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  const win = (x: number, y: number) => {
    g.fillStyle = '#e9e4da'
    g.fillRect(x - 4, y - 4, 56, 64)
    g.fillStyle = '#5d7486'
    g.fillRect(x, y, 48, 56)
    g.fillStyle = '#e9e4da'
    g.fillRect(x + 22, y, 4, 56)
    g.fillRect(x, y + 26, 48, 4)
  }
  win(40, 40)
  win(168, 40)
  win(40, 150)
  g.fillStyle = '#6b4a35'
  g.fillRect(168, 150, 48, 106)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Ground() {
  const grass = useMemo(() => parkTex('grass', 260), [])
  const asphalt = useMemo(() => parkTex('asphalt', 1), [])
  const paving = useMemo(() => parkTex('paving', 1), [])
  const roadTex = useMemo(() => {
    const t = asphalt.clone()
    t.repeat.set((ROAD.x1 - ROAD.x0) / 8, 1)
    t.needsUpdate = true
    return t
  }, [asphalt])
  const walkTex = useMemo(() => {
    const t = paving.clone()
    t.repeat.set((ROAD.x1 - ROAD.x0) / 3, WALK_W / 3)
    t.needsUpdate = true
    return t
  }, [paving])
  const plazaTex = useMemo(() => {
    const t = paving.clone()
    t.repeat.set(52 / 3, 18 / 3)
    t.needsUpdate = true
    return t
  }, [paving])
  const pathTex = useMemo(() => {
    const t = paving.clone()
    t.repeat.set(1, 8)
    t.needsUpdate = true
    return t
  }, [paving])
  const L = ROAD.x1 - ROAD.x0
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        {/* 大きな三角 2 枚だと、近くで深さの計算があらく、床の下の芝が透ける。細かく分ける */}
        <planeGeometry args={[5200, 5200, 96, 96]} />
        {/* 通り・歩道・博物館の床より奥に描く（重なった所がちらつかないように） */}
        <meshStandardMaterial map={grass} color="#b7c89a" roughness={1} polygonOffset polygonOffsetFactor={4} polygonOffsetUnits={4} />
      </mesh>
      {/* 通り */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, ROAD.z]} receiveShadow>
        <planeGeometry args={[L, ROAD.half * 2]} />
        <meshStandardMaterial map={roadTex} color="#8a8a8a" roughness={0.95} />
      </mesh>
      {/* まん中の白い線（点線） */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, ROAD.z]}>
        <planeGeometry args={[L, 0.16]} />
        <meshBasicMaterial color="#e8e2d0" />
      </mesh>
      {/* 歩道 */}
      {[ROAD.z - ROAD.half - WALK_W / 2, ROAD.z + ROAD.half + WALK_W / 2].map((z) => (
        <mesh key={z} rotation-x={-Math.PI / 2} position={[0, 0.04, z]} receiveShadow>
          <planeGeometry args={[L, WALK_W]} />
          <meshStandardMaterial map={walkTex} color="#d9d2c4" roughness={0.9} />
        </mesh>
      ))}
      {/* 博物館の前の広場 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.035, (MUSEUM.z1 + ROAD.z - ROAD.half - WALK_W) / 2]} receiveShadow>
        <planeGeometry args={[52, ROAD.z - ROAD.half - WALK_W - MUSEUM.z1]} />
        <meshStandardMaterial map={plazaTex} color="#e6dccb" roughness={0.9} />
      </mesh>
      {/* 向かいの広場の小道 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 38]} receiveShadow>
        <planeGeometry args={[3, 24]} />
        <meshStandardMaterial map={pathTex} color="#d8ccb4" roughness={0.9} />
      </mesh>
    </group>
  )
}

function Houses() {
  const list = useMemo(() => houses(), [])
  const { body, roof } = useMemo(() => {
    const wallMat = new THREE.MeshStandardMaterial({ map: houseTexture(), roughness: 0.9 })
    const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.8 })
    const bodyG = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    // 切妻の屋根：x 方向に長い三角の柱（幅 1・高さ 1・奥行き 1、少しはみ出す）
    const s = new THREE.Shape()
    s.moveTo(-0.56, 0)
    s.lineTo(0.56, 0)
    s.lineTo(0, 1)
    s.closePath()
    const roofG = new THREE.ExtrudeGeometry(s, { depth: 1.08, bevelEnabled: false }).translate(0, 0, -0.54)
    roofG.rotateY(Math.PI / 2)
    const body = new THREE.InstancedMesh(bodyG, wallMat, list.length)
    const roof = new THREE.InstancedMesh(roofG, roofMat, list.length)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    list.forEach((h, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw)
      m.compose(new THREE.Vector3(h.x, 0, h.z), q, new THREE.Vector3(h.w, h.h, h.d))
      body.setMatrixAt(i, m)
      body.setColorAt(i, c.setHex(h.wall))
      // 屋根の棟は通りに平行（家の幅の向き）
      m.compose(new THREE.Vector3(h.x, h.h, h.z), q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)), new THREE.Vector3(h.d, 2.2 + h.seed * 1.2, h.w))
      roof.setMatrixAt(i, m)
      roof.setColorAt(i, c.setHex(h.roof))
    })
    for (const im of [body, roof]) {
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
    }
    return { body, roof }
  }, [list])
  useEffect(
    () => () => {
      for (const im of [body, roof]) {
        im.geometry.dispose()
        ;(im.material as THREE.MeshStandardMaterial).map?.dispose()
        ;(im.material as THREE.Material).dispose()
      }
    },
    [body, roof],
  )
  return (
    <>
      <primitive object={body} />
      <primitive object={roof} />
    </>
  )
}

function Trees() {
  const list = useMemo(() => trees(), [])
  const { trunk, crown } = useMemo(() => {
    const trunkG = new THREE.CylinderGeometry(0.16, 0.24, 3, 7).translate(0, 1.5, 0)
    const crownG = new THREE.IcosahedronGeometry(1.9, 1).translate(0, 4.2, 0)
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ map: parkTex('bark', 1), color: '#8a7a68', roughness: 1 }), list.length)
    const crown = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: '#5f8a45', roughness: 0.95, flatShading: true }), list.length * 2)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    list.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, 0, t.z), q.identity(), new THREE.Vector3(t.s, t.s, t.s))
      trunk.setMatrixAt(i, m)
      for (let k = 0; k < 2; k++) {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7 + k)
        const s = t.s * (k ? 0.72 : 1)
        m.compose(new THREE.Vector3(t.x + (k ? 0.5 : 0), k ? 1.1 * t.s : 0, t.z + (k ? -0.3 : 0)), q, new THREE.Vector3(s, s * 0.9, s))
        crown.setMatrixAt(i * 2 + k, m)
        crown.setColorAt(i * 2 + k, c.setHSL(0.26 + ((i * 7 + k) % 5) * 0.012, 0.42, 0.36 + ((i * 3 + k) % 4) * 0.03))
      }
    })
    for (const im of [trunk, crown]) {
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
    }
    return { trunk, crown }
  }, [list])
  return (
    <>
      <primitive object={trunk} />
      <primitive object={crown} />
    </>
  )
}

function Benches() {
  return (
    <>
      {BENCHES.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation-y={b.yaw}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[1.8, 0.08, 0.5]} />
            <meshStandardMaterial map={parkTex('planks', 1)} color="#b08a62" />
          </mesh>
          <mesh position={[0, 0.8, 0.22]} castShadow>
            <boxGeometry args={[1.8, 0.4, 0.06]} />
            <meshStandardMaterial map={parkTex('planks', 1)} color="#b08a62" />
          </mesh>
          {[-0.75, 0.75].map((x) => (
            <mesh key={x} position={[x, 0.22, 0]}>
              <boxGeometry args={[0.08, 0.45, 0.45]} />
              <meshStandardMaterial color="#3a3a3a" />
            </mesh>
          ))}
        </group>
      ))}
    </>
  )
}

// ---- 博物館 ---------------------------------------------------------------------------------

function Museum() {
  useEarthTown((s) => s.phase)
  const m = MUSEUM
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3ede2', roughness: 0.85 }), [])
  const inner = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3efe8', roughness: 0.9 }), [])
  const floor = useMemo(() => {
    // みがいた石の床（模様なし。展示が目立つように）
    return new THREE.MeshStandardMaterial({ color: '#d9d3c7', roughness: 0.32, metalness: 0.05 })
  }, [m])
  const sign = useMemo(
    () => signTexture([{ text: ui().earthTown.museumName, size: 108, bold: true }, { text: ui().earthTown.museumSub, size: 48, color: '#7a6a55' }], 1024, 300, '#e9dfcc'),
    [],
  )
  const timeline = useMemo(
    () =>
      signTexture(
        [{ text: ui().earthTown.timelineTitle, size: 64, bold: true }, ...ui().earthTown.timeline.map((t) => ({ text: t, size: 40 }))],
        1024,
        720,
        '#203048',
        '#f1ead8',
      ),
    [],
  )
  const W = m.x1 - m.x0
  const porchZ = m.z1 + m.porch
  const wallGeo = walls().slice(0, 6)
  return (
    <group>
      {/* 中の床 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.1, (m.z0 + m.z1) / 2]} receiveShadow material={floor}>
        <planeGeometry args={[W, m.z1 - m.z0]} />
      </mesh>
      {/* 壁（入口の上も） */}
      {wallGeo.map((b, i) => {
        const y0 = b.y0 ?? 0
        return (
          <mesh key={i} position={[(b.x0 + b.x1) / 2, (y0 + b.h) / 2, (b.z0 + b.z1) / 2]} castShadow receiveShadow material={stone}>
            <boxGeometry args={[b.x1 - b.x0, b.h - y0, b.z1 - b.z0]} />
          </mesh>
        )
      })}
      {/* 内側の壁の色（外の石とは別の、明るい壁紙）：内側に薄い板を貼る */}
      {[
        [0, (MUSEUM_IN.z0 + 0.02), W - 1.3, 0],
        [MUSEUM_IN.x0 + 0.02, (m.z0 + m.z1) / 2, m.z1 - m.z0 - 1.3, Math.PI / 2],
        [MUSEUM_IN.x1 - 0.02, (m.z0 + m.z1) / 2, m.z1 - m.z0 - 1.3, -Math.PI / 2],
      ].map(([x, z, w, yaw], i) => (
        <mesh key={i} position={[x, m.h / 2, z]} rotation-y={yaw} material={inner} receiveShadow>
          <planeGeometry args={[w, m.h]} />
        </mesh>
      ))}
      {/* 屋根と軒 */}
      <mesh position={[0, m.h + 0.4, (m.z0 + porchZ) / 2]} castShadow receiveShadow material={stone}>
        <boxGeometry args={[W + 1.2, 0.8, porchZ - m.z0 + 0.6]} />
      </mesh>
      {/* 前の三角の破風 */}
      <mesh position={[0, m.h + 0.8, porchZ + 0.2]} castShadow material={stone}>
        <extrudeGeometry args={[pediment(W * 0.5 + 0.6, 3), { depth: 0.6, bevelEnabled: false }]} />
      </mesh>
      {/* 柱 */}
      {COLUMNS.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]}>
          <mesh position={[0, m.h / 2, 0]} castShadow receiveShadow material={stone}>
            <cylinderGeometry args={[0.48, 0.55, m.h, 20]} />
          </mesh>
          <mesh position={[0, 0.25, 0]} material={stone}>
            <boxGeometry args={[1.4, 0.5, 1.4]} />
          </mesh>
          <mesh position={[0, m.h - 0.25, 0]} material={stone}>
            <boxGeometry args={[1.4, 0.5, 1.4]} />
          </mesh>
        </group>
      ))}
      {/* 柱廊の床（少し高い石の段） */}
      <mesh position={[0, 0.06, m.z1 + m.porch / 2]} receiveShadow material={stone}>
        <boxGeometry args={[W + 1.2, 0.12, m.porch]} />
      </mesh>
      {/* 名前の看板（入口の上） */}
      <mesh position={[0, 8.6, m.z1 + 0.02]}>
        <planeGeometry args={[16, 4.7]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* 中：天井の明かり（光る板） */}
      {[-12, 0, 12].map((x) =>
        [-40, -28, -16].map((z) => (
          <mesh key={`${x}${z}`} position={[x, m.h - 0.05, z]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[6, 3]} />
            <meshBasicMaterial color="#fff8e8" />
          </mesh>
        )),
      )}
      <pointLight position={[0, 9, -16]} intensity={60} distance={30} decay={1.6} color="#fff1dc" />
      <pointLight position={[0, 9, -38]} intensity={80} distance={34} decay={1.6} color="#fff1dc" />
      {/* 奥の壁：人類の宇宙への旅（年表） */}
      <mesh position={[-14.5, 5.6, MUSEUM_IN.z0 + 0.06]}>
        <planeGeometry args={[11, 7.7]} />
        <meshBasicMaterial map={timeline} toneMapped={false} />
      </mesh>
      {EXHIBITS.map((id) => (
        <Exhibit key={id} id={id} />
      ))}
    </group>
  )
}

function pediment(halfW: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-halfW, 0)
  s.lineTo(halfW, 0)
  s.lineTo(0, h)
  s.closePath()
  return s
}

/** 展示の台・模型・名札。近くにいるときは、台のまわりの輪が光る */
function Exhibit({ id }: { id: ExhibitId }) {
  const e = EXHIBIT_AT[id]
  const near = useEarthTown((s) => s.near === id)
  const ring = useRef<THREE.MeshBasicMaterial>(null)
  const plate = useMemo(() => {
    const x = ui().earthTown.exhibit[id]
    return signTexture([{ text: x.title, size: 84, bold: true }, { text: x.year, size: 44, color: '#5b5040' }], 1024, 256, '#f7f1e4')
  }, [id])
  useFrame(() => {
    if (ring.current) ring.current.opacity = near ? 0.55 + 0.35 * Math.sin(earthNow() * 4) : 0.18
  })
  return (
    <group position={[e.x, 0, e.z]} rotation-y={e.yaw}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[e.r, e.r + 0.15, 0.6, 40]} />
        <meshStandardMaterial color="#3d4350" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.62, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[e.r - 0.25, e.r - 0.05, 48]} />
        <meshBasicMaterial ref={ring} color="#7fd4ff" transparent opacity={0.2} toneMapped={false} />
      </mesh>
      {/* 名札（台の前、見る人の側） */}
      <group position={[0, 0, e.r + 0.9]}>
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[0.08, 1.1, 0.08]} />
          <meshStandardMaterial color="#4a4a4a" />
        </mesh>
        <mesh position={[0, 1.2, 0]} rotation-x={-0.5}>
          <planeGeometry args={[2.2, 0.55]} />
          <meshBasicMaterial map={plate} toneMapped={false} />
        </mesh>
      </group>
      {id === 'apollo17' && <SaturnModel />}
      {id === 'shuttle' && <StackModel />}
      {id === 'iss' && <IssModel />}
    </group>
  )
}

function SaturnModel() {
  const g = useGLTF(SATURN_URL)
  const obj = useMemo(() => g.scene.clone(true), [g])
  useMemo(() => shadowAll(obj), [obj])
  // 本物 110.6 m → 約 10.5 m
  return <primitive object={obj} position={[0, 0.6, 0]} scale={0.095} />
}

function StackModel() {
  const g = useGLTF(STACK_URL)
  const obj = useMemo(() => {
    const o = g.scene.clone(true)
    // 発射のときの形（立てた形）で、まん中を台の上に
    const box = new THREE.Box3().setFromObject(o)
    const c = box.getCenter(new THREE.Vector3())
    o.position.set(-c.x, -box.min.y, -c.z)
    const w = new THREE.Group()
    w.add(o)
    return w
  }, [g])
  useMemo(() => shadowAll(obj), [obj])
  // 本物 約 56 m → 約 8 m
  return <primitive object={obj} position={[0, 0.6, 0]} scale={0.14} />
}

/** ISS の模型（展示用の簡単な形：トラス・太陽電池の翼・つながったモジュール）。天井からつるす */
function IssModel() {
  const g = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += dt * 0.08
  })
  const panel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a3f6a', metalness: 0.4, roughness: 0.35, emissive: '#0a1528' }), [])
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d8d6d0', metalness: 0.3, roughness: 0.5 }), [])
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9a45a', metalness: 0.6, roughness: 0.4 }), [])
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
        {[
          [0, 0.0, -0.9, 1.6],
          [0, 0.0, 0.7, 1.4],
          [0, 0.0, 2.0, 1.2],
          [0, 0.0, -2.3, 1.2],
        ].map(([x, y, z, l], i) => (
          <mesh key={i} position={[x, y - 0.55, z]} rotation-x={Math.PI / 2} material={i === 1 ? gold : metal} castShadow>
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

function shadowAll(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
    }
  })
}

// ---- 遠くの発射台と、ときどきの打ち上げ ---------------------------------------------------------

/** 打ち上げの間隔（秒）と、はじめの打ち上げ（町に入ってから） */
const LAUNCH_EVERY = 150
const FIRST_LAUNCH = 28

export const padLaunch = { t: 0, flying: false }

function LaunchSite() {
  const pad = useGLTF(PAD_URL)
  const rocket = useGLTF(SATURN_URL)
  const padObj = useMemo(() => {
    const o = pad.scene.clone(true)
    // 広い敷地の地面（Site）は使わない（町の地面と重なる）
    o.getObjectByName('Site')?.removeFromParent()
    return o
  }, [pad])
  const rocketObj = useMemo(() => rocket.scene.clone(true), [rocket])
  const rocketG = useRef<THREE.Group>(null)
  const flame = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Sprite>(null)
  const smoke = useRef<THREE.Group>(null)
  const glowTex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,250,220,1)')
    r.addColorStop(0.3, 'rgba(255,190,90,0.7)')
    r.addColorStop(1, 'rgba(255,120,30,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }, [])
  const puffs = useMemo(() => Array.from({ length: 36 }, () => ({ y: 0, age: -1, x: 0, z: 0, s: 1 })), [])
  const t0 = useRef(earthNow())
  const lastPuff = useRef(0)
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const T = earthNow() - t0.current - FIRST_LAUNCH
    // 打ち上げの周期：0..60 秒 上がる、60..LAUNCH_EVERY 秒 次の機体が台にある
    const k = T < 0 ? -1 : T % LAUNCH_EVERY
    const flying = k >= 0 && k < 60
    if (flying && !padLaunch.flying) useEarthTown.setState({ launchNote: earthNow() })
    padLaunch.flying = flying
    padLaunch.t = k
    // 高さ：はじめの数秒は台の上でエンジンをふかし、そのあと加速（約 1.6 m/s²）
    const lift = Math.max(0, k - 4)
    const h = flying ? 0.8 * lift * lift : 0
    if (rocketG.current) {
      rocketG.current.position.y = h
      // 上がるにつれて東（右）へ倒れていく
      rocketG.current.rotation.z = flying ? -Math.min(0.9, (lift / 60) ** 2 * 1.1) : 0
      rocketG.current.visible = !flying || h < 9000
    }
    const on = flying ? Math.min(1, k / 2) : 0
    if (flame.current) {
      flame.current.visible = on > 0
      flame.current.scale.set(1, 0.6 + on * (1 + Math.sin(earthNow() * 30) * 0.08) * (h > 200 ? 1.8 : 1), 1)
    }
    if (glow.current) {
      glow.current.visible = on > 0
      glow.current.scale.setScalar(36 + 30 * on + Math.min(120, h * 0.03))
    }
    // 煙：上がっているあいだ、うしろに玉を残す
    if (flying && k - lastPuff.current > 0.35 && rocketG.current) {
      lastPuff.current = k
      const p = puffs.find((q) => q.age < 0) ?? puffs[0]
      const v = new THREE.Vector3(0, -6, 0).applyEuler(rocketG.current.rotation).add(rocketG.current.position)
      Object.assign(p, { x: v.x, y: Math.max(8, v.y), z: v.z, age: 0, s: h < 50 ? 28 : 16 })
    }
    if (!flying && k > 0) lastPuff.current = 0
    if (smoke.current)
      smoke.current.children.forEach((c, i) => {
        const p = puffs[i]
        if (p.age >= 0) p.age += dt
        if (p.age > 50) p.age = -1
        c.visible = p.age >= 0
        if (!c.visible) return
        c.position.set(p.x + p.age * 1.5, p.y + p.age * 0.4, p.z)
        c.scale.setScalar(p.s * (1 + p.age * 0.12))
        ;((c as THREE.Mesh).material as THREE.MeshLambertMaterial).opacity = Math.max(0, 0.75 - p.age / 60)
      })
  })
  return (
    <group position={[LAUNCH_PAD.x, 13.8, LAUNCH_PAD.z]} rotation-y={-0.6}>
      <primitive object={padObj} />
      <group ref={rocketG}>
        <primitive object={rocketObj} />
        <mesh ref={flame} position={[0, -12, 0]} rotation-x={Math.PI}>
          <coneGeometry args={[5.5, 26, 16, 1, true]} />
          <meshBasicMaterial color="#ffc46b" transparent opacity={0.85} toneMapped={false} depthWrite={false} />
        </mesh>
        <sprite ref={glow} position={[0, -14, 0]}>
          <spriteMaterial map={glowTex} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
      <group ref={smoke} position={[0, -13.8, 0]}>
        {puffs.map((_, i) => (
          <mesh key={i} visible={false}>
            <icosahedronGeometry args={[1, 1]} />
            <meshLambertMaterial color="#e9e6e0" transparent opacity={0.7} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** 遠くの丘（地平線がまっ平らにならないように） */
function Hills() {
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(2400, 2400, 1, 96, 1, true)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0) {
        pos.setY(i, 0)
        continue
      }
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      pos.setY(i, 40 + 60 * (0.5 + 0.5 * Math.sin(a * 5 + 1)) * (0.6 + 0.4 * Math.sin(a * 13)))
    }
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#7d9470" side={THREE.BackSide} roughness={1} fog />
    </mesh>
  )
}

export function EarthWorld() {
  const { scene } = useThree()
  const small = lowMemory()
  const sun = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    const was = scene.fog
    scene.fog = new THREE.Fog('#cfdbe6', 300, 2600)
    scene.background = new THREE.Color('#a9c6e2')
    return () => {
      scene.fog = was
      scene.background = null
    }
  }, [scene])
  // 影は自分のまわりだけ（影のカメラを自分について動かす）
  useFrame(({ camera }) => {
    const s = sun.current
    if (!s) return
    const c = camera.position
    target.position.set(c.x, 0, c.z)
    s.position.copy(SUN_DIR).multiplyScalar(120).add(target.position)
    s.target = target
    target.updateMatrixWorld()
  })
  return (
    <>
      <Sky sunPosition={SUN_DIR.clone().multiplyScalar(1000).toArray()} turbidity={4} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.8} distance={4000} />
      <hemisphereLight args={['#dfeaf6', '#7d7462', 1.1]} />
      <directionalLight
        ref={sun}
        intensity={2.4}
        color="#fff3e0"
        castShadow
        shadow-mapSize={small ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={320}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <primitive object={target} />
      <Ground />
      <Hills />
      <Houses />
      <Trees />
      <Benches />
      <Museum />
      <LaunchSite />
    </>
  )
}

useGLTF.preload(SATURN_URL)
