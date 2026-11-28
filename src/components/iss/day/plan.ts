import type { IssRecord } from '../../../state/saves/iss'

// 「今日の予定」の決まり（画面や 3D を読まない。テストできるように）。
// 5 まいのカード（ごはん・実験・運動・地球を見る・ねる）。順番は自由。はじめの 4 つがすむと「ねる」が光る。
// ねると 1 日が終わる（まとめを出す）。次に来たときは新しい 1 日（今日のカードは空）。スタンプ（done）と集めた物はずっと残る。

export type PlanCard = 'eat' | 'experiment' | 'exercise' | 'earth' | 'sleep'
export const PLAN: PlanCard[] = ['eat', 'experiment', 'exercise', 'earth', 'sleep']
/** カードの遊びがある部屋（ヒントの矢印の行き先） */
export const PLAN_ROOM: Record<PlanCard, string> = { eat: 'node1', experiment: 'columbus', exercise: 'node3', earth: 'cupola', sleep: 'node2' }

/**
 * やったこと（done の「モジュール:こと」）→ どのカードがすむか。
 * デスティニーの水の玉は「実験」、自転車こぎは「運動」の代わりにもなる（段階 1 の遊びもそのまま生きる）
 */
export const COUNTS_FOR: Record<string, PlanCard> = {
  'node1:eat': 'eat',
  'columbus:lettuce': 'experiment',
  'us_lab:water': 'experiment',
  'node3:treadmill': 'exercise',
  'us_lab:bike': 'exercise',
  'cupola:earth': 'earth',
  'node2:sleep': 'sleep',
}

/** 来たとき：前の日にねて終わっていたら、新しい 1 日にする */
export function startVisit(rec: IssRecord): IssRecord {
  return rec.dayOver ? { ...rec, today: [], dayOver: false } : rec
}

/** 何かをやった（'node1:eat' など）：スタンプと、今日のカードを付ける。変わらなければ同じものを返す */
export function markDone(rec: IssRecord, key: string): IssRecord {
  const card = COUNTS_FOR[key]
  const done = rec.done.includes(key) ? rec.done : [...rec.done, key]
  const today = card && !rec.today.includes(card) ? [...rec.today, card] : rec.today
  return done === rec.done && today === rec.today ? rec : { ...rec, done, today }
}

/** はじめの 4 つ（ねる 以外）がすんだ：「ねる」が光る */
export const sleepReady = (today: readonly string[]) => PLAN.slice(0, 4).every((c) => today.includes(c))

/** ねた：1 日が終わる（日の数を 1 つ増やす。今日のカードは、まとめを見せるために残しておく） */
export function endDay(rec: IssRecord): IssRecord {
  const done = markDone(rec, 'node2:sleep')
  return { ...done, dayOver: true, days: rec.days + 1 }
}

/** 今日の予定を最初から（__sv.iss.resetDay） */
export const resetDay = (rec: IssRecord): IssRecord => ({ ...rec, today: [], dayOver: false })

/** 物を集めた（集めた物の一覧に足す） */
export function addItem(rec: IssRecord, id: string): IssRecord {
  return rec.items.includes(id) ? rec : { ...rec, items: [...rec.items, id] }
}
