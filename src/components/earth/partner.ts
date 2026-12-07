// 相棒（junji 2026-12-05、段階 2）：選ばなかったほうの主人公（カイ／ミア）が、いっしょに宇宙VRラリーに出る。
// 段階 2 は「決まった場所」で待つ：はじめは主人公のとなり → 受付のブースへ走っていく → 次の VR の前 → ぜんぶ解けたらブース。
// （段階 4 で、うしろをついて歩くようにする）。ブラウザに頼らない計算だけ（テストできるように分けた）
import { CHEST_SPOTS, rallyStep, type RallyAnswers } from '../../state/earthRally'
import type { Stamps, VrDone } from '../../state/earthTown'
import { BOOTH, FUTURE_SHIPS, START, goalAt, LAUNCH_PAD, posts, spotOf } from './townLayout'

export type Spot = { x: number; z: number; yaw: number }

/** 発射台の向き（通りの端から）。冒頭の場面で 2 人が見る */
const dx = LAUNCH_PAD.x - START.street.x
const dz = LAUNCH_PAD.z - START.street.z
const dl = Math.hypot(dx, dz)
export const TO_PAD = { x: dx / dl, z: dz / dl }
/** 発射台を向く yaw（体の向きの決め方は、主人公と同じ：atan2(-x, -z)） */
export const PAD_YAW = Math.atan2(-TO_PAD.x, -TO_PAD.z)
/** 発射台を見て右の向き */
const RIGHT = { x: -TO_PAD.z, z: TO_PAD.x }

/** 冒頭の場面：主人公は通りの端、相棒はその右どなり。カメラは 2 人の前（発射台のほう）から 2 人を見る */
export const INTRO = {
  me: { x: START.street.x, z: START.street.z, yaw: PAD_YAW },
  partner: { x: START.street.x + RIGHT.x * 1.05, z: START.street.z + RIGHT.z * 1.05, yaw: PAD_YAW },
  /** 2 人を前から見るカメラ（2 人のまん中から、発射台のほうへ 3.4 m） */
  cam: { x: START.street.x + RIGHT.x * 0.52 + TO_PAD.x * 3.4, y: 1.3, z: START.street.z + RIGHT.z * 0.52 + TO_PAD.z * 3.4 },
  mid: { x: START.street.x + RIGHT.x * 0.52, y: 1.02, z: START.street.z + RIGHT.z * 0.52 },
}

/** 表彰式（段階 3c）：受付の台の前に 2 人ならんでリナのほうを向く（yaw 0 = -z）。
 *  カメラ wide：右ななめ前から、リナと 2 人。kids：台の内がわ（リナの右うしろ）から、2 人の顔とメダル */
export const CERE = {
  me: { x: BOOTH.x - 0.5, z: BOOTH.z + 1.75, yaw: 0 },
  partner: { x: BOOTH.x + 0.5, z: BOOTH.z + 1.75, yaw: 0 },
  // 横から：ブースの右の柱のあいだを通して、リナ（左）と 2 人（右）
  wide: { cam: { x: BOOTH.x + 4.8, y: 1.55, z: BOOTH.z + 0.25 }, at: { x: BOOTH.x - 0.2, y: 1.1, z: BOOTH.z + 0.6 } },
  kids: { cam: { x: BOOTH.x + 1.15, y: 1.5, z: BOOTH.z - 0.55 }, at: { x: BOOTH.x, y: 1.0, z: BOOTH.z + 1.75 } },
}

/** 受付のブースで待つ所（台の左前。受付に来た主人公のとなり） */
export const BOOTH_WAIT: Spot = { x: BOOTH.x - 1.5, z: BOOTH.z + 2.7, yaw: 0 }
/** 冒頭のあと、ブースへ走る道（広場の花だんのあいだを通る） */
export const TO_BOOTH: { x: number; z: number }[] = [
  { x: INTRO.partner.x + 0.6, z: INTRO.partner.z - 3 },
  { x: 12.9, z: 9 },
  { x: BOOTH_WAIT.x, z: BOOTH_WAIT.z },
]

/** 立つ所が、展示の台・柱・木などの丸い当たりの中なら、外へ押し出す（相棒の体の半径 0.35 m ぶん離す） */
export function clearSpot(p: Spot): Spot {
  let { x, z } = p
  for (let n = 0; n < 6; n++) {
    let moved = false
    for (const c of posts()) {
      const d = Math.hypot(x - c.x, z - c.z)
      const need = c.r + 0.35
      if (d >= need) continue
      const ux = d > 1e-4 ? (x - c.x) / d : 1
      const uz = d > 1e-4 ? (z - c.z) / d : 0
      x = c.x + ux * need
      z = c.z + uz * need
      moved = true
    }
    if (!moved) break
  }
  return { x, z, yaw: p.yaw }
}

type PartnerState = { passport: boolean; stamps: Stamps; vr: VrDone; chest: number; key: boolean; chart: boolean; voyage: boolean; rally: RallyAnswers; rallyDone: number; intro: number; introPending: boolean }

/** 相棒がいる所。key が変わったら移る（冒頭 → ブースは走る、ほかは見えないうちに） */
export function partnerSpot(s: PartnerState): { key: string; spot: Spot } {
  if (s.intro || s.introPending) return { key: 'intro', spot: INTRO.partner }
  if (!s.passport) return { key: 'booth', spot: BOOTH_WAIT }
  const step = rallyStep(s)
  if (step?.kind === 'play') {
    // 次の VR の前で待つ：行き先の印の右どなり（ゴーグルの台は左）、展示のほうを向く。
    // 展示の台の上や中に入らないよう、展示から見て横へずらす（junji 2026-12-08：月面のジオラマに足がうまっていた）
    const id = step.id === 'voyage' ? 'future' : step.id
    const g = goalAt(id)
    const c = id === 'future' ? FUTURE_SHIPS[0] : spotOf(id)
    const l = Math.hypot(c.x - g.x, c.z - g.z) || 1
    const v = { x: (c.x - g.x) / l, z: (c.z - g.z) / l }
    return { key: `play:${step.id}`, spot: clearSpot({ x: g.x - v.z * 1.3 - v.x * 0.3, z: g.z + v.x * 1.3 - v.z * 0.3, yaw: Math.atan2(-v.x, -v.z) }) }
  }
  // 宝箱・星図：その前で待つ
  if (step?.kind === 'chest' || step?.kind === 'chart') {
    const g = goalAt(step.kind === 'chart' ? 'chart' : `chest-${CHEST_SPOTS[Math.max(0, s.chest)]}`)
    return { key: `${step.kind}:${s.chest}`, spot: clearSpot({ x: g.x + 1.4, z: g.z + 0.6, yaw: 0 }) }
  }
  if (step?.kind === 'answer') return { key: `answer:${step.id}`, spot: { x: NaN, z: NaN, yaw: 0 } }
  return { key: 'booth', spot: BOOTH_WAIT }
}
