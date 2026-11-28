import * as THREE from 'three'
import type { ActivityCtx, ActivityRuntime } from './activities'
import { matcapTex, materials, rod, roundBox } from './actKit'

// ランニングマシン（トランクウィリティーの T2）：ベルトは壁（−Z の面）にあるので、走る人は部屋に対して「横向き」。
// 体はゴムのひも（バンジー）で引っぱられて、足がベルトにつく。ボタンをリズムよく押す（長押しでも）と走り、
// ベルトが流れ、足が動き、距離がのびる。ゴールの距離で「運動」の予定がすむ。
// カメラは走る人の目：頭は部屋の軸の側（+Z）、前は +Y（天頂の向き）、少し下を見る

const GOAL = 100
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()

function beltTex() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#3b5a3e'
  g.fillRect(0, 0, 64, 256)
  g.fillStyle = '#2a4330'
  for (let i = 0; i < 16; i++) g.fillRect(0, i * 16, 64, 5)
  g.fillStyle = 'rgba(255,255,255,0.12)'
  for (let i = 0; i < 16; i++) g.fillRect(0, i * 16 + 6, 64, 1)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1, 3)
  return t
}

export function create(): ActivityRuntime {
  let t0 = 0
  let power = 0
  let held = false
  let dist = 0
  let phase = 0
  let done = false
  let doneAt = 0
  let autoTap = 0
  let lastStep = 0
  let beltZ = -1.0
  const center = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const UPZ = new THREE.Vector3(0, 0, 1)
  let belt: THREE.Mesh | null = null
  let tex: THREE.Texture | null = null
  const feet: THREE.Object3D[] = []
  const legs: ReturnType<typeof rod>[] = []
  const cords: ReturnType<typeof rod>[] = []
  const hips = [new THREE.Vector3(), new THREE.Vector3()]
  const anchors = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const harness = [new THREE.Vector3(), new THREE.Vector3()]

  const tap = (ctx: ActivityCtx) => {
    power = Math.min(3.2, power + 0.75)
    if (!done) ctx.ui({ step: 'run', hold: 'run', meter: dist / GOAL, count: [Math.floor(dist), GOAL], label: 'meters' })
  }

  return {
    enter(ctx) {
      t0 = ctx.t
      const a = ctx.anchor
      center.set((a.min[0] + a.max[0]) / 2, (a.min[1] + a.max[1]) / 2, 0)
      // ベルトの面：部屋の軸の側から −Z へ、当たり判定をさがす
      const ray = new THREE.Ray(new THREE.Vector3(center.x, center.y, 0.6), new THREE.Vector3(0, 0, -1))
      const hit = ctx.module.bvh.raycastFirst(ray, THREE.DoubleSide)
      beltZ = hit && hit.distance < 2.5 ? hit.point.z : a.min[2] + 0.4
      center.z = beltZ
      const matcap = matcapTex()
      const mat = materials(matcap)
      tex = beltTex()
      // 流れるベルト（模型のベルトのすぐ上に重ねる）
      belt = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 1.3), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))
      belt.position.set(center.x, center.y, beltZ + 0.006)
      ctx.group.add(belt)
      // 両わきの手すり（ひもをかける所）
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(roundBox(0.04, 1.3, 0.05, 0.015), mat('#c9ced6'))
        rail.position.set(center.x + sx * 0.27, center.y, beltZ + 0.03)
        ctx.group.add(rail)
      }
      // くつ（左右）と、すね
      const shoe = roundBox(0.1, 0.24, 0.08, 0.035)
      for (let i = 0; i < 2; i++) {
        const f = new THREE.Group()
        const s = new THREE.Mesh(shoe, mat(i ? '#3f6fb8' : '#3f6fb8'))
        const sole = new THREE.Mesh(roundBox(0.105, 0.25, 0.02, 0.008), mat('#f2f2f0'))
        sole.position.z = -0.045
        f.add(s, sole)
        ctx.group.add(f)
        feet.push(f)
        const leg = rod(0.038, mat('#56688a'), 16)
        ctx.group.add(leg.mesh)
        legs.push(leg)
      }
      // ゴムのひも（体の両わき → 手すりの前と後ろ）
      for (let i = 0; i < 4; i++) {
        const c = rod(0.008, mat(i < 2 ? '#f2c230' : '#f2c230'))
        ctx.group.add(c.mesh)
        cords.push(c)
      }
      for (let i = 0; i < 4; i++) anchors[i].set(center.x + (i % 2 ? 0.27 : -0.27), center.y + (i < 2 ? 0.45 : -0.45), beltZ + 0.05)
      ctx.ui({ step: 'ready', hold: 'run', meter: 0, count: [0, GOAL], label: 'meters' })
      ctx.sound('pop')
    },
    update(ctx, dt) {
      const k = ctx.t - t0
      // 走る力：押すたびに増え、だんだん減る。長押しは、ゆっくり押し続けるのと同じ
      if (held) power = Math.min(3.2, power + dt * 1.6)
      if (ctx.auto && !done) {
        autoTap -= dt
        if (autoTap <= 0 && k > 1.3) {
          autoTap = 0.34
          tap(ctx)
        }
      }
      power *= Math.exp(-dt * 0.7)
      const speed = done ? power * 0.5 : power
      if (!done && k > 1.0) dist = Math.min(GOAL, dist + speed * dt * 3.0)
      phase += speed * dt * 4.2
      if (tex) tex.offset.y -= speed * dt * 0.55
      // 足：交互に前後と、少し浮く（ひもが引きもどす）
      const stride = Math.min(0.22, 0.05 + speed * 0.06)
      for (let i = 0; i < 2; i++) {
        const p = phase + i * Math.PI
        const f = feet[i]
        f.position.set(center.x + (i ? 0.1 : -0.1), center.y - 0.05 + Math.sin(p) * stride, beltZ + 0.05 + Math.max(0, Math.cos(p)) * 0.06 * Math.min(1, speed))
        hips[i].set(center.x + (i ? 0.09 : -0.09), center.y - 0.12, beltZ + 0.85)
        legs[i].set(hips[i], _a.copy(f.position).add(_b.set(0, -0.05, 0.05)))
      }
      // 足音（足がベルトに着くとき）
      const stepN = Math.floor(phase / Math.PI)
      if (stepN !== lastStep && speed > 0.4) {
        lastStep = stepN
        ctx.sound('step')
      }
      // 目：腰の上。走るとはずむ（ひもに引かれて、ベルトへもどる）
      const bob = Math.abs(Math.sin(phase)) * 0.025 * Math.min(1, speed)
      // 足とベルトが画面の上半分に来るように（下はカードとボタン）
      eye.set(center.x, center.y - 0.42, beltZ + 1.42 + bob)
      look.set(center.x, center.y - 0.3, beltZ + 0.4)
      ctx.view(eye, look, UPZ)
      // ひも：体の両わき（腰）から手すりへ。強く走ると、ぴんと張ってふるえる
      harness[0].set(center.x - 0.2, center.y - 0.25, beltZ + 1.0 + bob)
      harness[1].set(center.x + 0.2, center.y - 0.25, beltZ + 1.0 + bob)
      const wob = Math.sin(ctx.t * 40) * 0.004 * Math.min(1, speed)
      for (let i = 0; i < 4; i++) cords[i].set(_a.copy(harness[i % 2]).add(_b.set(wob, 0, 0)), anchors[i])
      if (!done) {
        ctx.ui({ step: k < 1 || dist < 3 ? 'ready' : 'run', hold: 'run', meter: dist / GOAL, count: [Math.floor(dist), GOAL], label: 'meters' })
        if (dist >= GOAL) {
          done = true
          doneAt = ctx.t
          ctx.finish()
          ctx.sound('ding')
          ctx.ui({ step: null, fact: 'main', buttons: ['again', 'done'] })
        }
      } else if (ctx.auto && ctx.t - doneAt > 5) ctx.exit()
    },
    leave() {
      feet.length = 0
      legs.length = 0
      cords.length = 0
    },
    press(ctx, key, down) {
      if (key === 'run') {
        held = down
        if (down && !done) tap(ctx)
      } else if (key === 'again') {
        done = false
        dist = 0
        power = 0
        t0 = ctx.t - 1
        ctx.ui({ step: 'ready', hold: 'run', meter: 0, count: [0, GOAL], label: 'meters' })
      } else if (key === 'done') ctx.exit()
    },
  }
}
