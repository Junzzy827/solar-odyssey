import * as THREE from 'three'
import type { MeshBVH } from 'three-mesh-bvh'
import { useIss } from '../../../state/iss'
import { FloatController } from '../floatControl'
import type { LoadedModule } from '../moduleLoader'
import { setAnchor } from '../anchors'
import { playIssSound } from '../issAudio'
import { EMPTY_BAGS, GORILLA, ITEMS, type ItemDef } from './items'
import { Gorilla } from './gorilla'
import { ui } from '../../../i18n'
import { makeItemKit, SCALE, type ItemKit } from './itemMeshes'
import { giveItem } from './dayActions'

// 集める物（宇宙食とおみやげ）を部屋に置き、ひろえるようにする。はじめの部屋が見えてから読む（別のチャンク）。
// - 置く：見えている部屋の物だけ。まだ集めていない物だけ（集めた物は、次に来ても出ない）
// - float は Drifters と同じ動き（体でふれると押される。壁でやわらかくはね返る）＋ 置いた所へ弱く引きもどす
// - stuck・袋は、決めた向きに当たり判定の壁をさがして、そこにくっつける
// - 目印：小さなきらきら。近く（REACH m 以内）で前に見えている物は「ひろう」の札（HUD）
// - ひろう：タップ（物そのもの・札）か E キー。光って、カメラへ寄って消え、本のボタンへとぶ
// - ひみつのゴリラ（gorilla.ts）：見つける前はレオナルドの大きな袋（ときどき、もぞもぞ動く）。見つけたあとは、ついてくる

const REACH = 1.7
const TAP_REACH = 3.2
/** これより遠い物・袋は描かない（m）。となりの部屋の物まで全部描くと、描画の数がふえる */
const SHOW_DIST = 5.5

type Placed = {
  def: ItemDef
  root: THREE.Group
  sparkle: THREE.Sprite
  body: FloatController | null
  home: THREE.Vector3
  spin: THREE.Vector3
  radius: number
  /** ひろったあと、消えるまで（秒） */
  gone: number
  /** 袋の中でまだ見えない */
  hidden: boolean
}

type Bag = { id: string; module: string; root: THREE.Group; lid: THREE.Object3D; open: number; opened: boolean; item: string | null; center: THREE.Vector3; out: THREE.Vector3; bvh: MeshBVH; base: THREE.Quaternion; wiggle: boolean }

/** ゴリラの袋：もぞもぞする間隔（秒）と、ゆれる長さ */
const WIGGLE_EVERY = 3.2
const WIGGLE_FOR = 0.7

type Burst = { pts: THREE.Points; t: number; vel: Float32Array }

const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const _ray = new THREE.Ray()
const _s = new THREE.Sphere()
const _p = new THREE.Vector3()
const Z = new THREE.Vector3(0, 0, 1)
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()

export class Collectibles {
  group = new THREE.Group()
  private kit: ItemKit = makeItemKit()
  private placed = new Map<string, Placed>()
  private bags = new Map<string, Bag>()
  private bursts: Burst[] = []
  private reachKey: string | null = null
  private none = { x: 0, y: 0, z: 0 }
  private gorilla: Gorilla
  private lastWiggle = -1

  constructor(
    private ctrl: FloatController,
    private camera: THREE.PerspectiveCamera,
  ) {
    this.group.name = 'iss-collectibles'
    this.gorilla = new Gorilla(ctrl, camera, ui().iss.gorilla.uho)
    this.group.add(this.gorilla.group)
  }

  dispose() {
    for (const id of [...this.placed.keys()]) this.remove(id)
    for (const b of this.bags.values()) this.group.remove(b.root)
    this.bags.clear()
    for (const b of this.bursts) {
      b.pts.geometry.dispose()
      ;(b.pts.material as THREE.Material).dispose()
    }
    this.kit.dispose()
    this.gorilla.dispose()
    setAnchor('pick', _v.set(0, -100, 0), 0)
  }

  /** 見えている部屋が変わった：その部屋の物を置く・捨てる */
  sync(shown: LoadedModule[]) {
    const found = new Set(useIss.getState().items)
    const mods = new Map(shown.map((m) => [m.id, m]))
    for (const [id, p] of this.placed) if (!mods.has(p.def.module)) this.remove(id)
    for (const [id, b] of this.bags) {
      if (mods.has(b.module)) continue
      this.group.remove(b.root)
      this.bags.delete(id)
    }
    for (const def of ITEMS) {
      if (def.how === 'reward' || def.how === 'secret' || found.has(def.id) || this.placed.has(def.id)) continue
      const mod = mods.get(def.module)
      if (!mod || !def.at) continue
      if (def.how === 'bag') {
        const bag = this.bags.get(def.bag!) ?? this.addBag(def.bag!, def.module, def.at, def.toward ?? [0, -1, 0], mod.bvh, def.id)
        if (!bag) continue
        this.place(def, mod.bvh, bag)
      } else this.place(def, mod.bvh, null)
    }
    for (const b of EMPTY_BAGS) {
      const mod = mods.get(b.module)
      if (mod && !this.bags.has(b.id)) this.addBag(b.id, b.module, b.at, b.toward, mod.bvh, null)
    }
    // ゴリラ：まだなら袋の中、見つけてあれば（はじめの部屋が見えたら）目の前に
    if (found.has(GORILLA.id)) {
      if (!this.gorilla.active && shown.length) this.gorilla.appear()
    } else {
      const mod = mods.get(GORILLA.module)
      if (mod && !this.bags.has(GORILLA.bag!)) {
        this.addBag(GORILLA.bag!, GORILLA.module, GORILLA.at!, GORILLA.toward!, mod.bvh, null, 1.75)
        // 袋のある部屋に来た：ゴリラの模型を先に読んでおく（開けたらすぐ出られるように）
        this.gorilla.preload()
      }
    }
  }

  /** 壁をさがす：at から toward へ。当たった所（と面の向き）。当たらなければ null */
  private wall(bvh: MeshBVH, at: THREE.Vector3, toward: THREE.Vector3) {
    _ray.origin.copy(at)
    _ray.direction.copy(toward).normalize()
    const hit = bvh.raycastFirst(_ray, THREE.DoubleSide)
    if (!hit || hit.distance > 2.5) return null
    const n = hit.face ? hit.face.normal.clone() : toward.clone().negate()
    if (n.dot(toward) > 0) n.negate()
    return { point: hit.point.clone(), normal: n }
  }

  private addBag(id: string, module: string, at: [number, number, number], toward: [number, number, number], bvh: MeshBVH, item: string | null, scale = 1) {
    const { root, lid, size } = this.kit.bag(module === 'node1' ? '#e6d7b4' : '#ece9df')
    root.scale.multiplyScalar(scale)
    size.multiplyScalar(scale)
    const a = new THREE.Vector3(...at)
    const dir = new THREE.Vector3(...toward).normalize()
    const w = this.wall(bvh, a, dir)
    // 袋の底（−Y）を壁へ向ける
    const out = w ? w.normal : dir.clone().negate()
    const center = w ? w.point.clone().addScaledVector(out, size.y / 2 + 0.01) : a
    root.position.copy(center)
    root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out)
    // 袋ごとに、少しだけ回す（並びが同じにならないように）
    root.rotateY((id.length * 1.7) % Math.PI)
    root.name = `iss-bag-${id}`
    this.group.add(root)
    const bag: Bag = { id, module, root, lid, open: 0, opened: false, item, center, out, bvh, base: root.quaternion.clone(), wiggle: id === GORILLA.bag }
    this.bags.set(id, bag)
    return bag
  }

  private place(def: ItemDef, bvh: MeshBVH, bag: Bag | null) {
    const root = this.kit.build(def.shape)
    root.name = `iss-item-${def.id}`
    const box = new THREE.Box3().setFromObject(root)
    const radius = Math.max(0.05, box.getBoundingSphere(_s).radius)
    const home = new THREE.Vector3(...def.at!)
    let body: FloatController | null = null
    let hidden = false
    if (bag) {
      // 袋の中（開けると、ふわっと出てくる）
      hidden = true
      home.copy(bag.center).addScaledVector(bag.out, 0.02)
      root.visible = false
    } else if (def.how === 'stuck' && def.toward) {
      const dir = new THREE.Vector3(...def.toward)
      const w = this.wall(bvh, home, dir)
      if (w) {
        // 平らな面（+Z）を外へ向けて、壁にぺたっと
        const thick = Math.min(box.max.z - box.min.z, box.max.y - box.min.y) / 2
        home.copy(w.point).addScaledVector(w.normal, thick + 0.012)
        root.quaternion.setFromUnitVectors(Z, w.normal)
        root.rotateZ((def.id.length * 0.9) % 1.2 - 0.6)
      }
    } else {
      body = new FloatController({ radius: Math.min(0.08, radius), accel: 0, maxSpeed: 0.6, drag: 0.05, bounce: 0.5 })
      body.pos.copy(home)
      body.setCollider(bvh)
      const k = def.id.length
      body.vel.set(Math.sin(k) * 0.02, Math.cos(k * 1.3) * 0.015, Math.sin(k * 0.7) * 0.02)
      root.rotation.set(k * 0.4, k * 0.9, k * 0.2)
    }
    root.position.copy(home)
    const sparkle = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.kit.sparkleTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    sparkle.scale.setScalar(0.09)
    sparkle.visible = !hidden
    this.group.add(root, sparkle)
    this.placed.set(def.id, { def, root, sparkle, body, home, spin: new THREE.Vector3(0.2, 0.35, 0.15), radius: radius * 0.9, gone: -1, hidden })
  }

  private remove(id: string) {
    const p = this.placed.get(id)
    if (!p) return
    this.group.remove(p.root, p.sparkle)
    p.sparkle.material.dispose()
    p.body?.setCollider(null)
    this.placed.delete(id)
  }

  /** 袋を開ける：ふたが開き、中の物が出てくる */
  openBag(id: string) {
    const b = this.bags.get(id)
    if (!b || b.opened) return
    b.opened = true
    if (b.wiggle) {
      // ゴリラが飛び出す！
      b.root.quaternion.copy(b.base)
      this.gorilla.burst(b.center, b.out)
      return
    }
    playIssSound('pop')
    const p = b.item ? this.placed.get(b.item) : null
    if (p) {
      p.hidden = false
      p.root.visible = true
      p.sparkle.visible = true
      // ふわっと出る（袋の口から外へ）
      const body = new FloatController({ radius: 0.06, accel: 0, maxSpeed: 0.6, drag: 0.08, bounce: 0.5 })
      body.pos.copy(b.center).addScaledVector(b.out, 0.1)
      body.vel.copy(b.out).multiplyScalar(0.16)
      body.setCollider(b.bvh)
      p.home.copy(b.center).addScaledVector(b.out, 0.4)
      p.body = body
    }
  }

  /** ひろう */
  pick(id: string) {
    const p = this.placed.get(id)
    if (!p || p.gone >= 0 || p.hidden) return false
    p.gone = 0
    p.sparkle.visible = false
    // 画面のどこから本へとぶか
    _v.copy(p.root.position).project(this.camera)
    giveItem(id, (_v.x + 1) / 2, (1 - _v.y) / 2)
    this.burst(p.root.position)
    return true
  }

  private burst(at: THREE.Vector3) {
    const n = 14
    const pos = new Float32Array(n * 3)
    const vel = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y, at.z], i * 3)
      _w.set(Math.sin(i * 2.4) * Math.cos(i), Math.cos(i * 2.4), Math.sin(i * 2.4) * Math.sin(i)).normalize().multiplyScalar(0.35 + (i % 3) * 0.12)
      vel.set([_w.x, _w.y, _w.z], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const m = new THREE.PointsMaterial({ map: this.kit.sparkleTex, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    const pts = new THREE.Points(g, m)
    this.group.add(pts)
    this.bursts.push({ pts, t: 0, vel })
  }

  /** 3D の中のタップ：物か袋に当たったら、ひろう・開ける */
  tap(ray: THREE.Ray) {
    if (this.gorilla.tap(ray)) return true
    let best: { kind: 'item' | 'bag'; id: string; d: number } | null = null
    for (const [id, p] of this.placed) {
      if (p.gone >= 0 || p.hidden) continue
      _s.set(p.root.position, Math.max(0.09, p.radius * 1.3))
      const hit = ray.intersectSphere(_s, _v)
      if (!hit) continue
      const d = hit.distanceTo(ray.origin)
      if (d < TAP_REACH && (!best || d < best.d)) best = { kind: 'item', id, d }
    }
    for (const [id, b] of this.bags) {
      if (b.opened) continue
      _s.set(b.center, 0.26)
      const hit = ray.intersectSphere(_s, _v)
      if (!hit) continue
      const d = hit.distanceTo(ray.origin)
      if (d < TAP_REACH && (!best || d < best.d)) best = { kind: 'bag', id, d }
    }
    if (!best) return false
    if (best.kind === 'item') return this.pick(best.id)
    this.openBag(best.id)
    return true
  }

  /** E キー・「ひろう」の札：いま近くにある物・袋 */
  use() {
    const k = this.reachKey
    if (!k) return false
    const [kind, id] = k.split(':')
    if (kind === 'item') return this.pick(id)
    this.openBag(id)
    return true
  }

  /** 画面の中ほどに見えている（スマホのたての画面でも、画面の外の物には「ひろう」を出さない） */
  private inView(pos: THREE.Vector3) {
    _p.copy(pos).project(this.camera)
    return _p.z < 1 && Math.abs(_p.x) < 0.85 && Math.abs(_p.y) < 0.85
  }

  frame(t: number, dt: number) {
    dt = Math.min(dt, 0.05)
    const cam = this.camera.position
    _w.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    let reach: string | null = null
    let reachAt: THREE.Vector3 | null = null
    let rd = REACH
    for (const [id, p] of this.placed) {
      if (p.gone >= 0) {
        // ひろった：カメラへ寄って、小さくなって消える
        p.gone += dt
        p.root.position.lerp(_v.copy(cam).addScaledVector(_w, 0.25), 1 - Math.exp(-dt * 9))
        p.root.scale.setScalar(SCALE * Math.max(0.01, 1 - p.gone / 0.4))
        if (p.gone > 0.4) this.remove(id)
        continue
      }
      if (p.hidden) continue
      if (p.body) {
        // 体でふれたら押される
        _v.copy(p.body.pos).sub(this.ctrl.pos)
        const d = _v.length()
        const near = this.ctrl.radius + p.body.radius + 0.03
        if (d < near) {
          _v.divideScalar(Math.max(d, 1e-4))
          p.body.vel.addScaledVector(_v, 0.25)
          p.body.pos.copy(this.ctrl.pos).addScaledVector(_v, near)
        }
        // 置いた所へ、弱く引きもどす（遠くへ行ってしまわないように）
        p.body.vel.addScaledVector(_v.copy(p.home).sub(p.body.pos), dt * 0.04)
        p.body.update(dt, this.none)
        p.root.position.copy(p.body.pos)
        p.root.rotation.x += p.spin.x * dt
        p.root.rotation.y += p.spin.y * dt
        p.root.rotation.z += p.spin.z * dt
      }
      // きらきら：物の少し上で、またたく
      const tw = 0.5 + 0.5 * Math.sin(t * 3.1 + id.length * 1.7)
      p.sparkle.position.copy(p.root.position).add(_v.set(0.05, 0.06, 0))
      p.sparkle.scale.setScalar(0.05 + 0.07 * tw)
      p.sparkle.material.opacity = 0.4 + 0.6 * tw
      const d = p.root.position.distanceTo(cam)
      // 遠くの物は描かない（小さいので見えない。描画の数をふやさない）
      const vis = d < SHOW_DIST
      p.root.visible = vis
      p.sparkle.visible = vis
      if (d < rd && this.inView(p.root.position)) {
        rd = d
        reach = `item:${id}`
        reachAt = p.root.position
      }
    }
    this.gorilla.frame(t, dt)
    for (const [id, b] of this.bags) {
      if (b.wiggle && !b.opened) {
        // ゴリラの袋：ときどき、もぞもぞ。近くにいると「ウホ…」とこもった声
        const k = (t % WIGGLE_EVERY) / WIGGLE_FOR
        if (k < 1) {
          const a = Math.sin(k * Math.PI) * 0.16
          b.root.quaternion.copy(b.base).multiply(_q.setFromEuler(_e.set(Math.sin(t * 31) * a, 0, Math.sin(t * 23) * a)))
          const n = Math.floor(t / WIGGLE_EVERY)
          if (n !== this.lastWiggle) {
            this.lastWiggle = n
            if (b.center.distanceTo(cam) < 5 && useIss.getState().activity === null) playIssSound('uhoSoft')
          }
        } else b.root.quaternion.copy(b.base)
      }
      if (b.opened) {
        b.open = Math.min(1, b.open + dt * 2.5)
        b.lid.rotation.x = -b.open * 1.9
        continue
      }
      const d = b.center.distanceTo(cam)
      b.root.visible = d < SHOW_DIST
      if (d < rd && this.inView(b.center)) {
        rd = d
        reach = `bag:${id}`
        reachAt = b.center
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]
      b.t += dt
      const pos = b.pts.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let k = 0; k < pos.count; k++) pos.setXYZ(k, pos.getX(k) + b.vel[k * 3] * dt, pos.getY(k) + b.vel[k * 3 + 1] * dt, pos.getZ(k) + b.vel[k * 3 + 2] * dt)
      pos.needsUpdate = true
      ;(b.pts.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b.t / 0.7)
      if (b.t > 0.7) {
        this.group.remove(b.pts)
        b.pts.geometry.dispose()
        ;(b.pts.material as THREE.Material).dispose()
        this.bursts.splice(i, 1)
      }
    }
    if (reach !== this.reachKey) {
      this.reachKey = reach
      useIss.setState({ reach })
    }
    if (reachAt) setAnchor('pick', _v.copy(reachAt).add(_w.set(0, 0.12, 0)), REACH + 0.5)
    else setAnchor('pick', _v.set(0, -100, 0), 0)
  }

  /** 撮影・確かめ用：置いた物の場所 */
  positions() {
    const out: Record<string, number[]> = {}
    for (const [id, p] of this.placed) out[id] = p.root.position.toArray().map((x) => Math.round(x * 100) / 100)
    for (const [id, b] of this.bags) out[`bag:${id}`] = b.center.toArray().map((x) => Math.round(x * 100) / 100)
    const g = this.gorilla.position()
    if (g) out.gorilla = g
    return out
  }
}
