import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded } from './islandLayout'

// 島の植物の形（コードで作る）。葉は「葉の束を描いた板」をたくさん、だ円の中に向きをばらばらに置く。
// 板の法線は株の中心から外向き（株全体がやわらかく丸く光る。板の向きで暗くならない）。
// 風：すべての頂点に「高さの割合」islSway を持たせ、シェーダーで揺らす。

const UP = new THREE.Vector3(0, 1, 0)

/** 葉の束の絵（canvas）。kind：broad（広葉）、needle（松の葉）、frond（ヤシの葉：横に細い葉が並ぶ） */
export function leafTexture(kind: 'broad' | 'needle' | 'frond', seed = 1) {
  const S = kind === 'frond' ? 256 : 512
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const g = c.getContext('2d')!
  const r = seeded(seed)
  g.clearRect(0, 0, S, S)
  if (kind === 'frond') {
    // 縦の軸に沿って、斜め下へのびる細い葉
    g.strokeStyle = 'rgb(120,130,70)'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(S / 2, S)
    g.lineTo(S / 2, 0)
    g.stroke()
    for (let i = 0; i < 46; i++) {
      const y = S - (i / 46) * S
      const len = S * 0.46 * Math.sin((i / 46) * Math.PI * 0.95 + 0.15)
      for (const side of [-1, 1]) {
        const v = 150 + r() * 70
        g.strokeStyle = `rgb(${v * 0.62},${v},${v * 0.35})`
        g.lineWidth = 3 + r() * 2
        g.beginPath()
        g.moveTo(S / 2, y)
        g.quadraticCurveTo(S / 2 + side * len * 0.5, y - 6, S / 2 + side * len, y + 18 + r() * 10)
        g.stroke()
      }
    }
  } else if (kind === 'broad') {
    // 葉の束：小さな葉を何百枚も。中ほどは重なって暗く、ふちは日の当たる明るい葉（Golden Line の作り方）。
    // 下地の丸は描かない：遠くで透明度が減るのはシェーダーで補う。ふちはぎざぎざで、まっすぐな切れ目を見せない
    const R = S * 0.42
    for (let i = 0; i < 300; i++) {
      const d = Math.sqrt(r()) * R
      const a = r() * Math.PI * 2
      const x = S / 2 + Math.cos(a) * d
      const y = S / 2 + Math.sin(a) * d
      // 明るさは葉ごとにばらばら（中心とふちで差をつけると、束の丸い輪郭が水玉のように見える）
      const v = 62 + (d / R) * 14 + r() * 62
      g.fillStyle = `rgb(${v * 0.64},${v},${v * 0.4})`
      g.save()
      g.translate(x, y)
      g.rotate(r() * Math.PI * 2)
      g.beginPath()
      g.ellipse(0, 0, S * (0.03 + r() * 0.012), S * (0.015 + r() * 0.006), 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  } else {
    // 松の小枝：小枝が何本か扇のように広がり、両がわに細い針がびっしり
    for (let t = 0; t < 9; t++) {
      const ox = S * (0.2 + r() * 0.6)
      const oy = S * (0.2 + r() * 0.6)
      const ang = r() * Math.PI * 2
      const len = S * (0.22 + r() * 0.18)
      const n = 34
      for (let i = 0; i < n; i++) {
        const f = i / n
        const px = ox + Math.cos(ang) * len * f
        const py = oy + Math.sin(ang) * len * f
        for (const sd of [-1, 1]) {
          const a = ang + sd * (0.7 + r() * 0.5)
          const l = S * 0.07 * (1 - f * 0.45)
          const v = 55 + r() * 80 + f * 25
          g.strokeStyle = `rgb(${v * 0.55},${v * 0.86},${v * 0.46})`
          g.lineWidth = 2.6
          g.beginPath()
          g.moveTo(px, py)
          g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l)
          g.stroke()
        }
      }
    }
  }
  // すき間の画素（透明）の色を葉の平均の色にする：canvas の透明は黒なので、そのままだと
  // 拡大・縮小でまざって葉のふちに黒いふちどりが出る（切り絵っぽく見える）
  const img = g.getImageData(0, 0, S, S)
  const d = img.data
  let sr = 0
  let sg = 0
  let sb = 0
  let sn = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 200) {
      sr += d[i]
      sg += d[i + 1]
      sb += d[i + 2]
      sn++
    }
  }
  sn = Math.max(1, sn)
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255
    if (a < 0.99) {
      // 半透明のふちは、平均の色へ寄せる（ふちの暗い色ではなく、葉の色がにじむように）
      d[i] = d[i] * a + (sr / sn) * (1 - a)
      d[i + 1] = d[i + 1] * a + (sg / sn) * (1 - a)
      d[i + 2] = d[i + 2] * a + (sb / sn) * (1 - a)
    }
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat)
  t.flipY = true
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

type Part = { geo: THREE.BufferGeometry }

/** 板 1 枚（中心 p、大きさ s、法線 n） */
function card(p: THREE.Vector3, s: number, rot: THREE.Quaternion, normal: THREE.Vector3, sway: number, shade: number) {
  const g = new THREE.PlaneGeometry(s, s)
  g.applyQuaternion(rot)
  g.translate(p.x, p.y, p.z)
  const n = g.attributes.position.count
  const nor = new Float32Array(n * 3)
  const sw = new Float32Array(n)
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    nor[i * 3] = normal.x
    nor[i * 3 + 1] = normal.y
    nor[i * 3 + 2] = normal.z
    sw[i] = sway
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('islSway', new THREE.BufferAttribute(sw, 1))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** 葉の株（だ円 rx, ry, rz、中心の高さ cy）。lean：上ほど風下（+x）へ流す量（m） */
export function leafClump(opts: { rx: number; ry: number; rz: number; cy: number; n: number; size: number; lean?: number; seed: number; flat?: number; swayBase?: number; dense?: number }) {
  const r = seeded(opts.seed)
  // dense：近くの木は小さい葉の束を多く、遠くの木は大きい束を少し（同じ形・同じ量の葉）
  const dense = opts.dense ?? 1
  const count = Math.round(opts.n * dense)
  const size = opts.size / Math.sqrt(dense)
  const parts: THREE.BufferGeometry[] = []
  const p = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  for (let i = 0; i < count; i++) {
    // 表面寄りに多く置く（中は暗く見えるだけ）
    const u = r() * 2 - 1
    const a = r() * Math.PI * 2
    const rad = 0.55 + 0.45 * Math.sqrt(r())
    const s = Math.sqrt(1 - u * u)
    p.set(Math.cos(a) * s * rad, u * rad, Math.sin(a) * s * rad)
    if (opts.flat) p.y = p.y * (1 - opts.flat) + Math.abs(p.y) * opts.flat * 0.3
    const dir = p.clone().normalize()
    const h = (p.y + 1) / 2
    p.set(p.x * opts.rx, p.y * opts.ry + opts.cy, p.z * opts.rz)
    if (opts.lean) p.x += opts.lean * h * h
    e.set(r() * Math.PI, r() * Math.PI, r() * Math.PI)
    q.setFromEuler(e)
    // 法線：外向き。上の葉ほど空を向く
    const n = dir.lerp(UP, 0.35).normalize()
    parts.push(card(p, size * (0.75 + r() * 0.5), q, n, (opts.swayBase ?? 0.3) + 0.7 * h, 0.55 + 0.45 * rad * (0.6 + 0.4 * h)))
  }
  return mergeGeometries(parts)!
}

/** 幹・枝（曲がった管）。points は下から上へ */
export function trunk(points: THREE.Vector3[], r0: number, r1: number, radial = 6, seg = 10) {
  const curve = new THREE.CatmullRomCurve3(points)
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false)
  // 太さを下から上へ細く（TubeGeometry は同じ太さなので、中心からの向きで縮める）
  const pos = g.attributes.position
  const n = pos.count
  const sw = new Float32Array(n)
  const col = new Float32Array(n * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    const ring = Math.floor(i / (radial + 1))
    const t = ring / seg
    const c = curve.getPointAt(t)
    v.fromBufferAttribute(pos, i).sub(c)
    v.multiplyScalar(r0 + (r1 - r0) * t)
    v.add(c)
    pos.setXYZ(i, v.x, v.y, v.z)
    sw[i] = t * 0.25
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1
  }
  g.computeVertexNormals()
  g.setAttribute('islSway', new THREE.BufferAttribute(sw, 1))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return g
}

/** 草の株：細い葉 n 本。根もとは暗く、先は明るい黄緑（色は頂点の色） */
export function grassClump(seed: number, n = 7, h = 0.55, spread = 0.18) {
  const r = seeded(seed)
  const pos: number[] = []
  const col: number[] = []
  const sway: number[] = []
  const idx: number[] = []
  const nor: number[] = []
  for (let b = 0; b < n; b++) {
    const a = r() * Math.PI * 2
    const ox = Math.cos(a) * spread * r()
    const oz = Math.sin(a) * spread * r()
    const bh = h * (0.55 + r() * 0.7)
    const bend = (0.15 + r() * 0.35) * bh
    const ba = a + (r() - 0.5) * 1.2
    const w = 0.012 + r() * 0.012
    const side = new THREE.Vector3(Math.cos(ba + Math.PI / 2), 0, Math.sin(ba + Math.PI / 2))
    const base = pos.length / 3
    const segs = 3
    for (let s = 0; s <= segs; s++) {
      const t = s / segs
      const x = ox + Math.cos(ba) * bend * t * t
      const z = oz + Math.sin(ba) * bend * t * t
      const y = bh * t * (1 - 0.15 * t)
      const ww = w * (1 - t * 0.9)
      pos.push(x - side.x * ww, y, z - side.z * ww, x + side.x * ww, y, z + side.z * ww)
      // 根もと：暗い緑、先：明るい黄緑（少し黄色い株もある）
      const dry = r() < 0.15 ? 1 : 0
      const c0 = [0.025, 0.05, 0.012]
      const c1 = dry ? [0.36, 0.33, 0.12] : [0.25, 0.4, 0.06]
      const k = Math.pow(t, 0.8)
      for (let j = 0; j < 2; j++) {
        col.push(c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k)
        sway.push(t * t)
        nor.push(0, 1, 0)
      }
    }
    for (let s = 0; s < segs; s++) {
      const a0 = base + s * 2
      idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('islSway', new THREE.Float32BufferAttribute(sway, 1))
  g.setIndex(idx)
  return g
}

export type PlantGeo = { leaves: THREE.BufferGeometry; wood: THREE.BufferGeometry | null }

/** 木全体の明暗：冠の下ほど暗く（葉どうしの影）、てっぺんほど少し黄色く（日なた） */
function crownShade(g: THREE.BufferGeometry) {
  g.computeBoundingBox()
  const y0 = g.boundingBox!.min.y
  const y1 = g.boundingBox!.max.y
  const pos = g.attributes.position
  const col = g.attributes.color
  for (let i = 0; i < pos.count; i++) {
    const w = (pos.getY(i) - y0) / Math.max(0.01, y1 - y0)
    const k = 0.62 + 0.38 * THREE.MathUtils.smoothstep(w, 0, 0.7)
    col.setXYZ(i, col.getX(i) * k * (1 + 0.14 * w), col.getY(i) * k * (1 + 0.04 * w), col.getZ(i) * k * (1 - 0.18 * w))
  }
  return g
}

/** 風で一方向に傾いた低木（灯台の坂） */
export function windShrub(seed: number, dense = 1): PlantGeo {
  const r = seeded(seed)
  const h = 1.6 + r() * 1.6
  const leaves = leafClump({ rx: 1.6 + r(), ry: h / 2, rz: 1.3 + r() * 0.8, cy: h / 2, n: 130, size: 0.62, lean: 1.4 + r(), seed, flat: 0.2, dense })
  return { leaves: crownShade(leaves), wood: null }
}

/** 黒松（曲がった幹と、平たい葉の雲） */
export function pine(seed: number, dense = 1): PlantGeo {
  const r = seeded(seed)
  const h = 9 + r() * 7
  const lean = (r() - 0.3) * 2.5
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.3 + (r() - 0.5), h * 0.35, (r() - 0.5) * 0.8), new THREE.Vector3(lean * 0.7, h * 0.7, (r() - 0.5)), new THREE.Vector3(lean, h, (r() - 0.5) * 0.6)]
  const wood: THREE.BufferGeometry[] = [trunk(pts, 0.28 + h * 0.012, 0.08, 6, 8)]
  const pads: THREE.BufferGeometry[] = []
  const curve = new THREE.CatmullRomCurve3(pts)
  const nPads = 5 + Math.floor(r() * 4)
  for (let i = 0; i < nPads; i++) {
    const t = 0.5 + (i / nPads) * 0.5
    const c = curve.getPointAt(Math.min(1, t))
    const a = r() * Math.PI * 2
    const out = i === nPads - 1 ? 0 : 1.2 + r() * 2.2
    const px = c.x + Math.cos(a) * out
    const pz = c.z + Math.sin(a) * out
    const py = c.y + (r() - 0.3) * 0.6
    if (out > 0) wood.push(trunk([c.clone(), new THREE.Vector3(px, py - 0.2, pz)], 0.09, 0.04, 4, 2))
    const s = (1.6 + r() * 1.4) * (1 - t * 0.3)
    const pad = leafClump({ rx: s * 1.35, ry: s * 0.5, rz: s * 1.15, cy: 0, n: 70, size: 0.85, seed: seed * 31 + i, flat: 0.45, swayBase: 0.5, dense })
    pad.translate(px, py + s * 0.25, pz)
    pads.push(pad)
  }
  return { leaves: crownShade(mergeGeometries(pads)!), wood: mergeGeometries(wood)! }
}

/** 広葉樹（公園の手前の木・町の庭木）。big：枝を大きく広げる */
export function broadTree(seed: number, big = false, dense = 1): PlantGeo {
  const r = seeded(seed)
  const h = big ? 9 + r() * 3 : 4 + r() * 4
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3((r() - 0.5) * 0.6, h * 0.45, (r() - 0.5) * 0.6), new THREE.Vector3((r() - 0.5) * 1.2, h * 0.75, (r() - 0.5) * 1.2)]
  const wood: THREE.BufferGeometry[] = [trunk(pts, big ? 0.38 : 0.16, 0.1, 7, 6)]
  const clumps: THREE.BufferGeometry[] = []
  const n = big ? 9 : 4 + Math.floor(r() * 3)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.6
    const out = (big ? 3 + r() * 4 : 0.8 + r() * 1.5) * (i === 0 ? 0.2 : 1)
    const top = h * (0.62 + r() * 0.35)
    const end = new THREE.Vector3(Math.cos(a) * out, top, Math.sin(a) * out)
    wood.push(trunk([pts[1].clone(), new THREE.Vector3(end.x * 0.5, (pts[1].y + top) / 2 + 0.3, end.z * 0.5), end.clone().setY(top - 0.4)], big ? 0.16 : 0.07, 0.04, 5, 4))
    const s = big ? 2.2 + r() * 1.2 : 1.3 + r() * 0.8
    const cl = leafClump({ rx: s * 1.2, ry: s * 0.7, rz: s * 1.2, cy: 0, n: big ? 95 : 40, size: big ? 1.15 : 0.9, seed: seed * 17 + i, flat: 0.3, swayBase: 0.5, dense })
    cl.translate(end.x, top + s * 0.2, end.z)
    clumps.push(cl)
  }
  return { leaves: crownShade(mergeGeometries(clumps)!), wood: mergeGeometries(wood)! }
}

/** ヤシ（細い曲がった幹と、垂れる葉） */
export function palm(seed: number): { fronds: THREE.BufferGeometry; wood: THREE.BufferGeometry } {
  const r = seeded(seed)
  const h = 8 + r() * 6
  const bend = 0.6 + r() * 1.2
  const top = new THREE.Vector3(bend, h, (r() - 0.5) * 0.6)
  const wood = trunk([new THREE.Vector3(0, 0, 0), new THREE.Vector3(bend * 0.2, h * 0.5, 0), top.clone()], 0.22, 0.15, 7, 10)
  const fronds: THREE.BufferGeometry[] = []
  const n = 12
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3
    const len = 3.2 + r() * 1.2
    const up = (r() - 0.2) * 0.6
    // 葉：軸に沿った帯（8 区切り）、外へ行くほど垂れる
    const segs = 8
    const w = 1.1
    const pos: number[] = []
    const uv: number[] = []
    const nor: number[] = []
    const sw: number[] = []
    const col: number[] = []
    const idx: number[] = []
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))
    for (let s = 0; s <= segs; s++) {
      const t = s / segs
      const c = top.clone().addScaledVector(dir, len * t)
      c.y += up * len * t - 1.6 * t * t * len * 0.45
      const ww = w * Math.sin(Math.PI * (0.1 + 0.9 * t)) * 0.9 + 0.1
      const droop = -0.35 * ww
      for (const k of [-1, 1]) {
        pos.push(c.x + side.x * ww * k, c.y + droop, c.z + side.z * ww * k)
        uv.push(0.5 + 0.5 * k, t)
        nor.push(0, 1, 0)
        sw.push(0.6 + 0.4 * t)
        col.push(1, 1, 1)
      }
    }
    for (let s = 0; s < segs; s++) {
      const a0 = s * 2
      idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute('islSway', new THREE.Float32BufferAttribute(sw, 1))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(idx)
    fronds.push(g)
  }
  return { fronds: mergeGeometries(fronds)!, wood }
}

export type { Part }
