import { describe, expect, it } from 'vitest'
import { earthTownJa } from '../i18n/earthTown.ja'
import { earthTownEn } from '../i18n/earthTown.en'
import { CHART_BODIES, PASSWORD, passwordOk, RALLY, RALLY_RIGHT, RALLY_SEATS, boardCount, rallyCount, rallyOpen, rallyReady, rallyStep } from './earthRally'

const base = { stamps: {}, vr: {}, voyage: false, rally: {}, rallyDone: 0, key: false, chart: false }

describe('宇宙VRラリー', () => {
  it('はじめは、最初の VR を体験する', () => {
    expect(rallyStep(base)).toEqual({ kind: 'play', id: 'apollo17' })
    expect(boardCount(base)).toBe(1)
  })
  it('VR をすませると、その問いに答えられる', () => {
    const s = { ...base, stamps: { iss: 1 } }
    expect(rallyOpen('iss', s)).toBe(true)
    expect(rallyOpen('apollo17', s)).toBe(false)
    expect(rallyReady(s)).toBe('iss')
    expect(rallyStep(s)).toEqual({ kind: 'answer', id: 'iss' })
  })
  it('未来の旅は、宇宙へ飛び立つと答えられる', () => {
    expect(rallyOpen('voyage', { stamps: {}, vr: {}, voyage: true })).toBe(true)
  })
  it('VR コーナー（探査車・太陽系の部屋）は、体験した印で答えられる', () => {
    const s = { ...base, rally: { apollo17: 1, shuttle: 1, iss: 1 }, vr: { planets: 1 } }
    expect(rallyStep({ ...base, rally: { apollo17: 1, shuttle: 1, iss: 1 } })).toEqual({ kind: 'play', id: 'rover' })
    expect(rallyOpen('planets', s)).toBe(true)
    expect(rallyStep(s)).toEqual({ kind: 'answer', id: 'planets' })
  })
  it('掲示板は 2 問ごとに 1 人ふえる', () => {
    expect(boardCount({ ...base, rally: { apollo17: 1 } })).toBe(1)
    expect(boardCount({ ...base, rally: { apollo17: 1, shuttle: 1 } })).toBe(2)
  })
  it('ぜんぶ答えたら受付へ。掲示板は 4 人で止まり、きみが 5 人目', () => {
    const rally = Object.fromEntries(RALLY.map((id) => [id, 1]))
    const s0 = { stamps: { apollo17: 1, shuttle: 1, iss: 1 }, vr: { rover: 1, planets: 1 }, voyage: true, rally, rallyDone: 0, key: false, chart: false }
    expect(rallyCount(rally)).toBe(RALLY.length)
    // 6 つそろったら宝箱 → カギで星図の合言葉 → 受付
    expect(rallyStep(s0)).toEqual({ kind: 'chest' })
    expect(rallyStep({ ...s0, key: true })).toEqual({ kind: 'chart' })
    const s = { ...s0, key: true, chart: true }
    expect(rallyStep(s)).toEqual({ kind: 'finish' })
    expect(boardCount(s)).toBe(RALLY_SEATS - 1)
    expect(boardCount({ ...s, rallyDone: 1 })).toBe(RALLY_SEATS)
    expect(rallyStep({ ...s, rallyDone: 1 })).toBeNull()
  })
  it('正しい答えは 3 つの中', () => {
    for (const id of RALLY) expect(RALLY_RIGHT[id]).toBeGreaterThanOrEqual(0), expect(RALLY_RIGHT[id]).toBeLessThan(3)
  })
  it('文言の正しい答えの位置が合っている（日本語・英語）', () => {
    const want = { apollo17: ['サターンV', 'Saturn V'], shuttle: ['約 590 km', 'About 590 km'], iss: ['ゴリラ', 'A gorilla'], rover: ['大きな水の海', 'A big ocean of water'], planets: ['1,300 個', '1,300'], voyage: ['月', 'The Moon'] }
    for (const id of RALLY) {
      expect(earthTownJa.rally.q[id].choices[RALLY_RIGHT[id]]).toBe(want[id][0])
      expect((earthTownEn as typeof earthTownJa).rally.q[id].choices[RALLY_RIGHT[id]]).toBe(want[id][1])
    }
  })
  it('星図の合言葉：4 つの星を順に。えらぶ絵の中にある', () => {
    expect(passwordOk(PASSWORD)).toBe(true)
    expect(passwordOk([...PASSWORD].reverse())).toBe(false)
    expect(passwordOk(PASSWORD.slice(0, 3))).toBe(false)
    for (const b of PASSWORD) expect(CHART_BODIES).toContain(b)
    expect(earthTownJa.rally.key.lines.length).toBe(PASSWORD.length)
    expect((earthTownEn as typeof earthTownJa).rally.key.lines.length).toBe(PASSWORD.length)
  })
})
