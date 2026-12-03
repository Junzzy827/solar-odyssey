import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ui } from '../../i18n'
import { lowMemory } from '../../state/quality'
import { radialGlowTexture } from '../radialGlow'
import { earthWalker } from './EarthActors'
import { INDOOR_ENV } from './EarthHangar'
import { Lectern } from './EarthGarden'
import { OLD_FURNITURE, OLD_PIER, OLD_TOWER, inOldRoom, towerAt } from './townLayout'
import { SERIF, signTexture } from './earthSigns'
import { hallDim, roomLightTick, roomLightWorld, roomLit } from './oldRoomLight'
import { shrinkMaterial, shrinkTex } from './phoneTex'

// 昔の天文台（格納庫の西の隅）。丸い石の塔と、緑青の銅のドーム。
// 中は 1600 年ごろ、望遠鏡が生まれたころの観測室を、博物館の中の「時代の部屋」として再現する。
// 参考：ティコ・ブラーエの壁の四分儀（1598 年の版画）、ベナートキ城の窓の部屋、ウラニボリの丸屋根の観測所。
// 外の石・銅・中の漆喰・床は写真の素材（Poly Haven, CC0。public/earth/oldobs）。
// 中の光はろうそく 3 本と、窓とドームのすき間の月明かりだけ（oldRoomLight）。

const T = OLD_TOWER
/** 壁の内側の半径 */
const RI = T.r - T.wall
const FLOOR = 0.106
/** ドーム：付け根の高さ（壁の上の、石の胴の上）と半径。すき間（西向き）の半分の角度 */
const DOME = { y: T.h + 0.55, r: T.r - 0.1, slit: 0.2 }
/** 窓（西の壁、少し南より）：壁の上の角度、幅、下と上（上は半円のアーチ） */
const WIN = { a: -Math.PI / 2 + 0.5, w: 1.3, y0: 0.95, y1: 3.45 }
/** 四分儀をかける平らな壁（北）の z と、半分の幅 */
const PIER_Z = T.z - OLD_PIER.off
const PIER_HALF = Math.sqrt(RI * RI - OLD_PIER.off * OLD_PIER.off)
/** 四分儀：円の中心と半径（平らな壁の左上が中心） */
const QUAD = { x: T.x - PIER_HALF + 0.25, y: 4.1, r: 3.55 }
/** 壁の上の物（額・ろうそく立て）の角度 */
const WALL_AT = { tycho: Math.PI / 2 + 0.4, moon: Math.PI / 2 - 0.45, sconce: Math.PI / 2 - 0.02 }
/** 壁の上の角度 a の所に置いて、塔の中心を向かせる y の回転 */
const faceIn = (a: number) => a + Math.PI
const BASE = import.meta.env.BASE_URL + 'earth/oldobs/'

// ---- 写真の素材 ------------------------------------------------------------------------------

/** 写真の素材（色・凹凸・粗さ）を、くり返し rx × ry で */
function usePhoto(name: 'stone' | 'wall' | 'copper' | 'plaster' | 'floor', rx: number, ry: number) {
  // 外の壁の石づみは、パソコンでは 2k（近くで見てもぼやけない）
  const hi = name === 'wall' && !lowMemory() ? '_2k' : ''
  const [map, normalMap, arm] = useTexture([`${BASE}${name}_diff${hi}.jpg`, `${BASE}${name}_nor${hi}.jpg`, `${BASE}${name}_arm${hi}.jpg`])
  return useMemo(() => {
    const out = [map, normalMap, arm].map((t) => {
      const c = t.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(rx, ry)
      c.anisotropy = 16
      c.needsUpdate = true
      return c
    })
    out[0].colorSpace = THREE.SRGBColorSpace
    return { map: out[0], normalMap: out[1], roughnessMap: out[2], aoMap: out[2] }
  }, [map, normalMap, arm, rx, ry])
}

// ---- 形 ------------------------------------------------------------------------------------

type Gap = { a: number; half: number; y0: number; y1: number }

/**
 * 丸い壁（中心 0, 0、半径 r、高さ y0〜y1）。gaps の所（角度と高さの四角）はあける。
 * inward：内向きの面（部屋の中から見る）。テクスチャは 1 枚 = tile m
 */
function curvedWall(r: number, y0: number, y1: number, inward: boolean, gaps: Gap[], tile: number) {
  const angles = new Set<number>()
  const N = 128
  for (let i = 0; i <= N; i++) angles.add(-Math.PI + (i / N) * Math.PI * 2)
  for (const g of gaps) {
    angles.add(g.a - g.half)
    angles.add(g.a + g.half)
  }
  const as = [...angles].sort((p, q) => p - q)
  const ys = new Set<number>([y0, y1])
  for (const g of gaps) for (const y of [g.y0, g.y1]) if (y > y0 && y < y1) ys.add(y)
  const yl = [...ys].sort((p, q) => p - q)
  const pos: number[] = []
  const nrm: number[] = []
  const uv: number[] = []
  const s = inward ? -1 : 1
  const vert = (a: number, y: number) => {
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r)
    nrm.push(Math.sin(a) * s, 0, Math.cos(a) * s)
    uv.push((a * r) / tile, y / tile)
  }
  for (let i = 0; i < as.length - 1; i++) {
    const a0 = as[i]
    const a1 = as[i + 1]
    const am = (a0 + a1) / 2
    for (let j = 0; j < yl.length - 1; j++) {
      const b0 = yl[j]
      const b1 = yl[j + 1]
      const bm = (b0 + b1) / 2
      if (gaps.some((g) => Math.abs(Math.atan2(Math.sin(am - g.a), Math.cos(am - g.a))) < g.half && bm > g.y0 && bm < g.y1)) continue
      const q = inward ? [[a0, b0], [a1, b1], [a1, b0], [a0, b0], [a0, b1], [a1, b1]] : [[a0, b0], [a1, b0], [a1, b1], [a0, b0], [a1, b1], [a0, b1]]
      for (const [a, y] of q) vert(a, y)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/** アーチの入口のわく：四角の板から、上が半円の穴をぬいた形（穴のすみがあかないように）。厚さ depth（-z へ） */
function archFrame(half: number, h: number, border: number, depth: number, bottom = 0) {
  const s = new THREE.Shape()
  s.moveTo(-half - border, bottom)
  s.lineTo(half + border, bottom)
  s.lineTo(half + border, h + border)
  s.lineTo(-half - border, h + border)
  s.lineTo(-half - border, bottom)
  const hole = new THREE.Path()
  const top = h - half
  hole.moveTo(-half, bottom)
  hole.lineTo(-half, top)
  hole.absarc(0, top, half, Math.PI, 0, true)
  hole.lineTo(half, bottom)
  hole.lineTo(-half, bottom)
  s.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 })
  g.translate(0, 0, -depth)
  return g
}

function cTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void, repeat: [number, number] = [1, 1], seed = 7) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  draw(c.getContext('2d')!, rnd)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat[0], repeat[1])
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}


/** 窓の外の夜：深い青、星、細い月、遠くの屋根と森の影 */
const nightTex = () =>
  cTex(512, 1024, (g, rnd) => {
    const sky = g.createLinearGradient(0, 0, 0, 1024)
    sky.addColorStop(0, '#060b1d')
    sky.addColorStop(0.6, '#12224a')
    sky.addColorStop(0.86, '#2b3f6e')
    sky.addColorStop(1, '#3b4a72')
    g.fillStyle = sky
    g.fillRect(0, 0, 512, 1024)
    for (let i = 0; i < 520; i++) {
      const b = rnd()
      g.fillStyle = `rgba(${220 + rnd() * 35},${225 + rnd() * 30},255,${0.25 + b * 0.75})`
      const r = b > 0.97 ? 2.2 : b > 0.85 ? 1.4 : 0.8
      g.beginPath()
      g.arc(rnd() * 512, rnd() * 820, r, 0, 7)
      g.fill()
    }
    // 月（細い三日月）と、まわりのかさ
    const mx = 360
    const my = 250
    const halo = g.createRadialGradient(mx, my, 10, mx, my, 160)
    halo.addColorStop(0, 'rgba(200,215,255,0.35)')
    halo.addColorStop(1, 'rgba(200,215,255,0)')
    g.fillStyle = halo
    g.fillRect(0, 0, 512, 600)
    g.fillStyle = '#f4f0dc'
    g.beginPath()
    g.arc(mx, my, 34, 0, 7)
    g.fill()
    g.fillStyle = '#0c1630'
    g.beginPath()
    g.arc(mx + 15, my - 9, 31, 0, 7)
    g.fill()
    // 遠くの丘と、城の屋根の影
    g.fillStyle = '#0a1024'
    g.beginPath()
    g.moveTo(0, 1024)
    g.lineTo(0, 880)
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, 870 + Math.sin(x * 0.02) * 18 + rnd() * 10)
    g.lineTo(512, 1024)
    g.fill()
    g.fillStyle = '#070b1a'
    g.fillRect(60, 830, 90, 80)
    g.beginPath()
    g.moveTo(52, 832)
    g.lineTo(105, 770)
    g.lineTo(158, 832)
    g.fill()
    g.fillRect(118, 740, 14, 70)
    g.beginPath()
    g.moveTo(112, 742)
    g.lineTo(125, 690)
    g.lineTo(138, 742)
    g.fill()
    g.fillStyle = 'rgba(255,190,110,0.8)'
    g.fillRect(84, 860, 6, 9)
    g.fillRect(120, 860, 6, 9)
  })

/**
 * 壁の絵（四分儀の内側）：ティコの壁画のように、明るい色の、アーチの部屋が重なる絵。
 * 上に青い空と山、白いアーチの 3 階、緑の布の机、テラコッタの床（参考：1598 年の版画の色づかい）
 */
const muralTex = () =>
  cTex(1024, 1024, (g, rnd) => {
    // 空と山（上）
    const sky = g.createLinearGradient(0, 0, 0, 240)
    sky.addColorStop(0, '#6f93b8')
    sky.addColorStop(1, '#c9d6de')
    g.fillStyle = sky
    g.fillRect(0, 0, 1024, 240)
    g.fillStyle = '#7d8fa0'
    g.beginPath()
    g.moveTo(0, 240)
    for (let x = 0; x <= 1024; x += 32) g.lineTo(x, 175 + Math.sin(x * 0.013) * 30 + Math.sin(x * 0.041) * 12)
    g.lineTo(1024, 240)
    g.fill()
    // 漆喰の白い建物：3 階のアーチ
    g.fillStyle = '#e8e0cc'
    g.fillRect(0, 240, 1024, 784)
    const floorY = [240, 470, 700]
    floorY.forEach((y0, f) => {
      for (let i = 0; i < 4; i++) {
        const x = 30 + i * 250
        const w = 200
        const h = 200
        // 奥の部屋（暗め）
        g.fillStyle = ['#9fb0a8', '#b5a98c', '#a4a6ae'][f]
        g.beginPath()
        g.moveTo(x, y0 + h + 20)
        g.lineTo(x, y0 + 20 + w / 2)
        g.arc(x + w / 2, y0 + 20 + w / 2, w / 2, Math.PI, 0)
        g.lineTo(x + w, y0 + h + 20)
        g.fill()
        // 中の物：机・地球儀・人のかげ
        if ((i + f) % 3 === 0) {
          g.fillStyle = '#4f7d4a'
          g.fillRect(x + 40, y0 + 150, 120, 40)
          g.fillStyle = '#6b4a2a'
          g.fillRect(x + 50, y0 + 190, 8, 30)
          g.fillRect(x + 142, y0 + 190, 8, 30)
        } else if ((i + f) % 3 === 1) {
          g.strokeStyle = '#8a6a30'
          g.lineWidth = 5
          g.beginPath()
          g.arc(x + 100, y0 + 120, 42, 0, 7)
          g.stroke()
          g.beginPath()
          g.ellipse(x + 100, y0 + 120, 42, 14, 0.4, 0, 7)
          g.stroke()
          g.fillRect(x + 97, y0 + 162, 6, 58)
        } else {
          g.fillStyle = '#7a3a2c'
          g.fillRect(x + 80, y0 + 110, 34, 80)
          g.fillStyle = '#e2c4a0'
          g.beginPath()
          g.arc(x + 97, y0 + 98, 15, 0, 7)
          g.fill()
          g.fillStyle = '#2d3a5a'
          g.fillRect(x + 82, y0 + 186, 30, 34)
        }
        // アーチのふち（白い石）
        g.strokeStyle = '#f6f1e2'
        g.lineWidth = 10
        g.beginPath()
        g.moveTo(x, y0 + h + 20)
        g.lineTo(x, y0 + 20 + w / 2)
        g.arc(x + w / 2, y0 + 20 + w / 2, w / 2, Math.PI, 0)
        g.lineTo(x + w, y0 + h + 20)
        g.stroke()
      }
      // 床の帯と、手すり
      g.fillStyle = '#b8ad96'
      g.fillRect(0, y0 + 220, 1024, 10)
    })
    // 下の床（テラコッタの市松）
    for (let y = 930; y < 1024; y += 24)
      for (let x = 0; x < 1024; x += 48) {
        g.fillStyle = ((x + y) / 24) % 2 < 1 ? '#b0683e' : '#d9b58a'
        g.fillRect(x + ((y / 24) % 2) * 24, y, 48, 24)
      }
    // 古い絵の、うすいよごれ
    for (let i = 0; i < 140; i++) {
      g.fillStyle = `rgba(60,40,20,${0.03 + rnd() * 0.05})`
      g.beginPath()
      g.arc(rnd() * 1024, rnd() * 1024, 6 + rnd() * 60, 0, 7)
      g.fill()
    }
  })

/** 四分儀の目盛り板（帯）：真鍮に、1 度ごとの細い線と 10 度ごとの数字 */
const scaleTex = () =>
  cTex(2048, 128, (g) => {
    g.fillStyle = '#b48f4a'
    g.fillRect(0, 0, 2048, 128)
    g.fillStyle = '#4a3416'
    for (let d = 0; d <= 90; d++) {
      const x = 8 + (d / 90) * 2032
      const h = d % 10 === 0 ? 70 : d % 5 === 0 ? 48 : 30
      g.fillRect(x - 1, 0, 2.5, h)
      if (d % 10 === 0 && d > 0 && d < 90) {
        g.font = `400 40px ${SERIF}`
        g.textAlign = 'center'
        g.fillText(String(d), x, 112)
      }
    }
    g.fillRect(0, 0, 2048, 4)
    g.fillRect(0, 124, 2048, 4)
  }, [1, 1], 3)

/** ドームのすき間から見える空：星だけ（天の川のうすい帯） */
const starTex = () =>
  cTex(256, 1024, (g, rnd) => {
    const sky = g.createLinearGradient(0, 0, 0, 1024)
    sky.addColorStop(0, '#050916')
    sky.addColorStop(1, '#14244c')
    g.fillStyle = sky
    g.fillRect(0, 0, 256, 1024)
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(150,170,220,${0.03 + rnd() * 0.04})`
      g.beginPath()
      g.arc(128 + (rnd() - 0.5) * 120, rnd() * 1024, 20 + rnd() * 40, 0, 7)
      g.fill()
    }
    for (let i = 0; i < 700; i++) {
      const b = rnd()
      g.fillStyle = `rgba(${220 + rnd() * 35},${225 + rnd() * 30},255,${0.25 + b * 0.75})`
      g.beginPath()
      g.arc(rnd() * 256, rnd() * 1024, b > 0.97 ? 2 : b > 0.85 ? 1.3 : 0.7, 0, 7)
      g.fill()
    }
  }, [1, 1], 77)

/** 机の上の星図（羊皮紙）：円の中に星座の線 */
const chartTex = () =>
  cTex(1024, 768, (g, rnd) => {
    g.fillStyle = '#d9c497'
    g.fillRect(0, 0, 1024, 768)
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(120,85,40,${0.04 + rnd() * 0.07})`
      g.beginPath()
      g.arc(rnd() * 1024, rnd() * 768, 10 + rnd() * 90, 0, 7)
      g.fill()
    }
    g.strokeStyle = '#5a3e1e'
    g.lineWidth = 3
    for (const cx of [270, 754]) {
      g.beginPath()
      g.arc(cx, 384, 230, 0, 7)
      g.stroke()
      g.lineWidth = 1
      for (let r = 60; r < 230; r += 56) {
        g.beginPath()
        g.arc(cx, 384, r, 0, 7)
        g.stroke()
      }
      for (let a = 0; a < 12; a++) {
        g.beginPath()
        g.moveTo(cx, 384)
        g.lineTo(cx + Math.cos((a * Math.PI) / 6) * 230, 384 + Math.sin((a * Math.PI) / 6) * 230)
        g.stroke()
      }
      g.lineWidth = 2.5
      // 星座：点を結ぶ
      for (let c = 0; c < 7; c++) {
        const pts: [number, number][] = []
        const a0 = rnd() * 7
        const r0 = 40 + rnd() * 160
        let x = cx + Math.cos(a0) * r0
        let y = 384 + Math.sin(a0) * r0
        for (let k = 0; k < 4 + Math.floor(rnd() * 3); k++) {
          pts.push([x, y])
          x += (rnd() - 0.5) * 70
          y += (rnd() - 0.5) * 70
        }
        g.beginPath()
        pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)))
        g.stroke()
        g.fillStyle = '#3c260f'
        for (const [px, py] of pts) {
          g.beginPath()
          g.arc(px, py, 4 + rnd() * 4, 0, 7)
          g.fill()
        }
      }
      g.lineWidth = 3
    }
  }, [1, 1], 21)

/** 壁の大きな図：ティコの宇宙の形（地球のまわりを太陽が回り、ほかの惑星は太陽のまわりを回る）。羊皮紙に手描き風 */
const tychoTex = () =>
  cTex(1024, 1024, (g, rnd) => {
    g.fillStyle = '#d6bf8e'
    g.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(110,75,35,${0.04 + rnd() * 0.07})`
      g.beginPath()
      g.arc(rnd() * 1024, rnd() * 1024, 10 + rnd() * 110, 0, 7)
      g.fill()
    }
    const cx = 512
    const cy = 540
    g.strokeStyle = '#4a321a'
    g.lineWidth = 3
    // 恒星の球（いちばん外）
    g.beginPath()
    g.arc(cx, cy, 440, 0, 7)
    g.stroke()
    g.fillStyle = '#4a321a'
    for (let i = 0; i < 60; i++) {
      const a = rnd() * 7
      const r = 452 + rnd() * 20
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 3)
    }
    // 月と太陽は地球のまわり
    g.lineWidth = 2
    g.beginPath()
    g.arc(cx, cy, 60, 0, 7)
    g.stroke()
    g.beginPath()
    g.arc(cx, cy, 200, 0, 7)
    g.stroke()
    const sx = cx + 200 * Math.cos(-0.6)
    const sy = cy + 200 * Math.sin(-0.6)
    // 惑星は太陽のまわり
    for (const r of [52, 96, 230, 300, 360]) {
      g.beginPath()
      g.arc(sx, sy, r, 0, 7)
      g.stroke()
    }
    g.fillStyle = '#c98a2a'
    g.beginPath()
    g.arc(sx, sy, 22, 0, 7)
    g.fill()
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      g.beginPath()
      g.moveTo(sx + Math.cos(a) * 26, sy + Math.sin(a) * 26)
      g.lineTo(sx + Math.cos(a) * 38, sy + Math.sin(a) * 38)
      g.strokeStyle = '#a06a1c'
      g.stroke()
    }
    g.fillStyle = '#2f5d7a'
    g.beginPath()
    g.arc(cx, cy, 18, 0, 7)
    g.fill()
    g.fillStyle = '#d8d0c0'
    g.beginPath()
    g.arc(cx + 60, cy, 8, 0, 7)
    g.fill()
    for (const [r, a] of [[52, 1], [96, 2.4], [230, 4.1], [300, 0.5], [360, 2.9]] as const) {
      g.fillStyle = '#4a321a'
      g.beginPath()
      g.arc(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 7, 0, 7)
      g.fill()
    }
    g.fillStyle = '#3a2410'
    g.font = `italic 400 44px ${SERIF}`
    g.textAlign = 'center'
    g.fillText(ui().earthTown.world.oldRoom.chartTitle, 512, 64)
  }, [1, 1], 33)

/** ガリレオの月のスケッチ風（小さい額） */
const moonSketchTex = () =>
  cTex(512, 640, (g, rnd) => {
    g.fillStyle = '#e2d3ae'
    g.fillRect(0, 0, 512, 640)
    g.fillStyle = '#3a2a18'
    g.beginPath()
    g.arc(256, 300, 170, 0, 7)
    g.fill()
    g.fillStyle = '#efe6cc'
    g.beginPath()
    g.ellipse(296, 300, 120, 170, 0, -Math.PI / 2, Math.PI / 2)
    g.arc(256, 300, 170, Math.PI / 2, -Math.PI / 2, true)
    g.fill()
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(58,42,24,${0.3 + rnd() * 0.4})`
      g.beginPath()
      g.arc(200 + rnd() * 200, 160 + rnd() * 280, 6 + rnd() * 16, 0, 7)
      g.fill()
    }
    g.fillStyle = '#3a2a18'
    g.font = `italic 400 34px ${SERIF}`
    g.textAlign = 'center'
    g.fillText('1609', 256, 560)
  }, [1, 1], 44)


/** 本棚の本の背：いろいろな色と、金の帯 */
const BOOK_COLORS = ['#5b2a1f', '#3f4a2f', '#6b4a24', '#2e3448', '#7a3524', '#4a3a2a', '#5d5032', '#2c2620']

/** じゅうたん（赤と紺の、ふちどりのある古い柄） */
function rugTex() {
  return cTex(512, 768, (g, rnd) => {
    g.fillStyle = '#5a1f1a'
    g.fillRect(0, 0, 512, 768)
    g.strokeStyle = '#1f2a44'
    g.lineWidth = 34
    g.strokeRect(40, 40, 432, 688)
    g.strokeStyle = '#b08a4a'
    g.lineWidth = 6
    g.strokeRect(70, 70, 372, 628)
    g.strokeRect(20, 20, 472, 728)
    g.fillStyle = '#1f2a44'
    g.beginPath()
    g.moveTo(256, 180)
    g.lineTo(380, 384)
    g.lineTo(256, 588)
    g.lineTo(132, 384)
    g.fill()
    g.fillStyle = '#b08a4a'
    g.beginPath()
    g.arc(256, 384, 40, 0, 7)
    g.fill()
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,220,180'},${0.05 + rnd() * 0.08})`
      g.fillRect(rnd() * 512, rnd() * 768, 2, 2)
    }
  }, [1, 1], 55)
}

/** 天球儀の球：深い青緑に、金の星と星座の線、黄道の帯 */
function globeTex() {
  return cTex(1024, 512, (g, rnd) => {
    g.fillStyle = '#1e3c46'
    g.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '120,160,150'},${0.05 + rnd() * 0.08})`
      g.beginPath()
      g.arc(rnd() * 1024, rnd() * 512, 10 + rnd() * 60, 0, 7)
      g.fill()
    }
    g.strokeStyle = 'rgba(214,176,92,0.8)'
    g.lineWidth = 3
    g.beginPath()
    for (let x = 0; x <= 1024; x += 8) g.lineTo(x, 256 + Math.sin((x / 1024) * Math.PI * 2) * 100)
    g.stroke()
    g.lineWidth = 1.5
    for (let y = 64; y < 512; y += 64) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(1024, y)
      g.stroke()
    }
    for (let x = 0; x < 1024; x += 85) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, 512)
      g.stroke()
    }
    g.lineWidth = 2
    for (let c = 0; c < 30; c++) {
      let x = rnd() * 1024
      let y = 40 + rnd() * 430
      g.beginPath()
      g.moveTo(x, y)
      const pts: [number, number][] = [[x, y]]
      for (let k = 0; k < 4; k++) {
        x += (rnd() - 0.5) * 60
        y += (rnd() - 0.5) * 40
        g.lineTo(x, y)
        pts.push([x, y])
      }
      g.stroke()
      g.fillStyle = '#e6c06a'
      for (const [px, py] of pts) {
        g.beginPath()
        g.arc(px, py, 2 + rnd() * 3, 0, 7)
        g.fill()
      }
    }
  }, [1, 1], 66)
}


function Table({ mats }: { mats: ReturnType<typeof useMats> }) {
  const tb = OLD_FURNITURE.table
  return (
    <group position={[tb.x, 0, tb.z]}>
      <mesh position={[0, 0.92, 0]} material={mats.oak}>
        <boxGeometry args={[tb.w, 0.07, tb.d]} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (tb.w / 2 - 0.12), 0.46, sz * (tb.d / 2 - 0.12)]} material={mats.oak}>
            <cylinderGeometry args={[0.055, 0.045, 0.9, 10]} />
          </mesh>
        )),
      )}
      <mesh position={[0, 0.2, 0]} material={mats.oak}>
        <boxGeometry args={[tb.w - 0.3, 0.06, 0.06]} />
      </mesh>
      {/* 星図（2 枚の円）と、ひらいた本、羽ペン、コンパス */}
      <mesh position={[-0.05, 0.958, 0.02]} rotation={[-Math.PI / 2, 0, 0.08]} material={mats.paper}>
        <planeGeometry args={[1.2, 0.9]} />
      </mesh>
      <group position={[0.75, 0.96, -0.25]} rotation-y={-0.3}>
        <mesh position={[-0.13, 0.02, 0]} rotation={[-Math.PI / 2, 0.14, 0]} material={mats.page}>
          <planeGeometry args={[0.26, 0.36]} />
        </mesh>
        <mesh position={[0.13, 0.02, 0]} rotation={[-Math.PI / 2, -0.14, 0]} material={mats.page}>
          <planeGeometry args={[0.26, 0.36]} />
        </mesh>
        <mesh position={[0, 0.005, 0]} material={mats.leather}>
          <boxGeometry args={[0.56, 0.02, 0.38]} />
        </mesh>
      </group>
      <group position={[0.3, 0.97, 0.38]} rotation-y={0.7}>
        <mesh rotation-z={Math.PI / 2 - 0.2} material={mats.page}>
          <coneGeometry args={[0.025, 0.32, 6]} />
        </mesh>
      </group>
      <mesh position={[0.62, 0.99, 0.32]} material={mats.darkWood}>
        <cylinderGeometry args={[0.04, 0.045, 0.06, 10]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.42 + s * 0.05, 0.962, -0.2]} rotation={[-Math.PI / 2, 0, 0.5 + s * 0.18]} material={mats.brass}>
          <boxGeometry args={[0.012, 0.22, 0.006]} />
        </mesh>
      ))}
      {/* いす */}
      <group position={[0.1, 0, tb.d / 2 + 0.45]} rotation-y={0.25}>
        <mesh position={[0, 0.48, 0]} material={mats.darkWood}>
          <boxGeometry args={[0.48, 0.05, 0.46]} />
        </mesh>
        {[-1, 1].flatMap((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} position={[sx * 0.2, 0.24, sz * 0.19]} material={mats.darkWood}>
              <cylinderGeometry args={[0.025, 0.025, 0.48, 8]} />
            </mesh>
          )),
        )}
        <mesh position={[0, 0.85, 0.21]} material={mats.darkWood}>
          <boxGeometry args={[0.48, 0.7, 0.04]} />
        </mesh>
      </group>
    </group>
  )
}

function Tripod({ mat, brass }: { mat: THREE.Material; brass: THREE.Material }) {
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i * Math.PI * 2) / 3 + 0.3
        return (
          <mesh key={i} position={[Math.cos(a) * 0.24, 0.72, Math.sin(a) * 0.24]} rotation={[Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32]} material={mat}>
            <cylinderGeometry args={[0.025, 0.035, 1.5, 8]} />
          </mesh>
        )
      })}
      <mesh position={[0, 1.38, 0]} material={brass}>
        <cylinderGeometry args={[0.06, 0.08, 0.1, 12]} />
      </mesh>
    </group>
  )
}

function useMats() {
  const stone = usePhoto('stone', 1, 1)
  const wall = usePhoto('wall', 1, 1)
  const copper = usePhoto('copper', 1, 1)
  const plaster = usePhoto('plaster', 1, 1)
  const floorT = usePhoto('floor', 1, 1)
  return useMemo(() => {
    const rep = (p: typeof stone, rx: number, ry: number) => {
      const o = { map: p.map.clone(), normalMap: p.normalMap.clone(), roughnessMap: p.roughnessMap.clone() }
      for (const t of Object.values(o)) {
        t.repeat.set(rx, ry)
        t.needsUpdate = true
      }
      return o
    }
    const mats = {
      // 外：石の壁（2.4 m で 1 枚）、緑青の銅（ドームの帯）
      // 石づみ（medieval_blocks_05）：ひとつひとつの石が見える。暖かい砂色
      stone: new THREE.MeshStandardMaterial({ ...wall, color: '#dedad2', envMapIntensity: INDOOR_ENV, normalScale: new THREE.Vector2(1.5, 1.5) }),
      stoneDark: new THREE.MeshStandardMaterial({ ...rep(stone, 1, 1), color: '#8c8070', envMapIntensity: INDOOR_ENV }),
      trim: new THREE.MeshStandardMaterial({ ...rep(stone, 0.6, 0.25), color: '#efe4cc', envMapIntensity: INDOOR_ENV }),
      copper: new THREE.MeshStandardMaterial({ ...rep(copper, 6, 2), color: '#9fb2aa', metalness: 0.35, envMapIntensity: 0.45 }),
      copperDark: new THREE.MeshStandardMaterial({ ...rep(copper, 1, 3), color: '#a9b9b2', metalness: 0.4, envMapIntensity: 0.5 }),
      // 中：漆喰の壁（2.5 m で 1 枚）、樫の腰板、板の床
      plaster: roomLit(new THREE.MeshStandardMaterial({ ...plaster, color: '#e6d9bf' })),
      wainscot: roomLit(new THREE.MeshStandardMaterial({ ...rep(floorT, 1, 1), color: '#9a7656' })),
      floor: roomLit(new THREE.MeshStandardMaterial({ ...rep(floorT, 4.5, 4.5), color: '#c9a888' })),
      domeIn: roomLit(new THREE.MeshStandardMaterial({ ...rep(plaster, 8, 2), color: '#a99a82', side: THREE.BackSide })),
      beam: roomLit(new THREE.MeshStandardMaterial({ color: '#2e1f14', roughness: 0.85 })),
      oak: roomLit(new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.55 })),
      darkWood: roomLit(new THREE.MeshStandardMaterial({ color: '#33231a', roughness: 0.6 })),
      brass: roomLit(new THREE.MeshStandardMaterial({ color: '#c9a050', metalness: 0.9, roughness: 0.3 })),
      bronze: roomLit(new THREE.MeshStandardMaterial({ color: '#8a6a38', metalness: 0.85, roughness: 0.42 })),
      leather: roomLit(new THREE.MeshStandardMaterial({ color: '#4a2c1a', roughness: 0.7 })),
      velvet: roomLit(new THREE.MeshStandardMaterial({ color: '#5e1c1c', roughness: 0.95, side: THREE.DoubleSide })),
      wax: roomLit(new THREE.MeshStandardMaterial({ color: '#efe3c4', roughness: 0.6 })),
      paper: roomLit(new THREE.MeshStandardMaterial({ map: chartTex(), roughness: 0.85 })),
      page: roomLit(new THREE.MeshStandardMaterial({ color: '#e0cfa6', roughness: 0.9 })),
      mural: roomLit(new THREE.MeshStandardMaterial({ map: muralTex(), roughness: 0.92 })),
      scale: roomLit(new THREE.MeshStandardMaterial({ map: scaleTex(), metalness: 0.75, roughness: 0.35 })),
      tycho: roomLit(new THREE.MeshStandardMaterial({ map: tychoTex(), roughness: 0.9 })),
      moon: roomLit(new THREE.MeshStandardMaterial({ map: moonSketchTex(), roughness: 0.9 })),
      gilt: roomLit(new THREE.MeshStandardMaterial({ color: '#8c6a30', metalness: 0.7, roughness: 0.45 })),
      rug: roomLit(new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 })),
      globe: roomLit(new THREE.MeshStandardMaterial({ map: globeTex(), roughness: 0.5 })),
      earth: roomLit(new THREE.MeshStandardMaterial({ color: '#3d5f6e', roughness: 0.6 })),
      glassDark: new THREE.MeshStandardMaterial({ color: '#1a2238', metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.25, depthWrite: false }),
      night: new THREE.MeshBasicMaterial({ map: nightTex(), toneMapped: false, color: '#9aa6c8' }),
      nightDome: new THREE.MeshBasicMaterial({ map: starTex(), toneMapped: false, color: '#8892b4', side: THREE.BackSide }),
      flame: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
      lantern: new THREE.MeshBasicMaterial({ color: '#ffc27a', toneMapped: false }),
      iron: new THREE.MeshStandardMaterial({ color: '#26231f', roughness: 0.6, metalness: 0.5, envMapIntensity: INDOOR_ENV }),
    }
    // スマホでは画像を小さく（iPhone のメモリ不足でページが落ちないように）
    if (lowMemory()) for (const m of Object.values(mats)) shrinkMaterial(m)
    return mats
  }, [stone, wall, copper, plaster, floorT])
}

export function OldObservatoryRoom() {
  const mats = useMats()
  const doorGapOut: Gap = { a: 0, half: (T.door.half + 0.08) / T.r, y0: -1, y1: T.door.h + 0.01 }
  const doorGapIn: Gap = { a: 0, half: (T.door.half + 0.08) / RI, y0: -1, y1: T.door.h + 0.01 }
  const winGap: Gap = { a: WIN.a, half: (WIN.w / 2 + 0.06) / RI, y0: WIN.y0 - 0.02, y1: WIN.y1 + 0.02 }
  const geos = useMemo(() => {
    const outer = curvedWall(T.r, 0, T.h, false, [doorGapOut], 2.4)
    const inner = curvedWall(RI, 1.08, T.h + 0.55, true, [doorGapIn, winGap], 2.5)
    const wains = curvedWall(RI - 0.015, 0, 1.15, true, [doorGapIn, winGap], 1.6)
    const rail = curvedWall(RI - 0.05, 1.12, 1.2, true, [doorGapIn, winGap], 1)
    // 入口の両わき（壁の厚み）
    const reveal: THREE.BufferGeometry[] = []
    for (const sx of [-1, 1]) {
      const g = new THREE.PlaneGeometry(T.wall + 0.2, T.door.h)
      g.rotateY((sx * Math.PI) / 2)
      g.translate(sx * T.door.half, T.door.h / 2, RI + T.wall / 2)
      reveal.push(g)
    }
    // ドーム（西向きのすき間をあける）。phi 0 が西（-x）
    const s = DOME.slit
    const dome = new THREE.SphereGeometry(DOME.r, 72, 24, s, Math.PI * 2 - s * 2, 0, Math.PI / 2)
    const domeIn = new THREE.SphereGeometry(DOME.r - 0.14, 72, 24, s, Math.PI * 2 - s * 2, 0, Math.PI / 2)
    // すき間の、外の扉（閉じた銅の板）と、中から見える夜空
    const shutter = new THREE.SphereGeometry(DOME.r + 0.07, 12, 24, -s - 0.05, s * 2 + 0.1, 0.03, Math.PI / 2 - 0.03)
    const sky = new THREE.SphereGeometry(DOME.r - 0.02, 12, 24, -s - 0.02, s * 2 + 0.04, 0.02, Math.PI / 2 - 0.02)
    // ドームの帯（銅の継ぎ目の線：リブ）
    const ribs: THREE.BufferGeometry[] = []
    for (let i = 0; i < 16; i++) {
      const phi = (i / 16) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))) < s + 0.12) continue
      const t = new THREE.TorusGeometry(DOME.r + 0.015, 0.035, 5, 32, Math.PI / 2)
      // 輪の弧（xy 面、0〜90°）を、phi の向きへ
      t.rotateY(Math.PI + phi)
      ribs.push(t)
    }
    // 中の木のリブ
    const ribsIn: THREE.BufferGeometry[] = []
    for (let i = 0; i < 12; i++) {
      const phi = (i / 12) * Math.PI * 2 + Math.PI / 12
      if (Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))) < s + 0.08) continue
      const t = new THREE.TorusGeometry(DOME.r - 0.2, 0.07, 6, 28, Math.PI / 2)
      t.rotateY(Math.PI + phi)
      ribsIn.push(t)
    }
    // 四分儀の平らな壁のうしろの上のふた（上から見えないように）
    const capShape = new THREE.Shape()
    const a0 = Math.asin(PIER_HALF / RI)
    capShape.moveTo(-PIER_HALF, 0)
    for (let i = 0; i <= 24; i++) {
      const a = -a0 + (i / 24) * a0 * 2
      capShape.lineTo(Math.sin(a) * RI, -(Math.cos(a) * RI - OLD_PIER.off))
    }
    capShape.lineTo(PIER_HALF, 0)
    const cap = new THREE.ShapeGeometry(capShape)
    // 本棚の本
    const books: THREE.BufferGeometry[] = []
    let sd = 5
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
    for (let shelf = 0; shelf < 5; shelf++) {
      let x = -1.38
      const y = 0.32 + shelf * 0.6
      while (x < 1.38) {
        const t = 0.04 + rnd() * 0.06
        const hh = 0.26 + rnd() * 0.18
        const dd = 0.2 + rnd() * 0.1
        if (rnd() < 0.06) {
          x += 0.12
          continue
        }
        const b = new THREE.BoxGeometry(t, hh, dd)
        if (rnd() < 0.08) b.rotateZ(0.25)
        b.translate(x + t / 2, y + hh / 2, 0.58 - dd / 2)
        const col = new THREE.Color(BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)])
        col.multiplyScalar(0.8 + rnd() * 0.4)
        const n = b.attributes.position.count
        const c = new Float32Array(n * 3)
        for (let i = 0; i < n; i++) col.toArray(c, i * 3)
        b.setAttribute('color', new THREE.BufferAttribute(c, 3))
        books.push(b)
        x += t + 0.004
      }
    }
    return {
      outer,
      inner,
      rail,
      wains,
      reveal: mergeGeometries(reveal)!,
      dome,
      domeIn,
      shutter,
      sky,
      ribs: mergeGeometries(ribs)!,
      ribsIn: mergeGeometries(ribsIn)!,
      cap,
      books: mergeGeometries(books)!,
      portal: archFrame(T.door.half, T.door.h, 0.32, T.wall + 0.3),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const bookMat = useMemo(() => roomLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })), [])
  const sign = useMemo(() => {
    const t = ui().earthTown.world.oldRoom
    return signTexture(
      [
        { text: t.sign, size: 70, track: 0.14, gap: 0.45, color: '#3a2a18' },
        { text: t.signSub, size: 34, color: '#6a5232', italic: true },
      ],
      1024,
      256,
      null,
      '#3a2a18',
      { serif: true, engrave: true },
    )
  }, [])
  // 扉の板：ちょうつがいの側（x = 0）から、まん中（x = 幅）へ。上はアーチの 4 分の 1
  const doorLeaf = useMemo(() => {
    const w = T.door.half - 0.04
    const spring = T.door.h - T.door.half - 0.1
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    sh.lineTo(w, 0)
    sh.lineTo(w, spring + w)
    for (let i = 1; i <= 12; i++) {
      const t = (i / 12) * (Math.PI / 2)
      sh.lineTo(w - Math.sin(t) * w, spring + Math.cos(t) * w)
    }
    sh.lineTo(0, 0)
    return new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false })
  }, [])
  const doorMat = useMemo(() => {
    // 濃いくるみ色の板：板ごとに色がちがい、木目のすじ・節・鉄のびょうがある
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 1024
    const g = c.getContext('2d')!
    let seed = 41
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const N = 5
    const pw = 512 / N
    for (let i = 0; i < N; i++) {
      const l = 22 + rnd() * 9
      g.fillStyle = `hsl(${22 + rnd() * 6}, ${42 + rnd() * 10}%, ${l}%)`
      g.fillRect(i * pw, 0, pw, 1024)
      // 木目：たてのすじ（少しうねる）
      for (let k = 0; k < 70; k++) {
        const x0 = i * pw + rnd() * pw
        const w = 0.6 + rnd() * 1.6
        g.strokeStyle = rnd() < 0.6 ? `rgba(20,10,4,${0.12 + rnd() * 0.22})` : `rgba(190,140,90,${0.05 + rnd() * 0.1})`
        g.lineWidth = w
        g.beginPath()
        const amp = rnd() * 5
        const ph = rnd() * 6
        for (let y = 0; y <= 1024; y += 32) {
          const x = Math.min(i * pw + pw - 2, Math.max(i * pw + 2, x0 + Math.sin(y / 170 + ph) * amp))
          if (y === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
      }
      // 節
      if (rnd() < 0.7) {
        const [kx, ky] = [i * pw + pw * (0.3 + rnd() * 0.4), rnd() * 1024]
        for (let q = 5; q > 0; q--) {
          g.strokeStyle = `rgba(18,8,3,${0.14 + q * 0.05})`
          g.lineWidth = 1.5
          g.beginPath()
          g.ellipse(kx, ky, q * 3.2, q * 5.5, 0, 0, Math.PI * 2)
          g.stroke()
        }
      }
      // 板のすきま（暗い溝と、となりの明るい角）
      g.fillStyle = '#120a05'
      g.fillRect(i * pw + pw - 5, 0, 5, 1024)
      g.fillStyle = 'rgba(210,160,110,0.18)'
      g.fillRect(i * pw, 0, 3, 1024)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1, 0.4)
    t.anisotropy = 8
    if (lowMemory()) shrinkTex(t, 512)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: INDOOR_ENV * 1.4 })
  }, [])
  useEffect(() => () => (doorLeaf.dispose(), doorMat.map?.dispose(), doorMat.dispose()), [doorLeaf, doorMat])
  const label = useMemo(() => {
    const t = ui().earthTown.world.oldRoom
    return signTexture(
      [
        { text: t.labelTitle, size: 54, track: 0.06, gap: 0.5 },
        { text: t.label1, size: 30, color: '#4c4030' },
        { text: t.label2, size: 30, color: '#4c4030' },
      ],
      1024,
      360,
      '#efe6d2',
      '#24211d',
      { serif: true, align: 'left', pad: 56, ruleAfter: 0, ruleColor: '#8a5a2a', grain: 0.5 },
    )
  }, [])
  useEffect(() => () => {
    sign.dispose()
    label.dispose()
  }, [sign, label])

  // ---- 光：ろうそく 3 本と月。部屋に入ると格納庫の明かりを落とし、人を照らす暖かい光を点ける ----
  const sconce = towerAt(WALL_AT.sconce, RI - 0.2)
  const candles = useMemo(
    () => [
      new THREE.Vector3(OLD_FURNITURE.table.x - 0.85, 1.2, OLD_FURNITURE.table.z - 0.3),
      new THREE.Vector3(OLD_FURNITURE.table.x + 0.9, 1.16, OLD_FURNITURE.table.z + 0.28),
      new THREE.Vector3(sconce.x, 2.05, sconce.z),
    ],
    [sconce.x, sconce.z],
  )
  const flames = useRef<THREE.Mesh[]>([])
  const glows = useRef<THREE.Sprite[]>([])
  const warm = useRef<THREE.PointLight>(null)
  const ring = useRef<THREE.Group>(null)
  const envBase = useRef<number | null>(null)
  const inK = useRef(0)
  const glowMap = useMemo(() => radialGlowTexture([[0, 1, 0.82, 0.5, 1], [0.25, 1, 0.6, 0.25, 0.35], [1, 1, 0.5, 0.2, 0]]), [])
  const moonPool = useMemo(
    () =>
      cTex(128, 256, (g) => {
        // 窓の形が床にのびた、うすい青い光（上＝窓に近いほど明るい。格子の影の線）
        const gr = g.createLinearGradient(0, 0, 0, 256)
        gr.addColorStop(0, 'rgba(110,140,220,0.13)')
        gr.addColorStop(1, 'rgba(110,140,220,0)')
        g.fillStyle = gr
        g.beginPath()
        g.moveTo(34, 0)
        g.lineTo(94, 0)
        g.lineTo(122, 256)
        g.lineTo(6, 256)
        g.fill()
        g.globalCompositeOperation = 'destination-out'
        g.fillStyle = 'rgba(0,0,0,0.6)'
        g.fillRect(61, 0, 5, 256)
        for (const y of [60, 120, 180]) g.fillRect(0, y, 128, 4)
      }),
    [],
  )
  useFrame(({ camera, clock, scene }, dt) => {
    const t = clock.getElapsedTime()
    candles.forEach((p, i) => {
      const f = 0.86 + 0.1 * Math.sin(t * 7.3 + i * 2.1) * Math.sin(t * 2.9 + i) + 0.04 * Math.sin(t * 23 + i * 5)
      const l = roomLightWorld[i]
      l.pos.copy(p)
      l.pos.y += 0.12
      l.color.setRGB(1, 0.62, 0.3)
      l.power = (i === 2 ? 1.4 : 1.2) * f
      const fl = flames.current[i]
      if (fl) fl.scale.set(1, 2.6 * f * (0.95 + 0.1 * Math.sin(t * 13 + i)), 1)
      const gl = glows.current[i]
      if (gl) gl.material.opacity = 0.55 * f
    })
    // 月：ドームのすき間の上（西）から
    const m = roomLightWorld[3]
    m.pos.set(T.x - 5.5, 9.5, T.z + 1)
    m.color.setRGB(0.55, 0.66, 1)
    m.power = 5.5
    roomLightTick(camera)
    // 渾天儀の輪が、ゆっくり回る
    if (ring.current) ring.current.rotation.y = t * 0.08
    // 部屋に入ったか（ゆっくり目がなれるように）
    const want = inOldRoom(earthWalker.x, earthWalker.z) ? 1 : 0
    inK.current += (want - inK.current) * Math.min(1, dt * 2.2)
    const kk = inK.current
    hallDim.k = 1 - 0.82 * kk
    if (kk < 0.001) {
      if (envBase.current !== null) scene.environmentIntensity = envBase.current
      envBase.current = null
    } else {
      if (envBase.current === null) envBase.current = scene.environmentIntensity
      scene.environmentIntensity = envBase.current * (1 - 0.7 * kk)
    }
    if (warm.current) warm.current.intensity = 5.5 * kk * (0.92 + 0.08 * Math.sin(t * 7.3))
  })
  useEffect(
    () => () => {
      hallDim.k = 1
    },
    [],
  )

  const tb = OLD_FURNITURE.table
  const sc = OLD_FURNITURE.scope
  const gb = OLD_FURNITURE.globe
  const ar = OLD_FURNITURE.armillary
  // 望遠鏡：ドームのすき間（西の上）へ
  const aim = { x: T.x - 3.6, y: DOME.y + 3.2, z: T.z }
  const scopeAim = Math.atan2(aim.y - 1.45, Math.hypot(aim.x - sc.x, aim.z - sc.z))
  const scopeYaw = Math.atan2(-(aim.x - sc.x), -(aim.z - sc.z))
  const winP = towerAt(WIN.a, RI)
  const poolP = towerAt(WIN.a, RI - 1.35)
  const shelfP = towerAt(OLD_FURNITURE.shelfA, RI - 0.3)
  const sx = T.x
  const sz = T.z

  return (
    <group>
      {/* ---- 外（格納庫から見える）：石の塔、上の石の胴と軒、緑青のドーム ---- */}
      <group position={[sx, 0, sz]}>
        <mesh geometry={geos.outer} material={mats.stone} castShadow receiveShadow />
        {/* 土台（少し太く、暗い石） */}
        <mesh position={[0, 0.25, 0]} material={mats.stoneDark} receiveShadow>
          <cylinderGeometry args={[T.r + 0.1, T.r + 0.14, 0.5, 72, 1, true]} />
        </mesh>
        {/* 軒の石（帯）と、ドームの下の胴 */}
        <mesh position={[0, T.h + 0.1, 0]} material={mats.trim} castShadow>
          <cylinderGeometry args={[T.r + 0.18, T.r + 0.06, 0.2, 72, 1, true]} />
        </mesh>
        <mesh position={[0, T.h + 0.2, 0]} rotation-x={-Math.PI / 2} material={mats.trim}>
          <ringGeometry args={[T.r - 0.02, T.r + 0.18, 72]} />
        </mesh>
        <mesh position={[0, T.h + 0.38, 0]} material={mats.stone} castShadow>
          <cylinderGeometry args={[T.r - 0.02, T.r - 0.02, 0.36, 72, 1, true]} />
        </mesh>
        <mesh position={[0, DOME.y - 0.04, 0]} material={mats.trim}>
          <cylinderGeometry args={[T.r + 0.04, T.r + 0.04, 0.08, 72, 1, true]} />
        </mesh>
        <group position={[0, DOME.y, 0]}>
          <mesh geometry={geos.dome} material={mats.copper} castShadow />
          <mesh geometry={geos.ribs} material={mats.copperDark} />
          <mesh geometry={geos.shutter} material={mats.copperDark} castShadow />
          {/* てっぺんの小さな玉 */}
          <mesh position={[0, DOME.r + 0.12, 0]} material={mats.copperDark}>
            <sphereGeometry args={[0.18, 16, 12]} />
          </mesh>
        </group>
        {/* 入口：砂岩のアーチ（上が半円）と、両わきのランタン */}
        <mesh geometry={geos.portal} position={[0, 0, T.r + 0.16]} material={mats.trim} castShadow />
        <mesh geometry={geos.reveal} material={mats.stoneDark} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (T.door.half + 0.75), 2.35, T.r + 0.05]}>
            <mesh position={[0, 0, 0.12]} material={mats.iron}>
              <boxGeometry args={[0.04, 0.04, 0.26]} />
            </mesh>
            <mesh position={[0, 0.06, 0.26]} material={mats.iron}>
              <coneGeometry args={[0.16, 0.12, 4]} />
            </mesh>
            <mesh position={[0, -0.1, 0.26]} material={mats.lantern}>
              <boxGeometry args={[0.15, 0.24, 0.15]} />
            </mesh>
            <sprite position={[0, -0.1, 0.3]} scale={0.9}>
              <spriteMaterial map={glowMap} transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
          </group>
        ))}
        {/* 開いた木の扉（上が丸い 2 枚。外へ開いたまま） */}
        {[-1, 1].map((sd) => (
          <group key={sd} position={[sd * (T.door.half - 0.02), 0.1, T.r + 0.3]} rotation-y={sd * 1.95} scale={[-sd, 1, 1]}>
            <mesh geometry={doorLeaf} material={doorMat} castShadow />
            {[0.55, 1.75].map((y) => (
              <mesh key={y} position={[0.42, y, 0.04]} material={mats.iron}>
                <boxGeometry args={[0.8, 0.07, 0.1]} />
              </mesh>
            ))}
            <mesh position={[0.92, 1.15, 0.06]} material={mats.iron}>
              <torusGeometry args={[0.07, 0.014, 6, 14]} />
            </mesh>
          </group>
        ))}
        {/* 入口の上の、彫った文字 */}
        <mesh position={[0, T.door.h + 0.7, T.r + 0.17]}>
          <planeGeometry args={[2.9, 0.72]} />
          <meshStandardMaterial map={sign} transparent alphaTest={0.2} roughness={0.8} envMapIntensity={INDOOR_ENV} />
        </mesh>
      </group>
      {/* 説明板：庭の道のわき（扉へ向かう人のほうを向く） */}
      <Lectern tex={label} x={sx - 3.7} z={-42.6} yaw={0.6} />

      {/* ---- 中 ---- */}
      <group position={[sx, 0, sz]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR, 0]} material={mats.floor}>
          <circleGeometry args={[RI + 0.03, 72]} />
        </mesh>
        <mesh geometry={geos.inner} material={mats.plaster} />
        <mesh geometry={geos.wains} material={mats.wainscot} />
        {/* 腰板の上の笠木（帯） */}
        <mesh geometry={geos.rail} material={mats.darkWood} />
        {/* ドームの中（漆喰と木のリブ）と、すき間の夜空。胴の下のふち */}
        <group position={[0, DOME.y, 0]}>
          <mesh geometry={geos.domeIn} material={mats.domeIn} />
          <mesh geometry={geos.ribsIn} material={mats.beam} />
          <mesh geometry={geos.sky} material={mats.nightDome} />
        </group>
        <mesh position={[0, DOME.y - 0.01, 0]} rotation-x={Math.PI / 2} material={mats.beam}>
          <ringGeometry args={[RI - 0.15, DOME.r, 72]} />
        </mesh>
        {/* 四分儀の平らな壁（北）：漆喰と腰板、うしろの上のふた */}
        <mesh position={[0, T.h / 2 + 0.3, -OLD_PIER.off]} material={mats.plaster}>
          <planeGeometry args={[PIER_HALF * 2 + 0.06, T.h + 0.6]} />
        </mesh>
        <mesh position={[0, 0.575, -OLD_PIER.off + 0.012]} material={mats.wainscot}>
          <planeGeometry args={[PIER_HALF * 2 + 0.06, 1.15]} />
        </mesh>
        <mesh geometry={geos.cap} position={[0, T.h + 0.55, -OLD_PIER.off]} rotation-x={Math.PI / 2} material={mats.beam} />
      </group>

      {/* 窓：外の夜、窓わく、カーテン。床に、月明かりのうすい窓の形 */}
      <group position={[winP.x, 0, winP.z]} rotation-y={faceIn(WIN.a)}>
        <Window mats={mats} />
      </group>
      <group position={[poolP.x, FLOOR + 0.006, poolP.z]} rotation-y={faceIn(WIN.a)}>
        <mesh rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.5, 2.4]} />
          <meshBasicMaterial map={moonPool} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>
      {/* 四分儀と、内側の壁画 */}
      <Quadrant mats={mats} />
      {/* 東の壁：ティコの宇宙の図と、月のスケッチ、ろうそく立て */}
      {(() => {
        const p = towerAt(WALL_AT.tycho, RI - 0.12)
        return (
          <group position={[p.x, 0, p.z]} rotation-y={faceIn(WALL_AT.tycho)}>
            <mesh position={[0, 2.3, 0]} material={mats.gilt}>
              <boxGeometry args={[1.9, 1.9, 0.05]} />
            </mesh>
            <mesh position={[0, 2.3, 0.03]} material={mats.tycho}>
              <planeGeometry args={[1.72, 1.72]} />
            </mesh>
          </group>
        )
      })()}
      {(() => {
        const p = towerAt(WALL_AT.moon, RI - 0.06)
        return (
          <group position={[p.x, 0, p.z]} rotation-y={faceIn(WALL_AT.moon)}>
            <mesh position={[0, 2.1, 0]} material={mats.gilt}>
              <boxGeometry args={[0.8, 1.0, 0.04]} />
            </mesh>
            <mesh position={[0, 2.1, 0.025]} material={mats.moon}>
              <planeGeometry args={[0.68, 0.86]} />
            </mesh>
          </group>
        )
      })()}
      {(() => {
        const p = towerAt(WALL_AT.sconce, RI - 0.04)
        return (
          <group position={[p.x, 0, p.z]} rotation-y={faceIn(WALL_AT.sconce)}>
            <mesh position={[0, 1.8, 0.04]} material={mats.brass}>
              <boxGeometry args={[0.12, 0.3, 0.04]} />
            </mesh>
            <mesh position={[0, 1.84, 0.13]} material={mats.brass}>
              <cylinderGeometry args={[0.05, 0.03, 0.04, 10]} />
            </mesh>
          </group>
        )
      })()}

      {/* 本棚（北西の壁ぞい） */}
      <group position={[shelfP.x, 0, shelfP.z]} rotation-y={faceIn(OLD_FURNITURE.shelfA)}>
        <Bookshelf mat={mats.darkWood} />
        <mesh geometry={geos.books} material={bookMat} />
      </group>

      {/* じゅうたんと机 */}
      <mesh rotation-x={-Math.PI / 2} rotation-z={0.04} position={[tb.x, FLOOR + 0.004, tb.z]} material={mats.rug}>
        <planeGeometry args={[3.2, 4.2]} />
      </mesh>
      <Table mats={mats} />
      {/* ろうそく（机の上 2 本、壁 1 本）：火と、まわりのにじみ */}
      {candles.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          {i < 2 && (
            <>
              <mesh position={[0, -0.2, 0]} material={mats.brass}>
                <cylinderGeometry args={[0.035, 0.07, 0.2, 12]} />
              </mesh>
              <mesh position={[0, -0.3, 0]} material={mats.brass}>
                <cylinderGeometry args={[0.1, 0.1, 0.015, 16]} />
              </mesh>
            </>
          )}
          <mesh position={[0, -0.04, 0]} material={mats.wax}>
            <cylinderGeometry args={[0.022, 0.024, i < 2 ? 0.16 : 0.12, 10]} />
          </mesh>
          <mesh ref={(m) => { if (m) flames.current[i] = m }} position={[0, 0.07, 0]} material={mats.flame}>
            <sphereGeometry args={[0.012, 8, 8]} />
          </mesh>
          <sprite ref={(s) => { if (s) glows.current[i] = s }} position={[0, 0.08, 0]} scale={0.32}>
            <spriteMaterial map={glowMap} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}
      {/* 人を照らす暖かい光（部屋に入ったときだけ点く） */}
      <pointLight ref={warm} position={[tb.x, 2.2, tb.z + 0.6]} color="#ffb070" intensity={0} distance={9} decay={1.6} />

      {/* 望遠鏡（ドームのすき間へ） */}
      <group position={[sc.x, 0, sc.z]}>
        <Tripod mat={mats.oak} brass={mats.brass} />
        <group position={[0, 1.45, 0]} rotation-y={scopeYaw}>
          <group rotation-x={scopeAim}>
            <mesh rotation-x={-Math.PI / 2} position={[0, 0, -0.35]} material={mats.leather}>
              <cylinderGeometry args={[0.042, 0.06, 1.7, 16]} />
            </mesh>
            {[-1.15, -0.6, 0.0, 0.42].map((z) => (
              <mesh key={z} rotation-x={-Math.PI / 2} position={[0, 0, z]} material={mats.brass}>
                <cylinderGeometry args={[z < -1 ? 0.05 : 0.064 - (z + 1.2) * 0.004, z < -1 ? 0.05 : 0.064 - (z + 1.2) * 0.004, 0.05, 16]} />
              </mesh>
            ))}
            <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0.56]} material={mats.brass}>
              <cylinderGeometry args={[0.022, 0.03, 0.24, 12]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* 天球儀 */}
      <group position={[gb.x, 0, gb.z]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.cos(i * 1.57 + 0.78) * 0.36, 0.42, Math.sin(i * 1.57 + 0.78) * 0.36]} rotation={[Math.sin(i * 1.57 + 0.78) * 0.25, 0, -Math.cos(i * 1.57 + 0.78) * 0.25]} material={mats.oak}>
            <cylinderGeometry args={[0.035, 0.03, 0.86, 8]} />
          </mesh>
        ))}
        <mesh position={[0, 0.06, 0]} material={mats.oak}>
          <cylinderGeometry args={[0.36, 0.4, 0.06, 20]} />
        </mesh>
        <mesh position={[0, 0.86, 0]} rotation-x={-Math.PI / 2} material={mats.oak}>
          <ringGeometry args={[0.47, 0.6, 48]} />
        </mesh>
        <mesh position={[0, 0.85, 0]} rotation-x={Math.PI / 2} material={mats.darkWood}>
          <ringGeometry args={[0.47, 0.6, 48]} />
        </mesh>
        <group position={[0, 0.86, 0]} rotation-z={0.41}>
          <mesh material={mats.globe}>
            <sphereGeometry args={[0.44, 40, 24]} />
          </mesh>
          <mesh rotation-y={Math.PI / 2} material={mats.brass}>
            <torusGeometry args={[0.47, 0.012, 8, 64]} />
          </mesh>
        </group>
      </group>

      {/* 渾天儀：輪がゆっくり回る */}
      <group position={[ar.x, 0, ar.z]}>
        <mesh position={[0, 0.5, 0]} material={mats.oak}>
          <cylinderGeometry args={[0.07, 0.12, 1.0, 14]} />
        </mesh>
        <mesh position={[0, 0.04, 0]} material={mats.oak}>
          <cylinderGeometry args={[0.3, 0.34, 0.08, 18]} />
        </mesh>
        <mesh position={[0, 1.02, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.05, 0.08, 0.06, 14]} />
        </mesh>
        <group position={[0, 1.42, 0]}>
          <mesh material={mats.brass}>
            <torusGeometry args={[0.36, 0.011, 8, 64]} />
          </mesh>
          <mesh rotation-x={Math.PI / 2} material={mats.brass}>
            <torusGeometry args={[0.36, 0.011, 8, 64]} />
          </mesh>
          <group ref={ring} rotation-z={0.41}>
            <mesh rotation-x={Math.PI / 2} material={mats.bronze}>
              <torusGeometry args={[0.31, 0.022, 8, 64]} />
            </mesh>
            <mesh rotation-y={Math.PI / 2} material={mats.brass}>
              <torusGeometry args={[0.31, 0.009, 8, 64]} />
            </mesh>
            <mesh rotation-x={Math.PI / 2 + 0.41} material={mats.brass}>
              <torusGeometry args={[0.28, 0.008, 8, 64]} />
            </mesh>
            <mesh rotation-x={Math.PI / 2} material={mats.brass}>
              <cylinderGeometry args={[0.005, 0.005, 0.8, 6]} />
            </mesh>
          </group>
          <mesh material={mats.earth}>
            <sphereGeometry args={[0.06, 16, 12]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/** 窓（壁の上に置く。+z が部屋の中、-z が壁の奥） */
function Window({ mats }: { mats: ReturnType<typeof useMats> }) {
  const r = WIN.w / 2
  const frame = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    parts.push(archFrame(r, WIN.y1 - WIN.y0, 0.1, 0.14, 0).translate(0, WIN.y0, 0.07).toNonIndexed())
    const top = WIN.y1 - r
    const v = new THREE.BoxGeometry(0.04, WIN.y1 - WIN.y0 - 0.05, 0.05)
    v.translate(0, (WIN.y0 + WIN.y1) / 2 - 0.02, -0.06)
    parts.push(v.toNonIndexed())
    for (let i = 1; i <= 4; i++) {
      const y = WIN.y0 + ((top - WIN.y0) * i) / 4.4
      const h = new THREE.BoxGeometry(WIN.w, 0.035, 0.05)
      h.translate(0, y, -0.06)
      parts.push(h.toNonIndexed())
    }
    const sill = new THREE.BoxGeometry(WIN.w + 0.4, 0.07, 0.34)
    sill.translate(0, WIN.y0 - 0.07, 0.08)
    parts.push(sill.toNonIndexed())
    return mergeGeometries(parts)!
  }, [r])
  const sky = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-r, WIN.y0)
    s.lineTo(-r, WIN.y1 - r)
    s.absarc(0, WIN.y1 - r, r, Math.PI, 0, true)
    s.lineTo(r, WIN.y0)
    const g = new THREE.ShapeGeometry(s, 20)
    const uv = g.attributes.uv
    const pos = g.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + r) / WIN.w, (pos.getY(i) - WIN.y0) / (WIN.y1 - WIN.y0))
    return g
  }, [r])
  const curtain = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.62, 3.3, 24, 8)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const gather = 0.65 + 0.35 * ((y + 1.65) / 3.3)
      pos.setZ(i, Math.sin(x * 34) * 0.045 * gather)
    }
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <group>
      <mesh geometry={sky} position={[0, 0, -0.3]} material={mats.night} />
      <mesh geometry={sky} position={[0, 0, -0.12]} material={mats.glassDark} />
      <mesh geometry={frame} material={mats.darkWood} />
      {/* 窓の奥行き（わきの壁の厚み） */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (r + 0.04), (WIN.y0 + WIN.y1 - r) / 2, -0.15]} rotation-y={(sx * Math.PI) / 2} material={mats.plaster}>
          <planeGeometry args={[0.32, WIN.y1 - r - WIN.y0]} />
        </mesh>
      ))}
      {[-1, 1].map((sx) => (
        <mesh key={sx} geometry={curtain} position={[sx * (r + 0.42), 1.95, 0.16]} material={mats.velvet} />
      ))}
      <mesh position={[0, 3.62, 0.18]} rotation-z={Math.PI / 2} material={mats.brass}>
        <cylinderGeometry args={[0.018, 0.018, WIN.w + 1.6, 8]} />
      </mesh>
    </group>
  )
}

function Quadrant({ mats }: { mats: ReturnType<typeof useMats> }) {
  const q = QUAD
  const geos = useMemo(() => {
    const band = new THREE.RingGeometry(q.r - 0.22, q.r, 64, 1, -Math.PI / 2, Math.PI / 2)
    const uv = band.attributes.uv
    const pos = band.attributes.position
    for (let i = 0; i < uv.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i))
      const rr = Math.hypot(pos.getX(i), pos.getY(i))
      uv.setXY(i, (a + Math.PI / 2) / (Math.PI / 2), (rr - (q.r - 0.22)) / 0.22)
    }
    const rim = (r: number) => {
      const t = new THREE.TorusGeometry(r, 0.03, 8, 64, Math.PI / 2)
      t.rotateZ(-Math.PI / 2)
      return t
    }
    const armA = new THREE.BoxGeometry(0.1, q.r, 0.04)
    armA.translate(0, -q.r / 2, 0)
    const armB = new THREE.BoxGeometry(q.r, 0.1, 0.04)
    armB.translate(q.r / 2, 0, 0)
    const sight = new THREE.BoxGeometry(q.r + 0.15, 0.06, 0.05)
    sight.translate((q.r + 0.15) / 2, 0, 0.04)
    const mural = new THREE.CircleGeometry(q.r - 0.2, 48, -Math.PI / 2, Math.PI / 2)
    const muv = mural.attributes.uv
    const mpos = mural.attributes.position
    for (let i = 0; i < muv.count; i++) muv.setXY(i, mpos.getX(i) / q.r, 1 + mpos.getY(i) / q.r)
    return { band, rim: mergeGeometries([rim(q.r), rim(q.r - 0.22)])!, arms: mergeGeometries([armA, armB])!, sight, mural }
  }, [q])
  const sight = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (sight.current) sight.current.rotation.z = -0.62 + 0.08 * Math.sin(clock.getElapsedTime() * 0.15)
  })
  return (
    <group position={[q.x, q.y, PIER_Z + 0.04]}>
      <mesh geometry={geos.mural} position={[0, 0, -0.012]} material={mats.mural} />
      <mesh geometry={geos.band} material={mats.scale} />
      <mesh geometry={geos.rim} material={mats.brass} />
      <mesh geometry={geos.arms} material={mats.bronze} />
      <mesh ref={sight} geometry={geos.sight} material={mats.brass} />
      <mesh rotation-x={Math.PI / 2} material={mats.brass}>
        <cylinderGeometry args={[0.07, 0.07, 0.14, 16]} />
      </mesh>
    </group>
  )
}

/** 本棚（壁の上に置く。うしろが z 0、前が +z、幅は x -1.45〜1.45） */
function Bookshelf({ mat }: { mat: THREE.Material }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const add = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d)
      g.translate(x, y, z)
      parts.push(g)
    }
    const dz = 0.62
    add(2.9, 3.2, 0.04, 0, 1.6, 0.02)
    for (const x of [-1.45, 0, 1.45]) add(0.06, 3.2, dz, x, 1.6, dz / 2)
    for (let i = 0; i < 6; i++) add(2.9, 0.04, dz, 0, 0.3 + i * 0.6, dz / 2)
    add(3.0, 0.12, dz + 0.1, 0, 3.24, dz / 2)
    return mergeGeometries(parts)!
  }, [])
  return <mesh geometry={geo} material={mat} />
}
