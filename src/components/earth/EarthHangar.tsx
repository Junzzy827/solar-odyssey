import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ui } from '../../i18n'
import { useEarthTown } from '../../state/earthTown'
import { ARCH_CY, ARCH_R, CANOPY, CANOPY_POSTS, HUNG, MUSEUM, MUSEUM_IN, SKYLIGHT, SKYWALK, archY, plaqueAt, skywalkH, type Hung } from './townLayout'
import { SERIF, signTexture } from './earthSigns'
import { hallDim } from './oldRoomLight'

// 宇宙の博物館（格納庫）：スミソニアンの Udvar-Hazy センターやケネディ宇宙センターのアトランティス館のような、
// 丸い屋根の大きな格納庫。外は銀色の金属の屋根とたての波板、正面はガラスの壁とひさし。
// 中は、白い鉄骨のアーチ・みがいたコンクリートの床・暗めの壁。西の壁ぞいに高い通路（スカイウォーク）。
// 天井から、実物大の探査機・望遠鏡を吊る（下に説明板）。展示（体験への入り口）は EarthMuseumPlay。

const base = import.meta.env.BASE_URL
const HUNG_URL: Record<Hung['id'], string> = {
  hubble: `${base}models/hubble.glb`,
  voyager: `${base}models/probe-voyager.glb`,
  hayabusa2: `${base}models/probe-hayabusa2.glb`,
  cassini: `${base}models/probe-cassini.glb`,
}

/**
 * 館の中の大きな模型（シャトル・アポロ・探査機）を読むとき：主人公が出て、町の人を読み終えてから
 * （先に館に入ったら、すぐ読む）。スマホで、町の人の読み込みとぶつからないように
 */
export const museumModels = (s: { heroShown: boolean; peopleReady: boolean; inside: boolean }) => s.heroShown && (s.peopleReady || s.inside)

/** 館の中の物の、空の光（環境マップ）の強さ。外と同じ強さだと、屋根の下なのに外のように明るい */
export const INDOOR_ENV = 0.32

/** 読みこんだ模型の材質を、館の中の光に合わせる（材質は複製して、ほかの場面の模型に影響しない） */
export function indoor(o: THREE.Object3D, env = INDOOR_ENV) {
  o.traverse((c) => {
    const m = c as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = false
    m.receiveShadow = false
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    const out = mats.map((mm) => {
      const n = (mm as THREE.MeshStandardMaterial).clone()
      // 金属は空の映りこみで見えるので、少し強めに残す
      if ('envMapIntensity' in n) n.envMapIntensity = env + ((n as THREE.MeshStandardMaterial).metalness ?? 0) * 0.45
      return n
    })
    m.material = Array.isArray(m.material) ? out : out[0]
  })
  return o
}

// ---- 画像（canvas） -------------------------------------------------------------------------

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1]) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat[0], repeat[1])
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** 金属の屋根のたての継ぎ目（1 枚 = 幅 0.6 m の板 1 枚） */
const seamTex = () =>
  canvasTex(64, 64, (g) => {
    g.fillStyle = '#c4c9ce'
    g.fillRect(0, 0, 64, 64)
    g.fillStyle = '#8f969d'
    g.fillRect(0, 0, 4, 64)
    g.fillStyle = '#e4e8ec'
    g.fillRect(4, 0, 2, 64)
  })

/** たての波板（壁。1 枚 = 幅 0.3 m の波 1 つ） */
const corrugTex = () =>
  canvasTex(32, 32, (g) => {
    const grd = g.createLinearGradient(0, 0, 32, 0)
    grd.addColorStop(0, '#9aa1a8')
    grd.addColorStop(0.5, '#d2d6da')
    grd.addColorStop(1, '#9aa1a8')
    g.fillStyle = grd
    g.fillRect(0, 0, 32, 32)
  })

/** みがいたコンクリートの床：6 m ごとの目地と、うすいむら（1 枚 = 6 m 角） */
const floorTex = () =>
  canvasTex(512, 512, (g) => {
    g.fillStyle = '#9a9a96'
    g.fillRect(0, 0, 512, 512)
    let s = 11
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    // むらはうすく大きく（強いと 6 m ごとのくり返しが目立つ）
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '40,40,40'},${0.01 + rnd() * 0.018})`
      const r = 30 + rnd() * 90
      g.beginPath()
      g.arc(rnd() * 512, rnd() * 512, r, 0, 7)
      g.fill()
    }
    // みがいて出た細かい骨材（白と黒の粒）
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = rnd() < 0.6 ? `rgba(30,30,30,${0.06 + rnd() * 0.12})` : `rgba(235,232,225,${0.08 + rnd() * 0.14})`
      g.fillRect(rnd() * 512, rnd() * 512, 1.2, 1.2)
    }
    g.fillStyle = 'rgba(40,40,40,0.55)'
    g.fillRect(0, 0, 512, 3)
    g.fillRect(0, 0, 3, 512)
  })

/** 中の横の壁：たての断熱パネル（1 枚 = 幅 1 m、高さ 8 m）。下 1.2 m は傷よけの濃い腰板と、アルミの見切り */
const innerWallTex = () =>
  canvasTex(64, 512, (g) => {
    g.fillStyle = '#353a42'
    g.fillRect(0, 0, 64, 512)
    // パネルの中の、ゆるい明るさの差（上ほど少し明るい）
    const grd = g.createLinearGradient(0, 0, 0, 512)
    grd.addColorStop(0, 'rgba(255,255,255,0.05)')
    grd.addColorStop(1, 'rgba(0,0,0,0.04)')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 512)
    // 継ぎ目（影と光）
    g.fillStyle = '#22262c'
    g.fillRect(0, 0, 2, 512)
    g.fillStyle = 'rgba(255,255,255,0.08)'
    g.fillRect(2, 0, 1, 512)
    // 横の継ぎ目（4 m）
    g.fillStyle = 'rgba(20,22,26,0.6)'
    g.fillRect(0, 255, 64, 1)
    // 腰板と見切り
    g.fillStyle = '#23272d'
    g.fillRect(0, 512 - 77, 64, 77)
    g.fillStyle = '#9aa0a6'
    g.fillRect(0, 512 - 79, 64, 2)
  })

/** 天井の裏（デッキプレートの細かいすじ。1 枚 = 幅 1.2 m） */
const deckTex = () =>
  canvasTex(64, 64, (g) => {
    g.fillStyle = '#4a5058'
    g.fillRect(0, 0, 64, 64)
    for (let x = 0; x < 64; x += 16) {
      g.fillStyle = '#3a3f46'
      g.fillRect(x, 0, 8, 64)
    }
  })

// ---- 形 ------------------------------------------------------------------------------------

/** アーチの線の上の点（a = 角度、0 がてっぺん）。off：アーチから内（-）・外（+）へのずれ */
const archPt = (a: number, off = 0) => new THREE.Vector2(Math.sin(a) * (ARCH_R + off), ARCH_CY + Math.cos(a) * (ARCH_R + off))
const A0 = Math.asin((MUSEUM.x1 - MUSEUM.x0) / 2 / ARCH_R)

/** 丸い屋根（z0 から z1 まで）。off で屋根の外側・内側 */
function vaultGeometry(off: number, z0: number, z1: number, seg = 48, a0 = -A0, a1 = A0) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg
    const p = archPt(a, off)
    const arc = (a + A0) * (ARCH_R + off)
    for (const z of [z0, z1]) {
      pos.push(p.x, p.y, z)
      nor.push(Math.sin(a), Math.cos(a), 0)
      uv.push(z / 0.6, arc / 6)
    }
    if (i < seg) {
      const k = i * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** ガラスの屋根の鉄のわく：1 枚のふちだけ不透明（切り抜き） */
function paneTex() {
  const t = canvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, 128, 5)
    g.fillRect(0, 0, 5, 128)
    g.fillRect(0, 123, 128, 5)
    g.fillRect(123, 0, 5, 128)
    // 細い中のさん
    g.fillRect(0, 62, 128, 3)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** 正面・裏の壁の形（四角＋アーチ）。holes：ガラスの所（四角） */
function gableShape(holes: [number, number, number, number][] = []) {
  const s = new THREE.Shape()
  const hx = (MUSEUM.x1 - MUSEUM.x0) / 2
  s.moveTo(-hx, 0)
  s.lineTo(hx, 0)
  s.lineTo(hx, MUSEUM.h)
  for (let i = 1; i < 48; i++) {
    const a = A0 - (2 * A0 * i) / 48
    const p = archPt(a)
    s.lineTo(p.x, p.y)
  }
  s.lineTo(-hx, MUSEUM.h)
  s.closePath()
  for (const [x0, y0, x1, y1] of holes) {
    const h = new THREE.Path()
    h.moveTo(x0, y0)
    h.lineTo(x0, y1)
    h.lineTo(x1, y1)
    h.lineTo(x1, y0)
    h.closePath()
    s.holes.push(h)
  }
  return s
}

/** 鉄骨のアーチ 1 本（上と下の弦材＋斜めの材）。z = 0 の面 */
function trussGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const N = 28
  const depth = 1.5
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = new THREE.Vector3().subVectors(b, a)
    const g = new THREE.CylinderGeometry(r, r, d.length(), 6, 1, true)
    g.translate(0, d.length() / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
    g.translate(a.x, a.y, a.z)
    return g
  }
  const top: THREE.Vector3[] = []
  const bot: THREE.Vector3[] = []
  for (let i = 0; i <= N; i++) {
    const a = -A0 + (2 * A0 * i) / N
    const p = archPt(a, -0.5)
    const q = archPt(a, -0.5 - depth)
    top.push(new THREE.Vector3(p.x, p.y, 0))
    bot.push(new THREE.Vector3(q.x, q.y, 0))
  }
  for (let i = 0; i < N; i++) {
    parts.push(tube(top[i], top[i + 1], 0.13))
    parts.push(tube(bot[i], bot[i + 1], 0.13))
    parts.push(tube(i % 2 ? top[i] : bot[i], i % 2 ? bot[i + 1] : top[i + 1], 0.06))
    parts.push(tube(top[i], bot[i], 0.05))
  }
  // 壁の柱（アーチの付け根から床まで）
  for (const sx of [-1, 1]) {
    const x = sx * (MUSEUM_IN.x1 - 0.5)
    parts.push(tube(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, MUSEUM.h, 0), 0.22))
  }
  return mergeGeometries(parts)!
}

/** 屋根の下の横材（アーチにそって、奥行きの向きに） */
function purlinGeometry(z0: number, z1: number) {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 1; i < 14; i++) {
    const a = -A0 + (2 * A0 * i) / 14
    const p = archPt(a, -0.62)
    const g = new THREE.BoxGeometry(0.14, 0.24, z1 - z0)
    g.rotateZ(-a)
    g.translate(p.x, p.y, (z0 + z1) / 2)
    parts.push(g)
  }
  return mergeGeometries(parts)!
}

// ---- 建物 ----------------------------------------------------------------------------------

const TRUSS_Z = [-14, -26, -38, -50, -62, -74, -86, -98]

export function Hangar() {
  const m = MUSEUM
  const W = m.x1 - m.x0
  const L = m.z1 - m.z0
  const mats = useMemo(() => {
    const seam = seamTex()
    seam.repeat.set(1, 1)
    const corr = corrugTex()
    const fl = floorTex()
    fl.repeat.set((MUSEUM_IN.x1 - MUSEUM_IN.x0) / 6, (MUSEUM_IN.z1 - MUSEUM_IN.z0) / 6)
    const deck = deckTex()
    const side = innerWallTex()
    side.repeat.set(L - m.wall * 2, 1)
    return {
      roof: new THREE.MeshStandardMaterial({ map: seam, color: '#dfe3e7', metalness: 0.55, roughness: 0.42 }),
      wall: new THREE.MeshStandardMaterial({ map: corr, color: '#d7dbe0', metalness: 0.45, roughness: 0.5 }),
      wallBand: new THREE.MeshStandardMaterial({ color: '#59616b', metalness: 0.3, roughness: 0.6 }),
      floor: new THREE.MeshStandardMaterial({ map: fl, color: '#8e8e8a', roughness: 0.3, metalness: 0, envMapIntensity: 0.5 }),
      ceiling: new THREE.MeshStandardMaterial({ map: deck, color: '#9aa2ad', roughness: 0.8, side: THREE.BackSide, envMapIntensity: INDOOR_ENV }),
      inWall: new THREE.MeshStandardMaterial({ color: '#2d3138', roughness: 0.85, envMapIntensity: INDOOR_ENV }),
      sideWall: new THREE.MeshStandardMaterial({ map: side, roughness: 0.7, metalness: 0.15, envMapIntensity: INDOOR_ENV }),
      steel: new THREE.MeshStandardMaterial({ color: '#e4e7ea', roughness: 0.45, metalness: 0.25, envMapIntensity: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2a2e33', roughness: 0.55, metalness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: '#4c6272', metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.42, depthWrite: false }),
      lamp: new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false }),
      sky: new THREE.MeshBasicMaterial({ color: '#dfeaf2', toneMapped: false, side: THREE.BackSide }),
      skyGlass: new THREE.MeshStandardMaterial({ color: '#cfe3ee', metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.6 }),
      skyFrame: new THREE.MeshStandardMaterial({ map: paneTex(), color: '#3a4048', alphaTest: 0.5, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide }),
    }
  }, [])
  const geos = useMemo(() => {
    // 屋根は、ガラスの所（西半分の SKYLIGHT.z0〜z1）をあけて 3 つに分ける
    const S = SKYLIGHT
    const vault = (off: number, z0: number, z1: number) =>
      mergeGeometries([vaultGeometry(off, z0, S.z0), vaultGeometry(off, S.z1, z1), vaultGeometry(off, S.z0, S.z1, 24, 0, A0)])
    const roofOut = vault(0.35, m.z0 - 0.4, m.z1 + 0.4)
    const roofIn = vault(-0.02, m.z0, m.z1)
    // 天井の裏のすじは 1.2 m おき
    const uvIn = roofIn.attributes.uv
    for (let i = 0; i < uvIn.count; i++) uvIn.setX(i, uvIn.getX(i) * 0.5)
    const front = new THREE.ShapeGeometry(gableShape([
      [-13, 0, 13, 9.4],
      [-15, 13.6, 15, 18.4],
    ]))
    const back = new THREE.ShapeGeometry(gableShape())
    // 波板の向きと大きさ（1 枚 0.3 m）
    for (const g of [front, back]) {
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.3, uv.getY(i) / 6)
    }
    // ガラス（1 枚 2 m × 2.4 m）と、その鉄のわく（同じ形を少し内側に。わくだけ影を落とす）
    const glass = vaultGeometry(0.12, S.z0, S.z1, 24, -A0, 0)
    const guv = glass.attributes.uv
    for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 0.3, guv.getY(i) * 2.5)
    const mullion = glass.clone()
    mullion.translate(0, -0.03, 0)
    return { roofOut, roofIn, glass, mullion, front, back, truss: trussGeometry(), purlin: purlinGeometry(m.z0 + 0.6, m.z1 - 0.6) }
  }, [m])
  const name = useMemo(
    () =>
      signTexture(
        [
          { text: ui().earthTown.world.museumName, size: 150, color: '#2c3036', track: 0.18, gap: 0.5 },
          { text: ui().earthTown.world.museumSub, size: 52, color: '#3b4047', track: 0.4 },
        ],
        2048,
        320,
        null,
        '#eef1f4',
        { serif: true },
      ),
    [],
  )
  useEffect(() => () => name.dispose(), [name])
  const lamps = useMemo(() => {
    const out: [number, number, number][] = []
    for (const z of TRUSS_Z) for (const x of [-16, 0, 16]) out.push([x, archY(x) - 2.6, z])
    return out
  }, [])
  const lampGeo = useMemo(() => new THREE.CylinderGeometry(0.42, 0.55, 0.5, 14), [])
  const lampMesh = useMemo(() => {
    const im = new THREE.InstancedMesh(lampGeo, mats.lamp, lamps.length)
    const mx = new THREE.Matrix4()
    lamps.forEach((p, i) => im.setMatrixAt(i, mx.makeTranslation(p[0], p[1], p[2])))
    return im
  }, [lampGeo, lamps, mats])
  return (
    <group>
      {/* ---- 外 ---- */}
      <mesh geometry={geos.roofOut} material={mats.roof} castShadow receiveShadow />
      {/* 横の壁（たての波板） */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (W / 2 - m.wall / 2), m.h / 2, (m.z0 + m.z1) / 2]} castShadow receiveShadow material={mats.wall}>
          <boxGeometry args={[m.wall, m.h, L]} />
        </mesh>
      ))}
      {/* 横の壁の下の、暗い帯（基礎） */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (W / 2 + 0.02), 0.6, (m.z0 + m.z1) / 2]} material={mats.wallBand}>
          <boxGeometry args={[m.wall, 1.2, L + 0.1]} />
        </mesh>
      ))}
      {/* 正面と裏の壁（アーチの形） */}
      <mesh geometry={geos.front} position={[0, 0, m.z1 + 0.01]} material={mats.wall} castShadow receiveShadow />
      <mesh geometry={geos.front} position={[0, 0, m.z1 - m.wall]} rotation-y={Math.PI} material={mats.inWall} />
      <mesh geometry={geos.back} position={[0, 0, m.z0 - 0.01]} rotation-y={Math.PI} material={mats.wall} castShadow receiveShadow />
      <mesh geometry={geos.back} position={[0, 0, m.z0 + m.wall]} material={mats.inWall} />
      {/* 正面のガラスの壁（下）と、上の明かりとりの窓 */}
      <CurtainWall x0={-13} x1={13} y0={0} y1={9.4} z={m.z1 - m.wall / 2} door={m.door / 2} glass={mats.glass} frame={mats.dark} />
      <CurtainWall x0={-15} x1={15} y0={13.6} y1={18.4} z={m.z1 - m.wall / 2} glass={mats.glass} frame={mats.dark} />
      {/* 名前（鉄の切り文字。ガラスの壁と窓のあいだ） */}
      <mesh position={[0, 11.5, m.z1 + 0.12]}>
        <planeGeometry args={[24, 3.75]} />
        <meshStandardMaterial map={name} transparent alphaTest={0.3} metalness={0.6} roughness={0.35} />
      </mesh>
      {/* 入口のひさし */}
      <mesh position={[0, CANOPY.h + 0.2, (CANOPY.z0 + CANOPY.z1) / 2]} castShadow receiveShadow material={mats.dark}>
        <boxGeometry args={[CANOPY.half * 2, 0.4, CANOPY.z1 - CANOPY.z0]} />
      </mesh>
      <mesh position={[0, CANOPY.h - 0.01, (CANOPY.z0 + CANOPY.z1) / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[CANOPY.half * 2 - 0.4, CANOPY.z1 - CANOPY.z0 - 0.4]} />
        <meshStandardMaterial color="#d8d4cc" roughness={0.8} />
      </mesh>
      {CANOPY_POSTS.map((p, i) => (
        <mesh key={i} position={[p.x, CANOPY.h / 2, p.z]} castShadow material={mats.dark}>
          <cylinderGeometry args={[0.13, 0.13, CANOPY.h, 10]} />
        </mesh>
      ))}

      {/* ---- 中 ---- */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.1, (MUSEUM_IN.z0 + MUSEUM_IN.z1) / 2]} receiveShadow material={mats.floor}>
        <planeGeometry args={[MUSEUM_IN.x1 - MUSEUM_IN.x0, MUSEUM_IN.z1 - MUSEUM_IN.z0]} />
      </mesh>
      <mesh geometry={geos.roofIn} material={mats.ceiling} />
      {/* ガラスの屋根（天文台の庭の上）：わくの影が床に落ちる */}
      <mesh geometry={geos.glass} material={mats.skyGlass} renderOrder={2} />
      <mesh name="skylight-frame" geometry={geos.mullion} material={mats.skyFrame} castShadow />
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (MUSEUM_IN.x1 - 0.01), m.h / 2, (m.z0 + m.z1) / 2]} rotation-y={-sx * Math.PI / 2} material={mats.sideWall}>
          <planeGeometry args={[L - m.wall * 2, m.h]} />
        </mesh>
      ))}
      {/* 白い鉄骨のアーチと横材 */}
      {TRUSS_Z.map((z) => (
        <mesh key={z} geometry={geos.truss} position={[0, 0, z]} material={mats.steel} />
      ))}
      <mesh geometry={geos.purlin} material={mats.steel} />
      {/* 天井の照明（丸い灯具）と、光 */}
      <primitive object={lampMesh} />
      <HallLights />
      <Skywalk steel={mats.steel} glass={mats.glass} dark={mats.dark} />
      <Timeline />
      <Banners />
    </group>
  )
}

/** 天井の光（昔の天文台の部屋に入ると、hallDim で落とす） */
const HALL_LIGHTS: { p: [number, number, number]; i: number; d: number }[] = [
  { p: [2, 21, -30], i: 260, d: 70 },
  { p: [4, 22, -62], i: 340, d: 80 },
  { p: [8, 19, -92], i: 240, d: 60 },
]
function HallLights() {
  const refs = useRef<(THREE.PointLight | null)[]>([])
  useFrame(() => HALL_LIGHTS.forEach((l, i) => { const p = refs.current[i]; if (p) p.intensity = l.i * hallDim.k }))
  return (
    <>
      {HALL_LIGHTS.map((l, i) => (
        <pointLight key={i} ref={(p) => { refs.current[i] = p }} position={l.p} intensity={l.i} distance={l.d} decay={1.3} color="#fff8f0" />
      ))}
    </>
  )
}

/** ガラスの壁：鉄のわくの格子（たて 1.6 m・よこ 3.1 m）。door：まん中の開いた入口の半分の幅（とびらは開いたまま） */
function CurtainWall({ x0, x1, y0, y1, z, door = 0, glass, frame }: { x0: number; x1: number; y0: number; y1: number; z: number; door?: number; glass: THREE.Material; frame: THREE.Material }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const cols = Math.round((x1 - x0) / 1.6)
    // 入口（|x| < door、高さ 5.6 m まで）には、わくを通さない
    const DOOR_TOP = 5.6
    for (let i = 0; i <= cols; i++) {
      const x = x0 + ((x1 - x0) * i) / cols
      const inDoor = door > 0 && Math.abs(x) < door - 0.05
      const ya = inDoor ? DOOR_TOP : y0
      const g = new THREE.BoxGeometry(0.12, y1 - ya, 0.22)
      g.translate(x, (ya + y1) / 2, 0)
      parts.push(g)
    }
    // 入口の両わき（太い柱）
    if (door > 0)
      for (const sx of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.3, DOOR_TOP, 0.3)
        g.translate(sx * door, DOOR_TOP / 2, 0)
        parts.push(g)
      }
    const rows = Math.max(1, Math.round((y1 - y0) / 3.1))
    for (let j = 0; j <= rows; j++) {
      const y = y0 + ((y1 - y0) * j) / rows
      const add = (a: number, b: number) => {
        const g = new THREE.BoxGeometry(b - a, 0.12, 0.22)
        g.translate((a + b) / 2, y, 0)
        parts.push(g)
      }
      if (door > 0 && y < DOOR_TOP) {
        add(x0, -door)
        add(door, x1)
      } else add(x0, x1)
    }
    return mergeGeometries(parts)!
  }, [x0, x1, y0, y1, door])
  return (
    <group position={[0, 0, z]}>
      <mesh geometry={geo} material={frame} />
      {door > 0 ? (
        <>
          {/* 入口の左右と上のガラス */}
          {[
            [x0, -door, y0, y1],
            [door, x1, y0, y1],
            [-door, door, 5.6, y1],
          ].map(([a, b, c, d], i) => (
            <mesh key={i} position={[(a + b) / 2, (c + d) / 2, 0]} material={glass}>
              <planeGeometry args={[b - a, d - c]} />
            </mesh>
          ))}
          <mesh position={[0, 5.6, 0]} material={frame}>
            <boxGeometry args={[door * 2, 0.3, 0.3]} />
          </mesh>
        </>
      ) : (
        <mesh position={[(x0 + x1) / 2, (y0 + y1) / 2, 0]} material={glass}>
          <planeGeometry args={[x1 - x0, y1 - y0]} />
        </mesh>
      )}
    </group>
  )
}

/** 高い通路：坂・床・ガラスの手すり・下の壁（暗い） */
function Skywalk({ steel, glass, dark }: { steel: THREE.Material; glass: THREE.Material; dark: THREE.Material }) {
  const s = SKYWALK
  const w = s.x1 - s.x0
  const rampLen = s.rampZ0 - s.rampZ1
  const rampAng = Math.atan2(s.y, rampLen)
  const walkLen = s.rampZ1 - MUSEUM_IN.z0
  const deck = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4c5056', roughness: 0.75, envMapIntensity: INDOOR_ENV }), [])
  const face = useMemo(() => new THREE.MeshStandardMaterial({ color: '#23272d', roughness: 0.9, envMapIntensity: INDOOR_ENV }), [])
  // 坂の下の三角の壁
  const wedge = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    sh.lineTo(rampLen, 0)
    sh.lineTo(rampLen, s.y)
    sh.closePath()
    return new THREE.ShapeGeometry(sh)
  }, [rampLen, s.y])
  const rail = (z0: number, z1: number, y0: number, y1: number, key: string) => {
    const len = Math.hypot(z0 - z1, y1 - y0)
    const ang = Math.atan2(y1 - y0, z0 - z1)
    return (
      <group key={key} position={[s.x1 - 0.05, (y0 + y1) / 2, (z0 + z1) / 2]} rotation-x={ang}>
        <mesh position={[0, 0.55, 0]} rotation-y={Math.PI / 2} material={glass}>
          <planeGeometry args={[len, 1.0]} />
        </mesh>
        <mesh position={[0, 1.08, 0]} rotation-x={Math.PI / 2} material={steel}>
          <cylinderGeometry args={[0.05, 0.05, len, 8]} />
        </mesh>
      </group>
    )
  }
  return (
    <group>
      {/* 坂 */}
      <mesh position={[(s.x0 + s.x1) / 2, s.y / 2 + 0.05, (s.rampZ0 + s.rampZ1) / 2]} rotation-x={rampAng} material={deck} receiveShadow>
        <boxGeometry args={[w, 0.2, Math.hypot(rampLen, s.y)]} />
      </mesh>
      {/* 通路の床 */}
      <mesh position={[(s.x0 + s.x1) / 2, s.y, s.rampZ1 - walkLen / 2]} material={deck} receiveShadow>
        <boxGeometry args={[w, 0.2, walkLen]} />
      </mesh>
      {/* 通路の床のふち（鉄の帯） */}
      <mesh position={[s.x1 - 0.1, s.y - 0.35, s.rampZ1 - walkLen / 2]} material={steel}>
        <boxGeometry args={[0.2, 0.6, walkLen]} />
      </mesh>
      {/* 下の壁（展示の壁） */}
      <mesh position={[s.x1 + 0.01, (s.y - 0.1) / 2, s.rampZ1 - walkLen / 2]} rotation-y={Math.PI / 2} material={face}>
        <planeGeometry args={[walkLen, s.y - 0.1]} />
      </mesh>
      <mesh geometry={wedge} position={[s.x1 + 0.01, 0, s.rampZ0]} rotation-y={Math.PI / 2} material={face} />
      {/* ガラスの手すり（坂と通路） */}
      {rail(s.rampZ0, s.rampZ1, 0.1, s.y + 0.1, 'r')}
      {rail(s.rampZ1, MUSEUM_IN.z0, s.y + 0.1, s.y + 0.1, 'w')}
      {/* 通路の下の暗い間接照明の線 */}
      <mesh position={[s.x1 + 0.03, s.y - 0.7, s.rampZ1 - walkLen / 2]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[walkLen, 0.06]} />
        <meshBasicMaterial color="#ffe2b0" toneMapped={false} />
      </mesh>
      {/* 坂の高さ（足もと）の確認用ではなく、坂の途中の踊り場の鉄柱 */}
      {[s.rampZ1 + rampLen * 0.5, s.rampZ1 - 14, s.rampZ1 - 34, s.rampZ1 - 54].map((z, i) => (
        <mesh key={i} position={[s.x1 - 0.3, (i === 0 ? skywalkH(z) : s.y) / 2, z]} material={dark}>
          <boxGeometry args={[0.3, i === 0 ? skywalkH(z) : s.y, 0.3]} />
        </mesh>
      ))}
    </group>
  )
}

/** 年表：通路の下の壁（館に入って左手、坂の先） */
function Timeline() {
  const tex = useMemo(() => timelineTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group position={[SKYWALK.x1 + 0.05, 3.6, SKYWALK.rampZ1 - 10]} rotation-y={Math.PI / 2}>
      <mesh>
        <planeGeometry args={[11, 7.7 * (6.2 / 7.7)]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 年表の画像：紺の地に、左に年（金）、右に出来事。上に題、年のあいだに細い縦の線と点 */
function timelineTexture() {
  const w = 1024
  const h = 577
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = '#1c2638'
  g.fillRect(0, 0, w, h)
  const t = ui().earthTown.world
  g.textBaseline = 'middle'
  g.fillStyle = '#e8dcc0'
  g.font = `400 42px ${SERIF}`
  let x = 70
  for (const ch of t.timelineTitle) {
    g.fillText(ch, x, 64)
    x += g.measureText(ch).width + 42 * 0.18
  }
  g.fillStyle = '#c9a25a'
  g.fillRect(70, 100, 120, 3)
  const rows = t.timeline.map((r) => {
    const mm = r.match(/^(\d{4})\s+(.*)$/)
    return mm ? [mm[1], mm[2]] : ['', r]
  })
  const top = 145
  const step = (h - top - 36) / rows.length
  g.strokeStyle = 'rgba(201,162,90,0.55)'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(206, top)
  g.lineTo(206, top + step * (rows.length - 1))
  g.stroke()
  rows.forEach(([year, text], i) => {
    const y = top + step * i
    g.fillStyle = '#c9a25a'
    g.font = `400 36px ${SERIF}`
    g.fillText(year, 70, y)
    g.beginPath()
    g.arc(206, y, 6, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#efe8d8'
    g.font = `400 28px ${SERIF}`
    g.fillText(text, 236, y, w - 236 - 50)
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// ---- 吊った探査機・望遠鏡と説明板 ------------------------------------------------------------

function HungModel({ h }: { h: Hung }) {
  const g = useGLTF(HUNG_URL[h.id])
  const { obj, top } = useMemo(() => {
    const o = indoor(g.scene.clone(true), 0.45)
    const w = new THREE.Group()
    // 模型の中心を原点に
    const box = new THREE.Box3().setFromObject(o)
    const c = box.getCenter(new THREE.Vector3())
    o.position.sub(c)
    const inner = new THREE.Group()
    inner.add(o)
    inner.rotation.set(h.tilt, 0, h.tilt * 0.4)
    w.add(inner)
    w.rotation.y = h.yaw
    w.updateMatrixWorld(true)
    const b2 = new THREE.Box3().setFromObject(w)
    return { obj: w, top: b2.max.y }
  }, [g, h])
  const roof = archY(h.x) - 1.6
  return (
    <group position={[h.x, h.y, h.z]}>
      <primitive object={obj} />
      {/* 吊りワイヤ（2 本） */}
      {[-0.8, 0.8].map((dx) => (
        <mesh key={dx} position={[dx, (top + roof - h.y) / 2, 0]}>
          <cylinderGeometry args={[0.012, 0.012, Math.max(0.1, roof - h.y - top), 4]} />
          <meshBasicMaterial color="#505458" />
        </mesh>
      ))}
    </group>
  )
}

function Plaque({ h }: { h: Hung }) {
  const p = plaqueAt(h)
  const tex = useMemo(() => {
    const [title, line] = ui().earthTown.world.hung[h.id]
    return signTexture([{ text: title, size: 64, track: 0.06, gap: 0.55 }, { text: line, size: 34, color: '#5b5040', track: 0.03 }], 1024, 256, '#f4efe4', '#24211d', { serif: true, align: 'left', pad: 52, ruleAfter: 0, ruleColor: '#b4532a', grain: 0.5 })
  }, [h])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group position={[p.x, 0, p.z]} rotation-y={Math.atan2(-(h.x - p.x), -(h.z - p.z)) + Math.PI}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.1, 1.0, 0.1]} />
        <meshStandardMaterial color="#3a3d42" />
      </mesh>
      <mesh position={[0, 1.08, 0.04]} rotation-x={-0.55}>
        <boxGeometry args={[1.9, 0.5, 0.04]} />
        <meshStandardMaterial color="#3a3d42" />
      </mesh>
      <mesh position={[0, 1.1, 0.075]} rotation-x={-0.55}>
        <planeGeometry args={[1.8, 0.45]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 天井から吊った物（主人公が出てから読む） */
export function HungExhibits() {
  const heroShown = useEarthTown(museumModels)
  return (
    <group>
      {HUNG.map((h) => (
        <Plaque key={h.id} h={h} />
      ))}
      {heroShown &&
        HUNG.map((h) => (
          <Suspense key={h.id} fallback={null}>
            <HungModel h={h} />
          </Suspense>
        ))}
    </group>
  )
}

/** 東の壁の、時代の幕（布。上の竿から下がり、下に重りの竿）。展示のそばに：アポロ・シャトル・宇宙ステーション */
const BANNER_Z = [-32, -56, -80]
function Banners() {
  const texs = useMemo(
    () =>
      ui().earthTown.world.eraBanners.map(([title, years, line]) =>
        signTexture(
          [
            { text: title, size: 96, track: 0.06, gap: 0.6 },
            { text: years, size: 52, color: '#c9a45a', track: 0.16, gap: 0.9 },
            { text: line, size: 36, color: '#cfc8b8', track: 0.01 },
          ],
          640,
          1280,
          '#1b2640',
          '#efe7d6',
          { serif: true, ruleAfter: 0, ruleColor: '#c9a45a', grain: 0.6 },
        ),
      ),
    [],
  )
  useEffect(() => () => texs.forEach((t) => t.dispose()), [texs])
  const x = MUSEUM_IN.x1 - 0.35
  return (
    <group>
      {BANNER_Z.map((z, i) => (
        <group key={z} position={[x, 0, z]} rotation-y={-Math.PI / 2}>
          <mesh position={[0, 4.9, 0]}>
            <planeGeometry args={[2.6, 5.2]} />
            <meshStandardMaterial map={texs[i]} roughness={0.95} envMapIntensity={INDOOR_ENV} side={THREE.DoubleSide} />
          </mesh>
          {[7.52, 2.28].map((y) => (
            <mesh key={y} position={[0, y, 0.02]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.03, 0.03, 2.8, 8]} />
              <meshStandardMaterial color="#9aa0a6" metalness={0.7} roughness={0.35} envMapIntensity={INDOOR_ENV} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}
