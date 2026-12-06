import { describe, expect, it } from 'vitest'
import { earthGoal } from './earthGoal'

const base = { goal: null, passport: false, stamps: {}, vr: {}, chest: -1, key: false, chart: false, sky: {}, voyage: false, rally: {}, rallyDone: 0 }

describe('宇宙VRラリーの案内', () => {
  it('ブース → VR → （答える）→ 次の VR → 自分の船 → ブース', () => {
    expect(earthGoal(base)).toBe('guide')
    const card = { ...base, passport: true }
    expect(earthGoal(card)).toBe('apollo17')
    expect(earthGoal({ ...card, stamps: { apollo17: 1 } })).toBeNull()
    expect(earthGoal({ ...card, stamps: { apollo17: 1 }, rally: { apollo17: 1 } })).toBe('shuttle')
    const three = { ...card, stamps: { apollo17: 1, shuttle: 1, iss: 1 }, rally: { apollo17: 1, shuttle: 1, iss: 1 } }
    expect(earthGoal(three)).toBe('rover')
    const five = { ...three, vr: { rover: 1, planets: 1 }, rally: { ...three.rally, rover: 1, planets: 1 } }
    expect(earthGoal({ ...three, vr: { rover: 1 }, rally: { ...three.rally, rover: 1 } })).toBe('planets')
    expect(earthGoal(five)).toBe('future')
    const six = { ...five, voyage: true, rally: { ...five.rally, voyage: 1 }, chest: 2 }
    expect(earthGoal(six)).toBe('chest-garden')
    expect(earthGoal({ ...six, key: true })).toBe('chart')
    expect(earthGoal({ ...six, key: true, chart: true })).toBe('guide')
  })
  it('クリアしたら星さがし。近所の子の「庭へ」は先', () => {
    const done = { ...base, passport: true, rallyDone: 1 }
    expect(earthGoal(done)).toBe('observatory')
    expect(earthGoal({ ...done, sky: { moon: true as const, jupiter: true as const, saturn: true as const } })).toBeNull()
    expect(earthGoal({ ...base, goal: 'garden' })).toBe('garden')
  })
})
