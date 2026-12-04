import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { ui } from '../../i18n'
import { useLang } from '../../i18n/lang'
import { lowMemory } from '../../state/quality'
import { DUNE, LIFEGUARDS, WALKOVER, WALKOVERS, duneH, walkoverH } from './townLayout'
import { signTexture } from './earthSigns'
import { splitInstancesX } from './townPerf'

// フロリダの浜らしさ（junji 2026-11-30「実際のフロリダの町を調べたうえで、エッセンスを取り入れる」）。
// 調べた本物の浜（ココアビーチ・ケープカナベラル国立海浜公園・UF/IFAS の砂丘の植物）にならって：
// ・町と砂浜のあいだに低い砂丘。海側が急で陸側がゆるやか
// ・砂丘にはシーオーツ（葉 30〜60 cm、穂は 1.5〜2.4 m で夏に金色）、陸側にシーグレープ（丸い葉の低い木）
// ・砂丘を守る木の砂よけ柵と、砂丘をまたいで砂浜へ下りる木道
// ・砂浜にはパステル色のライフガード小屋

const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const X0 = -170
const X1 = 230

/** 木道の上か近く（植物・柵を置かない） */
const nearWalk = (x: number, pad = 2) => WALKOVERS.some((w) => Math.abs(x - w) < WALKOVER.half + pad)

/** 砂丘の砂（帯状の面を砂丘の高さに曲げる） */
function DuneSand() {
  const geo = useMemo(() => {
    const W = X1 - X0
    const D = DUNE.z1 - DUNE.z0
    const g = new THREE.PlaneGeometry(W, D, Math.round(W / 1.5), 14).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, 0, (DUNE.z0 + DUNE.z1) / 2)
    const p = g.attributes.position
    const col: number[] = []
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const h = duneH(x, z)
      p.setY(i, 0.035 + h)
      // 高い所ほど乾いた白い砂、ふもとは少し灰色がかった砂
      const k = h / DUNE.h
      c.setRGB(0.66 + 0.06 * k, 0.6 + 0.06 * k, 0.47 + 0.06 * k)
      col.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  )
}

/** シーオーツの株（細い葉が 9 枚と、金色の穂の茎が 2 本）。高さ 1 ≒ 1 m */
function oatGeometry() {
  const pos: number[] = []
  const col: number[] = []
  const leaf = [0.36, 0.45, 0.22]
  const leafTip = [0.6, 0.62, 0.36]
  const stem = [0.7, 0.62, 0.42]
  const seed = [0.82, 0.66, 0.38]
  const tri = (a: number[], b: number[], c: number[], ca: number[], cb: number[], cc: number[]) => {
    pos.push(...a, ...b, ...c)
    col.push(...ca, ...cb, ...cc)
  }
  // 葉：根もとから外へ反って、先が細い
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + k * 0.7
    const L = 0.45 + (k % 3) * 0.12
    const out = 0.35 + (k % 4) * 0.1
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    const w = 0.025
    let prev = [0, 0, 0]
    for (let s = 1; s <= 3; s++) {
      const u = s / 3
      const p = [dx * out * L * u * u, L * (u - 0.25 * u * u), dz * out * L * u * u]
      const wa = w * (1 - (u - 1 / 3))
      const wb = w * (1 - u)
      const sx = -dz
      const sz = dx
      const t0 = s === 1 ? leaf : leafTip
      tri([prev[0] - sx * wa, prev[1], prev[2] - sz * wa], [prev[0] + sx * wa, prev[1], prev[2] + sz * wa], [p[0] + sx * wb, p[1], p[2] + sz * wb], leaf, leaf, t0)
      tri([prev[0] - sx * wa, prev[1], prev[2] - sz * wa], [p[0] + sx * wb, p[1], p[2] + sz * wb], [p[0] - sx * wb, p[1], p[2] - sz * wb], leaf, t0, t0)
      prev = p
    }
  }
  // 穂の茎（高く、少し傾いて、先にたれた金色の穂）
  for (let k = 0; k < 2; k++) {
    const a = k * 2.4 + 0.5
    const H = 1.35 + k * 0.3
    const lx = Math.cos(a) * 0.12
    const lz = Math.sin(a) * 0.12
    const w = 0.012
    tri([-w, 0, 0], [w, 0, 0], [lx + w, H, lz], stem, stem, stem)
    tri([-w, 0, 0], [lx + w, H, lz], [lx - w, H, lz], stem, stem, stem)
    // 穂：茎の上半分に、平たい小穂を左右にたらす
    for (let s = 0; s < 7; s++) {
      const u = 0.62 + s * 0.055
      const cx = lx * u
      const cy = H * u
      const cz = lz * u
      const side = s % 2 ? 1 : -1
      const ex = Math.cos(a + side * 1.2) * 0.09
      const ez = Math.sin(a + side * 1.2) * 0.09
      tri([cx, cy, cz], [cx + ex, cy - 0.1, cz + ez], [cx + ex * 0.6, cy - 0.01, cz + ez * 0.6], seed, seed, seed)
      tri([cx, cy, cz], [cx + ex * 0.6, cy - 0.01, cz + ez * 0.6], [cx + ex * 0.2, cy + 0.05, cz + ez * 0.2], seed, seed, seed)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  // 草は上向きの法線にそろえる（細い板の裏表で明るさが変わらないように）
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3)
  return g
}

/** 風でゆれる（高い所ほど大きく）。onBeforeCompile で頂点をずらす */
function swayMaterial(mat: THREE.MeshStandardMaterial, time: { value: number }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float hh = max(position.y, 0.0);
        float gust = sin(uTime * 1.7 + ip.x * 0.35 + ip.z * 0.2) * 0.6 + sin(uTime * 3.1 + ip.x * 0.9) * 0.25;
        transformed.x += gust * 0.09 * hh * hh;
        transformed.z += gust * 0.05 * hh * hh;`,
      )
  }
  mat.customProgramCacheKey = () => 'earth-sway'
  return mat
}

/** 砂丘の草（シーオーツ）とシーグレープ */
function DunePlants() {
  const time = useMemo(() => ({ value: 0 }), [])
  useFrame(({ clock }) => (time.value = clock.elapsedTime))
  const { oats, grapes } = useMemo(() => {
    const r = rand(311)
    const small = lowMemory()
    const N = small ? 900 : 2400
    const oatsG = oatGeometry()
    const oatMat = swayMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), time)
    const oats = new THREE.InstancedMesh(oatsG, oatMat, N)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const v = new THREE.Vector3()
    const sc = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    let n = 0
    for (let tries = 0; n < N && tries < N * 6; tries++) {
      const x = X0 + r() * (X1 - X0)
      const z = DUNE.z0 + 1 + r() * (DUNE.z1 - DUNE.z0 - 2)
      if (nearWalk(x)) continue
      const h = duneH(x, z)
      // 砂丘の上ほど多く（ふもとの平らな所はまばら）
      if (h < DUNE.h * 0.12 || r() > h / DUNE.h + 0.3) continue
      const s = 0.8 + r() * 0.55
      q.setFromAxisAngle(up, r() * Math.PI * 2)
      oats.setMatrixAt(n++, m.compose(v.set(x, 0.03 + h - 0.04, z), q, sc.set(s, s * (0.85 + r() * 0.35), s)))
    }
    oats.count = n
    // シーグレープ：砂丘の陸側のふもとに、丸くこんもりした低い木
    const NG = small ? 90 : 220
    const gG = new THREE.IcosahedronGeometry(1, 3)
    const gp = gG.attributes.position
    for (let i = 0; i < gp.count; i++) {
      v.fromBufferAttribute(gp, i)
      const k = 1 + 0.1 * Math.sin(v.x * 9.1 + v.z * 6.3) + 0.08 * Math.sin(v.y * 13.7 + v.x * 5.1) + 0.05 * Math.sin(v.z * 21 + v.y * 17)
      gp.setXYZ(i, v.x * k, Math.max(-0.2, v.y) * k, v.z * k)
    }
    gG.computeVertexNormals()
    const grapes = new THREE.InstancedMesh(gG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), NG)
    const c = new THREE.Color()
    let g = 0
    let lastX = 0
    let lastZ = 0
    for (let tries = 0; g < NG && tries < NG * 8; tries++) {
      // 3 つ前後の丸いかたまりで 1 本の木に見えるよう、近くにまとめて置く
      const x = (g % 3 === 0 ? X0 + r() * (X1 - X0) : lastX + (r() - 0.5) * 2.6)
      const z = g % 3 === 0 ? DUNE.z0 + 0.5 + r() * 5 : lastZ + (r() - 0.5) * 1.6
      if (nearWalk(x, 3)) continue
      if (g % 3 === 0) {
        lastX = x
        lastZ = z
      }
      const w = 0.7 + r() * 0.8
      q.setFromAxisAngle(up, r() * Math.PI * 2)
      grapes.setMatrixAt(g, m.compose(v.set(x, 0.03 + duneH(x, z), z), q, sc.set(w, w * (0.5 + r() * 0.25), w * (0.8 + r() * 0.3))))
      grapes.setColorAt(g++, c.setHSL(0.22 + r() * 0.06, 0.38, 0.27 + r() * 0.07))
    }
    grapes.count = g
    // 草（シーオーツ）は細い葉なので影は落とさない（2,400 本 × 116 三角形を毎コマ影にも描いていた）
    oats.castShadow = false
    oats.receiveShadow = true
    grapes.castShadow = true
    grapes.receiveShadow = true
    // 浜辺は町と同じくらい横に長いので、x で区切って画面の外の分は描かないようにする
    return { oats: splitInstancesX(oats, 12), grapes: splitInstancesX(grapes, 8) }
  }, [time])
  useEffect(
    () => () => {
      for (const im of [oats[0], grapes[0]]) {
        im.geometry.dispose()
        ;(im.material as THREE.Material).dispose()
      }
    },
    [oats, grapes],
  )
  return (
    <>
      {[...oats, ...grapes].map((im) => (
        <primitive key={im.uuid} object={im} />
      ))}
    </>
  )
}

/** 砂よけの柵（細い板を針金でつないだ、フロリダの浜でよく見る柵）。砂丘の海側のふもとに */
function SandFence() {
  const { geo, mat } = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = 256
    cv.height = 128
    const g = cv.getContext('2d')!
    g.clearRect(0, 0, 256, 128)
    for (let i = 0; i < 16; i++) {
      const x = i * 16 + 3
      g.fillStyle = ['#9c7b58', '#8e6f4f', '#a88763'][i % 3]
      g.fillRect(x, 8 + (i % 2) * 3, 8, 120)
    }
    g.fillStyle = '#5a5550'
    g.fillRect(0, 30, 256, 2)
    g.fillRect(0, 96, 256, 2)
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 })
    // 10 m ずつの区切り。木道のところはあける。少しずつ向きをずらして、ゆるいジグザグに
    const parts: THREE.BufferGeometry[] = []
    const z0 = DUNE.z1 + 0.6
    for (let x = X0; x < X1; x += 10) {
      if (nearWalk(x + 5, 6)) continue
      const p = new THREE.PlaneGeometry(10, 1.1)
      const uv = p.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 10 * 0.62)
      p.rotateX(-0.08).rotateY(Math.sin(x * 0.37) * 0.06).translate(x + 5, 0.55, z0 + Math.sin(x * 0.13) * 0.4)
      parts.push(p)
    }
    const geo = mergeGeoms(parts)
    return { geo, mat }
  }, [])
  useEffect(
    () => () => {
      geo.dispose()
      mat.map?.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />
}

/** いくつかの面を 1 つにまとめる（位置・法線・uv だけ） */
function mergeGeoms(parts: THREE.BufferGeometry[]) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (const g of parts) {
    const base = pos.length / 3
    pos.push(...(g.attributes.position.array as Float32Array))
    nor.push(...(g.attributes.normal.array as Float32Array))
    uv.push(...(g.attributes.uv.array as Float32Array))
    for (const i of g.index!.array as Uint16Array) idx.push(base + i)
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  out.setIndex(idx)
  return out
}

/** 砂丘をまたぐ木道（板の床・柱・手すり）。床の高さは walkoverH と同じ */
function Walkovers() {
  const parts = useMemo(() => {
    const a = DUNE.z0 - WALKOVER.ramp
    const b = DUNE.z1 + WALKOVER.ramp
    const out: { p: [number, number, number]; s: [number, number, number]; rx: number; post?: boolean }[] = []
    for (const wx of WALKOVERS) {
      for (let z = a; z < b - 0.01; z += 1) {
        const y0 = walkoverH(wx, z + 0.001)!
        const y1 = walkoverH(wx, Math.min(b - 0.001, z + 1))!
        const rx = Math.atan2(y1 - y0, 1)
        const ym = (y0 + y1) / 2
        out.push({ p: [wx, ym - 0.05, z + 0.5], s: [WALKOVER.half * 2, 0.08, Math.hypot(1, y1 - y0) + 0.02], rx })
        // 手すり（床から 0.95 m）
        for (const side of [-1, 1]) out.push({ p: [wx + side * (WALKOVER.half - 0.04), ym + 0.9, z + 0.5], s: [0.07, 0.07, Math.hypot(1, y1 - y0) + 0.02], rx })
        // 柱（2 m ごと。地面から手すりまで）
        if (Math.round(z - a) % 2 === 0) {
          for (const side of [-1, 1]) {
            const x = wx + side * (WALKOVER.half - 0.04)
            const g = 0.03 + duneH(x, z)
            const top = y0 + 0.95
            out.push({ p: [x, (g + top) / 2 - 0.2, z], s: [0.11, top - g + 0.4, 0.11], rx: 0, post: true })
          }
        }
      }
    }
    return out
  }, [])
  // 板・手すり・柱は全部同じ箱なので、1 つの InstancedMesh で描く（描く回数を 2 回に）
  const meshes = useMemo(() => {
    const box = new THREE.BoxGeometry(1, 1, 1)
    const make = (list: typeof parts, color: string) => {
      const im = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color, roughness: 0.95 }), list.length)
      const m = new THREE.Matrix4()
      const q = new THREE.Quaternion()
      const e = new THREE.Euler()
      list.forEach((k, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(...k.p), q.setFromEuler(e.set(-k.rx, 0, 0)), new THREE.Vector3(...k.s))))
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
      return im
    }
    return [make(parts.filter((k) => !k.post), '#a7957c'), make(parts.filter((k) => k.post), '#8a7962')]
  }, [parts])
  useEffect(
    () => () => {
      meshes[0].geometry.dispose()
      for (const im of meshes) (im.material as THREE.Material).dispose()
    },
    [meshes],
  )
  return (
    <>
      <primitive object={meshes[0]} />
      <primitive object={meshes[1]} />
    </>
  )
}

/** ライフガードの小屋（パステル色。足の上の小屋・海側の窓・陸側のスロープ・旗） */
function Lifeguards() {
  useLang()
  const sign = useMemo(() => signTexture([{ text: ui().earthTown.world.lifeguard, size: 120, bold: true, color: '#d8343a' }], 1024, 200, '#ffffff'), [])
  useEffect(() => () => sign.dispose(), [sign])
  return (
    <group>
      {LIFEGUARDS.map((g) => (
        <group key={g.x} position={[g.x, 0.03, g.z]} rotation-y={g.yaw}>
          {[-1, 1].map((sx) =>
            [-1, 1].map((sz) => (
              <mesh key={`${sx}${sz}`} position={[sx * 1.05, 0.95, sz * 1.05]} castShadow>
                <boxGeometry args={[0.14, 1.9, 0.14]} />
                <meshStandardMaterial color="#e9e4da" roughness={0.9} />
              </mesh>
            )),
          )}
          <mesh position={[0, 1.95, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.9, 0.14, 2.9]} />
            <meshStandardMaterial color="#d9d2c4" roughness={0.9} />
          </mesh>
          <mesh position={[0, 2.95, -0.1]} castShadow receiveShadow>
            <boxGeometry args={[2.3, 1.85, 2.0]} />
            <meshStandardMaterial color={g.color} roughness={0.7} />
          </mesh>
          {/* 海側の窓（黒っぽいガラス）と看板 */}
          <mesh position={[0, 3.1, 0.91]}>
            <boxGeometry args={[1.9, 0.75, 0.02]} />
            <meshStandardMaterial color="#1f2d38" roughness={0.15} metalness={0.4} />
          </mesh>
          <mesh position={[0, 2.38, 0.915]}>
            <planeGeometry args={[1.9, 0.37]} />
            <meshStandardMaterial map={sign} roughness={0.8} />
          </mesh>
          {/* ななめの屋根 */}
          <mesh position={[0, 4.02, -0.1]} rotation-x={-0.12} castShadow>
            <boxGeometry args={[2.8, 0.12, 2.6]} />
            <meshStandardMaterial color="#fbfaf6" roughness={0.6} />
          </mesh>
          {/* 陸側のスロープ */}
          <mesh position={[0, 1.0, -2.85]} rotation-x={-0.52} castShadow receiveShadow>
            <boxGeometry args={[0.9, 0.08, 3.8]} />
            <meshStandardMaterial color="#d9d2c4" roughness={0.9} />
          </mesh>
          {/* 旗 */}
          <mesh position={[1.2, 4.6, 1.2]}>
            <cylinderGeometry args={[0.03, 0.03, 2.2, 6]} />
            <meshStandardMaterial color="#cfd3d6" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[1.55, 5.45, 1.2]}>
            <planeGeometry args={[0.7, 0.45]} />
            <meshStandardMaterial color="#e5c23a" side={THREE.DoubleSide} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** フロリダの浜：砂丘・草・柵・木道・ライフガード小屋 */
export function FloridaBeach() {
  return (
    <group>
      <DuneSand />
      <DunePlants />
      <SandFence />
      <Walkovers />
      <Lifeguards />
    </group>
  )
}
