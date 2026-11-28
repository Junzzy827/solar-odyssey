import { registerSave, saveSlot } from '../save'
import { ui } from '../../i18n'

// 宇宙ステーションの一日（state/iss.ts）の記録。あとで「宇宙飛行士の手帳」が読めるように、名前の一覧で持つ。
// - visited：行ったモジュール
// - done：やったこと（'us_lab:water'・'node1:eat' のように「モジュール:こと」。スタンプとして、ずっと残る）
// - items：集めた宇宙食とおみやげ（components/iss/day/items.ts の id。ずっと残る）
// - today：今日の予定のうち、すんだカード（'eat' など。ねると 1 日が終わり、次に来たときに空にもどる）
// - dayOver：ねて 1 日が終わった（次に来たときに、新しい 1 日にする）
// - days：すごした日の数
// - best：記録（タイムトライアルの秒など）
// 段階 2 までの版 1（visited と done だけ）は、読むときに版 2 の形に直す（行った部屋とスタンプはそのまま）
export type IssRecord = {
  v: 2
  visited: string[]
  done: string[]
  items: string[]
  today: string[]
  dayOver: boolean
  days: number
  best: Record<string, number>
}

export const ISS_RECORD_FRESH: IssRecord = { v: 2, visited: [], done: [], items: [], today: [], dayOver: false, days: 0, best: {} }

const strings = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [])

/** 読んだ記録（どの版でも）を今の版の形に。記録でなければ null */
export function migrateIss(v: unknown): IssRecord | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Partial<Record<keyof IssRecord, unknown>>
  const best: Record<string, number> = {}
  if (r.best && typeof r.best === 'object' && !Array.isArray(r.best)) {
    for (const [k, x] of Object.entries(r.best as Record<string, unknown>)) if (typeof x === 'number' && Number.isFinite(x)) best[k] = x
  }
  return {
    v: 2,
    visited: strings(r.visited),
    done: strings(r.done),
    items: strings(r.items),
    today: strings(r.today),
    dayOver: r.dayOver === true,
    days: typeof r.days === 'number' && Number.isFinite(r.days) ? Math.max(0, Math.floor(r.days)) : 0,
    best,
  }
}

export const issSlot = saveSlot<IssRecord>('iss', ISS_RECORD_FRESH, migrateIss)

registerSave({ name: 'iss', label: () => ui().iss.saveLabel })
