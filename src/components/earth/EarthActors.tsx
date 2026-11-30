import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { isTouchDevice } from '../../state/input'
import { lowMemory } from '../../state/quality'
import { EXHIBITS, earthInput, nextTalk, openCard, openTalk, useEarthTown, type EarthNear } from '../../state/earthTown'
import { ui } from '../../i18n'
import { prepareVrmPeople, VrmPerson, type MotionData, type VrmModel } from '../walk/vrmPeople'
import { Mannequin, type Motion, type Person } from '../walk/figure'
import { EXHIBIT_AT, GUIDE, START, STROLLS, insideMuseum, pushOut, solidAt, startAt } from './townLayout'

// 地球の町の人：自分（後ろから見るカメラ）、博物館の案内役（学芸員のリナ）、歩道を歩く町の人。
// 自分と町の人は公園と同じ Rocketbox の人。案内役は Business_Female_02（junji さんに見せた候補 A。仮）

/** 案内役の素材（public/walk/mobs/rocketbox/<file>.glb）と身長 */
export const GUIDE_MODEL = { file: 'Business_Female_02', height: 1.66 }

const WALK = 1.6
const RUN = 4.6
const JUMP = 3.6
const G = 9.8
const RAD = 0.32

/** 自分の位置（町の HUD・デバッグが読む） */
export const earthWalker = { x: 0, z: 0, h: 0, yaw: 0, speed: 0 }

function seeded(n: number) {
  let s = n
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

type Stroller = { p: Person; line: (typeof STROLLS)[number]; x: number; dir: 1 | -1; speed: number; pause: number }

export function EarthActors() {
  const { camera, scene } = useThree()
  const st = useMemo(
    () => ({
      me: new Mannequin({ height: 1.72, skin: 0xd9b59a, hair: 0x3a2a20, top: 0x4a7aa8, bottom: 0x39404a, shoes: 0x2a2a2a }) as Person,
      guide: null as VrmPerson | null,
      people: [] as Stroller[],
      yaw: 0,
      body: 0,
      pitch: 0.18,
      dist: 4.4,
      vy: 0,
      air: false,
      jumpT: 0,
      phase: 0,
      cam: new THREE.Vector3(),
      camInit: false,
    }),
    [],
  )

  // はじめの場所
  useEffect(() => {
    const s = useEarthTown.getState().start
    const at = s === 'street' ? START.street : s === 'museum' ? START.museum : startAt(s)
    earthWalker.x = at.x
    earthWalker.z = at.z
    earthWalker.h = 0
    st.yaw = st.body = at.yaw
    st.camInit = false
    let dead = false
    ;(async () => {
      try {
        const models = await prepareVrmPeople()
        if (dead || !models.length) return
        const old = st.me
        st.me = new VrmPerson(models[0], seeded(77), 1, true)
        old.group.removeFromParent()
        old.dispose()
        // 町の人：歩道を行ったり来たり（スマホは少なめ）
        const n = Math.min(lowMemory() ? 3 : STROLLS.length, models.length - 1)
        const r = seeded(5)
        for (let i = 0; i < n; i++) {
          const model = models[1 + ((i * 3) % (models.length - 1))] as VrmModel
          const line = STROLLS[i]
          st.people.push({ p: new VrmPerson(model, seeded(100 + i)), line, x: line.x0 + r() * (line.x1 - line.x0), dir: r() < 0.5 ? 1 : -1, speed: 1.1 + r() * 0.4, pause: 0 })
        }
        // 案内役
        const base = import.meta.env.BASE_URL
        const motions = (await fetch(`${base}walk/motions.json`).then((x) => x.json())) as MotionData
        const [g] = await (await import('../walk/trialPeople')).loadRocketboxPeople(base, motions, [GUIDE_MODEL])
        if (dead) return
        st.guide = new VrmPerson(g, seeded(9))
        st.guide.group.position.set(GUIDE.x, 0, GUIDE.z)
        st.guide.group.rotation.y = GUIDE.yaw
      } catch (e) {
        console.error('[earth] people', e)
      } finally {
        if (!dead) useEarthTown.setState({ peopleReady: true })
      }
    })()
    return () => {
      dead = true
      st.me.dispose()
      st.guide?.dispose()
      for (const s of st.people) s.p.dispose()
      st.people = []
      st.guide = null
    }
  }, [st])

  const tmp = useMemo(() => ({ head: new THREE.Vector3(), want: new THREE.Vector3(), dir: new THREE.Vector3(), p: { x: 0, z: 0 } }), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    for (const g of [st.me.group, st.guide?.group, ...st.people.map((s) => s.p.group)]) if (g && !g.parent) scene.add(g)
    earthCtl.scene = scene
    const w = useEarthTown.getState()
    if (earthCtl.tp) {
      const t = earthCtl.tp
      earthWalker.x = t.x
      earthWalker.z = t.z
      st.yaw = st.body = t.yaw
      if (t.pitch !== undefined) st.pitch = t.pitch
      if (t.dist !== undefined) st.dist = t.dist
      st.camInit = false
      earthCtl.tp = null
    }
    const talking = w.talk !== null || w.card !== null

    // ---- 向き ----
    st.yaw -= earthInput.lookX
    st.pitch = THREE.MathUtils.clamp(st.pitch + earthInput.lookY, -0.5, 1.0)
    earthInput.lookX = earthInput.lookY = 0
    if (earthInput.zoom) {
      st.dist = THREE.MathUtils.clamp(st.dist * (1 + earthInput.zoom * 0.12), 1.8, 10)
      earthInput.zoom = 0
    }

    // ---- 歩く ----
    let f = earthInput.fwd - earthInput.stickY
    let r = earthInput.right + earthInput.stickX
    if (talking) f = r = 0
    const l = Math.hypot(f, r)
    if (l > 1) {
      f /= l
      r /= l
    }
    const run = earthInput.shift || earthInput.run
    const sp = (run ? RUN : WALK) * Math.min(1, Math.hypot(f, r))
    const sy = Math.sin(st.yaw)
    const cy = Math.cos(st.yaw)
    // 前 = カメラの向き（-z を yaw だけ回した向き）
    const vx = (-sy * f + cy * r) * sp
    const vz = (-cy * f - sy * r) * sp
    tmp.p.x = earthWalker.x + vx * dt
    tmp.p.z = earthWalker.z + vz * dt
    pushOut(tmp.p, RAD)
    earthWalker.speed = Math.hypot(tmp.p.x - earthWalker.x, tmp.p.z - earthWalker.z) / Math.max(dt, 1e-4)
    earthWalker.x = tmp.p.x
    earthWalker.z = tmp.p.z
    if (sp > 0.05) {
      const want = Math.atan2(-vx, -vz)
      let d = want - st.body
      d = Math.atan2(Math.sin(d), Math.cos(d))
      st.body += d * Math.min(1, dt * 10)
    }
    // ジャンプ
    if (earthInput.jump && !st.air && !talking) {
      st.vy = JUMP
      st.air = true
      st.jumpT = 0
    }
    earthInput.jump = false
    if (st.air) {
      st.vy -= G * dt
      earthWalker.h += st.vy * dt
      st.jumpT += dt
      if (earthWalker.h <= 0) {
        earthWalker.h = 0
        st.vy = 0
        st.air = false
      }
    }
    const motion: Motion = st.air ? 'jump' : earthWalker.speed > 2.6 ? 'run' : earthWalker.speed > 0.15 ? 'walk' : 'idle'
    st.phase += dt * earthWalker.speed
    st.me.group.position.set(earthWalker.x, earthWalker.h, earthWalker.z)
    st.me.group.rotation.y = st.body
    st.me.pose(motion, st.phase, dt, earthWalker.speed)
    earthWalker.yaw = st.body

    // ---- 中・外 ----
    const inside = insideMuseum(earthWalker.x, earthWalker.z)
    if (inside !== w.inside) useEarthTown.setState({ inside })

    // ---- 近くのもの ----
    let near: EarthNear = null
    let best = Infinity
    const dg = Math.hypot(earthWalker.x - GUIDE.x, earthWalker.z - GUIDE.z)
    if (dg < 2.8) {
      near = 'guide'
      best = dg - 1
    }
    for (const id of EXHIBITS) {
      const e = EXHIBIT_AT[id]
      const d = Math.hypot(earthWalker.x - e.x, earthWalker.z - e.z) - e.r
      if (d < 3.4 && d < best) {
        near = id
        best = d
      }
    }
    if (near !== w.near) useEarthTown.setState({ near })
    if (earthInput.use) {
      earthInput.use = false
      if (w.talk !== null) nextTalk(talkLines().length)
      else if (w.card) useEarthTown.setState({ card: null })
      else if (near === 'guide') openTalk()
      else if (near) openCard(near)
    }

    // ---- 案内役：近くの人を見る。話しているときは体もこちらへ ----
    tmp.head.set(earthWalker.x, earthWalker.h + 1.55, earthWalker.z)
    if (st.guide) {
      const g = st.guide
      g.look(dg < 6 ? tmp.head : null)
      const want = dg < 3.5 ? Math.atan2(-(earthWalker.x - GUIDE.x), -(earthWalker.z - GUIDE.z)) : GUIDE.yaw
      let d = want - g.group.rotation.y
      d = Math.atan2(Math.sin(d), Math.cos(d))
      g.group.rotation.y += d * Math.min(1, dt * 2)
      g.pose(w.talk !== null && w.talk === 0 ? 'wave' : 'idle', 0, dt)
    }

    // ---- 町の人 ----
    for (const s of st.people) {
      if (s.pause > 0) {
        s.pause -= dt
        s.p.pose('idle', 0, dt)
        continue
      }
      s.x += s.dir * s.speed * dt
      if (s.x > s.line.x1 || s.x < s.line.x0) {
        s.dir = s.x > s.line.x1 ? -1 : 1
        s.pause = 2 + Math.random() * 4
      }
      // 自分にぶつかりそうなら、少しよける
      const side = Math.abs(s.x - earthWalker.x) < 1.2 && Math.abs(s.line.z - earthWalker.z) < 0.9 ? 0.9 * Math.sign(s.line.z - earthWalker.z || 1) : 0
      s.p.group.position.set(s.x, 0, s.line.z + side)
      s.p.group.rotation.y = s.dir > 0 ? -Math.PI / 2 : Math.PI / 2
      s.p.pose('walk', 0, dt, s.speed)
    }

    // ---- カメラ（後ろから。壁の中に入らないように縮める） ----
    const dist = inside ? Math.min(st.dist, 3.6) : st.dist
    const cp = Math.cos(st.pitch)
    tmp.dir.set(Math.sin(st.yaw) * cp, Math.sin(st.pitch), Math.cos(st.yaw) * cp)
    let k = 1
    for (let i = 1; i <= 16; i++) {
      const t = (i / 16) * dist
      const x = tmp.head.x + tmp.dir.x * t
      const y = tmp.head.y + tmp.dir.y * t
      const z = tmp.head.z + tmp.dir.z * t
      if (solidAt(x, y, z) || y < 0.25) {
        k = Math.max(0.12, (i - 1.3) / 16)
        break
      }
    }
    tmp.want.copy(tmp.head).addScaledVector(tmp.dir, dist * k)
    if (!st.camInit) {
      st.cam.copy(tmp.want)
      st.camInit = true
    }
    st.cam.lerp(tmp.want, Math.min(1, dt * (isTouchDevice() ? 10 : 14)))
    camera.position.copy(st.cam)
    camera.lookAt(tmp.head.x, tmp.head.y + 0.15, tmp.head.z)
  })
  return null
}

/** 案内役の話（はじめて・もう一度） */
export function talkLines() {
  const g = ui().earthTown.guide
  return sessionVisits.count > 0 ? g.again : g.lines
}
/** 展示から帰ってきた回数（この起動のあいだ）。帰ってきたら案内役の話が「おかえりなさい」になる */
export const sessionVisits = { count: 0 }

/** デバッグ・撮影：その場所へ（__sv.earth.tp）。yaw：向き、pitch：カメラの上下、dist：カメラの距離 */
export const earthCtl = { tp: null as null | { x: number; z: number; yaw: number; pitch?: number; dist?: number }, scene: null as THREE.Scene | null }
export function earthTeleport(x: number, z: number, yaw = 0, pitch?: number, dist?: number) {
  earthCtl.tp = { x, z, yaw, pitch, dist }
}
