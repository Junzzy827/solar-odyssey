import { describe, expect, it } from 'vitest'
import { BOOTH_WAIT, INTRO, PAD_YAW, TO_PAD, partnerSpot } from './partner'

const base = { passport: false, stamps: {}, vr: {}, voyage: false, rally: {}, rallyDone: 0, intro: 0, introPending: false }

describe('相棒の場所', () => {
  it('冒頭は主人公のとなり、カードの前はブース', () => {
    expect(partnerSpot({ ...base, introPending: true }).key).toBe('intro')
    expect(partnerSpot(base)).toEqual({ key: 'booth', spot: BOOTH_WAIT })
  })
  it('次の VR の前で待ち、答えるあいだは動かない、ぜんぶ解けたらブース', () => {
    expect(partnerSpot({ ...base, passport: true }).key).toBe('play:apollo17')
    expect(partnerSpot({ ...base, passport: true, stamps: { apollo17: 1 } }).key).toBe('answer:apollo17')
    const all = { apollo17: 1, shuttle: 1, iss: 1, rover: 1, planets: 1, voyage: 1 }
    expect(partnerSpot({ ...base, passport: true, rally: all }).key).toBe('booth')
  })
  it('冒頭のカメラは 2 人の前（発射台の側）', () => {
    const v = { x: INTRO.cam.x - INTRO.mid.x, z: INTRO.cam.z - INTRO.mid.z }
    expect(v.x * TO_PAD.x + v.z * TO_PAD.z).toBeGreaterThan(3)
    expect(Math.abs(INTRO.partner.yaw - PAD_YAW)).toBe(0)
  })
})
