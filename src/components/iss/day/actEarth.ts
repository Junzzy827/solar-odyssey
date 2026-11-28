import * as THREE from 'three'
import type { ActivityRuntime } from './activities'

// 地球を見る（キューポラ）：窓の真上へ寄って、下を向く。4 秒ながめると「地球を見る」の予定がすむ。
// 地球（窓の外）は段階 2 のまま（IssEarth）。ゆっくり見る向きを回して、窓のまわりも見せる。
// シャッターの動き・地球の写真・90 分のタイムラプスは段階 4

const LOOK = 4

export function create(): ActivityRuntime {
  let t0 = 0
  let done = false
  const pos = new THREE.Vector3()
  const look = new THREE.Vector3()
  const up = new THREE.Vector3()
  const glass = new THREE.Vector3()
  const place = (k: number) => {
    // 窓の真上 0.6 m から真下を見る。画面の上が前（−Z）。ゆっくり回る
    const a = k * 0.12
    pos.copy(glass).add(new THREE.Vector3(0, 0.62, 0))
    look.copy(glass).add(new THREE.Vector3(Math.sin(a) * 0.05, -0.4, -Math.cos(a) * 0.05))
    up.set(Math.sin(a), 0, -Math.cos(a))
  }
  return {
    enter(ctx) {
      t0 = ctx.t
      glass.set(...ctx.anchor.center)
      place(0)
      ctx.view(pos, look, up)
      ctx.ui({ step: 'look', meter: 0 })
    },
    update(ctx) {
      const k = ctx.t - t0
      place(k)
      ctx.view(pos, look, up)
      if (!done) {
        // カメラが寄ってから数える
        const m = Math.max(0, (k - 1.2) / LOOK)
        ctx.ui({ step: 'look', meter: Math.min(1, m) })
        if (m >= 1) {
          done = true
          ctx.finish()
          ctx.sound('ding')
          ctx.ui({ step: null, fact: 'main', buttons: ['done'] })
        }
      } else if (ctx.auto && k > LOOK + 4.5) ctx.exit()
    },
    leave() {},
    press(ctx, key) {
      if (key === 'done') ctx.exit()
    },
  }
}
