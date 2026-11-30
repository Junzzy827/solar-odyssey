import { describe, expect, it } from 'vitest'
import { AIM_PART, ALT_MAX, ALT_MIN, SCOPE_FOV, SKY, earthScope, moveScope, nearestSky, resetScope, skyAngle, skyArrow, skyDir } from './earthSky'

const DEG = Math.PI / 180

describe('天文台の夜空', () => {
  it('向きのベクトル：南・東・真上', () => {
    expect(skyDir(0, 0)[2]).toBeCloseTo(1)
    expect(skyDir(90 * DEG, 0)[0]).toBeCloseTo(1)
    expect(skyDir(0, 90 * DEG)[1]).toBeCloseTo(1)
  })
  it('3 つの天体は、地平線より上で、たがいに視野 1 つ分より離れている', () => {
    const ids = Object.keys(SKY) as (keyof typeof SKY)[]
    for (const a of ids) {
      expect(SKY[a].alt).toBeGreaterThan(ALT_MIN)
      expect(SKY[a].alt).toBeLessThan(ALT_MAX)
      // 寄ったとき、丸い視野（画角の 0.4 倍の半径）に全体が入る
      expect(SKY[a].size / 2).toBeLessThan(SKY[a].zoom * 0.4)
      for (const b of ids) if (a !== b) expect(skyAngle(SKY[a].az, SKY[a].alt, SKY[b].az, SKY[b].alt)).toBeGreaterThan(SCOPE_FOV * DEG)
    }
  })
  it('いちばん近い天体を返す。向けると、見つけたと数える範囲に入る', () => {
    const n = nearestSky(SKY.jupiter.az + 0.005, SKY.jupiter.alt, ['moon', 'jupiter', 'saturn'])
    expect(n?.id).toBe('jupiter')
    expect(n!.angle).toBeLessThan(AIM_PART * SCOPE_FOV * DEG)
    expect(nearestSky(0, 0, [])).toBeNull()
  })
  it('ヒントの矢印：木星は月の左上、土星は月の右下', () => {
    const j = skyArrow(SKY.moon.az, SKY.moon.alt, 'jupiter')
    expect(j).toBeGreaterThan(90)
    expect(j).toBeLessThan(180)
    const s = skyArrow(SKY.moon.az, SKY.moon.alt, 'saturn')
    expect(s).toBeLessThan(0)
    expect(s).toBeGreaterThan(-90)
  })
  it('望遠鏡を動かす：右へなぞると西（az が減る）、高さは範囲の中', () => {
    resetScope()
    earthScope.fov = SCOPE_FOV
    const az = earthScope.az
    moveScope(0.1, 0)
    expect(earthScope.az).toBeLessThan(az)
    moveScope(0, -100)
    expect(earthScope.alt).toBeCloseTo(ALT_MAX)
    moveScope(0, 100)
    expect(earthScope.alt).toBeCloseTo(ALT_MIN)
  })
})
