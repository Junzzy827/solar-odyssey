import { describe, expect, it, vi } from 'vitest'
import station from '../../../../public/models/iss/station.json'
import { createSaveStore, saveSlot, type KeyValueStorage } from '../../../state/save'
import { ISS_RECORD_FRESH, migrateIss, type IssRecord } from '../../../state/saves/iss'
import { issJa } from '../../../i18n/iss.ja'
import { issEn } from '../../../i18n/iss.en'
import { ACTIVITIES, activityKey } from './activities'
import { EMPTY_BAGS, FOODS, GORILLA, ITEMS, SECRETS, SOUVENIRS } from './items'
import { addItem, COUNTS_FOR, endDay, markDone, PLAN, PLAN_ROOM, resetDay, sleepReady, startVisit } from './plan'

// 段階 3（今日の予定・遊び・集める物）の決まりを、画面や 3D なしで確かめる
// （記録の名前の文言は画面の言葉の表から読むので、テストでは表を読まない）
vi.mock('../../../i18n', () => ({ ui: () => ({ iss: { saveLabel: 'ISS' } }) }))

const fresh = (): IssRecord => ({ ...ISS_RECORD_FRESH, visited: [], done: [], items: [], today: [], best: {} })

function memory(init: Record<string, string> = {}): KeyValueStorage {
  const map = new Map(Object.entries(init))
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size
    },
  }
}

describe('ISS save (v1 → v2)', () => {
  it('段階 2 の記録（行った部屋とスタンプ）はそのまま、新しいところは空で始まる', () => {
    const r = migrateIss({ v: 1, visited: ['us_lab', 'node2', 'us_lab'], done: ['us_lab:water'] })!
    expect(r).toEqual({ v: 2, visited: ['us_lab', 'node2'], done: ['us_lab:water'], items: [], today: [], dayOver: false, days: 0, best: {} })
  })

  it('こわれた値は捨てる', () => {
    expect(migrateIss(null)).toBeNull()
    expect(migrateIss('x')).toBeNull()
    const r = migrateIss({ v: 2, visited: 'no', items: ['pen', 3, 'pen'], days: -4.5, best: { trial: 41.2, bad: 'x', nan: Number.NaN }, dayOver: 'yes' })!
    expect(r.visited).toEqual([])
    expect(r.items).toEqual(['pen'])
    expect(r.days).toBe(0)
    expect(r.best).toEqual({ trial: 41.2 })
    expect(r.dayOver).toBe(false)
  })

  it('セーブの入れ物を通しても、版 1 が版 2 になって読める', () => {
    const store = createSaveStore(memory())
    store.set('iss', JSON.stringify({ v: 1, visited: ['node1'], done: ['us_lab:bike'] }))
    const slot = saveSlot<IssRecord>('iss', ISS_RECORD_FRESH, migrateIss, store)
    const r = slot.load()
    expect(r.v).toBe(2)
    expect(r.done).toEqual(['us_lab:bike'])
    slot.save(addItem(r, 'pen'))
    expect(slot.load().items).toEqual(['pen'])
  })
})

describe('今日の予定', () => {
  it('やったことでカードがすみ、同じことをもう一度しても変わらない', () => {
    const a = markDone(fresh(), 'node1:eat')
    expect(a.today).toEqual(['eat'])
    expect(a.done).toEqual(['node1:eat'])
    expect(markDone(a, 'node1:eat')).toBe(a)
  })

  it('デスティニーの水の玉は「実験」、自転車は「運動」の代わり', () => {
    let r = markDone(fresh(), 'us_lab:water')
    r = markDone(r, 'us_lab:bike')
    expect(r.today.sort()).toEqual(['exercise', 'experiment'])
    // 代わりのあとで本物をしても、カードは 1 つ
    r = markDone(r, 'columbus:lettuce')
    expect(r.today.filter((c) => c === 'experiment')).toHaveLength(1)
    expect(r.done).toContain('columbus:lettuce')
  })

  it('カードのないこと（歯みがき）はスタンプだけ', () => {
    const r = markDone(fresh(), 'node3:teeth')
    expect(r.today).toEqual([])
    expect(r.done).toEqual(['node3:teeth'])
  })

  it('順番は自由。はじめの 4 つで「ねる」が光る', () => {
    let r = fresh()
    for (const k of ['cupola:earth', 'node3:treadmill', 'node1:eat']) r = markDone(r, k)
    expect(sleepReady(r.today)).toBe(false)
    r = markDone(r, 'columbus:lettuce')
    expect(sleepReady(r.today)).toBe(true)
  })

  it('ねると 1 日が終わり、次に来たときは新しい 1 日。スタンプと集めた物は残る', () => {
    let r = addItem(markDone(fresh(), 'node1:eat'), 'tortilla')
    r = endDay(r)
    expect(r.dayOver).toBe(true)
    expect(r.days).toBe(1)
    expect(r.today).toContain('sleep')
    const next = startVisit(r)
    expect(next.today).toEqual([])
    expect(next.dayOver).toBe(false)
    expect(next.done).toContain('node1:eat')
    expect(next.items).toEqual(['tortilla'])
    // 終わっていない日は、そのまま続く
    const mid = markDone(fresh(), 'node1:eat')
    expect(startVisit(mid)).toBe(mid)
    expect(resetDay(mid).today).toEqual([])
  })

  it('どのカードにも、すませる方法と行き先の部屋がある', () => {
    for (const c of PLAN) {
      expect(Object.values(COUNTS_FOR)).toContain(c)
      expect(station.modules.map((m) => m.id)).toContain(PLAN_ROOM[c])
    }
  })
})

describe('遊びの表', () => {
  const anchors = (station as unknown as { anchors: Record<string, { module: string; min: number[]; max: number[]; center: number[] }> }).anchors

  it('どの遊びの場所も station.json にあり、部屋が合っている', () => {
    for (const a of ACTIVITIES) {
      const an = anchors[a.anchor]
      expect(an, a.id).toBeTruthy()
      expect(an.module, a.id).toBe(a.module)
      const m = station.modules.find((x) => x.id === a.module)!
      for (let i = 0; i < 3; i++) {
        expect(an.center[i]).toBeGreaterThanOrEqual(m.bboxMin[i] - 0.05)
        expect(an.center[i]).toBeLessThanOrEqual(m.bboxMax[i] + 0.05)
      }
    }
  })

  it('カードのある遊びは、そのカードをすませる', () => {
    for (const a of ACTIVITIES) if (a.card) expect(COUNTS_FOR[activityKey(a)], a.id).toBe(a.card)
  })

  it('どの遊びにも、日本語と英語の名前・段・ボタン・事実のカード（3 行まで）がある', () => {
    for (const a of ACTIVITIES) {
      for (const t of [issJa, issEn]) {
        const s = (t.act as Record<string, { name: string; steps: Record<string, string>; buttons: Record<string, string>; facts: Record<string, string[]> }>)[a.id]
        expect(s, a.id).toBeTruthy()
        expect(s.name.length).toBeGreaterThan(0)
        for (const lines of Object.values(s.facts)) expect(lines.length).toBeLessThanOrEqual(3)
      }
      expect(Object.keys((issEn.act as Record<string, { steps: object }>)[a.id].steps).sort()).toEqual(Object.keys((issJa.act as Record<string, { steps: object }>)[a.id].steps).sort())
    }
  })
})

describe('集める物', () => {
  const ids = ITEMS.map((i) => i.id)

  it('宇宙食とおみやげが 12 ずつ、id はかぶらない', () => {
    expect(FOODS).toHaveLength(12)
    expect(SOUVENIRS).toHaveLength(12)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('どの物にも、日本語と英語の名前とカード（2 行）がある。言葉の表に余りもない', () => {
    for (const t of [issJa, issEn]) {
      const items = t.items as Record<string, { name: string; lines: string[] }>
      expect(Object.keys(items).sort()).toEqual([...ids].sort())
      for (const id of ids) {
        const it = items[id]
        expect(it.name.length, id).toBeGreaterThan(0)
        expect(it.lines.length, id).toBeLessThanOrEqual(2)
      }
    }
  })

  it('もらう物は、ある遊びから。置く物は、その部屋の箱の中', () => {
    const acts = ACTIVITIES.map((a) => a.id as string)
    for (const it of ITEMS) {
      const m = station.modules.find((x) => x.id === it.module)
      expect(m, it.id).toBeTruthy()
      if (it.how === 'reward') {
        expect(acts, it.id).toContain(it.from)
        continue
      }
      expect(it.at, it.id).toBeTruthy()
      for (let i = 0; i < 3; i++) {
        expect(it.at![i], it.id).toBeGreaterThan(m!.bboxMin[i])
        expect(it.at![i], it.id).toBeLessThan(m!.bboxMax[i])
      }
    }
  })

  it('どの部屋にも 1 つは置いてあり、袋は 1 つに 1 つまで', () => {
    const placed = new Set(ITEMS.filter((i) => i.how !== 'reward').map((i) => i.module))
    for (const m of station.modules) expect(placed, m.id).toContain(m.id)
    const bags = ITEMS.filter((i) => i.how === 'bag').map((i) => i.bag)
    expect(new Set(bags).size).toBe(bags.length)
    for (const b of EMPTY_BAGS) expect(bags).not.toContain(b.id)
  })

  it('ひみつのゴリラは 1 つだけ。本の数（宇宙食・おみやげ）には入らず、袋の id はほかとかぶらない', () => {
    expect(SECRETS.map((i) => i.id)).toEqual(['gorilla'])
    expect([...FOODS, ...SOUVENIRS]).not.toContain(GORILLA)
    const bags = [...ITEMS.map((i) => i.bag), ...EMPTY_BAGS.map((b) => b.id)].filter(Boolean)
    expect(bags.filter((b) => b === GORILLA.bag)).toHaveLength(1)
  })
})
