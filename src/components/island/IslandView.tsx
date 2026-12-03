import { Suspense, memo, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useDpr } from '../../state/quality'
import { QualityGovernor } from '../QualityGovernor'
import { useLang } from '../../i18n/lang'
import { ui } from '../../i18n'
import { ISLAND_CUTS, closeIsland, setIslandCut, useIsland, type IslandCut } from '../../state/island'
import { IslandSky } from './IslandSky'
import { IslandTerrain } from './IslandTerrain'
import { IslandSea } from './IslandSea'
import { IslandProps } from './IslandProps'
import { IslandPlants } from './IslandPlants'
import { FOG_COLOR, FOG_DENSITY, HEMI_GROUND, HEMI_INTENSITY, HEMI_SKY, SUN_COLOR, SUN_INTENSITY } from './islandLook'
import { SUN_DIR, cutPose } from './islandLayout'
import { ISLAND_PHOTO, IslandPhotoPost, IslandPhotoSky, PHOTO_FOG_COLOR, PHOTO_SUN_I } from './IslandPhoto'

// 島の町（試作）の場面。宇宙の場面とは別の Canvas。今は固定のカメラ（カット）を見て回るだけ。
// ドラッグで少し見回せる。撮影用：window.__island.cut('town')

/** 見回せる角度（ラジアン） */
const LOOK_YAW = 0.9
const LOOK_PITCH = 0.35
/** 見回しの角度。pose：撮影・確認用に、カメラの位置と注視点を直接決める（[x, y, z, tx, ty, tz]） */
export const look: { yaw: number; pitch: number; pose: number[] | null } = { yaw: 0, pitch: 0, pose: null }

/** 細かい地面と影を置く中心（カメラから見ている方へ少し出した所） */
export function cutCenter(cut: IslandCut): [number, number] {
  const { pos, look: at } = cutPose(cut)
  const d = new THREE.Vector2(at.x - pos.x, at.z - pos.z)
  const len = d.length()
  d.normalize().multiplyScalar(Math.min(240, len * 0.45))
  return [Math.round(pos.x + d.x), Math.round(pos.z + d.y)]
}

function CutCamera({ cut }: { cut: IslandCut }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const pose = useMemo(() => cutPose(cut), [cut])
  useEffect(() => {
    look.yaw = 0
    look.pitch = 0
    camera.fov = pose.fov
    camera.near = 0.15
    camera.far = 40000
    camera.updateProjectionMatrix()
  }, [camera, pose])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), [])
  useFrame(() => {
    const P = look.pose
    const eye = P ? new THREE.Vector3(P[0], P[1], P[2]) : pose.pos
    const at = P ? new THREE.Vector3(P[3], P[4], P[5]) : pose.look
    camera.position.copy(eye)
    m.lookAt(eye, at, camera.up)
    q.setFromRotationMatrix(m)
    e.setFromQuaternion(q)
    e.y += look.yaw
    e.x = THREE.MathUtils.clamp(e.x + look.pitch, -1.2, 1.2)
    camera.quaternion.setFromEuler(e)
  }, -1)
  return null
}

/** 太陽（影はカットのまわり約 600 m だけ） */
function Sun({ center }: { center: [number, number] }) {
  const ref = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    const l = ref.current
    if (!l) return
    target.position.set(center[0], 40, center[1])
    target.updateMatrixWorld()
    l.position.copy(target.position).addScaledVector(SUN_DIR, 900)
    l.target = target
    const c = l.shadow.camera
    c.left = -240
    c.right = 240
    c.top = 240
    c.bottom = -240
    c.near = 100
    c.far = 1900
    c.updateProjectionMatrix()
    l.shadow.needsUpdate = true
  }, [center, target])
  return (
    <>
      <primitive object={target} />
      <directionalLight ref={ref} color={SUN_COLOR} intensity={ISLAND_PHOTO ? PHOTO_SUN_I : SUN_INTENSITY} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.00025} shadow-normalBias={0.08} shadow-radius={1} />
      {!ISLAND_PHOTO && <hemisphereLight args={[HEMI_SKY, HEMI_GROUND, HEMI_INTENSITY]} />}
    </>
  )
}

function Look() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    gl.toneMapping = THREE.NeutralToneMapping
    gl.toneMappingExposure = 1
    scene.fog = new THREE.FogExp2((ISLAND_PHOTO ? PHOTO_FOG_COLOR : FOG_COLOR).getHex(), FOG_DENSITY)
    return () => {
      scene.fog = null
    }
  }, [gl, scene])
  return null
}

function World() {
  const cut = useIsland((s) => s.cut)
  const center = useMemo(() => cutCenter(cut), [cut])
  const eye = useMemo((): [number, number] => {
    const p = cutPose(cut).pos
    return [p.x, p.z]
  }, [cut])
  return (
    <>
      <Look />
      <CutCamera cut={cut} />
      <Sun center={center} />
      {ISLAND_PHOTO ? <IslandPhotoSky /> : <IslandSky />}
      <IslandSea />
      <IslandTerrain center={center} eye={eye} />
      <IslandProps />
      <IslandPlants center={center} cut={cut} />
      {ISLAND_PHOTO && <IslandPhotoPost />}
    </>
  )
}

const IslandCanvas = memo(function IslandCanvas() {
  const dpr = useDpr(1.75)
  return (
    <Canvas shadows="soft" dpr={dpr} gl={{ alpha: false, antialias: true }} camera={{ fov: 50, near: 0.15, far: 40000 }}>
      <Suspense fallback={null}>
        <World />
      </Suspense>
      <QualityGovernor />
    </Canvas>
  )
})

/** ドラッグで見回す */
function useDragLook(el: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const d = el.current
    if (!d) return
    let last: [number, number] | null = null
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return
      last = [e.clientX, e.clientY]
    }
    const move = (e: PointerEvent) => {
      if (!last) return
      const k = 0.0035
      look.yaw = THREE.MathUtils.clamp(look.yaw - (e.clientX - last[0]) * k, -LOOK_YAW, LOOK_YAW)
      look.pitch = THREE.MathUtils.clamp(look.pitch - (e.clientY - last[1]) * k, -LOOK_PITCH, LOOK_PITCH)
      last = [e.clientX, e.clientY]
    }
    const up = () => (last = null)
    d.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      d.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [el])
}

export function IslandView() {
  useLang()
  const cut = useIsland((s) => s.cut)
  const ref = useRef<HTMLDivElement>(null)
  useDragLook(ref)
  const hide = typeof location !== 'undefined' && /[?&]ui=off\b/.test(location.search)
  useEffect(() => {
    ;(window as unknown as { __island?: unknown }).__island = { cut: setIslandCut, look }
  }, [])
  const t = ui().island
  return (
    <div ref={ref} style={{ position: 'fixed', inset: 0, zIndex: 30, background: '#cfe4fa', touchAction: 'none' }}>
      <IslandCanvas />
      {!hide && (
        <>
          <div style={{ position: 'absolute', left: 12, top: 12, display: 'flex', flexWrap: 'wrap', gap: 6, maxWidth: 'calc(100% - 24px)' }}>
            <b style={{ padding: '6px 10px', borderRadius: 12, background: 'rgba(20,30,40,0.6)', color: '#fff' }}>{t.title}</b>
            {ISLAND_CUTS.map((c) => (
              <button
                key={c}
                onClick={() => setIslandCut(c)}
                style={{ padding: '6px 12px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.6)', background: c === cut ? 'rgba(255,255,255,0.9)' : 'rgba(20,30,40,0.55)', color: c === cut ? '#123' : '#fff', cursor: 'pointer' }}
              >
                {t.cuts[c]}
              </button>
            ))}
            <button onClick={closeIsland} style={{ padding: '6px 12px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.6)', background: 'rgba(20,30,40,0.55)', color: '#fff', cursor: 'pointer' }}>
              {t.leave}
            </button>
          </div>
          <div style={{ position: 'absolute', left: 12, bottom: 12, padding: '4px 10px', borderRadius: 10, background: 'rgba(20,30,40,0.45)', color: '#fff', fontSize: 12 }}>{t.hint}</div>
        </>
      )}
    </div>
  )
}
