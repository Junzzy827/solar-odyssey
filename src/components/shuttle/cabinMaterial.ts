import * as THREE from 'three'

// 乗員室の材質。実行中の照明は使わず、Blender で焼いた 2 枚の光の地図（昼・夜）を色の絵にかけるだけ。
//   色 = アトラス（UV0）× 光（UV1。焼いた値を 1/2.2 乗で 8 ビットにしたものを戻し、倍率をかける）× 露出
// 昼と夜は uMix でなめらかに混ぜる。夜はアトラスの A（0.5〜1）にある刻印・ランプの光を足す（パネルの文字が薄く光る）。

/** 焼いたときの明るさの値（tools/blender/build_shuttle_cabin.py が書く shuttle-cabin.json と同じ形） */
export type CabinMeta = { lightScale: { day: number; dark: number }; exposure: number }
type Meta = CabinMeta

// 対数の奥行き（打ち上げの場面の Canvas）でも、ふつうの奥行きでも描けるように、three の部品を入れておく
const vert = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 uv1;
varying vec2 vUv;
varying vec2 vUv1;
void main() {
  vUv = uv;
  vUv1 = uv1;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`

const frag = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform sampler2D uDay;
uniform sampler2D uDark;
uniform float uScaleDay;
uniform float uScaleDark;
uniform float uExp;
uniform float uMix;
uniform float uFlat;
varying vec2 vUv;
varying vec2 vUv1;
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  #include <logdepthbuf_fragment>
  vec4 a = texture2D(uMap, vUv);
#ifdef FLAT
  // 光の地図の無い小物（浮いている物）：その場の明るさを一つの値で
  vec3 irr = vec3(mix(0.85, 0.22, uMix));
#else
  vec3 d = pow(texture2D(uDay, vUv1).rgb, vec3(2.2)) * uScaleDay;
  vec3 n = pow(texture2D(uDark, vUv1).rgb, vec3(2.2)) * uScaleDark * 2.5;
  vec3 irr = mix(d, n, uMix) * uExp;
#endif
  vec3 col = a.rgb * irr;
  // 刻印の光（夜だけ）
  col += clamp((a.a - 0.5) * 2.0, 0.0, 1.0) * 0.35 * vec3(1.0, 0.85, 0.6) * uMix;
  // 明るすぎる所はやわらかく丸める（窓ぎわの日なた）
  col = col / (1.0 + max(col - 0.7, 0.0) * 1.2);
  gl_FragColor = vec4(toSrgb(col), 1.0);
}`

export function cabinMaterial(atlas: THREE.Texture, day: THREE.Texture, dark: THREE.Texture, meta: Meta) {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      uMap: { value: atlas },
      uDay: { value: day },
      uDark: { value: dark },
      uScaleDay: { value: meta.lightScale.day },
      uScaleDark: { value: meta.lightScale.dark },
      // 焼いたときの目安より少し暗めに（白い天井が飛ばないように）
      uExp: { value: meta.exposure * 0.72 },
      uMix: { value: 0 },
      uFlat: { value: 1 },
    },
    side: THREE.DoubleSide,
    toneMapped: false,
  })
}

/** 光の地図の無い物：同じアトラスで、明るさは昼・夜の混ぜ具合だけ（uMix は部屋の材質と共有） */
export function flatMaterial(atlas: THREE.Texture, room: THREE.ShaderMaterial) {
  return new THREE.ShaderMaterial({
    vertexShader: vert.replace('attribute vec2 uv1;', '').replace('vUv1 = uv1;', 'vUv1 = uv;'),
    fragmentShader: frag,
    defines: { FLAT: '' },
    uniforms: { ...room.uniforms, uMap: { value: atlas } },
    side: THREE.DoubleSide,
    toneMapped: false,
  })
}

/** 窓のガラス：ほんの少し青く、映り込みの代わりにうっすら白く */
export function glassMaterial() {
  return new THREE.MeshBasicMaterial({ color: '#9fb8d0', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
}

/** 窓わくの内側の壁がある深さ：ガラスの面から部屋の中へ（m）。ガラスは窓の面より 6 cm 外、わくの内側の壁は窓の面の −3.4〜+1.0 cm */
const FRAME_DEPTH: [number, number] = [0.0495, 0.0945]
/** 同じ面とみなす離れ（m）と、わくを寄せる量（m） */
const ON_PLANE = 0.0005
const FRAME_NUDGE = 0.001

/**
 * 窓わくのちらつきを止める。前の窓では、わくの内側の壁（tools/blender/build_shuttle_cabin.py の build_frames_fd：窓の面より 1 cm 外から部屋の中へ）が、
 * 殻の窓の穴の壁（build_shell：わくの穴と同じ幅・高さで抜く）と同じ面に重なっていて、どちらが手前か決まらずにちらついた。
 * 窓はガラスの形から、わくの壁と穴の壁は形の場所から探し、重なっている面だけ、わくの内側の壁を窓の真ん中へ 1 mm 寄せる（窓の名前や数は決めない）。
 * わくの壁は、窓の辺の面にあって深さがわくの中に収まり、穴の壁（その面でわくの深さの外まで届く三角形）と頂点を共有しない三角形。
 * 穴の壁と頂点でつながる三角形は、深さがわくの中に収まっていても穴の壁として扱う（殻の壁を小さく分けた三角形を、わくと一緒に動かさない）。
 * 穴がわくより広い模型なら重なる面が無いので、何も動かさない。形は読んだ glb と共有なので、2 回目は何もしない（寄せた壁は、もう同じ面に無い）
 */
export function liftWindowFrames(root: THREE.Object3D) {
  const glass = root.getObjectByName('glass') as THREE.Mesh | undefined
  const room = root.getObjectByName('room') as THREE.Mesh | undefined
  if (!glass?.isMesh || !room?.isMesh) return 0
  root.updateMatrixWorld(true)
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const gm = new THREE.Matrix4().multiplyMatrices(toRoot, glass.matrixWorld)
  const rm = new THREE.Matrix4().multiplyMatrices(toRoot, room.matrixWorld)
  // ガラスの三角形を、同じ向きで近い（50 cm 以内）ものどうしで窓（四角）にまとめる
  const gp = glass.geometry.getAttribute('position')
  const gi = glass.geometry.index
  const wins: { pts: THREE.Vector3[]; n: THREE.Vector3; at: THREE.Vector3 }[] = []
  for (let k = 0; k < (gi ? gi.count : gp.count); k += 3) {
    const t = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(gp, gi ? gi.getX(k + j) : k + j).applyMatrix4(gm))
    const n = new THREE.Vector3().subVectors(t[1], t[0]).cross(new THREE.Vector3().subVectors(t[2], t[0])).normalize()
    const at = t[0].clone().add(t[1]).add(t[2]).divideScalar(3)
    const w = wins.find((q) => Math.abs(q.n.dot(n)) > 0.999 && q.at.distanceTo(at) < 0.5)
    if (w) w.pts.push(...t)
    else wins.push({ pts: t, n, at })
  }
  // 部屋の形の頂点（root の座標）
  const pos = room.geometry.getAttribute('position')
  const idx = room.geometry.index
  const count = idx ? idx.count : pos.count
  const ia = idx ? idx.array : null
  const xyz = new Float32Array(pos.count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(rm).toArray(xyz, i * 3)
  room.geometry.computeBoundingBox()
  const inside = room.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(rm)
  const move = new Map<number, THREE.Vector3>()
  const tri = [0, 0, 0]
  const rel = new THREE.Vector3()
  const r0 = new THREE.Vector3()
  for (const w of wins) {
    // 窓の真ん中・外向き・四角の 2 つの向きと半分の大きさ
    const c = w.pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(w.pts.length)
    const n = w.n.clone().multiplyScalar(Math.sign(w.n.dot(rel.subVectors(c, inside))) || 1)
    let edge: THREE.Vector3 | null = null
    for (const p of w.pts) {
      const e = p.clone().sub(w.pts[0])
      if (e.length() > 0.05 && (!edge || e.lengthSq() < edge.lengthSq())) edge = e
    }
    if (!edge) continue
    const axes = [edge.normalize(), new THREE.Vector3().crossVectors(n, edge).normalize()]
    const half = axes.map((a) => Math.max(...w.pts.map((p) => Math.abs(rel.subVectors(p, c).dot(a)))))
    const reach2 = (Math.hypot(half[0], half[1]) + 0.4) ** 2
    // 4 つの辺の面ごとに：わくの内側の壁の候補（深さが FRAME_DEPTH の中）と、それ以外（穴の壁。その頂点も覚える）
    const sides = [0, 1, 2, 3].map(() => ({
      cand: [] as [number[], number, number][],
      wall: new Set<number>(),
      frame: [] as number[],
      lo: Infinity,
      hi: -Infinity,
      other: [] as [number, number][],
    }))
    for (let k = 0; k < count; k += 3) {
      const i0 = (ia ? ia[k] : k) * 3
      const x = xyz[i0] - c.x
      const y = xyz[i0 + 1] - c.y
      const z = xyz[i0 + 2] - c.z
      if (x * x + y * y + z * z > reach2) continue
      r0.set(x, y, z)
      for (let j = 0; j < 3; j++) tri[j] = ia ? ia[k + j] : k + j
      for (let s = 0; s < 4; s++) {
        const a = axes[s >> 1]
        const b = axes[1 - (s >> 1)]
        const at = s & 1 ? -half[s >> 1] : half[s >> 1]
        // 先に 1 つ目の頂点だけで調べる（部屋の形は 14 万の三角形があるので）
        if (Math.abs(r0.dot(a) - at) > ON_PLANE) continue
        let on = true
        let dLo = Infinity
        let dHi = -Infinity
        for (const i of tri) {
          rel.fromArray(xyz, i * 3).sub(c)
          if (Math.abs(rel.dot(a) - at) > ON_PLANE || Math.abs(rel.dot(b)) > half[1 - (s >> 1)] + 0.1) on = false
          const d = -rel.dot(n)
          dLo = Math.min(dLo, d)
          dHi = Math.max(dHi, d)
        }
        if (!on) continue
        const side = sides[s]
        if (dLo >= FRAME_DEPTH[0] && dHi <= FRAME_DEPTH[1]) side.cand.push([[...tri], dLo, dHi])
        else {
          side.other.push([dLo, dHi])
          for (const i of tri) side.wall.add(i)
        }
        break
      }
    }
    sides.forEach((side) => {
      // 候補でも、穴の壁と頂点を共有する三角形は穴の壁の一部（殻の壁の小さな三角形が、わくの深さの中に収まっていることがある）。
      // つながりをたどって、穴の壁の側へ移す
      let changed = true
      while (changed) {
        changed = false
        side.cand = side.cand.filter(([t, lo, hi]) => {
          if (!t.some((i) => side.wall.has(i))) return true
          for (const i of t) side.wall.add(i)
          side.other.push([lo, hi])
          changed = true
          return false
        })
      }
      for (const [t, lo, hi] of side.cand) {
        side.frame.push(...t)
        side.lo = Math.min(side.lo, lo)
        side.hi = Math.max(side.hi, hi)
      }
    })
    sides.forEach((side, s) => {
      // 穴の壁が、わくの内側の壁と同じ深さに 1 mm より長く重なっている面だけ
      if (!side.frame.length || !side.other.some(([lo, hi]) => lo < side.hi - 0.001 && hi > side.lo + 0.001)) return
      const dir = axes[s >> 1].clone().multiplyScalar(s & 1 ? FRAME_NUDGE : -FRAME_NUDGE)
      for (const i of new Set(side.frame)) move.set(i, (move.get(i) ?? new THREE.Vector3()).add(dir))
    })
  }
  if (!move.size) return 0
  const back = new THREE.Matrix4().copy(rm).invert()
  for (const [i, dir] of move) {
    v.fromArray(xyz, i * 3).add(dir).applyMatrix4(back)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  pos.needsUpdate = true
  room.geometry.computeBoundingSphere()
  return move.size
}

/** shuttle-cabin.json を読む（無ければ控えめな値）。読み終わるまでは Suspense で待つ */
let metaCache: CabinMeta | null = null
let metaPromise: Promise<CabinMeta> | null = null
export function useCabinMeta(): CabinMeta {
  if (metaCache) return metaCache
  metaPromise ??= fetch(`${import.meta.env.BASE_URL}models/shuttle-cabin.json`)
    .then((r) => r.json() as Promise<CabinMeta>)
    .catch(() => ({ lightScale: { day: 20, dark: 1 }, exposure: 0.4 }))
    .then((m) => (metaCache = m))
  throw metaPromise
}
