import * as THREE from 'three'
import { useIss } from '../../../state/iss'
import { FloatController } from '../floatControl'
import { playIssSound } from '../issAudio'
import { makeMatcap } from './itemMeshes'
import { giveItem } from './dayActions'

// ISS のゴリラ（cratercamper「Gorilla is needed, yes.」2026-11-29）。
// 本当にあった話：2016 年、スコット・ケリー宇宙飛行士は、ふたごの兄弟マークさんが送ったゴリラの着ぐるみを着て、
// 荷物の袋から飛び出し、仲間をおどろかせた。ここでは「着ぐるみの宇宙飛行士」なので、背中にファスナーがある。
// - 見つける前：レオナルド（物置）の大きな袋の中。ときどき袋がもぞもぞ動き、近くでは「ウホ…」とこもった声
// - 袋を開ける：ゴリラが飛び出してバンザイ、胸をポコポコ → ひみつのコレクション「ゴリラの着ぐるみ」
// - そのあと：ずっとついてくる仲間。ときどき宙返り・手をふる。タップすると胸をたたいて宙返り
// 形はコードで作る（球とカプセルだけ。glb なし）。部屋は照明の計算をしないので、色はマットキャップ

const FUR = '#3d3a38'
const SKIN = '#7a655b'
const DARK = '#1c1a19'
/** 大きさ（1 で背の高さ約 1.2 m。部屋の通り道をふさぎすぎないよう、少し小さく） */
const SIZE = 0.85

type Mode = 'off' | 'pop' | 'drum' | 'follow' | 'flip' | 'wave'

type Rig = {
  root: THREE.Group
  body: THREE.Group
  head: THREE.Group
  shoulders: [THREE.Group, THREE.Group]
  elbows: [THREE.Group, THREE.Group]
  hips: [THREE.Group, THREE.Group]
  dispose: () => void
}

function buildGorilla(): Rig {
  const own: { dispose: () => void }[] = []
  const matcap = makeMatcap()
  own.push(matcap)
  const mats = new Map<string, THREE.Material>()
  const mat = (color: string) => {
    let m = mats.get(color)
    if (!m) {
      m = new THREE.MeshMatcapMaterial({ color, matcap, toneMapped: false })
      mats.set(color, m)
      own.push(m)
    }
    return m
  }
  const sphere = new THREE.SphereGeometry(1, 20, 14)
  own.push(sphere)
  const ball = (parent: THREE.Object3D, color: string, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(sphere, mat(color))
    m.scale.set(r * sx, r * sy, r * sz)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  /** 下へのびる棒（長さ len、太さ r）。つけ根が parent の原点 */
  const limb = (parent: THREE.Object3D, color: string, r: number, len: number) => {
    const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 5, 10)
    own.push(g)
    const m = new THREE.Mesh(g, mat(color))
    m.position.y = -len / 2
    parent.add(m)
    return m
  }
  const pivot = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }

  const root = new THREE.Group()
  root.name = 'iss-gorilla'
  const body = pivot(root, 0, 0, 0)
  // 胴：大きな背中、明るい胸
  ball(body, FUR, 0.3, 0, 0.02, 0, 1.08, 1.12, 0.86)
  ball(body, SKIN, 0.21, 0, 0.0, 0.13, 1, 1.05, 0.6)
  // 背中のファスナー（着ぐるみ！）
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.01), mat('#b9bec6'))
  own.push(zip.geometry)
  zip.position.set(0, 0.04, -0.255)
  zip.rotation.x = -0.12
  body.add(zip)
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.012), mat('#d6dae0'))
  own.push(tab.geometry)
  tab.position.set(0, 0.24, -0.235)
  body.add(tab)

  // 頭
  const head = pivot(body, 0, 0.38, 0.05)
  ball(head, FUR, 0.19, 0, 0, 0, 1, 1.02, 1)
  ball(head, FUR, 0.1, 0, 0.13, -0.03, 1, 0.8, 1.2) // 頭のてっぺんの山
  ball(head, DARK, 0.07, 0, 0.065, 0.13, 2.2, 0.5, 0.8) // まゆの出っぱり
  ball(head, SKIN, 0.13, 0, -0.05, 0.12, 1.15, 0.82, 0.75) // 口のまわり
  ball(head, DARK, 0.018, -0.035, -0.01, 0.215) // 鼻の穴
  ball(head, DARK, 0.018, 0.035, -0.01, 0.215)
  ball(head, DARK, 0.04, 0, -0.1, 0.2, 1.4, 0.35, 0.5) // 口
  for (const s of [-1, 1]) {
    ball(head, '#f4f1ea', 0.034, s * 0.068, 0.02, 0.155) // 目
    ball(head, '#2a1a10', 0.02, s * 0.066, 0.02, 0.183)
    ball(head, '#ffffff', 0.006, s * 0.06, 0.03, 0.2) // 目のひかり
    ball(head, SKIN, 0.04, s * 0.185, 0.0, 0.0, 0.6, 1, 1) // 耳
  }

  // うで（長い）・あし（短い）
  const shoulders: THREE.Group[] = []
  const elbows: THREE.Group[] = []
  const hips: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const sh = pivot(body, s * 0.3, 0.2, 0.0)
    ball(sh, FUR, 0.11, 0, 0, 0)
    limb(sh, FUR, 0.09, 0.36)
    const el = pivot(sh, 0, -0.34, 0)
    limb(el, FUR, 0.085, 0.33)
    ball(el, SKIN, 0.085, 0, -0.35, 0.01, 1, 0.8, 1.1) // 手
    shoulders.push(sh)
    elbows.push(el)
    const hp = pivot(body, s * 0.14, -0.28, 0)
    limb(hp, FUR, 0.1, 0.26)
    ball(hp, SKIN, 0.08, 0, -0.28, 0.06, 0.9, 0.55, 1.4) // 足
    hips.push(hp)
  }
  return {
    root,
    body,
    head,
    shoulders: shoulders as [THREE.Group, THREE.Group],
    elbows: elbows as [THREE.Group, THREE.Group],
    hips: hips as [THREE.Group, THREE.Group],
    dispose: () => own.forEach((o) => o.dispose()),
  }
}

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
  private rig = buildGorilla()
  private bubble: THREE.Sprite
  private body = new FloatController({ radius: 0.38, accel: 0, maxSpeed: 1.8, drag: 1.4, bounce: 0.3 })
  private mode: Mode = 'off'
  private modeT = 0
  private nextTrick = 8
  private bubbleT = 0
  private given = false
  private lastDrum = -1
  private spin = 0

  constructor(
    private ctrl: FloatController,
    private camera: THREE.PerspectiveCamera,
    uho: string,
  ) {
    this.group.name = 'iss-gorilla-group'
    this.bubble = makeBubble(uho)
    this.group.add(this.rig.root, this.bubble)
    this.rig.root.visible = false
  }

  get active() {
    return this.mode !== 'off'
  }

  dispose() {
    this.rig.dispose()
    this.bubble.material.map?.dispose()
    this.bubble.material.dispose()
  }

  /** 袋から飛び出す（at：袋のまん中、out：袋の口の向き） */
  burst(at: THREE.Vector3, out: THREE.Vector3) {
    this.body.shareWorld(this.ctrl)
    this.body.pos.copy(at).addScaledVector(out, 0.35)
    // 口の向き＋自分のほうへ、いきおいよく
    _v.copy(this.ctrl.pos).sub(this.body.pos).normalize()
    this.body.vel.copy(out).multiplyScalar(0.9).addScaledVector(_v, 0.6)
    this.rig.root.position.copy(this.body.pos)
    this.rig.root.scale.setScalar(0.3)
    this.rig.root.visible = true
    this.given = false
    this.setMode('pop')
    playIssSound('pop')
    playIssSound('uho')
    this.say()
  }

  /** もう見つけてあるとき：目の前の少し先にいる（部屋に入ったとき） */
  appear() {
    if (this.mode !== 'off') return
    this.body.shareWorld(this.ctrl)
    _f.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    _f.y *= 0.3
    _f.normalize()
    this.body.pos.copy(this.ctrl.pos).addScaledVector(_f, 1.2)
    this.body.vel.set(0, 0, 0)
    this.rig.root.position.copy(this.body.pos)
    this.rig.root.scale.setScalar(SIZE)
    this.rig.root.visible = true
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
    if (this.mode === 'off' || !this.rig.root.visible) return false
    _s.set(this.rig.root.position, 0.55)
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
    return this.mode === 'off' ? null : this.rig.root.position.toArray().map((x) => Math.round(x * 100) / 100)
  }

  frame(t: number, dt: number) {
    if (this.mode === 'off') return
    dt = Math.min(dt, 0.05)
    this.modeT += dt
    const rig = this.rig
    // 遊びのあいだは、じゃましないように隠れる
    const busy = useIss.getState().activity !== null
    rig.root.visible = !busy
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
      _v.copy(this.ctrl.pos).addScaledVector(_f, 1.7).addScaledVector(_r, 0.75)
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
    rig.root.position.copy(this.body.pos)
    // 体はいつもこちらを向く（ゆっくり）
    _m.lookAt(cam, this.body.pos, UP)
    // Matrix4.lookAt(自分の目, 相手) の +Z は相手から自分へ…ここでは eye = カメラなので、+Z（顔）がカメラを向く
    _q.setFromRotationMatrix(_m)
    rig.root.quaternion.slerp(_q, 1 - Math.exp(-dt * 3))

    // ---- 手足 ----
    const [sl, sr] = rig.shoulders
    const [el, er] = rig.elbows
    const [hl, hr] = rig.hips
    const sw = Math.sin(t * 1.7)
    // ふつう：手を広げて、ゆっくり水をかくように
    let armZ = 1.0 + 0.25 * sw
    let armX = 0.2 * Math.sin(t * 1.7 + 1)
    let elbow = -0.5 - 0.2 * sw
    let armZR = armZ
    let armXR = armX
    let elbowR = elbow
    hl.rotation.x = -0.6 + 0.15 * Math.sin(t * 1.3)
    hr.rotation.x = -0.6 - 0.15 * Math.sin(t * 1.3)
    hl.rotation.z = -0.25
    hr.rotation.z = 0.25
    let flip = 0
    const m = this.mode
    if (m === 'pop') {
      // 飛び出してバンザイ、くるっと回る
      rig.root.scale.setScalar(SIZE * Math.min(1, 0.3 + this.modeT * 2.2))
      armZ = armZR = 2.7 + 0.15 * Math.sin(t * 9)
      elbow = elbowR = -0.2
      armX = armXR = 0
      flip = Math.min(1, this.modeT / 1.1) * Math.PI * 2
      if (this.modeT > 1.3) this.setMode('drum')
    } else if (m === 'drum') {
      // 胸をポコポコ（左右かわりばんこ）
      const ph = t * 14
      armZ = armZR = 0.45
      armX = armXR = -1.25
      elbow = -1.5 + 0.45 * Math.sin(ph)
      elbowR = -1.5 + 0.45 * Math.sin(ph + Math.PI)
      if (this.lastDrum < 0 || this.modeT - this.lastDrum > 0.9) {
        this.lastDrum = this.modeT
        playIssSound('drum')
      }
      if (this.modeT > 1.5) {
        this.lastDrum = -1
        if (!this.given) {
          // はじめて見つけた：ひみつのコレクション
          this.given = true
          _v.copy(rig.root.position).project(this.camera)
          giveItem('gorilla', (_v.x + 1) / 2, (1 - _v.y) / 2)
        }
        this.setMode('flip')
      }
    } else if (m === 'flip') {
      flip = Math.min(1, this.modeT / 1.2) * Math.PI * 2
      armZ = armZR = 1.9
      elbow = elbowR = -1.2
      if (this.modeT > 1.3) this.setMode('follow')
    } else if (m === 'wave') {
      // 右手をふる
      armZR = 2.5
      elbowR = -0.6 + 0.5 * Math.sin(t * 8)
      armXR = 0
      if (this.modeT > 2.2) this.setMode('follow')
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
    sl.rotation.set(armX, 0, -armZ)
    sr.rotation.set(armXR, 0, armZR)
    el.rotation.set(elbow, 0, 0)
    er.rotation.set(elbowR, 0, 0)
    // 宙返りは体の横の軸で。ふだんは少しだけ、ふわふわ回る
    this.spin = flip > 0 ? flip : 0
    rig.body.rotation.set(-this.spin + 0.08 * Math.sin(t * 0.9), 0, 0.1 * Math.sin(t * 0.7))
    rig.head.rotation.set(0.1 * Math.sin(t * 1.1), 0.25 * Math.sin(t * 0.6), 0)

    // ---- 吹き出し ----
    if (this.bubbleT > 0) {
      this.bubbleT -= dt
      this.bubble.position.copy(rig.root.position).add(_v.set(0, 0.62, 0))
      this.bubble.material.opacity = Math.min(1, this.bubbleT * 3)
    }
  }
}
