import * as THREE from 'three'
import type { ActivityCtx, ActivityRuntime } from './activities'
import { ease, matcapTex, materials, roundBox } from './actKit'

// 野菜を育てる箱（コロンバスのラックの小さな箱）：上のふたに赤と青の光（まぜるとピンク）。とうめいな じゃばらの中に、
// 土のかわりの小さな まくら（種をうえたもの）が 6 つ。ボタンを押しているあいだ時間がすすみ（33 日）、レタスがのびる。
// 3 つの葉をタップしてとり、「食べる」。模型の箱の前に、引き出したように重ねて作る（面は +Z）

const DAYS = 33
const HARVEST = 3
const GROW_RATE = 7 // 日 / 秒（押しているあいだ）
const _v = new THREE.Vector3()
const _s = new THREE.Sphere()
const _hit = new THREE.Vector3()

function ledTex() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#ff8fd8'
  g.fillRect(0, 0, 128, 96)
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 3 === 0 ? '#6a7cff' : '#ff3b5c'
      g.beginPath()
      g.arc(8 + x * 16, 8 + y * 16, 4, 0, Math.PI * 2)
      g.fill()
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function glowTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,120,220,0.9)')
  grad.addColorStop(0.5, 'rgba(255,90,200,0.35)')
  grad.addColorStop(1, 'rgba(255,90,200,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

type Plant = { g: THREE.Group; leaves: THREE.Mesh[]; seed: number; state: 'grow' | 'picked' | 'eaten'; t: number; ready: boolean }

export function create(): ActivityRuntime {
  let step: 'grow' | 'harvest' | 'eat' | 'eating' | 'fact' = 'grow'
  let stepAt = 0
  let t0 = 0
  let day = 0
  let held = false
  let picked = 0
  let autoNext = 0
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const box = new THREE.Group()
  const plants: Plant[] = []
  let front: THREE.Mesh | null = null
  let glow: THREE.Sprite | null = null

  const go = (s: typeof step, ctx: ActivityCtx) => {
    step = s
    stepAt = ctx.t
    if (s === 'grow') ctx.ui({ step: 'grow', hold: 'grow', meter: day / DAYS, count: [Math.floor(day), DAYS], label: 'day' })
    else if (s === 'harvest') ctx.ui({ step: 'harvest', count: [picked, HARVEST], label: 'count' })
    else if (s === 'eat') ctx.ui({ step: 'eat', buttons: ['eat'] })
  }

  const pick = (p: Plant, ctx: ActivityCtx) => {
    if (step !== 'harvest' || p.state !== 'grow' || !p.ready) return
    p.state = 'picked'
    p.t = 0
    // 葉を、ステーションの座標のまま手もと（カメラの前）へ
    p.g.updateMatrixWorld(true)
    const wp = new THREE.Vector3().setFromMatrixPosition(p.g.matrixWorld)
    box.remove(p.g)
    ctx.group.add(p.g)
    p.g.position.copy(wp)
    p.g.scale.multiplyScalar(box.scale.x)
    picked++
    ctx.sound('catch')
    ctx.ui({ step: 'harvest', count: [picked, HARVEST], label: 'count' })
    if (picked >= HARVEST) go('eat', ctx)
  }

  return {
    enter(ctx) {
      t0 = ctx.t
      const a = ctx.anchor
      const cx = (a.min[0] + a.max[0]) / 2
      const frontZ = a.max[2]
      // 箱：模型の箱の前へ、少し引き出す
      box.position.set(cx, a.min[1] - 0.02, frontZ - 0.03)
      ctx.group.add(box)
      const mat = materials(matcapTex())
      const W = 0.44
      const D = 0.32
      const H = 0.4
      // 台（くろい板）と、まくら 6 つ
      const base = new THREE.Mesh(roundBox(W, 0.03, D, 0.01), mat('#3b3f46'))
      base.position.set(0, 0.015, D / 2)
      box.add(base)
      const pillowGeo = roundBox(0.085, 0.04, 0.075, 0.016)
      const leafGeo = new THREE.SphereGeometry(1, 10, 8)
      leafGeo.translate(0, 1, 0)
      const leafMats = [mat('#8f2f55'), mat('#6e9e43'), mat('#a8466a')]
      for (let i = 0; i < 6; i++) {
        const col = i % 3
        const row = Math.floor(i / 3)
        const px = (col - 1) * 0.135
        const pz = 0.08 + row * 0.15
        const pillow = new THREE.Mesh(pillowGeo, mat('#c7a77a'))
        pillow.position.set(px, 0.05, pz)
        box.add(pillow)
        const g = new THREE.Group()
        g.position.set(px, 0.07, pz)
        const leaves: THREE.Mesh[] = []
        const n = 7
        for (let k = 0; k < n; k++) {
          const leaf = new THREE.Mesh(leafGeo, leafMats[(k + i) % 3])
          const ang = (k / n) * Math.PI * 2 + i
          leaf.rotation.set(0, ang, 0.35 + (k % 3) * 0.18, 'YXZ')
          leaf.scale.set(0.02, 0.05 + (k % 2) * 0.012, 0.006)
          g.add(leaf)
          leaves.push(leaf)
        }
        g.scale.setScalar(0.0001)
        box.add(g)
        plants.push({ g, leaves, seed: i * 1.7, state: 'grow', t: 0, ready: false })
      }
      // じゃばら（とうめい）：ふちの線と、うすい面
      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(W - 0.01, H - 0.08, D - 0.01),
        new THREE.MeshBasicMaterial({ color: '#f3d9f0', transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }),
      )
      shell.position.set(0, 0.03 + (H - 0.08) / 2, D / 2)
      box.add(shell)
      const ribMat = new THREE.LineBasicMaterial({ color: '#f6e6f3', transparent: true, opacity: 0.55, toneMapped: false })
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W - 0.004 - (i % 2) * 0.01, 0.001, D - 0.004 - (i % 2) * 0.01)), ribMat)
        rib.position.set(0, 0.06 + i * 0.075, D / 2)
        box.add(rib)
      }
      front = new THREE.Mesh(
        new THREE.PlaneGeometry(W - 0.01, H - 0.08),
        new THREE.MeshBasicMaterial({ color: '#ffe6fa', transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }),
      )
      front.position.set(0, 0.03 + (H - 0.08) / 2, D - 0.004)
      box.add(front)
      // 光のふた（下の面に赤と青の光の粒）
      const cap = new THREE.Mesh(roundBox(W + 0.02, 0.06, D + 0.02, 0.012), mat('#e4e7ec'))
      cap.position.set(0, H - 0.02, D / 2)
      box.add(cap)
      const led = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, D - 0.04), new THREE.MeshBasicMaterial({ map: ledTex(), toneMapped: false }))
      led.rotation.x = Math.PI / 2
      led.position.set(0, H - 0.052, D / 2)
      box.add(led)
      // ピンクの光のにじみ
      glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.55 }))
      glow.scale.set(0.9, 0.7, 1)
      glow.position.set(0, H * 0.55, D * 0.55)
      box.add(glow)
      // カメラ：箱の前、少し上から
      eye.set(cx, box.position.y + 0.3, frontZ + 0.62)
      look.set(cx, box.position.y + 0.14, frontZ + 0.1)
      ctx.view(eye, look)
      go('grow', ctx)
    },
    update(ctx, dt) {
      const s = ctx.t - stepAt
      ctx.view(eye, look)
      if (glow) (glow.material as THREE.SpriteMaterial).opacity = 0.5 + Math.sin(ctx.t * 1.3) * 0.05
      if (step === 'grow') {
        const auto = ctx.auto && ctx.t - t0 > 1.4
        if ((held || auto) && ctx.t - t0 > 0.6) day = Math.min(DAYS, day + dt * GROW_RATE)
        ctx.ui({ step: 'grow', hold: 'grow', meter: day / DAYS, count: [Math.floor(day), DAYS], label: 'day' })
        if (day >= DAYS && s > 0.3) {
          ctx.sound('ding')
          go('harvest', ctx)
          autoNext = 0.9
        }
      }
      // のびる（3 日目に芽、33 日で大きく）。押しているあいだ、ゆれる
      const k = ease(day, 2, DAYS)
      for (const p of plants) {
        if (p.state !== 'grow') continue
        const sz = day < 2 ? 0.0001 : 0.12 + k * 0.88 + Math.sin(p.seed) * 0.05 * k
        p.g.scale.setScalar(Math.max(0.0001, sz))
        p.ready = day >= DAYS
        const sway = (held || ctx.auto ? 0.06 : 0.02) * Math.sin(ctx.t * 2 + p.seed)
        p.g.rotation.z = sway
        p.leaves.forEach((l, i) => (l.rotation.x = Math.sin(ctx.t * 1.5 + i + p.seed) * 0.04))
      }
      if (front) (front.material as THREE.MeshBasicMaterial).opacity = 0.12 * (1 - ease(day, DAYS - 2, DAYS))
      if (step === 'harvest' && ctx.auto) {
        autoNext -= dt
        if (autoNext <= 0) {
          autoNext = 0.7
          const p = plants.find((x) => x.state === 'grow' && x.ready && x.seed % 2 === 0) ?? plants.find((x) => x.state === 'grow' && x.ready)
          if (p) pick(p, ctx)
        }
      }
      // とった葉：手もと（カメラの右下）へ集まる
      let n = 0
      for (const p of plants) {
        if (p.state === 'grow') continue
        p.t += dt
        _v.set(0.05 + n * 0.025, -0.07, -0.26).applyQuaternion(ctx.camera.quaternion).add(ctx.camera.position)
        if (p.state === 'eaten') {
          _v.set(0, -0.1, -0.08).applyQuaternion(ctx.camera.quaternion).add(ctx.camera.position)
          p.g.scale.multiplyScalar(Math.exp(-dt * 4))
          p.g.visible = p.t < 0.9
        } else p.g.scale.lerp(_v.clone().setScalar(0.55), 1 - Math.exp(-dt * 3)).clampScalar(0.0001, 10)
        p.g.position.lerp(_v, 1 - Math.exp(-dt * 6))
        p.g.rotation.z += dt * 0.6
        n++
      }
      if (step === 'eat' && ctx.auto && s > 1.0) this.press?.(ctx, 'eat', true)
      if (step === 'eating' && s > 1.2) {
        go('fact', ctx)
        ctx.finish('lettuce')
        ctx.sound('ding')
        ctx.ui({ step: null, fact: 'main', buttons: ['done'] })
      }
      if (step === 'fact' && ctx.auto && s > 4) ctx.exit()
    },
    leave() {
      plants.length = 0
      box.clear()
    },
    press(ctx, key, down) {
      if (key === 'grow') held = down && step === 'grow'
      else if (key === 'eat' && step === 'eat') {
        for (const p of plants) if (p.state === 'picked') {
          p.state = 'eaten'
          p.t = 0
        }
        ctx.sound('crunch')
        ctx.ui({ step: 'eat' })
        step = 'eating'
        stepAt = ctx.t
      } else if (key === 'done') ctx.exit()
    },
    tap(ctx, ray) {
      if (step !== 'harvest') return false
      let best: Plant | null = null
      let bd = 3
      for (const p of plants) {
        if (p.state !== 'grow' || !p.ready) continue
        p.g.getWorldPosition(_v)
        _v.y += 0.04
        _s.set(_v, 0.075)
        if (!ray.intersectSphere(_s, _hit)) continue
        const d = _hit.distanceTo(ray.origin)
        if (d < bd) {
          bd = d
          best = p
        }
      }
      if (!best) return false
      pick(best, ctx)
      return true
    },
  }
}
