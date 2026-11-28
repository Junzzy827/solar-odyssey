import * as THREE from 'three'
import { setIssAmbienceLevel } from '../issAudio'
import type { ActivityCtx, ActivityRuntime } from './activities'
import { ease, matcapTex, materials, roundBox } from './actKit'
import { finishDay } from './dayActions'
import { makeItemKit, type ItemKit } from './itemMeshes'

// ねる（ハーモニーの寝室）：右舷の寝室の扉（模型の 2 枚の扉）が開き、電話ボックスくらいの小部屋へ浮かんで入る。
// 中で向きを変えると、かべにひもでとめた寝袋の中。ジッパーをしめると明かりが暗くなり、ファンの音がして、
// 早送り（日の出が 16 回、オレンジの光が差す）のあと、朝。ねると 1 日が終わる（まとめを出す）。
// 模型の寝室は扉の板だけで中が無いので、中の小部屋はここで作る。中にいるあいだは、ハーモニーの形を隠す
// （扉の奥にあるラックの形が見えないように）

/** 小部屋の内側の大きさ（扉の面から右舷へ）m */
const DEPTH = 0.86
const HEIGHT = 2.0
const WIDTH = 0.92
/** 寝袋の前のふちの高さ（扉のまん中から）：開いているとき・しめたとき */
const FLAP_OPEN = -0.04
const FLAP_SHUT = 0.2
/** 早送りの日の出 1 回の秒 */
const SUNRISE = 0.35

function wallTex(base: string, kind: 'back' | 'side' | 'top' | 'front') {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  // 焼いた光のような、ふちの暗いグラデーション
  const grad = g.createRadialGradient(128, 110, 30, 128, 128, 190)
  grad.addColorStop(0, base)
  grad.addColorStop(1, '#8d8a80')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  g.strokeStyle = 'rgba(80,80,70,0.35)'
  g.lineWidth = 2
  if (kind === 'back') {
    // やわらかい壁（キルトのぬい目）
    for (let i = 1; i < 6; i++) {
      g.beginPath()
      g.moveTo(0, i * 43)
      g.lineTo(256, i * 43)
      g.stroke()
    }
  } else if (kind === 'side') {
    // ポケットと、小さな画面の板
    g.fillStyle = 'rgba(70,90,120,0.55)'
    g.fillRect(40, 60, 70, 44)
    g.fillStyle = 'rgba(30,40,50,0.9)'
    g.fillRect(150, 70, 70, 46)
    g.fillStyle = 'rgba(120,170,220,0.7)'
    g.fillRect(156, 76, 58, 34)
    g.strokeRect(30, 150, 90, 70)
    g.strokeRect(140, 150, 90, 70)
  } else if (kind === 'top') {
    // 空気の口（ファン）
    g.fillStyle = 'rgba(60,64,70,0.75)'
    for (let i = 0; i < 7; i++) g.fillRect(80, 90 + i * 11, 96, 5)
  } else {
    // 内側から見た扉（閉じた 2 枚）
    g.fillStyle = 'rgba(120,124,130,0.85)'
    g.fillRect(40, 40, 176, 176)
    g.strokeStyle = 'rgba(60,60,60,0.6)'
    g.beginPath()
    g.moveTo(128, 40)
    g.lineTo(128, 216)
    g.stroke()
    g.fillStyle = 'rgba(70,70,74,0.95)'
    g.fillRect(118, 118, 20, 22)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

type Door = { obj: THREE.Object3D; m0: THREE.Matrix4; hinge: THREE.Vector3; sign: number }

export function create(): ActivityRuntime {
  let t0 = 0
  let step: 'enter' | 'zip' | 'zipping' | 'night' | 'wake' | 'fact' = 'enter'
  let stepAt = 0
  let kit: ItemKit | null = null
  let sock: THREE.Object3D | null = null
  let gotSock = false
  let sunrise = 0
  const doors: Door[] = []
  const walls: THREE.MeshBasicMaterial[] = []
  const front = new THREE.Vector3()
  const stand = new THREE.Vector3()
  const inside = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  let flap: THREE.Group | null = null
  let room: THREE.Group | null = null
  let lamp: THREE.MeshBasicMaterial | null = null
  const _m = new THREE.Matrix4()
  const _t = new THREE.Matrix4()

  /** 明かりの明るさ（1 = ふつう）と、日の出のオレンジ（0〜1） */
  const light = (k: number, sun = 0) => {
    for (const m of walls) m.color.setRGB(k + sun * 0.5, k + sun * 0.22, k * 0.95)
    if (lamp) lamp.color.setRGB(1.1 * k, 1.08 * k, 1.0 * k)
  }

  const setDoors = (k: number) => {
    for (const d of doors) {
      _t.makeTranslation(d.hinge.x, d.hinge.y, d.hinge.z)
      _m.makeRotationY(d.sign * k * 1.75)
      _t.multiply(_m).multiply(_m.makeTranslation(-d.hinge.x, -d.hinge.y, -d.hinge.z))
      d.obj.matrix.multiplyMatrices(_t, d.m0)
      d.obj.updateMatrixWorld(true)
    }
  }

  const go = (s: typeof step, ctx: ActivityCtx) => {
    step = s
    stepAt = ctx.t
  }

  return {
    enter(ctx) {
      t0 = ctx.t
      stepAt = ctx.t
      const a = ctx.anchor
      // 扉の面（x）と、扉のまん中
      front.set(a.max[0], (a.min[1] + a.max[1]) / 2, (a.min[2] + a.max[2]) / 2)
      stand.set(a.min[0] - 0.95, front.y + 0.05, front.z)
      inside.set(front.x + DEPTH - 0.28, front.y + 0.3, front.z)
      // 模型の扉（左右 2 枚）：ちょうつがいは扉の板の、外側のふち（node の原点）
      ctx.module.root.traverse((o) => {
        const left = /CrwQtr_LftDoor\.?SBD/.test(o.name)
        const right = /CrwQtr_RgtDoor\.?SBD/.test(o.name)
        if (!left && !right) return
        if (doors.some((d) => d.obj === o || isChild(d.obj, o))) return
        const hinge = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)
        doors.push({ obj: o, m0: o.matrix.clone(), hinge, sign: left ? -1 : 1 })
      })
      // 中の小部屋（扉の奥。内側だけ見える箱）
      const matcap = matcapTex()
      const mat = materials(matcap)
      room = new THREE.Group()
      room.visible = false
      const cx = front.x + 0.005 + DEPTH / 2
      const plane = (w: number, h: number, tex: THREE.Texture, pos: THREE.Vector3, rotY: number, rotX = 0) => {
        const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
        walls.push(m)
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
        p.position.copy(pos)
        p.rotation.set(rotX, rotY, 0, 'YXZ')
        room!.add(p)
        return p
      }
      plane(WIDTH, HEIGHT, wallTex('#efe7d6', 'back'), new THREE.Vector3(front.x + DEPTH, front.y, front.z), -Math.PI / 2)
      plane(DEPTH, HEIGHT, wallTex('#f1f1ec', 'side'), new THREE.Vector3(cx, front.y, front.z - WIDTH / 2), 0)
      plane(DEPTH, HEIGHT, wallTex('#f1f1ec', 'side'), new THREE.Vector3(cx, front.y, front.z + WIDTH / 2), Math.PI)
      plane(DEPTH, WIDTH, wallTex('#f4f4f0', 'top'), new THREE.Vector3(cx, front.y + HEIGHT / 2, front.z), -Math.PI / 2, Math.PI / 2)
      plane(DEPTH, WIDTH, wallTex('#e9e9e4', 'top'), new THREE.Vector3(cx, front.y - HEIGHT / 2, front.z), -Math.PI / 2, -Math.PI / 2)
      plane(WIDTH, HEIGHT, wallTex('#e4e4df', 'front'), new THREE.Vector3(front.x + 0.01, front.y, front.z), Math.PI / 2)
      // 天井の明かり
      lamp = new THREE.MeshBasicMaterial({ color: '#fff8ea', toneMapped: false })
      const lampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.1), lamp)
      lampMesh.position.set(cx, front.y + HEIGHT / 2 - 0.02, front.z - WIDTH / 2 + 0.12)
      room.add(lampMesh)
      // 寝袋（後ろの壁に、ひも 4 本で）
      const bag = new THREE.Mesh(roundBox(0.16, 1.7, 0.62, 0.07), mat('#4a6ea8'))
      bag.position.set(front.x + DEPTH - 0.09, front.y - 0.08, front.z)
      room.add(bag)
      for (const [dy, dz] of [
        [0.8, -0.3],
        [0.8, 0.3],
        [-0.85, -0.3],
        [-0.85, 0.3],
      ]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.03), mat('#2b2f36'))
        strap.position.set(front.x + DEPTH - 0.05, front.y + dy, front.z + dz)
        room.add(strap)
      }
      // 寝袋の前（目の前で、下から上へしまる）
      flap = new THREE.Group()
      const flapMesh = new THREE.Mesh(roundBox(0.06, 1.0, 0.62, 0.025), mat('#5a82c0'))
      flapMesh.position.y = -0.5
      const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.018, 0.64), mat('#d9dde2'))
      flap.add(flapMesh, zipper)
      flap.position.set(front.x + DEPTH - 0.53, FLAP_OPEN + front.y, front.z)
      room.add(flap)
      ctx.group.add(room)
      // 寝室に浮いていた くつした（集める物）
      kit = makeItemKit()
      sock = kit.build('sock')
      sock.position.set(cx - 0.1, front.y + 0.55, front.z + 0.25)
      room.add(sock)
      ctx.view(stand, front, undefined)
      ctx.ui({ step: 'enter' })
      light(1)
    },
    update(ctx, dt) {
      const k = ctx.t - t0
      const s = ctx.t - stepAt
      if (sock) {
        sock.rotation.x += dt * 0.4
        sock.rotation.y += dt * 0.25
        sock.position.y += Math.sin(ctx.t * 0.8) * dt * 0.01
      }
      if (step === 'enter') {
        // 扉が開く → 中へ浮かぶ → 向きを変える
        setDoors(ease(k, 0.7, 1.9))
        const m = ease(k, 1.9, 4.0)
        eye.lerpVectors(stand, inside, m)
        const turn = ease(k, 4.0, 5.3)
        // 前（+X）を見ながら入り、中で、扉の方（−X）へ向きを変える
        const yaw = -Math.PI / 2 + turn * Math.PI
        look.set(eye.x - Math.sin(yaw), eye.y - 0.1 * turn, eye.z - Math.cos(yaw))
        ctx.view(eye, look)
        const inRoom = eye.x > front.x + 0.08
        if (room) room.visible = inRoom || k > 1.5
        ctx.module.root.visible = !inRoom
        if (k > 5.4) {
          go('zip', ctx)
          // 寝袋の中（後ろの壁の前）へ
          ctx.ui({ step: 'zip', buttons: ['zip'] })
        }
      } else {
        // 寝袋の中から、扉のほうを見る
        eye.set(front.x + DEPTH - 0.28, front.y + 0.3, front.z)
        look.set(front.x, front.y + 0.15, front.z)
        ctx.view(eye, look)
      }
      if (step === 'zip') {
        if (flap) flap.position.y = front.y + FLAP_OPEN
        if (ctx.auto && s > 1.2) this.press?.(ctx, 'zip', true)
      } else if (step === 'zipping') {
        const z = ease(s, 0, 1.4)
        if (flap) flap.position.y = front.y + FLAP_OPEN + z * (FLAP_SHUT - FLAP_OPEN)
        if (s > 1.6) {
          go('night', ctx)
          ctx.ui({ step: 'night' })
          setIssAmbienceLevel(1.8)
        }
      } else if (step === 'night') {
        // 暗くなる → 早送り（日の出 16 回）
        const dim = 1 - ease(s, 0, 2.2) * 0.88
        const ff = s - 2.0
        let sun = 0
        if (ff > 0) {
          const n = Math.min(16, Math.floor(ff / SUNRISE) + 1)
          const ph = (ff % SUNRISE) / SUNRISE
          sun = Math.max(0, Math.sin(ph * Math.PI)) * 0.55
          if (n !== sunrise) {
            sunrise = n
            ctx.ui({ step: 'night', count: [n, 16], label: 'sunrise' })
          }
          if (ff > SUNRISE * 16 + 0.2) {
            go('wake', ctx)
            ctx.ui({ step: 'wake' })
            setIssAmbienceLevel(1)
            ctx.sound('ding')
          }
        }
        light(Math.max(0.12, dim), sun)
      } else if (step === 'wake') {
        light(0.12 + ease(s, 0, 1.4) * 0.88)
        if (flap) flap.position.y = front.y + FLAP_OPEN + (1 - ease(s, 0.6, 1.8)) * (FLAP_SHUT - FLAP_OPEN)
        if (s > 2.2) {
          go('fact', ctx)
          // 寝室で見つけた くつした（まだなら）
          if (!gotSock) {
            gotSock = true
            if (sock) sock.visible = false
            ctx.finish('sock')
          } else ctx.finish()
          ctx.ui({ step: null, fact: 'main', buttons: ['done'] })
        }
      } else if (step === 'fact') {
        light(1)
        if (ctx.auto && s > 4) this.press?.(ctx, 'done', true)
      }
    },
    leave(ctx) {
      ctx.module.root.visible = true
      setDoors(0)
      setIssAmbienceLevel(1)
      kit?.dispose()
      kit = null
      doors.length = 0
      walls.length = 0
    },
    press(ctx, key) {
      if (key === 'zip' && step === 'zip') {
        go('zipping', ctx)
        ctx.sound('zip')
        ctx.ui({ step: 'zip' })
      } else if (key === 'done' && step === 'fact') {
        // ねて起きた：1 日が終わる（遊びを出たあと、まとめが出る）
        finishDay()
        ctx.exit()
      }
    },
    tap(ctx, ray) {
      if (!sock || gotSock || !sock.visible) return false
      const p = new THREE.Vector3()
      sock.getWorldPosition(p)
      if (!ray.intersectSphere(new THREE.Sphere(p, 0.14), new THREE.Vector3())) return false
      gotSock = true
      sock.visible = false
      ctx.give('sock')
      return true
    },
  }
}

function isChild(parent: THREE.Object3D, o: THREE.Object3D) {
  let p = o.parent
  while (p) {
    if (p === parent) return true
    p = p.parent
  }
  return false
}
