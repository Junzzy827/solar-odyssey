import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ui } from '../../i18n'
import { useLang } from '../../i18n/lang'
import { WATER_TOWER, houses, trees, type House } from './townLayout'

// 古いアメリカの地方の町の質感（junji 2026-12-01「建物とか、もっと古そうなアメリカンな質感にして。
// アメリカの地方の町ってどこか、古くてノスタルジーなイメージ」）。調べた本物にならって：
// ・フロリダ・クラッカーの家（Wikipedia／Today's Homeowner）：木の板張り、高床（れんがや貝殻の束石）、
//   ブリキ（トタン）の屋根、正面の広いポーチ、よろい戸。ペンキは白・うすい黄色・うすい青など
// ・1920 年代の地中海リバイバル／ミッション（フロリダ州 Lake Park の資料）：しっくいの壁、素焼き瓦、アーチ
// ・昔のメインストリート（ココアビレッジ、フェルナンディナビーチ、ブレナムなど）：れんがの 2 階建ての店、
//   ひさし（日よけ）、ショーウィンドウの上の明かり窓、パラペット、れんがに直接描いた色あせた広告（ゴーストサイン）
// ・町の奥の給水塔（ブルックスビル）
// ・木はコロニーの公園と同じ枝と葉のある木（根張りは無し）
// 汚れ：雨だれ（窓の下）、地面の近くの泥はね、さび、色あせ

const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}
function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** 古びた汚れ：上（軒下）の影、窓の下の雨だれ、下の泥はね、こまかい色あせ */
function grime(g: CanvasRenderingContext2D, x0: number, w: number, h: number, r: () => number, sills: [number, number, number][] = []) {
  const top = g.createLinearGradient(0, 0, 0, 60)
  top.addColorStop(0, 'rgba(40,35,28,0.35)')
  top.addColorStop(1, 'rgba(40,35,28,0)')
  g.fillStyle = top
  g.fillRect(x0, 0, w, 60)
  const bot = g.createLinearGradient(0, h - 90, 0, h)
  bot.addColorStop(0, 'rgba(92,74,52,0)')
  bot.addColorStop(1, 'rgba(92,74,52,0.45)')
  g.fillStyle = bot
  g.fillRect(x0, h - 90, w, 90)
  // 窓の下の雨だれ（細いすじが下へ）
  for (const [sx, sy, sw] of sills) {
    for (let i = 0; i < 14; i++) {
      const x = sx + r() * sw
      const len = 30 + r() * 110
      const gr = g.createLinearGradient(0, sy, 0, sy + len)
      gr.addColorStop(0, `rgba(55,50,40,${0.12 + r() * 0.12})`)
      gr.addColorStop(1, 'rgba(55,50,40,0)')
      g.fillStyle = gr
      g.fillRect(x, sy, 1.5 + r() * 3, len)
    }
  }
  // かび・しみ（下のほうに多い）と、色あせ（白っぽいはげ）
  for (let i = 0; i < 70; i++) {
    const y = h * (0.45 + 0.55 * Math.sqrt(r()))
    g.fillStyle = `rgba(70,80,60,${0.03 + r() * 0.05})`
    g.beginPath()
    g.ellipse(x0 + r() * w, y, 6 + r() * 30, 3 + r() * 12, 0, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(255,255,250,${0.05 + r() * 0.1})`
    g.fillRect(x0 + r() * w, r() * h, 1 + r() * 5, 1 + r() * 2)
  }
}

/** 2 枚上げ下げの窓（白いわく、よろい戸つき） */
function sash(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, shutter: string | null) {
  if (shutter) {
    for (const sx of [x - w * 0.42 - 6, x + w + 6]) {
      g.fillStyle = shutter
      g.fillRect(sx, y - 4, w * 0.42, h + 8)
      g.fillStyle = 'rgba(0,0,0,0.18)'
      for (let k = 0; k < h; k += 7) g.fillRect(sx + 3, y + k, w * 0.42 - 6, 2)
    }
  }
  g.fillStyle = '#f3efe4'
  g.fillRect(x - 7, y - 7, w + 14, h + 14)
  const glass = g.createLinearGradient(0, y, 0, y + h)
  glass.addColorStop(0, '#7d93a2')
  glass.addColorStop(0.5, '#3e4f5c')
  glass.addColorStop(1, '#2a3640')
  g.fillStyle = glass
  g.fillRect(x, y, w, h)
  // 古いガラスのうすい映り込み
  g.fillStyle = 'rgba(255,255,255,0.12)'
  g.beginPath()
  g.moveTo(x, y + h * 0.8)
  g.lineTo(x + w * 0.5, y)
  g.lineTo(x + w * 0.7, y)
  g.lineTo(x, y + h)
  g.fill()
  g.fillStyle = '#f3efe4'
  g.fillRect(x, y + h / 2 - 3, w, 6)
  g.fillRect(x + w / 2 - 2, y, 4, h)
  // 窓台
  g.fillStyle = '#d8d1c3'
  g.fillRect(x - 12, y + h + 6, w + 24, 8)
}

/**
 * 板張りの木の家の壁（左半分：正面＝ドアと窓、右半分：横と裏）。白で描いて、家ごとのペンキの色を掛ける
 */
function frameWallTexture() {
  const [c, g] = canvas(1024, 512)
  const r = rand(17)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 1024, 512)
  // 横板（下見板）：1 枚ずつ明るさを少し変えて、下に影
  for (let y = 0; y < 512; y += 13) {
    const v = 236 + Math.floor(r() * 19)
    g.fillStyle = `rgb(${v},${v},${v - 4})`
    g.fillRect(0, y, 1024, 13)
    g.fillStyle = 'rgba(0,0,0,0.16)'
    g.fillRect(0, y + 11, 1024, 2)
    g.fillStyle = 'rgba(255,255,255,0.4)'
    g.fillRect(0, y, 1024, 1)
  }
  // 角の柱（白いわく）
  g.fillStyle = '#f6f3ea'
  for (const x of [0, 494, 512, 1006]) g.fillRect(x, 0, 18, 512)
  const sills: [number, number, number][] = []
  const win = (x: number, y: number, w: number, h: number, sh: boolean) => {
    sash(g, x, y, w, h, sh ? '#3f4c45' : null)
    sills.push([x - 8, y + h + 14, w + 16])
  }
  // 正面：ドア（網戸）と両側の窓、上に小さい窓
  win(70, 250, 92, 150, true)
  win(350, 250, 92, 150, true)
  win(215, 70, 82, 100, false)
  g.fillStyle = '#f3efe4'
  g.fillRect(208, 236, 96, 240)
  g.fillStyle = '#4a3a2c'
  g.fillRect(218, 246, 76, 230)
  g.fillStyle = 'rgba(30,30,30,0.55)'
  g.fillRect(224, 252, 64, 120)
  g.fillStyle = '#c9a54a'
  g.beginPath()
  g.arc(284, 380, 4, 0, Math.PI * 2)
  g.fill()
  // 横・裏
  for (const x of [512 + 100, 512 + 320]) win(x, 210, 86, 140, false)
  grime(g, 0, 1024, 512, r, sills)
  return tex(c)
}

/** 1920 年代のしっくいの家の壁（アーチの窓、鉄の格子） */
function stuccoWallTexture() {
  const [c, g] = canvas(1024, 512)
  const r = rand(23)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 1024, 512)
  // しっくいのざらざら
  for (let i = 0; i < 9000; i++) {
    const v = 225 + Math.floor(r() * 30)
    g.fillStyle = `rgba(${v},${v},${v - 6},0.5)`
    g.fillRect(r() * 1024, r() * 512, 2 + r() * 4, 2 + r() * 4)
  }
  const sills: [number, number, number][] = []
  const arch = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#e9e1d2'
    g.beginPath()
    g.moveTo(x - 8, y + h + 8)
    g.lineTo(x - 8, y + w / 2)
    g.arc(x + w / 2, y + w / 2, w / 2 + 8, Math.PI, 0)
    g.lineTo(x + w + 8, y + h + 8)
    g.fill()
    const glass = g.createLinearGradient(0, y, 0, y + h)
    glass.addColorStop(0, '#6f8796')
    glass.addColorStop(1, '#27323b')
    g.fillStyle = glass
    g.beginPath()
    g.moveTo(x, y + h)
    g.lineTo(x, y + w / 2)
    g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0)
    g.lineTo(x + w, y + h)
    g.fill()
    // 鉄の格子
    g.strokeStyle = '#2b2622'
    g.lineWidth = 3
    for (let k = 1; k < 4; k++) {
      g.beginPath()
      g.moveTo(x + (w * k) / 4, y + 6)
      g.lineTo(x + (w * k) / 4, y + h)
      g.stroke()
    }
    sills.push([x - 6, y + h + 8, w + 12])
  }
  arch(80, 230, 100, 170)
  arch(332, 230, 100, 170)
  // 玄関（アーチのくぼみと木のドア）
  g.fillStyle = '#d9cfbd'
  g.beginPath()
  g.moveTo(200, 476)
  g.lineTo(200, 300)
  g.arc(256, 300, 56, Math.PI, 0)
  g.lineTo(312, 476)
  g.fill()
  g.fillStyle = '#5a3b26'
  g.fillRect(218, 300, 76, 176)
  g.beginPath()
  g.arc(256, 300, 38, Math.PI, 0)
  g.fill()
  // 飾りのタイル
  for (let i = 0; i < 5; i++) {
    g.fillStyle = ['#2f6f8f', '#e0b04a', '#2f6f8f', '#c4553a', '#2f6f8f'][i]
    g.fillRect(226 + i * 12, 226, 10, 10)
  }
  for (const x of [512 + 110, 512 + 320]) arch(x, 220, 90, 150)
  grime(g, 0, 1024, 512, r, sills)
  // 土台の近くのしっくいのはがれ（下地のれんが）
  for (let i = 0; i < 10; i++) {
    const x = r() * 1000
    const y = 430 + r() * 60
    g.fillStyle = 'rgba(150,90,70,0.5)'
    g.fillRect(x, y, 10 + r() * 30, 6 + r() * 10)
  }
  return tex(c)
}

/** 妻壁（屋根の三角）の板張り。白っぽいペンキ */
function gableTexture() {
  const [c, g] = canvas(256, 256)
  const r = rand(5)
  for (let y = 0; y < 256; y += 21) {
    const v = 226 + Math.floor(r() * 18)
    g.fillStyle = `rgb(${v},${v - 3},${v - 10})`
    g.fillRect(0, y, 256, 21)
    g.fillStyle = 'rgba(0,0,0,0.18)'
    g.fillRect(0, y + 18, 256, 3)
  }
  // 換気口（よろい）
  g.fillStyle = '#e9e4d8'
  g.fillRect(108, 120, 40, 50)
  g.fillStyle = 'rgba(0,0,0,0.3)'
  for (let k = 0; k < 6; k++) g.fillRect(112, 124 + k * 8, 32, 3)
  const t = tex(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * 屋根の画像。uv の u は棟から軒への向き、v は棟にそった向き（ExtrudeGeometry の側面）。
 * 0 トタン（銀、すじが軒へのびる）／1 さびたトタン／2 こけら板（帯が棟にそう）／3 素焼き瓦
 */
function roofTexture(kind: number) {
  const [c, g] = canvas(512, 512)
  const r = rand(31 + kind)
  if (kind === 0 || kind === 1) {
    g.fillStyle = kind === 0 ? '#a9aeae' : '#8a7c6e'
    g.fillRect(0, 0, 512, 512)
    // 5V のすじ（16 px ごと）
    for (let y = 0; y < 512; y += 16) {
      g.fillStyle = 'rgba(255,255,255,0.35)'
      g.fillRect(0, y, 512, 2)
      g.fillStyle = 'rgba(0,0,0,0.28)'
      g.fillRect(0, y + 2, 512, 2)
    }
    // さびのすじ（棟から軒へ流れる）とまだら
    const n = kind === 0 ? 25 : 120
    for (let i = 0; i < n; i++) {
      const y = r() * 512
      const x = r() * 512
      const len = 40 + r() * 260
      const gr = g.createLinearGradient(x, 0, x + len, 0)
      const a = kind === 0 ? 0.18 : 0.45
      gr.addColorStop(0, `rgba(${140 + r() * 40},${70 + r() * 20},30,${a})`)
      gr.addColorStop(1, 'rgba(140,70,30,0)')
      g.fillStyle = gr
      g.fillRect(x, y, len, 3 + r() * 10)
    }
  } else if (kind === 2) {
    g.fillStyle = '#5f5a52'
    g.fillRect(0, 0, 512, 512)
    for (let x = 0; x < 512; x += 24) {
      for (let y = (x / 24) % 2 ? 0 : -20; y < 512; y += 40) {
        const v = 70 + Math.floor(r() * 40)
        g.fillStyle = `rgb(${v},${v - 4},${v - 10})`
        g.fillRect(x, y, 22, 38)
      }
      g.fillStyle = 'rgba(0,0,0,0.45)'
      g.fillRect(x + 20, 0, 4, 512)
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(90,110,70,${0.15 + r() * 0.2})`
      g.fillRect(r() * 512, r() * 512, 8 + r() * 40, 6 + r() * 20)
    }
  } else {
    g.fillStyle = '#a65a3e'
    g.fillRect(0, 0, 512, 512)
    for (let x = 0; x < 512; x += 32) {
      for (let y = 0; y < 512; y += 22) {
        const v = r()
        g.fillStyle = `rgb(${170 + v * 40},${88 + v * 30},${60 + v * 20})`
        g.fillRect(x, y, 30, 20)
        g.fillStyle = 'rgba(255,230,200,0.25)'
        g.fillRect(x + 2, y + 6, 26, 4)
        g.fillStyle = 'rgba(0,0,0,0.35)'
        g.fillRect(x, y + 18, 30, 3)
      }
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(40,40,30,${0.08 + r() * 0.12})`
      g.fillRect(r() * 512, r() * 512, 6 + r() * 50, 4 + r() * 14)
    }
  }
  const t = tex(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** 家の箱（1×1×1、底が y = 0）。正面（+z）は画像の左半分、横と裏は右半分 */
function houseBox() {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const uv = g.attributes.uv
  for (let f = 0; f < 6; f++)
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i
      const u = uv.getX(k)
      if (f === 4) uv.setX(k, u * 0.5)
      else if (f === 2 || f === 3) uv.setXY(k, 0.3, 0.5)
      else uv.setX(k, 0.5 + u * 0.5)
    }
  return g
}

/** 切妻屋根（x 方向に長い三角の柱。幅 1・高さ 1・奥行き 1、少しはみ出す）。グループ 0 が妻壁、1 が屋根面 */
function roofGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.56, 0)
  s.lineTo(0.56, 0)
  s.lineTo(0, 1)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.08, bevelEnabled: false }).translate(0, 0, -0.54)
  g.rotateY(Math.PI / 2)
  return g
}

const PIER = 0.6

/** 住宅（木の家としっくいの家）。店は Shops */
export function OldHouses() {
  const list = useMemo(() => houses().filter((h) => h.kind !== 'shop'), [])
  const objs = useMemo(() => {
    const out: THREE.Object3D[] = []
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    const v = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const boxG = houseBox()
    // 壁（木の家は束石の上に 60 cm 上げる）
    for (const kind of ['frame', 'stucco'] as const) {
      const hs = list.filter((h) => h.kind === kind)
      const im = new THREE.InstancedMesh(boxG, new THREE.MeshStandardMaterial({ map: kind === 'frame' ? frameWallTexture() : stuccoWallTexture(), roughness: 0.92 }), hs.length)
      hs.forEach((h, i) => {
        const y0 = kind === 'frame' ? PIER : 0
        m.compose(new THREE.Vector3(h.x, y0, h.z), q.setFromAxisAngle(up, h.yaw), new THREE.Vector3(h.w, h.h - y0, h.d))
        im.setMatrixAt(i, m)
        im.setColorAt(i, c.setHex(h.wall))
      })
      out.push(im)
    }
    // 屋根（種類ごと。妻壁は白っぽい板張り）
    const gableMat = new THREE.MeshStandardMaterial({ map: gableTexture(), roughness: 0.9 })
    const rG = roofGeometry()
    for (let kind = 0; kind < 4; kind++) {
      const hs = list.filter((h) => h.roof === kind)
      if (!hs.length) continue
      const roofMat = new THREE.MeshStandardMaterial({ map: roofTexture(kind), roughness: kind < 2 ? 0.55 : 0.9, metalness: kind === 0 ? 0.35 : 0 })
      const im = new THREE.InstancedMesh(rG, [gableMat, roofMat], hs.length)
      hs.forEach((h, i) => {
        // クラッカーの家は急な屋根、しっくいの家はゆるい屋根
        const roofH = h.kind === 'frame' ? h.w * (0.32 + h.seed * 0.1) : 1.3 + h.seed * 0.5
        q.setFromAxisAngle(up, h.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2))
        m.compose(new THREE.Vector3(h.x, h.h, h.z), q, new THREE.Vector3(h.d, roofH, h.w))
        im.setMatrixAt(i, m)
      })
      out.push(im)
    }
    // 小物の箱：高床の下の格子、ポーチ（床・柱・屋根・手すり）、段、しっくいの家の玄関のひさし
    const PER = 11
    const extra = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.92 }), list.length * PER)
    list.forEach((h, i) => {
      const qy = new THREE.Quaternion().setFromAxisAngle(up, h.yaw)
      let k = 0
      const put = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number | string) => {
        v.set(x, 0, z).applyQuaternion(qy)
        m.compose(new THREE.Vector3(h.x + v.x, y, h.z + v.z), qy, new THREE.Vector3(sx, sy, sz))
        extra.setMatrixAt(i * PER + k, m)
        extra.setColorAt(i * PER + k++, c.set(color))
      }
      const fz = h.d / 2
      if (h.kind === 'frame') {
        put(0, 0, 0, h.w - 0.25, PIER, h.d - 0.25, '#4d463d')
        // ポーチ：床、4 本の柱、屋根（家の色）、手すり、段
        put(0, PIER - 0.1, fz + 1.3, h.w * 0.86, 0.12, 2.6, '#a0968a')
        for (const px of [-0.42, -0.14, 0.14, 0.42]) put(px * h.w, PIER, fz + 2.45, 0.16, 2.55, 0.16, '#efe9dc')
        put(0, PIER + 2.55, fz + 1.35, h.w * 0.92, 0.14, 2.95, h.roof === 1 ? '#8a7c6e' : h.roof === 2 ? '#5f5a52' : '#a9aeae')
        put(-h.w * 0.28, PIER + 0.85, fz + 2.45, h.w * 0.28, 0.08, 0.07, '#efe9dc')
        put(h.w * 0.28, PIER + 0.85, fz + 2.45, h.w * 0.28, 0.08, 0.07, '#efe9dc')
        put(0, 0, fz + 3.0, 1.5, PIER - 0.12, 0.9, '#9a9184')
      } else {
        // しっくいの家：玄関の小さな瓦のひさしと段、ポーチは無い
        put(0, h.h * 0.62, fz + 0.4, 2.6, 0.18, 0.9, '#a65a3e')
        put(0, 0, fz + 0.45, 2.0, 0.22, 0.9, '#cfc6b6')
        for (let j = 0; j < 8; j++) put(0, -10, 0, 0.001, 0.001, 0.001, '#000000')
      }
      while (k < PER) put(0, -10, 0, 0.001, 0.001, 0.001, '#000000')
    })
    out.push(extra)
    for (const o of out) {
      const im = o as THREE.InstancedMesh
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
    }
    return out
  }, [list])
  useEffect(
    () => () => {
      for (const o of objs) {
        const im = o as THREE.InstancedMesh
        im.geometry.dispose()
        for (const mat of ([] as THREE.Material[]).concat(im.material)) {
          ;(mat as THREE.MeshStandardMaterial).map?.dispose()
          mat.dispose()
        }
      }
    },
    [objs],
  )
  return (
    <>
      {objs.map((o) => (
        <primitive key={o.uuid} object={o} />
      ))}
    </>
  )
}

/** れんが（1 枚 = 幅 ×高さ m を 512 px で描く）。色ちがいのれんが・目地・黒ずみ */
function brickTexture(seed: number, base: [number, number, number], ghost: string[] | null = null) {
  const [c, g] = canvas(512, 512)
  const r = rand(seed)
  g.fillStyle = '#b8ab98'
  g.fillRect(0, 0, 512, 512)
  const bh = 8
  const bw = 24
  for (let y = 0, row = 0; y < 512; y += bh, row++) {
    for (let x = row % 2 ? -bw / 2 : 0; x < 512; x += bw) {
      const k = 0.82 + r() * 0.3
      g.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`
      g.fillRect(x + 1, y + 1, bw - 2, bh - 2)
    }
  }
  if (ghost) {
    // 色あせた広告（れんがに直接描いて、半分消えている）
    g.save()
    g.globalAlpha = 0.42
    g.fillStyle = '#efe6cf'
    g.fillRect(40, 120, 432, 230)
    g.fillStyle = '#7c2f26'
    g.textAlign = 'center'
    g.font = 'bold 64px Georgia, serif'
    g.fillText(ghost[0], 256, 210)
    g.font = 'bold 38px Georgia, serif'
    g.fillText(ghost[1], 256, 290)
    g.restore()
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(150,80,60,${0.3 + r() * 0.4})`
      g.fillRect(40 + r() * 432, 120 + r() * 230, 4 + r() * 22, 2 + r() * 6)
    }
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * 512
    const len = 40 + r() * 220
    const gr = g.createLinearGradient(0, 0, 0, len)
    gr.addColorStop(0, `rgba(30,25,20,${0.15 + r() * 0.15})`)
    gr.addColorStop(1, 'rgba(30,25,20,0)')
    g.fillStyle = gr
    g.fillRect(x, 0, 3 + r() * 10, len)
  }
  const t = tex(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

const BRICKS: [number, number, number][] = [
  [150, 72, 52],
  [172, 98, 70],
  [136, 82, 66],
  [186, 140, 104],
]
const STRIPES = [
  ['#2f6b4f', '#efe6d0'],
  ['#9c2f2f', '#f1e8d6'],
  ['#2c4f7c', '#f0ead8'],
  ['#c98a2b', '#f3ecd8'],
  ['#5c5a52', '#e8e2d2'],
  ['#2f6b6b', '#efe6d0'],
]

/** 店の正面の画像：れんが・2 階の窓・看板の帯・ショーウィンドウ・明かり窓・ドア・パラペットの飾り */
function facadeTexture(h: House, name: [string, string], brick: [number, number, number]) {
  const W = 1024
  const H = Math.round((W * h.h) / h.w)
  const [c, g] = canvas(W, H)
  const r = rand(100 + h.shop * 7)
  const px = W / h.w
  // れんが（実寸：幅 0.2 m、高さ 0.07 m）
  g.fillStyle = '#b8ab98'
  g.fillRect(0, 0, W, H)
  const bh = 0.075 * px
  const bw = 0.22 * px
  for (let y = 0, row = 0; y < H; y += bh, row++)
    for (let x = row % 2 ? -bw / 2 : 0; x < W; x += bw) {
      const k = 0.82 + r() * 0.3
      g.fillStyle = `rgb(${brick[0] * k},${brick[1] * k},${brick[2] * k})`
      g.fillRect(x + 1, y + 1, bw - 2, bh - 2)
    }
  const Y = (m: number) => H - m * px
  // パラペットの飾り帯（上）
  g.fillStyle = '#d9cfbb'
  g.fillRect(0, 0, W, 0.35 * px)
  g.fillRect(0, 0.55 * px, W, 0.12 * px)
  // 2 階の窓（上に石のまぐさ、下に窓台）
  const n = 4
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * W - 0.45 * px
    const y = Y(h.h - 1.35)
    const ww = 0.9 * px
    const wh = Math.min(1.7, h.h - 5.2) * px
    g.fillStyle = '#e1d8c5'
    g.fillRect(x - 0.1 * px, y - 0.22 * px, ww + 0.2 * px, 0.16 * px)
    sash(g, x, y, ww, wh, null)
    // ブラインドが半分下りた窓
    if ((i + h.shop) % 3 === 0) {
      g.fillStyle = 'rgba(235,225,200,0.85)'
      g.fillRect(x, y, ww, wh * 0.4)
    }
  }
  // 看板の帯（1 階と 2 階のあいだ）
  const sy = Y(4.35)
  const sh = 0.95 * px
  const [bg, fg] = STRIPES[h.shop % STRIPES.length]
  g.fillStyle = bg
  g.fillRect(0.4 * px, sy, W - 0.8 * px, sh)
  g.strokeStyle = fg
  g.lineWidth = 4
  g.strokeRect(0.4 * px + 8, sy + 8, W - 0.8 * px - 16, sh - 16)
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const big = name[0].length > 12 ? 0.42 : 0.5
  g.font = `bold ${big * px}px Georgia, 'Times New Roman', serif`
  g.fillText(name[0], W / 2, sy + sh * 0.42)
  g.font = `${0.17 * px}px Georgia, serif`
  g.fillText(name[1], W / 2, sy + sh * 0.82)
  // 1 階：明かり窓、ショーウィンドウ（両側）、まん中のドア、下のけこみ板
  const gy = Y(3.25)
  g.fillStyle = '#2d2a26'
  g.fillRect(0.5 * px, gy - 0.05 * px, W - 1.0 * px, 3.25 * px)
  for (let x = 0.6 * px; x < W - 0.6 * px; x += 0.7 * px) {
    g.fillStyle = '#c4b78a'
    g.fillRect(x, gy, 0.62 * px, 0.45 * px)
    g.fillStyle = 'rgba(255,240,200,0.35)'
    g.fillRect(x + 4, gy + 4, 0.62 * px - 8, 0.45 * px - 8)
  }
  const shop = (x0: number, x1: number) => {
    const glass = g.createLinearGradient(0, gy + 0.6 * px, 0, Y(0.6))
    glass.addColorStop(0, '#5d6f78')
    glass.addColorStop(1, '#1f2a30')
    g.fillStyle = glass
    g.fillRect(x0, gy + 0.6 * px, x1 - x0, Y(0.6) - gy - 0.6 * px)
    // 中の品物（色の点）と、ガラスの映り込み
    // 店の中：棚の段と、ぼんやりした品物（ガラス越しなので暗く、色はひかえめ）
    for (let k = 1; k <= 3; k++) {
      g.fillStyle = 'rgba(120,100,80,0.35)'
      g.fillRect(x0 + 10, Y(0.6) - k * 0.55 * px, x1 - x0 - 20, 3)
      for (let i = 0; i < 9; i++) {
        g.fillStyle = `hsla(${[20, 40, 200, 0, 120][Math.floor(r() * 5)]},30%,${35 + r() * 20}%,0.4)`
        g.fillRect(x0 + 14 + r() * (x1 - x0 - 50), Y(0.6) - k * 0.55 * px - (0.12 + r() * 0.25) * px, 8 + r() * 22, (0.12 + r() * 0.25) * px)
      }
    }
    g.fillStyle = 'rgba(255,255,255,0.13)'
    g.beginPath()
    g.moveTo(x0, Y(0.6))
    g.lineTo(x0 + (x1 - x0) * 0.45, gy + 0.6 * px)
    g.lineTo(x0 + (x1 - x0) * 0.6, gy + 0.6 * px)
    g.lineTo(x0 + (x1 - x0) * 0.15, Y(0.6))
    g.fill()
    g.fillStyle = '#6b5a45'
    g.fillRect(x0, Y(0.6), x1 - x0, 0.6 * px)
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(x0 + 6, Y(0.55), x1 - x0 - 12, 0.5 * px)
  }
  shop(0.7 * px, W / 2 - 0.85 * px)
  shop(W / 2 + 0.85 * px, W - 0.7 * px)
  g.fillStyle = '#4a3324'
  g.fillRect(W / 2 - 0.6 * px, gy + 0.55 * px, 1.2 * px, 2.7 * px)
  g.fillStyle = 'rgba(70,90,100,0.9)'
  g.fillRect(W / 2 - 0.45 * px, gy + 0.7 * px, 0.9 * px, 1.3 * px)
  g.fillStyle = '#c9a54a'
  g.fillRect(W / 2 + 0.32 * px, gy + 1.9 * px, 0.06 * px, 0.25 * px)
  // ドアのガラスに金文字の OPEN
  g.fillStyle = '#e2c26a'
  g.font = `bold ${0.16 * px}px Georgia, serif`
  g.fillText('OPEN', W / 2, gy + 1.15 * px)
  grime(g, 0, W, H, r, [])
  return tex(c)
}

/** 日よけの布（しま） */
function awningTexture(i: number) {
  const [c, g] = canvas(256, 64)
  const [a, b] = STRIPES[i % STRIPES.length]
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = a
    g.fillRect(x, 0, 16, 64)
    g.fillStyle = b
    g.fillRect(x + 16, 0, 16, 64)
  }
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, 48, 256, 16)
  const t = tex(c)
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** 通りの古い店（れんがの 2 階建て、日よけ、看板）。広場に面した端の店の横の壁には色あせた広告 */
export function Shops() {
  const lang = useLang()
  const list = useMemo(() => houses().filter((h) => h.kind === 'shop'), [])
  const built = useMemo(() => {
    void lang
    const w = ui().earthTown.world
    const sideBricks = BRICKS.map((b, i) => brickTexture(200 + i, b))
    const ghostTex = BRICKS.map((b, i) => brickTexture(300 + i, b, [...w.ghost]))
    const roofMat = new THREE.MeshStandardMaterial({ color: '#4a4744', roughness: 0.95 })
    return list.map((h) => {
      const bi = h.shop % BRICKS.length
      const front = new THREE.MeshStandardMaterial({ map: facadeTexture(h, w.shops[h.shop % w.shops.length] as [string, string], BRICKS[bi]), roughness: 0.9 })
      // 横の壁：広場に近いほうの端の店（いちばん内側）だけ広告つき
      const inner = h.shop % 3 === 0
      const sideTex = (inner ? ghostTex : sideBricks)[bi].clone()
      sideTex.repeat.set(inner ? 1 : h.d / 4, inner ? 1 : h.h / 4)
      sideTex.needsUpdate = true
      const side = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.92 })
      const back = new THREE.MeshStandardMaterial({ map: sideBricks[bi], roughness: 0.92 })
      const aw = new THREE.MeshStandardMaterial({ map: awningTexture(h.shop), roughness: 0.85, side: THREE.DoubleSide })
      // BoxGeometry の面の順：+x, -x, +y, -y, +z（正面）, -z
      return { h, mats: [side, side, roofMat, roofMat, front, back], aw }
    })
  }, [list, lang])
  useEffect(
    () => () => {
      for (const b of built) {
        for (const m of [...b.mats, b.aw]) {
          ;(m as THREE.MeshStandardMaterial).map?.dispose()
          m.dispose()
        }
      }
    },
    [built],
  )
  return (
    <group>
      {built.map(({ h, mats, aw }) => (
        <group key={h.shop} position={[h.x, 0, h.z]} rotation-y={h.yaw}>
          <mesh position={[0, h.h / 2, 0]} material={mats} castShadow receiveShadow>
            <boxGeometry args={[h.w, h.h, h.d]} />
          </mesh>
          {/* パラペットのふち */}
          <mesh position={[0, h.h + 0.1, h.d / 2 - 0.1]} castShadow>
            <boxGeometry args={[h.w + 0.1, 0.22, 0.4]} />
            <meshStandardMaterial color="#d6ccb8" roughness={0.9} />
          </mesh>
          {/* 日よけ（ななめの布と、前のたれ） */}
          <mesh position={[0, 3.05, h.d / 2 + 0.8]} rotation-x={0.42}>
            <planeGeometry args={[h.w - 1.2, 1.75]} />
            <primitive object={aw} attach="material" />
          </mesh>
          <mesh position={[0, 2.62, h.d / 2 + 1.58]}>
            <planeGeometry args={[h.w - 1.2, 0.26]} />
            <primitive object={aw} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 給水塔（4 本の脚と筋かい、丸いタンクに町の名前、とんがり屋根、まわりの足場） */
export function WaterTower() {
  const lang = useLang()
  const tankTex = useMemo(() => {
    void lang
    const [c, g] = canvas(1024, 256)
    const r = rand(77)
    g.fillStyle = '#c7d6dc'
    g.fillRect(0, 0, 1024, 256)
    g.fillStyle = '#23405a'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold 92px Georgia, serif'
    for (const x of [256, 768]) g.fillText(ui().earthTown.world.tower, x, 128)
    // さびのすじ（継ぎ目から下へ）
    for (let i = 0; i < 70; i++) {
      const x = r() * 1024
      const len = 30 + r() * 200
      const gr = g.createLinearGradient(0, 0, 0, len)
      gr.addColorStop(0, `rgba(120,70,40,${0.2 + r() * 0.3})`)
      gr.addColorStop(1, 'rgba(120,70,40,0)')
      g.fillStyle = gr
      g.fillRect(x, 0, 2 + r() * 5, len)
    }
    g.fillStyle = 'rgba(60,60,60,0.25)'
    for (let x = 0; x < 1024; x += 128) g.fillRect(x, 0, 3, 256)
    return tex(c)
  }, [lang])
  useEffect(() => () => tankTex.dispose(), [tankTex])
  const T = WATER_TOWER
  const legs = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    return [Math.cos(a) * T.r * 0.85, Math.sin(a) * T.r * 0.85] as const
  })
  const steel = <meshStandardMaterial color="#8e999e" roughness={0.6} metalness={0.4} />
  return (
    <group position={[T.x, 0, T.z]}>
      {legs.map(([x, z], i) => (
        <mesh key={i} position={[x * 0.92, T.h / 2, z * 0.92]} rotation-z={(-x / T.h) * 0.25} rotation-x={(z / T.h) * 0.25} castShadow>
          <cylinderGeometry args={[0.16, 0.22, T.h, 8]} />
          {steel}
        </mesh>
      ))}
      {/* 筋かい（各段の 4 辺） */}
      {[0.25, 0.5, 0.75].map((f) =>
        legs.map(([x, z], i) => {
          const [x2, z2] = legs[(i + 1) % 4]
          const mx = (x + x2) / 2
          const mz = (z + z2) / 2
          const len = Math.hypot(x2 - x, z2 - z)
          return (
            <mesh key={`${f}-${i}`} position={[mx * 0.95, T.h * f, mz * 0.95]} rotation-y={-Math.atan2(z2 - z, x2 - x)}>
              <boxGeometry args={[len, 0.12, 0.12]} />
              {steel}
            </mesh>
          )
        }),
      )}
      <mesh position={[0, T.h - 0.2, 0]} castShadow>
        <cylinderGeometry args={[T.r + 0.6, T.r + 0.6, 0.12, 24]} />
        {steel}
      </mesh>
      <mesh position={[0, T.h + 2.8, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[T.r, T.r, 5.6, 32, 1, true]} />
        <meshStandardMaterial map={tankTex} roughness={0.55} metalness={0.25} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, T.h + 5.6 + 1.1, 0]} castShadow>
        <coneGeometry args={[T.r + 0.15, 2.2, 32]} />
        <meshStandardMaterial color="#b9c7cc" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, T.h + 0.05, 0]}>
        <cylinderGeometry args={[T.r, T.r * 0.6, 1.2, 24]} />
        <meshStandardMaterial color="#b9c7cc" roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  )
}

/** [glb の中の番号, 出る割合]：公園の木（tools/trees/bake.mjs、ez-tree MIT）のうちカシ 3 種とトネリコ 1 種 */
const OAKS: [number, number][] = [
  [4, 3],
  [0, 2],
  [1, 2],
  [3, 1],
]
const treeWind = { value: 0 }

/**
 * 町の木：コロニーの公園と同じ、枝と葉のある木（public/models/park-trees.glb）。junji 2026-12-01「木とかはコロニーと同じノウハウ」。
 * ただし根張りは付けない（junji：取ってつけたような感じ）。幹は地面より 0.2 m 下から生やして、根もとの継ぎ目を見せない
 */
export function OakTrees({ spots, seed = 91 }: { spots?: { x: number; z: number; s: number; yard?: boolean }[]; seed?: number } = {}) {
  const list = useMemo(() => spots ?? trees().filter((t) => !t.palm), [spots])
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => (treeWind.value = clock.elapsedTime))
  useEffect(() => {
    let dead = false
    const made: THREE.InstancedMesh[] = []
    const mats: THREE.Material[] = []
    void Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')])
      .then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/park-trees.glb`)
        if (dead) return
        const r = rand(seed)
        const total = OAKS.reduce((a, k) => a + k[1], 0)
        const pick = () => {
          let x = r() * total
          for (const [i, w] of OAKS) if ((x -= w) < 0) return i
          return OAKS[0][0]
        }
        // 木ごとに種類を決めて、種類ごとに並べる
        const byKind = new Map<number, typeof list>()
        for (const t of list) {
          const k = pick()
          byKind.set(k, [...(byKind.get(k) ?? []), t])
        }
        const lambert = (src: THREE.Material, leaves: boolean) => {
          const sm = src as THREE.MeshStandardMaterial
          const mat = new THREE.MeshLambertMaterial({ color: sm.color, map: sm.map, side: leaves ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leaves ? 0.5 : 0 })
          if (leaves) {
            mat.onBeforeCompile = (shader) => {
              shader.uniforms.uWind = treeWind
              shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
float ph = 0.0;
#ifdef USE_INSTANCING
ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.11;
#endif
float sw = max(0.0, position.y) * 0.012;
transformed.x += sin(uWind * 1.3 + ph + position.y * 0.6) * sw;
transformed.z += sin(uWind * 1.7 + ph * 1.3 + position.x * 0.8) * sw * 0.7;`,
              )
            }
            mat.customProgramCacheKey = () => 'earth-tree-leaves-1'
          }
          mats.push(mat)
          return mat
        }
        const m = new THREE.Matrix4()
        const q = new THREE.Quaternion()
        const up = new THREE.Vector3(0, 1, 0)
        gltf.scene.children.forEach((g, i) => {
          const hs = byKind.get(i)
          if (!hs) return
          const [bm, lm] = g.children as THREE.Mesh[]
          g.updateMatrixWorld(true)
          const box = new THREE.Box3().setFromObject(g)
          const height = Math.max(1, box.max.y - box.min.y)
          // 量子化した形を元の大きさに焼きこむ（根もとが原点）
          const bake = (mesh: THREE.Mesh) => {
            const geo = new THREE.BufferGeometry()
            for (const [name, attr] of Object.entries(mesh.geometry.attributes)) {
              const at = attr as THREE.BufferAttribute
              const arr = new Float32Array(at.count * at.itemSize)
              const get = [at.getX, at.getY, at.getZ, at.getW].map((f) => f.bind(at))
              for (let k = 0; k < at.count; k++) for (let c = 0; c < at.itemSize; c++) arr[k * at.itemSize + c] = get[c](k)
              geo.setAttribute(name, new THREE.BufferAttribute(arr, at.itemSize))
            }
            geo.setIndex(mesh.geometry.index)
            geo.applyMatrix4(mesh.matrixWorld)
            geo.translate(0, -box.min.y, 0)
            mesh.geometry.dispose()
            return geo
          }
          const branches = new THREE.InstancedMesh(bake(bm), lambert(bm.material as THREE.Material, false), hs.length)
          const leaves = new THREE.InstancedMesh(bake(lm), lambert(lm.material as THREE.Material, true), hs.length)
          hs.forEach((t, k) => {
            // 広場の木は 12〜15 m、庭の木は 8〜10 m
            const H = t.yard ? 9 * t.s + r() * 1.5 : 10 * t.s + r() * 1.5
            const sc = H / height
            m.compose(new THREE.Vector3(t.x, -0.2, t.z), q.setFromAxisAngle(up, r() * Math.PI * 2), new THREE.Vector3(sc, sc, sc))
            branches.setMatrixAt(k, m)
            leaves.setMatrixAt(k, m)
          })
          for (const im of [branches, leaves]) {
            im.castShadow = im.receiveShadow = true
            im.computeBoundingSphere()
            made.push(im)
            group.current?.add(im)
          }
        })
      })
      .catch((e) => console.error('[earth] trees failed', e))
    return () => {
      dead = true
      for (const im of made) {
        im.removeFromParent()
        im.geometry.dispose()
      }
      for (const mat of mats) {
        ;(mat as THREE.MeshLambertMaterial).map?.dispose()
        mat.dispose()
      }
    }
  }, [list, seed])
  return <group ref={group} />
}
