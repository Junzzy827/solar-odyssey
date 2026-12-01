import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Sky, useGLTF } from '@react-three/drei'
import { ui } from '../../i18n'
import { lowMemory } from '../../state/quality'
import { EXHIBITS, earthNow, useEarthTown, type ExhibitId } from '../../state/earthTown'
import { BENCHES, COLUMNS, EXHIBIT_AT, MUSEUM, MUSEUM_IN, ROAD, WALK_W, walls } from './townLayout'
import { DisplayCase, GoalMarker, IssPlay, SaturnPlay, ShuttlePlay, StampFlags } from './EarthMuseumPlay'
import { SERIF, signTexture } from './earthSigns'
import { RocketGarden } from './RocketGarden'
import { EarthLaunch } from './EarthLaunch'
import { EarthDecor } from './EarthDecor'
import { NightSky, Observatory } from './EarthObservatory'
import { EarthAO, PHOTO_FOG, PHOTO_LOOK, PHOTO_SUN, PHOTO_SUN_INTENSITY, PhotoSky, breakTiling } from './EarthPhotoSky'
import { Coast, Palms, WelcomeSign } from './EarthCoast'
import { FloridaBeach } from './EarthDunes'
import { OakTrees, OldHouses, Shops, WaterTower } from './EarthOldTown'

// 地球の町の動かない物：空・地面・通り・家・木・宇宙の博物館（中の展示）と、遠くの発射台のロケット。

const base = import.meta.env.BASE_URL
const SATURN_URL = `${base}models/saturn.glb`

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

/** 地面の画像のくり返しを消す（写真の空のときだけ）。ref に渡す */
const tiling = (macro: number, mix: number) => (m: THREE.MeshStandardMaterial | null) => {
  if (m && PHOTO_LOOK && !m.userData.tiling) {
    m.userData.tiling = true
    breakTiling(m, macro, mix)
  }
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
        <meshStandardMaterial ref={tiling(0.04, 0.15)} map={grass} color="#c4cc8e" roughness={1} polygonOffset polygonOffsetFactor={4} polygonOffsetUnits={4} />
      </mesh>
      {/* 通り */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, ROAD.z]} receiveShadow>
        <planeGeometry args={[L, ROAD.half * 2]} />
        <meshStandardMaterial ref={tiling(0.05, 0.2)} map={roadTex} color="#d6d6d6" roughness={0.95} />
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
          <meshStandardMaterial ref={tiling(0.03, 0.12)} map={walkTex} color="#d9d2c4" roughness={0.9} />
        </mesh>
      ))}
      {/* 博物館の前の広場 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.035, (MUSEUM.z1 + ROAD.z - ROAD.half - WALK_W) / 2]} receiveShadow>
        <planeGeometry args={[52, ROAD.z - ROAD.half - WALK_W - MUSEUM.z1]} />
        <meshStandardMaterial ref={tiling(0.06, 0.2)} map={plazaTex} color="#e6dccb" roughness={0.9} />
      </mesh>
      {/* 向かいの広場の小道 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 38]} receiveShadow>
        <planeGeometry args={[3, 24]} />
        <meshStandardMaterial map={pathTex} color="#d8ccb4" roughness={0.9} />
      </mesh>
    </group>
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
    // 石に彫った文字（セリフ体、字間を広く）
    () =>
      signTexture(
        [
          { text: ui().earthTown.world.museumName, size: 160, bold: true, color: '#4c3f2e', track: 0.14, gap: 0.45 },
          { text: ui().earthTown.world.museumSub, size: 58, color: '#6e604b', track: 0.32 },
        ],
        2048,
        360,
        '#f3ede2',
        '#6a5d4a',
        { serif: true, engrave: true },
      ),
    [],
  )
  const timeline = useMemo(() => timelineTexture(), [])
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
      <DisplayCase />
    </group>
  )
}

/** 奥の壁の年表：紺の壁に、左に年（金）、右に出来事。上に題、年のあいだに細い縦の線と点 */
function timelineTexture() {
  const w = 1024
  const h = 720
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = '#1c2638'
  g.fillRect(0, 0, w, h)
  const t = ui().earthTown.world
  g.textBaseline = 'middle'
  g.fillStyle = '#e8dcc0'
  g.font = `400 46px ${SERIF}`
  let x = 70
  for (const ch of t.timelineTitle) {
    g.fillText(ch, x, 78)
    x += g.measureText(ch).width + 46 * 0.18
  }
  g.fillStyle = '#c9a25a'
  g.fillRect(70, 118, 120, 3)
  const rows = t.timeline.map((r) => {
    const m = r.match(/^(\d{4})\s+(.*)$/)
    return m ? [m[1], m[2]] : ['', r]
  })
  const top = 170
  const step = (h - top - 50) / rows.length
  g.strokeStyle = 'rgba(201,162,90,0.55)'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(206, top)
  g.lineTo(206, top + step * (rows.length - 1))
  g.stroke()
  rows.forEach(([year, text], i) => {
    const y = top + step * i
    g.fillStyle = '#c9a25a'
    g.font = `400 40px ${SERIF}`
    g.fillText(year, 70, y)
    g.beginPath()
    g.arc(206, y, 6, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#efe8d8'
    g.font = `400 31px ${SERIF}`
    g.fillText(text, 236, y, w - 236 - 50)
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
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
  const heroShown = useEarthTown((s) => s.heroShown)
  const ring = useRef<THREE.MeshBasicMaterial>(null)
  const plate = useMemo(() => {
    const x = ui().earthTown.world.exhibit[id]
    // 博物館の説明板：左寄せ、セリフ体の名前、細い線、小さな説明
    return signTexture([{ text: x.title, size: 76, track: 0.06, gap: 0.5 }, { text: x.year, size: 38, color: '#5b5040', track: 0.03 }], 1024, 256, '#f4efe4', '#24211d', { serif: true, align: 'left', pad: 56, ruleAfter: 0, ruleColor: '#b4532a', grain: 0.5 })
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
      {id === 'apollo17' && <SaturnPlay />}
      {id === 'shuttle' && heroShown && (
        <Suspense fallback={null}>
          <ShuttlePlay />
        </Suspense>
      )}
      {id === 'iss' && <IssPlay />}
    </group>
  )
}


export function EarthWorld() {
  const { scene } = useThree()
  const small = lowMemory()
  const sun = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  // 夜（天文台の望遠鏡をのぞくと夜になる）：空を暗く、光を月明かりに
  const night = useEarthTown((s) => s.night)
  useEffect(() => {
    const was = scene.fog
    // 写真の空：かすみは地平線の空の色に合わせる（遠くの物が空に溶けるように）
    const photo = PHOTO_LOOK && !night
    scene.fog = photo ? new THREE.Fog(PHOTO_FOG, 320, 4200) : new THREE.Fog(night ? '#0b1226' : '#cfe1ee', 260, 3200)
    scene.background = new THREE.Color(night ? '#070c1c' : '#a9c6e2')
    return () => {
      scene.fog = was
      scene.background = null
    }
  }, [scene, night])
  // 影は自分のまわりだけ（影のカメラを自分について動かす）
  useFrame(({ camera }) => {
    const s = sun.current
    if (!s) return
    const c = camera.position
    target.position.set(c.x, 0, c.z)
    s.position.copy(PHOTO_LOOK ? PHOTO_SUN : SUN_DIR).multiplyScalar(120).add(target.position)
    s.target = target
    target.updateMatrixWorld()
  })
  return (
    <>
      {night ? <NightSky /> : PHOTO_LOOK ? <PhotoSky /> : <Sky sunPosition={SUN_DIR.clone().multiplyScalar(1000).toArray()} turbidity={2.6} rayleigh={1.6} mieCoefficient={0.004} mieDirectionalG={0.8} distance={4000} />}
      {/* 写真の空のときは、空の光は環境マップから来るので半球ライトは使わない */}
      {(night || !PHOTO_LOOK) && <hemisphereLight args={night ? ['#7f93c8', '#232a3a', 0.55] : ['#dfeaf6', '#7d7462', 1.1]} />}
      <directionalLight
        ref={sun}
        intensity={night ? 0.55 : PHOTO_LOOK ? PHOTO_SUN_INTENSITY : 2.4}
        color={night ? '#a9bcff' : '#fff3e0'}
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
      <Observatory />
      <Coast />
      <FloridaBeach />
      <Palms />
      <WelcomeSign />
      <OldHouses />
      <Shops />
      <WaterTower />
      <OakTrees />
      <Benches />
      <Museum />
      <RocketGarden paving={parkTex('paving', 1)} />
      <EarthLaunch />
      <GoalMarker />
      <StampFlags />
      {PHOTO_LOOK && !night && <EarthAO />}
    </>
  )
}

useGLTF.preload(SATURN_URL)
