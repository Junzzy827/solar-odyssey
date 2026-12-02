import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GLSL_NOISE } from './islandLook'
import { FIELDS, MUSEUM, ROADS, heightAt, seeded } from './islandLayout'
import { HOUSES, POLES, type House } from './islandTown'
import { leafClump } from './plantGeometry'
import { roadSamples } from './IslandProps'

// 島の動かない物（2）：町の家（瓦の寄棟屋根）・小屋（トタン）・ブロック塀・ガードレール・電柱と電線・畑、
// 公園の宇宙の博物館（白とガラスの丸い館、ドーム、ロケットの塔）。形はこのアプリのオリジナル。

/** 頂点の色を 1 色で塗る（まとめて 1 つの材質で描くため） */
function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const ng = g.index ? g.toNonIndexed() : g
  const n = ng.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3))
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
  return ng
}

/** 寄棟屋根（w × d、高さ rh、軒の出 o）。UV：軒にそって m、斜面を上へ m */
function hipRoof(w: number, d: number, rh: number, o: number) {
  const W = w / 2 + o
  const D = d / 2 + o
  const ridge = Math.max(0, W - D)
  const pos: number[] = []
  const uv: number[] = []
  const slope = Math.hypot(D, rh)
  const quad = (a: number[], b: number[], c: number[], dd: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...dd)
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud)
  }
  // 前と後ろ（台形）
  for (const s of [1, -1]) {
    const a = [-W, 0, s * D]
    const b = [W, 0, s * D]
    const c = [ridge, rh, 0]
    const dd = [-ridge, rh, 0]
    if (s > 0) quad(a, b, c, dd, [0, 0], [2 * W, 0], [W + ridge, slope], [W - ridge, slope])
    else quad(b, a, dd, c, [0, 0], [2 * W, 0], [W + ridge, slope], [W - ridge, slope])
  }
  // 左右（三角）
  for (const s of [1, -1]) {
    const a = [s * W, 0, D]
    const b = [s * W, 0, -D]
    const c = [s * ridge, rh, 0]
    const sl = Math.hypot(W - ridge, rh)
    if (s > 0) pos.push(...a, ...b, ...c)
    else pos.push(...b, ...a, ...c)
    uv.push(0, 0, 2 * D, 0, D, sl)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** 切妻のトタン屋根 */
function gableRoof(w: number, d: number, rh: number, o: number) {
  const W = w / 2 + o
  const D = d / 2 + o
  const pos = [-W, 0, D, W, 0, D, W, rh, 0, -W, 0, D, W, rh, 0, -W, rh, 0, W, 0, -D, -W, 0, -D, -W, rh, 0, W, 0, -D, -W, rh, 0, W, rh, 0]
  const s = Math.hypot(D, rh)
  const uv = [0, 0, 2 * W, 0, 2 * W, s, 0, 0, 2 * W, s, 0, s, 0, 0, 2 * W, 0, 2 * W, s, 0, 0, 2 * W, s, 0, s]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** 屋根の材質：瓦（青みの暗い灰、段の線）またはトタン（縦のすじ） */
function roofMaterial(kind: 'tile' | 'metal') {
  const m = new THREE.MeshStandardMaterial({ roughness: kind === 'tile' ? 0.55 : 0.5, metalness: kind === 'metal' ? 0.3 : 0.05, envMapIntensity: 0.9, side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRf;\nvarying vec3 vRw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRf = uv;\nvRw = (modelMatrix * vec4(position, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRf;\nvarying vec3 vRw;\n${GLSL_NOISE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float n = isl_noise(vRw.xz * 0.6) * 0.5 + isl_noise(vRw.xz * 3.0) * 0.5;
${
  kind === 'tile'
    ? `  // 瓦：段（斜面を上へ 0.3 m ごと）と、縦の波（0.3 m ごと）
  float row = fract(vRf.y / 0.3);
  float wave = 0.5 + 0.5 * sin(vRf.x / 0.3 * 6.2831);
  vec3 c = vec3(0.055, 0.065, 0.09) * (0.85 + 0.3 * wave) * (0.9 + 0.2 * n);
  c *= mix(0.55, 1.0, smoothstep(0.0, 0.12, row));
  c = mix(c, vec3(0.1, 0.1, 0.1), smoothstep(0.7, 0.9, isl_noise(vRw.xz * 0.25)) * 0.3);`
    : `  // トタン：縦のすじ、さび
  float rib = 0.5 + 0.5 * sin(vRf.x / 0.12 * 6.2831);
  vec3 c = vec3(0.2, 0.22, 0.25) * (0.8 + 0.3 * rib) * (0.9 + 0.2 * n);
  c = mix(c, vec3(0.22, 0.12, 0.06), smoothstep(0.65, 0.85, isl_noise(vRw.xz * 0.8 + 5.0)) * 0.5);`
}
  diffuseColor.rgb = c;
}`,
    )
  }
  m.customProgramCacheKey = () => `isl-roof-${kind}`
  return m
}

/** 壁の材質：暖かいベージュのしっくい・板壁に、窓の段（シェーダーで面のメートル座標から） */
function wallMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, envMapIntensity: 0.6 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;\nvarying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWw = (modelMatrix * vec4(position, 1.0)).xyz;\nvWn = normalize(mat3(modelMatrix) * normal);')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWw;\nvarying vec3 vWn;\n${GLSL_NOISE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  // 壁の横の座標（法線に直角な向き）
  vec3 t = normalize(vec3(-vWn.z, 0.0, vWn.x));
  float u = dot(vWw, t);
  float y = vWw.y;
  float n = isl_noise(vec2(u, y) * 0.8) * 0.5 + isl_noise(vec2(u, y) * 6.0) * 0.5;
  diffuseColor.rgb *= 0.88 + 0.2 * n;
  // 雨だれの汚れ（上から下へ）
  diffuseColor.rgb *= 1.0 - 0.18 * smoothstep(0.55, 0.8, isl_noise(vec2(u * 1.5, y * 0.08)));
  // 窓：横 1.8 m・高さ 1.2 m、1 階と 2 階（壁が縦向きのときだけ）
  if (abs(vWn.y) < 0.5 && diffuseColor.r > 0.25) {
    float cell = floor(u / 3.2);
    float has = step(0.35, isl_hash(vec2(cell, floor(y / 2.9))));
    vec2 q = vec2(fract(u / 3.2) * 3.2 - 1.6, mod(y - 0.2, 2.9) - 1.45);
    float win = step(abs(q.x), 0.85) * step(abs(q.y - 0.15), 0.6) * has;
    float frame = step(abs(q.x), 0.95) * step(abs(q.y - 0.15), 0.7) * has - win;
    float bar = (1.0 - step(0.04, abs(q.x))) * win;
    vec3 glass = mix(vec3(0.05, 0.07, 0.09), vec3(0.16, 0.2, 0.24), smoothstep(-0.6, 0.7, q.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.35, 0.36, 0.36), max(frame, bar));
  }
}`,
    )
  }
  m.customProgramCacheKey = () => 'isl-wall'
  return m
}

function houseParts(h: House) {
  const walls: THREE.BufferGeometry[] = []
  const tiles: THREE.BufferGeometry[] = []
  const metal: THREE.BufferGeometry[] = []
  const r = seeded(Math.round(h.x * 31 + h.z * 17))
  const base = Math.min(heightAt(h.x - h.w / 2, h.z - h.d / 2), heightAt(h.x + h.w / 2, h.z + h.d / 2), heightAt(h.x, h.z)) - 0.3
  const m = new THREE.Matrix4().makeRotationY(h.rot).setPosition(h.x, base, h.z)
  // 壁の色：暖かいベージュ〜白っぽい灰
  const beige = new THREE.Color().setRGB(0.42 + r() * 0.08, 0.39 + r() * 0.06, 0.33 + r() * 0.05)
  if (h.kind === 'shed') {
    const H = 3.2
    walls.push(paint(new THREE.BoxGeometry(h.w, H, h.d).translate(0, H / 2, 0), new THREE.Color(0.3, 0.32, 0.34)))
    const roof = gableRoof(h.w, h.d, 1.0, 0.35)
    roof.translate(0, H, 0)
    metal.push(roof)
  } else {
    const H = h.floors === 2 ? 5.8 : 3.0
    const foot = 0.5
    walls.push(paint(new THREE.BoxGeometry(h.w + 0.1, foot, h.d + 0.1).translate(0, foot / 2, 0), new THREE.Color(0.24, 0.24, 0.24)))
    walls.push(paint(new THREE.BoxGeometry(h.w, H, h.d).translate(0, foot + H / 2, 0), beige))
    const roof = hipRoof(h.w, h.d, h.d * 0.32, 0.75)
    roof.translate(0, foot + H, 0)
    tiles.push(roof)
    if (h.floors === 2) {
      // 2 階の家：1 階の上に、まわりの小さな屋根（ひさし）
      const skirt = hipRoof(h.w + 0.2, h.d + 0.2, 0.55, 0.9)
      skirt.translate(0, foot + 2.9, 0)
      tiles.push(skirt)
    }
  }
  for (const g of [...walls, ...tiles, ...metal]) g.applyMatrix4(m)
  return { walls, tiles, metal }
}

function Houses() {
  const parts = useMemo(() => {
    const walls: THREE.BufferGeometry[] = []
    const tiles: THREE.BufferGeometry[] = []
    const metal: THREE.BufferGeometry[] = []
    for (const h of HOUSES) {
      const p = houseParts(h)
      walls.push(...p.walls)
      tiles.push(...p.tiles)
      metal.push(...p.metal)
    }
    return {
      walls: mergeGeometries(walls)!,
      tiles: mergeGeometries(tiles)!,
      metal: mergeGeometries(metal)!,
      wallMat: wallMaterial(),
      tileMat: roofMaterial('tile'),
      metalMat: roofMaterial('metal'),
    }
  }, [])
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts])
  return (
    <>
      <mesh geometry={parts.walls} material={parts.wallMat} castShadow receiveShadow />
      <mesh geometry={parts.tiles} material={parts.tileMat} castShadow receiveShadow />
      <mesh geometry={parts.metal} material={parts.metalMat} castShadow receiveShadow />
    </>
  )
}

/** 町の坂道：左にガードレール、右にブロック塀（ところどころ） */
function RoadSide() {
  const geo = useMemo(() => {
    const road = ROADS[1]
    const s = roadSamples(road, 1)
    const rail: THREE.BufferGeometry[] = []
    const posts: THREE.BufferGeometry[] = []
    const block: THREE.BufferGeometry[] = []
    const galv = new THREE.Color(0.42, 0.44, 0.45)
    const conc = new THREE.Color(0.36, 0.35, 0.32)
    // ガードレール（左：道の西）。波形の板を 1 m ごとの箱でつなぐ
    for (let i = 2; i < s.length - 30; i++) {
      const a = s[i]
      const off = -(road.w / 2 + 0.5)
      const x = a.p.x + a.right.x * off
      const z = a.p.z + a.right.z * off
      const y = heightAt(x, z)
      const yaw = Math.atan2(a.dir.x, a.dir.z)
      for (const [dy, hh] of [
        [0.6, 0.12],
        [0.71, 0.08],
        [0.8, 0.12],
      ]) {
        const g = new THREE.BoxGeometry(0.05, hh, 1.02)
        g.rotateY(yaw)
        g.translate(x, y + dy, z)
        rail.push(paint(g, galv))
      }
      if (i % 2 === 0) {
        const p = new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8)
        p.translate(x - a.right.x * 0.12, y + 0.42, z - a.right.z * 0.12)
        posts.push(paint(p, galv))
      }
    }
    // ブロック塀（右）：家の前だけ、ところどころ
    const r = seeded(99)
    for (let i = 40; i < s.length - 5; i++) {
      if (Math.floor(i / 22) % 2 === 1) continue
      const a = s[i]
      const off = road.w / 2 + 1.3
      const x = a.p.x + a.right.x * off
      const z = a.p.z + a.right.z * off
      const y = heightAt(x, z)
      const hh = 1.2 + (Math.floor(i / 22) % 3) * 0.2
      const g = new THREE.BoxGeometry(0.18, hh, 1.02)
      g.rotateY(Math.atan2(a.dir.x, a.dir.z))
      g.translate(x, y + hh / 2 - 0.1, z)
      block.push(paint(g, conc.clone().multiplyScalar(0.92 + r() * 0.1)))
    }
    return mergeGeometries([...rail, ...posts, ...block])!
  }, [])
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, envMapIntensity: 0.8 })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBw = (modelMatrix * vec4(position, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBw;\n${GLSL_NOISE}`).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  // よごれ・さびの点（ブロック塀は目地）
  diffuseColor.rgb *= 0.85 + 0.25 * isl_noise(vBw.xz * 2.0 + vBw.y * 3.0);
  if (diffuseColor.r < 0.5) diffuseColor.rgb *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.03, abs(fract(vBw.y / 0.2) - 0.5) * 0.4));`,
      )
    }
    m.customProgramCacheKey = () => 'isl-roadside'
    return m
  }, [])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />
}

/** 電柱と電線 */
function Poles() {
  const data = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const tops: THREE.Vector3[][] = []
    const c = new THREE.Color(0.42, 0.41, 0.38)
    for (const [x, z] of POLES) {
      const y = heightAt(x, z)
      parts.push(paint(new THREE.CylinderGeometry(0.13, 0.19, 12, 8).translate(x, y + 6, z), c))
      // 腕木 2 本と、がいし
      for (const [h, w] of [
        [11.3, 1.6],
        [10.2, 1.2],
      ]) {
        parts.push(paint(new THREE.BoxGeometry(w, 0.1, 0.1).translate(x, y + h, z), c.clone().multiplyScalar(0.8)))
      }
      tops.push([-0.7, 0, 0.7].map((k) => new THREE.Vector3(x + k, y + 11.45, z)))
      tops[tops.length - 1].push(new THREE.Vector3(x, y + 10.3, z))
    }
    // 電線：となりの柱をたるませてつなぐ
    const wires: number[] = []
    for (let i = 0; i < tops.length - 1; i++) {
      for (let k = 0; k < tops[i].length; k++) {
        const a = tops[i][k]
        const b = tops[i + 1][k]
        const sag = a.distanceTo(b) * 0.025
        const n = 12
        for (let j = 0; j < n; j++) {
          const t0 = j / n
          const t1 = (j + 1) / n
          const p0 = a.clone().lerp(b, t0)
          const p1 = a.clone().lerp(b, t1)
          p0.y -= Math.sin(Math.PI * t0) * sag
          p1.y -= Math.sin(Math.PI * t1) * sag
          wires.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z)
        }
      }
    }
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3))
    return { poles: mergeGeometries(parts)!, wires: wg }
  }, [])
  useEffect(
    () => () => {
      data.poles.dispose()
      data.wires.dispose()
    },
    [data],
  )
  return (
    <>
      <mesh geometry={data.poles} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <lineSegments geometry={data.wires}>
        <lineBasicMaterial color="#2c2f33" transparent opacity={0.75} />
      </lineSegments>
    </>
  )
}

/** 畑：うねに並んだ野菜（葉の小さな株） */
function Crops() {
  const mesh = useMemo(() => {
    const geo = leafClump({ rx: 0.35, ry: 0.22, rz: 0.35, cy: 0.18, n: 10, size: 0.32, seed: 5, flat: 0.4 })
    const tex = (() => {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const g = c.getContext('2d')!
      g.fillStyle = 'rgb(120,170,80)'
      g.beginPath()
      g.ellipse(32, 32, 28, 18, 0.3, 0, Math.PI * 2)
      g.fill()
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    })()
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 })
    const items: THREE.Matrix4[] = []
    const r = seeded(31)
    const o = new THREE.Object3D()
    for (const f of FIELDS.slice(0, 2)) {
      const c = Math.cos(f.rot)
      const s = Math.sin(f.rot)
      for (let lx = -f.w / 2 + 1; lx < f.w / 2 - 1; lx += 0.9) {
        // 半分ほどのうねは何も植わっていない（土が見える）
        if (Math.floor(lx / 8 + f.x) % 3 === 0) continue
        for (let lz = -f.d / 2 + 1; lz < f.d / 2 - 1; lz += 0.55) {
          const x = f.x + lx * c - lz * s
          const z = f.z + lx * s + lz * c
          o.position.set(x + (r() - 0.5) * 0.1, heightAt(x, z) - 0.05, z)
          o.rotation.set(0, r() * 6.28, 0)
          o.scale.setScalar(0.7 + r() * 0.6)
          o.updateMatrix()
          items.push(o.matrix.clone())
        }
      }
    }
    const m = new THREE.InstancedMesh(geo, mat, items.length)
    items.forEach((mm, i) => {
      m.setMatrixAt(i, mm)
      m.setColorAt(i, new THREE.Color().setRGB(0.45 + r() * 0.15, 0.55 + r() * 0.15, 0.35))
    })
    m.receiveShadow = true
    m.castShadow = true
    return m
  }, [])
  useEffect(() => () => mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

// ---- 宇宙の博物館 ----
function Museum() {
  const h = useMemo(() => heightAt(MUSEUM.x, MUSEUM.z), [])
  const mats = useMemo(
    () => ({
      // 白は純白でなく、少し青寄り（観察メモ B）
      white: new THREE.MeshStandardMaterial({ color: '#e4e9ef', roughness: 0.45, envMapIntensity: 1.0 }),
      panel: new THREE.MeshStandardMaterial({ color: '#d5dbe1', roughness: 0.4, metalness: 0.2, envMapIntensity: 1.0 }),
      // ガラス：空を映して青い（#5e8db2）
      glass: new THREE.MeshStandardMaterial({ color: '#7aa6c8', roughness: 0.05, metalness: 0.6, envMapIntensity: 1.6 }),
      frame: new THREE.MeshStandardMaterial({ color: '#c9d0d6', roughness: 0.4, metalness: 0.4 }),
      dome: new THREE.MeshStandardMaterial({ color: '#cdd5dd', roughness: 0.3, metalness: 0.5, envMapIntensity: 1.2 }),
      rocket: new THREE.MeshStandardMaterial({ color: '#eef0f0', roughness: 0.4, envMapIntensity: 1.0 }),
    }),
    [],
  )
  const frames = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const R = MUSEUM.r + 0.15
    const n = 60
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      parts.push(new THREE.BoxGeometry(0.22, 13, 0.22).translate(Math.cos(a) * R, 6.5, Math.sin(a) * R).toNonIndexed())
    }
    for (const y of [4.3, 8.6]) {
      const t = new THREE.TorusGeometry(R, 0.14, 4, 90)
      t.rotateX(Math.PI / 2)
      t.translate(0, y, 0)
      parts.push(t.toNonIndexed())
    }
    return mergeGeometries(parts)!
  }, [])
  useEffect(
    () => () => {
      frames.dispose()
      Object.values(mats).forEach((m) => m.dispose())
    },
    [frames, mats],
  )
  const R = MUSEUM.r
  return (
    <group position={[MUSEUM.x, h - 0.2, MUSEUM.z]}>
      {/* 1 階の白い台 */}
      <mesh position-y={1.2} material={mats.white} castShadow receiveShadow>
        <cylinderGeometry args={[R + 3, R + 3, 2.4, 64]} />
      </mesh>
      {/* 丸いガラスの館と枠 */}
      <mesh position-y={2.4 + 6.5} material={mats.glass} castShadow>
        <cylinderGeometry args={[R, R, 13, 64, 1, true]} />
      </mesh>
      <mesh position-y={2.4} geometry={frames} material={mats.frame} castShadow />
      {/* 白い輪の屋根と、ドーム */}
      <mesh position-y={2.4 + 13.6} material={mats.white} castShadow receiveShadow>
        <cylinderGeometry args={[R + 4, R + 3, 1.6, 64]} />
      </mesh>
      <mesh position-y={2.4 + 14.4} material={mats.white} castShadow>
        <cylinderGeometry args={[R * 0.6, R * 0.7, 1.2, 48]} />
      </mesh>
      <mesh position-y={2.4 + 15.0} scale={[1, 0.6, 1]} material={mats.dome} castShadow>
        <sphereGeometry args={[R * 0.48, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 右（東）の白い棟：窓の帯 */}
      <group position={[R + 48, 0, -12]}>
        <mesh position-y={8} material={mats.panel} castShadow receiveShadow>
          <boxGeometry args={[80, 16, 40]} />
        </mesh>
        <mesh position={[0, 11.5, 20.05]} material={mats.glass}>
          <planeGeometry args={[72, 2.6]} />
        </mesh>
        <mesh position={[0, 4, 20.05]} material={mats.glass}>
          <planeGeometry args={[60, 3.2]} />
        </mesh>
      </group>
      {/* 左（西）の低い棟 */}
      <mesh position={[-R - 20, 3.5, 6]} material={mats.white} castShadow receiveShadow>
        <boxGeometry args={[36, 7, 26]} />
      </mesh>
      <mesh position={[-R - 20, 3.4, 19.05]} material={mats.glass}>
        <planeGeometry args={[30, 3.6]} />
      </mesh>
      {/* 入口のひさし */}
      <mesh position={[0, 4.2, R + 7]} material={mats.white} castShadow>
        <boxGeometry args={[18, 0.6, 9]} />
      </mesh>
      {/* ロケットの塔（博物館の右奥に立つ記念の実物大の模型。形はこのアプリのオリジナル） */}
      <group position={[R + 10, 0, -14]}>
        <mesh position-y={10} material={mats.white} castShadow>
          <cylinderGeometry args={[5, 6, 20, 24]} />
        </mesh>
        <mesh position-y={20 + 24} material={mats.rocket} castShadow>
          <cylinderGeometry args={[2.6, 2.8, 48, 20]} />
        </mesh>
        <mesh position-y={20 + 48 + 7} material={mats.rocket} castShadow>
          <coneGeometry args={[2.6, 14, 20]} />
        </mesh>
        {[0, 1, 2, 3].map((k) => (
          <group key={k} rotation-y={(k * Math.PI) / 2 + 0.6}>
            <mesh position={[3.6, 20 + 9, 0]} material={mats.rocket} castShadow>
              <cylinderGeometry args={[0.9, 1.1, 16, 12]} />
            </mesh>
            <mesh position={[3.6, 20 + 18.5, 0]} material={mats.rocket}>
              <coneGeometry args={[0.9, 3, 12]} />
            </mesh>
            <mesh position={[5.2, 20 + 3, 0]} material={mats.white} castShadow>
              <boxGeometry args={[2.4, 5, 0.3]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

export function IslandBuildings() {
  return (
    <>
      <Houses />
      <RoadSide />
      <Poles />
      <Crops />
      <Museum />
    </>
  )
}
