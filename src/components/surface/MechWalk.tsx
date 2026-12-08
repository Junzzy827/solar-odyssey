import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { LANDER_POS, type Terrain } from './terrain'
import { meshHeight, nearRocks, onRocks, rockBodies } from './Rover'
import { isWide, roverRangeFor, wideNow, type RockBody } from './wideGround'
import { ROVER_RANGE, roverFocus } from '../../state/rover'
import { useLanding } from '../../state/landing'
import { bindSuitKeys, suitCam, suitDebug, suitInput, suitPose, useSuitWalk } from '../../state/suitWalk'
import { lowMemory } from '../../state/quality'
import { Footprints } from './footprints'
import { Regolith } from './regolith'
import { windFor } from './landerFx'
import { flameFragment, flameGeometry, flameVertex } from '../ship/MechBuddy'
import { useLookAround } from './SuitWalk'
import type { SkyNow } from './skyNow'

// メカ「オリオン」に乗って地表を歩く（junji さんのモデル mech.glb。宇宙では自機の横を飛ぶ相棒）。
// 宇宙服より大きく速く、ジェットで空も飛べる。子どもが「乗ってみたい」と思える楽しさを優先：
// - 歩く（Walk の動き。速さに合わせて足を速める）・Shift／「走る」で走る
// - Space／「ジェット」を押しているあいだ、8 つのスラスターを噴かして上昇。はなすと降りる（弱い重力の星でも降りすぎて待たないよう、少し強めに落とす）
// - 強く着地すると、ひざをついて受ける（Guard）。砂が大きく飛ぶ
// - しばらく何もしないと、その場で正座して待つ（Seiza）
// 動かし方・カメラ・行ける範囲・着陸船は宇宙服（SuitWalk.tsx）と同じ。

const url = (file: string) => `${import.meta.env.BASE_URL}models/${file}`
const file = () => (lowMemory() ? 'mech-lite.glb' : 'mech.glb')

/** 地表でのメカの高さ（m）。模型は高さ約 1 */
export const MECH_H = 25
/** 最初に作った 5 m のときからの倍率（距離・砂・足あとなどをこれでそろえる） */
const K = MECH_H / 5
/** 歩く・走る・空中の最高速度（m/s） */
const WALK = 10
const RUN = 22
const AIR_TOP = 30
/** Walk の動き 1 回ぶん（1.2 秒）で進む長さ（m、MECH_H のとき）。足がすべって見えない速さに合わせる */
const STRIDE = 4.2 * K
/** 体の半径（岩・着陸船にぶつかる） */
const BODY_R = 1.4 * K
/** 着陸船の脚と胴の半径（m） */
const LANDER_R = 11
/** ジェットで上がれる高さ（地面から m）。地面の読み込みが追いつく高さまで */
const CEILING = 90
/** 何秒止まっていたら正座するか */
const SEIZA_AFTER = 14
/** 動きを切り替えるときの重ね合わせ（秒） */
const FADE = 0.3

type Thruster = { flame: THREE.Mesh; radius: number; length: number; seed: number }

type St = {
  x: number
  z: number
  y: number
  vx: number
  vz: number
  vy: number
  heading: number
  grounded: boolean
  still: number
  guard: number
  touched: number
  power: number
  time: number
  pitch: number
  roll: number
  /** 足ごと：地面からの高さのいちばん低い値（ゆっくり忘れる）と、前のコマで着いていたか */
  footMin: [number, number]
  plant: [boolean, boolean]
  current: string
}

export function MechWalk({ terrain, sky }: { terrain: Terrain; sky: SkyNow }) {
  const gltf = useGLTF(url(file()))
  const { camera, gl } = useThree()
  const def = terrain.def
  const g = def.gravity * 9.81
  // 空中から降りるときの重さ：弱い重力の星でも待たずに降りてこられるように
  const gFall = Math.max(g, 1.6)

  const { scene, mixer, actions, thrusters, glow, flameMat, feet } = useMemo(() => {
    const scene = cloneSkinned(gltf.scene) as THREE.Group
    const flameMat = new THREE.ShaderMaterial({
      vertexShader: flameVertex,
      fragmentShader: flameFragment,
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    const geo = flameGeometry()
    const thrusters: Thruster[] = []
    let glow: THREE.MeshStandardMaterial | null = null
    const feet: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (o.name === 'foot_L') feet[0] = o
      if (o.name === 'foot_R') feet[1] = o
      if (o.name.startsWith('thruster_')) {
        const radius = (o.userData.nozzle_radius_m as number) ?? 0.012
        const length = (o.userData.flame_ref_length_m as number) ?? 0.06
        const flame = new THREE.Mesh(geo, flameMat)
        flame.frustumCulled = false
        flame.renderOrder = 2
        o.add(flame)
        thrusters.push({ flame, radius, length, seed: thrusters.length * 1.7 })
      }
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.frustumCulled = false
      mesh.castShadow = true
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]
      const fixed = mats.map((m) => {
        if (m.name !== 'nozzle_glow') return m
        glow ??= m.clone()
        return glow
      })
      mesh.material = Array.isArray(mesh.material) ? fixed : fixed[0]
    })
    const mixer = new THREE.AnimationMixer(scene)
    const actions = Object.fromEntries(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)])) as Record<string, THREE.AnimationAction>
    for (const name of ['Guard', 'Seiza']) {
      actions[name]?.setLoop(THREE.LoopOnce, 1)
      if (actions[name]) actions[name].clampWhenFinished = true
    }
    return { scene, mixer, actions, thrusters, glow: glow as THREE.MeshStandardMaterial | null, flameMat, feet }
  }, [gltf])

  useEffect(() => {
    actions.Idle?.play()
    return () => {
      mixer.stopAllAction()
      flameMat.dispose()
    }
  }, [actions, mixer, flameMat])

  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)

  const staticRocks = useMemo(() => rockBodies(terrain), [terrain])
  const rocksNow = () => (isWide(terrain) && wideNow.world ? wideNow.world.cells : staticRocks)
  const range = roverRangeFor(terrain, ROVER_RANGE)
  const prints = useMemo(() => new Footprints(def.ground, lowMemory() ? 160 : 400, 4.2 * K), [def.ground])
  useEffect(() => () => prints.dispose(), [prints])
  const hasAir = !!def.sky
  const dust = useMemo(() => new Regolith(lowMemory() ? 300 : 700, new THREE.Color(def.ground), hasAir, g, windFor(def.id, hasAir), 3.5 * K * 0.6), [def, hasAir, g])
  useEffect(() => () => dust.dispose(), [dust])
  const dustBase = useMemo(() => new THREE.Color(def.ground).lerp(new THREE.Color('#ffffff'), 0.12), [def.ground])

  const rockList = useRef<RockBody[]>([])
  const groundAt = (x: number, z: number) => {
    const base = meshHeight(terrain, x, z)
    const list = rockList.current
    return list.length ? onRocks(list, x, z, base) : base
  }

  // 着陸船の手前から、着陸船を背にして出る（大きいので少し離れたところ）
  const st = useRef<St | null>(null)
  if (!st.current) {
    const away = Math.atan2(-LANDER_POS.x, -LANDER_POS.y)
    const d = LANDER_R + BODY_R + 8
    const x = LANDER_POS.x + -Math.sin(away + Math.PI) * d
    const z = LANDER_POS.y + -Math.cos(away + Math.PI) * d
    const heading = Math.atan2(-(x - LANDER_POS.x), -(z - LANDER_POS.y))
    st.current = { x, z, y: meshHeight(terrain, x, z), vx: 0, vz: 0, vy: 0, heading, grounded: true, still: 0, guard: 0, touched: -9, power: 0, time: 0, pitch: 0, roll: 0, footMin: [9, 9], plant: [true, true], current: 'Idle' }
    suitCam.yaw = heading + 0.6
    suitCam.pitch = 0.22
    suitCam.dist = 70
  }

  useEffect(() => bindSuitKeys(), [])
  useEffect(() => {
    suitDebug.place = (x, z, heading) => {
      const s = st.current
      if (s) Object.assign(s, { x, z, y: meshHeight(terrain, x, z), vx: 0, vz: 0, vy: 0, heading, grounded: true })
    }
    return () => void (suitDebug.place = null)
  }, [terrain])

  useLookAround(gl.domElement, () => {
    if (st.current) st.current.touched = performance.now() / 1000
  }, 20, 160)

  const tmp = useMemo(() => ({ cam: new THREE.Vector3(), look: new THREE.Vector3(), foot: new THREE.Vector3() }), [])

  const play = (s: St, name: string, scale = 1) => {
    const next = actions[name]
    if (!next) return
    next.timeScale = scale
    if (name === s.current) return
    next.reset().play()
    actions[s.current]?.crossFadeTo(next, FADE, false)
    s.current = name
  }

  /** 足 i の場所の砂を、向き (dx, dz) へ飛ばす */
  const kickAt = (x: number, z: number, dx: number, dz: number, power: number, spread: number, n: number) => {
    if (def.dust) dust.kick(x, groundAt(x, z), z, dx, dz, power * 2, spread, n)
  }

  useFrame((_, rawDt) => {
    const s = st.current!
    if (useLanding.getState().phase !== 'surface') return
    const now = performance.now() / 1000
    const dt = Math.min(rawDt, 0.05)
    s.time += dt

    // ---- 入力：カメラの向きで前後左右 ----
    let ix = suitInput.x
    let iz = suitInput.z
    if (suitDebug.move) [ix, iz] = suitDebug.move
    const len = Math.hypot(ix, iz)
    if (len > 1) {
      ix /= len
      iz /= len
    }
    const run = suitInput.run || useSuitWalk.getState().run
    const fx = -Math.sin(suitCam.yaw)
    const fz = -Math.cos(suitCam.yaw)
    const wantX = fx * iz + Math.cos(suitCam.yaw) * ix
    const wantZ = fz * iz - Math.sin(suitCam.yaw) * ix
    const want = Math.min(1, Math.hypot(wantX, wantZ))
    const jet = suitInput.jet
    suitInput.jump = false

    rockList.current = [...nearRocks(rocksNow(), s.x, s.z)]
    const gy0 = groundAt(s.x, s.z)

    // ---- 速さ ----
    const top = s.grounded ? (run ? RUN : WALK) : AIR_TOP
    const accel = s.grounded ? 9 : jet ? 6 : 2.5
    if (s.guard <= 0) {
      const tx = want > 0.05 ? (wantX / Math.max(want, 1e-6)) * top * want : 0
      const tz = want > 0.05 ? (wantZ / Math.max(want, 1e-6)) * top * want : 0
      // 空中で何も押していなければ、ほとんど勢いのまま
      if (s.grounded || want > 0.05) {
        const dvx = tx - s.vx
        const dvz = tz - s.vz
        const dv = Math.hypot(dvx, dvz)
        const step = accel * dt
        if (dv <= step) {
          s.vx = tx
          s.vz = tz
        } else {
          s.vx += (dvx / dv) * step
          s.vz += (dvz / dv) * step
        }
      }
    } else {
      s.vx *= Math.exp(-6 * dt)
      s.vz *= Math.exp(-6 * dt)
    }
    if (want > 0.05 && s.guard <= 0) {
      const target = Math.atan2(-wantX, -wantZ)
      let d = target - s.heading
      d = Math.atan2(Math.sin(d), Math.cos(d))
      s.heading += d * Math.min(1, dt * (s.grounded ? 5 : 2.5))
    }
    const speed = Math.hypot(s.vx, s.vz)

    // ---- ジェット ----
    if (jet && s.grounded && s.guard <= 0) {
      s.grounded = false
      s.vy = 6
      kickAt(s.x, s.z, 0, 1, 1.2, 1, 30)
    }
    if (!s.grounded) {
      const alt = s.y - gy0
      if (jet) {
        // 上がる力：重さに打ち勝って、ゆっくり加速。天井に近づいたら浮かんで止まる
        const up = alt > CEILING ? -1.5 * (alt - CEILING) - 1.2 * s.vy : 11
        s.vy += up * dt
        s.vy = Math.min(s.vy, 16)
      } else s.vy -= gFall * dt
      s.vy = Math.max(s.vy, -40)
    }

    // ---- 動く ----
    let nx = s.x + s.vx * dt
    let nz = s.z + s.vz * dt
    let edge = false
    if (Math.abs(nx) > range || Math.abs(nz) > range) {
      nx = THREE.MathUtils.clamp(nx, -range, range)
      nz = THREE.MathUtils.clamp(nz, -range, range)
      s.vx *= 0.3
      s.vz *= 0.3
      edge = true
    }
    const lx = nx - LANDER_POS.x
    const lz = nz - LANDER_POS.y
    const ld = Math.hypot(lx, lz)
    if (ld < LANDER_R + BODY_R - 1.4 && ld > 1e-4 && s.y < meshHeight(terrain, LANDER_POS.x, LANDER_POS.y) + 7) {
      nx = LANDER_POS.x + (lx / ld) * (LANDER_R + BODY_R - 1.4)
      nz = LANDER_POS.y + (lz / ld) * (LANDER_R + BODY_R - 1.4)
    }
    // 大きな岩（ひざより高い）は、上から乗る以外は越えられない
    for (const r of rockList.current) {
      if (r.h < 0.45 * MECH_H || s.y > r.t - 0.3) continue
      const dx = nx - r.x
      const dz = nz - r.z
      const d = Math.hypot(dx, dz)
      const min = r.r + BODY_R
      if (d < min && d > 1e-4) {
        nx = r.x + (dx / d) * min
        nz = r.z + (dz / d) * min
      }
    }
    s.x = nx
    s.z = nz
    const gy = groundAt(s.x, s.z)
    if (s.grounded) {
      if (s.y - gy > 1.5) {
        s.grounded = false
        s.vy = 0
      } else s.y = gy
    } else {
      s.y += s.vy * dt
      if (s.y <= gy && s.vy <= 0) {
        const fall = -s.vy
        s.y = gy
        s.vy = 0
        s.grounded = true
        // 両足で着地：足あとと砂。強く落ちたらひざをついて受ける
        prints.add(s.x, s.z, s.heading, 0, groundAt)
        prints.add(s.x, s.z, s.heading, 1, groundAt)
        useSuitWalk.setState({ steps: prints.total })
        const p = Math.min(2, 0.5 + fall / 6)
        kickAt(s.x, s.z, Math.sin(s.heading), Math.cos(s.heading), p, 1, Math.round(16 + 10 * p))
        if (fall > 14) {
          s.guard = 0.9
          s.vx *= 0.3
          s.vz *= 0.3
        }
      }
    }
    if (edge !== useSuitWalk.getState().edge) useSuitWalk.setState({ edge })

    // ---- 動き ----
    const input = want > 0.05 || jet
    s.still = input || speed > 0.2 || !s.grounded ? 0 : s.still + dt
    s.guard -= dt
    if (s.guard > 0) play(s, 'Guard')
    else if (!s.grounded) play(s, 'Fly')
    else if (speed > 0.35) play(s, 'Walk', THREE.MathUtils.clamp((speed * 1.2) / STRIDE, 0.4, 2.4))
    else play(s, s.still > SEIZA_AFTER ? 'Seiza' : 'Idle')
    mixer.update(dt)

    // 噴射：ジェット中は強く、空中で切ったときは弱く（姿勢を保つ）、地面では消す
    const target = !s.grounded ? (jet ? 1 : 0.25) : 0
    s.power += (target - s.power) * (1 - Math.exp(-(target > s.power ? 8 : 3) * dt))
    flameMat.uniforms.uPower.value = s.power
    flameMat.uniforms.uTime.value = s.time
    for (const t of thrusters) {
      const flick = 1 + 0.12 * Math.sin(s.time * 31 + t.seed) + 0.06 * Math.sin(s.time * 73 + t.seed * 3)
      const ln = t.length * (0.8 + 7 * s.power) * flick
      const r = t.radius * (1.2 + 0.6 * s.power)
      t.flame.scale.set(r, ln, r)
      t.flame.visible = s.power > 0.02
    }
    if (glow) glow.emissiveIntensity = 0.6 + 5 * s.power
    // ジェットが地面に近いと、足もとの砂を吹き飛ばす
    const alt = s.y - gy
    if (s.power > 0.3 && alt < 40 && def.dust) {
      const k = (1 - alt / 40) * s.power
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2
        kickAt(s.x + Math.cos(a) * 1.5 * K, s.z + Math.sin(a) * 1.5 * K, Math.cos(a), Math.sin(a), 0.6 + 1.2 * k, 0.15, Math.ceil(3 * k))
      }
    }

    // 体の傾き：空中は進む向きへ前に倒れ、曲がると少し傾く。走るときは少し前かがみ
    const hs = Math.hypot(s.vx, s.vz)
    const pitchTo = !s.grounded ? -0.55 * Math.min(1, hs / AIR_TOP) : s.current === 'Walk' ? -0.12 * Math.min(1, Math.max(0, (hs - WALK) / (RUN - WALK))) : 0
    s.pitch += (pitchTo - s.pitch) * (1 - Math.exp(-3 * dt))
    s.roll += ((!s.grounded ? -0.3 * Math.max(-1, Math.min(1, ix)) : 0) - s.roll) * (1 - Math.exp(-3 * dt))
    root.current.position.set(s.x, s.y, s.z)
    root.current.rotation.set(0, s.heading + Math.PI, 0)
    body.current.rotation.set(-s.pitch, 0, s.roll)

    // 歩いているとき：足が地面に着いた瞬間に足あとと砂
    if (s.grounded && s.current === 'Walk') {
      root.current.updateMatrixWorld(true)
      for (let i = 0; i < 2; i++) {
        const f = feet[i]
        if (!f) continue
        f.getWorldPosition(tmp.foot)
        const h = tmp.foot.y - s.y
        s.footMin[i] = Math.min(h, s.footMin[i] + dt * 0.05)
        const planted = h < s.footMin[i] + MECH_H * 0.025
        if (planted && !s.plant[i]) {
          // footprints.add は体の中心から左右へずらすので、足の場所から逆にずらして渡す
          const off = (i === 0 ? -0.13 : 0.13) * 4.2 * K
          prints.add(tmp.foot.x - Math.cos(s.heading) * off, tmp.foot.z + Math.sin(s.heading) * off, s.heading, i, groundAt)
          useSuitWalk.setState({ steps: prints.total })
          kickAt(tmp.foot.x, tmp.foot.z, Math.sin(s.heading), Math.cos(s.heading), 0.35 + 0.25 * Math.min(1, hs / RUN), 0.5, 6)
        }
        s.plant[i] = planted
      }
    } else s.plant = [true, true]

    roverFocus.set(s.x, s.y, s.z)
    Object.assign(suitPose, { x: s.x, y: s.y, z: s.z, heading: s.heading, speed, grounded: s.grounded })
    prints.update(dt)
    dust.update(dt)
    const cam = camera as THREE.PerspectiveCamera
    dust.material.uniforms.uScale.value = (gl.domElement.height || 720) / (2 * Math.tan((cam.fov * Math.PI) / 360))
    const lit = Math.max(0.15, Math.min(1, sky.sunDir.y * 3 + 0.2))
    dust.material.uniforms.uColor.value.copy(dustBase).multiplyScalar(lit)
    dust.material.uniforms.uShadow.value.copy(dustBase).multiplyScalar(lit * 0.35 + 0.04)
    dust.material.uniforms.uSunView.value.copy(sky.sunDir).transformDirection(cam.matrixWorldInverse)

    // ---- カメラ：後ろから追う。手で動かしてしばらくは、そのまま ----
    if (want > 0.05 && now - s.touched > 1.5) {
      let d = s.heading - suitCam.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      suitCam.yaw += d * Math.min(1, dt * 1.2)
    }
    const cp = Math.cos(suitCam.pitch)
    tmp.look.set(s.x, s.y + MECH_H * 0.65, s.z)
    tmp.cam.set(s.x + Math.sin(suitCam.yaw) * cp * suitCam.dist, s.y + MECH_H * 0.8 + Math.sin(suitCam.pitch) * suitCam.dist, s.z + Math.cos(suitCam.yaw) * cp * suitCam.dist)
    const minY = meshHeight(terrain, tmp.cam.x, tmp.cam.z) + 0.6
    if (tmp.cam.y < minY) tmp.cam.y = minY
    const first = (cam.userData.suitCam ?? 0) < now - 0.5
    cam.userData.suitCam = now
    if (first) cam.position.copy(tmp.cam)
    else cam.position.lerp(tmp.cam, 1 - Math.exp(-dt * 6))
    cam.lookAt(tmp.look)
    if (Math.abs(cam.fov - 55) > 0.05) {
      cam.fov += (55 - cam.fov) * Math.min(1, dt * 5)
      cam.updateProjectionMatrix()
    }
  })

  return (
    <>
      {/* 模型の前は +Z、歩く向き（heading）は -Z が前なので半回転。腰の高さで傾ける */}
      <group ref={root}>
        <group position={[0, MECH_H * 0.5, 0]}>
          <group ref={body}>
            <group position={[0, -MECH_H * 0.5, 0]} scale={MECH_H}>
              <primitive object={scene} />
            </group>
          </group>
        </group>
      </group>
      <primitive object={prints.mesh} />
      <primitive object={dust.points} />
    </>
  )
}
