// 地球の町の行き先の案内。宇宙VRラリー（段階 1）の順に案内する。ブラウザに頼らない計算だけ（テストできるように earthTown.ts から分けた）
import type { SkyFound, Stamps, TripId, VrDone } from './earthTown'
import { CHEST_SPOTS, rallyStep, type ChestSpot, type RallyAnswers } from './earthRally'

const SKY_N = 3
const skyCount = (sky: SkyFound) => Object.values(sky).filter(Boolean).length

/** いまの行き先。
 *  はじめは入口のイベントブース（受付のリナ：ラリーカードをもらう）→ 次の VR 体験 → 問いに答えるあいだは印なし →
 *  ぜんぶ答えたら、またブースへ（表彰式）。クリアしたあとは星さがし。なければ null */
export type EarthGoal = 'garden' | 'guide' | 'case' | 'observatory' | 'future' | TripId | `chest-${ChestSpot}` | 'chart'
type GoalState = { goal: 'garden' | null; passport: boolean; stamps: Stamps; vr: VrDone; sky: SkyFound; voyage: boolean; rally: RallyAnswers; rallyDone: number; chest: number; key: boolean; chart: boolean }
export function earthGoal(s: GoalState): EarthGoal | null {
  if (s.goal === 'garden') return 'garden'
  if (!s.passport) return 'guide'
  const step = rallyStep(s)
  if (step?.kind === 'play') return step.id === 'voyage' ? 'future' : step.id
  if (step?.kind === 'chest') return `chest-${CHEST_SPOTS[Math.max(0, s.chest)]}`
  if (step?.kind === 'chart') return 'chart'
  if (step?.kind === 'finish') return 'guide'
  if (step?.kind === 'answer') return null
  return skyCount(s.sky) < SKY_N ? 'observatory' : null
}
