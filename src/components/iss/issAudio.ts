// 宇宙ステーションの中の音：空気を回すファンの「サー」という音と、機械の低いうなり。Web Audio で合成（録音は使わない）。
// 本物の ISS の中は、ファンとポンプの音がずっと鳴っていて、静かではない（でも、ここでは小さく）
import { audio, output, volume } from '../../audio/sfx'
import { useStore } from '../../state/store'

const LEVEL = 0.07

let nodes: { gain: GainNode; stop: () => void } | null = null
let unsubscribe: (() => void) | null = null

function noise(c: AudioContext) {
  // ピンクに近いノイズ（4 秒をくり返す）
  const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0
  let b1 = 0
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1
    b0 = 0.99 * b0 + w * 0.05
    b1 = 0.9 * b1 + w * 0.12
    d[i] = (b0 + b1) * 1.6
  }
  const src = c.createBufferSource()
  src.buffer = buf
  src.loop = true
  return src
}

export function setIssAmbience(on: boolean) {
  if (on === !!nodes) return
  const c = audio()
  if (!c) return
  if (!on && nodes) {
    nodes.gain.gain.setTargetAtTime(0, c.currentTime, 0.3)
    const n = nodes
    setTimeout(() => n.stop(), 1500)
    nodes = null
    unsubscribe?.()
    unsubscribe = null
    return
  }
  const gain = c.createGain()
  gain.gain.value = 0
  gain.connect(output(c))
  // ファン：ノイズを帯域で絞った「サー」
  const air = noise(c)
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 700
  band.Q.value = 0.6
  const airGain = c.createGain()
  airGain.gain.value = 0.5
  air.connect(band).connect(airGain).connect(gain)
  // ポンプ・ファンのモーター：低い音を 2 つ、わずかにずらしてうねらせる
  const hums = [120, 120.7, 240.2].map((f, i) => {
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.value = f
    const g = c.createGain()
    g.gain.value = i === 2 ? 0.04 : 0.1
    o.connect(g).connect(gain)
    o.start()
    return o
  })
  air.start()
  const level = () => LEVEL * volume()
  gain.gain.setTargetAtTime(level(), c.currentTime, 1.0)
  nodes = {
    gain,
    stop: () => {
      air.stop()
      hums.forEach((o) => o.stop())
      gain.disconnect()
    },
  }
  unsubscribe = useStore.subscribe((s, prev) => {
    if (s.settings !== prev.settings && nodes) nodes.gain.gain.setTargetAtTime(level(), c.currentTime, 0.2)
  })
}

// 段階 3：遊びの短い音（合成）。pop：ふくろが開く、catch：つかまえた、zip：ジッパー、step：足音、
// ding：物をゲット、crunch：シャキッ、splash：水の玉、uho：ゴリラの声（uhoSoft は袋の中のこもった声）、drum：ゴリラが胸をたたく
export type IssSound = 'pop' | 'catch' | 'zip' | 'step' | 'ding' | 'crunch' | 'splash' | 'uho' | 'uhoSoft' | 'drum'

let shortNoise: AudioBuffer | null = null

export function playIssSound(kind: IssSound) {
  const c = audio()
  if (!c) return
  const v = volume()
  if (v <= 0) return
  const t = c.currentTime
  const out = c.createGain()
  out.connect(output(c))
  const tone = (f0: number, f1: number, dur: number, level: number, type: OscillatorType = 'sine', at = 0) => {
    const o = c.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f0, t + at)
    o.frequency.exponentialRampToValueAtTime(f1, t + at + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t + at)
    g.gain.exponentialRampToValueAtTime(level * v, t + at + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur)
    o.connect(g).connect(out)
    o.start(t + at)
    o.stop(t + at + dur + 0.05)
  }
  const hiss = (dur: number, level: number, freq: number, q = 1, at = 0) => {
    if (!shortNoise) {
      shortNoise = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const d = shortNoise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const src = c.createBufferSource()
    src.buffer = shortNoise
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = freq
    f.Q.value = q
    const g = c.createGain()
    g.gain.setValueAtTime(level * v, t + at)
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur)
    src.connect(f).connect(g).connect(out)
    src.start(t + at)
    src.stop(t + at + dur + 0.05)
  }
  if (kind === 'pop') {
    tone(500, 180, 0.12, 0.25, 'triangle')
    hiss(0.08, 0.15, 2500, 2)
  } else if (kind === 'catch') tone(660, 990, 0.12, 0.2, 'triangle')
  else if (kind === 'zip') {
    for (let i = 0; i < 9; i++) hiss(0.04, 0.12, 3000 + i * 250, 4, i * 0.05)
  } else if (kind === 'step') hiss(0.07, 0.18, 300, 1.5)
  else if (kind === 'ding') {
    tone(1047, 1047, 0.35, 0.18, 'sine')
    tone(1568, 1568, 0.5, 0.12, 'sine', 0.09)
  } else if (kind === 'crunch') {
    for (let i = 0; i < 4; i++) hiss(0.05, 0.2, 1800 + i * 400, 3, i * 0.06)
  } else if (kind === 'splash') {
    tone(300, 900, 0.15, 0.15, 'sine')
    hiss(0.12, 0.08, 1200, 1)
  } else if (kind === 'uho' || kind === 'uhoSoft') {
    // 「ウッ、ホッ」：低い声を 2 つ（袋の中は小さく、こもった音）
    const k = kind === 'uho' ? 1 : 0.35
    tone(210, 150, 0.16, 0.22 * k, 'triangle')
    tone(140, 95, 0.2, 0.3 * k, 'sine')
    tone(260, 170, 0.18, 0.22 * k, 'triangle', 0.24)
    tone(175, 110, 0.22, 0.3 * k, 'sine', 0.24)
  } else if (kind === 'drum') {
    // 胸をポコポコ
    for (let i = 0; i < 6; i++) {
      tone(150, 90, 0.08, 0.28, 'sine', i * 0.13)
      hiss(0.05, 0.08, 400, 2, i * 0.13)
    }
  }
  setTimeout(() => out.disconnect(), 1500)
}

/** 寝るとき：ファンの音を少し大きく・小さく（k 倍） */
export function setIssAmbienceLevel(k: number) {
  const c = audio()
  if (!c || !nodes) return
  nodes.gain.gain.setTargetAtTime(LEVEL * volume() * k, c.currentTime, 0.5)
}
