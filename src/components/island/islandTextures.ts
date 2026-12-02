import * as THREE from 'three'

// 島の材質のセット：しっくい・板壁・ブロック塀・瓦・コンクリート・アスファルトの「色のむら」と「凹凸（高さ）」を、
// 起動のときに一度だけ canvas に描いて焼く（画像ファイルは使わない）。どれも端と端がつながる（くり返しても継ぎ目が出ない）。
// 色は白に近い灰色で描き、実際の色は頂点の色や材質の色をかける（家ごとに色を変えられる）。
// 考え方は Golden Line（StarKnightt, MIT）の「作る物すべての表面を、焼いた 2 枚の絵から取る」を WebGL 向けに小さくしたもの。

const S = 512

/** くり返す値ノイズ（period マスで一周） */
function periodicNoise(seed: number) {
  const h = (i: number, j: number, p: number) => {
    i = ((i % p) + p) % p
    j = ((j % p) + p) % p
    let x = (i * 374761393 + j * 668265263 + seed * 982451653) | 0
    x = Math.imul(x ^ (x >>> 13), 1274126177)
    return ((x ^ (x >>> 16)) >>> 0) / 4294967295
  }
  const n = (u: number, v: number, p: number) => {
    const x = u * p
    const y = v * p
    const i = Math.floor(x)
    const j = Math.floor(y)
    const fx = x - i
    const fy = y - j
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const a = h(i, j, p)
    const b = h(i + 1, j, p)
    const c = h(i, j + 1, p)
    const d = h(i + 1, j + 1, p)
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
  }
  /** u, v は 0..1（1 で一周）。p0：いちばん粗いマスの数 */
  const fbm = (u: number, v: number, p0: number, oct = 4) => {
    let s = 0
    let a = 0.5
    let p = p0
    for (let k = 0; k < oct; k++) {
      s += a * n(u, v, p)
      p *= 2
      a *= 0.5
    }
    return s / (1 - Math.pow(0.5, oct))
  }
  return { n, fbm, cell: (i: number, j: number, p: number) => h(i, j, p) }
}

type Painter = (u: number, v: number) => [albedo: number, height: number]

/** 1 画素ずつ描いて、色（灰色）と高さの 2 枚の絵にする */
function bake(paint: Painter) {
  const col = document.createElement('canvas')
  const hgt = document.createElement('canvas')
  col.width = col.height = hgt.width = hgt.height = S
  const cg = col.getContext('2d')!
  const hg = hgt.getContext('2d')!
  const ci = cg.createImageData(S, S)
  const hi = hg.createImageData(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [a, h] = paint(x / S, y / S)
      const k = (y * S + x) * 4
      const av = Math.max(0, Math.min(255, Math.round(a * 255)))
      const hv = Math.max(0, Math.min(255, Math.round(h * 255)))
      ci.data[k] = ci.data[k + 1] = ci.data[k + 2] = av
      ci.data[k + 3] = 255
      hi.data[k] = hi.data[k + 1] = hi.data[k + 2] = hv
      hi.data[k + 3] = 255
    }
  }
  cg.putImageData(ci, 0, 0)
  hg.putImageData(hi, 0, 0)
  const map = new THREE.CanvasTexture(col)
  map.colorSpace = THREE.SRGBColorSpace
  const bump = new THREE.CanvasTexture(hgt)
  bump.colorSpace = THREE.NoColorSpace
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
  return { map, bump }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type IslandSurface = { map: THREE.Texture; bump: THREE.Texture; /** 絵 1 枚が何 m か */ tile: number }

/** 絵 1 枚を tile m にする（UV がメートルのとき） */
function sized(t: { map: THREE.Texture; bump: THREE.Texture }, tile: number): IslandSurface {
  t.map.repeat.set(1 / tile, 1 / tile)
  t.bump.repeat.set(1 / tile, 1 / tile)
  return { ...t, tile }
}

/** しっくい（吹きつけの細かいつぶつぶ、うすい汚れ）。2 m */
function plaster() {
  const N = periodicNoise(11)
  return sized(
    bake((u, v) => {
      const big = N.fbm(u, v, 3, 3)
      const fine = N.fbm(u, v, 96, 3)
      const grit = N.n(u, v, 256)
      return [0.82 + 0.1 * big + 0.08 * fine, 0.5 + 0.3 * fine + 0.2 * grit]
    }),
    2,
  )
}

/** 横張りの板（サイディング）：0.45 m の板、下のふちに影の溝。1.8 m で 4 枚 */
function siding() {
  const N = periodicNoise(12)
  return sized(
    bake((u, v) => {
      const b = v * 4
      const f = b - Math.floor(b)
      const board = Math.floor(b)
      // 板の面は上から下へわずかに出る（重ね張り）、下のふちに細い溝
      const groove = smooth(0.0, 0.035, f) * (1 - smooth(0.965, 1.0, f))
      const tone = 0.88 + 0.06 * N.cell(board, 0, 4) + 0.05 * N.fbm(u, v, 24, 3)
      return [tone * (0.55 + 0.45 * groove), 0.25 + 0.5 * f * groove + 0.1 * N.n(u, v, 128)]
    }),
    1.8,
  )
}

/** ブロック塀：0.4 × 0.2 m の穴あきブロックを互い違いに。目地はくぼむ。1.6 m */
function blocks() {
  const N = periodicNoise(13)
  return sized(
    bake((u, v) => {
      const row = Math.floor(v * 8)
      const x = u * 4 + (row % 2) * 0.5
      const col = Math.floor(x)
      const fx = x - col
      const fy = v * 8 - row
      const joint = Math.min(smooth(0, 0.035, fx), smooth(1, 0.965, fx), smooth(0, 0.06, fy), smooth(1, 0.94, fy))
      const tone = 0.8 + 0.12 * N.cell(col & 3, row, 8) + 0.08 * N.fbm(u, v, 32, 3)
      // 雨のすじ（下へ）と、ところどころの黒ずみ
      const streak = smooth(0.55, 0.85, N.fbm(u, v * 0.25, 16, 2))
      const pore = N.n(u, v, 200) > 0.82 ? 0.75 : 1
      return [(tone * (0.7 + 0.3 * joint) - 0.12 * streak) * pore, 0.2 + 0.7 * joint + 0.1 * N.n(u, v, 160)]
    }),
    1.6,
  )
}

/** 瓦：0.3 m ごとの波（横）と、0.3 m ごとの段（斜面を上へ）。下の瓦の上に重なるので、段の下に影。1.2 m */
function kawara() {
  const N = periodicNoise(14)
  return sized(
    bake((u, v) => {
      const row = Math.floor(v * 4)
      const fy = v * 4 - row
      const wave = 0.5 + 0.5 * Math.cos((u * 4 + (row % 2) * 0.5) * Math.PI * 2)
      // 段：瓦の下のふち（fy = 0）が厚く出て、上へ行くほど次の瓦の下にもぐる
      const lap = 1 - fy
      const tone = 0.78 + 0.12 * N.cell(Math.floor(u * 4), row, 4) + 0.08 * N.fbm(u, v, 16, 3)
      const edge = smooth(0, 0.05, fy)
      return [tone * (0.6 + 0.4 * edge) * (0.9 + 0.1 * wave), 0.15 + 0.45 * wave + 0.35 * lap * edge]
    }),
    1.2,
  )
}

/** コンクリート舗装：骨材のつぶ、小さな穴、うすいしみ。4 m */
function concrete() {
  const N = periodicNoise(15)
  return sized(
    bake((u, v) => {
      const grain = N.n(u, v, 512)
      const agg = N.fbm(u, v, 160, 2)
      const stain = N.fbm(u, v, 4, 3)
      const pit = N.n(u + 0.3, v, 300) > 0.86 ? 0.55 : 1
      return [(0.78 + 0.1 * agg + 0.08 * grain - 0.1 * smooth(0.55, 0.8, stain)) * pit, (0.45 + 0.35 * agg + 0.2 * grain) * (pit < 1 ? 0.4 : 1)]
    }),
    4,
  )
}

/** アスファルト：粗い石のつぶが光り、すき間は黒い。3 m */
function asphalt() {
  const N = periodicNoise(16)
  return sized(
    bake((u, v) => {
      const stone = N.n(u, v, 360)
      const s2 = N.n(u + 0.17, v + 0.41, 220)
      const chip = smooth(0.6, 0.75, Math.max(stone, s2))
      const wear = N.fbm(u, v, 6, 3)
      return [0.55 + 0.4 * chip + 0.1 * wear, 0.2 + 0.7 * chip]
    }),
    3,
  )
}

let kit: ReturnType<typeof makeKit> | null = null
function makeKit() {
  return { plaster: plaster(), siding: siding(), blocks: blocks(), kawara: kawara(), concrete: concrete(), asphalt: asphalt() }
}
/** 材質のセット（はじめに使うときに一度だけ焼く） */
export function islandSurfaces() {
  if (!kit) kit = makeKit()
  return kit
}

/** 箱の UV を、面ごとのメートルにする（絵の大きさを tile m にそろえるため） */
export function metricBoxUv(g: THREE.BufferGeometry, w: number, h: number, d: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  // BoxGeometry の面の順：+x, -x, +y, -y, +z, -z（各 4 頂点。index のまま）
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ]
  const per = uv.count / 6
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < per; i++) {
      const k = f * per + i
      uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1])
    }
  }
  return g
}
