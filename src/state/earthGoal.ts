// 地球の町の行き先の案内と、今日の冒険（5 つ）。ブラウザに頼らない計算だけ（テストできるように earthTown.ts から分けた）
import type { ExhibitId, SkyFound, Stamps } from './earthTown'

const EXHIBITS: ExhibitId[] = ['apollo17', 'shuttle', 'iss']
const SKY_N = 3
const stampCount = (stamps: Stamps) => EXHIBITS.filter((id) => stamps[id]).length
const skyCount = (sky: SkyFound) => Object.values(sky).filter(Boolean).length

/** いまの行き先。今日の冒険の順（庭 → 手帳 → 旅を 1 つ → 星を 1 つ → 自分の船で宇宙へ）に案内し、
 *  ぜんぶすんだら、残りのスタンプと星さがしへ。なければ null。
 *  （外にいて、まだ星を見ていなければ、旅より先に天文台を案内する。近いほうから） */
export type EarthGoal = 'garden' | 'guide' | 'case' | 'observatory' | 'future' | ExhibitId
type GoalState = { goal: 'garden' | null; passport: boolean; stamps: Stamps; caseSeen: number; garden: boolean; inside: boolean; sky: SkyFound; voyage: boolean }
export function earthGoal(s: GoalState): EarthGoal | null {
  if (s.goal === 'garden') return 'garden'
  // 庭をまだ見ていなくても、博物館に入ったら中の案内をする
  if (!s.garden && !s.inside && !s.passport) return null
  if (!s.passport) return 'guide'
  if (stampCount(s.stamps) > s.caseSeen) return 'case'
  const nextEx = EXHIBITS.find((id) => !s.stamps[id]) ?? null
  const stars = skyCount(s.sky)
  if (stampCount(s.stamps) === 0 && !(stars === 0 && !s.inside)) return nextEx
  if (stars === 0) return 'observatory'
  if (!s.voyage) return 'future'
  // 外に出たら天文台へ（中にいるあいだは展示へ）
  if (!s.inside && stars < SKY_N) return 'observatory'
  return nextEx ?? (stars < SKY_N ? 'observatory' : null)
}

/** 今日の冒険（5 つ）：どれがすんだか */
export const QUESTS = ['garden', 'passport', 'trip', 'star', 'voyage'] as const
export type QuestId = (typeof QUESTS)[number]
export function questDone(s: Pick<GoalState, 'garden' | 'passport' | 'stamps' | 'sky' | 'voyage'>): Record<QuestId, boolean> {
  return { garden: s.garden, passport: s.passport, trip: stampCount(s.stamps) > 0, star: skyCount(s.sky) > 0, voyage: s.voyage }
}
