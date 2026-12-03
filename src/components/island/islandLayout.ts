import * as THREE from 'three'
import type { IslandCut } from '../../state/island'

// 島の町の地形と配置（メートル。x：東、z：南、y：上。海面 y = 0）。
// 名前のない架空の島。南北に長い島の北東に湾があり、湾の南西から北へ崖の岬（灯台）が突き出し、
// 湾の北の低い岬に発射場がある。町は南の丘、公園と博物館はその北、西には高い山並み。
// 観察メモ：refs/OBSERVATIONS.md

/** 太陽：午後 2〜3 時、高さ 40°、南西から（観察メモの 0） */
const SUN_ELEV = (40 * Math.PI) / 180
const SUN_AZ = (225 * Math.PI) / 180 // 北から時計回り。225° = 南西
export const SUN_DIR = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_ELEV), Math.sin(SUN_ELEV), -Math.cos(SUN_AZ) * Math.cos(SUN_ELEV)).normalize()

// ---- 乱数・ノイズ ----
function hash2(ix: number, iz: number) {
  let h = (ix * 374761393 + iz * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function vnoise(x: number, z: number) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = hash2(ix, iz)
  const b = hash2(ix + 1, iz)
  const c = hash2(ix, iz + 1)
  const d = hash2(ix + 1, iz + 1)
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}
/** -1..1 くらいの重ねたノイズ */
export function fbm(x: number, z: number, oct = 5) {
  let s = 0
  let a = 0.5
  let f = 1
  for (let i = 0; i < oct; i++) {
    s += a * (vnoise(x * f + i * 17.3, z * f - i * 9.1) * 2 - 1)
    f *= 2.03
    a *= 0.5
  }
  return s
}
/** 決まった種からの乱数（配置用） */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t }
}
/** なめらかな和（k：つなぎ目の丸み m） */
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

// ---- 島の形（海岸からの距離。正が陸） ----
const ISLAND = { x: 0, z: 2000, rx: 2200, rz: 6000 }
export const BAY = { x: 1000, z: -1500, r: 1150 }
const WEST_SEA = { x: -650, z: -2150, r: 1250 }
/** 灯台の岬（南の付け根 → 北の先） */
export const CAPE = { ax: 360, az: -400, bx: 930, bz: -1000, r: 170 }
/** 発射場の岬（湾の北、東の海へ突き出す） */
export const LAUNCH_CAPE = { ax: 1150, az: -2250, bx: 2350, bz: -2330, r: 210 }
/** 灯台：坂道の終わりの先（岬の背の西寄り）。CAPE_ROAD の後で決める */
export const LIGHTHOUSE = { x: 0, z: 0 }
/** 発射台 2 つ（大きい塔と小さい塔） */
export const PADS = [
  { x: 1780, z: -2290, big: true },
  { x: 2180, z: -2330, big: false },
]
export const MUSEUM = { x: 330, z: 930, r: 30 }

/** 海岸からのおおよその距離（m、陸が正） */
export function landDist(x: number, z: number) {
  // だ円は正しい距離ではないので、短い半径でならす
  const ex = (x - ISLAND.x) / ISLAND.rx
  const ez = (z - ISLAND.z) / ISLAND.rz
  let s = (1 - Math.hypot(ex, ez)) * ISLAND.rx
  // 湾をくりぬく
  const bay = Math.hypot(x - BAY.x, z - BAY.z) - BAY.r
  s = Math.min(s, bay)
  // 北西の外海（灯台の坂の左と、町から見て左に海が広がる。発射場の岬は北の端からのびる鉤の形になる）
  s = Math.min(s, Math.hypot(x - WEST_SEA.x, z - WEST_SEA.z) - WEST_SEA.r)
  // 北の端は海（灯台の坂の左は外海だけにする。発射場の岬は湾の北に浮かぶ細い岬）
  s = Math.min(s, z + 2500)
  // 岬を足す
  const cape = CAPE.r - segDist(x, z, CAPE.ax, CAPE.az, CAPE.bx, CAPE.bz).d
  s = -smin(-s, -cape, 120)
  const lc = LAUNCH_CAPE.r - segDist(x, z, LAUNCH_CAPE.ax, LAUNCH_CAPE.az, LAUNCH_CAPE.bx, LAUNCH_CAPE.bz).d
  s = -smin(-s, -lc, 200)
  // 海岸線のでこぼこ
  return s + 45 * fbm(x / 420, z / 420, 4) + 10 * fbm(x / 60, z / 60, 2)
}

/** 崖になる度合い（0：砂浜・ゆるい坂、1：崖） */
export function cliffness(x: number, z: number) {
  const cape = segDist(x, z, CAPE.ax, CAPE.az, CAPE.bx, CAPE.bz).d
  let c = 1 - smooth(CAPE.r + 60, CAPE.r + 260, cape)
  // 西の外海側は岩の海岸
  c = Math.max(c, smooth(-900, -1500, x) * 0.8)
  // 湾の奥（北西）は少し崖
  c = Math.max(c, smooth(700, 200, x) * smooth(-1200, -1900, z) * 0.6)
  // 発射場の岬と湾の南の浜は砂浜
  c *= 1 - smooth(-2400, -2700, z) * 0.85
  return Math.min(1, Math.max(0, c + 0.15 * fbm(x / 150, z / 150, 2)))
}

// ---- 平らにする所（道・建物） ----
type Flat = { x: number; z: number; r: number; h: number; soft: number }
/** 灯台の坂道の点：岬の軸から西へずらし、灯台の手前で軸に寄る */
function capeRoad(): [number, number][] {
  const ax = CAPE.bx - CAPE.ax
  const az = CAPE.bz - CAPE.az
  const L = Math.hypot(ax, az)
  // 西向き（軸に直角）
  const wx = az / L
  const wz = -ax / L
  const out: [number, number][] = []
  for (let i = 0; i <= 10; i++) {
    const t = 0.1 + (i / 10) * 0.76
    const off = 118 - 88 * Math.pow(i / 10, 1.8) + 6 * Math.sin(i * 1.3)
    out.push([Math.round(CAPE.ax + ax * t + wx * off), Math.round(CAPE.az + az * t + wz * off)])
  }
  return out
}

const CAPE_ROAD = capeRoad()
/** 町の位置（はじめに作った場所からのずらし。発射場が博物館の陰にならない東寄りへ） */
export const TOWN_SHIFT: [number, number] = [1300, -200]
{
  const a = CAPE_ROAD[CAPE_ROAD.length - 2]
  const b = CAPE_ROAD[CAPE_ROAD.length - 1]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  LIGHTHOUSE.x = Math.round(b[0] + ((b[0] - a[0]) / L) * 34 + 6)
  LIGHTHOUSE.z = Math.round(b[1] + ((b[1] - a[1]) / L) * 34)
}

/** 道：点の列（x, z）。高さは地形をなだらかにしたもの */
export type Road = { pts: [number, number][]; w: number; kind: 'concrete' | 'asphalt' }
export const ROADS: Road[] = [
  // 灯台へ上る、岬の背のコンクリートの坂道
  // 灯台へ上る、岬の西の崖ぞいのコンクリートの坂道（左に海、右に岬の背）
  { kind: 'concrete', w: 5.2, pts: CAPE_ROAD },
  // 町の坂道（南の丘から北へ下る）
  { kind: 'asphalt', w: 6, pts: ([[-210, 2520], [-190, 2440], [-160, 2350], [-150, 2260], [-160, 2160], [-190, 2060]] as [number, number][]).map(([x, z]) => [x + TOWN_SHIFT[0], z + TOWN_SHIFT[1]] as [number, number]) },
]

const FLATS: Flat[] = [
  { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: 22, h: NaN, soft: 25 },
  { x: MUSEUM.x, z: MUSEUM.z + 20, r: 260, h: NaN, soft: 160 },
  ...PADS.map((p) => ({ x: p.x, z: p.z, r: 90, h: 6.5, soft: 60 })),
]

// ---- 高さ ----
function rawHeight(x: number, z: number) {
  const s = landDist(x, z)
  const c = cliffness(x, z)
  if (s < 0) {
    // 海の底：岸から沖へ深くなる（崖の下は急に深い）
    return Math.max(-40, s * (0.04 + 0.12 * c)) - 0.8
  }
  // 海岸の形：浜はゆるく、崖は急に上がる
  const beach = Math.min(s * 0.035, 6) + Math.max(0, s - 170) * 0.03
  const cliffTop = 34 + 26 * fbm(x / 300, z / 300, 3)
  const cliff = cliffTop * smooth(0, 38 + 20 * vnoise(x / 40, z / 40), s) + Math.max(0, s - 60) * 0.04
  let h = beach + (cliff - beach) * c
  // 内陸の丘
  const inland = smooth(80, 600, s)
  h += inland * (28 + 34 * fbm(x / 900, z / 900, 4) + 6 * fbm(x / 120, z / 120, 3))
  // 岬の背（灯台に向かって高くなる）
  // 背は丸く、海の手前 30 m ほどで崖になって落ちる
  const cp = segDist(x, z, CAPE.ax, CAPE.az, CAPE.bx, CAPE.bz)
  const across = Math.max(0, 1 - (cp.d / (CAPE.r + 90)) ** 2)
  const cax = CAPE.bx - CAPE.ax
  const caz = CAPE.bz - CAPE.az
  const east = ((x - CAPE.ax) * -caz + (z - CAPE.az) * cax) / Math.hypot(cax, caz)
  // 西（海の側）へ向かって下がる：灯台の坂から左に海が見える
  const westDrop = 1 - 0.3 * smooth(10, CAPE.r + 30, -east)
  const capeTop = (56 + 64 * Math.min(1, cp.t / 0.9) ** 1.15) * (0.55 + 0.45 * across) * westDrop * (1 + 0.12 * fbm(x / 90, z / 90, 3))
  h = Math.max(h, capeTop * Math.pow(smooth(-1, 40 + 22 * vnoise(x / 35, z / 35), s), 0.75))
  // 湾のカットを撮る、湾の南の丘
  h += 40 * Math.exp(-((Math.hypot(x - 930, z + 250) / 150) ** 2)) * smooth(0, 60, s)
  // 灯台の立つ丸い丘
  h += 7 * Math.exp(-((Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) / 48) ** 2))
  // 西の山並み（公園の左奥の丘）
  const mt = segDist(x, z, -1350, -900, -1100, 2600)
  h += 300 * Math.exp(-((mt.d / 620) ** 2)) * (0.75 + 0.35 * fbm(x / 500, z / 500, 3)) * smooth(0, 400, s)
  // 公園から左奥（北西）に見える、かすんだ青い山
  h += 230 * Math.exp(-((Math.hypot((x + 420) * 0.8, z + 560) / 480) ** 2)) * (0.8 + 0.3 * fbm(x / 400, z / 400, 3)) * smooth(0, 300, s)
  // 公園の西の森の尾根
  const rg = segDist(x, z, -800, 900, 300, 600)
  h += 40 * Math.exp(-((rg.d / 320) ** 2)) * smooth(0, 200, s)
  // 町の丘（南ほど高い）
  h += (30 * smooth(1200, 1900, z) + 55 * smooth(1950, 2330, z)) * Math.exp(-(((x - 1100) / 900) ** 2))
  // 町：北へゆるく下る坂にならす（坂道の上から、下の家並みと遠くが見える）
  const tw = 1 - smooth(260, 480, Math.hypot((x - TOWN_SHIFT[0] + 200) * 1.3, z - TOWN_SHIFT[1] - 2150))
  if (tw > 0) h += (118 + (z - TOWN_SHIFT[1] - 2150) * 0.16 + 3 * fbm(x / 80, z / 80, 2) - h) * tw
  // 発射場の岬は低く平ら
  const lc = segDist(x, z, LAUNCH_CAPE.ax, LAUNCH_CAPE.az, LAUNCH_CAPE.bx, LAUNCH_CAPE.bz)
  const flatLaunch = 1 - smooth(LAUNCH_CAPE.r - 40, LAUNCH_CAPE.r + 300, lc.d)
  h = h + (Math.min(h, 4.2 + 3 * fbm(x / 200, z / 200, 2) + 14 * smooth(0.85, 1, lc.t)) - h) * flatLaunch
  return h
}

const flatH = new Map<Flat, number>()
function flatHeight(f: Flat) {
  let v = flatH.get(f)
  if (v === undefined) {
    v = Number.isNaN(f.h) ? rawHeight(f.x, f.z) : f.h
    flatH.set(f, v)
  }
  return v
}

/** 道の上の高さ（地形をゆるくならしたもの）。道の中心線に沿って前後の地形の平均 */
const roadCache = new Map<Road, { pts: [number, number, number][] }>()
function roadLine(r: Road) {
  let c = roadCache.get(r)
  if (!c) {
    const pts: [number, number, number][] = r.pts.map(([x, z]) => {
      let s = 0
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) s += rawHeight(x + i * 4, z + j * 4)
      return [x, s / 25, z]
    })
    c = { pts }
    roadCache.set(r, c)
  }
  return c
}
/** 道の中心線への距離と、そこの道の高さ */
export function roadAt(x: number, z: number) {
  let best = { d: Infinity, h: 0, road: null as Road | null, along: 0, side: 0 }
  for (const r of ROADS) {
    const { pts } = roadLine(r)
    let acc = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const sd = segDist(x, z, a[0], a[2], b[0], b[2])
      const len = Math.hypot(b[0] - a[0], b[2] - a[2])
      if (sd.d < best.d) {
        // side：進む向きの右が正
        const side = Math.sign((x - a[0]) * -(b[2] - a[2]) + (z - a[2]) * (b[0] - a[0])) || 1
        best = { d: sd.d, h: a[1] + (b[1] - a[1]) * sd.t, road: r, along: acc + len * sd.t, side }
      }
      acc += len
    }
  }
  return best
}

/** 地面の高さ（m） */
export function heightAt(x: number, z: number) {
  let h = rawHeight(x, z)
  for (const f of FLATS) {
    const d = Math.hypot(x - f.x, z - f.z)
    if (d < f.r + f.soft) h += (flatHeight(f) - h) * (1 - smooth(f.r, f.r + f.soft, d))
  }
  const r = roadAt(x, z)
  if (r.road) {
    const hw = r.road.w / 2
    // 道の面は平ら。両わきは少しずつ地形へもどる（土手）
    const k = 1 - smooth(hw + 0.3, hw + (r.road.kind === 'concrete' ? 5 : 9), r.d)
    if (k > 0) h += (r.h - h) * k
    // 灯台の坂は、右（岬の背の側）が石垣で 1 m ほど高い土手
    if (r.road.kind === 'concrete' && r.side > 0) h += 1.1 * smooth(hw + 0.5, hw + 1.3, r.d) * (1 - smooth(hw + 5, hw + 12, r.d))
  }
  return h
}

/** 道の上か（草や木を置かない） */
export function onRoad(x: number, z: number, margin = 0.4) {
  const r = roadAt(x, z)
  return !!r.road && r.d < r.road.w / 2 + margin
}

/** 地面の傾き（0：平ら、1：垂直） */
export function slopeAt(x: number, z: number) {
  const e = 1.5
  const dx = heightAt(x + e, z) - heightAt(x - e, z)
  const dz = heightAt(x, z + e) - heightAt(x, z - e)
  return 1 - 1 / Math.sqrt(1 + (dx * dx + dz * dz) / (4 * e * e))
}

// ---- カット（固定カメラ） ----
/** turn：注視点からさらに左へ回す角度（rad）。主役を画面の右寄りに置くとき */
export type CutCam = { pos: [number, number, number]; look: [number, number, number]; fov: number; eye: number; turn?: number }
/** pos・look の y は地面からの高さ。fov は縦の画角 */
const ROADS_TOWN0 = [ROADS[1].pts[1][0] * 0.4 + ROADS[1].pts[2][0] * 0.6, ROADS[1].pts[1][1] * 0.4 + ROADS[1].pts[2][1] * 0.6]
export const CUTS: Record<IslandCut, CutCam> = {
  // 灯台の坂：坂道の下から灯台を見上げる。左に湾の海
  lighthouse: { pos: [CAPE_ROAD[8][0] * 0.45 + CAPE_ROAD[9][0] * 0.55 + 1, 0, CAPE_ROAD[8][1] * 0.45 + CAPE_ROAD[9][1] * 0.55], look: [LIGHTHOUSE.x, -16, LIGHTHOUSE.z], fov: 46, eye: 1.7, turn: 0.34 },
  // 湾：岬の東の斜面から、左に崖と灯台、右の湾の向こうに発射場
  bay: { pos: [930, 0, -268], look: [1500, -40, -2000], fov: 32, eye: 2.4, turn: 0.17 },
  // 町の坂道：南の丘の上から北へ。遠くに発射場
  town: { pos: [ROADS_TOWN0[0], 0, ROADS_TOWN0[1]], look: [PADS[0].x, -190, PADS[0].z], fov: 40, eye: 1.6, turn: -0.02 },
  // 公園：芝生の南の端から、北の博物館を見る。左奥に西の山
  park: { pos: [300, 0, 1135], look: [345, 14, 930], fov: 50, eye: 1.5, turn: 0.06 },
}

/** カットのカメラの位置と注視点（ワールド座標） */
export function cutPose(cut: IslandCut) {
  const c = CUTS[cut]
  const pos = new THREE.Vector3(c.pos[0], heightAt(c.pos[0], c.pos[2]) + c.eye, c.pos[2])
  const look = new THREE.Vector3(c.look[0], heightAt(c.look[0], c.look[2]) + c.look[1], c.look[2])
  if (c.turn) look.sub(pos).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.turn).add(pos)
  return { pos, look, fov: c.fov }
}

// ---- 地面の種類 ----
/** 町の畑（中心、幅、奥行き、向き rad） */
export const FIELDS = [
  { x: -262, z: 2425, w: 70, d: 46, rot: 0.08 },
  { x: -196, z: 2352, w: 44, d: 64, rot: 0.1 },
  { x: -300, z: 2350, w: 60, d: 50, rot: -0.05 },
  { x: -95, z: 2190, w: 55, d: 40, rot: 0.12 },
  { x: -330, z: 2250, w: 70, d: 45, rot: 0.02 },
].map((f) => ({ ...f, x: f.x + TOWN_SHIFT[0], z: f.z + TOWN_SHIFT[1] }))
function inField(x: number, z: number, pad = 0) {
  for (const f of FIELDS) {
    const c = Math.cos(f.rot)
    const s = Math.sin(f.rot)
    const lx = (x - f.x) * c + (z - f.z) * s
    const lz = -(x - f.x) * s + (z - f.z) * c
    if (Math.abs(lx) < f.w / 2 + pad && Math.abs(lz) < f.d / 2 + pad) return true
  }
  return false
}
export const fieldAt = (x: number, z: number) => inField(x, z)

/** 芝生を刈ってある所（博物館の前の公園） */
export function lawnAt(x: number, z: number) {
  const dx = (x - MUSEUM.x) / 210
  const dz = (z - MUSEUM.z - 170) / 190
  return dx * dx + dz * dz < 1
}

/** 木に覆われている度合い（0..1）：丘・山・崖の斜面は森、道・畑・公園・町・発射場・浜はあけてある */
export function forestAt(x: number, z: number) {
  const s = landDist(x, z)
  if (s < 2) return 0
  let f = smooth(-0.15, 0.2, fbm(x / 380, z / 380, 4) + 0.28)
  // 崖の岬・山・尾根は深い森
  // 灯台の岬：東（湾の内側）の斜面と崖は深い森、背と西の斜面は草地に低木（参照：灯台の坂は草地）
  const cpd = segDist(x, z, CAPE.ax, CAPE.az, CAPE.bx, CAPE.bz).d
  const ax = CAPE.bx - CAPE.ax
  const az = CAPE.bz - CAPE.az
  const east = ((x - CAPE.ax) * -az + (z - CAPE.az) * ax) / Math.hypot(ax, az)
  if (cpd < CAPE.r + 120) f = Math.max(f * 0.2, smooth(25, 75, east))
  const mt = segDist(x, z, -1350, -900, -1100, 2600).d
  f = Math.max(f, 1 - smooth(500, 900, mt))
  // 灯台のまわりと、坂道の東の草地はあける
  f *= smooth(45, 110, Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z))
  // 坂道のまわりは草地（参照：道の左右は草と低木）
  const r = roadAt(x, z)
  if (r.road?.kind === 'concrete') f *= smooth(14, 55, r.d)
  if (r.road?.kind === 'asphalt') f *= smooth(20, 90, r.d)
  // 町・公園・畑・発射場の岬
  f *= 0.35 + 0.65 * smooth(160, 320, Math.hypot(x - 1110, z - 2100))
  if (lawnAt(x, z)) f = 0
  f *= smooth(200, 300, Math.hypot((x - MUSEUM.x) / 1.1, z - MUSEUM.z - 120))
  if (inField(x, z, 6)) f = 0
  const lc = segDist(x, z, LAUNCH_CAPE.ax, LAUNCH_CAPE.az, LAUNCH_CAPE.bx, LAUNCH_CAPE.bz).d
  if (x > 1100) f *= 0.15 + 0.85 * smooth(LAUNCH_CAPE.r - 60, LAUNCH_CAPE.r + 120, lc)
  // 浜の近くはあける（崖は木に覆われたまま）
  f *= Math.max(smooth(30, 90, s), cliffness(x, z))
  return Math.max(0, Math.min(1, f))
}
