import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { ui } from '../../i18n'
import { boardCount, useEarthTown } from '../../state/earthTown'
import { RALLY_SEATS } from '../../state/earthRally'
import { SANS, signTexture } from './earthSigns'
import { BOOTH, groundAt } from './townLayout'

// 宇宙VRラリーのイベントブース（junji 2026-12-05：入口の空き地に）。テント・受付の台・VR ゴーグル・「クリアした人数」の掲示板。
// 町の看板と同じく、英語（フロリダの町）。受付のリナは EarthActors が台のうしろに立たせる。

const NAVY = '#16233f'
const ORANGE = '#e8692c'

/** 掲示板の絵：FINISHERS · n / 5 · 5 つの丸（クリアした人は金色） */
function drawBoard(n: number) {
  const w = 768
  const h = 540
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = NAVY
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#ffd796'
  g.lineWidth = 10
  g.strokeRect(14, 14, w - 28, h - 28)
  const b = ui().earthTown.world.booth
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ffd796'
  g.font = `700 78px ${SANS}`
  g.fillText(b.board, w / 2, 96)
  g.fillStyle = '#ffffff'
  g.font = `700 150px ${SANS}`
  g.fillText(`${n} / ${RALLY_SEATS}`, w / 2, 245)
  for (let i = 0; i < RALLY_SEATS; i++) {
    const x = w / 2 + (i - (RALLY_SEATS - 1) / 2) * 118
    g.beginPath()
    g.arc(x, 390, 42, 0, Math.PI * 2)
    if (i < n) {
      g.fillStyle = '#f2b632'
      g.fill()
      g.fillStyle = NAVY
      g.font = `700 44px ${SANS}`
      g.fillText('★', x, 392)
    } else {
      g.strokeStyle = 'rgba(255,255,255,0.55)'
      g.lineWidth = 6
      g.stroke()
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.font = `500 34px ${SANS}`
  g.fillText(b.boardSub, w / 2, 482)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function Board() {
  const n = useEarthTown((s) => boardCount(s))
  const tex = useMemo(() => drawBoard(n), [n])
  useEffect(() => () => tex.dispose(), [tex])
  const k = BOOTH.board
  const y0 = k.top - k.h
  return (
    <group position={[k.x, 0, k.z]} rotation-y={0.35}>
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, y0 / 2, -0.03]} castShadow>
          <boxGeometry args={[0.07, y0, 0.07]} />
          <meshStandardMaterial color="#2a2f38" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, y0 + k.h / 2, -0.06]} castShadow>
        <boxGeometry args={[k.w + 0.08, k.h + 0.08, 0.06]} />
        <meshStandardMaterial color="#2a2f38" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0, y0 + k.h / 2, -0.025]}>
        <planeGeometry args={[k.w, k.h]} />
        <meshStandardMaterial map={tex} roughness={0.6} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.25} />
      </mesh>
    </group>
  )
}

export function EarthBooth() {
  const tex = useMemo(() => {
    const b = ui().earthTown.world.booth
    return {
      banner: signTexture([{ text: b.title, size: 120, bold: true, color: '#ffffff', track: 0.08 }], 1024, 160, NAVY, '#fff'),
      counter: signTexture(
        [
          { text: b.reception, size: 74, bold: true, color: '#ffffff', track: 0.12 },
          { text: b.sub, size: 34, color: '#ffd796', track: 0.06 },
        ],
        1024,
        300,
        ORANGE,
        '#fff',
      ),
    }
  }, [])
  useEffect(
    () => () => {
      tex.banner.dispose()
      tex.counter.dispose()
    },
    [tex],
  )
  const { w, d, counter: c } = BOOTH
  const H = 2.55
  const y = groundAt(BOOTH.x, BOOTH.z)
  return (
    <group position={[BOOTH.x, y, BOOTH.z]}>
      {/* テントの柱 */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[(sx * w) / 2, H / 2, (sz * d) / 2]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, H, 8]} />
            <meshStandardMaterial color="#d8dde4" metalness={0.7} roughness={0.35} />
          </mesh>
        )),
      )}
      {/* 屋根（4 つの面の低いピラミッド）と、前のたれ幕 */}
      <group position={[0, H + 0.32, 0]} scale={[w / Math.SQRT2, 1, d / Math.SQRT2]}>
        <mesh rotation-y={Math.PI / 4} castShadow>
          <coneGeometry args={[1.02, 0.64, 4, 1, true]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <mesh position={[0, H - 0.17, d / 2 + 0.01]}>
        <planeGeometry args={[w, 0.36]} />
        <meshStandardMaterial map={tex.banner} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[(sx * w) / 2 + sx * 0.005, H - 0.17, 0]} rotation-y={Math.PI / 2}>
          <planeGeometry args={[d, 0.36]} />
          <meshStandardMaterial color={ORANGE} roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, H - 0.17, -d / 2 - 0.005]}>
        <planeGeometry args={[w, 0.36]} />
        <meshStandardMaterial color={ORANGE} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {/* 受付の台：前に「RECEPTION」、天板の上に VR ゴーグルとラリーカードの束 */}
      <group position={[0, 0, c.z]}>
        <mesh position={[0, c.h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[c.w, c.h, c.d]} />
          <meshStandardMaterial color="#f7f4ee" roughness={0.6} />
        </mesh>
        <mesh position={[0, c.h * 0.55, c.d / 2 + 0.003]}>
          <planeGeometry args={[c.w * 0.92, c.h * 0.62]} />
          <meshStandardMaterial map={tex.counter} roughness={0.7} />
        </mesh>
        <mesh position={[0, c.h + 0.015, 0]} receiveShadow>
          <boxGeometry args={[c.w + 0.06, 0.03, c.d + 0.06]} />
          <meshStandardMaterial color={NAVY} roughness={0.5} />
        </mesh>
        {[-0.75, -0.35].map((x, i) => (
          <group key={x} position={[x, c.h + 0.07, 0.02]} rotation-y={i ? -0.25 : 0.2}>
            <mesh castShadow>
              <boxGeometry args={[0.2, 0.08, 0.1]} />
              <meshStandardMaterial color="#1b1e24" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0, 0.051]}>
              <planeGeometry args={[0.17, 0.05]} />
              <meshStandardMaterial color="#59e3ff" emissive="#2bc8f0" emissiveIntensity={0.8} />
            </mesh>
          </group>
        ))}
        <mesh position={[0.6, c.h + 0.045, 0.05]} rotation-y={0.15}>
          <boxGeometry args={[0.24, 0.03, 0.16]} />
          <meshStandardMaterial color="#f2d27a" roughness={0.7} />
        </mesh>
      </group>
      <Board />
    </group>
  )
}
