import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Sky, useGLTF } from '@react-three/drei'
import { lowMemory } from '../../state/quality'
import { useEarthTown } from '../../state/earthTown'
import { BENCHES, MUSEUM, OLD_TOWER, ROAD, WALK_W, inOldRoom } from './townLayout'
import { earthWalker } from './EarthActors'
import { ApolloExhibit, DisplayCase, GoalMarker, IssExhibit, OrbiterExhibit, StampFlags } from './EarthMuseumPlay'
import { Hangar, HungExhibits } from './EarthHangar'
import { OldObservatoryRoom } from './EarthOldRoom'
import { FutureCorner } from './EarthFuture'
import { ObservatoryGarden } from './EarthGarden'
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
        <planeGeometry args={[64, ROAD.z - ROAD.half - WALK_W - MUSEUM.z1]} />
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

// ---- 博物館（格納庫）と展示 ----------------------------------------------------------------------

function Museum({ hall }: { hall: RefObject<THREE.Group> }) {
  return (
    <group>
      <Hangar />
      {/* 塔の中から扉のほうを見ていないときは描かない（RoomCulling） */}
      <group ref={hall}>
        <HungExhibits />
        <OrbiterExhibit />
        <ApolloExhibit />
        <IssExhibit />
        <DisplayCase />
        <ObservatoryGarden />
        <FutureCorner />
      </group>
      <OldObservatoryRoom />
    </group>
  )
}

/** 描かないようにした物（あとで元にもどす） */
const culled = { outside: [] as THREE.Object3D[], hall: [] as THREE.Object3D[] }
function setCulled(root: THREE.Object3D | null, list: THREE.Object3D[], hide: boolean) {
  if (!hide) {
    for (const o of list) o.visible = true
    list.length = 0
    return
  }
  if (!root || list.length) return
  // 光（とその親）の見える・見えないは変えない：変えると、光る材質のシェーダーが全部作り直しになって止まる
  root.traverse((o) => {
    const m = o as THREE.Mesh & { isSprite?: boolean; isPoints?: boolean; isLine?: boolean }
    if ((m.isMesh || m.isSprite || m.isPoints || m.isLine) && m.visible) {
      m.visible = false
      list.push(m)
    }
  })
}

/**
 * 昔の天文台の塔の中にいるあいだ、壁で見えない外の物を描かない（junji 2026-12-04：「塔とか建物に入ったら、他の描画は必要ない」）。
 * 町（博物館の外）はずっと、館内の展示と庭は扉（南）のほうを見ていないときだけ。描く数が減って軽くなり、まだ GPU に載っていない画像も載らない
 */
function RoomCulling({ outside, hall }: { outside: RefObject<THREE.Group>; hall: RefObject<THREE.Group> }) {
  const fwd = useMemo(() => new THREE.Vector3(), [])
  // ?cull=off で、比べるために止められる
  const off = useMemo(() => typeof location !== 'undefined' && /[?&#]cull=off\b/.test(location.href), [])
  useFrame(({ camera }) => {
    if (off) return
    const c = camera.position
    const inRoom = inOldRoom(earthWalker.x, earthWalker.z) && Math.hypot(c.x - OLD_TOWER.x, c.z - OLD_TOWER.z) < OLD_TOWER.r - 0.25
    camera.getWorldDirection(fwd)
    // 扉は塔の南（+z）。扉のほうを向いていれば、扉ごしに見える館内と庭は描く
    const facingDoor = fwd.z > -0.15
    setCulled(outside.current, culled.outside, inRoom)
    setCulled(hall.current, culled.hall, inRoom && !facingDoor)
  })
  useEffect(
    () => () => {
      setCulled(null, culled.outside, false)
      setCulled(null, culled.hall, false)
    },
    [],
  )
  return null
}

export function EarthWorld() {
  const { scene } = useThree()
  const small = lowMemory()
  const sun = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  const outside = useRef<THREE.Group>(null)
  const hall = useRef<THREE.Group>(null)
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
      {/* 博物館の外（塔の中にいるあいだは描かない） */}
      <group ref={outside}>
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
        <RocketGarden paving={parkTex('paving', 1)} />
        <EarthLaunch />
      </group>
      <Museum hall={hall} />
      <RoomCulling outside={outside} hall={hall} />
      <GoalMarker />
      <StampFlags />
      {PHOTO_LOOK && !night && <EarthAO />}
    </>
  )
}

useGLTF.preload(SATURN_URL)
