import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { MUSEUM, OLD_TOWER, inOldRoom, insideMuseum } from './townLayout'
import { earthWalker } from './EarthActors'

// 地球の町を軽くする係（junji 2026-12-04「家の 3050 の PC でもめっちゃ重い」「距離が遠いものは高画質にする必要無い」）。
//
// 測ってみると（1600×900、標準）、町のスタートで 1 コマに 1,300 回の描画・三角形 127 万、館内の点光源 11 個を
// 町じゅうの物が毎回計算していた。ここでは見た目を変えずに、描かなくてよい物を描かない：
//  1. 壁で見えない側：館の外にいて正面のガラスの壁が画面に入っていなければ館内（展示・庭）を、
//     館内にいて正面が画面に入らず上も見ていなければ町を、描かない（塔の中は前からの RoomCulling と同じ）
//  2. 遠くて画面で数ピクセルにしかならない小物：描かない（影にも描かない）
//  3. 館内の点光源：館の中か、入口の近くにいるときだけ点ける（外の物の計算から 8〜11 個の光が消える）
// ?cull=off で全部止めて、前と比べられる。

export const CULL_OFF = typeof location !== 'undefined' && /[?&#]cull=off\b/.test(location.href)

/** 正面のガラスの壁（下のガラスと上の明かりとり）。ここが画面に入っていれば、外と館内がおたがいに見える */
const PORTAL = new THREE.Box3(new THREE.Vector3(-15.5, 0, MUSEUM.z1 - 1.2), new THREE.Vector3(15.5, 18.6, MUSEUM.z1 + 0.6))
/** 館の外からこの距離（m）より遠ければ、ガラスの壁ごしの館内は小さいので描かない */
const PORTAL_FAR = 110
/** 入口からこの距離（m）までは、館内の点光源を点けておく（ガラスごしに見える館内が暗くならないように） */
const LIGHT_NEAR = 26

/** 描かないようにした物（あとで元にもどす） */
type Hidden = THREE.Object3D[]
function setHidden(root: THREE.Object3D | null, list: Hidden, hide: boolean) {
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

/** カメラがどこにいて、正面のガラスの壁が見えるか */
export type TownView = { inTower: boolean; inMuseum: boolean; portal: boolean; portalDist: number; up: boolean; facingTowerDoor: boolean }
export const townView: TownView = { inTower: false, inMuseum: false, portal: true, portalDist: 0, up: false, facingTowerDoor: true }

/**
 * 壁で見えない側を描かない（1）。塔の中では町を、扉のほうを見ていなければ館内も。
 * 館の外では、正面のガラスの壁が画面に入らない・遠いときに館内を。館内では、ガラスの壁が画面に入らず上も見ていないときに町を
 * （ガラスの屋根からは空しか見えないが、見上げたときは念のため描く）
 */
export function TownCulling({ outside, hall }: { outside: RefObject<THREE.Group>; hall: RefObject<THREE.Group> }) {
  const tmp = useMemo(() => ({ fwd: new THREE.Vector3(), frustum: new THREE.Frustum(), pv: new THREE.Matrix4(), p: new THREE.Vector3() }), [])
  const hidden = useMemo(() => ({ outside: [] as Hidden, hall: [] as Hidden }), [])
  useFrame(({ camera }) => {
    const c = camera.position
    const v = townView
    camera.getWorldDirection(tmp.fwd)
    tmp.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    tmp.frustum.setFromProjectionMatrix(tmp.pv)
    v.inTower = inOldRoom(earthWalker.x, earthWalker.z) && Math.hypot(c.x - OLD_TOWER.x, c.z - OLD_TOWER.z) < OLD_TOWER.r - 0.25
    v.inMuseum = insideMuseum(c.x, c.z) && c.y < MUSEUM.h + 18
    v.portal = tmp.frustum.intersectsBox(PORTAL)
    v.portalDist = PORTAL.distanceToPoint(c)
    v.up = tmp.fwd.y > 0.3
    // 塔の扉は南（+z）。扉のほうを向いていれば、扉ごしに見える館内と庭は描く
    v.facingTowerDoor = tmp.fwd.z > -0.15
    if (CULL_OFF) return
    const hideOutside = v.inTower || (v.inMuseum && !v.portal && !v.up)
    const hideHall = (v.inTower && !v.facingTowerDoor) || (!v.inMuseum && (!v.portal || v.portalDist > PORTAL_FAR))
    setHidden(outside.current, hidden.outside, hideOutside)
    setHidden(hall.current, hidden.hall, hideHall)
  })
  useEffect(
    () => () => {
      setHidden(null, hidden.outside, false)
      setHidden(null, hidden.hall, false)
    },
    [hidden],
  )
  return null
}

/** 画面でこのピクセルより小さくなる物は描かない（戻すのは SHOW_PX より大きくなってから。境目でちらつかないように） */
const HIDE_PX = 5
const SHOW_PX = 7
/** 影は、画面でこのピクセルより小さい物では落とさない（遠くの小物の影は数ピクセルで見分けられない） */
const SHADOW_OFF_PX = 14
const SHADOW_ON_PX = 18
/** 遠くの小物を調べる間隔（秒）。全部の物（1,300 ほど）を見るが、数字の計算だけなので軽い */
const FAR_EVERY = 0.2
/** 描かない印に使うレイヤー（ふだんの 0 番を外す。visible は壁で見えない側を描かない係が使うので、別の仕組みにする） */
const DRAW_LAYER = 0

/**
 * 遠くの小物を描かない（2）。画面での大きさ（ピクセル）＝ 半径 ÷ 距離 × 画面の高さの半分 ÷ tan(視野の半分)。
 * 影にも描かない（影のカメラも 0 番のレイヤーを見る）。少し大きくても、画面で 14 ピクセルより小さい物は影を落とさない。束ねた物（InstancedMesh）・骨で動く人・いつも描く物は対象外
 */
export function FarCulling({ roots }: { roots: RefObject<THREE.Object3D>[] }) {
  const size = useThree((s) => s.size)
  const t = useRef(0)
  const tmp = useMemo(() => ({ s: new THREE.Sphere() }), [])
  const culled = useMemo(() => new Set<THREE.Object3D>(), [])
  useFrame(({ camera }, dt) => {
    t.current -= dt
    if (t.current > 0 || CULL_OFF) return
    t.current = FAR_EVERY
    const cam = camera as THREE.PerspectiveCamera
    const k = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    const c = cam.position
    for (const r of roots) {
      r.current?.traverse((o) => {
        const m = o as THREE.Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean }
        if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.frustumCulled || m.userData.alwaysDraw) return
        const g = m.geometry
        if (!g.boundingSphere) g.computeBoundingSphere()
        tmp.s.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld)
        const d = Math.max(0.001, tmp.s.center.distanceTo(c) - tmp.s.radius)
        const px = (tmp.s.radius / d) * k
        // 影：もともと影を落とす物だけ、小さく見えるあいだは止める
        if (m.userData.cast0 === undefined) m.userData.cast0 = m.castShadow
        if (m.userData.cast0) {
          if (m.castShadow && px < SHADOW_OFF_PX) m.castShadow = false
          else if (!m.castShadow && px > SHADOW_ON_PX) m.castShadow = true
        }
        const off = culled.has(m)
        if (!off && px < HIDE_PX) {
          m.layers.disable(DRAW_LAYER)
          culled.add(m)
        } else if (off && px > SHOW_PX) {
          m.layers.enable(DRAW_LAYER)
          culled.delete(m)
        }
      })
    }
  })
  useEffect(
    () => () => {
      for (const m of culled) m.layers.enable(DRAW_LAYER)
      culled.clear()
      for (const r of roots)
        r.current?.traverse((o) => {
          if (o.userData.cast0 !== undefined) {
            o.castShadow = o.userData.cast0
            delete o.userData.cast0
          }
        })
    },
    [culled],
  )
  return null
}

/**
 * 館内の点光源は、館の中か入口の近くにいるときだけ点ける（3）。町の物（家・地面・砂丘の草）は、
 * 点光源がいくつあっても全部を毎回計算するので、外にいるあいだは光の数を 0 にする。
 * 光の数が変わるとシェーダーが変わるので、読み込みが終わったら、両方のシェーダーを裏で先に作っておく（切り替えで止まらない）
 */
export function MuseumLights({ root }: { root: RefObject<THREE.Object3D> }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const state = useRef({ on: true, ready: false, preparing: false, quiet: 0 })
  const lights = () => {
    const out: THREE.PointLight[] = []
    root.current?.traverse((o) => (o as THREE.PointLight).isPointLight && out.push(o as THREE.PointLight))
    return out
  }
  const set = (on: boolean) => {
    for (const l of lights()) l.visible = on
    state.current.on = on
  }
  useFrame(({ clock }, dt) => {
    const s = state.current
    if (CULL_OFF) return
    if (!s.ready) {
      // 読み込みが落ち着いてから（2 秒静かなら）、消したときのシェーダーを作っておく
      if (s.preparing) return
      s.quiet = useProgress.getState().active || clock.elapsedTime < 2 ? 0 : s.quiet + dt
      if (s.quiet < 2) return
      s.preparing = true
      set(false)
      let done: Promise<unknown>
      try {
        done = gl.compileAsync(scene, camera)
      } catch {
        done = Promise.resolve()
      }
      set(true)
      void Promise.race([done, new Promise((r) => setTimeout(r, 10000))]).then(() => {
        s.ready = true
      })
      return
    }
    const v = townView
    const want = v.inMuseum || v.portalDist < LIGHT_NEAR
    if (want !== s.on) set(want)
  })
  useEffect(() => () => set(true), []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/**
 * 束ねた物（InstancedMesh）を、x の方向にいくつかに分ける。1 つのままだと、浜辺全体を囲む大きな球で
 * 画面に入るかを決めるので、画面の外の分まで（影にも）いつも全部描いてしまう
 */
export function splitInstancesX(im: THREE.InstancedMesh, parts: number): THREE.InstancedMesh[] {
  const n = im.count
  if (n === 0 || parts <= 1) return [im]
  const m = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const xs: { i: number; x: number }[] = []
  for (let i = 0; i < n; i++) {
    im.getMatrixAt(i, m)
    xs.push({ i, x: p.setFromMatrixPosition(m).x })
  }
  xs.sort((a, b) => a.x - b.x)
  const per = Math.ceil(n / parts)
  const c = new THREE.Color()
  const out: THREE.InstancedMesh[] = []
  for (let k = 0; k < n; k += per) {
    const list = xs.slice(k, k + per)
    const part = new THREE.InstancedMesh(im.geometry, im.material, list.length)
    list.forEach((e, j) => {
      im.getMatrixAt(e.i, m)
      part.setMatrixAt(j, m)
      if (im.instanceColor) {
        im.getColorAt(e.i, c)
        part.setColorAt(j, c)
      }
    })
    part.castShadow = im.castShadow
    part.receiveShadow = im.receiveShadow
    part.computeBoundingSphere()
    out.push(part)
  }
  return out
}
