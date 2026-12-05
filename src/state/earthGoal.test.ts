import { describe, expect, it } from 'vitest'
import { earthGoal, questDone } from './earthGoal'

const base = { goal: null, passport: false, stamps: {}, caseSeen: 0, garden: false, inside: false, sky: {}, voyage: false }

describe('今日の冒険の案内', () => {
  it('庭 → 手帳 → 旅 → 星 → 自分の船 の順', () => {
    expect(earthGoal({ ...base, goal: 'garden' })).toBe('garden')
    expect(earthGoal({ ...base, garden: true })).toBe('guide')
    expect(earthGoal({ ...base, garden: true, passport: true, inside: true })).toBe('apollo17')
    const tripped = { ...base, garden: true, passport: true, inside: true, stamps: { apollo17: 1 }, caseSeen: 1 }
    expect(earthGoal(tripped)).toBe('observatory')
    expect(earthGoal({ ...tripped, sky: { moon: true as const } })).toBe('future')
    expect(earthGoal({ ...tripped, sky: { moon: true as const }, voyage: true })).toBe('shuttle')
  })
  it('外にいて星をまだ見ていなければ、旅より先に天文台', () => {
    expect(earthGoal({ ...base, garden: true, passport: true, inside: false })).toBe('observatory')
  })
  it('新しい持ち帰り品があれば、展示ケースが先', () => {
    expect(earthGoal({ ...base, garden: true, passport: true, inside: true, stamps: { iss: 1 }, caseSeen: 0 })).toBe('case')
  })
  it('すんだ冒険の数', () => {
    const d = questDone({ garden: true, passport: true, stamps: { iss: 1 }, sky: {}, voyage: false })
    expect(d).toEqual({ garden: true, passport: true, trip: true, star: false, voyage: false })
  })
})
