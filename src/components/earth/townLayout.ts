import type { ExhibitId, RocketId, TripId, VrId } from '../../state/earthTown'
import type { ChestSpot } from '../../state/earthRally'

// 地球の町の配置（m、y が上、-z が北＝博物館の向き）。平らな地面（高さ 0）。
// 東西の通り（z = 18）に面して、北側のまん中に宇宙の博物館、向かいに小さな広場、両側に家がならぶ。
// 博物館（格納庫）の裏（北）に「ロケットの庭」：実物大のロケットが 4 本立つ。博物館の東の小道から入る。
// 北西 6 km に発射台（LAUNCH_PAD）。本物の発射場で人が見られるいちばん近い所（海岸の公園・見学台）と同じくらいの遠さ。

/** y0：下の端（入口の上の壁など。ないときは地面から） */
export type Box = { x0: number; x1: number; z0: number; z1: number; h: number; y0?: number }
export type Circle = { x: number; z: number; r: number }

export const ROAD = { z: 18, half: 4, x0: -170, x1: 170 }
export const WALK_W = 4
/** 歩ける範囲 */
export const BOUNDS = { x0: -150, x1: 216, z0: -204, z1: 93 }

/**
 * 博物館：格納庫の形（junji 2026-12-02：スミソニアン Udvar-Hazy・ケネディ宇宙センターのような、
 * 実物大の宇宙船を浮かべる広い格納庫）。外の大きさ、壁の厚さ、壁の高さ（アーチの付け根）、屋根のいちばん高い所、入口の幅
 */
export const MUSEUM = { x0: -31, x1: 31, z0: -104, z1: -8, wall: 0.6, h: 8, top: 28, door: 8 }
export const MUSEUM_IN = { x0: MUSEUM.x0 + MUSEUM.wall, x1: MUSEUM.x1 - MUSEUM.wall, z0: MUSEUM.z0 + MUSEUM.wall, z1: MUSEUM.z1 - MUSEUM.wall }
export const insideMuseum = (x: number, z: number) => x > MUSEUM_IN.x0 && x < MUSEUM_IN.x1 && z > MUSEUM_IN.z0 && z < MUSEUM_IN.z1
/** 屋根のアーチ（円の一部）：付け根 h、てっぺん top。x の所の屋根の内側の高さ */
const ARCH_HALF = (MUSEUM.x1 - MUSEUM.x0) / 2
const ARCH_RISE = MUSEUM.top - MUSEUM.h
export const ARCH_R = (ARCH_HALF * ARCH_HALF + ARCH_RISE * ARCH_RISE) / (2 * ARCH_RISE)
export const ARCH_CY = MUSEUM.top - ARCH_R
export const archY = (x: number) => {
  const d = Math.min(Math.abs(x), ARCH_HALF)
  return ARCH_CY + Math.sqrt(ARCH_R * ARCH_R - d * d)
}
/** 高い通路（スカイウォーク）：西の壁ぞい。入口の近くから坂で上がり、奥の壁まで続く。y は床の高さ */
export const SKYWALK = { x0: MUSEUM_IN.x0, x1: -24, y: 7, rampZ0: -14, rampZ1: -38 }
export const onSkywalkStrip = (x: number, z: number) => x > SKYWALK.x0 - 0.01 && x < SKYWALK.x1 && z < SKYWALK.rampZ0
/** 通路の床の高さ（帯の上で、坂または通路の上） */
export function skywalkH(z: number) {
  if (z >= SKYWALK.rampZ0) return 0
  if (z <= SKYWALK.rampZ1) return SKYWALK.y
  return (SKYWALK.y * (SKYWALK.rampZ0 - z)) / (SKYWALK.rampZ0 - SKYWALK.rampZ1)
}
/** 入口のひさし（ガラスの壁の前、細い鉄の柱 4 本） */
export const CANOPY = { z0: MUSEUM.z1, z1: MUSEUM.z1 + 6, half: 9, h: 5.4 }
export const CANOPY_POSTS = [-8.4, -4.6, 4.6, 8.4].map((x) => ({ x, z: CANOPY.z1 - 0.4 }))
/** 実物大のシャトル（オービター）。機体の中心と、まわりのガラスのさく */
export const ORBITER = { x: 3.5, z: -56, rail: { x0: -8, x1: 15, z0: -77, z1: -34 } }
/** 月面のジオラマ（着陸船が立つ。入口を入って右手）の中心と半径・台の高さ */
export const DIORAMA = { x: 21.5, z: -24, r: 6.5, h: 0.4 }
/** ISS のモジュールの列（天井から、東西に）：z と高さ、両はし */
export const ISS_LINE = { z: -96, y: 11.5, x0: -23, x1: 24 }
/** 天井から吊った探査機など（さわれない、下に説明板） */
export type Hung = { id: 'hubble' | 'voyager' | 'hayabusa2' | 'cassini'; x: number; y: number; z: number; yaw: number; tilt: number; pc?: boolean }
export const HUNG: Hung[] = [
  { id: 'hubble', x: -12, y: 12.5, z: -24, yaw: 0.5, tilt: 1.25 },
  { id: 'voyager', x: 19, y: 16, z: -84, yaw: -0.6, tilt: 0.25 },
  { id: 'hayabusa2', x: -15, y: 10.5, z: -44, yaw: 0.9, tilt: 0.15 },
  { id: 'cassini', x: -11, y: 15, z: -80, yaw: -0.4, tilt: 0.2 },
]
/** 説明板の立つ所（吊った物の下、少し手前） */
export const plaqueAt = (h: Hung) => ({ x: h.x + 2.2, z: h.z + 3.2 })

/**
 * 展示（体験への入り口）：x, z, r, yaw は「前に立つ所」（見る人の側を向く角度）。
 * zone があれば、その四角に近づくと「近く」になる（大きな浮かぶ展示のまわりのどこからでも）
 */
export type ExhibitSpot = { x: number; z: number; r: number; yaw: number; zone?: { x0: number; x1: number; z0: number; z1: number }; reach: number }
export const EXHIBIT_AT: Record<ExhibitId, ExhibitSpot> = {
  shuttle: { x: ORBITER.x, z: ORBITER.rail.z1, r: 0, yaw: 0, zone: ORBITER.rail, reach: 2.6 },
  apollo17: { x: DIORAMA.x, z: DIORAMA.z, r: DIORAMA.r, yaw: -Math.PI / 2, reach: 2.6 },
  iss: { x: (ISS_LINE.x0 + ISS_LINE.x1) / 2, z: ISS_LINE.z + 2.5, r: 0, yaw: 0, zone: { x0: ISS_LINE.x0, x1: ISS_LINE.x1, z0: ISS_LINE.z, z1: ISS_LINE.z + 2.5 }, reach: 0.8 },
  // （ISS の奥の半分の下は「きみの展示ケース」の前なので、近くにしない）
}
/** 宇宙VRラリーの VR コーナー（段階 3）：丸い台の上の展示。右の壁ぎわ（アポロの月面と未来のコーナーのあいだ）に探査車、
 *  左（ハッブルと、はやぶさ2 の下）に太陽系の部屋。yaw は見る人の側（ホールのまん中）を向く */
export const VR_AT: Record<VrId, ExhibitSpot> = {
  rover: { x: 24, z: -45, r: 2.6, yaw: -Math.PI / 2, reach: 2.4 },
  planets: { x: -16.5, z: -32, r: 3.2, yaw: Math.PI / 2, reach: 2.4 },
}
/** 展示か VR コーナーの場所 */
export const spotOf = (id: TripId): ExhibitSpot => (id === 'rover' || id === 'planets' ? VR_AT[id] : EXHIBIT_AT[id])
/**
 * 昔の天文台（junji 2026-12-03：格納庫の隅の、そこだけノスタルジックな薄暗い一角）。
 * 年表の先（北）に立つ、丸い石の塔と、緑青の銅のドーム（junji 07:34：「取ってつけた小屋」から作り直し）。
 * 入口は南（年表のほうから入る）。中は 1600 年ごろの観測室：平らな壁の四分儀、夜の窓、ドームのすき間の星、机の星図、天球儀、ろうそく
 */
export const OLD_TOWER = { x: -18.5, z: -60, r: 5.35, wall: 0.45, h: 4.7, door: { half: 1.1, h: 2.9 } }
/** 塔の中（壁の内側）か */
export const inOldRoom = (x: number, z: number) => Math.hypot(x - OLD_TOWER.x, z - OLD_TOWER.z) < OLD_TOWER.r - OLD_TOWER.wall
/** 四分儀をかける平らな壁（北）：塔の中心から北へ off の所の、まっすぐな壁 */
export const OLD_PIER = { off: 3.95 }
/** 塔の壁の上の角度 a（0 = 南＝入口、+ は東まわり）の点。r は中心からの距離 */
export const towerAt = (a: number, r = OLD_TOWER.r) => ({ x: OLD_TOWER.x + Math.sin(a) * r, z: OLD_TOWER.z + Math.cos(a) * r })
/** 部屋の中の家具（当たり）：机・望遠鏡の三脚・天球儀・渾天儀 */
export const OLD_FURNITURE = {
  table: { x: -18.3, z: -59.4, w: 2.4, d: 1.3, yaw: 0 },
  scope: { x: -21.2, z: -58.6, r: 0.55 },
  /** 本棚（北西の壁ぞい）：壁の上の角度 */
  shelfA: -Math.PI / 2 - 0.62,
  globe: { x: -15.4, z: -62.4, r: 0.6 },
  armillary: { x: -15.0, z: -57.6, r: 0.5 },
}
/**
 * 天文台のまわりの庭（junji 2026-12-03 夜：「浮いてるので、周囲を庭園風に」。建物が主役）。
 * 石の床の丸い広場、塔をかこむ石の縁の花だん（南の扉と東に切れ目）、外まわりの鉢植え、南へ続く石だたみの道、
 * 花だんの角に日時計と古い望遠鏡。西は高い通路の下の壁なので、花だんはそこで切れる。a は towerAt と同じ角度（0 = 南、+ = 東）
 */
export const OLD_GARDEN = {
  r: 9.5,
  curb: 0.5,
  /**
   * 花だん：r0〜r1 の輪の、a0〜a1 の扇。内の輪は塔をかこみ、外の 2 つは前庭の両わき（渾天儀と望遠鏡）。
   * 前庭は扉から手前へ広がる（junji 2026-12-03 夜：イメージ画像のように、細い道ではなく広い敷石の前庭）
   */
  beds: [
    { r0: 6.9, r1: 8.9, a0: -0.64, a1: -0.22 },
    { r0: 6.9, r1: 8.9, a0: 0.22, a1: 1.3 },
    { r0: 6.9, r1: 8.9, a0: 1.84, a1: Math.PI + 0.64 },
    { r0: 10.2, r1: 14.6, a0: -0.385, a1: -0.2 },
    { r0: 10.2, r1: 14.6, a0: 0.2, a1: 0.6 },
  ],
}
const gAt = (a: number, r: number) => towerAt(a, r)
/** 前庭の花だんの石の台：左に金色の渾天儀、右に古い望遠鏡。日時計は扉の右の花だん */
export const GARDEN_ARMILLARY = { ...gAt(-0.295, 12.2), r: 0.75 }
export const GARDEN_SCOPE = { ...gAt(0.36, 13.0), r: 0.75 }
export const GARDEN_SUNDIAL = { ...gAt(0.52, 7.9), r: 0.5 }
/** 花だんの木（高さ 6〜8 m） */
export const GARDEN_TREES = [
  // 塔（主役）の正面はあける：木は両わきと後ろに
  ...[gAt(-0.58, 8.0), gAt(1.05, 7.95), gAt(2.2, 7.9), gAt(2.86, 7.9), gAt(3.5, 7.95)].map((p) => ({ ...p, s: 0.74, yard: false })),
  { ...gAt(0.555, 11.3), s: 0.6, yard: false },
  { ...gAt(-0.365, 11.0), s: 0.55, yard: false },
]
/** 外まわりの鉢植え（東はシャトルのさくに近いので置かない）と、前庭の入口の鉢 */
export const GARDEN_POTS: { x: number; z: number; kind: 0 | 1 }[] = [
  ...[0.95, 2.3, 2.62, 2.94, 3.26, 3.56].map((a, i) => ({ ...gAt(a, 9.95), kind: (i % 2) as 0 | 1 })),
  ...[-0.165, 0.165].map((a, i) => ({ ...gAt(a, 15.25), kind: i as 0 | 1 })),
  { ...gAt(0.66, 13.0), kind: 0 },
]
/** 前庭の花だんの手前のベンチ（外＝手前を向く） */
export const GARDEN_BENCHES = [-0.3, 0.4].map((a) => ({ ...gAt(a, 15.35), yaw: a + Math.PI }))
/** 足もとの灯り：前庭の花だんのかどと、広場のふち */
export const GARDEN_BOLLARDS: { x: number; z: number }[] = [
  ...[-1, 1].flatMap((s) => [gAt(s * 0.19, 7.3), gAt(s * 0.172, 10.5), gAt(s * 0.172, 14.5)]),
  ...[0.95, 1.6, 2.24, 3.0, 3.7].map((a) => gAt(a, 9.25)),
  gAt(0.635, 11.4),
  gAt(0.63, 14.3),
]
/** ガラスの屋根（庭の上と、日が差しこむ南東の側）：屋根の西半分の、z0〜z1 */
export const SKYLIGHT = { z0: -74, z1: -26 }
/** 庭の花だんの上か（当たり・植える場所） */
export function inGardenBed(x: number, z: number, pad = 0) {
  const dx = x - OLD_TOWER.x
  const dz = z - OLD_TOWER.z
  const r = Math.hypot(dx, dz)
  const a = Math.atan2(dx, dz)
  const pa = pad / Math.max(1, r)
  return OLD_GARDEN.beds.some((b) => {
    if (r < b.r0 - pad || r > b.r1 + pad) return false
    const aa = a < b.a0 - pa - 0.01 ? a + Math.PI * 2 : a
    return aa > b.a0 - pa && aa < b.a1 + pa
  })
}
/**
 * 未来のコーナー（東の壁ぞい、シャトルの右）：このアプリの宇宙船の模型。「ここから先は、きみが飛ぶ番」。
 * 低い台（まるい角の四角）の上に、まん中の SV-01 と、まわりの 4 そう。台の前に立つと「宇宙へ」
 */
export const FUTURE = { x: 23.4, z: -67, half: 5.6, depth: 7.4, h: 0.22 }
export const inFuture = (x: number, z: number) => Math.abs(x - FUTURE.x) < FUTURE.half + 1.6 && Math.abs(z - FUTURE.z) < FUTURE.depth + 1.2
/** 模型の台（x, z、模型の長さ m、台の高さ m、向き） */
export const FUTURE_SHIPS: { id: 'sv01' | 'heron' | 'sorakaze' | 'meguri' | 'amatsu'; x: number; z: number; len: number; ped: number; yaw: number }[] = [
  { id: 'sv01', x: FUTURE.x + 1.2, z: FUTURE.z, len: 4.4, ped: 1.25, yaw: -Math.PI / 2 - 0.45 },
  { id: 'heron', x: FUTURE.x + 2.6, z: FUTURE.z - 5.0, len: 3.0, ped: 1.0, yaw: -Math.PI / 2 - 0.3 },
  { id: 'amatsu', x: FUTURE.x + 2.6, z: FUTURE.z + 5.0, len: 3.0, ped: 1.0, yaw: -Math.PI / 2 - 0.6 },
  { id: 'meguri', x: FUTURE.x - 2.8, z: FUTURE.z - 3.4, len: 1.8, ped: 0.95, yaw: -Math.PI / 2 + 0.3 },
  { id: 'sorakaze', x: FUTURE.x - 2.8, z: FUTURE.z + 3.4, len: 2.3, ped: 0.95, yaw: -Math.PI / 2 - 0.2 },
]
/** 未来のコーナーの低い台の上か */
export const onFutureDais = (x: number, z: number) => Math.abs(x - FUTURE.x) < FUTURE.half && Math.abs(z - FUTURE.z) < FUTURE.depth
/** 模型の台の半径（当たり） */
export const PED_R = 0.55

/** 展示に近いか：近さ（0 以下は中）。遠ければ Infinity */
export function exhibitDist(e: ExhibitSpot, x: number, z: number) {
  if (e.zone) {
    const dx = Math.max(e.zone.x0 - x, 0, x - e.zone.x1)
    const dz = Math.max(e.zone.z0 - z, 0, z - e.zone.z1)
    return Math.hypot(dx, dz)
  }
  return Math.hypot(x - e.x, z - e.z) - e.r
}
/** きみの展示ケース（奥の壁の右。持ち帰った物が、展示の順に 3 つならぶ） */
export const CASE = { x: 0, z: MUSEUM_IN.z0 + 2.4, gap: 2.8 }
export const caseSpot = (i: number) => ({ x: CASE.x + (i - 1) * CASE.gap, z: CASE.z })
/** 行き先の印を立てる所 */
export function goalAt(goal: 'garden' | 'guide' | 'case' | 'observatory' | 'future' | TripId | `chest-${ChestSpot}` | 'chart'): { x: number; z: number; y: number } {
  // 未来のコーナー：まん中の台（SV-01）の前。ここに立つと「この船で宇宙へ」が出る（入口の手前だと、となりのシャトルの展示のボタンが出てしまう）
  if (goal === 'future') return { x: FUTURE_SHIPS[0].x - PED_R - 0.9, z: FUTURE_SHIPS[0].z, y: 3.4 }
  if (goal === 'garden') return { x: GARDEN.gate.x, z: GARDEN.gate.z, y: 5 }
  if (goal === 'chart') return { x: CHART_SPOT.x, z: CHART_SPOT.z, y: 2.6 }
  if (goal.startsWith('chest-')) {
    const c = CHEST_AT[goal.slice(6) as ChestSpot]
    return { x: c.x, z: c.z, y: 2.2 }
  }
  if (goal === 'observatory') return { x: SCOPE.x, z: SCOPE.z, y: 6.5 }
  if (goal === 'guide') return { x: GUIDE.x, z: GUIDE.z, y: 2.6 }
  if (goal === 'case') return { x: CASE.x, z: CASE.z + 1.2, y: 3.4 }
  const e = spotOf(goal as TripId)
  return { x: e.x + Math.sin(e.yaw) * (e.r + 0.9), z: e.z + Math.cos(e.yaw) * (e.r + 0.9), y: 2.4 }
}
/** 宝箱を置く所（段階 3b、遊ぶたびに 1 つ）。yaw：箱の正面の向き（町の人が来る側） */
export const CHEST_AT: Record<ChestSpot, { x: number; z: number; yaw: number }> = {
  // 給水塔の足もと（南側）
  tower: { x: 110, z: -33.8, yaw: 0 },
  // 海辺の見張り台の下
  lifeguard: { x: 14, z: 79.2, yaw: Math.PI },
  // ロケットの庭の入口の内がわ
  garden: { x: 40.5, z: -116.5, yaw: -0.4 },
  // 天文台のドームの前
  observatory: { x: 196.5, z: 20.5, yaw: -0.6 },
}
/** 古い天文台の星図（塔の中の机）の前に立つ所 */
export const CHART_SPOT = { x: OLD_FURNITURE.table.x, z: OLD_FURNITURE.table.z + OLD_FURNITURE.table.d / 2 + 0.6 }

/** 6 つの VR の前（展示 3 つ・VR コーナー 2 つ・未来のコーナー）に置く、VR ゴーグルの台 */
export const GOGGLE_STANDS: (TripId | 'future')[] = ['apollo17', 'shuttle', 'iss', 'rover', 'planets', 'future']
/** ゴーグルの台を置く所：その VR の前（行き先の印の所）から、展示を見て左へ 1.2 m（相棒は右で待つ）。札は見る人のほうを向く */
export function goggleStandAt(id: TripId | 'future') {
  const g = goalAt(id)
  const c = id === 'future' ? FUTURE_SHIPS[0] : spotOf(id)
  const vx = c.x - g.x
  const vz = c.z - g.z
  const l = Math.hypot(vx, vz) || 1
  const v = { x: vx / l, z: vz / l }
  return { x: g.x + v.z * 1.2, z: g.z - v.x * 1.2, yaw: Math.atan2(-v.x, -v.z) }
}

/** 宇宙VRラリーのイベントブース（junji 2026-12-05：博物館の入口の右の空き地。ひさしと街灯のあいだ）。
 *  テントの下に受付の台、左に「クリアした人数」の掲示板。通りのほう（+z）を向く */
export const BOOTH = { x: 17, z: -4.6, w: 3.4, d: 2.4, counter: { w: 2.6, d: 0.6, h: 1.05, z: 0.3 }, board: { x: -2.6, z: 0.6, w: 1.5, h: 1.05, top: 2.25 } }
/** 案内役（受付のリナ：ブースの台のうしろで、来る人のほうを向く） */
export const GUIDE = { x: BOOTH.x, z: BOOTH.z - 0.75, yaw: 0 }

/** はじめの場所と向き（yaw 0 = 北を向く） */
export const START = {
  // x -6：はじめの打ち上げ（発射台は左前 34°）が博物館の格納庫にかくれない所（2026-12-05、光線で確かめた）
  street: { x: -6, z: 34, yaw: 0 },
  museum: { x: 0, z: -12, yaw: 0 },
  // 「きみの航海」の VR から帰ったとき：未来のコーナーの前で、東の壁（模型の船）を向く
  future: { x: 15.8, z: -67, yaw: -Math.PI / 2 },
}
/** 展示から帰ってきたとき立つ所：展示の前（入口の側）で、展示のほうを向く */
export function startAt(ex: TripId) {
  const e = spotOf(ex)
  const d = e.r + 2.2
  const x = e.x + Math.sin(e.yaw) * d
  const z = e.z + Math.cos(e.yaw) * d
  return { x, z, yaw: e.yaw }
}

/** 南の海辺（フロリダの海岸）：砂浜の始まり、波打ちぎわ。広場の南から歩いて行ける */
export const BEACH = { sand: 56, water: 96 }
/**
 * 砂丘（フロリダの浜の、町と砂浜のあいだの低い砂の丘。シーオーツなどの草が生える）。
 * z0〜z1 の帯で、高さ h。海側は急、陸側はゆるやか
 */
export const DUNE = { z0: 59, z1: 73, h: 1.3 }
/** 砂丘を越える木道（ビーチへの入口）の x。木道は砂丘の上を高さ deck でわたる */
export const WALKOVERS = [0, -74, 82]
export const WALKOVER = { half: 0.9, deck: 1.75, ramp: 3 }
/** ライフガードの小屋（砂浜の上） */
export const LIFEGUARDS = [
  { x: 14, z: 80, yaw: 0.15, color: '#5fc6c0' },
  { x: -58, z: 81, yaw: -0.1, color: '#f2a65a' },
  { x: 96, z: 80, yaw: 0.05, color: '#f07c8a' },
]

/** 砂丘の高さ（その場所の砂の上面、m） */
export function duneH(x: number, z: number) {
  const t = (z - DUNE.z0) / (DUNE.z1 - DUNE.z0)
  if (t <= 0 || t >= 1) return 0
  const k = t < 0.62 ? t / 0.62 : (1 - t) / 0.38
  const p = k * k * (3 - 2 * k)
  const wave = 0.72 + 0.2 * Math.sin(x * 0.071) + 0.12 * Math.sin(x * 0.23 + 1.3) + 0.06 * Math.sin(x * 0.61 + 0.4)
  return DUNE.h * p * wave
}

/** 木道の床の高さ（木道の上でなければ null） */
export function walkoverH(x: number, z: number) {
  const a = DUNE.z0 - WALKOVER.ramp
  const b = DUNE.z1 + WALKOVER.ramp
  if (z < a || z > b) return null
  for (const wx of WALKOVERS) {
    if (Math.abs(x - wx) > WALKOVER.half) continue
    const up = Math.min(1, (z - a) / WALKOVER.ramp, (b - z) / WALKOVER.ramp)
    return 0.08 + (WALKOVER.deck - 0.08) * up
  }
  return null
}
/** 町の入口の看板（はじめの場所から右前に見える） */
export const WELCOME = { x: 8.5, z: 25.5, yaw: -0.35 }

/** 発射台（町の広場から北西へ 6 km。もとは 600 m で近すぎた） */
export const LAUNCH_PAD = { x: -3398, z: -4945 }
/** 発射台のそばの組み立て工場（本物の大きな組み立て工場に近い大きさ：高さ 160 m。町から約 4.3 km） */
export const ASSEMBLY = { x: -2700, z: -3350, yaw: 0.6, w: 210, d: 155, h: 160 }

// ---- ロケットの庭（博物館の裏） -----------------------------------------------------------------

/** 庭のロケット。h：本物の高さ（m）、r：台の半径（当たり） */
export const ROCKETS: { id: RocketId; x: number; z: number; h: number; r: number }[] = [
  { id: 'early', x: -56, z: -140, h: 30, r: 7 },
  { id: 'shuttle', x: -20, z: -154, h: 56, r: 9 },
  { id: 'saturn', x: 28, z: -162, h: 110, r: 11 },
  { id: 'reuse', x: 68, z: -142, h: 70, r: 7 },
]
/** ロケットの石の台の高さ（m）。人はこの上に上がれる（低いので、ふつうの段のように） */
export const PLINTH = 0.35

/** 庭の石だたみの広さと、入口（博物館の東の小道の先） */
export const GARDEN = { x0: -84, x1: 92, z0: -190, z1: -112, gate: { x: 36, z: -112 } }
/** 博物館の東の小道（広場から庭の入口へ） */
export const LANE = { x0: 33, x1: 39, z0: -112, z1: -8 }
/** 町の給水塔（家並みの奥に見える、古いアメリカの町のしるし） */
export const WATER_TOWER = { x: 112, z: -40, h: 24, r: 4.6 }
export const inGarden = (x: number, z: number) => x > GARDEN.x0 && x < GARDEN.x1 && z > GARDEN.z0 && z < GARDEN.z1
/** はじめに声をかけてくる近所の子（広場、はじめの場所の右前） */
export const KID = { x: 3.2, z: 29.5, yaw: 2.6 }

// ---- 天文台（通りの東のはし） ------------------------------------------------------------------

/** ドームの建物（中には入れない）。通りの東のはしの正面に見える */
export const OBS = { x: 202, z: 10, r: 9, h: 7 }
/** 外の見晴らし台と、そこに立つ望遠鏡（南の空が開けている）。eye：のぞく高さ */
export const TERRACE = { x: 187, z: 32, r: 8.5 }
export const SCOPE = { x: 188, z: 33, r: 0.9, eye: 2.6 }
/** 天文学者のハル（望遠鏡のそば、町から来る人のほうを向く） */
export const ASTRO = { x: 183.2, z: 27.6, yaw: Math.PI / 2 + 0.3 }
export const atObservatory = (x: number) => x > 168

// ---- 家 -----------------------------------------------------------------------------------

/**
 * 家と店。kind：frame＝板張りの木の家（フロリダ・クラッカー風：高床・ブリキ屋根・前のポーチ）、
 * stucco＝1920 年代のしっくいの家（素焼き瓦）、shop＝通りに面したレンガの 2 階建ての店（日よけ・看板）。
 * roof：0 トタン（銀）／1 さびたトタン／2 こげ茶のこけら板／3 素焼き瓦。shop は店の番号
 */
export type House = { x: number; z: number; w: number; d: number; h: number; yaw: number; wall: number; roof: number; seed: number; kind: 'frame' | 'stucco' | 'shop'; shop: number; front: 1 | -1 }

// 古いアメリカの地方の町（junji 2026-12-01「古くてノスタルジー」）：色あせた板壁のペンキ、しっくい
const FRAME_WALLS = [0xefe6d2, 0xe9dcae, 0xc9d3b6, 0xc2d0d6, 0xece8de, 0xd0e0cf, 0xe3cdc0, 0xbfc8c8]
const STUCCO_WALLS = [0xf0dfc4, 0xeed9b8, 0xf2e6cf, 0xe8cdb6]
/** 通りの店の数（両側・東西それぞれ 3 軒） */
export const SHOPS_PER_SIDE = 3

function rand(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

let cached: House[] | null = null
/** 通りの両側の家（博物館と広場のところはあけ、間に小道） */
export function houses(): House[] {
  if (cached) return cached
  const r = rand(4242)
  const out: House[] = []
  for (const side of [-1, 1] as const) {
    // 北側の東は、博物館の横の小道（庭への道）をあける
    let x = side < 0 ? 40 : 32
    let slot = 0
    while (x < 150) {
      // 広場に近い 3 区画は、歩道に面して店がすき間なく並ぶ（昔のメインストリート）
      const shop = slot < SHOPS_PER_SIDE
      for (const sx of [-1, 1] as const) {
        const w = shop ? 13.6 : 8 + r() * 3.5
        const d = shop ? 12 : 8 + r() * 3
        const walk = side < 0 ? ROAD.z - ROAD.half - WALK_W : ROAD.z + ROAD.half + WALK_W
        const front = shop ? walk + side * 0.3 : walk + side * 5
        const seed = r()
        const stucco = !shop && seed < 0.3
        const roofPick = r()
        out.push({
          x: sx * (x + w / 2),
          z: front + (side * d) / 2,
          w,
          d,
          h: shop ? 7.4 + r() * 1.2 : 4.6 + r() * 1.6,
          yaw: side < 0 ? 0 : Math.PI,
          wall: stucco ? STUCCO_WALLS[Math.floor(r() * STUCCO_WALLS.length)] : FRAME_WALLS[Math.floor(r() * FRAME_WALLS.length)],
          roof: stucco ? 3 : roofPick < 0.45 ? 0 : roofPick < 0.75 ? 1 : 2,
          seed,
          kind: shop ? 'shop' : stucco ? 'stucco' : 'frame',
          shop: shop ? (side < 0 ? 0 : 6) + (sx < 0 ? 0 : 3) + slot : -1,
          front: side < 0 ? 1 : -1,
        })
      }
      x += shop ? 14 : 14 + r() * 3
      slot++
    }
  }
  return (cached = out)
}

/** 木（歩道のそば・広場・海辺）。r は幹の当たりの半径、palm はヤシ（歩道と海辺）。ほかは広場の大きな木 */
export function trees(): (Circle & { s: number; palm?: boolean; yard?: boolean })[] {
  const r = rand(99)
  const out: (Circle & { s: number; palm?: boolean; yard?: boolean })[] = []
  for (let x = -146; x <= 146; x += 12) {
    if (Math.abs(x) < 28) continue
    out.push({ x: x + (r() - 0.5) * 2, z: ROAD.z - ROAD.half - WALK_W + 0.8, r: 0.3, s: 0.85 + r() * 0.4, palm: true })
    out.push({ x: x + 6 + (r() - 0.5) * 2, z: ROAD.z + ROAD.half + WALK_W - 0.8, r: 0.3, s: 0.85 + r() * 0.4, palm: true })
  }
  // 海辺のヤシ（砂浜のはじに、むれて）
  // （砂丘の陸側のふもと。木道の入口はあける）
  for (let x = -140; x <= 150; x += 9 + r() * 10) {
    const z = BEACH.sand - 1 + r() * 3
    const s = 0.9 + r() * 0.5
    if (WALKOVERS.some((w) => Math.abs(w - x) < 3.5)) continue
    out.push({ x, z, r: 0.3, s, palm: true })
  }
  // 博物館の向かいの広場
  for (const [x, z] of [
    [-20, 30],
    [-12, 40],
    [16, 31],
    [21, 42],
    [-22, 46],
    [8, 46],
  ])
    out.push({ x, z, r: 0.4, s: 1.1 + r() * 0.4 })
  // 木の家の前庭の木（古い町の、木かげの通り）。家の正面の角よりのところ
  for (const h of houses()) {
    if (h.kind !== 'frame' || h.seed < 0.45) continue
    out.push({ x: h.x + (h.seed > 0.7 ? 1 : -1) * h.w * 0.38, z: h.z + h.front * (h.d / 2 + 4.2), r: 0.35, s: 0.75 + h.seed * 0.3, yard: true })
  }
  return out
}

/** 街灯（歩道のふち、24 m おき） */
export const LAMPS: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = []
  for (let x = -144; x <= 144; x += 24) {
    // 博物館の入口と、広場の小道の前には立てない
    if (Math.abs(x) > 8) out.push({ x, z: ROAD.z - ROAD.half - 0.5 })
    if (Math.abs(x + 12) > 8) out.push({ x: x + 12, z: ROAD.z + ROAD.half + 0.5 })
  }
  return out
})()

/** ベンチ（広場） */
export const BENCHES = [
  { x: -8, z: 30, yaw: Math.PI },
  { x: 8, z: 30, yaw: Math.PI },
]

// ---- 当たり ---------------------------------------------------------------------------------

let boxes: Box[] | null = null
/** 当たる箱（家・博物館の壁） */
export function walls(): Box[] {
  if (boxes) return boxes
  const m = MUSEUM
  const t = m.wall
  const r = ORBITER.rail
  const out: Box[] = [
    // 前の壁（入口をあける）
    { x0: m.x0, x1: -m.door / 2, z0: m.z1 - t, z1: m.z1, h: m.top },
    { x0: m.door / 2, x1: m.x1, z0: m.z1 - t, z1: m.z1, h: m.top },
    // 横・後ろ
    { x0: m.x0, x1: m.x0 + t, z0: m.z0, z1: m.z1, h: m.h + 2 },
    { x0: m.x1 - t, x1: m.x1, z0: m.z0, z1: m.z1, h: m.h + 2 },
    { x0: m.x0, x1: m.x1, z0: m.z0, z1: m.z0 + t, h: m.top },
    // 入口の上（カメラが抜けないように）
    { x0: -m.door / 2, x1: m.door / 2, z0: m.z1 - t, z1: m.z1, h: m.top, y0: 5.6 },
    // シャトルのまわりのガラスのさく（低い）
    { x0: r.x0, x1: r.x1, z0: r.z0 - 0.08, z1: r.z0 + 0.08, h: 1.1 },
    { x0: r.x0, x1: r.x1, z0: r.z1 - 0.08, z1: r.z1 + 0.08, h: 1.1 },
    { x0: r.x0 - 0.08, x1: r.x0 + 0.08, z0: r.z0, z1: r.z1, h: 1.1 },
    { x0: r.x1 - 0.08, x1: r.x1 + 0.08, z0: r.z0, z1: r.z1, h: 1.1 },
    // 高い通路の下（カメラだけが当たる。人は床の高さの差で止まる）
    { x0: SKYWALK.x0, x1: SKYWALK.x1, z0: MUSEUM_IN.z0, z1: SKYWALK.rampZ1, h: SKYWALK.y - 0.1, y0: 0 },
  ]
  // 坂の下（4 つに分けて、低いほうの高さで）
  for (let i = 0; i < 4; i++) {
    const za = SKYWALK.rampZ1 + ((SKYWALK.rampZ0 - SKYWALK.rampZ1) * i) / 4
    const zb = SKYWALK.rampZ1 + ((SKYWALK.rampZ0 - SKYWALK.rampZ1) * (i + 1)) / 4
    out.push({ x0: SKYWALK.x0, x1: SKYWALK.x1, z0: za, z1: zb, h: Math.max(0.2, skywalkH(zb) - 0.1), y0: 0 })
  }
  // 昔の天文台の塔：丸い壁を小さな箱で（入口はあける）。人もカメラも当たる
  {
    const t = OLD_TOWER
    const n = 64
    const mid = t.r - t.wall / 2
    const gap = (t.door.half + 0.15) / t.r
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      const p = towerAt(a, mid)
      const hw = 0.32
      if (d < gap) {
        // 入口の上（カメラだけ）
        out.push({ x0: p.x - hw, x1: p.x + hw, z0: p.z - hw, z1: p.z + hw, h: t.h + 0.6, y0: t.door.h })
        continue
      }
      out.push({ x0: p.x - hw, x1: p.x + hw, z0: p.z - hw, z1: p.z + hw, h: t.h + 0.6 })
    }
    const tb = OLD_FURNITURE.table
    out.push({ x0: tb.x - tb.w / 2, x1: tb.x + tb.w / 2, z0: tb.z - tb.d / 2, z1: tb.z + tb.d / 2, h: 0.95 })
    // 四分儀の平らな壁のうしろ（入れない）
    out.push({ x0: t.x - 3, x1: t.x + 3, z0: t.z - t.r, z1: t.z - OLD_PIER.off, h: t.h })
  }
  // 未来のコーナーのうしろの壁（星空の幕）
  out.push({ x0: MUSEUM_IN.x1 - 0.9, x1: MUSEUM_IN.x1, z0: FUTURE.z - FUTURE.depth, z1: FUTURE.z + FUTURE.depth, h: 5 })
  // 天文台のドームの建物
  out.push({ x0: OBS.x - OBS.r * 0.8, x1: OBS.x + OBS.r * 0.8, z0: OBS.z - OBS.r * 0.8, z1: OBS.z + OBS.r * 0.8, h: OBS.h + OBS.r })
  for (const h of houses()) {
    // 木の家は前にポーチ（2.6 m）がある
    const porch = h.kind === 'frame' ? 2.6 : 0
    const z0 = h.z - h.d / 2 - (h.front < 0 ? porch : 0)
    const z1 = h.z + h.d / 2 + (h.front > 0 ? porch : 0)
    out.push({ x0: h.x - h.w / 2, x1: h.x + h.w / 2, z0, z1, h: h.h + 3 })
  }
  // イベントブースの受付の台
  {
    const c = BOOTH.counter
    out.push({ x0: BOOTH.x - c.w / 2, x1: BOOTH.x + c.w / 2, z0: BOOTH.z + c.z - c.d / 2, z1: BOOTH.z + c.z + c.d / 2, h: c.h })
  }
  out.push({ x0: WATER_TOWER.x - 3.6, x1: WATER_TOWER.x + 3.6, z0: WATER_TOWER.z - 3.6, z1: WATER_TOWER.z + 3.6, h: 30 })
  return (boxes = out)
}

let circles: Circle[] | null = null
export function posts(): Circle[] {
  if (circles) return circles
  const out: Circle[] = [...trees()]
  for (const e of [...Object.values(EXHIBIT_AT), ...Object.values(VR_AT)]) if (!e.zone) out.push({ x: e.x, z: e.z, r: e.r })
  for (const h of HUNG) out.push({ ...plaqueAt(h), r: 0.45 })
  // VR ゴーグルの台
  for (const id of GOGGLE_STANDS) out.push({ ...goggleStandAt(id), r: 0.28 })
  // 入口のひさしの柱
  for (const c of CANOPY_POSTS) out.push({ ...c, r: 0.2 })
  // 広場の旗の柱
  for (const x of [-22, -13, 13, 22]) out.push({ x, z: MUSEUM.z1 + 9, r: 0.15 })
  out.push({ x: GUIDE.x, z: GUIDE.z, r: 0.35 })
  // イベントブース：テントの柱と、掲示板の脚
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push({ x: BOOTH.x + (sx * BOOTH.w) / 2, z: BOOTH.z + (sz * BOOTH.d) / 2, r: 0.1 })
  for (const dx of [-0.6, 0.6]) out.push({ x: BOOTH.x + BOOTH.board.x + dx, z: BOOTH.z + BOOTH.board.z, r: 0.12 })
  for (const b of BENCHES) out.push({ x: b.x, z: b.z, r: 0.9 })
  for (const l of LAMPS) out.push({ x: l.x, z: l.z, r: 0.14 })
  // 花だん（博物館の前）
  for (const bx of [-17, -9, 9, 17]) for (const dx of [-1.6, 0, 1.6]) out.push({ x: bx + dx, z: 4, r: 1.25 })
  for (const k of ROCKETS) out.push({ x: k.x, z: k.z, r: k.r * 0.62 })
  for (let i = 0; i < 3; i++) out.push({ ...caseSpot(i), r: 0.75 })
  out.push({ x: OBS.x, z: OBS.z, r: OBS.r + 0.3 })
  for (const k of ['scope', 'globe', 'armillary'] as const) out.push(OLD_FURNITURE[k])
  // 本棚（壁ぞいの 2 つの丸い当たり）
  for (const d of [-0.9, 0.9]) {
    const a = OLD_FURNITURE.shelfA
    const p = towerAt(a, OLD_TOWER.r - OLD_TOWER.wall - 0.55)
    out.push({ x: p.x + Math.cos(a) * d, z: p.z - Math.sin(a) * d, r: 0.55 })
  }
  // 天文台の庭：花だん（縁にそって丸い当たりを並べる）、鉢、ベンチ、灯り
  {
    for (const b of OLD_GARDEN.beds) {
      const mid = (b.r0 + b.r1) / 2
      const rr = (b.r1 - b.r0) / 2
      // はしの丸が花だんの外（道）にはみ出さないように、はしから半径ぶん内側に
      const e = (rr * 0.85) / mid
      const n = Math.max(1, Math.ceil(((b.a1 - b.a0 - 2 * e) * mid) / (rr * 0.9)))
      for (let i = 0; i <= n; i++) {
        const p = towerAt(b.a0 + e + ((b.a1 - b.a0 - 2 * e) * i) / n, mid)
        out.push({ ...p, r: rr })
      }
    }
    for (const p of GARDEN_POTS) out.push({ x: p.x, z: p.z, r: 0.42 })
    for (const b of GARDEN_BENCHES) for (const d of [-0.5, 0.5]) out.push({ x: b.x + Math.cos(b.yaw) * d, z: b.z - Math.sin(b.yaw) * d, r: 0.5 })
    for (const b of GARDEN_BOLLARDS) out.push({ ...b, r: 0.12 })
  }
  for (const k of FUTURE_SHIPS) out.push({ x: k.x, z: k.z, r: PED_R })
  out.push({ x: WELCOME.x, z: WELCOME.z, r: 1.6 })
  out.push({ x: SCOPE.x, z: SCOPE.z, r: SCOPE.r })
  out.push({ x: ASTRO.x, z: ASTRO.z, r: 0.35 })
  for (const g of LIFEGUARDS) out.push({ x: g.x, z: g.z, r: 1.7 })
  out.push({ x: TERRACE.x - 7.4, z: TERRACE.z + 3.4, r: 0.2 })
  return (circles = out)
}

/**
 * その場所の床の高さ（m）。人はここに立つ（junji 2026-11-30：足が地面にめりこむ）。
 * 床の板は地面より少し上に描いてある（重なりのちらつきを防ぐため）ので、その上面に合わせる。少し余分に上げて、歩くときのかかとが沈まないように
 */
export function groundAt(x: number, z: number) {
  const SOLE = 0.012
  if (insideMuseum(x, z)) {
    if (onSkywalkStrip(x, z)) return 0.1 + skywalkH(z) + SOLE
    if (onFutureDais(x, z)) return 0.1 + FUTURE.h + SOLE
    return 0.1 + SOLE
  }
  if (Math.hypot(x - TERRACE.x, z - TERRACE.z) < TERRACE.r) return 0.12 + SOLE
  // 歩道・広場・庭の石だたみ・小道・板の道（どれも 3〜6 cm）
  const walk = Math.abs(z - ROAD.z) > ROAD.half && Math.abs(z - ROAD.z) < ROAD.half + WALK_W
  // ロケットの石の台の上（台の中へ足がしずまないように）
  if (inGarden(x, z)) for (const k of ROCKETS) if (Math.hypot(x - k.x, z - k.z) < k.r) return PLINTH + SOLE
  if (walk || inGarden(x, z) || (x > LANE.x0 && x < LANE.x1 && z > LANE.z0 && z < LANE.z1)) return 0.045 + SOLE
  if (Math.abs(x) < 32 && z > MUSEUM.z1 && z < 56) return 0.06 + SOLE
  if (x > ROAD.x1 - 6 && Math.abs(z - ROAD.z) < 4.5) return 0.045 + SOLE
  if (Math.abs(z - ROAD.z) <= ROAD.half) return 0.03 + SOLE
  if (z > BEACH.sand) {
    const w = walkoverH(x, z)
    if (w !== null) return w + SOLE
    return 0.03 + duneH(x, z) + SOLE
  }
  // 芝生
  return SOLE
}

/** 人（半径 rad）を、箱・柱・範囲の外へ押し出す */
export function pushOut(p: { x: number; z: number }, rad: number) {
  for (const b of walls()) {
    if (b.y0 !== undefined) continue
    if (p.x < b.x0 - rad || p.x > b.x1 + rad || p.z < b.z0 - rad || p.z > b.z1 + rad) continue
    const cx = Math.max(b.x0, Math.min(b.x1, p.x))
    const cz = Math.max(b.z0, Math.min(b.z1, p.z))
    let dx = p.x - cx
    let dz = p.z - cz
    let d = Math.hypot(dx, dz)
    if (d < 1e-6) {
      // 箱の中：いちばん近い辺から外へ
      const opts = [
        [p.x - b.x0, -1, 0],
        [b.x1 - p.x, 1, 0],
        [p.z - b.z0, 0, -1],
        [b.z1 - p.z, 0, 1],
      ].sort((a, c) => a[0] - c[0])[0]
      dx = opts[1]
      dz = opts[2]
      d = 0
      p.x += dx * (opts[0] + rad)
      p.z += dz * (opts[0] + rad)
      continue
    }
    if (d < rad) {
      p.x = cx + (dx / d) * rad
      p.z = cz + (dz / d) * rad
    }
  }
  for (const c of posts()) {
    const dx = p.x - c.x
    const dz = p.z - c.z
    const d = Math.hypot(dx, dz)
    const R = c.r + rad
    if (d < R && d > 1e-6) {
      p.x = c.x + (dx / d) * R
      p.z = c.z + (dz / d) * R
    }
  }
  p.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, p.x))
  p.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, p.z))
}

/** カメラの点が壁の中か（高さも見る） */
export function solidAt(x: number, y: number, z: number) {
  for (const b of walls()) {
    const y0 = b.y0 ?? 0
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > y0 && y < b.h) return true
  }
  // 博物館の屋根（アーチ）
  if (x > MUSEUM.x0 && x < MUSEUM.x1 && z > MUSEUM.z0 && z < MUSEUM.z1) {
    const a = archY(x)
    if (y > a - 0.4 && y < a + 2) return true
  }
  return false
}

/** 町の人が歩く道（歩道を行ったり来たり） */
export const STROLLS = [
  { z: ROAD.z - ROAD.half - 1.6, x0: -120, x1: -30 },
  { z: ROAD.z + ROAD.half + 1.6, x0: 30, x1: 130 },
  { z: ROAD.z - ROAD.half - 2.6, x0: 34, x1: 110 },
  { z: ROAD.z + ROAD.half + 2.4, x0: -110, x1: -32 },
  { z: ROAD.z - ROAD.half - 1.4, x0: -26, x1: 26 },
]

/** ミニロケットのかくし場所（段階 5）：ラリーで通る道のそば。物のかげに置く */
export const FIND_AT: Record<'bench' | 'booth' | 'hall' | 'rover' | 'planets' | 'future', { x: number; z: number }> = {
  // 広場のベンチのわき
  bench: { x: 9.5, z: 30.2 },
  // イベントブースの掲示板のうしろ
  booth: { x: 13.0, z: -5.2 },
  // 博物館の入口を入ってすぐ、右のすみ
  hall: { x: 7.0, z: -9.8 },
  // 探査車の VR コーナーの台のわき
  rover: { x: 27.6, z: -41.8 },
  // 太陽系の部屋の台のうしろ
  planets: { x: -21.0, z: -29.0 },
  // 未来のコーナーの手前のすみ
  future: { x: 18.5, z: -62.0 },
}
