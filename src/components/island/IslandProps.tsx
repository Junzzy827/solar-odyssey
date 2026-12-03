import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { islandSurfaces, metricBoxUv } from './islandTextures'
import { ISLAND_PHOTO, photoMaterial, photoSet } from './IslandPhoto'
import { GLSL_NOISE } from './islandLook'
import { LIGHTHOUSE, PADS, ROADS, fbm, heightAt, seeded, type Road } from './islandLayout'
import { IslandBuildings } from './IslandBuildings'

// 島の動かない物（1）：道（コンクリートの坂・アスファルト）、石垣、灯台と鉄塔、湾の向こうの発射場。
// 町の家・電柱・ガードレール・畑・博物館は IslandBuildings。

// ---- 道 ----
/** 道の中心線（1 m ごと）。点、向き、右（進む向きに右手） */
export function roadSamples(road: Road, step = 1) {
  const curve = new THREE.CatmullRomCurve3(road.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
  const len = curve.getLength()
  const n = Math.max(2, Math.round(len / step))
  const out: { p: THREE.Vector3; dir: THREE.Vector3; right: THREE.Vector3; along: number }[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const p = curve.getPointAt(t)
    const dir = curve.getTangentAt(t).setY(0).normalize()
    out.push({ p, dir, right: new THREE.Vector3(-dir.z, 0, dir.x), along: t * len })
  }
  return out
}

function roadGeometry(road: Road) {
  const s = roadSamples(road)
  const across = 8
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i < s.length; i++) {
    for (let j = 0; j <= across; j++) {
      // 道の面の外に 0.5 m ずつ、土と砂利の肩（石垣・草との間をうめる）
      const u = (j / across - 0.5) * (road.w + 1)
      const x = s[i].p.x + s[i].right.x * u
      const z = s[i].p.z + s[i].right.z * u
      pos.push(x, heightAt(x, z) + 0.035, z)
      uv.push(u, s[i].along)
    }
  }
  for (let i = 0; i < s.length - 1; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j
      const b = a + across + 1
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('roadUv', new THREE.Float32BufferAttribute(uv, 2))
  // 焼いた絵（骨材のつぶと凹凸）用の UV：メートル
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** 写真の質感の道：実写のコンクリート（brushed_concrete）に、継ぎ目・ひび・肩の土だけを足す */
function photoRoadMaterial(kind: Road['kind'], w: number) {
  const m = photoMaterial(kind === 'concrete' ? 'brushed_concrete' : 'brushed_concrete', 2.2, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.6 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 roadUv;\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = roadUv;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRoad;\n${GLSL_NOISE}`).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
{
  vec2 p = vRoad;
  float hw = ${(w / 2).toFixed(2)};
  float n1 = isl_fbm(p * 0.09);
  float n3 = isl_noise(p * 6.0);
  // 絵の明るさを、参照の道（青みの明るい灰）に合わせる。大きなしみで場所ごとにむら
  diffuseColor.rgb *= vec3(1.05, 1.08, 1.12) * (0.85 + 0.3 * n1);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.68, 0.64), smoothstep(0.5, 0.8, isl_fbm(p * 0.21 + 3.0)) * 0.6);
  ${
    kind === 'concrete'
      ? `float jl = 1.0 - smoothstep(0.0, 0.02, abs(fract(p.y / 5.0 + 0.5) - 0.5) * 5.0);
  float jc = 1.0 - smoothstep(0.0, 0.015, abs(p.x));
  diffuseColor.rgb *= 1.0 - 0.6 * max(jl, jc);
  float crack = 1.0 - smoothstep(0.0, 0.004, abs(isl_noise(p * vec2(0.9, 0.5)) - 0.5));
  diffuseColor.rgb *= 1.0 - 0.4 * crack * smoothstep(0.6, 0.8, isl_noise(p * 0.7));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.1, 0.03), jl * smoothstep(0.55, 0.8, n3) * 0.8);`
      : `diffuseColor.rgb *= vec3(0.55, 0.58, 0.64);`
  }
  float shoulder = smoothstep(hw - 0.02, hw + 0.06, abs(p.x));
  vec3 dirt = mix(vec3(0.17, 0.15, 0.12), vec3(0.12, 0.14, 0.08), smoothstep(0.45, 0.75, n3));
  diffuseColor.rgb = mix(diffuseColor.rgb, dirt, shoulder);
}`,
    )
  }
  m.customProgramCacheKey = () => `isl-photo-road-${kind}-${w}`
  return m
}

function roadMaterial(kind: Road['kind'], w: number) {
  if (ISLAND_PHOTO) return photoRoadMaterial(kind, w)
  const sf = kind === 'concrete' ? islandSurfaces().concrete : islandSurfaces().asphalt
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: sf.map, bumpMap: sf.bump, bumpScale: 1.0 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 roadUv;\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = roadUv;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vRoad;\n${GLSL_NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 p = vRoad;
  float hw = ${(w / 2).toFixed(2)};
  float n1 = isl_fbm(p * 0.09);
  float n2 = isl_noise(p * 0.7);
  float n3 = isl_noise(p * 6.0);
  float edge = smoothstep(hw - 0.5, hw, abs(p.x));
  float shoulder = smoothstep(hw - 0.02, hw + 0.06, abs(p.x));
  vec3 c;
${
  kind === 'concrete'
    ? `  // コンクリートの板：継ぎ目（5 m ごとの横と、まん中の縦）、汚れ、ひび
  c = vec3(0.2, 0.195, 0.185) * (0.8 + 0.32 * n1) * (0.88 + 0.2 * n3);
  c = mix(c, vec3(0.11, 0.105, 0.095), smoothstep(0.5, 0.8, isl_fbm(p * 0.21 + 3.0)) * 0.7);
  c = mix(c, vec3(0.15, 0.14, 0.12), smoothstep(0.55, 0.75, isl_fbm(p * vec2(0.6, 0.05) + 8.0)) * 0.5);
  float jl = 1.0 - smoothstep(0.0, 0.025, abs(fract(p.y / 5.0 + 0.5) - 0.5) * 5.0);
  float jc = 1.0 - smoothstep(0.0, 0.02, abs(p.x));
  c *= 1.0 - 0.55 * max(jl, jc);
  float crack = 1.0 - smoothstep(0.0, 0.004, abs(isl_noise(p * vec2(0.9, 0.5)) - 0.5));
  c *= 1.0 - 0.35 * crack * smoothstep(0.6, 0.8, n2);
  // 継ぎ目とふちに草（黄緑）
  c = mix(c, vec3(0.07, 0.12, 0.03), max(jl, edge * 0.7) * smoothstep(0.5, 0.8, n3) * 0.8);`
    : `  // アスファルト：青みの灰、ひび、補修のあと、白い端の線
  c = vec3(0.085, 0.092, 0.108) * (0.85 + 0.3 * n1) * (0.9 + 0.2 * n3);
  float patchA = smoothstep(0.62, 0.66, isl_noise(p * vec2(0.35, 0.08) + 11.0));
  c = mix(c, vec3(0.05, 0.055, 0.065), patchA * 0.8);
  float crack = 1.0 - smoothstep(0.0, 0.015, abs(isl_noise(p * vec2(0.5, 0.25)) - 0.5));
  c *= 1.0 - 0.5 * crack * smoothstep(0.45, 0.7, n2);
  float line = (1.0 - smoothstep(0.05, 0.08, abs(abs(p.x) - (hw - 0.35)))) * smoothstep(0.25, 0.6, isl_noise(p * vec2(2.0, 0.3)));
  c = mix(c, vec3(0.42, 0.43, 0.44), line * 0.4);
  c = mix(c, vec3(0.08, 0.1, 0.05), edge * 0.5 * smoothstep(0.4, 0.7, n3));`
}
  // 肩：土と砂利と草
  vec3 dirt = mix(vec3(0.13, 0.11, 0.08), vec3(0.06, 0.1, 0.03), smoothstep(0.35, 0.65, n3));
  // 焼いた絵の色のむら（骨材のつぶ・しみ）をかける。絵の平均はおよそ 0.85
  c *= mix(diffuseColor.rgb * 1.18, vec3(1.0), shoulder);
  c = mix(c, dirt, shoulder);
  diffuseColor.rgb = c;
}`,
      )
  }
  m.customProgramCacheKey = () => `isl-road-${kind}-${w}`
  return m
}

function Roads() {
  const parts = useMemo(() => ROADS.map((r) => ({ geo: roadGeometry(r), mat: roadMaterial(r.kind, r.w) })), [])
  useEffect(
    () => () =>
      parts.forEach((p) => {
        p.geo.dispose()
        p.mat.dispose()
      }),
    [parts],
  )
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={p.mat} receiveShadow />
      ))}
    </>
  )
}

// ---- 石垣（灯台の坂の右） ----
function stoneGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 3)
  const pos = g.attributes.position
  const v = new THREE.Vector3()
  const r = seeded(seed)
  const sx = 0.85 + r() * 0.4
  const sy = 0.7 + r() * 0.3
  const sz = 0.75 + r() * 0.3
  const o = r() * 100
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const n = 1 + 0.18 * fbm(v.x * 1.3 + o, v.z * 1.3 + v.y * 0.9, 3)
    v.multiplyScalar(n)
    v.set(v.x * sx, v.y * sy, v.z * sz)
    // 前（-z）を少し平らに：積んだ面がそろう
    if (v.z < -0.55) v.z = -0.55 - (v.z + 0.55) * 0.3
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** 石の材質：ざらざら・小さなくぼみ・地衣類の白い点（石ごとに位置をずらす） */
let stoneMat: THREE.MeshStandardMaterial | null = null
function stoneMaterial() {
  if (stoneMat) return stoneMat
  if (ISLAND_PHOTO) {
    // 写真の質感：実写の石灰岩（rock_boulder_dry）を、石ごとに 3 方向から写して貼る（つなぎ目なし）
    const t = photoSet('rock_boulder_dry', 1)
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.7 })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rMap = { value: t.map }
      sh.uniforms.rNor = { value: t.normalMap }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSp;\nvarying vec3 vSn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSp = position * 0.55 + instanceMatrix[3].xyz * 0.37;\nvSn = normal;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rMap;\nuniform sampler2D rNor;\nvarying vec3 vSp;\nvarying vec3 vSn;').replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  vec3 bw = pow(abs(normalize(vSn)), vec3(4.0));
  bw /= bw.x + bw.y + bw.z;
  vec3 rc = texture2D(rMap, vSp.yz).rgb * bw.x + texture2D(rMap, vSp.xz).rgb * bw.y + texture2D(rMap, vSp.xy).rgb * bw.z;
  diffuseColor.rgb = rc * vec3(1.05, 1.05, 1.08);`,
      )
    }
    m.customProgramCacheKey = () => 'isl-stone-photo'
    stoneMat = m
    return m
  }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.25 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSp = position * 3.0 + instanceMatrix[3].xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSp;\n${GLSL_NOISE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float sn = isl_noise(vSp.xy * 2.0 + vSp.z) * 0.5 + isl_noise(vSp.yz * 7.0) * 0.5;
  diffuseColor.rgb *= 0.7 + 0.5 * sn;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.38, 0.33), smoothstep(0.75, 0.85, isl_noise(vSp.xz * 4.0 + vSp.y)) * 0.35);
  diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.75, 0.9, isl_noise(vSp.zx * 9.0));`,
    )
  }
  m.customProgramCacheKey = () => 'isl-stone'
  stoneMat = m
  return m
}

function StoneWall() {
  const data = useMemo(() => {
    const road = ROADS[0]
    const s = roadSamples(road, 0.5)
    const geos = [stoneGeometry(1), stoneGeometry(2), stoneGeometry(3), stoneGeometry(4), stoneGeometry(5)]
    const mats = geos.map(() => [] as THREE.Matrix4[])
    const cols = geos.map(() => [] as THREE.Color[])
    const r = seeded(808)
    const o = new THREE.Object3D()
    // 坂の中ほど（灯台のカットのカメラの少し手前）から上へ
    const L = s[s.length - 1].along
    const start = L * 0.42
    const end = L * 0.97
    const rows = [0.2, 0.5, 0.8, 1.08]
    for (const [ri, ry] of rows.entries()) {
      let a = start + ri * 0.25
      while (a < end) {
        const k = s[Math.min(s.length - 1, Math.round(a / 0.5))]
        const rad = 0.14 + r() * r() * 0.28
        // 上の段ほど、ところどころ欠ける
        const keep = ri < 3 || r() > 0.15
        // 終わりのほうは低くなる
        const tall = 1 - Math.max(0, (a - (end - 50)) / 50)
        if (keep && ry < 0.3 + tall * 0.9) {
          const off = road.w / 2 + 0.2 + rad * 0.4 + ri * 0.08 + (r() - 0.5) * 0.1
          const x = k.p.x + k.right.x * off
          const z = k.p.z + k.right.z * off
          const base = heightAt(k.p.x + k.right.x * (road.w / 2 + 0.2), k.p.z + k.right.z * (road.w / 2 + 0.2))
          o.position.set(x, base + ry + (r() - 0.5) * 0.16, z)
          // 石の前（-z）を道へ向ける
          o.rotation.set((r() - 0.5) * 0.3, Math.atan2(-k.right.x, -k.right.z) + (r() - 0.5) * 0.5, (r() - 0.5) * 0.3)
          o.scale.set(rad * (1 + r() * 0.3), rad * (0.85 + r() * 0.3), rad)
          o.updateMatrix()
          const gi = Math.floor(r() * geos.length)
          mats[gi].push(o.matrix.clone())
          // 暖かい灰、ところどころ白っぽい・苔で緑がかる
          const v = 0.75 + r() * 0.35
          const moss = r() < 0.1 ? 0.92 : 1
          cols[gi].push(new THREE.Color(0.36 * v * moss, 0.33 * v, 0.285 * v * moss))
        }
        a += rad * (1.45 + r() * 0.5)
      }
    }
    // 石垣の後ろ（上）を埋める土の帯：石のすき間から草地が見えないように
    return geos.map((g, i) => {
      const m = new THREE.InstancedMesh(g, stoneMaterial(), mats[i].length)
      mats[i].forEach((mm, j) => {
        m.setMatrixAt(j, mm)
        m.setColorAt(j, cols[i][j])
      })
      m.castShadow = true
      m.receiveShadow = true
      return m
    })
  }, [])
  useEffect(() => () => data.forEach((m) => m.dispose()), [data])
  return (
    <>
      {data.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  )
}

// ---- 灯台 ----
const WHITE = '#e9eef4'
function Lighthouse() {
  const h0 = useMemo(() => heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z), [])
  const tower = useMemo(() => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(2.7, 0),
      new THREE.Vector2(2.6, 0.5),
      new THREE.Vector2(2.35, 8),
      new THREE.Vector2(2.15, 14.2),
      new THREE.Vector2(2.6, 14.6),
      new THREE.Vector2(2.6, 15.0),
      new THREE.Vector2(0, 15.0),
    ]
    return new THREE.LatheGeometry(pts, 40)
  }, [])
  const white = useMemo(() => new THREE.MeshStandardMaterial({ color: WHITE, roughness: 0.6, envMapIntensity: 0.9 }), [])
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1d2a33', roughness: 0.08, metalness: 0.6, envMapIntensity: 1.2 }), [])
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2f33', roughness: 0.6 }), [])
  const rail = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const n = 28
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const p = new THREE.CylinderGeometry(0.03, 0.03, 1.0, 4)
      p.translate(Math.cos(a) * 2.5, 15.5, Math.sin(a) * 2.5)
      parts.push(p)
    }
    const ring = new THREE.TorusGeometry(2.5, 0.04, 4, 40)
    ring.rotateX(Math.PI / 2)
    ring.translate(0, 16.0, 0)
    parts.push(ring)
    // ランタンの縦の枠
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const p = new THREE.BoxGeometry(0.09, 2.2, 0.09)
      p.translate(Math.cos(a) * 1.62, 16.2, Math.sin(a) * 1.62)
      parts.push(p)
    }
    return mergeGeometries(parts.map((g) => g.toNonIndexed()))!
  }, [])
  const windows = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (const [y, a] of [
      [4.2, 0.2],
      [8.6, 2.9],
      [12.0, 0.4],
    ]) {
      const r = 2.5 - y * 0.026
      const w = new THREE.BoxGeometry(0.55, 0.9, 0.1)
      w.translate(0, 0, r)
      w.rotateY(a)
      w.translate(0, y, 0)
      parts.push(w)
    }
    const door = new THREE.BoxGeometry(1.2, 2.1, 0.1)
    door.translate(0, 1.05, 3.62)
    door.rotateY(Math.PI * 0.9)
    parts.push(door)
    return mergeGeometries(parts.map((g) => g.toNonIndexed()))!
  }, [])
  useEffect(
    () => () => {
      ;[tower, rail, windows].forEach((g) => g.dispose())
      ;[white, glass, dark].forEach((m) => m.dispose())
    },
    [tower, rail, windows, white, glass, dark],
  )
  return (
    // 1.5 倍：湾の向こうの崖の上からも、灯台の坂の下からも、主役として読める大きさに
    <group position={[LIGHTHOUSE.x, h0 - 0.3, LIGHTHOUSE.z]} scale={1.5}>
      <mesh geometry={tower} material={white} castShadow receiveShadow />
      {/* ランタン（ガラス）と丸い屋根 */}
      <mesh position-y={16.2} material={glass} castShadow>
        <cylinderGeometry args={[1.6, 1.6, 2.2, 20]} />
      </mesh>
      <mesh position-y={17.3} material={white} castShadow>
        <sphereGeometry args={[1.75, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position-y={19.25} material={white}>
        <sphereGeometry args={[0.28, 10, 8]} />
      </mesh>
      <mesh position-y={19.7} material={dark}>
        <cylinderGeometry args={[0.03, 0.03, 0.9, 4]} />
      </mesh>
      <mesh geometry={rail} material={white} castShadow />
      <mesh geometry={windows} material={dark} />
      {/* ふもとの小さな建物 */}
      <mesh position={[0.2, 1.7, 4.6]} rotation-y={0.25} material={white} castShadow receiveShadow>
        <boxGeometry args={[7.5, 3.4, 4.2]} />
      </mesh>
      <mesh position={[0.2, 3.5, 4.6]} rotation-y={0.25} material={white} castShadow>
        <boxGeometry args={[7.9, 0.25, 4.6]} />
      </mesh>
      <LowFence />
      <LatticeTower position={[13, 0, -11]} />
    </group>
  )
}

/** 灯台のまわりの低い柵（白い柱と横の手すり） */
function LowFence() {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const R = 17
    const n = 46
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      if (a > 2.2 && a < 2.55) continue
      const p = new THREE.BoxGeometry(0.1, 1.1, 0.1)
      p.translate(Math.cos(a) * R, 0.55, Math.sin(a) * R)
      parts.push(p.toNonIndexed())
    }
    for (const y of [0.55, 1.05]) {
      const t = new THREE.TorusGeometry(R, 0.035, 3, 80, Math.PI * 2 - 0.4)
      t.rotateX(Math.PI / 2)
      t.rotateY(-2.55)
      t.translate(0, y, 0)
      parts.push(t.toNonIndexed())
    }
    return mergeGeometries(parts)!
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial color="#dfe5ea" roughness={0.6} />
    </mesh>
  )
}

/** 白い格子の鉄塔（灯台の横の無線の塔） */
function latticeGeometry(height: number, base: number, top: number, levels: number, colorAt?: (y: number) => THREE.Color) {
  const parts: THREE.BufferGeometry[] = []
  const leg = (y: number) => base + (top - base) * (y / height)
  const corner = (y: number, i: number) => {
    const w = leg(y) / 2
    return new THREE.Vector3(i % 2 ? w : -w, y, i < 2 ? -w : w)
  }
  const strut = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const len = a.distanceTo(b)
    const g = new THREE.BoxGeometry(r, len, r)
    g.translate(0, len / 2, 0)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    g.applyQuaternion(q)
    g.translate(a.x, a.y, a.z)
    const ng = g.toNonIndexed()
    if (colorAt) {
      const c = colorAt((a.y + b.y) / 2)
      const col = new Float32Array(ng.attributes.position.count * 3)
      for (let i = 0; i < col.length; i += 3) {
        col[i] = c.r
        col[i + 1] = c.g
        col[i + 2] = c.b
      }
      ng.setAttribute('color', new THREE.BufferAttribute(col, 3))
    }
    ng.deleteAttribute('uv')
    return ng
  }
  const order = [0, 1, 3, 2]
  for (let l = 0; l < levels; l++) {
    const y0 = (l / levels) * height
    const y1 = ((l + 1) / levels) * height
    for (let k = 0; k < 4; k++) {
      const i = order[k]
      const j = order[(k + 1) % 4]
      parts.push(strut(corner(y0, i), corner(y1, i), base * 0.06))
      parts.push(strut(corner(y1, i), corner(y1, j), base * 0.035))
      parts.push(strut(corner(y0, i), corner(y1, j), base * 0.025))
    }
  }
  return mergeGeometries(parts)!
}

function LatticeTower({ position }: { position: [number, number, number] }) {
  const geo = useMemo(() => latticeGeometry(22, 2.6, 1.0, 8), [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={position} castShadow>
      <meshStandardMaterial color="#e6ebef" roughness={0.6} />
    </mesh>
  )
}

/** かすみを弱める（遠くの主役：発射場の塔や建物が、かすみに消えないように） */
function lightFog<M extends THREE.Material>(m: M, k: number): M {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#if defined( USE_FOG ) && defined( FOG_EXP2 )
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * ${k.toFixed(2)} );
#endif`)
  }
  m.customProgramCacheKey = () => `isl-lightfog-${k}`
  return m
}

/** 発射場の棟の壁：16 m ごとに暗い窓の帯、4 m ごとのパネルの継ぎ目、雨の筋（1 枚 = 16 m 四方） */
function facadeTexture() {
  const W = 64
  const H = 64
  const data = new Uint8Array(W * H * 4)
  const r = seeded(512)
  const streak = Array.from({ length: W }, () => r())
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 0.93 + (r() - 0.5) * 0.03
      if (x % 16 === 0) v *= 0.82
      if (y % 16 === 0) v *= 0.88
      // 窓の帯（高さ 2 m）
      if (y >= 40 && y < 48) v = 0.32 + (x % 4 === 0 ? 0.12 : 0) + r() * 0.04
      // 細い通気口の帯
      if (y >= 20 && y < 22) v *= 0.7
      // 上から下への薄い汚れの筋
      v *= 1 - streak[x] * 0.06 * (1 - y / H)
      const k = (y * W + x) * 4
      data[k] = data[k + 1] = Math.min(255, v * 255)
      data[k + 2] = Math.min(255, v * 252)
      data[k + 3] = 255
    }
  }
  const t = new THREE.DataTexture(data, W, H)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / 16, 1 / 16)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

// ---- 発射場（湾の向こうの低い岬） ----
function LaunchSite() {
  const parts = useMemo(() => {
    const stripe = (y: number) => (Math.floor(y / 9) % 2 ? new THREE.Color('#e9e9e6') : new THREE.Color('#c23a2c'))
    const big = latticeGeometry(96, 10, 6.5, 18, stripe)
    const small = latticeGeometry(62, 7, 5, 13, stripe)
    return { big, small }
  }, [])
  const facadeTex = useMemo(() => facadeTexture(), [])
  const buildings = useMemo(() => {
    const list: [number, number, number, number, number, boolean][] = [
      [1530, -2250, 70, 95, 50, true],
      [1460, -2215, 50, 20, 30, false],
      [1980, -2280, 40, 12, 20, false],
      [1260, -2190, 30, 14, 22, false],
      [1600, -2200, 34, 46, 30, true],
      [1660, -2240, 26, 28, 24, true],
      [1390, -2240, 40, 24, 26, false],
      [1330, -2160, 22, 16, 18, false],
      [1720, -2190, 30, 18, 20, false],
    ]
    return list.map(([x, z, w, h, d, tall]) => ({
      geo: metricBoxUv(new THREE.BoxGeometry(w, h, d), w, h, d),
      pos: [x, heightAt(x, z) + h / 2 - 0.5, z] as [number, number, number],
      tall,
    }))
  }, [])
  useEffect(() => () => buildings.forEach((b) => b.geo.dispose()), [buildings])
  const mats = useMemo(
    () => ({
      tower: lightFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 0.3),
      white: lightFog(new THREE.MeshStandardMaterial({ color: '#d8dbdc', roughness: 0.55 }), 0.25),
      orange: new THREE.MeshStandardMaterial({ color: '#c9864a', roughness: 0.6 }),
      // 整備塔：かすみをさらに弱く（町の坂の遠くの地平線で、白い縦の線として読めるように）
      tall: lightFog(new THREE.MeshStandardMaterial({ color: '#e2e4e3', roughness: 0.5 }), 0.08),
      gray: lightFog(new THREE.MeshStandardMaterial({ color: '#9aa0a4', roughness: 0.8 }), 0.55),
      facade: lightFog(new THREE.MeshStandardMaterial({ map: facadeTex, color: '#d4d7d8', roughness: 0.6 }), 0.25),
      facadeTall: lightFog(new THREE.MeshStandardMaterial({ map: facadeTex, color: '#dcdfe0', roughness: 0.55 }), 0.1),
      pad: new THREE.MeshStandardMaterial({ color: '#8d8f8a', roughness: 0.95 }),
    }),
    [],
  )
  useEffect(
    () => () => {
      parts.big.dispose()
      parts.small.dispose()
      Object.values(mats).forEach((m) => m.dispose())
    },
    [parts, mats],
  )
  return (
    <>
      {PADS.map((p, i) => {
        const h = heightAt(p.x, p.z)
        return (
          <group key={i} position={[p.x, h, p.z]}>
            <mesh rotation-x={-Math.PI / 2} position-y={0.1} material={mats.pad} receiveShadow>
              <circleGeometry args={[60, 32]} />
            </mesh>
            <mesh geometry={p.big ? parts.big : parts.small} material={mats.tower} position={[p.big ? -14 : -11, 0, 0]} castShadow />
            {/* 屋根の付いたもう 1 本の塔（避雷の塔） */}
            <mesh geometry={p.big ? parts.small : parts.small} material={mats.tower} position={[p.big ? 26 : 22, 0, 12]} scale={[0.5, 1.15, 0.5]} castShadow />
            {p.big && <Rocket />}
            {/* 白い整備塔（遠くの町からも、白い縦の線として見える。参照の発射場の主役） */}
            {p.big && (
              <mesh position={[8, 75, -10]} material={mats.tall} castShadow>
                <boxGeometry args={[14, 150, 14]} />
              </mesh>
            )}
          </group>
        )
      })}
      {/* 発射場の建物：パネルの継ぎ目・窓の帯・屋上の縁のある白い棟（ただの白い箱に見えないように） */}
      {buildings.map((b, i) => (
        <mesh key={i} geometry={b.geo} position={b.pos} material={b.tall ? mats.facadeTall : mats.facade} castShadow receiveShadow />
      ))}
      {/* 燃料のタンク（縦の円柱に丸い屋根） */}
      {[0, 1, 2].map((i) => {
        const x = 1800 + i * 26
        const z = -2230
        const y = heightAt(x, z)
        return (
          <group key={'t' + i} position={[x, y, z]}>
            <mesh position-y={8} material={mats.white} castShadow>
              <cylinderGeometry args={[8, 8, 16, 20]} />
            </mesh>
            <mesh position-y={16} material={mats.white} scale={[1, 0.35, 1]}>
              <sphereGeometry args={[8, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            </mesh>
            <mesh position-y={4} material={mats.gray}>
              <cylinderGeometry args={[8.05, 8.05, 0.8, 20]} />
            </mesh>
          </group>
        )
      })}
    </>
  )
}

/** 発射台のロケット（白い本体、2 本の補助ロケット）。形はこのアプリのオリジナル */
function Rocket() {
  return (
    <group>
      <mesh position-y={36} castShadow>
        <cylinderGeometry args={[2.8, 2.8, 64, 16]} />
        <meshStandardMaterial color="#f0f0ea" roughness={0.5} />
      </mesh>
      <mesh position-y={72} castShadow>
        <coneGeometry args={[2.8, 9, 16]} />
        <meshStandardMaterial color="#f0f0ea" roughness={0.5} />
      </mesh>
      {[-1, 1].map((k) => (
        <group key={k} position={[k * 3.8, 0, 0]}>
          <mesh position-y={10}>
            <cylinderGeometry args={[1.1, 1.1, 18, 10]} />
            <meshStandardMaterial color="#eceae2" roughness={0.5} />
          </mesh>
          <mesh position-y={21}>
            <coneGeometry args={[1.1, 4, 10]} />
            <meshStandardMaterial color="#eceae2" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function IslandProps() {
  return (
    <>
      <Roads />
      <StoneWall />
      <Lighthouse />
      <LaunchSite />
      <IslandBuildings />
    </>
  )
}

export { latticeGeometry }
