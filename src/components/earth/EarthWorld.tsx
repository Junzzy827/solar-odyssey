import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Sky, useGLTF } from '@react-three/drei'
import { ui } from '../../i18n'
import { lowMemory } from '../../state/quality'
import { EXHIBITS, earthNow, useEarthTown, type ExhibitId } from '../../state/earthTown'
import { BENCHES, COLUMNS, EXHIBIT_AT, MUSEUM, MUSEUM_IN, ROAD, WALK_W, houses, trees, walls } from './townLayout'
import { signTexture } from './earthSigns'
import { RocketGarden } from './RocketGarden'
import { EarthLaunch } from './EarthLaunch'
import { EarthDecor } from './EarthDecor'

// 地球の町の動かない物：空・地面・通り・家・木・宇宙の博物館（中の展示）と、遠くの発射台のロケット。

const base = import.meta.env.BASE_URL
const SATURN_URL = `${base}models/saturn.glb`
const STACK_URL = `${base}models/shuttle-stack.glb`

/** 太陽の向き（朝、南東の低め：博物館の正面に日が当たり、影が長くのびる） */
export const SUN_DIR = new THREE.Vector3(0.36, 0.56, 0.75).normalize()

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

/**
 * 家の壁の画像。左半分が正面（まん中にドア、両側と 2 階に窓）、右半分が横と裏（窓 4 つ）。
 * 白い壁に描いて、家ごとの色を掛ける（窓わく・ドアは色が変わりにくい濃さにしてある）
 */
function houseTexture() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 1024, 512)
  // 壁のかすかなむら（のっぺりしないように）
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${i % 2 ? 0 : 255},${i % 2 ? 0 : 255},${i % 2 ? 0 : 255},0.035)`
    g.fillRect(Math.random() * 1024, Math.random() * 512, 6 + Math.random() * 40, 2)
  }
  // 土台の石
  g.fillStyle = '#b9b2a6'
  g.fillRect(0, 474, 1024, 38)
  const win = (x: number, y: number, w = 78, h = 96, box = true) => {
    g.fillStyle = '#fbf8f1'
    g.fillRect(x - 8, y - 8, w + 16, h + 16)
    const sky = g.createLinearGradient(0, y, 0, y + h)
    sky.addColorStop(0, '#6f8ea6')
    sky.addColorStop(1, '#34495a')
    g.fillStyle = sky
    g.fillRect(x, y, w, h)
    // カーテン
    g.fillStyle = 'rgba(255,250,235,0.55)'
    g.fillRect(x, y, w * 0.2, h)
    g.fillRect(x + w * 0.8, y, w * 0.2, h)
    g.fillStyle = '#fbf8f1'
    g.fillRect(x + w / 2 - 3, y, 6, h)
    g.fillRect(x, y + h * 0.45, w, 6)
    // 窓の下の台と、花の箱
    g.fillStyle = '#d9d2c4'
    g.fillRect(x - 12, y + h + 8, w + 24, 8)
    if (box) {
      g.fillStyle = '#7a5a40'
      g.fillRect(x - 4, y + h - 6, w + 8, 14)
      for (let i = 0; i < 7; i++) {
        g.fillStyle = ['#e2543a', '#f2c14e', '#e88bb0', '#ffffff'][i % 4]
        g.beginPath()
        g.arc(x + 4 + i * (w / 7), y + h - 8, 6, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = '#4f7d3a'
      g.fillRect(x - 2, y + h - 3, w + 4, 4)
    }
  }
  // 正面（左半分）：2 階に窓 3 つ、1 階はドアの両側に窓
  for (const x of [70, 217, 364]) win(x, 60)
  win(60, 280, 96, 110)
  win(356, 280, 96, 110)
  g.fillStyle = '#fbf8f1'
  g.fillRect(206, 262, 100, 212)
  g.fillStyle = '#5b3a2a'
  g.fillRect(216, 272, 80, 202)
  g.fillStyle = '#6f4a36'
  g.fillRect(226, 284, 60, 70)
  g.fillRect(226, 366, 60, 96)
  g.fillStyle = '#e8c15a'
  g.beginPath()
  g.arc(284, 376, 5, 0, Math.PI * 2)
  g.fill()
  // 横・裏（右半分）：窓 4 つ
  for (const x of [512 + 110, 512 + 320]) {
    win(x, 60, 78, 96, false)
    win(x, 290, 78, 96, false)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** 家の箱（1×1×1、底が y = 0）。正面（+z）は画像の左半分、横と裏は右半分、上と下は壁の白い所 */
function houseBox() {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const uv = g.attributes.uv
  // BoxGeometry の面の順：+x, -x, +y, -y, +z, -z（4 頂点ずつ）
  for (let f = 0; f < 6; f++)
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i
      const u = uv.getX(k)
      if (f === 4) uv.setX(k, u * 0.5)
      else if (f === 2 || f === 3) uv.setXY(k, 0.52, 0.02)
      else uv.setX(k, 0.5 + u * 0.5)
    }
  return g
}

function Ground() {
  const grass = useMemo(() => parkTex('grass', 1100), [])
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
        <meshStandardMaterial map={roadTex} color="#d6d6d6" roughness={0.95} />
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
  const { body, roof, extra } = useMemo(() => {
    const wallMat = new THREE.MeshStandardMaterial({ map: houseTexture(), roughness: 0.9 })
    const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.8 })
    const bodyG = houseBox()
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
    // 小物（箱）：煙突、玄関の段とひさし、前の生け垣 2 つ
    const PER = 5
    const extra = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), list.length * PER)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    const v = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    list.forEach((h, i) => {
      const roofH = 2.2 + h.seed * 1.2
      const qy = new THREE.Quaternion().setFromAxisAngle(up, h.yaw)
      const put = (k: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number | string) => {
        v.set(x, 0, z).applyQuaternion(qy)
        m.compose(new THREE.Vector3(h.x + v.x, y, h.z + v.z), qy, new THREE.Vector3(sx, sy, sz))
        extra.setMatrixAt(i * PER + k, m)
        extra.setColorAt(i * PER + k, c.set(color))
      }
      put(0, h.w * 0.27, h.h + roofH * 0.3, -h.d * 0.1, 0.75, roofH * 0.75 + 0.5, 0.75, '#9a5a48')
      put(1, 0, 0, h.d / 2 + 0.45, 1.8, 0.2, 0.9, '#c9c2b6')
      put(2, 0, h.h * 0.5, h.d / 2 + 0.5, 2.3, 0.14, 1.0, h.roof)
      put(3, -h.w * 0.3, 0, h.d / 2 + 2.6, h.w * 0.36, 0.85, 0.7, i % 3 ? '#4f7a3c' : '#5d8a47')
      put(4, h.w * 0.3, 0, h.d / 2 + 2.6, h.w * 0.36, 0.85, 0.7, i % 3 ? '#4f7a3c' : '#5d8a47')
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw)
      m.compose(new THREE.Vector3(h.x, 0, h.z), q, new THREE.Vector3(h.w, h.h, h.d))
      body.setMatrixAt(i, m)
      body.setColorAt(i, c.setHex(h.wall))
      // 屋根の棟は通りに平行（家の幅の向き）
      m.compose(new THREE.Vector3(h.x, h.h, h.z), q.multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2)), new THREE.Vector3(h.d, roofH, h.w))
      roof.setMatrixAt(i, m)
      roof.setColorAt(i, c.setHex(h.roof))
    })
    for (const im of [body, roof, extra]) {
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
    }
    return { body, roof, extra }
  }, [list])
  useEffect(
    () => () => {
      for (const im of [body, roof, extra]) {
        im.geometry.dispose()
        ;(im.material as THREE.MeshStandardMaterial).map?.dispose()
        ;(im.material as THREE.Material).dispose()
      }
    },
    [body, roof, extra],
  )
  return (
    <>
      <primitive object={body} />
      <primitive object={roof} />
      <primitive object={extra} />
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
    () => signTexture([{ text: ui().earthTown.museumName, size: 190, bold: true, color: '#4a3f30' }, { text: ui().earthTown.museumSub, size: 70, color: '#8a7a62' }], 2048, 360, '#f3ede2'),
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
        <extrudeGeometry args={[pediment(W * 0.5 + 0.6, 4.5), { depth: 0.6, bevelEnabled: false }]} />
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
      {/* 名前（正面の三角の破風に） */}
      <mesh position={[0, m.h + 2.15, porchZ + 0.82]}>
        <planeGeometry args={[12, 2.11]} />
        <meshStandardMaterial map={sign} roughness={0.85} />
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

export function EarthWorld() {
  const { scene } = useThree()
  const small = lowMemory()
  const sun = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    const was = scene.fog
    scene.fog = new THREE.Fog('#cfdbe6', 260, 3200)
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
      <EarthDecor />
      <Houses />
      <Trees />
      <Benches />
      <Museum />
      <RocketGarden paving={parkTex('paving', 1)} />
      <EarthLaunch />
    </>
  )
}

useGLTF.preload(SATURN_URL)
