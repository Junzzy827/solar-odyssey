import * as THREE from 'three'
import { issDebug, useIss, type IssActUi } from '../../../state/iss'
import type { FloatController } from '../floatControl'
import type { LoadedModule } from '../moduleLoader'
import type { Station } from '../station'
import { playIssSound } from '../issAudio'
import { setAnchor } from '../anchors'
import { ACTIVITIES, activityById, activityKey, activitySpot, type ActivityCtx, type ActivityDef, type ActivityModule, type ActivityRuntime } from './activities'
import { actBus, queueStart, takeQueued, type StartOptions } from './bus'
import { finishDay, finishDone, giveItem } from './dayActions'

// 遊び（くらしの活動）を動かす係。IssWorld が毎フレーム frame() を呼ぶ。
// - 遊びの印：見えている部屋の遊びごとに、模型から測った場所（station.json の anchors）の前に、光る印（HUD のボタン）を置く
// - 始める：遊びのチャンクを読み、enter → 毎フレーム update → leave。遊びの 3D の物は group に入れ、やめたら全部捨てる
// - カメラ：遊びが決めた場所・向きへ、BLEND 秒でなめらかに寄り、着いたらぴったり置く（おそい端末でコマがとんでも、
//   着いた向きが毎回同じになるように）。やめるときは、印の前の浮かぶ場所へもどし、向きをなめらかにつなぐ
// - 遊びのあいだ、体（ctrl）は印の前に止めておく（部屋の読みこみの決め方が変わらないように）

const BLEND = 1.2
const BLEND_OUT = 0.7
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _v = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

type Running = {
  def: ActivityDef
  rt: ActivityRuntime
  ctx: ActivityCtx
  t0: number
  fromPos: THREE.Vector3
  fromQuat: THREE.Quaternion
  pos: THREE.Vector3
  quat: THREE.Quaternion
  /** 遊びがすんだ（finish を 1 回だけ） */
  finished: boolean
}

export class ActivityHost {
  group = new THREE.Group()
  running: Running | null = null
  private leaving: { t0: number; pos: THREE.Vector3; quat: THREE.Quaternion } | null = null
  private cache = new Map<string, Promise<ActivityModule>>()
  private shown: LoadedModule[] = []
  private pending: { id: string; opt: StartOptions } | null = null
  /** 浮かんで行ってから始める遊び（IssWorld の道が着いたら start） */
  travelTo: { id: string; opt: StartOptions } | null = null
  private t = 0
  private uiKey = ''

  constructor(
    private station: Station,
    private ctrl: FloatController,
    private camera: THREE.PerspectiveCamera,
  ) {
    this.group.name = 'iss-activity'
    actBus.start = (id, opt = {}) => this.request(id, opt)
    actBus.stop = () => this.stop()
    actBus.press = (key, down) => {
      const r = this.running
      if (r?.rt.press) r.rt.press(r.ctx, key, down)
    }
    // host ができる前に押された遊び
    const q = takeQueued()
    if (q) this.request(q.id, q.opt ?? {})
  }

  dispose() {
    this.stopNow()
    actBus.start = queueStart
    actBus.stop = () => {}
    actBus.press = () => {}
  }

  /** 見えている部屋が変わった：遊びの印を置き直す */
  setShown(shown: LoadedModule[]) {
    this.shown = shown
    const ids = new Set(shown.map((m) => m.id))
    for (const def of ACTIVITIES) {
      const a = this.station.anchors?.[def.anchor]
      if (!a || !ids.has(def.module)) {
        setAnchor(`act:${def.id}`, _v.set(0, -100, 0), 0)
        continue
      }
      setAnchor(`act:${def.id}`, activitySpot(def, a).dot, def.range)
    }
  }

  /** いちばん近い遊び（E キー用）：dist m 以内 */
  nearest(pos: THREE.Vector3, dist = 1.6) {
    let best: ActivityDef | null = null
    let bd = dist
    const ids = new Set(this.shown.map((m) => m.id))
    for (const def of ACTIVITIES) {
      const a = this.station.anchors?.[def.anchor]
      if (!a || !ids.has(def.module)) continue
      const d = activitySpot(def, a).dot.distanceTo(pos)
      if (d < bd) {
        bd = d
        best = def
      }
    }
    return best
  }

  /** 始めたい：now ならその場へ飛ぶ。ちがえば、その部屋の印の前まで浮かんで行く（IssWorld が道を作る） */
  request(id: string, opt: StartOptions) {
    const def = activityById(id)
    const a = def && this.station.anchors?.[def.anchor]
    if (!def || !a) return
    if (this.running) this.stopNow()
    issDebug.auto = !!opt.auto
    const here = useIss.getState().module === def.module && activitySpot(def, a).stand.distanceTo(this.ctrl.pos) < 2.5
    if (opt.now || here) {
      this.pending = { id, opt }
      if (opt.now) this.ctrl.teleport(activitySpot(def, a).stand)
    } else this.travelTo = { id, opt }
    // 遊びのチャンクを先に読みはじめる
    this.load(def)
  }

  /** 浮かんで行く先（IssWorld が道を作る）：部屋と、浮かぶ場所 */
  travelTarget() {
    const tr = this.travelTo
    const def = tr && activityById(tr.id)
    const a = def && this.station.anchors?.[def.anchor]
    if (!tr || !def || !a) return null
    return { module: def.module, at: activitySpot(def, a).stand }
  }

  /** 道に着いた */
  arrived() {
    if (this.travelTo) this.pending = this.travelTo
    this.travelTo = null
  }

  private load(def: ActivityDef) {
    let p = this.cache.get(def.id)
    if (!p) {
      p = def.load()
      p.catch(() => this.cache.delete(def.id))
      this.cache.set(def.id, p)
    }
    return p
  }

  private begin(id: string, opt: StartOptions, mod: ActivityModule) {
    const def = activityById(id)!
    const anchor = this.station.anchors![def.anchor]
    const module = this.shown.find((m) => m.id === def.module)
    if (!module) return false
    const rt = mod.create()
    const r: Running = {
      def,
      rt,
      ctx: null as unknown as ActivityCtx,
      t0: this.t,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      pos: this.camera.position.clone(),
      quat: this.camera.quaternion.clone(),
      finished: false,
    }
    const ctx: ActivityCtx = {
      group: new THREE.Group(),
      camera: this.camera,
      ctrl: this.ctrl,
      module,
      anchor,
      t: this.t,
      auto: !!opt.auto,
      view: (pos, look, up = UP) => {
        r.pos.copy(pos)
        _m.lookAt(pos, look, up)
        r.quat.setFromRotationMatrix(_m)
      },
      ui: (u) => this.setUi(u),
      finish: (item) => {
        if (!r.finished) {
          r.finished = true
          finishDone(activityKey(def))
        }
        if (item) ctx.give(item)
      },
      give: (item) => {
        giveItem(item)
      },
      sound: (s) => playIssSound(s),
      exit: () => this.stop(),
    }
    r.ctx = ctx
    this.group.add(ctx.group)
    this.running = r
    // 体は浮かぶ場所に止めておく
    this.ctrl.teleport(activitySpot(def, anchor).stand)
    useIss.setState({ activity: id, actLoading: false, guide: null, book: false, reach: null })
    rt.enter(ctx)
    return true
  }

  private setUi(u: IssActUi) {
    const key = JSON.stringify(u)
    if (key === this.uiKey) return
    this.uiKey = key
    useIss.setState({ actUi: u })
  }

  /** やめる：遊びの物を捨て、カメラを浮かぶ場所へなめらかにもどす */
  stop() {
    const r = this.running
    if (!r) return
    this.stopNow()
    const a = this.station.anchors![r.def.anchor]
    const spot = activitySpot(r.def, a)
    this.ctrl.teleport(spot.stand)
    // 遊びの物の方を向く（顔を上げて）
    _v.copy(spot.center).sub(spot.stand)
    this.ctrl.yaw = Math.abs(_v.x) + Math.abs(_v.z) > 0.05 ? Math.atan2(-_v.x, -_v.z) : this.ctrl.yaw
    this.ctrl.pitch = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -1.2, 1.2)
    this.leaving = { t0: this.t, pos: r.pos.clone(), quat: r.quat.clone() }
  }

  private stopNow() {
    const r = this.running
    this.pending = null
    this.travelTo = null
    if (!r) return
    this.running = null
    try {
      r.rt.leave(r.ctx)
    } catch (e) {
      console.error('[iss] activity leave', e)
    }
    this.group.remove(r.ctx.group)
    disposeTree(r.ctx.group)
    this.uiKey = ''
    issDebug.auto = false
    useIss.setState({ activity: null, actUi: null, actLoading: false })
  }

  /** 毎フレーム。遊びがカメラを持っているあいだは true（IssWorld は体を動かさない） */
  frame(t: number, dt: number): boolean {
    this.t = t
    // 始める準備（チャンクが読めて、部屋が見えていたら）
    const p = this.pending
    if (p && !this.running) {
      const def = activityById(p.id)!
      useIss.setState({ actLoading: true })
      this.pending = null
      this.load(def)
        .then((mod) => {
          if (this.running || this.travelTo) return
          if (!this.begin(p.id, p.opt, mod)) {
            useIss.setState({ actLoading: false })
            // 部屋がまだ見えていない：少しあとでもう一度
            this.pending = p
          }
        })
        .catch((e) => {
          console.error('[iss] activity failed', p.id, e)
          useIss.setState({ actLoading: false })
        })
    }
    const r = this.running
    if (!r) return false
    r.ctx.t = t
    try {
      r.rt.update(r.ctx, dt)
    } catch (e) {
      console.error('[iss] activity update', e)
      this.stop()
      return false
    }
    // __sv.iss.finishActivity：遊びを最後まで（すんだことにして）
    if (issDebug.finish) {
      issDebug.finish = false
      r.ctx.finish()
      // ねる：起きたことにして、1 日を終える
      if (r.def.id === 'sleep') finishDay()
      this.stop()
      return false
    }
    // カメラ：はじめは寄る。BLEND 秒をこえたら、ぴったり
    const k = Math.min(1, (t - r.t0) / BLEND)
    const e = k * k * (3 - 2 * k)
    this.camera.position.lerpVectors(r.fromPos, r.pos, e)
    this.camera.quaternion.slerpQuaternions(r.fromQuat, r.quat, e)
    if (k >= 1) {
      this.camera.position.copy(r.pos)
      this.camera.quaternion.copy(r.quat)
    }
    return true
  }

  /** やめたあと：体のカメラへなめらかにつなぐ（ctrl.apply のあとに呼ぶ） */
  blendOut(t: number) {
    const l = this.leaving
    if (!l) return
    const k = Math.min(1, (t - l.t0) / BLEND_OUT)
    if (k >= 1) {
      this.leaving = null
      return
    }
    const e = k * k * (3 - 2 * k)
    _q.copy(this.camera.quaternion)
    _v.copy(this.camera.position)
    this.camera.position.lerpVectors(l.pos, _v, e)
    this.camera.quaternion.slerpQuaternions(l.quat, _q, e)
  }

  /** 3D の中のタップ */
  tap(ray: THREE.Ray) {
    const r = this.running
    if (!r?.rt.tap) return false
    return r.rt.tap(r.ctx, ray)
  }
}

/** 遊びの物を全部捨てる（形・材質・絵） */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.geometry) m.geometry.dispose()
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
      mat.dispose()
    }
  })
}
