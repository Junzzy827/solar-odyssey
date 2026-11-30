import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { ui } from '../../i18n'
import { useLang } from '../../i18n/lang'
import { BEACH, ROAD, WELCOME, trees } from './townLayout'
import { signTexture } from './earthSigns'

// フロリダの海辺（junji 2026-11-30「雰囲気をフロリダに寄せて」）：南の砂浜と海、ヤシの木、町の入口の看板。

/** 砂浜・浅い海・深い海と、波打ちぎわの白い泡 */
export function Coast() {
  const foam = useRef<THREE.MeshBasicMaterial>(null)
  const sea = useRef<THREE.Mesh>(null)
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    if (foam.current) foam.current.opacity = 0.45 + 0.25 * Math.sin(t * 0.9)
    // 深い海は水平線まで（カメラの左右についていく）
    if (sea.current) sea.current.position.x = camera.position.x
  })
  const W = 1400
  return (
    <group>
      {/* 砂浜 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, (BEACH.sand + BEACH.water + 6) / 2]} receiveShadow>
        <planeGeometry args={[W, BEACH.water + 6 - BEACH.sand]} />
        <meshStandardMaterial color="#efe0bd" roughness={1} />
      </mesh>
      {/* 広場から砂浜への板の道 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, (52 + BEACH.sand + 14) / 2]} receiveShadow>
        <planeGeometry args={[3.2, BEACH.sand + 14 - 52]} />
        <meshStandardMaterial color="#b99a74" roughness={0.9} />
      </mesh>
      {/* 浅い海（エメラルド）と、波打ちぎわの泡 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, BEACH.water + 30]}>
        <planeGeometry args={[W, 70]} />
        <meshStandardMaterial color="#3fbfc0" roughness={0.2} metalness={0.05} transparent opacity={0.92} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, BEACH.water + 0.8]}>
        <planeGeometry args={[W, 2.2]} />
        <meshBasicMaterial ref={foam} color="#ffffff" transparent opacity={0.6} depthWrite={false} />
      </mesh>
      {/* 深い海（水平線まで） */}
      <mesh ref={sea} rotation-x={-Math.PI / 2} position={[0, 0.04, BEACH.water + 60 + 1800]}>
        <planeGeometry args={[6000, 3600]} />
        <meshStandardMaterial color="#1f6f9a" roughness={0.18} metalness={0.1} />
      </mesh>
    </group>
  )
}

/** ヤシの葉 1 枚（根もとから外へのび、先がたれる細い葉）。長さ 1、+x へのびる */
function frondGeometry() {
  const n = 8
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const w = 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.02
    const y = 0.25 * u - 0.75 * u * u
    // まん中の筋で少し折れた形（左右が下がる）
    pos.push(u, y - w * 0.35, -w, u, y + 0.02, 0, u, y - w * 0.35, w)
    if (i < n) {
      const a = i * 3
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** ヤシの木（歩道ぞいと海辺）。幹は少しかたむき、てっぺんに葉が 9 枚 */
export function Palms() {
  const list = useMemo(() => trees().filter((t) => t.palm), [])
  const { trunk, leaves } = useMemo(() => {
    const H = 7.5
    const trunkG = new THREE.CylinderGeometry(0.17, 0.27, H, 8, 6).translate(0, H / 2, 0)
    // 幹をゆるく曲げる（上ほど +x へ）
    const p = trunkG.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / H
      p.setX(i, p.getX(i) + y * y * 0.9)
      // 節の段々
      const ring = 1 + 0.06 * Math.abs(Math.sin(p.getY(i) * 5))
      p.setX(i, p.getX(i) * ring)
      p.setZ(i, p.getZ(i) * ring)
    }
    trunkG.computeVertexNormals()
    const fG = frondGeometry()
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#9b8466', roughness: 1 }), list.length)
    const FR = 9
    const leaves = new THREE.InstancedMesh(fG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide }), list.length * FR)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const c = new THREE.Color()
    const v = new THREE.Vector3()
    list.forEach((t, i) => {
      const lean = (i * 2.399) % (Math.PI * 2)
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), lean)
      const s = t.s
      m.compose(v.set(t.x, 0, t.z), q, new THREE.Vector3(s, s * (0.9 + ((i * 7) % 5) * 0.06), s))
      trunk.setMatrixAt(i, m)
      // てっぺん（幹の曲がりの先）
      const top = new THREE.Vector3(0.9, H * (0.9 + ((i * 7) % 5) * 0.06), 0).multiply(new THREE.Vector3(s, s, s)).applyQuaternion(q)
      for (let k = 0; k < FR; k++) {
        e.set(0, (k / FR) * Math.PI * 2 + i, 0.15 - (k % 3) * 0.12)
        const L = s * (3.1 + ((k * 5 + i) % 4) * 0.25)
        m.compose(v.set(t.x + top.x, top.y, t.z + top.z), q.clone().setFromEuler(e), new THREE.Vector3(L, L, L))
        leaves.setMatrixAt(i * FR + k, m)
        leaves.setColorAt(i * FR + k, c.setHSL(0.27 + ((i + k) % 4) * 0.01, 0.5, 0.3 + ((i * 3 + k) % 3) * 0.04))
      }
    })
    for (const im of [trunk, leaves]) {
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
    }
    return { trunk, leaves }
  }, [list])
  useEffect(
    () => () => {
      for (const im of [trunk, leaves]) {
        im.geometry.dispose()
        ;(im.material as THREE.Material).dispose()
      }
    },
    [trunk, leaves],
  )
  return (
    <>
      <primitive object={trunk} />
      <primitive object={leaves} />
    </>
  )
}

/** 町の入口の看板「WELCOME TO CORAL POINT」（はじめの場所から右前に見える）と、通りの名前の札 */
export function WelcomeSign() {
  useLang()
  const tex = useMemo(() => {
    const t = ui().earthTown.world
    return signTexture(
      [
        { text: t.welcome, size: 60, color: '#2f6d8a', bold: true },
        { text: t.town, size: 150, bold: true, color: '#e0663f' },
        { text: t.townSub, size: 54, color: '#2f6d8a' },
      ],
      1024,
      400,
      '#fffaf0',
    )
  }, [])
  const street = useMemo(() => signTexture([{ text: ui().earthTown.world.street, size: 150, bold: true, color: '#ffffff' }], 1024, 220, '#2a7a4a', '#fff'), [])
  useEffect(() => () => (tex.dispose(), street.dispose()), [tex, street])
  return (
    <group>
      <group position={[WELCOME.x, 0, WELCOME.z]} rotation-y={WELCOME.yaw} scale={1.3}>
        {[-1.6, 1.6].map((x) => (
          <mesh key={x} position={[x, 0.9, 0]} castShadow>
            <boxGeometry args={[0.22, 1.8, 0.22]} />
            <meshStandardMaterial color="#f4efe4" roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 1.75, 0]} castShadow>
          <boxGeometry args={[3.9, 1.6, 0.14]} />
          <meshStandardMaterial color="#2f6d8a" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.75, 0.075]}>
          <planeGeometry args={[3.7, 1.45]} />
          <meshStandardMaterial map={tex} roughness={0.8} />
        </mesh>
        {/* 足もとの花 */}
        {[-1.2, -0.4, 0.4, 1.2].map((x, i) => (
          <mesh key={x} position={[x, 0.22, 0.35]}>
            <icosahedronGeometry args={[0.28, 0]} />
            <meshStandardMaterial color={['#ff6f7d', '#ffd166', '#ff8fb1', '#ffffff'][i]} flatShading />
          </mesh>
        ))}
      </group>
      {/* 通りの名前の札（角の柱） */}
      {[-36, 36].map((x) => (
        <group key={x} position={[x, 0, ROAD.z - ROAD.half - 0.6]}>
          <mesh position={[0, 1.5, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 3, 8]} />
            <meshStandardMaterial color="#5d6670" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.9, 0]} rotation-y={Math.PI / 2}>
            <boxGeometry args={[1.4, 0.3, 0.03]} />
            <meshStandardMaterial map={street} roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
