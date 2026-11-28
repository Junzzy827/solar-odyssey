import { issSlot } from '../../../state/saves/iss'
import { recordDone, useIss } from '../../../state/iss'
import { addItem, endDay, resetDay as resetPlan } from './plan'
import { itemById } from './items'
import { playIssSound } from '../issAudio'

// 記録を書く小さな動き（集めた物・1 日の終わり・やり直し）。画面と 3D の両方から呼ぶ

let gotN = 0

/** 物をもらう：記録に足し、本へとんでいく絵を出す（x, y は画面の 0〜1。省くと画面のまん中から） */
export function giveItem(id: string, x = 0.5, y = 0.5) {
  if (!itemById(id)) return false
  const rec = issSlot.load()
  const next = addItem(rec, id)
  if (next === rec) return false
  issSlot.save(next)
  useIss.setState({ items: next.items, got: { id, x, y, n: ++gotN } })
  playIssSound('ding')
  return true
}

/** 遊びがすんだ（スタンプと予定のカード） */
export const finishDone = (key: string) => recordDone(key)

/** ねて起きた：1 日が終わる。まとめを出す */
export function finishDay() {
  const rec = endDay(issSlot.load())
  issSlot.save(rec)
  useIss.setState({ today: rec.today, wrap: true, guide: null })
}

/** 今日の予定を最初から（__sv.iss.resetDay） */
export function resetDay() {
  const rec = resetPlan(issSlot.load())
  issSlot.save(rec)
  useIss.setState({ today: rec.today, wrap: false, guide: null })
}

/** 集めた物の一覧（__sv.iss.collection） */
export const collection = () => issSlot.load().items
