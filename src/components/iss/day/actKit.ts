import * as THREE from 'three'
import { makeWaterMaterial } from '../WaterBall'
import type { ActivityCtx } from './activities'

// 遊びで使う小さな部品：マットキャップの材質、角の丸い箱、にげるかけら（タップでつかまえる）。
// 遊びの物は全部 ctx.group に入れる（やめると host が全部捨てる）

export function matcapTex(light = '#ffffff', mid = '#dfe3e8', dark = '#5f6670') {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(50, 38, 6, 64, 64, 66)
  grad.addColorStop(0, light)
  grad.addColorStop(0.42, mid)
  grad.addColorStop(1, dark)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 材質を作る道具（同じ色は 1 つ） */
export function materials(matcap: THREE.Texture) {
  const cache = new Map<string, THREE.MeshMatcapMaterial>()
  return (color: string, map?: THREE.Texture | null) => {
    const key = color + (map ? map.uuid : '')
    let m = cache.get(key)
    if (!m) {
      m = new THREE.MeshMatcapMaterial({ color, matcap, map: map ?? null, toneMapped: false })
      cache.set(key, m)
    }
    return m
  }
}

/** 角の丸い箱 */
export function roundBox(w: number, h: number, d: number, r: number, seg = 4) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg)
  const p = g.getAttribute('position')
  const v = new THREE.Vector3()
  const c = new THREE.Vector3()
  const hw = w / 2 - r
  const hh = h / 2 - r
  const hd = d / 2 - r
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    c.set(THREE.MathUtils.clamp(v.x, -hw, hw), THREE.MathUtils.clamp(v.y, -hh, hh), THREE.MathUtils.clamp(v.z, -hd, hd))
    const n = v.clone().sub(c)
    if (n.lengthSq() > 1e-9) v.copy(c).addScaledVector(n.normalize(), r)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** 線（2 点のあいだの細い円柱）。update で動かせる */
export function rod(radius: number, mat: THREE.Material, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, seg, 1), mat)
  const up = new THREE.Vector3(0, 1, 0)
  const d = new THREE.Vector3()
  return {
    mesh: m,
    set(a: THREE.Vector3, b: THREE.Vector3) {
      d.subVectors(b, a)
      const len = d.length()
      m.position.copy(a).addScaledVector(d, 0.5)
      m.scale.set(1, Math.max(1e-3, len), 1)
      m.quaternion.setFromUnitVectors(up, d.normalize())
    },
  }
}

/**
 * にげるかけら（パンくず・しずく）：ゆっくり吸いこみ口（vent）のほうへ流れる。タップでつかまえると、口（カメラ）へとんで消える。
 * 吸いこみ口に着いたら、にげられた
 */
export type Pieces = ReturnType<typeof makePieces>

export function makePieces(ctx: ActivityCtx, kind: 'crumb' | 'drop', n: number, from: THREE.Vector3, vent: THREE.Vector3, color = '#e2c58f', mat?: THREE.Material) {
  const list: { mesh: THREE.Mesh; v: THREE.Vector3; state: 'free' | 'caught' | 'lost'; t: number; seed: number }[] = []
  const geo = kind === 'drop' ? new THREE.IcosahedronGeometry(1, 3) : new THREE.DodecahedronGeometry(1, 0)
  for (let i = 0; i < n; i++) {
    const m =
      kind === 'drop'
        ? new THREE.Mesh(geo, makeWaterMaterial(i * 1.3))
        : new THREE.Mesh(geo, mat ?? new THREE.MeshBasicMaterial({ color, toneMapped: false }))
    // 見つけやすいように、本物より大きめ
    const r = kind === 'drop' ? 0.022 + (i % 3) * 0.005 : 0.018 + (i % 3) * 0.004
    m.scale.set(r, r * (kind === 'drop' ? 1 : 0.7), r)
    m.position.copy(from)
    const a = (i / n) * Math.PI * 2
    // ぱっと散らばる（見えるように）。あとは空気の流れで吸いこみ口へ
    const v = new THREE.Vector3(Math.cos(a) * 0.11 + 0.04, 0.05 + Math.sin(a * 1.7) * 0.05, Math.sin(a) * 0.11)
    ctx.group.add(m)
    list.push({ mesh: m, v, state: 'free', t: 0, seed: i * 2.3 })
  }
  const _d = new THREE.Vector3()
  const _s = new THREE.Sphere()
  const _hit = new THREE.Vector3()
  let caught = 0
  let lost = 0
  let autoNext = 0.9
  return {
    get caught() {
      return caught
    },
    get lost() {
      return lost
    },
    get left() {
      return list.filter((p) => p.state === 'free').length
    },
    n,
    update(dt: number, t: number) {
      for (const p of list) {
        if (p.state === 'caught') {
          // 口（カメラの少し下）へ
          p.t += dt
          _d.set(0, -0.08, -0.15).applyQuaternion(ctx.camera.quaternion).add(ctx.camera.position)
          p.mesh.position.lerp(_d, 1 - Math.exp(-dt * 10))
          p.mesh.scale.multiplyScalar(Math.exp(-dt * 5))
          p.mesh.visible = p.t < 0.45
          continue
        }
        if (p.state === 'lost') {
          p.t += dt
          p.mesh.position.lerp(vent, 1 - Math.exp(-dt * 6))
          p.mesh.visible = p.t < 0.5
          continue
        }
        // はじめは散らばり、だんだん吸いこみ口へ（空気の流れ）
        _d.subVectors(vent, p.mesh.position)
        const dist = _d.length()
        p.v.multiplyScalar(Math.exp(-dt * 0.8)).addScaledVector(_d.normalize(), dt * 0.035)
        p.v.y += Math.sin(t * 2 + p.seed) * dt * 0.01
        p.mesh.position.addScaledVector(p.v, dt)
        p.mesh.rotation.x += dt * (1 + p.seed * 0.2)
        p.mesh.rotation.y += dt * 0.7
        const mat = p.mesh.material as THREE.ShaderMaterial
        if (mat.uniforms) {
          mat.uniforms.uTime.value = t
          mat.uniforms.uWob.value = 0.3
        }
        if (dist < 0.06) {
          p.state = 'lost'
          lost++
        }
      }
      // 自動（撮影・スモーク）：順につかまえる
      if (ctx.auto) {
        autoNext -= dt
        if (autoNext <= 0) {
          autoNext = 0.7
          const p = list.find((x) => x.state === 'free')
          if (p) this.catch(p.mesh)
        }
      }
    },
    /** タップ：当たったかけらをつかまえる */
    tap(ray: THREE.Ray) {
      let best: (typeof list)[number] | null = null
      let bd = 3
      for (const p of list) {
        if (p.state !== 'free') continue
        // 子どもの指でも当たるように、見た目より大きく
        _s.set(p.mesh.position, 0.07)
        if (!ray.intersectSphere(_s, _hit)) continue
        const d = _hit.distanceTo(ray.origin)
        if (d < bd) {
          bd = d
          best = p
        }
      }
      if (!best) return false
      this.catch(best.mesh)
      return true
    },
    catch(mesh: THREE.Mesh) {
      const p = list.find((x) => x.mesh === mesh)
      if (!p || p.state !== 'free') return
      p.state = 'caught'
      p.t = 0
      caught++
      ctx.sound('catch')
    },
  }
}

/** なめらかに 0→1（a 秒から b 秒まで） */
export const ease = (t: number, a: number, b: number) => {
  const k = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1)
  return k * k * (3 - 2 * k)
}
