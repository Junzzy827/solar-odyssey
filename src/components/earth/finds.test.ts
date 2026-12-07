import { describe, expect, it } from 'vitest'
import { FIND_IDS } from '../../state/earthRally'
import { FIND_AT, posts, walls } from './townLayout'

describe('mini rocket hiding spots', () => {
  it('has a spot for every find', () => {
    expect(Object.keys(FIND_AT).sort()).toEqual([...FIND_IDS].sort())
  })
  it('is never inside a wall or another object, and can be walked up to', () => {
    for (const id of FIND_IDS) {
      const p = FIND_AT[id]
      for (const b of walls()) {
        const inBox = p.x > b.x0 - 0.2 && p.x < b.x1 + 0.2 && p.z > b.z0 - 0.2 && p.z < b.z1 + 0.2 && (b.y0 ?? 0) < 0.5
        expect(inBox, `${id} in a wall`).toBe(false)
      }
      for (const c of posts()) expect(Math.hypot(p.x - c.x, p.z - c.z), `${id} near post`).toBeGreaterThan(c.r + 0.15)
    }
  })
})
