import { describe, expect, it } from 'vitest'
import { BOOTH_WAIT, INTRO, PAD_YAW, TO_PAD, partnerSpot } from './partner'
import { BOUNDS, CHEST_AT, posts, solidAt } from './townLayout'
import { RALLY } from '../../state/earthRally'
import { CHEST_SPOTS } from '../../state/earthRally'

const base = { passport: false, stamps: {}, vr: {}, chest: -1, key: false, chart: false, voyage: false, rally: {}, rallyDone: 0, intro: 0, introPending: false }

describe('相棒の場所', () => {
  it('冒頭は主人公のとなり、カードの前はブース', () => {
    expect(partnerSpot({ ...base, introPending: true }).key).toBe('intro')
    expect(partnerSpot(base)).toEqual({ key: 'booth', spot: BOOTH_WAIT })
  })
  it('次の VR の前で待ち、答えるあいだは動かない、ぜんぶ解けたらブース', () => {
    expect(partnerSpot({ ...base, passport: true }).key).toBe('play:apollo17')
    expect(partnerSpot({ ...base, passport: true, stamps: { apollo17: 1 } }).key).toBe('answer:apollo17')
    const all = { apollo17: 1, shuttle: 1, iss: 1, rover: 1, planets: 1, voyage: 1 }
    expect(partnerSpot({ ...base, passport: true, rally: all, chest: 1 }).key).toBe('chest:1')
    expect(partnerSpot({ ...base, passport: true, rally: all, chest: 1, key: true, chart: true }).key).toBe('booth')
  })
  it('冒頭のカメラは 2 人の前（発射台の側）', () => {
    const v = { x: INTRO.cam.x - INTRO.mid.x, z: INTRO.cam.z - INTRO.mid.z }
    expect(v.x * TO_PAD.x + v.z * TO_PAD.z).toBeGreaterThan(3)
    expect(Math.abs(INTRO.partner.yaw - PAD_YAW)).toBe(0)
  })
  it('宝箱の場所は、歩ける所（壁の中でない・町の中）', () => {
    for (const id of CHEST_SPOTS) {
      const c = CHEST_AT[id]
      expect(solidAt(c.x, 0.5, c.z)).toBe(false)
      expect(c.x > BOUNDS.x0 && c.x < BOUNDS.x1 && c.z > BOUNDS.z0 && c.z < BOUNDS.z1).toBe(true)
    }
  })
  it('待つ所は、展示の台・柱・壁・宝箱の中でない（VR 6 つ・宝箱 4 か所・星図）', () => {
    const states: (typeof base)[] = []
    const rally: Record<string, number> = {}
    for (const id of RALLY) {
      states.push({ ...base, passport: true, rally: { ...rally } })
      rally[id] = 1
    }
    CHEST_SPOTS.forEach((_, i) => states.push({ ...base, passport: true, rally: { ...rally }, chest: i }))
    states.push({ ...base, passport: true, rally: { ...rally }, chest: 0, key: true })
    expect(states.length).toBe(RALLY.length + CHEST_SPOTS.length + 1)
    for (const st of states) {
      const { key, spot } = partnerSpot(st)
      expect(solidAt(spot.x, 0.5, spot.z), `${key} in a wall`).toBe(false)
      for (const c of posts()) expect(Math.hypot(spot.x - c.x, spot.z - c.z), `${key} in an object at ${c.x},${c.z}`).toBeGreaterThan(c.r + 0.3)
      if (key.startsWith('chest')) {
        const c = CHEST_AT[CHEST_SPOTS[st.chest]]
        expect(Math.hypot(spot.x - c.x, spot.z - c.z)).toBeGreaterThan(0.9)
      }
    }
  })
})
