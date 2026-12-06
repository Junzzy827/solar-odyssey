import { audio, output, volume } from '../../audio/sfx'

// 地球の町の音（すべて作った音）：外の風と鳥、足音、打ち上げのごう音、キックボードの車輪、着いたときの鐘。
// ブラウザは操作のあとでないと鳴らせないので、主人公を選ぶ・歩きはじめるなどの最初の操作から聞こえる。

type Nodes = {
  c: AudioContext
  out: GainNode
  wind: GainNode
  roar: GainNode
  crack: GainNode
  roll: GainNode
  white: AudioBuffer
  nextBird: number
}
let n: Nodes | null = null

function noise(c: AudioContext, kind: 'brown' | 'white' | 'crack') {
  const len = c.sampleRate * 3
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'brown') {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else if (kind === 'crack') d[i] = Math.random() < 0.012 ? w : w * 0.08
    else d[i] = w
  }
  return buf
}

export function startEarthSound() {
  if (n) return
  const c = audio()
  if (!c) return
  try {
    const out = c.createGain()
    out.gain.value = volume()
    out.connect(output(c))
    const loop = (buf: AudioBuffer, type: BiquadFilterType, freq: number) => {
      const src = c.createBufferSource()
      src.buffer = buf
      src.loop = true
      const f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      const g = c.createGain()
      g.gain.value = 0
      src.connect(f).connect(g).connect(out)
      src.start()
      return g
    }
    const brown = noise(c, 'brown')
    const white = noise(c, 'white')
    n = {
      c,
      out,
      wind: loop(brown, 'lowpass', 420),
      roar: loop(brown, 'lowpass', 190),
      crack: loop(noise(c, 'crack'), 'bandpass', 800),
      roll: loop(white, 'bandpass', 520),
      white,
      nextBird: c.currentTime + 2,
    }
  } catch {
    n = null
  }
}

/** 毎フレーム。rumble：ごう音（0〜1）、inside：博物館の中、roll：キックボードの速さ（0〜1） */
export function setEarthSound(o: { rumble: number; inside: boolean; roll: number }) {
  if (!n) return
  const { c } = n
  const t = c.currentTime
  n.out.gain.value = volume()
  n.wind.gain.setTargetAtTime(o.inside ? 0.01 : 0.07, t, 0.6)
  n.roar.gain.setTargetAtTime(o.rumble * (o.inside ? 0.7 : 1.5), t, 0.12)
  n.crack.gain.setTargetAtTime(o.rumble * (o.inside ? 0.05 : 0.5), t, 0.12)
  n.roll.gain.setTargetAtTime(o.roll * 0.05, t, 0.1)
  // 鳥：外にいて、ごう音がないとき、ときどき 2〜4 声
  if (!o.inside && o.rumble < 0.05 && t > n.nextBird) {
    n.nextBird = t + 2.5 + Math.random() * 6
    const f0 = 2600 + Math.random() * 1800
    const notes = 2 + Math.floor(Math.random() * 3)
    for (let i = 0; i < notes; i++) {
      const at = t + i * (0.11 + Math.random() * 0.05)
      const osc = c.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f0 * (0.9 + Math.random() * 0.25), at)
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.1 + Math.random() * 0.4), at + 0.07)
      const g = c.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.02 + Math.random() * 0.015, at + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0005, at + 0.09)
      osc.connect(g).connect(n.out)
      osc.start(at)
      osc.stop(at + 0.1)
    }
  }
}

/** 足音 1 歩。inside：博物館の石の床（かたく、少しひびく） */
export function footstep(inside: boolean, strong: boolean) {
  if (!n) return
  const { c } = n
  const t = c.currentTime
  const src = c.createBufferSource()
  src.buffer = n.white
  const f = c.createBiquadFilter()
  f.type = inside ? 'bandpass' : 'lowpass'
  f.frequency.value = inside ? 1500 : 700 + Math.random() * 250
  const g = c.createGain()
  const peak = (strong ? 0.13 : 0.08) * (inside ? 0.8 : 1)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0008, t + (inside ? 0.22 : 0.09))
  src.connect(f).connect(g).connect(n.out)
  src.start(t, Math.random() * 2, 0.3)
}

/** 着いた・見つけたときの鐘（3 つの音が上がる） */
export function chime() {
  if (!n) return
  const { c } = n
  const t = c.currentTime
  ;[660, 880, 1320].forEach((freq, i) => {
    const at = t + i * 0.12
    const osc = c.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = freq
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.12, at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.7)
    osc.connect(g).connect(n!.out)
    osc.start(at)
    osc.stop(at + 0.75)
  })
}

/** カウントダウンの音（最後は高く） */
export function tick(last: boolean) {
  if (!n) return
  const { c } = n
  const t = c.currentTime
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = last ? 1040 : 620
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.09, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0008, t + (last ? 0.5 : 0.16))
  osc.connect(g).connect(n.out)
  osc.start(t)
  osc.stop(t + 0.55)
}

export function stopEarthSound() {
  if (!n) return
  const { c, out } = n
  n = null
  out.gain.setTargetAtTime(0, c.currentTime, 0.2)
  window.setTimeout(() => out.disconnect(), 900)
}

/** スタンプが押されたときのファンファーレ */
export function fanfare() {
  if (!n) return
  const { c } = n
  const t = c.currentTime
  ;[523, 659, 784, 1047, 784, 1047, 1319].forEach((freq, i) => {
    const at = t + i * 0.13
    const osc = c.createOscillator()
    osc.type = i < 4 ? 'triangle' : 'square'
    osc.frequency.value = freq
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(i < 4 ? 0.13 : 0.05, at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0008, at + (i === 6 ? 1.2 : 0.5))
    osc.connect(g).connect(n!.out)
    osc.start(at)
    osc.stop(at + 1.3)
  })
}

/** 拍手（表彰式）：たくさんの手をたたく音を、白い雑音の短い粒で。secs 秒、だんだん小さく */
export function applause(secs = 4) {
  if (!n) return
  const { c, white } = n
  const t0 = c.currentTime
  const claps = Math.round(secs * 38)
  for (let i = 0; i < claps; i++) {
    const at = t0 + Math.random() * secs
    const fade = 1 - (at - t0) / secs
    const src = c.createBufferSource()
    src.buffer = white
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900 + Math.random() * 1600
    bp.Q.value = 1.2
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime((0.05 + Math.random() * 0.05) * (0.35 + 0.65 * fade), at + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0005, at + 0.05 + Math.random() * 0.04)
    src.connect(bp).connect(g).connect(n.out)
    src.start(at, Math.random() * 2.5, 0.12)
  }
}
