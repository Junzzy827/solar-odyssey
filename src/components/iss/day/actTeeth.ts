import * as THREE from 'three'
import { makeWaterMaterial } from '../WaterBall'
import type { ActivityCtx, ActivityRuntime } from './activities'
import { ease, matcapTex, materials, roundBox } from './actKit'

// 歯みがき（トランクウィリティーのトイレと体をふく所の前）：水の袋をおすと、水は玉になってブラシにくっつく。
// みがくと、あわがふわふわ浮く。さいごは、のみこむか、タオルにはく（宇宙では、口をすすいで流せない）。
// カメラは止めて、手もとの物を目の前に出す（hand：カメラと同じ場所・向きの group）

const BRUSH_N = 8

export function create(): ActivityRuntime {
  let step: 'water' | 'filling' | 'brush' | 'spit' | 'finishing' | 'fact' = 'water'
  let stepAt = 0
  let t0 = 0
  let strokes = 0
  let choice: 'swallow' | 'towel' | null = null
  let held = false
  const hand = new THREE.Group()
  const brush = new THREE.Group()
  let ball: THREE.Mesh | null = null
  let towel: THREE.Mesh | null = null
  const foam: { m: THREE.Mesh; v: THREE.Vector3 }[] = []
  let pouch: THREE.Object3D | null = null
  let ballMat: THREE.ShaderMaterial | null = null
  let foamMat: THREE.Material | null = null
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()

  const go = (s: typeof step, ctx: ActivityCtx) => {
    step = s
    stepAt = ctx.t
    if (s === 'water') ctx.ui({ step: 'water', buttons: ['water'] })
    else if (s === 'brush') ctx.ui({ step: 'brush', hold: 'brush', meter: 0 })
    else if (s === 'spit') ctx.ui({ step: 'spit', buttons: ['swallow', 'towel'] })
  }

  const addFoam = (ctx: ActivityCtx, n: number) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), foamMat!)
      const r = 0.004 + Math.random() * 0.006
      m.scale.setScalar(r)
      m.position.set(0.01 + (Math.random() - 0.5) * 0.06, -0.05 + Math.random() * 0.03, -0.24)
      hand.add(m)
      foam.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.02 + Math.random() * 0.03, (Math.random() - 0.5) * 0.02) })
    }
    ctx.sound('pop')
  }

  return {
    enter(ctx) {
      t0 = ctx.t
      const a = ctx.anchor
      // トイレと体をふく所（−Z のかべのくぼみ）を、少し上から見る
      const cx = (a.min[0] + a.max[0]) / 2
      eye.set(cx, 0.2, 0.3)
      look.set(cx, 0.0, -1.0)
      ctx.view(eye, look)
      // 手もと：カメラと同じ場所・向き（遊びのあいだカメラは止まっている）
      hand.position.copy(eye)
      hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 1, 0)))
      ctx.group.add(hand)
      const mat = materials(matcapTex())
      foamMat = mat('#ffffff')
      // 歯ブラシ（右下）
      const handle = new THREE.Mesh(roundBox(0.014, 0.17, 0.01, 0.004), mat('#53b3d6'))
      handle.position.y = -0.085
      const head = new THREE.Mesh(roundBox(0.016, 0.03, 0.016, 0.004), mat('#f7f7f7'))
      head.position.set(0, 0.012, 0.01)
      brush.add(handle, head)
      brush.position.set(0.07, -0.045, -0.3)
      brush.rotation.set(0.3, 0, -0.5)
      hand.add(brush)
      // 水の袋（左下）
      pouch = new THREE.Mesh(roundBox(0.07, 0.1, 0.02, 0.012), mat('#cfe3f0'))
      pouch.position.set(-0.075, -0.05, -0.32)
      pouch.rotation.set(0.2, 0.3, 0.3)
      hand.add(pouch)
      // ブラシにくっつく水の玉
      ballMat = makeWaterMaterial(2)
      ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), ballMat)
      ball.scale.setScalar(0.0001)
      ball.position.set(0, 0.03, 0.022)
      brush.children[1].add(ball)
      // タオル（さいごに出す）
      towel = new THREE.Mesh(roundBox(0.2, 0.14, 0.01, 0.01, 3), mat('#5a8fc9'))
      towel.position.set(0, -0.3, -0.3)
      towel.visible = false
      hand.add(towel)
      go('water', ctx)
    },
    update(ctx, dt) {
      const s = ctx.t - stepAt
      ctx.view(eye, look)
      if (ballMat) {
        ballMat.uniforms.uTime.value = ctx.t
        ballMat.uniforms.uWob.value = Math.max(0.05, ballMat.uniforms.uWob.value * Math.exp(-dt * 2))
      }
      if (step === 'water' && ctx.auto && ctx.t - t0 > 1.8) this.press?.(ctx, 'water', true)
      if (step === 'filling' && ball && pouch) {
        // 袋をおすと、水が出て玉になる（ブラシの先にくっつく）
        pouch.scale.set(1, 1 - ease(s, 0, 0.8) * 0.25, 1)
        const r = ease(s, 0.1, 1.2) * 0.011
        ball.scale.setScalar(Math.max(0.0001, r) / 0.016)
        if (s > 1.4) go('brush', ctx)
      }
      if (step === 'brush') {
        if (ctx.auto && s > 0.8 && Math.floor(s / 0.45) > strokes) this.press?.(ctx, 'brush', true)
        if (held && Math.floor(s / 0.4) > strokes) strokes++
        // ブラシを口もとへ寄せて、左右に動かす
        const near = ease(s, 0, 0.6)
        brush.position.set(0.07 - near * 0.06 + Math.sin(ctx.t * 14) * 0.012 * Math.min(1, strokes), -0.045 - near * 0.01, -0.3 + near * 0.05)
        brush.rotation.z = -0.5 - near * 0.9
        if (ball) ball.scale.setScalar(Math.max(0.0001, 0.69 * (1 - Math.min(1, strokes / 3))))
        ctx.ui({ step: 'brush', hold: 'brush', meter: strokes / BRUSH_N })
        if (strokes >= BRUSH_N) go('spit', ctx)
      }
      if (step === 'spit' && ctx.auto && s > 1.2) this.press?.(ctx, 'towel', true)
      if (step === 'finishing') {
        if (choice === 'towel' && towel) {
          towel.visible = true
          towel.position.y = -0.3 + ease(s, 0, 0.6) * 0.23
        }
        // あわが、のみこまれる・タオルへすいこまれる
        for (const f of foam) {
          const to = choice === 'towel' ? new THREE.Vector3(0, -0.06, -0.3) : new THREE.Vector3(0, -0.12, -0.05)
          f.m.position.lerp(to, 1 - Math.exp(-dt * 4 * ease(s, 0.4, 1.0)))
          f.m.scale.multiplyScalar(Math.exp(-dt * ease(s, 0.6, 1.4) * 3))
        }
        brush.position.lerp(new THREE.Vector3(0.1, -0.06, -0.3), 1 - Math.exp(-dt * 3))
        if (s > 1.8) {
          go('fact', ctx)
          ctx.finish('toothbrush')
          ctx.ui({ step: null, fact: 'main', buttons: ['done'] })
        }
      } else {
        // あわは、ふわふわ浮く
        for (const f of foam) {
          f.m.position.addScaledVector(f.v, dt)
          f.v.multiplyScalar(Math.exp(-dt * 0.6))
        }
      }
      if (step === 'fact' && ctx.auto && s > 4) ctx.exit()
    },
    leave() {
      foam.length = 0
    },
    press(ctx, key, down) {
      if (key === 'water' && step === 'water') {
        go('filling', ctx)
        ctx.ui({ step: 'water' })
        ctx.sound('splash')
        if (ballMat) ballMat.uniforms.uWob.value = 1
      } else if (key === 'brush' && step === 'brush') {
        held = down
        if (!down) return
        strokes++
        if (strokes % 2 === 1) addFoam(ctx, 3)
        if (ballMat) ballMat.uniforms.uWob.value = 0.8
      } else if ((key === 'swallow' || key === 'towel') && step === 'spit') {
        choice = key
        go('finishing', ctx)
        ctx.ui({ step: 'spit' })
        ctx.sound(key === 'towel' ? 'pop' : 'catch')
      } else if (key === 'done') ctx.exit()
    },
  }
}
