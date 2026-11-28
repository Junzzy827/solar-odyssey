import * as THREE from 'three'
import type { ActivityCtx, ActivityRuntime } from './activities'
import { ease, makePieces, matcapTex, materials, roundBox, type Pieces } from './actKit'
import { makeItemKit, type ItemKit } from './itemMeshes'

// ごはん（ユニティの食卓）：ギャレー（食べ物を温める箱と飲み水の口があるラック）の前の小さなテーブル。
// 3 つから選ぶ：トルティーヤ・飲み物の袋・お湯でもどす袋。テーブルの面ファスナーにぺたっとくっつけて、
// （水を入れて）開けると、かけら・しずくがにげて、空気の吸いこみ口へ流れていく。タップでつかまえる。
// 食べ終わると「ごはん」の予定がすみ、選んだ食べ物がコレクションに入る

type Food = 'tortilla' | 'drink' | 'meal'
const ITEM: Record<Food, string> = { tortilla: 'tortilla', drink: 'drinkPouch', meal: 'mealPouch' }
const SHAPE = { tortilla: 'tortilla', drink: 'drinkPouch', meal: 'mealPouch' } as const
const PIECES: Record<Food, number> = { tortilla: 4, drink: 5, meal: 6 }

export function create(): ActivityRuntime {
  let t0 = 0
  let step: 'pick' | 'prep' | 'water' | 'watering' | 'open' | 'catch' | 'fact' = 'pick'
  let stepAt = 0
  let food: Food | null = null
  let kit: ItemKit | null = null
  let pieces: Pieces | null = null
  const foods = new Map<Food, THREE.Object3D>()
  const home = new Map<Food, THREE.Vector3>()
  const table = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const vent = new THREE.Vector3()
  const nozzle = new THREE.Vector3()
  let stream: THREE.Mesh | null = null
  let matFn: ReturnType<typeof materials> | null = null

  const go = (s: typeof step, ctx: ActivityCtx) => {
    step = s
    stepAt = ctx.t
    if (s === 'pick') ctx.ui({ step: 'pick', buttons: ['tortilla', 'drink', 'meal'] })
    else if (s === 'water') ctx.ui({ step: 'water', buttons: ['water'] })
    else if (s === 'open') ctx.ui({ step: 'open', buttons: ['open'] })
    else if (s === 'catch') ctx.ui({ step: 'catch', count: [0, PIECES[food!]], label: 'caught' })
  }

  const choose = (f: Food, ctx: ActivityCtx) => {
    if (step !== 'pick') return
    food = f
    ctx.sound('pop')
    go('prep', ctx)
    ctx.ui({ step: 'open' })
  }

  const open = (ctx: ActivityCtx) => {
    if (!food || !kit) return
    // 食べ物の手前・上から（食べ物のかげに隠れないように）
    const from = foods.get(food)!.position.clone().add(new THREE.Vector3(0.08, 0.1, 0))
    pieces = makePieces(ctx, food === 'tortilla' ? 'crumb' : 'drop', PIECES[food], from, vent, '#b9823f')
    ctx.sound(food === 'tortilla' ? 'crunch' : 'splash')
    go('catch', ctx)
  }

  return {
    enter(ctx) {
      t0 = ctx.t
      const a = ctx.anchor
      // ギャレーの前の面（+X）の、腰の高さにテーブル
      const faceX = a.max[0]
      const cz = (a.min[2] + a.max[2]) / 2
      table.set(faceX + 0.36, a.min[1] + 0.48, cz)
      // テーブルを手前に、うしろのラック（吸いこみ口）まで見える高さ
      // 食べ物は画面のまん中より少し上（下はカード）、吸いこみ口は右上に見える
      eye.set(faceX + 1.15, table.y + 0.42, cz + 0.06)
      look.set(faceX + 0.15, table.y + 0.03, cz + 0.03)
      vent.set(faceX + 0.02, table.y + 0.45, cz + 0.36)
      nozzle.set(faceX + 0.03, table.y + 0.62, a.min[2] + 0.25)
      ctx.view(eye, look)
      const matcap = matcapTex()
      matFn = materials(matcap)
      const mat = matFn
      // テーブル（面ファスナーの黒い四角つき）と、ラックへの腕
      const top = new THREE.Mesh(roundBox(0.42, 0.03, 0.62, 0.012), mat('#c9ccd2'))
      top.position.copy(table)
      ctx.group.add(top)
      for (const dz of [-0.18, 0, 0.18]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, 0.08), mat('#2a2c31'))
        pad.position.set(table.x + 0.02, table.y + 0.017, table.z + dz)
        ctx.group.add(pad)
      }
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.025, 0.06), mat('#8d939c'))
      arm.position.set(faceX + 0.08, table.y - 0.01, cz)
      ctx.group.add(arm)
      // 空気の吸いこみ口（ラックの面）
      const grille = new THREE.Group()
      grille.add(new THREE.Mesh(roundBox(0.012, 0.2, 0.26, 0.006), mat('#c9ccd2')))
      for (let i = 0; i < 6; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.22), mat('#2b2e33'))
        slat.position.set(0.002, -0.07 + i * 0.028, 0)
        grille.add(slat)
      }
      grille.position.copy(vent).add(new THREE.Vector3(-0.01, 0, 0))
      ctx.group.add(grille)
      // 3 つの食べ物（テーブルの手前にならべる）
      kit = makeItemKit()
      const order: Food[] = ['tortilla', 'drink', 'meal']
      order.forEach((f, i) => {
        const o = kit!.build(SHAPE[f])
        const p = new THREE.Vector3(table.x + 0.08, table.y + 0.09, table.z + (i - 1) * 0.2)
        o.position.copy(p)
        if (f === 'tortilla') o.rotation.set(0, 0, Math.PI / 2 - 0.5)
        else o.rotation.set(-0.3, Math.PI / 2, 0)
        ctx.group.add(o)
        foods.set(f, o)
        home.set(f, p)
      })
      // 水の流れ（水を入れるとき）
      stream = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 8), new THREE.MeshBasicMaterial({ color: '#9fd2ff', transparent: true, opacity: 0.8, toneMapped: false }))
      stream.visible = false
      ctx.group.add(stream)
      go('pick', ctx)
    },
    update(ctx, dt) {
      const s = ctx.t - stepAt
      ctx.view(eye, look)
      // 選ぶ前：食べ物がふわふわ
      for (const [f, o] of foods) {
        const h = home.get(f)!
        if (step === 'pick') {
          o.position.y = h.y + Math.sin(ctx.t * 1.6 + h.z * 9) * 0.012
          continue
        }
        if (f !== food) {
          // 選ばなかった物は、箱へしまう（小さくなって消える）
          o.scale.multiplyScalar(Math.exp(-dt * 6))
          if (o.scale.x < 0.02) o.visible = false
          continue
        }
        // 選んだ物：テーブルのまん中へ寄って、ぺたっ
        const target = _t.set(table.x + 0.04, table.y + 0.07, table.z)
        o.position.lerp(target, 1 - Math.exp(-dt * 5))
        if (step === 'prep' && s > 0.8) {
          if (food === 'tortilla') go('open', ctx)
          else go('water', ctx)
        }
      }
      if (step === 'pick' && ctx.auto && ctx.t - t0 > 1.6) choose('tortilla', ctx)
      if (step === 'water' && ctx.auto && s > 1) this.press?.(ctx, 'water', true)
      if (step === 'open' && ctx.auto && s > 1) this.press?.(ctx, 'open', true)
      if (step === 'watering' && stream && food) {
        const o = foods.get(food)!
        const e = ease(s, 0, 0.3) * (1 - ease(s, 1.3, 1.6))
        stream.visible = e > 0.01
        const to = o.position.clone().add(new THREE.Vector3(0, 0.08, 0))
        const d = to.clone().sub(nozzle)
        stream.position.copy(nozzle).addScaledVector(d, 0.5)
        stream.scale.set(e, d.length(), e)
        stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
        // 袋がふくらむ
        o.scale.setScalar(1.4 * (1 + ease(s, 0.3, 1.4) * 0.18))
        if (s > 1.7) go('open', ctx)
      }
      if (step === 'catch' && pieces) {
        pieces.update(dt, ctx.t)
        ctx.ui({ step: 'catch', count: [pieces.caught, pieces.n], label: 'caught' })
        if ((pieces.left === 0 && s > 0.8) || s > 16) {
          go('fact', ctx)
          ctx.finish(ITEM[food!])
          ctx.sound('ding')
          ctx.ui({ step: null, fact: food!, buttons: ['again', 'done'] })
        }
      }
      if (step === 'fact' && pieces) pieces.update(dt, ctx.t)
      if (step === 'fact' && ctx.auto && s > 4) ctx.exit()
    },
    leave() {
      kit?.dispose()
      kit = null
      foods.clear()
    },
    press(ctx, key) {
      if (key === 'tortilla' || key === 'drink' || key === 'meal') choose(key, ctx)
      else if (key === 'water' && step === 'water') {
        go('watering', ctx)
        ctx.ui({ step: 'water' })
        ctx.sound('splash')
      } else if (key === 'open' && step === 'open') open(ctx)
      else if (key === 'again' && step === 'fact') {
        // もう一度：食べ物をならべ直す
        for (const [f, o] of foods) {
          o.visible = true
          o.scale.setScalar(1.4)
          o.position.copy(home.get(f)!)
        }
        food = null
        pieces = null
        go('pick', ctx)
      } else if (key === 'done') ctx.exit()
    },
    tap(ctx, ray) {
      if (step === 'catch' && pieces) return pieces.tap(ray)
      if (step === 'pick') {
        for (const [f, o] of foods) {
          if (ray.intersectSphere(new THREE.Sphere(o.position, 0.1), new THREE.Vector3())) {
            choose(f, ctx)
            return true
          }
        }
      }
      return false
    },
  }
}

const _t = new THREE.Vector3()
