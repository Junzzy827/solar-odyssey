import * as THREE from 'three'
import { useIss } from '../../../state/iss'
import { FloatController } from '../floatControl'
import { playIssSound } from '../issAudio'
import { makeGorillaModel, type GorillaModel } from './gorillaModel'
import { isTouchDevice } from '../../../state/input'
import { giveItem } from './dayActions'

// ISS のゴリラ（cratercamper「Gorilla is needed, yes.」2026-11-29）。
// 本当にあった話：2016 年、スコット・ケリー宇宙飛行士は、ふたごの兄弟マークさんが送ったゴリラの着ぐるみを着て、
// 荷物の袋から飛び出し、仲間をおどろかせた。ここでは「着ぐるみの宇宙飛行士」なので、背中にファスナーがある。
// - 見つける前：レオナルド（物置）の大きな袋の中。ときどき袋がもぞもぞ動き、近くでは「ウホ…」とこもった声
// - 袋を開ける：ゴリラが飛び出してバンザイ、胸をポコポコ → ひみつのコレクション「ゴリラの着ぐるみ」
// - そのあと：ずっとついてくる仲間。ときどき宙返り・手をふる。タップすると胸をたたいて宙返り
// 形は Blender で作った骨入りの模型（gorillaModel.ts、0.25 MB。見つけてから読む）に、毛の殻を重ねてふさふさに

/** 大きさ（模型は背の高さ 約 1.75 m。部屋の通り道をふさぎすぎないよう、少し小さく） */
const SIZE = 0.82

type Mode = 'off' | 'pop' | 'drum' | 'follow' | 'flip' | 'wave'

/** 頭の上の吹き出し「ウホッ！」 */
function makeBubble(text: string) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = 'rgba(255,255,255,0.95)'
  g.beginPath()
  g.ellipse(128, 56, 118, 48, 0, 0, Math.PI * 2)
  g.moveTo(110, 96)
  g.lineTo(128, 126)
  g.lineTo(140, 96)
  g.fill()
  g.fillStyle = '#2b2118'
  g.font = 'bold 50px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 128, 58, 220)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }))
  s.scale.set(0.44, 0.22, 1)
  s.renderOrder = 10
  s.visible = false
  return s
}

const _v = new THREE.Vector3()
const _f = new THREE.Vector3()
const _r = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()
const _s = new THREE.Sphere()
const UP = new THREE.Vector3(0, 1, 0)
const NONE = { x: 0, y: 0, z: 0 }

export class Gorilla {
  group = new THREE.Group()
  /** 浮かぶ・回る中心（模型は読みこめたら、この中に入る） */
  private root = new THREE.Group()
  /** 宙返り用（root の中、模型の親） */
  private spinner = new THREE.Group()
  private model: GorillaModel | null = null
  private loading = false
  private bubble: THREE.Sprite
  private body = new FloatController({ radius: 0.38, accel: 0, maxSpeed: 1.8, drag: 1.4, bounce: 0.3 })
  private mode: Mode = 'off'
  private modeT = 0
  private nextTrick = 8
  private bubbleT = 0
  private given = false
  private lastDrum = -1
  private disposed = false

  constructor(
    private ctrl: FloatController,
    private camera: THREE.PerspectiveCamera,
    uho: string,
  ) {
    this.group.name = 'iss-gorilla-group'
    this.bubble = makeBubble(uho)
    this.root.add(this.spinner)
    this.group.add(this.root, this.bubble)
    this.root.visible = false
  }

  get active() {
    return this.mode !== 'off'
  }

  /** 模型を読む（袋のある部屋に入ったとき・見つけてあるとき。1 回だけ） */
  preload() {
    if (this.loading) return
    this.loading = true
    makeGorillaModel(isTouchDevice() ? 8 : 14)
      .then((m) => {
        if (this.disposed) return m.dispose()
        this.model = m
        this.spinner.add(m.root)
      })
      .catch((e) => console.error('[iss] gorilla model failed', e))
  }

  dispose() {
    this.disposed = true
    this.model?.dispose()
    this.bubble.material.map?.dispose()
    this.bubble.material.dispose()
  }

  /** 袋から飛び出す（at：袋のまん中、out：袋の口の向き） */
  burst(at: THREE.Vector3, out: THREE.Vector3) {
    this.preload()
    this.body.shareWorld(this.ctrl)
    this.body.pos.copy(at).addScaledVector(out, 0.35)
    // 口の向き＋自分のほうへ、いきおいよく
    _v.copy(this.ctrl.pos).sub(this.body.pos).normalize()
    this.body.vel.copy(out).multiplyScalar(0.8).addScaledVector(_v, 0.25)
    this.root.position.copy(this.body.pos)
    this.root.scale.setScalar(0.3 * SIZE)
    this.root.visible = true
    this.given = false
    this.setMode('pop')
    playIssSound('pop')
    playIssSound('uho')
    this.say()
  }

  /** もう見つけてあるとき：目の前の少し先にいる（部屋に入ったとき） */
  appear() {
    if (this.mode !== 'off') return
    this.preload()
    this.body.shareWorld(this.ctrl)
    _f.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    _f.y *= 0.3
    _f.normalize()
    this.body.pos.copy(this.ctrl.pos).addScaledVector(_f, 1.4)
    this.body.vel.set(0, 0, 0)
    this.root.position.copy(this.body.pos)
    this.root.scale.setScalar(SIZE)
    this.root.visible = true
    this.given = true
    this.setMode('wave')
  }

  private setMode(m: Mode) {
    this.mode = m
    this.modeT = 0
  }

  private say() {
    this.bubbleT = 2
  }

  /** タップ：胸をたたいて、宙返り */
  tap(ray: THREE.Ray) {
    if (this.mode === 'off' || !this.root.visible) return false
    _s.set(this.root.position, 0.6)
    const hit = ray.intersectSphere(_s, _v)
    if (!hit || hit.distanceTo(ray.origin) > 4) return false
    if (this.mode === 'follow' || this.mode === 'wave') {
      this.setMode('drum')
      playIssSound('uho')
      this.say()
    }
    return true
  }

  /** 撮影・確かめ用 */
  position() {
    return this.mode === 'off' ? null : this.root.position.toArray().map((x) => Math.round(x * 100) / 100)
  }

  frame(t: number, dt: number) {
    if (this.mode === 'off') return
    dt = Math.min(dt, 0.05)
    this.modeT += dt
    // 遊びのあいだは、じゃましないように隠れる
    const busy = useIss.getState().activity !== null
    this.root.visible = !busy
    this.bubble.visible = !busy && this.bubbleT > 0
    if (busy) return

    // ---- 動き ----
    const cam = this.camera.position
    this.body.shareWorld(this.ctrl)
    if (this.mode !== 'pop') {
      // 自分の右前（見ている向き）に、ついてくる
      _f.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
      _f.y *= 0.3
      _f.normalize()
      _r.crossVectors(_f, UP).normalize()
      _v.copy(this.ctrl.pos).addScaledVector(_f, 1.8).addScaledVector(_r, 0.75)
      _v.y -= 0.3
      const far = this.body.pos.distanceTo(this.ctrl.pos)
      if (far > 7) {
        // 遠くに置いていかれた（口を通れなかった）：見ていないうちに、うしろへ回る（「うしろにいた！」）
        this.body.pos.copy(this.ctrl.pos).addScaledVector(_f, -0.9)
        this.body.vel.set(0, 0, 0)
      } else {
        _v.sub(this.body.pos)
        const k = this.mode === 'follow' ? 1.6 : 0.6
        this.body.vel.addScaledVector(_v, k * dt)
      }
    }
    this.body.update(dt, NONE)
    this.root.position.copy(this.body.pos)
    // 体はいつもこちらを向く（ゆっくり）。Matrix4.lookAt(カメラ, 自分) の +Z（顔）がカメラを向く
    _m.lookAt(cam, this.body.pos, UP)
    _q.setFromRotationMatrix(_m)
    this.root.quaternion.slerp(_q, 1 - Math.exp(-dt * 3))

    // ---- 手足：骨の向きを、モデルの軸（X 右・Y 上・Z 前、.L は +X 側）で決める ----
    const sw = Math.sin(t * 1.7)
    const kick = 0.15 * Math.sin(t * 1.3)
    // ふつう：うでを広げて、ゆっくり水をかくように。足は少しまげて浮かぶ（かえるのように）
    const P = {
      upL: [0.8, -0.45 + 0.3 * sw, 0.2 + 0.2 * Math.sin(t * 1.7 + 1)],
      foL: [0.55, -0.55 + 0.25 * sw, 0.65],
      upR: [-0.8, -0.45 + 0.3 * sw, 0.2 + 0.2 * Math.sin(t * 1.7 + 1)],
      foR: [-0.55, -0.55 + 0.25 * sw, 0.65],
      thL: [0.3, -0.75, 0.55 + kick],
      shL: [0.15, -1, -0.15 + kick],
      thR: [-0.3, -0.75, 0.55 - kick],
      shR: [-0.15, -1, -0.15 - kick],
    }
    let flip = 0
    let headTilt = 0.08 + 0.08 * Math.sin(t * 1.1)
    let chest = 0.05 * Math.sin(t * 0.9)
    const m = this.mode
    if (m === 'pop') {
      // 飛び出してバンザイ、くるっと回る
      this.root.scale.setScalar(SIZE * Math.min(1, 0.3 + this.modeT * 2.2))
      const w = 0.12 * Math.sin(t * 9)
      P.upL = [0.5, 0.85, 0.1]
      P.foL = [0.25 + w, 1, 0.15]
      P.upR = [-0.5, 0.85, 0.1]
      P.foR = [-0.25 - w, 1, 0.15]
      P.thL = [0.45, -0.8, 0.2]
      P.shL = [0.35, -1, 0]
      P.thR = [-0.45, -0.8, 0.2]
      P.shR = [-0.35, -1, 0]
      flip = Math.min(1, this.modeT / 1.1) * Math.PI * 2
      if (this.modeT > 1.3) this.setMode('drum')
    } else if (m === 'drum') {
      // 胸をポコポコ（左右かわりばんこ）。ひじを張って、こぶしを胸の前へ。少し胸をはる
      const ph = t * 14
      const a = Math.max(0, Math.sin(ph))
      const b = Math.max(0, Math.sin(ph + Math.PI))
      P.upL = [0.75, -0.25, 0.55]
      P.foL = [-0.75, 0.15, 0.35 + 0.5 * (1 - a)]
      P.upR = [-0.75, -0.25, 0.55]
      P.foR = [0.75, 0.15, 0.35 + 0.5 * (1 - b)]
      headTilt = -0.05
      chest = -0.15
      if (this.lastDrum < 0 || this.modeT - this.lastDrum > 0.9) {
        this.lastDrum = this.modeT
        playIssSound('drum')
      }
      if (this.modeT > 1.5) {
        this.lastDrum = -1
        if (!this.given) {
          // はじめて見つけた：ひみつのコレクション
          this.given = true
          _v.copy(this.root.position).project(this.camera)
          giveItem('gorilla', (_v.x + 1) / 2, (1 - _v.y) / 2)
        }
        this.setMode('flip')
      }
    } else if (m === 'flip') {
      // ひざをかかえて、くるっ
      flip = Math.min(1, this.modeT / 1.2) * Math.PI * 2
      P.upL = [0.35, -0.3, 0.9]
      P.foL = [-0.1, -0.7, 0.6]
      P.upR = [-0.35, -0.3, 0.9]
      P.foR = [0.1, -0.7, 0.6]
      P.thL = [0.25, 0.1, 1]
      P.shL = [0.1, -1, 0.1]
      P.thR = [-0.25, 0.1, 1]
      P.shR = [-0.1, -1, 0.1]
      if (this.modeT > 1.3) this.setMode('follow')
    } else if (m === 'wave') {
      // 右手をふる
      P.upR = [-0.75, 0.6, 0.25]
      P.foR = [-0.15 + 0.5 * Math.sin(t * 8), 1, 0.15]
      if (this.modeT > 2.4) this.setMode('follow')
    } else if (m === 'follow') {
      this.nextTrick -= dt
      if (this.nextTrick <= 0) {
        // ときどき、ちょっとした芸
        const k = Math.floor(t * 7) % 3
        this.nextTrick = 9 + (Math.floor(t * 13) % 6)
        if (k === 0) this.setMode('flip')
        else if (k === 1) this.setMode('wave')
        else {
          this.setMode('drum')
          this.say()
          playIssSound('uho')
        }
      }
    }
    const g = this.model
    if (g) {
      // 親から順に（胸 → うで → ひじから先、もも → すね）
      g.pose('chest', chest, 0, 0)
      g.pose('head', headTilt, 0.3 * Math.sin(t * 0.6), 0)
      g.aim('upperarm.L', P.upL[0], P.upL[1], P.upL[2])
      g.aim('upperarm.R', P.upR[0], P.upR[1], P.upR[2])
      g.aim('forearm.L', P.foL[0], P.foL[1], P.foL[2])
      g.aim('forearm.R', P.foR[0], P.foR[1], P.foR[2])
      g.aim('thigh.L', P.thL[0], P.thL[1], P.thL[2])
      g.aim('thigh.R', P.thR[0], P.thR[1], P.thR[2])
      g.aim('shin.L', P.shL[0], P.shL[1], P.shL[2])
      g.aim('shin.R', P.shR[0], P.shR[1], P.shR[2])
    }
    // 宙返りは体の横の軸で。ふだんは少しだけ、ふわふわ回る
    this.spinner.rotation.set(-flip + 0.08 * Math.sin(t * 0.9), 0, 0.08 * Math.sin(t * 0.7))

    // ---- 吹き出し ----
    if (this.bubbleT > 0) {
      this.bubbleT -= dt
      this.bubble.position.copy(this.root.position).add(_v.set(0, 0.85, 0))
      this.bubble.material.opacity = Math.min(1, this.bubbleT * 3)
    }
  }
}
