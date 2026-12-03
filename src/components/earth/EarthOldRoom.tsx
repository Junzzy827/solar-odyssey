import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ui } from '../../i18n'
import { radialGlowTexture } from '../radialGlow'
import { earthWalker } from './EarthActors'
import { OLD_FURNITURE, OLD_ROOM, inOldRoom } from './townLayout'
import { SERIF, signTexture } from './earthSigns'
import { hallDim, roomLightTick, roomLightWorld, roomLit } from './oldRoomLight'

// 昔の天文台の部屋（格納庫の西の隅）。
// 1600 年ごろ、望遠鏡が生まれたころの観測室を、博物館の中の「時代の部屋」として再現する。
// 参考：ティコ・ブラーエの壁の四分儀（1598 年の版画）、ベナートキ城の窓の部屋（暗い部屋と縦長の窓）。
// 外は黒い木組みと漆喰の壁。中は腰板と漆喰、板の床、梁の天井。光はろうそく 3 本と、窓の外の月明かりだけ。

const o = OLD_ROOM
const IN = { x0: o.x0 + o.wall, x1: o.x1 - o.wall, z0: o.z0 + o.wall, z1: o.z1 - o.wall }
const CX = (IN.x0 + IN.x1) / 2
const CZ = (IN.z0 + IN.z1) / 2
const W = IN.x1 - IN.x0
const D = IN.z1 - IN.z0
const FLOOR = 0.106
/** 窓（西の壁）：中心の z、幅、下と上（上は半円のアーチ） */
const WIN = { z: -57.4, w: 1.3, y0: 0.95, y1: 3.45 }
/** 四分儀（北の壁）：円の中心と半径 */
const QUAD = { x: -22.2, y: 4.08, r: 3.55 }

// ---- 画像（canvas） ---------------------------------------------------------------------------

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

/** 板の床：幅 0.22 m の板、長さはまちまち（1 枚 = 3.5 m 角） */
const plankTex = () =>
  cTex(1024, 1024, (g, rnd) => {
    const n = 16
    const bw = 1024 / n
    for (let i = 0; i < n; i++) {
      let y = -rnd() * 400
      while (y < 1024) {
        const len = 260 + rnd() * 520
        const v = 0.75 + rnd() * 0.3
        g.fillStyle = `rgb(${Math.round(132 * v)},${Math.round(90 * v)},${Math.round(54 * v)})`
        g.fillRect(i * bw, y, bw, len)
        // 木目
        for (let k = 0; k < 9; k++) {
          g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,24,12' : '170,120,70'},${0.08 + rnd() * 0.1})`
          g.lineWidth = 1 + rnd() * 2
          g.beginPath()
          const x = i * bw + 4 + rnd() * (bw - 8)
          g.moveTo(x, y)
          g.bezierCurveTo(x + (rnd() - 0.5) * 10, y + len * 0.3, x + (rnd() - 0.5) * 10, y + len * 0.7, x + (rnd() - 0.5) * 6, y + len)
          g.stroke()
        }
        // 継ぎ目と、すりへった明るさ
        g.fillStyle = 'rgba(20,12,6,0.85)'
        g.fillRect(i * bw, y, bw, 3)
        y += len
      }
      g.fillStyle = 'rgba(18,10,5,0.9)'
      g.fillRect(i * bw, 0, 3, 1024)
    }
    // 歩いてすりへった所（まん中ほど明るく、すみは暗い）は、部屋の床全体にうすく
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '200,160,110'},${0.03 + rnd() * 0.04})`
      g.beginPath()
      g.arc(rnd() * 1024, rnd() * 1024, 30 + rnd() * 120, 0, 7)
      g.fill()
    }
  })

/** 中の壁：下 1.15 m は黒っぽい樫の腰板（わくのある板）、上は古い漆喰（1 枚 = 幅 2 m、高さ = 天井まで） */
const innerWallTex = () =>
  cTex(512, 1024, (g, rnd) => {
    const H = 1024
    const pxm = H / o.h
    // 漆喰：あたたかい灰色がかった白、むら
    g.fillStyle = '#d2cab8'
    g.fillRect(0, 0, 512, H)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${rnd() < 0.55 ? '90,70,45' : '235,225,200'},${0.03 + rnd() * 0.06})`
      g.beginPath()
      g.arc(rnd() * 512, rnd() * H, 10 + rnd() * 70, 0, 7)
      g.fill()
    }
    // 上の方は、ろうそくのすすで暗く
    const sm = g.createLinearGradient(0, 0, 0, H * 0.5)
    sm.addColorStop(0, 'rgba(40,28,18,0.32)')
    sm.addColorStop(1, 'rgba(40,28,18,0)')
    g.fillStyle = sm
    g.fillRect(0, 0, 512, H * 0.5)
    // 天井の下のへり（木の回り縁）
    g.fillStyle = '#3a2618'
    g.fillRect(0, 0, 512, 0.14 * pxm)
    // 腰板
    const top = H - 1.15 * pxm
    g.fillStyle = '#3b2717'
    g.fillRect(0, top, 512, H - top)
    // 笠木（上のへり）
    g.fillStyle = '#5a3c24'
    g.fillRect(0, top - 10, 512, 14)
    g.fillStyle = 'rgba(255,220,170,0.18)'
    g.fillRect(0, top - 10, 512, 2)
    // わくの中の板（幅 0.5 m × 2）
    for (let i = 0; i < 4; i++) {
      const x = i * 128 + 16
      const y = top + 26
      const w = 96
      const h = H - top - 60
      g.fillStyle = '#2f1f12'
      g.fillRect(x, y, w, h)
      g.fillStyle = 'rgba(255,215,160,0.10)'
      g.fillRect(x, y + h - 3, w, 3)
      g.fillRect(x + w - 3, y, 3, h)
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.fillRect(x, y, w, 4)
      g.fillRect(x, y, 4, h)
      for (let k = 0; k < 6; k++) {
        g.strokeStyle = `rgba(90,60,35,${0.2 + rnd() * 0.2})`
        g.beginPath()
        const xx = x + 8 + rnd() * (w - 16)
        g.moveTo(xx, y + 6)
        g.lineTo(xx + (rnd() - 0.5) * 8, y + h - 6)
        g.stroke()
      }
    }
    // 幅木
    g.fillStyle = '#20150c'
    g.fillRect(0, H - 22, 512, 22)
  })

/** 外の壁：黒く塗った木組みと、白い漆喰（1 枚 = 幅 3 m、高さ = 部屋の高さ） */
const outerWallTex = () =>
  cTex(768, 1126, (g, rnd) => {
    const H = 1126
    g.fillStyle = '#d6ccb6'
    g.fillRect(0, 0, 768, H)
    for (let i = 0; i < 200; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '120,100,70' : '250,245,230'},${0.04 + rnd() * 0.05})`
      g.beginPath()
      g.arc(rnd() * 768, rnd() * H, 8 + rnd() * 50, 0, 7)
      g.fill()
    }
    const beam = (x: number, y: number, w: number, h: number) => {
      g.fillStyle = '#2a1d14'
      g.fillRect(x, y, w, h)
      g.fillStyle = 'rgba(255,230,190,0.08)'
      g.fillRect(x, y, Math.min(w, 3), h)
    }
    const b = 34
    beam(0, 0, 768, b)
    beam(0, H - 70, 768, 70)
    beam(0, H * 0.46, 768, b)
    beam(0, 0, b, H)
    beam(384 - b / 2, 0, b, H)
    // ななめの筋かい
    g.save()
    g.strokeStyle = '#2a1d14'
    g.lineWidth = b
    g.beginPath()
    g.moveTo(b, H * 0.46)
    g.lineTo(384 - b, b)
    g.moveTo(384 + b, b)
    g.lineTo(768 - b / 2, H * 0.46)
    g.stroke()
    g.restore()
  })

/** 天井：すすけた漆喰 */
const ceilTex = () =>
  cTex(256, 256, (g, rnd) => {
    g.fillStyle = '#6e5e48'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 80; i++) {
      g.fillStyle = `rgba(${rnd() < 0.6 ? '30,22,14' : '160,140,110'},${0.05 + rnd() * 0.06})`
      g.beginPath()
      g.arc(rnd() * 256, rnd() * 256, 8 + rnd() * 40, 0, 7)
      g.fill()
    }
  }, [3, 3])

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

// ---- 部屋 ----------------------------------------------------------------------------------

/** 壁（中の面）に穴をあけた板 */
function holedWall(w: number, h: number, hole: THREE.Path | null) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, h)
  s.lineTo(-w / 2, h)
  s.lineTo(-w / 2, 0)
  if (hole) s.holes.push(hole)
  const g = new THREE.ShapeGeometry(s)
  // 1 枚の画像 = 幅 2 m・高さ全部
  const uv = g.attributes.uv
  const pos = g.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / 2, pos.getY(i) / o.h)
  return g
}

function rectHole(x0: number, x1: number, y0: number, y1: number, arch = false) {
  const p = new THREE.Path()
  p.moveTo(x0, y0)
  p.lineTo(x0, arch ? y1 - (x1 - x0) / 2 : y1)
  if (arch) p.absarc((x0 + x1) / 2, y1 - (x1 - x0) / 2, (x1 - x0) / 2, Math.PI, 0, true)
  else p.lineTo(x1, y1)
  p.lineTo(x1, y0)
  p.lineTo(x0, y0)
  return p
}

function useMats() {
  return useMemo(() => {
    const floor = plankTex()
    floor.repeat.set(W / 3.5, D / 3.5)
    const outer = outerWallTex()
    return {
      floor: roomLit(new THREE.MeshStandardMaterial({ map: floor, roughness: 0.62 })),
      wall: roomLit(new THREE.MeshStandardMaterial({ map: innerWallTex(), roughness: 0.9 })),
      ceil: roomLit(new THREE.MeshStandardMaterial({ map: ceilTex(), roughness: 0.95 })),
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
      outer: new THREE.MeshStandardMaterial({ map: outer, roughness: 0.85, envMapIntensity: 0.32 }),
      outerDark: new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.7, envMapIntensity: 0.32 }),
      flame: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
    }
  }, [])
}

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

export function OldObservatoryRoom() {
  const mats = useMats()
  const geos = useMemo(() => {
    // 南の壁の中の面（入口の穴）と、西の壁の中の面（窓の穴）
    const south = holedWall(W + 0.04, o.h, rectHole(-(o.door.x + o.door.half - CX), -(o.door.x - o.door.half - CX), 0, o.door.h, true))
    const west = holedWall(D + 0.04, o.h, rectHole(-(WIN.z + WIN.w / 2 - CZ), -(WIN.z - WIN.w / 2 - CZ), WIN.y0, WIN.y1, true))
    const plain = (w: number) => holedWall(w + 0.04, o.h, null)
    // 天井の梁（東西に、1.4 m おき）
    const beams: THREE.BufferGeometry[] = []
    for (let z = IN.z0 + 0.9; z < IN.z1 - 0.5; z += 1.4) {
      const b = new THREE.BoxGeometry(W, 0.26, 0.2)
      b.translate(CX, o.h - 0.13, z)
      beams.push(b)
    }
    // 本棚の本（3 段 × 両側）
    const books: THREE.BufferGeometry[] = []
    let s = 5
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    const shelfX = IN.x0 + 0.35
    for (let shelf = 0; shelf < 5; shelf++) {
      let z = o.z0 + 1.35
      const y = 0.32 + shelf * 0.6
      while (z < o.z0 + 5.05) {
        const t = 0.04 + rnd() * 0.06
        const hh = 0.26 + rnd() * 0.18
        const dd = 0.2 + rnd() * 0.1
        if (rnd() < 0.06) {
          z += 0.12
          continue
        }
        const b = new THREE.BoxGeometry(dd, hh, t)
        const lean = rnd() < 0.08 ? 0.25 : 0
        b.rotateX(lean)
        b.translate(shelfX + 0.15 - dd / 2 + 0.12, y + hh / 2, z + t / 2)
        const col = new THREE.Color(BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)])
        col.multiplyScalar(0.8 + rnd() * 0.4)
        const n = b.attributes.position.count
        const c = new Float32Array(n * 3)
        for (let i = 0; i < n; i++) col.toArray(c, i * 3)
        b.setAttribute('color', new THREE.BufferAttribute(c, 3))
        books.push(b)
        z += t + 0.004
      }
    }
    return { south, west, plain, beams: mergeGeometries(beams)!, books: mergeGeometries(books)! }
  }, [])
  const bookMat = useMemo(() => roomLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })), [])
  const sign = useMemo(() => {
    const t = ui().earthTown.world.oldRoom
    return signTexture(
      [
        { text: t.sign, size: 70, track: 0.14, gap: 0.45, color: '#e9dcc0' },
        { text: t.signSub, size: 34, color: '#c8a868', italic: true },
      ],
      1024,
      256,
      '#24180f',
      '#e9dcc0',
      { serif: true, frame: '#8a6a3a', grain: 0.5 },
    )
  }, [])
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
  const candles = useMemo(
    () => [
      new THREE.Vector3(OLD_FURNITURE.table.x - 0.85, 1.2, OLD_FURNITURE.table.z - 0.3),
      new THREE.Vector3(OLD_FURNITURE.table.x + 0.9, 1.16, OLD_FURNITURE.table.z + 0.28),
      new THREE.Vector3(IN.x1 - 0.18, 2.05, CZ + 0.2),
    ],
    [],
  )
  const flames = useRef<THREE.Mesh[]>([])
  const glows = useRef<THREE.Sprite[]>([])
  const warm = useRef<THREE.PointLight>(null)
  const ring = useRef<THREE.Group>(null)
  const envBase = useRef<number | null>(null)
  const inK = useRef(0)
  const moonPool = useMemo(
    () =>
      cTex(256, 128, (g) => {
        // 窓の形が床にのびた、うすい青い光（窓に近いほど明るい。格子の影の線）
        const gr = g.createLinearGradient(0, 0, 256, 0)
        gr.addColorStop(0, 'rgba(110,140,220,0.30)')
        gr.addColorStop(1, 'rgba(110,140,220,0)')
        g.fillStyle = gr
        g.beginPath()
        g.moveTo(0, 34)
        g.lineTo(256, 10)
        g.lineTo(256, 118)
        g.lineTo(0, 94)
        g.fill()
        g.globalCompositeOperation = 'destination-out'
        g.fillStyle = 'rgba(0,0,0,0.6)'
        g.fillRect(0, 62, 256, 5)
        for (const x of [60, 120, 180]) g.fillRect(x, 0, 4, 128)
      }),
    [],
  )
  const glowMap = useMemo(() => radialGlowTexture([[0, 1, 0.82, 0.5, 1], [0.25, 1, 0.6, 0.25, 0.35], [1, 1, 0.5, 0.2, 0]]), [])
  useFrame(({ camera, clock, scene }, dt) => {
    const t = clock.getElapsedTime()
    const k = 0.62
    candles.forEach((p, i) => {
      const f = 0.86 + 0.1 * Math.sin(t * 7.3 + i * 2.1) * Math.sin(t * 2.9 + i) + 0.04 * Math.sin(t * 23 + i * 5)
      const l = roomLightWorld[i]
      l.pos.copy(p)
      l.pos.y += 0.12
      l.color.setRGB(1, 0.62, 0.3)
      l.power = (i === 2 ? 1.8 : 1.45) * f * k
      const fl = flames.current[i]
      if (fl) fl.scale.set(1, 2.6 * f * (0.95 + 0.1 * Math.sin(t * 13 + i)), 1)
      const gl = glows.current[i]
      if (gl) gl.material.opacity = 0.55 * f
    })
    // 月：窓の外、少し上から
    const m = roomLightWorld[3]
    m.pos.set(IN.x0 - 2.6, 3.6, WIN.z + 0.6)
    m.color.setRGB(0.55, 0.66, 1)
    m.power = 2.4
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
  // 望遠鏡：窓（西）のほうへ、少し上向き
  const scopeAim = Math.atan2(WIN.y0 + 1.6 - 1.45, Math.hypot(sc.x - (IN.x0 - 1), sc.z - WIN.z))
  const scopeYaw = Math.atan2(-(IN.x0 - 1 - sc.x), -(WIN.z - sc.z))

  return (
    <group>
      {/* ---- 外（格納庫から見える面）：黒い木組みと漆喰、屋根の板 ---- */}
      <OuterWalls outer={mats.outer} dark={mats.outerDark} />
      {/* 入口の上の看板 */}
      <mesh position={[o.door.x, o.door.h + 0.75, o.z1 + 0.02]}>
        <planeGeometry args={[3.2, 0.8]} />
        <meshStandardMaterial map={sign} roughness={0.7} envMapIntensity={0.32} />
      </mesh>
      {/* 入口のわく（太い木） */}
      <DoorFrame mat={mats.outerDark} />
      {/* 入口の前の説明板 */}
      <group position={[o.door.x + 2.3, 0, o.z1 + 0.9]} rotation-y={-0.25}>
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[0.1, 1.0, 0.1]} />
          <meshStandardMaterial color="#3a3d42" />
        </mesh>
        <mesh position={[0, 1.08, 0.04]} rotation-x={-0.55}>
          <boxGeometry args={[1.5, 0.55, 0.04]} />
          <meshStandardMaterial color="#3a3d42" />
        </mesh>
        <mesh position={[0, 1.1, 0.075]} rotation-x={-0.55}>
          <planeGeometry args={[1.42, 0.5]} />
          <meshBasicMaterial map={label} toneMapped={false} />
        </mesh>
      </group>

      {/* ---- 中 ---- */}
      <mesh rotation-x={-Math.PI / 2} position={[CX, FLOOR, CZ]} material={mats.floor}>
        <planeGeometry args={[W + 0.04, D + 0.04]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[CX, o.h - 0.002, CZ]} material={mats.ceil}>
        <planeGeometry args={[W + 0.04, D + 0.04]} />
      </mesh>
      <mesh geometry={geos.beams} material={mats.beam} />
      {/* 北（四分儀の壁）・東・南（入口）・西（窓） */}
      <mesh geometry={geos.plain(W)} position={[CX, 0, IN.z0 + 0.002]} material={mats.wall} />
      <mesh geometry={geos.plain(D)} position={[IN.x1 - 0.002, 0, CZ]} rotation-y={-Math.PI / 2} material={mats.wall} />
      <mesh geometry={geos.south} position={[CX, 0, IN.z1 - 0.002]} rotation-y={Math.PI} material={mats.wall} />
      <mesh geometry={geos.west} position={[IN.x0 + 0.002, 0, CZ]} rotation-y={Math.PI / 2} material={mats.wall} />

      {/* 窓：外の夜、窓わく、カーテン。床に、月明かりのうすい窓の形 */}
      <Window mats={mats} />
      <mesh rotation-x={-Math.PI / 2} position={[IN.x0 + 1.5, FLOOR + 0.006, WIN.z + 0.25]}>
        <planeGeometry args={[2.6, 1.5]} />
        <meshBasicMaterial map={moonPool} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {/* 四分儀と、うしろの壁画 */}
      <Quadrant mats={mats} />
      {/* 東の壁：ティコの宇宙の図と、月のスケッチ */}
      <group position={[IN.x1 - 0.03, 0, CZ - 2.1]} rotation-y={-Math.PI / 2}>
        <mesh position={[0, 2.25, 0]} material={mats.gilt}>
          <boxGeometry args={[2.1, 2.1, 0.05]} />
        </mesh>
        <mesh position={[0, 2.25, 0.03]} material={mats.tycho}>
          <planeGeometry args={[1.9, 1.9]} />
        </mesh>
      </group>
      <group position={[IN.x1 - 0.03, 0, CZ + 2.3]} rotation-y={-Math.PI / 2}>
        <mesh position={[0, 2.1, 0]} material={mats.gilt}>
          <boxGeometry args={[0.8, 1.0, 0.04]} />
        </mesh>
        <mesh position={[0, 2.1, 0.025]} material={mats.moon}>
          <planeGeometry args={[0.68, 0.86]} />
        </mesh>
      </group>
      {/* 壁のろうそく立て（東の壁） */}
      <group position={[IN.x1 - 0.06, 0, CZ + 0.2]}>
        <mesh position={[-0.06, 1.8, 0]} material={mats.brass}>
          <boxGeometry args={[0.04, 0.3, 0.12]} />
        </mesh>
        <mesh position={[-0.13, 1.84, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.05, 0.03, 0.04, 10]} />
        </mesh>
      </group>

      {/* 本棚（西の壁、北より） */}
      <Bookshelf mats={mats} />
      <mesh geometry={geos.books} material={bookMat} />

      {/* じゅうたんと机 */}
      <mesh rotation-x={-Math.PI / 2} rotation-z={0.04} position={[tb.x, FLOOR + 0.004, tb.z]} material={mats.rug}>
        <planeGeometry args={[3.2, 4.4]} />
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

      {/* 望遠鏡（窓に向けて） */}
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

      {/* 天球儀（南東のすみ） */}
      <group position={[gb.x, 0, gb.z]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.cos(i * 1.57 + 0.78) * 0.36, 0.42, Math.sin(i * 1.57 + 0.78) * 0.36]} rotation={[Math.sin(i * 1.57 + 0.78) * 0.25, 0, -Math.cos(i * 1.57 + 0.78) * 0.25]} material={mats.oak}>
            <cylinderGeometry args={[0.035, 0.03, 0.86, 8]} />
          </mesh>
        ))}
        <mesh position={[0, 0.06, 0]} material={mats.oak}>
          <cylinderGeometry args={[0.36, 0.4, 0.06, 20]} />
        </mesh>
        {/* 地平線の輪（木の平たい輪） */}
        <mesh position={[0, 0.86, 0]} rotation-x={-Math.PI / 2} material={mats.oak}>
          <ringGeometry args={[0.47, 0.6, 48]} />
        </mesh>
        <mesh position={[0, 0.85, 0]} rotation-x={-Math.PI / 2} material={mats.darkWood}>
          <ringGeometry args={[0.47, 0.6, 48]} />
        </mesh>
        <group position={[0, 0.86, 0]} rotation-z={0.41}>
          <mesh material={mats.globe}>
            <sphereGeometry args={[0.44, 40, 24]} />
          </mesh>
          {/* 子午線の真鍮の輪 */}
          <mesh rotation-y={Math.PI / 2} material={mats.brass}>
            <torusGeometry args={[0.47, 0.012, 8, 64]} />
          </mesh>
        </group>
      </group>

      {/* 渾天儀（北東のすみ、台の上）：輪がゆっくり回る */}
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
            <mesh rotation-x={Math.PI / 2} position={[0, 0, 0]} material={mats.brass}>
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

/** 外の壁（格納庫から見える 3 面）と屋根。西は通路の下の壁にくっついている */
function OuterWalls({ outer, dark }: { outer: THREE.Material; dark: THREE.Material }) {
  const geo = useMemo(() => {
    const t = o.wall
    const parts: THREE.BufferGeometry[] = []
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0)
      // 1 枚の画像 = 幅 3 m、高さ = 部屋の高さ
      const uv = g.attributes.uv
      const pos = g.attributes.position
      const nrm = g.attributes.normal
      for (let i = 0; i < uv.count; i++) {
        const along = Math.abs(nrm.getX(i)) > 0.5 ? pos.getZ(i) + (z0 + z1) / 2 : pos.getX(i) + (x0 + x1) / 2
        uv.setXY(i, along / 3, (pos.getY(i) + (y0 + y1) / 2) / o.h)
      }
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
      parts.push(g)
    }
    box(o.x0, o.x1, 0, o.h, o.z0, o.z0 + t)
    box(o.x1 - t, o.x1, 0, o.h, o.z0, o.z1)
    box(o.x0, o.door.x - o.door.half, 0, o.h, o.z1 - t, o.z1)
    box(o.door.x + o.door.half, o.x1, 0, o.h, o.z1 - t, o.z1)
    box(o.door.x - o.door.half, o.door.x + o.door.half, o.door.h, o.h, o.z1 - t, o.z1)
    return mergeGeometries(parts)!
  }, [])
  return (
    <group>
      <mesh geometry={geo} material={outer} castShadow receiveShadow />
      {/* 屋根の板と、へりの木（通路の上から見える） */}
      <mesh position={[(o.x0 + o.x1) / 2, o.h + 0.12, (o.z0 + o.z1) / 2]} material={dark} castShadow receiveShadow>
        <boxGeometry args={[o.x1 - o.x0 + 0.3, 0.24, o.z1 - o.z0 + 0.3]} />
      </mesh>
      <mesh position={[(o.x0 + o.x1) / 2 + 0.06, o.h + 0.27, (o.z0 + o.z1) / 2]}>
        <boxGeometry args={[o.x1 - o.x0 - 0.4, 0.06, o.z1 - o.z0 - 0.4]} />
        <meshStandardMaterial color="#4b4a46" roughness={0.9} envMapIntensity={0.32} />
      </mesh>
    </group>
  )
}

function DoorFrame({ mat }: { mat: THREE.Material }) {
  const d = o.door
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    const r = d.half
    const top = d.h - r
    const w = 0.16
    s.moveTo(-r - w, 0)
    s.lineTo(-r - w, top)
    s.absarc(0, top, r + w, Math.PI, 0, true)
    s.lineTo(r + w, 0)
    s.lineTo(r, 0)
    s.lineTo(r, top)
    s.absarc(0, top, r, 0, Math.PI, false)
    s.lineTo(-r, 0)
    s.lineTo(-r - w, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: o.wall + 0.12, bevelEnabled: false, curveSegments: 24 })
    g.translate(0, 0, -o.wall - 0.06)
    return g
  }, [d])
  return <mesh geometry={geo} position={[d.x, 0, o.z1]} material={mat} castShadow />
}

function Window({ mats }: { mats: ReturnType<typeof useMats> }) {
  const r = WIN.w / 2
  const frame = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    // 外わく（アーチ）
    const s = new THREE.Shape()
    const top = WIN.y1 - r
    const w = 0.09
    s.moveTo(-r - w, WIN.y0 - 0.04)
    s.lineTo(-r - w, top)
    s.absarc(0, top, r + w, Math.PI, 0, true)
    s.lineTo(r + w, WIN.y0 - 0.04)
    s.lineTo(r, WIN.y0 - 0.04)
    s.lineTo(r, top)
    s.absarc(0, top, r, 0, Math.PI, false)
    s.lineTo(-r, WIN.y0 - 0.04)
    const outer = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 20 })
    parts.push(outer)
    // 格子（たて 1・よこ 4）
    const v = new THREE.BoxGeometry(0.04, WIN.y1 - WIN.y0 - 0.05, 0.05)
    v.translate(0, (WIN.y0 + WIN.y1) / 2 - 0.02, 0.06)
    parts.push(v)
    for (let i = 1; i <= 4; i++) {
      const y = WIN.y0 + ((top - WIN.y0) * i) / 4.4
      const h = new THREE.BoxGeometry(WIN.w, 0.035, 0.05)
      h.translate(0, y, 0.06)
      parts.push(h)
    }
    // 窓台
    const sill = new THREE.BoxGeometry(WIN.w + 0.4, 0.07, 0.34)
    sill.translate(0, WIN.y0 - 0.07, 0.15)
    parts.push(sill)
    return mergeGeometries(parts.map((p) => p.toNonIndexed()))!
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
  // カーテン：ひだのある布（両わき、少しゆれる）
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
    <group position={[IN.x0, 0, WIN.z]} rotation-y={Math.PI / 2}>
      {/* 外の夜（壁の奥） */}
      <mesh geometry={sky} position={[0, 0, -0.22]} material={mats.night} />
      <mesh geometry={sky} position={[0, 0, -0.1]} material={mats.glassDark} />
      <mesh geometry={frame} position={[0, 0, -0.1]} material={mats.darkWood} />
      {/* 窓の奥行き（わきと上の壁の厚み） */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * r, (WIN.y0 + WIN.y1 - r) / 2, -0.11]} rotation-y={(sx * Math.PI) / 2} material={mats.wall}>
          <planeGeometry args={[0.22, WIN.y1 - r - WIN.y0]} />
        </mesh>
      ))}
      {[-1, 1].map((sx) => (
        <mesh key={sx} geometry={curtain} position={[sx * (r + 0.42), 1.95, 0.12]} material={mats.velvet} />
      ))}
      <mesh position={[0, 3.62, 0.14]} rotation-z={Math.PI / 2} material={mats.brass}>
        <cylinderGeometry args={[0.018, 0.018, WIN.w + 1.6, 8]} />
      </mesh>
    </group>
  )
}

function Quadrant({ mats }: { mats: ReturnType<typeof useMats> }) {
  const q = QUAD
  const geos = useMemo(() => {
    // 円の 1/4（下から右へ）：帯の輪（目盛り）・外と内の真鍮のへり
    const band = new THREE.RingGeometry(q.r - 0.22, q.r, 64, 1, -Math.PI / 2, Math.PI / 2)
    // 目盛りの画像を、角度にそって貼る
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
    // 腕（中心から下へ・右へ）
    const armA = new THREE.BoxGeometry(0.1, q.r, 0.04)
    armA.translate(0, -q.r / 2, 0)
    const armB = new THREE.BoxGeometry(q.r, 0.1, 0.04)
    armB.translate(q.r / 2, 0, 0)
    // 照準の腕（ななめ、動く）
    const sight = new THREE.BoxGeometry(q.r + 0.15, 0.06, 0.05)
    sight.translate((q.r + 0.15) / 2, 0, 0.04)
    // 壁画：四分儀の内側の、円の 1/4（絵は四角に貼る：左上が中心）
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
    <group position={[q.x, q.y, IN.z0 + 0.03]}>
      {/* うしろの壁画（四分儀の内側） */}
      <mesh geometry={geos.mural} position={[0, 0, -0.012]} material={mats.mural} />
      <mesh geometry={geos.band} material={mats.scale} />
      <mesh geometry={geos.rim} material={mats.brass} />
      <mesh geometry={geos.arms} material={mats.bronze} />
      <mesh ref={sight} geometry={geos.sight} material={mats.brass} />
      {/* 中心ののぞき穴（壁の小さな窓の、真鍮の筒） */}
      <mesh rotation-x={Math.PI / 2} material={mats.brass}>
        <cylinderGeometry args={[0.07, 0.07, 0.14, 16]} />
      </mesh>
    </group>
  )
}

function Bookshelf({ mats }: { mats: ReturnType<typeof useMats> }) {
  const z0 = o.z0 + 1.2
  const z1 = o.z0 + 5.2
  const x0 = IN.x0
  const dx = 0.62
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const add = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d)
      g.translate(x, y, z)
      parts.push(g)
    }
    add(0.04, 3.2, z1 - z0, x0 + 0.02, 1.6, (z0 + z1) / 2)
    for (const z of [z0, (z0 + z1) / 2, z1]) add(dx, 3.2, 0.06, x0 + dx / 2, 1.6, z)
    for (let i = 0; i < 6; i++) add(dx, 0.04, z1 - z0, x0 + dx / 2, 0.3 + i * 0.6, (z0 + z1) / 2)
    add(dx + 0.1, 0.12, z1 - z0 + 0.12, x0 + dx / 2, 3.24, (z0 + z1) / 2)
    return mergeGeometries(parts)!
  }, [x0, z0, z1])
  return <mesh geometry={geo} material={mats.darkWood} />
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
